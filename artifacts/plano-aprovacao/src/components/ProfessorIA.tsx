import { useState, useEffect, useRef, useCallback } from "react";
import { Bot, Send, RotateCcw, ChevronDown, Loader2, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetOrCreateAiConversation } from "@workspace/api-client-react";

interface Message {
  id: number;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

function MessageBubble({ msg }: { msg: Message }) {
  const isUser = msg.role === "user";

  // Format assistant messages with simple markdown-like rendering
  const formatContent = (text: string) => {
    return text.split("\n").map((line, i) => {
      // Bold **text**
      const formatted = line.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
      return (
        <p
          key={i}
          className={`leading-relaxed ${line === "" ? "mt-2" : "mt-0.5"} ${i === 0 ? "mt-0" : ""}`}
          dangerouslySetInnerHTML={{ __html: formatted || "&nbsp;" }}
        />
      );
    });
  };

  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}>
      {!isUser && (
        <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-1">
          <GraduationCap className="w-4 h-4" />
        </div>
      )}
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
          isUser
            ? "bg-primary text-primary-foreground rounded-tr-sm ml-auto"
            : "bg-muted text-foreground rounded-tl-sm"
        }`}
      >
        {isUser ? (
          <p>{msg.content}</p>
        ) : (
          <div className="space-y-0">{formatContent(msg.content)}</div>
        )}
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
        <GraduationCap className="w-4 h-4" />
      </div>
      <div className="bg-muted rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5">
        {[0, 1, 2].map(i => (
          <div
            key={i}
            className="w-2 h-2 rounded-full bg-primary/40 animate-bounce"
            style={{ animationDelay: `${i * 150}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

function StreamingBubble({ content }: { content: string }) {
  const formatted = content.split("\n").map((line, i) => {
    const html = line.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
    return (
      <p
        key={i}
        className={`leading-relaxed ${line === "" ? "mt-2" : "mt-0.5"} ${i === 0 ? "mt-0" : ""}`}
        dangerouslySetInnerHTML={{ __html: html || "&nbsp;" }}
      />
    );
  });

  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-1">
        <GraduationCap className="w-4 h-4" />
      </div>
      <div className="max-w-[85%] bg-muted text-foreground rounded-2xl rounded-tl-sm px-4 py-3 text-sm">
        <div className="space-y-0">{formatted}</div>
        <span className="inline-block w-0.5 h-4 bg-primary animate-pulse ml-0.5 align-text-bottom" />
      </div>
    </div>
  );
}

const QUICK_PROMPTS = [
  "📚 Iniciar Missão do Dia",
  "❓ Me faça uma questão do ENCCEJA",
  "💡 Explique o próximo tópico",
  "🔁 Revisar o que aprendi",
];

interface Props {
  roomId: number;
  roomName: string;
}

export default function ProfessorIA({ roomId, roomName }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamContent, setStreamContent] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const { data: conv, isLoading } = useGetOrCreateAiConversation(roomId);

  useEffect(() => {
    if (conv) {
      setConversationId(conv.id);
      setMessages((conv.messages as Message[]) || []);
    }
  }, [conv]);

  const scrollToBottom = useCallback((smooth = true) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "instant" });
  }, []);

  useEffect(() => {
    scrollToBottom(false);
  }, [messages, streamContent]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setShowScrollBtn(el.scrollHeight - el.scrollTop - el.clientHeight > 100);
  };

  const sendMessage = useCallback(async (text: string) => {
    if (!conversationId || !text.trim() || streaming) return;

    const userMsg: Message = {
      id: Date.now(),
      role: "user",
      content: text.trim(),
      createdAt: new Date().toISOString(),
    };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsTyping(true);
    setStreaming(true);
    setStreamContent("");

    abortRef.current = new AbortController();

    try {
      const res = await fetch(`/api/ai/conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content: text.trim() }),
        signal: abortRef.current.signal,
      });

      if (!res.ok) throw new Error("Erro na resposta do servidor");
      if (!res.body) throw new Error("Sem stream");

      setIsTyping(false);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let fullContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const data = JSON.parse(line.slice(6));
            if (data.content) {
              fullContent += data.content;
              setStreamContent(fullContent);
            }
            if (data.done) {
              const assistantMsg: Message = {
                id: Date.now() + 1,
                role: "assistant",
                content: fullContent,
                createdAt: new Date().toISOString(),
              };
              setMessages(prev => [...prev, assistantMsg]);
              setStreamContent("");
            }
          } catch {}
        }
      }
    } catch (err: any) {
      if (err.name !== "AbortError") {
        const errMsg: Message = {
          id: Date.now() + 1,
          role: "assistant",
          content: "Desculpe, ocorreu um erro ao processar sua mensagem. Tente novamente.",
          createdAt: new Date().toISOString(),
        };
        setMessages(prev => [...prev, errMsg]);
      }
    } finally {
      setIsTyping(false);
      setStreaming(false);
      setStreamContent("");
      textareaRef.current?.focus();
    }
  }, [conversationId, streaming]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const handleReset = async () => {
    if (!conversationId || streaming) return;
    // Clear messages client-side for now (conversation persists on server)
    setMessages([]);
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4 h-[600px] bg-background rounded-2xl border p-4">
        <Skeleton className="h-10 w-48 rounded-xl" />
        <Skeleton className="h-full rounded-xl" />
      </div>
    );
  }

  const isEmpty = messages.length === 0 && !isTyping && !streamContent;

  return (
    <div className="flex flex-col h-[680px] md:h-[700px] bg-background rounded-2xl border-0 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-primary/10 to-primary/5 border-b shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/20 text-primary flex items-center justify-center">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <p className="font-bold text-sm leading-tight">👨‍🏫 Professor IA</p>
            <p className="text-[11px] text-muted-foreground">Especialista ENCCEJA · {roomName}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-[10px] px-2 py-0.5 text-emerald-600 border-emerald-200 bg-emerald-50">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block mr-1" />
            Online
          </Badge>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            onClick={handleReset}
            title="Reiniciar conversa"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Messages area */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-4 relative"
      >
        {isEmpty ? (
          <div className="flex flex-col items-center justify-center h-full text-center gap-4 px-4">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <GraduationCap className="w-8 h-8" />
            </div>
            <div>
              <p className="font-bold text-base">Olá! Sou o Professor IA.</p>
              <p className="text-sm text-muted-foreground mt-1 leading-relaxed max-w-xs mx-auto">
                Vou te ajudar a estudar exatamente o que precisa para o ENCCEJA.<br/>
                Escolha como quer começar:
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 w-full max-w-sm">
              {QUICK_PROMPTS.map(p => (
                <Button
                  key={p}
                  variant="outline"
                  className="text-xs h-9 justify-start px-4 rounded-xl hover:border-primary/50 hover:bg-primary/5"
                  onClick={() => sendMessage(p)}
                >
                  {p}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map(msg => <MessageBubble key={msg.id} msg={msg} />)}
            {isTyping && !streamContent && <TypingIndicator />}
            {streamContent && <StreamingBubble content={streamContent} />}
          </>
        )}

        {showScrollBtn && (
          <button
            onClick={() => scrollToBottom()}
            className="absolute bottom-4 right-4 w-8 h-8 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center hover:opacity-90 transition-opacity"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Quick prompts (when conversation started) */}
      {!isEmpty && (
        <div className="px-4 py-2 border-t bg-muted/30 flex gap-2 overflow-x-auto shrink-0">
          {QUICK_PROMPTS.map(p => (
            <button
              key={p}
              onClick={() => sendMessage(p)}
              disabled={streaming}
              className="text-[11px] whitespace-nowrap px-3 py-1.5 rounded-full border bg-background hover:border-primary/50 hover:bg-primary/5 transition-all disabled:opacity-40 shrink-0"
            >
              {p}
            </button>
          ))}
        </div>
      )}

      {/* Input area */}
      <div className="px-4 py-3 border-t bg-background shrink-0">
        <div className="flex gap-2 items-end">
          <Textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Digite sua dúvida ou pressione Enter para enviar..."
            className="resize-none min-h-[44px] max-h-28 rounded-xl text-sm py-2.5 leading-relaxed border-muted-foreground/20 focus:border-primary/50"
            rows={1}
            disabled={streaming}
          />
          <Button
            size="icon"
            className="h-11 w-11 rounded-xl shrink-0"
            onClick={() => sendMessage(input)}
            disabled={!input.trim() || streaming}
          >
            {streaming ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground mt-1.5 text-center">
          Enter para enviar · Shift+Enter para nova linha
        </p>
      </div>
    </div>
  );
}
