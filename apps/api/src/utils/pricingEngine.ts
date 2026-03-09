import { createRequire } from "module";

const _require = createRequire(import.meta.url);

const { WORK_STAGES: _rawStages } = _require("../config/workStages.js") as {
  WORK_STAGES: Record<string, Array<{ id: string; title: string; description: string; unit?: string; notes?: string; qualityChecks?: string[] }>>;
};
const WORK_STAGES = _rawStages;

const TRADE_STAGE_ALIASES: Record<string, string> = {
  plaster_drywall: "placo",
  kitchen_install: "kitchen",
};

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
  city?: string;
  marginPct?: number;
  vatOverride?: number;
  vatType?: "standard" | "reduced";
}

export interface WorkStage {
  id: string;
  title: string;
  description: string;
  unit?: string;
  notes?: string;
  qualityChecks?: string[];
}

export interface LineTrace {
  formula: string;
  baseRate: number;
  locationMultiplier: number;
  marginPct: number;
  unitPrice: number;
  lineTotal: number;
  wastageFactorPct?: number;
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
  trace: LineTrace;
  stages: WorkStage[];
}

export interface EstimateResult {
  countryId: string;
  countryName: string;
  currency: string;
  cityType: string;
  locale: string;
  marginPct: number;
  lines: LineResult[];
  subtotalExclVat: number;
  vatRate: number;
  vatRateApplied: number;
  vatAmount: number;
  totalInclVat: number;
}

export interface PricingEngineError {
  error: string;
}

const COUNTRY_LOCALE: Record<string, string> = {
  AT: "de-AT", BE: "fr-BE", BG: "bg-BG", CH: "de-CH", CZ: "cs-CZ",
  DE: "de-DE", DK: "da-DK", ES: "es-ES", FI: "fi-FI", FR: "fr-FR",
  GB: "en-GB", GR: "el-GR", HR: "hr-HR", HU: "hu-HU", IE: "en-IE",
  IT: "it-IT", LU: "fr-LU", MA: "fr-MA", NL: "nl-NL", NO: "nb-NO",
  PL: "pl-PL", PT: "pt-PT", RO: "ro-RO", RS: "sr-RS", SE: "sv-SE",
  SI: "sl-SI", SK: "sk-SK", TR: "tr-TR", US: "en-US",
};

const COUNTRY_CAPITALS: Record<string, string> = {
  AT: "vienna", BE: "brussels", BG: "sofia", CH: "bern", CZ: "prague",
  DE: "berlin", DK: "copenhagen", ES: "madrid", FI: "helsinki", FR: "paris",
  GB: "london", GR: "athens", HR: "zagreb", HU: "budapest", IE: "dublin",
  IT: "rome", LU: "luxembourg", MA: "rabat", NL: "amsterdam", NO: "oslo",
  PL: "warsaw", PT: "lisbon", RO: "bucharest", RS: "belgrade", SE: "stockholm",
  SI: "ljubljana", SK: "bratislava", TR: "ankara", US: "washington",
};

const MAJOR_CITIES = new Set<string>([
  "barcelona", "valencia", "seville", "bilbao", "zaragoza", "malaga",
  "lyon", "marseille", "toulouse", "nice", "nantes", "bordeaux", "strasbourg",
  "munich", "hamburg", "frankfurt", "cologne", "stuttgart", "düsseldorf",
  "milan", "naples", "turin", "palermo", "genoa",
  "casablanca", "fes", "marrakech", "tangier",
  "zurich", "geneva", "lausanne", "basel",
  "rotterdam", "antwerp", "ghent",
  "porto", "braga",
  "krakow", "wroclaw", "poznan", "lodz",
  "constanta", "cluj-napoca", "timisoara",
  "gothenburg", "malmo",
  "birmingham", "manchester", "leeds", "glasgow", "edinburgh", "bristol",
  "los angeles", "chicago", "houston", "phoenix", "philadelphia",
]);

export function resolveCityType(
  cityName: string,
  countryId: string,
): "capital" | "majorCity" | "midCity" | "rural" {
  const lower = cityName.toLowerCase().trim();
  if (!lower) return "midCity";
  const capital = COUNTRY_CAPITALS[countryId.toUpperCase()];
  if (capital && lower === capital) return "capital";
  if (MAJOR_CITIES.has(lower)) return "majorCity";
  return "midCity";
}

export function computeEstimate(input: EstimateInput): EstimateResult | PricingEngineError {
  const {
    countryId,
    lineItems,
    cityType: cityTypeInput,
    city,
    marginPct = 0,
    vatOverride,
    vatType = "standard",
  } = input;

  const cityType: "capital" | "majorCity" | "midCity" | "rural" =
    cityTypeInput ?? (city ? resolveCityType(city, countryId) : "midCity");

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

    const trace: LineTrace = {
      formula: `unitPrice = baseRate(${baseRate}) × locMult(${locationMultiplier}) × (1 + margin(${marginPct})) = ${unitPrice}; lineTotal = qty(${item.quantity}) × unitPrice(${unitPrice}) = ${lineTotal}`,
      baseRate,
      locationMultiplier,
      marginPct,
      unitPrice,
      lineTotal,
      wastageFactorPct: item.wastageFactorPct,
    };

    const stageKey = TRADE_STAGE_ALIASES[item.tradeId] ?? item.tradeId;
    const stages: WorkStage[] = WORK_STAGES[stageKey] ?? [];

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
      trace,
      stages,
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

  const locale = COUNTRY_LOCALE[countryId] ?? "en-GB";

  return {
    countryId,
    countryName: profile.name,
    currency: profile.currency,
    cityType,
    locale,
    marginPct,
    lines,
    subtotalExclVat,
    vatRate,
    vatRateApplied: vatRate,
    vatAmount,
    totalInclVat,
  };
}

export function buildQuoteContext(input: EstimateInput): EstimateResult | PricingEngineError {
  const { city, countryId } = input;
  const resolvedCityType: "capital" | "majorCity" | "midCity" | "rural" =
    input.cityType ?? (city ? resolveCityType(city, countryId) : "midCity");
  return computeEstimate({ ...input, cityType: resolvedCityType, city: undefined });
}

export function getCatalog() {
  return {
    TRADE_CATALOG: Object.values(TRADE_CATALOG),
    COUNTRY_PROFILES: Object.values(COUNTRY_PROFILES),
  };
}
