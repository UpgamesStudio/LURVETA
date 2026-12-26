'use strict';
// JSON de la IA → página. La IA nunca escribe HTML: todo texto se escapa y cada bloque lo dibuja este archivo.
const { COLORES } = require('./esquema-pagina');
const { revisar } = require('./filtro');
const esc = s => String(s ?? '').replace(/[&<>"'`]/g, c => '&#' + c.charCodeAt(0) + ';');
const txt = (s, n) => { s = typeof s === 'string' || typeof s === 'number' ? String(s).replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim() : ''; return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
const num = v => { const n = typeof v === 'string' ? parseFloat(v.replace(/[^\d.,-]/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')) : v; return Number.isFinite(n) ? n : null; };
const arr = (v, n) => (Array.isArray(v) ? v : []).slice(0, n);
const tit = b => txt(b.titulo, 90);

// Cada bloque: limpia → null si no queda nada útil. Un bloque malo se cae solo, nunca tumba la página.
const LIMPIA = {
  texto: b => { const p = arr(b.parrafos, 8).map(x => txt(x, 900)).filter(Boolean); return p.length && { titulo: tit(b), parrafos: p }; },
  puntos: b => { const p = arr(b.puntos, 14).map(x => ({ nombre: txt(x?.nombre, 80), detalle: txt(x?.detalle, 400) })).filter(x => x.nombre || x.detalle); return p.length && { titulo: tit(b), puntos: p }; },
  pasos: b => { const p = arr(b.pasos, 20).map(x => typeof x === 'string' ? { que: txt(x, 200), detalle: '' } : { que: txt(x?.que, 200), detalle: txt(x?.detalle, 400) }).filter(x => x.que); return p.length && { titulo: tit(b), pasos: p }; },
  ciclo: b => { const e = arr(b.etapas, 8).map(x => ({ nombre: txt(x?.nombre, 40), detalle: txt(x?.detalle, 300) })).filter(x => x.nombre); return e.length >= 3 ? { titulo: tit(b), etapas: e } : e.length ? { cambia: 'puntos', titulo: tit(b), puntos: e } : null; },
  linea: b => { const m = arr(b.momentos, 20).map(x => ({ cuando: txt(x?.cuando, 40), que: txt(x?.que, 300) })).filter(x => x.que); return m.length && { titulo: tit(b), momentos: m }; },
  tabla: b => { const c = arr(b.columnas, 5).map(x => txt(x, 40)); const f = arr(b.filas, 20).map(r => c.map((_, i) => txt(arr(r, 9)[i], 160) || '—')).filter(r => r.some(x => x !== '—')); return c.length > 1 && f.length && { titulo: tit(b), columnas: c, filas: f }; },
  barras: b => { const l = arr(b.barras, 12).map(x => ({ nombre: txt(x?.nombre, 50), valor: num(x?.valor) })).filter(x => x.nombre && x.valor != null && x.valor >= 0); return l.length > 1 && l.some(x => x.valor > 0) && { titulo: tit(b), unidad: txt(b.unidad, 20), barras: l }; },
  cifras: b => { const c = arr(b.cifras, 4).map(x => ({ valor: txt(x?.valor, 18), que: txt(x?.que, 90) })).filter(x => x.valor && x.que); return c.length && { cifras: c }; },
  formula: b => { const f = txt(b.formula, 120); return f && { formula: f, se_lee: txt(b.se_lee, 200) || f, explica: txt(b.explica, 500) }; },
  cuentas: b => {
    const it = arr(b.items, 40).map(x => ({ que: txt(x?.que, 120), cantidad: num(x?.cantidad) ?? 1, precio: num(x?.precio) })).filter(x => x.que && x.precio != null && x.precio >= 0 && x.cantidad > 0);
    if (!it.length) return null;
    const pct = v => { const n = num(v); return n > 0 && n <= 100 ? n : 0; };
    const sub = it.reduce((s, x) => s + x.cantidad * x.precio, 0), desc = sub * pct(b.descuento_pct) / 100, iva = (sub - desc) * pct(b.iva_pct) / 100;
    return { titulo: tit(b), moneda: ['COP', 'USD', 'EUR', 'MXN', 'PEN', 'CLP', 'ARS'].includes(b.moneda) ? b.moneda : 'COP', items: it, dp: pct(b.descuento_pct), ip: pct(b.iva_pct), sub, desc, iva, total: sub - desc + iva, nota: txt(b.nota, 300) };
  },
  preguntas: b => { const q = arr(b.preguntas, 12).map(x => ({ pregunta: txt(x?.pregunta, 240), opciones: arr(x?.opciones, 5).map(o => txt(o, 140)).filter(Boolean), correcta: x?.correcta, porque: txt(x?.porque, 300) })).filter(x => x.pregunta && x.opciones.length > 1 && Number.isInteger(x.correcta) && x.correcta >= 0 && x.correcta < x.opciones.length); return q.length && { titulo: tit(b), preguntas: q }; },
  evento: b => { const f = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || '') && !isNaN(Date.parse(b.fecha)) ? b.fecha : '', h = /^([01]\d|2[0-3]):[0-5]\d$/.test(b.hora || '') ? b.hora : ''; const l = txt(b.lugar, 160), n = txt(b.nota, 200); return (f || h || l) && { fecha: f, hora: h, lugar: l, nota: n }; },
  marcar: b => { const c = arr(b.cosas, 40).map(x => txt(x, 160)).filter(Boolean); return c.length && { titulo: tit(b), cosas: c }; },
  nota: b => { const t = txt(b.texto, 400); return t && { texto: t }; },
};
function limpiar(j) {
  const o = j && typeof j === 'object' && !Array.isArray(j) ? j : {}, caidos = [];
  const bloques = arr(o.bloques, 14).map(b => { const f = Object.hasOwn(LIMPIA, b?.tipo) && LIMPIA[b.tipo]; const r = f && f(b); if (!r) { caidos.push(String(b?.tipo)); return null; } const { cambia, ...x } = r; return { tipo: cambia || b.tipo, ...x }; }).filter(Boolean);
  // el total lo dice el código, nunca la IA
  const cu = bloques.find(b => b.tipo === 'cuentas'); let voz = txt(o.voz, 420); if (cu) voz = `${voz} El total es ${cant(cu.total)} ${{ COP: 'pesos', USD: 'dólares', EUR: 'euros', PEN: 'soles' }[cu.moneda] || 'pesos'}.`.trim();
  return { titulo: txt(o.titulo, 90) || 'Página de Nexa', bajada: txt(o.bajada, 240), color: COLORES.includes(o.color) ? o.color : 'ambar', voz, faltan: arr(o.faltan, 4).map(x => txt(x, 80)).filter(Boolean), bloques, caidos };
}
const plata = (n, m) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: m, maximumFractionDigits: ['USD', 'EUR', 'PEN', 'MXN'].includes(m) ? 2 : 0, minimumFractionDigits: 0 }).format(n).replace(/\u00a0/g, ' ');
const cant = n => new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(n);
const dia = f => { const s = new Date(f + 'T12:00:00Z').toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(',', ''); return s[0].toUpperCase() + s.slice(1); };
const hora = h => { const [a, b] = h.split(':').map(Number); return `${a % 12 || 12}:${String(b).padStart(2, '0')} ${a < 12 ? 'a. m.' : 'p. m.'}`; };
const h2 = t => t ? `<h2>${esc(t)}</h2>` : '';
let uid = 0;
const PINTA = {
  texto: b => h2(b.titulo) + b.parrafos.map(p => `<p>${esc(p)}</p>`).join(''),
  puntos: b => h2(b.titulo) + `<ul class="puntos">${b.puntos.map(p => `<li>${p.nombre ? `<strong>${esc(p.nombre)}</strong>` : ''}${p.detalle ? `<span>${esc(p.detalle)}</span>` : ''}</li>`).join('')}</ul>`,
  pasos: b => h2(b.titulo) + `<ol class="pasos">${b.pasos.map(p => `<li><strong>${esc(p.que)}</strong>${p.detalle ? `<span>${esc(p.detalle)}</span>` : ''}</li>`).join('')}</ol>`,
  ciclo: b => {
    const n = b.etapas.length, P = i => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [150 + 108 * Math.cos(a), 150 + 108 * Math.sin(a)]; };
    const arcos = b.etapas.map((_, i) => { const g = .29, a = -Math.PI / 2 + i * 2 * Math.PI / n + g, z = -Math.PI / 2 + (i + 1) * 2 * Math.PI / n - g - .08, q = t => `${(150 + 108 * Math.cos(t)).toFixed(1)} ${(150 + 108 * Math.sin(t)).toFixed(1)}`; const fx = 150 + 108 * Math.cos(z), fy = 150 + 108 * Math.sin(z), d = (z + Math.PI / 2 + .07) * 180 / Math.PI; return `<path d="M${q(a)}A108 108 0 0 1 ${q(z)}"/><path class="punta" d="M-3-7L8 0L-3 7Z" transform="translate(${fx.toFixed(1)} ${fy.toFixed(1)}) rotate(${d.toFixed(1)})"/>`; }).join('');
    const nod = b.etapas.map((_, i) => { const [x, y] = P(i); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="23"/><text x="${x.toFixed(1)}" y="${(y + 7).toFixed(1)}">${i + 1}</text>`; }).join('');
    return h2(b.titulo) + `<div class="ciclo"><svg viewBox="0 0 300 300" aria-hidden="true">${arcos}${nod}</svg><ol class="pasos">${b.etapas.map(e => `<li><strong>${esc(e.nombre)}</strong><span>${esc(e.detalle)}</span></li>`).join('')}</ol></div><p class="suave">Después del último, vuelve al primero.</p>`;
  },
  linea: b => h2(b.titulo) + `<ol class="linea">${b.momentos.map(m => `<li><strong>${esc(m.cuando)}</strong><span>${esc(m.que)}</span></li>`).join('')}</ol>`,
  tabla: b => h2(b.titulo) + `<div class="ancha" tabindex="0" role="region" aria-label="${esc(b.titulo || 'Tabla')}"><table><thead><tr>${b.columnas.map(c => `<th scope="col">${esc(c) || '&nbsp;'}</th>`).join('')}</tr></thead><tbody>${b.filas.map(f => `<tr>${f.map((c, i) => i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`,
  barras: b => { const mx = Math.max(...b.barras.map(x => x.valor)); return h2(b.titulo) + `<ul class="barras">${b.barras.map(x => `<li><span>${esc(x.nombre)}</span><b>${cant(x.valor)} ${esc(b.unidad)}</b><i style="width:${(100 * x.valor / mx).toFixed(1)}%"></i></li>`).join('')}</ul>`; },
  cifras: b => `<ul class="cifras">${b.cifras.map(c => `<li><b>${esc(c.valor)}</b><span>${esc(c.que)}</span></li>`).join('')}</ul>`,
  formula: b => `<figure class="formula"><p role="img" aria-label="${esc(b.se_lee)}">${esc(b.formula)}</p><figcaption>Se lee: ${esc(b.se_lee)}${b.explica ? `. ${esc(b.explica)}` : ''}</figcaption></figure>`,
  cuentas: b => h2(b.titulo) + `<ul class="cuentas">${b.items.map(x => `<li><span>${esc(x.que)}</span><b>${plata(x.cantidad * x.precio, b.moneda)}</b>${x.cantidad !== 1 ? `<small>${cant(x.cantidad)} × ${plata(x.precio, b.moneda)}</small>` : ''}</li>`).join('')}</ul><dl class="total">${b.dp || b.ip ? `<div><dt>Subtotal</dt><dd>${plata(b.sub, b.moneda)}</dd></div>` : ''}${b.dp ? `<div><dt>Descuento ${cant(b.dp)} %</dt><dd>−${plata(b.desc, b.moneda)}</dd></div>` : ''}${b.ip ? `<div><dt>IVA ${cant(b.ip)} %</dt><dd>${plata(b.iva, b.moneda)}</dd></div>` : ''}<div class="gran"><dt>Total</dt><dd>${plata(b.total, b.moneda)}</dd></div></dl>${b.nota ? `<p class="suave">${esc(b.nota)}</p>` : ''}`,
  preguntas: b => h2(b.titulo || 'Repasa') + `<div class="quiz">${b.preguntas.map((q, i) => { const id = 'q' + (++uid); return `<fieldset data-c="${q.correcta}"><legend>${b.preguntas.length > 1 ? i + 1 + '. ' : ''}${esc(q.pregunta)}</legend>${q.opciones.map((o, k) => `<label><input type="radio" name="${id}" value="${k}"><span>${esc(o)}</span></label>`).join('')}<p class="porque" hidden data-t="${esc(q.porque)}"></p></fieldset>`; }).join('')}<p class="marca" role="status"></p></div>`,
  evento: b => `<div class="evento">${b.fecha ? `<p class="dia">${esc(dia(b.fecha))}</p>` : ''}${b.hora ? `<p class="hora">${hora(b.hora)}</p>` : ''}${b.lugar ? `<p>${esc(b.lugar)}</p>` : ''}${b.nota ? `<p class="suave">${esc(b.nota)}</p>` : ''}</div>`,
  marcar: b => h2(b.titulo) + `<div class="marcar">${b.cosas.map(c => `<label><input type="checkbox"><span>${esc(c)}</span></label>`).join('')}</div>`,
  nota: b => `<p class="nota">${esc(b.texto)}</p>`,
};
/** Todo el texto visible, para el filtro y para «léemela». */
function enTexto(p) {
  const L = [p.titulo, p.bajada];
  for (const b of p.bloques) {
    if (b.titulo) L.push(b.titulo);
    if (b.tipo === 'texto') L.push(...b.parrafos);
    if (b.tipo === 'nota') L.push(b.texto);
    for (const x of b.puntos || b.etapas || []) L.push([x.nombre, x.detalle].filter(Boolean).join(': '));
    (b.pasos || []).forEach((x, i) => L.push(`Paso ${i + 1}: ${x.que}${x.detalle ? '. ' + x.detalle : ''}`));
    for (const x of b.momentos || []) L.push(`${x.cuando}: ${x.que}`);
    for (const f of b.filas || []) L.push(f[0] + '. ' + f.slice(1).map((c, i) => `${b.columnas[i + 1]}: ${c}`).join('. '));
    for (const x of b.barras || []) L.push(`${x.nombre}: ${cant(x.valor)} ${b.unidad}`);
    for (const x of b.cifras || []) L.push(`${x.valor}, ${x.que}`);
    if (b.tipo === 'formula') L.push(b.se_lee, b.explica);
    if (b.tipo === 'cuentas') { for (const x of b.items) L.push(`${x.cantidad !== 1 ? cant(x.cantidad) + ' de ' : ''}${x.que}: ${plata(x.cantidad * x.precio, b.moneda)}`); if (b.dp || b.ip) L.push('Subtotal: ' + plata(b.sub, b.moneda)); if (b.dp) L.push(`Descuento del ${cant(b.dp)} %: ${plata(b.desc, b.moneda)}`); if (b.ip) L.push(`IVA del ${cant(b.ip)} %: ${plata(b.iva, b.moneda)}`); L.push('Total: ' + plata(b.total, b.moneda), b.nota); }
    for (const q of b.preguntas || []) L.push(q.pregunta + ' ' + q.opciones.join('; ') + '.');
    if (b.tipo === 'evento') L.push([b.fecha && dia(b.fecha), b.hora && hora(b.hora), b.lugar, b.nota].filter(Boolean).join(', '));
    if (b.cosas) L.push(...b.cosas);
  }
  return L.filter(Boolean).map(s => /[.!?:;]$/.test(s) ? s : s + '.').join('\n');
}
const TONO = { ambar: ['#F2A65A', '#8a4b06'], azul: ['#7FB6FF', '#1f55a0'], verde: ['#7FD1A0', '#1c6b41'], coral: ['#FF9383', '#a8331f'], violeta: ['#C3A6FF', '#5f3bb0'] };
const CSS = require('fs').readFileSync(__dirname + '/pagina.css', 'utf8'), JS = require('fs').readFileSync(__dirname + '/pagina-navegador.js', 'utf8');
/** → { ok, html, pagina, problemas } */
function crear(json, { vence = null, fuente = '', pie = '', extraCabeza = '' } = {}) {
  const p = limpiar(json), problemas = p.caidos.map(t => 'bloque descartado: ' + t);
  const veto = revisar(enTexto(p) + '\n' + p.voz);
  if (veto) return { ok: false, veto, pagina: p, problemas };
  if (!p.bloques.length) return { ok: false, pagina: p, problemas: [...problemas, 'sin contenido'] };
  const [osc, cla] = TONO[p.color];
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(p.titulo)}</title>${extraCabeza}<style>${fuente}:root{--t:light-dark(${cla},${osc});--tf:${osc}}${CSS}</style></head><body><header><p class="de"><svg viewBox="10 14.5 77.5 77.5" aria-hidden="true"><path d="M74.37 49.97A29 29 0 1 1 52.03 27.63"/><circle cx="77" cy="25" r="10.5"/></svg>Hecha con Nexa</p><h1>${esc(p.titulo)}</h1>${p.bajada ? `<p class="bajada">${esc(p.bajada)}</p>` : ''}</header><main>${p.faltan.length ? `<aside class="faltan" aria-label="Falta completar"><strong>Falta completar:</strong> ${p.faltan.map(esc).join(', ')}.</aside>` : ''}${p.bloques.map(b => `<section class="b-${b.tipo}">${PINTA[b.tipo](b)}</section>`).join('')}</main><footer>${vence ? `<p>Esta página se borra sola el ${esc(vence)}.</p>` : ''}<p>La escribió una inteligencia artificial y puede equivocarse. Nunca pide claves ni tarjetas.</p>${pie}</footer><script>${JS}</script></body></html>`;
  return { ok: true, html, pagina: p, problemas };
}
module.exports = { crear, limpiar, enTexto, esc, LIMPIA, plata, cant, txt, num, arr, dia };
