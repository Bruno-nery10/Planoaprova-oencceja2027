import { Router } from "express";
import { requireAuth, getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { questionsTable, userAnswersTable, usersTable, achievementsTable, userAchievementsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { AnswerQuestionBody } from "@workspace/api-zod";
import { computeUserStreaks, unlockStreakAchievements } from "../utils/streakUtils";
import { isFreeQuestionsExhausted, PLAN_LIMIT_CODE } from "../utils/planLimits";

const router = Router();

async function checkAndUnlockQuestionAchievements(userId: number, totalAnswers: number) {
  const milestones: Record<number, string> = {
    1: "first_question",
    100: "100_questions",
    500: "500_questions",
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

  if (isFreeQuestionsExhausted(user)) {
    return res.status(403).json({ code: PLAN_LIMIT_CODE, error: "Limite gratuito de questões atingido" });
  }

  const correct = parsed.data.selectedKey === question.correctKey;
  const pointsEarned = correct ? 10 : 0;

  await db.insert(userAnswersTable).values({
    userId: user.id,
    questionId: id,
    selectedKey: parsed.data.selectedKey,
    correct,
    pointsEarned,
  });

  const userUpdates: Partial<typeof usersTable.$inferInsert> = {};
  if (correct) userUpdates.points = user.points + pointsEarned;
  if (Object.keys(userUpdates).length > 0) {
    await db.update(usersTable).set(userUpdates).where(eq(usersTable.id, user.id));
  }
  if (user.planType === "free") {
    await db
      .update(usersTable)
      .set({ freeQuestionsUsed: sql`${usersTable.freeQuestionsUsed} + 1` })
      .where(eq(usersTable.id, user.id));
  }

  // Count total answers for question-count achievements
  const totalAnswersRows = await db.select().from(userAnswersTable).where(eq(userAnswersTable.userId, user.id));
  await checkAndUnlockQuestionAchievements(user.id, totalAnswersRows.length);

  // Check and unlock streak achievements immediately after qualifying activity
  const { current } = await computeUserStreaks(user.id);
  await unlockStreakAchievements(user.id, current).catch(() => {});

  return res.json({
    correct,
    correctKey: question.correctKey,
    explanation: question.explanation,
    pointsEarned,
  });
});

export default router;
