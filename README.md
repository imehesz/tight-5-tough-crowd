# Tight 5: Tough Crowd

A turn-based comedy-booking card game. You and **The House** race to book a
"Tight 5" — 5 comedian points on your stage — at a randomly drawn Jacksonville
venue that bends the rules all night.

Built with **Phaser 3** + **Vite**. Runs in the browser; no build step needed to
play in development.

---

## Running it

```bash
npm install
npm run dev        # http://localhost:5180
npm run build      # static bundle in dist/
```

Handy dev flag: `http://localhost:5180/?skipvenue` jumps straight into a match,
skipping both the menu and the venue reveal.

**Version:** the menu footer reads `A Tight 5 Game - v.0.1.YYYYMMDDHHmm`. The
stamp is the local time the bundle was compiled, written to `public/version.txt`
by `tools/stamp_version.js`, which the `predev` and `prebuild` npm hooks run
automatically — so a shipped build carries one fixed number. The file is
generated, so it is gitignored; the menu falls back to `0.1.dev` if it is absent.
Bump the `BASE` constant in that script when 0.1 stops being true.

**Screens:** `Boot` loads the shared assets, then `Menu` offers **PLAY /
SETTINGS / ABOUT**. PLAY runs `MatchLoad`, which drafts the match and fetches
only that deck's portraits, then `Venue` (the reveal) and `Game`. `GameOver`
offers PLAY AGAIN (a fresh match) or MAIN MENU. Settings is a placeholder --
match tuning still lives in `config.json`.

---

## How the game plays

**Win condition:** first to `win_points` (default 5) points on stage. Checked
after *every* board change, not just at end of turn — removing a Downgrade can
win you the game instantly.

**Turn:** `DRAW` (1 card) → `ACTION` (play 1 card) → `END` (discard to 7, pass).
An `INTERRUPT` window opens whenever a card is played and the other player is
holding a BOMB!

**Card types**

| Type | What it does |
|---|---|
| **Comedian** | Booked on your stage. Carries tags (Clean / Edgy / Musical / Prop) and is worth points. |
| **Upgrade** | Attaches to your own comedian: bonus points, tag changes, or Downgrade immunity. |
| **Downgrade** | Attaches to one of The House's comedians to drag their score down. |
| **Action** | One-shot effect: bump a comedian, strip an attachment, draw, force a discard. |
| **BOMB!** | Playable on *anyone's* turn. Cancels the card being played outright. |

**The venue** is drawn once at the start of the match and stays put for the
whole game (there is no Venue card type in the deck). Each one rewrites scoring
or targeting — Rain Dogs makes Edgy acts worth 2, FBHQ makes Clean acts
untouchable, Waffle House doubles every Downgrade — so the same hand plays very
differently room to room.

**Interrupts** resolve one deep: a BOMB! cannot itself be BOMB'd.

### Playing a card

There is no drag-and-drop. Every play uses the same flow, driven by the button
column on the right:

1. **Tap a card** in your hand -- it lifts and the rest of the hand dims.
2. **Pick a target** if the card needs one. Legal targets pulse cyan and the one
   you pick turns gold; until then the button reads *PICK A TARGET* and is
   disabled.
3. **Hit PLAY CARD.**

Tapping the selected card again, hitting CANCEL, or pressing ESC backs out.
Comedians and draw effects need no target, so they are playable as soon as they
are selected.

---

## Editing the game without touching code

Everything lives in `public/data/` as plain JSON and is fetched at runtime, so
edits show up on reload — no rebuild.

| File | What's in it |
|---|---|
| `comedians.json` | All 97 JAX comedians, their portraits, tags, and point values. |
| `cards.json` | Every Upgrade / Downgrade / Action / BOMB!, with `copies` per match. |
| `venues.json` | The 8 venues and their mechanical `effects`. |
| `config.json` | Win points, hand size/limit, deck size, BOMB! timer, AI think time. |

### ⚠️ The comedian tags are randomly assigned

`comedians.json` was bootstrapped by `tools/gen_comedians.py`, which assigned
Clean / Edgy / Musical / Prop **at random**. They are a placeholder so the venue
bonuses have something to bite on — they are not anybody's real act. Edit the
`tags` array on each comedian to fix them:

```json
{ "id": "alec-jones", "name": "Alec Jones",
  "head": "assets/heads/alec-jones.png",
  "tags": ["Edgy", "Prop"], "points": 1 }
```

Bump `points` to 2 to make someone a headliner. Do **not** re-run
`gen_comedians.py` after editing — it overwrites the whole file.

---

## Project layout

```
src/game/      pure rules engine -- no Phaser, unit-testable
  rules.js       scoring, effective tags, targeting legality
  deck.js        deck drafting + shuffle
  engine.js      turn state machine, card resolution, events
  ai.js          the greedy opponent
src/scenes/    Boot -> Menu -> MatchLoad -> Venue reveal -> Game -> Game over
               plus Settings and About off the menu
src/ui/        CardView (renders every card), shared widgets, theme constants
public/data/   the JSON above
public/assets/ comedian portraits + generated card art
tools/         data bootstrap + art generation/processing
```

The rules engine is deliberately Phaser-free: `test/sim.js` plays hundreds of
AI-vs-AI matches headlessly to catch rule stalls and balance drift.

---

## Tests

```bash
npm test                     # headless AI-vs-AI soak, 300 matches, no browser
npm run test:ui              # the browser tests below, in order
```

| Test | What it proves |
|---|---|
| `test/sim.js` | 300 AI-vs-AI matches finish with no stalls, crashes or deck-outs; prints pace per venue. |
| `test/ui-smoke.mjs` | The real game boots, a card selects and plays, the AI answers. |
| `test/ui-play.mjs` | The PLAY CARD flow: select, pick a target when needed, confirm. |
| `test/ui-controls.mjs` | Every non-gameplay control: menu, Settings/About and their BACK, venue start, END TURN, both game-over buttons. |
| `test/ui-interrupt.mjs` | Stacks a BOMB!, forces the interrupt window, and confirms the play is cancelled. |
| `test/ui-playthrough.mjs` | Drives a whole match through the UI to a winner. |

The browser tests need `npm run dev` already running, and use the system
Chromium at `/usr/bin/chromium-browser`.

**Note:** don't edit files while a browser test runs — Vite's HMR reloads the
page mid-test and the run dies.

### Two Phaser input gotchas baked into this code

Both cost real debugging time; don't undo them by accident.

1. **Never animate an interactive object's own position.** Phaser's hit testing
   desyncs and the object silently stops receiving clicks. `CardView` keeps its
   artwork in an inner container and animates *that* (`setLift`), so the card's
   hit area never moves.
2. **All board clicks go through one scene-level handler** (`onPointerDown`).
   Phaser never delivers pointer events to the stage `CardView`s at all, and its
   scene-level `pointerdown` fires *before* per-object handlers -- mixing the two
   makes the handler act on a stale selection, which breaks every play after the
   first. One handler reading live state avoids both traps. Plain shapes (the
   attachment pips, the buttons) do receive events normally.

---

## Type

The whole UI is set in **Press Start 2P**, self-hosted from
`public/assets/fonts/` (12KB latin subset) so there is no runtime dependency on
Google's CDN.

Two things to know before touching any text:

1. **Canvas does not wait for webfonts.** If Phaser boots first, every label is
   measured and drawn in the fallback and never re-renders. `src/main.js` awaits
   `document.fonts.load()` before constructing the game — keep that.
2. **It is monospace at ~1em per glyph**, roughly twice the average width of a
   proportional UI font. A string of N characters is about `N x fontSize` wide,
   so budget width by character count, not by eye. It also ships a single 400
   weight: synthesized bold/italic smears the pixel grid, so emphasis is done
   with colour and size instead. Card rules text is deliberately terse for this
   reason, and tag chips compute their own font size from the character count so
   a double-tagged act still fits the frame.

---

## Art

Comedian portraits are the 200×200 head sprites from **Tight 5 FIGHT!**
(`src/open-mic-night/games/tight5/assets/heads`), copied into
`public/assets/heads`.

Everything else — card frame, card back, type badges, venue plates, board
background — was generated with Higgsfield:

```bash
./tools/gen_art.sh          # generates into art_raw/ (skips what exists)
python3 tools/process_art.py # crops, resizes, converts -> public/assets/art
```

`process_art.py` does two non-obvious things:

- The generated **card frame** comes back with a *solid* panel in the middle, so
  it flood-fills that panel to transparent to make a window for the portrait
  underneath. The panel's position is recorded as fractions in
  `src/ui/theme.js` (`FRAME`) — regenerate the frame and those need re-measuring.
- The **logo** is generated on flat chroma-key green and keyed out here. Asking
  the model for a transparent background gets you a *painted checkerboard* that
  looks like transparency in an image viewer and renders as grey squares in the
  game. Its marquee panel bounds are baked into `makeLogo()` in
  `src/ui/widgets.js`, so a regenerated logo needs those re-measured too.
