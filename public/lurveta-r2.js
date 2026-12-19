/* Rediseño Liquid Glass · biblioteca principal y ficha (prototipo aprobado).
 * Cabecera flotante, banner cinematográfico, categorías, Destacados, Nuevos lanzamientos, Recomendados para ti,
 * Catálogo general, física de tarjetas y continuidad cinética tarjeta ↔ ficha. Capa autocontenida: si este archivo
 * no carga, la biblioteca sigue pintando las filas anteriores (render() y UGUX.filas comprueban window.R2).
 * La ficha conserva sus funciones (descarga directa, favoritos, reseñas, comentarios, Nexa, reportes):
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

  // Datos del autor (marco, fondo, insignias) en caché antes de abrir: al tocar la tarjeta y, en reposo, los de las
  // tarjetas de la portada (una sola consulta). La ficha los pinta sin esperar y sin desplazar nada después.
  const pedidos = new Set();
  const autores = lista => { const u = [...new Set(lista.filter(Boolean).map(x => String(x).toLowerCase()))].filter(x => !pedidos.has(x)); if (!u.length || !window.UGX?.tarjetas) return; u.forEach(x => pedidos.add(x)); window.UGX.cargarCfg?.(); window.UGX.tarjetas(u.slice(0, 40)).catch(() => {}); };
  const precargar = c => { const it = c?.dataset?.id && item(c.dataset.id); if (it) autores([it.usuario]); };
  R2.precargarAutores = () => autores([...d.querySelectorAll('#output .r2-card[data-id]')].map(c => item(c.dataset.id)?.usuario));
  const enReposo = () => (window.requestIdleCallback ? requestIdleCallback(() => R2.precargarAutores(), { timeout: 4000 }) : setTimeout(() => R2.precargarAutores(), 1500));
  if (d.readyState === 'complete') setTimeout(enReposo, 1500); else addEventListener('load', enReposo, { once: true });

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
      const c = e.target.closest?.(SEL); if (!c || e.button > 0) return;
      precargar(c);
      if (e.target.closest('button:not(.r2-cat), a')) return;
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
        objetivos.forEach(c => { if (!c?.animate) return; const tarjeta = c.matches(TARJETAS); if (tarjeta) c.classList.add('r2-girando');
          const a = c.animate([{ transform: 'perspective(900px) rotateY(0deg) scale(1)' }, { transform: 'perspective(900px) rotateY(180deg) scale(.94)', offset: .5 }, { transform: 'perspective(900px) rotateY(360deg) scale(1)' }], { duration: M.spin, easing: 'cubic-bezier(.45,.05,.25,1)' });
          if (tarjeta) a.finished.catch(() => {}).finally(() => c.classList.remove('r2-girando')); });
      });
    });
  }

  // ── Continuidad cinética tarjeta ↔ ficha ──────────────────────────────────────────────────────────
  // Una sola capa ligera (#r2-viaje) representa la tarjeta completa y se convierte en la ficha siguiendo una única
  // trayectoria sincronizada. Todo lo que se mueve anima transform u opacity (lo dibuja el compositor aunque el hilo
  // principal esté ocupado). La capa se compone de:
  //  · fondo: la tarjeta sin contenido (su cristal, borde y sombra);
  //  · lámina: el rectángulo redondeado de la ficha, formado por dos bandas y cuatro esquinas circulares, de modo que el
  //    radio pasa del de la tarjeta al de la ficha sin deformarse aunque ancho y alto crezcan en proporciones distintas;
  //  · portada: la imagen ya decodificada de la tarjeta, recortada por esas seis piezas y por su caja (de la portada de
  //    la tarjeta a la de la ficha), siempre en su proporción natural y con el degradado de la ficha;
  //  · contenido: la tarjeta sin portada (velo, textos, botones), que se desvanece al empezar la expansión;
  //  · título: una sola copia, con la tipografía y el ancho reales de la ficha, a escala uniforme.
  // Contacto → compresión (CSS, al tocar) → rebote → expansión → ficha. Antes de empezar se rellena la ficha (invisible)
  // y se miden todos los destinos; ningún fotograma clave cambia con la animación en marcha.
  let origen = null;
  const cola = []; let enTransicion = false, colaT = 0, seguro = 0;
  function vaciar() {
    clearTimeout(colaT);
    const paso = () => { const fn = cola.shift(); if (fn) fn(); if (cola.length) colaT = setTimeout(paso, 0); };
    if (cola.length) colaT = setTimeout(paso, 0);
  }
  // Trabajo secundario de la ficha (reseñas, comentarios, galería, consultas): espera al final de la transición
  R2.trasApertura = fn => { cola.push(fn); if (!enTransicion) vaciar(); };
  const transicion = on => {
    enTransicion = on; clearTimeout(seguro);
    if (on) seguro = setTimeout(() => transicion(false), M.abrir + 700);   // nunca se queda esperando
    else vaciar();
  };

  // Curvas: las mismas para las trayectorias calculadas y para los fotogramas con curva propia
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t, dX = t => (3 * ax * t + 2 * bx) * t + cx;
    return x => {
      if (x <= 0) return 0; if (x >= 1) return 1;
      let t = x;
      for (let i = 0; i < 8; i++) { const e = X(t) - x; if (Math.abs(e) < 1e-6) return Y(t); const dd = dX(t); if (Math.abs(dd) < 1e-6) break; t -= e / dd; }
      let lo = 0, hi = 1; t = x;
      for (let i = 0; i < 30 && hi - lo > 1e-7; i++) { if (X(t) < x) lo = t; else hi = t; t = (lo + hi) / 2; }
      return Y(t);
    };
  }
  const CURVA = { A: [.22, 1.16, .36, 1], C: [.4, 0, .2, 1], S: [0, 0, .58, 1], R: [.3, 0, .4, 1], E: [.2, .9, .2, 1] };
  const cb = k => `cubic-bezier(${CURVA[k].join(',')})`, EA = bezier(...CURVA.A), EC = bezier(...CURVA.C), ES = bezier(...CURVA.S);
  // Tiempos (fracciones de la duración). Apertura: rebote hasta .16, expansión hasta 1. Cierre: hasta .86 la ficha
  // vuelve a la tarjeta (un 1,5 % mayor) y en el último tramo se asienta. Todo termina dentro de la duración.
  const AB = { rebote: .16, fuera: [.16, .24], titulo: [.26, .4], lamina: [.16, .3], degradado: [.16, .3], fila: [.24, .3, .14] };
  const CE = { encoge: .86, titulo: [.3, .44], dentro: [.62, .8], lamina: [.7, .86], degradado: [.4, .86], fila: 120 };
  const MUESTRAS = 16;

  // Geometría (cajas en píxeles de pantalla)
  const R = (l, t, w, h) => ({ l, t, w, h });
  const caja = r => R(r.left, r.top, r.width, r.height);
  const mezcla = (a, b, e) => a + (b - a) * e;
  const mezclaR = (a, b, e) => R(mezcla(a.l, b.l, e), mezcla(a.t, b.t, e), mezcla(a.w, b.w, e), mezcla(a.h, b.h, e));
  const escalaR = (r, k, cx, cy) => R(cx + (r.l - cx) * k, cy + (r.t - cy) * k, r.w * k, r.h * k);
  const corte = (a, b) => { const l = Math.max(a.l, b.l), t = Math.max(a.t, b.t), r = Math.min(a.l + a.w, b.l + b.w), u = Math.min(a.t + a.h, b.t + b.h); return R(l, t, Math.max(0, r - l), Math.max(0, u - t)); };
  const dentro = (a, b) => a.l >= b.l - .5 && a.t >= b.t - .5 && a.l + a.w <= b.l + b.w + .5 && a.t + a.h <= b.t + b.h + .5;
  // Rectángulo que dibuja object-fit: cover en la caja b (object-position en % o px)
  const situar = (pos, libre, i) => { const v = String(pos || '50% 50%').split(' ')[i] || '50%'; return v.endsWith('%') ? libre * parseFloat(v) / 100 : parseFloat(v) || 0; };
  const cubre = (b, nw, nh, pos) => { const k = Math.max(b.w / nw, b.h / nh), w = nw * k, h = nh * k; return R(b.l + situar(pos, b.w - w, 0), b.t + situar(pos, b.h - h, 1), w, h); };
  // Seis piezas cuya unión es el rectángulo redondeado: banda horizontal, banda vertical y cuatro círculos de radio r
  // Siete piezas cuya unión es el rectángulo redondeado: la banda central (todo el ancho), dos franjas de alto r arriba y
  // abajo (solapan 1 px con la banda para no dejar costuras) y cuatro círculos de radio r. Apenas se superponen: cada
  // píxel se dibuja una sola vez al componer.
  const piezas = (p, r) => { const d2 = 2 * r, f = Math.min(r + 1, p.h / 2); return [R(p.l, p.t + r, p.w, Math.max(0, p.h - d2)), R(p.l + r, p.t, Math.max(0, p.w - d2), f), R(p.l + r, p.t + p.h - f, Math.max(0, p.w - d2), f), R(p.l, p.t, d2, d2), R(p.l + p.w - d2, p.t, d2, d2), R(p.l, p.t + p.h - d2, d2, d2), R(p.l + p.w - d2, p.t + p.h - d2, d2, d2)]; };
  const NP = 7, esCirculo = j => j > 2;
  const n = v => (Math.abs(v) < 1e-9 ? 0 : +v.toFixed(5));
  // Caja hija c (base cw×ch) dentro de su madre m (base mw×mh): transformación local con origen 0 0
  const rel = (c, cw, ch, m, mw, mh) => { const sx = mw / Math.max(m.w, .01), sy = mh / Math.max(m.h, .01); return `translate(${n((c.l - m.l) * sx)}px,${n((c.t - m.t) * sy)}px) scale(${n(c.w / cw * sx)},${n(c.h / ch * sy)})`; };
  const PANTALLA = R(0, 0, 1, 1);   // madre «pantalla»: base 1×1 en (0,0)
  const enPantalla = (c, cw, ch) => rel(c, cw, ch, PANTALLA, 1, 1);

  function continuidad() {
    const sheet = $('#detail-sheet'); if (!sheet || typeof window.openDetail !== 'function') return;
    const abrirOrig = window.openDetail, cerrarOrig = window.closeDetail;
    let activa = null, vuelo = null, pendiente = null, enCierre = false;
    const puede = () => typeof sheet.animate === 'function' && !quieto();
    const visible = c => { if (!c || !c.isConnected) return false; const r = c.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < VH && r.right > 0 && r.left < VW; };
    d.addEventListener('click', e => { const c = e.target.closest?.('#output [data-id]'); if (c) origen = { el: c.closest('.r2-card, .game-tile') || c, t: performance.now() }; }, true);
    const partes = c => ({ portada: c.querySelector('.r2-cover, .thumb-wrap') || c, titulo: c.querySelector('.r2-t, .tile-title') });
    const offs = (e, anc) => { let x = 0, y = 0; while (e && e !== anc) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } return e === anc ? { x, y } : null; };

    // Una sola tanda de lecturas de la tarjeta: su caja sin transformar (por la maquetación, no por la caja girada o
    // comprimida) y su transformación real en curso (compresión, rebote o inclinación)
    function leerTarjeta(c) {
      const cs = getComputedStyle(c), w = c.offsetWidth, h = c.offsetHeight;
      const mt = cs.transform && cs.transform !== 'none' ? new DOMMatrixReadOnly(cs.transform) : null;
      const k = cs.scale && cs.scale !== 'none' ? parseFloat(cs.scale) || 1 : 1;
      let l, t;
      const env = c.parentElement?.classList.contains('r2-item') ? c.parentElement.getBoundingClientRect() : null;
      if (env) { l = env.left; t = env.top; }
      else { const b = c.getBoundingClientRect(), q = mt ? mt.m44 || 1 : 1; l = b.left + b.width / 2 - (mt ? mt.m41 / q : 0) - w / 2; t = b.top + b.height / 2 - (mt ? mt.m42 / q : 0) - h / 2; }
      const C = R(l, t, w, h), p = partes(c), im = p.portada !== c ? p.portada.querySelector('img') : null;
      const po = p.portada !== c ? offs(p.portada, c) : null;
      const ok = !!(im && im.complete && im.naturalWidth > 0);
      const to = p.titulo ? offs(p.titulo, c) : null;
      return { c, C, cx: l + w / 2, cy: t + h / 2, rad: parseFloat(cs.borderTopLeftRadius) || 0,
        B: po ? R(l + po.x, t + po.y, p.portada.offsetWidth, p.portada.offsetHeight) : C,
        inicio: `${k !== 1 ? `scale(${k}) ` : ''}${mt ? mt.toString() : 'none'}`.replace(/ none$/, '') || 'none',
        src: ok ? im.currentSrc || im.src : '', nw: ok ? im.naturalWidth : 0, nh: ok ? im.naturalHeight : 0, pos: ok ? getComputedStyle(im).objectPosition : '',
        T: to ? { l: l + to.x, t: t + to.y, w: p.titulo.offsetWidth, fs: parseFloat(getComputedStyle(p.titulo).fontSize) || 16 } : null };
    }
    // Destinos reales de la ficha ya rellena (una sola maquetación, antes de mover nada)
    const filas = () => { const sc = $('.sheet-scroll', sheet); return [...sheet.children].filter(e => e !== sc && e.id !== 'r2-ds-menu').concat(sc ? [...sc.children].filter(e => e.id !== 'r2-ds-hero') : []); };
    function leerFicha() {
      const S = caja(sheet.getBoundingClientRect()), hero = $('#r2-ds-hero', sheet), hi = hero && $('img', hero);
      const H = hero && hero.offsetHeight ? caja(hero.getBoundingClientRect()) : null;
      const ti = $('#ds-title', sheet), tR = ti && ti.offsetWidth ? caja(ti.getBoundingClientRect()) : null, tcs = tR && getComputedStyle(ti);
      const vis = filas().map(e => ({ e, r: corte(caja(e.getBoundingClientRect()), S) })).filter(x => x.r.w > 0 && x.r.h > 0);
      return { S, rad: parseFloat(getComputedStyle(sheet).borderTopLeftRadius) || 0, H, filas: vis,
        grad: H ? getComputedStyle($('i', hero)).backgroundImage : 'none', fondo: getComputedStyle(d.body).getPropertyValue('--r2-bg').trim() || getComputedStyle(sheet).backgroundColor,
        hsrc: hi && hi.complete && hi.naturalWidth ? hi.currentSrc || hi.src : '', hnw: hi?.naturalWidth || 0, hnh: hi?.naturalHeight || 0,
        T: tR && { ...tR, fs: parseFloat(tcs.fontSize) || 30, txt: ti.textContent, css: { fontFamily: tcs.fontFamily, fontSize: tcs.fontSize, fontWeight: tcs.fontWeight, fontStyle: tcs.fontStyle, lineHeight: tcs.lineHeight, letterSpacing: tcs.letterSpacing, color: tcs.color, textShadow: tcs.textShadow, textTransform: tcs.textTransform, width: tR.w + 'px' } },
        z: (getComputedStyle(sheet).zIndex | 0) || 801 };
    }

    // Copia de la tarjeta para la capa: las de la portada se estilan solas (body.r2 .r2-card); las del catálogo
    // (#output .game-tile) llevan su estilo calculado en línea, porque fuera de #output sus reglas no se aplican
    let hoja = null;
    const fijo = (x, extra) => { x.style.setProperty('transform', 'none', 'important'); x.style.setProperty('scale', 'none', 'important'); x.style.setProperty('transition', 'none', 'important'); x.style.setProperty('animation', 'none', 'important'); for (const [k, v] of Object.entries(extra || {})) x.style.setProperty(k, v, 'important'); };
    function copia(c, profunda) {
      const x = c.cloneNode(profunda);
      x.removeAttribute('id'); x.removeAttribute('data-id'); x.removeAttribute('tabindex'); x.classList.remove('r2-press', 'r2-release', 'r2-origen');
      if (!c.matches('.r2-card')) {
        hoja = hoja || d.head.appendChild(el('style')); let reglas = '', i = 0;
        const ori = [c, ...(profunda ? c.querySelectorAll('*') : [])], dst = [x, ...(profunda ? x.querySelectorAll('*') : [])];
        const txt = cs => { let s = ''; for (let k = 0; k < cs.length; k++) { const p = cs[k]; if (!/^(transition|animation|will-change)/.test(p)) s += `${p}:${cs.getPropertyValue(p)};`; } return s; };
        ori.forEach((o, k) => {
          const y = dst[k]; if (!y) return; y.removeAttribute('class'); y.removeAttribute('id'); y.setAttribute('data-vj', ++i); y.style.cssText = txt(getComputedStyle(o));
          for (const ps of ['::before', '::after']) { const pc = getComputedStyle(o, ps); if (pc.content && pc.content !== 'none') reglas += `#r2-viaje [data-vj="${i}"]${ps}{${txt(pc)}}`; }
        });
        hoja.textContent = reglas;
      }
      // Iconos: su SVG ya dibujado, no otro componente que se inicialice (y pida el icono) en mitad de la transición
      if (profunda) { const io = c.querySelectorAll('ion-icon'), ic = x.querySelectorAll('ion-icon'); ic.forEach((y, k) => { const o = io[k], cs = getComputedStyle(o), sp = el('span', 'r2-vj-ico', o.shadowRoot?.innerHTML || ''); sp.style.cssText = `width:${cs.width};height:${cs.height};color:${cs.color};font-size:${cs.fontSize};${y.getAttribute('style') || ''}`; y.replaceWith(sp); }); }
      fijo(x, { position: 'absolute', left: '0', top: '0', margin: '0', visibility: 'visible' });
      x.setAttribute('aria-hidden', 'true'); x.inert = true;
      return x;
    }

    // Construye la capa y sus animaciones. a: estado inicial, b: final, con P (lámina), r (radio), B (caja de la
    // portada), I (imagen dibujada), T (título: esquina y escala). m: tarjeta, f: ficha.
    let capa = null;
    const anfitrion = z => { if (!capa || !capa.isConnected) { capa = el('div'); capa.id = 'r2-viaje-capa'; capa.setAttribute('aria-hidden', 'true'); d.body.appendChild(capa); } capa.style.zIndex = z; return capa; };   // sobre el fondo oscurecido (mismo z, después en el DOM) y bajo la ficha
    function volar(abrir, m, f, img) {
      const dur = abrir ? M.abrir : M.cerrar, C = m.C;
      const H = f.H, conImg = !!(img.src && img.nw && img.nh && H && m.B);
      const T1 = f.T, k0 = m.T && T1 ? Math.min(m.T.fs / T1.fs, m.T.w / T1.w, 1) : 1;
      const ini = { P: C, r: m.rad, B: m.B, I: conImg ? cubre(m.B, img.nw, img.nh, m.pos) : null, T: m.T && T1 ? { l: m.T.l, t: m.T.t, s: k0 } : null };
      const fin = { P: f.S, r: f.rad, B: H, I: conImg ? cubre(H, img.nw, img.nh, '50% 50%') : null, T: T1 ? { l: T1.l, t: T1.t, s: 1 } : null };
      const escalaE = (s, k) => ({ P: escalaR(s.P, k, m.cx, m.cy), r: s.r * k, B: s.B && escalaR(s.B, k, m.cx, m.cy), I: s.I && escalaR(s.I, k, m.cx, m.cy), T: s.T && { l: m.cx + (s.T.l - m.cx) * k, t: m.cy + (s.T.t - m.cy) * k, s: s.T.s * k } });
      const entre = (a, b, e) => {
        const et = Math.min(1, Math.max(0, e)), P = mezclaR(a.P, b.P, e);
        return { P, r: Math.max(0, Math.min(mezcla(a.r, b.r, e), P.w / 2, P.h / 2)), B: a.B && b.B && mezclaR(a.B, b.B, e), I: a.I && b.I && mezclaR(a.I, b.I, e),
          T: a.T && b.T && { l: mezcla(a.T.l, b.T.l, et), t: mezcla(a.T.t, b.T.t, et), s: mezcla(a.T.s, b.T.s, et) } };
      };
      // Muestras de la trayectoria (offset → estado) y escala del conjunto (el rebote, alrededor del centro de la tarjeta)
      const casi = escalaE(ini, 1.015), ofs = [];
      if (abrir) { ofs.push(0, AB.rebote); for (let i = 1; i <= MUESTRAS; i++) ofs.push(AB.rebote + (1 - AB.rebote) * i / MUESTRAS); }
      else for (let i = 0; i <= MUESTRAS; i++) ofs.push(i / MUESTRAS);
      const prog = o => (o <= AB.rebote ? 0 : EA((o - AB.rebote) / (1 - AB.rebote)));
      const estadoEn = o => (abrir ? entre(ini, fin, prog(o)) : o <= CE.encoge ? entre(fin, casi, EC(o / CE.encoge)) : entre(casi, ini, ES((o - CE.encoge) / (1 - CE.encoge))));
      const conjunto = o => (abrir && o > AB.rebote ? mezcla(1.03, 1, prog(o)) : abrir ? 1.03 : 1);   // solo para medir: la animación la lleva el nodo raíz
      const est = ofs.map(estadoEn);

      // Nodos
      const raiz = el('div'); raiz.id = 'r2-viaje'; raiz.setAttribute('aria-hidden', 'true');
      raiz.style.transformOrigin = `${m.cx}px ${m.cy}px`;
      const PW = Math.max(ini.P.w, fin.P.w), PH = Math.max(ini.P.h, fin.P.h), D0 = 2 * Math.max(ini.r, fin.r, 1);
      const base = j => (esCirculo(j) ? [D0, D0] : [PW, PH]);
      const marco = (x, w, h, lc) => { x.style.width = w + 'px'; x.style.height = h + 'px'; if (lc) x.className = lc; return x; };
      const fondo = marco(copia(m.c, false), C.w, C.h); fondo.classList.add('r2-vj-fondo');
      const contenido = marco(copia(m.c, true), C.w, C.h);
      for (const [k, v] of [['background', 'none'], ['box-shadow', 'none'], ['border-color', 'transparent']]) contenido.style.setProperty(k, v, 'important');
      const cub = partes(m.c).portada; if (cub !== m.c) { const idx = [...m.c.querySelectorAll('*')].indexOf(cub), z = contenido.querySelectorAll('*')[idx]; if (z) z.style.setProperty('opacity', '0', 'important'); }
      const envoltura = x => { const w = el('div', 'r2-vj-caja'); w.style.left = C.l + 'px'; w.style.top = C.t + 'px'; w.style.width = C.w + 'px'; w.style.height = C.h + 'px'; w.appendChild(x); return w; };
      const cFondo = envoltura(fondo), cContenido = envoltura(contenido);
      const lamina = el('div', 'r2-vj-grupo'), portada = el('div', 'r2-vj-grupo');
      const pL = [], pP = [], pB = [], imgs = [], grads = [];
      // Si la portada ocupa toda la tarjeta, la lámina va en las mismas piezas que la portada (su fondo): la mitad de capas
      const unida = conImg && m.B.w >= C.w - 1 && m.B.h >= C.h - 1;
      for (let j = 0; j < NP; j++) {
        const [bw, bh] = base(j);
        if (!unida) { const a = marco(el('i'), bw, bh, 'r2-vj-p' + (esCirculo(j) ? ' r2-vj-o' : '')); a.style.background = f.fondo; lamina.appendChild(a); pL.push(a); }
        if (!conImg) continue;
        const q = marco(el('div'), bw, bh, 'r2-vj-p' + (esCirculo(j) ? ' r2-vj-o' : '')); if (unida) q.style.background = f.fondo;
        const bx = marco(el('div'), Math.max(ini.B.w, fin.B.w), Math.max(ini.B.h, fin.B.h), 'r2-vj-b');
        const im = new Image(); im.alt = ''; im.decoding = 'async'; im.draggable = false; im.className = 'r2-vj-i'; im.src = img.src;
        const IW = Math.max(ini.I.w, fin.I.w); marco(im, IW, IW * img.nh / img.nw);
        const g = el('i', 'r2-vj-g'); g.style.backgroundImage = f.grad;
        bx.append(im, g); q.appendChild(bx); portada.appendChild(q); pP.push(q); pB.push(bx); imgs.push(im); grads.push(g);
      }
      let titulo = null;
      if (ini.T) { titulo = el('b', 'r2-vj-t'); titulo.textContent = f.T.txt; Object.assign(titulo.style, f.T.css, { left: T1.l + 'px', top: T1.t + 'px' }); }
      raiz.append(cFondo, ...(unida ? [] : [lamina]), portada, cContenido); if (titulo) raiz.appendChild(titulo);

      // Fotogramas (curva lineal entre muestras: la curva ya está en las muestras)
      const anims = [], op = { duration: dur, easing: 'linear', fill: 'both' };
      const fot = fn => est.map((s, i) => ({ offset: ofs[i], transform: fn(s, i) }));
      const kf = (x, fn) => { if (x) anims.push(x.animate(typeof fn === 'function' ? fot(fn) : fn, op)); };
      const opac = (x, pares) => { if (x) anims.push(x.animate(pares.map(([o, v]) => ({ offset: o, opacity: v })), op)); };
      const pz = est.map(s => piezas(s.P, s.r));
      const BW = conImg && parseFloat(pB[0].style.width), BH = conImg && parseFloat(pB[0].style.height);
      for (let j = 0; j < NP; j++) {
        const [bw, bh] = base(j), k = fot((s, i) => enPantalla(pz[i][j], bw, bh));
        if (pL[j]) kf(pL[j], k);
        if (conImg) { kf(pP[j], k); kf(pB[j], (s, i) => rel(s.B, BW, BH, pz[i][j], bw, bh)); }
      }
      if (conImg) { const IW = parseFloat(imgs[0].style.width), IH = parseFloat(imgs[0].style.height), k = fot(s => rel(s.I, IW, IH, s.B, BW, BH)); imgs.forEach(x => kf(x, k)); }
      // La tarjeta (fondo y contenido) acompaña a la lámina a escala uniforme, siempre dentro de ella
      const ajuste = s => { const k = Math.min(s.P.w / C.w, s.P.h / C.h); return `translate(${n(s.P.l + (s.P.w - C.w * k) / 2 - C.l)}px,${n(s.P.t - C.t)}px) scale(${n(k)})`; };
      kf(cFondo, ajuste); kf(cContenido, ajuste);
      if (titulo) kf(titulo, s => `translate(${n(s.T.l - T1.l)}px,${n(s.T.t - T1.t)}px) scale(${n(s.T.s)})`);
      if (abrir) {
        opac(cContenido, [[0, 1], [AB.fuera[0], 1], [AB.fuera[1], 0], [1, 0]]); opac(cFondo, [[0, 1], [AB.lamina[0], 1], [AB.lamina[1], 0], [1, 0]]);
        if (!unida) opac(lamina, [[0, 0], [AB.lamina[0], 0], [AB.lamina[1], 1], [1, 1]]); opac(titulo, [[0, 0], [AB.titulo[0], 0], [AB.titulo[1], 1], [1, 1]]);
        grads.forEach(g => opac(g, [[0, 0], [AB.degradado[0], 0], [AB.degradado[1], 1], [1, 1]]));
        // Rebote del conjunto: parte de la transformación real de la tarjeta y la expansión lo absorbe hasta la identidad
        anims.push(raiz.animate([{ transform: m.inicio, easing: cb('R') }, { offset: AB.rebote, transform: 'scale(1.03)', easing: cb('A') }, { transform: 'none' }], { duration: dur, fill: 'both' }));
      } else {
        opac(titulo, [[0, 1], [CE.titulo[0], 1], [CE.titulo[1], 0], [1, 0]]); opac(cContenido, [[0, 0], [CE.dentro[0], 0], [CE.dentro[1], 1], [1, 1]]);
        opac(cFondo, [[0, 0], [CE.lamina[0], 0], [CE.lamina[1], 1], [1, 1]]); if (!unida) opac(lamina, [[0, 1], [CE.lamina[0], 1], [CE.lamina[1], 0], [1, 0]]);
        grads.forEach(g => opac(g, [[0, 1], [CE.degradado[0], 1], [CE.degradado[1], 0], [1, 0]]));
      }
      // Contenido real de la ficha: aparece cuando la lámina ya lo cubre y desaparece antes de que deje de cubrirlo
      const laminaEn = o => { const s = estadoEn(o), k = conjunto(o); return escalaR(s.P, k, m.cx, m.cy); };
      const filasA = [];
      f.filas.forEach(({ e, r }) => {
        let o0 = null;
        if (abrir) {
          for (const o of ofs) if (o >= AB.fila[0] && prog(o) >= .93 && dentro(r, laminaEn(o))) { o0 = o; break; }   // con la portada ya casi en su sitio: nada aparece sobre la imagen en vuelo
          if (o0 == null) o0 = 1 - AB.fila[2];
          const fin2 = Math.min(1, o0 + AB.fila[1]);
          filasA.push(e.animate([{ offset: 0, opacity: 0, transform: 'translateY(16px)' }, { offset: o0, opacity: 0, transform: 'translateY(16px)', easing: cb('E') }, { offset: fin2, opacity: 1, transform: 'none' }, { offset: 1, opacity: 1, transform: 'none' }], { duration: dur, fill: 'both' }));
        } else {
          // El contenido de la ficha no forma parte de la tarjeta: se va al empezar, y antes si la lámina deja de cubrirlo
          for (const o of ofs) if (!dentro(r, laminaEn(o))) { o0 = o; break; }
          o0 = Math.min(o0 == null ? 1 : o0, CE.fila / dur);
          const ini2 = Math.max(0, o0 - CE.fila / dur);
          filasA.push(e.animate([{ offset: 0, opacity: 1 }, { offset: ini2, opacity: 1 }, { offset: o0, opacity: 0 }, { offset: 1, opacity: 0 }], { duration: dur, fill: 'both' }));
        }
      });
      // En su anfitrión permanente (contenido aislado, al final del body): insertarla junto a la ficha la cambiaría de
      // posición entre sus hermanos y recalcularía el estilo de toda la ficha
      anfitrion(f.z - 1).appendChild(raiz);
      [...anims, ...filasA].forEach(x => { x.id = 'r2'; });
      return { raiz, anims, filas: filasA, abrir, card: m.c, todas: () => [...anims, ...filasA] };
    }

    // Retira la capa y deja todo en su sitio (también ante cualquier interrupción)
    function limpiar() {
      if (pendiente) { pendiente.cancelar(); pendiente = null; }
      if (vuelo) { vuelo.todas().forEach(a => a.cancel()); vuelo.raiz.remove(); vuelo = null; }
      // Ficha ya cerrada: sale de su sitio sin transición. Si no, al quitar r2-cerrando (fija, sin transición) y
      // r2-viajando (transparente) recupera su transición de la hoja y se vería entera bajando sobre la biblioteca
      const cerrada = sheet.classList.contains('r2-cerrando') && !sheet.classList.contains('open');
      if (cerrada) sheet.style.setProperty('transition', 'none', 'important');
      sheet.classList.remove('r2-viajando', 'r2-cerrando');
      if (cerrada) void getComputedStyle(sheet).transform;   // se fija el estado cerrado antes de devolverle la transición
      sheet.style.removeProperty('transition');
      d.querySelectorAll('.r2-origen').forEach(c => c.classList.remove('r2-origen'));
    }
    const asentar = card => { if (card?.animate) card.animate([{ scale: '1.035' }, { scale: '.985', offset: .55 }, { scale: '1' }], { duration: 340, easing: 'ease-out' }); };
    const arriba = () => { const sc = $('.sheet-scroll', sheet); if (sc?._r2Movido) { sc.scrollTop = 0; sc._r2Movido = false; sc._r2Top = 0; } };   // la próxima ficha empieza arriba
    function alTerminar(v) {
      Promise.all(v.anims.map(a => a.finished)).then(() => {
        if (vuelo !== v) return;
        const volvio = !v.abrir || v.invertido;   // cierre, o apertura invertida por un cierre a medias
        limpiar();
        if (volvio) { arriba(); asentar(v.card); } else transicion(false);
      }).catch(() => {});
    }

    window.openDetail = function (it) {
      limpiar(); activa = null;
      const o = origen && it && origen.el.dataset.id === it._id && performance.now() - origen.t < 600 ? origen.el : null;
      origen = null;
      if (!(o && puede() && visible(o))) { if (it) portadaDe(it); const r = abrirOrig.apply(this, arguments); vestir(it); return r; }
      // La compresión y el rebote de la propia tarjeta siguen en el compositor mientras, en la tarea siguiente al
      // primer fotograma, se prepara la ficha; el toque responde de inmediato
      transicion(true); activa = o;
      const self = this, args = arguments; let vivo = true, t1 = 0, t2 = 0;
      pendiente = { cancelar: () => { vivo = false; cancelAnimationFrame(t1); clearTimeout(t2); } };
      t1 = requestAnimationFrame(() => { t2 = setTimeout(() => {
        // Una sola tarea: se rellena la ficha (invisible bajo r2-viajando hasta que existan sus animaciones), se miden
        // todos los destinos con una única maquetación y arranca la trayectoria completa. La imagen de la tarjeta ya está
        // en pantalla y decodificada: la capa la reutiliza sin esperar a la red.
        if (!vivo) return; pendiente = null;
        if (!o.isConnected) { const r = abrirOrig.apply(self, args); vestir(it); transicion(false); return r; }
        const m = leerTarjeta(o);
        sheet.style.setProperty('transition', 'none', 'important'); sheet.classList.add('r2-viajando');   // la hoja tiene transiciones !important
        portadaDe(it, m.src, m.nw); abrirOrig.apply(self, args); vestir(it, m.src);
        if (!sheet.classList.contains('open')) { limpiar(); transicion(false); return; }   // abrió otra vista (vídeos)
        const f = leerFicha();
        vuelo = volar(true, m, f, { src: m.src, nw: m.nw, nh: m.nh });   // copias antes de ocultar la tarjeta
        o.classList.add('r2-origen'); o.classList.remove('r2-press', 'r2-release', 'r2-tilt');
        alTerminar(vuelo);
      }, 0); });
    };
    window.closeDetail = function () {
      if (pendiente) { limpiar(); transicion(false); activa = null; return; }   // aún no se había abierto
      // Cierre durante la apertura: la misma trayectoria, invertida desde donde está
      if (vuelo && vuelo.abrir && !vuelo.invertido) {
        const v = vuelo; v.invertido = true; activa = null; transicion(false);
        sheet.classList.add('r2-cerrando');
        enCierre = true; try { cerrarOrig.apply(this, arguments); } finally { enCierre = false; }
        v.todas().forEach(a => a.reverse());
        return;
      }
      if (vuelo) return;   // ya se está cerrando
      const abierta = sheet.classList.contains('open'), id = activa?.dataset.id;
      limpiar(); transicion(false);
      // Si la tarjeta de origen ya no está (se repintó el catálogo), se busca la misma publicación en pantalla
      const card = !abierta || !puede() ? null : [activa, ...(id ? d.querySelectorAll(`#output [data-id="${CSS.escape(id)}"]`) : [])].find(c => c && c.matches?.('.r2-card, .game-tile') && visible(c));
      activa = null;
      if (!card) { arriba(); return cerrarOrig.apply(this, arguments); }
      // Lecturas (la página está quieta y maquetada): tarjeta y ficha tal como se ven, con su desplazamiento interno
      const m = leerTarjeta(card), f = leerFicha();
      vuelo = volar(false, m, f, { src: f.hsrc, nw: f.hnw, nh: f.hnh });   // copias antes de ocultar la tarjeta
      card.classList.remove('r2-press', 'r2-release', 'r2-tilt'); card.classList.add('r2-origen');
      sheet.classList.add('r2-viajando', 'r2-cerrando');
      enCierre = true; try { cerrarOrig.apply(this, arguments); } finally { enCierre = false; }
      alTerminar(vuelo);
    };
    // El botón de cerrar y el fondo llaman a la función original: se redirigen aquí para que el cierre sea el inverso
    for (const s2 of ['#ds-close', '#detail-overlay']) $(s2)?.addEventListener('click', e => { e.stopImmediatePropagation(); if (!((pendiente || vuelo?.abrir) && s2 === '#detail-overlay')) window.closeDetail(); }, true);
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
    // La descarga de siempre (directa) pasa a la barra inferior
    const dl = $('#ds-download'), cta = $('#r2-ds-cta');
    if (dl && cta && dl.parentNode !== cta) cta.insertBefore(dl, cta.firstChild);
    if (dl && !video) dl.innerHTML = '<ion-icon name="download-outline" aria-hidden="true"></ion-icon><span>Descargar</span>';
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
