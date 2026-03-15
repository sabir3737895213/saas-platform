import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { adminApiClient } from "@/services/api-client";
import {
  Bot, Send, Loader2, ShieldAlert, Users, MessageSquare, Zap,
  Sparkles, CheckCircle2, ChevronDown, ChevronUp, Globe, Save,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

// ── Types ─────────────────────────────────────────────────────────────────────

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

interface TenantRow {
  id: string;
  email: string;
  plan: string;
  status: string;
}

interface GeneratedProfile {
  profession: string;
  description: string;
  offers: string;
  faq: string;
  guidelines: string;
}

interface ContextSummary {
  productCount: number;
  tradeCount: number;
  catalogCount: number;
  mediaCount: number;
  estimateCount: number;
  campaignCount: number;
  orderCount: number;
  contactCount: number;
  serviceArea: string | null;
}

// ── Sub-components ────────────────────────────────────────────────────────────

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

// ── Profile Generator Panel ───────────────────────────────────────────────────

function ProfileGeneratorPanel() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [selectedTenantId, setSelectedTenantId] = useState<string>("");
  const [preview, setPreview] = useState<GeneratedProfile | null>(null);
  const [generatedModel, setGeneratedModel] = useState<string>("");
  const [contextSummary, setContextSummary] = useState<ContextSummary | null>(null);

  const { data: tenants, isLoading: tenantsLoading } = useQuery<TenantRow[]>({
    queryKey: ["/api/admin/tenants"],
    queryFn: () => adminApiClient.get("/api/admin/tenants").then((r) => r.json()),
    enabled: open,
  });

  const generateMutation = useMutation({
    mutationFn: async (tenantId: string) => {
      const res = await adminApiClient.post(`/api/admin/tenants/${tenantId}/generate-profile`, {});
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "Generation failed");
      }
      return res.json() as Promise<{ profile: GeneratedProfile; model: string; contextSummary: ContextSummary }>;
    },
    onSuccess: (data) => {
      setPreview(data.profile);
      setGeneratedModel(data.model);
      if (data.contextSummary) setContextSummary(data.contextSummary);
      toast({ title: "Profile generated", description: "Review the fields below, then apply." });
    },
    onError: (e: any) => toast({ title: "Generation failed", description: e.message, variant: "destructive" }),
  });

  const applyMutation = useMutation({
    mutationFn: async () => {
      if (!preview) throw new Error("No profile to apply");
      const res = await adminApiClient.post(`/api/admin/tenants/${selectedTenantId}/apply-profile`, {
        ...preview,
        model: generatedModel,
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "Apply failed");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Profile applied", description: "Tenant can now review and edit their AI profile." });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/profile"] });
      setPreview(null);
      setSelectedTenantId("");
    },
    onError: (e: any) => toast({ title: "Apply failed", description: e.message, variant: "destructive" }),
  });

  return (
    <Card className="shrink-0">
      <CardHeader className="pb-2 cursor-pointer select-none" onClick={() => setOpen((v) => !v)}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <CardTitle className="text-sm font-semibold">Generate Tenant AI Profile</CardTitle>
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4">Admin AI</Badge>
          </div>
          {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </div>
      </CardHeader>

      {open && (
        <CardContent className="space-y-4 pt-0">
          <p className="text-xs text-muted-foreground">
            Select a tenant, generate a suggested AI profile using platform data, preview all fields, then apply. The tenant can edit everything afterward.
          </p>

          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Tenant</label>
              {tenantsLoading ? (
                <Skeleton className="h-9 w-full" />
              ) : (
                <Select
                  value={selectedTenantId}
                  onValueChange={(v) => { setSelectedTenantId(v); setPreview(null); setContextSummary(null); }}
                  data-testid="select-generate-profile-tenant"
                >
                  <SelectTrigger className="text-sm" data-testid="trigger-generate-profile-tenant">
                    <SelectValue placeholder="Select a tenant…" />
                  </SelectTrigger>
                  <SelectContent>
                    {(tenants ?? []).map((t) => (
                      <SelectItem key={t.id} value={t.id} data-testid={`option-tenant-${t.id}`}>
                        {t.email} <span className="text-muted-foreground ml-1">({t.plan})</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <Button
              data-testid="button-generate-profile"
              onClick={() => generateMutation.mutate(selectedTenantId)}
              disabled={!selectedTenantId || generateMutation.isPending}
              variant="secondary"
              className="gap-1.5"
            >
              {generateMutation.isPending
                ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />Generating…</>
                : <><Sparkles className="w-3.5 h-3.5" />Generate Profile</>}
            </Button>
          </div>

          {contextSummary && (
            <div className="rounded-lg border bg-muted/20 px-3 py-2.5 space-y-1" data-testid="context-summary-block">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">
                Context used for generation
              </p>
              <div className="flex flex-wrap gap-1.5">
                {contextSummary.serviceArea && (
                  <span className="text-[10px] bg-background border rounded px-1.5 py-0.5" data-testid="ctx-service-area">
                    📍 {contextSummary.serviceArea}
                  </span>
                )}
                {contextSummary.productCount > 0 && (
                  <span className="text-[10px] bg-background border rounded px-1.5 py-0.5">
                    {contextSummary.productCount} product{contextSummary.productCount !== 1 ? "s" : ""}
                  </span>
                )}
                {contextSummary.tradeCount > 0 && (
                  <span className="text-[10px] bg-background border rounded px-1.5 py-0.5">
                    {contextSummary.tradeCount} trade{contextSummary.tradeCount !== 1 ? "s" : ""}
                  </span>
                )}
                {contextSummary.catalogCount > 0 && (
                  <span className="text-[10px] bg-background border rounded px-1.5 py-0.5">
                    {contextSummary.catalogCount} catalog service{contextSummary.catalogCount !== 1 ? "s" : ""}
                  </span>
                )}
                {contextSummary.mediaCount > 0 && (
                  <span className="text-[10px] bg-background border rounded px-1.5 py-0.5">
                    {contextSummary.mediaCount} image{contextSummary.mediaCount !== 1 ? "s" : ""}
                  </span>
                )}
                {contextSummary.estimateCount > 0 && (
                  <span className="text-[10px] bg-background border rounded px-1.5 py-0.5">
                    {contextSummary.estimateCount} estimate{contextSummary.estimateCount !== 1 ? "s" : ""}
                  </span>
                )}
                {contextSummary.contactCount > 0 && (
                  <span className="text-[10px] bg-background border rounded px-1.5 py-0.5">
                    {contextSummary.contactCount} contact{contextSummary.contactCount !== 1 ? "s" : ""}
                  </span>
                )}
                {contextSummary.campaignCount > 0 && (
                  <span className="text-[10px] bg-background border rounded px-1.5 py-0.5">
                    {contextSummary.campaignCount} campaign{contextSummary.campaignCount !== 1 ? "s" : ""}
                  </span>
                )}
                {contextSummary.orderCount > 0 && (
                  <span className="text-[10px] bg-background border rounded px-1.5 py-0.5">
                    {contextSummary.orderCount} order{contextSummary.orderCount !== 1 ? "s" : ""}
                  </span>
                )}
              </div>
            </div>
          )}

          {preview && (
            <div className="space-y-3 border rounded-lg p-4 bg-muted/30">
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs font-semibold text-amber-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Generated Preview — review before applying
                </p>
                <span className="text-[10px] text-muted-foreground">{generatedModel}</span>
              </div>

              {(["profession", "description", "offers", "faq", "guidelines"] as const).map((field) => (
                <div key={field}>
                  <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide block mb-1">
                    {field}
                  </label>
                  <Textarea
                    data-testid={`preview-${field}`}
                    value={preview[field]}
                    onChange={(e) => setPreview((p) => p ? { ...p, [field]: e.target.value } : p)}
                    rows={field === "profession" ? 1 : 3}
                    className="text-sm resize-y"
                  />
                </div>
              ))}

              <div className="flex justify-end pt-1">
                <Button
                  data-testid="button-apply-profile"
                  onClick={() => applyMutation.mutate()}
                  disabled={applyMutation.isPending}
                  className="gap-1.5"
                >
                  {applyMutation.isPending
                    ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />Applying…</>
                    : <><CheckCircle2 className="w-3.5 h-3.5" />Apply to Tenant</>}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}

// ── Constants ─────────────────────────────────────────────────────────────────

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

// ── Main Component ────────────────────────────────────────────────────────────

export default function AdminAiAgent() {
  const { toast } = useToast();
  const bottomRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [globalPromptDraft, setGlobalPromptDraft] = useState<string | undefined>(undefined);

  const { data: stats, isLoading: statsLoading } = useQuery<AdminStats>({
    queryKey: ["/api/admin/stats"],
    queryFn: () => adminApiClient.get("/api/admin/stats").then((r) => r.json()),
  });

  const { data: adminSettings, isLoading: settingsLoading } = useQuery<{ tenantAiGlobalPrompt: string | null }>({
    queryKey: ["/api/admin/settings"],
    queryFn: () => adminApiClient.get("/api/admin/settings").then((r) => r.json()),
  });

  const savePromptMutation = useMutation({
    mutationFn: (prompt: string) =>
      adminApiClient.patch("/api/admin/settings", { tenantAiGlobalPrompt: prompt }).then((r) => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/settings"] });
      setGlobalPromptDraft(undefined);
      toast({ title: "Global prompt saved", description: "All tenant AI agents will use the updated prompt." });
    },
    onError: (e: any) => toast({ title: "Save failed", description: e.message, variant: "destructive" }),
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
    <div className="flex flex-col h-full overflow-y-auto p-6 gap-4">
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
            <StatPill icon={Users}         label="Active tenants" value={stats?.activeTenants ?? 0} />
            <StatPill icon={Users}         label="Pending"         value={stats?.pendingTenants ?? 0} />
            <StatPill icon={MessageSquare} label="Messages used"   value={(stats?.totalMessagesUsed ?? 0).toLocaleString()} />
            <StatPill icon={Zap}           label="Est. MRR"        value={`$${stats?.estimatedMRR ?? 0}`} />
          </>
        )}
      </div>

      <ProfileGeneratorPanel />

      {/* Global Tenant AI Prompt */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Globe className="w-4 h-4 text-primary" /> Global Tenant AI Prompt
          </CardTitle>
          <CardDescription className="text-xs">
            Prepended to every tenant AI agent system prompt across the entire SaaS. Leave blank to disable.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {settingsLoading ? <Skeleton className="h-24 w-full" /> : (
            <>
              <Textarea
                data-testid="textarea-tenant-ai-global-prompt"
                value={globalPromptDraft ?? adminSettings?.tenantAiGlobalPrompt ?? ""}
                onChange={(e) => setGlobalPromptDraft(e.target.value)}
                placeholder="e.g. You are part of the WhatsDash AI network. Always be polite and professional."
                className="text-sm font-mono min-h-[90px] resize-y"
              />
              <div className="flex items-center justify-between">
                <p className="text-[11px] text-muted-foreground">
                  Injected before each tenant's own business profile. Tenants cannot see or override it.
                </p>
                <Button
                  size="sm"
                  data-testid="button-save-global-prompt"
                  disabled={globalPromptDraft === undefined || savePromptMutation.isPending}
                  onClick={() => savePromptMutation.mutate(globalPromptDraft ?? "")}
                  className="h-7 px-3 gap-1.5 text-xs shrink-0"
                >
                  {savePromptMutation.isPending
                    ? <Loader2 className="w-3 h-3 animate-spin" />
                    : <Save className="w-3 h-3" />}
                  Save
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card className="flex-1 flex flex-col overflow-hidden min-h-[300px]">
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
