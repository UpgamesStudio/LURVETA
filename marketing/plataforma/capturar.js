#!/usr/bin/env node
/**
 * Pantallas reales de Lurveta (390×844 a 3×) y las piezas que salen del teléfono en el film.
 * App y chats: ../creadores/capturar.js (API simulada). Academy y Business: el servidor real en local (scripts/academy-local.js), con cuentas de ejemplo.
 * De cada toma: capturas/<n>.webp completa, <n>-base.webp sin sus piezas, <n>-<i>.webp cada pieza y medidas.json con sus cajas.
 *   npm ci && node capturar.js [toma…]
 */
'use strict';
const mongoose = require('mongoose'), path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const { abrir } = require('../creadores/capturar'), { levantar } = require('../../scripts/academy-local');
const OUT = path.join(__dirname, 'capturas'), MED = path.join(OUT, 'medidas.json'), espera = ms => new Promise(r => setTimeout(r, ms)), solo = process.argv.slice(2), quiere = n => !solo.length || solo.includes(n);
const min = m => new Date(Date.now() - m * 6e4).toISOString(), arte = n => `https://res.cloudinary.com/demo/image/upload/${n}.webp`;
const med = fs.existsSync(MED) ? JSON.parse(fs.readFileSync(MED)) : {};

const CONV = [['norte', '¿Probaste la versión nueva? Quedó increíble', 2, 2, 'pulso', true], ['valeria.dev', 'Mañana subo el video del proceso', 14, 0, 'orbita', true], ['tomas_r', 'Ese cielo está brutal', 65, 1, 'forja', false], ['lunapixel', '¡Gracias! Ya lo descargué', 180, 0, 'portada', false]]
  .map(([contacto, texto, m, noLeidos, a, online]) => ({ contacto, avatar: arte(a), online, noLeidos, ultimoMensaje: { de: contacto, texto, fecha: min(m) } }));
const MSJ = [['marea', '¿Listo para publicar?', 9], ['norte', 'Casi. Mira cómo quedó la luz', 8], ['norte', '¿Probaste la versión nueva? Quedó increíble', 6], ['marea', 'La estoy jugando ahora. Me encanta', 4], ['norte', '¡Publiquemos hoy!', 2]].map(([de, texto, m], i) => ({ id: 'm' + i, de, para: de === 'marea' ? 'norte' : 'marea', texto, fecha: min(m), leido: true }));
const chats = r => r === '/chat/conversaciones' ? { success: true, conversaciones: CONV } : r.startsWith('/chat/contacto/') ? { success: true, contacto: { usuario: 'norte', avatar: arte('pulso'), online: true, puedeChatear: true, yoSigo: true, meSigue: true, existe: true } }
  : r.startsWith('/chat/mensajes/') ? { success: true, mensajes: MSJ, cursor: Date.now(), hayMas: false } : r === '/grupos/mios' ? { success: true, grupos: [] } : null;

/** Fotografía la pantalla, y otra vez sin las piezas de `sel`. */
async function toma(p, n, sel = []) {
  await p.evaluate(() => document.fonts.ready); await espera(n === 'home' ? 4000 : 1500);
  const piezas = await p.evaluate(sel => sel.flatMap(s => { const [q, i = 0] = [].concat(s), e = [...document.querySelectorAll(q)].filter(x => x.getClientRects().length)[i]; if (!e) { console.warn('falta ' + q); return []; }
    const r = e.getBoundingClientRect(); e.dataset.pieza = window.nPieza = (window.nPieza ?? -1) + 1; return [{ texto: /^H\d$/.test(e.tagName), x: r.x, y: r.y, w: r.width, h: r.height, r: parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0 }]; }), sel);
  const foto = async (f, de = p) => { const png = path.join(OUT, f + '.png'); await de.screenshot({ path: png }); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-c:v', 'libwebp', '-quality', '94', png.replace('.png', '.webp')]); fs.unlinkSync(png); };
  await foto(n);
  if (piezas.length) {
    const tapa = css => p.evaluate(css => { document.getElementById('tapa')?.remove(); document.head.insertAdjacentHTML('beforeend', `<style id="tapa">${css}</style>`); }, css);
    await tapa('[data-pieza],[data-pieza] *{opacity:0!important}'); await espera(500); await foto(n + '-base');
    for (let i = 0; i < piezas.length; i++) { await tapa(`[data-pieza]:not([data-pieza="${i}"]){opacity:0!important}`); const e = p.locator(`[data-pieza="${i}"]`); await e.evaluate(x => x.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })); await espera(700); await foto(`${n}-${i}`, e); }
    await p.evaluate(() => { document.getElementById('tapa').remove(); document.querySelectorAll('[data-pieza]').forEach(e => delete e.dataset.pieza); window.nPieza = -1; });
  }
  med[n] = piezas; console.log(n, piezas.length + '/' + sel.length);
}

async function app() {
  const { web, b, ctx } = await abrir(chats), p = await ctx.newPage(); p.on('pageerror', e => console.warn('página:', e.message)); p.on('console', m => /falta/.test(m.text()) && console.warn(m.text()));
  await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' }); await espera(3500); await p.evaluate(() => document.getElementById('preloader')?.remove());
  await p.locator('#v3-banner [data-a="banner-cerrar"]').click({ timeout: 2000 }).catch(() => {});
  const limpia = () => p.evaluate(() => { const w = document.createTreeWalker(document.querySelector('#v3app'), 4); while (w.nextNode()) w.currentNode.data = w.currentNode.data.replace(' · 0 vistas', '').replace(/^0 descargas$/, ''); });
  const ir = async s => { await p.evaluate(s => window.LurvetaV3.ir(s), s); await espera(1000); await limpia(); };
  for (const s of ['home', 'explore', 'blog', 'video']) if (quiere(s)) { await ir(s); if (s === 'explore') await p.evaluate(() => document.querySelector('.v3-toast')?.remove()); await toma(p, s, PIEZAS[s]); }
  if (quiere('ficha')) { await ir('explore'); await p.evaluate(() => document.querySelector('#v3app main [data-a="abrir"]').click()); await espera(1500); await limpia(); await toma(p, 'ficha', PIEZAS.ficha); }
  if (quiere('chats') || quiere('chat')) { await p.goto(`${web.url}/public/chats.html`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#list .conv', { timeout: 15000 }); await espera(1500);
    if (quiere('chats')) await toma(p, 'chats', PIEZAS.chats); if (quiere('chat')) { await p.click('#list .conv'); await espera(1500); await toma(p, 'chat', PIEZAS.chat); } }
  await b.close(); web.cerrar();
}
async function servidor() {
  const S = await levantar({ puerto: 10094, silencioso: true, replica: true, env: { BUSINESS_EXPERIENCE_ENABLED: '1', GROQ_API_KEY: '', RESEND_API_KEY: '' } }), { b, web } = await abrir();
  try {
    const t = S.tokens.anual, ex = await S.pedir('/business/me/experience', { method: 'PATCH', token: t, body: { modo: 'business', nombre: 'Estudio Marea' } }), ws = ex.d.workspace?.id;
    for (const [nombre, descripcion] of [['Ceniza', 'Juego · lanzamiento de primavera'], ['Órbita', 'Juego · arte y niveles'], ['Pulso', 'App · nueva interfaz']]) { const r = await S.pedir(`/business/ws/${ws}/proyectos`, { method: 'POST', token: t, body: { nombre, descripcion } }); if (r.status > 299) console.warn('proyecto', r.status, r.d); }
    // publicaciones de ejemplo, para que el panel no salga en cero
    await mongoose.connect(S.uri); const db = mongoose.connection, dia = n => new Date(Date.now() - 5 * 36e5 - n * 864e5).toISOString().slice(0, 10);
    const { insertedIds } = await db.collection('juegos').insertMany(['Ceniza', 'Órbita', 'Pulso'].map((title, i) => ({ usuario: 'anual', title, link: 'https://example.test', linkStatus: 'online', status: 'aprobado', category: i < 2 ? 'Juego' : 'Apps', image: arte(['ceniza', 'orbita', 'pulso'][i]), descargasEfectivas: [86, 41, 23][i], likesCount: 9, createdAt: new Date() })));
    for (let i = 0; i < 3; i++) await db.collection('stats_items').insertMany([1, 2, 3, 5, 8].map(d => ({ _id: `${insertedIds[i]}:${dia(d)}`, itemId: String(insertedIds[i]), autor: 'anual', dia: dia(d), v: 70 - d * 6 - i * 9, d: 6 - i, g: 0, fecha: new Date() })));
    await mongoose.disconnect();
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-CO' });
    await ctx.addInitScript(t => { localStorage.setItem('token', t); localStorage.setItem('user_admin', 'marea'); localStorage.setItem('ug_modo', 'oscuro'); localStorage.setItem('lv3app', '1'); }, t);
    const p = await ctx.newPage(); p.on('pageerror', e => console.warn('página:', e.message));
    const sinPrueba = () => p.evaluate(() => { document.querySelectorAll('.ac-chip.prueba').forEach(e => e.remove()); const w = document.createTreeWalker(document.body, 4); while (w.nextNode()) w.currentNode.data = w.currentNode.data.replace(/\[PRUEBA\]\s*/g, '').replace(/\banual\b(?=$|\s*·)/, 'marea'); });
    if (quiere('academy')) { await p.goto(`${S.url}/public/academy.html`); await p.waitForSelector('.ac-curso', { timeout: 20000 }); await espera(1500); await sinPrueba(); await toma(p, 'academy', PIEZAS.academy); }
    if (quiere('curso')) { await p.goto(`${S.url}/public/academy.html?c=python-professional&s=m01s01`); await espera(5000); await sinPrueba(); await p.addStyleTag({ content: '.ac-btn.sm.txt{display:none!important}' }); await toma(p, 'curso', PIEZAS.curso); }
    if (quiere('business')) { await p.goto(`${S.url}/public/business.html`); await espera(5000); await sinPrueba(); await p.evaluate(() => [...document.querySelectorAll('.lvp-kpi')].find(e => /Ingresos/.test(e.textContent))?.remove()); await toma(p, 'business', PIEZAS.business); }
  } finally { await b.close(); web.cerrar(); await S.cerrar(); }
}
const R = 'button.v3-press.v3-rise', PIEZAS = { home: ['h1', '.v3i-losa', ['.v3i-losa', 1], ['.v3i-losa', 2], '.v3-comp'], explore: [R, [R, 1], [R, 2], [R, 3], [R, 4]], video: [R, [R, 1], [R, 2]], blog: ['a.v3-press.v3-rise', ['main img', 2]], ficha: ['h1', '.v3-shine'],
  chats: [['.conv', 0], ['.conv', 1], ['.conv', 2], ['.conv', 3]], chat: [0, 1, 2, 3, 4].map(i => ['.bubble', i]), academy: ['h1', 'pre.ac3-code', ['.ac-curso', 0], ['.ac-curso', 1], ['.ac-curso', 2]], curso: ['.ac-t-obj', '.ac-btn.pri'], business: ['.lvp-kpi', ['.lvp-kpi', 1], ['.lvp-kpi', 2], '.lvp-btn.lvp-pri'] };
fs.mkdirSync(OUT, { recursive: true });
const APP = ['home', 'explore', 'blog', 'video', 'ficha', 'chats', 'chat'];
Promise.all([APP.some(quiere) && app(), ['academy', 'curso', 'business'].some(quiere) && servidor()]).then(() => { fs.writeFileSync(MED, JSON.stringify(med)); process.exit(0); }, e => { console.error(e); process.exit(1); });
