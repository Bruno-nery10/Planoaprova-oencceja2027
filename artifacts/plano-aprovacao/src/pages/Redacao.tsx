import { useState } from "react";
import { Link, useLocation } from "wouter";
import { PenTool, Plus, CheckCircle2, Clock, ChevronRight, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useListEssays, useListEssayThemes, useCreateEssay, useCorrectEssay } from "@workspace/api-client-react";

function EssayCard({ essay }: { essay: any }) {
  const correction = useCorrectEssay();
  const { refetch } = useListEssays();

  function handleCorrect() {
    correction.mutate({ id: essay.id }, { onSuccess: () => refetch() });
  }

  return (
    <Link href={`/redacao/${essay.id}`}>
      <Card className="border-0 shadow-sm hover:shadow-md transition-all cursor-pointer group">
        <CardContent className="p-5 flex items-center gap-4">
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${essay.status === "corrected" ? "bg-green-100 text-green-600" : "bg-amber-100 text-amber-600"}`}>
            {essay.status === "corrected" ? <CheckCircle2 className="w-6 h-6" /> : <Clock className="w-6 h-6" />}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm group-hover:text-primary transition-colors truncate">{essay.theme}</p>
            <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
              <span>{essay.wordCount} palavras</span>
              {essay.status === "corrected" && essay.score !== null && (
                <Badge variant="default" className="text-[10px]">Nota {essay.score}/200</Badge>
              )}
              <Badge variant={essay.status === "corrected" ? "default" : "secondary"} className="text-[10px]">
                {essay.status === "corrected" ? "Corrigida" : "Pendente"}
              </Badge>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        </CardContent>
      </Card>
    </Link>
  );
}

export default function Redacao() {
  const { data: essays, isLoading, refetch } = useListEssays();
  const { data: themes } = useListEssayThemes();
  const mutation = useCreateEssay();
  const [, setLocation] = useLocation();

  const [open, setOpen] = useState(false);
  const [selectedTheme, setSelectedTheme] = useState<number | null>(null);
  const [text, setText] = useState("");

  const wordCount = text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;

  function handleCreate() {
    if (!selectedTheme || !text.trim()) return;
    mutation.mutate(
      { data: { themeId: selectedTheme, text } },
      {
        onSuccess: (data: any) => {
          setOpen(false);
          setText("");
          setSelectedTheme(null);
          refetch();
          setLocation(`/redacao/${data.id}`);
        },
      }
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Redação</h1>
          <p className="text-muted-foreground mt-1">Escreva e receba correção detalhada das suas redações.</p>
        </div>
        <Button onClick={() => setOpen(true)} data-testid="new-essay">
          <Plus className="w-4 h-4 mr-2" />
          Nova Redação
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[0,1,2].map(i => <Skeleton key={i} className="h-20 rounded-2xl" />)}
        </div>
      ) : !essays || (essays as any[]).length === 0 ? (
        <Card className="border-0 shadow-sm">
          <CardContent className="p-10 text-center">
            <PenTool className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="font-semibold mb-2">Nenhuma redação ainda</p>
            <p className="text-muted-foreground text-sm mb-6">Escreva sua primeira redação e receba uma correção completa.</p>
            <Button onClick={() => setOpen(true)}>Escrever Primeira Redação</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {(essays as any[]).map((essay: any) => <EssayCard key={essay.id} essay={essay} />)}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Nova Redação</DialogTitle>
            <DialogDescription>Escolha um tema e escreva sua redação.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium mb-2">Tema</p>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {(themes as any[] || []).map((t: any) => (
                  <button
                    key={t.id}
                    data-testid={`theme-${t.id}`}
                    onClick={() => setSelectedTheme(t.id)}
                    className={`w-full text-left p-3 rounded-xl border text-sm transition-all ${selectedTheme === t.id ? "border-primary bg-primary/10" : "border-border hover:border-primary/30"}`}
                  >
                    <p className="font-medium">{t.title}</p>
                    <p className="text-muted-foreground text-xs mt-0.5">{t.description}</p>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-medium">Sua Redação</p>
                <span className={`text-xs ${wordCount < 100 ? "text-red-400" : "text-muted-foreground"}`}>
                  {wordCount} palavras {wordCount < 100 && "(mínimo 100)"}
                </span>
              </div>
              <Textarea
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder="Escreva sua redação aqui..."
                rows={12}
                className="resize-none"
                data-testid="essay-textarea"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button
              onClick={handleCreate}
              disabled={mutation.isPending || !selectedTheme || wordCount < 10}
              data-testid="submit-essay"
            >
              {mutation.isPending ? "Enviando..." : "Enviar Redação"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
