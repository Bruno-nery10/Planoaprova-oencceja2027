import { useEffect, useState } from "react";
import { Clock, Sparkles, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { emitPaywall } from "@/lib/paywallBus";
import { getGetMeQueryKey, type UserProfile } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

function formatParts(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return {
    days: String(days).padStart(2, "0"),
    hours: String(hours).padStart(2, "0"),
    minutes: String(minutes).padStart(2, "0"),
    seconds: String(seconds).padStart(2, "0"),
  };
}

export function TrialCountdownBanner({ me }: { me?: UserProfile }) {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(() => Date.now());

  const isFree = me?.planType === "free";
  const expiresAtIso = me?.trialStatus?.expiresAt;
  const targetMs = expiresAtIso
    ? new Date(expiresAtIso).getTime()
    : me?.createdAt
    ? new Date(me.createdAt).getTime() + FIVE_DAYS_MS
    : null;

  useEffect(() => {
    if (!isFree || !targetMs) return;
    if (Date.now() >= targetMs) {
      setNow(Date.now());
      return;
    }
    const id = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= targetMs) {
        clearInterval(id);
        emitPaywall("trial");
        void queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      }
    }, 1000);
    return () => clearInterval(id);
  }, [isFree, targetMs, queryClient]);

  if (!me || !isFree || !targetMs) return null;

  const remainingMs = Math.max(0, targetMs - now);
  const isTimeExpired = remainingMs <= 0;
  const isExpired = Boolean(me.trialStatus?.expired) || isTimeExpired;
  const isUrgent = remainingMs > 0 && remainingMs < 6 * 60 * 60 * 1000;
  const parts = formatParts(remainingMs);

  const questionsUsed = me.trialStatus?.questionsUsed ?? 0;
  const questionsLimit = me.trialStatus?.questionsLimit ?? 50;
  const simulationsUsed = me.trialStatus?.simulationsUsed ?? 0;
  const simulationsLimit = me.trialStatus?.simulationsLimit ?? 5;
  const aiUsed = me.trialStatus?.aiInteractionsUsed ?? 0;
  const aiLimit = me.trialStatus?.aiInteractionsLimit ?? 20;

  return (
    <Card
      data-testid="trial-countdown-banner"
      className={`border shadow-sm overflow-hidden ${
        isExpired
          ? "border-rose-300 bg-rose-50/90"
          : isUrgent
          ? "border-amber-300 bg-amber-50/90"
          : "border-primary/25 bg-gradient-to-r from-primary/5 via-orange-50/70 to-amber-50/70"
      }`}
    >
      <CardContent className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={isExpired ? "destructive" : "secondary"}
              className={`text-xs font-semibold ${
                isExpired
                  ? ""
                  : isUrgent
                  ? "bg-amber-200/80 text-amber-900 border-amber-300"
                  : "bg-primary/15 text-primary border-primary/20"
              }`}
            >
              {isExpired ? (
                <AlertTriangle className="w-3.5 h-3.5 mr-1 inline" />
              ) : (
                <Clock className="w-3.5 h-3.5 mr-1 inline" />
              )}
              {isExpired ? "Período de teste encerrado" : "Plano Gratuito · 5 dias de teste"}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {isExpired
                ? "Escolha um plano para liberar o acesso completo."
                : "Aproveite para explorar questões, simulados e professores de IA."}
            </span>
          </div>

          <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
            <span className="px-2.5 py-0.5 rounded-full bg-background/80 border border-border">
              Questões: <strong className="text-foreground">{questionsUsed}/{questionsLimit}</strong>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-background/80 border border-border">
              Simulados: <strong className="text-foreground">{simulationsUsed}/{simulationsLimit}</strong>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-background/80 border border-border">
              IA: <strong className="text-foreground">{aiUsed}/{aiLimit}</strong>
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <div className="grid grid-cols-4 gap-1.5 sm:gap-2" aria-label="Tempo restante do teste gratuito">
            {[
              { value: parts.days, label: "Dias" },
              { value: parts.hours, label: "Horas" },
              { value: parts.minutes, label: "Min" },
              { value: parts.seconds, label: "Seg" },
            ].map((item) => (
              <div
                key={item.label}
                className="flex flex-col items-center justify-center rounded-xl bg-card border border-border px-2.5 py-1.5 min-w-[52px] shadow-xs"
              >
                <span
                  className={`text-base sm:text-lg font-black tabular-nums leading-tight ${
                    isExpired ? "text-rose-600" : isUrgent ? "text-amber-700" : "text-primary"
                  }`}
                >
                  {item.value}
                </span>
                <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
                  {item.label}
                </span>
              </div>
            ))}
          </div>

          <Button
            size="sm"
            onClick={() => emitPaywall(isExpired ? "trial" : "limit")}
            className="h-11 px-4 rounded-xl font-semibold shrink-0"
          >
            <Sparkles className="w-4 h-4 mr-1.5 shrink-0" />
            {isExpired ? "Escolher Plano" : "Ver Planos"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
