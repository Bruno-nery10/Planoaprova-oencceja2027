import { useState, useEffect, useRef, useCallback } from "react";
import { Send, ChevronDown, Loader2, GraduationCap, Volume2, Square, CheckCircle2, XCircle, Flag, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetOrCreateAiConversation, getGetOrCreateAiConversationQueryKey, useGetMe } from "@workspace/api-client-react";
import { emitPaywall } from "@/lib/paywallBus";

// ─── Message types ─────────────────────────────────────────────────────────

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

interface ValidationMessage {
  id: number;
  role: "validation";
  selected: string;
  correct: string;
  isCorrect: boolean;
  questionIndex: number;
  questionTotal: number;
  createdAt: string;
}

interface QuestionMessage {
  id: number;
  role: "question";
  statement: string;
  alternatives: Array<{ key: string; text: string }>;
  questionIndex: number;
  questionTotal: number;
  createdAt: string;
}

type Message = ChatMessage | ValidationMessage | QuestionMessage;

type AudioState = "idle" | "loading" | "playing";

// ─── QuestionCard ──────────────────────────────────────────────────────────

function QuestionCard({ msg }: { msg: QuestionMessage }) {
  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-1">
        <GraduationCap className="w-4 h-4" />
      </div>
      <div className="flex-1 max-w-[92%] bg-white border border-primary/20 rounded-2xl rounded-tl-sm shadow-sm overflow-hidden">
        {/* Header */}
        <div className="px-4 py-2.5 bg-primary/5 border-b border-primary/15 flex items-center gap-2">
          <span className="text-[11px] font-bold text-primary uppercase tracking-wider">
            📝 Questão {msg.questionIndex} de {msg.questionTotal}
          </span>
        </div>

        {/* Statement */}
        <div className="px-4 pt-3.5 pb-3">
          <p className="text-sm text-foreground leading-relaxed">{msg.statement}</p>
        </div>

        {/* Alternatives — displayed as plain text, not clickable */}
        <div className="px-4 pb-4 space-y-2">
          {msg.alternatives.map(alt => (
            <div key={alt.key} className="flex gap-2.5 items-start">
              <span className="font-bold text-primary text-sm w-6 shrink-0 mt-0.5">{alt.key})</span>
              <span className="text-sm text-foreground/90 leading-snug">{alt.text}</span>
            </div>
          ))}
        </div>

        <div className="px-4 pb-3 border-t border-dashed border-border/50 pt-2.5">
          <p className="text-[11px] text-muted-foreground italic">✏️ Digite a letra da sua resposta abaixo</p>
        </div>
      </div>
    </div>
  );
}

// ─── ValidationBubble ──────────────────────────────────────────────────────

function ValidationBubble({ msg }: { msg: ValidationMessage }) {
  const correct = msg.isCorrect;
  return (
    <div className="flex gap-3">
      <div
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-1 ${
          correct ? "bg-emerald-100 text-emerald-600" : "bg-red-100 text-red-600"
        }`}
      >
        {correct ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
      </div>
      <div
        className={`rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed border ${
          correct
            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
            : "bg-red-50 border-red-200 text-red-900"
        }`}
      >
        <p className="font-bold mb-1.5">
          {correct ? "✅ Você acertou!" : "❌ Você errou."}
        </p>
        <div className="flex gap-4 text-xs font-medium">
          <span>
            Sua resposta:{" "}
            <span
              className={`inline-flex items-center justify-center w-5 h-5 rounded-full font-bold text-white text-[11px] ${
                correct ? "bg-emerald-500" : "bg-red-400"
              }`}
            >
              {msg.selected}
            </span>
          </span>
          <span>
            Gabarito oficial:{" "}
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full font-bold text-white text-[11px] bg-emerald-500">
              {msg.correct}
            </span>
          </span>
        </div>
        <p className="text-[10px] opacity-60 mt-1.5">
          Questão {msg.questionIndex} de {msg.questionTotal}
        </p>
      </div>
    </div>
  );
}

// ─── AudioButton ───────────────────────────────────────────────────────────

function AudioButton({
  state,
  locked = false,
  onPlay,
  onStop,
}: {
  state: AudioState;
  locked?: boolean;
  onPlay: () => void;
  onStop: () => void;
}) {
  if (locked) {
    return (
      <button onClick={onPlay} className="mt-2 flex items-center gap-1 text-[10px] font-medium text-amber-700 hover:text-amber-800 transition-colors">
        <Lock className="w-3 h-3" />
        <span>Ouvir (Completo VIP)</span>
      </button>
    );
  }
  if (state === "loading") {
    return (
      <button className="mt-2 flex items-center gap-1 text-[10px] text-muted-foreground opacity-70 cursor-default" disabled>
        <Loader2 className="w-3 h-3 animate-spin" />
        <span>Gerando áudio...</span>
      </button>
    );
  }
  if (state === "playing") {
    return (
      <button onClick={onStop} className="mt-2 flex items-center gap-1 text-[10px] text-primary hover:text-primary/80 transition-colors">
        <Square className="w-3 h-3 fill-current" />
        <span>Parar áudio</span>
      </button>
    );
  }
  return (
    <button onClick={onPlay} className="mt-2 flex items-center gap-1 text-[10px] text-muted-foreground hover:text-primary transition-colors">
      <Volume2 className="w-3 h-3" />
      <span>Ouvir</span>
    </button>
  );
}

// ─── MessageBubble ─────────────────────────────────────────────────────────

function formatContent(text: string) {
  return text.split("\n").map((line, i) => {
    const formatted = line.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
    return (
      <p
        key={i}
        className={`leading-relaxed ${line === "" ? "mt-2" : "mt-0.5"} ${i === 0 ? "mt-0" : ""}`}
        dangerouslySetInnerHTML={{ __html: formatted || "&nbsp;" }}
      />
    );
  });
}

function MessageBubble({
  msg,
  audioState,
  audioLocked = false,
  onPlayAudio,
  onStopAudio,
}: {
  msg: ChatMessage;
  audioState?: AudioState;
  audioLocked?: boolean;
  onPlayAudio?: () => void;
  onStopAudio?: () => void;
}) {
  const isUser = msg.role === "user";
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
          <>
            <div className="space-y-0">{formatContent(msg.content)}</div>
            {onPlayAudio && onStopAudio && (
              <AudioButton state={audioState ?? "idle"} locked={audioLocked} onPlay={onPlayAudio} onStop={onStopAudio} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ─── TypingIndicator / StreamingBubble ─────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
        <GraduationCap className="w-4 h-4" />
      </div>
      <div className="bg-muted rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5">
        {[0, 1, 2].map(i => (
          <div key={i} className="w-2 h-2 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: `${i * 150}ms` }} />
        ))}
      </div>
    </div>
  );
}

function StreamingBubble({ content }: { content: string }) {
  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-1">
        <GraduationCap className="w-4 h-4" />
      </div>
      <div className="max-w-[85%] bg-muted text-foreground rounded-2xl rounded-tl-sm px-4 py-3 text-sm">
        <div className="space-y-0">{formatContent(content)}</div>
        <span className="inline-block w-0.5 h-4 bg-primary animate-pulse ml-0.5 align-text-bottom" />
      </div>
    </div>
  );
}

// ─── Constants ─────────────────────────────────────────────────────────────

const QUICK_PROMPTS = [
  "📚 Iniciar Missão do Dia",
  "❓ Me faça uma questão do ENCCEJA",
  "💡 Explique o próximo tópico",
  "🔁 Revisar o que aprendi",
];

// ─── Main component ────────────────────────────────────────────────────────

interface Props {
  roomId: number;
  roomName: string;
  professorName?: string;
}

export default function ProfessorIA({ roomId, roomName, professorName }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamContent, setStreamContent] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [audioStates, setAudioStates] = useState<Record<number, AudioState>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const currentAudioMsgIdRef = useRef<number | null>(null);
  const audioAbortRef = useRef<AbortController | null>(null);

  const { data: me } = useGetMe();
  const hasAudio = me?.planType === "premium" || me?.planType === "legacy";

  const { data: conv, isLoading } = useGetOrCreateAiConversation(roomId, {
    query: {
      queryKey: getGetOrCreateAiConversationQueryKey(roomId),
      refetchOnMount: "always",
    },
  });

  const resolvedProfName = professorName || conv?.professorName || "Professor IA";

  useEffect(() => {
    if (conv && !streaming) {
      setConversationId(conv.id);
      setMessages((conv.messages as ChatMessage[]) || []);
    }
  }, [conv, streaming]);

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

  const stopAudio = useCallback(() => {
    if (audioAbortRef.current) { audioAbortRef.current.abort(); audioAbortRef.current = null; }
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current.src = "";
      currentAudioRef.current = null;
    }
    if (currentAudioMsgIdRef.current !== null) {
      setAudioStates(prev => ({ ...prev, [currentAudioMsgIdRef.current!]: "idle" }));
      currentAudioMsgIdRef.current = null;
    }
  }, []);

  const playAudio = useCallback(async (msgId: number) => {
    if (!hasAudio) {
      emitPaywall("limit");
      return;
    }
    stopAudio();
    setAudioStates(prev => ({ ...prev, [msgId]: "loading" }));
    currentAudioMsgIdRef.current = msgId;
    const abort = new AbortController();
    audioAbortRef.current = abort;
    try {
      const res = await fetch(`/api/ai/messages/${msgId}/audio`, {
        method: "POST",
        credentials: "include",
        signal: abort.signal,
      });
      if (audioAbortRef.current !== abort) return;
      if (!res.ok) {
        if (res.status === 403) {
          const errBody = await res.json().catch(() => null) as { code?: string } | null;
          if (errBody?.code === "PLAN_LIMIT") emitPaywall("limit");
        }
        throw new Error("Erro ao gerar áudio");
      }
      const blob = await res.blob();
      if (audioAbortRef.current !== abort) return;
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      currentAudioRef.current = audio;
      const cleanup = () => {
        URL.revokeObjectURL(url);
        setAudioStates(prev => ({ ...prev, [msgId]: "idle" }));
        if (currentAudioMsgIdRef.current === msgId) currentAudioMsgIdRef.current = null;
        if (currentAudioRef.current === audio) currentAudioRef.current = null;
      };
      audio.onended = cleanup;
      audio.onerror = cleanup;
      setAudioStates(prev => ({ ...prev, [msgId]: "playing" }));
      await audio.play();
    } catch (err: unknown) {
      const error = err as { name?: string };
      if (error.name === "AbortError") return;
      setAudioStates(prev => ({ ...prev, [msgId]: "idle" }));
      if (currentAudioMsgIdRef.current === msgId) currentAudioMsgIdRef.current = null;
    }
  }, [stopAudio, hasAudio]);

  const sendMessage = useCallback(async (text: string) => {
    if (!conversationId || !text.trim() || streaming) return;

    const userMsg: ChatMessage = {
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
    stopAudio();

    abortRef.current = new AbortController();

    // Declared outside try so finally can read them for the fallback recovery path.
    let fullContent = "";
    let pendingQuestion: QuestionMessage | null = null;
    let doneReceived = false;

    try {
      const res = await fetch(`/api/ai/conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content: text.trim() }),
        signal: abortRef.current.signal,
      });

      if (!res.ok) {
        if (res.status === 403) {
          const errBody = await res.json().catch(() => null) as { code?: string } | null;
          if (errBody?.code === "PLAN_LIMIT") {
            emitPaywall("limit");
            setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
            return;
          }
        }
        throw new Error("Erro na resposta do servidor");
      }
      if (!res.body) throw new Error("Sem stream");

      setIsTyping(false);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let serverMsgId: number | null = null;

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

            // ── Validation event (server-computed, shown BEFORE AI text) ──
            // Single source of truth for correct/incorrect. AI never decides this.
            if (data.validation) {
              const v = data.validation as {
                selected: string; correct: string; isCorrect: boolean;
                questionIndex: number; questionTotal: number;
              };
              const validationMsg: ValidationMessage = {
                id: Date.now() + Math.random(),
                role: "validation",
                selected: v.selected,
                correct: v.correct,
                isCorrect: v.isCorrect,
                questionIndex: v.questionIndex,
                questionTotal: v.questionTotal,
                createdAt: new Date().toISOString(),
              };
              setMessages(prev => [...prev, validationMsg]);
            }

            // ── Question event — buffered, shown AFTER the AI message ──
            // Server emits this BEFORE the AI stream so it is guaranteed to arrive
            // even if the connection drops mid-stream. We buffer it here and
            // schedule display in the `done` handler (2s after AI text ends).
            if (data.question) {
              const q = data.question as {
                id: number; statement: string;
                alternatives: Array<{ key: string; text: string }>;
                questionIndex: number; questionTotal: number;
              };
              pendingQuestion = {
                id: Date.now() + Math.random(),
                role: "question",
                statement: q.statement,
                alternatives: q.alternatives,
                questionIndex: q.questionIndex,
                questionTotal: q.questionTotal,
                createdAt: new Date().toISOString(),
              };
            }

            // ── AI explanation text (streams in character by character) ──
            if (data.content) {
              fullContent += data.content;
              setStreamContent(fullContent);
            }

            if (data.done) {
              doneReceived = true;
              serverMsgId = data.messageId ?? null;
              const finalId = serverMsgId ?? Date.now() + 1;
              const assistantMsg: ChatMessage = {
                id: finalId,
                role: "assistant",
                content: fullContent,
                createdAt: new Date().toISOString(),
              };
              // Capture question NOW before clearing — fixes closure bug where
              // pendingQuestion = null would run before React's updater executes.
              const questionToShow = pendingQuestion;
              pendingQuestion = null;
              setStreamContent("");
              // AI message appears immediately
              setMessages(prev => [...prev, assistantMsg]);
              // Question card appears 2 seconds later — natural pacing, student reads first
              if (questionToShow) {
                setTimeout(() => {
                  setMessages(prev => [...prev, questionToShow]);
                }, 2000);
              }
            }
          } catch {}
        }
      }
    } catch (err: unknown) {
      const error = err as { name?: string };
      if (error.name !== "AbortError") {
        const errMsg: ChatMessage = {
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
      // Fallback: if the stream closed before the `done` event was received but
      // the server already sent the question event (which arrives before the AI stream),
      // still show both the AI message and the question card so nothing is lost.
      if (!doneReceived && fullContent && pendingQuestion) {
        const q = pendingQuestion;
        setMessages(prev => [
          ...prev,
          { id: Date.now(), role: "assistant", content: fullContent, createdAt: new Date().toISOString() } as ChatMessage,
        ]);
        setTimeout(() => {
          setMessages(prev => [...prev, q]);
        }, 2000);
      }
      textareaRef.current?.focus();
    }
  }, [conversationId, streaming, stopAudio]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4 h-[calc(100svh-200px)] min-h-[360px] md:h-[700px] bg-background rounded-2xl border p-4">
        <Skeleton className="h-10 w-48 rounded-xl" />
        <Skeleton className="h-full rounded-xl" />
      </div>
    );
  }

  const isEmpty = messages.length === 0 && !isTyping && !streamContent;

  return (
    <div className="flex flex-col h-[calc(100svh-200px)] min-h-[380px] md:h-[700px] bg-background rounded-2xl border-0 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 md:px-4 py-2.5 md:py-3 bg-gradient-to-r from-primary/10 to-primary/5 border-b shrink-0">
        <div className="flex items-center gap-2 md:gap-3 min-w-0">
          <div className="w-8 h-8 md:w-10 md:h-10 rounded-xl bg-primary/20 text-primary flex items-center justify-center shrink-0">
            <GraduationCap className="w-4 h-4 md:w-5 md:h-5" />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-xs md:text-sm leading-tight">👨‍🏫 {resolvedProfName}</p>
            <p className="text-[10px] md:text-[11px] text-muted-foreground truncate">ENCCEJA 2027 · <span className="hidden sm:inline">{roomName}</span><span className="inline sm:hidden">{roomName.split(" ").slice(0, 2).join(" ")}</span></p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
          <Badge variant="outline" className="text-[10px] px-1.5 md:px-2 py-0.5 text-emerald-600 border-emerald-200 bg-emerald-50 hidden sm:flex">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block mr-1" />
            Online
          </Badge>
          {messages.some(m => m.role === "question") && !streaming && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-[11px] px-2 text-red-500 border-red-200 hover:bg-red-50 hover:border-red-300"
              onClick={() => sendMessage("encerrar missão e ver relatório")}
              title="Encerrar missão e ver relatório"
            >
              <Flag className="w-3 h-3 md:mr-1" />
              <span className="hidden md:inline">Encerrar</span>
            </Button>
          )}
        </div>
      </div>

      {/* Messages area */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-3 md:px-4 py-3 md:py-4 space-y-3 md:space-y-4 relative"
      >
        {isEmpty ? (
          <div className="flex flex-col items-center justify-center h-full text-center gap-4 px-4">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <GraduationCap className="w-8 h-8" />
            </div>
            <div>
              <p className="font-bold text-base">Olá! Eu sou {resolvedProfName}.</p>
              <p className="text-sm text-muted-foreground mt-1 leading-relaxed max-w-xs mx-auto">
                Vou te ajudar a estudar exatamente o que precisa para o ENCCEJA.<br />
                Cada aula é um bate-papo: eu apresento a questão, você responde clicando ou digitando, e avançamos juntos.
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
            {messages.map(msg => {
              if (msg.role === "validation") {
                return <ValidationBubble key={msg.id} msg={msg} />;
              }
              if (msg.role === "question") {
                return <QuestionCard key={msg.id} msg={msg} />;
              }
              return (
                <MessageBubble
                  key={msg.id}
                  msg={msg}
                  audioState={msg.role === "assistant" ? (audioStates[msg.id] ?? "idle") : undefined}
                  audioLocked={!hasAudio}
                  onPlayAudio={msg.role === "assistant" ? () => playAudio(msg.id) : undefined}
                  onStopAudio={msg.role === "assistant" ? stopAudio : undefined}
                />
              );
            })}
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
      <div className="px-3 md:px-4 py-2.5 md:py-3 border-t bg-background shrink-0">
        <div className="flex gap-2 items-end">
          <Textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Digite sua resposta ou dúvida..."
            className="resize-none min-h-[44px] max-h-24 rounded-xl text-sm py-2.5 leading-relaxed border-muted-foreground/20 focus:border-primary/50"
            rows={1}
            disabled={streaming}
          />
          <Button
            size="icon"
            className="h-11 w-11 rounded-xl shrink-0"
            onClick={() => sendMessage(input)}
            disabled={!input.trim() || streaming}
          >
            {streaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground mt-1 text-center hidden sm:block">
          Digite sua resposta · Enter para enviar
        </p>
      </div>
    </div>
  );
}
