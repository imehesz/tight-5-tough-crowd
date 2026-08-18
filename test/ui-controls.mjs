// Walks every non-gameplay control: the menu, its two sub-pages, the venue
// reveal, END TURN, and both game-over buttons. A dead control here strands the
// player, so each one is asserted explicitly.
import puppeteer from 'puppeteer-core';

const MENU = { play: [640, 376], settings: [640, 464], about: [640, 552], back: [640, 660] };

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
  await new Promise((r) => setTimeout(r, 500));
};
const scenes = () => page.evaluate(() => window.__game.scene.getScenes(true).map((s) => s.scene.key));
const waitScene = (key, timeout = 15000) =>
  page.waitForFunction((k) => window.__game?.scene?.getScenes(true)?.some((s) => s.scene.key === k),
    { timeout }, key);

const results = [];
const check = async (name, key) => {
  let ok = true;
  try { await waitScene(key); } catch { ok = false; }
  results.push([name, ok]);
  if (!ok) console.log(`  expected ${key}, saw`, await scenes());
};

// ---- menu and its sub-pages ------------------------------------------------
await page.goto('http://localhost:5180/', { waitUntil: 'domcontentloaded' });
await check('boot lands on the main menu', 'Menu');
await new Promise((r) => setTimeout(r, 700));

// Build stamp in the footer: "A Tight 5 Game - v.0.1.YYYYMMDDHHmm"
const footer = await page.evaluate(() => {
  const scene = window.__game.scene.getScene('Menu');
  const out = [];
  (function walk(list) {
    for (const o of list) { if (o.type === 'Text') out.push(o.text); if (o.list) walk(o.list); }
  })(scene.children.list);
  return out.find((t) => t.startsWith('A Tight 5 Game')) ?? null;
});
console.log('  footer:', footer);
results.push(['menu shows the build version',
              !!footer && /^A Tight 5 Game - v\.0\.1\.\d{12}$/.test(footer)]);

await click(...MENU.settings);
await check('SETTINGS opens', 'Settings');
await click(...MENU.back);
await check('SETTINGS -> BACK returns to the menu', 'Menu');

await click(...MENU.about);
await check('ABOUT opens', 'About');
await click(...MENU.back);
await check('ABOUT -> BACK returns to the menu', 'Menu');

// ---- play -> venue -> board -------------------------------------------------
await click(...MENU.play);
await check('PLAY starts a match (venue reveal)', 'Venue');
await new Promise((r) => setTimeout(r, 900));
await click(640, 720 - 74);
await check('venue "TAP TO START" opens the board', 'Game');

await page.waitForFunction(() => window.__game.scene.getScene('Game')?.handViews?.length > 0, { timeout: 15000 });
await new Promise((r) => setTimeout(r, 600));

// ---- END TURN ---------------------------------------------------------------
const ev = (fn) => page.evaluate(new Function(`const s = window.__game.scene.getScene('Game'); return (${fn})(s);`));
const before = await ev('(s) => ({ myTurn: s.isMyTurn(), logLen: s.engine.state.log.length })');
await click(1192, 592);
// Don't compare `current` after a fixed delay -- the AI can finish its turn and
// hand control back inside the window. Wait for The House to actually act.
let turnPassed = false;
try {
  await page.waitForFunction((n) => {
    const s = window.__game.scene.getScene('Game');
    return s.engine.state.log.slice(n).some((l) => l.startsWith('The House'));
  }, { timeout: 8000 }, before.logLen);
  turnPassed = true;
} catch { /* leave false */ }
results.push(['END TURN passes the turn', before.myTurn && turnPassed]);

// ---- game over: both buttons ------------------------------------------------
await page.evaluate(() => {
  const s = window.__game.scene.getScene('Game');
  s.scene.start('GameOver', { winner: 0, scores: [5, 2] });
});
await check('game-over screen renders', 'GameOver');
await click(640 - 168, 720 - 92);
await check('"PLAY AGAIN" starts a new match', 'Venue');

await page.evaluate(() => {
  const s = window.__game.scene.getScene('Venue');
  s.scene.start('GameOver', { winner: 1, scores: [2, 5] });
});
await waitScene('GameOver');
await click(640 + 168, 720 - 92);
await check('"MAIN MENU" returns to the menu', 'Menu');

await browser.close();

let failed = errors.length > 0;
for (const [name, ok] of results) { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failed = true; }
if (errors.length) console.log('errors:', errors);
process.exit(failed ? 1 : 0);
