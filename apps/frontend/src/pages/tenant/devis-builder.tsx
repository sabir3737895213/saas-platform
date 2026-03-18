import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "react-i18next";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Hammer, ChevronRight, ChevronLeft, Check, Loader2,
  MapPin, FileText, Sparkles, ArrowRight, Settings, Upload, X, User,
} from "lucide-react";

interface Country { code: string; name: string; currency: string; vatRate: number; languages: string[] }
interface DevisSettings { country: string; city: string | null; defaultMarginPct: number; vatRateDefault: number; locale: string; niche?: string | null }
interface CustomTrade { key: string; label: string; unit: string; group: string; cheap: number; standard: number; pro: number }
interface CompanyPricing { enabledTrades: string[]; priceBook: Record<string, any>; customTrades: CustomTrade[] }
interface RatePreview {
  country: string; city: string | null; currency: string; vatRate: number;
  cityMultiplier: number; laborMultiplier: number; materialMultiplier: number;
  rates: Record<string, { label: string; unit: string; laborRate: number; materialRate: number; totalRate: number }>;
}

const LANGUAGE_LABELS: Record<string, string> = {
  FR: "French", DE: "German", IT: "Italian", NL: "Dutch",
  ES: "Spanish", PT: "Portuguese", AR: "Arabic", PL: "Polish", EN: "English",
};

export default function DevisBuilderPage() {
  const { t } = useTranslation();

  const STEPS = [
    { id: 1, title: t("devisBuilder.stepLocation"), icon: MapPin },
    { id: 2, title: t("devisBuilder.stepProject"),  icon: FileText },
    { id: 3, title: t("devisBuilder.stepGenerate"), icon: Sparkles },
  ];
  const navigate = useNavigate();
  const { toast } = useToast();
  const [step, setStep] = useState(1);

  const [country, setCountry] = useState("FR");
  const [city, setCity] = useState("");
  const [language, setLanguage] = useState("FR");
  const [quality, setQuality] = useState<"standard" | "premium">("standard");
  const [vatOverride, setVatOverride] = useState<string>("");

  const [selectedTrades, setSelectedTrades] = useState<string[]>([]);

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
  const [selectedCustomTradeKeys, setSelectedCustomTradeKeys] = useState<string[]>([]);

  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedCustomerLabel, setSelectedCustomerLabel] = useState<string | null>(null);
  const [customerSearch, setCustomerSearch] = useState("");
  const [debouncedCustomerSearch, setDebouncedCustomerSearch] = useState("");
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const customerDropdownRef = useRef<HTMLDivElement>(null);

  const { data: countries = [], isLoading: countriesLoading } = useQuery<Country[]>({ queryKey: ["/api/tenant/devis/countries"] });
  const { data: settings, isLoading: settingsLoading } = useQuery<DevisSettings | null>({ queryKey: ["/api/tenant/devis-settings"] });
  const { data: companyProfile } = useQuery<{ companyName?: string | null }>({ queryKey: ["/api/tenant/devis-settings/company-profile"] });
  const { data: companyPricing } = useQuery<CompanyPricing>({ queryKey: ["/api/tenant/devis-settings/company-pricing"] });
  const allCustomTrades = companyPricing?.customTrades ?? [];

  // Customer search debounce
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedCustomerSearch(customerSearch), 300);
    return () => clearTimeout(timer);
  }, [customerSearch]);

  // Outside-click to close customer dropdown
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (customerDropdownRef.current && !customerDropdownRef.current.contains(e.target as Node)) {
        setCustomerDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  interface CustomerOption { id: string; name: string | null; companyName: string | null; phone: string; city: string | null }
  const { data: customerPage } = useQuery<{ data: CustomerOption[]; total: number; pages: number }>({
    queryKey: ["/api/tenant/customers/combobox", debouncedCustomerSearch],
    queryFn: async () => {
      const params = new URLSearchParams({ search: debouncedCustomerSearch, limit: "15" });
      const res = await apiRequest("GET", `/api/tenant/customers?${params}`);
      return res.json();
    },
    enabled: customerDropdownOpen,
  });
  const customerOptions = customerPage?.data ?? [];

  useEffect(() => {
    if (settings) {
      if (settings.country) setCountry(settings.country);
      if (settings.city) setCity(settings.city);
      if (settings.defaultMarginPct) setMarginPct(String(settings.defaultMarginPct));
    }
  }, [settings]);

  // Auto-select all custom trades when first loaded
  useEffect(() => {
    if (allCustomTrades.length > 0 && selectedCustomTradeKeys.length === 0) {
      setSelectedCustomTradeKeys(allCustomTrades.map((ct) => ct.key));
    }
  }, [allCustomTrades]);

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
        setSelectedTrades(data.structured.tradeHints as string[]);
      }
    } catch (err: any) {
      setPdfError(err.message ?? "PDF upload failed");
      setPdfFileName(null);
    } finally {
      setPdfUploading(false);
    }
  }, [projectTitle, selectedTrades]);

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
        selectedCustomTradeKeys,
        customerId: selectedCustomerId ?? undefined,
      }),
    onSuccess: async (res) => {
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/devis"] });
      setGeneratedId(data.id);
    },
    onError: (e: any) => {
      toast({ title: "Generation failed", description: e.message, variant: "destructive" });
      setStep(2);
    },
  });

  const canNext1 = country.length === 2 && !!language;
  const canNext3 = projectDescription.trim().length >= 20;
  const canSelectTrades = allCustomTrades.length === 0 || selectedCustomTradeKeys.length > 0;

  const handleGenerateClick = useCallback(() => {
    console.debug("[DevisBuilder] Generate clicked — valid:", canNext3, "trades:", canSelectTrades, "pending:", generateMutation.isPending);
    if (generateMutation.isPending) return;
    if (!canNext3) {
      setShowDescError(true);
      descriptionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      descriptionRef.current?.focus();
      return;
    }
    if (!canSelectTrades) return;
    setShowDescError(false);
    setStep(3);
    generateMutation.mutate();
  }, [canNext3, canSelectTrades, generateMutation]);

  const stepDetails = [
    ...(selectedCustomerLabel ? [{ label: "Customer", value: selectedCustomerLabel }] : []),
    { label: "Country", value: selectedCountryProfile?.name ?? country },
    { label: "City", value: city || "Not specified" },
    { label: "Language", value: LANGUAGE_LABELS[language] ?? language },
    { label: "Quality", value: quality },
    { label: "Plan", value: plan.charAt(0).toUpperCase() + plan.slice(1) },
    { label: "VAT", value: vatOverride ? vatOverride + "%" : "Country default" },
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
            <h1 className="text-2xl font-bold">{t("devisBuilder.title")}</h1>
            <p className="text-sm text-muted-foreground">{t("devisBuilder.subtitle")}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {settings?.niche && settings.niche !== "construction" && (
            <div
              data-testid="badge-niche-context"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-500/10 border border-teal-500/30 text-[11px] font-medium text-teal-400 capitalize"
            >
              {settings.niche}
            </div>
          )}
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
            {t("devisBuilder.settings")}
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
              {t("devisBuilder.step1Title")}
            </CardTitle>
            <CardDescription>{t("devisBuilder.step1Desc")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Customer Selector */}
            <div className="space-y-2">
              <Label>
                Customer <span className="text-muted-foreground text-xs font-normal">(optional — links estimate to a contact)</span>
              </Label>
              {selectedCustomerId && selectedCustomerLabel ? (
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-md border border-teal-500/40 bg-teal-500/5">
                  <User className="h-4 w-4 text-teal-400 flex-shrink-0" />
                  <span className="text-sm flex-1 truncate" data-testid="text-selected-customer">{selectedCustomerLabel}</span>
                  <button
                    type="button"
                    onClick={() => { setSelectedCustomerId(null); setSelectedCustomerLabel(null); setCustomerSearch(""); }}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                    data-testid="button-clear-customer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="relative" ref={customerDropdownRef}>
                  <Input
                    value={customerSearch}
                    onChange={(e) => { setCustomerSearch(e.target.value); setCustomerDropdownOpen(true); }}
                    onFocus={() => setCustomerDropdownOpen(true)}
                    placeholder="Search by name, company or phone…"
                    data-testid="input-customer-search"
                  />
                  {customerDropdownOpen && customerOptions.length > 0 && (
                    <div className="absolute top-full left-0 right-0 z-50 mt-1 rounded-md border border-border bg-popover shadow-lg max-h-52 overflow-y-auto">
                      {customerOptions.map((c) => {
                        const label = [c.name, c.companyName].filter(Boolean).join(" — ") || c.phone;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            className="w-full px-3 py-2 text-left hover:bg-accent text-sm flex items-center gap-2"
                            data-testid={`customer-option-${c.id}`}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setSelectedCustomerId(c.id);
                              setSelectedCustomerLabel(label);
                              setCustomerDropdownOpen(false);
                              setCustomerSearch("");
                            }}
                          >
                            <User className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                            <span className="flex-1 truncate">{label}</span>
                            {c.city && <span className="text-muted-foreground text-xs ml-2 flex-shrink-0">{c.city}</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {customerDropdownOpen && debouncedCustomerSearch.length > 0 && customerOptions.length === 0 && (
                    <div className="absolute top-full left-0 right-0 z-50 mt-1 rounded-md border border-border bg-popover shadow-sm px-3 py-2 text-sm text-muted-foreground">
                      No customers found
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="border-t border-border/40 pt-1">
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium mb-4">Pricing & Location</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Country *</Label>
                {countriesLoading ? (
                  <Skeleton className="h-9 w-full rounded-md" data-testid="skeleton-country" />
                ) : (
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
                )}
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
                    {(selectedCountryProfile?.languages ?? ["FR", "EN", "DE", "ES", "IT", "PT", "NL", "AR", "PL"]).map((l) => (
                      <SelectItem key={l} value={l}>{LANGUAGE_LABELS[l] ?? l}</SelectItem>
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
                Next: Project Details
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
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

            {/* Custom Trades Selection */}
            {allCustomTrades.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <Label>Included Work Steps</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Select which services to include in this estimate. Unselected steps will be excluded.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="text-xs text-teal-400 hover:text-teal-300 transition-colors"
                    data-testid="button-toggle-all-custom-trades"
                    onClick={() =>
                      setSelectedCustomTradeKeys(
                        selectedCustomTradeKeys.length === allCustomTrades.length
                          ? []
                          : allCustomTrades.map((ct) => ct.key)
                      )
                    }
                  >
                    {selectedCustomTradeKeys.length === allCustomTrades.length ? "Deselect all" : "Select all"}
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" data-testid="custom-trades-selector">
                  {allCustomTrades.map((ct) => {
                    const selected = selectedCustomTradeKeys.includes(ct.key);
                    const rate = ct[plan] ?? ct.standard ?? 0;
                    return (
                      <button
                        key={ct.key}
                        type="button"
                        data-testid={`button-custom-trade-${ct.key}`}
                        onClick={() =>
                          setSelectedCustomTradeKeys((prev) =>
                            prev.includes(ct.key)
                              ? prev.filter((k) => k !== ct.key)
                              : [...prev, ct.key]
                          )
                        }
                        className={`rounded-lg border p-2.5 text-left transition-all ${
                          selected
                            ? "border-teal-500/60 bg-teal-500/10"
                            : "border-border bg-muted/20 opacity-50 hover:opacity-80 hover:border-muted-foreground/40"
                        }`}
                      >
                        <div className={`text-xs font-semibold truncate ${selected ? "text-teal-300" : "text-muted-foreground"}`}>
                          {ct.label}
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-0.5">
                          {rate > 0 ? `${rate} / ${ct.unit}` : ct.unit}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {selectedCustomTradeKeys.length === 0 && (
                  <p className="text-xs text-amber-500" data-testid="warning-no-custom-trades">
                    No work steps selected — the AI will use only standard base rates.
                  </p>
                )}
              </div>
            )}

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
                <Button variant="outline" onClick={() => setStep(1)} data-testid="button-step3-back">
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
                      {t("devisBuilder.generatingBtn")}
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 mr-2" />
                      {t("devisBuilder.generateBtn")}
                    </>
                  )}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 3 && (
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
                  <p className="text-lg font-semibold">{t("devisBuilder.generatingTitle")}</p>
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
                  <p className="text-lg font-semibold">{t("devisBuilder.generatedTitle")}</p>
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
                      setSelectedCustomTradeKeys([]);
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
                <Button variant="outline" onClick={() => setStep(2)} data-testid="button-retry">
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
