import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MessageCircle, X, Send, Loader2, Bot } from "lucide-react";
import { apiClient } from "@/services/api-client";
import { useAuthStore } from "@/store/auth";

interface Msg {
  role: "user" | "assistant";
  content: string;
}

const WELCOME: Msg = {
  role: "assistant",
  content:
    "Hi! I'm Support. I can help with your workspace, AI usage, Devis tools, WhatsApp setup, and troubleshooting.\n\nWhat do you need help with?",
};

export function SupportWidget() {
  const isLoggedIn = useAuthStore((s) => !!s.token);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [isPending, setIsPending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  if (!isLoggedIn) return null;

  async function send() {
    const text = input.trim();
    if (!text || isPending) return;

    const userMsg: Msg = { role: "user", content: text };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput("");
    setIsPending(true);

    try {
      const payload = next.map((m) => ({ role: m.role, content: m.content }));
      const res = await apiClient.post("/api/tenant/support-chat", { messages: payload });
      const { replyText } = await res.json();
      setMessages((prev) => [...prev, { role: "assistant", content: replyText }]);
    } catch (err: any) {
      const isCredits = err.message?.includes("402") || err.message?.includes("INSUFFICIENT_CREDITS");
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: isCredits
            ? "⚠️ Your AI credits are exhausted. Please visit the **Billing** page to top up your account."
            : "⚠️ Something went wrong. Please try again or refresh the page.",
        },
      ]);
    } finally {
      setIsPending(false);
    }
  }

  function handleKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <div
          className="w-80 sm:w-96 rounded-xl border bg-background shadow-2xl flex flex-col overflow-hidden"
          style={{ maxHeight: "480px" }}
          data-testid="support-widget-panel"
        >
          <div className="flex items-center gap-2 px-4 py-3 border-b bg-muted/40 flex-shrink-0">
            <div className="w-7 h-7 rounded-full bg-teal-500/20 flex items-center justify-center">
              <Bot className="w-3.5 h-3.5 text-teal-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold leading-none">WhatsDash Support</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Read-only · powered by AI</p>
            </div>
            <button
              data-testid="button-support-close"
              onClick={() => setOpen(false)}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
            {messages.map((m, i) => {
              const isUser = m.role === "user";
              return (
                <div key={i} className={`flex gap-2 ${isUser ? "flex-row-reverse" : ""}`} data-testid={`support-msg-${m.role}-${i}`}>
                  {!isUser && (
                    <div className="w-6 h-6 rounded-full bg-teal-500/20 flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-3 h-3 text-teal-600" />
                    </div>
                  )}
                  <div
                    className={`max-w-[82%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? "bg-primary text-primary-foreground rounded-tr-sm"
                        : "bg-muted rounded-tl-sm"
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              );
            })}
            {isPending && (
              <div className="flex gap-2">
                <div className="w-6 h-6 rounded-full bg-teal-500/20 flex items-center justify-center shrink-0">
                  <Bot className="w-3 h-3 text-teal-600" />
                </div>
                <div className="bg-muted rounded-xl rounded-tl-sm px-3 py-2 flex items-center gap-1.5">
                  <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />
                  <span className="text-[10px] text-muted-foreground">Thinking…</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="p-2 border-t flex gap-2 flex-shrink-0">
            <Textarea
              data-testid="input-support-chat"
              placeholder="Ask anything… (Enter to send)"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKey}
              rows={2}
              className="resize-none text-xs"
              disabled={isPending}
            />
            <Button
              data-testid="button-support-send"
              onClick={send}
              disabled={isPending || !input.trim()}
              size="icon"
              className="h-auto self-end aspect-square shrink-0"
            >
              {isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            </Button>
          </div>
        </div>
      )}

      <Button
        data-testid="button-support-toggle"
        onClick={() => setOpen((o) => !o)}
        size="icon"
        className="w-12 h-12 rounded-full shadow-xl bg-teal-500 hover:bg-teal-600 text-white"
      >
        {open ? <X className="w-5 h-5" /> : <MessageCircle className="w-5 h-5" />}
      </Button>
    </div>
  );
}
