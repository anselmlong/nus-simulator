# NUS Simulator — Design System (`DESIGN.md`)

Recorded from the live production build at `https://nus.anselmlong.com` (seed key `599b790d`).

## Visual World: GTA VI × Singapore Kent Ridge
- **Thesis:** Replace centered frosted-glass campus clones with a Rockstar/GTA VI–inspired tropical chapter interface where the sunlit 1:1 3D OpenStreetMap campus fills the viewport and opaque humid-night matte plates with tropical sunset coral-orange and dusk pink accents carry orientation, telemetry, and missions.
- **Anti-patterns refused:** Zero `backdrop-filter: blur` glass decoration, zero Unicode emoji icons, zero eyebrow/kicker labels above headings, zero gradient text, zero puffy `999px` pill blobs, zero `>1px` colored left/right card borders, zero raster satellite ground textures.

## Color Tokens (`src/ui/styles.css`)
- **Grounds & Surfaces:**
  - `--bg: #0B0A10` (primary opaque humid-night charcoal plate)
  - `--surface: #0E0C15` (drawer & pause modal ground)
  - `--surface-elevated: #13111C` / `#1B1828` (interactive controls, inputs, hover states)
- **Foreground & Text:**
  - `--ink: #F7EBD9` (warm equatorial sand primary text)
  - `--ink-secondary: #BFB2A2` (warm-tinted secondary copy, ≥ 4.5:1 on `#0B0A10`)
  - `--ink-muted: #8C8074` (subordinate captions and separators)
- **Accents:**
  - `--accent: #FF6B35` (tropical sunset coral-orange primary CTA, active tab rule, keycaps, radar chevron; dark `#0B0A10` ink on fill for ~6.55:1 contrast)
  - `--dusk: #F45B93` (GTA VI Vice dusk pink secondary horizon accent rule)
  - `--teal: #2DD4BF` (live online indicator & active status dot)
- **Borders:** `--border: rgba(247, 235, 217, 0.14)`, `--border-strong: rgba(247, 235, 217, 0.28)`

## Typography
- **Display:** `Barlow Condensed` (700, 800, 800 italic) — uppercase, tight `-0.01em` tracking for `NUS SIMULATOR` title block, GTA zone-entry stamps, and drawer/modal headings.
- **UI / Body:** `Archivo` (400, 500, 600, 700) — crisp neo-grotesk for buttons, labels, subtitles, and chat.
- **Telemetry / Data:** `JetBrains Mono` (400, 500, 600) with `font-variant-numeric: tabular-nums` strictly for live SGT clock, Canteen Hop stopwatch, online counts, FPS, ISB route codes (`D1`, `D2`, `A1`, `A2`), and keycaps.

## Iconography, Geometry & Motion
- **Icons:** Authored inline `16×16` / `18×18` SVGs (`stroke="currentColor"`, `stroke-width="1.85"`, `stroke-linecap="square"`, `stroke-linejoin="miter"`).
- **Corners & Elevation:** Sharp `2px–4px` architectural radii; soft offset dark shadows (`0 12px 32px rgba(0, 0, 0, 0.5)`) with no zero-offset neon halos.
- **Browser Surfaces:** Custom `::selection` (`#FF6B35` / `#0B0A10`), `caret-color: #FF6B35`, dark themed scrollbars, and `2px solid #FF6B35` `focus-visible` outlines.
- **Motion:** Compositor-only `transform` and `opacity` transitions (exponential ease-out); zero layout-thrashing property animations.
