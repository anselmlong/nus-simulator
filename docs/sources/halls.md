# Halls & Residences Dossier (`halls`)

World coordinate convention: `x` = east, `z` = south (metres from origin `lat 1.2966, lon 103.7764`). Photos in this directory are all open-licensed (`<= 1600 px`, `<= 350 KB`).

**Key corrections vs current repo (`building_overrides.json` / `world.json`):**
1. **Ridge View Residential College (RVRC)**: `references/rvrc/ref_01.jpg` (`rvrc-rva-01.jpg`) shows the **2016 Ridge View Annex (RVA, `w546382548`)** with University Hall TCT Wing on the left and **Ridge View Tower (`w427077072`)** on the right — NOT Blocks A–E. New 2006 photos (`rvrc-01..04.jpg`) reveal the real **Ridge View Tower** (8 storeys, coral lower 3 storeys + crisp white upper 5 storeys + red hipped tiled roof + white window hoods) and **Blocks A–E** (red face-brick with white horizontal corridor bands and pitched tiled roofs).
2. **Kuok Foundation House (`w241265457`)**: `building_overrides.json` sets `roof: "flat"` and uniform salmon-pink walls from the close-up sign shot (`kuok-02.jpg`), whereas `kuok-01.jpg` shows **3 linked 8-storey towers with terracotta-red hipped tiled roofs** (white walls in 2006, lower entrance/base painted dusty rose by 2024).
3. **Raffles Hall Communal Hall / Block 1 (`w241265458`)**: `raffles-dining-01.jpg` reveals an iconic **4-bay sawtooth/multi-gable terracotta roof with glazed triangular clerestories** over the dining balcony, not a simple single gable.
4. **PGPR Main Foyer (`w251677507`)**: `pgpr-04.jpg` shows an open silver steel space-frame glass canopy and a golden stacked-stone entrance sign wall.

---

## 1. Prince George's Park Residences (PGPR) *(incl. Pioneer House & Helix House)*

- **world.json id(s) and name**:
  - Named residential blocks (15): `w238932786` `Block 1` (lv 7 / 24.5 m), `w238932783` `Block 2` (lv 7), `w238932785` `Block 3` (lv 7), `w238932792` `Block 4` (lv 7), `w238932778` `Block 5` (lv 7), `w238932780` `Block 6` (lv 7), `w238932775` `Block 7` (lv 7), `w1084099106` `Block 8` (lv 7), `w238932782` `Block 9` (lv 9 / 31.5 m), `w238932777` `Block 10` (lv 9), `w238932781` `Block 11` (lv 9), `w238932776` `Block 12` (lv 9), `w238932768` `Block 13` (lv 14 / 49.0 m), `w238932769` `Block 14` (lv 14 / 49.0 m), `w238932790` `Blk 26` (lv 7).
  - Unnamed residential blocks in PGPR estate (Blocks 15–30 / Pioneer House / Helix House): `w238932766`, `w238932772`, `w238932773`, `w238932774`, `w238932793`, `w238932794` (all lv 7 / 24.5 m in OSM).
  - Amenity & canopy blocks: `w251677507` (unnamed PGPR Foyer canopy, 33.1 × 19.0 m, lv 1 / 3.5 m, in `open_roofs.json`, c = `529.9, 625.9`, DTM ~24.2 m), `w732229814` (unnamed central dining/amenity pavilion, 50.4 × 24.5 m, lv 2 / 8.0 m), `w732229815` `Former Green Canteen` (50.1 × 49.2 m, lv 1 / 4.0 m), `w241523920` (lv 2 / 8.0 m), `w238932795` (lv 2 / 8.0 m).
- **Storeys & height**: 7–9 storeys on typical residential slabs (24.5–31.5 m), rising to **13–14 storeys** on Blocks 13 & 14 / Graduate Student Apartments (49 m, OSM; Architects Vista Pte Ltd, completed 2001/2002).
- **Massing**: Long stepped residential slabs hugging the undulating 7.2-hectare valley around a central terraced pedestrian plaza with water features (`pgpr-01.jpg`, `pgpr-02.jpg`). Blocks step down the hillside in 7- to 9-storey segments joined by open-air cream-painted exterior scissor staircases (`pgpr-02.jpg`, signed `24`). Along the central spine sit low 1–2 storey white curved-roof dining/amenity pavilions (Foodgle Hub / Aircon Canteen) and the huge **space-frame glass foyer canopy** (`w251677507`, `pgpr-04.jpg`).
- **Roof**: Flat roofs topped with signature **cantilevered dark-grey steel pergola trellises** (~3.5 m overhang, projecting above the top floor with stepped/curved profiles following the building curve, `pgpr-01.jpg`, `pgpr-02.jpg`). Stair cores rise ~1 storey above roof parapet; rooftop telecom masts on Block 9/10 (`pgpr-01.jpg`). Main Foyer (`w251677507`) has a dramatic flat **silver-grey tubular steel 3D space-frame supporting clear glass skylight panels** (`pgpr-04.jpg`).
- **Visible elevations**:
  - **Exterior road-facing residential blocks (`pgpr-01.jpg`, NE/N elevation along PGPR drive)**: Alternating bays of pale cream painted render (`~6 m` wide) and crisp white projecting vertical window/balcony bays (`~4.5 m` wide), creating a crisp striped rhythm. Windows are multi-pane dark-framed casements & top-hung awnings grouped into vertical 2-to-3-bay clusters with projecting white slatted metal sunshade canopies & side horizontal fins (`pgpr-01.jpg`, `pgpr-03.jpg`).
  - **Courtyard residential blocks (`pgpr-02.jpg`, `pgpr-03.jpg`)**: Distinct **3-tone colour blocking**: warm **tan/terracotta-beige lower 2–3 storeys (`#9C7E69`)**, **pale cream upper storeys (`#C7BBA6`–`#E6D6B4`)**, and **crisp off-white vertical projecting window stacks (`#D2D4E0`)**. Corner stair towers are fully open on one side showing cream concrete flights, white pipe railings, and warm yellow stairwell lights (`pgpr-02.jpg`). Top-floor corner rooms feature projecting bay-window hoods.
  - **Main Foyer (`pgpr-04.jpg`)**: Tall square cream concrete columns (~0.7 × 0.7 m, ~7 m tall) supporting the space-frame glass roof over a sweeping tiled ramp/concourse, backed by a **~12 m wide × 6 m tall rusticated golden-ochre stacked-stone feature wall** (`#BBBC9D`).
  - **Central pavilion & canteen (`pgpr-02.jpg` left, `pgpr-05.jpg` interior)**: White-plastered 2-storey pavilion with full-height dark-framed glazing facing a reflecting fountain pool and a curved horizontal metal-louvered rooftop screen (`pgpr-02.jpg`); Foodgle Hub interior has a sweeping curved white mezzanine fascia and green plastic dining chairs (`pgpr-05.jpg`).
- **Colours (daylight sampled) & materials**:
  - Lower residential base (L1–L3): `#9C7E69` (warm tan-beige painted render).
  - Upper residential walls: `#C7BBA6` / `#E6D6B4` (pale cream render).
  - Projecting bay stacks: `#D2D4E0` / `#F0F0EE` (cool off-white render & white aluminium sunshades).
  - Roof pergola trellis: dark charcoal steel (`#3C4248`, silver highlights `#CECFD3`).
  - Foyer stone wall: `#BBBC9D` / `#C5AD7D` (split-face golden sandstone).
  - Foyer floor: `#99A190` (grey-green slate stone tiles).
- **Signage**:
  - Foyer stacked-stone wall (`pgpr-04.jpg`): bold dark-bronze 3D serif caps `21, 25, 27, 29, 35, 37 & 39` / `PRINCE GEORGE'S PARK` / `RESIDENCES`.
  - Block numbers painted in dark sans-serif near stairwell base (`24`, `7` visible in `pgpr-02.jpg`).
- **Ground around it**: Sweeping asphalt internal loop road with low cream concrete retaining walls and green tubular railings (`pgpr-01.jpg`), stepped square concrete seating/planter blocks beside a fountain reflecting pool (`pgpr-02.jpg`), geometric grass-and-concrete-grid courtyards with black mushroom bollard lamps (`pgpr-03.jpg`), *Archontophoenix* / *Veitchia* palms and small ornamental *Bucida* / *Tabebuia* trees.
- **Camera estimate (best photo `pgpr-01.jpg`)**: `x ≈ 525, z ≈ 600` (internal driveway north of Blocks 6–9), eye height `~1.6 m`, looking SW (`~225°`) along the curved residential blocks.
- **Confidence & unknowns**: High for residential slab articulation, 3-tone palette, roof pergolas, foyer canopy, and plaza (2008 photos). **Unknown**: Exact exterior updates after Pioneer House & Helix House rebranding (e.g., new signage/paint on Blocks 15–30); appearance of 14-storey Blocks 13 & 14 (`w238932768/69`) and Former Green Canteen (`w732229815`) exterior.

---

## 2. Ridge View Residential College (RVRC)

- **world.json id(s) and name**:
  - `w546382548` `Ridge View Annex (RVA)` (89.3 × 56.0 m, lv 3 / 10.5 m, c = `43.6, -103.5`, DTM ~17.3 m; Blk G, 25 Lower Kent Ridge Rd).
  - `w427077072` `Ridge View Tower` (55.1 × 38.8 m, lv 8 / 28.0 m, c = `42.3, -147.2`, DTM ~16.2 m; Blk F).
  - Low-rise residential blocks (5): `w427077073` `Block A` (51.7 × 34.0 m, lv 5 / 17.5 m), `w427077081` `Block B` (36.8 × 45.9 m, lv 5), `w427077076` `Block C` (45.8 × 45.0 m, lv 5), `w427077083` `Block D` (41.7 × 51.0 m, lv 5), `w427077084` `Block E` (46.6 × 45.4 m, lv 5).
- **Storeys & height**:
  - **RVA (`w546382548`)**: **3 storeys** (~11–12 m to canopy eaves; AWP Pte Ltd, completed 2015–2016; OSM `building:levels=3`).
  - **Ridge View Tower (`w427077072`)**: **8 storeys** (~26–28 m to eaves + hipped roof; OSM `building:levels=8`; confirmed by counting 3 coral + 5 white storeys in `rvrc-01.jpg`).
  - **Blocks A–E**: **3–5 storeys** stepped down the hillside (OSM `building:levels=5`; 3 storeys visible uphill in `rvrc-03.jpg` & `rvrc-04.jpg`).
- **Massing**:
  - **RVA (`rvrc-rva-01.jpg`)**: Modern 3-storey linear learning/communal wing with open-air breezy walkways along its north facade, paired on its east (left) end with a dramatic projecting **2-storey stepped red-brick pavilion crowned by a huge cantilevered flat steel canopy roof** (open-sided rooftop deck under the canopy) and an external open-air steel stair linking the levels.
  - **Ridge View Tower (`rvrc-01.jpg`, `rvrc-02.jpg`)**: Symmetrical 8-storey twin-wing residential tower divided by a recessed central open-air lift/corridor slot, with a blank double-pier entrance elevation on its narrow end (`rvrc-02.jpg`).
  - **Blocks A–E (`rvrc-03.jpg`, `rvrc-04.jpg`)**: Interlocking low-rise red-brick courtyard blocks stepping up the steep Kent Ridge slope behind mature rain trees, linked by stepped covered walkways.
- **Roof**:
  - **RVA (`rvrc-rva-01.jpg`)**: **Flat** dark-charcoal metal fascia & wide cantilevered canopy roof (~3–4 m overhang on east pavilion with perforated slatted skylight bay above open deck) — note `world.json` currently tags `roof: "hip"` on `w546382548`, which is wrong!
  - **Ridge View Tower (`rvrc-01.jpg`)**: **Hipped terracotta-red clay tile roof** (`OSM roof:shape=hipped, roof:colour=#e78c65`) — `world.json` currently tags `roof: "flat"` on `w427077072`, which is wrong!
  - **Blocks A–E (`rvrc-03.jpg`)**: **Low-pitched gabled dark/terracotta clay tile roofs** with wide white overhanging soffit eaves (`OSM roof:shape=gabled, roof:colour=#853d37`).
- **Visible elevations**:
  - **RVA North / NW elevation facing Lower Kent Ridge Rd (`rvrc-rva-01.jpg`)**: 3 storeys (~3.6 m each). Lower 2 storeys feature slender red-brick vertical piers (~5 m bays), crisp white horizontal slab/parapet bands (`~0.8 m` deep) with metal mesh railings, and recessed dark-framed glazing behind open galleries. Level 3 is a continuous glazed studio/dining pavilion with **angled dark-grey raking steel columns** supporting the overhanging charcoal roof fascia. East end pavilion has solid red-brick lower mass + glazed upper corner + slender round dark-grey steel corner columns holding the flat oversailing canopy (~4 m high open deck). Coloured RVRC House banners (`WELCOME`, crest flags) hang along Level 2 railings.
  - **Ridge View Tower N/NE & entrance elevations (`rvrc-01.jpg`, `rvrc-02.jpg`)**: 8 storeys; Levels 1–3 painted warm **dusty coral-terracotta (`#E2B0A3`)**, Levels 4–8 painted **off-white (`#F6F2EF`)**. Regular grid of paired dark-framed rectangular windows (~1.8 m wide × 1.5 m tall, 4 bays per half-wing) each topped by an angled **white metal sunshade awning hood** (`rvrc-01.jpg`). Central recessed vertical slot shows horizontal grey railings and square breeze-block screen at ground level. Entrance end (`rvrc-02.jpg`) has twin blank coral/white piers flanking vertical square openings, curved coral concrete canopy on twin round columns, concrete steps and switchback stainless-railed ramp.
  - **Blocks A–E NW/N elevations (`rvrc-03.jpg`, `rvrc-04.jpg`)**: Red-orange face brick (`#D68366`–`#E7AC95`), continuous dark-framed horizontal window strips with white concrete lintel bands (`rvrc-03.jpg`), bold white horizontal corridor balustrades (`rvrc-04.jpg`), vertical white recessed stair bays, and open white-column ground undercrofts on the downhill edge (`rvrc-04.jpg`).
- **Colours (daylight sampled) & materials**:
  - RVA (`rvrc-rva-01.jpg`): red face brick (`#D68366`), charcoal steel fascia & roof (`#1D1C24`), off-white concrete spandrel bands (`#E8E9EC`).
  - Ridge View Tower (`rvrc-01.jpg`): lower coral-terracotta render (`#E2B0A3`), upper white render (`#F6F2EF`), red clay tile hip roof (`#B55342`).
  - Blocks A–E (`rvrc-03.jpg`): red-terracotta face brick (`#B85E45` / `#E7AC95` in strong sun), white corridor render (`#EFECE6`).
- **Signage**:
  - Ridge View Tower entrance pier (`rvrc-02.jpg`, 2006): dark 3D uppercase `RIDGE VIEW / RESIDENCES` (likely updated to RVRC after 2015 conversion; unverified).
  - RVA Level 2 railings (`rvrc-rva-01.jpg`, 2020): hanging fabric house banners (`WELCOME` + animal house crests).
- **Ground around it**: Wide rolling green lawn embankment along Lower Kent Ridge Rd (`rvrc-rva-01.jpg`, `rvrc-03.jpg`, `rvrc-04.jpg`), massive mature **rain trees (*Samanea saman*)** draped in bird's-nest ferns (*Asplenium nidus*), stepped dark-metal-roofed covered walkways and terracotta-brick open stairways with stainless rails climbing from Lower Kent Ridge Rd (`rvrc-04.jpg`), black-and-white road kerbs.
- **Camera estimate (best photo `rvrc-rva-01.jpg`)**: `x ≈ 35, z ≈ -155` (Lower Kent Ridge Rd north of RVA), eye height `~1.6 m`, looking SSE (`~160°`) at RVA (with UHall TCT Wing on left edge and Ridge View Tower on right edge).
- **Confidence & unknowns**: High for RVA N face (2020), Tower N & entrance faces (2006), and Blocks A–E N/NW faces (2006). **Unknown**: South/rear facades of RVA and Blocks A–E facing the ridge forest; whether Ridge View Tower's coral/white paint or entrance sign changed after 2015 RVRC conversion.

---

## 2a. RVRC, read from the 2022 and 2023 road views (supersedes section 2 where they differ)
KartaView photos, CC BY-SA 4.0; crops in `.audit/realism/refs/ridge-view-annex/` and `ridge-view-tower-blocks/`, one spot each in `campus/halls-east/spots.json`.
- **Annex** (1872649593, 1872648809, 1872646505, 1872650825, 1857576745, 1872648729): three storeys of open galleries, brick piers every 4.25 m, white channels, mesh rails; cream wall and louvres on the lane; the aerial and paths put it about 5 m south-east of its OSM outline.
- **Tower, Block F** (1857576745, 1872651193): three wings, hipped tiled roofs, curved gallery balconies.
- **Blocks C, D, E** (1872651097, 1872651305, 1857577257, 1872651737, 1872651561, 1872651753): three storeys (OSM says five), brick with ribbon windows, white corridor parapets, gable ends with white slots. Blocks A and B were not visible from any road; they repeat C to E.
- **Signs**: stone sign `Ridge View Residential College` with the NUS mark; board `University Hall / Tan Chin Tuan Wing / Car Park 6B / Ridge View Residential College / BLOCK G`; block letters `D`, `E`, `F`; cloth `WELCOME RVRC`; `LOADING AND UNLOADING ONLY`; `Fire Engine Access Keep Clear` (not modelled). The 2006 lettering `RIDGE VIEW RESIDENCES` is gone.

## 3. Raffles Hall & Kuok Foundation House

- **world.json id(s) and name**:
  - `w241265458` `Communal Hall/Block 1` (57.9 × 70.0 m, lv 2 / 7.0 m, c = `-282.8, -370.3`, DTM ~18.0 m).
  - Residential walk-up blocks (5): `w241265455` `Block 2` (lv 3 / 10.5 m), `w241265453` `Block 3` (lv 3), `w241265454` `Block 4` (lv 3), `w1309257814` `Block 5` (lv 3), `w241265456` `Block 6` (lv 3; all 19 Kent Ridge Crescent).
  - `w241265457` `Kuok Foundation House (Block 7 & 8)` (47.5 × 42.9 m, lv 8 / 28.0 m, c = `-307.8, -413.9`, DTM ~16.3 m; 21 Kent Ridge Crescent).
- **Storeys & height**:
  - **Blocks 2–6**: **3 storeys** (~10.5 m to eaves + gable roof; confirmed in `raffles-03.jpg`, `raffles-04.jpg`).
  - **Communal Hall / Block 1**: **2 storeys** (~7.5 m to eaves + sawtooth gables ~10.5 m ridge; `raffles-dining-01.jpg`).
  - **Kuok Foundation House (Blks 7 & 8)**: **8 storeys** (opened Jun 2001; confirmed by OSM `building:levels=8` and `kuok-01.jpg`, ~26–28 m to eaves + hipped roofs).
- **Massing**:
  - **Blocks 2–6**: Intimate 3-storey L-shaped / courtyard red-brick walk-up blocks (`raffles-03.jpg`, `raffles-04.jpg`) arranged around green garden quads, accessed from Kent Ridge Crescent through a flat-roofed white entrance porte-cochère stepping down into covered linkways (`raffles-01.jpg`).
  - **Communal Hall / Dining Hall (Block 1, `raffles-dining-01.jpg`)**: 2-storey pavilion elevated above a lower ground utility/activity floor, with a cantilevered wrap-around dining gallery and a dramatic **4-bay row of steep pitched gables** running along the roofline.
  - **Kuok Foundation House (`kuok-01.jpg`)**: **Three linked 8-storey vertical tower wings** arranged in a U/H-plan around a taller central stair/lift turret, each wing independently topped by a pyramidal/hipped tiled roof (`kuok-01.jpg`), with a curved ground-floor entrance canopy on round columns (`kuok-02.jpg`).
- **Roof**:
  - **Blocks 2–6**: **Gabled terracotta-orange clay tile roofs** (`OSM roof:colour=#e78c65`, `kuok-01.jpg` foreground, `raffles-04.jpg`) with overhanging timber-raftered eaves and cream/white soffits.
  - **Block 1 Dining Hall (`raffles-dining-01.jpg`)**: **Multi-gable / 4-bay sawtooth terracotta clay tile roof** with bright glazed triangular gable-end clerestory windows framed in dark green/grey steel; flat white slab edge on the right corner carrying AC condensers.
  - **Kuok Foundation House (`kuok-01.jpg`)**: **Terracotta-red hipped/pyramidal clay tile roofs** (`#D98C8A`–`#C85E4B`) — note `building_overrides.json` currently has `roof: "flat"` which is wrong!
- **Visible elevations**:
  - **Main entrance porte-cochère (`raffles-01.jpg`)**: Flat white concrete canopy (~8 m wide × 6 m deep, ~1.1 m deep fascia) supported on 4 pairs of slender white cylindrical columns on brick plinth bases over red quarry-tile paving, stepping down a sloped white-ceilinged linkway toward the red-brick hall blocks.
  - **Blocks 2–6 courtyard & gable elevations (`raffles-02.jpg`, `raffles-03.jpg`, `raffles-04.jpg`)**: Warm **red-brown face brick** (`#BF766F` / `#A0473A`; note lower ground storey of gable end in `raffles-02.jpg` painted crimson-red `#B35C6B`). Courtyard sides have continuous open-air external corridors with **solid cream-rendered concrete parapet bands** (`~1.0 m` tall) topped by a single dark metal top rail (`raffles-03.jpg`, `raffles-04.jpg`), recessed dark-timber room doors in pairs, and open exterior concrete staircases. Window-facing wing sides (`raffles-03.jpg` left) have continuous horizontal ribbon windows with glass louvres & white mullions set directly into brick spandrels; gable end walls (`raffles-04.jpg` right) have narrow horizontal slit windows and a vertical white recessed stair-window strip.
  - **Block 1 Dining Hall (`raffles-dining-01.jpg`)**: Level 2 has a continuous open balcony with white mosaic-tiled solid parapet (`~1.0 m` tall), slender metal railing, and full-height white-framed sliding glass doors into the bright dining hall, accented on the right by vertical natural-timber cladding; Level 1 below is recessed dark glazing.
  - **Kuok Foundation House (`kuok-01.jpg`, `kuok-02.jpg`)**: In 2006 (`kuok-01.jpg`), crisp white painted render (`#FBFBFB`) on all 8 storeys with regular grids of square dark stair-well cutouts, paired casement windows with pale pink-peach window hood ledges, and recessed internal walkway slots. In 2024 (`kuok-02.jpg`), the lower entrance & curved canopy (`~0.8 m` deep concrete fascia on cylindrical columns with white ring bands and glass-block sidelights) are painted **dusty salmon-rose (`#BA8F97`)** — unclear whether the entire 8-storey facade was repainted dusty rose or only the base/podium.
- **Colours (daylight sampled) & materials**:
  - Blocks 2–6 brick: `#BF766F` / `#A0473A` (red-brown face brick); cream corridor slabs `#E6DFCE`; terracotta roof tiles `#D87A5C`.
  - Entrance canopy (`raffles-01.jpg`): weathered off-white painted concrete (`#E4E4E0`), dark charcoal letters, terracotta floor tiles (`#7B4237`).
  - Kuok Foundation House: white render (`#FBFBFB`, 2006) / dusty rose render (`#BA8F97`, 2024 base), terracotta hipped tile roofs (`#D98C8A` / `#CC5A47`).
- **Signage**:
  - Main porte-cochère fascia (`raffles-01.jpg`): dark grey 3D uppercase sans-serif `RAFFLES HALL` lit by 3 rooftop floodlights.
  - Kuok Foundation House entrance sign (`kuok-02.jpg`): standard NUS campus monolith (cream panel, orange/blue top stripes, NUS crest) reading `Kuok / Foundation House` / `21 KENT RIDGE CRESCENT`.
- **Ground around it**: Red interlocking brick-paved driveways (`raffles-dining-01.jpg`), manicured courtyard lawns with palms and *Cordyline* shrubs (`raffles-03.jpg`), dense tropical trees (*Syzygium* / *Samanea* / coconut palms in `raffles-01.jpg`, `raffles-02.jpg`), stainless steel accessibility ramp at Kuok Foundation House (`kuok-02.jpg`).
- **Camera estimate (best daylight photos)**:
  - `raffles-01.jpg`: `x ≈ -325, z ≈ -320` (Kent Ridge Crescent driveway), eye height `~1.6 m`, looking S/SW into main entrance canopy.
  - `kuok-01.jpg`: `x ≈ -230, z ≈ -355` (elevated viewpoint east/SE of Raffles Hall), eye height `~15 m`, looking WNW (`~300°`) across Raffles Hall roofs toward Kuok Foundation House (with YST Conservatory visible on far left!).
- **Confidence & unknowns**: High for Raffles Hall Blocks 2–6, Dining Hall, entrance canopy, and Kuok Foundation House massing/roofs. **Unknown**: Whether Kuok Foundation House upper storeys are still white (as in 2006) or repainted dusty rose to match its 2024 ground floor (`kuok-02.jpg`); daytime view of Block 1 Dining Hall.

---

## 4. Eusoff Hall

- **world.json id(s) and name**: `w142219217` `Block A` (44.2 × 50.5 m, lv 4 / 14.0 m, c = `-748.1, 350.7`), `w142219214` `Block B and C` (89.6 × 72.4 m, lv 4, c = `-705.8, 395.6`), `w142219212` `Block D` (58.1 × 43.9 m, lv 4, c = `-675.7, 371.5`), `w142219213` `Block E` (44.3 × 53.6 m, lv 4, c = `-688.6, 343.5`; 10 Kent Ridge Drive, DTM ~9.9–16 m).
- **Storeys & height**: **4 storeys** across Blocks A–E (~14 m to eaves + pitched tiled roofs ~17 m ridge; opened Jun 1988, officially opened 5 Aug 1989; OSM `building:levels=4`, confirmed in `eusoff-03.jpg`).
- **Massing**: Clustered 4-storey residential wings stepping dramatically down the south-facing hillside toward Pasir Panjang (`eusoff-02.jpg`, `eusoff-03.jpg`), interconnected by sweeping **elevated curved concrete walkways, bridges, and stepped red-tiled ramps** with bright teal-green railings (`eusoff-03.jpg`). Upper-slope blocks along Kent Ridge Drive appear 1–2 storeys tall from the road (`eusoff-01.jpg`) while revealing full 4-storey heights downhill (`eusoff-03.jpg`).
- **Roof**: **Steeply pitched gabled and mono-pitch terracotta-red clay tile roofs** (`eusoff-01.jpg`, `eusoff-02.jpg`, `eusoff-03.jpg`) with bold deep-red painted fascia boards (`#8E2428` in `eusoff-01.jpg`) and white eaves soffits; stair towers carry smaller stepped pitched caps.
- **Visible elevations**:
  - **Uphill N/NW elevation along Kent Ridge Drive (`eusoff-01.jpg`)**: Low-slung appearance from the road with sweeping terracotta-red tiled pitched roofs, bold crimson-red fascia trim, cream-painted entry walls, and a wide asphalt entrance ramp flanked by teal-green tubular railings descending into the hall.
  - **Courtyard & downhill S/SW elevations (`eusoff-02.jpg`, `eusoff-03.jpg`)**: Iconic **red-brown face brick (`#C57B5C`–`#A24E3A`)** horizontally banded by **thick crisp white painted concrete floor-slab ledges (`~0.55 m` deep, `#FFFFFD`)** at every storey. Continuous pairs of dark-framed sliding/louvre windows with pale green glass-louvre vents fill the bays between brick piers; ground-floor rooms feature teal-green louvred privacy screens (`eusoff-03.jpg`). Open-air end stair/corridor lobbies are framed in chunky white concrete slabs with **3-bar teal-green tubular steel railings (`#2C6E5B` / `#2C3D37` shadow)**.
- **Colours (daylight sampled) & materials**:
  - Walls: `#C57B5C` sunlit / `#A24E3A` shaded (red-brown face brick); cream plastered entrance/stair interiors (`#EFE8D8`).
  - Floor slab bands: `#FFFFFD` (bright white painted concrete).
  - Roof tiles: `#C85544` / `#DC9A89` sunlit highlight (terracotta-red clay tiles); deep red timber/metal fascia (`#8E2428`).
  - Railings & ramp trim: bright teal-green painted tubular steel (`#1E7D63` sunlit / `#2C3D37` shade).
  - Elevated walkways: red quarry tiles (`#8B3E31` / `#513133` shade) on white concrete curved parapets.
- **Signage**: None visible in the 3 open photos (hall entrance sign along Kent Ridge Drive not photographed).
- **Ground around it**: Sloping terraced green lawns, mature rain trees (*Samanea saman*) and palms along Kent Ridge Drive with steel road guardrails (`eusoff-01.jpg`), trimmed *Syzygium* (red-tip) hedges, concrete footpaths, white spherical globe lamps (`eusoff-01.jpg`, `eusoff-02.jpg`), views southward to PSA Pasir Panjang port cranes (`eusoff-02.jpg`).
- **Camera estimate (best photo `eusoff-03.jpg`)**: `x ≈ -710, z ≈ 378` (central courtyard between Blocks B/C, D & E), eye height `~2.5 m` on curved ramp, looking NE/E (`~60°`).
- **Confidence & unknowns**: High for residential block brick/white-band/red-roof/green-railing architecture and terraced ramps. **Unknown**: Main Kent Ridge Drive entrance signage and exact Communal/Dining Hall facade (not individually identified in photos).

---

## 5. Temasek Hall

- **world.json id(s) and name**:
  - Named residential blocks (5): `w142221852` `Block A` (75.4 × 39.6 m, lv 4 / 14.0 m, c = `-623.5, 400.0`), `w142221865` `Block B` (43.4 × 46.1 m, lv 4, c = `-652.1, 431.1`), `w142221858` `Block C` (53.6 × 37.2 m, lv 4, c = `-601.3, 443.7`), `w142221853` `Block D` (43.6 × 44.9 m, lv 4, c = `-511.3, 435.0`), `w142221863` `Block E` (52.6 × 37.6 m, lv 4, c = `-463.1, 444.2`).
  - Central entrance / communal hall block: `w142221851` (unnamed in OSM, 55.9 × 61.7 m, lv 4 / 16.0 m in `world.json`, c = `-557.0, 422.2`, DTM ~16.8 m; sits directly between Blocks A/C and Block D at the Kent Ridge Drive roundabout entrance).
- **Storeys & height**: **3 storeys** on the A-frame entrance/communal block (`temasek-01.jpg`, ~13–14 m to gable peak); **4 storeys** on residential Blocks A–E (OSM `building:levels=4`, ~14 m to eaves; background block on right of `temasek-01.jpg` confirms multi-storey slab behind).
- **Massing**: Iconic **asymmetric A-frame gable entrance/admin pavilion** (`w142221851`, `temasek-01.jpg`) whose right-hand roof slope sweeps diagonally all the way down to ground level (~16 m horizontal run), with a cantilevered flat rectangular entry canopy projecting through the lower-centre gable over the drop-off steps and open-sided triangular porch voids on the right slope. Flanking blocks (visible left and rear-right in `temasek-01.jpg`) are cream-plastered courtyard residential blocks linked by open-air covered walkways.
- **Roof**: Steep asymmetric **pitched gable roof** on the entrance pavilion with cream-beige fascia and dark brown edge trim; **pitched terracotta-brown ribbed/tiled roofs** on adjoining wings (`temasek-01.jpg`, left edge).
- **Visible elevations**:
  - **North / NW main entrance elevation (`temasek-01.jpg`)**: Smooth warm-cream painted stucco gable wall (`#D8CEBC` / `#B3A797` overcast). Left of the central canopy: 3 stacked dark-tinted bronze-framed windows following the roof rake (trapezoidal top window under the gable slope). Centre: recessed open-air Level 3 balcony with metal railing + planters directly beneath the gable peak, wide dark-glazed Level 2 ribbon window above the projecting concrete entrance canopy (`~1.2 m` deep fascia), and deep shadowed entrance lobby flanked by two dark-green vertical pillar banners (`SOME CALL IT A HOSTEL... / WE CALL IT HOME`). Right slope: open triangulated concrete roof beam descending to a planted plinth with bright red fire-breeching inlets.
  - **Residential block glimpse (right background of `temasek-01.jpg`)**: Cream-rendered concrete frame (`~4 m` bay grid) with deeply recessed horizontal dark-framed windows and solid cream spandrel bands; left-edge wing shows cream plaster galleries and brown-terracotta pitched tiled roof.
- **Colours (daylight sampled) & materials**:
  - Main entrance & block walls: `#D8CEBC` / `#B3A797` overcast (warm cream painted render).
  - Adjacent pitched roof tiles: `#AF8D85` / `#8E5247` (terracotta-brown clay tiles).
  - Glazing & frames: dark charcoal-bronze (`#2A2C2B`).
  - Signage lettering: dark charcoal (`#333534`) on canopy; forest green (`#2C5A43`) vertical letters on wall.
- **Signage**:
  - Entrance canopy fascia (`temasek-01.jpg`): bold dark-grey 3D uppercase `TEMASEK HALL`.
  - Left gable wall (`temasek-01.jpg`): vertical forest-green uppercase `TEMASEK HALL`.
  - Roundabout sculpture plaque: `Rhythm in Space`.
- **Ground around it**: Asphalt drop-off roundabout with black-and-white kerbs and an orange drop-arm parking barrier on the right; central planted roundabout island containing a **~3.5 m tall brushed stainless-steel ribbon sculpture ("Rhythm in Space")**, three flagpoles, manicured *Ixora* and topiary shrubs; tall Norfolk Island pines (*Araucaria heterophylla*) lining the slope on the right (`temasek-01.jpg`).
- **Camera estimate (`temasek-01.jpg`)**: `x ≈ -570, z ≈ 390` (roundabout north of `w142221851` off Kent Ridge Drive), eye height `~1.6 m`, looking SSE (`~155°`) at the A-frame entrance.
- **Confidence & unknowns**: High for main A-frame entrance pavilion and roundabout (CC photo). **Unknown**: Detailed elevations, window proportions, and courtyard architecture of residential Blocks A–E (`w142221852/65/58/53/63` — only partially visible in background of `temasek-01.jpg`).

---

## 6. Kent Ridge Hall (KRH)

- **world.json id(s) and name**:
  - Residential blocks (5): `w455250293` `Blk A` (29.6 × 34.4 m, lv 6 / 21.0 m, c = `-157.9, 552.8`, DTM ~17.7 m), `w455250298` `Blk B` (lv 5 / 17.5 m), `w455250297` `Blk C` (lv 7 / 24.5 m), `w455250296` `Blk D` (lv 6 / 21.0 m), `w455250295` `Blk E` (lv 7 / 24.5 m).
  - Entrance / Admin & Multi-Purpose Hall block: likely `w627395978` (unnamed in OSM, 73.0 × 46.2 m, lv 5 / 17.5 m, c = `-207.1, 539.4`, DTM ~14.9 m, immediately NW/W of Blk A along 10 Heng Mui Keng Terrace — unconfirmed which exact wing of `w627395978` vs Blk A corner holds the ochre entrance box).
- **Storeys & height**: Current complex officially re-opened 3 Jan 2004 (10 Heng Mui Keng Terrace). Entrance/admin block in `krh-01.jpg` is **4 storeys** (~15–16 m to parapet + ~1.5 m roof pergola); residential blocks A–E are **5–7 storeys** (OSM `building:levels=6, 5, 7, 6, 7`).
- **Massing**: Crisp 4-storey rectilinear **ochre/mustard-rendered entrance/admin cube** joined seamlessly on its left to a **pale-cream residential block (`KR-A`)** via a recessed open-air balcony stair slot (`krh-01.jpg`). Projecting ~10 m forward from the right side of the ochre cube is a sweeping **curved-edge glass-and-metal porte-cochère canopy** on tall round columns over the red-brick drop-off bay.
- **Roof**: **Flat** roof crowned around its perimeter by an open **angled silver-grey steel louvre pergola trellis** (~1.5 m tall, `krh-01.jpg`); residential blocks behind appear flat-roofed (`world.json` has `roof: "hip"` on `w627395978` which contradicts the flat roof + pergola seen on the entrance block in `krh-01.jpg`).
- **Visible elevations**:
  - **North / NW entrance elevation (`krh-01.jpg`)**:
    - *Ochre entrance block*: Smooth mustard-ochre plaster render with crisp horizontal and vertical expansion-joint score lines (~3.5 m grid). Left (front) face has a full-height vertical slot of green-tinted curtain glazing (`~2.2 m` wide) at its right corner, two wide grey horizontal mechanical louvre grilles across Level 4, and a single small square window above the `KENT RIDGE HALL` sign. Right return face (above canopy) is mostly blank ochre wall with small punched windows and one projecting white horizontal sunshade hood. Ground lobby beneath canopy is fully glazed with horizontal silver mullions.
    - *Porte-cochère canopy*: Thick curved metallic-grey rounded fascia (`~0.65 m` diameter half-round nose) with a translucent glass skylight strip running along the front overhang, flat warm-grey soffit with recessed downlights, supported on round concrete columns and angled steel V-struts.
    - *Block A (`KR-A`, far left)*: Pale cream-grey painted concrete wall. Only about 10 m of it beside the ochre block is in the photo, and that stretch is blank with small dark `KR-A` stencil at ground floor, and recessed open corridor landings between Block A and the ochre block.
- **Colours (daylight sampled) & materials**:
  - Entrance block render: `#B38A4B` sunlit / `#715837` shade (warm mustard-ochre render).
  - Residential Block A render: `#C9C4B0` sunlit / `#76725E` shade (pale warm grey-cream).
  - Canopy trim & roof pergola: `#8D9492` / `#55625F` shade (metallic grey aluminium/steel).
  - Drop-off paving: `#8C4B45` (red-terracotta interlocking brick pavers).
- **Signage**:
  - Ochre front wall at Level 3 (`krh-01.jpg`): dark navy-blue 3D uppercase `KENT RIDGE HALL` over mounted hall crest shield.
  - Above glazed lobby doors under canopy: dark bold serif uppercase `TO SEEK, STRIVE AND EXCEL`.
  - Block A wall at Level 1: `KR-A`.
- **Ground around it**: Red-brick-paved entrance driveway with orange drop-arm security barriers, low trimmed green hedges, single young ornamental tree against the ochre wall, 3 tall silver flagpoles on the right, and mature rain tree canopy upper left (`krh-01.jpg`).
- **Camera estimate (`krh-01.jpg`)**: `x ≈ -165, z ≈ 525` (Heng Mui Keng Terrace entrance driveway north of Blk A / `w627395978`), eye height `~1.6 m`, looking SSE (`~160°`).
- **Confidence & unknowns**: High for entrance block, canopy, and Blk A end wall (2006 photo). **Unknown**: Window-facing elevations of residential Blocks A–E; whether ochre/cream paint scheme was updated since 2006; exact OSM mapping of the ochre entrance block vs `w627395978`.

---

## 7. Sheares Hall

- **world.json id(s) and name**: `w455250294` `Sheares Block A` (42.0 × 29.6 m, lv 6 / 21.0 m, c = `-112.9, 567.9`, DTM ~19.5 m), `w627395979` `Sheares Block B` (lv 6 / 21.0 m), `w455250299` `Sheares Block C` (lv 8 / 28.0 m), `w455250300` `Sheares Block D` (lv 5 / 17.5 m), `w639080232` `Sheares Block E` (lv 8 / 28.0 m), `w627395974` `Sheares Block F` (89.6 × 42.2 m, lv 3 / 10.5 m — dining/communal & admin block). Address: 20 Heng Mui Keng Terrace.
- **Storeys & height**: 6–8 storeys on residential Blocks A–E (OSM `building:levels`: A=6, B=6, C=8, D=untagged/default 5, E=8; Straits Times confirms Block C up to 7th+ storey); **3 storeys** on Block F (`w627395974`, OSM `building:levels=3`).
- **Roof & materials (OSM + text sources only; NO open photo)**: OSM tags `roof:colour="#db714b"` (terracotta orange-red) on Blocks A–E, with `roof:shape` hipped on D & F in `world.json`; text descriptions note open-air corridors, neutral white/beige facades, and central dining hall.
- **Confidence & unknowns**: Low (**no open-licensed photo found on Wikimedia Commons**; Commons `Sheares Hall` hits are in Newcastle upon Tyne, UK). **Unknown**: Exact elevation bay rhythm, window type, facade hex colours, roof shapes across Blocks A–F, entrance canopy, signage, and courtyard layout.

---

## 8. King Edward VII Hall (KEVII / KE7)

- **world.json id(s) and name**:
  - East Wing: `w238933469` `Block A`, `r15521866_0` & `r15521866_1` `Block B`, `r15521865_0` & `r15521865_1` `Block C`, `w238933484` `Block D`.
  - West Wing: `w238933477` & `w238933479` `Block E`, `w238933473` & `w238933482` `Block F`, `r15521864_0` & `r15521864_1` `Block G`, `w238933488` `Block H`.
  - Central: `w238933471` `Communal Hall` (48.2 × 90.0 m, c = `504.6, 470.9`, DTM ~39.4 m; address 1A Kent Ridge Road).
- **Storeys & height**: OSM tags `building:levels=2` (7.0 m) on every KEVII block (`A–H` and `Communal Hall`), though NUS / student descriptions note the hillside blocks step across multiple storeys down the steep ridge (famous "88-steps staircase") — **OSM 2-storey tag is likely understated on downhill faces**. Officially opened Nov 1988.
- **Roof & materials (OSM + text sources only; NO open photo)**: OSM tags `roof:shape=gabled`, `roof:material=roof_tiles` on all blocks A–H and Communal Hall. NUS / campus descriptions note exposed red/brown brick and concrete institutional architecture with open-air corridors and pitched tiled roofs matching late-1980s NUS halls (same era as Eusoff Hall).
- **Confidence & unknowns**: Low (**no open-licensed photo found on Wikimedia Commons**). **Unknown**: Exact storey counts per block on the steep ridge slope, actual facade colours/materials, window type, Communal Hall design, signage, and entrance canopy.

---

## Sources

| URL | Licence | Author | What it backs |
|---|---|---|---|
| https://commons.wikimedia.org/wiki/File:NUS,_Kent_Ridge_Hall,_Nov_06.JPG | Copyrighted free use | User:Sengkang | `krh-01.jpg` — Kent Ridge Hall ochre entrance block, canopy, signage, Blk A |
| https://commons.wikimedia.org/wiki/File:NUS,_Eusoff_Hall,_Nov_06.JPG | Copyrighted free use | User:Sengkang | `eusoff-01.jpg` — Eusoff Hall Kent Ridge Dr uphill view, red tiled roofs, ramp |
| https://commons.wikimedia.org/wiki/File:Eusoff_Hall_-_panoramio.jpg | CC BY 3.0 | wellenstan | `eusoff-02.jpg` — Eusoff Hall stepped red-brick blocks & tiled roofs |
| https://commons.wikimedia.org/wiki/File:Eusoff_Hall_-_panoramio_-_wellenstan.jpg | CC BY 3.0 | wellenstan | `eusoff-03.jpg` — Eusoff Hall 4-storey brick + white bands + teal railings/ramps |
| https://commons.wikimedia.org/wiki/File:Main_entrance_to_Temasek_Hall,_NUS.JPG | CC BY-SA 4.0 | Prateek Karandikar | `temasek-01.jpg` — Temasek Hall asymmetric A-frame entrance, sculpture, signage |
| https://commons.wikimedia.org/wiki/File:NUS_Raffles_Hall,_Singapore.jpg | CC BY-SA 4.0 | Ralff Nestor Nacor | `raffles-01.jpg` — Raffles Hall white entrance porte-cochère & sign |
| https://commons.wikimedia.org/wiki/File:%E6%96%B0%E5%8A%A0%E5%9D%A1%E5%9B%BD%E7%AB%8B%E5%A4%A7%E5%AD%A6Raffles_Hall%E4%B8%80%E8%A7%92_-_panoramio.jpg | CC BY 3.0 | 空之境界 | `raffles-02.jpg` — Raffles Hall red face-brick gable & painted red base |
| https://commons.wikimedia.org/wiki/File:Block_3_of_Raffles_Hall,_National_University_of_Singapore,_at_night_-_20070116.jpg | CC BY 2.0 | alex.ch | `raffles-03.jpg` — Raffles Hall Block 3 courtyard, cream corridors, 3 storeys |
| https://commons.wikimedia.org/wiki/File:Raffles_Hall,_National_University_of_Singapore,_at_night_-_20070116.jpg | CC BY 2.0 | alex.ch | `raffles-04.jpg` — Raffles Hall gable end, corridors, slit windows |
| https://commons.wikimedia.org/wiki/File:Dining_Hall_of_Raffles_Hall,_National_University_of_Singapore,_at_night_-_20070116.jpg | CC BY 2.0 | alex.ch | `raffles-dining-01.jpg` — Raffles Hall Block 1 Dining Hall 4-gable sawtooth roof |
| https://commons.wikimedia.org/wiki/File:NUS,_Kuok_Foundation_House,_Nov_06.JPG | Copyrighted free use | User:Sengkang | `kuok-01.jpg` — Kuok Foundation House 3 linked 8-storey towers & terracotta hipped roofs |
| https://commons.wikimedia.org/wiki/File:NUS_Kuok_Foundation_House.jpg | CC BY-SA 4.0 | Ralff Nestor Nacor | `kuok-02.jpg` — Kuok Foundation House dusty-rose entrance canopy & NUS sign |
| https://commons.wikimedia.org/wiki/File:PrinceGeorge%27sParkResidences-NationalUniversityofSingapore-20080107-01.jpg | CC BY-SA 2.0 | Marijn de Vries Hoogerwerff | `pgpr-01.jpg` — PGPR curved slabs, cream/white bays, cantilevered roof pergolas |
| https://commons.wikimedia.org/wiki/File:PrinceGeorge%27sParkResidences-entrance-NationalUniversityofSingapore-20080107.jpg | CC BY-SA 2.0 | Marijn de Vries Hoogerwerff | `pgpr-02.jpg` — PGPR central plaza, open stairs (`24`), reflecting pool, curved pergola |
| https://commons.wikimedia.org/wiki/File:PrinceGeorge%27sParkResidences-NationalUniversityofSingapore-20080107-02.jpg | CC BY-SA 2.0 | Marijn de Vries Hoogerwerff | `pgpr-03.jpg` — PGPR 3-tone colour blocking (tan/cream/white) & geometric courtyard |
| https://commons.wikimedia.org/wiki/File:PrinceGeorge%27sParkResidences-NationalUniversityofSingapore-20080513.jpg | CC BY-SA 2.0 | Marijn de Vries Hoogerwerff | `pgpr-04.jpg` — PGPR Main Foyer space-frame glass canopy & stacked-stone sign wall |
| https://commons.wikimedia.org/wiki/File:PrinceGeorge%27sParkResidences-FoodgleHub-NationalUniversityofSingapore-20080604.jpg | CC BY-SA 2.0 | Marijn de Vries Hoogerwerff | `pgpr-05.jpg` — PGPR Foodgle Hub canteen interior & curved mezzanine fascia |
| https://commons.wikimedia.org/wiki/File:Ridge_View_Residential_College,_National_University_of_Singapore,_February_2020.jpg | CC BY-SA 4.0 | Joshua Rommel Hayag Vargas | `rvrc-rva-01.jpg` — Ridge View Annex (RVA) N elevation, flat canopy, red brick & steel |
| https://commons.wikimedia.org/wiki/File:NUS,_Ridge_View_Residences,_Nov_06.JPG | Copyrighted free use | User:Sengkang | `rvrc-01.jpg` — Ridge View Tower 8 storeys, coral/white blocking, hipped red roof |
| https://commons.wikimedia.org/wiki/File:NUS,_Ridge_View_Residences_2,_Nov_06.JPG | Copyrighted free use | User:Sengkang | `rvrc-02.jpg` — Ridge View Tower entrance piers, canopy, ramp, signage |
| https://commons.wikimedia.org/wiki/File:NUS,_Ridge_View_Residences_3,_Nov_06.JPG | Copyrighted free use | User:Sengkang | `rvrc-03.jpg` — RVRC Blocks A–E red face-brick walls, white lintels, rain trees |
| https://commons.wikimedia.org/wiki/File:NUS,_Ridge_View_Residences_4,_Nov_06.JPG | Copyrighted free use | User:Sengkang | `rvrc-04.jpg` — RVRC Blocks A–E white corridor bands, stepped covered walkways & stairs |
| https://www.openstreetmap.org/ (API 0.6 ways/relations) | ODbL 1.0 | OpenStreetMap contributors | Building IDs, `building:levels`, `roof:shape`, `roof:colour`, addresses |
| https://avista.com.sg/ & https://nus.edu.sg/osa/ | Copyrighted (facts only) | Architects Vista / NUS OSA | PGPR architect (Architects Vista, 2001/02), Pioneer/Helix House, RVRC houses & AWP RVA |
| https://kevii.nus.edu.sg/ & https://sheares.nus.edu.sg/ & https://eusoff.nus.edu.sg/ | Copyrighted (facts only) | NUS Halls | Opening dates (KRH 2004, Eusoff 1988/89, KEVII 1988, Kuok 2001), block layouts |
