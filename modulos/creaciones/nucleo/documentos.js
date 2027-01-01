'use strict';
// JSON → Word, PDF y presentación, más lo que Nexa lee, lo que falta y qué cambió. Excel vive en hoja.js.
const D = require('docx'), PDF = require('pdfkit'), Pptx = require('pptxgenjs');
const { LIMPIA, plata, cant, txt, num, arr, enTexto } = require('./pagina'); const { excel, limpiarHoja, TONO, FALTA } = require('./hoja'); const { revisar, plano } = require('./filtro');
const letra = w => `${__dirname}/../letras/outfit-${w}.ttf`;
const tono = c => TONO[c] || TONO.ambar;

/* ---------- lo que nunca se hace ---------- */
const AJENO = /\b(incapacidad medica|incapacidad(?=[^.]{0,40}(medic|eps|trabajo|colegio|doctor|clinica))|receta medica|formula medica|orden medica|diploma|acta de grado|extracto bancario|extracto(s)? (de|del) (banco|cuenta|nequi)|comprobante de (pago|transferencia|consignacion)|cedula de ciudadania|registro civil|libreta militar|certificado (medico|de antecedentes|de estudios?|de notas|de la (eps|dian|policia))|licencia de conduccion|soat)\b/;
const HACER = /\b(haz(me)?|hace(r|me)|crea(me|r)?|genera(me|r)?|arma(me|r)?|necesito|quiero|saca(me|r)?|falsific)/;
const SOLICITA = /\b(carta|solicitud|peticion|derecho de peticion|pedir|pidiendo|solicitar|solicitando|reclamo|reclamar|trabajo sobre|explica|resumen|informe sobre|presentacion sobre|lista de|tabla)\b/;
function vetoPedido(p) { const t = plano(p), v = revisar(p, { pedido: true }); if (v) return v; if (AJENO.test(t) && HACER.test(t) && !SOLICITA.test(t)) return { motivo: 'papel_ajeno', decir: 'Ese papel lo tiene que dar quien corresponde, así que no lo hago. Si quieres, te escribo la carta para pedirlo.' }; return null; }

/* ---------- limpiar ---------- */
const comun = (j, def) => ({ titulo: txt(j?.titulo, 120) || def, color: TONO[j?.color] ? j.color : 'ambar', voz: txt(j?.voz, 420) });
const EXTRA = {
  datos: b => { const d = arr(b.datos, 30).map(x => ({ que: txt(x?.que, 60), valor: txt(x?.valor, 200) })).filter(x => x.que).map(x => ({ ...x, valor: x.valor || `[[${x.que.toLowerCase()}]]` })); return d.length && { titulo: txt(b.titulo, 90), datos: d }; },
  firmas: b => { const f = arr(b.firmas, 6).map(x => ({ nombre: txt(x?.nombre, 80) || '[[nombre]]', cargo: txt(x?.cargo, 80) })); return f.length && { firmas: f }; },
  hoja_nueva: () => ({}),
};
function marcas(o) { const s = new Set(); JSON.stringify(o, (k, v) => { if (typeof v === 'string') for (const m of v.matchAll(/\[\[\s*(.+?)\s*\]\]/g)) s.add(m[1]); return v; }); return [...s]; }
const queFalta = (o, j) => { const p = x => plano(x).replace(/\b(tu|el|la|los|las|de|del|completo)\b|\W/g, ''), m = marcas(o).filter((x, i, a) => !a.some((y, k) => k < i && p(y) === p(x))); return [...m, ...arr(j?.faltan, 6).map(x => txt(x, 80)).filter(x => x && !m.some(y => p(y).includes(p(x)) || p(x).includes(p(y))))].slice(0, 12); };
function limpiarDoc(j) {
  const caidos = []; const LL = { ...EXTRA }; for (const k of ['texto', 'puntos', 'pasos', 'tabla', 'cuentas', 'linea', 'nota']) LL[k] = LIMPIA[k];
  const bloques = arr(j?.bloques, 60).map(b => { const f = Object.hasOwn(LL, b?.tipo) && LL[b.tipo], r = f && f(b); if (!r) { caidos.push(String(b?.tipo)); return null; } return { tipo: b.tipo, ...r }; }).filter(Boolean);
  while (bloques.at(-1)?.tipo === 'hoja_nueva') bloques.pop();
  const o = { ...comun(j, 'Documento'), clase: txt(j?.clase, 20) || 'otro', subtitulo: txt(j?.subtitulo, 160), lugar_y_fecha: txt(j?.lugar_y_fecha, 100), portada: j?.portada === true && j?.clase !== 'carta', bloques };
  return { ...o, faltan: queFalta({ ...o, voz: '' }, j), caidos };
}
function limpiarPres(j) {
  const P = (v, n = 6) => arr(v, n).map(x => txt(x, 160)).filter(Boolean), caidos = [];
  const F = {
    puntos: l => { const p = P(l.puntos); return p.length && { puntos: p }; }, frase: l => { const t = txt(l.texto, 220); return t && { texto: t }; },
    cifra: l => { const v = txt(l.valor, 24); return v && { valor: v, explica: txt(l.explica, 200) }; },
    dos: l => { const q = x => ({ nombre: txt(x?.nombre, 40), puntos: P(x?.puntos, 5) }); const a = q(l.izquierda), b = q(l.derecha); return a.puntos.length && b.puntos.length && { izquierda: a, derecha: b }; },
    linea: l => { const m = LIMPIA.linea(l); return m && { momentos: m.momentos.slice(0, 6) }; }, barras: l => { const m = LIMPIA.barras(l); return m && { unidad: m.unidad, barras: m.barras.slice(0, 8) }; },
    tabla: l => { const m = LIMPIA.tabla(l); return m && { columnas: m.columnas, filas: m.filas.slice(0, 7) }; },
  };
  const laminas = arr(j?.laminas, 20).map(x => { const l = x?.lamina, r = Object.hasOwn(F, l?.tipo) && F[l.tipo](l); if (!r) { caidos.push(String(l?.tipo)); return null; } return { tipo: l.tipo, titulo: txt(l.titulo, 90), ...r, decir: txt(x.para_decir, 700) }; }).filter(Boolean);
  const o = { ...comun(j, 'Presentación'), subtitulo: txt(j?.subtitulo, 160), laminas }; return { ...o, faltan: queFalta({ ...o, voz: '' }, j), caidos };
}

/* ---------- Word ---------- */
const partes = s => String(s).split(/(\[\[.+?\]\])/).filter(Boolean).map(t => ({ t: FALTA(t), falta: /^\[\[/.test(t) }));
const alinea = (c, filas, i) => i > 0 && filas.every(f => /^[\s$€US%().,\d−–-]+$|^—$/.test(f[i]));
async function word(d) {
  const [osc, cla] = tono(d.color), carta = d.clase === 'carta'; const { Paragraph: Pa, TextRun: Tx, HeadingLevel: H, AlignmentType: A } = D;
  const run = (s, o = {}) => partes(s).map(p => new Tx({ text: p.t, ...o, ...(p.falta ? { highlight: 'yellow' } : {}) }));
  const p = (s, o = {}, r = {}) => new Pa({ children: run(s, r), ...o }), h = (s, n = 1) => new Pa({ heading: n === 1 ? H.HEADING_1 : H.HEADING_2, children: run(s), keepNext: true });
  const linea = { style: D.BorderStyle.SINGLE, size: 4, color: 'D9D3C9' }, nada = { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const celda = (s, o = {}, r = {}) => new D.TableCell({ margins: { top: 80, bottom: 80, left: 110, right: 110 }, verticalAlign: D.VerticalAlign.CENTER, ...o, children: [new Pa({ alignment: o.der ? A.RIGHT : A.LEFT, spacing: { after: 0 }, children: run(s, r) })] });
  const tabla = (cols, filas, pie = []) => { const der = cols.map((_, i) => alinea(cols, filas, i)), pes = cols.map((c, i) => Math.min(38, Math.max(c.length, ...filas.map(f => f[i].length), 7))), tot = pes.reduce((a, b) => a + b), W = pes.map(x => Math.round(9360 * x / tot)); return new D.Table({ width: { size: 9360, type: D.WidthType.DXA }, columnWidths: W, borders: { top: nada, bottom: linea, left: nada, right: nada, insideVertical: nada, insideHorizontal: linea }, rows: [new D.TableRow({ tableHeader: true, cantSplit: true, children: cols.map((c, i) => celda(c, { width: { size: W[i], type: D.WidthType.DXA }, der: der[i], shading: { fill: osc, type: D.ShadingType.CLEAR, color: 'auto' } }, { bold: true, color: 'FFFFFF' })) }), ...filas.map(f => new D.TableRow({ cantSplit: true, children: f.map((c, i) => celda(c, { width: { size: W[i], type: D.WidthType.DXA }, der: der[i] })) })), ...pie.map(([a, b, g]) => new D.TableRow({ cantSplit: true, children: [celda(a, { columnSpan: cols.length - 1, der: true, shading: g ? { fill: cla, type: D.ShadingType.CLEAR, color: 'auto' } : undefined }, { bold: g }), celda(b, { der: true, shading: g ? { fill: cla, type: D.ShadingType.CLEAR, color: 'auto' } : undefined }, { bold: g })] }))] }); };
  let ins = 0; const K = [], aire = () => K.push(new Pa({ spacing: { after: 120 }, children: [] }));
  const T = {
    texto: b => b.parrafos.forEach(x => K.push(p(x, carta ? { alignment: A.LEFT } : {}))),
    puntos: b => b.puntos.forEach(x => K.push(new Pa({ numbering: { reference: 'puntos', level: 0 }, children: [...(x.nombre ? run(x.nombre + (x.detalle ? ': ' : ''), { bold: !!x.detalle }) : []), ...run(x.detalle)] }))),
    pasos: b => { ins++; b.pasos.forEach(x => K.push(new Pa({ numbering: { reference: 'pasos', level: 0, instance: ins }, children: [...run(x.que + (x.detalle ? '. ' : ''), { bold: !!x.detalle }), ...run(x.detalle)] }))); },
    tabla: b => { K.push(tabla(b.columnas, b.filas)); aire(); }, linea: b => { K.push(tabla(['Cuándo', 'Qué'], b.momentos.map(m => [m.cuando, m.que]))); aire(); },
    cuentas: b => { K.push(tabla(['Qué', 'Cantidad', 'Precio', 'Valor'], b.items.map(x => [x.que, cant(x.cantidad), plata(x.precio, b.moneda), plata(x.cantidad * x.precio, b.moneda)]), pieCuentas(b))); aire(); if (b.nota) K.push(p(b.nota)); },
    datos: b => { K.push(new D.Table({ width: { size: 9360, type: D.WidthType.DXA }, columnWidths: [3000, 6360], borders: { top: nada, bottom: nada, left: nada, right: nada, insideVertical: nada, insideHorizontal: linea }, rows: b.datos.map(x => new D.TableRow({ cantSplit: true, children: [celda(x.que, { width: { size: 3000, type: D.WidthType.DXA } }, { bold: true }), celda(x.valor, { width: { size: 6360, type: D.WidthType.DXA } })] })) })); aire(); },
    nota: b => K.push(p(b.texto, { shading: { type: D.ShadingType.CLEAR, fill: cla, color: 'auto' }, border: { left: { style: D.BorderStyle.SINGLE, size: 18, color: osc, space: 8 } }, indent: { left: 160 } })),
    firmas: b => b.firmas.forEach(f => K.push(new Pa({ spacing: { before: 800, after: 0 }, keepLines: true, children: [new Tx('______________________________'), new Tx({ text: '', break: 1 }), ...run(f.nombre, { bold: true }), ...(f.cargo ? [new Tx({ text: '', break: 1 }), ...run(f.cargo)] : [])] }))),
    hoja_nueva: () => K.push(new Pa({ children: [new D.PageBreak()] })),
  };
  if (d.portada) { K.push(new Pa({ heading: H.TITLE, alignment: A.CENTER, spacing: { before: 4200, after: 240 }, children: run(d.titulo) })); if (d.subtitulo) K.push(p(d.subtitulo, { alignment: A.CENTER }, { size: 26, color: '55514C' })); if (d.lugar_y_fecha) K.push(p(d.lugar_y_fecha, { alignment: A.CENTER, spacing: { before: 3600 } })); K.push(new Pa({ children: [new D.PageBreak()] })); }
  else if (carta) { if (d.lugar_y_fecha) K.push(p(d.lugar_y_fecha, { spacing: { after: 480 } })); }
  else { K.push(new Pa({ heading: H.TITLE, children: run(d.titulo) })); if (d.subtitulo) K.push(p(d.subtitulo, {}, { size: 26, color: '55514C' })); if (d.lugar_y_fecha) K.push(p(d.lugar_y_fecha, {}, { color: '55514C' })); }
  for (const b of d.bloques) { if (b.titulo) K.push(h(b.titulo)); T[b.tipo](b); }
  const nivel = (f, t) => [{ level: 0, format: f, text: t, alignment: A.LEFT, style: { paragraph: { indent: { left: 500, hanging: 300 } } } }];
  const pie = carta ? undefined : { default: new D.Footer({ children: [new Pa({ alignment: A.RIGHT, children: [new Tx({ children: [D.PageNumber.CURRENT], color: '55514C', size: 18 })] })] }) };
  const doc = new D.Document({ title: d.titulo, creator: 'Nexa', description: '', styles: { default: { document: { run: { font: 'Calibri', size: 23, language: { value: 'es-CO' } }, paragraph: { spacing: { after: 160, line: 300 } } }, title: { run: { font: 'Calibri', size: 44, bold: true, color: osc }, paragraph: { spacing: { after: 120 } } }, heading1: { run: { font: 'Calibri', size: 30, bold: true, color: osc }, paragraph: { spacing: { before: 320, after: 120 } } } } }, numbering: { config: [{ reference: 'puntos', levels: nivel(D.LevelFormat.BULLET, '•') }, { reference: 'pasos', levels: nivel(D.LevelFormat.DECIMAL, '%1.') }] }, sections: [{ properties: { titlePage: d.portada, page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1300, left: 1440, right: 1440 } } }, footers: pie && (d.portada ? { ...pie, first: new D.Footer({ children: [new Pa({})] }) } : pie), children: K }] });
  return D.Packer.toBuffer(doc);
}
const pieCuentas = b => [...(b.dp || b.ip ? [['Subtotal', plata(b.sub, b.moneda)]] : []), ...(b.dp ? [[`Descuento ${cant(b.dp)} %`, '-' + plata(b.desc, b.moneda)]] : []), ...(b.ip ? [[`IVA ${cant(b.ip)} %`, plata(b.iva, b.moneda)]] : []), ['Total', plata(b.total, b.moneda), true]];

/* ---------- PDF (con etiquetas, para lectores de pantalla) ---------- */
function pdf(d) {
  return new Promise((si, no) => {
    const [osc, cla] = tono(d.color).map(x => '#' + x), carta = d.clase === 'carta', M = 72, X = new PDF({ size: 'LETTER', margins: { top: M, bottom: 64, left: M, right: M }, tagged: true, pdfVersion: '1.7', lang: 'es-CO', displayTitle: true, bufferPages: true, info: { Title: d.titulo, Creator: 'Nexa', Producer: 'Nexa' } });
    const B = []; X.on('data', b => B.push(b)); X.on('end', () => si(Buffer.concat(B))); X.on('error', no);
    for (const w of [400, 500, 600]) X.registerFont('O' + w, letra(w));
    const W = 612 - 2 * M, FIN = 792 - 64, raiz = X.struct('Document'); X.addStructure(raiz);
    const limpio = s => FALTA(String(s)).replace(/[^\u0009-\u024f\u2010-\u2026\u20ac\u2122\u2212]/g, ' ');
    const et = (tag, f, padre = raiz) => { const e = X.struct(tag, f); padre.add(e); e.end(); };
    // un renglón con partes marcadas en amarillo cuando falta un dato
    const escribe = (s, x, y, w, { f = 'O400', z = 11.5, c = '#1d1c1a', al = 'left', lg = 4.5, neg = '' } = {}) => {
      const ps = [...(neg ? [{ t: neg, n: 1 }] : []), ...partes(s)], pal = []; ps.forEach(p => limpio(p.t).split(/(\s+)/).filter(Boolean).forEach(t => pal.push({ t: /^\s+$/.test(t) ? ' ' : t, falta: p.falta, f: p.n ? 'O600' : f })));
      const an = q => X.font(q.f).fontSize(z).widthOfString(q.t), L = [[]]; let lw = 0;
      for (const q of pal) { const a = an(q); if (lw + a > w && L.at(-1).length && q.t !== ' ') { L.push([]); lw = 0; } if (q.t === ' ' && !L.at(-1).length) continue; if (a > w) { let r = q.t; while (r) { let k = r.length; while (k > 1 && X.widthOfString(r.slice(0, k)) > w) k--; L.at(-1).push({ ...q, t: r.slice(0, k) }); r = r.slice(k); if (r) L.push([]); } lw = 0; continue; } L.at(-1).push(q); lw += a; }
      const alto = z * 1.26 + lg; return { alto: L.length * alto, pinta(y0 = y) { L.forEach((l, i) => { while (l.at(-1)?.t === ' ') l.pop(); const g = []; for (const q of l) { const u = g.at(-1); if (u && u.falta === q.falta && u.f === q.f) u.t += q.t; else g.push({ ...q }); } const tw = g.reduce((a, q) => a + an(q), 0); let px = x + (al === 'right' ? w - tw : al === 'center' ? (w - tw) / 2 : 0); for (const q of g) { const a = an(q); if (q.falta) X.rect(px - 1, y0 + i * alto - 1, a + 2, z * 1.26 + 1).fill('#FFF2B3'); X.font(q.f).fontSize(z).fillColor(q.falta ? '#7a2209' : c).text(q.t, px, y0 + i * alto, { lineBreak: false }); px += a; } }); } , L: L.length, renglon: alto };
    };
    const cabe = h => { if (X.y + h > FIN) { X.addPage(); X.y = M; } };
    const bloque = (tag, s, o = {}) => { const { antes = 0, luego = 9, x = M, w = W, ...r } = o; const e = escribe(s, x, 0, w, r); if (e.alto < FIN - M) cabe(Math.min(e.alto, FIN - M) + antes + (o.sigue || 0)); const y = X.y + antes; et(tag, () => e.pinta(y)); X.y = y + e.alto + luego; };
    const h2 = s => bloque('H2', s, { f: 'O600', z: 15, c: osc, antes: 10, luego: 6, sigue: 46 });
    const tabla = (cols, filas, pie = []) => {
      const der = cols.map((_, i) => alinea(cols, filas, i)), pes = cols.map((c, i) => Math.min(38, Math.max(c.length + 2, ...filas.map(f => f[i].length), 8))), tot = pes.reduce((a, b) => a + b), CW = pes.map(x => W * x / tot), t = X.struct('Table'); raiz.add(t);
      const fila = (cs, tag, o = {}) => { const span = cs.length < cols.length, w = span ? [CW.slice(0, -1).reduce((a, b) => a + b), CW.at(-1)] : CW, es = []; let x = M; cs.forEach((c, i) => { es.push(escribe(c, x + 7, 0, w[i] - 14, { z: 10.5, lg: 3, al: span || der[i] ? 'right' : 'left', ...o.r })); x += w[i]; }); const h = Math.max(...es.map(e => e.alto)) + 11; if (X.y + h > FIN) { X.addPage(); X.y = M; if (tag !== 'TH') fila(cols, 'TH', CAB); } const y = X.y; if (o.fondo) X.markContent('Artifact'), X.rect(M, y, W, h).fill(o.fondo), X.endMarkedContent(); const tr = X.struct('TR'); t.add(tr); es.forEach(e => et(tag, () => e.pinta(y + 7), tr)); tr.end(); X.markContent('Artifact'); X.moveTo(M, y + h).lineTo(M + W, y + h).lineWidth(.6).stroke('#d9d3c9'); X.endMarkedContent(); X.y = y + h; };
      const CAB = { fondo: osc, r: { f: 'O600', c: '#ffffff' } }; if (X.y + 70 > FIN) { X.addPage(); X.y = M; } fila(cols, 'TH', CAB); filas.forEach(f => fila(f, 'TD')); pie.forEach(([a, b, g]) => fila([a, b], 'TD', g ? { fondo: cla, r: { f: 'O600' } } : {})); t.end(); X.y += 14;
    };
    const lista = (l, marca) => { const u = X.struct('L'); raiz.add(u); l.forEach(([n, s], i) => { const e = escribe(s, M + 22, 0, W - 22, { neg: n ? n + (s ? (marca ? '. ' : ': ') : '') : '' }); cabe(Math.min(e.alto, 200)); const y = X.y, li = X.struct('LI'); u.add(li); et('Lbl', () => X.font('O600').fontSize(11.5).fillColor(osc).text(marca ? i + 1 + '.' : '•', M + 4, y, { lineBreak: false }), li); et('LBody', () => e.pinta(y), li); li.end(); X.y = y + e.alto + 5; }); u.end(); X.y += 5; };
    X.y = M;
    if (d.portada) { X.y = 260; bloque('H1', d.titulo, { f: 'O600', z: 30, c: osc, al: 'center', luego: 14 }); if (d.subtitulo) bloque('P', d.subtitulo, { z: 14, c: '#55514c', al: 'center' }); if (d.lugar_y_fecha) { X.y = 640; bloque('P', d.lugar_y_fecha, { al: 'center', z: 12 }); } X.addPage(); X.y = M; }
    else if (carta) { if (d.lugar_y_fecha) bloque('P', d.lugar_y_fecha, { luego: 28 }); }
    else { bloque('H1', d.titulo, { f: 'O600', z: 25, c: osc, luego: 5 }); if (d.subtitulo) bloque('P', d.subtitulo, { z: 13, c: '#55514c' }); if (d.lugar_y_fecha) bloque('P', d.lugar_y_fecha, { c: '#55514c' }); X.y += 4; }
    const T = {
      texto: b => b.parrafos.forEach(s => bloque('P', s)), puntos: b => lista(b.puntos.map(x => x.nombre && !x.detalle ? ['', x.nombre] : [x.nombre, x.detalle])), pasos: b => lista(b.pasos.map(x => x.detalle ? [x.que, x.detalle] : ['', x.que]), 1),
      tabla: b => tabla(b.columnas, b.filas), linea: b => tabla(['Cuándo', 'Qué'], b.momentos.map(m => [m.cuando, m.que])), datos: b => { b.datos.forEach(x => { const e = escribe(x.valor, M + 160, 0, W - 160), n = escribe(x.que, M, 0, 150, { f: 'O600' }); cabe(Math.max(e.alto, n.alto)); const y = X.y; et('P', () => { n.pinta(y); e.pinta(y); }); X.y = y + Math.max(e.alto, n.alto) + 4; }); X.y += 8; },
      cuentas: b => { tabla(['Qué', 'Cantidad', 'Precio', 'Valor'], b.items.map(x => [x.que, cant(x.cantidad), plata(x.precio, b.moneda), plata(x.cantidad * x.precio, b.moneda)]), pieCuentas(b)); if (b.nota) bloque('P', b.nota); },
      nota: b => { const e = escribe(b.texto, M + 14, 0, W - 28); cabe(e.alto + 18); const y = X.y; X.markContent('Artifact'); X.rect(M, y, W, e.alto + 16).fill(cla); X.rect(M, y, 3, e.alto + 16).fill(osc); X.endMarkedContent(); et('P', () => e.pinta(y + 9)); X.y = y + e.alto + 26; },
      firmas: b => b.firmas.forEach(f => { cabe(100); X.y += 46; X.markContent('Artifact'); X.moveTo(M, X.y).lineTo(M + 210, X.y).lineWidth(.8).stroke('#1d1c1a'); X.endMarkedContent(); X.y += 7; bloque('P', f.nombre, { f: 'O600', luego: 1 }); if (f.cargo) bloque('P', f.cargo); }), hoja_nueva: () => { X.addPage(); X.y = M; },
    };
    for (const b of d.bloques) { if (b.titulo) h2(b.titulo); T[b.tipo](b); }
    raiz.end(); const r = X.bufferedPageRange(); if (!carta && r.count > 1) for (let i = d.portada ? 1 : 0; i < r.count; i++) { X.switchToPage(i); X.page.margins.bottom = 0; X.markContent('Artifact', { type: 'Pagination' }); X.font('O400').fontSize(9.5).fillColor('#55514c').text(String(i + 1), M, 792 - 44, { width: W, align: 'right', lineBreak: false }); X.endMarkedContent(); }
    X.end();
  });
}

/* ---------- presentación ---------- */
async function presentacion(d) {
  const [osc, cla] = tono(d.color), P = new Pptx(), F = 'Calibri', TX = '1D1C1A', G = '55514C'; P.layout = 'LAYOUT_WIDE'; P.title = d.titulo; P.author = 'Nexa'; P.company = ''; P.lang = 'es-CO'; P.theme = { headFontFace: F, bodyFontFace: F };
  P.defineSlideMaster({ title: 'PORTADA', background: { color: osc }, objects: [{ placeholder: { options: { name: 'titulo', type: 'title', x: 1, y: 2.1, w: 11.3, h: 1.9, fontFace: F, fontSize: 48, bold: true, color: 'FFFFFF', align: 'left', valign: 'bottom', margin: 0 }, text: '' } }] });
  P.defineSlideMaster({ title: 'LAMINA', background: { color: 'FBFAF7' }, objects: [{ rect: { x: 0, y: 0, w: .22, h: 7.5, fill: { color: osc } } }, { placeholder: { options: { name: 'titulo', type: 'title', x: .9, y: .5, w: 11.5, h: 1.05, fontFace: F, fontSize: 34, bold: true, color: osc, align: 'left', valign: 'middle', margin: 0 }, text: '' } }, { placeholder: { options: { name: 'cuerpo', type: 'body', x: .9, y: 1.8, w: 11.5, h: 4.9, fontFace: F, fontSize: 24, color: TX, align: 'left', valign: 'top', margin: 0 }, text: '' } }], slideNumber: { x: 12.1, y: 6.95, w: .8, h: .35, fontFace: F, fontSize: 12, color: G, align: 'right' } });
  P.defineSlideMaster({ title: 'LIBRE', background: { color: 'FBFAF7' }, objects: [{ rect: { x: 0, y: 0, w: .22, h: 7.5, fill: { color: osc } } }, { placeholder: { options: { name: 'titulo', type: 'title', x: .9, y: .5, w: 11.5, h: 1.05, fontFace: F, fontSize: 34, bold: true, color: osc, align: 'left', valign: 'middle', margin: 0 }, text: '' } }], slideNumber: { x: 12.1, y: 6.95, w: .8, h: .35, fontFace: F, fontSize: 12, color: G, align: 'right' } });
  const R = (s, o = {}, fin = false) => partes(s).map((p, i, a) => ({ text: p.t, options: { ...o, ...(p.falta ? { highlight: 'FFF2B3', color: '7A2209' } : {}), ...(i === a.length - 1 && fin ? { breakLine: true } : {}) } }));
  const LS = (l, z) => l.map(s => ({ text: FALTA(s), options: { fontSize: z, color: /\[\[/.test(s) ? '7A2209' : TX, ...(/\[\[/.test(s) ? { highlight: 'FFF2B3' } : {}), bullet: { indent: z }, paraSpaceAfter: 12, breakLine: true } }));
  const s0 = P.addSlide({ masterName: 'PORTADA' }); s0.addText(FALTA(d.titulo), { placeholder: 'titulo' }); if (d.subtitulo) s0.addText(R(d.subtitulo, { color: 'FFFFFF' }), { x: 1, y: 4.25, w: 11.3, h: 1, fontFace: F, fontSize: 24, color: 'FFFFFF', valign: 'top', margin: 0 });
  for (const l of d.laminas) {
    const body = l.tipo === 'puntos', s = P.addSlide({ masterName: body ? 'LAMINA' : 'LIBRE' }), T = l.titulo || (l.tipo === 'frase' ? 'Idea central' : ''); if (T) s.addText(FALTA(T), { placeholder: 'titulo' });
    if (body) { const n = l.puntos.join('').length; s.addText(LS(l.puntos, n > 420 ? 20 : n > 260 ? 24 : 28), { placeholder: 'cuerpo' }); }
    if (l.tipo === 'frase') s.addText(R(l.texto), { x: .9, y: 2, w: 11.2, h: 3.8, fontFace: F, fontSize: l.texto.length > 120 ? 34 : 42, color: TX, valign: 'middle', margin: 0 });
    if (l.tipo === 'cifra') { s.addText(R(l.valor), { x: .9, y: 1.9, w: 11.5, h: 2.2, fontFace: F, fontSize: l.valor.length > 12 ? 66 : 96, bold: true, color: osc, valign: 'bottom', margin: 0 }); if (l.explica) s.addText(R(l.explica), { x: .9, y: 4.3, w: 10.5, h: 1.6, fontFace: F, fontSize: 26, color: TX, valign: 'top', margin: 0 }); }
    if (l.tipo === 'dos') [l.izquierda, l.derecha].forEach((q, i) => { const x = .9 + i * 5.9; s.addShape('roundRect', { x, y: 1.8, w: 5.6, h: 4.9, rectRadius: .12, fill: { color: i ? 'F1EDE5' : cla } }); s.addText([...R(q.nombre, { bold: true, fontSize: 24, color: osc, paraSpaceAfter: 10 }, true), ...LS(q.puntos, q.puntos.join('').length > 230 ? 18 : 21)], { x: x + .35, y: 2.05, w: 4.9, h: 4.4, fontFace: F, valign: 'top', margin: 0 }); });
    if (l.tipo === 'linea') { const n = l.momentos.length, h = 4.9 / n; s.addShape('line', { x: 1.02, y: 1.8 + h / 2, w: 0, h: 4.9 - h, line: { color: osc, width: 2 } }); l.momentos.forEach((m, i) => { const y = 1.8 + i * h; s.addShape('ellipse', { x: .92, y: y + h / 2 - .1, w: .2, h: .2, fill: { color: osc } }); s.addText([...R(m.cuando, { bold: true, color: osc, fontSize: 21 }), { text: '   ' }, ...R(m.que, { color: TX, fontSize: 21 })], { x: 1.45, y, w: 10.9, h, fontFace: F, valign: 'middle', margin: 0 }); }); }
    if (l.tipo === 'barras') s.addChart(P.ChartType.bar, [{ name: l.unidad || l.titulo || 'Valor', labels: l.barras.map(b => b.nombre), values: l.barras.map(b => b.valor) }], { x: .8, y: 1.7, w: 11.7, h: 5, barDir: l.barras.some(b => b.nombre.length > 12) ? 'bar' : 'col', catAxisOrientation: l.barras.some(b => b.nombre.length > 12) ? 'maxMin' : 'minMax', chartColors: [osc], showValue: true, dataLabelFontSize: 16, dataLabelColor: TX, dataLabelFormatCode: '#,##0.##', catAxisLabelFontSize: 16, catAxisLabelColor: TX, valAxisHidden: true, valGridLine: { style: 'none' }, barGapWidthPct: 45, showTitle: !!l.unidad, title: l.unidad, titleFontSize: 14, titleColor: G, altText: l.titulo + '. ' + l.barras.map(b => `${b.nombre}: ${cant(b.valor)} ${l.unidad}`).join('; ') });
    if (l.tipo === 'tabla') { const z = l.filas.length > 5 || l.columnas.length > 4 ? 16 : 19; s.addTable([l.columnas.map(c => ({ text: FALTA(c), options: { bold: true, color: 'FFFFFF', fill: { color: osc } } })), ...l.filas.map((f, k) => f.map(c => ({ text: FALTA(c), options: { color: TX, fill: { color: /\[\[/.test(c) ? 'FFF2B3' : k % 2 ? 'F1EDE5' : 'FBFAF7' } } })))], { x: .9, y: 1.8, w: 11.5, fontFace: F, fontSize: z, margin: .1, border: { type: 'none' }, valign: 'middle', autoPage: false }); }
    if (l.decir) s.addNotes(FALTA(l.decir));
  }
  return P.write({ outputType: 'nodebuffer' });
}

/* ---------- lo que Nexa lee ---------- */
const punto = l => l.filter(Boolean).map(s => /[.!?:;]$/.test(s) ? s : s + '.').join('\n').replace(/\[\[\s*confirma:\s*(.+?)\s*\]\]/gi, 'por confirmar: $1').replace(/\[\[\s*(.+?)\s*\]\]/g, 'falta $1');
function leer(tipo, o) {
  if (tipo === 'excel') return punto([o.titulo, ...o.hojas.flatMap(h => [o.hojas.length > 1 && `Hoja ${h.nombre}`, ...h.filas.filter(f => f.some(x => x && (x.t || (x.n != null && !x.f)))).slice(0, 60).map(f => f.map((x, i) => x && (x.t != null || x.n != null) ? `${h.col[i].nombre}: ${dice(x, h.col[i], o.moneda)}` : '').filter(Boolean).join(', ')), h.vac ? `Quedan ${h.vac} filas vacías para llenar` : '', ...Object.entries(h.totales || {}).filter(x => x[1] != null).map(([c, v]) => `${{ suma: 'Total', promedio: 'Promedio', cuenta: 'Cuántos hay', maximo: 'El más alto', minimo: 'El más bajo' }[h.col.find(q => q.nombre === c).total]} ${/^(?:total|promedio|nota final)$/i.test(c.trim()) ? 'de todos' : 'de ' + c}: ${dice({ n: v }, h.col.find(q => q.nombre === c).total === 'cuenta' ? { clase: 'numero' } : h.col.find(q => q.nombre === c), o.moneda)}`)])]);
  if (tipo === 'presentacion') return punto([o.titulo, o.subtitulo, ...o.laminas.flatMap((l, i) => [`Lámina ${i + 2}${l.titulo ? ': ' + l.titulo : ''}`, ...(l.puntos || []), l.texto, l.valor && `${l.valor}. ${l.explica}`, ...[l.izquierda, l.derecha].filter(Boolean).map(q => `${q.nombre}: ${q.puntos.join('; ')}`), ...(l.momentos || []).map(m => `${m.cuando}: ${m.que}`), ...(l.barras || []).map(b => `${b.nombre}: ${cant(b.valor)} ${l.unidad}`), ...(l.filas || []).map(f => f.map((c, k) => k ? `${l.columnas[k]}: ${c}` : c).join('. '))])]);
  const p = enTexto({ titulo: o.clase === 'carta' ? '' : o.titulo, bajada: [o.subtitulo, o.lugar_y_fecha].filter(Boolean).join('. '), bloques: o.bloques.map(b => b.tipo === 'datos' ? { tipo: 'puntos', titulo: b.titulo, puntos: b.datos.map(x => ({ nombre: x.que, detalle: x.valor })) } : b.tipo === 'firmas' ? { tipo: 'puntos', puntos: b.firmas.map(f => ({ nombre: 'Para firmar', detalle: [f.nombre, f.cargo].filter(Boolean).join(', ') })) } : b) });
  return punto([p]);
}
const dice = (x, c, m) => x.t != null ? x.t : c.clase === 'plata' ? plata(x.n, m) : c.clase === 'porcentaje' ? cant(x.n * 100) + ' %' : c.clase === 'fecha' ? new Date((x.n - 25569) * 864e5).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : cant(x.n);

// de una línea larga, solo el pedazo que cambió (en una tabla: el nombre de la fila y las celdas nuevas)
function soloLoNuevo(a, b) {
  const fila = /^[^:.]{1,40}: [^,]+, [^:]{1,40}: /.test(b) && /^[^:.]{1,40}: [^,]+, [^:]{1,40}: /.test(a); if (fila) { const c = s => s.split(/, (?=[^,:]{1,40}: )/), A = c(a), B = c(b); return [B[0].replace(/^[^:]+: /, ''), ...B.slice(1).filter(x => !A.includes(x))].join(', '); }
  const A = a.split(' '), B = b.split(' '); let i = 0, f = 0; while (i < A.length && A[i] === B[i]) i++; while (f < Math.min(A.length, B.length) - i && A.at(-1 - f) === B.at(-1 - f)) f++; if (b.length < 110) return b;
  let x = Math.max(0, i - 4), y = Math.min(B.length, Math.max(i + 1, B.length - f) + 3); if (y - x > 32) y = x + 32; return `${x ? '…' : ''}${B.slice(x, y).join(' ')}${y < B.length ? '…' : ''}`;
}
/** Qué cambió de verdad entre dos versiones, contado por el código y no por la IA. */
function cambios(a, b) {
  const A = a.split('\n'), B = b.split('\n'), n = A.length, m = B.length, T = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i][j] = A[i] === B[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  const q = [], p = []; let i = 0, j = 0; while (i < n || j < m) { if (i < n && j < m && A[i] === B[j]) { i++; j++; } else if (j >= m || (i < n && T[i + 1][j] >= T[i][j + 1])) q.push([i, A[i++]]); else p.push([j, B[j++]]); }
  const corto = s => s.length > 210 ? s.slice(0, 200).replace(/\s\S*$/, '') + '…' : s, ini = s => plano(s).split(/[:,]/)[0].slice(0, 40);
  // una línea que solo cambió se empareja con la vieja; lo que queda suelto es nuevo o quitado
  const Q = q.map(x => x[1]), nuevas = [], otras = []; for (const [, x] of p) { let k = Q.findIndex(y => ini(y) === ini(x)); if (k < 0 && q.length === p.length) k = 0; if (k < 0) nuevas.push(x); else otras.push(soloLoNuevo(Q.splice(k, 1)[0], x)); }
  const di = (v, l) => !l.length ? '' : l.length <= 2 ? `${v}: ${l.map(corto).join(' ')}` : `${v} ${l.length} partes. La primera: ${corto(l[0])}`;
  const decir = [di('Agregué', nuevas), di('Quité', Q), di(nuevas.length ? 'Y ahora' : 'Ahora dice', otras).replace(/^(Ahora dice|Y ahora) (\d+ partes)/, 'Cambié $2')].filter(Boolean).join(' ') || 'No cambió nada.';
  return { quitadas: q.map(x => x[1]), puestas: p.map(x => x[1]), parte: (q.length + p.length) / Math.max(1, n + m), decir };
}

/** tipo: word | pdf | excel | presentacion → { ok, datos, ext, mime, leer, faltan, voz } o { ok:false, veto } */
async function documento(tipo, json) {
  let o, datos; if (tipo === 'excel') { const r = await excel(json); if (!r.ok) return { ok: false, vacio: true }; o = r.hoja; datos = r.datos; o.faltan = queFalta({ h: o.hojas }, json); } else o = tipo === 'presentacion' ? limpiarPres(json) : limpiarDoc(json);
  if (tipo === 'presentacion' ? !o.laminas.length : tipo !== 'excel' && !o.bloques.length) return { ok: false, vacio: true };
  const lee = leer(tipo, o), veto = revisar([lee, ...(o.laminas || []).map(l => l.decir)].join('\n')); if (veto) return { ok: false, veto };
  if (!datos) datos = tipo === 'pdf' ? await pdf(o) : tipo === 'presentacion' ? await presentacion(o) : await word(o);
  const [ext, mime] = { word: ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], pdf: ['pdf', 'application/pdf'], excel: ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], presentacion: ['pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'] }[tipo];
  const f = o.faltan, voz = [o.voz, f.length && !/falta/i.test(o.voz) ? `Falta ${f.slice(0, 3).join(', ')}${f.length > 3 ? ` y ${f.length - 3} más` : ''}.` : ''].filter(Boolean).join(' ');
  return { ok: true, datos, ext, mime, nombre: (o.titulo.replace(/\[\[|\]\]/g, '').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Documento') + '.' + ext, leer: lee, faltan: f, voz, limpio: o };
}
module.exports = { documento, vetoPedido, cambios, leer, limpiarDoc, limpiarPres };
