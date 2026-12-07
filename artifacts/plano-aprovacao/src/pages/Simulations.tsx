import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Target, Plus, CheckCircle2, Clock, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useListSimulations, useCreateSimulation, useGetMe, useListRooms } from "@workspace/api-client-react";

function SimCard({ sim }: { sim: any }) {
  return (
    <Link href={`/simulation/${sim.id}`}>
      <Card className="border-0 shadow-sm hover:shadow-md transition-all cursor-pointer group">
        <CardContent className="p-5 flex items-center gap-4">
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${sim.status === "completed" ? "bg-green-100 text-green-600" : "bg-primary/10 text-primary"}`}>
            {sim.status === "completed" ? <CheckCircle2 className="w-6 h-6" /> : <Clock className="w-6 h-6" />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-1">
              <p className="font-semibold text-sm group-hover:text-primary transition-colors">
                Simulado {sim.id} — {sim.level === "EF" ? "Ensino Fundamental" : "Ensino Médio"}
              </p>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span>{sim.totalQuestions} questões</span>
              {sim.status === "completed" && sim.score !== null && (
                <Badge variant={sim.score >= 60 ? "default" : "secondary"} className="text-[10px]">
                  {sim.score.toFixed(0)}% de acerto
                </Badge>
              )}
              <Badge variant="outline" className="text-[10px]">
                {sim.status === "completed" ? "Concluído" : "Pendente"}
              </Badge>
              {sim.subject && (
                <Badge variant="secondary" className="text-[10px]" data-testid={`sim-subject-${sim.id}`}>
                  {sim.subject}
                </Badge>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function Simulations() {
  const { data: me } = useGetMe();
  const { data: sims, isLoading, refetch } = useListSimulations();
  const mutation = useCreateSimulation();
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<"EF" | "EM">(me?.level as "EF" | "EM" || "EF");
  const [count, setCount] = useState(20);
  const [roomId, setRoomId] = useState<number | null>(null);
  const { data: rooms } = useListRooms({ level });

  function handleCreate() {
    const data: any = { level, questionCount: count };
    if (roomId !== null) data.roomIds = [roomId];
    mutation.mutate(
      { data },
      {
        onSuccess: (data: any) => {
          setOpen(false);
          refetch();
          setLocation(`/simulation/${data.id}`);
        },
      }
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Simulados</h1>
          <p className="text-muted-foreground mt-1">Pratique como na prova real do ENCCEJA 2027.</p>
        </div>
        <Button onClick={() => setOpen(true)} data-testid="new-simulation">
          <Plus className="w-4 h-4 mr-2" />
          Novo Simulado
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[0,1,2].map(i => <Skeleton key={i} className="h-20 rounded-2xl" />)}
        </div>
      ) : !sims || sims.length === 0 ? (
        <Card className="border-0 shadow-sm">
          <CardContent className="p-10 text-center">
            <Target className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="font-semibold mb-2">Nenhum simulado ainda</p>
            <p className="text-muted-foreground text-sm mb-6">Crie seu primeiro simulado e veja como está seu desempenho.</p>
            <Button onClick={() => setOpen(true)}>Criar Primeiro Simulado</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {(sims as any[]).map((sim: any) => <SimCard key={sim.id} sim={sim} />)}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo Simulado</DialogTitle>
            <DialogDescription>Escolha o nível, a matéria e a quantidade de questões.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label className="mb-2 block">Nível</Label>
              <div className="flex gap-3">
                {["EF", "EM"].map(l => (
                  <button
                    key={l}
                    data-testid={`level-${l}`}
                    onClick={() => { setLevel(l as "EF" | "EM"); setRoomId(null); }}
                    className={`flex-1 py-3 rounded-xl border text-sm font-medium transition-all ${level === l ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}
                  >
                    {l === "EF" ? "Ensino Fundamental" : "Ensino Médio"}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label className="mb-2 block">Matéria</Label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="subject-all"
                  onClick={() => setRoomId(null)}
                  className={`px-3 py-2 rounded-xl border text-sm font-medium transition-all ${roomId === null ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}
                >
                  Todas as matérias
                </button>
                {(rooms as any[] | undefined)?.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    data-testid={`subject-${r.id}`}
                    onClick={() => setRoomId(r.id)}
                    className={`px-3 py-2 rounded-xl border text-sm font-medium transition-all ${roomId === r.id ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}
                  >
                    {r.name}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                {roomId === null ? "Simulado misto, como na prova real." : "Simulado focado em uma matéria."}
              </p>
            </div>
            <div>
              <Label className="mb-2 block">Questões: {count}</Label>
              <div className="flex gap-2">
                {[10, 20, 30].map(n => (
                  <button
                    key={n}
                    onClick={() => setCount(n)}
                    className={`flex-1 py-2 rounded-xl border text-sm font-medium transition-all ${count === n ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreate} disabled={mutation.isPending} data-testid="create-simulation">
              {mutation.isPending ? "Criando..." : "Criar Simulado"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
