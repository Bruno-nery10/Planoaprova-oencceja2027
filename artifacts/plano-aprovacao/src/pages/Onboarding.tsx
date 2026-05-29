import { useState } from "react";
import { useLocation } from "wouter";
import { useSetLevel, useGetMe } from "@workspace/api-client-react";
import { getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle2, GraduationCap } from "lucide-react";

export default function Onboarding() {
  const [selected, setSelected] = useState<"EF" | "EM" | null>(null);
  const mutation = useSetLevel();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();

  function handleConfirm() {
    if (!selected) return;
    mutation.mutate(
      { data: { level: selected } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
          setLocation("/dashboard");
        },
      }
    );
  }

  const options = [
    {
      value: "EF" as const,
      title: "Ensino Fundamental",
      subtitle: "Certificação equivalente ao 9.º ano",
      description: "Ideal para quem deseja concluir o ensino fundamental e ter acesso a novas oportunidades de trabalho e estudo.",
    },
    {
      value: "EM" as const,
      title: "Ensino Médio",
      subtitle: "Certificação equivalente ao 3.º ano",
      description: "Para quem quer o diploma de ensino médio e abrir portas para faculdade, concursos e melhores empregos.",
    },
  ];

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="w-full max-w-2xl space-y-8">
        <div className="text-center">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
            <GraduationCap className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold mb-3">Qual certificado você deseja conquistar?</h1>
          <p className="text-muted-foreground">
            Escolha o nível do ENCCEJA para personalizar sua jornada de estudos. Você pode mudar depois se precisar.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          {options.map(opt => (
            <button
              key={opt.value}
              data-testid={`level-${opt.value}`}
              onClick={() => setSelected(opt.value)}
              className={`w-full text-left p-6 rounded-2xl border-2 transition-all space-y-3 ${
                selected === opt.value
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/40 hover:bg-secondary/50"
              }`}
            >
              <div className="flex items-start justify-between">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${selected === opt.value ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                  <GraduationCap className="w-5 h-5" />
                </div>
                {selected === opt.value && (
                  <CheckCircle2 className="w-5 h-5 text-primary" />
                )}
              </div>
              <div>
                <p className="font-bold text-lg">{opt.title}</p>
                <p className="text-primary text-sm font-medium">{opt.subtitle}</p>
              </div>
              <p className="text-sm text-muted-foreground">{opt.description}</p>
            </button>
          ))}
        </div>

        <Button
          size="lg"
          className="w-full h-14 text-base"
          disabled={!selected || mutation.isPending}
          onClick={handleConfirm}
          data-testid="confirm-level"
        >
          {mutation.isPending ? "Salvando..." : `Começar com ${selected === "EF" ? "Ensino Fundamental" : selected === "EM" ? "Ensino Médio" : "..."}`}
        </Button>

        <p className="text-center text-xs text-muted-foreground">
          Ao continuar, você concorda em usar o Plano Aprovação para seus estudos do ENCCEJA.
        </p>
      </div>
    </div>
  );
}
