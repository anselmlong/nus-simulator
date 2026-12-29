# Design

The campus is the interface. Controls stay at the edges and there are as few as possible.

## Screen

- The 3D view fills the window.
- Top left: a button naming the current area. It opens the list of areas, and picking one takes you there.
- Bottom right: a Walk and Fly switch, with a button beside it that switches between third and first person while walking.
- Top right: a frame-rate readout, only when the address has `?fps`.
- Phones: the left half of the screen moves, the right half looks, and a Jump button appears above the mode switch in Walk mode. The thumbstick is drawn only while a thumb is on it.
- Under the online count, left of the sound button: the campus cat map, which fills the window. The map runs north up, with the list of animals on the left, or below it on phones. A filled pin has been met.
- Under the area picker, only while somebody's favour or a cat from the map is being looked for: its name, distance and an arrow. It stands in for the passport's pointer, so there is never more than one.
- Bottom centre, only during a conversation: a box with the speaker's name and one line. It never takes the keyboard or the mouse.
- Loading and failure messages sit in the middle of the screen. A failure the visitor can fix by trying again has a Retry button.
- Driving a bus: a panel at the top centre (second row on phones) with an arrow to the next stop, its name, the distance, the speed and a comfort bar. Points and what passengers say appear under it for a few seconds, and the shift result stays until it is answered. Phones get Horn and Brake buttons above the mode switch.

Only those and the toys below are drawn over the campus. The address bar holds the area, mode, position and direction, so any view can be shared by copying the link.

## Colour

Defined in `app/ui.css`.

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#0b0a10` | Buttons and messages |
| `--surface` | `#0e0c15` | Area list |
| `--surface-hover` | `#1b1828` | Hover and current row |
| `--ink` | `#f7ebd9` | Text |
| `--ink-muted` | `#bfb2a2` | The hint |
| `--accent` | `#ff6b35` | The active mode, the current area, Retry and focus rings |
| `--border` | `rgba(247, 235, 217, 0.2)` | Edges against the 3D view |

Plates are opaque. There is no blur, glow or gradient.

## Type and shape

- The system font at 14 px, weight 500. No web fonts are downloaded.
- Corners are 3 px. Controls are at least 44 px high.
- Icons are inline SVG with square ends.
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

- Second row of the top edge, left: one button that names the next place, cat or lesson, with an arrow and a distance. It opens the passport. It is orange only while the first minute is being taught.
- Second row, right: sound on or off, and a small menu of Wave, Dance, Sit and Chope.
- A find or a stunt lands as a cream rubber stamp a quarter of the way down the screen, for one and a half to two and a half seconds. It is the one thing allowed to scale and tilt, and only when the visitor has not asked for reduced motion.
- `Toys.setDriving(true)` hides all of it except the sound button; stamps then arrive as plain messages. Messages sit below the second row on phones.
- Food carts carry a giant cup and a giant bowl in place of a sign, because no sign is invented.
- Words are short, warm and Singlish.
- Sound starts with the first tap or key, stops with the tab, and stays quieter than speech. `M` turns it off for good.
