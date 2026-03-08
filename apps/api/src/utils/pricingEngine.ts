import { createRequire } from "module";

const _require = createRequire(import.meta.url);

const { COUNTRY_PROFILES: _rawProfiles } = _require("../config/countryProfiles.js") as {
  COUNTRY_PROFILES: Array<{
    id: string;
    name: string;
    currency: string;
    vat: number | { standard: number; reduced?: number };
    labor_rate: number;
    locationMultipliers?: Record<string, number>;
    roundingRules?: { currencyRounding?: number };
  }>;
};

const { PRICING_MATRIX: _rawMatrix } = _require("../config/pricingMatrix.js") as {
  PRICING_MATRIX: Record<
    string,
    Record<string, Record<string, number | string>>
  >;
};

const { TRADE_CATALOG: _rawCatalog } = _require("../config/tradeCatalog.js") as {
  TRADE_CATALOG: Array<{
    id: string;
    icon: string;
    group: string;
    uiOrder: number;
    titleKey: string;
    descKey: string;
    unitKey: string;
  }>;
};

const COUNTRY_PROFILES = Array.isArray(_rawProfiles)
  ? Object.fromEntries(_rawProfiles.map((c) => [c.id, c]))
  : (_rawProfiles as unknown as Record<string, (typeof _rawProfiles)[0]>);

const PRICING_MATRIX = _rawMatrix;

const TRADE_CATALOG = Array.isArray(_rawCatalog)
  ? Object.fromEntries(_rawCatalog.map((t) => [t.id, t]))
  : (_rawCatalog as unknown as Record<string, (typeof _rawCatalog)[0]>);

function resolveVat(vat: number | { standard: number; reduced?: number }, vatType: "standard" | "reduced" = "standard"): number {
  if (typeof vat === "number") return vat;
  if (vatType === "reduced" && vat.reduced !== undefined) return vat.reduced;
  return vat.standard;
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export interface LineItemInput {
  tradeId: string;
  quantity: number;
  pricePoint?: "low" | "typical" | "high";
  wastageFactorPct?: number;
}

export interface EstimateInput {
  countryId: string;
  lineItems: LineItemInput[];
  cityType?: "capital" | "majorCity" | "midCity" | "rural";
  marginPct?: number;
  vatOverride?: number;
  vatType?: "standard" | "reduced";
}

export interface LineResult {
  tradeId: string;
  unit: string;
  quantity: number;
  pricePoint: string;
  baseRate: number;
  locationMultiplier: number;
  marginPct: number;
  unitPrice: number;
  lineTotal: number;
  materialQuantityOrdered?: number;
}

export interface EstimateResult {
  countryId: string;
  countryName: string;
  currency: string;
  cityType: string;
  marginPct: number;
  lines: LineResult[];
  subtotalExclVat: number;
  vatRate: number;
  vatAmount: number;
  totalInclVat: number;
}

export interface PricingEngineError {
  error: string;
}

export function computeEstimate(input: EstimateInput): EstimateResult | PricingEngineError {
  const {
    countryId,
    lineItems,
    cityType = "midCity",
    marginPct = 0,
    vatOverride,
    vatType = "standard",
  } = input;

  const profile = COUNTRY_PROFILES[countryId];
  if (!profile) {
    return {
      error: `Country "${countryId}" not found. Valid IDs: ${Object.keys(COUNTRY_PROFILES).join(", ")}`,
    };
  }

  const countryMatrix = PRICING_MATRIX[countryId];
  if (!countryMatrix) {
    return { error: `No pricing data in PRICING_MATRIX for country "${countryId}"` };
  }

  const locationMultiplier: number =
    profile.locationMultipliers?.[cityType] ?? 1.0;

  const vatRate = vatOverride !== undefined ? vatOverride : resolveVat(profile.vat, vatType);
  const decimals = profile.roundingRules?.currencyRounding ?? 2;

  const lines: LineResult[] = [];

  for (const item of lineItems) {
    const trade = TRADE_CATALOG[item.tradeId];
    if (!trade) {
      return {
        error: `Trade "${item.tradeId}" not found. Valid IDs: ${Object.keys(TRADE_CATALOG).join(", ")}`,
      };
    }

    const tradeRates = countryMatrix[item.tradeId];
    if (!tradeRates) {
      return {
        error: `No pricing data in PRICING_MATRIX["${countryId}"]["${item.tradeId}"]`,
      };
    }

    const pricePoint = item.pricePoint ?? "typical";
    const raw = tradeRates[pricePoint];
    if (raw === undefined) {
      return {
        error: `pricePoint "${pricePoint}" not found for trade "${item.tradeId}". Available: ${Object.keys(tradeRates).filter((k) => k !== "unit").join(", ")}`,
      };
    }

    const baseRate = typeof raw === "number" ? raw : Number((raw as any).installedUnitPriceLocal ?? raw);
    const unit = typeof tradeRates["unit"] === "string" ? (tradeRates["unit"] as string) : "";

    const unitPrice = roundTo(baseRate * locationMultiplier * (1 + marginPct), decimals);
    const lineTotal = roundTo(item.quantity * unitPrice, decimals);

    const lineResult: LineResult = {
      tradeId: item.tradeId,
      unit,
      quantity: item.quantity,
      pricePoint,
      baseRate,
      locationMultiplier,
      marginPct,
      unitPrice,
      lineTotal,
    };

    if (item.wastageFactorPct !== undefined && item.wastageFactorPct > 0) {
      lineResult.materialQuantityOrdered = roundTo(
        item.quantity * (1 + item.wastageFactorPct),
        3
      );
    }

    lines.push(lineResult);
  }

  const subtotalExclVat = roundTo(
    lines.reduce((s, l) => s + l.lineTotal, 0),
    decimals
  );
  const vatAmount = roundTo(subtotalExclVat * vatRate, decimals);
  const totalInclVat = roundTo(subtotalExclVat + vatAmount, decimals);

  return {
    countryId,
    countryName: profile.name,
    currency: profile.currency,
    cityType,
    marginPct,
    lines,
    subtotalExclVat,
    vatRate,
    vatAmount,
    totalInclVat,
  };
}

export function getCatalog() {
  return {
    TRADE_CATALOG: Object.values(TRADE_CATALOG),
    COUNTRY_PROFILES: Object.values(COUNTRY_PROFILES),
  };
}
