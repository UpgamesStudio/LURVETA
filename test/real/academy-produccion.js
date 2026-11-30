#!/usr/bin/env node
/**
 * Lurveta Academy · verificación de SOLO LECTURA en producción (lurveta.com + api.lurveta.com).
 * Sin iniciar sesión, sin comprar, sin escribir nada: comprueba contratos públicos de la API, que
 * la sesión gratuita se abre por turnos, el ejemplo paso a paso (Pyodide) y móvil/tema claro.
 */
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const WEB = process.env.WEB || 'https://lurveta.com', API = process.env.API || 'https://api.lurveta.com';
const CAP = path.join(__dirname, 'capturas-produccion'); fs.mkdirSync(CAP, { recursive: true });
let ok = 0, mal = 0;
const prueba = (n, c, d = '') => { if (c) { ok++; console.log(`  ✓ ${n}`); } else { mal++; console.log(`  ✗ ${n}${d ? `\n      → ${String(d).slice(0, 400)}` : ''}`); } };
const j = async (r, o) => { const x = await fetch(API + r, o); return { s: x.status, d: await x.json().catch(() => null) }; };
(async () => {
  console.log('\nAcademy en producción (solo lectura)');
  const cat = await j('/academy/catalogo');
  prueba('API: catálogo responde 200', cat.s === 200, cat.s);
  const cursos = cat.d?.cursos || [];
  console.log('    cursos publicados:', cursos.map(c => `${c.slug} v${c.version}${c.prueba ? ' (prueba)' : ''} · ${c.sesiones} sesiones · ${c.gratis} gratis`).join(' | ') || '(ninguno)');
  prueba('API: ningún curso de PRUEBA visible en producción', cursos.every(c => !c.prueba));
  prueba('API: /academy/logros exige sesión (401)', (await j('/academy/logros')).s === 401);
  prueba('API: /admin/academy/analitica exige admin', [401, 403].includes((await j('/admin/academy/analitica?curso=python-professional')).s));
  const curso = cursos.find(c => c.slug === 'python-professional') || cursos[0];
  if (!curso) { console.log(`\n${ok} bien · ${mal} mal`); process.exit(mal ? 1 : 0); }
  prueba('API: progreso sin sesión → 401 (no escribe)', (await j(`/academy/cursos/${curso.slug}/sesiones/x/progreso`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"turno":1}' })).s === 401);
  const ficha = await j(`/academy/cursos/${curso.slug}`);
  const gratis = (ficha.d?.temario || []).flatMap(m => m.sesiones).find(s => s.gratis);
  prueba('API: el curso tiene una sesión gratuita', !!gratis);
  const ses = await j(`/academy/cursos/${curso.slug}/sesiones/${gratis.clave}`);
  prueba('API: la sesión gratuita no envía respuestas de preguntas', ses.s === 200 && !JSON.stringify(ses.d).includes('"respuesta"'));

  const b = await chromium.launch();
  const errores = [];
  for (const [w, h, modo, nom] of [[1440, 900, 'oscuro', 'escritorio'], [390, 844, 'claro', 'movil']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500, deviceScaleFactor: w < 500 ? 2 : 1 });
    await ctx.addInitScript(m => { try { localStorage.setItem('ug_modo', m); } catch (_) {} }, modo);
    const p = await ctx.newPage();
    p.on('pageerror', e => errores.push(`${nom}: ${e.message}`));
    const res = [];
    p.on('response', r => { if (/\/public\/academy\/.+\.(js|css)/.test(r.url())) res.push(`${r.status()} ${r.url().split('/public/')[1]}`); });
    await p.goto(`${WEB}/public/academy.html?c=${curso.slug}&s=${gratis.clave}`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.ac-tt-seg', { timeout: 30000 }).catch(() => {});
    prueba(`${nom}: la sesión se abre por turnos (un turno a la vez)`, (await p.$$('#ac-bloques > .ac-t:not([hidden])')).length === 1, (await p.evaluate(() => document.body.innerText.slice(0, 300))));
    if (nom === 'escritorio') console.log('    recursos:', res.join(', '));
    prueba(`${nom}: recursos nuevos servidos (turnos-modelo, traza, turnos.css)`, ['turnos-modelo.js', 'traza.js', 'turnos.css'].every(f => res.some(r => r.startsWith('200') && r.includes(f))), res.join(' '));
    prueba(`${nom}: sin desbordamiento horizontal`, await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1));
    await p.screenshot({ path: path.join(CAP, `${nom}-1-intro.png`) });
    const tipos = await p.$$eval('#ac-bloques > .ac-t', s => s.map(x => (x.className.match(/ac-t-(\w+)/) || [])[1]));
    console.log(`    ${nom}: turnos =`, tipos.join(' '));
    if (nom === 'escritorio') {
      await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500);
      prueba('escritorio: → avanza de turno', /2 \//.test(await p.textContent('#ac-tt-pos')));
      const k = tipos.indexOf('ejemplo');
      if (k >= 0) {
        await p.click(`.ac-tt-seg [data-ir="${k}"]`); await p.waitForTimeout(500);
        const go = await p.$('.ac-t:not([hidden]) [data-z=trazar]');
        if (go) {
          await go.click();
          await p.waitForFunction(() => /Paso \d/.test(document.querySelector('.ac-t:not([hidden]) .tz-n')?.textContent || ''), null, { timeout: 120000 }).catch(() => {});
          await p.waitForTimeout(3000);
          prueba('escritorio: ejecución paso a paso con Python real en producción', /Paso \d/.test(await p.textContent('.ac-t:not([hidden]) .tz-n')), await p.textContent('.ac-t:not([hidden]) .tz-txt'));
          await p.screenshot({ path: path.join(CAP, 'escritorio-2-traza.png') });
        }
      }
      const kp = tipos.indexOf('pregunta');
      if (kp >= 0) { await p.click(`.ac-tt-seg [data-ir="${kp}"]`); await p.waitForTimeout(500); await p.screenshot({ path: path.join(CAP, 'escritorio-3-pregunta.png') }); }
    } else {
      const kp = tipos.indexOf('practica');
      if (kp >= 0) { await p.click(`.ac-tt-seg [data-ir="${kp}"]`); await p.waitForTimeout(500); await p.screenshot({ path: path.join(CAP, 'movil-2-practica.png') }); }
    }
    await ctx.close();
  }
  await b.close();
  prueba('sin errores de JavaScript en la página', !errores.length, errores.join(' | '));
  console.log(`\n${ok} bien · ${mal} mal`);
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
