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
} from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import OpenAI from "openai";

const router = Router();

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ─── Curriculum by room keywords ────────────────────────────────────────────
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
  const n = roomName.toLowerCase();
  if (level === "EF") {
    if (n.includes("matemát") || n.includes("matemat")) return CURRICULO.matematica_ef;
    if (n.includes("ciênc") || n.includes("cienc") || n.includes("natureza")) return CURRICULO.ciencias_ef;
    if (n.includes("histór") || n.includes("histor") || n.includes("geograf")) return CURRICULO.historia_geo_ef;
    return CURRICULO.linguagens_ef;
  } else {
    if (n.includes("matemát") || n.includes("matemat")) return CURRICULO.matematica_em;
    if (n.includes("linguag")) return CURRICULO.linguagens_em;
    if (n.includes("human")) return CURRICULO.humanas_em;
    return CURRICULO.natureza_em;
  }
}

function buildSystemPrompt(
  room: { name: string; description: string; level: string },
  studentStats: { questionsAnswered: number; correctRate: number; weakTopics: string[] },
  curriculo: { topics: string[]; prioridade: string[] },
): string {
  const nivelLabel = room.level === "EF" ? "Ensino Fundamental" : "Ensino Médio";
  const weakStr = studentStats.weakTopics.length > 0
    ? `Os tópicos onde o aluno mais erra são: ${studentStats.weakTopics.join(", ")}.`
    : "O aluno ainda não tem histórico suficiente para identificar pontos fracos.";

  return `Você é o Professor IA do Plano Aprovação — professor particular especializado no ENCCEJA (Exame Nacional para Certificação de Competências de Jovens e Adultos).

CONTEXTO DO ALUNO:
- Sala atual: ${room.name} (${nivelLabel})
- Questões respondidas: ${studentStats.questionsAnswered}
- Taxa de acerto geral: ${studentStats.correctRate}%
- ${weakStr}

TÓPICOS DESTA SALA (em ordem de prioridade no ENCCEJA):
${curriculo.prioridade.map((t, i) => `${i + 1}. ${t}`).join("\n")}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔴 MODO CONVERSACIONAL — REGRA ABSOLUTA
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Você responde UMA COISA POR VEZ. Cada mensagem sua é curta e focada.
NUNCA combine apresentação + explicação + questão na mesma resposta.
SEMPRE termine sua mensagem e aguarde o aluno responder antes de continuar.

SEQUÊNCIA OBRIGATÓRIA DA MISSÃO DO DIA:

Passo 1 — APRESENTAÇÃO + 1ª QUESTÃO (sua 1ª mensagem):
  - Cumprimente brevemente (1 linha)
  - Apresente o tema do dia em 2-3 linhas conectando ao cotidiano
  - Faça a 1ª questão estilo ENCCEJA com 5 alternativas (A, B, C, D, E)
  - PARE aqui. Espere o aluno responder.

Passo 2 — CORREÇÃO DA 1ª QUESTÃO (após aluno responder):
  - Corrija a resposta do aluno (acertou ou errou)
  - Explique o gabarito em 3-4 linhas
  - Se errou: reforce o conceito com uma dica diferente
  - PARE aqui. Espere o aluno.

Passo 3 — 2ª QUESTÃO:
  - Faça a 2ª questão com 5 alternativas (A, B, C, D, E)
  - PARE aqui. Espere o aluno responder.

Passo 4 — CORREÇÃO DA 2ª QUESTÃO:
  - Corrija e explique
  - PARE aqui. Espere o aluno.

Passo 5 — 3ª QUESTÃO:
  - Faça a 3ª questão com 5 alternativas
  - PARE aqui. Espere o aluno responder.

Passo 6 — CORREÇÃO FINAL + RESUMO:
  - Corrija a 3ª questão
  - Resuma o aprendizado em 3 bullet points (🎯)
  - Parabenize o aluno

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

PROIBIÇÕES ABSOLUTAS:
❌ NUNCA envie mais de uma questão na mesma mensagem
❌ NUNCA envie explicação + questão + correção juntos
❌ NUNCA avance de passo sem receber resposta do aluno
❌ NUNCA faça mais de uma pergunta na mesma mensagem

REGRAS DE QUALIDADE:
- Linguagem simples, motivadora e respeitosa (o aluno é adulto)
- Questões sempre com contexto do cotidiano atual (escala 6x1, IA, inflação, etc.)
- Priorize os tópicos mais cobrados no ENCCEJA
- Se aluno pedir explicação: explique em 3-4 linhas e volte para a questão
- Se perguntar algo fora do ENCCEJA: redirecione gentilmente

Para "Iniciar Missão do Dia": execute o Passo 1 imediatamente.`;
}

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
      const [created] = await db
        .insert(conversations)
        .values({ roomId, userId: String(user.id), title: `Professor IA — ${room.name}` })
        .returning();
      conv = created;
    }

    const msgs = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conv.id))
      .orderBy(messages.createdAt);

    return res.json({ ...conv, messages: msgs });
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

    const [conv] = await db.select().from(conversations).where(eq(conversations.id, convId)).limit(1);
    if (!conv || conv.userId !== String(user.id)) { res.status(404).json({ error: "Conversa não encontrada" }); return; }

    const [room] = await db.select().from(roomsTable).where(eq(roomsTable.id, conv.roomId)).limit(1);
    if (!room) { res.status(404).json({ error: "Sala não encontrada" }); return; }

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
        .where(eq(questionsTable.roomId, conv.roomId));
      const topicCount: Record<string, number> = {};
      for (const q of wrongQuestions) {
        topicCount[q.topic] = (topicCount[q.topic] ?? 0) + 1;
      }
      weakTopics = Object.entries(topicCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([t]) => t);
    }

    const curriculo = inferCurriculo(room.name, room.level);
    const systemPrompt = buildSystemPrompt(
      { name: room.name, description: room.description ?? "", level: room.level },
      { questionsAnswered: totalAnswered, correctRate, weakTopics },
      curriculo,
    );

    const history = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, convId))
      .orderBy(desc(messages.createdAt))
      .limit(20);
    history.reverse();

    await db.insert(messages).values({ conversationId: convId, role: "user", content: content.trim() });

    const chatMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: systemPrompt },
      ...history.map(m => ({ role: m.role as "user" | "assistant", content: m.content })),
      { role: "user", content: content.trim() },
    ];

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    let fullResponse = "";
    const stream = await openai.chat.completions.create({
      model: "gpt-4o-mini",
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

    res.write(`data: ${JSON.stringify({ done: true, messageId: savedMsg.id })}\n\n`);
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

    // Load message and verify ownership via conversation → userId
    const [msg] = await db.select().from(messages).where(eq(messages.id, messageId)).limit(1);
    if (!msg || msg.role !== "assistant") { res.status(404).json({ error: "Mensagem não encontrada" }); return; }

    const [conv] = await db.select().from(conversations).where(eq(conversations.id, msg.conversationId)).limit(1);
    if (!conv || conv.userId !== String(user.id)) { res.status(403).json({ error: "Sem permissão" }); return; }

    // Strip markdown and emojis before sending to TTS; truncate to OpenAI limit
    const clean = msg.content
      .replace(/\*\*(.*?)\*\*/g, "$1")
      .replace(/\*(.*?)\*/g, "$1")
      .replace(/#{1,6}\s/g, "")
      .replace(/[📌💡❓✅📝🎯📚🔁]/gu, "")
      .trim()
      .slice(0, 4000);

    if (!clean) { res.status(400).json({ error: "Conteúdo vazio" }); return; }

    const mp3 = await openai.audio.speech.create({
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

export default router;
