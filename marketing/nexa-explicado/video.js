import * as THREE from 'three';
const O = window.Orbita, P = O.pantallas, { h, s, COLOR } = O, W = 1920, H = 1080;
const $ = id => document.getElementById(id);
const T = await (await fetch('tiempos.json')).json();
await document.fonts.load("500 40px 'Outfit'"); await document.fonts.load("400 40px 'Outfit'");

// ── Tiempo ────────────────────────────────────────────────────────────────────────────────────
const F = Object.fromEntries(T.frases.map(f => [f.id, f])), ini = id => F[id].inicio, fin = id => F[id].fin;
const plano = x => x.toLowerCase().normalize('NFD').replace(/[^a-zñ]/g, '');
/** Cuándo empieza a sonar la palabra (la primera que contenga `p`). Si Whisper la oyó distinta, se reparte por la posición en el texto. */
function di(id, p, n = 0) {
  const f = F[id], x = f.palabras.filter(w => plano(w[0]).includes(plano(p)))[n]; if (x) return x[1];
  const i = f.texto.toLowerCase().indexOf(p.toLowerCase()); console.warn('sin palabra', id, p); return f.inicio + (f.fin - f.inicio) * Math.max(0, i) / f.texto.length;
}
window.nivelDe = (voz, t) => { const f = T.frases.find(f => t >= f.inicio - .05 && t <= f.fin + .15); if (!f || (voz && f.voz !== voz)) return 0; const x = t * 60, i = x | 0, n = T.nivel; return Math.max(0, (n[i] || 0) + ((n[i + 1] || 0) - (n[i] || 0)) * (x - i)); };
/** Nivel suavizado (ventana de 0,15 s), para que nada tiemble. */
const nivel = (voz, t) => { let a = 0; for (let k = -4; k <= 4; k++) a += window.nivelDe(voz, t + k / 55); return a / 9; };

const lim = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mez = (a, b, u) => a + (b - a) * u, tramo = (t, a, b) => lim((t - a) / (b - a));
const E = {
  lin: x => x, sale: x => 1 - Math.pow(1 - x, 4), suave: x => x < .5 ? 8 * x ** 4 : 1 - Math.pow(-2 * x + 2, 4) / 2, seno: x => .5 - .5 * Math.cos(Math.PI * x), entra: x => x * x * x,
  salto: x => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2)
};
/** Pista de valores: [[t, v], [t, v, curva]…]. Entre dos puntos usa la curva del que llega. */
function pista(t, ps) { if (t <= ps[0][0]) return ps[0][1]; for (let i = 1; i < ps.length; i++) if (t < ps[i][0]) { const [a, x] = ps[i - 1], [b, y, c] = ps[i]; return mez(x, y, (c || E.suave)((t - a) / (b - a))); } return ps[ps.length - 1][1]; }
/** 0 → 1 → 0 entre a y b, con entrada y salida. */
const vive = (t, a, b, e = .5, q = .4) => E.sale(tramo(t, a, a + e)) * (1 - E.seno(tramo(t, b - q, b)));

// ── Los cortes ────────────────────────────────────────────────────────────────────────────────
const A = {
  nace: ini('llama'), paso1: ini('nombre') - .7, toca: di('nombre', 'burbuja') + .25, oye: di('nombre', 'burbuja') + .55,
  dentro: ini('texto') - .25, piezas: ini('piezas'), mapa: ini('facil') - .25, fuera: ini('repito') - .75, cuenta: fin('espera') - 2.7,
  paso4: ini('hago') - .55, hecho: fin('hago') + .25, galeria: ini('demas') - .45, todos: fin('ayuda') - .1, nunca: ini('nunca') - .6, gratis: ini('gratis') - .55, dices: ini('dices') - .55, cierre: ini('descarga') - .2, fin: T.duracion
};
const SFX = window.SFX = []; const suena = (t, tipo, g = 1, p = 0) => SFX.push({ t: +t.toFixed(3), tipo, g, p });

// ── Tres dimensiones ──────────────────────────────────────────────────────────────────────────
const gl = new THREE.WebGLRenderer({ canvas: $('tres'), antialias: true, alpha: true, preserveDrawingBuffer: true });
gl.setPixelRatio(1); gl.setSize(W, H, false); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05;
const escena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, W / H, .05, 60);
{ // Estudio: tres paneles de luz en un cuarto oscuro. Dan los filos del metal y el brillo del aro
  const cuarto = new THREE.Scene(), panel = (x, y, z, w, a, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, a), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); cuarto.add(m); };
  cuarto.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.MeshBasicMaterial({ color: '#0b0a0b', side: THREE.BackSide })));
  panel(0, 9, 2, 9, 4, '#fff6ea', 9); panel(-9, 2, 3, 2.2, 9, '#fff1e0', 7); panel(9, 0, -2, 1.6, 9, '#ffd9ad', 6); panel(2, 2, 12, 5, 3, '#ffffff', .9); panel(0, -9, 0, 9, 5, '#3a2413', 1.2);
  const pm = new THREE.PMREMGenerator(gl); escena.environment = pm.fromScene(cuarto, .03).texture;
}
const clave = new THREE.DirectionalLight('#fff4e6', 1.5); clave.position.set(-3, 6, 7); escena.add(clave);

// El aro: cuatro trozos que juntos son el logo y, separados, los cuatro pasos
const LADOS = 28, LARGO = 64, TAPA = 9, FILAS = LARGO + 2 * TAPA;
function trozo(mat) {
  const g = new THREE.BufferGeometry(), n = (FILAS + 1) * (LADOS + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), idx = [];
  for (let i = 0; i < FILAS; i++) for (let j = 0; j < LADOS; j++) { const a = i * (LADOS + 1) + j, b = a + LADOS + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false;
  /** Arco de a0 a a1 (grados, sentido del reloj, 0 = derecha) de radio R y grosor w, con puntas redondas. */
  m.arco = (R, w, a0, a1) => {
    m.visible = a1 - a0 > .05; if (!m.visible) return; const q = w / 2;
    for (let i = 0; i <= FILAS; i++) {
      let u, k = 1, d = 0;
      if (i < TAPA) { const f = (i / TAPA - 1) * Math.PI / 2; u = 0; k = Math.cos(f); d = Math.sin(f); } else if (i > FILAS - TAPA) { const f = (i - FILAS + TAPA) / TAPA * Math.PI / 2; u = 1; k = Math.cos(f); d = Math.sin(f); } else u = (i - TAPA) / LARGO;
      const g = -(a0 + (a1 - a0) * u) * Math.PI / 180, cx = Math.cos(g), cy = Math.sin(g), tx = cy, ty = -cx;
      for (let j = 0; j <= LADOS; j++) { const f = j / LADOS * 2 * Math.PI, r = Math.cos(f), z = Math.sin(f), o = (i * (LADOS + 1) + j) * 3, nx = cx * r * k + tx * d, ny = cy * r * k + ty * d, nz = z * k;
        pos[o] = cx * R + nx * q; pos[o + 1] = cy * R + ny * q; pos[o + 2] = nz * q; nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz; }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  };
  return m;
}
const loza = new THREE.MeshPhysicalMaterial({ color: '#efebe4', roughness: .34, clearcoat: .7, clearcoatRoughness: .22, envMapIntensity: .62, transparent: true });
const brasa = new THREE.MeshStandardMaterial({ color: '#F0913A', emissive: '#EE7A1C', emissiveIntensity: .8, roughness: .5, envMapIntensity: .4, transparent: true });
const aro = new THREE.Group(), trozos = [0, 1, 2, 3].map(() => trozo(loza)), punto = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), brasa), farol = new THREE.PointLight('#ffb066', 0, 9, 1.7);
const marcaMat = new THREE.MeshBasicMaterial({ color: '#F4F1EC', transparent: true }), marcas = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.5, 1, 4, 8), marcaMat, 90); marcas.frustumCulled = false;
aro.add(...trozos, punto, marcas); escena.add(aro, farol);
const halo = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,190,120,.55)'); g.addColorStop(.18, 'rgba(250,160,80,.26)'); g.addColorStop(.5, 'rgba(240,140,60,.07)'); g.addColorStop(1, 'rgba(240,140,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); return new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); })();
escena.add(halo);
// Su reflejo en una mesa oscura
const reflejo = new THREE.Group(); reflejo.add(...trozos.map(m => { const c = new THREE.Mesh(m.geometry, loza); c.frustumCulled = false; c.de = m; return c; })); const puntoR = new THREE.Mesh(punto.geometry, brasa); reflejo.add(puntoR); const espejo = new THREE.Group(); espejo.scale.y = -1; espejo.add(reflejo); escena.add(espejo);
const mesaMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec3 p; void main(){ vec4 w = modelMatrix*vec4(position,1.); p = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }', fragmentShader: 'varying vec3 p; uniform float k; void main(){ gl_FragColor = vec4(.035,.035,.043, mix(.80,0., smoothstep(1.,9.,length(p.xz*vec2(.8,1.))))*k); }' });
const mesa = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), mesaMat); mesa.rotation.x = -Math.PI / 2; mesa.renderOrder = 5; escena.add(mesa);

/** El logo: radio, grosor, hueco y punto en las proporciones del símbolo de Nexa. */
const LOGO = { w: .483, a: -45, h: 38.5, pr: .362, pd: .376 }, OYE = { w: .11, a: -45, h: 9.5, pr: .088, pd: .01 };
const quat = new THREE.Quaternion(), mat4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), esc = new THREE.Vector3(), eje = new THREE.Vector3(0, 0, 1);
/** e: { x, y, z, R, w, a, h, pr, pd, dibujo 0..1, sep 0..1 (cuatro pasos), voz, t, rx, ry, ver, puntoEn? [x,y] relativo, pisa } */
function ponAro(e) {
  aro.visible = halo.visible = espejo.visible = e.ver > .002; mesa.visible = espejo.visible && e.pisa > .01; if (!aro.visible) { farol.intensity = 0; return; }
  aro.position.set(e.x, e.y, e.z || 0); aro.rotation.set(e.rx || 0, e.ry || 0, 0);
  const R = e.R, w = e.w * R, a0 = e.a + e.h, largo = (360 - 2 * e.h) * e.dibujo;
  trozos.forEach((m, i) => { const l0 = a0 + largo * i / 4, l1 = a0 + largo * (i + 1) / 4, s0 = -90 + 90 * i + 9 + 360 * (i < 1 ? 0 : 0), s1 = s0 + 72, u = e.sep || 0, c = mez(l0, s0 + (e.a + e.h > 0 ? 0 : 0), u); m.arco(R, w, c, Math.max(c, mez(l1, s1, u))); });
  const g = -e.a * Math.PI / 180, d = R * (1 + e.pd), f = e.libre || 0, px = mez(Math.cos(g) * d, e.lx || 0, f), py = mez(Math.sin(g) * d, e.ly || 0, f), pr = Math.max(.0001, e.pr * R);
  punto.position.set(px, py, 0); punto.scale.setScalar(pr);
  loza.opacity = brasa.opacity = e.ver; loza.depthWrite = brasa.depthWrite = e.ver > .5; brasa.emissiveIntensity = .55 + .35 * (e.brillo || 0);
  aro.updateMatrixWorld(); punto.getWorldPosition(v3); farol.position.copy(v3); farol.position.z += pr * .6; farol.intensity = 5 * R * R * e.ver * (.8 + (e.brillo || 0)); farol.distance = 7 * R; halo.position.copy(v3); halo.scale.setScalar(pr * (7.5 + 3 * (e.brillo || 0))); halo.material.opacity = e.ver * .8;
  const suelo = -1.98; espejo.position.y = 2 * suelo; reflejo.position.copy(aro.position); reflejo.rotation.copy(aro.rotation); reflejo.children.forEach(c => { if (c.de) c.visible = c.de.visible; }); puntoR.position.copy(punto.position); puntoR.scale.copy(punto.scale); espejo.visible = mesa.visible; mesa.position.y = suelo; mesaMat.uniforms.k.value = mez(1, 1, e.pisa);
  // Las marcas de la voz
  const n = 90, voz = e.voz || 0, am = (e.marcas || 0) * e.ver; marcas.visible = am > .01; marcaMat.opacity = am;
  for (let i = 0; i < n; i++) {
    const gr = i * 360 / n, q = O.modulo(gr - e.a, 360), ok = q > e.h + 6 && q < 354 - e.h, u = (q - e.h) / (360 - 2 * e.h);
    const v = voz * Math.pow(Math.sin(Math.PI * lim(u)), .6) * Math.pow(Math.abs(Math.sin(u * 17 + e.t * 6) * .6 + Math.sin(u * 41 - e.t * 9) * .4), 1.3), lar = R * (.018 + v * .34), r = R * (1 + e.w / 2 + .075) + lar / 2, k = -gr * Math.PI / 180, gros = R * .019;
    quat.setFromAxisAngle(eje, k - Math.PI / 2); mat4.compose(v3.set(Math.cos(k) * r, Math.sin(k) * r, 0), quat, ok ? esc.set(gros, lar / 2 + gros / 2, gros) : esc.set(0, 0, 0)); marcas.setMatrixAt(i, mat4);
  }
  marcas.instanceMatrix.needsUpdate = true;
}

// El teléfono: cuerpo de titanio en WebGL y, encima, la pantalla de la app en el mismo espacio (CSS 3D con la misma cámara)
const PX = .92 / 150;
function redondo(w, a, r) { const f = new THREE.Shape(), x = -w / 2, y = -a / 2; f.moveTo(x + r, y); f.lineTo(x + w - r, y); f.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); f.lineTo(x + w, y + a - r); f.absarc(x + w - r, y + a - r, r, 0, Math.PI / 2); f.lineTo(x + r, y + a); f.absarc(x + r, y + a - r, r, Math.PI / 2, Math.PI); f.lineTo(x, y + r); f.absarc(x + r, y + r, r, Math.PI, 1.5 * Math.PI); return f; }
const titanio = new THREE.MeshPhysicalMaterial({ color: '#8d867d', metalness: 1, roughness: .27, envMapIntensity: 1.25 }), cristal = new THREE.MeshPhysicalMaterial({ color: '#050506', roughness: .12, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: .5 });
const gCuerpo = new THREE.ExtrudeGeometry(redondo(408, 862, 58), { depth: 30, bevelEnabled: true, bevelThickness: 7, bevelSize: 5, bevelSegments: 6, curveSegments: 28 }); gCuerpo.translate(0, 0, -37.5);
const gFrente = new THREE.ExtrudeGeometry(redondo(407, 861, 57.5), { depth: 1, bevelEnabled: true, bevelThickness: 1, bevelSize: 1, bevelSegments: 2, curveSegments: 28 }); gFrente.translate(0, 0, -1.2);
const gBoton = new THREE.ExtrudeGeometry(redondo(6, 78, 3), { depth: 9, bevelEnabled: true, bevelThickness: 1.5, bevelSize: 1.5, bevelSegments: 3 });
const telefonos = [];
function telefono() {
  const g = new THREE.Group(), b1 = new THREE.Mesh(gBoton, titanio), b2 = new THREE.Mesh(gBoton, titanio); b1.position.set(210, 130, -27); b2.position.set(210, 235, -27); b2.scale.y = 1.5;
  g.add(new THREE.Mesh(gCuerpo, titanio), new THREE.Mesh(gFrente, cristal), b1, b2); g.scale.setScalar(PX); escena.add(g);
  const capa = h('div', { class: 'ob-escena' }), sombra = h('div', { class: 'sombra' }), nodo = h('div', { class: 'tel' }, capa, h('div', { class: 'vidrio' }), sombra); capa.style.setProperty('--k', 1); capa.append(h('div', { class: 'agujero' })); $('camara').append(nodo);
  const tel = { g, nodo, capa, pantallas: {},
    suma(id, p) { tel.pantallas[id] = p; capa.append(p.nodo); return p; },
    /** ver: { id: opacidad }. Lo que no está, apagado. */
    pon({ x, y = 0, z = 0, rx = 0, ry = 0, rz = 0, e = 1, oscuro = 0, ver = 1 }, pantallas) {
      g.visible = ver > .5; nodo.style.display = ver > .5 ? '' : 'none'; if (ver <= .5) return;
      g.position.set(x, y, z); g.rotation.set(rx, ry, rz); g.scale.setScalar(PX * e); g.updateMatrixWorld(); sombra.style.opacity = oscuro;
      for (const k in tel.pantallas) { const o = pantallas[k] || 0, n = tel.pantallas[k].nodo; n.style.opacity = o; n.style.visibility = o > .004 ? '' : 'hidden'; }
      const m = g.matrixWorld.elements, q = v => Math.abs(v) < 1e-9 ? 0 : +v.toFixed(8);
      nodo.style.transform = `translate(-50%,-50%) matrix3d(${[m[0], m[1], m[2], m[3], -m[4], -m[5], -m[6], -m[7], m[8], m[9], m[10], m[11], m[12], m[13], m[14], m[15]].map(q).join(',')})`;
    } };
  telefonos.push(tel); return tel;
}
function ponCamara(x, y, z, mx = x, my = y) {
  cam.position.set(x, y, z); cam.lookAt(mx, my, 0); cam.updateMatrixWorld();
  const f = cam.projectionMatrix.elements[5] * H / 2, m = cam.matrixWorldInverse.elements, q = v => Math.abs(v) < 1e-9 ? 0 : +v.toFixed(8);
  $('mundo').style.perspective = f + 'px';
  $('camara').style.transform = `translateZ(${f}px) matrix3d(${[m[0], -m[1], m[2], m[3], m[4], -m[5], m[6], m[7], m[8], -m[9], m[10], m[11], m[12], -m[13], m[14], m[15]].map(q).join(',')}) translate(${W / 2}px,${H / 2}px)`;
}
/** Dónde cae un punto de la pantalla en el mundo, a profundidad z = 0 con la cámara de frente a 13. */
const UNI = 13 * Math.tan(14 * Math.PI / 180) / 540, mx = px => (px - 960) * UNI, my = py => (540 - py) * UNI;

// ── Las pantallas ─────────────────────────────────────────────────────────────────────────────
const PEND = { pendientes: true };
const PASOS = [{ verbo: 'Abriendo', hecho: 'Abrí WhatsApp', ahora: 'Abro WhatsApp', falta: 'Abrir WhatsApp' }, { verbo: 'Buscando', hecho: 'Abrí el chat de Camila Rojas', ahora: 'Busco el chat de Camila Rojas', falta: 'Buscar el chat de Camila Rojas' }, { verbo: 'Escribiendo', hecho: 'Escribí «Ya voy para allá»', ahora: 'Escribo «Ya voy para allá»', falta: 'Escribir «Ya voy para allá»' }, { verbo: 'Enviando', hecho: 'Lo envié', ahora: 'Lo envío', falta: 'Enviar' }];
const tel = telefono(), t2 = telefono(), t3 = telefono(), t4 = telefono(), t5 = telefono();
const onda = h('div', { class: 'onda' }), burbuja = h('div', { class: 'burbuja' }, O.logo(38));
const casa = h('section', { class: 'ob-pantalla' }, h('div', { class: 'casa' }, h('b', {}, '9:41'), h('em', {}, 'Viernes'), [0, 1, 2, 3].flatMap(c => [0, 1].map(f => { const i = h('i', {}); i.style.left = 30 + c * 89.3 + 'px'; i.style.top = 620 + f * 92 + 'px'; return i; }))), onda, burbuja);
tel.suma('casa', { nodo: casa });
const oye = tel.suma('oye', P.escuchando({}, PEND)), enviar = tel.suma('enviar', P.enviar({ otro: 'Tomás', quien: 'Camila Rojas', app: 'WhatsApp', dice: 'Ya voy para allá', fase: 'lee' }, PEND)), orden = tel.suma('orden', P.orden({ pasos: PASOS }, PEND));
const leeEn = a => P.msLee({ nombre: 'Marta Gil', app: 'WhatsApp', mensajes: [{ txt: '¿Ya saliste?' }, { txt: 'Te dejé la comida en la nevera y las llaves con el portero.' }, { txt: 'Avísame cuando llegues.' }], i: 1, avance: a }, PEND);
t2.suma('lee', leeEn(0)); t3.suma('suena', P.recSuena({ hora: 9, minuto: 30, texto: 'Odontología', antes: 60 }));
t4.suma('frente', P.camFrente({ vista: window.VISTAS.mesa(), titulo: 'Una mesa con tres cosas', cosas: [{ txt: 'Un pocillo con tinto', hora: 10, nota: 'cerca de tu mano' }, { txt: 'Unas llaves', hora: 2 }, { txt: 'Un celular boca arriba', hora: 6, nota: 'lo más cerca' }], sigue: '¿el tinto está lleno?' }, PEND));
t5.suma('ayuda', P.ayLlama({ nombre: 'Marta Gil', siguiente: 'Andrés Peña', contactos: ['Marta Gil', 'Andrés Peña', 'Lucía Mora'], ubicacion: 'enviada' }));

// ── Letras ────────────────────────────────────────────────────────────────────────────────────
const letras = [];
/**
 * Texto por palabras. `en`: cuándo entra cada una (un número = todas seguidas; una lista = una por palabra). `sale`: cuándo se va.
 * *palabra* va en ámbar. o: { x, y, z tamaño, gris, centro, paso }
 */
function letra(txt, en, sale, o) {
  const n = h('div', { class: 'txt' + (o.gris ? ' grisc' : '') }), ps = txt.split(' ').map((w, i, l) => { const e = h('span', w.includes('*') ? { class: 'am' } : {}, w.replace(/\*/g, '') + (i < l.length - 1 ? ' ' : '')); n.append(e); return e; });
  n.style.fontSize = o.z + 'px'; n.style.left = o.x + 'px'; n.style.top = o.y + 'px'; if (o.centro) n.style.transform = 'translateX(-50%)'; $('letras').append(n);
  const cuando = ps.map((_, i) => Array.isArray(en) ? en[Math.min(i, en.length - 1)] : en + i * (o.paso || .055));
  letras.push(t => {
    const v = t > cuando[0] - .1 && t < sale + .02; n.style.display = v ? '' : 'none'; if (!v) return;
    const q = E.entra(tramo(t, sale - .38, sale));
    ps.forEach((e, i) => { const u = E.sale(tramo(t, cuando[i], cuando[i] + .75)), b = (1 - u) * 10 + q * 8; e.style.opacity = u * (1 - q); e.style.transform = `translateY(${((1 - u) * .32 * o.z - q * .12 * o.z).toFixed(2)}px)`; e.style.filter = b > .15 ? `blur(${b.toFixed(2)}px)` : ''; });
  });
  return n;
}
const IZQ = 172;
// Presentación
letra('Soy *Nexa*', [ini('soy'), di('soy', 'nexa')], ini('hablas') - .15, { x: 985, y: 405, z: 168 });
letra('La asistente de voz de Lurveta', di('soy', 'la'), ini('hablas') - .15, { x: 993, y: 606, z: 50, gris: 1 });
letra('Me hablas', ini('hablas'), ini('muestro') - .15, { x: 985, y: 372, z: 92 }); letra('como a una persona.', di('hablas', 'como'), ini('muestro') - .15, { x: 985, y: 474, z: 92 });
letra('*Yo* *lo* *hago* *en* *tu* *celular.*', di('hablas', 'yo'), ini('muestro') - .15, { x: 987, y: 616, z: 62 });
letra('Cómo funciono,', ini('muestro') + .1, A.paso1 - .05, { x: 985, y: 408, z: 118 }); letra('con una sola frase.', di('muestro', 'con'), A.paso1 - .05, { x: 989, y: 552, z: 72, gris: 1 });
// Los cuatro pasos: el nombre vive junto al aro de progreso
const PASO = [['Me llamas', A.paso1 + .55, A.dentro + .1], ['Te entiendo', A.dentro + .3, A.fuera + .05], ['Te confirmo', A.fuera + .45, A.paso4 + .05], ['Lo hago', A.paso4 + .3, A.galeria + .1]];
const nombres = PASO.map(([n, a, b]) => letra(n, a, b, { x: 0, y: 0, z: 124 })); nombres.forEach(n => { n.style.transformOrigin = '0 50%'; n.style.transform = ''; });
const SUB = { x: IZQ + 4, y: 622, z: 44, gris: 1 };
letra('Di «Nexa» o toca la burbuja.', di('nombre', 'dices'), ini('orden') - .25, SUB);
letra('Y pides las cosas como te salgan.', ini('orden') - .1, A.dentro + .1, SUB);
letra('Te leo todo antes de enviar.', ini('repito') + .25, ini('espera') - .2, SUB);
letra('Tienes tres segundos.', ini('espera'), di('espera', 'si') - .1, SUB); letra('Si dices «espera», no sale nada.', di('espera', 'si'), A.paso4, SUB);
letra('Cuatro pasos, y me puedes parar.', A.paso4 + .6, A.hecho - .1, SUB); letra('*Listo.*', A.hecho + .1, A.galeria + .1, { ...SUB, z: 64, y: 612, gris: 0 });
// Por dentro
letra('Tu celular convierte lo que dices en texto.', ini('texto'), di('texto', 'lurveta') - .1, { x: 960, y: 760, z: 46, gris: 1, centro: 1 });
letra('Lurveta no recibe el audio.', di('texto', 'lurveta'), A.piezas - .1, { x: 960, y: 760, z: 46, centro: 1 });
letra('Lo convierte el reconocimiento de voz del teléfono, que puede ser el de Google.', ini('texto') + .6, A.piezas - .1, { x: 960, y: 1010, z: 23, gris: 1, centro: 1 });
// El mapa: teléfono y servidor
const MX = [610, 1310], MY = 500;
letra('En tu teléfono', ini('facil') + .05, A.fuera - .1, { x: MX[0], y: 716, z: 46, centro: 1 }); letra('Al instante y sin internet', di('facil', 'resuelvo'), ini('dificil') - .1, { x: MX[0], y: 778, z: 32, gris: 1, centro: 1 }); letra('Revisa el plan antes de empezar', di('dificil', 'celular') - .25, A.fuera - .1, { x: MX[0], y: 778, z: 32, gris: 1, centro: 1 });
letra('Mi inteligencia, en Lurveta', di('dificil', 'inteligencia') - .2, A.fuera - .1, { x: MX[1], y: 716, z: 46, centro: 1 }); letra('Arma un plan, paso por paso', di('dificil', 'arma'), A.fuera - .1, { x: MX[1], y: 778, z: 32, gris: 1, centro: 1 });
// Lo demás
const GAL = { x: IZQ, y: 430, z: 112 }, gal2 = { x: IZQ, y: 554, z: 112 };
letra('Y así, con', ini('demas'), ini('leo') - .12, GAL); letra('todo lo demás.', di('demas', 'todo'), ini('leo') - .12, gal2);
const CUAL = [['leo', 'Te leo', 'los mensajes.'], ['recuerdo', 'Te recuerdo', 'tus citas.'], ['frente', 'Te digo qué', 'tienes al frente.'], ['ayuda', 'Si pides ayuda,', 'llamo a los tuyos.']];
CUAL.forEach(([id, a, b], i) => { const q = i < 3 ? ini(CUAL[i + 1][0]) - .12 : A.todos + .15; letra(a, ini(id), q, { ...GAL, z: 104 }); letra(b, ini(id) + .22, q, { ...gal2, y: 546, z: 104 }); });
const AVISO = 'Pantallas reales de la app con datos de ejemplo. Secuencias abreviadas.', aviso = (a, b) => letra(AVISO, a, b, { x: 174, y: 1000, z: 23, gris: 1, paso: 0 });
aviso(A.paso1 + 1, A.dentro); aviso(A.fuera + .6, A.nunca - .3);
// Lo que nunca
letra('*Nunca*', di('nunca', 'nunca') - .1, A.gratis, { x: 960, y: 258, z: 128 });
letra('toco apps de bancos,', ini('banco'), A.gratis, { x: 964, y: 432, z: 80 }); letra('guardo tu voz,', ini('voz'), A.gratis, { x: 964, y: 540, z: 80 });
letra('pago, borro ni publico', [di('si', 'pago'), di('si', 'borro'), di('si', 'publico') - .15, di('si', 'publico')], A.gratis, { x: 964, y: 648, z: 80 }); letra('sin tu *sí.*', [di('si', 'sin'), di('si', 'sin') + .25, fin('si') - .35], A.gratis, { x: 964, y: 746, z: 80 });
// Gratis y cierre
letra('La ayuda para usar tu celular es', ini('gratis'), A.dices, { x: 960, y: 388, z: 42, gris: 1, centro: 1 }); letra('Gratis.', di('gratis', 'gratis'), A.dices, { x: 960, y: 440, z: 176, centro: 1 }); letra('*Siempre.*', di('gratis', 'siempre'), A.dices, { x: 960, y: 640, z: 72, centro: 1 });
letra('Tú lo dices.', ini('dices'), A.cierre + .1, { x: 985, y: 410, z: 128 }); letra('*Yo* *lo* *hago.*', di('dices', 'yo'), A.cierre + .1, { x: 985, y: 552, z: 128 });
letra('Nexa', di('descarga', 'nexa') - .1, 1e4, { x: 960, y: 560, z: 150, centro: 1 }); letra('lurveta.com/nexa', di('descarga', 'espero'), 1e4, { x: 960, y: 752, z: 54, centro: 1 });
letra('Gratis para Android 8 o más nuevo, en Latinoamérica. En beta.', di('descarga', 'espero') + .7, 1e4, { x: 960, y: 842, z: 30, gris: 1, centro: 1, paso: .02 });

// ── Gráfica en plano: el aro de progreso, lo que pasa por dentro y el mapa ────────────────────
const G = $('grafica'), linea = (c, w, mas = {}) => s('path', { fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round', ...mas }), grupo = (...n) => { const g = s('g', {}, ...n); G.append(g); return g; };
const d = (n, v) => n.setAttribute('d', v), disco = (n, x, y, r) => { n.setAttribute('cx', x.toFixed(2)); n.setAttribute('cy', y.toFixed(2)); n.setAttribute('r', Math.max(0, r).toFixed(2)); }, op = (n, v) => { n.setAttribute('opacity', v.toFixed(3)); n.style.display = v > .003 ? '' : 'none'; };
/** El aro de cuatro tramos de la app, dibujado en (0,0). pinta(p, cierre) */
function aroCuatro(r, w) {
  const f = [0, 1, 2, 3].map(() => linea('#2b2a30', w)), l = [0, 1, 2, 3].map(() => linea(COLOR.crema, w)), p = s('circle', { fill: COLOR.ambar }), c = s('circle', { fill: COLOR.ambar, cx: 0, cy: 0 }), ok = linea(COLOR.fondo, 2.6, { d: O.ICONOS.ok, 'stroke-linejoin': 'round' }), g = s('g', {}, ...f, ...l, p, c, ok), z = r * .034;
  ok.setAttribute('transform', `translate(${-12 * z} ${-12 * z}) scale(${z})`);
  g.pinta = (q, cierre = 0, vacio = 1) => { const a = O.arcosProgreso(q); a.lista.forEach((x, i) => { d(f[i], O.arco(0, 0, r, x.a, x.a + (x.b - x.a) * vacio)); d(l[i], O.arco(0, 0, r, x.a, x.lleno)); }); const k = O.polar(0, 0, r, a.punto); disco(p, k[0], k[1], cierre > 0 || q <= 0 ? w * .8 * (q <= 0 ? 1 : 1 - lim(cierre * 4)) : w * .8); c.setAttribute('r', r * .5 * E.sale(lim(cierre * 1.2))); ok.setAttribute('opacity', lim(cierre * 2 - .4)); };
  return g;
}
const progreso = aroCuatro(60, 13); G.append(progreso);
// Por dentro del aro
const gDentro = grupo(), bordeD = linea(COLOR.crema, 72), marD = linea(COLOR.crema, 8), puntoD = s('circle', { fill: COLOR.ambar }), barras = linea(COLOR.crema, 7), cursor = s('circle', { fill: COLOR.ambar }); gDentro.append(bordeD, marD, puntoD, barras, cursor);
// La frase y sus piezas
const gFrase = h('div', {}); $('letras').append(gFrase);
const FRASE = [['Escríbele a', 0], ['Camila', 1, 'A quién', 'quien'], ['por', 0], ['WhatsApp', 1, 'Por dónde', 'donde'], ['que', 0], ['ya voy para allá', 1, 'Qué digo', 'que']], ZF = 72, trozosF = FRASE.map(([txt, es, nota, k], i) => {
  const e = h('div', { class: 'txt' }, txt), r = es && h('div', { class: 'txt grisc' }, nota), b = es && linea(COLOR.crema, 4), p = es && s('circle', { fill: COLOR.ambar }); e.style.fontSize = ZF + 'px'; gFrase.append(e); if (es) { r.style.fontSize = '36px'; r.style.color = COLOR.ambar; gFrase.append(r); G.append(b, p); }
  return { e, r, b, p, es, txt, cuando: es ? di('piezas', k, k === 'que' ? 0 : 0) : 0 };
});
trozosF[5].cuando = di('piezas', 'digo') - .15;
{ let x = 0; const hueco = 18; for (const f of trozosF) { f.w = f.e.offsetWidth; f.h = f.e.offsetHeight; f.x = x; x += f.w + hueco; } const k = (W - (x - hueco)) / 2; trozosF.forEach(f => { f.x += k; }); }
// El mapa
const gMapa = grupo(), camino = linea('#3a3840', 3, { 'stroke-dasharray': '.1 15' }), telA = s('g', {}), nubA = aroCuatro(128, 24), planA = aroCuatro(128, 24), aroSolo = linea(COLOR.crema, 24), carrilA = linea('#232227', 24), viajero = s('circle', { fill: COLOR.ambar }), haloV = s('circle', { fill: 'url(#brasa)' }), listoA = s('circle', { fill: COLOR.ambar }), okA = linea(COLOR.fondo, 2.6, { d: O.ICONOS.ok, 'stroke-linejoin': 'round' });
G.prepend(s('defs', {}, s('radialGradient', { id: 'brasa' }, s('stop', { offset: 0, 'stop-color': '#F2A65A', 'stop-opacity': .5 }), s('stop', { offset: 1, 'stop-color': '#F2A65A', 'stop-opacity': 0 }))));
gMapa.append(camino, carrilA, aroSolo, listoA, okA, nubA, planA, haloV, viajero);

// Textura de cine: rompe las bandas de los degradados oscuros
const grano = $('grano').getContext('2d'), losa = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), i = x.createImageData(512, 512); let q = 7; for (let k = 0; k < i.data.length; k += 4) { q = q * 16807 % 2147483647; const v = q / 2147483647 * 255; i.data[k] = i.data[k + 1] = i.data[k + 2] = v; i.data[k + 3] = 255; } x.putImageData(i, 0, 0); return c; })();

// ── Sonidos que pide la imagen ────────────────────────────────────────────────────────────────
suena(A.nace, 'nace'); suena(A.nace + .75, 'traza', 1, 1.2); suena(A.paso1 - .1, 'soplo', .7); suena(A.toca, 'toque'); suena(A.oye, 'abre', .8); suena(A.dentro - .1, 'hondo', 1); trozosF.filter(f => f.es).forEach((f, i) => suena(f.cuando, 'pieza', 1, i));
suena(A.mapa, 'soplo', .5); suena(di('facil', 'resuelvo') + .55, 'listo', .6); suena(ini('dificil') + .3, 'soplo', .6); [0, 1, 2, 3].forEach(i => suena(di('dificil', 'arma') + .15 + i * .22, 'pieza', .55, i)); [0, 1, 2, 3].forEach(i => suena(di('dificil', 'revisa') + .1 + i * .3, 'tic', .8, i));
suena(A.fuera, 'soplo', .8); [0, 1, 2].forEach(i => suena(A.cuenta + i, 'tic', 1, 0)); ['abro', 'busco', 'escribo'].forEach((p, i) => suena(di('hago', p), 'pieza', .6, i)); suena(A.hecho, 'listo', 1); suena(A.galeria, 'soplo', .7); CUAL.forEach(([id]) => suena(ini(id) - .15, 'soplo', .55)); suena(A.todos, 'soplo', .7);
suena(A.nunca + .1, 'hondo', .8); ['banco', 'voz', 'si'].forEach((id, i) => suena(ini(id), 'golpe', .7, i)); suena(fin('si') - .35, 'nace', .6); suena(di('gratis', 'gratis'), 'brilla', .9); suena(A.dices, 'soplo', .6); suena(di('descarga', 'nexa') - .1, 'nace', 1); suena(di('descarga', 'nexa'), 'brilla', .8);

// ── Cada cuadro ───────────────────────────────────────────────────────────────────────────────
let pasoPuesto = -1;
const EYE = 1.75, TX = mx(1340);
window.DURACION = T.duracion; window.CORTES = A;
window.render = async t => {
  O.reloj.fijo = t;
  const vn = nivel('n', t), vu = nivel('u', t), v = Math.max(vn, vu);
  // — El aro en tres dimensiones —
  const L = LOGO, e = { t, a: L.a, x: 0, y: 0, R: 1, w: L.w, h: L.h, pr: L.pr, pd: L.pd, dibujo: 1, sep: 0, ver: 0, marcas: 0, voz: 0, pisa: 1, brillo: 0, rx: 0, ry: 0 }; let luzX = 50, luzY = 50, luzK = .0;
  let cx = 0, cy = 0, cz = 13;
  if (t < A.paso1 + .8) {
    const n = A.nace, k = E.suave(tramo(t, n + .62, n + 1.5)), lado = E.suave(tramo(t, fin('llama') + .75, ini('soy') + .55)), va = E.suave(tramo(t, A.paso1 - .35, A.paso1 + .55));
    Object.assign(e, { ver: tramo(t, .25, .9) * (1 - tramo(t, A.paso1 + .42, A.paso1 + .58)), R: mez(pista(t, [[0, 1.15], [n + 1.5, 1.3], [ini('muestro'), 1.42, E.seno]]), 73 * UNI * .84, va), x: mez(mez(0, mx(560), lado), mx(IZQ + 62), va), y: mez(.05 * Math.sin(t * .9), my(396), va), dibujo: E.suave(tramo(t, n + .72, n + 1.9)), libre: 1 - k, lx: 0, ly: 0,
      pr: mez(pista(t, [[0, .05], [n, .055], [n + .28, .2, E.sale], [n + .75, .15]]), L.pr, k) + .05 * vu * (1 - k), sep: E.suave(tramo(t, di('muestro', 'con') - .1, di('muestro', 'con') + .8)), pisa: 1 - va, ry: mez(-.55, pista(t, [[n + .6, -.2], [ini('soy') + 1, .34, E.seno], [ini('muestro'), -.1, E.seno], [A.paso1, 0]]), k) * (1 - va), rx: -.08 * (1 - va), brillo: .25 + 1.1 * Math.max(vu, .55 * vn) });
    const fino = E.suave(tramo(t, ini('hablas') - .2, ini('hablas') + .7)) * (1 - E.suave(tramo(t, ini('muestro') - .3, ini('muestro') + .5))) ;
    e.w = mez(mez(L.w, .2, fino), .217, e.sep); e.h = mez(L.h, 14, fino); e.pr = mez(e.pr, mez(e.pr, .13, fino), 1); e.pd = mez(L.pd, .0, fino); e.marcas = fino; e.voz = vn * 1.1; e.a = L.a + 22 * fino * (t - ini('hablas')) * .6; if (e.sep > 0) { e.pr = mez(e.pr, .16, e.sep); e.pd = mez(e.pd, 0, e.sep); e.a = mez(e.a, -90 + 9, e.sep); }
    luzX = mez(50, 30, lado); luzK = .9 * tramo(t, n, n + 1.5) * (1 - va * .4); cz = pista(t, [[0, 12.2], [A.paso1, 13, E.seno]]); cy = .18 * (1 - va);
  } else if (t > A.nunca - .2) {
    const g = A.gratis, c = A.dices, z = A.cierre, lle = E.suave(tramo(t, A.nunca - .1, A.nunca + .9)), gr = E.suave(tramo(t, g - .15, g + .85)), de = E.suave(tramo(t, c - .1, c + .8)), ci = E.suave(tramo(t, z - .25, z + .75)), abre = E.salto(tramo(t, fin('si') - .42, fin('si') - .02)), cerr = lle * (1 - Math.min(1, abre));
    Object.assign(e, { ver: lle, x: mez(mez(mez(mx(540), 0, gr), mx(560), de), 0, ci), y: mez(mez(mez(0, .0, gr), 0, de), my(352), ci) + .04 * Math.sin(t * .9) * (1 - gr), R: mez(mez(mez(1.5, 2.3, gr), 1.42, de), .92, ci) * mez(.86, 1, lle), w: mez(mez(mez(.25, .075, gr), .2, de), L.w, ci), h: mez(mez(mez(mez(0, 15, 1 - cerr), 7, gr), 14, de), L.h, ci), pr: mez(mez(mez(mez(.15, .15, cerr), .062, gr), .13, de), L.pr, ci), pd: mez(mez(mez(.42 * cerr, 0, gr), 0, de), L.pd, ci), a: -45 + pista(t, [[A.nunca, 0], [g, 0], [c, 250, E.seno], [c + .9, 360, E.seno], [z - .3, 390, E.lin], [z + .8, 360]]),
      ry: pista(t, [[A.nunca, .5], [g - .2, .1, E.seno], [g + .7, 0], [c, 0], [c + .8, .3], [z - .2, .2, E.seno], [z + .9, -.18], [A.fin, .2, E.seno]]), rx: -.06, pisa: 1 - gr * (1 - de) * .999, marcas: Math.max(de * (1 - ci), 0), voz: vn * 1.1, brillo: .2 + .9 * vn * (1 - gr * .5) + .8 * vive(t, fin('si') - .42, fin('si') + .6, .15, .8) });
    luzX = mez(mez(mez(28, 50, gr), 30, de), 50, ci); luzY = mez(50, 38, ci); luzK = .85 * lle; cy = .15 * (1 - gr * (1 - de)); cz = 13 - .5 * E.seno(tramo(t, z, A.fin));
  } else { luzX = t > A.dentro && t < A.fuera + .3 ? 50 : 70; luzK = .75; }
  ponAro(e);

  // — La cámara y los teléfonos —
  const zoom = E.suave(tramo(t, A.dentro - .55, A.dentro + .6)), enTel = t > A.paso1 - .1 && t < A.dentro + .62, vuelve = t >= A.fuera - .1 && t < A.nunca + .7;
  const ojoZ = .92 * 156 / 150 * 540 / (700 * Math.tan(14 * Math.PI / 180));
  let p0 = { ver: 0 }, v0 = {};
  if (enTel) {
    const sube = E.sale(tramo(t, A.paso1, A.paso1 + 1.3)), quieto = 1 - zoom; p0 = { ver: 1, x: TX, y: -6.2 * (1 - sube) + .05 * Math.sin(t * .8) * quieto, ry: (-.3 + .1 * E.seno(tramo(t, A.paso1, A.dentro))) * quieto - .5 * (1 - sube), rx: .03 * quieto };
    const a = E.seno(tramo(t, A.oye - .08, A.oye + .32)); v0 = { casa: 1 - a, oye: a };
    const cen = { x: TX, y: (422 - 384) * PX }; cx = mez(0, cen.x, zoom); cy = mez(0, cen.y, zoom); cz = Math.exp(mez(Math.log(13), Math.log(ojoZ), zoom)); luzX = mez(70, 50, zoom);
  }
  // Inicio del teléfono: la burbuja late con «Nexa», se toca y se abre
  { const n = di('nombre', 'nombre'), to = tramo(t, A.toca, A.toca + .16), la = .05 * Math.sin(t * 3); burbuja.style.transform = `scale(${1 + la - .16 * Math.sin(Math.PI * to) + E.entra(tramo(t, A.oye - .2, A.oye + .25)) * 3.2})`; const u = (t - n) % 1.4 / 1.4; onda.style.transform = `scale(${1 + 1.3 * E.sale(lim(u))})`; onda.style.opacity = t > n && t < A.oye ? (1 - u) * .8 : 0; }
  // Lo que se va oyendo, palabra por palabra
  { const dicho = F.orden.texto.replace('.', '').split(' '), oidas = F.orden.palabras, n = oidas.filter(w => w[1] <= t + .03).length, k = n >= oidas.length ? dicho.length : Math.min(n, dicho.length), txt = k ? dicho.slice(0, k).join(' ') : ''; if (oye.dicho !== txt) { oye.oye(txt); oye.dicho = txt; oye.nodo.querySelectorAll('.ob-pieza').forEach(x => x._dibuja()); } oye.nodo.querySelectorAll('.ob-dentro').forEach(x => { x.style.opacity = 1 - E.seno(tramo(t, A.dentro - .5, A.dentro - .05)); }); op2(oye.nodo.querySelector('.ob-pie'), 1); }
  if (vuelve) {
    const sube = E.sale(tramo(t, A.fuera + .05, A.fuera + 1.35)), G0 = A.galeria;
    // Lectura: cada pieza se enciende cuando suena; después, tres segundos de verdad
    const ya = t >= A.cuenta, q = lim((t - A.cuenta) / 3), pz = t < di('lee', 'camila') ? -1 : t < di('lee', 'whats') - .05 ? 0 : t < di('lee', 'ya') - .05 ? 1 : t < fin('lee') ? 2 : -1;
    enviar.pon(ya ? { fase: q >= 1 ? 'enviada' : 'cuenta', faltan: Math.max(1, Math.ceil(3 - 3 * q - 1e-6)), pieza: -1 } : { fase: 'lee', pieza: pz }, ya ? q : 0); enviar.piezas.forEach(x => x._dibuja());
    const hitos = [di('hago', 'abro') - .25, di('hago', 'busco'), di('hago', 'escribo'), di('hago', 'env') , A.hecho], av = t < hitos[0] ? 0 : hitos.slice(1).reduce((a, b, i) => a + E.suave(tramo(t, hitos[i], b)), 0), ent = Math.min(4, Math.floor(av + 1e-6)), cie = tramo(t, A.hecho, A.hecho + .45);
    if (pasoPuesto !== ent) { pasoPuesto = ent; await orden.avanza(ent); await 0; } orden.aroPasos.pinta(ent >= 4 ? 4 : Math.min(av, 3.999), cie);
    const c4 = E.seno(tramo(t, A.paso4, A.paso4 + .4)); v0 = { enviar: 1 - c4, orden: c4 };
    // La fila de teléfonos: g es cuál está al frente
    const g = pista(t, [[G0 - .2, 0], [ini('leo') - .45, 0], [ini('leo') + .45, 1], [ini('recuerdo') - .4, 1], [ini('recuerdo') + .4, 2], [ini('frente') - .4, 2], [ini('frente') + .4, 3], [ini('ayuda') - .4, 3], [ini('ayuda') + .45, 4]]), to = E.suave(tramo(t, A.todos - .1, A.todos + .85)), va = E.entra(tramo(t, A.nunca - .25, A.nunca + .35));
    const sitio = i => { const k = i - g, ab = Math.abs(k), s0 = { x: TX + (k < 0 ? -ab * 10.6 : ab * 3.25), z: -1.5 * ab, ry: -.24 + .05 * Math.sin(t * .7 + i) - .16 * k, oscuro: lim(ab * .72, 0, .8) }, j = i - 2.5, s1 = { x: j * 2.86, z: -1.1 + .0 * j, ry: -.11 * j, oscuro: 0 };
      return { ver: 1, x: mez(s0.x, s1.x, to) - 0, y: -6.4 * va * (1 + .12 * i) + .05 * Math.sin(t * .8 + i * 1.7), z: mez(s0.z, s1.z, to), ry: mez(s0.ry, s1.ry, to), rx: .03 * (1 - to), oscuro: mez(s0.oscuro, s1.oscuro, to) }; };
    p0 = sitio(0); { const ac = E.seno(tramo(t, ini('repito') + .3, ini('espera') + .4)) * (1 - E.suave(tramo(t, A.galeria - .5, A.galeria + .2))); p0.e = 1 + .2 * ac; p0.y -= .36 * ac * (1 - 1.1 * E.seno(tramo(t, A.paso4, A.paso4 + .8)) * .5); p0.x -= .1 * ac; } p0.y += -6.2 * (1 - sube); p0.ry -= .5 * (1 - sube); if (t > A.todos + .2) p0.x -= 6 * to; if (p0.x < -7.2) p0.ver = 0;
    const fila = [t2, t3, t4, t5]; fila.forEach((f, i) => { const s = sitio(i + 1); s.ver = t > G0 - .2 && s.x < 9 && s.x > -7.4 ? 1 : 0; f.sitio = s; });
    if (t2.sitio.ver) { const a = Math.round(tramo(t, ini('leo') - .2, ini('leo') + 3) * 90) / 100; if (t2.a !== a) { t2.a = a; t2.pantallas.lee.nodo.remove(); t2.suma('lee', leeEn(a)); } }
    luzX = mez(70, 50, to);
  }
  ponCamara(cx, cy, cz);
  tel.pon(p0.ver ? p0 : { x: 0, ver: 0 }, v0);
  [[t2, 'lee'], [t3, 'suena'], [t4, 'frente'], [t5, 'ayuda']].forEach(([f, id]) => f.pon(vuelve && f.sitio && f.sitio.ver ? f.sitio : { x: 0, ver: 0 }, { [id]: 1 }));
  for (const x of [...O.reloj.vivos]) if (x.nodo.isConnected) x.fn(t, t * 1000);
  const fundeTel = enTel && t > A.dentro + .3 ? 1 - tramo(t, A.dentro + .3, A.dentro + .6) : 1; $('mundo').style.opacity = fundeTel; $('tres').style.opacity = fundeTel;

  // — El paso en que vamos —
  { const g = E.suave(tramo(t, A.dentro - .35, A.dentro + .5)) * (1 - E.suave(tramo(t, A.fuera - .1, A.fuera + .8))), v = tramo(t, A.paso1 + .42, A.paso1 + .58) * (1 - E.seno(tramo(t, A.galeria - .1, A.galeria + .3)));
    const q = pista(t, [[A.paso1 + .6, 0], [A.dentro + .1, 1, E.lin], [A.fuera, 2, E.lin], [A.paso4, 3, E.lin], [A.hecho, 4, E.lin]]); op(progreso, v); progreso.pinta(Math.min(q, 3.999), tramo(t, A.hecho, A.hecho + .5)); if (q >= 4) progreso.pinta(4, tramo(t, A.hecho, A.hecho + .5));
    progreso.setAttribute('transform', `translate(${mez(IZQ + 62, 118, g)} ${mez(396, 104, g)}) scale(${mez(1, .52, g)})`);
    nombres.forEach(n => { n.style.transform = `translate(${mez(IZQ - 4, 172, g)}px,${mez(486, 37, g)}px) scale(${mez(1, .36, g)})`; }); }

  // — Por dentro del aro —
  const dv = tramo(t, A.dentro + .25, A.dentro + .6) * (1 - E.seno(tramo(t, A.fuera - .35, A.fuera + .1)));
  op(gDentro, dv);
  if (dv > .003) {
    const R = 700 * (1 + .9 * E.suave(tramo(t, A.dentro + .5, A.dentro + 1.7))) , a = -45 + t * 26, apaga = mez(1, .55, tramo(t, A.dentro + .6, A.dentro + 1.6)), m = O.marcas(960, 540, R, 72, a, 9, .25, t);
    d(bordeD, O.arco(960, 540, R, a + 9, a + 351)); op(bordeD, apaga); d(marD, m.fuertes + m.quietas); op(marD, .35 * apaga); const p = O.polar(960, 540, R + 13, a); disco(puntoD, p[0], p[1], 58);
    // Su voz, tal como sonó: el punto la recorre y va dejando palabras
    const b = F.orden, n = 110, xa = trozosF[0].x, xb = trozosF[5].x + trozosF[5].w, en = E.sale(tramo(t, A.dentro + .35, A.dentro + 1.1)), pasa = E.suave(tramo(t, di('texto', 'convierte') - .1, di('texto', 'texto') + .55)), xp = mez(xa - 30, xb + 30, pasa); let D = '';
    for (let i = 0; i < n; i++) { const x = mez(xa, xb, i / (n - 1)); if (x < xp + 10) continue; const q = nivelDe('u', mez(b.inicio, b.fin, i / (n - 1))), al = (5 + 92 * Math.pow(q, .8)) * en * (1 + .06 * Math.sin(t * 7 + i)) * tramo(x, xp, xp + 70); D += `M${x.toFixed(1)} ${(540 - al).toFixed(1)}V${(540 + al).toFixed(1)}`; }
    d(barras, D); disco(cursor, xp, 540, 15 * vive(t, di('texto', 'convierte') - .5, di('texto', 'texto') + 1, .4, .35)); window.xp = xp;
  }
  // — La frase se separa en piezas —
  { const ent = t > A.dentro + .3 && t < A.mapa + .7, junta = E.entra(tramo(t, A.mapa - .05, A.mapa + .5)); gFrase.style.display = ent ? '' : 'none';
    const ult = E.suave(tramo(t, trozosF[1].cuando - .25, trozosF[1].cuando + .5));
    trozosF.forEach((f, i) => {
      const k = f.es ? E.sale(tramo(t, f.cuando, f.cuando + .7)) : 0, ver = ent ? lim((window.xp - f.x - 6) / Math.max(40, f.w) * 1.25) : 0, ab = (i - 2.5) * 17 * ult, x = f.x + ab, y = 540 - f.h / 2, cx0 = x + f.w / 2, X = mez(cx0, MX[0], junta), Y = mez(540, MY, junta), z = 1 - .9 * junta, o = (1 - tramo(junta, .45, .95));
      f.e.style.left = f.x + 'px'; f.e.style.top = y + 'px'; f.e.style.transform = `translate(${X - f.x - f.w / 2}px,${Y - 540}px) scale(${z})`; f.e.style.opacity = o * (f.es ? 1 : mez(1, .42, ult)); const m = `linear-gradient(90deg,#000 ${(ver * 120 - 20).toFixed(1)}%,transparent ${(ver * 120).toFixed(1)}%)`; f.e.style.webkitMaskImage = ver >= 1 ? 'none' : m;
      if (!f.es) return;
      const pw = f.w + 56, ph = f.h + 34, c = O.capsula(pw, ph, 4); d(f.b, c.borde); op(f.b, k > 0 && ent ? o : 0); f.b.setAttribute('pathLength', 1); f.b.setAttribute('stroke-dasharray', `${k.toFixed(4)} 2`); const tf = `translate(${X} ${Y}) scale(${z}) translate(${-pw / 2} ${-ph / 2})`; f.b.setAttribute('transform', tf); f.p.setAttribute('transform', tf); disco(f.p, c.punto[0], c.punto[1], 8.5 * E.salto(tramo(t, f.cuando + .2, f.cuando + .6))); op(f.p, k > 0 && ent ? o : 0);
      const u = E.sale(tramo(t, f.cuando + .05, f.cuando + .7)) * (1 - tramo(t, A.mapa - .15, A.mapa + .15)); f.r.style.left = cx0 + 'px'; f.r.style.top = 628 + (1 - u) * 16 + 'px'; f.r.style.transform = 'translateX(-50%)'; f.r.style.opacity = u;
    }); }
  // — El mapa: lo sencillo se queda en el teléfono; lo difícil va y vuelve con un plan —
  { const a = A.mapa + .3, v = tramo(t, a, a + .3) * (1 - E.seno(tramo(t, A.fuera - .4, A.fuera))), r0 = di('facil', 'resuelvo') - .25, df = ini('dificil'), ar = di('dificil', 'arma'), ce = di('dificil', 'celular') - .35, re = di('dificil', 'revisa');
    op(gMapa, v);
    if (v > .003) {
      const sol = E.suave(tramo(t, r0, r0 + .8)), cer = tramo(t, r0 + .8, r0 + 1.3), lim1 = 1 - E.seno(tramo(t, df - .1, df + .3)), ap = E.sale(tramo(t, a, a + .7)), [x0, x1] = MX, esc = mez(1, .94, E.seno(tramo(t, A.fuera - .4, A.fuera)));
      gMapa.setAttribute('transform', `translate(${960 * (1 - esc)} ${540 * (1 - esc)}) scale(${esc})`);
      d(carrilA, O.arco(x0, MY, 128, -90, -90 + 359.9 * ap)); op(carrilA, 1 - E.seno(tramo(t, ce + .3, ce + .8))); d(aroSolo, O.arco(x0, MY, 128, -90, -90 + 359.9 * sol)); op(aroSolo, lim1); disco(listoA, x0, MY, 62 * E.sale(cer) * lim1); okA.setAttribute('transform', `translate(${x0 - 12 * 2.9} ${MY - 12 * 2.9}) scale(2.9)`); op(okA, lim(cer * 2 - .5) * lim1);
      const alto = MY - 175, yend = q => { const u = 1 - q; return [u * u * (x0 + 150) + 2 * u * q * 960 + q * q * (x1 - 150), u * u * (MY - 40) + 2 * u * q * (alto - 30) + q * q * (MY - 40)]; };
      const cam1 = E.suave(tramo(t, df - .1, df + .7)); d(camino, `M${x0 + 150} ${MY - 40}Q960 ${alto - 30} ${x1 - 150} ${MY - 40}`); op(camino, cam1);
      const nu = E.sale(tramo(t, df + .35, df + 1)), pl = pista(t, [[ar + .1, 0], [ar + 1.05, 4, E.lin]]), sale = E.suave(tramo(t, ce - .1, ce + .55)); nubA.setAttribute('transform', `translate(${x1} ${MY})`); nubA.pinta(0, 0, nu); nubA.children[8].setAttribute('r', 0); op(nubA, nu * mez(1, .6, sale));
      const pos = [mez(x1, x0, sale), MY - 190 * Math.sin(Math.PI * sale)], tam = 1 - .35 * Math.sin(Math.PI * sale); planA.setAttribute('transform', `translate(${pos[0]} ${pos[1]}) scale(${tam})`);
      const rev = pista(t, [[re + .05, 0], [re + 1.25, 4, E.lin]]); pintaPlan(planA, pl, rev); op(planA, pl > 0 ? 1 : 0);
      // El punto: resuelve, viaja, piensa y vuelve con el plan
      const ida = E.suave(tramo(t, df + .15, df + 1.15)), q = yend(ida), g0 = O.polar(x0, MY, 128, -90 + 360 * sol); let X = g0[0], Y = g0[1], R = 20; if (cer > 0) { const k = E.suave(tramo(t, df - .15, df + .2)); R = 20 * k; X = mez(x0, q[0], tramo(t, df - .1, df + .25)); Y = mez(MY, q[1], tramo(t, df - .1, df + .25)); } if (ida >= .999) { const k = O.polar(0, 0, 128 * mez(.0, 1, E.suave(tramo(t, ar - .2, ar + .1))), -90 + 90 * Math.min(3.99, pl)), en = E.suave(tramo(t, df + 1.15, df + 1.6)); X = mez(q[0], pos[0] + k[0] * tam, en); Y = mez(q[1], pos[1] + k[1] * tam, en); } 
      if (rev > 0) { const k = O.polar(x0, MY, 128, -90 + 90 * Math.min(3.99, rev)); const en = tramo(t, re + .02, re + .12); X = mez(X, k[0], en); Y = mez(Y, k[1], en); } const ocul = tramo(t, A.mapa + .3, A.mapa + .5); disco(viajero, X, Y, R * ocul); disco(haloV, X, Y, 70 * ocul * (R / 20));
    } }

  for (const f of letras) f(t);
  // — Luz, grano y fundidos —
  $('luz').style.background = `radial-gradient(42% 52% at ${luzX}% ${luzY}%, rgba(112,66,28,${(.5 * luzK).toFixed(3)}) 0%, rgba(62,38,20,${(.34 * luzK).toFixed(3)}) 38%, rgba(20,15,12,${(.2 * luzK).toFixed(3)}) 70%, rgba(9,9,11,0) 100%)`;
  const c = Math.round(t * 30), gx = (c * 197) % 512, gy = (c * 311) % 512; for (let x = -gx; x < W; x += 512) for (let y = -gy; y < H; y += 512) grano.drawImage(losa, x, y);
  $('negro').style.opacity = 1 - tramo(t, 0, .5) + E.seno(tramo(t, A.fin - .9, A.fin - .1));
  gl.render(escena, cam);
};
function op2(n, v) { if (n) n.style.opacity = v; }
/** El plan: primero se arma en gris, tramo por tramo; después el celular lo revisa y cada tramo queda en crema. */
function pintaPlan(g, hecho, rev) { const f = [...g.children]; for (let i = 0; i < 4; i++) { const a = -90 + 90 * i + 7; d(f[i], O.arco(0, 0, 128, a, a + 76 * lim(hecho - i))); f[i].setAttribute('stroke', '#77726b'); d(f[i + 4], O.arco(0, 0, 128, a, a + 76 * lim(rev - i))); } f[8].setAttribute('r', 0); f[9].setAttribute('r', 0); f[10].setAttribute('opacity', 0); }

const q = new URLSearchParams(location.search);
await window.render(+q.get('t') || 0);
if (q.has('play')) { const t0 = performance.now(), a = +q.get('t') || 0; (async function va() { const t = a + (performance.now() - t0) / 1000; if (t < T.duracion) { await window.render(t); requestAnimationFrame(va); } })(); }
window.listo = true;
