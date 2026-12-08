import { useState } from "react";
import { Link, useRoute } from "wouter";
import { ChevronLeft, BookOpen, Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useGetRoom, useGetRoomContent } from "@workspace/api-client-react";
import ProfessorIA from "@/components/ProfessorIA";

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
          <p className="text-sm text-muted-foreground">
            {room?.professorName ? `Sala de Aula · ${room.professorName}` : "Sala de Aula Digital"}
          </p>
        </div>
      </div>

      <Tabs defaultValue="professor" className="w-full">
        <TabsList className="w-full grid grid-cols-2 mb-3 h-11 rounded-xl">
          <TabsTrigger value="professor" className="rounded-lg flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
            <Bot className="w-4 h-4 shrink-0" />
            <span>Professor IA</span>
          </TabsTrigger>
          <TabsTrigger value="conteudo" className="rounded-lg flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Material de Estudo</span>
          </TabsTrigger>
        </TabsList>

        {/* Professor IA Tab */}
        <TabsContent value="professor" className="mt-0">
          <ProfessorIA
            roomId={id}
            roomName={room?.name || "Sala de Estudo"}
            professorName={room?.professorName ?? undefined}
          />
        </TabsContent>

        {/* Material de Estudo Tab */}
        <TabsContent value="conteudo" className="mt-0">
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
                <p className="text-muted-foreground text-sm">
                  O material escrito desta sala ainda está sendo elaborado.<br/>
                  Use o <strong>Professor IA</strong> para estudar agora mesmo! 👨‍🏫
                </p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => {
                    const tabs = document.querySelector('[data-value="professor"]') as HTMLButtonElement;
                    tabs?.click();
                  }}
                >
                  Abrir Professor IA
                </Button>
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
        </TabsContent>
      </Tabs>
    </div>
  );
}
