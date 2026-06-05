import { Router } from "express";
import { requireAuth, getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import {
  usersTable,
  questionsTable,
  simulationsTable,
  essaysTable,
  essayThemesTable,
  userAnswersTable,
  roomsTable,
  achievementsTable,
  userAchievementsTable,
} from "@workspace/db";
import { eq, count, sql, and } from "drizzle-orm";
import { AdminCreateQuestionBody, AdminCreateEssayThemeBody, ListStudentsQueryParams } from "@workspace/api-zod";

const router = Router();

async function requireAdmin(req: any, res: any): Promise<typeof usersTable.$inferSelect | null> {
  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user || !user.isAdmin) {
    res.status(403).json({ error: "Admin access required" });
    return null;
  }
  return user;
}

function computeStreak(answers: Array<{ createdAt: Date }>): number {
  if (answers.length === 0) return 0;
  const days = Array.from(
    new Set(answers.map(a => new Date(a.createdAt).toISOString().split("T")[0]))
  ).sort().reverse();

  let streak = 0;
  const today = new Date().toISOString().split("T")[0];
  let cursor = today;

  for (const day of days) {
    if (day === cursor) {
      streak++;
      const prev = new Date(cursor!);
      prev.setDate(prev.getDate() - 1);
      cursor = prev.toISOString().split("T")[0];
    } else {
      break;
    }
  }
  return streak;
}

// GET /api/admin/stats
router.get("/admin/stats", requireAuth(), async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const [{ value: totalQuestions }] = await db.select({ value: count() }).from(questionsTable);
  const [{ value: totalSimulations }] = await db.select({ value: count() }).from(simulationsTable);
  const [{ value: totalEssays }] = await db.select({ value: count() }).from(essaysTable);

  const allAnswers = await db.select({
    userId: userAnswersTable.userId,
    correct: userAnswersTable.correct,
    createdAt: userAnswersTable.createdAt,
  }).from(userAnswersTable);

  const totalQuestionsAnswered = allAnswers.length;
  const totalCorrect = allAnswers.filter(a => a.correct).length;
  const avgCorrectRate = totalQuestionsAnswered > 0
    ? parseFloat(((totalCorrect / totalQuestionsAnswered) * 100).toFixed(1))
    : 0;

  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const activeUserIds = new Set(
    allAnswers
      .filter(a => new Date(a.createdAt) >= weekAgo)
      .map(a => a.userId)
  );
  const activeStudentsThisWeek = activeUserIds.size;

  const allUsers = await db.select({ level: usersTable.level, isAdmin: usersTable.isAdmin }).from(usersTable);
  const students = allUsers.filter(u => !u.isAdmin);
  const efStudents = students.filter(u => u.level === "EF").length;
  const emStudents = students.filter(u => u.level === "EM").length;

  return res.json({
    totalStudents: students.length,
    totalQuestions: Number(totalQuestions),
    totalSimulations: Number(totalSimulations),
    totalEssays: Number(totalEssays),
    avgCorrectRate,
    activeStudentsThisWeek,
    totalQuestionsAnswered,
    efStudents,
    emStudents,
  });
});

async function handleListUsers(req: any, res: any) {
  const parsed = ListStudentsQueryParams.safeParse(req.query);
  const level = parsed.success ? parsed.data.level : undefined;
  const search = (req.query["search"] as string | undefined)?.toLowerCase();
  const limit = parsed.success ? (parsed.data.limit ?? 50) : 50;
  const offset = parsed.success ? (parsed.data.offset ?? 0) : 0;

  let students = await db.select().from(usersTable).where(eq(usersTable.isAdmin, false));

  if (level) students = students.filter(u => u.level === level);
  if (search) {
    students = students.filter(u =>
      u.name.toLowerCase().includes(search) || u.email.toLowerCase().includes(search)
    );
  }

  const total = students.length;
  const page = students.slice(offset, offset + limit);

  const allAnswers = await db.select({
    userId: userAnswersTable.userId,
    correct: userAnswersTable.correct,
    createdAt: userAnswersTable.createdAt,
  }).from(userAnswersTable);
  const completedSims = await db.select({ userId: simulationsTable.userId })
    .from(simulationsTable).where(eq(simulationsTable.status, "completed"));

  const result = page.map(u => {
    const userAnswers = allAnswers.filter(a => a.userId === u.id);
    const correctAnswers = userAnswers.filter(a => a.correct).length;
    const correctRate = userAnswers.length > 0
      ? parseFloat(((correctAnswers / userAnswers.length) * 100).toFixed(1))
      : 0;
    const simulationsCompleted = completedSims.filter(s => s.userId === u.id).length;
    const timestamps = userAnswers.map(a => new Date(a.createdAt).getTime());
    const lastAccessAt = timestamps.length > 0
      ? new Date(Math.max(...timestamps)).toISOString()
      : null;

    return {
      id: u.id,
      name: u.name,
      email: u.email,
      avatarUrl: u.avatarUrl,
      level: u.level,
      questionsAnswered: userAnswers.length,
      correctRate,
      simulationsCompleted,
      totalPoints: u.points,
      createdAt: u.createdAt.toISOString(),
      lastAccessAt,
    };
  });

  return res.json({ students: result, total });
}

// GET /api/admin/users — primary endpoint
router.get("/admin/users", requireAuth(), async (req, res) => {
  if (!await requireAdmin(req, res)) return;
  return handleListUsers(req, res);
});

// GET /api/admin/students — kept for backward compatibility
router.get("/admin/students", requireAuth(), async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const parsed = ListStudentsQueryParams.safeParse(req.query);
  const level = parsed.success ? parsed.data.level : undefined;
  const search = (req.query["search"] as string | undefined)?.toLowerCase();
  const limit = parsed.success ? (parsed.data.limit ?? 50) : 50;
  const offset = parsed.success ? (parsed.data.offset ?? 0) : 0;

  let students = await db.select().from(usersTable).where(eq(usersTable.isAdmin, false));

  if (level) students = students.filter(u => u.level === level);
  if (search) {
    students = students.filter(u =>
      u.name.toLowerCase().includes(search) || u.email.toLowerCase().includes(search)
    );
  }

  const total = students.length;
  const page = students.slice(offset, offset + limit);

  const allAnswers = await db.select({ userId: userAnswersTable.userId, correct: userAnswersTable.correct })
    .from(userAnswersTable);
  const completedSims = await db.select({ userId: simulationsTable.userId })
    .from(simulationsTable).where(eq(simulationsTable.status, "completed"));

  const allAnswersWithDate = await db.select({
    userId: userAnswersTable.userId,
    correct: userAnswersTable.correct,
    createdAt: userAnswersTable.createdAt,
  }).from(userAnswersTable);

  const result = page.map(u => {
    const userAnswers = allAnswers.filter(a => a.userId === u.id);
    const correctAnswers = userAnswers.filter(a => a.correct).length;
    const correctRate = userAnswers.length > 0
      ? parseFloat(((correctAnswers / userAnswers.length) * 100).toFixed(1))
      : 0;
    const simulationsCompleted = completedSims.filter(s => s.userId === u.id).length;

    const userAnswerDates = allAnswersWithDate
      .filter(a => a.userId === u.id)
      .map(a => new Date(a.createdAt).getTime());
    const lastAccessAt = userAnswerDates.length > 0
      ? new Date(Math.max(...userAnswerDates)).toISOString()
      : null;

    return {
      id: u.id,
      name: u.name,
      email: u.email,
      avatarUrl: u.avatarUrl,
      level: u.level,
      questionsAnswered: userAnswers.length,
      correctRate,
      simulationsCompleted,
      totalPoints: u.points,
      createdAt: u.createdAt.toISOString(),
      lastAccessAt,
    };
  });

  return res.json({ students: result, total });
});

// GET /api/admin/users/:id/stats
router.get("/admin/users/:id/stats", requireAuth(), async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const userId = parseInt(req.params["id"] as string);
  if (isNaN(userId)) return res.status(400).json({ error: "Invalid id" });

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const allAnswers = await db.select().from(userAnswersTable).where(eq(userAnswersTable.userId, userId));
  const questionsAnswered = allAnswers.length;
  const correctAnswers = allAnswers.filter(a => a.correct).length;
  const correctRate = questionsAnswered > 0
    ? parseFloat(((correctAnswers / questionsAnswered) * 100).toFixed(1))
    : 0;

  const allSims = await db.select().from(simulationsTable)
    .where(eq(simulationsTable.userId, userId));
  const completedSims = allSims.filter(s => s.status === "completed");
  const simulationsCompleted = completedSims.length;

  const userEssays = await db.select().from(essaysTable)
    .where(eq(essaysTable.userId, userId));
  const essaysSubmitted = userEssays.length;

  const streak = computeStreak(allAnswers.map(a => ({ createdAt: new Date(a.createdAt) })));

  const lastAccessAt = allAnswers.length > 0
    ? new Date(Math.max(...allAnswers.map(a => new Date(a.createdAt).getTime()))).toISOString()
    : null;

  const rooms = user.level
    ? await db.select().from(roomsTable).where(eq(roomsTable.level, user.level))
    : await db.select().from(roomsTable);

  const allRoomQuestions = await db.select({ id: questionsTable.id, roomId: questionsTable.roomId })
    .from(questionsTable);

  const roomProgress = rooms.map(room => {
    const roomQIds = new Set(allRoomQuestions.filter(q => q.roomId === room.id).map(q => q.id));
    const roomAnswers = allAnswers.filter(a => roomQIds.has(a.questionId));
    const roomCorrect = roomAnswers.filter(a => a.correct).length;
    const roomCorrectRate = roomAnswers.length > 0
      ? parseFloat(((roomCorrect / roomAnswers.length) * 100).toFixed(1))
      : 0;
    return {
      roomId: room.id,
      roomName: room.name,
      subject: room.subject,
      questionsAnswered: roomAnswers.length,
      correctRate: roomCorrectRate,
    };
  });

  const userAchievs = await db.select().from(userAchievementsTable)
    .where(eq(userAchievementsTable.userId, userId));

  const achievsDefs = userAchievs.length > 0
    ? await db.select().from(achievementsTable)
        .where(sql`${achievementsTable.id} = ANY(ARRAY[${sql.raw(userAchievs.map(a => a.achievementId).join(","))}]::int[])`)
    : [];

  const achievements = userAchievs.map(ua => {
    const def = achievsDefs.find(d => d.id === ua.achievementId);
    return {
      id: ua.achievementId,
      title: def?.title ?? "Conquista",
      description: def?.description ?? "",
      icon: def?.icon ?? "🏆",
      unlockedAt: ua.unlockedAt.toISOString(),
    };
  });

  const recentSimulations = [...allSims]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 10)
    .map(s => ({
      id: s.id,
      level: s.level,
      status: s.status,
      score: s.score ?? null,
      correctCount: s.correctCount ?? null,
      totalQuestions: s.totalQuestions,
      completedAt: s.completedAt ? s.completedAt.toISOString() : null,
    }));

  const recentEssays = [...userEssays]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 10)
    .map(e => ({
      id: e.id,
      status: e.status,
      score: e.score ?? null,
      wordCount: e.wordCount,
      createdAt: e.createdAt.toISOString(),
    }));

  return res.json({
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl ?? null,
    level: user.level ?? null,
    points: user.points,
    createdAt: user.createdAt.toISOString(),
    lastAccessAt,
    questionsAnswered,
    correctRate,
    simulationsCompleted,
    essaysSubmitted,
    streak,
    roomProgress,
    achievements,
    recentSimulations,
    recentEssays,
  });
});

// POST /api/admin/questions
router.post("/admin/questions", requireAuth(), async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const parsed = AdminCreateQuestionBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const [question] = await db.insert(questionsTable).values({
    roomId: parsed.data.roomId,
    topic: parsed.data.topic,
    statement: parsed.data.statement,
    alternatives: parsed.data.alternatives,
    correctKey: parsed.data.correctKey,
    explanation: parsed.data.explanation,
  }).returning();

  return res.status(201).json({
    id: question!.id,
    roomId: question!.roomId,
    topic: question!.topic,
    statement: question!.statement,
    alternatives: question!.alternatives,
    explanation: question!.explanation,
  });
});

// POST /api/admin/essay-themes
router.post("/admin/essay-themes", requireAuth(), async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const parsed = AdminCreateEssayThemeBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const [theme] = await db.insert(essayThemesTable).values({
    title: parsed.data.title,
    description: parsed.data.description,
    level: parsed.data.level,
  }).returning();

  return res.status(201).json(theme);
});

export default router;
