/* Lurveta v3 — la app del rediseño aprobado, pantalla por pantalla.
   Reproduce la organización, proporciones, navegación y animaciones del diseño v3 (artefacto «Lurveta — Rediseño
   móvil v3») con los datos reales de la plataforma:
   · Inicio (saludo, titular, barra de Nexa abajo), Explorar (categorías, estreno, En tendencia, Catálogo), respuesta
     de Nexa, Publicación (con la transición tarjeta → publicación), menú del Perfil, Blog y Video.
   · Sin barra inferior: se navega con las pestañas Home · Explorar · Blog · Video y con el avatar.
   · Lo que aún vive en las vistas de siempre (Economía, Favoritos, Ajustes, Publicar…) se abre en ellas, con un botón
     para volver a la v3. Todo llama a funciones y rutas que ya existen; no hay datos de ejemplo.
   localStorage «lv3app» = "0" la apaga en ese navegador (diagnóstico). */
(function () {
  'use strict';
  const d = document, html = d.documentElement, body = d.body;
  if (!body || body.dataset.lvPage !== 'library') return;
  let apagada = false;
  try { apagada = localStorage.getItem('lv3') === '0' || localStorage.getItem('lv3app') === '0'; } catch (_) {}
  if (apagada) return;
  html.classList.add('lv3app');

  // ── Utilidades ──────────────────────────────────────────────────────────────
  const A = '#F2A65A';                       // acento del diseño
  const SERIF = "font-family:'Instrument Serif',serif";
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const g = n => (typeof window[n] === 'function' ? window[n] : null);
  const API = () => (typeof API_URL !== 'undefined' ? API_URL : (window.UG_CONFIG?.API_URL || 'https://api.lurveta.com'));
  const ls = k => { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } };
  const tok = () => ls('token');
  const yo = () => (tok() && ls('user_admin')) || '';
  const quieto = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } };
  const items = () => (typeof todosLosItems !== 'undefined' && Array.isArray(todosLosItems) ? todosLosItems : []);
  const nfmt = n => (typeof fmt === 'function' ? fmt(n || 0) : String(n || 0));
  const cat = c => (typeof catLabel === 'function' ? catLabel(c) : (c || 'General'));
  const VIDEO_RE = /\.(mp4|webm|mov|m4v)(\?|$)/i;
  const img = (u, t) => {
    if (!u) return '';
    if (/youtu\.?be/.test(u) && typeof getYouTubeThumbnail === 'function') return getYouTubeThumbnail(u);
    if (VIDEO_RE.test(u)) return typeof ugVideoThumb === 'function' ? (ugVideoThumb(u) || '') : '';
    return typeof cldOpt === 'function' ? cldOpt(u, t || 'c_limit,w_720,q_auto,f_auto') : u;
  };
  const iniciales = s => String(s || '').replace(/[^a-z0-9áéíóúñ ]/gi, ' ').trim().split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase() || String(s || '?').slice(0, 2).toUpperCase();
  async function jget(ruta, ms = 10000) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const h = {}; if (tok()) h.Authorization = `Bearer ${tok()}`;
      const r = await fetch(API() + ruta, { headers: h, signal: ctl.signal });
      const j = await r.json().catch(() => ({}));
      return { ok: r.ok, status: r.status, d: j };
    } catch (_) { return { ok: false, status: 0, d: {} }; } finally { clearTimeout(t); }
  }

  // Trazos de los íconos del diseño (24×24, línea 1.6)
  const P = {
    back: 'M15 5l-7 7 7 7', chev: 'M9 5l7 7-7 7', save: 'M7 3.5h10a1 1 0 011 1V21l-6-4-6 4V4.5a1 1 0 011-1z',
    share: 'M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 001.5 1.5h11A1.5 1.5 0 0019 19v-6.5', dl: 'M12 4v11M7 10.5l5 5 5-5M5 20h14',
    up: 'M12 19V5M5.5 11.5L12 5l6.5 6.5', arrow: 'M5 12h13M13 6l6 6-6 6', user: 'M12 11.5a3.8 3.8 0 100-7.6 3.8 3.8 0 000 7.6zM4.5 20c1.4-3.6 4.2-5.3 7.5-5.3s6.1 1.7 7.5 5.3',
    guest: 'M12 12.3a3.8 3.8 0 100-7.6 3.8 3.8 0 000 7.6zM4.5 20c1.4-3.6 4.2-5.3 7.5-5.3s6.1 1.7 7.5 5.3',
    tools: 'M14.5 6.5a4 4 0 00-5.3 5.3L3.5 17.5l3 3 5.7-5.7a4 4 0 005.3-5.3l-2.6 2.6-2.4-.6-.6-2.4z', chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
    coin: 'M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM14.8 9.2c-.6-.8-1.6-1.2-2.8-1.2-1.7 0-2.8.9-2.8 2 0 2.8 5.8 1.3 5.8 4.1 0 1.1-1.2 2-2.9 2-1.3 0-2.4-.5-3-1.4',
    gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7 7 0 01-2.3 1.3l-.3 2h-4l-.3-2a7 7 0 01-2.3-1.3l-1.9.7-2-3.4 1.6-1.2a7 7 0 010-2.9L3 9.4l2-3.4 1.9.7a7 7 0 012.3-1.3l.3-2h4l.3 2a7 7 0 012.3 1.3l1.9-.7 2 3.4-1.6 1.2a7 7 0 010 2.9z',
    out: 'M14 4.5h4a1.5 1.5 0 011.5 1.5v12a1.5 1.5 0 01-1.5 1.5h-4M10 16l-4-4 4-4M6 12h10',
    bell: 'M6 16.5V11a6 6 0 0112 0v5.5l1.5 2h-15zM10 20.5h4', chat: 'M4 5h16v11H9l-5 4z', heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.4 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z',
    cap: 'M2.5 9L12 4.5 21.5 9 12 13.5zM6.5 11.2V16c1.6 1.6 3.4 2.3 5.5 2.3s3.9-.7 5.5-2.3v-4.8', people: 'M9 11a3.2 3.2 0 100-6.4A3.2 3.2 0 009 11zM3.5 19.5c.9-3.2 3-4.8 5.5-4.8s4.6 1.6 5.5 4.8M16 11.2a2.8 2.8 0 100-5.6M16.5 14.8c2 .4 3.4 1.9 4 4.7',
    compass: 'M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM15.5 8.5l-2 5-5 2 2-5z', star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z',
    device: 'M7 3.5h10v17H7zM11 17.5h2', plus: 'M12 5v14M5 12h14', link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
    flag: 'M5.5 21V4M5.5 4.5h11l-2 4 2 4h-11', edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4', doc: 'M6 3.5h8l4 4v13H6zM13.5 3.5V8H18M9 12.5h6M9 16h6',
    site: 'M4 5.5h16v13H4zM4 9.5h16M8 13h5M8 16h8', live: 'M12 14a2 2 0 100-4 2 2 0 000 4zM7.8 7.8a6 6 0 000 8.4M16.2 7.8a6 6 0 010 8.4M5 5a10 10 0 000 14M19 5a10 10 0 010 14',
    play: 'M7 4.5v15l12-7.5z', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', briefcase: 'M3.5 7.5h17v12h-17zM9 7.5V5.5a1 1 0 011-1h4a1 1 0 011 1v2M3.5 12.5h17',
  };
  const NEXA = '<svg width="{s}" height="{s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5c.7 5.4 3 8.3 9 9-6 .7-8.3 3.6-9 9-.7-5.4-3-8.3-9-9 6-.7 8.3-3.6 9-9z" fill="#B3A8FF"></path></svg>';
  const nexaIc = s => NEXA.replace(/\{s\}/g, s);
  // El aro de Nexa (lurveta-nexa-aro.js), el mismo de la app de Android: sustituye a la estrella en el Inicio y en la conversación
  const NX = window.NexaAro;
  const aroNx = (z, o) => NX ? NX.logo(z, o) : nexaIc(z);
  const ic = (p, s = 20, w = 1.6) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${p}"></path></svg>`;
  const starsSvg = r => [1, 2, 3, 4, 5].map(n => `<svg width="11" height="11" viewBox="0 0 24 24"><path d="M12 2.5l2.9 6.2 6.6.7-5 4.5 1.4 6.6L12 17.2l-5.9 3.3 1.4-6.6-5-4.5 6.6-.7z" fill="${r >= n - 0.25 ? A : 'rgba(255,255,255,.18)'}"></path></svg>`).join('');
  const BTN = 'border:0;font:inherit;cursor:pointer';
  const ROUND = `${BTN};width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(10,9,12,.66);color:#F4F1EC;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)`;

  // ── Estado ──────────────────────────────────────────────────────────────────
  const S = {
    screen: 'home', from: 'home', cat: 'todo', query: '', detail: null, dl: 'idle', follow: null,
    nexa: { q: '', thinking: false, texto: '', bloques: [], acciones: [], lurs: null, items: [], error: '', code: '' }, nxHilo: [], nxCargado: false, filt: {},
    page: null, saldo: null, blog: null, vivos: null, legado: false, ghost: null,
  };
  const SIDE = new Set(['profile', 'page', 'economy', 'tools', 'settings', 'business']);   // pantallas que entran deslizándose de lado

  // ── Datos: publicación → tarjeta del diseño ────────────────────────────────
  function chipsDe(it) {
    const ex = it.extraData || {}, c = [cat(it.category).toUpperCase()];
    const seg = ex.plataforma || ex.so || ex['juego-base'] || ex['tipo-herramienta'] || ex['tipo-opt'] || '';
    if (seg && String(seg).length <= 18) c.push(String(seg).toUpperCase());
    if (it.serieInfo?.partes > 1) c.push(`${it.serieInfo.partes} PARTES`);
    return c.slice(0, 2);
  }
  function tarjeta(it, i) {
    const r = it.resenas && it.resenas.n ? +it.resenas.promedio || 0 : null;
    return {
      id: it._id, title: it.serieInfo?.base || it.title || 'Sin título', creator: it.usuario ? '@' + it.usuario : 'Lurveta',
      img: img(it.image, 'c_fill,g_auto,w_520,h_700,q_auto,f_auto') || window.UG_PH || '', pos: '50% 35%', chips: chipsDe(it),
      rating: r, delay: (0.12 + i * 0.07).toFixed(2) + 's', dls: it.descargasEfectivas || 0, raw: it,
    };
  }
  const valoracion = (c, size) => c.rating !== null
    ? `<span style="display:flex;align-items:center;gap:6px;font-size:${size};color:#EDE8E0"><span style="display:flex;gap:2px" aria-hidden="true">${starsSvg(c.rating)}</span>${c.rating.toFixed(1).replace('.', ',')}</span>`
    : `<span style="display:flex;align-items:center;gap:6px;font-size:${size};color:#EDE8E0">${nfmt(c.dls)} descarga${c.dls === 1 ? '' : 's'}</span>`;
  function cardHTML(c, w, h, tsize) {
    return `<button class="v3-press v3-rise" data-a="abrir" data-id="${esc(c.id)}" aria-label="Abrir ${esc(c.title)}" style="position:relative;flex:none;width:${w};height:${h};border:0;padding:0;border-radius:20px;overflow:hidden;background:#121116;color:#F4F1EC;font:inherit;text-align:left;cursor:pointer;scroll-snap-align:start;box-shadow:0 22px 40px -22px rgba(0,0,0,.95),inset 0 0 0 1px rgba(255,255,255,.07);animation-delay:${c.delay}">
<img src="${esc(c.img)}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=window.UG_PH||''" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:${c.pos}">
<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,7,10,0) 30%,rgba(7,7,10,.55) 62%,rgba(7,7,10,.96) 100%)"></div>
<div style="position:absolute;top:12px;left:12px;right:12px;display:flex;flex-wrap:wrap;gap:5px">${c.chips.map(x => `<span style="padding:5px 8px;border-radius:999px;background:rgba(7,7,10,.74);border:1px solid rgba(255,255,255,.14);font-size:9px;font-weight:600;letter-spacing:.1em">${esc(x)}</span>`).join('')}</div>
<div style="position:absolute;left:14px;right:14px;bottom:14px;display:flex;flex-direction:column;gap:5px">
<span style="${SERIF};font-size:${tsize};line-height:.98;letter-spacing:-.01em;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(c.title)}</span>
<span style="font-size:11.5px;color:#B8B1A8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.creator)}</span>
${valoracion(c, '11.5px')}
</div>
</button>`;
  }
  const catalogo = () => items().filter(i => i.category !== 'Video' && i.title);
  // ── Nexa para Android en el catálogo (pedido de Jhonatan, 26 dic 2026) ──────
  // Va fija aquí y no como publicación: no se cuenta en totales ni páginas, no lleva descargas ni estrellas, y no se puede borrar por accidente.
  // Sale siempre: «MUY PRONTO» mientras la descarga esté cerrada o el servidor no conteste, y «BETA» cuando diga que está abierta.
  // El cambio es en el sitio, sin repintar. La descarga vive en /nexa/ (no hay otra copia del APK).
  let nexaAbierta = false;
  const nexaSello = () => (nexaAbierta ? 'BETA' : 'MUY PRONTO'), nexaVoz = () => `${NEXA_APP.title}, ${nexaSello().toLowerCase()}. ${NEXA_APP.lema}`;
  const nexaFrase = () => (nexaAbierta ? 'Aquí está Nexa para Android.' : 'Nexa para Android llega muy pronto.');
  const NEXA_APP = { title: 'Nexa para Android', lema: 'Pídeselo hablando. Lo hace en tu celular.', img: '/public/nexa/app.svg', ancha: '/public/nexa/app-ancha.svg', url: '/nexa/' };
  const pideNexa = q => /^(?:(?:la |el |una? )?(?:app|aplicacion|apk|asistente|descargar?|bajar?|instalar?)(?: (?:la |el )?(?:app|aplicacion|apk|asistente))?(?: de)? )?nexa(?: (?:app|apk|aplicacion|beta|(?:para |de )?(?:android|(?:el |mi )?celular)))*$/.test(String(q || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
  const cardNexa = (w, h, tsize, delay = '0.12s') => `<a class="v3-press v3-rise" data-nexa-app href="${NEXA_APP.url}" aria-label="${nexaVoz()}" style="position:relative;display:block;flex:none;width:${w};height:${h};border-radius:20px;overflow:hidden;background:#121116;color:#F4F1EC;font:inherit;text-align:left;text-decoration:none;scroll-snap-align:start;box-shadow:0 22px 40px -22px rgba(0,0,0,.95),inset 0 0 0 1px rgba(255,255,255,.07);animation-delay:${delay}">
<img src="${NEXA_APP.img}" alt="" decoding="async" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 35%">
<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,7,10,0) 30%,rgba(7,7,10,.55) 62%,rgba(7,7,10,.96) 100%)"></div>
<div style="position:absolute;top:12px;left:12px;right:12px;display:flex;flex-wrap:wrap;gap:5px">${[cat('Apps').toUpperCase(), nexaSello()].map((x, i) => `<span${i ? ' data-nexa-sello' : ''} style="padding:5px 8px;border-radius:999px;background:rgba(7,7,10,.74);border:1px solid rgba(255,255,255,.14);font-size:9px;font-weight:600;letter-spacing:.1em">${esc(x)}</span>`).join('')}</div>
<div style="position:absolute;left:14px;right:14px;bottom:14px;display:flex;flex-direction:column;gap:5px">
<span style="${SERIF};font-size:${tsize};line-height:.98;letter-spacing:-.01em">${NEXA_APP.title}</span>
<span style="font-size:11.5px;line-height:1.35;color:#B8B1A8">${NEXA_APP.lema}</span>
</div>
</a>`;
  async function verSiNexaAbrio() {
    const r = await jget(`/nexus/publica?nexa_c=publica&zona=${encodeURIComponent(zonaDe())}`, 8000).catch(() => null);
    if (!(r && r.ok && r.d && r.d.abierta === true && r.d.version)) return;
    const antes = nexaFrase(); nexaAbierta = true;
    d.querySelectorAll('[data-nexa-app]').forEach(x => { x.setAttribute('aria-label', nexaVoz()); x.querySelector('[data-nexa-sello]').textContent = nexaSello(); });
    if (S.nexa.texto === antes) { S.nexa.texto = nexaFrase(); if (S.screen === 'nexa') pintar({ sinAnim: true, mantener: true }); }
  }
  const CATS = [['todo', 'Todo'], ['Juego', 'Juegos'], ['Mod', 'Mods'], ['Apps', 'Apps'], ['Software', 'Software'], ['Ajustes', 'Herramientas'], ['Optimizacion', 'Optimización']];

  // ── Piezas comunes ──────────────────────────────────────────────────────────
  const esBiz = () => { try { const e = window.LurvetaBusiness && window.LurvetaBusiness.estado(); return !!(yo() && e && e.modo === 'business'); } catch (_) { return false; } };
  function header() {
    const u = yo();
    const av = u ? esc(iniciales(u)) : ic(P.guest, 20);
    return `<header style="display:flex;align-items:center;justify-content:space-between;height:72px">
<span style="display:flex;align-items:center;gap:10px"><img src="icons/logo-lurveta.svg?v=2" alt="Lurveta" width="116" height="22" style="display:block;width:116px;height:22px">${esBiz() ? `<span style="font-size:9px;font-weight:600;letter-spacing:.16em;padding:4px 7px;border-radius:6px;color:#0B0A0C;background:${A}">BUSINESS</span>` : ''}</span>
<button data-a="perfil" aria-label="Abrir perfil"${u ? ` data-av="${esc(u)}"` : ''} style="${BTN};width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;padding:0;background:${u ? '#1E1B22' : '#141318'};color:#F4F1EC;font-size:13px;font-weight:600;letter-spacing:.04em;box-shadow:0 0 0 1px rgba(255,255,255,.14),0 0 0 4px #07070A,0 0 0 5px rgba(242,166,90,.35)">${av}</button>
</header>`;
  }
  function tabs(cur) {
    const T = [['home', 'Home'], ['explore', 'Explorar'], ['blog', 'Blog'], ['video', 'Video']];
    return `<nav aria-label="Secciones" style="display:flex;gap:22px;border-bottom:1px solid rgba(255,255,255,.07)">${T.map(([k, l]) =>
      `<button data-a="ir" data-s="${k}"${cur === k ? ' aria-current="page"' : ''} style="${BTN};background:none;padding:12px 0 13px;font-size:14px;font-weight:500;color:${cur === k ? '#F4F1EC' : '#8E8880'};box-shadow:inset 0 -2px 0 ${cur === k ? A : 'transparent'};transition:color .3s ease,box-shadow .3s ease">${l}</button>`).join('')}</nav>`;
  }
  const fila = (m) => `<button data-a="${m.a}"${m.data || ''} style="${BTN};display:flex;align-items:center;gap:14px;width:100%;min-height:${m.h || 62}px;padding:0 4px;background:none;color:#F4F1EC;text-align:left;border-bottom:1px solid rgba(255,255,255,.07)"><span style="flex:none;width:36px;height:36px;border-radius:11px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.05);color:${m.ic || '#F4F1EC'}">${ic(m.path, 19)}</span><span style="flex:1;display:flex;flex-direction:column;gap:2px"><span style="font-size:15px;font-weight:500;color:${m.color || '#F4F1EC'}">${esc(m.label)}</span>${m.badge ? `<span style="font-size:12px;color:${A}">Próximamente</span>` : m.sub ? `<span style="font-size:12px;color:#8E8880">${esc(m.sub)}</span>` : ''}</span><span style="color:#6E6962">${ic(P.chev, 20)}</span></button>`;
  const titSec = (t, r) => `<div class="v3-rise" style="margin-top:30px;display:flex;justify-content:space-between;align-items:baseline"><span style="${SERIF};font-size:28px">${t}</span>${r ? `<span style="font-size:12px;color:#8E8880">${r}</span>` : ''}</div>`;
  const cabLateral = (t, a = 'volver') => `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><button data-a="${a}" aria-label="Volver" style="${ROUND};flex:none">${ic(P.back, 20)}</button><span style="flex:1;text-align:center;font-size:12px;font-weight:600;letter-spacing:.42em">${t}</span><span style="width:44px;flex:none"></span></div>`;
  const halo = (op = '.18') => `<div aria-hidden="true" style="position:absolute;right:-140px;top:-160px;width:460px;height:460px;background:radial-gradient(closest-side,rgba(242,140,70,${op}),rgba(242,140,70,0));pointer-events:none"></div>`;

  function saludo() {
    const u = yo(), h = new Date().getHours();
    if (!u) return 'Hola. Estás explorando sin cuenta.';
    return `${h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'}, ${u}.`;
  }

  // ── 2 · Inicio ──────────────────────────────────────────────────────────────
  // Ajustes de Jhonatan: la barra de Nexa queda abajo, pegada al borde; las secciones (Explorar · Blog · Video) van debajo de la barra, no de entrada.
  // Barra para escribirle a Nexa (Inicio y respuesta de Nexa). Ajuste de Jhonatan: más delgada y sin el borde naranja al escribir.
  // El micrófono solo sale donde el navegador trae dictado. `conAro` es la barra del Inicio (en la conversación el aro ya está arriba)
  const micro = () => NX && NX.hayVoz() ? `<button type="button" data-a="nexa-hablar" class="nxa-mic v3-press" aria-label="Hablar con Nexa" aria-pressed="${!!S.nxOye}" style="${BTN};flex:none;width:40px;height:40px;margin:0 -10px;padding:0;border-radius:50%;display:flex;align-items:center;justify-content:center;background:none;color:#C9C2B8">${ic(P_MIC, 22, 1.7)}</button>` : '';
  const compositor = (id, val, ph, alto, conAro) => `<div class="v3-comp" style="display:flex;align-items:center;gap:10px;height:${alto}px;padding:0 7px 0 ${conAro ? 16 : 22}px;border-radius:${alto / 2}px;background:#111015;box-shadow:inset 0 0 0 1px rgba(255,255,255,.09),0 24px 50px -20px rgba(0,0,0,.9)">
${conAro ? aroNx(22.7, { viaja: true }) : ''}
<input id="${id}" name="q" value="${esc(val)}" placeholder="${esc(ph)}" autocomplete="off" enterkeyhint="send" style="flex:1;min-width:0;height:${alto - 14}px;border:0;outline:0;background:transparent;color:#F4F1EC;font:inherit;font-size:15px">
${micro()}
<button type="submit" aria-label="Preguntar a Nexa" class="v3-press" style="${BTN};width:${alto - 14}px;height:${alto - 14}px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${A};color:#0B0A0C;flex:none">${ic(P.up, 18)}</button>
</div>`;
  // Banner de los planes (ajuste de Jhonatan): sale en el Inicio una o dos veces por semana (cada 3,5 días como mínimo),
  // a quien no tiene Premium activo. Se cierra con la X y no vuelve hasta la próxima vez que toque.
  const BANNER_K = 'lv_banner_planes', BANNER_CADA = 3.5 * 864e5;
  let bannerVer = null;   // null: aún no se decidió en esta visita
  const bannerHTML = () => `<div class="v3-rise" role="region" aria-label="Planes de Lurveta" style="position:relative;margin-top:26px;padding:18px 18px 16px;border-radius:22px;overflow:hidden;background:linear-gradient(140deg,#24170D 0%,#120E10 70%);box-shadow:inset 0 0 0 1px rgba(242,166,90,.3)">
<div aria-hidden="true" style="position:absolute;right:-50px;top:-70px;width:200px;height:200px;background:radial-gradient(closest-side,rgba(242,166,90,.32),rgba(242,166,90,0))"></div>
<button data-a="banner-cerrar" aria-label="Cerrar" style="${BTN};position:absolute;right:10px;top:10px;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.06);color:#C9C2B8">${ic('M6 6l12 12M18 6L6 18', 16)}</button>
<span style="position:relative;font-size:10.5px;font-weight:600;letter-spacing:.2em;color:${A}">PREMIUM</span>
<span style="position:relative;display:block;margin-top:8px;padding-right:30px;${SERIF};font-size:27px;line-height:1">Saca más de <em style="color:${A}">Lurveta.</em></span>
<span style="position:relative;display:block;margin-top:8px;font-size:13px;line-height:1.45;color:#C9C2B8">Más uso de Nexa, más visibilidad para lo que publicas y Lurs de regalo al pagar con tarjeta.</span>
<button class="v3-press" data-a="ir" data-s="economy" style="${BTN};position:relative;margin-top:14px;height:40px;padding:0 18px;border-radius:20px;background:${A};color:#0B0A0C;font-size:13.5px;font-weight:600">Ver planes</button>
</div>`;
  function decidirBanner() {
    if (bannerVer !== null) return;
    bannerVer = false;
    let ult = 0; try { ult = +localStorage.getItem(BANNER_K) || 0; } catch (_) {}
    if (Date.now() - ult < BANNER_CADA) return;
    (async () => {
      if (yo()) { const r = await jget('/tienda/mi-plan', 8000); if (!r.ok || (r.d && r.d.plan)) return; }   // ya tiene Premium (o no se supo): no se muestra
      bannerVer = true; try { localStorage.setItem(BANNER_K, String(Date.now())); } catch (_) {}
      const slot = d.getElementById('v3-banner'); if (slot) slot.innerHTML = bannerHTML(); const nv = d.getElementById('v3-nuevo'); if (slot && nv) nv.hidden = true;   // el banner toma el lugar de «Nuevo en Lurveta»
    })();
  }
  // Inicio rediseñado (diseño «Lurveta: rediseño del inicio», aprobado por Jhonatan el 22 dic 2026). Debajo del titular:
  // · «Pregúntale a Nexa»: tres preguntas sin caja, en la letra del titular; entran con fundido y se iluminan por turnos.
  // · «Nuevo en Lurveta»: Nexa para Android, la publicación más reciente y «Publica lo tuyo»
  //   Las tarjetas se levantan una tras otra (pedido de Jhonatan), les pasa un brillo y el «+» de publicar late.
  // · La barra de Nexa y las secciones quedan pegadas abajo (también con el teclado abierto); las secciones llevan ícono.
  const ETIQ = 'font-size:11px;font-weight:600;letter-spacing:.2em;color:#A39C93';
  const P_IR = 'M7 17L17 7M9 7h8v8';
  const P_MIC = 'M12 3.5a3 3 0 013 3v5a3 3 0 01-6 0v-5a3 3 0 013-3zM5.5 11.5a6.5 6.5 0 0013 0M12 18v3';
  const NACE = Date.now();   // mientras el catálogo no llega se ven tres huecos; pasados 3 s sin nada, se toma por vacío
  function sugerenciasHTML() {
    const L = [yo() ? 'Recomiéndame algo para jugar' : '¿Qué puedo hacer en Lurveta?', '¿Cómo publico mi proyecto?', 'Enséñame Python desde cero'];
    return `<section aria-label="Pregúntale a Nexa" style="margin-top:22px">
<div class="v3-rise" style="display:flex;align-items:center;gap:8px;${ETIQ};animation-delay:.34s">${aroNx(14)}PREGÚNTALE A NEXA</div>
<div style="margin-top:6px;display:flex;flex-direction:column">${L.map((t, i) => {
      const dl = (0.42 + i * 0.14).toFixed(2), luz = (1.6 + i * 2.5).toFixed(1);
      return `${i ? `<span aria-hidden="true" class="v3-rise" style="height:1px;background:linear-gradient(90deg,rgba(255,255,255,.15),rgba(255,255,255,0) 88%);animation-delay:${dl}s"></span>` : ''}<button class="v3-rise" data-a="nexa-sug" data-q="${esc(t)}" style="${BTN};display:flex;align-items:center;gap:12px;width:100%;height:50px;padding:0;background:none;color:#F4F1EC;text-align:left;${SERIF};font-style:italic;font-size:23px;letter-spacing:-.005em;animation-delay:${dl}s"><span class="v3i-luz" style="flex:1;min-width:0;animation-delay:${luz}s">${esc(t)}</span><span class="v3i-flecha" style="flex:none;display:flex;color:${A};animation-delay:${luz}s">${ic(P_IR, 17)}</span></button>`;
    }).join('')}</div>
</section>`;
  }
  const BRILLO = t => `<span aria-hidden="true" class="v3i-brillo" style="animation-delay:${(t + .75).toFixed(2)}s"></span>`;
  const losa = (c, t) => `<button class="v3-press v3i-losa" data-a="abrir" data-id="${esc(c.id)}" aria-label="Abrir ${esc(c.title)}" style="${BTN};position:relative;min-width:0;height:150px;padding:0;border-radius:16px;overflow:hidden;background:#121116;color:#F4F1EC;text-align:left;box-shadow:0 22px 40px -22px rgba(0,0,0,.95),inset 0 0 0 1px rgba(255,255,255,.07);animation-delay:${t.toFixed(2)}s">
<img src="${esc(c.img)}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=window.UG_PH||''" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:${c.pos}">
<span aria-hidden="true" style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,7,10,0) 30%,rgba(7,7,10,.55) 60%,rgba(7,7,10,.96) 100%)"></span>
${BRILLO(t)}
<span style="position:absolute;top:9px;left:9px;max-width:calc(100% - 18px);box-sizing:border-box;padding:4px 7px;border-radius:999px;background:rgba(7,7,10,.74);border:1px solid rgba(255,255,255,.14);font-size:8.5px;font-weight:600;letter-spacing:.1em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.chips[0])}</span>
<span style="position:absolute;left:10px;right:10px;bottom:10px;display:flex;flex-direction:column;gap:4px">
<span style="${SERIF};font-size:19px;line-height:1;letter-spacing:-.01em;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(c.title)}</span>
<span style="font-size:10.5px;color:#B8B1A8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.creator)}</span>
</span>
</button>`;
  const losaNexa = t => `<a class="v3-press v3i-losa" data-nexa-app href="${NEXA_APP.url}" aria-label="${nexaVoz()}" style="position:relative;display:block;min-width:0;height:150px;border-radius:16px;overflow:hidden;background:#121116;color:#F4F1EC;text-align:left;text-decoration:none;box-shadow:0 22px 40px -22px rgba(0,0,0,.95),inset 0 0 0 1px rgba(255,255,255,.07);animation-delay:${t.toFixed(2)}s">
<img src="${NEXA_APP.img}" alt="" decoding="async" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 35%">
<span aria-hidden="true" style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,7,10,0) 30%,rgba(7,7,10,.55) 60%,rgba(7,7,10,.96) 100%)"></span>
${BRILLO(t)}
<span data-nexa-sello style="position:absolute;top:9px;left:9px;padding:4px 7px;border-radius:999px;background:rgba(7,7,10,.74);border:1px solid rgba(255,255,255,.14);font-size:8.5px;font-weight:600;letter-spacing:.1em;white-space:nowrap">${nexaSello()}</span>
<span style="position:absolute;left:10px;right:10px;bottom:10px;display:flex;flex-direction:column;gap:4px">
<span style="${SERIF};font-size:19px;line-height:1;letter-spacing:-.01em">${NEXA_APP.title}</span>
<span style="font-size:10.5px;line-height:1.25;color:#B8B1A8">Pídeselo hablando.</span>
</span>
</a>`;
  function nuevoHTML(t0 = .05) {   // t0: cuándo empieza a levantarse la primera tarjeta (s)
    const pub = [...catalogo()].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).map(tarjeta), espera = !pub.length && Date.now() - NACE < 3000;
    const l = espera ? [] : [null, ...pub].slice(0, 2);   // null: Nexa para Android, siempre la primera
    const REJ = 'margin-top:12px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px';
    if (espera) return `<span class="v3-rise" style="display:block;${ETIQ};animation-delay:${Math.max(0, t0 - .08).toFixed(2)}s">NUEVO EN LURVETA</span>
<div aria-hidden="true" style="${REJ}">${'<span style="height:150px;border-radius:16px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)"></span>'.repeat(3)}</div>`;
    const tp = t0 + l.length * .12;
    return `<div class="v3-rise" style="display:flex;justify-content:space-between;align-items:center;animation-delay:${Math.max(0, t0 - .08).toFixed(2)}s"><span style="${ETIQ}">NUEVO EN LURVETA</span><button data-a="ver-todo" style="${BTN};margin:-10px 0;padding:10px 0 10px 14px;background:none;font-size:13px;font-weight:500;color:#C9C2B8">Ver todo</button></div>
<div style="${REJ}">${l.map((c, i) => (c ? losa(c, t0 + i * .12) : losaNexa(t0 + i * .12))).join('')}<button class="v3-press v3i-losa" data-a="publicar" aria-label="Publicar algo tuyo" style="${BTN};position:relative;min-width:0;overflow:hidden;${l.length < 2 ? 'grid-column:span 2;' : ''}height:150px;padding:10px;border:1px dashed rgba(242,166,90,.5);border-radius:16px;background:rgba(242,166,90,.06);color:#F4F1EC;text-align:left;display:flex;flex-direction:column;justify-content:flex-end;gap:4px;animation-delay:${tp.toFixed(2)}s">
<span class="v3i-late" style="position:absolute;top:10px;left:10px;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${A};color:#0B0A0C;animation-delay:${(tp + 1.2).toFixed(2)}s">${ic(P.plus, 18, 2)}</span>
${BRILLO(tp)}
<span style="${SERIF};font-size:19px;line-height:1;letter-spacing:-.01em">Publica lo tuyo</span>
<span style="font-size:10.5px;color:#B8B1A8">Juego, mod o app</span>
</button></div>`;
  }
  // El catálogo llega por red después de pintar: solo se cambia este bloque, sin repintar la pantalla ni tocar lo que se está escribiendo
  function pintarNuevo() { const s = d.getElementById('v3-nuevo'); if (s && S.screen === 'home') s.innerHTML = nuevoHTML(); }
  // Bienvenidas del inicio (pedido de Jhonatan): la primera es la de siempre y rotan cada 2 s con un fundido que sube.
  // La palabra entre * va resaltada en naranja. Con «reducir movimiento» se queda la primera.
  const BIENVENIDAS = ['¿Qué quieres *descubrir* hoy?', '¿Qué vas a *jugar* hoy?', 'Encuentra tu próximo *mod*.', 'Hoy toca *aprender* algo nuevo.', '¿Buscas una *app* que te sirva?', 'Pregúntale a *Nexa* lo que quieras.', 'Crea, publica y *comparte*.'];
  const frase = i => esc(BIENVENIDAS[i]).replace(/\*([^*]+)\*/, `<em style="color:${A}">$1</em>`);
  let fraseT = 0;
  function rotarBienvenidas() {
    clearInterval(fraseT);
    if (quieto() || BIENVENIDAS.length < 2) return;
    let i = 0;
    fraseT = setInterval(() => {
      const el = d.getElementById('v3-frase');
      if (!el || !el.isConnected || S.screen !== 'home') { clearInterval(fraseT); return; }
      if (d.hidden) return;
      el.classList.remove('entra'); el.classList.add('sale');
      setTimeout(() => {
        if (!el.isConnected) return;
        i = (i + 1) % BIENVENIDAS.length;
        el.innerHTML = frase(i); el.classList.remove('sale'); void el.offsetWidth; el.classList.add('entra');
      }, 420);
    }, 2000);
  }
  function inicio() {
    decidirBanner();
    setTimeout(rotarBienvenidas, 0);
    if (!catalogo().length && Date.now() - NACE < 3000) setTimeout(pintarNuevo, 3050 - (Date.now() - NACE));
    return `<div aria-hidden="true" style="position:absolute;left:-80px;right:-80px;top:-260px;height:620px;background:radial-gradient(closest-side,rgba(242,140,70,.22),rgba(242,140,70,0));pointer-events:none"></div>
<div class="v3-home" style="position:relative;padding:0 24px;min-height:100%;display:flex;flex-direction:column">
${header()}
<div style="margin-top:18px;display:flex;flex-direction:column;gap:10px">
<span class="v3-rise" style="font-size:13px;color:#A39C93;letter-spacing:.02em;animation-delay:.1s">${esc(saludo())}</span>
<h1 class="v3-rise" aria-label="${esc(BIENVENIDAS[0].replace(/[*]/g, ''))}" style="margin:0;${SERIF};font-weight:400;font-size:46px;line-height:1;letter-spacing:-.015em;min-height:92px;animation-delay:.18s"><span id="v3-frase" class="v3-frase" aria-hidden="true">${frase(0)}</span></h1>
</div>
${sugerenciasHTML()}
<div id="v3-banner">${bannerVer ? bannerHTML() : ''}</div>
<section id="v3-nuevo" aria-label="Nuevo en Lurveta"${bannerVer ? ' hidden' : ''} style="margin-top:24px">${nuevoHTML(.92)}</section>
<div style="flex:1 1 auto;min-height:6px"></div>
<div style="position:sticky;bottom:0;z-index:2;margin:0 -24px;padding:8px 24px 0;background:linear-gradient(180deg,rgba(7,7,10,0),#07070A 20px)">
<form class="v3-rise" data-f="nexa" style="margin:0;animation-delay:.28s">
<label for="nx-home" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">Escríbele a Nexa</label>
${compositor('nx-home', S.query, '¿Qué estás buscando?', 54, true)}
</form>
<nav class="v3-rise" aria-label="Secciones" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding:8px 0 calc(10px + env(safe-area-inset-bottom));animation-delay:.36s">${[['explore', 'Explorar', P.compass], ['blog', 'Blog', P.doc], ['video', 'Video', P.play], ['economy', 'Planes', P.star]].map(([k, l, p]) => `<button data-a="ir" data-s="${k}" style="${BTN};height:52px;padding:0;background:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;font-size:12px;font-weight:500;color:#C9C2B8">${ic(p, 20)}${l}</button>`).join('')}</nav>
</div>
</div>`;
  }

  // ── 3 · Respuesta de Nexa ───────────────────────────────────────────────────
  // Formato de las respuestas (auditoría de Nexa, 21 dic 2026). Antes se borraban los saltos de línea y la negrita y la
  // primera frase iba de titular: si pasaba de 180 letras se cortaba con «…» y se repetía entera debajo. Ahora es Markdown
  // seguro: se escapa TODO y solo se crean párrafos, listas, negrita, cursiva y código; los enlaces quedan como texto.
  const NX_TXT = 'font-size:15.5px;line-height:1.62;color:#DAD4CB';
  const NX_RE_UL = /^\s*[-•*+]\s+(.+)$/, NX_RE_OL = /^\s*(\d{1,3})[.)]\s+(.+)$/;
  function nxInline(t) {
    const cods = [];
    const s = esc(String(t || '').replace(/`([^`\n]+)`/g, (_, c) => (cods.push(c), `\u0001${cods.length - 1}\u0001`)))
      .replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, '$1')
      .replace(/\*\*([^*\n]+?)\*\*|__([^_\n]+?)__/g, (_, x, y) => `<strong style="font-weight:600;color:#F4F1EC">${x || y}</strong>`)
      .replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>');
    return s.replace(/\u0001(\d+)\u0001/g, (_, i) => `<code style="padding:1px 6px;border-radius:6px;background:rgba(255,255,255,.08);font:.9em/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#F4F1EC">${esc(cods[+i])}</code>`);
  }
  function nxBloques(t) {
    const L = String(t || '').replace(/\r\n?/g, '\n').split('\n'), out = [];
    let i = 0, par = [];
    const cerrar = () => { if (par.length) { out.push({ tipo: 'p', lineas: par }); par = []; } };
    while (i < L.length) {
      const l = L[i], f = l.match(/^\s*```\s*([\w+#.-]*)\s*$/);
      if (f) { cerrar(); const cod = []; i++; while (i < L.length && !/^\s*```\s*$/.test(L[i])) cod.push(L[i++]); i++; out.push({ tipo: 'code', texto: cod.join('\n') }); continue; }
      if (!l.trim() || /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(l) || /^\s*\|[\s:|-]+\|\s*$/.test(l)) { cerrar(); i++; continue; }
      const h = l.match(/^\s*#{1,6}\s+(.+)$/);
      if (h) { cerrar(); out.push({ tipo: 'h', texto: h[1] }); i++; continue; }
      const ul = l.match(NX_RE_UL), ol = !ul && l.match(NX_RE_OL);
      if (ul || ol) {
        cerrar();
        const tipo = ul ? 'ul' : 'ol', re = ul ? NX_RE_UL : NX_RE_OL, items = [];
        while (i < L.length) {
          const m = L[i].match(re);
          if (m) { items.push(ul ? m[1] : m[2]); i++; }
          else if (items.length && /^\s{2,}\S/.test(L[i]) && !NX_RE_UL.test(L[i]) && !NX_RE_OL.test(L[i])) { items[items.length - 1] += ' ' + L[i].trim(); i++; }
          else break;
        }
        out.push({ tipo, items, inicio: ol ? +ol[1] : 1 }); continue;
      }
      // Una tabla (el prompt las evita) se lee como líneas «celda · celda»
      par.push(/^\s*\|.*\|\s*$/.test(l) ? l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()).filter(Boolean).join(' · ') : l.trim()); i++;
    }
    cerrar();
    return out;
  }
  // Titular (serif grande del diseño): la primera frase, solo si es corta. Si no lo es, no hay titular: nunca se corta ni se repite.
  const nxPlano = x => String(x || '').replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
  function partirRespuesta(t) {
    const bl = nxBloques(t);
    if (!bl.length || bl[0].tipo !== 'p') return { lead: '', bloques: bl };
    const [l0, ...mas] = bl[0].lineas;
    let lead = '', resto = '';
    if (nxPlano(l0).length <= 130) lead = l0;
    else { const m = l0.match(/^(.{4,130}?[.!?…:])(\s+|$)/); if (!m || nxPlano(m[1]).length > 130) return { lead: '', bloques: bl }; lead = m[1]; resto = l0.slice(m[0].length).trim(); }
    const lineas = [resto, ...mas].filter(Boolean), bloques = bl.slice(1);
    if (lineas.length) bloques.unshift({ tipo: 'p', lineas });
    return { lead: nxPlano(lead).replace(/:$/, '.'), bloques };
  }
  function nxCuerpoHTML(bloques) {
    return bloques.map((b, k) => {
      const d = `animation-delay:${(0.12 + Math.min(k, 6) * 0.04).toFixed(2)}s`;
      if (b.tipo === 'p') return `<p class="v3-rise" style="margin:14px 0 0;${NX_TXT};${d}">${b.lineas.map(nxInline).join('<br>')}</p>`;
      if (b.tipo === 'h') return `<p class="v3-rise" style="margin:22px 0 0;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:${A};${d}">${nxInline(nxPlano(b.texto))}</p>`;
      if (b.tipo === 'code') return `<div class="v3-rise" style="position:relative;margin:14px 0 0;${d}"><pre tabindex="0" aria-label="Código" style="margin:0;padding:14px 16px;padding-top:40px;border-radius:16px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);overflow-x:auto;-webkit-overflow-scrolling:touch;font:13px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#E8E2D9;white-space:pre"><code>${esc(b.texto)}</code></pre><button type="button" data-a="nexa-copiar" aria-label="Copiar el código" style="${BTN};position:absolute;top:8px;right:8px;height:28px;padding:0 11px;border-radius:14px;display:flex;align-items:center;gap:6px;background:rgba(255,255,255,.07);color:#C9C2B8;font-size:12px;font-weight:500">${ic('M8 8h11v12H8zM5 16V4h11', 14)}Copiar</button></div>`;
      const ol = b.tipo === 'ol';
      return `<${b.tipo} class="v3-rise" role="list"${ol && b.inicio !== 1 ? ` start="${b.inicio}"` : ''} style="margin:14px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:7px;${d}">${b.items.map((x, j) => `<li style="position:relative;padding-left:${ol ? 22 : 20}px;${NX_TXT}">${ol
        ? `<span aria-hidden="true" style="position:absolute;left:0;top:0;min-width:20px;font-weight:600;color:${A}">${b.inicio + j}</span>`
        : '<span aria-hidden="true" style="position:absolute;left:2px;top:.66em;width:6px;height:6px;border-radius:50%;background:#F2A65A"></span>'}${nxInline(x)}</li>`).join('')}</${b.tipo}>`;
    }).join('');
  }
  function resultadosNexa() {
    const N = S.nexa, F = S.filt, porId = new Map(items().map(i => [i._id, i]));
    const lista = N.items.map(x => porId.get(x._id || x.id) || (x._id ? x : null)).filter(Boolean);
    const mb = it => { const m = String(it.extraData?.size || '').match(/([\d.,]+)\s*(gb|mb|kb)/i); if (!m) return null; const v = parseFloat(m[1].replace(',', '.')); return /gb/i.test(m[2]) ? v * 1024 : /kb/i.test(m[2]) ? v / 1024 : v; };
    return lista.filter(it => (!F.top || (it.resenas?.n && it.resenas.promedio >= 4.5)) && (!F.ligero || ((mb(it) ?? 0) > 0 && mb(it) < 1024)) && (!F.cat || it.category === F.cat));
  }
  // ¿Esto es una búsqueda del catálogo? Solo decide cómo se ve la espera; la respuesta manda (si trae resultados, es catálogo)
  const pareceBusqueda = q => /\b(juegos?|mods?|apps?|aplicaciones|software|programas|texturas|shaders?|emuladore?s?|skins?|addons?|recomi[eé]ndame|busco|b[uú]scame|mu[eé]strame|dame)\b/i.test(String(q || '')) && !/\b(funciona|corre|aguanta|c[oó]mo|por qu[eé]|qu[eé] es)\b/i.test(String(q || ''));
  const nxModoChat = N => N.modo !== 'catalogo' && !(N.items || []).length && !(N.thinking && pareceBusqueda(N.q));
  // ── Modo chat (preguntas y conversación): burbujas como en un chat, texto a escala de lectura y entradas suaves.
  //    El modo catálogo (cuando Nexa trae resultados) no cambia: se dibuja como siempre, más abajo.
  const nxYo = (q, cls = '') => `<div class="${cls}" style="display:flex;justify-content:flex-end"><span style="max-width:84%;padding:11px 16px;border-radius:21px;background:linear-gradient(180deg,rgba(255,255,255,.085),rgba(255,255,255,.055));box-shadow:inset 0 0 0 1px rgba(255,255,255,.06);font-size:15px;line-height:1.45;color:#F4F1EC;overflow-wrap:anywhere">${esc(q)}</span></div>`;
  /** La firma de Nexa. Mientras escribe va sin punto: el punto está al final del texto. */
  const nxFirma = (cls = '', o = {}) => `<div class="${cls}" style="margin:20px 0 0 2px;display:flex;align-items:center;gap:7px">${aroNx(23, o)}<span style="font-size:11px;font-weight:600;letter-spacing:.16em;color:#A39C93">NEXA</span></div>`;
  /** Pensar y fallar. Celular: el aro con el texto al lado. Computador ancho: el aro grande va a la izquierda, fuera de la columna. */
  const nxConAro = (estado, titulo, sub, extra = '') => `<div class="nxa-junto nxa-${estado}"><span class="nxa-junto-aro">${NX ? NX.hueco(estado, 30, 8) : ''}</span><div class="nxa-solo-pc">${nxFirma()}</div><div class="nxa-junto-t${nxaFase === estado ? '' : ' nx-entra'}"><p class="nxa-t">${titulo}</p>${sub ? `<p class="nxa-s">${sub}</p>` : ''}${extra}</div></div>`;
  const nxLead = (t, actual) => t ? `<${actual ? 'h2' : 'p'} style="margin:12px 0 0;${SERIF};font-weight:400;font-size:${t.length <= 60 ? 25 : 22}px;line-height:1.16;letter-spacing:-.005em;color:#F4F1EC">${esc(t)}</${actual ? 'h2' : 'p'}>` : '';
  /** Un turno del chat: lo que preguntaste (derecha) y lo que dijo Nexa (izquierda). El actual y los anteriores se ven igual. */
  function nxTurnoChat(t, actual) {
    return `<div style="margin-top:${actual ? 0 : 30}px">${nxYo(t.q)}${nxFirma()}${nxLead(t.texto, actual)}${(t.bloques || []).length ? `<div${actual ? ' class="nx-resp"' : ''}>${nxCuerpoHTML(t.bloques).replace(/ class="v3-rise"/g, '').replace(/margin:14px 0 0/g, 'margin:12px 0 0')}</div>` : ''}${t.n ? `<p style="margin:10px 0 0;font-size:12px;color:#8E8880">${t.n} resultado${t.n === 1 ? '' : 's'} del catálogo</p>` : ''}</div>`;
  }
  function nexaChat() {
    const N = S.nexa, H = S.nxHilo || [], entra = S.nxEntra ? ' class="nx-entra"' : '';
    S.nxEntra = false;
    let actual = '';
    if (N.thinking) actual = `${nxYo(N.q, nxaFase === 'piensa' ? '' : 'nx-entra')}${nxConAro('piensa', 'Pensando', 'Busco la mejor respuesta')}`;
    else if (N.error) {
      const E = { IA_LOGIN: ['Crea tu cuenta para hablar con Nexa.', 'Crear cuenta gratis', 'nexa-cuenta'], IA_LIMITE: ['Llegaste a tu límite de Nexa.', 'Ver opciones', 'nexa-opciones'],
        IA_SIN_LURS: ['Te faltan Lurs para seguir.', 'Recargar Lurs', 'recargar'], IA_EN_CURSO: ['Nexa sigue con tu mensaje anterior.', 'Intentar otra vez', 'nexa-reintentar'] }[N.code]
        || null;
      // Falló de verdad: el punto se cae del aro. Lo que pide la cuenta o el cupo no es un fallo y va con la firma de siempre
      if (!E) actual = `${nxYo(N.q)}${nxConAro('falla', 'No pude responder.', esc(N.error), `<button data-a="nexa-reintentar" class="v3-press" style="${BTN};margin-top:16px;height:44px;padding:0 29px;border-radius:22px;background:${A};color:#0B0A0C;font-weight:600;font-size:14px;white-space:nowrap">Intentar otra vez</button>`)}`;
      else actual = `${nxYo(N.q)}${nxFirma()}<div${entra}><p style="margin:12px 0 0;${SERIF};font-size:24px;line-height:1.15;color:#F4F1EC">${E[0]}</p>
<p style="margin:8px 0 0;font-size:15px;line-height:1.55;color:#A39C93">${esc(N.code === 'IA_LOGIN' ? `Es gratis y te da mensajes con Nexa todos los días.${(/ Si es una emergencia.*$/.exec(N.error) || [''])[0]}` : N.error)}</p>
<button data-a="${E[2]}" class="v3-press" style="${BTN};margin-top:16px;height:44px;padding:0 20px;border-radius:22px;background:${A};color:#0B0A0C;font-weight:600;font-size:14px">${E[1]}</button></div>`;
    } else {
      const acc = (N.acciones || []).length ? `<div class="${nxaFase === 'escribe' ? 'nx-entra' : ''}" style="margin-top:18px;display:flex;flex-wrap:wrap;gap:8px">${N.acciones.map((x, i) => `<button data-a="nexa-acc" data-i="${i}" class="v3-press" style="${BTN};min-height:40px;padding:0 14px 0 16px;border-radius:20px;display:flex;align-items:center;gap:8px;background:rgba(244,241,236,.07);color:#F4F1EC;font-size:13.5px;font-weight:500;text-align:left;box-shadow:inset 0 0 0 1px rgba(244,241,236,.2)">${esc(x.etiqueta || x.valor)}<span style="display:flex;color:${A}">${ic(P.arrow, 15)}</span></button>`).join('')}</div>` : '';
      const costo = N.lurs && N.lurs.costo != null ? `<p style="margin:14px 0 0;font-size:12px;color:#8E8880">Esta respuesta costó ${esc(String(Math.round(N.lurs.costo * 100) / 100).replace('.', ','))} Lurs.</p>` : '';
      actual = `${nxYo(N.q)}${nxFirma('', { sinPunto: N.escribiendo, viaja: true })}<div${entra}>${nxLead(N.texto, true)}${(N.bloques || []).length ? `<div class="nx-resp">${nxCuerpoHTML(N.bloques).replace(/ class="v3-rise"/g, '').replace(/margin:14px 0 0/g, 'margin:12px 0 0')}</div>` : ''}${acc}${costo}</div>`;
    }
    const cabeza = `<div class="nxa-cab" style="position:sticky;top:0;z-index:3;margin:0 -20px;padding:14px 20px 18px;display:flex;align-items:center;gap:12px">
<button type="button" data-a="ir" data-s="home" aria-label="Volver al inicio" style="${ROUND};flex:none">${ic(P.back, 20)}</button>
<span style="display:flex;align-items:center;gap:5px;${SERIF};font-size:22px;color:#F4F1EC">${aroNx(19.2)}Nexa</span></div>`;
    if (S.nxOye) return nexaOye(cabeza);
    const hilo = H.length ? `<section aria-label="Antes en esta conversación">${H.map(t => nxTurnoChat(t, false)).join('')}<div aria-hidden="true" style="height:30px"></div></section>` : '';
    const nueva = nxPie(H);
    return `<div aria-hidden="true" style="position:absolute;left:-60px;right:-60px;top:-220px;height:520px;background:radial-gradient(closest-side,rgba(242,140,70,.13),rgba(242,140,70,0));pointer-events:none"></div>
<div style="position:relative;padding:0 20px">${cabeza}${hilo}<div id="nx-actual" style="scroll-margin-top:84px;padding-bottom:140px">${actual}${nueva}</div></div>`;
  }
  /** «Te escucho». Celular: el aro grande con lo que va oyendo dentro. Computador ancho: el aro va a la izquierda y las palabras, en la burbuja. */
  function nexaOye(cabeza) {
    const t = S.nxOye.texto, H = innerHeight, bajo = H < 480;   // bajo: celular acostado; ahí solo va el aro con las palabras
    const radio = Math.round(Math.max(60, Math.min(132, innerWidth / 2 - 60, bajo ? H * .5 - 74 : H * .56 - 196)));
    return `<div aria-hidden="true" style="position:absolute;left:-60px;right:-60px;top:-220px;height:520px;background:radial-gradient(closest-side,rgba(242,140,70,.13),rgba(242,140,70,0));pointer-events:none"></div>
<div style="position:relative;padding:0 20px">${cabeza}<div class="nxa-solo-pc" style="justify-content:flex-end"><span class="nxa-globo" data-nxa-texto>${esc(t) || '…'}</span></div></div>
<div class="nxa-escucha${bajo ? ' nxa-bajo' : ''}${nxaFase === 'oye' ? '' : ' nxa-nueva'}"><div class="nxa-escucha-aro" style="margin-top:-${radio}px;width:${2 * radio}px;height:${2 * radio}px">${NX.hueco('oye', radio, 14)}<p class="nxa-dicho" data-nxa-texto data-largo="${largoDe(t)}">${esc(t)}</p></div><p class="nxa-t">Te escucho</p><p class="nxa-s">Cuando te calles, te respondo</p></div>`;
  }
  const largoDe = t => t.length > 90 ? 'mucho' : t.length > 40 ? 'si' : '';
  // Pie de la conversación: un solo «Nueva conversación» y, si hay conversaciones de antes, «Historial»
  function nxPie(H) {
    if (S.nexa.thinking) return '';
    const b = 'height:38px;padding:0 16px;border-radius:19px;background:transparent;color:#A39C93;font-size:13px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)';
    const hist = tok() && (S.nxPasado || []).length ? `<button type="button" data-a="nexa-hist" style="${BTN};${b}">Historial</button>` : '';
    const nueva = H.length ? `<button type="button" data-a="nexa-nueva" style="${BTN};${b}">Nueva conversación</button>` : '';
    return nueva || hist ? `<div style="margin-top:26px;display:flex;flex-wrap:wrap;gap:8px">${nueva}${hist}</div>` : '';
  }
  // Historial: las conversaciones de antes, por día. Solo se ven aquí, nunca mezcladas con la conversación actual.
  function nexaHistorial() {
    const L = S.nxHistLista;
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const dia = f => { const t = new Date(f); const k = new Date(t); k.setHours(0, 0, 0, 0); return +k === +hoy ? 'Hoy' : +k === +hoy - 864e5 ? 'Ayer' : t.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase()); };
    let cuerpo;
    if (!L) cuerpo = `<p style="margin:28px 0 0;font-size:14px;color:#8E8880">Cargando…</p>`;
    else if (!L.length) cuerpo = `<p style="margin:28px 0 0;font-size:15px;line-height:1.5;color:#A39C93">No hay conversaciones guardadas.</p>`;
    else {
      const grupos = [];
      for (const t of [...L].reverse()) { const g = dia(t.fecha); if (!grupos.length || grupos[grupos.length - 1].g !== g) grupos.push({ g, l: [] }); grupos[grupos.length - 1].l.push(t); }
      cuerpo = grupos.map(x => `<div style="margin-top:26px;font-size:11px;font-weight:600;letter-spacing:.18em;color:#8E8880">${esc(x.g.toUpperCase())}</div>${x.l.map(t => `<div style="margin-top:12px;padding:14px 16px;border-radius:16px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)">
<div style="display:flex;justify-content:space-between;gap:10px"><span style="font-size:14.5px;line-height:1.4;color:#F4F1EC;overflow-wrap:anywhere">${esc(t.q)}</span><span style="flex:none;font-size:12px;color:#8E8880">${new Date(t.fecha).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })}</span></div>
${t.texto ? `<p style="margin:6px 0 0;font-size:13.5px;line-height:1.45;color:#A39C93;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(t.texto)}</p>` : ''}</div>`).join('')}`).join('')
        + `<button type="button" data-a="nexa-hist-borrar" style="${BTN};margin-top:30px;height:38px;padding:0 16px;border-radius:19px;background:transparent;color:#FF8A8D;font-size:13px;box-shadow:inset 0 0 0 1px rgba(255,138,141,.28)">Borrar historial</button>
<p style="margin:10px 0 0;font-size:12px;line-height:1.5;color:#8E8880">Nexa guarda tus conversaciones 30 días para recordar lo que te interesa.</p>`;
    }
    return `<div style="position:relative;padding:0 20px 140px">
<div style="position:sticky;top:0;z-index:3;margin:0 -20px;padding:14px 20px 14px;display:flex;align-items:center;gap:12px;background:rgba(11,10,12,.94)">
<button type="button" data-a="nexa-hist-cerrar" aria-label="Volver a la conversación" style="${ROUND};flex:none">${ic(P.back, 20)}</button>
<span style="${SERIF};font-size:22px;color:#F4F1EC">Historial</span></div>${cuerpo}</div>`;
  }
  async function abrirHistorial() {
    S.nxVerHist = true; S.nxHistLista = null; pintar({ sinAnim: true });
    const r = await jget('/nexus/historial', 8000);
    if (!S.nxVerHist) return;
    S.nxHistLista = r.ok && Array.isArray(r.d.historial) ? turnosDe(r.d.historial) : [];
    if (S.screen === 'nexa') pintar({ sinAnim: true, mantener: true });
  }
  function nexaPantalla() {
    if (S.nxVerHist) return nexaHistorial();
    const N = S.nexa;
    if (S.nxOye || nxModoChat(N)) return nexaChat();
    // Ajuste de Jhonatan: la barra para escribir queda abajo (como un chat) y vacía tras cada mensaje; arriba solo se lee lo que preguntaste.
    const top = `<div style="display:flex;gap:10px;align-items:center">
<button type="button" data-a="ir" data-s="home" aria-label="Volver al inicio" style="${ROUND};flex:none">${ic(P.back, 20)}</button>
<span style="flex:1;min-width:0;display:flex;align-items:center;gap:8px;height:44px;padding:0 16px;border-radius:22px;background:rgba(255,255,255,.04);font-size:14px;color:#C9C2B8"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(N.q)}</span></span>
</div>`;
    let cuerpo = '';
    if (N.thinking) {
      cuerpo = `<div style="margin-top:120px;display:flex;flex-direction:column;align-items:center;gap:22px">
${NX ? NX.hueco('piensa', 36, 9.6) : ''}
<p style="margin:0;font-size:15px;color:#C9C2B8">Nexa está buscando</p>
<span style="font-size:13px;color:#8E8880;text-align:center">“${esc(N.q)}”</span>
</div>`;
    } else if (N.error) {
      // Cada error con su salida: sin cuenta → crear cuenta; sin cupo → la página de Mensajes de Nexa (antes abría el panel viejo)
      const E = { IA_LOGIN: ['Crea tu cuenta para hablar con Nexa.', 'Crear cuenta gratis', 'nexa-cuenta'], IA_LIMITE: ['Llegaste a tu límite de Nexa.', 'Ver opciones', 'nexa-opciones'],
        IA_SIN_LURS: ['Te faltan Lurs para seguir.', 'Recargar Lurs', 'recargar'], IA_EN_CURSO: ['Nexa sigue con tu mensaje anterior.', 'Intentar otra vez', 'nexa-reintentar'] }[N.code]
        || ['Nexa no pudo responder.', 'Intentar otra vez', 'nexa-reintentar'];
      cuerpo = `<div class="v3-rise" style="margin-top:30px;display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;letter-spacing:.16em;color:#A39C93">${aroNx(17)}NEXA</div>
<div class="v3-rise" style="margin-top:18px;padding:30px 24px;border-radius:24px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07);display:flex;flex-direction:column;gap:12px;align-items:flex-start">
<span style="${SERIF};font-size:28px;line-height:1">${E[0]}</span>
<span style="font-size:14px;line-height:1.5;color:#A39C93">${esc(N.code === 'IA_LOGIN' ? `Es gratis y te da mensajes con Nexa todos los días.${(/ Si es una emergencia.*$/.exec(N.error) || [''])[0]}` : N.error)}</span>
<button data-a="${E[2]}" class="v3-press" style="${BTN};margin-top:6px;height:44px;padding:0 18px;border-radius:22px;background:${A};color:#0B0A0C;font-weight:600;font-size:14px">${E[1]}</button>
</div>`;
    } else {
      const res = resultadosNexa(), frase = N.texto;
      const cats = [...new Set(N.items.map(x => (items().find(i => i._id === (x._id || x.id)) || x).category).filter(Boolean))].slice(0, 3);
      const fdefs = [['top', 'Mejor valorados'], ['ligero', 'Ligeros · < 1 GB'], ...cats.map(c => ['cat:' + c, cat(c)])];
      const on = k => k.startsWith('cat:') ? S.filt.cat === k.slice(4) : !!S.filt[k];
      const filtros = N.items.length ? `<div class="v3-rise" style="margin-top:22px;animation-delay:.2s">
<span style="font-size:11px;font-weight:600;letter-spacing:.2em;color:#8E8880">FILTROS SUGERIDOS</span>
<div class="v3-hs" style="gap:8px;margin:12px -20px 0;padding:0 20px 4px">${fdefs.map(([k, l]) => `<button data-a="filtro" data-k="${esc(k)}" aria-pressed="${on(k)}" style="${BTN};flex:none;height:38px;padding:0 15px;border-radius:19px;display:flex;align-items:center;gap:7px;font-size:13px;font-weight:500;white-space:nowrap;background:${on(k) ? A : 'transparent'};color:${on(k) ? '#0B0A0C' : '#E8E2D9'};box-shadow:${on(k) ? 'none' : 'inset 0 0 0 1px rgba(255,255,255,.18)'};transition:background .3s ease,color .3s ease">${on(k) ? '✓ ' : ''}${esc(l)}</button>`).join('')}</div></div>` : '';
      let lista = '';
      if (res.length) {
        const lead = tarjeta(res[0], 0);
        lista = `<button class="v3-press v3-rise" data-a="abrir" data-id="${esc(lead.id)}" aria-label="Abrir ${esc(lead.title)}" style="${BTN};position:relative;display:block;width:100%;height:250px;margin-top:22px;padding:0;border-radius:24px;overflow:hidden;background:#121116;color:#F4F1EC;text-align:left;box-shadow:0 30px 60px -30px rgba(0,0,0,1),inset 0 0 0 1px rgba(255,255,255,.08);animation-delay:.26s">
<img src="${esc(img(res[0].image, 'c_fill,g_auto,w_900,h_560,q_auto,f_auto'))}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 40%">
<div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(7,7,10,.92) 0%,rgba(7,7,10,.4) 55%,rgba(7,7,10,0) 100%)"></div>
<div style="position:absolute;left:20px;top:20px;display:flex;gap:6px"><span style="padding:5px 9px;border-radius:999px;background:${A};color:#0B0A0C;font-size:9px;font-weight:700;letter-spacing:.1em">MEJOR OPCIÓN</span></div>
<div style="position:absolute;left:20px;bottom:20px;right:120px;display:flex;flex-direction:column;gap:6px">
<span style="${SERIF};font-size:36px;line-height:.95;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(lead.title)}</span>
<span style="font-size:12px;color:#B8B1A8">${esc(lead.creator)}${res[0].extraData?.size ? ' · ' + esc(res[0].extraData.size) : ''}</span>
<span style="display:flex;align-items:center;gap:6px;font-size:12px">${lead.rating !== null ? '★ ' + lead.rating.toFixed(1).replace('.', ',') : nfmt(lead.dls) + ' descargas'} · Gratis</span>
</div>
</button>
<div style="margin-top:12px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">${res.slice(1).map((it, i) => cardHTML(tarjeta(it, i + 1), '100%', '236px', '24px')).join('')}</div>`;
      } else if (N.items.length) {
        lista = `<div class="v3-rise" style="margin-top:28px;padding:30px 24px;border-radius:24px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07);display:flex;flex-direction:column;gap:12px;align-items:flex-start">
<span style="${SERIF};font-size:28px;line-height:1">Nada con todos esos filtros.</span>
<span style="font-size:14px;line-height:1.5;color:#A39C93">Quita uno y Nexa vuelve a ordenar los resultados.</span>
<button data-a="filtros-reset" class="v3-press" style="${BTN};margin-top:6px;height:44px;padding:0 18px;border-radius:22px;background:${A};color:#0B0A0C;font-weight:600;font-size:14px">Restablecer filtros</button></div>`;
      }
      const acc = (N.acciones || []).length ? `<div class="v3-rise" style="margin-top:20px;display:flex;flex-wrap:wrap;gap:8px;animation-delay:.18s">${N.acciones.map((x, i) => `<button data-a="nexa-acc" data-i="${i}" class="v3-press" style="${BTN};min-height:40px;padding:0 14px 0 16px;border-radius:20px;display:flex;align-items:center;gap:8px;background:rgba(244,241,236,.07);color:#F4F1EC;font-size:13.5px;font-weight:500;text-align:left;box-shadow:inset 0 0 0 1px rgba(244,241,236,.2)">${esc(x.etiqueta || x.valor)}<span style="display:flex;color:${A}">${ic(P.arrow, 15)}</span></button>`).join('')}</div>` : '';
      const costo = N.lurs && N.lurs.costo != null ? `<p class="v3-rise" style="margin:16px 0 0;font-size:12px;color:#8E8880;animation-delay:.2s">Esta respuesta costó ${esc(String(Math.round(N.lurs.costo * 100) / 100).replace('.', ','))} Lurs.</p>` : '';
      // Al buscar «nexa»: la app va arriba, aparte de los resultados y de su cuenta
      const nexaVa = N.modo === 'catalogo' && !N.thinking && pideNexa(N.q) ? `<a class="v3-press v3-rise" data-nexa-app href="${NEXA_APP.url}" aria-label="${nexaVoz()}" style="position:relative;display:block;width:100%;height:250px;margin-top:22px;border-radius:24px;overflow:hidden;background:#121116;color:#F4F1EC;text-align:left;text-decoration:none;box-shadow:0 30px 60px -30px rgba(0,0,0,1),inset 0 0 0 1px rgba(255,255,255,.08);animation-delay:.26s">
<img src="${NEXA_APP.ancha}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:100% 40%">
<div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(7,7,10,.92) 0%,rgba(7,7,10,.4) 55%,rgba(7,7,10,0) 100%)"></div>
<div style="position:absolute;left:20px;top:20px;display:flex;gap:6px"><span data-nexa-sello style="padding:5px 9px;border-radius:999px;background:${A};color:#0B0A0C;font-size:9px;font-weight:700;letter-spacing:.1em">${nexaSello()}</span></div>
<div style="position:absolute;left:20px;bottom:20px;right:120px;display:flex;flex-direction:column;gap:6px">
<span style="${SERIF};font-size:36px;line-height:.95">${NEXA_APP.title}</span>
<span style="font-size:12px;line-height:1.4;color:#B8B1A8">${NEXA_APP.lema}</span>
</div>
</a>` : '';
      cuerpo = `<div class="v3-rise" style="margin-top:30px;display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;letter-spacing:.16em;color:#A39C93">${aroNx(17)}NEXA</div>
${frase ? `<h2 class="v3-rise" style="margin:12px 0 0;${SERIF};font-weight:400;font-size:${frase.length <= 60 ? 32 : 26}px;line-height:1.08;letter-spacing:-.01em;animation-delay:.08s">${esc(frase)}</h2>` : ''}
${N.bloques && N.bloques.length ? `<div class="nx-resp" style="${frase ? '' : 'margin-top:2px'}">${nxCuerpoHTML(N.bloques)}</div>` : ''}
${acc}${costo}${nexaVa}${filtros}${lista}`;
    }
    // Entrega 2: la conversación se ve. Los turnos anteriores van ARRIBA (como en un chat) y la pantalla abre en la pregunta
    // actual, con el diseño de siempre; se suben con el dedo. «Nueva conversación» borra el historial de Nexa.
    const H = S.nxHilo || [];
    const hilo = H.length ? `<section aria-label="Antes en esta conversación" style="position:relative;padding:18px 20px 6px">
<div style="font-size:11px;font-weight:600;letter-spacing:.2em;color:#8E8880">EN ESTA CONVERSACIÓN</div>
${H.map(t => `<div style="margin-top:22px;display:flex;justify-content:flex-end"><span style="max-width:82%;padding:10px 14px;border-radius:18px 18px 6px 18px;background:rgba(255,255,255,.06);font-size:14px;line-height:1.45;color:#E8E2D9;overflow-wrap:anywhere">${esc(t.q)}</span></div>
<div style="margin-top:12px;display:flex;align-items:center;gap:7px;font-size:11px;font-weight:600;letter-spacing:.16em;color:#A39C93">${aroNx(14)}NEXA</div>
${t.texto ? `<p style="margin:8px 0 0;${SERIF};font-size:22px;line-height:1.12">${esc(t.texto)}</p>` : ''}<div style="opacity:.92">${nxCuerpoHTML(t.bloques || []).replace(/ class="v3-rise"/g, '')}</div>${t.n ? `<p style="margin:10px 0 0;font-size:12px;color:#8E8880">${t.n} resultado${t.n === 1 ? '' : 's'} del catálogo</p>` : ''}`).join('')}
<div aria-hidden="true" style="margin-top:26px;height:1px;background:linear-gradient(90deg,rgba(244,241,236,0),rgba(244,241,236,.22),rgba(244,241,236,0))"></div>
</section>` : '';
    const nueva = nxPie(H);
    return `<div aria-hidden="true" style="position:absolute;left:-60px;right:-60px;top:-200px;height:520px;background:radial-gradient(closest-side,rgba(242,140,70,.15),rgba(242,140,70,0));pointer-events:none"></div>
${hilo}<div id="nx-actual" style="position:relative;padding:18px 20px 120px;scroll-margin-top:0">${top}${cuerpo}${nueva}</div>`;
  }
  const barraNexa = quieta => `<form class="v3-flota${quieta ? '' : ' v3-sube'}${S.nxOye ? ' nxa-oye' : ''}" data-f="nexa" style="position:absolute;left:16px;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:5;margin:0">
<label for="nx-q" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">Escríbele a Nexa</label>
${compositor('nx-q', '', innerWidth < 460 && NX && NX.hayVoz() ? 'Responde a Nexa' : 'Responde a Nexa o pregunta otra cosa', 52)}
${S.nxOye ? `<button type="button" data-a="nexa-callar" class="nxa-cancelar v3-press" style="${BTN}">Cancelar</button>` : ''}
</form>`;
  // ── Hablarle a Nexa ─────────────────────────────────────────────────────────
  // El navegador pide el permiso del micrófono al tocarlo; «Te escucho» solo sale cuando de verdad está oyendo.
  let oido = null;
  const AVISO_VOZ = { 'not-allowed': 'El navegador no tiene permiso para usar el micrófono.', 'service-not-allowed': 'El navegador no tiene permiso para usar el micrófono.', 'audio-capture': 'No encontré un micrófono.', network: 'El dictado necesita internet. Puedes escribirlo.', 'no-speech': 'No te oí. Toca el micrófono y habla.', '': 'No te oí. Toca el micrófono y habla.' };
  function hablar() {
    if (!NX || !NX.hayVoz()) return;
    if (oido) { oido.parar(); return; }                       // tocarlo otra vez: ya terminé, responde
    if (!tok()) { g('ugPedirSesion')?.('hablar con Nexa'); return; }
    const de = S.screen;
    const mio = oido = NX.escuchar({
      alEmpezar() {
        if (oido !== mio) return;
        S.nxOye = { texto: '', de }; S.nxVerHist = false;
        try { navigator.vibrate && navigator.vibrate(18); } catch (_) {}
        ir('nexa', { sinAnim: true, sinFoco: true });
        // El foco va a un control corto: si el lector de pantalla leyera la pantalla entera, su voz entraría en el dictado
        [...marco.querySelectorAll('[data-a="nexa-callar"], form.nxa-oye [data-a="nexa-hablar"]')].find(b => b.getClientRects().length)?.focus({ preventScroll: true });
      },
      alOir(t) {
        if (oido !== mio || !S.nxOye) return;
        S.nxOye.texto = t;
        marco.querySelectorAll('[data-nxa-texto]').forEach(x => { x.textContent = t; x.dataset.largo = largoDe(t); });
      },
      alAcabar({ texto, error }) {
        if (oido !== mio) return;
        oido = null;
        if (texto && error !== 'cancelado') { S.nxOye = null; preguntar(texto); return; }
        dejarDeOir();
        if (error === 'cancelado') return;
        const aviso = AVISO_VOZ[error] || 'No pude escucharte. Puedes escribirlo.';
        toastV3(aviso); decir(aviso);
      },
    });
  }
  /** Cierra «Te escucho» y deja a la persona donde estaba. */
  function dejarDeOir() {
    const o = S.nxOye; S.nxOye = null;
    if (!o || S.screen !== 'nexa') return;
    if (o.de === 'nexa') { pintar({ sinAnim: true }); return; }
    if (history.state && history.state.v3 === 'nexa') history.back(); else ir(o.de || 'home', { reemplazar: true });
  }
  function callar() { if (oido) oido.cancelar(); else dejarDeOir(); }
  /** Lo que un lector de pantalla dice en voz alta. Vive fuera de la pantalla, que se repinta con cada trozo de la respuesta. */
  function decir(t) { const v = d.getElementById('nxa-voz'); if (v) v.textContent = t; }
  /** En qué está Nexa, para el aro. */
  function estadoNexa() {
    const N = S.nexa;
    if (S.screen !== 'nexa' || S.nxVerHist) return '';
    return S.nxOye ? 'oye' : N.thinking ? 'piensa' : N.escribiendo ? 'escribe' : N.error && !['IA_LOGIN', 'IA_LIMITE', 'IA_SIN_LURS', 'IA_EN_CURSO'].includes(N.code) ? 'falla' : 'listo';
  }
  let nxaFase = '';   // la fase que se pintó por última vez
  function nexaAccion(x) {
    if (!x) return;
    if (x.tipo === 'filtrar_categoria') { S.cat = CATS.some(c => c[0] === x.valor) ? x.valor : 'todo'; ir('explore'); return; }
    if (x.tipo === 'buscar') { buscarEnCatalogo(x.valor); return; }
    const sesion = (fn, que) => (yo() ? fn() : g('ugPedirSesion')?.(que));
    switch (x.valor) {
      case 'main': ir('home'); break;
      case 'favs': sesion(() => abrirFavoritos(), 'ver tus favoritos'); break;
      case 'economia': ir('economy'); break;
      case 'profile': sesion(() => abrirPerfil(yo()), 'ver tu perfil'); break;
      case 'new': ir('blog'); break;
      case 'academy': location.href = '/academy/' + (/^[a-z0-9-]{1,60}$/.test(x.curso || '') ? `?c=${x.curso}` : ''); break;
      case 'chats': location.href = './chats.html'; break;
      case 'business': if (window.LurvetaBusiness) window.LurvetaBusiness.abrir(); else location.href = './business.html'; break;
      case 'herramientas': ir('tools'); break;
      case 'publicar': abrirPublicar(); break;
      case 'ajustes': ir('settings'); break;
      case 'ayuda': abrirDesc('ayuda'); break;
      case 'notificaciones': sesion(() => abrirNotificaciones(), 'ver tus notificaciones'); break;
      case 'mensajes-nexa': abrirEco2('nexa-mensajes'); break;
    }
  }
  // «Buscar X» que propone Nexa: el buscador del catálogo, sin gastar otro mensaje de Nexa
  async function buscarEnCatalogo(q) {
    const texto = String(q || '').trim().slice(0, 80); if (!texto) return;
    const n = ++nexaSeq;
    archivarTurno(); S.nxIrActual = true; S.nxVerHist = false; S.nxOye = null;
    decir('Nexa está buscando');
    S.filt = {}; S.nexa = { q: texto, modo: 'catalogo', thinking: true, texto: '', bloques: [], acciones: [], lurs: null, items: [], error: '', code: '' };
    ir('nexa');
    const s2 = await jget(`/search/query?q=${encodeURIComponent(texto)}&limit=24`, 8000);
    if (n !== nexaSeq) return;
    const lista = s2.ok && Array.isArray(s2.d.items) ? s2.d.items : [];
    S.nexa = { ...S.nexa, modo: 'catalogo', thinking: false, texto: lista.length ? `Encontré ${lista.length} resultado${lista.length === 1 ? '' : 's'}.` : pideNexa(texto) ? nexaFrase() : 'Esta vez no hay coincidencias.', items: lista };
    if (S.screen === 'nexa') decir(S.nexa.texto);
    if (S.screen === 'nexa') pintar({ sinAnim: true, mantener: true });
  }
  // La respuesta anterior pasa al hilo (solo las que salieron bien; como mucho 8 turnos en pantalla)
  function archivarTurno() {
    const N = S.nexa;
    if (N && N.q && !N.thinking && !N.error && (N.texto || (N.bloques || []).length)) S.nxHilo = [...(S.nxHilo || []), { q: N.q, texto: N.texto, bloques: N.bloques, n: (N.items || []).length, ayuda: N.ayuda }].slice(-8);
  }
  const PAUSA_CONV = 3 * 3600e3;   // igual que el servidor (modulos/nexus/memoria.js): una pausa de 3 h empieza otra conversación
  function turnosDe(historial) {
    const turnos = [];
    for (const m of historial) {
      if (m.rol === 'user') turnos.push({ q: String(m.texto || ''), fecha: m.fecha });
      else if (m.rol === 'assistant' && turnos.length && !turnos[turnos.length - 1].hecho) { const { lead, bloques } = partirRespuesta(m.texto || ''); Object.assign(turnos[turnos.length - 1], { texto: lead, bloques, n: (m.items || []).length, hecho: true }); }
    }
    return turnos.filter(t => t.hecho && t.q);
  }
  function conversacionActual(turnos, ahora = Date.now()) {
    let i = turnos.length;
    let ref = ahora;
    while (i > 0) { const f = +new Date(turnos[i - 1].fecha || 0); if (!f || ref - f > PAUSA_CONV) break; ref = f; i--; }
    return turnos.slice(i);
  }
  // Con sesión, la primera vez se trae lo que Nexa recuerda (30 días, cualquier dispositivo) para que se vea la conversación
  async function cargarHiloGuardado(actual) {
    if (S.nxCargado || !tok()) return;
    S.nxCargado = true;
    const r = await jget('/nexus/historial', 8000);
    if (!r.ok || !Array.isArray(r.d.historial)) { S.nxCargado = false; return; }
    const todos = turnosDe(r.d.historial);
    // Solo la conversación de ahora (sin pausas de más de 3 h) se ve en pantalla; lo de antes queda en «Historial»
    const actualConv = conversacionActual(todos);
    S.nxPasado = todos.slice(0, todos.length - actualConv.length);
    const previos = actualConv;
    if (!previos.length) { if (S.nxPasado.length && S.screen === 'nexa') pintar({ sinAnim: true, mantener: true }); return; }
    // Lo que ya está en pantalla manda: solo se añaden los turnos guardados que van antes
    const ya = new Set((S.nxHilo || []).map(t => t.q).concat(actual || []));
    S.nxHilo = previos.filter(t => !ya.has(t.q)).concat(S.nxHilo || []).slice(-8);
    S.nxIrActual = true;
    if (S.screen === 'nexa') pintar({ sinAnim: true, mantener: true });
  }
  async function nuevaConversacion(b) {
    if (b) { b.disabled = true; b.textContent = 'Borrando…'; }
    if (tok()) {
      const r = await jenviar('/nexus/historial', 'DELETE');
      if (!r.ok) { if (b) { b.disabled = false; b.textContent = 'Nueva conversación'; } toastV3('No se pudo empezar de cero. Inténtalo otra vez.'); return; }
    }
    ++nexaSeq; S.nxHilo = []; S.nxPasado = []; S.nxVerHist = false; S.nxCargado = true; S.nxAyuda = null;
    S.nexa = { q: '', thinking: false, texto: '', bloques: [], acciones: [], lurs: null, items: [], error: '', code: '' };
    toastV3('Conversación nueva. Nexa ya no recuerda lo anterior.');
    ir('home', { foco: true });
  }
  let nexaSeq = 0;
  // Lee los eventos «parcial» (texto mientras escribe), «fin» (la respuesta completa) y «error» de /nexus/chat en vivo
  /** La respuesta como texto corrido, para leerla en voz alta. */
  const textoNexa = N => [N.texto, ...(N.bloques || []).map(b => b.tipo === 'code' ? 'Bloque de código.' : b.items ? b.items.map((x, i) => (b.tipo === 'ol' ? `${b.inicio + i}. ` : '') + nxPlano(x)).join('. ') : nxPlano(b.texto || (b.lineas || []).join(' '))), (N.items || []).length ? `${N.items.length} resultado${N.items.length === 1 ? '' : 's'} del catálogo.` : ''].filter(Boolean).join(' ');
  /** A medio escribir, una negrita sin cerrar dejaba ver los asteriscos. */
  const cerrarNegrita = t => { const x = t.replace(/\*+$/, ''); return x.slice(x.lastIndexOf('\n') + 1).split('**').length % 2 ? x : `${x}**`; };
  async function leerEnVivo(r, n) {
    const rd = r.body.getReader(), dec = new TextDecoder();
    let buf = '', fin = null, pend = null, cuadro = 0;
    const mostrar = () => { cuadro = 0; if (n !== nexaSeq || pend == null) return; const { lead, bloques } = partirRespuesta(cerrarNegrita(pend)); pend = null; if (!S.nexa.escribio) S.nxEntra = true; S.nexa = { ...S.nexa, thinking: false, escribiendo: true, escribio: true, texto: lead, bloques }; if (S.screen === 'nexa') pintar({ sinAnim: true, mantener: true }); };
    for (;;) {
      const { value, done } = await rd.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const bloque = buf.slice(0, i); buf = buf.slice(i + 2);
        const ev = (bloque.match(/^event: *(.+)$/m) || [])[1], dato = (bloque.match(/^data: *(.+)$/m) || [])[1];
        let o; try { o = JSON.parse(dato || '{}'); } catch (_) { continue; }
        if (ev === 'parcial' && o.texto) { pend = o.texto; if (!cuadro) cuadro = requestAnimationFrame(mostrar); }
        else if (ev === 'fin' || ev === 'error') fin = o;
      }
    }
    if (cuadro) cancelAnimationFrame(cuadro);
    if (n === nexaSeq) S.nexa = { ...S.nexa, escribiendo: false };
    return fin || { ok: false, error: 'La respuesta se cortó. Inténtalo otra vez.' };
  }
  const zonaDe = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) { return ''; } };
  const NEXA_VACIA = () => ({ q: '', thinking: false, texto: '', bloques: [], acciones: [], lurs: null, items: [], error: '', code: '' });
  function tarjetaApoyo(j) {
    ++nexaSeq; S.nxAyuda = null; S.nexa = NEXA_VACIA(); S.nxHilo = (S.nxHilo || []).filter(t => !t.ayuda);
    ir('home', { reemplazar: true, sinAnim: true, sinFoco: true });
    window.LurvetaApoyo.abrir({
      respuesta: j,
      enviar: async (mensaje, estado) => {
        const h = { 'Content-Type': 'application/json' }; if (tok()) h.Authorization = `Bearer ${tok()}`;
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 40000);
        try { const r = await fetch(API() + '/nexus/chat', { method: 'POST', headers: h, signal: ctl.signal, body: JSON.stringify({ mensaje, contexto: { pestana: 'v3-nexa' }, ayuda: { estado, zona: zonaDe(), tarjeta: true } }) }); return r.ok ? await r.json() : null; }
        finally { clearTimeout(t); }
      },
      // Ya habla de otra cosa: esa respuesta sigue en el chat de siempre
      alSalir: (r, mensaje) => { if (r) { ponerRespuesta(mensaje, r); ir('nexa', { sinAnim: true }); } },
    });
  }
  function ponerRespuesta(q, j) {
    const lista = Array.isArray(j.items) ? j.items : [], { lead, bloques } = partirRespuesta(j.texto || (lista.length ? `Encontré ${lista.length} resultado${lista.length === 1 ? '' : 's'}.` : 'Esta vez no hay coincidencias.'));
    S.nexa = { ...NEXA_VACIA(), q, texto: lead, bloques, items: lista, acciones: Array.isArray(j.acciones) ? j.acciones.slice(0, 3) : [], lurs: j.lurs || null };
    S.nxIrActual = true;
  }
  async function preguntar(q) {
    const texto = String(q || '').trim().slice(0, 1500);
    if (!texto) { d.getElementById('nx-home')?.focus(); return; }
    if (pideNexa(texto)) { S.query = ''; if (oido) { const x = oido; oido = null; x.cancelar(); } return buscarEnCatalogo(texto); }   // «nexa», «descargar nexa»: es del catálogo y no gasta uso
    const n = ++nexaSeq;
    S.query = ''; S.filt = {};
    if (oido) { const x = oido; oido = null; x.cancelar(); }   // escribió mientras escuchaba: manda lo escrito
    archivarTurno(); S.nxIrActual = true; S.nxVerHist = false; S.nxOye = null;
    decir('Nexa está pensando');
    S.nexa = { q: texto, thinking: true, texto: '', bloques: [], acciones: [], lurs: null, items: [], error: '', code: '' };
    ir('nexa', { sinAnim: S.screen === 'nexa' });
    cargarHiloGuardado(texto);
    const h = { 'Content-Type': 'application/json' }; if (tok()) h.Authorization = `Bearer ${tok()}`;
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 40000);
    let r, j = {};
    try {
      // El equipo (sistema, RAM aproximada, GPU) solo sirve para «¿me funciona en mi celular?»; se pide una vez por sesión
      if (S.nxEquipo === undefined) S.nxEquipo = window.UGDispositivo ? await Promise.race([window.UGDispositivo().catch(() => null), new Promise(ok => setTimeout(() => ok(null), 800))]) : null;
      r = await fetch(API() + '/nexus/chat', { method: 'POST', headers: h, signal: ctl.signal, body: JSON.stringify({ mensaje: texto, contexto: { pestana: 'v3-nexa' }, stream: true, ayuda: { estado: S.nxAyuda || null, zona: zonaDe(), tarjeta: true }, ...(S.nxEquipo ? { dispositivo: S.nxEquipo } : {}) }) });
      // Si el servidor responde en vivo (SSE), el texto se va mostrando mientras Nexa escribe; si no, JSON como siempre
      j = r.ok && /event-stream/i.test(r.headers.get('content-type') || '') ? await leerEnVivo(r, n) : await r.json().catch(() => ({}));
    } catch (e) { r = null; j = { error: e.name === 'AbortError' ? 'Tardé demasiado en responder. Inténtalo otra vez.' : 'Sin conexión. Inténtalo otra vez.' }; }
    finally { clearTimeout(t); }
    if (n !== nexaSeq) return;
    // La respuesta de ayuda sale en su tarjeta, a pantalla completa. Lo que escribió no queda en la conversación ni en la pantalla
    if (r && r.ok && j.ok && j.ayuda && j.ayuda.tarjeta && window.LurvetaApoyo) return tarjetaApoyo(j);
    if (r && r.status === 402 && (j.code === 'IA_LIMITE' || j.code === 'IA_SIN_LURS')) {
      S.nexa = { ...S.nexa, thinking: false, error: j.error || 'Se acabó tu uso de Nexa por ahora.', code: j.code };
    } else if (r && (r.status === 401 || r.status === 429)) {
      S.nexa = { ...S.nexa, thinking: false, error: j.error || (r.status === 401 ? 'Crea tu cuenta gratis para hablar con Nexa.' : 'Espera unos segundos y vuelve a preguntar.'), code: r.status === 401 ? 'IA_LOGIN' : (j.code || 'IA_EN_CURSO') };
    } else if (!r || !r.ok || !j.ok) {
      S.nexa = { ...S.nexa, thinking: false, error: j.error || 'Nexa no pudo responder ahora.' };
    } else {
      let lista = Array.isArray(j.items) ? j.items : [];
      if (!lista.length && !String(j.texto || '').trim()) {   // sin texto ni tarjetas: la búsqueda del catálogo responde. Si Nexa solo conversa, no se ponen tarjetas
        const s = await jget(`/search/query?q=${encodeURIComponent(texto)}&limit=24`, 8000);
        if (s.ok && Array.isArray(s.d.items)) lista = s.d.items;
      }
      if (n !== nexaSeq) return;
      const { lead, bloques } = partirRespuesta(j.texto || (lista.length ? `Encontré ${lista.length} resultado${lista.length === 1 ? '' : 's'}.` : 'Esta vez no hay coincidencias.'));
      S.nexa = { ...S.nexa, thinking: false, texto: lead, bloques, items: lista, acciones: Array.isArray(j.acciones) ? j.acciones.slice(0, 3) : [], lurs: j.lurs || null, ayuda: !!j.ayuda };
      S.nxAyuda = (j.ayuda && j.ayuda.estado) || null;   // por dónde va la respuesta de ayuda, sin lo que se escribió
    }
    // La respuesta entra con un fundido suave (en el chat); si ya se fue escribiendo en vivo, no se repite la entrada
    S.nxEntra = !S.nexa.escribio;
    S.nxIrActual = true;
    if (S.screen === 'nexa') decir(S.nexa.error ? `No pude responder. ${S.nexa.error}` : `Nexa: ${textoNexa(S.nexa)}`);
    if (S.screen === 'nexa') pintar({ sinAnim: true, mantener: true });
  }

  // ── 4 · Explorar ────────────────────────────────────────────────────────────
  const POR_PAGINA = 24;
  let explorarMostrados = 0, explorarVolver = 0;   // explorarVolver: cuántas tarjetas restaurar al volver o repintar
  function listaExplorar() { const l = catalogo(); return S.cat === 'todo' ? l : l.filter(i => i.category === S.cat); }
  function explorar() {
    const todos = catalogo(), lista = listaExplorar();
    const conImg = i => i.image && !VIDEO_RE.test(i.image);
    const hero = lista.find(conImg) || lista[0];
    const recientes = hero && Date.now() - new Date(hero.createdAt || 0) < 14 * 864e5;
    const tend = [...lista].filter(i => i !== hero).sort((a, b) => (b.descargasEfectivas || 0) - (a.descargasEfectivas || 0)).slice(0, 8);
    const nexaVa = S.cat === 'todo' || S.cat === 'Apps';
    const cats = CATS.filter(([k]) => k === 'todo' || todos.some(i => i.category === k) || k === 'Apps');
    explorarMostrados = Math.min(lista.length, Math.max(POR_PAGINA, explorarVolver)); explorarVolver = 0;
    const ex = hero ? (hero.extraData || {}) : {};
    const heroHTML = hero ? `<button class="v3-press v3-rise" data-a="abrir" data-id="${esc(hero._id)}" aria-label="Abrir ${esc(hero.title)}" style="${BTN};position:relative;display:block;width:100%;height:300px;margin-top:22px;padding:0;border-radius:26px;background:transparent;color:#F4F1EC;text-align:left;animation-delay:.18s">
<span style="position:absolute;inset:0;border-radius:26px;overflow:hidden;box-shadow:0 40px 70px -30px rgba(0,0,0,1),inset 0 0 0 1px rgba(255,255,255,.08)"><img src="${esc(img(hero.image, 'c_fill,g_auto,w_900,h_700,q_auto,f_auto'))}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 30%"><span style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,7,10,0) 35%,rgba(7,7,10,.95) 100%)"></span></span>
<span style="position:absolute;left:20px;top:20px;padding:5px 9px;border-radius:999px;background:${A};color:#0B0A0C;font-size:9px;font-weight:700;letter-spacing:.1em">${recientes ? 'ESTRENO' : 'DESTACADO'}</span>
<span style="position:absolute;left:20px;right:20px;bottom:20px;display:flex;flex-direction:column;gap:6px">
<span style="${SERIF};font-size:44px;line-height:.92;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(hero.serieInfo?.base || hero.title)}</span>
<span style="font-size:12px;color:#B8B1A8">${esc(['@' + (hero.usuario || 'lurveta'), cat(hero.category), ex.plataforma || ex.so || ''].filter(Boolean).join(' · '))}</span>
</span>
</button>` : nexaVa && todos.length ? '' : `<div class="v3-rise" style="margin-top:22px;height:300px;border-radius:26px;background:#100F14;box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)" aria-label="Cargando"></div>`;
    return `<div style="position:relative;padding:0 24px 110px">
${header()}
<div style="margin-top:4px">${tabs('explore')}</div>
<h1 class="v3-rise" style="margin:26px 0 0;${SERIF};font-weight:400;font-size:52px;line-height:.95;letter-spacing:-.02em;animation-delay:.06s">Explorar</h1>
<div class="v3-hs v3-rise" role="group" aria-label="Categorías" style="gap:8px;margin:18px -24px 0;padding:0 24px;animation-delay:.12s">${cats.map(([k, l]) =>
      `<button data-a="cat" data-k="${k}" aria-pressed="${S.cat === k}" style="${BTN};flex:none;height:38px;padding:0 16px;border-radius:19px;font-size:13px;font-weight:500;white-space:nowrap;background:${S.cat === k ? '#F4F1EC' : 'transparent'};color:${S.cat === k ? '#0B0A0C' : '#E8E2D9'};box-shadow:${S.cat === k ? 'none' : 'inset 0 0 0 1px rgba(255,255,255,.16)'};transition:background .3s ease,color .3s ease">${l}</button>`).join('')}</div>
${heroHTML}
${tend.length ? `<div class="v3-rise" style="margin-top:36px;display:flex;justify-content:space-between;align-items:baseline;animation-delay:.24s"><span style="${SERIF};font-size:28px">En tendencia</span><span style="font-size:12px;color:#8E8880">Más descargados</span></div>
<div class="v3-hs" style="gap:14px;margin:16px -24px 0;padding:0 24px 8px">${tend.map((it, i) => cardHTML(tarjeta(it, i), '208px', '284px', '28px')).join('')}</div>` : ''}
<div style="margin-top:34px;display:flex;justify-content:space-between;align-items:baseline"><span style="${SERIF};font-size:28px">Catálogo</span><span style="font-size:12px;color:#8E8880">${nexaVa && !lista.length ? '' : `${nfmt(lista.length)} ${lista.length === 1 ? 'publicación' : 'publicaciones'}`}</span></div>
<div id="v3-catalogo" style="margin-top:16px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">${nexaVa ? cardNexa('100%', '236px', '24px') : ''}${lista.slice(0, explorarMostrados).map((it, i) => cardHTML(tarjeta(it, i % 6), '100%', '236px', '24px')).join('')}</div>
<div id="v3-mas" style="height:1px"></div>
</div>`;
  }
  const flotaNexa = () => `<button class="v3-press v3-toast v3-flota" data-a="pregunta-nexa" style="${BTN};position:absolute;left:50%;bottom:calc(22px + env(safe-area-inset-bottom));transform:translateX(-50%);height:50px;padding:0 20px 0 16px;border-radius:25px;display:flex;align-items:center;gap:10px;background:#16141B;color:#F4F1EC;font-size:14px;font-weight:500;white-space:nowrap;box-shadow:0 20px 40px -10px rgba(0,0,0,.9),inset 0 0 0 1px rgba(255,255,255,.14);animation-delay:.6s;z-index:5">${aroNx(20)}Pregúntale a Nexa</button>`;
  function masCatalogo() {
    const caja = d.getElementById('v3-catalogo'); if (!caja) return;
    const lista = listaExplorar(); if (explorarMostrados >= lista.length) return;
    const desde = explorarMostrados; explorarMostrados = Math.min(lista.length, desde + POR_PAGINA);
    caja.insertAdjacentHTML('beforeend', lista.slice(desde, explorarMostrados).map((it, i) => cardHTML(tarjeta(it, i % 6), '100%', '236px', '24px')).join(''));
  }

  // ── 5 · Publicación ─────────────────────────────────────────────────────────
  function publicacion() {
    const it = S.detail; if (!it) return '';
    const ex = it.extraData || {}, esVideo = it.category === 'Video', r = it.resenas && it.resenas.n ? it.resenas : null;
    const portada = img(it.image, 'c_fill,g_auto,w_900,h_1200,q_auto,f_auto') || window.UG_PH || '';
    const dlLabel = S.dl === 'loading' ? 'Descargando…' : S.dl === 'done' ? 'Descargar otra vez' : esVideo ? 'Ver el video' : 'Descargar gratis';
    const dlBg = S.dl === 'loading' ? '#1E1A17' : S.dl === 'done' ? '#F4F1EC' : A, dlFg = S.dl === 'loading' ? '#F4F1EC' : '#0B0A0C';
    const capturas = (Array.isArray(it.images) ? it.images : []).filter(u => u && u !== it.image).slice(0, 8);
    const info = [['Versión', ex.version ? 'v' + ex.version : ''], ['Requiere', ex.so || ex.plataforma || ex.compatible || ex['juego-base'] || ''], ['Tamaño', ex.size || ''],
      ['Categoría', cat(it.category)], ['Actualizado', it.updatedAt || it.createdAt ? new Date(it.updatedAt || it.createdAt).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : ''], ['Precio', 'Gratis']].filter(x => x[1]);
    info.length = info.length >= 4 ? 4 : 2;   // la cuadrícula del diseño: 2×2
    const verif = typeof mapaUsuarios !== 'undefined' && mapaUsuarios[it.usuario] > 0;
    const propio = yo() && String(it.usuario || '').toLowerCase() === yo().toLowerCase();
    const filas = [
      { a: 'pg', data: ' data-p="resenas"', label: 'Reseñas', sub: r ? `${(+r.promedio).toFixed(1).replace('.', ',')} de 5 · ${nfmt(r.n)} reseña${r.n === 1 ? '' : 's'}` : 'Cuenta si te funcionó', path: P.star },
      { a: 'pg', data: ' data-p="comentarios"', label: 'Comentarios', sub: 'Lo que dice la comunidad', path: P.chat },
      ...(esVideo ? [] : [{ a: 'compat', label: '¿Funciona en mi celular?', sub: 'Pregúntale a Nexa por tu equipo', path: P.device }]),
      ...(propio ? [] : [{ a: 'apoyar', label: 'Apoyar al creador', sub: 'Con Lurs · el 90 % llega al creador', path: P.heart }]),
      ...(propio ? [{ a: 'mp-gestionar', data: ` data-id="${esc(it._id)}"`, label: 'Editar o eliminar', sub: 'Gestiona tu publicación', path: P.edit }] : []),
      ...(propio ? [{ a: 'coleccion', label: 'Añadir a una colección', sub: 'Agrúpala con tus otras publicaciones', path: P.plus }] : []),
      ...(esVideo ? [] : [{ a: 'caido', label: 'El enlace no funciona', sub: 'Avísale al equipo', path: P.link }]),
      { a: 'reportar', label: 'Reportar', sub: 'Contenido que no cumple las reglas', path: P.flag, color: '#F09A86', ic: '#F09A86' },
    ];
    // Portada: debajo va la misma imagen de la tarjeta (ya descargada) y encima la grande, que aparece al cargar.
    // Antes, con datos lentos, la portada grande tardaba y se veía todo el bloque negro (reporte de Jhonatan).
    const previa = img(it.image, 'c_fill,g_auto,w_520,h_700,q_auto,f_auto');
    const heroAlto = it.image ? 520 : 300;   // sin portada: cabecera corta, sin un bloque negro enorme
    return `<div style="position:relative;height:${heroAlto}px;background:${it.image ? '#121116' : `radial-gradient(120% 90% at 30% 10%,rgba(242,166,90,.22),rgba(7,7,10,0) 60%),#0E0D11`}">
${it.image ? `${previa && previa !== portada ? `<img src="${esc(previa)}" alt="" aria-hidden="true" onerror="this.remove()" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 35%">` : ''}
<img src="${esc(portada)}" alt="" onload="this.style.opacity=1" onerror="this.onerror=null;${previa && previa !== portada ? 'this.remove()' : "this.src=window.UG_PH||'';this.style.opacity=1"}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 35%;opacity:${previa && previa !== portada ? 0 : 1};transition:opacity .35s">` : ''}
<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,7,10,.5) 0%,rgba(7,7,10,0) 20%,rgba(7,7,10,0) 45%,#07070A 100%)"></div>
</div>
<div style="position:absolute;left:0;right:0;top:0;display:flex;justify-content:space-between;padding:18px 20px">
<button data-a="cerrar" aria-label="Cerrar publicación" style="${ROUND}">${ic(P.back, 20)}</button>
<span style="display:flex;gap:10px"><button data-a="guardar" aria-label="Guardar" aria-pressed="${esFav(it._id)}" style="${ROUND};${esFav(it._id) ? `color:${A}` : ''}">${ic(P.save, 20)}</button><button data-a="compartir" aria-label="Compartir" style="${ROUND}">${ic(P.share, 20)}</button></span>
</div>
<div style="position:relative;margin-top:${it.image ? -140 : -110}px;padding:0 24px 48px;display:flex;flex-direction:column">
<div class="v3-rise" style="display:flex;gap:6px;flex-wrap:wrap;animation-delay:.1s">${chipsDe(it).map(c => `<span style="padding:6px 10px;border-radius:999px;background:rgba(7,7,10,.72);border:1px solid rgba(255,255,255,.16);font-size:10px;font-weight:600;letter-spacing:.1em">${esc(c)}</span>`).join('')}</div>
<h1 class="v3-rise" style="margin:14px 0 0;max-width:300px;${SERIF};font-weight:400;font-size:58px;line-height:.9;letter-spacing:-.02em;animation-delay:.16s;overflow-wrap:anywhere">${esc(it.serieInfo?.base || it.title)}</h1>
<div class="v3-rise" style="margin-top:16px;display:flex;align-items:center;gap:10px;animation-delay:.22s">
<button data-a="autor" aria-label="Ver el perfil de @${esc(it.usuario)}" data-av="${esc(it.usuario)}" style="${BTN};width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#1C1A21;color:#F4F1EC;font-size:12px;font-weight:600;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);padding:0;flex:none">${esc(iniciales(it.usuario))}</button>
<button data-a="autor" style="${BTN};display:flex;flex-direction:column;gap:2px;flex:1;min-width:0;background:none;padding:0;color:#F4F1EC;text-align:left"><span style="display:flex;align-items:center;gap:6px;font-size:14px;font-weight:500">@${esc(it.usuario || 'lurveta')}${verif ? `<span aria-label="Creador verificado" style="width:16px;height:16px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${A}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0B0A0C" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg></span>` : ''}</span><span style="font-size:12px;color:#8E8880">${esc(cat(it.category))}</span></button>
${propio ? '' : `<button data-a="seguir" style="${BTN};height:36px;padding:0 14px;border-radius:18px;background:transparent;color:#F4F1EC;font-size:13px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);flex:none">${S.follow ? 'Siguiendo' : 'Seguir'}</button>`}
</div>
<div class="v3-rise" style="margin-top:20px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:1px solid rgba(255,255,255,.08);border-bottom:1px solid rgba(255,255,255,.08);animation-delay:.28s">
<div style="padding:14px 0;display:flex;flex-direction:column;gap:6px">${r ? `<span style="font-size:18px;font-weight:600">${(+r.promedio).toFixed(1).replace('.', ',')}</span><span style="display:flex;gap:2px" aria-label="${(+r.promedio).toFixed(1)} de 5 estrellas">${starsSvg(+r.promedio)}</span>` : '<span style="font-size:18px;font-weight:600">Nuevo</span><span style="font-size:11px;color:#8E8880">Sin reseñas</span>'}</div>
<div style="padding:14px 0 14px 16px;display:flex;flex-direction:column;gap:6px;border-left:1px solid rgba(255,255,255,.08)"><span style="font-size:18px;font-weight:600">${esVideo ? nfmt((it.vistas || 0) + (it.descargasEfectivas || 0)) : esc(ex.size || nfmt(it.descargasEfectivas || 0))}</span><span style="font-size:11px;color:#8E8880">${esVideo ? 'Vistas' : ex.size ? 'Tamaño' : 'Descargas'}</span></div>
<div style="padding:14px 0 14px 16px;display:flex;flex-direction:column;gap:6px;border-left:1px solid rgba(255,255,255,.08)"><span style="font-size:18px;font-weight:600">${nfmt(r ? r.n : 0)}</span><span style="font-size:11px;color:#8E8880">Reseñas</span></div>
</div>
<div class="v3-rise" style="margin-top:20px;animation-delay:.34s">
<button class="v3-press v3-shine" data-a="descargar" style="${BTN};position:relative;width:100%;height:58px;border-radius:18px;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:10px;background-color:${dlBg};color:${dlFg};font-size:16px;font-weight:600;box-shadow:0 18px 40px -14px rgba(242,166,90,.55)">
${S.dl === 'loading' ? `<span class="v3-bar" style="position:absolute;left:0;bottom:0;height:4px;background:${A};box-shadow:0 0 12px ${A}"></span>` : ''}
<span style="position:relative;display:flex;align-items:center;gap:10px">${ic(esVideo ? P.play : P.dl, 20, 2)}${dlLabel}</span>
</button>
${!esVideo && it.linkStatus && it.linkStatus !== 'online' ? `<p style="margin:10px 2px 0;font-size:12.5px;line-height:1.5;color:#F09A86">${it.linkStatus === 'caido' ? 'Otros usuarios dicen que este enlace ya no funciona.' : 'Este enlace está en revisión.'}</p>` : ''}
</div>
${capturas.length ? `<div class="v3-rise" style="margin-top:30px;${SERIF};font-size:26px;animation-delay:.4s">Capturas</div>
<div class="v3-hs v3-rise" style="gap:12px;margin:14px -24px 0;padding:0 24px 6px;animation-delay:.44s">${capturas.map(u => `<img src="${esc(img(u, 'c_fill,g_auto,w_560,h_316,q_auto,f_auto'))}" alt="Captura de ${esc(it.title)}" loading="lazy" style="flex:none;width:262px;height:148px;border-radius:16px;object-fit:cover;scroll-snap-align:start;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);background:#121116">`).join('')}</div>` : ''}
<div class="v3-rise" style="margin-top:30px;${SERIF};font-size:26px;animation-delay:.48s">Acerca de</div>
<p class="v3-rise" style="margin:10px 0 0;font-size:15px;line-height:1.62;color:#B8B1A8;white-space:pre-line;overflow-wrap:anywhere;animation-delay:.5s">${esc(it.description || 'Sin descripción.')}</p>
${info.length ? `<div class="v3-rise" style="margin-top:22px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;border-radius:18px;overflow:hidden;background:rgba(255,255,255,.07);animation-delay:.54s">${info.map(([k, v]) => `<div style="padding:14px 16px;background:#0D0C11;display:flex;flex-direction:column;gap:4px"><span style="font-size:11px;color:#8E8880">${k}</span><span style="font-size:14px;font-weight:500;overflow-wrap:anywhere">${esc(v)}</span></div>`).join('')}</div>` : ''}
<div class="v3-rise" style="margin-top:30px;${SERIF};font-size:26px">Más de esta publicación</div>
<nav class="v3-rise" aria-label="Más de esta publicación" style="margin-top:6px;display:flex;flex-direction:column">${filas.map(fila).join('')}</nav>
</div>`;
  }
  const esFav = id => { try { return (JSON.parse(localStorage.getItem('favoritos') || '[]') || []).includes(id) || (JSON.parse(localStorage.getItem('favoritos_inv') || '[]') || []).includes(id); } catch (_) { return false; } };
  async function estadoSeguir(it) {
    S.follow = false;
    if (!yo() || !it.usuario || it.usuario.toLowerCase() === yo().toLowerCase()) return;
    const r = await jget(`/usuarios/verifica-seguimiento/${encodeURIComponent(yo())}/${encodeURIComponent(it.usuario)}`, 6000);
    if (S.detail === it) { S.follow = !!r.d.estaSiguiendo; if (S.screen === 'detail') refrescar(); }
  }

  // Abrir con la transición del diseño: la tarjeta crece hasta ser la portada de la publicación
  // ugSeo (script.js) pone título, canonical y datos estructurados, pero también mete la ficha vieja en el historial
  // (ugFichaEnHistorial / ugFichaFueraDelHistorial). La v3 lleva su propio historial: se usa ugSeo sin tocarlo.
  function seo(it) {
    if (typeof ugSeo !== 'function') return;
    const w = window, a = w.ugFichaEnHistorial, b = w.ugFichaFueraDelHistorial;
    try { w.ugFichaEnHistorial = () => {}; w.ugFichaFueraDelHistorial = () => {}; ugSeo(it); } catch (_) {} finally { w.ugFichaEnHistorial = a; w.ugFichaFueraDelHistorial = b; }
  }
  function abrirPublicacion(it, el) {
    if (!it) return;
    const marco = d.getElementById('v3-marco');
    S.detail = it; S.dl = 'idle'; S.follow = null;
    if (S.screen !== 'detail') S.from = S.screen;
    estadoSeguir(it);
    seo(it);
    contarVista(it);
    // Desde una vista antigua se vuelve primero a la v3 (antes cambiaba la URL y la pantalla no)
    if (S.legado) { S.legado = false; html.classList.remove('v3-legado'); raiz && (raiz.querySelector('#v3-volver').hidden = true); }
    if (!el || !marco || quieto()) { ir('detail', { id: it._id }); return; }
    cancelarTransicion();
    if (S.screen === 'explore') { const m = marco.querySelector('main.v3-scr'); if (m) memExplorar = { y: m.scrollTop, n: explorarMostrados, tiras: [...m.querySelectorAll('.v3-hs')].map(t => t.scrollLeft) }; }
    // La entrada del historial va de una vez: Atrás durante la animación vuelve a donde estabas y la cancela
    DETS.set(it._id, it); anotar('detail', { id: it._id });
    const r = el.getBoundingClientRect(), p = marco.getBoundingClientRect();
    const gh = d.createElement('div');
    gh.setAttribute('aria-hidden', 'true'); gh.className = 'v3-ghost';
    const fuente = el.querySelector('img');
    gh.innerHTML = `<div class="v3-ghost-fondo"></div><div class="v3-ghost-img" style="left:${r.left - p.left}px;top:${r.top - p.top}px;width:${r.width}px;height:${r.height}px;border-radius:20px"><img src="${esc(fuente ? fuente.currentSrc || fuente.src : img(it.image))}" alt=""><div class="v3-ghost-deg"></div></div>`;
    marco.appendChild(gh); ghostAbierto = gh;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      gh.classList.add('full');
      const gi = gh.querySelector('.v3-ghost-img');
      Object.assign(gi.style, { left: '0px', top: '0px', width: p.width + 'px', height: '520px', borderRadius: '0px' });
    }));
    abrirT = setTimeout(() => { abrirT = null; ir('detail', { id: it._id, sinAnim: true, desdeHistoria: true, forzar: true }); setTimeout(() => { gh.remove(); if (ghostAbierto === gh) ghostAbierto = null; }, 120); }, 580);
  }
  // Vista para Nexa y las estadísticas del creador: lo mismo que hacía la ficha de siempre (a los 3 s, 1 por persona y día)
  let vistaT = null;
  function contarVista(it) {
    clearTimeout(vistaT);
    try { window.dispatchEvent(new CustomEvent('ug:detalle', { detail: it._id })); } catch (_) {}
    vistaT = setTimeout(() => {
      if (S.detail !== it || (S.screen !== 'detail' && S.screen !== 'page')) return;
      try { if (typeof nexusTrack === 'function') nexusTrack('view', { itemId: it._id }); } catch (_) {}
      fetch(`${API()}/items/${encodeURIComponent(it._id)}/vista`, { method: 'POST', keepalive: true, headers: tok() ? { Authorization: `Bearer ${tok()}` } : {} }).catch(() => {});
    }, 3000);
  }
  window.openDetail = function (item) { abrirPublicacion(item, null); };   // Nexa, notificaciones, enlaces compartidos

  // ── Páginas de la publicación: reseñas y comentarios ───────────────────────
  // Bloques de las páginas del diseño (13 · PÁGINAS): cabecera, titular, burbujas, campos, chips, barras y botones
  const bloque = (html, extra = '') => `<div class="v3-rise" style="margin-top:18px;animation-delay:.14s${extra}">${html}</div>`;
  const pSec = (t, r) => bloque(`<div style="margin-top:12px;display:flex;justify-content:space-between;align-items:baseline;gap:10px"><span style="${SERIF};font-size:26px;line-height:1.05">${t}</span>${r ? `<span style="flex:none;font-size:12px;color:#8E8880">${r}</span>` : ''}</div>`);
  const BURBUJA = { me: ['flex-end', A, '#0B0A0C', 'none', '20px 20px 6px 20px'], them: ['flex-start', '#16141B', '#F4F1EC', 'inset 0 0 0 1px rgba(255,255,255,.08)', '6px 20px 20px 20px'] };
  const pChat = l => bloque(`<div style="display:flex;flex-direction:column;gap:12px">${l.map(([q, t, n]) => { const m = BURBUJA[q]; return `<div style="display:flex;flex-direction:column;align-items:${m[0]};gap:4px">${n ? `<span style="font-size:11px;color:#8E8880;padding:0 6px">${esc(n)}</span>` : ''}<span style="max-width:86%;padding:11px 15px;border-radius:${m[4]};background:${m[1]};color:${m[2]};box-shadow:${m[3]};font-size:14px;line-height:1.45;white-space:pre-line;overflow-wrap:anywhere">${esc(t)}</span></div>`; }).join('')}</div>`);
  const pCampo = (id, label, ph, val = '') => bloque(`<div style="display:flex;flex-direction:column;gap:14px"><div style="display:flex;flex-direction:column;gap:7px"><label for="${id}" style="font-size:12.5px;font-weight:500;color:#C9C2B8">${label}</label><textarea id="${id}" name="t" maxlength="500" placeholder="${ph}" rows="3" style="padding:14px 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15px;line-height:1.5;resize:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)">${esc(val)}</textarea></div></div>`);
  const pFilas = l => bloque(`<nav style="display:flex;flex-direction:column">${l.map(m => `<button data-a="${m.a}"${m.data || ''} style="${BTN};display:flex;align-items:center;gap:14px;width:100%;min-height:60px;padding:8px 4px;background:none;color:#F4F1EC;text-align:left;border-bottom:1px solid rgba(255,255,255,.07)"><span style="flex:none;width:36px;height:36px;border-radius:11px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.05);color:${m.color || '#F4F1EC'}">${ic(m.path, 19)}</span><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px"><span style="font-size:15px;font-weight:500;color:${m.color || '#F4F1EC'}">${esc(m.label)}</span>${m.sub ? `<span style="font-size:12px;line-height:1.35;color:#8E8880">${esc(m.sub)}</span>` : ''}</span>${m.badge ? `<span style="flex:none;padding:4px 8px;border-radius:999px;background:${m.badgeColor ? 'rgba(240,154,134,.14)' : 'rgba(242,166,90,.14)'};color:${m.badgeColor || A};font-size:9.5px;font-weight:700;letter-spacing:.08em">${esc(m.badge)}</span>` : ''}<span style="flex:none;color:#6E6962">${ic(P.chev, 18)}</span></button>`).join('')}</nav>`);
  // Notas con tono del diseño: nexa (violeta, chispa) y warn (coral, bandera)
  const NOTA_TONO = { nexa: ['rgba(140,120,255,.09)', 'inset 0 0 0 1px rgba(167,155,255,.3)', '#E1DCFF', 'M12 2.5c.7 5.4 3 8.3 9 9-6 .7-8.3 3.6-9 9-.7-5.4-3-8.3-9-9 6-.7 8.3-3.6 9-9z', '#B3A8FF'],
    warn: ['rgba(240,154,134,.08)', 'inset 0 0 0 1px rgba(240,154,134,.3)', '#F7C9BD', 'M5.5 21V4M5.5 4.5h11l-2 4 2 4h-11', '#F09A86'] };
  const pNotaT = (t, tono) => { const n = NOTA_TONO[tono]; return n ? bloque(`<div style="display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:18px;background:${n[0]};box-shadow:${n[1]}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${n[4]}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;margin-top:1px"><path d="${n[3]}"></path></svg><span style="font-size:13.5px;line-height:1.5;color:${n[2]}">${t}</span></div>`) : pNota(t); };
  const pNota = t => bloque(`<div style="display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:18px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#6E6962" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;margin-top:1px"><path d="M12 12m-3 0a3 3 0 106 0 3 3 0 10-6 0"></path></svg><span style="font-size:13.5px;line-height:1.5;color:#B8B1A8">${t}</span></div>`);
  const pTarjetas = l => bloque(`<div class="v3-hs" style="gap:12px;margin:0 -24px;padding:0 24px 6px">${l.map((it, i) => cardHTML(tarjeta(it, i), '156px', '214px', '21px')).join('')}</div>`);
  const pBoton = l => bloque(`<div style="display:flex;flex-direction:column;gap:10px"><button type="submit" class="v3-press v3-shine" style="${BTN};height:54px;border-radius:18px;background-color:${A};color:#0B0A0C;font-size:15.5px;font-weight:600;box-shadow:0 18px 40px -14px rgba(242,166,90,.5)">${l}</button></div>`);
  const pChips = (a, opciones, sel) => bloque(`<div class="v3-hs" style="gap:8px;margin:0 -24px;padding:0 24px 2px">${opciones.map(([k, l]) => { const on = sel === k; return `<button type="button" data-a="${a}" data-k="${k}" aria-pressed="${on}" style="${BTN};flex:none;height:40px;padding:0 15px;border-radius:20px;font-size:13px;font-weight:500;white-space:nowrap;background:${on ? '#F4F1EC' : 'transparent'};color:${on ? '#0B0A0C' : '#E8E2D9'};box-shadow:${on ? 'none' : 'inset 0 0 0 1px rgba(255,255,255,.16)'};transition:background .3s ease,color .3s ease">${l}</button>`; }).join('')}</div>`);
  const pBarras = l => bloque(`<div style="display:flex;flex-direction:column;gap:12px">${l.map(([label, v, w]) => `<div style="display:flex;flex-direction:column;gap:6px"><span style="display:flex;justify-content:space-between;font-size:13px"><span style="color:#C9C2B8">${label}</span><span style="font-weight:600">${v}</span></span><span style="height:6px;border-radius:3px;background:rgba(255,255,255,.07);overflow:hidden"><span class="v3-bar" style="display:block;height:100%;max-width:${w}%;border-radius:3px;background:linear-gradient(90deg,rgba(242,166,90,.55),${A})"></span></span></div>`).join('')}</div>`);
  const titularPartido = t => { const p = String(t || '').trim().split(/\s+/); if (p.length < 2) return ['', p[0] || '']; const em = p.pop(); return [p.join(' '), em]; };
  function pagina() {
    const pg = S.page || {}, it = S.detail;
    const cab = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><button data-a="volver" aria-label="Volver" style="${ROUND};flex:none">${ic(P.back, 20)}</button><span style="flex:1;text-align:center;font-size:11px;font-weight:600;letter-spacing:.3em;line-height:1.4">${esc(pg.titulo || '')}</span><span style="width:44px;flex:none"></span></div>`;
    const h1 = (h, em) => `<h1 class="v3-rise" style="margin:26px 0 0;${SERIF};font-weight:400;font-size:46px;line-height:.96;letter-spacing:-.02em;animation-delay:.06s;overflow-wrap:anywhere">${esc(h)} <em style="color:${A}">${esc(em)}</em></h1>`;
    const lead = t => t ? `<p class="v3-rise" style="margin:10px 0 0;font-size:14px;line-height:1.55;color:#A39C93;animation-delay:.1s">${t}</p>` : '';
    let cuerpo = '';
    if (pg.tipo === 'comentarios') {
      const l = Array.isArray(pg.datos) ? pg.datos : null, mio = (yo() || '').toLowerCase();
      cuerpo = h1('La', 'conversación.')
        + (l === null ? lead('Cargando…') : l.length ? pChat(l.slice(0, 60).map(c => String(c.usuario || '').toLowerCase() === mio ? ['me', c.texto, 'Tú'] : ['them', c.texto, '@' + c.usuario])) : lead('Nadie ha comentado todavía. Sé el primero.'))
        + `<form data-f="comentar">${pCampo('v3-com', 'Escribe una opinión…', yo() ? 'Escribe una opinión…' : 'Inicia sesión para comentar')}${pBoton('Enviar comentario')}</form>`;
    } else if (pg.tipo === 'resenas') {
      const dt = pg.datos, [h, em] = titularPartido(it ? (it.serieInfo?.base || it.title) : '');
      if (!dt) cuerpo = h1(h, em) + lead('Cargando…');
      else {
        const s = dt.resumen || { n: 0, dist: [0, 0, 0, 0, 0] }, n = s.n || 0, pct = s.si + s.no ? Math.round(s.si / (s.si + s.no) * 100) : null;
        const propio = it && yo() && String(it.usuario || '').toLowerCase() === yo().toLowerCase();
        const F = S.page.form || (S.page.form = { e: dt.mia?.estrellas || 0, f: dt.mia ? dt.mia.funciono : null });
        cuerpo = h1(h, em)
          + lead(n ? `${(+s.promedio).toFixed(1).replace('.', ',')} de 5 · ${nfmt(n)} reseña${n === 1 ? '' : 's'}${pct !== null ? ` · ${pct} % dice que le funcionó` : ''}` : 'Todavía no tiene reseñas.')
          + pBarras([5, 4, 3, 2, 1].map(e => { const v = n ? Math.round(((s.dist || [])[e - 1] || 0) / n * 100) : 0; return [`${e} estrella${e > 1 ? 's' : ''}`, `${v} %`, Math.max(3, v)]; }))
          + (propio ? '' : `<form data-f="resena">${pSec(dt.mia ? 'Tu reseña' : 'Tu reseña')}${pChips('res-est', [1, 2, 3, 4, 5].map(k => [String(k), '★ ' + k]), String(F.e || ''))}${pChips('res-func', [['1', '👍 Me funcionó'], ['0', '👎 No me funcionó']], F.f === true ? '1' : F.f === false ? '0' : '')}${pCampo('v3-res', 'Cuenta cómo te fue', 'Corre perfecto en mi celular…', F.t !== undefined ? F.t : (dt.mia?.texto || ''))}${pBoton(dt.mia ? 'Actualizar reseña' : 'Publicar reseña')}</form>`)
          + pSec('De la comunidad') + (!(dt.resenas || []).length ? `<p style="margin:12px 0 0;font-size:14px;line-height:1.5;color:#A39C93">Todavía nadie ha contado cómo le fue.</p>` : pChat(dt.resenas.slice(0, 40).map(x => ['them', x.texto || (x.funciono === true ? 'Me funcionó.' : x.funciono === false ? 'No me funcionó.' : 'Sin comentario.'), `@${x.usuario} · ${'★'.repeat(Math.max(0, Math.min(5, x.estrellas | 0)))}`])));
      }
    }
    if (pg.tipo === 'publicar') cuerpo = publicarPagina(pg);
    if (pg.tipo === 'movimientos') cuerpo = movimientosPagina(pg);
    if (pg.tipo === 'recargar') cuerpo = recargarPagina(pg);
    if (pg.tipo === 'retirar') cuerpo = retirarPagina(pg);
    if (pg.tipo === 'metodo-cobro') cuerpo = metodoCobroPagina(pg);
    if (pg.tipo === 'perfil') cuerpo = perfilPagina(pg);
    if (pg.tipo === 'seguidores') cuerpo = seguidoresPagina(pg);
    if (pg.tipo === 'editar-perfil') cuerpo = editarPerfilPagina(pg);
    if (pg.tipo === 'publicar-video') cuerpo = subirVideoPagina(pg);
    if (pg.tipo === 'bz') cuerpo = bzPagina(pg);
    if (['cambiar-usuario', 'cambiar-correo', 'cambiar-contrasena', 'recuperar-publicaciones'].includes(pg.tipo)) cuerpo = cuentaPagina(pg);
    if (['ayuda', 'avisos-movil', 'instalar-app'].includes(pg.tipo)) cuerpo = descPagina(pg);
    if (pg.tipo === 'mis-pub') cuerpo = misPubPagina(pg);
    if (pg.tipo === 'mis-blogs') cuerpo = misBlogsPagina(pg);
    if (pg.tipo === 'pub-acc') cuerpo = pubAccPagina(pg);
    if (pg.tipo === 'col') cuerpo = coleccionPagina(pg);
    if (['mi-premium', 'planes', 'rendimiento', 'referidos', 'misiones', 'regalar-premium', 'nexa-mensajes'].includes(pg.tipo)) cuerpo = eco2Pagina(pg);
    if (pg.tipo === 'notificaciones') {
      const l = pg.datos, f = pg.filtro || 'todas';
      const ICN = { mensajes: P.chat, social: P.user, publicaciones: P.up, anuncios: P.bell };
      if (!l) cuerpo = h1('Lo nuevo', 'para ti.') + lead('Cargando…');
      else {
        const meta = n => (typeof ugnMeta === 'function' ? ugnMeta(n) : { cat: 'anuncios' });
        const vis = l.filter(n => f === 'todas' || (f === 'noleidas' ? !n.leida : meta(n).cat === f));
        const sinLeer = l.filter(n => !n.leida).length;
        const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
        const grupo = x => { const t = new Date(x).getTime(); return t >= hoy ? 'Hoy' : t >= hoy - 864e5 ? 'Ayer' : t >= hoy - 6 * 864e5 ? 'Esta semana' : 'Antes'; };
        const grupos = []; vis.slice(0, 80).forEach(n => { const g = grupo(n.fecha); if (!grupos.length || grupos[grupos.length - 1][0] !== g) grupos.push([g, []]); grupos[grupos.length - 1][1].push(n); });
        const fila1 = n => { const t = typeof ugnTexto === 'function' ? ugnTexto(n) : { quien: n.emisor || 'Lurveta', accion: n.itemTitle || '' }; const hace = typeof _timeAgo === 'function' ? _timeAgo(new Date(n.fecha)) : fechaCorta(n.fecha); return { a: 'notif', data: ` data-id="${esc(n._id)}"`, label: `${t.quien} ${t.accion}`.trim(), sub: [t.sub, hace].filter(Boolean).join(' · '), path: ICN[meta(n).cat] || P.bell, badge: n.leida ? '' : 'NUEVO' }; };
        cuerpo = h1('Lo nuevo', 'para ti.') + lead(sinLeer ? `${sinLeer} sin leer` : 'Estás al día.')
          + pChips('notif-f', [['todas', 'Todas'], ['noleidas', 'Sin leer'], ['publicaciones', 'Publicaciones'], ['mensajes', 'Mensajes'], ['social', 'Social'], ['anuncios', 'Anuncios']], f)
          + (grupos.length ? grupos.map(([g, ns]) => pSec(g) + pFilas(ns.map(fila1))).join('') : lead(f === 'todas' ? 'No tienes notificaciones. Sigue a creadores para enterarte cuando publiquen.' : 'Nada por aquí.'))
          + pFilas([
            { a: 'push', label: 'Avisos en tu móvil', sub: (S.ajustes && S.ajustes.pushOn) ? 'Activados en este dispositivo' : 'Actívalos para enterarte al instante', path: P.device },
            ...(sinLeer ? [{ a: 'notif-todas', label: 'Marcar todo como leído', sub: '', path: 'M4.5 12.5l4.5 4.5 10.5-10.5' }] : []),
            ...(l.length ? [{ a: 'notif-vaciar', label: 'Vaciar todo', sub: '', path: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13', color: '#F09A86' }] : []),
          ]);
      }
    }
    if (pg.tipo === 'favoritos') {
      const dt = pg.datos;
      cuerpo = h1('Mis', 'favoritos.') + (!dt ? lead('Cargando…')
        : (dt.items.length ? pTarjetas(dt.items) : lead('Todavía no guardaste nada. Toca el marcador en una publicación para tenerla aquí.'))
          + (yo() ? pSec('Colecciones') + pFilas([...(dt.cols || []).map(c => ({ a: 'coleccion-ver', data: ` data-id="${esc(c.id)}"`, label: c.titulo, sub: `${nfmt(c.total)} publicaci${c.total === 1 ? 'ón' : 'ones'}`, path: P.grid })), { a: 'coleccion-nueva', label: 'Nueva colección', sub: 'Agrupa y comparte lo que te gusta', path: P.plus }]) : '')
          + (yo() ? '' : pNota('Sin cuenta, tus favoritos se guardan solo en este teléfono. Con una cuenta los tienes en todos tus dispositivos.')));
    }
    return `${halo('.16')}<div style="position:relative;padding:18px 24px 56px">${cab}${cuerpo}</div>`;
  }
  async function enviarResena(f) {
    const it = S.detail, F = S.page && S.page.form; if (!it || !F) return;
    if (!yo()) { g('ugPedirSesion')?.('dejar una reseña'); return; }
    if (!F.e) { toastV3('Toca las estrellas para calificar'); return; }
    const btn = f.querySelector('button[type="submit"]'); btn.disabled = true;
    try {
      const r = await fetch(`${API()}/items/${it._id}/resenas`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok()}` }, body: JSON.stringify({ estrellas: F.e, funciono: F.f, texto: f.querySelector('textarea').value }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo guardar');
      if (j.resumen) it.resenas = { n: j.resumen.n, promedio: j.resumen.promedio };
      toastV3(j.editada ? 'Reseña actualizada' : '¡Gracias por tu reseña!');
      abrirPagina('resenas', true);
    } catch (err) { toastV3(err.message || 'No se pudo guardar'); btn.disabled = false; }
  }
  // ── Publicar (asistente del diseño). La lógica es la de siempre: estos pasos llenan el formulario de Publicar
  // (script.js: pfSubirJuego, pfOpenCoverWidget, Nexa) y la subida directa (lurveta-publicar-archivo.js). ──
  const PUB_CATS = [['Juego', 'Juego', P.play], ['Mod', 'Mod', 'M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5'], ['Optimizacion', 'Optimización', 'M13 3L5 13.5h6L10 21l8-10.5h-6z'], ['Apps', 'App', P.device], ['Ajustes', 'Herramienta', P.tools], ['Software', 'Software', P.site]];
  const $o = id => d.getElementById(id);
  const pubPasos = c => bloque(`<div style="display:flex;gap:8px">${['Tipo', 'Contenido', 'Enlace', 'Publicar'].map((l, i) => `<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:7px"><span style="height:4px;border-radius:2px;background:${i <= c ? A : 'rgba(255,255,255,.08)'}"></span><span class="v3-sr" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">${i + 1} · ${l}</span></div>`).join('')}</div>`);
  const campo = (id, label, ph, val, multi, hint) => `<div style="display:flex;flex-direction:column;gap:7px"><label for="${id}" style="font-size:12.5px;font-weight:500;color:#C9C2B8">${label}</label>${multi ? `<textarea id="${id}" data-pub="${id}" placeholder="${esc(ph)}" rows="3" style="padding:14px 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15px;line-height:1.5;resize:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)">${esc(val)}</textarea>` : `<input id="${id}" data-pub="${id}" value="${esc(val)}" placeholder="${esc(ph)}" autocomplete="off" style="height:52px;padding:0 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15.5px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)">`}${hint ? `<span style="font-size:12px;line-height:1.4;color:#8E8880">${hint}</span>` : ''}</div>`;
  const botonesPub = (pl, pa, sl, sa) => bloque(`<div style="display:flex;flex-direction:column;gap:10px"><button type="button" class="v3-press v3-shine" data-a="${pa}" style="${BTN};height:54px;border-radius:18px;background-color:${A};color:#0B0A0C;font-size:15.5px;font-weight:600;box-shadow:0 18px 40px -14px rgba(242,166,90,.5)">${pl}</button>${sl ? `<button type="button" class="v3-press" data-a="${sa}" style="${BTN};height:50px;border-radius:18px;background:transparent;color:#F4F1EC;font-size:14.5px;font-weight:500;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)">${sl}</button>` : ''}</div>`);
  const slotPub = (n, label, sub, url) => `<button type="button" data-a="pub-img" data-n="${n}" style="${BTN};position:relative;overflow:hidden;width:100%;min-height:110px;padding:18px;border-radius:20px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:rgba(255,255,255,.02);color:#E8E2D9;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.14);outline:1.5px dashed rgba(242,166,90,.35);outline-offset:-8px">${url ? `<img src="${esc(img(url, 'c_fill,g_auto,w_800,h_450,q_auto,f_auto'))}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.55">` : ''}<span style="position:relative;display:flex;flex-direction:column;align-items:center;gap:8px"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${A}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"></path></svg><span style="font-size:14px;font-weight:500">${url ? 'Cambiar' : label}</span><span style="font-size:12px;color:#8E8880">${sub}</span></span></button>`;
  const opcion = (on, a, k, t, sub, tag = '') => `<button type="button" data-a="${a}" data-k="${k}" aria-pressed="${on}" class="v3-press" style="${BTN};position:relative;display:flex;align-items:flex-start;gap:12px;width:100%;min-height:58px;padding:14px;border-radius:18px;text-align:left;color:#F4F1EC;background:${on ? 'rgba(242,166,90,.1)' : '#0F0E13'};box-shadow:${on ? 'inset 0 0 0 1.5px ' + A : 'inset 0 0 0 1px rgba(255,255,255,.08)'};transition:background .3s ease,box-shadow .3s ease"><span style="flex:none;margin-top:2px;width:18px;height:18px;border-radius:50%;background:${on ? A : 'transparent'};box-shadow:${on ? 'none' : 'inset 0 0 0 1.5px rgba(255,255,255,.3)'}"></span><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px"><span style="display:flex;flex-wrap:wrap;align-items:center;gap:6px"><span style="font-size:15px;font-weight:600">${t}</span>${tag ? `<span style="padding:3px 7px;border-radius:999px;background:${A};color:#0B0A0C;font-size:8.5px;font-weight:700;letter-spacing:.08em">${tag}</span>` : ''}</span><span style="font-size:12px;line-height:1.4;color:#A39C93">${sub}</span></span></button>`;
  function pubLeer() {   // de la página v3 al estado y al formulario de siempre
    const P2 = S.pub; if (!P2) return;
    marco.querySelectorAll('[data-pub]').forEach(x => { P2.v[x.dataset.pub] = x.value; });
    const set = (id, v) => { const el = $o(id); if (el && v !== undefined) { el.value = v; try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (_) {} } };
    set('pf-addTitle', P2.v['pub-t']); set('pf-addDescription', P2.v['pub-d']); set('pf-addLink', P2.v['pub-l']);
    $o('pf-extra-fields')?.querySelectorAll('[data-key]').forEach(x => { const v = P2.v['pub-x-' + x.dataset.key]; if (v !== undefined) x.value = v; });
    const dec = $o('pf-declara'); if (dec) dec.checked = !!P2.declara;
  }
  function pubImgs() { return ['pf-addImage', 'pf-addImage2', 'pf-addImage3', 'pf-addImage4'].map(id => ($o(id)?.value || '').trim()); }
  function pubArchivo() {
    const caja = $o('pf-arc');
    return { modo: 'lurveta', hay: !!(caja && !caja.hidden), estado: caja?.dataset.estado || '', nombre: $o('pf-arc-nombre')?.textContent || '', tam: $o('pf-arc-tam')?.textContent || '', texto: $o('pf-arc-estado')?.textContent || '', pct: parseFloat($o('pf-arc-relleno')?.style.width) || 0, id: window.UGArchivoPub?.archivoId?.() || null };
  }
  function publicarPagina(pg) {
    const P2 = S.pub || {}, v = P2.v || {}, paso = P2.paso || 0;
    const h1 = (h, em) => `<h1 class="v3-rise" style="margin:26px 0 0;${SERIF};font-weight:400;font-size:46px;line-height:.96;letter-spacing:-.02em;animation-delay:.06s">${h} <em style="color:${A}">${em}</em></h1>`;
    const lead = t => `<p class="v3-rise" style="margin:10px 0 0;font-size:14px;line-height:1.55;color:#A39C93;animation-delay:.1s">${t}</p>`;
    if (P2.listo) return h1('¡Ya está', 'en camino!') + bloque(`<div style="padding:30px 24px;border-radius:24px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07);display:flex;flex-direction:column;gap:12px;align-items:flex-start"><span style="width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(242,166,90,.12);color:${A}">${ic('M4.5 12.5l4.5 4.5 10.5-10.5', 22, 2)}</span><span style="${SERIF};font-size:28px;line-height:1">En revisión</span><span style="font-size:14px;line-height:1.5;color:#A39C93">${P2.conArchivo ? '«Descargar» entrega tu archivo desde Lurveta cuando el antivirus termine de analizarlo.' : 'Aparecerá como «En revisión» hasta verificar el enlace. Te avisamos cuando salga al catálogo.'}</span><button type="button" data-a="ir" data-s="tools" class="v3-press" style="${BTN};margin-top:6px;height:44px;padding:0 18px;border-radius:22px;background:${A};color:#0B0A0C;font-weight:600;font-size:14px">Ver mis publicaciones</button></div>`) + pNota('Si el título coincide con un juego comercial, queda «en verificación» y no genera Lurs hasta que el equipo lo revise.');
    if (paso === 0) return h1('¿Qué deseas', 'publicar hoy?') + pubPasos(0) + bloque(`<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">${PUB_CATS.map(([k, l, pth]) => `<button type="button" class="v3-press" data-a="pub-cat" data-k="${k}" style="${BTN};display:flex;flex-direction:column;align-items:flex-start;gap:8px;min-height:96px;padding:14px 12px;border-radius:18px;background:${P2.cat === k ? 'rgba(242,166,90,.1)' : '#0F0E13'};color:#F4F1EC;text-align:left;box-shadow:${P2.cat === k ? 'inset 0 0 0 1.5px ' + A : 'inset 0 0 0 1px rgba(255,255,255,.07)'}"><span style="width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:rgba(242,166,90,.1);color:${A}">${ic(pth, 18)}</span><span style="font-size:13px;font-weight:600;line-height:1.25">${l}</span></button>`).join('')}<button type="button" class="v3-press" data-a="pronto" data-x="Publicar recursos" style="${BTN};display:flex;flex-direction:column;align-items:flex-start;gap:8px;min-height:96px;padding:14px 12px;border-radius:18px;background:#0F0E13;color:#F4F1EC;text-align:left;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07)"><span style="width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:rgba(242,166,90,.1);color:${A}">${ic(P.grid, 18)}</span><span style="font-size:13px;font-weight:600;line-height:1.25">Recurso</span><span style="font-size:11px;color:${A}">Próximamente</span></button></div>`);
    if (paso === 1) {
      const im = pubImgs();
      return h1('Cuéntanos', 'qué es.') + pubPasos(1)
        + bloque(`<div style="display:flex;flex-direction:column;gap:14px">${campo('pub-t', '¿Cómo se llamará tu publicación?', 'Ej: Ceniza Roja, edición sin conexión', v['pub-t'] || '')}${campo('pub-d', 'Descripción', 'Qué es, qué trae y cómo se instala', v['pub-d'] || '', true)}</div>`)
        + botonesPub('✦ Que Nexa la escriba', 'pub-nexa-desc', 'Usar plantilla', 'pub-plantilla')
        + bloque(slotPub(0, 'Toca para subir la portada', 'Horizontal 16:9 · JPG, PNG o WebP', im[0]))
        + bloque(slotPub(1, 'Más imágenes o un video', 'Opcional · hasta 3', im[1]))
        + botonesPub('Siguiente', 'pub-sig', 'Atrás', 'pub-atras');
    }
    if (paso === 2) {
      // Solo alojamiento: el archivo se sube a Lurveta (2 GB gratis por cuenta) y el antivirus lo analiza; ya no hay enlace externo
      const ar = pubArchivo(), lur = true, extras = [...($o('pf-extra-fields')?.querySelectorAll('[data-key]') || [])];
      return h1('Sube', 'el archivo.') + lead('Lurveta lo aloja y el antivirus lo analiza antes de que alguien lo descargue. Cada cuenta tiene 2 GB gratis.') + pubPasos(2)
        + (lur ? bloque(`<div id="v3-pub-arc" style="display:flex;flex-direction:column;gap:12px">${ar.hay ? `<div style="padding:16px;border-radius:18px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);display:flex;flex-direction:column;gap:10px"><span style="display:flex;justify-content:space-between;gap:10px;font-size:14px"><b style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(ar.nombre)}</b><span style="flex:none;color:#A39C93">${esc(ar.tam)}</span></span><span style="height:6px;border-radius:3px;background:rgba(255,255,255,.07);overflow:hidden"><span data-v3arc="barra" style="display:block;height:100%;width:${ar.pct}%;border-radius:3px;background:${ar.estado === 'error' ? '#F09A86' : A};transition:width .4s ease"></span></span><span data-v3arc="texto" style="font-size:12.5px;line-height:1.45;color:${ar.estado === 'error' ? '#F09A86' : '#A39C93'}">${esc(ar.texto)}</span><button type="button" data-a="pub-arc-quitar" style="${BTN};align-self:flex-start;background:none;padding:0;color:#E8E2D9;font-size:13px;text-decoration:underline;text-underline-offset:4px">${['preparando', 'subiendo', 'cerrando'].includes(ar.estado) ? 'Cancelar' : 'Quitar'}</button></div>` : ''}${!ar.hay || ar.estado === 'error' ? slotPub(9, ar.estado === 'error' ? 'Elegir otro archivo' : 'Elegir archivo', 'Se sube a tu espacio y el antivirus lo analiza') : ''}<span style="font-size:12px;line-height:1.45;color:#8E8880">Si es un comprimido, súbelo sin contraseña: el antivirus rechaza lo que no puede abrir. Ningún antivirus garantiza que un archivo sea seguro.</span></div>`)
          : bloque(campo('pub-l', 'Enlace de descarga', 'https://www.mediafire.com/…', v['pub-l'] || '', false, 'Sin acortadores ni enlaces directos a .exe')))
        + (extras.length ? pSec('Detalles (opcional)') + bloque(`<div style="display:flex;flex-direction:column;gap:14px">${extras.map(x => { const k = x.dataset.key, lab = x.closest('.pf-form-group')?.querySelector('label')?.textContent || k, val = v['pub-x-' + k] !== undefined ? v['pub-x-' + k] : x.value; if (x.tagName === 'SELECT') return `<div style="display:flex;flex-direction:column;gap:7px"><label for="pub-x-${esc(k)}" style="font-size:12.5px;font-weight:500;color:#C9C2B8">${esc(lab)}</label><select id="pub-x-${esc(k)}" data-pub="pub-x-${esc(k)}" style="height:52px;padding:0 14px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)">${[...x.options].map(o => `<option value="${esc(o.value)}"${o.value === val ? ' selected' : ''}>${esc(o.textContent)}</option>`).join('')}</select></div>`; return campo('pub-x-' + k, esc(lab), x.getAttribute('placeholder') || '', val, x.tagName === 'TEXTAREA'); }).join('')}</div>`) : '')
        + botonesPub('Siguiente', 'pub-sig', 'Atrás', 'pub-atras');
    }
    // paso 3 · Revisar y publicar
    const im = pubImgs(), ar = pubArchivo(), t = (v['pub-t'] || '').trim(), dsc = (v['pub-d'] || '').trim();
    const enlaceOk = ar.modo === 'lurveta' ? !!ar.id : /^https?:\/\/\S+\.\S+/.test((v['pub-l'] || '').trim());
    const extrasLlenos = Object.keys(v).some(k => k.startsWith('pub-x-') && String(v[k]).trim());
    const chk = [['Título listo', !!t], [ar.modo === 'lurveta' ? 'Archivo subido' : 'Enlace permitido', enlaceOk], ['Portada lista', !!im[0]], ['Descripción completa', dsc.length >= 40], ['Detalles', extrasLlenos]];
    const falta = chk.find(c => !c[1]);
    return h1('Revisa y', 'publica.') + lead('Nexa revisa tu enlace, la portada y el texto antes de publicar.') + pubPasos(3)
      + bloque(`<div style="position:relative;width:156px;height:214px;border-radius:20px;overflow:hidden;background:#121116;box-shadow:0 22px 40px -22px rgba(0,0,0,.95),inset 0 0 0 1px rgba(255,255,255,.07)">${im[0] ? `<img src="${esc(img(im[0], 'c_fill,g_auto,w_320,h_440,q_auto,f_auto'))}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : ''}<span style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,7,10,0) 35%,rgba(7,7,10,.96) 100%)"></span><span style="position:absolute;left:12px;right:12px;bottom:12px;display:flex;flex-direction:column;gap:4px"><span style="${SERIF};font-size:21px;line-height:.98;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(t || 'Tu publicación')}</span><span style="font-size:11.5px;color:#B8B1A8">@${esc(yo() || '')}</span></span></div>`)
      + bloque(`<div style="display:flex;flex-direction:column;gap:2px">${chk.map(([l, ok]) => `<div style="display:flex;align-items:center;gap:12px;min-height:44px"><span style="flex:none;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${ok ? A : 'transparent'};box-shadow:${ok ? 'none' : 'inset 0 0 0 1.5px rgba(255,255,255,.25)'};color:#0B0A0C;font-size:12px;font-weight:700">${ok ? '✓' : ''}</span><span style="font-size:14px;line-height:1.4;color:${ok ? '#F4F1EC' : '#A39C93'}">${l}</span></div>`).join('')}</div>`)
      + bloque(`<div style="display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:18px;background:rgba(140,120,255,.09);box-shadow:inset 0 0 0 1px rgba(167,155,255,.3)"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" style="flex:none;margin-top:1px"><path d="M12 2.5c.7 5.4 3 8.3 9 9-6 .7-8.3 3.6-9 9-.7-5.4-3-8.3-9-9 6-.7 8.3-3.6 9-9z" fill="#B3A8FF"></path></svg><span style="font-size:13.5px;line-height:1.5;color:#E1DCFF;white-space:pre-line">${esc(P2.nexa || (falta ? (falta[0] === 'Detalles' ? '¡Casi lista! Agrega los detalles (tamaño, requisitos, versión) para que la gente sepa si le va a funcionar.' : `Falta: ${falta[0].toLowerCase()}.`) : 'Todo listo para enviar a revisión.'))}</span></div>`)
      + botonesPub('✦ Revisar a fondo con Nexa', 'pub-nexa-rev')
      + (P2.cat === 'Juego' ? bloque(`<button type="button" role="checkbox" aria-checked="${!!P2.declara}" data-a="pub-declara" style="${BTN};display:flex;align-items:flex-start;gap:12px;width:100%;padding:6px 0;background:none;color:#D9D3CA;text-align:left;font-size:13.5px;line-height:1.5"><span style="flex:none;margin-top:1px;width:22px;height:22px;border-radius:7px;display:flex;align-items:center;justify-content:center;background:${P2.declara ? A : 'transparent'};box-shadow:${P2.declara ? 'none' : 'inset 0 0 0 1.5px rgba(255,255,255,.3)'};color:#0B0A0C;font-size:13px;font-weight:700">${P2.declara ? '✓' : ''}</span>Declaro que soy el autor o tengo permiso, y que no es un juego comercial completo (Términos).</button>`) : '')
      + botonesPub(P2.enviando ? 'Enviando…' : 'Publicar', 'pub-enviar', 'Atrás', 'pub-atras');
  }
  let pubVigia = null;
  // Ajuste de Jhonatan: Publicar empieza siempre de cero (antes reabría el paso en el que lo dejaste, sin poder volver).
  function pubReiniciar() {
    try { window.UGPublicar?.reiniciar?.(); } catch (_) {}
    ['pf-addTitle', 'pf-addDescription', 'pf-addLink', 'pf-addImage', 'pf-addImage2', 'pf-addImage3', 'pf-addImage4'].forEach(id => { const x = $o(id); if (x) x.value = ''; });
    [0, 1, 2, 3].forEach(i => $o('pf-slot-prev-' + i)?.classList.remove('show'));
    $o('pf-extra-fields')?.querySelectorAll('[data-key]').forEach(x => { if (x.tagName === 'SELECT') x.selectedIndex = 0; else x.value = ''; });
    const decl = $o('pf-declara'); if (decl) decl.checked = false;
    try { window.UGArchivoPub?.reiniciar?.(); } catch (_) {}
  }
  function abrirPublicar() {
    if (!yo()) { g('ugPedirSesion')?.('publicar contenido'); return; }
    if (typeof renderProfile === 'function') { try { renderProfile(); } catch (_) {} }   // deja listo el formulario de siempre (usuario, campos)
    S.pub = { paso: 0, cat: '', v: {}, declara: false }; pubReiniciar();
    S.page = { tipo: 'publicar', titulo: 'PUBLICAR · 1 DE 4', datos: true };
    ir('page', { p: 'publicar' });
    clearInterval(pubVigia);
    pubVigia = setInterval(() => {   // la subida y la portada cambian fuera de la v3: se reflejan aquí
      if (S.screen !== 'page' || S.page?.tipo !== 'publicar') { clearInterval(pubVigia); return; }
      const P2 = S.pub, ar = pubArchivo(), firma = JSON.stringify([pubImgs(), ar.modo, ar.hay, ar.estado, ar.nombre, ar.id]);
      if (firma !== P2._firma) { P2._firma = firma; pubLeer(); refrescar(); return; }
      const barra = marco.querySelector('[data-v3arc="barra"]'), txt = marco.querySelector('[data-v3arc="texto"]');   // progreso sin repintar (no se pierde lo que escribes)
      if (barra) barra.style.width = ar.pct + '%';
      if (txt && txt.textContent !== ar.texto) txt.textContent = ar.texto;
    }, 700);
  }
  // Cada paso es una entrada del historial: Atrás (el botón, la flecha de arriba o el del celular) vuelve al paso anterior.
  function pubPaso(n) {
    const P2 = S.pub; pubLeer(); const antes = P2.paso || 0; n = Math.max(0, Math.min(3, n));
    const st = history.state || {};
    if (n < antes && st.v3 === 'page' && st.paso === antes) { history.back(); return; }
    if (n > antes) { try { history.pushState({ ...st, v3: 'page', pid: S.page._pid, paso: n }, '', location.href); } catch (_) {} }
    P2.paso = n; P2.nexa = '';
    S.page.titulo = `PUBLICAR · ${P2.paso + 1} DE 4`;
    pintar({ sinAnim: false });
    try { marco.querySelector('main.v3-scr').scrollTop = 0; } catch (_) {}
  }
  async function pubAccion(a, b) {
    const P2 = S.pub; if (!P2) return;
    switch (a) {
      case 'pub-cat': {
        P2.cat = b.dataset.k;
        const btn = [...d.querySelectorAll('#pf-cat-grid [onclick]')].find(x => x.getAttribute('onclick').includes(`'${P2.cat}'`));
        if (typeof pfOnCategoryChange === 'function') pfOnCategoryChange(P2.cat, btn || null);
        pubPaso(1); break;
      }
      case 'pub-sig':
        pubLeer();
        if (P2.paso === 1 && !(P2.v['pub-t'] || '').trim()) { toastV3('Escribe el nombre de tu publicación'); break; }
        if (P2.paso === 1 && !pubImgs()[0]) { toastV3('La portada es obligatoria'); break; }
        if (P2.paso === 2 && pubArchivo().modo === 'lurveta' && window.UGArchivoPub?.mensaje?.()) { toastV3(window.UGArchivoPub.mensaje()); break; }
        pubPaso(P2.paso + 1); break;
      case 'pub-atras': pubPaso(P2.paso - 1); break;
      case 'pub-img': if (typeof pfOpenCoverWidget === 'function') { pubLeer(); if (+b.dataset.n === 9) { $o('pf-arc-elegir')?.click(); } else pfOpenCoverWidget(+b.dataset.n); } break;
      case 'pub-aloj': { pubLeer(); d.querySelector(`.v3-aloj [data-aloj="${b.dataset.k}"]`)?.click(); setTimeout(refrescar, 60); break; }
      case 'pub-arc-quitar': $o('pf-arc-quitar')?.click(); setTimeout(refrescar, 120); break;
      case 'pub-plantilla': pubLeer(); if (typeof pfpPlantilla === 'function') { try { await pfpPlantilla(); } catch (_) {} P2.v['pub-d'] = $o('pf-addDescription')?.value || ''; refrescar(); } break;
      case 'pub-nexa-desc': {
        pubLeer(); if (!(P2.v['pub-t'] || '').trim()) { toastV3('Escribe primero el nombre'); break; }
        if (typeof pfpNexusDescribe !== 'function') break;
        b.disabled = true; b.textContent = '✦ Nexa está escribiendo…';
        try { await pfpNexusDescribe(); } catch (_) {}
        P2.v['pub-d'] = $o('pf-addDescription')?.value || P2.v['pub-d']; refrescar(); break;
      }
      case 'pub-nexa-rev': {
        pubLeer(); if (typeof pfRevisarConNexus !== 'function') break;
        b.disabled = true; b.textContent = '✦ Nexa está revisando…';
        let r = null; try { r = await pfRevisarConNexus(true); } catch (_) {}
        const txt = ($o('pf-nexus-res')?.innerText || '').replace(/\s+\n/g, '\n').trim();
        P2.nexa = r && Array.isArray(r.hechos) ? [r.resumen, ...r.hechos.filter(h => h.tipo !== 'ok').map(h => (h.tipo === 'bad' ? '✗ ' : '• ') + h.texto), ...(r.sugerencias || []).slice(0, 2).map(x => '✦ ' + x)].filter(Boolean).join('\n') : (txt || 'Nexa no pudo revisarla ahora.');
        refrescar(); break;
      }
      case 'pub-declara': pubLeer(); P2.declara = !P2.declara; refrescar(); break;
      case 'pub-enviar': {
        if (P2.enviando || typeof pfSubirJuego !== 'function') break;
        pubLeer(); P2.enviando = true; refrescar();
        const conArchivo = pubArchivo().modo === 'lurveta' && !!pubArchivo().id;
        try { await pfSubirJuego(); } catch (_) {}
        P2.enviando = false;
        if (!($o('pf-addTitle')?.value || '').trim()) { P2.listo = true; P2.conArchivo = conArchivo; S.page.titulo = 'PUBLICADO'; S.tools = null; pintar({ sinAnim: false }); }
        else refrescar();
        break;
      }
    }
  }

  // ── Movimientos (página del diseño): /monedas/movimientos + retiros de /economia/historial-pagos ──
  async function abrirMovimientos(recargar) {
    if (!yo()) { g('ugPedirSesion')?.('ver tus movimientos'); return; }
    const prev = S.page && S.page.tipo === 'movimientos' ? S.page : null;
    S.page = { tipo: 'movimientos', titulo: 'MOVIMIENTOS', datos: recargar && prev ? prev.datos : null, filtro: prev ? prev.filtro : 'todo' };
    if (recargar) pintar({ sinAnim: true, mantener: true }); else ir('page', { p: 'movimientos' });
    const [mv, rt] = await Promise.all([jget('/monedas/movimientos', 9000), jget('/economia/historial-pagos', 9000)]);
    if (!S.page || S.page.tipo !== 'movimientos') return;
    const l = (mv.ok && Array.isArray(mv.d.movimientos) ? mv.d.movimientos : []).map(m => { const x = movimiento(m); return { ...x, fecha: m.fecha, cat: m.recibido ? 'ganancias' : m.tipo === 'compra' || m.tipo === 'mision' ? 'compras' : 'usos' }; });
    const est = e => { const s2 = String(e || '').toLowerCase(); return s2 === 'pendiente' ? 'En revisión' : s2 === 'rechazado' ? 'Rechazado' : 'Pagado'; };
    (rt.ok && Array.isArray(rt.d.historial) ? rt.d.historial : []).forEach(r => l.push({ t: 'Retiro de ganancias', d: `${est(r.estado)} · US$${(+r.monto || 0).toFixed(2).replace('.', ',')} · ${fechaCorta(r.fecha)}`, v: `US$${(+r.monto || 0).toFixed(2).replace('.', ',')}`, gan: false, fecha: r.fecha, cat: 'retiros' }));
    l.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
    S.page.datos = l;
    if (S.screen === 'page') pintar({ sinAnim: true, mantener: true });
  }
  function movimientosPagina(pg) {
    const h1 = `<h1 class="v3-rise" style="margin:26px 0 0;${SERIF};font-weight:400;font-size:46px;line-height:.96;letter-spacing:-.02em;animation-delay:.06s">Tu <em style="color:${A}">actividad.</em></h1>`;
    if (!pg.datos) return h1 + `<p class="v3-rise" style="margin:10px 0 0;font-size:14px;color:#A39C93">Cargando…</p>`;
    const f = pg.filtro || 'todo', vis = pg.datos.filter(m => f === 'todo' || m.cat === f);
    const grupos = []; vis.forEach(m => { const x = new Date(m.fecha), g2 = isNaN(x) ? '' : `${MESES[x.getMonth()]}${x.getFullYear() !== new Date().getFullYear() ? ' ' + x.getFullYear() : ''}`; if (!grupos.length || grupos[grupos.length - 1][0] !== g2) grupos.push([g2, []]); grupos[grupos.length - 1][1].push(m); });
    const lista = l => bloque(`<div style="display:flex;flex-direction:column">${l.map(mv => `<div style="display:flex;align-items:center;gap:14px;min-height:60px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.07)"><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px"><span style="font-size:14.5px;font-weight:500">${esc(mv.t)}</span><span style="font-size:12px;color:#8E8880">${esc(mv.d)}</span></span><span style="flex:none;font-size:15px;font-weight:600;color:${mv.gan ? A : '#F4F1EC'}">${esc(mv.v)}</span></div>`).join('')}</div>`);
    return h1 + pChips('mov-f', [['todo', 'Todo'], ['compras', 'Compras'], ['usos', 'Usos y planes'], ['ganancias', 'Ganancias'], ['retiros', 'Retiros']], f)
      + (grupos.length ? grupos.map(([g2, ms]) => pSec(g2) + lista(ms)).join('') : `<p class="v3-rise" style="margin:18px 0 0;font-size:14px;line-height:1.5;color:#A39C93">${f === 'todo' ? 'Aún no tienes movimientos.' : 'Nada en este filtro.'}</p>`)
      + pNota('Se muestran tus últimos movimientos de Lurs y tus retiros.');
  }

  // ── Recargar y Retirar (páginas del diseño). El cobro y el pago son los de siempre: UGPagos.pagar y
  // /economia/solicitar-pago (pfSolicitarPago); la v3 solo pone la pantalla. ──
  const pasos3 = (c, l) => bloque(`<div style="display:flex;gap:8px;padding-bottom:7px">${l.map((x, i) => `<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:7px"><span style="height:4px;border-radius:2px;background:${i <= c ? A : 'rgba(255,255,255,.08)'}"></span><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">${i + 1} · ${x}</span></div>`).join('')}</div>`);
  const tabla = (filas2) => bloque(`<div style="border-radius:18px;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)"><div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:11px 14px;background:#121116;font-size:11px;color:#A39C93"><span>Resumen</span><span></span></div>${filas2.map(([a, b2]) => `<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:12px 14px;border-top:1px solid rgba(255,255,255,.07);font-size:13px;line-height:1.35"><span>${a}</span><span style="text-align:right">${b2}</span></div>`).join('')}</div>`);
  const usdTxt = n => `US$${(+n || 0).toFixed(2).replace(/\.00$/, '').replace('.', ',')}`;
  async function abrirRecargar() {
    if (!yo()) { g('ugPedirSesion')?.('recargar Lurs'); return; }
    S.page = { tipo: 'recargar', titulo: 'RECARGAR', datos: null, paso: 0, pk: null };
    ir('page', { p: 'recargar' });
    const [c, sal] = await Promise.all([jget('/tienda/catalogo', 9000), jget('/monedas/saldo', 9000)]);
    if (!S.page || S.page.tipo !== 'recargar') return;
    const paqs = c.ok && Array.isArray(c.d.paquetes) ? c.d.paquetes : [];
    S.page.datos = { paqs, cat: c.ok ? c.d : null, total: sal.ok ? (sal.d.upcoins?.total ?? sal.d.monedas ?? 0) : 0, premium: !!(sal.ok && sal.d.plan) };
    const pop = paqs[Math.min(2, paqs.length - 1)];
    S.page.pk = pop ? pop.id : null;
    if (S.screen === 'page') pintar({ sinAnim: true, mantener: true });
  }
  function recargarPagina(pg) {
    const h1 = (h, em) => `<h1 class="v3-rise" style="margin:26px 0 0;${SERIF};font-weight:400;font-size:46px;line-height:.96;letter-spacing:-.02em;animation-delay:.06s">${h} <em style="color:${A}">${em}</em></h1>`;
    const lead = t => `<p class="v3-rise" style="margin:10px 0 0;font-size:14px;line-height:1.55;color:#A39C93;animation-delay:.1s">${t}</p>`;
    const D2 = pg.datos, L3 = ['Paquete', 'Pagar', 'Listo'];
    if (!D2) return h1('Recarga', 'Lurs.') + lead('Cargando…');
    const sel = D2.paqs.find(x => x.id === pg.pk);
    if (pg.paso === 2) return h1('¡Pago', 'confirmado!') + pasos3(2, L3) + bloque(`<div style="padding:34px 22px;border-radius:24px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07);display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px"><span class="v3-float" style="width:64px;height:64px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle,rgba(242,166,90,.24),rgba(242,166,90,0) 70%);color:${A}">${ic('M4.5 12.5l4.5 4.5 10.5-10.5', 26)}</span><span style="${SERIF};font-size:30px;line-height:1">Has adquirido ${lurs(sel ? sel.monedas + (D2.premium ? +sel.bonoPase || 0 : 0) : 0)} Lurs</span><span style="font-size:14px;line-height:1.5;color:#A39C93">Ya están en tu saldo. El comprobante queda en Movimientos.</span><button type="button" class="v3-press" data-a="ir" data-s="economy" style="${BTN};margin-top:6px;height:46px;padding:0 20px;border-radius:23px;background:${A};color:#0B0A0C;font-weight:600;font-size:14px">¡Genial!</button></div>`);
    if (pg.paso === 1) {
      const m = D2.cat?.metodos || {}, mp = m.tarjeta === 'mercadopago', pp = mp && !!m.paypal;
      const ops = [{ k: 'tarjeta', t: 'Tarjeta', sub: mp ? 'Visa, Mastercard, Amex o débito · Mercado Pago' : 'Visa, Mastercard o débito · sin cuenta de PayPal', tag: mp ? 'EN PESOS' : '' }].concat(pp ? [{ k: 'paypal', t: 'PayPal', sub: 'Con o sin cuenta de PayPal' }] : []);
      if (!ops.some(o => o.k === pg.metodo)) pg.metodo = 'tarjeta';
      const tot = sel ? (pg.metodo === 'paypal' || !mp ? sel.total?.paypal : sel.total?.tarjeta_mp) : null, com = tot && sel ? tot - sel.usd : 0;
      const quien = pg.metodo === 'paypal' || !mp ? 'PayPal' : 'Mercado Pago';
      return h1('Elige cómo', 'pagar.') + pasos3(1, L3)
        + bloque(`<div style="display:flex;flex-direction:column;gap:10px">${ops.map(o => { const on = o.k === pg.metodo; return `<button type="button" data-a="rec-m" data-k="${o.k}" aria-pressed="${on}" class="v3-press" style="${BTN};display:flex;align-items:flex-start;gap:12px;width:100%;min-height:58px;padding:14px;border-radius:18px;text-align:left;color:#F4F1EC;background:${on ? 'rgba(242,166,90,.1)' : '#0F0E13'};box-shadow:${on ? 'inset 0 0 0 1.5px ' + A : 'inset 0 0 0 1px rgba(255,255,255,.08)'}"><span style="flex:none;margin-top:2px;width:18px;height:18px;border-radius:50%;background:${on ? A : 'transparent'};box-shadow:${on ? 'none' : 'inset 0 0 0 1.5px rgba(255,255,255,.3)'}"></span><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px"><span style="display:flex;flex-wrap:wrap;align-items:center;gap:8px"><span style="font-size:15px;font-weight:600">${o.t}</span>${o.tag ? `<span style="padding:3px 7px;border-radius:999px;background:${A};color:#0B0A0C;font-size:8.5px;font-weight:700;letter-spacing:.08em">${o.tag}</span>` : ''}</span><span style="font-size:12px;line-height:1.4;color:#A39C93">${o.sub}</span></span></button>`; }).join('')}</div>`)
        + (com > 0.004 ? bloque(`<div style="display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:18px;background:rgba(242,166,90,.06);box-shadow:inset 0 0 0 1px rgba(242,166,90,.25)"><span style="flex:none;color:${A};margin-top:1px">${ic('M12 3a9 9 0 100 18 9 9 0 000-18zM9.5 8v8h5', 18)}</span><span id="v3-com" style="font-size:13.5px;line-height:1.5;color:#E8E2D9">Incluye ${usdTxt(com)} de comisión de ${quien}: la paga quien compra, no el creador.</span></div>`) : '')
        + bloque(`<div id="v3-pago" class="v3-pago" data-m="${pg.metodo}"></div>`)
        + pNota('Pago único · sin renovación automática · retracto en 5 días hábiles si no lo usaste.')
        + bloque(`<button type="button" class="v3-press" data-a="rec-atras" style="${BTN};width:100%;height:50px;border-radius:18px;background:transparent;color:#F4F1EC;font-size:14.5px;font-weight:500;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)">Cambiar de paquete</button>`);
    }
    if (!D2.paqs.length) return h1('Recarga', 'Lurs.') + lead('La tienda de Lurs no está disponible ahora. Inténtalo más tarde.');
    return h1('Recarga', 'Lurs.') + lead(`Úsalos en toda Lurveta. 1 Lur = US$${String(D2.cat?.monedaUsd ?? 0.02).replace('.', ',')}. No vencen.`) + pasos3(0, L3)
      + bloque(`<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">${D2.paqs.map(x => { const on = x.id === pg.pk; return `<button type="button" data-a="rec-pk" data-k="${esc(x.id)}" aria-pressed="${on}" class="v3-press" style="${BTN};position:relative;display:flex;align-items:flex-start;gap:12px;width:100%;min-height:58px;padding:14px;border-radius:18px;text-align:left;color:#F4F1EC;background:${on ? 'rgba(242,166,90,.1)' : '#0F0E13'};box-shadow:${on ? 'inset 0 0 0 1.5px ' + A : 'inset 0 0 0 1px rgba(255,255,255,.08)'}"><span style="flex:none;margin-top:2px;width:18px;height:18px;border-radius:50%;background:${on ? A : 'transparent'};box-shadow:${on ? 'none' : 'inset 0 0 0 1.5px rgba(255,255,255,.3)'}"></span><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px"><span style="display:flex;flex-wrap:wrap;align-items:center;gap:6px"><span style="font-size:15px;font-weight:600">${lurs(x.monedas)} Lurs</span>${x.id === (D2.paqs[Math.min(2, D2.paqs.length - 1)] || {}).id ? `<span style="padding:3px 7px;border-radius:999px;background:${A};color:#0B0A0C;font-size:8.5px;font-weight:700;letter-spacing:.08em">POPULAR</span>` : ''}</span><span style="font-size:13.5px;font-weight:600;color:${A}">${usdTxt(x.usd)}</span></span></button>`; }).join('')}</div>`)
      + (sel ? tabla([['Recibes', `${lurs(sel.monedas + (D2.premium ? +sel.bonoPase || 0 : 0))} Lurs`], ['Saldo después', `${lurs((+D2.total || 0) + sel.monedas + (D2.premium ? +sel.bonoPase || 0 : 0))} Lurs`], ['Vencimiento', 'No vencen'], ['Total', `${usdTxt(sel.usd)} + comisión`]]) : '')
      + pNota('Los Lurs comprados se usan dentro de Lurveta y no se cambian por dinero.')
      + botonesPub('Continuar al pago', 'rec-pagar');
  }
  async function montarPagoV3() {
    const pg = S.page, el = d.getElementById('v3-pago'); if (!pg || !el) return;
    try {
      if (typeof ugPagosListo === 'function') await ugPagosListo();
      if (!window.UGPagos) throw new Error('No se pudo cargar el módulo de pagos');
      await window.UGPagos.pagar(el, { producto: `monedas:${pg.pk}`, monedas: false, alExito: () => setTimeout(() => { if (S.page === pg) { pg.paso = 2; S.saldo = null; pintar({ sinAnim: false }); } }, 900) });
    } catch (e) { el.innerHTML = `<p style="margin:0;font-size:14px;color:#F09A86">${esc(e.message || 'No se pudo cargar el pago')}</p>`; }
  }

  async function abrirRetirar() {
    if (!yo()) { g('ugPedirSesion')?.('retirar tus ganancias'); return; }
    S.page = { tipo: 'retirar', titulo: 'RETIRAR', datos: null };
    ir('page', { p: 'retirar' });
    const r = await jget('/economia/mi-saldo', 9000);
    if (!S.page || S.page.tipo !== 'retirar') return;
    S.page.datos = r.ok ? r.d : { error: true };
    if (S.screen === 'page') pintar({ sinAnim: true, mantener: true });
  }
  function retirarPagina(pg) {
    const h1 = `<h1 class="v3-rise" style="margin:26px 0 0;${SERIF};font-weight:400;font-size:46px;line-height:.96;letter-spacing:-.02em;animation-delay:.06s">Retira tus <em style="color:${A}">ganancias.</em></h1>`;
    const D2 = pg.datos; if (!D2) return h1 + `<p class="v3-rise" style="margin:10px 0 0;font-size:14px;color:#A39C93">Cargando…</p>`;
    if (D2.error) return h1 + `<p class="v3-rise" style="margin:10px 0 0;font-size:14px;color:#A39C93">No se pudo cargar tu saldo. Inténtalo de nuevo.</p>`;
    const uc = D2.upcoins || {}, MIN = +D2.minRetiroUC || 500, gan = Math.floor(+uc.ganadas || 0), ret = Math.floor(+uc.retenidas || 0), usdG = +D2.saldo || gan * 0.02;
    const kpi = (k, v, dsc, dc) => `<div style="padding:16px;border-radius:20px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07);display:flex;flex-direction:column;gap:6px"><span style="font-size:11.5px;color:#A39C93">${k}</span><span style="${SERIF};font-size:30px;line-height:.95">${v}</span><span style="font-size:11.5px;color:${dc || '#A39C93'}">${dsc}</span></div>`;
    const act = (D2.juegosElegibles || 0) > 0 || D2.ingresosLive === true || D2.puedeRetirar === true;
    const chk = [[`Mínimo ${lurs(MIN)} Lurs ganados`, gan >= MIN], ['Verificación nivel 1 o más', !!(D2.isVerificado && D2.verificadoNivel >= 1)], ['Ingresos por ventas o apoyos', act], ['Método de cobro configurado', !!D2.metodoCobro && !D2.esperaCobroHasta], ['Correo verificado', !!D2.emailVerificado]];
    const dias = D2.retencion?.dias || 7;
    return h1
      + bloque(`<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">${kpi('Retirables', `${lurs(gan)} Lurs`, `≈ ${usdTxt(usdG)}`, A)}${kpi('En retención', `${lurs(ret)} Lurs`, `Pasan solos en ${dias} días`)}</div>`)
      + bloque(`<div style="display:flex;flex-direction:column;gap:8px"><span style="height:6px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden"><span class="v3-bar" style="display:block;height:100%;max-width:${Math.min(100, Math.round(gan / MIN * 100))}%;border-radius:3px;background:${A};box-shadow:0 0 12px ${A}"></span></span><span style="font-size:12px;color:#A39C93">${lurs(gan)} de ${lurs(MIN)} Lurs mínimos</span></div>`)
      + pSec('Para retirar')
      + bloque(`<div style="display:flex;flex-direction:column;gap:2px">${chk.map(([l, ok]) => `<div style="display:flex;align-items:center;gap:12px;min-height:44px"><span style="flex:none;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${ok ? A : 'transparent'};box-shadow:${ok ? 'none' : 'inset 0 0 0 1.5px rgba(255,255,255,.25)'};color:#0B0A0C;font-size:12px;font-weight:700">${ok ? '✓' : ''}</span><span style="font-size:14px;line-height:1.4;color:${ok ? '#F4F1EC' : '#A39C93'}">${l}</span></div>`).join('')}</div>`)
      + pNota('Solo se retiran los Lurs ganados. Los comprados, de tu plan o de regalo no se retiran. Pagamos en 24 a 72 h hábiles.')
      + (D2.solicitudPagoPendiente ? pNota('Tienes un retiro en revisión: tus Lurs ganados están reservados para ese pago.') : '')
      + botonesPub('Solicitar retiro', 'ret-pedir', 'Método de cobro', 'ret-metodo');
  }

  // ── Campos de formulario de la v3 (mismo estilo que Publicar) ──
  const campoF = (id, label, ph, val = '', tipo = 'text', ac = 'off', hint = '') => `<div style="display:flex;flex-direction:column;gap:7px"><label for="${id}" style="font-size:12.5px;font-weight:500;color:#C9C2B8">${label}</label><input id="${id}" data-f="${id}" type="${tipo}" value="${esc(val)}" placeholder="${esc(ph)}" autocomplete="${ac}" style="height:52px;padding:0 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15.5px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)">${hint ? `<span style="font-size:12px;line-height:1.4;color:#8E8880">${hint}</span>` : ''}</div>`;
  const leerF = () => { const o = {}; marco.querySelectorAll('[data-f]').forEach(x => { o[x.dataset.f] = x.value; }); return o; };
  const opcionesF = (ops, sel, a, cols = 0) => bloque(`<div style="${cols ? `display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr))` : 'display:flex;flex-direction:column'};gap:10px">${ops.map(o => opcion(o.k === sel, a, o.k, o.t, o.s, o.tag)).join('')}</div>`);
  async function jenviar(ruta, metodo, cuerpo) {
    try { const r = await fetch(API() + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok()}` }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }); const j = await r.json().catch(() => ({})); return { ok: r.ok && j.success !== false, status: r.status, d: j }; }
    catch (_) { return { ok: false, status: 0, d: { error: 'Error de conexión' } }; }
  }

  // ── Método de cobro (diseño «metodo-cobro»): mismo PUT /economia/metodo-cobro de siempre, con contraseña ──
  async function abrirMetodoCobro() {
    if (!yo()) { g('ugPedirSesion')?.('configurar tu método de cobro'); return; }
    S.page = { tipo: 'metodo-cobro', titulo: 'COBRO', datos: null, tipoM: 'paypal', v: {} };
    ir('page', { p: 'metodo-cobro' });
    const r = await jget('/economia/metodo-cobro', 9000);
    if (!S.page || S.page.tipo !== 'metodo-cobro') return;
    S.page.datos = r.ok ? r.d : { error: true };
    if (r.ok && r.d.metodo?.tipo) S.page.tipoM = r.d.metodo.tipo;
    if (S.screen === 'page') pintar({ sinAnim: true, mantener: true });
  }
  function metodoCobroPagina(pg) {
    const h1 = `<h1 class="v3-rise" style="margin:26px 0 0;${SERIF};font-weight:400;font-size:46px;line-height:.96;letter-spacing:-.02em;animation-delay:.06s">Dónde <em style="color:${A}">cobras.</em></h1>`;
    const D2 = pg.datos; if (!D2) return h1 + `<p class="v3-rise" style="margin:10px 0 0;font-size:14px;color:#A39C93">Cargando…</p>`;
    if (D2.error) return h1 + `<p class="v3-rise" style="margin:10px 0 0;font-size:14px;color:#A39C93">No se pudo cargar tu método de cobro. Inténtalo de nuevo.</p>`;
    const tipos = (D2.tipos && D2.tipos.length ? D2.tipos : [{ id: 'paypal', nombre: 'PayPal' }, { id: 'mercadopago', nombre: 'Mercado Pago' }]);
    const sub = { paypal: 'A tu correo de PayPal', mercadopago: 'A tu cuenta de Mercado Pago' };
    const v = pg.v || {}, m = D2.metodo;
    const actual = m ? pNota(`Ahora cobras con <b style="color:#F4F1EC">${esc(m.resumen || m.nombre)}</b>.${D2.esperaHasta ? ` Por seguridad podrás retirar desde el ${esc(new Date(D2.esperaHasta).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}.` : ''}`) : '';
    const campos = pg.tipoM === 'mercadopago'
      ? campoF('mc-cuenta', 'Correo o celular de Mercado Pago', 'tu@correo.com o 3001234567', v['mc-cuenta'] || '', 'text', 'email') + campoF('mc-titular', 'Nombre del titular', 'Como aparece en tu cuenta', v['mc-titular'] || '', 'text', 'name')
      : campoF('mc-email', 'Correo de PayPal', 'tu@correo.com', v['mc-email'] || '', 'email', 'email');
    return h1 + actual
      + opcionesF(tipos.map(t => ({ k: t.id, t: t.nombre, s: sub[t.id] || '' })), pg.tipoM, 'mc-tipo')
      + bloque(`<div style="display:flex;flex-direction:column;gap:14px">${campos}${campoF('mc-pass', 'Tu contraseña de Lurveta', 'Para confirmar el cambio', '', 'password', 'current-password')}</div>`)
      + pNota(`No se puede pagar a un número de tarjeta. Tus datos se guardan cifrados. Si cambias el método, los retiros esperan ${D2.esperaHoras || 48} h.`)
      + botonesPub('Guardar método', 'mc-guardar');
  }
  async function guardarMetodoCobro(btn) {
    const pg = S.page; if (!pg || pg.tipo !== 'metodo-cobro') return;
    const f = leerF(); pg.v = { ...pg.v, ...f, 'mc-pass': '' };
    if (!f['mc-pass']) { toastV3('Escribe tu contraseña para confirmar'); return; }
    const datos = pg.tipoM === 'mercadopago' ? { cuenta: f['mc-cuenta'] || '', titular: f['mc-titular'] || '' } : { email: f['mc-email'] || '' };
    if (btn) btn.disabled = true;
    const r = await jenviar('/economia/metodo-cobro', 'PUT', { tipo: pg.tipoM, datos, password: f['mc-pass'] });
    if (btn) btn.disabled = false;
    const pass = d.getElementById('mc-pass'); if (pass) pass.value = '';
    if (!r.ok) { toastV3(r.d.error || 'No se pudo guardar'); return; }
    toastV3(r.d.mensaje || 'Método de cobro guardado');
    pg.datos = { ...pg.datos, metodo: r.d.metodo, esperaHasta: r.d.esperaHasta }; pg.v = {};
    pintar({ sinAnim: true, mantener: true });
  }

  // ── Perfil (diseño «mi-perfil», «perfil-publico», «editar-perfil», «seguidores») ──
  const profBloque = (o) => `<div class="v3-rise" style="margin:16px -24px 0;animation-delay:.06s"><div style="position:relative;height:170px;overflow:hidden;background:#121116">${o.cover ? `<img src="${esc(o.cover)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : ''}<span style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,7,10,.1),#07070A)"></span></div><div style="position:relative;margin-top:-46px;padding:0 24px;display:flex;flex-direction:column;gap:10px"><span style="position:relative;width:84px;height:84px;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#1A1820;font-size:24px;font-weight:600;box-shadow:0 0 0 3px #07070A,0 0 0 4px ${A},0 0 30px -4px ${A}">${esc(o.ini)}${o.avatar ? `<img src="${esc(o.avatar)}" alt="" onerror="this.remove()" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : ''}</span><span style="${SERIF};font-size:38px;line-height:1;overflow-wrap:anywhere">${esc(o.name)}</span><span style="font-size:13px;color:#8E8880">${o.handle}</span>${o.bio ? `<span style="font-size:14px;line-height:1.5;color:#C9C2B8;overflow-wrap:anywhere">${esc(o.bio)}</span>` : ''}<div style="margin-top:6px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-top:1px solid rgba(255,255,255,.08);border-bottom:1px solid rgba(255,255,255,.08)">${o.st.map(([v, k]) => `<div style="padding:12px 0;display:flex;flex-direction:column;gap:3px"><span style="font-size:17px;font-weight:600">${v}</span><span style="font-size:10.5px;color:#A39C93">${k}</span></div>`).join('')}</div></div></div>`;
  async function abrirPerfil(u) {
    u = String(u || '').toLowerCase().trim(); if (!u) return;
    S.page = { tipo: 'perfil', titulo: u === yo() ? 'MI PERFIL' : 'PERFIL', u, datos: null, tab: 'pub' };
    ir('page', { p: 'perfil' });
    const e = encodeURIComponent(u);
    const [pf, it, cl, sg] = await Promise.all([jget(`/usuarios/perfil-publico/${e}`, 9000), jget(`/items/user/${e}`, 9000), jget(`/colecciones/usuario/${e}`, 9000),
      yo() && u !== yo() ? jget(`/usuarios/verifica-seguimiento/${encodeURIComponent(yo())}/${e}`, 6000) : Promise.resolve({ ok: false, d: {} })]);
    if (!S.page || S.page.tipo !== 'perfil' || S.page.u !== u) return;
    const lista = Array.isArray(it.d) ? it.d : (it.d.items || it.d.juegos || []);
    const mios = u === yo();
    S.page.datos = pf.ok && pf.d.usuario ? { usr: pf.d.usuario, items: lista.filter(x => mios || x.status === 'aprobado'), cols: Array.isArray(cl.d) ? cl.d : (cl.d.colecciones || []), sigo: !!sg.d.estaSiguiendo } : { error: true };
    if (S.screen === 'page') pintar({ sinAnim: true, mantener: true });
  }
  function perfilPagina(pg) {
    const D2 = pg.datos;
    if (!D2) return `<p class="v3-rise" style="margin:26px 0 0;font-size:14px;color:#A39C93">Cargando…</p>`;
    if (D2.error) return `<h1 class="v3-rise" style="margin:26px 0 0;${SERIF};font-weight:400;font-size:46px;line-height:.96">Perfil no <em style="color:${A}">encontrado.</em></h1><p class="v3-rise" style="margin:10px 0 0;font-size:14px;color:#A39C93">Puede que el usuario haya cambiado de nombre.</p>`;
    const U2 = D2.usr, mios = pg.u === yo(), pubs = D2.items.filter(x => x.category !== 'Video'), vids = D2.items.filter(x => x.category === 'Video');
    const dls = D2.items.reduce((a, x) => a + (+x.descargasEfectivas || 0), 0);
    const verif = U2.isVerificado && U2.verificadoNivel >= 1;
    const handle = `@${esc(U2.usuario)}${verif ? ' · Verificado' : ''}${U2.premium ? ' · Premium' : ''}`;
    const tabs = [['pub', 'Publicaciones'], ['vid', 'Videos'], ['col', 'Colecciones']];
    const lista = pg.tab === 'vid' ? vids : pubs;
    const vacio = t => pNota(t);
    const cuerpoTab = pg.tab === 'col'
      ? (D2.cols.length ? pFilas(D2.cols.slice(0, 20).map(c => ({ a: 'coleccion-ver', data: ` data-id="${esc(c._id || c.id)}"`, label: (c.nombre || c.titulo || 'Colección'), sub: `${(c.items || c.juegos || []).length} publicaciones`, path: P.grid }))) : vacio(mios ? 'Aún no tienes colecciones.' : 'Sin colecciones públicas.'))
      : (lista.length ? pTarjetas(lista.slice(0, 20)) : vacio(pg.tab === 'vid' ? 'Sin videos todavía.' : 'Sin publicaciones todavía.'));
    return profBloque({ cover: U2.banner ? img(U2.banner, 'c_fill,g_auto,w_900,h_340,q_auto,f_auto') : '', avatar: U2.avatar ? img(U2.avatar, 'c_fill,g_face,w_200,h_200,q_auto,f_auto') : '', ini: iniciales(U2.usuario), name: U2.usuario, handle, bio: U2.bio || '',
        st: [[nfmt(U2.publicaciones || pubs.length), 'Publicaciones'], [nfmt(U2.seguidores || 0), 'Seguidores'], [nfmt(U2.siguiendo || 0), 'Siguiendo'], [nfmt(dls), 'Descargas']] })
      + (mios ? botonesPub('Editar perfil', 'editar-perfil', 'Compartir perfil', 'perfil-compartir') : botonesPub(D2.sigo ? 'Siguiendo' : 'Seguir', 'perfil-seguir', 'Mensaje', 'perfil-mensaje'))
      + pChips('perfil-tab', tabs, pg.tab) + cuerpoTab
      + (mios ? pFilas([{ a: 'seguidores', label: 'Seguidores', sub: `${nfmt(U2.seguidores || 0)} personas`, path: P.people }, { a: 'chats', label: 'Mensajes', sub: 'Tus conversaciones', path: P.chat }]) : '');
  }
  async function perfilSeguir() {
    const pg = S.page; if (!pg || pg.tipo !== 'perfil' || !pg.datos?.usr) return;
    if (!yo()) { g('ugPedirSesion')?.('seguir a creadores'); return; }
    const antes = pg.datos.sigo; pg.datos.sigo = !antes; pg.datos.usr.seguidores = Math.max(0, (pg.datos.usr.seguidores || 0) + (antes ? -1 : 1)); refrescar();
    const r = await jenviar(`/usuarios/toggle-seguir/${encodeURIComponent(yo())}/${encodeURIComponent(pg.u)}`, 'PUT');
    if (!r.ok) { pg.datos.sigo = antes; pg.datos.usr.seguidores = Math.max(0, (pg.datos.usr.seguidores || 0) + (antes ? 1 : -1)); refrescar(); toastV3(r.d.error || 'No se pudo actualizar'); }
  }

  async function abrirSeguidores(tipo) {
    if (!yo()) { g('ugPedirSesion')?.('ver tus seguidores'); return; }
    const prev = S.page && S.page.tipo === 'seguidores' ? S.page : null;
    S.page = { tipo: 'seguidores', titulo: 'SEGUIDORES', lista: tipo || 'seguidores', q: prev ? prev.q : '', datos: null };
    if (prev) pintar({ sinAnim: true, mantener: true }); else ir('page', { p: 'seguidores' });
    const r = await jget(`/usuarios/mis-seguidores?tipo=${S.page.lista}`, 9000);
    if (!S.page || S.page.tipo !== 'seguidores') return;
    S.page.datos = r.ok ? r.d : { error: true };
    pintar({ sinAnim: true, mantener: true });
  }
  function seguidoresPagina(pg) {
    const D2 = pg.datos, n = D2 && D2.totales ? D2.totales[pg.lista] : null;
    const h1 = `<h1 class="v3-rise" style="margin:26px 0 0;${SERIF};font-weight:400;font-size:46px;line-height:.96;letter-spacing:-.02em;animation-delay:.06s">${n === null ? '' : nfmt(n) + ' '}<em style="color:${A}">${pg.lista === 'siguiendo' ? 'siguiendo.' : 'seguidores.'}</em></h1>`;
    const chips = pChips('seg-tab', [['seguidores', 'Seguidores'], ['siguiendo', 'Siguiendo']], pg.lista);
    const buscar = bloque(`<div style="display:flex;flex-direction:column;gap:7px"><label for="seg-q" style="font-size:12.5px;font-weight:500;color:#C9C2B8">Buscar</label><input id="seg-q" type="search" value="${esc(pg.q || '')}" placeholder="Buscar personas" aria-label="Buscar personas" autocomplete="off" style="width:100%;height:52px;padding:0 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15.5px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)"></div>`);
    if (!D2) return h1 + chips + buscar + pNota('Cargando…');
    if (D2.error) return h1 + chips + pNota('No se pudo cargar la lista. Inténtalo de nuevo.');
    const q = (pg.q || '').toLowerCase().trim(), us = (D2.usuarios || []).filter(x => !q || x.usuario.includes(q));
    return h1 + chips + buscar + (us.length ? pFilas(us.map(x => ({ a: 'perfil', data: ` data-u="${esc(x.usuario)}"`, label: '@' + esc(x.usuario), sub: x.meSigue && x.loSigo ? 'Se siguen' : x.meSigue ? 'Te sigue' : 'Lo sigues', path: P.user, badge: x.meSigue && !x.loSigo ? 'SEGUIR' : '' }))) : pNota(q ? 'Nadie coincide con tu búsqueda.' : pg.lista === 'siguiendo' ? 'Todavía no sigues a nadie.' : 'Todavía nadie te sigue.'));
  }

  const REDES = [['yt', 'YouTube', 'youtube.com/@…', /youtu\.?be/i], ['ig', 'Instagram', 'instagram.com/…', /instagram\./i], ['tt', 'TikTok', 'tiktok.com/@…', /tiktok\./i], ['web', 'Otro enlace', 'tu-sitio.com', null]];
  async function abrirEditarPerfil() {
    if (!yo()) { g('ugPedirSesion')?.('editar tu perfil'); return; }
    S.page = { tipo: 'editar-perfil', titulo: 'EDITAR PERFIL', datos: null, tab: 'perfil', v: {} };
    ir('page', { p: 'editar-perfil' });
    const r = await jget(`/usuarios/perfil-publico/${encodeURIComponent(yo())}`, 9000);
    if (!S.page || S.page.tipo !== 'editar-perfil') return;
    const U2 = r.ok && r.d.usuario ? r.d.usuario : null;
    if (U2) { const links = (U2.socialLinks || []).slice(); const v = { 'ep-bio': U2.bio || '' };
      REDES.forEach(([k, , , re]) => { if (!re) return; const i = links.findIndex(l => re.test(l)); if (i >= 0) { v['ep-' + k] = links[i]; links.splice(i, 1); } });
      v['ep-web'] = links[0] || ''; S.page.v = v; }
    S.page.datos = U2 || { error: true };
    pintar({ sinAnim: true, mantener: true });
  }
  function editarPerfilPagina(pg) {
    const h1 = `<h1 class="v3-rise" style="margin:26px 0 0;${SERIF};font-weight:400;font-size:46px;line-height:.96;letter-spacing:-.02em;animation-delay:.06s">Así te <em style="color:${A}">ven.</em></h1>`;
    const chips = pChips('ep-tab', [['perfil', 'Perfil'], ['cuenta', 'Cuenta']], pg.tab);
    const D2 = pg.datos; if (!D2) return h1 + chips + pNota('Cargando…');
    if (D2.error) return h1 + chips + pNota('No se pudo cargar tu perfil. Inténtalo de nuevo.');
    const v = pg.v || {};
    const slot = (a, label, sub, url, alto) => `<button type="button" data-a="${a}" style="${BTN};position:relative;overflow:hidden;width:100%;min-height:${alto || 110}px;padding:18px;border-radius:20px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:rgba(255,255,255,.02);color:#E8E2D9;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.14);outline:1.5px dashed rgba(242,166,90,.35);outline-offset:-8px">${url ? `<img src="${esc(url)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.5">` : ''}<span style="position:relative;display:flex;flex-direction:column;align-items:center;gap:8px"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${A}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"></path></svg><span style="font-size:14px;font-weight:500">${url ? 'Cambiar ' + label.toLowerCase() : label}</span><span style="font-size:12px;color:#8E8880">${sub}</span></span></button>`;
    if (pg.tab === 'cuenta') return h1 + chips + pFilas([{ a: 'pf', data: ' data-k="nombre"', label: 'Nombre de usuario', sub: '@' + esc(yo()), path: P.user }, { a: 'pf', data: ' data-k="email"', label: 'Correo', sub: 'Cambiar tu correo', path: P.doc }, { a: 'pf', data: ' data-k="pass"', label: 'Contraseña', sub: 'Cambiar tu contraseña', path: P.gear }]);
    return h1 + chips
      + bloque(`<div style="display:flex;flex-direction:column;gap:18px">${slot('ep-avatar', 'Foto de perfil', 'Subir foto', D2.avatar ? img(D2.avatar, 'c_fill,g_face,w_300,h_300,q_auto,f_auto') : '')}${slot('ep-banner', 'Portada', '3:1 · 1500 × 500', D2.banner ? img(D2.banner, 'c_fill,g_auto,w_900,h_300,q_auto,f_auto') : '')}</div>`)
      + bloque(`<div style="display:flex;flex-direction:column;gap:14px"><div style="display:flex;flex-direction:column;gap:7px"><label for="ep-bio" style="font-size:12.5px;font-weight:500;color:#C9C2B8">Biografía</label><textarea id="ep-bio" data-f="ep-bio" maxlength="200" rows="3" placeholder="Cuéntale a la gente qué haces" style="padding:14px 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15px;line-height:1.5;resize:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)">${esc(v['ep-bio'] || '')}</textarea><span style="font-size:12px;color:#8E8880">${(v['ep-bio'] || '').length} de 200</span></div>${REDES.map(([k, l, ph]) => campoF('ep-' + k, l, ph, v['ep-' + k] || '', 'url', 'url')).join('')}</div>`)
      + pFilas([{ a: 'ep-tab', data: ' data-k="cuenta"', label: 'Cuenta', sub: 'Usuario, correo y contraseña', path: P.gear }])
      + botonesPub('Guardar', 'ep-guardar');
  }
  async function guardarPerfil(btn) {
    const pg = S.page; if (!pg || pg.tipo !== 'editar-perfil') return;
    const f = leerF(); pg.v = { ...pg.v, ...f };
    const links = REDES.map(([k]) => (f['ep-' + k] || '').trim()).filter(Boolean).map(l => /^https?:\/\//i.test(l) ? l : 'https://' + l);
    if (btn) btn.disabled = true;
    const [a, b2] = await Promise.all([jenviar('/usuarios/update-bio', 'PUT', { bio: (f['ep-bio'] || '').slice(0, 200) }), jenviar('/usuarios/update-social-links', 'PUT', { socialLinks: links })]);
    if (btn) btn.disabled = false;
    if (!a.ok || !b2.ok) { toastV3((a.ok ? b2 : a).d.error || 'No se pudo guardar'); return; }
    try { g('pfInvalidarPerfil')?.(); } catch (_) {}
    toastV3('Perfil guardado');
  }
  async function subirImagenPerfil(tipo) {
    if (typeof pfImageUpload !== 'function') { toastV3('No se pudo abrir el selector de imágenes'); return; }
    try {
      const url = await pfImageUpload(tipo === 'avatar' ? { aspect: 1, transform: 'c_fill,g_face,w_400,h_400,q_auto,f_auto', folder: 'avatars' } : { aspect: 3, transform: 'c_fill,g_auto,w_1500,h_500,q_auto,f_auto', folder: 'banners' });
      if (!url) return;
      const r = tipo === 'avatar' ? await jenviar('/usuarios/update-avatar', 'PUT', { nuevaFoto: url }) : await jenviar('/usuarios/update-banner', 'PUT', { bannerUrl: url });
      if (!r.ok) { toastV3(r.d.error || 'No se pudo guardar'); return; }
      if (S.page && S.page.tipo === 'editar-perfil' && S.page.datos) { S.page.v = { ...S.page.v, ...leerF() }; S.page.datos[tipo === 'avatar' ? 'avatar' : 'banner'] = r.d.avatar || r.d.banner || url; refrescar(); }
      if (tipo === 'avatar') try { window.LurvetaAvatar?.poner(yo(), r.d.avatar || url); } catch (_) {}
      try { g('pfInvalidarPerfil')?.(); } catch (_) {}
      toastV3(tipo === 'avatar' ? 'Foto de perfil actualizada' : 'Portada actualizada');
    } catch (e) { toastV3(e.message || 'No se pudo subir la imagen'); }
  }

  // ── Subir video (diseño «publicar-video»): mismo widget de subida y mismo POST /items/add de siempre ──
  const TIPOS_VIDEO = ['Tutorial', 'Gameplay', 'Review', 'Showcase', 'Otro'];
  function abrirSubirVideo() {
    if (!yo()) { g('ugPedirSesion')?.('subir un video'); return; }
    S.page = { tipo: 'publicar-video', titulo: 'SUBIR VIDEO', v: {}, tipoV: 'Gameplay', url: '', thumb: '', pct: null, dest: null, mias: null, elegir: false };
    ir('page', { p: 'publicar-video' });
  }
  function subirVideoPagina(pg) {
    const h1 = `<h1 class="v3-rise" style="margin:26px 0 0;${SERIF};font-weight:400;font-size:46px;line-height:.96;letter-spacing:-.02em;animation-delay:.06s">Tu <em style="color:${A}">video.</em></h1>`;
    const v = pg.v || {};
    const slotV = (a, label, sub, prev, extra) => `<button type="button" data-a="${a}" style="${BTN};position:relative;overflow:hidden;width:100%;min-height:110px;padding:18px;border-radius:20px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:rgba(255,255,255,.02);color:#E8E2D9;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.14);outline:1.5px dashed rgba(242,166,90,.35);outline-offset:-8px">${prev ? `<img src="${esc(prev)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.5">` : ''}<span style="position:relative;display:flex;flex-direction:column;align-items:center;gap:8px"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${A}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"></path></svg><span style="font-size:14px;font-weight:500">${label}</span><span style="font-size:12px;color:#8E8880">${sub}</span>${extra || ''}</span></button>`;
    const prog = pg.pct !== null ? `<span style="width:160px;height:4px;border-radius:2px;background:rgba(255,255,255,.1);overflow:hidden"><span style="display:block;height:100%;width:${pg.pct}%;background:${A}"></span></span>` : '';
    const vthumb = pg.url ? (typeof ugVideoThumb === 'function' ? ugVideoThumb(pg.url) : '') : '';
    const dest = pg.dest ? (pg.mias || []).find(x => x._id === pg.dest) : null;
    const elegir = pg.elegir && pg.mias ? (pg.mias.length ? pFilas(pg.mias.filter(x => x.category !== 'Video').slice(0, 30).map(x => ({ a: 'vid-dest', data: ` data-id="${esc(x._id)}"`, label: x.title || 'Sin título', sub: (x.category || ''), path: P.link }))) : pNota('Todavía no tienes publicaciones para anclar.')) : '';
    return h1
      + bloque(`<div style="display:flex;flex-direction:column;gap:14px">${campoF('vid-t', 'Título', 'Primer jefe sin recibir daño', v['vid-t'] || '')}<div style="display:flex;flex-direction:column;gap:7px"><label for="vid-d" style="font-size:12.5px;font-weight:500;color:#C9C2B8">Descripción</label><textarea id="vid-d" data-f="vid-d" rows="3" placeholder="De qué trata" style="padding:14px 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15px;line-height:1.5;resize:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)">${esc(v['vid-d'] || '')}</textarea></div></div>`)
      + pChips('vid-tipo', TIPOS_VIDEO.map(t => [t, t]), pg.tipoV)
      + bloque(`<div style="display:flex;flex-direction:column;gap:18px">${slotV('vid-subir', pg.url ? 'Video listo · cambiar' : pg.pct !== null ? `Subiendo… ${pg.pct} %` : 'Seleccionar video', 'MP4, WebM o MOV · máximo 100 MB', vthumb, prog)}${slotV('vid-mini', pg.thumb ? 'Cambiar miniatura' : 'Miniatura (opcional)', 'Si no eliges, usamos un fotograma', pg.thumb ? img(pg.thumb, 'c_fill,g_auto,w_800,h_450,q_auto,f_auto') : '')}</div>`)
      + pFilas([{ a: 'vid-elegir', label: 'Entrada destacada', sub: dest ? esc(dest.title) : 'Ancla una de tus publicaciones al video', path: P.link, badge: dest ? 'QUITAR' : '' }])
      + elegir
      + botonesPub('Publicar video', 'vid-publicar');
  }
  async function videoAccion(a, b) {
    const pg = S.page; if (!pg || pg.tipo !== 'publicar-video') return;
    pg.v = { ...pg.v, ...leerF() };
    if (a === 'vid-tipo') { pg.tipoV = b.dataset.k; refrescar(); return; }
    if (a === 'vid-subir') {
      if (typeof pfWidgetUpload !== 'function') { toastV3('No se pudo abrir el subidor'); return; }
      pg.pct = 0; refrescar();
      try { const r = await pfWidgetUpload(p2 => { if (S.page === pg) { pg.pct = p2; const sp = marco.querySelector('[data-a="vid-subir"] span span span span'); if (sp) sp.style.width = p2 + '%'; } });
        if (r && r.url) { pg.url = r.url; toastV3('Video subido'); } }
      catch (e) { toastV3(e.message || 'No se pudo subir el video'); }
      pg.pct = null; if (S.page === pg) refrescar(); return;
    }
    if (a === 'vid-mini') {
      if (typeof pfImageUpload !== 'function') { toastV3('No se pudo abrir el selector de imágenes'); return; }
      try { const url = await pfImageUpload({ aspect: 16 / 9, transform: 'c_fill,g_auto,w_1280,h_720,q_auto,f_auto', folder: 'portadas' }); if (url) { pg.thumb = url; refrescar(); } }
      catch (e) { toastV3(e.message || 'No se pudo subir la imagen'); } return;
    }
    if (a === 'vid-elegir') {
      if (pg.dest) { pg.dest = null; refrescar(); return; }
      pg.elegir = !pg.elegir; refrescar();
      if (pg.elegir && !pg.mias) { const r = await jget(`/items/user/${encodeURIComponent(yo())}`, 9000); const l = Array.isArray(r.d) ? r.d : (r.d.items || []); pg.mias = l.filter(x => x.status === 'aprobado'); if (S.page === pg) refrescar(); }
      return;
    }
    if (a === 'vid-dest') { pg.dest = b.dataset.id; pg.elegir = false; refrescar(); return; }
    if (a === 'vid-publicar') {
      const titulo = (pg.v['vid-t'] || '').trim();
      if (!titulo) { toastV3('El título es obligatorio'); return; }
      if (!pg.url) { toastV3('Sube el video primero'); return; }
      const ult = +(localStorage.getItem('ultima_publicacion') || 0);
      if (ult && Date.now() - ult < 30000) { toastV3(`Espera ${Math.ceil((30000 - (Date.now() - ult)) / 1000)} s antes de publicar otra vez`); return; }
      const esVid = typeof ugEsVideoArchivo === 'function' ? ugEsVideoArchivo(pg.url) : true;
      const thumb = pg.thumb || (typeof ugVideoThumb === 'function' ? ugVideoThumb(pg.url) : '') || (esVid ? '' : pg.url);
      if (b) b.disabled = true;
      const r = await jenviar('/items/add', 'POST', { title: titulo, description: (pg.v['vid-d'] || '').trim(), link: pg.url, image: thumb, images: [], category: 'Video', videoType: pg.tipoV, extraData: {}, featuredItemId: pg.dest || undefined, usuario: yo(), status: 'pendiente' });
      if (b) b.disabled = false;
      if (!r.ok) { toastV3(r.d.error || r.d.message || 'No se pudo publicar'); return; }
      try { localStorage.setItem('ultima_publicacion', String(Date.now())); window.dispatchEvent(new CustomEvent('ug:guia', { detail: 'publicar' })); } catch (_) {}
      toastV3('Video publicado. Esperando aprobación');
      ir('tools');
    }
  }

  // ── Business (diseño «business-servicios», «-proyectos», «-archivos», «-equipo», «-analitica», «-planes», «-historial», «-activar») ──
  // Lee y escribe en las mismas rutas /business/ws/:id/… que el panel de siempre; el servidor comprueba permisos y versiones.
  const BZ_ROL = { propietario: 'Propietario', admin: 'Administrador', desarrollador: 'Desarrollador', colaborador: 'Colaborador', analista: 'Analista', lector: 'Solo lectura' };
  const bzW = r => `/business/ws/${encodeURIComponent(S.bz.ws.id)}${r || ''}`;
  const bzPuede = p2 => !!(S.bz && S.bz.ctx && (S.bz.ctx.permisos || []).includes(p2));
  const bzEscribe = p2 => bzPuede(p2) && !S.bz.ctx.soloLectura;
  const bzMsj = r => (r && r.d && (r.d.mensaje || r.d.error || r.d.message)) || 'No se pudo completar';
  const kpisV3 = l => bloque(`<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">${l.map(([k, v, dsc, acc]) => `<div style="padding:16px;border-radius:20px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07);display:flex;flex-direction:column;gap:6px;min-width:0"><span style="font-size:11.5px;color:#A39C93">${k}</span><span style="${SERIF};font-size:30px;line-height:.95;overflow-wrap:anywhere">${v}</span>${dsc ? `<span style="font-size:11.5px;color:${acc ? A : '#A39C93'}">${dsc}</span>` : ''}</div>`).join('')}</div>`);
  const h1V3 = (h, em) => `<h1 class="v3-rise" style="margin:26px 0 0;${SERIF};font-weight:400;font-size:46px;line-height:.96;letter-spacing:-.02em;animation-delay:.06s">${h} <em style="color:${A}">${em}</em></h1>`;
  async function bzBase() {
    if (S.bz && S.bz.ctx && S.bz.ws) return true;
    const me = await jget('/business/me', 9000);
    const ws = me.ok ? me.d.workspace : null;
    S.bz = { me: me.ok ? me.d : null, ws, ctx: null };
    if (!ws || !ws.id) return false;
    const c = await jget(`/business/ws/${encodeURIComponent(ws.id)}`, 9000);
    if (!c.ok) return false;
    S.bz.ctx = c.d; return true;
  }
  async function abrirBz(sec) {
    if (!yo()) { g('ugPedirSesion')?.('usar Lurveta Business'); return; }
    const prev = S.page && S.page.tipo === 'bz' ? S.page : null;
    S.page = { tipo: 'bz', sec, titulo: { servicios: 'SERVICIOS', proyectos: 'PROYECTOS', archivos: 'ARCHIVOS', equipo: 'EQUIPO', analitica: 'ANALÍTICA', planes: 'PLANES', historial: 'HISTORIAL', activar: 'BUSINESS' }[sec] || 'BUSINESS', datos: null, v: {}, f: prev && prev.sec === sec ? prev.f : {} };
    if (prev) pintar({ sinAnim: true, mantener: true }); else ir('page', { p: 'bz-' + sec });
    const okBase = await bzBase();
    if (!S.page || S.page.tipo !== 'bz' || S.page.sec !== sec) return;
    if (!okBase && sec !== 'activar') { S.page.sec = 'activar'; S.page.titulo = 'BUSINESS'; }
    await bzCargar(S.page);
    if (S.page && S.page.tipo === 'bz') pintar({ sinAnim: true, mantener: true });
  }
  async function bzCargar(pg) {
    const f = pg.f || {};
    if (pg.sec === 'activar') { const r = await jget('/business/invitaciones', 9000); pg.datos = { inv: r.ok ? (r.d.invitaciones || []) : [], tra: r.ok ? (r.d.transferencias || []) : [] }; return; }
    if (pg.sec === 'servicios') { pg.datos = {}; return; }
    if (pg.sec === 'proyectos') {
      // Como el diseño: una sola lista, primero los activos y después los archivados (con su etiqueta)
      const qs = e => new URLSearchParams({ estado: e, orden: 'reciente', pagina: '1', limite: '50', ...(f.q ? { q: f.q } : {}) });
      const [r, ra, pb] = await Promise.all([jget(bzW('/proyectos?' + qs('activo')), 9000), jget(bzW('/proyectos?' + qs('archivado')), 9000), bzPuede('proyectos.crear') ? jget(bzW('/publicaciones'), 9000) : Promise.resolve({ ok: true, d: { publicaciones: [] } })]);
      pg.datos = r.ok ? { lista: [...(r.d.proyectos || []), ...(ra.ok ? (ra.d.proyectos || []) : [])], total: (r.d.total || 0) + (ra.ok ? (ra.d.total || 0) : 0), pubs: pb.ok ? (pb.d.publicaciones || []) : [] } : { error: bzMsj(r) }; return; }
    if (pg.sec === 'archivos') { const r = await jget(bzW('/archivos'), 9000); pg.datos = r.ok ? r.d : { error: bzMsj(r) }; return; }
    if (pg.sec === 'equipo') { const [m, e] = await Promise.all([jget(bzW('/miembros'), 9000), jget(bzW('/equipos'), 9000)]); pg.datos = m.ok ? { miembros: m.d.miembros || [], equipos: e.ok ? (e.d.equipos || []) : [] } : { error: bzMsj(m) }; return; }
    if (pg.sec === 'analitica') { const r = await jget(bzW('/analitica' + (f.dias ? '?dias=' + f.dias : '')), 10000); pg.datos = r.ok ? r.d : { error: bzMsj(r) }; return; }
    if (pg.sec === 'planes') { const [r, fa] = await Promise.all([jget(bzW('/plan'), 9000), jget(bzW('/facturacion'), 9000)]); pg.datos = r.ok ? { ...r.d, movimientos: fa.ok ? (fa.d.movimientos || []) : [] } : { error: bzMsj(r) }; return; }
    if (pg.sec === 'historial') { const r = await jget(bzW('/actividad'), 9000); pg.datos = r.ok ? { actividad: r.d.actividad || [] } : { error: bzMsj(r) }; return; }
  }
  function bzPagina(pg) {
    const D2 = pg.datos, cab = {
      servicios: ['Lo que', 'incluye.'], proyectos: ['Tus', 'proyectos.'], archivos: ['Tu', 'almacenamiento.'], equipo: ['Tu', 'equipo.'],
      analitica: ['Cómo le', 'va a tu marca.'], planes: ['Planes y', 'facturación.'], historial: ['Lo que', 'pasó.'], activar: ['Activa', 'Lurveta Business.'] }[pg.sec] || ['', ''];
    const h = h1V3(cab[0], cab[1]);
    if (!D2) return h + pNota('Cargando…');
    if (D2.error) return h + pNota(esc(D2.error));
    const navSec = pChips('bz-ir', [['proyectos', 'Proyectos'], ['archivos', 'Archivos'], ['equipo', 'Equipo'], ['analitica', 'Analítica']], pg.sec);
    const ctx = S.bz && S.bz.ctx;
    if (pg.sec === 'activar') {
      const chk = [['Proyectos', 1], ['Equipo y roles', 1], ['Analítica', 1], ['Archivos alojados', 1], ['Shield Cloud (próximamente)', 0]];
      const n = (D2.inv || []).length;
      return h + bloque(`<div style="display:flex;flex-direction:column;gap:2px">${chk.map(([l, ok]) => `<div style="display:flex;align-items:center;gap:12px;min-height:44px"><span style="flex:none;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${ok ? A : 'transparent'};box-shadow:${ok ? 'none' : 'inset 0 0 0 1.5px rgba(255,255,255,.25)'};color:#0B0A0C;font-size:12px;font-weight:700">${ok ? '✓' : ''}</span><span style="font-size:14px;color:${ok ? '#F4F1EC' : '#A39C93'}">${l}</span></div>`).join('')}</div>`)
        + (S.bz && S.bz.ws ? pNota('Tu espacio Business ya existe.') : '')
        + botonesPub('Activar Business', 'bz-activar', n ? `Invitaciones para ti (${n})` : 'Invitaciones para ti', 'bz-inv')
        + (pg.verInv ? (n ? pFilas(D2.inv.map(i => ({ a: 'bz-inv-acc', data: ` data-id="${esc(i.id)}"`, label: (i.workspace?.nombre || i.espacio || 'Espacio'), sub: `${BZ_ROL[i.rol] || i.rol || ''} · invitó @${(i.invitadoPor || '')}`, path: P.briefcase, badge: 'ACEPTAR' }))) : pNota('No tienes invitaciones pendientes.')) : '');
    }
    if (pg.sec === 'servicios') return h + pFilas([
      { a: 'bz-ir', data: ' data-k="proyectos"', label: 'Proyectos', sub: 'Agrupa publicaciones y archivos', path: P.grid },
      { a: 'bz-ir', data: ' data-k="equipo"', label: 'Equipo y roles', sub: '6 roles · invitaciones de 7 días', path: P.people },
      { a: 'bz-ir', data: ' data-k="analitica"', label: 'Analítica', sub: 'Descargas, vistas y efectivas', path: P.chart },
      { a: 'ir', data: ' data-s="economy"', label: 'Publicación y ganancias', sub: 'Ventas y apoyos al 90 %', path: 'M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM10 8v8h5' },
      { a: 'pronto', data: ' data-x="Academy para equipos"', label: 'Academy para equipos', sub: 'Cursos para tu gente', path: P.cap, badge: 'PRONTO' },
      { a: 'pronto', data: ' data-x="Shield Cloud"', label: 'Shield Cloud', sub: 'Aún no está disponible', path: 'M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z', badge: 'PRONTO' }]);
    if (pg.sec === 'proyectos') {
      const f = pg.f || {}, nuevo = pg.nuevo && bzEscribe('proyectos.crear');
      const est = { activo: ['ACTIVO', ''], archivado: ['ARCHIVADO', ''] };
      return h + navSec
        + bloque(`<div style="display:flex;flex-direction:column;gap:7px"><label for="bz-q" style="font-size:12.5px;font-weight:500;color:#C9C2B8">Buscar proyectos</label><input id="bz-q" type="search" value="${esc(f.q || '')}" placeholder="Buscar proyectos" autocomplete="off" enterkeyhint="search" style="width:100%;height:52px;padding:0 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15.5px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)"></div>`)
        + (D2.lista.length ? pFilas(D2.lista.map(x => ({ a: 'bz-proy', data: ` data-id="${esc(x.id)}"`, label: (x.nombre), sub: x.estado === 'archivado' ? 'Archivado' : `${(x.recursos || []).length} ${(x.recursos || []).length === 1 ? 'publicación' : 'publicaciones'}${x.descripcion ? ' · ' + (x.descripcion.slice(0, 60)) : ''}`, path: P.grid, badge: (est[x.estado] || [''])[0] })))
          : pNota(f.q ? 'Ningún proyecto coincide con la búsqueda.' : 'Aún no hay proyectos. Crea uno para agrupar tus publicaciones.'))
        + (nuevo ? bzFormProyecto(null, D2.pubs) : bzEscribe('proyectos.crear') ? botonesPub('Nuevo proyecto', 'bz-nuevo') : '');
    }
    if (pg.sec === 'proyecto') {
      const x = D2.proy; if (!x) return h + pNota('Proyecto no encontrado.');
      const pubs = (D2.pubs || []).filter(p2 => (x.recursos || []).includes(p2.id));
      return h1V3(esc(x.nombre), x.estado === 'archivado' ? 'archivado.' : 'activo.')
        + (x.descripcion ? `<p class="v3-rise" style="margin:10px 0 0;font-size:14px;line-height:1.55;color:#A39C93">${esc(x.descripcion)}</p>` : '')
        + (pubs.length ? pFilas(pubs.map(p2 => ({ a: 'abrir', data: ` data-id="${esc(p2.id)}"`, label: (p2.title || 'Sin título'), sub: p2.totalDescargas != null ? `${nfmt(p2.totalDescargas)} descargas` : '', path: P.doc }))) : pNota('Este proyecto aún no tiene publicaciones.'))
        + (pg.editar && bzEscribe('proyectos.editar') ? bzFormProyecto(x, D2.pubs) : '')
        + (!pg.editar && (bzEscribe('proyectos.editar') || bzEscribe('proyectos.archivar')) ? botonesPub(bzEscribe('proyectos.editar') ? 'Editar' : (x.estado === 'activo' ? 'Archivar' : 'Restaurar'), bzEscribe('proyectos.editar') ? 'bz-editar' : 'bz-archivar', bzEscribe('proyectos.editar') && bzEscribe('proyectos.archivar') ? (x.estado === 'activo' ? 'Archivar' : 'Restaurar') : '', 'bz-archivar') : '');
    }
    if (pg.sec === 'archivos') {
      const al = D2.almacenamiento || {}, usado = +al.usadoBytes || +al.usado || 0, tope = +al.limiteBytes || +al.limite || 0;
      const gb = b2 => (b2 / 1073741824).toFixed(b2 >= 10737418240 ? 0 : 1).replace('.', ',');
      const lista = D2.archivos || D2.lista || [];
      const pill = { aprobado: 'APROBADO', analizando: 'EN ANÁLISIS', revision: 'EN REVISIÓN', rechazado: 'RECHAZADO', subiendo: 'SUBIENDO', cancelado: 'CANCELADO' };
      return h + navSec
        + (tope ? bloque(`<div style="display:flex;flex-direction:column;gap:8px"><span style="height:6px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden"><span class="v3-bar" style="display:block;height:100%;max-width:${Math.min(100, Math.round(usado / tope * 100))}%;border-radius:3px;background:${A};box-shadow:0 0 12px ${A}"></span></span><span style="font-size:12px;color:#A39C93">${gb(usado)} GB de ${gb(tope)} GB · cuenta versiones y subidas en curso</span></div>`) : '')
        + (lista.length ? pFilas(lista.slice(0, 50).map(a2 => ({ a: 'bz-arch', data: ` data-id="${esc(a2.id)}"`, label: (a2.nombre || a2.name || 'Archivo'), sub: `${a2.tamano ? gb(a2.tamano) + ' GB · ' : ''}${(a2.motivo || a2.estadoTexto || '')}`, path: P.doc, badge: pill[a2.estado] || (a2.estado || '').toUpperCase() })))
          : pNota('Aún no has subido archivos.'))
        + pNota('Los archivos pasan por el antivirus y una revisión antes de quedar públicos.')
        + (bzEscribe('archivos.subir') ? botonesPub('Subir archivo', 'publicar') : '');
    }
    if (pg.sec === 'equipo') {
      const tab = (pg.f && pg.f.tab) || 'miembros', gest = bzEscribe('miembros.gestionar');
      const ms = D2.miembros.filter(m => tab === 'invitaciones' ? m.estado === 'invitado' : m.estado !== 'invitado');
      const cuerpo = tab === 'equipos'
        ? (D2.equipos.length ? pFilas(D2.equipos.map(e => ({ a: 'pronto', data: ` data-k="Editar equipos"`, label: (e.nombre), sub: `${(e.miembros || []).length} personas${e.descripcion ? ' · ' + (e.descripcion.slice(0, 50)) : ''}`, path: P.people }))) : pNota('Aún no hay equipos. Un equipo agrupa personas y les da acceso a proyectos.'))
        : (ms.length ? pFilas(ms.map(m => ({ a: 'bz-miembro', data: ` data-id="${esc(m.id)}"`, label: m.usuario ? '@' + esc(m.usuario) : 'Cuenta eliminada', sub: m.estado === 'invitado' ? `Invitación · ${BZ_ROL[m.rol] || m.rol}` : (BZ_ROL[m.rol] || m.rol), path: P.user, badge: m.usuario === yo() ? 'TÚ' : m.estado === 'invitado' ? 'PENDIENTE' : '' }))) : pNota(tab === 'invitaciones' ? 'No hay invitaciones pendientes.' : 'Aún no hay miembros.'));
      const asign = Object.keys(BZ_ROL).filter(r => r !== 'propietario');
      // Transferir propiedad (solo el propietario): a un miembro activo, confirmando con el nombre del espacio
      const puedeTra = bzEscribe('propiedad.transferir');
      const activos = D2.miembros.filter(m => m.estado === 'activo' && m.rol !== 'propietario' && m.usuario && m.usuario !== yo() && m.id !== 'propietario');
      const tra = pg.transferir && puedeTra ? bloque(activos.length ? `<div style="display:flex;flex-direction:column;gap:14px"><div style="display:flex;flex-direction:column;gap:7px"><label for="bz-ta" style="font-size:12.5px;font-weight:500;color:#C9C2B8">Nuevo propietario</label><select id="bz-ta" data-f="bz-ta" style="width:100%;height:52px;padding:0 14px;border-radius:16px;border:0;background:#15141A;color:#F4EFE8;font:inherit;font-size:15px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.09)"><option value="">Elige un miembro</option>${activos.map(m => `<option value="${esc(m.id)}"${(pg.v || {})['bz-ta'] === m.id ? ' selected' : ''}>@${esc(m.usuario)} · ${esc(BZ_ROL[m.rol] || m.rol)}</option>`).join('')}</select></div>${campoF('bz-tc', 'Escribe el nombre del espacio', 'Nombre exacto del espacio', (pg.v || {})['bz-tc'] || '')}<p style="margin:0;font-size:12.5px;line-height:1.5;color:#8F887F">La otra persona tiene 7 días para aceptar. Al aceptar pasa a ser la propietaria y tú quedas como administrador.</p></div>` : `<p style="margin:0;font-size:13.5px;line-height:1.5;color:#A39C93">Solo puedes transferir a un miembro activo. Invita a alguien primero y espera a que acepte.</p>`)
        + botonesPub(activos.length ? 'Proponer transferencia' : 'Entendido', activos.length ? 'bz-transferir-ok' : 'bz-transferir-no', activos.length ? 'Cancelar' : '', activos.length ? 'bz-transferir-no' : '') : '';
      const inv = pg.invitar && gest ? bloque(`<div style="display:flex;flex-direction:column;gap:14px">${campoF('bz-u', 'Nombre de usuario', '@usuario', (pg.v || {})['bz-u'] || '')}<div style="display:flex;flex-direction:column;gap:7px"><label for="bz-rol" style="font-size:12.5px;font-weight:500;color:#C9C2B8">Rol</label><select id="bz-rol" data-f="bz-rol" style="height:52px;padding:0 14px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)">${asign.map(r => `<option value="${r}"${r === 'colaborador' ? ' selected' : ''}>${BZ_ROL[r]}</option>`).join('')}</select></div></div>`) + pNota('La persona recibe un aviso en Lurveta y decide si acepta. La invitación vence en 7 días.') + botonesPub('Enviar invitación', 'bz-invitar-ok', 'Cancelar', 'bz-invitar-no') : '';
      return h + pChips('bz-tab', [['miembros', 'Miembros'], ['invitaciones', 'Invitaciones'], ['equipos', 'Equipos']], tab) + cuerpo
        + pSec('Roles') + pChips('bz-noop', Object.entries(BZ_ROL), '') + (tra || inv || (gest || puedeTra ? botonesPub(gest ? 'Invitar a alguien' : 'Transferir propiedad', gest ? 'bz-invitar' : 'bz-transferir', gest && puedeTra ? 'Transferir propiedad' : '', gest && puedeTra ? 'bz-transferir' : '') : ''));
    }
    if (pg.sec === 'analitica') {
      const t = D2.totales || {}, conv = t.vistas ? `${Math.round(t.descargas / t.vistas * 1000) / 10} %`.replace('.', ',') : '—';
      const serie = D2.serie || [], max = Math.max(1, ...serie.map(x => x.d || 0));
      const pasos = serie.length > 6 ? serie.filter((_, i) => i % Math.ceil(serie.length / 6) === 0 || i === serie.length - 1).slice(-6) : serie;
      return h + pChips('bz-dias', (D2.opciones || [D2.dias]).map(dd => [String(dd), `${dd} días`]), String(D2.dias))
        + kpisV3([['Descargas verificadas', nfmt(t.descargas || 0), ''], ['Vistas', nfmt(t.vistas || 0), ''], ...(D2.ingresos ? [['Ingresos', lurs(Math.round((t.gananciaUsd || 0) / 0.02)) + ' Lurs', 'ya con el 90 %']] : []), ['Conversión', conv, 'vista a descarga']])
        + pSec('Descargas por día') + (pasos.length && t.descargas ? pBarras(pasos.map(x => [esc(x.dia), nfmt(x.d || 0), Math.round((x.d || 0) / max * 100)])) : pNota('Sin descargas en este periodo.'));
    }
    if (pg.sec === 'planes') {
      const c = D2.capacidades || {}, planes = D2.planes || [], mio = c.plan && c.plan.id;
      const precio = p2 => p2.precio ? `US$${String(p2.precio.monto ?? p2.precio.usd ?? '').replace('.', ',')} / ${p2.precio.periodo || 'mes'}` : 'Gratis';
      const sel = pg.f && pg.f.plan || mio;
      const uso = c.uso || {}, lim = c.limites || {};
      const pct = (a2, b2) => b2 ? Math.min(100, Math.round(a2 / b2 * 100)) : 0;
      return h + bloque(`<div style="display:flex;flex-direction:column;gap:10px">${planes.map(p2 => { const on = p2.id === sel; return `<button type="button" data-a="bz-plan" data-k="${esc(p2.id)}" aria-pressed="${on}" class="v3-press" style="${BTN};display:flex;align-items:flex-start;gap:12px;width:100%;padding:14px;border-radius:18px;text-align:left;color:#F4F1EC;background:${on ? 'rgba(242,166,90,.1)' : '#0F0E13'};box-shadow:${on ? 'inset 0 0 0 1.5px ' + A : 'inset 0 0 0 1px rgba(255,255,255,.08)'}"><span style="flex:none;margin-top:2px;width:18px;height:18px;border-radius:50%;background:${on ? A : 'transparent'};box-shadow:${on ? 'none' : 'inset 0 0 0 1.5px rgba(255,255,255,.3)'}"></span><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px"><span style="display:flex;flex-wrap:wrap;align-items:center;gap:8px"><span style="font-size:15px;font-weight:600">${esc(p2.nombre)}</span>${p2.id === mio ? `<span style="padding:3px 7px;border-radius:999px;background:${A};color:#0B0A0C;font-size:8.5px;font-weight:700;letter-spacing:.08em">TU PLAN</span>` : ''}</span><span style="font-size:12px;line-height:1.4;color:#A39C93">${nfmt(p2.limites?.miembros || 0)} miembros · ${nfmt(p2.limites?.proyectos || 0)} proyectos · ${p2.limites?.analiticaDias || 0} días de analítica${p2.limites?.almacenamientoGb ? ' · ' + p2.limites.almacenamientoGb + ' GB' : ''}</span><span style="font-size:13px;font-weight:600;color:${A}">${precio(p2)}</span></span></button>`; }).join('')}</div>`)
        + pSec('Consumo') + pBarras([['Proyectos', `${uso.proyectos || 0} de ${lim.proyectos || 0}`, pct(uso.proyectos || 0, lim.proyectos)], ['Miembros', `${uso.miembros || 0} de ${lim.miembros || 0}`, pct(uso.miembros || 0, lim.miembros)]])
        + pNota(D2.cobros ? 'Prepago, sin renovación automática. Se paga con tarjeta por Mercado Pago.' : 'Los planes de pago aún no están disponibles. No se cobra nada.')
        + (pg.pagar ? bloque('<div id="v3-pago-bz" class="v3-pago" data-m="tarjeta"></div>') : '')
        + (sel && sel !== mio && bzEscribe('plan.gestionar') && !pg.pagar ? botonesPub('Cambiar de plan', 'bz-cambiar-plan') : '')
        + (D2.movimientos.length ? pSec('Historial de pagos') + pFilas(D2.movimientos.slice(0, 10).map(m => ({ a: 'bz-noop', label: (m.plan || 'Plan'), sub: `${fechaCorta(m.fecha)} · ${m.importe ? 'US$' + String(m.importe).replace('.', ',') : 'Sin cobro'}`, path: P.coin }))) : '');
    }
    if (pg.sec === 'historial') {
      const l = D2.actividad || [];
      return h + (l.length ? pFilas(l.slice(0, 50).map(x => ({ a: 'bz-noop', label: (x.texto || x.resumen || `${x.actor ? '@' + x.actor + ' · ' : ''}${x.accion || ''}`), sub: fechaCorta(x.fecha), path: P.doc }))) : pNota('Aún no hay actividad registrada.'));
    }
    return h;
  }
  function bzFormProyecto(x, pubs) {
    const v = S.page.v || {}, el = new Set(v.recursos || (x ? x.recursos : []) || []);
    return bloque(`<div style="display:flex;flex-direction:column;gap:14px">${campoF('bz-n', 'Nombre', 'Ceniza Roja', v['bz-n'] !== undefined ? v['bz-n'] : x ? x.nombre : '')}<div style="display:flex;flex-direction:column;gap:7px"><label for="bz-d" style="font-size:12.5px;font-weight:500;color:#C9C2B8">Descripción (opcional)</label><textarea id="bz-d" data-f="bz-d" maxlength="500" rows="2" style="padding:14px 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15px;line-height:1.5;resize:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)">${esc(v['bz-d'] !== undefined ? v['bz-d'] : x ? x.descripcion || '' : '')}</textarea></div></div>`)
      + ((pubs || []).length ? pSec('Publicaciones del proyecto') + bloque(`<div style="display:flex;flex-direction:column;gap:4px">${pubs.slice(0, 100).map(p2 => `<label style="display:flex;align-items:center;gap:12px;min-height:44px;font-size:14px;color:#E8E2D9"><input type="checkbox" data-rec="${esc(p2.id)}"${el.has(p2.id) ? ' checked' : ''} style="width:20px;height:20px;accent-color:${A}">${esc(p2.title || 'Sin título')}</label>`).join('')}</div>`) : '')
      + botonesPub(x ? 'Guardar cambios' : 'Crear proyecto', 'bz-guardar', 'Cancelar', 'bz-cancelar');
  }
  async function bzAccion(a, b) {
    const pg = S.page; if (!pg || pg.tipo !== 'bz') return;
    const recs = () => [...marco.querySelectorAll('[data-rec]')].filter(i => i.checked).map(i => i.dataset.rec);
    const recargar = async () => { await bzCargar(pg); if (S.page === pg) pintar({ sinAnim: true, mantener: true }); };
    switch (a) {
      case 'bz-ir': abrirBz(b.dataset.k); return;
      case 'bz-estado': pg.f = { ...pg.f, estado: b.dataset.k }; pg.datos = null; refrescar(); await recargar(); return;
      case 'bz-tab': pg.f = { ...pg.f, tab: b.dataset.k }; refrescar(); return;
      case 'bz-dias': pg.f = { ...pg.f, dias: b.dataset.k }; await recargar(); return;
      case 'bz-plan': pg.f = { ...pg.f, plan: b.dataset.k }; pg.pagar = false; refrescar(); return;
      case 'bz-nuevo': pg.nuevo = true; pg.v = {}; refrescar(); return;
      case 'bz-cancelar': pg.nuevo = false; pg.editar = false; pg.v = {}; refrescar(); return;
      case 'bz-inv': pg.verInv = !pg.verInv; refrescar(); return;
      case 'bz-invitar': pg.invitar = true; refrescar(); return;
      case 'bz-invitar-no': pg.invitar = false; refrescar(); return;
      case 'bz-transferir': pg.transferir = true; pg.invitar = false; refrescar(); return;
      case 'bz-transferir-no': pg.transferir = false; refrescar(); return;
      case 'bz-transferir-ok': {
        const f = leerF(); pg.v = f;
        if (!f['bz-ta']) { toastV3('Elige a quién transferir'); return; }
        if (!(f['bz-tc'] || '').trim()) { toastV3('Escribe el nombre del espacio para confirmar'); return; }
        if (b) b.disabled = true;
        const r = await jenviar(bzW('/transferencia'), 'POST', { a: f['bz-ta'], confirmar: f['bz-tc'].trim() });
        if (b) b.disabled = false;
        if (!r.ok) { toastV3(bzMsj(r)); return; }
        toastV3('Propuesta enviada. La otra persona tiene 7 días para aceptarla.'); pg.transferir = false; pg.v = {}; await recargar(); return;
      }
      case 'bz-proy': { const x = (pg.datos.lista || []).find(y => y.id === b.dataset.id); if (!x) return; S.page = { tipo: 'bz', sec: 'proyecto', titulo: 'PROYECTO', datos: { proy: x, pubs: pg.datos.pubs }, v: {}, f: {} }; ir('page', { p: 'bz-proyecto' }); return; }
      case 'bz-editar': pg.editar = true; pg.v = {}; refrescar(); return;
      case 'bz-guardar': {
        const f = leerF(), body = { nombre: f['bz-n'] || '', descripcion: f['bz-d'] || '', recursos: recs() };
        pg.v = { ...f, recursos: body.recursos };
        if (!body.nombre.trim()) { toastV3('Escribe el nombre del proyecto'); return; }
        if (b) b.disabled = true;
        const x = pg.sec === 'proyecto' ? pg.datos.proy : null;
        const r = x ? await jenviar(bzW('/proyectos/' + encodeURIComponent(x.id)), 'PATCH', { rev: x.rev, ...body }) : await jenviar(bzW('/proyectos'), 'POST', body);
        if (b) b.disabled = false;
        if (!r.ok) { toastV3(r.status === 409 ? 'El proyecto cambió en otro dispositivo. Vuelve a abrirlo.' : bzMsj(r)); return; }
        toastV3(x ? 'Proyecto guardado' : 'Proyecto creado');
        if (x) { pg.datos.proy = r.d.proyecto || { ...x, ...body }; pg.editar = false; pg.v = {}; refrescar(); } else { pg.nuevo = false; pg.v = {}; await recargar(); }
        return;
      }
      case 'bz-archivar': {
        const x = pg.datos.proy; if (!x) return;
        const est = x.estado === 'activo' ? 'archivado' : 'activo';
        const r = await jenviar(bzW('/proyectos/' + encodeURIComponent(x.id)), 'PATCH', { rev: x.rev, estado: est });
        if (!r.ok) { toastV3(bzMsj(r)); return; }
        pg.datos.proy = r.d.proyecto || { ...x, estado: est }; toastV3(est === 'archivado' ? 'Proyecto archivado' : 'Proyecto restaurado'); refrescar(); return;
      }
      case 'bz-invitar-ok': {
        const f = leerF(); pg.v = f;
        const u2 = (f['bz-u'] || '').replace(/^@/, '').trim(); if (!u2) { toastV3('Escribe el nombre de usuario'); return; }
        if (b) b.disabled = true;
        const r = await jenviar(bzW('/miembros'), 'POST', { usuario: u2, rol: f['bz-rol'] || 'colaborador' });
        if (b) b.disabled = false;
        if (!r.ok) { toastV3(bzMsj(r)); return; }
        toastV3(`Invitación enviada a @${u2}`); pg.invitar = false; pg.v = {}; await recargar(); return;
      }
      case 'bz-miembro': {
        const m = (pg.datos.miembros || []).find(y => y.id === b.dataset.id); if (!m || m.usuario === yo() || m.id === 'propietario' || !bzEscribe('miembros.gestionar')) return;
        const quitar = typeof customConfirm === 'function' ? await customConfirm({ title: m.estado === 'invitado' ? 'Cancelar invitación' : 'Quitar acceso', msg: m.estado === 'invitado' ? `¿Cancelar la invitación de @${m.usuario}?` : `¿Quitar el acceso de @${m.usuario} a este espacio? Lo pierde de inmediato.`, okText: m.estado === 'invitado' ? 'Cancelar invitación' : 'Quitar acceso', okDanger: true }) : false;
        if (!quitar) return;
        const r = await jenviar(bzW('/miembros/' + encodeURIComponent(m.id)), 'DELETE');
        if (!r.ok) { toastV3(bzMsj(r)); return; }
        await recargar(); return;
      }
      case 'bz-activar': if (window.LurvetaBusiness && typeof window.LurvetaBusiness.abrir === 'function') window.LurvetaBusiness.abrir(); return;
      case 'bz-inv-acc': {
        const r = await jenviar(`/business/invitaciones/${encodeURIComponent(b.dataset.id)}/aceptar`, 'POST');
        if (!r.ok) { toastV3(bzMsj(r)); return; }
        toastV3('Invitación aceptada'); S.bz = null; abrirBz('servicios'); return;
      }
      case 'bz-cambiar-plan': {
        const p2 = (pg.datos.planes || []).find(y => y.id === (pg.f && pg.f.plan)); if (!p2) return;
        if (p2.precio && pg.datos.cobros) {
          pg.pagar = true; refrescar();
          setTimeout(async () => { const el = d.getElementById('v3-pago-bz'); if (!el) return;
            try { if (typeof ugPagosListo === 'function') await ugPagosListo(); await window.UGPagos.pagar(el, { producto: `business:${S.bz.ws.id}:${p2.id}`, alExito: () => setTimeout(() => { pg.pagar = false; recargar(); }, 1200) }); }
            catch (e) { el.innerHTML = `<p style="margin:0;font-size:14px;color:#F09A86">${esc(e.message || 'No se pudo cargar el pago')}</p>`; } }, 60);
          return;
        }
        if (p2.precio) { toastV3('Los planes de pago aún no están disponibles'); return; }
        const r = await jenviar(bzW('/plan/suscribir'), 'POST', { planId: p2.id });
        if (!r.ok) { toastV3(bzMsj(r)); return; }
        toastV3('Plan cambiado'); await recargar(); return;
      }
    }
  }

  // ── Resto de la economía (diseño «mi-premium», «planes», «rendimiento», «referidos», «misiones», «estilo», «regalar-premium», «nexa-mensajes») ──
  const claveIdem = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const cambiaSw = (on, a, k) => `<button type="button" role="switch" aria-checked="${on}" data-a="${a}"${k ? ` data-k="${k}"` : ''} style="${BTN};position:relative;flex:none;width:52px;height:32px;border-radius:16px;padding:0;background:${on ? A : 'rgba(255,255,255,.12)'};transition:background .35s ease"><span style="position:absolute;top:4px;left:${on ? '24px' : '4px'};width:24px;height:24px;border-radius:50%;background:#F4F1EC;box-shadow:0 4px 10px rgba(0,0,0,.5);transition:left .35s cubic-bezier(.2,.8,.2,1)"></span></button>`;
  const opcionesGrid = (ops, sel, a, cols) => bloque(`<div style="display:grid;grid-template-columns:repeat(${cols || 1},minmax(0,1fr));gap:10px">${ops.map(o => { const on = o.k === sel; return `<button type="button" data-a="${a}" data-k="${esc(o.k)}" aria-pressed="${on}" class="v3-press"${o.off ? ' disabled' : ''} style="${BTN};display:flex;align-items:flex-start;gap:12px;width:100%;min-height:58px;padding:14px;border-radius:18px;text-align:left;color:#F4F1EC;opacity:${o.off ? '.5' : '1'};background:${on ? 'rgba(242,166,90,.1)' : '#0F0E13'};box-shadow:${on ? 'inset 0 0 0 1.5px ' + A : 'inset 0 0 0 1px rgba(255,255,255,.08)'}"><span style="flex:none;margin-top:2px;width:18px;height:18px;border-radius:50%;background:${on ? A : 'transparent'};box-shadow:${on ? 'none' : 'inset 0 0 0 1.5px rgba(255,255,255,.3)'}"></span><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px"><span style="display:flex;flex-wrap:wrap;align-items:center;gap:6px"><span style="font-size:15px;font-weight:600">${o.t}</span>${o.tag ? `<span style="padding:3px 7px;border-radius:999px;background:${A};color:#0B0A0C;font-size:8.5px;font-weight:700;letter-spacing:.08em">${o.tag}</span>` : ''}</span>${o.s ? `<span style="font-size:12px;line-height:1.4;color:#A39C93">${o.s}</span>` : ''}${o.p ? `<span style="font-size:13.5px;font-weight:600;color:${A}">${o.p}</span>` : ''}</span></button>`; }).join('')}</div>`);
  const checkV3 = l => bloque(`<div style="display:flex;flex-direction:column;gap:2px">${l.map(([t, ok]) => `<div style="display:flex;align-items:center;gap:12px;min-height:44px"><span style="flex:none;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${ok ? A : 'transparent'};box-shadow:${ok ? 'none' : 'inset 0 0 0 1.5px rgba(255,255,255,.25)'};color:#0B0A0C;font-size:12px;font-weight:700">${ok ? '✓' : ''}</span><span style="font-size:14px;line-height:1.4;color:${ok ? '#F4F1EC' : '#A39C93'}">${t}</span></div>`).join('')}</div>`);
  const statsV3 = l => bloque(`<div style="display:grid;grid-template-columns:repeat(${l.length},minmax(0,1fr));border-top:1px solid rgba(255,255,255,.08);border-bottom:1px solid rgba(255,255,255,.08)">${l.map(([v, k]) => `<div style="padding:12px 0;display:flex;flex-direction:column;gap:3px"><span style="font-size:17px;font-weight:600">${v}</span><span style="font-size:10.5px;color:#A39C93">${k}</span></div>`).join('')}</div>`);
  const tablaV3 = (cab, filas2, cols) => bloque(`<div style="border-radius:18px;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)"><div style="display:grid;grid-template-columns:${cols};gap:8px;padding:11px 14px;background:#121116;font-size:11px;color:#A39C93">${cab.map((c, i) => `<span${i ? ' style="text-align:right"' : ''}>${c}</span>`).join('')}</div>${filas2.map(f => `<div style="display:grid;grid-template-columns:${cols};gap:8px;padding:12px 14px;border-top:1px solid rgba(255,255,255,.07);font-size:13px;line-height:1.35">${f.map((c, i) => `<span${i ? ' style="text-align:right"' : ''}>${c}</span>`).join('')}</div>`).join('')}</div>`);
  const leadV3 = t => `<p class="v3-rise" style="margin:10px 0 0;font-size:14px;line-height:1.55;color:#A39C93;animation-delay:.1s">${t}</p>`;
  const precioPlan = p2 => `US$${String(p2.usd).replace('.', ',')} · ${lurs(p2.monedas)} Lurs`;

  // ── Colecciones (diseño «colecciones» y «coleccion-nueva»): ver, crear, editar, borrar y añadir desde la ficha ──
  async function abrirColeccion(sec, id = null, itemId = null) {
    if (sec !== 'ver' && !yo()) { g('ugPedirSesion')?.('guardar en colecciones'); return; }
    S.page = { tipo: 'col', sec, id, itemId, titulo: 'COLECCIÓN', datos: null, v: {}, sel: [] };
    ir('page', { p: 'col-' + sec });
    const pg = S.page;
    if (sec === 'ver') { const r = await jget(`/colecciones/${encodeURIComponent(id)}`, 9000); pg.datos = r.ok ? { c: r.d.coleccion } : { error: r.d.error || 'Esa colección ya no existe' }; }
    if (sec === 'editar') {
      const [m, c] = await Promise.all([jget(`/items/user/${encodeURIComponent(yo())}`, 10000), id ? jget(`/colecciones/${encodeURIComponent(id)}`, 9000) : Promise.resolve({ ok: true, d: {} })]);
      const col = c.ok ? c.d.coleccion : null;
      pg.datos = { mias: (m.ok && Array.isArray(m.d) ? m.d : []).filter(x => x.status === 'aprobado'), c: col };
      if (col) { pg.v = { 'cn-t': col.titulo || '', 'cn-d': col.descripcion || '' }; pg.sel = (col.items || []).map(x => String(x._id || x)); }
      else if (itemId) pg.sel = [String(itemId)];
    }
    if (sec === 'agregar') { const r = await jget(`/colecciones/usuario/${encodeURIComponent(yo())}`, 9000); pg.datos = { cols: r.ok ? (r.d.colecciones || []) : [] }; }
    if (S.page === pg) pintar({ sinAnim: true, mantener: true });
  }
  function coleccionPagina(pg) {
    const D2 = pg.datos;
    if (!D2) return h1V3('Tu', 'colección.') + pNota('Cargando…');
    if (D2.error) return h1V3('Colección', 'no encontrada.') + pNota(esc(D2.error));
    if (pg.sec === 'ver') {
      const c = D2.c, l = (c.items || []).map(x => items().find(i => i._id === x._id) || x), propia = c.usuario === yo();
      const t = String(c.titulo || 'Colección').split(' '), em = t.length > 1 ? t.pop() + '.' : 'colección.';
      return h1V3(esc(t.join(' ') || 'Tu'), esc(em)) + leadV3(`Colección de @${esc(c.usuario)} · ${l.length} publicaci${l.length === 1 ? 'ón' : 'ones'}${c.descripcion ? ' · ' + esc(c.descripcion) : ''}`)
        + (l.length ? pTarjetas(l) : pNota('Esta colección aún no tiene publicaciones.'))
        + botonesPub('Compartir colección', 'col-compartir', propia ? 'Editar colección' : '', propia ? 'col-editar' : '');
    }
    if (pg.sec === 'editar') {
      const v = pg.v || {}, sel = new Set(pg.sel || []);
      return h1V3(D2.c ? 'Editar' : 'Nueva', 'colección.')
        + bloque(`<div style="display:flex;flex-direction:column;gap:14px">${campoF('cn-t', 'Nombre', 'Para jugar offline', v['cn-t'] || '')}<div style="display:flex;flex-direction:column;gap:7px"><label for="cn-d" style="font-size:12.5px;font-weight:500;color:#C9C2B8">Descripción (opcional)</label><textarea id="cn-d" data-f="cn-d" rows="3" maxlength="300" placeholder="Lo que juego sin internet" style="padding:14px 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15px;line-height:1.5;resize:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)">${esc(v['cn-d'] || '')}</textarea></div></div>`)
        + pSec('Elige publicaciones', 'en orden')
        + (D2.mias.length ? bloque(`<div style="display:flex;flex-direction:column">${D2.mias.slice(0, 60).map(x => `<button type="button" data-a="col-sel" data-id="${esc(x._id)}" style="${BTN};display:flex;align-items:center;gap:12px;min-height:48px;background:none;color:#F4F1EC;text-align:left"><span style="flex:none;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;${sel.has(x._id) ? `background:${A};color:#0B0A0C` : 'box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.25)'}">${sel.has(x._id) ? '✓' : ''}</span><span style="font-size:14.5px">${esc(x.title || 'Sin título')}</span></button>`).join('')}</div>`)
          : pNota('Las colecciones agrupan tus propias publicaciones aprobadas. Cuando tengas alguna, podrás añadirla aquí.'))
        + botonesPub('Guardar colección', 'col-guardar', D2.c ? 'Borrar colección' : '', D2.c ? 'col-borrar' : '');
    }
    if (pg.sec === 'agregar') {
      return h1V3('Añadir a una', 'colección.') + leadV3('Elige dónde guardarla. Solo puedes agrupar tus propias publicaciones.')
        + pFilas([...D2.cols.map(c => { const dentro = (c.items || []).some(x => String(x._id || x) === String(pg.itemId)); return { a: 'col-toggle', data: ` data-id="${esc(c.id || c._id)}"`, label: c.titulo, sub: `${(c.items || []).length} publicaciones`, path: P.save, badge: dentro ? 'DENTRO' : '' }; }),
          { a: 'col-nueva-con', label: 'Nueva colección', sub: 'Con esta publicación dentro', path: P.plus }]);
    }
    return '';
  }
  async function coleccionAccion(a, b) {
    if (a === 'coleccion-ver') return abrirColeccion('ver', b.dataset.id);
    if (a === 'coleccion-nueva') return abrirColeccion('editar');
    const pg = S.page; if (!pg || pg.tipo !== 'col') return;
    const keep = () => { pg.v = { ...pg.v, ...leerF() }; };
    if (a === 'col-sel') { keep(); const id = b.dataset.id, i = pg.sel.indexOf(id); if (i >= 0) pg.sel.splice(i, 1); else pg.sel.push(id); refrescar(); return; }
    if (a === 'col-editar') return abrirColeccion('editar', pg.id);
    if (a === 'col-nueva-con') return abrirColeccion('editar', null, pg.itemId);
    if (a === 'col-compartir') {
      const url = `${location.origin}/public/biblioteca.html?coleccion=${encodeURIComponent(pg.id)}`;
      try { if (navigator.share) await navigator.share({ title: (pg.datos.c || {}).titulo || 'Colección en Lurveta', url }); else { await navigator.clipboard.writeText(url); toastV3('Enlace copiado'); } } catch (_) {}
      return;
    }
    if (a === 'col-guardar') {
      keep(); const v = pg.v, t = (v['cn-t'] || '').trim();
      if (t.length < 2) { toastV3('Ponle un nombre a la colección'); return; }
      const cuerpo = { titulo: t, descripcion: v['cn-d'] || '', items: pg.sel };
      if (b) b.disabled = true;
      const r = pg.datos.c ? await jenviar(`/colecciones/${encodeURIComponent(pg.datos.c.id || pg.id)}`, 'PUT', cuerpo) : await jenviar('/colecciones', 'POST', cuerpo);
      if (b) b.disabled = false;
      if (!r.ok) { toastV3(r.d.error || 'No se pudo guardar'); return; }
      toastV3('Colección guardada'); return abrirColeccion('ver', (r.d.coleccion || {}).id || pg.id);
    }
    if (a === 'col-borrar' && pg.datos.c) {
      if (typeof customConfirm === 'function' && !(await customConfirm({ title: 'Borrar colección', msg: '¿Borrar esta colección? Las publicaciones no se borran.', okText: 'Borrar', okDanger: true }))) return;
      const r = await jenviar(`/colecciones/${encodeURIComponent(pg.datos.c.id || pg.id)}`, 'DELETE');
      if (!r.ok) { toastV3(r.d.error || 'No se pudo borrar'); return; }
      toastV3('Colección borrada'); S.page = null; abrirFavoritos(); return;
    }
    if (a === 'col-toggle') {
      const c = pg.datos.cols.find(x => String(x.id || x._id) === b.dataset.id); if (!c) return;
      const dentro = (c.items || []).some(x => String(x._id || x) === String(pg.itemId));
      const r = await jenviar(`/colecciones/${encodeURIComponent(b.dataset.id)}/items`, 'POST', { itemId: pg.itemId, quitar: dentro });
      if (!r.ok) { toastV3(r.d.error || 'No se pudo actualizar'); return; }
      c.items = dentro ? (c.items || []).filter(x => String(x._id || x) !== String(pg.itemId)) : [...(c.items || []), { _id: pg.itemId }];
      toastV3(dentro ? 'Quitada de la colección' : 'Añadida a la colección'); refrescar(); return;
    }
  }
  // ── Desde la ficha: Reportar, Enlace caído, Apoyar y Compatibilidad (diseño «reportar», «enlace-caido», «apoyar», «compatibilidad») ──
  async function abrirPubAcc(sec, extra = {}) {
    const it = S.detail; if (!it) return;
    if (['reportar', 'apoyar', 'compat'].includes(sec) && !yo()) { g('ugPedirSesion')?.(sec === 'apoyar' ? 'apoyar a un creador' : sec === 'compat' ? 'contar tu experiencia' : 'reportar'); return; }
    S.page = { tipo: 'pub-acc', sec, it, titulo: { reportar: 'REPORTAR', caido: 'DESCARGA', apoyar: 'APOYAR', compat: 'COMPATIBILIDAD' }[sec], datos: null, v: {}, f: { motivo: extra.motivo || 'caido', monto: null, res: 'funciona', app: 'nativo' } };
    ir('page', { p: 'pub-' + sec });
    const pg = S.page;
    if (sec === 'apoyar') {
      const [c, s2] = await Promise.all([jget('/extras/catalogo', 9000), jget('/monedas/saldo', 9000)]);
      const montos = c.ok ? ((c.d.precios || {}).apoyo || [10, 50, 100]) : [10, 50, 100];
      pg.datos = { montos, activo: c.ok ? !!(c.d.activo || {}).apoyar : true, saldo: s2.ok ? ((s2.d.upcoins || {}).total ?? s2.d.monedas ?? null) : null };
      pg.f.monto = montos[1] || montos[0];
    }
    if (sec === 'compat') {
      const d2 = window.UGDispositivo ? await window.UGDispositivo().catch(() => null) : null;
      const gpu = d2 && d2.gpu ? d2.gpu : '';
      const r = await jget(`/items/${it._id}/compat${gpu ? '?gpu=' + encodeURIComponent(gpu) : ''}`, 9000);
      pg.datos = { disp: d2, c: r.ok ? r.d : null };
    }
    if (S.page === pg) pintar({ sinAnim: true, mantener: true });
  }
  function pubAccPagina(pg) {
    const it = pg.it, f = pg.f, D2 = pg.datos;
    if (pg.sec === 'reportar') return h1V3('Reportar', 'contenido.')
      + opcionesF([{ k: 'caido', t: 'Link caído', s: 'El enlace no funciona o está roto' }, { k: 'viejo', t: 'Contenido obsoleto', s: 'Hay una versión más nueva' }, { k: 'malware', t: 'Malware o engañoso', s: 'No es lo que dice ser' }], f.motivo, 'pa-motivo')
      + bloque(`<div style="display:flex;flex-direction:column;gap:7px"><label for="pa-det" style="font-size:12.5px;font-weight:500;color:#C9C2B8">Detalles (opcional)</label><textarea id="pa-det" data-f="pa-det" maxlength="500" rows="3" placeholder="Qué pasó" style="padding:14px 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15px;line-height:1.5;resize:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)">${esc((pg.v || {})['pa-det'] || '')}</textarea></div>`) + botonesPub('Enviar reporte', 'pa-reportar');
    if (pg.sec === 'caido') return h1V3('Enlace reportado', 'como caído.') + leadV3('Otros usuarios dicen que este enlace no funciona. ¿Quieres intentarlo de todas formas?')
      + pNota('El enlace se abre en una pestaña nueva, en un sitio ajeno a Lurveta.') + botonesPub('Intentar de todas formas', 'pa-intentar', 'Cancelar', 'volver');
    if (pg.sec === 'apoyar') {
      if (!D2) return h1V3('Apoya a', '@' + esc(it.usuario) + '.') + pNota('Cargando…');
      if (!D2.activo) return h1V3('Apoya a', '@' + esc(it.usuario) + '.') + pNota('Los apoyos están pausados por ahora.');
      const sub = ['Un gracias', 'Para el siguiente parche', 'Para que siga creando'];
      return h1V3('Apoya a', '@' + esc(it.usuario) + '.') + leadV3('Envíale Lurs. Recibe el 90 % como ganancia; Lurveta se queda con el 10 %.')
        + opcionesF(D2.montos.map((m, i) => ({ k: String(m), t: `${lurs(m)} Lurs`, s: sub[i] || '', tag: i === 1 && D2.montos.length > 2 ? 'POPULAR' : '' })), String(f.monto), 'pa-monto', D2.montos.length === 3 ? 3 : 0)
        + bloque(`<div style="display:flex;flex-direction:column;gap:7px"><label for="pa-msj" style="font-size:12.5px;font-weight:500;color:#C9C2B8">Mensaje (opcional)</label><input id="pa-msj" data-f="pa-msj" maxlength="140" value="${esc((pg.v || {})['pa-msj'] || '')}" placeholder="¡Gran trabajo!" autocomplete="off" style="height:52px;padding:0 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15.5px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)"></div>`)
        + pNota(`${D2.saldo != null ? `Tienes ${lurs(D2.saldo)} Lurs. ` : ''}Apoyar no te da derechos sobre la obra del creador.`)
        + botonesPub(`Apoyar con ${lurs(f.monto)} Lurs`, 'pa-apoyar', 'Recargar Lurs', 'recargar');
    }
    if (pg.sec === 'compat') {
      if (!D2) return h1V3('¿Funciona en', 'mi celular?') + pNota('Revisando tu equipo…');
      const c = D2.c || {}, t = c.total || { n: 0 }, tu = c.tuyo, pct = x => t.n ? Math.round(x / t.n * 100) : 0;
      const nota = tu && tu.n ? `Con un equipo parecido al tuyo (${esc(tu.chip || tu.familia || tu.nombreGama || 'tu procesador')}), ${tu.n} persona${tu.n === 1 ? '' : 's'} lo ${tu.n === 1 ? 'probó' : 'probaron'}: a ${tu.funciona} le${tu.funciona === 1 ? '' : 's'} funciona bien${tu.fps ? `, unos ${tu.fps} FPS` : ''}.`
        : t.n ? 'Aún nadie con un equipo como el tuyo lo ha reportado. Mira lo que dice la comunidad.' : 'Aún no hay reportes de la comunidad. Sé el primero en contar cómo te funciona.';
      const chip = (D2.disp && (D2.disp.chip || D2.disp.gpu)) || (tu && (tu.chip || tu.familia)) || '';
      return h1V3('¿Funciona en', 'mi celular?') + leadV3('Nexa compara tu equipo con los requisitos y con lo que reporta la comunidad.')
        + pNota(nota)
        + (t.n ? pSec('Compatibilidad real', 'reportada por la comunidad') + pBarras([['Funciona bien', `${pct(t.funciona)} %`, pct(t.funciona)], ['Con ajustes', `${pct(t.ajustes)} %`, pct(t.ajustes)], ['No funciona', `${pct(t.no)} %`, pct(t.no)]]) : '')
        + pSec('Cuenta tu experiencia')
        + bloque(`<div style="display:flex;flex-direction:column;gap:14px">${campoF('pa-chip', 'Tu procesador', 'p. ej. Snapdragon 695', chip)}</div>`)
        + pChips('pa-res', [['funciona', 'Perfecto'], ['ajustes', 'Con ajustes'], ['no', 'No funcionó']], f.res)
        + pChips('pa-app', [['nativo', 'Nativo'], ['winlator', 'Winlator'], ['emulador', 'Otro emulador']], f.app)
        + bloque(`<div style="display:flex;flex-direction:column;gap:7px"><label for="pa-nota" style="font-size:12.5px;font-weight:500;color:#C9C2B8">Ajustes que usaste (opcional)</label><textarea id="pa-nota" data-f="pa-nota" rows="3" maxlength="300" placeholder="Resolución 720p, sombras bajas" style="padding:14px 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15px;line-height:1.5;resize:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)">${esc((pg.v || {})['pa-nota'] || '')}</textarea></div>`)
        + botonesPub('Enviar reporte', 'pa-compat');
    }
    return '';
  }
  async function pubAccAccion(a, b) {
    const pg = S.page; if (!pg || pg.tipo !== 'pub-acc') return;
    const it = pg.it, keep = () => { pg.v = { ...pg.v, ...leerF() }; };
    if (a === 'pa-motivo') { pg.f.motivo = b.dataset.k; refrescar(); return; }
    if (a === 'pa-monto') { pg.f.monto = +b.dataset.k; refrescar(); return; }
    if (a === 'pa-res') { keep(); pg.f.res = b.dataset.k; refrescar(); return; }
    if (a === 'pa-app') { keep(); pg.f.app = b.dataset.k; refrescar(); return; }
    if (a === 'pa-reportar') {
      if (b) b.disabled = true; const det = (document.getElementById('pa-det') || {}).value || ''; const r = await jenviar(`/items/report/${it._id}`, 'PUT', { motivo: pg.f.motivo, detalle: det.trim().slice(0, 500) }); if (b) b.disabled = false;
      if (!r.ok) { toastV3(r.d.error || 'No se pudo enviar el reporte'); return; }
      toastV3('Reporte enviado. Gracias'); S.page = null; ir('detail'); return;
    }
    if (a === 'pa-intentar') {
      try { if (typeof marcarDescargada === 'function') marcarDescargada(it._id); } catch (_) {}
      window.open(`${API()}/descargas/${it._id}`, '_blank', 'noopener'); S.page = null; ir('detail'); return;
    }
    if (a === 'pa-apoyar') {
      const m = pg.f.monto;
      if (typeof customConfirm === 'function' && !(await customConfirm({ title: 'Apoyar al creador', msg: `¿Enviar ${lurs(m)} Lurs a @${it.usuario}? Recibe el 90 %.`, okText: 'Apoyar', okDanger: false }))) return;
      if (b) b.disabled = true; const r = await jenviar(`/items/${it._id}/apoyar`, 'POST', { monto: m, clave: claveIdem(), mensaje: String(((pg.v || {})['pa-msj']) || '').trim().slice(0, 140) }); if (b) b.disabled = false;
      if (!r.ok) { if (r.d.faltan) toastV3(`Te faltan ${lurs(r.d.faltan)} Lurs`); else toastV3(r.d.error || 'No se pudo enviar el apoyo'); return; }
      window.dispatchEvent(new Event('ug:upcoins'));
      toastV3(`¡Gracias! @${it.usuario} recibe ${lurs(Math.floor(m * 0.9))} Lurs`); S.page = null; ir('detail'); return;
    }
    if (a === 'pa-compat') {
      keep(); const v = pg.v || {}, d2 = (pg.datos || {}).disp || {};
      if (b) b.disabled = true;
      const r = await jenviar(`/items/${it._id}/compat`, 'POST', { resultado: pg.f.res, app: pg.f.app, chip: v['pa-chip'] || '', nota: v['pa-nota'] || '', dispositivo: d2 });
      if (b) b.disabled = false;
      if (!r.ok) { toastV3(r.d.error || 'No se pudo enviar'); return; }
      toastV3('Gracias, tu reporte ayuda a todos'); S.page = null; ir('detail'); return;
    }
  }
  // ── Mis blogs (Post Studio): la lista de sitios del diseño; cada sitio abre su estudio en blog.html ──
  async function abrirMisBlogs() {
    if (!yo()) { g('ugPedirSesion')?.('crear tu blog'); return; }
    S.page = { tipo: 'mis-blogs', titulo: 'MIS BLOGS', datos: null };
    ir('page', { p: 'mis-blogs' });
    const pg = S.page;
    const [bz, r] = await Promise.all([jget('/business/me', 9000), jget('/blogs/mios', 9000)]);
    pg.datos = { prof: !!(bz.ok && bz.d.modo === 'business') || esBiz(), ...(r.ok ? r.d : { error: r.d.error || 'No se pudo cargar. Inténtalo de nuevo.' }) };
    if (S.page === pg) pintar({ sinAnim: true, mantener: true });
  }
  function misBlogsPagina(pg) {
    const dt = pg.datos, h = h1V3('Tus', 'sitios.');
    const guia = pFilas([{ a: 'href', data: ' data-u="./blogs-guia.html"', label: 'Guía de Lurveta Blogs', sub: 'Todo lo que puedes hacer', path: P.doc }]);
    if (!dt) return h + leadV3('Cargando…');
    if (dt.error) return h + pNota(esc(dt.error)) + guia;
    if (!dt.prof) return h + leadV3('Tus blogs se gestionan desde la cuenta profesional.')
      + pFilas([{ a: 'business', label: 'Activar la cuenta profesional', sub: 'Gratis · cambia cuando quieras', path: P.briefcase }]) + guia;
    const l = dt.blogs || [], max = dt.maximo || 3, maxP = dt.maximoPremium || 10;
    const host = b => String(b.url || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
    return h + leadV3(`${l.length} de ${max} blog${max === 1 ? '' : 's'}${!dt.premium && maxP > max ? ` · ${maxP} con Premium` : ''}`)
      + pFilas([
        ...l.map(b => ({ a: 'href', data: ` data-u="./blog.html?sitio=${encodeURIComponent(b.id)}"`, label: b.titulo || 'Sin nombre', sub: `${host(b)} · ${nfmt(b.entradas || 0)} entrada${b.entradas === 1 ? '' : 's'}`, path: P.site, badge: b.estado === 'activo' ? 'PÚBLICO' : 'EN REVISIÓN', badgeColor: b.estado === 'activo' ? '' : '#F09A86' })),
        ...(l.length < max ? [{ a: 'href', data: ` data-u="./blog.html${l.length ? '?crear=1' : ''}"`, label: 'Crear un sitio nuevo', sub: 'Tu web en minutos', path: P.plus }] : []),
      ])
      + guia;
  }

  // ── Mis publicaciones, Gestionar, Editar y Promocionar (diseño «mis-publicaciones», «gestionar-publicacion», «editar-publicacion», «promocionar») ──
  const MP_EST = it => it.status === 'aprobado' ? (it.linkStatus === 'caido' ? ['CAÍDO', '#F09A86'] : it.linkStatus === 'revision' ? ['REVISIÓN', ''] : ['ONLINE', ''])
    : it.status === 'rechazado' ? ['RECHAZADA', '#F09A86'] : ['REVISIÓN', ''];
  const mpSub = it => it.status === 'rechazado' ? `Rechazada${it.motivoRechazo ? ': ' + String(it.motivoRechazo).slice(0, 60) : ''}`
    : it.status === 'aprobado' ? `Publicado · ${nfmt(it.descargasEfectivas || 0)} descargas` : 'En revisión';
  async function abrirMisPub(sec = 'lista', id = null) {
    if (!yo()) { g('ugPedirSesion')?.('ver tus publicaciones'); return; }
    const prev = S.page && S.page.tipo === 'mis-pub' ? S.page : null;
    S.page = { tipo: 'mis-pub', sec, id, titulo: { lista: 'MIS PUBLICACIONES', gestionar: 'GESTIONAR', editar: 'EDITAR', promocionar: 'PROMOCIONAR' }[sec], datos: prev ? prev.datos : null, tab: prev ? prev.tab : 'pub', v: {}, f: { dias: 7, nivel: 'plus' } };
    ir('page', { p: 'mis-pub-' + sec });
    if (!S.page.datos) await mpCargar(S.page);
    if (sec === 'editar') { const it = mpItem(S.page); if (it) S.page.v = { cat: it.category, t: it.title, d: it.description || '', img: it.image || '' }; }
    if (S.page && S.page.tipo === 'mis-pub') pintar({ sinAnim: true, mantener: true });
  }
  async function mpCargar(pg) {
    const [r, c] = await Promise.all([jget(`/items/user/${encodeURIComponent(yo())}`, 10000), jget(`/colecciones/usuario/${encodeURIComponent(yo())}`, 9000)]);
    pg.datos = { items: r.ok && Array.isArray(r.d) ? r.d : [], colecciones: c.ok ? (c.d.colecciones || c.d || []) : [], error: r.ok ? '' : 'No se pudieron cargar tus publicaciones' };
  }
  const mpItem = pg => ((pg.datos && pg.datos.items) || []).find(x => x._id === pg.id);
  // Solo alojamiento: el archivo no se cambia por enlace. Una publicación antigua con enlace externo solo puede eliminarse.
  const mpNotaArchivo = it => String(it.link || '').startsWith('lurveta:')
    ? pNota('Tu archivo está alojado en Lurveta y lo analiza el antivirus. Para cambiar el archivo, elimina la publicación y vuelve a publicarla.')
    : pNotaT('Esta publicación usa un enlace externo y Lurveta ya no los acepta. Elimínala y vuelve a publicarla subiendo el archivo.', 'warn');
  const mpBotonEliminar = () => bloque(`<button type="button" class="v3-press" data-a="mp-eliminar" style="${BTN};width:100%;height:50px;border-radius:16px;background:rgba(240,154,134,.08);color:#F09A86;font-size:14.5px;font-weight:500;box-shadow:inset 0 0 0 1px rgba(240,154,134,.3)">Eliminar publicación</button>`);
  function misPubPagina(pg) {
    const D2 = pg.datos;
    if (!D2) return h1V3('Lo que', 'compartes.') + pNota('Cargando…');
    if (D2.error) return h1V3('Lo que', 'compartes.') + pNota(esc(D2.error));
    if (pg.sec === 'lista') {
      const tab = pg.tab || 'pub', esVid = x => x.category === 'Video';
      const lista = tab === 'vid' ? D2.items.filter(esVid) : tab === 'rep' ? D2.items.filter(x => (x.reportes || 0) > 0) : D2.items.filter(x => !esVid(x));
      let cuerpo;
      if (tab === 'col') cuerpo = (Array.isArray(D2.colecciones) && D2.colecciones.length) ? pFilas(D2.colecciones.map(c2 => ({ a: 'mi-perfil', label: c2.nombre || c2.titulo || 'Colección', sub: `${(c2.items || c2.juegos || []).length} publicaciones`, path: P.save }))) : pNota('Aún no tienes colecciones.');
      else if (tab === 'ret') cuerpo = pFilas([{ a: 'retirar', label: 'Retirar mis ganancias', sub: 'Requisitos, saldo y método de cobro', path: P.coin }, { a: 'pg', data: ' data-p="movimientos"', label: 'Todos los movimientos', sub: 'Recargas, compras, ventas y retiros', path: P.chart }]);
      else cuerpo = lista.length ? pFilas(lista.slice(0, 60).map(x => { const [b2, c2] = MP_EST(x); return { a: 'mp-ir', data: ` data-k="${x.status === 'rechazado' ? 'editar' : 'gestionar'}" data-id="${esc(x._id)}"`, label: x.title || 'Sin título', sub: tab === 'rep' ? `${x.reportes} reporte${x.reportes === 1 ? '' : 's'}` : mpSub(x), path: x.status === 'aprobado' ? 'M4.5 12.5l4.5 4.5 10.5-10.5' : x.status === 'rechazado' ? 'M6 6l12 12M18 6L6 18' : 'M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM12 7.5V12l3 2', color: x.status === 'rechazado' ? '#F09A86' : '', badge: b2, badgeColor: c2 }; }))
        : pNota(tab === 'rep' ? 'Sin reportes activos. ¡Excelente!' : tab === 'vid' ? 'Aún no subiste videos.' : 'Aún no tienes publicaciones.');
      const rep = D2.items.filter(x => (x.reportes || 0) > 0).length;
      return h1V3('Lo que', 'compartes.') + pChips('mp-tab', [['pub', 'Publicaciones'], ['vid', 'Videos'], ['col', 'Colecciones'], ['rep', 'Reportes'], ['ret', 'Retiros']], tab) + cuerpo
        + (tab === 'pub' || tab === 'vid' ? botonesPub(tab === 'vid' ? 'Subir video' : 'Crear publicación', tab === 'vid' ? 'subir-video' : 'publicar') : '')
        + (tab === 'pub' && !rep ? pNota('Sin reportes activos. ¡Excelente!') : '');
    }
    const it = mpItem(pg); if (!it) return h1V3('No', 'encontrada.') + pNota('Esta publicación ya no está en tu cuenta.');
    if (pg.sec === 'gestionar') {
      const m = it.nexusMentor, pend = ['pendiente', 'pending'].includes(it.status);
      const est = it.status === 'aprobado' ? 'publicada.' : it.status === 'rechazado' ? 'rechazada.' : 'en revisión.';
      const promo = it.destacadoHasta && new Date(it.destacadoHasta) > new Date();
      return h1V3(esc(it.title || 'Tu publicación'), est)
        + (m && (m.analisis || (m.mejoras || []).length) ? pNotaT(`Consejo de Nexa${m.puntuacion != null ? ` · ${String(Number(m.puntuacion).toFixed(1)).replace('.', ',')} de 10` : ''}. ${esc(String((m.mejoras || [])[0] || m.analisis || '').slice(0, 220))}`, 'nexa') : '')
        + pFilas([
          ...(pend ? [{ a: it.prioridadDesde ? 'mp-nada' : 'mp-prioridad', label: 'Revisión prioritaria', sub: it.prioridadDesde ? 'Activada: la revisamos primero' : 'Lurs · se devuelven si no se revisa en 24 h', path: 'M13 3L5 13.5h6L10 21l8-10.5h-6z', badge: it.prioridadDesde ? 'ACTIVA' : '' }] : []),
          ...(it.status === 'aprobado' ? [{ a: 'mp-ir', data: ` data-k="promocionar" data-id="${esc(it._id)}"`, label: 'Promocionar', sub: promo ? `Promocionada hasta el ${fechaCorta(it.destacadoHasta)}` : 'Más gente la verá en Inicio y en Nexa', path: P.chart, badge: promo ? 'ACTIVA' : '' }] : []),
          { a: 'mp-ir', data: ` data-k="editar" data-id="${esc(it._id)}"`, label: 'Editar', sub: 'Cambia el título, la descripción, la categoría o la portada', path: P.edit },
          ...(it.status === 'aprobado' ? [{ a: 'abrir', data: ` data-id="${esc(it._id)}"`, label: 'Ver ficha', sub: 'Así la ven los demás', path: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 100 6 3 3 0 000-6z' }] : []),
          { a: 'mp-eliminar', label: 'Eliminar', sub: 'No se puede deshacer', path: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13', color: '#F09A86' },
        ]);
    }
    if (pg.sec === 'editar') {
      const v = pg.v || {}, cats = [['Juego', 'Juego'], ['Mod', 'Mod'], ['Apps', 'App'], ['Software', 'Software'], ['Ajustes', 'Herramienta'], ['Optimizacion', 'Optimización']];
      return h1V3('Editar', 'publicación.')
        + (it.status === 'rechazado' ? pNotaT(`Rechazada${it.motivoRechazo ? ': ' + esc(String(it.motivoRechazo).slice(0, 160)) : ''}. Corrígela y guarda.`, 'warn') : '')
        + (it.category === 'Video' ? '' : pChips('mp-cat', cats, v.cat))
        + (it.category === 'Video' ? '' : mpNotaArchivo(it))
        + bloque(`<div style="display:flex;flex-direction:column;gap:14px">${campoF('mp-t', 'Título', '', v.t || '')}<div style="display:flex;flex-direction:column;gap:7px"><label for="mp-d" style="font-size:12.5px;font-weight:500;color:#C9C2B8">Descripción</label><textarea id="mp-d" data-f="mp-d" rows="4" maxlength="1000" style="padding:14px 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15px;line-height:1.5;resize:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)">${esc(v.d || '')}</textarea><span style="font-size:12px;color:#8F887F">${(v.d || '').length} de 1.000</span></div></div>`)
        + bloque(`<button type="button" data-a="mp-portada" style="${BTN};position:relative;overflow:hidden;width:100%;min-height:110px;border-radius:20px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.02);color:#E8E2D9;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.14);outline:1.5px dashed rgba(242,166,90,.35);outline-offset:-8px">${v.img ? `<img src="${esc(img(v.img, 'c_fill,g_auto,w_800,h_450,q_auto,f_auto'))}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.55">` : ''}<span style="position:relative;font-size:14px;font-weight:500">Portada · toca para cambiarla</span></button>`)
        + (pg.nexa ? pNotaT(pg.nexa, 'nexa') : '')
        + botonesPub('Guardar cambios', 'mp-guardar', '✦ Revisar con Nexa', 'mp-nexa')
        + mpBotonEliminar();
    }
    if (pg.sec === 'promocionar') {
      const R = window.UGRank;
      if (!R) return h1V3('Más gente', 'lo verá.') + pNota('No se pudo cargar la promoción. Vuelve a intentarlo.');
      const f = pg.f, precio = n => R.precioPromo(f.dias, n);
      return h1V3('Más gente', 'lo verá.') + leadV3('Nexa la mostrará con más fuerza en Inicio y en sus respuestas.')
        + pSec('Duración') + pChips('mp-dias', R.PROMO_DIAS.map(d2 => [String(d2), `${d2} día${d2 > 1 ? 's' : ''}`]), String(f.dias))
        + pSec('Inversión') + opcionesF(R.PROMO_NIVELES.map(x => ({ k: x.id, t: x.nombre, s: `Peso ${Math.round(x.peso * 100)} % de su posición${x.id === 'plus' ? ' · recomendado' : ''} · ${lurs(precio(x.id))} Lurs` })), f.nivel, 'mp-nivel')
        + `<div id="v3-pago-promo" class="v3-pago"></div>`
        + botonesPub(`Continuar · ${lurs(precio(f.nivel))} Lurs · ${f.dias} día${f.dias > 1 ? 's' : ''}`, 'mp-pagar');
    }
    return '';
  }
  async function misPubAccion(a, b) {
    const pg = S.page;
    if (a === 'mis-pub') return abrirMisPub('lista');
    if (!pg || pg.tipo !== 'mis-pub') return;
    const it = mpItem(pg);
    if (a === 'mp-tab') { pg.tab = b.dataset.k; refrescar(); return; }
    if (a === 'mp-ir') return abrirMisPub(b.dataset.k, b.dataset.id);
    if (a === 'mp-cat') { pg.v = { ...pg.v, ...mpLeer(), cat: b.dataset.k }; refrescar(); return; }
    if (a === 'mp-dias') { pg.f.dias = +b.dataset.k; refrescar(); return; }
    if (a === 'mp-nivel') { pg.f.nivel = b.dataset.k; refrescar(); return; }
    if (a === 'mp-portada') {
      pg.v = { ...pg.v, ...mpLeer() };
      try { const url = await g('pfImageUpload')?.({ aspect: 16 / 9, folder: 'portadas' }); if (url) { pg.v.img = url; refrescar(); } } catch (_) { toastV3('No se pudo subir la imagen'); }
      return;
    }
    if (a === 'mp-nexa' && it) {
      const v = { ...pg.v, ...mpLeer() }; pg.v = v; if (b) b.disabled = true;
      const r = await jenviar('/items/precheck', 'POST', { title: v.t, link: it.link, description: v.d, image: v.img, category: v.cat, editId: it._id });
      if (b) b.disabled = false;
      pg.nexa = r.ok ? (r.d.listo ? 'Nexa revisó los cambios: todo en orden.' : `Nexa encontró ${r.d.problemas} cosa${r.d.problemas === 1 ? '' : 's'} por corregir: ${esc(((r.d.hechos || []).find(h => h.tipo === 'bad') || {}).texto || 'revisa el enlace y el texto')}`) : esc(r.d.error || 'No se pudo revisar ahora');
      refrescar(); return;
    }
    if (a === 'mp-guardar' && it) {
      const v = { ...pg.v, ...mpLeer() }; pg.v = v;
      if (!(v.t || '').trim()) { toastV3('Escribe el título'); return; }
      const cuerpo = { title: v.t.trim(), description: v.d || '', ...(it.category === 'Video' ? {} : { category: v.cat }), ...(v.img ? { image: v.img } : {}) };
      if (b) b.disabled = true; const r = await jenviar(`/items/${it._id}`, 'PUT', cuerpo); if (b) b.disabled = false;
      if (!r.ok) { toastV3(r.d.error || 'No se pudieron guardar los cambios'); return; }
      toastV3('Cambios guardados');
      pg.datos = null; await mpCargar(pg); abrirMisPub('gestionar', it._id); return;
    }
    if (a === 'mp-prioridad' && it) {
      if (typeof customConfirm === 'function' && !(await customConfirm({ title: 'Revisión prioritaria', msg: `¿Pagar con Lurs para que revisemos «${it.title}» primero? Si no se revisa en 24 horas, te devolvemos los Lurs.`, okText: 'Pagar con Lurs', okDanger: false }))) return;
      const r = await jenviar(`/items/${it._id}/prioridad`, 'POST', { clave: claveIdem() });
      if (!r.ok) { toastV3(r.d.error || 'No se pudo activar'); return; }
      toastV3('Revisión prioritaria activada'); window.dispatchEvent(new Event('ug:upcoins')); pg.datos = null; await mpCargar(pg); refrescar(); return;
    }
    if (a === 'mp-eliminar' && it) {
      if (typeof customConfirm === 'function' && !(await customConfirm({ title: 'Eliminar publicación', msg: `¿Eliminar «${it.title}»? No se puede deshacer.`, okText: 'Eliminar', okDanger: true }))) return;
      const r = await jenviar(`/items/${it._id}`, 'DELETE');
      if (!r.ok) { toastV3(r.d.error || 'No se pudo eliminar'); return; }
      // Fuera del catálogo y del historial: Atrás no vuelve a la publicación borrada
      DETS.delete(it._id); try { const l = items(), i = l.findIndex(x => x._id === it._id); if (i >= 0) l.splice(i, 1); } catch (_) {}
      if (S.detail && S.detail._id === it._id) S.detail = null;
      toastV3('Publicación eliminada'); pg.datos = null; await mpCargar(pg); reemplazarProx = true; abrirMisPub('lista'); return;
    }
    if (a === 'mp-pagar' && it) {
      const R = window.UGRank, f = pg.f; if (!R) return;
      const el = marco.querySelector('#v3-pago-promo'); if (!el) return;
      if (b) b.hidden = true;
      try { if (typeof ugPagosListo === 'function') await ugPagosListo(); await window.UGPagos.pagar(el, { producto: `impulso:${it._id}:${f.dias}:${f.nivel}`, alExito: () => setTimeout(async () => { toastV3('Promoción activada'); window.dispatchEvent(new Event('ug:upcoins')); pg.datos = null; await mpCargar(pg); abrirMisPub('gestionar', it._id); }, 600) }); }
      catch (_) { if (b) b.hidden = false; toastV3('No se pudo cargar el pago'); }
    }
  }
  const mpLeer = () => { const f = leerF(); return { ...(f['mp-t'] !== undefined ? { t: f['mp-t'] } : {}), ...(f['mp-d'] !== undefined ? { d: f['mp-d'] } : {}) }; };
  // ── Descubrir: Ayuda, Avisos en tu móvil e Instalar (diseño «ayuda», «avisos-movil», «instalar-app») ──
  async function abrirDesc(tipo) {
    if (tipo === 'avisos-movil' && !yo()) { g('ugPedirSesion')?.('activar los avisos'); return; }
    S.page = { tipo, titulo: { ayuda: 'AYUDA', 'avisos-movil': 'AVISOS', 'instalar-app': 'APP' }[tipo], datos: null, v: {} };
    ir('page', { p: tipo });
    if (tipo === 'avisos-movil') {
      const pg = S.page, r = await jget('/push/prefs', 9000);
      pg.datos = r.ok ? { prefs: r.d.prefs || {}, dispositivos: r.d.dispositivos || 0 } : { prefs: {}, dispositivos: 0 };
      if (S.page === pg) pintar({ sinAnim: true, mantener: true });
    }
  }
  const pushActivo = () => { try { return 'Notification' in window && Notification.permission === 'granted' && localStorage.getItem('ugn_push_on') === '1'; } catch (_) { return false; } };
  function descPagina(pg) {
    if (pg.tipo === 'ayuda') {
      let hecho = {}; try { hecho = JSON.parse(localStorage.getItem('ug_guia') || '{}') || {}; } catch (_) {}
      const pasos = yo()
        ? [['explorar', 'Explora el catálogo'], ['abrir', 'Abre una publicación'], ['cuenta', 'Crea tu cuenta gratis'], ['email', 'Verifica tu email'], ['favorito', 'Guarda un favorito'], ['seguir', 'Sigue a un creador'], ['nexus', 'Pregúntale algo a Nexa'], ['upcoins', 'Conoce tus Lurs'], ['publicar', 'Publica tu primer contenido']]
        : [['explorar', 'Explora el catálogo'], ['abrir', 'Abre una publicación'], ['cuenta', 'Crea tu cuenta gratis']];
      const ok = pasos.map(([k, t]) => [t, !!hecho[k] || (k === 'cuenta' && !!yo())]), n = ok.filter(x => x[1]).length;
      return h1V3('¿En qué te', 'ayudo?')
        + bloque(`<form data-f="ayuda" style="display:flex;flex-direction:column;gap:7px"><label for="ay-q" style="font-size:12.5px;font-weight:500;color:#C9C2B8">Buscar en la ayuda</label><input id="ay-q" name="q" type="search" placeholder="referidos, retiros, publicar…" enterkeyhint="search" autocomplete="off" style="height:52px;padding:0 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4EFE8;font:inherit;font-size:15.5px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.09)"></form>`)
        + pSec('Guía de inicio', `${n} de ${ok.length}`) + pBarras([[`${n} de ${ok.length} pasos`, '', Math.round(n / ok.length * 100)]]) + checkV3(ok)
        + pFilas([
          { a: 'pronto', data: ' data-x="El recorrido guiado"', label: 'Recorrido guiado', sub: 'Busca, filtra, abre y navega', path: P.compass, badge: 'PRÓXIMAMENTE' },
          { a: 'ir', data: ' data-s="nexa"', label: 'Pregúntale a Nexa', sub: 'Resuelve dudas al instante', path: P.spark || P.star },
          { a: 'href', data: ' data-u="mailto:mr.m0onster@protonmail.com?subject=Ayuda%20con%20Lurveta"', label: 'Escribir a soporte', sub: 'Te respondemos por correo', path: P.chat },
          ...(window.UpGamesPWA && !matchMedia('(display-mode: standalone)').matches ? [{ a: 'desc', data: ' data-k="instalar-app"', label: 'Instalar Lurveta', sub: 'Ábrelo desde tu pantalla de inicio', path: P.device }] : []),
        ]);
    }
    if (pg.tipo === 'instalar-app') {
      const ya = matchMedia('(display-mode: standalone)').matches;
      return h1V3('Instala', 'Lurveta.') + leadV3('Ábrelo desde tu pantalla de inicio, a pantalla completa y más rápido.')
        + (ya ? pNota('Ya tienes Lurveta instalada en este dispositivo.') : botonesPub('Instalar', 'instalar', 'Ahora no', 'volver'))
        + pNota('Cuando haya una versión nueva verás «Hay una nueva versión de Lurveta disponible» con Actualizar o Después.')
        + (/iphone|ipad/i.test(navigator.userAgent) ? pNota('En iPhone: abre Lurveta en Safari, toca Compartir y luego «Añadir a pantalla de inicio».') : '');
    }
    if (pg.tipo === 'avisos-movil') {
      const D2 = pg.datos || { prefs: {} }, on = pushActivo(), pr = D2.prefs || {};
      const fila = (k, t) => `<div style="display:flex;align-items:center;gap:14px;min-height:58px;border-bottom:1px solid rgba(255,255,255,.07)"><span style="flex:1;font-size:15px">${t}</span>${cambiaSw(pr[k] !== false, 'av-pref', k)}</div>`;
      return h1V3('Avisos en', 'tu móvil.') + leadV3('Entérate cuando tus creadores publiquen, aunque no tengas Lurveta abierto.')
        + (on ? '' : botonesPub('Activar avisos en este dispositivo', 'av-activar'))
        + bloque(`<div style="display:flex;flex-direction:column">${fila('publicaciones', 'Publicaciones de quienes sigues')}${fila('mensajes', 'Mensajes y menciones')}${fila('social', 'Social: seguidores y comentarios')}${fila('anuncios', 'Anuncios de Lurveta')}</div>`)
        + pNota('Los avisos sobre la revisión de tus publicaciones y la seguridad de tu cuenta siempre se envían.')
        + (on ? botonesPub('Enviar aviso de prueba', 'av-prueba', 'Desactivar en este dispositivo', 'av-desactivar') : '')
        + pNota('En iPhone primero añade Lurveta a tu pantalla de inicio desde Safari.');
    }
    return '';
  }
  async function descAccion(a, b) {
    const pg = S.page;
    if (a === 'desc') return abrirDesc(b.dataset.k);
    if (a === 'av-pref' && pg && pg.datos) {
      const k = b.dataset.k, v = pg.datos.prefs[k] === false; pg.datos.prefs[k] = v; refrescar();
      const r = await jenviar('/push/prefs', 'PUT', { [k]: v });
      if (!r.ok) { pg.datos.prefs[k] = !v; refrescar(); toastV3('No se pudo guardar'); } else toastV3('Preferencia guardada');
      return;
    }
    if (a === 'av-activar') { if (typeof ugnSuscribir === 'function') { await ugnSuscribir(false); } refrescar(); return; }
    if (a === 'av-desactivar') { if (typeof ugnDesuscribir === 'function') { await ugnDesuscribir(); } refrescar(); return; }
    if (a === 'av-prueba') { const r = await jenviar('/push/prueba', 'POST', {}); toastV3(r.ok && r.d.enviados ? 'Aviso de prueba enviado' : 'No hay dispositivos con avisos activos'); return; }
  }
  async function abrirEco2(tipo) {
    if (!yo()) { g('ugPedirSesion')?.('ver tus planes'); return; }
    if (tipo === 'estilo') { ir('economy'); return; }   // la tienda de estilo del perfil se retiró (Jhonatan, 20 dic 2026)
    const prev = S.page && S.page.tipo === tipo ? S.page : null;
    S.page = { tipo, titulo: { 'mi-premium': 'MI PLAN', planes: 'PLANES', rendimiento: 'CREADOR', referidos: 'REFERIDOS', misiones: 'MISIONES', 'regalar-premium': 'REGALAR', 'nexa-mensajes': 'NEXA' }[tipo], datos: null, v: {}, f: prev ? prev.f : {}, paso: 0 };
    if (prev) pintar({ sinAnim: true, mantener: true }); else ir('page', { p: tipo });
    await eco2Cargar(S.page);
    if (S.page && S.page.tipo === tipo) pintar({ sinAnim: true, mantener: true });
  }
  async function eco2Cargar(pg) {
    const f = pg.f || {};
    if (pg.tipo === 'mi-premium') { const [m, c] = await Promise.all([jget('/tienda/mi-plan', 9000), jget('/nexus/cuota', 9000)]); pg.datos = m.ok ? { ...m.d, cuota: c.ok ? c.d : null } : { error: 'No se pudo cargar tu plan' }; return; }
    if (pg.tipo === 'planes' || pg.tipo === 'regalar-premium') { const [c, sal] = await Promise.all([jget('/tienda/catalogo', 9000), jget('/monedas/saldo', 9000)]); pg.datos = c.ok ? { planes: (c.d.planes || []).filter(x => x.usd), beneficios: c.d.beneficios || null, nexa: c.d.nexaPremium || null, est: sal.ok ? sal.d : null } : { error: 'No se pudo cargar la tienda' }; if (pg.datos.planes && !f.plan) { const r2 = pg.datos.planes.find(x => x.dias === 30) || pg.datos.planes[0]; pg.f = { ...f, plan: r2 && r2.id }; } return; }
    if (pg.tipo === 'rendimiento') { const [st, pf] = await Promise.all([jget(`/economia/mis-estadisticas?dias=${f.dias || 30}`, 10000), jget(`/usuarios/perfil-publico/${encodeURIComponent(yo())}`, 9000)]); pg.datos = st.ok ? { ...st.d, seguidores: pf.ok ? pf.d.usuario?.seguidores || 0 : 0 } : { error: 'No se pudieron cargar tus estadísticas' }; return; }
    if (pg.tipo === 'referidos') { const r = await jget('/referidos/mio', 9000); pg.datos = r.ok ? r.d : { error: 'No se pudo cargar' }; return; }
    if (pg.tipo === 'misiones') { const r = await jget('/misiones', 9000); pg.datos = r.ok ? r.d : { error: r.d.error || 'No se pudieron cargar' }; return; }
    if (pg.tipo === 'nexa-mensajes') { const r = await jget('/nexus/cuota', 9000); pg.datos = r.ok ? r.d : { error: 'No se pudo cargar' }; return; }
  }
  function eco2Pagina(pg) {
    const D2 = pg.datos, f = pg.f || {};
    const cab = { 'mi-premium': ['Premium', 'activo.'], planes: ['Elige tu', 'plan.'], rendimiento: ['Tu', 'rendimiento.'], referidos: ['Invita y', 'ganan los dos.'], misiones: ['Misiones de', 'la semana.'], 'regalar-premium': ['Regala', 'Premium.'], 'nexa-mensajes': ['Tu uso', 'de Nexa.'] }[pg.tipo];
    let h = h1V3(cab[0], cab[1]);
    if (!D2) return h + pNota('Cargando…');
    if (D2.error) return h + pNota(esc(D2.error));
    if (pg.tipo === 'mi-premium') {
      const pl = D2.plan;
      if (!pl) return h1V3('Sin', 'Premium.') + leadV3(D2.vencido ? `Tu ${esc(D2.vencido.nombre)} venció el ${fechaCorta(D2.vencido.hasta)}.` : 'Ahora usas Lurveta gratis.') + botonesPub('Ver planes', 'eco2-planes');
      const c = D2.cuota || {}, lim = (c.premiumLimites || [])[0];
      h += leadV3(`Vence el ${fechaCorta(pl.hasta)} · ${pl.diasRestantes === 1 ? 'queda 1 día' : `quedan ${pl.diasRestantes} días`}`);
      return h + kpisV3([c.uso ? ['Tu uso de Nexa', `${c.uso.queda} %`, `te queda · se renueva ${new Date(c.uso.primero.reinicio).toLocaleString('es-CO', { ...(c.uso.primero.id === 'semana' ? { weekday: 'long' } : {}), hour: 'numeric', minute: '2-digit' })}`, 1] : ['Mensajes Nexa', lim ? `${lim.usados ?? 0} / ${lim.max ?? lim.limite}` : '—', lim && lim.reinicio ? `se reinicia ${new Date(lim.reinicio).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })}` : '', 1], ['Academy', D2.academy && D2.academy.activo ? 'Incluida' : 'No incluida', D2.academy && D2.academy.activo ? 'Lurveta Academy' : 'Solo en los planes que la traen']])
        + bloque(`<div style="display:flex;align-items:center;gap:14px;min-height:60px"><span style="flex:1;font-size:15px">Avisarme 2 días antes de que venza</span>${cambiaSw(!!D2.recordatorio, 'mp-rec')}</div>`)
        + botonesPub(pl.dias ? `Renovar (+${pl.dias} días)` : 'Renovar', 'eco2-planes', 'Cambiar de plan', 'eco2-planes');
    }
    if (pg.tipo === 'planes') {
      h += leadV3('Todos son prepago: no hay cobros automáticos. Renovar suma días.');
      const sel = D2.planes.find(x => x.id === f.plan);
      const L3 = ['Elegir', 'Pagar', 'Listo'];
      if (pg.paso === 2) return h1V3('¡Plan', 'activo!') + pasos3(2, L3) + bloque(`<div style="padding:34px 22px;border-radius:24px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07);display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px"><span style="${SERIF};font-size:30px;line-height:1">${esc(sel ? sel.nombre : 'Premium')} activado</span><span style="font-size:14px;color:#A39C93">El comprobante queda en Movimientos.</span><button type="button" class="v3-press" data-a="ir" data-s="economy" style="${BTN};margin-top:6px;height:46px;padding:0 20px;border-radius:23px;background:${A};color:#0B0A0C;font-weight:600;font-size:14px">¡Genial!</button></div>`);
      if (pg.paso === 1) return h1V3('Elige cómo', 'pagar.') + pasos3(1, L3) + bloque(`<div id="v3-pago-plan" class="v3-pago" data-m="tarjeta"></div>`) + pNota('Pago único · sin renovación automática · retracto en 5 días hábiles si no lo usaste.') + bloque(`<button type="button" class="v3-press" data-a="pl-atras" style="${BTN};width:100%;height:50px;border-radius:18px;background:transparent;color:#F4F1EC;font-size:14.5px;font-weight:500;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)">Cambiar de plan</button>`);
      const sub = p2 => [p2.academy ? 'Incluye Academy' : 'sin Academy', p2.gb ? `${p2.gb} GB` : '', p2.monedasRegalo ? `+${lurs(p2.monedasRegalo)} Lurs pagando con dinero` : ''].filter(Boolean).join(' · ');
      return h + pasos3(0, L3)
        + opcionesGrid(D2.planes.map(p2 => ({ k: p2.id, t: esc(p2.nombre), s: sub(p2), p: precioPlan(p2), tag: p2.dias === 30 && !p2.avanzado ? 'RECOMENDADO' : '' })), f.plan, 'pl-sel')
        + pSec('Qué incluye') + tablaV3(['', 'Gratis', 'Premium'], [['Nexa', D2.nexa && D2.nexa.bolsa ? 'Se renueva cada 3 horas' : '10 al día', D2.nexa && D2.nexa.bolsa ? 'El doble cada 3 horas. Con Avanzado, 6 veces' : D2.nexa && D2.nexa.corto ? esc(D2.nexa.corto) : '50 cada 3 h'], ...(D2.nexa && D2.nexa.crea ? [['Crear con Nexa', 'No', esc(D2.nexa.crea[0].toUpperCase() + D2.nexa.crea.slice(1))]] : []), ['Academy', 'Lo gratis', 'Según el plan'], ['Visibilidad', 'Normal', 'Más alta']], 'minmax(0,1.4fr) repeat(2,minmax(0,1fr))')
        + pNota('Pagar con Lurs no da regalo. Tienes 5 días hábiles para retractarte si no lo usaste.')
        + botonesPub('Continuar al pago', 'pl-pagar');
    }
    if (pg.tipo === 'rendimiento') {
      const t = D2.totales || {}, pubs = D2.publicaciones || [], generan = pubs.filter(x => x.gananciaUsd > 0).length;
      const serie = D2.serie || [], vals = serie.map(x => typeof x === 'number' ? x : (x.d || x.descargas || 0)), max = Math.max(1, ...vals);
      const etq = serie.map((x, i) => typeof x === 'object' && x.dia ? x.dia : (D2.desde ? fechaCorta(new Date(new Date(D2.desde).getTime() + i * 864e5)) : String(i + 1)));
      const pasos = vals.length > 7 ? vals.map((v, i) => [i, v]).filter(([i]) => i % Math.ceil(vals.length / 7) === 0).slice(-7) : vals.map((v, i) => [i, v]);
      const desc = t.descargas || 0;
      return h + pChips('rd-dias', [['7', '7D'], ['30', '30D'], ['90', '90D']], String(D2.dias || 30))
        + kpisV3([['Descargas efectivas', nfmt(desc), '', 1], ['Ganado', `${lurs(Math.round((t.gananciaUsd || 0) / 0.02))} Lurs`, 'ventas y apoyos'], ['Publicaciones', nfmt(pubs.length), `${generan} que generan`], ['Seguidores', nfmt(D2.seguidores || 0), '']])
        + pSec('Descargas por día') + (desc ? pBarras(pasos.map(([i, v]) => [esc(etq[i] || ''), nfmt(v), Math.round(v / max * 100)])) : pNota('Sin descargas en este periodo.'))
        + pSec('Hitos') + checkV3([['Primer Lur ganado', (t.gananciaUsd || 0) > 0], ['100 descargas', desc >= 100], ['1.000 descargas', desc >= 1000], ['5.000 descargas', desc >= 5000], ['10 publicaciones que generan', generan >= 10]])
        + pNota('Las cifras son de los últimos ' + (D2.dias || 30) + ' días.');
    }
    if (pg.tipo === 'referidos') {
      if (!D2.activo) return h + pNota('Los referidos no están activos ahora.');
      const link = `https://lurveta.com/?ref=${encodeURIComponent(D2.codigo)}`, rc = D2.recompensa || {};
      return h + leadV3(`Tú recibes ${rc.invitador} Lurs y tu amigo ${rc.invitado} cuando verifique su correo. Hasta ${D2.topeMes} al mes.`)
        + bloque(`<div style="display:flex;flex-direction:column;gap:7px"><label for="rf-link" style="font-size:12.5px;font-weight:500;color:#C9C2B8">Tu enlace</label><input id="rf-link" readonly value="${esc(link)}" style="height:52px;padding:0 16px;border:0;outline:0;border-radius:16px;background:#111015;color:#F4F1EC;font:inherit;font-size:15px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)"></div>`)
        + botonesPub('Copiar enlace', 'rf-copiar', 'Compartir por WhatsApp', 'rf-wa')
        + statsV3([[nfmt(D2.total || 0), 'Invitados'], [nfmt(D2.pagados || 0), 'Verificados'], [nfmt(D2.ganadoUC || 0), 'Lurs ganados']])
        + pNota('Son Lurs de regalo: se usan en Lurveta y no se retiran. Cuentas falsas o la misma red anulan las recompensas.');
    }
    if (pg.tipo === 'misiones') {
      h += leadV3('Se reinician cada lunes. Los Lurs de misiones son de regalo y no se retiran.');
      if (!D2.activo || !(D2.misiones || []).length) return h + pNota('No hay misiones activas esta semana.');
      const ic = { comentar: P.chat, favorito: P.heart, seguir: P.user, directo: P.live, apoyar: P.coin, regalo: 'M4 11h16v9H4zM12 11v9M3 7.5h18V11H3zM12 7.5c-1-3-5-3-5-1s3 1 5 1zm0 0c1-3 5-3 5-1s-3 1-5 1z' };
      return h + pFilas(D2.misiones.map(m => ({ a: m.completa && !m.reclamada ? 'mis-reclamar' : 'bz-noop', data: ` data-id="${esc(m.id)}"`, label: (m.titulo), sub: m.reclamada ? 'Reclamada' : `${m.completa ? 'Completada' : `${m.progreso} de ${m.objetivo}`} · ${[m.uc ? `${m.uc} Lurs` : '', m.insignia ? `Insignia ${esc(m.insignia.nombre)}` : ''].filter(Boolean).join(' + ')}`, path: ic[m.tipo] || P.star, badge: m.completa && !m.reclamada ? 'RECLAMAR' : '' })));
    }
    if (pg.tipo === 'regalar-premium') {
      const pls = D2.planes.filter(x => x.monedas);
      return h + bloque(campoF('rg-u', 'Para', '@usuario', (pg.v || {})['rg-u'] || ''))
        + opcionesGrid(pls.map(p2 => ({ k: p2.id, t: esc(p2.nombre.replace(/^Premium\s*·?\s*/i, '')), p: `${lurs(p2.monedas)} Lurs`, tag: p2.academy ? 'CON ACADEMY' : '' })), f.plan, 'rg-sel', 2)
        + botonesPub(`Regalar con ${lurs((pls.find(x => x.id === f.plan) || {}).monedas || 0)} Lurs`, 'rg-regalar')
        + pNota('Se paga con tus Lurs y la otra persona recibe Premium al instante. Si ya tenía Premium, se le suman los días.');
    }
    if (pg.tipo === 'nexa-mensajes') {
      const L = D2.lurs || {};
      return h + (D2.uso ? kpisV3(D2.uso.limites.map((l, i) => [i ? 'Esta semana' : 'Estas 3 horas', `${l.queda} %`, `te queda · se renueva ${new Date(l.reinicio).toLocaleString('es-CO', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`, !i])) : kpisV3([['Gratis', String(D2.gratisDia || 10), 'mensajes al día'], ['Premium', '50', 'cada 3 h · hasta 700 a la semana', 1]]))
        + pSec('Por uso') + tablaV3(['', 'Entrada', 'Salida'], [['Por millón de tokens', `${lurs(L.lursMillonEntrada || 0)} Lurs`, `${lurs(L.lursMillonSalida || 0)} Lurs`]], 'minmax(0,1.6fr) repeat(2,minmax(0,1fr))')
        + bloque(`<div style="display:flex;align-items:center;gap:14px;min-height:60px"><span style="flex:1;display:flex;flex-direction:column;gap:3px"><span style="font-size:15px">Seguir con Lurs al acabar el cupo</span><span style="font-size:12px;color:#A39C93">Tienes ${lurs(L.disponibles || 0)} Lurs disponibles</span></span>${cambiaSw(!!L.activo, 'nx-lurs')}</span></div>`)
        + pNota('Nexa guarda tu historial 30 días. Comparte el límite con Blogs y Academy.')
        + botonesPub('Recargar Lurs', 'recargar', 'Ver Premium', 'eco2-planes');
    }
    return h;
  }
  async function eco2Accion(a, b) {
    // Abrir una página funciona desde cualquier pantalla (Economía no tiene S.page)
    if (a === 'eco2') return abrirEco2(b.dataset.k);
    if (a === 'eco2-planes') return abrirEco2('planes');
    const pg = S.page; if (!pg) return;
    const recargar = async () => { await eco2Cargar(pg); if (S.page === pg) pintar({ sinAnim: true, mantener: true }); };
    switch (a) {
      case 'eco2': abrirEco2(b.dataset.k); return;
      case 'eco2-planes': abrirEco2('planes'); return;
      case 'mp-rec': { const v = !pg.datos.recordatorio; pg.datos.recordatorio = v; refrescar(); const r = await jenviar('/tienda/mi-plan/recordatorio', 'PUT', { activo: v }); if (!r.ok) { pg.datos.recordatorio = !v; refrescar(); toastV3('No se pudo guardar'); } else toastV3(v ? 'Te avisaremos antes de que venza' : 'Recordatorio desactivado'); return; }
      case 'pl-sel': pg.f = { ...pg.f, plan: b.dataset.k }; refrescar(); return;
      case 'pl-atras': if (history.state && history.state.pago) { history.back(); return; } try { window.UGPagos?.desmontar?.(d.getElementById('v3-pago-plan')); } catch (_) {} pg.paso = 0; pintar({ sinAnim: false }); return;
      case 'pl-pagar': {
        if (!pg.f.plan) return; pg.paso = 1; pasoPagoEnHistoria(); pintar({ sinAnim: false });
        setTimeout(async () => { const el = d.getElementById('v3-pago-plan'); if (!el) return;
          try { if (typeof ugPagosListo === 'function') await ugPagosListo(); await window.UGPagos.pagar(el, { producto: `plan:${pg.f.plan}`, estado: pg.datos.est || undefined, alExito: () => setTimeout(() => { if (S.page === pg) { pg.paso = 2; S.saldo = null; pintar({ sinAnim: false }); } }, 900) }); }
          catch (e) { el.innerHTML = `<p style="margin:0;font-size:14px;color:#F09A86">${esc(e.message || 'No se pudo cargar el pago')}</p>`; } }, 60);
        return;
      }
      case 'rd-dias': pg.f = { ...pg.f, dias: b.dataset.k }; await recargar(); return;
      case 'rf-copiar': { const v = d.getElementById('rf-link')?.value || ''; try { await navigator.clipboard.writeText(v); toastV3('Enlace copiado'); } catch (_) { d.getElementById('rf-link')?.select(); } return; }
      case 'rf-wa': { const v = d.getElementById('rf-link')?.value || ''; window.open('https://wa.me/?text=' + encodeURIComponent('Te invito a Lurveta: ' + v), '_blank', 'noopener'); return; }
      case 'mis-reclamar': { if (b) b.disabled = true; const r = await jenviar(`/misiones/${encodeURIComponent(b.dataset.id)}/reclamar`, 'POST'); if (!r.ok) { toastV3(r.d.error || 'No se pudo reclamar'); if (b) b.disabled = false; return; } window.dispatchEvent(new Event('ug:upcoins')); toastV3(r.d.insignia ? '¡Nueva insignia desbloqueada!' : `+${r.d.uc} Lurs`); if (r.d.misiones) { pg.datos = r.d.misiones; refrescar(); } else await recargar(); return; }
      case 'rg-sel': pg.v = { ...pg.v, ...leerF() }; pg.f = { ...pg.f, plan: b.dataset.k }; refrescar(); return;
      case 'rg-regalar': {
        const fv = leerF(); pg.v = fv;
        const u2 = (fv['rg-u'] || '').trim().replace(/^@/, '').toLowerCase();
        if (!/^[a-z0-9_.-]{3,20}$/.test(u2)) { toastV3('Escribe el @usuario que recibirá Premium'); return; }
        const p2 = pg.datos.planes.find(x => x.id === pg.f.plan); if (!p2) return;
        const ok = typeof customConfirm === 'function' ? await customConfirm({ title: 'Regalar Premium', msg: `¿Regalar ${p2.nombre} a @${u2} por ${lurs(p2.monedas)} Lurs?`, okText: 'Regalar', okDanger: false }) : false;
        if (!ok) return;
        if (b) b.disabled = true;
        const r = await jenviar('/tienda/pagar', 'POST', { producto: `plan:${p2.id}`, metodo: 'upcoins', para: u2, clave: claveIdem() });
        if (b) b.disabled = false;
        if (!r.ok) { toastV3(r.d.error || 'No se pudo completar'); return; }
        window.dispatchEvent(new Event('ug:upcoins')); toastV3(`¡Le regalaste ${p2.nombre} a @${u2}!`); ir('economy'); return;
      }
      case 'nx-lurs': { const v = !(pg.datos.lurs || {}).activo; pg.datos.lurs = { ...(pg.datos.lurs || {}), activo: v }; refrescar(); const r = await jenviar('/nexus/lurs', 'POST', { activo: v }); if (!r.ok) { pg.datos.lurs.activo = !v; refrescar(); toastV3(r.d.error || 'No se pudo guardar'); } return; }
    }
  }

  // ── Cuenta (diseño «cambiar-usuario», «cambiar-correo», «cambiar-contrasena», «recuperar-publicaciones»): mismas rutas de siempre ──
  function abrirCuenta(tipo) {
    if (!yo()) { g('ugPedirSesion')?.('cambiar tu cuenta'); return; }
    S.page = { tipo, titulo: { 'cambiar-usuario': 'USUARIO', 'cambiar-correo': 'CORREO', 'cambiar-contrasena': 'CONTRASEÑA', 'recuperar-publicaciones': 'RECUPERAR' }[tipo], v: {}, espera: null, huerfanos: null };
    ir('page', { p: tipo });
    // Como el diseño: si el cambio gratis aún no está disponible, se dice antes de intentarlo
    if (tipo === 'cambiar-usuario') {
      const pg = S.page;
      jget('/extras/mio', 8000).then(r => {
        if (S.page !== pg || !r.ok || !(r.d.nombreEsperaDias > 0)) return;
        const c = r.d.catalogo || {};
        pg.espera = { dias: r.d.nombreEsperaDias, precio: c.activo && c.activo.nombre ? (c.precios || {}).nombre : null };
        pintar({ sinAnim: true, mantener: true });
      });
    }
  }
  // Código de verificación al correo actual (como en recuperar contraseña), sin repintar: los campos de contraseña se conservan
  const bloqueCodigo = (id, prop) => bloque(`<div style="display:flex;flex-direction:column;gap:10px"><div style="display:flex;gap:10px;align-items:flex-end"><div style="flex:1;min-width:0">${campoF(id, 'Código de verificación', '6 dígitos', '', 'text', 'one-time-code')}</div><button type="button" class="v3-press" data-a="cc-enviar" data-k="${prop}" id="cc-btn" style="${BTN};flex-shrink:0;height:52px;padding:0 16px;border-radius:16px;background:transparent;color:#F4F1EC;font-size:13.5px;font-weight:500;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)">Enviar código</button></div><p id="cc-est" style="margin:0;font-size:12.5px;line-height:1.5;color:#8F887F">Por seguridad te enviamos un código a tu correo actual. Vence en 15 minutos.</p></div>`);
  function cuentaPagina(pg) {
    const v = pg.v || {};
    if (pg.tipo === 'cambiar-usuario') return h1V3('Nombre de', 'usuario.')
      + bloque(`<div style="display:flex;flex-direction:column;gap:14px">${campoF('cu-n', 'Nuevo nombre', yo(), v['cu-n'] || '', 'text', 'username')}${campoF('cu-p', 'Tu contraseña', '••••••••', '', 'password', 'current-password')}</div>`)
      + pNota(pg.espera ? `Puedes cambiarlo gratis una vez cada 30 días. Disponible en ${pg.espera.dias} día${pg.espera.dias === 1 ? '' : 's'}${pg.espera.precio ? `, o ahora por ${lurs(pg.espera.precio)} Lurs` : ''}.` : 'Puedes cambiarlo gratis una vez cada 30 días.')
      + botonesPub(pg.espera && pg.espera.precio ? `Cambiar ya · ${lurs(pg.espera.precio)} Lurs` : 'Cambiar nombre', 'cu-ok');
    if (pg.tipo === 'cambiar-correo') return h1V3('Tu', 'correo.')
      + bloque(`<div style="display:flex;flex-direction:column;gap:14px">${campoF('ce-n', 'Nuevo correo', 'tu@correo.com', v['ce-n'] || '', 'email', 'email')}${campoF('ce-p', 'Tu contraseña', '••••••••', '', 'password', 'current-password')}</div>`)
      + bloqueCodigo('ce-c', 'email')
      + pNota('Una vez cada 30 días. Después te enviaremos un enlace al nuevo correo para verificarlo.') + botonesPub('Guardar correo', 'ce-ok');
    if (pg.tipo === 'cambiar-contrasena') return h1V3('Tu', 'contraseña.')
      + bloque(`<div style="display:flex;flex-direction:column;gap:14px">${campoF('ca-1', 'Contraseña actual', '••••••••', '', 'password', 'current-password')}${campoF('ca-2', 'Nueva contraseña', 'Mínimo 8 caracteres', '', 'password', 'new-password')}${campoF('ca-3', 'Confirmar', 'Repite la contraseña', '', 'password', 'new-password')}</div>`)
      + bloqueCodigo('ca-c', 'password')
      + pNota('Al cambiarla se cierran tus sesiones en los demás dispositivos; este sigue abierto.') + botonesPub('Actualizar contraseña', 'ca-ok');
    return h1V3('Recupera tus', 'publicaciones.') + leadV3('Si cambiaste de nombre y no ves tus publicaciones, las traemos de vuelta.')
      + botonesPub('Detectar mi nombre anterior', 'rp-detectar')
      + (pg.huerfanos ? (pg.huerfanos.length ? pFilas(pg.huerfanos.map(n => ({ a: 'rp-usar', data: ` data-u="${esc(n)}"`, label: '@' + esc(n), sub: 'Nombre sin cuenta activa · toca para usarlo', path: P.user }))) : pNota('No encontramos nombres anteriores. Escríbelo abajo.')) : '')
      + bloque(`<div style="display:flex;flex-direction:column;gap:14px">${campoF('rp-n', 'O escribe tu nombre anterior', '@nombre_anterior', v['rp-n'] || '')}${campoF('rp-p', 'Tu contraseña', '••••••••', '', 'password', 'current-password')}</div>`)
      + botonesPub('Restaurar mis publicaciones', 'rp-ok');
  }
  async function cuentaAccion(a, b) {
    const pg = S.page; if (!pg) return;
    const f = leerF(); pg.v = { ...pg.v, ...Object.fromEntries(Object.entries(f).filter(([k]) => !/-p$|-c$|^ca-/.test(k))) };
    const limpiarPass = () => marco.querySelectorAll('input[type=password]').forEach(x => { x.value = ''; });
    const bloq = on => { if (b) b.disabled = on; };
    if (a === 'cu-ok') {
      const n = (f['cu-n'] || '').trim().toLowerCase().replace(/^@/, '');
      if (!/^[a-z0-9_]{3,20}$/.test(n)) { toastV3('El nombre debe tener de 3 a 20 letras minúsculas, números o _'); return; }
      if (!f['cu-p']) { toastV3('Escribe tu contraseña para confirmar'); return; }
      const pagar = !!(pg.espera && pg.espera.precio);
      if (pagar && typeof customConfirm === 'function' && !(await customConfirm({ title: 'Cambiar nombre ya', msg: `¿Cambiar tu nombre a @${n} ahora por ${lurs(pg.espera.precio)} Lurs?`, okText: 'Cambiar', okDanger: false }))) return;
      bloq(true); const r = await jenviar('/usuarios/update-username', 'PUT', { nuevoUsuario: n, password: f['cu-p'], pagarUC: pagar }); bloq(false); limpiarPass();
      if (!r.ok) { if (r.d.code === 'NOMBRE_ESPERA') { pg.espera = { dias: r.d.diasRestantes, precio: r.d.precioUC }; refrescar(); } toastV3(r.d.error || 'No se pudo cambiar el nombre'); return; }
      try { localStorage.setItem('user_admin', r.d.nuevoUsuario || n); if (r.d.nuevoToken) localStorage.setItem('token', r.d.nuevoToken); const m = String(localStorage.getItem('ug_pase_hasta') || '').split('|'); if (m[1]) localStorage.setItem('ug_pase_hasta', (r.d.nuevoUsuario || n) + '|' + m[1]); } catch (_) {}
      if (pagar) window.dispatchEvent(new Event('ug:upcoins'));
      toastV3(`Ahora eres @${r.d.nuevoUsuario || n}`); ir('settings'); return;
    }
    if (a === 'cc-enviar') {
      bloq(true); const r = await jenviar('/usuarios/codigo-cuenta', 'POST', { proposito: b.dataset.k });
      const est = marco.querySelector('#cc-est');
      if (!r.ok) { bloq(false); toastV3(r.d.error || 'No se pudo enviar el código'); return; }
      if (est) est.textContent = `Te enviamos un código a ${r.d.email || 'tu correo'}. Vence en 15 minutos.`;
      toastV3('Código enviado a tu correo');
      let t = 60; b.textContent = `Reenviar (${t})`;
      const it = setInterval(() => { t--; if (!b.isConnected || t <= 0) { clearInterval(it); b.disabled = false; b.textContent = 'Reenviar código'; } else b.textContent = `Reenviar (${t})`; }, 1000);
      return;
    }
    if (a === 'ce-ok') {
      const e2 = (f['ce-n'] || '').trim();
      if (!/\S+@\S+\.\S+/.test(e2)) { toastV3('Escribe un correo válido'); return; }
      if (!f['ce-p']) { toastV3('Escribe tu contraseña para confirmar'); return; }
      if ((f['ce-c'] || '').replace(/\D/g, '').length !== 6) { toastV3('Pide el código y escribe los 6 dígitos que te enviamos'); return; }
      bloq(true); const r = await jenviar('/usuarios/update-email', 'PUT', { nuevoEmail: e2, password: f['ce-p'], codigo: (f['ce-c'] || '').replace(/\D/g, '') }); bloq(false); limpiarPass();
      if (!r.ok) { toastV3(r.d.error || 'No se pudo cambiar el correo'); return; }
      try { localStorage.setItem('email', e2); if (r.d.nuevoToken) localStorage.setItem('token', r.d.nuevoToken); } catch (_) {}
      toastV3('Revisa tu nuevo correo para verificarlo'); ir('settings'); return;
    }
    if (a === 'ca-ok') {
      if (!f['ca-1']) { toastV3('Escribe tu contraseña actual'); return; }
      if ((f['ca-2'] || '').length < 8) { toastV3('La nueva contraseña debe tener al menos 8 caracteres'); return; }
      if (f['ca-2'] !== f['ca-3']) { toastV3('Las contraseñas no coinciden'); return; }
      if ((f['ca-c'] || '').replace(/\D/g, '').length !== 6) { toastV3('Pide el código y escribe los 6 dígitos que te enviamos'); return; }
      bloq(true); const r = await jenviar('/usuarios/update-password', 'PUT', { passwordActual: f['ca-1'], nuevaPassword: f['ca-2'], codigo: (f['ca-c'] || '').replace(/\D/g, '') }); bloq(false); limpiarPass();
      if (!r.ok) { toastV3(r.d.error || 'No se pudo cambiar la contraseña'); return; }
      try { if (r.d.token) localStorage.setItem('token', r.d.token); } catch (_) {}
      toastV3(r.d.mensaje || 'Contraseña actualizada'); ir('settings'); return;
    }
    if (a === 'rp-detectar') { bloq(true); const r = await jget('/usuarios/orphan-check', 9000); bloq(false); pg.huerfanos = r.ok ? (r.d.huerfanos || []) : []; refrescar(); return; }
    if (a === 'rp-usar') { pg.v = { ...pg.v, 'rp-n': b.dataset.u }; refrescar(); return; }
    if (a === 'rp-ok') {
      const n = (f['rp-n'] || '').trim().replace(/^@/, '');
      if (!n) { toastV3('Escribe tu nombre anterior'); return; }
      if (!f['rp-p']) { toastV3('Escribe tu contraseña'); return; }
      bloq(true); const r = await jenviar('/usuarios/repair-cascade', 'PUT', { oldUsername: n, password: f['rp-p'] }); bloq(false); limpiarPass();
      if (!r.ok) { toastV3(r.d.error || 'No se pudo restaurar'); return; }
      toastV3(`${(r.d.resumen || {}).juegos || 0} publicaciones restauradas`); return;
    }
  }

  async function abrirFavoritos(recargar) {
    S.page = { tipo: 'favoritos', titulo: 'FAVORITOS', datos: recargar && S.page && S.page.tipo === 'favoritos' ? S.page.datos : null };
    if (recargar) pintar({ sinAnim: true, mantener: true }); else ir('page', { p: 'favoritos' });
    const u = yo(), porId = new Map(items().map(i => [i._id, i]));
    let lista = [], cols = [];
    if (u) {
      const [f, c] = await Promise.all([jget(`/favoritos/${encodeURIComponent(u)}`), jget(`/colecciones/usuario/${encodeURIComponent(u)}`)]);
      lista = f.ok && Array.isArray(f.d) ? f.d.map(x => porId.get(x._id) || x).filter(x => x && x._id) : [];
      cols = c.ok && Array.isArray(c.d.colecciones) ? c.d.colecciones : [];
    } else {
      let ids = []; try { ids = JSON.parse(localStorage.getItem('favoritos_inv') || '[]'); } catch (_) {}
      lista = ids.slice().reverse().map(id => porId.get(id)).filter(Boolean);
    }
    if (!S.page || S.page.tipo !== 'favoritos') return;
    S.page.datos = { items: lista.slice(0, 40), cols };
    if (S.screen === 'page') pintar({ sinAnim: true, mantener: true });
  }
  async function abrirNotificaciones(recargar) {
    if (!yo()) { g('ugPedirSesion')?.('ver tus notificaciones'); return; }
    cargarAjustes();
    const prev = S.page && S.page.tipo === 'notificaciones' ? S.page : null;
    S.page = { tipo: 'notificaciones', titulo: 'NOTIFICACIONES', datos: recargar && prev ? prev.datos : null, filtro: prev ? prev.filtro : 'todas' };
    if (recargar) pintar({ sinAnim: true, mantener: true }); else ir('page', { p: 'notificaciones' });
    let l = null;
    try { if (typeof _cargarNotificaciones === 'function') l = await _cargarNotificaciones(); } catch (_) {}
    if (!Array.isArray(l)) { const r = await jget(`/notificaciones/${encodeURIComponent(yo())}`); l = r.ok && Array.isArray(r.d.notificaciones) ? r.d.notificaciones : []; }
    if (!S.page || S.page.tipo !== 'notificaciones') return;
    S.page.datos = l;
    if (S.screen === 'page') pintar({ sinAnim: true, mantener: true });
  }
  async function abrirPagina(tipo, recargar) {
    if (tipo === 'favoritos') return abrirFavoritos(recargar);
    if (tipo === 'notificaciones') return abrirNotificaciones(recargar);
    const it = S.detail; if (!it) return;
    S.page = { tipo, titulo: tipo === 'resenas' ? 'RESEÑAS' : 'COMENTARIOS', datos: recargar && S.page ? S.page.datos : null };
    if (recargar) pintar({ sinAnim: true, mantener: true }); else ir('page', { p: tipo, id: it._id });
    const r = await jget(tipo === 'resenas' ? `/items/${it._id}/resenas` : `/comentarios/${it._id}`);
    if (!S.page || S.page.tipo !== tipo || S.detail !== it) return;
    S.page.datos = tipo === 'comentarios' ? (Array.isArray(r.d) ? r.d : []) : (r.ok ? r.d : { resumen: { n: 0, dist: [0, 0, 0, 0, 0] }, resenas: [] });
    if (S.screen === 'page') pintar({ sinAnim: true, mantener: true });
  }

  // ── 6 · Menú del perfil ─────────────────────────────────────────────────────
  function perfil() {
    const u = yo(), biz = !!(window.LurvetaBusiness && window.LurvetaBusiness.estado() && window.LurvetaBusiness.estado().modo === 'business');
    const cuenta = u ? `<div class="v3-rise" style="margin-top:28px;display:flex;align-items:center;gap:16px;animation-delay:.06s">
<span data-av="${esc(u)}" style="flex:none;width:72px;height:72px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#1A1820;font-size:22px;font-weight:600;box-shadow:0 0 0 2px #07070A,0 0 0 3px ${A},0 0 30px -4px ${A}">${esc(iniciales(u))}</span>
<span style="display:flex;flex-direction:column;gap:4px;min-width:0"><span style="${SERIF};font-size:34px;line-height:1;overflow-wrap:anywhere">${esc(u)}</span><span style="display:flex;align-items:center;gap:8px;font-size:13px;color:#8E8880">@${esc(u.toLowerCase())}${biz ? `<span style="font-size:9px;font-weight:700;letter-spacing:.14em;padding:4px 7px;border-radius:6px;color:#0B0A0C;background:${A}">BUSINESS</span>` : ''}</span></span>
</div>
<div class="v3-rise" style="margin-top:24px;padding:18px;border-radius:22px;display:flex;align-items:center;gap:14px;background:${biz ? 'rgba(242,166,90,.08)' : '#100F14'};box-shadow:inset 0 0 0 1px ${biz ? 'rgba(242,166,90,.4)' : 'rgba(255,255,255,.08)'};transition:background .4s ease,box-shadow .4s ease;animation-delay:.12s">
<span style="flex:none;width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.06);color:${A}">${ic(P.briefcase, 20)}</span>
<span style="flex:1;display:flex;flex-direction:column;gap:3px"><span style="font-size:15px;font-weight:600">Cuenta Business</span><span style="font-size:12px;line-height:1.4;color:#A39C93">${biz ? 'Activa: publica como marca y mide tus ventas.' : 'Vende, publica y mide como marca.'}</span></span>
<button role="switch" aria-checked="${biz}" aria-label="Cambiar a cuenta Business" data-a="business" style="${BTN};position:relative;flex:none;width:52px;height:32px;border-radius:16px;padding:0;background:${biz ? A : 'rgba(255,255,255,.14)'};transition:background .35s ease"><span style="position:absolute;top:4px;left:${biz ? '24px' : '4px'};width:24px;height:24px;border-radius:50%;background:#F4F1EC;box-shadow:0 4px 10px rgba(0,0,0,.5);transition:left .35s cubic-bezier(.2,.8,.2,1)"></span></button>
</div>
<div class="v3-rise" style="position:relative;margin-top:14px;padding:22px;border-radius:24px;overflow:hidden;background:linear-gradient(140deg,#1A120C 0%,#0E0C10 60%);box-shadow:inset 0 0 0 1px rgba(242,166,90,.22);animation-delay:.18s">
<div aria-hidden="true" style="position:absolute;right:-60px;top:-80px;width:240px;height:240px;background:radial-gradient(closest-side,rgba(242,166,90,.35),rgba(242,166,90,0))"></div>
<span style="position:relative;display:flex;align-items:center;gap:8px;font-size:11px;font-weight:600;letter-spacing:.2em;color:${A}">${ic('M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM9.5 7.5v9h5', 20)}LURS</span>
<div style="position:relative;margin-top:10px;display:flex;align-items:baseline;gap:8px"><span id="v3-saldo" style="${SERIF};font-size:60px;line-height:.9">${S.saldo === null ? '—' : esc(Number(S.saldo).toLocaleString('es-CO'))}</span><span style="font-size:14px;color:#C9C2B8">Lurs disponibles</span></div>
<div style="position:relative;margin-top:18px;display:flex;gap:10px">
<button class="v3-press" data-a="recargar" style="${BTN};flex:1;height:44px;border-radius:14px;background:${A};color:#0B0A0C;font-size:14px;font-weight:600">Recargar</button>
<button class="v3-press" data-a="ir" data-s="economy" style="${BTN};flex:1;height:44px;border-radius:14px;background:rgba(255,255,255,.06);color:#F4F1EC;font-size:14px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)">Movimientos</button>
</div>
</div>` : `<div class="v3-rise" style="margin-top:34px;padding:26px 22px;border-radius:24px;background:#100F14;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);display:flex;flex-direction:column;gap:12px">
<span style="${SERIF};font-size:34px;line-height:1">Estás explorando sin cuenta.</span>
<span style="font-size:14px;line-height:1.5;color:#A39C93">Crea tu cuenta para descargar, guardar publicaciones y recibir Lurs.</span>
<button class="v3-press v3-shine" data-a="registro" style="${BTN};margin-top:6px;height:52px;border-radius:16px;background-color:${A};color:#0B0A0C;font-size:15px;font-weight:600">Crear cuenta</button>
</div>`;
    // Ajuste de Jhonatan: el panel admin y el mapa del prototipo no aparecen en la plataforma.
    let menu = [
      { a: 'mi-perfil', label: 'Mi perfil', sub: 'Tu página pública, seguidores y publicaciones', path: P.user },
      { a: 'ir', data: ' data-s="economy"', label: 'Planes', sub: 'Premium, Lurs, pagos y retiros', path: P.coin },
      { a: 'ir', data: ' data-s="tools"', label: 'Herramientas', sub: 'Publicar, revisar y medir lo tuyo', path: P.tools },
      ...(biz ? [{ a: 'ir', data: ' data-s="business"', label: 'Panel Business', sub: 'Ingresos, descargas y equipo', path: P.chart }] : []),
      { a: 'notificaciones', label: 'Notificaciones', sub: 'Respuestas, ventas, seguidores y avisos', path: P.bell },
      { a: 'href', data: ' data-u="./chats.html"', label: 'Mensajes', sub: 'Chats, grupos y comunidades', path: P.chat },
      { a: 'favoritos', label: 'Favoritos y colecciones', sub: 'Lo que guardaste para después', path: P.heart },
      { a: 'href', data: ' data-u="/academy/"', label: 'Lurveta Academy', sub: 'Cursos con certificado', path: P.cap },
      { a: 'ajustes', label: 'Ajustes', sub: 'Cuenta, privacidad, notificaciones', path: P.gear },
      { a: 'desc', data: ' data-k="ayuda"', label: 'Ayuda', sub: 'Guía de inicio, Nexa y soporte', path: P.compass },
    ];
    if (!u) menu = menu.filter(m => ['Ajustes', 'Ayuda'].includes(m.label));
    else menu.push({ a: 'salir', label: 'Cerrar sesión', sub: '@' + u.toLowerCase(), path: P.out, color: '#F09A86', ic: '#F09A86' });
    return `${halo()}<div style="position:relative;padding:18px 24px 40px">
<div style="display:flex;justify-content:space-between;align-items:center"><button data-a="volver" aria-label="Volver" style="${ROUND}">${ic(P.back, 20)}</button><span style="font-size:12px;font-weight:600;letter-spacing:.42em">PERFIL</span><span style="width:44px"></span></div>
${cuenta}
<nav class="v3-rise" aria-label="Opciones de cuenta" style="margin-top:22px;display:flex;flex-direction:column;animation-delay:.24s">${menu.map(m => fila({ ...m, h: 60 })).join('')}</nav>
</div>`;
  }
  async function cargarSaldo() {
    if (!yo()) { S.saldo = null; return; }
    const r = await jget('/monedas/saldo', 8000);
    if (r.ok && r.d.success) {
      S.saldo = r.d.upcoins?.total ?? r.d.monedas ?? 0;
      const el = d.getElementById('v3-saldo'); if (el) el.textContent = Number(S.saldo).toLocaleString('es-CO');
    }
  }

  // ── 8 · Planes (antes «Economía»; ajuste de Jhonatan: se llama Planes, los planes van primero y se llega desde el Inicio y el menú; datos reales de /monedas/saldo, /tienda y /monedas/movimientos) ──
  const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const lurs = n => Math.floor(+n || 0).toLocaleString('es-CO');
  const fechaCorta = f => { const x = new Date(f); return isNaN(x) ? '' : x.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }); };
  function movimiento(m) {
    const yoU = (yo() || '').toLowerCase(), n = Math.floor(+m.monedas || 0), f = fechaCorta(m.fecha);
    const de = String(m.usuario || ''), para = String(m.destinatario || '');
    if (m.recibido) return { t: m.tipo === 'regalo' ? `Apoyo de @${de}` : m.tipo === 'compra' ? `Venta a @${de}` : `De @${de}`, d: `Ganados · antes del 10 % de Lurveta${m.estado === 'retenida' ? ' · en retención' : ''} · ${f}`, v: `+${lurs(n)}`, gan: true };
    // Compras pagadas con Lurs (estilo, prioridad, cambio de nombre…): gasto, no recarga. El estilo retirado se ve como devolución.
    if (m.tipo === 'compra' && m.metodo === 'upcoins') {
      const estilo = /^(cosmetico|pack):/.test(m.planId || '');
      if (estilo && m.estado === 'revertida') return { t: 'Devolución del estilo del perfil', d: `Para gastar · ${f}`, v: `+${lurs(n)}`, gan: false };
      const T2 = estilo ? 'Estilo del perfil' : /^prioridad:/.test(m.planId || '') ? 'Revisión prioritaria' : /^promolive:/.test(m.planId || '') ? 'Promoción' : m.planId === 'nombre' ? 'Cambio de nombre' : 'Compra con Lurs';
      return { t: T2, d: `Pagado con Lurs${m.estado === 'revertida' ? ' · devuelto' : ''} · ${f}`, v: `−${lurs(n)}`, gan: false };
    }
    const T = { compra: ['Recarga de Lurs', 'Para gastar', '+'], mision: ['Misión cumplida', 'Para gastar', '+'], regalo: [para && para.toLowerCase() !== yoU ? `Apoyo a @${para}` : 'Regalo', 'Pagado con Lurs', '−'], acceso: ['Acceso directo a un enlace', 'Pagado con Lurs', '−'], plan: ['Premium', n ? 'Pagado con Lurs' : 'Pagado con dinero', n ? '−' : ''], curso: ['Curso de Lurveta Academy', 'Pagado con Lurs', '−'], business: ['Plan Business', 'Pagado con Lurs', '−'] }[m.tipo] || ['Movimiento', '', ''];
    return { t: T[0], d: `${T[1]}${T[1] ? ' · ' : ''}${f}`, v: T[2] ? `${T[2]}${lurs(n)}` : (m.usd ? `US$${(+m.usd).toFixed(2).replace('.', ',')}` : ''), gan: false };
  }
  function planesEco() {
    const E = S.eco || {}, c = E.cat || {}, mp = E.plan, ps = c.planes || [];
    const gb = s => { const m = String(s || '').match(/(\d+)\s*GB/i); return m ? +m[1] : null; };
    const p30 = ps.find(x => x.id === 'pase30') || ps.find(x => !x.avanzado), a30 = ps.find(x => x.id === 'avanzado30') || ps.find(x => x.avanzado);
    const gbPrem = gb((c.beneficios || []).join(' ')), gbAv = gb(a30?.resumen) || (mp?.avanzado?.gb ?? null);
    const nx = c.nexaPremium?.bolsa ? c.nexaPremium : null, crea = c.nexaPremium?.crea ? [`Nexa te hace ${c.nexaPremium.crea}`] : [];
    const curId = mp?.plan?.id || '', curPrem = !!curId && !/^avanzado/.test(curId), curAv = /^avanzado/.test(curId);
    // `monedas` es el precio en Lurs; lo que se recibe es `monedasRegalo`, y solo pagando con dinero
    const regalo = x => +x.monedasRegalo > 0 ? [`+${lurs(x.monedasRegalo)} Lurs de regalo al pagar ${x.dias || 30} días con dinero`] : [];
    const L = [];
    if (p30) L.push({ name: 'Premium', cur: curPrem, perks: ['Lurveta Academy', ...regalo(p30), nx ? nx.textos.premium : 'Más uso de Nexa', ...crea, gbPrem ? `${gbPrem} GB de almacenamiento` : 'Más visibilidad en el inicio'], bg: 'linear-gradient(150deg,#1A120C,#0E0C10 70%)', ring: 'inset 0 0 0 1px rgba(242,166,90,.35)', btn: curPrem ? 'Renovar Premium' : 'Mejorar a Premium', fill: true });
    if (a30) L.push({ name: 'Avanzado', cur: curAv, perks: ['Todo lo de Premium', ...regalo(a30), nx ? nx.textos.avanzado : 'Más uso de Nexa', gbAv ? `${gbAv} GB de almacenamiento` : 'Más almacenamiento'], bg: '#0F0E13', ring: 'inset 0 0 0 1px rgba(255,255,255,.1)', btn: curAv ? 'Renovar Avanzado' : 'Ver Avanzado', fill: false });
    return L;
  }
  function economia() {
    const E = S.eco || {}, u = E.uc;
    const gan = u ? (+u.ganadas || 0) : 0, total = u ? lurs(u.total) : '—', gastar = u ? lurs(Math.max(0, (+u.total || 0) - (u.bloqueadas ? 0 : gan))) : '—', ganados = u ? lurs(gan) : '—';
    const dias = E.retencionDias || 7;
    const planes = planesEco();
    const movs = (E.movs || []).filter(m => { const x = new Date(m.fecha), h = new Date(); return x.getMonth() === h.getMonth() && x.getFullYear() === h.getFullYear(); }).slice(0, 5).map(movimiento);
    const check = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${A}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>`;
    const filas = [
      { a: 'movimientos', label: 'Todos los movimientos', sub: 'Recargas, compras, ventas y retiros', path: 'M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM12 7.5V12l3 2' },
      { a: 'metodo-cobro', data: '', label: 'Método de cobro', sub: 'PayPal o Mercado Pago', path: 'M3.5 6.5h17v11h-17zM3.5 10h17' },
      { a: 'eco2', data: ' data-k="mi-premium"', label: 'Mi Premium', sub: 'Tu plan, renovación y beneficios', path: 'M4 17L3 7l5 4 4-6 4 6 5-4-1 10zM5 20h14' },
      { a: 'eco2', data: ' data-k="rendimiento"', label: 'Rendimiento', sub: 'Lo que ganas por publicación', path: P.chart },
      { a: 'eco2', data: ' data-k="misiones"', label: 'Misiones', sub: 'Gana Lurs cada semana', path: P.star },
      { a: 'eco2', data: ' data-k="regalar-premium"', label: 'Regalar Premium', sub: 'A un amigo, pagado con Lurs', path: 'M4 9h16v4H4zM5.5 13v7h13v-7M12 9v11M12 9S10.5 4.5 8 5s-1 4 4 4c5 0 6.5-3.5 4-4s-4 4-4 4' },
      { a: 'eco2', data: ' data-k="referidos"', label: 'Referidos', sub: 'Invita y gana Lurs', path: P.people },
      ...(E.cat?.nexaTarifa ? [{ a: 'eco2', data: ' data-k="nexa-mensajes"', label: 'Tu uso de Nexa', sub: `${lurs(E.cat.nexaTarifa.lursMillonEntrada)} Lurs por millón de entrada · ${lurs(E.cat.nexaTarifa.lursMillonSalida)} de salida`, path: 'M12 2.5c.7 5.4 3 8.3 9 9-6 .7-8.3 3.6-9 9-.7-5.4-3-8.3-9-9 6-.7 8.3-3.6 9-9z', color: '#B3A8FF', ic: '#B3A8FF' }] : []),
    ];
    return `${halo()}<div style="position:relative;padding:18px 24px 48px">
${cabLateral('PLANES')}
${h1V3('Elige tu', 'plan.')}
${planes.length ? `<div class="v3-hs v3-rise" style="gap:12px;margin:22px -24px 0;padding:0 24px 6px;scroll-padding:0 24px">${planes.map(pl => `<div style="flex:none;width:256px;padding:20px;border-radius:24px;scroll-snap-align:start;background:${pl.bg};box-shadow:${pl.ring};display:flex;flex-direction:column;gap:12px"><span style="display:flex;justify-content:space-between;align-items:center"><span style="${SERIF};font-size:32px;line-height:1">${pl.name}</span>${pl.cur ? `<span style="padding:5px 9px;border-radius:999px;background:${A};color:#0B0A0C;font-size:9px;font-weight:700;letter-spacing:.1em">TU PLAN</span>` : ''}</span>${pl.perks.map(pk => `<span style="display:flex;gap:10px;align-items:center;font-size:13.5px;color:#E8E2D9">${check}${esc(pk)}</span>`).join('')}<button class="v3-press" data-a="eco2" data-k="planes" style="${BTN};margin-top:6px;height:44px;border-radius:14px;background:${pl.fill ? A : 'transparent'};color:${pl.fill ? '#0B0A0C' : '#F4F1EC'};font-size:14px;font-weight:600;box-shadow:${pl.fill ? 'none' : 'inset 0 0 0 1px rgba(255,255,255,.2)'}">${pl.btn}</button></div>`).join('')}</div>` : ''}
${titSec('Tus Lurs')}
<div class="v3-rise" style="position:relative;margin-top:14px;padding:22px;border-radius:26px;overflow:hidden;background:linear-gradient(140deg,#1A120C 0%,#0E0C10 60%);box-shadow:inset 0 0 0 1px rgba(242,166,90,.22);animation-delay:.06s">
<div aria-hidden="true" style="position:absolute;right:-60px;top:-80px;width:240px;height:240px;background:radial-gradient(closest-side,rgba(242,166,90,.35),rgba(242,166,90,0))"></div>
<span style="position:relative;display:flex;align-items:center;gap:8px;font-size:11px;font-weight:600;letter-spacing:.2em;color:${A}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"></circle><path d="M9.5 7.5v9h5"></path></svg>TUS LURS</span>
<div style="position:relative;margin-top:10px;display:flex;align-items:baseline;gap:8px"><span style="${SERIF};font-size:64px;line-height:.9">${total}</span><span style="font-size:14px;color:#C9C2B8">Lurs en total</span></div>
<div style="position:relative;margin-top:18px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
<div style="padding:14px;border-radius:16px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);display:flex;flex-direction:column;gap:4px"><span style="font-size:22px;font-weight:600">${gastar}</span><span style="font-size:12px;font-weight:600">Para gastar</span><span style="font-size:11px;line-height:1.35;color:#A39C93">Comprados, de tu plan o de bonos. No se retiran.</span></div>
<div style="padding:14px;border-radius:16px;background:rgba(242,166,90,.08);box-shadow:inset 0 0 0 1px rgba(242,166,90,.3);display:flex;flex-direction:column;gap:4px"><span style="font-size:22px;font-weight:600;color:${A}">${ganados}</span><span style="font-size:12px;font-weight:600">Ganados</span><span style="font-size:11px;line-height:1.35;color:#A39C93">Ventas, apoyos, regalos y publicidad. Se retiran.</span></div>
</div>
<div style="position:relative;margin-top:16px;display:flex;gap:10px">
<button class="v3-press" data-a="recargar" style="${BTN};flex:1;height:46px;border-radius:14px;background:${A};color:#0B0A0C;font-size:14px;font-weight:600">Recargar</button>
<button class="v3-press" data-a="retirar" style="${BTN};flex:1;height:46px;border-radius:14px;background:rgba(255,255,255,.06);color:#F4F1EC;font-size:14px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)">Retirar</button>
</div>
</div>
<p class="v3-rise" style="margin:14px 2px 0;font-size:12.5px;line-height:1.5;color:#A39C93;animation-delay:.1s">Retiras desde US$10 con PayPal o Mercado Pago. Lo ganado se retiene ${dias} días para cubrir contracargos. En ventas y apoyos recibes el 90 %; Lurveta se queda con el 10 %.</p>
${titSec('Movimientos', MESES[new Date().getMonth()])}
<div class="v3-rise" style="margin-top:8px;display:flex;flex-direction:column">${E.movs === undefined ? `<p style="margin:12px 0 0;font-size:14px;color:#A39C93">Cargando…</p>` : movs.length ? movs.map(mv => `<div style="display:flex;align-items:center;gap:14px;min-height:62px;border-bottom:1px solid rgba(255,255,255,.07)"><span style="flex:1;display:flex;flex-direction:column;gap:2px"><span style="font-size:14.5px;font-weight:500">${esc(mv.t)}</span><span style="font-size:12px;color:#8E8880">${esc(mv.d)}</span></span><span style="font-size:15px;font-weight:600;color:${mv.gan ? A : '#F4F1EC'}">${esc(mv.v)}</span></div>`).join('') : `<p style="margin:12px 0 0;font-size:14px;line-height:1.5;color:#A39C93">Este mes no tienes movimientos.</p>`}</div>
<div class="v3-rise" style="margin-top:30px;${SERIF};font-size:28px">Más de tus planes y Lurs</div>
<nav class="v3-rise" aria-label="Más de tus planes y Lurs" style="margin-top:6px;display:flex;flex-direction:column">${filas.map(fila).join('')}</nav>
</div>`;
  }
  async function cargarEco() {
    if (!yo()) return;
    const [sal, plan, catl, mov] = await Promise.all([jget('/monedas/saldo', 9000), jget('/tienda/mi-plan', 9000), jget('/tienda/catalogo', 9000), jget('/monedas/movimientos', 9000)]);
    const E = S.eco || (S.eco = {});
    if (sal.ok && sal.d.success !== false) { E.uc = sal.d.upcoins || { total: sal.d.monedas || 0, ganadas: 0 }; E.retencionDias = sal.d.retencionDias; S.saldo = E.uc.total; }
    if (plan.ok) E.plan = plan.d;
    if (catl.ok) E.cat = catl.d;
    E.movs = mov.ok && Array.isArray(mov.d.movimientos) ? mov.d.movimientos : [];
    if (S.screen === 'economy') pintar({ sinAnim: true, mantener: true });
  }

  // ── 7 · Herramientas (datos reales de /economia/mis-estadisticas) ───────────
  const ESTADO_PUB = { aprobado: ['PUBLICADO', '#0B0A0C', A], pendiente: ['EN REVISIÓN', '#E8E2D9', 'rgba(255,255,255,.1)'], pending: ['EN REVISIÓN', '#E8E2D9', 'rgba(255,255,255,.1)'], rechazado: ['RECHAZADO', '#F09A86', 'rgba(240,154,134,.12)'] };
  function herramientas() {
    const T = S.tools || {}, t = T.totales, pubs = T.publicaciones || [];
    const k = (v, l, bl) => `<div style="padding:14px 0 14px 12px;display:flex;flex-direction:column;gap:5px;border-left:${bl}"><span style="font-size:20px;font-weight:600">${v}</span><span style="font-size:11px;line-height:1.3;color:#A39C93">${l}</span></div>`;
    const filas = [
      { a: 'mis-pub', label: 'Mis publicaciones', sub: 'Gestiona, edita y promociona lo que subiste', path: P.grid },
      { a: 'pronto', data: ' data-x="Nexa Studio"', label: 'Nexa Studio', sub: 'Revisa enlace, portada y texto antes de enviar', path: 'M12 2.5c.7 5.4 3 8.3 9 9-6 .7-8.3 3.6-9 9-.7-5.4-3-8.3-9-9 6-.7 8.3-3.6 9-9z', color: '#B3A8FF', ic: '#B3A8FF', badge: 'PRÓXIMAMENTE' },
      { a: 'mis-blogs', label: 'Mi blog', sub: 'Editor por bloques, temas y estadísticas', path: P.doc },
      { a: 'href', data: ' data-u="/academy/"', label: 'Lurveta Academy', sub: 'Curso Python Professional', path: P.cap },
      { a: 'eco2', data: ' data-k="rendimiento"', label: 'Analíticas', sub: 'Vistas, descargas, apoyos y ganancias', path: P.chart },
      { a: 'pronto', data: ' data-x="La guía de categorías"', label: 'Guía de categorías', sub: 'Qué va en cada tipo de publicación', path: P.doc, badge: 'PRÓXIMAMENTE' },
    ];
    return `${halo()}<div style="position:relative;padding:18px 24px 48px">
${cabLateral('HERRAMIENTAS')}
<h1 class="v3-rise" style="margin:28px 0 0;${SERIF};font-weight:400;font-size:52px;line-height:.95;letter-spacing:-.02em;animation-delay:.06s">Tu <em style="color:${A}">estudio.</em></h1>
<p class="v3-rise" style="margin:10px 0 0;font-size:14px;line-height:1.5;color:#A39C93;animation-delay:.1s">Publica, revisa con Nexa y mira cómo le va a lo tuyo.</p>
<button class="v3-press v3-rise" data-a="publicar" style="${BTN};position:relative;display:block;width:100%;height:190px;margin-top:22px;padding:0;border-radius:24px;overflow:hidden;background:radial-gradient(120% 90% at 70% 100%,rgba(242,140,70,.42) 0%,rgba(120,60,25,.25) 35%,#121116 70%);color:#F4F1EC;text-align:left;box-shadow:0 30px 60px -30px rgba(0,0,0,1),inset 0 0 0 1px rgba(242,166,90,.3);animation-delay:.14s">
${pubs[0]?.image ? `<img src="${esc(img(pubs[0].image, 'c_fill,g_auto,w_900,h_460,q_auto,f_auto'))}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 60%">` : ''}
<span style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(7,7,10,.95) 0%,rgba(7,7,10,.55) 60%,rgba(7,7,10,.1) 100%)"></span>
<span style="position:absolute;left:20px;top:20px;bottom:20px;right:20px;display:flex;flex-direction:column;gap:6px"><span style="${SERIF};font-size:34px;line-height:.95">Publicar proyecto</span><span style="font-size:13px;line-height:1.45;color:#C9C2B8;max-width:220px">Juego, mod, app o recurso con capturas, video e instrucciones.</span><span style="margin-top:auto;align-self:flex-start;height:40px;padding:0 16px;border-radius:20px;display:flex;align-items:center;gap:8px;background:${A};color:#0B0A0C;font-size:13px;font-weight:600">Empezar${ic(P.arrow, 16, 1.8)}</span></span>
</button>
${titSec('Últimos 30 días')}
<div class="v3-rise" style="margin-top:14px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:1px solid rgba(255,255,255,.08);border-bottom:1px solid rgba(255,255,255,.08)">${k(t ? nfmt(t.vistas) : '—', 'Vistas', 'none')}${k(t ? nfmt(t.descargas) : '—', 'Descargas efectivas', '1px solid rgba(255,255,255,.08)')}${k(t ? nfmt(t.apoyos) : '—', 'Apoyos', '1px solid rgba(255,255,255,.08)')}</div>
${titSec('Mis publicaciones', T.publicaciones ? `${pubs.length} publicaci${pubs.length === 1 ? 'ón' : 'ones'}` : '')}
<div style="margin-top:14px;display:flex;flex-direction:column;gap:10px">${!T.publicaciones ? `<p style="margin:0;font-size:14px;color:#A39C93">Cargando…</p>` : !pubs.length ? `<p style="margin:0;font-size:14px;line-height:1.5;color:#A39C93">Todavía no has publicado nada. Empieza con «Publicar proyecto».</p>` : pubs.slice(0, 6).map(x => { const e = ESTADO_PUB[x.status] || [String(x.status || '').toUpperCase(), '#A39C93', 'rgba(255,255,255,.05)']; return `<button class="v3-press" data-a="${x.status === 'aprobado' ? 'abrir' : 'mi-perfil'}" data-id="${esc(x.id)}" style="${BTN};display:flex;align-items:center;gap:14px;width:100%;padding:10px;border-radius:20px;background:#0F0E13;color:#F4F1EC;text-align:left;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07)"><img src="${esc(img(x.image, 'c_fill,g_auto,w_160,h_160,q_auto,f_auto'))}" alt="" onerror="this.onerror=null;this.src=window.UG_PH||''" style="flex:none;width:64px;height:64px;border-radius:14px;object-fit:cover"><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px"><span style="${SERIF};font-size:22px;line-height:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.title)}</span><span style="font-size:12px;color:#8E8880">${esc(cat(x.category))} · ${nfmt(x.totalDescargas)} descargas</span></span><span style="flex:none;padding:5px 9px;border-radius:999px;font-size:10px;font-weight:600;letter-spacing:.06em;color:${e[1]};background:${e[2]}">${esc(e[0])}</span></button>`; }).join('')}</div>
${titSec('Más herramientas')}
<nav class="v3-rise" aria-label="Herramientas" style="margin-top:8px;display:flex;flex-direction:column">${filas.map(fila).join('')}</nav>
</div>`;
  }
  async function cargarTools() {
    if (!yo()) return;
    const r = await jget('/economia/mis-estadisticas?dias=30', 10000);
    S.tools = r.ok && r.d.success !== false ? { totales: r.d.totales, publicaciones: r.d.publicaciones || [] } : { publicaciones: [] };
    if (S.screen === 'tools') pintar({ sinAnim: true, mantener: true });
  }

  // ── 9 · Panel Business (datos reales del espacio: /business/me, analítica y miembros) ──
  function negocio() {
    const B = S.biz || {}, w = B.ws, an = B.an, t = an && an.totales, mi = (B.miembros || []).filter(m => m.estado === 'activo' && m.usuario);
    const UC_USD = 0.02;
    const kpi = (k, v, dsc, dc) => `<div style="padding:16px;border-radius:20px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07);display:flex;flex-direction:column;gap:6px"><span style="font-size:11.5px;color:#A39C93">${k}</span><span style="${SERIF};font-size:34px;line-height:.95">${v}</span><span style="font-size:11.5px;color:${dc || '#A39C93'}">${dsc}</span></div>`;
    const kpis = t ? [
      ...(an.ingresos && t.gananciaUsd !== undefined ? [kpi('Ingresos', lurs(t.gananciaUsd / UC_USD), `Lurs · últimos ${an.dias} días`, A)] : []),
      kpi('Descargas efectivas', nfmt(t.descargas), `Últimos ${an.dias} días`),
      kpi('Vistas', nfmt(t.vistas), 'Ficha, Explorar y Nexa'),
      kpi('Apoyos', nfmt(t.apoyos), `Últimos ${an.dias} días`),
    ].slice(0, 4) : [];
    const pubs = an ? [...(an.publicaciones || [])].sort((a, b) => (b.descargas - a.descargas) || (b.vistas - a.vistas)).slice(0, 3) : [];
    const max = Math.max(1, ...pubs.map(x => x.vistas || 0));
    const barra = (v, c) => `<span style="height:4px;border-radius:2px;background:rgba(255,255,255,.08);overflow:hidden"><span style="display:block;height:100%;width:${Math.max(3, Math.round((v || 0) / max * 100))}%;background:${c};border-radius:2px"></span></span>`;
    const porId = new Map(items().map(i => [i._id, i]));
    const filas = [
      { a: 'bz', data: ' data-k="servicios"', label: 'Servicios', sub: 'Todo lo que incluye Lurveta Business', path: P.people },
      { a: 'bz', data: ' data-k="proyectos"', label: 'Proyectos', sub: 'Agrupa tus publicaciones y mira cómo rinden', path: P.grid },
      { a: 'bz', data: ' data-k="archivos"', label: 'Archivos', sub: 'Almacenamiento y revisión antivirus', path: 'M12 3L4.5 6v6c0 4.5 3.2 7.7 7.5 9 4.3-1.3 7.5-4.5 7.5-9V6z' },
      { a: 'bz', data: ' data-k="equipo"', label: 'Equipo', sub: 'Miembros, roles e invitaciones', path: P.user },
      { a: 'bz', data: ' data-k="analitica"', label: 'Analítica', sub: 'Vistas, descargas e ingresos', path: P.chart },
      { a: 'bz', data: ' data-k="planes"', label: 'Planes Business', sub: 'Tu plan, lo que incluye y lo que pagas', path: 'M4 17L3 7l5 4 4-6 4 6 5-4-1 10zM5 20h14' },
      { a: 'bz', data: ' data-k="historial"', label: 'Historial', sub: 'Quién hizo qué en este espacio', path: P.doc },
    ];
    const nombres = mi.map(m => m.usuario);
    return `${halo()}<div style="position:relative;padding:18px 24px 48px">
${cabLateral('BUSINESS')}
<h1 class="v3-rise" style="margin:28px 0 0;${SERIF};font-weight:400;font-size:50px;line-height:.95;letter-spacing:-.02em;animation-delay:.06s">El panel de <em style="color:${A}">tu marca.</em></h1>
<p class="v3-rise" style="margin:10px 0 0;font-size:14px;line-height:1.5;color:#A39C93;animation-delay:.1s">${w ? `${esc(w.nombre || 'Tu espacio')}${mi.length ? ` · ${mi.length} persona${mi.length === 1 ? '' : 's'} en el equipo` : ''}` : B.cargado ? 'Activa la cuenta Business en tu perfil para crear tu espacio.' : 'Cargando…'}</p>
${kpis.length ? `<div class="v3-rise" style="margin-top:22px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;animation-delay:.14s">${kpis.join('')}</div>` : ''}
${pubs.length ? `${titSec('Por publicación', `${an.dias} días`)}<div class="v3-rise" style="margin-top:14px;display:flex;flex-direction:column;gap:10px">${pubs.map(x => { const it = porId.get(x.id); return `<div style="padding:14px;border-radius:20px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07)"><span style="display:flex;align-items:center;gap:12px">${it?.image ? `<img src="${esc(img(it.image, 'c_fill,g_auto,w_120,h_120,q_auto,f_auto'))}" alt="" style="flex:none;width:44px;height:44px;border-radius:12px;object-fit:cover">` : ''}<span style="flex:1;min-width:0;${SERIF};font-size:22px;line-height:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.title)}</span>${an.ingresos && x.gananciaUsd !== undefined ? `<span style="font-size:13px;font-weight:600;color:${A}">${lurs(x.gananciaUsd / UC_USD)} Lurs</span>` : ''}</span><span style="margin-top:12px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${[['Vistas', x.vistas, 'rgba(244,241,236,.55)'], ['Descargas', x.descargas, '#B3A8FF'], ['Apoyos', x.apoyos, A]].map(([k, v, c]) => `<span style="display:flex;flex-direction:column;gap:5px"><span style="font-size:15px;font-weight:600">${nfmt(v)}</span>${barra(v, c)}<span style="font-size:10.5px;color:#A39C93">${k}</span></span>`).join('')}</span></div>`; }).join('')}</div>` : ''}
${w ? `${titSec('Equipo')}<div class="v3-rise" style="margin-top:12px;display:flex;align-items:center;gap:12px;padding:14px;border-radius:20px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07)"><span style="display:flex">${mi.slice(0, 4).map(m => `<span data-av="${esc(m.usuario)}" style="width:40px;height:40px;margin-right:-10px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#1E1B22;font-size:12px;font-weight:600;box-shadow:0 0 0 3px #0F0E13">${esc(iniciales(m.usuario))}</span>`).join('')}</span><span style="flex:1;min-width:0;padding-left:14px;font-size:13px;color:#C9C2B8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(nombres.length > 2 ? `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}` : nombres.join(' y ') || 'Solo tú')}</span><button type="button" class="v3-press" data-a="bz" data-k="equipo" style="${BTN};flex:none;height:40px;padding:0 14px;border-radius:20px;display:flex;align-items:center;background:transparent;color:#F4F1EC;font-size:13px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)">Invitar</button></div>` : ''}
<div class="v3-rise" style="position:relative;margin-top:14px;padding:20px;border-radius:24px;overflow:hidden;background:#0D0C11;box-shadow:inset 0 0 0 1px rgba(167,155,255,.25)"><div aria-hidden="true" style="position:absolute;right:-70px;top:-70px;width:220px;height:220px;background:radial-gradient(closest-side,rgba(140,120,255,.25),rgba(140,120,255,0))"></div><span style="position:relative;display:flex;align-items:center;gap:8px;font-size:11px;font-weight:600;letter-spacing:.2em;color:#B3A8FF">${ic('M12 3L4.5 6v6c0 4.5 3.2 7.7 7.5 9 4.3-1.3 7.5-4.5 7.5-9V6z', 18)}PRÓXIMAMENTE</span><span style="position:relative;display:block;margin-top:10px;${SERIF};font-size:30px;line-height:1">Shield Cloud</span><span style="position:relative;display:block;margin-top:8px;font-size:13px;line-height:1.5;color:#A39C93">Seguridad para tus proyectos, dentro de tu plan Business.</span></div>
<nav class="v3-rise" aria-label="Más de Business" style="margin-top:14px;display:flex;flex-direction:column">${filas.map(fila).join('')}</nav>
</div>`;
  }
  async function cargarBiz() {
    S.biz = { cargado: false };
    const me = await jget('/business/me', 9000);
    const w = me.ok ? (me.d.workspace || null) : null;
    S.biz = { cargado: true, ws: w };
    if (w && w.id) {
      const id = encodeURIComponent(w.id);
      const [an, mb] = await Promise.all([jget(`/business/ws/${id}/analitica?dias=30`, 10000), jget(`/business/ws/${id}/miembros`, 9000)]);
      if (an.ok) S.biz.an = an.d;
      if (mb.ok) S.biz.miembros = mb.d.miembros || [];
    }
    if (S.screen === 'business') pintar({ sinAnim: true, mantener: true });
  }

  // ── 10 · Ajustes ─────────────────────────────────────────────────────────────
  const interruptor = (on, a, k, label) => `<button role="switch" aria-checked="${on}" aria-label="${esc(label)}" data-a="${a}" data-k="${k}" style="${BTN};position:relative;flex:none;width:52px;height:32px;border-radius:16px;padding:0;background:${on ? A : 'rgba(255,255,255,.14)'};transition:background .35s ease"><span style="position:absolute;top:4px;left:${on ? '24px' : '4px'};width:24px;height:24px;border-radius:50%;background:#F4F1EC;box-shadow:0 4px 10px rgba(0,0,0,.5);transition:left .35s cubic-bezier(.2,.8,.2,1)"></span></button>`;
  const filaSw = (label, sub, sw) => `<div style="display:flex;align-items:center;gap:14px;min-height:62px;padding:0 4px;border-bottom:1px solid rgba(255,255,255,.07)"><span style="flex:1;display:flex;flex-direction:column;gap:2px"><span style="font-size:15px;font-weight:500">${esc(label)}</span><span style="font-size:12px;color:#8E8880">${esc(sub)}</span></span>${sw}</div>`;
  const rotulo = t => `<span class="v3-rise" style="display:block;margin-top:28px;font-size:11px;font-weight:600;letter-spacing:.2em;color:#A39C93">${t}</span>`;
  function ajustes() {
    const u = yo(), A2 = S.ajustes || {}, pr = A2.prefs, mus = !(window.UGMusica && window.UGMusica.silencio);
    const cuenta = u ? [
      { a: 'editar-perfil', label: 'Perfil público', sub: 'Foto, portada, biografía y enlaces', path: P.user },
      { a: 'pf', data: ' data-k="nombre"', label: 'Nombre de usuario', sub: '@' + u.toLowerCase(), path: P.user },
      { a: 'pf', data: ' data-k="email"', label: 'Correo', sub: 'Cambia el correo de tu cuenta', path: 'M3.5 6.5h17v11h-17zM3.5 7l8.5 6 8.5-6' },
      { a: 'pf', data: ' data-k="pass"', label: 'Contraseña', sub: 'Cámbiala cuando quieras', path: 'M14.5 9.5a4 4 0 11-3.6 5.7L4 21.5V18h2.5v-2.5H9l1.4-1.4M15.5 8.5h.01' },
      { a: 'pronto', data: ' data-x="La verificación en dos pasos"', label: 'Verificación en dos pasos', sub: 'Un código extra al entrar', path: 'M6 11h12v9.5H6zM8.5 11V8a3.5 3.5 0 017 0v3', badge: 'PRÓXIMAMENTE' },
      { a: 'pronto', data: ' data-x="Ver tus sesiones abiertas"', label: 'Sesiones abiertas', sub: 'Dispositivos con tu cuenta abierta', path: P.device, badge: 'PRÓXIMAMENTE' },
      { a: 'business', label: 'Tipo de cuenta', sub: 'Personal o Business', path: 'M4 17L3 7l5 4 4-6 4 6 5-4-1 10zM5 20h14' },
      { a: 'pronto', data: ' data-x="Cambiar el idioma y la región"', label: 'Idioma y región', sub: 'Español · Colombia', path: P.compass, badge: 'PRÓXIMAMENTE' },
      { a: 'push', label: 'Avisos en el celular', sub: A2.pushOn ? 'Activados en este dispositivo' : 'Notificaciones push', path: P.bell },
      ...(window.UpGamesPWA && !matchMedia('(display-mode: standalone)').matches ? [{ a: 'desc', data: ' data-k="instalar-app"', label: 'Instalar la app', sub: 'Lurveta en tu pantalla de inicio', path: P.device }] : []),
    ] : [
      { a: 'entrar', label: 'Iniciar sesión', sub: 'Para cambiar tu cuenta y tus avisos', path: P.user },
      ...(window.UpGamesPWA && !matchMedia('(display-mode: standalone)').matches ? [{ a: 'desc', data: ' data-k="instalar-app"', label: 'Instalar la app', sub: 'Lurveta en tu pantalla de inicio', path: P.device }] : []),
    ];
    const notifs = [['social', 'Seguidores y comentarios', 'Seguidores, comentarios y logros'], ['mensajes', 'Mensajes', 'Chats privados'], ['publicaciones', 'Creadores que sigues', 'Cuando publican algo nuevo'], ['anuncios', 'Novedades de Lurveta', 'Anuncios y actualizaciones']];
    const legal = [
      { a: 'href', data: ' data-u="./terminos_condiciones.html"', label: 'Términos y condiciones', sub: 'Versión vigente', path: P.doc },
      { a: 'href', data: ' data-u="./politica-privacidad.html"', label: 'Política de privacidad', sub: 'Qué guardamos y por qué', path: 'M12 3L4.5 6v6c0 4.5 3.2 7.7 7.5 9 4.3-1.3 7.5-4.5 7.5-9V6z' },
      { a: 'pronto', data: ' data-x="La página de estados del sistema"', label: 'Estados del sistema', sub: 'Sin conexión, 404 y mantenimiento', path: 'M2.5 9a14 14 0 0119 0M5.5 12.5a9.5 9.5 0 0113 0M8.5 16a5 5 0 017 0M12 19.5h.01', badge: 'PRÓXIMAMENTE' },
    ];
    return `${halo()}<div style="position:relative;padding:18px 24px 48px">
${cabLateral('AJUSTES')}
<h1 class="v3-rise" style="margin:28px 0 0;${SERIF};font-weight:400;font-size:52px;line-height:.95;letter-spacing:-.02em;animation-delay:.06s">Ajustes</h1>
${rotulo('CUENTA')}
<nav class="v3-rise" aria-label="Cuenta" style="margin-top:4px;display:flex;flex-direction:column">${cuenta.map(fila).join('')}</nav>
${u ? `${rotulo('NOTIFICACIONES')}<div class="v3-rise" style="margin-top:4px;display:flex;flex-direction:column">${notifs.map(([k, l, sub]) => filaSw(l, sub, interruptor(pr ? pr[k] !== false : true, 'pref', k, l))).join('')}</div>` : ''}
${u ? `${rotulo('PRIVACIDAD')}<div class="v3-rise" style="margin-top:4px;display:flex;flex-direction:column">${[['Perfil público', 'Cualquiera puede ver tu perfil', 'El perfil privado'], ['Mostrar mi actividad', 'Lo que descargas y comentas', 'Ocultar tu actividad']].map(([l, sub, x]) => filaSw(l, sub, `<button type="button" data-a="pronto" data-x="${x}" style="${BTN};flex:none;padding:5px 9px;border-radius:999px;background:rgba(242,166,90,.14);color:${A};font-size:9.5px;font-weight:700;letter-spacing:.08em">PRÓXIMAMENTE</button>`)).join('')}</div>` : ''}
${rotulo('APARIENCIA')}
<div class="v3-rise" role="group" aria-label="Tema" style="margin-top:12px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:4px;border-radius:16px;background:#100F14;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)">${[['Oscuro', true], ['Claro', false], ['Sistema', false]].map(([l, on]) => `<button type="button" ${on ? '' : `data-a="pronto" data-x="El tema ${l.toLowerCase()}"`} aria-pressed="${on}" style="${BTN};height:42px;border-radius:12px;font-size:13.5px;font-weight:500;background:${on ? '#F4F1EC' : 'transparent'};color:${on ? '#0B0A0C' : '#E8E2D9'}">${l}</button>`).join('')}</div>
<div class="v3-rise" style="margin-top:6px;display:flex;flex-direction:column">${filaSw('Música de fondo', 'Suena suave mientras navegas', interruptor(mus, 'musica', '1', 'Música de fondo'))}</div>
${rotulo('LEGAL')}
<nav class="v3-rise" aria-label="Legal" style="margin-top:4px;display:flex;flex-direction:column">${legal.map(fila).join('')}</nav>
${u ? `<button type="button" class="v3-press v3-rise" data-a="pronto" data-x="Eliminar tu cuenta desde aquí" style="${BTN};margin-top:28px;width:100%;height:50px;border-radius:16px;background:rgba(240,154,134,.08);color:#F09A86;font-size:14px;font-weight:500;box-shadow:inset 0 0 0 1px rgba(240,154,134,.3)">Eliminar mi cuenta <span style="margin-left:6px;font-size:9.5px;font-weight:700;letter-spacing:.08em;opacity:.85">· PRÓXIMAMENTE</span></button>` : ''}
</div>`;
  }
  async function cargarAjustes() {
    S.ajustes = S.ajustes || {};
    try { S.ajustes.pushOn = 'Notification' in window && Notification.permission === 'granted' && localStorage.getItem('ugn_push_on') === '1'; } catch (_) {}
    if (!yo()) return;
    const r = await jget('/push/prefs', 8000);
    if (r.ok && r.d.success) S.ajustes.prefs = r.d.prefs || {};
    if (S.screen === 'settings') pintar({ sinAnim: true, mantener: true });
  }

  // ── 11 · Blog ───────────────────────────────────────────────────────────────
  function blog() {
    const sec = S.blog, todas = sec ? [...(sec.destacadas || []), ...(sec.populares || []), ...(sec.recientes || []), ...(sec.nexus || [])] : [];
    const unicas = [...new Map(todas.map(e => [e.id, e])).values()];
    const lead = unicas.find(e => e.portada) || unicas[0];
    const recientes = (sec && sec.recientes && sec.recientes.length ? sec.recientes : unicas).filter(e => e !== lead).slice(0, 8);
    const meta = e => [e.blog, e.fecha ? new Date(e.fecha).toLocaleDateString('es', { day: 'numeric', month: 'short' }) : ''].filter(Boolean).join(' · ');
    const etiqueta = e => String((e.etiquetas || [])[0] || 'COMUNIDAD').toUpperCase().slice(0, 22);
    const leadHTML = lead ? `<a class="v3-press v3-rise" href="${esc(lead.url)}" style="position:relative;display:block;width:100%;height:340px;margin-top:22px;padding:0;border-radius:26px;overflow:hidden;background:#121116;color:#F4F1EC;text-align:left;text-decoration:none;box-shadow:0 40px 70px -30px rgba(0,0,0,1),inset 0 0 0 1px rgba(255,255,255,.08);animation-delay:.14s">
${lead.portada ? `<img src="${esc(img(lead.portada, 'c_fill,g_auto,w_900,h_900,q_auto,f_auto'))}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : ''}
<span style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,7,10,0) 30%,rgba(7,7,10,.95) 100%)"></span>
<span style="position:absolute;left:20px;top:20px;padding:5px 9px;border-radius:999px;background:${A};color:#0B0A0C;font-size:9px;font-weight:700;letter-spacing:.1em">${esc(etiqueta(lead))}</span>
<span style="position:absolute;left:20px;right:20px;bottom:20px;display:flex;flex-direction:column;gap:8px"><span style="${SERIF};font-size:34px;line-height:.98">${esc(lead.titulo)}</span><span style="font-size:12px;color:#B8B1A8">${esc(meta(lead))}</span></span>
</a>` : `<div class="v3-rise" style="margin-top:22px;height:340px;border-radius:26px;background:#100F14;box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)"></div>`;
    // Fija, como la de Nexa en el catálogo: la página de novedades de Lurveta y Nexa. No depende del servidor ni cuenta como entrada.
    const nuevoHTML = `<a class="v3-press v3-rise" data-lurveta-new href="/lurveta-new/" style="position:relative;display:block;width:100%;height:230px;margin-top:22px;border-radius:26px;overflow:hidden;background:#121116;color:#F4F1EC;text-align:left;text-decoration:none;box-shadow:0 30px 60px -30px rgba(0,0,0,1),inset 0 0 0 1px rgba(242,166,90,.32);animation-delay:.12s">
<img src="/lurveta-new/m/compartir.jpg" alt="" decoding="async" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">
<span style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,7,10,.1) 20%,rgba(7,7,10,.94) 100%)"></span>
<span style="position:absolute;left:20px;right:20px;bottom:20px;display:flex;align-items:flex-end;justify-content:space-between;gap:14px"><span style="${SERIF};font-size:32px;line-height:.98">Lo más nuevo de Lurveta y Nexa</span><span aria-hidden="true" style="flex:none;color:${A}">${ic(P.arrow, 22, 1.8)}</span></span>
</a>`;
    const filas = [
      { a: 'mis-blogs', label: 'Mis blogs', sub: 'Editor por bloques, temas y estadísticas', path: P.site },
      { a: 'legado', data: ' data-t="new"', label: 'La comunidad', sub: 'Notas, seguidos y temáticas', path: P.people },
      { a: 'href', data: ' data-u="./blogs-guia.html"', label: 'Guía para escribir', sub: 'Dominio propio, SEO y buenas prácticas', path: P.doc },
    ];
    return `<div style="position:relative;padding:0 24px 48px">
${header()}
<div style="margin-top:4px">${tabs('blog')}</div>
<h1 class="v3-rise" style="margin:26px 0 0;${SERIF};font-weight:400;font-size:52px;line-height:.95;letter-spacing:-.02em;animation-delay:.06s">Blog</h1>
<p class="v3-rise" style="margin:10px 0 0;font-size:14px;line-height:1.5;color:#A39C93;animation-delay:.1s">Guías, historias y noticias de los creadores.</p>
${nuevoHTML}
${leadHTML}
${recientes.length ? `${titSec('Recientes')}<div style="margin-top:14px;display:flex;flex-direction:column;gap:16px">${recientes.map((e, i) => `<a class="v3-press v3-rise" href="${esc(e.url)}" style="display:flex;gap:14px;align-items:center;width:100%;padding:0;background:none;color:#F4F1EC;text-align:left;text-decoration:none;animation-delay:${(0.1 + i * 0.06).toFixed(2)}s">${e.portada ? `<img src="${esc(img(e.portada, 'c_fill,g_auto,w_220,h_220,q_auto,f_auto'))}" alt="" loading="lazy" style="flex:none;width:104px;height:104px;border-radius:18px;object-fit:cover;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)">` : `<span style="flex:none;width:104px;height:104px;border-radius:18px;display:flex;align-items:center;justify-content:center;background:#121116;color:${A};box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)">${ic(P.doc, 26)}</span>`}<span style="display:flex;flex-direction:column;gap:6px;min-width:0"><span style="font-size:10px;font-weight:600;letter-spacing:.14em;color:${A}">${esc(etiqueta(e))}</span><span style="${SERIF};font-size:21px;line-height:1.05;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(e.titulo)}</span><span style="font-size:11.5px;color:#8E8880">${esc(meta(e))}</span></span></a>`).join('')}</div>` : ''}
<div class="v3-rise" style="margin-top:30px;${SERIF};font-size:28px">Para escribir</div>
<nav class="v3-rise" aria-label="Para escribir" style="margin-top:6px;display:flex;flex-direction:column">${filas.map(fila).join('')}</nav>
<div class="v3-rise" style="position:relative;margin-top:30px;padding:22px;border-radius:24px;overflow:hidden;background:linear-gradient(140deg,#1A120C 0%,#0E0C10 60%);box-shadow:inset 0 0 0 1px rgba(242,166,90,.22)"><div aria-hidden="true" style="position:absolute;right:-60px;top:-80px;width:240px;height:240px;background:radial-gradient(closest-side,rgba(242,166,90,.3),rgba(242,166,90,0))"></div><span style="position:relative;display:block;${SERIF};font-size:32px;line-height:1">Crea tu blog</span><span style="position:relative;display:block;margin-top:8px;font-size:13.5px;line-height:1.5;color:#C9C2B8">Editor por bloques, temas, dirección gratis y tu propio dominio.</span><a class="v3-press" href="./blog.html" style="position:relative;margin-top:16px;display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 18px;border-radius:22px;background:${A};color:#0B0A0C;font-size:14px;font-weight:600;text-decoration:none">Empezar${ic(P.arrow, 16, 1.8)}</a></div>
</div>`;
  }
  async function cargarBlog() {
    if (S.blog) return;
    const r = await jget('/blogs/descubrir', 10000);
    S.blog = r.ok && r.d.secciones ? r.d.secciones : { recientes: [] };
    if (S.screen === 'blog') pintar({ sinAnim: true, mantener: true });
  }

  // ── 12 · Video ──────────────────────────────────────────────────────────────
  function video() {
    const clips = items().filter(i => i.category === 'Video').slice(0, 13);
    const top = clips[0], resto = clips.slice(1);
    const filas = [
      { a: 'subir-video', label: 'Subir un video', sub: 'Hasta 100 MB · revisión antes de publicar', path: P.up },
      ...(yo() ? [{ a: 'mi-perfil', label: 'Mis videos', sub: 'Los que subiste, en tu perfil', path: P.play }] : []),
    ];
    const hero = top ? `<button class="v3-press v3-rise" data-a="clip" data-id="${esc(top._id)}" aria-label="Ver ${esc(top.title)}" style="${BTN};position:relative;display:block;width:100%;height:240px;margin-top:22px;padding:0;border-radius:26px;overflow:hidden;background:#121116;color:#F4F1EC;text-align:left;box-shadow:0 30px 60px -30px rgba(0,0,0,.95),inset 0 0 0 1px rgba(255,255,255,.07)">
<img src="${esc(img(top.image, 'c_fill,g_auto,w_900,h_520,q_auto,f_auto'))}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 40%">
<span style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,7,10,.2) 0%,rgba(7,7,10,.92) 100%)"></span>
<span style="position:absolute;left:18px;top:18px;display:flex;gap:6px"><span style="padding:5px 9px;border-radius:999px;background:${A};color:#0B0A0C;font-size:9px;font-weight:700;letter-spacing:.1em">DESTACADO</span></span>
<span style="position:absolute;top:16px;right:16px;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(7,7,10,.6);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)"><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="#F4F1EC"></path></svg></span>
<span style="position:absolute;left:20px;right:20px;bottom:20px;display:flex;flex-direction:column;gap:6px"><span style="${SERIF};font-size:32px;line-height:.98;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(top.title)}</span><span style="font-size:12px;color:#B8B1A8">@${esc(top.usuario)} · ${nfmt((top.vistas || 0) + (top.descargasEfectivas || 0))} vistas</span></span>
</button>` : `<div class="v3-rise" style="margin-top:22px;padding:34px 22px;border-radius:24px;background:#0F0E13;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07);display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px"><span style="${SERIF};font-size:30px;line-height:1">Aún no hay videos.</span><span style="font-size:14px;color:#A39C93">Sube el primero: tutoriales, gameplays o reseñas.</span></div>`;
    return `<div style="position:relative;padding:0 24px 48px">
${header()}
<div style="margin-top:4px">${tabs('video')}</div>
<h1 class="v3-rise" style="margin:26px 0 0;${SERIF};font-weight:400;font-size:52px;line-height:.95;letter-spacing:-.02em;animation-delay:.06s">Video</h1>
<p class="v3-rise" style="margin:10px 0 0;font-size:14px;line-height:1.5;color:#A39C93;animation-delay:.1s">Tutoriales, gameplays y reseñas de la comunidad.</p>
${hero}
${resto.length ? `${titSec('Clips', 'Recientes')}<div style="margin-top:14px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">${resto.map((c, i) => `<button class="v3-press v3-rise" data-a="clip" data-id="${esc(c._id)}" aria-label="Ver ${esc(c.title)}" style="${BTN};position:relative;width:100%;height:270px;padding:0;border-radius:20px;overflow:hidden;background:#121116;color:#F4F1EC;text-align:left;box-shadow:0 22px 40px -22px rgba(0,0,0,.95),inset 0 0 0 1px rgba(255,255,255,.07);animation-delay:${(0.12 + i * 0.07).toFixed(2)}s"><img src="${esc(img(c.image, 'c_fill,g_auto,w_420,h_560,q_auto,f_auto'))}" alt="" loading="lazy" onerror="this.onerror=null;this.src=window.UG_PH||''" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"><span style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,7,10,0) 40%,rgba(7,7,10,.95) 100%)"></span><span style="position:absolute;top:12px;right:12px;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(7,7,10,.6);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)"><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="#F4F1EC"></path></svg></span><span style="position:absolute;left:12px;right:12px;bottom:12px;display:flex;flex-direction:column;gap:4px"><span style="font-size:14px;font-weight:600;line-height:1.2;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(c.title)}</span><span style="font-size:11.5px;color:#B8B1A8">@${esc(c.usuario)} · ${nfmt((c.vistas || 0) + (c.descargasEfectivas || 0))} vistas</span></span></button>`).join('')}</div>` : ''}
<nav class="v3-rise" aria-label="Más de Video" style="margin-top:14px;display:flex;flex-direction:column">${filas.map(fila).join('')}</nav>
</div>`;
  }

  // ── Motor de pantallas ──────────────────────────────────────────────────────
  const PANT = { home: inicio, explore: explorar, nexa: nexaPantalla, detail: publicacion, profile: perfil, blog, video, page: pagina, economy: economia, tools: herramientas, settings: ajustes, business: negocio };
  let raiz, marco, saliendo = false, ultimaMain = null;
  function montar() {
    raiz = d.createElement('div'); raiz.id = 'v3app';
    raiz.innerHTML = '<p id="nxa-voz" aria-live="polite" style="position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap"></p><div id="v3-marco" class="ph"></div><button type="button" id="v3-volver" aria-label="Volver a Lurveta" hidden></button>';
    body.appendChild(raiz);
    marco = raiz.querySelector('#v3-marco');
    const vb = raiz.querySelector('#v3-volver'); vb.innerHTML = ic(P.back, 20);
    vb.addEventListener('click', salirDeLegado);
    marco.addEventListener('click', alClic);
    marco.addEventListener('submit', alEnviar);
    d.addEventListener('keydown', e => { if (e.key === 'Escape' && S.nxOye) { e.preventDefault(); callar(); } });
    marco.addEventListener('input', e => {
      if (e.target.id === 'nx-home') S.query = e.target.value;
      if (e.target.id === 'bz-q' && S.page && S.page.tipo === 'bz') { const q = e.target.value.toLowerCase().trim(); marco.querySelectorAll('[data-a="bz-proy"]').forEach(x => { x.style.display = !q || x.textContent.toLowerCase().includes(q) ? '' : 'none'; }); }
      if (e.target.id === 'seg-q' && S.page) { const q = (S.page.q = e.target.value).toLowerCase().trim(); marco.querySelectorAll('[data-a="perfil"][data-u]').forEach(x => { x.style.display = !q || x.dataset.u.includes(q) ? '' : 'none'; }); }
      if ((e.target.id === 'pa-det' || e.target.id === 'pa-msj') && S.page) (S.page.v || (S.page.v = {}))[e.target.id] = e.target.value;
      if (e.target.id === 'ep-bio') { const c = e.target.nextElementSibling; if (c) c.textContent = `${e.target.value.length} de 200`; }
    });
  }
  function pintar(o = {}) {
    const fn = PANT[S.screen] || inicio;
    if (S.nxOye && S.screen !== 'nexa') { S.nxOye = null; if (oido) { const x = oido; oido = null; x.cancelar(); } }   // salió con Atrás: el micrófono se apaga
    const main = d.createElement('main');
    main.className = 'v3-scr' + (SIDE.has(S.screen) ? ' v3-side' : '') + (o.sinAnim ? ' v3-noanim' : '');
    main.setAttribute('aria-label', { home: 'Inicio', explore: 'Explorar', nexa: 'Respuesta de Nexa', detail: S.detail ? S.detail.title : 'Publicación', profile: 'Menú del perfil', blog: 'Blog', video: 'Video', page: S.page ? S.page.titulo : 'Página', economy: 'Planes' }[S.screen] || 'Lurveta');
    const memo = o.restaurar && S.screen === 'explore' ? memExplorar : null;
    const y = memo ? memo.y : (o.mantener && ultimaMain && ultimaMain.isConnected ? ultimaMain.scrollTop : 0);
    // Las tiras horizontales (categorías, filtros) conservan su posición al repintar: antes volvían al inicio
    const tiras = o.mantener && ultimaMain && ultimaMain.isConnected ? [...ultimaMain.querySelectorAll('.v3-hs')].map(t => t.scrollLeft) : (memo ? memo.tiras : []);
    if (memo) explorarVolver = memo.n;
    const nx = d.getElementById('nx-q'), nxV = o.mantener && nx ? nx.value : '', nxF = o.mantener && nx && d.activeElement === nx;
    // Si una pantalla falla al dibujarse, se muestra un aviso con salida (antes quedaba todo en blanco)
    try { main.innerHTML = fn(); }
    catch (err) {
      try { console.error('[v3] pantalla', S.screen, err); } catch (_) {}
      main.innerHTML = `<div style="padding:120px 28px;display:flex;flex-direction:column;gap:16px;align-items:flex-start"><h1 style="${SERIF};font-weight:400;font-size:40px;line-height:1;margin:0">Algo no cargó.</h1><p style="margin:0;color:#B5AEA4;font-size:15px;line-height:1.5">Esta pantalla tuvo un problema. Vuelve al inicio e inténtalo de nuevo.</p><button data-a="ir" data-s="home" style="${BTN};height:46px;padding:0 20px;border-radius:23px;background:${A};color:#0B0A0C;font-size:14px;font-weight:600">Ir al inicio</button></div>`;
    }
    const fase = estadoNexa(), faseAntes = nxaFase, cambia = fase !== faseAntes;
    const sitioAntes = NX && fase && cambia ? NX.medir(marco) : null; nxaFase = fase;
    marco.querySelectorAll('main.v3-scr, .v3-flota').forEach(n => n.remove());
    marco.prepend(main);
    if (S.screen === 'explore') { marco.insertAdjacentHTML('beforeend', flotaNexa()); vigilarCatalogo(main); }
    if (S.screen === 'nexa') { marco.insertAdjacentHTML('beforeend', barraNexa(o.sinAnim)); const q = d.getElementById('nx-q'); if (nxV) q.value = nxV; if (nxF) q.focus(); }
    if (NX) { if (cambia) NX.fase(); if (sitioAntes && sitioAntes.aro) main.classList.add('nxa-llega'); NX.llenar(main); NX.ponerLado(raiz, fase === 'listo' ? '' : fase); if (fase === 'escribe') NX.ponerCursor(main.querySelector('#nx-actual')); }
    if (y) main.scrollTop = y;
    // Con conversación arriba, Nexa abre en la pregunta actual (lo anterior se ve subiendo)
    if (S.screen === 'nexa' && S.nxIrActual) { S.nxIrActual = false; const a = main.querySelector('#nx-actual'); if (a) main.scrollTop = Math.max(0, a.offsetTop - (parseInt(a.style.scrollMarginTop, 10) || 0)); }
    // El fondo de la cabecera de Nexa solo hace falta cuando pasa texto por debajo
    const cab = main.querySelector('.nxa-cab'), fondo = () => cab.classList.toggle('nxa-tapa', main.scrollTop > 8);
    if (cab) { fondo(); main.addEventListener('scroll', fondo, { passive: true }); }
    // El aro que se veía viaja a su sitio nuevo, y el punto vuelve al aro cuando la respuesta termina
    if (sitioAntes) { if (sitioAntes.cursor && fase === 'listo') NX.volverPunto(marco, sitioAntes.cursor); else NX.viajar(main, sitioAntes.aro, fase === 'oye' ? 800 : 650); }
    if (tiras.length) main.querySelectorAll('.v3-hs').forEach((t, i) => { if (tiras[i]) t.scrollLeft = tiras[i]; });
    ultimaMain = main;
    // Foco al contenido nuevo: el lector de pantalla anuncia la pantalla (antes el foco caía al body)
    if (!o.mantener && !o.sinFoco) { main.tabIndex = -1; try { main.focus({ preventScroll: true }); } catch (_) {} }
    html.dataset.v3 = S.screen;
  }
  // Repintar la misma pantalla: Explorar conserva las tarjetas ya cargadas y la posición
  const refrescar = () => { if (S.screen === 'explore') explorarVolver = explorarMostrados; pintar({ sinAnim: true, mantener: true }); };
  let memExplorar = null;   // al salir de Explorar: posición, tarjetas cargadas y tiras, para volver donde estabas
  // Ajuste de Jhonatan («al volver salta o se queda en bucle»): cada entrada del historial guarda la página o la
  // publicación que mostraba. Antes, Atrás volvía a pintar la última página abierta (bucle) o, si la publicación no
  // estaba en el catálogo cargado, saltaba al Inicio.
  const PAGS = new Map(), DETS = new Map();
  let pidSeq = 0;
  let salidaT = null, abrirT = null, ghostAbierto = null;
  // Anota la pantalla en el historial. Misma pantalla de primer nivel (otra pregunta a Nexa, tocar Explorar estando en
  // Explorar) reemplaza la entrada en vez de apilar otra: antes Atrás mostraba lo mismo varias veces.
  let reemplazarProx = false;   // la próxima navegación reemplaza la entrada actual (p. ej. tras eliminar una publicación)
  function anotar(screen, o = {}) {
    if (reemplazarProx) { o = { ...o, reemplazar: true }; reemplazarProx = false; }
    const st = { v3: screen, ...(o.id ? { id: o.id } : {}), ...(o.p ? { p: o.p } : {}) };
    if (screen === 'page' && S.page) { S.page._pid = S.page._pid || ++pidSeq; PAGS.set(S.page._pid, S.page); st.pid = S.page._pid; if (S.page.tipo === 'publicar' && S.pub) st.paso = S.pub.paso || 0; }
    if (screen === 'detail' && S.detail && S.detail._id) st.id = S.detail._id;
    const u = new URL(location.href);
    if (screen === 'detail' && st.id) u.searchParams.set('id', st.id); else u.searchParams.delete('id');
    u.searchParams.delete('tab');
    const cur = history.state || {};
    const igual = !o.apilar && cur.v3 === screen && screen !== 'page' && screen !== 'detail';
    try { history[igual || o.reemplazar ? 'replaceState' : 'pushState'](st, '', u.pathname + u.search + u.hash); } catch (_) {}
  }
  // Cancela una transición en curso (salida animada o tarjeta → publicación) para que la última navegación mande
  function cancelarTransicion() {
    if (salidaT) { clearTimeout(salidaT); salidaT = null; }
    if (abrirT) { clearTimeout(abrirT); abrirT = null; }
    if (ghostAbierto) { ghostAbierto.remove(); ghostAbierto = null; }
    saliendo = false;
    marco && marco.querySelectorAll('.v3-leave').forEach(n => n.classList.remove('v3-leave'));
  }
  function ir(screen, o = {}) {
    if (!PANT[screen]) screen = 'home';
    // Pantallas que piden sesión: se comprueba ANTES de tocar el historial (antes quedaba una entrada muerta y Atrás no hacía nada)
    if (!yo() && (screen === 'tools' || screen === 'business' || screen === 'economy')) {
      g('ugPedirSesion')?.(screen === 'tools' ? 'usar tus herramientas' : screen === 'business' ? 'usar Lurveta Business' : 'ver los planes');
      return;
    }
    const antes = S.screen;
    if (screen === 'detail' && antes === 'detail' && !o.forzar && !o.id) return;
    cancelarTransicion();
    if (antes === 'explore' && screen !== 'explore') { const m = marco && marco.querySelector('main.v3-scr'); if (m) memExplorar = { y: m.scrollTop, n: explorarMostrados, tiras: [...m.querySelectorAll('.v3-hs')].map(t => t.scrollLeft) }; }
    if (screen === 'detail' && S.detail && S.detail._id) DETS.set(S.detail._id, S.detail);
    if (!o.desdeHistoria) anotar(screen, o);
    if (screen !== 'detail' && screen !== 'page' && (antes === 'detail' || antes === 'page')) { seo(null); clearTimeout(vistaT); try { window.dispatchEvent(new Event('ug:detalle-cerrado')); } catch (_) {} }
    if (screen === 'profile') cargarSaldo();
    if (screen === 'tools') cargarTools();
    if (screen === 'settings') cargarAjustes();
    if (screen === 'business') cargarBiz();
    if (screen === 'economy') cargarEco();
    if (screen === 'blog') cargarBlog();
    // Volver a Explorar desde el historial: donde estabas, con lo que ya habías cargado
    const restaurar = !!o.desdeHistoria && screen === 'explore' && !!memExplorar;
    const cambiar = () => { salidaT = null; S.screen = screen; saliendo = false; pintar({ sinAnim: o.sinAnim, sinFoco: o.sinFoco, restaurar }); if (screen === 'home' && o.foco) setTimeout(() => d.getElementById('nx-home')?.focus(), 60); };
    const actual = marco.querySelector('main.v3-scr');
    if (quieto() || !actual || o.sinAnim || antes === screen) { cambiar(); return; }
    saliendo = true;
    actual.classList.add('v3-leave');
    marco.querySelector('.v3-flota')?.classList.add('v3-leave');
    salidaT = setTimeout(cambiar, 230);
  }

  function alClic(e) {
    const b = e.target.closest('[data-a]'); if (!b || !marco.contains(b)) return;
    const a = b.dataset.a;
    const item = () => S.detail;
    switch (a) {
      case 'ir': ir(b.dataset.s); break;
      case 'perfil': if (b.dataset.u) { abrirPerfil(b.dataset.u); break; } S.from = S.screen; ir('profile'); break;   // con data-u: el perfil de esa persona (Seguidores, Siguiendo)
      case 'volver': if (history.state && history.state.v3 && history.length > 1) history.back(); else ir(S.screen === 'page' ? 'detail' : (S.from && S.from !== S.screen ? S.from : 'home')); break;
      case 'banner-cerrar': { bannerVer = false; d.getElementById('v3-banner')?.replaceChildren(); const nv = d.getElementById('v3-nuevo'); if (nv) { nv.hidden = false; pintarNuevo(); } break; }
      case 'pregunta-nexa': ir('home', { foco: true }); break;
      case 'nexa-reintentar': preguntar(S.nexa.q); break;
      case 'nexa-sug': preguntar(b.dataset.q); break;
      case 'nexa-hablar': hablar(); break;
      case 'nexa-callar': callar(); break;
      case 'ver-todo': ir('explore'); break;
      case 'nexa-opciones': abrirEco2('nexa-mensajes'); break;
      case 'nexa-cuenta': g('ugPedirSesion')?.('hablar con Nexa'); break;
      case 'nexa-acc': nexaAccion((S.nexa.acciones || [])[+b.dataset.i]); break;
      case 'nexa-nueva': nuevaConversacion(b); break;
      case 'nexa-hist': abrirHistorial(); break;
      case 'nexa-hist-cerrar': S.nxVerHist = false; S.nxIrActual = true; pintar({ sinAnim: true }); break;
      case 'nexa-hist-borrar': if (confirm('¿Borrar todas tus conversaciones con Nexa? No se puede deshacer.')) nuevaConversacion(b); break;
      case 'nexa-copiar': { const c = b.parentElement && b.parentElement.querySelector('code'); if (c && navigator.clipboard) navigator.clipboard.writeText(c.textContent).then(() => { b.lastChild.textContent = 'Copiado'; setTimeout(() => { if (b.isConnected) b.lastChild.textContent = 'Copiar'; }, 1600); }, () => toastV3('No se pudo copiar')); break; }
      case 'filtro': { const k = b.dataset.k; if (k.startsWith('cat:')) S.filt.cat = S.filt.cat === k.slice(4) ? null : k.slice(4); else S.filt[k] = !S.filt[k]; refrescar(); break; }
      case 'filtros-reset': S.filt = {}; refrescar(); break;
      case 'cat': S.cat = b.dataset.k; explorarMostrados = 0; pintar({ sinAnim: true, mantener: true }); break;
      case 'abrir': { const it = items().find(i => i._id === b.dataset.id) || (S.nexa.items || []).find(i => (i._id || i.id) === b.dataset.id); if (it && it._id) abrirPublicacion(it, b); else if (b.dataset.id) abrirPorId(b.dataset.id, b); break; }
      case 'clip': { const it = items().find(i => i._id === b.dataset.id); if (window.UGVideos && it) window.UGVideos.abrir(it._id); else if (it) abrirPublicacion(it, b); break; }
      case 'cerrar': if (history.state && history.state.v3 === 'detail' && history.length > 1) history.back(); else ir(S.from && S.from !== 'detail' ? S.from : 'explore'); break;
      case 'guardar': if (item() && typeof fav === 'function') { Promise.resolve(fav(item()._id)).finally(() => setTimeout(refrescar, 350)); } break;
      case 'compartir': if (item() && typeof share === 'function') share(item()._id); break;
      case 'seguir': seguir(); break;
      case 'autor': if (item()) abrirPerfil(item().usuario); break;
      case 'perfil-tab': if (S.page) { S.page.tab = b.dataset.k; refrescar(); } break;
      case 'perfil-seguir': perfilSeguir(); break;
      case 'perfil-mensaje': if (S.page && S.page.u) location.href = `./chats.html?usuario=${encodeURIComponent(S.page.u)}`; break;
      case 'perfil-compartir': { const url = `${location.origin}/perfil-publico.html?usuario=${encodeURIComponent(yo())}`; if (navigator.share) navigator.share({ title: 'Mi perfil en Lurveta', url }).catch(() => {}); else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toastV3('Enlace de tu perfil copiado')).catch(() => toastV3(url)); break; }
      case 'seguidores': abrirSeguidores('seguidores'); break;
      case 'seg-tab': abrirSeguidores(b.dataset.k); break;
      case 'editar-perfil': abrirEditarPerfil(); break;
      case 'ep-tab': if (S.page) { S.page.v = { ...S.page.v, ...leerF() }; S.page.tab = b.dataset.k; refrescar(); } break;
      case 'ep-guardar': guardarPerfil(b); break;
      case 'ep-avatar': subirImagenPerfil('avatar'); break;
      case 'ep-banner': subirImagenPerfil('banner'); break;
      case 'chats': location.href = './chats.html'; break;
      case 'subir-video': abrirSubirVideo(); break;
      case 'bz': abrirBz(b.dataset.k); break;
      case 'bz-ir': case 'bz-estado': case 'bz-tab': case 'bz-dias': case 'bz-plan': case 'bz-nuevo': case 'bz-cancelar': case 'bz-inv': case 'bz-invitar': case 'bz-invitar-no': case 'bz-transferir': case 'bz-transferir-no': case 'bz-transferir-ok': case 'bz-proy': case 'bz-editar': case 'bz-guardar': case 'bz-archivar': case 'bz-invitar-ok': case 'bz-miembro': case 'bz-activar': case 'bz-inv-acc': case 'bz-cambiar-plan': bzAccion(b.dataset.a, b); break;
      case 'bz-noop': case 'bz-arch': break;
      case 'eco2': case 'eco2-planes': case 'mp-rec': case 'pl-sel': case 'pl-atras': case 'pl-pagar': case 'rd-dias': case 'rf-copiar': case 'rf-wa': case 'mis-reclamar': case 'rg-sel': case 'rg-regalar': case 'nx-lurs': eco2Accion(b.dataset.a, b); break;
      case 'vid-tipo': case 'vid-subir': case 'vid-mini': case 'vid-elegir': case 'vid-dest': case 'vid-publicar': videoAccion(b.dataset.a, b); break;
      case 'descargar': descargar(); break;
      case 'pg': abrirPagina(b.dataset.p); break;
      case 'compat': if (item()) abrirPubAcc('compat'); break;
      case 'apoyar': if (item()) abrirPubAcc('apoyar'); break;
      case 'coleccion': if (item()) { if (!yo()) { g('ugPedirSesion')?.('guardar en colecciones'); break; } if (item().usuario === yo()) abrirColeccion('agregar', null, item()._id); else toastV3('Las colecciones agrupan tus propias publicaciones. Guárdala en Favoritos.'); } break;
      case 'escribir': if (item()) location.href = './blog.html?juego=' + encodeURIComponent(item()._id); break;
      case 'caido': if (item()) abrirPubAcc('reportar', { motivo: 'caido' }); break;
      case 'reportar': if (item()) abrirPubAcc('reportar'); break;
      case 'res-est': if (S.page && S.page.form) { S.page.form.t = marco.querySelector('form[data-f="resena"] textarea')?.value; S.page.form.e = +b.dataset.k; refrescar(); } break;
      case 'res-func': if (S.page && S.page.form) { S.page.form.t = marco.querySelector('form[data-f="resena"] textarea')?.value; const v = b.dataset.k === '1'; S.page.form.f = S.page.form.f === v ? null : v; refrescar(); } break;
      case 'mi-perfil': if (yo()) abrirPerfil(yo()); else g('ugPedirSesion')?.('ver tu perfil'); break;
      case 'business': if (window.LurvetaBusiness) window.LurvetaBusiness.abrir(); else location.href = './business.html'; break;
      case 'notificaciones': abrirNotificaciones(); break;
      case 'notif-f': if (S.page) { S.page.filtro = b.dataset.k; refrescar(); } break;
      case 'notif': { const n = (S.page?.datos || []).find(x => x._id === b.dataset.id); if (n) { if (typeof ugnAbrir === 'function') ugnAbrir(n); else n.leida = true; refrescar(); } break; }
      case 'notif-vaciar': if (typeof ugnVaciar === 'function') Promise.resolve(ugnVaciar()).then(() => { if (S.page && typeof UGN !== 'undefined') { S.page.datos = UGN.lista; refrescar(); } }); break;
      case 'notif-todas': { (S.page?.datos || []).forEach(n => { n.leida = true; }); refrescar(); if (typeof ugnMarcarTodas === 'function') ugnMarcarTodas(); break; }
      case 'ajustes': ir('settings'); break;
      case 'movimientos': abrirMovimientos(); break;
      case 'recargar': abrirRecargar(); break;
      case 'retirar': abrirRetirar(); break;
      case 'rec-pk': if (S.page) { S.page.pk = b.dataset.k; refrescar(); } break;
      case 'rec-pagar': if (S.page && S.page.pk) { S.page.paso = 1; S.page.titulo = 'PAGO'; pasoPagoEnHistoria(); pintar({ sinAnim: false }); setTimeout(montarPagoV3, 60); } break;
      case 'rec-m': if (S.page && S.page.metodo !== b.dataset.k) {   // sin repintar: el formulario de pago ya montado no se toca
        S.page.metodo = b.dataset.k;
        marco.querySelectorAll('[data-a="rec-m"]').forEach(x => { const on = x.dataset.k === S.page.metodo; x.setAttribute('aria-pressed', on); x.style.background = on ? 'rgba(242,166,90,.1)' : '#0F0E13'; x.style.boxShadow = on ? 'inset 0 0 0 1.5px ' + A : 'inset 0 0 0 1px rgba(255,255,255,.08)'; const r = x.firstElementChild; if (r) { r.style.background = on ? A : 'transparent'; r.style.boxShadow = on ? 'none' : 'inset 0 0 0 1.5px rgba(255,255,255,.3)'; } });
        const el = d.getElementById('v3-pago'); if (el) el.dataset.m = S.page.metodo;
        const D3 = S.page.datos, sl = D3 && D3.paqs.find(x => x.id === S.page.pk), nt = d.getElementById('v3-com');
        if (sl && nt) { const pp2 = S.page.metodo === 'paypal', tt = pp2 ? sl.total?.paypal : sl.total?.tarjeta_mp; nt.textContent = `Incluye ${usdTxt((tt || sl.usd) - sl.usd)} de comisión de ${pp2 ? 'PayPal' : 'Mercado Pago'}: la paga quien compra, no el creador.`; }
      } break;
      case 'rec-atras': if (history.state && history.state.pago) { history.back(); break; } if (S.page) { try { window.UGPagos?.desmontar?.(d.getElementById('v3-pago')); } catch (_) {} S.page.paso = 0; S.page.titulo = 'RECARGAR'; pintar({ sinAnim: false }); } break;
      case 'ret-pedir': if (typeof pfSolicitarPago === 'function') Promise.resolve(pfSolicitarPago()).then(() => abrirRetirar()); break;
      case 'ret-metodo': abrirMetodoCobro(); break;
      case 'metodo-cobro': abrirMetodoCobro(); break;
      case 'mc-tipo': if (S.page) { S.page.v = { ...S.page.v, ...leerF(), 'mc-pass': '' }; S.page.tipoM = b.dataset.k; refrescar(); } break;
      case 'mc-guardar': guardarMetodoCobro(b); break;
      case 'mov-f': if (S.page) { S.page.filtro = b.dataset.k; refrescar(); } break;
      case 'pronto': toastV3(`${b.dataset.x || 'Esto'} llega pronto a Lurveta`); break;
      case 'favoritos': abrirFavoritos(); break;
      case 'coleccion-ver': case 'coleccion-nueva': case 'col-sel': case 'col-editar': case 'col-nueva-con': case 'col-compartir': case 'col-guardar': case 'col-borrar': case 'col-toggle': coleccionAccion(b.dataset.a, b); break;
      case 'pf': { const t = { nombre: 'cambiar-usuario', email: 'cambiar-correo', pass: 'cambiar-contrasena', repair: 'recuperar-publicaciones' }[b.dataset.k]; if (t) abrirCuenta(t); else if (typeof pfOpenSettings === 'function') { legado('profile'); const k = b.dataset.k; setTimeout(() => pfOpenSettings(k), 160); } break; }
      case 'cu-ok': case 'ce-ok': case 'ca-ok': case 'cc-enviar': case 'rp-detectar': case 'rp-usar': case 'rp-ok': cuentaAccion(b.dataset.a, b); break;
      case 'publicar': abrirPublicar(); break;
      case 'pub-cat': case 'pub-sig': case 'pub-atras': case 'pub-img': case 'pub-aloj': case 'pub-arc-quitar': case 'pub-plantilla': case 'pub-nexa-desc': case 'pub-nexa-rev': case 'pub-declara': case 'pub-enviar': pubAccion(b.dataset.a, b); break;
      case 'mp-gestionar': abrirMisPub('gestionar', b.dataset.id); break;
      case 'mis-pub': case 'mp-tab': case 'mp-ir': case 'mp-cat': case 'mp-dias': case 'mp-nivel': case 'mp-portada': case 'mp-nexa': case 'mp-guardar': case 'mp-prioridad': case 'mp-eliminar': case 'mp-pagar': misPubAccion(b.dataset.a, b); break;
      case 'mp-nada': break;
      case 'pa-motivo': case 'pa-monto': case 'pa-res': case 'pa-app': case 'pa-reportar': case 'pa-intentar': case 'pa-apoyar': case 'pa-compat': pubAccAccion(b.dataset.a, b); break;
      case 'desc': case 'av-pref': case 'av-activar': case 'av-desactivar': case 'av-prueba': descAccion(b.dataset.a, b); break;
      case 'push': abrirDesc('avisos-movil'); break;
      case 'push-viejo': if (S.ajustes?.pushOn) { if (typeof ugnAbrirPanel === 'function') { ugnAbrirPanel(); setTimeout(() => typeof ugnAjustes === 'function' && ugnAjustes(true), 200); } } else if (typeof ugnSuscribir === 'function') Promise.resolve(ugnSuscribir(false)).then(ok => { toastV3(ok ? 'Avisos activados en este celular' : 'No se pudieron activar los avisos aquí'); cargarAjustes(); }); break;
      case 'instalar': window.UpGamesPWA?.instalar?.(); break;
      case 'pref': { const k = b.dataset.k, P2 = (S.ajustes ||= {}).prefs ||= {}, v = P2[k] === false; P2[k] = v; refrescar(); fetch(`${API()}/push/prefs`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok()}` }, body: JSON.stringify({ [k]: v }) }).then(r => { if (!r.ok) throw 0; }).catch(() => { P2[k] = !v; refrescar(); toastV3('No se pudo guardar'); }); break; }
      case 'musica': { const M = window.UGMusica; if (M) { if (M.silencio || !M.sonando) M.play(); else M.silenciar(); setTimeout(refrescar, 60); } break; }
      case 'legado': legado(b.dataset.t, b.dataset.sec, b.dataset.anc); break;
      case 'ugx': { if (b.dataset.x === 'tienda') { toastV3('El estilo del perfil se retiró'); break; } const f = window.UGX && window.UGX[b.dataset.x]; if (typeof f === 'function') { if (b.dataset.x === 'tienda') { legado('profile'); setTimeout(() => f(), 120); } else f(); } break; }
      case 'mis-blogs': abrirMisBlogs(); break;
      case 'href': location.href = b.dataset.u; break;
      case 'registro': location.href = typeof ugUrlLogin === 'function' ? ugUrlLogin(true) : '/login.html?registro=1'; break;
      case 'entrar': location.href = typeof ugUrlLogin === 'function' ? ugUrlLogin(false) : '/login.html'; break;
      case 'salir': if (typeof pfLogout === 'function') pfLogout(); break;
    }
  }
  async function abrirPorId(id, el) {
    const r = await jget(`/items/${encodeURIComponent(id)}`, 8000);
    const it = r.ok ? (r.d && r.d._id ? r.d : r.d.item) : null;
    if (it && it._id) abrirPublicacion(it, el); else toastV3('No pude abrir esa publicación.');
  }
  function alEnviar(e) {
    const f = e.target.closest('form[data-f]'); if (!f) return;
    e.preventDefault();
    if (f.dataset.f === 'nexa') preguntar(f.querySelector('input[name="q"]').value);
    if (f.dataset.f === 'comentar') comentar(f);
    if (f.dataset.f === 'resena') enviarResena(f);
    if (f.dataset.f === 'ayuda') { const q = f.querySelector('input[name="q"]').value.trim(); if (q) preguntar('Ayuda de Lurveta: ' + q); }
  }
  async function comentar(f) {
    if (!yo()) { g('ugPedirSesion')?.('comentar'); return; }
    const t = f.querySelector('textarea').value.trim(), it = S.detail; if (!t || !it) return;
    const btn = f.querySelector('button[type="submit"]'); btn.disabled = true;
    try {
      const r = await fetch(`${API()}/comentarios`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok()}` }, body: JSON.stringify({ itemId: it._id, texto: t }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo publicar');
      toastV3('Comentario publicado');
      abrirPagina('comentarios', true);
    } catch (err) { toastV3(err.message || 'No se pudo publicar'); btn.disabled = false; }
  }
  async function seguir() {
    const it = S.detail; if (!it) return;
    if (!yo()) { g('ugPedirSesion')?.('seguir a creadores'); return; }
    try {
      const r = await fetch(`${API()}/usuarios/toggle-seguir/${encodeURIComponent(yo())}/${encodeURIComponent(it.usuario)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok()}` } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo');
      S.follow = !!j.siguiendo; refrescar();
      toastV3(j.siguiendo ? `Sigues a @${it.usuario}` : `Dejaste de seguir a @${it.usuario}`);
    } catch (err) { toastV3(err.message || 'No se pudo'); }
  }
  async function descargar() {
    const it = S.detail; if (!it) return;
    if (it.category === 'Video') { if (window.UGVideos) window.UGVideos.abrir(it._id); return; }
    if (S.dl === 'loading') return;
    const url = `${API()}/descargas/${it._id}`;
    if (it.linkStatus === 'caido') { abrirPubAcc('caido'); return; }   // diseño «enlace-caido»
    try { if (typeof marcarDescargada === 'function') marcarDescargada(it._id); } catch (_) {}
    window.open(url, '_blank', 'noopener');   // descarga directa: el servidor resuelve el destino por id
    S.dl = 'loading'; refrescar();
    setTimeout(() => { if (S.detail === it) { S.dl = 'done'; if (S.screen === 'detail') refrescar(); } }, quieto() ? 0 : 1750);
  }
  let toastT = null;
  function toastV3(msg) {
    marco.querySelector('.v3-aviso')?.remove();
    const t = d.createElement('div'); t.className = 'v3-aviso'; t.setAttribute('role', 'status'); t.textContent = msg;
    marco.appendChild(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 2000);
  }

  // Catálogo infinito
  let obs = null;
  function vigilarCatalogo(main) {
    obs?.disconnect();
    const s = main.querySelector('#v3-mas'); if (!s || !('IntersectionObserver' in window)) return;
    obs = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) masCatalogo(); }, { root: main, rootMargin: '600px' });
    obs.observe(s);
  }

  // ── Vistas de siempre (mientras se rehacen en la v3) ────────────────────────
  function legado(t, sec, anc) {
    if (!t) return;
    S.legado = true; html.classList.add('v3-legado');
    raiz.querySelector('#v3-volver').hidden = false;
    if (typeof switchTab === 'function') { yaEnLegado = true; switchTab(t); yaEnLegado = false; }
    if (sec) setTimeout(() => { if (t === 'economia' && window.LVE && typeof window.LVE.ir === 'function') window.LVE.ir(sec, anc); else d.querySelector(`#eco-subnav [data-sec="${sec}"]`)?.click(); }, 200);
    scrollTo(0, 0);
  }
  let yaEnLegado = false;
  function salirDeLegado() {
    S.legado = false; html.classList.remove('v3-legado');
    raiz.querySelector('#v3-volver').hidden = true;
    if (typeof currentTab !== 'undefined' && currentTab !== 'main' && typeof switchTab === 'function') { yaEnLegado = true; switchTab('main'); yaEnLegado = false; }
    if (!PANT[S.screen]) S.screen = 'home';
    pintar({ sinAnim: false });
  }
  addEventListener('ug:tab', e => {
    if (yaEnLegado) return;
    const t = e.detail;
    if (t === 'main') { if (S.legado) salirDeLegado(); }
    else if (!S.legado) { S.legado = true; html.classList.add('v3-legado'); raiz && (raiz.querySelector('#v3-volver').hidden = false); }
  });

  // ── Historia del navegador (atrás de Android) ───────────────────────────────
  // Ventanas de la interfaz antigua (ajustes del perfil, Nexa clásico): Atrás las cierra y devuelve el scroll
  function cerrarCapasViejas() {
    let cerro = false;
    try { if (typeof nxOpen !== 'undefined' && nxOpen && typeof nxClose === 'function') { nxClose(); cerro = true; } } catch (_) {}
    try { const m = d.getElementById('pf-settingsModal'); if (m && m.classList.contains('show') && typeof pfCloseSettings === 'function') { pfCloseSettings(); cerro = true; } } catch (_) {}
    if (cerro) { d.body.style.overflow = ''; d.body.classList.remove('nx-open'); }
    return cerro;
  }
  // Paso de pago (Planes, Recargar): queda en el historial. Atrás vuelve al paso anterior y desmonta el formulario
  // de Mercado Pago (antes sacaba de Planes entero y el formulario quedaba montado).
  function pasoPagoEnHistoria() { try { history.pushState({ ...(history.state || {}), pago: 1 }, '', location.href); } catch (_) {} }
  function salirDelPago() {
    const el = d.getElementById('v3-pago-plan') || d.getElementById('v3-pago');
    if (!el || !S.page || !(S.page.paso >= 1)) return false;
    try { window.UGPagos?.desmontar?.(el); } catch (_) {}
    S.page.paso = 0; if (S.page.titulo === 'PAGO') S.page.titulo = 'RECARGAR';
    pintar({ sinAnim: false });
    return true;
  }
  let saltos = 0, saltosT = 0;
  addEventListener('popstate', e => {
    const st = e.state || {};
    cancelarTransicion();
    cerrarCapasViejas();
    if (!st.pago && salirDelPago()) return;
    if (S.legado && !st.v3) return;
    if (S.legado) { S.legado = false; html.classList.remove('v3-legado'); raiz.querySelector('#v3-volver').hidden = true; if (typeof currentTab !== 'undefined' && currentTab !== 'main') { yaEnLegado = true; switchTab('main'); yaEnLegado = false; } }
    const scr = st.v3 || 'home';
    if (scr === 'detail') {
      const id = st.id || new URL(location.href).searchParams.get('id');
      const it = (S.detail && S.detail._id === id) ? S.detail : DETS.get(id) || items().find(i => i._id === id);
      if (it) { S.detail = it; ir('detail', { desdeHistoria: true, forzar: true }); } else if (id) jget(`/items/${encodeURIComponent(id)}`, 8000).then(r => { const x = r.ok ? (r.d && r.d._id ? r.d : r.d.item) : null; if (x && x._id) { S.detail = x; ir('detail', { desdeHistoria: true, forzar: true }); } else ir('home', { desdeHistoria: true }); }); else ir('home', { desdeHistoria: true });
      return;
    }
    if (scr === 'page') {
      const pg = st.pid ? PAGS.get(st.pid) : null;
      if (!pg) {
        // La página de esta entrada ya no existe (se recargó o el sistema cerró la app): se salta a la anterior en vez de
        // mostrar Inicio una y otra vez. Tope de saltos para no salir del sitio.
        const ahora = Date.now(); if (ahora - saltosT > 3000) saltos = 0; saltosT = ahora;
        if (++saltos <= 8 && history.length > 1) { history.back(); return; }
        if (S.detail) ir('detail', { desdeHistoria: true, forzar: true }); else ir('home', { desdeHistoria: true }); return;
      }
      // Ya publicada: los pasos de Publicar quedan atrás (antes Atrás mostraba «¡Ya está en camino!» varias veces)
      if (pg.tipo === 'publicar' && S.pub && S.pub.listo && st.paso != null && history.length > 1) { history.back(); return; }
      S.page = pg;
      if (pg.tipo === 'publicar' && S.pub && st.paso != null) { pubLeer(); S.pub.paso = st.paso; pg.titulo = `PUBLICAR · ${st.paso + 1} DE 4`; }
      ir('page', { desdeHistoria: true, sinAnim: S.screen === 'page' });
      try { marco.querySelector('main.v3-scr').scrollTop = 0; } catch (_) {}
      return;
    }
    ir(scr, { desdeHistoria: true });
  });

  // ── Teclado del celular: la barra de Nexa sube con él ───────────────────────
  if (window.visualViewport) {
    const vv = window.visualViewport;
    const ajustar = () => { const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop); raiz && raiz.style.setProperty('--v3-kb', kb > 80 ? kb + 'px' : '0px'); };
    vv.addEventListener('resize', ajustar); vv.addEventListener('scroll', ajustar);
  }

  // ── Arranque ────────────────────────────────────────────────────────────────
  function arrancar() {
    montar(); verSiNexaAbrio();
    const q = new URLSearchParams(location.search);
    const tabIni = typeof currentTab !== 'undefined' ? currentTab : 'main';
    // Al volver a la biblioteca desde otra página (Mensajes, Academy…) se recupera la pantalla en la que estabas
    const st0 = history.state || {}, volverA = ['profile', 'explore', 'economy', 'blog', 'video', 'tools', 'settings', 'business'].includes(st0.v3) && !q.get('v3') && !q.get('id') ? st0.v3 : '';
    try { history.replaceState({ ...st0, v3: volverA || 'home' }, '', location.pathname + location.search + location.hash); } catch (_) {}
    pintar();
    if (volverA) setTimeout(() => { if (!S.legado && S.screen === 'home') ir(volverA, { desdeHistoria: true, sinAnim: true }); }, 0);
    if (tabIni && tabIni !== 'main') { S.legado = true; html.classList.add('v3-legado'); raiz.querySelector('#v3-volver').hidden = false; }
    // Enlace directo a una pantalla del diseño (p. ej. ?v3=video desde la portada o el antiguo live.html)
    const colIni = q.get('coleccion'); if (colIni && /^[a-f\d]{24}$/i.test(colIni) && !S.legado) setTimeout(() => abrirColeccion('ver', colIni), 300);
    const pIni = q.get('v3');
    if (pIni && ['video', 'explore'].includes(pIni) && !S.legado) ir(pIni);
    if (pIni === 'mis-blogs' && !S.legado) setTimeout(abrirMisBlogs, 200);
    const sid = q.get('id');
    if (sid && /^[a-f\d]{24}$/i.test(sid)) {
      const abrirId = async () => {
        const it = items().find(i => i._id === sid);
        if (it) { S.from = 'home'; S.detail = it; try { const u = new URL(location.href); u.searchParams.delete('id'); history.replaceState({ v3: 'home' }, '', u.pathname + u.search + u.hash); } catch (_) {} ir('detail', { id: sid, sinAnim: true, forzar: true }); estadoSeguir(it); seo(it); }
        else abrirPorId(sid, null);
      };
      let intentos = 0;
      const esperar = () => { if (items().length || ++intentos > 20) abrirId(); else setTimeout(esperar, 200); };
      esperar();
    }
    // El catálogo llega por red: se repinta Explorar (y «Nuevo en Lurveta» en el Inicio) cuando cambia
    let firma = '';
    setInterval(() => {
      if (d.hidden) return;   // con la pestaña oculta no hay nada que repintar
      const l = items(), f = l.length + ':' + (l[0] && l[0]._id);
      if (f !== firma) { firma = f; if (S.screen === 'explore' || S.screen === 'video') refrescar(); else if (S.screen === 'home') pintarNuevo(); }
    }, 1200);
    addEventListener('storage', e => { if (e.key === 'token' || e.key === 'user_admin') refrescar(); });
    const engancharBiz = () => { if (window.LurvetaBusiness && window.LurvetaBusiness.alCambiar) window.LurvetaBusiness.alCambiar(() => { if (S.screen === 'profile') refrescar(); }); else setTimeout(engancharBiz, 500); };
    engancharBiz();
  }
  window.LurvetaV3 = { ir, abrir: abrirPublicacion, categoria: c => { if (S.legado) salirDeLegado(); S.cat = c && CATS.some(([k]) => k === c) ? c : 'todo'; explorarMostrados = 0; ir('explore'); }, preguntar, legado, cuenta: t => { if (S.legado) salirDeLegado(); abrirCuenta(t); }, planes: () => { if (S.legado) salirDeLegado(); abrirEco2('planes'); }, estado: () => ({ pantalla: S.screen, legado: S.legado }) };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', arrancar); else arrancar();
})();
