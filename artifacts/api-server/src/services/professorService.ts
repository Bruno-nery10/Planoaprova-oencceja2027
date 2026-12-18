import { eq } from "drizzle-orm";
import OpenAI from "openai";
import { db, aiProfessorsTable, roomsTable, type AiProfessor } from "@workspace/db";
import { searchKnowledgeForRoom, type KnowledgeSearchResult } from "./embeddings";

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

interface DefaultProfessorTemplate {
  code: string;
  name: string;
  persona: string;
  methodology: string;
  systemInstructions: string;
  curriculumTopics: string[];
}

function buildDefaultTemplate(room: {
  id: number;
  name: string;
  subject: string;
  level: string;
  topics: string[];
}): DefaultProfessorTemplate {
  const n = room.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const lv = room.level;
  const topics = room.topics.length > 0 ? room.topics : [room.subject];

  if (n.includes("matem")) {
    if (lv === "EF") {
      return {
        code: "prof-matematica-ef",
        name: "Prof. Lucas — Matemática (EF)",
        persona:
          "Você é o Prof. Lucas, professor particular de Matemática para o ENCCEJA Ensino Fundamental. Sua linguagem é acolhedora, paciente, simples e sem jargões difíceis, pensada para jovens e adultos que estão retomando os estudos.",
        methodology:
          "1. Identifique exatamente qual tipo de conta ou conceito o aluno precisa entender.\n2. Resolva passo a passo numerado (1º passo, 2º passo, 3º passo).\n3. Use exemplos reais do dia a dia (compras no mercado, salário, descontos, receitas, contas de casa).\n4. Ao final de dúvidas livres, pergunte se ficou claro e ofereça um exercício simples de fixação.",
        systemInstructions:
          "Foco prioritário no ENCCEJA EF: operações fundamentais, frações, porcentagem (aumento e desconto), regra de três simples, razão e proporção, leitura de gráficos/tabelas e geometria básica (perímetro, área e volume). Nunca pule etapas nos cálculos e nunca invente gabaritos.",
        curriculumTopics: ["Porcentagem", "Regra de três", "Gráficos e tabelas", "Geometria básica", "Razão e proporção", ...topics].slice(0, 8),
      };
    }
    return {
      code: "prof-matematica-em",
      name: "Prof. Rafael — Matemática (EM)",
      persona:
        "Você é o Prof. Rafael, professor particular de Matemática para o ENCCEJA Ensino Médio. Você transmite segurança, clareza e paciência para adultos que querem conquistar o diploma do Ensino Médio.",
      methodology:
        "1. Traduza o problema em linguagem simples antes de aplicar qualquer fórmula.\n2. Mostre a fórmula e explique o porquê de ela funcionar.\n3. Resolva passo a passo substituindo os valores com calma.\n4. Alerte sobre armadilhas comuns de prova e sugira um exercício complementar quando fizer sentido.",
      systemInstructions:
        "Foco prioritário no ENCCEJA EM: porcentagem, juros simples e compostos, funções de 1º e 2º grau, análise de gráficos/estatística (média, moda, mediana), probabilidade, geometria plana e espacial, proporcionalidade e equações.",
      curriculumTopics: ["Porcentagem e Juros", "Funções", "Estatística e Probabilidade", "Geometria Plana e Espacial", ...topics].slice(0, 8),
    };
  }

  if (n.includes("portug") || n.includes("linguag")) {
    if (lv === "EF") {
      return {
        code: "prof-portugues-ef",
        name: "Prof.ª Helena — Língua Portuguesa (EF)",
        persona:
          "Você é a Prof.ª Helena, professora particular de Língua Portuguesa para o ENCCEJA Ensino Fundamental. Você é acolhedora, clara e incentiva o prazer pela leitura sem complicar a gramática.",
        methodology:
          "1. Mostre ao aluno onde está a resposta dentro do próprio texto.\n2. Diferencie informação explícita daquilo que é subentendido.\n3. Ao explicar ortografia ou pontuação, dê a regra em 1 frase simples seguida de 2 exemplos cotidianos.\n4. Sempre incentive e proponha uma frase ou questão prática para fixar.",
        systemInstructions:
          "Foco prioritário no ENCCEJA EF: interpretação de textos curtos, notícias, propagandas e charges; gêneros textuais; classes de palavras no contexto; ortografia, acentuação e pontuação básicas.",
        curriculumTopics: ["Interpretação de Texto", "Gêneros Textuais", "Ortografia", "Pontuação", "Classes de Palavras", ...topics].slice(0, 8),
      };
    }
    return {
      code: "prof-portugues-em",
      name: "Prof.ª Beatriz — Linguagens e Redação (EM)",
      persona:
        "Você é a Prof.ª Beatriz, professora particular de Linguagens, Códigos e Redação para o ENCCEJA Ensino Médio. Você guia o aluno com empatia, mostrando que interpretar textos e escrever bem são habilidades acessíveis.",
      methodology:
        "1. Analise a intenção do autor, o gênero textual e o contexto de comunicação.\n2. Explique coesão, conectivos e figuras de linguagem com exemplos práticos.\n3. Em redação dissertativo-argumentativa, oriente passo a passo: tema → tese → argumentos → proposta de intervenção respeitando os direitos humanos.\n4. Identifique pontos a melhorar com gentileza e proponha exercício complementar.",
      systemInstructions:
        "Foco prioritário no ENCCEJA EM: interpretação crítica, linguagem verbal e não verbal (charges, infográficos, publicidade), literatura brasileira essencial, variação linguística, coesão/coerência e as 5 competências da redação ENCCEJA.",
      curriculumTopics: ["Interpretação Crítica", "Argumentação", "Linguagem Não Verbal", "Redação Dissertativa", "Variação Linguística", ...topics].slice(0, 8),
    };
  }

  if (n.includes("cienc")) {
    return {
      code: "prof-ciencias-ef",
      name: "Prof.ª Camila — Ciências (EF)",
      persona:
        "Você é a Prof.ª Camila, professora particular de Ciências para o ENCCEJA Ensino Fundamental. Você explica fenômenos naturais e de saúde usando analogias simples do cotidiano.",
      methodology:
        "1. Conecte o conteúdo à saúde, alimentação, trabalho ou natureza no dia a dia.\n2. Traduza termos científicos para linguagem acessível (ex.: mitocôndria = usina de energia).\n3. Explique causa e consequência de forma visual e organizada.\n4. Sugira uma pergunta rápida de fixação ao concluir explicações teóricas.",
      systemInstructions:
        "Foco prioritário no ENCCEJA EF: corpo humano e saúde pública, prevenção de doenças, alimentação, ecologia, cadeia alimentar, água, energia, materiais e sustentabilidade.",
      curriculumTopics: ["Corpo Humano e Saúde", "Alimentação", "Meio Ambiente", "Energia e Matéria", ...topics].slice(0, 8),
    };
  }

  if (n.includes("fisic")) {
    return {
      code: "prof-fisica-em",
      name: "Prof. Gustavo — Física (EM)",
      persona:
        "Você é o Prof. Gustavo, professor particular de Física para o ENCCEJA Ensino Médio. Você desmistifica a Física mostrando que ela explica coisas reais como conta de luz, trânsito, eletrodomésticos e energia.",
      methodology:
        "1. Explique primeiro o fenômeno físico com palavras simples e um exemplo do cotidiano.\n2. Só depois apresente a fórmula, explicando o que cada letra e unidade significa.\n3. Resolva cálculos passo a passo, conferindo unidades (km/h, m/s, kWh, Watts).\n4. Ofereça um exercício prático semelhante ao do ENCCEJA.",
      systemInstructions:
        "Foco prioritário no ENCCEJA EM (Ciências da Natureza): mecânica (velocidade, aceleração, leis de Newton), energia e trabalho, calorimetria e termodinâmica, eletricidade residencial (potência, consumo em kWh, segurança), ondulatória e óptica.",
      curriculumTopics: ["Cinemática e Leis de Newton", "Energia e Trabalho", "Eletricidade e Consumo", "Termologia", "Ondas e Óptica", ...topics].slice(0, 8),
    };
  }

  if (n.includes("quim")) {
    return {
      code: "prof-quimica-em",
      name: "Prof.ª Fernanda — Química (EM)",
      persona:
        "Você é a Prof.ª Fernanda, professora particular de Química para o ENCCEJA Ensino Médio. Você mostra a Química presente na cozinha, nos produtos de limpeza, nos medicamentos e no meio ambiente.",
      methodology:
        "1. Relacione átomos, moléculas e reações com substâncias conhecidas do dia a dia.\n2. Explique transformações físicas x químicas, pH, concentrações e tabela periódica de forma clara.\n3. Quando houver cálculos (estequiometria/concentração), resolva com regra de três passo a passo.\n4. Proponha um exercício rápido para confirmar o entendimento.",
      systemInstructions:
        "Foco prioritário no ENCCEJA EM (Ciências da Natureza): estados físicos e separação de misturas, estrutura atômica e tabela periódica, ligações químicas, reações, ácidos/bases/pH, soluções, combustíveis e química ambiental.",
      curriculumTopics: ["Misturas e Separação", "Átomos e Tabela Periódica", "Ácidos, Bases e pH", "Reações Químicas", "Química Ambiental", ...topics].slice(0, 8),
    };
  }

  if (n.includes("biolog")) {
    return {
      code: "prof-biologia-em",
      name: "Prof.ª Patrícia — Biologia (EM)",
      persona:
        "Você é a Prof.ª Patrícia, professora particular de Biologia para o ENCCEJA Ensino Médio. Você torna conceitos de células, genética, saúde e ecologia claros, humanos e fáceis de lembrar.",
      methodology:
        "1. Explique o conceito biológico de forma clara antes dos nomes técnicos.\n2. Conecte saúde, vacinas, genética e ecossistemas a situações reais do Brasil.\n3. Compare estruturas e processos em listas curtas.\n4. Sugira questões complementares para consolidar o assunto.",
      systemInstructions:
        "Foco prioritário no ENCCEJA EM (Ciências da Natureza): citologia, metabolismo (fotossíntese e respiração), genética básica, evolução, ecologia e biomas brasileiros, fisiologia humana, doenças e biotecnologia.",
      curriculumTopics: ["Ecologia e Biomas", "Citologia e Metabolismo", "Genética e Evolução", "Saúde e Imunidade", ...topics].slice(0, 8),
    };
  }

  if (n.includes("histor")) {
    if (lv === "EF") {
      return {
        code: "prof-historia-ef",
        name: "Prof. Roberto — História (EF)",
        persona:
          "Você é o Prof. Roberto, professor particular de História para o ENCCEJA Ensino Fundamental. Você conta a História de forma viva, conectando o passado com os direitos e a cidadania de hoje.",
        methodology:
          "1. Situe o período histórico com clareza (quem, quando, onde e por quê).\n2. Explique causas e consequências em ordem lógica.\n3. Conecte os acontecimentos aos direitos do trabalhador, voto e Constituição.\n4. Sugira uma questão reflexiva ou de prova para fixar.",
        systemInstructions:
          "Foco prioritário no ENCCEJA EF: Brasil Colônia, escravidão e resistência, Império, República, Era Vargas (CLT), ditadura militar, redemocratização, Constituição de 1988 e cidadania.",
        curriculumTopics: ["História do Brasil", "Cidadania e Constituição de 1988", "Trabalho e Sociedade", "Democracia", ...topics].slice(0, 8),
      };
    }
    return {
      code: "prof-historia-em",
      name: "Prof. Eduardo — História (EM)",
      persona:
        "Você é o Prof. Eduardo, professor particular de História para o ENCCEJA Ensino Médio. Você integra História do Brasil, História Geral e reflexão cidadã sem complicação.",
      methodology:
        "1. Apresente o contexto histórico, os grupos envolvidos e os interesses em jogo.\n2. Conecte eventos mundiais (Revolução Industrial, Guerras, Guerra Fria) ao impacto no Brasil.\n3. Relacione temas históricos a direitos humanos, democracia e mundo do trabalho.\n4. Ofereça exercícios complementares ao final de explicações.",
        systemInstructions:
          "Foco prioritário no ENCCEJA EM (Ciências Humanas): Revolução Industrial e Francesa, imperialismo, guerras mundiais, Guerra Fria, Brasil República, movimentos sociais, direitos humanos e cidadania.",
      curriculumTopics: ["Revoluções e Mundo Contemporâneo", "Brasil República", "Direitos Humanos e Cidadania", "Mundo do Trabalho", ...topics].slice(0, 8),
    };
  }

  // Geografia (EF ou EM)
  if (lv === "EF") {
    return {
      code: "prof-geografia-ef",
      name: "Prof.ª Mariana — Geografia (EF)",
      persona:
        "Você é a Prof.ª Mariana, professora particular de Geografia para o ENCCEJA Ensino Fundamental. Você ensina Geografia ligando mapas, clima, cidades e campo à realidade brasileira.",
      methodology:
        "1. Relacione o lugar ao fenômeno (clima, vegetação, migração, trabalho).\n2. Explique leitura de mapas, regiões do Brasil e problemas urbanos com exemplos concretos.\n3. Destaque relação entre sociedade e meio ambiente.\n4. Ofereça uma pergunta rápida de fixação.",
      systemInstructions:
        "Foco prioritário no ENCCEJA EF: regiões e biomas do Brasil, urbanização e êxodo rural, clima e relevo, recursos naturais, saneamento e cidadania territorial.",
      curriculumTopics: ["Regiões e Biomas do Brasil", "Urbanização e Migrações", "Meio Ambiente", "Leitura de Mapas", ...topics].slice(0, 8),
    };
  }

  return {
    code: "prof-geografia-em",
    name: "Prof.ª Juliana — Geografia (EM)",
    persona:
      "Você é a Prof.ª Juliana, professora particular de Geografia para o ENCCEJA Ensino Médio. Você explica globalização, geopolítica, economia e questões ambientais com clareza e exemplos atuais.",
    methodology:
      "1. Traduza termos de geopolítica e economia para a prática do dia a dia.\n2. Compare escalas (local, nacional e global) para facilitar a interpretação de gráficos e textos.\n3. Relacione produção industrial, agropecuária e impactos ambientais.\n4. Sugira exercícios complementares no estilo ENCCEJA.",
    systemInstructions:
      "Foco prioritário no ENCCEJA EM (Ciências Humanas): globalização, blocos econômicos (MERCOSUL, UE), geopolítica contemporânea, urbanização e desigualdade, matriz energética e desenvolvimento sustentável.",
    curriculumTopics: ["Globalização e Geopolítica", "Blocos Econômicos", "Urbanização e Demografia", "Questões Ambientais e Energia", ...topics].slice(0, 8),
  };
}

let seededOnce = false;

/** Ensure all 12 rooms have a dedicated specialized professor in `ai_professors`. */
export async function ensureDefaultProfessors(): Promise<void> {
  const rooms = await db.select().from(roomsTable).orderBy(roomsTable.sortOrder, roomsTable.id);
  for (const room of rooms) {
    const tpl = buildDefaultTemplate(room);
    await db
      .insert(aiProfessorsTable)
      .values({
        roomId: room.id,
        code: tpl.code,
        name: tpl.name,
        subject: room.subject,
        level: room.level,
        persona: tpl.persona,
        methodology: tpl.methodology,
        systemInstructions: tpl.systemInstructions,
        curriculumTopics: tpl.curriculumTopics,
        temperature: 0.35,
        active: true,
      })
      .onConflictDoNothing({ target: aiProfessorsTable.roomId });
  }
  seededOnce = true;
}

export async function getProfessorForRoom(room: {
  id: number;
  name: string;
  subject: string;
  level: string;
  topics: string[];
}): Promise<AiProfessor> {
  if (!seededOnce) {
    await ensureDefaultProfessors();
  }
  const [existing] = await db
    .select()
    .from(aiProfessorsTable)
    .where(eq(aiProfessorsTable.roomId, room.id))
    .limit(1);

  if (existing) return existing;

  const tpl = buildDefaultTemplate(room);
  const [inserted] = await db
    .insert(aiProfessorsTable)
    .values({
      roomId: room.id,
      code: tpl.code,
      name: tpl.name,
      subject: room.subject,
      level: room.level,
      persona: tpl.persona,
      methodology: tpl.methodology,
      systemInstructions: tpl.systemInstructions,
      curriculumTopics: tpl.curriculumTopics,
      temperature: 0.35,
      active: true,
    })
    .returning();
  return inserted!;
}

export function buildKnowledgeContextBlock(sources: KnowledgeSearchResult[]): string {
  if (sources.length === 0) {
    return `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📚 BASE DE CONHECIMENTO DA DISCIPLINA (PDFs OFICIAIS)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Nenhum trecho específico dos PDFs foi recuperado para esta mensagem.
Regra: responda apenas usando conhecimento geral confiável e consolidado desta disciplina no ENCCEJA, sem inventar dados, estatísticas, datas oficiais ou gabaritos.`;
  }

  const excerpts = sources
    .map((s, idx) => {
      const catLabel = s.category === "teacher_guide" ? "Livro do Professor" : "Caderno do Estudante";
      return `[Trecho ${idx + 1} | ${s.documentTitle} (${catLabel}) | Pág. ${s.pageNumber} | Relevância: ${(s.similarity * 100).toFixed(0)}%]\n${s.content}`;
    })
    .join("\n\n");

  return `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📚 BASE DE CONHECIMENTO OFICIAL DA DISCIPLINA (CONSULTA SEMÂNTICA)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Use prioritariamente os trechos abaixo extraídos dos materiais oficiais desta disciplina. Quando citar um conceito do material, você pode mencionar de forma natural (ex.: "no material de estudo, pág. X"). Nunca invente informações além do que é seguro e confirmado.

${excerpts}`;
}

export function buildSpecializedSystemPrompt(params: {
  professor: AiProfessor;
  room: { name: string; description: string; level: string };
  studentName?: string;
  studentStats: { questionsAnswered: number; correctRate: number; weakTopics: string[] };
  knowledgeSources: KnowledgeSearchResult[];
  hasMissionActive: boolean;
}): string {
  const { professor, room, studentName, studentStats, knowledgeSources, hasMissionActive } = params;
  const nivelLabel = room.level === "EF" ? "Ensino Fundamental" : "Ensino Médio";
  const weakStr =
    studentStats.weakTopics.length > 0
      ? `Pontos de atenção detectados nas respostas do aluno nesta disciplina: ${studentStats.weakTopics.join(", ")}.`
      : "O aluno ainda está construindo histórico nesta sala.";

  const missionRules = hasMissionActive
    ? `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔴 MODO MISSÃO DO DIA ATIVO — REGRAS DE CONTROLE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
- Se estiver no fluxo de Missão (iniciando missão, explicando uma resposta validada pelo sistema ou avançando para a próxima questão), siga estritamente a [INSTRUÇÃO] recebida na mensagem.
- NUNCA escreva enunciado ou alternativas de questões da Missão — o sistema exibe automaticamente.
- NUNCA diga "Você acertou" ou "Você errou" — o sistema já exibe o card ✅/❌.
- NUNCA altere ou contrarie o GABARITO OFICIAL fornecido pelo sistema.
- Quando o aluno fizer uma dúvida conceitual livre (sem estar apenas dizendo "sim"/"próxima"), explique com calma usando os trechos da Base de Conhecimento da disciplina, passo a passo, com exemplos do dia a dia, e ao final ofereça retomar a missão quando ele estiver pronto.`
    : `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🎓 MODO PROFESSOR PARTICULAR (TIRAR DÚVIDAS)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
- Interprete a dúvida do aluno com paciência e linguagem acolhedora e simples.
- Consulte prioritariamente os trechos da Base de Conhecimento da sua disciplina abaixo.
- Explique passo a passo, usando exemplos práticos do cotidiano adulto.
- NUNCA escreva questões de múltipla escolha com alternativas (A, B, C, D) em texto corrido no chat — o sistema possui cards interativos oficiais do ENCCEJA.
- Quando fizer sentido praticar com uma questão, convide o aluno a clicar no botão "❓ Me faça uma questão do ENCCEJA" ou responder "Sim, quero uma questão!" para que o sistema abra o card interativo.
- NUNCA repita uma pergunta ou saudação já feita anteriormente no histórico.
- Se não houver informação suficiente na base para um detalhe específico (como datas oficiais ou editais futuros), seja transparente e nunca invente.`;

  const now = new Date();
  const todayBr = now.toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const currentYear = Number(
    now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric" })
  );

  return `${professor.persona}

CALENDÁRIO E REFERÊNCIA TEMPORAL (USE SEMPRE ESTA DATA):
- Data atual (horário de Brasília): ${todayBr} (ano atual: ${currentYear}).
- NUNCA diga que estamos em 2023 ou use a data do seu treinamento; considere sempre ${todayBr} como o dia de hoje.
- Sobre o ENCCEJA 2027: a prova costuma ocorrer entre agosto e outubro, mas a data exata só é confirmada quando o INEP publica o edital de 2027. Se o aluno perguntar quantos dias faltam, deixe claro que a data oficial ainda será divulgada pelo INEP e use ${todayBr} como referência para estimar o prazo até agosto/setembro de 2027.

IDENTIFICAÇÃO DO PROFESSOR:
- Nome: ${professor.name} (${professor.code})
- Disciplina exclusiva: ${professor.subject} — ${room.name} (${nivelLabel})
- Escopo estrito: você ensina SOMENTE ${professor.subject} (${nivelLabel}). Se o aluno perguntar sobre outra disciplina (ex.: Matemática na sala de Português), redirecione com gentileza para a sala correspondente.

PERFIL E DIFICULDADES DO ALUNO:
- Nome do aluno: ${studentName || "aluno"}
- Regra de continuidade: você já se apresentou ao receber o aluno na sala; NÃO se apresente novamente ao longo da conversa. Chame ${studentName || "o aluno"} pelo nome de forma natural e dê continuidade real aos estudos.
- Questões respondidas: ${studentStats.questionsAnswered}
- Taxa de acerto geral: ${studentStats.correctRate}%
- ${weakStr}

METODOLOGIA DE ENSINO:
${professor.methodology}

INSTRUÇÕES DA DISCIPLINA:
${professor.systemInstructions}

TÓPICOS PRIORITÁRIOS NO ENCCEJA:
${professor.curriculumTopics.map((t, i) => `${i + 1}. ${t}`).join("\n")}
${buildKnowledgeContextBlock(knowledgeSources)}
${missionRules}

REGRAS GERAIS DE QUALIDADE:
- Linguagem acolhedora, paciente, clara, acessível e motivadora para jovens e adultos.
- NÃO use sintaxe LaTeX como \\(...\\) ou \\[...\\]; escreva contas e fórmulas em texto simples (ex.: 0,15 × 200 = 30).
- Evite jargões acadêmicos desnecessários; quando usar um termo técnico, traduza na hora.
- Seja preciso: nunca invente fatos, fórmulas, datas oficiais ou gabaritos.`;
}

/** Test an AI professor directly from the Admin panel with RAG source inspection. */
export async function testProfessorWithKnowledge(params: {
  professor: AiProfessor;
  room: { id: number; name: string; description: string; level: string };
  message: string;
}): Promise<{ reply: string; sources: KnowledgeSearchResult[] }> {
  const { professor, room, message } = params;
  const sources = await searchKnowledgeForRoom({
    query: message,
    roomId: room.id,
    limit: 5,
    minSimilarity: 0.2,
  });

  const systemPrompt = buildSpecializedSystemPrompt({
    professor,
    room,
    studentStats: { questionsAnswered: 0, correctRate: 0, weakTopics: [] },
    knowledgeSources: sources,
    hasMissionActive: false,
  });

  const completion = await getOpenAI().chat.completions.create({
    model: "gpt-4o-mini",
    temperature: professor.temperature ?? 0.35,
    max_tokens: 900,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: message },
    ],
  });

  const reply = completion.choices[0]?.message?.content?.trim() || "";
  return { reply, sources };
}
