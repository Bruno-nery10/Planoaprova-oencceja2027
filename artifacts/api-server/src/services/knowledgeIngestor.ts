import crypto from "node:crypto";
import path from "node:path";
import { eq, inArray, sql } from "drizzle-orm";
import { db, pool, knowledgeDocumentsTable, knowledgeChunksTable, roomsTable } from "@workspace/db";
import { logger } from "../lib/logger";
import {
  DEFAULT_BUCKET,
  downloadPdfFromStorage,
  uploadPdfToStorage,
  deletePdfFromStorage,
} from "./supabaseStorage";
import { chunkExtractedPages, extractPdfPages } from "./pdfExtractor";
import {
  ensureKnowledgeVectorIndex,
  generateEmbeddingsBatch,
  toPgVectorLiteral,
} from "./embeddings";

export type DocumentCategory =
  | "student_guide"
  | "teacher_guide"
  | "exam"
  | "exercise_list"
  | "general";

export interface IngestPdfInput {
  fileName: string;
  buffer: Buffer;
  title?: string;
  category?: DocumentCategory;
  level?: "EF" | "EM" | "both";
  subject: string;
  roomIds: number[];
  autoProcess?: boolean;
}

export interface IngestPdfResult {
  status: "queued" | "duplicate" | "requeued";
  document: typeof knowledgeDocumentsTable.$inferSelect;
}

function slugifySegment(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "material";
}

function buildStoragePath(subject: string, level: string, fileName: string): string {
  const ext = path.extname(fileName) || ".pdf";
  const base = slugifySegment(path.basename(fileName, ext));
  const subj = slugifySegment(subject);
  const lvl = slugifySegment(level);
  const stamp = Date.now();
  return `${subj}/${lvl}/${stamp}-${base}${ext.toLowerCase()}`;
}

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

// ─── Background sequential processing queue ──────────────────────────────────

const processingQueue: number[] = [];
const queuedSet = new Set<number>();
let isWorkerRunning = false;

async function runQueueLoop(): Promise<void> {
  if (isWorkerRunning) return;
  isWorkerRunning = true;
  try {
    await ensureKnowledgeVectorIndex().catch((err) => {
      logger.warn({ err }, "Could not ensure vector HNSW index yet");
    });

    while (processingQueue.length > 0) {
      const docId = processingQueue.shift()!;
      queuedSet.delete(docId);
      try {
        await processKnowledgeDocument(docId);
      } catch (err) {
        logger.error({ err, docId }, "Unhandled error while processing knowledge document");
      }
    }
  } finally {
    isWorkerRunning = false;
  }
}

export function enqueueDocumentProcessing(documentId: number): void {
  if (!queuedSet.has(documentId)) {
    queuedSet.add(documentId);
    processingQueue.push(documentId);
  }
  void runQueueLoop();
}

/**
 * Resume any pending or interrupted documents automatically at server boot.
 */
export async function resumeIncompleteKnowledgeDocuments(): Promise<void> {
  try {
    await ensureKnowledgeVectorIndex();
    const pendingDocs = await db
      .select({ id: knowledgeDocumentsTable.id })
      .from(knowledgeDocumentsTable)
      .where(inArray(knowledgeDocumentsTable.status, ["pending", "processing"]));

    for (const d of pendingDocs) {
      enqueueDocumentProcessing(d.id);
    }
    if (pendingDocs.length > 0) {
      logger.info({ count: pendingDocs.length }, "Resumed incomplete knowledge documents");
    }
  } catch (err) {
    logger.warn({ err }, "Skipped resuming knowledge documents at startup");
  }
}

/**
 * Upload a PDF to Supabase Storage, detect duplicates by SHA-256 hash,
 * register in PostgreSQL, and enqueue automatic extraction + pgvector indexing.
 */
export async function ingestPdfDocument(input: IngestPdfInput): Promise<IngestPdfResult> {
  const contentHash = computeSha256(input.buffer);
  const cleanFileName = path.basename(input.fileName);
  const title = (input.title?.trim() || path.basename(cleanFileName, path.extname(cleanFileName))).slice(0, 200);
  const category = input.category ?? "student_guide";
  const level = input.level ?? "both";

  // Validate roomIds against existing rooms
  let validRoomIds = Array.from(new Set(input.roomIds.filter((id) => Number.isInteger(id) && id > 0)));
  if (validRoomIds.length > 0) {
    const existingRooms = await db
      .select({ id: roomsTable.id })
      .from(roomsTable)
      .where(inArray(roomsTable.id, validRoomIds));
    validRoomIds = existingRooms.map((r) => r.id);
  }

  // Deduplication check
  const [existing] = await db
    .select()
    .from(knowledgeDocumentsTable)
    .where(eq(knowledgeDocumentsTable.contentHash, contentHash))
    .limit(1);

  if (existing) {
    if (existing.status === "failed") {
      // Allow re-trying a previously failed upload and update metadata if needed
      const [updated] = await db
        .update(knowledgeDocumentsTable)
        .set({
          title,
          category,
          level,
          subject: input.subject,
          roomIds: validRoomIds,
          status: "pending",
          errorMessage: null,
        })
        .where(eq(knowledgeDocumentsTable.id, existing.id))
        .returning();

      if (input.autoProcess !== false) {
        enqueueDocumentProcessing(existing.id);
      }
      return { status: "requeued", document: updated! };
    }
    return { status: "duplicate", document: existing };
  }

  const storagePath = buildStoragePath(input.subject, level, cleanFileName);
  await uploadPdfToStorage(storagePath, input.buffer, DEFAULT_BUCKET);

  const [created] = await db
    .insert(knowledgeDocumentsTable)
    .values({
      title,
      fileName: cleanFileName,
      storageBucket: DEFAULT_BUCKET,
      storagePath,
      contentHash,
      fileSizeBytes: input.buffer.length,
      category,
      level,
      subject: input.subject,
      roomIds: validRoomIds,
      status: "pending",
    })
    .returning();

  if (input.autoProcess !== false) {
    enqueueDocumentProcessing(created!.id);
  }
  return { status: "queued", document: created! };
}

/**
 * Download PDF from Storage, extract & validate text, chunk pages, generate
 * OpenAI embeddings, and save vectors atomically in pgvector.
 */
export async function processKnowledgeDocument(
  documentId: number,
): Promise<typeof knowledgeDocumentsTable.$inferSelect | null> {
  const [doc] = await db
    .select()
    .from(knowledgeDocumentsTable)
    .where(eq(knowledgeDocumentsTable.id, documentId))
    .limit(1);

  if (!doc) return null;

  await db
    .update(knowledgeDocumentsTable)
    .set({ status: "processing", errorMessage: null })
    .where(eq(knowledgeDocumentsTable.id, documentId));

  try {
    const buffer = await downloadPdfFromStorage(doc.storagePath, doc.storageBucket);
    const { pageCount, pages } = await extractPdfPages(buffer);
    const chunks = chunkExtractedPages(pages);

    if (chunks.length === 0) {
      throw new Error("Nenhum trecho de texto válido foi gerado após a extração do PDF.");
    }

    const embeddings = await generateEmbeddingsBatch(chunks.map((c) => c.content));
    if (embeddings.length !== chunks.length) {
      throw new Error("Quantidade de embeddings gerada não corresponde aos trechos extraídos.");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM knowledge_chunks WHERE document_id = $1", [documentId]);

      // Insert in batches for performance
      const BATCH = 50;
      for (let i = 0; i < chunks.length; i += BATCH) {
        const slice = chunks.slice(i, i + BATCH);
        const values: unknown[] = [];
        const placeholders: string[] = [];

        slice.forEach((chunk, idx) => {
          const emb = embeddings[i + idx]!;
          const base = idx * 8;
          placeholders.push(
            `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}::int[], $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}::vector)`,
          );
          values.push(
            documentId,
            doc.subject,
            doc.level,
            doc.roomIds,
            chunk.pageNumber,
            chunk.chunkIndex,
            chunk.content,
            toPgVectorLiteral(emb),
          );
        });

        await client.query(
          `INSERT INTO knowledge_chunks (document_id, subject, level, room_ids, page_number, chunk_index, content, embedding)
           VALUES ${placeholders.join(", ")}`,
          values,
        );

        // Update token_estimate cleanly (kept separate or included above)
      }

      // Sync token estimates
      await client.query(
        `UPDATE knowledge_chunks SET token_estimate = GREATEST(1, CEIL(LENGTH(content)::numeric / 4)) WHERE document_id = $1`,
        [documentId],
      );

      await client.query(
        `UPDATE knowledge_documents
         SET status = 'completed',
             page_count = $2,
             chunk_count = $3,
             error_message = NULL,
             processed_at = NOW(),
             updated_at = NOW()
         WHERE id = $1`,
        [documentId, pageCount, chunks.length],
      );

      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK");
      throw txErr;
    } finally {
      client.release();
    }

    const [updated] = await db
      .select()
      .from(knowledgeDocumentsTable)
      .where(eq(knowledgeDocumentsTable.id, documentId))
      .limit(1);

    logger.info(
      { documentId, fileName: doc.fileName, pageCount, chunkCount: chunks.length },
      "Knowledge document processed successfully",
    );

    return updated ?? null;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(knowledgeDocumentsTable)
      .set({
        status: "failed",
        errorMessage: message.slice(0, 1000),
      })
      .where(eq(knowledgeDocumentsTable.id, documentId));

    logger.error({ err, documentId, fileName: doc.fileName }, "Failed to process knowledge document");
    return null;
  }
}

/** Delete document from DB (cascades chunks) and remove file from Supabase Storage. */
export async function deleteKnowledgeDocument(documentId: number): Promise<boolean> {
  const [doc] = await db
    .select()
    .from(knowledgeDocumentsTable)
    .where(eq(knowledgeDocumentsTable.id, documentId))
    .limit(1);

  if (!doc) return false;

  await deletePdfFromStorage(doc.storagePath, doc.storageBucket).catch((err) => {
    logger.warn({ err, documentId }, "Could not delete PDF from storage before DB delete");
  });

  await db.delete(knowledgeDocumentsTable).where(eq(knowledgeDocumentsTable.id, documentId));
  return true;
}

export async function updateKnowledgeDocumentLinks(
  documentId: number,
  updates: { title?: string; subject?: string; level?: string; category?: string; roomIds?: number[] },
): Promise<typeof knowledgeDocumentsTable.$inferSelect | null> {
  const [doc] = await db
    .select()
    .from(knowledgeDocumentsTable)
    .where(eq(knowledgeDocumentsTable.id, documentId))
    .limit(1);
  if (!doc) return null;

  const nextSubject = updates.subject ?? doc.subject;
  const nextLevel = updates.level ?? doc.level;
  const nextRoomIds = updates.roomIds ?? doc.roomIds;

  const [updated] = await db
    .update(knowledgeDocumentsTable)
    .set({
      ...(updates.title !== undefined ? { title: updates.title } : {}),
      ...(updates.category !== undefined ? { category: updates.category } : {}),
      subject: nextSubject,
      level: nextLevel,
      roomIds: nextRoomIds,
    })
    .where(eq(knowledgeDocumentsTable.id, documentId))
    .returning();

  // Keep chunk metadata aligned with document routing without re-embedding
  await db
    .update(knowledgeChunksTable)
    .set({
      subject: nextSubject,
      level: nextLevel,
      roomIds: nextRoomIds,
    })
    .where(eq(knowledgeChunksTable.documentId, documentId));

  // Clear unused import warning if sql isn't needed
  void sql;
  return updated ?? null;
}
