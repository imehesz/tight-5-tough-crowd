// Verifies the drag-and-drop path specifically: press a hand card, drag it onto
// your own stage, release. This is the interaction the brief asked for.
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium-browser', headless: 'new',
  args: ['--no-sandbox', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto('http://localhost:5180/?skipvenue', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.scene?.getScene('Game')?.handViews?.length > 0, { timeout: 15000 });
await new Promise((r) => setTimeout(r, 700));

const ev = (fn) => page.evaluate(new Function(`
  const s = window.__game.scene.getScene('Game'); return (${fn})(s);`));

const pick = await ev(`(s) => {
  const v = s.handViews.find(v => v.card.type === 'comedian' && s.engine.canPlay(0, v.card));
  return v ? { name: v.card.name, x: v.x, y: v.y } : null;
}`);
if (!pick) { console.log('no playable comedian; skipping'); await browser.close(); process.exit(0); }
console.log('dragging:', pick.name);

// Strip BOMBs from The House's hand first. Otherwise the drop opens an
// interrupt window and the comedian is still pending when we assert -- which
// made this test flaky, since it depends on what the AI happens to be holding.
await ev(`(s) => {
  const foe = s.engine.state.players[1];
  const bombs = foe.hand.filter(c => c.type === 'interrupt');
  for (const b of bombs) foe.hand.splice(foe.hand.indexOf(b), 1);
  return bombs.length;
}`);

const before = await ev('(s) => s.engine.state.players[0].stage.length');

await page.mouse.move(pick.x, pick.y);
await new Promise((r) => setTimeout(r, 120));
await page.mouse.down();
// Move in steps so the drag threshold trips and Phaser emits drag events.
for (const [x, y] of [[pick.x, pick.y - 40], [pick.x + 30, 520], [690, 450], [690, 404]]) {
  await page.mouse.move(x, y);
  await new Promise((r) => setTimeout(r, 90));
}
const mid = await ev('(s) => ({ dragging: !!s.dragging, dropZone: !!s.dropZone })');
console.log('mid-drag:', mid);
await page.mouse.up();
await page.waitForFunction(
  () => window.__game.scene.getScene('Game').engine.state.phase !== 'INTERRUPT',
  { timeout: 8000 }
);
await new Promise((r) => setTimeout(r, 400));

const after = await ev(`(s) => ({
  stage: s.engine.state.players[0].stage.map(x => x.card.name),
  dragging: !!s.dragging,
  selected: !!s.selected,
})`);
console.log('before stage count:', before, '| after:', after);

await page.screenshot({ path: `${process.env.HOME}/t5tc-shots/ui_drag.png` });
await browser.close();

const ok = after.stage.length === before + 1 && after.stage.includes(pick.name) && !errors.length;
console.log(ok ? 'PASS: drag-and-drop booked the comedian' : 'FAIL');
if (errors.length) console.log('errors:', errors);
process.exit(ok ? 0 : 1);
