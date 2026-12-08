import React from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  BookOpen,
  Target,
  Trophy,
  Clock,
  ChevronRight,
  Check,
  X,
  Sparkles,
} from "lucide-react";
import { PLANS, getWiapyCheckoutUrl, type PlanId } from "@/lib/plans";
import { useToast } from "@/hooks/use-toast";

export default function Home() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  function handleSelectPlan(planId: PlanId) {
    if (planId === "free") {
      setLocation("/sign-up");
      return;
    }
    const checkoutUrl = getWiapyCheckoutUrl(planId);
    if (checkoutUrl) {
      window.open(checkoutUrl, "_blank", "noopener,noreferrer");
      return;
    }
    toast({
      title: "Crie sua conta gratuita por 2 dias primeiro!",
      description: "Dentro da plataforma você poderá ativar este plano assim que o checkout for conectado.",
    });
    setLocation("/sign-up");
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="py-4 sm:py-5 px-4 sm:px-6 md:px-12 flex items-center justify-between border-b bg-card sticky top-0 z-20">
        <div className="flex items-center gap-2">
          <img src="/logo.svg" alt="Plano Aprovação" className="w-8 h-8" />
          <span className="font-bold text-lg sm:text-xl text-primary">Plano Aprovação</span>
        </div>
        <div className="flex items-center gap-3 sm:gap-5">
          <a
            href="#planos"
            className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
          >
            Planos
          </a>
        </div>
      </header>

      <main className="flex-1">
        <section className="py-16 md:py-28 px-4 sm:px-6 text-center max-w-4xl mx-auto">
          <div className="inline-flex items-center justify-center px-4 py-1.5 mb-6 rounded-full bg-primary/10 text-primary text-xs sm:text-sm font-medium">
            <Trophy className="w-4 h-4 mr-2 shrink-0" />
            O seu certificado está mais perto do que você imagina
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-6xl font-bold tracking-tight mb-6 text-foreground">
            Conquiste seu <span className="text-primary">Diploma</span> com o Plano Aprovação
          </h1>
          <p className="text-base sm:text-lg md:text-xl text-muted-foreground mb-10 max-w-2xl mx-auto">
            A plataforma completa e motivadora para estudantes do ENCCEJA 2027. Estude no seu ritmo, ganhe conquistas e prepare-se com quem entende.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
            <Button size="lg" className="w-full sm:w-auto text-base sm:text-lg h-12 sm:h-14 px-8" asChild>
              <Link href="/sign-up">
                Testar Grátis por 2 Dias <ChevronRight className="w-5 h-5 ml-2" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" className="w-full sm:w-auto text-base sm:text-lg h-12 sm:h-14 px-8" asChild>
              <Link href="/sign-in">Já tenho conta</Link>
            </Button>
          </div>
        </section>

        <section className="py-16 md:py-20 bg-secondary/50 px-4 sm:px-6">
          <div className="max-w-6xl mx-auto">
            <div className="text-center mb-12 md:mb-16">
              <h2 className="text-2xl sm:text-3xl font-bold mb-4">Por que escolher o Plano Aprovação?</h2>
              <p className="text-muted-foreground max-w-2xl mx-auto">Tudo que você precisa para ser aprovado no Ensino Fundamental ou Médio.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
              <div className="bg-card p-6 sm:p-8 rounded-2xl border shadow-sm flex flex-col items-start">
                <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-5">
                  <Target className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-semibold mb-3">Foco no que importa</h3>
                <p className="text-muted-foreground text-sm sm:text-base">Conteúdo direto ao ponto, baseado nas questões que mais caem nas provas do ENCCEJA 2027.</p>
              </div>

              <div className="bg-card p-6 sm:p-8 rounded-2xl border shadow-sm flex flex-col items-start">
                <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-5">
                  <BookOpen className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-semibold mb-3">Prática Constante</h3>
                <p className="text-muted-foreground text-sm sm:text-base">Simulados, redações com correção por IA e centenas de questões comentadas.</p>
              </div>

              <div className="bg-card p-6 sm:p-8 rounded-2xl border shadow-sm flex flex-col items-start">
                <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-5">
                  <Clock className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-semibold mb-3">No seu ritmo</h3>
                <p className="text-muted-foreground text-sm sm:text-base">Estude quando e onde puder. Acompanhamos seu progresso para você não se perder.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Planos */}
        <section id="planos" className="py-16 md:py-24 px-4 sm:px-6 bg-background">
          <div className="max-w-6xl mx-auto">
            <div className="text-center mb-12 md:mb-14 space-y-3">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                Liberação imediata · Cancele quando quiser
              </div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold">
                Escolha o plano ideal para a sua aprovação
              </h2>
              <p className="text-muted-foreground max-w-2xl mx-auto text-sm sm:text-base">
                Comece grátis por 2 dias sem compromisso e continue no Essencial ou no Completo VIP para garantir sua vaga.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-7 items-stretch">
              {PLANS.map((plan) => {
                const isVip = !!plan.highlighted;
                return (
                  <div
                    key={plan.id}
                    data-testid={`plan-card-${plan.id}`}
                    className={`relative flex flex-col rounded-2xl p-6 sm:p-7 bg-card transition-all ${
                      isVip
                        ? "border-2 border-primary shadow-xl ring-4 ring-primary/10"
                        : "border border-border shadow-sm hover:shadow-md"
                    }`}
                  >
                    {plan.badge && (
                      <div className="mb-3">
                        <Badge
                          variant={isVip ? "default" : "secondary"}
                          className={`text-xs font-semibold px-3 py-1 ${
                            isVip ? "bg-primary text-primary-foreground" : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          }`}
                        >
                          {isVip && <Sparkles className="w-3 h-3 mr-1 inline" />}
                          {plan.badge}
                        </Badge>
                      </div>
                    )}

                    <div className="mb-5">
                      <h3 className="text-xl font-bold text-foreground">{plan.name}</h3>
                      <p className="text-sm text-muted-foreground mt-0.5">{plan.tagline}</p>
                    </div>

                    <div className="mb-6 pb-6 border-b border-border">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
                          {plan.priceLabel}
                        </span>
                        <span className="text-sm font-medium text-muted-foreground">
                          {plan.periodLabel}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-2">{plan.note}</p>
                    </div>

                    <ul className="space-y-3 flex-1 mb-7">
                      {plan.features.map((feat) => (
                        <li key={feat.text} className="flex items-start gap-2.5 text-sm">
                          {feat.included ? (
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                              <Check className="h-3 w-3" strokeWidth={3} />
                            </span>
                          ) : (
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                              <X className="h-3 w-3" strokeWidth={2.5} />
                            </span>
                          )}
                          <span className={feat.included ? "text-foreground" : "text-muted-foreground line-through"}>
                            {feat.text}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <Button
                      size="lg"
                      variant={isVip ? "default" : plan.id === "essential" ? "default" : "outline"}
                      onClick={() => handleSelectPlan(plan.id)}
                      className={`w-full h-12 rounded-xl font-semibold text-sm sm:text-base ${
                        plan.id === "essential" ? "bg-foreground text-background hover:bg-foreground/90" : ""
                      }`}
                    >
                      {plan.ctaLabel}
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="py-10 border-t bg-card text-center text-muted-foreground px-4">
        <p>© {Math.max(2027, new Date().getFullYear())} Plano Aprovação. Todos os direitos reservados.</p>
      </footer>
    </div>
  );
}
