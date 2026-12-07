import { Router, type IRouter } from "express";
import multer from "multer";
import { desc, eq } from "drizzle-orm";
import { db, knowledgeDocumentsTable, roomsTable } from "@workspace/db";
import { requireAdmin } from "../utils/requireAdmin";
import {
  deleteKnowledgeDocument,
  enqueueDocumentProcessing,
  ingestPdfDocument,
  updateKnowledgeDocumentLinks,
  type DocumentCategory,
} from "../services/knowledgeIngestor";
import { searchKnowledgeForRoom } from "../services/embeddings";

const router: IRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB per PDF
    files: 20,
  },
  fileFilter: (_req, file, cb) => {
    const isPdf =
      file.mimetype === "application/pdf" ||
      file.originalname.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      cb(new Error(`Arquivo inválido (${file.originalname}): envie apenas arquivos PDF.`));
      return;
    }
    cb(null, true);
  },
});

function parseRoomIds(raw: unknown): number[] {
  if (Array.isArray(raw)) {
    return raw.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
      }
    } catch {
      return raw
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);
    }
  }
  return [];
}

function normalizeMulterFilename(raw: string): string {
  try {
    // Multer encodes UTF-8 filenames as latin1 on some clients
    if (/[ÃÂ]/.test(raw)) {
      return Buffer.from(raw, "latin1").toString("utf8");
    }
  } catch {
    // ignore
  }
  return raw;
}

// GET /api/admin/knowledge/rooms — list all rooms (EF + EM) for document mapping
router.get("/admin/knowledge/rooms", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const rooms = await db.select().from(roomsTable).orderBy(roomsTable.sortOrder, roomsTable.id);
  return res.json(rooms);
});

// GET /api/admin/knowledge/documents — list documents & processing status summary
router.get("/admin/knowledge/documents", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const docs = await db
    .select()
    .from(knowledgeDocumentsTable)
    .orderBy(desc(knowledgeDocumentsTable.createdAt));

  const summary = {
    total: docs.length,
    completed: docs.filter((d) => d.status === "completed").length,
    processing: docs.filter((d) => d.status === "processing").length,
    pending: docs.filter((d) => d.status === "pending").length,
    failed: docs.filter((d) => d.status === "failed").length,
    totalChunks: docs.reduce((sum, d) => sum + (d.chunkCount ?? 0), 0),
    totalPages: docs.reduce((sum, d) => sum + (d.pageCount ?? 0), 0),
  };

  return res.json({ documents: docs, summary });
});

// POST /api/admin/knowledge/upload — batch upload PDFs to Supabase Storage + automatic processing
router.post("/admin/knowledge/upload", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;

  await new Promise<void>((resolve, reject) => {
    upload.array("files", 20)(req, res, (err) => {
      if (err) reject(err);
      else resolve();
    });
  }).catch((err: unknown) => {
    const msg = err instanceof Error ? err.message : "Erro ao receber arquivos";
    res.status(400).json({ error: msg });
  });

  if (res.headersSent) return;

  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (files.length === 0) {
    return res.status(400).json({ error: "Nenhum arquivo PDF enviado." });
  }

  const subject = String(req.body?.subject ?? "").trim() || "Geral";
  const levelRaw = String(req.body?.level ?? "both");
  const level: "EF" | "EM" | "both" =
    levelRaw === "EF" || levelRaw === "EM" ? levelRaw : "both";
  const categoryRaw = String(req.body?.category ?? "student_guide");
  const allowedCats: DocumentCategory[] = [
    "student_guide",
    "teacher_guide",
    "exam",
    "exercise_list",
    "general",
  ];
  const category: DocumentCategory = allowedCats.includes(categoryRaw as DocumentCategory)
    ? (categoryRaw as DocumentCategory)
    : "student_guide";
  const roomIds = parseRoomIds(req.body?.roomIds);

  const results: Array<{
    fileName: string;
    status: "queued" | "duplicate" | "requeued" | "error";
    documentId?: number;
    error?: string;
  }> = [];

  for (const file of files) {
    const cleanName = normalizeMulterFilename(file.originalname);
    try {
      const outcome = await ingestPdfDocument({
        fileName: cleanName,
        buffer: file.buffer,
        category,
        level,
        subject,
        roomIds,
      });
      results.push({
        fileName: cleanName,
        status: outcome.status,
        documentId: outcome.document.id,
      });
    } catch (err) {
      results.push({
        fileName: cleanName,
        status: "error",
        error: err instanceof Error ? err.message : "Falha no upload",
      });
    }
  }

  return res.status(201).json({ results });
});

// POST /api/admin/knowledge/documents/:id/reprocess — re-extract & re-embed document from Storage
router.post("/admin/knowledge/documents/:id/reprocess", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "ID inválido" });

  const [doc] = await db
    .select()
    .from(knowledgeDocumentsTable)
    .where(eq(knowledgeDocumentsTable.id, id))
    .limit(1);
  if (!doc) return res.status(404).json({ error: "Documento não encontrado" });

  await db
    .update(knowledgeDocumentsTable)
    .set({ status: "pending", errorMessage: null })
    .where(eq(knowledgeDocumentsTable.id, id));

  enqueueDocumentProcessing(id);
  return res.json({ success: true, status: "pending" });
});

// PATCH /api/admin/knowledge/documents/:id — update discipline/room links
router.patch("/admin/knowledge/documents/:id", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "ID inválido" });

  const body = req.body as {
    title?: string;
    subject?: string;
    level?: string;
    category?: string;
    roomIds?: unknown;
  };

  const updated = await updateKnowledgeDocumentLinks(id, {
    ...(body.title !== undefined ? { title: String(body.title).trim() } : {}),
    ...(body.subject !== undefined ? { subject: String(body.subject).trim() } : {}),
    ...(body.level !== undefined ? { level: String(body.level) } : {}),
    ...(body.category !== undefined ? { category: String(body.category) } : {}),
    ...(body.roomIds !== undefined ? { roomIds: parseRoomIds(body.roomIds) } : {}),
  });

  if (!updated) return res.status(404).json({ error: "Documento não encontrado" });
  return res.json(updated);
});

// DELETE /api/admin/knowledge/documents/:id — remove document + storage file + vectors
router.delete("/admin/knowledge/documents/:id", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "ID inválido" });

  const deleted = await deleteKnowledgeDocument(id);
  if (!deleted) return res.status(404).json({ error: "Documento não encontrado" });
  return res.json({ success: true });
});

// POST /api/admin/knowledge/search — test semantic search scoped by room/discipline
router.post("/admin/knowledge/search", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const { query, roomId, limit } = req.body as { query?: string; roomId?: number; limit?: number };
  if (!query?.trim() || !roomId) {
    return res.status(400).json({ error: "Informe query e roomId." });
  }
  const results = await searchKnowledgeForRoom({
    query: query.trim(),
    roomId: Number(roomId),
    limit: Math.min(Number(limit ?? 5), 15),
    minSimilarity: 0.1,
  });
  return res.json({ results });
});

export default router;
