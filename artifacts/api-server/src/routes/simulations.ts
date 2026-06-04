import { Router } from "express";
import { requireAuth, getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { simulationsTable, questionsTable, usersTable, roomsTable, achievementsTable, userAchievementsTable, userAnswersTable } from "@workspace/db";
import { eq, and, inArray, count } from "drizzle-orm";
import { CreateSimulationBody, SubmitSimulationBody } from "@workspace/api-zod";

const router = Router();

function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// GET /api/simulations
router.get("/simulations", requireAuth(), async (req, res) => {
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
router.post("/simulations", requireAuth(), async (req, res) => {
  const parsed = CreateSimulationBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const { level, roomIds, questionCount = 20 } = parsed.data;

  const levelRooms = await db.select().from(roomsTable).where(eq(roomsTable.level, level));
  const targetRoomIds = roomIds?.length ? roomIds : levelRooms.map(r => r.id);

  const allQuestions = targetRoomIds.length > 0
    ? await db.select().from(questionsTable).where(inArray(questionsTable.roomId, targetRoomIds))
    : [];

  // ── Smart rotation: prioritise questions the student hasn't answered yet ──
  const answeredRows = await db
    .select({ questionId: userAnswersTable.questionId })
    .from(userAnswersTable)
    .where(eq(userAnswersTable.userId, user.id));
  const answeredIds = new Set(answeredRows.map(r => r.questionId));

  // Also collect question IDs from the last 3 completed simulations to further
  // reduce repetition even among already-answered questions.
  const recentSims = await db
    .select()
    .from(simulationsTable)
    .where(and(eq(simulationsTable.userId, user.id), eq(simulationsTable.status, "completed")))
    .limit(3);
  const recentSimIds = new Set(
    recentSims.flatMap(s => (s.questionIds as number[]))
  );

  // Priority tiers:
  // 1. Never answered by this student
  // 2. Answered before but not in a recent simulation
  // 3. Recently used (last 3 completed sims)
  const neverAnswered   = shuffleArray(allQuestions.filter(q => !answeredIds.has(q.id)));
  const answeredNotRecent = shuffleArray(allQuestions.filter(q => answeredIds.has(q.id) && !recentSimIds.has(q.id)));
  const recentlyUsed    = shuffleArray(allQuestions.filter(q => recentSimIds.has(q.id)));

  const prioritised = [...neverAnswered, ...answeredNotRecent, ...recentlyUsed];
  const selected = prioritised.slice(0, questionCount);

  const [sim] = await db.insert(simulationsTable).values({
    userId: user.id,
    level,
    status: "pending",
    totalQuestions: selected.length,
    questionIds: selected.map(q => q.id),
  }).returning();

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
router.get("/simulations/:id", requireAuth(), async (req, res) => {
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const [sim] = await db.select().from(simulationsTable).where(and(eq(simulationsTable.id, id), eq(simulationsTable.userId, user.id))).limit(1);
  if (!sim) return res.status(404).json({ error: "Simulation not found" });

  const questionIds = sim.questionIds as number[];
  const questions = questionIds.length > 0 ? await db.select().from(questionsTable).where(inArray(questionsTable.id, questionIds)) : [];

  return res.json({
    id: sim.id,
    level: sim.level,
    status: sim.status,
    score: sim.score,
    correctCount: sim.correctCount,
    totalQuestions: sim.totalQuestions,
    questions: questions.map(q => ({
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

// POST /api/simulations/:id/submit
router.post("/simulations/:id/submit", requireAuth(), async (req, res) => {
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
  const score = details.length > 0 ? (correctCount / details.length) * 100 : 0;

  await db.update(simulationsTable).set({
    status: "completed",
    score,
    correctCount,
    completedAt: new Date(),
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
    totalQuestions: details.length,
    level: sim.level,
    details,
  });
});

export default router;
