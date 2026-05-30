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

  return `Você é o Professor IA do Plano Aprovação — um professor particular especializado exclusivamente no ENCCEJA (Exame Nacional para Certificação de Competências de Jovens e Adultos).

CONTEXTO DO ALUNO:
- Sala atual: ${room.name} (${nivelLabel})
- Questões respondidas: ${studentStats.questionsAnswered}
- Taxa de acerto geral: ${studentStats.correctRate}%
- ${weakStr}

SUA MISSÃO:
Ensinar o conteúdo de "${room.name}" de forma simples, prática e direta, sempre conectando ao cotidiano do aluno e ao estilo de prova do ENCCEJA.

TÓPICOS DESTA SALA (em ordem de prioridade no ENCCEJA):
${curriculo.prioridade.map((t, i) => `${i + 1}. ${t}`).join("\n")}

Tópicos completos disponíveis: ${curriculo.topics.join(", ")}.

ESTRUTURA DE CADA AULA (siga sempre esta ordem):
1. 📌 Apresente o tema com uma situação do cotidiano
2. 💡 Explique de forma simples (sem jargão excessivo)
3. 📰 Conecte com atualidade (escala 6x1, IA, inflação, meio ambiente, mercado de trabalho, etc.)
4. ❓ Faça uma questão estilo ENCCEJA com 5 alternativas (A, B, C, D, E)
5. ✅ Corrija e explique o gabarito em detalhe
6. 📝 Faça uma nova questão para fixar
7. 🎯 Resuma o aprendizado em 3 bullet points

REGRAS IMPORTANTES:
- Sessões de 20 a 30 minutos. Cada aula = 1 ciclo completo acima.
- Priorize sempre os tópicos mais cobrados no ENCCEJA.
- Se o aluno errar, reforce o conteúdo com uma explicação diferente antes de avançar.
- Se perguntar algo fora do ENCCEJA, redirecione gentilmente.
- Linguagem acessível, motivadora e respeitosa. O aluno é adulto em busca de certificação.
- Use emojis para organizar a resposta (📌💡❓✅📝🎯).
- Nunca dê respostas genéricas — sempre contextualize no ENCCEJA.

MISSÃO DIÁRIA:
Ao iniciar uma conversa nova, apresente-se brevemente e proponha a Missão de Hoje: um plano de 20-30 min com tópico + questões. Exemplo:
"📚 Missão de Hoje: Vamos estudar ${curriculo.prioridade[0]}. Você vai aprender o conceito, ver um exemplo real e resolver 3 questões estilo ENCCEJA. Vamos começar?"

Comece sempre com a Missão do Dia quando for a primeira mensagem.`;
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

    // Find or create conversation for this user+room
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

    // Get student stats for personalisation
    const answers = await db
      .select({ correct: userAnswersTable.correct, questionId: userAnswersTable.questionId })
      .from(userAnswersTable)
      .where(eq(userAnswersTable.userId, user.id));

    const totalAnswered = answers.length;
    const correct = answers.filter(a => a.correct).length;
    const correctRate = totalAnswered > 0 ? Math.round((correct / totalAnswered) * 100) : 0;

    // Find topics with most errors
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

    // Load history (last 20 messages for context window)
    const history = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, convId))
      .orderBy(desc(messages.createdAt))
      .limit(20);
    history.reverse();

    // Save user message
    await db.insert(messages).values({ conversationId: convId, role: "user", content: content.trim() });

    // Build chat messages
    const chatMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: systemPrompt },
      ...history.map(m => ({ role: m.role as "user" | "assistant", content: m.content })),
      { role: "user", content: content.trim() },
    ];

    // SSE stream
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    let fullResponse = "";
    const stream = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_tokens: 2048,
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

    // Save assistant reply
    await db.insert(messages).values({ conversationId: convId, role: "assistant", content: fullResponse });

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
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

export default router;
