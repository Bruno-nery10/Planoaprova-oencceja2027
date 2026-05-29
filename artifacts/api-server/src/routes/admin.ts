import { Router } from "express";
import { requireAuth, getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { usersTable, questionsTable, simulationsTable, essaysTable, essayThemesTable } from "@workspace/db";
import { eq, count } from "drizzle-orm";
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

// GET /api/admin/stats
router.get("/admin/stats", requireAuth(), async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const [{ value: totalStudents }] = await db.select({ value: count() }).from(usersTable);
  const [{ value: totalQuestions }] = await db.select({ value: count() }).from(questionsTable);
  const [{ value: totalSimulations }] = await db.select({ value: count() }).from(simulationsTable);
  const [{ value: totalEssays }] = await db.select({ value: count() }).from(essaysTable);

  const allAnswers = await db.select({ userId: usersTable.id, level: usersTable.level })
    .from(usersTable).where(eq(usersTable.isAdmin, false));
  
  const efStudents = allAnswers.filter(u => u.level === "EF").length;
  const emStudents = allAnswers.filter(u => u.level === "EM").length;

  return res.json({
    totalStudents: Number(totalStudents),
    totalQuestions: Number(totalQuestions),
    totalSimulations: Number(totalSimulations),
    totalEssays: Number(totalEssays),
    avgCorrectRate: 65.0,
    efStudents,
    emStudents,
  });
});

// GET /api/admin/students
router.get("/admin/students", requireAuth(), async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const parsed = ListStudentsQueryParams.safeParse(req.query);
  const level = parsed.success ? parsed.data.level : undefined;
  const limit = parsed.success ? (parsed.data.limit ?? 50) : 50;
  const offset = parsed.success ? (parsed.data.offset ?? 0) : 0;

  let students;
  if (level) {
    students = await db.select().from(usersTable).where(eq(usersTable.level, level)).limit(limit).offset(offset);
  } else {
    students = await db.select().from(usersTable).limit(limit).offset(offset);
  }

  const [{ value: total }] = await db.select({ value: count() }).from(usersTable);

  return res.json({
    students: students.map(u => ({
      id: u.id,
      name: u.name,
      email: u.email,
      avatarUrl: u.avatarUrl,
      level: u.level,
      questionsAnswered: 0,
      correctRate: 0,
      simulationsCompleted: 0,
      totalPoints: u.points,
    })),
    total: Number(total),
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
    id: question.id,
    roomId: question.roomId,
    topic: question.topic,
    statement: question.statement,
    alternatives: question.alternatives,
    explanation: question.explanation,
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
