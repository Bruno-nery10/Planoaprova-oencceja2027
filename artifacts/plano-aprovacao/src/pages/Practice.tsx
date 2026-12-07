import { useState } from "react";
import { Link, useRoute } from "wouter";
import { ChevronLeft, CheckCircle2, XCircle, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetRoom, useGetRoomQuestions, useAnswerQuestion } from "@workspace/api-client-react";

export default function Practice() {
  const [, params] = useRoute("/rooms/:id/practice");
  const roomIdStr = params?.id || "";
  const id = parseInt(roomIdStr);

  const { data: room } = useGetRoom(id);
  const { data: allQuestions, isLoading } = useGetRoomQuestions(id);

  const [selectedTopic, setSelectedTopic] = useState<string>("Todos");
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<{ correct: boolean; correctKey: string; explanation: string } | null>(null);
  const [score, setScore] = useState({ correct: 0, total: 0 });

  const mutation = useAnswerQuestion();

  const topics = Array.from(new Set(((allQuestions as any[]) || []).map((item) => item.topic).filter(Boolean)));
  const questions =
    selectedTopic === "Todos"
      ? allQuestions
      : (allQuestions || []).filter((item: any) => item.topic === selectedTopic);

  const q = questions?.[current];
  const total = questions?.length || 0;

  function handleAnswer(key: string) {
    if (selected || !q) return;
    setSelected(key);
    mutation.mutate(
      { id: q.id, data: { selectedKey: key } },
      {
        onSuccess: (data: any) => {
          setResult({ correct: data.correct, correctKey: data.correctKey, explanation: data.explanation });
          setScore(s => ({ correct: s.correct + (data.correct ? 1 : 0), total: s.total + 1 }));
        },
      }
    );
  }

  function handleNext() {
    if (current < total - 1) {
      setCurrent(c => c + 1);
      setSelected(null);
      setResult(null);
    }
  }

  const altKeys = ["A", "B", "C", "D", "E"];

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48 rounded-xl" />
        <Skeleton className="h-60 rounded-2xl" />
      </div>
    );
  }

  if (!questions || questions.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link href={`/rooms/${roomIdStr}`}><ChevronLeft className="w-5 h-5" /></Link>
          </Button>
          <h1 className="text-xl font-bold">Praticar Questões</h1>
        </div>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-10 text-center">
            <p className="font-semibold mb-2">Sem questões disponíveis</p>
            <p className="text-muted-foreground text-sm">Questões para esta sala ainda estão sendo preparadas.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (current >= total) {
    return (
      <div className="space-y-6 max-w-xl mx-auto text-center">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link href={`/rooms/${id}`}><ChevronLeft className="w-5 h-5" /></Link>
          </Button>
          <h1 className="text-xl font-bold">Sessão Concluída!</h1>
        </div>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-10">
            <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-10 h-10 text-primary" />
            </div>
            <p className="text-3xl font-bold mb-2">{score.correct}/{score.total}</p>
            <p className="text-muted-foreground mb-6">questões corretas</p>
            <Progress value={(score.correct / score.total) * 100} className="h-3 mb-6" />
            <div className="flex gap-3 justify-center">
              <Button onClick={() => { setCurrent(0); setSelected(null); setResult(null); setScore({ correct: 0, total: 0 }); }}>
                Tentar Novamente
              </Button>
              <Button variant="outline" asChild>
                <Link href={`/rooms/${id}`}>Voltar à Sala</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link href={`/rooms/${id}`}><ChevronLeft className="w-5 h-5" /></Link>
        </Button>
        <div className="flex-1">
          <div className="flex items-center justify-between mb-1">
            <h1 className="text-lg font-bold">{room?.name}</h1>
            <span className="text-sm text-muted-foreground">{current + 1}/{total}</span>
          </div>
          <Progress value={((current) / total) * 100} className="h-1.5" />
        </div>
      </div>

      {topics.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {["Todos", ...topics].map((topicName) => (
            <button
              key={topicName}
              type="button"
              onClick={() => {
                setSelectedTopic(topicName);
                setCurrent(0);
                setSelected(null);
                setResult(null);
                setScore({ correct: 0, total: 0 });
              }}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                selectedTopic === topicName
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground hover:bg-secondary/80"
              }`}
            >
              {topicName}
            </button>
          ))}
        </div>
      )}

      <Card className="border-0 shadow-sm">
        <CardContent className="p-6 space-y-6">
          <div>
            <Badge variant="secondary" className="mb-3">{q?.topic}</Badge>
            <p className="font-medium leading-relaxed">{q?.statement}</p>
          </div>

          <div className="space-y-2">
            {((q?.alternatives as any[]) || []).map((alt: any, idx: number) => {
              const isSelected = selected === alt.key;
              const isCorrect = result?.correctKey === alt.key;
              const isWrong = isSelected && !result?.correct;

              return (
                <button
                  key={alt.key}
                  data-testid={`alternative-${alt.key}`}
                  onClick={() => handleAnswer(alt.key)}
                  disabled={!!selected}
                  className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3 ${
                    selected
                      ? isCorrect
                        ? "border-green-500 bg-green-50"
                        : isWrong
                          ? "border-red-400 bg-red-50"
                          : "border-border opacity-60"
                      : "border-border hover:border-primary/50 hover:bg-secondary/50"
                  }`}
                >
                  <span className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                    selected
                      ? isCorrect
                        ? "bg-green-500 text-white"
                        : isWrong
                          ? "bg-red-400 text-white"
                          : "bg-muted text-muted-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}>
                    {altKeys[idx]}
                  </span>
                  <span className="text-sm pt-0.5">{alt.text}</span>
                  {selected && isCorrect && <CheckCircle2 className="w-5 h-5 text-green-500 ml-auto shrink-0" />}
                  {selected && isWrong && <XCircle className="w-5 h-5 text-red-400 ml-auto shrink-0" />}
                </button>
              );
            })}
          </div>

          {result && (
            <div className={`p-4 rounded-xl ${result.correct ? "bg-green-50 border border-green-200" : "bg-red-50 border border-red-200"}`}>
              <p className={`font-bold mb-1 ${result.correct ? "text-green-700" : "text-red-700"}`}>
                {result.correct ? "Correto!" : "Errado"}
              </p>
              <p className="text-sm text-muted-foreground">{result.explanation}</p>
            </div>
          )}

          {result && (
            <Button
              data-testid="next-question"
              onClick={current < total - 1 ? handleNext : () => setCurrent(total)}
              className="w-full"
            >
              {current < total - 1 ? "Próxima Questão" : "Ver Resultado"}
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
