import { Router } from "express";
import { getAuth } from "@clerk/express";
import { requireApiAuth } from "../middlewares/requireApiAuth";
import { db } from "@workspace/db";
import { essaysTable, essayThemesTable, usersTable, achievementsTable, userAchievementsTable } from "@workspace/db";
import { eq, and, ne } from "drizzle-orm";
import { CreateEssayBody, SaveEssayDraftBody } from "@workspace/api-zod";
import OpenAI from "openai";
import {
  ESSENTIAL_MONTHLY_LIMITS,
  getEssayUsageCount,
  isTrialExpired,
  PLAN_LIMIT_CODE,
  TRIAL_LIMITS,
} from "../utils/planLimits";

const router = Router();

type Competency = { score: number; title: string; comment: string; suggestion: string };
type CorrectionResult = {
  totalScore: number;
  competencies: { c1: Competency; c2: Competency; c3: Competency; c4: Competency; c5: Competency };
  overall: string;
  strengths: string[];
  improvements: string[];
};

const VALID_SCORES = [0, 8, 16, 24, 32, 40] as const;

function clampToValidScore(raw: unknown): number {
  const n = typeof raw === "number" ? raw : parseInt(String(raw), 10);
  if (isNaN(n)) return 0;
  return VALID_SCORES.reduce((prev, curr) => Math.abs(curr - n) < Math.abs(prev - n) ? curr : prev);
}

function validateCorrection(parsed: unknown): CorrectionResult {
  const p = parsed as Record<string, unknown>;
  const comps = (p["competencies"] ?? {}) as Record<string, unknown>;

  const TITLES: Record<string, string> = {
    c1: "Domínio da Escrita Formal",
    c2: "Compreensão do Tema",
    c3: "Seleção de Argumentos",
    c4: "Coesão e Coerência",
    c5: "Proposta de Intervenção",
  };

  const competencies = {} as CorrectionResult["competencies"];
  for (const key of ["c1", "c2", "c3", "c4", "c5"] as const) {
    const raw = (comps[key] ?? {}) as Record<string, unknown>;
    competencies[key] = {
      score: clampToValidScore(raw["score"]),
      title: typeof raw["title"] === "string" ? raw["title"] : TITLES[key],
      comment: typeof raw["comment"] === "string" ? raw["comment"] : "",
      suggestion: typeof raw["suggestion"] === "string" ? raw["suggestion"] : "",
    };
  }

  const totalScore =
    competencies.c1.score +
    competencies.c2.score +
    competencies.c3.score +
    competencies.c4.score +
    competencies.c5.score;

  return {
    totalScore,
    competencies,
    overall: typeof p["overall"] === "string" ? p["overall"] : "",
    strengths: Array.isArray(p["strengths"]) ? (p["strengths"] as string[]).filter(s => typeof s === "string") : [],
    improvements: Array.isArray(p["improvements"]) ? (p["improvements"] as string[]).filter(s => typeof s === "string") : [],
  };
}

const CORRECTION_SYSTEM_PROMPT = `Você é um corretor especialista em redações do ENCCEJA (Exame Nacional para Certificação de Competências de Jovens e Adultos).

Avalie a redação nas 5 competências oficiais do ENCCEJA, de 0 a 40 pontos cada (total 0-200):

C1 — Domínio da modalidade escrita formal da Língua Portuguesa
C2 — Compreensão da proposta de redação e aplicação de conceitos das várias áreas do conhecimento
C3 — Capacidade de selecionar, relacionar, organizar e interpretar informações para defender uma tese
C4 — Demonstração de conhecimento dos mecanismos linguísticos necessários para a construção da argumentação (coesão e coerência)
C5 — Elaboração de proposta de intervenção para o problema abordado, respeitando os direitos humanos

Escala de pontuação por competência (0, 8, 16, 24, 32 ou 40):
- 0: Fuga total ao tema ou sem texto legível
- 8: Muito fraco — presença mínima da competência
- 16: Regular — apresenta a competência de forma incipiente
- 24: Bom — demonstra domínio mediano
- 32: Muito bom — demonstra bom domínio com pequenas falhas
- 40: Excelente — demonstra pleno domínio

Responda SOMENTE com JSON válido no formato abaixo, sem texto antes ou depois:
{
  "totalScore": <soma das 5 competências>,
  "competencies": {
    "c1": { "score": <0-40>, "title": "Domínio da Escrita Formal", "comment": "<avaliação específica em 1-2 frases>", "suggestion": "<sugestão concreta de melhoria>" },
    "c2": { "score": <0-40>, "title": "Compreensão do Tema", "comment": "<avaliação específica em 1-2 frases>", "suggestion": "<sugestão concreta de melhoria>" },
    "c3": { "score": <0-40>, "title": "Seleção de Argumentos", "comment": "<avaliação específica em 1-2 frases>", "suggestion": "<sugestão concreta de melhoria>" },
    "c4": { "score": <0-40>, "title": "Coesão e Coerência", "comment": "<avaliação específica em 1-2 frases>", "suggestion": "<sugestão concreta de melhoria>" },
    "c5": { "score": <0-40>, "title": "Proposta de Intervenção", "comment": "<avaliação específica em 1-2 frases>", "suggestion": "<sugestão concreta de melhoria>" }
  },
  "overall": "<devolutiva geral motivadora em 2-3 frases, reconhecendo pontos fortes e encorajando o aluno adulto>",
  "strengths": ["<ponto forte 1>", "<ponto forte 2>", "<ponto forte 3>"],
  "improvements": ["<ponto a melhorar 1>", "<ponto a melhorar 2>", "<ponto a melhorar 3>"]
}`;

async function correctEssayWithOpenAI(text: string, theme: string): Promise<CorrectionResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY not configured");

  const openai = new OpenAI({ apiKey });
  const userPrompt = `Tema da redação: "${theme}"\n\nTexto da redação:\n${text}`;

  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: CORRECTION_SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.3,
    max_tokens: 1200,
    response_format: { type: "json_object" },
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  return validateCorrection(JSON.parse(raw));
}

function fallbackCorrection(text: string): CorrectionResult {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const hasParagraphs = text.split("\n\n").length > 2 || text.split("\n").length > 3;
  const baseScore = words > 200 ? 24 : words > 100 ? 16 : 8;

  const makeComp = (title: string, comment: string, suggestion: string): Competency => ({
    score: baseScore,
    title,
    comment,
    suggestion,
  });

  return {
    totalScore: baseScore * 5,
    competencies: {
      c1: makeComp("Domínio da Escrita Formal", "Texto apresenta estrutura básica da escrita formal.", "Revise ortografia e pontuação, evite gírias e contrações."),
      c2: makeComp("Compreensão do Tema", "O texto aborda o tema proposto.", "Desenvolva mais diretamente o tema, evitando desvios."),
      c3: makeComp("Seleção de Argumentos", hasParagraphs ? "Apresenta argumentação com alguma organização." : "Argumentação pouco desenvolvida.", "Use dados, exemplos e fatos para sustentar sua tese."),
      c4: makeComp("Coesão e Coerência", "O texto possui coesão básica.", "Use mais conectivos (portanto, entretanto, além disso) para ligar as ideias."),
      c5: makeComp("Proposta de Intervenção", "Proposta de intervenção identificada.", "Detalhe quem faz o quê, como e com qual finalidade na sua proposta."),
    },
    overall: "Sua redação apresenta os elementos básicos esperados. Continue praticando para aprimorar sua escrita e aumentar sua nota no ENCCEJA!",
    strengths: ["Aborda o tema proposto", words > 100 ? "Texto com boa extensão" : "Iniciou o desenvolvimento do texto", "Possui estrutura inicial identificável"],
    improvements: ["Desenvolver mais os argumentos com exemplos concretos", "Enriquecer a proposta de intervenção com mais detalhes", "Revisar ortografia e pontuação"],
  };
}

// GET /api/essays
router.get("/essays", requireApiAuth, async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const essays = await db.select({
    essay: essaysTable,
    theme: essayThemesTable,
  }).from(essaysTable)
    .leftJoin(essayThemesTable, eq(essaysTable.themeId, essayThemesTable.id))
    .where(and(eq(essaysTable.userId, user.id), ne(essaysTable.status, "draft")));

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
router.post("/essays", requireApiAuth, async (req, res) => {
  const parsed = CreateEssayBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const [theme] = await db.select().from(essayThemesTable).where(eq(essayThemesTable.id, parsed.data.themeId)).limit(1);
  if (!theme) return res.status(404).json({ error: "Theme not found" });

  const wordCount = parsed.data.text.trim().split(/\s+/).filter(Boolean).length;

  // Promote an existing draft for this theme instead of creating a duplicate row.
  const [existingDraft] = await db.select().from(essaysTable)
    .where(and(
      eq(essaysTable.userId, user.id),
      eq(essaysTable.themeId, parsed.data.themeId),
      eq(essaysTable.status, "draft"),
    )).limit(1);

  let essay: typeof essaysTable.$inferSelect;
  if (existingDraft) {
    const [updated] = await db.update(essaysTable)
      .set({ text: parsed.data.text, wordCount, status: "pending", updatedAt: new Date() })
      .where(eq(essaysTable.id, existingDraft.id))
      .returning();
    essay = updated!;
  } else {
    const [inserted] = await db.insert(essaysTable).values({
      userId: user.id,
      themeId: parsed.data.themeId,
      text: parsed.data.text,
      wordCount,
      status: "pending",
    }).returning();
    essay = inserted!;
  }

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

// GET /api/essays/draft?themeId=  — current draft for a theme (registered before /:id)
router.get("/essays/draft", requireApiAuth, async (req, res) => {
  const themeId = parseInt(String(req.query["themeId"]), 10);
  if (isNaN(themeId)) return res.status(400).json({ error: "Invalid themeId" });

  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const [draft] = await db.select().from(essaysTable)
    .where(and(
      eq(essaysTable.userId, user.id),
      eq(essaysTable.themeId, themeId),
      eq(essaysTable.status, "draft"),
    )).limit(1);

  if (!draft) return res.json(null);

  return res.json({
    id: draft.id,
    themeId: draft.themeId,
    text: draft.text,
    wordCount: draft.wordCount,
    status: draft.status,
    updatedAt: draft.updatedAt,
  });
});

// PUT /api/essays/draft  — upsert the draft for a theme (one draft per user+theme)
router.put("/essays/draft", requireApiAuth, async (req, res) => {
  const parsed = SaveEssayDraftBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const [theme] = await db.select().from(essayThemesTable).where(eq(essayThemesTable.id, parsed.data.themeId)).limit(1);
  if (!theme) return res.status(404).json({ error: "Theme not found" });

  const wordCount = parsed.data.text.trim().split(/\s+/).filter(Boolean).length;
  const now = new Date();

  const findDraft = () => db.select().from(essaysTable)
    .where(and(
      eq(essaysTable.userId, user.id),
      eq(essaysTable.themeId, parsed.data.themeId),
      eq(essaysTable.status, "draft"),
    )).limit(1);

  const [existing] = await findDraft();

  let draft: typeof essaysTable.$inferSelect;
  if (existing) {
    const [updated] = await db.update(essaysTable)
      .set({ text: parsed.data.text, wordCount, updatedAt: now })
      .where(eq(essaysTable.id, existing.id))
      .returning();
    draft = updated!;
  } else {
    try {
      const [inserted] = await db.insert(essaysTable).values({
        userId: user.id,
        themeId: parsed.data.themeId,
        text: parsed.data.text,
        wordCount,
        status: "draft",
        updatedAt: now,
      }).returning();
      draft = inserted!;
    } catch (err: unknown) {
      // Concurrent autosave won the insert race (partial unique index): fall back to update.
      if ((err as { code?: string })?.code !== "23505") throw err;
      const [raced] = await findDraft();
      const [updated] = await db.update(essaysTable)
        .set({ text: parsed.data.text, wordCount, updatedAt: now })
        .where(eq(essaysTable.id, raced!.id))
        .returning();
      draft = updated!;
    }
  }

  return res.json({
    id: draft.id,
    themeId: draft.themeId,
    text: draft.text,
    wordCount: draft.wordCount,
    status: draft.status,
    updatedAt: draft.updatedAt,
  });
});

// GET /api/essays/:id
router.get("/essays/:id", requireApiAuth, async (req, res) => {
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
router.post("/essays/:id/correct", requireApiAuth, async (req, res) => {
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
  if (essay.status === "draft") return res.status(400).json({ error: "Cannot correct a draft" });

  if (isTrialExpired(user)) {
    return res.status(403).json({
      code: PLAN_LIMIT_CODE,
      error: "Seu período gratuito de 2 dias terminou. Escolha um plano para continuar!",
    });
  }
  if (user.planType === "free") {
    const totalSubmitted = await getEssayUsageCount(user.id, "total");
    if (totalSubmitted > TRIAL_LIMITS.essays) {
      return res.status(403).json({
        code: PLAN_LIMIT_CODE,
        error: "O plano gratuito permite apenas 1 correção de redação. Assine um plano para continuar!",
      });
    }
  } else if (user.planType === "essential") {
    const monthlyEssays = await getEssayUsageCount(user.id, "month");
    if (monthlyEssays > ESSENTIAL_MONTHLY_LIMITS.essaysPerMonth) {
      return res.status(403).json({
        code: PLAN_LIMIT_CODE,
        error: `Você atingiu o limite de ${ESSENTIAL_MONTHLY_LIMITS.essaysPerMonth} redações/mês do Plano Essencial. Faça upgrade para o Completo VIP!`,
      });
    }
  }

  let correction: CorrectionResult;
  try {
    correction = await correctEssayWithOpenAI(essay.text, theme?.title ?? "Tema livre");
  } catch (err) {
    req.log.error(err, "OpenAI essay correction failed, using fallback");
    correction = fallbackCorrection(essay.text);
  }

  await db.update(essaysTable).set({
    status: "corrected",
    score: correction.totalScore,
    correctionData: correction,
  }).where(eq(essaysTable.id, id));

  return res.json(correction);
});

// GET /api/essay-themes
router.get("/essay-themes", requireApiAuth, async (req, res) => {
  const themes = await db.select().from(essayThemesTable);
  return res.json(themes);
});

export default router;
