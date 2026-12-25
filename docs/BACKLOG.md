# NUS Simulator — autonomous work backlog

Shared state for the scheduled improvement runs. Each run: take the FIRST unchecked item
that isn't marked `(in progress …)`, mark it in progress with the date, do it, verify it,
tick it, add a one-line result under "Done log", and push to `main`. Add new items you
discover at the end of the relevant section. Keep items small enough for one run (~2 h).

## Ground rules
- Accuracy over polish: only claim/encode facts you can source (references/, Wikipedia,
  NUS pages, OSM). Mark guesses low-confidence in data files. Never invent real vendor brands.
- Data changes go through `scripts/enrich_world.py` (+ `scripts/data/*.json`), never by
  hand-editing `public/data/world.json`.
- Keep perf in check: instancing/atlases, no per-frame allocations; check
  `window.__nusSim.renderer.info.render` before/after on big changes.
- Verify every change: `npx tsc --noEmit`, `npm run build`, headless screenshots
  (see "Testing" below) and look at them. Follow DESIGN.md for any UI.
- Commit with a clear message and push straight to `main` (owner's standing instruction).
  If the push is rejected, fetch, rebase onto `origin/main`, re-verify, push again.

## Testing
- `window.__nusCam = {pos:[x,y,z], look:[x,y,z]}` overrides the camera (photo mode);
  `window.__nusSim` exposes world, scene, renderer, terrain, player, buses, game.
- Headless Chromium: `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`.
- World coords: x = east, z = south (metres). Area centres are in `world.areas`.

## World fidelity
- [x] Canteens round 3: Fine Food + Flavours @ UTown, The Terrace interiors; multi-level
      The Deck; Techno Edge air-con segment (done 2026-12-12)
- [x] Reference photos + facade data for Kent Ridge Hall + ERC (done 2026-12-12; the rest of
      the original list was split out below: Commons has no usable photos of them)
- [x] Verify MD6 storeys and which OSM block is BIZ2 (done 2026-12-12: MD6 = 15 storeys per NUS News
      2012; BIZ2 = OSM way w54619697, confirmed)
- [x] "Raffles, Eusoff & Temasek Halls" area label looks misplaced in world.areas — fix
      positions/labels from OSM hall boundaries. (done 2026-12-12)
- [x] Covered linkways: NUS-style metal roofs, gutters, round columns (done 2026-12-12)
- [x] ISB routes: current network (A1, A2, D1, D2, K, R1/R2) with real stop sequences (done
      2026-12-12; E withdrawn 5 Jan 2026, BTC + L merged into P which runs off-map to Bukit Timah)
- [x] Bus stop shelters: check they match NUS style (sign panel with route numbers). (done 2026-12-12)
- [x] Hillside terraces: canteen/plaza floors terraced instead of continuous slopes. (done
      2026-12-13 for The Deck + Techno Edge open halls; Frontier and plazas split out below)
- [x] Interiors: Central Library ground floor (enterable). (done 2026-12-13; COM1 lobby split out below)
- [x] Interiors: COM1 lobby (enterable), same carve approach as CLB L1 (src/landmarks/library.ts).
      (done 2026-12-13; Level 2 / stair split out below)
- [x] CLB Level 1: re-cut the hall to the sourced Forum wall and lay it out from the 2024 CL map
      (lib.nus.edu.sg/learning/gen_pub/outreach/cl/CLMap_2024.pdf, page 2 = Level 1). (done
      2026-12-13 for the west part; the east part / Forum entrance split out below)
- [x] CLB L1 east part: dig the east arm in (terrain cut) and move the main gantry + Service Desk to
      the map spot. (done 2026-12-13; Forum carve / main entrance / park entrance / CALR split out below)
- [x] CL Forum + Library Main Entrance: carve the open CL Forum under the CLB main block south of the
      v = 125 wall, glaze that wall and put the main entrance door at OSM entrance=main (-361, 9).
      (done 2026-12-13 for v 125-150; the forum's south part split out below)
- [x] CLB L1 KRC door: OSM's jagged corner (vertices (-377, 124.9)/(-369, 122.9)) leaves only a 2 m
      strip where the map draws the Kent Ridge Crescent entrance, so the door sits on the forecourt face
      ~15 m north-east of the OSM node (-397, -4). Clean that corner (snap the sliver) and move the door.
      (done 2026-12-13)
- [x] CLB L1 adds one box collider per shelf unit, column, glass span and step; merge each shelf range
      into one collider. (done 2026-12-13: 79 shelf colliders -> 8; columns/glass spans are already one
      each, steps stay per tread so the player can climb them)
- [x] CL Forum south part (frame v 150-178 under the CLB main block): bleachers, aisle steps, top walkway,
      lifts and the second flight from OSM. (done 2026-12-14; west path, lifts, levels split out below)
- [x] CL Forum details from OSM nodes: place the vending machines / ATM / photo booth exactly from an
      OSM API pull (done 2026-12-14; no benches / notice boards are mapped in the forum)
- [x] CLB L1 north-east: the CL map 2024 draws Level 1 continuing north of the east arm into the
      Chinese Library block (w140087374, a generic building now): open floor, NUS Co-op on its east side
      (opening off the floor), and the Collaborative & Active Learning Room (CALR, rooms CLB-01-05A/B,
      40 seats, 4 TVs per nus.libcal.com/space/53051) in its north-west part beside the RBR gantry.
      Needs a landmark host for w140087374 with a carve joined to 'clb-l1' (DTM there is ~6-8 m above
      the 44.3 m floor: terrain cut; check the 6-cut / 96-vertex budget). (done 2026-12-14;
      Co-op interior / gating / RBR room walls split out below)
- [x] Anna's x Union (CL map 2024 L1: cafe at the CLB east end; replaced MAXX Coffee): find its exact spot
      and build it once sourced. (done 2026-12-14: OSM n8415404623 history = "Maxx Coffee" 2021 -> "Anna's x
      Union The SoupSpoon" Dec 2024; it is the block's east tip behind the map's solid wall; seating strip
      w1202236356; court levels low confidence, split out below)
- [x] CLB L1 "facing park" entrance (OSM (-336, 12), by Anna's x Union) at the east tip: the DTM there
      is ~3.7 m above the L1 floor, so the real level/steps are unknown; find a source (photos, OSM
      level/ele tags, NUS map) before building a door. (2026-12-13, blocked: CL map 2024 L1 page puts
      it at the east-end corner with an "Exit" sign and no steps drawn; OSM covered way w1202236356
      hugs that south face and footway w1010906807 runs from it up the east face to Research Link
      (DTM 48.1 m at the node, 48.6 at the footway end, L1 floor 44.3 m); linus blog (Phase 1, 2020)
      says Co-op is reached via "the side entrance (near MAXX Coffee)". None gives the level.)
      (2026-12-14: rendered the CL map L1 page (curl from the sandbox works): the library's park door is
      drawn on the notch wall at frame u ~ -325 (v ~116-120), opening east into the notch beside Anna's x
      Union; OSM n11145601670 (-336, 12) is the cafe's own door, now built onto the cafe's sunken court.
      A library door on the notch wall could now open onto that court's west end at floor level.)
      (done 2026-12-14: door built on the notch's west wall, notch dug down to the cafe court)
- [x] Night: vary lit windows per building/floor (currently uniform glow). (done 2026-12-14 for the
      OSM facade shader; hand-built landmark glass split out below)
- [x] Fine Food is small (~300 m², 4 stalls vs 14 real) because the CREATE wing and Town
      Plaza footprints overlap in OSM; fix the overlap and enlarge the hall. (done 2026-12-14: hall
      moved to the OSM food court polygon inside Create Tower, 609 m²; lobby door, 2nd stall row,
      rest of Town Plaza split out below)
- [x] Move Flavours/Fine Food Canteen Hop markers + totems to the new hall doors (15-25 m off). (done 2026-12-14;
      Flavours hall relocation split out below)
      (Fine Food's hall is now in Create Tower; its door is at (-293.7, -821.6) facing the covered
      Town Plaza; the marker (-317.2, -829.3) is inside the tower mass, the totem at (-309.9, -856.4).)
- [x] Flavours @ UTown is built in the wrong place: OSM maps the food court as w1187504674 (amenity=food_court,
      level=1, level:ref=2, i.e. SRC Level 2) in the SRC's central bar, x -356..-444, z -844..-916, with stall
      nodes n11026965729-32 / n11153264938-40 (chicken rice, Korean, mixed veg, western, noodles, YTF, mala) and
      entrances n11260211023 (main, (-400.3, -864.1)) + n11260211022 ((-436.4, -890.8)); the game's hall sits in
      the south-west lobe ~55 m west, at ground level. Rebuild it there on L2 (needs an upper-floor carve: the
      canteen carve takes its floor from the ground), then move its marker in scripts/data/canteen_overrides.json
      and the totem in central.ts. Also check the stall names in canteens.ts against those nodes.
      (done 2026-12-15: rebuilt on OSM level 1 at the north-notch grade; main
      entrance lobby, east L1 bridge access, island stalls split out below)
- [x] Flavours main entrance: OSM n11260211023 (main, wheelchair, door=no, (-400.3, -864.1)) and door n11260211022
      ((-436.4, -890.8)) sit on the hall's inner wall and open into SRC level-1 space west of it that isn't built
      (solid host mass). Find what is there (OSM indoor corridor w438349838, elevators n?, UCI / NUS OSA SRC floor
      plan) and carve that lobby so both doors open; the passage from the north notch is the only way in now.
      (done 2026-12-15: no SRC floor plan found (UCI PDFs list rooms only); built a 4 m lobby band along the
      wall joining both doors and the notch passage, low confidence; porch / Auditorium 2 split out below)
- [ ] SRC level-1 west lobby: OSM puts a covered drop-off on the SRC's College Avenue West face (roof w1136122283
      over the facade at (-441, -846), taxi stand n1396660243, map board n10591242270, bench, SOS phone n1396660396)
      and level-1 rooms between it and the Flavours lobby (toilets n8071633688 level 1 at (-436.8, -862.2), UTown
      Auditorium 2 n5870572392 = UT25-01-19 at (-434.4, -866.2), ATM n1396652467 at (-422.5, -852.0)). Join the
      Flavours lobby (src/landmarks/utown.ts, ends u 80.5) to that porch once a source gives the route; the DTM
      there is ~14.5 m vs the 11.0 m Flavours floor, so the real L1 level(s) are unknown (needs ramp/steps source).
      (2026-12-15, blocked: fresh OSM API pull: porch roof w1136122283 sits on the SRC's NNE wall between
      (-437.5, -844.8) and (-444.4, -849.0) (lobby frame u ~53-58, n ~-38), no entrance node there, no indoor
      ways, no level/ele tags; ATM (u 44, n -23), SOS phone (u 50, n -33), toilets (u 61.5, n -23.5) and
      Auditorium 2 (u 62, n -19) are the only hints. CELC "Directions to UTown" (2025), UCI Auditoriums/SRC
      facilities PDFs and the UTR residents guide (Jul 2026) give no drop-off route or level: only "lift from
      SRC car park (orange lobby) to Level 1 ... turn left ... UTA2", "orange lift beside the gym to level 1"
      and "turn right into the Stephen Riady building ... take the stairs down ... Octobox" (L0). nus.edu.sg
      PDFs sit behind Incapsula for curl; the OAM UTown virtual tour (nus.edu.sg/oam/virtual-tour/utown) is
      the best remaining source.)
- [x] Flavours east access: OSM steps w439272336 (level 0;1, incline up) rise from Town Green level at the SRC's
      east tip (-353.3, -870.1) to the level-1 bridges w1317516794 / w1136122284 toward Create Tower / College
      Link (footway level 2 w439272338). The hall's NE end is right there (vertex A (-356.4, -867.4)); build the
      steps + bridge landing and a door in the hall's NE wall if a photo / OSM door node confirms one.
      (done 2026-12-15: 4 m passage from the SRC's east face into the hall's NE end, inferred from the two
      level-1 footways ending on that face; no door node, low confidence; follow-ups split out below)
- [ ] Flavours east passage: confirm or move it. No OSM entrance node / photo backs the opening (only bridges
      w1317516794 + w1136122284 ending at both corners of the SRC east face, n4369032386 / n10591242272); check
      the OAM UTown virtual tour (nus.edu.sg/oam/virtual-tour/utown) or Mapillary for the real doors and width.
      (2026-12-15, blocked: the OAM tour page is a 360 viewer with a hotspot menu only ("2. Stephen Riady
      Centre", "13. Food Court", "19. Pickup Point at Level 1", "Walkway at Level 2"); no text, scene data
      not exposed to a fetch. Mapillary needs an API token. Needs someone to view the panoramas.)
- [x] Steps w439272336 (Town Green -> SRC east face, level 0;1) and the College Link Walkway steps w228622150
      render as draped ramps; build real stair flights (treads + one stepped collider set) where OSM tags steps.
      (done 2026-12-15 for all outdoor OSM steps incl. w228622150 (src/engine/stairs.ts); w439272336 split out below)
- [x] Steps w439272336 (Town Green -> SRC east face) lie 2/3 inside the OSM SRC footprint (w125774787), so they
      count as indoor and stay hidden in the SRC mass; the hall's east passage floor (11.0 m) is reached only by
      grade. Find whether the SRC east face overhangs an outdoor stair (photo / OSM building:part / min_level) and
      carve a recess for the flight if so.
      (done 2026-12-15: fresh OSM pull has no building:part / min_level / indoor tags there; the 2014 Commons
      photo references/utown-create-plaza/ref_04.jpg shows a curved white wall rising round the SRC's east tip
      from Town Green, so the flight is outdoor: 'src-east-stair' recess under the overhanging upper storeys
      with the flight, top landing (replaces bridge w1317516794) and a white parapet; follow-ups below)
- [ ] SRC east-tip stair: check against a closer photo / the OAM UTown tour: the real flight likely curves with the
      white wall (built straight along the OSM way), may have an intermediate landing, and may be open to the sky
      (built under the overhanging storeys, 3.2 m clear at the top). Riser count is from the DTM end grades
      (8.6 -> 11.4 m, 18 risers, 0.71 m treads): Town Green there is probably lower (the level-0 shops sit at
      DTM 5.5-7.5), so the real flight is likely taller with normal ~0.3 m treads.
      (2026-12-15, blocked: Archello (DP Architects text: "dual system of stacked pedestrian walkways" for the
      slope up from the low south side) and The Ridge 2013 ("Level 1: Restaurants, Convenience Stores ...;
      Level 2: Food court and Gymnasium; Level 3: Swimming Pool") say nothing of the east-tip stair; Architizer
      refuses fetches; the OAM tour has no text. Needs someone to view the 360 tour / a closer photo.)
- [x] OSM stair flights: riser counts come from the 96 x 96 DTM (~23 m cells), so many flights are long stepped
      ramps (treads ~1 m) and ~120 steps ways with < 0.3 m DTM rise stay draped. Pull OSM step_count / incline
      tags (fresh API pull) to calibrate tread depth and direction per way; add handrails / cheek walls where a
      flight stands > 0.5 m proud of the slope.
      (done 2026-12-15: only 10 of 271 ways carry step_count (4 fit the DTM rise and are calibrated); incline
      on 128, handrail on 67; rails on 51 flights; follow-ups split out below)
- [x] OSM steps vs DTM: of the 98 incline-tagged ways with > 0.3 m DTM rise, 22 run the opposite way to the
      DTM, and 30 tagged ways (plus step_count ways like w1181979592 = 24 steps, w438518209 = 46 steps) sit on
      < 0.3 m of DTM rise, so they stay draped or get too few risers. Needs local terrain shaping (a pad /
      ramp per flight, like the canteen terraces) driven by step_count x ~0.15 m and incline; list in
      scripts/data/osm_steps.json.
      (done 2026-12-15 for the list: scripts/audit_osm_steps.py writes "_audit" into osm_steps.json; outdoor
      ways only: 15 opposite, 21 flat, 2 step_count mismatches of 194; the shaping is split out below)
- [x] Shape the ground under the audited flights (scripts/data/osm_steps.json "_audit", 36 outdoor ways):
      e.g. w1181979592 (24 steps, covered, handrail, (412.7, -213.4)) is drawn as a flat ribbon on 0.01 m of
      DTM rise, w438518209 (46 steps over 13.9 m, (857.5, 277.7)) gets ~4 treads on 0.74 m. Needs a local
      ground patch per flight: a ground pad ramp/plinth in getGroundHeight plus a fine terrain-mesh patch or
      cut (cuts are capped at 10 and full), with incline deciding which end is low. Check each against
      photos before trusting step_count x 0.15 m.
      (2026-12-15: skipped as too large / unsourced for one run, split below. OSM context pulled: w1181979592
      runs between two covered footways (w34898497, w1181979591) with both ends on the Multi-Purpose Fields
      grass edge (w174774798), ramp:bicycle=yes, 24 steps over 8.9 m (0.37 m going); w438518209 joins footways
      w847835823 / w883110556, 46 steps over 13.9 m = 0.30 m going, so step_count is internally consistent
      and the real rise is ~7 m where the DTM has 0.74 m.)
      (done 2026-12-16 via parts 1, 2, 2b and 3 below; remaining follow-ups are their own items)
- [x] Ground shaping, part 1 (mechanism): a local fine height patch (getGroundHeight override + small
      subdivided terrain-mesh patch that replaces the base mesh inside a quad) so one flight's ends can sit
      on sourced levels; no new terrain cut. Try it on w438518209 (rise from step_count, incline=down).
      (done 2026-12-16: scripts/data/ground_patches.json -> world.groundPatches; terrain.ts patchDelta
      in every ground lookup, fine 1.2 m sub-grid replacing the base-mesh cells, draped layers refined
      to 1.2 m in patch zones; w438518209 shaped with anchor=high, low confidence)
- [x] Ground shaping, part 2: the 2 step_count flights (w1181979592, w438518209) and the countMismatch way
      w1301023319 (22 steps on 6.6 m of DTM: likely two flights with a ramp, ramp=yes) once photos or
      survey levels give the ends; then the 15 "opposite" incline ways.
      (done 2026-12-16: w1181979592 shaped (rise 24 x 0.15 m, anchor=mid, low confidence; no photo or level:
      FoS access-route map 2025 has no heights); w1301023319 left as is: ramp:stroller=yes and 22 steps over
      48.9 m (2.2 m per step) mean several short flights on a sloped path, so the DTM's 6.6 m is plausible
      and a patch would be wrong; needs a photo to place the flights. "Opposite" ways split out below)
- [x] Ground shaping, part 2b: the 15 "opposite" incline ways (osm_steps.json "_audit".opposite): OSM incline
      says the flight climbs the other way from the DTM. No step_count on any, so the rise is unknown; check each
      (photos, adjoining building entrances / levels) and patch only where a rise can be sourced, else leave.
      (done 2026-12-16: fresh OSM API pull of each way, its end-node ways and a ~90 m bbox; only w1162462973
      (step_count=7, Science Park edge) has a rise source -> patched 1.05 m, anchor=mid, low confidence; per-way
      verdicts in ground_patches.json "_oppositeReview": 5 climb to layer=1 bridge decks, 2 end on buildings
      with no entrance level, 7 have no source and stay draped; follow-ups below)
- [x] Covered steps w1181979592 (Multi-Purpose Fields east edge, covered=yes, shelter=yes) joins two covered
      footways but has no roof (see "Covered steps" item); also its Carpark 10 / field levels are unsourced.
      (done 2026-12-16: roofed with the generic covered-steps roof below; levels still unsourced, see new item)
- [x] Ground shaping, part 3: the 21 "flat" incline-only flights (no rise source at all): decide per way
      (photos) or leave draped.
      (done 2026-12-16: fresh OSM API pull of each way, its nodes and both end-node ways; none has step_count,
      ele or a level height and no photos were reachable, so all 20 unpatched ways stay draped; per-way verdicts
      in ground_patches.json "_flatReview": 8 climb to layer=1 bridge decks (added to the bridge item below),
      2 are level 0 -> 1 with no storey height, 10 have no source)
- [x] Bridge decks sit at ground + 0.35 m (src/engine/campus.ts buildBridges), so steps that climb to a layer=1
      bridge (w1150428568 + w142089937 to bridge w142089938 by the Multi-Purpose Fields, w597137342 to w142086687,
      w1561302497 to level-1 bridge w1561302498, w1180608907 to the LTA lift at overhead bridge w174886364) run
      against the slope and end on a deck at grade. Find deck heights (OSM level / layer + a photo, LTA overhead
      bridge headroom from a text source) and lift the decks + extend those flights up to them.
      2026-12-16: 8 more flights climb to layer=1 decks (ground_patches.json "_flatReview".bridgeDeck: w152598685 /
      w152598688 to footbridge w152598687 at (1010, -155), w512870309 on w512870308 at (-775, 156), w1488826876,
      w173552230, w173552259, w174886245, w1561302427). Headless shots show road overbridges (e.g. w152598687, and
      the one at (-766, -153) by Clementi Road) as slabs lying on the carriageway: the most visible case; LTA's
      minimum vertical clearance for structures over roads is a citable text source for those decks.
      (done 2026-12-16 for footbridges over public roads, part 1: src/engine/bridges.ts lifts the 12 footway /
      covered / cycleway bridges that cross a primary road or expressway to LTA's 5.4 m minimum headroom (Civil
      Design Criteria E/GD/09/106/A1 cl. 9.4.1(a): "A minimum headroom clearance of 5.4m shall be maintained across
      all roads for all structures"), level decks on piers, and the 18 steps ways landing on them climb to the
      deck; real decks may be higher (low confidence). Remaining parts split out below.)
- [x] Bridge decks part 2: link bridges over campus / service roads are still at grade + 0.35 m: NUH / Medical
      Drive (w109013194, w109013195, w883108098, w1561302413, w1561302422, w1561302424, level-1 w1561302498 with
      steps w1561302497), Kent Ridge Crescent w146928003, Lower Kent Ridge Road w142075144 / w142076344 /
      w1208965354, w142086194 (Hon Sui Sen Drive), Science Park w159814824 / w159814825. Most join building
      floors: find each one's level (OSM level / building entrance levels) or apply the 5.4 m rule where the
      road is a public street, and lift (planBridgeDecks only takes primary / secondary / expressway now).
      (done 2026-12-16 for the crossings OSM signs: fresh API pull gives maxheight on the roads under 4 of them:
      Kent Ridge Crescent 7.5 m under Engineering Bridge w146928003, Lower Kent Ridge Road 7 m under w142075144,
      4.5 m under w142076344 and under w1208965354 (+ w1561302498 / steps w1561302497 now climb with it). Stored in
      road_overrides.json "maxheight", carried into world.json; bridges.ts holds the soffit that far over the road
      and keeps such a deck level when an end touches a building. Service-road crossings split out below.)
- [ ] Bridge decks part 2b: link bridges over service roads with no OSM maxheight are still at grade + 0.35 m:
      NUH / Medical Drive (w109013194, w109013195, w883108098 level=1, w1561302413, w1561302422, w1561302424),
      Hon Sui Sen Drive w142086194 (indoor=yes), Science Park car-park aisles w159814824 / w159814825, and
      w142221859, w1167145239 (level:ref 1).
      Find each joined building's level-1 height (OSM level / entrance ele, NUH wayfinding) or a signed height
      limit (Mapillary / photos) before lifting; don't guess a clearance.
      (2026-12-17, blocked: fresh OSM API pull: no maxheight on any road under them. w1150608646 crosses
      w1310455568, a layer=-1 private driveway, so it rightly stays at grade (dropped). End tags found, all
      building-relative so they need floor elevations: w109013194 NUHS Tower Block entrance level 0 (n5279955686)
      -> level 6 (n14206033736, part w1561302543 7 levels) over Medical Drive w883108096; w109013195 level 0 ->
      -1; w1561302413 -> level -1 (n14206034171); w1561302422 level 1 (n14206033735) -> level-0 footway
      w1561302421; w1561302424 level 1 both ends (Kent Ridge Wing part w1561302531 / Medical Centre w380518636);
      w883108098 level 1 continues as level-1 footways w1561302419/20; w142086194 BIZ1 level:ref 4 (fixme
      'check level:ref') -> Shaw Foundation Alumni House level:ref 3; w1167145239 w54619698 level:ref 1 -> COM4
      level:ref 2; Science Park w159814824/5 and w142221859 have bare entrance / untagged ends. The 23 m DTM is
      too coarse to place those floors (w109013194 ends 48.7 / 42.9 m). SFAH venue kit (UCI Apr 2025), SFAH
      directions PDF, Alumni Complex page and the OSA BIZ/COM access routes map (May 2026, text layer only) give
      no bridge levels or headroom. Needs NUH / SFAH floor elevations or photos of the bridges.)
- [x] Bridge decks part 3: pedestrian ways alongside a vehicle bridge are that bridge's footpath and are not
      lifted (bridges.ts besideRoadBridge): College Link walkway w125843598 + cycleway w438517415 beside landmark
      road bridge w174771671 (src/landmarks/utown.ts builds its own promenade at the hump height), and footways
      w770654010 / w851414559 beside Clementi Road over the AYE. They still draw at grade + 0.35 m across the AYE
      under the real deck: ride the vehicle bridge's profile, or hide them where a landmark deck carries them.
      (done 2026-12-17: road bridges now lift too (LTA 5.4 m "for all structures"): the Clementi Road chain over
      the AYE stands 6.6-7 m on piers and its footways w770654010 / w851414559 ride its deck; w174771671 is now
      a road_overrides landmark (it was also drawn as a grade deck under utown.ts's), and the College Link
      walkway / cycleway (+ the short ramps at its south end) are hidden beside its span. South Buona Vista
      Road over the AYE stays at grade: split out below)
- [x] South Buona Vista Road over the AYE (w22278342 / w121762747 / w479371791 / w633827050, + AYE ramp bridge
      w121762751) stays at grade: its OSM bridge ways end ~30 m from the expressway, too short to climb 5.4 m at
      1:12, and the at-grade road beyond is draped on the terrain (bridges.ts drops such a chain to grade).
      Lift the joined at-grade road ways as approach embankments (road mesh + ground under them) or find the
      real profile (the DTM may already hold part of the embankment: ground 35 m on the bridge vs 30.5 m east).
      (done 2026-12-17: the DTM is SRTM-based (a surface model), so it holds the flyover as a ~6 m hump
      (35.3 m at (1048, 226) vs 28-31 m around) and draped the AYE over it at 18%. New 'grade' ground patch
      "aye-sbv-cutting" (ground_patches.json, terrain.ts) lowers the AYE carriageways under it to a straight
      6.6% grade between the DTM at the interchange's ends (low confidence); road decks never sit below the
      unshaped DTM (bridges.ts rawGround), so the southbound chain + AYE ramp bridge keep the hump height and
      clear the main lanes by ~6-8 m. Chains are now only left at grade when they could not clear the road
      surface at all. Shortfalls split out below)
- [ ] SBV flyover shortfalls (bridges.ts keeps the deck at the DTM / 1:12 cap, less than LTA 5.4 m): the
      northbound carriageway w121762747 / w633827050 clears the AYE by ~4 m (the DTM has no hump on its side),
      and the southbound deck's south abutment (w22278342 end (1040, 279)) is ~10 m from collector road
      w479305360, which passes under it with ~1-3 m. Needs the real profile: approach embankments on
      w573701671 / w75044395 / w22278541 (ground patches along the approach roads) or a deeper cutting for
      the collector road, once a level source exists (LTA / SLA spot heights, photos).
      (2026-12-17, blocked: web search for AYE / SBV flyover levels, clearance or spot heights turns up only
      OneMotoring road-closure plans and news of a 4.5 m height-limit strike on an AYE flyover; no levels.
      Needs SLA / OneMap 3D spot heights or photos of the abutments.)
- [ ] AYE cutting profile under the SBV flyover ("aye-sbv-cutting", ground_patches.json) is a guessed straight
      6.6% grade between the DTM heights at (969, 146) and (1093, 291); expressways are usually far flatter.
      Find the real AYE levels (LTA / SLA spot heights, OneMap 3D, photos) and the real cutting width.
      (2026-12-17, blocked: same search as the item above, no AYE levels found.)
- [x] Other DSM humps on expressways: the SRTM-based DTM also bumps the AYE at ~(1134, 317) (34.8 m vs ~32 m
      either side) and may hold other flyovers (AYE / Clementi Road, West Coast Highway, NBV Road ramps).
      Scan every expressway / primary way for short humps that line up with a crossing bridge way and add
      'grade' cuttings where an OSM bridge explains them.
      (done 2026-12-17: new scripts/audit_road_humps.py writes "_humpAudit" (26 bridge crossings with > 1.5 m
      excess + unexplained expressway humps) into ground_patches.json; "_humpReview" sorts them: only the SBV
      flyover is a deck-centred hump (already cut); footbridge / Clementi Road crossings and the (1134, 317)
      bump are broad landform crests offset from any deck, so no new cutting; ramp knolls split out below)
- [x] AYE / Clementi Road interchange loop ramps draped over DTM knolls (ground_patches.json "_humpReview"
      .rampKnolls): w314353946 by UCC climbs to 18.3 m at (-540, -688) between bridges w22945257 and w314353942
      (6.3 m at its east end, ~17% grade), w35536644 west of Clementi Road crests at 11.6 m (-633, -1000). Loop
      interiors are usually planted, so the SRTM likely holds canopy; find the ramp levels (photos, LTA) and add a
      'grade' cutting or embankment per ramp once sourced, or flatten to the bridge-end grades (low confidence).
      (done 2026-12-17: no levels sourced (fresh OSM pull: no ele / incline / embankment tags; web search finds
      only LTA closure notices), so both loops are flattened to straight grades between their end heights,
      low confidence: new polyline 'grade' ground patches ("ways" + "fill", terrain.ts path patches)
      'aye-clementi-se-loop' (w314353946, 15.9 -> 6.3 m, 7%) and 'aye-clementi-nw-loop' (w439740108 +
      w35536644, 6.5 -> 4.8 m); follow-ups split out below)
- [x] Ramp bridge w22945257 (Clementi Road bridge -> SE loop) still climbs the DTM knoll 9.3 -> 15.9 m, so the SE
      loop starts high (road decks never go below the unshaped DTM, bridges.ts). The real ramp most likely falls
      from the Clementi Road deck to the AYE; let a ramp-grade patch also lower the joined bridge's ground floor
      (or the deck floor) once the Clementi Road deck level is better sourced.
      (done 2026-12-17, low confidence: no deck / ramp level sourced (no OSM ele / incline, no LTA levels), so the
      'aye-clementi-se-loop' patch now spans w22945257 + w314353946 as one straight grade from the DTM at the
      Clementi Road junction (9.3 m) to 6.3 m, and its new "deckWays" (-> world.json "decks") lets the w22945257
      deck follow the shaped ground (bridges.ts): the deck now falls 14.4 -> 8.6 m from the Clementi Road deck
      instead of climbing to 16.3 m)
- [x] Motorway links draw 20 m wide (the game's 'expressway' kind width) though OSM tags the AYE / Clementi loops
      lanes=1: carry OSM lanes into world.json and size ramps from it (~5-7 m incl. shoulders).
      (done 2026-12-17: new scripts/fetch_osm_roads.py -> scripts/data/osm_roads.json (highway / lanes / width /
      oneway / layer of all 2935 driveable ways); enrich_world.py apply_osm_roads sizes all 148 expressway-kind
      ways from lanes with the LTA 2018 lane widths (kerb lane 3.5 m, inner 3.2 m; CORENET circular
      LTA/DBC/D45.002.001) + guessed shoulders (mainline 2.5 m hard shoulder, 1 m strips on links/trunks, 5.5 m
      floor for 1-lane links; low confidence): mainline 12.4-18.8 m, loops 5.5 m. terrain.ts paints each oneway
      carriageway's own lanes (kerb lane on the driver's left, no yellow median). Follow-ups below)
- [x] Primary / secondary / campus roads still use the flat kind widths (13 / 10.5 / 8 m): size them from
      scripts/data/osm_roads.json lanes / oneway too (two-way roads: kerb lane each side), and paint lanes per
      carriageway (the shader's generic layout puts one dashed centre line on every road). Check landmark
      layouts that assume the old widths (bus stops, kerbside shelters, utown.ts College Link) before switching.
      (done 2026-12-17: 940 primary / secondary / campus ways sized; no building or landmark depends on the old
      widths; follow-ups below)
- [x] Edge strips on non-expressway roads (0.5 m each side of the lane span, EDGE_STRIPS) and the 5.5 m floor
      for single-lane two-way ways are guesses; Singapore urban roads usually run lanes straight to the kerb
      (kerb + 0.3-0.6 m channel). Find the LTA "Standard Details of Road Elements" kerb / channel detail.
      (done 2026-12-17: SDRE14/3 KER1-13 (Apr 2024) show no channel between carriageway and kerb (drains sit in
      the sidetable); LTA circular LTA/DBC/D45.002.001 Annex A tables 8.4 / 8.5 give kerb-to-kerb typology
      carriageways: one-way 2 lanes 7.0 m, divided 7.0 / 10.2 / 13.4 m per side, undivided 2-lane two-way 7.4 m
      (old 3.7 m lanes kept), 1-lane service road 6.1 m. enrich_world.py now sizes the 788 laned urban ways from
      those (no edge strips, 6.1 m for single-lane two-way / link ways), the shader runs urban lanes kerb to
      kerb; confidence medium. Single-lane one-way halves split out below)
- [x] Single-lane one-way carriageways that are not links (143 campus ways: Kent Ridge Crescent, Rochester Park,
      Lower Kent Ridge Road and Ayer Rajah Crescent halves, College Avenue East...; 9 secondary / tertiary) keep
      3.5 m + 1 m guessed strips (4.5 m): the only LTA single-lane figure is the 6.1 m service road. Find a width
      (OSM width / area:highway, Mapillary, URA / LTA plans) for Kent Ridge Crescent at least.
      (done 2026-12-18 for Kent Ridge Crescent: OSM width=6 on w399017462 / w738258069 / w743352287 and Esri World
      Imagery z19 spot checks (5-7 m kerb to kerb at (-411, -61), (-454, 19); >= 8 m at (-335, -161)) -> its 30
      lanes=1 one-way ways take the LTA 1-lane carriageway 6.1 m (enrich_world.py ONE_LANE_ONEWAY_BY_NAME); OSM
      width < 4 m on a laned way is read as a lane width (KRC's four width=3 ways). Other roads split out below)
- [x] Single-lane one-way widths beyond Kent Ridge Crescent (Rochester Park, Lower Kent Ridge Road, Ayer Rajah
      Crescent, College Avenue East, Science Park Road, Sandwich Road, Create Way...; ~110 ways) still use 3.5 m + 1 m
      guessed strips. z19 Esri imagery (server.arcgisonline.com World_Imagery, z20 is blank here) is mostly canopy on
      them: check clearings per road (perpendicular ruler crops worked best; colour-classifying asphalt failed on
      shadows / NUS red surfacing) or find OSM width / Mapillary sources.
      (done 2026-12-18 for 6 roads / 66 ways: ruler crops read Ayer Rajah Crescent, College Avenue East, College Link,
      Portsdown Road, Create Way and Lower Kent Ridge Road (+ its OSM width=6 on w664251194) at ~5.5-6.5 m kerb to
      kerb -> 6.1 m (enrich_world.py ONE_LANE_ONEWAY_BY_NAME, spots in its comment). Rest split out below)
- [ ] Single-lane one-way widths still at the 4.5 m fallback: Rochester Park (20 ways), Dover Close East, Sandwich
      Road, Ghim Moh Link, Heng Mui Keng Terrace, Kent Ridge Drive, Folkestone Road, Vista Exchange Green (canopy /
      unreadable on z19; the Rochester Park imagery also sits ~3-5 m off OSM), and 343 unnamed lanes=1 one-way
      residential / service ways. Needs clearer imagery, OSM width tags or photos per road.
      (2026-12-18, blocked: osm_roads.json (fresh API pull 2026-12-17) has no width tag on any of these named
      ways; Overpass refuses the sandbox. Needs clearer imagery or photos per road.)
- [x] Science Park Road (w473486415 / w512870344 / w54518331) and Pasir Panjang Road (w646723491 + 5 short pieces)
      are tagged lanes=1 oneway but the z19 imagery shows >= 9 m carriageways with lane dashes at (113, 970),
      (143, 930), (220, 908), (234, 929): check the OSM lanes tags (fresh API pull / imagery) and size them from
      the real lane count (they keep the 4.5 m fallback, far too narrow).
      (done 2026-12-18: fresh API pull still lanes=1 on all of them; z19 ruler crops read Science Park Road as a
      ~20-24 m dual carriageway with two dash rows per side -> 3 lanes / 10.2 m each (medium-low), and Pasir Panjang
      Road east of the junction as an undivided ~16 m road whose SE-bound side is ~7.5 m with one dash row -> 2 lanes
      / 7.0 m (medium); the 4 junction pieces take 2 lanes to match (low). New road_overrides.json "lanes" key, read
      by enrich_world.py apply_osm_roads. Science Park Drive split out below)
- [x] Science Park Drive w482090269 / w539778153 (secondary, by (870, 495)) and Vista Exchange Green w581579794
      (tertiary, (1230, -1118)) are the last primary / secondary ways tagged lanes=1 oneway (4.5 m fallback): check
      them on the z19 imagery (scratch tools: perpendicular ruler crops, see the Science Park Road entry) and add a
      road_overrides.json "lanes" fix if the paint shows more lanes.
      (done 2026-12-18: no change needed. A rotated z19 strip crop reads the SE-bound Science Park Drive exit as
      ~4 m of unmarked asphalt between the slip-merge chevron island and the divider line, one lane (it carries only
      the right turn; the downstream 2 lanes come from slip w167631163); Vista Exchange Green w581579794 is a turning
      path in a yellow box fed by two lanes=1 ways. OSM lanes=1 stands on all three, readings recorded as lanes=1
      entries in road_overrides.json)
- [x] Lower Kent Ridge Road w573272643 (3 lanes, now 10.2 m kerb to kerb) puts the KR MRT (Exit A / NUH) bus-stop pad's road
      edge on the yellow kerb line: check whether the real stop is a bus bay (OSM / LTA) and indent the kerb
      or shift the pad.
      (done 2026-12-18: not a bay. OSM stop n1738410358 (LTA 18331) has no bus_bay tag and the z19 Esri crop
      shows the SW kerb running straight past the stop (a yellow criss-cross box sits in the kerb lanes just
      downstream). Pad shifted instead: enrich_world.py shelter_kerb_offset sets the pad front on the road edge
      for every stop whose point is on the pavement but < 1.55 m from it (krmrt 0.36 m, lt13, uhc, opp-krmrt);
      busStops get shelterX/Z. Found on the way: 7 stops' OSM building=roof shelter roofs rendered as solid
      3.5 m blocks burying the shelter; removed via building_overrides ids, trees/shrubs cleared at shelters.)
- [x] Two-way OSM ways with an odd lane count (16 campus residential ways, lanes 3 / 5) and the
      oneway=-1 ways keep generic paint / mirrored kerb lane: use lanes:forward / lanes:backward if tagged
      (add them to scripts/fetch_osm_roads.py) to split the lanes.
      (done 2026-12-18: fetch_osm_roads.py now keeps lanes:forward / backward (fresh API pull, no other tag changed;
      981 ways carry them); all 16 odd campus ways are tagged (Lower Kent Ridge Road / Kent Ridge Road / Dover
      Crescent 2+1, Dover Rise / Dover Close East 1+2, Dover Rise w640173922 3+2). enrich_world.py sets
      "lanesLeft" (= forward lanes, on the left of the way's node order as Singapore drives on the left) and the
      road shader draws that many lanes from the u = 0 kerb. No driveable way here is tagged oneway=-1, so that
      half needed nothing. Service ways (10 odd 3-lane ones) are not lane-painted at all; split out below)
- [x] Two-way laned roads paint the centre line as the same white dash as the lane dividers, so the direction
      split (incl. the new uneven 2+1 / 3+2 splits) is invisible. Find the LTA road-marking rule for the centre
      line of undivided two-way roads (LTA "Standard Details of Road Elements" road markings / Traffic Signs and
      Road Markings code) and paint it (e.g. longer dash or double line) in src/engine/terrain.ts.
      (done 2026-12-18: LTA SDRE14/8/RMS1-2 "Lane Markings" sheets 1-2 (Rev C Apr 2019 / Rev B Sep 2017), read off
      the drawings: centre line on a two-way carriageway = type E, white 150 mm, 2750 mark / 2750 gap; lane lines at
      "other roads & tunnels" = type B, 100 mm, 2000 mark / 4000 gap; expressway lane lines = type B1, 100 mm,
      2000 / 10000. terrain.ts now paints those three (was a generic 170 mm 3-4 m dash for all); the 56 un-laned
      campus / secondary / primary ways keep a mid-road line, now type E, assuming two-way (low confidence))
- [x] Continuous centre lines: RMS2 also has type F (single continuous white centre line = no parking both sides) and
      type H (two parallel continuous white lines = no crossing). Check z19 imagery on the campus two-way roads (Kent
      Ridge Road bends, Lower Kent Ridge Road, College Link, Prince George's Park) for where these replace the
      broken type E line and encode them per way (road_overrides.json "centreLine": "E" | "F" | "H").
      (done 2026-12-18: RMS2 drawing (SDRE14-8 RMS May 2019 p.3) read: F = one 150 mm continuous line, H = two 100 mm
      lines 150 mm apart. Straightened z19 strips along all 256 two-way / un-laned campus ways, 11 m chunks scored
      for paint coverage (dashed ~0.5, continuous >= 0.85), 43 candidate runs checked by eye, 18 kept on 12 ways:
      Kent Ridge Road (3 ways), South Buona Vista Road (6 runs), Dover Rise / Dover Close East / Dover Crescent (7),
      Nepal Park. road_overrides.json "centreLine" runs -> world roads "centreLineRuns" -> per-vertex aRoadCl flag;
      terrain.ts paints type F there. F vs H unresolvable at ~0.28 m/px (line no wider than type E dashes -> F, low).
      College Link, Lower Kent Ridge Road, PGP: no clear continuous run (junction arrows, parking bays, linkway roofs))
- [x] Double yellow kerb lines: RMS2 type I / RMS1 notes give the drawing, but the dimension labels (150 on the left,
      100 / 100 on the right) don't make clear which is line width vs spacing; current shader uses 100 mm lines
      200 mm apart at 0.36 / 0.56 m from the edge. Render RMS1-3 at higher resolution (or find SS 589 / the LTA COP
      for road markings) and correct; RMS1 note 1 also says no yellow lines on flyovers, ramps and slip roads.
      (done 2026-12-19: rendered SDRE14-8 RMS (May 2019) p.3 at 600 dpi: type I = two 100 mm yellow lines with a
      150 mm gap (the left "150" dimension spans the gap; pixel widths 24 / 35 / 24 px vs 150 mm = 35 px on type G);
      RMS3 "other roads" (p.4, 1200 dpi) dimensions 400 mm from the kerb line to the near edge of the first line.
      terrain.ts now paints line centres at 0.45 / 0.70 m from the ribbon edge (was 0.36 / 0.56). RMS1 note 1 holds
      already: only campus-class (residential / unclassified) ways get yellow lines, no _link or bridge / tunnel
      ways among them. Left: where the real kerb lines stop (junction mouths, bus stops, gates) below)
- [x] Double yellow lines run unbroken along every campus-class way, through junction mouths, bus-stop bays,
      driveways and onto un-kerbed lanes; on z19 imagery the real lines stop at junctions / zig-zag bus-stop
      markings (RMS2 types O / P) and some campus lanes have none. Read imagery per way and add
      road_overrides.json yellow-line runs (like "centreLine"), or at least fade them within ~6 m of a junction node.
      (done 2026-12-19 for junction mouths: z19 imagery doesn't resolve the 100 mm lines (checked 6 junctions), so
      the break follows RMS3's geometry instead (lines sit 400 mm off the kerb, so they turn into the side road with
      it). enrich_world.py apply_yellow_line_gaps finds the 327 shared-node junctions with >= 3 driveable arms and
      a campus arm, and stops each campus arm's line where its inset meets the neighbouring arm's inset / kerb
      (square corner, no kerb radius); 731 breaks on 373 ways -> world roads "yellowGaps" [side, from, to];
      terrain.ts carries them as per-vertex flags (aRoadCl is now vec3: centre-line run, left break, right break)
      with vertices inserted 0.08 m either side of each run end so flags switch crisply (centre-line runs too).
      fetch_osm_roads.py now keeps the OSM service tag (720 driveway, 481 parking_aisle; no other tag changed).
      Bus stops / driveways / un-kerbed lanes split out below)
- [x] Bus stops on campus-class ways: the double yellow lines run straight past every stop; LTA marks stops with a
      yellow zig-zag (RMS2 types O / P per the earlier note) and a "BUS STOP" legend. Read the RMS2 drawings (SDRE14-8
      RMS May 2019 p.3) for the zig-zag dimensions and length, and paint them at each busStops entry on a campus way
      (replace the kerb lines over that length on the stop's side).
      (done 2026-12-19: LTA's own bus-stop marking is not a zig-zag: SDRE14/11/BUS1 rev C (Apr 2019, "Bus stop without
      bus bay", lta.gov.sg .../SDRE14-11_BUS_1-5-MAY_2019.pdf) draws a 3000 mm box out from the kerb, yellow outer line,
      600 mm yellow end bars beyond L (single bus bay L = 18 m); the NUS AS 5 stop photo (references/isb-stops/ref_01.jpg)
      adds diagonal yellow hatching. enrich_world.py apply_bus_stop_boxes puts a single box at the 25 kerbside stops
      within 8 m of a campus / secondary / primary way (shelter at 0.67 L, upstream by direction of travel), continuing
      onto the next way through plain 2-way nodes, and breaks the double yellow lines over it -> roads "busBoxes";
      terrain.ts aRoadBox paints it (hatching on campus ways only). Follow-ups below)
- [ ] Bus-stop box details still guessed: every stop gets a single-bus box (L = 18 m; LTA BUS1 also has 32 / 46 m for
      double / triple), the hatching (200 mm stripes, 1.0 m pitch, 45 deg) is read off one dusk photo, and that photo
      (AS 5, 2024) shows the hatching running past the 3 m box across the carriageway with stripes meeting in a chevron.
      Check photos of other ISB stops (Mapillary, NUS pages, Commons) for box length / hatch extent and set per stop in
      isb_network.json. No "BUS STOP" road legend appears in BUS1 or RMS1-14, so none is painted.
      (2026-12-19, blocked: the Commons API answers 429 (rate limit on the sandbox's shared egress) and the web
      fetch of Commons search pages needs a permission no one was there to grant; Mapillary needs a token. Needs
      a run with Commons access or someone to look at stop photos.)
- [x] Bus-stop kerb band: BUS1 also has a 200 mm yellow band 125 mm from the kerb line on the paved footpath along the
      whole stop; footpaths are not a separate surface at the kerb yet, so it is not drawn.
      (done 2026-12-21: left undrawn on evidence: the AS 5 photo (references/isb-stops/ref_01.jpg, 2024), the only
      NUS kerbside stop photo on file, shows the yellow box hatching on the road but a plain grey kerb, slot drain and
      red brick paving at the shelter, no yellow band; recorded beside BUS_BOX_L in enrich_world.py. Commons still
      answers 429, so other stops are unchecked; paving follow-up below)
- [x] AS 5 shelter stands on the carriageway: the stop point (-509.9, 345.9) lies 1 m inside Kent Ridge Drive's ribbon,
      so shelter_kerb_offset leaves it, and the pad now overlaps the bus-stop box. The photo shows a kerbside stop with
      the shelter on the pavement; move the pad off the road (or snap the stop point to the kerb).
      (done 2026-12-19: isb_network.json stop "kerbside" {source} lets shelter_kerb_offset set the pad back onto the
      pavement even when the point is inside the ribbon (AS 5 pad -> (-509.65, 343.29)); the real cause of the overlap
      was buses.ts findShelterFacingYaw facing the nearest route *vertex*, which skewed AS 5 ~60 deg across the kerb:
      every shelter now faces the foot of the perpendicular on the nearest route segment, square to the road)
- [x] AS 5 footpath look: the photo (references/isb-stops/ref_01.jpg) shows red brick paving on the footpath along the
      stop, a grey concrete kerb with a slot drain at the carriageway edge and a raised planter behind the shelter;
      the render has a pale grey strip and grass. Check the OSM footway (nearest w1322594925 is 13 m off) and add a
      kerbside paved strip at kerbside stops if more stop photos agree (one photo is low confidence).
      (done 2026-12-21: isb_network.json AS 5 kerbside.footpath {width 2.4, surface brick, low confidence} ->
      enrich_world.py apply_kerbside_footpaths adds footway "isb-footpath-as5" on the kerb over the bus-stop box
      extent and shelter_kerb_offset sets the pad back behind it; terrain.ts draws 'brick' footways as red pavers
      with grey edging. Commons still 429, so other stops keep grass; follow-ups below)
- [x] AS 5 surroundings: the photo also shows a raised planter / low retaining wall with a grassy bank behind
      the shelter and the brick footpath running on past both ends of the bus-stop box (the strip now stops at
      the box ends, ~19 m). Extend the strip to where it really ends (imagery / more photos) and add the planter.
      (done 2026-12-21: fresh OSM API pull: Kent Ridge Drive w741897246 / w634279265 (sidewalk=left) + w669051544
      (sidewalk=both) map the north-kerb sidewalk from (-629, 278) to Computing Drive; footpath.along now runs the
      brick strip ~90 m from the foot of steps w849670879 to the Computing Drive kerb return (brick beyond the
      photo assumed, low confidence). Planter: isb_network.json kerbside.planter {0.7 m, 1.5 m bed, low} -> busStops
      "planter" -> buses.ts concrete box with grass top behind the pad. OSM Carpark 14 (w161640790) ran its south
      edge to the shelter, so the parking shader painted asphalt + bays over the bank: new
      scripts/data/landuse_overrides.json clips it to the Arts Link aisle edge. Follow-ups below)
- [x] Kent Ridge Drive north sidewalk west of steps w849670879 ((-570, 332) -> (-629, 278), OSM sidewalk=left) is
      undrawn: surface unknown (the AS 5 photo doesn't reach it). Add it once a photo / imagery shows the paving.
      (done 2026-12-21 as far as imagery reaches: Esri World Imagery z19 shows the pink brick band on the north kerb
      ~10 m west of the steps' foot (to x ~ -580), then tree shade / canopy; Esri Wayback 2015-2023 releases are no
      better. AS 5 footpath.along west end moved to (-580, 325.8); the rest split out below)
- [ ] Kent Ridge Drive north sidewalk (-580, 326) -> (-629, 278) (OSM w741897246 sidewalk=left) still undrawn: canopy
      hides it on every Esri / Wayback release (a darker band in shade may carry the brick to x ~ -586). Needs a
      street-level photo (Mapillary token, Commons when not 429, or someone walking past). (blocked: needs a photo)
- [x] AS 5 kerb details from the photo not drawn: the concrete U-drain between the brick path and the grass bank
      (foreground right of references/isb-stops/ref_01.jpg) and the slot drain on the road side of the kerb.
      (done 2026-12-21: the "slot drain" is a row of steel gully gratings in the gutter; isb_network.json
      footpath.drains -> enrich_world.py -> busStops uDrain / gratings -> buses.ts. Stations from a pinhole estimate
      on the photo, low confidence; follow-ups below)
- [ ] AS 5 U-drain run beyond the photo: it is drawn only from the pad's east corner to the frame edge (~5.5 m); the
      photo shows it running on east toward Computing Drive and Esri z19 imagery is canopy-covered there. Extend it
      (and check whether it also runs west of the pad, behind the planter) once a street-level photo shows its run.
      (blocked: needs a street-level photo)
- [x] Gully gratings along other campus kerbs: only the two seen at AS 5 are drawn (pitch ~7 m there). Check photos /
      LTA SDRE drainage sheets for the standard gully pitch and grating size on campus roads before adding them
      network-wide (one instanced mesh); the brick strip's inspection-chamber cover (foreground of the AS 5 photo,
      ~1.2 x 0.8 m steel plate) is also undrawn.
      (done 2026-12-22: 5,656 gratings at 7 m on both kerbs of campus ways, one instanced mesh; PUB COP cl. 9.8.1 max 6 m
      for new roads, AS 5 photo ~7 m; size from the photo, the SDRE drawings were not reached; follow-ups below)
- [x] Gutter gratings detail: PUB COP cl. 9.8.1/9.8.2 asks for inlets every 3 m on curves / bends and at T-junctions
      where the side road falls to the junction, and LTA RT-COP p.138 puts drop-inlet chambers at both tangent points
      of driveway kerb radii; ours are a uniform 7 m (scripts/data/gutter_gratings.json). Get the SDRE drop-inlet /
      grating drawings (LTA/SDRE14/2/DRA6B, /4/GRA2B; LTA Transport Infrastructure Design Criteria page) for the real
      grating size and add the bend / junction tightening.
      (done 2026-12-22: SDRE14/2/DRA5 rev C (Apr 2024; DRA6 is now the expressway sub-soil drain) gives the grating:
      ~0.86 x 0.25 m flush against the kerb face, flats at 20 mm c/c across + a middle bar; 3 m pitch on bends and on
      the blind kerb of 12 falling T-junctions (PUB COP Drawing No. 3 note 4: over >= 3 x side road width); bend /
      slope thresholds unsourced, low confidence; driveway tangent points split out below)
- [x] Driveway kerb-radius inlets (LTA RT-COP p.138: drop-inlet chambers at both tangent points of driveway kerb
      radii): apply_gutter_gratings can't tell driveway mouths from junction mouths (world roads carry no OSM service=*
      subtype; yellowGaps are merged). Carry service=driveway / parking_aisle into the gap data (or a parallel
      roads[].drivewayGaps) and place one grating at each end of a driveway gap; re-read RT-COP p.138 first.
      (done 2026-12-22: RT-COP V1.2 Fig. 7.19 (PDF p.36) + frontage checklist; apply_gutter_gratings reads
      service=driveway / parking_aisle from osm_roads.json directly, puts one inlet per side 4.0 m (Table 5.1: 3-5 m
      radius) past the square kerb corner and clears regular stations off the radius; 236 inlets at 144 mouths)
- [x] Turning kerb radii are not drawn: every junction / driveway mouth has a square kerb corner (yellowGaps, road
      ribbons), while RT-COP V1.2 Table 5.1 recommends 3.0-5.0 m driveway radii (6-8 m schools, lorries 5-6 m) and the
      driveway inlets now assume 4.0 m. Measure a few real NUS corner radii on Esri z19 / OneMap imagery, then round
      the kerb + yellow line corners (and set drivewayKerbRadius in gutter_gratings.json from the measurements).
      (done 2026-12-22: five readable corners on Esri z19 with a 1 m ruler grid (1.5-4.5 m, median 3.0 m; the
      rest are under canopy) -> scripts/data/kerb_returns.json R = 3.0 m for junctions and driveways (RT-COP
      V2.0 Table 4.1 gives 3-5 m for accesses, no junction radius by road category), low confidence;
      704 returns at campus junction corners (world.kerbReturns, one mesh in terrain.ts), yellow lines follow
      the arc, driveway inlets moved onto the drawn tangent points; follow-ups below)
- [x] Kerb returns on public-road corners: only corners with a campus-class arm get one (kerb_returns.json);
      primary / secondary / service-only junctions (Clementi Road, South Buona Vista Road, Kent Ridge Road, car-park
      loops) keep square corners. RT-COP V1.2 Figs 8.19-8.22 label R = 15-30 m on arterial cross-junctions; measure
      a few on z19 (they are wider and less canopy-covered) before extending, and skip slip-road islands.
      (done 2026-12-22 for accesses: 199 returns where a service way (driveway, car-park / terminal access) meets a
      single named public through road (Pasir Panjang, Clementi, Dover, South Buona Vista...), R = 3.0 m
      (kerb_returns.json publicAccessRadius: RT-COP Table 4.1 is the table for exactly these accesses; z19 reads of
      Pasir Panjang / Dover Road driveways look ~2-4 m, +/- 1 m), no yellow lines on them; public x public
      junctions, links and ramps split out below)
- [x] Kerb-return radius per corner: every return uses 3.0 m. Driveway mouths were not readable on z19 and bus
      routes need larger returns (e.g. the PGP side road reads ~4.5 m); read more corners (Mapillary / street photos)
      and add per-node radius overrides to kerb_returns.json where a corner is measured.
      (done 2026-12-22: overrides[] keyed by the square kerb corner, applied to returns + driveway inlets; the two
      PGP side-road reads (4.5 / 1.5 m) applied, the other measurements were ambiguous; re-reads split out below)
- [x] Kerb returns at public x public junctions are still square: dual-carriageway crosses (Clementi Road x West
      Coast / Pasir Panjang Road, North Buona Vista x Dover Road / Ayer Rajah Avenue, Commonwealth Avenue West x
      Dover Avenue, South Buona Vista x Science Park Drive), *_link slip roads and expressway ramps (74 nodes).
      Needs per-junction modelling (the OSM nodes are split across carriageway halves, so the generic corner
      pairing would draw returns towards medians), measured radii (RT-COP figures label R 15-30 m) and slip-lane
      island noses; z19 shows the Clementi x West Coast corners but under heavy markings.
      (done 2026-12-22 for outer corners without slip lanes: a corner gets a return only where both kerb faces are
      outer kerbs (a one-way half's outer kerb is left of travel, so medians stay square) and no *_link way lies in
      the corner within 90 m; 16 outer corners on the 4 crosses, 9 with slip lanes (matches z19), 7 drawn at
      R 4.0 m (kerb_returns.json publicJunctionRadius, mean of two z19 reads ~5 / ~3 m +/- 2 m; no LTA junction
      radius found in RT-COP, SDRE14/3 KER or the AM Design Guide), low confidence; rest split out below)
- [x] Slip-lane junction corners stay square: the 9 outer corners with a *_link slip lane (Clementi Road x West Coast
      / Pasir Panjang Road S + N, South Buona Vista Road x Science Park Drive, all four of North Buona Vista Road x
      Dover Road / Ayer Rajah Avenue, one-north Gateway W) are drawn as the square corner of the two main
      carriageways, which is really the slip lane's triangular island. Model the island noses (small radius) and the
      slip lane's own curved kerb (RT-COP R 15-30 m labels), plus the 74 link / ramp merge-diverge nodes.
      (done 2026-12-22 for the island noses: the 9 apexes get a 1.0 m nose (kerb_returns.json publicJunctionIslandNose,
      guess, low confidence: SDRE ch. 9 'Channelising Islands & U-Turn' sheet not reachable); slip-lane kerb, island
      offsets and merge / diverge nodes split out below)
- [x] Slip-lane kerbs and island offsets: the slip lane's own outer / inner kerbs are just the OSM *_link ribbon edges
      (no curve fitted at the diverge / merge with the main carriageway), and the channelising islands' apexes sit
      exactly on the main carriageway kerb lines (real islands are set back from the through lanes). Find the SDRE
      chapter 9 'Channelising Islands & U-Turn' sheet (codes look like SDRE14-9_...; chapter PDFs live under
      lta.gov.sg/content/dam/ltagov/upcoming_projects/SDRE/Revised/, names not guessable) or read z19 for the 9
      junctions before modelling.
      (done 2026-12-23 for the island offsets: the sheet is SDRE14-9_TMM_1-9-MAY_2019.pdf in that folder (file names
      follow SDRE14-<chapter>_<CODE>_1-<last sheet>-MAY_2019.pdf), page 3 = LTA/SDRE14/9/TMM2 rev B. Its 'Nosing at
      channelising island' detail (two-way / diverging R 600, X 600, Y 3600 mm; merging R 300 / X 300 / Y 1800) now
      drives the 9 apexes: faces set back 0.6 m at the nose, tapering onto the kerb lines 3.6 m out, R 0.6 m nose
      (enrich_world.py island_nose, world.kerbReturnTapers); the slip lane's curved kerb split out below)
- [x] Slip lanes' own curved kerbs: the *_link ribbons at the 9 slip-lane corners keep their raw OSM edges (polyline
      ribbons, no fitted curve); RT-COP V1.2 Figs 8.19-8.22 label R 15-30 m. Fit a circular kerb to each slip lane's
      outer edge where the OSM way is visibly faceted (check the node spacing first; it may already be smooth enough).
      (done 2026-12-23: node spacing 2.4-54 m with 10-23 deg turns per node, so faceted; new apply_link_fillets
      (kerb_returns.json linkFillet) fillets 196 vertices on 64 non-bridge *_link ways with tangent arcs (radius from
      the OSM geometry, no design value imposed); follow-ups below)
- [x] Slip lanes tighter than RT-COP's R 15-30 m after filleting: Clementi Road slip w265150882 (outer kerb ~R 11 m)
      and North Buona Vista Road slip w168241645 (~R 9 m) bend at short OSM segments (2.4 m / 2.6 m), which force
      small arcs. Read their real kerb curve off Esri z19 (ruler crops, as for kerb_returns.json measurements) and
      move / drop the kink node via road_overrides.json if the imagery shows a single wider curve.
      (done 2026-12-23 for w265150882: z19 shows one smooth ~30 deg kerb curve from the zebra to the merge; new
      road_overrides.json ids.<way>.pts (validated: end + shared nodes kept) drops the kink node and moves
      (-958.2, 557.62) onto the kerb-read centre, fillet now ~R 26 m and the ribbon tracks both kerbs on the crop;
      w168241645 split out below)
- [ ] North Buona Vista Road slip w168241645 still has a ~R 9 m fillet at its 2.6 m OSM segment ((997.05, -351.56) ->
      (999.58, -352.19)). (2026-12-23, blocked: tree canopy covers the whole slip on current Esri z19 and on Wayback
      2015-08 / 2016-11 / 2018-01 / 2019-06 / 2020-12 / 2022-06 / 2024-03; needs a street-level photo or clearer
      imagery before moving / dropping the node via road_overrides.json pts.)
- [x] Footway / covered-walkway polylines are faceted the same way (e.g. the covered linkway along the North Buona
      Vista Road slip at (998, -352) shows hard corners every node). Decide whether to fillet covered / footway ways
      too (roof segments and columns in campus.ts follow the polyline, so it needs mitred / curved roof pieces).
      (done 2026-12-23: not filleted: linkways are built as straight bays, so OSM nodes stay as the bends; footway
      ribbons were already mitred (terrain.ts). The faceting was the roof: square-ended bays left a notch outside /
      overlap inside every bend. Bays next to a 3-100 deg bend now end on the turn bisector (baked into one
      world-space mesh, the rest stay instanced), and segments < 1.2 m no longer drop their bay. Follow-ups below)
- [x] Covered linkway joins between different OSM ways (T / L junctions, e.g. the branch at ~(1040, -400) off
      w1181703391) still meet with square, overlapping bay ends; trim the branch's end bay to the other roof's eave
      and drop the doubled columns there. (done 2026-12-23: campus.ts planCoveredJoins. Ways are split where
      another way's end lands on them; at each shared node the straightest pair runs through (mitred, or square
      when straight) and the rest are trimmed back to its eave with the cut parallel to it; two ways ending at one
      node get a mitred joint; a way ending inside another roof without a shared node is trimmed too. 236 mitred
      ends, 49 trimmed branches, 5 doubled branch columns dropped; same draw calls. The ~(1040, -400) example has
      no second covered way (only roads meet w1181703391 there). Follow-ups below)
- [x] Covered linkway joins left as they were: ends at different levels, near-parallel branches, cut edges past
      the other roof's end, and two ways crossing mid-way (neither ends there; none checked).
      (done 2026-12-23 for the crossings, the rest split out below: 3 same-level X crossings, all on a shared
      OSM node (w628773208 x w647085174 (429.9, 29.8), w1561302407 x w1561302504 (757.1, 155.3), w311360827 x
      w228622149 (-254.7, -785.2) under the Town Plaza roof); campus.ts now splits the less straight / shorter
      way there so its halves are trimmed to the other roof's eave like T branches. New: the other roof's
      columns standing in any branch's opening are dropped (22 campus-wide, T joins included); same draw calls)
- [x] Covered linkway joins still left: ends at different levels (> 0.8 m apart, e.g. a lifted footbridge
      meeting a grade linkway; probably right to overlap, check a photo), branches within ~17 deg of parallel
      (e.g. w874067398 + the 2.1 m stub of w628773208 at (427.9, 30.6) lie wholly under w647085174's roof),
      cut edges that would run past the other roof's end (e.g. w1203478923 starting 1.2 m from w1203478929's
      start by the steps w157966995 at (-332, 828)). Also the hairpin w1203478923 -> w157966993 at (-339.2,
      824.7) over the top of covered steps w157966995 mitres at 87 deg and reads twisted from above; check the
      real layout there (photo / OSM) before reshaping.
      (done 2026-12-23 for roofs wholly under another roof, the rest split out below: campus.ts now drops a
      way whose whole roof (eaves + centre line) lies within another same-level roof's straight bays + 0.6 m,
      shorter first: 3 dropped, the OSM duplicate pair w1089532206 / w1198036794 (50.7 m, (450, -1013) ->
      (420, -1054), doubled roof and column pairs), the reversed copy w1148565259 / w1561302430 at UTown
      (884, 133) and w628773208's 2.2 m tail past w647085174. w874067398 is NOT wholly under w647085174: it
      runs 2.2 m off its centre line and starts 2.8 m before its start, so it stays as a partial overlap.)
- [x] Near-parallel covered linkways that partly overlap at one level (two roofs side by side less than one
      roof width apart): w874067398 beside w647085174 (Science Drive 2, (425-428, 24-31), 2.2 m apart); the
      UTown pairs w1561302416 / w1561302420 and w1561302419 / w1561302417 at (712-718, 390-392), ~1.3 m apart
      (possibly the two edges of one wider linkway mapped as two ways). Check imagery / a photo: merge each
      pair into one wider roof, or trim one where they overlap.
      (done 2026-12-24: Esri z19 crops (z20 not served there). (712-718, 390-392) is one junction split into two
      OSM nodes 1.3 m apart: new road_overrides.json "nodeMerges" joins them at (716.4, 391.03), the duplicate
      west edge w1561302416 and east edge w1561302419 are dropped and w1561302417's 2 m east tail cut ("endAt"),
      so the N-S roof runs through as a clean T (imagery: one N-S roof, no E-W roof). w874067398 is re-classed an
      open footway (low confidence: only one canopy line reads, but tall-building lean blurs that corner).
      enrich_world.py apply_road_merges runs after planting (rng stream unchanged). Follow-ups below.)
- [x] Covered steps w1561302418 at (718.5-723.4, 390.3-391.7) are an OSM loop ((718.45, 391.69) -> (723.4, 391.7)
      -> (718.49, 390.34)) whose covered-steps roof renders as a twisted, doubled stepped roof east of the merged
      junction (716.4, 391.0). Check whether the steps are really covered (OSM tags, imagery shows no roof there)
      and collapse the loop to one flight (road_overrides.json nodeMerges / endAt).
      (done 2026-12-24: OSM API pull: a 4-node U (covered=yes, level 0;1) from the level-1 bridge landing to the
      level-0 footway = a dogleg stair with two side-by-side flights 1.37 m apart; build_world.py's 1.5 m road
      simplifier had dropped its NE corner. New road_overrides.json ids.<way>.centre redraws it as one 2.8 m way
      on the U's centreline (one straight stepped roof); the level 0 -> 1 rise is still unmodelled, split out below)
- [ ] Bridge w883108098 (covered footbridge over Medical Drive, level 1) lands at its north end (716.4, 391.7) at
      grade (DTM ~27.4 m), but OSM puts that landing on level 1 with the dogleg stair w1561302418 down to the
      level-0 linkways (and level-1 arm w1561302420 west). Find the deck height there (photo / Street View of the
      Medical Drive footbridge, NUH side) and lift the deck end + give the dogleg real treads if it is elevated.
      (2026-12-24, blocked: fresh OSM API pull: no step_count on w1561302418, no maxheight / ele anywhere in the
      bbox; an elevator n14206033731 (level 0;1) at the landing confirms an elevated level 1, and the south end
      n4941538233 lies on building:part w1560211595 (3 levels), so both ends are building-relative. NUH and NCIS
      directions pages (2026) mention only the Level 8 Kent Ridge Wing -> Tower Block bridge and MRT Exit C.
      Needs a photo of the bridge / stair to read the rise.)
- [x] build_world.py drops interior road / footway nodes closer than 1.5 m to the previous kept node (section 2,
      `simp`), which deletes real corners on short ways (w1561302418 lost its U corner, turning it into a twisted
      triangle). Audit with a fresh OSM pull which ways lose a node deviating > 0.5 m from the simplified line
      and switch the simplifier to a deviation test (rebuilding world_osm_base.json.gz changes the canopy rng
      stream: check the planting diff).
      (done 2026-12-24: new scripts/fetch_osm_road_nodes.py pulls every base way's OSM nodes, checks the 1.5 m
      spacing test reproduces the base (all 4,674 ways do), and Douglas-Peuckers each dropped run at 0.5 m: 36
      corner nodes on 32 ways (up to 1.48 m off) go back in via scripts/data/road_nodes.json + enrich_world.py
      apply_road_nodes (base kept for planting: trees / shrubs byte-identical; w1561302418 skipped, its centre
      override wins). Base left unrebuilt; switchbacks this exposed split out below)
- [x] Switchback / dogleg ways the restored nodes now show as overlapping legs (legs 1.2-2 m apart, 2.6-3.4 m wide
      ribbons, drawn as stacked slabs): steps w1308256617 (3-leg switchback at UTown (494-510, 699-705)), steps
      w1315971816 (U at (549, 666-671)), covered w1203478924 (hairpin by the Kent Ridge Road footbridge (-322..-344,
      794-800)) and footway w439015411 (zigzag at (-229..-253, -897..-906)). Check each on imagery / OSM (ramp vs
      stair, flight widths) and redraw like w1561302418 (road_overrides.json ids.<way>.centre + width) or narrow
      the legs to their real width.
      (done 2026-12-24: OSM API pull: none carries width / step_count; z19 can't resolve ~1.3 m legs (canopy / roofs).
      New road_overrides.json ids.<way>.switchback {legWidth, roof?} -> enrich_world.py narrows each to its OSM leg
      centreline spacing (w1308256617 1.5 m, w1315971816 1.3 m, w1203478924 1.26 m, w439015411 1.1 m) and flags
      'switchback'; stairs.ts climbs such flights by arc length (legs side by side share one DTM height) with no 2.2 m
      width floor; w1203478924 (a covered wheelchair ramp, incline=down) gets one 2.52 m roof on its hairpin centreline
      (campus.ts roofPts / roofWidth, low confidence). Follow-ups below)
- [ ] Switchback rise: w1308256617 (3-leg PGPR switchback, ~46 m of flights) rises only 0.6 m on the DTM end
      grades (13.2 -> 12.6 m), so it draws as 4 long risers; the real stair must rise several metres. Find the levels
      at its ends (photo of the round PGPR building's stair, OSM ele / level) and the real flight length (z19 shows
      white-railed flights only ~8 m wide west of a tree, vs OSM's 15.5 m legs).
      (2026-12-24, blocked: fresh OSM API pull (bbox 103.7804-103.7814, 1.2899-1.2907): no ele / level / step_count
      on the switchback or its end footways. It climbs from the court-side walk w276154443 (z ~705) to footway
      w1310581361 (z ~699, along the round 2-storey building w238932795's south wall, whose south door
      n12123569752 is level 0 and north door n12123569750 level 1). A parallel straight flight w1310581360
      (step_count 47, incline up, handrail, gghx 2026) leaves the switchback's second turn (n12131546145) east to
      w1310581361's far end, so the terrace is ~47 x 0.15 = 7 m above that turn (low confidence), but the OSM
      lines can't be made one ground: w1310581361 is level at the top while the 47-step flight climbs 2.8 m south
      of it and the switchback's top leg continues the same line west, descending. The DTM is flat there
      (12.4-13.2 m, a valley in the 23 m grid; rises ~1.2 m / 10 m north). Hints: PGP MPH building w241523920 has
      level:ref B1 rooms and B2 toilets by the courts (n12203388394), so the court walk is ~2 storeys below PGP L1.
      Esri z19 shows a white-walled stair block only at the west end, against the round building, and a planted
      slope east of it. Needs a photo / survey level of the terrace above the PGP courts to model the step.)
- [x] Covered hairpin ramp w1203478924 (Kent Ridge Road north kerb): its west leg end (-329.96, 798.85) reads
      8.2 m on the ground lookup vs ~1.0-1.6 m at the turn / east end, a 7 m drop over 14 m (DTM / road-cut
      artefact beside the Kent Ridge Road footbridge). Check the ground shaping there and the ramp's real fall
      (1:12 for a wheelchair ramp would be ~1.2 m per leg).
      (done 2026-12-24: not the DTM: the 8.2 m reading is the top tread of footbridge stair w157966994, lifted to
      the AYE footbridge deck (bridges.ts targets), whose default 2.8 m width covers the ramp's west end and the
      first 8 m of its east leg (OSM puts the ramp 1.1 m from the stair's centreline). Footpath ribbons draped on
      the tread lookup and rose as a ~7 m sheet up the stair side. terrain.ts now drapes all path ribbons on the
      ground under stair flights (drapeUnderStairs; treads cover them where they meet): 54 ways had a sample
      lifted > 0.3 m, the worst 5-8 m (w174886385, w167293144, w431715546, w162218918, w1203478923). Real fall
      split out below.)
- [x] Audit other switchbacks: scan all footway / steps / covered ways for parallel legs < their width apart
      (the four fixed here came from the restored corner nodes; base ways may hold more) and add switchback
      overrides; stair handrails on switchbacks run diagonally across the turn landings (planStairRails joins
      the last tread of one leg to the first of the next).
      (done 2026-12-24: new scripts/audit_switchbacks.py lists antiparallel side-by-side legs closer than the drawn
      width; 7 more got switchback overrides from a fresh OSM API pull: steps w1135080139 (2.2 m), w174886393
      (covered, 2.4 m), w459364016 (2.4 m), footways w1186360525 (wheelchair zigzag, 1.6 m), w1315971819 (2.45 m),
      w1315975137 (PGPR layer -1 zigzag, 0.85 m, low) and covered ramp w1203478923 (0.97 m + one hairpin roof, low).
      planStairRails now follows the edges round bends (no chord between long tread midpoints) and trims the
      inner rail a tread half-width each side of sharp (> 60 deg) turns, so turn landings keep only the stretch
      facing the gap between legs. Leftovers split out below)
- [ ] Hairpin ramp w1203478924's real fall and the AYE footbridge w157966993 landing: the ramp (wheelchair=yes,
      incline=down from the deck end node) is drawn at grade, but OSM starts it at the deck landing, ~6.9 m up on
      the game's 5.4 m-clearance deck: 38 m of ramp can't fall that at 1:12, so the deck is probably lower over the
      kerb, or the ramp meets a lift / the stair's landing. Esri z19 shadows (low confidence): the deck's shadow
      falls ~4.5 m west on the AYE, the north kerb wall's ~2 m, hinting the AYE runs ~2-3 m below the kerb here
      (the DTM sees no cutting). Find a photo / LTA drawing of this footbridge's north landing.
      (2026-12-25, blocked: OSM API pull: w157966993 (bridge=yes, covered=yes, layer=1, wheelchair=yes, 2 nodes,
      ~27 m) crosses West Coast Highway (trunk, both carriageways), not the AYE, at the West Coast Park end; its north
      kerb is WCH's, not Kent Ridge Road's. OSM tags maxheight=4.5 on the WCH segments right under it (w479540536,
      w479540539, w528461171), but a full-map pull finds the same 4.5 on nearly every AYE / Clementi Road / NBV Road
      segment under a structure (~50 ways): Singapore's generic vehicle height-limit sign, not a clearance, so the
      deck keeps LTA's 5.4 m. Web search finds no photo / drawing of this footbridge. Still needs a photo.)
- [x] Switchback footpath ribbons keep the 2.2 m width floor (terrain.ts buildVectorPathsMesh Math.max(width,
      2.2)), so the narrowed legs of w1203478924 (1.26 m) / w439015411 (1.1 m) still draw as overlapping ribbons
      (z-fight under one roof); use r.width for switchback ways as stairs.ts does.
      (done 2026-12-24: buildVectorPathsMesh draws switchback ways at r.width, no 2.2 m floor)
- [x] Bridge hairpin ramp w1214527783 (bridge=yes, footway, incline=up, (92-118, 291-324)): OSM draws a 35.8 m leg
      out and a 37.6 m leg back 0.27-0.3 m apart (scripts/audit_switchbacks.py), so its two bridge decks overlap.
      Find what it is (photo / imagery: a ramp up to a link bridge?) and give it real leg spacing or a centre
      override; switchback.legWidth can't go below 0.8 m.
      (done 2026-12-25: it leaves the top of the private footway w1214527782/4 (incline=up from Prince George's Park
      road along the Greenhouse w84517830's SE wall) and folds back SW and NE again to the Temasek Life Sciences Lab
      w84517831 wall: 3 legs within 0.8 m. Esri z19 shows a ~5 m band of parallel strips beside the Greenhouse.
      road_overrides.json pts + switchback redraw it as two 1.6 m legs at 2.1 / 3.7 m off the footway (low
      confidence); campus.ts bridge decks keep switchback leg widths (no 2.8 m floor). Levels split out below)
- [ ] TLL ramp w1214527783 levels: its two legs (bridge=yes, incline=up) and the footway below stay at grade; the
      Temasek Life Sciences Lab entrance it reaches and whether the legs are ramps or stepped (the z19 strips) are
      unsourced. Find a photo of the Greenhouse-side ramp, then lift the legs (arc-length climb like stairs.ts).
      (2026-12-25, blocked: web search finds no photo of the ramp; tll.org.sg greenhouse / location pages and the
      Temasek 2014 "Inside TLL" article say nothing of external access (directions: "via Heng Mui Keng Terrace and
      Business Link"); the greenhouse page's 360 tour isn't readable by a fetch. Needs a photo / someone on site.)
- [ ] Campus maxheight=4.5 overrides (road_overrides.json: Lower Kent Ridge Road w664251193 / w688475482 /
      w690616811) may be the generic Singapore 4.5 m height-limit sign (OSM carries 4.5 on ~50 AYE / Clementi Road
      segments under structures), not the bridge clearance, so those decks may sit too low. Compare with photos of
      bridges w142076344 / w1208965354; the 7 / 7.5 m tags elsewhere are clearly specific.
      (2026-12-25, blocked: web search for Lower Kent Ridge Road footbridge clearance / height limit finds only OSM
      way pages and LTA's generic development guide; no photo of the signs. Needs a street-level photo.)
- [x] Tiny looped covered stairs w1561302427 (level 1) / w1561302429 (level 0) at (885-887, 134-136): ~2 x 3 m
      U loops with legs 0.4-0.85 m apart, drawn as 2.8 m tread slabs stacked in one spot. Probably a stair core
      (check OSM tags around it / NUH-side buildings); hide them (indoor) or model one flight.
      (done 2026-12-25: OSM API pull: they are the stacked dogleg stair core (level 0 loop + level 1 loop, elevator
      n10686208824 level 0;1 beside) at the east end of covered footbridge w1208965354 over Lower Kent Ridge Road by
      NUH bus stop 18071; in game they drew as roof bays on columns with no treads (both loop ends sat < 1 m from the
      deck end, so both got the deck height) and the deck had no way up. Redrawn as one dogleg (road_overrides.json
      centre + switchback {legWidth 1.3, roof}, deck end / foot nodeMerges, stub + upper loop dropped; the centre
      check now lets shared nodes survive as the centre's ends; covered steps take a switchback roof as one level
      roof over all legs). Played in headless Chromium: ground 19.6 m -> deck 22.94 m and onto the bridge. Low
      confidence on size / turn; follow-ups below)
- [x] NUH footbridge stair core (w1561302429) follow-ups: the far-end turn is a sloped run of winder treads (the
      arc-length climb has no flat landing) and the core is open at height: nothing stops a player walking off the
      turn's outer end (seen in the walk test). Give switchback stairs a flat landing per turn and a parapet / wall
      on the core's open sides (a stair core is usually walled; no photo found).
      (done 2026-12-25: stairs.ts turnLandings: every switchback flight keeps half a leg width each side of a sharp
      (> 60 deg) vertex, and a dogleg's whole cross piece, flat; the climb is spread over the legs only (the NUH core
      now 23 treads at 0.28-0.30 m / 0.157 m risers with a flat 21.37 m landing; w174886393 also gets its landings).
      The handrails of switchback flights carry thin parapet colliders (194 strips); headless walk: blocked by the far
      landing wall and leg 2's outer wall, then up onto the deck. Solid core walls left out (unsourced); follow-ups below)
- [ ] Elevator link w1148565259 (covered, level=1, from the w1208965354 deck end to elevator n10686208824 at
      (882.9, 131.3)) is not a bridge, so its roof is built from the ground and joins the deck roof as a steep tilted
      sheet (pre-existing; its end now sits on the stair-core top). OSM level 1 = deck level: carry it on the deck
      (a short level deck at the bridge height) or tag it bridge-like in road_overrides.json.
- [ ] Switchback turn corners: legs' treads end at the turn vertex and the landing tread spans only the cross piece,
      so the outer corner square (half a leg width each way) at each turn is untreaded and the outer rail cuts it
      diagonally (seen on the NUH core). Add a corner landing square per sharp turn (tread at the landing level) and
      run the outer rail round its two edges.
- [ ] Stair-core enclosure: the NUH dogleg (w1561302429) is now rail-guarded with invisible parapet colliders under
      the rails, but a real core is likely walled / balustraded solid. Find a photo of the stair by NUH bus stop 18071
      (Lower Kent Ridge Road footbridge w1208965354) and, if walled, draw solid parapet panels under the rails.
- [ ] Inner handrails now break a tread half-width each side of any sharp (> 60 deg) bend (stairs.ts
      planStairRails), which suits switchback landings but also gaps the inner rail of plain L-shaped flights;
      check an L flight in game and keep the inner corner continuous there if it looks wrong (e.g. only trim when
      the next turn folds back within a few metres).
- [ ] Minor folded ways the switchback audit leaves: w1284887844 (indoor=yes footway drawn out to entrance
      n11252774940 and back, a ribbon spur; indoor footways still draw as outdoor ribbons) and w144373279 (Varsity
      Park Path 3, a 2.3 m wiggle; OSM edited it 2026-12-23 after the base pull).
- [ ] Re-run scripts/audit_osm_steps.py: the "_audit" block in osm_steps.json is from 2026-12-15 and stale after
      the DTM / ground-patch changes (a re-run now finds 10 opposite, 31 flat, 1 step_count mismatch: the PGP
      w1310581360, 47 steps on a 0.5 m DTM rise); review the new flat / opposite ways for patches.
- [ ] w874067395 (OSM building=roof, layer=1, 23 nodes, (374-501, -10..44) at the Science Drive 2 cul-de-sac end) is
      not in open_roofs.json, so it renders as a solid 3.5 m block standing over the road and the covered linkways
      w647085174 / w874067398. Esri z19 shows asphalt (road on a deck?) over most of it. Find what it is (canopy over
      the drop-off vs. a deck the road runs on; OSM API, photos) and draw it accordingly; then audit the other
      building=roof ways missing from open_roofs.json with an OSM API pull (the API answers from the sandbox).
- [ ] Covered linkway ends at different levels (> 0.8 m, e.g. footbridge decks meeting grade linkways:
      w146928003 deck end on w876477001 at (-400.5, -123.2), w991613505 deck -> w991613506 at (-788.2, -914.9),
      w142076344 -> w546382547 at (-138.5, -240.5)): roofs overlap / stack with square ends. Probably right
      (a ramp or stair landing under a step in the roof) but check a photo of one before changing.
- [ ] Covered branch cut edges that would run past the other roof's end (branch() skips them, so the roofs
      overlap): e.g. w1203478923 starting 1.2 m from w1203478929's start at (-332, 828) (the 1.2 m piece of
      w1203478929 before that node is not wholly under w1203478923, so it stays). Treat a branch ending
      within a roof width of the other roof's end as an L joint (mitre the two ends) instead.
- [ ] Hairpin joins (> 100 deg) between covered ways keep square overlapping ends: w163131783 -> w1203478209
      at (-250.4, 473.8) (Kent Ridge, ~117 deg) and the w1203478923 -> w157966993 hairpin at (-339.2, 824.7)
      over covered steps w157966995. Check the real layout (photo / OSM) before reshaping; fold into the
      "bends over 100 deg" mitre item below if they are real hairpins.
- [ ] Linkway columns at branch openings: the dropped in-opening columns leave the through roof's bay on one
      column at that eave; real T joints likely have corner columns either side of the opening (spacing not
      sourced, needs a photo of a campus T joint, e.g. UTown (757, 155) or Town Plaza (-254.7, -785.2)).
- [ ] Covered steps roofs (stepped level bays, campus.ts buildCoveredWalkways) and bends over 100 deg keep square
      bay ends; mitre them too (stepped bays need the mitre at each bay's own height).
- [ ] Kerb-return asphalt reads darker than the road ribbons (colM 0.056 vs the lit ribbon tone) and its 1 m overlap
      onto the ribbon hides the lane edge line round every return (most visible at the public-junction corners and
      the slip-lane island noses). Match the ribbon's colour / grain and stop the overlap short of the edge line.
- [ ] Link / ramp merge-diverge nodes (74): where a *_link ribbon meets its main carriageway the two ribbons overlap
      with square ends, leaving dark asphalt slabs poking past the kerb (e.g. island apex (1243.0, -758.9) one-north
      Gateway x North Buona Vista Road, (1027.8, -314.1) and (-924.5, 485.6)). Trim / taper the link ribbon ends
      into the main carriageway edge (gore area) instead of overlapping. Source for the island corners at the link ends:
      LTA SDRE14/9/TMM2 nosing (diverging R 600 / X 600 / Y 3600 mm, merging R 300 / X 300 / Y 1800 mm; same
      island_nose helper in enrich_world.py).
- [ ] Grass polygons drawn over carriageways at the outer public junctions: a green landuse / verge polygon covers
      the road at Clementi Road x Pasir Panjang Road (around (-925, 470), whole carriageway south of the node), North
      Buona Vista Road x Dover Road (~(1031, -318), arrow-shaped patch across the slip lane) and one-north Gateway
      (~(1225, -760) and ~(1265, -765)). Find which polygon (OSM landuse / grass / ground patch) and clip it to the
      road edges via landuse_overrides.json.
- [ ] Public junction corners misaligned with OSM: North Buona Vista Road x one-north Gateway (square corner
      (1253.9, -775.3)) sits ~5 m inside the real kerb on Esri z19 (pedestrian crossing NE of it), and Commonwealth
      Avenue West x Dover Avenue (740.1, -1329.6) lands on a building footprint. Check the OSM geometry there and
      move / drop those returns (kerb_returns.json overrides) once a photo or clearer imagery confirms.
- [ ] Accesses onto a one-way public carriageway half with service arms on both sides (e.g. Kent Ridge Terminal x
      Clementi Road (-796, 299), (-738, -336)) get no return at all (skipped so no return faces the median);
      handle per side.
- [ ] Kerb returns follow straight arms only: where an arm bends within the tangent length or is shorter than it,
      the arc can overhang the verge; also trees / shrubs planted before the returns existed may stand on the
      ~2 m2 corner fills (check enrich_trees clearance against world.kerbReturns). Shrubs too: the public-road
      access returns show hedge blocks standing on the fill (Pasir Panjang Road (-308, 684), Dover Road (221, -1190)).
- [ ] Driveway / car-park mouths on service-kind roads (not campus-class) get no gratings at all (only campus ways carry
      them); ~1,050 of the 1,201 OSM driveway / parking_aisle ways attach to service roads. Check whether NUS service
      roads have kerbed gutters (photos) before extending.
- [ ] AS 5 photo gratings (isb_network.json footpath.drains.gratings) are still 1.0 x 0.3 m from the pinhole estimate
      while the campus kerbs now use SDRE14/2/DRA5's ~0.86 x 0.25 m; re-measure them on references/isb-stops/ref_01.jpg
      against the SDRE size and align if the photo allows (keep the photo stations).
- [ ] Gutter gratings on public roads (secondary / primary: Clementi Road, South Buona Vista Road, Kent Ridge Road...)
      are not drawn: only campus-class ways get them. Check a street photo / z19 for their pitch and extend `kinds`.
- [ ] AS 5 brick strip inspection-chamber cover (~1.2 x 0.8 m steel plate, foreground of references/isb-stops/ref_01.jpg)
      is undrawn; place it from the photo (pinhole estimate as for the gratings) in isb_network.json footpath.drains.
- [ ] Bus-stop shelters and the AS 5 planter have no colliders (the player walks through posts, benches and the
      0.7 m planter wall); add one box collider per shelter pad / planter like other street furniture.
- [ ] Audit OSM amenity=parking polygons that run past their aisles / bays to a road edge (Carpark 14 did, over
      the AS 5 bank): the parking shader paints asphalt and procedural bays over the whole polygon. Compare each
      polygon with its OSM parking_aisle / parking_space ways and clip via landuse_overrides.json where it overreaches.
- [ ] Kerbside footpaths at other ISB stops: only AS 5 has one (one photo). Check photos of other kerbside stops
      (e.g. BIZ 2, LT 27, Opp UHC, Ventus) for brick / concrete paving at the kerb and add
      isb_network.json kerbside.footpath entries where a photo shows one.
- [ ] Bus stops in bays / loops get no box (IT, S12, Kent Ridge Bus Terminal, PGP Terminal, COM 3, University Town,
      Kent Vale, PGP Foyer: service roads or > 8 m off a road). BUS1's bus-bay sheet marks only the 200 mm kerb band;
      check whether these bays carry other markings.
- [ ] Double yellow lines at driveway / car-park entrances (OSM service=driveway 720 ways, parking_aisle 481; now in
      osm_roads.json): apply_yellow_line_gaps breaks them there like a road junction (low confidence). Check photos /
      Mapillary of a few NUS entrances (e.g. Dover Rise at (850, -689), Lower Kent Ridge Road at (682, -36)) for
      whether the lines turn in or run across the dropped kerb, and exempt driveways if they run across.
- [ ] Campus-class lanes with no kerb (narrow service-like residential lanes, car-park loops) still get double
      yellow lines; find which campus ways are un-kerbed (OSM kerb tags, imagery) and drop the lines there.
- [ ] Service-kind ways with OSM lanes (700 two-way 1+1, 10 three-lane, e.g. Medical Drive w744674776, Science
      Park Drive w652283342) get no lane paint or lane-based width (apply_osm_roads skips kind "service"); check
      on imagery whether those are real marked carriageways and add them to LANED_KINDS if so.
- [ ] 2-lane oneway carriageways (175 tertiary ways, e.g. Kent Ridge Crescent / Lower Kent Ridge Road halves)
      shrank 10.5 -> 7.0 m (LTA one-way 2-lane carriageway) and the medians between paired carriageways now show as grass; check the median
      landscaping (shrubs / trees avoid the road mask, but some medians may be paved or kerbed islands).
- [ ] Expressway shoulder / edge-strip widths and the AYE's real lane widths are unsourced (the AYE predates the
      2018 3.5 / 3.2 m standard, so it may have 3.7 / 3.5 m lanes): find LTA "Standard Details of Road Elements"
      or "Civil Design Criteria" (named by the LTA work-zone COP as the reference) and update
      enrich_world.py KERB_LANE / INNER_LANE / SHOULDER.
- [ ] Road bridge decks (Clementi Road over the AYE) draw as the plain grey footbridge deck with railings and
      0.8 m piers every 14 m at the centreline: give road bridges lane markings / kerbs and wider pier pairs or
      a box girder, and check the real approach gradient (1:12 is the footbridge ramp limit, low confidence).
- [ ] Footbridge stairs: the flights up to lifted decks are straight solid plinths along each OSM steps way
      (src/engine/stairs.ts targets), riser count from the rise; real stair towers usually switch back with
      landings and open soffits, and some POBs have lifts (w174886364 has an LTA lift). Check photos per bridge.
      w142086687 (Clementi Road at (-708, -452)) sits on 10 m of DTM fall across 50 m, so its west flight
      w597137342 climbs ~10 m: check the real ground levels there. Steps w1488826876, w173552230, w174886245,
      w1561302427 (listed against layer=1 decks in "_flatReview") do not end on a lifted deck: check each.
- [ ] Steps w685556123 (top end on SDE4 w628774809) and w628773905 (top end on building w142079254 by the Central
      Library) climb to a building the DTM puts lower; find each entrance level (OSM entrance level / photos)
      and add a ground patch if sourced (see ground_patches.json "_oppositeReview").
- [x] Escalators: 10 OSM steps ways are conveying=yes (e.g. w439837569 level 0;-1, 39 m, covered, near
      UTown; w1555149658/60 level -1;-3). They now get no treads (drawn as the flat ribbon); build an
      escalator model (truss, balustrade, steps) where they are outdoors, skip indoor ones.
      (done 2026-12-15: none is outdoors (tunnel / level < 0 / indoor=yes / inside a footprint); the model
      (planEscalators + buildEscalatorMesh) is in place for when OSM maps one; indoor / underground steps
      no longer drawn on the surface)
- [x] KR MRT / NUH: OSM building w167631174 (building=train_station, layer=1, at ~(950, 449)) is drawn as a
      16 m 4-storey block, and the covered escalator w439837569 (level 0;-1) runs through it down to the
      layer -1 tunnel footway w439837572. It is probably an MRT/NUH entrance canopy over the escalator, not a
      4-storey block: find its real form (photos, LTA / NUH wayfinding) and set height / remove in
      building_overrides.json; then the escalator model could show under it.
      (done 2026-12-16: it is Kent Ridge MRT Exit B (OSM subway_entrance ref=B n1840733419 inside it, Exit B
      bus stop 15139 beside it; LTG: Exit B "lead[s] to street level", not barrier-free); rebuilt as a 4.2 m
      single-storey escalator enclosure with the Exit B sign over a mouth on the NW face where covered footway
      w664293452 arrives; escalator ribbon hidden (it descends to B1). Look is low confidence, photo split out)
- [ ] KR MRT Exit B look: the enclosure (src/landmarks/central.ts, "Exit B") is a guessed grey box with a flat
      roof (no photo: Commons "Kent Ridge MRT Station" has Exit A only; LTG has no Exit B photo). Find a photo
      (Mapillary, Google Street View-free sources, SMRT / LTA pages) and fix height, roof, cladding, door side.
- [ ] Conveying motion: escalator steps are static ground (stairGrid); carry the player along the incline
      direction when standing on one (only matters once an outdoor escalator exists).
- [x] Covered steps: 57 OSM steps ways are covered=yes (now carried in world.json as covered) but the flights
      have no roof; reuse the covered-linkway roof along the flight, stepping with the treads.
      (done 2026-12-16: 49 outdoor ways roofed in level 2.4 m bays; 6 bridge, 2 escalator ways skipped)
- [ ] Covered steps roof form: the roofs over covered OSM steps are level 2.4 m bays stepping with the treads
      (src/engine/campus.ts buildCoveredWalkways), a guess; NUS covered stairs may use one sloped sheet. Check
      photos (e.g. w876477000 by the road at (-395, -99), w1181979592 at the Multi-Purpose Fields) and switch per
      way if sourced. The 6 covered steps ways tagged bridge=yes have no roof (no deck stairs are built).
- [ ] Steps w1181979592 ground levels (Carpark 10 / Multi-Purpose Fields ends) are unsourced; its 3.6 m rise is
      step_count x 0.15 m. Find a photo or survey level and adjust ground_patches.json.
- [ ] Flavours stalls: chicken rice, yong tau foo and western (OSM n11026965729 / n11153264939 / n11026965732)
      stand 5-10 m off the inner wall in a short row square to it, just SW of the main entrance; they are on
      the wall row for now. Build that island row (indoor canteen rows only support one wall row).
- [ ] SRC level 0 along Town Green (Super Snacks w438349841, Bookhaven w438349840, Hair Destination, Skosk,
      Waa Cow, FairPrice Xpress node, FRANK by OCBC) is a solid plinth under Flavours; the game's SRC datum
      (14.6 m) sits above all the ground on this side, so the Town Green face is a 5-9 m blank plinth. Rebuild the
      SRC's levels from OSM (L0 at Town Green grade, L1 at College Avenue West grade) and open the L0 shopfronts.
- [ ] Wandering NPCs can't climb The Deck stairs or enter raised indoor halls (terrain-height
      only); add simple floor-zone awareness so students sit in canteens. (2026-12-13: terraced
      canteen decks are now ground pads in getGroundHeight, so NPCs stand on them, but wanderers
      still pop up/down at deck edges instead of using the stairs/edge steps.)
- [ ] Merge the rebuilt Techno Edge block (~7 meshes) into fewer draw calls.
- [ ] Facade data for Sheares Hall, KE7, Tembusu, CAPT, RC4, COM3, T-Lab, E7, AS8 from text
      sources (NUS/hall/college pages, architect project pages, SIA awards). Commons was crawled
      2026-12-12 (KR campus, halls, faculties, UTown categories): no photos of these exist there
      (AS8 only distant in "FASS (Entrance B), Feb 2020"). Record facts only, no unlicensed photos.
- [ ] Kent Ridge Hall: find which OSM way is the ochre 4-storey entrance/admin block next to KR-A
      (photo references/kent-ridge-hall) and give it wall #C29A5E + rooftop louvre pergola.
- [ ] scripts/fetch_references.py rewrites references/manifest.json wholesale and would drop the
      licence/author/descriptionUrl fields added 2026-12-12; make it merge instead. Note: the
      Commons API 429s heavily from the sandbox; HTML category pages + one batched imageinfo call work.
- [ ] BIZ2 storey count is OSM's 6 (unverified); find a text source (NUS Business School / OED pages,
      room numbers like "BIZ2 #0x-xx") and set it in building_overrides.json.
- [ ] MD6 footprint (OSM w141912974) renders as one wide block; the real CTM is a slab tower with a
      lower podium. Check OSM building:part / photos and split heights if sourced.
- [ ] Audit the remaining hand-placed areas in build_world.py (engineering, fass, science, kr-mrt,
      pgpr, rc-north…) the same way: move them into scripts/data/area_overrides.json with member
      buildings so labels sit on real footprints.
- [ ] Covered linkways: older concrete flat-roof linkways (e.g. FASS AS-block bridges, references/
      fass-as/ref_01.jpg, with a service pipe on top) are all rendered in the metal style; tag
      them per OSM way/area if a source distinguishes them.
- [ ] Covered linkways: OSM 'covered' ways that run along building walls get free-standing columns
      that can clip into the facade; skip the wall-side column when it falls inside a footprint.
- [ ] ISB: "Prince George's Park Terminal" stop position is a carried-over guess (no OSM node / LTA
      code); find it (OSM edit history, NUS map, photos) and update scripts/data/isb_network.json.
- [ ] ISB: D2 stop list is from LTG (Dec 2025) but NUS's ISB page now shows "D2-post-amendment" (Oct
      2026, image only); re-check D2 when a text source appears. Route colours are a game palette.
- [ ] ISB: routes are A*-routed on an undirected road graph; respect OSM oneway and check each
      loop's direction (A1 anti-clockwise, A2 clockwise) and the KR Bus Terminal / COM3 turnarounds.
- [x] ISB: bus-stop totem fits only 2 badges per row; stops with 5 services (Museum, PGP Ter) need a
      3-per-row layout. Also no LTA-style stop code shown for stops that have one. (done 2026-12-12
      with the shelter rework: one auto-fitted service row, LTA code under the pole pictogram)
- [ ] Bus stops: several shelters sit inside/against building footprints (Kent Ridge Bus Terminal,
      LT 27, Kent Ridge MRT); offset the shelter away from the road until its pad clears OSM footprints,
      or use OSM shelter=yes / amenity=shelter ways near each stop if they exist.
- [ ] Bus stops on public roads with LTA codes (LT 27, YIH, CLB, Museum, KR MRT…) also serve public
      buses (e.g. SBS 95 at LT 27, ref photo references/isb-stops/ref_02.jpg) and use LTA shelters; add
      the public services' plates (LTA DataMall / sgbusdata services per stop) and an LTA shelter style.
- [ ] Frontier floor still follows the slope (DTM falls ~6.4 m across the hall, with a strong
      cross-slope: straight terrace bands would need 4 m fills). Find a source for its real floor
      levels (NUS OED/Science pages, photos) or terrace it in 2-D (bands along both axes).
- [ ] Plazas: OSM plaza polygons drape on the DTM (e.g. -284,160 falls 18 m; 485,124 12 m;
      -56,-351 9 m). Terracing them needs terrain support: cut/fill the base terrain mesh
      (192-seg grid, ~11.6 m cells) under level pads, or punch it and add a local fine patch.
      (2026-12-13: cuts exist now: TerrainSystem.addTerrainCuts hides terrain/landuse/paths/roads
      above y inside a polygon, max 6 cuts / 96 vertices in total; fills still need geometry.)
- [ ] Canteen edge steps add ~470 rotated box colliders (one per tread per 2.4 m chunk); merge
      each flight into one sloped/stepped collider set to keep the collider grid lean.
- [ ] COM1 Level 2: the lobby stair/lifts are scenery (blocked). Sources: L2 is a "large open area"
      with Seminar Room 1 "directly ahead on the opposite side" (ALT 2023 venue page), the SoC main
      hallway (SUTD guide) and the rest of the Computing Gallery (comgallery.nus.edu.sg; NUS News
      2024 mentions a life-size IBM 1130 replica). Build it walkable once its position is sourced.
- [ ] COM1 lobby position is inferred (main glass doors + car porch off Computing Drive, so the
      south-west face; t=8-33 m along it). Verify with the OAM virtual tour
      (nus.edu.sg/oam/virtual-tour/computing) or the NUS OSA BIZ/COM access-routes map PDF (2026).
- [ ] Map: the campus-wide "NUS Kent Ridge Campus" label (area at 0,0) overlaps "Central Library &
      Forum"; hide radius>=1000 areas from map labels or offset them.
- [ ] CL Forum south: OSM footway w1285164874 runs from the top walkway's west end (frame u -14.7, v 169)
      down the strip west of the bleachers to the covered CLB Plaza at (-408, 28) (~4 m lower by the DTM);
      built as a balustrade for now. Find how it gets down (steps/ramp; photos, OSM step tags) and build it.
- [ ] CL Forum south levels: the top walkway (+1.8 m over the forum deck) and the south door (+3.0 m) are
      guesses kept under the L2 slab; only the climb direction is sourced (OSM incline tags). Look for
      ele / step_count tags or photos of the forum bleachers to fix the rises and the tier count (6).
- [ ] Audit OSM ways with indoor=* or building=grandstand/roof inside other footprints: w1202236080 (CL
      Forum bleachers) was being drawn as a 4-storey block inside the CLB. Pull tags via the OSM API and
      add `remove` entries (building_overrides.json ids.<id>.remove) for any other such ways.
- [ ] CLB main block: the 4 carves (L1 hall, forum, forum south x2) split the host mass into many
      extruded pieces (+15 draw calls with the forum south part). Merge the host pieces into one geometry.
- [ ] NUS Co-op @ CLB: size, shopfront and fit-out are generic (the CL map 2024 only shows the logo by
      a gap in the floor's east wall). Find photos / the NUS Co-op store page for its real extent and look,
      and whether it also opens to the outside (park side / Anna's x Union).
- [ ] CLB L1 gating: with the Chinese Library part open, the floor north of the Service Desk connects the
      foyer and the east arm around the main gantry line. Re-read the CL map 2024 L1 (curved wall around
      Staircase 6 / lift lobby, which side is inside the gantries) and add the missing partitions/glass.
- [ ] Anna's x Union court level: the seating strip (OSM w1202236356) + footway w1010906807 along the east
      face are dug down to Level 1 (44.5 m) with ~37 steps up north along the face, because Co-op / toilets
      next to it are OSM level=0 and UCI lists the cafe at "Forum", while the 23 m DTM puts the ground there
      3.5-6 m higher. Find photos / OSM step tags of the cafe's outdoor seating and fix the levels; the
      canopy (covered=yes) look is generic. Also the nook north of the tip (OSM toilets n11252779752, level=0,
      footway w1010906807 entering the Chinese Library block at frame (-312, 84)) is not built.
- [ ] Anna's x Union interior: counter/table layout and look are generic (no photos found: UCI page, OSM,
      delivery listing only). Find photos (Google Maps / Instagram / NUS news on the Dec 2024 opening).
- [ ] CLB L1 RBR: the map draws RBR as a walled room (entrance via the corridor + gantry beside the CALR);
      ours is open shelving in the west lobe behind one partition (u -351.5, v 69-84). Wall it in, and
      consider digging the north lobe (v < 69, the map's RBR reaches the north wall) with a terrain cut.
- [ ] CLB L1 Exit signs: the CL map 2024 L1 page marks green "Exit" signs at the park, KRC and
      forum-side doors, by Staircase 6 and in the RBR; add small running-man exit signs (atlas) there.
- [ ] CLB notch / cafe court: the notch south of the library's park door is now dug to the L1 floor
      with the cafe court (whole notch paved, cafe's notch-side wall glazed full height). Whether the
      notch is really open at floor level (vs. planters / steps) is unsourced; check photos of the
      "facing park" entrance when one turns up.

- [ ] Night: hand-built landmark glazing (makeGlowGlass in src/landmarks/central.ts etc., e.g. COM3's
      curtain wall) glows as one uniform sheet and ignores the hour; give it per-floor/bay variation
      and the same litHourFactor curve as the facade shader (src/engine/campus.ts).
- [ ] Fine Food lobby door: OSM entrance n11153264943 (wheelchair=yes) is on the hall's SW wall and
      opens into Create Tower's L1 lobby (NANO PARTEA #01-04 n9063633975, device charging n4379279161,
      outside door n11026965719 on the tower's south wall, toilets n10558561923, UTown Auditorium 1
      n11290813787). Carve that lobby (canteens.ts 'fine-food' SW cut) and open the door.
- [ ] Fine Food stalls: the auto row puts 6 stalls + tray return on the NW wall (OSM stall nodes Mala,
      Indian, Chinese mixed veg sit there); OSM juice n11026965724 + bubble tea n11026965725 stand ~10 m
      off that wall. Add a second short row there; the "14 real stalls" figure needs a source.
- [ ] Town Plaza east of x = -284 is still a closed glazed L1 block, but OSM maps the whole of r15314907
      as building=roof + highway=pedestrian (a covered plaza). Find photos of Town Plaza's ground level,
      then open the rest (the DTM rises to ~20.6 m toward the spine's east end: needs headroom) or
      record why parts are enclosed. The L2/curtain-wall mass above is from one photo (medium/low).
- [ ] Generic covered linkway w228622149 now runs ~32 m under the open Town Plaza roof (two roofs
      stacked); clip the generic canopy where a covered way runs under a landmark roof.

- [ ] Ground patch w438518209 (NUH, 46 steps): the 6.9 m rise (step_count x 0.15 m) and anchor=high (top
      kept at the service-road loop w526849477, bottom dug ~6.2 m) are guesses. Check NUH photos / wayfinding
      for whether the Mr. Bean / covered-linkway court (w438518518, w883110556) really sits a storey below the
      road; if so, widen the patch into a level lower court (the covered linkway bays now dip into the gully).
- [ ] Ground patches: draped road ribbons have only edge vertices across their width, so a road crossing a
      patch's cross-slope sags under the refined landuse (seen with anchor=mid at w438518209, where the patch
      also bulged the road loop). Keep patches clear of roads or add centre-line vertices in patch zones.
- [ ] OSM building=roof canopies still render as solid 3.5 m blocks with windows and wall colliders: w173224989
      (73 m along Lower Kent Ridge Road, over the KR MRT Exit A/NUH stop), w231917878 (94 m, Opp KR MRT stop),
      w251677507 (33 x 19 m, PGP Foyer stop), and probably many more campus-wide (build_world.py keeps no OSM
      building type; "roof" only maps to style generic / 1 level). Carry building=roof (+ layer, min_height if
      tagged) into world.json and draw them as open canopies (roof slab on posts, walk-through, roof collider only).
- [ ] Bus stops whose LTA / OSM point lies inside the carriageway (shelter pad still over the kerb): pgpr (-2.0), s12 (-1.0), it (-2.6), com3 (-1.4), s17 (-0.1), utown (-0.1). Check each on
      z19 imagery for a bus bay (indent the kerb) vs a kerbside stop (set the pad back like shelter_kerb_offset).
      (as5 done 2026-12-19 from its photo: mark a confirmed kerbside stop with "kerbside": {source} in
      isb_network.json and the pad is set back automatically.)
- [ ] Shelter size / alignment: the removed OSM shelter roofs were 6.6-17.5 m long (LT 27 w1151101075 17.5 m,
      AS 5 12.4 m, Opp NUSS 11.8 m, LT 13 10.2 m, TCOMS 7.2 m, Ventus 6.6 m; UHC w1151101068 3.3 x 10.6 m) but
      the procedural shelter is always 8.2 m and stands square to the nearest route segment (since 2026-12-19). Size and orient each shelter
      from its OSM roof outline (keep the outlines in isb_network.json or read them from the base world).
- [ ] Continuous centre lines, gaps: canopy hides most of Kent Ridge Road (w863022706, w640278283, w634934091 0-110),
      the SBV Road gaps between the 6 imaged runs and the other Dover Rise ways, so they keep the broken type E line;
      runs end on 11 m chunk edges. Check with clearer imagery / photos and extend or join runs (road_overrides.json
      "centreLine"). Also confirm F vs H (two lines) on Kent Ridge Road / SBV Road from a street-level photo.
- [ ] Junction approaches: z19 shows continuous lane / centre lines and turn arrows on the last ~20-30 m before
      junctions (Kent Ridge Drive w639741610, Create Way w440048516, Lower Kent Ridge Road w547650656, Kent Ridge
      Road w634317058 at the zebra crossing); the shader only paints dashes and no arrows. Find the LTA rule (RMS
      sheets on junction approaches) and paint continuous approach lines + arrows near tagged junctions.

- [ ] Building heights still guessed: about 660 buildings have no OSM height / building:levels and use build_world.py's
      default storeys. Largest first: Science Park HQ (r7801749_0), Kent Ridge Guild House Extension
      (w54619694), Institute of Microelectronics (r4548822_0), Hon Sui Sen Memorial Library (w54619685), Shaw Foundation
      Alumni House (w142080252). Add sourced ones to scripts/data/building_heights.json (heights) or building_overrides.json.
- [ ] building_heights.json entries with confidence low / guess (MD3, MD4, MD4A, MD5, MD7, MD9, LT 21 / 26 / 28 / 29, S10,
      Centre for Life Sciences, Frontier Phase 2): derived from sea-level roof heights minus the coarse DTM, about
      +/- 1 storey. Replace with storeys from photos or NUS pages.

- [ ] Kerb-return re-reads: the 'Kent Ridge Drive x Computing Drive, west corner' (3.5 m) read point (-469, 346) lies
      east of the mouth (drawn corners (-478.8, 349.1) W / (-473.8, 350.2) E) and the 'service road w142086306, east
      corner' (2.5 m) read point (-380, 390) matches no drawn corner; z19 there sits ~3-4 m off OSM and is partly under
      canopy, so re-read both from a street photo and add them to kerb_returns.json overrides[] (corner = drawn square
      kerb corner). More bus-route corners (UTown College Ave, Kent Ridge Crescent) would help too.

## Gameplay
- [ ] ISB timetable: K has no Sun/PH service, R1/R2 weekdays 07:40-19:30 only, all end 23:00
      (hours in scripts/data/isb_network.json); park buses off-hours using the in-game SGT clock.
- [ ] More NPC dialogue variety (time-of-day/weather aware lines, exam-season lines).
- [ ] New quests: UTown Starbucks study session, ISB K route, Science Library, CDE studio
      all-nighter, Kent Ridge Park canopy walk.
- [ ] Simple day-planner HUD: "next class" with a randomized timetable from real NUS
      module codes (NUSMods API is public: https://api.nusmods.com/v2/).

## Known issues
- [ ] Interiors are dark at night apart from emissive signs (no real lights).
- [ ] South-facing walls read bluish under the hemisphere light.
- [x] Buildings set into a slope stood too tall downhill: campus.ts now counts storeys from the lowest ground
      (five Street View roofs all within 1.8 m), on a bare-earth terrain (scripts/build_dtm.py).
- [x] `building=roof` ways in OSM are canopies on posts you can walk under (scripts/data/open_roofs.json), so The
      Terrace can be walked into.
- [ ] Open roofs: heights are guesses (3.1 m head room, 4.6 m over 300 m2). Measure the campus ones from photos.
- [x] The Deck's road side rebuilt from Street View (Computing Drive, Dec 2022): level balcony 8 m above the road,
      railed stair, green awnings, white band, teal glass, grey flat roof.
- [ ] The Deck: only the road side is sourced. The upper floor behind the glass, the louvred east wall and the inside
      levels need photos.
- [x] CL Forum: stood 4-9 m above the lawn on a solid base. 360-degree photos from both sides show its floor at
      grade, so the block was 6 m too high rather than missing a storey (done 2026-12-22)
- [ ] CL Forum aisle steps: the garden panorama (Nov 2012) shows red-paved steps with steel rails on the garden
      edge climbing about 3.3 m with a double-height opening over them; the sim's climb 1.8 m under the slab.
- [ ] Central Library Annexe level: still at its footprint's mean ground; check it against the main block's new floors.
- [ ] Kent Ridge Crescent by the CLB / AS8 stop is red-paved with white chevrons in Street View (Jul 2024, seen
      from (-448, 6)); the sim draws plain asphalt. Find how far the red surface runs.
- [ ] Ground patches (terrain.ts patchDelta) aim the flight ends using getDtmHeight, but ground lookups add the delta
      to the mesh height, so a patched end can miss its target by ~0.2-0.3 m (w1162462973 top: 11.25 vs 11.0).

## Done log
- 2026-12-23: covered linkway roofs mitred at bends (campus.ts buildCoveredWalkways): bays next to a 3-100 deg OSM bend end on the turn bisector (403 bends; mitred bays baked into one split world-space mesh, +2 draw calls at the NBV slip view), no more notches / overlaps; short (< 1.2 m) segments keep their bay; polylines not filleted (straight-bay structures, footway ribbons already mitred). Left: joins between different ways, covered steps roofs.
- 2026-12-23: Clementi Road slip w265150882 re-shaped from Esri z19 (road_overrides.json `pts`, new validated polyline override in enrich_world.py): kink node dropped, one node moved onto the kerb-read centre; fillet R ~11 -> ~26 m. Left: NBV Road slip w168241645 under canopy on every release (new blocked item).
- 2026-12-23: slip lanes' curved kerbs: *_link ways (64, non-bridge) filleted at every node turning >= 3 deg with tangent arcs joining at segment midpoints (enrich_world.py apply_link_fillets, kerb_returns.json linkFillet); <= 0.33 m off OSM on slip lanes, <= 1.9 m on expressway ramps; kerb returns / island noses unchanged, planting kept on the raw OSM lines (trees / shrubs byte-identical). Left: two slip lanes tighter than R 15 m, faceted walkways.
- 2026-12-23: slip-lane channelising island apexes to LTA SDRE14/9/TMM2 (found: SDRE14-9_TMM_1-9-MAY_2019.pdf): 9 noses now set back 0.6 m from both carriageway kerbs with 3.6 m tapers and an R 0.6 m nose (was a 1.0 m guessed round on the square corner); kerb_returns.json publicJunctionIslandNose {R, X, Y}, world.kerbReturnTapers drawn by terrain.ts. Left: slip lanes' curved kerbs, kerb-return colour mismatch, link gore ends (TMM2 merge/diverge values noted there).
- 2026-12-22: Slip-lane channelising island noses: the 9 public x public corners with a slip lane now round their apex with a 1.0 m nose (kerb_returns.json publicJunctionIslandNose, guessed, low confidence) instead of staying square; 919 kerb returns. Left: slip-lane kerbs / island offsets, link merge-diverge overlaps, grass polygons over junction carriageways (new items).
- 2026-12-22: kerb returns at public x public junctions: outer-kerb rule (one-way halves keep median faces square, corners with a slip-lane link within 90 m skipped) draws 7 returns at R 4.0 m (two z19 reads, low confidence; kerb_returns.json publicJunctionRadius + 2 per-corner overrides) on Clementi x West Coast, Dover Road x Dover Avenue, Commonwealth Ave West x Dover Avenue, NBV x one-north Gateway; same mesh, no new draw call. Left: slip-lane islands / link nodes, two misaligned corners (new items).
- 2026-12-22: per-corner kerb radii: kerb_returns.json overrides[] (square kerb corner + radius, matched within 2.5 m) replace the class default on that corner's return and driveway inlet tangent point (enrich_world.py kerb_radius_lookup); PGP side road west 4.5 m / east island nose 1.5 m applied from the existing z19 reads, the Computing Drive / w142086306 reads didn't map onto a drawn corner (new re-read item).
- 2026-12-22: turning kerb returns at 199 accesses onto public roads (service way x one named public road, R 3.0 m per
  RT-COP Table 4.1, low confidence); public x public junctions / slip roads still square (new item).
- 2026-12-22: turning kerb radii: 704 circular kerb returns (R 3.0 m, median of five z19 corner reads 1.5-4.5 m; LTA RT-COP V2.0 Table 4.1 3-5 m for accesses) fill the square corners at campus junctions and driveway mouths, with the double yellow lines running round the arc (scripts/data/kerb_returns.json -> apply_yellow_line_gaps -> world.kerbReturns -> one mesh in terrain.ts, +1 draw call, ~14k tris); driveway gully inlets now sit on the drawn tangent points (247 inlets, 6,383 gratings). Left: public-road corners, per-corner radii, bent arms / planting on fills (new items).
- 2026-12-22: driveway kerb-radius inlets: one gully grating on each side of 144 OSM driveway / parking_aisle mouths on campus ways (236 inlets) at the turning-kerb tangent point per LTA RT-COP V1.2 Fig. 7.19, 4.0 m past the square kerb corner (Table 5.1: 3-5 m, low confidence), regular stations cleared off the radius; 6,548 gratings, still one instanced mesh. Left: real corner radii (kerbs are square), mouths on service roads (new items).
- 2026-12-22: gutter gratings to LTA SDRE14/2/DRA5 (0.86 x 0.25 m, flush with the kerb, 20 mm flats + middle bar texture) and PUB COP 3 m tightening on 138 bends + the blind kerb of 12 falling T-junctions (Drawing No. 3 note 4); 6,483 gratings (was 5,656), still one instanced mesh. Left: driveway tangent-point inlets, AS 5 photo grating size (new items); bend / DTM-slope thresholds unsourced.
- 2026-12-22: gully gratings network-wide: 5,656 steel gratings (1.0 x 0.3 m, AS 5 photo) at 7 m along both kerbs of campus ways, stopping at junction mouths (scripts/data/gutter_gratings.json -> enrich_world.py apply_gutter_gratings -> world.gutterGratings -> one InstancedMesh in campus.ts; texture shared with buses.ts via src/engine/grating.ts). Pitch cites PUB COP 7th ed. cl. 9.8.1 (max 6 m) + the AS 5 photo; low confidence. Bend / junction tightening, SDRE size, public roads and the AS 5 inspection-chamber cover left open.
- 2026-12-21: AS 5 kerb drains from its photo: open concrete U-drain (0.45 m, dark channel between concrete walls) behind the brick strip from the pad's east corner ~5.5 m east, and two steel gully gratings (0.3 x 1.0 m) in the kerb gutter at -2.2 / +4.9 m from the pad end (isb_network.json footpath.drains -> enrich_world.py offset_line -> busStops uDrain / gratings -> buses.ts; +3 draw calls). Left: drain run past the photo, gratings elsewhere, inspection cover (new items).
- 2026-12-21: AS 5 brick kerb strip extended ~10 m west of the steps' foot to (-580, 325.8), where Esri z19 imagery still shows the brick band (isb_network.json footpath.along end + source; Esri Wayback 2015-2023 checked, all canopy-covered). Left: sidewalk (-580 -> -629) under canopy needs a street-level photo (new item).
- 2026-12-21: AS 5 surroundings: brick kerb strip extended over the OSM-mapped north sidewalk (~90 m, steps w849670879 -> Computing Drive; footpath.along in isb_network.json), raised concrete planter behind the shelter (low confidence, buses.ts), Carpark 14 clipped off the bank via new landuse_overrides.json. Left: sidewalk west of the steps, kerb drains, shelter colliders, parking-polygon audit.
- 2026-12-21: AS 5 brick kerbside footpath from its photo: new footway strip (isb_network.json kerbside.footpath -> enrich_world.py apply_kerbside_footpaths, 2.4 m red brick pavers + grey edging in terrain.ts), shelter pad set back behind it, planting cleared off it. Left: strip extent past the box, raised planter, other stops (Commons 429).
- 2026-12-21: bus-stop kerb band (LTA BUS1 200 mm yellow footpath band) left undrawn on photo evidence: AS 5 (references/isb-stops/ref_01.jpg) has plain grey kerb + red brick paving, no band; noted at BUS_BOX_L in enrich_world.py. Left: other stops unchecked (Commons 429), AS 5 paving look (new item).
- 2026-12-19: ISB shelters now stand square to the road: buses.ts faces each shelter at the nearest route segment's perpendicular foot (was the nearest polyline vertex, which skewed AS 5 ~60 deg over the kerb); AS 5 marked kerbside from its photo (isb_network.json "kerbside"), pad set back onto the pavement. Bus-stop box photo check blocked (Commons 429). Left: other in-carriageway stops (pgpr, s12, it, com3, s17, utown), shelter lengths.
- 2026-12-19: LTA bus-stop boxes (SDRE14/11/BUS1: 3 m x 18 m + 600 mm end bars, yellow outline; NUS-style diagonal hatching on campus ways from the AS 5 photo) at 25 kerbside ISB stops, double yellow lines broken over them (enrich_world.py apply_bus_stop_boxes -> roads "busBoxes", terrain.ts aRoadBox). Left: per-stop box length / hatch extent, footpath kerb band, AS 5 shelter on the road, bay stops.
- 2026-12-19: double yellow kerb lines now break at 327 junction mouths (731 breaks on 373 campus ways, enrich_world.py apply_yellow_line_gaps -> roads "yellowGaps", square corners from RMS3's 400 mm kerb offset); osm_roads.json keeps OSM service tags. Left: bus-stop zig-zags, driveway crossings check, un-kerbed lanes.
- 2026-12-19: double yellow kerb lines to LTA SDRE14/8/RMS2 type I + RMS3: two 100 mm lines 150 mm apart, 400 mm off the kerb (centres 0.45 / 0.70 m, were 0.36 / 0.56). Left: lines don't stop at junctions / bus stops (new item).
- 2026-12-18: continuous (LTA type F) centre lines on 12 two-way ways (Kent Ridge Road, South Buona Vista Road, Dover Rise / Dover Close East / Dover Crescent, Nepal Park) from z19 strip scoring + visual checks, via road_overrides.json "centreLine" runs and a per-vertex road attribute; canopy-hidden stretches, F vs H and junction-approach markings left as new items.
- 2026-12-18: road markings from LTA SDRE14/8/RMS1-2: two-way centre line type E (150 mm, 2.75 m / 2.75 m) now distinct from
  lane lines type B (100 mm, 2 m / 4 m) and expressway B1 (100 mm, 2 m / 10 m). Left: continuous / double centre lines, yellow kerb dims.
- 2026-12-18: two-way ways with an uneven lane split (16 campus ways, 3 / 5 lanes) now paint OSM lanes:forward /
  backward (new lanesFwd / lanesBwd in osm_roads.json, world road "lanesLeft"); left: centre-line style, service-kind lanes.
- 2026-12-18: KR MRT (Exit A/NUH) stop checked: no bus bay (OSM n1738410358 untagged, straight kerb on z19), so shelter pads now sit behind the kerb (shelter_kerb_offset, 4 stops); 7 OSM building=roof bus-shelter roofs that rendered as solid blocks over LT 13, AS 5, LT 27, UHC, TCOMS, Opp NUSS, Ventus removed + planting cleared at shelters; large canopies, in-road stops and shelter sizing left as new items.
- 2026-12-18: Science Park Drive w482090269 / w539778153 + Vista Exchange Green w581579794 lanes=1 checked on z19
  imagery: real single lanes, OSM stands (readings recorded in road_overrides.json, world.json unchanged).
- 2026-12-18: Science Park Road (2 ways -> 3 lanes, 10.2 m) and Pasir Panjang Road east of it (2 ways + 4 junction pieces -> 2 lanes, 7.0 m) corrected from OSM lanes=1 via a new road_overrides.json "lanes" key, read off z19 ruler crops; single-lane fallback roads noted blocked (no OSM width tags); Science Park Drive / Vista Exchange Green lanes=1 split out.
- 2026-12-18: single-lane one-way carriageways on Ayer Rajah Cres, College Ave East, College Link, Portsdown Rd, Create Way, Lower Kent Ridge Rd -> 6.1 m from z19 ruler crops (66 ways); Rochester Park / canopy roads / unnamed ways and the doubtful lanes=1 tags on Science Park Rd / Pasir Panjang Rd left as new items.
- 2026-12-18: Kent Ridge Crescent single-lane one-way carriageways 4.5 -> 6.1 m (LTA 1-lane typology, backed by OSM width=6 on 3 KRC ways + z19 Esri imagery spot checks, medium-low confidence; 30 ways incl. the four OSM width=3 ways, now read as lane widths). Tree placement reshuffles with the wider road mask. Other single-lane roads split out (canopy hides them on imagery).
- 2026-12-17: Urban road widths from LTA typologies (circular LTA/DBC/D45.002.001 Annex A + SDRE14/3 KER1-13): 788 laned primary / secondary / campus ways now run kerb to kerb with no guessed edge strips (one-way 2 lanes 7.0 m, 2-lane two-way 7.4 m, 3 / 4 lanes 10.2 / 13.4 m, single-lane two-way / links 6.1 m); road shader splits urban lanes across the full width (edge lanes take the remainder after 3.2 m inner lanes) and insets edge lines past the feathered kerb. Left: single-lane one-way halves (new item), expressway shoulders.
- 2026-12-17: Primary / secondary / campus roads sized from OSM lanes (apply_osm_roads now covers every laned kind: 174 primary, 212 secondary, 554 campus ways; two-way = kerb lane each side) + per-way lane paint for all classes in the road shader (class fraction = lanes, +0.05 two-way / shoulder); dual carriageways now show their medians. Left: guessed edge strips, odd-lane two-way splits, KR MRT stop kerb, median landscaping (new items).
- 2026-12-17: Expressway widths from OSM lanes: scripts/fetch_osm_roads.py + osm_roads.json, apply_osm_roads sizes the 148 motorway / trunk (+ link) ways from lanes (LTA 2018 3.5 / 3.2 m lanes, guessed shoulders, low confidence; AYE 12.4-15.6 m per carriageway, loops 5.5 m) and the road shader paints each carriageway's lanes; other road kinds + sourced shoulder widths split out.
- 2026-12-17: Ramp bridge w22945257: SE-loop grade patch extended over it (9.3 -> 6.3 m, low confidence) + new "deckWays" patch key so a listed vehicle bridge deck follows the shaped ground; deck now descends 14.4 -> 8.6 m off the Clementi Road deck instead of climbing the knoll to 16.3 m. Left: the cut also lowers ground under the parallel Clementi Road bridge w75489392 by up to ~1.7 m (its deck is unchanged, on piers); real levels still unsourced.
- 2026-12-17: AYE / Clementi Road loop-ramp knolls: polyline 'grade' ground patches (enrich "ways" + "fill", terrain.ts path mode) flatten the SE loop w314353946 (crest 18.3 m -> straight 15.9 -> 6.3 m) and NW loop w439740108 + w35536644 (crest 11.6 m -> 6.5 -> 4.8 m); no levels sourced, low confidence. Left: ramp bridge w22945257 still rides the knoll, ramps drawn 20 m wide (new items).
- 2026-12-17: DSM hump scan: scripts/audit_road_humps.py + "_humpAudit" / "_humpReview" in ground_patches.json; no new cutting (only the SBV flyover hump is deck-centred, already cut). SBV shortfalls + AYE cutting profile blocked (no levels found online). New item: interchange loop-ramp knolls.
- 2026-12-17: SBV Road over the AYE: new 'grade' ground-patch mode (straight-grade cutting, coarser 2 m sub-grid) lowers the AYE under the flyover hump the SRTM DTM holds ("aye-sbv-cutting", low confidence); road decks never drop below the unshaped DTM, so the SBV southbound chain + AYE ramp bridge now stand over the AYE (player walks the deck; +43k tris, same draw calls). Northbound / collector-road shortfalls, cutting profile and other DSM humps added as items.
- 2026-12-17: Bridge decks part 2b blocked (no OSM maxheight under any; NUH / SFAH / COM4 bridge ends only carry building-relative level tags, noted in the item; w1150608646 dropped: it spans a layer -1 driveway). Bridge decks part 3: road bridges over public roads lift to 5.4 m (Clementi Road over the AYE + its two footways), College Link w174771671 made a landmark way and its side paths hidden under the utown.ts deck; SBV Road chain too short, left at grade (new item).
- 2026-12-16: Bridge decks part 2: 4 link bridges over Kent Ridge Crescent / Lower Kent Ridge Road lifted to the OSM maxheight signed on the road under them (7.5 / 7 / 4.5 m, road_overrides.json); service-road crossings without a sourced height left at grade (part 2b).
- 2026-12-16: Footbridges over public roads lifted to LTA's 5.4 m headroom (new src/engine/bridges.ts: 12
  level decks on piers, covered roofs ride the deck, 18 steps flights extended up to them; checked headless:
  decks clear Clementi Rd / AYE / NBV Rd / West Coast Hwy, player lands on deck and treads). Campus-road link
  bridges, road-bridge footpaths and stair-tower form split out as new items.
- 2026-12-16: Ground shaping part 3: reviewed the 21 "flat" OSM steps ways from a fresh OSM pull; no rise source
  on any, all left draped; verdicts in ground_patches.json "_flatReview"; 8 bridge-deck flights added to the
  bridge-deck item (road overbridges render flat on the carriageway). World output unchanged.
- 2026-12-16: Covered steps roofs: the 49 outdoor covered=yes OSM steps ways (incl. w1181979592) get the NUS
  linkway roof in level 2.4 m bays that each clear the highest tread by 2.75 m, with paired columns every other
  bay; same instanced meshes (no new draw calls). stairs.ts exports the footprint / mostly-inside test. Roof
  form (stepped vs sloped) is a guess; bridge steps unroofed; new items for both and w1181979592's levels.
- 2026-12-16: Ground shaping part 2b: reviewed the 15 OSM-vs-DTM "opposite" steps ways from a fresh OSM pull;
  patched w1162462973 (7 steps, 1.05 m from step_count, anchor=mid, low confidence: now a 7-tread railed flight
  rising the OSM way); verdicts per way in ground_patches.json "_oppositeReview". Left: bridge-deck heights
  (5 ways) and two building-entrance levels (new items); top tread sits ~0.2 m over the path (patch targets use
  the DTM, ground uses the mesh height).
- 2026-12-16: Ground shaping part 2: patch for steps w1181979592 (Multi-Purpose Fields east edge, 24 steps,
  rise 3.6 m from step_count, anchor=mid, low confidence): now a calibrated 24-tread flight from the low north
  footway up to a raised south end (was a flat ribbon). w1301023319 left (DTM rise plausible, steps + ramp).
  Left: 15 "opposite" incline ways (new item), roofs over covered steps.
- 2026-12-16: KR MRT Exit B: OSM w167631174 (was a 16 m 4-storey generic block) identified as Kent Ridge MRT Exit B
  from OSM (subway_entrance B, escalator top, bus stop 15139) + landtransportguru.net; rebuilt as a single-storey
  escalator enclosure with a "MRT | CC24 | Kent Ridge | B" sign on the face the covered footway reaches; the
  escalator's surface ribbon (road_overrides.json landmark) is gone. Enclosure look is a guess (photo item added).
- 2026-12-16: Ground shaping mechanism: scripts/data/ground_patches.json (enrich_world.py -> world.groundPatches)
  gives a steps flight a rise, an anchor end and plateau / falloff widths; terrain.ts adds the smooth delta to
  every ground lookup (physics, stairs, buildings, NPCs), redraws the covered base-mesh cells as a 1.2 m
  sub-grid that meets the coarse mesh exactly, and refines landuse / roads / paths to 1.2 m there. Trial on
  NUH w438518209: now a calibrated 46-tread flight down a ~6.9 m grassed cutting (was ~4 treads on 0.74 m);
  rise and anchor are low confidence. Left: NUH levels check, road ribbons across patch slopes.
- 2026-12-15: Escalators: fresh OSM pull of all 271 steps ways now also keeps indoor=yes and underground (every
  level < 0 or tunnel=yes; layer < 0 alone is not trusted) in scripts/data/osm_steps.json -> world.json (11 indoor,
  6 underground); such flights are no longer built as treads or drawn as surface ribbons (e.g. the KR MRT station
  escalators w1555149658/60, level -1;-3; NUH escalator w1430409291, indoor=yes, was a ribbon on open ground).
  None of the 10 escalators is outdoors, so the new escalator model (src/engine/stairs.ts planEscalators +
  terrain.ts buildEscalatorMesh: steps with yellow nosings, skirts, glass balustrade, black handrails, newels;
  their steps are ground) builds nothing today (0 draw calls; checked visually by forcing the station units on).
  Ground shaping split into 3 parts (OSM context noted). Left: w167631174 station block form, conveyor motion.
- 2026-12-15: OSM steps vs DTM audit: new scripts/audit_osm_steps.py samples the 96 x 96 DTM at both ends of the
  194 outdoor steps ways (same indoor/bridge/escalator rules as stairs.ts) and records in osm_steps.json "_audit"
  the 15 whose incline runs opposite the DTM, the 21 tagged ways on < 0.3 m DTM rise and the 2 whose step_count
  gives an implausible riser (w1301023319: 22 steps on 6.6 m; w438518209: 46 steps on 0.74 m). Data only, world.json
  unchanged. SRC east-tip stair blocked (no source describes it). Left: ground shaping per flight (new item).
- 2026-12-15: OSM stair calibration: scripts/fetch_osm_steps.py pulls step_count / incline / handrail /
  conveying / covered for all 271 steps ways (fresh OSM API pull) into scripts/data/osm_steps.json, applied by
  enrich_world.py (164 ways tagged). stairs.ts uses step_count as the riser count when it gives a 0.05-0.25 m
  riser on the DTM rise (4 flights, e.g. w995154408 = 93 steps), skips conveying ways (escalators), and adds
  handrails (instanced rails + posts, +2 draw calls) on handrail=yes or untagged flights > 0.5 m proud (51
  flights, 1,832 rail pieces, 1,063 posts; inferred ones low confidence). Left: DTM/incline mismatches,
  escalators, covered-step roofs (new items).
- 2026-12-15: SRC east-tip stair (OSM steps w439272336 + bridge w1317516794, both road_overrides "landmark"):
  'src-east-stair' carve (canteens.ts) opens the SRC plinth at the east tip from the lowest ground to the datum;
  utown.ts builds an 18-riser flight from Town Green (8.6 m) to the tip grade (11.4 m), a landing over the rest of
  the recess, a sheared white parapet (3 colliders) and lining; treads/landing are ground pads (played up/down and
  into the parapet headless). Outdoor reading from the 2014 Commons photo; shape/riser count low confidence.
- 2026-12-15: OSM highway=steps are now real stair flights (src/engine/stairs.ts): 147 outdoor ways with >= 2
  risers of DTM rise -> 2,050 level treads (~0.16 m risers, ceil-quantised so tops never dip under the slope,
  shallow stretches become landings) in one instanced mesh (+1 draw call), honouring terrain cuts; the treads are
  ground in TerrainSystem.getGroundHeight (8 m grid lookup, no colliders), so players/NPCs step up them (played up
  College Link Walkway w228622150 headless). Steps inside building footprints (indoor) and bridges stay as before.
  Flavours east passage blocked (OAM 360 tour has no text). Tread depth is DTM-derived, low confidence.
- 2026-12-15: SRC level-1 west lobby blocked (no source gives the porch-to-lobby route or level; notes in the item).
  Flavours east access ('flavours-east' carve in canteens.ts, utown.ts): fresh OSM API pull: the level-1 bridge from
  the Town Green steps (w1317516794) and the one from Create Tower (w1136122284) both end on the SRC's 12 m east face,
  parallel to the hall's NE end 15.35 m out; built a 4 m passage square to it (lining, 3 light panels, framed open
  front, two 0.2 m risers up to the outside grade), low confidence (no door node). Terrain MAX_CUTS 8 -> 10 (it was
  full). Also fixed canteen glass-wall sills being drawn across the wall instead of along it. +2 draw calls.
  Walk-tested headless: outside -> passage -> hall and back out. Left: confirm the opening, real stair flights.
- 2026-12-15: Flavours main entrance + west door open (canteens.ts 'flavours-lobby' / 'flavours-door-main' /
  'flavours-door-west', utown.ts): fresh OSM API pull of the SRC bbox; no SRC floor plan found (UCI facility /
  auditorium / seminar-room PDFs list rooms only: Auditorium 2 = UT25-01-19 on level 1). Built the smallest space
  that joins OSM's two hall entrances to the notch passage: a 4 m x 67 m lobby band along the hall's inner wall
  (low confidence), plaster lining, lit soffit (also fixes the passage's dark green-looking soffit), 12 light
  panels, one extra terrain cut + ground pad; main entrance a 2.4 m open gap (door=no) between the Korean and
  chicken rice stalls, west door framed (door=yes) on n11260211022. +2 draw calls. Walk-tested headless: notch ->
  passage -> lobby -> main entrance -> hall -> lobby -> west door -> hall -> back out. Left: lobby link to the
  College Ave West drop-off porch (new item).
- 2026-12-15: Flavours @UTown rebuilt where OSM maps it (src/landmarks/canteens.ts 'flavours' + 'flavours-entry',
  utown.ts): fresh OSM API pull of food court w1187504674 (level 1, stalls level:ref 2) in the SRC's central bar
  over the level-0 Town Green shops; the hall is that polygon (3 inner walls as cuts, the SRC's Town Green wall
  glazed), ~2,480 m2 (OSM polygon), floor at the north notch's grade (11.0 m; Town Green 5.5-7.5 m below; one 4.6 m storey,
  low confidence), terrain cut (MAX_CUTS 6 -> 8). Entered from the SRC's open north notch off College Avenue
  West through a 2.3 m passage where OSM corridor w438349837 runs (notch paved, its 26 generic shrubs cleared via
  new road_overrides.json shrubClear), FLAVOURS @ UTOWN sign in the passage mouth. Stalls along the inner wall
  at OSM's stall-node positions with OSM's 7 names (new generic 'Noodles' style), main-entrance slot left free.
  Old SW-lobe hall removed (lobe solid again). Hop marker moved to the notch tip, totem to the notch mouth.
  New canteen options: indoor.noOuterDoors / signAt, row slots. Walk-tested in headless Chrome: notch -> passage
  -> hall floor 11.00 -> back out. Draw calls unchanged. Left: main entrance lobby, east L1 access, island stalls,
  SRC levels (new items).
- 2026-12-14: Canteen Hop markers moved to the hall doors via new scripts/data/canteen_overrides.json
  (applied in enrich_world.py): Fine Food 4.5 m out of its OSM door on the covered Town Plaza (totem beside it,
  against the Create Tower wall), Flavours at its College Ave West door (sign now on that door too); both
  register in a headless Hop run. Found OSM puts Flavours in the SRC's central bar on L2 (new item above).
- 2026-12-14: Fine Food rebuilt where OSM maps it (src/landmarks/utown.ts, canteens.ts): the food court way
  w1166270741 (level 0) lies inside Create Tower, not Town Plaza, so the 'fine-food' carve is now in the
  tower podium on that polygon's three inner walls (609 m², was ~300 in Town Plaza's NW arm), ~4.3 m
  ceiling, one door at OSM entrance n11026965718 facing the plaza (new indoor.doorsAt option forces doors
  at sourced points). Create Tower's outline now follows Town Plaza's notch by the entrance (polyPatch in
  building_overrides.json; the 90 m² overlap is gone; shifts the shrub random stream). Town Plaza
  (OSM building=roof + highway=pedestrian) is an open covered plaza west of x = -284 (carve
  'town-plaza-open', paved, columns 5.4 m so the sloping DTM keeps >= 2.5 m headroom). Walk-tested in
  headless Chrome: plaza -> door -> hall floor 19.56 -> back out. +7 draw calls. Left: lobby door,
  2nd stall row, rest of Town Plaza, linkway under the roof, marker (new items).
- 2026-12-14: Night windows vary per building/floor/hour (src/engine/campus.ts): per-building seed attribute
  (aBldgSeed) replaces the 28 m world-cell hash, per-building occupancy x0.35-1.7, ~22% dark floors /
  ~16% fully lit floors, lit runs of 1-3 bays, and litHourFactor() fades office blocks after 21:00 while
  halls/RCs/UTown stay lit past midnight (heuristic curve, no sourced occupancy data). No new draw calls.
  Landmark glazing still uniform (new item).
- 2026-12-14: CLB L1 "Library Entrance (facing park)" built (src/landmarks/library.ts, NOTCH / PARK_DOOR_UV):
  re-rendered CL map 2024 p.2 shows it (Exit sign) in the east wall of the footprint's notch west of
  Anna's x Union, opening east; the 3 m door now sits on that inset L1 wall (frame u -326.8, v 116-119)
  with a smaller CENTRAL LIBRARY sign, and the notch (u -326.8..-315.8, v 115.9..121.1) joins the cafe's
  sunken court (same terrain cut, now 11 vertices; paved; court walls skip stretches that are the
  building's own L1 wall), so the cafe's notch-side wall is glazed to the floor. Also fixed the court
  stair: the DTM under it carried the player ~4.4 m above the lower treads (pop at the foot); the court
  pad now covers the stair so the treads carry the player (walk-tested up 44.54 -> 50.1 and back down
  smoothly). Walk-tested hall -> door -> notch -> court -> stair; walls either side of the door and the
  cafe glass block. +0 meshes. Notch level low confidence (new items: exit signs, notch level source).
- 2026-12-14: Anna's x Union built at the CLB east tip (src/landmarks/library.ts, CAFE_*): OSM n8415404623
  (amenity=cafe, a/c + outdoor seating; v1 2021 "Maxx Coffee", renamed Dec 2024) sits in the tip, which the
  CL map 2024 L1 page (now rendered) walls off from the library floor on the footprint's notch line (frame
  u -325.2): new partition, tiled floor, back counter (espresso machines, chiller), front counter + pastry
  case, ANNA'S x UNION hanging sign + menu board (UCI hours, halal), 2-seat tables; glazed south shopfront
  with its door at OSM entrance n11145601670 and the fascia over it. Outside, the covered seating strip
  (w1202236356, note "for the cafe") is a sunken court at floor level (terrain cut 5 of 6) with tables under
  a flat canopy, retaining walls + parapets, and steps up north along the east face (footway w1010906807).
  New scripts/data/road_overrides.json ("landmark": true -> no generic linkway/lamps/shrubs along those 2
  ways; enrich_world.py drops 10 shrubs without touching the random stream). Walk-tested in headless
  Chrome: court -> door -> cafe floor 44.54, partition blocks, steps up to grade 50.5. +0 meshes (shared
  batches). Levels/layout/look low confidence (new items).
- 2026-12-14: CLB Level 1 runs on north of the east arm into the Chinese Library block (w140087374), as
  the CL map 2024 L1 page draws it: central.ts merges that block into the CLB main host (shared-edge
  union; both 6 storeys / 24 m in OSM, main block's datum + frame kept), the 'clb-l1' hall now takes in
  v 69-96 of it and new carve 'clb-l1-ne' the rest (floor forced to the L1 level, terrain cut; 4 of 6
  cuts used). library.ts: open floor with columns/panels/study tables, CALR (2 rooms CLB-01-05A/B,
  glazed front, a door each, 10 four-seat tables = 40 seats, 4 wall TVs, hanging sign) in the north-west
  corner beside the RBR lobe, NUS Co-op on the east side (shop wall with a 9 m open entrance, fascia,
  generic gondolas + counter), partition keeping the RBR shelves in the west lobe; Service Desk stays at
  the old east-arm wall line. Walk-tested in headless Chrome (CALR doors pass / front blocks, Co-op
  entrance passes / wall blocks, seam walkable, floor 44.54 throughout). Draw calls unchanged (+1).
  Positions/sizes off the schematic map (low confidence). Left: Co-op look, gating, RBR room (new items).
- 2026-12-14: CL Forum amenities placed at their OSM nodes (fresh API pull, src/landmarks/library.ts): POSB
  ATM n1534859239, drinks/food/books vending n5936531504, covid-19 test kit vending n9326540667 (mapped
  2021, may be gone) and sandwich vending n9326540668 now stand on their own nodes in a line at frame
  v ~141 facing the forum footway (was an invented 4+1 bank by the "Central Forum" node), with a column
  nudge; Photomatico photo booth n3445966846 added inside the L1 glass wall east of the main entrance.
  Looks/facing generic (low confidence). Collider check in headless Chrome: all 4 machines push the
  player out. No benches / notice boards are mapped there. Anna's x Union node found (item updated).
- 2026-12-14: CL Forum south part opened from a fresh OSM API pull of the forum (src/landmarks/library.ts
  buildClbForum, carves 'clb-forum-s' + 'clb-forum-s2' in canteens.ts): 6 seating tiers on the bleachers'
  footprint (w1202236080, leisure=bleachers, indoor) rising south beside the indoor aisle steps
  (w1201226902, incline up southward), a top walkway across their back (w1201226906 / w1285164874), the
  2-lift lobby east of the aisle foot (elevator nodes, level 1;4, "actually 2 lifts"), and the second flight
  (w1201226905) up to a closed glazed door in the south face where footway w1201226901 enters the block
  south. The grandstand way was drawn as a fake 4-storey building inside the CLB: removed via new
  building_overrides.json ids.<id>.remove (enrich_world.py). Walk-tested: deck -> aisle -> walkway (46.10)
  -> flight 2 -> landing (47.30); tiers climbable. Rises low confidence. +~15 draw calls (host pieces).
  Left: west path down to CLB Plaza, levels, fake-building audit, host merge (new items).
- 2026-12-13: CLB L1 RBR shelf colliders merged (src/landmarks/library.ts): units are grouped by range (u)
  and each contiguous run along v gets one rotated box, 79 -> 8 colliders. Checked in headless Chrome:
  same footprint area (47.40 m2), all 1975 samples of the old unit boxes covered, walking into a range
  still stops 0.66 m from its centreline. Left: per-tread step colliders (stairs need them).
- 2026-12-13: CLB L1 Kent Ridge Crescent entrance moved to the corner where OSM (-397, -4) and the CL
  map 2024 (L1: door on the west face at the Forum-wall corner, straight wall north of it; L3 shows the
  corner square) put it: new footprint patch support in enrich_world.py (building_overrides.json
  ids.<id>.polyPatch) squares off OSM's 2 m sliver + 8 x 7 m notch on w54583490 (low confidence), and
  door candidates may now sit 1.9 m from an edge end. Door + ~3 m of steps down to Kent Ridge Crescent's
  side, Book Drop beside it; the old forecourt-face door is gone. Walk-tested steps -> door -> hall.
  The "facing park" entrance stays blocked (no level source, evidence noted on the item); CALR / Co-op
  turn out to be in the Chinese Library block and Anna's x Union outside it (new items).
- 2026-12-13: CL Forum is open (src/landmarks/library.ts buildClbForum, carve 'clb-forum' in canteens.ts,
  central.ts buildClbBlock): the CLB main block south of the Level 1 glass wall (frame v 125-150) is an
  open pilotis ground floor under the L2 slab (5.4 m) with a level paved deck at the L1 floor (44.3 m,
  terrain cut + ground pad), wide steps down the west side to grade (~41.4 m, Kent Ridge Crescent /
  covered walkway side), 9 steps up the east side where OSM footway w611878399 leaves the forum, retaining
  walls / balustrades on the other open edges, white columns on the 7.2 m grid, lit soffit, and a bank of
  4 vending machines + ATM by the "Central Forum" node. The v = 125 partition is now glazed with the
  "Library Main Entrance (facing CL Forum)" door at OSM (-361, 9) (CENTRAL LIBRARY sign over it). The
  invented stepped "CENTRAL FORUM" plaza + canopy at (-332, 26) is removed. extrudeAroundCarve /
  collidersAroundCarve now take several carves. Walk-tested: west steps up, deck, main door into L1,
  east steps out. Levels, columns, vending/ATM placement low confidence. Left: forum south part (OSM
  steps), exact vending/ATM nodes (new items).
- 2026-12-13: CLB Level 1 east arm is walkable: new terrain cuts (TerrainSystem.addTerrainCuts, a
  shader discard of the terrain mesh + draped landuse/paths/roads above a floor inside a polygon; the
  hall also becomes a ground pad) let the 'clb-l1' carve drop its u <= -350 cut, with the floor level
  sampled from the west part only (new floorCuts) so the east arm toward the "facing park" entrance
  is dug 1-5 m into the DTM. Bays below outside grade get solid retaining walls with glass above. Main
  gantry (4 lanes, passage along u) + Service Desk moved to the CL map spot east of Staircase 6 (frame
  u = -345, low confidence); the old v = 99 gantry stays as the RBR-side gantry; the Community Art
  Space now hangs on its own partition. Walk-tested (floor 44.30 m across the arm, gantry lanes pass,
  balustrade blocks). Left: Forum carve + main entrance door, park entrance + CALR (new items).
- 2026-12-13: CLB Level 1 re-cut and laid out from the NUS Libraries "Guide to Central Library" map
  (CLMap_2024.pdf, L1 page) + OSM nodes: hall now ends at the CL Forum glass wall (frame v = 125, the
  line through both OSM L1 entrance nodes; the old hall wrongly took in ~10 m of the open Forum) and
  reaches further north (v >= 69) and east (u <= -350), floor 44.3 m. KRC entrance door + steps on the
  forecourt face with a 24/7 Book Drop beside it; foyer with Lift Lobby at the OSM elevator node,
  Staircase 6 (yellow core), Community Art Space, Piano on the Forum wall; gantry line + Service Desk
  (stand-ins: map puts them ~12 m further east), Restrooms + water dispensers, RBR at the north end.
  New hanging/wall signs in the library atlas. Walk-in tested (steps, door, gantry lanes, rails).
  Left: east part / Forum entrance / CALR (needs terrain cut), KRC door corner (new items).
- 2026-12-13: COM1 Level 1 lobby is enterable (src/landmarks/com1.ts, carve 'com1-l1' in canteens.ts
  CARVE_DEFS, host changes in central.ts): 25 x 15 m hall behind the Computing Drive face, floor
  ~29.4 m, glass front with a 3.2 m main door + steps; the white COMPUTING COM1 portal moved from the
  SE end to this door. Inside: Computing Gallery lobby display with its three sourced sections
  (Innovations through the Ages / Computing Milestones in NUS / Desks of a Computing Student - Then
  and Now: CRT vs laptop desks), gallery banner with hours, two glass cases, 2 lifts + stair to
  Level 2 (sourced) with Seminar Room 1 wayfinding, 2 COMPUTER LAB doors (labs on L1 per SUTD
  guide). Artwork/exhibits generic, layout + floor level low confidence. ~6 draw calls, ~40
  colliders. Left: Level 2, verify lobby position (new items).
- 2026-12-13: Central Library Level 1 is enterable (src/landmarks/library.ts, carve 'clb-l1' in
  canteens.ts CARVE_DEFS, host changes in central.ts buildClbBlock): hall carved behind the
  colonnade of the main block's west half, floor 43.8 m from the DTM, 3 glazed doors with steps on
  the Kent Ridge Crescent side ("Library Entrance (facing Kent Ridge Crescent)", L1 per NUS
  Libraries CL map 2024), CENTRAL LIBRARY sign, entry gantries + Service Desk, RBR shelf ranges
  (green shelving/timber ends), piano, collaborative study tables with blue/maroon tub chairs,
  banded white columns on a 7.2 m grid and long ceiling light panels after references/clb-forum
  ref_02-04. ~11 draw calls. Furniture gets vertex-tinted emissive at night (no real lights).
  Floor plan positions are guesses (low confidence). Left: COM1 lobby, Forum-side entrance, colliders.
- 2026-12-13: Hillside terraces: The Deck (5 bands, cuts on stall-slot boundaries every 4 slots)
  and Techno Edge's open hall (4 bands every 2 slots) are now all level podium decks at the highest
  DTM/terrain-mesh point under each band, joined by stairs, with 0.2 m edge steps down to the slope
  on every open edge up to 2.6 m drop (taller drops stay retaining walls). Decks register as ground
  pads (TerrainSystem.addGroundPads) so stall NPCs, markers and spawns stand on them; new
  getMeshHeight() keeps decks above the rendered terrain. Fixed addSkirt: all canteen skirts, roof
  fascias, retaining walls and the Frontier upper facade were wound inward (invisible from outside).
  Band floor levels follow the 23 m DTM (low confidence). Frontier + plazas left as new items.
- 2026-12-12: Bus stops restyled from Commons photos of AS 5 (2024) and LT 27 (2007), now in
  references/isb-stops: stainless pole with LTA oval bus pictogram (+5-digit LTA code where the stop
  has one, new busStops[].ltaCode), red-orange-banded white flag plate "NUS INTERNAL SHUTTLE BUS" +
  services in one auto-fitted row, grey info panel; flat dark metal canopy with downlights replaces
  the invented curved white roof / blue totem. One design everywhere (low confidence off AS 5).
  Left: shelters clipping buildings, LTA-road stops' public bus plates (new items).
- 2026-12-22: Central Library lowered to its true level. Level 1 and the CL Forum are at 33.8 m (was 39.8 m), level
  with the forecourt and the garden lawn, read against the road from Street View (-448, 6) Jul 2024 and a user
  panorama from the garden (Nov 2012); Level 2 comes out one 4 m storey up, as in the same view. Terrain gets spot
  heights there (SPOTS in scripts/build_dtm.py). Glazed lift tower with ochre sides added on the garden face.
- 2026-12-22: photographed surface grain on ground, roads, paths, walls, roofs, bark and foliage
  (src/engine/surfaceDetail.ts, public/textures/*.webp, ~400 KB). Greyscale detail tiles made from Poly Haven
  scans, CC0: leafy_grass, asphalt_04, white_plaster_rough_01, forest_leaves_03, bark_brown_02. Base colours
  are unchanged. Interiors with their own maps, metal and glass are left alone.
- 2026-12-12: ISB network rebuilt from sources (scripts/data/isb_network.json + apply_isb_network in
  enrich_world.py): 30 stops placed from LTA codes (sgbusdata) / OSM nodes, 6 world routes A1, A2, D1,
  D2, K and R1+R2 (one closed route, bus shows "R", HUD shows R1/R2 per leg) with LTG stop sequences;
  12 buses (was 8 on invented loops). Left: PGP Ter position, D2 post-amendment, oneway, timetable.
- 2026-12-12: Covered linkways restyled from the BIZ1 walkway photo (references/biz-old/ref_03.jpg):
  curved metal sheet roof (0.26 m rise) with dark fascia/gutters both eaves and a cross-beam per
  4.2 m bay on paired round steel columns (was a V-pitched slab on staggered single posts). Still 2
  instanced draw calls. Concrete-style linkways and wall-side column clipping split out.
- 2026-12-12: Hall zone labels now computed from OSM hall footprints (scripts/data/area_overrides.json
  + apply_area_overrides in enrich_world.py): "Raffles, Eusoff & Temasek" (was ~700 m off, in the
  Engineering valley) split into "Eusoff & Temasek Halls" (Kent Ridge Drive) and "Raffles Hall" (Kent
  Ridge Crescent); Sheares/KRH recentred, unsourced subtitle dropped; new KE7 zone. Area teleports
  now land on the nearest footpath (debug teleport uses area.teleport too).
- 2026-12-12: MD6 -> 15 storeys (59.7 m, was 14 from memory) from NUS News 4 Jul 2012 "15-storey
  building", confidence high. BIZ2 = OSM w54619697 confirmed (abuts COM3 per BBA walking tour 2025,
  next to BIZ 2 ISB stop), confidence medium; its storeys still unverified (new item).
- 2026-12-12: Kent Ridge Hall photo (KR-A + ochre entrance block) -> cream/ochre flat-roof palette for
  Blk A-E (A medium, B-E low); ERC 2026 photo added; manifest now records licence/author. Others
  have no Commons photos -> split into a text-source facade item.
- 2026-12-12: canteens round 3 — Fine Food, Flavours @ UTown, The Terrace indoor halls
  (carved into Town Plaza/SRC/COM3), 3-level The Deck with stairs, Techno Edge air-con hall.
- 2026-12-09/10: canopy + tree LOD, shrubs, per-building facades, signage, drains,
  night light pools, rooftop plant, 130 researched buildings + 47 photos, landmark
  photo-match pass, ERC/Ventus/LT27, canteens (Techno Edge/Deck/Frontier), 15 NPCs +
  9 quests (all QA'd), camera/bus clipping fixes, fresh OSM pull.
- 2026-12-23: covered linkway T / L joins between OSM ways: ways split at T nodes, through pair mitred, branches trimmed to the other roof's eave, end-to-end ways mitred, doubled branch columns dropped (campus.ts planCoveredJoins); level-mismatched / near-parallel / crossing joins left, see backlog.
- 2026-12-23: covered linkway X crossings (3, shared OSM nodes) split so one way's halves trim to the other roof's eave; other roofs' columns in branch openings dropped (22); level / near-parallel / past-end joins and the (-339, 825) hairpin left, see backlog.
- 2026-12-23: covered linkway roofs wholly under another same-level roof dropped (3: OSM duplicate w1089532206 / w1198036794, reversed copy at UTown (884, 133), w628773208's tail); near-parallel partial overlaps, level-mismatched ends, past-end branches and hairpins split into new backlog items.
- 2026-12-24: near-parallel covered linkway pairs: (716, 391) split junction merged into one node (2 duplicate edges dropped, 1 tail cut) via new road_overrides.json nodeMerges / drop / endAt (enrich_world.py apply_road_merges); w874067398 under the Science Drive 2 canopy re-classed an open footway (low confidence); looped covered steps there and the solid building=roof w874067395 over Science Drive 2 split out.
- 2026-12-24: looped covered steps w1561302418 (OSM dogleg stair drawn as a U, NE corner lost to the 1.5 m simplifier) redrawn as one 2.8 m covered flight on its centreline via new road_overrides.json ids.<way>.centre; bridge landing level and the road-node simplifier split out.
- 2026-12-24: road simplifier audit: 36 OSM corner nodes the 1.5 m spacing test dropped (> 0.5 m off the line, 32 ways) restored via new scripts/fetch_osm_road_nodes.py + road_nodes.json + enrich_world.py apply_road_nodes; planting unchanged. Bridge w883108098 landing height noted blocked (no source); switchback ways now showing overlapping legs split out.
- 2026-12-24: switchback / dogleg ways with overlapping legs (w1308256617, w1315971816, w1203478924, w439015411) narrowed to their OSM leg spacing via new road_overrides.json switchback {legWidth, roof}; switchback stairs climb by arc length, the covered hairpin ramp gets one roof; switchback rise / ramp fall / wider audit left as new items.
- 2026-12-24: PGP switchback rise blocked (no level source; the parallel 47-step flight w1310581360 suggests ~7 m but the OSM lines don't fit one ground; findings in the item). Hairpin ramp w1203478924 spike fixed: path ribbons no longer drape onto stair treads (54 ways, up to 8 m sheets beside deck-lifted footbridge stairs); ramp fall, switchback ribbon width and a stale steps audit added as items.
- 2026-12-24: switchback audit: new scripts/audit_switchbacks.py; 7 more folded ways narrowed to their OSM leg spacing (road_overrides.json switchback: w1135080139, w174886393, w459364016, w1186360525, w1315971819, w1315975137, w1203478923 + hairpin roof); switchback footpath ribbons drop the 2.2 m floor; stair handrails follow bends and trim inner rails at sharp turns (no diagonals across switchback landings). Left: bridge hairpin w1214527783, stair loops w1561302427/429, L-flight inner rail check.
- 2026-12-25: TLL hairpin bridge w1214527783 (3 OSM legs within 0.8 m by the Greenhouse) redrawn as two 1.6 m legs beside the footway (road_overrides.json pts + switchback, low confidence, from Esri z19); bridge decks keep switchback widths. WCH footbridge w157966993 ramp blocked (it crosses West Coast Highway, not the AYE; OSM maxheight=4.5 there is the generic SG sign, kept 5.4 m). Levels + campus 4.5 m overrides added as items.
- 2026-12-25: NUH footbridge stair core (looped steps w1561302427 / w1561302429 by bus stop 18071) redrawn as one covered dogleg from the footway to the w1208965354 deck (was roof bays with no treads; the deck had no way up), low confidence on size; played up to the deck in headless Chromium. TLL ramp levels and the Lower Kent Ridge Road maxheight item noted blocked (no photo). Left: flat landing / core walls, elevator link roof.
- 2026-12-25: switchback stairs get flat turn landings (stairs.ts turnLandings: ±half leg width at sharp turns + a dogleg's cross piece; climb spread over the legs) and parapet colliders under their handrails; NUH core walked headless (walls hold at the landing, reaches the deck). Left: untreaded outer corner squares at turns, solid core walls (unsourced), elevator link roof.
