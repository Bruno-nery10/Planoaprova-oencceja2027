import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useSetLevel, useGetMe, useUpdateMe, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckCircle2, GraduationCap, User } from "lucide-react";

function needsName(name: string | null | undefined) {
  if (!name) return true;
  const trimmed = name.trim();
  return trimmed === "" || trimmed === "Aluno";
}

export default function Onboarding() {
  const { data: me } = useGetMe();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  const showNameStep = needsName(me?.name);
  const [step, setStep] = useState<"name" | "level">(showNameStep ? "name" : "level");

  // Keep onboarding in sync with the authoritative profile and never regress:
  // - If the level is already set, onboarding is complete → go to dashboard.
  //   (This also rescues a user who got bounced here while already onboarded.)
  // - If a valid name arrives while still on the name step, advance to level.
  // We never move back to the name step once a valid name exists, which is what
  // previously caused the loop when the profile briefly looked empty.
  useEffect(() => {
    if (!me) return;
    if (me.level) {
      setLocation("/dashboard");
      return;
    }
    if (step === "name" && !needsName(me.name)) {
      setStep("level");
    }
  }, [me, step, setLocation]);

  const [nameInput, setNameInput] = useState("");
  const [nameError, setNameError] = useState("");
  const updateMe = useUpdateMe();

  const [selected, setSelected] = useState<"EF" | "EM" | null>(null);
  const setLevel = useSetLevel();

  function handleSaveName() {
    const trimmed = nameInput.trim();
    if (trimmed.length < 2) {
      setNameError("Por favor, insira seu nome completo (mínimo 2 caracteres).");
      return;
    }
    setNameError("");
    updateMe.mutate(
      { data: { name: trimmed } },
      {
        onSuccess: (updatedUser) => {
          queryClient.setQueryData(getGetMeQueryKey(), updatedUser);
          setStep("level");
        },
      }
    );
  }

  function handleConfirmLevel() {
    if (!selected) return;
    setLevel.mutate(
      { data: { level: selected } },
      {
        onSuccess: (updatedUser) => {
          queryClient.setQueryData(getGetMeQueryKey(), updatedUser);
          setLocation("/dashboard");
        },
      }
    );
  }

  const levelOptions = [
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

        {step === "name" && (
          <>
            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
                <User className="w-8 h-8 text-primary" />
              </div>
              <h1 className="text-3xl font-bold mb-3">Como você se chama?</h1>
              <p className="text-muted-foreground">
                Seu nome aparecerá no ranking e nas conquistas. Use seu nome real para que seus colegas possam te reconhecer!
              </p>
            </div>

            <div className="space-y-3">
              <Label htmlFor="name-input" className="text-base font-medium">
                Seu nome completo
              </Label>
              <Input
                id="name-input"
                data-testid="name-input"
                placeholder="Ex: Maria Silva"
                value={nameInput}
                onChange={e => { setNameInput(e.target.value); setNameError(""); }}
                onKeyDown={e => { if (e.key === "Enter") handleSaveName(); }}
                className="h-12 text-base"
                autoFocus
              />
              {nameError && (
                <p className="text-sm text-destructive">{nameError}</p>
              )}
            </div>

            <Button
              size="lg"
              className="w-full h-14 text-base"
              disabled={!nameInput.trim() || updateMe.isPending}
              onClick={handleSaveName}
              data-testid="confirm-name"
            >
              {updateMe.isPending ? "Salvando..." : "Continuar"}
            </Button>

            <p className="text-center text-xs text-muted-foreground">
              Ao continuar, você concorda em usar o Plano Aprovação para seus estudos do ENCCEJA.
            </p>
          </>
        )}

        {step === "level" && (
          <>
            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
                <GraduationCap className="w-8 h-8 text-primary" />
              </div>
              <h1 className="text-3xl font-bold mb-3">Qual certificado você deseja conquistar?</h1>
              <p className="text-muted-foreground">
                Escolha o nível do ENCCEJA 2027 para personalizar sua jornada de estudos. Você pode mudar depois se precisar.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              {levelOptions.map(opt => (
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
              disabled={!selected || setLevel.isPending}
              onClick={handleConfirmLevel}
              data-testid="confirm-level"
            >
              {setLevel.isPending ? "Salvando..." : `Começar com ${selected === "EF" ? "Ensino Fundamental" : selected === "EM" ? "Ensino Médio" : "..."}`}
            </Button>

            <p className="text-center text-xs text-muted-foreground">
              Ao continuar, você concorda em usar o Plano Aprovação para seus estudos do ENCCEJA.
            </p>
          </>
        )}

      </div>
    </div>
  );
}
