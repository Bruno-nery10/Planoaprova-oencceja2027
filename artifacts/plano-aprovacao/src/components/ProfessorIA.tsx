import { useState, useEffect, useRef, useCallback } from "react";
import {
  Send,
  ChevronDown,
  Loader2,
  GraduationCap,
  Volume2,
  Square,
  CheckCircle2,
  XCircle,
  Flag,
  Lock,
  ArrowRight,
  Sparkles,
  HelpCircle,
} from "lucide-react";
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
  questionId?: number;
  topic?: string;
  role: "question";
  statement: string;
  alternatives: Array<{ key: string; text: string }>;
  questionIndex: number;
  questionTotal: number;
  selectedKey?: string;
  correctKey?: string;
  isCorrect?: boolean;
  createdAt: string;
}

type Message = ChatMessage | ValidationMessage | QuestionMessage;

type AudioState = "idle" | "loading" | "playing";

interface RawApiMessage {
  id: number;
  role: string;
  content: string;
  createdAt: string;
  metadata?: {
    type?: string;
    questionId?: number;
    topic?: string;
    statement?: string;
    alternatives?: Array<{ key: string; text: string }>;
    questionIndex?: number;
    questionTotal?: number;
    selectedKey?: string;
    correctKey?: string;
    isCorrect?: boolean;
  } | null;
}

function mapApiMessages(rawList: RawApiMessage[] | undefined): Message[] {
  if (!rawList) return [];
  return rawList.map((m) => {
    if (m.role === "question" && m.metadata?.alternatives) {
      return {
        id: m.id,
        questionId: m.metadata.questionId,
        topic: m.metadata.topic,
        role: "question",
        statement: m.metadata.statement || m.content,
        alternatives: m.metadata.alternatives,
        questionIndex: m.metadata.questionIndex ?? 1,
        questionTotal: m.metadata.questionTotal ?? 1,
        selectedKey: m.metadata.selectedKey,
        correctKey: m.metadata.correctKey,
        isCorrect: m.metadata.isCorrect,
        createdAt: m.createdAt,
      };
    }
    return {
      id: m.id,
      role: m.role === "user" ? "user" : "assistant",
      content: m.content,
      createdAt: m.createdAt,
    };
  });
}

// ─── QuestionCard (interactive clickable alternatives) ───────────────────────

function QuestionCard({
  msg,
  isInteractive,
  pendingKey,
  onSelectAlternative,
}: {
  msg: QuestionMessage;
  isInteractive: boolean;
  pendingKey?: string | null;
  onSelectAlternative: (msg: QuestionMessage, key: string) => void;
}) {
  const hasAnswered = Boolean(msg.selectedKey);

  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-1">
        <GraduationCap className="w-4 h-4" />
      </div>
      <div className="flex-1 max-w-[94%] sm:max-w-[88%] bg-white border border-primary/20 rounded-2xl rounded-tl-sm shadow-sm overflow-hidden">
        {/* Header */}
        <div className="px-4 py-2.5 bg-gradient-to-r from-primary/10 to-primary/5 border-b border-primary/15 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-primary uppercase tracking-wider">
            📝 Questão {msg.questionIndex} de {msg.questionTotal}
          </span>
          <div className="flex items-center gap-1.5">
            {msg.topic && (
              <Badge variant="secondary" className="text-[10px] px-2 py-0 h-5 font-medium bg-white/80 text-foreground/80 border border-primary/15">
                {msg.topic}
              </Badge>
            )}
            {hasAnswered && (
              <Badge
                className={`text-[10px] px-2 py-0 h-5 font-semibold border-0 ${
                  msg.isCorrect
                    ? "bg-emerald-500 text-white"
                    : "bg-red-500 text-white"
                }`}
              >
                {msg.isCorrect ? "✓ Acertou (+10 pts)" : `✕ Gabarito: ${msg.correctKey}`}
              </Badge>
            )}
          </div>
        </div>

        {/* Statement */}
        <div className="px-4 pt-3.5 pb-3">
          <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">{msg.statement}</p>
        </div>

        {/* Interactive Alternatives */}
        <div className="px-4 pb-3.5 space-y-2">
          {msg.alternatives.map((alt) => {
            const isSelected = msg.selectedKey === alt.key;
            const isCorrectAlt = msg.correctKey === alt.key;
            const isPending = pendingKey === alt.key;

            let cardClasses =
              "border-border/70 bg-background text-foreground/90";
            let badgeClasses =
              "bg-primary/10 text-primary border-primary/20";
            let statusTag: string | null = null;

            if (hasAnswered) {
              if (isCorrectAlt) {
                cardClasses =
                  "border-emerald-500 bg-emerald-50/90 text-emerald-950 shadow-xs";
                badgeClasses = "bg-emerald-500 text-white border-emerald-500";
                statusTag = isSelected ? "Sua escolha · Correta" : "Resposta correta";
              } else if (isSelected) {
                cardClasses =
                  "border-red-400 bg-red-50/90 text-red-950";
                badgeClasses = "bg-red-500 text-white border-red-500";
                statusTag = "Sua escolha";
              } else {
                cardClasses =
                  "border-border/50 bg-muted/30 text-muted-foreground opacity-65";
                badgeClasses = "bg-muted text-muted-foreground border-border/60";
              }
            } else if (isPending) {
              cardClasses =
                "border-primary bg-primary/10 text-foreground ring-2 ring-primary/25";
              badgeClasses = "bg-primary text-primary-foreground border-primary";
              statusTag = "Enviando...";
            } else if (isInteractive) {
              cardClasses =
                "border-border/80 bg-background hover:border-primary hover:bg-primary/5 hover:shadow-xs active:scale-[0.995] cursor-pointer";
              badgeClasses =
                "bg-primary/10 text-primary border-primary/25 group-hover:bg-primary group-hover:text-primary-foreground";
            } else {
              cardClasses =
                "border-border/50 bg-muted/20 text-muted-foreground opacity-70 cursor-default";
              badgeClasses = "bg-muted text-muted-foreground border-border/50";
            }

            return (
              <button
                key={alt.key}
                type="button"
                disabled={!isInteractive || Boolean(pendingKey) || hasAnswered}
                onClick={() => onSelectAlternative(msg, alt.key)}
                className={`group w-full text-left flex items-start gap-3 px-3.5 py-2.5 rounded-xl border transition-all duration-150 ${cardClasses}`}
              >
                <span
                  className={`w-6 h-6 rounded-full border text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${badgeClasses}`}
                >
                  {isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : hasAnswered && isCorrectAlt ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : hasAnswered && isSelected && !isCorrectAlt ? (
                    <XCircle className="w-3.5 h-3.5" />
                  ) : (
                    alt.key
                  )}
                </span>
                <div className="flex-1 min-w-0">
                  <span className="text-sm leading-snug block">{alt.text}</span>
                  {statusTag && (
                    <span
                      className={`inline-block mt-1 text-[10px] font-semibold uppercase tracking-wide ${
                        isCorrectAlt
                          ? "text-emerald-700"
                          : isSelected
                          ? "text-red-600"
                          : "text-primary"
                      }`}
                    >
                      {statusTag}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer status */}
        <div
          className={`px-4 py-2.5 border-t text-[11px] flex items-center gap-1.5 ${
            hasAnswered
              ? msg.isCorrect
                ? "bg-emerald-50/70 border-emerald-200/80 text-emerald-800 font-medium"
                : "bg-amber-50/80 border-amber-200/80 text-amber-900 font-medium"
              : pendingKey
              ? "bg-primary/5 border-primary/15 text-primary font-medium"
              : "bg-muted/20 border-dashed border-border/50 text-muted-foreground"
          }`}
        >
          {hasAnswered ? (
            msg.isCorrect ? (
              <span>✅ Excelente! Veja a explicação do professor logo abaixo.</span>
            ) : (
              <span>💡 Você marcou {msg.selectedKey} e o gabarito é {msg.correctKey}. Veja a explicação logo abaixo.</span>
            )
          ) : pendingKey ? (
            <span>⏳ Conferindo sua resposta ({pendingKey}) com o professor...</span>
          ) : isInteractive ? (
            <span>👆 Toque na alternativa que você acha correta (ou digite a letra abaixo)</span>
          ) : (
            <span>Questão do histórico</span>
          )}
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

const DEFAULT_PROMPTS = [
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
  const [waitingFirstQuestionConfirm, setWaitingFirstQuestionConfirm] = useState(false);
  const [waitingNextConfirm, setWaitingNextConfirm] = useState(false);
  const [missionStageLabel, setMissionStageLabel] = useState<string | null>(null);
  const [pendingAnswer, setPendingAnswer] = useState<{ messageId: number; key: string } | null>(null);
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
  const hydratedKeyRef = useRef<string | null>(null);

  const { data: me } = useGetMe();
  const hasAudio = me?.planType === "premium" || me?.planType === "legacy";

  const { data: conv, isLoading } = useGetOrCreateAiConversation(roomId, {
    query: {
      queryKey: getGetOrCreateAiConversationQueryKey(roomId),
      refetchOnMount: "always",
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  });

  const resolvedProfName = professorName || conv?.professorName || "Professor IA";

  useEffect(() => {
    hydratedKeyRef.current = null;
    setMessages([]);
    setConversationId(null);
    setWaitingFirstQuestionConfirm(false);
    setWaitingNextConfirm(false);
    setMissionStageLabel(null);
    setPendingAnswer(null);
  }, [roomId]);

  useEffect(() => {
    if (!conv || streaming) return;
    const key = `${roomId}:${conv.id}`;
    if (hydratedKeyRef.current === key) return;
    hydratedKeyRef.current = key;
    setConversationId(conv.id);
    setMessages(mapApiMessages(conv.messages as RawApiMessage[]));
    const convFlags = conv as {
      waitingFirstQuestionConfirm?: boolean;
      waitingNextConfirm?: boolean;
      missionStageLabel?: string | null;
    };
    setWaitingFirstQuestionConfirm(Boolean(convFlags.waitingFirstQuestionConfirm));
    setWaitingNextConfirm(Boolean(convFlags.waitingNextConfirm));
    setMissionStageLabel(convFlags.missionStageLabel ?? null);
  }, [conv, roomId, streaming]);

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

  const sendMessage = useCallback(async (
    text: string,
    options?: { targetQuestionMsgId?: number }
  ) => {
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
    let validationMatchedQuestion = false;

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
            setPendingAnswer(null);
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

            // ── Validation event (server-computed, updates QuestionCard in-place) ──
            if (data.validation) {
              const v = data.validation as {
                questionId?: number;
                selected: string;
                correct: string;
                isCorrect: boolean;
                questionIndex: number;
                questionTotal: number;
              };
              setPendingAnswer(null);
              setMessages((prev) => {
                let targetIdx = -1;
                if (options?.targetQuestionMsgId) {
                  targetIdx = prev.findIndex((m) => m.id === options.targetQuestionMsgId);
                }
                if (targetIdx < 0 && v.questionId) {
                  for (let i = prev.length - 1; i >= 0; i--) {
                    const m = prev[i];
                    if (m.role === "question" && m.questionId === v.questionId && !m.selectedKey) {
                      targetIdx = i;
                      break;
                    }
                  }
                }
                if (targetIdx < 0) {
                  for (let i = prev.length - 1; i >= 0; i--) {
                    const m = prev[i];
                    if (m.role === "question" && !m.selectedKey) {
                      targetIdx = i;
                      break;
                    }
                  }
                }
                if (targetIdx >= 0) {
                  validationMatchedQuestion = true;
                  const next = [...prev];
                  const q = next[targetIdx] as QuestionMessage;
                  next[targetIdx] = {
                    ...q,
                    selectedKey: v.selected,
                    correctKey: v.correct,
                    isCorrect: v.isCorrect,
                  };
                  return next;
                }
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
                return [...prev, validationMsg];
              });
              void validationMatchedQuestion;
            }

            // ── Question event — buffered, shown right after the AI message ──
            if (data.question) {
              const q = data.question as {
                id: number;
                topic?: string;
                statement: string;
                alternatives: Array<{ key: string; text: string }>;
                questionIndex: number;
                questionTotal: number;
              };
              pendingQuestion = {
                id: Date.now() + Math.random(),
                questionId: q.id,
                topic: q.topic,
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
              const questionToShow = pendingQuestion
                ? { ...pendingQuestion, id: data.questionMessageId ?? pendingQuestion.id }
                : null;
              pendingQuestion = null;
              setStreamContent("");
              setWaitingFirstQuestionConfirm(Boolean(data.waitingFirstQuestionConfirm));
              setWaitingNextConfirm(Boolean(data.waitingNextConfirm));
              if (data.missionEnded) {
                setMissionStageLabel(null);
              } else if (data.missionStageLabel !== undefined) {
                setMissionStageLabel(data.missionStageLabel ?? null);
              }
              setMessages(prev => [...prev, assistantMsg]);
              if (questionToShow) {
                setTimeout(() => {
                  setMessages(prev => [...prev, questionToShow]);
                }, 350);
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
      setPendingAnswer(null);
      if (!doneReceived && fullContent && pendingQuestion) {
        const q = pendingQuestion;
        setMessages(prev => [
          ...prev,
          { id: Date.now(), role: "assistant", content: fullContent, createdAt: new Date().toISOString() } as ChatMessage,
        ]);
        setTimeout(() => {
          setMessages(prev => [...prev, q]);
        }, 350);
      }
      textareaRef.current?.focus();
    }
  }, [conversationId, streaming, stopAudio]);

  const handleSelectAlternative = useCallback(
    (msg: QuestionMessage, key: string) => {
      if (streaming || msg.selectedKey || pendingAnswer) return;
      setPendingAnswer({ messageId: msg.id, key });
      void sendMessage(`Alternativa ${key}`, { targetQuestionMsgId: msg.id });
    },
    [streaming, pendingAnswer, sendMessage]
  );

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

  let activeQuestionMsgId: number | null = null;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role === "question") {
      if (!m.selectedKey) activeQuestionMsgId = m.id;
      break;
    }
  }

  const quickPrompts = activeQuestionMsgId
    ? [
        "💡 Me dê uma dica",
        "❓ Pular para outra questão",
        "🔁 Revisar o que aprendi",
      ]
    : waitingFirstQuestionConfirm
    ? [
        "▶️ Estou pronto, mandar Questão 1",
        "💡 Me dê outro exemplo",
        "🔁 Revisar o que aprendi",
      ]
    : waitingNextConfirm
    ? [
        "➡️ Próxima questão",
        "💡 Explique o próximo tópico",
        "🔁 Revisar o que aprendi",
      ]
    : DEFAULT_PROMPTS;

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
          {missionStageLabel && (
            <Badge variant="secondary" className="text-[10px] px-2 py-0.5 bg-primary/10 text-primary border-primary/20 hidden sm:inline-flex">
              {missionStageLabel}
            </Badge>
          )}
          <Badge variant="outline" className="text-[10px] px-1.5 md:px-2 py-0.5 text-emerald-600 border-emerald-200 bg-emerald-50 hidden sm:flex">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block mr-1" />
            Online
          </Badge>
          {(activeQuestionMsgId !== null || waitingNextConfirm || waitingFirstQuestionConfirm) && !streaming && (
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
              {quickPrompts.map(p => (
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
                const isInteractive = msg.id === activeQuestionMsgId && !msg.selectedKey && !streaming;
                const cardPendingKey = pendingAnswer?.messageId === msg.id ? pendingAnswer.key : null;
                return (
                  <QuestionCard
                    key={msg.id}
                    msg={msg}
                    isInteractive={isInteractive}
                    pendingKey={cardPendingKey}
                    onSelectAlternative={handleSelectAlternative}
                  />
                );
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
            {waitingFirstQuestionConfirm && !streaming && !isTyping && (
              <div className="pl-11 flex flex-wrap items-center gap-2 pt-1">
                <Button
                  size="sm"
                  className="h-8 rounded-full text-xs font-semibold shadow-xs"
                  onClick={() => sendMessage("Estou pronto, pode mandar a Questão 1")}
                >
                  <ArrowRight className="w-3.5 h-3.5 mr-1" />
                  Começar Questão 1
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-full text-xs"
                  onClick={() => sendMessage("Pode me explicar com outro exemplo simples antes da questão?")}
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1 text-primary" />
                  Me dê outro exemplo
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 rounded-full text-xs text-muted-foreground hover:text-red-600"
                  onClick={() => sendMessage("encerrar missão e ver relatório")}
                >
                  <HelpCircle className="w-3.5 h-3.5 mr-1" />
                  Encerrar missão
                </Button>
              </div>
            )}
            {waitingNextConfirm && !streaming && !isTyping && (
              <div className="pl-11 flex flex-wrap items-center gap-2 pt-1">
                <Button
                  size="sm"
                  className="h-8 rounded-full text-xs font-semibold shadow-xs"
                  onClick={() => sendMessage("Próxima questão")}
                >
                  <ArrowRight className="w-3.5 h-3.5 mr-1" />
                  Próxima questão
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-full text-xs"
                  onClick={() => sendMessage("Pode explicar melhor esse conteúdo?")}
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1 text-primary" />
                  Explicar melhor
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 rounded-full text-xs text-muted-foreground hover:text-red-600"
                  onClick={() => sendMessage("encerrar missão e ver relatório")}
                >
                  <HelpCircle className="w-3.5 h-3.5 mr-1" />
                  Encerrar missão
                </Button>
              </div>
            )}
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
          {quickPrompts.map(p => (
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
