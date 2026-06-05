import { useState } from "react";
import { Link } from "wouter";
import { Trophy, Medal, Star, Crown, ChevronLeft, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetRanking } from "@workspace/api-client-react";

type Tab = "weekly" | "allTime";

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) return <div className="w-8 h-8 rounded-full bg-amber-400 flex items-center justify-center shrink-0"><Crown className="w-4 h-4 text-white" /></div>;
  if (rank === 2) return <div className="w-8 h-8 rounded-full bg-slate-400 flex items-center justify-center shrink-0"><Medal className="w-4 h-4 text-white" /></div>;
  if (rank === 3) return <div className="w-8 h-8 rounded-full bg-amber-700 flex items-center justify-center shrink-0"><Medal className="w-4 h-4 text-white" /></div>;
  return (
    <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center shrink-0">
      <span className="text-xs font-bold text-muted-foreground">#{rank}</span>
    </div>
  );
}

function Avatar({ name, avatarUrl, isCurrentUser }: { name: string; avatarUrl?: string | null; isCurrentUser: boolean }) {
  return avatarUrl ? (
    <img src={avatarUrl} alt={name} className={`w-10 h-10 rounded-full object-cover border-2 ${isCurrentUser ? "border-primary" : "border-border"}`} />
  ) : (
    <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm border-2 ${isCurrentUser ? "bg-primary/20 text-primary border-primary" : "bg-secondary text-muted-foreground border-border"}`}>
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

function RankingList({ entries, isCurrentUser: _cu }: { entries: any[]; isCurrentUser?: boolean }) {
  if (entries.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <Trophy className="w-12 h-12 mx-auto mb-3 opacity-30" />
        <p className="text-sm">Nenhum dado disponível ainda.</p>
        <p className="text-xs mt-1">Responda questões para aparecer no ranking!</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {entries.map((entry: any) => (
        <div
          key={entry.rank}
          className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${entry.isCurrentUser
            ? "bg-primary/5 border-primary/30 shadow-sm"
            : "bg-card border-border hover:border-border/80"}`}
        >
          <RankBadge rank={entry.rank} />
          <Avatar name={entry.name} avatarUrl={entry.avatarUrl} isCurrentUser={entry.isCurrentUser} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className={`font-semibold text-sm truncate ${entry.isCurrentUser ? "text-primary" : ""}`}>
                {entry.name}
              </p>
              {entry.isCurrentUser && (
                <Badge variant="outline" className="text-[10px] border-primary text-primary shrink-0">Você</Badge>
              )}
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className={`font-black text-base ${entry.isCurrentUser ? "text-primary" : ""}`}>
              {entry.points.toLocaleString("pt-BR")}
            </p>
            <p className="text-[10px] text-muted-foreground">pontos</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function UserPositionBanner({ position, points, label }: { position: number | null; points: number; label: string }) {
  if (!position) {
    return (
      <div className="bg-secondary/50 rounded-xl p-4 border border-dashed border-border text-center">
        <p className="text-sm text-muted-foreground">Você ainda não está no {label}. Responda questões para aparecer!</p>
      </div>
    );
  }

  const isTop10 = position <= 10;
  return (
    <div className={`rounded-xl p-4 border flex items-center gap-4 ${isTop10 ? "bg-primary/5 border-primary/20" : "bg-secondary/50 border-border"}`}>
      <div className={`w-12 h-12 rounded-full flex items-center justify-center font-black text-lg shrink-0 ${isTop10 ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>
        #{position}
      </div>
      <div className="flex-1">
        <p className={`font-bold text-sm ${isTop10 ? "text-primary" : ""}`}>
          {isTop10 ? `Você está no top ${position}!` : `Sua posição: #${position}`}
        </p>
        <p className="text-xs text-muted-foreground">{points.toLocaleString("pt-BR")} pontos · {label}</p>
      </div>
      {!isTop10 && (
        <div className="text-right shrink-0">
          <TrendingUp className="w-5 h-5 text-muted-foreground" />
        </div>
      )}
    </div>
  );
}

export default function Ranking() {
  const [tab, setTab] = useState<Tab>("weekly");
  const { data: ranking, isLoading } = useGetRanking();

  const entries = tab === "weekly" ? (ranking?.weekly ?? []) : (ranking?.allTime ?? []);
  const position = tab === "weekly" ? ranking?.userWeeklyPosition : ranking?.userAllTimePosition;
  const points = tab === "weekly" ? (ranking?.userWeeklyPoints ?? 0) : (ranking?.userAllTimePoints ?? 0);
  const tabLabel = tab === "weekly" ? "ranking semanal" : "ranking geral";

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild className="shrink-0">
          <Link href="/dashboard"><ChevronLeft className="w-5 h-5" /></Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Trophy className="w-6 h-6 text-amber-500" />
            Ranking de Alunos
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">Veja quem está estudando mais!</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 bg-secondary/50 p-1 rounded-xl">
        <button
          onClick={() => setTab("weekly")}
          className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-semibold transition-all ${tab === "weekly" ? "bg-card shadow text-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          📅 Esta Semana
        </button>
        <button
          onClick={() => setTab("allTime")}
          className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-semibold transition-all ${tab === "allTime" ? "bg-card shadow text-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          🏆 Todos os Tempos
        </button>
      </div>

      {/* User position banner */}
      {!isLoading && ranking && (
        <UserPositionBanner position={position ?? null} points={points} label={tabLabel} />
      )}

      {/* Top 3 podium */}
      {!isLoading && entries.length >= 3 && (
        <Card className="border-0 shadow-sm bg-gradient-to-b from-amber-50 to-white">
          <CardContent className="pt-6 pb-4">
            <div className="flex items-end justify-center gap-3">
              {/* 2nd */}
              <div className="flex flex-col items-center gap-2 flex-1">
                <Avatar name={entries[1].name} avatarUrl={entries[1].avatarUrl} isCurrentUser={entries[1].isCurrentUser} />
                <div className="text-center">
                  <p className="text-xs font-bold truncate max-w-20">{entries[1].name.split(" ")[0]}</p>
                  <p className="text-xs text-muted-foreground">{entries[1].points.toLocaleString("pt-BR")} pts</p>
                </div>
                <div className="w-full bg-slate-200 rounded-t-lg h-14 flex items-center justify-center">
                  <span className="text-2xl font-black text-slate-500">2</span>
                </div>
              </div>
              {/* 1st */}
              <div className="flex flex-col items-center gap-2 flex-1">
                <Crown className="w-6 h-6 text-amber-400" />
                <Avatar name={entries[0].name} avatarUrl={entries[0].avatarUrl} isCurrentUser={entries[0].isCurrentUser} />
                <div className="text-center">
                  <p className="text-xs font-bold truncate max-w-20">{entries[0].name.split(" ")[0]}</p>
                  <p className="text-xs text-muted-foreground">{entries[0].points.toLocaleString("pt-BR")} pts</p>
                </div>
                <div className="w-full bg-amber-300 rounded-t-lg h-20 flex items-center justify-center">
                  <Star className="w-7 h-7 text-amber-600 fill-amber-600" />
                </div>
              </div>
              {/* 3rd */}
              <div className="flex flex-col items-center gap-2 flex-1">
                <Avatar name={entries[2].name} avatarUrl={entries[2].avatarUrl} isCurrentUser={entries[2].isCurrentUser} />
                <div className="text-center">
                  <p className="text-xs font-bold truncate max-w-20">{entries[2].name.split(" ")[0]}</p>
                  <p className="text-xs text-muted-foreground">{entries[2].points.toLocaleString("pt-BR")} pts</p>
                </div>
                <div className="w-full bg-amber-700/30 rounded-t-lg h-10 flex items-center justify-center">
                  <span className="text-2xl font-black text-amber-800">3</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Full list */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            Top 10 — {tab === "weekly" ? "Pontos desta semana" : "Todos os tempos"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
            </div>
          ) : (
            <RankingList entries={entries} />
          )}
        </CardContent>
      </Card>

      {/* CTA */}
      <div className="text-center pb-4">
        <p className="text-sm text-muted-foreground mb-3">Suba no ranking respondendo questões e completando simulados!</p>
        <div className="flex gap-3 justify-center">
          <Button asChild size="sm">
            <Link href="/rooms">Estudar agora</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/simulation">Fazer simulado</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
