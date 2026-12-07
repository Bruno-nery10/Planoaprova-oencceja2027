import { useState, useEffect, useCallback } from "react";
import {
  Bot,
  Save,
  Send,
  Loader2,
  BookOpen,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { adminFetch } from "./shared";

interface ProfessorItem {
  id: number;
  roomId: number;
  code: string;
  name: string;
  subject: string;
  level: string;
  persona: string;
  methodology: string;
  systemInstructions: string;
  curriculumTopics: string[];
  temperature: number;
  active: boolean;
  roomName: string;
  roomIcon: string;
  indexedDocuments: number;
  indexedChunks: number;
}

interface TestSource {
  chunkId: number;
  documentTitle: string;
  pageNumber: number;
  similarity: number;
  content: string;
}

export function ProfessorsManager() {
  const { toast } = useToast();
  const [professors, setProfessors] = useState<ProfessorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const [form, setForm] = useState({
    name: "",
    persona: "",
    methodology: "",
    systemInstructions: "",
    topicsText: "",
    temperature: 0.35,
    active: true,
  });
  const [saving, setSaving] = useState(false);

  const [testQuestion, setTestQuestion] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    reply: string;
    sources: TestSource[];
  } | null>(null);

  const selectProfessor = useCallback((p: ProfessorItem) => {
    setSelectedId(p.id);
    setForm({
      name: p.name,
      persona: p.persona,
      methodology: p.methodology,
      systemInstructions: p.systemInstructions,
      topicsText: (p.curriculumTopics ?? []).join(", "),
      temperature: p.temperature ?? 0.35,
      active: p.active,
    });
    setTestResult(null);
  }, []);

  const loadProfessors = useCallback(async () => {
    try {
      const res = await adminFetch("/api/admin/professors");
      if (!res.ok) return;
      const data = (await res.json()) as { professors: ProfessorItem[] };
      setProfessors(data.professors);
      if (data.professors.length > 0 && selectedId === null) {
        selectProfessor(data.professors[0]!);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedId, selectProfessor]);

  useEffect(() => {
    void loadProfessors();
  }, []);

  const selectedProf = professors.find((p) => p.id === selectedId) ?? null;

  async function handleSave() {
    if (!selectedProf) return;
    setSaving(true);
    try {
      const curriculumTopics = form.topicsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await adminFetch(`/api/admin/professors/${selectedProf.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          persona: form.persona,
          methodology: form.methodology,
          systemInstructions: form.systemInstructions,
          curriculumTopics,
          temperature: Number(form.temperature),
          active: form.active,
        }),
      });
      if (!res.ok) throw new Error("Erro ao salvar professor");
      toast({ title: `Configurações de "${form.name}" salvas!` });
      await loadProfessors();
    } catch {
      toast({ title: "Não foi possível salvar as alterações.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    if (!selectedProf || !testQuestion.trim()) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await adminFetch(`/api/admin/professors/${selectedProf.id}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: testQuestion.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Falha ao testar professor");
      setTestResult({ reply: data.reply, sources: data.sources ?? [] });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Erro ao testar professor.",
        variant: "destructive",
      });
    } finally {
      setTesting(false);
    }
  }

  if (loading) {
    return (
      <div className="grid md:grid-cols-3 gap-4">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 md:col-span-2 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="grid md:grid-cols-3 gap-6">
      {/* Professor selector list */}
      <Card className="border-0 shadow-sm h-fit">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Bot className="w-4 h-4 text-primary" /> Professores por Disciplina ({professors.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-2 space-y-1 max-h-[600px] overflow-y-auto">
          {professors.map((prof) => {
            const active = prof.id === selectedId;
            return (
              <button
                key={prof.id}
                onClick={() => selectProfessor(prof)}
                className={`w-full text-left p-3 rounded-xl transition-all border ${
                  active
                    ? "border-primary bg-primary/5"
                    : "border-transparent hover:bg-secondary/50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm truncate">
                    {prof.roomIcon} {prof.roomName}
                  </span>
                  <Badge variant="outline" className="text-[10px] shrink-0">
                    {prof.level}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground truncate mt-0.5">{prof.name}</p>
                <div className="flex items-center gap-2 mt-1.5 text-[10px] text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <BookOpen className="w-3 h-3" /> {prof.indexedDocuments} PDF(s) · {prof.indexedChunks} trechos
                  </span>
                </div>
              </button>
            );
          })}
        </CardContent>
      </Card>

      {/* Editor + Live RAG Test */}
      <div className="md:col-span-2 space-y-6">
        {selectedProf && (
          <>
            <Card className="border-0 shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div>
                  <CardTitle className="text-base">{selectedProf.name}</CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Código: <span className="font-mono">{selectedProf.code}</span> · Sala #{selectedProf.roomId} ({selectedProf.indexedDocuments} PDFs vinculados)
                  </p>
                </div>
                <Badge variant={form.active ? "default" : "secondary"}>
                  {form.active ? "Ativo" : "Inativo"}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Nome e Identificação</Label>
                    <Input
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Tópicos Prioritários (separados por vírgula)</Label>
                    <Input
                      value={form.topicsText}
                      onChange={(e) => setForm((f) => ({ ...f, topicsText: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Persona e Linguagem</Label>
                  <Textarea
                    rows={3}
                    value={form.persona}
                    onChange={(e) => setForm((f) => ({ ...f, persona: e.target.value }))}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Metodologia de Ensino</Label>
                  <Textarea
                    rows={4}
                    value={form.methodology}
                    onChange={(e) => setForm((f) => ({ ...f, methodology: e.target.value }))}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Instruções Específicas da Disciplina</Label>
                  <Textarea
                    rows={3}
                    value={form.systemInstructions}
                    onChange={(e) => setForm((f) => ({ ...f, systemInstructions: e.target.value }))}
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.active}
                      onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                    />
                    Professor ativo para alunos
                  </label>

                  <Button onClick={() => void handleSave()} disabled={saving}>
                    {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                    Salvar Configurações
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Test Chat Card */}
            <Card className="border-0 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" /> Testar Professor com Base de Conhecimento (RAG)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-2">
                  <Input
                    placeholder={`Faça uma pergunta de ${selectedProf.roomName} (${selectedProf.level})...`}
                    value={testQuestion}
                    onChange={(e) => setTestQuestion(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") void handleTest(); }}
                  />
                  <Button onClick={() => void handleTest()} disabled={testing || !testQuestion.trim()}>
                    {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </Button>
                </div>

                {testResult && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-muted text-sm whitespace-pre-line leading-relaxed">
                      {testResult.reply}
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Trechos dos PDFs consultados ({testResult.sources.length})
                      </p>
                      {testResult.sources.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          Nenhum trecho dos PDFs ultrapassou o corte de similaridade — o professor utilizou conhecimento geral confiável da disciplina.
                        </p>
                      ) : (
                        testResult.sources.map((s) => (
                          <div key={s.chunkId} className="p-2.5 rounded-lg border text-xs bg-secondary/20">
                            <span className="font-semibold">
                              {s.documentTitle} · Pág. {s.pageNumber} ({(s.similarity * 100).toFixed(0)}%)
                            </span>
                            <p className="text-muted-foreground line-clamp-2 mt-0.5">{s.content}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
