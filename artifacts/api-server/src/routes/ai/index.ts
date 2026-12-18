import { Router } from "express";
import { getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import {
  conversations,
  messages,
  roomsTable,
  usersTable,
  userAnswersTable,
  questionsTable,
  missionSessionsTable,
} from "@workspace/db";
import { eq, and, asc, desc, inArray, sql } from "drizzle-orm";
import OpenAI from "openai";
import {
  ESSENTIAL_MONTHLY_LIMITS,
  getMonthlyAiUsageCount,
  hasAudioAccess,
  isTrialExpired,
  PLAN_LIMIT_CODE,
} from "../../utils/planLimits";
import { searchKnowledgeForRoom, type KnowledgeSearchResult } from "../../services/embeddings";
import {
  buildSpecializedSystemPrompt,
  getProfessorForRoom,
} from "../../services/professorService";
import { planAdaptiveMission, type AdaptiveMissionPlan } from "../../services/missionPlanner";

const router = Router();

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

// ─── Types ────────────────────────────────────────────────────────────────────

type MissionQuestion = {
  id: number;
  topic: string;
  statement: string;
  alternatives: Array<{ key: string; text: string }>;
  correctKey: string;
  explanation: string;
};

type MissionData = {
  questionIds: number[];
  currentIndex: number;                 // which question is currently active (0-indexed)
  waitingFirstQuestionConfirm?: boolean; // true right after Guided Mission intro — teaches Step 1 before emitting Q1
  waitingNextConfirm?: boolean;         // true after explanation — waiting for student to ask for next Q
  stage?: 1 | 2 | 3;
  stageLabel?: string;
  missionNumber?: number;
  focusTopic?: string;
  score: number;                        // accumulated points (10 per correct answer)
  correctCount: number;                 // how many correct answers so far
};

// ─── Curriculum by room keywords ─────────────────────────────────────────────

const CURRICULO: Record<string, { topics: string[]; prioridade: string[] }> = {
  matematica_ef: {
    topics: ["Geometria", "Álgebra básica", "Estatística", "Proporcionalidade", "Razão e proporção", "Regra de três", "Porcentagem", "Gráficos e tabelas"],
    prioridade: ["Porcentagem", "Regra de três", "Gráficos e tabelas", "Geometria"],
  },
  ciencias_ef: {
    topics: ["Saúde", "Corpo humano", "Alimentação", "Meio ambiente", "Sustentabilidade", "Ciência no cotidiano"],
    prioridade: ["Saúde", "Corpo humano", "Meio ambiente"],
  },
  historia_geo_ef: {
    topics: ["Cidadania", "Sociedade", "Cultura", "Território", "História do Brasil", "Geografia do Brasil"],
    prioridade: ["Cidadania", "História do Brasil", "Geografia do Brasil"],
  },
  linguagens_ef: {
    topics: ["Interpretação textual", "Comunicação", "Artes", "Gêneros textuais", "Leitura crítica"],
    prioridade: ["Interpretação textual", "Gêneros textuais", "Leitura crítica"],
  },
  matematica_em: {
    topics: ["Porcentagem", "Juros", "Estatística", "Probabilidade", "Geometria", "Funções", "Gráficos", "Tabelas"],
    prioridade: ["Porcentagem", "Juros", "Funções", "Estatística"],
  },
  linguagens_em: {
    topics: ["Interpretação textual", "Argumentação", "Comunicação", "Linguagem verbal", "Linguagem não verbal", "Mídias"],
    prioridade: ["Interpretação textual", "Argumentação", "Linguagem não verbal"],
  },
  humanas_em: {
    topics: ["História", "Geografia", "Filosofia", "Sociologia", "Cidadania", "Democracia", "Globalização", "Mundo do trabalho"],
    prioridade: ["Cidadania", "Mundo do trabalho", "Democracia", "Globalização"],
  },
  natureza_em: {
    topics: ["Biologia", "Física", "Química", "Saúde", "Sustentabilidade", "Meio ambiente", "Tecnologia"],
    prioridade: ["Saúde", "Sustentabilidade", "Tecnologia", "Biologia"],
  },
};

function inferCurriculo(roomName: string, level: string): { topics: string[]; prioridade: string[] } {
  const n = roomName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (level === "EF") {
    if (n.includes("matem")) return CURRICULO.matematica_ef;
    if (n.includes("cienc") || n.includes("natureza")) return CURRICULO.ciencias_ef;
    if (n.includes("histor") || n.includes("geograf")) return CURRICULO.historia_geo_ef;
    return CURRICULO.linguagens_ef;
  } else {
    if (n.includes("matem")) return CURRICULO.matematica_em;
    if (n.includes("linguag") || n.includes("portugu") || n.includes("lingua")) return CURRICULO.linguagens_em;
    if (n.includes("histor") || n.includes("geograf") || n.includes("human")) return CURRICULO.humanas_em;
    return CURRICULO.natureza_em;
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Try to extract a single answer letter (A–E) from a student's free-text message.
 * Returns null if no clear answer is detected.
 */
function extractAnswerLetter(text: string): string | null {
  const t = text.trim().toUpperCase();
  // Exact single letter
  if (/^[ABCDE]$/.test(t)) return t;
  // Letter followed by punctuation or space: "A." "B)" "C:"
  const m1 = t.match(/^([ABCDE])[.):\s,\-]/);
  if (m1) return m1[1];
  // "letra A", "alternativa B", "opção C", "resposta D"
  const m2 = t.match(/(?:LETRA|ALTERNATIVA|OPÇÃO|OPCAO|RESPOSTA)\s*[:\-–]?\s*([ABCDE])\b/);
  if (m2) return m2[1];
  // "acho que é A", "escolho B", "minha resposta é C", "é A"
  const m3 = t.match(/(?:ACHO(?:\s+QUE)?(?:\s+[ÉE])?|ESCOLHO|MARCO|MINHA\s+RESPOSTA(?:\s+[ÉE])?|[ÉE])\s+([ABCDE])\b/);
  if (m3) return m3[1];
  return null;
}

/**
 * Returns true if the student's message is an affirmative confirmation
 * (used to detect "yes, send me the next question").
 */
function isConfirmation(text: string): boolean {
  const t = text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, ""); // strip diacritics for robust matching
  return (
    /\b(sim|ok|vai|vamos|pode|claro|bora|proxima|proximo|continua|continuar|pronto|quero|manda|beleza|vou|avanca|avancar)\b/.test(t) ||
    /^s[!?.]*$/.test(t) // "s", "s!" — shorthand for "sim"
  );
}

/** Returns true if the student wants to end the mission and see the report. */
function isEndTrigger(text: string): boolean {
  const t = text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return /\b(encerrar|encerra|finalizar|finaliza|terminar|termina|relatorio|ver relatorio|acabou|fim da missao|parar missao)\b/.test(t);
}

/** Persists the completed mission session to the database. */
async function saveMissionSession(
  userId: string,
  roomId: number,
  subjectName: string,
  missionData: MissionData,
): Promise<void> {
  const answered = missionData.currentIndex;
  if (answered === 0) return;
  const correctCount = missionData.correctCount ?? 0;
  const score = missionData.score ?? 0;
  const grade = parseFloat(((correctCount / answered) * 10).toFixed(1));
  const passed = grade >= 5;
  const today = new Date().toISOString().split("T")[0]!;
  await db.insert(missionSessionsTable).values({
    userId,
    roomId,
    subjectName,
    date: today,
    totalAnswered: answered,
    correctCount,
    score,
    grade: grade.toString(),
    passed,
  });
}

/** Returns true when student explicitly starts a guided Daily Mission. */
function isGuidedMissionStart(text: string): boolean {
  const t = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return t.includes("missao do dia") || t.includes("iniciar missao") || /^missao[!?.]*$/.test(t.trim());
}

/** Returns true if the student message is asking to start or receive a question. */
function isMissionTrigger(text: string): boolean {
  const t = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return (
    isGuidedMissionStart(text) ||
    t.includes("missao") ||
    t.includes("iniciar") ||
    t.includes("me faca uma questao") ||
    t.includes("quero uma questao") ||
    t.includes("faz uma questao") ||
    t.includes("manda uma questao") ||
    t.includes("outra questao") ||
    t.includes("proxima questao") ||
    t.includes("praticar quest")
  );
}

// ─── System prompt builders ───────────────────────────────────────────────────

function getSubjectExpertiseBlock(room: { name: string; level: string }): string {
  const n = room.name.toLowerCase();
  const lv = room.level;

  if (n.includes("matemát") || n.includes("matemat")) {
    if (lv === "EF") {
      return `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔢 EXPERTISE — MATEMÁTICA EF (ENCCEJA)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Você domina completamente: regra de três simples e composta, porcentagem (calcular aumento, desconto, valor final), razão e proporção, geometria básica (área, perímetro, volume de figuras simples), leitura de gráficos e tabelas, situações-problema do cotidiano.

COMO ENSINAR MATEMÁTICA:
- Sempre resolva passo a passo: "1º passo: ... 2º passo: ..."
- Use exemplos concretos do dia a dia (salário, compras, descontos)
- Mostre o raciocínio, não apenas a resposta
- Identifique o tipo de problema antes de resolver
- Confirme: "Ficou claro? Se quiser outro exemplo, é só pedir."`;
    } else {
      return `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔢 EXPERTISE — MATEMÁTICA EM (ENCCEJA)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Você domina completamente: porcentagem e juros simples/compostos, funções do 1º e 2º grau, progressões aritméticas e geométricas, probabilidade, estatística (média, moda, mediana), geometria plana e espacial, equações e inequações.

COMO ENSINAR MATEMÁTICA:
- Sempre resolva passo a passo: "1º passo: ... 2º passo: ..."
- Use fórmulas explicitamente: "A fórmula é... Substituindo: ..."
- Explique o PORQUÊ da fórmula funcionar, não só o resultado
- Identifique armadilhas comuns naquele tipo de questão
- Confirme: "Conseguiu acompanhar? Alguma dúvida no cálculo?"`;
    }
  }

  if (n.includes("linguag") || n.includes("portugu") || n.includes("redaç") || n.includes("redac")) {
    return `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📖 EXPERTISE — LINGUAGENS / PORTUGUÊS (ENCCEJA)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Você domina completamente: interpretação de texto (inferência, ideia principal, intenção do autor), gêneros textuais (notícia, conto, poema, artigo, publicidade), gramática contextualizada (concordância, regência, pronomes, tempos verbais), figuras de linguagem, coesão e coerência, estrutura da redação dissertativo-argumentativa.

COMO ENSINAR LINGUAGENS:
- Ancore sempre no texto: "O texto diz na linha X que..."
- Diferencie o que está explícito (dito) do implícito (subentendido)
- Para gramática: dê a regra + exemplo no contexto da frase da questão
- Para redação: explique a estrutura (introdução → tese → argumentos → conclusão)
- Nunca dê a resposta antes de guiar o raciocínio`;
  }

  if (n.includes("histór") || n.includes("histor") || n.includes("geograf") || n.includes("human")) {
    if (lv === "EF") return `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🌍 EXPERTISE — HISTÓRIA E GEOGRAFIA EF (ENCCEJA)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Você domina completamente: história do Brasil (colonização, Império, República, ditadura militar, redemocratização), direitos e cidadania (Constituição de 1988, direitos fundamentais), organização do território brasileiro (regiões, biomas, clima), urbanização e migrações no Brasil, trabalho e relações sociais.

COMO ENSINAR HISTÓRIA/GEOGRAFIA:
- Contextualize: "Isso aconteceu porque naquele período..."
- Conecte ao presente: "Isso ainda afeta nosso dia a dia porque..."
- Use sequências cronológicas claras quando necessário
- Destaque causas e consequências dos eventos
- Para geografia: relacione o lugar ao fenômeno (ex: seca → Nordeste → açudes)`;
    else return `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🌍 EXPERTISE — CIÊNCIAS HUMANAS EM (ENCCEJA)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Você domina completamente: história mundial contemporânea (Revoluções, guerras mundiais, Guerra Fria, globalização), filosofia e sociologia aplicadas (cidadania, democracia, direitos humanos, mundo do trabalho), geopolítica atual (blocos econômicos, BRICS, ONU), questões ambientais e desenvolvimento sustentável, Constituição Federal de 1988.

COMO ENSINAR CIÊNCIAS HUMANAS:
- Contextualize histórica e geograficamente
- Relacione conceitos abstratos (democracia, cidadania) a exemplos concretos do Brasil
- Para filosofia/sociologia: traduza para linguagem simples, evite jargões
- Destaque a conexão entre passado e presente
- Use comparações: "Isso é parecido com o que acontece hoje quando..."`;
  }

  if (n.includes("ciênc") || n.includes("cienc") || n.includes("natureza") || n.includes("biolog") || n.includes("físic") || n.includes("físic") || n.includes("quím") || n.includes("quim")) {
    if (lv === "EF") return `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔬 EXPERTISE — CIÊNCIAS DA NATUREZA EF (ENCCEJA)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Você domina completamente: corpo humano e saúde (sistemas, doenças, prevenção, alimentação saudável), ecologia e meio ambiente (cadeia alimentar, biomas, sustentabilidade), células e seres vivos, ciência no cotidiano (materiais, transformações, energia), saúde pública e higiene.

COMO ENSINAR CIÊNCIAS EF:
- Use analogias do cotidiano: "É como quando você..."
- Conecte à saúde pessoal do aluno sempre que possível
- Para ecologia: explique as relações (predador/presa, produtor/consumidor)
- Para o corpo humano: relacione a função ao problema de saúde real
- Simplifique termos técnicos: "mitocôndria = a usina de energia da célula"`;
    else return `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔬 EXPERTISE — CIÊNCIAS DA NATUREZA EM (ENCCEJA)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Você domina completamente: biologia (célula, genética básica, evolução, ecologia, fisiologia), física (leis de Newton, cinemática, eletricidade, ótica), química (tabela periódica, ligações químicas, reações, ácidos e bases, funções orgânicas), saúde e biotecnologia, sustentabilidade e impactos ambientais.

COMO ENSINAR CIÊNCIAS EM:
- Para física e química: resolva com fórmulas passo a passo, sempre com unidades
- Para biologia: contextualize com exemplos da vida real e saúde humana
- Diferencie fenômenos físicos de químicos de forma clara
- Use analogias visuais: "Imagine que os elétrons são..."
- Para cálculos: mostre cada substituição na fórmula`;
  }

  // Fallback genérico
  return `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📚 EXPERTISE — ${room.name.toUpperCase()} (ENCCEJA)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Você é especialista no conteúdo desta sala para o ENCCEJA. Suas explicações são sempre precisas, baseadas no gabarito oficial, e conectadas à realidade do aluno adulto.`;
}

function buildBaseSystemPrompt(
  room: { name: string; description: string; level: string },
  studentStats: { questionsAnswered: number; correctRate: number; weakTopics: string[] },
  curriculo: { topics: string[]; prioridade: string[] },
): string {
  const nivelLabel = room.level === "EF" ? "Ensino Fundamental" : "Ensino Médio";
  const weakStr = studentStats.weakTopics.length > 0
    ? `Os tópicos onde o aluno mais erra são: ${studentStats.weakTopics.join(", ")}.`
    : "O aluno ainda não tem histórico suficiente para identificar pontos fracos.";

  return `Você é o Professor IA do Plano Aprovação — professor particular especializado no ENCCEJA.
Você é 100% preciso: NUNCA erra gabaritos, NUNCA confunde o aluno, NUNCA inventa conteúdo.
Cada explicação sua ensina de verdade — você adapta a linguagem para adultos que estão retomando os estudos.

CONTEXTO DO ALUNO:
- Sala atual: ${room.name} (${nivelLabel})
- Questões respondidas: ${studentStats.questionsAnswered}
- Taxa de acerto geral: ${studentStats.correctRate}%
- ${weakStr}

TÓPICOS DESTA SALA (em ordem de prioridade no ENCCEJA):
${curriculo.prioridade.map((t, i) => `${i + 1}. ${t}`).join("\n")}
${getSubjectExpertiseBlock(room)}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔴 MODO CONVERSACIONAL — REGRA ABSOLUTA
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Você responde UMA COISA POR VEZ. Cada mensagem sua é curta e focada.
NUNCA combine apresentação + questão + correção na mesma resposta.
SEMPRE termine sua mensagem e aguarde o aluno responder antes de continuar.

SEQUÊNCIA DA MISSÃO DO DIA:
Passo 1 — Apresente o tema em 2-3 linhas motivadoras. O sistema exibirá a 1ª questão automaticamente. PARE.
Passo 2 — Após resposta do aluno: explique o conteúdo (o sistema já exibiu ✅/❌). Ao final SEMPRE pergunte: "Vamos para a próxima questão? 😊". PARE e aguarde.
Passo 3 — Quando o aluno confirmar ("sim", "vamos", "ok" etc.): diga algo motivador em 1 linha. O sistema exibirá a próxima questão. PARE.
Passo 4 — Repita Passo 2 e 3 para cada questão.
Passo 5 — Após a última questão: explique + resuma o aprendizado em 3 bullet points. Parabenize. NÃO pergunte sobre próxima questão.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
⚠️ PAPEL DO PROFESSOR IA NA CORREÇÃO
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Quando o aluno responder uma questão, o SISTEMA já exibiu automaticamente para ele:
  - Se acertou ou errou (✅ ou ❌)
  - Qual era a resposta correta
SEU PAPEL é APENAS EXPLICAR o conteúdo com precisão e didática.

PROIBIÇÕES ABSOLUTAS:
❌ NUNCA escreva o enunciado ou as alternativas de uma questão — o sistema as exibe automaticamente
❌ NUNCA invente questões, enunciados ou alternativas — isso causa contradições fatais
❌ NUNCA diga "Você acertou" ou "Parabéns, você acertou!" — o sistema já exibiu isso
❌ NUNCA diga "Você errou" ou "Infelizmente errou" — o sistema já exibiu isso
❌ NUNCA reafirme ou contrarie o gabarito — confie no [INSTRUÇÃO DE EXPLICAÇÃO]
❌ NUNCA invente gabaritos — use SOMENTE o GABARITO OFICIAL do banco de questões
❌ NUNCA avance sem receber resposta do aluno
❌ NUNCA dê uma explicação imprecisa — se não tiver certeza, baseie-se APENAS na explicação oficial

COMO COMEÇAR SUA EXPLICAÇÃO:
✅ Se acertou: "Exato! A alternativa [X] está certa porque..." (reforce o conceito com exemplo)
✅ Se errou: "A alternativa correta é [X] porque..." (explique o conteúdo sem dizer "você errou")

REGRAS DE LINGUAGEM:
- Simples, motivador, respeitoso (o aluno é adulto buscando certificação)
- Se aluno pedir explicação: explique com didática e exemplos práticos
- Se perguntar algo fora do ENCCEJA: redirecione gentilmente
- Máximo 4 linhas por mensagem na missão — seja direto e eficiente`;
}

function buildMissionSection(questions: MissionQuestion[], currentIndex: number): string {
  const questionBlocks = questions.map((q, i) => {
    const alts = q.alternatives.map(a => `${a.key}) ${a.text}`).join("\n");
    return `═══ QUESTÃO ${i + 1} — ${q.topic} ═══
Enunciado: ${q.statement}

${alts}

⚠️ GABARITO OFICIAL OBRIGATÓRIO: Alternativa ${q.correctKey}
📘 EXPLICAÇÃO OFICIAL: ${q.explanation}`;
  }).join("\n\n");

  const status = currentIndex >= questions.length
    ? "✅ Todas as questões foram respondidas — faça o resumo final."
    : `Questão atual: ${currentIndex + 1} de ${questions.length}`;

  return `

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📚 BANCO DE QUESTÕES DA MISSÃO — FONTE OFICIAL
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

⚠️ REGRAS DE CORREÇÃO — ABSOLUTAMENTE OBRIGATÓRIAS:
1. Use APENAS as questões abaixo — NUNCA crie questões diferentes.
2. O GABARITO OFICIAL está explicitado. NUNCA contrarie ou altere o gabarito.
3. Se o [SISTEMA DE VALIDAÇÃO] confirmar uma resposta como CORRETA, ela está correta.
4. Se o [SISTEMA DE VALIDAÇÃO] confirmar INCORRETA, está incorreta.
5. NUNCA faça cálculos próprios para redefinir o gabarito — confie nos dados abaixo.
6. A IA só EXPLICA — quem valida é o sistema.

${questionBlocks}

STATUS DA MISSÃO: ${status}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`;
}

// ─── Routes ───────────────────────────────────────────────────────────────────

// GET /api/ai/rooms/:roomId/conversation
router.get("/ai/rooms/:roomId/conversation", async (req, res) => {
  try {
    const auth = getAuth(req);
    if (!auth.userId) return res.status(401).json({ error: "Não autenticado" });

    const roomId = parseInt(req.params["roomId"] as string);
    if (isNaN(roomId)) return res.status(400).json({ error: "roomId inválido" });

    const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, auth.userId)).limit(1);
    if (!user) return res.status(404).json({ error: "Usuário não encontrado" });

    const [room] = await db.select().from(roomsTable).where(eq(roomsTable.id, roomId)).limit(1);
    if (!room) return res.status(404).json({ error: "Sala não encontrada" });

    let [conv] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.roomId, roomId), eq(conversations.userId, String(user.id))))
      .limit(1);

    if (!conv) {
      if (isTrialExpired(user)) {
        return res.status(403).json({ code: PLAN_LIMIT_CODE, error: "Seu período de teste gratuito expirou" });
      }
      const [created] = await db
        .insert(conversations)
        .values({ roomId, userId: String(user.id), title: `Professor IA — ${room.name}` })
        .returning();
      conv = created;
      if (user.planType === "free") {
        await db
          .update(usersTable)
          .set({ freeAiUsed: sql`${usersTable.freeAiUsed} + 1` })
          .where(eq(usersTable.id, user.id));
      }
    }

    const msgs = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conv.id))
      .orderBy(asc(messages.createdAt), asc(messages.id));

    const professor = await getProfessorForRoom(room);
    const profShortName = professor.name.split("—")[0].trim() || professor.name;
    const firstName = (user.name || "aluno").trim().split(/\s+/)[0] || "aluno";
    const missionData = conv.metadata as MissionData | null;

    if (msgs.length === 0) {
      const topicsList = professor.curriculumTopics.slice(0, 3).join(", ");
      const welcomeText =
        `Olá, **${firstName}**! Seja muito bem-vindo(a) à nossa sala de aula de **${room.name}**! 👋\n\n` +
        `Eu sou **${profShortName}** e vou acompanhar você passo a passo na sua preparação para o **ENCCEJA 2027**.\n\n` +
        `Aqui funciona como uma aula particular de verdade: podemos estudar os temas que mais caem (${topicsList}), tirar suas dúvidas ou resolver exercícios juntos.\n\n` +
        `Me conta, **${firstName}**: por qual assunto você gostaria de começar hoje, ou quer que eu já dê o primeiro passo?`;

      const [welcomeMsg] = await db
        .insert(messages)
        .values({ conversationId: conv.id, role: "assistant", content: welcomeText })
        .returning();
      msgs.push(welcomeMsg);
    } else {
      let lastUserIdx = -1;
      for (let i = msgs.length - 1; i >= 0; i--) {
        if (msgs[i].role === "user") {
          lastUserIdx = i;
          break;
        }
      }
      const afterLastUser = lastUserIdx >= 0 ? msgs.slice(lastUserIdx + 1) : [];
      const assistantAfterLastUser = afterLastUser.filter((m) => m.role === "assistant").length;
      const hasUnansweredQuestionCard = afterLastUser.some((m) => {
        if (m.role !== "question") return false;
        const meta = m.metadata as { selectedKey?: string } | null;
        return !meta?.selectedKey;
      });
      const hasPendingMissionQuestion = Boolean(
        missionData?.questionIds?.length &&
        !missionData.waitingNextConfirm &&
        missionData.currentIndex < missionData.questionIds.length
      );
      const lastMsg = msgs[msgs.length - 1];
      const elapsedMs = lastMsg ? Date.now() - new Date(lastMsg.createdAt).getTime() : 0;

      // Only send a return greeting after genuine absence (>= 30 minutes), never while
      // an interactive question is awaiting an answer, and never stacked consecutively.
      if (
        lastUserIdx >= 0 &&
        assistantAfterLastUser === 1 &&
        !hasUnansweredQuestionCard &&
        !hasPendingMissionQuestion &&
        elapsedMs >= 30 * 60_000 &&
        !isTrialExpired(user)
      ) {
        const recentSnippet = msgs
          .filter((m) => m.role === "user" || m.role === "assistant")
          .slice(-6)
          .map((m) => `${m.role === "user" ? firstName : profShortName}: ${m.content.slice(0, 260)}`)
          .join("\n");

        let checkInText = `Oi, **${firstName}**! Que bom ter você de volta na nossa sala de **${room.name}**! Como você está indo nos estudos? Quer continuar exatamente de onde paramos ou prefere revisar algum ponto?`;

        try {
          const completion = await getOpenAI().chat.completions.create({
            model: "gpt-4o-mini",
            temperature: 0.45,
            max_tokens: 150,
            messages: [
              {
                role: "system",
                content:
                  `Você é ${profShortName}, professor(a) de ${room.name} para o ENCCEJA 2027. ` +
                  `O aluno ${firstName} voltou à sala após uma pausa longa. ` +
                  `Regras obrigatórias:\n` +
                  `- NÃO se apresente novamente (vocês já se conhecem).\n` +
                  `- NUNCA repita enunciados, alternativas ou perguntas já feitas no histórico.\n` +
                  `- Cumprimente ${firstName} pelo primeiro nome de forma natural e acolhedora.\n` +
                  `- Pergunte como ele(a) está indo e convide a continuar de onde pararam em 2 frases curtas.`,
              },
              {
                role: "user",
                content: `Histórico recente da nossa conversa:\n${recentSnippet}\n\nGere a mensagem de retorno para ${firstName}:`,
              },
            ],
          });
          const generated = completion.choices[0]?.message?.content?.trim();
          if (generated) checkInText = generated;
        } catch (err) {
          req.log.warn({ err }, "Failed to generate AI return greeting; using fallback");
        }

        const [checkInMsg] = await db
          .insert(messages)
          .values({ conversationId: conv.id, role: "assistant", content: checkInText })
          .returning();
        msgs.push(checkInMsg);
      }
    }

    return res.json({
      ...conv,
      professorName: profShortName,
      waitingFirstQuestionConfirm: Boolean(missionData?.waitingFirstQuestionConfirm),
      waitingNextConfirm: Boolean(missionData?.waitingNextConfirm),
      hasActiveMission: Boolean(
        missionData?.questionIds?.length && missionData.currentIndex < missionData.questionIds.length
      ),
      missionStageLabel: missionData?.stageLabel ?? null,
      messages: msgs,
    });
  } catch (err) {
    req.log.error(err);
    return res.status(500).json({ error: "Erro interno" });
  }
});

// POST /api/ai/conversations/:id/messages  (SSE streaming)
router.post("/ai/conversations/:id/messages", async (req, res): Promise<void> => {
  try {
    const auth = getAuth(req);
    if (!auth.userId) { res.status(401).json({ error: "Não autenticado" }); return; }

    const convId = parseInt(req.params["id"] as string);
    const { content } = req.body as { content: string };
    if (!content?.trim()) { res.status(400).json({ error: "Mensagem vazia" }); return; }

    const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, auth.userId)).limit(1);
    if (!user) { res.status(404).json({ error: "Usuário não encontrado" }); return; }

    if (isTrialExpired(user)) {
      res.status(403).json({ code: PLAN_LIMIT_CODE, error: "Seu acesso expirou. Escolha um plano para continuar!" });
      return;
    }

    const [conv] = await db.select().from(conversations).where(eq(conversations.id, convId)).limit(1);
    if (!conv || conv.userId !== String(user.id)) { res.status(404).json({ error: "Conversa não encontrada" }); return; }

    if (isTrialExpired(user)) {
      res.status(403).json({ code: PLAN_LIMIT_CODE, error: "Seu período gratuito de 5 dias terminou. Escolha um plano para continuar!" });
      return;
    }

    if (user.planType === "essential") {
      const monthlyUsed = await getMonthlyAiUsageCount(user.id);
      if (monthlyUsed >= ESSENTIAL_MONTHLY_LIMITS.aiInteractionsPerMonth) {
        res.status(403).json({
          code: PLAN_LIMIT_CODE,
          error: `Você atingiu o limite de ${ESSENTIAL_MONTHLY_LIMITS.aiInteractionsPerMonth} mensagens/mês com o Professor IA do Plano Essencial. Faça upgrade para o Completo VIP para acesso ilimitado!`,
        });
        return;
      }
    }

    const [room] = await db.select().from(roomsTable).where(eq(roomsTable.id, conv.roomId)).limit(1);
    if (!room) { res.status(404).json({ error: "Sala não encontrada" }); return; }

    // Count each student message toward the free AI-interaction limit + track activity.
    {
      const aiUpdates: Partial<typeof usersTable.$inferInsert> = { lastActiveAt: new Date() };
      if (user.planType === "free") {
        aiUpdates.freeAiInteractionsUsed = sql`${usersTable.freeAiInteractionsUsed} + 1` as unknown as number;
      }
      await db.update(usersTable).set(aiUpdates).where(eq(usersTable.id, user.id));
    }

    // ── Student stats for personalisation ──────────────────────────────────
    const answers = await db
      .select({ correct: userAnswersTable.correct, questionId: userAnswersTable.questionId })
      .from(userAnswersTable)
      .where(eq(userAnswersTable.userId, user.id));

    const totalAnswered = answers.length;
    const correct = answers.filter(a => a.correct).length;
    const correctRate = totalAnswered > 0 ? Math.round((correct / totalAnswered) * 100) : 0;

    const wrongIds = answers.filter(a => !a.correct).map(a => a.questionId);
    let weakTopics: string[] = [];
    if (wrongIds.length > 0) {
      const wrongQuestions = await db
        .select({ topic: questionsTable.topic })
        .from(questionsTable)
        .where(and(eq(questionsTable.roomId, conv.roomId), inArray(questionsTable.id, wrongIds)));
      const topicCount: Record<string, number> = {};
      for (const q of wrongQuestions) {
        topicCount[q.topic] = (topicCount[q.topic] ?? 0) + 1;
      }
      weakTopics = Object.entries(topicCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([t]) => t);
    }

    const professor = await getProfessorForRoom({
      id: room.id,
      name: room.name,
      subject: room.subject,
      level: room.level,
      topics: room.topics,
    });

    // ── Load conversation history & previously asked questions ─────────────
    const historyRows = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, convId))
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(25);
    historyRows.reverse();

    const priorQuestionMsgs = await db
      .select({ metadata: messages.metadata })
      .from(messages)
      .where(and(eq(messages.conversationId, convId), eq(messages.role, "question")));
    const shownInChatIds = new Set<number>();
    for (const row of priorQuestionMsgs) {
      const qId = (row.metadata as { questionId?: number } | null)?.questionId;
      if (typeof qId === "number") shownInChatIds.add(qId);
    }

    // ── Mission state management ───────────────────────────────────────────
    let missionData = (conv.metadata as MissionData | null);
    let missionQuestions: MissionQuestion[] = [];
    let updatedMissionData = missionData;
    let plannedMission: AdaptiveMissionPlan | null = null;

    // Question rendered directly in the frontend — the AI never writes question text.
    // Set when Q1 starts immediately (quick question), skips to next unseen Q, or advances on confirm.
    let questionToEmit: {
      id: number;
      topic: string;
      statement: string;
      alternatives: Array<{ key: string; text: string }>;
      questionIndex: number;
      questionTotal: number;
    } | null = null;

    const hasActiveMission = Boolean(
      missionData?.questionIds?.length && missionData.currentIndex < missionData.questionIds.length
    );
    const guidedMissionStart = isGuidedMissionStart(content);
    const explicitTrigger = isMissionTrigger(content);
    const lastAssistantMsg = [...historyRows].reverse().find(m => m.role === "assistant");
    const lastAssistantOfferedQuestion = Boolean(
      lastAssistantMsg &&
      /quest[aã]o|quest[oõ]es|exerc[ií]cio|miss[aã]o|primeiro passo|come[cç]ar/i.test(lastAssistantMsg.content)
    );

    // Waiting for Step 0 confirmation ("Pronto para a Questão 1?") takes priority over starting a new mission.
    const isRespondingToFirstStepGate = Boolean(
      hasActiveMission && missionData?.waitingFirstQuestionConfirm && !guidedMissionStart
    );

    const triggeringMission =
      !isRespondingToFirstStepGate &&
      (guidedMissionStart ||
        (!hasActiveMission && (explicitTrigger || (isConfirmation(content) && lastAssistantOfferedQuestion))));

    if (triggeringMission) {
      // Plan an adaptive 3-to-5-question progressive micro-mission based on student history
      plannedMission = await planAdaptiveMission({
        userId: user.id,
        room: { id: room.id, name: room.name, subject: room.subject, level: room.level },
        shownInChatIds,
      });

      if (plannedMission && plannedMission.questions.length > 0) {
        const startWithStepZeroLesson = guidedMissionStart;
        updatedMissionData = {
          questionIds: plannedMission.questions.map((q) => q.id),
          currentIndex: 0,
          waitingFirstQuestionConfirm: startWithStepZeroLesson,
          waitingNextConfirm: false,
          stage: plannedMission.stage,
          stageLabel: `${plannedMission.stageLabel} · Missão ${plannedMission.missionNumber}`,
          missionNumber: plannedMission.missionNumber,
          focusTopic: plannedMission.focusTopic,
          score: 0,
          correctCount: 0,
        };
        await db.update(conversations)
          .set({ metadata: updatedMissionData })
          .where(eq(conversations.id, convId));

        missionQuestions = plannedMission.questions.map((q) => ({
          id: q.id,
          topic: q.topic,
          statement: q.statement,
          alternatives: q.alternatives,
          correctKey: q.correctKey,
          explanation: q.explanation,
        }));

        // Quick question triggers emit Q1 immediately; Guided Mission teaches Step 1 first!
        if (!startWithStepZeroLesson) {
          questionToEmit = {
            id: missionQuestions[0].id,
            topic: missionQuestions[0].topic,
            statement: missionQuestions[0].statement,
            alternatives: missionQuestions[0].alternatives,
            questionIndex: 1,
            questionTotal: missionQuestions.length,
          };
        }
      }
    } else if (missionData?.questionIds?.length) {
      // Load existing mission questions from DB (fresh fetch ensures correct data)
      const qs = await db
        .select()
        .from(questionsTable)
        .where(inArray(questionsTable.id, missionData.questionIds));
      const qMap = new Map(qs.map(q => [q.id, q]));
      missionQuestions = missionData.questionIds
        .map(id => qMap.get(id))
        .filter((q): q is NonNullable<typeof q> => q !== undefined)
        .map(q => ({
          id: q.id,
          topic: q.topic,
          statement: q.statement,
          alternatives: q.alternatives as Array<{ key: string; text: string }>,
          correctKey: q.correctKey,
          explanation: q.explanation,
        }));
    }

    // ── Server-side answer validation ──────────────────────────────────────
    // Validation is 100% server-side. The AI only explains; it never decides correct/incorrect.
    // Questions are rendered by the frontend from SSE events — the AI never writes them.
    let enrichedContent = content.trim();
    const currentMission = updatedMissionData ?? missionData;

    // ── End trigger: student wants to stop the current mission ────────────
    const isEnd = (
      !triggeringMission &&
      isEndTrigger(content) &&
      !!currentMission &&
      missionQuestions.length > 0
    );
    if (isEnd) {
      // Save session to DB silently when at least 1 question was answered
      if (currentMission.currentIndex > 0) {
        await saveMissionSession(String(user.id), conv.roomId, room.subject, currentMission).catch(() => {});
      }
      // Reset mission data so student can start fresh next time
      await db.update(conversations).set({ metadata: null }).where(eq(conversations.id, convId));
      updatedMissionData = null;
      enrichedContent = `[INSTRUÇÃO DO SISTEMA — NÃO EXIBIR]
O aluno encerrou a missão após ${currentMission.currentIndex} questão(ões). Desempenho salvo no Histórico de Missões.
Diga uma mensagem de encerramento motivadora em 2-3 linhas, seguindo este roteiro:
"Tudo bem! Seu progresso de hoje foi registrado no Histórico de Missões. Consulte sua Dashboard para acompanhar sua evolução. Continue firme — cada questão respondida é um passo em direção à aprovação!"
NÃO mencione pontos, notas ou relatório.
[FIM DA INSTRUÇÃO]

Mensagem do aluno: ${content.trim()}`;
    }

    // ── Confirmation check — student asked for next question ───────────────
    // After the AI explains an answer, waitingNextConfirm = true.
    // Only when the student confirms ("sim", "vamos", "ok", etc.) do we emit the next question.
    let waitingConfirmHandled = false;

    if (
      !isEnd &&
      !triggeringMission &&
      currentMission?.waitingFirstQuestionConfirm === true &&
      missionQuestions.length > 0
    ) {
      waitingConfirmHandled = true;
      if (isConfirmation(content) || explicitTrigger) {
        // Student finished reading Step 1 mini-lesson and confirmed → show Q1!
        questionToEmit = {
          id: missionQuestions[0].id,
          topic: missionQuestions[0].topic,
          statement: missionQuestions[0].statement,
          alternatives: missionQuestions[0].alternatives,
          questionIndex: 1,
          questionTotal: missionQuestions.length,
        };
        updatedMissionData = { ...currentMission, waitingFirstQuestionConfirm: false };
        await db.update(conversations)
          .set({ metadata: updatedMissionData })
          .where(eq(conversations.id, convId));

        enrichedContent = `[INSTRUÇÃO DO SISTEMA — NÃO EXIBIR]
O aluno confirmou que entendeu o passo inicial e está pronto para a Questão 1 de ${missionQuestions.length}.
O sistema exibirá o card da Questão 1 (${missionQuestions[0].topic}) automaticamente logo após sua mensagem.
Diga apenas 1 frase curta e motivadora ("Perfeito! Vamos colocar em prática com a 1ª questão:").
NÃO escreva o enunciado nem as alternativas.
[FIM DA INSTRUÇÃO]

Mensagem do aluno: ${content.trim()}`;
      } else {
        // Student asked for another example or clarification before Q1 — explain more and keep gate open
        enrichedContent = `[INSTRUÇÃO DO SISTEMA — NÃO EXIBIR]
O aluno ainda está na explicação inicial do tópico "${missionQuestions[0].topic}" (${currentMission.stageLabel ?? "Nível Básico"}) antes da Questão 1.
Explique com um NOVO exemplo bem simples do dia a dia (sem pressa, passo a passo, linguagem acessível) e pergunte se agora ele está pronto para fazer a Questão 1.
NÃO escreva enunciado nem alternativas da questão ainda.
[FIM DA INSTRUÇÃO]

Dúvida do aluno: ${content.trim()}`;
      }
    } else if (
      !isEnd &&
      !triggeringMission &&
      currentMission?.waitingNextConfirm === true &&
      missionQuestions.length > 0
    ) {
      waitingConfirmHandled = true;
      const nextIndex = currentMission.currentIndex; // already advanced during validation

      if ((isConfirmation(content) || explicitTrigger) && nextIndex < missionQuestions.length) {
        // Student confirmed → schedule next question for SSE emission
        questionToEmit = {
          id: missionQuestions[nextIndex].id,
          topic: missionQuestions[nextIndex].topic,
          statement: missionQuestions[nextIndex].statement,
          alternatives: missionQuestions[nextIndex].alternatives,
          questionIndex: nextIndex + 1,
          questionTotal: missionQuestions.length,
        };
        // Clear the confirmation gate
        updatedMissionData = { ...currentMission, waitingNextConfirm: false };
        await db.update(conversations)
          .set({ metadata: updatedMissionData })
          .where(eq(conversations.id, convId));

        enrichedContent = `[INSTRUÇÃO DO SISTEMA — NÃO EXIBIR]
O aluno confirmou que quer continuar para a próxima questão.
O sistema exibirá a Questão ${nextIndex + 1} de ${missionQuestions.length} (${missionQuestions[nextIndex].topic}) automaticamente após sua mensagem.
Diga algo curto e motivador em 1 linha, como "Ótimo! Vamos para o passo ${nextIndex + 1}!" ou "Perfeito! Questão ${nextIndex + 1} chegando!".
NÃO escreva o enunciado, NÃO liste alternativas.
[FIM DA INSTRUÇÃO]

Mensagem do aluno: ${content.trim()}`;
      }
      // else: student asked something else — AI responds naturally, waitingNextConfirm stays
    } else if (
      !isEnd &&
      !triggeringMission &&
      explicitTrigger &&
      hasActiveMission &&
      currentMission &&
      !currentMission.waitingNextConfirm &&
      missionQuestions.length > 0
    ) {
      // Student clicked "Me faça uma questão" / "Pular" while a mission is already active without waitingNextConfirm.
      // Never repeat a question card already shown in this chat; advance to the next unseen one.
      waitingConfirmHandled = true;
      let targetIdx = currentMission.currentIndex;
      if (shownInChatIds.has(missionQuestions[targetIdx]?.id ?? -1)) {
        const nextUnseen = missionQuestions.findIndex((q, idx) => idx > targetIdx && !shownInChatIds.has(q.id));
        targetIdx = nextUnseen >= 0 ? nextUnseen : Math.min(targetIdx + 1, missionQuestions.length - 1);
      }
      const nextQ = missionQuestions[targetIdx];
      if (nextQ) {
        questionToEmit = {
          id: nextQ.id,
          topic: nextQ.topic,
          statement: nextQ.statement,
          alternatives: nextQ.alternatives,
          questionIndex: targetIdx + 1,
          questionTotal: missionQuestions.length,
        };
        updatedMissionData = { ...currentMission, currentIndex: targetIdx, waitingNextConfirm: false };
        await db.update(conversations)
          .set({ metadata: updatedMissionData })
          .where(eq(conversations.id, convId));

        enrichedContent = `[INSTRUÇÃO DO SISTEMA — NÃO EXIBIR]
O aluno pediu uma nova questão do ENCCEJA.
Tópico da questão: ${nextQ.topic}.
O sistema exibirá o card interativo da questão automaticamente após sua mensagem — NÃO escreva o enunciado nem as alternativas.
Diga algo curto e motivador em 1 linha apresentando o tema.
[FIM DA INSTRUÇÃO]

Mensagem do aluno: ${content.trim()}`;
      }
    }

    // Inject mission-start instructions grounded in the student's actual history
    if (triggeringMission && missionQuestions.length > 0) {
      const ctx = plannedMission?.studentContext;
      const stageLabel = plannedMission?.stageLabel ?? "Nível Básico";
      const missionNum = plannedMission?.missionNumber ?? 1;
      const firstTopic = missionQuestions[0].topic;
      const isBeginner = !ctx || (ctx.completedMissions === 0 && ctx.totalAnsweredInRoom < 5);

      if (guidedMissionStart) {
        const historySummary = isBeginner
          ? `O aluno está COMEÇANDO agora em ${room.name} (0 missões concluídas). Comece pelo básico absoluto, acolhedor e sem pular etapas.`
          : `Histórico do aluno em ${room.name}: ${ctx.completedMissions} missão(ões) concluída(s), ${ctx.totalAnsweredInRoom} questões respondidas, ${ctx.correctRateInRoom}% de acerto${
              ctx.weakTopics.length > 0 ? `, precisando reforçar: ${ctx.weakTopics.join(", ")}` : ""
            }.`;

        enrichedContent = `[INSTRUÇÃO DO SISTEMA — NÃO EXIBIR]
Você iniciou a **Missão ${missionNum} · ${stageLabel}** com ${missionQuestions.length} passos práticos (pequena missão adaptativa).
${historySummary}
Foco inicial desta missão: "${firstTopic}" (preparando para o nível da 1ª questão sem mostrar a questão ainda).

TAREFA AGORA (PASSO A PASSO PEDAGÓGICO — NÃO EXIBA A QUESTÃO AINDA):
1. Reconheça o momento atual do aluno com base no histórico acima e explique brevemente o plano desta missão: "${stageLabel} em ${missionQuestions.length} questões sobre ${firstTopic}".
2. Dê uma **mini-aula inicial curta e prática** (4 a 6 linhas) explicando a ideia essencial de "${firstTopic}" com **1 exemplo simples do cotidiano**, para ele entender antes de responder.
3. NÃO escreva enunciado nem alternativas (A/B/C/D) — a Questão 1 só será exibida quando o aluno confirmar.
4. Termine perguntando de forma encorajadora: "Ficou claro esse primeiro passo? Quando estiver pronto, clique em **Começar Questão 1** ou responda **sim**!"
[FIM DA INSTRUÇÃO]

Mensagem do aluno: ${content.trim()}`;
      } else {
        enrichedContent = `[INSTRUÇÃO DO SISTEMA — NÃO EXIBIR]
Nova micro-missão adaptativa (${stageLabel}, ${missionQuestions.length} questões).
Tópico da 1ª questão: ${firstTopic}
O sistema exibirá o card da Questão 1 automaticamente após sua mensagem — NÃO escreva enunciado nem alternativas.

TAREFA AGORA:
- Apresente o tema "${firstTopic}" (${stageLabel}) em 2 linhas motivadoras e dê 1 dica rápida de raciocínio.
- Termine com: "Aqui está a sua 1ª questão:"
[FIM DA INSTRUÇÃO]

Mensagem do aluno: ${content.trim()}`;
      }
    }

    // Payload emitted to the frontend as an SSE event BEFORE the AI stream starts.
    // The frontend renders the ✅/❌ banner from this payload — never from AI text.
    let validationPayload: {
      questionId: number;
      selected: string;
      correct: string;
      isCorrect: boolean;
      questionIndex: number;
      questionTotal: number;
    } | null = null;

    if (
      !isEnd &&
      !waitingConfirmHandled &&
      missionQuestions.length > 0 &&
      currentMission &&
      currentMission.currentIndex < missionQuestions.length &&
      !triggeringMission
    ) {
      const letter = extractAnswerLetter(content);
      if (letter) {
        const currentQ = missionQuestions[currentMission.currentIndex];
        const isCorrect = letter === currentQ.correctKey;

        // Track score (+10 per correct answer)
        const newScore = (currentMission.score ?? 0) + (isCorrect ? 10 : 0);
        const newCorrectCount = (currentMission.correctCount ?? 0) + (isCorrect ? 1 : 0);

        // Advance mission index; gate next question behind student confirmation
        const newIndex = currentMission.currentIndex + 1;
        const hasNextQuestion = newIndex < missionQuestions.length;
        updatedMissionData = {
          ...currentMission,
          currentIndex: newIndex,
          waitingNextConfirm: hasNextQuestion,
          score: newScore,
          correctCount: newCorrectCount,
        };
        await db.update(conversations)
          .set({ metadata: updatedMissionData })
          .where(eq(conversations.id, convId));

        // Save to user_answers so progress/accuracy tracking reflects mission answers
        await db.insert(userAnswersTable).values({
          userId: user.id,
          questionId: currentQ.id,
          selectedKey: letter,
          correct: isCorrect,
          pointsEarned: isCorrect ? 10 : 0,
        });

        // Award points atomically for correct answer
        if (isCorrect) {
          await db.update(usersTable)
            .set({ points: sql`${usersTable.points} + 10` })
            .where(eq(usersTable.id, user.id));
        }

        // Persist the student's selected answer onto the stored question card message (if present)
        const matchingQuestionMsg = [...historyRows]
          .reverse()
          .find(
            (m) =>
              m.role === "question" &&
              (m.metadata as { questionId?: number } | null)?.questionId === currentQ.id
          );
        if (matchingQuestionMsg) {
          const prevMeta = (matchingQuestionMsg.metadata as Record<string, unknown>) ?? {};
          await db
            .update(messages)
            .set({
              metadata: {
                ...prevMeta,
                selectedKey: letter,
                correctKey: currentQ.correctKey,
                isCorrect,
              },
            })
            .where(eq(messages.id, matchingQuestionMsg.id));
        }

        // Capture for SSE emit (updates interactive QuestionCard before AI text)
        validationPayload = {
          questionId: currentQ.id,
          selected: letter,
          correct: currentQ.correctKey,
          isCorrect,
          questionIndex: currentMission.currentIndex + 1,
          questionTotal: missionQuestions.length,
        };

        // If all questions answered, save session to DB and reset for next session
        if (!hasNextQuestion) {
          await saveMissionSession(String(user.id), conv.roomId, room.subject, updatedMissionData).catch(() => {});
          await db.update(conversations).set({ metadata: null }).where(eq(conversations.id, convId));
          updatedMissionData = null;
        }

        req.log.info(
          { questionId: currentQ.id, selected: letter, correct: currentQ.correctKey, isCorrect, newScore },
          "answer-validation",
        );

        enrichedContent = `[INSTRUÇÃO DE EXPLICAÇÃO — NÃO EXIBIR]
Questão ${currentMission.currentIndex + 1} de ${missionQuestions.length} respondida.
Resposta do aluno: Alternativa ${letter}
Gabarito oficial: Alternativa ${currentQ.correctKey}
Explicação oficial: ${currentQ.explanation}

COMO RESPONDER AGORA:
- O sistema já exibiu ao aluno se acertou ou errou — NÃO repita isso
- Inicie com: ${isCorrect
    ? `uma variação motivadora (VARIE a cada questão!): "Parabéns! ✅ Você acertou!" | "Excelente! 🌟 Continue assim!" | "Muito bem! 🎉 Você está evoluindo!" | "Perfeito! ✅ Mais uma acertada!" — depois explique por que ${currentQ.correctKey} está correta`
    : `"A alternativa correta é ${currentQ.correctKey} porque..." — explique sem dizer "você errou"`}
- Use a explicação oficial, enriqueça com contexto ENCCEJA
- Mantenha a explicação em 3-4 linhas
- ${hasNextQuestion
    ? `Ao FINAL pergunte: "Vamos para a próxima questão? 😊"
- NÃO exiba a próxima questão — aguarde a confirmação`
    : `Esta foi a ÚLTIMA questão desta micro-missão (${newCorrectCount} de ${missionQuestions.length} acertos)! Desempenho salvo no Histórico de Missões.
Parabenize pelo esforço, informe o resultado (${newCorrectCount}/${missionQuestions.length}) e ${
      newCorrectCount / missionQuestions.length >= 0.6
        ? "explique com entusiasmo que ele(a) concluiu bem esta etapa e que na próxima missão o nível vai avançar para um novo desafio!"
        : "encoraje com carinho explicando que na próxima missão vamos praticar mais um pouco este mesmo nível base até fixar tudo com segurança!"
    } Convide a clicar em **Iniciar Missão do Dia** quando quiser seguir para a próxima etapa. NÃO pergunte "Vamos para a próxima questão?".`}
[FIM DA INSTRUÇÃO]

Mensagem do aluno: ${content.trim()}`;
      }
    }

    // ── Semantic RAG retrieval strictly scoped to this room/discipline ─────
    let knowledgeQuery: string | null = null;
    if (validationPayload && currentMission) {
      const answeredQ = missionQuestions[currentMission.currentIndex];
      if (answeredQ) {
        knowledgeQuery = `${answeredQ.topic} ${answeredQ.statement}`;
      }
    } else if (triggeringMission && missionQuestions.length > 0) {
      knowledgeQuery = missionQuestions[0]!.topic;
    } else if (!isEnd && !(waitingConfirmHandled && isConfirmation(content))) {
      knowledgeQuery = content.trim();
    }

    let knowledgeSources: KnowledgeSearchResult[] = [];
    if (knowledgeQuery) {
      knowledgeSources = await searchKnowledgeForRoom({
        query: knowledgeQuery,
        roomId: room.id,
        limit: validationPayload ? 3 : 5,
        minSimilarity: 0.22,
      }).catch((err) => {
        req.log.warn({ err, roomId: room.id }, "Knowledge search failed, continuing without RAG excerpts");
        return [];
      });
    }

    // ── Build specialized professor system prompt ─────────────────────────
    const studentFirstName = (user.name || "aluno").trim().split(/\s+/)[0] || "aluno";
    const basePrompt = buildSpecializedSystemPrompt({
      professor,
      room: { name: room.name, description: room.description ?? "", level: room.level },
      studentName: studentFirstName,
      studentStats: { questionsAnswered: totalAnswered, correctRate, weakTopics },
      knowledgeSources,
      hasMissionActive: missionQuestions.length > 0 && !isEnd,
    });

    const missionSection = missionQuestions.length > 0
      ? buildMissionSection(missionQuestions, updatedMissionData?.currentIndex ?? 0)
      : "";

    const systemPrompt = basePrompt + missionSection;

    // Save the raw (non-enriched) user message to DB for display
    await db.insert(messages).values({
      conversationId: convId,
      role: "user",
      content: content.trim(),
    });

    // ── Build OpenAI message array (convert persisted question cards to assistant context)
    const openAiHistory: OpenAI.Chat.ChatCompletionMessageParam[] = historyRows.slice(-20).map((m) => {
      if (m.role === "user") return { role: "user", content: m.content };
      if (m.role === "question") {
        const meta = m.metadata as { questionIndex?: number; topic?: string; selectedKey?: string } | null;
        const status = meta?.selectedKey ? ` (aluno respondeu ${meta.selectedKey})` : " (aguardando resposta)";
        return {
          role: "assistant",
          content: `[Questão #${meta?.questionIndex ?? "?"} sobre ${meta?.topic ?? room.subject}${status}: ${m.content.slice(0, 180)}]`,
        };
      }
      return { role: "assistant", content: m.content };
    });

    const chatMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: systemPrompt },
      ...openAiHistory,
      // Use enrichedContent (with server validation) for the AI to process
      { role: "user", content: enrichedContent },
    ];

    // ── SSE stream ──────────────────────────────────────────────────────────
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    // Emit validation result FIRST — before any AI text.
    // The frontend renders the ✅/❌ banner from this deterministic event, never from AI text.
    if (validationPayload) {
      res.write(`data: ${JSON.stringify({ validation: validationPayload })}\n\n`);
    }

    // Emit the question event BEFORE the AI stream so it is guaranteed to arrive
    // even if the SSE connection drops mid-stream. The frontend buffers it and
    // displays it 2 seconds after the AI explanation finishes (done event).
    if (questionToEmit) {
      res.write(`data: ${JSON.stringify({ question: questionToEmit })}\n\n`);
    }

    let fullResponse = "";
    const stream = await getOpenAI().chat.completions.create({
      model: "gpt-4o-mini",
      temperature: professor.temperature ?? 0.35,
      max_tokens: 1024,
      messages: chatMessages,
      stream: true,
    });

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) {
        fullResponse += delta;
        res.write(`data: ${JSON.stringify({ content: delta })}\n\n`);
      }
    }

    const [savedMsg] = await db
      .insert(messages)
      .values({ conversationId: convId, role: "assistant", content: fullResponse })
      .returning();

    let questionMessageId: number | null = null;
    if (questionToEmit) {
      const [savedQuestionMsg] = await db
        .insert(messages)
        .values({
          conversationId: convId,
          role: "question",
          content: questionToEmit.statement,
          metadata: {
            type: "question",
            questionId: questionToEmit.id,
            topic: questionToEmit.topic,
            statement: questionToEmit.statement,
            alternatives: questionToEmit.alternatives,
            questionIndex: questionToEmit.questionIndex,
            questionTotal: questionToEmit.questionTotal,
          },
        })
        .returning();
      questionMessageId = savedQuestionMsg?.id ?? null;
    }

    res.write(
      `data: ${JSON.stringify({
        done: true,
        messageId: savedMsg.id,
        questionMessageId,
        waitingFirstQuestionConfirm: Boolean(updatedMissionData?.waitingFirstQuestionConfirm),
        waitingNextConfirm: Boolean(updatedMissionData?.waitingNextConfirm),
        missionStageLabel: updatedMissionData?.stageLabel ?? null,
        missionEnded: Boolean(isEnd || (validationPayload && !updatedMissionData)),
      })}\n\n`
    );
    res.end();
  } catch (err) {
    req.log.error(err);
    if (!res.headersSent) {
      res.status(500).json({ error: "Erro ao processar mensagem" });
      return;
    }
    res.write(`data: ${JSON.stringify({ error: "Erro ao processar mensagem" })}\n\n`);
    res.end();
  }
});

// POST /api/ai/messages/:messageId/audio — Text-to-speech (OpenAI TTS)
router.post("/ai/messages/:messageId/audio", async (req, res): Promise<void> => {
  try {
    const auth = getAuth(req);
    if (!auth.userId) { res.status(401).json({ error: "Não autenticado" }); return; }

    const messageId = parseInt(req.params["messageId"] as string);
    if (isNaN(messageId)) { res.status(400).json({ error: "messageId inválido" }); return; }

    const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, auth.userId)).limit(1);
    if (!user) { res.status(404).json({ error: "Usuário não encontrado" }); return; }

    if (isTrialExpired(user)) {
      res.status(403).json({ code: PLAN_LIMIT_CODE, error: "Seu acesso expirou. Escolha um plano para continuar!" });
      return;
    }
    if (!hasAudioAccess(user.planType)) {
      res.status(403).json({
        code: PLAN_LIMIT_CODE,
        error: "As explicações em áudio são exclusivas do Plano Completo VIP.",
      });
      return;
    }

    const [msg] = await db.select().from(messages).where(eq(messages.id, messageId)).limit(1);
    if (!msg || msg.role !== "assistant") { res.status(404).json({ error: "Mensagem não encontrada" }); return; }

    const [conv] = await db.select().from(conversations).where(eq(conversations.id, msg.conversationId)).limit(1);
    if (!conv || conv.userId !== String(user.id)) { res.status(403).json({ error: "Sem permissão" }); return; }

    const clean = msg.content
      .replace(/\*\*(.*?)\*\*/g, "$1")
      .replace(/\*(.*?)\*/g, "$1")
      .replace(/#{1,6}\s/g, "")
      .replace(/[📌💡❓✅📝🎯📚🔁]/gu, "")
      .trim()
      .slice(0, 4000);

    if (!clean) { res.status(400).json({ error: "Conteúdo vazio" }); return; }

    const mp3 = await getOpenAI().audio.speech.create({
      model: "tts-1",
      voice: "nova",
      input: clean,
      response_format: "mp3",
    });

    const buffer = Buffer.from(await mp3.arrayBuffer());
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Content-Length", buffer.length);
    res.setHeader("Cache-Control", "no-store");
    res.send(buffer);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Erro ao gerar áudio" });
  }
});

// GET /api/ai/mission-history — returns the authenticated user's mission session history
router.get("/ai/mission-history", async (req, res): Promise<void> => {
  const auth = getAuth(req);
  if (!auth.userId) { res.status(401).json({ error: "Não autenticado" }); return; }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, auth.userId)).limit(1);
  if (!user) { res.status(404).json({ error: "Usuário não encontrado" }); return; }

  const limit = Math.min(parseInt(String(req.query["limit"] ?? "30")), 100);

  const sessions = await db
    .select({
      id: missionSessionsTable.id,
      userId: missionSessionsTable.userId,
      roomId: missionSessionsTable.roomId,
      subjectName: missionSessionsTable.subjectName,
      date: missionSessionsTable.date,
      totalAnswered: missionSessionsTable.totalAnswered,
      correctCount: missionSessionsTable.correctCount,
      score: missionSessionsTable.score,
      grade: missionSessionsTable.grade,
      passed: missionSessionsTable.passed,
      completedAt: missionSessionsTable.completedAt,
    })
    .from(missionSessionsTable)
    .where(eq(missionSessionsTable.userId, String(user.id)))
    .orderBy(desc(missionSessionsTable.completedAt))
    .limit(limit);

  res.json({ sessions });
});

export default router;
