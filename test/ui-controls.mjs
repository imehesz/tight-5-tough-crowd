// Exercises every clickable control that the gameplay tests never touch:
// the venue reveal's start button, END TURN, and the game-over restart button.
// A dead control here is a softlock, so these are worth asserting explicitly.
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium-browser', headless: 'new',
  args: ['--no-sandbox', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const click = async (x, y) => {
  await page.mouse.move(x, y);
  await new Promise((r) => setTimeout(r, 120));
  await page.mouse.down();
  await new Promise((r) => setTimeout(r, 60));
  await page.mouse.up();
  await new Promise((r) => setTimeout(r, 300));
};
const activeScene = () => page.evaluate(() =>
  window.__game.scene.getScenes(true).map((s) => s.scene.key));

const results = [];

// ---- 1. Venue reveal -> board (no ?skipvenue this time) -------------------
await page.goto('http://localhost:5180/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.scene?.getScenes(true)?.some(s => s.scene.key === 'Venue'), { timeout: 15000 });
await new Promise((r) => setTimeout(r, 900));
await click(640, 720 - 74);
await new Promise((r) => setTimeout(r, 700));
const afterVenue = await activeScene();
results.push(['venue "TAP TO START" starts the game', afterVenue.includes('Game')]);

await page.waitForFunction(() => window.__game.scene.getScene('Game')?.handViews?.length > 0, { timeout: 15000 });
await new Promise((r) => setTimeout(r, 600));

// ---- 2. END TURN passes the turn ------------------------------------------
const ev = (fn) => page.evaluate(new Function(`const s = window.__game.scene.getScene('Game'); return (${fn})(s);`));
const beforeTurn = await ev('(s) => ({ current: s.engine.state.current, myTurn: s.isMyTurn() })');
await click(1192, 592);
await new Promise((r) => setTimeout(r, 900));
const afterTurn = await ev('(s) => ({ current: s.engine.state.current, busy: s.busy, log: s.engine.state.log.slice(-2) })');
results.push(['END TURN passes the turn', beforeTurn.myTurn && afterTurn.current !== beforeTurn.current || afterTurn.busy]);
console.log('  turn before/after:', beforeTurn, afterTurn);

// ---- 3. Game over -> restart ----------------------------------------------
await ev(`(s) => { s.engine.state.phase = 'ACTION'; return true; }`);
await page.evaluate(() => {
  const s = window.__game.scene.getScene('Game');
  s.scene.start('GameOver', { winner: 0, scores: [5, 2] });
});
await new Promise((r) => setTimeout(r, 900));
results.push(['game-over scene renders', (await activeScene()).includes('GameOver')]);
await click(640, 720 - 92);
await new Promise((r) => setTimeout(r, 1500));
const afterRestart = await activeScene();
results.push(['"BOOK ANOTHER NIGHT" restarts', afterRestart.some((k) => k === 'Boot' || k === 'Venue' || k === 'Game')]);
console.log('  scene after restart:', afterRestart);

await browser.close();

let failed = errors.length > 0;
for (const [name, ok] of results) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed = true;
}
if (errors.length) console.log('errors:', errors);
process.exit(failed ? 1 : 0);
