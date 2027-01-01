/* Lurveta · Portada: video de fondo. Se reproduce solo si la persona no pidió reducir movimiento ni ahorrar datos
   y la conexión no es muy lenta; si no, queda el póster. Se pausa fuera de la vista y con la pestaña oculta. */
(() => {
  'use strict';
  const v = document.querySelector('.v3l-video'), arte = v && v.closest('.v3l-hero-arte');
  if (!v || !arte || typeof v.play !== 'function') return;
  const red = navigator.connection || {};
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || red.saveData || /(^|-)2g$/.test(red.effectiveType || '')) return;
  let visible = true;
  v.muted = true; v.defaultMuted = true;
  v.addEventListener('playing', () => arte.classList.add('v3l-en-video'), { once: true });
  v.addEventListener('error', () => { arte.classList.remove('v3l-en-video'); if (/\.webm$/.test(v.src)) { v.src = v.src.replace(/\.webm$/, '.mp4'); intentar(); } });
  const intentar = () => { if (visible && !document.hidden) { const r = v.play(); if (r && r.catch) r.catch(() => {}); } else v.pause(); };
  // Celular: versión vertical que sigue al teléfono de cada escena; escritorio: la panorámica. AV1 si se puede, si no MP4.
  const base = v.dataset[matchMedia('(max-width: 899px)').matches ? 'movil' : 'escritorio'];
  if (!base) return;
  const av1 = v.canPlayType('video/webm; codecs="av01.0.04M.08"');
  v.src = base + (av1 === 'probably' || av1 === 'maybe' ? '.webm' : '.mp4');
  v.preload = 'auto';
  intentar();
  document.addEventListener('visibilitychange', intentar);
  if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[0].isIntersecting; intentar(); }).observe(arte);
})();

/* Lurveta · Portada: videos de presentación (#lp-video y #lp-video2), en bucle y solo en WebM: donde no se pueda, queda la imagen.
   Ninguno se descarga hasta que asoma en pantalla. El sonido suena solo con el video a la vista, y nunca los dos a la vez: entra y sale con una rampa y se calla al salir o al cambiar de pestaña. Los navegadores no dejan
   sonar hasta que la persona toca la página: se intenta y, si lo bloquean, entra con el primer toque en cualquier parte
   (ese toque hace además lo suyo). Tocar un video silencia los dos o les devuelve el sonido.
   Con «reducir movimiento», ahorro de datos o conexión lenta no arranca solo: tocarlo lo reproduce y lo pausa. */
(() => {
  'use strict';
  if (!('IntersectionObserver' in window)) return;
  const todos = [];   // un puesto por video: { v, parte, aplicar }
  let silenciado = false, puede = true;   // valen para los dos: quien silencia uno no quiere que el otro suene al bajar
  document.querySelectorAll('.v3l-pres-marco video').forEach(v => {
  const caja = v.closest('.v3l-pres-video'), fuente = v.querySelector('source');
  if (!caja || !fuente || typeof v.play !== 'function') return;
  if (!v.canPlayType(fuente.type)) { v.controls = false; v.hidden = true; return; }   // sin WebM: la imagen fija, sin botones
  const yo = { v, parte: 0 }; todos.push(yo);   // parte: cuánto del video se ve (0 a 1)
  const toque = caja.querySelector('.v3l-pres-toque'), enlace = caja.querySelector('.v3l-pres-enlace');
  const red = navigator.connection || {};
  const solo = !matchMedia('(prefers-reduced-motion: reduce)').matches && !red.saveData && !/(^|-)2g$/.test(red.effectiveType || '');
  const RAMPA = 700;
  let quiere = solo, probando = false, paso = 0, roto = false;
  v.controls = false; v.muted = true; toque.hidden = false; caja.classList.add('v3l-pres-listo');
  v.volume = 0; const conVolumen = v.volume === 0;   // el iPhone no deja cambiar el volumen: allí el sonido entra y sale sin rampa
  if (!conVolumen) v.volume = 1;
  const seVe = () => quiere && !roto && !document.hidden && yo.parte >= .15;
  const seOye = () => seVe() && !silenciado && yo.parte >= .5 && !todos.some(o => o !== yo && (o.parte > yo.parte || (o.parte === yo.parte && todos.indexOf(o) < todos.indexOf(yo))));   // si se ven los dos, suena el que más se ve
  const pintar = () => {
    caja.classList.toggle('v3l-parado', !quiere);
    toque.setAttribute('aria-label', !quiere ? 'Reproducir el video con sonido' : !solo ? 'Pausar el video' : v.muted || silenciado ? 'Activar el sonido del video' : 'Silenciar el video');
  };
  const rampa = (meta, fin) => {
    cancelAnimationFrame(paso);
    if (!conVolumen) { v.muted = !meta; if (fin) fin(); return pintar(); }
    let antes = performance.now();
    const seguir = ahora => {
      const d = Math.max(0, ahora - antes) / RAMPA; antes = ahora;
      v.volume = meta > v.volume ? Math.min(meta, v.volume + d) : Math.max(meta, v.volume - d);
      if (v.volume !== meta) paso = requestAnimationFrame(seguir); else if (fin) fin();
    };
    paso = requestAnimationFrame(seguir);
  };
  const reproducir = () => { const mudo = v.muted, r = v.play(); if (r && r.catch) r.catch(e => { if (mudo && !probando && e && e.name === 'NotAllowedError') { quiere = false; pintar(); } }); };   // ni sin sonido (p. ej. ahorro de batería): queda la imagen con el botón
  const sonar = () => {
    if (probando) return;
    todos.forEach(o => { if (o !== yo && !o.v.muted) o.v.muted = true; });   // el otro venía bajando el volumen: se calla ya
    if (!v.muted) return rampa(1);
    if (!puede || v.paused || v.readyState < 3) return;   // se intenta con el video ya andando (el evento «playing» vuelve a pasar por aquí)
    probando = true; if (conVolumen) v.volume = 0;
    v.muted = false;
    const fin = bien => { probando = false; if (!bien) { puede = false; v.muted = true; } aplicar(); };   // bloqueado: sigue sin sonido hasta el próximo toque
    Promise.resolve(v.play()).then(() => fin(!v.paused && (!v.muted || !seOye())), () => fin(false));
  };
  const aplicar = () => {
    if (probando || roto) return;
    pintar();
    if (seVe()) { if (v.paused) reproducir(); if (seOye()) sonar(); else if (!v.muted) rampa(0); return; }
    if (document.hidden || v.muted || v.paused || !v.volume) { cancelAnimationFrame(paso); if (conVolumen) v.volume = 0; if (!v.paused) v.pause(); }
    else rampa(0, () => { if (!seVe()) v.pause(); });
  };
  toque.addEventListener('click', () => {
    puede = true;
    if (!quiere) { quiere = true; silenciado = false; } else if (!solo) quiere = false; else silenciado = !silenciado && !v.muted;
    todos.forEach(o => o.aplicar());
  });
  // Primer toque, clic o tecla en cualquier parte: ya se puede sonar. No frena el toque; los del propio video los atiende su botón.
  const permiso = e => {
    if (e.target === toque || !v.muted || (navigator.userActivation && !navigator.userActivation.isActive)) return;
    puede = true; aplicar();
  };
  ['pointerup', 'touchend', 'click', 'keydown'].forEach(t => window.addEventListener(t, permiso, { capture: true, passive: true }));
  v.addEventListener('playing', () => { caja.classList.add('v3l-en-video'); aplicar(); });
  // Lo pausó el navegador, no nosotros (bloqueo tardío del sonido, una llamada…): sigue andando en silencio hasta el próximo toque
  v.addEventListener('pause', () => { if (seVe() && !probando && !v.muted) { puede = false; cancelAnimationFrame(paso); v.muted = true; aplicar(); } });
  if (enlace) v.addEventListener('timeupdate', () => { enlace.hidden = !(v.currentTime > 42.2); });   // el botón dibujado al final; al volver a empezar deja de poderse tocar
  fuente.addEventListener('error', () => { roto = true; v.hidden = true; toque.hidden = true; caja.classList.remove('v3l-pres-listo', 'v3l-en-video', 'v3l-parado'); });   // no se pudo abrir: queda la imagen
  yo.aplicar = aplicar;
  document.addEventListener('visibilitychange', aplicar);
  new IntersectionObserver(e => {
    yo.parte = e[e.length - 1].intersectionRatio;
    if (yo.parte > 0 && solo) v.preload = 'auto';   // empieza a bajar al asomar: la sección queda justo debajo de la portada y con más margen lo bajaría todo el mundo
    todos.forEach(o => o.aplicar());
  }, { threshold: [0, .01, .15, .5, .75, 1] }).observe(caja.querySelector('.v3l-pres-marco'));
  pintar();
  });
})();

/* Lurveta · Portada: la tira «Proyectos reales» muestra los más descargados del catálogo.
   La sección viene oculta en el HTML y solo aparece con 4 proyectos o más: nunca enseña publicaciones que ya no existen. */
(() => {
  'use strict';
  const tira = document.getElementById('lp-tira');
  if (!tira || !window.fetch) return;
  const API = (window.UG_CONFIG && window.UG_CONFIG.API_URL) || 'https://api.lurveta.com';   // misma fuente que el resto de páginas
  // Portada de Cloudinary recortada al tamaño de la tarjeta (otras URLs se usan tal cual)
  const etiqueta = { Ajustes: 'Herramientas', Optimizacion: 'Optimización', Apps: 'App' };
  // Ficha del diseño v3: nombre y categoría en una píldora (la tira se recorre deslizando, sin copias)
  function tarjeta(it) {
    const a = document.createElement('a');
    a.className = 'lp-proy'; a.href = '/?id=' + encodeURIComponent(it._id);
    const t = document.createElement('span'), b = document.createElement('b');
    b.textContent = it.title; t.append(b, etiqueta[it.category] || it.category || 'General');
    a.append(t);
    return a;
  }
  // Si la API falla, la sección sigue oculta y el visitante no ve nada técnico; el equipo recibe UN aviso con la causa
  // (tiempo agotado, HTTP o respuesta inválida) en las alertas del panel. Sin conexión no se avisa.
  const fallo = (causa, detalle) => {
    try {
      if (!navigator.onLine) return;
      console.info('[portada] catálogo no disponible:', causa, detalle || '');
      const cuerpo = JSON.stringify({ mensaje: `Portada: tira de proyectos sin datos (${causa})`, stack: String(detalle || '').slice(0, 300), pagina: location.pathname });
      if (navigator.sendBeacon) navigator.sendBeacon(API + '/errores/cliente', new Blob([cuerpo], { type: 'application/json' }));
    } catch (_) {}
  };
  const ctl = new AbortController(); let agotado = false; setTimeout(() => { agotado = true; ctl.abort(); }, 8000);
  fetch(API + '/items', { signal: ctl.signal })
    .then(r => r.ok ? r.json().catch(() => Promise.reject({ causa: 'respuesta inválida' })) : Promise.reject({ causa: `HTTP ${r.status}` }))
    .then(d => {
      if (!d || (typeof d !== 'object')) return fallo('respuesta inválida');
      const items = (Array.isArray(d) ? d : d.items || [])
        .filter(it => it && it._id && it.title && it.category !== 'Video' && /^https:\/\//.test(it.image || '') && !/\.(mp4|webm|mov)(\?|$)/i.test(it.image))
        .sort((x, y) => (y.descargasEfectivas || 0) - (x.descargasEfectivas || 0))
        .slice(0, 10);
      // Con menos de 4 proyectos con portada la sección queda oculta: es el estado normal de un catálogo pequeño, no un error
      if (items.length < 4) return;
      const f = document.createDocumentFragment();
      items.forEach(it => f.append(tarjeta(it)));
      tira.replaceChildren(f);
      const sec = tira.closest('section'); if (sec) sec.hidden = false;
    })
    .catch(e => fallo(agotado ? 'tiempo agotado (8 s)' : e && e.causa ? e.causa : navigator.onLine ? 'error de red o CORS' : 'sin conexión', e && e.message));
})();
