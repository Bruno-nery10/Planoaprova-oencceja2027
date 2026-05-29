import { useState } from "react";
import { Users, BookOpen, Target, PenTool, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useGetAdminStats, useListStudents, useAdminCreateQuestion, useAdminCreateEssayTheme } from "@workspace/api-client-react";
import { useListRooms } from "@workspace/api-client-react";

function StatCard({ label, value, icon: Icon, color }: any) {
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

export default function Admin() {
  const { data: stats, isLoading: statsLoading } = useGetAdminStats();
  const { data: studentsData } = useListStudents();
  const { data: rooms } = useListRooms({ level: "EF" });
  const createQuestion = useAdminCreateQuestion();
  const createTheme = useAdminCreateEssayTheme();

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

  function handleCreateQuestion() {
    createQuestion.mutate(
      { data: { ...qForm, alternatives: qForm.alternatives.filter(a => a.text) } },
      { onSuccess: () => { setQOpen(false); setQForm(f => ({ ...f, topic: "", statement: "", explanation: "", alternatives: f.alternatives.map(a => ({ ...a, text: "" })) })); } }
    );
  }

  function handleCreateTheme() {
    createTheme.mutate(
      { data: tForm },
      { onSuccess: () => { setTOpen(false); setTForm({ title: "", description: "", level: "both" }); } }
    );
  }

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
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard label="Alunos" value={stats?.totalStudents ?? 0} icon={Users} color="bg-primary/10 text-primary" />
          <StatCard label="Questões" value={stats?.totalQuestions ?? 0} icon={BookOpen} color="bg-green-100 text-green-600" />
          <StatCard label="Simulados" value={stats?.totalSimulations ?? 0} icon={Target} color="bg-blue-100 text-blue-600" />
          <StatCard label="Redações" value={stats?.totalEssays ?? 0} icon={PenTool} color="bg-amber-100 text-amber-600" />
        </div>
      )}

      <Tabs defaultValue="students">
        <TabsList>
          <TabsTrigger value="students">Alunos</TabsTrigger>
          <TabsTrigger value="content">Conteúdo</TabsTrigger>
        </TabsList>

        <TabsContent value="students" className="space-y-4 mt-4">
          <Card className="border-0 shadow-sm overflow-auto">
            <CardHeader>
              <CardTitle className="text-base">Lista de Alunos</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <thead className="border-b bg-secondary/30">
                  <tr>
                    <th className="text-left p-4 font-medium text-muted-foreground">Nome</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Email</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Nível</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Pontos</th>
                  </tr>
                </thead>
                <tbody>
                  {(studentsData as any)?.students?.map((student: any) => (
                    <tr key={student.id} className="border-b hover:bg-secondary/20 transition-colors">
                      <td className="p-4 font-medium">{student.name}</td>
                      <td className="p-4 text-muted-foreground truncate max-w-[180px]">{student.email}</td>
                      <td className="p-4">
                        <Badge variant={student.level ? "default" : "outline"} className="text-[10px]">
                          {student.level || "Sem nível"}
                        </Badge>
                      </td>
                      <td className="p-4 font-mono">{student.totalPoints}</td>
                    </tr>
                  )) || (
                    <tr>
                      <td colSpan={4} className="p-8 text-center text-muted-foreground">Nenhum aluno cadastrado.</td>
                    </tr>
                  )}
                </tbody>
              </table>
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

      {/* Create Question Dialog */}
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

      {/* Create Theme Dialog */}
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
