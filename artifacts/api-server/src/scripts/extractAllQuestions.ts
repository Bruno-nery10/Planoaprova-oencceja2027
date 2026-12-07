import "../env";
import { eq } from "drizzle-orm";
import { db, knowledgeDocumentsTable, pool } from "@workspace/db";
import { extractQuestionsFromDocument } from "../services/questionExtractor";

async function main() {
  const docs = await db
    .select()
    .from(knowledgeDocumentsTable)
    .where(eq(knowledgeDocumentsTable.status, "completed"));

  for (const doc of docs) {
    if (doc.roomIds.length === 0) continue; // skip general intro guide
    console.log(`\n>>> Extraindo questões de [${doc.id}] ${doc.title}...`);
    const summary = await extractQuestionsFromDocument(doc.id, { maxWindows: 15 });
    console.log("   Resultado:", summary);
  }
}

main()
  .catch((err) => {
    console.error("Erro na extração:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
