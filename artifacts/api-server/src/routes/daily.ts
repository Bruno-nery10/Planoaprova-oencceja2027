import { Router } from "express";
import { getAuth } from "@clerk/express";
import { requireApiAuth } from "../middlewares/requireApiAuth";
import { db } from "@workspace/db";
import { dailyChallengesTable, dailyChallengeCompletionsTable, usersTable, questionsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { AnswerDailyChallengeBody } from "@workspace/api-zod";
import { computeUserStreaks, unlockStreakAchievements } from "../utils/streakUtils";
import { isTrialExpired, PLAN_LIMIT_CODE } from "../utils/planLimits";

const router = Router();

// GET /api/daily-challenge
router.get("/daily-challenge", requireApiAuth, async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  if (isTrialExpired(user)) {
    return res.status(403).json({ code: PLAN_LIMIT_CODE, error: "Seu período gratuito de 5 dias terminou. Escolha um plano para continuar!" });
  }

  const today = new Date().toISOString().split("T")[0];
  const [challenge] = await db.select().from(dailyChallengesTable).where(eq(dailyChallengesTable.date, today)).limit(1);

  if (!challenge) {
    return res.status(404).json({ error: "No daily challenge today" });
  }

  const [question] = await db.select().from(questionsTable).where(eq(questionsTable.id, challenge.questionId)).limit(1);
  if (!question) return res.status(404).json({ error: "Challenge question not found" });

  const [completion] = await db.select().from(dailyChallengeCompletionsTable)
    .where(and(
      eq(dailyChallengeCompletionsTable.userId, user.id),
      eq(dailyChallengeCompletionsTable.challengeId, challenge.id)
    )).limit(1);

  return res.json({
    id: challenge.id,
    date: challenge.date,
    newsHeadline: challenge.newsHeadline,
    newsBody: challenge.newsBody,
    question: {
      id: question.id,
      roomId: question.roomId,
      topic: question.topic,
      statement: question.statement,
      alternatives: question.alternatives,
      explanation: completion ? question.explanation : null,
    },
    miniChallenge: challenge.miniChallenge,
    motivationalPhrase: challenge.motivationalPhrase,
    completed: !!completion,
    pointsReward: challenge.pointsReward,
  });
});

// POST /api/daily-challenge/answer
router.post("/daily-challenge/answer", requireApiAuth, async (req, res) => {
  const parsed = AnswerDailyChallengeBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  if (isTrialExpired(user)) {
    return res.status(403).json({ code: PLAN_LIMIT_CODE, error: "Seu período gratuito de 5 dias terminou. Escolha um plano para continuar!" });
  }

  const today = new Date().toISOString().split("T")[0];
  const [challenge] = await db.select().from(dailyChallengesTable).where(eq(dailyChallengesTable.date, today)).limit(1);
  if (!challenge) return res.status(404).json({ error: "No daily challenge today" });

  const [question] = await db.select().from(questionsTable).where(eq(questionsTable.id, challenge.questionId)).limit(1);
  if (!question) return res.status(404).json({ error: "Challenge question not found" });

  const correct = parsed.data.selectedKey === question.correctKey;
  const pointsEarned = correct ? challenge.pointsReward : 0;

  // Record completion (idempotent)
  const [existing] = await db.select().from(dailyChallengeCompletionsTable)
    .where(and(
      eq(dailyChallengeCompletionsTable.userId, user.id),
      eq(dailyChallengeCompletionsTable.challengeId, challenge.id)
    )).limit(1);

  if (!existing) {
    await db.insert(dailyChallengeCompletionsTable).values({
      userId: user.id,
      challengeId: challenge.id,
      selectedKey: parsed.data.selectedKey,
      correct,
    });

    if (correct) {
      await db.update(usersTable).set({ points: user.points + pointsEarned }).where(eq(usersTable.id, user.id));
    }

    // Check and unlock streak achievements immediately after daily challenge completion
    const { current } = await computeUserStreaks(user.id);
    await unlockStreakAchievements(user.id, current).catch(() => {});
  }

  return res.json({
    correct,
    correctKey: question.correctKey,
    explanation: question.explanation,
    pointsEarned: existing ? 0 : pointsEarned,
  });
});

export default router;
