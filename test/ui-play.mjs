// The PLAY CARD button flow, which replaced drag-and-drop:
//   no-target card  -> select, PLAY CARD
//   targeted card   -> select, tap a target, PLAY CARD
import puppeteer from 'puppeteer-core';

const PLAY_BTN = { x: 1192, y: 496 };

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

const ev = (fn, ...a) => page.evaluate(new Function('args', `
  const s = window.__game.scene.getScene('Game'); return (${fn})(s, ...args);`), a);
const click = async (x, y) => {
  await page.mouse.move(x, y);
  await new Promise((r) => setTimeout(r, 110));
  await page.mouse.down();
  await new Promise((r) => setTimeout(r, 60));
  await page.mouse.up();
  await new Promise((r) => setTimeout(r, 260));
};

const results = [];

// Keep The House from BOMBing anything, so the assertions stay deterministic.
await ev(`(s) => { const foe = s.engine.state.players[1];
  for (const b of foe.hand.filter(c => c.type === 'interrupt')) foe.hand.splice(foe.hand.indexOf(b), 1);
  return true; }`);

// ---- 1. no-target card: booking a comedian --------------------------------
const com = await ev(`(s) => { const v = s.handViews.find(v => v.card.type === 'comedian' && s.engine.canPlay(0, v.card));
  return v ? { name: v.card.name, x: v.x, y: v.y } : null; }`);
if (com) {
  await click(com.x, com.y);
  const afterSelect = await ev(`(s) => ({ sel: s.selected?.card?.name ?? null,
    btnVisible: s.playBtn.visible, label: s.playBtnLabel.text, ready: s.canCommit() })`);
  console.log('selected comedian:', afterSelect);
  results.push(['PLAY CARD appears and is ready for a no-target card',
                afterSelect.sel === com.name && afterSelect.btnVisible && afterSelect.ready]);

  await click(PLAY_BTN.x, PLAY_BTN.y);
  await new Promise((r) => setTimeout(r, 500));
  const booked = await ev(`(s) => s.engine.state.players[0].stage.map(x => x.card.name)`);
  console.log('stage after PLAY CARD:', booked);
  results.push(['PLAY CARD books the comedian', booked.includes(com.name)]);
}

// ---- 2. targeted card: upgrade needs a target first ------------------------
await page.waitForFunction(() => {
  const s = window.__game.scene.getScene('Game');
  return s.engine.state.current === 0 && s.engine.state.phase === 'ACTION' && !s.busy;
}, { timeout: 15000 });
await ev(`(s) => { const st = s.engine.state;
  const i = st.deck.findIndex(c => c.type === 'upgrade' && c.effect.points);
  if (i >= 0) st.players[0].hand.push(st.deck.splice(i, 1)[0]);
  s.refresh(); return true; }`);
await new Promise((r) => setTimeout(r, 300));

// Strip BOMBs again: The House draws during its turn and can pick up a fresh
// one, which would cancel this play and make the assertion flaky.
await ev(`(s) => { const foe = s.engine.state.players[1];
  for (const b of foe.hand.filter(c => c.type === 'interrupt')) foe.hand.splice(foe.hand.indexOf(b), 1);
  return true; }`);

const up = await ev(`(s) => { const v = s.handViews.find(v => v.card.type === 'upgrade' && s.engine.canPlay(0, v.card));
  return v ? { name: v.card.name, x: v.x, y: v.y } : null; }`);
if (up) {
  await click(up.x, up.y);
  const beforeTarget = await ev(`(s) => ({ label: s.playBtnLabel.text, ready: s.canCommit() })`);
  console.log('upgrade selected, before picking target:', beforeTarget);
  results.push(['button asks for a target before one is picked',
                !beforeTarget.ready && /PICK/.test(beforeTarget.label)]);

  // Clicking PLAY CARD now should refuse.
  await click(PLAY_BTN.x, PLAY_BTN.y);
  const stillHeld = await ev(`(s, n) => s.engine.state.players[0].hand.some(c => c.name === n)`, up.name);
  results.push(['PLAY CARD refuses until a target is picked', stillHeld]);

  const tgt = await ev(`(s) => { const t = s.selected?.targets?.[0]; if (!t) return null;
    const v = s.stageViews[t.playerIdx][t.slotIndex]; return { x: v.x, y: v.y, name: v.card.name }; }`);
  console.log('picking target:', tgt);
  if (tgt) {
    await click(tgt.x, tgt.y);
    const afterTarget = await ev(`(s) => ({ chosen: !!s.selected?.chosen, ready: s.canCommit(), label: s.playBtnLabel.text })`);
    console.log('after picking target:', afterTarget);
    results.push(['picking a target enables PLAY CARD', afterTarget.chosen && afterTarget.ready]);

    await click(PLAY_BTN.x, PLAY_BTN.y);
    await new Promise((r) => setTimeout(r, 500));
    const ups = await ev(`(s) => s.engine.state.players[0].stage.map(x => x.upgrades.map(u => u.name))`);
    console.log('upgrades on stage:', ups);
    results.push(['PLAY CARD attaches the upgrade', ups.flat().includes(up.name)]);
  }
}

// ---- 3. dragging really is gone -------------------------------------------
const draggable = await ev(`(s) => s.handViews.filter(v => v.input && v.input.draggable).length`);
results.push(['no hand card is draggable any more', draggable === 0]);

await page.screenshot({ path: `${process.env.HOME}/t5tc-shots/ui_playbutton.png` });
await browser.close();

let failed = errors.length > 0;
for (const [name, ok] of results) { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failed = true; }
if (errors.length) console.log('errors:', errors);
process.exit(failed ? 1 : 0);
