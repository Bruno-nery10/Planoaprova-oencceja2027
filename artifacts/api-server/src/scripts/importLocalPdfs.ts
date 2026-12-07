import "../env";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pool } from "@workspace/db";
import {
  ingestPdfDocument,
  processKnowledgeDocument,
  type DocumentCategory,
} from "../services/knowledgeIngestor";
import { ensureKnowledgeVectorIndex } from "../services/embeddings";

const DOWNLOADS_DIR = process.env.PDF_IMPORT_DIR || path.join(os.homedir(), "Downloads");

interface PdfImportSpec {
  relPath: string;
  title: string;
  subject: string;
  level: "EF" | "EM" | "both";
  category: DocumentCategory;
  roomIds: number[];
}

const PDF_SPECS: PdfImportSpec[] = [
  // Ensino Fundamental
  {
    relPath: "Ensino Fundamental\\lingua_portuguesa.pdf",
    title: "ENCCEJA EF — Língua Portuguesa e Linguagens",
    subject: "Língua Portuguesa",
    level: "EF",
    category: "student_guide",
    roomIds: [1],
  },
  {
    relPath: "Ensino Fundamental\\matematica.pdf",
    title: "ENCCEJA EF — Matemática",
    subject: "Matemática",
    level: "EF",
    category: "student_guide",
    roomIds: [2],
  },
  {
    relPath: "Ensino Fundamental\\ciencias_fund.pdf",
    title: "ENCCEJA EF — Ciências Naturais",
    subject: "Ciências",
    level: "EF",
    category: "student_guide",
    roomIds: [3],
  },
  {
    relPath: "Ensino Fundamental\\historia_e_geografia.pdf",
    title: "ENCCEJA EF — História e Geografia",
    subject: "História e Geografia",
    level: "EF",
    category: "student_guide",
    roomIds: [4, 5],
  },
  // Ensino Médio
  {
    relPath: "Ensino Médio\\linguagens_codigos_em_br.pdf",
    title: "ENCCEJA EM — Linguagens, Códigos e suas Tecnologias",
    subject: "Língua Portuguesa",
    level: "EM",
    category: "student_guide",
    roomIds: [6],
  },
  {
    relPath: "Ensino Médio\\encceja_matematica_ens_medio.pdf",
    title: "ENCCEJA EM — Matemática e suas Tecnologias",
    subject: "Matemática",
    level: "EM",
    category: "student_guide",
    roomIds: [7],
  },
  {
    relPath: "Ensino Médio\\ciencias_naturais_em_br.pdf",
    title: "ENCCEJA EM — Ciências da Natureza e suas Tecnologias",
    subject: "Ciências da Natureza",
    level: "EM",
    category: "student_guide",
    roomIds: [8, 9, 10],
  },
  {
    relPath: "Ensino Médio\\ciencias_humanas_em_br.pdf",
    title: "ENCCEJA EM — Ciências Humanas e suas Tecnologias",
    subject: "Ciências Humanas",
    level: "EM",
    category: "student_guide",
    roomIds: [11, 12],
  },
  // Livros do Professor
  {
    relPath: "Livros do Professor\\ciencias_fund.pdf",
    title: "Livro do Professor — Ciências EF",
    subject: "Ciências",
    level: "EF",
    category: "teacher_guide",
    roomIds: [3],
  },
  {
    relPath: "Livros do Professor\\historia_geografia_completo.pdf",
    title: "Livro do Professor — História e Geografia",
    subject: "História e Geografia",
    level: "both",
    category: "teacher_guide",
    roomIds: [4, 5, 11, 12],
  },
  {
    relPath: "Livros do Professor\\linguagens_completo (1).pdf",
    title: "Livro do Professor — Linguagens e Códigos",
    subject: "Língua Portuguesa",
    level: "both",
    category: "teacher_guide",
    roomIds: [1, 6],
  },
  {
    relPath: "Livros do Professor\\matematica_completo.pdf",
    title: "Livro do Professor — Matemática",
    subject: "Matemática",
    level: "both",
    category: "teacher_guide",
    roomIds: [2, 7],
  },
  {
    relPath: "Livros do Professor\\introdutorio_completo.pdf",
    title: "Livro do Professor — Caderno Introdutório ENCCEJA",
    subject: "Geral",
    level: "both",
    category: "teacher_guide",
    roomIds: [],
  },
];

async function main() {
  await ensureKnowledgeVectorIndex();

  for (const spec of PDF_SPECS) {
    const fullPath = path.join(DOWNLOADS_DIR, spec.relPath);
    const buffer = await fs.readFile(fullPath);
    console.log(`\n>>> Importando: ${spec.relPath} (${(buffer.length / (1024 * 1024)).toFixed(2)} MB)`);

    const ingestResult = await ingestPdfDocument({
      fileName: path.basename(fullPath),
      buffer,
      title: spec.title,
      category: spec.category,
      level: spec.level,
      subject: spec.subject,
      roomIds: spec.roomIds,
      autoProcess: false,
    });

    console.log(`    Upload Storage: ${ingestResult.status} (docId=${ingestResult.document.id})`);
    if (ingestResult.status === "duplicate" && ingestResult.document.status === "completed") {
      console.log(`    Já processado: ${ingestResult.document.pageCount} págs, ${ingestResult.document.chunkCount} trechos.`);
      continue;
    }

    const processed = await processKnowledgeDocument(ingestResult.document.id);
    if (processed && processed.status === "completed") {
      console.log(`    OK: ${processed.pageCount} págs, ${processed.chunkCount} trechos vetorizados.`);
    } else {
      console.error(`    FALHA no processamento do docId=${ingestResult.document.id}`);
    }
  }
}

main()
  .catch((err) => {
    console.error("Erro fatal na importação:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
