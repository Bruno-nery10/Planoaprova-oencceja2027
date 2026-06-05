import { useState, useEffect } from "react";
import { Link } from "wouter";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Target, TrendingUp, Flame, Clock, Star, ChevronRight, Zap, BookOpen, CalendarCheck, Trophy } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useGetDashboardStats,
  useGetApprovalMap,
  useGetWeeklyProgress,
  useGetDailyChallenge,
  useGetMe,
  useGetMissionHistory,
  useGetRanking,
} from "@workspace/api-client-react";

const ENCCEJA_DATE = new Date("2026-08-23T08:00:00");

function computeTimeLeft(target: Date) {
  const diff = Math.max(0, target.getTime() - new Date().getTime());
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff % 86400000) / 3600000),
    minutes: Math.floor((diff % 3600000) / 60000),
    seconds: Math.floor((diff % 60000) / 1000),
  };
}

function getUrgencyMessage(days: number) {
  if (days > 120) return { text: "Você ainda tem tempo para construir uma excelente preparação.", color: "text-emerald-200" };
  if (days > 60) return { text: "Hora de acelerar seus estudos.", color: "text-sky-200" };
  if (days > 30) return { text: "A prova está chegando. Intensifique os simulados.", color: "text-amber-200" };
  if (days > 7) return { text: "Reta final. Foque nas revisões.", color: "text-orange-200" };
  return { text: "Confie na sua preparação. Você chegou até aqui.", color: "text-red-200" };
}

function CountdownCard() {
  const [time, setTime] = useState(() => computeTimeLeft(ENCCEJA_DATE));
  useEffect(() => {
    const t = setInterval(() => setTime(computeTimeLeft(ENCCEJA_DATE)), 1000);
    return () => clearInterval(t);
  }, []);
  const urgency = getUrgencyMessage(time.days);

  return (
    <Card className="border-0 shadow-xl bg-gradient-to-br from-primary via-primary to-orange-700 text-white overflow-hidden relative">
      <div className="absolute top-0 right-0 w-64 h-64 rounded-full bg-white/5 -translate-y-1/2 translate-x-1/2" />
      <div className="absolute bottom-0 left-0 w-40 h-40 rounded-full bg-white/5 translate-y-1/2 -translate-x-1/2" />
      <CardContent className="p-6 relative z-10">
        <div className="flex items-center gap-2 mb-1">
          <Clock className="w-4 h-4 opacity-70" />
          <span className="text-xs font-bold uppercase tracking-widest opacity-70">⏳ Contagem Regressiva</span>
        </div>
        <p className="text-sm opacity-60 mb-4">ENCCEJA 2026 · 23 de Agosto · FALTAM APENAS</p>

        <div className="grid grid-cols-4 gap-2 mb-5">
          {[
            { value: time.days, label: "Dias" },
            { value: time.hours, label: "Horas" },
            { value: time.minutes, label: "Min" },
            { value: time.seconds, label: "Seg" },
          ].map(({ value, label }) => (
            <div key={label} className="bg-white/15 backdrop-blur rounded-2xl p-3 text-center border border-white/10">
              <p className="text-3xl md:text-4xl font-black tabular-nums leading-none">
                {String(value).padStart(2, "0")}
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-wider opacity-70 mt-1">{label}</p>
            </div>
          ))}
        </div>

        <p className={`text-sm font-medium italic ${urgency.color}`}>"{urgency.text}"</p>
      </CardContent>
    </Card>
  );
}

function JourneyProgressBar({ stats, mapData }: { stats: any; mapData: any[] }) {
  const qScore = Math.min(40, ((stats.questionsAnswered ?? 0) / 200) * 40);
  const rateScore = ((stats.correctRate ?? 0) / 100) * 30;
  const streakScore = Math.min(15, ((stats.currentStreak ?? 0) / 30) * 15);
  const approvedRooms = mapData.filter((r: any) => r.status === "approved").length;
  const approvedScore = mapData.length > 0 ? (approvedRooms / mapData.length) * 15 : 0;
  const pct = Math.round(qScore + rateScore + streakScore + approvedScore);

  return (
    <Card className="border-0 shadow-sm">
      <CardContent className="p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-primary" />
            <span className="font-bold text-sm">Sua Jornada até a Aprovação</span>
          </div>
          <span className="text-3xl font-black text-primary">{pct}%</span>
        </div>
        <div className="relative h-5 bg-secondary rounded-full overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 rounded-full transition-all duration-700 bg-gradient-to-r from-primary to-orange-400"
            style={{ width: `${pct}%` }}
          />
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-[10px] font-bold text-white mix-blend-overlay">
              {pct >= 50 ? `${pct}% CONCLUÍDO` : ""}
            </span>
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground mt-2">
          Calculado com base em questões, acerto, sequência e matérias dominadas.
        </p>
      </CardContent>
    </Card>
  );
}

function ApprovalRadar({ stats, mapData }: { stats: any; mapData: any[] }) {
  const rateScore = (stats.correctRate ?? 0) * 0.65;
  const qScore = Math.min(35, ((stats.questionsAnswered ?? 0) / 100) * 35);
  const probability = Math.min(99, Math.round(rateScore + qScore));

  const practiced = mapData.filter((r: any) => (r.questionsAnswered ?? 0) > 0);
  const sorted = [...practiced].sort((a: any, b: any) => b.correctRate - a.correctRate);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];

  const getStatus = (p: number) => {
    if (p >= 75) return { label: "Pronto para a Prova", bg: "bg-emerald-100 text-emerald-700 border-emerald-200", icon: "🟢" };
    if (p >= 45) return { label: "Em Preparação", bg: "bg-amber-100 text-amber-700 border-amber-200", icon: "🟡" };
    return { label: "Risco Alto — Pratique Mais", bg: "bg-red-100 text-red-700 border-red-200", icon: "🔴" };
  };

  const status = getStatus(probability);

  const getRecommendation = (w: any) => {
    if (!w) return "Comece a praticar questões em qualquer sala de estudo.";
    if (w.correctRate < 30) return `Revise ${w.subject.split(" ")[0]}: pratique 20 questões básicas.`;
    if (w.correctRate < 55) return `Foque em ${w.subject.split(" ")[0]}: 15 questões hoje.`;
    return `Continue praticando para consolidar ${w.subject.split(" ")[0]}.`;
  };

  const circumference = 2 * Math.PI * 15.9;
  const offset = circumference - (probability / 100) * circumference;

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold">🎯 Radar de Aprovação</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-4">
          <div className="relative shrink-0 w-20 h-20">
            <svg viewBox="0 0 36 36" className="w-20 h-20 -rotate-90">
              <circle cx="18" cy="18" r="15.9" fill="none" stroke="hsl(var(--border))" strokeWidth="2.5" />
              <circle
                cx="18" cy="18" r="15.9" fill="none"
                stroke="hsl(var(--primary))" strokeWidth="2.5"
                strokeDasharray={`${circumference}`}
                strokeDashoffset={`${offset}`}
                strokeLinecap="round"
                style={{ transition: "stroke-dashoffset 1s ease" }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-black leading-none">{probability}%</span>
            </div>
          </div>
          <div className="flex-1">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border ${status.bg}`}>
              {status.icon} {status.label}
            </span>
            <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
              Estimativa baseada na sua taxa de acerto e volume de questões respondidas.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3">
            <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider mb-1">✅ Melhor</p>
            <p className="font-bold text-emerald-800 truncate text-sm">{best?.subject?.split(" ")[0] ?? "—"}</p>
            <p className="text-emerald-600">{best ? `${best.correctRate}%` : "Sem dados"}</p>
          </div>
          <div className="bg-red-50 border border-red-100 rounded-xl p-3">
            <p className="text-[10px] font-bold text-red-600 uppercase tracking-wider mb-1">⚠️ Foco</p>
            <p className="font-bold text-red-800 truncate text-sm">{(worst && worst?.roomId !== best?.roomId) ? worst.subject.split(" ")[0] : "—"}</p>
            <p className="text-red-600">{(worst && worst?.roomId !== best?.roomId) ? `${worst.correctRate}%` : "Pratique mais"}</p>
          </div>
          <div className="bg-blue-50 border border-blue-100 rounded-xl p-3">
            <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider mb-1">📚 Hoje</p>
            <p className="font-medium text-blue-800 leading-tight text-[11px]">{getRecommendation(worst?.roomId !== best?.roomId ? worst : null)}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function StudyPlan({ stats, mapData }: { stats: any; mapData: any[] }) {
  const practiced = mapData.filter((r: any) => (r.questionsAnswered ?? 0) > 0);
  const needWork = [...mapData].filter((r: any) => r.status !== "approved").slice(0, 3);

  const todayGoal = Math.max(10, 20 - Math.floor((stats?.questionsAnswered ?? 0) / 10));
  const reviewSubject = practiced.sort((a: any, b: any) => a.correctRate - b.correctRate)[0];

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <CalendarCheck className="w-5 h-5 text-primary" />
          📚 Meu Plano de Estudos — Hoje
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="bg-primary/5 rounded-xl p-4 border border-primary/10">
            <p className="text-xs font-bold text-primary uppercase tracking-wide mb-1">O que estudar hoje</p>
            <p className="font-semibold text-sm">
              {needWork[0]?.subject ?? "Qualquer matéria disponível"}
            </p>
            <Link href={needWork[0] ? `/rooms/${needWork[0].roomId}` : "/rooms"}>
              <Button size="sm" variant="outline" className="mt-2 h-7 text-xs w-full">Abrir sala →</Button>
            </Link>
          </div>
          <div className="bg-amber-50 rounded-xl p-4 border border-amber-100">
            <p className="text-xs font-bold text-amber-700 uppercase tracking-wide mb-1">Meta de questões</p>
            <p className="font-semibold text-sm">{todayGoal} questões</p>
            <p className="text-xs text-muted-foreground mt-1">
              Você respondeu {stats?.questionsAnswered ?? 0} no total
            </p>
          </div>
          <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
            <p className="text-xs font-bold text-blue-700 uppercase tracking-wide mb-1">Revisar agora</p>
            <p className="font-semibold text-sm">
              {reviewSubject?.subject?.split(" ")[0] ?? "Português"}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {reviewSubject ? `${reviewSubject.correctRate}% de acerto` : "Comece a praticar"}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function StatCard({ label, value, icon: Icon, color }: { label: string; value: string | number; icon: any; color: string }) {
  return (
    <Card className="border-0 shadow-sm">
      <CardContent className="p-4 flex items-center gap-3">
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-xl font-black leading-tight">{value}</p>
          <p className="text-[11px] text-muted-foreground leading-tight">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function MilestoneBanner({ milestone, onDismiss }: { milestone: number; onDismiss: () => void }) {
  const msg: Record<number, { title: string; sub: string; emoji: string }> = {
    7: { title: "7 dias seguidos! 🔥", sub: "Você desbloqueou a conquista Maratonista!", emoji: "🔥" },
    14: { title: "14 dias seguidos! 🔥🔥", sub: "Incrível! Você desbloqueou Sequência de Fogo!", emoji: "🔥🔥" },
    30: { title: "30 dias seguidos! ⚡", sub: "Lendário! Conquista Lenda do ENCCEJA desbloqueada!", emoji: "⚡" },
  };
  const info = msg[milestone] ?? { title: `${milestone} dias seguidos!`, sub: "Conquista desbloqueada!", emoji: "🔥" };

  return (
    <div className="relative bg-gradient-to-r from-orange-500 to-amber-400 text-white rounded-2xl p-4 shadow-lg overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 rounded-full bg-white/10 -translate-y-1/2 translate-x-1/2" />
      <div className="flex items-start gap-3 relative z-10">
        <div className="text-4xl leading-none shrink-0">{info.emoji}</div>
        <div className="flex-1 min-w-0">
          <p className="font-black text-lg leading-tight">Parabéns! {info.title}</p>
          <p className="text-sm text-white/90 mt-0.5">{info.sub}</p>
        </div>
        <button onClick={onDismiss} className="shrink-0 text-white/70 hover:text-white transition-colors text-xl leading-none">✕</button>
      </div>
    </div>
  );
}

function StreakCard({ stats }: { stats: any }) {
  const current: number = stats.currentStreak ?? 0;
  const best: number = stats.bestStreak ?? 0;
  const next: number | null = stats.nextMilestone ?? null;
  const progressPct = next ? Math.round((current / next) * 100) : 100;

  const getFlameSize = (n: number) => {
    if (n >= 30) return "text-5xl";
    if (n >= 14) return "text-4xl";
    if (n >= 7) return "text-3xl";
    return "text-2xl";
  };

  return (
    <Card className="border-0 shadow-sm bg-gradient-to-br from-orange-50 to-amber-50 border border-orange-100">
      <CardContent className="p-4">
        <div className="flex items-start gap-4">
          <div className={`${getFlameSize(current)} leading-none`}>🔥</div>
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-black text-orange-600 leading-none">{current}</span>
              <span className="text-sm font-semibold text-orange-500">dias seguidos</span>
            </div>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-[11px] text-muted-foreground">
                🏆 Recorde: <strong>{best}d</strong>
              </span>
              {next && current < next && (
                <span className="text-[11px] text-muted-foreground">
                  🎯 Próximo: <strong>{next}d</strong>
                </span>
              )}
              {!next || current >= next ? (
                <Badge className="text-[10px] h-4 bg-amber-500 hover:bg-amber-500 text-white">Lendário 🏅</Badge>
              ) : null}
            </div>
            {next && current < next && (
              <div className="mt-2 space-y-1">
                <Progress value={progressPct} className="h-2" />
                <p className="text-[10px] text-muted-foreground">{next - current} dia(s) para a conquista de {next} dias</p>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function MiniRanking({ entries }: { entries: any[] }) {
  if (entries.length === 0) return null;
  const medals = ["🥇", "🥈", "🥉"];
  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-500" />
          Ranking desta Semana
        </CardTitle>
        <Button variant="ghost" size="sm" className="h-7 text-xs" asChild>
          <Link href="/ranking">Ver tudo <ChevronRight className="w-3 h-3 ml-1" /></Link>
        </Button>
      </CardHeader>
      <CardContent className="space-y-2 pb-3">
        {entries.slice(0, 3).map((e: any, i: number) => (
          <div key={i} className={`flex items-center gap-3 p-2.5 rounded-xl border ${e.isCurrentUser ? "bg-primary/5 border-primary/20" : "bg-card border-border"}`}>
            <span className="text-lg w-7 text-center shrink-0">{medals[i] ?? `#${e.rank}`}</span>
            <div className="flex-1 min-w-0">
              <p className={`text-xs font-semibold truncate ${e.isCurrentUser ? "text-primary" : ""}`}>
                {e.name}{e.isCurrentUser ? " (Você)" : ""}
              </p>
            </div>
            <span className={`text-sm font-black shrink-0 ${e.isCurrentUser ? "text-primary" : ""}`}>
              {e.points.toLocaleString("pt-BR")} pts
            </span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const { data: me } = useGetMe();
  const { data: stats, isLoading: statsLoading } = useGetDashboardStats();
  const { data: approvalMap } = useGetApprovalMap();
  const { data: weekly } = useGetWeeklyProgress();
  const { data: daily } = useGetDailyChallenge();
  const { data: missionHistory } = useGetMissionHistory();
  const { data: rankingData } = useGetRanking();
  const [dismissedMilestone, setDismissedMilestone] = useState<number | null>(null);

  const showMilestoneBanner =
    stats?.newStreakMilestone != null && dismissedMilestone !== stats.newStreakMilestone;

  const weekDayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const weeklyChart = (weekly || []).map((d: any) => {
    const date = new Date(d.date + "T00:00:00");
    return { day: weekDayLabels[date.getDay()], questoes: d.questionsAnswered };
  });

  const mapData = (approvalMap as any[]) || [];

  return (
    <div className="space-y-5">
      {/* Welcome */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">
            Olá, {me?.name?.split(" ")[0] || "aluno"}! 👋
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">Pronto para estudar hoje?</p>
        </div>
      </div>

      {/* Milestone congratulations banner */}
      {showMilestoneBanner && stats?.newStreakMilestone != null && (
        <MilestoneBanner
          milestone={stats.newStreakMilestone}
          onDismiss={() => setDismissedMilestone(stats.newStreakMilestone!)}
        />
      )}

      {/* Streak card */}
      {stats && <StreakCard stats={stats} />}

      {/* Countdown */}
      <CountdownCard />

      {/* Stats grid */}
      {statsLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[0,1,2,3].map(i => <Skeleton key={i} className="h-20 rounded-2xl" />)}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label="Questões Respondidas" value={stats?.questionsAnswered ?? 0} icon={Target} color="bg-primary/10 text-primary" />
          <StatCard label="Taxa de Acerto" value={`${stats?.correctRate ?? 0}%`} icon={TrendingUp} color="bg-emerald-100 text-emerald-600" />
          <StatCard label="Horas Estudadas" value={`${stats?.hoursStudied ?? 0}h`} icon={Clock} color="bg-blue-100 text-blue-600" />
          <StatCard label="Pontos Totais" value={stats?.totalPoints ?? 0} icon={Star} color="bg-amber-100 text-amber-600" />
        </div>
      )}

      {/* Journey Progress + Approval Radar */}
      {stats && (
        <div className="grid md:grid-cols-2 gap-4">
          <JourneyProgressBar stats={stats} mapData={mapData} />
          <ApprovalRadar stats={stats} mapData={mapData} />
        </div>
      )}

      {/* Smart Study Plan */}
      {stats && <StudyPlan stats={stats} mapData={mapData} />}

      {/* Weekly chart + points */}
      <div className="grid md:grid-cols-3 gap-4">
        <Card className="md:col-span-2 border-0 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Atividade da Semana</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={weeklyChart} barSize={20}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: "0.75rem", border: "1px solid hsl(var(--border))", fontSize: 12 }} />
                <Bar dataKey="questoes" name="Questões" fill="hsl(var(--primary))" radius={[6,6,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {stats && (
          <Card className="border-0 shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Caminho para Aprovação</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Seus pontos</span>
                <span className="font-bold text-primary">{stats.totalPoints} pts</span>
              </div>
              <Progress value={Math.min(100, (stats.totalPoints / 500) * 100)} className="h-3" />
              <p className="text-xs text-muted-foreground">
                Faltam <strong>{stats.pointsToApproval}</strong> pontos para o certificado.
              </p>
              <div className="flex items-center justify-between pt-2 border-t">
                <div className="text-center">
                  <p className="font-black text-lg">{mapData.filter((r: any) => r.status === "approved").length}</p>
                  <p className="text-[10px] text-muted-foreground">Aprovadas</p>
                </div>
                <div className="w-px h-8 bg-border" />
                <div className="text-center">
                  <p className="font-black text-lg">{mapData.length}</p>
                  <p className="text-[10px] text-muted-foreground">Total</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Mapa de Aprovação preview */}
      {mapData.length > 0 && (
        <Card className="border-0 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-sm font-semibold">🗺️ Mapa de Aprovação</CardTitle>
            <Button variant="ghost" size="sm" className="h-7 text-xs" asChild>
              <Link href="/mapa-aprovacao">Ver tudo <ChevronRight className="w-3 h-3 ml-1" /></Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {mapData.slice(0, 8).map((item: any) => (
                <Link href={`/rooms/${item.roomId}`} key={item.roomId}>
                  <div className="p-3 rounded-xl border hover:border-primary/50 hover:bg-primary/5 transition-all cursor-pointer">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-xs font-medium truncate pr-1 flex-1">{item.subject}</p>
                      <span className="text-base shrink-0">
                        {item.status === "approved" ? "✅" : item.status === "needs_work" ? "⚠️" : "❌"}
                      </span>
                    </div>
                    <Progress value={item.correctRate} className="h-1.5" />
                    <p className="text-[10px] text-muted-foreground mt-1.5">{item.correctRate}% acerto</p>
                  </div>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Daily Challenge */}
      {daily && !daily.completed && (
        <Card className="border-0 shadow-sm bg-gradient-to-r from-primary/5 to-amber-50 border-l-4 border-l-primary">
          <CardContent className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-primary/20 flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="font-bold text-sm">🔥 Desafio do Dia disponível!</p>
                <p className="text-xs text-muted-foreground line-clamp-1">{daily.newsHeadline}</p>
              </div>
            </div>
            <Button size="sm" asChild className="shrink-0 h-8 text-xs">
              <Link href="/desafio">Participar +10 pts</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Mini Ranking */}
      {rankingData && rankingData.weekly.length > 0 && (
        <MiniRanking entries={rankingData.weekly} />
      )}

      {/* Histórico de Missões */}
      {(missionHistory?.sessions?.length ?? 0) > 0 && (
        <Card className="border-0 shadow-sm">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Trophy className="w-4 h-4 text-primary" />
              Histórico de Missões
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 pt-0">
            <div className="space-y-2">
              {missionHistory!.sessions.slice(0, 7).map((session: any) => {
                const pct = session.totalAnswered > 0 ? Math.round((session.correctCount / session.totalAnswered) * 100) : 0;
                const label = new Date(session.date + "T00:00:00").toLocaleDateString("pt-BR", {
                  weekday: "short", day: "numeric", month: "short",
                });
                return (
                  <div key={session.id} className="flex items-center gap-3 p-2.5 rounded-xl border bg-card hover:bg-muted/20 transition-colors">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs shrink-0 font-bold ${session.passed ? "bg-green-100 text-green-700" : "bg-red-50 text-red-500"}`}>
                      {session.passed ? "✅" : "❌"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold truncate">{session.subjectName}</p>
                      <p className="text-[10px] text-muted-foreground capitalize">{label}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-bold">{session.correctCount}/{session.totalAnswered} ✅</p>
                      <p className="text-[10px] text-muted-foreground">{pct}% · {session.score} pts</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quick links */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { href: "/rooms", label: "Salas de Estudo", icon: BookOpen, color: "bg-blue-50 text-blue-700 border-blue-100" },
          { href: "/simulation", label: "Simulados", icon: Target, color: "bg-purple-50 text-purple-700 border-purple-100" },
          { href: "/redacao", label: "Redação", icon: Star, color: "bg-pink-50 text-pink-700 border-pink-100" },
        ].map(({ href, label, icon: Icon, color }) => (
          <Link key={href} href={href}>
            <div className={`flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border cursor-pointer hover:shadow-md transition-all ${color}`}>
              <Icon className="w-6 h-6" />
              <span className="text-xs font-bold text-center leading-tight">{label}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
