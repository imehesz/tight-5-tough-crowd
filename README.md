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

Handy dev flag: `http://localhost:5180/?skipvenue` jumps straight to the board,
skipping the venue reveal.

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
src/scenes/    Boot -> Venue reveal -> Game board -> Game over
src/ui/        CardView (renders every card) + theme constants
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
| `test/ui-drag.mjs` | Drag-and-drop from hand to stage books a comedian. |
| `test/ui-interrupt.mjs` | Stacks a BOMB!, forces the interrupt window, and confirms the play is cancelled. |
| `test/ui-playthrough.mjs` | Drives a whole match through the UI to a winner. |

The browser tests need `npm run dev` already running, and use the system
Chromium at `/usr/bin/chromium-browser`.

**Note:** don't edit files while a browser test runs — Vite's HMR reloads the
page mid-test and the run dies.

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

`process_art.py` does one non-obvious thing: the generated card frame comes back
with a **solid** panel in the middle, so it flood-fills that panel to transparent
to make a window for the portrait underneath. The panel's position is recorded as
fractions in `src/ui/theme.js` (`FRAME`) — regenerate the frame and those numbers
need re-measuring.
