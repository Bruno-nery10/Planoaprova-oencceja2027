import crypto from "node:crypto";
import OpenAI from "openai";
import { asc, eq, inArray } from "drizzle-orm";
import {
  db,
  knowledgeChunksTable,
  knowledgeDocumentsTable,
  questionsTable,
  roomsTable,
} from "@workspace/db";
import { logger } from "../lib/logger";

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

export function computeQuestionHash(roomId: number, statement: string): string {
  const normalized = statement
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return crypto.createHash("sha256").update(`${roomId}::${normalized}`).digest("hex");
}

function looksLikeMultipleChoicePage(text: string): boolean {
  const hasLower =
    /\b[a]\)\s/i.test(text) &&
    /\b[b]\)\s/i.test(text) &&
    /\b[c]\)\s/i.test(text);
  const hasParen =
    /\(A\)\s/i.test(text) &&
    /\(B\)\s/i.test(text) &&
    /\(C\)\s/i.test(text);
  return hasLower || hasParen;
}

function looksLikeAnswerKeyText(text: string): boolean {
  return /(resposta\s*\(?[a-eA-E]\)?|gabarito|alternativa correta|conferindo as respostas|respostas:)/i.test(
    text,
  );
}

interface RawExtractedQuestion {
  targetRoomId?: number;
  topic?: string;
  contentGroup?: string;
  difficulty?: "easy" | "medium" | "hard";
  statement?: string;
  alternatives?: Array<{ key?: string; text?: string }>;
  explicitCorrectKey?: string | null;
  explanation?: string;
  sourcePage?: number;
  requiresImage?: boolean;
}

export interface QuestionExtractionSummary {
  documentId: number;
  documentTitle: string;
  windowsScanned: number;
  detected: number;
  insertedConfirmed: number;
  insertedPendingReview: number;
  skippedDuplicates: number;
  skippedImageDependent: number;
}

/**
 * Scan a processed knowledge document for real multiple-choice ENCCEJA questions,
 * preserving page references and flagging any unconfirmed answer keys for admin review.
 * Never invents questions or answer keys.
 */
export async function extractQuestionsFromDocument(
  documentId: number,
  options: { maxWindows?: number } = {},
): Promise<QuestionExtractionSummary> {
  const maxWindows = options.maxWindows ?? 40;

  const [doc] = await db
    .select()
    .from(knowledgeDocumentsTable)
    .where(eq(knowledgeDocumentsTable.id, documentId))
    .limit(1);

  if (!doc) throw new Error("Documento não encontrado.");
  if (doc.status !== "completed") {
    throw new Error("O documento precisa estar indexado (status = completed) antes de extrair questões.");
  }

  const chunks = await db
    .select({
      pageNumber: knowledgeChunksTable.pageNumber,
      chunkIndex: knowledgeChunksTable.chunkIndex,
      content: knowledgeChunksTable.content,
    })
    .from(knowledgeChunksTable)
    .where(eq(knowledgeChunksTable.documentId, documentId))
    .orderBy(asc(knowledgeChunksTable.pageNumber), asc(knowledgeChunksTable.chunkIndex));

  const rooms = doc.roomIds.length > 0
    ? await db.select().from(roomsTable).where(inArray(roomsTable.id, doc.roomIds))
    : await db.select().from(roomsTable);

  if (rooms.length === 0) {
    throw new Error("Nenhuma sala vinculada a este documento para classificar as questões.");
  }

  // Group chunks by page
  const pageMap = new Map<number, string>();
  for (const c of chunks) {
    const prev = pageMap.get(c.pageNumber) ?? "";
    pageMap.set(c.pageNumber, prev ? `${prev}\n${c.content}` : c.content);
  }

  const sortedPages = Array.from(pageMap.entries()).sort((a, b) => a[0] - b[0]);
  const candidateWindows: Array<{ startPage: number; text: string }> = [];

  for (let i = 0; i < sortedPages.length; i++) {
    const [pageNum, pageText] = sortedPages[i]!;
    if (!looksLikeMultipleChoicePage(pageText)) continue;

    // Include next page (for split alternatives) + any nearby answer-key page within +8 pages
    const parts: string[] = [`[PÁGINA ${pageNum}]\n${pageText}`];
    if (i + 1 < sortedPages.length) {
      const [nextNum, nextText] = sortedPages[i + 1]!;
      if (nextNum <= pageNum + 1) {
        parts.push(`[PÁGINA ${nextNum}]\n${nextText.slice(0, 1800)}`);
      }
    }
    for (let j = i + 1; j < Math.min(sortedPages.length, i + 9); j++) {
      const [aheadNum, aheadText] = sortedPages[j]!;
      if (looksLikeAnswerKeyText(aheadText)) {
        parts.push(`[POSSÍVEL GABARITO NO MATERIAL — PÁGINA ${aheadNum}]\n${aheadText.slice(0, 1500)}`);
        break;
      }
    }

    candidateWindows.push({ startPage: pageNum, text: parts.join("\n\n") });
    if (candidateWindows.length >= maxWindows) break;
  }

  const roomGuide = rooms
    .map((r) => `- ID ${r.id}: ${r.name} (${r.level}) — disciplina "${r.subject}"`)
    .join("\n");

  const summary: QuestionExtractionSummary = {
    documentId,
    documentTitle: doc.title,
    windowsScanned: candidateWindows.length,
    detected: 0,
    insertedConfirmed: 0,
    insertedPendingReview: 0,
    skippedDuplicates: 0,
    skippedImageDependent: 0,
  };

  if (candidateWindows.length === 0) {
    return summary;
  }

  const existingQuestions = await db
    .select({ contentHash: questionsTable.contentHash })
    .from(questionsTable)
    .where(inArray(questionsTable.roomId, rooms.map((r) => r.id)));
  const knownHashes = new Set(existingQuestions.map((q) => q.contentHash).filter(Boolean) as string[]);

  // Also backfill hashes for existing rows that don't have one yet so deduplication catches them
  const existingStatements = await db
    .select({ id: questionsTable.id, roomId: questionsTable.roomId, statement: questionsTable.statement, contentHash: questionsTable.contentHash })
    .from(questionsTable)
    .where(inArray(questionsTable.roomId, rooms.map((r) => r.id)));
  for (const eqRow of existingStatements) {
    const h = eqRow.contentHash ?? computeQuestionHash(eqRow.roomId, eqRow.statement);
    knownHashes.add(h);
  }

  const openai = getOpenAI();

  const systemPrompt = `Você é um extrator rigoroso de questões objetivas do ENCCEJA a partir de trechos de PDFs oficiais.

SALAS PERMITIDAS PARA CLASSIFICAÇÃO:
${roomGuide}

REGRAS ABSOLUTAS (NUNCA QUEBRE):
1. Extraia APENAS questões de múltipla escolha que estejam REALMENTE presentes no texto fornecido. NUNCA invente ou crie questões novas.
2. NÃO invente gabaritos! Preencha "explicitCorrectKey" (A/B/C/D/E) SOMENTE se o gabarito ou resposta correta estiver EXPLICITAMENTE escrito no texto enviado (ex.: "Resposta (a)", "Gabarito: C"). Caso contrário, retorne explicitCorrectKey = null.
3. Se a questão depender obrigatoriamente de uma imagem, gráfico, mapa ou figura que não aparece descrita no texto (ex.: "Observe a figura abaixo", "De acordo com o gráfico ao lado"), marque requiresImage = true.
4. Preserve o enunciado completo e todas as alternativas (normalizando as chaves para maiúsculas A, B, C, D, E).
5. Se houver explicação explícita no texto, inclua em "explanation"; se não houver e explicitCorrectKey for null, deixe explanation vazio ("").
6. Responda EXCLUSIVAMENTE em JSON válido:
{
  "questions": [
    {
      "targetRoomId": <number>,
      "topic": "<assunto curto>",
      "contentGroup": "<categoria/bloco temático>",
      "difficulty": "easy" | "medium" | "hard",
      "statement": "<enunciado completo>",
      "alternatives": [{ "key": "A", "text": "..." }, { "key": "B", "text": "..." }],
      "explicitCorrectKey": "A" | "B" | "C" | "D" | "E" | null,
      "explanation": "<explicação se presente no material ou string vazia>",
      "sourcePage": <number>,
      "requiresImage": <boolean>
    }
  ]
}`;

  const validRoomIdSet = new Set(rooms.map((r) => r.id));
  const fallbackRoomId = rooms[0]!.id;

  for (const win of candidateWindows) {
    try {
      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        temperature: 0.1,
        max_tokens: 1800,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: win.text.slice(0, 7500) },
        ],
      });

      const rawJson = completion.choices[0]?.message?.content ?? "{}";
      const parsed = JSON.parse(rawJson) as { questions?: RawExtractedQuestion[] };
      const list = Array.isArray(parsed.questions) ? parsed.questions : [];

      for (const item of list) {
        summary.detected++;
        if (item.requiresImage) {
          summary.skippedImageDependent++;
          continue;
        }
        const statement = item.statement?.trim() ?? "";
        if (statement.length < 20) continue;

        const alts = (item.alternatives ?? [])
          .map((a) => ({
            key: String(a.key ?? "").trim().toUpperCase(),
            text: String(a.text ?? "").trim(),
          }))
          .filter((a) => /^[A-E]$/.test(a.key) && a.text.length > 0);

        if (alts.length < 3) continue;

        const targetRoomId =
          item.targetRoomId && validRoomIdSet.has(Number(item.targetRoomId))
            ? Number(item.targetRoomId)
            : fallbackRoomId;
        const targetRoom = rooms.find((r) => r.id === targetRoomId) ?? rooms[0]!;

        const hash = computeQuestionHash(targetRoomId, statement);
        if (knownHashes.has(hash)) {
          summary.skippedDuplicates++;
          continue;
        }
        knownHashes.add(hash);

        const rawKey = item.explicitCorrectKey
          ? String(item.explicitCorrectKey).trim().toUpperCase()
          : "";
        const isConfirmed =
          /^[A-E]$/.test(rawKey) && alts.some((a) => a.key === rawKey);

        const difficulty =
          item.difficulty === "easy" || item.difficulty === "hard"
            ? item.difficulty
            : "medium";

        await db
          .insert(questionsTable)
          .values({
            roomId: targetRoomId,
            subject: targetRoom.subject,
            topic: item.topic?.trim() || targetRoom.topics[0] || targetRoom.subject,
            contentGroup: item.contentGroup?.trim() || item.topic?.trim() || "Geral",
            difficulty,
            statement,
            alternatives: alts,
            correctKey: isConfirmed ? rawKey : "",
            explanation: (item.explanation ?? "").trim(),
            reviewStatus: isConfirmed ? "confirmed" : "pending_review",
            sourceDocumentId: doc.id,
            sourceName: doc.title,
            sourcePage: Number.isInteger(item.sourcePage) ? Number(item.sourcePage) : win.startPage,
            contentHash: hash,
          })
          .onConflictDoNothing({ target: questionsTable.contentHash });

        if (isConfirmed) {
          summary.insertedConfirmed++;
        } else {
          summary.insertedPendingReview++;
        }
      }
    } catch (err) {
      logger.warn({ err, documentId, startPage: win.startPage }, "Failed to parse window during question extraction");
    }
  }

  const totalExtractedForDoc = summary.insertedConfirmed + summary.insertedPendingReview;
  if (totalExtractedForDoc > 0) {
    await db
      .update(knowledgeDocumentsTable)
      .set({
        questionsExtracted: (doc.questionsExtracted ?? 0) + totalExtractedForDoc,
      })
      .where(eq(knowledgeDocumentsTable.id, documentId));
  }

  return summary;
}
