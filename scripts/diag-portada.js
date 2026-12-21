// Diagnóstico temporal (solo lectura contra producción): ¿por qué la portada de una publicación sale negra?
'use strict';
const { chromium, devices } = require('playwright');
const fs = require('fs');
const ID = process.env.ID || '698fa0c20570f431e283ae6b';
const OUT = 'diag-out'; fs.mkdirSync(OUT, { recursive: true });
const espera = ms => new Promise(r => setTimeout(r, ms));
async function info(p, nombre) {
  const d = await p.evaluate(() => {
    const m = document.querySelector('#v3-marco main.v3-scr');
    const im = m && m.querySelector('img');
    const pila = document.elementsFromPoint(200, 250).slice(0, 8).map(e => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''} op=${getComputedStyle(e).opacity} vis=${getComputedStyle(e).visibility} z=${getComputedStyle(e).zIndex} bg=${getComputedStyle(e).backgroundColor}`);
    return { url: location.href, screen: document.documentElement.className, main: m && m.getAttribute('aria-label'), img: im && { src: im.getAttribute('src').slice(0, 300), cur: (im.currentSrc || '').slice(0, 300), complete: im.complete, nw: im.naturalWidth, nh: im.naturalHeight, rect: JSON.stringify(im.getBoundingClientRect()), op: getComputedStyle(im).opacity, disp: getComputedStyle(im).display },
      ph: typeof window.UG_PH, pila };
  });
  console.log(`DIAG ${nombre}`, JSON.stringify(d, null, 1));
  await p.screenshot({ path: `${OUT}/${nombre}.png` });
}
(async () => {
  const b = await chromium.launch();
  for (const sw of ['block', 'allow']) {
    const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: sw });
    await ctx.addInitScript(() => { try {
      localStorage.setItem('upgames_tutorial_done', '1'); localStorage.setItem('ug_onb_hecho', '1');
      localStorage.setItem('ug_legal_inv', JSON.stringify({ v: 'T9.1-P4.7', f: new Date().toISOString() }));
    } catch (_) {} });
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', sw, m.type(), m.text().slice(0, 300)); });
    p.on('pageerror', e => console.log('PAGEERROR', sw, e.message));
    p.on('requestfailed', r => console.log('REQFAIL', sw, r.url().slice(0, 200), r.failure() && r.failure().errorText));
    p.on('response', r => { if (/cloudinary|\/items\//.test(r.url()) && r.status() >= 300) console.log('RESP', sw, r.status(), r.url().slice(0, 200)); });
    await p.goto(`https://lurveta.com/public/biblioteca.html?id=${ID}`, { waitUntil: 'domcontentloaded' });
    await espera(8000); await info(p, `enlace-${sw}`);
    await p.goto('https://lurveta.com/public/biblioteca.html', { waitUntil: 'domcontentloaded' });
    await espera(7000); await p.screenshot({ path: `${OUT}/inicio-${sw}.png` });
    const t = p.locator('#v3-marco [data-a="tab"][data-s="explore"], #v3-marco button:has-text("Explorar")').first();
    if (await t.count()) { await t.click().catch(() => {}); await espera(2500); }
    const card = p.locator('#v3-marco').getByText('Mods para project Zomboid', { exact: false }).first();
    if (await card.count()) { await card.scrollIntoViewIfNeeded().catch(() => {}); await card.click().catch(e => console.log('click', e.message)); await espera(3000); await info(p, `tarjeta-${sw}`); }
    else { console.log('DIAG sin tarjeta Zomboid en Explorar', sw); await p.screenshot({ path: `${OUT}/explorar-${sw}.png`, fullPage: false }); }
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
