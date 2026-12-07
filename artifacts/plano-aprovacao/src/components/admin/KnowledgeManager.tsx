import { useState, useEffect, useCallback, useRef } from "react";
import {
  FileText,
  Upload,
  RefreshCw,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Clock,
  Loader2,
  Search,
  Database,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { adminFetch, formatDateTime, StatCard } from "./shared";

interface RoomItem {
  id: number;
  name: string;
  subject: string;
  level: string;
}

interface KnowledgeDoc {
  id: number;
  title: string;
  fileName: string;
  storagePath: string;
  fileSizeBytes: number;
  category: string;
  level: string;
  subject: string;
  roomIds: number[];
  pageCount: number;
  chunkCount: number;
  questionsExtracted: number;
  status: "pending" | "processing" | "completed" | "failed";
  errorMessage: string | null;
  processedAt: string | null;
  createdAt: string;
}

interface SummaryStats {
  total: number;
  completed: number;
  processing: number;
  pending: number;
  failed: number;
  totalChunks: number;
  totalPages: number;
}

const SUBJECT_OPTIONS = [
  "Língua Portuguesa",
  "Matemática",
  "Ciências",
  "História",
  "Geografia",
  "Física",
  "Química",
  "Biologia",
  "Ciências Humanas",
  "Ciências da Natureza",
  "Geral",
];

const CATEGORY_LABELS: Record<string, string> = {
  student_guide: "Caderno do Estudante",
  teacher_guide: "Livro do Professor",
  exam: "Prova / Simulado",
  exercise_list: "Lista de Exercícios",
  general: "Material Geral",
};

function formatBytes(bytes: number): string {
  if (!bytes) return "0 KB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(2)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function StatusBadge({ status }: { status: KnowledgeDoc["status"] }) {
  if (status === "completed") {
    return (
      <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-100 text-[11px]">
        <CheckCircle2 className="w-3 h-3 mr-1" /> Indexado
      </Badge>
    );
  }
  if (status === "processing") {
    return (
      <Badge className="bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-100 text-[11px]">
        <Loader2 className="w-3 h-3 mr-1 animate-spin" /> Processando
      </Badge>
    );
  }
  if (status === "pending") {
    return (
      <Badge variant="secondary" className="text-[11px]">
        <Clock className="w-3 h-3 mr-1" /> Na fila
      </Badge>
    );
  }
  return (
    <Badge variant="destructive" className="text-[11px]">
      <AlertCircle className="w-3 h-3 mr-1" /> Erro
    </Badge>
  );
}

export function KnowledgeManager() {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [summary, setSummary] = useState<SummaryStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [subject, setSubject] = useState("Matemática");
  const [level, setLevel] = useState<"EF" | "EM" | "both">("both");
  const [category, setCategory] = useState("student_guide");
  const [selectedRoomIds, setSelectedRoomIds] = useState<number[]>([]);
  const [uploading, setUploading] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchRoomId, setSearchRoomId] = useState<number>(1);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<any[] | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [roomsRes, docsRes] = await Promise.all([
        adminFetch("/api/admin/knowledge/rooms"),
        adminFetch("/api/admin/knowledge/documents"),
      ]);
      if (roomsRes.ok) {
        const rData = (await roomsRes.json()) as RoomItem[];
        setRooms(rData);
        if (rData.length > 0 && selectedRoomIds.length === 0) {
          const matched = rData.filter((r) => r.subject === subject || r.name === subject);
          if (matched.length > 0) setSelectedRoomIds(matched.map((r) => r.id));
        }
      }
      if (docsRes.ok) {
        const dData = (await docsRes.json()) as {
          documents: KnowledgeDoc[];
          summary: SummaryStats;
        };
        setDocs(dData.documents);
        setSummary(dData.summary);
      }
    } finally {
      setLoading(false);
    }
  }, [subject, selectedRoomIds.length]);

  useEffect(() => {
    void loadData();
  }, []);

  // Poll automatically while any document is pending or processing
  useEffect(() => {
    const hasActive = docs.some((d) => d.status === "pending" || d.status === "processing");
    if (!hasActive) return;
    const timer = setInterval(() => {
      void loadData();
    }, 3000);
    return () => clearInterval(timer);
  }, [docs, loadData]);

  function handleSubjectPresetChange(nextSubject: string) {
    setSubject(nextSubject);
    if (rooms.length === 0) return;
    let matched: RoomItem[] = [];
    if (nextSubject === "Ciências Humanas") {
      matched = rooms.filter((r) => ["História", "Geografia"].includes(r.subject));
    } else if (nextSubject === "Ciências da Natureza") {
      matched = rooms.filter((r) => ["Ciências", "Física", "Química", "Biologia"].includes(r.subject));
    } else if (nextSubject === "Geral") {
      matched = [];
    } else {
      matched = rooms.filter(
        (r) => r.name === nextSubject || r.subject === nextSubject || (nextSubject === "Língua Portuguesa" && r.subject === "Português"),
      );
    }
    if (level !== "both") {
      matched = matched.filter((r) => r.level === level);
    }
    setSelectedRoomIds(matched.map((r) => r.id));
  }

  function handleLevelChange(nextLevel: "EF" | "EM" | "both") {
    setLevel(nextLevel);
    if (rooms.length === 0) return;
    const base = rooms.filter((r) => {
      if (subject === "Ciências Humanas") return ["História", "Geografia"].includes(r.subject);
      if (subject === "Ciências da Natureza") return ["Ciências", "Física", "Química", "Biologia"].includes(r.subject);
      if (subject === "Geral") return false;
      return r.name === subject || r.subject === subject || (subject === "Língua Portuguesa" && r.subject === "Português");
    });
    const filtered = nextLevel === "both" ? base : base.filter((r) => r.level === nextLevel);
    setSelectedRoomIds(filtered.map((r) => r.id));
  }

  function toggleRoom(roomId: number) {
    setSelectedRoomIds((prev) =>
      prev.includes(roomId) ? prev.filter((id) => id !== roomId) : [...prev, roomId],
    );
  }

  async function handleUpload() {
    if (selectedFiles.length === 0) {
      toast({ title: "Selecione pelo menos um arquivo PDF.", variant: "destructive" });
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      selectedFiles.forEach((f) => formData.append("files", f));
      formData.append("subject", subject);
      formData.append("level", level);
      formData.append("category", category);
      formData.append("roomIds", JSON.stringify(selectedRoomIds));

      const res = await adminFetch("/api/admin/knowledge/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Erro no upload");
      }

      const queued = (data.results as any[]).filter((r) => r.status === "queued" || r.status === "requeued").length;
      const duplicates = (data.results as any[]).filter((r) => r.status === "duplicate").length;
      const errors = (data.results as any[]).filter((r) => r.status === "error").length;

      toast({
        title: `Upload concluído: ${queued} enviado(s) para processamento${duplicates ? `, ${duplicates} duplicado(s)` : ""}${errors ? `, ${errors} erro(s)` : ""}.`,
      });
      setSelectedFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadData();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Falha ao enviar PDFs.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleReprocess(id: number) {
    const res = await adminFetch(`/api/admin/knowledge/documents/${id}/reprocess`, { method: "POST" });
    if (res.ok) {
      toast({ title: "Documento recolocado na fila de processamento." });
      void loadData();
    } else {
      toast({ title: "Não foi possível reprocessar.", variant: "destructive" });
    }
  }

  async function handleDelete(id: number, fileName: string) {
    if (!confirm(`Remover "${fileName}" do Storage e da base de conhecimento?`)) return;
    const res = await adminFetch(`/api/admin/knowledge/documents/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: "Documento removido." });
      void loadData();
    } else {
      toast({ title: "Erro ao remover documento.", variant: "destructive" });
    }
  }

  async function handleSemanticSearch() {
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await adminFetch("/api/admin/knowledge/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: searchQuery.trim(), roomId: searchRoomId, limit: 5 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro na busca");
      setSearchResults(data.results ?? []);
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Erro ao testar pesquisa semântica.",
        variant: "destructive",
      });
    } finally {
      setSearching(false);
    }
  }

  const roomNameById = new Map(rooms.map((r) => [r.id, `${r.name} (${r.level})`]));

  return (
    <div className="space-y-6">
      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Documentos PDF" value={summary?.total ?? 0} icon={FileText} color="bg-primary/10 text-primary" />
        <StatCard label="Indexados (OK)" value={summary?.completed ?? 0} icon={CheckCircle2} color="bg-emerald-100 text-emerald-600" />
        <StatCard label="Trechos Vetorizados" value={summary?.totalChunks ?? 0} icon={Database} color="bg-blue-100 text-blue-600" sub={`${summary?.totalPages ?? 0} páginas`} />
        <StatCard label="Com Erro" value={summary?.failed ?? 0} icon={AlertCircle} color="bg-rose-100 text-rose-600" />
      </div>

      {/* Batch Upload Card */}
      <Card className="border-0 shadow-sm">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Upload className="w-4 h-4 text-primary" /> Importar PDFs em Lote (Supabase Storage + pgvector)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Disciplina / Área</Label>
              <select
                value={subject}
                onChange={(e) => handleSubjectPresetChange(e.target.value)}
                className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                {SUBJECT_OPTIONS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Nível</Label>
              <select
                value={level}
                onChange={(e) => handleLevelChange(e.target.value as "EF" | "EM" | "both")}
                className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="both">Ambos (EF e EM)</option>
                <option value="EF">Ensino Fundamental</option>
                <option value="EM">Ensino Médio</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Categoria do Material</Label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Salas vinculadas (quais Professores IA consultarão este PDF)</Label>
            <div className="flex flex-wrap gap-2">
              {rooms.map((r) => {
                const active = selectedRoomIds.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => toggleRoom(r.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      active
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:border-primary/40"
                    }`}
                  >
                    {r.name} ({r.level})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Arquivos PDF (selecione 1 ou vários de uma vez)</Label>
            <Input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              multiple
              onChange={(e) => setSelectedFiles(Array.from(e.target.files ?? []))}
              className="cursor-pointer"
            />
            {selectedFiles.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {selectedFiles.length} arquivo(s) selecionado(s): {selectedFiles.map((f) => f.name).join(", ")}
              </p>
            )}
          </div>

          <div className="flex justify-end">
            <Button onClick={handleUpload} disabled={uploading || selectedFiles.length === 0}>
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Enviando para Storage...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 mr-2" /> Enviar e Processar Automaticamente
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Documents List */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-base">Documentos Cadastrados ({docs.length})</CardTitle>
          <Button variant="outline" size="sm" onClick={() => void loadData()}>
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Atualizar
          </Button>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {loading ? (
            <div className="p-4 space-y-2">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}
            </div>
          ) : docs.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Nenhum PDF importado ainda. Selecione os arquivos acima para enviar ao Supabase Storage.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b bg-secondary/30">
                <tr>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Documento</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Disciplina / Salas</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Págs / Trechos</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Status</th>
                  <th className="text-right px-4 py-3 font-medium text-muted-foreground">Ações</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((doc) => (
                  <tr key={doc.id} className="border-b last:border-b-0 hover:bg-secondary/20">
                    <td className="px-4 py-3">
                      <p className="font-medium truncate max-w-[240px]" title={doc.fileName}>{doc.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {CATEGORY_LABELS[doc.category] ?? doc.category} · {formatBytes(doc.fileSizeBytes)} · {formatDateTime(doc.createdAt)}
                      </p>
                      {doc.errorMessage && (
                        <p className="text-xs text-destructive mt-1">{doc.errorMessage}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-xs">{doc.subject} ({doc.level === "both" ? "EF/EM" : doc.level})</p>
                      <p className="text-[11px] text-muted-foreground max-w-[220px] truncate">
                        {doc.roomIds.length > 0
                          ? doc.roomIds.map((id) => roomNameById.get(id) ?? `#${id}`).join(", ")
                          : "Sem vínculo de sala específico"}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {doc.pageCount} pág · {doc.chunkCount} trechos
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={doc.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Reprocessar texto e embeddings"
                        onClick={() => void handleReprocess(doc.id)}
                        disabled={doc.status === "processing"}
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Excluir documento"
                        className="text-destructive hover:text-destructive"
                        onClick={() => void handleDelete(doc.id, doc.fileName)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Semantic Search Tester */}
      <Card className="border-0 shadow-sm">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Search className="w-4 h-4 text-primary" /> Testar Pesquisa Semântica por Disciplina (pgvector)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={searchRoomId}
              onChange={(e) => setSearchRoomId(Number(e.target.value))}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm sm:w-64"
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>{r.name} ({r.level})</option>
              ))}
            </select>
            <Input
              placeholder="Ex: como calcular porcentagem ou regra de três..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void handleSemanticSearch(); }}
              className="flex-1"
            />
            <Button onClick={() => void handleSemanticSearch()} disabled={searching}>
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : "Buscar"}
            </Button>
          </div>

          {searchResults && (
            <div className="space-y-2">
              {searchResults.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nenhum trecho relevante encontrado nesta disciplina.</p>
              ) : (
                searchResults.map((r) => (
                  <div key={r.chunkId} className="p-3 rounded-xl border bg-secondary/20 text-xs space-y-1">
                    <div className="flex items-center justify-between font-semibold">
                      <span>{r.documentTitle} · Pág. {r.pageNumber}</span>
                      <Badge variant="outline" className="text-[10px]">
                        {(r.similarity * 100).toFixed(1)}% similaridade
                      </Badge>
                    </div>
                    <p className="text-muted-foreground whitespace-pre-line line-clamp-4">{r.content}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
