import { Link, useRoute } from "wouter";
import { ChevronLeft, CheckCircle2, XCircle, Zap, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetEssay, useCorrectEssay, useListEssays } from "@workspace/api-client-react";

function ScoreBar({ label, value }: { label: string; value: number }) {
  const pct = (value / 10) * 100;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-bold">{value}/10</span>
      </div>
      <Progress value={pct} className="h-2" />
    </div>
  );
}

export default function EssayDetail() {
  const [, params] = useRoute("/redacao/:id");
  const idStr = params?.id || "";
  const id = parseInt(idStr);

  const { data: essay, isLoading, refetch } = useGetEssay(id);
  const mutation = useCorrectEssay();
  const { refetch: refetchList } = useListEssays();

  function handleCorrect() {
    mutation.mutate({ id }, {
      onSuccess: () => {
        refetch();
        refetchList();
      },
    });
  }

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-2xl mx-auto">
        <Skeleton className="h-8 w-48 rounded-xl" />
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (!essay) return <p className="text-muted-foreground">Redação não encontrada.</p>;

  const essayAny = essay as any;

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/redacao"><ChevronLeft className="w-5 h-5" /></Link>
        </Button>
        <div>
          <h1 className="text-xl font-bold">{essay.theme}</h1>
          <div className="flex items-center gap-2 mt-1">
            <Badge variant={essay.status === "corrected" ? "default" : "secondary"}>
              {essay.status === "corrected" ? "Corrigida" : "Aguardando correção"}
            </Badge>
            <span className="text-xs text-muted-foreground">{essay.wordCount} palavras</span>
          </div>
        </div>
      </div>

      {/* Essay text */}
      <Card className="border-0 shadow-sm">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="w-4 h-4" /> Sua Redação
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="bg-secondary/50 rounded-xl p-4">
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{essay.text}</p>
          </div>
        </CardContent>
      </Card>

      {/* Correction */}
      {essayAny.status !== "corrected" ? (
        <Card className="border-0 shadow-sm">
          <CardContent className="p-6 text-center">
            <Zap className="w-10 h-10 text-primary mx-auto mb-3" />
            <p className="font-semibold mb-2">Correção não realizada</p>
            <p className="text-muted-foreground text-sm mb-6">Clique para receber a correção detalhada da sua redação.</p>
            <Button onClick={handleCorrect} disabled={mutation.isPending} data-testid="correct-essay">
              {mutation.isPending ? "Corrigindo..." : "Corrigir Agora"}
            </Button>
          </CardContent>
        </Card>
      ) : (
        essayAny.correction && (
          <div className="space-y-4">
            <Card className="border-0 shadow-sm">
              <CardHeader>
                <CardTitle className="text-base">Nota Geral</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-2xl bg-primary/10 flex items-center justify-center">
                    <span className="text-3xl font-bold text-primary">{essayAny.correction.score}</span>
                  </div>
                  <div className="flex-1 space-y-2">
                    <ScoreBar label="Ortografia" value={essayAny.correction.spelling} />
                    <ScoreBar label="Gramática" value={essayAny.correction.grammar} />
                    <ScoreBar label="Argumentação" value={essayAny.correction.argumentation} />
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid sm:grid-cols-2 gap-4">
              <Card className="border-0 shadow-sm border-l-4 border-l-red-400">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-red-600 flex items-center gap-2">
                    <XCircle className="w-4 h-4" /> Pontos a Melhorar
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {essayAny.correction.errors.map((e: string, i: number) => (
                    <p key={i} className="text-sm text-muted-foreground">{e}</p>
                  ))}
                </CardContent>
              </Card>
              <Card className="border-0 shadow-sm border-l-4 border-l-green-500">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-green-600 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" /> Pontos Positivos
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {essayAny.correction.positives.map((p: string, i: number) => (
                    <p key={i} className="text-sm text-muted-foreground">{p}</p>
                  ))}
                </CardContent>
              </Card>
            </div>

            {essayAny.correction.improved && (
              <Card className="border-0 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Zap className="w-4 h-4 text-primary" /> Versão Aprimorada
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="bg-secondary/50 rounded-xl p-4">
                    <p className="text-sm leading-relaxed text-muted-foreground italic">{essayAny.correction.improved}</p>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )
      )}
    </div>
  );
}
