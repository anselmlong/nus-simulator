# Design

The campus is the interface. Controls stay at the edges and there are as few as possible.

## Screen

- The 3D view fills the window.
- Top left: one white panel. Its first row names the current area and opens the list of areas. Its second row is the next place, cat, lesson or favour, with an arrow and a distance, and opens the passport. There is never more than one pointer.
- Bottom right: one dock of icon buttons, for bike, camera, fly, chat, cat map, waves and sound. The active one is filled with ink. Names show on hover.
- Phones show only the place panel, two sticks, Jump and one menu button. The left stick moves and the right stick looks; a drag anywhere else on the right half looks too. Fly swaps Jump for Up and Down. The menu holds bike, camera, fly, chat, map, waves and sound, each with its name.
- Bottom centre: the one thing you can do here, with its key. During a conversation a box above it holds the speaker's name and one line. It never takes the keyboard or the mouse.
- The chat panel opens over the dock and holds the online count, your name and the message box.
- The cat map fills the window, north up, with the list of animals on the left, or below it on phones. A filled pin has been met.
- Driving a bus: the panel turns into the next stop, with an arrow, the distance, the speed and a comfort bar. Points and what passengers say appear at the top centre for a few seconds, and the shift result stays until it is answered. Phones get Horn and Brake.
- Loading and failure messages sit in the middle of the screen. A failure the visitor can fix by trying again has a Retry button.
- Top right: a frame-rate readout, only when the address has `?fps`.

Only those and the stamps below are drawn over the campus. The address bar holds the area, mode, position and direction, so any view can be shared by copying the link.

## Colour

Defined in `app/ui.css`.

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#ffffff` | Every card and button |
| `--surface-hover` | `#f0f2f5` | Hover, current row, text boxes |
| `--ink` | `#1d2433` | Text, icons, the active button |
| `--ink-muted` | `#5a6577` | Second lines and counts |
| `--accent` | `#d4440c` | Where you are, where to go next, the one main button, focus rings |
| `--shadow` | `0 2px 10px rgba(0, 0, 0, 0.18)` | Edges against the 3D view |

Cards are opaque and have no borders. There is no blur, glow or gradient.

## Type and shape

- The system font at 15 px, weight 500. No web fonts are downloaded.
- Cards have 16 px corners and what is inside them 10 px. Controls are at least 44 px high.
- Icons are inline SVG line drawings in one weight with round ends.
- Motion is limited to opacity fades of 0.25 s.

## Keyboard and screen readers

- The area list opens with Enter or the down arrow, moves with the arrow keys, Home and End, and closes with Escape.
- The current area is marked with `aria-current` and the active mode with `aria-pressed`.
- Focus is always visible.

## The campus

- Clear daytime light with one sun, sky light and a light haze in the distance.
- Colours come from photos of each building, or from the dossier in `docs/sources/` that names the source. Surfaces nobody has a photo for use a plain neutral material.
- Signs copy the real wording. No sign is invented.
- Distant buildings lose detail before they lose shape, so the skyline stays the same from any distance.
- Shared materials and textures are listed in `shared/materials.ts`. `docs/BUILDING.md` explains how to use them.

## Toys

- A find or a stunt lands as a white card a quarter of the way down the screen, for one and a half to two and a half seconds. It is the one thing allowed to scale and tilt, and only when the visitor has not asked for reduced motion.
- `Toys.setDriving(true)` hides the passport and waves; stamps then arrive as plain messages.
- Food carts carry a giant cup and a giant bowl in place of a sign, because no sign is invented.
- Words are short, warm and Singlish.
- Sound starts with the first tap or key, stops with the tab, and stays quieter than speech. `M` turns it off for good.
