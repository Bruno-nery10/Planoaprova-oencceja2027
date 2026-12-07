import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface TextChunk {
  pageNumber: number;
  chunkIndex: number;
  content: string;
  tokenEstimate: number;
}

const require = createRequire(import.meta.url);
let workerConfigured = false;

async function getPdfJs() {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (!workerConfigured) {
    try {
      const workerPath = require.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(`file:///${workerPath.replace(/\\/g, "/")}`).href;
    } catch {
      // Fallback: let pdfjs resolve relative worker if available
    }
    workerConfigured = true;
  }
  return pdfjs;
}

function normalizePageText(raw: string): string {
  return raw
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Extract readable text page-by-page from a PDF buffer and validate that
 * meaningful text was found (never reports scanned/empty PDFs as valid).
 */
export async function extractPdfPages(buffer: Buffer): Promise<{
  pageCount: number;
  pages: ExtractedPage[];
  totalChars: number;
}> {
  const pdfjs = await getPdfJs();
  const data = new Uint8Array(buffer);

  const stdFontsDir = path.join(path.dirname(require.resolve("pdfjs-dist/package.json")), "standard_fonts");
  const standardFontDataUrl = pathToFileURL(stdFontsDir).href.replace(/\/?$/, "/");

  const loadingTask = pdfjs.getDocument({
    data,
    verbosity: 0,
    useSystemFonts: true,
    standardFontDataUrl,
  });

  const doc = await loadingTask.promise;
  try {
    const pageCount = doc.numPages;
    if (pageCount === 0) {
      throw new Error("O PDF não possui nenhuma página.");
    }

    const pages: ExtractedPage[] = [];
    let totalChars = 0;

    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      const page = await doc.getPage(pageNum);
      const textContent = await page.getTextContent();

      let currentLineY: number | null = null;
      const lines: string[] = [];
      let currentLine = "";

      for (const item of textContent.items) {
        if (!("str" in item)) continue;
        const str = item.str;
        const y = Array.isArray(item.transform) ? Number(item.transform[5]) : null;
        if (currentLineY !== null && y !== null && Math.abs(y - currentLineY) > 4) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = str;
        } else {
          currentLine += (currentLine && str && !currentLine.endsWith(" ") && !str.startsWith(" ") ? " " : "") + str;
        }
        if (y !== null) currentLineY = y;
      }
      if (currentLine.trim()) lines.push(currentLine.trim());

      const pageText = normalizePageText(lines.join("\n"));
      if (pageText.length > 0) {
        pages.push({ pageNumber: pageNum, text: pageText });
        totalChars += pageText.length;
      }
      page.cleanup();
    }

    if (totalChars < 100 || pages.length === 0) {
      throw new Error(
        "Não foi possível extrair texto legível suficiente deste PDF (pode ser um arquivo escaneado como imagem ou vazio).",
      );
    }

    return { pageCount, pages, totalChars };
  } finally {
    await doc.cleanup();
    await loadingTask.destroy();
  }
}

/**
 * Split extracted pages into overlapping semantic search chunks while keeping
 * exact page references.
 */
export function chunkExtractedPages(
  pages: ExtractedPage[],
  options: { maxChars?: number; overlapChars?: number; minChars?: number } = {},
): TextChunk[] {
  const maxChars = options.maxChars ?? 1400;
  const overlapChars = options.overlapChars ?? 200;
  const minChars = options.minChars ?? 80;

  const chunks: TextChunk[] = [];
  let chunkIndex = 0;

  for (const page of pages) {
    const paragraphs = page.text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    let buffer = "";

    const flushBuffer = () => {
      const cleaned = buffer.trim();
      if (cleaned.length >= minChars) {
        chunks.push({
          pageNumber: page.pageNumber,
          chunkIndex: chunkIndex++,
          content: cleaned,
          tokenEstimate: Math.ceil(cleaned.length / 4),
        });
      }
    };

    for (const para of paragraphs) {
      if (para.length > maxChars) {
        if (buffer.trim()) {
          flushBuffer();
          buffer = "";
        }
        // Hard-split oversized paragraph on sentence/word boundaries
        let start = 0;
        while (start < para.length) {
          let end = Math.min(start + maxChars, para.length);
          if (end < para.length) {
            const lastSpace = para.lastIndexOf(" ", end);
            if (lastSpace > start + maxChars * 0.5) {
              end = lastSpace;
            }
          }
          const slice = para.slice(start, end).trim();
          if (slice.length >= minChars) {
            chunks.push({
              pageNumber: page.pageNumber,
              chunkIndex: chunkIndex++,
              content: slice,
              tokenEstimate: Math.ceil(slice.length / 4),
            });
          }
          if (end >= para.length) break;
          start = Math.max(end - overlapChars, start + 1);
        }
        continue;
      }

      const candidate = buffer ? `${buffer}\n\n${para}` : para;
      if (candidate.length <= maxChars) {
        buffer = candidate;
      } else {
        flushBuffer();
        const tail = buffer.slice(-overlapChars).trim();
        buffer = tail && tail.length + para.length + 2 <= maxChars ? `${tail}\n\n${para}` : para;
      }
    }

    if (buffer.trim()) {
      flushBuffer();
    }
  }

  // Fallback for pages that only had short fragments
  if (chunks.length === 0 && pages.length > 0) {
    const joined = pages.map((p) => p.text).join("\n\n").trim();
    if (joined.length > 0) {
      chunks.push({
        pageNumber: pages[0]!.pageNumber,
        chunkIndex: 0,
        content: joined.slice(0, maxChars),
        tokenEstimate: Math.ceil(Math.min(joined.length, maxChars) / 4),
      });
    }
  }

  return chunks;
}
