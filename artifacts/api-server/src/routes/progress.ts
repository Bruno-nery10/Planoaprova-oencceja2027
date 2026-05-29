import { Router } from "express";
import { requireAuth, getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { userAnswersTable, usersTable, roomsTable, questionsTable, simulationsTable } from "@workspace/db";
import { eq, and, count, sql } from "drizzle-orm";

const router = Router();

// GET /api/progress
router.get("/progress", requireAuth(), async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const answers = await db.select().from(userAnswersTable).where(eq(userAnswersTable.userId, user.id));
  const questionsAnswered = answers.length;
  const correctAnswers = answers.filter(a => a.correct).length;
  const correctRate = questionsAnswered > 0 ? (correctAnswers / questionsAnswered) * 100 : 0;

  const sims = await db.select().from(simulationsTable)
    .where(and(eq(simulationsTable.userId, user.id), eq(simulationsTable.status, "completed")));

  // Approximate hours: 2 min per question
  const minutesStudied = questionsAnswered * 2;
  const hoursStudied = parseFloat((minutesStudied / 60).toFixed(1));

  // Points to approval: assume 500 points needed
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
router.get("/progress/rooms", requireAuth(), async (req, res) => {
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
router.get("/progress/weekly", requireAuth(), async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  // Build last 7 days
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

    days.push({ date: dateStr, questionsAnswered, minutesStudied, pointsEarned });
  }

  return res.json(days);
});

export default router;
