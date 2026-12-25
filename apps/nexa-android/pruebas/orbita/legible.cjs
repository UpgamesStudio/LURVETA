/**
 * Órbita · ¿se lee? Todas las pantallas de muestra con la letra del teléfono al 100, 130, 160 y 200 %:
 *   - nada se corta, se sale de su botón o de su aro, ni se monta sobre otro texto;
 *   - cada texto tiene contraste AA (4,5 a 1; 3 a 1 si es grande) contra lo que de verdad tiene detrás, y los
 *     interruptores se distinguen de su tarjeta (3 a 1), también apagados.
 *   node apps/nexa-android/pruebas/orbita/legible.cjs            (Playwright: cd test/real && npm ci)
 *   CAPTURAS=carpeta …   → además guarda las capturas
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { navegador, contador } = require('../../../../test/real/util.js');
const BASE = path.join(__dirname, '..', '..'), CAPTURAS = process.env.CAPTURAS || '', LETRAS = [100, 130, 160, 200];
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };

function servir() {
  return new Promise(ok => {
    const srv = http.createServer((req, res) => {
      const f = path.join(BASE, path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, ''));
      if (!f.startsWith(BASE + path.sep)) { res.writeHead(403); return res.end(); }
      fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end('no'); } res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
    });
    srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}/pruebas/orbita/muestra.html`, cerrar: () => srv.close() }));
  });
}

/** Corre dentro de la página. → { cortes: [], contraste: [] } con lo que está mal */
function mide() {
  const rgba = c => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return [0, 0, 0, 0]; const v = m[1].split(/[ ,/]+/).map(Number); return [v[0], v[1], v[2], v[3] == null ? 1 : v[3]]; };
  const mezcla = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const luz = c => { const f = c.slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const contra = (a, b) => { a = luz(a); b = luz(b); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
  const pan = document.querySelector('.ob-pantalla:not([inert])'), W = innerWidth, cortes = new Set(), contraste = [], textos = [];
  /** El color que hay detrás: las capas con fondo, de atrás hacia adelante. Sobre una foto se supone lo peor: blanco. */
  const fondo = e => { const capas = []; for (let n = e; n; n = n.parentElement) { const b = rgba(getComputedStyle(n).backgroundColor); if (b[3] > 0) capas.push(b); if (b[3] === 1) break; if (n.classList.contains('ob-tarj')) { capas.push([255, 255, 255, 1]); break; } } return capas.reverse().reduce((c, x) => mezcla(x, c), [9, 9, 11, 1]); };
  const opacidad = e => { let o = 1; for (let n = e; n && n !== pan.parentElement; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; };
  const w = document.createTreeWalker(pan, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const e = n.parentElement, corto = n.data.trim().slice(0, 34);
    if (!corto || e.closest('.ob-solo-voz, [hidden], .ob-dial-sonda')) continue;
    const s = getComputedStyle(e), g = document.createRange(); g.selectNodeContents(n);
    const rs = [...g.getClientRects()].filter(r => r.width); if (!rs.length) continue;
    if (!e.closest('svg')) {   // los números dibujados dentro de un círculo no tienen «fondo» que leer
      const b = fondo(e), c = rgba(s.color), r = contra(mezcla([c[0], c[1], c[2], c[3] * opacidad(e)], b), b), z = parseFloat(s.fontSize), min = z >= 24 ? 3 : 4.5;
      if (r < min) contraste.push(`«${corto}» ${r.toFixed(1)} de ${min}`);
    }
    if (e.closest('.ob-tarjetas')) continue;
    if (e.closest('.ob-dial')) { if (+s.fontWeight === 500 && rs.some(q => q.right > W + 1)) cortes.add(`palabra del dial cortada «${corto}»`); continue; }
    const caja = e.closest('button, .ob-dentro, .ob-aviso, .ob-aj-problema'), a = caja && caja.getBoundingClientRect(), alto = parseFloat(s.fontSize);
    for (const q of rs) {
      const medio = (q.top + q.bottom) / 2;   // el alto del renglón lleva aire: cuenta la letra
      if (q.right > W - 8 || q.left < -.5) cortes.add(`fuera de la pantalla «${corto}»`);
      else if (a && (q.right > a.right + 1 || q.left < a.left - 1 || medio + alto * .4 > a.bottom + 1 || medio - alto * .4 < a.top - 1)) cortes.add(`se sale de su sitio «${corto}»`);
    }
    for (let p = e, i = 0; i < 4 && p && p !== pan; i++, p = p.parentElement) if (getComputedStyle(p).overflow !== 'visible' && (p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 3)) { cortes.add(`recortado «${corto}»`); break; }
    textos.push({ e, rs, corto });
  }
  const fijo = e => !!e.closest('.ob-pie, .ob-cab');
  textos.forEach((a, i) => { for (const b of textos.slice(i + 1)) if (fijo(a.e) === fijo(b.e) && a.rs.some(p => b.rs.some(q => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 3 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > Math.min(p.height, q.height) * .35))) cortes.add(`se montan «${a.corto}» y «${b.corto}»`); });
  for (const c of pan.querySelectorAll('.ob-centro-aro')) {
    const o = c.getBoundingClientRect(), d = c.querySelector('.ob-dentro'); if (!d) continue;
    for (const t of textos.filter(x => d.contains(x.e))) for (const q of t.rs) if (Math.hypot(Math.max(Math.abs(q.left - o.left - o.width / 2), Math.abs(q.right - o.left - o.width / 2)), Math.abs((q.top + q.bottom) / 2 - o.top - o.height / 2)) > o.width / 2 * .91) cortes.add(`cruza el aro «${t.corto}»`);
  }
  for (const i of pan.querySelectorAll('.ob-ajuste i')) { const b = fondo(i.parentElement), s = getComputedStyle(i, '::after'), p = rgba(getComputedStyle(i).backgroundColor), c = p[3] ? p : rgba(s.backgroundColor), r = contra(c, b); if (r < 3) contraste.push(`interruptor ${i.parentElement.getAttribute('aria-checked') === 'true' ? 'prendido' : 'apagado'} ${r.toFixed(1)} de 3`); }
  if (pan.scrollWidth > pan.clientWidth + 1) cortes.add('se desplaza hacia los lados');
  return { cortes: [...cortes], contraste: [...new Set(contraste)] };
}

(async () => {
  const c = contador('Nexa para Android · ¿se lee? (datos de muestra)'), srv = await servir(), nav = await navegador();
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'es-CO', bypassCSP: true });
  const abre = async (p, z) => {
    const pag = await ctx.newPage(); await pag.goto(`${srv.url}?p=${p}&t=0.6`);
    await pag.waitForFunction(() => window.muestra && window.muestra.listo, null, { polling: 40 });
    if (p === 'ajustes') await pag.evaluate(() => document.querySelectorAll('.ob-ajuste')[1].click());   // uno apagado, para medirlo
    if (z !== 100) await pag.addStyleTag({ content: `html, body, .ob-escena { -webkit-text-size-adjust: ${z}% !important; }` });
    await pag.waitForTimeout(260); return pag;
  };
  const una = await abre('inicio', 100), lista = await una.evaluate(() => window.muestra.lista); await una.close();
  const mal = {}, bajo = [], cola = LETRAS.flatMap(z => lista.map(p => [z, p]));
  await Promise.all(Array.from({ length: 6 }, async () => { for (let x; (x = cola.shift());) {
    const [z, p] = x, pag = await abre(p, z), r = await pag.evaluate(mide);
    if (r.cortes.length) (mal[z] = mal[z] || []).push(`${p}: ${r.cortes.join(' · ')}`);
    if (z === 100 && r.contraste.length) bajo.push(`${p}: ${r.contraste.join(' · ')}`);
    if (CAPTURAS && z !== 100) { fs.mkdirSync(CAPTURAS, { recursive: true }); await pag.screenshot({ path: path.join(CAPTURAS, `letra-${z}-${p}.png`) }); }
    await pag.close();
  } }));
  for (const z of LETRAS) c.prueba(`letra al ${z} %: las ${lista.length} pantallas se leen enteras`, !mal[z], (mal[z] || []).join(' | '));
  c.prueba('todo el texto y los interruptores tienen contraste AA', !bajo.length, bajo.join(' | '));
  await nav.close(); srv.cerrar(); process.exit(c.fin() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
