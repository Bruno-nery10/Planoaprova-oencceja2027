import { Router, type IRouter } from "express";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db, questionsTable, roomsTable, knowledgeDocumentsTable } from "@workspace/db";
import { requireAdmin } from "../utils/requireAdmin";
import {
  computeQuestionHash,
  extractQuestionsFromDocument,
} from "../services/questionExtractor";

const router: IRouter = Router();

// GET /api/admin/questions — list & filter questions + review queue counts
router.get("/admin/questions", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;

  const roomIdParam = req.query["roomId"] ? Number(req.query["roomId"]) : undefined;
  const reviewStatus = req.query["reviewStatus"] as string | undefined;
  const difficulty = req.query["difficulty"] as string | undefined;
  const sourceDocumentId = req.query["sourceDocumentId"]
    ? Number(req.query["sourceDocumentId"])
    : undefined;
  const search = (req.query["search"] as string | undefined)?.trim();
  const limit = Math.min(Number(req.query["limit"] ?? 50), 100);
  const offset = Math.max(Number(req.query["offset"] ?? 0), 0);

  const conditions = [];
  if (roomIdParam && Number.isInteger(roomIdParam)) {
    conditions.push(eq(questionsTable.roomId, roomIdParam));
  }
  if (reviewStatus && reviewStatus !== "all") {
    conditions.push(eq(questionsTable.reviewStatus, reviewStatus));
  }
  if (difficulty && difficulty !== "all") {
    conditions.push(eq(questionsTable.difficulty, difficulty));
  }
  if (sourceDocumentId && Number.isInteger(sourceDocumentId)) {
    conditions.push(eq(questionsTable.sourceDocumentId, sourceDocumentId));
  }
  if (search) {
    conditions.push(
      or(
        ilike(questionsTable.statement, `%${search}%`),
        ilike(questionsTable.topic, `%${search}%`),
        ilike(questionsTable.contentGroup, `%${search}%`),
      ),
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [questions, countsRows, rooms, docs] = await Promise.all([
    db
      .select()
      .from(questionsTable)
      .where(whereClause)
      .orderBy(desc(questionsTable.id))
      .limit(limit)
      .offset(offset),
    db
      .select({
        reviewStatus: questionsTable.reviewStatus,
        count: sql<number>`count(*)::int`,
      })
      .from(questionsTable)
      .groupBy(questionsTable.reviewStatus),
    db.select().from(roomsTable).orderBy(roomsTable.sortOrder, roomsTable.id),
    db
      .select({
        id: knowledgeDocumentsTable.id,
        title: knowledgeDocumentsTable.title,
        subject: knowledgeDocumentsTable.subject,
        status: knowledgeDocumentsTable.status,
      })
      .from(knowledgeDocumentsTable),
  ]);

  const countMap = new Map(countsRows.map((r) => [r.reviewStatus, Number(r.count)]));
  const confirmed = countMap.get("confirmed") ?? 0;
  const pendingReview = countMap.get("pending_review") ?? 0;
  const rejected = countMap.get("rejected") ?? 0;

  return res.json({
    questions,
    summary: {
      total: confirmed + pendingReview + rejected,
      confirmed,
      pendingReview,
      rejected,
    },
    rooms,
    documents: docs.filter((d) => d.status === "completed"),
  });
});

// POST /api/admin/questions/extract/:documentId — extract questions from an indexed PDF
router.post("/admin/questions/extract/:documentId", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const documentId = parseInt(req.params["documentId"] as string);
  if (isNaN(documentId)) return res.status(400).json({ error: "documentId inválido" });

  const maxWindows = Math.min(Number(req.body?.maxWindows ?? 40), 100);
  const result = await extractQuestionsFromDocument(documentId, { maxWindows });
  return res.json(result);
});

// PATCH /api/admin/questions/:id — review, confirm gabarito, or edit question metadata
router.patch("/admin/questions/:id", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "ID inválido" });

  const [existing] = await db
    .select()
    .from(questionsTable)
    .where(eq(questionsTable.id, id))
    .limit(1);
  if (!existing) return res.status(404).json({ error: "Questão não encontrada" });

  const body = req.body as Partial<{
    roomId: number;
    topic: string;
    contentGroup: string;
    difficulty: string;
    statement: string;
    alternatives: Array<{ key: string; text: string }>;
    correctKey: string;
    explanation: string;
    reviewStatus: "confirmed" | "pending_review" | "rejected";
  }>;

  const nextRoomId = body.roomId ? Number(body.roomId) : existing.roomId;
  const nextStatement = body.statement !== undefined ? body.statement.trim() : existing.statement;
  const nextAlternatives = Array.isArray(body.alternatives) ? body.alternatives : existing.alternatives;
  const nextCorrectKey =
    body.correctKey !== undefined ? body.correctKey.trim().toUpperCase() : existing.correctKey;
  const nextReviewStatus = body.reviewStatus ?? existing.reviewStatus;

  if (nextReviewStatus === "confirmed") {
    const matchesAlt = nextAlternatives.some((a) => a.key === nextCorrectKey);
    if (!/^[A-E]$/.test(nextCorrectKey) || !matchesAlt) {
      return res.status(400).json({
        error: "Para confirmar a questão, informe um gabarito válido correspondente a uma das alternativas.",
      });
    }
  }

  let nextSubject = existing.subject;
  if (body.roomId && body.roomId !== existing.roomId) {
    const [room] = await db.select().from(roomsTable).where(eq(roomsTable.id, nextRoomId)).limit(1);
    if (room) nextSubject = room.subject;
  }

  const [updated] = await db
    .update(questionsTable)
    .set({
      roomId: nextRoomId,
      subject: nextSubject,
      ...(body.topic !== undefined ? { topic: body.topic.trim() } : {}),
      ...(body.contentGroup !== undefined ? { contentGroup: body.contentGroup.trim() } : {}),
      ...(body.difficulty !== undefined ? { difficulty: body.difficulty } : {}),
      statement: nextStatement,
      alternatives: nextAlternatives,
      correctKey: nextCorrectKey,
      ...(body.explanation !== undefined ? { explanation: body.explanation.trim() } : {}),
      reviewStatus: nextReviewStatus,
      contentHash: computeQuestionHash(nextRoomId, nextStatement),
    })
    .where(eq(questionsTable.id, id))
    .returning();

  return res.json(updated);
});

// DELETE /api/admin/questions/:id — delete a question
router.delete("/admin/questions/:id", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "ID inválido" });

  await db.delete(questionsTable).where(eq(questionsTable.id, id));
  return res.json({ success: true });
});

export default router;
