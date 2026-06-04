import { db } from "@workspace/db";
import { roomsTable, questionsTable } from "@workspace/db";
import { eq, count } from "drizzle-orm";

const TARGET_PER_ROOM = 10;

type Alt = { key: string; text: string };
type Q = { topic: string; statement: string; alternatives: Alt[]; correctKey: string; explanation: string };

// ─── EF — Língua Portuguesa ───────────────────────────────────────────────────
const efPortugues: Q[] = [
  {
    topic: "Interpretação de Texto",
    statement: 'Leia: "O desemprego afeta não só a renda da família, mas também a saúde mental dos trabalhadores." Qual é a ideia central do texto?',
    alternatives: [
      { key: "A", text: "O desemprego é um problema exclusivamente financeiro" },
      { key: "B", text: "A saúde mental não é afetada pelo desemprego" },
      { key: "C", text: "O desemprego causa impactos financeiros e psicológicos" },
      { key: "D", text: "O desemprego afeta apenas os jovens" },
      { key: "E", text: "A renda familiar não é importante para a saúde" },
    ],
    correctKey: "C",
    explanation: "O texto usa a expressão 'não só... mas também' para indicar dois impactos: financeiro (renda) e psicológico (saúde mental), portanto a ideia central envolve ambos.",
  },
  {
    topic: "Gramática",
    statement: 'Em qual frase o uso da vírgula está CORRETO?',
    alternatives: [
      { key: "A", text: "João, foi ao mercado comprar pão." },
      { key: "B", text: "Ela chegou, e sorriu para todos." },
      { key: "C", text: "Antes de sair, desligue as luzes." },
      { key: "D", text: "O menino, correu muito no parque." },
      { key: "E", text: "Comprei leite, e pão na padaria." },
    ],
    correctKey: "C",
    explanation: "A vírgula após adjunto adverbial deslocado ('Antes de sair') é obrigatória quando ele aparece no início da frase. Nas demais opções, as vírgulas separam indevidamente sujeito do predicado ou criam pausas erradas.",
  },
  {
    topic: "Ortografia",
    statement: "Assinale a alternativa em que todas as palavras estão grafadas corretamente.",
    alternatives: [
      { key: "A", text: "beneficiente, espontâneo, farmácia" },
      { key: "B", text: "beneficente, espontâneo, farmácia" },
      { key: "C", text: "beneficente, espontâneo, farmacia" },
      { key: "D", text: "beneficiente, espontâneo, farmácia" },
      { key: "E", text: "beneficente, espontaneo, farmácia" },
    ],
    correctKey: "B",
    explanation: "A forma correta é 'beneficente' (não 'beneficiente'), 'espontâneo' (com acento) e 'farmácia' (com acento). Somente a alternativa B apresenta as três palavras corretas.",
  },
  {
    topic: "Interpretação de Texto",
    statement: 'Leia: "A leitura é o passaporte para o mundo." Essa frase é uma:\n A) Notícia  B) Metáfora  C) Definição científica  D) Ordem  E) Pergunta',
    alternatives: [
      { key: "A", text: "Notícia" },
      { key: "B", text: "Metáfora" },
      { key: "C", text: "Definição científica" },
      { key: "D", text: "Ordem" },
      { key: "E", text: "Pergunta" },
    ],
    correctKey: "B",
    explanation: "A frase compara leitura a um 'passaporte', estabelecendo uma comparação implícita sem usar 'como' — isso é uma metáfora, figura de linguagem que atribui qualidades de um ser a outro.",
  },
  {
    topic: "Pontuação",
    statement: 'Qual sinal de pontuação completa corretamente a frase: "Cuidado__ o chão está molhado."?',
    alternatives: [
      { key: "A", text: "Vírgula (,)" },
      { key: "B", text: "Ponto final (.)" },
      { key: "C", text: "Ponto de interrogação (?)" },
      { key: "D", text: "Ponto de exclamação (!)" },
      { key: "E", text: "Ponto e vírgula (;)" },
    ],
    correctKey: "D",
    explanation: "A palavra 'Cuidado' é uma exclamação/alerta, indicando emoção ou urgência. O ponto de exclamação (!) é o sinal adequado para frases exclamativas ou imperativas com ênfase.",
  },
  {
    topic: "Coesão e Coerência",
    statement: "Qual conjunção preenche corretamente a lacuna: 'Estudei muito, ___ não passei na prova.'?",
    alternatives: [
      { key: "A", text: "e" },
      { key: "B", text: "porque" },
      { key: "C", text: "portanto" },
      { key: "D", text: "mas" },
      { key: "E", text: "então" },
    ],
    correctKey: "D",
    explanation: "'Mas' é uma conjunção adversativa que indica oposição ou contraste entre duas ideias. A frase expressa um resultado inesperado (estudou muito, porém não passou), o que exige uma conjunção de contraste.",
  },
  {
    topic: "Gramática",
    statement: "Identifique o pronome pessoal do caso reto na frase: 'Ela foi ao mercado e comprou frutas para nós.'",
    alternatives: [
      { key: "A", text: "Nós" },
      { key: "B", text: "Ela" },
      { key: "C", text: "Para" },
      { key: "D", text: "Ao" },
      { key: "E", text: "E" },
    ],
    correctKey: "B",
    explanation: "'Ela' é pronome pessoal do caso reto (exerce função de sujeito). 'Nós' nessa frase está após preposição 'para', sendo pronome do caso oblíquo.",
  },
];

// ─── EF — Matemática ──────────────────────────────────────────────────────────
const efMatematica: Q[] = [
  {
    topic: "Porcentagem",
    statement: "Uma camisa custa R$ 80,00 e está com 25% de desconto. Qual é o preço final?",
    alternatives: [
      { key: "A", text: "R$ 55,00" },
      { key: "B", text: "R$ 60,00" },
      { key: "C", text: "R$ 65,00" },
      { key: "D", text: "R$ 70,00" },
      { key: "E", text: "R$ 75,00" },
    ],
    correctKey: "B",
    explanation: "25% de R$ 80,00 = 0,25 × 80 = R$ 20,00 de desconto. Preço final = 80 − 20 = R$ 60,00.",
  },
  {
    topic: "Regra de Três",
    statement: "Se 4 operários constroem uma parede em 6 dias, quantos dias levam 8 operários para construir a mesma parede?",
    alternatives: [
      { key: "A", text: "12 dias" },
      { key: "B", text: "8 dias" },
      { key: "C", text: "4 dias" },
      { key: "D", text: "3 dias" },
      { key: "E", text: "2 dias" },
    ],
    correctKey: "D",
    explanation: "Grandezas inversamente proporcionais: mais operários → menos dias. 4 × 6 = 8 × x → x = 24 ÷ 8 = 3 dias.",
  },
  {
    topic: "Estatística",
    statement: "As notas de um aluno foram: 7, 8, 9, 6, 10. Qual é a média aritmética?",
    alternatives: [
      { key: "A", text: "7,5" },
      { key: "B", text: "8,0" },
      { key: "C", text: "8,5" },
      { key: "D", text: "9,0" },
      { key: "E", text: "7,0" },
    ],
    correctKey: "B",
    explanation: "Média = (7 + 8 + 9 + 6 + 10) ÷ 5 = 40 ÷ 5 = 8,0.",
  },
  {
    topic: "Números e Operações",
    statement: "Qual é o mínimo múltiplo comum (MMC) de 4 e 6?",
    alternatives: [
      { key: "A", text: "8" },
      { key: "B", text: "10" },
      { key: "C", text: "12" },
      { key: "D", text: "16" },
      { key: "E", text: "24" },
    ],
    correctKey: "C",
    explanation: "MMC(4, 6): fatorando — 4 = 2² e 6 = 2 × 3. MMC = 2² × 3 = 12. Verificação: 12 ÷ 4 = 3 ✓ e 12 ÷ 6 = 2 ✓.",
  },
  {
    topic: "Medidas",
    statement: "Quantos metros há em 2,5 km?",
    alternatives: [
      { key: "A", text: "25 metros" },
      { key: "B", text: "250 metros" },
      { key: "C", text: "2.500 metros" },
      { key: "D", text: "25.000 metros" },
      { key: "E", text: "250.000 metros" },
    ],
    correctKey: "C",
    explanation: "1 km = 1.000 m. Portanto 2,5 km = 2,5 × 1.000 = 2.500 metros.",
  },
  {
    topic: "Frações e Decimais",
    statement: "Qual é o resultado de 1/2 + 1/3?",
    alternatives: [
      { key: "A", text: "2/5" },
      { key: "B", text: "2/6" },
      { key: "C", text: "5/6" },
      { key: "D", text: "3/5" },
      { key: "E", text: "4/5" },
    ],
    correctKey: "C",
    explanation: "MMC(2, 3) = 6. Então 1/2 = 3/6 e 1/3 = 2/6. Soma = 3/6 + 2/6 = 5/6.",
  },
  {
    topic: "Geometria",
    statement: "Qual é o perímetro de um quadrado com lado de 7 cm?",
    alternatives: [
      { key: "A", text: "14 cm" },
      { key: "B", text: "21 cm" },
      { key: "C", text: "28 cm" },
      { key: "D", text: "49 cm" },
      { key: "E", text: "56 cm" },
    ],
    correctKey: "C",
    explanation: "Perímetro do quadrado = 4 × lado = 4 × 7 = 28 cm.",
  },
];

// ─── EF — Ciências ────────────────────────────────────────────────────────────
const efCiencias: Q[] = [
  {
    topic: "Corpo Humano",
    statement: "Qual sistema é responsável por transportar oxigênio e nutrientes para todas as células do corpo?",
    alternatives: [
      { key: "A", text: "Sistema digestório" },
      { key: "B", text: "Sistema respiratório" },
      { key: "C", text: "Sistema circulatório" },
      { key: "D", text: "Sistema nervoso" },
      { key: "E", text: "Sistema excretor" },
    ],
    correctKey: "C",
    explanation: "O sistema circulatório (coração, vasos sanguíneos e sangue) é responsável por transportar oxigênio, nutrientes, hormônios e remover resíduos de todas as células do organismo.",
  },
  {
    topic: "Ecologia",
    statement: "O que é cadeia alimentar?",
    alternatives: [
      { key: "A", text: "A sequência de organismos que obtêm energia um do outro" },
      { key: "B", text: "O processo de fotossíntese nas plantas" },
      { key: "C", text: "A relação entre clima e solo" },
      { key: "D", text: "O ciclo da água na natureza" },
      { key: "E", text: "A lista de alimentos consumidos por humanos" },
    ],
    correctKey: "A",
    explanation: "Cadeia alimentar é a sequência em que os seres vivos obtêm energia, desde produtores (plantas) → consumidores primários (herbívoros) → consumidores secundários (carnívoros) → decompositores.",
  },
  {
    topic: "Seres Vivos",
    statement: "Qual das alternativas representa corretamente a função dos rins no corpo humano?",
    alternatives: [
      { key: "A", text: "Produzir insulina" },
      { key: "B", text: "Filtrar o sangue e produzir urina" },
      { key: "C", text: "Bombear o sangue" },
      { key: "D", text: "Digerir os alimentos" },
      { key: "E", text: "Produzir bile" },
    ],
    correctKey: "B",
    explanation: "Os rins filtram o sangue, removendo substâncias tóxicas e excesso de água, produzindo a urina que é eliminada pelo sistema urinário.",
  },
  {
    topic: "Física Básica",
    statement: "O que é energia elétrica?",
    alternatives: [
      { key: "A", text: "O calor gerado pelo sol" },
      { key: "B", text: "A energia produzida pelo movimento de elétrons" },
      { key: "C", text: "A força de gravidade da Terra" },
      { key: "D", text: "O som produzido pelos trovões" },
      { key: "E", text: "A luz emitida pelas estrelas" },
    ],
    correctKey: "B",
    explanation: "Energia elétrica é produzida pelo movimento ordenado de elétrons (cargas elétricas) em um condutor, gerada em usinas e distribuída pelas redes elétricas.",
  },
  {
    topic: "Química Básica",
    statement: "A água pura é formada por quais elementos químicos?",
    alternatives: [
      { key: "A", text: "Carbono e oxigênio" },
      { key: "B", text: "Hidrogênio e nitrogênio" },
      { key: "C", text: "Hidrogênio e oxigênio" },
      { key: "D", text: "Sódio e cloro" },
      { key: "E", text: "Cálcio e fósforo" },
    ],
    correctKey: "C",
    explanation: "A água (H₂O) é formada por dois átomos de hidrogênio (H) e um átomo de oxigênio (O). Sua fórmula molecular é H₂O.",
  },
  {
    topic: "Ecologia",
    statement: "Qual prática contribui diretamente para a redução do aquecimento global?",
    alternatives: [
      { key: "A", text: "Queimar lixo a céu aberto" },
      { key: "B", text: "Usar mais veículos movidos a gasolina" },
      { key: "C", text: "Desmatar florestas" },
      { key: "D", text: "Usar energia solar e reciclar materiais" },
      { key: "E", text: "Aumentar o uso de plástico descartável" },
    ],
    correctKey: "D",
    explanation: "Usar fontes renováveis de energia (solar, eólica) e reciclar materiais reduz a emissão de gases do efeito estufa (CO₂, metano), contribuindo para conter o aquecimento global.",
  },
  {
    topic: "Corpo Humano",
    statement: "Qual vitamina é produzida pelo corpo humano quando a pele é exposta ao sol?",
    alternatives: [
      { key: "A", text: "Vitamina A" },
      { key: "B", text: "Vitamina B12" },
      { key: "C", text: "Vitamina C" },
      { key: "D", text: "Vitamina D" },
      { key: "E", text: "Vitamina E" },
    ],
    correctKey: "D",
    explanation: "A vitamina D é sintetizada na pele quando exposta à radiação ultravioleta (UV) do sol. Ela é essencial para a absorção de cálcio e para a saúde dos ossos.",
  },
  {
    topic: "Seres Vivos",
    statement: "Qual é a função principal das folhas nas plantas?",
    alternatives: [
      { key: "A", text: "Absorver água do solo" },
      { key: "B", text: "Armazenar sementes" },
      { key: "C", text: "Realizar a fotossíntese" },
      { key: "D", text: "Transportar nutrientes" },
      { key: "E", text: "Fixar a planta no solo" },
    ],
    correctKey: "C",
    explanation: "As folhas são os principais órgãos fotossintetizantes das plantas. Elas captam luz solar e, com CO₂ e água, produzem glicose (alimento da planta) e liberam oxigênio.",
  },
];

// ─── EF — História ────────────────────────────────────────────────────────────
const efHistoria: Q[] = [
  {
    topic: "Brasil Colonial",
    statement: "Qual foi o principal produto de exportação do Brasil durante o século XVI e início do XVII?",
    alternatives: [
      { key: "A", text: "Ouro" },
      { key: "B", text: "Açúcar" },
      { key: "C", text: "Café" },
      { key: "D", text: "Borracha" },
      { key: "E", text: "Algodão" },
    ],
    correctKey: "B",
    explanation: "O açúcar foi o principal produto colonial nos primeiros séculos. A cana-de-açúcar foi cultivada principalmente no Nordeste e era exportada para a Europa, tornando Portugal rico.",
  },
  {
    topic: "Independência",
    statement: "Em que data o Brasil declarou sua independência de Portugal?",
    alternatives: [
      { key: "A", text: "7 de setembro de 1822" },
      { key: "B", text: "15 de novembro de 1889" },
      { key: "C", text: "13 de maio de 1888" },
      { key: "D", text: "22 de abril de 1500" },
      { key: "E", text: "7 de setembro de 1889" },
    ],
    correctKey: "A",
    explanation: "O Brasil declarou independência em 7 de setembro de 1822, quando Dom Pedro I proclamou a independência às margens do Rio Ipiranga, em São Paulo.",
  },
  {
    topic: "República",
    statement: "Qual evento marcou o fim do Império e o início da República no Brasil?",
    alternatives: [
      { key: "A", text: "A Proclamação da Independência" },
      { key: "B", text: "A abolição da escravidão" },
      { key: "C", text: "A Proclamação da República, em 15 de novembro de 1889" },
      { key: "D", text: "A Revolução de 1930" },
      { key: "E", text: "A Constituição de 1988" },
    ],
    correctKey: "C",
    explanation: "A República foi proclamada em 15 de novembro de 1889 pelo Marechal Deodoro da Fonseca, encerrando o reinado de Dom Pedro II e iniciando o período republicano.",
  },
  {
    topic: "Brasil Colonial",
    statement: "O que foi a escravidão no Brasil colonial?",
    alternatives: [
      { key: "A", text: "Um sistema voluntário de trabalho remunerado" },
      { key: "B", text: "O uso forçado de africanos e indígenas como mão de obra não paga" },
      { key: "C", text: "Um programa do governo para empregar imigrantes europeus" },
      { key: "D", text: "A contratação de trabalhadores livres nas fazendas" },
      { key: "E", text: "Um sistema de troca de produtos entre colonos" },
    ],
    correctKey: "B",
    explanation: "A escravidão no Brasil colonial consistia no sequestro e uso forçado de africanos (e inicialmente indígenas) como mão de obra não remunerada nas lavouras e mineração, sem direitos.",
  },
  {
    topic: "Abolição",
    statement: "Qual lei aboliu oficialmente a escravidão no Brasil, em 1888?",
    alternatives: [
      { key: "A", text: "Lei Saraiva" },
      { key: "B", text: "Lei do Ventre Livre" },
      { key: "C", text: "Lei Áurea" },
      { key: "D", text: "Lei dos Sexagenários" },
      { key: "E", text: "Lei de Terras" },
    ],
    correctKey: "C",
    explanation: "A Lei Áurea, assinada pela Princesa Isabel em 13 de maio de 1888, aboliu definitivamente a escravidão no Brasil, libertando cerca de 700 mil escravizados.",
  },
  {
    topic: "Guerras Mundiais",
    statement: "Em que período ocorreu a Primeira Guerra Mundial?",
    alternatives: [
      { key: "A", text: "1900–1910" },
      { key: "B", text: "1914–1918" },
      { key: "C", text: "1918–1922" },
      { key: "D", text: "1939–1945" },
      { key: "E", text: "1910–1914" },
    ],
    correctKey: "B",
    explanation: "A Primeira Guerra Mundial ocorreu entre 1914 e 1918, envolvendo as potências europeias em dois blocos: Tríplice Entente (França, Rússia, Reino Unido) e Tríplice Aliança (Alemanha, Áustria-Hungria, Itália).",
  },
  {
    topic: "Atualidades",
    statement: "O que é o ENCCEJA?",
    alternatives: [
      { key: "A", text: "Um exame para ingresso em universidades públicas" },
      { key: "B", text: "Um programa de bolsas para estudantes do ensino médio" },
      { key: "C", text: "Um exame nacional de certificação para quem não concluiu o ensino básico" },
      { key: "D", text: "Um concurso público para professores" },
      { key: "E", text: "Uma avaliação internacional de matemática" },
    ],
    correctKey: "C",
    explanation: "O ENCCEJA (Exame Nacional para Certificação de Competências de Jovens e Adultos) é um exame gratuito do MEC que oferece certificação de Ensino Fundamental e Médio para quem não concluiu os estudos na idade regular.",
  },
  {
    topic: "República",
    statement: "Qual era o regime de governo do Brasil antes da Proclamação da República em 1889?",
    alternatives: [
      { key: "A", text: "República Federativa" },
      { key: "B", text: "Colônia portuguesa" },
      { key: "C", text: "Monarquia Constitucional — o Império" },
      { key: "D", text: "Ditadura militar" },
      { key: "E", text: "República parlamentarista" },
    ],
    correctKey: "C",
    explanation: "Antes de 1889, o Brasil era uma Monarquia Constitucional (o Segundo Reinado), governada por Dom Pedro II desde 1840. A proclamação da República pôs fim a esse regime.",
  },
  {
    topic: "Brasil Colonial",
    statement: "Quem foram os bandeirantes no Brasil colonial?",
    alternatives: [
      { key: "A", text: "Soldados enviados de Portugal para defender as costas" },
      { key: "B", text: "Exploradores que adentravam o interior do Brasil em busca de riquezas e escravos" },
      { key: "C", text: "Missionários jesuítas que catequizavam indígenas" },
      { key: "D", text: "Comerciantes holandeses que disputavam o nordeste" },
      { key: "E", text: "Escravizados que fugiram para o interior" },
    ],
    correctKey: "B",
    explanation: "Os bandeirantes eram expedicionários do interior do Brasil (principalmente de São Paulo) que exploravam o território em busca de ouro, pedras preciosas e capturavam indígenas para escravizar.",
  },
  {
    topic: "Guerras Mundiais",
    statement: "Qual evento desencadeou o início da Segunda Guerra Mundial, em 1939?",
    alternatives: [
      { key: "A", text: "O bombardeio de Pearl Harbor pelos japoneses" },
      { key: "B", text: "A Revolução Russa" },
      { key: "C", text: "A invasão da Polônia pela Alemanha nazista" },
      { key: "D", text: "O assassinato do Arquiduque Francisco Fernando" },
      { key: "E", text: "A crise econômica de 1929" },
    ],
    correctKey: "C",
    explanation: "A Segunda Guerra Mundial teve início em 1º de setembro de 1939, quando a Alemanha nazista de Adolf Hitler invadiu a Polônia, levando França e Reino Unido a declarar guerra à Alemanha.",
  },
];

// ─── EF — Geografia ───────────────────────────────────────────────────────────
const efGeografia: Q[] = [
  {
    topic: "Regiões do Brasil",
    statement: "Quantas regiões geográficas oficiais o Brasil possui?",
    alternatives: [
      { key: "A", text: "3" },
      { key: "B", text: "4" },
      { key: "C", text: "5" },
      { key: "D", text: "6" },
      { key: "E", text: "7" },
    ],
    correctKey: "C",
    explanation: "O Brasil é dividido em 5 regiões geográficas: Norte, Nordeste, Centro-Oeste, Sudeste e Sul, definidas pelo IBGE com base em critérios físicos, econômicos e culturais.",
  },
  {
    topic: "Relevo e Clima",
    statement: "Qual é o maior bioma do Brasil em extensão territorial?",
    alternatives: [
      { key: "A", text: "Cerrado" },
      { key: "B", text: "Caatinga" },
      { key: "C", text: "Pantanal" },
      { key: "D", text: "Amazônia" },
      { key: "E", text: "Mata Atlântica" },
    ],
    correctKey: "D",
    explanation: "A Amazônia é o maior bioma do Brasil, cobrindo cerca de 49% do território nacional. É a maior floresta tropical do mundo, localizada principalmente na região Norte.",
  },
  {
    topic: "Cartografia",
    statement: "O que é a escala em um mapa?",
    alternatives: [
      { key: "A", text: "A legenda que explica os símbolos do mapa" },
      { key: "B", text: "A relação entre a distância no mapa e a distância real" },
      { key: "C", text: "A indicação do norte magnético" },
      { key: "D", text: "O título do mapa" },
      { key: "E", text: "A cor usada para representar o mar" },
    ],
    correctKey: "B",
    explanation: "A escala cartográfica é a relação matemática entre as distâncias representadas no mapa e as distâncias reais no terreno. Ex: escala 1:100.000 significa que 1 cm no mapa = 100.000 cm (1 km) no terreno.",
  },
  {
    topic: "População",
    statement: "Qual região do Brasil concentra o maior número de habitantes?",
    alternatives: [
      { key: "A", text: "Norte" },
      { key: "B", text: "Nordeste" },
      { key: "C", text: "Sudeste" },
      { key: "D", text: "Sul" },
      { key: "E", text: "Centro-Oeste" },
    ],
    correctKey: "C",
    explanation: "O Sudeste é a região mais populosa do Brasil, concentrando cerca de 42% da população. São Paulo, Rio de Janeiro e Minas Gerais estão nessa região, que é também o principal centro econômico do país.",
  },
  {
    topic: "Globalização",
    statement: "O que é globalização?",
    alternatives: [
      { key: "A", text: "O processo de separação econômica dos países" },
      { key: "B", text: "A integração econômica, cultural e tecnológica entre os países do mundo" },
      { key: "C", text: "A criação de fronteiras rígidas entre nações" },
      { key: "D", text: "O aumento do número de países no mundo" },
      { key: "E", text: "A concentração de riqueza em um único país" },
    ],
    correctKey: "B",
    explanation: "Globalização é o processo de integração econômica, cultural, política e tecnológica entre os países, intensificado a partir do século XX com o avanço das telecomunicações e do comércio internacional.",
  },
  {
    topic: "Regiões do Brasil",
    statement: "Qual estado brasileiro possui a maior área territorial?",
    alternatives: [
      { key: "A", text: "Minas Gerais" },
      { key: "B", text: "Mato Grosso" },
      { key: "C", text: "Pará" },
      { key: "D", text: "Amazonas" },
      { key: "E", text: "Bahia" },
    ],
    correctKey: "D",
    explanation: "O Amazonas é o maior estado do Brasil em área, com aproximadamente 1,57 milhão de km², representando cerca de 18% do território nacional.",
  },
  {
    topic: "Relevo e Clima",
    statement: "Qual é o principal rio da região Norte do Brasil?",
    alternatives: [
      { key: "A", text: "Rio São Francisco" },
      { key: "B", text: "Rio Paraná" },
      { key: "C", text: "Rio Amazonas" },
      { key: "D", text: "Rio Tocantins" },
      { key: "E", text: "Rio Negro" },
    ],
    correctKey: "C",
    explanation: "O Rio Amazonas é o principal rio da região Norte e o maior do mundo em volume de água. Ele drena a maior bacia hidrográfica do planeta, a Bacia Amazônica.",
  },
  {
    topic: "Cartografia",
    statement: "Para que serve a Rosa dos Ventos em um mapa?",
    alternatives: [
      { key: "A", text: "Indicar as distâncias entre cidades" },
      { key: "B", text: "Mostrar a altitude do terreno" },
      { key: "C", text: "Indicar os pontos cardeais e colaterais para orientação" },
      { key: "D", text: "Representar a vegetação de uma região" },
      { key: "E", text: "Mostrar as fronteiras entre países" },
    ],
    correctKey: "C",
    explanation: "A Rosa dos Ventos indica os pontos cardeais (Norte, Sul, Leste, Oeste) e os pontos colaterais (Nordeste, Noroeste, Sudeste, Sudoeste), permitindo a orientação espacial no mapa.",
  },
  {
    topic: "Globalização",
    statement: "Qual tecnologia foi fundamental para a aceleração da globalização no século XXI?",
    alternatives: [
      { key: "A", text: "A máquina a vapor" },
      { key: "B", text: "A energia elétrica" },
      { key: "C", text: "A internet e as redes digitais" },
      { key: "D", text: "O trem de alta velocidade" },
      { key: "E", text: "A energia nuclear" },
    ],
    correctKey: "C",
    explanation: "A internet e as redes digitais foram fundamentais para a aceleração da globalização, permitindo comunicação instantânea, comércio eletrônico e acesso à informação em escala global.",
  },
  {
    topic: "População",
    statement: "O que é êxodo rural?",
    alternatives: [
      { key: "A", text: "A migração de pessoas do campo para as cidades" },
      { key: "B", text: "O retorno de imigrantes ao país de origem" },
      { key: "C", text: "A migração de pessoas das cidades para o campo" },
      { key: "D", text: "O crescimento da população urbana por nascimentos" },
      { key: "E", text: "A concentração de renda na zona rural" },
    ],
    correctKey: "A",
    explanation: "Êxodo rural é o deslocamento da população da zona rural para as cidades, motivado principalmente pela busca de emprego, melhores condições de vida e oportunidades educacionais.",
  },
];

// ─── EM — Língua Portuguesa ───────────────────────────────────────────────────
const emPortugues: Q[] = [
  {
    topic: "Literatura Brasileira",
    statement: "Qual movimento literário brasileiro do século XIX tinha como características o realismo, o pessimismo e a análise psicológica dos personagens?",
    alternatives: [
      { key: "A", text: "Romantismo" },
      { key: "B", text: "Realismo/Naturalismo" },
      { key: "C", text: "Modernismo" },
      { key: "D", text: "Arcadismo" },
      { key: "E", text: "Barroco" },
    ],
    correctKey: "B",
    explanation: "O Realismo/Naturalismo (a partir de 1881) reagiu ao idealismo romântico com análise objetiva da realidade, crítica social e psicológica. Machado de Assis é o maior representante realista brasileiro.",
  },
  {
    topic: "Figuras de Linguagem",
    statement: "Qual figura de linguagem está presente em: 'O tempo voa.'?",
    alternatives: [
      { key: "A", text: "Comparação (símile)" },
      { key: "B", text: "Hipérbole" },
      { key: "C", text: "Metáfora" },
      { key: "D", text: "Personificação" },
      { key: "E", text: "Ironia" },
    ],
    correctKey: "C",
    explanation: "É uma metáfora: o tempo é comparado a algo que voa, sem o uso de 'como'. Se fosse 'o tempo passa como um pássaro que voa', seria comparação (símile). A metáfora faz a comparação implicitamente.",
  },
  {
    topic: "Gramática Normativa",
    statement: "Assinale a alternativa em que o uso do pronome relativo está correto.",
    alternatives: [
      { key: "A", text: "O livro que eu gosto muito dele é emprestado." },
      { key: "B", text: "A aluna cujo caderno está sujo deve limpar." },
      { key: "C", text: "O lugar aonde eu fui era bonito." },
      { key: "D", text: "A pessoa que eu confio muito nela é minha mãe." },
      { key: "E", text: "O trabalho que me dediquei bastante foi aprovado." },
    ],
    correctKey: "B",
    explanation: "'Cujo' é pronome relativo possessivo — substitui 'de quem' ou 'do qual', indicando posse. 'A aluna cujo caderno' = o caderno que pertence à aluna. Está correto e sem repetição do possessivo.",
  },
  {
    topic: "Interpretação de Texto",
    statement: 'Em um texto de opinião, qual é a função do parágrafo de conclusão?',
    alternatives: [
      { key: "A", text: "Apresentar novos argumentos não mencionados antes" },
      { key: "B", text: "Retomar a tese e reforçar os argumentos apresentados" },
      { key: "C", text: "Contar uma história relacionada ao tema" },
      { key: "D", text: "Apresentar dados estatísticos" },
      { key: "E", text: "Definir os termos usados no texto" },
    ],
    correctKey: "B",
    explanation: "A conclusão de um texto argumentativo/opinativo tem como função retomar a tese (ideia central) e sintetizar os argumentos, fechando o raciocínio de forma coesa — não deve introduzir ideias novas.",
  },
  {
    topic: "Redação",
    statement: "Em uma redação dissertativo-argumentativa, o que deve constar na introdução?",
    alternatives: [
      { key: "A", text: "A solução do problema" },
      { key: "B", text: "Todos os argumentos detalhados" },
      { key: "C", text: "A apresentação do tema e a tese do autor" },
      { key: "D", text: "Dados estatísticos e citações" },
      { key: "E", text: "A história pessoal do autor" },
    ],
    correctKey: "C",
    explanation: "A introdução de uma redação dissertativo-argumentativa deve contextualizar o tema e apresentar a tese — a posição/ponto de vista do autor sobre o assunto — que será defendida no desenvolvimento.",
  },
  {
    topic: "Análise Sintática",
    statement: "Identifique o predicado nominal na frase: 'A cidade ficou destruída após a enchente.'",
    alternatives: [
      { key: "A", text: "'ficou destruída'" },
      { key: "B", text: "'após a enchente'" },
      { key: "C", text: "'a cidade'" },
      { key: "D", text: "'ficou'" },
      { key: "E", text: "'destruída'" },
    ],
    correctKey: "A",
    explanation: "Predicado nominal é aquele formado por verbo de ligação + predicativo do sujeito. Aqui: 'ficou' (verbo de ligação) + 'destruída' (predicativo). O predicado nominal é 'ficou destruída'.",
  },
  {
    topic: "Literatura Brasileira",
    statement: "O Modernismo brasileiro é convencionalmente dividido em três fases. Qual obra marcou o início da primeira fase, em 1922?",
    alternatives: [
      { key: "A", text: "Vidas Secas, de Graciliano Ramos" },
      { key: "B", text: "Semana de Arte Moderna de São Paulo" },
      { key: "C", text: "Grande Sertão: Veredas, de Guimarães Rosa" },
      { key: "D", text: "Iracema, de José de Alencar" },
      { key: "E", text: "Dom Casmurro, de Machado de Assis" },
    ],
    correctKey: "B",
    explanation: "A Semana de Arte Moderna (11 a 18 de fevereiro de 1922, no Teatro Municipal de São Paulo) marcou o início do Modernismo brasileiro, defendendo a ruptura com as tradições literárias e artísticas europeias.",
  },
  {
    topic: "Gramática Normativa",
    statement: "Em 'Preciso que você venha', o verbo 'venha' está no:",
    alternatives: [
      { key: "A", text: "Indicativo presente" },
      { key: "B", text: "Imperativo afirmativo" },
      { key: "C", text: "Subjuntivo presente" },
      { key: "D", text: "Infinitivo pessoal" },
      { key: "E", text: "Indicativo futuro" },
    ],
    correctKey: "C",
    explanation: "O modo subjuntivo expressa desejo, possibilidade, dúvida. Após verbos de volição como 'precisar que', usa-se o subjuntivo: 'que você venha'. 'Venha' é a forma do subjuntivo presente de 'vir'.",
  },
];

// ─── EM — Matemática ──────────────────────────────────────────────────────────
const emMatematica: Q[] = [
  {
    topic: "Porcentagem",
    statement: "Um trabalhador ganha R$ 2.000,00 e recebe um aumento de 15%. Qual é seu novo salário?",
    alternatives: [
      { key: "A", text: "R$ 2.150,00" },
      { key: "B", text: "R$ 2.200,00" },
      { key: "C", text: "R$ 2.300,00" },
      { key: "D", text: "R$ 2.350,00" },
      { key: "E", text: "R$ 2.400,00" },
    ],
    correctKey: "C",
    explanation: "15% de R$ 2.000 = 0,15 × 2.000 = R$ 300,00 de aumento. Novo salário = 2.000 + 300 = R$ 2.300,00.",
  },
  {
    topic: "Juros",
    statement: "Um capital de R$ 1.000,00 é aplicado a juros simples de 5% ao mês por 3 meses. Qual é o montante final?",
    alternatives: [
      { key: "A", text: "R$ 1.050,00" },
      { key: "B", text: "R$ 1.100,00" },
      { key: "C", text: "R$ 1.150,00" },
      { key: "D", text: "R$ 1.200,00" },
      { key: "E", text: "R$ 1.250,00" },
    ],
    correctKey: "C",
    explanation: "Juros simples: J = C × i × t = 1.000 × 0,05 × 3 = R$ 150,00. Montante = C + J = 1.000 + 150 = R$ 1.150,00.",
  },
  {
    topic: "Probabilidade",
    statement: "Em uma urna com 3 bolas vermelhas e 7 bolas azuis, qual é a probabilidade de sortear uma bola vermelha?",
    alternatives: [
      { key: "A", text: "3/7" },
      { key: "B", text: "7/10" },
      { key: "C", text: "3/10" },
      { key: "D", text: "1/3" },
      { key: "E", text: "1/7" },
    ],
    correctKey: "C",
    explanation: "Total de bolas = 3 + 7 = 10. Probabilidade de sair vermelha = casos favoráveis ÷ total = 3 ÷ 10 = 3/10.",
  },
  {
    topic: "Estatística",
    statement: "Em uma pesquisa, os salários de 5 funcionários são: R$1.200, R$1.500, R$1.500, R$2.000, R$3.800. Qual é a moda salarial?",
    alternatives: [
      { key: "A", text: "R$ 1.200,00" },
      { key: "B", text: "R$ 1.500,00" },
      { key: "C", text: "R$ 2.000,00" },
      { key: "D", text: "R$ 2.000,00" },
      { key: "E", text: "R$ 3.800,00" },
    ],
    correctKey: "B",
    explanation: "Moda é o valor que aparece com maior frequência no conjunto. R$ 1.500,00 aparece 2 vezes (todos os demais aparecem 1 vez), portanto é a moda.",
  },
  {
    topic: "Funções",
    statement: "Dada a função f(x) = 2x + 3, qual é o valor de f(5)?",
    alternatives: [
      { key: "A", text: "10" },
      { key: "B", text: "11" },
      { key: "C", text: "12" },
      { key: "D", text: "13" },
      { key: "E", text: "15" },
    ],
    correctKey: "D",
    explanation: "Substituindo x = 5 na função: f(5) = 2 × 5 + 3 = 10 + 3 = 13.",
  },
  {
    topic: "Geometria",
    statement: "Qual é a área de um círculo com raio de 5 cm? (Use π ≈ 3,14)",
    alternatives: [
      { key: "A", text: "15,70 cm²" },
      { key: "B", text: "31,40 cm²" },
      { key: "C", text: "78,50 cm²" },
      { key: "D", text: "25,00 cm²" },
      { key: "E", text: "157,00 cm²" },
    ],
    correctKey: "C",
    explanation: "Área do círculo = π × r² = 3,14 × 5² = 3,14 × 25 = 78,50 cm².",
  },
  {
    topic: "Progressões",
    statement: "Na progressão aritmética 2, 5, 8, 11, ..., qual é a razão?",
    alternatives: [
      { key: "A", text: "1" },
      { key: "B", text: "2" },
      { key: "C", text: "3" },
      { key: "D", text: "4" },
      { key: "E", text: "5" },
    ],
    correctKey: "C",
    explanation: "A razão de uma PA é a diferença constante entre termos consecutivos: 5 − 2 = 3, 8 − 5 = 3, 11 − 8 = 3. Portanto, a razão é 3.",
  },
  {
    topic: "Juros",
    statement: "Em juros compostos, o capital de R$ 1.000,00 aplicado a 10% ao ano por 2 anos resulta em:",
    alternatives: [
      { key: "A", text: "R$ 1.100,00" },
      { key: "B", text: "R$ 1.200,00" },
      { key: "C", text: "R$ 1.210,00" },
      { key: "D", text: "R$ 1.220,00" },
      { key: "E", text: "R$ 1.250,00" },
    ],
    correctKey: "C",
    explanation: "Juros compostos: M = C × (1 + i)ⁿ = 1.000 × (1,10)² = 1.000 × 1,21 = R$ 1.210,00. Diferente de juros simples (que dariam R$ 1.200).",
  },
];

// ─── EM — Física ─────────────────────────────────────────────────────────────
const emFisica: Q[] = [
  {
    topic: "Cinemática",
    statement: "Um carro percorre 120 km em 2 horas. Qual é a sua velocidade média?",
    alternatives: [
      { key: "A", text: "40 km/h" },
      { key: "B", text: "50 km/h" },
      { key: "C", text: "60 km/h" },
      { key: "D", text: "70 km/h" },
      { key: "E", text: "80 km/h" },
    ],
    correctKey: "C",
    explanation: "Velocidade média = distância ÷ tempo = 120 km ÷ 2 h = 60 km/h.",
  },
  {
    topic: "Dinâmica",
    statement: "A Segunda Lei de Newton afirma que a força resultante sobre um objeto é igual a:",
    alternatives: [
      { key: "A", text: "Massa dividida pela aceleração" },
      { key: "B", text: "Massa multiplicada pela aceleração" },
      { key: "C", text: "Aceleração dividida pela massa" },
      { key: "D", text: "Peso multiplicado pela velocidade" },
      { key: "E", text: "Velocidade dividida pelo tempo" },
    ],
    correctKey: "B",
    explanation: "A Segunda Lei de Newton: F = m × a (força = massa × aceleração). Quanto maior a massa ou a aceleração, maior a força necessária para movê-la.",
  },
  {
    topic: "Termodinâmica",
    statement: "O que é temperatura em termos físicos?",
    alternatives: [
      { key: "A", text: "A quantidade de calor armazenado em um corpo" },
      { key: "B", text: "A medida da energia cinética média das partículas de um corpo" },
      { key: "C", text: "A quantidade de trabalho realizado por um gás" },
      { key: "D", text: "A pressão exercida por um líquido" },
      { key: "E", text: "A densidade de um material" },
    ],
    correctKey: "B",
    explanation: "Temperatura é a medida da energia cinética média das partículas (átomos/moléculas) de um corpo. Quanto maior a agitação das partículas, maior a temperatura.",
  },
  {
    topic: "Eletricidade",
    statement: "A fórmula da Lei de Ohm é V = R × I. Se a resistência é de 10 Ω e a corrente é de 3 A, qual é a tensão?",
    alternatives: [
      { key: "A", text: "3 V" },
      { key: "B", text: "10 V" },
      { key: "C", text: "13 V" },
      { key: "D", text: "30 V" },
      { key: "E", text: "300 V" },
    ],
    correctKey: "D",
    explanation: "Aplicando a Lei de Ohm: V = R × I = 10 Ω × 3 A = 30 V.",
  },
  {
    topic: "Óptica",
    statement: "Por que o céu parece azul durante o dia?",
    alternatives: [
      { key: "A", text: "Porque a água dos oceanos reflete a luz azul" },
      { key: "B", text: "Porque o sol emite principalmente luz azul" },
      { key: "C", text: "Porque a atmosfera dispersa mais a luz azul do espectro solar" },
      { key: "D", text: "Porque nossos olhos só enxergam o azul" },
      { key: "E", text: "Porque a gravidade afeta a cor da luz" },
    ],
    correctKey: "C",
    explanation: "O fenômeno chama-se espalhamento de Rayleigh. As moléculas da atmosfera dispersam mais a luz de comprimentos de onda curtos (como o azul) do que os longos (como o vermelho), por isso o céu parece azul.",
  },
  {
    topic: "Cinemática",
    statement: "Qual é a aceleração de um objeto que passa de 20 m/s para 50 m/s em 6 segundos?",
    alternatives: [
      { key: "A", text: "3 m/s²" },
      { key: "B", text: "4 m/s²" },
      { key: "C", text: "5 m/s²" },
      { key: "D", text: "6 m/s²" },
      { key: "E", text: "10 m/s²" },
    ],
    correctKey: "C",
    explanation: "Aceleração = (velocidade final − velocidade inicial) ÷ tempo = (50 − 20) ÷ 6 = 30 ÷ 6 = 5 m/s².",
  },
  {
    topic: "Termodinâmica",
    statement: "Qual unidade é usada para medir temperatura no Sistema Internacional (SI)?",
    alternatives: [
      { key: "A", text: "Celsius (°C)" },
      { key: "B", text: "Fahrenheit (°F)" },
      { key: "C", text: "Kelvin (K)" },
      { key: "D", text: "Joule (J)" },
      { key: "E", text: "Watt (W)" },
    ],
    correctKey: "C",
    explanation: "O Sistema Internacional de Unidades (SI) adota o Kelvin (K) como unidade de temperatura termodinâmica. O zero absoluto (0 K) = −273,15 °C, ponto onde as partículas têm energia cinética mínima.",
  },
  {
    topic: "Dinâmica",
    statement: "O que diz a Primeira Lei de Newton (Lei da Inércia)?",
    alternatives: [
      { key: "A", text: "Todo corpo em repouso tende a se mover" },
      { key: "B", text: "Todo corpo mantém seu estado de repouso ou movimento uniforme enquanto não há força resultante sobre ele" },
      { key: "C", text: "A força é sempre igual ao produto da massa pela velocidade" },
      { key: "D", text: "Para toda força há uma reação de mesma intensidade e direção" },
      { key: "E", text: "A energia não pode ser criada nem destruída" },
    ],
    correctKey: "B",
    explanation: "A 1ª Lei de Newton (Inércia): um corpo em repouso tende a continuar em repouso, e um corpo em movimento retilíneo uniforme tende a continuar assim, a menos que uma força resultante não-nula atue sobre ele.",
  },
  {
    topic: "Eletricidade",
    statement: "O que é a potência elétrica? Se a tensão é 220 V e a corrente é 5 A, qual é a potência?",
    alternatives: [
      { key: "A", text: "44 W" },
      { key: "B", text: "215 W" },
      { key: "C", text: "225 W" },
      { key: "D", text: "1.100 W" },
      { key: "E", text: "44.000 W" },
    ],
    correctKey: "D",
    explanation: "Potência elétrica P = V × I = 220 V × 5 A = 1.100 W (ou 1,1 kW). Potência indica a taxa de conversão de energia elétrica em outras formas de energia.",
  },
  {
    topic: "Óptica",
    statement: "Qual fenômeno ocorre quando a luz passa de um meio para outro e muda de velocidade e direção?",
    alternatives: [
      { key: "A", text: "Reflexão" },
      { key: "B", text: "Difração" },
      { key: "C", text: "Refração" },
      { key: "D", text: "Dispersão" },
      { key: "E", text: "Interferência" },
    ],
    correctKey: "C",
    explanation: "Refração é o fenômeno em que a luz muda de velocidade e, consequentemente, de direção ao passar de um meio para outro com índice de refração diferente (ex: do ar para a água).",
  },
];

// ─── EM — Química ─────────────────────────────────────────────────────────────
const emQuimica: Q[] = [
  {
    topic: "Tabela Periódica",
    statement: "Qual é o símbolo químico do ouro na Tabela Periódica?",
    alternatives: [
      { key: "A", text: "Go" },
      { key: "B", text: "Ou" },
      { key: "C", text: "Or" },
      { key: "D", text: "Au" },
      { key: "E", text: "Ag" },
    ],
    correctKey: "D",
    explanation: "O símbolo do ouro é Au, do latim 'Aurum'. O Ag é o símbolo da prata (do latim 'Argentum'). O ouro tem número atômico 79 e pertence ao grupo 11 da tabela periódica.",
  },
  {
    topic: "Ligações Químicas",
    statement: "Qual tipo de ligação ocorre entre um metal e um não-metal, como no cloreto de sódio (NaCl)?",
    alternatives: [
      { key: "A", text: "Ligação covalente polar" },
      { key: "B", text: "Ligação covalente apolar" },
      { key: "C", text: "Ligação iônica" },
      { key: "D", text: "Ligação metálica" },
      { key: "E", text: "Ligação de hidrogênio" },
    ],
    correctKey: "C",
    explanation: "A ligação iônica ocorre por transferência de elétrons, geralmente entre metais (que cedem elétrons) e não-metais (que recebem). No NaCl, o Na cede 1 elétron ao Cl, formando Na⁺ e Cl⁻.",
  },
  {
    topic: "Reações Químicas",
    statement: "O que é uma reação de combustão?",
    alternatives: [
      { key: "A", text: "A dissolução de um sólido em água" },
      { key: "B", text: "A reação de um combustível com oxigênio, liberando energia" },
      { key: "C", text: "A mistura de dois ácidos" },
      { key: "D", text: "A decomposição de uma substância pela luz" },
      { key: "E", text: "A formação de precipitado em uma solução" },
    ],
    correctKey: "B",
    explanation: "Combustão é a reação exotérmica de um combustível (como gasolina, gás natural, madeira) com o oxigênio (O₂), liberando calor e luz. Exemplo: C + O₂ → CO₂ + energia.",
  },
  {
    topic: "Estequiometria",
    statement: "Na reação: 2H₂ + O₂ → 2H₂O, quantas moléculas de água são formadas por molécula de O₂?",
    alternatives: [
      { key: "A", text: "1" },
      { key: "B", text: "2" },
      { key: "C", text: "3" },
      { key: "D", text: "4" },
      { key: "E", text: "6" },
    ],
    correctKey: "B",
    explanation: "Pela equação balanceada: 1 molécula de O₂ reage com 2 de H₂ para formar 2 moléculas de H₂O. Os coeficientes estequiométricos indicam a proporção molar.",
  },
  {
    topic: "Química Orgânica",
    statement: "Qual é a função orgânica do etanol (C₂H₅OH), presente nas bebidas alcoólicas?",
    alternatives: [
      { key: "A", text: "Éster" },
      { key: "B", text: "Ácido carboxílico" },
      { key: "C", text: "Álcool" },
      { key: "D", text: "Aldeído" },
      { key: "E", text: "Cetona" },
    ],
    correctKey: "C",
    explanation: "O etanol pertence à função álcool, caracterizada pela presença do grupo hidroxila (-OH) ligado a um carbono saturado. O grupo funcional -OH em C₂H₅OH confirma que é um álcool.",
  },
  {
    topic: "Tabela Periódica",
    statement: "Os elementos da coluna 18 (grupo 18) da Tabela Periódica são chamados de gases nobres. Por que eles raramente reagem?",
    alternatives: [
      { key: "A", text: "Porque são muito leves" },
      { key: "B", text: "Porque possuem a camada de valência completa (8 elétrons ou 2 para o He)" },
      { key: "C", text: "Porque são sólidos à temperatura ambiente" },
      { key: "D", text: "Porque são radioativos" },
      { key: "E", text: "Porque têm alta densidade" },
    ],
    correctKey: "B",
    explanation: "Os gases nobres (He, Ne, Ar, Kr, Xe, Rn) possuem a camada de valência completa, tornando-os extremamente estáveis. Por isso, raramente formam compostos químicos.",
  },
  {
    topic: "Reações Químicas",
    statement: "Na eletrólise da água, quais gases são produzidos?",
    alternatives: [
      { key: "A", text: "CO₂ e H₂O" },
      { key: "B", text: "O₂ e CO₂" },
      { key: "C", text: "H₂ e O₂" },
      { key: "D", text: "H₂ e N₂" },
      { key: "E", text: "O₃ e H₂" },
    ],
    correctKey: "C",
    explanation: "Na eletrólise da água (2H₂O → 2H₂ + O₂), a corrente elétrica decompõe a água em hidrogênio (H₂) no cátodo e oxigênio (O₂) no ânodo. Produz-se o dobro de H₂ em relação ao O₂.",
  },
  {
    topic: "Ligações Químicas",
    statement: "Qual é o tipo de ligação entre os dois átomos de hidrogênio na molécula H₂?",
    alternatives: [
      { key: "A", text: "Ligação iônica" },
      { key: "B", text: "Ligação covalente apolar" },
      { key: "C", text: "Ligação covalente polar" },
      { key: "D", text: "Ligação metálica" },
      { key: "E", text: "Ligação de van der Waals" },
    ],
    correctKey: "B",
    explanation: "Em H₂, dois átomos idênticos compartilham o par de elétrons igualmente — ligação covalente apolar. Não há diferença de eletronegatividade, portanto a distribuição de elétrons é simétrica.",
  },
  {
    topic: "Estequiometria",
    statement: "A massa molar do CO₂ é de 44 g/mol. Quantos gramas há em 2 mol de CO₂?",
    alternatives: [
      { key: "A", text: "22 g" },
      { key: "B", text: "44 g" },
      { key: "C", text: "66 g" },
      { key: "D", text: "88 g" },
      { key: "E", text: "132 g" },
    ],
    correctKey: "D",
    explanation: "massa = n × M = 2 mol × 44 g/mol = 88 g. A massa molar indica a massa de 1 mol da substância em gramas.",
  },
  {
    topic: "Química Orgânica",
    statement: "Qual é a principal diferença entre compostos orgânicos e inorgânicos?",
    alternatives: [
      { key: "A", text: "Compostos orgânicos sempre são gasosos" },
      { key: "B", text: "Compostos orgânicos têm obrigatoriamente carbono em sua estrutura" },
      { key: "C", text: "Compostos inorgânicos são encontrados apenas em seres vivos" },
      { key: "D", text: "Compostos orgânicos não possuem hidrogênio" },
      { key: "E", text: "Compostos inorgânicos são todos sólidos" },
    ],
    correctKey: "B",
    explanation: "A principal característica dos compostos orgânicos é a presença de carbono (C) em sua estrutura molecular, geralmente associado ao hidrogênio (H). Exceções incluem CO, CO₂ e carbonatos, que são inorgânicos.",
  },
];

// ─── EM — Biologia ────────────────────────────────────────────────────────────
const emBiologia: Q[] = [
  {
    topic: "Citologia",
    statement: "Qual organela celular é responsável pela produção de energia (ATP) nas células eucarióticas?",
    alternatives: [
      { key: "A", text: "Ribossomo" },
      { key: "B", text: "Retículo endoplasmático" },
      { key: "C", text: "Mitocôndria" },
      { key: "D", text: "Núcleo" },
      { key: "E", text: "Complexo de Golgi" },
    ],
    correctKey: "C",
    explanation: "A mitocôndria é a organela responsável pela respiração celular aeróbica, produzindo ATP (adenosina trifosfato) — a principal moeda energética das células. Por isso é chamada de 'usina da célula'.",
  },
  {
    topic: "Genética",
    statement: "O que são cromossomos?",
    alternatives: [
      { key: "A", text: "Proteínas que transportam oxigênio no sangue" },
      { key: "B", text: "Estruturas presentes no núcleo celular que contêm o DNA" },
      { key: "C", text: "Organelas responsáveis pela síntese de proteínas" },
      { key: "D", text: "Células do sistema imunológico" },
      { key: "E", text: "Moléculas de RNA presentes no citoplasma" },
    ],
    correctKey: "B",
    explanation: "Cromossomos são estruturas filamentosas localizadas no núcleo celular, formadas por DNA e proteínas (histonas). Os humanos têm 46 cromossomos (23 pares) em cada célula somática.",
  },
  {
    topic: "Ecologia",
    statement: "O que é uma espécie invasora?",
    alternatives: [
      { key: "A", text: "Uma espécie em extinção" },
      { key: "B", text: "Uma espécie que se alimenta de predadores" },
      { key: "C", text: "Uma espécie introduzida fora de seu habitat natural que causa impactos negativos" },
      { key: "D", text: "Uma espécie exclusiva de ambientes aquáticos" },
      { key: "E", text: "Uma espécie que só existe em cativeiro" },
    ],
    correctKey: "C",
    explanation: "Espécie invasora é aquela introduzida (voluntária ou involuntariamente) fora de sua área de distribuição natural, que se estabelece e causa impactos negativos à biodiversidade, economia ou saúde humana.",
  },
  {
    topic: "Evolução",
    statement: "Qual cientista propôs a teoria da evolução por seleção natural?",
    alternatives: [
      { key: "A", text: "Gregor Mendel" },
      { key: "B", text: "Louis Pasteur" },
      { key: "C", text: "Charles Darwin" },
      { key: "D", text: "Albert Einstein" },
      { key: "E", text: "Isaac Newton" },
    ],
    correctKey: "C",
    explanation: "Charles Darwin propôs a teoria da evolução por seleção natural em 1859, no livro 'A Origem das Espécies'. A teoria afirma que organismos mais adaptados ao ambiente sobrevivem e se reproduzem mais.",
  },
  {
    topic: "Botânica e Zoologia",
    statement: "Qual é a diferença entre células procarióticas e eucarióticas?",
    alternatives: [
      { key: "A", text: "Células eucarióticas não têm membrana celular" },
      { key: "B", text: "Células procarióticas possuem núcleo definido, eucarióticas não" },
      { key: "C", text: "Células procarióticas não possuem núcleo definido; o DNA fica no citoplasma" },
      { key: "D", text: "Células eucarióticas são menores que procarióticas" },
      { key: "E", text: "Células procarióticas possuem mitocôndrias" },
    ],
    correctKey: "C",
    explanation: "Células procarióticas (como as bactérias) não possuem núcleo definido — o DNA fica no citoplasma. Células eucarióticas (animais, plantas, fungos) possuem núcleo delimitado por membrana nuclear.",
  },
  {
    topic: "Genética",
    statement: "O que é DNA?",
    alternatives: [
      { key: "A", text: "Uma proteína que compõe os músculos" },
      { key: "B", text: "Uma molécula que armazena as informações genéticas dos seres vivos" },
      { key: "C", text: "Um carboidrato presente no sangue" },
      { key: "D", text: "Um hormônio produzido no pâncreas" },
      { key: "E", text: "Uma enzima digestiva" },
    ],
    correctKey: "B",
    explanation: "O DNA (ácido desoxirribonucleico) é a molécula que carrega as informações genéticas dos seres vivos. Ele é formado por duas fitas helicoidais e contém os genes que determinam as características dos organismos.",
  },
  {
    topic: "Ecologia",
    statement: "O que é a fotossíntese e onde ela ocorre nas plantas?",
    alternatives: [
      { key: "A", text: "Processo de respiração; ocorre nas mitocôndrias" },
      { key: "B", text: "Produção de energia a partir de luz; ocorre nos cloroplastos" },
      { key: "C", text: "Decomposição de matéria; ocorre nas raízes" },
      { key: "D", text: "Digestão de nutrientes; ocorre no caule" },
      { key: "E", text: "Eliminação de CO₂; ocorre nas flores" },
    ],
    correctKey: "B",
    explanation: "A fotossíntese é o processo pelo qual plantas, algas e cianobactérias convertem luz solar, CO₂ e H₂O em glicose e O₂. Ocorre nos cloroplastos, organelas que contêm a clorofila.",
  },
  {
    topic: "Citologia",
    statement: "Qual é a função dos ribossomos na célula?",
    alternatives: [
      { key: "A", text: "Produzir energia" },
      { key: "B", text: "Armazenar lipídios" },
      { key: "C", text: "Sintetizar (produzir) proteínas" },
      { key: "D", text: "Digerir organelas velhas" },
      { key: "E", text: "Controlar a divisão celular" },
    ],
    correctKey: "C",
    explanation: "Os ribossomos são organelas (podem ser livres no citoplasma ou presas ao retículo endoplasmático) responsáveis pela síntese de proteínas, traduzindo as informações do RNA mensageiro.",
  },
  {
    topic: "Evolução",
    statement: "O que é adaptação em biologia evolutiva?",
    alternatives: [
      { key: "A", text: "A mudança de habitat de um ser vivo durante sua vida" },
      { key: "B", text: "Característica herdável que aumenta a capacidade de sobrevivência e reprodução em um ambiente" },
      { key: "C", text: "A capacidade de um animal de aprender novos comportamentos" },
      { key: "D", text: "A migração de espécies para regiões mais quentes" },
      { key: "E", text: "O aumento do tamanho de uma espécie ao longo das gerações" },
    ],
    correctKey: "B",
    explanation: "Adaptação evolutiva é uma característica herdável (genética) que aumenta a aptidão de um organismo — sua capacidade de sobreviver e se reproduzir no ambiente em que vive.",
  },
  {
    topic: "Botânica e Zoologia",
    statement: "Qual é a função das raízes nas plantas?",
    alternatives: [
      { key: "A", text: "Realizar a fotossíntese" },
      { key: "B", text: "Produzir flores e frutos" },
      { key: "C", text: "Fixar a planta no solo e absorver água e sais minerais" },
      { key: "D", text: "Transportar o açúcar produzido para as folhas" },
      { key: "E", text: "Capturar luz solar para a fotossíntese" },
    ],
    correctKey: "C",
    explanation: "As raízes têm duas funções principais: fixar a planta no substrato (solo, rocha, etc.) e absorver água e sais minerais dissolvidos, que serão transportados para o caule e folhas.",
  },
];

// ─── EM — História ────────────────────────────────────────────────────────────
const emHistoria: Q[] = [
  {
    topic: "Imperialismo",
    statement: "O que foi o imperialismo do século XIX?",
    alternatives: [
      { key: "A", text: "A expansão dos impérios asiáticos pela Europa" },
      { key: "B", text: "A dominação política e econômica de países africanos e asiáticos por nações europeias" },
      { key: "C", text: "A união voluntária de países em desenvolvimento" },
      { key: "D", text: "O movimento de independência das colônias americanas" },
      { key: "E", text: "A criação do sistema bancário internacional" },
    ],
    correctKey: "B",
    explanation: "O imperialismo do século XIX foi o processo de expansão e domínio das potências europeias (especialmente Reino Unido, França, Alemanha e Bélgica) sobre regiões da África, Ásia e Oceania, explorando recursos e mercados.",
  },
  {
    topic: "Era Vargas",
    statement: "Em qual período Getúlio Vargas implantou o Estado Novo no Brasil?",
    alternatives: [
      { key: "A", text: "1930–1934" },
      { key: "B", text: "1934–1937" },
      { key: "C", text: "1937–1945" },
      { key: "D", text: "1945–1950" },
      { key: "E", text: "1950–1954" },
    ],
    correctKey: "C",
    explanation: "O Estado Novo foi o período ditatorial implantado por Getúlio Vargas em 10 de novembro de 1937 e durou até 1945. Foi marcado por centralização do poder, fechamento do Congresso e suspensão da Constituição.",
  },
  {
    topic: "Guerra Fria",
    statement: "O que foi a Guerra Fria?",
    alternatives: [
      { key: "A", text: "Uma guerra com armas de temperatura congelante" },
      { key: "B", text: "O confronto militar entre Brasil e Argentina" },
      { key: "C", text: "A rivalidade político-ideológica entre EUA (capitalismo) e URSS (socialismo) após 1945" },
      { key: "D", text: "Um conflito armado no Polo Norte" },
      { key: "E", text: "A guerra entre China e Japão no século XX" },
    ],
    correctKey: "C",
    explanation: "A Guerra Fria (1945–1991) foi o período de tensão político-ideológica entre EUA (capitalismo) e URSS (socialismo), sem confronto militar direto entre as superpotências, mas com guerras por procuração e corrida armamentista.",
  },
  {
    topic: "Revoluções",
    statement: "A Revolução Francesa (1789) foi motivada principalmente por:",
    alternatives: [
      { key: "A", text: "O desejo da burguesia de invadir outros países" },
      { key: "B", text: "A crise econômica, as desigualdades sociais e o absolutismo monárquico" },
      { key: "C", text: "A invasão da França pela Inglaterra" },
      { key: "D", text: "O desejo da Igreja de ampliar seu poder" },
      { key: "E", text: "A descoberta de petróleo na França" },
    ],
    correctKey: "B",
    explanation: "A Revolução Francesa foi motivada pela crise fiscal do Estado francês, pelas desigualdades do Antigo Regime (clero e nobreza com privilégios; povo sem direitos) e pelas ideias iluministas de liberdade e igualdade.",
  },
  {
    topic: "Brasil Contemporâneo",
    statement: "Em que ano foi promulgada a atual Constituição Federal do Brasil, conhecida como 'Constituição Cidadã'?",
    alternatives: [
      { key: "A", text: "1964" },
      { key: "B", text: "1979" },
      { key: "C", text: "1985" },
      { key: "D", text: "1988" },
      { key: "E", text: "1994" },
    ],
    correctKey: "D",
    explanation: "A Constituição Federal de 1988, chamada 'Constituição Cidadã' por Ulysses Guimarães, foi promulgada em 5 de outubro de 1988, restabelecendo a democracia plena após o período da ditadura militar (1964–1985).",
  },
  {
    topic: "Imperialismo",
    statement: "A Conferência de Berlim (1884–1885) foi importante porque:",
    alternatives: [
      { key: "A", text: "Determinou o fim da escravidão na África" },
      { key: "B", text: "Dividiu o continente africano entre as potências europeias sem consultar os africanos" },
      { key: "C", text: "Criou a Liga das Nações" },
      { key: "D", text: "Estabeleceu o fim da Primeira Guerra Mundial" },
      { key: "E", text: "Definiu as fronteiras da América do Sul" },
    ],
    correctKey: "B",
    explanation: "A Conferência de Berlim (1884-1885) regulamentou a ocupação europeia na África, dividindo o continente entre as potências (Reino Unido, França, Bélgica, Portugal, Alemanha) sem consultar as populações africanas.",
  },
  {
    topic: "Era Vargas",
    statement: "Qual foi a principal política trabalhista de Getúlio Vargas que rendeu a ele o título de 'pai dos pobres'?",
    alternatives: [
      { key: "A", text: "A reforma agrária" },
      { key: "B", text: "A criação do Banco do Brasil" },
      { key: "C", text: "A consolidação das leis trabalhistas (CLT) e criação do salário mínimo" },
      { key: "D", text: "A privatização das empresas estatais" },
      { key: "E", text: "A abertura do Brasil ao capital estrangeiro" },
    ],
    correctKey: "C",
    explanation: "Vargas ficou conhecido como 'pai dos pobres' pelas conquistas trabalhistas: criação da CLT (Consolidação das Leis do Trabalho, 1943), do salário mínimo, da carteira de trabalho e da Justiça do Trabalho.",
  },
  {
    topic: "Guerra Fria",
    statement: "O que foi o Muro de Berlim e quando foi derrubado?",
    alternatives: [
      { key: "A", text: "Uma barreira entre EUA e México; derrubado em 1980" },
      { key: "B", text: "Uma muralha que dividia a Alemanha Oriental (socialista) da Ocidental (capitalista); derrubado em 1989" },
      { key: "C", text: "Um muro entre a URSS e a China; derrubado em 1991" },
      { key: "D", text: "Uma barreira entre a Coreia do Norte e do Sul; ainda existe" },
      { key: "E", text: "Um muro que dividia Berlim entre EUA e Reino Unido; derrubado em 1975" },
    ],
    correctKey: "B",
    explanation: "O Muro de Berlim foi construído em 1961 para dividir Berlim Ocidental (capitalista) da Oriental (socialista). Sua queda em 9 de novembro de 1989 simbolizou o fim da Guerra Fria e reunificação alemã.",
  },
  {
    topic: "Revoluções",
    statement: "A Revolução Industrial iniciou-se na Inglaterra no século XVIII. Qual foi o seu principal impacto social?",
    alternatives: [
      { key: "A", text: "A extinção do feudalismo" },
      { key: "B", text: "O surgimento do proletariado e das péssimas condições de trabalho nas fábricas" },
      { key: "C", text: "O aumento do poder da nobreza" },
      { key: "D", text: "A eliminação da pobreza na Europa" },
      { key: "E", text: "O retorno à agricultura como base econômica" },
    ],
    correctKey: "B",
    explanation: "A Revolução Industrial criou o proletariado urbano — trabalhadores que vendiam sua força de trabalho nas fábricas em condições precárias (longas jornadas, trabalho infantil, salários baixos), o que levou ao surgimento do movimento operário.",
  },
  {
    topic: "Brasil Contemporâneo",
    statement: "A ditadura militar no Brasil durou de:",
    alternatives: [
      { key: "A", text: "1945 a 1964" },
      { key: "B", text: "1964 a 1985" },
      { key: "C", text: "1930 a 1945" },
      { key: "D", text: "1985 a 1988" },
      { key: "E", text: "1950 a 1964" },
    ],
    correctKey: "B",
    explanation: "A ditadura militar no Brasil durou de 31 de março de 1964 (golpe que derrubou João Goulart) a 15 de março de 1985 (posse de José Sarney, primeiro presidente civil após 21 anos).",
  },
];

// ─── EM — Geografia ───────────────────────────────────────────────────────────
const emGeografia: Q[] = [
  {
    topic: "Geopolítica",
    statement: "O que é uma organização supranacional? Qual é um exemplo?",
    alternatives: [
      { key: "A", text: "Uma empresa privada multinacional; exemplo: Google" },
      { key: "B", text: "Uma organização que reúne países e tem autoridade sobre eles em certas áreas; exemplo: ONU" },
      { key: "C", text: "Um governo federal de um país federativo; exemplo: Brasil" },
      { key: "D", text: "Um banco central regional; exemplo: Banco Central Europeu" },
      { key: "E", text: "Uma aliança militar secreta; exemplo: OTAN" },
    ],
    correctKey: "B",
    explanation: "Organizações supranacionais são entidades que agrupam estados soberanos e exercem autoridade que transcende os governos nacionais em certas áreas. A ONU (Organização das Nações Unidas) é o principal exemplo global.",
  },
  {
    topic: "Blocos Econômicos",
    statement: "O Mercosul é um bloco econômico formado principalmente por países da:",
    alternatives: [
      { key: "A", text: "América do Norte" },
      { key: "B", text: "América Central" },
      { key: "C", text: "América do Sul" },
      { key: "D", text: "Europa" },
      { key: "E", text: "Ásia" },
    ],
    correctKey: "C",
    explanation: "O Mercosul (Mercado Comum do Sul) é um bloco de integração econômica da América do Sul, fundado em 1991. Seus membros plenos são: Brasil, Argentina, Uruguai, Paraguai e Venezuela (suspensa).",
  },
  {
    topic: "Urbanização",
    statement: "O que é megalópole?",
    alternatives: [
      { key: "A", text: "Uma cidade com mais de 1 milhão de habitantes" },
      { key: "B", text: "Um conjunto de metrópoles que se unem formando uma enorme área urbana contínua" },
      { key: "C", text: "Uma cidade planejada construída do zero" },
      { key: "D", text: "Uma cidade com alto desenvolvimento humano" },
      { key: "E", text: "Um bairro industrial de grande porte" },
    ],
    correctKey: "B",
    explanation: "Megalópole é a fusão de várias metrópoles e cidades formando uma gigantesca área urbanizada contínua. O exemplo clássico é BosWash (Boston-Nova York-Washington), nos EUA. No Brasil, destaca-se o eixo SP-RJ.",
  },
  {
    topic: "Meio Ambiente",
    statement: "O que é o efeito estufa e qual é o principal gás responsável por ele?",
    alternatives: [
      { key: "A", text: "O aquecimento de estufas agrícolas; gás: nitrogênio" },
      { key: "B", text: "A retenção de calor na atmosfera pela ação de gases; principal gás: CO₂" },
      { key: "C", text: "A destruição da camada de ozônio; gás: CFC" },
      { key: "D", text: "A poluição dos rios por indústrias; gás: SO₂" },
      { key: "E", text: "O esfriamento das cidades; gás: metano" },
    ],
    correctKey: "B",
    explanation: "O efeito estufa é o processo natural de retenção de calor na atmosfera por gases como CO₂, vapor d'água e metano. O CO₂ (dióxido de carbono), principalmente de origem humana, é o principal responsável pelo aquecimento global.",
  },
  {
    topic: "Economia Mundial",
    statement: "O que são os BRICS?",
    alternatives: [
      { key: "A", text: "Os cinco países mais ricos do mundo" },
      { key: "B", text: "Uma aliança militar de países emergentes" },
      { key: "C", text: "Grupo de economias emergentes: Brasil, Rússia, Índia, China e África do Sul" },
      { key: "D", text: "Os países membros da União Europeia" },
      { key: "E", text: "Uma organização de países produtores de petróleo" },
    ],
    correctKey: "C",
    explanation: "BRICS é o acrônimo para o grupo de economias emergentes: Brasil, Rússia, Índia, China e África do Sul (South Africa). Juntos, representam cerca de 40% da população mundial e 25% do PIB global.",
  },
  {
    topic: "Geopolítica",
    statement: "A Primavera Árabe (2010–2012) foi um conjunto de revoltas populares ocorridas principalmente em:",
    alternatives: [
      { key: "A", text: "América Latina" },
      { key: "B", text: "Europa Oriental" },
      { key: "C", text: "Países do norte da África e Oriente Médio" },
      { key: "D", text: "Sudeste Asiático" },
      { key: "E", text: "África Subsaariana" },
    ],
    correctKey: "C",
    explanation: "A Primavera Árabe foi uma série de protestos, revoluções e guerras civis que varreram países árabes como Tunísia, Egito, Líbia, Síria e Iêmen a partir de 2010, derrubando governos autoritários.",
  },
  {
    topic: "Meio Ambiente",
    statement: "O que é o desmatamento e qual é seu principal impacto ambiental no Brasil?",
    alternatives: [
      { key: "A", text: "A plantação de novas florestas; impacto: aumento da biodiversidade" },
      { key: "B", text: "A remoção da cobertura vegetal nativa; impacto: perda de biodiversidade e emissão de CO₂" },
      { key: "C", text: "A queima de lixo urbano; impacto: poluição do ar nas cidades" },
      { key: "D", text: "A extinção de animais marinhos; impacto: desequilíbrio dos oceanos" },
      { key: "E", text: "O aumento da urbanização; impacto: crescimento econômico" },
    ],
    correctKey: "B",
    explanation: "Desmatamento é a remoção da vegetação nativa, especialmente na Amazônia. Seus impactos incluem: perda de biodiversidade, emissão de CO₂ (agravando o efeito estufa), alterações climáticas regionais e erosão do solo.",
  },
  {
    topic: "Urbanização",
    statement: "O que é segregação socioespacial nas cidades brasileiras?",
    alternatives: [
      { key: "A", text: "A separação das indústrias das áreas residenciais" },
      { key: "B", text: "A divisão das cidades em zonas comerciais e residenciais" },
      { key: "C", text: "A separação espacial entre grupos de alta e baixa renda na cidade" },
      { key: "D", text: "A criação de bairros exclusivos para imigrantes" },
      { key: "E", text: "A divisão territorial entre estados e municípios" },
    ],
    correctKey: "C",
    explanation: "Segregação socioespacial é a divisão das cidades entre áreas habitadas por populações de diferentes classes sociais. Nas cidades brasileiras, as populações mais pobres habitam periferias e favelas, enquanto as mais ricas concentram-se em bairros centrais valorizados.",
  },
  {
    topic: "Blocos Econômicos",
    statement: "A União Europeia (UE) é um bloco que se destaca por:",
    alternatives: [
      { key: "A", text: "Ser exclusivamente uma aliança militar" },
      { key: "B", text: "Ter uma moeda única (euro) e livre circulação de pessoas entre membros" },
      { key: "C", text: "Incluir todos os países do mundo" },
      { key: "D", text: "Ser focada apenas no comércio de petróleo" },
      { key: "E", text: "Proibir o comércio com países não membros" },
    ],
    correctKey: "B",
    explanation: "A União Europeia é o bloco mais integrado do mundo, com moeda comum (euro, adotado por 20 países), livre circulação de pessoas (Espaço Schengen), mercado único e instituições supranacionais como o Parlamento Europeu.",
  },
  {
    topic: "Economia Mundial",
    statement: "O que é PIB (Produto Interno Bruto)?",
    alternatives: [
      { key: "A", text: "A quantidade de dívida externa de um país" },
      { key: "B", text: "A soma de todos os bens e serviços produzidos em um país em um período" },
      { key: "C", text: "O valor das importações de um país" },
      { key: "D", text: "A renda média dos trabalhadores de um país" },
      { key: "E", text: "O total de impostos arrecadados pelo governo" },
    ],
    correctKey: "B",
    explanation: "O PIB (Produto Interno Bruto) é o indicador econômico que mede a soma de todos os bens e serviços finais produzidos em um país durante um período (geralmente um ano). É usado para comparar o tamanho das economias.",
  },
];

// ─── Main ─────────────────────────────────────────────────────────────────────

async function addQuestions() {
  console.log("Verificando banco de questões...");

  const allRooms = await db.select().from(roomsTable);

  const questionsByRoom: Record<string, Q[]> = {
    "Língua Portuguesa_EF": efPortugues,
    "Matemática_EF": efMatematica,
    "Ciências_EF": efCiencias,
    "História_EF": efHistoria,
    "Geografia_EF": efGeografia,
    "Língua Portuguesa_EM": emPortugues,
    "Matemática_EM": emMatematica,
    "Física_EM": emFisica,
    "Química_EM": emQuimica,
    "Biologia_EM": emBiologia,
    "História_EM": emHistoria,
    "Geografia_EM": emGeografia,
  };

  let totalAdded = 0;

  for (const room of allRooms) {
    const key = `${room.name}_${room.level}`;
    const newQuestions = questionsByRoom[key];
    if (!newQuestions) {
      console.log(`  ⚠️  Sem questões definidas para: ${room.name} (${room.level})`);
      continue;
    }

    const [{ value: existing }] = await db
      .select({ value: count() })
      .from(questionsTable)
      .where(eq(questionsTable.roomId, room.id));

    const existingCount = Number(existing);
    const needed = Math.max(0, TARGET_PER_ROOM - existingCount);

    if (needed === 0) {
      console.log(`  ✅  ${room.name} (${room.level}): já tem ${existingCount} questões`);
      continue;
    }

    const toInsert = newQuestions.slice(0, needed).map(q => ({
      roomId: room.id,
      topic: q.topic,
      statement: q.statement,
      alternatives: q.alternatives,
      correctKey: q.correctKey,
      explanation: q.explanation,
    }));

    await db.insert(questionsTable).values(toInsert);
    totalAdded += toInsert.length;
    console.log(`  ➕  ${room.name} (${room.level}): adicionadas ${toInsert.length} questões (total: ${existingCount + toInsert.length})`);
  }

  console.log(`\nConcluído! ${totalAdded} questões adicionadas no total.`);
  process.exit(0);
}

addQuestions().catch(err => {
  console.error("Erro:", err);
  process.exit(1);
});
