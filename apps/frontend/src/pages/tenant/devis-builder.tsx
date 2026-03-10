import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Hammer, ChevronRight, ChevronLeft, Check, Loader2,
  MapPin, Wrench, FileText, Sparkles, ArrowRight, Settings,
  ChevronDown, ChevronUp, ListChecks, Upload, X,
} from "lucide-react";

interface Country { code: string; name: string; currency: string; vatRate: number; languages: string[] }
interface WorkStage { id: string; title: string; description: string; unit?: string; notes?: string; qualityChecks?: string[] }
interface Trade { key: string; label: string; unit: string; description: string; baseTotal: number; parentKey?: string | null; group?: string | null; stages?: WorkStage[] }
interface DevisSettings { country: string; city: string | null; defaultMarginPct: number; vatRateDefault: number; locale: string }
interface RatePreview {
  country: string; city: string | null; currency: string; vatRate: number;
  cityMultiplier: number; laborMultiplier: number; materialMultiplier: number;
  rates: Record<string, { label: string; unit: string; laborRate: number; materialRate: number; totalRate: number }>;
}

const STEPS = [
  { id: 1, title: "Location", icon: MapPin },
  { id: 2, title: "Trades",   icon: Wrench },
  { id: 3, title: "Project",  icon: FileText },
  { id: 4, title: "Generate", icon: Sparkles },
];

export default function DevisBuilderPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [step, setStep] = useState(1);

  const [country, setCountry] = useState("FR");
  const [city, setCity] = useState("");
  const [language, setLanguage] = useState("FR");
  const [quality, setQuality] = useState<"standard" | "premium">("standard");
  const [vatOverride, setVatOverride] = useState<string>("");

  const [selectedTrades, setSelectedTrades] = useState<string[]>([]);
  const [showAdvancedTrades, setShowAdvancedTrades] = useState(false);
  const [expandedStages, setExpandedStages] = useState<string | null>(null);
  const [tradeSearch, setTradeSearch] = useState("");

  const [projectTitle, setProjectTitle] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [measurements, setMeasurements] = useState("");
  const [timeline, setTimeline] = useState("");
  const [marginPct, setMarginPct] = useState<string>("10");

  const [generatedId, setGeneratedId] = useState<string | null>(null);
  const [showDescError, setShowDescError] = useState(false);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const [plan, setPlan] = useState<"cheap" | "standard" | "pro">("standard");
  const [pdfUploading, setPdfUploading] = useState(false);
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const { data: countries = [] } = useQuery<Country[]>({ queryKey: ["/api/tenant/devis/countries"] });
  const { data: allTrades = [] } = useQuery<Trade[]>({ queryKey: ["/api/tenant/devis/trades"] });
  const { data: settings, isLoading: settingsLoading } = useQuery<DevisSettings | null>({ queryKey: ["/api/tenant/devis-settings"] });
  const { data: companyProfile } = useQuery<{ companyName?: string | null }>({ queryKey: ["/api/tenant/devis-settings/company-profile"] });

  useEffect(() => {
    if (settings) {
      if (settings.country) setCountry(settings.country);
      if (settings.city) setCity(settings.city);
      if (settings.defaultMarginPct) setMarginPct(String(settings.defaultMarginPct));
    }
  }, [settings]);

  const selectedCountryProfile = countries.find((c) => c.code === country);

  useEffect(() => {
    if (selectedCountryProfile) {
      setLanguage(selectedCountryProfile.languages[0] ?? "FR");
      setVatOverride(String(selectedCountryProfile.vatRate));
    }
  }, [country, selectedCountryProfile]);

  const ratePreviewEnabled = country.length === 2;
  const { data: ratePreview, isLoading: ratesLoading } = useQuery<RatePreview>({
    queryKey: ["/api/tenant/devis-settings/preview-rates", country, city, quality, plan],
    queryFn: async () => {
      const params = new URLSearchParams({ country, quality, plan });
      if (city.trim()) params.set("city", city.trim());
      const res = await apiRequest("GET", `/api/tenant/devis-settings/preview-rates?${params}`);
      return res.json();
    },
    enabled: ratePreviewEnabled,
  });

  const handlePdfUpload = useCallback(async (file: File) => {
    setPdfUploading(true);
    setPdfError(null);
    setPdfFileName(file.name);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const { getToken } = await import("@/lib/auth");
      const token = getToken();
      const res = await fetch("/api/tenant/offers/parse", {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(err.error ?? `Upload failed (${res.status})`);
      }
      const data = await res.json();
      if (data.structured?.projectTitle && !projectTitle.trim()) {
        setProjectTitle(data.structured.projectTitle);
      }
      const descParts: string[] = [];
      if (data.structured?.projectScope) descParts.push(data.structured.projectScope);
      if (data.structured?.quantities?.length) {
        descParts.push(
          "Quantities: " +
          data.structured.quantities.map((q: any) => `${q.item}: ${q.quantity} ${q.unit}`).join(", ")
        );
      }
      if (descParts.length > 0) {
        setProjectDescription((prev) => (prev.trim() ? prev + "\n\n" + descParts.join("\n") : descParts.join("\n")));
      } else if (data.extractedText) {
        setProjectDescription((prev) => (prev.trim() ? prev + "\n\n" + data.extractedText.slice(0, 800) : data.extractedText.slice(0, 800)));
      }
      if (data.structured?.tradeHints?.length && selectedTrades.length === 0) {
        const hints = data.structured.tradeHints as string[];
        setSelectedTrades((prev) => [...new Set([...prev, ...hints.filter((h) => allTrades.some((t) => t.key === h))])]);
      }
    } catch (err: any) {
      setPdfError(err.message ?? "PDF upload failed");
      setPdfFileName(null);
    } finally {
      setPdfUploading(false);
    }
  }, [projectTitle, allTrades, selectedTrades]);

  const generateMutation = useMutation({
    mutationFn: () =>
      apiRequest("POST", "/api/tenant/devis/generate", {
        countryCode: country,
        city: city.trim() || undefined,
        language,
        qualityLevel: quality,
        plan,
        projectTitle: projectTitle.trim() || undefined,
        projectDescription,
        measurements: measurements.trim() || undefined,
        timeline: timeline.trim() || undefined,
        marginPct: Number(marginPct),
        tradeTypes: selectedTrades,
        vatRateOverride: vatOverride ? Number(vatOverride) : undefined,
      }),
    onSuccess: async (res) => {
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/devis"] });
      setGeneratedId(data.id);
    },
    onError: (e: any) => {
      toast({ title: "Generation failed", description: e.message, variant: "destructive" });
      setStep(3);
    },
  });

  const toggleTrade = (key: string) => {
    setSelectedTrades((prev) =>
      prev.includes(key) ? prev.filter((t) => t !== key) : [...prev, key]
    );
  };

  const parentTrades = useMemo(() => allTrades.filter((t) => !t.parentKey), [allTrades]);

  const tradesByParent = useMemo(() => {
    const map: Record<string, Trade[]> = {};
    allTrades.filter((t) => !!t.parentKey).forEach((t) => {
      const pk = t.parentKey!;
      if (!map[pk]) map[pk] = [];
      map[pk].push(t);
    });
    return map;
  }, [allTrades]);

  const searchQuery = tradeSearch.trim().toLowerCase();

  const filteredParentTrades = useMemo(() => {
    if (!searchQuery) return parentTrades;
    return parentTrades.filter((t) =>
      t.label.toLowerCase().includes(searchQuery) ||
      t.description.toLowerCase().includes(searchQuery)
    );
  }, [parentTrades, searchQuery]);

  const filteredTradesByParent = useMemo(() => {
    if (!searchQuery) return tradesByParent;
    const map: Record<string, Trade[]> = {};
    Object.entries(tradesByParent).forEach(([pk, children]) => {
      const filtered = children.filter((t) =>
        t.label.toLowerCase().includes(searchQuery) ||
        t.description.toLowerCase().includes(searchQuery)
      );
      if (filtered.length > 0) map[pk] = filtered;
    });
    return map;
  }, [tradesByParent, searchQuery]);

  const filteredParentsWithResults = useMemo(() => {
    if (!searchQuery) return parentTrades;
    return parentTrades.filter((p) =>
      filteredParentTrades.some((t) => t.key === p.key) ||
      (filteredTradesByParent[p.key]?.length ?? 0) > 0
    );
  }, [parentTrades, filteredParentTrades, filteredTradesByParent, searchQuery]);

  const canNext1 = country.length === 2 && !!language;
  const canNext3 = projectDescription.trim().length >= 20;

  const handleGenerateClick = useCallback(() => {
    console.debug("[DevisBuilder] Generate clicked — valid:", canNext3, "pending:", generateMutation.isPending);
    if (generateMutation.isPending) return;
    if (!canNext3) {
      setShowDescError(true);
      descriptionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      descriptionRef.current?.focus();
      return;
    }
    setShowDescError(false);
    setStep(4);
    generateMutation.mutate();
  }, [canNext3, generateMutation]);

  const stepDetails = [
    { label: "Country", value: selectedCountryProfile?.name ?? country },
    { label: "City", value: city || "Not specified" },
    { label: "Language", value: language },
    { label: "Quality", value: quality },
    { label: "Plan", value: plan.charAt(0).toUpperCase() + plan.slice(1) },
    { label: "VAT", value: vatOverride ? vatOverride + "%" : "Country default" },
    { label: "Trades", value: selectedTrades.length === 0 ? "All applicable" : selectedTrades.length + " selected" },
    { label: "Margin", value: marginPct + "%" },
  ];

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-teal-500/10">
            <Hammer className="h-5 w-5 text-teal-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Devis Builder</h1>
            <p className="text-sm text-muted-foreground">AI-powered construction estimator</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div
            data-testid="badge-pricing-context"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800/60 border border-white/10 text-[11px] font-mono"
          >
            <span className="text-slate-400">Pricing:</span>
            <span className="text-teal-300 font-semibold">{country}</span>
            <span className="text-slate-600">/</span>
            <span className="text-teal-300 font-semibold">
              {ratePreview?.currency ?? selectedCountryProfile?.currency ?? "?"}
            </span>
            <span className="text-slate-600">—</span>
            <span className={ratePreview ? "text-emerald-400" : "text-slate-500"}>
              {ratesLoading ? "loading…" : ratePreview ? "loaded" : "pending"}
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate("/devis-settings")}
            data-testid="button-builder-settings"
          >
            <Settings className="h-4 w-4 mr-1" />
            Settings
          </Button>
        </div>
      </div>

      {companyProfile !== undefined && !companyProfile?.companyName && (
        <div
          data-testid="banner-missing-company-profile"
          className="flex items-center gap-3 px-4 py-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-sm"
        >
          <Settings className="w-4 h-4 shrink-0" />
          <span>
            Your PDFs won't include company branding.{" "}
            <Link to="/company-profile" className="underline font-medium hover:text-amber-500">
              Set up your Company Profile
            </Link>{" "}
            to add your name, address, and tax ID to every document.
          </span>
        </div>
      )}

      <div className="flex items-center gap-0">
        {STEPS.map((s, i) => {
          const Icon = s.icon;
          const isActive = step === s.id;
          const isDone = step > s.id || generatedId !== null;
          return (
            <div key={s.id} className="flex items-center flex-1">
              <div className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-colors ${
                isActive ? "bg-teal-500/20 text-teal-400" :
                isDone ? "text-teal-500/60" : "text-muted-foreground"
              }`}>
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                  isDone ? "bg-teal-500 text-white" : isActive ? "bg-teal-500/30 text-teal-300" : "bg-muted text-muted-foreground"
                }`}>
                  {isDone ? <Check className="h-3 w-3" /> : s.id}
                </div>
                <span className="text-sm font-medium hidden sm:block">{s.title}</span>
              </div>
              {i < STEPS.length - 1 && <ChevronRight className="h-4 w-4 text-muted-foreground/40 flex-shrink-0" />}
            </div>
          );
        })}
      </div>

      {step === 1 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-teal-400" />
              Location & Standards
            </CardTitle>
            <CardDescription>Set the country and city to calibrate pricing</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Country *</Label>
                <Select value={country} onValueChange={setCountry}>
                  <SelectTrigger data-testid="select-builder-country">
                    <SelectValue placeholder="Select country" />
                  </SelectTrigger>
                  <SelectContent>
                    {countries.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.name} ({c.code}) — {c.currency} · VAT {c.vatRate}%
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>City <span className="text-muted-foreground text-xs">(optional — enables city multiplier)</span></Label>
                <Input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  data-testid="input-builder-city"
                  placeholder="e.g. Paris, Zurich, Madrid…"
                />
              </div>

              <div className="space-y-2">
                <Label>Language *</Label>
                <Select value={language} onValueChange={setLanguage}>
                  <SelectTrigger data-testid="select-builder-language">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(selectedCountryProfile?.languages ?? ["FR"]).map((l) => (
                      <SelectItem key={l} value={l}>{l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Quality Level *</Label>
                <Select value={quality} onValueChange={(v: any) => setQuality(v)}>
                  <SelectTrigger data-testid="select-builder-quality">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="standard">Standard</SelectItem>
                    <SelectItem value="premium">Premium (+20–50% materials)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>VAT Rate Override <span className="text-muted-foreground text-xs">(optional)</span></Label>
                <Input
                  value={vatOverride}
                  onChange={(e) => setVatOverride(e.target.value)}
                  data-testid="input-builder-vat"
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  placeholder={selectedCountryProfile ? String(selectedCountryProfile.vatRate) : "20"}
                />
                <p className="text-xs text-muted-foreground">Leave as country default or enter reduced rate for renovation</p>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={() => setStep(2)}
                disabled={!canNext1}
                data-testid="button-step1-next"
              >
                Next: Select Trades
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <div className="space-y-4">
          {!settingsLoading && !settings && (
            <button
              onClick={() => navigate("/devis-settings")}
              data-testid="badge-devis-not-configured"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-[11px] font-medium text-amber-400 hover:bg-amber-500/20 transition-colors cursor-pointer"
            >
              <Settings className="w-3 h-3" />
              <span>Devis not configured — using FR defaults</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
          <Card>
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-teal-400" />
                    Select Trades
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Choose the trades involved. Leave all unchecked to let the AI determine them from your description.
                  </CardDescription>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdvancedTrades((v) => !v)}
                  className="shrink-0 flex items-center gap-1.5 text-xs text-muted-foreground border border-border rounded-md px-2.5 py-1.5 hover:bg-accent transition-colors"
                  data-testid="toggle-advanced-trades"
                >
                  {showAdvancedTrades ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  {showAdvancedTrades ? "Simple view" : "Advanced trades"}
                </button>
              </div>
            </CardHeader>
            <CardContent>
              {/* Search box */}
              <div className="relative mb-4">
                <Input
                  placeholder="Search trades… (e.g. waterproof, LED, screed)"
                  value={tradeSearch}
                  onChange={(e) => setTradeSearch(e.target.value)}
                  className="pl-8 h-8 text-sm"
                  data-testid="input-trade-search"
                />
                <svg className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                {tradeSearch && (
                  <button type="button" onClick={() => setTradeSearch("")} className="absolute right-2 top-1.5 text-muted-foreground hover:text-foreground" data-testid="button-clear-search">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {/* Trade card renderer — defined inline so it can close over memoized state */}
              {((): React.ReactNode => {
                const renderCard = (trade: Trade) => {
                  const isSelected = selectedTrades.includes(trade.key);
                  const preview = ratePreview?.rates?.[trade.key] ?? null;
                  const notPriced = !!ratePreview && !ratesLoading && !preview;
                  const displayedRate = preview?.totalRate ?? null;
                  const isSubTrade = !!trade.parentKey;
                  return (
                    <div
                      key={`card-${trade.key}`}
                      className={`flex items-start gap-3 p-3 rounded-lg border transition-colors ${
                        notPriced
                          ? "opacity-40 cursor-not-allowed border-border"
                          : isSelected
                          ? "border-teal-500/50 bg-teal-500/5 cursor-pointer"
                          : isSubTrade
                          ? "border-border/50 hover:border-teal-500/30 cursor-pointer bg-muted/20"
                          : "border-border hover:border-teal-500/30 cursor-pointer"
                      }`}
                      onClick={() => !notPriced && toggleTrade(trade.key)}
                      data-testid={`card-trade-${trade.key}`}
                    >
                      {/* stop-propagation wrapper prevents the div's onClick from firing a second time when the checkbox is clicked */}
                      <span onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          disabled={notPriced}
                          onCheckedChange={() => !notPriced && toggleTrade(trade.key)}
                          data-testid={`checkbox-trade-${trade.key}`}
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-medium ${isSubTrade ? "text-muted-foreground" : ""}`}>{trade.label}</p>
                        <p className="text-xs text-muted-foreground/70 truncate">{trade.description}</p>
                        {ratesLoading ? (
                          <Skeleton className="h-3 w-24 mt-1 rounded" data-testid={`skeleton-rate-${trade.key}`} />
                        ) : notPriced ? (
                          <p className="text-xs text-amber-500/70 mt-0.5" data-testid={`text-notpriced-${trade.key}`}>
                            Not priced for this country
                          </p>
                        ) : displayedRate !== null ? (
                          <p className="text-xs text-teal-400 mt-0.5" data-testid={`text-rate-${trade.key}`}>
                            ~{Math.round(displayedRate)} {ratePreview!.currency}/{trade.unit}
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground/40 mt-0.5">—</p>
                        )}
                      </div>
                    </div>
                  );
                };

                const noResults = searchQuery && filteredParentsWithResults.length === 0 && filteredParentTrades.length === 0;

                if (noResults) {
                  return (
                    <p className="text-sm text-muted-foreground py-6 text-center" data-testid="text-no-trades-found">
                      No trades found for "<span className="text-foreground">{tradeSearch}</span>"
                    </p>
                  );
                }

                if (!showAdvancedTrades) {
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {filteredParentTrades.map(renderCard)}
                    </div>
                  );
                }

                return (
                  <div className="space-y-5">
                    {filteredParentsWithResults.map((parent) => {
                      const allChildren = tradesByParent[parent.key] ?? [];
                      const children = filteredTradesByParent[parent.key] ?? (searchQuery ? [] : allChildren);
                      const showParent = !searchQuery || filteredParentTrades.some((t) => t.key === parent.key);
                      return (
                        <div key={`group-${parent.key}`}>
                          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1">
                            {parent.label}
                            <span className="text-[10px] font-normal text-muted-foreground/50">
                              {searchQuery ? `${children.length} match${children.length !== 1 ? "es" : ""}` : `${allChildren.length} sub-trades`}
                            </span>
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {showParent && renderCard(parent)}
                            {children.map(renderCard)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {selectedTrades.length === 0 && (
                <p className="text-sm text-amber-400 mt-3 flex items-center gap-1">
                  No trades selected — AI will infer all relevant trades from your project description.
                </p>
              )}

              {/* Stages panel for selected trades */}
              {selectedTrades.length > 0 && (() => {
                const withStages = allTrades.filter(
                  (t) => selectedTrades.includes(t.key) && (t.stages?.length ?? 0) > 0
                );
                if (!withStages.length) return null;
                return (
                  <div className="mt-5 border border-border/50 rounded-lg overflow-hidden" data-testid="stages-panel">
                    <div className="bg-muted/40 px-4 py-2.5 flex items-center gap-2">
                      <ListChecks className="h-4 w-4 text-teal-400" />
                      <p className="text-sm font-medium">Work Stages</p>
                      <span className="text-xs text-muted-foreground">for {withStages.length} selected trade(s)</span>
                    </div>
                    <div className="divide-y divide-border/30">
                      {withStages.map((trade) => (
                        <div key={trade.key}>
                          <button
                            type="button"
                            className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-muted/20 transition-colors text-left"
                            onClick={() => setExpandedStages((v) => v === trade.key ? null : trade.key)}
                            data-testid={`toggle-stages-${trade.key}`}
                          >
                            <span className="text-sm font-medium">{trade.label}</span>
                            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              {trade.stages!.length} stages
                              {expandedStages === trade.key ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                            </span>
                          </button>
                          {expandedStages === trade.key && (
                            <ol className="px-4 pb-3 space-y-3">
                              {trade.stages!.map((stage, i) => (
                                <li key={stage.id} className="flex gap-3" data-testid={`stage-item-${stage.id}`}>
                                  <span className="shrink-0 w-5 h-5 rounded-full bg-teal-500/10 text-teal-400 text-[10px] font-bold flex items-center justify-center mt-0.5">
                                    {i + 1}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-sm font-medium text-foreground">{stage.title}</p>
                                    <p className="text-xs text-muted-foreground mt-0.5">{stage.description}</p>
                                    {stage.notes && (
                                      <p className="text-xs text-slate-500 italic mt-1">📌 {stage.notes}</p>
                                    )}
                                    {stage.qualityChecks && stage.qualityChecks.length > 0 && (
                                      <ul className="mt-1.5 space-y-0.5">
                                        {stage.qualityChecks.map((qc, qi) => (
                                          <li key={qi} className="text-[11px] text-teal-600 flex items-start gap-1">
                                            <span className="shrink-0 mt-0.5">✓</span> {qc}
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <p className="text-[10px] text-slate-600 mt-3" data-testid="debug-rate-context">
                Selected: {selectedTrades.length} ({selectedTrades.slice(0, 5).join(", ") || "none"}) · Country: {country || "—"} · Currency: {ratePreview?.currency ?? "…"} · Preview: {ratesLoading ? "loading…" : ratePreview ? "loaded ✓" : "pending"}
              </p>
            </CardContent>
          </Card>

          {ratesLoading && (
            <Card>
              <CardContent className="py-6 flex items-center justify-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading adjusted rates…
              </CardContent>
            </Card>
          )}

          {ratePreview && !ratesLoading && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm text-muted-foreground">
                  Adjusted Rate Preview — {ratePreview.country}{ratePreview.city ? " / " + ratePreview.city : ""} — {quality}
                  <span className="ml-2 text-xs">
                    (city ×{ratePreview.cityMultiplier.toFixed(2)}, labor ×{ratePreview.laborMultiplier.toFixed(2)}, mat ×{ratePreview.materialMultiplier.toFixed(2)})
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Trade</TableHead>
                      <TableHead>Unit</TableHead>
                      <TableHead className="text-right">Labor ({ratePreview.currency})</TableHead>
                      <TableHead className="text-right">Materials ({ratePreview.currency})</TableHead>
                      <TableHead className="text-right">Total ({ratePreview.currency})</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {Object.entries(ratePreview.rates).map(([key, rate]) => (
                      <TableRow key={key} data-testid={`row-rate-${key}`}>
                        <TableCell className="font-medium">{rate.label}</TableCell>
                        <TableCell className="text-muted-foreground">/{rate.unit}</TableCell>
                        <TableCell className="text-right">{rate.laborRate.toFixed(2)}</TableCell>
                        <TableCell className="text-right">{rate.materialRate.toFixed(2)}</TableCell>
                        <TableCell className="text-right font-semibold text-teal-400">{rate.totalRate.toFixed(2)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          <div className="flex justify-between">
            <Button variant="outline" onClick={() => setStep(1)} data-testid="button-step2-back">
              <ChevronLeft className="h-4 w-4 mr-1" />
              Back
            </Button>
            <Button onClick={() => setStep(3)} data-testid="button-step2-next">
              Next: Project Details
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-teal-400" />
              Project Details
            </CardTitle>
            <CardDescription>Describe the project in detail for an accurate estimate</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* PDF Upload Section */}
            <div className="rounded-lg border border-dashed border-muted-foreground/30 p-4 space-y-2 bg-muted/20">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Upload className="h-4 w-4 text-teal-400" />
                  <span className="text-sm font-medium">Upload Offer PDF</span>
                  <span className="text-xs text-muted-foreground">(optional — AI will extract project details)</span>
                </div>
                {pdfFileName && (
                  <button
                    type="button"
                    className="text-xs text-muted-foreground hover:text-destructive flex items-center gap-1"
                    onClick={() => { setPdfFileName(null); setPdfError(null); if (pdfInputRef.current) pdfInputRef.current.value = ""; }}
                    data-testid="button-clear-pdf"
                  >
                    <X className="h-3 w-3" /> Clear
                  </button>
                )}
              </div>
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                data-testid="input-pdf-upload"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handlePdfUpload(file);
                }}
              />
              {pdfFileName ? (
                <div className="flex items-center gap-2 text-sm text-teal-400">
                  <FileText className="h-4 w-4" />
                  <span className="truncate max-w-xs">{pdfFileName}</span>
                  {pdfUploading && <Loader2 className="h-3 w-3 animate-spin ml-auto" />}
                  {!pdfUploading && <Check className="h-3 w-3 text-teal-400 ml-auto" />}
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => pdfInputRef.current?.click()}
                  disabled={pdfUploading}
                  className="w-full text-muted-foreground border-dashed"
                  data-testid="button-upload-pdf"
                >
                  {pdfUploading ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Parsing PDF…</>
                  ) : (
                    <><Upload className="h-4 w-4 mr-2" />Choose PDF file</>
                  )}
                </Button>
              )}
              {pdfError && (
                <p className="text-xs text-destructive" data-testid="error-pdf-upload">{pdfError}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Project Title <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <Input
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                data-testid="input-builder-title"
                placeholder="e.g. Kitchen renovation — Apartment Paris 15e"
              />
            </div>

            <div className="space-y-2">
              <Label>Project Description * <span className="text-muted-foreground text-xs">(min 20 chars)</span></Label>
              <Textarea
                ref={descriptionRef}
                value={projectDescription}
                onChange={(e) => {
                  setProjectDescription(e.target.value);
                  if (showDescError && e.target.value.trim().length >= 20) setShowDescError(false);
                }}
                data-testid="textarea-builder-description"
                rows={5}
                placeholder="Describe all the work to be done in as much detail as possible: surfaces, materials, existing conditions, special requirements…"
                className={showDescError && !canNext3 ? "border-destructive focus-visible:ring-destructive" : ""}
              />
              <div className="flex items-center justify-between">
                <p className={`text-xs ${showDescError && !canNext3 ? "text-destructive font-medium" : "text-muted-foreground"}`}>
                  {projectDescription.trim().length} / 20 chars minimum
                  {!canNext3 && ` — add ${20 - projectDescription.trim().length} more character${20 - projectDescription.trim().length === 1 ? "" : "s"}`}
                </p>
                {canNext3 && <p className="text-xs text-teal-500">✓ Description ready</p>}
              </div>
              {showDescError && !canNext3 && (
                <p className="text-xs text-destructive" data-testid="error-desc-short">
                  Please write at least 20 characters so the AI can generate an accurate estimate.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Measurements / Quantities <span className="text-muted-foreground text-xs">(optional)</span></Label>
                <Textarea
                  value={measurements}
                  onChange={(e) => setMeasurements(e.target.value)}
                  data-testid="textarea-builder-measurements"
                  rows={3}
                  placeholder="e.g. Total 65m2, living room 25m2, 2 bedrooms 12m2+10m2, ceiling height 2.7m"
                />
              </div>

              <div className="space-y-2">
                <Label>Timeline <span className="text-muted-foreground text-xs">(optional)</span></Label>
                <Textarea
                  value={timeline}
                  onChange={(e) => setTimeline(e.target.value)}
                  data-testid="textarea-builder-timeline"
                  rows={3}
                  placeholder="e.g. 6 weeks starting April 2026"
                />
              </div>
            </div>

            <div className="space-y-2 max-w-xs">
              <Label>Contractor Margin (%)</Label>
              <Input
                value={marginPct}
                onChange={(e) => setMarginPct(e.target.value)}
                data-testid="input-builder-margin"
                type="number"
                step="0.5"
                min={0}
                max={100}
              />
              <p className="text-xs text-muted-foreground">Applied on top of adjusted base rates in the final estimate</p>
            </div>

            {/* Plan Selector */}
            <div className="space-y-2">
              <Label>Service Plan</Label>
              <p className="text-xs text-muted-foreground">Choose the quality / price tier for this estimate. Uses your company pricing if set, otherwise market rates.</p>
              <div className="grid grid-cols-3 gap-2" data-testid="plan-selector">
                <button
                  type="button"
                  onClick={() => setPlan("cheap")}
                  data-testid="button-plan-cheap"
                  className={`rounded-lg border p-3 text-left transition-all ${plan === "cheap" ? "border-blue-500/60 bg-blue-500/10" : "border-border hover:border-muted-foreground/40"}`}
                >
                  <div className={`text-sm font-semibold ${plan === "cheap" ? "text-blue-400" : "text-foreground"}`}>Cheap</div>
                  <div className="text-xs text-muted-foreground">Budget-friendly</div>
                </button>
                <button
                  type="button"
                  onClick={() => setPlan("standard")}
                  data-testid="button-plan-standard"
                  className={`rounded-lg border p-3 text-left transition-all ${plan === "standard" ? "border-teal-500/60 bg-teal-500/10" : "border-border hover:border-muted-foreground/40"}`}
                >
                  <div className={`text-sm font-semibold ${plan === "standard" ? "text-teal-400" : "text-foreground"}`}>Standard</div>
                  <div className="text-xs text-muted-foreground">Mid-range</div>
                </button>
                <button
                  type="button"
                  onClick={() => setPlan("pro")}
                  data-testid="button-plan-pro"
                  className={`rounded-lg border p-3 text-left transition-all ${plan === "pro" ? "border-amber-500/60 bg-amber-500/10" : "border-border hover:border-muted-foreground/40"}`}
                >
                  <div className={`text-sm font-semibold ${plan === "pro" ? "text-amber-400" : "text-foreground"}`}>Pro</div>
                  <div className="text-xs text-muted-foreground">Premium quality</div>
                </button>
              </div>
            </div>

            <Separator />

            <div className="bg-muted/30 rounded-lg p-4 space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Estimate Summary</p>
              <div className="grid grid-cols-2 gap-x-8 gap-y-1">
                {stepDetails.map((d) => (
                  <div key={d.label} className="flex justify-between text-xs">
                    <span className="text-muted-foreground">{d.label}</span>
                    <span className="font-medium">{d.value}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {!canNext3 && (
                <p className="text-xs text-amber-500 text-right" data-testid="hint-generate-blocked">
                  Add {20 - projectDescription.trim().length} more character{20 - projectDescription.trim().length === 1 ? "" : "s"} to the description to continue
                </p>
              )}
              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setStep(2)} data-testid="button-step3-back">
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Back
                </Button>
                <Button
                  onClick={handleGenerateClick}
                  disabled={generateMutation.isPending}
                  data-testid="button-generate-estimate"
                  className={`${canNext3 ? "bg-teal-600 hover:bg-teal-700" : "bg-muted text-muted-foreground border border-border hover:bg-amber-500/10 hover:text-amber-500 hover:border-amber-500/30"} transition-colors`}
                  aria-label={canNext3 ? "Generate Estimate" : `Generate Estimate — add ${20 - projectDescription.trim().length} more characters to description first`}
                >
                  {generateMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 mr-2" />
                      Generate Estimate
                    </>
                  )}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 4 && (
        <Card>
          <CardContent className="py-12">
            {generateMutation.isPending && (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="relative">
                  <div className="w-16 h-16 rounded-full bg-teal-500/20 flex items-center justify-center">
                    <Sparkles className="h-8 w-8 text-teal-400" />
                  </div>
                  <div className="absolute inset-0 rounded-full border-2 border-teal-500/40 animate-ping" />
                </div>
                <div>
                  <p className="text-lg font-semibold">Generating Your Estimate…</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    AI is analysing your project and applying {country} pricing with {marginPct}% margin.
                    This takes 15–30 seconds.
                  </p>
                </div>
                <Loader2 className="h-5 w-5 text-teal-400 animate-spin" />
              </div>
            )}

            {generatedId && !generateMutation.isPending && (
              <div className="flex flex-col items-center gap-5 text-center">
                <div className="w-16 h-16 rounded-full bg-teal-500/20 flex items-center justify-center">
                  <Check className="h-8 w-8 text-teal-500" />
                </div>
                <div>
                  <p className="text-lg font-semibold">Estimate Generated!</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Your construction estimate is ready to review, edit, and download as PDF.
                  </p>
                </div>
                <div className="flex gap-3">
                  <Button
                    onClick={() => navigate("/devis")}
                    data-testid="button-view-estimates"
                  >
                    <ArrowRight className="h-4 w-4 mr-2" />
                    View All Estimates
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setStep(1);
                      setProjectTitle("");
                      setProjectDescription("");
                      setMeasurements("");
                      setTimeline("");
                      setSelectedTrades([]);
                      setGeneratedId(null);
                    }}
                    data-testid="button-new-estimate"
                  >
                    New Estimate
                  </Button>
                </div>
              </div>
            )}

            {generateMutation.isError && !generateMutation.isPending && (
              <div className="flex flex-col items-center gap-4 text-center">
                <p className="text-destructive font-semibold">Generation failed</p>
                <Button variant="outline" onClick={() => setStep(3)} data-testid="button-retry">
                  Go Back & Retry
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
