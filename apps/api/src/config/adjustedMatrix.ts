export interface TradeBaseRate {
  label: string;
  unit: string;
  laborRate: number;
  materialRate: number;
  description: string;
}

export const TRADE_BASE_RATES: Record<string, TradeBaseRate> = {
  tiling:      { label: "Tiling",          unit: "m2",   laborRate: 25,  materialRate: 30,   description: "Floor/wall tiling (carrelage)" },
  placo:       { label: "Placo/Drywall",   unit: "m2",   laborRate: 20,  materialRate: 15,   description: "Plasterboard / drywall (placo)" },
  painting:    { label: "Painting",        unit: "m2",   laborRate: 12,  materialRate: 8,    description: "Wall and ceiling painting (peinture)" },
  plumbing:    { label: "Plumbing",        unit: "hour", laborRate: 65,  materialRate: 0,    description: "Plumbing installation / repair (plomberie)" },
  electricity: { label: "Electricity",     unit: "unit", laborRate: 80,  materialRate: 30,   description: "Electrical point installation (électricité)" },
  flooring:    { label: "Flooring",        unit: "m2",   laborRate: 18,  materialRate: 35,   description: "Floor covering / parquet (revêtement de sol)" },
  masonry:     { label: "Masonry",         unit: "m3",   laborRate: 120, materialRate: 150,  description: "Masonry / structural work (maçonnerie)" },
  roofing:     { label: "Roofing",         unit: "m2",   laborRate: 35,  materialRate: 40,   description: "Roofing / waterproofing (toiture)" },
  carpentry:   { label: "Carpentry",       unit: "hour", laborRate: 55,  materialRate: 0,    description: "Carpentry / joinery (menuiserie)" },
  insulation:  { label: "Insulation",      unit: "m2",   laborRate: 15,  materialRate: 20,   description: "Thermal / acoustic insulation (isolation)" },
  demolition:  { label: "Demolition",      unit: "m2",   laborRate: 15,  materialRate: 0,    description: "Demolition / clearance (démolition)" },
  kitchen:     { label: "Kitchen Install", unit: "unit", laborRate: 800, materialRate: 2000, description: "Kitchen installation (cuisine)" },
};

export const TRADE_KEYS = Object.keys(TRADE_BASE_RATES);

export const CITY_MULTIPLIERS: Record<string, number> = {
  paris: 1.35, lyon: 1.12, bordeaux: 1.08, marseille: 1.02,
  toulouse: 1.05, nice: 1.10, nantes: 1.03, strasbourg: 1.06, lille: 1.06,
  zurich: 1.25, geneve: 1.30, lausanne: 1.22, bern: 1.10, bale: 1.15,
  berlin: 1.10, munich: 1.28, hamburg: 1.18, frankfurt: 1.22, cologne: 1.14, köln: 1.14,
  madrid: 1.18, barcelona: 1.22, seville: 0.95, sevilla: 0.95, valencia: 0.98, bilbao: 1.05,
  amsterdam: 1.22, rotterdam: 1.08, "the hague": 1.12, "den haag": 1.12, utrecht: 1.10,
  brussels: 1.18, bruxelles: 1.18, antwerp: 1.08, anvers: 1.08,
  milan: 1.22, milano: 1.22, rome: 1.08, roma: 1.08, turin: 1.12, torino: 1.12,
  lisbon: 1.12, lisboa: 1.12, porto: 0.98,
  casablanca: 1.25, rabat: 1.08, marrakech: 0.92, tanger: 0.95, fez: 0.88,
};

export function getCityMultiplier(city?: string | null): number {
  if (!city) return 1.0;
  return CITY_MULTIPLIERS[city.toLowerCase().trim()] ?? 1.0;
}

export function buildAdjustedMatrix(
  selectedTrades: string[],
  laborMultiplier: number,
  materialMultiplier: number,
  cityMultiplier: number
): Record<string, { unit: string; laborRate: number; materialRate: number; totalRate: number; label: string }> {
  const trades = selectedTrades.length > 0 ? selectedTrades : TRADE_KEYS;
  const result: Record<string, any> = {};
  for (const key of trades) {
    const base = TRADE_BASE_RATES[key];
    if (!base) continue;
    const lr = +(base.laborRate * laborMultiplier * cityMultiplier).toFixed(2);
    const mr = +(base.materialRate * materialMultiplier * cityMultiplier).toFixed(2);
    result[key] = {
      label: base.label,
      description: base.description,
      unit: base.unit,
      laborRate: lr,
      materialRate: mr,
      totalRate: +(lr + mr).toFixed(2),
    };
  }
  return result;
}
