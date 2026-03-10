import type { TradeBaseRate } from "./adjustedMatrix.js";

/**
 * Enterprise trade catalog extension.
 * Add new sub-trades here — they are automatically merged into TRADE_BASE_RATES
 * at module init time via Object.assign in adjustedMatrix.ts.
 * Never re-declare keys that already exist in adjustedMatrix.ts.
 */
export const EXTENDED_TRADE_RATES: Record<string, TradeBaseRate> = {

  // ── Additional CARPENTRY sub-trades (23 → 28 total) ────────────────────────
  carpentry_sliding_door:       { parentKey: "carpentry", group: "interior", label: "Sliding Door System",          unit: "unit", laborRate: 250, materialRate: 350, laborShare: 0.42, description: "Sliding door on concealed track with soft-close buffers, glass or timber leaf" },
  carpentry_pocket_door:        { parentKey: "carpentry", group: "interior", label: "Pocket Door Frame & Leaf",     unit: "unit", laborRate: 300, materialRate: 400, laborShare: 0.43, description: "Concealed pocket door frame built into stud partition with pre-hung door leaf" },
  carpentry_attic_hatch:        { parentKey: "carpentry", group: "interior", label: "Attic Hatch & Loft Ladder",    unit: "unit", laborRate: 200, materialRate: 300, laborShare: 0.40, description: "Insulated loft hatch frame with folding timber or aluminium attic ladder" },
  carpentry_window_board:       { parentKey: "carpentry", group: "interior", label: "Window Board / Internal Cill", unit: "ml",   laborRate: 35,  materialRate: 45,  laborShare: 0.44, description: "Solid hardwood or moisture-resistant MDF window board fixed and scribed level" },
  carpentry_boxing:             { parentKey: "carpentry", group: "interior", label: "Pipe & Beam Boxing",           unit: "ml",   laborRate: 40,  materialRate: 25,  laborShare: 0.62, description: "MDF or plywood box casing around exposed pipes, steel beams or ductwork runs" },

  // ── Additional INSULATION sub-trades (22 → 28 total) ───────────────────────
  insulation_internal_wall:     { parentKey: "insulation", group: "interior", label: "Internal Wall Insulation",    unit: "m2",   laborRate: 18,  materialRate: 28,  laborShare: 0.39, description: "Rigid PIR or mineral wool boards fixed to inner leaf of external wall" },
  insulation_loft_loose_fill:   { parentKey: "insulation", group: "structure", label: "Loft Loose-Fill Top-Up",    unit: "m2",   laborRate: 6,   materialRate: 8,   laborShare: 0.43, description: "Blown loose-fill cellulose or mineral wool topping-up existing loft insulation" },
  insulation_floor_batten:      { parentKey: "insulation", group: "interior", label: "Battened Floor Insulation",   unit: "m2",   laborRate: 20,  materialRate: 22,  laborShare: 0.48, description: "Battened floor void with mineral wool slabs between battens under deck boarding" },
  insulation_window_reveals:    { parentKey: "insulation", group: "interior", label: "Window Reveal Insulation",    unit: "unit", laborRate: 35,  materialRate: 20,  laborShare: 0.64, description: "PIR board lining into window and door reveals to eliminate cold bridging" },
  insulation_cold_bridge_tape:  { parentKey: "insulation", group: "interior", label: "Cold Bridge Sealing Tape",    unit: "ml",   laborRate: 5,   materialRate: 4,   laborShare: 0.56, description: "Self-adhesive airtight tape applied over junctions and service penetrations" },
  insulation_ite_rail:          { parentKey: "insulation", group: "exterior", label: "ITE Rail & Board System",     unit: "m2",   laborRate: 22,  materialRate: 40,  laborShare: 0.35, description: "External wall insulation on aluminium rail system with mineral wool board" },

  // ── Additional PLACO sub-trades (24 → 26 total) ─────────────────────────────
  placo_access_panel:           { parentKey: "placo", group: "interior", label: "Access Panel / Service Hatch",    unit: "unit", laborRate: 80,  materialRate: 60,  laborShare: 0.57, description: "Flush-fit access hatch in plasterboard ceiling or wall for concealed services" },
  placo_radius_wall:            { parentKey: "placo", group: "interior", label: "Curved / Radius Partition",       unit: "m2",   laborRate: 45,  materialRate: 22,  laborShare: 0.67, description: "Curved plasterboard partition on kerf-cut or purpose-made flexible track" },

  // ── Additional TILING sub-trades (24 → 26 total) ────────────────────────────
  tiling_quarry:                { parentKey: "tiling", group: "interior", label: "Quarry / Terracotta Tile",       unit: "m2",   laborRate: 28,  materialRate: 20,  laborShare: 0.58, description: "Unglazed quarry or terracotta floor tile set in cement mortar, butt-jointed" },
  tiling_anti_slip:             { parentKey: "tiling", group: "exterior", label: "Anti-Slip Safety Tile",          unit: "m2",   laborRate: 30,  materialRate: 28,  laborShare: 0.52, description: "R11/R12 rated anti-slip tile for wet rooms, ramps and external entrance stairs" },

  // ── Additional FLOORING sub-trades (24 → 26 total) ──────────────────────────
  flooring_rubber:              { parentKey: "flooring", group: "interior", label: "Rubber Flooring",              unit: "m2",   laborRate: 16,  materialRate: 30,  laborShare: 0.35, description: "Rolled or interlocking rubber sheet for gyms, plant rooms and play areas" },
  flooring_bamboo:              { parentKey: "flooring", group: "interior", label: "Bamboo Flooring",              unit: "m2",   laborRate: 18,  materialRate: 28,  laborShare: 0.39, description: "Horizontal or strand-woven bamboo board, floating click-lock installation" },

};
