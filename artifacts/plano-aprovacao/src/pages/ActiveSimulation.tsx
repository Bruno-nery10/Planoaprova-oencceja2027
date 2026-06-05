import { useState } from "react";
import { Link, useRoute } from "wouter";
import { ChevronLeft, CheckCircle2, XCircle, ArrowRight, Trophy, ChevronDown, ChevronUp, Lightbulb, AlertTriangle, Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetSimulation, useSubmitSimulation, useGetSimulationGabarito } from "@workspace/api-client-react";

const altLabels = ["A", "B", "C", "D", "E"];

interface GabaritoItem {
  questionId: number;
  statement: string;
  alternatives: Array<{ key: string; text: string }>;
  selectedKey: string | null;
  correctKey: string;
  correct: boolean;
  explanation: string;
}

function AlternativeRow({ alt, label, isCorrect, isSelected }: {
  alt: { key: string; text: string };
  label: string;
  isCorrect: boolean;
  isSelected: boolean;
}) {
  const wrongSelected = isSelected && !isCorrect;
  const showCorrect = isCorrect;

  let rowClass = "flex items-start gap-3 p-3 rounded-xl border text-sm ";
  let labelClass = "w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ";

  if (showCorrect) {
    rowClass += "border-emerald-300 bg-emerald-50";
    labelClass += "bg-emerald-500 text-white";
  } else if (wrongSelected) {
    rowClass += "border-red-300 bg-red-50";
    labelClass += "bg-red-500 text-white";
  } else {
    rowClass += "border-border bg-card";
    labelClass += "bg-muted text-muted-foreground";
  }

  return (
    <div className={rowClass}>
      <span className={labelClass}>{label}</span>
      <span className="flex-1 leading-relaxed">{alt.text}</span>
      {showCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />}
      {wrongSelected && <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />}
    </div>
  );
}

function GabaritoQuestionCard({ item, index }: { item: GabaritoItem; index: number }) {
  const [open, setOpen] = useState(true);
  const alternatives = item.alternatives as Array<{ key: string; text: string }>;

  return (
    <Card className={`border-0 shadow-sm ${item.correct ? "border-l-4 border-l-emerald-500" : "border-l-4 border-l-red-400"}`}>
      <CardHeader
        className="pb-2 cursor-pointer select-none"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-start gap-3">
          {item.correct
            ? <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            : <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />}
          <span className="text-sm font-semibold flex-1 leading-snug">
            {index + 1}. {item.statement}
          </span>
          {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />}
        </div>
        {!item.correct && item.selectedKey && (
          <div className="pl-8 flex flex-wrap gap-4 text-xs mt-1">
            <span className="text-red-600 font-medium">
              Sua resposta: <strong>{item.selectedKey.toUpperCase()}</strong>
            </span>
            <span className="text-emerald-700 font-medium">
              Correta: <strong>{item.correctKey.toUpperCase()}</strong>
            </span>
          </div>
        )}
        {!item.selectedKey && (
          <p className="pl-8 text-xs text-muted-foreground mt-1">Não respondida</p>
        )}
      </CardHeader>
      {open && (
        <CardContent className="space-y-2 pt-0">
          {alternatives.map((alt, idx) => (
            <AlternativeRow
              key={alt.key}
              alt={alt}
              label={altLabels[idx] ?? alt.key}
              isCorrect={alt.key === item.correctKey}
              isSelected={alt.key === item.selectedKey}
            />
          ))}
          {item.explanation && (
            <div className="flex items-start gap-2 mt-3 p-3 bg-blue-50 border border-blue-100 rounded-xl">
              <Lightbulb className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <p className="text-xs text-blue-800 leading-relaxed">{item.explanation}</p>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}

function GabaritoSection({ items }: { items: GabaritoItem[] }) {
  const [expanded, setExpanded] = useState(true);
  const correct = items.filter(i => i.correct).length;

  return (
    <div>
      <button
        onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center justify-between p-4 bg-card rounded-2xl border shadow-sm hover:bg-muted/30 transition-colors"
      >
        <div className="flex items-center gap-2">
          <span className="text-lg">📋</span>
          <span className="font-bold text-base">Ver Gabarito Comentado</span>
          <Badge variant="secondary" className="ml-1 text-xs">
            {correct}/{items.length} corretas
          </Badge>
        </div>
        {expanded
          ? <ChevronUp className="w-5 h-5 text-muted-foreground" />
          : <ChevronDown className="w-5 h-5 text-muted-foreground" />}
      </button>

      {expanded && (
        <div className="space-y-3 mt-3">
          {items.map((item, i) => (
            <GabaritoQuestionCard key={item.questionId} item={item} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ActiveSimulation() {
  const [, params] = useRoute("/simulation/:id");
  const id = parseInt(params?.id || "0");

  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitResult, setSubmitResult] = useState<any>(null);
  const [showConfirm, setShowConfirm] = useState(false);

  const { data: sim, isLoading } = useGetSimulation(id);
  const mutation = useSubmitSimulation();
  // Only fetch gabarito for already-completed simulations (not needed for fresh submit)
  const gabaritoSimId = (!submitted && sim?.status === "completed") ? id : 0;
  const { data: gabaritoData } = useGetSimulationGabarito(gabaritoSimId);

  const questions = sim?.questions || [];
  const q = questions[current];
  const answeredCount = Object.keys(answers).length;
  const unansweredCount = questions.length - answeredCount;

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
          setShowConfirm(false);
        },
      }
    );
  }

  function handleFinishClick() {
    if (unansweredCount > 0) {
      setShowConfirm(true);
    } else {
      handleSubmit();
    }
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

  // --- RESULTS SCREEN ---
  const isCompleted = sim.status === "completed" || !!submitResult;
  if (isCompleted) {
    const result = submitResult || sim;
    const pct = result.score ?? 0;

    // Build gabarito items from best available source:
    // 1. Fresh submit result (has details + questions already loaded)
    // 2. Persisted gabarito from API
    // 3. Questions-only fallback (no user answers available)
    let gabaritoItems: GabaritoItem[] = [];

    if (submitResult?.details && questions.length > 0) {
      const questionMap = new Map(questions.map((q: any) => [q.id, q]));
      gabaritoItems = submitResult.details.map((d: any) => {
        const q: any = questionMap.get(d.questionId);
        return {
          questionId: d.questionId,
          statement: q?.statement ?? "",
          alternatives: (q?.alternatives ?? []) as Array<{ key: string; text: string }>,
          selectedKey: d.selectedKey,
          correctKey: d.correctKey,
          correct: d.correct,
          explanation: d.explanation ?? q?.explanation ?? "",
        };
      }).filter((i: GabaritoItem) => i.statement);
    } else if (gabaritoData?.items && gabaritoData.items.length > 0) {
      gabaritoItems = gabaritoData.items.map((item: any) => ({
        questionId: item.questionId,
        statement: item.statement,
        alternatives: item.alternatives as Array<{ key: string; text: string }>,
        selectedKey: item.selectedKey,
        correctKey: item.correctKey,
        correct: item.correct,
        explanation: item.explanation,
      }));
    } else if (questions.length > 0) {
      // Fallback: show questions with correct answer highlighted but no user selection
      gabaritoItems = questions.map((q: any) => ({
        questionId: q.id,
        statement: q.statement,
        alternatives: (q.alternatives ?? []) as Array<{ key: string; text: string }>,
        selectedKey: null,
        correctKey: q.correctKey ?? "",
        correct: false,
        explanation: q.explanation ?? "",
      }));
    }

    return (
      <div className="space-y-6 max-w-2xl mx-auto">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/simulation"><ChevronLeft className="w-5 h-5" /></Link>
          </Button>
          <h1 className="text-xl font-bold">Resultado do Simulado</h1>
        </div>

        {/* Score card */}
        <Card className="border-0 shadow-sm">
          <CardContent className="p-8 text-center">
            <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4 ${pct >= 60 ? "bg-emerald-100" : "bg-red-50"}`}>
              <Trophy className={`w-10 h-10 ${pct >= 60 ? "text-emerald-600" : "text-red-400"}`} />
            </div>
            <p className="text-5xl font-black mb-1">{pct.toFixed(0)}%</p>
            <p className="text-muted-foreground mb-4 text-sm">
              {result.correctCount ?? 0}/{result.totalQuestions ?? questions.length} acertos
            </p>
            <Progress value={pct} className="h-3 mb-5 max-w-xs mx-auto" />
            <p className={`font-semibold mb-6 ${pct >= 60 ? "text-emerald-600" : "text-orange-500"}`}>
              {pct >= 60
                ? "🎉 Parabéns! Você seria aprovado com essa nota."
                : "💪 Continue praticando — você está evoluindo!"}
            </p>
            <div className="flex gap-3 justify-center flex-wrap">
              <Button variant="outline" asChild>
                <Link href="/simulation">Voltar aos Simulados</Link>
              </Button>
              <Button asChild>
                <Link href="/rooms">Praticar Questões</Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Gabarito comentado */}
        {gabaritoItems.length > 0 && <GabaritoSection items={gabaritoItems} />}
      </div>
    );
  }

  // --- SIMULATION IN PROGRESS ---
  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Confirmation overlay */}
      {showConfirm && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <Card className="max-w-sm w-full border-0 shadow-xl">
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                </div>
                <div>
                  <h3 className="font-bold text-base">Finalizar simulado?</h3>
                  <p className="text-sm text-muted-foreground">
                    {unansweredCount} questão{unansweredCount !== 1 ? "ões" : ""} sem resposta
                  </p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Questões não respondidas serão contadas como erradas na sua nota final.
              </p>
              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => setShowConfirm(false)}>
                  Voltar
                </Button>
                <Button
                  className="flex-1"
                  onClick={handleSubmit}
                  disabled={mutation.isPending}
                  data-testid="submit-simulation"
                >
                  {mutation.isPending ? "Enviando..." : "Finalizar mesmo assim"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/simulation"><ChevronLeft className="w-5 h-5" /></Link>
        </Button>
        <div className="flex-1">
          <div className="flex items-center justify-between mb-1">
            <span className="font-bold text-sm">
              Simulado {sim.id} — {sim.level === "EF" ? "Ensino Fundamental" : "Ensino Médio"}
            </span>
            <span className="text-sm text-muted-foreground">{answeredCount}/{questions.length} respondidas</span>
          </div>
          <Progress value={(answeredCount / questions.length) * 100} className="h-1.5" />
        </div>
      </div>

      <Card className="border-0 shadow-sm">
        <CardContent className="p-6 space-y-6">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1">
              <Badge variant="secondary" className="mb-3">{q?.topic}</Badge>
              <p className="font-medium leading-relaxed">
                <span className="text-muted-foreground text-sm mr-2">{current + 1}.</span>
                {q?.statement}
              </p>
            </div>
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
                    {altLabels[idx]}
                  </span>
                  <span className="text-sm pt-0.5">{alt.text}</span>
                </button>
              );
            })}
          </div>

          <div className="flex gap-3">
            {current > 0 && (
              <Button variant="outline" onClick={() => setCurrent(c => c - 1)}>
                <ChevronLeft className="w-4 h-4" />
              </Button>
            )}
            {current < questions.length - 1 ? (
              <Button className="flex-1" onClick={() => setCurrent(c => c + 1)}>
                Próxima <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            ) : (
              <Button className="flex-1" onClick={handleFinishClick} disabled={mutation.isPending} data-testid="submit-simulation">
                <Flag className="w-4 h-4 mr-2" />
                {mutation.isPending ? "Enviando..." : "Finalizar Simulado"}
              </Button>
            )}
          </div>

          {/* Question navigator */}
          <div className="space-y-2 pt-2 border-t">
            <div className="flex flex-wrap gap-1.5">
              {questions.map((qq: any, idx: number) => (
                <button
                  key={qq.id}
                  onClick={() => setCurrent(idx)}
                  className={`w-8 h-8 rounded-lg text-xs font-bold transition-all ${
                    answers[qq.id]
                      ? current === idx
                        ? "bg-primary text-primary-foreground ring-2 ring-primary ring-offset-1"
                        : "bg-primary/80 text-primary-foreground"
                      : current === idx
                      ? "bg-secondary border-2 border-primary text-primary"
                      : "bg-secondary text-muted-foreground"
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
            {unansweredCount > 0 && (
              <p className="text-xs text-muted-foreground">
                {unansweredCount} questão{unansweredCount !== 1 ? "ões" : ""} ainda sem resposta
              </p>
            )}
            {/* Always-visible finish button */}
            <Button
              variant={unansweredCount === 0 ? "default" : "outline"}
              className="w-full mt-1"
              onClick={handleFinishClick}
              disabled={mutation.isPending || answeredCount === 0}
              data-testid="submit-simulation-nav"
            >
              <Flag className="w-4 h-4 mr-2" />
              {mutation.isPending
                ? "Enviando..."
                : unansweredCount === 0
                ? "Finalizar Simulado"
                : `Finalizar (${answeredCount}/${questions.length} respondidas)`}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
