#!/usr/bin/env node
/**
 * Graba las pantallas reales de Lurveta funcionando, con el juego de ejemplo «Ceniza» → capturas/<cinta>/NNN.jpg
 * y capturas/cintas.json: por cinta, [instante en cuadros de 1/30 s, foto]. Solo se fotografía lo que cambia; las animaciones de CSS se adelantan a mano.
 * App y chats: ../creadores/capturar.js (API simulada). Academy, Blogs y Business: el servidor real en local (scripts/academy-local.js).
 *   npm ci && node capturar.js [cinta…]     (la de Nexa: cd ../nexa-futuro && node capturar.js ceniza)
 */
'use strict';
const mongoose = require('mongoose'), path = require('path'), fs = require('fs');
const { abrir } = require('../creadores/capturar'), { levantar } = require('../../scripts/academy-local');
const OUT = path.resolve(process.env.SALIDA || path.join(__dirname, 'capturas')), IDX = path.join(OUT, 'cintas.json'), ARTE = path.join(__dirname, '../../public/portada/v3'), solo = process.argv.slice(2), quiere = n => !solo.length || solo.includes(n);
const real = ms => new Promise(r => setTimeout(r, ms)), min = m => new Date(Date.now() - m * 6e4).toISOString(), arte = n => `https://res.cloudinary.com/demo/image/upload/${n}.webp`;
const cintas = fs.existsSync(IDX) ? JSON.parse(fs.readFileSync(IDX)) : {};
const RITMO = [2, 1, 2, 1, 1, 3, 1, 2, 1, 2, 1, 1, 2, 4];   // cuadros entre tecla y tecla

/** Una cinta: reloj propio en cuadros de 1/30 s. foto() guarda; pasa(n) deja correr; anima(n) guarda cada cuadro mientras se mueve algo. */
function cinta(p, n, virtual) {
  const dir = path.join(OUT, n), L = []; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); let t = 0;
  const avanza = k => p.evaluate(ms => document.getAnimations().forEach(a => { if (a.playState === 'finished') return; a.pause(); a._t = (a._t || 0) + ms; const f = a.effect?.getComputedTiming().endTime; if (f < 1e9 && a._t >= f) { try { a.finish(); } catch (_) {} } else a.currentTime = a._t; }), k * 1000 / 30);
  const c = { pagina: p, get t() { return t; },
    async foto() { await avanza(0); if (c.antes) await c.antes(); await real(90);   // que el navegador termine de pintar a esta densidad
      fs.writeFileSync(path.join(dir, `${String(L.length).padStart(3, '0')}.jpg`), await p.screenshot({ type: 'jpeg', quality: 93, caret: 'initial' })); L.push([t, L.length]); },
    async pasa(k) { await avanza(k); if (virtual) await p.clock.runFor(Math.round(k * 1000 / 30)); t += k; },
    async anima(k) { for (let i = 0; i < k; i++) { await c.foto(); await c.pasa(1); } await c.foto(); },
    async teclea(texto, por = 1, ritmo = RITMO) { for (let i = 0; i < texto.length; i += por) { await p.keyboard.type(texto.slice(i, i + por)); await c.foto(); await c.pasa(ritmo[(i / por) % ritmo.length]); } },
    async baja(px, k, sel) { const y0 = await p.evaluate(s => (s ? document.querySelector(s) : document.scrollingElement).scrollTop, sel); for (let i = 1; i <= k; i++) { const u = i / k, s = u * u * (3 - 2 * u); await p.evaluate(([s, y]) => { (s ? document.querySelector(s) : document.scrollingElement).scrollTo({ top: y, behavior: 'instant' }); }, [sel, y0 + px * s]); await c.foto(); await c.pasa(1); } },
    fin() { cintas[n] = L; console.log(n, L.length, 'fotos,', (t / 30).toFixed(1), 's'); } };
  return c;
}

// ── la app en el teléfono ──
async function telefono(nombre, f, extra) {
  if (!quiere(nombre)) return; const { web, b, ctx: base } = await abrir(extra);
  const ctx = base, p = await ctx.newPage(); p.on('pageerror', e => console.warn(nombre, e.message)); await p.clock.install({ time: new Date() });
  try { const c = cinta(p, nombre, true); c.antes = () => limpia(p); await f(c, p, web); c.fin(); } finally { await b.close(); web.cerrar(); }
}
async function inicio(p, web, s) {
  await p.goto(`${web.url}/public/biblioteca.html`, { waitUntil: 'domcontentloaded' }); await real(4000); await p.evaluate(() => document.getElementById('preloader')?.remove());
  await p.locator('#v3-banner [data-a="banner-cerrar"]').click({ timeout: 2000 }).catch(() => {}); await p.evaluate(s => window.LurvetaV3.ir(s), s); await real(3500); await limpia(p); await p.evaluate(() => document.fonts.ready);
  await p.clock.pauseAt(new Date(Date.now() + 6e4)); await limpia(p); await p.evaluate(() => document.getAnimations().forEach(a => { try { a.finish(); } catch (_) {} }));
}
const limpia = p => p.evaluate(() => { if (!document.querySelector('#v3app')) return; document.querySelectorAll('.v3-toast').forEach(e => e.remove()); const w = document.createTreeWalker(document.querySelector('#v3app'), 4); while (w.nextNode()) w.currentNode.data = w.currentNode.data.replace(' · 0 vistas', '').replace(/^0 descargas$/, ''); if (!document.getElementById('sinaro')) document.head.insertAdjacentHTML('beforeend', '<style id="sinaro">*{outline:none!important}</style>'); });
const toca = (p, sel) => p.evaluate(s => document.querySelector(s).click(), sel);

const APP = [
  ['home', async (c, p, web) => { await inicio(p, web, 'home'); for (let i = 0; i < 400 && !/comparte/.test(await p.textContent('#v3-frase')); i++) await p.clock.runFor(100); await p.clock.runFor(700); await p.evaluate(() => document.getAnimations().forEach(a => { try { a.finish(); } catch (_) {} })); await c.foto(); await c.pasa(20); await p.focus('#nx-home'); await c.teclea('Ceniza', 1, [3]); await c.pasa(30); }],
  ['publicar', async (c, p, web) => {
    await inicio(p, web, 'home'); await toca(p, '#v3app [data-a="publicar"]'); await real(400); await c.pasa(40); await c.foto(); await c.pasa(8);
    await toca(p, '[data-a="pub-cat"][data-k="Juego"]'); await real(150); await c.anima(18);
    await p.click('#pub-t'); await c.teclea('Ceniza', 1, [2]); await p.click('#pub-d'); await c.teclea('Un viaje en silencio por un mundo que se apaga. Decide qué salvar antes de que caiga la última luz.', 3, [1]); await c.pasa(4);
    await p.evaluate(u => { document.getElementById('pf-addImage').value = u; window.scrollTo(0, 0); }, arte('ceniza')); await toca(p, '[data-a="pub-sig"]'); await real(200); await toca(p, '[data-a="pub-atras"]'); await real(500); await p.evaluate(() => document.getAnimations().forEach(a => { try { a.finish(); } catch (_) {} })); await c.foto(); await c.pasa(16);
    const sube = async k => { await p.evaluate(k => { const $ = i => document.getElementById(i); $('pf-arc').hidden = false; $('pf-arc').dataset.estado = k < 100 ? 'subiendo' : 'listo'; $('pf-arc-nombre').textContent = 'ceniza-1.0.apk'; $('pf-arc-tam').textContent = '412 MB'; $('pf-arc-relleno').style.width = k + '%'; $('pf-arc-estado').textContent = k < 100 ? `Subiendo… ${k} %` : 'Archivo listo';
      const b = document.querySelector('[data-v3arc="barra"]'), x = document.querySelector('[data-v3arc="texto"]'); if (b) { b.style.transition = 'none'; b.style.width = k + '%'; x.textContent = $('pf-arc-estado').textContent; } }, k); };
    await sube(0); await toca(p, '[data-a="pub-sig"]'); await real(200); await c.anima(12); for (let i = 1; i <= 30; i++) { const u = i / 30; await sube(Math.round(100 * u * u * (3 - 2 * u))); await c.foto(); await c.pasa(1); } await c.pasa(6);
    await p.evaluate(() => { const v = window.UGArchivoPub || {}; window.UGArchivoPub = { ...v, archivoId: () => 'a1', mensaje: () => '' }; const x = document.querySelector('[data-pub^="pub-x-"]'); if (x) { x.value = 'Android'; } const t = [...document.querySelectorAll('[data-pub^="pub-x-"]')].find(e => e.tagName === 'INPUT'); if (t) t.value = '412 MB'; });
    await toca(p, '[data-a="pub-sig"]'); await real(300); await c.anima(24); await c.pasa(4);
    await p.evaluate(() => { window.pfSubirJuego = async () => { document.getElementById('pf-addTitle').value = ''; }; const m = document.querySelector('[data-a="pub-declara"]'); m?.click(); }); await real(200); await c.baja(420, 16, '#v3app main'); await c.pasa(4); await toca(p, '[data-a="pub-enviar"]'); await real(400); await c.anima(26); await c.pasa(20); }],
  ['ficha', async (c, p, web) => { await inicio(p, web, 'explore'); await c.foto(); await c.pasa(4); await c.baja(330, 26, '#v3app main'); await c.pasa(3); await c.baja(-330, 16, '#v3app main'); await c.pasa(4);
    await toca(p, '#v3app main [data-a="abrir"]'); await real(300); await limpia(p); await c.anima(26); await c.pasa(20); await p.evaluate(() => { window.open = () => null; }); await toca(p, '#v3app [data-a="descargar"]'); await real(150); await limpia(p); await c.anima(50); await c.baja(300, 30, '#v3app main'); }],
  ['video', async (c, p, web) => { await inicio(p, web, 'explore'); await p.evaluate(() => window.LurvetaV3.ir('video')); await real(200); await limpia(p); await c.anima(26); await c.pasa(8); await c.baja(420, 45, '#v3app main'); }],
  ['chat', async (c, p, web) => { CHAT.lista = CHAT.lista.slice(0, 2); await p.goto(`${web.url}/public/chats.html`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#list .conv', { timeout: 15000 }); await real(1200); await p.click('#list .conv'); await real(1500); await p.clock.pauseAt(new Date(Date.now() + 6e4)); await real(300);
    const poll = async () => { await p.evaluate(() => pollMsgs()); await real(250); }, llega = async (de, texto) => { CHAT.escribe = false; CHAT.pon(de, texto); await poll(); await c.anima(12); };
    await poll(); await c.foto(); CHAT.escribe = true; await poll(); await c.anima(22); await llega('norte', 'Acabo de terminar Ceniza. No tengo palabras.'); await c.pasa(4);
    await p.evaluate(() => { startPoll = () => {}; stopPoll(); }); await p.focus('#inp'); await c.teclea('¡Gracias! Fueron dos años de trabajo', 2, [1, 1, 2]); await p.evaluate(() => send()); await real(300); await c.anima(12); await c.pasa(6); CHAT.escribe = true; await poll(); await c.anima(16); await llega('norte', 'Se nota. El mundo tiene que verlo'); await c.pasa(20); }, r => CHAT.responde(r)],
];
const CHAT = { escribe: false, lista: [['marea', '¿Pudiste probarlo anoche?', 9], ['norte', 'Sí. Me quedé hasta las tres', 8]].map(([de, texto, m], i) => ({ id: 'm' + i, de, para: de === 'marea' ? 'norte' : 'marea', texto, fecha: min(m), leido: true })),
  pon(de, texto) { const m = { id: 'm' + this.lista.length, de, para: de === 'marea' ? 'norte' : 'marea', texto, fecha: new Date().toISOString(), leido: true }; this.lista.push(m); return m; },
  responde(r) { const conv = [['norte', 'Sí. Me quedé hasta las tres', 'pulso'], ['valeria.dev', 'Mañana subo el video del proceso', 'orbita'], ['tomas_r', 'Ese cielo está brutal', 'forja']].map(([contacto, texto, a], i) => ({ contacto, avatar: arte(a), online: i < 2, noLeidos: 0, ultimoMensaje: { de: contacto, texto, fecha: min(8 + 20 * i) } }));
    return r === '/chat/conversaciones' ? { success: true, conversaciones: conv } : r.startsWith('/chat/contacto/') ? { success: true, contacto: { usuario: 'norte', avatar: arte('pulso'), online: true, puedeChatear: true, yoSigo: true, meSigue: true, existe: true } }
      : r === '/chat/enviar' ? { success: true, mensaje: this.pon('marea', '¡Gracias! Fueron dos años de trabajo') } : r.startsWith('/chat/mensajes/') ? { success: true, mensajes: this.lista, cursor: Date.now(), hayMas: false, escribiendo: this.escribe } : r === '/grupos/mios' ? { success: true, grupos: [] } : null; } };

// ── Academy, Blogs y Business en el computador ──
async function computador() {
  if (!['codigo', 'blog', 'business'].some(quiere)) return;
  const S = await levantar({ puerto: 10094, silencioso: true, replica: true, env: { BUSINESS_EXPERIENCE_ENABLED: '1', GROQ_API_KEY: '', RESEND_API_KEY: '' } }), { b, web } = await abrir(), t = S.tokens.anual;
  const post = async (r, body, method = 'POST') => { const x = await S.pedir(r, { method, token: t, body }); if (x.status > 299) console.warn(r, x.status, x.d); return x.d; };
  const pagina = async () => { const c = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2.5, serviceWorkers: 'block', locale: 'es-CO' }); await c.addInitScript(t => { localStorage.setItem('token', t); localStorage.setItem('user_admin', 'marea'); localStorage.setItem('ug_modo', 'oscuro'); localStorage.setItem('lv3app', '1'); }, t);
    await c.route('**/res.cloudinary.com/**', r => { const f = path.join(ARTE, path.basename(new URL(r.request().url()).pathname)); return fs.existsSync(f) ? r.fulfill({ contentType: 'image/webp', body: fs.readFileSync(f) }) : r.abort(); }); const p = await c.newPage(); p.on('pageerror', e => console.warn('página:', e.message)); return p; };
  const nombres = p => p.evaluate(() => { document.querySelectorAll('.ac-chip.prueba').forEach(e => e.remove()); const w = document.createTreeWalker(document.body, 4); while (w.nextNode()) w.currentNode.data = w.currentNode.data.replace(/\[PRUEBA\]\s*/g, '').replace(/\b(anual|mensual|semanal|estudiante)\b/g, x => ({ anual: 'marea', mensual: 'norte', semanal: 'valeria', estudiante: 'tomas' })[x]); });
  try {
    const ws = (await post('/business/me/experience', { modo: 'business', nombre: 'Estudio Marea' }, 'PATCH')).workspace?.id;
    await mongoose.connect(S.uri); const db = mongoose.connection, dia = n => new Date(Date.now() - 5 * 36e5 - n * 864e5).toISOString().slice(0, 10), J = ['Ceniza', 'Órbita', 'Pulso'];
    const { insertedIds } = await db.collection('juegos').insertMany(J.map((title, i) => ({ usuario: 'anual', title, link: 'https://example.test', linkStatus: 'online', status: 'aprobado', category: i < 2 ? 'Juego' : 'Apps', image: arte(['ceniza', 'orbita', 'pulso'][i]), descargasEfectivas: [486, 141, 63][i], likesCount: 9, createdAt: new Date() })));
    for (let i = 0; i < 3; i++) await db.collection('stats_items').insertMany(Array.from({ length: 29 }, (_, n) => { const d = Math.round((34 - n) * (1 + .35 * Math.sin(n * 1.9 + i)) / (1 + i * 1.7)); return { _id: `${insertedIds[i]}:${dia(n + 1)}`, itemId: String(insertedIds[i]), autor: 'anual', dia: dia(n + 1), v: d * 5 + n % 4, d, g: 0, fecha: new Date() }; }));
    await db.collection('usuarios').updateMany({}, { $set: { emailVerificado: true } }); await mongoose.disconnect();
    await Promise.all([
      quiere('codigo') && (async () => { const p = await pagina(); await p.goto(`${S.url}/public/academy.html?c=python-professional&s=m01s01`); await p.waitForFunction(() => /Python listo/.test(document.body.textContent), null, { timeout: 40000 }); await real(1500); await nombres(p); await p.addStyleTag({ content: '.ac-btn.sm.txt{display:none!important}#ac-ed textarea{caret-color:transparent!important}' });
        const c = cinta(p, 'codigo'); await p.click('#ac-ed textarea'); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); await c.foto(); await c.pasa(10);
        for (const l of ['luz = 100\n', 'while luz > 0:\n', 'print("Ceniza:", luz)\n', 'luz = luz - 25']) await c.teclea(l); await c.pasa(12);
        await p.click('[data-run]'); await real(1500); await c.anima(6); await c.pasa(60); c.texto = await p.$eval('#ac-ed textarea', e => e.value); console.log(c.texto, '\n→', await p.$eval('.ac-consola', e => e.innerText)); c.fin(); })(),
      quiere('blog') && (async () => { const { blog } = await post('/blogs', { direccion: 'cuaderno-de-marea', titulo: 'Cuaderno de marea', descripcion: 'Diario de un juego hecho con paciencia.', proposito: 'Diario personal', temas: ['Videojuegos'], tema: 'gamer', aceptaTerminos: true });
        for (const [titulo, a, resumen] of [['Diario de una forja', 'forja', 'Semana doce.'], ['Escribir mundos pequeños', 'orbita', 'Menos mapa, más historia.'], ['La luz que no se ve', 'ceniza', 'Cómo una sola lámpara cambió todo nuestro juego.']]) await post(`/blogs/${blog.id}/entradas`, { tipo: 'entrada', titulo, resumen, portada: arte(a), etiquetas: ['proceso'], estado: 'publicada', bloques: [{ tipo: 'texto', texto: resumen }, { tipo: 'texto', texto: 'Durante meses el cielo de Ceniza fue gris. Un día apagamos todas las luces menos una, y el mundo entero empezó a contar algo.' }] });
        const p = await pagina(), c = cinta(p, 'blog'); await p.goto(`${S.url}/b/cuaderno-de-marea/`); await real(2500); await nombres(p); await c.foto(); await c.pasa(4); await c.baja(130, 26); await c.pasa(4);
        await p.goto(`${S.url}/b/cuaderno-de-marea/e/la-luz-que-no-se-ve`); await real(2500); await nombres(p); await c.foto(); await c.pasa(4); await c.baja(330, 56); c.fin(); })(),
      quiere('business') && (async () => { for (const [i, d] of ['Juego · lanzamiento de primavera', 'Juego · arte y niveles', 'App · nueva interfaz'].entries()) await post(`/business/ws/${ws}/proyectos`, { nombre: J[i], descripcion: d });
        const p = await pagina(), c = cinta(p, 'business'), ve = async n => { await p.getByRole('button', { name: n, exact: true }).first().click(); await real(1500); await nombres(p); await p.evaluate(() => { [...document.querySelectorAll('.lvp-kpi')].find(e => /Ingresos/.test(e.textContent))?.remove(); document.querySelectorAll('button').forEach(b => { if (/Quitar acceso/.test(b.textContent)) b.style.display = 'none'; }); document.querySelectorAll('table').forEach(t => { const k = [...t.rows[0].cells].findIndex(c => /Ingresos/.test(c.textContent)); if (k > 0) [...t.rows].forEach(r => r.cells[k].remove()); }); const x = document.getElementById('lvp-desc'); if (x) x.textContent = x.textContent.replace('Vistas, descargas e ingresos', 'Vistas y descargas'); }); };
        for (const [u, rol] of [['mensual', 'admin'], ['semanal', 'colaborador'], ['estudiante', 'analista']]) { const m = (await post(`/business/ws/${ws}/miembros`, { usuario: u, rol })).miembro; await S.pedir(`/business/invitaciones/${m?.id}/aceptar`, { method: 'POST', token: S.tokens[u], body: {} }).then(x => x.status > 299 && console.warn('invitación', x.status, x.d)); }
        await p.goto(`${S.url}/public/business.html`); await real(5000); await ve('Proyectos'); await c.foto(); await c.pasa(4); await c.baja(420, 26); await c.pasa(8); await ve('Analítica'); await ve('7 días'); await c.foto(); await c.pasa(16); await ve('30 días'); await c.foto(); await c.pasa(40); await ve('Equipo'); await c.foto(); await c.pasa(30); c.fin(); })(),
    ]);
  } finally { await b.close(); web.cerrar(); await S.cerrar(); }
}
const guarda = () => fs.writeFileSync(IDX, JSON.stringify(cintas));
module.exports = { cinta, telefono, inicio, limpia, toca, real, arte, min, quiere, guarda, CHAT, ARTE };
fs.mkdirSync(OUT, { recursive: true });
if (require.main === module) Promise.all([computador(), ...[0, 1].map(async k => { for (const [i, [n, f, extra]] of APP.entries()) if (i % 2 === k) await telefono(n, f, extra); })]).then(() => { guarda(); process.exit(0); }, e => { console.error(e); process.exit(1); });
