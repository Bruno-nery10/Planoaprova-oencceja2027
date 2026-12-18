import { useState } from "react";
import { Check, X, Sparkles, Ticket, Loader2, Lock, Clock, LogOut } from "lucide-react";
import { useClerk } from "@clerk/react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useRedeemCoupon, useGetMe, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import type { PaywallReason } from "@/lib/paywallBus";
import { PLANS, getWiapyCheckoutUrl } from "@/lib/plans";

export function PaywallModal({
  open,
  reason,
  locked = false,
  onClose,
}: {
  open: boolean;
  reason: PaywallReason;
  locked?: boolean;
  onClose: () => void;
}) {
  const { signOut } = useClerk();
  const queryClient = useQueryClient();
  const { data: me } = useGetMe();
  const redeemCoupon = useRedeemCoupon();
  const [showCoupon, setShowCoupon] = useState(false);
  const [code, setCode] = useState("");
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error" | "info"; message: string } | null>(null);

  const isExpiredSub = me?.trialStatus?.reason === "subscription_expired";
  const currentPlan = me?.planType ?? "free";

  const title = isExpiredSub
    ? "Sua assinatura mensal venceu"
    : reason === "trial"
    ? "Seu acesso gratuito de 5 dias terminou"
    : "Escolha seu plano para continuar";

  const subtitle = isExpiredSub
    ? "Renove seu plano para liberar seus estudos imediatamente após a confirmação do pagamento."
    : reason === "trial"
    ? "Seu período gratuito de 5 dias acabou. Escolha entre o Plano Essencial ou Completo VIP para liberar o acesso assim que o pagamento for confirmado."
    : "Você atingiu o limite do plano atual. Escolha o plano ideal e desbloqueie seus estudos assim que o pagamento for confirmado!";

  function handleCheckout(planId: "essential" | "premium") {
    const url = getWiapyCheckoutUrl(planId, me?.email);
    if (url) {
      setCheckoutNotice(null);
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    setCheckoutNotice(
      "O link de pagamento ainda está sendo conectado pelo administrador. Em breve ficará disponível aqui!",
    );
  }

  function handleRedeem() {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      setFeedback({ type: "error", message: "Informe um código de cupom." });
      return;
    }
    setFeedback(null);
    redeemCoupon.mutate(
      { data: { code: trimmed } },
      {
        onSuccess: (res) => {
          if (res.status === "granted") {
            setFeedback({ type: "success", message: res.message || "Acesso liberado com sucesso!" });
            queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
            setCode("");
            setTimeout(() => onClose(), 1200);
          } else if (res.status === "use_on_checkout") {
            setFeedback({ type: "info", message: res.message || "Use este cupom no checkout para obter o desconto." });
          } else {
            setFeedback({ type: "error", message: res.message || "Cupom inválido." });
          }
        },
        onError: () => setFeedback({ type: "error", message: "Não foi possível validar o cupom. Tente novamente." }),
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && !locked) onClose(); }}>
      <DialogContent
        className={`w-[95vw] max-w-4xl max-h-[92dvh] overflow-y-auto p-0 gap-0 border-0 rounded-2xl ${locked ? "[&>button]:hidden" : ""}`}
        onEscapeKeyDown={(e) => { if (locked) e.preventDefault(); }}
        onInteractOutside={(e) => { if (locked) e.preventDefault(); }}
      >
        <div className="bg-gradient-to-br from-primary via-primary to-orange-500 px-5 sm:px-8 pt-6 pb-5 text-center text-white">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm">
            {reason === "trial" ? <Clock className="h-6 w-6 text-white" /> : <Lock className="h-6 w-6 text-white" />}
          </div>
          <DialogHeader className="space-y-1.5">
            <DialogTitle className="text-xl sm:text-2xl font-bold text-white text-center">
              {title}
            </DialogTitle>
            <DialogDescription className="text-white/90 text-xs sm:text-sm leading-relaxed max-w-2xl mx-auto text-center">
              {subtitle}
            </DialogDescription>
          </DialogHeader>
          {me?.email && (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] text-white/95">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Use o e-mail <strong>{me.email}</strong> no checkout — a liberação acontece após a confirmação do pagamento</span>
            </div>
          )}
        </div>

        <div className="p-4 sm:p-6 space-y-5 bg-background">
          {checkoutNotice && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-800">
              {checkoutNotice}
            </div>
          )}

          {/* 3 Responsive Plan Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {PLANS.map((plan) => {
              const isFree = plan.id === "free";
              const isVip = !!plan.highlighted;
              const isCurrent = currentPlan === plan.id && !me?.trialStatus?.expired;

              return (
                <div
                  key={plan.id}
                  data-testid={`modal-plan-${plan.id}`}
                  className={`flex flex-col rounded-2xl p-4 sm:p-5 bg-card transition-all ${
                    isVip
                      ? "border-2 border-primary shadow-lg"
                      : isFree
                      ? "border border-border bg-secondary/30 opacity-85"
                      : "border border-border shadow-sm"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="font-bold text-base text-foreground">{plan.name}</h3>
                    {isFree ? (
                      <Badge variant="outline" className="text-[10px]">
                        {currentPlan === "free" ? "Expirado" : "Inicial"}
                      </Badge>
                    ) : plan.badge ? (
                      <Badge
                        variant={isVip ? "default" : "secondary"}
                        className={`text-[10px] ${
                          isVip ? "bg-primary text-primary-foreground" : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        }`}
                      >
                        {isVip && <Sparkles className="w-2.5 h-2.5 mr-1 inline" />}
                        {plan.badge}
                      </Badge>
                    ) : null}
                  </div>

                  <p className="text-xs text-muted-foreground mb-3">{plan.tagline}</p>

                  <div className="pb-3 mb-3 border-b border-border">
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl sm:text-3xl font-extrabold text-foreground">{plan.priceLabel}</span>
                      <span className="text-xs font-medium text-muted-foreground">{plan.periodLabel}</span>
                    </div>
                  </div>

                  <ul className="space-y-2 flex-1 mb-4">
                    {plan.features.map((feat) => (
                      <li key={feat.text} className="flex items-start gap-2 text-xs">
                        {feat.included ? (
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                            <Check className="h-2.5 w-2.5" strokeWidth={3} />
                          </span>
                        ) : (
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                            <X className="h-2.5 w-2.5" strokeWidth={2.5} />
                          </span>
                        )}
                        <span className={feat.included ? "text-foreground" : "text-muted-foreground line-through"}>
                          {feat.text}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {isFree ? (
                    <Button variant="outline" size="sm" disabled className="w-full h-10 rounded-xl text-xs">
                      {currentPlan === "free" ? "Período de 5 dias encerrado" : "Plano gratuito (5 dias)"}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      disabled={isCurrent}
                      onClick={() => handleCheckout(plan.id as "essential" | "premium")}
                      className={`w-full h-10 rounded-xl text-xs font-semibold ${
                        plan.id === "essential" && !isVip
                          ? "bg-foreground text-background hover:bg-foreground/90"
                          : ""
                      }`}
                    >
                      {isCurrent ? "Seu plano atual" : plan.ctaLabel}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Coupon + Dismiss */}
          <div className="pt-2 border-t border-border space-y-3">
            {showCoupon ? (
              <div className="max-w-md mx-auto space-y-2">
                <div className="flex gap-2">
                  <Input
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    onKeyDown={(e) => { if (e.key === "Enter") handleRedeem(); }}
                    placeholder="Código do cupom"
                    className="h-10 rounded-xl font-mono uppercase text-xs"
                    data-testid="coupon-input"
                  />
                  <Button
                    onClick={handleRedeem}
                    disabled={redeemCoupon.isPending}
                    className="h-10 rounded-xl shrink-0 text-xs"
                    data-testid="redeem-coupon"
                  >
                    {redeemCoupon.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Aplicar"}
                  </Button>
                </div>
                {feedback && (
                  <p
                    className={`text-xs text-center ${
                      feedback.type === "success"
                        ? "text-green-600"
                        : feedback.type === "info"
                        ? "text-primary"
                        : "text-destructive"
                    }`}
                  >
                    {feedback.message}
                  </p>
                )}
              </div>
            ) : (
              <button
                onClick={() => setShowCoupon(true)}
                className="flex w-full items-center justify-center gap-1.5 text-center text-xs font-medium text-primary hover:text-primary/80 transition-colors"
                data-testid="show-coupon"
              >
                <Ticket className="h-3.5 w-3.5" />
                Tenho um cupom de desconto
              </button>
            )}

            {locked ? (
              <button
                onClick={() => void signOut({ redirectUrl: "/" })}
                className="flex w-full items-center justify-center gap-1.5 text-center text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sair desta conta
              </button>
            ) : (
              <button
                onClick={onClose}
                className="w-full text-center text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Agora não
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
