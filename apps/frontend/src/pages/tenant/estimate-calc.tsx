import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, Trash2, Calculator, Save, Loader2 } from "lucide-react";

interface TradeCatalogItem { id: string; group: string; unitKey: string; titleKey: string }
interface CountryProfile { id: string; name: string; currency: string; vat: number }
interface LineItem { tradeId: string; quantity: number; pricePoint: "low" | "typical" | "high" }

interface EstimateResult {
  countryName: string;
  currency: string;
  lines: Array<{ tradeId: string; unit: string; quantity: number; unitPrice: number; lineTotal: number }>;
  subtotalExclVat: number;
  vatRate: number;
  vatAmount: number;
  totalInclVat: number;
}

export default function EstimateCalc() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [countryId, setCountryId] = useState("FR");
  const [cityType, setCityType] = useState<string>("midCity");
  const [marginPct, setMarginPct] = useState(0.1);
  const [lineItems, setLineItems] = useState<LineItem[]>([
    { tradeId: "tiling", quantity: 50, pricePoint: "typical" },
  ]);

  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [clientName, setClientName] = useState("");
  const [projectName, setProjectName] = useState("");
  const [notes, setNotes] = useState("");

  const { data: catalog } = useQuery<{ TRADE_CATALOG: TradeCatalogItem[]; COUNTRY_PROFILES: CountryProfile[] }>({
    queryKey: ["/api/estimate/catalog"],
  });

  const estimateMutation = useMutation<EstimateResult>({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/estimate", { countryId, cityType, marginPct, lineItems });
      return res.json();
    },
  });

  const saveQuoteMutation = useMutation<{ quoteId: string }>({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/quotes", {
        countryId,
        cityType,
        marginPct,
        lineItems,
        clientName,
        projectName,
        notes: notes || undefined,
      });
      return res.json();
    },
    onSuccess: (data) => {
      setShowSaveDialog(false);
      navigate(`/quotes/${data.quoteId}`);
    },
  });

  function addLine() {
    setLineItems((prev) => [...prev, { tradeId: "painting", quantity: 20, pricePoint: "typical" }]);
  }

  function removeLine(idx: number) {
    setLineItems((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateLine(idx: number, field: keyof LineItem, value: string | number) {
    setLineItems((prev) => prev.map((l, i) => i === idx ? { ...l, [field]: value } : l));
  }

  const trades = catalog?.TRADE_CATALOG ?? [];
  const countries = catalog?.COUNTRY_PROFILES ?? [];
  const result = estimateMutation.data as EstimateResult | undefined;

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Pricing Engine Calculator</h1>
        <p className="text-muted-foreground text-sm mt-1">Test the pricing engine with real country data</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="select-country">{t("devis.formCountry")}</Label>
          <Select value={countryId} onValueChange={setCountryId}>
            <SelectTrigger id="select-country" data-testid="select-country">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {countries.map((c) => (
                <SelectItem key={c.id} value={c.id} data-testid={`option-country-${c.id}`}>
                  {c.name} ({c.currency})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="select-city">{t("devis.calcCityType")}</Label>
          <Select value={cityType} onValueChange={setCityType}>
            <SelectTrigger id="select-city" data-testid="select-city">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="capital">Capital (+25%)</SelectItem>
              <SelectItem value="majorCity">Major City (+10%)</SelectItem>
              <SelectItem value="midCity">Mid City (base)</SelectItem>
              <SelectItem value="rural">Rural (-12%)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="input-margin">Margin (%)</Label>
          <Input
            id="input-margin"
            data-testid="input-margin"
            type="number"
            min={0}
            max={200}
            step={1}
            value={Math.round(marginPct * 100)}
            onChange={(e) => setMarginPct(Number(e.target.value) / 100)}
          />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label>{t("devis.lineItems")}</Label>
          <Button variant="outline" size="sm" onClick={addLine} data-testid="button-add-line">
            <Plus className="w-4 h-4 me-1" /> Add Line
          </Button>
        </div>

        {lineItems.map((line, idx) => (
          <div key={idx} className="flex gap-2 items-end" data-testid={`row-line-${idx}`}>
            <div className="flex-1 space-y-1">
              <Label className="text-xs text-muted-foreground">Trade</Label>
              <Select value={line.tradeId} onValueChange={(v) => updateLine(idx, "tradeId", v)}>
                <SelectTrigger data-testid={`select-trade-${idx}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {trades.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.id}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-24 space-y-1">
              <Label className="text-xs text-muted-foreground">Qty</Label>
              <Input
                data-testid={`input-qty-${idx}`}
                type="number"
                min={0.1}
                step={0.5}
                value={line.quantity}
                onChange={(e) => updateLine(idx, "quantity", parseFloat(e.target.value) || 1)}
              />
            </div>
            <div className="w-28 space-y-1">
              <Label className="text-xs text-muted-foreground">Price point</Label>
              <Select value={line.pricePoint} onValueChange={(v) => updateLine(idx, "pricePoint", v)}>
                <SelectTrigger data-testid={`select-pricepoint-${idx}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">{t("devis.calcPriceLow")}</SelectItem>
                  <SelectItem value="typical">{t("devis.calcPriceTypical")}</SelectItem>
                  <SelectItem value="high">{t("devis.calcPriceHigh")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="text-destructive hover:bg-destructive/10 mb-0.5"
              onClick={() => removeLine(idx)}
              data-testid={`button-remove-line-${idx}`}
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        ))}
      </div>

      <Button
        onClick={() => estimateMutation.mutate()}
        disabled={estimateMutation.isPending || lineItems.length === 0}
        data-testid="button-calculate"
        className="w-full"
      >
        {estimateMutation.isPending ? (
          <Loader2 className="w-4 h-4 me-2 animate-spin" />
        ) : (
          <Calculator className="w-4 h-4 me-2" />
        )}
        {estimateMutation.isPending ? "Calculating…" : "Calculate Estimate"}
      </Button>

      {estimateMutation.isError && (
        <p className="text-destructive text-sm" data-testid="text-error">
          {(estimateMutation.error as any)?.message ?? "Calculation failed"}
        </p>
      )}

      {result && (
        <Card data-testid="card-result">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Results — {result.countryName}</span>
              <div className="flex items-center gap-2">
                <Badge variant="outline">{result.currency}</Badge>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowSaveDialog(true)}
                  data-testid="button-save-quote"
                >
                  <Save className="w-4 h-4 me-1" />
                  Save Quote
                </Button>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-md border overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="text-start px-3 py-2">Trade</th>
                    <th className="text-end px-3 py-2">Qty</th>
                    <th className="text-end px-3 py-2">Unit</th>
                    <th className="text-end px-3 py-2">Unit Price</th>
                    <th className="text-end px-3 py-2">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {result.lines.map((l, i) => (
                    <tr key={i} className="border-t" data-testid={`row-result-${i}`}>
                      <td className="px-3 py-2 font-medium">{l.tradeId}</td>
                      <td className="px-3 py-2 text-end">{l.quantity}</td>
                      <td className="px-3 py-2 text-end text-muted-foreground">{l.unit}</td>
                      <td className="px-3 py-2 text-end">{l.unitPrice.toFixed(2)}</td>
                      <td className="px-3 py-2 text-end font-semibold">{l.lineTotal.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Separator />

            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal (excl. VAT)</span>
                <span data-testid="text-subtotal">{result.subtotalExclVat.toFixed(2)} {result.currency}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">VAT ({(result.vatRate * 100).toFixed(1)}%)</span>
                <span data-testid="text-vat">{result.vatAmount.toFixed(2)} {result.currency}</span>
              </div>
              <Separator />
              <div className="flex justify-between font-bold text-base">
                <span>Total incl. VAT</span>
                <span data-testid="text-total">{result.totalInclVat.toFixed(2)} {result.currency}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={showSaveDialog} onOpenChange={setShowSaveDialog}>
        <DialogContent data-testid="dialog-save-quote">
          <DialogHeader>
            <DialogTitle>{t("devis.calcSaveQuote")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="input-client-name">{t("devis.calcClientName")}</Label>
              <Input
                id="input-client-name"
                data-testid="input-client-name"
                placeholder="e.g. Dupont SAS"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="input-project-name">{t("devis.calcProjectName")}</Label>
              <Input
                id="input-project-name"
                data-testid="input-project-name"
                placeholder="e.g. Kitchen Renovation 2026"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="input-notes">Notes (optional)</Label>
              <Textarea
                id="input-notes"
                data-testid="input-notes"
                placeholder="Any additional notes…"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
              />
            </div>
            {saveQuoteMutation.isError && (
              <p className="text-destructive text-sm">
                {(saveQuoteMutation.error as any)?.message ?? "Failed to save quote"}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSaveDialog(false)} data-testid="button-cancel-save">
              Cancel
            </Button>
            <Button
              onClick={() => saveQuoteMutation.mutate()}
              disabled={saveQuoteMutation.isPending || !clientName.trim() || !projectName.trim()}
              data-testid="button-confirm-save"
            >
              {saveQuoteMutation.isPending ? (
                <Loader2 className="w-4 h-4 me-2 animate-spin" />
              ) : (
                <Save className="w-4 h-4 me-2" />
              )}
              {saveQuoteMutation.isPending ? "Saving…" : "Save Quote"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
