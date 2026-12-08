import { Link } from "wouter";
import { ChevronRight, GraduationCap } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useListRooms, useGetMe } from "@workspace/api-client-react";

function RoomCard({ room }: { room: any }) {
  return (
    <Link href={`/rooms/${room.id}`}>
      <Card className="border-0 shadow-sm hover:shadow-md transition-all cursor-pointer group">
        <CardContent className="p-5">
          <div className="flex items-start gap-4">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0"
              style={{ backgroundColor: `${room.color}22` }}
            >
              {room.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-1">
                <p className="font-semibold truncate group-hover:text-primary transition-colors">{room.name}</p>
                <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 ml-2" />
              </div>
              {room.professorName && (
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-primary mb-2">
                  <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{room.professorName}</span>
                </div>
              )}
              <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{room.description}</p>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{room.topicCount} tópicos</span>
                {room.progress !== null ? (
                  <span className="font-medium" style={{ color: room.color }}>{room.progress.toFixed(0)}% acertos</span>
                ) : (
                  <Badge variant="outline" className="text-[10px]">Não iniciado</Badge>
                )}
              </div>
              {room.progress !== null && (
                <Progress value={room.progress} className="h-1.5 mt-2" />
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function Rooms() {
  const { data: me } = useGetMe();
  const defaultLevel = me?.level || "EF";

  const { data: efRooms, isLoading: efLoading } = useListRooms({ level: "EF" });
  const { data: emRooms, isLoading: emLoading } = useListRooms({ level: "EM" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Salas de Estudo</h1>
        <p className="text-muted-foreground mt-1">Escolha a matéria para entrar na sala de aula do seu professor.</p>
      </div>

      <Tabs defaultValue={defaultLevel}>
        <TabsList className="mb-4">
          <TabsTrigger value="EF">Ensino Fundamental</TabsTrigger>
          <TabsTrigger value="EM">Ensino Médio</TabsTrigger>
        </TabsList>

        <TabsContent value="EF">
          {efLoading ? (
            <div className="grid sm:grid-cols-2 gap-4">
              {[0,1,2,3,4,5].map(i => <Skeleton key={i} className="h-28 rounded-2xl" />)}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {(efRooms || []).map((room: any) => <RoomCard key={room.id} room={room} />)}
            </div>
          )}
        </TabsContent>

        <TabsContent value="EM">
          {emLoading ? (
            <div className="grid sm:grid-cols-2 gap-4">
              {[0,1,2,3,4,5].map(i => <Skeleton key={i} className="h-28 rounded-2xl" />)}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {(emRooms || []).map((room: any) => <RoomCard key={room.id} room={room} />)}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
