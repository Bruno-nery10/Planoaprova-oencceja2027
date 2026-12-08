import { useState } from "react";
import {
  Target, TrendingUp, Award, Flame, FileText, Crown, UserMinus,
  RotateCcw, CalendarPlus, Ban, ShieldCheck, Trash2, Eye, Lock,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  useGetAdminUserStats,
  useViewStudentAsAdmin,
  useAdminUserAction,
  getListAdminUsersQueryKey,
  getGetAdminUserStatsQueryKey,
  getViewStudentAsAdminQueryKey,
  type StudentDetailedStats,
  type AdminUserActionAction,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { formatDate, formatDateTime, PlanBadge } from "./shared";

function StatsBody({ stats }: { stats: StudentDetailedStats }) {
  return (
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
  );
}

export function StudentDetailModal({
  studentId,
  planType,
  blocked,
  open,
  onClose,
}: {
  studentId: number;
  planType: string | null | undefined;
  blocked: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const [viewAs, setViewAs] = useState(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const detail = useGetAdminUserStats(studentId, {
    query: { queryKey: getGetAdminUserStatsQueryKey(studentId), enabled: open && !viewAs },
  });
  const viewAsQuery = useViewStudentAsAdmin(studentId, {
    query: { queryKey: getViewStudentAsAdminQueryKey(studentId), enabled: open && viewAs },
  });
  const action = useAdminUserAction();

  const stats = viewAs ? viewAsQuery.data : detail.data;
  const isLoading = viewAs ? viewAsQuery.isLoading : detail.isLoading;

  function handleClose() {
    setViewAs(false);
    onClose();
  }

  function runAction(a: AdminUserActionAction, label: string, days?: number) {
    if (a === "delete" && !window.confirm("Tem certeza que deseja excluir este aluno? Esta ação não pode ser desfeita.")) {
      return;
    }
    action.mutate(
      { id: studentId, data: { action: a, ...(days ? { days } : {}) } },
      {
        onSuccess: () => {
          toast({ title: label });
          queryClient.invalidateQueries({ queryKey: getListAdminUsersQueryKey() });
          if (a === "delete") {
            handleClose();
          } else {
            queryClient.invalidateQueries();
          }
        },
        onError: () => toast({ title: "Não foi possível concluir a ação.", variant: "destructive" }),
      },
    );
  }

  const isPremium = planType === "premium";
  const isEssential = planType === "essential";
  const isPaid = isPremium || isEssential;

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) handleClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 pr-6">
            {isLoading ? <Skeleton className="h-6 w-48" /> : (
              <>
                <span>{stats?.name}</span>
                <Badge variant="outline" className="text-xs">{stats?.level ?? "Sem nível"}</Badge>
                <PlanBadge plan={planType} />
                {blocked && <Badge variant="destructive" className="text-[10px]">Bloqueado</Badge>}
              </>
            )}
          </DialogTitle>
        </DialogHeader>

        {viewAs && (
          <div className="flex items-center gap-2 rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-sm text-blue-800">
            <Lock className="w-4 h-4 shrink-0" />
            <span>Você está visualizando como <strong>{stats?.name}</strong> (somente leitura).</span>
            <Button variant="ghost" size="sm" className="ml-auto h-7 text-blue-800" onClick={() => setViewAs(false)}>
              Sair
            </Button>
          </div>
        )}

        {!viewAs && (
          <div className="flex flex-wrap gap-2 border-b pb-4">
            {!isPremium && (
              <Button size="sm" onClick={() => runAction("grant_premium", "Completo VIP concedido.")} disabled={action.isPending}>
                <Crown className="w-3.5 h-3.5 mr-1.5" /> Conceder Completo VIP
              </Button>
            )}
            {!isEssential && (
              <Button size="sm" variant="outline" onClick={() => runAction("grant_essential", "Essencial concedido.")} disabled={action.isPending}>
                <Crown className="w-3.5 h-3.5 mr-1.5" /> Conceder Essencial
              </Button>
            )}
            {isPaid && (
              <Button size="sm" variant="outline" onClick={() => runAction("remove_premium", "Plano pago removido.")} disabled={action.isPending}>
                <UserMinus className="w-3.5 h-3.5 mr-1.5" /> Remover Plano
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => runAction("reset_trial", "Teste reiniciado (2 dias).")} disabled={action.isPending}>
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Reiniciar Teste
            </Button>
            <Button size="sm" variant="outline" onClick={() => runAction("extend_trial", "Teste estendido (+7 dias).", 7)} disabled={action.isPending}>
              <CalendarPlus className="w-3.5 h-3.5 mr-1.5" /> +7 dias
            </Button>
            {blocked ? (
              <Button size="sm" variant="outline" onClick={() => runAction("unblock", "Aluno desbloqueado.")} disabled={action.isPending}>
                <ShieldCheck className="w-3.5 h-3.5 mr-1.5" /> Desbloquear
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={() => runAction("block", "Aluno bloqueado.")} disabled={action.isPending}>
                <Ban className="w-3.5 h-3.5 mr-1.5" /> Bloquear
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => setViewAs(true)}>
              <Eye className="w-3.5 h-3.5 mr-1.5" /> Entrar como Aluno
            </Button>
            <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => runAction("delete", "Aluno excluído.")} disabled={action.isPending}>
              <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Excluir
            </Button>
          </div>
        )}

        {isLoading ? (
          <div className="space-y-3">
            {[0,1,2,3].map(i => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}
          </div>
        ) : stats ? (
          <StatsBody stats={stats} />
        ) : (
          <p className="text-muted-foreground text-sm py-8 text-center">Não foi possível carregar os dados.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
