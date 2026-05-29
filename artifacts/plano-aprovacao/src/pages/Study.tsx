import { useState } from "react";
import { Link, useRoute } from "wouter";
import { ChevronLeft, ChevronRight, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetRoom, useGetRoomContent } from "@workspace/api-client-react";

export default function Study() {
  const [, params] = useRoute("/rooms/:id/study");
  const id = parseInt(params?.id || "0");
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);

  const { data: room } = useGetRoom(id);
  const { data: content, isLoading } = useGetRoomContent(id);

  const topics = Array.from(new Set((content || []).map((c: any) => c.topic)));
  const activeTopic = selectedTopic || topics[0] || null;
  const filtered = (content || []).filter((c: any) => c.topic === activeTopic);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link href={`/rooms/${params?.id}`}><ChevronLeft className="w-5 h-5" /></Link>
        </Button>
        <div>
          <h1 className="text-xl font-bold">{room?.name || "Sala de Estudo"}</h1>
          <p className="text-sm text-muted-foreground">Conteúdo de Estudo</p>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      ) : content && content.length === 0 ? (
        <Card className="border-0 shadow-sm">
          <CardContent className="p-10 text-center">
            <BookOpen className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="font-semibold mb-2">Conteúdo em preparação</p>
            <p className="text-muted-foreground text-sm">O material de estudo desta sala ainda está sendo elaborado. Volte em breve!</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-4 gap-6">
          {/* Topic sidebar */}
          <div className="md:col-span-1 flex flex-row md:flex-col gap-2 overflow-x-auto pb-2">
            {topics.map((topic: any) => (
              <button
                key={topic}
                onClick={() => setSelectedTopic(topic)}
                className={`text-left text-sm px-3 py-2 rounded-xl font-medium whitespace-nowrap transition-all shrink-0 ${activeTopic === topic ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:bg-secondary/80"}`}
              >
                {topic}
              </button>
            ))}
          </div>

          {/* Content */}
          <div className="md:col-span-3 space-y-4">
            {filtered.map((item: any) => (
              <Card key={item.id} className="border-0 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base">{item.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="prose prose-sm max-w-none text-foreground">
                    {item.body.split("\n\n").map((para: string, i: number) => (
                      <p key={i} className="mb-3 text-sm leading-relaxed">{para}</p>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
