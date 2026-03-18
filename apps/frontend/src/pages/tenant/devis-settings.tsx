import { useEffect, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Settings, Save, HardHat, Info, Plus, Trash2, Wrench, Building2, Monitor, Truck, CalendarDays } from "lucide-react";

// ── Parent trades (12 canonical keys, static) ─────────────────────────────────
const PARENT_TRADES = [
  { key: "tiling",      label: "Tiling",         unit: "m2",   group: "interior"  },
  { key: "placo",       label: "Placo / Drywall", unit: "m2",   group: "interior"  },
  { key: "painting",    label: "Painting",        unit: "m2",   group: "interior"  },
  { key: "flooring",    label: "Flooring",        unit: "m2",   group: "interior"  },
  { key: "kitchen",     label: "Kitchen Install", unit: "unit", group: "interior"  },
  { key: "plumbing",    label: "Plumbing",        unit: "hour", group: "systems"   },
  { key: "electricity", label: "Electricity",     unit: "unit", group: "systems"   },
  { key: "masonry",     label: "Masonry",         unit: "m3",   group: "structure" },
  { key: "roofing",     label: "Roofing",         unit: "m2",   group: "structure" },
  { key: "carpentry",   label: "Carpentry",       unit: "hour", group: "structure" },
  { key: "insulation",  label: "Insulation",      unit: "m2",   group: "structure" },
  { key: "demolition",  label: "Demolition",      unit: "m2",   group: "structure" },
] as const;

const ALL_PARENT_KEYS = PARENT_TRADES.map((t) => t.key);

// ── Static service catalogs for non-construction niches ────────────────────
// Same structure as PARENT_TRADES so they render with the same toggle UI.
const NICHE_TRADE_CATALOGS: Partial<Record<string, { key: string; label: string; unit: string; group: string }[]>> = {
  digital: [
    { key: "digital_website",    label: "Site web",     unit: "project", group: "digital" },
    { key: "digital_seo",        label: "SEO",          unit: "month",   group: "digital" },
    { key: "digital_ads",        label: "Ads",          unit: "month",   group: "digital" },
    { key: "digital_social",     label: "Social media", unit: "month",   group: "digital" },
    { key: "digital_automation", label: "Automation",   unit: "project", group: "digital" },
  ],
  logistics: [
    { key: "logistics_local",    label: "Transport local",    unit: "unit",  group: "logistics" },
    { key: "logistics_national", label: "Transport national", unit: "km",    group: "logistics" },
    { key: "logistics_express",  label: "Express",            unit: "unit",  group: "logistics" },
    { key: "logistics_moving",   label: "Déménagement",       unit: "day",   group: "logistics" },
    { key: "logistics_storage",  label: "Stockage",           unit: "month", group: "logistics" },
  ],
  facility: [
    { key: "facility_office",    label: "Nettoyage bureaux", unit: "hour",  group: "facility" },
    { key: "facility_site",      label: "Fin chantier",      unit: "hour",  group: "facility" },
    { key: "facility_gardening", label: "Jardinage",         unit: "day",   group: "facility" },
    { key: "facility_disinfect", label: "Désinfection",      unit: "unit",  group: "facility" },
    { key: "facility_maint",     label: "Maintenance",       unit: "hour",  group: "facility" },
  ],
  event: [
    { key: "event_sound",        label: "Sonorisation", unit: "event", group: "event" },
    { key: "event_lighting",     label: "Éclairage",    unit: "event", group: "event" },
    { key: "event_furniture",    label: "Mobilier",     unit: "day",   group: "event" },
    { key: "event_decoration",   label: "Décoration",   unit: "event", group: "event" },
    { key: "event_capture",      label: "Captation",    unit: "event", group: "event" },
  ],
};

const GROUP_LABELS: Record<string, string> = {
  // Construction (original)
  interior:  "Interior",
  systems:   "Systems",
  structure: "Structure",
  // Non-construction niches
  services:  "Services",
  digital:   "Digital",
  logistics: "Logistics",
  facility:  "Facility",
  event:     "Event",
};

// ── Niche starter catalog seeds (unpriced CatalogService entries) ───────────
// Applied ONLY on explicit user request when catalog is empty.
// Construction never uses this — it has the static PARENT_TRADES above.
type PresetService = { key: string; label: string; unit: string; group: string };

const NICHE_PRESET_CATALOG: Partial<Record<string, PresetService[]>> = {
  digital: [
    { key: "tenant_website_setup",   label: "Website Setup",            unit: "project", group: "digital" },
    { key: "tenant_web_maintenance", label: "Website Maintenance",      unit: "month",   group: "digital" },
    { key: "tenant_seo",             label: "SEO Optimisation",         unit: "month",   group: "digital" },
    { key: "tenant_ads_management",  label: "Ads Management",           unit: "month",   group: "digital" },
    { key: "tenant_ui_design",       label: "UI / Graphic Design",      unit: "project", group: "digital" },
    { key: "tenant_content_writing", label: "Content Writing",          unit: "item",    group: "digital" },
    { key: "tenant_dev_hourly",      label: "Development (hourly)",     unit: "hour",    group: "digital" },
    { key: "tenant_consulting",      label: "IT Consulting",            unit: "hour",    group: "digital" },
  ],
  logistics: [
    { key: "tenant_local_delivery",  label: "Local Delivery",           unit: "unit",    group: "logistics" },
    { key: "tenant_long_haul",       label: "Long-Distance Transport",  unit: "km",      group: "logistics" },
    { key: "tenant_moving_help",     label: "Moving Assistance",        unit: "day",     group: "logistics" },
    { key: "tenant_loading",         label: "Loading / Unloading",      unit: "hour",    group: "logistics" },
    { key: "tenant_fleet_support",   label: "Fleet Support",            unit: "day",     group: "logistics" },
    { key: "tenant_storage",         label: "Temporary Storage",        unit: "month",   group: "logistics" },
    { key: "tenant_express",         label: "Express Delivery",         unit: "unit",    group: "logistics" },
  ],
  facility: [
    { key: "tenant_cleaning",        label: "Cleaning Service",         unit: "hour",    group: "facility" },
    { key: "tenant_inspection",      label: "Inspection Visit",         unit: "unit",    group: "facility" },
    { key: "tenant_repair_visit",    label: "Repair Visit",             unit: "hour",    group: "facility" },
    { key: "tenant_preventive_maint",label: "Preventive Maintenance",   unit: "month",   group: "facility" },
    { key: "tenant_technical_int",   label: "Technical Intervention",   unit: "hour",    group: "facility" },
    { key: "tenant_pest_control",    label: "Pest Control",             unit: "unit",    group: "facility" },
    { key: "tenant_landscaping",     label: "Landscaping",              unit: "day",     group: "facility" },
  ],
  event: [
    { key: "tenant_equipment_rental",label: "Equipment Rental",         unit: "day",     group: "event" },
    { key: "tenant_setup",           label: "Setup / Installation",     unit: "hour",    group: "event" },
    { key: "tenant_teardown",        label: "Teardown / Dismantling",   unit: "hour",    group: "event" },
    { key: "tenant_on_site_staff",   label: "On-Site Staffing",         unit: "day",     group: "event" },
    { key: "tenant_transport_event", label: "Event Transport",          unit: "unit",    group: "event" },
    { key: "tenant_tech_support",    label: "Technical Support",        unit: "hour",    group: "event" },
    { key: "tenant_event_design",    label: "Event Design / Decoration",unit: "project", group: "event" },
  ],
};

// ── Types ─────────────────────────────────────────────────────────────────────

const VALID_NICHES = ["construction", "digital", "logistics", "facility", "event"] as const;
type NicheKey = typeof VALID_NICHES[number];

const NICHE_META: Record<NicheKey, { label: string; icon: ReactNode; description: string }> = {
  construction: { label: "Construction",  icon: <Building2 className="h-5 w-5" />, description: "Building, civil engineering & renovation works" },
  digital:      { label: "Digital",       icon: <Monitor    className="h-5 w-5" />, description: "Software, web, IT services & consulting" },
  logistics:    { label: "Logistics",     icon: <Truck      className="h-5 w-5" />, description: "Transport, warehousing & supply-chain" },
  facility:     { label: "Facility",      icon: <Wrench     className="h-5 w-5" />, description: "Maintenance, cleaning & property services" },
  event:        { label: "Event",         icon: <CalendarDays className="h-5 w-5" />, description: "Events, entertainment & hospitality" },
};

interface DevisSettingsData {
  country: string;
  currency: string;
  locale: string;
  vatRateDefault: number;
  defaultMarginPct: number;
  laborIndexOverride: number | null;
  materialIndexOverride: number | null;
  region: string | null;
  city: string | null;
  paymentTermsText: string | null;
  niche: string;
}

interface Country { code: string; name: string; currency: string; vatRate: number; languages: string[] }

interface PriceBookEntry { cheap: number; standard: number; pro: number; unit: string }

interface CustomTrade {
  key: string; label: string; unit: string; group: string;
  cheap: number; standard: number; pro: number;
}

interface CatalogService {
  key: string; label: string; unit: string; group: string;
}

interface CompanyPricing {
  enabledTrades:   string[];
  priceBook:       Record<string, PriceBookEntry>;
  customTrades:    CustomTrade[];    // priced only
  catalogServices: CatalogService[]; // unpriced only
}

const EMPTY_NEW_TRADE   = { label: "", unit: "m2", group: "interior", cheap: "", standard: "", pro: "" };
const EMPTY_NEW_SERVICE = { label: "", unit: "m2", group: "interior" };

const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

export default function DevisSettingsPage() {
  const { toast } = useToast();

  // ── General settings form ──────────────────────────────────────────────────
  const { data: settings, isLoading: settingsLoading } = useQuery<DevisSettingsData | null>({
    queryKey: ["/api/tenant/devis-settings"],
  });

  const { data: countries = [] } = useQuery<Country[]>({
    queryKey: ["/api/tenant/devis/countries"],
  });

  const {
    register, handleSubmit, watch, setValue, reset,
    formState: { isDirty },
  } = useForm<DevisSettingsData>({
    defaultValues: {
      country: "FR", currency: "EUR", locale: "fr-FR",
      vatRateDefault: 20, defaultMarginPct: 10,
      laborIndexOverride: null, materialIndexOverride: null,
      region: null, city: null, paymentTermsText: null,
      niche: "construction",
    },
  });

  useEffect(() => {
    if (settings) {
      reset({
        country: settings.country ?? "FR",
        currency: settings.currency ?? "EUR",
        locale: settings.locale ?? "fr-FR",
        vatRateDefault: settings.vatRateDefault ?? 20,
        defaultMarginPct: settings.defaultMarginPct ?? 10,
        laborIndexOverride: settings.laborIndexOverride ?? null,
        materialIndexOverride: settings.materialIndexOverride ?? null,
        region: settings.region ?? null,
        city: settings.city ?? null,
        paymentTermsText: settings.paymentTermsText ?? null,
        niche: (settings as any).niche ?? "construction",
      });
    }
  }, [settings, reset]);

  const selectedCountry  = watch("country");
  const watchedCurrency  = watch("currency") || "EUR";
  const selectedNiche    = (watch("niche") || "construction") as NicheKey;

  const saveMutation = useMutation({
    mutationFn: (data: DevisSettingsData) => apiRequest("PUT", "/api/tenant/devis-settings", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/devis-settings"] });
      toast({ title: "Settings saved", description: "Devis Builder defaults updated." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const onSubmit = (data: DevisSettingsData) => {
    saveMutation.mutate({
      ...data,
      vatRateDefault: Number(data.vatRateDefault),
      defaultMarginPct: Number(data.defaultMarginPct),
      laborIndexOverride: data.laborIndexOverride ? Number(data.laborIndexOverride) : null,
      materialIndexOverride: data.materialIndexOverride ? Number(data.materialIndexOverride) : null,
    });
  };

  const countryProfile = countries.find((c) => c.code === selectedCountry);

  // ── Company pricing state ──────────────────────────────────────────────────
  const { data: companyPricing } = useQuery<CompanyPricing>({
    queryKey: ["/api/tenant/devis-settings/company-pricing"],
    staleTime: 0,
  });

  const [enabledTrades,   setEnabledTrades]   = useState<string[]>([]);
  const [priceBook,       setPriceBook]       = useState<Record<string, PriceBookEntry>>({});
  const [customTrades,    setCustomTrades]    = useState<CustomTrade[]>([]);     // priced only
  const [catalogServices, setCatalogServices] = useState<CatalogService[]>([]);  // unpriced only
  const [newTrade,        setNewTrade]        = useState<typeof EMPTY_NEW_TRADE>(EMPTY_NEW_TRADE);
  const [newService,      setNewService]      = useState<typeof EMPTY_NEW_SERVICE>(EMPTY_NEW_SERVICE);

  useEffect(() => {
    if (companyPricing) {
      setEnabledTrades(companyPricing.enabledTrades ?? []);
      setPriceBook(companyPricing.priceBook ?? {});
      setCustomTrades(companyPricing.customTrades ?? []);
      setCatalogServices(companyPricing.catalogServices ?? []);
    }
  }, [companyPricing]);

  const isTradeEnabled = (key: string) =>
    enabledTrades.length === 0 || enabledTrades.includes(key);

  const toggleTrade = (key: string, on: boolean) => {
    // For non-construction niches use the static niche keys; otherwise construction keys.
    const allKeys =
      selectedNiche === "construction" || !selectedNiche
        ? ALL_PARENT_KEYS
        : (NICHE_TRADE_CATALOGS[selectedNiche] ?? []).map((t) => t.key);
    if (on) {
      const next = [...enabledTrades.filter((k) => k !== key), key];
      setEnabledTrades(next.length === allKeys.length ? [] : next);
    } else {
      const base = enabledTrades.length === 0 ? allKeys : enabledTrades;
      setEnabledTrades(base.filter((k) => k !== key));
    }
  };

  const savePricingMutation = useMutation({
    mutationFn: (payload?: { enabledTrades: string[]; priceBook: Record<string, PriceBookEntry>; customTrades: CustomTrade[]; catalogServices: CatalogService[] }) =>
      apiRequest("PUT", "/api/tenant/devis-settings/company-pricing", payload ?? {
        enabledTrades,
        priceBook,
        customTrades,
        catalogServices,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/devis-settings/company-pricing"] });
      toast({ title: "Trades & Pricing saved" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const catalogIsEmpty = catalogServices.length === 0 && customTrades.length === 0;

  const seedNichePreset = () => {
    const presets = NICHE_PRESET_CATALOG[selectedNiche];
    if (!presets) return;
    const payload = {
      enabledTrades,
      priceBook,
      customTrades,
      catalogServices: presets as CatalogService[],
    };
    setCatalogServices(presets as CatalogService[]);
    savePricingMutation.mutate(payload);
  };

  // ── Priced custom trade helpers ────────────────────────────────────────────
  const addCustomTrade = () => {
    if (!newTrade.label.trim()) {
      toast({ title: "Label required", variant: "destructive" }); return;
    }
    const cheap    = Number(newTrade.cheap);
    const standard = Number(newTrade.standard);
    const pro      = Number(newTrade.pro);
    if (cheap <= 0 || standard <= 0 || pro <= 0) {
      toast({ title: "All three plan prices must be > 0", variant: "destructive" }); return;
    }
    const key = `tenant_${slugify(newTrade.label)}`;
    if (customTrades.some((ct) => ct.key === key) || catalogServices.some((cs) => cs.key === key)) {
      toast({ title: "A trade with that label already exists", variant: "destructive" }); return;
    }
    setCustomTrades((prev) => [
      ...prev,
      { key, label: newTrade.label.trim(), unit: newTrade.unit, group: newTrade.group, cheap, standard, pro },
    ]);
    setNewTrade(EMPTY_NEW_TRADE);
  };

  const removeCustomTrade = (key: string) =>
    setCustomTrades((prev) => prev.filter((ct) => ct.key !== key));

  // ── Catalog-service helpers (no pricing) ───────────────────────────────────
  const addServiceToCatalog = () => {
    if (!newService.label.trim()) {
      toast({ title: "Service name required", variant: "destructive" }); return;
    }
    const key = `tenant_${slugify(newService.label)}`;
    if (catalogServices.some((cs) => cs.key === key) || customTrades.some((ct) => ct.key === key)) {
      toast({ title: "A service with that name already exists", variant: "destructive" }); return;
    }
    setCatalogServices((prev) => [
      ...prev,
      { key, label: newService.label.trim(), unit: newService.unit, group: newService.group },
    ]);
    setNewService(EMPTY_NEW_SERVICE);
    toast({ description: "Service added to catalog." });
  };

  const removeCatalogService = (key: string) =>
    setCatalogServices((prev) => prev.filter((cs) => cs.key !== key));

  // ── Loading state ─────────────────────────────────────────────────────────
  if (settingsLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted-foreground">Loading settings…</div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-lg bg-teal-500/10">
          <Settings className="h-5 w-5 text-teal-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Devis Settings</h1>
          <p className="text-sm text-muted-foreground">Default localization, pricing, and trade configuration for all estimates</p>
        </div>
      </div>

      {/* ── General Settings Form ── */}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">

        {/* ── Niche Selector ── */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Settings className="h-4 w-4 text-teal-400" />
              Business Niche
            </CardTitle>
            <CardDescription>
              Select the sector that best describes your activity — the Devis Builder will tailor its trade list and AI prompts accordingly.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3" data-testid="niche-selector">
              {VALID_NICHES.map((n) => {
                const meta = NICHE_META[n];
                const active = selectedNiche === n;
                return (
                  <button
                    key={n}
                    type="button"
                    data-testid={`niche-option-${n}`}
                    onClick={() => setValue("niche", n, { shouldDirty: true })}
                    className={[
                      "flex flex-col items-center gap-2 rounded-xl border p-4 text-center transition-colors cursor-pointer",
                      active
                        ? "border-teal-500 bg-teal-500/10 text-teal-400"
                        : "border-border bg-card text-muted-foreground hover:border-teal-500/40 hover:text-foreground",
                    ].join(" ")}
                  >
                    {meta.icon}
                    <span className="text-xs font-medium leading-tight">{meta.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {NICHE_META[selectedNiche]?.description}
            </p>
            {selectedNiche !== "construction" && NICHE_PRESET_CATALOG[selectedNiche] && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
                <div>
                  <p className="text-xs font-medium">Starter catalog available</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {catalogIsEmpty
                      ? `${NICHE_PRESET_CATALOG[selectedNiche]!.length} ready-to-use services for ${NICHE_META[selectedNiche]?.label}. Your catalog is empty — seed it in one click.`
                      : "You already have catalog entries. Seeding would replace them — clear your catalog first if you want to start fresh."}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!catalogIsEmpty || savePricingMutation.isPending}
                  onClick={seedNichePreset}
                  data-testid="button-seed-niche-catalog"
                  className="flex-shrink-0 text-xs"
                >
                  {savePricingMutation.isPending ? "Seeding…" : "Seed Catalog"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <HardHat className="h-4 w-4 text-teal-400" />
              Country & Localization
            </CardTitle>
            <CardDescription>Default country, currency and VAT rate for new estimates</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="country">Default Country</Label>
              <Select
                value={selectedCountry}
                onValueChange={(v) => {
                  setValue("country", v);
                  const profile = countries.find((c) => c.code === v);
                  if (profile) {
                    setValue("currency", profile.currency);
                    setValue("vatRateDefault", profile.vatRate);
                  }
                }}
              >
                <SelectTrigger data-testid="select-settings-country">
                  <SelectValue placeholder="Select country" />
                </SelectTrigger>
                <SelectContent>
                  {countries.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.name} ({c.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {countryProfile && (
                <p className="text-xs text-muted-foreground">
                  Standard VAT: {countryProfile.vatRate}% · Currency: {countryProfile.currency}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="currency">Currency</Label>
              <Input
                {...register("currency")}
                data-testid="input-settings-currency"
                placeholder="EUR"
                maxLength={3}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="vatRateDefault">Default VAT Rate (%)</Label>
              <Input
                {...register("vatRateDefault")}
                data-testid="input-settings-vat"
                type="number"
                step="0.1"
                min={0}
                max={100}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="locale">Locale</Label>
              <Input
                {...register("locale")}
                data-testid="input-settings-locale"
                placeholder="fr-FR"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="region">Region / State</Label>
              <Input
                {...register("region")}
                data-testid="input-settings-region"
                placeholder="Île-de-France"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="city">Default City</Label>
              <Input
                {...register("city")}
                data-testid="input-settings-city"
                placeholder="Paris"
              />
              <p className="text-xs text-muted-foreground">Used to apply a city price multiplier</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pricing Defaults</CardTitle>
            <CardDescription>Default margin and index overrides applied to all estimates</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="defaultMarginPct">Default Margin (%)</Label>
              <Input
                {...register("defaultMarginPct")}
                data-testid="input-settings-margin"
                type="number"
                step="0.5"
                min={0}
                max={100}
              />
              <p className="text-xs text-muted-foreground">Applied on top of base rates in new estimates</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="laborIndexOverride" className="flex items-center gap-1">
                Labor Index Override
                <Badge variant="outline" className="text-xs ml-1">optional</Badge>
              </Label>
              <Input
                {...register("laborIndexOverride")}
                data-testid="input-settings-labor-index"
                type="number"
                step="0.05"
                min={0.1}
                max={5}
                placeholder="1.0 (no override)"
              />
              <p className="text-xs text-muted-foreground">Multiplies the country labor rate (e.g. 1.2 = +20%)</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="materialIndexOverride" className="flex items-center gap-1">
                Materials Index Override
                <Badge variant="outline" className="text-xs ml-1">optional</Badge>
              </Label>
              <Input
                {...register("materialIndexOverride")}
                data-testid="input-settings-material-index"
                type="number"
                step="0.05"
                min={0.1}
                max={5}
                placeholder="1.0 (no override)"
              />
              <p className="text-xs text-muted-foreground">Multiplies country materials rate</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Payment Terms</CardTitle>
            <CardDescription>Default payment terms text printed on PDF estimates</CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea
              {...register("paymentTermsText")}
              data-testid="textarea-settings-payment-terms"
              placeholder="e.g. 30% deposit on signing, 40% at mid-point, 30% on completion."
              rows={3}
            />
          </CardContent>
        </Card>

        <div className="flex items-center gap-3 p-4 rounded-lg border border-teal-500/20 bg-teal-500/5">
          <Info className="h-4 w-4 text-teal-400 flex-shrink-0" />
          <p className="text-sm text-muted-foreground">
            These settings are pre-filled defaults only. You can override any of them per-estimate in Devis Builder.
          </p>
        </div>

        <div className="flex justify-end">
          <Button
            type="submit"
            data-testid="button-save-devis-settings"
            disabled={saveMutation.isPending}
          >
            <Save className="h-4 w-4 mr-2" />
            {saveMutation.isPending ? "Saving…" : "Save Settings"}
          </Button>
        </div>
      </form>

      {/* ── Trades & Pricing ── */}
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-teal-500/10">
            <Wrench className="h-5 w-5 text-teal-400" />
          </div>
          <div>
            <h2 className="text-xl font-semibold">Trades & Pricing</h2>
            <p className="text-sm text-muted-foreground">
              Select the services your company offers in the Trade Catalog.
              Set custom pricing per trade in the Custom Trades section.
            </p>
          </div>
        </div>

        {/* Niche context banner — only when non-construction AND catalog is still empty */}
        {selectedNiche !== "construction" && catalogIsEmpty && (
          <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-400" data-testid="banner-niche-notice">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <span>
              No services seeded yet for <strong>{NICHE_META[selectedNiche]?.label}</strong>.
              Use the <em>Seed Catalog</em> button above to load the starter catalog, or add services manually below.
            </span>
          </div>
        )}

        {/* ── Trade Catalog — selection only ── */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Trade Catalog</CardTitle>
            <CardDescription>
              {selectedNiche === "construction"
                ? "Toggle the services your company provides. Custom rates are set in the Custom Trades section below. Can't find your service? Add it at the bottom of this list."
                : `Services for your ${NICHE_META[selectedNiche]?.label} business. Add pricing in Custom Trades below, or add more services at the bottom.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">

            {selectedNiche === "construction" ? (
              // ── Construction view: static parent trades grouped by interior/systems/structure ──
              (["interior", "systems", "structure"] as const).map((group) => {
                const parentInGroup = PARENT_TRADES.filter((t) => t.group === group);
                const customInGroup = catalogServices.filter((cs) => cs.group === group);
                if (parentInGroup.length === 0 && customInGroup.length === 0) return null;
                return (
                  <div key={group}>
                    <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                      {GROUP_LABELS[group]}
                    </p>
                    <div className="space-y-1.5">
                      {parentInGroup.map((trade) => {
                        const enabled = isTradeEnabled(trade.key);
                        return (
                          <div
                            key={trade.key}
                            className={`flex items-center gap-3 border rounded-lg px-3 py-2.5 transition-colors ${
                              enabled ? "border-border/60 bg-background" : "border-border/30 opacity-50"
                            }`}
                            data-testid={`trade-row-${trade.key}`}
                          >
                            <Switch
                              checked={enabled}
                              onCheckedChange={(v) => toggleTrade(trade.key, v)}
                              data-testid={`toggle-trade-${trade.key}`}
                            />
                            <span className="text-sm font-medium flex-1">{trade.label}</span>
                            <Badge variant="outline" className="text-xs">{trade.unit}</Badge>
                          </div>
                        );
                      })}
                      {customInGroup.map((cs) => (
                        <div
                          key={cs.key}
                          className="flex items-center gap-3 border border-teal-500/30 rounded-lg px-3 py-2.5 bg-teal-500/5"
                          data-testid={`trade-row-${cs.key}`}
                        >
                          <div className="w-9 flex-shrink-0 flex items-center justify-center">
                            <div className="w-2 h-2 rounded-full bg-teal-400" />
                          </div>
                          <span className="text-sm font-medium flex-1">{cs.label}</span>
                          <Badge variant="outline" className="text-xs">{cs.unit}</Badge>
                          <Badge variant="secondary" className="text-xs">catalog</Badge>
                          <Button type="button" variant="ghost" size="icon"
                            className="h-6 w-6 text-muted-foreground hover:text-destructive flex-shrink-0"
                            onClick={() => removeCatalogService(cs.key)}
                            data-testid={`delete-catalog-service-${cs.key}`}
                          ><Trash2 className="h-3 w-3" /></Button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            ) : (
              // ── Non-construction view: static niche trades (same toggle UI as construction) ──
              (() => {
                const nicheStaticTrades = NICHE_TRADE_CATALOGS[selectedNiche] ?? [];
                const nicheGroups = Array.from(new Set(nicheStaticTrades.map((t) => t.group)));
                // Extra catalog-only services added manually (not in the static list)
                const staticKeys = new Set(nicheStaticTrades.map((t) => t.key));
                const extraCatalogServices = catalogServices.filter((cs) => !staticKeys.has(cs.key));
                const extraGroups = Array.from(new Set(extraCatalogServices.map((cs) => cs.group)));
                const allGroups = Array.from(new Set([...nicheGroups, ...extraGroups]));

                return allGroups.map((group) => {
                  const staticInGroup  = nicheStaticTrades.filter((t) => t.group === group);
                  const customInGroup  = extraCatalogServices.filter((cs) => cs.group === group);
                  if (staticInGroup.length === 0 && customInGroup.length === 0) return null;
                  return (
                    <div key={group}>
                      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                        {GROUP_LABELS[group] ?? group}
                      </p>
                      <div className="space-y-1.5">
                        {/* Static niche trades — same toggle row as construction */}
                        {staticInGroup.map((trade) => {
                          const enabled = isTradeEnabled(trade.key);
                          return (
                            <div
                              key={trade.key}
                              className={`flex items-center gap-3 border rounded-lg px-3 py-2.5 transition-colors ${
                                enabled ? "border-border/60 bg-background" : "border-border/30 opacity-50"
                              }`}
                              data-testid={`trade-row-${trade.key}`}
                            >
                              <Switch
                                checked={enabled}
                                onCheckedChange={(v) => toggleTrade(trade.key, v)}
                                data-testid={`toggle-trade-${trade.key}`}
                              />
                              <span className="text-sm font-medium flex-1">{trade.label}</span>
                              <Badge variant="outline" className="text-xs">{trade.unit}</Badge>
                            </div>
                          );
                        })}
                        {/* Manually added extras — keep deletable "catalog" row style */}
                        {customInGroup.map((cs) => (
                          <div
                            key={cs.key}
                            className="flex items-center gap-3 border border-teal-500/30 rounded-lg px-3 py-2.5 bg-teal-500/5"
                            data-testid={`trade-row-${cs.key}`}
                          >
                            <div className="w-9 flex-shrink-0 flex items-center justify-center">
                              <div className="w-2 h-2 rounded-full bg-teal-400" />
                            </div>
                            <span className="text-sm font-medium flex-1">{cs.label}</span>
                            <Badge variant="outline" className="text-xs">{cs.unit}</Badge>
                            <Badge variant="secondary" className="text-xs">custom</Badge>
                            <Button type="button" variant="ghost" size="icon"
                              className="h-6 w-6 text-muted-foreground hover:text-destructive flex-shrink-0"
                              onClick={() => removeCatalogService(cs.key)}
                              data-testid={`delete-catalog-service-${cs.key}`}
                            ><Trash2 className="h-3 w-3" /></Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                });
              })()
            )}

            {/* Add Service — catalog quick-add, no pricing required */}
            <Separator />
            <div className="space-y-3 pt-1">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Add a Service
              </p>
              <p className="text-xs text-muted-foreground">
                Can't find your service or niche above? Add it here. You can set pricing for it in Custom Trades below.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1 md:col-span-1">
                  <Label className="text-xs">Service Name</Label>
                  <Input
                    value={newService.label}
                    onChange={(e) => setNewService((p) => ({ ...p, label: e.target.value }))}
                    placeholder="e.g. Stucco vénitien"
                    className="text-sm h-8"
                    data-testid="input-new-service-label"
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addServiceToCatalog())}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Unit</Label>
                  <Select
                    value={newService.unit}
                    onValueChange={(v) => setNewService((p) => ({ ...p, unit: v }))}
                  >
                    <SelectTrigger className="text-sm h-8" data-testid="select-new-service-unit">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="m2">m2</SelectItem>
                      <SelectItem value="m3">m3</SelectItem>
                      <SelectItem value="ml">ml</SelectItem>
                      <SelectItem value="hour">hour</SelectItem>
                      <SelectItem value="unit">unit</SelectItem>
                      <SelectItem value="day">day</SelectItem>
                      <SelectItem value="project">project</SelectItem>
                      <SelectItem value="month">month</SelectItem>
                      <SelectItem value="km">km</SelectItem>
                      <SelectItem value="event">event</SelectItem>
                      <SelectItem value="item">item</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Group</Label>
                  <Select
                    value={newService.group}
                    onValueChange={(v) => setNewService((p) => ({ ...p, group: v }))}
                  >
                    <SelectTrigger className="text-sm h-8" data-testid="select-new-service-group">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="interior">Interior</SelectItem>
                      <SelectItem value="structure">Structure</SelectItem>
                      <SelectItem value="systems">Systems</SelectItem>
                      <SelectItem value="services">Services</SelectItem>
                      <SelectItem value="digital">Digital</SelectItem>
                      <SelectItem value="logistics">Logistics</SelectItem>
                      <SelectItem value="facility">Facility</SelectItem>
                      <SelectItem value="event">Event</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addServiceToCatalog}
                data-testid="button-add-service"
              >
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                Add to Catalog
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* ── Custom Trades — pricing only ── */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              Custom Trades
              <Badge variant="secondary" className="text-xs">{customTrades.length}</Badge>
            </CardTitle>
            <CardDescription>
              Priced work items with your own Cheap / Standard / Pro rates. These override the AI market rate on all estimates.
              Catalog services (added above) are separate — add a priced trade here when you want to override their estimate rate.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {customTrades.length > 0 && (
              <div className="space-y-2">
                {customTrades.map((ct) => (
                  <div
                    key={ct.key}
                    className="flex items-start gap-3 border border-border/60 rounded-lg p-3"
                    data-testid={`custom-trade-${ct.key}`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium">{ct.label}</span>
                        <Badge variant="outline" className="text-xs">{ct.unit}</Badge>
                        <Badge variant="secondary" className="text-xs">{ct.group}</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Cheap: {ct.cheap} · Standard: {ct.standard} · Pro: {ct.pro}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive flex-shrink-0"
                      onClick={() => removeCustomTrade(ct.key)}
                      data-testid={`delete-custom-trade-${ct.key}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
                <Separator />
              </div>
            )}

            {/* Add custom trade form — pricing required */}
            <div className="space-y-3">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Add priced trade
              </p>
              <p className="text-xs text-muted-foreground">
                Requires all three plan prices. These override the AI market rate for this trade on all estimates.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Label</Label>
                  <Input
                    value={newTrade.label}
                    onChange={(e) => setNewTrade((p) => ({ ...p, label: e.target.value }))}
                    placeholder="e.g. Stucco vénitien"
                    className="text-sm h-8"
                    data-testid="input-new-trade-label"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Unit</Label>
                    <Select
                      value={newTrade.unit}
                      onValueChange={(v) => setNewTrade((p) => ({ ...p, unit: v }))}
                    >
                      <SelectTrigger className="text-sm h-8" data-testid="select-new-trade-unit">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="m2">m2</SelectItem>
                        <SelectItem value="m3">m3</SelectItem>
                        <SelectItem value="ml">ml</SelectItem>
                        <SelectItem value="hour">hour</SelectItem>
                        <SelectItem value="unit">unit</SelectItem>
                        <SelectItem value="day">day</SelectItem>
                        <SelectItem value="project">project</SelectItem>
                        <SelectItem value="month">month</SelectItem>
                        <SelectItem value="km">km</SelectItem>
                        <SelectItem value="event">event</SelectItem>
                        <SelectItem value="item">item</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Group</Label>
                    <Select
                      value={newTrade.group}
                      onValueChange={(v) => setNewTrade((p) => ({ ...p, group: v }))}
                    >
                      <SelectTrigger className="text-sm h-8" data-testid="select-new-trade-group">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="interior">Interior</SelectItem>
                        <SelectItem value="structure">Structure</SelectItem>
                        <SelectItem value="systems">Systems</SelectItem>
                        <SelectItem value="services">Services</SelectItem>
                        <SelectItem value="digital">Digital</SelectItem>
                        <SelectItem value="logistics">Logistics</SelectItem>
                        <SelectItem value="facility">Facility</SelectItem>
                        <SelectItem value="event">Event</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(["cheap", "standard", "pro"] as const).map((plan) => (
                  <div key={plan} className="space-y-1">
                    <Label className="text-xs capitalize text-muted-foreground">{plan}</Label>
                    <div className="flex h-8 rounded-md border border-input overflow-hidden focus-within:ring-1 focus-within:ring-ring">
                      <span className="flex items-center px-2 bg-muted text-xs font-medium text-muted-foreground border-r border-input flex-shrink-0 select-none">
                        {watchedCurrency}
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={newTrade[plan]}
                        onChange={(e) => setNewTrade((p) => ({ ...p, [plan]: e.target.value }))}
                        placeholder="0"
                        className="flex-1 bg-background text-sm px-2 outline-none min-w-0 no-spinner"
                        data-testid={`input-new-trade-${plan}`}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addCustomTrade}
                data-testid="button-add-custom-trade"
              >
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                Add Priced Trade
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button
            type="button"
            onClick={() => savePricingMutation.mutate()}
            disabled={savePricingMutation.isPending}
            data-testid="button-save-trades-pricing"
          >
            <Save className="h-4 w-4 mr-2" />
            {savePricingMutation.isPending ? "Saving…" : "Save Trades & Pricing"}
          </Button>
        </div>
      </div>
    </div>
  );
}
