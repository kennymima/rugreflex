"use client";

import {
  FormEvent,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import RugReflexNav from "@/app/components/RugReflexNav";

type Message = {
  role: "user" | "assistant";
  content: string;
};

const welcomeMessage: Message = {
  role: "assistant",
  content:
    "Welcome to RugReflex Assist. I can help you investigate Solana tokens, understand risk signals, examine holder distribution, and interpret your RugReflex research. What would you like to know?",
};

const starters = [
  "What should I check before buying a Solana token?",
  "Explain holder concentration and why it matters.",
  "What does locked liquidity actually tell me?",
  "How should I interpret a RugReflex risk score?",
];

function MessageContent({ content }: { content: string }) {
  return (
    <div className="space-y-3 text-[13px] leading-7 text-white/75 sm:text-sm">
      {content.split("\n").map((line, lineIndex) => {
        const trimmed = line.trim();

        if (!trimmed) {
          return <div key={lineIndex} className="h-1" />;
        }

        if (trimmed.startsWith("### ")) {
          return (
            <h4
              key={lineIndex}
              className="pt-1 text-sm font-bold text-white"
            >
              {trimmed.slice(4)}
            </h4>
          );
        }

        if (trimmed.startsWith("## ")) {
          return (
            <h3
              key={lineIndex}
              className="pt-2 text-base font-bold text-white"
            >
              {trimmed.slice(3)}
            </h3>
          );
        }

        if (trimmed.startsWith("# ")) {
          return (
            <h2
              key={lineIndex}
              className="pt-2 text-lg font-black text-white"
            >
              {trimmed.slice(2)}
            </h2>
          );
        }

        if (trimmed.startsWith("- ")) {
          return (
            <div key={lineIndex} className="flex gap-3">
              <span className="mt-3 h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" />
              <span>{renderInline(trimmed.slice(2), lineIndex)}</span>
            </div>
          );
        }

        return <p key={lineIndex}>{renderInline(trimmed, lineIndex)}</p>;
      })}
    </div>
  );
}

function renderInline(text: string, lineIndex: number) {
  const parts = text.split(/(\*\*.*?\*\*|`.*?`)/g);

  return parts.map((part, partIndex) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong
          key={`${lineIndex}-${partIndex}`}
          className="font-bold text-white"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={`${lineIndex}-${partIndex}`}
          className="rounded-md border border-red-400/10 bg-black/40 px-1.5 py-0.5 font-mono text-xs text-red-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    return <span key={`${lineIndex}-${partIndex}`}>{part}</span>;
  });
}

function ChatPageContent() {
  const searchParams = useSearchParams();
  const tokenFromUrl = searchParams.get("token");

  const [messages, setMessages] = useState<Message[]>([welcomeMessage]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const savedConversationId = window.localStorage.getItem(
      "rugreflex_chat_conversation_id"
    );

    if (savedConversationId) {
      setConversationId(savedConversationId);
    }
  }, []);

  useEffect(() => {
    if (conversationId) {
      window.localStorage.setItem(
        "rugreflex_chat_conversation_id",
        conversationId
      );
    }
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId) return;

    const conversationIdForRequest = conversationId;
    let cancelled = false;

    async function restoreConversation() {
      try {
        const response = await fetch(
          `/api/chat?conversationId=${encodeURIComponent(
            conversationIdForRequest
          )}`
        );

        if (!response.ok) {
          if (
            !cancelled &&
            (response.status === 404 || response.status === 403)
          ) {
            window.localStorage.removeItem(
              "rugreflex_chat_conversation_id"
            );
            setConversationId(null);
          }
          return;
        }

        const data = await response.json();

        if (
          !cancelled &&
          Array.isArray(data.messages) &&
          data.messages.length > 0
        ) {
          const restoredMessages = data.messages
            .filter(
              (message: unknown): message is Message =>
                typeof message === "object" &&
                message !== null &&
                "role" in message &&
                "content" in message &&
                (message as { role?: unknown }).role !== "system" &&
                (message as { role?: unknown }).role !== "tool" &&
                typeof (message as { content?: unknown }).content ===
                  "string"
            )
            .map((message: Message) => ({
              role: message.role,
              content: message.content,
            }));

          if (restoredMessages.length > 0) {
            setMessages(restoredMessages);
          }
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Unable to restore RugReflex chat:", error);
        }
      }
    }

    restoreConversation();

    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, loading]);

  function startNewChat() {
    if (loading) return;

    window.localStorage.removeItem("rugreflex_chat_conversation_id");
    setConversationId(null);
    setMessages([welcomeMessage]);
    setInput("");
  }

  async function sendMessage(event?: FormEvent) {
    event?.preventDefault();

    const question = input.trim();
    if (!question || loading) return;

    const nextMessages = [
      ...messages,
      { role: "user" as const, content: question },
    ];

    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: question,
          history: nextMessages.slice(-10),
          conversationId,
          tokenMint: tokenFromUrl,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.error || "Unable to reach RugReflex Assist."
        );
      }

      if (typeof data.conversationId === "string") {
        setConversationId(data.conversationId);
      }

      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: data.answer,
        },
      ]);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            error instanceof Error
              ? error.message
              : "Something went wrong. Please try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex h-[100dvh] flex-col overflow-hidden bg-gradient-to-b from-[#1b0710] via-[#100308] to-[#080205] text-white">
      <RugReflexNav showPromotionSubHeader={false} />

      <section className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col px-3 pb-3 pt-3 sm:px-6 sm:pb-5 sm:pt-5">
        <header className="mb-3 flex shrink-0 items-center justify-between gap-3 sm:mb-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-red-400/20 bg-red-950/40 text-sm font-black text-red-300">
              RR
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-black tracking-tight sm:text-lg">
                  RugReflex Assist
                </h1>
                <span className="flex items-center gap-1.5 rounded-full border border-emerald-400/15 bg-emerald-400/[0.06] px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Online
                </span>
              </div>
              <p className="mt-0.5 hidden text-xs text-white/35 sm:block">
                Your token research and intelligence assistant
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={startNewChat}
            disabled={loading}
            className="flex shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[11px] font-semibold text-white/70 transition hover:border-red-400/30 hover:bg-red-950/30 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="text-base leading-none">＋</span>
            <span className="hidden sm:inline">New Chat</span>
            <span className="sm:hidden">New</span>
          </button>
        </header>

        {tokenFromUrl && (
          <div className="mb-3 flex min-w-0 shrink-0 items-center gap-2 rounded-xl border border-red-400/15 bg-red-950/20 px-3 py-2 sm:mb-4">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" />
            <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider text-red-300/70">
              Token context
            </span>
            <span className="min-w-0 truncate font-mono text-[10px] text-white/55">
              {tokenFromUrl}
            </span>
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/[0.10] bg-[#16070d]/90 shadow-[0_24px_90px_rgba(0,0,0,0.42)] backdrop-blur-xl sm:rounded-3xl">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-4xl space-y-5 p-3 sm:space-y-8 sm:p-7 lg:p-9">
              {messages.map((message, index) => (
                <div
                  key={`${message.role}-${index}`}
                  className={`flex gap-3 sm:gap-4 ${
                    message.role === "user"
                      ? "flex-row-reverse"
                      : "flex-row"
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[10px] font-black ${
                      message.role === "user"
                        ? "bg-white text-[#64122b]"
                        : "border border-red-400/20 bg-red-950/50 text-red-300"
                    }`}
                  >
                    {message.role === "user" ? "YOU" : "RR"}
                  </div>

                  <div
                    className={`min-w-0 max-w-[94%] rounded-2xl px-3 py-3 shadow-[0_8px_28px_rgba(0,0,0,0.16)] sm:max-w-[84%] sm:px-6 sm:py-5 ${
                      message.role === "user"
                        ? "rounded-tr-md border border-white/10 bg-gradient-to-br from-[#fff4f7] to-[#ead5dd] text-[#451020]"
                        : "rounded-tl-md border border-white/[0.09] bg-gradient-to-br from-white/[0.055] to-white/[0.025]"
                    }`}
                  >
                    {message.role === "user" ? (
                      <p className="whitespace-pre-wrap text-[13px] leading-6 text-[#451020] sm:text-sm">
                        {message.content}
                      </p>
                    ) : (
                      <MessageContent content={message.content} />
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-red-400/20 bg-red-950/50 text-[10px] font-black text-red-300">
                    RR
                  </div>
                  <div className="flex items-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.035] px-4 py-3 text-xs text-white/45">
                    <span className="flex gap-1">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-red-400 [animation-delay:-0.2s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-red-400 [animation-delay:-0.1s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-red-400" />
                    </span>
                    RugReflex is thinking
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          {messages.length === 1 && (
            <div className="shrink-0 border-t border-white/[0.06] px-4 py-4 sm:px-7 sm:py-5">
              <p className="mb-3 text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">
                Suggested questions
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {starters.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => setInput(starter)}
                    className="group rounded-xl border border-white/[0.09] bg-gradient-to-br from-white/[0.055] to-white/[0.02] px-4 py-4 text-left text-xs leading-6 text-white/70 shadow-[0_6px_24px_rgba(0,0,0,0.16)] transition duration-200 hover:-translate-y-0.5 hover:border-red-400/30 hover:bg-red-950/20 hover:text-white"
                  >
                    <span className="mr-2 text-red-400">↗</span>
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          )}

          <form
            onSubmit={sendMessage}
            className="shrink-0 border-t border-white/[0.07] bg-black/20 p-3 sm:p-5"
          >
            <div className="mx-auto flex w-full max-w-4xl items-end gap-2 rounded-2xl border border-white/[0.12] bg-gradient-to-br from-[#1c0811] to-[#0d0307] p-2 shadow-[0_12px_40px_rgba(0,0,0,0.35)] transition duration-200 focus-within:border-red-400/40 focus-within:shadow-[0_0_28px_rgba(220,38,38,0.10)] sm:gap-3 sm:p-3">
              <textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    if (input.trim() && !loading) {
                      event.currentTarget.form?.requestSubmit();
                    }
                  }
                }}
                rows={1}
                placeholder="Ask RugReflex anything about token risk..."
                className="max-h-36 min-h-12 min-w-0 flex-1 resize-y bg-transparent px-3 py-3 text-base leading-6 text-white outline-none placeholder:text-white/30 sm:text-sm"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#f8e8ed] to-[#d9aebb] px-5 text-[10px] font-black uppercase tracking-wider text-[#64122b] shadow-[0_5px_18px_rgba(220,38,80,0.18)] transition duration-200 hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:translate-y-0 sm:px-6"
              >
                Send
                <span className="text-sm">↑</span>
              </button>
            </div>

            <p className="mx-auto mt-2 max-w-4xl text-center text-[9px] text-white/25">
              Enter to send · Shift + Enter for a new line
            </p>
          </form>
        </div>

        <p className="mt-2 shrink-0 text-center text-[8px] uppercase tracking-[0.12em] text-white/25 sm:mt-3 sm:text-[9px]">
          RugReflex intelligence is informational and not financial advice.
        </p>
      </section>
    </main>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={null}>
      <ChatPageContent />
    </Suspense>
  );
}
