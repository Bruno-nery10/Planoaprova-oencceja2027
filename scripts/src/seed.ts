import { db } from "@workspace/db";
import {
  roomsTable,
  questionsTable,
  studyContentTable,
  essayThemesTable,
  achievementsTable,
  dailyChallengesTable,
} from "@workspace/db";

async function seed() {
  console.log("Seeding database...");

  // ── ROOMS ─────────────────────────────────────────────────────────────────
  const existingRooms = await db.select().from(roomsTable);
  if (existingRooms.length === 0) {
    const efRooms = [
      { name: "Língua Portuguesa", subject: "Português", level: "EF", description: "Interpretação de texto, gramática, ortografia e redação.", color: "#3B82F6", icon: "📚", topics: ["Interpretação de Texto", "Gramática", "Ortografia", "Pontuação", "Coesão e Coerência"], sortOrder: 1 },
      { name: "Matemática", subject: "Matemática", level: "EF", description: "Aritmética, álgebra, geometria e raciocínio lógico.", color: "#10B981", icon: "🔢", topics: ["Números e Operações", "Frações e Decimais", "Geometria", "Medidas", "Estatística"], sortOrder: 2 },
      { name: "Ciências", subject: "Ciências", level: "EF", description: "Ciências naturais, corpo humano e meio ambiente.", color: "#8B5CF6", icon: "🔬", topics: ["Corpo Humano", "Seres Vivos", "Ecologia", "Química Básica", "Física Básica"], sortOrder: 3 },
      { name: "História", subject: "História", level: "EF", description: "História do Brasil e do mundo.", color: "#F59E0B", icon: "🏛️", topics: ["Brasil Colonial", "Independência", "República", "Guerras Mundiais", "Atualidades"], sortOrder: 4 },
      { name: "Geografia", subject: "Geografia", level: "EF", description: "Geografia física, humana e do Brasil.", color: "#EF4444", icon: "🌍", topics: ["Relevo e Clima", "Regiões do Brasil", "Cartografia", "População", "Globalização"], sortOrder: 5 },
    ];

    const emRooms = [
      { name: "Língua Portuguesa", subject: "Português", level: "EM", description: "Literatura, gramática avançada e produção textual.", color: "#3B82F6", icon: "📖", topics: ["Literatura Brasileira", "Gramática Normativa", "Análise Sintática", "Figuras de Linguagem", "Redação"], sortOrder: 1 },
      { name: "Matemática", subject: "Matemática", level: "EM", description: "Álgebra, geometria analítica, trigonometria e probabilidade.", color: "#10B981", icon: "📐", topics: ["Funções", "Geometria Analítica", "Trigonometria", "Probabilidade", "Progressões"], sortOrder: 2 },
      { name: "Física", subject: "Física", level: "EM", description: "Mecânica, termodinâmica, eletricidade e óptica.", color: "#06B6D4", icon: "⚡", topics: ["Cinemática", "Dinâmica", "Termodinâmica", "Eletricidade", "Óptica"], sortOrder: 3 },
      { name: "Química", subject: "Química", level: "EM", description: "Química geral, orgânica e inorgânica.", color: "#EC4899", icon: "⚗️", topics: ["Tabela Periódica", "Ligações Químicas", "Estequiometria", "Química Orgânica", "Reações Químicas"], sortOrder: 4 },
      { name: "Biologia", subject: "Biologia", level: "EM", description: "Citologia, genética, ecologia e evolução.", color: "#8B5CF6", icon: "🧬", topics: ["Citologia", "Genética", "Ecologia", "Evolução", "Botânica e Zoologia"], sortOrder: 5 },
      { name: "História", subject: "História", level: "EM", description: "História do Brasil e mundial do século XIX ao XXI.", color: "#F59E0B", icon: "🗺️", topics: ["Imperialismo", "Revoluções", "Era Vargas", "Guerra Fria", "Brasil Contemporâneo"], sortOrder: 6 },
      { name: "Geografia", subject: "Geografia", level: "EM", description: "Geopolítica, economia mundial e questões ambientais.", color: "#EF4444", icon: "🌐", topics: ["Geopolítica", "Economia Mundial", "Meio Ambiente", "Urbanização", "Blocos Econômicos"], sortOrder: 7 },
    ];

    await db.insert(roomsTable).values([...efRooms, ...emRooms]);
    console.log("Rooms seeded.");
  } else {
    console.log("Rooms already exist, skipping.");
  }

  // ── QUESTIONS ─────────────────────────────────────────────────────────────
  const existingQuestions = await db.select().from(questionsTable);
  if (existingQuestions.length === 0) {
    const allRooms = await db.select().from(roomsTable);
    const efPort = allRooms.find(r => r.subject === "Português" && r.level === "EF");
    const efMath = allRooms.find(r => r.subject === "Matemática" && r.level === "EF");
    const efSci = allRooms.find(r => r.subject === "Ciências" && r.level === "EF");
    const emPort = allRooms.find(r => r.subject === "Português" && r.level === "EM");
    const emMath = allRooms.find(r => r.subject === "Matemática" && r.level === "EM");

    const questions = [];

    if (efPort) {
      questions.push(
        {
          roomId: efPort.id, topic: "Interpretação de Texto", correctKey: "B",
          statement: 'Leia o trecho: "A chuva caía suavemente sobre os telhados, trazendo consigo o cheiro de terra molhada." O texto acima se refere principalmente a qual sensação?',
          alternatives: [{ key: "A", text: "Visão" }, { key: "B", text: "Olfato" }, { key: "C", text: "Audição" }, { key: "D", text: "Tato" }],
          explanation: "O texto menciona o 'cheiro de terra molhada', que é uma sensação olfativa (relacionada ao olfato).",
        },
        {
          roomId: efPort.id, topic: "Ortografia", correctKey: "A",
          statement: "Qual das alternativas apresenta a grafia correta?",
          alternatives: [{ key: "A", text: "Exceção" }, { key: "B", text: "Excessão" }, { key: "C", text: "Exçeção" }, { key: "D", text: "Excesão" }],
          explanation: "A grafia correta é 'exceção', derivada do latim 'exceptio'. As demais opções apresentam erros de ortografia.",
        },
        {
          roomId: efPort.id, topic: "Gramática", correctKey: "C",
          statement: "Em qual das frases o sujeito está corretamente identificado?",
          alternatives: [{ key: "A", text: "'Choveu muito ontem.' — sujeito: chuva" }, { key: "B", text: "'Nós fomos ao mercado.' — sujeito: mercado" }, { key: "C", text: "'Os alunos estudaram bastante.' — sujeito: os alunos" }, { key: "D", text: "'Ela comprou um livro.' — sujeito: livro" }],
          explanation: "Em 'Os alunos estudaram bastante', o sujeito é 'os alunos' (quem praticou a ação de estudar).",
        }
      );
    }

    if (efMath) {
      questions.push(
        {
          roomId: efMath.id, topic: "Números e Operações", correctKey: "B",
          statement: "Qual é o resultado de 15 × 8 − 40 ÷ 5?",
          alternatives: [{ key: "A", text: "108" }, { key: "B", text: "112" }, { key: "C", text: "116" }, { key: "D", text: "120" }],
          explanation: "Pela ordem das operações: 15 × 8 = 120 e 40 ÷ 5 = 8. Então 120 − 8 = 112.",
        },
        {
          roomId: efMath.id, topic: "Frações e Decimais", correctKey: "A",
          statement: "Quanto é 3/4 de 200?",
          alternatives: [{ key: "A", text: "150" }, { key: "B", text: "100" }, { key: "C", text: "175" }, { key: "D", text: "125" }],
          explanation: "3/4 de 200 = (3 × 200) ÷ 4 = 600 ÷ 4 = 150.",
        },
        {
          roomId: efMath.id, topic: "Geometria", correctKey: "D",
          statement: "Qual é a área de um retângulo com 8 cm de comprimento e 5 cm de largura?",
          alternatives: [{ key: "A", text: "13 cm²" }, { key: "B", text: "26 cm²" }, { key: "C", text: "80 cm²" }, { key: "D", text: "40 cm²" }],
          explanation: "A área de um retângulo é comprimento × largura = 8 × 5 = 40 cm².",
        }
      );
    }

    if (efSci) {
      questions.push(
        {
          roomId: efSci.id, topic: "Corpo Humano", correctKey: "C",
          statement: "Qual órgão é responsável pela purificação do sangue e produção de bile?",
          alternatives: [{ key: "A", text: "Rim" }, { key: "B", text: "Pulmão" }, { key: "C", text: "Fígado" }, { key: "D", text: "Pâncreas" }],
          explanation: "O fígado é responsável por filtrar o sangue, produzir bile (importante para a digestão de gorduras) e realizar diversas funções metabólicas.",
        },
        {
          roomId: efSci.id, topic: "Ecologia", correctKey: "B",
          statement: "O que é fotossíntese?",
          alternatives: [{ key: "A", text: "Processo de respiração dos animais" }, { key: "B", text: "Processo pelo qual plantas produzem alimento usando luz solar" }, { key: "C", text: "Decomposição de matéria orgânica" }, { key: "D", text: "Circulação de nutrientes no solo" }],
          explanation: "Fotossíntese é o processo pelo qual as plantas produzem glicose (alimento) a partir de luz solar, água e gás carbônico.",
        }
      );
    }

    if (emPort) {
      questions.push(
        {
          roomId: emPort.id, topic: "Literatura Brasileira", correctKey: "A",
          statement: "Machado de Assis é considerado o maior nome do Realismo brasileiro. Qual das obras abaixo foi escrita por ele?",
          alternatives: [{ key: "A", text: "Dom Casmurro" }, { key: "B", text: "Iracema" }, { key: "C", text: "O Guarani" }, { key: "D", text: "Memórias de um Sargento de Milícias" }],
          explanation: "Dom Casmurro (1899) é obra do Realismo de Machado de Assis. Iracema e O Guarani são de José de Alencar (Romantismo). Memórias de um Sargento de Milícias é de Manuel Antônio de Almeida.",
        },
        {
          roomId: emPort.id, topic: "Gramática Normativa", correctKey: "C",
          statement: "Qual das alternativas apresenta uso correto da crase?",
          alternatives: [{ key: "A", text: "Vou à pé até a escola." }, { key: "B", text: "Refiro-me à ele especificamente." }, { key: "C", text: "Ele foi à cidade de São Paulo." }, { key: "D", text: "Entreguei à João o recado." }],
          explanation: "A crase ocorre antes de substantivos femininos que aceitam o artigo 'a'. 'Cidade' é feminino e aceita artigo, portanto 'à cidade' está correto. Não se usa crase antes de pronomes pessoais, pronomes possessivos masculinos nem antes de palavras masculinas.",
        }
      );
    }

    if (emMath) {
      questions.push(
        {
          roomId: emMath.id, topic: "Funções", correctKey: "B",
          statement: "Dada a função f(x) = 2x² − 3x + 1, qual é o valor de f(2)?",
          alternatives: [{ key: "A", text: "1" }, { key: "B", text: "3" }, { key: "C", text: "5" }, { key: "D", text: "7" }],
          explanation: "f(2) = 2(2)² − 3(2) + 1 = 2(4) − 6 + 1 = 8 − 6 + 1 = 3.",
        },
        {
          roomId: emMath.id, topic: "Probabilidade", correctKey: "A",
          statement: "Em um baralho de 52 cartas, qual é a probabilidade de retirar um ás?",
          alternatives: [{ key: "A", text: "1/13" }, { key: "B", text: "1/4" }, { key: "C", text: "1/52" }, { key: "D", text: "4/13" }],
          explanation: "Há 4 ases em 52 cartas. Probabilidade = 4/52 = 1/13.",
        }
      );
    }

    if (questions.length > 0) {
      await db.insert(questionsTable).values(questions);
      console.log(`Questions seeded: ${questions.length}`);
    }
  } else {
    console.log("Questions already exist, skipping.");
  }

  // ── STUDY CONTENT ─────────────────────────────────────────────────────────
  const existingContent = await db.select().from(studyContentTable);
  if (existingContent.length === 0) {
    const allRooms = await db.select().from(roomsTable);
    const efPort = allRooms.find(r => r.subject === "Português" && r.level === "EF");
    const efMath = allRooms.find(r => r.subject === "Matemática" && r.level === "EF");

    const content = [];

    if (efPort) {
      content.push(
        {
          roomId: efPort.id, topic: "Interpretação de Texto", title: "Como Interpretar um Texto",
          body: `A interpretação de texto é uma das habilidades mais importantes na prova do ENCCEJA. Para interpretar bem um texto, siga estas etapas:\n\n1. Leia o texto uma vez do início ao fim sem parar.\n2. Identifique o tema central: do que trata o texto?\n3. Observe o contexto: quando e onde o texto foi escrito?\n4. Procure as ideias principais de cada parágrafo.\n5. Leia as questões e volte ao texto para encontrar as respostas.\n\nDica: A resposta sempre está no texto. Não use seu conhecimento pessoal — use somente o que o texto diz.`,
        },
        {
          roomId: efPort.id, topic: "Ortografia", title: "Regras de Ortografia Essenciais",
          body: `A ortografia correta é fundamental. Veja as principais regras:\n\nUSO DO S, Z, SS:\n- Usa-se "ss" entre vogais para o som /s/: passagem, pássaro.\n- Usa-se "s" em palavras como: casa, mesa, rosa.\n- Usa-se "z" em: beleza, riqueza, pobreza (substantivos abstratos).\n\nUSO DO G, J:\n- Usa-se "g" em: viagem, garagem, personagem.\n- Usa-se "j" em: jipe, jeito, janela.\n\nUSO DO X:\n- Usa-se "x" após "en": enxada, enxoval.\n- Usa-se "x" após ditongos: caixote, peixe, baixo.`,
        }
      );
    }

    if (efMath) {
      content.push(
        {
          roomId: efMath.id, topic: "Números e Operações", title: "Operações Fundamentais",
          body: `As quatro operações básicas são a base de toda a matemática. Veja como dominá-las:\n\nADIÇÃO (+): Soma de parcelas. Ex: 45 + 38 = 83\nSUBTRAÇÃO (-): Diferença entre dois números. Ex: 83 − 38 = 45\nMULTIPLICAÇÃO (×): Adição repetida. Ex: 6 × 7 = 42\nDIVISÃO (÷): Distribuição igualitária. Ex: 42 ÷ 6 = 7\n\nORDEM DAS OPERAÇÕES:\n1. Parênteses ( )\n2. Potenciação e radiciação\n3. Multiplicação e divisão (da esquerda para a direita)\n4. Adição e subtração (da esquerda para a direita)\n\nExemplo: 2 + 3 × 4 = 2 + 12 = 14 (e não 20!)`,
        },
        {
          roomId: efMath.id, topic: "Frações e Decimais", title: "Entendendo Frações",
          body: `Uma fração representa uma parte de um todo.\n\nPARTES DE UMA FRAÇÃO:\n- Numerador: número de cima (partes que temos)\n- Denominador: número de baixo (total de partes iguais)\n\nEXEMPLO: 3/4 significa 3 partes de um total de 4 partes.\n\nOPERAÇÕES COM FRAÇÕES:\nSoma/Subtração: igualar os denominadores primeiro.\n1/2 + 1/3 = 3/6 + 2/6 = 5/6\n\nMultiplicação: numerador × numerador, denominador × denominador.\n2/3 × 3/4 = 6/12 = 1/2\n\nDivisão: multiplique pelo inverso da segunda fração.\n2/3 ÷ 1/4 = 2/3 × 4/1 = 8/3`,
        }
      );
    }

    if (content.length > 0) {
      await db.insert(studyContentTable).values(content);
      console.log(`Study content seeded: ${content.length}`);
    }
  } else {
    console.log("Study content already exists, skipping.");
  }

  // ── ESSAY THEMES ──────────────────────────────────────────────────────────
  const existingThemes = await db.select().from(essayThemesTable);
  if (existingThemes.length === 0) {
    await db.insert(essayThemesTable).values([
      { title: "A importância da leitura na vida cotidiana", description: "Discuta como o hábito de leitura influencia o desenvolvimento pessoal e profissional.", level: "EF" },
      { title: "Meio ambiente: responsabilidade de todos", description: "Aborde a crise climática e o papel do cidadão na preservação ambiental.", level: "both" },
      { title: "Violência nas escolas: causas e soluções", description: "Analise os fatores que contribuem para a violência escolar e proponha alternativas.", level: "EM" },
      { title: "A tecnologia e as relações humanas", description: "Reflita sobre o impacto da tecnologia nas relações interpessoais na era digital.", level: "both" },
      { title: "Desafios do mercado de trabalho para jovens", description: "Discorra sobre as dificuldades enfrentadas pelos jovens ao ingressar no mercado de trabalho.", level: "EM" },
      { title: "A importância da família na formação do cidadão", description: "Explore o papel da família no desenvolvimento moral e social do indivíduo.", level: "EF" },
    ]);
    console.log("Essay themes seeded.");
  } else {
    console.log("Essay themes already exist, skipping.");
  }

  // ── ACHIEVEMENTS ──────────────────────────────────────────────────────────
  const existingAch = await db.select().from(achievementsTable);
  if (existingAch.length === 0) {
    await db.insert(achievementsTable).values([
      { title: "Primeiro Passo", description: "Responda sua primeira questão.", icon: "🌟", condition: "first_question", sortOrder: 1 },
      { title: "Estudioso", description: "Responda 100 questões.", icon: "📚", condition: "100_questions", sortOrder: 2 },
      { title: "Dedicado", description: "Responda 500 questões.", icon: "🏆", condition: "500_questions", sortOrder: 3 },
      { title: "Simuladeiro", description: "Complete seu primeiro simulado.", icon: "🎯", condition: "first_simulation", sortOrder: 4 },
      { title: "Escritor", description: "Escreva sua primeira redação.", icon: "✍️", condition: "first_essay", sortOrder: 5 },
      { title: "Maratonista", description: "Estude 7 dias seguidos.", icon: "🔥", condition: "7_day_streak", sortOrder: 6 },
      { title: "Aprovado Virtual", description: "Acumule 500 pontos.", icon: "🎓", condition: "500_points", sortOrder: 7 },
      { title: "Explorador", description: "Acesse 5 salas de estudo diferentes.", icon: "🗺️", condition: "5_rooms", sortOrder: 8 },
    ]);
    console.log("Achievements seeded.");
  } else {
    console.log("Achievements already exist, skipping.");
  }

  // ── DAILY CHALLENGE ───────────────────────────────────────────────────────
  const allQuestions = await db.select().from(questionsTable);
  if (allQuestions.length > 0) {
    const today = new Date().toISOString().split("T")[0];
    const existingDaily = await db.select().from(dailyChallengesTable);
    const todayChallenge = existingDaily.find(d => d.date === today);

    if (!todayChallenge) {
      const randomQ = allQuestions[Math.floor(Math.random() * allQuestions.length)];
      await db.insert(dailyChallengesTable).values({
        date: today,
        newsHeadline: "Brasil investe em programas de educação para adultos",
        newsBody: "O governo federal anunciou novos investimentos no programa ENCCEJA, ampliando o acesso à certificação de ensino fundamental e médio para milhões de brasileiros que não concluíram os estudos. A iniciativa visa reduzir o analfabetismo funcional e ampliar as oportunidades no mercado de trabalho.",
        questionId: randomQ.id,
        miniChallenge: "Escreva em 3 linhas por que você está estudando para o ENCCEJA e o que mudará na sua vida com o diploma.",
        motivationalPhrase: "Cada dia de estudo é um passo mais perto da sua certificação. Você está fazendo a coisa certa!",
        pointsReward: 15,
      });
      console.log("Daily challenge seeded for today.");
    } else {
      console.log("Daily challenge already exists for today.");
    }
  }

  console.log("Seed complete!");
  process.exit(0);
}

seed().catch(err => {
  console.error("Seed failed:", err);
  process.exit(1);
});
