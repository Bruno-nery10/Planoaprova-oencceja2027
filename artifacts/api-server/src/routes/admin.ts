import { Router } from "express";
import type { Request } from "express";
import { getAuth, clerkClient } from "@clerk/express";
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
  accessGrantsTable,
  adminAccessLogsTable,
  paymentsTable,
  couponRedemptionsTable,
} from "@workspace/db";
import { eq, count, sql, and, or, lt, inArray, desc } from "drizzle-orm";
import { resolvePaymentAmounts } from "../utils/wiapyFees";
import {
  AdminCreateQuestionBody,
  AdminCreateEssayThemeBody,
  ListStudentsQueryParams,
  AdminUserActionBody,
  AdminBulkUserActionBody,
  AdminAddUserBody,
} from "@workspace/api-zod";
import { requireAdmin } from "../utils/requireAdmin";

const router = Router();

const DEFAULT_EXTEND_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Record a privileged admin action against a target user for audit purposes. */
async function logAdminAction(req: Request, action: string, targetUserId: number | null): Promise<void> {
  const { userId: adminClerkId } = getAuth(req);
  let adminUserId: number | null = null;
  if (adminClerkId) {
    const [admin] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.clerkId, adminClerkId))
      .limit(1);
    adminUserId = admin?.id ?? null;
  }
  await db.insert(adminAccessLogsTable).values({
    adminUserId,
    adminClerkId: adminClerkId ?? null,
    targetUserId,
    action,
  });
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
  const filter = (req.query["filter"] as string | undefined) ?? "all";
  const limit = parsed.success ? (parsed.data.limit ?? 50) : 50;
  const offset = parsed.success ? (parsed.data.offset ?? 0) : 0;

  let students = await db.select().from(usersTable).where(eq(usersTable.isAdmin, false));

  if (level) students = students.filter(u => u.level === level);
  if (search) {
    students = students.filter(u =>
      u.name.toLowerCase().includes(search) || u.email.toLowerCase().includes(search)
    );
  }

  // Segment filters for the admin user list.
  const inactiveCutoff = Date.now() - 14 * DAY_MS;
  switch (filter) {
    case "free": students = students.filter(u => u.planType === "free"); break;
    case "essential": students = students.filter(u => u.planType === "essential"); break;
    case "premium": students = students.filter(u => u.planType === "premium"); break;
    case "legacy": students = students.filter(u => u.planType === "legacy"); break;
    case "blocked": students = students.filter(u => u.blocked); break;
    case "inactive":
      students = students.filter(u => {
        const last = u.lastActiveAt ? new Date(u.lastActiveAt).getTime() : new Date(u.createdAt).getTime();
        return last < inactiveCutoff;
      });
      break;
    default: break; // "all"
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
      : (u.lastActiveAt ? new Date(u.lastActiveAt).toISOString() : null);

    return {
      id: u.id,
      name: u.name,
      email: u.email,
      avatarUrl: u.avatarUrl,
      level: u.level,
      planType: u.planType,
      blocked: u.blocked,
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

// Builds the detailed per-student stats payload shared by the stats endpoint and
// the read-only "view as student" endpoint. Returns null if the user is missing.
async function computeStudentStats(userId: number) {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user) return null;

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
    : (user.lastActiveAt ? new Date(user.lastActiveAt).toISOString() : null);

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

  return {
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
  };
}

// GET /api/admin/users/:id/stats
router.get("/admin/users/:id/stats", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const userId = parseInt(req.params["id"] as string);
  if (isNaN(userId)) return res.status(400).json({ error: "Invalid id" });

  const stats = await computeStudentStats(userId);
  if (!stats) return res.status(404).json({ error: "User not found" });
  return res.json(stats);
});

// GET /api/admin/users/:id/view-as — read-only student view; logs the access
router.get("/admin/users/:id/view-as", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const userId = parseInt(req.params["id"] as string);
  if (isNaN(userId)) return res.status(400).json({ error: "Invalid id" });

  const stats = await computeStudentStats(userId);
  if (!stats) return res.status(404).json({ error: "User not found" });

  await logAdminAction(req, "view_as_student", userId);
  return res.json(stats);
});

// Apply a single admin action to a user row. Returns false if the action was a
// no-op because the target was not found.
async function applyUserAction(action: string, userId: number, days?: number): Promise<boolean> {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user) return false;

  switch (action) {
    case "grant_essential":
      await db.update(usersTable).set({ planType: "essential", planExpiresAt: null }).where(eq(usersTable.id, userId));
      break;
    case "grant_premium":
      await db.update(usersTable).set({ planType: "premium", planExpiresAt: null }).where(eq(usersTable.id, userId));
      break;
    case "remove_premium":
      // Never gate legacy (Fundador) users — only downgrade paid users.
      if (user.planType === "premium" || user.planType === "essential") {
        await db.update(usersTable).set({ planType: "free", planExpiresAt: null }).where(eq(usersTable.id, userId));
      }
      break;
    case "reset_trial":
      await db.update(usersTable).set({
        freeQuestionsUsed: 0,
        freeSimulationsUsed: 0,
        freeAiInteractionsUsed: 0,
        trialExtendedUntil: new Date(Date.now() + DAY_MS),
      }).where(eq(usersTable.id, userId));
      break;
    case "extend_trial": {
      const addDays = days && days > 0 ? days : DEFAULT_EXTEND_DAYS;
      const base = user.trialExtendedUntil && user.trialExtendedUntil.getTime() > Date.now()
        ? user.trialExtendedUntil.getTime()
        : Date.now();
      await db.update(usersTable)
        .set({ trialExtendedUntil: new Date(base + addDays * DAY_MS) })
        .where(eq(usersTable.id, userId));
      break;
    }
    case "block":
      await db.update(usersTable).set({ blocked: true }).where(eq(usersTable.id, userId));
      break;
    case "unblock":
      await db.update(usersTable).set({ blocked: false }).where(eq(usersTable.id, userId));
      break;
    case "delete":
      await db.delete(usersTable).where(eq(usersTable.id, userId));
      break;
    default:
      return false;
  }
  return true;
}

// POST /api/admin/users/:id/action — single-user admin action
router.post("/admin/users/:id/action", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const userId = parseInt(req.params["id"] as string);
  if (isNaN(userId)) return res.status(400).json({ error: "Invalid id" });

  const parsed = AdminUserActionBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const ok = await applyUserAction(parsed.data.action, userId, parsed.data.days);
  if (!ok) return res.status(404).json({ error: "User not found" });

  await logAdminAction(req, parsed.data.action, userId);
  return res.json({ success: true, updated: 1 });
});

// POST /api/admin/users/bulk — bulk admin action
router.post("/admin/users/bulk", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const parsed = AdminBulkUserActionBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  let updated = 0;
  for (const id of parsed.data.ids) {
    const ok = await applyUserAction(parsed.data.action, id, parsed.data.days);
    if (ok) {
      updated++;
      await logAdminAction(req, `bulk_${parsed.data.action}`, id);
    }
  }
  return res.json({ success: true, updated });
});

// POST /api/admin/users/add — manual add user by email
router.post("/admin/users/add", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const parsed = AdminAddUserBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const email = parsed.data.email.trim().toLowerCase();
  const planType = parsed.data.planType ?? "premium";

  const [existing] = await db
    .select()
    .from(usersTable)
    .where(sql`lower(${usersTable.email}) = ${email}`)
    .limit(1);

  if (existing) {
    // Already registered — upgrade immediately (free -> essential/premium, or essential -> premium).
    if (
      (existing.planType === "free" && (planType === "essential" || planType === "premium")) ||
      (existing.planType === "essential" && planType === "premium")
    ) {
      await db.update(usersTable).set({ planType, planExpiresAt: null }).where(eq(usersTable.id, existing.id));
    }
    await logAdminAction(req, "add_user_existing", existing.id);
    return res.json({ success: true, applied: true, message: "Usuário já cadastrado — plano atualizado." });
  }

  // Not registered yet — pre-authorize via an access grant, consumed on first login.
  await db.insert(accessGrantsTable).values({
    email,
    planType,
    note: parsed.data.note ?? null,
  });
  await logAdminAction(req, "add_user_grant", null);
  return res.json({
    success: true,
    applied: false,
    message: "Convite registrado. O acesso será liberado no primeiro login deste e-mail.",
  });
});

// GET /api/admin/dashboard — high-level metrics
router.get("/admin/dashboard", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const allUsers = await db
    .select({ planType: usersTable.planType, blocked: usersTable.blocked, createdAt: usersTable.createdAt })
    .from(usersTable)
    .where(eq(usersTable.isAdmin, false));

  const now = Date.now();
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const weekAgo = now - 7 * DAY_MS;
  const startOfMonth = new Date(); startOfMonth.setDate(1); startOfMonth.setHours(0, 0, 0, 0);

  const totalUsers = allUsers.length;
  const freeUsers = allUsers.filter(u => u.planType === "free").length;
  const essentialUsers = allUsers.filter(u => u.planType === "essential").length;
  const premiumUsers = allUsers.filter(u => u.planType === "premium").length;
  const legacyUsers = allUsers.filter(u => u.planType === "legacy").length;
  const blockedUsers = allUsers.filter(u => u.blocked).length;
  const newToday = allUsers.filter(u => new Date(u.createdAt).getTime() >= startOfToday.getTime()).length;
  const newThisWeek = allUsers.filter(u => new Date(u.createdAt).getTime() >= weekAgo).length;

  const conversionBase = freeUsers + essentialUsers + premiumUsers;
  const conversionRate = conversionBase > 0
    ? parseFloat((((essentialUsers + premiumUsers) / conversionBase) * 100).toFixed(1))
    : 0;

  const payments = await db
    .select({
      amountCents: paymentsTable.amountCents,
      feeCents: paymentsTable.feeCents,
      netAmountCents: paymentsTable.netAmountCents,
      status: paymentsTable.status,
      createdAt: paymentsTable.createdAt,
    })
    .from(paymentsTable);

  const PAID_STATUS_SET = new Set([
    "paid",
    "approved",
    "completed",
    "aprovado",
    "pago",
    "confirmed",
    "confirmado",
    "purchase.approved",
    "payment.approved",
    "payment.paid",
    "pix.paid",
    "subscription.active",
    "subscription.renewed",
  ]);
  const PENDING_STATUS_SET = new Set([
    "pending",
    "waiting_payment",
    "waiting",
    "created",
    "open",
    "unpaid",
    "pix_generated",
    "pix.created",
    "pix_created",
    "payment.pending",
    "payment.created",
    "charge.created",
    "pendente",
    "aguardando",
    "aguardando_pagamento",
    "gerado",
    "em_aberto",
    "analise",
    "in_analysis",
  ]);

  const paidPayments = payments.filter((p) => PAID_STATUS_SET.has((p.status ?? "").toLowerCase()));
  const pendingPayments = payments.filter((p) => PENDING_STATUS_SET.has((p.status ?? "").toLowerCase()));

  const getNetCents = (p: { amountCents: number; feeCents: number; netAmountCents: number }) =>
    p.netAmountCents > 0 || p.feeCents > 0
      ? p.netAmountCents
      : resolvePaymentAmounts(p.amountCents).netAmountCents;

  const revenueTotalCents = paidPayments.reduce((sum, p) => sum + getNetCents(p), 0);
  const revenueMonthCents = paidPayments
    .filter(p => new Date(p.createdAt).getTime() >= startOfMonth.getTime())
    .reduce((sum, p) => sum + getNetCents(p), 0);
  const revenueTodayCents = paidPayments
    .filter(p => new Date(p.createdAt).getTime() >= startOfToday.getTime())
    .reduce((sum, p) => sum + getNetCents(p), 0);
  const grossRevenueTotalCents = paidPayments.reduce((sum, p) => sum + p.amountCents, 0);
  const pendingPaymentsCount = pendingPayments.length;
  const pendingRevenueCents = pendingPayments.reduce((sum, p) => sum + getNetCents(p), 0);

  const couponStats = await db
    .select({
      code: couponRedemptionsTable.couponCode,
      uses: sql<number>`count(*)::int`,
      revenueCents: sql<number>`coalesce(sum(${couponRedemptionsTable.amountCents}), 0)::int`,
    })
    .from(couponRedemptionsTable)
    .groupBy(couponRedemptionsTable.couponCode);

  const topCoupons = couponStats
    .map(c => ({ code: c.code, uses: Number(c.uses), revenueCents: Number(c.revenueCents) }))
    .sort((a, b) => b.uses - a.uses)
    .slice(0, 5);

  return res.json({
    totalUsers,
    freeUsers,
    essentialUsers,
    premiumUsers,
    legacyUsers,
    blockedUsers,
    newToday,
    newThisWeek,
    conversionRate,
    revenueTotalCents,
    revenueMonthCents,
    revenueTodayCents,
    grossRevenueTotalCents,
    pendingPaymentsCount,
    pendingRevenueCents,
    topCoupons,
  });
});

// GET /api/admin/payments — list payments with pending status and net values after Wiapy fee
router.get("/admin/payments", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const statusFilter = String(req.query["status"] ?? "all").toLowerCase();

  const rows = await db
    .select({
      payment: paymentsTable,
      userName: usersTable.name,
    })
    .from(paymentsTable)
    .leftJoin(usersTable, eq(paymentsTable.userId, usersTable.id))
    .orderBy(desc(paymentsTable.createdAt));

  const PAID_SET = new Set([
    "paid", "approved", "completed", "aprovado", "pago", "confirmed", "confirmado",
    "purchase.approved", "payment.approved", "payment.paid", "pix.paid",
    "subscription.active", "subscription.renewed",
  ]);
  const PENDING_SET = new Set([
    "pending", "waiting_payment", "waiting", "created", "open", "unpaid",
    "pix_generated", "pix.created", "pix_created", "payment.pending",
    "payment.created", "charge.created", "pendente", "aguardando",
    "aguardando_pagamento", "gerado", "em_aberto", "analise", "in_analysis",
  ]);

  const normalizeStatus = (raw: string): "paid" | "pending" | "canceled" => {
    const s = (raw ?? "").toLowerCase();
    if (PAID_SET.has(s)) return "paid";
    if (PENDING_SET.has(s)) return "pending";
    return "canceled";
  };

  const enriched = rows.map(({ payment, userName }) => {
    const resolved =
      payment.netAmountCents > 0 || payment.feeCents > 0
        ? {
            amountCents: payment.amountCents,
            feeCents: payment.feeCents,
            netAmountCents: payment.netAmountCents,
          }
        : resolvePaymentAmounts(payment.amountCents);
    const normStatus = normalizeStatus(payment.status);
    return {
      id: payment.id,
      userId: payment.userId,
      userName: userName ?? null,
      email: payment.email,
      planType: payment.planType ?? (payment.amountCents > 0 && payment.amountCents <= 3290 ? "essential" : "premium"),
      amountCents: resolved.amountCents,
      feeCents: resolved.feeCents,
      netAmountCents: resolved.netAmountCents,
      couponCode: payment.couponCode,
      provider: payment.provider,
      externalId: payment.externalId,
      status: normStatus,
      createdAt: payment.createdAt,
    };
  });

  const paidRows = enriched.filter((r) => r.status === "paid");
  const pendingRows = enriched.filter((r) => r.status === "pending");
  const canceledRows = enriched.filter((r) => r.status === "canceled");

  const filtered =
    statusFilter === "paid"
      ? paidRows
      : statusFilter === "pending"
      ? pendingRows
      : statusFilter === "canceled"
      ? canceledRows
      : enriched;

  return res.json({
    payments: filtered,
    summary: {
      paidCount: paidRows.length,
      pendingCount: pendingRows.length,
      canceledCount: canceledRows.length,
      grossTotalCents: paidRows.reduce((s, r) => s + r.amountCents, 0),
      feesTotalCents: paidRows.reduce((s, r) => s + r.feeCents, 0),
      netTotalCents: paidRows.reduce((s, r) => s + r.netAmountCents, 0),
      pendingAmountCents: pendingRows.reduce((s, r) => s + r.netAmountCents, 0),
    },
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
