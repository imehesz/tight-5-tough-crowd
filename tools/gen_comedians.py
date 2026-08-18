#!/usr/bin/env python3
"""Build public/data/comedians.json from the Tight 5 FIGHT! JAX roster.

Tags are assigned RANDOMLY with a fixed seed -- they are a starting point only.
Edit public/data/comedians.json by hand to give each comedian their real style.
Re-running this script OVERWRITES manual edits, so it is a one-shot bootstrap.
"""
import json, random, pathlib

SRC = pathlib.Path("/home/imehesz/applications/claude/src/open-mic-night/games/tight5/characters.json")
OUT = pathlib.Path(__file__).resolve().parent.parent / "public/data/comedians.json"

TAGS = ["Clean", "Edgy", "Musical", "Prop"]
# Weighted so Clean/Edgy are the common styles and Musical/Prop stay speciality acts.
WEIGHTS = [38, 38, 12, 12]

rng = random.Random(50505)
chars = json.loads(SRC.read_text())["characters"]

out = []
for c in chars:
    tags = [rng.choices(TAGS, WEIGHTS)[0]]
    if rng.random() < 0.22:                      # ~1 in 5 is a double threat
        second = rng.choices(TAGS, WEIGHTS)[0]
        if second != tags[0]:
            tags.append(second)
    out.append({
        "id": c["CharacterId"],
        "name": c["CharacterName"],
        "head": "assets/heads/" + c["HeadSpritePath"].split("/")[-1],
        "tags": tags,
        "points": 1,                             # bump to 2 by hand to make a headliner
    })

OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps({"comedians": out}, indent=2) + "\n")
print(f"wrote {len(out)} comedians -> {OUT}")
