import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Bot, Send, Save, Loader2, Sparkles, User, RefreshCw, Zap,
  CheckCircle2, AlertCircle, Smartphone, Cpu,
  ShoppingBag, Users, Package, Megaphone, Mail,
  BookOpen, FileText, HelpCircle, Shield, WifiOff,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { BusinessProfile } from "@shared/schema";

// ── Schemas & Types ───────────────────────────────────────────────────────────

const RESPONSE_LANGUAGES = [
  { value: "auto", label: "Auto-detect (follow customer's language)" },
  { value: "en",   label: "English" },
  { value: "fr",   label: "French" },
  { value: "ar",   label: "Arabic" },
  { value: "es",   label: "Spanish" },
  { value: "de",   label: "German" },
  { value: "pt",   label: "Portuguese" },
] as const;

const profileSchema = z.object({
  profession:       z.string().min(1, "Profession is required"),
  description:      z.string().min(10, "Description must be at least 10 characters"),
  offers:           z.string().optional(),
  faq:              z.string().optional(),
  guidelines:       z.string().optional(),
  responseLanguage: z.string().min(1).default("auto"),
});

type ProfileForm = z.infer<typeof profileSchema>;

interface Message {
  role: "user" | "bot";
  content: string;
  usage?: { totalTokens: number };
  remainingTokens?: number;
}

interface AgentTestResult {
  reply: string;
  model: string;
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
  remainingTokens: number;
}

interface WaStatus {
  status: string;
  phone: string | null;
}

interface BillingSummary {
  plan: string;
  tokensUsed: number;
  planLimit: number;
  remainingTokens: number;
  model: string;
  currency: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function StatusDot({ ok, warn }: { ok: boolean; warn?: boolean }) {
  return (
    <span className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${
      ok ? "bg-emerald-400" : warn ? "bg-amber-400" : "bg-slate-500"
    }`} />
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function AiAgent() {
  const { toast } = useToast();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // ── Chat state (Phase 1 — unchanged) ──────────────────────────────────────
  const [messages, setMessages] = useState<Message[]>([
    { role: "bot", content: "Hello! Save your business profile on the left, then type a message here to test how your AI agent will respond to real customers." },
  ]);
  const [input, setInput]           = useState("");
  const [agentModel, setAgentModel] = useState<string | null>(null);

  // ── Data queries ──────────────────────────────────────────────────────────
  const { data: profile, isLoading: profileLoading } = useQuery<BusinessProfile | null>({
    queryKey: ["/api/tenant/profile"],
    staleTime: 0, // always re-fetch on mount so admin-applied profiles are visible immediately
  });

  const { data: waStatus } = useQuery<WaStatus>({
    queryKey: ["/api/tenant/whatsapp/status"],
    refetchInterval: 15_000,
  });

  const { data: billing } = useQuery<BillingSummary>({
    queryKey: ["/api/tenant/billing/usage-summary"],
  });

  const { data: products } = useQuery<any[]>({
    queryKey: ["/api/tenant/products"],
  });

  // ── Derived status ────────────────────────────────────────────────────────
  const profileConfigured  = !!(profile?.profession && profile?.description && profile.description.length >= 10);
  const waConnected        = waStatus?.status === "CONNECTED" || waStatus?.status === "AUTHENTICATED" || waStatus?.status === "READY";
  const tokenPct           = billing ? Math.min(100, Math.round(((billing.planLimit - billing.remainingTokens) / billing.planLimit) * 100)) : 0;
  const modelLabel         = (billing?.model ?? agentModel ?? "").split("/")[1] ?? billing?.model ?? agentModel ?? "—";
  const productCount       = products?.length ?? 0;

  // ── Profile form ──────────────────────────────────────────────────────────
  const form = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { profession: "", description: "", offers: "", faq: "", guidelines: "", responseLanguage: "auto" },
  });

  useEffect(() => {
    if (profile) {
      form.reset({
        profession:       profile.profession       ?? "",
        description:      profile.description      ?? "",
        offers:           profile.offers            ?? "",
        faq:              profile.faq               ?? "",
        guidelines:       profile.guidelines        ?? "",
        responseLanguage: profile.responseLanguage  ?? "auto",
      });
    }
  }, [profile]);

  // ── Save mutation (Phase 1 — unchanged) ──────────────────────────────────
  const saveMutation = useMutation({
    mutationFn: async (data: ProfileForm) => {
      const res = await apiRequest("PUT", "/api/tenant/profile", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/profile"] });
      toast({ title: "AI Agent saved", description: "Your AI profile has been updated." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  // ── Agent test mutation (Phase 1 — unchanged) ─────────────────────────────
  const agentTestMutation = useMutation({
    mutationFn: async (msg: string) => {
      const res = await apiRequest("POST", "/api/tenant/ai/agent-test", { message: msg });
      return res.json() as Promise<AgentTestResult>;
    },
    onSuccess: (data) => {
      setAgentModel(data.model);
      setMessages(prev => [
        ...prev,
        {
          role: "bot",
          content: data.reply,
          usage: { totalTokens: data.usage.total_tokens },
          remainingTokens: data.remainingTokens,
        },
      ]);
      queryClient.invalidateQueries({ queryKey: ["/api/tenant"] });
    },
    onError: async (e: any) => {
      let msg = e.message ?? "Something went wrong";
      try {
        const parsed = JSON.parse(msg.replace(/^\d+:\s*/, ""));
        msg = parsed.error ?? msg;
      } catch {}
      const text =
        msg.includes("not configured")
          ? "Please fill in and save your business profile before testing the agent."
          : msg.includes("Insufficient") || msg.includes("INSUFFICIENT_CREDITS")
          ? "Your AI credits are exhausted. Visit the Billing page to top up."
          : `Error: ${msg}`;
      setMessages(prev => [...prev, { role: "bot", content: `⚠️ ${text}` }]);
    },
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ── Chat helpers (Phase 1 — unchanged) ───────────────────────────────────
  const sendMessage = () => {
    const text = input.trim();
    if (!text || agentTestMutation.isPending) return;
    setMessages(prev => [...prev, { role: "user", content: text }]);
    setInput("");
    agentTestMutation.mutate(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  const resetChat = () => {
    setMessages([{ role: "bot", content: "Chat reset. Type a message to test your configured AI agent." }]);
    setAgentModel(null);
  };

  const lastBotMsg = [...messages].reverse().find(m => m.role === "bot" && m.remainingTokens !== undefined);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-full bg-background">
      <div className="p-6 space-y-6 max-w-7xl mx-auto">

        {/* ── Page Header ─────────────────────────────────────────────── */}
        <div className="flex items-center justify-between">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center flex-shrink-0">
              <Bot className="w-5 h-5 text-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight">AI Agent Workspace</h1>
                {profileConfigured && waConnected && (
                  <Badge className="text-[10px] bg-emerald-500/15 text-emerald-400 border-emerald-500/30 gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Active
                  </Badge>
                )}
              </div>
              <p className="text-muted-foreground text-sm mt-1">
                Configure, monitor and test your WhatsApp AI agent in real time
              </p>
            </div>
          </div>
        </div>

        {/* ── Status Bar (4 cards) ─────────────────────────────────────── */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">

          {/* Profile */}
          <Card className="rounded-xl border-border/60 p-4" data-testid="status-profile">
            <div className="flex items-start gap-3">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                profileConfigured ? "bg-emerald-500/15" : "bg-amber-500/15"
              }`}>
                {profileConfigured
                  ? <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  : <AlertCircle  className="w-4 h-4 text-amber-400" />}
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Agent Profile</p>
                <p className={`text-sm font-semibold mt-0.5 truncate ${profileConfigured ? "text-emerald-400" : "text-amber-400"}`}>
                  {profileConfigured ? "Configured" : "Not configured"}
                </p>
                {profileConfigured && profile?.profession && (
                  <p className="text-[10px] text-muted-foreground truncate">{profile.profession}</p>
                )}
              </div>
            </div>
          </Card>

          {/* WhatsApp */}
          <Card className="rounded-xl border-border/60 p-4" data-testid="status-whatsapp">
            <div className="flex items-start gap-3">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                waConnected ? "bg-emerald-500/15" : "bg-slate-500/15"
              }`}>
                {waConnected
                  ? <Smartphone className="w-4 h-4 text-emerald-400" />
                  : <WifiOff    className="w-4 h-4 text-slate-400" />}
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">WhatsApp</p>
                <p className={`text-sm font-semibold mt-0.5 ${waConnected ? "text-emerald-400" : "text-slate-400"}`}>
                  {waConnected ? "Connected" : "Disconnected"}
                </p>
                {waConnected && waStatus?.phone && (
                  <p className="text-[10px] text-muted-foreground truncate">{waStatus.phone}</p>
                )}
              </div>
            </div>
          </Card>

          {/* Token Balance */}
          <Card className="rounded-xl border-border/60 p-4" data-testid="status-tokens">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center flex-shrink-0">
                <Zap className="w-4 h-4 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Token Balance</p>
                {billing ? (
                  <>
                    <p className="text-sm font-semibold mt-0.5">
                      {billing.remainingTokens.toLocaleString()}
                      <span className="text-[10px] text-muted-foreground font-normal"> / {billing.planLimit.toLocaleString()}</span>
                    </p>
                    <div className="mt-1.5 w-full h-1 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${tokenPct > 85 ? "bg-red-500" : tokenPct > 60 ? "bg-amber-400" : "bg-primary"}`}
                        style={{ width: `${tokenPct}%` }}
                      />
                    </div>
                  </>
                ) : (
                  <Skeleton className="h-4 w-20 mt-1" />
                )}
              </div>
            </div>
          </Card>

          {/* AI Model */}
          <Card className="rounded-xl border-border/60 p-4" data-testid="status-model">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-violet-500/15 flex items-center justify-center flex-shrink-0">
                <Cpu className="w-4 h-4 text-violet-400" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">AI Model</p>
                <p className="text-sm font-semibold mt-0.5 font-mono truncate text-violet-400" data-testid="text-model-name">
                  {modelLabel || <Skeleton className="h-4 w-24" />}
                </p>
                <p className="text-[10px] text-muted-foreground">Set by admin</p>
              </div>
            </div>
          </Card>
        </div>

        {/* ── Main Grid: Config left · Test Console right ──────────────── */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">

          {/* ── Left column ─────────────────────────────────────────────── */}
          <div className="space-y-5">

            {/* Agent Configuration form (Phase 1 — unchanged) */}
            <Card className="rounded-xl border-border/60">
              <CardHeader className="pb-4">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  Agent Identity
                </CardTitle>
                <CardDescription className="text-xs">
                  Define your business profile. The AI uses every field you fill in when replying to WhatsApp customers.
                </CardDescription>
                {(profile?.profileSource === "admin_generated" || profile?.profileSource === "mixed") && (
                  <div
                    data-testid="banner-admin-generated-profile"
                    className="mt-2 flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/8 px-3 py-2"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                    <p className="text-xs text-amber-300/90 leading-relaxed">
                      {profile.profileSource === "admin_generated"
                        ? "This profile was suggested by Admin AI. Review every field and edit freely before saving."
                        : "This profile was originally suggested by Admin AI and has been edited. It's fully yours — edit freely."}
                    </p>
                  </div>
                )}
              </CardHeader>
              <CardContent>
                {profileLoading ? (
                  <div className="space-y-4">
                    {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-16 w-full" />)}
                  </div>
                ) : (
                  <Form {...form}>
                    <form onSubmit={form.handleSubmit(d => saveMutation.mutate(d))} className="space-y-4">

                      <FormField control={form.control} name="profession" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-medium">Business Type / Profession</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="e.g. Restaurant, Clothing Store, Tech Startup"
                              className="bg-muted/30 border-border/60"
                              data-testid="input-profession"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />

                      <FormField control={form.control} name="description" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-medium">Business Description</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Describe your business, what you sell, your mission…"
                              rows={3}
                              className="bg-muted/30 border-border/60 resize-none"
                              data-testid="input-description"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />

                      <FormField control={form.control} name="offers" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-medium">Current Offers &amp; Promotions</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="List your current deals, discounts or special offers…"
                              rows={2}
                              className="bg-muted/30 border-border/60 resize-none"
                              data-testid="input-offers"
                              {...field}
                            />
                          </FormControl>
                        </FormItem>
                      )} />

                      <FormField control={form.control} name="faq" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-medium">FAQ &amp; Common Questions</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Q: What are your hours?&#10;A: Mon–Sat 9am–6pm"
                              rows={4}
                              className="bg-muted/30 border-border/60 resize-none font-mono text-xs"
                              data-testid="input-faq"
                              {...field}
                            />
                          </FormControl>
                        </FormItem>
                      )} />

                      <FormField control={form.control} name="guidelines" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-medium">Agent Guidelines</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Instructions for the AI: tone, what to avoid, escalation rules…"
                              rows={3}
                              className="bg-muted/30 border-border/60 resize-none"
                              data-testid="input-guidelines"
                              {...field}
                            />
                          </FormControl>
                        </FormItem>
                      )} />

                      <FormField control={form.control} name="responseLanguage" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-medium">Default response language</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger className="bg-muted/30 border-border/60" data-testid="select-response-language">
                                <SelectValue placeholder="Select language" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {RESPONSE_LANGUAGES.map((l) => (
                                <SelectItem key={l.value} value={l.value} data-testid={`option-lang-${l.value}`}>
                                  {l.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </FormItem>
                      )} />

                      <Button
                        type="submit"
                        disabled={saveMutation.isPending}
                        className="w-full bg-primary hover:bg-primary/90 text-white"
                        data-testid="button-save-ai-agent"
                      >
                        {saveMutation.isPending
                          ? <Loader2 className="w-4 h-4 animate-spin me-2" />
                          : <Save    className="w-4 h-4 me-2" />}
                        Save Agent Config
                      </Button>
                    </form>
                  </Form>
                )}
              </CardContent>
            </Card>

            {/* ── Agent Knowledge ─────────────────────────────────────── */}
            <Card className="rounded-xl border-border/60">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-primary" />
                  Agent Knowledge
                </CardTitle>
                <CardDescription className="text-xs">
                  What your agent actually knows when it answers customers right now
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {[
                    {
                      icon: <FileText className="w-3.5 h-3.5" />,
                      label: "Business profile",
                      active: profileConfigured,
                      detail: profile?.profession ?? "—",
                    },
                    {
                      icon: <Sparkles className="w-3.5 h-3.5" />,
                      label: "Offers & promotions",
                      active: !!(profile?.offers?.trim()),
                      detail: profile?.offers?.trim() ? "Defined" : "Not filled in",
                    },
                    {
                      icon: <HelpCircle className="w-3.5 h-3.5" />,
                      label: "FAQ",
                      active: !!(profile?.faq?.trim()),
                      detail: profile?.faq?.trim() ? "Defined" : "Not filled in",
                    },
                    {
                      icon: <Shield className="w-3.5 h-3.5" />,
                      label: "Agent guidelines",
                      active: !!(profile?.guidelines?.trim()),
                      detail: profile?.guidelines?.trim() ? "Defined" : "Not filled in",
                    },
                    {
                      icon: <ShoppingBag className="w-3.5 h-3.5" />,
                      label: "Products catalog",
                      active: productCount > 0,
                      detail: productCount > 0 ? `${productCount} product${productCount === 1 ? "" : "s"}` : "No products added",
                    },
                  ].map(({ icon, label, active, detail }) => (
                    <div key={label} className="flex items-center gap-3 py-2 border-b border-border/40 last:border-0">
                      <div className={`w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 ${
                        active ? "bg-emerald-500/15 text-emerald-400" : "bg-muted/50 text-muted-foreground/40"
                      }`}>
                        {icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium">{label}</p>
                        <p className="text-[10px] text-muted-foreground truncate">{detail}</p>
                      </div>
                      <StatusDot ok={active} />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* ── Linked Services ─────────────────────────────────────── */}
            <Card className="rounded-xl border-border/60">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Zap className="w-4 h-4 text-primary" />
                  Linked Services
                </CardTitle>
                <CardDescription className="text-xs">
                  Data sources the agent can access. Coming soon services are visible but not yet active.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-1">

                  {/* Products — real */}
                  <ServiceRow
                    icon={<ShoppingBag className="w-3.5 h-3.5" />}
                    label="Products"
                    status={productCount > 0 ? "connected" : "inactive"}
                    detail={productCount > 0 ? `${productCount} product${productCount === 1 ? "" : "s"} injected into agent context` : "Add products to include them in agent context"}
                    testId="service-products"
                  />

                  {/* WhatsApp — real */}
                  <ServiceRow
                    icon={<Smartphone className="w-3.5 h-3.5" />}
                    label="WhatsApp"
                    status={waConnected ? "connected" : "inactive"}
                    detail={waConnected
                      ? `Inbound messages active${waStatus?.phone ? ` · ${waStatus.phone}` : ""}`
                      : "Connect WhatsApp from the WhatsApp page"}
                    testId="service-whatsapp"
                  />

                  {/* Future services */}
                  <ServiceRow icon={<Users     className="w-3.5 h-3.5" />} label="Customer Data"     status="soon" detail="Agent will be able to look up customers" testId="service-customers"  />
                  <ServiceRow icon={<Package   className="w-3.5 h-3.5" />} label="Order History"    status="soon" detail="Agent will be able to check order status" testId="service-orders"     />
                  <ServiceRow icon={<Megaphone className="w-3.5 h-3.5" />} label="Campaigns"        status="soon" detail="Agent-driven campaign triggers"          testId="service-campaigns"  />
                  <ServiceRow icon={<Mail      className="w-3.5 h-3.5" />} label="Email Marketing"  status="soon" detail="Cross-channel follow-ups"                testId="service-email"      />
                </div>
              </CardContent>
            </Card>

          </div>

          {/* ── Right column: Live Test Console (Phase 1 — unchanged) ─── */}
          <div className="xl:sticky xl:top-6 xl:self-start">
            <Card
              className="rounded-xl border-border/60 flex flex-col"
              style={{ height: "calc(100vh - 8rem)", minHeight: 520, maxHeight: 720 }}
            >
              {/* Chat header */}
              <CardHeader className="pb-3 border-b border-border/60 flex-shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                      <Bot className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <CardTitle className="text-sm">Live Agent Test</CardTitle>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        Real AI · profile + products injected
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {(agentModel || billing?.model) && (
                      <Badge
                        className="text-[10px] bg-slate-700/60 text-slate-300 border-slate-600/40 font-mono max-w-[140px] truncate"
                        data-testid="badge-agent-model"
                      >
                        {modelLabel}
                      </Badge>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="w-7 h-7"
                      onClick={resetChat}
                      data-testid="button-reset-chat"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </CardHeader>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/10">
                {messages.map((msg, i) => (
                  <div key={i} className={`flex gap-2 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
                      msg.role === "bot" ? "bg-primary/20" : "bg-slate-600/50"
                    }`}>
                      {msg.role === "bot"
                        ? <Bot  className="w-3.5 h-3.5 text-primary" />
                        : <User className="w-3.5 h-3.5 text-slate-300" />}
                    </div>
                    <div className="flex flex-col gap-1">
                      <div
                        className={`max-w-[75%] px-3 py-2 rounded-2xl text-sm leading-relaxed ${
                          msg.role === "bot"
                            ? "bg-card border border-border/60 rounded-tl-sm"
                            : "bg-primary text-white rounded-tr-sm"
                        }`}
                        data-testid={msg.role === "bot" ? `message-bot-${i}` : `message-user-${i}`}
                      >
                        {msg.content}
                      </div>
                      {msg.role === "bot" && msg.usage && (
                        <div className="flex items-center gap-1 ms-1">
                          <Zap className="w-2.5 h-2.5 text-primary/50" />
                          <span className="text-[9px] text-muted-foreground/60" data-testid={`token-usage-${i}`}>
                            {msg.usage.totalTokens.toLocaleString()} tokens used
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {/* Typing indicator — real AI in flight */}
                {agentTestMutation.isPending && (
                  <div className="flex gap-2">
                    <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                      <Bot className="w-3.5 h-3.5 text-primary" />
                    </div>
                    <div className="bg-card border border-border/60 rounded-2xl rounded-tl-sm px-4 py-3 flex gap-1 items-center">
                      {[0, 1, 2].map(i => (
                        <span
                          key={i}
                          className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce"
                          style={{ animationDelay: `${i * 150}ms` }}
                        />
                      ))}
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div className="p-3 border-t border-border/60 flex-shrink-0">
                <div className="flex gap-2">
                  <Input
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Type a test message…"
                    className="flex-1 bg-muted/30 border-border/60 text-sm"
                    disabled={agentTestMutation.isPending}
                    data-testid="input-chat-test"
                  />
                  <Button
                    size="icon"
                    onClick={sendMessage}
                    disabled={!input.trim() || agentTestMutation.isPending}
                    className="bg-primary hover:bg-primary/90 text-white flex-shrink-0"
                    data-testid="button-send-chat"
                  >
                    {agentTestMutation.isPending
                      ? <Loader2 className="w-4 h-4 animate-spin" />
                      : <Send    className="w-4 h-4" />}
                  </Button>
                </div>

                {lastBotMsg?.remainingTokens !== undefined ? (
                  <div className="flex items-center justify-center gap-1.5 mt-2">
                    <Zap className="w-3 h-3 text-primary/60" />
                    <span className="text-[10px] text-muted-foreground/60" data-testid="text-remaining-tokens">
                      {lastBotMsg.remainingTokens.toLocaleString()} tokens remaining
                    </span>
                  </div>
                ) : (
                  <p className="text-[10px] text-muted-foreground/50 mt-2 text-center">
                    Each test message uses real AI tokens from your balance
                  </p>
                )}
              </div>
            </Card>
          </div>

        </div>
      </div>
    </div>
  );
}

// ── ServiceRow sub-component ──────────────────────────────────────────────────

function ServiceRow({
  icon, label, status, detail, testId,
}: {
  icon: React.ReactNode;
  label: string;
  status: "connected" | "inactive" | "soon";
  detail: string;
  testId: string;
}) {
  const dotColor  = status === "connected" ? "bg-emerald-400" : status === "inactive" ? "bg-slate-500" : "bg-amber-400/50";
  const iconColor = status === "connected" ? "bg-emerald-500/15 text-emerald-400"
                  : status === "inactive"  ? "bg-muted/50 text-muted-foreground/40"
                  : "bg-muted/50 text-muted-foreground/30";
  const labelColor = status === "connected" ? "" : "text-muted-foreground/50";
  const badge = status === "soon"
    ? <Badge className="text-[9px] px-1.5 py-0 h-4 bg-amber-500/10 text-amber-400/70 border-amber-500/20">Soon</Badge>
    : status === "connected"
    ? <Badge className="text-[9px] px-1.5 py-0 h-4 bg-emerald-500/10 text-emerald-400 border-emerald-500/20">Active</Badge>
    : null;

  return (
    <div className="flex items-center gap-3 py-2 border-b border-border/30 last:border-0" data-testid={testId}>
      <div className={`w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 ${iconColor}`}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <p className={`text-xs font-medium ${labelColor}`}>{label}</p>
          {badge}
        </div>
        <p className="text-[10px] text-muted-foreground/60 truncate">{detail}</p>
      </div>
      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${dotColor}`} />
    </div>
  );
}
