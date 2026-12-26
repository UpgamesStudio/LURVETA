/* ═══════════════════════════════════════════════════════════════
   Lurveta · Videos en scroll infinito vertical (estilo feed corto)
   ───────────────────────────────────────────────────────────────
   Al entrar a la categoría Video (o abrir un video) se abre un feed a
   pantalla completa: un video por pantalla, deslizar para el siguiente,
   reproducción automática y lista infinita (al llegar al final se vuelve
   a mezclar el catálogo de videos y sigue).
   • Toque: pausa / reproduce · Doble toque: me gusta con corazones.
   • Me gusta (corazón) y Guardar (marcador) son distintos: el me gusta es
     una reacción; guardar lo deja en Favoritos. Los dos (y las vistas)
     pesan en el orden de Nexa (upgames-ranking.js), igual que las
     promociones con Lurs, segmentadas por los gustos de cada usuario.
   • El video es el protagonista: riel lateral de acciones (me gusta,
     comentarios, guardar, compartir y «más»), creador y datos abajo,
     publicación destacada como acceso directo y progreso arrastrable.
     Lo menos frecuente (perfil, seguir, copiar enlace, sonido) va en el
     menú «más» para no saturar la pantalla.
   • Al cerrar vuelve al lugar de origen (lurveta-retorno.js): si el feed se
     abrió desde un perfil, vuelve a ese perfil; si no, a la biblioteca.
   • Solo el video visible y sus vecinos tienen el archivo cargado.
   • Atrás del celular, Escape o ✕ cierran el feed.
   Depende de script.js: API_URL, LS, todosLosItems, fav(), registrarVista(),
   getYouTubeId(), ugVideoSrc(), ugVideoThumb(), ugEsVideoArchivo(), toast().
═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const API = (typeof API_URL !== 'undefined' && API_URL) || 'https://api.lurveta.com';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = n => { n = +n || 0; return n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace('.0', '') + 'K' : String(n); };
  const yo = () => (typeof LS !== 'undefined' ? LS.get('user_admin', '') : '');
  const tok = () => (typeof LS !== 'undefined' ? LS.get('token', '') : '');
  const vistas = it => (it.vistas || 0) + (it.descargasEfectivas || 0);
  const esYT = it => typeof getYouTubeId === 'function' && !!getYouTubeId(it.link || '');
  const esArchivo = it => typeof ugEsVideoArchivo === 'function' && ugEsVideoArchivo(it.link || '');
  const poster = it => {
    if (it.image && !/\.(mp4|webm|mov)(\?|$)|\/video\/upload\//i.test(it.image)) return it.image;
    if (esYT(it)) return `https://i.ytimg.com/vi/${getYouTubeId(it.link)}/hqdefault.jpg`;
    return (typeof ugVideoThumb === 'function' && ugVideoThumb(it.link)) || '';
  };

  let raiz, lista, slides = [], base = [], orden = 'parati', activo = -1, abierto = false, sonido = true, ultimoVideo = '';
  let musicaSonaba = false, io = null, siguiendo = new Map(), rondaPendiente = [], versionApertura = 0;
  const MAX_SLIDES = 48, LOTE = 12;
  // Abierto al cargar la página (?v=, ?id= de un video o ?tab=videos): al cerrar se vuelve a la página de origen
  const qIni = new URLSearchParams(location.search);
  let desdeUrl = qIni.has('v') || qIni.has('id') || qIni.get('tab') === 'videos', volverAfuera = false;
  const ICO = {
    corazon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.6 10.6 19.3C5.6 14.8 2.3 11.8 2.3 8.1 2.3 5.1 4.7 2.8 7.6 2.8c1.7 0 3.3.8 4.4 2 1.1-1.2 2.7-2 4.4-2 2.9 0 5.3 2.3 5.3 5.3 0 3.7-3.3 6.7-8.3 11.2Z"/></svg>',
    comentario: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c5.2 0 9.4 3.6 9.4 8.1s-4.2 8.1-9.4 8.1c-1 0-2-.1-2.9-.4L4 20.9l1.3-4C3.6 15.4 2.6 13.4 2.6 11.1 2.6 6.6 6.8 3 12 3Z"/></svg>',
    guardar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 2.8h11a1.7 1.7 0 0 1 1.7 1.7v16.8l-7.2-4.6-7.2 4.6V4.5a1.7 1.7 0 0 1 1.7-1.7Z"/></svg>',
    compartir: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.4 4.3a.9.9 0 0 1 1.5-.6l6.7 6.4a1.3 1.3 0 0 1 0 1.8l-6.7 6.4a.9.9 0 0 1-1.5-.6v-3.2c-4.6 0-7.8 1.3-10.3 4.6.9-5.2 3.9-9.9 10.3-10.7Z"/></svg>',
    mas: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.1"/><circle cx="12" cy="12" r="2.1"/><circle cx="19" cy="12" r="2.1"/></svg>',
  };

  /* ── Construcción ── */
  function montar() {
    if (raiz) return;
    raiz = document.createElement('div');
    raiz.id = 'ugv'; raiz.setAttribute('role', 'dialog'); raiz.setAttribute('aria-label', 'Videos');
    raiz.innerHTML = `
      <div class="ugv-top">
        <button type="button" class="ugv-ic ugv-cerrar" aria-label="Cerrar videos"><ion-icon name="chevron-back"></ion-icon></button>
        <div class="ugv-tabs" role="tablist" aria-label="Orden"><button type="button" class="on" data-o="parati" role="tab" aria-selected="true">Para ti</button><button type="button" data-o="populares" role="tab" aria-selected="false">Top</button></div>
        <button type="button" class="ugv-ic ugv-son" aria-label="Sonido"><ion-icon name="volume-high"></ion-icon></button>
      </div>
      <div class="ugv-lista" tabindex="0"></div>
      <button type="button" class="ugv-avisoson" hidden><ion-icon name="volume-mute"></ion-icon> Toca para activar el sonido</button>
      <div class="ugv-menu" aria-hidden="true">
        <div class="ugv-menu-fondo"></div>
        <div class="ugv-menu-hoja" role="menu" aria-label="Más opciones"></div>
      </div>
      <div class="ugv-com" aria-hidden="true">
        <div class="ugv-com-fondo"></div>
        <div class="ugv-com-hoja" role="dialog" aria-label="Comentarios">
          <i class="ugv-agarre" aria-hidden="true"></i>
          <div class="ugv-com-h"><b>Comentarios</b><span class="ugv-com-n"></span><button type="button" class="ugv-ic ugv-com-x" aria-label="Cerrar comentarios"><ion-icon name="close"></ion-icon></button></div>
          <div class="ugv-com-lista"></div>
          <form class="ugv-com-in"><input type="text" maxlength="500" placeholder="Añade un comentario…" aria-label="Comentario"><button type="submit" aria-label="Enviar"><ion-icon name="send"></ion-icon></button></form>
        </div>
      </div>`;
    document.body.appendChild(raiz);
    lista = $('.ugv-lista', raiz);
    $('.ugv-cerrar', raiz).onclick = () => cerrar();
    $('.ugv-son', raiz).onclick = () => setSonido(!sonido);
    $('.ugv-avisoson', raiz).onclick = () => setSonido(true);
    raiz.querySelectorAll('.ugv-tabs [data-o]').forEach(b => b.onclick = () => { if (b.dataset.o !== orden) { orden = b.dataset.o; raiz.querySelectorAll('.ugv-tabs [data-o]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); }); reiniciar(); } });
    $('.ugv-menu-fondo', raiz).onclick = () => menu(false);
    $('.ugv-menu-hoja', raiz).addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) opcionMenu(b.dataset.m); });
    $('.ugv-com-fondo', raiz).onclick = () => comentarios(false);
    $('.ugv-com-x', raiz).onclick = () => comentarios(false);
    $('.ugv-com-in', raiz).onsubmit = e => { e.preventDefault(); comentar(); };
    io = new IntersectionObserver(ents => {
      ents.forEach(en => { const i = +en.target.dataset.i; if (abierto && slides[i]?.el === en.target && en.isIntersecting && en.intersectionRatio >= .6) activar(i); });
    }, { root: lista, threshold: [.6] });
    lista.addEventListener('scroll', () => { if (activo >= slides.length - 3) agregarRonda(); }, { passive: true });
    document.addEventListener('keydown', e => {
      if (!abierto || /input|textarea/i.test(e.target.tagName)) return;
      if (e.key === 'Escape') { if (raiz.classList.contains('menu-on')) menu(false); else if (raiz.classList.contains('com-on')) comentarios(false); else cerrar(); }
      else if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); ir(activo + 1); }
      else if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); ir(activo - 1); }
      else if (e.key === ' ') { e.preventDefault(); alternar(); }
      else if (e.key === 'm') setSonido(!sonido);
    });
    addEventListener('popstate', () => { if (abierto) cerrar(true); });
    document.addEventListener('visibilitychange', () => { if (!abierto) return; const s = slides[activo]; if (!s) return; document.hidden ? pausar(s) : reproducir(s); });
    addEventListener('resize', () => { if (abierto) slides.forEach(x => x.video && encajar(x)); }, { passive: true });
  }

  /* ── Datos ── */
  async function cargarVideos() {
    let todos = (typeof todosLosItems !== 'undefined' && Array.isArray(todosLosItems) ? todosLosItems : []).filter(i => i && i.category === 'Video');
    try {
      const r = await fetch(`${API}/items?categoria=Video`);
      if (r.ok) { const d = await r.json(); if (Array.isArray(d)) todos = d.filter(i => i && i.category === 'Video'); }
    } catch (_) {}
    return todos.filter(i => i.link && (esYT(i) || esArchivo(i)));
  }
  const interacciones = i => vistas(i) + (i.meGustaCount || 0) * 3 + (i.likesCount || 0) * 5;
  function mezclar(arr) {
    const a = [...arr];
    // Top: lo que más interacciones tiene (vistas, me gusta y guardados)
    if (orden === 'populares') return a.sort((x, y) => interacciones(y) - interacciones(x));
    // "Para ti": Nexa ordena con sus gustos, me gusta, guardados, vistas de la semana y las
    // promociones (más fuertes con quien le gusta ese tipo de video), con algo de sorpresa
    if (window.UGRank) {
      try { return window.UGRank.ordenar(a, { perfil: window.UGUX?.perfil?.(), azar: 0.3 }); } catch (_) {}
    }
    return a.map(i => ({ i, k: Math.random() * (1 + Math.log10(1 + interacciones(i))) })).sort((x, y) => y.k - x.k).map(x => x.i);
  }
  function agregarRonda() {
    if (!base.length) return;
    // Conserva una ventana acotada, compensando la posición al quitar slides viejos.
    if (slides.length >= MAX_SLIDES && activo > 24) {
      const n = activo - 24, actual = slides[activo], offset = actual.el.offsetTop, top = lista.scrollTop;
      for (const s of slides.splice(0, n)) { io.unobserve(s.el); descargar(s); s.el.remove(); }
      activo -= n; slides.forEach((s, k) => s.el.dataset.i = k);
      lista.scrollTop = Math.max(0, top - (offset - actual.el.offsetTop));
    }
    const cupo = Math.min(LOTE, MAX_SLIDES - slides.length);
    if (cupo <= 0 || slides.length - activo > LOTE) return;
    for (let n = 0; n < cupo; n++) {
      if (!rondaPendiente.length) {
        rondaPendiente = mezclar(base);
        if (orden === 'populares' && slides.length) rondaPendiente = rondaPendiente.sort(() => Math.random() - .5);
        const ult = slides.at(-1)?.item;
        if (ult && rondaPendiente.length > 1 && rondaPendiente[0]._id === ult._id) rondaPendiente.push(rondaPendiente.shift());
      }
      crearSlide(rondaPendiente.shift());
    }
  }

  /* ── Slides ── */
  function crearSlide(it) {
    const i = slides.length, autor = String(it.usuario || 'upgames');
    const el = document.createElement('section');
    el.className = 'ugv-s'; el.dataset.i = i;
    const p = poster(it);
    const tipo = it.videoType ? `<span>${esc(it.videoType)}</span><i aria-hidden="true">·</i>` : '';
    el.innerHTML = `
      <div class="ugv-fondo" style="${p ? `background-image:url('${esc(p)}')` : ''}"></div>
      <div class="ugv-pantalla">
        <div class="ugv-media"></div>
        <div class="ugv-velo"></div>
      </div>
      <div class="ugv-play" aria-hidden="true"><span><ion-icon name="play"></ion-icon></span></div>
      <div class="ugv-spin" aria-hidden="true"></div>
      <div class="ugv-info">
        <div class="ugv-quien">
          <button type="button" class="ugv-av" data-a="perfil" data-av="${esc(autor)}" aria-label="Perfil de @${esc(autor)}">${esc(autor[0].toUpperCase())}</button>
          <div class="ugv-quien-t">
            <button type="button" class="ugv-autor" data-a="perfil">@${esc(autor)}</button>
            <span class="ugv-meta">${tipo}<span>${nf(vistas(it))} vistas</span></span>
          </div>
          <button type="button" class="ugv-seg" data-a="seguir">Seguir</button>
        </div>
        <h2 class="ugv-tit">${esc(it.title || '')}</h2>
        ${it.description ? `<button type="button" class="ugv-desc" aria-expanded="false">${esc(it.description)}</button>` : ''}
        ${it.featuredItemId ? `<button type="button" class="ugv-obtener" data-a="destacada"><ion-icon name="cloud-download-outline"></ion-icon><span>Obtener la publicación</span><ion-icon name="chevron-forward"></ion-icon></button>` : ''}
      </div>
      <nav class="ugv-riel" aria-label="Acciones del video">
        <button type="button" class="ugv-btn ugv-like" data-a="like" aria-label="Me gusta" aria-pressed="false"><span class="ugv-bi">${ICO.corazon}</span><b>${nf(it.meGustaCount)}</b></button>
        <button type="button" class="ugv-btn ugv-btn-com" data-a="com" aria-label="Comentarios"><span class="ugv-bi">${ICO.comentario}</span><b class="ugv-ncom">·</b></button>
        <button type="button" class="ugv-btn ugv-guardar" data-a="guardar" aria-label="Guardar en favoritos" aria-pressed="false"><span class="ugv-bi">${ICO.guardar}</span><b>${nf(it.likesCount)}</b></button>
        <button type="button" class="ugv-btn" data-a="compartir" aria-label="Compartir"><span class="ugv-bi">${ICO.compartir}</span><b>Compartir</b></button>
        <button type="button" class="ugv-btn ugv-btn-mas" data-a="mas" aria-label="Más opciones" aria-haspopup="menu"><span class="ugv-bi">${ICO.mas}</span></button>
      </nav>
      <div class="ugv-prog" aria-hidden="true"><div class="ugv-prog-riel"><i></i></div><span class="ugv-t">${esYT(it) ? '' : '0:00'}</span></div>`;
    lista.appendChild(el);
    const s = { el, item: it, media: null, video: null, yt: null, cargado: false, pausadoUsuario: false };
    slides.push(s);
    pintarLike(s); pintarGuardar(s);
    el.addEventListener('click', e => accion(e, s));
    // toque / doble toque sobre el video
    let ultimo = 0, tmr = null;
    el.addEventListener('pointerup', e => {
      if (e.target.closest('.ugv-riel, .ugv-info button, .ugv-prog')) return;
      const ahora = Date.now();
      if (ahora - ultimo < 280) { clearTimeout(tmr); ultimo = 0; corazones(s, e.clientX, e.clientY); if (!leGusta(it._id)) darLike(s); return; }
      ultimo = ahora; tmr = setTimeout(() => alternar(), 280);
    });
    $('.ugv-desc', el)?.addEventListener('click', ev => { ev.stopPropagation(); const d = ev.currentTarget; d.setAttribute('aria-expanded', d.classList.toggle('abierta')); el.classList.toggle('desc-abierta', d.classList.contains('abierta')); });
    progreso(s);
    io.observe(el);
    return s;
  }

  function cargar(s) {
    if (s.cargado) return; s.cargado = true;
    const m = $('.ugv-media', s.el), it = s.item;
    if (esYT(it)) {
      const id = getYouTubeId(it.link);
      const f = document.createElement('iframe');
      f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=0&mute=1&controls=0&loop=1&playlist=${id}&playsinline=1&rel=0&modestbranding=1&enablejsapi=1&iv_load_policy=3`;
      f.allow = 'autoplay; encrypted-media; picture-in-picture'; f.title = it.title || 'Video';
      m.appendChild(f); s.yt = f;
    } else {
      const v = document.createElement('video');
      v.playsInline = true; v.loop = true; v.preload = 'auto'; v.muted = true;
      v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
      const p = poster(it); if (p) v.poster = p;
      v.src = ugVideoSrc(it.link);
      const t = $('.ugv-t', s.el), mmss = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
      v.addEventListener('timeupdate', () => { const b = $('.ugv-prog i', s.el); if (b && v.duration) { b.style.transform = `scaleX(${v.currentTime / v.duration})`; t.textContent = `${mmss(v.currentTime)} / ${mmss(v.duration)}`; } });
      v.addEventListener('loadedmetadata', () => encajar(s));
      v.addEventListener('waiting', () => s.el.classList.add('cargando')); v.addEventListener('playing', () => s.el.classList.remove('cargando'));
      m.appendChild(v); s.video = v;
    }
  }
  // El video llena su marco solo cuando la proporción es casi la misma (recorte mínimo);
  // si no (horizontal en un teléfono, vertical en un monitor) se ve completo, sin deformar.
  function encajar(s) {
    const v = s.video; if (!v || !v.videoWidth) return;
    const m = $('.ugv-media', s.el), va = v.videoWidth / v.videoHeight, ca = m.clientWidth / Math.max(1, m.clientHeight);
    const llena = Math.abs(va / ca - 1) < 0.2;
    v.classList.toggle('llena', llena);
    s.el.classList.toggle('horizontal', va > 1.15);
  }
  function descargar(s) {
    if (!s.cargado) return; s.cargado = false;
    if (s.video) { s.video.pause(); s.video.removeAttribute('src'); s.video.load(); }
    $('.ugv-media', s.el).innerHTML = ''; s.video = null; s.yt = null;
  }
  const ytCmd = (s, func, args = []) => { try { s.yt?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*'); } catch (_) {} };
  function reproducir(s) {
    if (!s || s.pausadoUsuario) return;
    s.el.classList.remove('pausado');
    if (s.video) {
      s.video.muted = !sonido;
      s.video.play().catch(() => { s.video.muted = true; s.video.play().catch(() => {}); if (sonido) avisoSonido(true); });
    } else if (s.yt) {
      const go = () => { ytCmd(s, sonido ? 'unMute' : 'mute'); ytCmd(s, 'playVideo'); };
      go(); s.yt.addEventListener('load', go, { once: true });
    }
  }
  function pausar(s) { if (!s) return; s.video?.pause(); ytCmd(s, 'pauseVideo'); }
  function alternar() {
    const s = slides[activo]; if (!s) return;
    s.pausadoUsuario = !s.pausadoUsuario;
    s.el.classList.toggle('pausado', s.pausadoUsuario);
    s.el.classList.remove('pulso'); void s.el.offsetWidth; s.el.classList.add('pulso');
    s.pausadoUsuario ? pausar(s) : reproducir(s);
  }

  function activar(i) {
    if (!abierto || i === activo || !slides[i]) return;
    const prev = slides[activo];
    if (prev) { pausar(prev); prev.el.classList.remove('activo'); if (prev.video) prev.video.currentTime = 0; }
    activo = i;
    const s = slides[i];
    // solo el actual y sus vecinos tienen el video cargado
    slides.forEach((x, k) => { if (Math.abs(k - i) <= 1) cargar(x); else if (Math.abs(k - i) > 2) descargar(x); });
    s.pausadoUsuario = false;
    s.el.classList.add('activo');
    reproducir(s);
    if (typeof registrarVista === 'function') registrarVista(s.item);
    contarComentarios(s); estadoSeguir(s);
    try { const u = new URL(location.href); u.searchParams.set('v', s.item._id); history.replaceState(history.state, '', u); } catch (_) {}
    if (i >= slides.length - 3) agregarRonda();
  }
  function ir(i) { const s = slides[Math.max(0, i)]; if (s) lista.scrollTo({ top: s.el.offsetTop, behavior: 'smooth' }); }

  /* ── Sonido ── */
  function setSonido(on) {
    sonido = on; try { localStorage.setItem('ugv_son', on ? '1' : '0'); } catch (_) {}
    $('.ugv-son ion-icon', raiz).setAttribute('name', on ? 'volume-high' : 'volume-mute');
    avisoSonido(false);
    const s = slides[activo]; if (!s) return;
    if (s.video) { s.video.muted = !on; if (on) s.video.play().catch(() => {}); }
    ytCmd(s, on ? 'unMute' : 'mute');
  }
  function avisoSonido(on) { const a = $('.ugv-avisoson', raiz); if (a) a.hidden = !on; }

  /* ── Acciones ── */
  const esFav = id => (typeof LS !== 'undefined' ? LS.getJSON('favoritos', []) : []).includes(id);
  const leGusta = id => !!window.UGUX?.meGusta?.(id);
  // ── Me gusta: reacción (corazón). Sin cuenta se guarda en el teléfono y se sube al entrar. ──
  function pintarLike(s) { const b = $('.ugv-like', s.el), on = leGusta(s.item._id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); $('b', b).textContent = nf(s.item.meGustaCount); }
  async function darLike(s) {
    const id = s.item._id, antes = leGusta(id), mismos = slides.filter(x => x.item._id === id);
    const delCatalogo = (typeof todosLosItems !== 'undefined' ? todosLosItems : []).find(x => x._id === id);
    const b = $('.ugv-like', s.el); b.classList.remove('salta'); void b.offsetWidth; b.classList.add('salta');
    if (!window.UGUX?.darMeGusta) return;
    const r = window.UGUX.darMeGusta(s.item, !antes);
    mismos.forEach(pintarLike);   // al instante; el servidor confirma el número
    const d = await r;
    [s.item, delCatalogo, ...mismos.map(x => x.item)].forEach(x => { if (x) x.meGustaCount = d.n; });
    mismos.forEach(pintarLike);
  }
  // ── Guardar: favoritos (vuelve a él desde Favoritos) ──
  function pintarGuardar(s) { const b = $('.ugv-guardar', s.el); if (!b) return; const on = esFav(s.item._id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); $('b', b).textContent = nf(s.item.likesCount); }
  async function guardar(s) {
    const id = s.item._id, antes = esFav(id), mismos = slides.filter(x => x.item._id === id);
    // al instante en pantalla; fav() (script.js) confirma con el servidor y actualiza el resto de la app
    mismos.forEach(x => { const b = $('.ugv-guardar', x.el); if (!b) return; b.classList.toggle('on', !antes); b.setAttribute('aria-pressed', !antes); $('b', b).textContent = nf((s.item.likesCount || 0) + (antes ? -1 : 1)); });
    const b = $('.ugv-guardar', s.el); if (b) { b.classList.remove('salta'); void b.offsetWidth; b.classList.add('salta'); }
    const delCatalogo = (typeof todosLosItems !== 'undefined' ? todosLosItems : []).find(x => x._id === id);
    if (typeof fav === 'function') { try { await fav(id); } catch (_) {} }
    const ahora = esFav(id);
    // fav() ya ajustó el contador si el video es el mismo objeto del catálogo; si no, se ajusta aquí
    if (ahora !== antes && delCatalogo !== s.item) s.item.likesCount = Math.max(0, (s.item.likesCount || 0) + (ahora ? 1 : -1));
    mismos.forEach(pintarGuardar);
  }
  function corazones(s, x, y) {
    for (let k = 0; k < 7; k++) {
      const h = document.createElement('i'); h.className = 'ugv-corazon' + (k ? ' chispa' : ''); if (!k) h.innerHTML = ICO.corazon + '<span></span>';
      h.style.left = x + 'px'; h.style.top = y + 'px';
      h.style.setProperty('--dx', ((Math.random() - .5) * 220).toFixed(0) + 'px'); h.style.setProperty('--dy', (-120 - Math.random() * 200).toFixed(0) + 'px');
      h.style.setProperty('--r', ((Math.random() - .5) * 60).toFixed(0) + 'deg'); h.style.animationDelay = (k * 40) + 'ms';
      if (k === 0) h.classList.add('grande');
      raiz.appendChild(h); setTimeout(() => h.remove(), 1400);
    }
  }
  async function estadoSeguir(s) {
    const autor = String(s.item.usuario || '').toLowerCase(), b = $('.ugv-seg', s.el);
    if (!b) return;
    if (!yo() || autor === yo().toLowerCase()) { b.hidden = !!yo(); return; }
    if (!siguiendo.has(autor)) {
      try { const r = await fetch(`${API}/usuarios/verifica-seguimiento/${encodeURIComponent(yo())}/${encodeURIComponent(autor)}`); siguiendo.set(autor, !!(await r.json()).estaSiguiendo); } catch (_) { siguiendo.set(autor, false); }
    }
    slides.filter(x => String(x.item.usuario || '').toLowerCase() === autor).forEach(x => { const bb = $('.ugv-seg', x.el); if (bb) { bb.classList.toggle('ok', siguiendo.get(autor)); bb.textContent = siguiendo.get(autor) ? 'Siguiendo' : 'Seguir'; } });
  }
  async function seguir(s) {
    if (!yo()) { if (typeof ugPedirSesion === 'function') ugPedirSesion('seguir a creadores'); return; }
    const autor = String(s.item.usuario || '').toLowerCase();
    try {
      const r = await fetch(`${API}/usuarios/toggle-seguir/${encodeURIComponent(yo())}/${encodeURIComponent(autor)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok()}` } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'No se pudo');
      siguiendo.set(autor, !!d.siguiendo); estadoSeguir(s);
      if (typeof toast === 'function') toast(d.siguiendo ? `✅ Sigues a @${autor}` : `Dejaste de seguir a @${autor}`);
    } catch (e) { if (typeof toast === 'function') toast('❌ ' + e.message); }
  }
  const enlace = s => `${location.origin}${location.pathname}?id=${encodeURIComponent(s.item._id)}`;
  async function copiarEnlace(s) { const url = enlace(s); try { await navigator.clipboard.writeText(url); if (typeof toast === 'function') toast('🔗 Enlace copiado'); } catch (_) { prompt('Copia el enlace:', url); } }
  async function compartir(s) {
    const url = enlace(s);
    try { if (navigator.share) { await navigator.share({ title: s.item.title, text: `Mira este video de @${s.item.usuario} en Lurveta`, url }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); if (typeof toast === 'function') toast('🔗 Enlace copiado'); } catch (_) { prompt('Copia el enlace:', url); }
  }
  function accion(e, s) {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    e.stopPropagation();
    if (a === 'like') darLike(s);
    else if (a === 'guardar') guardar(s);
    else if (a === 'com') comentarios(true);
    else if (a === 'compartir') compartir(s);
    else if (a === 'seguir') seguir(s);
    else if (a === 'mas') menu(true);
    else if (a === 'perfil') { cerrar(); location.href = `./perfil-publico.html?usuario=${encodeURIComponent(s.item.usuario)}`; }
    else if (a === 'destacada') {
      const id = s.item.featuredItemId, it = (typeof todosLosItems !== 'undefined' ? todosLosItems : []).find(x => x._id === id);
      cerrar();
      if (it && typeof openDetail === 'function') setTimeout(() => openDetail(it), 350);
      else location.href = `/?id=${encodeURIComponent(id)}`;
    }
  }

  /* ── Menú «más»: lo menos frecuente, fuera de la pantalla principal ── */
  function menu(on) {
    raiz.classList.toggle('menu-on', on); $('.ugv-menu', raiz).setAttribute('aria-hidden', !on);
    if (!on) { $('.ugv-btn-mas', slides[activo]?.el || raiz)?.focus?.({ preventScroll: true }); return; }
    const s = slides[activo]; if (!s) return;
    const autor = String(s.item.usuario || ''), sigo = siguiendo.get(autor.toLowerCase()), propio = !!yo() && autor.toLowerCase() === yo().toLowerCase();
    const op = (m, ic, t) => `<button type="button" role="menuitem" data-m="${m}"><ion-icon name="${ic}"></ion-icon><span>${t}</span></button>`;
    $('.ugv-menu-hoja', raiz).innerHTML = `<i class="ugv-agarre" aria-hidden="true"></i>
      <div class="ugv-menu-t"><b>${esc(s.item.title || 'Video')}</b><small>@${esc(autor)}</small></div>
      ${op('perfil', 'person-circle-outline', `Ver el perfil de @${esc(autor)}`)}
      ${propio ? '' : op('seguir', sigo ? 'person-remove-outline' : 'person-add-outline', sigo ? `Dejar de seguir a @${esc(autor)}` : `Seguir a @${esc(autor)}`)}
      ${s.item.featuredItemId ? op('destacada', 'cloud-download-outline', 'Obtener la publicación destacada') : ''}
      ${op('copiar', 'link-outline', 'Copiar enlace')}
      ${op('sonido', sonido ? 'volume-mute-outline' : 'volume-high-outline', sonido ? 'Silenciar' : 'Activar el sonido')}`;
    setTimeout(() => $('.ugv-menu-hoja [data-m]', raiz)?.focus({ preventScroll: true }), 60);
  }
  function opcionMenu(m) {
    const s = slides[activo]; if (!s) return;
    menu(false);
    if (m === 'copiar') copiarEnlace(s);
    else if (m === 'sonido') setSonido(!sonido);
    else accion({ target: { closest: () => ({ dataset: { a: m } }) }, stopPropagation() {} }, s);
  }

  /* ── Comentarios ── */
  async function contarComentarios(s) {
    if (s.ncom != null) return;
    try { const r = await fetch(`${API}/comentarios/${s.item._id}`); const d = await r.json(); s.coms = Array.isArray(d) ? d : []; s.ncom = s.coms.length; } catch (_) { s.ncom = 0; s.coms = []; }
    $('.ugv-ncom', s.el).textContent = nf(s.ncom);
  }
  function pintarComentarios(s) {
    const L = $('.ugv-com-lista', raiz);
    $('.ugv-com-n', raiz).textContent = s.ncom ? nf(s.ncom) : '';
    L.innerHTML = !s.coms?.length ? '<div class="ugv-com-vacio"><ion-icon name="chatbubbles-outline"></ion-icon>Sé el primero en comentar</div>'
      : s.coms.map((c, k) => `<div class="ugv-c" style="--k:${Math.min(k, 10)}"><span class="ugv-c-av" data-av="${esc(c.usuario || '')}">${esc(String(c.usuario || '?')[0].toUpperCase())}</span><div><b>@${esc(c.usuario)}</b><p>${esc(c.texto)}</p>${c.fecha && typeof timeAgo === 'function' ? `<small>${esc(timeAgo(c.fecha))}</small>` : ''}</div></div>`).join('');
  }
  async function comentarios(on) {
    raiz.classList.toggle('com-on', on); $('.ugv-com', raiz).setAttribute('aria-hidden', !on);
    if (!on) return;
    if (matchMedia('(min-width: 900px)').matches) setTimeout(() => $('.ugv-com-in input', raiz)?.focus({ preventScroll: true }), 300);
    const s = slides[activo]; if (!s) return;
    s.ncom = null; await contarComentarios(s); pintarComentarios(s);
  }
  async function comentar() {
    const s = slides[activo], inp = $('.ugv-com-in input', raiz), texto = inp.value.trim();
    if (!s || !texto) return;
    if (!yo()) { if (typeof ugPedirSesion === 'function') ugPedirSesion('comentar'); return; }
    try {
      const r = await fetch(`${API}/comentarios`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok()}` }, body: JSON.stringify({ itemId: s.item._id, texto }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'No se pudo publicar');
      inp.value = ''; s.ncom = null; await contarComentarios(s); pintarComentarios(s);
    } catch (e) { if (typeof toast === 'function') toast('❌ ' + e.message); }
  }

  /* ── Barra de progreso arrastrable ── */
  function progreso(s) {
    const bar = $('.ugv-prog', s.el);
    const riel = $('.ugv-prog-riel', s.el);
    const mover = e => { const v = s.video; if (!v || !v.duration) return; const r = riel.getBoundingClientRect(); v.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * v.duration; };
    bar.addEventListener('pointerdown', e => { e.stopPropagation(); bar.setPointerCapture(e.pointerId); bar.classList.add('arrastre'); mover(e); });
    bar.addEventListener('pointermove', e => { if (bar.classList.contains('arrastre')) mover(e); });
    bar.addEventListener('pointerup', e => { e.stopPropagation(); bar.classList.remove('arrastre'); });
  }

  /* ── Abrir / cerrar ── */
  async function abrir(inicioId) {
    montar();
    if (desdeUrl) { desdeUrl = false; volverAfuera = !!window.LurvetaRetorno?.tieneOrigen(); }
    if (!abierto) { try { history.pushState({ ugv: 1 }, ''); } catch (_) {} }
    abierto = true;
    const version = ++versionApertura;
    try { sonido = localStorage.getItem('ugv_son') !== '0'; } catch (_) {}
    $('.ugv-son ion-icon', raiz).setAttribute('name', sonido ? 'volume-high' : 'volume-mute');
    musicaSonaba = !!window.UGMusica?.sonando; if (musicaSonaba) window.UGMusica.pausar(.5);
    document.documentElement.classList.add('ugv-abierto');
    raiz.classList.add('on');
    if (!base.length) lista.innerHTML = '<div class="ugv-carga"><span></span>Cargando videos…</div>';
    const nueva = await cargarVideos();
    if (!abierto || version !== versionApertura) return;
    base = nueva; reiniciar(inicioId || ultimoVideo);
  }
  function reiniciar(inicioId) {
    slides.forEach(s => { io.unobserve(s.el); descargar(s); });
    slides = []; rondaPendiente = []; activo = -1; lista.innerHTML = '';
    if (!base.length) { lista.innerHTML = '<div class="ugv-carga">Todavía no hay videos. ¡Sube el primero desde tu perfil!</div>'; return; }
    const ini = inicioId && base.find(i => i._id === inicioId);
    if (ini) crearSlide(ini);
    agregarRonda();
    if (ini && slides[1]?.item._id === ini._id) { io.unobserve(slides[1].el); slides[1].el.remove(); slides.splice(1, 1); slides.forEach((s, k) => s.el.dataset.i = k); }
    lista.scrollTop = 0;
    requestAnimationFrame(() => activar(0));
  }
  function cerrar(desdeAtras) {
    if (!abierto) return;
    ultimoVideo = slides[activo]?.item?._id || ultimoVideo;
    abierto = false; ++versionApertura;
    slides.forEach(pausar);
    raiz.classList.remove('on', 'com-on', 'menu-on');
    document.documentElement.classList.remove('ugv-abierto');
    if (musicaSonaba) window.UGMusica?.play();
    // Se llegó al feed desde otra página (un perfil, Live…): se vuelve allí sin pasar por la biblioteca
    if (volverAfuera) { volverAfuera = false; window.LurvetaRetorno.volver({ pasos: !desdeAtras && history.state?.ugv ? 1 : 0 }); return; }
    if (!desdeAtras && history.state?.ugv) { try { history.back(); } catch (_) {} }
    else if (!desdeAtras) { try { const u = new URL(location.href); u.searchParams.delete('v'); history.replaceState(history.state, '', u); } catch (_) {} }
    setTimeout(() => { if (!abierto) { slides.forEach(descargar); } }, 400);
  }
  window.UGVideos = { abrir, cerrar };

  /* ── Puntos de entrada ── */
  document.addEventListener('click', e => {
    const chip = e.target.closest('#category-row .chip[data-cat="Video"]');
    if (chip) setTimeout(() => abrir(), 60);
  }, true);
  // Abrir un video (detalle o modo teatro) → el feed, empezando por ese video
  const envolver = nombre => { const f = window[nombre]; if (typeof f !== 'function') return; window[nombre] = function (it) { if (it && it.category === 'Video' && it.link) return abrir(it._id); return f.apply(this, arguments); }; };
  envolver('openDetail'); envolver('openTheater');
  // Enlace directo ?v=<id>
  const v = new URLSearchParams(location.search).get('v');
  if (v && /^[a-f\d]{24}$/i.test(v)) addEventListener('load', () => setTimeout(() => abrir(v), 900));
})();
