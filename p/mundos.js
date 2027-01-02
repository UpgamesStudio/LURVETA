// Los mundos: esferas dibujadas en la tarjeta gráfica con las texturas del video «Pon tu mundo en órbita».
// El elegido queda al frente y se puede girar con el dedo; los demás le dan la vuelta. Sin librerías.
window.Mundos = (lienzo, { lista, alTocar, anillo }) => {
  const gl = lienzo.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) { lienzo.hidden = true; return null; }
  const DATOS = {  // luz del borde, inclinación, apertura de la textura (grados)
    juegos: { atm: [.25, .65, 1], tilt: .12, L: 56, brillo: 1.45 }, apps: { atm: [.28, .72, 1], tilt: .1, L: 56, brillo: 1.9 },
    historias: { atm: [.72, .46, 1], tilt: .1, L: 54, brillo: 1.25 }, videos: { atm: [1, .52, .42], base: -.24, tilt: 0, L: 52, brillo: 1.25 }, lurs: { atm: [1, .66, .26], tilt: .2, L: 62, brillo: 1.6 },
  };
  const VS = `attribute vec2 p;uniform vec2 pant,cen;uniform float rad;varying vec2 q;void main(){q=p*1.55;vec2 c=(cen+p*1.55*rad)/pant*2.-1.;gl_Position=vec4(c.x,-c.y,0,1);}`;
  const FS = `precision highp float;varying vec2 q;uniform sampler2D tx;uniform vec3 atm;uniform float spin,cab,tilt,L,brillo,rad,vis;
  float tri(float u){u=mod(u*.5+.5,2.);return u>1.?2.-u:u;}
  void main(){float d=length(q);vec3 s=normalize(vec3(.62,-.55,.56));float z=sqrt(max(0.,1.-d*d));
   vec3 n=vec3(q,z);float ndl=dot(n,s);float ct=cos(tilt),st=sin(tilt);
   vec3 m=vec3(q.x*ct+q.y*st,-q.x*st+q.y*ct,z);float cc=cos(cab),sc=sin(cab);m=vec3(m.x,m.y*cc-m.z*sc,m.y*sc+m.z*cc);
   float lo=atan(m.x,m.z)+spin,la=asin(clamp(m.y,-1.,1.));
   vec3 c=pow(texture2D(tx,vec2(tri(lo/L),tri(la/L))).rgb,vec3(2.2));
   float dif=pow(clamp(ndl*.92+.1,0.,1.),.9)+.018;float fr=pow(1.-z,3.)*clamp(ndl+.45,0.,1.5);
   vec3 col=c*dif*brillo+atm*fr*1.05;
   float a=clamp((1.-d)*rad*.8+.5,0.,1.);
   float lado=dot(q,s.xy)/max(d,.01);
   float h=(exp(-max(d-1.,0.)*10.)*.62+exp(-max(d-1.,0.)*3.4)*.16)*clamp(lado*.6+.5,0.,1.2)*smoothstep(1.55,1.05,d);
   vec3 o=pow(col,vec3(.4545))*a+pow(atm,vec3(.75))*h*(1.-a);
   gl_FragColor=vec4(o,a+h*.35*(1.-a))*vis;}`;
  const VP = `attribute vec3 p;uniform vec2 pant;uniform float esc;varying float v;void main(){gl_Position=vec4(p.x/pant.x*2.-1.,1.-p.y/pant.y*2.,0,1);gl_PointSize=esc*abs(p.z)*6.;v=abs(p.z);}`;
  const FP = `precision mediump float;uniform vec4 col;varying float v;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(.45,.2,d)+exp(-d*4.)*.5*step(d,1.);gl_FragColor=vec4(col.rgb,col.a>.5?1.:0.)*a*min(1.,.3+v*1.2)*col.a;}`;
  const prog = (a, b) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, a], [gl.FRAGMENT_SHADER, b]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  const E = prog(VS, FS), P = prog(VP, FP), bq = gl.createBuffer(), bp = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bq); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let w = 0, h = 0, dpr = 1, elegido = 0, calma = false, cerca = false, id = 0, antes = 0, T = 0;
  const M = lista.map((n, i) => ({ n, ...DATOS[n], tex: null, peso: i === 0 ? 1 : 0, giro: DATOS[n].base || 0, vel: 0, cab: 0, listo: 0 }));
  const traer = () => M.forEach(m => { if (m.img) return; m.img = new Image(); m.img.onload = () => { m.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, m.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, m.img); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); anda(); }; m.img.src = `m/w-${m.n}.webp`; });
  // Estrellas fijas de cada lienzo
  const azar = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(anillo ? 77 : 41);
  const cielo = Array.from({ length: 150 }, () => [azar(), azar(), .12 + Math.pow(azar(), 4) * .75, azar() * 6.28]);

  function medir() { const r = lienzo.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2); w = r.width; h = r.height; lienzo.width = Math.round(w * dpr); lienzo.height = Math.round(h * dpr); gl.viewport(0, 0, lienzo.width, lienzo.height); }
  const geo = () => { const R = Math.min(w * .355, h * .36); return { R, x: w * .5, y: h * (anillo ? .5 : .5), rx: Math.min(w * .47, R * 1.72), ry: R * .5, inc: -.2 }; };
  const orbita = (a, g, k = 1) => { const x = Math.cos(a) * g.rx * k, y = Math.sin(a) * g.ry * k; return [g.x + x * Math.cos(g.inc) - y * Math.sin(g.inc), g.y + x * Math.sin(g.inc) + y * Math.cos(g.inc), Math.sin(a)]; };
  function puntos(v, c) { if (!v.length) return; gl.useProgram(P.p); gl.bindBuffer(gl.ARRAY_BUFFER, bp); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.uniform2f(P.u.pant, w, h); gl.uniform1f(P.u.esc, dpr); gl.uniform4f(P.u.col, ...c); gl.drawArrays(gl.POINTS, 0, v.length / 3); }
  function esfera(m, x, y, r) {
    if (!m.tex) return; gl.useProgram(E.p); gl.bindBuffer(gl.ARRAY_BUFFER, bq); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindTexture(gl.TEXTURE_2D, m.tex);
    gl.uniform2f(E.u.pant, w, h); gl.uniform2f(E.u.cen, x, y); gl.uniform3f(E.u.atm, ...m.atm); const f = [['rad', r], ['spin', m.giro], ['cab', m.cab], ['tilt', m.tilt], ['L', m.L * Math.PI / 180], ['brillo', m.brillo], ['vis', m.listo]]; for (const [k, v] of f) gl.uniform1f(E.u[k], v);
    gl.uniform1f(E.u.rad, r * (1)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function pinta(dt) {
    const g = geo(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    puntos(cielo.flatMap(([x, y, s, f]) => [x * w, y * h, s * (.8 + .2 * Math.sin(T * 1.3 + f)) * (1 - Math.pow(Math.abs(y * 2 - 1), 6))]), [1, .96, .9, .9]);
    const aro = [[], []];
    if (anillo) { // los Lurs que giran: un collar apretado de luces
      for (let i = 0; i < 90; i++) { const u = i / 90, a = T * .55 + u * 6.283 + Math.sin(u * 40) * .05, b = .35 + .65 * Math.pow(.5 + .5 * Math.sin(u * 6.283 * 2 + 1), 2), k = .86 + .05 * Math.sin(i * 7.3); const [x, y, z] = orbita(a, g, k); aro[z > 0 ? 1 : 0].push(x, y, b * (.75 + z * .3)); }
    } else for (let i = 0; i < 130; i++) { const [x, y, z] = orbita(i / 130 * 6.283 + T * .03, g); aro[z > 0 ? 1 : 0].push(x, y, .3 + z * .1); }
    const col = anillo ? [1, .78, .36, 1] : [.95, .9, .98, .62];
    const q = M.map((m, i) => {
      const k = lista.length, a = T * .16 + i / k * 6.283 + .9, o = orbita(a, g), e = m.peso * m.peso * (3 - 2 * m.peso);
      const r0 = g.R * .17 * (1 + o[2] * .22);
      m.x = o[0] + (g.x - o[0]) * e; m.y = o[1] + (g.y - o[1]) * e; m.r = r0 + (g.R - r0) * e; m.z = e > .5 ? 0 : o[2] * (1 - e);
      return m;
    }).sort((a, b) => a.z - b.z);
    let medio = false; puntos(aro[0], col);
    for (const m of q) { if (!medio && m.z > 0) { puntos(aro[1], col); medio = true; } esfera(m, m.x, m.y, m.r); }
    if (!medio) puntos(aro[1], col);
  }
  function paso(t) {
    id = 0; const dt = Math.min(.05, (t - antes) / 1000 || .016); antes = t; if (!calma) T += dt; let vivo = false;
    M.forEach((m, i) => {
      const meta = i === elegido ? 1 : 0; if (calma) m.peso = meta; else m.peso += Math.max(-dt * 1.15, Math.min(dt * 1.15, meta - m.peso)); if (Math.abs(meta - m.peso) > .001) vivo = true;
      if (m.tex && m.listo < 1) { m.listo = calma ? 1 : Math.min(1, m.listo + dt * 1.6); vivo = true; }
      const libre = anillo; if (m !== agarrado) { m.vel *= Math.exp(-dt * 2.2); m.giro += m.vel * dt; if (!calma) { if (libre) m.giro += dt * .1; else { const d = Math.sin(T * .28 + i) * .3 + (m.base || 0) - m.giro; m.giro += d * dt * (Math.abs(m.vel) > .2 ? .2 : 1.3); } } m.cab += (0 - m.cab) * dt * 1.5; }
      if (Math.abs(m.vel) > .01) vivo = true;
    });
    pinta(dt); if (cerca && !document.hidden && (!calma || vivo || agarrado)) id = requestAnimationFrame(paso);
  }
  const anda = () => { if (cerca) id ||= requestAnimationFrame(paso); };

  // Girar con el dedo, o tocar uno de los que dan la vuelta
  let agarrado = null, px = 0, py = 0, ix = 0, iy = 0;
  const pos = e => { const r = lienzo.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  lienzo.addEventListener('pointerdown', e => { [px, py] = [ix, iy] = pos(e); const m = M[elegido]; if (Math.hypot(px - m.x, py - m.y) < m.r * 1.1) { agarrado = m; lienzo.setPointerCapture(e.pointerId); } anda(); });
  lienzo.addEventListener('pointermove', e => { if (!agarrado) return; const [x, y] = pos(e), dx = (x - px) / agarrado.r, dy = (y - py) / agarrado.r; agarrado.giro = Math.max(anillo ? -1e9 : -.95, Math.min(anillo ? 1e9 : .95, agarrado.giro - dx)); agarrado.cab = Math.max(-.5, Math.min(.5, agarrado.cab - dy * .6)); agarrado.vel = -dx * 26; px = x; py = y; anda(); });
  const suelta = e => { const [x, y] = pos(e); agarrado = null; if (e.type === 'pointerup' && Math.hypot(x - ix, y - iy) < 9 && alTocar) { let k = -1; M.forEach((m, i) => { if (i !== elegido && Math.hypot(x - m.x, y - m.y) < Math.max(26, m.r * 1.5)) k = i; }); if (k >= 0) alTocar(k); } anda(); };
  lienzo.addEventListener('pointerup', suelta); lienzo.addEventListener('pointercancel', suelta);
  new ResizeObserver(() => { medir(); if (w) pinta(0); }).observe(lienzo);
  new IntersectionObserver(e => { cerca = e[0].isIntersecting; if (cerca) { traer(); antes = performance.now(); anda(); } }, { rootMargin: '300px' }).observe(lienzo);
  document.addEventListener('visibilitychange', anda);
  return { elige(i) { elegido = i; anda(); }, quieto(q) { calma = q; anda(); } };
};
