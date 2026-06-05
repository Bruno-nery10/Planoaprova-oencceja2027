import { Router } from "express";
import { requireAuth, getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { questionsTable, userAnswersTable, usersTable, achievementsTable, userAchievementsTable } from "@workspace/db";
import { eq, and, count } from "drizzle-orm";
import { AnswerQuestionBody } from "@workspace/api-zod";

const router = Router();

async function checkAndUnlockAchievements(userId: number) {
  const answers = await db.select({ createdAt: userAnswersTable.createdAt }).from(userAnswersTable).where(eq(userAnswersTable.userId, userId));
  const totalAnswers = answers.length;

  const milestones: Record<number, string> = {
    1: "first_question",
    100: "100_questions",
    500: "500_questions",
  };

  // Compute current streak
  const daySet = new Set(answers.map(a => new Date(a.createdAt).toISOString().split("T")[0] as string));
  let streak = 0;
  const today = new Date();
  for (let i = 0; i < 60; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    if (daySet.has(d.toISOString().split("T")[0]!)) streak++;
    else break;
  }

  const streakMilestones: Record<number, string> = {
    7: "7_day_streak",
    14: "14_day_streak",
    30: "30_day_streak",
  };

  const unlockedIds = (await db.select({ achievementId: userAchievementsTable.achievementId })
    .from(userAchievementsTable)
    .where(eq(userAchievementsTable.userId, userId))).map(r => r.achievementId);

  for (const [threshold, condition] of Object.entries(milestones)) {
    if (totalAnswers >= Number(threshold)) {
      const [achievement] = await db.select().from(achievementsTable).where(eq(achievementsTable.condition, condition)).limit(1);
      if (achievement && !unlockedIds.includes(achievement.id)) {
        await db.insert(userAchievementsTable).values({ userId, achievementId: achievement.id });
        unlockedIds.push(achievement.id);
      }
    }
  }

  for (const [days, condition] of Object.entries(streakMilestones)) {
    if (streak >= Number(days)) {
      const [achievement] = await db.select().from(achievementsTable).where(eq(achievementsTable.condition, condition)).limit(1);
      if (achievement && !unlockedIds.includes(achievement.id)) {
        await db.insert(userAchievementsTable).values({ userId, achievementId: achievement.id });
        unlockedIds.push(achievement.id);
      }
    }
  }
}

// POST /api/questions/:id/answer
router.post("/questions/:id/answer", requireAuth(), async (req, res) => {
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const parsed = AnswerQuestionBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const [question] = await db.select().from(questionsTable).where(eq(questionsTable.id, id)).limit(1);
  if (!question) return res.status(404).json({ error: "Question not found" });

  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const correct = parsed.data.selectedKey === question.correctKey;
  const pointsEarned = correct ? 10 : 0;

  await db.insert(userAnswersTable).values({
    userId: user.id,
    questionId: id,
    selectedKey: parsed.data.selectedKey,
    correct,
    pointsEarned,
  });

  if (correct) {
    await db.update(usersTable).set({ points: user.points + pointsEarned }).where(eq(usersTable.id, user.id));
  }

  await checkAndUnlockAchievements(user.id);

  return res.json({
    correct,
    correctKey: question.correctKey,
    explanation: question.explanation,
    pointsEarned,
  });
});

export default router;
