import { useState } from "react";
import {
  Users, BookOpen, Target, PenTool, Plus, Search, X,
  TrendingUp, Activity, ChevronRight, RefreshCw, UserPlus, Crown, Ban, ShieldCheck, CalendarPlus,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  useGetAdminStats,
  useListAdminUsers,
  useAdminCreateQuestion,
  useAdminCreateEssayTheme,
  useAdminBulkUserAction,
  getListAdminUsersQueryKey,
  type ListAdminUsersFilter,
  type AdminBulkUserActionAction,
} from "@workspace/api-client-react";
import { useListRooms } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { StatCard, PlanBadge, formatDate } from "@/components/admin/shared";
import { StudentDetailModal } from "@/components/admin/StudentDetailModal";
import { CouponsManager } from "@/components/admin/CouponsManager";
import { AdminOverview } from "@/components/admin/AdminOverview";
import { AddUserDialog } from "@/components/admin/AddUserDialog";
import { KnowledgeManager } from "@/components/admin/KnowledgeManager";
import { ProfessorsManager } from "@/components/admin/ProfessorsManager";
import { QuestionsManager } from "@/components/admin/QuestionsManager";
import { PaymentsManager } from "@/components/admin/PaymentsManager";

const USER_FILTERS: { key: ListAdminUsersFilter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "legacy", label: "Fundadores" },
  { key: "free", label: "Grátis" },
  { key: "essential", label: "Essencial" },
  { key: "premium", label: "Completo VIP" },
  { key: "blocked", label: "Bloqueados" },
  { key: "inactive", label: "Inativos" },
];

export default function Admin() {
  const { data: stats, isLoading: statsLoading } = useGetAdminStats();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [userFilter, setUserFilter] = useState<ListAdminUsersFilter>("all");
  const { data: studentsData, isLoading: studentsLoading } = useListAdminUsers({
    filter: userFilter,
    search: debouncedSearch || undefined,
  });
  const { data: _rooms } = useListRooms({ level: "EF" });
  const createQuestion = useAdminCreateQuestion();
  const createTheme = useAdminCreateEssayTheme();
  const bulkAction = useAdminBulkUserAction();

  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [qOpen, setQOpen] = useState(false);
  const [tOpen, setTOpen] = useState(false);
  const [fixNamesLoading, setFixNamesLoading] = useState(false);
  const [fixNamesResult, setFixNamesResult] = useState<{ updated: number; skipped: number; total: number } | null>(null);

  async function handleFixNames() {
    setFixNamesLoading(true);
    setFixNamesResult(null);
    try {
      const key = localStorage.getItem("admin_key") || "";
      const res = await fetch("/api/admin/fix-names", {
        method: "POST",
        headers: { "Authorization": `Bearer ${key}` },
      });
      const data = await res.json();
      setFixNamesResult(data);
    } catch {
      setFixNamesResult(null);
    } finally {
      setFixNamesLoading(false);
    }
  }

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
  const selectedStudent = students.find((s: any) => s.id === selectedStudentId);

  function toggleSelect(id: number) {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }

  function toggleSelectAll() {
    setSelectedIds(prev =>
      prev.length === students.length ? [] : students.map((s: any) => s.id),
    );
  }

  function runBulk(action: AdminBulkUserActionAction, label: string, days?: number) {
    if (selectedIds.length === 0) return;
    bulkAction.mutate(
      { data: { ids: selectedIds, action, ...(days ? { days } : {}) } },
      {
        onSuccess: (res) => {
          toast({ title: `${label} (${res.updated})` });
          setSelectedIds([]);
          queryClient.invalidateQueries({ queryKey: getListAdminUsersQueryKey() });
        },
        onError: () => toast({ title: "Não foi possível concluir a ação em massa.", variant: "destructive" }),
      },
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Painel Administrativo</h1>
          <p className="text-muted-foreground mt-1">Gerencie a plataforma Plano Aprovação.</p>
        </div>
        <div className="flex flex-col items-end gap-2 shrink-0">
          <Badge variant="secondary">Admin</Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={handleFixNames}
            disabled={fixNamesLoading}
            className="text-xs"
          >
            <RefreshCw className={`w-3 h-3 mr-1.5 ${fixNamesLoading ? "animate-spin" : ""}`} />
            {fixNamesLoading ? "Corrigindo..." : "Corrigir Nomes"}
          </Button>
          {fixNamesResult && (
            <p className="text-xs text-muted-foreground">
              ✅ {fixNamesResult.updated} nome{fixNamesResult.updated !== 1 ? "s" : ""} atualizado{fixNamesResult.updated !== 1 ? "s" : ""}
              {fixNamesResult.skipped > 0 ? ` · ${fixNamesResult.skipped} sem nome` : ""}
            </p>
          )}
        </div>
      </div>

      {statsLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[0,1,2,3,4,5].map(i => <Skeleton key={i} className="h-16 rounded-2xl" />)}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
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
      )}

      <Tabs defaultValue="students">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="overview">Visão Geral</TabsTrigger>
          <TabsTrigger value="students">Alunos</TabsTrigger>
          <TabsTrigger value="payments">Pagamentos</TabsTrigger>
          <TabsTrigger value="coupons">Cupons</TabsTrigger>
          <TabsTrigger value="knowledge">Base de Conhecimento</TabsTrigger>
          <TabsTrigger value="professors">Professores IA</TabsTrigger>
          <TabsTrigger value="questions">Banco de Questões</TabsTrigger>
          <TabsTrigger value="content">Conteúdo</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <AdminOverview />
        </TabsContent>

        <TabsContent value="payments" className="mt-4">
          <PaymentsManager />
        </TabsContent>

        <TabsContent value="coupons" className="mt-4">
          <CouponsManager />
        </TabsContent>

        <TabsContent value="knowledge" className="mt-4">
          <KnowledgeManager />
        </TabsContent>

        <TabsContent value="professors" className="mt-4">
          <ProfessorsManager />
        </TabsContent>

        <TabsContent value="questions" className="mt-4">
          <QuestionsManager />
        </TabsContent>

        <TabsContent value="students" className="space-y-4 mt-4">
          <div className="flex flex-wrap items-center gap-3 justify-between">
            <div className="relative max-w-sm flex-1 min-w-[200px]">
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
            <Button onClick={() => setAddUserOpen(true)} data-testid="add-user">
              <UserPlus className="w-4 h-4 mr-2" /> Adicionar Aluno
            </Button>
          </div>

          <div className="flex flex-wrap gap-2">
            {USER_FILTERS.map(f => (
              <button
                key={f.key}
                onClick={() => { setUserFilter(f.key); setSelectedIds([]); }}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  userFilter === f.key
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground hover:bg-secondary/70"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3">
              <span className="text-sm font-medium mr-1">{selectedIds.length} selecionado{selectedIds.length !== 1 ? "s" : ""}</span>
              <Button size="sm" variant="outline" disabled={bulkAction.isPending} onClick={() => runBulk("grant_essential", "Essencial concedido")}>
                Essencial
              </Button>
              <Button size="sm" variant="outline" disabled={bulkAction.isPending} onClick={() => runBulk("grant_premium", "Completo VIP concedido")}>
                <Crown className="w-3.5 h-3.5 mr-1.5" /> Completo VIP
              </Button>
              <Button size="sm" variant="outline" disabled={bulkAction.isPending} onClick={() => runBulk("extend_trial", "Trial estendido", 7)}>
                <CalendarPlus className="w-3.5 h-3.5 mr-1.5" /> +7 dias
              </Button>
              <Button size="sm" variant="outline" disabled={bulkAction.isPending} onClick={() => runBulk("block", "Alunos bloqueados")}>
                <Ban className="w-3.5 h-3.5 mr-1.5" /> Bloquear
              </Button>
              <Button size="sm" variant="outline" disabled={bulkAction.isPending} onClick={() => runBulk("unblock", "Alunos desbloqueados")}>
                <ShieldCheck className="w-3.5 h-3.5 mr-1.5" /> Desbloquear
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>Limpar</Button>
            </div>
          )}

          <Card className="border-0 shadow-sm">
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
            <CardContent className="p-0 overflow-x-auto">
              {studentsLoading ? (
                <div className="p-4 space-y-3">
                  {[0,1,2,3].map(i => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="border-b bg-secondary/30">
                    <tr>
                      <th className="px-4 py-3 w-8">
                        <input
                          type="checkbox"
                          aria-label="Selecionar todos"
                          className="h-4 w-4 rounded border-input align-middle"
                          checked={students.length > 0 && selectedIds.length === students.length}
                          onChange={toggleSelectAll}
                        />
                      </th>
                      <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Nome</th>
                      <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap hidden lg:table-cell">E-mail</th>
                      <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Nível</th>
                      <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Plano</th>
                      <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap hidden md:table-cell">Questões</th>
                      <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap hidden md:table-cell">Acerto</th>
                      <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Pontos</th>
                      <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap hidden xl:table-cell">Cadastro</th>
                      <th className="px-4 py-3 w-8" />
                    </tr>
                  </thead>
                  <tbody>
                    {students.length > 0 ? students.map((student: any) => (
                      <tr
                        key={student.id}
                        className={`border-b hover:bg-secondary/20 transition-colors cursor-pointer ${student.blocked ? "opacity-60" : ""}`}
                        onClick={() => setSelectedStudentId(student.id)}
                      >
                        <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={`Selecionar ${student.name}`}
                            className="h-4 w-4 rounded border-input align-middle"
                            checked={selectedIds.includes(student.id)}
                            onChange={() => toggleSelect(student.id)}
                          />
                        </td>
                        <td className="px-4 py-3 font-medium">
                          <span className="flex items-center gap-1.5 max-w-[180px]">
                            <span className="truncate">{student.name}</span>
                            {student.blocked && <Ban className="w-3.5 h-3.5 text-rose-500 shrink-0" />}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground hidden lg:table-cell">
                          <span className="block max-w-[200px] truncate">{student.email}</span>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={student.level ? "default" : "outline"} className="text-[10px]">
                            {student.level || "—"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <PlanBadge plan={student.planType} />
                        </td>
                        <td className="px-4 py-3 font-mono hidden md:table-cell">{student.questionsAnswered}</td>
                        <td className="px-4 py-3 hidden md:table-cell">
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
                        <td className="px-4 py-3 font-mono">{student.totalPoints}</td>
                        <td className="px-4 py-3 text-muted-foreground text-xs hidden xl:table-cell">
                          {formatDate(student.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          <ChevronRight className="w-4 h-4" />
                        </td>
                      </tr>
                    )) : (
                      <tr>
                        <td colSpan={10} className="p-8 text-center text-muted-foreground">
                          {debouncedSearch
                            ? `Nenhum aluno encontrado para "${debouncedSearch}".`
                            : userFilter !== "all"
                            ? "Nenhum aluno neste filtro."
                            : "Nenhum aluno cadastrado."}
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
          planType={selectedStudent?.planType}
          blocked={!!selectedStudent?.blocked}
          open={selectedStudentId !== null}
          onClose={() => setSelectedStudentId(null)}
        />
      )}

      <AddUserDialog open={addUserOpen} onOpenChange={setAddUserOpen} />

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
