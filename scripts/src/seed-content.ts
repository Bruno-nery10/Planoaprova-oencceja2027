import { db } from "@workspace/db";
import { studyContentTable, roomsTable } from "@workspace/db";
import { eq, count } from "drizzle-orm";

type ContentInput = {
  roomId: number;
  topic: string;
  title: string;
  body: string;
};

function efPortuguesContent(roomId: number): ContentInput[] {
  return [
    {
      roomId, topic: "Interpretação de Texto", title: "Como Interpretar um Texto",
      body: "A interpretação de texto é a habilidade mais cobrada no ENCCEJA. Siga estas etapas:\n\n1. Leia o texto completo de uma vez, sem pressa.\n2. Identifique o tema central: sobre o que o texto fala?\n3. Observe quem escreveu, para quem e com que intenção.\n4. Anote as ideias principais de cada parágrafo.\n5. Leia as questões e volte ao texto para confirmar suas respostas.\n\nDica importante: A resposta sempre está no texto. Não use seu conhecimento pessoal — baseie-se somente no que está escrito.\n\nTipos de texto mais cobrados:\n- Notícias e reportagens\n- Textos de opinião\n- Poemas\n- Charges e quadrinhos\n- Anúncios e propagandas"
    },
    {
      roomId, topic: "Gramática", title: "Classes de Palavras Essenciais",
      body: "As palavras da língua portuguesa são divididas em 10 classes gramaticais. Conheça as principais:\n\nSUBSTANTIVO: nome de seres, lugares, sentimentos. Ex: livro, cidade, felicidade.\n\nADJETIVO: caracteriza o substantivo. Ex: livro velho, cidade bela.\n\nVERBO: indica ação, estado ou fenômeno. Ex: estudar, ser, chover.\n\nADVÉRBIO: modifica verbo, adjetivo ou outro advérbio. Ex: ela chegou cedo (cedo modifica chegou).\n\nPRONOME: substitui ou acompanha o substantivo. Ex: Eu, tu, ele, este, aquele.\n\nCONJUNÇÃO: liga orações ou palavras. Ex: e, mas, porque, quando.\n\nDica de prova: Os exercícios pedem identificar a classe de uma palavra NA FRASE, não isolada. O contexto muda tudo."
    },
    {
      roomId, topic: "Ortografia", title: "Regras de Ortografia para o ENCCEJA",
      body: "Erros de ortografia são muito cobrados no ENCCEJA. Aprenda as regras mais importantes:\n\nUSO DE S ou Z:\n- Sufixos -eza, -izar, -ização: beleza, realizar, civilização.\n- Sufixo -ês, -esa (gentílicos): japonês, inglesa.\n\nUSO DE G ou J:\n- G antes de E, I (som suave): gelo, girar.\n- J em palavras de origem tupi ou africana: jiboia, jogo.\n\nUSO DE SS, S, C, Ç:\n- SS entre vogais: passo, assunto.\n- Ç: praça, ação, caçar.\n\nACENTUAÇÃO:\n- Palavras oxítonas terminadas em A, E, O: café, cipó, avó.\n- Palavras paroxítonas com terminação diferente: fácil, nível, ímã.\n- Palavras proparoxítonas: TODAS são acentuadas. Ex: ótimo, médico, pássaro.\n\nDica: Leia muito — a ortografia correta se fixa pela familiaridade."
    },
    {
      roomId, topic: "Pontuação", title: "Como Usar a Pontuação Corretamente",
      body: "A pontuação é essencial para dar sentido ao texto. Veja os principais casos:\n\nVÍRGULA (,) — use para:\n- Separar termos da mesma função: João, Maria e Ana chegaram.\n- Isolar aposto: Maria, minha amiga, chegou.\n- Isolar adjunto adverbial no início: Hoje de manhã, estudei.\n- Após conectivo de oposição: Estudei muito, mas não passei.\n\nPONTO FINAL (.) — indica fim de período declarativo.\n\nPONTO DE EXCLAMAÇÃO (!) — emoção, surpresa, ordem: Cuidado! Que lindo!\n\nPONTO DE INTERROGAÇÃO (?) — perguntas diretas: Você estudou?\n\nPONTO E VÍRGULA (;) — separa orações relacionadas: Uns preferem o campo; outros, a cidade.\n\nTRAVESSÃO (—) — inicia fala em diálogo: — Você está bem? — perguntou ela.\n\nDois pontos (:) — introduz lista ou explicação: Preciso de: caneta, borracha e lápis."
    },
    {
      roomId, topic: "Coesão e Coerência", title: "Conectivos e Coesão Textual",
      body: "Coesão é a ligação entre as partes do texto usando conectivos. Coerência é o sentido lógico global.\n\nPRINCIPAIS CONECTIVOS:\n\nAdição (e, também, além disso, ainda): Ele estudou muito e passou na prova.\n\nOposição (mas, porém, contudo, entretanto, no entanto): Estudou, mas não passou.\n\nCausa (porque, pois, já que, uma vez que): Não foi à aula porque estava doente.\n\nConsequência (então, portanto, assim, logo): Estudou muito, portanto passou.\n\nConcessão (embora, ainda que, mesmo que): Embora chovesse, ele foi à escola.\n\nCondição (se, caso, desde que): Se estudar, você vai passar.\n\nFinalidade (para, a fim de, para que): Estudo para passar no ENCCEJA.\n\nDica: Em redação, usar conectivos variados mostra domínio da língua e garante mais pontos."
    },
  ];
}

function efMatematicaContent(roomId: number): ContentInput[] {
  return [
    {
      roomId, topic: "Números e Operações", title: "Operações Fundamentais e Regras",
      body: "As quatro operações básicas são essenciais para qualquer questão de Matemática:\n\nADIÇÃO (+): Ex: 45 + 38 = 83\nSUBTRAÇÃO (−): Ex: 83 − 38 = 45\nMULTIPLICAÇÃO (×): Ex: 7 × 8 = 56\nDIVISÃO (÷): Ex: 56 ÷ 7 = 8\n\nORDEM DAS OPERAÇÕES:\n1. Parênteses ()\n2. Colchetes []\n3. Potências e raízes\n4. Multiplicação e divisão (da esquerda para a direita)\n5. Adição e subtração (da esquerda para a direita)\n\nEx: 3 + 2 × 4 = 3 + 8 = 11 (não é 20!)\n\nPORCENTAGEM:\n- 10% de 200 = 20 (divide por 10)\n- 25% de 200 = 50 (divide por 4)\n- 50% de 200 = 100 (divide por 2)\n\nDica: Calcule por etapas e anote os resultados intermediários."
    },
    {
      roomId, topic: "Frações e Decimais", title: "Frações: Como Operar",
      body: "Uma fração representa partes de um todo. O número de baixo (denominador) indica quantas partes o todo foi dividido. O de cima (numerador) indica quantas partes tomamos.\n\nSOMAADIÇÃO DE FRAÇÕES:\n- Mesmo denominador: 3/8 + 2/8 = 5/8\n- Denominadores diferentes: 1/2 + 1/3 → encontrar MMC → 3/6 + 2/6 = 5/6\n\nMULTIPLICAÇÃO: numerador × numerador e denominador × denominador.\nEx: 2/3 × 3/4 = 6/12 = 1/2\n\nDIVISÃO: multiplique pelo inverso da segunda fração.\nEx: 2/3 ÷ 1/4 = 2/3 × 4/1 = 8/3\n\nFRAÇÃO IRREDUTÍVEL: divide numerador e denominador pelo MDC.\nEx: 12/18 → MDC(12,18)=6 → 2/3\n\nDECIMAIS:\n- 1/2 = 0,5; 1/4 = 0,25; 3/4 = 0,75; 1/5 = 0,2"
    },
    {
      roomId, topic: "Geometria", title: "Áreas e Perímetros das Figuras Planas",
      body: "FIGURAS PLANAS — Fórmulas essenciais:\n\nQUADRADO:\n- Área = lado²\n- Perímetro = 4 × lado\n\nRETÂNGULO:\n- Área = comprimento × largura\n- Perímetro = 2 × (comprimento + largura)\n\nTRIÂNGULO:\n- Área = (base × altura) ÷ 2\n- Soma dos ângulos internos = 180°\n\nCÍRCULO (π ≈ 3,14):\n- Área = π × r²\n- Circunferência = 2 × π × r\n\nVOLUME DE CUBO = aresta³\nVOLUME DE PARALELEPÍPEDO = comprimento × largura × altura\n\nDica: Desenhe a figura e marque as medidas antes de calcular. Isso evita confusões."
    },
    {
      roomId, topic: "Medidas", title: "Unidades de Medida e Conversões",
      body: "COMPRIMENTO:\n1 km = 1.000 m = 100.000 cm\n1 m = 100 cm = 1.000 mm\n\nMASA:\n1 t = 1.000 kg\n1 kg = 1.000 g\n\nCAPACIDADE:\n1 m³ = 1.000 L\n1 L = 1.000 mL\n\nTEMPO:\n1 hora = 60 min; 1 min = 60 s; 1 dia = 24 h\n\nTEMPERATURA:\nCelsius → Fahrenheit: F = (C × 9/5) + 32\nCelsius → Kelvin: K = C + 273\n\nREGRA DE TRÊS:\nUsada quando a relação é proporcional.\n- Direta: se um sobe, o outro sobe. Ex: mais kgs de arroz → maior preço.\n- Inversa: se um sobe, o outro desce. Ex: mais operários → menos dias.\n\nEx: 3 kg de arroz custa R$9. 5 kg custa quanto?\n3 ––– 9; 5 ––– x; x = (5×9)÷3 = R$15"
    },
    {
      roomId, topic: "Estatística", title: "Média, Mediana, Moda e Gráficos",
      body: "Estatística analisa e interpreta dados. As três medidas de tendência central:\n\nMÉDIA ARITMÉTICA: soma de todos os valores ÷ quantidade de valores.\nEx: notas 6, 7, 8, 9, 10 → (6+7+8+9+10)÷5 = 40÷5 = 8\n\nMEDIANA: valor central quando os dados estão em ordem.\n- Se a quantidade for ímpar: o valor do meio.\n- Se for par: média dos dois valores centrais.\nEx: 3, 5, 7, 9, 11 → mediana = 7\n\nMODA: valor que aparece mais vezes.\nEx: 2, 3, 3, 4, 5 → moda = 3\n\nGRÁFICOS — tipos principais:\n- Barras: comparar categorias\n- Pizza: mostrar proporções do total (soma = 100%)\n- Linha: mostrar evolução ao longo do tempo\n\nDica: Em questões de gráfico, leia sempre os eixos e a legenda antes de responder."
    },
  ];
}

function efCienciasContent(roomId: number): ContentInput[] {
  return [
    {
      roomId, topic: "Corpo Humano", title: "Sistemas do Corpo Humano",
      body: "O corpo humano é organizado em sistemas que trabalham juntos:\n\nSISTEMA DIGESTÓRIO: transforma alimentos em nutrientes (boca → esôfago → estômago → intestino).\n\nSISTEMA RESPIRATÓRIO: troca gases — absorve O₂ e expele CO₂ (nariz → traqueia → pulmões).\n\nSISTEMA CIRCULATÓRIO: transporta sangue com nutrientes e oxigênio (coração + vasos sanguíneos).\n\nSISTEMA NERVOSO: controla todas as funções do organismo (cérebro, medula espinhal, nervos).\n\nSISTEMA EXCRETOR: elimina resíduos (rins filtram o sangue e produzem urina).\n\nSISTEMA ESQUELÉTICO: sustenta o corpo e protege órgãos (206 ossos + cartilagens).\n\nSISTEMA MUSCULAR: permite o movimento (mais de 600 músculos).\n\nDica: Cada sistema tem um ou mais órgãos principais. Aprenda a associar o órgão com a função."
    },
    {
      roomId, topic: "Seres Vivos", title: "Classificação dos Seres Vivos",
      body: "Os seres vivos são organizados em cinco reinos:\n\nMONERA: seres unicelulares sem núcleo definido. Exemplos: bactérias.\n- Podem ser benéficas (fixação de nitrogênio) ou causar doenças (tuberculose).\n\nPROTISTA: seres uni ou pluricelulares com núcleo. Exemplos: ameba, paramécio.\n\nFUNGI: decompositores. Exemplos: cogumelos, leveduras, bolores.\n- Absorvem matéria orgânica. Importantes na decomposição e na fabricação de pão e cerveja.\n\nPLANTAE: produtores, realizam fotossíntese. Exemplos: árvores, capim, samambaias.\n\nANIMALIA: consumidores, não realizam fotossíntese. Exemplos: humanos, peixes, insetos.\n\nCARACTERÍSTICAS DE TODOS OS SERES VIVOS:\n- Nascem, crescem, reproduzem e morrem\n- Realizam metabolismo (processos químicos internos)\n- Respondem a estímulos do ambiente\n- São formados por células"
    },
    {
      roomId, topic: "Ecologia", title: "Ecossistemas e Cadeias Alimentares",
      body: "ECOSSISTEMA: conjunto de seres vivos (biocenose) + ambiente físico (biótopo). Ex: Floresta Amazônica, Pantanal.\n\nCEIA ALIMENTAR: sequência de quem come quem:\nProdutores → Consumidores primários → Consumidores secundários → Decompositores\nEx: Grama → Coelho → Raposa → Bactérias decompositoras\n\nNÍVEIS TRÓFICOS:\n- Produtores: plantas e algas (fazem fotossíntese)\n- Consumidores primários: herbívoros\n- Consumidores secundários: carnívoros\n- Decompositores: fungos e bactérias (reciclam matéria orgânica)\n\nRELAÇÕES ECOLÓGICAS:\n- Mutualismo: ambos se beneficiam (ex: abelha e flor)\n- Comensalismo: um se beneficia, outro indiferente (ex: rêmora e tubarão)\n- Parasitismo: um se beneficia, outro é prejudicado (ex: piolho e humano)\n- Predatismo: um mata e come o outro (ex: leão e zebra)\n\nAMEAÇAS: desmatamento, poluição e espécies invasoras reduzem a biodiversidade."
    },
    {
      roomId, topic: "Química Básica", title: "Matéria, Substâncias e Misturas",
      body: "MATÉRIA: tudo que tem massa e ocupa espaço.\n\nSUBSTÂNCIA PURA: composição definida. Ex: água pura (H₂O), ouro (Au).\n- Simples: formada por um só elemento. Ex: O₂, Fe.\n- Composta: formada por dois ou mais elementos. Ex: H₂O, NaCl.\n\nMISTURA: duas ou mais substâncias juntas.\n- Homogênea: uma única fase visível. Ex: sal + água, ar.\n- Heterogênea: duas ou mais fases visíveis. Ex: óleo + água, areia + água.\n\nSEPARAÇÃO DE MISTURAS:\n- Filtração: separa sólido de líquido. Ex: areia da água.\n- Destilação: separa líquidos de pontos de ebulição diferentes.\n- Decantação: separa sólido que afunda do líquido.\n- Evaporação: remove o líquido, sobra o sólido dissolvido.\n\nESTADOS FÍSICOS: sólido, líquido e gasoso. A transição entre eles depende de temperatura e pressão."
    },
    {
      roomId, topic: "Física Básica", title: "Movimento, Força e Energia",
      body: "MOVIMENTO: um objeto está em movimento quando muda de posição em relação a um referencial.\n\nVELOCIDADE MÉDIA: v = Δs ÷ Δt (espaço dividido pelo tempo)\nEx: 120 km em 2 horas → v = 60 km/h\n\nFORÇA: é o que causa ou tende a causar movimento. Unidade: Newton (N).\n\nAS 3 LEIS DE NEWTON:\n1ª (Inércia): Um corpo em repouso fica em repouso, e em movimento continua em movimento, se não há força resultante.\n2ª (F = m × a): A força é igual à massa vezes a aceleração.\n3ª (Ação e Reação): Para toda ação há uma reação igual e oposta.\n\nENERGIA:\n- Cinética: energia do movimento. Quanto mais rápido, maior.\n- Potencial gravitacional: energia da posição (altura). Quanto mais alto, maior.\n- Conservação: energia não se cria nem se destrói, apenas se transforma.\n\nFONTES RENOVÁVEIS: solar, eólica, hidrelétrica (não se esgotam).\nFONTES NÃO RENOVÁVEIS: petróleo, carvão, gás natural (se esgotam)."
    },
  ];
}

function efHistoriaContent(roomId: number): ContentInput[] {
  return [
    {
      roomId, topic: "Brasil Colonial", title: "O Brasil Colonial (1500–1822)",
      body: "A colonização portuguesa moldou o Brasil por mais de três séculos:\n\nDESCOBRIMENTO (1500): Pedro Álvares Cabral chegou ao Brasil em 22 de abril de 1500.\n\nPRIMEIRO CICLO ECONÔMICO — PAU-BRASIL (séc. XVI): madeira avermelhada usada como tintura na Europa.\n\nCAPTANIAS HEREDITÁRIAS (1534): D. João III dividiu o Brasil em 15 faixas doadas a nobres (donatários).\n\nGOVERNO GERAL (1549): criado para centralizar a administração. Tomé de Sousa foi o primeiro Governador-Geral.\n\nCICLO DO AÇÚCAR (séc. XVI–XVII): principal riqueza colonial, centrado no Nordeste. Usava trabalho escravo africano.\n\nESCRAVIZAÇÃO: entre 4 e 5 milhões de africanos foram trazidos ao Brasil à força. A escravidão durou até 1888.\n\nCICLO DO OURO (séc. XVIII): descoberta em Minas Gerais deslocou o centro econômico para o Sudeste.\n\nINVASÕES ESTRANGEIRAS: holandeses ocuparam o Nordeste (1630–1654), expulsos na Batalha de Guararapes."
    },
    {
      roomId, topic: "Independência", title: "A Independência do Brasil (1822)",
      body: "A independência foi um processo gradual com vários movimentos anteriores:\n\nMOVIMENTOS PRECURSORES:\n- Inconfidência Mineira (1789): liderada por Tiradentes, foi sufocada. Tiradentes foi enforcado e esquartejado.\n- Conjuração Baiana (1798): liderada pela classe popular, queria república e igualdade.\n\nA FAMÍLIA REAL NO BRASIL:\n- 1808: D. João VI veio ao Brasil fugindo de Napoleão. Abriu os portos e elevou o Brasil a Reino Unido.\n- 1821: D. João VI retornou a Portugal, deixando D. Pedro como regente.\n\nDIA DO FICO (9 jan 1822): D. Pedro se recusou a voltar a Portugal, contrariando as Cortes.\n\nINDEPENDÊNCIA (7 set 1822): às margens do Rio Ipiranga, D. Pedro I proclamou a independência.\n\nJOSÉ BONIFÁCIO: o 'Patriarca da Independência', principal articulador político ao lado de D. Pedro I.\n\nBRASIL IMPÉRIO: D. Pedro I governou até 1831, quando abdicou em favor de seu filho D. Pedro II."
    },
    {
      roomId, topic: "República", title: "A República Brasileira (1889 ao século XX)",
      body: "A República foi proclamada e passou por várias fases:\n\nPROCLAMAÇÃO DA REPÚBLICA (15 nov 1889): Marechal Deodoro da Fonseca depôs o imperador D. Pedro II.\n\nPRIMEIRA REPÚBLICA / REPÚBLICA VELHA (1889–1930):\n- Alternância de poder entre SP (café) e MG (leite): 'República do Café com Leite'.\n- Coronelismo: domínio político local por grandes fazendeiros ('coronéis').\n- Voto de cabresto: eleitores votavam sob pressão dos coronéis.\n\nERA VARGAS (1930–1945):\n- Revolução de 1930 levou Getúlio Vargas ao poder, encerrando a República Velha.\n- 1937: Vargas instaurou o Estado Novo — ditadura com traços fascistas.\n- Criou a CLT (leis trabalhistas) em 1943.\n\nDITADURA MILITAR (1964–1985): golpe militar depôs João Goulart. Anos de repressão, censura e tortura.\n\nREDEMOCRATIZAÇÃO: Constituição de 1988, chamada 'Constituição Cidadã', restabeleceu a democracia."
    },
    {
      roomId, topic: "Guerras Mundiais", title: "As Duas Guerras Mundiais",
      body: "PRIMEIRA GUERRA MUNDIAL (1914–1918):\n- Estopim: assassinato do Arquiduque Francisco Fernando da Áustria em Sarajevo (28 jun 1914).\n- Lados: Tríplice Entente (França, Reino Unido, Rússia) × Potências Centrais (Alemanha, Áustria-Hungria, Turquia).\n- Resultado: derrota das Potências Centrais. Tratado de Versalhes (1919) humilhou a Alemanha.\n\nENTREGUERRAS: crise de 1929 (quebra da Bolsa de NY) gerou desemprego em massa e ascensão de extremismos.\n\nSEGUNDA GUERRA MUNDIAL (1939–1945):\n- Estopim: invasão da Polônia pela Alemanha nazista (1 set 1939).\n- Lados: Aliados (EUA, UK, URSS, França) × Eixo (Alemanha, Itália, Japão).\n- Holocausto: extermínio de 6 milhões de judeus e outros grupos pelo regime nazista.\n- Brasil: enviou a FEB (Força Expedicionária Brasileira) para lutar na Itália em 1944.\n- Fim: rendição da Alemanha (mai 1945) e do Japão após bombas atômicas (ago 1945).\n\nAPÓS A GUERRA: criação da ONU (1945) para manter a paz mundial."
    },
    {
      roomId, topic: "Atualidades", title: "Brasil e Mundo Contemporâneo",
      body: "GUERRA FRIA (1947–1991): disputa ideológica entre EUA (capitalismo) e URSS (socialismo), sem confronto direto.\n\nGLOBALIZAÇÃO: processo de integração econômica, cultural e tecnológica entre países a partir dos anos 1990.\n\nBLOCOS ECONÔMICOS:\n- MERCOSUL (1991): Brasil, Argentina, Paraguai, Uruguai.\n- União Europeia: bloco mais avançado, com moeda única (euro).\n\nBRASIL CONTEMPORÂNEO:\n- Constituição de 1988: direitos fundamentais, saúde, educação e voto para analfabetos.\n- Plano Real (1994): estabilização econômica com nova moeda.\n- Programas sociais: Bolsa Família reduziu a pobreza extrema.\n\nQUESTÕES GLOBAIS ATUAIS:\n- Mudanças climáticas e aquecimento global.\n- Desigualdade social e econômica.\n- Refugiados e migrações internacionais.\n- Pandemia de COVID-19 (iniciada em 2020).\n\nDica: No ENCCEJA, atualidades aparecem relacionadas a temas históricos — conecte os acontecimentos recentes ao passado."
    },
  ];
}

function efGeografiaContent(roomId: number): ContentInput[] {
  return [
    {
      roomId, topic: "Relevo e Clima", title: "Relevo e Clima do Brasil",
      body: "RELEVO BRASILEIRO:\nO Brasil é predominantemente planalto e planícies, sem grandes cordilheiras.\n- Planalto Brasileiro: ocupa a maior parte do interior.\n- Planície Amazônica: área de várzea às margens do Rio Amazonas.\n- Pantanal: maior planície alagada do mundo (MT e MS).\n\nPRINCIPAIS RIOS: Amazonas (maior em volume), São Francisco ('Rio da Integração Nacional'), Paraná, Tocantins.\n\nCLIMAS DO BRASIL:\n- Equatorial: quente e úmido o ano todo. Norte e parte do Centro-Oeste.\n- Tropical: chuvas no verão, seca no inverno. Centro do Brasil.\n- Semiárido: poucas chuvas irregulares. Interior do Nordeste.\n- Subtropical: com estações definidas e geadas no sul. Sul do Brasil.\n\nBIOMAS: Amazônia, Cerrado, Caatinga, Mata Atlântica, Pampa e Pantanal.\n\nDica: O bioma mais ameaçado é a Mata Atlântica, com menos de 15% da cobertura original."
    },
    {
      roomId, topic: "Regiões do Brasil", title: "As 5 Regiões Brasileiras",
      body: "O Brasil é dividido em 5 regiões pelo IBGE:\n\nREGIÃO NORTE:\n- Maior em área, menor em densidade. Bioma: Amazônia.\n- Estados: AM, PA, AC, RO, RR, AP, TO.\n- Economia: extrativismo, turismo ecológico, Zona Franca de Manaus.\n\nREGIÃO NORDESTE:\n- Maior população rural. Problemas: seca, desigualdade.\n- Estados: BA, PE, CE, MA, PI, RN, PB, AL, SE.\n- Turismo, fruticultura irrigada no Semiárido.\n\nREGIÃO CENTRO-OESTE:\n- Cerrado e Pantanal. Capital federal: Brasília (DF).\n- Agronegócio (soja, boi) é a principal atividade.\n\nREGIÃO SUDESTE:\n- Mais populosa e industrializada. PIB mais alto.\n- Estados: SP, RJ, MG, ES. São Paulo é a maior cidade do Brasil.\n\nREGIÃO SUL:\n- Mais desenvolvida. Colonização europeia (alemã, italiana).\n- Estados: PR, SC, RS. Destaque em agropecuária e indústria."
    },
    {
      roomId, topic: "Cartografia", title: "Mapas, Escalas e Orientação",
      body: "MAPA: representação reduzida e plana da superfície terrestre.\n\nELEMENTOS DO MAPA:\n- Título: o que o mapa representa.\n- Escala: relação entre o mapa e a realidade.\n- Legenda: o que cada símbolo significa.\n- Rosa dos ventos: indica os pontos cardeais (N, S, L, O).\n\nESCALA:\n- 1:100.000 → 1 cm no mapa = 100.000 cm (1 km) na realidade.\n- Escala grande: mostra mais detalhes (ex: mapa de cidade).\n- Escala pequena: mostra área maior com menos detalhe (ex: mapa do mundo).\n\nORIENTAÇÃO:\n- Pontos cardeais: Norte, Sul, Leste, Oeste.\n- Pontos colaterais: NE, NO, SE, SO.\n- Bússola: aponta para o Norte magnético.\n\nCOORDENADAS GEOGRÁFICAS:\n- Latitude: distância em graus ao Equador (Norte/Sul).\n- Longitude: distância ao Meridiano de Greenwich (Leste/Oeste).\n\nDica: O Brasil fica no hemisfério Sul (latitude negativa) e Ocidental (longitude negativa)."
    },
    {
      roomId, topic: "População", title: "A População Brasileira",
      body: "COMPOSIÇÃO ÉTNICA: o Brasil é um dos países mais diversos do mundo.\n- Brancos, pardos, pretos, amarelos e indígenas — categorias do IBGE.\n- Miscigenação é característica histórica do Brasil.\n\nDISTRIBUIÇÃO: a população é muito concentrada no litoral e no Sudeste.\n\nURBANIZAÇÃO: mais de 85% dos brasileiros vivem em cidades (área urbana).\n- Processo acelerado de urbanização na segunda metade do séc. XX, gerou megalópoles.\n- São Paulo: maior cidade do Brasil e uma das maiores do mundo (~12 milhões).\n\nPROBLEMAS URBANOS:\n- Favelização, violência, trânsito, falta de saneamento.\n\nPROBLEMAS RURAIS:\n- Concentração de terras (latifúndio), êxodo rural, conflitos agrários.\n\nINDIGENAS: cerca de 305 etnias e 274 línguas no Brasil. Demarcação de terras é direito constitucional.\n\nIMIGRAÇÃO: no séc. XX, italianos e alemães no Sul; japoneses em SP. Hoje, venezuelanos e haitianos."
    },
    {
      roomId, topic: "Globalização", title: "Globalização e o Brasil no Mundo",
      body: "GLOBALIZAÇÃO: processo de integração mundial em aspectos econômicos, culturais, tecnológicos e políticos. Acelerou-se a partir dos anos 1990 com a internet.\n\nASPECTOS POSITIVOS:\n- Troca de tecnologias e conhecimentos.\n- Acesso a produtos e informações de todo o mundo.\n- Crescimento do comércio internacional.\n\nASPECTOS NEGATIVOS:\n- Aumento da desigualdade entre países ricos e pobres.\n- Ameaça às culturas locais (homogeneização cultural).\n- Crises financeiras se propagam rapidamente.\n\nBRASIL NA GLOBALIZAÇÃO:\n- Exporta: soja, minério de ferro, petróleo, carne bovina.\n- Importa: máquinas, equipamentos eletrônicos, produtos químicos.\n- Faz parte do BRICS (Brasil, Rússia, Índia, China, África do Sul): grupo de economias emergentes.\n\nORGANIZAÇÕES INTERNACIONAIS:\n- ONU: paz e direitos humanos.\n- FMI: estabilidade financeira.\n- OMC: regulação do comércio mundial.\n- OMS: saúde global.\n\nDica: O Brasil tem uma das maiores economias do mundo mas ainda convive com alta desigualdade interna."
    },
  ];
}

function emPortuguesContent(roomId: number): ContentInput[] {
  return [
    {
      roomId, topic: "Literatura Brasileira", title: "Principais Escolas Literárias Brasileiras",
      body: "A literatura brasileira reflete a história do país:\n\nBAROCO (séc. XVII): estilo rebuscado, conflito entre o sagrado e o mundano. Ex: Gregório de Matos, Padre Antônio Vieira.\n\nARCADISMO (séc. XVIII): retorno à simplicidade, temas bucólicos, razão. Ex: Tomás Antônio Gonzaga (Marília de Dirceu).\n\nROMANTISMO (séc. XIX): sentimento, amor, natureza, nacionalismo. Ex: José de Alencar (O Guarani), Castro Alves (poesia abolicionista).\n\nREALISMO / NATURALISMO (fins séc. XIX): crítica social, objetividade. Ex: Machado de Assis (Dom Casmurro), Aluísio Azevedo (O Cortiço).\n\nPARNASIANISMO (fins séc. XIX): poesia perfeita formalmente, temática greco-latina. Ex: Olavo Bilac.\n\nSIMBOLISMO: subjetividade, misticismo. Ex: Cruz e Sousa.\n\nMODERNISMO (séc. XX): ruptura com o passado, valorização do popular. Ex: Semana de Arte Moderna (1922), Oswald de Andrade, Carlos Drummond de Andrade, Clarice Lispector.\n\nDica: No ENCCEJA, são mais cobrados Machado de Assis, Carlos Drummond e a Semana de 22."
    },
    {
      roomId, topic: "Gramática Normativa", title: "Concordância e Regência",
      body: "CONCORDÂNCIA VERBAL: o verbo concorda em número e pessoa com o sujeito.\n- Sujeito simples singular → verbo singular: O aluno estudou.\n- Sujeito simples plural → verbo plural: Os alunos estudaram.\n- Sujeito composto → verbo plural: João e Maria chegaram.\n\nCASOS ESPECIAIS:\n- Sujeito coletivo → verbo singular: A turma chegou.\n- Pronome 'SE' indeterminador: Vende-se casa. Alugam-se apartamentos.\n\nCONCORDÂNCIA NOMINAL: adjetivos, artigos e pronomes concordam com o substantivo.\n- A menina estudiosa. Os meninos estudiosos.\n\nREGÊNCIA VERBAL: relação entre o verbo e seus complementos.\n- Verbos que pedem preposição 'a': obedecer a, assistir a (= ver), aspirar a.\n- Verbos que pedem preposição 'em': insistir em, consistir em.\n- Verbos que pedem preposição 'de': gostar de, necessitar de, depender de.\n\nCRASE (À): ocorre quando o 'a' preposição + 'a' artigo feminino se fundem.\n- Correto: Fui à escola (a escola = artigo). Fui a Pedro (nome próprio, sem crase).\n- Nunca antes de verbo ou palavra masculina sem 'a' artigo."
    },
    {
      roomId, topic: "Análise Sintática", title: "Sujeito, Predicado e Complementos",
      body: "A análise sintática estuda as funções das palavras na oração:\n\nSUJEITO: quem pratica ou recebe a ação do verbo.\n- Simples: um núcleo. Ex: O professor explicou.\n- Composto: dois ou mais núcleos. Ex: Pedro e Ana viajaram.\n- Oculto (elíptico): não aparece, mas é identificável. Ex: Estudei muito (eu).\n- Indeterminado: não identificável. Ex: Precisam de voluntários.\n\nPREDICADO: tudo o que se fala sobre o sujeito.\n- Verbal: núcleo é verbo de ação. Ex: Ela correu.\n- Nominal: núcleo é nome (adjetivo/substantivo). Ex: O dia está bonito.\n- Verbo-nominal: dois núcleos. Ex: Ela chegou cansada.\n\nCOMPLEMENTOS VERBAIS:\n- Objeto direto (OD): sem preposição. Ex: Comprei um livro.\n- Objeto indireto (OI): com preposição. Ex: Gosto de livros.\n\nADJUNTO ADVERBIAL: circunstância da ação (tempo, lugar, modo). Ex: Chegou ontem.\n\nAPOSTO: explica ou desenvolve outro termo. Ex: João, meu amigo, chegou."
    },
    {
      roomId, topic: "Figuras de Linguagem", title: "Principais Figuras de Linguagem",
      body: "Figuras de linguagem são recursos estilísticos para tornar o texto mais expressivo:\n\nMETÁFORA: comparação implícita (sem 'como'). Ex: A vida é uma viagem.\n\nCOMPARAÇÃO (Símile): comparação explícita com 'como', 'tal qual'. Ex: Trabalha como uma formiga.\n\nHIPÉRBOLE: exagero para enfatizar. Ex: Estou morrendo de fome.\n\nIRONIA: dizer o contrário do que se quer expressar. Ex: 'Que trabalho impecável!' (quando é ruim).\n\nANTÍTESE: oposição de ideias. Ex: O amor e o ódio se confundem.\n\nPERSONIFICAÇÃO (Prosopopeia): atribuir características humanas a coisas. Ex: O vento sussurrou segredos.\n\nEUFEMISMO: suavizar algo desagradável. Ex: Ele passou desta para a melhor (= morreu).\n\nALITERAÇÃO: repetição de consoantes. Ex: 'O rato roeu a roupa do rei'.\n\nASSONÂNCIA: repetição de vogais. Ex: 'Sou a voz do amor amado'.\n\nELIPSE: omissão de palavra que se subentende. Ex: Na quinta, futebol (= na quinta-feira, jogo futebol).\n\nDica: Em questões sobre figuras de linguagem, identifique o recurso pelo efeito que causa no texto."
    },
    {
      roomId, topic: "Redação", title: "Escrevendo uma Boa Redação no ENCCEJA",
      body: "O ENCCEJA exige um texto dissertativo-argumentativo de 20 a 30 linhas.\n\nESTRUTURA BÁSICA:\n1. INTRODUÇÃO (1 parágrafo): apresente o tema com uma tese clara.\n2. DESENVOLVIMENTO (2 parágrafos): apresente argumentos e exemplos que defendam sua tese.\n3. CONCLUSÃO (1 parágrafo): retome a tese e proponha uma solução ou reflexão final.\n\nCRITÉRIOS DE AVALIAÇÃO:\n- Domínio da norma culta (ortografia, pontuação, concordância).\n- Compreensão do tema proposto.\n- Argumentação consistente.\n- Coesão e coerência (texto bem conectado e lógico).\n- Proposta de intervenção.\n\nDICAS:\n- Leia a proposta com atenção e grifle as palavras-chave.\n- Planeje antes de escrever: lista de argumentos.\n- Use conectivos para ligar as ideias (portanto, no entanto, além disso).\n- Evite linguagem coloquial e gírias.\n- Releia o texto antes de entregar.\n\nCLIXÊS A EVITAR: 'Desde os primórdios...', 'Nos dias atuais...' — inicie com uma frase original."
    },
  ];
}

function emMatematicaContent(roomId: number): ContentInput[] {
  return [
    {
      roomId, topic: "Funções", title: "Funções do 1º e 2º Grau",
      body: "FUNÇÃO: é uma relação em que cada elemento do domínio corresponde a exatamente um elemento do contradomínio. f: A → B.\n\nFUNÇÃO DO 1º GRAU (linear): f(x) = ax + b\n- Gráfico: reta.\n- a > 0: reta crescente; a < 0: reta decrescente.\n- Raiz (zero): x = −b/a\n\nFUNÇÃO DO 2º GRAU (quadrática): f(x) = ax² + bx + c (a ≠ 0)\n- Gráfico: parábola.\n- a > 0: parábola com concavidade para cima (mínimo).\n- a < 0: parábola com concavidade para baixo (máximo).\n\nFÓRMULA DE BHASKARA:\nΔ = b² − 4ac\nx = (−b ± √Δ) / 2a\n\n- Δ > 0: duas raízes reais diferentes.\n- Δ = 0: raízes iguais (uma raiz real).\n- Δ < 0: sem raízes reais.\n\nVÉRTICE DA PARÁBOLA: Xv = −b/2a; Yv = −Δ/4a\n\nDica: Em problemas de área máxima ou mínima (como dimensionar uma cerca), use o vértice da parábola."
    },
    {
      roomId, topic: "Geometria Analítica", title: "Geometria Analítica Essencial",
      body: "Geometria Analítica estuda figuras usando coordenadas no plano cartesiano.\n\nDISTÂNCIA ENTRE DOIS PONTOS A(x₁,y₁) e B(x₂,y₂):\nd = √[(x₂−x₁)² + (y₂−y₁)²]\n\nPONTO MÉDIO entre A e B:\nM = ((x₁+x₂)/2, (y₁+y₂)/2)\n\nEQUAÇÃO DA RETA: y = ax + b ou ax + by + c = 0\n- a = coeficiente angular (inclinação da reta)\n- Retas paralelas: mesmos coeficientes angulares.\n- Retas perpendiculares: produto dos coeficientes angulares = −1.\n\nCÍRCULO com centro C(a,b) e raio r:\n(x−a)² + (y−b)² = r²\n\nEQUAÇÃO GERAL: x² + y² + Dx + Ey + F = 0\n- Centro: C(−D/2, −E/2)\n- r = √[(D/2)² + (E/2)² − F]\n\nDica: Sempre identifique o tipo de objeto geométrico (reta, círculo, parábola) antes de aplicar a fórmula."
    },
    {
      roomId, topic: "Trigonometria", title: "Trigonometria no Triângulo Retângulo",
      body: "No triângulo retângulo, as razões trigonométricas relacionam os lados e os ângulos:\n\nSENO: sen(θ) = cateto oposto / hipotenusa\nCOSSENO: cos(θ) = cateto adjacente / hipotenusa\nTANGENTE: tan(θ) = cateto oposto / cateto adjacente\n\nDica mnemônica: SOH-CAH-TOA\n\nVALORES NOTÁVEIS:\n- sen 30° = 1/2; cos 30° = √3/2; tan 30° = √3/3\n- sen 45° = √2/2; cos 45° = √2/2; tan 45° = 1\n- sen 60° = √3/2; cos 60° = 1/2; tan 60° = √3\n- sen 90° = 1; cos 90° = 0\n\nIDENTIDADE FUNDAMENTAL: sen²θ + cos²θ = 1\n\nLEI DOS SENOS: a/sen A = b/sen B = c/sen C\nLEI DOS COSSENOS: a² = b² + c² − 2bc·cos A\n\nAplicações: cálculo de alturas de prédios, distâncias inacessíveis, navegação."
    },
    {
      roomId, topic: "Probabilidade", title: "Probabilidade e Análise Combinatória",
      body: "PROBABILIDADE: mede a chance de um evento ocorrer.\nP(A) = número de casos favoráveis / número de casos possíveis\n0 ≤ P(A) ≤ 1; P(evento impossível) = 0; P(evento certo) = 1.\n\nEx: lançar um dado → P(tirar 3) = 1/6 ≈ 16,7%\n\nANÁLISE COMBINATÓRIA:\n\nFATORIAL: n! = n × (n−1) × ... × 1\nEx: 5! = 5×4×3×2×1 = 120\n\nARRANJO (ordem importa): A(n,p) = n! / (n−p)!\nEx: Quantas senhas de 2 dígitos distintos de {1,2,3}? A(3,2) = 3!/1! = 6\n\nCOMBINAÇÃO (ordem NÃO importa): C(n,p) = n! / [p! × (n−p)!]\nEx: Quantas comissões de 2 membros de {A,B,C}? C(3,2) = 3!/(2!×1!) = 3\n\nPRINCÍPIO MULTIPLICATIVO: se uma tarefa tem m e depois n escolhas → m × n possibilidades.\n\nDica: O segredo é identificar se a ordem importa (arranjo/permutação) ou não (combinação)."
    },
    {
      roomId, topic: "Progressões", title: "Progressão Aritmética e Geométrica",
      body: "PROGRESSÃO ARITMÉTICA (PA): sequência onde a diferença entre termos consecutivos é constante (razão r).\n\nEx: 2, 5, 8, 11, 14 → r = 3\n\nTermo geral: aₙ = a₁ + (n−1) × r\nSoma de n termos: Sₙ = n × (a₁ + aₙ) / 2\n\nEx: Soma dos primeiros 10 termos de 1, 3, 5... (r=2):\n- a₁₀ = 1 + (10−1)×2 = 19\n- S₁₀ = 10 × (1+19)/2 = 100\n\nPROGRESSÃO GEOMÉTRICA (PG): sequência onde o quociente entre termos consecutivos é constante (razão q).\n\nEx: 3, 6, 12, 24, 48 → q = 2\n\nTermo geral: aₙ = a₁ × q^(n−1)\nSoma de n termos (q ≠ 1): Sₙ = a₁ × (qⁿ − 1) / (q − 1)\n\nAplicações: juros compostos são uma PG (q = 1 + taxa).\n\nEx: R$1.000 a 10% ao mês por 3 meses:\na₄ = 1000 × 1,1³ = 1.331\n\nDica: PA em problemas de sequências simples; PG em problemas de juros e crescimento exponencial."
    },
  ];
}

function emFisicaContent(roomId: number): ContentInput[] {
  return [
    {
      roomId, topic: "Cinemática", title: "Movimento e Cinemática",
      body: "Cinemática estuda o movimento sem analisar suas causas.\n\nCONCEITOS BÁSICOS:\n- Posição: onde o objeto está no referencial.\n- Deslocamento (Δs): variação de posição = posição final − posição inicial.\n- Velocidade escalar média: vm = Δs/Δt (m/s)\n- Aceleração média: a = Δv/Δt (m/s²)\n\nMOVIMENTO UNIFORME (MU): velocidade constante, aceleração = 0.\n- Equação: s = s₀ + v × t\n\nMOVIMENTO UNIFORMEMENTE VARIADO (MUV): aceleração constante.\n- Equação de Torricelli: v² = v₀² + 2aΔs\n- Equação temporal: v = v₀ + at\n- Equação de posição: s = s₀ + v₀t + at²/2\n\nQUEDA LIVRE: MUV com a = g ≈ 10 m/s², v₀ = 0.\n\nLANÇAMENTO HORIZONTAL: combinação de MU (horizontal) e queda livre (vertical).\n\nDica: Identifique o tipo de movimento antes de escolher a equação. Cuide das unidades (converta km/h para m/s dividindo por 3,6)."
    },
    {
      roomId, topic: "Dinâmica", title: "As Leis de Newton e Forças",
      body: "DINÂMICA estuda as causas do movimento (as forças).\n\n1ª LEI DE NEWTON (Inércia): um corpo em repouso fica em repouso, e em movimento retilíneo uniforme continua assim, a menos que uma força resultante atue sobre ele.\n\n2ª LEI DE NEWTON: F = m × a\n- F: força resultante (N), m: massa (kg), a: aceleração (m/s²).\n- Ex: massa 5 kg, aceleração 2 m/s² → F = 10 N.\n\n3ª LEI DE NEWTON (Ação e Reação): toda ação gera uma reação de mesma intensidade e direção, mas sentido oposto, em corpos diferentes.\n- Ex: ao chutar uma bola, a bola empurra o pé de volta.\n\nFORÇAS IMPORTANTES:\n- Peso: P = m × g (g ≈ 10 m/s²)\n- Normal: força perpendicular à superfície.\n- Atrito: opõe-se ao movimento.\n- Tração: força de puxar.\n\nPLANO INCLINADO: decompõe o peso em componentes paralela e perpendicular ao plano.\n\nDica: Sempre faça o diagrama de forças (diagrama de corpo livre) antes de aplicar F = ma."
    },
    {
      roomId, topic: "Termodinâmica", title: "Termologia e as Leis da Termodinâmica",
      body: "TEMPERATURA: mede o grau de agitação das moléculas.\n- Celsius (°C): gelo = 0°C, vapor = 100°C.\n- Kelvin (K): K = C + 273 (zero absoluto: −273°C).\n- Fahrenheit (°F): F = (C × 9/5) + 32.\n\nCALOR: energia transferida entre corpos por diferença de temperatura.\nQ = m × c × ΔT (c = calor específico, ΔT = variação de temperatura)\n\nCALOR LATENTE (mudança de estado): Q = m × L (sem variação de temperatura)\n\nEQUILÍBRIO TÉRMICO: corpos em contato trocam calor até atingir a mesma temperatura.\n\nAS 3 LEIS DA TERMODINÂMICA:\n1ª Lei: A variação de energia interna = calor absorvido − trabalho realizado. (Conservação de energia)\n2ª Lei: O calor flui espontaneamente do corpo mais quente para o mais frio. (Entropia sempre aumenta)\n\nMÁQUINAS TÉRMICAS: convertem calor em trabalho. Eficiência = W/Q × 100%.\nMáquina de Carnot: máxima eficiência teórica.\n\nDica: Na 2ª Lei, lembre que não existe máquina 100% eficiente — sempre há perda de calor."
    },
    {
      roomId, topic: "Eletricidade", title: "Eletricidade: Circuitos e Leis",
      body: "CARGAS ELÉTRICAS: positiva (+) e negativa (−). Cargas iguais se repelem; opostas se atraem.\n\nCORRENTE ELÉTRICA (I): fluxo de cargas por tempo. I = Q/t. Unidade: Ampère (A).\n\nTENSÃO ELÉTRICA (U ou V): diferença de potencial que impulsiona a corrente. Unidade: Volt (V).\n\nRESISTÊNCIA (R): oposição ao fluxo de corrente. Unidade: Ohm (Ω).\n\nLEI DE OHM: U = R × I\nEx: R = 10Ω, I = 2A → U = 20V.\n\nCIRCUITOS:\n- Série: mesma corrente em todos, tensões se somam. Rₜ = R₁ + R₂ + ...\n- Paralelo: mesma tensão em todos, correntes se somam. 1/Rₜ = 1/R₁ + 1/R₂\n\nPOTÊNCIA ELÉTRICA: P = U × I = R × I² = U²/R. Unidade: Watt (W).\nEx: Lâmpada 100W em 4h → E = P × t = 400 Wh = 0,4 kWh.\n\nEFEITO JOULE: transformação de energia elétrica em calor. Responsável pelo aquecimento de fios e chuveiro elétrico.\n\nDica: Calcule a conta de energia usando E (kWh) = P (kW) × t (h)."
    },
    {
      roomId, topic: "Óptica", title: "Óptica: Luz, Reflexão e Refração",
      body: "Óptica estuda a natureza e o comportamento da luz.\n\nLUZ:\n- Viaja em linha reta no vácuo (300.000 km/s).\n- É uma onda eletromagnética.\n- Visível: comprimentos de onda entre violeta (380nm) e vermelho (780nm).\n\nECLIPSE: formação de sombra de um astro sobre outro (eclipses solar e lunar).\n\nREFLEXÃO: a luz volta ao meio de origem ao atingir uma superfície.\n- Lei: ângulo de incidência = ângulo de reflexão.\n- Espelho plano: imagem virtual, direita e do mesmo tamanho.\n\nREFRAÇÃO: mudança de velocidade e direção da luz ao mudar de meio.\n- Lei de Snell: n₁ × sen θ₁ = n₂ × sen θ₂\n- Índice de refração: n = c/v (c = velocidade no vácuo, v = velocidade no meio).\n\nLENTES:\n- Convergentes (mais grossas no centro): concentram a luz. Usadas em óculos para hipermetropia.\n- Divergentes (mais finas no centro): espalham a luz. Usadas em óculos para miopia.\n\nEQUAÇÃO DE GAUSS: 1/f = 1/p + 1/p' (f: focal, p: objeto, p': imagem).\nAumentador: A = p'/p."
    },
  ];
}

function emQuimicaContent(roomId: number): ContentInput[] {
  return [
    {
      roomId, topic: "Tabela Periódica", title: "A Tabela Periódica dos Elementos",
      body: "A Tabela Periódica organiza os 118 elementos químicos conhecidos:\n\nORGANIZAÇÃO:\n- Períodos (linhas horizontais): 7 períodos; conforme se avança, aumenta o número de camadas eletrônicas.\n- Grupos/Famílias (colunas verticais): elementos com mesma configuração eletrônica na última camada e propriedades semelhantes.\n\nPROPRIEDADES PERIÓDICAS (tendências):\n- Raio atômico: aumenta de cima para baixo e da direita para a esquerda.\n- Eletronegatividade: aumenta de baixo para cima e da esquerda para a direita. (Maior: Flúor)\n- Energia de ionização: aumenta de baixo para cima e da esquerda para a direita.\n\nFAMÍLIAS IMPORTANTES:\n- Grupo 1 (Metais Alcalinos): Li, Na, K — muito reativos, 1 elétron externo.\n- Grupo 2 (Metais Alcalino-Terrosos): Be, Mg, Ca — 2 elétrons externos.\n- Grupo 17 (Halogênios): F, Cl, Br — muito reativos, 7 elétrons externos.\n- Grupo 18 (Gases Nobres): He, Ne, Ar — camada completa, pouco reativos.\n\nDica: Lembre que número atômico (Z) = número de prótons."
    },
    {
      roomId, topic: "Ligações Químicas", title: "Tipos de Ligações Químicas",
      body: "Ligações químicas unem átomos para formar compostos estáveis (regra do octeto):\n\nLIGAÇÃO IÔNICA:\n- Ocorre entre metal e não-metal.\n- Transferência de elétrons → formação de íons.\n- Ex: NaCl (Na cede 1e⁻ ao Cl; Na⁺ + Cl⁻).\n- Propriedades: alto ponto de fusão, conduz eletricidade fundido ou dissolvido, frágil.\n\nLIGAÇÃO COVALENTE:\n- Ocorre entre não-metais.\n- Compartilhamento de pares de elétrons.\n- Apolar: átomos iguais ou diferença de eletronegatividade ≈ 0. Ex: H₂, O₂, Cl₂.\n- Polar: átomos diferentes com diferença de eletronegatividade. Ex: HCl, H₂O.\n\nLIGAÇÃO METÁLICA:\n- Entre átomos metálicos.\n- 'Mar de elétrons' em torno de cátions metálicos.\n- Explica ductilidade, maleabilidade e condutividade.\n\nFORÇAS INTERMOLECULARES (das mais fracas às mais fortes):\n1. Van der Waals (forças de dispersão)\n2. Dipolo-dipolo\n3. Pontes de hidrogênio (H ligado a N, O ou F)\n\nDica: A polaridade da molécula é determinada pela geometria e pelas ligações polares."
    },
    {
      roomId, topic: "Estequiometria", title: "Estequiometria: Cálculos Químicos",
      body: "Estequiometria usa a Lei de Lavoisier ('nada se cria, nada se perde') para calcular quantidades nas reações.\n\nCONCEITOS BÁSICOS:\n- Massa molar (M): massa em gramas de 1 mol de substância. Ex: H₂O → M = 18 g/mol.\n- Número de Avogadro: Nₐ = 6,02 × 10²³ partículas/mol.\n- Número de mols: n = m/M (m em gramas).\n\nEQUAÇÃO BALANCEADA: a soma das massas dos reagentes = soma das massas dos produtos.\nEx: 2H₂ + O₂ → 2H₂O (coeficientes: 2, 1, 2)\n\nPASSOS PARA RESOLVER:\n1. Escreva e balance a equação.\n2. Identifique a quantidade dada.\n3. Converta para mols usando a massa molar.\n4. Use os coeficientes para relacionar as substâncias.\n5. Converta de volta para gramas ou litros se necessário.\n\nGÁS (CNTP): 1 mol ocupa 22,4 L.\n\nCONCENTRAÇÃO MOLAR: C = n/V (n em mol, V em litros).\nEx: 2 mol em 500 mL = 2/0,5 = 4 mol/L."
    },
    {
      roomId, topic: "Química Orgânica", title: "Compostos Orgânicos e Funções",
      body: "Química Orgânica estuda compostos que contêm carbono (exceto CO₂, CO, carbonatos).\n\nCARBONO: tetravalente (4 ligações), forma longas cadeias e anéis.\n\nHIDROCARBONETOS (só C e H):\n- Alcanos (saturados, só ligações simples): CₙH₂ₙ₊₂. Ex: metano (CH₄), etano (C₂H₆).\n- Alcenos (uma dupla ligação): CₙH₂ₙ. Ex: eteno (C₂H₄).\n- Alcinos (uma tripla ligação): CₙH₂ₙ₋₂.\n- Benzeno (aromático): C₆H₆, anel hexagonal com ligações alternadas.\n\nFUNÇÕES ORGÂNICAS OXIGENADAS:\n- Álcoois (−OH): metanol (CH₃OH), etanol (C₂H₅OH).\n- Ácidos carboxílicos (−COOH): ácido acético (CH₃COOH = vinagre).\n- Ésteres (−COO−): aromas, sabões. Formados por ácido + álcool.\n- Aldeídos (−CHO) e Cetonas (C=O interno).\n\nFUNÇÕES NITROGENADAS:\n- Aminas (−NH₂): odor forte, ex: putrescina, amônia.\n\nISOMERIA: mesma fórmula molecular, estruturas diferentes → propriedades diferentes.\n\nDica: Identifique o grupo funcional para determinar a função orgânica."
    },
    {
      roomId, topic: "Reações Químicas", title: "Tipos de Reações Químicas",
      body: "Reações químicas transformam reagentes em produtos com propriedades diferentes.\n\nTIPOS DE REAÇÕES INORGÂNICAS:\n1. SÍNTESE (combinação): A + B → AB. Ex: 2H₂ + O₂ → 2H₂O\n2. ANÁLISE (decomposição): AB → A + B. Ex: 2H₂O → 2H₂ + O₂ (eletrólise)\n3. DESLOCAMENTO (simples troca): A + BC → AC + B. Ex: Fe + CuSO₄ → FeSO₄ + Cu\n4. DUPLA TROCA: AB + CD → AD + CB. Ex: HCl + NaOH → NaCl + H₂O (neutralização)\n\nREAÇÕES ESPECIAIS:\n- Combustão: combustível + O₂ → CO₂ + H₂O + energia. Ex: queima de gasolina.\n- Neutralização: ácido + base → sal + água. pH resultante ≈ 7.\n- Oxirredução (redox): transferência de elétrons. Um oxida (perde e⁻), outro reduz (ganha e⁻).\n\nVELOCIDADE DAS REAÇÕES (aumentada por):\n- Maior temperatura\n- Maior concentração dos reagentes\n- Maior superfície de contato\n- Uso de catalisador\n\nEQUILÍBRIO QUÍMICO: a reação direta e inversa ocorrem na mesma velocidade. Princípio de Le Chatelier: o equilíbrio se desloca para compensar perturbações."
    },
  ];
}

function emBiologiaContent(roomId: number): ContentInput[] {
  return [
    {
      roomId, topic: "Citologia", title: "A Célula: Estrutura e Organelas",
      body: "A célula é a unidade básica da vida. Existem dois tipos principais:\n\nCÉLULA PROCARIÓTICA: sem núcleo delimitado por membrana. Ex: bactérias e arqueas.\n\nCÉLULA EUCARIÓTICA: com núcleo definido e organelas. Ex: plantas, animais, fungos.\n\nPRINCIPAIS ORGANELAS E FUNÇÕES:\n- Núcleo: contém o DNA; controla as atividades celulares.\n- Ribossomo: síntese de proteínas (presente em todos os tipos de célula).\n- Mitocôndria: respiração celular aeróbia → produção de ATP (energia).\n- Retículo Endoplasmático Rugoso: síntese e transporte de proteínas.\n- Retículo Endoplasmático Liso: síntese de lipídios e detoxificação.\n- Complexo de Golgi: processamento e empacotamento de proteínas.\n- Lisossomo: digestão intracelular (só em células animais).\n- Cloroplasto: fotossíntese (só em células vegetais).\n- Vacúolo: armazenamento (grande nas plantas).\n\nMEMBRANA PLASMÁTICA: bicamada lipídica com proteínas. Controla o transporte:\n- Difusão simples: do maior para menor concentração, sem gasto de energia.\n- Osmose: difusão da água.\n- Transporte ativo: contra o gradiente, com gasto de ATP."
    },
    {
      roomId, topic: "Genética", title: "Genética: Hereditariedade e DNA",
      body: "Genética estuda como características são transmitidas de pais para filhos.\n\nCONCEITOS BÁSICOS:\n- DNA: molécula que carrega a informação genética, em dupla hélice (bases A-T, G-C).\n- Gene: segmento de DNA que codifica uma proteína.\n- Cromossomo: DNA condensado + proteínas (histonas). Humanos: 46 cromossomos (23 pares).\n- Alelos: versões diferentes do mesmo gene (dominante e recessivo).\n- Genótipo: conjunto dos genes (AA, Aa, aa).\n- Fenótipo: características observáveis resultantes do genótipo + ambiente.\n\nLEIS DE MENDEL:\n1ª Lei (Segregação): em cada indivíduo, os alelos se separam na formação dos gametas.\n2ª Lei (Independência): alelos de genes diferentes se segregam de forma independente.\n\nCROSSING DE MENDEL com ervilhas:\n- Verde (V) dominante sobre amarelo (v).\n- Vv × Vv → 1VV:2Vv:1vv → 3 verdes: 1 amarela (3:1).\n\nHERANÇA LIGADA AO SEXO: genes no cromossomo X. Homens (XY) expressam genes recessivos mais facilmente. Ex: daltonismo, hemofilia.\n\nMUTAÇÕES: alterações no DNA. Podem ser espontâneas ou induzidas (radiação, substâncias mutagênicas)."
    },
    {
      roomId, topic: "Ecologia", title: "Ecologia: Relações e Ciclos",
      body: "NÍVEIS DE ORGANIZAÇÃO ECOLÓGICA:\nIndivíduo → População → Comunidade → Ecossistema → Biosfera\n\nFLUXO DE ENERGIA NAS CADEIAS ALIMENTARES:\n- A energia flui em uma só direção: do Sol → produtores → consumidores.\n- Apenas ~10% da energia passa de um nível trófico para o próximo (perdas por calor).\n- Por isso, quanto mais curta a cadeia alimentar, mais eficiente é o aproveitamento.\n\nCICLOS BIOGEOQUÍMICOS:\n- Ciclo do carbono: CO₂ → fotossíntese → matéria orgânica → respiração/decomposição → CO₂.\n- Ciclo do nitrogênio: N₂ → fixação por bactérias → nitratos → plantas → animais → decomposição → N₂.\n- Ciclo da água: evaporação → condensação → precipitação → infiltração/escoamento.\n\nBIOMAS BRASILEIROS:\n- Amazônia: maior biodiversidade do planeta, ameaçada pelo desmatamento.\n- Cerrado: segundo maior bioma, 'berço das águas' do Brasil.\n- Caatinga: único bioma exclusivamente brasileiro, semiárido.\n- Pantanal: maior área alagada do mundo.\n- Mata Atlântica: < 15% da cobertura original, hotspot de biodiversidade.\n\nPROBLEMAS AMBIENTAIS: efeito estufa, destruição da camada de ozônio, chuva ácida, poluição de rios."
    },
    {
      roomId, topic: "Evolução", title: "Teorias da Evolução",
      body: "LAMARCK (1809) — Teoria do uso e desuso:\n- Órgãos muito usados se desenvolvem; os não usados atrofiam.\n- Características adquiridas são herdadas pelos filhos.\n- Hoje: descartada — caracteres adquiridos não são hereditários.\n\nDARWIN (1859) — Seleção Natural (A Origem das Espécies):\n1. Variabilidade: indivíduos da mesma espécie são diferentes.\n2. Superprodução de descendentes: mais filhos do que o ambiente suporta.\n3. Luta pela sobrevivência: competição por recursos.\n4. Seleção natural: os mais adaptados sobrevivem e reproduzem mais.\n5. Herança: as características favoráveis são passadas aos filhos.\n\nNEODARWINISMO (síntese moderna): une Darwin + Genética. A variação genética (mutações + recombinação) alimenta a seleção natural.\n\nEVIDÊNCIAS DA EVOLUÇÃO:\n- Fósseis: registro histórico da vida.\n- Anatomia comparada: órgãos homólogos (mesma origem, função diferente) e análogos (mesma função, origem diferente).\n- Embriologia: embriões de espécies diferentes são parecidos nas fases iniciais.\n- Bioquímica: DNA semelhante entre espécies com ancestral comum.\n\nESPECIAÇÃO: isolamento de populações + seleção diferente → novas espécies."
    },
    {
      roomId, topic: "Botânica e Zoologia", title: "Reinos Vegetal e Animal",
      body: "BOTÂNICA — Classificação das plantas (Reino Plantae):\n\nBRIÓFITAS: mais primitivas, sem tecido vascular, dependem de água para reprodução. Ex: musgos.\nPTERIDÓFITAS: possuem tecido vascular (xilema e floema), sem sementes. Ex: samambaias.\nGIMNOSPERMAS: possuem sementes nuas (sem fruto). Ex: pinheiro, sequoia.\nANGIOSPERMAS: possuem flores e sementes dentro de frutos — as mais evoluídas. Ex: árvores frutíferas, gramíneas.\n\nTECIDOS VEGETAIS: meristemas (crescimento), parênquima (reserva), esclerênquima (sustentação), xilema (água), floema (açúcares).\n\nZOOLOGIA — Classificação dos animais (Reino Animalia):\n\nINVERTEBRADOS: sem coluna vertebral.\n- Poríferos: esponjas\n- Cnidários: águas-vivas, corais\n- Platelmintes: platelmintos (tênia, planária)\n- Nematoides: lombriga, filárias\n- Anelídeos: minhoca\n- Moluscos: caramujo, lula, polvos\n- Artrópodes: insetos, aranhas, caranguejos\n- Equinodermos: estrelas-do-mar\n\nVERTEBRADOS: com coluna vertebral.\n- Peixes, Anfíbios, Répteis, Aves, Mamíferos.\n\nDica: A complexidade dos seres vivos aumentou ao longo da evolução — de simples para mais complexo."
    },
  ];
}

function emHistoriaContent(roomId: number): ContentInput[] {
  return [
    {
      roomId, topic: "Imperialismo", title: "Imperialismo e Colonialismo no século XIX",
      body: "O imperialismo foi a expansão das potências europeias sobre a África, Ásia e Oceania no século XIX.\n\nMOTIVAÇÕES:\n- Econômicas: busca de matérias-primas e mercados consumidores para as indústrias.\n- Políticas: prestígio nacional e poder geopolítico.\n- Ideológicas: teoria da 'missão civilizatória' do homem branco (racismo científico).\n\nCONFERÊNCIA DE BERLIM (1884–1885): potências europeias dividiram a África sem considerar etnias e culturas locais. Gerou conflitos que persistem até hoje.\n\nIMPERIALISMO NA ÁSIA:\n- China: guerra do ópio, Tratados Desiguais.\n- Índia: colônia britânica ('joia da coroa').\n- Japão: Meiji (1868) — modernizou-se para evitar ser colonizado.\n\nCONSEQUÊNCIAS:\n- Exploração de recursos naturais e trabalho local.\n- Desestruturação de culturas tradicionais.\n- Rivalidades entre potências que contribuíram para a 1ª Guerra Mundial.\n- Movimentos de independência no século XX."
    },
    {
      roomId, topic: "Revoluções", title: "Revoluções que Mudaram o Mundo",
      body: "REVOLUÇÃO INDUSTRIAL (1760–1840, Inglaterra):\n- Mecanização da produção, uso do vapor, surgimento das fábricas.\n- Urbanização acelerada, surgimento do proletariado.\n- Consequências: poluição, trabalho infantil, movimento operário, socialismo.\n\nREVOLUÇÃO FRANCESA (1789):\n- Causas: absolutismo, desigualdade social, iluminismo, crise financeira.\n- Fases: constituinte, girondina, jacobina (Terror) e termidoriana → Napoleão.\n- Legado: Direitos do Homem e do Cidadão, Liberdade-Igualdade-Fraternidade.\n\nREVOLUÇÃO RUSSA (1917):\n- Revolução de Fevereiro: derrubou o Czar Nicolau II.\n- Revolução de Outubro: bolcheviques de Lênin tomaram o poder.\n- Criação da URSS (1922): primeiro Estado socialista do mundo.\n- Consequências: Guerra Civil, stalinismo, expansão do socialismo.\n\nREVOLUÇÕES DE DESCOLONIZAÇÃO (séc. XX): Índia (Gandhi), África (anos 1950–70), Vietnam.\n\nDica: Identifique as causas, o processo e as consequências de cada revolução para responder questões do ENCCEJA."
    },
    {
      roomId, topic: "Era Vargas", title: "A Era Vargas e o Brasil Moderno",
      body: "Getúlio Vargas governou o Brasil por 15 anos em diferentes fases:\n\nFASE 1 — GOVERNO PROVISÓRIO (1930–1934):\n- Chegou ao poder pela Revolução de 1930, que derrubou a República Velha.\n- Centralizou o poder e interveio nos estados.\n\nFASE 2 — GOVERNO CONSTITUCIONAL (1934–1937):\n- Eleito indiretamente pela Assembleia Constituinte.\n- Pressão de extremos: Integralistas (direita) e Aliança Nacional Libertadora (esquerda).\n\nFASE 3 — ESTADO NOVO (1937–1945):\n- Ditadura. Fechou o Congresso, outorgou nova Constituição ('Polaca').\n- Criou o DIP (propaganda) e reprimiu opositores.\n- Criou a CLT (Consolidação das Leis do Trabalho) em 1943.\n- Construiu a Usina de Volta Redonda (CSN) — símbolo da industrialização.\n- Participou da 2ª Guerra ao lado dos Aliados.\n\nFASE 4 — SEGUNDO GOVERNO (1950–1954): eleito pelo povo.\n- Criou a Petrobrás (1953): 'O petróleo é nosso!'\n- Suicídou-se em 24 de agosto de 1954 em meio a crise política.\n- Carta-testamento: 'Saio da vida para entrar na história.'"
    },
    {
      roomId, topic: "Guerra Fria", title: "Guerra Fria e Bipolaridade Mundial",
      body: "CONTEXTO: Após a 2ª Guerra (1945), EUA e URSS emergiram como as duas superpotências, com sistemas opostos.\n\nCAPITALISMO (EUA): propriedade privada, economia de mercado, democracia liberal.\nSOCIALISMO (URSS): propriedade coletiva, economia planificada, partido único.\n\nCARACTERÍSTICAS DA GUERRA FRIA:\n- Sem confronto direto (ameaça nuclear mútua garantida — MAD).\n- Corrida armamentista: ambos acumularam arsenal nuclear.\n- Corrida espacial: Sputnik (URSS, 1957) e chegada à Lua (EUA, 1969).\n- Conflitos indiretos (proxy wars): Coreia, Vietnam, Angola.\n\nMARCOS HISTÓRICOS:\n- Plano Marshall (1948): EUA ajudaram a reconstruir a Europa Ocidental.\n- Criação da OTAN (1949) e Pacto de Varsóvia (1955).\n- Crise dos Mísseis em Cuba (1962): momento mais tenso — risco real de guerra nuclear.\n- Muro de Berlim (1961–1989): símbolo da divisão ideológica.\n- FIM: queda do Muro (1989), dissolução da URSS (1991).\n\nBRASIL NA GUERRA FRIA: ditadura militar (1964) foi apoiada pelos EUA por ser anticomunista."
    },
    {
      roomId, topic: "Brasil Contemporâneo", title: "Brasil da Redemocratização aos Dias Atuais",
      body: "REDEMOCRATIZAÇÃO:\n- Abertura política gradual a partir de 1979 (Geisel, Figueiredo).\n- Campanha Diretas Já (1984): mobilização popular por eleições diretas — aprovadas só em 1989.\n- Constituição de 1988: 'Constituição Cidadã' — direitos fundamentais, saúde, educação para todos.\n- 1ª eleição direta: Collor vence Lula em 1989.\n\nANOS 1990:\n- Collor: plano de estabilização → congelamento de poupanças → impeachment (1992).\n- Plano Real (1994): criação do Real, fim da hiperinflação — Fernando Henrique Cardoso.\n\nANOS 2000:\n- Lula (2002–2010): crescimento econômico, Bolsa Família, redução da pobreza, pré-sal.\n- Dilma (2010–2016): crise econômica, manifestações de 2013, impeachment controverso (2016).\n- Temer e Bolsonaro: reformas, polarização política.\n\nQUESTÕES ATUAIS:\n- Desigualdade: Brasil entre os mais desiguais do mundo (índice Gini).\n- Reforma da Previdência (2019).\n- Pandemia de COVID-19 (2020–2022).\n- Eleição de Lula em 2022 — terceiro mandato.\n\nDica: O ENCCEJA cobra cidadania e direitos constitucionais — conheça a Constituição de 1988."
    },
  ];
}

function emGeografiaContent(roomId: number): ContentInput[] {
  return [
    {
      roomId, topic: "Geopolítica", title: "Geopolítica e Relações Internacionais",
      body: "Geopolítica estuda a relação entre espaço geográfico e poder político.\n\nORDEM MUNDIAL ATUAL:\n- Pós-Guerra Fria: mundo multipolar (vários centros de poder) × tendência à hegemonia dos EUA.\n- Potências emergentes: China (maior economia em PPP), Índia (mais populosa), Brasil, Rússia.\n\nCONFLITOS TERRITORIAIS E ÉTNICOS:\n- Oriente Médio: conflito Israel-Palestina, instabilidade pós-Primavera Árabe.\n- Leste Europeu: conflito Rússia-Ucrânia (2022).\n- Índia × Paquistão (Caxemira).\n\nORGANIZAÇÕES INTERNACIONAIS:\n- ONU: 193 países membros; Conselho de Segurança (5 membros permanentes com veto: EUA, Rússia, China, França, UK).\n- OTAN: aliança militar ocidental.\n- Banco Mundial e FMI: estabilidade econômica.\n- OMC: regulação do comércio.\n\nBRICS: Brasil, Rússia, Índia, China, África do Sul — potências emergentes que buscam maior representação.\n\nDica: No ENCCEJA, geopolítica aparece vinculada a questões ambientais (Kyoto, Paris) e migratórias."
    },
    {
      roomId, topic: "Economia Mundial", title: "Economia Mundial e Globalização",
      body: "GLOBALIZAÇÃO: integração econômica, tecnológica e cultural em escala planetária.\n- Acelerada pela internet, containerização e liberalização comercial (anos 1990).\n\nDIVISÃO INTERNACIONAL DO TRABALHO:\n- Países centrais (ricos): exportam produtos industrializados e tecnologia.\n- Países periféricos (pobres): exportam matérias-primas e produtos primários.\n- Países semiperiféricos (emergentes): entre os dois extremos. Ex: Brasil, México, África do Sul.\n\nTROCA DESIGUAL: países pobres exportam mais volume e recebem menos (produtos primários valem menos que industrializados).\n\nCRISES ECONÔMICAS GLOBAIS:\n- Crise de 1929: quebra da Bolsa de Nova York, desemprego em massa.\n- Crise do petróleo (1973): estagflação.\n- Crise de 2008: quebra do Lehman Brothers, crise financeira global.\n\nBRASIL NA ECONOMIA MUNDIAL:\n- 8ª a 12ª economia do mundo (varia).\n- Principal exportação: soja, minério de ferro, petróleo, carne.\n- Principal importação: máquinas e equipamentos, produtos químicos, eletrônicos.\n- Desindustrialização: perda de participação da indústria no PIB."
    },
    {
      roomId, topic: "Meio Ambiente", title: "Questões Ambientais Globais",
      body: "Os problemas ambientais são desafios globais que exigem cooperação internacional:\n\nMUDANÇAS CLIMÁTICAS:\n- Efeito estufa intensificado: CO₂, CH₄ e outros gases retêm calor na atmosfera.\n- Consequências: derretimento das calotas polares, aumento do nível dos mares, eventos extremos.\n- Acordo de Paris (2015): países se comprometem a limitar o aquecimento a 1,5°C.\n\nDESTRUIÇÃO DA CAMADA DE OZÔNIO:\n- CFC (clorofluorcarbonos) destroem o ozônio estratosférico.\n- Protocolo de Montreal (1987): proibição gradual dos CFCs.\n- Buraco do ozônio diminuiu desde então.\n\nDESFLORESTAMENTO:\n- Amazônia perde área anualmente (pecuária, soja, garimpo).\n- Ameaça à biodiversidade e ao ciclo da água.\n\nPOLUIÇÃO:\n- Hídrica: lançamento de esgotos e agrotóxicos nos rios.\n- Atmosférica: queima de combustíveis fósseis, chuva ácida.\n- Plástica: microplásticos nos oceanos.\n\nDESENVOLVIMENTO SUSTENTÁVEL: atende às necessidades do presente sem comprometer as gerações futuras (Brundtland, 1987)."
    },
    {
      roomId, topic: "Urbanização", title: "Urbanização no Brasil e no Mundo",
      body: "URBANIZAÇÃO: processo de concentração da população nas cidades.\n\nURBANIZAÇÃO MUNDIAL:\n- Mundo: mais de 55% da população vive em cidades (2020), caminhando para 70% em 2050.\n- Países desenvolvidos: urbanização antiga e mais organizada.\n- Países em desenvolvimento: urbanização acelerada e desordenada (séc. XX).\n\nURBANIZAÇÃO NO BRASIL:\n- 1950: ~36% urbana → hoje: >85% urbana.\n- Êxodo rural: migração do campo para a cidade em busca de trabalho (décadas de 1950-70).\n- Concentração: maioria da população urbana no Sudeste e Sul.\n\nMEGACIDADES: mais de 10 milhões de habitantes. São Paulo (~12 mi), Rio de Janeiro (~7 mi).\n\nPROBLEMAS URBANOS BRASILEIROS:\n- Favelização: habitações precárias nas periferias.\n- Mobilidade: congestionamento e transporte público insuficiente.\n- Violência: desigualdade e falta de oportunidades.\n- Saneamento básico: ainda falta para ~35 mi de brasileiros.\n\nSOLUÇÕES: planejamento urbano, transporte público eficiente, habitação social, saneamento."
    },
    {
      roomId, topic: "Blocos Econômicos", title: "Blocos Econômicos e Integração Regional",
      body: "Blocos econômicos são associações de países para facilitar o comércio e a integração.\n\nTIPOS DE INTEGRAÇÃO (do menos para o mais profundo):\n1. Zona de Livre Comércio: eliminação de tarifas entre membros.\n2. União Aduaneira: + tarifa externa comum para países de fora.\n3. Mercado Comum: + livre circulação de pessoas e capitais.\n4. União Econômica e Monetária: + moeda única e políticas comuns.\n\nPRINCIPAIS BLOCOS:\n\nUNIÃO EUROPEIA (UE): o mais avançado. 27 países, moeda única (euro), Parlamento Europeu.\n- Brexit (2020): saída do Reino Unido da UE.\n\nNAFTA / USMCA: EUA, Canadá e México. Zona de livre comércio.\n\nMERCOSUL (1991): Brasil, Argentina, Paraguai, Uruguai (+ Venezuela suspensa).\n- União aduaneira incompleta. Objetivo: mercado comum.\n- Desafios: assimetrias econômicas, instabilidade política.\n\nASEAN: Associação das Nações do Sudeste Asiático (10 países). Foco em cooperação econômica.\n\nAPEC: cooperação econômica da bacia do Pacífico.\n\nDica: No ENCCEJA, o MERCOSUL aparece frequentemente — saiba seus objetivos, membros e limitações."
    },
  ];
}

async function seedContent() {
  const allRooms = await db.select().from(roomsTable);

  type ContentFn = (roomId: number) => ContentInput[];

  const contentGenerators: Record<string, ContentFn> = {
    "Português-EF": efPortuguesContent,
    "Matemática-EF": efMatematicaContent,
    "Ciências-EF": efCienciasContent,
    "História-EF": efHistoriaContent,
    "Geografia-EF": efGeografiaContent,
    "Português-EM": emPortuguesContent,
    "Matemática-EM": emMatematicaContent,
    "Física-EM": emFisicaContent,
    "Química-EM": emQuimicaContent,
    "Biologia-EM": emBiologiaContent,
    "História-EM": emHistoriaContent,
    "Geografia-EM": emGeografiaContent,
  };

  for (const room of allRooms) {
    const key = `${room.subject}-${room.level}`;
    const generator = contentGenerators[key];
    if (!generator) {
      console.log(`No content generator for "${room.name}" (${key}) — skipping.`);
      continue;
    }

    const [{ value: existing }] = await db
      .select({ value: count() })
      .from(studyContentTable)
      .where(eq(studyContentTable.roomId, room.id));

    const existingCount = Number(existing);
    if (existingCount >= 5) {
      console.log(`Room "${room.name}" already has ${existingCount} content items — skipping.`);
      continue;
    }

    // Get existing topics to avoid duplicates
    const existingItems = await db
      .select({ topic: studyContentTable.topic })
      .from(studyContentTable)
      .where(eq(studyContentTable.roomId, room.id));
    const existingTopics = new Set(existingItems.map(i => i.topic));

    const allContent = generator(room.id);
    const toInsert = allContent.filter(c => !existingTopics.has(c.topic));

    if (toInsert.length === 0) {
      console.log(`No new content for "${room.name}" — skipping.`);
      continue;
    }

    await db.insert(studyContentTable).values(toInsert);
    console.log(`Added ${toInsert.length} content items to "${room.name}" (${existingCount} → ${existingCount + toInsert.length}).`);
  }

  console.log("Content seed complete!");
  process.exit(0);
}

seedContent().catch(err => {
  console.error("Content seed failed:", err);
  process.exit(1);
});
