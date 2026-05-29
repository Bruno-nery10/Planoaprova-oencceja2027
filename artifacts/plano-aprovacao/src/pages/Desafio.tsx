import { useState } from "react";
import { Zap, CheckCircle2, XCircle, Trophy, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetDailyChallenge, useAnswerDailyChallenge } from "@workspace/api-client-react";

const altKeys = ["A", "B", "C", "D", "E"];

export default function Desafio() {
  const { data: challenge, isLoading, refetch } = useGetDailyChallenge();
  const mutation = useAnswerDailyChallenge();
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<{ correct: boolean; correctKey: string; explanation: string; pointsEarned: number } | null>(null);

  function handleAnswer(key: string) {
    if (selected || challenge?.completed) return;
    setSelected(key);
    mutation.mutate(
      { data: { selectedKey: key } },
      {
        onSuccess: (data: any) => {
          setResult(data);
          refetch();
        },
      }
    );
  }

  const today = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const capitalizedToday = today.charAt(0).toUpperCase() + today.slice(1);

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-2xl mx-auto">
        <Skeleton className="h-8 w-48 rounded-xl" />
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-60 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <Zap className="w-6 h-6 text-primary" />
          <h1 className="text-2xl md:text-3xl font-bold">Desafio do Dia</h1>
        </div>
        <div className="flex items-center gap-2 text-muted-foreground text-sm">
          <Calendar className="w-4 h-4" />
          <span>{capitalizedToday}</span>
        </div>
      </div>

      {!challenge ? (
        <Card className="border-0 shadow-sm">
          <CardContent className="p-10 text-center">
            <Zap className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="font-semibold mb-2">Sem desafio hoje</p>
            <p className="text-muted-foreground text-sm">Volte amanhã para o próximo desafio!</p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Motivational */}
          <Card className="border-0 shadow-sm bg-gradient-to-r from-primary/5 to-accent/10">
            <CardContent className="p-5">
              <p className="text-sm italic text-muted-foreground">"{challenge.motivationalPhrase}"</p>
            </CardContent>
          </Card>

          {/* News context */}
          <Card className="border-0 shadow-sm">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2">
                <Badge variant="secondary">Contexto do Dia</Badge>
              </div>
              <CardTitle className="text-base font-bold">{challenge.newsHeadline}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground leading-relaxed">{challenge.newsBody}</p>
            </CardContent>
          </Card>

          {/* Question */}
          <Card className="border-0 shadow-sm">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <Badge>Questão do Desafio</Badge>
                {challenge.completed && <Badge variant="default" className="bg-green-500">Completado!</Badge>}
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <p className="font-medium leading-relaxed">{challenge.question?.statement}</p>

              <div className="space-y-2">
                {((challenge.question?.alternatives as any[]) || []).map((alt: any, idx: number) => {
                  const isSelected = selected === alt.key || (challenge.completed && result?.correctKey === alt.key);
                  const isCorrect = result?.correctKey === alt.key || (challenge.completed && challenge.question?.explanation && alt.key === result?.correctKey);
                  const isWrong = selected === alt.key && result && !result.correct;
                  const showCorrect = (result || challenge.completed) && result?.correctKey === alt.key;

                  return (
                    <button
                      key={alt.key}
                      data-testid={`daily-alt-${alt.key}`}
                      onClick={() => handleAnswer(alt.key)}
                      disabled={!!selected || challenge.completed}
                      className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3 ${
                        result || challenge.completed
                          ? showCorrect
                            ? "border-green-500 bg-green-50"
                            : selected === alt.key && !result?.correct
                              ? "border-red-400 bg-red-50"
                              : "border-border opacity-60"
                          : "border-border hover:border-primary/50 hover:bg-secondary/50"
                      }`}
                    >
                      <span className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                        showCorrect
                          ? "bg-green-500 text-white"
                          : selected === alt.key && result && !result.correct
                            ? "bg-red-400 text-white"
                            : "bg-muted text-muted-foreground"
                      }`}>
                        {altKeys[idx]}
                      </span>
                      <span className="text-sm pt-0.5">{alt.text}</span>
                      {showCorrect && <CheckCircle2 className="w-5 h-5 text-green-500 ml-auto shrink-0" />}
                      {selected === alt.key && result && !result.correct && <XCircle className="w-5 h-5 text-red-400 ml-auto shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {(result || (challenge.completed && challenge.question?.explanation)) && (
                <div className="space-y-3">
                  <div className={`p-4 rounded-xl ${result?.correct ? "bg-green-50 border border-green-200" : "bg-red-50 border border-red-200"}`}>
                    {result && (
                      <p className={`font-bold mb-1 ${result.correct ? "text-green-700" : "text-red-700"}`}>
                        {result.correct ? "Correto!" : "Errado"}
                      </p>
                    )}
                    <p className="text-sm text-muted-foreground">{challenge.question?.explanation}</p>
                  </div>

                  {(result?.pointsEarned ?? 0) > 0 && (
                    <div className="flex items-center gap-3 p-3 rounded-xl bg-amber-50 border border-amber-200">
                      <Trophy className="w-5 h-5 text-amber-600" />
                      <p className="text-sm font-medium text-amber-700">+{result?.pointsEarned} pontos ganhos!</p>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Mini challenge */}
          {challenge.miniChallenge && (
            <Card className="border-0 shadow-sm border-l-4 border-l-primary">
              <CardHeader>
                <CardTitle className="text-sm text-primary">Mini Desafio Extra</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{challenge.miniChallenge}</p>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
