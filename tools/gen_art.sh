#!/usr/bin/env bash
# Generates every AI art asset for the game, one job at a time, into art_raw/.
# Re-running skips anything already downloaded, so it is safe to resume.
set -uo pipefail
cd "$(dirname "$0")/.."
mkdir -p art_raw
MODEL=nano_banana_flash

STYLE="Clean 16-bit pixel-art video game asset, crisp hard edges, flat bold colors, high contrast, retro arcade aesthetic, 1990s stand-up comedy club atmosphere, purple gold and chrome palette."

gen () {  # gen <name> <aspect> <prompt>
  local name="$1" aspect="$2" prompt="$3"
  if [ -f "art_raw/${name}.png" ]; then echo "skip ${name}"; return; fi
  echo "=== ${name} (${aspect}) ==="
  local url
  url=$(higgsfield generate create "$MODEL" --aspect_ratio "$aspect" --resolution 1k \
        --prompt "$prompt $STYLE" --wait --json 2>/dev/null \
        | grep -o '"result_url": "[^"]*"' | head -1 | cut -d'"' -f4)
  if [ -z "$url" ]; then echo "FAILED ${name}"; return; fi
  curl -sL -o "art_raw/${name}.png" "$url" && echo "saved art_raw/${name}.png"
}

# --- card back -------------------------------------------------------------
gen card_back 2:3 "Back of a trading card, vertical. Ornate symmetrical art-deco comedy club pattern: a centered vintage chrome stage microphone silhouette inside a golden laurel, radiating purple and gold sunburst rays, marquee light bulbs around a rounded border. Rich deep purple background. No text, no lettering, no words."

# --- type badges (small round icons composited onto the frame) -------------
gen badge_comedian  1:1 "A single centered game icon on a pure flat transparent background: a glowing gold vintage stage microphone on a round dark purple enamel badge with a chrome rim. Simple, bold, readable at small size. No text."
gen badge_upgrade   1:1 "A single centered game icon on a pure flat transparent background: a bright gold five-pointed star with upward motion sparkles on a round emerald green enamel badge with a chrome rim. Simple, bold, readable at small size. No text."
gen badge_downgrade 1:1 "A single centered game icon on a pure flat transparent background: a tipped-over beer bottle with a splash on a round crimson red enamel badge with a chrome rim. Simple, bold, readable at small size. No text."
gen badge_action    1:1 "A single centered game icon on a pure flat transparent background: a jagged cyan lightning bolt on a round deep blue enamel badge with a chrome rim. Simple, bold, readable at small size. No text."
gen badge_bomb      1:1 "A single centered game icon on a pure flat transparent background: a black cartoon round bomb with a lit orange sparking fuse on a round orange enamel badge with a chrome rim. Simple, bold, readable at small size. No text."

# --- board + fx ------------------------------------------------------------
gen board_bg 16:9 "Empty comedy club interior seen head on as a flat game background: dark wooden stage floor across the middle, heavy red velvet curtain backdrop, warm amber spotlight pools, small round cabaret tables blurred in shadow at the edges, brick side walls. Moody, dim, uncluttered in the centre so game pieces can sit on top. No people, no text."
gen bomb_burst 1:1 "A comic book explosion burst on a pure flat transparent background: jagged orange and yellow starburst shape with a white hot core and black outline, radiating debris spikes. Bold, graphic, centered. No text, no lettering."
gen logo 3:2 "A comedy club marquee sign on a pure flat transparent background: a blank rounded chrome and gold marquee board rimmed with glowing round light bulbs, purple neon tubing, small vintage microphone ornament at the top centre, empty blank centre panel with no writing on it whatsoever. No text, no letters, no words, no numbers."

# --- venue splashes (16:9, shown on the pre-match reveal) ------------------
gen venue_rain-dogs     16:9 "Interior of a cramped dark dive bar back room set up for stand-up comedy: low ceiling, exposed pipes, a single bare bulb over a battered microphone stand, mismatched chairs, neon beer signs on brick, spilled beer on a scuffed floor."
gen venue_comedy-zone   16:9 "Interior of a proper professional comedy club showroom: a polished stage with a red brick back wall, a single spotlit microphone stand and stool, rows of neat round tables with candles, a lit EXIT glow, plush maroon seating. Warm and upscale."
gen venue_voo-swar      16:9 "Interior of an intimate dim jazz lounge: a small corner stage with a microphone and an upright piano, warm blue and amber lighting, velvet booths, a saxophone on a stand, hanging pendant lamps, smoky atmosphere."
gen venue_bonkers       16:9 "Interior of a loud chaotic novelty comedy bar: bright clashing colours, rubber chickens and silly props hanging from the ceiling, confetti on the floor, a crooked microphone stand, arcade machines glowing along the wall, carnival string lights."
gen venue_fbhq          16:9 "Interior of a sterile corporate office conference hall set up for a comedy show: grey carpet tiles, a portable stage riser with a microphone in front of a projector screen, stacked banquet chairs in rows, fluorescent ceiling panels, potted plants, a branding-free blank banner."
gen venue_shanty-town   16:9 "Interior of a gritty ramshackle waterfront shack bar with a tiny stage: corrugated metal walls, fishing nets and buoys, string lights, weathered driftwood plank floor, a beaten microphone stand, cooler of iced beer."
gen venue_waffle-house  16:9 "Interior of a fluorescent-lit 24-hour roadside diner at 3am set up for comedy: yellow laminate counter and stools, chrome napkin dispensers, a microphone stand wedged between booths, big black windows showing an empty parking lot, greasy warm light."
gen venue_comedy-school 16:9 "Interior of a shabby community centre classroom used as a comedy workshop: a folding-chair semicircle facing a whiteboard covered in scribbles, a cheap microphone on a stand, fluorescent lights, linoleum floor, a coffee urn on a side table."

echo "=== DONE ==="
ls -1 art_raw/*.png | wc -l
