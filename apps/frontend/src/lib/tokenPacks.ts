export const TOKEN_PACKS = [
  { key: "starter", label: "Starter",    tokens: 10_000,  price: 10  },
  { key: "growth",  label: "Growth",     tokens: 50_000,  price: 50  },
  { key: "scale",   label: "Scale",      tokens: 200_000, price: 200 },
  { key: "power",   label: "Power",      tokens: 500_000, price: 500 },
] as const;

export type PackKey = typeof TOKEN_PACKS[number]["key"];
