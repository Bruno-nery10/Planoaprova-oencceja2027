import { useState, useEffect, useCallback } from "react";
import {
  HelpCircle,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  Sparkles,
  Loader2,
  Trash2,
  Edit3,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { adminFetch, StatCard } from "./shared";

interface QuestionRow {
  id: number;
  roomId: number;
  subject: string | null;
  topic: string;
  contentGroup: string;
  difficulty: string;
  statement: string;
  alternatives: Array<{ key: string; text: string }>;
  correctKey: string;
  explanation: string;
  reviewStatus: "confirmed" | "pending_review" | "rejected";
  sourceDocumentId: number | null;
  sourceName: string | null;
  sourcePage: number | null;
}

interface RoomItem {
  id: number;
  name: string;
  subject: string;
  level: string;
}

interface DocItem {
  id: number;
  title: string;
  subject: string;
}

const DIFF_LABELS: Record<string, string> = {
  easy: "Fácil",
  medium: "Média",
  hard: "Difícil",
};

function ReviewBadge({ status }: { status: QuestionRow["reviewStatus"] }) {
  if (status === "confirmed") {
    return (
      <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-100 text-[10px]">
        <CheckCircle2 className="w-3 h-3 mr-1" /> Confirmada
      </Badge>
    );
  }
  if (status === "pending_review") {
    return (
      <Badge className="bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100 text-[10px]">
        <AlertTriangle className="w-3 h-3 mr-1" /> Revisar Gabarito
      </Badge>
    );
  }
  return (
    <Badge variant="destructive" className="text-[10px]">
      <XCircle className="w-3 h-3 mr-1" /> Rejeitada
    </Badge>
  );
}

export function QuestionsManager() {
  const { toast } = useToast();

  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [documents, setDocuments] = useState<DocItem[]>([]);
  const [summary, setSummary] = useState({ total: 0, confirmed: 0, pendingReview: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);

  const [reviewFilter, setReviewFilter] = useState<string>("all");
  const [roomFilter, setRoomFilter] = useState<string>("");
  const [search, setSearch] = useState("");

  const [selectedDocId, setSelectedDocId] = useState<string>("");
  const [extracting, setExtracting] = useState(false);

  const [editing, setEditing] = useState<QuestionRow | null>(null);
  const [saving, setSaving] = useState(false);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("reviewStatus", reviewFilter);
      if (roomFilter) params.set("roomId", roomFilter);
      if (search.trim()) params.set("search", search.trim());
      params.set("limit", "60");

      const res = await adminFetch(`/api/admin/questions?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      setQuestions(data.questions ?? []);
      setSummary(data.summary ?? { total: 0, confirmed: 0, pendingReview: 0, rejected: 0 });
      setRooms(data.rooms ?? []);
      setDocuments(data.documents ?? []);
      if (!selectedDocId && data.documents?.length > 0) {
        setSelectedDocId(String(data.documents[0].id));
      }
    } finally {
      setLoading(false);
    }
  }, [reviewFilter, roomFilter, search, selectedDocId]);

  useEffect(() => {
    void loadQuestions();
  }, [reviewFilter, roomFilter]);

  async function handleExtractFromPdf() {
    if (!selectedDocId) return;
    setExtracting(true);
    try {
      const res = await adminFetch(`/api/admin/questions/extract/${selectedDocId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxWindows: 35 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro na extração");

      toast({
        title: `Extração concluída: ${data.insertedConfirmed} confirmadas, ${data.insertedPendingReview} pendentes de revisão (${data.skippedDuplicates} duplicadas ignoradas).`,
      });
      await loadQuestions();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Erro ao extrair questões do PDF.",
        variant: "destructive",
      });
    } finally {
      setExtracting(false);
    }
  }

  async function handleSaveQuestion(nextStatus?: QuestionRow["reviewStatus"]) {
    if (!editing) return;
    setSaving(true);
    try {
      const payload = {
        roomId: editing.roomId,
        topic: editing.topic,
        contentGroup: editing.contentGroup,
        difficulty: editing.difficulty,
        statement: editing.statement,
        alternatives: editing.alternatives,
        correctKey: editing.correctKey,
        explanation: editing.explanation,
        reviewStatus: nextStatus ?? editing.reviewStatus,
      };
      const res = await adminFetch(`/api/admin/questions/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro ao salvar");

      toast({ title: "Questão atualizada com sucesso!" });
      setEditing(null);
      await loadQuestions();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Erro ao atualizar questão.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Excluir esta questão do banco?")) return;
    const res = await adminFetch(`/api/admin/questions/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: "Questão removida." });
      void loadQuestions();
    }
  }

  const roomMap = new Map(rooms.map((r) => [r.id, `${r.name} (${r.level})`]));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Total no Banco" value={summary.total} icon={HelpCircle} color="bg-primary/10 text-primary" />
        <StatCard label="Confirmadas" value={summary.confirmed} icon={CheckCircle2} color="bg-emerald-100 text-emerald-600" />
        <StatCard label="Aguardando Revisão" value={summary.pendingReview} icon={AlertTriangle} color="bg-amber-100 text-amber-600" />
        <StatCard label="Rejeitadas" value={summary.rejected} icon={XCircle} color="bg-rose-100 text-rose-600" />
      </div>

      {/* Extract from PDF card */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" /> Extrair Questões de PDFs Indexados
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            O extrator identifica questões reais no material e preserva o gabarito quando explícito no PDF. Quando o gabarito não está confirmado no texto, a questão entra como <strong>Revisar Gabarito</strong> — nenhum gabarito é inventado.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="h-10 flex-1 rounded-md border border-input bg-background px-3 text-sm"
            >
              {documents.length === 0 && <option value="">Nenhum PDF indexado disponível</option>}
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.subject})
                </option>
              ))}
            </select>
            <Button onClick={() => void handleExtractFromPdf()} disabled={extracting || !selectedDocId}>
              {extracting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Extraindo...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-2" /> Extrair Questões
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: "all", label: "Todas" },
            { key: "pending_review", label: `Revisar Gabarito (${summary.pendingReview})` },
            { key: "confirmed", label: "Confirmadas" },
            { key: "rejected", label: "Rejeitadas" },
          ].map((f) => (
            <button
              key={f.key}
              onClick={() => setReviewFilter(f.key)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                reviewFilter === f.key
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground hover:bg-secondary/80"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <select
          value={roomFilter}
          onChange={(e) => setRoomFilter(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-xs"
        >
          <option value="">Todas as disciplinas/salas</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} ({r.level})
            </option>
          ))}
        </select>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar no enunciado ou assunto..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void loadQuestions(); }}
            className="h-9 pl-8 text-xs"
          />
        </div>
        <Button size="sm" variant="outline" onClick={() => void loadQuestions()}>
          Filtrar
        </Button>
      </div>

      {/* Question list */}
      <Card className="border-0 shadow-sm">
        <CardContent className="p-0 divide-y">
          {loading ? (
            <div className="p-4 space-y-2">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}
            </div>
          ) : questions.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Nenhuma questão encontrada para os filtros selecionados.
            </div>
          ) : (
            questions.map((q) => (
              <div key={q.id} className="p-4 flex items-start justify-between gap-4 hover:bg-secondary/20">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono text-muted-foreground">#{q.id}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {roomMap.get(q.roomId) ?? `Sala ${q.roomId}`}
                    </Badge>
                    <Badge variant="secondary" className="text-[10px]">{q.topic}</Badge>
                    <Badge variant="outline" className="text-[10px]">
                      {DIFF_LABELS[q.difficulty] ?? q.difficulty}
                    </Badge>
                    <ReviewBadge status={q.reviewStatus} />
                    {q.correctKey && (
                      <Badge variant="outline" className="text-[10px] font-bold">
                        Gabarito: {q.correctKey}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm leading-snug line-clamp-2">{q.statement}</p>
                  {q.sourceName && (
                    <p className="text-[11px] text-muted-foreground">
                      Origem: {q.sourceName}{q.sourcePage ? ` · Pág. ${q.sourcePage}` : ""}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button variant="outline" size="sm" onClick={() => setEditing({ ...q })}>
                    <Edit3 className="w-3.5 h-3.5 mr-1" /> Revisar
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => void handleDelete(q.id)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Review / Edit Dialog */}
      <Dialog open={!!editing} onOpenChange={(open) => { if (!open) setEditing(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Revisar Questão #{editing?.id}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label>Sala / Disciplina</Label>
                  <select
                    value={editing.roomId}
                    onChange={(e) => setEditing({ ...editing, roomId: Number(e.target.value) })}
                    className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>{r.name} ({r.level})</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Assunto / Bloco</Label>
                  <Input
                    value={editing.topic}
                    onChange={(e) => setEditing({ ...editing, topic: e.target.value, contentGroup: e.target.value })}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Dificuldade</Label>
                  <select
                    value={editing.difficulty}
                    onChange={(e) => setEditing({ ...editing, difficulty: e.target.value })}
                    className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="easy">Fácil</option>
                    <option value="medium">Média</option>
                    <option value="hard">Difícil</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <Label>Enunciado</Label>
                <Textarea
                  rows={4}
                  value={editing.statement}
                  onChange={(e) => setEditing({ ...editing, statement: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label>Alternativas</Label>
                {editing.alternatives.map((alt, idx) => (
                  <div key={alt.key} className="flex items-center gap-2">
                    <span className="font-bold text-xs w-6">{alt.key})</span>
                    <Input
                      value={alt.text}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          alternatives: editing.alternatives.map((a, i) =>
                            i === idx ? { ...a, text: e.target.value } : a,
                          ),
                        })
                      }
                      className="h-9 text-xs"
                    />
                  </div>
                ))}
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Gabarito Oficial</Label>
                  <select
                    value={editing.correctKey}
                    onChange={(e) => setEditing({ ...editing, correctKey: e.target.value })}
                    className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="">Não definido</option>
                    {editing.alternatives.map((a) => (
                      <option key={a.key} value={a.key}>{a.key}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Origem</Label>
                  <Input
                    disabled
                    value={`${editing.sourceName ?? "Manual"}${editing.sourcePage ? ` (Pág. ${editing.sourcePage})` : ""}`}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label>Explicação da Resposta</Label>
                <Textarea
                  rows={3}
                  value={editing.explanation}
                  onChange={(e) => setEditing({ ...editing, explanation: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="destructive" onClick={() => void handleSaveQuestion("rejected")} disabled={saving}>
              Rejeitar
            </Button>
            <Button variant="outline" onClick={() => void handleSaveQuestion()} disabled={saving}>
              Salvar Rascunho
            </Button>
            <Button onClick={() => void handleSaveQuestion("confirmed")} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : null}
              Confirmar e Publicar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
