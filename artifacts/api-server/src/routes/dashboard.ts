import { Router } from "express";
import { getAuth } from "@clerk/express";
import { requireApiAuth } from "../middlewares/requireApiAuth";
import { db } from "@workspace/db";
import { userAnswersTable, usersTable, roomsTable, questionsTable, simulationsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { computeUserStreaks, unlockStreakAchievements, recentlyUnlockedStreakMilestone } from "../utils/streakUtils";

const router = Router();

const MOTIVATIONAL_PHRASES = [
  "Cada questão respondida é um passo mais perto do seu certificado!",
  "O sucesso é a soma de pequenos esforços repetidos dia após dia.",
  "Você está mais perto do que pensa. Continue assim!",
  "Estudar hoje é investir no seu futuro. Não desista!",
  "Sua dedicação vai te levar longe. Acredite em você!",
  "Um dia de estudo é um dia de vitória sobre seus limites.",
  "O certificado do Encceja é o início de uma nova vida. Você consegue!",
  "Não é sobre ser o mais inteligente, é sobre ser o mais persistente.",
];

// GET /api/dashboard/stats
router.get("/dashboard/stats", requireApiAuth, async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const answers = await db.select().from(userAnswersTable).where(eq(userAnswersTable.userId, user.id));
  const questionsAnswered = answers.length;
  const correctAnswers = answers.filter(a => a.correct).length;
  const correctRate = questionsAnswered > 0 ? parseFloat(((correctAnswers / questionsAnswered) * 100).toFixed(1)) : 0;
  const hoursStudied = parseFloat(((questionsAnswered * 2) / 60).toFixed(1));

  const sims = await db.select().from(simulationsTable)
    .where(and(eq(simulationsTable.userId, user.id), eq(simulationsTable.status, "completed")));

  // Streak includes both answer dates AND daily challenge completion dates
  const { current: currentStreak, best: bestStreak } = await computeUserStreaks(user.id);

  // Also unlock streak achievements on dashboard load (idempotent with unlock at answer time)
  if (currentStreak > 0) {
    await unlockStreakAchievements(user.id, currentStreak).catch(() => {});
  }

  // Banner signal: was a streak achievement unlocked in the past 60 minutes?
  const newStreakMilestone = await recentlyUnlockedStreakMilestone(user.id, 60).catch(() => null);

  const motivationalPhrase = MOTIVATIONAL_PHRASES[Math.floor(Math.random() * MOTIVATIONAL_PHRASES.length)];
  const pointsToApproval = Math.max(0, 500 - user.points);

  const MILESTONES = [7, 14, 30];
  const nextMilestone = MILESTONES.find(m => m > currentStreak) ?? null;

  return res.json({
    hoursStudied,
    questionsAnswered,
    correctRate,
    simulationsCompleted: sims.length,
    currentStreak,
    bestStreak,
    nextMilestone,
    newStreakMilestone,
    totalPoints: user.points,
    pointsToApproval,
    motivationalPhrase,
  });
});

// GET /api/dashboard/approval-map
router.get("/dashboard/approval-map", requireApiAuth, async (req, res) => {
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
    const correctRate = roomAnswers.length > 0 ? parseFloat(((correct / roomAnswers.length) * 100).toFixed(1)) : 0;

    let status: string;
    if (roomAnswers.length === 0) status = "not_started";
    else if (correctRate >= 70) status = "approved";
    else status = "needs_work";

    return {
      subject: room.subject,
      roomId: room.id,
      status,
      correctRate,
    };
  }));

  return res.json(result);
});

export default router;
