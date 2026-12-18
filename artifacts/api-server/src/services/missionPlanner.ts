import { db, missionSessionsTable, questionsTable, userAnswersTable } from "@workspace/db";
import { and, desc, eq, inArray } from "drizzle-orm";

export type MissionStage = 1 | 2 | 3;

export interface PlannedMissionQuestion {
  id: number;
  topic: string;
  difficulty: string;
  statement: string;
  alternatives: Array<{ key: string; text: string }>;
  correctKey: string;
  explanation: string;
}

export interface AdaptiveMissionPlan {
  missionNumber: number;
  stage: MissionStage;
  stageLabel: string; // e.g. "Nível Básico" | "Nível Intermediário" | "Nível Avançado"
  focusTopic: string;
  targetSize: number;
  studentContext: {
    completedMissions: number;
    passedMissions: number;
    totalAnsweredInRoom: number;
    correctRateInRoom: number;
    weakTopics: string[];
    masteredTopics: string[];
    lastGrade: number | null;
  };
  questions: PlannedMissionQuestion[];
}

type TopicLadder = {
  tier1: string[]; // Nível Básico (fundamentos)
  tier2: string[]; // Nível Intermediário (consolidação)
  tier3: string[]; // Nível Avançado (aprofundamento)
};

/**
 * Pedagogical topic progression for all 12 ENCCEJA rooms (EF + EM).
 * Ordered from foundational concepts (Tier 1) to intermediate (Tier 2) to advanced (Tier 3).
 */
const ROOM_TOPIC_LADDERS: Record<string, TopicLadder> = {
  // Ensino Fundamental
  "linguagens_ef": {
    tier1: ["Interpretação de Texto"],
    tier2: ["Ortografia", "Pontuação"],
    tier3: ["Gramática"],
  },
  "matematica_ef": {
    tier1: ["Números e Operações"],
    tier2: ["Frações e Decimais", "Medidas"],
    tier3: ["Geometria", "Estatística"],
  },
  "ciencias_ef": {
    tier1: ["Corpo Humano", "Seres Vivos"],
    tier2: ["Ecologia"],
    tier3: ["Física Básica", "Química Básica"],
  },
  "historia_ef": {
    tier1: ["Brasil Colonial", "Independência"],
    tier2: ["República"],
    tier3: ["Guerras Mundiais", "Atualidades"],
  },
  "geografia_ef": {
    tier1: ["Regiões do Brasil", "Cartografia"],
    tier2: ["Relevo e Clima", "População"],
    tier3: ["Globalização"],
  },

  // Ensino Médio
  "linguagens_em": {
    tier1: ["Figuras de Linguagem", "Gramática Normativa"],
    tier2: ["Análise Sintática", "Literatura Brasileira"],
    tier3: ["Redação"],
  },
  "matematica_em": {
    tier1: ["Funções", "Probabilidade"],
    tier2: ["Progressões", "Geometria Analítica"],
    tier3: ["Trigonometria"],
  },
  "fisica_em": {
    tier1: ["Cinemática"],
    tier2: ["Dinâmica", "Termodinâmica"],
    tier3: ["Óptica", "Eletricidade"],
  },
  "quimica_em": {
    tier1: ["Tabela Periódica", "Ligações Químicas"],
    tier2: ["Reações Químicas"],
    tier3: ["Estequiometria", "Química Orgânica"],
  },
  "biologia_em": {
    tier1: ["Citologia", "Ecologia"],
    tier2: ["Botânica e Zoologia", "Evolução"],
    tier3: ["Genética"],
  },
  "historia_em": {
    tier1: ["Era Vargas", "Brasil Contemporâneo"],
    tier2: ["Imperialismo", "Revoluções"],
    tier3: ["Guerra Fria"],
  },
  "geografia_em": {
    tier1: ["Urbanização", "Meio Ambiente"],
    tier2: ["Blocos Econômicos", "Economia Mundial"],
    tier3: ["Geopolítica"],
  },
};

function resolveLadderKey(room: { name: string; subject: string; level: string }): string {
  const n = `${room.name} ${room.subject}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const suffix = room.level === "EF" ? "ef" : "em";

  if (n.includes("matem")) return `matematica_${suffix}`;
  if (n.includes("portug") || n.includes("linguag")) return `linguagens_${suffix}`;
  if (n.includes("cienc")) return "ciencias_ef";
  if (n.includes("fisic")) return "fisica_em";
  if (n.includes("quim")) return "quimica_em";
  if (n.includes("biolog")) return "biologia_em";
  if (n.includes("histor")) return `historia_${suffix}`;
  if (n.includes("geograf")) return `geografia_${suffix}`;
  return `linguagens_${suffix}`;
}

function getTopicTier(topic: string, difficulty: string, ladder: TopicLadder): 1 | 2 | 3 {
  const norm = topic.trim().toLowerCase();
  if (ladder.tier1.some((t) => t.toLowerCase() === norm)) return 1;
  if (ladder.tier2.some((t) => t.toLowerCase() === norm)) return 2;
  if (ladder.tier3.some((t) => t.toLowerCase() === norm)) return 3;
  if (difficulty === "easy") return 1;
  if (difficulty === "hard") return 3;
  return 2;
}

function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Build a personalized, progressive 3-to-5-question micro-mission for a room
 * based on the student's actual mission history, accuracy, and weak topics.
 */
export async function planAdaptiveMission(params: {
  userId: number;
  room: { id: number; name: string; subject: string; level: string };
  shownInChatIds: Set<number>;
}): Promise<AdaptiveMissionPlan | null> {
  const { userId, room, shownInChatIds } = params;
  const ladder = ROOM_TOPIC_LADDERS[resolveLadderKey(room)];

  // 1. Load confirmed questions strictly for THIS room/level (never dump EM into EF)
  const roomQuestions = await db
    .select()
    .from(questionsTable)
    .where(and(eq(questionsTable.roomId, room.id), eq(questionsTable.reviewStatus, "confirmed")));

  if (roomQuestions.length === 0) return null;

  // 2. Load student's completed missions in this room
  const sessions = await db
    .select()
    .from(missionSessionsTable)
    .where(and(eq(missionSessionsTable.userId, String(userId)), eq(missionSessionsTable.roomId, room.id)))
    .orderBy(desc(missionSessionsTable.completedAt), desc(missionSessionsTable.id));

  const completedMissions = sessions.length;
  const passedMissions = sessions.filter((s) => s.passed).length;
  const lastGrade = sessions[0]?.grade ? Number(sessions[0].grade) : null;

  // 3. Load student's answers for THIS room's questions
  const roomQuestionIds = roomQuestions.map((q) => q.id);
  const roomAnswers = await db
    .select()
    .from(userAnswersTable)
    .where(and(eq(userAnswersTable.userId, userId), inArray(userAnswersTable.questionId, roomQuestionIds)));

  const qById = new Map(roomQuestions.map((q) => [q.id, q]));
  const topicStats = new Map<string, { answered: number; correct: number }>();
  const answeredCorrectIds = new Set<number>();
  const answeredWrongIds = new Set<number>();

  for (const ans of roomAnswers) {
    const q = qById.get(ans.questionId);
    if (!q) continue;
    const entry = topicStats.get(q.topic) ?? { answered: 0, correct: 0 };
    entry.answered += 1;
    if (ans.correct) {
      entry.correct += 1;
      answeredCorrectIds.add(ans.questionId);
    } else {
      answeredWrongIds.add(ans.questionId);
    }
    topicStats.set(q.topic, entry);
  }

  const totalAnsweredInRoom = roomAnswers.length;
  const totalCorrectInRoom = roomAnswers.filter((a) => a.correct).length;
  const correctRateInRoom = totalAnsweredInRoom > 0
    ? Math.round((totalCorrectInRoom / totalAnsweredInRoom) * 100)
    : 0;

  const weakTopics: string[] = [];
  const masteredTopics: string[] = [];
  for (const [topic, stat] of topicStats.entries()) {
    const acc = (stat.correct / stat.answered) * 100;
    if (acc < 60) weakTopics.push(topic);
    else if (stat.answered >= 2 && acc >= 75) masteredTopics.push(topic);
  }

  // 4. Determine current progressive stage (1 = Básico, 2 = Intermediário, 3 = Avançado)
  let stage: MissionStage = 1;
  let stageLabel = "Nível Básico";
  let targetSize = 3;

  const hasPassedFoundation = passedMissions >= 1 || (totalAnsweredInRoom >= 5 && correctRateInRoom >= 65);
  const readyForAdvanced = (passedMissions >= 3 || totalAnsweredInRoom >= 14) && correctRateInRoom >= 70;

  if (readyForAdvanced) {
    stage = 3;
    stageLabel = "Nível Avançado";
    targetSize = 5;
  } else if (hasPassedFoundation) {
    stage = 2;
    stageLabel = "Nível Intermediário";
    targetSize = 4;
  }

  // 5. Score and select questions matching the student's current pedagogical stage
  const weakSet = new Set(weakTopics.map((t) => t.toLowerCase()));

  type RankedQ = { q: (typeof roomQuestions)[number]; tier: 1 | 2 | 3; priority: number };
  const ranked: RankedQ[] = roomQuestions.map((q) => {
    const tier = getTopicTier(q.topic, q.difficulty, ladder);
    const seenInChat = shownInChatIds.has(q.id);
    const alreadyMastered = answeredCorrectIds.has(q.id);
    const previouslyMissed = answeredWrongIds.has(q.id) && !alreadyMastered;
    const isWeakTopic = weakSet.has(q.topic.toLowerCase());

    let priority = 0;
    // Unseen in current chat + never answered correctly comes first
    if (!seenInChat) priority += 1000;
    if (!alreadyMastered) priority += 500;
    if (previouslyMissed) priority += 200;

    // Pedagogical stage alignment:
    // Stage 1: strongly prefer Tier 1 (Básico) -> Tier 2 -> Tier 3
    // Stage 2: prefer Tier 2 + weak topics -> Tier 1 -> Tier 3
    // Stage 3: prefer Tier 3 + weak topics -> Tier 2 -> Tier 1
    if (stage === 1) {
      if (tier === 1) priority += 300;
      else if (tier === 2) priority += 120;
      else priority += 10;
    } else if (stage === 2) {
      if (tier === 2) priority += 260;
      else if (tier === 1) priority += 140;
      else priority += 90;
      if (isWeakTopic) priority += 180;
    } else {
      if (tier === 3) priority += 260;
      else if (tier === 2) priority += 150;
      else priority += 60;
      if (isWeakTopic) priority += 160;
    }

    return { q, tier, priority };
  });

  // Group by priority buckets and shuffle within each bucket for natural variety
  const buckets = new Map<number, RankedQ[]>();
  for (const item of ranked) {
    const list = buckets.get(item.priority) ?? [];
    list.push(item);
    buckets.set(item.priority, list);
  }

  const orderedPool: RankedQ[] = [];
  const sortedKeys = [...buckets.keys()].sort((a, b) => b - a);
  for (const key of sortedKeys) {
    orderedPool.push(...shuffleArray(buckets.get(key)!));
  }

  // Prefer keeping Stage 1 focused on 1 foundational topic when possible
  let chosen = orderedPool.slice(0, targetSize);
  if (stage === 1 && chosen.length > 0) {
    const primaryTopic = chosen[0]!.q.topic;
    const sameTopicPool = orderedPool.filter((r) => r.q.topic === primaryTopic);
    if (sameTopicPool.length >= targetSize) {
      chosen = sameTopicPool.slice(0, targetSize);
    }
  }

  // Within the micro-mission, sort easier tiers first and shorter statements first
  chosen.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    return a.q.statement.length - b.q.statement.length;
  });

  const plannedQuestions: PlannedMissionQuestion[] = chosen.map(({ q, tier }) => ({
    id: q.id,
    topic: q.topic,
    difficulty: tier === 1 ? "easy" : tier === 2 ? "medium" : "hard",
    statement: q.statement,
    alternatives: q.alternatives as Array<{ key: string; text: string }>,
    correctKey: q.correctKey,
    explanation: q.explanation,
  }));

  const focusTopic = plannedQuestions[0]?.topic ?? room.subject;

  return {
    missionNumber: completedMissions + 1,
    stage,
    stageLabel,
    focusTopic,
    targetSize: plannedQuestions.length,
    studentContext: {
      completedMissions,
      passedMissions,
      totalAnsweredInRoom,
      correctRateInRoom,
      weakTopics,
      masteredTopics,
      lastGrade,
    },
    questions: plannedQuestions,
  };
}
