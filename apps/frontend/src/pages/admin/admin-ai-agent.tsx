import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApiClient } from "@/services/api-client";
import { Bot, Send, Loader2, ShieldAlert, Users, MessageSquare, Zap } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface AdminStats {
  totalTenants: number;
  activeTenants: number;
  pendingTenants: number;
  suspendedTenants: number;
  totalMessagesUsed: number;
  estimatedMRR: number;
}

function StatPill({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string | number }) {
  return (
    <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-1.5">
      <Icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-xs font-semibold tabular-nums ml-auto">{value}</span>
    </div>
  );
}

function MessageBubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === "user";
  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`} data-testid={`chat-msg-${msg.role}`}>
      <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${isUser ? "bg-primary" : "bg-destructive/20"}`}>
        {isUser
          ? <span className="text-[10px] font-bold text-primary-foreground">A</span>
          : <Bot className="w-3.5 h-3.5 text-destructive" />}
      </div>
      <div className={`max-w-[78%] rounded-xl px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed ${
        isUser ? "bg-primary text-primary-foreground rounded-tr-sm" : "bg-muted rounded-tl-sm"
      }`}>
        {msg.content}
      </div>
    </div>
  );
}

const WELCOME: ChatMessage = {
  role: "assistant",
  content:
    "Hello, Administrator. I'm your read-only platform intelligence agent.\n\n" +
    "I can help you:\n" +
    "• Analyze tenant activity and AI usage patterns\n" +
    "• Identify anomalies (high token consumption, suspended accounts, low activity)\n" +
    "• Explain platform metrics and estimate revenue impact\n" +
    "• Suggest what manual actions to take in the admin panel\n\n" +
    "I cannot mutate data. Any write actions (top-up, suspend, settings changes) must be done manually via the admin panel.\n\n" +
    "What would you like to know?",
};

export default function AdminAiAgent() {
  const { toast } = useToast();
  const bottomRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [isPending, setIsPending] = useState(false);

  const { data: stats, isLoading: statsLoading } = useQuery<AdminStats>({
    queryKey: ["/api/admin/stats"],
    queryFn: () => adminApiClient.get("/api/admin/stats").then((r) => r.json()),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send() {
    const text = input.trim();
    if (!text || isPending) return;

    const userMsg: ChatMessage = { role: "user", content: text };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput("");
    setIsPending(true);

    try {
      const payload = nextMessages
        .filter((m) => m.role !== "assistant" || m !== WELCOME)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await adminApiClient.post("/api/admin/ai-chat", { messages: payload });
      const { replyText, model } = await res.json();
      setMessages((prev) => [...prev, { role: "assistant", content: replyText }]);
      toast({ title: `Replied via ${model}`, description: "Read-only. No changes made.", duration: 2000 });
    } catch (err: any) {
      toast({ title: "AI Agent error", description: err.message, variant: "destructive" });
      setMessages((prev) => [...prev, { role: "assistant", content: "⚠️ Failed to reach AI agent. Please try again." }]);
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
    <div className="flex flex-col h-full overflow-hidden p-6 gap-4">
      <div className="flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-destructive/15 flex items-center justify-center">
            <Bot className="w-5 h-5 text-destructive" />
          </div>
          <div>
            <h1 className="text-xl font-bold" data-testid="text-admin-ai-agent-title">Admin AI Agent</h1>
            <p className="text-xs text-muted-foreground mt-0.5">Read-only · Detect → Explain → Suggest</p>
          </div>
        </div>
        <Badge variant="outline" className="text-xs gap-1">
          <ShieldAlert className="w-3 h-3" />
          Read-only V1
        </Badge>
      </div>

      <div className="flex gap-2 flex-wrap flex-shrink-0">
        {statsLoading ? (
          <>
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-8 w-32" />)}
          </>
        ) : (
          <>
            <StatPill icon={Users}          label="Active tenants"  value={stats?.activeTenants ?? 0} />
            <StatPill icon={Users}          label="Pending"          value={stats?.pendingTenants ?? 0} />
            <StatPill icon={MessageSquare}  label="Messages used"   value={(stats?.totalMessagesUsed ?? 0).toLocaleString()} />
            <StatPill icon={Zap}            label="Est. MRR"        value={`$${stats?.estimatedMRR ?? 0}`} />
          </>
        )}
      </div>

      <Card className="flex-1 flex flex-col overflow-hidden min-h-0">
        <CardHeader className="pb-2 border-b shrink-0">
          <CardTitle className="text-sm font-medium text-muted-foreground">Conversation</CardTitle>
        </CardHeader>
        <CardContent className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
          {messages.map((m, i) => (
            <MessageBubble key={i} msg={m} />
          ))}
          {isPending && (
            <div className="flex gap-3">
              <div className="w-7 h-7 rounded-full bg-destructive/20 flex items-center justify-center shrink-0">
                <Bot className="w-3.5 h-3.5 text-destructive" />
              </div>
              <div className="bg-muted rounded-xl rounded-tl-sm px-4 py-2.5 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Analyzing platform data…</span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </CardContent>
        <div className="p-4 border-t flex gap-2 shrink-0">
          <Textarea
            data-testid="input-admin-ai-chat"
            placeholder="Ask about tenants, usage, anomalies… (Enter to send, Shift+Enter for newline)"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKey}
            rows={2}
            className="resize-none text-sm"
            disabled={isPending}
          />
          <Button
            data-testid="button-admin-ai-send"
            onClick={send}
            disabled={isPending || !input.trim()}
            size="icon"
            className="h-auto self-end aspect-square"
          >
            {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </Button>
        </div>
      </Card>
    </div>
  );
}
