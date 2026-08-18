import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath:'/usr/bin/chromium-browser', headless:'new', args:['--no-sandbox','--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
const errs=[]; page.on('pageerror',e=>errs.push(e.message));
await page.goto('http://localhost:5180/', { waitUntil:'domcontentloaded' });
await page.waitForFunction(()=>window.__game?.scene?.getScenes(true)?.some(s=>s.scene.key==='Menu'),{timeout:15000});
await new Promise(r=>setTimeout(r,900));
const footer = await page.evaluate(()=>{
  const s = window.__game.scene.getScene('Menu');
  const texts = [];
  (function walk(list){ for(const o of list){ if(o.type==='Text') texts.push(o.text); if(o.list) walk(o.list); } })(s.children.list);
  return texts;
});
console.log('menu texts:', footer);
await page.screenshot({ path: process.env.HOME + '/t5tc-shots/menu_version.png' });
console.log('errors:', errs);
await browser.close();
