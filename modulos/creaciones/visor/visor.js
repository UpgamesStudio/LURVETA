import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { armar, abrir } from './modelo3d.mjs';
const $ = s => document.querySelector(s), el = (t, p = {}, ...h) => { const e = Object.assign(document.createElement(t), p); e.append(...h); return e; };
const U = { mm: 'mm', cm: 'cm', m: 'm' }, HABLA = { mm: 'milímetros', cm: 'centímetros', m: 'metros' };
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const num = x => x.toLocaleString('es-CO', { maximumFractionDigits: 2 });

const M = armar(JSON.parse($('#datos').textContent)), P = M.piezas, D = M.total.getSize(new THREE.Vector3()), G = Math.max(D.x, D.y, D.z), C = M.total.getCenter(new THREE.Vector3()), V = abrir(M);
const total = P.reduce((a, p) => a + p.veces, 0);
$('h1').textContent = M.nombre;
$('#resumen').textContent = `${num(D.x < 10 ? +D.x.toFixed(2) : +D.x.toFixed(0))} × ${num(D.y < 10 ? +D.y.toFixed(2) : +D.y.toFixed(0))} × ${num(D.z < 10 ? +D.z.toFixed(2) : +D.z.toFixed(0))} ${U[M.unidad]} · ${total} piezas`;
$('#desc').textContent = M.descripcion;
if (M.supuse.length) $('#supuse').append(el('strong', { textContent: 'Nexa supuso: ' }), M.supuse.join('. ') + '.'); else $('#supuse').remove();

// ── Piezas en texto: sirve sin ver el modelo, y toca la pieza en el dibujo ──
P.forEach((p, i) => { const b = el('button', { type: 'button', onclick: () => elegir(sel === i ? -1 : i) }, el('i'), el('span', {}, el('strong', { textContent: p.nombre + (p.veces > 1 ? ` (${p.veces})` : '') }), el('small', { textContent: p.medidas.map(([a, v]) => `${a} ${num(v)}`).join(' · ') + ' ' + U[M.unidad] }))); b.firstChild.style.background = p.color; b.setAttribute('aria-pressed', 'false'); p.boton = b; $('#lista').append(el('li', {}, b)); });

let tocada = false; const vistas = {};
let sel = -1, ab = 0, meta = 0, nombres = false, pide = false, R, esc, cam, ctl, mallas = [], sombra;
const lienzo = $('canvas'), capa = $('#nombres'), svg = $('#lineas');
try { R = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, preserveDrawingBuffer: false, powerPreference: 'low-power' }); } catch (_) { document.body.classList.add('sin3d'); $('#aviso').textContent = 'Este celular no pudo dibujar el 3D. Abajo están todas las piezas con sus medidas.'; }
if (R) {
  esc = new THREE.Scene(); cam = new THREE.PerspectiveCamera(32, 1, G / 200, G * 60);
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const pm = new THREE.PMREMGenerator(R); esc.environment = pm.fromScene(new RoomEnvironment(), .03).texture; esc.environmentIntensity = .62; pm.dispose();
  const sol = new THREE.DirectionalLight('#fff4e6', 2.1); sol.position.copy(C).add(new THREE.Vector3(-.9, 1.7, 1.1).multiplyScalar(G * 1.6)); sol.target.position.copy(C); sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024); sol.shadow.radius = 5; sol.shadow.bias = -.0004; sol.shadow.normalBias = G * .004; const k = sol.shadow.camera; k.left = k.bottom = -G * 1.5; k.right = k.top = G * 1.5; k.near = G * .1; k.far = G * 6; esc.add(sol, sol.target);
  sombra = new THREE.Mesh(new THREE.PlaneGeometry(G * 14, G * 14).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .28 })); sombra.receiveShadow = true; esc.add(sombra);
  const MAT = { metal: [1, .28], metal_oscuro: [.9, .42], oro: [1, .24], cobre: [1, .3], plastico: [0, .55], plastico_brillante: [0, .18], goma: [0, .92], madera: [0, .68], tela: [0, 1], piel: [0, .62], piedra: [0, .88], pintura: [.1, .35], vidrio: [0, .04], luz: [0, .5] };
  P.forEach((p, i) => { const [metalness, roughness] = MAT[p.material] || MAT.plastico, m = new THREE.MeshStandardMaterial({ color: p.color, metalness, roughness }); if (p.material === 'vidrio') Object.assign(m, { transparent: true, opacity: .16, depthWrite: false }); if (p.material === 'luz') { m.emissive.set(p.color); m.emissiveIntensity = 1.2; } const x = new THREE.Mesh(p.geo, m); x.castShadow = p.material !== 'vidrio'; x.receiveShadow = true; x.userData.i = i; x.renderOrder = p.material === 'vidrio' ? 2 : 0; esc.add(x); mallas.push(x); });
  ctl = new OrbitControls(cam, lienzo); ctl.enableDamping = !quieto; ctl.dampingFactor = .09; ctl.minDistance = G * .5; ctl.maxDistance = G * 9; ctl.maxPolarAngle = Math.PI * .94; ctl.addEventListener('change', pintar); ctl.addEventListener('start', () => tocada = true);
  // Tocar una pieza (sin confundirlo con girar)
  let a = null; lienzo.addEventListener('pointerdown', e => a = [e.clientX, e.clientY]);
  lienzo.addEventListener('pointerup', e => { if (!a || Math.hypot(e.clientX - a[0], e.clientY - a[1]) > 7) return; const r = lienzo.getBoundingClientRect(), y = new THREE.Raycaster(); y.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); const h = y.intersectObjects(mallas); const t = h.find(q => P[q.object.userData.i].material !== 'vidrio') && ab > .15 ? h[0] : h.find(q => P[q.object.userData.i].material !== 'vidrio') || h[0]; elegir(t ? t.object.userData.i : -1); });
  lienzo.addEventListener('keydown', e => { const k = { ArrowLeft: [-.18, 0], ArrowRight: [.18, 0], ArrowUp: [0, -.14], ArrowDown: [0, .14] }[e.key], z = { '+': .88, '=': .88, '-': 1.14 }[e.key]; if (!k && !z) return; e.preventDefault(); tocada = true; const s = new THREE.Spherical().setFromVector3(cam.position.clone().sub(ctl.target)); if (k) { s.theta += k[0]; s.phi = Math.min(2.9, Math.max(.1, s.phi + k[1])); } else s.radius *= z; cam.position.setFromSpherical(s).add(ctl.target); ctl.update(); pintar(); });
  new ResizeObserver(medir).observe($('#escena')); poner(0); medir(); encuadrar(true);
}
function caja() { const b = new THREE.Box3(); P.forEach((p, i) => b.union(p.caja.clone().translate(V[i].clone().multiplyScalar(ab)))); return b; }
function lejos(b, c, dir) { // distancia justa: se proyectan las ocho esquinas, dejando sitio a los nombres
  const f = Math.tan(cam.fov * Math.PI / 360), w = f * cam.aspect * (nombres ? .6 : .86), h = f * .84, x = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), y = new THREE.Vector3().crossVectors(dir, x); let d = 0;
  for (let i = 0; i < 8; i++) { const q = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(c); d = Math.max(d, Math.abs(q.dot(x)) / w + q.dot(dir), Math.abs(q.dot(y)) / h + q.dot(dir)); } return d;
}
function mejor(v) {
  const k = v + '|' + nombres + '|' + cam.aspect.toFixed(2); if (vistas[k]) return vistas[k]; ab = v; const b = caja(), c = b.getCenter(new THREE.Vector3()); let m = 1e9, r;
  const plano = D.y < Math.min(D.x, D.z) * .35; for (const az of [28, 38, 52, -28, 14, ...(v ? [66, -48] : [])]) for (const al of plano ? [48, 38, 58] : [18, 26, 34]) { const a = az * Math.PI / 180, e = al * Math.PI / 180, u = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), d = lejos(b, c, u) * (az === 28 ? .97 : az === 14 ? 1.06 : 1); if (d < m) { m = d; r = u; } }
  return vistas[k] = r;
}
function encuadrar(primera) {
  const b = caja(), c = b.getCenter(new THREE.Vector3()); let dir = cam.position.clone().sub(ctl.target).normalize();
  // mientras nadie la gire, la vista es la que mejor llena esta pantalla, cerrada y abierta
  if (primera) tocada = false;
  if (!tocada) { const v = ab; const A = mejor(0), Z = ab > 0 ? mejor(1) : A; ab = v; dir = A.clone().lerp(Z, ab).normalize(); }
  ctl.target.copy(c); cam.position.copy(c).addScaledVector(dir, lejos(b, c, dir)); ctl.update(); pintar();
}
function poner(v) { ab = v; mallas.forEach((m, i) => m.position.copy(V[i]).multiplyScalar(v)); if (sombra) { sombra.position.y = Math.min(0, caja().min.y) - G * .002; sombra.material.opacity = .28 * (1 - v * .75); } }
function animar() { const d = meta - ab; if (Math.abs(d) < .004 || quieto) { poner(meta); encuadrar(); return; } poner(ab + d * .16); encuadrar(); requestAnimationFrame(animar); }
function medir() { const r = $('#escena').getBoundingClientRect(); if (!r.width) return; R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); encuadrar(); }
function pintar() { if (!pide) { pide = true; requestAnimationFrame(() => { pide = false; const sigue = ctl.update(); R.render(esc, cam); rotular(); if (sigue) pintar(); }); } }

// ── Nombres a los lados, con su línea; nunca se montan ──
const tags = P.map((p, i) => { const b = el('button', { type: 'button', tabIndex: -1, textContent: p.nombre, onclick: () => elegir(i) }); b.setAttribute('aria-hidden', 'true'); capa.append(b); return b; });
function rotular() {
  const W = lienzo.clientWidth, H = lienzo.clientHeight; let li = ''; // en pantallas chicas, los nombres de las piezas más grandes; el resto sale al tocarlas
  const cabe = Math.max(2, Math.floor((H - 16) / 30)), mx = Math.min(P.length, 2 * Math.min(cabe, W < 600 ? 7 : 14)); const ver = nombres ? P.map((p, i) => [i, p.una.getSize(new THREE.Vector3()).length() * (i === sel ? 1e6 : 1)]).sort((a, b) => b[1] - a[1]).slice(0, mx).map(x => x[0]) : [];
  const alto = 30, tope = 8, cab = Math.floor((H - tope * 2) / alto), pt = ver.map(i => { const b = (P[i].veces > 1 ? P[i].una : P[i].caja), q = b.getCenter(new THREE.Vector3()).addScaledVector(V[i], ab).project(cam); return { i, x: (q.x + 1) / 2 * W, y: (1 - q.y) / 2 * H }; });
  pt.sort((a, b) => a.x - b.x); const mit = Math.ceil(pt.length / 2), L = [pt.slice(0, mit), pt.slice(mit)];
  tags.forEach(t => t.hidden = true);
  L.forEach((l, k) => { l.sort((a, b) => a.y - b.y); l = l.slice(0, cab); const n = l.length, me = l.reduce((a, q) => a + q.y, 0) / (n || 1); let y = Math.max(tope, Math.min(me - n * alto * .5, H - tope - n * alto)); l.forEach((q, j) => { q.ty = Math.max(y, Math.min(q.y - alto / 2, H - tope - (n - j) * alto)); y = q.ty + alto; const t = tags[q.i]; t.hidden = false; t.style.cssText = `top:${q.ty}px;${k ? 'right' : 'left'}:8px`; t.className = q.i === sel ? 'si' : ''; const w = t.offsetWidth, x0 = k ? W - 8 - w : 8 + w; li += `<path d="M${x0.toFixed(0)} ${(q.ty + 13).toFixed(0)}L${q.x.toFixed(0)} ${q.y.toFixed(0)}"/><circle cx="${q.x.toFixed(0)}" cy="${q.y.toFixed(0)}" r="3"/>`; }); });
  svg.innerHTML = li;
}
function elegir(i) {
  sel = i; P.forEach((p, k) => p.boton.setAttribute('aria-pressed', String(k === i)));
  mallas.forEach((m, k) => { const g = P[k].material === "vidrio" ? .16 : 1; m.material.transparent = i >= 0 && k !== i || g < 1; m.material.opacity = i >= 0 && k !== i ? .13 : g; m.material.depthWrite = !(i >= 0 && k !== i) && g === 1; m.material.needsUpdate = true; });
  const f = $('#ficha'); f.hidden = i < 0; if (i >= 0) { const p = P[i]; $('#fnombre').textContent = p.nombre + (p.veces > 1 ? ` (${p.veces} iguales)` : ''); $('#fpara').textContent = p.para_que; $('#fmed').replaceChildren(...p.medidas.map(([a, v]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: `${num(v)} ${U[M.unidad]}` })))); }
  if (R) pintar();
}
$('#cerrar').onclick = () => { const b = P[sel]?.boton; elegir(-1); b?.focus({ preventScroll: true }); };
$('#abrir').oninput = e => { meta = e.target.value / 100; e.target.setAttribute('aria-valuetext', meta === 0 ? 'cerrado' : meta === 1 ? 'abierto del todo' : `abierto al ${e.target.value} por ciento`); if (R) { poner(meta); encuadrar(); } };
$('#bnom').onclick = e => { nombres = !nombres; e.currentTarget.setAttribute('aria-pressed', nombres); if (R) encuadrar(); };
$('#bcen').onclick = () => { elegir(-1); if (R) encuadrar(true); };
if (P.length < 3) $('#cabrir').hidden = true;

// ── Descargas ──
const limpio = M.nombre.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'modelo', met = { mm: .001, cm: .01, m: 1 }[M.unidad];
const guardar = window.nexaGuardar || (async (nombre, blob) => { const a = el('a', { href: URL.createObjectURL(blob), download: nombre }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4e3); });
export const archivos = {
  async glb() { const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js'); const g = new THREE.Group(); g.name = M.nombre; P.forEach((p, i) => { const m = new THREE.Mesh(p.geo, mallas[i]?.material.clone()); m.material.transparent = p.material === 'vidrio'; m.material.opacity = p.material === "vidrio" ? .16 : 1; m.name = p.nombre; m.userData = { para_que: p.para_que }; g.add(m); }); g.scale.setScalar(met); g.updateMatrixWorld(true); return new Blob([await new GLTFExporter().parseAsync(g, { binary: true })], { type: 'model/gltf-binary' }); },
  // STL en milímetros y con z hacia arriba, como lo esperan los programas de impresión
  async stl() { const N = P.reduce((a, p) => a + p.geo.attributes.position.count / 3, 0), b = new ArrayBuffer(84 + N * 50), d = new DataView(b), k = met * 1000; d.setUint32(80, N, true); let o = 84; const A = new THREE.Vector3(), B = A.clone(), E = A.clone(), n = A.clone(), t = A.clone(); for (const p of P) { const q = p.geo.attributes.position; for (let i = 0; i < q.count; i += 3) { A.fromBufferAttribute(q, i); B.fromBufferAttribute(q, i + 1); E.fromBufferAttribute(q, i + 2); n.subVectors(B, A).cross(t.subVectors(E, A)).normalize(); for (const [v, s] of [[n, 1], [A, k], [B, k], [E, k]]) { d.setFloat32(o, v.x * s, true); d.setFloat32(o + 4, -v.z * s, true); d.setFloat32(o + 8, v.y * s, true); o += 12; } o += 2; } } return new Blob([b], { type: 'model/stl' }); },
  async png() { R.render(esc, cam); return new Promise(r => lienzo.toBlob(r, 'image/png')); },
};
for (const b of document.querySelectorAll('[data-baja]')) b.onclick = async () => { const s = $('#estado'); s.textContent = 'Preparando…'; try { await guardar(`${limpio}.${b.dataset.baja}`, await archivos[b.dataset.baja]()); s.textContent = 'Listo.'; } catch (_) { s.textContent = 'No se guardó.'; } };
window.nexa3d = { M, archivos, poner: v => { meta = v; poner(v); encuadrar(); }, nombres: v => { nombres = v; encuadrar(); }, elegir, vista: (x, y, z) => { tocada = true; cam.position.copy(ctl.target).add(new THREE.Vector3(x, y, z).normalize().multiplyScalar(cam.position.distanceTo(ctl.target))); encuadrar(); }, tri: () => R.info.render.triangles };
document.body.dataset.listo = 1;
