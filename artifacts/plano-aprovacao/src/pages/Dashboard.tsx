import { Link } from "wouter";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, RadialBarChart, RadialBar, LineChart, Line, CartesianGrid } from "recharts";
import { BookOpen, Target, TrendingUp, Flame, Trophy, Clock, Star, ChevronRight, Zap } from "lucide-react";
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
} from "@workspace/api-client-react";

function StatCard({ label, value, icon: Icon, color }: { label: string; value: string | number; icon: any; color: string }) {
  return (
    <Card className="border-0 shadow-sm">
      <CardContent className="p-5 flex items-center gap-4">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${color}`}>
          <Icon className="w-6 h-6" />
        </div>
        <div>
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-sm text-muted-foreground">{label}</p>
        </div>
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

  const weekDayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  const weeklyChart = (weekly || []).map((d: any) => {
    const date = new Date(d.date + "T00:00:00");
    return {
      day: weekDayLabels[date.getDay()],
      questoes: d.questionsAnswered,
      pontos: d.pointsEarned,
    };
  });

  const approvedSubjects = (approvalMap || []).filter((r: any) => r.status === "approved").length;
  const totalSubjects = (approvalMap || []).length;

  return (
    <div className="space-y-8">
      {/* Welcome */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">
            Olá, {me?.name?.split(" ")[0] || "aluno"}!
          </h1>
          {stats?.motivationalPhrase && (
            <p className="text-muted-foreground mt-1 italic">"{stats.motivationalPhrase}"</p>
          )}
        </div>
        {stats && (
          <div className="flex items-center gap-2 bg-primary/10 rounded-xl px-4 py-2">
            <Flame className="w-5 h-5 text-primary" />
            <span className="font-bold text-primary">{stats.currentStreak} dias seguidos</span>
          </div>
        )}
      </div>

      {/* Stats grid */}
      {statsLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[0,1,2,3].map(i => <Skeleton key={i} className="h-20 rounded-2xl" />)}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard label="Questões Respondidas" value={stats?.questionsAnswered ?? 0} icon={Target} color="bg-primary/10 text-primary" />
          <StatCard label="Taxa de Acerto" value={`${stats?.correctRate ?? 0}%`} icon={TrendingUp} color="bg-green-100 text-green-600" />
          <StatCard label="Horas Estudadas" value={`${stats?.hoursStudied ?? 0}h`} icon={Clock} color="bg-blue-100 text-blue-600" />
          <StatCard label="Pontos Totais" value={stats?.totalPoints ?? 0} icon={Star} color="bg-accent/20 text-amber-600" />
        </div>
      )}

      <div className="grid md:grid-cols-3 gap-6">
        {/* Weekly chart */}
        <Card className="md:col-span-2 border-0 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Atividade da Semana</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={weeklyChart} barSize={20}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: "0.75rem", border: "1px solid hsl(var(--border))", fontSize: 12 }} />
                <Bar dataKey="questoes" name="Questões" fill="hsl(var(--primary))" radius={[6,6,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Points to approval */}
        {stats && (
          <Card className="border-0 shadow-sm">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Caminho para a Aprovação</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="text-muted-foreground">Seus pontos</span>
                <span className="font-bold text-primary">{stats.totalPoints} pts</span>
              </div>
              <Progress value={Math.min(100, (stats.totalPoints / 500) * 100)} className="h-3" />
              <p className="text-xs text-muted-foreground">Faltam <strong>{stats.pointsToApproval} pontos</strong> para o certificado virtual.</p>
              <div className="flex items-center justify-between">
                <div className="text-center">
                  <p className="font-bold text-lg">{approvedSubjects}</p>
                  <p className="text-xs text-muted-foreground">Matérias aprovadas</p>
                </div>
                <div className="w-px h-10 bg-border" />
                <div className="text-center">
                  <p className="font-bold text-lg">{totalSubjects}</p>
                  <p className="text-xs text-muted-foreground">Total de matérias</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Approval Map */}
      {approvalMap && approvalMap.length > 0 && (
        <Card className="border-0 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base font-semibold">Mapa de Aprovação</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/progresso">Ver detalhes <ChevronRight className="w-4 h-4 ml-1" /></Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {approvalMap.slice(0, 8).map((item: any) => (
                <Link href={`/rooms/${item.roomId}`} key={item.roomId}>
                  <div className="p-3 rounded-xl border cursor-pointer hover:border-primary/50 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-xs font-medium truncate pr-1">{item.subject}</p>
                      <Badge variant={item.status === "approved" ? "default" : item.status === "needs_work" ? "secondary" : "outline"} className="text-[10px] px-1.5 py-0">
                        {item.status === "approved" ? "Aprovado" : item.status === "needs_work" ? "Reforço" : "Início"}
                      </Badge>
                    </div>
                    <Progress value={item.correctRate} className="h-1.5" />
                    <p className="text-[10px] text-muted-foreground mt-1">{item.correctRate}% de acerto</p>
                  </div>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Daily Challenge preview */}
      {daily && !daily.completed && (
        <Card className="border-0 shadow-sm bg-gradient-to-r from-primary/5 to-accent/10 border-l-4 border-l-primary">
          <CardContent className="p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center">
                <Zap className="w-6 h-6 text-primary" />
              </div>
              <div>
                <p className="font-bold">Desafio do Dia disponível!</p>
                <p className="text-sm text-muted-foreground">{daily.newsHeadline}</p>
              </div>
            </div>
            <Button size="sm" asChild className="shrink-0">
              <Link href="/desafio">Participar</Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
