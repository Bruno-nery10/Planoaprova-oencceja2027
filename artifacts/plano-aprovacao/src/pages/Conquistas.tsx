import { Award, Lock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useListAchievements } from "@workspace/api-client-react";

function AchievementCard({ ach }: { ach: any }) {
  return (
    <Card className={`border-0 shadow-sm transition-all ${ach.unlocked ? "bg-card" : "bg-muted/40 opacity-70"}`}>
      <CardContent className="p-5 text-center space-y-2">
        <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto text-3xl ${ach.unlocked ? "bg-primary/10" : "bg-muted"}`}>
          {ach.unlocked ? ach.icon : <Lock className="w-7 h-7 text-muted-foreground" />}
        </div>
        <p className={`font-bold text-sm ${ach.unlocked ? "text-foreground" : "text-muted-foreground"}`}>{ach.title}</p>
        <p className="text-xs text-muted-foreground">{ach.description}</p>
        {ach.unlocked && ach.unlockedAt && (
          <Badge variant="secondary" className="text-[10px]">
            Conquistado em {new Date(ach.unlockedAt).toLocaleDateString("pt-BR")}
          </Badge>
        )}
        {!ach.unlocked && (
          <Badge variant="outline" className="text-[10px]">Bloqueado</Badge>
        )}
      </CardContent>
    </Card>
  );
}

export default function Conquistas() {
  const { data: achievements, isLoading } = useListAchievements();

  const unlocked = (achievements as any[] || []).filter(a => a.unlocked);
  const locked = (achievements as any[] || []).filter(a => !a.unlocked);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Conquistas</h1>
        <p className="text-muted-foreground mt-1">
          {unlocked.length > 0
            ? `Você conquistou ${unlocked.length} de ${(achievements as any[] || []).length} conquistas!`
            : "Complete desafios para desbloquear conquistas!"}
        </p>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[0,1,2,3,4,5,6,7].map(i => <Skeleton key={i} className="h-40 rounded-2xl" />)}
        </div>
      ) : !achievements || (achievements as any[]).length === 0 ? (
        <Card className="border-0 shadow-sm">
          <CardContent className="p-10 text-center">
            <Award className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="font-semibold mb-2">Nenhuma conquista configurada</p>
            <p className="text-muted-foreground text-sm">As conquistas serão adicionadas em breve.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-8">
          {unlocked.length > 0 && (
            <div>
              <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
                <Award className="w-5 h-5 text-primary" /> Desbloqueadas ({unlocked.length})
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {unlocked.map((ach: any) => <AchievementCard key={ach.id} ach={ach} />)}
              </div>
            </div>
          )}

          {locked.length > 0 && (
            <div>
              <h2 className="text-lg font-bold mb-4 text-muted-foreground flex items-center gap-2">
                <Lock className="w-5 h-5" /> Bloqueadas ({locked.length})
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {locked.map((ach: any) => <AchievementCard key={ach.id} ach={ach} />)}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
