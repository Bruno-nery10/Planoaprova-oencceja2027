import { Link, useRoute } from "wouter";
import { ChevronLeft, CheckCircle2, XCircle, Zap, FileText, Star, TrendingUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetEssay, useCorrectEssay, useListEssays } from "@workspace/api-client-react";

type Competency = { score: number; title: string; comment: string; suggestion: string };

function CompetencyBar({ code, comp }: { code: string; comp: Competency }) {
  const pct = (comp.score / 40) * 100;
  const color =
    comp.score >= 32 ? "bg-green-500" :
    comp.score >= 24 ? "bg-blue-500" :
    comp.score >= 16 ? "bg-amber-500" : "bg-red-400";

  return (
    <div className="space-y-2 p-4 rounded-xl bg-secondary/40">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wide">{code}</span>
            <span className="text-sm font-semibold truncate">{comp.title}</span>
          </div>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{comp.comment}</p>
        </div>
        <div className="shrink-0 text-right">
          <span className="text-xl font-bold">{comp.score}</span>
          <span className="text-xs text-muted-foreground">/40</span>
        </div>
      </div>
      <div className="relative h-2 bg-secondary rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {comp.suggestion && (
        <p className="text-xs text-primary/80 flex items-start gap-1.5">
          <TrendingUp className="w-3 h-3 mt-0.5 shrink-0" />
          {comp.suggestion}
        </p>
      )}
    </div>
  );
}

function ScoreCircle({ score }: { score: number }) {
  const pct = Math.round((score / 200) * 100);
  const color =
    score >= 160 ? "text-green-600" :
    score >= 120 ? "text-blue-600" :
    score >= 80 ? "text-amber-600" : "text-red-500";
  const label =
    score >= 160 ? "Excelente" :
    score >= 120 ? "Bom" :
    score >= 80 ? "Regular" : "Precisa melhorar";

  return (
    <div className="flex flex-col items-center gap-1">
      <div className={`text-5xl font-bold tabular-nums ${color}`}>{score}</div>
      <div className="text-sm text-muted-foreground">de 200 pontos</div>
      <Badge
        variant="outline"
        className={`mt-1 text-xs ${score >= 120 ? "border-green-400 text-green-700" : "border-amber-400 text-amber-700"}`}
      >
        {label}
      </Badge>
      <div className="w-full mt-2">
        <Progress value={pct} className="h-2" />
        <p className="text-xs text-center text-muted-foreground mt-1">{pct}%</p>
      </div>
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
  const correction = essayAny.correction as {
    totalScore: number;
    competencies: { c1: Competency; c2: Competency; c3: Competency; c4: Competency; c5: Competency };
    overall: string;
    strengths: string[];
    improvements: string[];
  } | null;

  const isNewFormat = correction && "totalScore" in correction;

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

      {essayAny.status !== "corrected" ? (
        <Card className="border-0 shadow-sm">
          <CardContent className="p-6 text-center">
            <Zap className="w-10 h-10 text-primary mx-auto mb-3" />
            <p className="font-semibold mb-2">Correção não realizada</p>
            <p className="text-muted-foreground text-sm mb-6">
              Clique para receber a correção completa com avaliação das 5 competências do ENCCEJA.
            </p>
            <Button onClick={handleCorrect} disabled={mutation.isPending} data-testid="correct-essay" size="lg">
              {mutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Corrigindo com IA...
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4 mr-2" />
                  Corrigir com IA
                </>
              )}
            </Button>
            {mutation.isPending && (
              <p className="text-xs text-muted-foreground mt-3">
                Isso pode levar até 30 segundos. Aguarde...
              </p>
            )}
          </CardContent>
        </Card>
      ) : correction && isNewFormat ? (
        <div className="space-y-4">
          <Card className="border-0 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-500" /> Nota Final — ENCCEJA
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ScoreCircle score={correction.totalScore} />
            </CardContent>
          </Card>

          {correction.overall && (
            <Card className="border-0 shadow-sm border-l-4 border-l-primary">
              <CardContent className="p-4">
                <p className="text-sm text-foreground leading-relaxed">{correction.overall}</p>
              </CardContent>
            </Card>
          )}

          <Card className="border-0 shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Avaliação por Competência</CardTitle>
              <p className="text-xs text-muted-foreground">Cada competência vale 0 a 40 pontos</p>
            </CardHeader>
            <CardContent className="space-y-3">
              {(["c1", "c2", "c3", "c4", "c5"] as const).map(key => (
                <CompetencyBar key={key} code={key.toUpperCase()} comp={correction.competencies[key]} />
              ))}
            </CardContent>
          </Card>

          <div className="grid sm:grid-cols-2 gap-4">
            <Card className="border-0 shadow-sm border-l-4 border-l-green-500">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-green-700 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> Pontos Fortes
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {correction.strengths?.map((s: string, i: number) => (
                  <p key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                    <span className="text-green-500 mt-0.5">✓</span> {s}
                  </p>
                ))}
              </CardContent>
            </Card>
            <Card className="border-0 shadow-sm border-l-4 border-l-amber-400">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-amber-700 flex items-center gap-2">
                  <XCircle className="w-4 h-4" /> A Melhorar
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {correction.improvements?.map((m: string, i: number) => (
                  <p key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                    <TrendingUp className="w-3 h-3 text-amber-500 mt-1 shrink-0" /> {m}
                  </p>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : correction ? (
        <Card className="border-0 shadow-sm">
          <CardContent className="p-6 text-center text-muted-foreground text-sm">
            Esta redação tem correção no formato antigo. Corrija novamente para ver o resultado detalhado.
            <div className="mt-4">
              <Button onClick={handleCorrect} disabled={mutation.isPending} variant="outline">
                {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Recorrigir com IA
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
