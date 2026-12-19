# The Checkmate Portfolio — interactive 3D chessboard site

A stand-alone reconstruction of the interactive chessboard portfolio experience
(reference: manikandanportfolio.squarespace.com). Eight procedurally generated
chess pieces stand on a dithered halftone board. Each piece is a door: push it
over and a panel opens; scroll to walk the whole set along an endless path
through a pool of light.

## Run it

Any static server works (ES modules need `http://`, not `file://`):

```bash
python3 -m http.server 4173 --bind 127.0.0.1
# open http://127.0.0.1:4173
```

`.claude/launch.json` already points the preview pane at port 4173.

### Double-click version (no server)

`棋盘作品集-双击打开.html` is the same site bundled into one self-contained file:
CSS, Three.js r180, the script and every image (rabbit illustration, four project
screenshots, portrait) are inlined, so it opens straight from the file system —
double-click it and the browser runs it without a local server or internet.
It is generated from the normal source files by
`python3 _ref/tools/build_standalone.py`; re-run that after editing
`js/main.js`, `css/style.css` or the plates. (Editing files in `js/`, `css/`,
`assets/` does not change the single-file build until you rebuild it.)

## Files

| Path | What it is |
|---|---|
| `index.html` | Page shell: `#checkmate` region, panel, image-viewer dialog, footer dial |
| `棋盘作品集-双击打开.html` | Self-contained single-file build — double-click to open with no server |
| `css/style.css` | Full visual system: layout, projected labels, palm cursor, panel, dialog, responsive rules |
| `js/main.js` | The whole experience: content data, scene, shaders, physics, input, accessibility |
| `vendor/three.module.js`, `vendor/three.core.js` | Three.js r180, vendored for offline use (CDN fallback built in) |
| `assets/plates/work-*.jpg` | Screenshots of the four real project sites (Wizard of Oz, Travel Atlas, Enchanted Frequency, White Silence) |
| `assets/plates/about-rabbit.jpg` | Rabbit illustration used as the About me portrait |
| `assets/plates/*.svg` | Placeholder artwork still in use (portrait, 6 photographs) |
| `assets/rabbit-reference.jpg`, `assets/rabbit.png` | Supplied rabbit illustration and its cut-out halftone-ready copy |
| `assets/cv.pdf` | Placeholder résumé PDF |
| `_shots/` | Verification screenshots taken during the build |
| `_ref/` | Research notes and the reference site's technical teardown |

## Editing your content

Everything editable lives at the top of `js/main.js`:

- `WORKS` — the four real projects. Each entry feeds two places: a card inside
  the Queen's **Selected works** overview, and a full project page opened when
  its own piece is knocked over (`projectPage`). Fields: `key` (also names the
  plate `assets/plates/work-<key>.jpg`), `name` (piece label), `title` (full
  title line), `kind`, `url` (live site, opens in a new tab), `lead` (two
  paragraphs), `stats` (three [value, label] pairs), `context`.
- **Piece → project map** (edit `name` in `LAYOUT` and swap the `projectPage(...)`
  calls in `SECTIONS` to change it):
  Queen *Selected works* → overview of all four · Knight **Travel Atlas**
  `https://faye538.github.io/-faye-travel-atlas/` · Bishop **Enchanted Frequency**
  `https://faye538.github.io/THE-ENCHANTED-FREQUENCY/` · Rook (right) **White
  Silence** `https://faye538.github.io/ye.White-silence/` · Pawn **Wizard of Oz**
  `https://faye538.github.io/` · King *About me*, Rook *Achievements* and Pawn
  *Contact* keep placeholder copy.
- `SECTIONS` — the HTML body for each of the eight pieces, in this order:
  `About me`, `Selected works`, `Travel Atlas`, `Enchanted Frequency`,
  `White Silence`, `Wizard of Oz`, `Achievements`, `Contact`.
- Plates: `assets/plates/work-*.jpg` (project screenshots), `about-rabbit.jpg`
  (About me portrait).
- Replace `assets/cv.pdf` with your real résumé.
- The eight piece labels are in `LAYOUT`; `name` is the visible label, `kind`
  is the aria description, `glide` is the movement temperament
  (`minGap`/`maxGap` cooldown in ms, `maxDist` 1–2 squares, `notice` lean
  chance, `skittish` sidestep chance).

The hidden `.textview` is built from the same data, so editing once updates
both the 3D panels and the accessible / no-WebGL fallback.

## How it behaves

- **Push a piece over** — click / tap it, or hold and drag downward. Drag
  sideways while pushing to choose the fall direction; flick quickly to throw
  it. Drag the fallen piece upward to lift it back.
- **Walk the board** — mouse wheel / trackpad, drag the small diamond dial at
  the bottom, or (on touch) drag the board. The set loops every 14 rows.
- **Keyboard** — arrow keys move the rabbit (see below); Tab moves focus
  between pieces, Enter or Space pushes the selected piece, PageUp / PageDown
  walk one row, Home returns to the start, Esc lifts the piece back (or closes
  the image viewer).
- **Deep links** — `#/selected-works`, `#/travel-atlas`,
  `#/enchanted-frequency`, `#/white-silence`, `#/wizard-of-oz`,
  `#/achievements`, `#/contact` open the matching piece on load.

## Living board: rabbit & gliding pieces

- **Rabbit (arrow keys)** — starts on the bottom-left tile of the lit board. Each
  press hops exactly one tile: `↑` up-right, `→` down-right, `↓` down-left,
  `←` up-left (the board's diamonds are rotated 45°, so those are the four
  edge-adjacent tiles). Presses during a hop are buffered in a single slot and
  fire on landing, so fast tapping never overlaps or teleports. Hitting the
  board edge gives a small bump-in-place; hopping toward a piece knocks it
  over exactly like a click (same fall animation, same panel). While the piece
  is airborne it faces its travel direction (mirrored illustration), squashes
  before take-off, stretches in the air and rebounds on landing. Knock the
  Knight, Bishop, right-hand Rook or Wizard-of-Oz Pawn to open its project
  page (screenshot, blurb, field notes, live-site link); knock the Queen for
  the Selected works overview.
- **Autonomous piece glides (chess-like)** — the centre King (About me) is the
  anchor and never moves. The other seven pieces never jump: they glide along
  a single board axis like a chess piece moving forward or backward — `+i`/`+j`
  carries a piece toward the viewer (forward), `−i`/`−j` carries it away
  (backward), one or two squares, straight through an empty tile. The glide is
  deliberately **heavy and slow** — about 1.9 s for one square and 2.3 s for
  two: an ease-in-out-quart traverse with a slight pull-back before heaving
  forward, a counter-lean while braking, and a settling thud on arrival. The
  piece stays on the tiles the whole way (no arc, contact shadow stays
  grounded). `piece.jump` in `js/main.js` is the active-glide record
  (`kind: 'slide'`, with a `legs` list).
- **Homecoming (every ~30 s)** — whatever route the pieces took, every 30 s
  (`HOME_CYCLE`) the whole set is called back: each piece that is away from
  its starting square glides home along the board axes (i-leg first, then the
  j-leg) at the same heavy pace, all at once, while pieces already home stay
  put; pieces that are already home simply wait for the next wave. If the
  rabbit is standing on (or hopping onto) a needed home square the wave waits
  until it leaves. `piece.jump.kind === 'home'`; the starting squares live in
  `piece.home` (`gridToTile(spec.grid)`).
- **Rhythm & spacing** — one event every **7–10 s**, moving **1 or 2 pieces**
  (about 72% single, 28% pair). Every landing square must keep at least one
  clear tile (Chebyshev distance ≥ 2) from every other piece — including the
  square a gliding neighbour is heading for — so the board never clumps. A
  landing may not be the rabbit's tile, and a two-square glide reserves the
  tile it crosses so the rabbit bumps instead of stepping into its path.
  Pieces may still drift beyond the lit 8×8 area into the dim board, where
  they dissolve into dots, and wander back toward the lamp. When the rabbit
  lands next to a piece, that piece may tilt to notice it, or (if shy) slip
  one square away along an axis (only when a legal, well-spaced tile exists);
  that nervous sidestep is quicker (~0.8 s) than a full glide. Reactions are
  muted while a homecoming wave is running, and the next glide is scheduled
  7–10 s after the wave ends.
- **Independence** — rabbit hops and piece glides are separate state machines
  with separate clocks and pose channels (see `js/main.js`, "living board"
  section). They share only the occupancy table and run concurrently.
- **Limits** — opening a panel (by click or by rabbit) pauses the scheduler
  and rabbit input until the piece is lifted back. The very narrow portrait
  `compact` layout keeps the board static. `prefers-reduced-motion` disables
  autonomous glides and makes the rabbit step without an arc. Hidden tabs
  pause the animation clock and the scheduler re-arms on return (next glide
  7–10 s later; the homecoming cycle restarts too).
- **Rabbit artwork** — `assets/rabbit-reference.jpg` is the supplied
  illustration; `assets/rabbit.png` is its cut-out, tone-curved copy used in
  the scene (printed through the same 8×8 dither pass as everything else);
  `assets/plates/about-rabbit.jpg` is the same illustration shown as the
  **About me** portrait (click it to open it large). The About me panel is the
  first `SECTIONS` entry: rabbit portrait card, name and roles, three intro
  paragraphs, a "Currently curious about" pill list, a pull-quote and three
  Field notes metrics — all styled by the `#checkmate .about-*` rules in
  `css/style.css`.
- **Inspection hook** — `#checkmate.__living` exposes `{ living, rabbit,
  pieces, occupancy, sqKey, fireJumpEvent, startRabbitHop, planSlide,
  startSlide, planSidestep, startHomecoming }` for automated checks; `living`
  carries `homecoming` and `nextHomeAt`.

## Technical notes

- One native ES module; no build step, no framework, no external assets besides
  Three.js.
- Two-pass rendering: the scene draws with real PCF soft shadows into a
  nearest-filtered low-resolution target, then a full-screen shader prints it
  as a 2-colour 8×8 Bayer ordered-dither halftone locked to screen pixels.
- Pieces are lathe-turned from 2D profiles; the knight is a hand-built loft,
  the bishop's mitre is cut in the fragment shader.
- Tilting is a hand-modelled pivot fall around the base rim: precomputed
  support tables keep every silhouette resting exactly on the floor.
- Scrolling moves the pieces and checker together under a fixed light pool;
  pieces dissolve at its edge with a 4×4 screen-space dither.
- Labels and hit targets are real DOM buttons repositioned every frame from
  the projected mesh bounds.
- If WebGL or Three.js fails, the page degrades to the plain text portfolio
  with a retry button; `prefers-reduced-motion` and forced-colors are honoured.
