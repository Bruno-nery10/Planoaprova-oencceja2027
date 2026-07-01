import { useState } from "react";
import { Zap, Check, Sparkles, Ticket, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRedeemCoupon, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import type { PaywallReason } from "@/lib/paywallBus";

const WIAPY_CHECKOUT_URL = "https://pay.wiapy.com/ly3yuS5oRlE";

const BENEFITS = [
  "Questões ilimitadas em todas as salas",
  "Simulados completos e ilimitados",
  "Professor IA sem limites",
  "Correção de redações com feedback",
  "Acompanhamento de progresso completo",
  "Conquistas, ranking e desafios diários",
];

export function PaywallModal({
  open,
  reason,
  onClose,
}: {
  open: boolean;
  reason: PaywallReason;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const redeemCoupon = useRedeemCoupon();
  const [showCoupon, setShowCoupon] = useState(false);
  const [code, setCode] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error" | "info"; message: string } | null>(null);

  const subtitle =
    reason === "trial"
      ? "Seu tempo de estudo gratuito acabou. Recarregue seus créditos e continue sem interrupções!"
      : "Seus créditos de estudo acabaram. Recarregue para continuar estudando sem limites!";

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
            setFeedback({ type: "success", message: res.message || "Créditos liberados com sucesso!" });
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
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md p-0 overflow-hidden gap-0 border-0">
        <div className="bg-gradient-to-br from-primary to-orange-400 px-6 pt-7 pb-6 text-center text-white">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm">
            <Zap className="h-7 w-7 fill-white" />
          </div>
          <DialogHeader className="space-y-1.5">
            <DialogTitle className="text-2xl font-bold text-white">
              Seus Créditos Acabaram
            </DialogTitle>
            <DialogDescription className="text-white/90 text-sm leading-relaxed">
              {subtitle}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="px-6 py-5 space-y-5">
          <ul className="space-y-2.5">
            {BENEFITS.map((b) => (
              <li key={b} className="flex items-start gap-2.5 text-sm">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-green-100">
                  <Check className="h-3 w-3 text-green-600" strokeWidth={3} />
                </span>
                <span className="text-foreground">{b}</span>
              </li>
            ))}
          </ul>

          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-center">
            <div className="flex items-center justify-center gap-1 text-xs font-medium text-primary">
              <Sparkles className="h-3.5 w-3.5" />
              <span>RECARGA VITALÍCIA</span>
            </div>
            <div className="mt-1.5 flex items-center justify-center gap-2">
              <span className="text-lg text-muted-foreground line-through">R$ 29,99</span>
              <span className="text-4xl font-extrabold text-foreground">R$ 9,99</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Créditos vitalícios · nunca mais bloqueado</p>
          </div>

          <Button
            asChild
            size="lg"
            className="w-full text-base font-semibold h-12 rounded-xl"
          >
            <a href={WIAPY_CHECKOUT_URL} target="_blank" rel="noopener noreferrer">
              <Zap className="h-4 w-4 mr-2 fill-white" />
              Recarregar por R$ 9,99
            </a>
          </Button>

          {showCoupon ? (
            <div className="space-y-2">
              <div className="flex gap-2">
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  onKeyDown={(e) => { if (e.key === "Enter") handleRedeem(); }}
                  placeholder="Código do cupom"
                  className="h-11 rounded-xl font-mono uppercase"
                  data-testid="coupon-input"
                />
                <Button
                  onClick={handleRedeem}
                  disabled={redeemCoupon.isPending}
                  className="h-11 rounded-xl shrink-0"
                  data-testid="redeem-coupon"
                >
                  {redeemCoupon.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Aplicar"}
                </Button>
              </div>
              {feedback && (
                <p
                  className={`text-xs ${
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
              Tenho um cupom
            </button>
          )}

          <button
            onClick={onClose}
            className="w-full text-center text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Agora não
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
