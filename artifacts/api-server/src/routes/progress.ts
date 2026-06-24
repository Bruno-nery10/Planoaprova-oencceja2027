import { Router } from "express";
import { getAuth } from "@clerk/express";
import { requireApiAuth } from "../middlewares/requireApiAuth";
import { db } from "@workspace/db";
import { userAnswersTable, usersTable, roomsTable, questionsTable, simulationsTable } from "@workspace/db";
import { eq, and, count, sql } from "drizzle-orm";

const router = Router();

// GET /api/progress
router.get("/progress", requireApiAuth, async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const answers = await db.select().from(userAnswersTable).where(eq(userAnswersTable.userId, user.id));
  const questionsAnswered = answers.length;
  const correctAnswers = answers.filter(a => a.correct).length;
  const correctRate = questionsAnswered > 0 ? (correctAnswers / questionsAnswered) * 100 : 0;

  const sims = await db.select().from(simulationsTable)
    .where(and(eq(simulationsTable.userId, user.id), eq(simulationsTable.status, "completed")));

  const minutesStudied = questionsAnswered * 2;
  const hoursStudied = parseFloat((minutesStudied / 60).toFixed(1));
  const pointsToApproval = Math.max(0, 500 - user.points);

  return res.json({
    hoursStudied,
    questionsAnswered,
    correctRate: parseFloat(correctRate.toFixed(1)),
    simulationsCompleted: sims.length,
    totalPoints: user.points,
    pointsToApproval,
  });
});

// GET /api/progress/rooms
router.get("/progress/rooms", requireApiAuth, async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const rooms = user.level
    ? await db.select().from(roomsTable).where(eq(roomsTable.level, user.level))
    : await db.select().from(roomsTable);

  const allAnswers = await db.select().from(userAnswersTable).where(eq(userAnswersTable.userId, user.id));

  const result = await Promise.all(rooms.map(async (room) => {
    const roomQuestions = await db.select().from(questionsTable).where(eq(questionsTable.roomId, room.id));
    const roomQIds = new Set(roomQuestions.map(q => q.id));
    const roomAnswers = allAnswers.filter(a => roomQIds.has(a.questionId));
    const correct = roomAnswers.filter(a => a.correct).length;
    const correctRate = roomAnswers.length > 0 ? (correct / roomAnswers.length) * 100 : 0;
    const hoursStudied = parseFloat(((roomAnswers.length * 2) / 60).toFixed(1));

    let status: string;
    if (roomAnswers.length === 0) status = "not_started";
    else if (correctRate >= 70) status = "approved";
    else status = "in_progress";

    return {
      roomId: room.id,
      roomName: room.name,
      subject: room.subject,
      questionsAnswered: roomAnswers.length,
      correctRate: parseFloat(correctRate.toFixed(1)),
      hoursStudied,
      status,
    };
  }));

  return res.json(result);
});

// GET /api/progress/weekly
router.get("/progress/weekly", requireApiAuth, async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const days: Array<{ date: string; questionsAnswered: number; minutesStudied: number; pointsEarned: number }> = [];
  const allAnswers = await db.select().from(userAnswersTable).where(eq(userAnswersTable.userId, user.id));

  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split("T")[0];

    const dayAnswers = allAnswers.filter(a => {
      const aDate = new Date(a.createdAt).toISOString().split("T")[0];
      return aDate === dateStr;
    });

    const questionsAnswered = dayAnswers.length;
    const minutesStudied = questionsAnswered * 2;
    const pointsEarned = dayAnswers.reduce((s, a) => s + a.pointsEarned, 0);

    days.push({ date: dateStr!, questionsAnswered, minutesStudied, pointsEarned });
  }

  return res.json(days);
});

// GET /api/progress/study-plan — personalized weekly study plan
router.get("/progress/study-plan", requireApiAuth, async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const rooms = user.level
    ? await db.select().from(roomsTable).where(eq(roomsTable.level, user.level))
    : await db.select().from(roomsTable);

  const allAnswers = await db.select().from(userAnswersTable).where(eq(userAnswersTable.userId, user.id));

  // Compute per-room stats
  const roomStats = await Promise.all(rooms.map(async (room) => {
    const roomQuestions = await db.select().from(questionsTable).where(eq(questionsTable.roomId, room.id));
    const roomQIds = new Set(roomQuestions.map(q => q.id));
    const roomAnswers = allAnswers.filter(a => roomQIds.has(a.questionId));
    const correct = roomAnswers.filter(a => a.correct).length;
    const correctRate = roomAnswers.length > 0 ? (correct / roomAnswers.length) * 100 : 0;
    return {
      roomId: room.id,
      roomName: room.name,
      subject: room.subject,
      questionsAnswered: roomAnswers.length,
      correctRate: parseFloat(correctRate.toFixed(1)),
    };
  }));

  // Priority: never started first (questionsAnswered === 0), then lowest correctRate among those < 70%
  const notStarted = roomStats.filter(r => r.questionsAnswered === 0);
  const needsWork = roomStats
    .filter(r => r.questionsAnswered > 0 && r.correctRate < 70)
    .sort((a, b) => a.correctRate - b.correctRate);
  const approved = roomStats.filter(r => r.questionsAnswered > 0 && r.correctRate >= 70);

  const ordered = [...notStarted, ...needsWork, ...approved];
  const top3 = ordered.slice(0, 3);

  function weeklyGoal(r: typeof roomStats[0]): string {
    if (r.questionsAnswered === 0) return "Inicie esta matéria: resolva 10 questões";
    if (r.correctRate < 40) return "Reforce os conceitos: resolva 15 questões";
    if (r.correctRate < 70) return "Continue praticando: resolva 20 questões";
    return "Mantenha o ritmo: resolva 10 questões de revisão";
  }

  function priority(r: typeof roomStats[0]): string {
    if (r.questionsAnswered === 0) return "alta";
    if (r.correctRate < 40) return "alta";
    if (r.correctRate < 70) return "média";
    return "baixa";
  }

  const priorities = top3.map(r => ({
    roomId: r.roomId,
    roomName: r.roomName,
    subject: r.subject,
    correctRate: r.correctRate,
    questionsAnswered: r.questionsAnswered,
    priority: priority(r),
    weeklyGoal: weeklyGoal(r),
  }));

  // Weekly target summary
  const high = priorities.filter(p => p.priority === "alta");
  const med = priorities.filter(p => p.priority === "média");

  let weeklyTarget = "Esta semana: ";
  if (priorities.length === 0) {
    weeklyTarget += "Parabéns! Todas as matérias estão em dia.";
  } else if (high.length > 0) {
    weeklyTarget += `Foco em ${high.map(p => p.subject.split(" ")[0]).join(" e ")}`;
    if (med.length > 0) weeklyTarget += ` + reforço em ${med[0]!.subject.split(" ")[0]}`;
  } else {
    weeklyTarget += `Reforce ${priorities.map(p => p.subject.split(" ")[0]).join(", ")}`;
  }

  // Recommend a simulation if the user has answered enough questions but hasn't done one this week
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - 7);
  const recentSims = await db.select().from(simulationsTable)
    .where(and(eq(simulationsTable.userId, user.id), eq(simulationsTable.status, "completed")));
  const simThisWeek = recentSims.some(s => s.completedAt && new Date(s.completedAt) >= weekStart);
  const simulationRecommended = allAnswers.length >= 20 && !simThisWeek;

  return res.json({ priorities, weeklyTarget, simulationRecommended });
});

export default router;
