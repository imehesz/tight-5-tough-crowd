// Headless AI-vs-AI soak test. Catches rule stalls, crashes and runaway games
// long before any of it is wired to a sprite.
import fs from 'node:fs';
import { Engine, PHASE } from '../src/game/engine.js';
import { chooseMove, chooseInterrupt } from '../src/game/ai.js';
import { stageScore } from '../src/game/rules.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url)));
const data = {
  comedians: read('comedians.json').comedians,
  cards: read('cards.json'),
  venues: read('venues.json').venues,
  config: read('config.json'),
};

// Deterministic RNG so a failing seed can be replayed.
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function playMatch(seed) {
  const rng = mulberry32(seed);
  const engine = new Engine(data, { rng });
  engine.start();

  let turns = 0;
  const MAX_TURNS = 400;

  while (engine.state.phase !== PHASE.GAME_OVER && turns < MAX_TURNS) {
    turns++;
    const me = engine.state.current;
    const move = chooseMove(engine, me);

    if (!move) { engine.endTurn(); continue; }

    engine.playCard(me, move.uid, move.target);

    // playCard may have parked in an interrupt window; the defender answers here.
    if (engine.state.phase === PHASE.INTERRUPT) {
      const defender = 1 - me;
      const bombUid = chooseInterrupt(engine, defender);
      engine.resolveInterrupt(bombUid);
    }
  }

  return {
    seed,
    turns,
    finished: engine.state.phase === PHASE.GAME_OVER,
    winner: engine.state.winner,
    venue: engine.state.venue.name,
    scores: engine.state.players.map((p) => stageScore(p, engine.state.venue)),
    deckLeft: engine.state.deck.length,
    bombed: engine.state.log.filter((l) => l.includes('BOMBS')).length,
  };
}

const N = Number(process.argv[2] || 300);
const results = [];
for (let s = 1; s <= N; s++) {
  try { results.push(playMatch(s)); }
  catch (e) { console.error(`seed ${s} CRASHED:`, e.message); process.exit(1); }
}

const stalled = results.filter((r) => !r.finished);
const turns = results.map((r) => r.turns).sort((a, b) => a - b);
const wins = [0, 0];
for (const r of results) if (r.winner != null) wins[r.winner]++;
const byVenue = {};
for (const r of results) (byVenue[r.venue] ??= []).push(r.turns);

console.log(`matches:      ${N}`);
console.log(`stalled:      ${stalled.length}`);
console.log(`turns  min/median/max: ${turns[0]} / ${turns[Math.floor(turns.length / 2)]} / ${turns[turns.length - 1]}`);
console.log(`win split P0/P1:       ${wins[0]} / ${wins[1]}`);
console.log(`avg bombs per match:   ${(results.reduce((a, r) => a + r.bombed, 0) / N).toFixed(2)}`);
console.log(`min deck left:         ${Math.min(...results.map((r) => r.deckLeft))}`);
console.log('\nmedian turns by venue:');
for (const [v, t] of Object.entries(byVenue).sort()) {
  t.sort((a, b) => a - b);
  console.log(`  ${v.padEnd(18)} n=${String(t.length).padStart(3)}  median ${t[Math.floor(t.length / 2)]}`);
}
if (stalled.length) { console.error('\nSTALLED SEEDS:', stalled.slice(0, 5).map((r) => r.seed)); process.exit(1); }
