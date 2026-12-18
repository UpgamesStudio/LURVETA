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
  const img = (src, t, cls) => `<img class="${cls}" src="${esc(src ? cldOpt(src, t) : window.UG_PH)}" alt="" draggable="false" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=window.UG_PH">`;
  const estrella = '<svg class="r2-star" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 5.9 20.5l1.2-6.5L2.3 9.4l6.6-.9z"/></svg>';
  function tarjeta(it, tipo) {
    const esFav = typeof favIds !== 'undefined' && favIds.includes(it._id);
    const video = /\.(mp4|webm|mov)(\?|$)/i.test(it.image || ''), portada = video ? '' : it.image;
    const r = it.resenas, cat = catLabel(it.category), autor = `@${it.usuario || 'Cloud'}`;
    const val = r && r.n ? `<p class="r2-val">${estrella}<b>${nota(r)}</b><span>(${esc(cuenta(r.n))})</span></p>` : '';
    const a = el('article', 'r2-card r2-card-' + tipo);
    a.dataset.id = it._id; a.tabIndex = 0;
    a.setAttribute('aria-label', `${it.title || 'Publicación'}, ${cat}${r && r.n ? `, ${nota(r)} de 5` : ''}`);
    const corazon = `<button type="button" class="tile-fav-quick${esFav ? ' active' : ''}" data-id="${esc(it._id)}" aria-label="${esFav ? 'Quitar de favoritos' : 'Añadir a favoritos'}"><ion-icon name="${esFav ? 'heart' : 'heart-outline'}"></ion-icon></button>`;
    const tam = tipo === 'dest' ? CLD_DESTACADA : CLD_TILE_FEED;
    if (tipo === 'dest') a.innerHTML = `<div class="r2-cover">${img(portada, tam, 'r2-cover-img')}</div><i class="r2-velo" aria-hidden="true"></i>
      <div class="r2-info"><b class="r2-t">${esc(it.title || 'Sin título')}</b><small>${esc(cat)} · ${esc(autor)}</small>${val || '<p class="r2-val r2-sin">Sin reseñas aún</p>'}</div>
      ${corazon}<span class="r2-abrir" aria-hidden="true"><ion-icon name="chevron-forward"></ion-icon></span>`;
    else if (tipo === 'rec') a.innerHTML = `<div class="r2-cover">${img(portada, CLD_DESTACADA, 'r2-cover-img')}</div><i class="r2-velo" aria-hidden="true"></i>
      <div class="r2-info"><span class="r2-porque">${esc(R2.porque || cat)}</span><b class="r2-t">${esc(it.title || 'Sin título')}</b><small>${esc(cat)} · ${esc(autor)}</small>${val}</div>`;
    else a.innerHTML = `<div class="r2-cover">${img(portada, tam, 'r2-cover-img')}</div><i class="r2-velo" aria-hidden="true"></i>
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
    lista.forEach(it => track.appendChild(tarjeta(it, tipo)));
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
  let origen = null;
  function continuidad() {
    const sheet = $('#detail-sheet'); if (!sheet || typeof window.openDetail !== 'function') return;
    const abrirOrig = window.openDetail, cerrarOrig = window.closeDetail;
    let activa = null, vivos = [];   // tarjeta de origen de la ficha abierta · animaciones y clones en curso
    const puede = () => typeof sheet.animate === 'function' && !quieto() && 'clipPath' in sheet.style;
    const visible = c => { if (!c || !c.isConnected) return false; const r = c.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
    // La tarjeta de origen solo se oculta mientras dura un trayecto: cualquier interrupción la devuelve
    const limpiar = () => { vivos.forEach(x => x.cancel ? x.cancel() : x.remove()); vivos = []; sheet.style.transition = ''; abriendo = false; d.querySelectorAll('.r2-origen').forEach(c => c.classList.remove('r2-origen')); };
    d.addEventListener('click', e => { const c = e.target.closest?.('#output [data-id]'); if (c) origen = { el: c.closest('.r2-card, .game-tile') || c, t: performance.now() }; }, true);
    const partes = c => ({ portada: c.querySelector('.r2-cover, .thumb-wrap') || c, titulo: c.querySelector('.r2-t, .tile-title') });
    const destino = () => DESTINOS.portada.map(s => $(s, sheet)).find(n => n && n.getBoundingClientRect().width > 8);
    const clon = (r, radio) => { const g = el('div', 'r2-ghost'); Object.assign(g.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: radio }); d.body.appendChild(g); vivos.push(g); return g; };
    const hacia = (a, b, uni) => `translate(${b.left - a.left}px,${b.top - a.top}px) scale(${uni ? b.height / a.height : b.width / a.width},${b.height / a.height})`;   // uni: el texto no se deforma
    const radioHoja = () => parseFloat(getComputedStyle(sheet).borderTopLeftRadius) || 0;
    const recorte = (s, c, k = 1, rad = 22) => {   // la ficha recortada al rectángulo de la tarjeta (k: compresión/rebote)
      const w = c.width * k, h = c.height * k, l = c.left + (c.width - w) / 2, t = c.top + (c.height - h) / 2;
      return `inset(${Math.max(0, t - s.top)}px ${Math.max(0, s.right - l - w)}px ${Math.max(0, s.bottom - t - h)}px ${Math.max(0, l - s.left)}px round ${rad}px)`;
    };

    const rect = n => n ? n.getBoundingClientRect() : null;
    const medir = () => ({ s: rect(sheet), dest: rect(destino()), dT: rect($(DESTINOS.titulo, sheet)) });
    function animar(card, abrir, m = medir()) {
      card.classList.remove('r2-press', 'r2-release', 'r2-tilt'); card.style.transition = 'none';   // se mide en reposo: la compresión y el rebote los hace ya la trayectoria
      card.style.removeProperty('--rx'); card.style.removeProperty('--ry');
      const p = partes(card), cR = card.getBoundingClientRect(), { s, dest, dT } = m;
      const radC = parseFloat(getComputedStyle(card).borderTopLeftRadius) || 22, radS = radioHoja();
      requestAnimationFrame(() => { card.style.transition = ''; });
      const dur = abrir ? M.abrir : M.cerrar;
      // Apertura: el rebote de la tarjeta (1,03) empuja la expansión, que se pasa ligeramente y se asienta (física elástica)
      const ease = abrir ? 'cubic-bezier(.22,1.16,.36,1)' : 'cubic-bezier(.4,0,.2,1)';
      const op = { duration: dur, easing: 'linear', fill: 'both' };
      const lleno = `inset(0px 0px 0px 0px round ${radS}px)`;
      // Una sola trayectoria: comprimida (contacto) → rebote → expansión. Al cerrar, la inversa.
      const forma = abrir
        ? [{ clipPath: recorte(s, cR, .955, radC), opacity: 1, transform: 'none', visibility: 'visible', easing: 'cubic-bezier(.3,0,.4,1)' }, { offset: .16, clipPath: recorte(s, cR, 1.03, radC), opacity: 1, transform: 'none', visibility: 'visible', easing: ease }, { clipPath: lleno, opacity: 1, transform: 'none', visibility: 'visible' }]
        : [{ clipPath: lleno, opacity: 1, transform: 'none', visibility: 'visible', pointerEvents: 'none', easing: ease }, { offset: .86, clipPath: recorte(s, cR, 1.015, radC), opacity: 1, transform: 'none', visibility: 'visible', pointerEvents: 'none', easing: 'ease-out' }, { clipPath: recorte(s, cR, 1, radC), opacity: 0, transform: 'none', visibility: 'visible', pointerEvents: 'none' }];
      const a = sheet.animate(forma, op); a.id = 'r2'; vivos.push(a); abriendo = abrir;
      sheet.classList.toggle('r2-entrando', abrir); sheet.classList.toggle('r2-saliendo', !abrir);
      // Elementos compartidos: la portada y el título viajan entre la tarjeta y su sitio en la ficha
      const viaje = (o, dst, radio, html0, uni) => {
        if (!o || !dst) return;
        const oR = o.getBoundingClientRect(), dR = dst; if (!oR.width || !dR.width) return;
        const g = clon(oR, radio); g.innerHTML = html0;
        const k = abrir
          ? [{ transform: 'scale(.955)', opacity: 1 }, { offset: .16, transform: 'scale(1.03)', opacity: 1, easing: ease }, { offset: .85, opacity: 1 }, { transform: hacia(oR, dR, uni), opacity: 0 }]
          : [{ transform: hacia(oR, dR, uni), opacity: 0, easing: ease }, { offset: .2, opacity: 1 }, { offset: .86, transform: 'scale(1.015)', opacity: 1 }, { transform: 'none', opacity: 1 }];
        vivos.push(g.animate(k, op));
      };
      const src = p.portada.querySelector('img')?.currentSrc || p.portada.querySelector('img')?.src || '';
      viaje(p.portada, dest, getComputedStyle(p.portada).borderRadius, src ? `<img src="${esc(src)}" alt="">` : '');
      if (p.titulo && dT) viaje(p.titulo, dT, '0', `<b style="font:${esc(getComputedStyle(p.titulo).font)}">${esc(p.titulo.textContent)}</b>`, true);
      card.classList.add('r2-origen');
      a.finished.then(limpiar).catch(() => {}).finally(() => { if (abrir) abriendo = false; sheet.classList.remove('r2-entrando', 'r2-saliendo'); });
    }

    // El botón de cerrar y el fondo llaman a la función original: se redirigen aquí para que el cierre sea el inverso
    let enCierre = false, abriendo = false;
    // Un segundo toque mientras la ficha aún se despliega cae sobre el fondo: no debe cerrarla
    for (const s2 of ['#ds-close', '#detail-overlay']) $(s2)?.addEventListener('click', e => { e.stopImmediatePropagation(); if (!(abriendo && s2 === '#detail-overlay')) window.closeDetail(); }, true);
    d.addEventListener('keydown', e => { if (e.key === 'Escape' && sheet.classList.contains('open') && !d.querySelector('dialog[open], .modal.show, .modal.active') && !d.body.classList.contains('nx-open')) { e.preventDefault(); window.closeDetail(); } });
    window.addEventListener('ug:detalle-cerrado', () => { if (!enCierre) { limpiar(); activa = null; } });
    window.openDetail = function (it) {
      limpiar(); activa = null;
      const o = origen && it && origen.el.dataset.id === it._id && performance.now() - origen.t < 600 ? origen.el : null;
      origen = null;
      const r = abrirOrig.apply(this, arguments);
      vestir(it);
      if (o && puede() && visible(o) && sheet.classList.contains('open')) {
        sheet.style.transition = 'none';   // la posición final se mide sin la transición propia de la ficha
        activa = o; animar(o, true);
      }
      return r;
    };
    window.closeDetail = function () {
      const abierta = sheet.classList.contains('open'), id = activa?.dataset.id;
      limpiar();
      // Si la tarjeta de origen ya no está (se repintó el catálogo), se busca la misma publicación en pantalla
      const card = abierta && puede() ? [activa, ...(id ? d.querySelectorAll(`#output [data-id="${CSS.escape(id)}"]`) : [])].find(c => c && c.matches?.('.r2-card, .game-tile') && visible(c)) : null;
      activa = null;
      if (!card) return cerrarOrig.apply(this, arguments);
      const fin = animar.bind(null, card, false, medir(card));   // se mide con la ficha aún abierta
      enCierre = true; let r; try { r = cerrarOrig.apply(this, arguments); } finally { enCierre = false; }
      fin();
      return r;
    };
  }

  // ── Ficha: portada cinematográfica, barra superior, datos, descripción y barra «Obtener» ──────────
  // Solo reorganiza y viste la ficha existente: cada botón nuevo delega en el control original (misma lógica).
  function ficha() {
    const sheet = $('#detail-sheet'), scroll = sheet && $('.sheet-scroll', sheet); if (!scroll) return;
    sheet.classList.add('r2-ficha');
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
  function vestir(it) {
    const sheet = $('#detail-sheet'); if (!sheet || !it || !sheet.classList.contains('r2-ficha')) return;
    sheet.dataset.r2Id = it._id;
    sheet.classList.remove('r2-desc-abierta');
    const mas = $('#r2-ds-vermas'); if (mas) { mas.setAttribute('aria-expanded', 'false'); mas.firstChild.textContent = 'Ver más '; }
    const video = it.category === 'Video';
    sheet.classList.toggle('r2-ds-video', video);
    // Portada: la imagen de la publicación (en videos, su fotograma); el reproductor sigue en la galería
    const m = it.image || '', hero = $('#r2-ds-hero img');
    const src = isYouTubeUrl(m) ? getYouTubeThumbnail(m) : ugEsVideoArchivo(m) ? (ugVideoThumb(m) || '') : (m ? cldOpt(m, CLD_DESTACADA) : '');
    if (hero) { hero.onerror = () => { hero.onerror = null; hero.src = window.UG_PH; }; hero.src = src || window.UG_PH; }
    // El autor va junto al título (su clic sigue abriendo el perfil: el manejador está en el propio elemento)
    const autor = $('#ds-author'), area = $('.sheet-title-area', sheet); if (autor && area && autor.parentNode !== area) area.appendChild(autor);
    const cerrar = $('#ds-close'); if (cerrar) { cerrar.setAttribute('aria-label', 'Volver'); $('ion-icon', cerrar)?.setAttribute('name', 'chevron-back'); }
    // La descarga de siempre (página puente, atribución y anuncios intactos) pasa a la barra inferior
    const dl = $('#ds-download'), cta = $('#r2-ds-cta');
    if (dl && cta && dl.parentNode !== cta) cta.insertBefore(dl, cta.firstChild);
    if (dl && !video) dl.innerHTML = '<ion-icon name="download-outline" aria-hidden="true"></ion-icon><span>Obtener</span>';
    const favOrig = $('#ds-btn-fav'), on = !!favOrig?.classList.contains('fav-active'), favB = $('#r2-ds-fav');
    if (favB) { favB.classList.toggle('on', on); favB.setAttribute('aria-pressed', on); $('ion-icon', favB).setAttribute('name', on ? 'heart' : 'heart-outline'); }
    const scroll = $('.sheet-scroll', sheet); if (scroll) scroll.scrollTop = 0;
    // «Ver más» solo cuando la descripción no cabe en dos líneas
    requestAnimationFrame(() => { const de = $('#ds-desc'), h = $('#r2-ds-desc-h'), vacio = !de || !de.textContent.trim(); if (h) h.hidden = vacio; if (mas) mas.hidden = vacio || de.scrollHeight <= de.clientHeight + 2; });
  }

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', montar); else montar();
})();
