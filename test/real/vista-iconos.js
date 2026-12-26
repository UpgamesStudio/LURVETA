#!/usr/bin/env node
/** Temporal: compara los iconos del panel de main y de la rama, en celular. No forma parte de ningún PR. */
'use strict';
const path = require('path'), { spawn } = require('child_process');
const { navegador, requerir, servirRaiz } = require('./util');
const { MongoMemoryServer } = requerir('mongodb-memory-server');
const { MongoClient } = requerir('mongodb');
const REPO = path.join(__dirname, '..', '..'), PIN = 'llave-de-prueba-123456', MAIN = process.env.MAIN;
const espera = ms => new Promise(r => setTimeout(r, ms));
const foto = (n, b) => { const s = b.toString('base64'); for (let i = 0, k = 0; i < s.length; i += 3000, k++) console.log(`@@${n}@@${k}@@${s.slice(i, i + 3000)}`); };
(async () => {
  const m = await MongoMemoryServer.create(), uri = m.getUri('upgames');
  const pr = await servirRaiz(REPO), main = await servirRaiz(MAIN), juntos = await servirRaiz(process.env.JUNTOS);
  const PORT = await require('../puerto').puertoLibre(), A = `http://127.0.0.1:${PORT}`;
  const srv = spawn('node', ['index.js'], { cwd: REPO, env: { ...process.env, MONGODB_URI: uri, JWT_SECRET: 's'.repeat(40), PORT: String(PORT), NODE_ENV: 'development', ADMIN_PIN: PIN, CORS_ORIGINS: `${pr.url},${main.url},${juntos.url}` }, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) { try { await fetch(A + '/salud'); break; } catch (_) { await espera(500); } }
  const cli = await MongoClient.connect(m.getUri()), db = cli.db('upgames');
  const hace = h => new Date(Date.now() - h * 3600e3), mes = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 7);
  for (const u of ['ana', 'beto', 'caro']) await db.collection('usuarios').insertOne({ usuario: u, email: `${u}@t.test`, password: 'x', saldo: 2, monedas: 40, emailVerificado: true, fecha: hace(30) });
  const base = { category: 'Mod', link: 'https://example.com/d', image: '', description: 'Mod de prueba', descargasEfectivas: 3 };
  await db.collection('juegos').insertMany([{ ...base, usuario: 'ana', title: 'Mod de prueba', status: 'pendiente', linkStatus: 'revision', createdAt: hace(3), updatedAt: hace(3) }, { ...base, usuario: 'caro', title: 'Mod publicado de prueba', status: 'aprobado', linkStatus: 'online', reportes: 2, reportesDesglose: { caido: 2 }, createdAt: hace(90), updatedAt: hace(90) }]);
  await db.collection('pagos').insertOne({ usuario: 'ana', monto: 11, metodo: 'paypal', paypalEmail: 'ana@pp.test', resumen: 'PayPal · ana', estado: 'pendiente', fecha: hace(2) });
  await db.collection('empresa_costos').insertMany([{ tipo: 'costo', mes, categoria: 'servidor', concepto: 'Servidor de prueba', usd: 5, recurrente: true, creado: hace(5) }, { tipo: 'costo', mes, categoria: 'herramientas', concepto: 'Herramienta de prueba', usd: 12, recurrente: false, creado: hace(5) }]);
  const b = await navegador(), medidas = {};
  const medir = p => p.evaluate(() => [...document.querySelectorAll('ion-icon')].filter(i => i.getAttribute('name') && i.getClientRects().length).map(i => {
    const r = i.getBoundingClientRect(), s = i.shadowRoot?.querySelector('svg'), g = s?.getBoundingClientRect(), trazo = s?.querySelector('path,rect,circle,ellipse,line,polyline,polygon'), c = getComputedStyle(i), t = trazo && getComputedStyle(trazo);
    return { n: i.getAttribute('name'), en: (i.closest('.view,#side,#bnav,.top,#nxDock')?.id || i.closest('.top')?.className || ''), x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(2), h: +r.height.toFixed(2), sw: +(g?.width || 0).toFixed(2), sh: +(g?.height || 0).toFixed(2), color: c.color, d: c.display, trazo: t ? `${t.stroke}|${t.fill}|${t.strokeWidth}` : 'NADA', dib: s?.querySelectorAll('path,rect,circle,ellipse,line,polyline,polygon').length || 0 }; }));
  for (const [v, web, corta] of [['main', main.url, false], ['pr', pr.url, true], ['main-sin-unpkg', main.url, true], ['juntos', juntos.url, true]]) for (const tema of v === 'main-sin-unpkg' ? ['dark'] : ['dark', 'light']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: tema, reducedMotion: 'reduce' });
    const pedidos = []; ctx.on('request', r => { if (/unpkg/.test(r.url())) pedidos.push(r.url()); });
    if (corta) await ctx.route(/unpkg\.com/, r => r.abort());
    const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
    await p.addInitScript(modo => { try { localStorage.setItem('ug_modo', modo); sessionStorage.setItem('ug_tn_off', '1'); } catch (_) {} }, tema === 'light' ? 'claro' : 'oscuro');
    await p.goto(`${web}/admin/index.html?api=${encodeURIComponent(A)}`, { waitUntil: 'domcontentloaded' });
    await espera(1200);
    const paso = async (n, f = true) => { await p.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {}); await espera(500); medidas[`${v}/${tema}/${n}`] = await medir(p); if (f) foto(`${v}__${tema}__${n}`, await p.screenshot({ type: 'jpeg', quality: 72 })); };
    await paso('entrada', tema === 'dark');
    await p.evaluate(() => togglePin()); await p.fill('#lgPin', PIN); await p.click('#lgBtn'); await p.waitForSelector('#app.on', { timeout: 15000 }); await espera(3500);
    await p.evaluate(() => { if (!document.getElementById('turno').hidden) tnCerrar(); });
    const ver = v === 'main-sin-unpkg' ? ['dash'] : ['dash', 'emp', 'econ', 'pays', 'usrs'];
    const todas = v === 'main-sin-unpkg' ? ver : await p.evaluate(() => [...document.querySelectorAll('#nav .nav-i')].map(x => x.dataset.v));
    for (const s of todas) { await p.evaluate(s => { go(s); scrollTo(0, 0); }, s); await espera(1500); await paso(s, ver.includes(s)); }
    if (todas.includes('emp')) { await p.evaluate(() => { go('emp'); empTab = 'fin'; rEmp(); document.querySelector('.emp-form')?.scrollIntoView({ block: 'center' }); }); await espera(800); await paso('emp-finanzas'); }
    await p.evaluate(() => { go('dash'); scrollTo(0, 0); }); await espera(500);
    await p.click('#bnav .bn:last-child'); await espera(700); await paso('menu');
    console.log(`##PEDIDOS ${v}/${tema} unpkg=${pedidos.length} errores=${JSON.stringify(err.slice(0, 5))}`);
    await ctx.close();
  }
  let total = 0, dif = 0;
  for (const k of Object.keys(medidas).filter(k => /^(pr|juntos)\//.test(k))) {
    const P = medidas[k], M = medidas[k.replace(/^(pr|juntos)/, 'main')] || [];
    const vac = P.filter(i => !i.dib || !i.sw), vacM = M.filter(i => !i.dib || !i.sw), nm = l => l.map(i => i.n).join(',');
    const difs = []; if (nm(P) !== nm(M)) difs.push(`lista distinta: main ${M.length} / pr ${P.length}; solo main [${M.filter(i => !P.some(j => j.n === i.n)).map(i => i.n)}] solo pr [${P.filter(i => !M.some(j => j.n === i.n)).map(i => i.n)}]`);
    else P.forEach((a, i) => { const z = M[i]; for (const c of ['w', 'h', 'sw', 'sh', 'color', 'trazo', 'dib', 'x', 'y', 'd']) if (typeof a[c] === 'number' ? Math.abs(a[c] - z[c]) > 0.5 : a[c] !== z[c]) difs.push(`${a.n}[${a.en}].${c}: main ${z[c]} / pr ${a[c]}`); });
    total += P.length; dif += difs.length;
    console.log(`##COMP ${k} iconos=${P.length} vacios_pr=${vac.map(i => i.n)} vacios_main=${vacM.length} difs=${difs.length} ${difs.slice(0, 12).join(' ; ')}`);
  }
  console.log(`##TOTAL iconos=${total} difs=${dif}`);
  const mu = medidas['main-sin-unpkg/dark/dash'] || []; console.log(`##MAIN-SIN-UNPKG iconos=${mu.length} vacios=${mu.filter(i => !i.dib).length}`);
  srv.kill(); await b.close(); await cli.close(); await m.stop(); process.exit(0);
})().catch(e => { console.log('##FALLO ' + e.stack); process.exit(1); });
