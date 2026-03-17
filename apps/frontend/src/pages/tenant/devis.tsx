import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  HardHat, Plus, Trash2, Download, ChevronDown, ChevronUp,
  Globe, Loader2, AlertTriangle, CheckCircle, FileText, Check, User,
  TrendingUp, Receipt, BadgeCheck,
} from "lucide-react";

interface CountryOption { code: string; name: string; currency: string; vatRate: number; languages: string[] }
interface DevisItem { title: string; description: string; category: string; unit: string; quantity: number; unitPrice: number | null; assumption: string | null }
interface Devis {
  id: string; estimateNumber: string | null; title: string; countryCode: string; currency: string; language: string; vatRate: number;
  items: DevisItem[]; globalAssumptions: string[]; clientQuestions: string[]; exclusions: string[];
  pricingNotes: string | null; subtotal: number | null; vatAmount: number | null; total: number | null;
  status: string; createdAt: string; userRequest: any;
  workflowStage: string; customerId: string | null;
  customerName: string | null; customerCompanyName: string | null;
}

const WORKFLOW_STAGES = ["estimate", "in_progress", "invoiced", "paid"] as const;
type WorkflowStage = typeof WORKFLOW_STAGES[number];

const generateSchema = z.object({
  countryCode: z.string().min(2, "Select a country"),
  language: z.string().min(2, "Select a language"),
  qualityLevel: z.enum(["standard", "premium"]),
  projectDescription: z.string().min(20, "Describe the project (min. 20 chars)").max(2000),
  measurements: z.string().max(1000).optional(),
  timeline: z.string().max(200).optional(),
});
type GenerateFormValues = z.infer<typeof generateSchema>;

const CATEGORY_COLORS: Record<string, string> = {
  materials: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  labor: "bg-green-500/10 text-green-400 border-green-500/20",
  other: "bg-slate-500/10 text-slate-400 border-slate-500/20",
};

function fmt(n: number | null | undefined, cur: string) {
  if (n == null) return "TBD";
  return `${cur} ${n.toLocaleString("fr-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function hasTBD(items: DevisItem[]) {
  return items.some((i) => i.unitPrice == null);
}

export default function DevisAI() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const token = useAuthStore((s) => s.token);
  const navigate = useNavigate();

  const STAGE_LABELS: Record<WorkflowStage, string> = {
    estimate:    t("devis.stages.estimate"),
    in_progress: t("devis.stages.in_progress"),
    invoiced:    t("devis.stages.invoiced"),
    paid:        t("devis.stages.paid"),
  };
  const qc = useQueryClient();
  const [showGenerate, setShowGenerate] = useState(false);
  const [selectedDevis, setSelectedDevis] = useState<Devis | null>(null);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [downloadingPdf, setDownloadingPdf] = useState<string | null>(null);
  const [selectedForFacture, setSelectedForFacture] = useState<string | null>(null);

  const { data: countries = [], isLoading: countriesLoading } = useQuery<CountryOption[]>({
    queryKey: ["/api/tenant/devis/countries"],
  });

  const { data: list = [], isLoading: listLoading } = useQuery<Devis[]>({
    queryKey: ["/api/tenant/devis"],
  });

  const { data: companyProfile } = useQuery<{ companyName?: string | null }>({
    queryKey: ["/api/tenant/devis-settings/company-profile"],
  });
  const missingCompany = companyProfile !== undefined && !companyProfile?.companyName;

  const form = useForm<GenerateFormValues>({
    resolver: zodResolver(generateSchema),
    defaultValues: { countryCode: "", language: "", qualityLevel: "standard", projectDescription: "", measurements: "", timeline: "" },
  });

  const selectedCountry = form.watch("countryCode");
  const availableLanguages = countries.find((c) => c.code === selectedCountry)?.languages ?? [];

  const generateMutation = useMutation({
    mutationFn: (data: GenerateFormValues) =>
      apiRequest("POST", "/api/tenant/devis/generate", data).then((r) => r.json()),
    onSuccess: (result: Devis) => {
      qc.invalidateQueries({ queryKey: ["/api/tenant/devis"] });
      setShowGenerate(false);
      form.reset();
      setSelectedDevis(result);
      toast({ title: "Estimate generated", description: result.title });
    },
    onError: (e: any) =>
      toast({ variant: "destructive", title: "Generation failed", description: e.message ?? "AI error" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/tenant/devis/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/tenant/devis"] });
      setSelectedDevis(null);
      toast({ title: "Estimate deleted" });
    },
  });

  const stageMutation = useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: string }) =>
      apiRequest("PUT", `/api/tenant/devis/${id}`, { workflowStage: stage }).then((r) => r.json()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/tenant/devis"] }),
    onError: (e: any) => toast({ variant: "destructive", title: "Update failed", description: e.message }),
  });

  const generateFactureMutation = useMutation({
    mutationFn: (devisId: string) =>
      apiRequest("POST", `/api/tenant/devis/${devisId}/facture`).then((r) => r.json()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/tenant/factures"] });
      setSelectedForFacture(null);
      toast({ title: "Facture créée", description: "La facture a été générée avec succès." });
    },
    onError: (e: any) => {
      if (e.message?.includes("409") || e.message?.includes("already exists")) {
        toast({ variant: "destructive", title: "Facture déjà existante", description: "Une facture a déjà été générée pour ce devis." });
      } else {
        toast({ variant: "destructive", title: "Erreur", description: e.message ?? "Impossible de créer la facture." });
      }
      setSelectedForFacture(null);
    },
  });

  const onGenerate = (values: GenerateFormValues) => generateMutation.mutate(values);

  async function downloadPdf(id: string, estimateNumber: number | string | null) {
    setDownloadingPdf(id);
    try {
      const resp = await fetch(`/api/tenant/devis/${id}/pdf`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.status === 422) {
        const body = await resp.json().catch(() => ({}));
        toast({
          variant: "destructive",
          title: "Company Profile incomplete",
          description: body.error ?? "Please set your company name to enable PDF export.",
        });
        navigate("/company-profile");
        return;
      }
      if (!resp.ok) throw new Error("Download failed");
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `devis-${estimateNumber ?? id.slice(0, 8)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast({ variant: "destructive", title: "PDF download failed" });
    } finally {
      setDownloadingPdf(null);
    }
  }

  const toggleSection = (key: string) =>
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const totalValue = list.reduce((s, d) => s + (d.total ?? 0), 0);
  const countryLabel = (code: string) => countries.find((c) => c.code === code)?.name ?? code;
  const stageCount = (s: WorkflowStage) => list.filter((d) => d.workflowStage === s).length;
  const inProgressCount = stageCount("in_progress");
  const invoicedCount = stageCount("invoiced");
  const paidCount = stageCount("paid");
  const paidValue = list.filter((d) => d.workflowStage === "paid").reduce((s, d) => s + (d.total ?? 0), 0);

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <HardHat className="w-6 h-6 text-primary" />
            {t("devis.title")}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {t("devis.subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {selectedForFacture && (
            <Button
              variant="default"
              className="gap-2 bg-teal-600 hover:bg-teal-700 text-white"
              data-testid="button-generate-facture"
              disabled={generateFactureMutation.isPending}
              onClick={() => generateFactureMutation.mutate(selectedForFacture)}
            >
              {generateFactureMutation.isPending
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <Receipt className="w-4 h-4" />}
              {t("devis.generateFacture")}
            </Button>
          )}
          <Button onClick={() => setShowGenerate(true)} data-testid="button-new-devis" variant={selectedForFacture ? "outline" : "default"}>
            <Plus className="w-4 h-4 mr-2" />
            {t("devis.newEstimate")}
          </Button>
        </div>
      </div>

      {missingCompany && (
        <div
          data-testid="banner-missing-company-profile-devis"
          className="flex items-center gap-3 px-4 py-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-sm"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            PDF download is disabled — company name is required.{" "}
            <Link to="/company-profile" className="underline font-medium hover:text-amber-500">
              Set up your Company Profile
            </Link>{" "}
            to unlock PDF export.
          </span>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: t("devis.statTotal"), value: String(list.length), icon: FileText, color: "text-muted-foreground" },
          { label: t("devis.statValue"), value: list.length > 0 ? `${list[0]?.currency ?? "EUR"} ${totalValue.toLocaleString("fr-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—", icon: Globe, color: "text-muted-foreground" },
          { label: t("devis.statInProgress"), value: String(inProgressCount), icon: TrendingUp, color: "text-blue-400" },
          { label: t("devis.statInvoiced"), value: String(invoicedCount), icon: Receipt, color: "text-amber-400" },
          { label: t("devis.statPaid"), value: String(paidCount), icon: BadgeCheck, color: "text-teal-400" },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="border border-border rounded-xl p-4 bg-card">
            <div className={`flex items-center gap-2 mb-1 ${color}`}>
              <Icon className="w-4 h-4" />
              <span className="text-xs text-muted-foreground">{label}</span>
            </div>
            <p className="text-xl font-semibold" data-testid={`stat-${label.replace(/\s+/g, "-").toLowerCase()}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* List */}
      {listLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
        </div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed border-border rounded-xl">
          <HardHat className="w-10 h-10 text-muted-foreground/40 mb-3" />
          <p className="text-muted-foreground font-medium">No estimates yet</p>
          <p className="text-muted-foreground/60 text-sm mt-1">Click "New Estimate" to generate your first AI-powered devis</p>
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((d) => (
            <div
              key={d.id}
              className={`border rounded-xl p-4 bg-card transition-all ${selectedForFacture === d.id ? "border-teal-500/60 bg-teal-500/5" : "border-border hover:border-primary/30 hover:bg-primary/5"}`}
              data-testid={`card-devis-${d.id}`}
            >
              <div className="flex items-center gap-4">
                {/* Radio selector for facture generation */}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setSelectedForFacture(selectedForFacture === d.id ? null : d.id); }}
                  className={`w-5 h-5 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-all hover:scale-110 ${selectedForFacture === d.id ? "border-teal-500 bg-teal-500" : "border-muted-foreground/30 hover:border-teal-500/50"}`}
                  data-testid={`select-devis-${d.id}`}
                  title="Select for facture generation"
                >
                  {selectedForFacture === d.id && <div className="w-2 h-2 rounded-full bg-white" />}
                </button>
                {/* Left: title + meta + customer (opens detail) */}
                <div className="flex-1 min-w-0 cursor-pointer" onClick={() => setSelectedDevis(d)}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm truncate">{d.title}</span>
                    <Badge variant="outline" className="text-xs">{d.countryCode} · {d.language}</Badge>
                    {hasTBD(d.items) && (
                      <Badge className="text-xs bg-amber-500/10 text-amber-400 border-amber-500/20">
                        <AlertTriangle className="w-3 h-3 mr-1" />TBD
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center flex-wrap gap-x-1 text-xs text-muted-foreground mt-0.5">
                    {d.estimateNumber && <span>{d.estimateNumber}</span>}
                    {d.estimateNumber && <span>·</span>}
                    <span>{d.items.length} items</span>
                    <span>·</span>
                    <span>{new Date(d.createdAt).toLocaleDateString("fr-FR")}</span>
                    {(d.customerName || d.customerCompanyName) && (
                      <>
                        <span>·</span>
                        <User className="h-3 w-3 text-muted-foreground/60 flex-shrink-0" />
                        <span className="truncate max-w-[160px]">
                          {d.customerCompanyName
                            ? d.customerCompanyName
                            : d.customerName}
                        </span>
                        {d.customerCompanyName && (
                          <span className="text-[10px] bg-muted/60 text-muted-foreground/70 rounded px-1 leading-4">Company</span>
                        )}
                        {!d.customerCompanyName && d.customerName && (
                          <span className="text-[10px] bg-muted/60 text-muted-foreground/70 rounded px-1 leading-4">Individual</span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Center: workflow toggles */}
                <div
                  className="flex items-end gap-0 flex-shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  {WORKFLOW_STAGES.flatMap((s, i) => {
                    const stageIdx = WORKFLOW_STAGES.indexOf((d.workflowStage || "estimate") as WorkflowStage);
                    const isDone = i <= stageIdx;
                    const els = [];
                    if (i > 0) els.push(
                      <div key={`line-${d.id}-${s}`} className={`w-5 h-px flex-shrink-0 mb-2.5 ${i <= stageIdx ? "bg-teal-500" : "bg-muted-foreground/20"}`} />
                    );
                    els.push(
                      <button
                        key={`${d.id}-${s}`}
                        type="button"
                        onClick={() => stageMutation.mutate({ id: d.id, stage: s })}
                        className="flex flex-col items-center gap-0.5 px-0.5"
                        title={STAGE_LABELS[s as WorkflowStage]}
                        data-testid={`toggle-${s}-${d.id}`}
                      >
                        <span className={`text-[9px] font-medium whitespace-nowrap ${isDone ? "text-teal-400" : "text-muted-foreground/40"}`}>
                          {STAGE_LABELS[s as WorkflowStage]}
                        </span>
                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all hover:scale-110 ${isDone ? "bg-teal-500 border-teal-500" : "border-muted-foreground/30 hover:border-teal-500/50"}`}>
                          {isDone && <Check className="w-2.5 h-2.5 text-white" />}
                        </div>
                      </button>
                    );
                    return els;
                  })}
                </div>

                {/* Right: amount */}
                <div className="text-right shrink-0 w-28">
                  <p className="font-bold text-sm">{fmt(d.total, d.currency)}</p>
                  <p className="text-xs text-muted-foreground">{t("devis.inclVat")}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Generate Dialog */}
      <Dialog open={showGenerate} onOpenChange={setShowGenerate}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HardHat className="w-5 h-5 text-primary" />
              {t("devis.dialogTitle")}
            </DialogTitle>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onGenerate)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="countryCode" render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("devis.formCountry")}</FormLabel>
                    <Select value={field.value} onValueChange={(v) => { field.onChange(v); form.setValue("language", ""); }}>
                      <FormControl>
                        <SelectTrigger data-testid="select-country">
                          <SelectValue placeholder={countriesLoading ? "Loading…" : t("devis.formSelectCountry")} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {countries.map((c) => (
                          <SelectItem key={c.code} value={c.code} data-testid={`option-country-${c.code}`}>
                            {c.name} ({c.currency} · VAT {c.vatRate}%)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />

                <FormField control={form.control} name="language" render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("devis.formLanguage")}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange} disabled={!selectedCountry}>
                      <FormControl>
                        <SelectTrigger data-testid="select-language">
                          <SelectValue placeholder={t("devis.formSelectLanguage")} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {availableLanguages.map((lang) => (
                          <SelectItem key={lang} value={lang} data-testid={`option-lang-${lang}`}>{lang}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>

              <FormField control={form.control} name="qualityLevel" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("devis.formQuality")}</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger data-testid="select-quality">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="standard">{t("devis.formStandard")} — base materials & labor rates</SelectItem>
                      <SelectItem value="premium">{t("devis.formPremium")} — high-end materials, increased rates</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="projectDescription" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("devis.formDesc")}</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder="e.g. Renovation of a 65m² apartment: full kitchen replacement, bathroom tiling (12m²), repainting all walls, replacing 3 electrical panels…"
                      className="h-28 resize-none"
                      data-testid="textarea-project-description"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="measurements" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("devis.formMeasurements")} <span className="text-muted-foreground">(optional)</span></FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder="e.g. Floor area: 65m², Kitchen: 12m², Bathroom: 6m², Ceiling height: 2.6m, 3 windows…"
                      className="h-20 resize-none"
                      data-testid="textarea-measurements"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="timeline" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("devis.formTimeline")} <span className="text-muted-foreground">(optional)</span></FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="e.g. 6 weeks, start in March 2026" data-testid="input-timeline" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <Button type="submit" className="w-full" disabled={generateMutation.isPending} data-testid="button-generate-submit">
                {generateMutation.isPending ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" />{t("devis.generatingAI")}</>
                ) : (
                  <><HardHat className="w-4 h-4 mr-2" />{t("devis.generateAI")}</>
                )}
              </Button>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Estimate Detail Dialog */}
      {selectedDevis && (
        <Dialog open={!!selectedDevis} onOpenChange={(o) => !o && setSelectedDevis(null)}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <DialogTitle className="text-lg">{selectedDevis.title}</DialogTitle>
                  <p className="text-xs text-muted-foreground mt-1">
                    {countryLabel(selectedDevis.countryCode)} ({selectedDevis.countryCode}) ·{" "}
                    {selectedDevis.currency} · VAT {selectedDevis.vatRate}% · {selectedDevis.language}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid="button-download-pdf"
                    disabled={downloadingPdf === selectedDevis.id || missingCompany}
                    title={missingCompany ? "Set up Company Profile to enable PDF download" : undefined}
                    onClick={() => downloadPdf(selectedDevis.id, selectedDevis.estimateNumber)}
                  >
                    {downloadingPdf === selectedDevis.id
                      ? <Loader2 className="w-4 h-4 me-2 animate-spin" />
                      : <Download className="w-4 h-4 me-2" />}
                    PDF
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:bg-destructive/10"
                    onClick={() => deleteMutation.mutate(selectedDevis.id)}
                    disabled={deleteMutation.isPending}
                    data-testid="button-delete-devis"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </DialogHeader>

            {/* Pricing Notes */}
            {selectedDevis.pricingNotes && (
              <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-300">
                <p className="font-medium mb-1">{t("devis.pricingNotes")}</p>
                <p className="text-amber-200/80">{selectedDevis.pricingNotes}</p>
              </div>
            )}

            {hasTBD(selectedDevis.items) && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-amber-500/20 bg-amber-500/5 text-sm text-amber-400">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Some unit prices are TBD — totals reflect priced items only
              </div>
            )}

            {/* Items Table */}
            <div>
              <h3 className="text-sm font-semibold mb-3">{t("devis.lineItems")}</h3>
              <div className="rounded-lg border border-border overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/60 text-muted-foreground">
                      <th className="text-left px-3 py-2 w-8">#</th>
                      <th className="text-left px-3 py-2">Description</th>
                      <th className="text-left px-2 py-2 w-20">Category</th>
                      <th className="text-center px-2 py-2 w-14">Unit</th>
                      <th className="text-right px-2 py-2 w-12">Qty</th>
                      <th className="text-right px-3 py-2 w-24">Unit Price</th>
                      <th className="text-right px-3 py-2 w-24">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedDevis.items.map((item, i) => {
                      const lineTotal = item.unitPrice != null ? item.quantity * item.unitPrice : null;
                      return (
                        <tr key={i} className={`border-t border-border ${i % 2 === 0 ? "bg-muted/20" : ""}`} data-testid={`row-item-${i}`}>
                          <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                          <td className="px-3 py-2">
                            <p className="font-medium text-foreground">{item.title}</p>
                            {item.description && <p className="text-muted-foreground/80 mt-0.5">{item.description}</p>}
                            {item.assumption && (
                              <p className="text-amber-400/80 mt-0.5 text-[10px]">→ {item.assumption}</p>
                            )}
                          </td>
                          <td className="px-2 py-2">
                            <Badge variant="outline" className={`text-[10px] ${CATEGORY_COLORS[item.category] ?? ""}`}>
                              {item.category}
                            </Badge>
                          </td>
                          <td className="px-2 py-2 text-center text-muted-foreground">{item.unit}</td>
                          <td className="px-2 py-2 text-right">{item.quantity}</td>
                          <td className="px-3 py-2 text-right font-mono">
                            {item.unitPrice != null
                              ? `${selectedDevis.currency} ${item.unitPrice.toFixed(2)}`
                              : <span className="text-amber-400">TBD</span>
                            }
                          </td>
                          <td className="px-3 py-2 text-right font-mono">
                            {lineTotal != null
                              ? `${selectedDevis.currency} ${lineTotal.toFixed(2)}`
                              : <span className="text-muted-foreground">—</span>
                            }
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Totals */}
            <div className="flex justify-end">
              <div className="w-64 space-y-1 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>{t("devis.subtotalExcl")}</span>
                  <span className="font-mono">{fmt(selectedDevis.subtotal, selectedDevis.currency)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>VAT ({selectedDevis.vatRate}%)</span>
                  <span className="font-mono">{fmt(selectedDevis.vatAmount, selectedDevis.currency)}</span>
                </div>
                <Separator />
                <div className="flex justify-between font-bold text-base">
                  <span>{t("devis.totalLabel")}</span>
                  <span className="font-mono text-primary" data-testid="text-total">{fmt(selectedDevis.total, selectedDevis.currency)}</span>
                </div>
              </div>
            </div>

            {/* Collapsible sections */}
            {[
              { key: "assumptions", label: t("devis.globalAssumptions"), data: selectedDevis.globalAssumptions },
              { key: "questions", label: t("devis.clientQuestions"), data: selectedDevis.clientQuestions },
              { key: "exclusions", label: t("devis.exclusions"), data: selectedDevis.exclusions },
            ].filter((s) => s.data?.length > 0).map(({ key, label, data }) => (
              <div key={key} className="border border-border rounded-lg overflow-hidden">
                <button
                  onClick={() => toggleSection(key)}
                  className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium hover:bg-muted/40 transition-colors"
                  data-testid={`toggle-${key}`}
                >
                  <span>{label} <span className="text-muted-foreground font-normal">({data.length})</span></span>
                  {expandedSections[key]
                    ? <ChevronUp className="w-4 h-4 text-muted-foreground" />
                    : <ChevronDown className="w-4 h-4 text-muted-foreground" />
                  }
                </button>
                {expandedSections[key] && (
                  <ul className="px-4 pb-3 space-y-1.5 border-t border-border bg-muted/10">
                    {(data as string[]).map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                        <span className="text-primary mt-0.5">•</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}

            <p className="text-xs text-muted-foreground text-center pt-2">
              Generated {new Date(selectedDevis.createdAt).toLocaleString("fr-FR")} · Devis AI — WhatsDash
            </p>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
