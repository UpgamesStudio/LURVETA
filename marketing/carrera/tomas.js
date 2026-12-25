// «Última vuelta»: las tomas. s = metros desde la meta; d = metros desde el eje de la pista.
// Los rivales van por raíl donde el plano lo pide y con la física del juego en los golpes.
const S = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x), L = (a, b, u) => a + (b - a) * u;
const ORO = { hora: 'atardecer', lluvia: 0, agua: .34, humo: [.16, [1.0, .72, .5]] };        // sale el sol con la pista mojada
const GRIS = { pos: 9, hora: 'dia', lluvia: .85, agua: .6, color: 'lluvia', humo: [.24, [.6, .66, .74]] };
const recto = (s, d, v, mas = {}) => t => ({ s: s + v * t, d: typeof d === 'function' ? d(t) : d, v, ...mas });

export const TOMAS = [
  // ── 1. Se queda atrás
  { id: 'a1', dur: 2, prep(R) {
      R.guiar(R.heroe, recto(150, -1.2, 78, { chispas: .5 })); R.guiar(R.rivales[0], recto(136, 1.9, 79.5));
      R.rivales.slice(1, 5).forEach((p, k) => R.guiar(p, recto(121 - 12 * k, k % 2 ? 2.4 : -2.2, 78)));
    }, cam(R, c, u, t) { R.mira(c, R.local(R.heroe, L(9.5, 6.6, S(u)), 1.9 - .5 * u, .62), R.local(R.heroe, 1.1, .1, .5, R.b), 42, -.03); R.temblor(c, .006); } },
  { id: 'a2', dur: 2, prep(R) { R.guiar(R.heroe, recto(300, t => -1 + .3 * Math.sin(t * 2), 76)); R.guiar(R.rivales[0], recto(286, 1.2, 77)); },
    cam(R, c, u) { R.mira(c, R.enCoche(R.heroe, L(1.62, 1.42, u), .98, .34), R.enCoche(R.heroe, -.1, .8, 0, R.b), 44); R.temblor(c, .004); } },
  { id: 'a3', dur: 2.5, prep(R) { R.guiar(R.heroe, recto(200, 0, 78)); R.guiar(R.rivales[0], t => ({ s: 178 + 78 * t + 13 * S(t / 3.6), d: 1.4 * Math.sin(t * 1.5), v: 82 })); R.guiar(R.rivales[1], recto(160, -2, 78)); R.guiar(R.rivales[2], recto(146, 1.8, 78)); },
    cam(R, c, u) { R.mira(c, R.enCoche(R.heroe, -1.3, 1.5, .1), R.enCoche(R.heroe, -14, .1, .2, R.b), 60); R.temblor(c, .008); } },
  { id: 'a4', dur: 2, prep(R) { R.guiar(R.heroe, recto(1290, t => -2 + .8 * S(t), 74, { chispas: .9 })); R.guiar(R.rivales[0], recto(1282.6, t => 2 - 1.2 * S(t - .8), 75)); },
    cam(R, c, u) { R.mira(c, R.enCoche(R.heroe, L(3.5, 3.1, u), .62, -1.35), R.enCoche(R.heroe, -8, .35, 1.5, R.b), 62); R.temblor(c, .009); } },
  { id: 'a5', dur: 1.5, muestras: 12, prep(R) { R.guiar(R.heroe, recto(1395, 3.2, 78, { chispas: 1 })); R.guiar(R.rivales[0], recto(1387, 1.2, 79)); R.guiar(R.rivales[1], recto(1370, 3, 78)); },
    cam(R, c, u) { const q = R.pista(1520, 9.6, .34, R.a.clone()); const h = R.local(R.heroe, 1, 0, .5, R.b), d = q.distanceTo(h); R.mira(c, q, h, Math.max(24, Math.min(76, 2 * Math.atan(3 / d) * 57.3))); } },
  // ── 2. El golpe
  { id: 'b1', dur: 3, vel: t => t < .35 ? 1 : .24, antes: .25, prep(R) {
      const h = R.heroe, r = R.rivales[0]; let t = 0, dado = false;
      R.poner(h, 400, -1, 66); R.poner(r, 387.2, .1, 82);
      R.soltar(h, c => { c.mandos.acelerador = .5; c.mandos.freno = 0; c.mandos.direccion = dado ? .35 : 0; }); R.soltar(r, c => { c.mandos.acelerador = 1; c.mandos.freno = dado ? .7 : 0; c.mandos.direccion = 0; });
      R.cada(dt => { t += dt; if (!dado && Math.hypot(h.coche.x - r.coche.x, h.coche.z - r.coche.z) < 5.6) {
        dado = true; h.coche.r += 2.6; r.coche.danoAleron = 1; h.coche.dano.zona.tras = .5; h.coche.danoAleron = Math.max(h.coche.danoAleron, .45);
        const q = R.local(h, -2.4, .3, .4), E = R.T.efectos.chispas, c = h.coche, vx = Math.cos(c.psi) * 60, vz = Math.sin(c.psi) * 60, n = Math.random;
        for (let k = 0; k < 260; k++) E.emitir(q.x, q.y, q.z, vx * (.5 + n() * .7) + (n() - .5) * 26, 1 + n() * 9, vz * (.5 + n() * .7) + (n() - .5) * 26, .05 + n() * .06, 1, .4 + n() * .9, -.03, 1, .72, .34);
      } });
    }, cam(R, c, u, t) { R.mira(c, R.local(R.heroe, L(6.4, 4.6, S(u)), L(-4.2, -5.2, u), L(.7, 1, u)), R.local(R.heroe, L(-2.4, -1, u), .3, L(.7, 1.2, u), R.b), 60, .05); R.temblor(c, .01); } },
  { id: 'b2', dur: 2, antes: .1, prep(R) {
      const h = R.heroe; R.poner(h, 545, 9.4, 52, .5); h.coche.vy = 3; h.coche.danoAleron = .7; h.coche.despegar(6.2, .25, 5.4, 1.2);
      R.soltar(h, c => { c.mandos.acelerador = 0; c.mandos.freno = .3; c.mandos.direccion = -.4; });
      // vuela entero y cae sobre las ruedas: tiene que poder seguir corriendo
      R.cada(() => { const c = h.coche, d = c.dano; d.suelta.fill(false); d.pinchazo.fill(false); d.susp.fill(0); d.desintegrado = false; d.aleronTras = 0; c.danoAleron = .7; c.abandono = false; });
      R.rivales.slice(0, 5).forEach((p, k) => R.guiar(p, recto(500 - 14 * k, k % 2 ? -4.6 : -3.4, 78)));
    }, cam(R, c, u) { R.mira(c, R.pista(R.heroe.coche.proj.s + L(9, 5, u), L(-1, 1.5, u), .8), R.local(R.heroe, 0, 0, .6, R.b), 40, -.04); R.temblor(c, .012); } },
  // ── 3. Llueve
  { id: 'c1', dur: 3.4, ...GRIS, prep(R) { const h = R.heroe; h.coche.danoAleron = .55; R.guiar(h, t => ({ s: 760 + 41 * t, d: -1.5 + .5 * Math.sin(t * 2.4), v: 41, giro: .012 * Math.sin(t * 9) })); R.guiar(R.rivales[3], t => ({ s: 742 + 66 * t, d: 2.6, v: 66 })); R.guiar(R.rivales[4], t => ({ s: 722 + 66 * t, d: 3, v: 66 })); },
    cam(R, c, u) { R.mira(c, R.local(R.heroe, L(7.6, 5.4, S(u)), -2.6, .5), R.local(R.heroe, 0, .4, .6, R.b), 50, .03); R.temblor(c, .005); } },
  { id: 'c2', dur: 4.4, ...GRIS, prep(R) { R.guiar(R.heroe, t => ({ s: 1300 + 52 * t + 3 * t * t, d: .4 * Math.sin(t), v: 52 + 6 * t })); },
    cam(R, c, u) { R.mira(c, R.enCoche(R.heroe, L(1.75, 1.12, S(u)), .97, L(.42, .2, u)), R.enCoche(R.heroe, -.05, .8, 0, R.b), L(44, 36, u)); R.temblor(c, .003); } },
  { id: 'c3', dur: 3.2, ...GRIS, humo: [.1, [.5, .56, .64]], prep(R) { R.guiar(R.heroe, recto(80, -1, 74)); R.rivales.slice(0, 6).forEach((p, k) => R.guiar(p, recto(140 + 17 * k, k % 2 ? 2.2 : -1.6, 71))); },
    cam(R, c, u) { R.mira(c, R.local(R.heroe, L(-17, -10, S(u)), L(5, 2, u), L(9, 3.2, S(u))), R.local(R.heroe, L(14, 20, u), 0, .6, R.b), 54); } },
  { id: 'c4', dur: 2, ...GRIS, prep(R) { R.cada(() => { R.heroe.vuelta = 3; }); R.guiar(R.heroe, t => ({ s: 120 + 70 * t, d: -1, v: 70 + 6 * t, rpm: 10800 + 1900 * t, volante: .02 * Math.sin(t * 8) })); R.rivales.slice(0, 4).forEach((p, k) => R.guiar(p, recto(150 + 16 * k, k % 2 ? 2.2 : -1.6, 72))); },
    cam(R, c, u) { R.mira(c, R.enCoche(R.heroe, .16, .96, L(.02, 0, u)), R.enCoche(R.heroe, 6, -1.7, 0, R.b), 78); R.temblor(c, .0015); } },
  { id: 'c5', dur: 2, ...ORO, prep(R) { R.guiar(R.heroe, recto(330, -1.5, 82, { chispas: .8 })); R.rivales.slice(0, 5).forEach((p, k) => R.guiar(p, recto(352 + 14 * k, k % 2 ? 2.2 : -1, 78))); },
    cam(R, c, u) { R.mira(c, R.local(R.heroe, L(-7.5, -5, S(u)), 0, L(.5, .85, u)), R.local(R.heroe, 12, 0, .7, R.b), 56); R.temblor(c, .008); } },
  // ── 4. La remontada: un adelantamiento por segundo
  { id: 'd1', dur: 1, ...ORO, prep(R) { R.guiar(R.heroe, recto(200, -2.4, 86, { chispas: 1 })); R.guiar(R.rivales[2], recto(209, 1.6, 77)); R.guiar(R.rivales[3], recto(196, 1.4, 77)); },
    cam(R, c, u) { R.mira(c, R.local(R.heroe, 8, -1.6, .5), R.local(R.heroe, 0, 1.1, .6, R.b), 50, .05); R.temblor(c, .012); } },
  { id: 'd2', dur: 1, ...ORO, prep(R) { R.guiar(R.heroe, recto(1290, 2.4, 84)); R.guiar(R.rivales[3], recto(1300, -1, 73)); R.guiar(R.rivales[4], recto(1318, -1.2, 73)); },
    cam(R, c, u) { R.mira(c, R.enCoche(R.heroe, -3.1, 1.15, -1.25), R.enCoche(R.heroe, 12, .1, -1.7, R.b), 70); R.temblor(c, .012); } },
  { id: 'd3', dur: 1, muestras: 12, ...ORO, prep(R) { R.guiar(R.heroe, recto(348, 2.6, 85, { chispas: 1 })); R.guiar(R.rivales[4], recto(354, -1.4, 77)); },
    cam(R, c, u) { const q = R.pista(452, 9.3, .3, R.a.clone()), h = R.local(R.heroe, 0, 0, .5, R.b); R.mira(c, q, h, Math.max(26, Math.min(80, 2 * Math.atan(3.4 / q.distanceTo(h)) * 57.3)), -.04); } },
  { id: 'd4', dur: 1, muestras: 10, ...ORO, prep(R) { R.guiar(R.heroe, recto(500, t => -2.6 + 1.2 * S(t), 84, { chispas: .7 })); R.guiar(R.rivales[5], recto(511, 1.9, 76)); },
    cam(R, c, u) { R.mira(c, R.local(R.heroe, L(-1, 1.4, u), -7, 1.9), R.local(R.heroe, .8, 1.2, .45, R.b), 60); R.temblor(c, .008); } },
  { id: 'd5', dur: 1, ...ORO, prep(R) { R.guiar(R.heroe, recto(90, 1.9, 88)); [2, 3, 4].forEach((i, k) => R.guiar(R.rivales[i], recto(100 + 13 * k, -.9 + .2 * k, 74))); },
    cam(R, c, u) { R.mira(c, R.enCoche(R.heroe, .1, 1.2, 0), R.enCoche(R.heroe, 30, .2, -1.2, R.b), 72); R.temblor(c, .01); } },
  { id: 'd6', dur: 1, ...ORO, prep(R) { R.guiar(R.heroe, recto(240, 2.2, 86, { chispas: 1 })); [2, 5].forEach((i, k) => R.guiar(R.rivales[i], recto(238 + 12 * k, -2 + .6 * k, 77))); },
    cam(R, c, u) { R.mira(c, R.local(R.heroe, L(13, 10, u), L(-3, 0, u), 5.4), R.local(R.heroe, 0, -1.4, .2, R.b), 52, L(-.12, .06, u)); } },
  { id: 'd7', dur: 1, ...ORO, prep(R) { R.guiar(R.heroe, recto(300, t => 2.4 - 3.4 * S(t / 1.2), 87, { chispas: .6 })); R.guiar(R.rivales[5], recto(295, 2.6, 77)); R.guiar(R.rivales[1], recto(318, 2.4, 78)); },
    cam(R, c, u) { R.mira(c, R.local(R.heroe, -5.6, .5, .55), R.local(R.heroe, 16, .4, .5, R.b), 74, .05); R.temblor(c, .014); } },
  { id: 'd8', dur: 1, ...ORO, prep(R) { R.guiar(R.heroe, recto(1400, 0, 86, { chispas: 1 })); R.guiar(R.rivales[0], recto(1412, 1.4, 81)); },
    cam(R, c, u) { R.mira(c, R.enCoche(R.heroe, L(1.5, 1.3, u), .96, -.3), R.enCoche(R.heroe, -.1, .8, 0, R.b), 40); R.temblor(c, .006); } },
  { id: 'd9', dur: 2, ...ORO, prep(R) { R.guiar(R.heroe, recto(180, t => .8 - 3 * S(t / 1.6), 86, { chispas: 1 })); R.guiar(R.rivales[0], t => ({ s: 191 + 82 * t, d: 1.6, v: 82 })); },
    cam(R, c, u) { R.mira(c, R.local(R.heroe, L(-9, -5.4, S(u)), L(-2.4, -1, u), L(1.5, .7, u)), R.local(R.rivales[0], 1, -1.2, .5, R.b), 60); R.temblor(c, .01); } },
  // ── 5. Rueda a rueda, en cámara lenta, hasta la línea
  { id: 'e1', dur: 3.5, vel: .2, ...ORO, prep(R) { R.guiar(R.heroe, recto(-122, -1.5, 84, { chispas: 1 })); R.guiar(R.rivales[0], recto(-119.6, 1.1, 81.2, { chispas: .5 })); },
    cam(R, c, u) { R.mira(c, R.local(R.heroe, L(7.4, 5.2, S(u)), L(-3.4, -2.6, u), L(.42, .6, u)), R.local(R.heroe, .2, 1.0, .58, R.b), 50, -.04); } },
  { id: 'e2', dur: 1.5, muestras: 12, ...ORO, prep(R) { R.guiar(R.heroe, recto(-120, -1.5, 86, { chispas: 1 })); R.guiar(R.rivales[0], recto(-124.5, 1.6, 85)); },
    cam(R, c, u) { const q = R.pista(16, -6.4, .5, R.a.clone()), h = R.local(R.heroe, 0, .6, 1.2, R.b); R.mira(c, q, h, 62, .03); } },
  // ── 6. La fiesta
  { id: 'f1', dur: 7, hora: 'noche', agua: .3, color: 'noche', humo: [.2, [.7, .75, .85]], antes: 2.4, prep(R) {
      R.guiar(R.heroe, t => ({ s: 24 + 5 * t, d: -1, v: 5, rpm: 6000, gas: .2 }));
      R.T.escenario.cielo.visible = false; R.T.scene().background = new R.THREE.Color(0x0c1430); if (R.T.escenario.nubes) R.T.escenario.nubes.visible = false;
      const f = R.fuegos(), m = R.T.circuito.muestra(150);  f.puntos.material.color.setScalar(.8); f.lanzar(new R.THREE.Vector3(m.x, m.y + 26, m.z), 30); f.cohetes.push(...[-40, 5, 48].map((z, i) => ({ x: m.x + z * .5, y: m.y + 40, z: m.z + z, vy: 30, t: .5 + i * .5 })));
      R.cada(dt => { if (Math.random() < dt * 2.6) f.cohetes.push({ x: m.x + (Math.random() - .5) * 90, y: m.y + 20, z: m.z + (Math.random() - .5) * 90, vy: 40, t: 1 + Math.random() * .4 }); f.actualizar(dt); R.T.escenario.hemi.intensity = 2.2; R.T.scene().environmentIntensity = 1.5; });
    }, cam(R, c, u) { R.mira(c, R.local(R.heroe, L(-8.2, -10.5, S(u)), L(2.6, 1.2, S(u)), L(.7, 1.15, u)), R.local(R.heroe, 14, 0, L(3.6, 5.4, S(u)), R.b), 64); } },
];
