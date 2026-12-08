import { Link, useRoute } from "wouter";
import { GraduationCap, Dumbbell, ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetRoom } from "@workspace/api-client-react";

export default function RoomDetail() {
  const [, params] = useRoute("/rooms/:id");
  const id = parseInt(params?.id || "0");

  const { data: room, isLoading } = useGetRoom(id);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48 rounded-xl" />
        <Skeleton className="h-40 rounded-2xl" />
        <div className="grid sm:grid-cols-2 gap-4">
          {[0,1,2].map(i => <Skeleton key={i} className="h-24 rounded-2xl" />)}
        </div>
      </div>
    );
  }

  if (!room) return <p className="text-muted-foreground">Sala não encontrada.</p>;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/rooms"><ChevronLeft className="w-5 h-5" /></Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold">{room.name}</h1>
          {room.professorName && (
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary mt-0.5">
              <GraduationCap className="w-3.5 h-3.5" />
              Sala de aula com {room.professorName}
            </p>
          )}
          <p className="text-muted-foreground text-sm mt-0.5">{room.description}</p>
        </div>
      </div>

      {/* Action cards */}
      <div className="grid sm:grid-cols-2 gap-4">
        <Link href={`/rooms/${id}/study`}>
          <Card className="border-0 shadow-sm cursor-pointer hover:shadow-md transition-all group h-full">
            <CardContent className="p-6 flex flex-col h-full">
              <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
                <GraduationCap className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-lg mb-1 group-hover:text-primary transition-colors">Estudar Agora</h3>
              <p className="text-sm text-muted-foreground flex-1">
                Entre na sala de aula digital e estude no chat com {room.professorName || "seu professor"}.
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link href={`/rooms/${id}/practice`}>
          <Card className="border-0 shadow-sm cursor-pointer hover:shadow-md transition-all group h-full">
            <CardContent className="p-6 flex flex-col h-full">
              <div className="w-12 h-12 rounded-xl bg-green-100 text-green-600 flex items-center justify-center mb-4">
                <Dumbbell className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-lg mb-1 group-hover:text-primary transition-colors">Praticar Questões</h3>
              <p className="text-sm text-muted-foreground flex-1">Responda questões com feedback imediato e explicação.</p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Topics */}
      {room.topics && room.topics.length > 0 && (
        <div>
          <h2 className="text-lg font-bold mb-3">Tópicos da Sala</h2>
          <div className="flex flex-wrap gap-2">
            {room.topics.map((topic: string) => (
              <Badge key={topic} variant="secondary" className="text-sm px-3 py-1 rounded-xl">{topic}</Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
