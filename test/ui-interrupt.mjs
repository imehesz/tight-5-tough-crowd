// Forces a BOMB! window: stacks a BOMB into your hand, passes the turn so The
// House plays into it, then spends the BOMB and checks the play was cancelled.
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

// Move a BOMB! out of the deck and into the player's hand.
const stacked = await ev(`(s) => {
  const st = s.engine.state;
  const i = st.deck.findIndex(c => c.type === 'interrupt');
  if (i < 0) return false;
  const [bomb] = st.deck.splice(i, 1);
  st.players[0].hand.push(bomb);
  s.refresh();
  return true;
}`);
console.log('BOMB stacked into hand:', stacked);

// Pass so The House plays into our window.
await page.mouse.move(1192, 592);
await new Promise((r) => setTimeout(r, 120));
await page.mouse.down(); await new Promise((r) => setTimeout(r, 60)); await page.mouse.up();

await page.waitForFunction(() => window.__game.scene.getScene('Game').interruptUI, { timeout: 12000 });
console.log('interrupt prompt opened');
await page.screenshot({ path: `${process.env.HOME}/t5tc-shots/ui_interrupt.png` });

const pending = await ev(`(s) => ({
  card: s.engine.state.pending?.card?.name,
  type: s.engine.state.pending?.card?.type,
  foeStage: s.engine.state.players[1].stage.length,
  discard: s.engine.state.discard.length,
})`);
console.log('pending play:', pending);

// Click BOMB IT!
await page.mouse.move(640 - 130, 578);
await new Promise((r) => setTimeout(r, 120));
await page.mouse.down(); await new Promise((r) => setTimeout(r, 60)); await page.mouse.up();
await new Promise((r) => setTimeout(r, 900));
await page.screenshot({ path: `${process.env.HOME}/t5tc-shots/ui_bombed.png` });

const after = await ev(`(s) => ({
  phase: s.engine.state.phase,
  foeStage: s.engine.state.players[1].stage.length,
  discard: s.engine.state.discard.length,
  bombsLeftInHand: s.engine.state.players[0].hand.filter(c => c.type === 'interrupt').length,
  interruptUI: !!s.interruptUI,
  log: s.engine.state.log.slice(-3),
})`);
console.log('after BOMB:', JSON.stringify(after, null, 2));

await browser.close();
const bombedOk = after.log.some(l => l.includes('BOMB')) && !after.interruptUI && errors.length === 0;
console.log(bombedOk ? 'PASS: BOMB! cancelled the play' : 'FAIL');
if (errors.length) console.log(errors);
process.exit(bombedOk ? 0 : 1);
