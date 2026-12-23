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

/* Lurveta · Portada: video de presentación. No se descarga hasta que la sección se acerca; arranca solo y sin sonido
   al verse, y se pausa fuera de la vista. Con «reducir movimiento», ahorro de datos o conexión lenta espera a que lo pidan. */
(() => {
  'use strict';
  const v = document.getElementById('lp-video'), caja = v && v.closest('.v3l-pres-video');
  if (!v || !caja || typeof v.play !== 'function') return;
  const marco = caja.querySelector('.v3l-pres-marco'), mandos = caja.querySelector('.v3l-pres-mandos'), pausa = caja.querySelector('.v3l-pres-pausa');
  const sonido = caja.querySelector('.v3l-pres-sonido'), texto = sonido.querySelector('span'), enlace = caja.querySelector('.v3l-pres-enlace');
  const red = navigator.connection || {}, hayIO = 'IntersectionObserver' in window;
  const solo = hayIO && !matchMedia('(prefers-reduced-motion: reduce)').matches && !red.saveData && !/(^|-)2g$/.test(red.effectiveType || '');
  let quiere = solo, visible = !hayIO, oido = false;
  const pintar = () => {
    caja.classList.toggle('v3l-parado', !quiere); caja.classList.toggle('v3l-con-sonido', !v.muted);
    pausa.setAttribute('aria-label', quiere ? 'Pausar el video' : 'Reproducir el video');
    texto.textContent = !v.muted ? 'Silenciar' : oido ? 'Activar sonido' : 'Ver con sonido';
  };
  const aplicar = () => {
    pintar();
    if (!quiere || !visible || document.hidden) return v.pause();
    const r = v.play();
    if (r && r.catch) r.catch(e => { if (e && e.name === 'NotAllowedError') { quiere = false; pintar(); } });   // el celular no deja reproducir solo (p. ej. ahorro de batería)
  };
  const alternar = () => { quiere = !quiere; aplicar(); };
  v.controls = false; v.muted = true; mandos.hidden = false; caja.classList.add('v3l-pres-listo');
  pausa.addEventListener('click', alternar);
  marco.addEventListener('click', e => { if (e.target !== enlace) alternar(); });
  sonido.addEventListener('click', () => {
    if (v.muted) { if (!oido) { oido = true; v.currentTime = 0; } v.muted = false; v.loop = false; quiere = true; }   // la primera vez empieza desde el principio
    else { v.muted = true; v.loop = true; }
    aplicar();
  });
  v.addEventListener('playing', () => caja.classList.add('v3l-en-video'));
  v.addEventListener('timeupdate', () => { enlace.hidden = !(v.currentTime > 44.6 && v.currentTime < 47.8); });
  v.addEventListener('ended', () => { quiere = false; enlace.hidden = true; caja.classList.remove('v3l-en-video'); pintar(); });   // con sonido se ve una vez y vuelve la imagen
  document.addEventListener('visibilitychange', aplicar);
  if (hayIO) {
    new IntersectionObserver(e => { visible = e[e.length - 1].intersectionRatio >= .4; aplicar(); }, { threshold: [0, .4] }).observe(marco);
    if (solo) { const cerca = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { v.preload = 'auto'; cerca.disconnect(); } }, { rootMargin: '400px 0px' }); cerca.observe(marco); }
  }
  pintar();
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
