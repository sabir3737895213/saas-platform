export interface CountryProfile {
  name: string;
  currency: string;
  vatRate: number;
  laborMultiplier: number;
  materialsMultiplierStandard: number;
  materialsMultiplierPremium: number;
  languages: string[];
  notes: string;
}

export const COUNTRY_PROFILES: Record<string, CountryProfile> = {
  CH: {
    name: "Switzerland",
    currency: "CHF",
    vatRate: 7.7,
    laborMultiplier: 1.8,
    materialsMultiplierStandard: 1.4,
    materialsMultiplierPremium: 2.0,
    languages: ["FR", "DE", "IT"],
    notes: "Switzerland has high labor costs and strict building regulations. Prices significantly above European average.",
  },
  FR: {
    name: "France",
    currency: "EUR",
    vatRate: 20,
    laborMultiplier: 1.0,
    materialsMultiplierStandard: 1.0,
    materialsMultiplierPremium: 1.5,
    languages: ["FR"],
    notes: "France is the baseline reference market. Taux de TVA réduit 10% applicable for renovation work on primary residences.",
  },
  ES: {
    name: "Spain",
    currency: "EUR",
    vatRate: 10,
    laborMultiplier: 0.75,
    materialsMultiplierStandard: 0.85,
    materialsMultiplierPremium: 1.2,
    languages: ["ES"],
    notes: "Spain benefits from reduced VAT (10%) on construction. Labor costs below French average.",
  },
  BE: {
    name: "Belgium",
    currency: "EUR",
    vatRate: 21,
    laborMultiplier: 1.1,
    materialsMultiplierStandard: 1.0,
    materialsMultiplierPremium: 1.4,
    languages: ["FR", "NL"],
    notes: "Belgium has high standard VAT but 6% applies to certain renovation work on homes older than 10 years.",
  },
  DE: {
    name: "Germany",
    currency: "EUR",
    vatRate: 19,
    laborMultiplier: 1.2,
    materialsMultiplierStandard: 1.05,
    materialsMultiplierPremium: 1.5,
    languages: ["DE"],
    notes: "Germany has high labor standards and strong unions. Quality and precision expected. Reduced 7% VAT does not apply to construction.",
  },
  PT: {
    name: "Portugal",
    currency: "EUR",
    vatRate: 23,
    laborMultiplier: 0.65,
    materialsMultiplierStandard: 0.8,
    materialsMultiplierPremium: 1.1,
    languages: ["PT"],
    notes: "Portugal has among the lowest labor costs in Western Europe but standard VAT is high at 23%.",
  },
  IT: {
    name: "Italy",
    currency: "EUR",
    vatRate: 22,
    laborMultiplier: 0.9,
    materialsMultiplierStandard: 0.95,
    materialsMultiplierPremium: 1.4,
    languages: ["IT"],
    notes: "Italy offers Superbonus fiscal incentives for energy renovation. Regional pricing differences can be significant.",
  },
  NL: {
    name: "Netherlands",
    currency: "EUR",
    vatRate: 21,
    laborMultiplier: 1.15,
    materialsMultiplierStandard: 1.05,
    materialsMultiplierPremium: 1.45,
    languages: ["NL"],
    notes: "Netherlands has a skilled and organized construction sector. Prices slightly above European average.",
  },
};
