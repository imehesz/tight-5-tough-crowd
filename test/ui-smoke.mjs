// Drives the real game in a real browser: boots, plays a card from hand,
// lets the AI answer, and reports anything the console logged as an error.
import puppeteer from 'puppeteer-core';

const OUT = process.env.SHOT_DIR || `${process.env.HOME}/t5tc-shots`;
const URL = 'http://localhost:5180/?skipvenue';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium-browser',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--window-size=1280,760'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });

const errors = [];
page.on('pageerror', (e) => errors.push(`PAGEERROR ${e.message}`));
page.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });

await page.goto(URL, { waitUntil: 'domcontentloaded' });

// Reach into the running scene rather than guessing at pixel positions.
const scene = async (fn, ...args) =>
  page.evaluate(new Function('args', `
    const game = window.__game;
    const s = game.scene.getScene('Game');
    return (${fn})(s, ...args);
  `), args);

await page.waitForFunction(
  () => window.__game?.scene?.getScene('Game')?.engine?.state?.players?.length === 2,
  { timeout: 15000 }
);

const snap = async (name) => { await page.screenshot({ path: `${OUT}/${name}.png` }); };

const before = await scene('(s) => ({ hand: s.engine.state.players[0].hand.length, phase: s.engine.state.phase, venue: s.engine.state.venue.name })');
console.log('initial:', before);

// Find a playable comedian and click it, then click the drop zone.
const target = await scene(`(s) => {
  const i = s.handViews.findIndex(v => v.card.type === 'comedian' && s.engine.canPlay(0, v.card));
  if (i < 0) return null;
  const v = s.handViews[i];
  return { i, name: v.card.name, x: v.x, y: v.y };
}`);
console.log('picking comedian:', target);

if (!target) { console.log('SKIP: no playable comedian in the opening hand'); }
else {
  const rect = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  const toPage = (gx, gy) => ({ x: rect.x + (gx / 1280) * rect.w, y: rect.y + (gy / 720) * rect.h });

  // Phaser updates pointer state on its game loop, so a real click needs a
  // frame between the move and the press -- click() with no delay misses.
  const clickAt = async (gx, gy) => {
    const pt = toPage(gx, gy);
    await page.mouse.move(pt.x, pt.y);
    await new Promise((r) => setTimeout(r, 140));
    await page.mouse.down();
    await new Promise((r) => setTimeout(r, 70));
    await page.mouse.up();
  };

  await clickAt(target.x, target.y);            // select
  await new Promise((r) => setTimeout(r, 350));
  await snap('ui_selected');

  const sel = await scene(`(s) => ({
    selected: s.selected?.card?.name ?? null,
    playBtn: s.playBtn.visible,
    ready: s.canCommit(),
    lifted: s.selected ? s.selected.view.inner.y : null,
  })`);
  console.log('selection state:', sel);
  if (!sel.selected || !sel.playBtn) throw new Error('card did not select on click');

  await clickAt(1192, 496);                     // PLAY CARD
  await new Promise((r) => setTimeout(r, 600));
  await snap('ui_played');

  const after = await scene('(s) => ({ myStage: s.engine.state.players[0].stage.length, hand: s.engine.state.players[0].hand.length, current: s.engine.state.current, phase: s.engine.state.phase })');
  console.log('after play:', after);

  // Let the AI take its turn (plus any interrupt window).
  await new Promise((r) => setTimeout(r, 4500));
  await snap('ui_after_ai');
  const later = await scene(`(s) => ({
    myStage: s.engine.state.players[0].stage.length,
    foeStage: s.engine.state.players[1].stage.length,
    scores: s.engine.scores(),
    current: s.engine.state.current,
    phase: s.engine.state.phase,
    log: s.engine.state.log.slice(-5),
  })`);
  console.log('after AI turn:', JSON.stringify(later, null, 2));
}

console.log('\nconsole errors:', errors.length);
for (const e of errors.slice(0, 8)) console.log('  !', e);

await browser.close();
process.exit(errors.length ? 1 : 0);
