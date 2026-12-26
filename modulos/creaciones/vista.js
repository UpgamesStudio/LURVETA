/**
 * creaciones/vista.js — Cómo se ve cada creación: el mismo HTML dentro de la app y en el enlace compartido.
 * Todo lo que llega de la IA pasa por esc(); el único script es el nuestro. CSP: ver CABECERAS.
 */
'use strict';
const fs = require('node:fs'), path = require('node:path'), Pagina = require('./nucleo/pagina'), { esc, plata, cant } = Pagina;
const lee = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const FUENTE = `@font-face{font-family:Outfit;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, 'letras/outfit.woff2')).toString('base64')}) format("woff2");font-weight:100 900;font-display:swap}`;
// Página aislada: origen opaco, sin red, sin formularios. No puede leer la sesión de nadie ni mandar nada a ningún lado
const CSP = "sandbox allow-scripts allow-downloads; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src blob: data:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
const CABECERAS = { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin' };
let visor; const VISOR = () => (visor = visor || { js: lee('armado/visor.js'), css: lee('visor/visor.css'), html: lee('visor/visor.html') });
const TEMA = t => t === 'oscuro' || t === 'claro' ? ` data-theme="${t === 'oscuro' ? 'dark' : 'light'}"` : '';
const falta = s => esc(s).replace(/&#91;&#91;|\[\[/g, '<mark>').replace(/&#93;&#93;|\]\]/g, '</mark>');

const CSS_DOC = `
:root{--t:light-dark(#8a4b06,#F2A65A);--q:light-dark(#efe9df,#26262B)}body{padding:14px 24px 28px;max-width:760px;margin:auto}h1{font-size:26px;line-height:1.25;margin:0;letter-spacing:0;font-weight:500}.sub{color:var(--s);font-size:16px;line-height:22px;margin:0 0 14px}
/* Lámina 20: la hoja y las láminas, enteras y chicas; un toque las agranda para leerlas */
.mini,.l{position:relative}.am{position:absolute;inset:0;width:100%;height:100%;opacity:0;border:0;z-index:2}.am:focus-visible{opacity:1;background:none;outline:3px solid var(--t);outline-offset:3px;border-radius:20px;color:transparent}.mini{background:#fff;border-radius:28px;min-height:300px;max-height:300px;overflow:hidden}.mini .hoja{zoom:.5;padding:34px 32px;border-radius:0}.mini.g{max-height:none;min-height:0}.mini.g .hoja{zoom:1;padding:26px 22px}
.hoja{background:#fff;color:#1d1c1a;border-radius:20px;padding:26px 22px;font:400 15px/1.55 Calibri,Carlito,"Segoe UI",Roboto,sans-serif}.hoja h2{font-size:19px;color:var(--c);margin:22px 0 8px}.hoja h1{font-size:25px;font-weight:700;color:var(--c);margin:0 0 6px}.hoja p{margin:0 0 11px}.hoja ul,.hoja ol{padding-left:20px;margin:0 0 12px}.hoja ul{list-style:disc}.hoja ol{list-style:decimal}.hoja li{margin:0 0 6px}
.hoja .t{overflow-x:auto;margin:0 0 14px}.hoja table{border-collapse:collapse;width:100%;font-size:14px}.hoja th{background:var(--c);color:#fff;text-align:left;padding:7px 9px;font-weight:600}.hoja td{padding:7px 9px;border-bottom:1px solid #d9d3c9}.d{text-align:right!important;white-space:nowrap}.hoja .n{background:var(--k);border-left:3px solid var(--c);padding:9px 12px}.hoja .f{margin-top:42px;border-top:1px solid #1d1c1a;width:230px;padding-top:5px}
mark{background:#FFF2B3;color:#7a2209;border-radius:4px;padding:0 3px}.x{background:var(--p);border-radius:28px;padding:10px 12px;overflow-x:auto;margin:0 0 14px}.x table{border-collapse:collapse;width:100%}.x caption{text-align:left;font-weight:500;padding:10px 4px}.x table{border-spacing:0;border-collapse:separate}.x th{color:var(--s);font-weight:400;font-size:15.5px;text-align:left;padding:12px 10px}.x th,.x td{border:0;min-width:0}.x td{padding:11px 10px;font-size:18px;line-height:24px;font-weight:500}.x tfoot td{color:var(--t);font-size:19px;background:var(--q);padding:11px 10px}.x tfoot td:first-child{border-radius:18px 0 0 18px}.x tfoot td:last-child{border-radius:0 18px 18px 0}.pi{font-size:18.4px;line-height:27px;letter-spacing:-.1px;margin:20px 0 0}
.ls{display:grid;grid-template-columns:1fr 1fr;gap:10px 8px;align-items:start}.l{container-type:inline-size}.l>div{aspect-ratio:16/9;border-radius:14px;background:#FBFAF7;color:#1D1C1A;border-left:1.6cqw solid var(--c);padding:4.6cqw 5cqw;font:400 3.1cqw/1.35 Calibri,Carlito,Roboto,sans-serif;overflow:hidden}.l h2{font-size:4.6cqw;color:var(--c);margin:0 0 2.6cqw;font-weight:700}.l .pt{background:var(--c);color:#fff;display:flex;flex-direction:column;justify-content:center}.l .pt h2{color:#fff;font-size:6.6cqw;margin:0 0 1cqw}.l ul{list-style:disc;padding-left:4cqw;margin:0}.l li{margin:0 0 1.1cqw}.l .g{font-size:12cqw;font-weight:700;color:var(--c);line-height:1.1}.l .q{font-size:5cqw}.l .dd{display:grid;grid-template-columns:1fr 1fr;gap:2.4cqw}.l .dd>section{background:var(--k);border:0;border-radius:2cqw;padding:2cqw 2.6cqw}.l table{border-collapse:collapse;width:100%;font-size:2.5cqw}.l th{background:var(--c);color:#fff;text-align:left;padding:.9cqw 1.2cqw}.l td{padding:.9cqw 1.2cqw;border-bottom:1px solid #d9d3c9}.l .b{display:grid;grid-template-columns:auto 1fr auto;gap:1cqw 1.6cqw;align-items:center;font-size:2.7cqw}.l .b i{height:2.6cqw;background:var(--c);border-radius:1cqw}
.l.por,.l.g,.di,.ls .pi{grid-column:1/-1}.l.por>div,.l.g>div{border-radius:20px}.di{color:var(--s);font-size:16px;margin:0 4px 12px;position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.l.g+.di{position:static;width:auto;height:auto;clip-path:none}.di b{color:var(--ink);font-weight:500}.ls .pi{font-size:17px;line-height:24px;margin:2px 0 4px}.fa{margin:20px 0 0;font-size:17px;line-height:25px}.fa strong{color:var(--t);font-size:19px;font-weight:500;display:block;margin:0 0 4px}`;
const COL = { ambar: ['#8A4B06', '#FBE9D7'], azul: ['#1F55A0', '#E1ECFA'], verde: ['#1C6B41', '#DFF2E7'], coral: ['#A8331F', '#FBE3DF'], violeta: ['#5F3BB0', '#ECE5FA'] };
const tabla = (c, f, pie = '') => { const der = c.map((_, i) => i > 0 && f.every(r => /^[\s$€US%().,\d−–-]+$|^—$/.test(r[i]))); return `<div class="t" tabindex="0" role="region" aria-label="Tabla"><table><thead><tr>${c.map((x, i) => `<th scope="col"${der[i] ? ' class="d"' : ''}>${falta(x)}</th>`).join('')}</tr></thead><tbody>${f.map(r => `<tr>${r.map((x, i) => `<td${der[i] ? ' class="d"' : ''}>${falta(x)}</td>`).join('')}</tr>`).join('')}${pie}</tbody></table></div>`; };
const HOJA = {
    texto: b => b.parrafos.map(p => `<p>${falta(p)}</p>`).join(''), nota: b => `<p class="n">${falta(b.texto)}</p>`, hoja_nueva: () => '',
    puntos: b => `<ul>${b.puntos.map(p => `<li>${p.nombre && p.detalle ? `<b>${falta(p.nombre)}:</b> ${falta(p.detalle)}` : falta(p.nombre || p.detalle)}</li>`).join('')}</ul>`,
    pasos: b => `<ol>${b.pasos.map(p => `<li>${p.detalle ? `<b>${falta(p.que)}.</b> ${falta(p.detalle)}` : falta(p.que)}</li>`).join('')}</ol>`,
    tabla: b => tabla(b.columnas, b.filas), linea: b => tabla(['Cuándo', 'Qué'], b.momentos.map(m => [m.cuando, m.que])), datos: b => tabla(['Dato', 'Valor'], b.datos.map(x => [x.que, x.valor])),
    cuentas: b => tabla(['Qué', 'Cantidad', 'Precio', 'Valor'], b.items.map(x => [x.que, cant(x.cantidad), plata(x.precio, b.moneda), plata(x.cantidad * x.precio, b.moneda)]), [b.dp || b.ip ? ['Subtotal', b.sub] : 0, b.dp ? [`Descuento ${cant(b.dp)} %`, -b.desc] : 0, b.ip ? [`IVA ${cant(b.ip)} %`, b.iva] : 0, ['Total', b.total]].filter(Boolean).map(([t, v]) => `<tr><td colspan="3" class="d">${t}</td><td class="d"><b>${plata(v, b.moneda)}</b></td></tr>`).join('')),
    firmas: b => b.firmas.map(f => `<div class="f"><b>${falta(f.nombre)}</b>${f.cargo ? `<br>${falta(f.cargo)}` : ''}</div>`).join(''),
};
const LAM = {
    puntos: l => `<ul>${l.puntos.map(p => `<li>${falta(p)}</li>`).join('')}</ul>`, frase: l => `<p class="q">${falta(l.texto)}</p>`, cifra: l => `<p class="g">${falta(l.valor)}</p><p>${falta(l.explica)}</p>`,
    dos: l => `<div class="dd">${[l.izquierda, l.derecha].map(q => `<section><b>${falta(q.nombre)}</b><ul>${q.puntos.map(p => `<li>${falta(p)}</li>`).join('')}</ul></section>`).join('')}</div>`,
    linea: l => `<ul>${l.momentos.map(m => `<li><b>${falta(m.cuando)}</b> ${falta(m.que)}</li>`).join('')}</ul>`, tabla: l => tabla(l.columnas, l.filas),
    barras: l => { const mx = Math.max(...l.barras.map(b => b.valor)); return `<div class="b">${l.barras.map(b => `<span>${esc(b.nombre)}</span><i style="width:${(100 * b.valor / mx).toFixed(1)}%"></i><b>${cant(b.valor)}</b>`).join('')}</div>`; },
};
const NOMBRE = { word: 'Word', pdf: 'PDF', excel: 'Excel', presentacion: 'PowerPoint' };
function deDocumento(clase, j, tema) {
    const D = require('./nucleo/documentos'), H = require('./nucleo/hoja'); let o, sub = NOMBRE[clase], cuerpo;
    if (clase === 'excel') {
        o = H.limpiarHoja(j); const T = { suma: 'Total', promedio: 'Promedio', cuenta: 'Cuántos', maximo: 'Máximo', minimo: 'Mínimo' }, F = v => v.reduce((a, b) => a + b, 0), OP = { suma: F, promedio: v => F(v) / v.length, cuenta: v => v.length, maximo: v => Math.max(...v), minimo: v => Math.min(...v) };
        const di = (x, c) => x == null || (x.t == null && x.n == null) ? '' : x.t != null ? falta(x.t) : c.clase === 'plata' ? plata(x.n, o.moneda) : c.clase === 'porcentaje' ? cant(x.n * 100) + ' %' : c.clase === 'fecha' ? new Date((x.n - 25569) * 864e5).toLocaleDateString('es-CO', { timeZone: 'UTC' }) : cant(x.n);
        if (o.hojas.some(h => h.col.some(c => c.total || c.f))) sub += o.hojas.some(h => h.col.some(c => c.total)) ? ', el total se calcula solo' : ', se calcula solo';
        cuerpo = o.hojas.map(h => { const llenas = h.filas.filter(f => f.some(x => x && (x.t != null || x.n != null))), ver = llenas.slice(0, 100), der = h.col.map(c => c.clase !== 'texto'), pri = h.col.find(c => c.total); return `<div class="x" tabindex="0" role="region" aria-label="${esc(h.nombre)}"><table>${o.hojas.length > 1 ? `<caption>${esc(h.nombre)}</caption>` : ''}<thead><tr>${h.col.map((c, i) => `<th scope="col"${der[i] ? ' class="d"' : ''}>${esc(c.nombre)}</th>`).join('')}</tr></thead><tbody>${ver.map(f => `<tr>${f.map((x, i) => `<td${der[i] ? ' class="d"' : ''}>${di(x, h.col[i])}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${h.col.length}">Lista para llenar: ${h.filas.length} filas.</td></tr>`}</tbody>${pri && llenas.length ? `<tfoot><tr>${h.col.map((c, i) => { const v = c.total ? llenas.map(f => f[i]?.n).filter(x => x != null) : []; return `<td${der[i] ? ' class="d"' : ''}>${c.total ? v.length ? di({ n: OP[c.total](v) }, c.total === 'cuenta' ? { clase: 'numero' } : c) : '' : i === 0 ? T[pri.total] : ''}</td>`; }).join('')}</tr></tfoot>` : ''}</table></div>`; }).join('') + (sub.includes('el total') ? `<p class="pi">Di «${/gasto/i.test(o.titulo) ? 'agrégale el celular, 45 mil» y lo sumo' : 'agrégale otra fila» y la sumo'}.</p>` : '');
        cuerpo = cuerpo.replace(/\$[ \u00a0](?=[\d.-])/g, '$');
    } else if (clase === 'presentacion') {
        o = D.limpiarPres(j); sub += `, ${o.laminas.length + 1} láminas`;
        const una = (dentro, n, cl, dice) => `<div class="l${cl}">${dentro}<button class="am" type="button" aria-expanded="false" aria-label="Lámina ${n}, en grande"></button></div><p class="di">${dice}</p>`, nota = '<p class="pi">Cada lámina trae en las notas lo que puedes decir.</p>';
        cuerpo = '<div class="ls">' + una(`<div class="pt"><h2>${falta(o.titulo)}</h2><p>${falta(o.subtitulo)}</p></div>`, 1, ' por', 'Portada') + o.laminas.map((l, i) => una(`<div>${l.titulo ? `<h2>${falta(l.titulo)}</h2>` : ''}${LAM[l.tipo](l)}</div>`, i + 2, '', l.decir ? `<b>Para decir:</b> ${falta(l.decir)}` : '') + (i === 3 && o.laminas.length > 4 ? nota : '')).join('') + (o.laminas.length > 4 ? '' : nota) + '</div>';
    } else {
        o = D.limpiarDoc(j); const carta = o.clase === 'carta';
        cuerpo = `<div class="mini"><article class="hoja">${carta ? '' : `<h1>${falta(o.titulo)}</h1>`}${o.subtitulo ? `<p>${falta(o.subtitulo)}</p>` : ''}${o.lugar_y_fecha ? `<p>${falta(o.lugar_y_fecha)}</p>` : ''}${o.bloques.map(b => (b.titulo ? `<h2>${falta(b.titulo)}</h2>` : '') + HOJA[b.tipo](b)).join('')}</article><button class="am" type="button" aria-expanded="false" aria-label="La hoja, en grande"></button></div>`;
    }
    const [c, k] = COL[o.color] || COL.ambar, f = o.faltan || D.leer && [], faltan = clase === 'excel' ? [] : f;
    return `<!doctype html><html lang="es"${TEMA(tema)}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(o.titulo.replace(/\[\[|\]\]/g, ''))}</title><style>${FUENTE}${lee('nucleo/pagina.css')}${CSS_DOC}:root{--c:${c};--k:${k}}</style></head><body><h1>${falta(o.titulo)}</h1><p class="sub">${sub}</p>${cuerpo}${faltan.length ? `<aside class="fa"><strong>${faltan.length === 1 ? 'Falta un dato' : `Faltan ${faltan.length} datos`}</strong>${esc(faltan.join(', ').replace(/, ([^,]*)$/, ' y $1').replace(/^./, x => x.toUpperCase()))}. ${faltan.length === 1 ? 'Dímelo y lo pongo' : 'Dímelos y los pongo'}.</aside>` : ''}<script>document.querySelectorAll('.am').forEach(b=>b.onclick=()=>b.setAttribute('aria-expanded',b.parentNode.classList.toggle('g')))</script></body></html>`;
}
function deModelo(j, tema, pie) {
    const v = VISOR();
    return `<!doctype html><html lang="es"${TEMA(tema)}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(j.nombre)}</title><style>${FUENTE}${v.css}</style></head>${v.html.replace('%PIE%', () => `Lo hizo una inteligencia artificial: las medidas son orientativas. Revísalas antes de fabricar algo.${pie}`)}<script type="application/json" id="datos">${JSON.stringify(j).replace(/</g, '\\u003c')}</script><script>${v.js}</script></body></html>`;
}
/**
 * light-dark() no existe en los WebView de antes de 2024: se resuelve aquí. Con tema fijo queda ese color; sin tema, el claro y un
 * @media con los oscuros (todos los light-dark de estas hojas están en variables de :root).
 */
function temas(t, tema) {
    const saca = (s, k) => { let r = '', i = 0; for (;;) { const a = s.indexOf('light-dark(', i); if (a < 0) return r + s.slice(i); r += s.slice(i, a); let n = 0, p = [], d = a + 11, e = d; for (; e < s.length; e++) { const c = s[e]; if (c === '(') n++; else if (c === ')' && n-- === 0) break; else if (c === ',' && n === 0) { p.push(s.slice(d, e)); d = e + 1; } } p.push(s.slice(d, e)); r += p[k].trim(); i = e + 1; } };
    return t.replace(/<style>([\s\S]*?)<\/style>/, (_, css) => { if (tema) return `<style>${saca(css, tema === 'oscuro' ? 1 : 0)}</style>`; const osc = (css.match(/:root\{[^}]*light-dark\([^}]*\}/g) || []).map(r => saca(r, 1)).join(''); return `<style>${saca(css, 0)}@media(prefers-color-scheme:dark){${osc}}</style>`; });
}
/** El HTML completo de una creación. */
const html = (c, o = {}) => { const t = arma(c, o); return t && temas(t, o.tema === 'oscuro' || o.tema === 'claro' ? o.tema : ''); };
function arma(c, { tema = '', pie = '', vence = '' } = {}) {
    if (c.clase === 'pagina') { const r = Pagina.crear(c.json, { fuente: FUENTE, vence, pie }); return r.ok ? r.html.replace('<html lang="es">', () => `<html lang="es"${TEMA(tema)}>`) : null; }
    return c.clase === 'modelo' ? deModelo(c.json, tema, pie) : deDocumento(c.clase, c.json, tema);
}
module.exports = { html, CABECERAS, CSP };
