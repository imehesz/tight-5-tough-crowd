// Plays a whole match through the real UI -- clicking cards, picking targets,
// answering BOMB! prompts and ending turns -- until somebody wins.
// This is the test that exercises the interrupt window and target selection.
import puppeteer from 'puppeteer-core';

const OUT = process.env.SHOT_DIR || `${process.env.HOME}/t5tc-shots`;
const MAX_STEPS = 120;

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium-browser', headless: 'new',
  args: ['--no-sandbox', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });

const errors = [];
page.on('pageerror', (e) => errors.push(`PAGEERROR ${e.message}`));
page.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });

await page.goto('http://localhost:5180/?skipvenue', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.scene?.getScene('Game')?.handViews?.length > 0, { timeout: 15000 });

// Vite HMR can reload the page mid-run and wipe the handle; wait it back.
const ready = () => page.waitForFunction(
  () => window.__game?.scene?.getScene('Game')?.handViews !== undefined, { timeout: 15000 });

const ev = async (fn, ...a) => {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await page.evaluate(new Function('args', `
        const s = window.__game.scene.getScene('Game');
        return (${fn})(s, ...args);`), a);
    } catch (e) {
      if (attempt === 1) throw e;
      await ready();
    }
  }
};

const click = async (x, y) => {
  await page.mouse.move(x, y);
  await new Promise((r) => setTimeout(r, 90));
  await page.mouse.down();
  await new Promise((r) => setTimeout(r, 55));
  await page.mouse.up();
  await new Promise((r) => setTimeout(r, 160));
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let bombPrompts = 0, targetedPlays = 0, endTurns = 0, plays = 0, step = 0;
let selectFails = 0, commitFails = 0, lastFail = null;

while (step++ < MAX_STEPS) {
  const st = await ev(`(s) => ({
    phase: s.engine.state.phase,
    current: s.engine.state.current,
    busy: s.busy,
    interrupt: !!s.interruptUI,
    winner: s.engine.state.winner,
    scene: s.scene.key,
    over: s.scene.manager.getScene('GameOver')?.scene.isActive() ?? false,
  })`);

  if (st.over || st.winner !== null) break;

  if (st.interrupt) {
    // Alternate between spending the BOMB and letting the play through.
    bombPrompts++;
    const btnX = bombPrompts % 2 === 0 ? 640 - 130 : 640 + 130;
    await click(btnX, 578);
    if (bombPrompts === 1) await page.screenshot({ path: `${OUT}/ui_interrupt.png` });
    await sleep(500);
    continue;
  }

  if (st.phase !== 'ACTION' || st.current !== 0 || st.busy) { await sleep(300); continue; }

  // Play like a person trying to win: book first, then buff, then interfere.
  // Always taking the first playable card just spams removal and stalls forever.
  const move = await ev(`(s) => {
    const rank = { comedian: 0, upgrade: 1, action: 2, downgrade: 3 };
    const options = s.handViews
      .filter((v) => s.engine.canPlay(0, v.card))
      .sort((a, b) => (rank[a.card.type] ?? 9) - (rank[b.card.type] ?? 9));
    for (const v of options) {
      const targets = s.engine.legalTargets(0, v.card);
      if (targets === null) return { card: v.card.name, x: v.x, y: v.y, target: null };
      if (targets.length) {
        const t = targets[0];
        const tv = s.stageViews[t.playerIdx][t.slotIndex];
        return { card: v.card.name, x: v.x, y: v.y, target: { x: tv.x, y: tv.y } };
      }
    }
    return null;
  }`);

  if (!move) { endTurns++; await click(1192, 592); await sleep(400); continue; }

  // Track the specific card, not hand size: draw effects and venue bonuses can
  // leave the hand the same size or larger after a perfectly good play.
  const cardUid = await ev(`(s) => {
    const v = s.handViews.find(v => v.card.name === args[0]);
    return v ? v.card.uid : null;
  }`, move.card);

  await click(move.x, move.y);                       // select
  const ok = await ev('(s) => !!s.selected');
  if (!ok) { selectFails++; await sleep(200); continue; }

  // Targeted cards need the target picked first; PLAY CARD then confirms.
  if (move.target) { targetedPlays++; await click(move.target.x, move.target.y); }
  await click(1192, 496);                            // PLAY CARD
  await sleep(500);

  const stillHeld = await ev(
    `(s) => s.engine.state.players[0].hand.some(c => c.uid === args[0])`, cardUid);
  const over = await ev(`(s) => s.engine.state.phase === 'GAME_OVER'`);
  if (!stillHeld || over) plays++;
  else {
    commitFails++;
    lastFail = { card: move.card, targeted: !!move.target,
                 state: await ev(`(s) => ({phase:s.engine.state.phase, current:s.engine.state.current, busy:s.busy, sel:s.selected?.card?.name ?? null})`) };
    await ev('(s) => { s.clearSelection(); return true; }');
  }
}

const final = await ev(`(s) => ({
  winner: s.engine.state.winner,
  scores: s.engine.scores(),
  venue: s.engine.state.venue.name,
  phase: s.engine.state.phase,
  logTail: s.engine.state.log.slice(-4),
})`);

await page.screenshot({ path: `${OUT}/ui_final.png` });
await sleep(1200);
await page.screenshot({ path: `${OUT}/ui_gameover.png` });

console.log('steps:', step, '| plays:', plays, '| targeted:', targetedPlays,
            '| bomb prompts:', bombPrompts, '| end-turns:', endTurns,
            '| selectFails:', selectFails, '| commitFails:', commitFails);
if (lastFail) console.log('last commit failure:', JSON.stringify(lastFail));
console.log('final:', JSON.stringify(final, null, 2));
console.log('errors:', errors.length);
for (const e of errors.slice(0, 6)) console.log('  !', e);

await browser.close();
const failed = errors.length > 0 || final.winner === null;
if (failed) console.log('\nFAIL: ' + (final.winner === null ? 'no winner reached' : 'console/network errors'));
process.exit(failed ? 1 : 0);
