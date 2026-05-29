import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, LineChart, Line } from "recharts";
import { TrendingUp, CheckCircle2, Clock, Target, BookOpen } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetProgress, useGetProgressByRoom, useGetWeeklyProgress } from "@workspace/api-client-react";

const weekDayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function StatusBadge({ status }: { status: string }) {
  if (status === "approved") return <Badge className="text-[10px] bg-green-500">Aprovado</Badge>;
  if (status === "in_progress") return <Badge variant="secondary" className="text-[10px]">Em Progresso</Badge>;
  return <Badge variant="outline" className="text-[10px]">Não Iniciado</Badge>;
}

export default function Progresso() {
  const { data: progress, isLoading } = useGetProgress();
  const { data: byRoom, isLoading: roomLoading } = useGetProgressByRoom();
  const { data: weekly } = useGetWeeklyProgress();

  const weeklyChart = (weekly || []).map((d: any) => {
    const date = new Date(d.date + "T00:00:00");
    return {
      day: weekDayLabels[date.getDay()],
      questoes: d.questionsAnswered,
      pontos: d.pointsEarned,
    };
  });

  const roomsChart = (byRoom || [])
    .filter((r: any) => r.questionsAnswered > 0)
    .map((r: any) => ({
      name: r.roomName.split(" ").slice(0, 2).join(" "),
      acerto: r.correctRate,
    }));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Meu Progresso</h1>
        <p className="text-muted-foreground mt-1">Acompanhe sua evolução em todas as matérias.</p>
      </div>

      {/* Summary stats */}
      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[0,1,2].map(i => <Skeleton key={i} className="h-20 rounded-2xl" />)}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <Card className="border-0 shadow-sm">
            <CardContent className="p-5 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <Target className="w-6 h-6" />
              </div>
              <div>
                <p className="text-2xl font-bold">{progress?.questionsAnswered ?? 0}</p>
                <p className="text-xs text-muted-foreground">Questões respondidas</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-0 shadow-sm">
            <CardContent className="p-5 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-green-100 text-green-600 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className="text-2xl font-bold">{progress?.correctRate ?? 0}%</p>
                <p className="text-xs text-muted-foreground">Taxa de acerto</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-0 shadow-sm col-span-2 md:col-span-1">
            <CardContent className="p-5 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <p className="text-2xl font-bold">{progress?.hoursStudied ?? 0}h</p>
                <p className="text-xs text-muted-foreground">Horas estudadas</p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Weekly activity */}
      <Card className="border-0 shadow-sm">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Questões por Dia (Última Semana)</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={weeklyChart} barSize={24}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="day" tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: "0.75rem", border: "1px solid hsl(var(--border))", fontSize: 12 }} />
              <Bar dataKey="questoes" name="Questões" fill="hsl(var(--primary))" radius={[6,6,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Performance by room */}
      {roomsChart.length > 0 && (
        <Card className="border-0 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Acerto por Matéria</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={roomsChart} barSize={20} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} unit="%" />
                <YAxis dataKey="name" type="category" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} width={90} />
                <Tooltip contentStyle={{ borderRadius: "0.75rem", border: "1px solid hsl(var(--border))", fontSize: 12 }} formatter={(v: any) => `${v}%`} />
                <Bar dataKey="acerto" name="Acerto" fill="hsl(var(--chart-3))" radius={[0,6,6,0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Room-by-room breakdown */}
      <div>
        <h2 className="text-lg font-bold mb-4">Detalhe por Sala</h2>
        {roomLoading ? (
          <div className="space-y-3">
            {[0,1,2,3].map(i => <Skeleton key={i} className="h-16 rounded-2xl" />)}
          </div>
        ) : (
          <div className="space-y-3">
            {(byRoom || []).map((room: any) => (
              <Card key={room.roomId} className="border-0 shadow-sm">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <BookOpen className="w-4 h-4 text-muted-foreground" />
                      <span className="font-medium text-sm">{room.roomName}</span>
                    </div>
                    <StatusBadge status={room.status} />
                  </div>
                  <Progress value={room.correctRate} className="h-2 mb-1" />
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{room.questionsAnswered} questões respondidas</span>
                    <span>{room.correctRate}% de acerto</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
