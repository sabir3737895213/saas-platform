export interface TradeBaseRate {
  label: string;
  unit: string;
  laborRate: number;
  materialRate: number;
  laborShare: number;
  description: string;
  parentKey?: string;
  group?: string;
}

export const TRADE_BASE_RATES: Record<string, TradeBaseRate> = {

  // ── PARENT TRADES (12 canonical keys) ──────────────────────────────────────
  tiling:      { label: "Tiling",          unit: "m2",   laborRate: 25,  materialRate: 30,   laborShare: 0.45, description: "Floor/wall tiling (carrelage)", group: "interior" },
  placo:       { label: "Placo/Drywall",   unit: "m2",   laborRate: 20,  materialRate: 15,   laborShare: 0.57, description: "Plasterboard / drywall (placo)", group: "interior" },
  painting:    { label: "Painting",        unit: "m2",   laborRate: 12,  materialRate: 8,    laborShare: 0.60, description: "Wall and ceiling painting (peinture)", group: "interior" },
  plumbing:    { label: "Plumbing",        unit: "hour", laborRate: 65,  materialRate: 0,    laborShare: 1.00, description: "Plumbing installation / repair (plomberie)", group: "systems" },
  electricity: { label: "Electricity",     unit: "unit", laborRate: 80,  materialRate: 30,   laborShare: 0.73, description: "Electrical point installation (électricité)", group: "systems" },
  flooring:    { label: "Flooring",        unit: "m2",   laborRate: 18,  materialRate: 35,   laborShare: 0.34, description: "Floor covering / parquet (revêtement de sol)", group: "interior" },
  masonry:     { label: "Masonry",         unit: "m3",   laborRate: 120, materialRate: 150,  laborShare: 0.44, description: "Masonry / structural work (maçonnerie)", group: "structure" },
  roofing:     { label: "Roofing",         unit: "m2",   laborRate: 35,  materialRate: 40,   laborShare: 0.47, description: "Roofing / waterproofing (toiture)", group: "structure" },
  carpentry:   { label: "Carpentry",       unit: "hour", laborRate: 55,  materialRate: 0,    laborShare: 1.00, description: "Carpentry / joinery (menuiserie)", group: "structure" },
  insulation:  { label: "Insulation",      unit: "m2",   laborRate: 15,  materialRate: 20,   laborShare: 0.43, description: "Thermal / acoustic insulation (isolation)", group: "structure" },
  demolition:  { label: "Demolition",      unit: "m2",   laborRate: 15,  materialRate: 0,    laborShare: 1.00, description: "Demolition / clearance (démolition)", group: "structure" },
  kitchen:     { label: "Kitchen Install", unit: "unit", laborRate: 800, materialRate: 2000, laborShare: 0.29, description: "Kitchen installation (cuisine)", group: "interior" },

  // ── PAINTING sub-trades ────────────────────────────────────────────────────
  painting_prep:          { parentKey: "painting", group: "interior", label: "Surface Preparation",       unit: "m2",   laborRate: 6,  materialRate: 1,  laborShare: 0.86, description: "Sanding, filling cracks, cleaning before painting" },
  painting_primer:        { parentKey: "painting", group: "interior", label: "Primer Coat",               unit: "m2",   laborRate: 4,  materialRate: 3,  laborShare: 0.57, description: "Adhesion primer coat application (sous-couche)" },
  painting_matte:         { parentKey: "painting", group: "interior", label: "2-Coat Matte Finish",       unit: "m2",   laborRate: 10, materialRate: 7,  laborShare: 0.59, description: "Two-coat matte paint finish, interior walls (mat)" },
  painting_satin:         { parentKey: "painting", group: "interior", label: "2-Coat Satin Finish",       unit: "m2",   laborRate: 11, materialRate: 8,  laborShare: 0.58, description: "Two-coat satin finish, bathrooms & woodwork (satiné)" },
  painting_anti_humidity: { parentKey: "painting", group: "interior", label: "Anti-Humidity Treatment",   unit: "m2",   laborRate: 9,  materialRate: 12, laborShare: 0.43, description: "Waterproof anti-humidity coating for damp areas" },
  painting_exterior:      { parentKey: "painting", group: "exterior", label: "Exterior Facade Painting",  unit: "m2",   laborRate: 15, materialRate: 10, laborShare: 0.60, description: "Exterior masonry paint, facade coating (façade)" },
  painting_stucco:        { parentKey: "painting", group: "interior", label: "Venetian Stucco",           unit: "m2",   laborRate: 28, materialRate: 18, laborShare: 0.61, description: "Decorative polished venetian stucco (stuc vénitien)" },
  painting_textured:      { parentKey: "painting", group: "interior", label: "Textured Ceiling Coat",     unit: "m2",   laborRate: 12, materialRate: 9,  laborShare: 0.57, description: "Textured or popcorn ceiling coating (plafond)" },
  painting_anti_crack:    { parentKey: "painting", group: "interior", label: "Anti-Crack Mesh",           unit: "m2",   laborRate: 8,  materialRate: 6,  laborShare: 0.57, description: "Reinforcement mesh over cracks before painting" },
  painting_feature_wall:  { parentKey: "painting", group: "interior", label: "Feature / Accent Wall",     unit: "m2",   laborRate: 20, materialRate: 15, laborShare: 0.57, description: "Premium colour or texture treatment on feature wall" },
  painting_ceiling:       { parentKey: "painting", group: "interior", label: "Ceiling (White 2-Coat)",    unit: "m2",   laborRate: 9,  materialRate: 6,  laborShare: 0.60, description: "Standard two-coat white ceiling finish (plafond blanc)" },

  // ── PLACO/DRYWALL sub-trades ───────────────────────────────────────────────
  placo_partition_single: { parentKey: "placo", group: "interior", label: "Single-Stud Partition 72mm",  unit: "m2",   laborRate: 18, materialRate: 14, laborShare: 0.56, description: "Single-stud metal frame partition, BA13 (cloison simple)" },
  placo_partition_double: { parentKey: "placo", group: "interior", label: "Double-Stud Partition 100mm", unit: "m2",   laborRate: 22, materialRate: 20, laborShare: 0.52, description: "Double-stud partition for improved acoustic (double cloison)" },
  placo_acoustic:         { parentKey: "placo", group: "interior", label: "Acoustic Partition 120mm",    unit: "m2",   laborRate: 24, materialRate: 22, laborShare: 0.52, description: "High-performance acoustic partition (doublure phonique)" },
  placo_fire_rated:       { parentKey: "placo", group: "interior", label: "Fire-Rated Partition EI60",   unit: "m2",   laborRate: 26, materialRate: 25, laborShare: 0.51, description: "Fire-rated plasterboard partition EI30/EI60 (coupe-feu)" },
  placo_ceiling_ba13:     { parentKey: "placo", group: "interior", label: "Suspended Ceiling BA13",      unit: "m2",   laborRate: 20, materialRate: 16, laborShare: 0.56, description: "Metal-framed suspended ceiling with BA13 board" },
  placo_ceiling_acoustic: { parentKey: "placo", group: "interior", label: "Acoustic Suspended Ceiling",  unit: "m2",   laborRate: 24, materialRate: 22, laborShare: 0.52, description: "Acoustic suspended ceiling with mineral wool (faux plafond)" },
  placo_taping:           { parentKey: "placo", group: "interior", label: "Joint Taping & Finishing",    unit: "m2",   laborRate: 10, materialRate: 5,  laborShare: 0.67, description: "Joint tape, filler and final sanding ready for paint (bande/joint)" },
  placo_insulated:        { parentKey: "placo", group: "interior", label: "Insulated Partition (ITK)",   unit: "m2",   laborRate: 25, materialRate: 28, laborShare: 0.47, description: "Partition with integrated thermal insulation (doublage isolant)" },
  placo_moisture:         { parentKey: "placo", group: "interior", label: "Moisture-Resistant Board",    unit: "m2",   laborRate: 22, materialRate: 20, laborShare: 0.52, description: "Hydro-resistant BA13H board for bathrooms & kitchens (hydrofuge)" },

  // ── TILING sub-trades ──────────────────────────────────────────────────────
  tiling_ceramic:         { parentKey: "tiling", group: "interior", label: "Ceramic Tiles — Standard",   unit: "m2",   laborRate: 22, materialRate: 25, laborShare: 0.47, description: "Standard ceramic floor or wall tiles up to 30×30cm" },
  tiling_porcelain:       { parentKey: "tiling", group: "interior", label: "Porcelain Stoneware",        unit: "m2",   laborRate: 28, materialRate: 35, laborShare: 0.44, description: "Porcelain gres cerame, frost-resistant, 30–60cm format" },
  tiling_mosaic:          { parentKey: "tiling", group: "interior", label: "Mosaic Tiles",               unit: "m2",   laborRate: 42, materialRate: 45, laborShare: 0.48, description: "Glass or ceramic mosaic on mesh, complex patterns" },
  tiling_large_format:    { parentKey: "tiling", group: "interior", label: "Large Format Tiles 60×60+",  unit: "m2",   laborRate: 36, materialRate: 50, laborShare: 0.42, description: "Large format porcelain or stone tiles (>60×60cm, rectified)" },
  tiling_marble:          { parentKey: "tiling", group: "interior", label: "Natural Stone & Marble",     unit: "m2",   laborRate: 48, materialRate: 80, laborShare: 0.38, description: "Natural marble, travertine or limestone slab installation" },
  tiling_waterproofing:   { parentKey: "tiling", group: "interior", label: "Bathroom Waterproofing",     unit: "m2",   laborRate: 15, materialRate: 12, laborShare: 0.56, description: "Tanking membrane under tiles (étanchéité douche/bain)" },
  tiling_skirting:        { parentKey: "tiling", group: "interior", label: "Tile Skirting Board",        unit: "ml",   laborRate: 10, materialRate: 8,  laborShare: 0.56, description: "Matching tile skirting (plinthes carrelage) fixed to base" },
  tiling_premium_adhesive:{ parentKey: "tiling", group: "interior", label: "Premium Adhesive & Grout",   unit: "m2",   laborRate: 5,  materialRate: 10, laborShare: 0.33, description: "Flexible C2 adhesive + epoxy grout for wet areas" },
  tiling_outdoor:         { parentKey: "tiling", group: "exterior", label: "Outdoor Terrace Tiling",     unit: "m2",   laborRate: 32, materialRate: 40, laborShare: 0.44, description: "Non-slip frost-proof terrace or balcony tiling" },
  tiling_heated_floor:    { parentKey: "tiling", group: "interior", label: "Tile on Heated Screed",      unit: "m2",   laborRate: 30, materialRate: 35, laborShare: 0.46, description: "Tile installation over underfloor heating screed" },

  // ── FLOORING sub-trades ────────────────────────────────────────────────────
  flooring_laminate:       { parentKey: "flooring", group: "interior", label: "Laminate Flooring 8–12mm",   unit: "m2",   laborRate: 14, materialRate: 18, laborShare: 0.44, description: "Click-lock laminate flooring on underlay (stratifié)" },
  flooring_parquet_solid:  { parentKey: "flooring", group: "interior", label: "Solid Hardwood Parquet",     unit: "m2",   laborRate: 28, materialRate: 60, laborShare: 0.32, description: "Solid oak or walnut parquet, glued or nailed (parquet massif)" },
  flooring_parquet_engine: { parentKey: "flooring", group: "interior", label: "Engineered Parquet",         unit: "m2",   laborRate: 22, materialRate: 40, laborShare: 0.35, description: "Multi-layer engineered wood floor (parquet contrecollé)" },
  flooring_vinyl_lvp:      { parentKey: "flooring", group: "interior", label: "Luxury Vinyl Plank (LVP)",   unit: "m2",   laborRate: 12, materialRate: 18, laborShare: 0.40, description: "Click LVP, waterproof, suitable for wet areas (vinyle)" },
  flooring_vinyl_sheet:    { parentKey: "flooring", group: "interior", label: "Vinyl Sheet Flooring",       unit: "m2",   laborRate: 10, materialRate: 12, laborShare: 0.45, description: "Continuous vinyl sheet, glued, seamless (lino)" },
  flooring_epoxy:          { parentKey: "flooring", group: "interior", label: "Epoxy Resin Flooring",       unit: "m2",   laborRate: 30, materialRate: 38, laborShare: 0.44, description: "Self-levelling epoxy resin coat for garages / commercial" },
  flooring_underfloor:     { parentKey: "flooring", group: "interior", label: "Underfloor Heating Screed",  unit: "m2",   laborRate: 22, materialRate: 30, laborShare: 0.42, description: "Liquid anhydrite screed over UFH pipes (chape liquide)" },
  flooring_subfloor:       { parentKey: "flooring", group: "interior", label: "Subfloor Levelling & Prep",  unit: "m2",   laborRate: 18, materialRate: 10, laborShare: 0.64, description: "Floor levelling compound and priming before finishing" },
  flooring_terrace:        { parentKey: "flooring", group: "exterior", label: "Composite Decking",          unit: "m2",   laborRate: 30, materialRate: 50, laborShare: 0.38, description: "Composite or hardwood decking boards on aluminium frame" },

  // ── PLUMBING sub-trades ────────────────────────────────────────────────────
  plumbing_roughin:        { parentKey: "plumbing", group: "systems", label: "Rough-In Supply Pipes",       unit: "hour", laborRate: 60, materialRate: 15, laborShare: 0.80, description: "First-fix water supply pipes, risers and manifolds" },
  plumbing_fixtures:       { parentKey: "plumbing", group: "systems", label: "Fixture Installation",        unit: "hour", laborRate: 65, materialRate: 25, laborShare: 0.72, description: "Second-fix sanitary fixtures (basin, toilet, shower)" },
  plumbing_bathroom_set:   { parentKey: "plumbing", group: "systems", label: "Full Bathroom Plumbing Set",  unit: "unit", laborRate: 800,materialRate: 400,laborShare: 0.67, description: "Complete bathroom plumbing including all sanitary fixtures" },
  plumbing_kitchen:        { parentKey: "plumbing", group: "systems", label: "Kitchen Sink & Dishwasher",   unit: "unit", laborRate: 250,materialRate: 100,laborShare: 0.71, description: "Kitchen plumbing connections (évier, lave-vaisselle)" },
  plumbing_radiator:       { parentKey: "plumbing", group: "systems", label: "Radiator Installation",       unit: "unit", laborRate: 180,materialRate: 200,laborShare: 0.47, description: "Radiator hanging, balancing valves and bleed (radiateur)" },
  plumbing_ufh:            { parentKey: "plumbing", group: "systems", label: "Underfloor Heating Circuit",  unit: "m2",   laborRate: 35, materialRate: 30, laborShare: 0.54, description: "UFH pipe loops per m2 of heated area (plancher chauffant)" },
  plumbing_drainage:       { parentKey: "plumbing", group: "systems", label: "Drainage & Soil Pipe",        unit: "ml",   laborRate: 45, materialRate: 20, laborShare: 0.69, description: "Waste drainage pipes, soil stack and connections" },
  plumbing_boiler:         { parentKey: "plumbing", group: "systems", label: "Boiler Installation",         unit: "unit", laborRate: 600,materialRate: 1200,laborShare: 0.33, description: "Gas or heat-pump boiler installation (chaudière)" },
  plumbing_shower_set:     { parentKey: "plumbing", group: "systems", label: "Shower Enclosure & Tray",     unit: "unit", laborRate: 300,materialRate: 500,laborShare: 0.38, description: "Shower tray, glass screen and thermostatic valve" },

  // ── ELECTRICITY sub-trades ─────────────────────────────────────────────────
  electricity_panel:       { parentKey: "electricity", group: "systems", label: "Distribution Panel",        unit: "unit", laborRate: 400,materialRate: 300,laborShare: 0.57, description: "Consumer unit / fuse board upgrade with RCD (tableau électrique)" },
  electricity_circuit:     { parentKey: "electricity", group: "systems", label: "Circuit Wiring",            unit: "unit", laborRate: 180,materialRate: 80, laborShare: 0.69, description: "Complete circuit from panel: cable, conduit, breaker" },
  electricity_socket:      { parentKey: "electricity", group: "systems", label: "Socket Outlet",             unit: "unit", laborRate: 55, materialRate: 25, laborShare: 0.69, description: "Double socket outlet with earth, flush or surface-mount" },
  electricity_lighting:    { parentKey: "electricity", group: "systems", label: "Lighting Point",            unit: "unit", laborRate: 60, materialRate: 30, laborShare: 0.67, description: "Ceiling rose or wall light point with switch (point lumineux)" },
  electricity_low_current: { parentKey: "electricity", group: "systems", label: "Low Current Point",         unit: "unit", laborRate: 50, materialRate: 20, laborShare: 0.71, description: "TV aerial, data (RJ45), telephone or doorbell point" },
  electricity_motion:      { parentKey: "electricity", group: "systems", label: "Motion & Automation",       unit: "unit", laborRate: 80, materialRate: 60, laborShare: 0.57, description: "Motion sensor, dimmer, smart switch or automation relay" },
  electricity_ev_charger:  { parentKey: "electricity", group: "systems", label: "EV Charger Installation",   unit: "unit", laborRate: 300,materialRate: 500,laborShare: 0.38, description: "Home EV charging point (IRVE), dedicated circuit" },
  electricity_smoke:       { parentKey: "electricity", group: "systems", label: "Smoke & CO Detector",       unit: "unit", laborRate: 40, materialRate: 35, laborShare: 0.53, description: "Interconnected smoke or CO detector, mains-powered" },
  electricity_earth:       { parentKey: "electricity", group: "systems", label: "Earthing System",           unit: "unit", laborRate: 200,materialRate: 120,laborShare: 0.63, description: "Earth electrode rod or earthing loop, TN-S system" },

  // ── MASONRY sub-trades ─────────────────────────────────────────────────────
  masonry_brick:           { parentKey: "masonry", group: "structure", label: "Brick/Block Wall",            unit: "m3",   laborRate: 100,materialRate: 140,laborShare: 0.42, description: "Load-bearing brick or concrete block wall construction" },
  masonry_concrete:        { parentKey: "masonry", group: "structure", label: "Concrete Slab Pour",          unit: "m3",   laborRate: 130,materialRate: 160,laborShare: 0.45, description: "Reinforced concrete slab or beam pour (béton armé)" },
  masonry_opening:         { parentKey: "masonry", group: "structure", label: "Door/Window Opening",         unit: "unit", laborRate: 800,materialRate: 300,laborShare: 0.73, description: "Create new opening in structural wall with RSJ lintel" },
  masonry_reinforcement:   { parentKey: "masonry", group: "structure", label: "Steel Reinforcement",         unit: "m3",   laborRate: 90, materialRate: 200,laborShare: 0.31, description: "HA steel bar placement for reinforced concrete" },
  masonry_render:          { parentKey: "masonry", group: "exterior", label: "Cement Render (Enduit)",       unit: "m2",   laborRate: 18, materialRate: 12, laborShare: 0.60, description: "External or internal cement render (enduit de façade)" },
  masonry_screed:          { parentKey: "masonry", group: "interior", label: "Floor Screed",                 unit: "m2",   laborRate: 16, materialRate: 18, laborShare: 0.47, description: "Sand/cement floor screed, minimum 40mm thick (chape)" },
  masonry_waterproofing:   { parentKey: "masonry", group: "structure", label: "Foundation Waterproofing",    unit: "m2",   laborRate: 22, materialRate: 25, laborShare: 0.47, description: "Tanking membrane or crystalline waterproofing on walls" },
  masonry_lintel:          { parentKey: "masonry", group: "structure", label: "Lintel Installation",         unit: "unit", laborRate: 400,materialRate: 250,laborShare: 0.62, description: "Steel RSJ or concrete lintel over opening (linteau)" },

  // ── ROOFING sub-trades ─────────────────────────────────────────────────────
  roofing_tiles_clay:      { parentKey: "roofing", group: "structure", label: "Clay Roof Tiles",             unit: "m2",   laborRate: 30, materialRate: 40, laborShare: 0.43, description: "Traditional clay or terracotta roof tile laying (tuile)" },
  roofing_tiles_slate:     { parentKey: "roofing", group: "structure", label: "Natural Slate Roof",          unit: "m2",   laborRate: 38, materialRate: 60, laborShare: 0.39, description: "Natural Welsh or Spanish slate fixing (ardoise)" },
  roofing_membrane_epdm:   { parentKey: "roofing", group: "structure", label: "EPDM Flat Roof Membrane",     unit: "m2",   laborRate: 22, materialRate: 30, laborShare: 0.42, description: "EPDM or TPO waterproof membrane for flat roofs (toiture plate)" },
  roofing_membrane_bitu:   { parentKey: "roofing", group: "structure", label: "Bitumen Felt Waterproofing",  unit: "m2",   laborRate: 18, materialRate: 22, laborShare: 0.45, description: "SBS/APP modified bitumen felt, torch-applied (bitume)" },
  roofing_insulation:      { parentKey: "roofing", group: "structure", label: "Sarking Roof Insulation",     unit: "m2",   laborRate: 20, materialRate: 28, laborShare: 0.42, description: "Rigid sarking board or PIR insulation above rafters" },
  roofing_gutters:         { parentKey: "roofing", group: "exterior", label: "Gutters & Downpipes",          unit: "ml",   laborRate: 25, materialRate: 20, laborShare: 0.56, description: "PVC or aluminium gutter and downpipe installation" },
  roofing_velux:           { parentKey: "roofing", group: "structure", label: "Velux / Skylight",            unit: "unit", laborRate: 400,materialRate: 600,laborShare: 0.40, description: "Roof window installation including flashing (fenêtre de toit)" },
  roofing_repair:          { parentKey: "roofing", group: "structure", label: "Partial Roof Repair",         unit: "hour", laborRate: 50, materialRate: 15, laborShare: 0.77, description: "Tile replacement, repointing or localised leak repair" },
  roofing_chimney:         { parentKey: "roofing", group: "structure", label: "Chimney Flashing & Repointing",unit: "unit",laborRate: 350,materialRate: 120,laborShare: 0.74, description: "Lead flashing, repointing and chimney stack repair (cheminée)" },

  // ── CARPENTRY sub-trades ───────────────────────────────────────────────────
  carpentry_door_int:      { parentKey: "carpentry", group: "interior", label: "Interior Door Installation",  unit: "unit", laborRate: 180,materialRate: 250,laborShare: 0.42, description: "Solid or hollow core door with frame, architrave and hardware" },
  carpentry_door_ext:      { parentKey: "carpentry", group: "exterior", label: "Exterior Door Installation",  unit: "unit", laborRate: 260,materialRate: 600,laborShare: 0.30, description: "Insulated external door with frame, threshold and seals" },
  carpentry_windows:       { parentKey: "carpentry", group: "exterior", label: "Window Frame Installation",   unit: "unit", laborRate: 300,materialRate: 800,laborShare: 0.27, description: "PVC, aluminium or timber window frame and glazing" },
  carpentry_wardrobe:      { parentKey: "carpentry", group: "interior", label: "Built-In Wardrobe",           unit: "ml",   laborRate: 300,materialRate: 400,laborShare: 0.43, description: "Custom fitted wardrobe with sliding or hinged doors (armoire)" },
  carpentry_staircase:     { parentKey: "carpentry", group: "interior", label: "Staircase Construction",      unit: "unit", laborRate: 2000,materialRate:2500,laborShare: 0.44, description: "Timber staircase with balustrade and handrail (escalier)" },
  carpentry_skirting:      { parentKey: "carpentry", group: "interior", label: "Skirting Board",              unit: "ml",   laborRate: 12, materialRate: 8,  laborShare: 0.60, description: "MDF or timber skirting board, mitred corners (plinthe)" },
  carpentry_shelving:      { parentKey: "carpentry", group: "interior", label: "Custom Shelving Unit",        unit: "unit", laborRate: 250,materialRate: 150,laborShare: 0.63, description: "Bespoke shelving in alcove or freestanding (étagères)" },
  carpentry_cladding:      { parentKey: "carpentry", group: "exterior", label: "Exterior Cladding",           unit: "m2",   laborRate: 40, materialRate: 55, laborShare: 0.42, description: "Timber, fibre cement or composite exterior cladding (bardage)" },
  carpentry_mouldings:     { parentKey: "carpentry", group: "interior", label: "Cornices & Mouldings",        unit: "ml",   laborRate: 18, materialRate: 10, laborShare: 0.64, description: "Plaster or polyurethane cornices and ceiling roses (moulures)" },

  // ── INSULATION sub-trades ──────────────────────────────────────────────────
  insulation_ext_wall:     { parentKey: "insulation", group: "exterior", label: "External Wall Insulation ITE", unit: "m2",  laborRate: 22, materialRate: 35, laborShare: 0.39, description: "External insulation composite system (ITE/ETICS)" },
  insulation_int_wall:     { parentKey: "insulation", group: "interior", label: "Internal Wall Insulation",   unit: "m2",   laborRate: 15, materialRate: 20, laborShare: 0.43, description: "Internal insulated lining (doublage intérieur ITI)" },
  insulation_attic_blown:  { parentKey: "insulation", group: "structure", label: "Blown Attic Insulation",    unit: "m2",   laborRate: 8,  materialRate: 12, laborShare: 0.40, description: "Machine-blown cellulose or mineral wool (soufflage combles)" },
  insulation_roof_rafter:  { parentKey: "insulation", group: "structure", label: "Between-Rafter Insulation", unit: "m2",   laborRate: 18, materialRate: 22, laborShare: 0.45, description: "Rigid PIR or mineral wool between roof rafters (entre-chevrons)" },
  insulation_acoustic:     { parentKey: "insulation", group: "interior", label: "Acoustic Floor Underlay",    unit: "m2",   laborRate: 10, materialRate: 15, laborShare: 0.40, description: "Impact sound insulation mat under screed or flooring" },
  insulation_thermal_bridge:{ parentKey: "insulation", group: "structure", label: "Thermal Bridge Treatment", unit: "ml",   laborRate: 20, materialRate: 15, laborShare: 0.57, description: "Compriband, thermally broken brackets at junctions" },
  insulation_vapor:        { parentKey: "insulation", group: "structure", label: "Vapour Control Membrane",   unit: "m2",   laborRate: 6,  materialRate: 8,  laborShare: 0.43, description: "Airtight vapour control layer with taped joints" },
  insulation_floor_slab:   { parentKey: "insulation", group: "structure", label: "Floor Slab Insulation",     unit: "m2",   laborRate: 12, materialRate: 18, laborShare: 0.40, description: "Extruded polystyrene (XPS) under ground-floor slab" },

  // ── DEMOLITION sub-trades ──────────────────────────────────────────────────
  demolition_wall:         { parentKey: "demolition", group: "structure", label: "Non-Structural Wall Removal", unit: "m2",  laborRate: 18, materialRate: 2,  laborShare: 0.90, description: "Break out plasterboard or block partition wall" },
  demolition_floor:        { parentKey: "demolition", group: "interior", label: "Floor Covering Removal",     unit: "m2",   laborRate: 10, materialRate: 1,  laborShare: 0.91, description: "Strip existing carpet, tile, laminate or vinyl floor" },
  demolition_ceiling:      { parentKey: "demolition", group: "interior", label: "Ceiling Removal",            unit: "m2",   laborRate: 12, materialRate: 1,  laborShare: 0.92, description: "Remove existing ceiling board, battens or coving" },
  demolition_kitchen:      { parentKey: "demolition", group: "interior", label: "Kitchen Strip-Out",          unit: "unit", laborRate: 400,materialRate: 50, laborShare: 0.89, description: "Full kitchen strip-out — units, worktop, appliances" },
  demolition_bathroom:     { parentKey: "demolition", group: "interior", label: "Bathroom Strip-Out",         unit: "unit", laborRate: 350,materialRate: 50, laborShare: 0.88, description: "Full bathroom strip-out — sanitary ware, tiles, floor" },
  demolition_windows:      { parentKey: "demolition", group: "exterior", label: "Window/Door Removal",        unit: "unit", laborRate: 120,materialRate: 10, laborShare: 0.92, description: "Remove existing window or door frame and infill" },
  demolition_waste:        { parentKey: "demolition", group: "structure", label: "Waste Disposal & Skip Hire", unit: "m3",  laborRate: 20, materialRate: 40, laborShare: 0.33, description: "Segregated waste, skip hire and licensed disposal (benne)" },
  demolition_asbestos:     { parentKey: "demolition", group: "structure", label: "Asbestos Removal",          unit: "m2",   laborRate: 80, materialRate: 40, laborShare: 0.67, description: "Licensed asbestos encapsulation or removal (amiante)" },

  // ── KITCHEN sub-trades ─────────────────────────────────────────────────────
  kitchen_design:          { parentKey: "kitchen", group: "interior", label: "Kitchen Design & Planning",    unit: "unit", laborRate: 500,materialRate: 0,    laborShare: 1.00, description: "Measured survey, 3D design, spec and installation plan" },
  kitchen_carcasses:       { parentKey: "kitchen", group: "interior", label: "Cabinet Carcass Assembly",     unit: "unit", laborRate: 300,materialRate: 800,  laborShare: 0.27, description: "Base and wall unit assembly, plumbing and fixing" },
  kitchen_worktop_stone:   { parentKey: "kitchen", group: "interior", label: "Stone Worktop",                unit: "ml",   laborRate: 150,materialRate: 500,  laborShare: 0.23, description: "Quartz, granite or Corian worktop templated and installed" },
  kitchen_worktop_wood:    { parentKey: "kitchen", group: "interior", label: "Solid Wood Worktop",           unit: "ml",   laborRate: 100,materialRate: 300,  laborShare: 0.25, description: "Oak or walnut butcher-block worktop, oiled finish" },
  kitchen_appliances:      { parentKey: "kitchen", group: "interior", label: "Appliance Connection",         unit: "unit", laborRate: 200,materialRate: 0,    laborShare: 1.00, description: "Oven, hob, hood, dishwasher, fridge — connection & testing" },
  kitchen_splashback:      { parentKey: "kitchen", group: "interior", label: "Splashback (Tiles or Glass)",  unit: "m2",   laborRate: 40, materialRate: 45,  laborShare: 0.47, description: "Tiled or glass splashback above worktop" },
  kitchen_island:          { parentKey: "kitchen", group: "interior", label: "Kitchen Island",               unit: "unit", laborRate: 800,materialRate: 1000, laborShare: 0.44, description: "Freestanding or built-in kitchen island with services" },
  kitchen_lighting:        { parentKey: "kitchen", group: "interior", label: "Under-Cabinet LED Lighting",   unit: "ml",   laborRate: 35, materialRate: 40,  laborShare: 0.47, description: "LED strip or spotlight under wall cabinets (éclairage)" },
};

export const TRADE_KEYS = Object.keys(TRADE_BASE_RATES);

export const PARENT_TRADE_KEYS = TRADE_KEYS.filter((k) => !TRADE_BASE_RATES[k].parentKey);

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
): Record<string, { unit: string; laborRate: number; materialRate: number; totalRate: number; laborShare: number; label: string; description: string; parentKey?: string; group?: string }> {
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
      laborShare: base.laborShare ?? 0.7,
      parentKey: base.parentKey,
      group: base.group,
    };
  }
  return result;
}
