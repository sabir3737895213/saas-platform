import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Tag, Save, RotateCcw, Info, Search, X } from "lucide-react";

interface Trade {
  key: string;
  label: string;
  unit: string;
  description: string;
  parentKey?: string | null;
  group?: string | null;
}

interface PriceBookEntry {
  cheap: number;
  standard: number;
  pro: number;
  unit: string;
}

interface CompanyPricing {
  enabledTrades: string[];
  priceBook: Record<string, PriceBookEntry>;
}

const PLAN_LABELS: Record<string, { label: string; color: string; description: string }> = {
  cheap:    { label: "Cheap",    color: "text-blue-500",   description: "Budget-friendly, basic materials/labour" },
  standard: { label: "Standard", color: "text-teal-500",   description: "Mid-range quality (default)" },
  pro:      { label: "Pro",      color: "text-amber-500",  description: "Premium quality, best materials/labour" },
};

export default function CompanyPricingPage() {
  const { toast } = useToast();

  const { data: allTrades = [], isLoading: tradesLoading } = useQuery<Trade[]>({
    queryKey: ["/api/tenant/devis/trades"],
  });

  const { data: savedPricing, isLoading: pricingLoading } = useQuery<CompanyPricing>({
    queryKey: ["/api/tenant/devis-settings/company-pricing"],
  });

  const parentTrades = allTrades.filter((t) => !t.parentKey);

  const [enabledTrades, setEnabledTrades] = useState<Set<string>>(new Set());
  const [priceBook, setPriceBook] = useState<Record<string, PriceBookEntry>>({});

  useEffect(() => {
    if (savedPricing) {
      setEnabledTrades(new Set(savedPricing.enabledTrades ?? []));
      setPriceBook(savedPricing.priceBook ?? {});
    }
  }, [savedPricing]);

  const toggleTrade = (key: string) => {
    setEnabledTrades((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
        if (!priceBook[key]) {
          const trade = parentTrades.find((t) => t.key === key);
          setPriceBook((pb) => ({
            ...pb,
            [key]: { cheap: 0, standard: 0, pro: 0, unit: trade?.unit ?? "m2" },
          }));
        }
      }
      return next;
    });
  };

  const updatePrice = (tradeKey: string, plan: "cheap" | "standard" | "pro", value: string) => {
    const num = parseFloat(value) || 0;
    setPriceBook((pb) => ({
      ...pb,
      [tradeKey]: { ...(pb[tradeKey] ?? { cheap: 0, standard: 0, pro: 0, unit: "m2" }), [plan]: num },
    }));
  };

  const updateUnit = (tradeKey: string, unit: string) => {
    setPriceBook((pb) => ({
      ...pb,
      [tradeKey]: { ...(pb[tradeKey] ?? { cheap: 0, standard: 0, pro: 0, unit: "m2" }), unit },
    }));
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const filteredBook: Record<string, PriceBookEntry> = {};
      enabledTrades.forEach((key) => {
        if (priceBook[key]) filteredBook[key] = priceBook[key];
      });
      return apiRequest("PUT", "/api/tenant/devis-settings/company-pricing", {
        enabledTrades: Array.from(enabledTrades),
        priceBook: filteredBook,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/devis-settings/company-pricing"] });
      toast({ title: "Pricing saved", description: "Your company pricing plans have been updated." });
    },
    onError: (e: any) => {
      toast({ title: "Save failed", description: e.message, variant: "destructive" });
    },
  });

  const isLoading = tradesLoading || pricingLoading;

  const [search, setSearch] = useState("");
  const searchQuery = search.trim().toLowerCase();

  const subTradeCountByParent = allTrades.reduce<Record<string, number>>((acc, t) => {
    if (t.parentKey) acc[t.parentKey] = (acc[t.parentKey] ?? 0) + 1;
    return acc;
  }, {});

  const filteredParentTrades = searchQuery
    ? parentTrades.filter((t) =>
        t.label.toLowerCase().includes(searchQuery) ||
        t.key.toLowerCase().includes(searchQuery) ||
        (t.description ?? "").toLowerCase().includes(searchQuery) ||
        (t.group ?? "").toLowerCase().includes(searchQuery)
      )
    : parentTrades;

  return (
    <div className="max-w-4xl mx-auto space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Tag className="h-6 w-6 text-teal-400" />
            Company Pricing Plans
          </h1>
          <p className="text-muted-foreground mt-1">
            Set your own prices per trade for 3 service tiers. These override market rates when generating estimates.
          </p>
        </div>
        <Button
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          className="bg-teal-600 hover:bg-teal-700"
          data-testid="button-save-pricing"
        >
          <Save className="h-4 w-4 mr-2" />
          {saveMutation.isPending ? "Saving…" : "Save Pricing"}
        </Button>
      </div>

      <Card className="border-teal-500/20 bg-teal-500/5">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <Info className="h-4 w-4 text-teal-400 mt-0.5 flex-shrink-0" />
            <div className="text-sm text-muted-foreground space-y-1">
              <p>
                <strong>How it works:</strong> When generating a devis estimate, the system uses your prices for enabled
                trades. For trades not listed here, market rates are used as fallback.
              </p>
              <p>
                The <strong>plan</strong> (Cheap / Standard / Pro) is selected in the Devis Builder at generation time.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
        <Input
          placeholder="Search trades… (e.g. plumbing, insulation, exterior)"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9 pr-9"
          data-testid="input-pricing-search"
        />
        {search && (
          <button
            onClick={() => setSearch("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            data-testid="button-pricing-search-clear"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : filteredParentTrades.length === 0 ? (
        <div className="text-center py-10 text-muted-foreground" data-testid="text-no-trades-pricing">
          <Search className="h-8 w-8 mx-auto mb-2 opacity-30" />
          <p className="font-medium">No trades match "{search}"</p>
          <p className="text-sm mt-1">Try a different keyword</p>
        </div>
      ) : (
        <div className="space-y-4">
          {Object.entries(
            filteredParentTrades.reduce<Record<string, Trade[]>>((acc, t) => {
              const g = t.group ?? "other";
              if (!acc[g]) acc[g] = [];
              acc[g].push(t);
              return acc;
            }, {})
          ).map(([group, trades]) => (
            <Card key={group}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-semibold uppercase tracking-wide text-muted-foreground capitalize">
                    {group}
                  </CardTitle>
                  <Badge variant="secondary" className="text-xs">
                    {trades.length} {trades.length === 1 ? "trade" : "trades"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {trades.map((trade) => {
                  const isEnabled = enabledTrades.has(trade.key);
                  const entry = priceBook[trade.key];
                  return (
                    <div key={trade.key} className={`rounded-lg border p-4 transition-colors ${isEnabled ? "border-teal-500/40 bg-teal-500/5" : "border-border bg-card"}`}>
                      <div className="flex items-center gap-3 mb-3">
                        <Checkbox
                          id={`trade-${trade.key}`}
                          checked={isEnabled}
                          onCheckedChange={() => toggleTrade(trade.key)}
                          data-testid={`checkbox-trade-${trade.key}`}
                        />
                        <div className="flex-1 min-w-0">
                          <Label htmlFor={`trade-${trade.key}`} className="text-sm font-medium cursor-pointer">
                            {trade.label}
                          </Label>
                          <p className="text-xs text-muted-foreground line-clamp-1">{trade.description}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {(subTradeCountByParent[trade.key] ?? 0) > 0 && (
                            <Badge variant="secondary" className="text-xs" data-testid={`badge-subtrades-${trade.key}`}>
                              {subTradeCountByParent[trade.key]} sub-trades
                            </Badge>
                          )}
                          <Badge variant="outline" className="text-xs">
                            {trade.unit}
                          </Badge>
                        </div>
                      </div>

                      {isEnabled && (
                        <>
                          <Separator className="mb-3" />
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                            {(["cheap", "standard", "pro"] as const).map((plan) => {
                              const meta = PLAN_LABELS[plan];
                              return (
                                <div key={plan} className="space-y-1">
                                  <Label className={`text-xs font-semibold ${meta.color}`}>
                                    {meta.label}
                                  </Label>
                                  <p className="text-[10px] text-muted-foreground">{meta.description}</p>
                                  <div className="relative">
                                    <Input
                                      type="number"
                                      min={0}
                                      step={0.01}
                                      value={entry?.[plan] ?? 0}
                                      onChange={(e) => updatePrice(trade.key, plan, e.target.value)}
                                      className="h-8 text-sm pr-10"
                                      data-testid={`input-price-${trade.key}-${plan}`}
                                    />
                                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
                                      / {entry?.unit || trade.unit}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                            <div className="space-y-1">
                              <Label className="text-xs font-semibold text-muted-foreground">Unit</Label>
                              <p className="text-[10px] text-muted-foreground">Override default unit</p>
                              <Input
                                value={entry?.unit ?? trade.unit}
                                onChange={(e) => updateUnit(trade.key, e.target.value)}
                                className="h-8 text-sm"
                                placeholder="m2, hour, unit…"
                                data-testid={`input-unit-${trade.key}`}
                              />
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {enabledTrades.size === 0 && !isLoading && (
        <div className="text-center py-8 text-muted-foreground">
          <Tag className="h-10 w-10 mx-auto mb-3 opacity-30" />
          <p className="font-medium">No trades enabled yet</p>
          <p className="text-sm mt-1">Check the trades above to set your custom prices</p>
        </div>
      )}

      <div className="flex justify-between items-center pt-2">
        <Button
          variant="outline"
          onClick={() => {
            if (savedPricing) {
              setEnabledTrades(new Set(savedPricing.enabledTrades ?? []));
              setPriceBook(savedPricing.priceBook ?? {});
            }
          }}
          data-testid="button-reset-pricing"
        >
          <RotateCcw className="h-4 w-4 mr-2" />
          Reset to Saved
        </Button>
        <Button
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          className="bg-teal-600 hover:bg-teal-700"
          data-testid="button-save-pricing-bottom"
        >
          <Save className="h-4 w-4 mr-2" />
          {saveMutation.isPending ? "Saving…" : "Save Pricing"}
        </Button>
      </div>
    </div>
  );
}
