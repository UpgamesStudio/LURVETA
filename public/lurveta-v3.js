/* Lurveta v3 — rediseño móvil aprobado. Capa de presentación sobre la plataforma real:
   · html.lv3 activa lurveta-v3.css (localStorage «lv3» = "0" la apaga en ese navegador).
   · Tipografías del diseño (Instrument Serif + Inter Tight) y color de la barra del sistema.
   · Biblioteca: saludo del Inicio, pestañas Home · Explorar · Blog · Video, título de Explorar, barra de Nexa
     abajo (busca con Nexa en todo el catálogo; la estrella abre el chat) y entrada animada de cada pantalla.
   Todo llama a las funciones que ya existen (R2, switchTab, UGVideos, nxToggle, buscador con Nexa); no hay datos
   de ejemplo ni rutas nuevas. Si este archivo no carga, la plataforma sigue igual que antes. */
(function () {
  'use strict';
  const d = document, html = d.documentElement;
  let apagado = false;
  try { apagado = localStorage.getItem('lv3') === '0'; } catch (_) {}
  if (apagado) return;
  html.classList.add('lv3');

  // ── Tipografías del diseño ──
  const FUENTES = 'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter+Tight:wght@400;500;600;700&display=swap';
  if (!d.querySelector('link[data-v3-fuentes]')) {
    const l = d.createElement('link'); l.rel = 'stylesheet'; l.href = FUENTES; l.dataset.v3Fuentes = '';
    (d.head || html).appendChild(l);
  }

  // ── Color de la barra del sistema (lurveta-one.js lo pinta antes; aquí se ajusta a la v3) ──
  const barra = () => { const m = d.querySelector('meta[name="theme-color"]'); if (m) m.content = html.dataset.modo === 'claro' ? '#F4F1EC' : '#07070A'; };
  barra();
  addEventListener('ug:modo', () => setTimeout(barra, 0));
  addEventListener('pageshow', () => setTimeout(barra, 0));

  const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = d) => r.querySelector(s);
  const svg = {
    nexa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5c.7 5.4 3 8.3 9 9-6 .7-8.3 3.6-9 9-.7-5.4-3-8.3-9-9 6-.7 8.3-3.6 9-9z"/></svg>',
    ir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/></svg>',
  };
  const usuario = () => { try { return localStorage.getItem('token') && localStorage.getItem('user_admin') || ''; } catch (_) { return ''; } };

  /** Saludo del Inicio: por la hora del día y con el nombre de usuario si hay sesión. */
  function saludo() {
    const u = usuario(), h = new Date().getHours();
    if (!u) return 'Hola. Estás explorando sin cuenta.';
    return `${h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'}, ${u}.`;
  }

  function biblioteca() {
    const body = d.body, main = $('#main-view'), banner = $('#r2-banner');
    if (!main || !banner) return;

    // Saludo (en el lugar del distintivo del banner, que ya existe en el HTML)
    const chip = $('.r2-chip', banner);
    const pintarSaludo = () => { if (chip) chip.textContent = saludo(); };
    pintarSaludo();
    addEventListener('storage', e => { if (e.key === 'token' || e.key === 'user_admin') pintarSaludo(); });

    // Pestañas Home · Explorar · Blog · Video
    const tabs = d.createElement('nav');
    tabs.className = 'v3-tabs'; tabs.setAttribute('aria-label', 'Secciones');
    const TABS = [['home', 'Home'], ['explorar', 'Explorar'], ['blog', 'Blog'], ['video', 'Video']];
    tabs.innerHTML = TABS.map(([k, t]) => `<button type="button" data-v3-tab="${k}">${t}</button>`).join('');
    const titulo = d.createElement('h1');
    titulo.className = 'v3-explorar-t'; titulo.textContent = 'Explorar'; titulo.setAttribute('aria-hidden', 'true');
    const cats = $('#r2-cats');
    banner.after(tabs);
    tabs.after(titulo);
    if (cats && titulo.nextElementSibling !== cats) titulo.after(cats);
    const marcar = () => {
      const k = body.classList.contains('r2-explora') ? 'explorar' : 'home';
      tabs.querySelectorAll('button').forEach(b => { if (b.dataset.v3Tab === k) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    };
    tabs.addEventListener('click', e => {
      const b = e.target.closest('button[data-v3-tab]'); if (!b) return;
      const k = b.dataset.v3Tab, R2 = window.R2;
      if (k === 'home') R2?.inicio ? R2.inicio() : window.switchTab?.('main');
      else if (k === 'explorar') R2?.explorar ? R2.explorar() : window.switchTab?.('main');
      else if (k === 'blog') window.switchTab?.('new');
      else if (k === 'video') window.UGVideos ? window.UGVideos.abrir() : window.switchTab?.('main');
      marcar();
    });
    marcar();

    // Sugerencia del diseño: un toque la escribe en la barra de Nexa y busca
    const sub = $('.r2-sub', banner);
    const SUGERENCIA = 'juegos de acción offline para Android';
    if (sub) {
      sub.textContent = '';
      const p = d.createElement('button');
      p.type = 'button'; p.className = 'v3-prueba';
      p.innerHTML = 'Prueba: <span></span>'; $('span', p).textContent = SUGERENCIA;
      p.addEventListener('click', () => preguntar(SUGERENCIA));
      sub.appendChild(p);
    }

    // Barra de Nexa: abajo, sobre el menú inferior
    const form = d.createElement('form');
    form.className = 'v3-nexa'; form.setAttribute('role', 'search'); form.hidden = true;
    form.innerHTML = `<button type="button" class="v3-nx-chat" aria-label="Abrir el chat de Nexa">${svg.nexa}</button>
      <label class="v3-oculto" for="v3-nx-q">Escríbele a Nexa</label>
      <input id="v3-nx-q" type="search" enterkeyhint="search" autocomplete="off" maxlength="200" placeholder="¿Qué estás buscando?">
      <button type="submit" class="v3-nx-ir" aria-label="Preguntar a Nexa">${svg.ir}</button>`;
    body.appendChild(form);
    const input = $('#v3-nx-q', form);
    $('.v3-nx-chat', form).addEventListener('click', () => { if (typeof window.nxToggle === 'function') window.nxToggle(); });
    form.addEventListener('submit', e => { e.preventDefault(); preguntar(input.value); });

    /** Busca con Nexa en todo el catálogo: el mismo camino que el buscador de la cabecera (upgames-nexus-plus.js). */
    function preguntar(texto) {
      const q = String(texto || '').trim().slice(0, 200);
      if (!q) { input.focus(); return; }
      input.value = q; input.blur();
      if ((body.dataset.tab || 'main') !== 'main') window.switchTab?.('main');
      const buscador = $('#buscador');
      if (!buscador) return;
      buscador.value = q;
      buscador.dispatchEvent(new Event('input', { bubbles: true }));
      const nx = $('.nxb-btn');
      if (nx && q.split(/\s+/).filter(Boolean).length >= 1) nx.click();
      const destino = $('.nxb-banner:not([hidden])') || $('#output');
      setTimeout(() => (($('.nxb-banner:not([hidden])') || destino))?.scrollIntoView({ behavior: quieto() ? 'auto' : 'smooth', block: 'start' }), 350);
    }

    // Visible solo en el Inicio/Explorar, sin la ficha, Nexa ni el buscador abiertos
    const ficha = $('#detail-sheet');
    const actualizar = () => {
      const enInicio = (body.dataset.tab || 'main') === 'main' && main.style.display !== 'none';
      const tapado = body.classList.contains('nx-open') || ficha?.classList.contains('open') || body.classList.contains('lv-search-open') || body.classList.contains('vf-open');
      const ver = enInicio && !tapado;
      form.hidden = !ver;
      body.classList.toggle('v3-con-nexa', ver);
      const nav = $('#bottom-nav');
      if (nav) { const r = nav.getBoundingClientRect(); if (r.height) html.style.setProperty('--v3-nav', Math.round(innerHeight - r.top) + 'px'); }
      marcar();
    };
    new MutationObserver(actualizar).observe(body, { attributes: true, attributeFilter: ['class', 'data-tab'] });
    if (ficha) new MutationObserver(actualizar).observe(ficha, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(actualizar).observe(main, { attributes: true, attributeFilter: ['style'] });
    addEventListener('resize', actualizar, { passive: true });
    actualizar(); setTimeout(actualizar, 600);

    // Entrada de cada pantalla (como en el diseño): el Inicio aparece; Perfil, Economía y Favoritos entran de lado
    const VISTAS = { main: '#main-view', new: '#new-view', favs: '#favs-view', profile: '#profile-view', economia: '#economia-view' };
    addEventListener('ug:tab', e => {
      if (quieto()) return;
      const v = $(VISTAS[e.detail] || ''); if (!v || !v.animate) return;
      const lado = /^(favs|profile|economia)$/.test(e.detail);
      requestAnimationFrame(() => v.animate(lado
        ? [{ opacity: 0, transform: 'translateX(48px)' }, { opacity: 1, transform: 'none' }]
        : [{ opacity: 0, transform: 'scale(1.035)', filter: 'blur(8px)' }, { opacity: 1, transform: 'none', filter: 'none' }],
        { duration: 620, easing: 'cubic-bezier(.16,.84,.24,1)' }));
    });
  }

  // Publicar · «Alojar en Lurveta» o «Enlace externo» (radio accesible con flechas)
  d.addEventListener('click', e => {
    const b = e.target.closest?.('.v3-aloj [role="radio"]'); if (!b) return;
    const grupo = b.parentElement;
    grupo.querySelectorAll('[role="radio"]').forEach(x => x.setAttribute('aria-checked', x === b ? 'true' : 'false'));
    const panel = $('#v3-aloj-lurveta'); if (panel) panel.hidden = b.dataset.aloj !== 'lurveta';
  });
  d.addEventListener('keydown', e => {
    const b = e.target.closest?.('.v3-aloj [role="radio"]'); if (!b || !/^Arrow(Up|Down|Left|Right)$/.test(e.key)) return;
    e.preventDefault(); const xs = [...b.parentElement.querySelectorAll('[role="radio"]')];
    const n = xs[(xs.indexOf(b) + (/Up|Left/.test(e.key) ? -1 : 1) + xs.length) % xs.length]; n.focus(); n.click();
  });

  const iniciar = () => { if (d.body?.dataset.lvPage === 'library') biblioteca(); };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
