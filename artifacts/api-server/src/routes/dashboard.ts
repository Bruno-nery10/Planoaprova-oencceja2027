import { Router } from "express";
import { requireAuth, getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { userAnswersTable, usersTable, roomsTable, questionsTable, simulationsTable, achievementsTable, userAchievementsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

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

function computeStreaks(answers: Array<{ createdAt: Date }>): { current: number; best: number } {
  const daySet = new Set(answers.map(a => new Date(a.createdAt).toISOString().split("T")[0] as string));
  const sortedDays = [...daySet].sort();

  // Current streak (counting backwards from today)
  let current = 0;
  const today = new Date();
  for (let i = 0; i < 60; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    if (daySet.has(d.toISOString().split("T")[0]!)) current++;
    else break;
  }

  // Best streak (longest consecutive run in history)
  let best = sortedDays.length > 0 ? 1 : 0;
  let temp = sortedDays.length > 0 ? 1 : 0;
  for (let i = 1; i < sortedDays.length; i++) {
    const prev = new Date(sortedDays[i - 1]!);
    const curr = new Date(sortedDays[i]!);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
    if (diffDays === 1) {
      temp++;
      if (temp > best) best = temp;
    } else {
      temp = 1;
    }
  }

  return { current, best: Math.max(current, best) };
}

// Returns the newly unlocked milestone (days) if one was just unlocked, or null
async function checkAndUnlockStreakAchievements(userId: number, currentStreak: number): Promise<number | null> {
  const STREAK_MILESTONES: Array<{ days: number; condition: string }> = [
    { days: 7, condition: "7_day_streak" },
    { days: 14, condition: "14_day_streak" },
    { days: 30, condition: "30_day_streak" },
  ];

  const unlockedIds = (await db.select({ achievementId: userAchievementsTable.achievementId })
    .from(userAchievementsTable)
    .where(eq(userAchievementsTable.userId, userId))).map(r => r.achievementId);

  let newlyUnlocked: number | null = null;

  for (const { days, condition } of STREAK_MILESTONES) {
    if (currentStreak >= days) {
      const [achievement] = await db.select().from(achievementsTable).where(eq(achievementsTable.condition, condition)).limit(1);
      if (achievement && !unlockedIds.includes(achievement.id)) {
        await db.insert(userAchievementsTable).values({ userId, achievementId: achievement.id });
        unlockedIds.push(achievement.id);
        // Track the highest newly unlocked milestone
        if (newlyUnlocked === null || days > newlyUnlocked) newlyUnlocked = days;
      }
    }
  }

  return newlyUnlocked;
}

// GET /api/dashboard/stats
router.get("/dashboard/stats", requireAuth(), async (req, res) => {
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

  const { current: currentStreak, best: bestStreak } = computeStreaks(answers);

  // Check and auto-unlock streak achievements; capture newly unlocked milestone
  let newStreakMilestone: number | null = null;
  if (currentStreak > 0) {
    newStreakMilestone = await checkAndUnlockStreakAchievements(user.id, currentStreak).catch(() => null);
  }

  const motivationalPhrase = MOTIVATIONAL_PHRASES[Math.floor(Math.random() * MOTIVATIONAL_PHRASES.length)];
  const pointsToApproval = Math.max(0, 500 - user.points);

  // Next streak milestone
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
router.get("/dashboard/approval-map", requireAuth(), async (req, res) => {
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
