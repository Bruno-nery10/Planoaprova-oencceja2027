import { useState } from "react";
import {
  Users, BookOpen, Target, PenTool, Plus, Search, X,
  TrendingUp, Activity, ChevronRight, Award, Flame, Clock, FileText,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  useGetAdminStats,
  useListAdminUsers,
  useAdminCreateQuestion,
  useAdminCreateEssayTheme,
  useGetAdminUserStats,
} from "@workspace/api-client-react";
import { useListRooms } from "@workspace/api-client-react";

function StatCard({ label, value, icon: Icon, color, sub }: any) {
  return (
    <Card className="border-0 shadow-sm">
      <CardContent className="p-5 flex items-center gap-4">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
          <Icon className="w-6 h-6" />
        </div>
        <div className="min-w-0">
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-sm text-muted-foreground leading-tight">{label}</p>
          {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

function formatDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function StudentDetailModal({ studentId, open, onClose }: { studentId: number; open: boolean; onClose: () => void }) {
  const { data: stats, isLoading } = useGetAdminUserStats(studentId);

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isLoading ? <Skeleton className="h-6 w-48" /> : (
              <>
                <span>{stats?.name}</span>
                <Badge variant="outline" className="text-xs">
                  {stats?.level ?? "Sem nível"}
                </Badge>
              </>
            )}
          </DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-3">
            {[0,1,2,3].map(i => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}
          </div>
        ) : stats ? (
          <div className="space-y-6">
            <div className="text-sm text-muted-foreground space-y-0.5">
              <p>{stats.email}</p>
              <p>Cadastro: {formatDate(stats.createdAt)} · Último acesso: {formatDateTime(stats.lastAccessAt)}</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-primary/10 p-3 text-center">
                <p className="text-xl font-bold text-primary">{stats.questionsAnswered}</p>
                <p className="text-xs text-muted-foreground mt-0.5">Questões</p>
              </div>
              <div className="rounded-xl bg-green-100 p-3 text-center">
                <p className="text-xl font-bold text-green-700">{stats.correctRate}%</p>
                <p className="text-xs text-muted-foreground mt-0.5">Acertos</p>
              </div>
              <div className="rounded-xl bg-blue-100 p-3 text-center">
                <p className="text-xl font-bold text-blue-700">{stats.simulationsCompleted}</p>
                <p className="text-xs text-muted-foreground mt-0.5">Simulados</p>
              </div>
              <div className="rounded-xl bg-amber-100 p-3 text-center">
                <p className="text-xl font-bold text-amber-700">{stats.essaysSubmitted}</p>
                <p className="text-xs text-muted-foreground mt-0.5">Redações</p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-xl bg-orange-50 border border-orange-200">
              <Flame className="w-5 h-5 text-orange-500 flex-shrink-0" />
              <span className="text-sm font-medium text-orange-800">
                Sequência: <strong>{stats.streak} dia{stats.streak !== 1 ? "s" : ""} consecutivos</strong>
              </span>
              <span className="ml-auto text-sm text-muted-foreground font-mono">{stats.points} pts</span>
            </div>

            {stats.roomProgress.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4" /> Desempenho por Matéria
                </h3>
                <div className="space-y-3">
                  {stats.roomProgress.map(r => (
                    <div key={r.roomId}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="font-medium truncate max-w-[55%]">{r.roomName}</span>
                        <span className="text-muted-foreground text-xs">
                          {r.questionsAnswered === 0
                            ? "Não iniciado"
                            : `${r.questionsAnswered} questões · ${r.correctRate}%`}
                        </span>
                      </div>
                      <Progress value={r.correctRate} className="h-2" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {stats.recentSimulations.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <Target className="w-4 h-4" /> Histórico de Simulados
                </h3>
                <div className="space-y-2">
                  {stats.recentSimulations.map(s => (
                    <div key={s.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                      <div className="flex items-center gap-2">
                        <Badge variant={s.status === "completed" ? "default" : "outline"} className="text-[10px]">
                          {s.status === "completed" ? "Concluído" : "Em andamento"}
                        </Badge>
                        <span className="text-muted-foreground">{s.level}</span>
                      </div>
                      <div className="text-right">
                        {s.correctCount != null && s.score != null ? (
                          <span className="font-medium">{s.correctCount}/{s.totalQuestions} · {s.score.toFixed(0)}%</span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                        <p className="text-xs text-muted-foreground">{formatDate(s.completedAt)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {stats.recentEssays.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <FileText className="w-4 h-4" /> Histórico de Redações
                </h3>
                <div className="space-y-2">
                  {stats.recentEssays.map(e => (
                    <div key={e.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                      <div className="flex items-center gap-2">
                        <Badge variant={e.status === "corrected" ? "default" : "outline"} className="text-[10px]">
                          {e.status === "corrected" ? "Corrigida" : "Pendente"}
                        </Badge>
                        <span className="text-muted-foreground">{e.wordCount} palavras</span>
                      </div>
                      <div className="text-right">
                        {e.score != null ? (
                          <span className="font-medium">{e.score.toFixed(0)}/1000</span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                        <p className="text-xs text-muted-foreground">{formatDate(e.createdAt)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {stats.achievements.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <Award className="w-4 h-4" /> Conquistas ({stats.achievements.length})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {stats.achievements.map(a => (
                    <div key={a.id} className="flex items-center gap-1.5 bg-secondary/50 rounded-lg px-2 py-1 text-xs">
                      <span>{a.icon}</span>
                      <span className="font-medium">{a.title}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm py-8 text-center">Não foi possível carregar os dados.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function Admin() {
  const { data: stats, isLoading: statsLoading } = useGetAdminStats();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const { data: studentsData, isLoading: studentsLoading } = useListAdminUsers({ search: debouncedSearch || undefined });
  const { data: _rooms } = useListRooms({ level: "EF" });
  const createQuestion = useAdminCreateQuestion();
  const createTheme = useAdminCreateEssayTheme();

  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [qOpen, setQOpen] = useState(false);
  const [tOpen, setTOpen] = useState(false);

  const [qForm, setQForm] = useState({
    roomId: 1,
    topic: "",
    statement: "",
    correctKey: "A",
    explanation: "",
    alternatives: [
      { key: "A", text: "" },
      { key: "B", text: "" },
      { key: "C", text: "" },
      { key: "D", text: "" },
    ],
  });

  const [tForm, setTForm] = useState({ title: "", description: "", level: "both" });

  let searchTimeout: ReturnType<typeof setTimeout>;
  function handleSearch(value: string) {
    setSearch(value);
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => setDebouncedSearch(value), 400);
  }

  function handleCreateQuestion() {
    createQuestion.mutate(
      { data: { ...qForm, alternatives: qForm.alternatives.filter(a => a.text) } },
      { onSuccess: () => {
        setQOpen(false);
        setQForm(f => ({ ...f, topic: "", statement: "", explanation: "", alternatives: f.alternatives.map(a => ({ ...a, text: "" })) }));
      }}
    );
  }

  function handleCreateTheme() {
    createTheme.mutate(
      { data: tForm },
      { onSuccess: () => { setTOpen(false); setTForm({ title: "", description: "", level: "both" }); } }
    );
  }

  const students = (studentsData as any)?.students ?? [];

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Painel Administrativo</h1>
          <p className="text-muted-foreground mt-1">Gerencie a plataforma Plano Aprovação.</p>
        </div>
        <Badge variant="secondary">Admin</Badge>
      </div>

      {statsLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[0,1,2,3].map(i => <Skeleton key={i} className="h-20 rounded-2xl" />)}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard
              label="Total de alunos"
              value={stats?.totalStudents ?? 0}
              icon={Users}
              color="bg-primary/10 text-primary"
              sub={`EF: ${stats?.efStudents ?? 0} · EM: ${stats?.emStudents ?? 0}`}
            />
            <StatCard
              label="Ativos esta semana"
              value={stats?.activeStudentsThisWeek ?? 0}
              icon={Activity}
              color="bg-green-100 text-green-600"
            />
            <StatCard
              label="Média de acerto"
              value={`${stats?.avgCorrectRate ?? 0}%`}
              icon={TrendingUp}
              color="bg-blue-100 text-blue-600"
            />
            <StatCard
              label="Questões respondidas"
              value={stats?.totalQuestionsAnswered ?? 0}
              icon={BookOpen}
              color="bg-amber-100 text-amber-600"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <StatCard
              label="Simulados realizados"
              value={stats?.totalSimulations ?? 0}
              icon={Target}
              color="bg-violet-100 text-violet-600"
            />
            <StatCard
              label="Redações enviadas"
              value={stats?.totalEssays ?? 0}
              icon={PenTool}
              color="bg-rose-100 text-rose-600"
            />
          </div>
        </>
      )}

      <Tabs defaultValue="students">
        <TabsList>
          <TabsTrigger value="students">Alunos</TabsTrigger>
          <TabsTrigger value="content">Conteúdo</TabsTrigger>
        </TabsList>

        <TabsContent value="students" className="space-y-4 mt-4">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome ou e-mail..."
              value={search}
              onChange={e => handleSearch(e.target.value)}
              className="pl-9"
            />
            {search && (
              <button
                onClick={() => { setSearch(""); setDebouncedSearch(""); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <Card className="border-0 shadow-sm overflow-auto">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center justify-between">
                <span>Lista de Alunos</span>
                {(studentsData as any)?.total != null && (
                  <span className="text-sm font-normal text-muted-foreground">
                    {(studentsData as any).total} aluno{(studentsData as any).total !== 1 ? "s" : ""}
                    {debouncedSearch ? ` encontrado${(studentsData as any).total !== 1 ? "s" : ""}` : ""}
                  </span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {studentsLoading ? (
                <div className="p-4 space-y-3">
                  {[0,1,2,3].map(i => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="border-b bg-secondary/30">
                    <tr>
                      <th className="text-left p-4 font-medium text-muted-foreground">Nome</th>
                      <th className="text-left p-4 font-medium text-muted-foreground hidden md:table-cell">E-mail</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Nível</th>
                      <th className="text-left p-4 font-medium text-muted-foreground hidden sm:table-cell">Questões</th>
                      <th className="text-left p-4 font-medium text-muted-foreground hidden sm:table-cell">Acerto</th>
                      <th className="text-left p-4 font-medium text-muted-foreground">Pontos</th>
                      <th className="text-left p-4 font-medium text-muted-foreground hidden lg:table-cell">Cadastro</th>
                      <th className="text-left p-4 font-medium text-muted-foreground hidden xl:table-cell">Último Acesso</th>
                      <th className="p-4" />
                    </tr>
                  </thead>
                  <tbody>
                    {students.length > 0 ? students.map((student: any) => (
                      <tr
                        key={student.id}
                        className="border-b hover:bg-secondary/20 transition-colors cursor-pointer"
                        onClick={() => setSelectedStudentId(student.id)}
                      >
                        <td className="p-4 font-medium max-w-[140px] truncate">{student.name}</td>
                        <td className="p-4 text-muted-foreground truncate max-w-[180px] hidden md:table-cell">{student.email}</td>
                        <td className="p-4">
                          <Badge variant={student.level ? "default" : "outline"} className="text-[10px]">
                            {student.level || "—"}
                          </Badge>
                        </td>
                        <td className="p-4 font-mono hidden sm:table-cell">{student.questionsAnswered}</td>
                        <td className="p-4 hidden sm:table-cell">
                          <span className={`font-medium ${
                            student.correctRate >= 70
                              ? "text-green-600"
                              : student.correctRate >= 40
                              ? "text-amber-600"
                              : student.questionsAnswered > 0
                              ? "text-red-600"
                              : "text-muted-foreground"
                          }`}>
                            {student.questionsAnswered > 0 ? `${student.correctRate}%` : "—"}
                          </span>
                        </td>
                        <td className="p-4 font-mono">{student.totalPoints}</td>
                        <td className="p-4 text-muted-foreground text-xs hidden lg:table-cell">
                          {formatDate(student.createdAt)}
                        </td>
                        <td className="p-4 text-muted-foreground text-xs hidden xl:table-cell">
                          {student.lastAccessAt ? (
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatDate(student.lastAccessAt)}
                            </span>
                          ) : "Nunca"}
                        </td>
                        <td className="p-4 text-muted-foreground">
                          <ChevronRight className="w-4 h-4" />
                        </td>
                      </tr>
                    )) : (
                      <tr>
                        <td colSpan={9} className="p-8 text-center text-muted-foreground">
                          {debouncedSearch ? `Nenhum aluno encontrado para "${debouncedSearch}".` : "Nenhum aluno cadastrado."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="content" className="space-y-4 mt-4">
          <div className="flex gap-3">
            <Button onClick={() => setQOpen(true)} data-testid="add-question">
              <Plus className="w-4 h-4 mr-2" />Adicionar Questão
            </Button>
            <Button variant="outline" onClick={() => setTOpen(true)} data-testid="add-theme">
              <Plus className="w-4 h-4 mr-2" />Adicionar Tema de Redação
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      {selectedStudentId !== null && (
        <StudentDetailModal
          studentId={selectedStudentId}
          open={selectedStudentId !== null}
          onClose={() => setSelectedStudentId(null)}
        />
      )}

      <Dialog open={qOpen} onOpenChange={setQOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Nova Questão</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Sala (Room ID)</Label>
              <Input type="number" value={qForm.roomId} onChange={e => setQForm(f => ({ ...f, roomId: parseInt(e.target.value) }))} />
            </div>
            <div>
              <Label>Tópico</Label>
              <Input value={qForm.topic} onChange={e => setQForm(f => ({ ...f, topic: e.target.value }))} />
            </div>
            <div>
              <Label>Enunciado</Label>
              <Textarea value={qForm.statement} onChange={e => setQForm(f => ({ ...f, statement: e.target.value }))} rows={3} />
            </div>
            {qForm.alternatives.map((alt, idx) => (
              <div key={alt.key}>
                <Label>Alternativa {alt.key}</Label>
                <Input value={alt.text} onChange={e => setQForm(f => ({ ...f, alternatives: f.alternatives.map((a, i) => i === idx ? { ...a, text: e.target.value } : a) }))} />
              </div>
            ))}
            <div>
              <Label>Gabarito (A/B/C/D)</Label>
              <Input value={qForm.correctKey} onChange={e => setQForm(f => ({ ...f, correctKey: e.target.value.toUpperCase() }))} maxLength={1} />
            </div>
            <div>
              <Label>Explicação</Label>
              <Textarea value={qForm.explanation} onChange={e => setQForm(f => ({ ...f, explanation: e.target.value }))} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setQOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreateQuestion} disabled={createQuestion.isPending} data-testid="save-question">
              {createQuestion.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={tOpen} onOpenChange={setTOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo Tema de Redação</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Título</Label>
              <Input value={tForm.title} onChange={e => setTForm(f => ({ ...f, title: e.target.value }))} />
            </div>
            <div>
              <Label>Descrição</Label>
              <Textarea value={tForm.description} onChange={e => setTForm(f => ({ ...f, description: e.target.value }))} rows={3} />
            </div>
            <div>
              <Label>Nível</Label>
              <div className="flex gap-2 mt-1">
                {["EF", "EM", "both"].map(l => (
                  <button key={l} onClick={() => setTForm(f => ({ ...f, level: l }))} className={`flex-1 py-2 rounded-xl border text-sm font-medium transition-all ${tForm.level === l ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}>
                    {l === "EF" ? "Fund." : l === "EM" ? "Médio" : "Ambos"}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreateTheme} disabled={createTheme.isPending} data-testid="save-theme">
              {createTheme.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
