import { Crown, Check, Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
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
  const subtitle =
    reason === "trial"
      ? "Seu período de teste gratuito terminou. Continue sua preparação sem limites!"
      : "Você atingiu o limite gratuito. Libere acesso total para continuar estudando!";

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md p-0 overflow-hidden gap-0 border-0">
        <div className="bg-gradient-to-br from-primary to-orange-400 px-6 pt-7 pb-6 text-center text-white">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm">
            <Crown className="h-7 w-7" />
          </div>
          <DialogHeader className="space-y-1.5">
            <DialogTitle className="text-2xl font-bold text-white">
              Plano Aprovação Premium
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
              <span>OFERTA ESPECIAL</span>
            </div>
            <div className="mt-1.5 flex items-center justify-center gap-2">
              <span className="text-lg text-muted-foreground line-through">R$ 97</span>
              <span className="text-4xl font-extrabold text-foreground">R$ 47</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Acesso completo à plataforma</p>
          </div>

          <Button
            asChild
            size="lg"
            className="w-full text-base font-semibold h-12 rounded-xl"
          >
            <a href={WIAPY_CHECKOUT_URL} target="_blank" rel="noopener noreferrer">
              Quero ser Premium
            </a>
          </Button>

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
