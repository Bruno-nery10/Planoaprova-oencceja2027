import { Router } from "express";
import { requireAuth, getAuth, clerkClient } from "@clerk/express";
import { timingSafeEqual } from "crypto";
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
import { eq, count, sql, and, or, lt } from "drizzle-orm";
import { AdminCreateQuestionBody, AdminCreateEssayThemeBody, ListStudentsQueryParams } from "@workspace/api-zod";

const router = Router();

function checkAdminKey(req: any): boolean {
  const adminKey = process.env.ADMIN_KEY;
  if (!adminKey) return false;
  const authHeader = req.headers["authorization"] as string | undefined;
  if (!authHeader?.startsWith("Bearer ")) return false;
  const provided = authHeader.slice(7);
  if (provided.length !== adminKey.length) return false;
  try {
    return timingSafeEqual(Buffer.from(provided), Buffer.from(adminKey));
  } catch {
    return false;
  }
}

async function requireAdmin(req: any, res: any): Promise<boolean> {
  if (checkAdminKey(req)) return true;

  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, userId)).limit(1);
  if (!user || !user.isAdmin) {
    res.status(403).json({ error: "Admin access required" });
    return false;
  }
  return true;
}

// POST /api/admin/session — validate admin key (no Clerk auth required)
router.post("/admin/session", async (req, res) => {
  const adminKey = process.env.ADMIN_KEY;
  if (!adminKey) {
    return res.status(503).json({ error: "Admin key not configured" });
  }
  const { key } = req.body as { key?: string };
  if (!key) {
    return res.status(400).json({ error: "Missing key" });
  }
  let valid = false;
  if (key.length === adminKey.length) {
    try {
      valid = timingSafeEqual(Buffer.from(key), Buffer.from(adminKey));
    } catch {
      valid = false;
    }
  }
  if (!valid) {
    return res.status(401).json({ error: "Senha inválida" });
  }
  return res.json({ success: true });
});

// POST /api/admin/fix-names — batch-update users whose name is "Aluno"/blank from Clerk
router.post("/admin/fix-names", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;

  const usersToFix = await db
    .select({ id: usersTable.id, clerkId: usersTable.clerkId, email: usersTable.email, avatarUrl: usersTable.avatarUrl })
    .from(usersTable)
    .where(
      or(
        eq(usersTable.name, "Aluno"),
        eq(usersTable.name, ""),
        sql`trim(${usersTable.name}) = ''`
      )
    );

  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const user of usersToFix) {
    try {
      const clerkUser = await clerkClient.users.getUser(user.clerkId);
      const name = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ").trim();
      if (!name) { skipped++; continue; }

      const primaryEmailObj = clerkUser.emailAddresses.find(
        (e) => e.id === clerkUser.primaryEmailAddressId
      );
      const clerkEmail = primaryEmailObj?.emailAddress || clerkUser.emailAddresses[0]?.emailAddress;
      // Only overwrite email if current is a placeholder
      const email = (!user.email || user.email.endsWith("@placeholder.com")) && clerkEmail
        ? clerkEmail
        : user.email;
      // Only set avatarUrl if not already stored
      const avatarUrl = user.avatarUrl || clerkUser.imageUrl || null;

      await db.update(usersTable).set({ name, email, avatarUrl }).where(eq(usersTable.id, user.id));
      updated++;
    } catch (err: any) {
      errors.push(user.clerkId);
    }
  }

  return res.json({ total: usersToFix.length, updated, skipped, errors });
});

// POST /api/admin/backfill-legacy — one-time grandfather of pre-freemium users.
// Sets plan_type='legacy' for every "free" user created before the freemium
// launch. Idempotent and future-safe: the cutoff is fixed, so users who sign
// up after launch are never affected, and re-running has no effect.
const FREEMIUM_LAUNCH_CUTOFF = new Date("2026-06-17T20:31:15.000Z");
router.post("/admin/backfill-legacy", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;

  const updated = await db
    .update(usersTable)
    .set({ planType: "legacy" })
    .where(and(eq(usersTable.planType, "free"), lt(usersTable.createdAt, FREEMIUM_LAUNCH_CUTOFF)))
    .returning({ id: usersTable.id });

  return res.json({ cutoff: FREEMIUM_LAUNCH_CUTOFF.toISOString(), updated: updated.length });
});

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
router.get("/admin/stats", async (req, res) => {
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
      planType: u.planType,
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
router.get("/admin/users", async (req, res) => {
  if (!await requireAdmin(req, res)) return;
  return handleListUsers(req, res);
});

// GET /api/admin/students — kept for backward compatibility
router.get("/admin/students", async (req, res) => {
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
      planType: u.planType,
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
router.get("/admin/users/:id/stats", async (req, res) => {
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
router.post("/admin/questions", async (req, res) => {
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
router.post("/admin/essay-themes", async (req, res) => {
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
