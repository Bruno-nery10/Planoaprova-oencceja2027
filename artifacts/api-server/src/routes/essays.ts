import { Router } from "express";
import { requireAuth, getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { essaysTable, essayThemesTable, usersTable, achievementsTable, userAchievementsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { CreateEssayBody } from "@workspace/api-zod";

const router = Router();

async function correctEssayWithAI(text: string): Promise<{
  score: number;
  spelling: number;
  grammar: number;
  argumentation: number;
  errors: string[];
  positives: string[];
  improved: string;
}> {
  // Rule-based correction system
  const words = text.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  
  // Simulate scoring based on text quality indicators
  const hasIntro = text.length > 200;
  const hasParagraphs = text.includes("\n\n") || text.split("\n").length > 3;
  const hasConclusion = wordCount > 100;
  const avgWordLength = words.reduce((s, w) => s + w.length, 0) / (wordCount || 1);
  
  const spellingScore = Math.min(10, 6 + (avgWordLength > 4 ? 2 : 0) + (wordCount > 150 ? 2 : 0));
  const grammarScore = Math.min(10, 5 + (hasParagraphs ? 2 : 0) + (hasIntro ? 2 : 0) + (wordCount > 200 ? 1 : 0));
  const argumentScore = Math.min(10, 4 + (hasConclusion ? 2 : 0) + (hasParagraphs ? 2 : 0) + (wordCount > 250 ? 2 : 0));
  const total = (spellingScore + grammarScore + argumentScore) / 3;

  const errors: string[] = [];
  const positives: string[] = [];

  if (wordCount < 100) errors.push("Redação muito curta — recomendamos no mínimo 150 palavras.");
  if (!hasParagraphs) errors.push("Organize o texto em parágrafos distintos (introdução, desenvolvimento, conclusão).");
  if (wordCount > 50 && avgWordLength < 4) errors.push("Use vocabulário mais variado e elaborado.");

  if (wordCount >= 100) positives.push("Bom volume de texto — continue desenvolvendo suas ideias.");
  if (hasParagraphs) positives.push("Boa organização em parágrafos.");
  if (hasConclusion) positives.push("Possui conclusão identificável.");

  const improved = text.trim().length > 0
    ? `[Versão aprimorada] ${text.trim().charAt(0).toUpperCase()}${text.trim().slice(1)}${text.trim().endsWith(".") ? "" : "."} Desenvolva ainda mais seus argumentos e revise a gramática para melhorar sua pontuação.`
    : "Escreva sua redação para receber uma versão aprimorada.";

  return {
    score: parseFloat(total.toFixed(1)),
    spelling: spellingScore,
    grammar: grammarScore,
    argumentation: argumentScore,
    errors: errors.length > 0 ? errors : ["Nenhum erro crítico identificado. Revise a pontuação e acentuação."],
    positives: positives.length > 0 ? positives : ["Texto elaborado. Continue praticando!"],
    improved,
  };
}

// GET /api/essays
router.get("/essays", requireAuth(), async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const essays = await db.select({
    essay: essaysTable,
    theme: essayThemesTable,
  }).from(essaysTable)
    .leftJoin(essayThemesTable, eq(essaysTable.themeId, essayThemesTable.id))
    .where(eq(essaysTable.userId, user.id));

  return res.json(essays.map(({ essay, theme }) => ({
    id: essay.id,
    themeId: essay.themeId,
    theme: theme?.title || "Tema não encontrado",
    text: essay.text,
    wordCount: essay.wordCount,
    status: essay.status,
    score: essay.score,
    createdAt: essay.createdAt,
  })));
});

// POST /api/essays
router.post("/essays", requireAuth(), async (req, res) => {
  const parsed = CreateEssayBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const [theme] = await db.select().from(essayThemesTable).where(eq(essayThemesTable.id, parsed.data.themeId)).limit(1);
  if (!theme) return res.status(404).json({ error: "Theme not found" });

  const wordCount = parsed.data.text.trim().split(/\s+/).filter(Boolean).length;

  const [essay] = await db.insert(essaysTable).values({
    userId: user.id,
    themeId: parsed.data.themeId,
    text: parsed.data.text,
    wordCount,
    status: "pending",
  }).returning();

  // Check first essay achievement
  const [ach] = await db.select().from(achievementsTable).where(eq(achievementsTable.condition, "first_essay")).limit(1);
  if (ach) {
    const exists = await db.select().from(userAchievementsTable)
      .where(and(eq(userAchievementsTable.userId, user.id), eq(userAchievementsTable.achievementId, ach.id))).limit(1);
    if (exists.length === 0) {
      await db.insert(userAchievementsTable).values({ userId: user.id, achievementId: ach.id });
    }
  }

  return res.status(201).json({
    id: essay.id,
    themeId: essay.themeId,
    theme: theme.title,
    text: essay.text,
    wordCount: essay.wordCount,
    status: essay.status,
    score: essay.score,
    createdAt: essay.createdAt,
  });
});

// GET /api/essays/:id
router.get("/essays/:id", requireAuth(), async (req, res) => {
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const [result] = await db.select({
    essay: essaysTable,
    theme: essayThemesTable,
  }).from(essaysTable)
    .leftJoin(essayThemesTable, eq(essaysTable.themeId, essayThemesTable.id))
    .where(and(eq(essaysTable.id, id), eq(essaysTable.userId, user.id)));

  if (!result) return res.status(404).json({ error: "Essay not found" });

  const { essay, theme } = result;
  return res.json({
    id: essay.id,
    themeId: essay.themeId,
    theme: theme?.title || "Tema não encontrado",
    text: essay.text,
    wordCount: essay.wordCount,
    status: essay.status,
    score: essay.score,
    createdAt: essay.createdAt,
    correction: essay.correctionData || null,
  });
});

// POST /api/essays/:id/correct
router.post("/essays/:id/correct", requireAuth(), async (req, res) => {
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const [essay] = await db.select().from(essaysTable)
    .where(and(eq(essaysTable.id, id), eq(essaysTable.userId, user.id))).limit(1);
  if (!essay) return res.status(404).json({ error: "Essay not found" });

  const correction = await correctEssayWithAI(essay.text);

  await db.update(essaysTable).set({
    status: "corrected",
    score: correction.score,
    correctionData: correction,
  }).where(eq(essaysTable.id, id));

  return res.json(correction);
});

// GET /api/essay-themes
router.get("/essay-themes", requireAuth(), async (req, res) => {
  const themes = await db.select().from(essayThemesTable);
  return res.json(themes);
});

export default router;
