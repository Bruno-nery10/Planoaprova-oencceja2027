import { Router } from "express";
import { requireAuth, getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { questionsTable, userAnswersTable, usersTable, achievementsTable, userAchievementsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { AnswerQuestionBody } from "@workspace/api-zod";

const router = Router();

// Only unlocks question-count achievements here.
// Streak achievements are intentionally checked only in dashboard/stats so that
// newStreakMilestone is returned on the *first* dashboard load after hitting the milestone,
// allowing the frontend to show the congratulatory banner.
async function checkAndUnlockAchievements(userId: number, totalAnswers: number) {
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

  const totalAnswers = await db.select().from(userAnswersTable).where(eq(userAnswersTable.userId, user.id));
  await checkAndUnlockAchievements(user.id, totalAnswers.length);

  return res.json({
    correct,
    correctKey: question.correctKey,
    explanation: question.explanation,
    pointsEarned,
  });
});

export default router;
