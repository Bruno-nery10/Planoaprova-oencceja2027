export type PlanId = "free" | "essential" | "premium";

export interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  priceLabel: string;
  periodLabel: string;
  badge?: string;
  highlighted?: boolean;
  ctaLabel: string;
  features: Array<{ text: string; included: boolean }>;
  note: string;
}

export const PLANS: PlanDefinition[] = [
  {
    id: "free",
    name: "Gratuito",
    tagline: "Para conhecer a plataforma",
    priceLabel: "R$ 0",
    periodLabel: "por 2 dias",
    ctaLabel: "Testar Grátis por 2 Dias",
    note: "Após 2 dias, escolha um plano pago para continuar.",
    features: [
      { text: "Acesso às Salas de Estudo (EF e EM)", included: true },
      { text: "Até 50 questões de prática", included: true },
      { text: "Até 5 simulados de teste", included: true },
      { text: "Até 20 mensagens com Professores de IA", included: true },
      { text: "1 correção de redação por IA", included: true },
      { text: "Explicações em áudio", included: false },
    ],
  },
  {
    id: "essential",
    name: "Essencial",
    tagline: "Rumo ao Diploma",
    priceLabel: "R$ 14,90",
    periodLabel: "/mês",
    badge: "Plano Base",
    ctaLabel: "Assinar Essencial",
    note: "Liberação imediata após confirmação · Cancele quando quiser.",
    features: [
      { text: "Todas as 12 Salas de Estudo (EF e EM)", included: true },
      { text: "Questões e blocos por assunto ilimitados", included: true },
      { text: "Simulados ilimitados + gabarito comentado", included: true },
      { text: "Mapa de Aprovação, Ranking e Conquistas", included: true },
      { text: "30 mensagens/mês com Professores de IA", included: true },
      { text: "2 correções de redação/mês por IA", included: true },
      { text: "Explicações em áudio (Ouvir)", included: false },
    ],
  },
  {
    id: "premium",
    name: "Completo VIP",
    tagline: "Preparação total com IA 24h",
    priceLabel: "R$ 29,90",
    periodLabel: "/mês",
    badge: "Mais escolhido",
    highlighted: true,
    ctaLabel: "Assinar Completo VIP",
    note: "Acesso total imediato · Cancele quando quiser.",
    features: [
      { text: "Tudo do Plano Essencial incluso", included: true },
      { text: "12 Professores de IA especialistas ilimitados", included: true },
      { text: "Consulta completa aos PDFs oficiais do INEP", included: true },
      { text: "Missão do Dia interativa ilimitada", included: true },
      { text: "Explicações em Áudio (Ouvir) ilimitadas", included: true },
      { text: "Correção de Redação por IA ilimitada (0–200)", included: true },
    ],
  },
];

export function getWiapyCheckoutUrl(planId: "essential" | "premium", email?: string | null): string | null {
  const raw =
    planId === "essential"
      ? (import.meta.env.VITE_WIAPY_ESSENTIAL_URL as string | undefined)
      : (import.meta.env.VITE_WIAPY_COMPLETE_URL as string | undefined);

  const trimmed = raw?.trim();
  if (!trimmed) return null;

  if (!email) return trimmed;
  try {
    const u = new URL(trimmed);
    if (!u.searchParams.has("email")) {
      u.searchParams.set("email", email);
    }
    return u.toString();
  } catch {
    return trimmed;
  }
}
