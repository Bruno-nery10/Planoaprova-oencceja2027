import OpenAI from "openai";
import { pool } from "@workspace/db";

const EMBEDDING_MODEL = "text-embedding-3-small";
const EMBEDDING_BATCH_SIZE = 50;

let _openai: OpenAI | null = null;
function getOpenAI(): OpenAI {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY não configurada no servidor.");
  }
  if (!_openai) {
    _openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return _openai;
}

function toPgVectorLiteral(vec: number[]): string {
  return `[${vec.join(",")}]`;
}

/** Generate OpenAI embeddings in batches for an array of text chunks. */
export async function generateEmbeddingsBatch(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const openai = getOpenAI();
  const vectors: number[][] = [];

  for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
    const batch = texts
      .slice(i, i + EMBEDDING_BATCH_SIZE)
      .map((t) => t.replace(/\s+/g, " ").trim().slice(0, 8000));

    const res = await openai.embeddings.create({
      model: EMBEDDING_MODEL,
      input: batch,
    });

    const sorted = [...res.data].sort((a, b) => a.index - b.index);
    for (const item of sorted) {
      vectors.push(item.embedding);
    }
  }

  return vectors;
}

/** Generate a single query embedding for semantic search. */
export async function embedQueryText(query: string): Promise<number[]> {
  const [vec] = await generateEmbeddingsBatch([query]);
  if (!vec) {
    throw new Error("Não foi possível gerar embedding para a consulta.");
  }
  return vec;
}

export interface KnowledgeSearchResult {
  chunkId: number;
  documentId: number;
  documentTitle: string;
  fileName: string;
  category: string;
  subject: string;
  pageNumber: number;
  content: string;
  similarity: number;
}

/**
 * Semantic search strictly scoped to a specific room/discipline using pgvector
 * cosine similarity. Never mixes chunks from unrelated disciplines.
 */
export async function searchKnowledgeForRoom(params: {
  query: string;
  roomId: number;
  limit?: number;
  minSimilarity?: number;
}): Promise<KnowledgeSearchResult[]> {
  const { query, roomId, limit = 5, minSimilarity = 0.25 } = params;
  const trimmed = query.trim();
  if (!trimmed) return [];

  const queryVec = await embedQueryText(trimmed);
  const vectorLiteral = toPgVectorLiteral(queryVec);

  const sql = `
    SELECT
      kc.id AS "chunkId",
      kc.document_id AS "documentId",
      kd.title AS "documentTitle",
      kd.file_name AS "fileName",
      kd.category AS "category",
      kc.subject AS "subject",
      kc.page_number AS "pageNumber",
      kc.content AS "content",
      (1 - (kc.embedding <=> $1::vector))::float8 AS "similarity"
    FROM knowledge_chunks kc
    INNER JOIN knowledge_documents kd ON kd.id = kc.document_id
    WHERE kd.status = 'completed'
      AND kc.embedding IS NOT NULL
      AND $2 = ANY(kc.room_ids)
    ORDER BY kc.embedding <=> $1::vector ASC
    LIMIT $3
  `;

  const result = await pool.query<KnowledgeSearchResult>(sql, [vectorLiteral, roomId, limit]);
  return result.rows.filter((row) => row.similarity >= minSimilarity);
}

/** Ensure pgvector HNSW index exists for fast cosine similarity search. */
export async function ensureKnowledgeVectorIndex(): Promise<void> {
  await pool.query("CREATE EXTENSION IF NOT EXISTS vector");
  await pool.query(`
    CREATE INDEX IF NOT EXISTS knowledge_chunks_embedding_hnsw_idx
    ON knowledge_chunks
    USING hnsw (embedding vector_cosine_ops)
  `);
}

export { EMBEDDING_MODEL, toPgVectorLiteral };
