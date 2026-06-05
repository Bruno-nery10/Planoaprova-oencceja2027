import { Link } from "wouter";
import { CheckCircle2, AlertTriangle, XCircle, BookOpen, ChevronRight, Map, CalendarCheck, Zap, Target } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetProgressByRoom, useGetStudyPlan } from "@workspace/api-client-react";

interface EnccejaArea {
  id: string;
  name: string;
  icon: string;
  keywords: string[];
  description: string;
  gradient: string;
  iconBg: string;
  badgeColor: string;
}

const ENCCEJA_AREAS: EnccejaArea[] = [
  {
    id: "linguagens",
    name: "Linguagens",
    icon: "📖",
    keywords: ["português", "lingua", "inglês", "espanhol", "comunicação", "linguagem", "literatur", "gramática", "texto"],
    description: "Língua Portuguesa, Língua Estrangeira, Arte e Educação Física",
    gradient: "from-blue-50 to-blue-50/30",
    iconBg: "bg-blue-100 text-blue-700",
    badgeColor: "bg-blue-100 text-blue-700 border-blue-200",
  },
  {
    id: "matematica",
    name: "Matemática",
    icon: "🔢",
    keywords: ["matemática", "matematica", "cálculo", "calculo", "algebra", "geometria", "números", "numeros", "aritmética", "aritmetica"],
    description: "Matemática e suas Tecnologias",
    gradient: "from-orange-50 to-orange-50/30",
    iconBg: "bg-orange-100 text-orange-700",
    badgeColor: "bg-orange-100 text-orange-700 border-orange-200",
  },
  {
    id: "humanas",
    name: "Ciências Humanas",
    icon: "🌍",
    keywords: ["história", "historia", "geography", "geografia", "humanas", "filosofia", "sociologia", "cidadania", "politica", "política", "social"],
    description: "História, Geografia, Filosofia e Sociologia",
    gradient: "from-green-50 to-green-50/30",
    iconBg: "bg-green-100 text-green-700",
    badgeColor: "bg-green-100 text-green-700 border-green-200",
  },
  {
    id: "natureza",
    name: "Ciências da Natureza",
    icon: "🔬",
    keywords: ["ciências", "ciencias", "física", "fisica", "química", "quimica", "biologia", "natureza", "ecologia", "science"],
    description: "Física, Química e Biologia",
    gradient: "from-purple-50 to-purple-50/30",
    iconBg: "bg-purple-100 text-purple-700",
    badgeColor: "bg-purple-100 text-purple-700 border-purple-200",
  },
  {
    id: "redacao",
    name: "Redação",
    icon: "✍️",
    keywords: ["redação", "redacao", "escrita", "texto dissertativo", "produção", "producao"],
    description: "Produção Textual",
    gradient: "from-pink-50 to-pink-50/30",
    iconBg: "bg-pink-100 text-pink-700",
    badgeColor: "bg-pink-100 text-pink-700 border-pink-200",
  },
];

function matchArea(subject: string): string {
  const s = subject.toLowerCase();
  for (const area of ENCCEJA_AREAS) {
    if (area.keywords.some(kw => s.includes(kw))) return area.id;
  }
  return "linguagens";
}

interface RoomData {
  roomId: number;
  roomName: string;
  questionsAnswered: number;
  correctRate: number;
  status: string;
}

function StatusIcon({ status, rate }: { status: string; rate: number }) {
  if (status === "approved" || rate >= 70) return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
  if (rate >= 40) return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />;
  return <XCircle className="w-4 h-4 text-red-500 shrink-0" />;
}

function getAreaStatus(rooms: RoomData[]): { label: string; icon: string; color: string } {
  if (rooms.length === 0) return { label: "Não iniciado", icon: "❌", color: "text-muted-foreground" };
  const avg = rooms.reduce((s, r) => s + r.correctRate, 0) / rooms.length;
  if (avg >= 70) return { label: "Dominado", icon: "✅", color: "text-emerald-700" };
  if (avg >= 40) return { label: "Em Evolução", icon: "⚠️", color: "text-amber-700" };
  return { label: "Precisa Melhorar", icon: "❌", color: "text-red-700" };
}

function AreaCard({ area, rooms }: { area: EnccejaArea; rooms: RoomData[] }) {
  const practiced = rooms.filter(r => r.questionsAnswered > 0);
  const avg = practiced.length > 0
    ? Math.round(practiced.reduce((s, r) => s + r.correctRate, 0) / practiced.length)
    : 0;
  const areaStatus = getAreaStatus(practiced);

  return (
    <Card className={`border-0 shadow-sm overflow-hidden bg-gradient-to-br ${area.gradient}`}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl ${area.iconBg} shrink-0`}>
              {area.icon}
            </div>
            <div>
              <CardTitle className="text-base font-bold leading-tight">{area.name}</CardTitle>
              <p className="text-[11px] text-muted-foreground mt-0.5">{area.description}</p>
            </div>
          </div>
          <span className={`text-lg shrink-0 mt-0.5`}>{areaStatus.icon}</span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Overall percentage */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className={`text-sm font-bold ${areaStatus.color}`}>{areaStatus.label}</span>
            <span className="text-2xl font-black">{avg}%</span>
          </div>
          <Progress value={avg} className="h-2.5" />
          <p className="text-[11px] text-muted-foreground mt-1">
            {practiced.length}/{rooms.length} salas praticadas
          </p>
        </div>

        {/* Room list */}
        {rooms.length > 0 ? (
          <div className="space-y-2">
            {rooms.map((room) => (
              <Link href={`/rooms/${room.roomId}`} key={room.roomId}>
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white/60 hover:bg-white hover:shadow-sm transition-all cursor-pointer border border-white/40">
                  <StatusIcon status={room.status} rate={room.correctRate} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate">{room.roomName}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <Progress value={room.correctRate} className="h-1 flex-1" />
                      <span className="text-[10px] text-muted-foreground shrink-0 w-8 text-right">
                        {room.questionsAnswered > 0 ? `${room.correctRate}%` : "—"}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="text-center py-3">
            <p className="text-xs text-muted-foreground">Nenhuma sala nesta área</p>
          </div>
        )}

        {rooms.length > 0 && (
          <Link href="/rooms">
            <Button variant="outline" size="sm" className="w-full h-8 text-xs border-white/50 bg-white/50 hover:bg-white">
              <BookOpen className="w-3 h-3 mr-1" /> Praticar esta área
            </Button>
          </Link>
        )}
      </CardContent>
    </Card>
  );
}

function OverallSummary({ byRoom }: { byRoom: RoomData[] }) {
  const practiced = byRoom.filter(r => r.questionsAnswered > 0);
  const overallAvg = practiced.length > 0
    ? Math.round(practiced.reduce((s, r) => s + r.correctRate, 0) / practiced.length)
    : 0;
  const dominated = byRoom.filter(r => r.correctRate >= 70).length;
  const inProgress = byRoom.filter(r => r.correctRate >= 40 && r.correctRate < 70).length;
  const needsWork = byRoom.filter(r => r.correctRate < 40).length;

  return (
    <Card className="border-0 shadow-sm bg-gradient-to-br from-primary/5 to-primary/10 border border-primary/10">
      <CardContent className="p-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex-1">
            <p className="text-sm font-bold text-primary mb-1">Sua média geral de aprovação</p>
            <div className="flex items-center gap-3">
              <span className="text-4xl font-black">{overallAvg}%</span>
              <div className="flex-1">
                <Progress value={overallAvg} className="h-3" />
                <p className="text-xs text-muted-foreground mt-1">{practiced.length} de {byRoom.length} salas praticadas</p>
              </div>
            </div>
          </div>
          <div className="flex gap-3 shrink-0">
            <div className="text-center">
              <p className="text-2xl font-black text-emerald-600">{dominated}</p>
              <p className="text-[10px] text-muted-foreground">Dominadas</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-black text-amber-500">{inProgress}</p>
              <p className="text-[10px] text-muted-foreground">Em evolução</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-black text-red-500">{needsWork}</p>
              <p className="text-[10px] text-muted-foreground">Reforço</p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

const PRIORITY_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  alta: { label: "Alta prioridade", color: "text-red-700", bg: "bg-red-100 border-red-200" },
  média: { label: "Média prioridade", color: "text-amber-700", bg: "bg-amber-100 border-amber-200" },
  baixa: { label: "Em dia", color: "text-emerald-700", bg: "bg-emerald-100 border-emerald-200" },
};

function StudyPlanCard() {
  const { data: plan, isLoading } = useGetStudyPlan();

  if (isLoading) return <Skeleton className="h-44 rounded-2xl" />;
  if (!plan) return null;

  const priorities = (plan.priorities ?? []) as Array<{
    roomId: number; roomName: string; subject: string;
    correctRate: number; questionsAnswered: number; priority: string; weeklyGoal: string;
  }>;

  return (
    <Card className="border-0 shadow-sm bg-gradient-to-br from-primary/5 to-primary/10 border border-primary/10">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-primary" />
            <CardTitle className="text-base font-bold">📚 Plano desta Semana</CardTitle>
          </div>
          {plan.simulationRecommended && (
            <Badge className="bg-orange-100 text-orange-700 border border-orange-200 text-xs shrink-0">
              <Zap className="w-3 h-3 mr-1" /> Faça um simulado!
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed mt-1">{plan.weeklyTarget}</p>
      </CardHeader>
      <CardContent className="space-y-2 pt-0">
        {priorities.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-emerald-700 font-medium py-1">
            <CheckCircle2 className="w-4 h-4" /> Todas as matérias estão em dia! Mantenha o ritmo.
          </div>
        ) : (
          priorities.map((p, i) => {
            const cfg = PRIORITY_CONFIG[p.priority] ?? PRIORITY_CONFIG["baixa"]!;
            return (
              <Link href={`/rooms/${p.roomId}`} key={p.roomId}>
                <div className="flex items-center gap-3 p-3 rounded-xl bg-white/70 hover:bg-white hover:shadow-sm transition-all cursor-pointer border border-white/50">
                  <div className="w-7 h-7 rounded-full bg-primary/10 text-primary font-black text-sm flex items-center justify-center shrink-0">
                    {i + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <p className="text-sm font-semibold truncate">{p.subject.split(" ")[0]}</p>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${cfg.bg} ${cfg.color} shrink-0`}>
                        {cfg.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">{p.weeklyGoal}</p>
                  </div>
                  {p.questionsAnswered > 0 && (
                    <div className="text-right shrink-0">
                      <p className="text-sm font-black">{p.correctRate}%</p>
                      <p className="text-[10px] text-muted-foreground">acerto</p>
                    </div>
                  )}
                  <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                </div>
              </Link>
            );
          })
        )}
        {plan.simulationRecommended && (
          <Link href="/simulation">
            <Button size="sm" className="w-full mt-1 h-8 text-xs">
              <Target className="w-3.5 h-3.5 mr-1.5" /> Fazer Simulado desta Semana
            </Button>
          </Link>
        )}
      </CardContent>
    </Card>
  );
}

export default function MapaAprovacao() {
  const { data: byRoom, isLoading } = useGetProgressByRoom();
  const rooms: RoomData[] = (byRoom as RoomData[]) || [];

  const areaRooms: Record<string, RoomData[]> = {};
  for (const area of ENCCEJA_AREAS) areaRooms[area.id] = [];
  for (const room of rooms) {
    const areaId = matchArea(room.roomName);
    areaRooms[areaId]?.push(room);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <Map className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">🗺️ Meu Caminho para Aprovação</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Acompanhe seu desempenho por área do ENCCEJA 2026
          </p>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 text-xs">
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-full">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> <span className="font-semibold text-emerald-700">✅ Dominado (≥70%)</span>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-full">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-500" /> <span className="font-semibold text-amber-700">⚠️ Em Evolução (40–69%)</span>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 border border-red-200 rounded-full">
          <XCircle className="w-3.5 h-3.5 text-red-500" /> <span className="font-semibold text-red-700">❌ Precisa Melhorar (&lt;40%)</span>
        </div>
      </div>

      {/* Weekly study plan */}
      <StudyPlanCard />

      {/* Overall summary */}
      {!isLoading && rooms.length > 0 && <OverallSummary byRoom={rooms} />}

      {/* ENCCEJA areas grid */}
      {isLoading ? (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[0,1,2,3,4].map(i => <Skeleton key={i} className="h-64 rounded-2xl" />)}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {ENCCEJA_AREAS.map(area => (
            <AreaCard key={area.id} area={area} rooms={areaRooms[area.id] ?? []} />
          ))}
        </div>
      )}

      {/* Tip */}
      <Card className="border-0 shadow-sm border border-blue-100 bg-blue-50">
        <CardContent className="p-4 flex items-start gap-3">
          <span className="text-2xl shrink-0">💡</span>
          <div>
            <p className="text-sm font-bold text-blue-800">Como atingir 70% de aprovação no ENCCEJA?</p>
            <p className="text-xs text-blue-700 mt-0.5 leading-relaxed">
              O ENCCEJA exige nota mínima de 100 pontos (de 180) por área de conhecimento. 
              Pratique regularmente nas salas de estudo e faça simulados para medir sua evolução.
              Foque primeiro nas áreas com menor percentual de acerto.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
