// JSON de la IA → piezas listas para dibujar, más una revisión. Sirve igual en el servidor y en el navegador.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const MAXP = 60, MAXC = 72;
const n = (v, d, a = -1e5, b = 1e5) => { v = Number(v); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
const pos = (v, d) => n(v, d, 1e-4, 1e5);
const t = (s, m) => String(s ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, ' ').trim().slice(0, m);
const v3 = o => new THREE.Vector3(n(o?.x, 0), n(o?.y, 0), n(o?.z, 0));
const lados = (d, max) => Math.max(20, Math.min(64, Math.round(20 + 44 * d / max)));

function geometria(f, max) {
  const seg = d => lados(d, max);
  switch (f?.tipo) {
    case 'caja': { const w = pos(f.ancho, 1), h = pos(f.alto, 1), d = pos(f.fondo, 1), r = Math.min(n(f.redondeo, 0, 0), Math.min(w, h, d) * .499); return r > max * 1e-4 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d); }
    case 'caja_hueca': {
      const w = pos(f.ancho, 1), h = pos(f.alto, 1), d = pos(f.fondo, 1), p = Math.min(pos(f.pared, 1), Math.min(w, h, d) * .45), ab = f.abierta;
      const c = (a, b, e, x, y, z) => new THREE.BoxGeometry(a, b, e).translate(x, y, z), L = [];
      // paredes completas menos la abierta, sin caras montadas
      const y0 = ab === 'abajo' ? -h / 2 : -h / 2 + p, y1 = ab === 'arriba' ? h / 2 : h / 2 - p, ym = (y0 + y1) / 2, hh = y1 - y0;
      if (ab !== 'abajo') L.push(c(w, p, d, 0, -h / 2 + p / 2, 0)); if (ab !== 'arriba') L.push(c(w, p, d, 0, h / 2 - p / 2, 0));
      L.push(c(p, hh, d, -w / 2 + p / 2, ym, 0), c(p, hh, d, w / 2 - p / 2, ym, 0));
      if (ab !== 'frente') L.push(c(w - 2 * p, hh, p, 0, ym, d / 2 - p / 2)); if (ab !== 'atras') L.push(c(w - 2 * p, hh, p, 0, ym, -d / 2 + p / 2));
      return mergeGeometries(L);
    }
    case 'cilindro': { const a = pos(f.diametro, 1) / 2, b = n(f.diametro_arriba, a * 2, 0) / 2, h = pos(f.alto, 1), e = Math.min(a, b || a, h) * .06, pr = [[0, -h / 2], [a - e, -h / 2], [a, -h / 2 + e], ...(b > e ? [[b, h / 2 - e], [b - e, h / 2]] : []), [0, h / 2]]; return girar(pr, seg(a * 2)); }
    case 'tubo': { const a = pos(f.diametro, 1) / 2, i = Math.min(pos(f.hueco, a) / 2, a * .985), h = pos(f.alto, 1), e = Math.min(a - i, h) * .12; return girar([[i, -h / 2], [a - e, -h / 2], [a, -h / 2 + e], [a, h / 2 - e], [a - e, h / 2], [i, h / 2], [i, -h / 2]], seg(a * 2)); }
    case 'esfera': { const r = pos(f.diametro, 1) / 2, s = seg(r * 2); if (!f.mitad) return new THREE.SphereGeometry(r, s, Math.ceil(s / 2)); const p = [[0, 0]]; for (let i = 0; i <= 14; i++) p.push([r * Math.cos(i * Math.PI / 28), r * Math.sin(i * Math.PI / 28)]); p[p.length - 1][0] = 0; return girar(p, s).translate(0, -r / 2, 0); }
    case 'aro': { const g = Math.min(pos(f.grosor, .1), pos(f.diametro, 1) * .49), R = pos(f.diametro, 1) / 2 - g / 2; return new THREE.TorusGeometry(R, g / 2, 14, seg(R * 2)).rotateX(Math.PI / 2); }
    case 'torno': { let p = (f.perfil || []).slice(0, 80).map(q => [n(q?.radio, 0, 0), n(q?.altura, 0)]); if (p.length < 2) return null; if (p[0][0] > 0 && !(p[0][0] === p.at(-1)[0] && p[0][1] === p.at(-1)[1])) { if (Math.abs(p[0][1] - p.at(-1)[1]) > 1e-9 || p.at(-1)[0] === 0) p = [[0, p[0][1]], ...p]; else p = [...p, p[0]]; } if (p.at(-1)[0] > 0 && p[0][0] === 0) p.push([0, p.at(-1)[1]]); return girar(p, seg(2 * Math.max(...p.map(q => q[0])))).center(); }
    case 'placa': {
      const c = (f.contorno || []).slice(0, 120).map(q => new THREE.Vector2(n(q?.x, 0), n(q?.y, 0))); if (c.length < 3) return null;
      const s = new THREE.Shape(c), g = pos(f.grosor, .1); for (const a of (f.agujeros || []).slice(0, 40)) { const r = pos(a?.diametro, 0) / 2; if (r > 1e-3) s.holes.push(new THREE.Path().absarc(n(a.x, 0), n(a.y, 0), r, 0, Math.PI * 2, true)); }
      const m = Math.min(g * .18, max * .006); return new THREE.ExtrudeGeometry(s, { depth: g - 2 * m, bevelThickness: m, bevelSize: m, bevelOffset: -m, bevelSegments: 1, curveSegments: 20 }).center();
    }
    case 'varilla': { const p = (f.puntos || []).slice(0, 40).map(v3).filter((q, i, a) => !i || q.distanceTo(a[i - 1]) > 1e-6); if (p.length < 2) return null; const g = pos(f.grosor, .1) / 2, cu = p.length === 2 ? new THREE.LineCurve3(...p) : new THREE.CatmullRomCurve3(p, false, 'catmullrom', .35), k = p.length === 2 ? 1 : Math.min(120, p.length * 10); const L = [new THREE.TubeGeometry(cu, k, g, 14)]; for (const q of [p[0], p.at(-1)]) L.push(new THREE.SphereGeometry(g, 14, 8).translate(q.x, q.y, q.z)); return mergeGeometries(L).center(); }
  }
  return null;
}
const girar = (p, s) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), s);
const EJE = { x: new THREE.Euler(0, 0, -Math.PI / 2), y: new THREE.Euler(), z: new THREE.Euler(Math.PI / 2, 0, 0) };
const tam = f => { let m = 0; const v = o => { for (const k in o) { const x = o[k]; if (typeof x === 'number' && Number.isFinite(x)) m = Math.max(m, Math.abs(x)); else if (x && typeof x === 'object') v(x); } }; v(f); return m; };

// números de verdad en toda la forma: lo que no sea número, fuera
const sano = f => { const w = (x, k) => Array.isArray(x) ? x.filter(q => q && typeof q === 'object').map(q => w(q)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([k, v]) => v !== null && (typeof v !== 'number' || Number.isFinite(v)) && (typeof v !== 'string' || k === 'tipo' || k === 'abierta')).map(([k, v]) => [k, w(v)])) : x; return f && typeof f === 'object' && !Array.isArray(f) ? w(f) : null; };
export function armar(j) {
  const avisos = [], hechas = new Map(), piezas = [], unidad = ['mm', 'cm', 'm'].includes(j?.unidad) ? j.unidad : 'mm';
  const crudas = (Array.isArray(j?.piezas) ? j.piezas : [])
    .slice(0, MAXP).filter(p => p && typeof p === 'object').map(p => ({ ...p, forma: sano(p.forma) })), max = Math.max(1e-3, ...crudas.map(p => tam(p?.forma)));
  let cop = 0;
  for (const p of crudas) {
    let g; try { g = geometria(p.forma, max); } catch (_) { g = null; }
    if (g) { g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3()); if (![s.x, s.y, s.z].every(Number.isFinite) || Math.max(s.x, s.y, s.z) <= 0) g = null; }
    if (!g) { avisos.push('pieza sin forma válida: ' + t(p?.nombre, 40)); continue; }
    if (g.index) g = g.toNonIndexed(); for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    g = toCreasedNormals(g, Math.PI / 7);
    // «placa» y «varilla» ya vienen en su plano: el eje solo las acuesta
    const plana = p.forma.tipo === 'placa', caja = /caja/.test(p.forma.tipo) || p.forma.tipo === 'varilla';
    if (!caja) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(plana ? (p.eje === 'y' ? new THREE.Euler(-Math.PI / 2, 0, 0) : p.eje === 'x' ? new THREE.Euler(0, Math.PI / 2, 0) : new THREE.Euler()) : EJE[p.eje] || EJE.y));
    const r = v3(p.giro).multiplyScalar(Math.PI / 180); if (r.lengthSq()) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r.x, r.y, r.z)));
    g.computeBoundingBox(); const b = g.boundingBox, s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z);
    let ref = p.junto_a != null ? hechas.get(String(p.junto_a)) : null;
    if (p.junto_a != null && !ref) avisos.push(`«${t(p.nombre, 40)}» se apoya en una pieza que no existe`);
    const o = new THREE.Vector3();
    if (!ref) o.set(0, s.y / 2, 0); else { const q = ref.caja, m = q.getCenter(new THREE.Vector3()); o.copy(m); const K = { arriba: ['y', 1], abajo: ['y', -1], derecha: ['x', 1], izquierda: ['x', -1], frente: ['z', 1], atras: ['z', -1] }[p.cara]; if (K) o[K[0]] = (K[1] > 0 ? q.max : q.min)[K[0]] + K[1] * s[K[0]] / 2; }
    o.add(v3(p.mover));
    let M = [new THREE.Matrix4().makeTranslation(o)]; const R = p.repetir;
    if (R?.modo === 'circulo') { const k = Math.round(n(R.veces, 1, 1, MAXC)), rad = n(R.radio, 0, 0), e = p.eje === 'x' || p.eje === 'z' ? p.eje : 'y', ax = new THREE.Vector3(+(e === 'x'), +(e === 'y'), +(e === 'z')), d = e === 'y' ? new THREE.Vector3(0, 0, rad) : new THREE.Vector3(0, rad, 0); M = Array.from({ length: k }, (_, i) => new THREE.Matrix4().makeTranslation(o).multiply(new THREE.Matrix4().makeRotationAxis(ax, (e === 'y' ? 1 : -1) * i * 2 * Math.PI / k)).multiply(new THREE.Matrix4().makeTranslation(d))); }
    else if (R?.modo === 'fila') { const k = Math.round(n(R.veces, 1, 1, MAXC)), d = v3(R.paso); M = Array.from({ length: k }, (_, i) => new THREE.Matrix4().makeTranslation(o.clone().addScaledVector(d, i))); }
    else if (R?.modo === 'espejo') { const e = R.eje === 'z' ? 'z' : 'x', cen = ref ? ref.caja.getCenter(new THREE.Vector3())[e] : 0, q = o.clone(); q[e] = 2 * cen - o[e]; M.push(new THREE.Matrix4().makeTranslation(q).multiply(new THREE.Matrix4().makeScale(e === 'x' ? -1 : 1, 1, e === 'z' ? -1 : 1))); }
    cop += M.length; if (cop > 400) { avisos.push('demasiadas copias'); break; }
    const G = mergeGeometries(M.map(m => { const h = g.clone().applyMatrix4(m); if (m.determinant() < 0) voltear(h); return h; })); G.computeBoundingBox();
    const cajas = M.map(m => new THREE.Box3(b.min.clone().sub(c), b.max.clone().sub(c)).applyMatrix4(m));
    const z = { id: t(p.id, 40), nombre: t(p.nombre, 60) || 'Pieza', para_que: t(p.para_que, 220), veces: M.length, medidas: medidas(p.forma, s), material: p.material, color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#9a958c', geo: G, caja: G.boundingBox.clone(), una: cajas[0], cajas };
    piezas.push(z); if (!hechas.has(z.id)) hechas.set(z.id, z);
  }
  const total = new THREE.Box3(); piezas.forEach(p => total.union(p.caja));
  if (!total.isEmpty() && Math.abs(total.min.y) > 1e-6) { const d = -total.min.y; piezas.forEach(p => { p.geo.translate(0, d, 0); for (const b of [p.caja, ...p.cajas]) b.translate(new THREE.Vector3(0, d, 0)); }); total.translate(new THREE.Vector3(0, d, 0)); }
  return { nombre: t(j?.nombre, 80) || 'Modelo', descripcion: t(j?.descripcion, 400), voz: t(j?.voz, 420), supuse: (Array.isArray(j?.supuse) ? j.supuse : []).slice(0, 3).map(x => t(x, 120)), unidad, piezas, total, avisos: [...avisos, ...revisar(piezas, total)] };
}
function voltear(g) { for (const a of Object.values(g.attributes)) { const v = a.array; for (let i = 0; i < v.length; i += 9) for (let k = 0; k < 3; k++) { const q = v[i + 3 + k]; v[i + 3 + k] = v[i + 6 + k]; v[i + 6 + k] = q; } } }
const cifra = x => typeof x !== 'number' ? 0 : +(x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2));
function medidas(f, s) { const c = cifra; switch (f.tipo) { case 'cilindro': case 'tubo': return [['Diámetro', c(Math.max(f.diametro, f.diametro_arriba || 0))], ...(f.tipo === 'tubo' ? [['Hueco', c(f.hueco)]] : []), ['Largo', c(f.alto)]]; case 'esfera': return [['Diámetro', c(f.diametro)]]; case 'aro': return [['Diámetro', c(f.diametro)], ['Grosor', c(f.grosor)]]; case 'varilla': return [['Grosor', c(f.grosor)], ['Ancho', c(s.x)], ['Alto', c(s.y)], ['Fondo', c(s.z)]]; } return [['Ancho', c(s.x)], ['Alto', c(s.y)], ['Fondo', c(s.z)]]; }
/** Lo que se puede medir sin mirar: piezas sueltas, repetidas en el mismo sitio, tamaños absurdos. */
function revisar(P, total) {
  if (!P.length) return ['no quedó ninguna pieza']; const A = [], d = total.getSize(new THREE.Vector3()), tol = Math.max(d.x, d.y, d.z) * .004, N = [];
  P.forEach((p, i) => p.cajas.forEach(b => N.push({ i, b: b.clone().expandByScalar(tol / 2) })));
  const pa = N.map((_, i) => i), f = i => pa[i] === i ? i : pa[i] = f(pa[i]);
  for (let i = 0; i < N.length; i++) for (let k = i + 1; k < N.length; k++) if (N[i].b.intersectsBox(N[k].b)) pa[f(i)] = f(k);
  const g = new Map(); N.forEach((x, i) => { const r = f(i); g.set(r, [...(g.get(r) || []), x.i]); });
  if (g.size > 1) { const may = [...g.values()].sort((a, b) => b.length - a.length); for (const s of new Set(may.slice(1).flat())) A.push('suelta, no toca nada: ' + P[s].nombre); }
  for (let i = 0; i < P.length; i++) for (let k = i + 1; k < P.length; k++) if (P[i].caja.min.distanceTo(P[k].caja.min) < tol / 4 && P[i].caja.max.distanceTo(P[k].caja.max) < tol / 4) A.push(`dos piezas en el mismo sitio: ${P[i].nombre} y ${P[k].nombre}`);
  return A;
}
/** Hacia dónde se va cada pieza al abrir. Las de adentro y las tapas se reparten por el eje más corto para que se vean todas. */
export function abrir(m) {
  const c = m.total.getCenter(new THREE.Vector3()), s = m.total.getSize(new THREE.Vector3()), D = Math.max(s.x, s.y, s.z), P = m.piezas;
  const ej = ['x', 'y', 'z'], cen = P.map(p => p.caja.getCenter(new THREE.Vector3())), R = P.map(() => new THREE.Vector3());
  // apilado: las piezas centradas en un eje se separan en orden a lo largo de él
  let mejor = 'y', cuenta = -1; for (const e of ['y', 'z', 'x']) { const o = ej.filter(x => x !== e), k = P.filter((p, i) => o.every(x => Math.abs(cen[i][x] - c[x]) < s[x] * .09)).length; if (k > cuenta) { cuenta = k; mejor = e; } }
  const o = ej.filter(x => x !== mejor), eje = P.map((_, i) => i).filter(i => o.every(x => Math.abs(cen[i][x] - c[x]) < s[x] * .09)).sort((a, b) => cen[a][mejor] - cen[b][mejor]);
  const T = P.map(p => p.caja.getSize(new THREE.Vector3())), anc = eje.map(i => Math.max(T[i][o[0]], T[i][o[1]])).sort((a, b) => a - b), hueco = (anc[anc.length >> 1] || D) * .16;
  if (eje.length > 2) { let z = 0; const lug = eje.map((i, k) => { if (k) z += (T[eje[k - 1]][mejor] + T[i][mejor]) / 2 + hueco; return z; }), ap = Math.min(1, D * 2.6 / (z || 1)), med = z / 2; eje.forEach((i, k) => { R[i][mejor] = (lug[k] - med) * ap - (cen[i][mejor] - c[mejor]); }); }
  // las demás se van hacia su lado, en proporción a ese lado; si estaban a la altura de una del montón, la siguen
  P.forEach((p, i) => { if (eje.length > 2 && eje.includes(i)) return; const d = cen[i].clone().sub(c), r = R[i]; for (const e of ej) r[e] = d[e] * .55; const q = o.reduce((a, e) => Math.max(a, Math.abs(d[e]) / (s[e] || 1)), 0); if (q > .02) { const e = o.reduce((a, b) => Math.abs(d[a]) / (s[a] || 1) >= Math.abs(d[b]) / (s[b] || 1) ? a : b); r[e] += Math.sign(d[e]) * Math.min(T[i][e], s[e] * .3) * .4 + Math.sign(d[e]) * s[e] * .08; } else r[mejor] += (d[mejor] >= 0 ? 1 : -1) * s[mejor] * .4; if (eje.length > 2) { const j = eje.reduce((a, b) => Math.abs(cen[a][mejor] - cen[i][mejor]) <= Math.abs(cen[b][mejor] - cen[i][mejor]) ? a : b); r[mejor] = R[j][mejor]; } });
  return R;
}
