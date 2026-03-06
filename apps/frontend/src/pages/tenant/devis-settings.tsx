import { useEffect } from "react";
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
import { Settings, Save, HardHat, Info } from "lucide-react";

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
}

interface Country { code: string; name: string; currency: string; vatRate: number; languages: string[] }

export default function DevisSettingsPage() {
  const { toast } = useToast();

  const { data: settings, isLoading: settingsLoading } = useQuery<DevisSettingsData | null>({
    queryKey: ["/api/tenant/devis-settings"],
  });

  const { data: countries = [] } = useQuery<Country[]>({
    queryKey: ["/api/tenant/devis/countries"],
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { isDirty },
  } = useForm<DevisSettingsData>({
    defaultValues: {
      country: "FR",
      currency: "EUR",
      locale: "fr-FR",
      vatRateDefault: 20,
      defaultMarginPct: 10,
      laborIndexOverride: null,
      materialIndexOverride: null,
      region: null,
      city: null,
      paymentTermsText: null,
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
      });
    }
  }, [settings, reset]);

  const selectedCountry = watch("country");

  const saveMutation = useMutation({
    mutationFn: (data: DevisSettingsData) =>
      apiRequest("PUT", "/api/tenant/devis-settings", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/devis-settings"] });
      toast({ title: "Settings saved", description: "Devis Builder defaults updated." });
    },
    onError: (e: any) => {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    },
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
          <p className="text-sm text-muted-foreground">Default localization and pricing parameters for all estimates</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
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
    </div>
  );
}
