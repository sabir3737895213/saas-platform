import { createRequire } from "module";

const require = createRequire(import.meta.url);

const { COUNTRY_PROFILES } = require("../config/data/countryProfiles.js") as {
  COUNTRY_PROFILES: Array<{ id: string; name: string; currency: string; vat: number; labor_rate: number }>;
};
const { PRICING_MATRIX } = require("../config/data/pricingMatrix.js") as {
  PRICING_MATRIX: Record<string, Record<string, { unit: string; low: number; typical: number; high: number }>>;
};
const { TRADE_CATALOG } = require("../config/data/tradeCatalog.js") as {
  TRADE_CATALOG: Array<{ id: string; icon: string; group: string; uiOrder: number; titleKey: string; descKey: string; unitKey: string }>;
};

const CITY_MULTIPLIERS: Record<string, number> = {
  capital: 1.25,
  majorCity: 1.10,
  midCity: 1.00,
  rural: 0.88,
};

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
}

export interface LineResult {
  tradeId: string;
  unit: string;
  quantity: number;
  pricePoint: string;
  baseRate: number;
  cityMultiplier: number;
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
  const { countryId, lineItems, cityType = "midCity", marginPct = 0, vatOverride } = input;

  const country = COUNTRY_PROFILES.find((c) => c.id === countryId);
  if (!country) {
    return { error: `Country "${countryId}" not found in COUNTRY_PROFILES. Valid IDs: ${COUNTRY_PROFILES.map((c) => c.id).join(", ")}` };
  }

  const countryMatrix = PRICING_MATRIX[countryId];
  if (!countryMatrix) {
    return { error: `No pricing data found in PRICING_MATRIX for country "${countryId}"` };
  }

  const cityMultiplier = CITY_MULTIPLIERS[cityType] ?? 1.0;
  const vatRate = vatOverride !== undefined ? vatOverride : country.vat;

  const lines: LineResult[] = [];

  for (const item of lineItems) {
    const trade = TRADE_CATALOG.find((t) => t.id === item.tradeId);
    if (!trade) {
      return { error: `Trade "${item.tradeId}" not found in TRADE_CATALOG. Valid IDs: ${TRADE_CATALOG.map((t) => t.id).join(", ")}` };
    }

    const tradeRates = countryMatrix[item.tradeId];
    if (!tradeRates) {
      return { error: `No pricing data in PRICING_MATRIX["${countryId}"]["${item.tradeId}"]` };
    }

    const pricePoint = item.pricePoint ?? "typical";
    const baseRate = tradeRates[pricePoint];
    if (baseRate === undefined) {
      return { error: `pricePoint "${pricePoint}" not valid for trade "${item.tradeId}". Use: low, typical, high` };
    }

    const unitPrice = +(baseRate * cityMultiplier * (1 + marginPct)).toFixed(2);
    const lineTotal = +(item.quantity * unitPrice).toFixed(2);

    const lineResult: LineResult = {
      tradeId: item.tradeId,
      unit: tradeRates.unit,
      quantity: item.quantity,
      pricePoint,
      baseRate,
      cityMultiplier,
      marginPct,
      unitPrice,
      lineTotal,
    };

    if (item.wastageFactorPct !== undefined && item.wastageFactorPct > 0) {
      lineResult.materialQuantityOrdered = +(item.quantity * (1 + item.wastageFactorPct)).toFixed(3);
    }

    lines.push(lineResult);
  }

  const subtotalExclVat = +lines.reduce((sum, l) => sum + l.lineTotal, 0).toFixed(2);
  const vatAmount = +(subtotalExclVat * vatRate).toFixed(2);
  const totalInclVat = +(subtotalExclVat + vatAmount).toFixed(2);

  return {
    countryId,
    countryName: country.name,
    currency: country.currency,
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
  return { TRADE_CATALOG, COUNTRY_PROFILES };
}
