/* Rediseño 02 · Biblioteca principal: cabecera, banner, categorías, secciones,
 * física de tarjetas y continuidad cinética tarjeta ↔ ficha. Capa autocontenida: si este archivo no
 * carga, la biblioteca sigue pintando las filas anteriores (render() y UGUX.filas comprueban window.R2).
 * La ficha conserva su estructura; este motor solo necesita «origen» (tarjeta) y «destino» (elementos de
 * la ficha en DESTINOS), así que la Etapa 03 puede rediseñarla cambiando únicamente esos selectores. */
(function () {
  'use strict';
  const d = document, html = d.documentElement, $ = (s, r = d) => r.querySelector(s);
  // Parámetros de movimiento, en un solo sitio (ms). Los tiempos de CSS salen de aquí como variables.
  const M = { tilt: 200, press: 100, release: 300, spin: 560, abrir: 480, cerrar: 380, grados: 7 };
  const DESTINOS = { portada: ['#ds-icono', '.sheet-media'], titulo: '#ds-title' };
  const CATS = [['Juego', 'Juegos', 'game-controller-outline'], ['Apps', 'Apps', 'code-slash-outline'], ['Mod', 'Mods', 'cube-outline'], ['Software', 'Software', 'layers-outline'], ['Recursos', 'Recursos', 'grid-outline']];
  const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = (tag, cls, htmlStr) => { const e = d.createElement(tag); if (cls) e.className = cls; if (htmlStr != null) e.innerHTML = htmlStr; return e; };
  const items = () => (typeof todosLosItems !== 'undefined' ? todosLosItems : []);
  const item = id => items().find(i => i._id === id) || (typeof filteredItems !== 'undefined' ? filteredItems.find(i => i._id === id) : null);

  const ORDEN = { semana: i => i.descargasSemana || 0, descargas: i => i.descargasEfectivas || 0, nuevo: i => +new Date(i.createdAt || 0) };
  const R2 = window.R2 = {
    M, explora: false, orden: '',
    ordenar: l => ORDEN[R2.orden] ? [...l].sort((a, b) => ORDEN[R2.orden](b) - ORDEN[R2.orden](a)) : l,
    nombreCat: c => c === 'Recursos' ? 'Recursos' : '',
    seccion, explorar, inicio,
  };

  // ── Tarjetas ────────────────────────────────────────────────────────────────────────────────
  const necesitaFicha = it => it.category === 'Video' || it.linkStatus === 'caido' || !!it.serieInfo || !!it.serie?.clave;
  function enlaceDescarga(it) {   // el mismo enlace que arma la ficha (página puente: atribución y anuncios intactos)
    const media = [it.image, ...(it.images || [])].filter(m => m && m.trim()).find(m => /youtu/i.test(m) || /\.mp4|\.webm|\.mov/i.test(m)) || it.image || '';
    return `puente.html?id=${it._id}&media=${encodeURIComponent(media)}&title=${encodeURIComponent(it.title || '')}`;
  }
  const img = (src, t, cls) => `<img class="${cls}" src="${esc(src ? cldOpt(src, t) : window.UG_PH)}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=window.UG_PH">`;
  function tarjeta(it, pos, grande) {
    const esFav = typeof favIds !== 'undefined' && favIds.includes(it._id);
    const video = /\.(mp4|webm|mov)(\?|$)/i.test(it.image || ''), portada = video ? '' : it.image;
    const r = it.resenas, nota = r && r.n ? ` · <span class="r2-nota"><i aria-hidden="true">★</i> ${Number(r.promedio).toFixed(1).replace('.', ',')} (${fmt(r.n)})</span>` : '';
    const a = el('article', 'r2-card' + (grande ? ' r2-card-g' : ''));
    a.dataset.id = it._id; a.tabIndex = 0;
    a.setAttribute('aria-label', `${it.title || 'Publicación'}, ${catLabel(it.category)}${pos ? `, puesto ${pos}` : ''}`);
    a.innerHTML = `<div class="r2-cover">${img(portada, grande ? CLD_DESTACADA : CLD_TILE_FEED, 'r2-cover-img')}</div>
      ${pos ? `<span class="r2-rank">#${pos}</span>` : ''}
      <button type="button" class="tile-fav-quick${esFav ? ' active' : ''}" data-id="${esc(it._id)}" aria-label="${esFav ? 'Quitar de favoritos' : 'Añadir a favoritos'}"><ion-icon name="${esFav ? 'heart' : 'heart-outline'}"></ion-icon></button>
      <div class="r2-info">${grande ? img(it.icono || portada, CLD_TILE_FEED, 'r2-ico') : ''}
        <div class="r2-txt"><b class="r2-t">${esc(it.title || 'Sin título')}</b><small>${esc(catLabel(it.category))}${nota}</small></div>
        <a class="r2-dl" href="${esc(enlaceDescarga(it))}" target="_blank" rel="noopener" aria-label="Descargar ${esc(it.title || '')}"><ion-icon name="cloud-download-outline"></ion-icon></a>
      </div>`;
    // El ajuste del carrusel (scroll-snap) va en la envoltura: así comprimir o inclinar la tarjeta no lo descoloca
    const li = el('div', 'r2-item'); li.setAttribute('role', 'listitem'); li.appendChild(a);
    return li;
  }
  function seccion({ id, icono, titulo, sub, items: lista, grande, orden }) {
    if (!lista || lista.length < 3) return null;
    const s = el('section', 'r2-sec r2-sec-' + id);
    s.setAttribute('aria-label', titulo);
    s.innerHTML = `<div class="r2-sec-h"><span class="r2-sec-ico" aria-hidden="true"><ion-icon name="${icono}"></ion-icon></span>
      <div class="r2-sec-t"><h2>${esc(titulo)}</h2><small>${esc(sub || '')}</small></div>
      <button type="button" class="r2-vertodo" data-orden="${orden}" aria-label="Ver todo: ${esc(titulo)}">Ver todo <ion-icon name="chevron-forward" aria-hidden="true"></ion-icon></button></div>
      <div class="r2-track" role="list"></div>`;
    const track = $('.r2-track', s);
    lista.forEach((it, i) => track.appendChild(tarjeta(it, grande ? i + 1 : 0, grande)));
    return s;
  }

  // ── Modos Inicio / Explorar y categorías ───────────────────────────────────────────────────────
  function pintar() {
    const q = $('#buscador'); if (q) q.value = '';
    const c = typeof activeCategory !== 'undefined' ? activeCategory : '';
    filteredItems = c ? items().filter(i => ugEnCat(i)) : items().filter(i => i.category !== 'Video');
    d.querySelectorAll('#category-row .chip').forEach(x => x.classList.toggle('active', (x.dataset.cat || '') === c));
    d.querySelectorAll('#r2-cats .r2-cat').forEach(x => { const on = !R2.explora && x.dataset.cat === c; x.classList.toggle('active', on); x.setAttribute('aria-pressed', on); });
    render(filteredItems);
  }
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

    const av = el('button', 'r2-avatar', '<ion-icon name="person" aria-hidden="true"></ion-icon>');
    av.type = 'button'; av.id = 'r2-avatar'; av.setAttribute('aria-label', 'Mi perfil');
    av.addEventListener('click', () => switchTab('profile'));
    header.appendChild(av);
    const ponerAvatar = url => {
      av.querySelector('img')?.remove();
      if (!url) return;
      const i = new Image(); i.alt = ''; i.onerror = () => i.remove(); i.src = cldOpt(url, 'c_fill,w_96,h_96,q_auto,f_auto'); av.appendChild(i);
    };
    if (typeof window.pfMostrarAvatar === 'function') { const o = window.pfMostrarAvatar; window.pfMostrarAvatar = function (u) { ponerAvatar(u); return o.apply(this, arguments); }; }

    const banner = el('section', 'r2-banner', `<div class="r2-banner-txt">
        <span class="r2-chip"><ion-icon name="layers-outline" aria-hidden="true"></ion-icon> Plataforma de Creadores</span>
        <h1>Descubre, crea y apoya el <em>talento independiente</em></h1>
        <p>Juegos · Apps · Mods · Software · Recursos</p>
        <button type="button" class="r2-cta" id="r2-explorar-ahora"><ion-icon name="play" aria-hidden="true"></ion-icon> Explorar ahora <ion-icon name="chevron-forward" aria-hidden="true"></ion-icon></button>
      </div>
      <div class="r2-arte" aria-hidden="true"><span class="r2-vidrio v1"><ion-icon name="code-slash-outline"></ion-icon></span><span class="r2-vidrio v3"><ion-icon name="cube-outline"></ion-icon></span><span class="r2-vidrio v2"><ion-icon name="game-controller-outline"></ion-icon></span></div>`);
    banner.id = 'r2-banner'; banner.setAttribute('aria-label', 'Lurveta, plataforma de creadores');
    const cats = el('div', 'r2-cats', CATS.map(([c, n, i]) => `<button type="button" class="r2-cat" data-cat="${c}" aria-pressed="false"><ion-icon name="${i}" aria-hidden="true"></ion-icon><span>${n}</span></button>`).join(''));
    cats.id = 'r2-cats'; cats.setAttribute('role', 'group'); cats.setAttribute('aria-label', 'Categorías');
    const viejo = $('.lv-home-intro'), modoBtn = $('#ug-modo-btn');
    (fila || main.firstChild).before(banner, cats);
    if (modoBtn) banner.appendChild(modoBtn);   // el interruptor claro/oscuro vivía en la intro anterior
    viejo?.remove();

    $('#r2-explorar-ahora').addEventListener('click', () => explorar());
    cats.addEventListener('click', e => {
      const b = e.target.closest('.r2-cat'); if (!b) return;
      activeCategory = activeCategory === b.dataset.cat ? '' : b.dataset.cat; R2.orden = '';
      const y = scrollY; pintar(); scrollTo(0, y);   // se actualiza en el sitio, sin saltos
    });
    fila?.addEventListener('click', e => { if (e.target.closest('.chip')) R2.orden = ''; }, true);
    const marcar = () => d.querySelectorAll('#r2-cats .r2-cat').forEach(x => { const on = !R2.explora && x.dataset.cat === activeCategory; x.classList.toggle('active', on); x.setAttribute('aria-pressed', on); });
    fila?.addEventListener('click', marcar);   // el buscador universal filtra pulsando estos chips: las categorías de la portada lo reflejan

    const nav = $('#bottom-nav');
    $('[data-tab="main"]', nav)?.addEventListener('click', () => { if (R2.explora || activeCategory) inicio(); });

    $('#output')?.addEventListener('click', alPulsar);
    $('#output')?.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList?.contains('r2-card')) { e.preventDefault(); origen = { el: e.target, t: performance.now() }; const it = item(e.target.dataset.id); if (it) window.openDetail(it); }
    });
    fisica(); continuidad();
  }
  function alPulsar(e) {
    const ver = e.target.closest('.r2-vertodo'); if (ver) return explorar(ver.dataset.orden, activeCategory);
    const c = e.target.closest('.r2-card'); if (!c) return;
    const it = item(c.dataset.id); if (!it) return;
    if (e.target.closest('.tile-fav-quick')) { e.stopPropagation(); return fav(it._id); }
    if (e.target.closest('.r2-dl')) {
      if (!necesitaFicha(it)) { marcarDescargada(it._id); return; }   // el enlace abre la página puente
      e.preventDefault();                                             // series, videos y enlaces caídos se resuelven en la ficha
    }
    window.openDetail(it);
  }

  // ── Física: inclinación (solo con puntero que flota), compresión, rebote y giro de favorito ──────────
  function fisica() {
    const out = $('#output'); if (!out) return;
    const flota = matchMedia('(hover: hover) and (pointer: fine)');
    const SEL = '.r2-card, .r2-cat';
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
      const c = e.target.closest('.r2-card'); if (!c || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0; const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        c.style.setProperty('--ry', (x * M.grados).toFixed(2) + 'deg'); c.style.setProperty('--rx', (-y * M.grados).toFixed(2) + 'deg');
        c.style.setProperty('--bx', ((x + .5) * 100).toFixed(0) + '%');
        c.classList.add('r2-tilt');
      });
    }, { passive: true });
    out.addEventListener('pointerout', e => {
      const c = e.target.closest?.('.r2-card'); if (!c || c.contains(e.relatedTarget)) return;
      c.classList.remove('r2-tilt'); c.style.removeProperty('--rx'); c.style.removeProperty('--ry');
    }, { passive: true });
    // Giro 360°: solo cuando el servidor confirmó que se guardó (fav() emite ug:fav con el resultado real)
    window.addEventListener('ug:fav', e => {
      const { id, on, error } = e.detail || {}; if (!on || error || quieto()) return;
      requestAnimationFrame(() => d.querySelectorAll(`.r2-card[data-id="${CSS.escape(id)}"] .tile-fav-quick`).forEach(b => {   // tras repintar el corazón (ugPintarFav reescribe su clase)
        b.classList.remove('r2-spin'); void b.offsetWidth; b.classList.add('r2-spin');
        b.addEventListener('animationend', () => b.classList.remove('r2-spin'), { once: true });
      }));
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
    const recorte = (s, c, k = 1) => {   // la ficha recortada al rectángulo de la tarjeta (k: compresión/rebote)
      const w = c.width * k, h = c.height * k, l = c.left + (c.width - w) / 2, t = c.top + (c.height - h) / 2;
      return `inset(${Math.max(0, t - s.top)}px ${Math.max(0, s.right - l - w)}px ${Math.max(0, s.bottom - t - h)}px ${Math.max(0, l - s.left)}px round 24px)`;
    };

    const rect = n => n ? n.getBoundingClientRect() : null;
    const medir = () => ({ s: rect(sheet), dest: rect(destino()), dT: rect($(DESTINOS.titulo, sheet)) });
    function animar(card, abrir, m = medir()) {
      card.classList.remove('r2-press', 'r2-release', 'r2-tilt'); card.style.transition = 'none';   // se mide en reposo: la compresión y el rebote los hace ya la trayectoria
      card.style.removeProperty('--rx'); card.style.removeProperty('--ry');
      const p = partes(card), cR = card.getBoundingClientRect(), { s, dest, dT } = m;
      requestAnimationFrame(() => { card.style.transition = ''; });
      const dur = abrir ? M.abrir : M.cerrar, ease = 'cubic-bezier(.2,.8,.2,1)';
      const op = { duration: dur, easing: 'linear', fill: 'both' };
      const lleno = 'inset(0px 0px 0px 0px round 24px)';
      // Una sola trayectoria: comprimida (contacto) → rebote → expansión. Al cerrar, la inversa.
      const forma = abrir
        ? [{ clipPath: recorte(s, cR, .96), opacity: .0, transform: 'none', visibility: 'visible', easing: 'cubic-bezier(.3,0,.4,1)' }, { offset: .2, clipPath: recorte(s, cR, 1.03), opacity: .5, transform: 'none', visibility: 'visible', easing: ease }, { clipPath: lleno, opacity: 1, transform: 'none', visibility: 'visible' }]
        : [{ clipPath: lleno, opacity: 1, transform: 'none', visibility: 'visible', pointerEvents: 'none', easing: ease }, { offset: .82, clipPath: recorte(s, cR, 1.02), opacity: .6, transform: 'none', visibility: 'visible', pointerEvents: 'none', easing: 'ease-out' }, { clipPath: recorte(s, cR, 1), opacity: 0, transform: 'none', visibility: 'visible', pointerEvents: 'none' }];
      const a = sheet.animate(forma, op); a.id = 'r2'; vivos.push(a); abriendo = abrir;
      // Elementos compartidos: la portada y el título viajan entre la tarjeta y su sitio en la ficha
      const viaje = (o, dst, radio, html0, uni) => {
        if (!o || !dst) return;
        const oR = o.getBoundingClientRect(), dR = dst; if (!oR.width || !dR.width) return;
        const g = clon(oR, radio); g.innerHTML = html0;
        const k = [{ transform: abrir ? 'scale(.96)' : hacia(oR, dR, uni), opacity: abrir ? 1 : 0 }, abrir ? { offset: .2, transform: 'scale(1.03)', opacity: 1, easing: ease } : { offset: .25, opacity: 1 }, abrir ? { offset: .8, opacity: 1 } : { offset: .82, transform: 'scale(1.02)', opacity: 1 }, { transform: abrir ? hacia(oR, dR, uni) : 'none', opacity: abrir ? 0 : 1 }];
        if (!abrir) k[0].easing = ease;
        vivos.push(g.animate(k, op));
      };
      const src = p.portada.querySelector('img')?.currentSrc || p.portada.querySelector('img')?.src || '';
      viaje(p.portada, dest, getComputedStyle(p.portada).borderRadius, src ? `<img src="${esc(src)}" alt="">` : '');
      if (p.titulo && dT) viaje(p.titulo, dT, '0', `<b>${esc(p.titulo.textContent)}</b>`, true);
      card.classList.add('r2-origen');
      a.finished.then(limpiar).catch(() => {}).finally(() => { if (abrir) abriendo = false; });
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

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', montar); else montar();
})();
