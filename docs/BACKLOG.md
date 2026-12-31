# Backlog

Open work on the campus model. Finished items and the log from the previous client are in `docs/sources/findings.md`.

Each run takes the first unchecked item that is not marked `(in progress ...)`, marks it with the date, does it, verifies it, ticks it with a one-line result and pushes to `main`. New items go at the end. An item should fit in about two hours.

## Rules

- Only model what a source backs: `references/`, `docs/sources/`, OSM, NUS pages, openly licensed photos. Record the source next to the shape. Mark guesses as guesses. Never invent a shop name or a sign.
- No people, vehicles, games, weather, accounts or multiplayer. `PRODUCT.md` has the scope.
- Survey data changes go through `scripts/data/*.json` and `npm run data`. Do not edit `data/world.json` by hand.
- Buildings live in `campus/<area>/`. `docs/BUILDING.md` is the contract for writing one.
- A normal view stays under 300 draw calls.
- Follow `DESIGN.md` for anything on screen.

## Checking a change

1. `npm run build` typechecks, bakes the campus and builds the site. `node bake/main.ts --around x,z,radius` bakes one spot while working.
2. `tools/shoot.sh x,z,radius spots.json outdir` photographs fixed cameras. Compare the pictures with the reference photo and look at them yourself.
3. `node tools/check-walk.ts` tests walking, stairs and floors. `node tools/check-paths.ts` walks every mapped footpath on the baked campus. `node tools/audit-verge.ts` checks no raised verge lies on asphalt. `tools/tour.py` walks and flies through every area in a browser.
   `node tools/check-falls.ts` lists places where a walker drops through a drawn floor, `--edges` lists raised floors with an
   open edge, and `--write` adds railings for those to `data/guards.json`; bake again after it.
   `node tools/audit-roads.ts [x,z,radius] [-v]` lists roads that are not built, run into walls or are too steep.
4. `node tools/guesses.ts` rewrites `docs/GUESSES.md` after a module's `guesses` change.
5. World coordinates are metres, x east and z south.
6. Street-level photos: `python3 scripts/kartaview.py near x z [r]` lists KartaView photos (CC BY-SA, mostly 2022-23
   360-degree panoramas of every campus road) and `band <id> out.jpg` saves a panorama's road band. It reaches the
   photos that Commons (429) and Mapillary (token) don't, so many "needs a photo" items below can be retried with it.

## Open items

Items written before the rebuild name files under `src/`. Those files are gone. The facts and coordinates still hold, and the matching code is in `campus/` or `bake/`.

- [x] Medical Drive footbridge w1561302420: since its deck was lifted (d52ca9b) `tools/check-streets.ts` finds the walk
  blocked by the bridge itself at (712.9, 391.0), y 34.1.
  Done 2026-12-30: not a geometry fault. The walker crossed the whole level-1 arm and stopped at the closed lift doors
  that bridges.ts puts across a liftEnd deck (w1148565259 failed the same way). check-streets now walks liftEnd decks up
  to the doors and no longer lists their lift ends as open ends: foot bridge failures 2 -> 0.
- [x] Stairs w459364016 (near (83.9, -54.4)): `tools/check-streets.ts` walking forwards ends at y 20.81 where the tread
  expects 19.80 (seen 2026-12-30). Find which floor the walker stands on and why it is 1 m above the flight.
  Done 2026-12-30: the walker stood on grass. A switchback levels its treads from its two end heights only, and its
  first leg runs along the bank that University Hall's TCT apron grade (falloff 7 m) leaves, so the ground stood up to
  0.97 m over the treads (w1308256617 at PGPR likewise, 0.96 m). bake/streets/stairs.ts `seatSwitchbacks` now cuts
  the ground back to the treads under any buried switchback and up the bank at 1:1 (a guess; the bake prints which).
  Stairs failures 1 -> 0.
- [x] (needs a photo, e.g. `scripts/kartaview.py near 84 -55`) Real rise of the U stair w459364016 below University
  Hall's TCT Wing: it now draws as six 0.15 m treads (20.26 -> 19.49) because the DTM ends sit 2.4 m apart, yet its top
  joins covered steps w546382550 climbing to 26 m and a steep bank stands behind it, so it likely climbs that bank.
  w546382550 itself draws no flight (check why: it may be dropped as inside the uhall footprint).
  Done 2026-12-30 (KartaView 1872648777 and 1872648825, 2023-03-09): w546382550 is an open-air flight with steel
  rails both sides from a road-level landing (~26.1 m) at the TCT Wing's west corner down its SSW wall to the U, and
  the U ends by the service drive that runs under the wing (w526617890), ~20 m. It was dropped because OSM puts it
  ~3.3 m inside footprint w140087584. Now drawn (road_overrides outdoor, covered false since no roof shows, 2.0 m
  wide, climbs by arc length with a landing at its turn); uhall.ts notches the corner 13.5 x 4.4 m so the wall stands
  behind it and ends the WNW pier row clear of it; carve.ts no longer carries a passage drive 8 m on past a junction
  with another passage (w526617893 drew a stub wall across the stair; no other check result changed). check-streets
  stairs failures 0, check-walk ok, check-paths unchanged (16 blocked in the open). Spots halls-east-uhall-tct-stair,
  -stair-side. Sizes are from one panorama (low confidence); the U's own rise is split off below.
- [x] Covered way w1167289508 at (525.7, -534.7): `tools/check-streets.ts` is blocked by a linkway post together with a
  generic building (seen 2026-12-30). Check whether the post stands inside the walking line and move it if so.
  Done 2026-12-30: it did. The 3.3 m bay before the corner is mostly over service road w541921346, so its north post
  went to the bay's far end (f 0.95), which put it 0.2 m off the walking line of the next bay round the corner and
  0.4 m from the wall of w172495544. bake/streets/linkways.ts now keeps a post 0.6 m clear of the line of any other
  bay of the same cover and tries 0.85 / 0.15 before giving up (one post campus-wide moved). check-streets covered
  way failures 1 -> 0 (the way now walks on to the Recreation Centre canopy, counted as into a building); check-walk
  ok. Spots kr-src-covered-corner, -in. The way runs 0.1-0.25 m off the OSM wall line, so the walk along it is narrow.
- Railings in `data/guards.json` are a guess: they stand wherever a raised floor had an open edge, in plain steel, and
  photos decide the real ones. `tools/check-falls.ts` still lists about 100 short open edges, for example the
  steps near (-440, -965), Yusof Ishak House near (-167, -230) and the lane near (-350, -850).
- [x] SRC level-1 west lobby: OSM puts a covered drop-off on the SRC's College Avenue West face (roof w1136122283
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
      (2026-12-28: KartaView 1872629177 (2023-03-09, 360 panorama from (-443.4, -837.3) on College Avenue West)
      shows the drop-off: a road-level drive-in bay under a deep canopy with a brown metal soffit, open on the road
      side; behind it a curved ~1.2-1.5 m tan tiled wall with round white columns above it (a raised terrace?) and a
      dark double door at drive level, no steps visible; a white blade wall and a straight stair climbing the
      north-east wall further east. Porch now has a brown soffit, no road-side posts and a blue map board. Still
      unknown: what lies behind the tan wall and how the doors reach the Flavours L1 floor.)
  Done 2026-12-29 (KartaView 1872629177 rear view, 1872629113): the tan wall is the edge of the SRC level-1 terrace
  (L1 9.15 m vs bay ground ~6.4-7.0 m, so ~2.3 m), with a tiled upstand and three round white columns on the terrace
  behind it up to the soffit; the east end of the bay is a white wall with a dark double door at drive level (likely
  the lift/stair core; no steps or ramp seen from the road). Modelled in src.ts; soffit raised to L1 + 3.3 m (was
  ~3.15 m over the plinth), the two guessed wall-side posts dropped. Lengths, spacing and soffit height are read off one
  panorama (low confidence). The route from the door to the Flavours lobby is split off below; the 2019 flat photo
  394169822 at the porch (-442.8, -846.0) answers HTTP 500 from the CDN, retry it.
- [x] Flavours east passage: confirm or move it. No OSM entrance node / photo backs the opening (only bridges
      w1317516794 + w1136122284 ending at both corners of the SRC east face, n4369032386 / n10591242272); check
      the OAM UTown virtual tour (nus.edu.sg/oam/virtual-tour/utown) or Mapillary for the real doors and width.
      (2026-12-15, blocked: the OAM tour page is a 360 viewer with a hotspot menu only ("2. Stephen Riady
      Centre", "13. Food Court", "19. Pickup Point at Level 1", "Walkway at Level 2"); no text, scene data
      not exposed to a fetch. Mapillary needs an API token. Needs someone to view the panoramas.)
  Done 2026-12-29: confirmed, not moved. The architect L2 plan fitted to w125774787 (docs/sources/utown-core.md, about
  5 m) shows an opening at the east tip beside the stair and lift straight into the open-air court, and its footbridge
  (-350,-854) -> (-337,-846) matches the modelled one (-346.6,-853.4) -> (-327.4,-846.4) within that fit. The plan is
  now a source of utown-flavours; the 4 m width and exact line stay guesses. New spots utown-flavours-east and
  utown-src-east-tip (vs references/utown-create-plaza/ref_04.jpg). KartaView has nothing within 80 m of the tip.
- [x] SRC east-tip stair: check against a closer photo / the OAM UTown tour: the real flight likely curves with the
      white wall (built straight along the OSM way), may have an intermediate landing, and may be open to the sky
      (built under the overhanging storeys, 3.2 m clear at the top). Riser count is from the DTM end grades
      (8.6 -> 11.4 m, 18 risers, 0.71 m treads): Town Green there is probably lower (the level-0 shops sit at
      DTM 5.5-7.5), so the real flight is likely taller with normal ~0.3 m treads.
      (2026-12-29: docs/sources/utown-core.md already reads the architect plans: open to the sky, curved, black
      treads inside a white curved parapet, running L1 to L2 to the L3 roof garden (L1 to L3 plans, create-02);
      ref_04.jpg shows the curved white wall wrapping the tip. Rebuild from that; spot utown-src-east-tip.)
      (2026-12-15, blocked: Archello (DP Architects text: "dual system of stacked pedestrian walkways" for the
      slope up from the low south side) and The Ridge 2013 ("Level 1: Restaurants, Convenience Stores ...;
      Level 2: Food court and Gymnasium; Level 3: Swimming Pool") say nothing of the east-tip stair; Architizer
      refuses fetches; the OAM tour has no text. Needs someone to view the 360 tour / a closer photo.)
  Done 2026-12-29: already rebuilt in campus/utown/src.ts (windingStair round DRUM, src-frame.ts): curved, open to the
  sky, dark treads inside white curved parapets, level 1 (9.15 m, flush with the Town Green terrace at ~9.1 m) to the
  Flavours court (14.4 m) to the roof garden (22.7 m), as the architect plans and create-02 show; the straight
  18-riser flight and the 8.6 m foot above are from the pre-rebuild client. Plans now cited in utown-src's sources,
  geometry and step count listed as guesses; tools/check-walk.ts walks both flights; new spot utown-src-east-stair.
- [x] Bridge decks part 2b: link bridges over service roads with no OSM maxheight are still at grade + 0.35 m:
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
  Done 2026-12-29: the list was stale. Since the rebuild bake/streets/decks.ts lifts every one of them over its service
  road at its 4.5 m campus-clearance guess (w109013194, w109013195, w1561302413, w1561302422, w159814824/5, w142221859);
  w1561302424, w142086194 and w1167145239 are drawn by campus/medicine/nuh-link.ts, central/sfah.ts, soc-biz/com3.ts.
  Only w883108098 (Medical Drive) still lay at grade: its north end now joins its OSM level-1 arm w1561302420 to
  elevator n14206033731 (road_overrides.json bridge + liftEnd), so the deck stands level at 34.1 m, 4.5 m over the road;
  KartaView 393704498 / 393704526 (2019) show it well above Medical Drive. KartaView 1854130073 (2022) shows a 4.5 m
  height-limit sign on w159814824's fascia, now a sourced maxheight on aisle w464985763 (no move). The other clearances
  stay the 4.5 m guess. New spots nuh-medical-drive-bridge(-aerial); audit-roads clean there.
- [x] SBV flyover shortfalls (bridges.ts keeps the deck at the DTM / 1:12 cap, less than LTA 5.4 m): the
      northbound carriageway w121762747 / w633827050 clears the AYE by ~4 m (the DTM has no hump on its side),
      and the southbound deck's south abutment (w22278342 end (1040, 279)) is ~10 m from collector road
      w479305360, which passes under it with ~1-3 m. Needs the real profile: approach embankments on
      w573701671 / w75044395 / w22278541 (ground patches along the approach roads) or a deeper cutting for
      the collector road, once a level source exists (LTA / SLA spot heights, photos).
      (2026-12-17, blocked: web search for AYE / SBV flyover levels, clearance or spot heights turns up only
      OneMotoring road-closure plans and news of a 4.5 m height-limit strike on an AYE flyover; no levels.
      Needs SLA / OneMap 3D spot heights or photos of the abutments.)
  Done 2026-12-29: stale, no change needed. Since the AYE cutting and the LTA grade tries (decks.ts) the decks clear
  everything under them: deck-minus-ground along w22278342 is 5.5-6.4 m over the AYE and 6.0 m where collector
  w479305360 passes under it (~(1043, 266)); w121762747 is 5.3-5.9 m over the AYE and collector (only its free ends at
  (1089, 208) and (1061, 301) fall below 5.4 m, past the carriageways). KartaView 1872762233 / 1875485929 (2023, on the
  collector under both decks) show the same: ~6 m to the soffit, read against a van (low confidence). New spots
  sbv-collector-under(-se). The look of the decks and the bank beside the collector are new items at the end.
- [x] AYE cutting profile under the SBV flyover ("aye-sbv-cutting", ground_patches.json) is a guessed straight
      6.6% grade between the DTM heights at (969, 146) and (1093, 291); expressways are usually far flatter.
      Find the real AYE levels (LTA / SLA spot heights, OneMap 3D, photos) and the real cutting width.
      (2026-12-17, blocked: same search as the item above, no AYE levels found.)
  Done 2026-12-29: stale. The 6.6% grade came from the old SRTM surface model; since scripts/build_dtm.py (GEDTM30 bare
  earth on SLA contours) the patch's ends read a = 18.3 m and b = 21.6 m, a 1.7% grade over 191 m, and the AYE profile
  from (607, -183) to (1342, 487) stays within 13-24 m. KartaView 2022-08-15 eastbound panoramas (1856981353 ...
  1856981945) and 1856588601 agree: road ahead and behind vanish 0-3 deg above the horizon (a gentle sag), side
  verticals upright. Source note in ground_patches.json rewritten, no geometry change; cutting width and exact levels
  stay unsourced. New spot aye-sbv-eastbound (vs 1856588601). Bank / abutment look is a new item at the end.
- [x] Single-lane one-way widths still at the 4.5 m fallback: Rochester Park (20 ways), Dover Close East, Sandwich
      Road, Ghim Moh Link, Heng Mui Keng Terrace, Kent Ridge Drive, Folkestone Road, Vista Exchange Green (canopy /
      unreadable on z19; the Rochester Park imagery also sits ~3-5 m off OSM), and 343 unnamed lanes=1 one-way
      residential / service ways. Needs clearer imagery, OSM width tags or photos per road.
      (2026-12-18, blocked: osm_roads.json (fresh API pull 2026-12-17) has no width tag on any of these named
      ways; Overpass refuses the sandbox. Needs clearer imagery or photos per road.)
  Done 2026-12-30 (2023-03-09 drive only): only 43 ways still sit at 4.5 m. New `scripts/kartaview.py ruler` draws
  ground lines at 1-5 m lateral offsets on a panorama; the camera height for that drive (sequence 8326889) is ~2.2 m
  +- 0.2 (lamp-post triangulation 2.45 m, sign post 1.8 m, Clementi Road kerb lane 2.1-2.2 m), so readings are +-10%.
  Sandwich Road w241588661 (332 m) reads 4.4-4.7 m kerb to kerb (1872615241 / 1872615529 / 1872615657 / 1872616281):
  4.5 m kept as a reading (comment in enrich_world.py), spot sandwich-road. Folkestone w241588946, Kent Ridge Drive
  w142084664 / w635371845 and Heng Mui Keng Terrace w540527321-4 are junction / drop-off arms inside wider paving
  (no single width; kept). The rest (Rochester Park, Dover Close East, Ghim Moh Link, Vista Exchange Green, Science
  Park) were driven on other days with other cameras: split off below.
- [x] Bus-stop box details still guessed: every stop gets a single-bus box (L = 18 m; LTA BUS1 also has 32 / 46 m for
      double / triple), the hatching (200 mm stripes, 1.0 m pitch, 45 deg) is read off one dusk photo, and that photo
      (AS 5, 2024) shows the hatching running past the 3 m box across the carriageway with stripes meeting in a chevron.
      Check photos of other ISB stops (Mapillary, NUS pages, Commons) for box length / hatch extent and set per stop in
      isb_network.json. No "BUS STOP" road legend appears in BUS1 or RMS1-14, so none is painted.
      (2026-12-19, blocked: the Commons API answers 429 (rate limit on the sandbox's shared egress) and the web
      fetch of Commons search pages needs a permission no one was there to grant; Mapillary needs a token. Needs
      a run with Commons access or someone to look at stop photos.)
  Done 2026-12-30 (KartaView instead of Commons): stops[].busBox in isb_network.json now sets each surveyed stop's
  marking. Plain BUS1 box (outer line + end bars, no hatching) at Opp TCOMS, Information Technology, Ventus and Raffles
  Hall; AS 5 hatches only the downstream ~7 m (inner bar, stripes in the kerb lane only, no outer line), the box is
  ~19 m (single 18 m bay + bars) and starts ~9 m before the shelter centre (low confidence); LT 13, BIZ 2, TCOMS, Opp
  HSSML, S12, Kent Ridge MRT, Opp Kent Ridge MRT and the Mosque stop are concrete lay-bys with a dashed white edge and
  get no box. Unsurveyed stops now default to the plain BUS1 box (the drawing has no hatching). New
  `scripts/kartaview.py plan` draws a top-down ground view with a 1 m grid. Spots isb-as5-box, isb-raffles-box. Bays,
  the rest of the stops and the AS 5 shelter position are split off at the end.
- [x] AS 5 U-drain run beyond the photo: it is drawn only from the pad's east corner to the frame edge (~5.5 m); the
      photo shows it running on east toward Computing Drive and Esri z19 imagery is canopy-covered there. Extend it
      (and check whether it also runs west of the pad, behind the planter) once a street-level photo shows its run.
      (blocked: needs a street-level photo)
  Done 2026-12-31 (KartaView 1875587017 / -065 / -145 / -161 / -225, 2023-03-22, and 1872831129): the drain runs
  unbroken behind the whole brick strip, from the Computing Drive kerb return past both ends of the shelter pad and
  west round the bend toward LT 13; the brick bridges it at the foot of steps w849670879. isb_network.json uDrain
  `extent: "footpath"` now draws it along the strip in runs broken by the pad and a 3.5 m skip at the steps
  (enrich_world.py; world busStops uDrain is now `runs`); 23.5 + 53 + 103 m. Spots isb-as5-drain-steps, -east.
  The skip width and the strip's far west ~10 m are guesses (low confidence).
- [x] North Buona Vista Road slip w168241645 still has a ~R 9 m fillet at its 2.6 m OSM segment ((997.05, -351.56) ->
      (999.58, -352.19)). (2026-12-23, blocked: tree canopy covers the whole slip on current Esri z19 and on Wayback
      2015-08 / 2016-11 / 2018-01 / 2019-06 / 2020-12 / 2022-06 / 2024-03; needs a street-level photo or clearer
      imagery before moving / dropping the node via road_overrides.json pts.)
  Done 2026-12-31 (KartaView seq 8315273, 2022-07-01: 1856641369 / -273 / -321 / -449): GPS headings 116 / 99 / 79 /
  63 deg along the slip and the ground plans show one steady left curve, straight kerbs through the zebra at the
  footway crossing (999.58, -352.19), no kink. The OSM nodes from 990.19 to 1013.52 lie within 0.33 m of one R 36.5 m
  circle through 990.19, the crossing node and 1013.52, so road_overrides.json pts redraws that stretch on it (ends,
  crossing node unchanged); the slip's tightest fillet is now ~R 39 m outer edge (was ~R 9 m). apply_link_fillets
  no longer emits a second point 0.01 m from the previous arc's end (38 near-duplicate vertices on 23 ways -> 0).
  Spots nbv-slip-curve-top, -drive. The curve comes from OSM + headings, not a kerb survey (medium-low confidence).
- [x] Bridge w883108098 (covered footbridge over Medical Drive, level 1) lands at its north end (716.4, 391.7) at
      grade (DTM ~27.4 m), but OSM puts that landing on level 1 with the dogleg stair w1561302418 down to the
      level-0 linkways (and level-1 arm w1561302420 west). Find the deck height there (photo / Street View of the
      Medical Drive footbridge, NUH side) and lift the deck end + give the dogleg real treads if it is elevated.
      (2026-12-24, blocked: fresh OSM API pull: no step_count on w1561302418, no maxheight / ele anywhere in the
      bbox; an elevator n14206033731 (level 0;1) at the landing confirms an elevated level 1, and the south end
      n4941538233 lies on building:part w1560211595 (3 levels), so both ends are building-relative. NUH and NCIS
      directions pages (2026) mention only the Level 8 Kent Ridge Wing -> Tower Block bridge and MRT Exit C.
      Needs a photo of the bridge / stair to read the rise.)
      (2026-12-29: the deck is now lifted (4.5 m campus guess over Medical Drive, level to the lift arm w1561302420,
      ~6.9 m over the level-0 linkway at the landing), so the open part is the dogleg w1561302418: its top no longer
      touches the deck (connector w1561302419 dropped) and it stays at grade; KartaView 393704498 shows the span but
      not the north landing. A ~6.9 m rise is more than two 4.96 m flights fit, so the deck may sit lower over a road
      that dips more than the DTM shows (the photos show a steep fall toward the bridge).)
  Done 2026-12-31: the dogleg now climbs to the deck. OSM (API pull 2026-12-31) puts w1561302418 (level 0;1) between
  level-1 link w1561302419 and the level-0 linkway, with lift n14206033731 (level 0;1) beside it, so it is elevated:
  w1561302419 is restored as a 2.1 m deck (bridge, no roof of its own; it had been dropped as a duplicate of a tail
  that endAt now cuts) and the stair is redrawn from its OSM U as a switchback (1.35 m legs, one roof). It rises
  ~6.8 m in two 4.96 m flights (~0.17 m risers), because the deck keeps the 4.5 m campus guess; two short guessed
  railings close the link deck edges (check-falls). check-streets stairs / foot bridge failures unchanged (0 / 0),
  spots medicine-medical-drive-bridge-north, -stair. Re-reading KartaView sequence 1384590, the "steep fall" photos
  (393704498-550) most likely look down service road w728069003 past Kent Ridge Wing, not Medical Drive, and the
  barrel-vault bridge in them is probably w1561302422; road_overrides w1561302420 now says so. Split off below: a
  photo of the north landing (deck height) and the w1561302422 drop.
- [ ] (blocked: photo or survey level of the terrace above the PGP courts) Switchback rise: w1308256617 (3-leg PGPR switchback, ~46 m of flights) rises only 0.6 m on the DTM end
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
      (2026-12-25: the 11-step flight w1315971827 from the PGP side down to that terrace's footway w1315971826 now has
      a 1.65 m ground patch (step_count x 0.15 m, anchor mid, low confidence); revisit it with the terrace level.)
- [ ] (blocked: photo or LTA drawing of the footbridge's north landing) Hairpin ramp w1203478924's real fall and the AYE footbridge w157966993 landing: the ramp (wheelchair=yes,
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
- [ ] (blocked: photo of the ramp on the greenhouse side) TLL ramp w1214527783 levels: its two legs (bridge=yes, incline=up) and the footway below stay at grade; the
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
- [ ] (blocked: photo of the stair by NUH stop 18071) Stair-core enclosure: the NUH dogleg (w1561302429) is now rail-guarded with invisible parapet colliders under
      the rails, but a real core is likely walled / balustraded solid. Find a photo of the stair by NUH bus stop 18071
      (Lower Kent Ridge Road footbridge w1208965354) and, if walled, draw solid parapet panels under the rails.
      (2026-12-25, blocked: web search for the Lower Kent Ridge Road / NUH bus stop 18071 footbridge stair finds
      only OSM node pages, NUS campus maps and NUH / NCIS directions pages; no photo of the stair. Needs a photo.)
- [ ] (blocked: photo of one of these joints) Covered linkway ends at different levels (> 0.8 m, e.g. footbridge decks meeting grade linkways:
      w146928003 deck end on w876477001 at (-400.5, -123.2), w991613505 deck -> w991613506 at (-788.2, -914.9),
      w142076344 -> w546382547 at (-138.5, -240.5)): roofs overlap / stack with square ends. Probably right
      (a ramp or stair landing under a step in the roof) but check a photo of one before changing.
      (2026-12-26, blocked: web search for NUS footbridge / linkway landing photos finds only campus maps and LTA
      standards; no photo of these joints. Needs a photo.)
- [ ] (blocked: photo of a campus T joint; posts now stand either side of the opening, at a guessed spacing) Linkway columns at branch openings: the dropped in-opening columns leave the through roof's bay on one
      column at that eave; real T joints likely have corner columns either side of the opening (spacing not
      sourced, needs a photo of a campus T joint, e.g. UTown (757, 155) or Town Plaza (-254.7, -785.2)).
      (2026-12-26, blocked: web search for NUS / UTown covered linkway T-junction photos finds only campus map PDFs,
      the OAM 360 tour and architecture write-ups; no photo of a joint's columns. Needs a photo.)
- [ ] Kerbside footpaths at other ISB stops: only AS 5 has one (one photo). Check photos of other kerbside stops
      (e.g. BIZ 2, LT 27, Opp UHC, Ventus) for brick / concrete paving at the kerb and add
      isb_network.json kerbside.footpath entries where a photo shows one.
      (2026-12-27, blocked: the Commons API and Special:FilePath answer 429 from the sandbox again; the web
      fetcher could not open the one stop photo a search found ("NUS Shuttle Bus PD564D at COM 2", en.wikipedia
      File page) and wikiwand's ISB article has no stop photo; references/isb-stops/ref_02.jpg (LT 27, 2007) shows
      only the pole plates, no paving. Needs a run with Commons access or someone to look at stop photos.)
- [ ] Double yellow lines at driveway / car-park entrances (OSM service=driveway 720 ways, parking_aisle 481; now in
      osm_roads.json): apply_yellow_line_gaps breaks them there like a road junction (low confidence). Check photos /
      Mapillary of a few NUS entrances (e.g. Dover Rise at (850, -689), Lower Kent Ridge Road at (682, -36)) for
      whether the lines turn in or run across the dropped kerb, and exempt driveways if they run across.
      (2026-12-27, blocked: LTA SDRE14/8 RMS1-14 (May 2019) drawings and notes say nothing about yellow lines at
      accesses (RMS1 note 1 exempts only slip roads, island edges, flyovers / underpasses and their ramps); Esri z19
      at both named entrances does not resolve the 100 mm lines; Commons still answers 429. Needs a street photo.)
- [x] Road bridge decks (Clementi Road over the AYE) draw as the plain grey footbridge deck with railings and
      0.8 m piers every 14 m at the centreline: give road bridges lane markings / kerbs and wider pier pairs or
      a box girder, and check the real approach gradient (1:12 is the footbridge ramp limit, low confidence).
  Done 2026-12-28: lane lines, box girder, twin piers + crosshead and the stepped parapet were already in (2026-12-27);
  LTA roads now get the 1.5 m P1 parapet (2-rail railing, CDC cl. 9.9.1, KartaView 1872335625) and decks try the
  LTA table 10.8 / 10.9 grades first. No mapped chain fits them (new item below), so profiles are unchanged.
- [ ] (blocked: photos per bridge for switchbacks, soffits and lifts, and the level of deck w174886381) Footbridge stairs: the flights up to lifted decks are straight solid plinths along each OSM steps way
      (src/engine/stairs.ts targets), riser count from the rise; real stair towers usually switch back with
      landings and open soffits, and some POBs have lifts (w174886364 has an LTA lift). Check photos per bridge.
      w142086687 (Clementi Road at (-708, -452)) sits on 10 m of DTM fall across 50 m, so its west flight
      w597137342 climbs ~10 m: check the real ground levels there. Steps w1488826876, w173552230, w174886245,
      w1561302427 (listed against layer=1 decks in "_flatReview") do not end on a lifted deck: check each.
- [ ] (blocked: entrance levels of SDE4 and building w142079254) Steps w685556123 (top end on SDE4 w628774809) and w628773905 (top end on building w142079254 by the Central
      Library) climb to a building the DTM puts lower; find each entrance level (OSM entrance level / photos)
      and add a ground patch if sourced (see ground_patches.json "_oppositeReview").
- [ ] (blocked: photo of Exit B; the enclosure now lives in campus/medicine/kr-mrt.ts) KR MRT Exit B look: the enclosure (src/landmarks/central.ts, "Exit B") is a guessed grey box with a flat
      roof (no photo: Commons "Kent Ridge MRT Station" has Exit A only; LTG has no Exit B photo). Find a photo
      (Mapillary, Google Street View-free sources, SMRT / LTA pages) and fix height, roof, cladding, door side.
- [ ] (blocked: photo of a covered campus stair showing its roof) Covered steps roof form: the roofs over covered OSM steps are level 2.4 m bays stepping with the treads
      (src/engine/campus.ts buildCoveredWalkways), a guess; NUS covered stairs may use one sloped sheet. Check
      photos (e.g. w876477000 by the road at (-395, -99), w1181979592 at the Multi-Purpose Fields) and switch per
      way if sourced. The 6 covered steps ways tagged bridge=yes have no roof (no deck stairs are built).
- [ ] (blocked: photo or survey level at Carpark 10 and the Multi-Purpose Fields) Steps w1181979592 ground levels (Carpark 10 / Multi-Purpose Fields ends) are unsourced; its 3.6 m rise is
      step_count x 0.15 m. Find a photo or survey level and adjust ground_patches.json.
- [x] Flavours stalls: chicken rice, yong tau foo and western (OSM n11026965729 / n11153264939 / n11026965732)
      stand 5-10 m off the inner wall in a short row square to it, just SW of the main entrance; they are on
      the wall row for now. Build that island row (indoor canteen rows only support one wall row).
  Already solved by the rebuild (checked 2026-12-28): `campus/utown/src-food.ts` has the short island row (spot utown-core-flavours).
- [x] SRC level 0 along Town Green (Super Snacks w438349841, Bookhaven w438349840, Hair Destination, Skosk,
      Waa Cow, FairPrice Xpress node, FRANK by OCBC) is a solid plinth under Flavours; the game's SRC datum
      (14.6 m) sits above all the ground on this side, so the Town Green face is a 5-9 m blank plinth. Rebuild the
      SRC's levels from OSM (L0 at Town Green grade, L1 at College Avenue West grade) and open the L0 shopfronts.
  Already solved by the rebuild (checked 2026-12-28): `campus/utown/src.ts` opens the Town Green side at grade with glazed shopfronts (spot utown-core-src). Shop names are not drawn.
- [ ] (blocked: needs photos of Sheares, the CAPT / RC4 podiums and the rear faces; KE7 too. Tembusu, COM3, T-Lab, E7 and AS8 are modelled from photos) Facade data for Sheares Hall, KE7, Tembusu, CAPT, RC4, COM3, T-Lab, E7, AS8 from text
      sources (NUS/hall/college pages, architect project pages, SIA awards). Commons was crawled
      2026-12-12 (KR campus, halls, faculties, UTown categories): no photos of these exist there
      (AS8 only distant in "FASS (Entrance B), Feb 2020"). Record facts only, no unlicensed photos.
- [x] Kent Ridge Hall: find which OSM way is the ochre 4-storey entrance/admin block next to KR-A
      (photo references/kent-ridge-hall) and give it wall #C29A5E + rooftop louvre pergola.
  Already solved by the rebuild (checked 2026-12-28): the ochre entrance cube stands on w627395978 beside Block A with its louvres and pergola (spot halls-west-krh).
- [x] BIZ2 storey count is OSM's 6 (unverified); find a text source (NUS Business School / OED pages,
      room numbers like "BIZ2 #0x-xx") and set it in building_overrides.json.
  Done 2026-12-28: six floors above ground confirmed (plus B1, B2) by the NUS OSA BIZ / COM access routes map of May 2026; noted in docs/sources/biz.md.
- [x] MD6 footprint (OSM w141912974) renders as one wide block; the real CTM is a slab tower with a
      lower podium. Check OSM building:part / photos and split heights if sourced.
  Already solved by the rebuild (checked 2026-12-28): `campus/medicine/md6.ts` steps the 9-storey wing down from the 15-storey tower (spot medicine-md6-plaza).
- [x] Audit the remaining hand-placed areas in build_world.py (engineering, fass, science, kr-mrt,
      pgpr, rc-north…) the same way: move them into scripts/data/area_overrides.json with member
      buildings so labels sit on real footprints.
  Done 2026-12-28: all 16 left now take their centre from named OSM buildings or hall tags (new exact `names` members); they had sat 14-110 m off. The new client draws no labels and arrives from data/areas.json, whose walk views all frame their place; the UTown, YIH, UHall and Science fly views were blocked by towers or trees and now aim at the centres.
- [ ] (blocked: the mapped way of the link in references/fass-as/ref_01.jpg; the only covered way there, w1284673665, runs indoors through The Deck and AS4, so nothing would be drawn) Covered linkways: older concrete flat-roof linkways (e.g. FASS AS-block bridges, references/
      fass-as/ref_01.jpg, with a service pipe on top) are all rendered in the metal style; tag
      them per OSM way/area if a source distinguishes them.
- [x] Covered linkways: OSM 'covered' ways that run along building walls get free-standing columns
      that can clip into the facade; skip the wall-side column when it falls inside a footprint.
      (2026-12-28: already solved by the rebuild. linkways.ts hitsWall drops such columns: of 5,500 linkway
      columns none touches a building footprint.)
- [x] ISB: "Prince George's Park Terminal" stop position is a carried-over guess (no OSM node / LTA
      code); find it (OSM edit history, NUS map, photos) and update scripts/data/isb_network.json.
  Done 2026-12-28: OSM maps it as amenity=bus_station n1738410361 (missed by the bus_stop crawl), 0.6 m off the terminal
  canopy w1084192573; NUS NextBus agrees to ~6 m. KartaView 1875950121 / 1857423529 show that building is an open truss
  canopy, so it is now an open roof and the stop's pad and seats sit under its north-west (boarding) face. Kiosk,
  platform paving and the bus lot are new items below.
- [x] Bus stops: several shelters sit inside/against building footprints (Kent Ridge Bus Terminal,
      LT 27, Kent Ridge MRT); offset the shelter away from the road until its pad clears OSM footprints,
      or use OSM shelter=yes / amenity=shelter ways near each stop if they exist.
      (2026-12-28: already solved by the rebuild. busstops.ts slides each pad clear: none of the 29 pads drawn
      touches a footprint. Kent Ridge Bus Terminal and Opp YIH now sit under their own mapped roofs, w1128417182
      and w1151101066, instead of drawing a second shelter.)
- [x] Bus stops on public roads with LTA codes (LT 27, YIH, CLB, Museum, KR MRT…) also serve public
      buses (e.g. SBS 95 at LT 27, ref photo references/isb-stops/ref_02.jpg) and use LTA shelters; add
      the public services' plates (LTA DataMall / sgbusdata services per stop) and an LTA shelter style.
  Plates done 2026-12-28: the 17 coded stops get the current LTA pole (KartaView 1872658201 / 1872659145, IT and Opp
  YIH, 2023-03-09) with their boarding services from sgbusdata (new scripts/fetch_lta_services.py ->
  isb_network.json publicServices; IT reads "95 96 151" in the photo, matching). The shelter style is split off below.
- [x] Frontier floor still follows the slope (DTM falls ~6.4 m across the hall, with a strong
      cross-slope: straight terrace bands would need 4 m fills). Find a source for its real floor
      levels (NUS OED/Science pages, photos) or terrace it in 2-D (bands along both axes).
  Already solved by the rebuild (checked 2026-12-28): the hall is graded level at 15.95 m in `campus/science/frontier.ts` (spot science-frontier-interior).
- [x] Plazas: OSM plaza polygons drape on the DTM (e.g. -284,160 falls 18 m; 485,124 12 m;
      -56,-351 9 m). Terracing them needs terrain support: cut/fill the base terrain mesh
      (192-seg grid, ~11.6 m cells) under level pads, or punch it and add a local fine patch.
      (2026-12-13: cuts exist now: TerrainSystem.addTerrainCuts hides terrain/landuse/paths/roads
      above y inside a polygon, max 6 cuts / 96 vertices in total; fills still need geometry.)
  Done 2026-12-29: re-measured on the rebuilt terrain (module grades in): the worst cases are gone (Town Plaza 6.3 -> 1.4 m,
  USC 5.5 -> 0.5 m via their modules) and nothing falls more than 8.3 m. New scripts/data/plaza_levels.json + enrich_world.py
  apply_plaza_levels mark plazas that bake/terrain.ts shapeFlatLanduse grades level like the courts; SDE3 Plaza (2.0 m) and two
  small paved squares (0.9 / 0.7 m) are levelled (no OSM steps in or beside them; level pad is a low-confidence guess). The
  other 13 drape on purpose, each reason in the file's _audit (mapped steps carry the change, or a long stepless ramp).
  Spots cde-sde3-plaza / -eye added. The three long stepless slopes are split off below.
- [ ] (blocked: needs a floor plan or photos of Level 2) COM1 Level 2: the lobby stair/lifts are scenery (blocked). Sources: L2 is a "large open area"
      with Seminar Room 1 "directly ahead on the opposite side" (ALT 2023 venue page), the SoC main
      hallway (SUTD guide) and the rest of the Computing Gallery (comgallery.nus.edu.sg; NUS News
      2024 mentions a life-size IBM 1130 replica). Build it walkable once its position is sourced.
- [x] COM1 lobby position is inferred (main glass doors + car porch off Computing Drive, so the
      south-west face; t=8-33 m along it). Verify with the OAM virtual tour
      (nus.edu.sg/oam/virtual-tour/computing) or the NUS OSA BIZ/COM access-routes map PDF (2026).
  Done 2026-12-28: confirmed by the drop-off marked A on the NUS OSA access routes map (May 2026): the south-west face off Computing Drive, near its west end.
- [ ] (blocked: needs a photo of the west end of the top walkway) CL Forum south: OSM footway w1285164874 runs from the top walkway's west end (frame u -14.7, v 169)
      down the strip west of the bleachers to the covered CLB Plaza at (-408, 28) (~4 m lower by the DTM);
      built as a balustrade for now. Find how it gets down (steps/ramp; photos, OSM step tags) and build it.
- [ ] (blocked: needs a photo or survey of the south door and top walkway levels) CL Forum south levels: the top walkway (+1.8 m over the forum deck) and the south door (+3.0 m) are
      guesses kept under the L2 slab; only the climb direction is sourced (OSM incline tags). Look for
      ele / step_count tags or photos of the forum bleachers to fix the rises and the tier count (6).
- [x] Audit OSM ways with indoor=* or building=grandstand/roof inside other footprints: w1202236080 (CL
      Forum bleachers) was being drawn as a 4-storey block inside the CLB. Pull tags via the OSM API and
      add `remove` entries (building_overrides.json ids.<id>.remove) for any other such ways.
  Done 2026-12-28: Overpass pull: no building in the world is tagged indoor. Two grandstands were solid 16 m blocks: KE7 court w1150363318 is now open tiers, and w1173229006 is dropped because it lies under the sports centre roof.
- [ ] (blocked: needs a photo of the shop) NUS Co-op @ CLB: size, shopfront and fit-out are generic (the CL map 2024 only shows the logo by
      a gap in the floor's east wall). Find photos / the NUS Co-op store page for its real extent and look,
      and whether it also opens to the outside (park side / Anna's x Union).
- [x] CLB L1 gating: with the Chinese Library part open, the floor north of the Service Desk connects the
      foyer and the east arm around the main gantry line. Re-read the CL map 2024 L1 (curved wall around
      Staircase 6 / lift lobby, which side is inside the gantries) and add the missing partitions/glass.
  Already solved by the rebuild (checked 2026-12-28): the curved glass, gates, lift lobby and Staircase 6 in `library-interior.ts` match the CL map 2024 (spot central-library-hall).
- [ ] (blocked: needs a photo of the outdoor seating) Anna's x Union court level: the seating strip (OSM w1202236356) + footway w1010906807 along the east
      face are dug down to Level 1 (44.5 m) with ~37 steps up north along the face, because Co-op / toilets
      next to it are OSM level=0 and UCI lists the cafe at "Forum", while the 23 m DTM puts the ground there
      3.5-6 m higher. Find photos / OSM step tags of the cafe's outdoor seating and fix the levels; the
      canopy (covered=yes) look is generic. Also the nook north of the tip (OSM toilets n11252779752, level=0,
      footway w1010906807 entering the Chinese Library block at frame (-312, 84)) is not built.
- [ ] (blocked: needs a photo of the inside) Anna's x Union interior: counter/table layout and look are generic (no photos found: UCI page, OSM,
      delivery listing only). Find photos (Google Maps / Instagram / NUS news on the Dec 2024 opening).
- [x] CLB L1 RBR: the map draws RBR as a walled room (entrance via the corridor + gantry beside the CALR);
      ours is open shelving in the west lobe behind one partition (u -351.5, v 69-84). Wall it in, and
      consider digging the north lobe (v < 69, the map's RBR reaches the north wall) with a terrain cut.
  Already solved by the rebuild (checked 2026-12-28): RBR is a walled room behind its own gates. The map shows a further part running west which is not built.
- [x] CLB L1 Exit signs: the CL map 2024 L1 page marks green "Exit" signs at the park, KRC and
      forum-side doors, by Staircase 6 and in the RBR; add small running-man exit signs (atlas) there.
  Done 2026-12-28: six green signs where the CL map marks them (spot central-library-exits).
- [ ] (blocked: needs a photo of the entrance facing the park) CLB notch / cafe court: the notch south of the library's park door is now dug to the L1 floor
      with the cafe court (whole notch paved, cafe's notch-side wall glazed full height). Whether the
      notch is really open at floor level (vs. planters / steps) is unsourced; check photos of the
      "facing park" entrance when one turns up.

- [ ] (blocked: needs a photo or plan of CREATE Tower's Level 1 lobby) Fine Food lobby door: OSM entrance n11153264943 (wheelchair=yes) is on the hall's SW wall and
      opens into Create Tower's L1 lobby (NANO PARTEA #01-04 n9063633975, device charging n4379279161,
      outside door n11026965719 on the tower's south wall, toilets n10558561923, UTown Auditorium 1
      n11290813787). Carve that lobby (canteens.ts 'fine-food' SW cut) and open the door.
- [x] Fine Food stalls: the auto row puts 6 stalls + tray return on the NW wall (OSM stall nodes Mala,
      Indian, Chinese mixed veg sit there); OSM juice n11026965724 + bubble tea n11026965725 stand ~10 m
      off that wall. Add a second short row there; the "14 real stalls" figure needs a source.
  Already solved by the rebuild (checked 2026-12-28): `campus/utown/create.ts` has the second row (spot utown-core-fine-food).
- [x] Town Plaza east of x = -284 is still a closed glazed L1 block, but OSM maps the whole of r15314907
      as building=roof + highway=pedestrian (a covered plaza). Find photos of Town Plaza's ground level,
      then open the rest (the DTM rises to ~20.6 m toward the spine's east end: needs headroom) or
      record why parts are enclosed. The L2/curtain-wall mass above is from one photo (medium/low).
  Already solved by the rebuild (checked 2026-12-28): `campus/utown/plaza.ts` draws the whole plaza as an open canopy on columns (spot utown-core-plaza).
- [x] Generic covered linkway w228622149 now runs ~32 m under the open Town Plaza roof (two roofs
      stacked); clip the generic canopy where a covered way runs under a landmark roof.
      (2026-12-28: already solved. campus/utown/plaza.ts replaces the way and draws one canopy; checked from above
      and at eye level.)

- [ ] (blocked: photo or level of the court below the service-road loop at NUH) Ground patch w438518209 (NUH, 46 steps): the 6.9 m rise (step_count x 0.15 m) and anchor=high (top
      kept at the service-road loop w526849477, bottom dug ~6.2 m) are guesses. Check NUH photos / wayfinding
      for whether the Mr. Bean / covered-linkway court (w438518518, w883110556) really sits a storey below the
      road; if so, widen the patch into a level lower court (the covered linkway bays now dip into the gully).
- [x] OSM building=roof canopies still render as solid 3.5 m blocks with windows and wall colliders: w173224989
      (73 m along Lower Kent Ridge Road, over the KR MRT Exit A/NUH stop), w231917878 (94 m, Opp KR MRT stop),
      w251677507 (33 x 19 m, PGP Foyer stop), and probably many more campus-wide (build_world.py keeps no OSM
      building type; "roof" only maps to style generic / 1 level). Carry building=roof (+ layer, min_height if
      tagged) into world.json and draw them as open canopies (roof slab on posts, walk-through, roof collider only).
  Already solved by the rebuild (checked 2026-12-28): 59 roofs in world.json carry `openRoof` and draw as canopies on posts; the 2026-12-28 Overpass pull finds none on campus drawn solid (the SRC disc is in `src.ts`).
- [x] Bus stops whose LTA / OSM point lies inside the carriageway (shelter pad still over the kerb): pgpr (-2.0), s12 (-1.0), it (-2.6), com3 (-1.4), s17 (-0.1), utown (-0.1). Check each on
      z19 imagery for a bus bay (indent the kerb) vs a kerbside stop (set the pad back like shelter_kerb_offset).
      (as5 done 2026-12-19 from its photo: mark a confirmed kerbside stop with "kerbside": {source} in
      isb_network.json and the pad is set back automatically.)
      (2026-12-28: already solved by the rebuild. All 29 pads drawn clear the kerb, by 0.34 m at s12 and at least
      0.6 m elsewhere. pgpr finds no room beside its kerb and shows only its pole; its position is a guess, see
      the PGP Terminal item.)
- [x] Shelter size / alignment: the removed OSM shelter roofs were 6.6-17.5 m long (LT 27 w1151101075 17.5 m,
      AS 5 12.4 m, Opp NUSS 11.8 m, LT 13 10.2 m, TCOMS 7.2 m, Ventus 6.6 m; UHC w1151101068 3.3 x 10.6 m) but
      the procedural shelter is always 8.2 m and stands square to the nearest route segment (since 2026-12-19). Size and orient each shelter
      from its OSM roof outline (keep the outlines in isb_network.json or read them from the base world).
      (2026-12-28: 12 stops take the size and direction of their OSM shelter roof, and all but AS 5 its position;
      AS 5 keeps its photographed set-back. The outlines came from the first world.json in git history and are in
      isb_network.json "shelter". Linkways end at the shelter roof. Post spacing along the longer roofs is a
      guess.)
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

- [ ] Open roofs: heights are guesses (3.1 m head room, 4.6 m over 300 m2). Measure the campus ones from photos.
- [ ] (blocked: needs photos of the upper floor and the east wall as they are now) The Deck: only the road side is sourced. The upper floor behind the glass, the louvred east wall and the inside
      levels need photos.
- [x] CL Forum aisle steps: the garden panorama (Nov 2012) shows red-paved steps with steel rails on the garden
      edge climbing about 3.3 m with a double-height opening over them; the sim's climb 1.8 m under the slab.
  Already solved by the rebuild (checked 2026-12-28): `library-forum.ts` climbs 3.4 m in red-paved steps with steel rails on the open garden edge.
- [ ] (blocked: needs a photo or floor plan showing how the Annexe meets the library) Central Library Annexe level: still at its footprint's mean ground; check it against the main block's new floors.
- [ ] Kent Ridge Crescent by the CLB / AS8 stop is red-paved with white chevrons in Street View (Jul 2024, seen
      from (-448, 6)); the sim draws plain asphalt. Find how far the red surface runs.
- [ ] (blocked: photo of the lift by NUH stop 18071) Lift shaft at the NUH footbridge: the level-1 link deck w1148565259 now ends at elevator n10686208824
      ((882.93, 131.28), level 0;1) behind invisible lift doors, with nothing drawn: no shaft, no doors, so the deck
      reads as stopping in mid-air. Find a photo of the lift by NUH bus stop 18071 (Lower Kent Ridge Road footbridge
      w1208965354) for its size, side and finish, then draw the shaft (plain material unless the photo gives one).
- [x] Indoor footways draw as outdoor ribbons: OSM highway=footway ways with indoor=yes (e.g. i4.0 corridor
      w1284887843, which still runs from outside its SW wall into the building) are drawn like paths, hidden inside
      solid buildings or poking out of walls. Pull the indoor=yes footways (OSM API, bbox per area), carry the tag
      into world.json, and skip or clip them to outside building footprints unless a landmark has a walk-in interior.
  Done 2026-12-28: the indoor footways left lie inside buildings or on bridges, but for 59 m of w1132208161 beside COM1, which is open ground and stays; two basement ones at Kent Ridge MRT were drawn on the ground and are dropped.
- [ ] (blocked: photo or survey level at each of the four) Steps whose OSM incline the game ground contradicts by > 0.5 m, with no step_count / level to patch from
      (osm_steps.json "_audit".opposite, 2026-12-25): w1118506762 (falls 2.5 m along incline=up, (1165, 279)),
      w933277800 (1.0 m, east of the campus over the Circle Line), w1087894374 (1.7 m), w1158481786 (0.8 m,
      (-184, 380)). Find photos / survey levels of each and add ground patches; re-run scripts/audit_osm_steps.py.
- [x] Frontier level 2 over Science Drive 2: w874067395 is now an open canopy (4.6 m over the highest ground) and the
      Phase 1 glass hall w1186359926 a 4.6 m block under it, but KartaView 8315593/1178 (2022-07-15, from (424, 8)
      looking SSE) shows a railed level-2 terrace on that slab, Frontier's curved grey roof sweeping over it, white
      round columns, a 4.5 m height-limit sign and a yellow-black height bar on the slab fascia, and vines hanging
      from the planted edge over the hall. Model the slab (thickness, railing), the terrace and the curved roof
      (the 2 storeys of w141910213 meet it), and read the soffit height off the panorama against the 4.5 m bar.
  Already solved by the rebuild (checked 2026-12-28): slab, railed terrace, curved roof, height bar and vines are in `campus/science/frontier.ts` (spots frontier-passage, science-frontier-bridge).
- [x] Frontier Phase 1 hall w1186359926 (building_overrides.json "add") draws as a generic glass box: give it the
      photo's look (full-height glazing between white round columns, dark green lower band from frontier-01/02 if
      that is the same hall) and check whether its floor steps with the road (steps n11025586104 side, level 0).
  Already solved by the rebuild (checked 2026-12-28): full-height glazing between green-banded white columns (spot frontier-passage).
- [x] Other OSM amenity / shop areas with a height tag but no building tag (like Frontier Phase 1, amenity=food_court
      with height 28.8) are missing from the base pull. List them with an OSM API pull (tile the campus bbox as the
      2026-12-25 building=roof audit did) and add the real enclosed ones via building_overrides.json "add".
  Done 2026-12-28: Overpass pull 2026-12-28: every campus food or shop area without a building tag lies inside a building or is already modelled.
- [x] Wider roof at an L corner (bake/streets/joins.ts corner()): the mitre between roofs of different widths
      (e.g. w1203478923 2.3 m clamp vs w1203478929 3.4 m at (-332, 828)) leaves the wider roof's outer corner
      past the narrower one's eave. Check a photo of a campus corner between linkways of different widths (how
      the real roofs meet: a hip, a step or a flat infill) before reshaping.
      (2026-12-28: already solved by the rebuild. joinEdge mitres roofs of unequal width edge to edge; checked in
      a picture at (-332, 828). No campus photo of such a corner was found.)
- [ ] (blocked: photo or level of footbridge deck w174886381 for the last pair, w991613501 / w991613502, where four roofs overlap at one level. The library module replaces w876473740, and the w1089532206 / w1198036794 double is dropped in joins.ts) Covered roofs turning by more than 135 deg still keep square overlapping ends (joins.ts SHARPEST): bend
      w876473740 at (-485.7, 33.9) (146 deg) and the end pairs w991613501 / w991613502 at (-762.3, -992.3) (24 deg
      between the ways) and w1089532206 / w1198036794 at (449.8, -1013.0) (1 deg, the ways double back). Check each
      on z19 / photos: a real hairpin roof (hip or flat infill) or an OSM doubling to drop via road_overrides.json.
- [x] Covered steps roofs don't join the linkway roofs at their ends: coveredFlights bays sit outside planJoins
      (bake/streets/joins.ts), so where a covered flight meets a covered walk the stepped end bay and the walk's
      roof overlap with square ends (e.g. w142077396 at (-651.8, 141.7) / (-648.3, 122.3)). Feed the flight's end
      bays into the join plan (mitre at the bay's own height, or a step in the roof where the levels differ).
      (2026-12-28: already solved by the rebuild. linkways.ts passes the flights' bays to planJoins; w142077396
      meets both walks with a mitre, checked in a picture.)
- [ ] Lane-drop / lane-gain taper length (bake/streets/outline.ts narrowings, TAPER_PER_M = 10, i.e. 1:10 per side) is a
      guess: LTA SDRE14/8 RMS6 / RMS7 draw tapers at expressway acceleration / deceleration lanes but the PDF text
      gives only the parallel-lane lengths (60 / 105 / 175 m, 80 / 150 m) and a 5 m raised-kerb taper. Find the LTA
      ratio (Civil Design Criteria for Road and Rail Transit Systems, or read the RMS6/7 drawings) or measure a ramp
      on z19 imagery (e.g. w746594850 at (-529.6, -673.5)) and set it per road class.
- [ ] Width steps at nodes where more than two carriageways meet, or that bend more than 30 deg (narrowings skips
      them), still show the wider way's round end; and approach splits (bake/streets/approaches.ts) can shorten the
      wide way in the street pass only, so ground paint and kerbs may disagree there. Audit the 203 *_link ends
      (sample each end cap against the other carriageways) after the change and handle any left.
- [ ] Re-check the road-rendering items written on the old runtime client (before 2026-12-23: kerb returns, gratings,
      lane markings, junction corners): the grass-over-carriageway item turned out not to apply to the baked renderer.
      Shoot each item's coordinates first (tools/shoot.sh) and close the ones that no longer reproduce.
- [ ] Median-opening noses on dual carriageways: where an access road crosses the median (e.g. Kent Ridge Terminal x
      Clementi Road (-803, 292), Clementi Road (-731, -336) / (-732, -300), Dover Road, Science Park Drive, Pasir Panjang
      Road) the median ends are square. They were rounded by accident until 2026-12-26 (R 3 m access returns drawn on the
      median face). Find the LTA median-opening nose shape (SDRE / RT-COP: semicircular bullnose or R per median width)
      and add it like island_nose in enrich_world.py.
- [ ] North Buona Vista Road x one-north Gateway carriageway edges: the slip-island apex between NBV southbound
      w479608892 and one-north Gateway w634702969 is drawn at (1255.5, -775.9) (square corner (1253.9, -775.3), from the
      13.4 m NBV / 7.0 m Gateway widths centred on the OSM lines), but Esri z19 (2026-12-26, zebra n13335609489 within
      ~1.5 m of OSM, so the imagery is aligned here) puts the island's tip at ~(1261, -777), next to the island footway
      node (1261.4, -777.6): NBV's east kerb there is ~11.8 m off the OSM centreline, not 6.7 m. Measure both carriageways'
      kerb lines at the stop lines (z19 rulers) and shift / widen them (road_overrides.json "centre" or a width), then
      re-check the island nose.
- [ ] Roads cut at the world bounds end in round caps (e.g. North Buona Vista Road w479608892 and one-north Gateway at
      x 1268.7, where the slip lane w168242588 also lies just outside): end each clipped road square on the bound (or
      extend the bounds to the next junction east) so the edge doesn't read as a cul-de-sac.
- [ ] Other off-world slip lanes: kerb_returns.json offWorldSlips only lists w168242588. Pull *_link ways within 90 m
      outside the world bounds (OSM API, bbox strips along each edge) and list any whose corner inside the world still
      gets a plain R 4 m return.
- [ ] Kerb returns on curving arms: where an arm curves away within the tangent length (e.g. the loop service road
      w163131781 at Kent Ridge Drive (-250, 481), Clementi Road access w465236722 (-692, -518)), the corner is now left
      square or shrunk (enrich_world.py straight_reach, 45 square / 67 shrunk). A return tangent to the curved kerb
      (arc fitted to the offset polyline) would match the real rounded mouths better; check z19 at a few of them first.
- [ ] Kerb-return knobs are guesses: REACH_TOL 0.3 m (how far an arm's centreline may stray from its heading ray and
      still count as straight) and REACH_MIN_R 1.0 m (smallest kept radius) are not sourced; check the smallest
      returns (R 1.0-1.5 m, e.g. (-181.5, -1147.2), (-110.8, -255.2), (-535.4, -510.5)) against z19.
- [ ] Gutter gratings inside car parks: 17 campus-way gratings (e.g. the run (-73.4, 553.7) -> (-35.7, 561.1)) sit inside
      OSM amenity=parking polygons, where the parking shader paints asphalt past the kerb line. Check those kerbs on z19
      and apply the service-road mouth inlets' "asphalt runs on past the kerb" drop (apply_gutter_gratings) to campus
      stations too if the lot really runs flush to the carriageway.
- [ ] Straight-run gratings on plain service roads: they carry only the driveway-mouth inlets (2026-12-26); the one
      photo (references/temasek-hall/ref_01.jpg) shows a kerbed concrete gutter but no grating in ~4 m of it. Find a
      photo of a longer NUS service-road kerb for the pitch before adding regular stations (gutter_gratings.json kinds).
- [ ] Temasek Hall service loop kerbs are black-and-white painted in references/temasek-hall/ref_01.jpg (OSM driveways
      w142086307 / w146924051 / w546178383 / w142086311 round the entrance island, and the far kerb by the barrier), with a
      double yellow line on the west driveway; bake/streets/kerbs.ts PAINTED only takes road names. Allow way ids there
      and paint these kerbs (check which loop ways the photo actually covers).
- [ ] Campus gutter gratings vs the AS 5 photo: the one photographed NUS grating (references/isb-stops/ref_01.jpg) is
      ~0.19 m wide with flats running along the kerb, while the 6,500 network gratings follow SDRE14/2/DRA5 (250 mm
      band, flats across at 20 mm c/c). Re-read DRA5 (is 250 mm the frame / chamber band, the opening narrower? which
      way do the 32 x 4.5 flats run?) and find a second NUS kerb photo before changing gutter_gratings.json.
- [ ] Public-road gratings at the median kerb: primary / secondary one-way halves (Clementi Road, Dover Road ...) get
      gutter gratings on both kerbs at 6 m like any carriageway, but a single-crossfall half drains only to its outer
      kerb (inlets on the median side only on superelevated bends). Find a photo / LTA typical cross-section of a
      divided road near NUS and drop the median-side stations (gutter_gratings.json) if the median kerb has none.
- [ ] Public-road grating pitch is PUB COP cl. 9.8.1's 6 m maximum, not a reading; check a street photo of Clementi
      Road / Dover Road / Pasir Panjang Road gutters (Commons when not 429, Mapillary) for the real spacing.
- [ ] AS 5 kerbside footpath width: isb_network.json footpath.width is 2.4 m, but the pinhole scale used for the cover
      (references/isb-stops/ref_01.jpg, lateral scale off the boy) puts the foreground strip at only ~1.5 m from the
      carriageway edge to the U-drain's front wall (kerb top + brick + back edging, y ~930 px: x ~535 -> ~900 px at
      ~241 px/m). Re-read the width along the strip (several rows, both vanishing rows) and set it, then re-check the
      U-drain offset (it sits behind the strip) and the cover's place across it.
- [ ] Inspection-chamber covers elsewhere: only AS 5's photographed cover is drawn (busStops cover). Covers sit in
      most NUS footpaths (PUB / SP / telecom chambers) but no source places them; add any that a photo shows (per
      stop in isb_network.json footpath.drains.cover, or a new list if they turn up off the bus stops).
- [ ] Car parks with no mapped aisles still paint their whole OSM polygon: Carpark 1 (-699, -130), 2 (-420, -337),
      4 (-305, -428; long roadside strip over a wooded verge on Esri z19), 4A, 5, 17, Car Park 1 (-564, 780),
      w121293449 (-975, -561), the Dover / Pasir Panjang G- / A- / B- / C- lots and w1103357250 / w1152422150 (scratch
      audit 2026-12-27: 40-100 % of each lies > 8.5 m from any aisle / bay, but with nothing mapped inside OSM gives no
      edge to clip to). Trace their paved edge on Esri World Imagery z19 (note the ~2-4 m imagery offset against OSM)
      and add landuse_overrides.json "polys" entries; leave the ones where canopy hides the edge.
- [ ] Car parks the aisle clip misfits (scripts/clip_parking.py envelope, so left unclipped): Carpark 3A w161640798
      (spans College Link and the strip under the flyover), w167411554 (rooftop deck, one-north), w1167289476 (row
      beside an aisle mapped just outside it), w167411561, w1218020204 (shelter rows). Clip by hand from imagery.
- [ ] Non-surface parking drawn as surface lots: the parking shader paints asphalt and bays over OSM parking=underground
      w1102592115 (layer -1, (117, -734)), the two parking=surface layer=-1 lots, the 7 parking=multi-storey ways and
      building:part=parking w1560211597 (9 levels, wooded triangle at (644, 420) on Esri z19). Carry the parking / layer /
      building:part tags into the base world and skip those polygons in ground.ts / markings.ts / outline.ts.
- [ ] Strips cut off car parks by the 2026-12-27 aisle clip are bare grass (planting skips parking polygons and the
      clip runs after it): Esri z19 shows woodland on the Carpark 15 banks, around Carpark 16, south of Carpark 10A and
      inside the Carpark 12B hairpin. Plant them in a post-planting pass with its own rng (whole stream unchanged).
- [ ] Street shapes that are guesses, for a photo or survey to settle: corners and island noses with no mapped kerb
      return turn at 2 m at most and 0.3 m at least (`roundCorners`, bake/streets/outline.ts); black and white kerb paint
      carries round the corner of a painted road (kerbs.ts); a 0.9 m drain runs behind the verge only where the ground is
      even (`drains`, gutters.ts); road beds are levelled one 2.5 m grid cell past the asphalt (bake/terrain.ts).
      Shelter lamps, the downpipe and post base plates in busstops.ts name no photo for their size or place.
- [ ] University Town bus bay markings (Esri z19, 2026-12-27): the stop's bay on College Link / Create Way is split from
      the through lane by a white broken line, with a white chevron-hatched island where the bay rejoins at its east
      end (~(-205, -775)); no yellow box shows (a bus covers part of it). The roads there are bridges / tunnels in the
      data and the imagery leans, so read the bay's length and line positions against OSM before painting them.
- [ ] S12 loop: Esri z19 (2026-12-27) shows a yellow-outlined rectangle with a diagonal cross (~14 x 9 m) at the mouth
      of service way w526617898 off Lower Kent Ridge Road, right beside the S12 stop point (169.2, -93.5), plus a white
      arrow and bay lines on the loop. Find what the box is (LTA SDRE marking sheets; keep-clear / no-parking box?)
      before painting it.
- [x] PGP Terminal stop position (isb_network.json "pgpr", carried-over guess): the two yellow kerb boxes on the east
      kerb of Prince George's Park road (Esri z19: z ~495-511 and ~519-536) mark where buses stop, so the shelter
      probably stands on that kerb near (440, 525); check a photo / the OAM tour and move the stop.
  Done 2026-12-28 with the item above: the stop is the OSM station node by the terminal canopy east of the road
  (KartaView 1875950121), not on the kerb; the two kerb boxes stay as painted.
- [ ] IT and Kent Vale stops: IT sits on a red-paved lane with white lines (Esri z19 2026-12-27, no yellow box visible)
      and Kent Vale is in building shadow; the KR Bus Terminal and PGP Foyer bays show no box or other paint. Recheck
      with clearer imagery or photos.
- [ ] (blocked: needs an exterior photo) LT1 and LT2 (campus/cde/area.ts) are blank walls beside the Engineering walkway (spot walk-engineering): no exterior photo
      was found. Needs a photo.
- [x] Coplanar faces still flicker in small patches at LT9, the SRC, S17, the Frontier hedge, NUCOHS's upper wing, MD4A and the
      CAPT / RC4 roofs (seen 2026-12-27). Move one face at least 2 cm proud.
  Done 2026-12-28: `bake/proud.ts` moves the later of two coplanar faces 1 to 2 cm out on every bake; `node tools/flicker.ts` lists what is left.
- [x] Kerbs bump where a building module's `grades` meet a road, e.g. (-358, -185). The road bed is levelled before the module's
      ground is applied.
      (2026-12-28: a road bed now yields only inside a module's own ring and ramps back at a guessed 1:8 along the
      road (terrain.ts settleRoads). Kerb points kinked over 0.12 m: 1,640 to 1,464, those caused by grades 305 to 127. The worst left,
      (-420, -1020), is two ERC grades of different height side by side on one ramp.)
- [x] University Hall's drop-off should be cobble and the Central Library forecourt brick (photos in the dossiers); both are
      plain paving.
  Done 2026-12-28: the University Hall loop is laid in fanned setts and the library forecourt in brick; how far the brick runs is a guess from a 2007 photo.
- [x] Cameras rvrc, science-s17, frontier-bridge and nucohs do not frame their photos, so those buildings are only loosely checked.
  Done 2026-12-28: all four reframed. RVRC's photo shows the east face, so that face got its corridor slot and window hoods; a later pavilion blocks the exact viewpoint.
- [ ] 16 of 1,588 footpaths are blocked in the open (`node tools/check-paths.ts`, 2026-12-27): w147353523, w174774034, w1154436535,
      w469292025, w876477000, w1186360123, w1453511312, w438519962, w440207144, w1187324333, w1322638621, w1084062769,
      w141906083, w146929718, w1238323691, w847403066. Another 214 stop at a building with no doorway or passage. Find the wall in
      the way, and open it where a source shows the path running through.
      (2026-12-28: 12 left. Opened w876477000, w1453511312 and w1238323691; the museum rebuild opened w1186360123. Ten stop at walls of building
      modules: w174774034 (as6), w1154436535 (as7), w469292025 (e8), w438519962 (utown
      green), w440207144 (create-labs), w1187324333 (erc), w1322638621 (src), w1084062769 (com3), w141906083 (s9),
      w146929718 (lt27-29). w147353523 meets a pool coping off campus. w847403066 runs along the South Buona Vista
      Road parapet and needs the pavement's real position. Of the 214 that stop at a building, 137 end inside one
      with more path beyond, 46 are dead ends inside and 31 have both ends outdoors. Eight of the 31 run 15 to 103
      m inside a building, so look like missing passages: w1007616284, w1035571337, w876473740,
      w438383146, w746945693, w174886375, w438846905, w1154436531. No source checked for them.)
- [ ] Trunk (West Coast Highway) edge strips are still the guessed 0.5 m a side with LTA 2018 3.5 / 3.2 m
      lanes; CDC E/GD/09/106/A1 table 10.15 gives 3.7 / 3.4 m for other roads of two or more lanes. Check which one
      the highway was built to (imagery ruler crops like the AYE one at (-990, -1122)) before changing it.
- [ ] Expressway shoulders are drawn from CDC table 10.17 (2.75 m left / 0.9 m right, ramps 2.0 / 0.6 m), but the
      z19 ruler crop at (-990, -1122) shows ~15.8 m between the edge lines of a 4-lane AYE carriageway and only a
      thin margin outside them. Read a few more AYE stretches (and the ramps) to see whether the shoulders are
      really that wide here; set per-way widths in road_overrides.json if not.
- [ ] Double yellow lines, part 2: road_overrides.json yellowLines drops them on 210 campus ways from KartaView photos,
      but the mixed roads still carry them on every unphotographed way: Kent Ridge Crescent, Lower Kent Ridge Road,
      Heng Mui Keng Terrace, Clementi Avenue 1, College Avenue East, Ayer Rajah Crescent, Science Park Road, Ghim Moh
      Link, Maidstone Road, Folkestone Road, Rochester Park (one-way loop vs the lined main road), Saint Margaret's Road.
      Walk each with scripts/kartaview.py (one panorama per way, more on long ways: lines change mid-way, e.g. Maidstone
      Road w646402504) and add the unlined ways. Lines also differ per kerb: Lower Kent Ridge Road 1857687465 / Science
      Park Road 1876241977 show them on the outer kerb only, none on the median kerb; add a per-side rule
      ({"ways", "side"}) and drop median-face lines on one-way halves where photos agree. Kent Ridge Crescent's
      west dual stretch has none on its median kerbs either (KartaView 1875463033, 1875587737, 1872655337; 2023).
- [ ] White edge lines: most campus roads without yellow kerb lines have a continuous white edge line ~0.3-0.5 m off
      the kerb instead (KartaView: Kent Ridge Road, Kent Ridge Drive, Dover Rise, Create Way, College Avenue West,
      PGP, 2022-23). Find the LTA RMS drawing for the edge line (width, offset) and paint it on the yellowLines "none"
      ways (markings.ts, beside the laid kerb like the yellow pair); check the red-paved stretches keep it too.
- [ ] Kerbless road edges: KartaView shows no raised kerb on one or both edges of Deal Road (1872596249), Sandwich Road
      (1872615657), Rochester Park's main road (1856597593, 1856598601), Maidstone Road and Folkestone Road (open
      U-drains or grass straight off the asphalt, double yellow lines still painted). The bake lays a 0.15 m kerb on
      every edge; add a per-way / per-side "kerb": false (road_overrides.json) and leave a flush edge with the drain.
- [ ] Marked service-way widths: the 24 service ways with a photographed centre line (road_overrides.json serviceLanes)
      keep the 5.2 m service default, so each painted lane is 2.6 m; the KartaView panoramas (Computing Drive, Engineering
      Drive 1, Medical Drive) look closer to two ~3 m+ lanes. Read kerb-to-kerb widths (Esri z19 ruler crops, as for the
      campus one-lane roads) and set per-way widths; the unmarked ways of the same roads (e.g. Computing Drive w527954345)
      need the same reading so the kerb does not step between ways. Planting runs before the width is known: keep the rng
      stream (apply after planting, like apply_road_merges) or accept a reshuffle.
- [ ] More service-way centre lines: named service roads with lanes=2 that no KartaView panorama matched by way id
      (Science Drive 2, Sports Drive, Dover Drive, Prince Edward Drive / Closes, Moberly Close, Polytechnic Link,
      Innovillage Lane, Staff Centre Link; Medical Drive and Research Link beyond the two read ways, and the < 40 m ways
      of all of them) are still unpainted. Try wider radii / the 2019 flat photos (scripts/kartaview.py near) and add
      the marked ways to serviceLanes. Engineering Drive 2 w140075865 has a double continuous white centre line on its
      bend (1872673689) and none by the parked cars: needs a per-run double line in markings.ts laneLines. Engineering
      Drive 1 and Medical Drive also show white edge lines (see the white edge line item).
- [ ] Kent Ridge Drive north kerb footpath, LT 13 end: the brick strip (isb_network.json AS 5 kerbside.footpath)
      now starts at the south end of w741897245 (-640.4, 251.7); KartaView 1872831737 (2023-03-09, at (-643, 248),
      heading 342) shows it running on past a grey concrete retaining wall to the LT 13 shelter (-645.8, 206.5), with
      yellow tactile tiles at a crossing ("Pedestrian Crossing" sign) before the stop. Chain the next way(s) north,
      end it at the shelter pad, and check the crossing / wall against 1875462537 / 1875587305.
- [ ] Kent Ridge Drive bend (-640, 250) -> (-580, 326): the 2023 KartaView panoramas (1872831833, 1872831801,
      1875587225, 1872831641) show a double continuous white centre line with white transverse / chevron hatching
      in the lanes round the bend, and a red-paved approach to LT 13 lettered "SLOW" / "X-ING AHEAD" (1872831737);
      the game paints a broken centre line on plain asphalt. Needs per-run double lines (see the Engineering Drive 2
      note) and a hatching / red-surface treatment; read the stripe pitch off the photos.
- [ ] Kent Ridge Drive north bank: the same photos show a steep grassed bank (planted with small trees, a railed
      concrete stair up it about (-635, 262)) rising ~2-3 m from the back of the brick footpath to the Shaw
      Foundation Building car park; the game draws the car-park asphalt nearly level, ~3-5 m behind the kerb. Check
      the car-park polygon edge (as for Carpark 14 in landuse_overrides.json) and grade the bank (ground_patches.json)
      once a level source exists (photo scale: kerb blocks).
- [ ] Median railings: a green steel pedestrian railing stands on the Lower Kent Ridge Road median from ~(880, 160) to
      (935, 230) (KartaView 1857690185, 1857582025; 2022) and round the island at ~(945, 280) (1857686521). Nothing
      draws a railing on a kerb; add one (scripts/data/medians.json "railing", bake/streets) and read the post pitch /
      height off the photos (kerb blocks for scale).
- [ ] Lower Kent Ridge Road median width by NUH: the game leaves a 6-9 m grass strip between w573272643 and w634717899
      (~(880, 150) -> (935, 230)), but KartaView 1857690185 (2022-07-26) shows a narrow (~1.5-2 m) railed strip
      between the main carriageway and the bus-stop lane. Check the OSM way positions and carriageway widths against
      Esri z19 / more panoramas before moving anything (road_overrides.json).
- [ ] Paved refuge islands: the pedestrian refuge on Lower Kent Ridge Road at ~(680, -40) (w744699287 / w758260420,
      KartaView 1857687929) and the channelising island at ~(945, 280) (1857686521) are concrete-paved, but every
      median draws as grass. Add a "paved" planting to medians.json (concrete over the strip in bake/ground.ts).
- [ ] Raised median planter on Kent Ridge Crescent east of ~x -540 to AS8: the shrub bed sits in a concrete-walled
      planter ~0.5-1 m above the kerb (KartaView 1872655001, 1872855177, 1872836441; 2023); the game draws it flat.
- [ ] Medians of the other paired carriageways are still unread (generic planter shrubs on grass): Kent Ridge Crescent
      east of AS8 (-470 -> -190, the UHC / Kent Ridge Hall junction islands) and south (-650 -> -250, z -560 -> -440),
      Clementi Avenue 1, Science Park Drive / Road, Ayer Rajah Crescent / Avenue, Dover Close East, Vista Exchange
      Green, Dover Road, Pasir Panjang Road, Commonwealth Avenue West, Clementi Road. Read them the same way (KartaView
      panoramas cropped towards the strip) and add medians.json entries; islands at junctions are mixed (grass, shrub
      beds, ornamental beds, paved).
- [ ] Road-bridge approach gradients vs LTA: decks.ts now tries CDC table 10.8 / 10.9 grades first (primary 5 / 6 %,
      expressway 4 / 5 %, ramps 6 / 8 %), but on the survey DTM no Clementi Road or SBV chain clears the road below at
      those grades within its mapped length. They still climb at 1:12 and land at up to 1:10 (w44628859 / w75414320
      at the AYE slip junction (-568, -949), w632249503 at (-587, -958), SBV w121762747 / w633827050 / w634223620). Lifting
      the approach roads at 5 % (tried) raised the North Buona Vista Road / AYE junction (1040-1090, 120-150) 2-3 m onto
      walled embankments that the survey holds at grade, so the real fix is the level of the road below: the AYE under
      Clementi Road probably sits in a cutting the DTM smooths (deck needs ~6.5 m over the DTM's 5.5 m). Find the AYE
      level there (LTA drawing, survey, or KartaView photos of the AYE under the bridge, kerb blocks for scale) and
      add a cutting to ground_patches.json like "aye-sbv-cutting", then re-check the gradients.
- [ ] Clementi Road bridge markings: KartaView 1872335625 (2023, on the northbound deck) shows straight-ahead / turn
      arrows in the lanes before the north junction and a continuous yellow line along the left parapet; the game
      draws only the broken lane lines on the deck. Read the arrow positions off the panoramas (bake/streets/markings.ts
      has the at-grade arrows).
- [ ] Area fly views are unused: data/areas.json gives most areas a `fly` pos / look, but app/main.ts jumpToArea always
      lands at the walk arrival and switches to Walk. Decide whether picking an area while flying should keep Fly
      and use the fly view (DESIGN.md says nothing), then wire it up or drop the field.
- [ ] NUS College (the former Yale-NUS campus, 19 buildings with that hall tag in building_overrides.json) has no
      entry in the area list. Add one (area_overrides.json member halls + a data/areas.json arrival) once its name
      in the list is settled (OSM / NUS College pages).
- [ ] Area subtitles in world.json are unsourced flavour text ("Mind the wild boars at dusk", "Cinnamon" under the
      colleges north of UTown, which has no member there) and the client no longer shows them. Drop them from
      area_overrides.json / build_world.py or replace them with sourced facts.
- [ ] PGP Terminal kiosk: KartaView 1875950121 / 1857423529 (2022-23) show a small cream single-storey kiosk with a
      maroon door, windows and a "Prince George's Park" fascia sign under the canopy w1084192573 (now an open roof), plus
      a campus map board and bicycle racks (OSM bicycle_parking n12115085584, toilets n12257963138 access=private, which
      may be in the kiosk). No OSM way maps the kiosk: read its size and place off the two panoramas before drawing it.
- [ ] PGP Terminal ground: the canopy w1084192573 stands on grass in the game, but the panoramas show a paved concrete
      platform with yellow-black chevron bollards along the bus-aisle edge (w451984234). The bus parking north of it
      (OSM landuse=garages w877760977, three ISB buses parked in KartaView 1857423529, 2022-07) is drawn as lawn: it is
      asphalt with white bay lines and "BUS ONLY" painted at the aisle mouth. Pave both from the OSM outlines.
- [ ] PGP Terminal canopy form: the photos show a pitched white steel-truss roof on round white columns, ~3.5-4 m to the
      eaves (no scale read yet), and a separate blue-framed curved canopy over the covered steps w1084192574 east of it;
      the game draws a flat 3.2 m open roof. Measure from the panoramas (bus height for scale) before changing.
- [ ] SRC College Avenue West face from KartaView 1872629177 (2023-03-09, (-443.4, -837.3)): the photo shows white
      rendered walls, champagne standing-seam roofs curving down to a deep brown-soffit eave on dark steel struts, a
      curved ~3 m white upstand wall round the north-east corner over a services bay (louvres, steel doors, bike rack,
      hydrant) on a kerbed apron with chevron bollards, and a stair along the wall; the game draws beige stone blocks
      with rows of windows there (lectureBlocks). Measure the eave height and apron from the panorama (kerb / door
      heights for scale) and rebuild that face; also check the 2022 drives along w440048517 for the other end.
- [ ] Drop-off bay at grade: the SRC porch w1136122283 floor sits on its highest corner as a ~0.9 m plinth over the
      verge, but KartaView 1872629177 shows a road-level drive-in bay; this needs a flat ground cut (new ground_patches
      kind, or a landuse asphalt patch) between College Avenue West and the porch, and the lay-by outline (Esri z19 or
      the panorama) before the floor can drop.
- [ ] Interiors with a photo but no room yet (`docs/sources/interiors.md` has the links): LT4, LT6, LT7A and the Engineering
      Auditorium (Commons 2024; their doors are not known), Hon Sui Sen Memorial Library lobby (Business School walking
      tour), UTown Auditorium 1 and LT50 to LT53 (UCI venue PDFs). `campus/rooms/halls.ts` builds a lecture theatre from an
      outline, a back edge, a stage edge and doors; add a route to `tools/interiors.json` for each.
- [ ] Check the rooms that were open before against newer Commons photos: LT27 (2024), Block EA (2024), Yusof Ishak House
      canteen and cafe (2025), Central Library entrances (2024), museum (2015).
- [ ] Mapped ways still shut at a building: w1007616284 (UCC, stops at (-391.6, -531.7) and (-368.1, -574.3), no photo of the
      foyer), w876473740 (under the west end of the Central Library, 33.4 to 36.4 m, close under the library hall),
      w228622149 (Town Plaza, 86 m at 12.9 to 14.3 m). w1154436531 only clips two corners of LT13. Opened 2026-12-29 in
      `campus/rooms/passages.ts`: w438846905, w746945693, w1035571337 (the MD11 stretch), w438383146. w174886375 (NUH main building, 20 m
      at 20.1 m) meets a podium drawn 0.6 m above the path; fix the podium level first.
- [ ] BIZ1 atrium stops at the level 4 soffit (22.3 m) with light panels; the real one rises to a well in the roof. Open the
      upper floors above it once a photo or plan gives the well's outline.
- [ ] LTA shelter style at public stops: the coded stops on Kent Ridge Crescent / Lower Kent Ridge Road / Clementi
      Road still get the AS 5 slim shelter (or their mapped OSM roof). KartaView 1872658201 (IT, 2023) shows a
      grey curved-vault roof on dark posts; read each coded stop's shelter off its nearest 2022-23 panorama
      (`scripts/kartaview.py near`) before giving them a shared LTA style (some are NUS-built, e.g. LT 27's blue one).
- [ ] ISB plates at public stops: in KartaView 1872658201 / 1872659145 (2023) the LTA pole at IT and Opp YIH carries
      no orange NUS INTERNAL SHUTTLE BUS plate (the 2007 photo references/isb-stops/ref_02.jpg had them on the same
      pole), so ltaSign draws none and those stops no longer show their ISB routes. Find where the ISB plates are now
      (a second pole? the code plate's plain lower panel?) on closer photos and draw them.
- [ ] LTA pole plates, details to read off a closer photo: plate size (0.55 m wide is a guess scaled to the
      photos), which plate faces the road, what the code plate's plain lower panel and the services panel's small
      rows say, and whether Kent Ridge Terminal (16009, an end-of-line terminal) and the Clementi Road stops use the
      same pole (only IT and Opp YIH are seen).
- [ ] SRC drop-off door to the Flavours lobby: the dark double door at the east end of the College Avenue West bay
      (drawn in src.ts from KartaView 1872629177) sits ~2.3 m below SRC level 1; the residents' guides say "lift from
      SRC car park (orange lobby) to Level 1". Find whether that door is the orange lift lobby (KartaView 394169822,
      2019, at the porch, CDN gave HTTP 500 on 2026-12-29; or a photo from inside) and then join the porch to the
      Flavours lobby (ends u 80.5) with the real route (lift core, stair) instead of leaving them apart.
- [ ] SRC level-1 terrace behind the porch: the columns now stand on the 2.6 m L1 strip between the outline and the
      lecture block's road face, but the photo shows a recessed glazed lobby with planting behind them, while
      lectureBlocks still draws solid beige stone with slot windows there. Fold this into the "SRC College Avenue West
      face" item when it is done.
- [ ] Plaza slopes with no mapped steps (plaza_levels.json _audit): AS3 / LT 12-13 forecourt (-623, 190) falls 4.2 m over
      38 m, MD1-MD4 (475, 122) 4.9 m over 81 m, CL / AS8 forecourt (-438, 25) 8.3 m over 83 m (central.md describes stepped
      stairs and brick retaining walls there that OSM doesn't map). They drape on the DTM. Find photos (KartaView where a road
      passes, references/clb-forum) or survey levels and either map the terraces as module grades or confirm the ramps.
- [ ] Roads cut through buildings use a guessed 4.5 m headroom, plain side walls and a flat soffit wherever OSM has no
      `maxheight` and no photo shows the inside (`passage` in data/world.json, `bake/carve.ts`). Check the campus ones
      against KartaView: the Alumni House drop-off (-328, 350), S14 (396, -46), The Deck (-466, 216), T-Lab (-456, -352).
- [ ] The lane between the SRC corner and the Create Way ramp (-379, -808) is about 1 m wide at its mouth and two rails
      cross it. OSM w396880475 has it 5 m wide. The SRC outline or the ramp wall is out by a few metres.
- [ ] PGP Residences: aisles that OSM puts at layer -1 but which reach daylight still run into Blocks 5, 6 and 7
      (w1092511079 (597, 617), w1092511084 (566, 661), w1092511082 (592, 726), w1310455569 and w444145333 (407, 524)),
      and the south lane into its amenity blocks (w1092511083, w1092511085, w1092511087, (457, 685) to (568, 669)).
      Find the car park mouths in a photo. The basement loop itself is off the surface (`underground`).
- [ ] Engineering roads that end in walls: the turning circle w1316808635 (-630, -169) overlaps EW1 by 17 m (OSM drew it
      in 2024, so the building may have changed), and the corner of EW1A stands on w140087012 (-680, -331).
- [ ] NUH roads that run into the drawn buildings: Service Block (737, 128) 22 m, Main Building (651, 187) and (853, 189),
      Medical Centre (840, 372) and (860, 414), oral health centre (777, 40), Kent Ridge Wing (824, 322) and (824, 355).
      The Main Building and Kent Ridge Wing arrivals are covered drop-offs, so the modules need open ground floors.
- [ ] Other campus roads that still touch a wall: DSO and MD10 lane (557, 13) 10 m, Kent Ridge Hall Block D
      (-230, 573) 9 m, tennis court lane (-85, 817) 9 m, Guild House side (-425, 357), BIZ1 canopy (-253, 476) 4 m,
      Science Drive 4 at S3 (238, 111), Science library drive (554, -26), CeLS circle (535, 241), ISS drive (0, 526),
      Temasek Life Sciences (116, 258), Greenhouse (-6, 302), IT loop (-450, -94).
- [ ] Science Drive 2 has only about 3 m of headroom under the S5 and MD1 links at (402, 119). Buses use this road.
- [ ] Eusoff Hall porch (-694, 310): KartaView 1872833849 / 1872833601 show a pitched porch on white columns over the
      road. The model has a plain four-storey block there.
- [ ] The UTown flyover (College Link) has a gantry and a barrier in the 2023 photos and a white parapet with a rail on
      top. The model has a planted trough and no gantry.
- [ ] No traffic signals stand at Clementi Road / Kent Ridge Crescent or at Kent Ridge Road / PGP. The photos show them.
- [ ] Red-painted road surfaces near LT27, Central Library and AS5 are missing. They may need a new ground class in the
      shader (`bake/ground.ts` and `app/`).
- [ ] The ERC arrival circle (-420, -1007) is paved in setts with one tree in OSM and photos. The model has asphalt and lawn.
- [ ] Slopes above 30% on driven ways: w1166292704 (-291, -66) 45%, w146920389 (-272, -15) 35%, w465013273 (860, 414) 32%.
- [ ] Ways left as real tunnels: Science Park w789255812 and w11277088xx, w543411711, w1167289505, w745655698,
      w1317380250, w1311975810, w799230157 and condominium car parks. They are not drawn. No photo shows their mouths.
- [ ] Kent Ridge Road by the reservoir: KartaView 1872727161 (2023-03-09, from (298, 197)) shows a bare grass bank with
      only the white tank on it. The model shows a cream block with windows in front of the tank. Check its outline and height.
- [ ] COM3 car park mouth (-195, 227): the photo shows ivy hanging over the opening. Cutting the opening left a plain wall there.
- [ ] Two mapped walks that used to stop at a building now stop in the open: w852236774 at the west cheek of the Stephen
      Riady Centre stair (-477, -866), and w228622149, which reaches the Create Way wall at (-247, -763).
- [ ] The walk w1207742837 into S16 now stops at the side wall of the Science Drive 1 passage (449, -25). It needs a door.
- [ ] SRC east-tip stair treads: both flights span the same ~86 deg arc of the drum with no landing, so the lower flight
      (level 1 to 14.4 m) has ~0.5 m treads at mid-radius and the upper ~0.3 m. Find a photo or the plan's step count to
      confirm whether the lower flight starts further round (or has a landing) and whether the space under it is enclosed
      by the white wall seen at grade in references/utown-create-plaza/ref_04.jpg; spot utown-src-east-stair.
- [ ] Medical Drive footbridge w883108098 look: KartaView 393704498 / 393704526 (2019-03-12) show an enclosed span with
      a white barrel-vault roof and dark glazed sides (a stair climbs beside its south end), but the bake draws the
      generic open covered deck with railings. Draw it enclosed (bridges.ts or a campus/medicine module); the photos
      are distant and flat, so vault rise and glazing bays stay low confidence. Spot nuh-medical-drive-bridge.
- [ ] Ayer Rajah link bridge w159814824 look: KartaView 1854130073 (2022) shows a grey deck with long bougainvillea
      planter boxes on both parapets and a light metal roof on round posts, one round pier at the east side; the bake
      draws the generic covered deck. Add planters / roof form if that look is worth it outside campus (low priority).
- [ ] SBV flyover deck form: KartaView 1872762233 / 1875485929 (2023, collector w479305360 under both decks) show
      wide decks with a ribbed soffit (closely spaced transverse beams / girders) on rows of round twin columns with
      crossheads, and a second deck curving off behind; the bake draws a smooth box girder on single piers far apart
      (spots sbv-collector-under(-se)). Give LTA road flyovers the beam-and-column look where photos show it.
- [ ] Bank beside the AYE collector under the SBV flyover: the same photos show a steep grassed bank with trees and a
      guardrail rising ~4-6 m on the collector's south-west side (low confidence, no level); the game has flat lawn
      there (aye-sbv-cutting's 5 m side blend). Check against more panoramas along w479305358 / w479305360 and add a
      ground patch if the bank's top can be placed.
- [ ] AYE eastbound under the SBV flyover vs KartaView 1856588601 (2022-08-02, spot aye-sbv-eastbound): the photo shows a
      grassed bank on the south-west side rising to the flyover's west abutment and the deck low and close over the
      carriageway on piers in the median and verge; the game shows a grey retaining wall on that side, flat lawn in front of
      it and the deck reading thin and far. Check the bank top and abutment against more panoramas (1856981497,
      1857668473 westbound) before adding a ground patch; also compare the deck soffit height seen from the AYE.
- [ ] Single-lane one-way widths, part 2: Rochester Park (20 ways: w146668473-5, w547147261/2, w744980416, w744980884,
      w744982185, w744983479-84, w744984119-24), Dover Close East
      (w168242583, w449399358, w597147086/7), Ghim Moh Link (w314681144, w541941136, w746955001/2, w1557791351), Vista
      Exchange Green w581579791, Science Park Road w54518331 and unnamed w688475482 are still at 4.5 m. KartaView has
      2022-07-01 (1856594601, 1856643289, 1856599833) and 2022-09-07 (1857568153) panoramas there, from other drives:
      first check that camera's height (triangulate a pole base across two frames from the GPS spacing in the
      api.kartaview.org/1.0/sequence/photo-list/ POST list, or a
      kerb lane on a nearby arterial), then read each road with `scripts/kartaview.py ruler PHOTO OUT H`.
- [ ] Sandwich Road verges: KartaView 2023-03-09 (1872615241 ... 1872616281) shows asphalt meeting grass almost flush
      (no raised kerb), a ~1-2 m grass verge, then an open concrete U-drain on both sides for most of its length; the
      model draws raised kerbs with gratings (spot sandwich-road). Check how other campus residential lanes with this
      edge are drawn, and give Sandwich Road the flush edge + open drain if the bake has one.
- [ ] ISB bus bays: LT 13, BIZ 2, TCOMS, Opp HSSML, S12, Kent Ridge MRT, Opp Kent Ridge MRT and Tentera Diraja Mosque
      (isb_network.json busBox style "bay", KartaView frames cited there) sit in concrete-surfaced lay-bys set off by a
      dashed white edge line, with a yellow band at the kerb by the shelter; the game draws a straight kerb, asphalt and
      no marking there. Read each lay-by's length, depth and taper with `scripts/kartaview.py plan` / `ruler` and add the
      concrete surface + dashed edge (and the kerb indent, if the panoramas show one) through the bake.
- [ ] Bus-stop marking survey, part 2: LT 27, Yusof Ishak House, Central Library,
      University Health Centre, Opp University Hall, Blk S17, NUS Museum, Opp NUSS, The Japanese Primary School (and
      PGP terminal) still get the default plain BUS1 box. The nearest-panorama crops of the first pass missed the stop
      or were ambiguous (Museum / UHC look like concrete lay-bys, Central Library shows a grey strip with yellow
      hatching): pick frames facing the shelter (yaw 90 / -90 ruler) and set busBox per stop.
- [ ] AS 5 shelter position: KartaView GPS puts the shelter ~10-15 m east of the OSM stop node n1738410355 (2023-03-09
      drive, whose frames agree with the Computing Drive kerb return) and a 2019 drive ~5 m east. Check against a fixed
      landmark in the same frames (the foot of steps w849670879 at (-570, 332), the Computing Drive junction, the NUSS
      sign) and move the shelter, pad, drain, gratings and cover together if the offset holds.
- [ ] U stair w459364016 rise and foot: it still draws from DTM ends (19.98 -> 19.70, six shallow treads) under the new
      flight w546382550 (26.1 -> ~20 m); KartaView 1872648777 shows its curved rails well below the road and the
      service drive under the TCT Wing (w526617890, passage 4.5 m) beyond it. Find a frame from that drive (no
      KartaView drive covers it; try Commons / Mapillary) to read how far the U falls and where its foot meets the
      drive, then set its end levels.
- [ ] TCT Wing SSW (hillside) face: uhall.ts draws the whole face on the OSM line, which KartaView 1872648777 puts
      ~4.4 m outside the wall at the west corner (the stair runs between). Check the rest of the face (frames
      1872648745, 1872648809 along Kent Ridge Crescent) and move it back if the offset holds along its length.
- [ ] Kent Ridge Drive north kerb, AS 5 strip details from the 2023 KartaView drive (1875587145, 1875587065): a sloped
      dropped-kerb ramp in the black-and-white kerb a few metres west of the foot of steps w849670879, and an
      inspection-chamber cover in the brick strip every ~10-15 m along its whole length (only AS 5's photographed
      cover is drawn). Read stations off `scripts/kartaview.py plan` and add them (isb_network.json footpath.drains).
- [ ] Zebra crossing on the North Buona Vista Road slip w168241645 at footway w1573408874 (node (999.58, -352.19)):
      KartaView 1856641321 / 1856641369 (2022-07-01) show white zebra stripes across the slip there and the model
      draws none (the footway just meets the kerb). Check why bake/streets/markings.ts skips it (OSM tags of
      w1573408874 / its crossing node are not in scripts/data/osm_roads.json) and draw it from the photo.
- [ ] Remaining tight slip-lane fillets (apply_link_fillets outer-edge radius, 2026-12-31): w315702587 ~R 9 m,
      w314353946 ~R 10 m, w140083251 ~R 10 m, w34879186 / w315702588 ~R 12 m, against RT-COP's R 15-30 m. Check each
      against KartaView (`scripts/kartaview.py near`) as for w168241645 and redraw with road_overrides.json pts where
      the photos show a wider curve; some may be real tight corners.
- [ ] (blocked: photo of the Medical Drive footbridge w883108098 north landing, NUH side; no 2022-23 KartaView panorama
      within 40 m of (716, 400), only 2019 flat photos of the service road) Deck height of w883108098 and so the rise of
      dogleg w1561302418: both rest on decks.ts's 4.5 m campus clearance over the DTM Medical Drive (~29.2 m), which
      leaves ~6.8 m over the landing ground (~27.3 m) and very steep flights (0.17 m risers on ~0.25 m goings). Read
      the deck or the flights' riser count off a photo and set it (road_overrides deckLevel, or osm_steps step_count).
- [ ] Bridge w1561302422 (covered, layer 1, Kent Ridge Wing level-1 entrance n14206033735 at (742.5, 385.3) -> (727.6,
      385.3)) ends 4.9 m above the ground where it meets level-0 linkway w1561302421 (check-streets "END AT BUILDING
      w1561302422 ... 728,385 4.93 m"). OSM makes w1561302421 its level continuation, and KartaView 393704518-550
      (2019-03-12) show the parking aisle w728069003 under it falling steeply between a retaining wall and the wing, so
      the road likely runs in a cutting the 23 m DTM misses (DTM 29.9 -> 25.9 m over 20 m). Sink the aisle (ground patch
      or deckLevel on the bridge at the linkway's grade) once a photo or level fixes how deep; check w1561302435 too.
- [ ] `node tools/check-walk.ts` fails two UTown cases on main (seen 2026-12-31, before this run's change too):
      "fly-to-walk above ERC lands on roof" lands at y 15.3 at (-370.2, -1010.1) and "fly-to-walk inside solid building"
      no longer finds the core at (-360, -996). Likely from the UTown Core rebuild (2015930): check whether the ERC
      footprint / roof moved and update the test points or the module.
