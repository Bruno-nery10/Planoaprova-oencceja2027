import { useState } from "react";
import { Link, useRoute, useLocation } from "wouter";
import { ChevronLeft, CheckCircle2, XCircle, ArrowRight, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetSimulation, useSubmitSimulation } from "@workspace/api-client-react";

const altKeys = ["A", "B", "C", "D", "E"];

export default function ActiveSimulation() {
  const [, params] = useRoute("/simulation/:id");
  const id = parseInt(params?.id || "0");
  const [, setLocation] = useLocation();

  const { data: sim, isLoading } = useGetSimulation(id);
  const mutation = useSubmitSimulation();

  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitResult, setSubmitResult] = useState<any>(null);

  const questions = sim?.questions || [];
  const q = questions[current];

  function selectAnswer(questionId: number, key: string) {
    if (submitted) return;
    setAnswers(prev => ({ ...prev, [questionId]: key }));
  }

  function handleSubmit() {
    const answersArray = Object.entries(answers).map(([questionId, selectedKey]) => ({
      questionId: parseInt(questionId),
      selectedKey,
    }));
    mutation.mutate(
      { id, data: { answers: answersArray } },
      {
        onSuccess: (data: any) => {
          setSubmitted(true);
          setSubmitResult(data);
        },
      }
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-2xl mx-auto">
        <Skeleton className="h-8 w-48 rounded-xl" />
        <Skeleton className="h-60 rounded-2xl" />
      </div>
    );
  }

  if (!sim) return <p className="text-muted-foreground">Simulado não encontrado.</p>;

  // Completed - show results
  if (sim.status === "completed" || submitResult) {
    const result = submitResult || sim;
    const pct = result.score ?? 0;
    return (
      <div className="space-y-6 max-w-2xl mx-auto">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/simulation"><ChevronLeft className="w-5 h-5" /></Link>
          </Button>
          <h1 className="text-xl font-bold">Resultado do Simulado</h1>
        </div>

        <Card className="border-0 shadow-sm text-center">
          <CardContent className="p-10">
            <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4 ${pct >= 60 ? "bg-green-100" : "bg-red-50"}`}>
              <Trophy className={`w-10 h-10 ${pct >= 60 ? "text-green-600" : "text-red-400"}`} />
            </div>
            <p className="text-4xl font-bold mb-1">{pct.toFixed(0)}%</p>
            <p className="text-muted-foreground mb-2">{result.correctCount}/{result.totalQuestions} acertos</p>
            <Progress value={pct} className="h-3 mb-6 max-w-xs mx-auto" />
            <p className={`font-semibold mb-6 ${pct >= 60 ? "text-green-600" : "text-orange-500"}`}>
              {pct >= 60 ? "Parabéns! Você seria aprovado com essa nota." : "Continue praticando — você está evoluindo!"}
            </p>
            <Button asChild><Link href="/simulation">Voltar aos Simulados</Link></Button>
          </CardContent>
        </Card>

        {/* Answer review */}
        {result.details && (
          <div className="space-y-3">
            <h2 className="font-bold text-lg">Revisão das Questões</h2>
            {questions.map((q: any, idx: number) => {
              const detail = result.details?.find((d: any) => d.questionId === q.id);
              const isCorrect = detail?.correct;
              return (
                <Card key={q.id} className={`border-0 shadow-sm ${isCorrect ? "border-l-4 border-l-green-500" : "border-l-4 border-l-red-400"}`}>
                  <CardContent className="p-4">
                    <div className="flex items-start gap-3 mb-3">
                      {isCorrect ? <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" /> : <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />}
                      <p className="text-sm font-medium">{idx + 1}. {q.statement}</p>
                    </div>
                    {q.explanation && <p className="text-xs text-muted-foreground pl-8">{q.explanation}</p>}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/simulation"><ChevronLeft className="w-5 h-5" /></Link>
        </Button>
        <div className="flex-1">
          <div className="flex items-center justify-between mb-1">
            <span className="font-bold text-sm">Simulado {sim.id} — {sim.level === "EF" ? "Ensino Fundamental" : "Ensino Médio"}</span>
            <span className="text-sm text-muted-foreground">{current + 1}/{questions.length}</span>
          </div>
          <Progress value={((current + 1) / questions.length) * 100} className="h-1.5" />
        </div>
      </div>

      <Card className="border-0 shadow-sm">
        <CardContent className="p-6 space-y-6">
          <div>
            <Badge variant="secondary" className="mb-3">{q?.topic}</Badge>
            <p className="font-medium leading-relaxed">{q?.statement}</p>
          </div>

          <div className="space-y-2">
            {((q?.alternatives as any[]) || []).map((alt: any, idx: number) => {
              const isSelected = answers[q?.id] === alt.key;
              return (
                <button
                  key={alt.key}
                  data-testid={`alt-${alt.key}`}
                  onClick={() => selectAnswer(q.id, alt.key)}
                  className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3 ${isSelected ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"}`}
                >
                  <span className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${isSelected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                    {altKeys[idx]}
                  </span>
                  <span className="text-sm pt-0.5">{alt.text}</span>
                </button>
              );
            })}
          </div>

          <div className="flex gap-3">
            {current < questions.length - 1 ? (
              <Button
                className="flex-1"
                onClick={() => setCurrent(c => c + 1)}
                disabled={!answers[q?.id]}
              >
                Próxima <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            ) : (
              <Button
                className="flex-1"
                onClick={handleSubmit}
                disabled={mutation.isPending || Object.keys(answers).length < questions.length}
                data-testid="submit-simulation"
              >
                {mutation.isPending ? "Enviando..." : "Finalizar Simulado"}
              </Button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {questions.map((q: any, idx: number) => (
              <button
                key={q.id}
                onClick={() => setCurrent(idx)}
                className={`w-8 h-8 rounded-lg text-xs font-bold transition-all ${answers[q.id] ? "bg-primary text-primary-foreground" : current === idx ? "bg-secondary border-2 border-primary" : "bg-secondary text-muted-foreground"}`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
