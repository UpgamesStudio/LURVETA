// Mesa de rodaje: sustituye a games/monoplaza/tools/trailer.js cuando se abre el juego con ?trailer.
// El juego no se toca: solo se usa lo que ya expone window.apexTrailer.
import { PilotoIA } from '/games/monoplaza/js/ai.js';
import { Fuegos } from '/games/monoplaza/js/render/vida.js';
import { TOMAS } from '/marketing/carrera/tomas.js';
const T = window.apexTrailer, THREE = T.THREE, V = window.__virtual;
const a = new THREE.Vector3(), b = new THREE.Vector3();
document.head.insertAdjacentHTML('beforeend', '<style>body > *:not(#lienzo) { display: none !important } #lienzo { visibility: visible !important }</style>');
const AZULES = new Set(['LUR', 'ALB', 'NBL', 'POL']);          // parecidos al héroe: fuera de cuadro
let mover = null, conducen = [], tToma = 0, fuegos = null, humo = { k: 1, tono: [1, 1, 1] };
const Q = new URLSearchParams(location.search), W = +Q.get('w') || 1080, H = +Q.get('h') || 1920, VERTICAL = H > W;

const R = window.RODAJE = {
  T, THREE, VERTICAL,
  fuegos() {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), x = c.getContext('2d'), d = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    d.addColorStop(0, '#fff'); d.addColorStop(.25, '#ffffffc0'); d.addColorStop(1, '#fff0'); x.fillStyle = d; x.fillRect(0, 0, 64, 64);
    fuegos = new Fuegos(T.scene(), 3); Object.assign(fuegos.puntos.material, { map: new THREE.CanvasTexture(c), size: 1.5 }); return fuegos;     // chispas redondas
  },
  /** Carrera nueva; el azul (Lurveta Racing) es siempre `heroe`. rivales[0] es el rojo. */
  async carrera({ circ = 'valle', hora = 'atardecer', rivales = 11, lluvia = 0, agua = 0, semilla = 7 }) {
    window.__semilla(semilla);
    const e = T.escenario; e.cielo.visible = true; if (e.nubes) e.nubes.visible = true; T.scene().background = null;   // lo que cambió la toma anterior
    fuegos?.puntos.removeFromParent(); fuegos = null;
    if (T.circuito.def.id !== circ) await T.cargarCircuito(circ);
    T.carrera({ rivales, vueltas: 3, clima: 'seco', dificultad: 'dificil', equipoJugador: 0, posSalida: 1, semilla, averias: 0, vsc: false });
    const s = T.sesion, j = s.jugador;
    s._piloto = { conducir() {} };
    j.ia = new PilotoIA(j.coche, T.circuito, 1, .5, { humano: false }); j.coche.esIA = true;
    s.clima.lluvia = lluvia; s.clima.agua = agua; s.clima.actualizar = () => {}; s.clima.factor = () => 1;
    s.desplegarSc = s.ponerVsc = s.banderaRoja = () => {};
    T.aplicarHora(hora === 'dia' ? 'noche' : 'dia'); T.aplicarHora(hora);
    T.camara.actualizar = function (dt) { tToma += dt; mover?.(this.cam, dt); };
    // el humo y el agua no reciben luz en el juego: aquí toman el color del ambiente de la toma
    const h = T.efectos.humo; h._emitir ??= h.emitir;
    h.emitir = (x, y, z, vx, vy, vz, tam, al, vida, cr, r, g, b) => h._emitir(x, y, z, vx, vy, vz, tam, al * humo.k, vida, cr, r * humo.tono[0], g * humo.tono[1], b * humo.tono[2]);
    // las chispas del fondo, finas y en estela en vez de bolas
    const c = T.efectos.chispas; c._emitir ??= c.emitir;
    c.emitir = (x, y, z, vx, vy, vz, tam, ...r) => { for (let i = 0; i < 5; i++) { const u = Math.random() * .016; c._emitir(x + vx * 2 * u, y + vy * u * .5 + .02 * Math.random(), z + vz * 2 * u, vx * (.8 + .4 * Math.random()), vy * (.5 + Math.random()), vz * (.8 + .4 * Math.random()), tam * (.18 + .22 * Math.random()), ...r); } };
    s.estado = 'carrera'; s.luces = 0; s.tiempo = 60;
    R.heroe = j; R.rivales = s.participantes.filter(p => p !== j && !AZULES.has(p.equipo.corto)); conducen = [];
    R.rivales.sort((x, y) => (y.equipo.corto === 'RSV') - (x.equipo.corto === 'RSV')); if (R.rivales.length < 6) throw Error('faltan rivales: ' + R.rivales.map(p => p.equipo.corto));
    s.participantes.forEach((p, k) => R.poner(p, 2600 + k * 40, 0, 40));   // los que no salen en la toma, lejos
    s._posiciones(); s._posiciones = () => {}; const lugar = arguments[0].pos || 3;
    R.cada(() => { j.posicion = lugar; });
    const paso = s._paso.bind(s);
    s._paso = dt => { for (const f of conducen) f(dt); paso(dt); };
  },
  humo(k, tono = [1, 1, 1]) { humo = { k, tono }; },
  /** Coloca un coche ya lanzado: s (m desde la meta), d (m desde el eje), v (m/s). */
  poner(p, s, d, v, giro = 0) {
    const c = p.coche; c.colocar(T.circuito.envolver(s), d); c.psi += giro; c.vx = v; c.vy = 0;
    for (const w of c.ruedas) { w.omega = v / w.radio; w.tFreno = 420; }
    c.marcha = Math.max(1, Math.min(8, Math.round(v / 10.5))); c.rpm = 11800; p.sAnterior = c.proj.s; p.vuelta = 2;
  },
  /** Mueve un coche por raíl: f(t) → { s, d, v, giro }. Las chispas y el agua siguen siendo las del juego. */
  guiar(p, f) {
    const c = p.coche, L = T.circuito; let t = 0; p.remoto = true;
    const pon = dt => {
      t += dt; const e = f(t), e2 = f(t + .02), m = L.muestra(L.envolver(e.s)), dd = (e2.d - e.d) / .02;
      c.x = m.x - m.tz * e.d; c.z = m.z + m.tx * e.d; c.y = m.y;
      c.psi = Math.atan2(m.tz, m.tx) + Math.atan2(dd, Math.max(8, e.v)) * 1.15 + (e.giro || 0);
      c.vx = e.v; c.vy = 0; c.proj = L.proyectar(c.x, c.z, -1, {});
      c.rpm = e.rpm ?? 12800 + 900 * Math.sin(t * 2.2); c.marcha = 7; c.mandos.acelerador = e.gas ?? 1; c.mandos.freno = e.freno ?? 0;
      c.fondoToca = e.chispas || 0; c.balanceo = -dd * .004 + .004 * Math.sin(t * 23); c.cabeceo = .003 * Math.sin(t * 31); c.alturaDel = .03 + .003 * Math.sin(t * 41); c.alturaTras = .06 + .003 * Math.sin(t * 37 + 1);
      const cs = Math.cos(c.psi), sn = Math.sin(c.psi);
      c.ruedas.forEach((w, k) => {
        const x = k < 2 ? 1.95 : -1.65, z = (k % 2 ? 1 : -1) * .8;
        w.giro += e.v / w.radio * dt; w.omega = e.v / w.radio; w.angulo = k < 2 ? Math.max(-.12, Math.min(.12, dd * .012 + (e.volante || 0))) : 0;
        w.wx = c.x + cs * x - sn * z; w.wz = c.z + sn * x + cs * z; w.wy = c.y; w.fz = 4000; w.sup = 0;
      });
    };
    pon(0); conducen.push(pon);
  },
  /** Conducción a mano con física: f(coche, dt) toca los mandos. */
  soltar(p, f) { p.ia = Object.assign(Object.create(p.ia), { conducir: dt => f(p.coche, dt) }); },
  cada(f) { conducen.push(f); },
  modelo: p => T.modelos[T.sesion.participantes.indexOf(p)],
  local(p, x, z, y, out = a) { const c = p.coche, cs = Math.cos(c.psi), sn = Math.sin(c.psi); return out.set(c.x + cs * x - sn * z, c.y + y, c.z + sn * x + cs * z); },
  pista(s, d, y, out = a) { const m = T.circuito.muestra(T.circuito.envolver(s)); return out.set(m.x - m.tz * d, m.y + y, m.z + m.tx * d); },
  enCoche(p, x, y, z, out = a) { const m = R.modelo(p); m.raiz.updateMatrixWorld(true); return out.set(x, y, z).applyMatrix4(m.carroceria.matrixWorld); },
  /** fov: ángulo vertical en 9:16; en 16:9 se cierra para que el coche mantenga su tamaño. */
  mira(cam, p, q, fov, rol = 0, up = null) {
    cam.up.set(0, 1, 0); if (up) cam.up.copy(up); cam.position.copy(p); cam.lookAt(q); if (rol) cam.rotateZ(rol);
    cam.fov = VERTICAL ? fov : 2 * Math.atan(Math.tan(fov * Math.PI / 360) * .66) * 180 / Math.PI; cam.near = .05; cam.updateProjectionMatrix();
  },
  temblor(cam, k) { const t = V.t; cam.position.y += k * (Math.sin(t * 61) + .6 * Math.sin(t * 97 + 1)); cam.position.x += k * .7 * Math.sin(t * 73 + 2); },
  camara(f) { mover = f; },
  b, a,
};

// ─── Revelado: suma varias imágenes por cuadro en luz lineal (desenfoque de movimiento y bordes) ───
const lienzo = document.querySelector('#lienzo'), foto = Object.assign(document.createElement('canvas'), { width: W, height: H });
const g = foto.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false }); g.getExtension('EXT_color_buffer_float'); g.getExtension('OES_texture_float_linear'); g.getExtension('EXT_float_blend');
const VS = `#version 300 es
out vec2 u;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);u=p;gl_Position=vec4(p*2.-1.,0,1);}`;
const prog = fs => { const p = g.createProgram(); for (const [t, c] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;in vec2 u;out vec4 o;' + fs]]) { const s = g.createShader(t); g.shaderSource(s, c); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(s)); g.attachShader(p, s); } g.linkProgram(p); return p; };
const tex = (w, h, f) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); if (f) g.texStorage2D(g.TEXTURE_2D, 1, f, w, h); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); return t; };
const destino = (w, h) => { const t = tex(w, h, g.RGBA16F), f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return { t, f, w, h }; };
const ENTRA = tex(), SUMA = destino(W, H), B1 = destino(W >> 3, H >> 3), B2 = destino(W >> 3, H >> 3);
const P_SUMA = prog(`uniform sampler2D x;uniform float k;void main(){vec3 c=texture(x,vec2(u.x,1.-u.y)).rgb;o=vec4(pow(c,vec3(2.2))*k,1.);}`);
const P_LUZ = prog(`uniform sampler2D x;void main(){vec3 c=texture(x,u).rgb;float l=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(.8,1.,l),1.);}`);
const P_DIF = prog(`uniform sampler2D x;uniform vec2 d;void main(){vec3 c=vec3(0.);float s=0.;for(int i=-14;i<=14;i++){float w=exp(-float(i*i)/38.);c+=texture(x,u+d*float(i)).rgb*w;s+=w;}o=vec4(c/s,1.);}`);
const P_FIN = prog(`uniform sampler2D x,y;uniform vec4 g;uniform vec3 som,luz;uniform float vin;void main(){
vec3 c=texture(x,u).rgb+texture(y,u).rgb*vec3(1.,.82,.66)*g.x;c*=g.y;c=pow(c,vec3(1./2.55));c=mix(c,.72+(c-.72)/(1.+1.9*(c-.72)),step(.72,c));
c=mix(c,c*c*(3.-2.*c),g.z);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,g.w);c+=som*(1.-smoothstep(0.,.5,l))+luz*smoothstep(.45,1.,l);
vec2 d=u-.5;c*=1.-vin*smoothstep(.3,.8,length(d*vec2(1.,.9)));o=vec4(clamp(c,0.,1.),1.);}`);
const pasa = (p, dst, tx, f) => { g.useProgram(p); g.bindFramebuffer(g.FRAMEBUFFER, dst?.f || null); g.viewport(0, 0, dst?.w || W, dst?.h || H); tx.forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(g.getUniformLocation(p, i ? 'y' : 'x'), i); }); f?.(n => g.getUniformLocation(p, n)); g.drawArrays(g.TRIANGLES, 0, 3); };
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const COLOR = { atardecer: { g: [.2, 1.05, .16, 1.16], som: [-.004, .002, .016], luz: [.035, -.02, -.1], vin: .2 }, lluvia: { g: [.2, 1.08, .24, .86], som: [-.012, .002, .02], luz: [-.012, .002, .012], vin: .26 }, noche: { g: [.5, 1.5, .1, 1.18], som: [-.004, .008, .04], luz: [.01, 0, 0], vin: .24 } };

let toma = null, cuadroN = 0;
/** Prepara una toma: la carrera, los coches y unos instantes de rodaje sin dibujar para que todo asiente. */
window.preparar = async id => {
  toma = TOMAS.find(x => x.id === id); cuadroN = 0;
  await R.carrera(toma); R.humo(...(toma.humo || [1])); toma.prep(R);
  const rn = T.renderer, dib = rn.render; rn.render = () => {}; mover = null;
  for (let k = Math.round((toma.antes ?? .8) * 60); k--;) { mover = toma.antesCam ? null : (cam => toma.cam(R, cam, 0, 0)); __paso(1 / 60); }
  rn.render = dib; tToma = 0;
  return Math.round(toma.dur * 30);
};
/** Un cuadro final: n imágenes repartidas en medio obturador (180°). Devuelve jpeg y telemetría. */
window.cuadro = async (n, saltar = 0) => {
  const vel = t => typeof toma.vel === 'function' ? toma.vel(t) : toma.vel ?? 1, t0 = cuadroN / 30, k = vel(t0) / 30, ob = .62;
  const rn = T.renderer, w = lienzo.width, h = lienzo.height, dib = rn.render; n = toma.muestras || n;
  if (saltar) rn.render = () => {};                        // mismos pasos aunque no se dibuje: la previa y la toma final coinciden
  g.bindFramebuffer(g.FRAMEBUFFER, SUMA.f); g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT);
  for (let i = 0; i < n; i++) {
    mover = cam => { const t = t0 + i / n * ob / 30; toma.cam(R, cam, t / toma.dur, t); cam.setViewOffset(w, h, halton(i + 1, 2) - .5, halton(i + 1, 3) - .5, w, h); };
    __paso(k * ob / n); if (saltar) continue;
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, ENTRA); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, lienzo);
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); pasa(P_SUMA, SUMA, [ENTRA], l => g.uniform1f(l('k'), 1 / n)); g.disable(g.BLEND);
  }
  // lo que queda con el obturador cerrado avanza sin dibujar
  rn.render = () => {}; for (let i = 0; i < 2; i++) __paso(k * (1 - ob) / 2); rn.render = dib;
  cuadroN++;
  const dato = p => { const c = p.coche, q = T.camara.cam.position; return [Math.round(c.rpm), +(c.mandos.acelerador || 0).toFixed(2), +c.velocidad.toFixed(1), +Math.hypot(c.x - q.x, c.z - q.z).toFixed(1)]; };
  const tele = { v: vel(t0), h: dato(R.heroe), r: dato(R.rivales[0]) };
  if (saltar) return { tele };
  const c = COLOR[toma.color || 'atardecer'];
  pasa(P_LUZ, B1, [SUMA.t]); pasa(P_DIF, B2, [B1.t], l => g.uniform2f(l('d'), 8 / W, 0)); pasa(P_DIF, B1, [B2.t], l => g.uniform2f(l('d'), 0, 8 / W));
  pasa(P_FIN, null, [SUMA.t, B1.t], l => { g.uniform4f(l('g'), ...c.g); g.uniform3f(l('som'), ...c.som); g.uniform3f(l('luz'), ...c.luz); g.uniform1f(l('vin'), c.vin); });
  return { tele, jpg: foto.toDataURL('image/jpeg', .96).slice(23) };
};
while (!T.circuito || !T.sesion || !document.querySelector('#menu.visible')) await new Promise(r => setTimeout(r, 100));
window.__listo = true;
