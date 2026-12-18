/* Rediseño Liquid Glass · biblioteca principal y ficha (prototipo aprobado).
 * Cabecera flotante, banner cinematográfico, categorías, Destacados, Nuevos lanzamientos, Recomendados para ti,
 * Catálogo general, física de tarjetas y continuidad cinética tarjeta ↔ ficha. Capa autocontenida: si este archivo
 * no carga, la biblioteca sigue pintando las filas anteriores (render() y UGUX.filas comprueban window.R2).
 * La ficha conserva sus funciones (descarga por la página puente, favoritos, reseñas, comentarios, Nexa, reportes):
 * aquí solo se reorganiza su presentación y se añaden la portada, la barra superior y la barra «Obtener». */
(function () {
  'use strict';
  const d = document, html = d.documentElement, $ = (s, r = d) => r.querySelector(s);
  // Parámetros de movimiento, en un solo sitio (ms). Los tiempos de CSS salen de aquí como variables.
  const M = { tilt: 200, press: 100, release: 320, spin: 580, abrir: 620, cerrar: 460, grados: 10 };
  const DESTINOS = { portada: ['#r2-ds-hero', '#ds-icono', '.sheet-media'], titulo: '#ds-title' };
  const ARTE = ['/public/portada/r2-arte-1.svg', '/public/portada/r2-arte-2.svg', '/public/portada/r2-arte-3.svg', '/public/portada/r2-arte-4.svg'];
  const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Tamaño de la ventana en caché: leer innerWidth con cambios pendientes fuerza una maquetación completa
  let VW = innerWidth, VH = innerHeight;
  addEventListener('resize', () => { VW = innerWidth; VH = innerHeight; }, { passive: true });
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = (tag, cls, htmlStr) => { const e = d.createElement(tag); if (cls) e.className = cls; if (htmlStr != null) e.innerHTML = htmlStr; return e; };
  const items = () => (typeof todosLosItems !== 'undefined' ? todosLosItems : []);
  const item = id => items().find(i => i._id === id) || (typeof filteredItems !== 'undefined' ? filteredItems.find(i => i._id === id) : null);
  const nota = r => (r && r.n ? Number(r.promedio).toFixed(1).replace('.', ',') : '');
  const cuenta = n => (typeof fmt === 'function' ? fmt(n) : String(n));

  // Valoración bayesiana: pocas reseñas no superan a muchas reseñas casi igual de buenas
  const valor = i => { const r = i.resenas; return r && r.n ? ((+r.promedio || 0) * r.n + 3.5 * 5) / (r.n + 5) : 0; };
  const ORDEN = { valoracion: i => valor(i) * 1e9 + (i.descargasEfectivas || 0), semana: i => i.descargasSemana || 0, descargas: i => i.descargasEfectivas || 0, nuevo: i => +new Date(i.createdAt || 0) };
  const R2 = window.R2 = {
    M, explora: false, orden: '',
    ordenar: l => ORDEN[R2.orden] ? [...l].sort((a, b) => ORDEN[R2.orden](b) - ORDEN[R2.orden](a)) : l,
    nombreCat: c => c === 'Recursos' ? 'Recursos' : '',
    destacados: lista => [...lista].filter(i => i.resenas && i.resenas.n).sort((a, b) => ORDEN.valoracion(b) - ORDEN.valoracion(a)),
    seccion, explorar, inicio, catalogoCabecera,
  };

  // ── Tarjetas ────────────────────────────────────────────────────────────────────────────────
  // Portadas responsivas: escalera de anchos común (las mismas variantes sirven a tarjetas, catálogo y ficha, así una
  // imagen ya descargada se reutiliza) y «sizes» con el ancho real de cada tarjeta. Solo las primeras visibles van con prioridad.
  const ESCALERA = [320, 480, 640, 800, 1000, 1280];
  const SIZES = { dest: '(min-width: 900px) 600px, min(520px, calc(100vw - 56px))', nuevo: '(min-width: 900px) 20vw, 128px', rec: '(min-width: 900px) 50vw, calc(100vw - 40px)' };
  const img = (src, tipo, cls, pronto) => {
    const ss = src && typeof cldSrcset === 'function' ? cldSrcset(src, ESCALERA, SIZES[tipo]) : '';
    return `<img class="${cls}" src="${esc(src ? cldOpt(src, 'c_limit,w_640,q_auto,f_auto') : window.UG_PH)}"${ss} alt="" draggable="false" ${pronto ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" onerror="this.onerror=null;this.removeAttribute('srcset');this.src=window.UG_PH">`;
  };
  const estrella = '<svg class="r2-star" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 5.9 20.5l1.2-6.5L2.3 9.4l6.6-.9z"/></svg>';
  function tarjeta(it, tipo, pronto) {
    const esFav = typeof favIds !== 'undefined' && favIds.includes(it._id);
    const video = /\.(mp4|webm|mov)(\?|$)/i.test(it.image || ''), portada = video ? '' : it.image;
    const r = it.resenas, cat = catLabel(it.category), autor = `@${it.usuario || 'Cloud'}`;
    const val = r && r.n ? `<p class="r2-val">${estrella}<b>${nota(r)}</b><span>(${esc(cuenta(r.n))})</span></p>` : '';
    const a = el('article', 'r2-card r2-card-' + tipo);
    a.dataset.id = it._id; a.tabIndex = 0;
    a.setAttribute('aria-label', `${it.title || 'Publicación'}, ${cat}${r && r.n ? `, ${nota(r)} de 5` : ''}`);
    const corazon = `<button type="button" class="tile-fav-quick${esFav ? ' active' : ''}" data-id="${esc(it._id)}" aria-label="${esFav ? 'Quitar de favoritos' : 'Añadir a favoritos'}"><ion-icon name="${esFav ? 'heart' : 'heart-outline'}"></ion-icon></button>`;
    if (tipo === 'dest') a.innerHTML = `<div class="r2-cover">${img(portada, tipo, 'r2-cover-img', pronto)}</div><i class="r2-velo" aria-hidden="true"></i>
      <div class="r2-info"><b class="r2-t">${esc(it.title || 'Sin título')}</b><small>${esc(cat)} · ${esc(autor)}</small>${val || '<p class="r2-val r2-sin">Sin reseñas aún</p>'}</div>
      ${corazon}<span class="r2-abrir" aria-hidden="true"><ion-icon name="chevron-forward"></ion-icon></span>`;
    else if (tipo === 'rec') a.innerHTML = `<div class="r2-cover">${img(portada, tipo, 'r2-cover-img')}</div><i class="r2-velo" aria-hidden="true"></i>
      <div class="r2-info"><span class="r2-porque">${esc(R2.porque || cat)}</span><b class="r2-t">${esc(it.title || 'Sin título')}</b><small>${esc(cat)} · ${esc(autor)}</small>${val}</div>`;
    else a.innerHTML = `<div class="r2-cover">${img(portada, tipo, 'r2-cover-img', pronto)}</div><i class="r2-velo" aria-hidden="true"></i>
      <div class="r2-info"><b class="r2-t">${esc(it.title || 'Sin título')}</b><small>${esc(cat)}</small></div>`;
    // El ajuste del carrusel (scroll-snap) va en la envoltura: así comprimir o inclinar la tarjeta no lo descoloca
    const li = el('div', 'r2-item'); li.setAttribute('role', 'listitem'); li.appendChild(a);
    return li;
  }
  const cabecera = (icono, titulo, sub, orden) => `<span class="r2-sec-ico" aria-hidden="true"><ion-icon name="${icono}"></ion-icon></span>
    <div class="r2-sec-t"><h2>${esc(titulo)}</h2><small>${esc(sub || '')}</small></div>
    ${orden ? `<button type="button" class="r2-vertodo" data-orden="${orden}" aria-label="Ver todo: ${esc(titulo)}"><ion-icon name="chevron-forward" aria-hidden="true"></ion-icon></button>` : ''}`;
  function seccion({ id, icono, titulo, sub, items: lista, tipo, orden, min = 3 }) {
    if (!lista || lista.length < min) return null;
    const s = el('section', 'r2-sec r2-sec-' + id);
    s.setAttribute('aria-label', titulo);
    s.innerHTML = `<div class="r2-sec-h">${cabecera(icono, titulo, sub, orden)}</div><div class="r2-track" role="list"></div>`;
    const track = $('.r2-track', s);
    lista.forEach((it, i) => track.appendChild(tarjeta(it, tipo, tipo === 'dest' && i < 2)));
    if (tipo === 'dest' && lista.length > 1) {   // indicadores del carrusel: reflejan y mueven la posición real
      const pts = el('div', 'r2-puntos r2-puntos-dest'); pts.setAttribute('role', 'group'); pts.setAttribute('aria-label', 'Destacados');
      lista.forEach((it, i) => { const b = el('button', 'r2-punto' + (i ? '' : ' on')); b.type = 'button'; b.setAttribute('aria-label', `Destacado ${i + 1} de ${lista.length}`); b.addEventListener('click', () => { const c = track.children[i]; if (c) track.scrollTo({ left: c.offsetLeft - track.offsetLeft - parseFloat(getComputedStyle(track).scrollPaddingLeft || 0), behavior: quieto() ? 'auto' : 'smooth' }); }); pts.appendChild(b); });
      let raf = 0;
      track.addEventListener('scroll', () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; const c = track.children[0]; if (!c) return; const i = Math.max(0, Math.min(lista.length - 1, Math.round(track.scrollLeft / (c.offsetWidth + 12)))); pts.querySelectorAll('.r2-punto').forEach((b, k) => b.classList.toggle('on', k === i)); }); }, { passive: true });
      s.appendChild(pts);
    }
    return s;
  }
  /** Cabecera del catálogo general (render() la pide al empezar la cuadrícula de la portada). */
  function catalogoCabecera(n, personal) {
    const c = typeof activeCategory !== 'undefined' ? activeCategory : '';
    const sub = c ? `Mostrando ${R2.nombreCat(c) || catLabel(c)} · ${cuenta(n)} publicaciones` : personal ? 'Nexa lo ordena según tus gustos' : 'Explora todo el contenido de Lurveta';
    const sh = el('div', 'section-header r2-sec-h r2-cat-h', cabecera('layers', 'Catálogo general', sub, ''));
    $('h2', sh).classList.add('section-title'); $('small', sh).classList.add('section-count');
    return sh;
  }

  // ── Modos Inicio / Explorar y categorías ───────────────────────────────────────────────────────
  function pintar() {
    const q = $('#buscador'); if (q) q.value = '';
    const c = typeof activeCategory !== 'undefined' ? activeCategory : '';
    filteredItems = c ? items().filter(i => ugEnCat(i)) : items().filter(i => i.category !== 'Video');
    d.querySelectorAll('#category-row .chip').forEach(x => x.classList.toggle('active', (x.dataset.cat || '') === c));
    marcar();
    render(filteredItems);
  }
  const marcar = () => d.querySelectorAll('#r2-cats .r2-cat').forEach(x => { const on = !R2.explora && x.dataset.cat === activeCategory; x.classList.toggle('active', on); x.setAttribute('aria-pressed', on); });
  function modo(explora, orden = '', cat = '') {
    R2.explora = explora; R2.orden = orden; activeCategory = cat;
    d.body.classList.toggle('r2-explora', explora);
    if ((d.body.dataset.tab || 'main') !== 'main') switchTab('main');
    pintar();
    scrollTo({ top: 0, behavior: quieto() ? 'auto' : 'smooth' });
  }
  function explorar(orden = '', cat = '') { modo(true, orden, cat); }
  function inicio() { modo(false); }

  // ── Cabecera, banner y categorías ──────────────────────────────────────────────────────────
  function montar() {
    const header = $('#app-header'), main = $('#main-view'), fila = $('#category-row');
    if (!header || !main) return;
    d.body.classList.add('r2');
    for (const [k, v] of Object.entries(M)) if (k !== 'grados') html.style.setProperty('--r2-' + k, v + 'ms');

    const av = el('button', 'r2-avatar', '<span class="r2-av-letra" aria-hidden="true"></span>');
    av.type = 'button'; av.id = 'r2-avatar'; av.setAttribute('aria-label', 'Mi perfil');
    av.addEventListener('click', () => switchTab('profile'));
    header.appendChild(av);
    try { const u = localStorage.getItem('token') && localStorage.getItem('user_admin'); $('.r2-av-letra', av).textContent = u ? u[0].toUpperCase() : ''; av.classList.toggle('r2-av-sesion', !!u); } catch (_) {}
    // «user_avatar» se borra al cerrar sesión (10-ajustes-sesion.js): sirve para pintarlo sin esperar a abrir el perfil
    const ponerAvatar = (url, guardar = true) => {
      av.querySelector('img')?.remove();
      if (guardar) try { url ? localStorage.setItem('user_avatar', url) : localStorage.removeItem('user_avatar'); } catch (_) {}
      if (!url) return;
      const i = new Image(); i.alt = ''; i.onerror = () => i.remove(); i.src = cldOpt(url, 'c_fill,w_96,h_96,q_auto,f_auto'); av.appendChild(i);
    };
    if (typeof window.pfMostrarAvatar === 'function') { const o = window.pfMostrarAvatar; window.pfMostrarAvatar = function (u) { ponerAvatar(u); return o.apply(this, arguments); }; }
    try { if (localStorage.getItem('token') && /^https:\/\//.test(localStorage.getItem('user_avatar') || '')) ponerAvatar(localStorage.getItem('user_avatar'), false); } catch (_) {}

    const banner = $('#r2-banner'), cats = $('#r2-cats');   // van en el HTML: insertarlos aquí desplazaba el contenido ya pintado (CLS)
    if (!banner || !cats) return;
    const viejo = $('.lv-home-intro'), modoBtn = $('#ug-modo-btn');
    if (modoBtn) banner.appendChild(modoBtn);   // el interruptor claro/oscuro vivía en la intro anterior
    viejo?.remove();

    // Portadas del banner: ilustraciones de la plataforma (no promociones); los indicadores las cambian
    const arte = $('#r2-arte-img'), puntos = banner.querySelectorAll('.r2-puntos .r2-punto');
    puntos.forEach((b, i) => b.addEventListener('click', () => {
      if (!arte || b.classList.contains('on')) return;
      puntos.forEach((x, k) => { x.classList.toggle('on', k === i); x.setAttribute('aria-pressed', k === i); });
      const cambiar = () => { arte.src = ARTE[i]; };
      if (quieto() || !arte.animate) return cambiar();
      arte.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out' }).finished.then(() => { cambiar(); arte.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }); });
    }));

    $('#r2-explorar-ahora').addEventListener('click', () => explorar());
    cats.addEventListener('click', e => {
      const b = e.target.closest('.r2-cat'); if (!b) return;
      activeCategory = activeCategory === b.dataset.cat ? '' : b.dataset.cat; R2.orden = '';
      const y = scrollY; pintar(); scrollTo(0, y);   // se actualiza en el sitio, sin saltos
    });
    fila?.addEventListener('click', e => { if (e.target.closest('.chip')) R2.orden = ''; }, true);
    fila?.addEventListener('click', marcar);   // el buscador universal filtra pulsando estos chips: las categorías de la portada lo reflejan

    const nav = $('#bottom-nav');
    $('[data-tab="main"]', nav)?.addEventListener('click', () => { if (R2.explora || activeCategory) inicio(); });

    $('#output')?.addEventListener('click', alPulsar);
    $('#output')?.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList?.contains('r2-card')) { e.preventDefault(); origen = { el: e.target, t: performance.now() }; const it = item(e.target.dataset.id); if (it) window.openDetail(it); }
    });
    fisica(); continuidad(); ficha();
  }
  function alPulsar(e) {
    const ver = e.target.closest('.r2-vertodo'); if (ver) return explorar(ver.dataset.orden, activeCategory);
    const c = e.target.closest('.r2-card'); if (!c) return;
    const it = item(c.dataset.id); if (!it) return;
    if (e.target.closest('.tile-fav-quick')) { e.stopPropagation(); return fav(it._id); }
    window.openDetail(it);
  }

  // ── Física: inclinación (solo con puntero que flota), compresión, rebote y giro de favorito ──────────
  const TARJETAS = '.r2-card, #output .game-tile';
  function fisica() {
    const out = $('#output'); if (!out) return;
    const flota = matchMedia('(hover: hover) and (pointer: fine)');
    const SEL = TARJETAS + ', .r2-cat';
    let pres = null, raf = 0, pista = null, en = [0, 0];
    const soltar = rebote => {
      if (!pres) return; const c = pres; pres = null;
      c.classList.remove('r2-press');
      if (rebote && !quieto()) { c.classList.add('r2-release'); c.addEventListener('animationend', () => c.classList.remove('r2-release'), { once: true }); }
    };
    d.addEventListener('pointerdown', e => {
      const c = e.target.closest?.(SEL); if (!c || e.button > 0 || e.target.closest('button:not(.r2-cat), a')) return;
      soltar(false); pres = c; c.classList.remove('r2-release'); c.classList.add('r2-press');
      pista = c.closest('.r2-track'); en = [scrollY, pista ? pista.scrollLeft : 0];
    }, { passive: true });
    d.addEventListener('pointerup', () => soltar(true), { passive: true });
    d.addEventListener('pointercancel', () => soltar(false), { passive: true });   // el gesto pasó a ser desplazamiento
    // Solo un desplazamiento real cancela la pulsación (el ajuste de 1–2 px del carrusel al comprimirse no cuenta)
    d.addEventListener('scroll', () => { if (pres && (Math.abs(scrollY - en[0]) > 6 || Math.abs((pista ? pista.scrollLeft : 0) - en[1]) > 6)) soltar(false); }, { passive: true, capture: true });
    out.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || !flota.matches || quieto()) return;
      const c = e.target.closest(TARJETAS); if (!c || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0; const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        c.style.setProperty('--ry', (x * M.grados).toFixed(2) + 'deg'); c.style.setProperty('--rx', (-y * M.grados * .8).toFixed(2) + 'deg');
        c.style.setProperty('--bx', ((x + .5) * 100).toFixed(0) + '%'); c.style.setProperty('--by', ((y + .5) * 100).toFixed(0) + '%');
        c.classList.add('r2-tilt');
      });
    }, { passive: true });
    out.addEventListener('pointerout', e => {
      const c = e.target.closest?.(TARJETAS); if (!c || c.contains(e.relatedTarget)) return;
      c.classList.remove('r2-tilt'); c.style.removeProperty('--rx'); c.style.removeProperty('--ry');
    }, { passive: true });
    // Giro 360° de la tarjeta completa: solo cuando el servidor confirmó que se guardó (fav() emite ug:fav con el resultado real)
    window.addEventListener('ug:fav', e => {
      const { id, on, error } = e.detail || {}; if (!on || error || quieto()) return;
      const sheet = $('#detail-sheet');
      requestAnimationFrame(() => {
        const objetivos = sheet?.classList.contains('open') && sheet.dataset.r2Id === id ? [$('#ds-icono', sheet)]
          : [...d.querySelectorAll(`#output :is(.r2-card, .game-tile)[data-id="${CSS.escape(id)}"]`)];
        objetivos.forEach(c => c && c.animate && c.animate([{ transform: 'perspective(900px) rotateY(0deg) scale(1)' }, { transform: 'perspective(900px) rotateY(180deg) scale(.94)', offset: .5 }, { transform: 'perspective(900px) rotateY(360deg) scale(1)' }], { duration: M.spin, easing: 'cubic-bezier(.45,.05,.25,1)' }));
      });
    });
  }

  // ── Continuidad cinética tarjeta ↔ ficha (FLIP + Web Animations; sin ellas, la apertura de siempre) ──
  // Fase 1, en el mismo toque: una sola tanda de lecturas de la tarjeta (sin tocar la ficha) y arrancan los clones de
  //   portada y título; solo animan transform y opacity, así el compositor los mueve aunque el hilo principal esté ocupado.
  // Fase 2, tras ese primer fotograma: se rellena la ficha (openDetail de siempre) y su recorte arranca sincronizado con
  //   los clones; en el fotograma siguiente se miden los destinos reales y, si difieren de lo previsto, se corrigen.
  // Fase 3, al terminar: reseñas, comentarios, reproductores y consultas (R2.trasApertura), cada uno en su propia tarea.
  let origen = null;
  const cola = []; let enTransicion = false, colaT = 0, seguro = 0;
  function vaciar() {
    clearTimeout(colaT);
    const paso = () => { const fn = cola.shift(); if (fn) fn(); if (cola.length) colaT = setTimeout(paso, 0); };
    if (cola.length) colaT = setTimeout(paso, 0);
  }
  R2.trasApertura = fn => { cola.push(fn); if (!enTransicion) vaciar(); };
  const transicion = on => {
    enTransicion = on; clearTimeout(seguro);
    if (on) seguro = setTimeout(() => transicion(false), M.abrir + 400);   // nunca se queda esperando
    else vaciar();
  };
  // Lámina de la ficha según el CSS (lurveta-r2.css: pantalla completa; ≥900 px, centrada y sobre el menú inferior)
  const previstaHoja = () => {
    const W = VW, H = VH;
    if (W >= 900) { const w = Math.min(1080, W - 96); return { left: (W - w) / 2, top: 24, width: w, height: H - 136, right: (W + w) / 2, bottom: H - 112, r: 32 }; }
    return { left: 0, top: 0, width: W, height: H, right: W, bottom: H, r: 0 };
  };
  const previstaPortada = s => ({ left: s.left, top: s.top, width: s.width, height: VW >= 900 ? 430 : 400 });
  const previstoTitulo = s => {
    const ancho = VW >= 900, heroH = ancho ? 430 : 400, ico = ancho ? 124 : 104;
    const col = ancho ? Math.min(760, s.width - 80) : s.width - 40, izq = s.left + (s.width - col) / 2;
    return { left: izq + ico + 18, top: s.top + heroH - 130 + 10, fs: ancho ? 40 : 30 };
  };
  function continuidad() {
    const sheet = $('#detail-sheet'); if (!sheet || typeof window.openDetail !== 'function') return;
    const abrirOrig = window.openDetail, cerrarOrig = window.closeDetail;
    let activa = null, medidas = null, vivos = [], abriendo = false, enCierre = false, pendiente = null;
    addEventListener('resize', () => { medidas = null; }, { passive: true });   // otras medidas: se vuelve a medir al cerrar
    const puede = () => typeof sheet.animate === 'function' && !quieto() && 'clipPath' in sheet.style;
    const visible = c => { if (!c || !c.isConnected) return false; const r = c.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < VH && r.right > 0 && r.left < VW; };
    // Cualquier interrupción devuelve la tarjeta de origen y retira clones y animaciones
    const limpiar = () => { vivos.forEach(x => x.cancel ? x.cancel() : x.remove()); vivos = []; sheet.style.transition = ''; abriendo = false; sheet.classList.remove('r2-entrando', 'r2-saliendo'); d.querySelectorAll('.r2-origen').forEach(c => c.classList.remove('r2-origen')); };
    d.addEventListener('click', e => { const c = e.target.closest?.('#output [data-id]'); if (c) origen = { el: c.closest('.r2-card, .game-tile') || c, t: performance.now() }; }, true);
    const partes = c => ({ portada: c.querySelector('.r2-cover, .thumb-wrap') || c, titulo: c.querySelector('.r2-t, .tile-title') });
    const caja = r => ({ left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom });
    // Lectura única de la tarjeta: su caja sin la escala en curso (compresión, rebote o inclinación) y esa escala real
    function leerTarjeta(c) {
      const cs = getComputedStyle(c), b = c.getBoundingClientRect(), w = c.offsetWidth, h = c.offsetHeight;
      const tr = cs.transform && cs.transform !== 'none' ? new DOMMatrixReadOnly(cs.transform) : null;
      const kReal = tr ? Math.max(.8, Math.min(1.1, Math.hypot(tr.m11, tr.m12) || 1)) : 1;
      // Un toque es siempre una pulsación: si la tarjeta aún no había empezado a comprimirse, el clon sale ya casi
      // comprimido (a 1,5 px por lado del tamaño de la pulsación), como en el diseño aprobado
      const k = Math.min(kReal, .965);
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      const sin = r => ({ left: cx + (r.left - cx) / kReal, top: cy + (r.top - cy) / kReal, width: r.width / kReal, height: r.height / kReal });
      const p = partes(c), im = p.portada.querySelector('img');
      const cR = { left: cx - w / 2, top: cy - h / 2, width: w, height: h }; cR.right = cR.left + w; cR.bottom = cR.top + h;
      return { c, k, cR, cx, cy, rad: parseFloat(cs.borderTopLeftRadius) || 22,
        pR: p.portada === c ? cR : sin(p.portada.getBoundingClientRect()), pRad: getComputedStyle(p.portada).borderRadius, src: im?.currentSrc || im?.src || '', nw: im?.complete ? im.naturalWidth : 0,
        tR: p.titulo ? sin(p.titulo.getBoundingClientRect()) : null, tFont: p.titulo ? getComputedStyle(p.titulo).font : '', tTxt: p.titulo?.textContent || '' };
    }
    const recorte = (s, c, k = 1, rad = 22) => {   // la ficha recortada al rectángulo de la tarjeta (k: compresión/rebote)
      const w = c.width * k, h = c.height * k, l = c.left + (c.width - w) / 2, t = c.top + (c.height - h) / 2;
      return `inset(${Math.max(0, t - s.top)}px ${Math.max(0, s.right - l - w)}px ${Math.max(0, s.bottom - t - h)}px ${Math.max(0, l - s.left)}px round ${rad}px)`;
    };
    const alrededor = (r, cx, cy, k) => `translate(${((1 - k) * (cx - r.left)).toFixed(2)}px,${((1 - k) * (cy - r.top)).toFixed(2)}px) scale(${k})`;   // escala respecto al centro de la tarjeta
    const hacia = (a, b, uni) => `translate(${b.left - a.left}px,${b.top - a.top}px) scale(${uni ? b.height / a.height : b.width / a.width},${b.height / a.height})`;   // uni: el texto no se deforma
    // Compresión de la pulsación (.r2-press): se parte de la escala real de la tarjeta y, si un toque muy rápido no
    // llegó a comprimirla, la compresión se completa en la propia trayectoria antes del rebote
    const PRESION = .955;
    const EASE_A = 'cubic-bezier(.22,1.16,.36,1)', EASE_C = 'cubic-bezier(.4,0,.2,1)';
    // Fotogramas clave (una sola trayectoria: contacto → rebote → expansión; al cerrar, la inversa)
    const kfHoja = (abrir, s, m) => {
      const base = { opacity: 1, transform: 'none', visibility: 'visible' }, lleno = `inset(0px 0px 0px 0px round ${s.r}px)`;
      return abrir
        ? [{ ...base, clipPath: recorte(s, m.cR, m.k, m.rad), easing: 'cubic-bezier(.3,0,.4,1)' }, ...(m.k > PRESION + .005 ? [{ ...base, offset: .05, clipPath: recorte(s, m.cR, PRESION, m.rad), easing: 'cubic-bezier(.3,0,.4,1)' }] : []), { ...base, offset: .16, clipPath: recorte(s, m.cR, 1.03, m.rad), easing: EASE_A }, { ...base, clipPath: lleno }]
        : [{ ...base, pointerEvents: 'none', clipPath: lleno, easing: EASE_C }, { ...base, pointerEvents: 'none', offset: .86, clipPath: recorte(s, m.cR, 1.015, m.rad), easing: 'ease-out' }, { ...base, pointerEvents: 'none', opacity: 0, clipPath: recorte(s, m.cR, 1, m.rad) }];
    };
    const kfClon = (abrir, o, dst, m, uni) => abrir
      ? [{ transform: alrededor(o, m.cx, m.cy, m.k), opacity: 1 }, ...(m.k > PRESION + .005 ? [{ offset: .05, transform: alrededor(o, m.cx, m.cy, PRESION), opacity: 1 }] : []), { offset: .16, transform: alrededor(o, m.cx, m.cy, 1.03), opacity: 1, easing: EASE_A }, { offset: .85, opacity: 1 }, { transform: hacia(o, dst, uni), opacity: 0 }]
      : [{ transform: hacia(o, dst, uni), opacity: 0, easing: EASE_C }, { offset: .2, opacity: 1 }, { offset: .86, transform: alrededor(o, m.cx, m.cy, 1.015), opacity: 1 }, { transform: 'none', opacity: 1 }];
    const opciones = abrir => ({ duration: abrir ? M.abrir : M.cerrar, easing: 'linear', fill: 'both' });
    function clon(r, radio, contenido) {
      const g = el('div', 'r2-ghost'); g.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:${radio}`;
      g.appendChild(contenido); d.body.appendChild(g); vivos.push(g); return g;
    }
    // Clones de la tarjeta (portada y título): devuelve sus animaciones para poder corregir el destino después
    function clones(abrir, m, dP, dT) {
      const out = {};
      if (m.src && dP) { const im = new Image(); im.alt = ''; im.decoding = 'sync'; im.src = m.src; out.p = clon(m.pR, m.pRad, im).animate(kfClon(abrir, m.pR, dP, m, false), opciones(abrir)); vivos.push(out.p); }
      if (m.tR && dT) {
        const b = d.createElement('b'); b.textContent = m.tTxt; b.style.font = m.tFont;
        const g = clon(m.tR, '0', b); out.t = g.animate(kfClon(abrir, m.tR, dT, m, true), opciones(abrir)); vivos.push(out.t);
      }
      return out;
    }
    // Destino previsto del título: misma esquina y escala por tamaño de letra (se corrige con la medida real)
    const destinoTitulo = (m, s) => { if (!m.tR) return null; const p = previstoTitulo(s), fs = parseFloat(m.tFont.match(/([\d.]+)px/)?.[1]) || 16, k = p.fs / fs; return { left: p.left, top: p.top, width: m.tR.width * k, height: m.tR.height * k }; };

    window.openDetail = function (it) {
      if (pendiente) { pendiente.cancelar(); pendiente = null; }
      limpiar(); activa = null; medidas = null;
      const o = origen && it && origen.el.dataset.id === it._id && performance.now() - origen.t < 600 ? origen.el : null;
      origen = null;
      if (!(o && puede() && visible(o))) { if (it) portadaDe(it); const r = abrirOrig.apply(this, arguments); vestir(it); return r; }
      // Fase 1: respuesta inmediata con lo que ya hay en pantalla
      const m = leerTarjeta(o), s = previstaHoja();
      o.classList.remove('r2-press', 'r2-tilt'); o.style.removeProperty('--rx'); o.style.removeProperty('--ry');
      const an = clones(true, m, previstaPortada(s), destinoTitulo(m, s));
      abriendo = true; transicion(true); activa = o;
      const self = this, args = arguments; let vivo = true, t1 = 0, t2 = 0;
      pendiente = { cancelar: () => { vivo = false; cancelAnimationFrame(t1); clearTimeout(t2); } };
      t1 = requestAnimationFrame(() => { t2 = setTimeout(() => {
        if (!vivo) return; pendiente = null;
        // Fase 2: la ficha se rellena y su recorte arranca en el mismo instante que los clones
        sheet.style.transition = 'none';
        portadaDe(it, m.src, m.nw); abrirOrig.apply(self, args); vestir(it, m.src);
        if (!sheet.classList.contains('open')) { limpiar(); transicion(false); return; }
        o.classList.add('r2-origen'); sheet.classList.add('r2-entrando');
        const a = sheet.animate(kfHoja(true, s, m), opciones(true)); a.id = 'r2'; vivos.push(a);
        const ref = an.p || an.t; if (ref && ref.currentTime != null) a.currentTime = ref.currentTime;
        a.finished.then(() => { limpiar(); transicion(false); }).catch(() => {});
        // Destinos reales (el fotograma ya necesita esta maquetación): si difieren de lo previsto, se corrigen
        requestAnimationFrame(() => {
          if (!vivos.includes(a)) return;
          const sR = caja(sheet.getBoundingClientRect()), hR = $('#r2-ds-hero', sheet)?.getBoundingClientRect(), tR = $(DESTINOS.titulo, sheet)?.getBoundingClientRect();
          const real = { ...sR, r: parseFloat(getComputedStyle(sheet).borderTopLeftRadius) || 0 };
          // Se guardan para el cierre: con la ficha abierta la página no se desplaza, así cerrar no necesita medir nada
          medidas = { card: o, m, s: real, hR: hR?.width ? caja(hR) : null, tR: tR?.width ? caja(tR) : null };
          const dif = (x, y) => x && y && (Math.abs(x.left - y.left) > 1 || Math.abs(x.top - y.top) > 1 || Math.abs(x.width - y.width) > 1);
          if (dif(real, s) || real.r !== s.r) a.effect.setKeyframes(kfHoja(true, real, m));
          if (an.p && hR?.width) an.p.effect.setKeyframes(kfClon(true, m.pR, caja(hR), m, false));
          if (an.t && tR?.width && m.tR) an.t.effect.setKeyframes(kfClon(true, m.tR, caja(tR), m, true));
        });
      }, 0); });
    };
    window.closeDetail = function () {
      if (pendiente) { pendiente.cancelar(); pendiente = null; limpiar(); transicion(false); activa = null; return; }   // aún no se había abierto
      const abierta = sheet.classList.contains('open'), id = activa?.dataset.id;
      limpiar(); transicion(false);
      // Si la tarjeta de origen ya no está (se repintó el catálogo), se busca la misma publicación en pantalla
      const card = !abierta || !puede() ? null : medidas && medidas.card === activa && activa?.isConnected ? activa
        : [activa, ...(id ? d.querySelectorAll(`#output [data-id="${CSS.escape(id)}"]`) : [])].find(c => c && c.matches?.('.r2-card, .game-tile') && visible(c));
      activa = null;
      if (!card) return cerrarOrig.apply(this, arguments);
      // Sin medir: se reutilizan las medidas de la apertura (con la ficha abierta la página no se mueve) y solo se
      // descuenta lo que se desplazó dentro de la ficha. Si la tarjeta cambió, una sola tanda de lecturas.
      const sc = $('.sheet-scroll', sheet), dy = -(sc?._r2Top || 0), mov = r => r && { ...r, top: r.top + dy, bottom: r.bottom + dy };
      let m, s, hR, tR;
      if (medidas && medidas.card === card) ({ m, s } = medidas), hR = mov(medidas.hR), tR = mov(medidas.tR);
      else {
        m = leerTarjeta(card); const sR = sheet.getBoundingClientRect(); s = { ...caja(sR), r: parseFloat(getComputedStyle(sheet).borderTopLeftRadius) || 0 };
        const h1 = $('#r2-ds-hero', sheet)?.getBoundingClientRect(), t1 = $(DESTINOS.titulo, sheet)?.getBoundingClientRect();
        hR = h1?.width ? caja(h1) : null; tR = t1?.width ? caja(t1) : null;
      }
      m = { ...m, k: 1 }; medidas = null;
      const heroSrc = $('#r2-ds-hero img', sheet)?.currentSrc;
      const dP = hR && hR.bottom > s.top ? hR : null;   // portada fuera de la vista (se desplazó): solo el recorte
      if (heroSrc) m.src = heroSrc;
      card.classList.remove('r2-press', 'r2-release', 'r2-tilt'); card.classList.add('r2-origen');
      const a = sheet.animate(kfHoja(false, s, m), opciones(false)); a.id = 'r2'; vivos.push(a);
      clones(false, m, dP, tR && tR.bottom > s.top ? tR : null);
      sheet.classList.add('r2-saliendo');
      // El cierre de siempre (estado, historial, reproductores, avisos) ocurre ya, como antes: la publicación deja de
      // estar abierta al tocar. Las animaciones ya están en marcha y la ficha conserva su aspecto mediante ellas.
      sheet.style.transition = 'none'; enCierre = true;
      try { cerrarOrig.apply(this, arguments); } finally { enCierre = false; }
      a.finished.then(() => {
        limpiar(); const sc = $('.sheet-scroll', sheet); if (sc?._r2Movido) { sc.scrollTop = 0; sc._r2Movido = false; sc._r2Top = 0; }   // la próxima ficha empieza arriba (sin medir al abrir)
        if (card.animate) card.animate([{ transform: 'scale(1.035)' }, { transform: 'scale(.985)', offset: .55 }, { transform: 'scale(1)' }], { duration: 340, easing: 'ease-out' });
      }).catch(() => {});
    };
    // El botón de cerrar y el fondo llaman a la función original: se redirigen aquí para que el cierre sea el inverso
    for (const s2 of ['#ds-close', '#detail-overlay']) $(s2)?.addEventListener('click', e => { e.stopImmediatePropagation(); if (!(abriendo && s2 === '#detail-overlay')) window.closeDetail(); }, true);
    d.addEventListener('keydown', e => { if (e.key === 'Escape' && sheet.classList.contains('open') && !d.querySelector('dialog[open], .modal.show, .modal.active') && !d.body.classList.contains('nx-open')) { e.preventDefault(); window.closeDetail(); } });
    window.addEventListener('ug:detalle-cerrado', () => { if (!enCierre) { limpiar(); activa = null; transicion(false); } });
  }

  // ── Ficha: portada cinematográfica, barra superior, datos, descripción y barra «Obtener» ──────────
  // Solo reorganiza y viste la ficha existente: cada botón nuevo delega en el control original (misma lógica).
  function ficha() {
    const sheet = $('#detail-sheet'), scroll = sheet && $('.sheet-scroll', sheet); if (!scroll) return;
    sheet.classList.add('r2-ficha');
    scroll.addEventListener('scroll', () => { scroll._r2Top = scroll.scrollTop; scroll._r2Movido = scroll._r2Top > 0; }, { passive: true });
    const hero = el('div', 'r2-ds-hero', '<img alt="" decoding="async"><i aria-hidden="true"></i>'); hero.id = 'r2-ds-hero';
    scroll.insertBefore(hero, scroll.firstChild);
    const barra = el('div', 'r2-ds-barra', `<div class="r2-ds-marca" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 1c.9 6 4.6 9.7 10.5 11-5.9 1.3-9.6 5-10.5 11-.9-6-4.6-9.7-10.5-11C7.4 10.7 11.1 7 12 1z"/></svg><span>LUR<em>V</em>ETA</span></div>
      <button type="button" class="r2-ds-btn r2-ds-fav" id="r2-ds-fav" aria-pressed="false" aria-label="Guardar en favoritos"><ion-icon name="heart-outline" aria-hidden="true"></ion-icon></button>
      <button type="button" class="r2-ds-btn" id="r2-ds-mas" aria-expanded="false" aria-controls="r2-ds-menu" aria-label="Más opciones"><ion-icon name="ellipsis-horizontal" aria-hidden="true"></ion-icon></button>`);
    barra.id = 'r2-ds-barra'; sheet.appendChild(barra);
    const menu = el('div', 'r2-ds-menu'); menu.id = 'r2-ds-menu'; menu.hidden = true; sheet.appendChild(menu);
    const cta = el('div', 'r2-ds-cta', '<button type="button" class="r2-ds-btn r2-ds-compartir" id="r2-ds-compartir" aria-label="Compartir"><ion-icon name="share-social-outline" aria-hidden="true"></ion-icon></button>');
    cta.id = 'r2-ds-cta'; sheet.appendChild(cta);
    const mas = el('button', 'r2-ds-vermas', 'Ver más <ion-icon name="chevron-down" aria-hidden="true"></ion-icon>'); mas.type = 'button'; mas.id = 'r2-ds-vermas'; mas.setAttribute('aria-expanded', 'false'); mas.setAttribute('aria-controls', 'ds-desc');
    const dh = el('h3', 'r2-ds-desc-h', 'Descripción'); dh.id = 'r2-ds-desc-h';
    $('#ds-desc')?.before(dh); $('#ds-desc')?.after(mas);
    mas.addEventListener('click', () => { const on = sheet.classList.toggle('r2-desc-abierta'); mas.setAttribute('aria-expanded', on); mas.firstChild.textContent = on ? 'Ver menos ' : 'Ver más '; });
    // Delegación en los controles originales de la ficha (favorito, compartir, escribir, reportar)
    const favOrig = $('#ds-btn-fav'), favB = $('#r2-ds-fav');
    const reflejar = () => { const on = !!favOrig?.classList.contains('fav-active'); favB.classList.toggle('on', on); favB.setAttribute('aria-pressed', on); favB.setAttribute('aria-label', on ? 'Quitar de favoritos' : 'Guardar en favoritos'); $('ion-icon', favB).setAttribute('name', on ? 'heart' : 'heart-outline'); };
    if (favOrig) new MutationObserver(reflejar).observe(favOrig, { attributes: true, childList: true, subtree: true });
    favB.addEventListener('click', () => favOrig?.click());
    $('#r2-ds-compartir').addEventListener('click', () => $('#ds-btn-share')?.click());
    const cerrarMenu = () => { menu.hidden = true; $('#r2-ds-mas').setAttribute('aria-expanded', 'false'); };
    $('#r2-ds-mas').addEventListener('click', e => {
      e.stopPropagation();
      if (!menu.hidden) return cerrarMenu();
      menu.replaceChildren(...['#ds-btn-share', '#ds-btn-write', '#ds-btn-report'].map(s => $(s)).filter(Boolean).map(o => {
        const b = el('button', 'r2-ds-op', o.innerHTML); b.type = 'button'; b.addEventListener('click', () => { cerrarMenu(); o.click(); }); return b;
      }));
      menu.hidden = false; $('#r2-ds-mas').setAttribute('aria-expanded', 'true'); menu.querySelector('button')?.focus();
    });
    d.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target)) cerrarMenu(); });
    menu.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); cerrarMenu(); $('#r2-ds-mas').focus(); } });
    // Con la ficha abierta, el menú inferior queda visible: elegir una pestaña cierra antes la ficha
    $('#bottom-nav')?.addEventListener('click', e => { if (e.target.closest('[data-tab]') && sheet.classList.contains('open')) window.closeDetail(); }, true);
    window.addEventListener('ug:detalle-cerrado', cerrarMenu);
  }
  // Portada de la ficha: «inicial» se muestra ya (la de la tarjeta si la hay); «final» es la del ancho real de la ficha
  // (se reutiliza la inicial si ya es casi igual de nítida). La galería pide esa misma URL: una sola descarga.
  function portadaDe(it, previa, nw) {
    const m = it.image || '';
    const cld = /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(m) && cldOpt(m, 'c_limit,w_1,q_auto,f_auto') !== m;
    const ancho = Math.ceil((VW >= 900 ? Math.min(1080, VW - 96) : VW) * Math.min(devicePixelRatio || 1, 3));
    let fina = isYouTubeUrl(m) ? getYouTubeThumbnail(m) : ugEsVideoArchivo(m) ? (ugVideoThumb(m) || '') : cld ? cldOpt(m, `c_limit,w_${[...ESCALERA, 1600].find(w => w >= ancho) || 1600},q_auto,f_auto`) : m;
    const wPrevia = +(String(previa || '').match(/[,/]w_(\d+)/)?.[1] || 0);
    // c_limit no amplía: si la imagen de la tarjeta ya llegó por debajo del ancho pedido, es el original completo
    // y cualquier variante mayor sería la misma imagen con otra URL (otra descarga para la misma nitidez)
    if (previa && cld && (wPrevia >= ancho * .85 || (nw > 0 && wPrevia > 0 && nw < wPrevia))) fina = previa;
    return (R2._portada = { id: it._id, img: m, inicial: previa || fina, final: fina });
  }
  R2.urlPortada = u => (R2._portada && u && u === R2._portada.img ? R2._portada.final : null);
  function vestir(it, previa) {
    const sheet = $('#detail-sheet'); if (!sheet || !it || !sheet.classList.contains('r2-ficha')) return;
    sheet.dataset.r2Id = it._id;
    sheet.classList.remove('r2-desc-abierta');
    const mas = $('#r2-ds-vermas'); if (mas) { mas.setAttribute('aria-expanded', 'false'); mas.firstChild.textContent = 'Ver más '; }
    const video = it.category === 'Video';
    sheet.classList.toggle('r2-ds-video', video);
    // Portada: la imagen de la publicación (en videos, su fotograma); el reproductor sigue en la galería
    // Carga progresiva: primero la imagen que la tarjeta ya mostraba (en caché, aparece al instante y es la misma que
    // viaja en la transición); al terminar la apertura se cambia por la variante del ancho real, ya decodificada.
    // Así la portada nunca queda vacía mientras llega otra resolución.
    const hero = $('#r2-ds-hero img'), pt = R2._portada?.id === it._id ? R2._portada : portadaDe(it, previa);
    if (hero) {
      hero.onerror = () => { hero.onerror = null; hero.src = window.UG_PH; };
      hero.src = pt.inicial || window.UG_PH;
      if (pt.inicial && pt.final !== pt.inicial) R2.trasApertura(() => {
        if (sheet.dataset.r2Id !== it._id) return;
        const hi = new Image(); hi.decoding = 'async'; hi.src = pt.final;
        (hi.decode ? hi.decode() : Promise.reject()).then(() => { if (sheet.dataset.r2Id === it._id && hero.src === pt.inicial) hero.src = pt.final; }).catch(() => {});
      });
    }
    // El autor va junto al título (su clic sigue abriendo el perfil: el manejador está en el propio elemento)
    const autor = $('#ds-author'), area = $('.sheet-title-area', sheet); if (autor && area && autor.parentNode !== area) area.appendChild(autor);
    const cerrar = $('#ds-close'); if (cerrar) { cerrar.setAttribute('aria-label', 'Volver'); $('ion-icon', cerrar)?.setAttribute('name', 'chevron-back'); }
    // La descarga de siempre (página puente, atribución y anuncios intactos) pasa a la barra inferior
    const dl = $('#ds-download'), cta = $('#r2-ds-cta');
    if (dl && cta && dl.parentNode !== cta) cta.insertBefore(dl, cta.firstChild);
    if (dl && !video) dl.innerHTML = '<ion-icon name="download-outline" aria-hidden="true"></ion-icon><span>Obtener</span>';
    const favOrig = $('#ds-btn-fav'), on = !!favOrig?.classList.contains('fav-active'), favB = $('#r2-ds-fav');
    if (favB) { favB.classList.toggle('on', on); favB.setAttribute('aria-pressed', on); $('ion-icon', favB).setAttribute('name', on ? 'heart' : 'heart-outline'); }
    // El desplazamiento se reinicia al cerrar con animación; aquí solo si quedó desplazado (leerlo fuerza maquetación)
    const scroll = $('.sheet-scroll', sheet); if (scroll && scroll._r2Movido) { scroll.scrollTop = 0; scroll._r2Movido = false; scroll._r2Top = 0; }
    // «Ver más» solo cuando la descripción no cabe en dos líneas: estimación sin medir (por caracteres por línea) y
    // comprobación exacta al terminar la apertura (medir antes obligaría a maquetar la ficha en mitad de la transición)
    const de = $('#ds-desc'), h = $('#r2-ds-desc-h'), txt = de?.textContent.trim() || '', vacio = !txt;
    if (h) h.hidden = vacio;
    const porLinea = ((VW >= 900 ? 760 : VW - 40) / 7.4) | 0;
    if (mas) mas.hidden = vacio || (!/\n/.test(txt) && txt.length < porLinea * 1.8);
    if (mas && !vacio) R2.trasApertura(() => { if (sheet.dataset.r2Id === it._id && !sheet.classList.contains('r2-desc-abierta')) mas.hidden = de.scrollHeight <= de.clientHeight + 2; });
  }

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', montar); else montar();
})();
