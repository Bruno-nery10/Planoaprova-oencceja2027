import { Router } from "express";
import { getAuth } from "@clerk/express";
import { requireApiAuth } from "../middlewares/requireApiAuth";
import { db } from "@workspace/db";
import { simulationsTable, questionsTable, usersTable, roomsTable, achievementsTable, userAchievementsTable, userAnswersTable } from "@workspace/db";
import { eq, and, inArray, count, sql } from "drizzle-orm";
import { CreateSimulationBody, SubmitSimulationBody } from "@workspace/api-zod";
import { isTrialExpired, PLAN_LIMIT_CODE } from "../utils/planLimits";

const router = Router();

function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildInterleavedSelection(
  questionsByRoom: Map<number, typeof questionsTable.$inferSelect[]>,
  answeredIds: Set<number>,
  recentSimIds: Set<number>,
  target: number
): typeof questionsTable.$inferSelect[] {
  const roomQueues: (typeof questionsTable.$inferSelect[])[] = [];
  for (const [, qs] of questionsByRoom) {
    const never   = shuffleArray(qs.filter(q => !answeredIds.has(q.id)));
    const old     = shuffleArray(qs.filter(q => answeredIds.has(q.id) && !recentSimIds.has(q.id)));
    const recent  = shuffleArray(qs.filter(q => recentSimIds.has(q.id)));
    const pool    = [...never, ...old, ...recent];
    if (pool.length > 0) roomQueues.push(pool);
  }

  if (roomQueues.length === 0) return [];
  shuffleArray(roomQueues);

  const selected: typeof questionsTable.$inferSelect[] = [];
  const indices = new Array(roomQueues.length).fill(0);

  outer: while (selected.length < target) {
    let anyAdded = false;
    for (let r = 0; r < roomQueues.length; r++) {
      if (selected.length >= target) break outer;
      const idx = indices[r];
      if (idx! < roomQueues[r]!.length) {
        selected.push(roomQueues[r]![idx!]!);
        indices[r]!++;
        anyAdded = true;
      }
    }
    if (!anyAdded) break;
  }

  return selected;
}

// GET /api/simulations
router.get("/simulations", requireApiAuth, async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const sims = await db.select().from(simulationsTable).where(eq(simulationsTable.userId, user.id));
  return res.json(sims.map(s => ({
    id: s.id,
    level: s.level,
    status: s.status,
    score: s.score,
    correctCount: s.correctCount,
    totalQuestions: s.totalQuestions,
    createdAt: s.createdAt,
  })));
});

// POST /api/simulations
router.post("/simulations", requireApiAuth, async (req, res) => {
  const parsed = CreateSimulationBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  if (isTrialExpired(user)) {
    return res.status(403).json({ code: PLAN_LIMIT_CODE, error: "Seu período de teste gratuito expirou" });
  }

  const { level, roomIds, questionCount = 20 } = parsed.data;
  const requestedCount = Math.max(1, Math.min(questionCount, 100));

  const levelRooms = await db.select().from(roomsTable).where(eq(roomsTable.level, level));
  const targetRoomIds = roomIds && roomIds.length > 0
    ? roomIds.filter(id => levelRooms.some(r => r.id === id))
    : levelRooms.map(r => r.id);

  if (targetRoomIds.length === 0) {
    return res.status(400).json({ error: "No rooms found for this level" });
  }

  const allQuestions = await db
    .select()
    .from(questionsTable)
    .where(inArray(questionsTable.roomId, targetRoomIds));

  if (allQuestions.length === 0) {
    return res.status(400).json({ error: "No questions available for this level" });
  }

  const answeredRows = await db
    .select({ questionId: userAnswersTable.questionId })
    .from(userAnswersTable)
    .where(eq(userAnswersTable.userId, user.id));
  const answeredIds = new Set(answeredRows.map(r => r.questionId));

  const recentSims = await db
    .select()
    .from(simulationsTable)
    .where(and(eq(simulationsTable.userId, user.id), eq(simulationsTable.status, "completed")))
    .limit(5);
  const recentSimIds = new Set(recentSims.flatMap(s => (s.questionIds as number[])));

  const questionsByRoom = new Map<number, typeof questionsTable.$inferSelect[]>();
  for (const q of allQuestions) {
    const existing = questionsByRoom.get(q.roomId) ?? [];
    existing.push(q);
    questionsByRoom.set(q.roomId, existing);
  }

  const selected = buildInterleavedSelection(questionsByRoom, answeredIds, recentSimIds, requestedCount);

  if (selected.length < requestedCount) {
    const selectedIds = new Set(selected.map(q => q.id));
    const remaining = shuffleArray(allQuestions.filter(q => !selectedIds.has(q.id)));
    selected.push(...remaining.slice(0, requestedCount - selected.length));
  }

  const [sim] = await db.insert(simulationsTable).values({
    userId: user.id,
    level,
    status: "pending",
    totalQuestions: selected.length,
    questionIds: selected.map(q => q.id),
  }).returning();

  const simUserUpdates: Partial<typeof usersTable.$inferInsert> = { lastActiveAt: new Date() };
  if (user.planType === "free") {
    simUserUpdates.freeSimulationsUsed = sql`${usersTable.freeSimulationsUsed} + 1` as unknown as number;
  }
  await db.update(usersTable).set(simUserUpdates).where(eq(usersTable.id, user.id));

  return res.status(201).json({
    id: sim.id,
    level: sim.level,
    status: sim.status,
    score: sim.score,
    correctCount: sim.correctCount,
    totalQuestions: sim.totalQuestions,
    questions: selected.map(q => ({
      id: q.id,
      roomId: q.roomId,
      topic: q.topic,
      statement: q.statement,
      alternatives: q.alternatives,
      explanation: null,
    })),
    createdAt: sim.createdAt,
  });
});

// GET /api/simulations/:id
router.get("/simulations/:id", requireApiAuth, async (req, res) => {
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const [sim] = await db.select().from(simulationsTable).where(and(eq(simulationsTable.id, id), eq(simulationsTable.userId, user.id))).limit(1);
  if (!sim) return res.status(404).json({ error: "Simulation not found" });

  const questionIds = sim.questionIds as number[];
  const questions = questionIds.length > 0
    ? await db.select().from(questionsTable).where(inArray(questionsTable.id, questionIds))
    : [];
  const questionMap = new Map(questions.map(q => [q.id, q]));
  const orderedQuestions = questionIds.map(id => questionMap.get(id)).filter(Boolean) as typeof questions;

  return res.json({
    id: sim.id,
    level: sim.level,
    status: sim.status,
    score: sim.score,
    correctCount: sim.correctCount,
    totalQuestions: sim.totalQuestions,
    questions: orderedQuestions.map(q => ({
      id: q.id,
      roomId: q.roomId,
      topic: q.topic,
      statement: q.statement,
      alternatives: q.alternatives,
      explanation: sim.status === "completed" ? q.explanation : null,
    })),
    createdAt: sim.createdAt,
  });
});

// GET /api/simulations/:id/answers  — gabarito comentado
router.get("/simulations/:id/answers", requireApiAuth, async (req, res) => {
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const [sim] = await db.select().from(simulationsTable)
    .where(and(eq(simulationsTable.id, id), eq(simulationsTable.userId, user.id))).limit(1);
  if (!sim) return res.status(404).json({ error: "Simulation not found" });
  if (sim.status !== "completed") return res.status(400).json({ error: "Simulation not completed" });

  const questionIds = sim.questionIds as number[];
  const questions = questionIds.length > 0
    ? await db.select().from(questionsTable).where(inArray(questionsTable.id, questionIds))
    : [];
  const questionMap = new Map(questions.map(q => [q.id, q]));
  const orderedQuestions = questionIds.map(qid => questionMap.get(qid)).filter(Boolean) as typeof questions;

  const savedAnswers = (sim.answers ?? []) as Array<{ questionId: number; selectedKey: string; correct: boolean }>;
  const answerMap = new Map(savedAnswers.map(a => [a.questionId, a]));

  const items = orderedQuestions.map(q => {
    const saved = answerMap.get(q.id);
    return {
      questionId: q.id,
      statement: q.statement,
      alternatives: q.alternatives,
      selectedKey: saved?.selectedKey ?? null,
      correctKey: q.correctKey,
      correct: saved?.correct ?? false,
      explanation: q.explanation,
    };
  });

  return res.json({
    simulationId: sim.id,
    score: sim.score ?? 0,
    correctCount: sim.correctCount ?? 0,
    totalQuestions: sim.totalQuestions,
    items,
  });
});

// POST /api/simulations/:id/submit
router.post("/simulations/:id/submit", requireApiAuth, async (req, res) => {
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const parsed = SubmitSimulationBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const [sim] = await db.select().from(simulationsTable).where(and(eq(simulationsTable.id, id), eq(simulationsTable.userId, user.id))).limit(1);
  if (!sim) return res.status(404).json({ error: "Simulation not found" });

  const questionIds = sim.questionIds as number[];
  const questions = questionIds.length > 0 ? await db.select().from(questionsTable).where(inArray(questionsTable.id, questionIds)) : [];
  const questionMap = new Map(questions.map(q => [q.id, q]));

  const details = parsed.data.answers.map(a => {
    const q = questionMap.get(a.questionId);
    if (!q) return null;
    const correct = a.selectedKey === q.correctKey;
    return {
      questionId: a.questionId,
      correct,
      correctKey: q.correctKey,
      selectedKey: a.selectedKey,
      explanation: q.explanation,
    };
  }).filter(Boolean) as Array<{ questionId: number; correct: boolean; correctKey: string; selectedKey: string; explanation: string }>;

  const correctCount = details.filter(d => d.correct).length;
  const totalQuestions = questionIds.length;
  const score = totalQuestions > 0 ? (correctCount / totalQuestions) * 100 : 0;

  // Persist answers for the gabarito
  const answersToSave = details.map(d => ({
    questionId: d.questionId,
    selectedKey: d.selectedKey,
    correct: d.correct,
  }));

  await db.update(simulationsTable).set({
    status: "completed",
    score,
    correctCount,
    completedAt: new Date(),
    answers: answersToSave,
  }).where(eq(simulationsTable.id, id));

  const pointsEarned = correctCount * 10;
  await db.update(usersTable).set({ points: user.points + pointsEarned }).where(eq(usersTable.id, user.id));

  const [{ value: simCount }] = await db.select({ value: count() }).from(simulationsTable)
    .where(and(eq(simulationsTable.userId, user.id), eq(simulationsTable.status, "completed")));

  if (Number(simCount) === 1) {
    const [ach] = await db.select().from(achievementsTable).where(eq(achievementsTable.condition, "first_simulation")).limit(1);
    if (ach) {
      const exists = await db.select().from(userAchievementsTable)
        .where(and(eq(userAchievementsTable.userId, user.id), eq(userAchievementsTable.achievementId, ach.id))).limit(1);
      if (exists.length === 0) {
        await db.insert(userAchievementsTable).values({ userId: user.id, achievementId: ach.id });
      }
    }
  }

  return res.json({
    score,
    correctCount,
    totalQuestions,
    level: sim.level,
    details,
  });
});

export default router;
