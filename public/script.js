// Imagen de respaldo local (antes via.placeholder.com, que dejó de existir: se veía la imagen rota)
window.UG_PH = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="#12141c"/><text x="160" y="98" font-family="sans-serif" font-size="18" font-weight="700" fill="#3a3f4d" text-anchor="middle">Lurveta</text></svg>');

// ═══════════════════════════════════════════════════════════
// LURVETA — BIBLIOTECA REDESIGN v3.0
// Mobile-first · App Store style
// ═══════════════════════════════════════════════════════════

const API_URL = window.UG_CONFIG?.API_URL || "https://api.lurveta.com";

// ── Sesión caducada o revocada: salir limpio en vez de quedar "conectado" con todo fallando ──
// (pasa al cambiar la contraseña en otro dispositivo, o cuando el token vence a los 30 días)
(function vigilarSesion() {
  const original = window.fetch.bind(window);
  let saliendo = false;
  window.fetch = async (input, init = {}) => {
    const r = await original(input, init);
    try {
      const url = typeof input === 'string' ? input : input?.url || '';
      const auth = init?.headers && (init.headers.Authorization || init.headers.authorization || (init.headers.get && init.headers.get('Authorization')));
      if (r.status === 401 && auth && url.startsWith(API_URL) && !saliendo) {
        const d = await r.clone().json().catch(() => ({}));
        if (['SESSION_REVOKED', 'TOKEN_EXPIRED', 'TOKEN_INVALID'].includes(d.code)) {
          saliendo = true;
          try { localStorage.removeItem('token'); localStorage.removeItem('user_admin'); sessionStorage.setItem('ug_sesion_msg', d.error || 'Vuelve a iniciar sesión'); } catch (_) {}
          location.replace('../login.html');
        }
      }
    } catch (_) {}
    return r;
  };
})();

// ── SAFE LOCALSTORAGE (modo incógnito estricto no rompe la app) ──────────
// Catálogo: portadas al ancho de la tarjeta, sin recortar (la tarjeta ya recorta con object-fit)
const CLD_TILE_FEED = 'c_limit,w_560,q_auto,f_auto', CLD_DESTACADA = 'c_limit,w_1100,q_auto,f_auto';
const LS = {
  get(k, fallback='') {
    try { return localStorage.getItem(k) ?? fallback; } catch(_) { return fallback; }
  },
  set(k, v) {
    try { localStorage.setItem(k, v); } catch(_) {}
  },
  remove(k) {
    try { localStorage.removeItem(k); } catch(_) {}
  },
  getJSON(k, fallback=null) {
    try { const r=localStorage.getItem(k); return r ? JSON.parse(r) : fallback; } catch(_) { return fallback; }
  },
  setJSON(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch(_) {}
  }
};

// ── INVITADOS ────────────────────────────────────────────
// Ver, buscar y descargar es libre. Interactuar (comentar, favoritos, seguir, reportar,
// publicar, comprar, chatear en lives y Nexa) pide una cuenta: se muestra una hoja
// que lleva al login y luego devuelve al usuario exactamente a donde estaba.
const ugSesion = () => !!(LS.get('token') && LS.get('user_admin'));
function ugUrlLogin(registro) {
  // La portada (/) es la biblioteca: vuelve a ./ ; las demás páginas viven en /public/
  const archivo = location.pathname.split('/').pop();
  const aqui = (location.pathname === '/' ? './' : './public/' + archivo) + location.search.replace(/[^\w=&%.~+?-]/g, '');
  return `/login.html?volver=${encodeURIComponent(aqui)}${registro ? '&registro=1' : ''}`;
}
// La caja se llama .ugs-caja: con .ugl chocaba con el diálogo legal (lurveta-legal.css), que la dejaba en opacity:0 y solo se veía el velo.
function ugPedirSesion(accion = 'interactuar') {
  if (ugSesion()) return true;
  let h = document.getElementById('ug-login-sheet');
  if (!h) {
    const st = document.createElement('style');
    st.textContent = `#ug-login-sheet{position:fixed;inset:0;z-index:99990;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.6);backdrop-filter:blur(4px)}
#ug-login-sheet .ugs-caja{width:min(440px,100%);background:#12141b;border:1px solid rgba(50,213,131,.25);border-radius:22px 22px 0 0;padding:22px 20px calc(22px + env(safe-area-inset-bottom));text-align:center;color:#e9ecf3;animation:uglUp .22s ease}
@media(min-width:600px){#ug-login-sheet{align-items:center}#ug-login-sheet .ugs-caja{border-radius:22px}}
@keyframes uglUp{from{transform:translateY(30px);opacity:0}}
#ug-login-sheet .ic{font-size:2.2rem}#ug-login-sheet h3{margin:6px 0 4px;font-size:1.15rem}#ug-login-sheet p{margin:0 0 16px;color:#A3A8B6;font-size:.9rem;line-height:1.45}
#ug-login-sheet a{display:block;padding:13px;border-radius:14px;font-weight:800;text-decoration:none;margin-top:8px;font-size:.95rem}
#ug-login-sheet .p{background:#32D583;color:#04110a}#ug-login-sheet .s{border:1px solid rgba(255,255,255,.14);color:#e9ecf3}
#ug-login-sheet button{margin-top:10px;background:none;border:0;color:#8a90a0;font-size:.85rem;padding:6px 12px;cursor:pointer}`;
    document.head.appendChild(st);
    h = document.createElement('div'); h.id = 'ug-login-sheet'; h.setAttribute('role', 'dialog'); h.setAttribute('aria-modal', 'true');
    h.setAttribute('aria-labelledby', 'ug-login-titulo');
    // Cerrar devuelve el foco a quien lo abrió; Escape cancela y Tab no sale del diálogo
    const cerrar = () => { h.remove(); const f = h._foco; h._foco = null; if (f?.isConnected) f.focus({ preventScroll: true }); };
    h.onclick = e => { if (e.target === h || e.target.dataset.cerrar !== undefined) cerrar(); };
    h.onkeydown = e => {
      if (e.key === 'Escape') { e.stopPropagation(); return cerrar(); }
      if (e.key !== 'Tab') return;
      const f = [...h.querySelectorAll('a,button')], i = f.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    };
  }
  if (!h.isConnected) h._foco = document.activeElement;
  h.innerHTML = `<div class="ugs-caja"><div class="ic">🎮</div><h3 id="ug-login-titulo">Crea tu cuenta gratis para ${escH(accion)}</h3>
    <p>Sin cuenta puedes ver y descargar todo. Con una cuenta además comentas, guardas favoritos, sigues creadores, chateas en los lives, publicas, ganas dinero y usas Nexa.</p>
    <a class="p" href="${ugUrlLogin(true)}">Crear cuenta gratis</a><a class="s" href="${ugUrlLogin(false)}">Ya tengo cuenta · Iniciar sesión</a>
    <button type="button" data-cerrar>Ahora no</button></div>`;
  document.body.appendChild(h);
  h.querySelector('a.p').focus({ preventScroll: true });
  return false;
}
window.ugPedirSesion = ugPedirSesion;
// ── Contador de Lurs en la cabecera (comprados + ganados; toca para recargar) ──
function ugContadorUC(total) {
  if (!ugSesion()) return;
  const acc = document.querySelector('.hdr-actions'); if (!acc) return;
  let b = document.getElementById('hdr-uc');
  if (!b) {
    b = document.createElement('button'); b.id = 'hdr-uc'; b.className = 'hdr-uc'; b.type = 'button'; b.title = 'Tus Lurs'; b.setAttribute('aria-label', 'Tus Lurs');
    b.onclick = () => { switchTab('economia'); setTimeout(() => { document.getElementById('eco-tienda')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); ecoAbrirTienda(); }, 350); };
    acc.insertBefore(b, acc.firstChild);
  }
  const pintar = t => { const n = Math.floor(t || 0); b.innerHTML = `<span class="hdr-uc-coin" aria-hidden="true"></span><span class="hdr-uc-txt"><b>${n >= 1e5 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : n.toLocaleString('es-CO')}</b><small>Lurs</small></span>`; };
  if (!b.firstChild) pintar(0);   // mientras llega el saldo, la píldora no queda vacía
  if (typeof total === 'number') return pintar(total);
  fetch(`${API_URL}/monedas/saldo`, { headers: { Authorization: `Bearer ${LS.get('token')}` } }).then(r => r.ok ? r.json() : null).then(d => d?.success && pintar(d.upcoins?.total ?? d.monedas)).catch(() => {});
}
window.ugContadorUC = ugContadorUC;
document.addEventListener('DOMContentLoaded', () => ugContadorUC());
window.addEventListener('ug:upcoins', () => ugContadorUC());


// Invitados: botón "Entrar" en la cabecera (en lugar de pedir cuenta para mirar)
document.addEventListener('DOMContentLoaded', () => {
  if (ugSesion()) return;
  const acc = document.querySelector('.hdr-actions');
  if (!acc || document.getElementById('hdr-entrar')) return;
  const a = document.createElement('a');
  a.id = 'hdr-entrar'; a.href = ugUrlLogin(false); a.textContent = 'Entrar';
  a.style.cssText = 'display:inline-flex;align-items:center;padding:0 14px;height:38px;border-radius:999px;background:#32D583;color:#04110a;font-weight:800;font-size:.85rem;text-decoration:none;white-space:nowrap';
  acc.appendChild(a);
});

// State
let todosLosItems = [];
let filteredItems = [];
let mapaUsuarios = {};
let currentItem = null;
let currentTab = 'main';
let activeCategory = '';
// «Recursos» no es una categoría del catálogo: reúne Ajustes (Herramientas) y Optimizacion
const ugEnCat = (i, c = activeCategory) => c === 'Recursos' ? (i.category === 'Ajustes' || i.category === 'Optimizacion') : i.category === c;
let reportItemId = null;
let currentObserver = null;

// ── PRELOADER ─────────────────────────────────────────────
(function initPreloader() {
  const fill = document.getElementById('pl-fill');
  const preloader = document.getElementById('preloader');
  let closed = false;

  // Animar barra con delays absolutos: 30% → 55% → 75%
  setTimeout(() => { if(!closed) fill.style.width='30%'; }, 0);
  setTimeout(() => { if(!closed) fill.style.width='55%'; }, 300);
  setTimeout(() => { if(!closed) fill.style.width='75%'; }, 700);

  // Antes arrancaba solo un tutorial de 54 pasos que bloqueaba la pantalla. Ahora la
  // ayuda es la Guía de inicio y pistas puntuales (upgames-guia.js), sin bloquear nada.
  function afterPreloader() {}

  window.closePreloader = function() {
    if(closed) return;
    closed = true;
    fill.style.width='100%';
    setTimeout(()=>{
      preloader.classList.add('hide');
      if(typeof startTutorial === 'function') afterPreloader();
    }, 80);
  };

  // Si no hay caché, mostrar mensaje de estado al usuario
  const hasCachedItems = (()=>{ try{ const r=localStorage.getItem('upgames_items_cache'); if(!r) return false; const {ts}=JSON.parse(r); return (Date.now()-ts) < 120000; }catch(_){ return false; } })();
  if(!hasCachedItems) {
    const sub = preloader.querySelector('.pl-sub');
    if(sub) {
      setTimeout(()=>{ if(!closed) sub.textContent='CONECTANDO CON EL SERVIDOR...'; }, 800);
      setTimeout(()=>{ if(!closed) sub.textContent='EL SERVIDOR PUEDE TARDAR HASTA 30s...'; }, 4000);
    }
  }

  setTimeout(()=>{ window.closePreloader && window.closePreloader(); }, 420);
})();

// (Se quitaron los "pings de despertar" no-cors: en Railway el backend no se
// duerme, el navegador descartaba su respuesta (CORP same-origin) y cada visita
// descargaba el catálogo y la lista de usuarios de más.)

// ── CACHE SYSTEM ──────────────────────────────────────────
const CACHE_KEY_ITEMS   = 'upgames_items_cache';
const CACHE_KEY_USERS   = 'upgames_users_cache';
const CACHE_TTL         = 10 * 60 * 1000; // 10 minutos

function cacheSet(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch(_) {}
}

function cacheGet(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const { ts, data } = JSON.parse(raw);
    if (Date.now() - ts > CACHE_TTL) return null;
    return data;
  } catch(_) { return null; }
}

// ── TOAST ─────────────────────────────────────────────────
// Ajustes (biblioteca.html) llama a showToast(msg, 'error'|'success'): no existía y cada aviso
// lanzaba un error silencioso (el usuario no veía si su cambio funcionó).
function showToast(msg, tipo) { toast((tipo === 'error' ? '⚠️ ' : tipo === 'success' ? '✅ ' : '') + msg, tipo === 'error' ? 3800 : 2600); }
function toast(msg, dur=2500) {
  const c = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className='toast'; t.textContent=msg;
  c.appendChild(t);
  setTimeout(()=>{
    t.classList.add('out');
    setTimeout(()=>t.remove(), 320);
  }, dur);
}

// ── CUSTOM CONFIRM (reemplaza confirm() nativo) ────────────
function customConfirm({ icon='⚠️', title='', msg='', okText='Confirmar', okDanger=false } = {}) {
  return new Promise(resolve => {
    const el = document.getElementById('custom-confirm');
    document.getElementById('cc-icon').textContent = icon;
    document.getElementById('cc-title').textContent = title;
    document.getElementById('cc-msg').textContent = msg;
    const okBtn = document.getElementById('cc-ok');
    okBtn.textContent = okText;
    okBtn.className = 'cc-btn confirm' + (okDanger ? ' danger' : '');
    el.classList.add('show');
    document.body.style.overflow = 'hidden';
    const close = (val) => {
      el.classList.remove('show');
      document.body.style.overflow = '';
      resolve(val);
    };
    okBtn.onclick = () => close(true);
    document.getElementById('cc-cancel').onclick = () => close(false);
    el.onclick = (e) => { if(e.target === el) close(false); };
  });
}

// ── FORMAT NUMBER ─────────────────────────────────────────
function fmt(n) {
  if(n>=1e6) return (n/1e6).toFixed(1)+'M';
  if(n>=1e3) return (n/1e3).toFixed(1)+'K';
  return n||'0';
}

// ── TIME AGO ──────────────────────────────────────────────
function timeAgo(d) {
  const diff = Date.now()-new Date(d).getTime();
  const m=Math.floor(diff/60000), h=Math.floor(m/60), days=Math.floor(h/24);
  if(m<1) return 'Ahora';
  if(m<60) return m+'m';
  if(h<24) return h+'h';
  if(days<7) return days+'d';
  return new Date(d).toLocaleDateString('es-ES',{day:'numeric',month:'short'});
}

// ── VERIFICATION BADGE ────────────────────────────────────
function getBadge(usuario) {
  const n = mapaUsuarios[usuario]||0;
  if(!n) return '';
  const cls = ['','lv1','lv2','lv3'][n]||'lv3';
  return `<ion-icon name="checkmark-circle" class="verificado-badge ${cls}" title="Verificado nivel ${n}"></ion-icon>`;
}

// ── AVATAR LETTER ─────────────────────────────────────────
function avatarLetter(str) {
  return (str||'?')[0].toUpperCase();
}

// ── YOUTUBE HELPERS ──────────────────────────────────────
function getYouTubeId(url) {
  if(!url) return null;
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|v\/))([-\w]{11})/i);
  return m ? m[1] : null;
}
function isYouTubeUrl(url) { return !!getYouTubeId(url); }
// ── Videos subidos ──
// Los teléfonos graban en formatos que el navegador no reproduce (3gp en Android, mov/hevc en iPhone…).
// Todo lo que está en /video/upload/ de Cloudinary es video, tenga la extensión que tenga, y se pide
// convertido a MP4 (H.264) cambiando la extensión: Cloudinary lo transcodifica y lo guarda.
const UG_VIDEO_EXT = /\.(mp4|webm|mov|m4v|avi|3gp|3g2|mkv|ogv|mpe?g|wmv|flv)(\?.*)?$/i;
const UG_CLD_VIDEO = /^https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\//i;
function ugEsVideoArchivo(url) { return !!url && (UG_VIDEO_EXT.test(url) || UG_CLD_VIDEO.test(url)); }
function ugVideoSrc(url) {
  const u = String(url || '');
  if (!UG_CLD_VIDEO.test(u) || /\.(mp4|webm)(\?.*)?$/i.test(u)) return u;
  return /\/[^/?]+\.[a-z0-9]{2,4}(\?.*)?$/i.test(u) ? u.replace(/\.[a-z0-9]{2,4}(\?.*)?$/i, '.mp4$1') : u + '.mp4';
}
// Miniatura de un video de Cloudinary (fotograma en el segundo 1)
function ugVideoThumb(url) {
  const u = String(url || '');
  if (!UG_CLD_VIDEO.test(u)) return '';
  const base = /\/[^/?]+\.[a-z0-9]{2,4}(\?.*)?$/i.test(u) ? u.replace(/\.[a-z0-9]{2,4}(\?.*)?$/i, '.jpg') : u + '.jpg';
  return base.replace('/video/upload/', '/video/upload/so_1,c_limit,w_960,q_auto/');
}
function isVideoUrl(url) {
  if(!url) return false;
  return ugEsVideoArchivo(url) || isYouTubeUrl(url);
}
function getYouTubeThumbnail(url) {
  const id = getYouTubeId(url);
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : null;
}
function getYouTubeEmbed(url, autoplay=0) {
  const id = getYouTubeId(url);
  return id ? `https://www.youtube.com/embed/${id}?autoplay=${autoplay}&mute=1&loop=1&playlist=${id}&controls=1&rel=0&playsinline=1` : null;
}

// ── TILE EXTRA BADGES — info por categoría ───────────────
function getTileExtras(item) {
  const ex = item.extraData || {};
  const cat = item.category || '';
  const badges = [];

  if(cat === 'Juego') {
    if(ex.plataforma) badges.push({ icon:'desktop-outline', text: ex.plataforma });
    if(ex.size)       badges.push({ icon:'archive-outline',  text: ex.size });
  } else if(cat === 'Mod') {
    if(ex['juego-base']) badges.push({ icon:'game-controller-outline', text: ex['juego-base'] });
    if(ex.version)       badges.push({ icon:'git-branch-outline', text: 'v' + ex.version });
  } else if(cat === 'Apps') {
    if(ex.so)      badges.push({ icon:'phone-portrait-outline', text: ex.so });
    if(ex.version) badges.push({ icon:'code-working-outline',   text: 'v' + ex.version });
    if(ex.size)    badges.push({ icon:'archive-outline',         text: ex.size });
  } else if(cat === 'Software') {
    if(ex.licencia) badges.push({ icon:'document-text-outline', text: ex.licencia });
    if(ex.so)       badges.push({ icon:'desktop-outline',        text: ex.so });
  } else if(cat === 'Ajustes') {
    if(ex['tipo-herramienta']) badges.push({ icon:'construct-outline', text: ex['tipo-herramienta'] });
    if(ex.compatible)          badges.push({ icon:'checkmark-circle-outline', text: ex.compatible });
  } else if(cat === 'Optimizacion') {
    if(ex['tipo-opt'])  badges.push({ icon:'speedometer-outline', text: ex['tipo-opt'] });
    if(ex.compatible)   badges.push({ icon:'checkmark-circle-outline', text: ex.compatible });
  } else if(cat === 'Video') {
    if(item.videoType) badges.push({ icon:'film-outline', text: item.videoType });
  }

  if(!badges.length) return '';
  return `<div class="tile-extras">
    ${badges.slice(0,2).map(b =>
      `<span class="tile-extra-badge"><ion-icon name="${b.icon}"></ion-icon>${escH(b.text)}</span>`
    ).join('')}
  </div>`;
}

// Nombre visible de cada categoría (el valor guardado en la BD no cambia)
const CAT_LABEL = { Ajustes:'Herramientas', Optimizacion:'Optimización', Juego:'Juego', Mod:'Mod', Apps:'App', Software:'Software', Video:'Video' };
const catLabel = c => CAT_LABEL[c] || c || 'General';

// ── SERIES POR PARTES ─────────────────────────────────────
// Un mod grande se publica en partes ("… parte 1", "… parte 2"). En el detalle
// se ve la parte siguiente; al descargar una parte se desbloquea la próxima.
// Cada parte es su propia publicación: cada descarga cuenta para el autor.
const SERIE_CACHE = new Map();
function partesDescargadas() { try { return new Set(JSON.parse(localStorage.getItem('ug_descargadas') || '[]')); } catch (_) { return new Set(); } }
function marcarDescargada(id) {
  try { const s = [...partesDescargadas()]; if (!s.includes(id)) { s.push(id); localStorage.setItem('ug_descargadas', JSON.stringify(s.slice(-3000))); } } catch (_) {}
}
const pareceParte = it => !!(it.serie?.clave || it.serieInfo || /\b(parte|part|pt|disco|disc|cd|vol)\.?\s*#?\s*(\d{1,3}|[ivx]{1,4})\b|[([]\s*\d{1,3}\s*(\/|de|of)\s*\d{1,3}\s*[)\]]/i.test(it.title || ''));
async function renderSerieDetalle(item) {
  const box = document.getElementById('ds-serie'); if (!box) return;
  box.style.display = 'none'; box.innerHTML = '';
  if (!item?._id || !pareceParte(item)) return;
  const clave = item.serie?.clave;
  let serie = clave && SERIE_CACHE.get(clave);
  if (!serie) {
    try { const r = await fetchTimeout(`${API_URL}/items/${item._id}/serie`, 8000); if (r.ok) serie = (await r.json()).serie; } catch (_) {}
    if (serie) SERIE_CACHE.set(serie.clave, serie);
  }
  if (!serie || currentItem?._id !== item._id) return;
  const partes = serie.partes, idx = partes.findIndex(p => p._id === item._id);
  if (idx < 0) return;
  const desc = partesDescargadas();
  const hechas = partes.filter(p => desc.has(p._id)).length;
  let ultima = -1; partes.forEach((p, i) => { if (desc.has(p._id)) ultima = i; });
  const visibleHasta = Math.min(partes.length - 1, Math.max(idx, ultima) + 1);
  const pct = Math.round(hechas / partes.length * 100);
  const filas = partes.slice(0, visibleHasta + 1).map((p, i) => {
    const n = p.serie?.parte || i + 1, hecha = desc.has(p._id), actual = i === idx, siguiente = i === visibleHasta && !hecha && !actual;
    const estado = actual ? '<span class="ds-serie-tag cur">Estás aquí</span>' : hecha ? '<span class="ds-serie-tag ok">✓ Descargada</span>' : siguiente ? '<span class="ds-serie-tag next">Siguiente</span>' : '';
    return `<button class="ds-serie-row ${actual ? 'cur' : ''} ${siguiente ? 'next' : ''}" data-i="${i}" ${actual ? 'disabled' : ''}>
      <span class="ds-serie-n">${hecha ? '✓' : n}</span><span class="ds-serie-t">Parte ${n}${p.linkStatus === 'caido' ? ' · ⚠️ enlace caído' : ''}</span>${estado}${actual ? '' : '<ion-icon name="chevron-forward"></ion-icon>'}</button>`;
  }).join('');
  const bloqueadas = partes.length - 1 - visibleHasta;
  box.innerHTML = `<div class="ds-serie">
    <div class="ds-serie-h"><ion-icon name="folder-open"></ion-icon><div><b>${escH(serie.base || 'Serie')}</b><small>Contenido dividido en ${partes.length} partes · ${fmt(serie.descargas || 0)} descargas en total</small></div></div>
    <div class="ds-serie-bar"><i style="width:${pct}%"></i></div><div class="ds-serie-prog">Has descargado ${hechas} de ${partes.length} partes</div>
    <div class="ds-serie-list">${filas}</div>
    ${bloqueadas > 0 ? `<div class="ds-serie-lock"><ion-icon name="lock-closed-outline"></ion-icon> ${bloqueadas} parte${bloqueadas > 1 ? 's' : ''} más: se desbloquean a medida que descargas</div>` : `<div class="ds-serie-lock ok"><ion-icon name="checkmark-done-outline"></ion-icon> Todas las partes disponibles</div>`}
  </div>`;
  box.style.display = '';
  box.querySelectorAll('.ds-serie-row:not([disabled])').forEach(b => b.addEventListener('click', () => {
    const p = partes[+b.dataset.i]; if (p) openDetail(todosLosItems.find(x => x._id === p._id) || p);
    document.querySelector('#detail-sheet .sheet-scroll')?.scrollTo?.({ top: 0, behavior: 'smooth' });
  }));
}

// Escapa texto de usuarios antes de meterlo en HTML (títulos, autores, URLs…).
// Antes los títulos se insertaban tal cual: un título con <img onerror> ejecutaba código en el catálogo.
const escH = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ── CREATE TILE ───────────────────────────────────────────
function createTile(item, isFeatured=false) {
  const ls = item.linkStatus || (item.reportes>=3?'revision':'online');
  // Serie por partes: el catálogo muestra el título base + "📁 N partes"
  const tituloT = item.serieInfo?.base || item.title;
  const isOnline = ls==='online';
  const statusLabel = ls==='online'?'Online':ls==='revision'?'Revisión':'Caído';
  const cat = item.category || 'General';
  const isVideo = cat === 'Video';

  // Para video: la imagen es la miniatura, el link es el video real
  const imgSrc = item.image || '';
  const isVid = !isVideo && ugEsVideoArchivo(imgSrc);
  // Portadas al tamaño de la tarjeta (antes se bajaba la imagen original completa)
  const media = isVid
    ? `<video data-src="${escH(ugVideoSrc(imgSrc))}" muted loop playsinline preload="none" class="lazy-vid"></video>`
    : `<img src="${escH(cldOpt(imgSrc, CLD_TILE_FEED))}"${cldSrcset(imgSrc, UG_SS_TILE, UG_SIZES_TILE)} alt="${escH(tituloT)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.removeAttribute('srcset');this.src=window.UG_PH">`;

  // Miniatura cuadrada de la portada: icono de la franja de cristal en las filas del inicio
  const iconoT = isVid ? (ugVideoThumb(imgSrc) || window.UG_PH) : isYouTubeUrl(imgSrc) ? getYouTubeThumbnail(imgSrc) : (imgSrc ? cldOpt(imgSrc, 'c_fill,w_96,h_96,g_auto,q_auto,f_auto') : window.UG_PH);
  const favIds = LS.getJSON('favoritos', []);
  const isFav = favIds.includes(item._id);
  const dl = item.descargasEfectivas||0;
  const lk = item.likesCount||0;
  const extraBadges = (item.serieInfo ? `<span class="tile-extra-badge tile-serie-badge"><ion-icon name="folder-open"></ion-icon>${Number(item.serieInfo.partes) || ''} partes</span>` : '') + getTileExtras(item);
  // Siempre hay una fila de etiquetas (vacía si no tiene): todas las tarjetas miden lo mismo
  const insignias = extraBadges.replace(/<div class="tile-extras">([\s\S]*)<\/div>\s*$/, '$1').trim();
  const extrasFila = insignias ? `<div class="tile-extras">${insignias}</div>` : '<div class="tile-extras tile-extras--vacia" aria-hidden="true"></div>';

  if(isFeatured) {
    const el = document.createElement('div');
    el.className='featured-tile';
    el.dataset.id=item._id;
    const ftMedia = isVid
      ? `<video data-src="${escH(ugVideoSrc(imgSrc))}" muted loop playsinline preload="none" class="lazy-vid"></video>`
      : `<img src="${escH(cldOpt(imgSrc, CLD_DESTACADA))}"${cldSrcset(imgSrc, UG_SS_GRANDE, '100vw')} alt="${escH(tituloT)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.removeAttribute('srcset');this.src=window.UG_PH">`;
    el.innerHTML=`
      <div class="thumb-wrap">${ftMedia}
        ${isVideo?'<div class="tile-video-overlay"><ion-icon name="play-circle"></ion-icon></div>':''}
      </div>
      <div class="ft-info">
        <div class="ft-badge">${isVideo?'▶ '+escH(item.videoType||'Video'):'⭐ Destacado'}</div>
        <div class="ft-title">${escH(tituloT)}</div>
        <div class="ft-meta">
          <div class="ft-user">@${escH(item.usuario||'Cloud')}${getBadge(item.usuario)}</div>
          ${lk?`<div class="ft-dl"><ion-icon name="heart"></ion-icon>${fmt(lk)}</div>`:''}
        </div>
      </div>`;
    el.addEventListener('click',()=>openDetail(item));
    tarjetaTeclado(el, item);
    return el;
  }

  const el = document.createElement('div');
  const catClass = cat.toLowerCase().replace('ó','o').replace('ó','o').replace(/[^a-z]/g,'');
  el.className = 'game-tile game-tile--' + catClass + (isVideo?' game-tile--video':'');
  el.dataset.id=item._id;
  if(item.usuario) el.dataset.u=String(item.usuario).toLowerCase();

  if(isVideo) {
    // Badge de duración — se guarda en extraData.duracion (formato "12:34")
    const duracion = item.extraData?.duracion || '';
    // YouTube-style card: thumbnail arriba, info abajo con avatar a la izquierda
    el.innerHTML=`
      <div class="thumb-wrap">
        ${media}
        <div class="tile-video-overlay"><ion-icon name="play-circle"></ion-icon></div>
        <div class="tile-status ${ls}"><span class="tile-status-dot"></span>${statusLabel}</div>
        <button class="tile-fav-quick ${isFav?'active':''}" data-id="${item._id}" title="Favorito" aria-label="${isFav?'Quitar de favoritos':'Añadir a favoritos'}">
          <ion-icon name="${isFav?'heart':'heart-outline'}"></ion-icon>
        </button>
        ${item.videoType?`<div class="tile-vid-type-badge">${escH(item.videoType)}</div>`:''}
        ${duracion?`<div class="tile-duration-badge">${escH(duracion)}</div>`:''}
      </div>
      <div class="tile-info tile-info--yt">
        <div class="tile-yt-avatar" data-av="${escH(item.usuario || '')}">${avatarLetter(item.usuario)}</div>
        <div class="tile-yt-body">
          <div class="tile-title">${escH(tituloT)}</div>
          <div class="tile-yt-meta">
            <span class="tile-user">@${escH(item.usuario||'Cloud')}${getBadge(item.usuario)}</span>
            ${vistasVideo(item)?`<span class="tile-yt-dot">·</span><span class="tile-yt-views"><ion-icon name="eye-outline"></ion-icon>${fmt(vistasVideo(item))}</span>`:''}
            ${lk?`<span class="tile-yt-dot">·</span><span class="tile-yt-likes"><ion-icon name="heart"></ion-icon>${fmt(lk)}</span>`:''}
            ${window.UGR?.estrellasTile(item)||''}
          </div>
        </div>
      </div>`;
  } else {
    el.innerHTML=`
      <div class="thumb-wrap">
        ${media}
        <div class="tile-status ${ls}">
          <span class="tile-status-dot"></span>${statusLabel}
        </div>
        <button class="tile-fav-quick ${isFav?'active':''}" data-id="${item._id}" title="Favorito" aria-label="${isFav?'Quitar de favoritos':'Añadir a favoritos'}">
          <ion-icon name="${isFav?'heart':'heart-outline'}"></ion-icon>
        </button>

      </div>
      <div class="tile-info">
        <img class="tile-icon" src="${escH(iconoT)}" alt="" aria-hidden="true" loading="lazy" decoding="async" onerror="this.style.visibility='hidden'">
        <div class="tile-body">
        <div class="tile-cat">${catLabel(cat)}${item.promocionado ? ' <span class="tile-promo" title="Su autor pagó para destacarla">Promocionado</span>' : ''}</div>
        ${extrasFila}
        <div class="tile-title">${escH(tituloT)}</div>
        <div class="tile-sub">${escH(catLabel(cat))} · @${escH(item.usuario||'Cloud')}</div>
        <div class="tile-meta">
          <span class="tile-st ${ls}" aria-hidden="true"><i></i>${statusLabel}</span>
          <div class="tile-avatar" data-av="${escH(item.usuario || '')}">${avatarLetter(item.usuario)}</div>
          <div class="tile-user">@${escH(item.usuario||'Cloud')}</div>
          ${dl?`<div class="tile-dl-count" title="${dl} descargas"><ion-icon name="cloud-download-outline"></ion-icon>${fmt(dl)}</div>`:''}
          ${lk?`<div class="tile-downloads"><ion-icon name="heart"></ion-icon>${fmt(lk)}</div>`:''}
          ${window.UGR?.estrellasTile(item)||''}
        </div>
        </div>
        <span class="tile-cta" aria-hidden="true">Obtener</span>
      </div>`;
  }

  el.addEventListener('click',(e)=>{
    if(e.target.closest('.tile-fav-quick')) return;
    openDetail(item);
  });
  el.querySelector('.tile-fav-quick').addEventListener('click',(e)=>{
    e.stopPropagation();
    fav(item._id);
  });
  tarjetaTeclado(el, item);
  return el;
}

// Teclado y lectores de pantalla: la tarjeta se enfoca con Tab y se abre con Enter o Espacio (como un botón).
// El corazón sigue siendo su propio botón: su Enter no abre la ficha porque solo cuenta si el foco está en la tarjeta.
function tarjetaTeclado(el, item) {
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', `${item.title || 'Publicación'} · ${catLabel(item.category)} · de @${item.usuario || 'Cloud'}`);
  el.addEventListener('keydown', e => {
    if (e.target !== el || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    openDetail(item);
  });
}

// ── VIDEO CARD — siempre abre el detail sheet ────────────
function toggleVideoCard(el, item) { openDetail(item); }
function expandVideoCard(el, item) { openDetail(item); }
function collapseVideoCard(el) { el.classList.remove('expanded'); }


// ══════════════════════════════════════════════════
// HERO CAROUSEL — muestra los 10 primeros items
// ══════════════════════════════════════════════════
let heroItems = [];
let heroIdx = 0;
let heroTimer = null;
let heroTouchStartX = 0;
let heroAutoplayPaused = false;
const HERO_MS = 5000;      // cada portada se muestra 5 s (la barra de progreso de la hoja de estilos usa el mismo tiempo)
let heroUltimoGesto = 0;   // último deslizamiento: el «click» que lo sigue no abre nada

function initHeroCarousel(items, isVideoMode) {
  // El carrusel hero de gran formato se retira del catálogo. Las filas y el carrusel editorial independiente siguen activos.
  heroStop(); heroItems = [];
  const removedHero = document.getElementById('hero-carousel');
  if (removedHero) removedHero.style.display = 'none';
  if (removedHero?.dataset.enabled !== 'true') return;
  // Controlador conservado para compatibilidad con módulos existentes.
  // En modo video: top 10 más vistos. En modo normal: primeros 6
  heroItems = items.slice(0, isVideoMode ? 10 : 6);
  if(heroItems.length < 2) {
    // Ocultar carousel cuando no hay suficientes items
    const carousel = document.getElementById('hero-carousel');
    if(carousel) carousel.style.display = 'none';
    return;
  }
  
  const carousel = document.getElementById('hero-carousel');
  const track    = document.getElementById('hero-track');
  const dotsEl   = document.getElementById('hero-dots');
  
  carousel.style.display = 'block';
  // Marcar visualmente el carousel según el modo
  carousel.classList.toggle('hero-video-mode', !!isVideoMode);
  track.innerHTML = '';
  dotsEl.innerHTML = '';

  heroItems.forEach((item, i) => {
    const slide = document.createElement('div');
    slide.className = 'hero-slide' + (isVideoMode ? ' hero-slide--video' : '');
    slide.dataset.id = item._id;

    const isYT  = isYouTubeUrl(item.image);
    const isMp4 = ugEsVideoArchivo(item.image);
    let mediaSrc = item.image;
    if(isYT) mediaSrc = getYouTubeThumbnail(item.image);

    const lk = item.likesCount || 0;
    const vistas = vistasVideo(item);

    // Insignia: «Mod recomendado», «App recomendada»… (el carrusel muestra lo mejor del catálogo)
    const badgeHTML = isVideoMode
      ? `<div class="hero-badge hero-badge--video"><ion-icon name="play-circle"></ion-icon> Video destacado</div>`
      : `<div class="hero-badge">${escH(heroInsignia(item.category))}</div>`;
    const dls = item.descargasEfectivas || 0;

    // Tipo de video (Tutorial, Gameplay, etc.)
    const vidTypeHTML = isVideoMode && item.videoType
      ? `<div class="hero-vid-type">${escH(item.videoType)}</div>`
      : '';

    slide.innerHTML = `
      <img src="${escH(cldOpt(mediaSrc, CLD_DESTACADA))}"${cldSrcset(mediaSrc, UG_SS_GRANDE, '(min-width: 1100px) 1100px, 100vw')} alt="${escH(item.title)}" loading="${i===0?'eager':'lazy'}"${i===0?' fetchpriority="high"':''} decoding="async"
           onerror="this.onerror=null;this.src=window.UG_PH">
      ${isYT || isMp4 || isVideoMode ? '<div class="yt-play-badge large"><ion-icon name="play-circle"></ion-icon></div>' : ''}
      <div class="hero-top">${badgeHTML}</div>
      <div class="hero-info">
        ${vidTypeHTML}
        <div class="hero-title">${escH(item.title)}</div>
        <div class="hero-meta">
          <span class="hero-user">por @${escH(item.usuario||'Cloud')}${getBadge(item.usuario)}</span>
          ${isVideoMode && vistas ? `<span class="hero-dl"><ion-icon name="eye-outline"></ion-icon>${fmt(vistas)}</span>` : ''}
          ${!isVideoMode && dls ? `<span class="hero-dl"><ion-icon name="cloud-download-outline"></ion-icon>${fmt(dls)}</span>` : ''}
          ${lk ? `<span class="hero-dl"><ion-icon name="heart"></ion-icon>${fmt(lk)}</span>` : ''}
        </div>
        <span class="hero-cta" aria-hidden="true">${isVideoMode ? 'Ver video<ion-icon name="play"></ion-icon>' : 'Descargar gratis<ion-icon name="download-outline"></ion-icon>'}</span>
      </div>`;

    // Click: se abre la entrada que se VE (heroIdx), no la que pase bajo el dedo durante el deslizamiento
    slide.addEventListener('click', () => {
      if(Date.now() - heroUltimoGesto < 450) return;   // el toque era parte de un deslizamiento o llegó a mitad del cambio
      if(i !== heroIdx) return heroGoTo(i);   // tocar la tarjeta que asoma al lado la trae al frente
      const item = heroItems[heroIdx] || heroItems[i];
      if(isVideoMode) {
        const tileEl = document.querySelector(`.game-tile--video[data-id="${item._id}"]`);
        if(tileEl) {
          tileEl.scrollIntoView({ behavior:'smooth', block:'center' });
          setTimeout(() => expandVideoCard(tileEl, item), 400);
        } else {
          openDetail(item);
        }
      } else {
        openDetail(item);
      }
    });
    // Teclado: cada portada se enfoca y se abre con Enter o Espacio (mismo camino que el toque)
    slide.tabIndex = 0; slide.setAttribute('role', 'button'); slide.setAttribute('aria-label', `${item.title || 'Publicación'} · de @${item.usuario || 'Cloud'}`);
    slide.addEventListener('keydown', e => { if (e.target === slide && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); slide.click(); } });
    track.appendChild(slide);

    // Dot
    const dot = document.createElement('span');
    dot.className = 'hero-dot' + (i===0?' active':'');
    dot.setAttribute('role', 'button'); dot.tabIndex = 0; dot.setAttribute('aria-label', `Ir a la portada ${i + 1}`);
    dot.addEventListener('click', (e) => { e.stopPropagation(); heroGoTo(i); });
    dot.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); heroGoTo(i); } });
    dotsEl.appendChild(dot);
  });

  heroGoTo(0);
  heroStartAutoplay();

  // Flechas
  document.getElementById('hero-prev').onclick = (e) => { e.stopPropagation(); heroPrev(); };
  document.getElementById('hero-next').onclick = (e) => { e.stopPropagation(); heroNext(); };

  // Swipe táctil: se registra UNA sola vez. Antes se sumaba un par de oyentes en cada repintado de la
  // portada y un deslizamiento saltaba 2, 3 o 4 entradas (y un toque abría otra publicación).
  if(carousel.dataset.gestos) return;
  carousel.dataset.gestos = '1';
  addEventListener('resize', heroColocar, { passive:true });
  carousel.addEventListener('touchstart', e => {
    heroTouchStartX = e.touches[0].clientX;
    heroAutoplayPaused = true;
  }, {passive:true});
  carousel.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - heroTouchStartX;
    if(Math.abs(dx) > 40) { heroUltimoGesto = Date.now(); dx < 0 ? heroNext() : heroPrev(); }
    const hizoGesto = Math.abs(dx) > 40;
    setTimeout(() => { heroAutoplayPaused = false; if(!hizoGesto && document.getElementById('hero-track')) heroGoTo(heroIdx); }, 3000);   // tras un toque sin deslizar, el ciclo y la barra vuelven a empezar juntos
  }, {passive:true});
}

function heroGoTo(idx) {
  heroIdx = ((idx % heroItems.length) + heroItems.length) % heroItems.length;
  heroUltimoGesto = Date.now();   // durante la transición (.55 s) el toque no abre la entrada que va pasando
  heroColocar();
  document.querySelectorAll('.hero-dot').forEach((d,i) => {
    d.classList.remove('active');
    if(i===heroIdx) { void d.offsetWidth; d.classList.add('active'); }   // reinicia la barra de progreso aunque ya fuera la activa
  });
  document.querySelectorAll('.hero-slide').forEach((sl,i) => sl.classList.toggle('is-on', i===heroIdx));   // zoom lento de la portada activa
  if(heroTimer) heroStartAutoplay();   // la barra de progreso y el cambio automático arrancan juntos, también tras un toque
}
// Desplaza la pista hasta la tarjeta activa (mide la tarjeta: la siguiente asoma por el lado)
function heroColocar() {
  const track = document.getElementById('hero-track'), s = track?.children[heroIdx], s0 = track?.children[0];
  if (track) track.style.transform = s && s0 ? `translateX(-${s.offsetLeft - s0.offsetLeft}px)` : `translateX(-${heroIdx * 100}%)`;
}
const HERO_INSIGNIAS = { mod: 'Mod recomendado', juego: 'Juego recomendado', juegos: 'Juego recomendado', app: 'App recomendada', apps: 'App recomendada',
  software: 'Software recomendado', herramientas: 'Herramienta recomendada', optimizacion: 'Optimización recomendada', ajustes: 'Ajustes recomendados' };
function heroInsignia(cat) {
  const k = String(cat || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return HERO_INSIGNIAS[k] || (cat ? `${cat} · recomendado` : 'Recomendado');
}
function heroNext() { heroGoTo(heroIdx + 1); }
function heroPrev() { heroGoTo(heroIdx - 1); }

function heroStartAutoplay() {
  if (!heroItems.length) { heroStop(); return; }
  if(heroTimer) clearInterval(heroTimer);
  heroTimer = setInterval(() => {
    // No animar si la página no es visible
    if(!heroAutoplayPaused && !document.hidden) heroNext();
  }, HERO_MS);
}

function heroStop() {
  if(heroTimer) { clearInterval(heroTimer); heroTimer = null; }
}

// ── LAZY VIDEO LOADER ─────────────────────────────────────
// Solo carga y reproduce videos cuando entran al viewport
let _vidObserver = null;
function initLazyVideos() {
  if(!('IntersectionObserver' in window)) {
    document.querySelectorAll('video.lazy-vid[data-src]').forEach(v=>{
      if(v.dataset.loaded) return;
      v.dataset.loaded='1'; v.src=v.dataset.src; v.play().catch(()=>{});
    });
    return;
  }
  if(!_vidObserver) {
    _vidObserver = new IntersectionObserver((entries)=>{
      entries.forEach(e=>{
        const v = e.target;
        if(e.isIntersecting) {
          if(!v.dataset.loaded && v.dataset.src) {
            v.dataset.loaded='1'; v.src=v.dataset.src; v.play().catch(()=>{});
          } else if(v.dataset.loaded) { v.play().catch(()=>{}); }
        } else { if(v.dataset.loaded) v.pause(); }
      });
    },{rootMargin:'150px'});
  }
  document.querySelectorAll('video.lazy-vid[data-src]').forEach(v=>{
    if(!v.dataset.observed){ v.dataset.observed='1'; _vidObserver.observe(v); }
  });
}

// ── RENDER — todo de una vez, sin scroll infinito ────────
function render(list, reset=true) {
  const out = document.getElementById('output');
  const skel = document.getElementById('skeleton');
  if(skel) skel.remove();
  if(currentObserver){ currentObserver.disconnect(); currentObserver=null; }
  if(!reset) return;
  if (window.R2?.orden) list = window.R2.ordenar(list);   // «Ver todo» de una sección: su mismo orden
  if(typeof _vidObserver!=='undefined'&&_vidObserver){ _vidObserver.disconnect(); _vidObserver=null; }
  out.innerHTML='';
  if(list.length>0 && typeof initHeroCarousel==='function') {
    const isVideoMode = activeCategory === 'Video';
    const carouselSource = isVideoMode
      ? [...list].filter(i=>i.category==='Video').sort((a,b)=>(b.likesCount||0)-(a.likesCount||0))
      : [...list].filter(i=>i.category!=='Video').sort((a,b)=>(b.likesCount||0)-(a.likesCount||0));
    initHeroCarousel(carouselSource, isVideoMode);
  }
  if(!list.length) {
    heroStop(); const hero = document.getElementById('hero-carousel'); if (hero) hero.style.display = 'none';
    out.innerHTML=`<div class="empty-state">
      <ion-icon name="cloud-offline-outline"></ion-icon>
      <h3>Sin resultados</h3>
      <p>No hay coincidencias en la nube.</p>
      <button type="button" class="empty-action empty-action--nexus" id="empty-ask-nexus"><span>✦</span> Pregúntale a Nexa</button>
      <button type="button" class="empty-action" onclick="switchTab('profile');setTimeout(()=>window.pfOpenPublish&&pfOpenPublish(),300)">Subir ahora</button>
    </div>`;
    const qBusq = document.getElementById('buscador')?.value?.trim();
    document.getElementById('empty-ask-nexus')?.addEventListener('click', () =>
      nexusPreguntar(qBusq ? `Busco "${qBusq}" en Lurveta y no aparece. ¿Hay algo parecido o qué me recomiendas?` : '¿Qué me recomiendas descargar hoy en Lurveta?'));
    return;
  }
  const frag = document.createDocumentFragment();
  // Rediseño 02: el inicio conserva sus secciones al elegir una categoría; Explorar es el catálogo completo, sin secciones
  const sinBusqueda = !document.getElementById('buscador')?.value?.trim();
  const enPortada = sinBusqueda && (window.R2 ? !window.R2.explora && activeCategory !== 'Video' : !activeCategory);
  const conFilas = enPortada && window.UGUX?.filas ? window.UGUX.filas(frag, list) : 0;
  list.forEach((item, idx) => {
    if(idx === 0 && conFilas && window.R2?.catalogoCabecera) frag.appendChild(window.R2.catalogoCabecera(list.length, window.UGUX?.personalizado?.()));
    else if(idx === 0 && conFilas) {
      const sh = document.createElement('div');
      sh.className = 'section-header';
      sh.innerHTML = window.UGUX?.personalizado?.()
        ? `<span class="section-title">✦ Para ti</span><span class="section-count">Nexa lo ordena según tus gustos</span>`
        : `<span class="section-title">${activeCategory && typeof catLabel === 'function' ? escH(window.R2?.nombreCat?.(activeCategory) || catLabel(activeCategory)) : 'Todo el catálogo'}</span><span class="section-count">${list.length} publicaciones</span>`;
      frag.appendChild(sh);
    }
    if(idx > 0 && idx % 12 === 0) {
      const sh = document.createElement('div');
      sh.className = 'section-header';
      sh.innerHTML = `<span class="section-title">Más Contenido</span><span class="section-count">${list.length} publicaciones</span>`;
      frag.appendChild(sh);
    }
    frag.appendChild(createTile(item, false));
  });
  out.appendChild(frag);
  initLazyVideos();
}


// ── LOAD DATA ─────────────────────────────────────────────
// Helper: fetch con timeout configurable
function fetchTimeout(url, ms=10000, opts={}) {
  const ctrl = new AbortController();
  const tid = setTimeout(()=>ctrl.abort(), ms);
  return fetch(url, {...opts, signal:ctrl.signal})
    .finally(()=>clearTimeout(tid));
}

// Enlace compartido (?id=…): abre esa publicación; una sola vez, haya o no bajado el catálogo
let _ugEnlaceAbierto = false;
function ugAbrirEnlaceCompartido() {
  const sid = new URLSearchParams(window.location.search).get('id');
  if(_ugEnlaceAbierto || !sid || !/^[a-f\d]{24}$/i.test(sid)) return;
  _ugEnlaceAbierto = true;
  setTimeout(async ()=>{
    let item = (typeof todosLosItems !== 'undefined' ? todosLosItems : []).find(i=>i._id===sid);
    // Enlaces de Google o compartidos: la publicación puede no estar en la primera página
    if(!item) { try { const r = await fetch(`${API_URL}/items/${sid}`); if(r.ok) { const d = await r.json(); item = d && d._id ? d : (d.item || null); } } catch(_) {} }
    if(item) openDetail(item);
  }, 600);
}

async function loadContent() {
  // ── PASO 1: Caché instantáneo — mostrar ANTES de red ──
  const cachedUsers = cacheGet(CACHE_KEY_USERS);
  if(Array.isArray(cachedUsers)) {   // (una respuesta de error guardada antes no rompe la carga)
    cachedUsers.forEach(u=>{ mapaUsuarios[u.usuario]=u.verificadoNivel||0; });
  }

  // Nexa ordena el catálogo para este usuario (public/upgames-ranking.js vía upgames-ux.js)
  const nexusOrdena = l => (window.UGUX?.ordenar ? window.UGUX.ordenar(l) : l);
  const cachedItems = cacheGet(CACHE_KEY_ITEMS);
  if(cachedItems && cachedItems.length) {
    todosLosItems = nexusOrdena(cachedItems);
    // ← FIX: nunca mostrar videos en "Todos" — filtrar igual que la red
    filteredItems = activeCategory
      ? todosLosItems.filter(i=>ugEnCat(i))
      : todosLosItems.filter(i=>i.category!=='Video');
    // Mostrar caché y cerrar preloader de inmediato — no esperar la red
    render(filteredItems);
    window.closePreloader && window.closePreloader();
  }

  // ── PASO 3: Actualizar desde la red en background ──
  try {
    // Catálogo y usuarios EN PARALELO (antes uno esperaba al otro: ~1 RTT + consulta de más)
    const pUsers = fetchTimeout(`${API_URL}/auth/users/public`, 8000).then(ru => ru.json()).then(users => {
      if (!Array.isArray(users)) return;   // solo se guarda una lista válida, nunca un error del servidor
      cacheSet(CACHE_KEY_USERS, users);
      users.forEach(u=>{ mapaUsuarios[u.usuario]=u.verificadoNivel||0; });
    }).catch(()=>{});
    const r = await fetchTimeout(`${API_URL}/items`, 12000);
    const data = await r.json();
    if (!Array.isArray(data)) throw new Error('catálogo no disponible');   // un error del servidor no debe reemplazar el catálogo
    await pUsers;   // conservar insignias de verificación al pintar
    cacheSet(CACHE_KEY_ITEMS, data);

    const ordenados = nexusOrdena(data);
    const changed = ordenados.length !== todosLosItems.length ||
      ordenados.some((it,i) => !todosLosItems[i] || it._id !== todosLosItems[i]._id || it.descargasEfectivas !== todosLosItems[i].descargasEfectivas || it.likesCount !== todosLosItems[i].likesCount);
    todosLosItems = ordenados;
    if (!document.getElementById('buscador')?.value.trim()) filteredItems = activeCategory
      ? ordenados.filter(i=>ugEnCat(i))
      : ordenados.filter(i=>i.category!=='Video');

    window.closePreloader && window.closePreloader();
    if (!document.getElementById('buscador')?.value.trim() && (changed || !cachedItems)) render(filteredItems);

    ugAbrirEnlaceCompartido();

  } catch(e) {
    console.error(e);
    window.closePreloader && window.closePreloader();
    ugAbrirEnlaceCompartido();   // el enlace compartido no depende de que el catálogo haya bajado
    // Si no hay caché tampoco, mostrar error
    if(!cachedItems || !cachedItems.length) {
      const out = document.getElementById('output');
      const skel = document.getElementById('skeleton');
      if(skel) skel.remove();
      out.innerHTML=`<div class="empty-state">
        <ion-icon name="cloud-offline-outline"></ion-icon>
        <h3>Sin conexión</h3>
        <p>No se pudo conectar con el servidor.<br>El servidor puede estar despertando (30s).<br>Verifica tu internet e intenta de nuevo.</p>
        <button class="empty-action" onclick="location.reload()">🔄 Reintentar</button>
      </div>`;
    }
  }
}

// ── CACHE INVALIDATION ───────────────────────────────────
// Llamar esto cuando el usuario sube, edita o elimina contenido
function invalidateCache() {
  try {
    LS.remove(CACHE_KEY_ITEMS);
  } catch(_) {}
}

// ── SEARCH (con debounce 280ms para no filtrar en cada keystroke) ──────────
let _searchTimer = null;
document.getElementById('buscador').addEventListener('input', function(e) {
  if (this.value.trim().length >= 3) window.dispatchEvent(new CustomEvent('ug:guia', { detail: 'explorar' }));
  clearTimeout(_searchTimer); _busqSeq++;
  _searchTimer = setTimeout(() => {
    const q = e.target.value.toLowerCase().trim();
    // Nexa ya respondió a esta misma frase (upgames-nexus-plus.js): no pisar sus resultados
    if (q && window.UG_NEXUS_Q === q) return;
    if(q) {
      const res = todosLosItems.filter(i=>
        (!activeCategory || ugEnCat(i)) && (String(i.title || '').toLowerCase().includes(q) ||
        (i.description&&i.description.toLowerCase().includes(q)) ||
        String(i.usuario || '').toLowerCase().includes(q) ||
        (i.category&&i.category.toLowerCase().includes(q)) ||
        (Array.isArray(i.tags)&&i.tags.some(t=>String(t).toLowerCase().includes(q))))
      );
      // Frase sin coincidencias literales: Nexa la está interpretando, no mostrar "Sin resultados" mientras tanto
      // Sin coincidencias en lo cargado: se espera al servidor antes de decir "Sin resultados"
      // (con 3+ palabras Nexa la interpreta y tampoco se muestra el vacío)
      if (!res.length) { ugBuscarServidor(q, q.split(/\s+/).length < 3); return; }
      filteredItems = res;
      render(filteredItems);
      window.UGM?.busqueda(q, res.length);   // métricas: se queda con el último conteo (el del servidor)
      ugBuscarServidor(q);   // todo el catálogo, tolerante a errores ("gta san andres" → GTA SA)
      return;
    } else {
      _busqSeq++;   // cancela una búsqueda en el servidor que aún no respondió
      filteredItems = activeCategory
        ? todosLosItems.filter(i=>ugEnCat(i))
        : todosLosItems.filter(i=>i.category!=='Video');
    }
    render(filteredItems);
  }, 280);
});

// Búsqueda en el servidor: todo el catálogo (no solo las 100 publicaciones de la portada),
// sin importar tildes, letras de más/menos o cambiadas, y reconociendo juegos ("gta sa").
let _busqSeq = 0;
async function ugBuscarServidor(q, vacioSiNada = false) {
  if (q.length < 2) return;
  const n = ++_busqSeq;
  try {
    const cat = activeCategory && activeCategory !== 'Recursos' ? `&categoria=${encodeURIComponent(activeCategory)}` : '';
    const r = await fetchTimeout(`${API_URL}/search/query?q=${encodeURIComponent(q)}&limit=48${cat}`, 8000);
    const d = await r.json();
    const actual = document.getElementById('buscador').value.toLowerCase().trim();
    if (n !== _busqSeq || actual !== q || !d?.success || window.UG_NEXUS_Q === q) return;
    const srv = (Array.isArray(d.items) ? d.items : []).filter(i => activeCategory !== 'Recursos' || ugEnCat(i));
    if (!srv.length) { if (vacioSiNada) { filteredItems = []; render([]); window.UGM?.busqueda(q, 0); } return; }   // sin resultados: lo local (o Nexa)
    // Orden del servidor (relevancia), completando con los datos ya cargados de cada publicación
    const porId = new Map(todosLosItems.map(i => [i._id, i]));
    const vistos = new Set();
    const lista = srv.map(i => { vistos.add(i._id); return porId.get(i._id) ? { ...i, ...porId.get(i._id) } : i; });
    filteredItems.forEach(i => { if (!vistos.has(i._id)) lista.push(i); });
    filteredItems = lista;
    render(filteredItems);
    window.UGM?.busqueda(q, lista.length);
  } catch (_) { if (vacioSiNada && n === _busqSeq) { filteredItems = []; render([]); } }
}

// ── CATEGORY CHIPS ────────────────────────────────────────
document.querySelectorAll('.chip').forEach(c=>{
  c.addEventListener('click',function() {
    document.querySelectorAll('.chip').forEach(x=>x.classList.remove('active'));
    this.classList.add('active');
    activeCategory = this.dataset.cat; _busqSeq++; clearTimeout(_searchTimer);
    window.dispatchEvent(new CustomEvent('ug:guia', { detail: 'explorar' }));
    // Limpiar buscador al cambiar categoría para evitar doble filtro silencioso
    const buscEl = document.getElementById('buscador');
    buscEl.value = '';
    filteredItems = activeCategory
      ? todosLosItems.filter(i=>ugEnCat(i))
      : todosLosItems.filter(i=>i.category!=='Video');
    render(filteredItems);
  });
});

// ── REGISTRAR VISTA (videos) ──────────────────────────────
// Usa PUT /items/vistas/:id — backend deduplica por IP (1/día, TTL 24h).
// Frontend deduplica por sessionStorage para no volver a llamar en la misma sesión.
// La vista se registra si el usuario permanece 60 segundos en el video.
let _vistaTimer = null;
const _vistasRegistradas = new Set(); // deduplicación en sesión

function toastVista(msg) {
  let el = document.getElementById('toast-vista-el');
  if(!el) {
    el = document.createElement('div');
    el.id = 'toast-vista-el';
    el.className = 'toast-vista';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 3000);
}

// Vistas de un video: su propio contador (no son descargas ni generan ganancia).
// Los videos antiguos guardaban sus vistas en descargasEfectivas: se suman.
function vistasVideo(item) { return (item?.vistas || 0) + (item?.descargasEfectivas || 0); }

function registrarVista(item) {
  if(!item || !item._id) return;
  if(_vistaTimer) { clearTimeout(_vistaTimer); _vistaTimer = null; }

  _vistaTimer = setTimeout(async () => {
    _vistaTimer = null;
    // Deduplicación en sesión — no llamar si ya se registró en este tab
    if(_vistasRegistradas.has(item._id)) return;
    _vistasRegistradas.add(item._id);
    try {
      const r = await fetch(`${API_URL}/items/vistas/${item._id}`, { method: 'PUT' });
      if(r.ok) {
        const data = await r.json();
        if(data.duplicada) return; // IP ya contada hoy, no actualizar UI
        const newCount = data.vistas ?? (vistasVideo(item) + 1);
        item.vistas = newCount - (item.descargasEfectivas || 0);
        // Reflejar en stat del detail sheet
        const dlEl = document.getElementById('ds-dl');
        if(dlEl) dlEl.textContent = fmt(newCount);
        // Reflejar en tile de la lista
        const tile = document.querySelector(`.game-tile--video[data-id="${item._id}"]`);
        if(tile) {
          const viewsEl = tile.querySelector('.tile-yt-views');
          if(viewsEl) viewsEl.innerHTML = `<ion-icon name="eye-outline"></ion-icon>${fmt(newCount)}`;
        }
        // Toast feedback (punto 10)
        toastVista(`👁 +1 vista registrada`);
      }
    } catch(_) {}
  }, 60000);
}

// ── OPEN DETAIL SHEET ─────────────────────────────────────
// ── SEO por publicación: título, descripción, imagen y datos estructurados ──
// Las páginas estáticas /p/ se generan cada hora y al aprobar una publicación (ver sitemap.yml):
// pasadas 3 h ya existen seguro.
const UG_PAGINA_LISTA_MS = 3 * 3600e3;
const UG_SEO_BASE = { title: document.title, url: 'https://lurveta.com/' };
function ugMeta(attr, key, val) {
  let m = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!m) { m = document.createElement('meta'); m.setAttribute(attr, key); document.head.appendChild(m); }
  m.setAttribute('content', val);
}
// ── La ficha es una «página» con su propia entrada en el historial ──
// Abrir una publicación agrega ?id=… al historial (pushState): el botón «atrás» del móvil la cierra
// y el enlace se puede copiar y compartir. Un enlace compartido que se abre directo deja el inicio
// detrás, así «atrás» vuelve al catálogo en lugar de salir de Lurveta.
let ugFichaPorAtras = false, ugFichaVolviendo = false;
function ugFichaEnHistorial(id) {
  const u = new URL(location.href);
  const sinId = new URL(u); sinId.searchParams.delete('id');
  u.searchParams.set('id', id);
  const ruta = u.pathname + u.search, base = sinId.pathname + sinId.search;
  const st = history.state || {};
  if (st.ugFicha) { if (new URL(location.href).searchParams.get('id') !== id) history.replaceState({ ...st, ugFicha: 1 }, '', ruta); return; }
  if (new URL(location.href).searchParams.get('id') === id) history.replaceState({ ...st, ugFicha: 0 }, '', base);   // llegó por un enlace: el inicio queda detrás
  history.pushState({ ugFicha: 1 }, '', ruta);
}
function ugFichaFueraDelHistorial() {
  if (history.state && history.state.ugFicha && !ugFichaPorAtras) { ugFichaVolviendo = true; history.back(); }
  else { const u = new URL(location.href); if (u.searchParams.has('id')) { u.searchParams.delete('id'); history.replaceState(history.state && history.state.ugFicha ? null : history.state, '', u.pathname + u.search); } }
  ugFichaPorAtras = false;
}
window.addEventListener('popstate', e => {
  if (ugFichaVolviendo) { ugFichaVolviendo = false; return; }
  const abierta = document.getElementById('detail-sheet')?.classList.contains('open');
  const st = e.state || {};
  if (abierta && !st.ugFicha) { ugFichaPorAtras = true; (window.closeDetail || closeDetail)(); return; }
  if (!abierta && st.ugFicha) {   // «adelante»: vuelve a abrir la ficha
    const id = new URL(location.href).searchParams.get('id');
    const it = typeof todosLosItems !== 'undefined' && todosLosItems.find(i => i._id === id);
    if (it) (window.openDetail || openDetail)(it);
  }
});

function ugSeo(item) {
  try {
    const canon = document.head.querySelector('link[rel="canonical"]') || document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'canonical' }));
    let ld = document.getElementById('ug-ld-item');
    if (!item) {
      document.title = UG_SEO_BASE.title; canon.href = UG_SEO_BASE.url; if (ld) ld.remove();
      try { ugFichaFueraDelHistorial(); } catch(_) {}
      return;
    }
    // Si ya tiene su página estática (public/p/, se genera a diario) esa es la canónica: evita contenido duplicado
    const slug = String(item.title || 'publicacion').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'publicacion';
    const estatica = (!item.status || item.status === 'aprobado') && item.createdAt && Date.now() - new Date(item.createdAt) > UG_PAGINA_LISTA_MS;
    const url = estatica ? `https://lurveta.com/public/p/${slug}-${item._id}.html` : `${UG_SEO_BASE.url}?id=${item._id}`;
    const desc = String(item.description || `${item.category || 'Contenido'} compartido por @${item.usuario} en Lurveta.`).replace(/\s+/g, ' ').slice(0, 160);
    const img = ugTarjeta(item) || (/^https:\/\//.test(item.image || '') ? item.image : 'https://lurveta.com/public/og-upgames.jpg');
    document.title = `${item.title} — ${item.category || 'Descargar'} | Lurveta`;
    canon.href = url;
    ugMeta('name', 'description', desc);
    ugMeta('property', 'og:title', `${item.title} | Lurveta`); ugMeta('property', 'og:description', desc);
    ugMeta('property', 'og:image', img); ugMeta('property', 'og:url', url); ugMeta('property', 'og:type', 'website');
    ugMeta('name', 'twitter:card', 'summary_large_image');
    const tipo = item.category === 'Video' ? 'VideoObject' : (item.category === 'Juego' ? 'VideoGame' : 'SoftwareApplication');
    const datos = { '@context': 'https://schema.org', '@type': tipo, name: item.title, description: desc, image: img, url,
      author: { '@type': 'Person', name: item.usuario, url: `https://lurveta.com/public/perfil-publico.html?usuario=${encodeURIComponent(item.usuario)}` },
      ...(item.createdAt ? { datePublished: item.createdAt } : {}),
      ...(tipo === 'VideoObject' ? { thumbnailUrl: img, uploadDate: item.createdAt || undefined, contentUrl: item.link } : { applicationCategory: tipo === 'VideoGame' ? 'Game' : 'Utilities', operatingSystem: 'Windows, Android', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } }),
      interactionStatistic: { '@type': 'InteractionCounter', interactionType: 'https://schema.org/DownloadAction', userInteractionCount: item.descargasEfectivas || 0 } };
    if (!ld) { ld = document.createElement('script'); ld.type = 'application/ld+json'; ld.id = 'ug-ld-item'; document.head.appendChild(ld); }
    ld.textContent = JSON.stringify(datos).replace(/</g, '\\u003c');
    // URL propia para compartir y para que Google la asocie a esta publicación
    try { ugFichaEnHistorial(item._id); } catch(_) {}
  } catch (_) {}
}

// Trabajo secundario de la ficha (reseñas, comentarios, reproductores, consultas): espera a que termine la
// transición de apertura para no competir con ella, y se descarta si entretanto se cerró la ficha o se abrió otra.
function ugTrasApertura(item, fn) {
  const correr = () => { if (currentItem !== item) return; try { fn(); } catch (e) { console.error(e); } };
  if (window.R2?.trasApertura) window.R2.trasApertura(correr); else correr();
}
// Tamaño mostrado de la galería de la ficha (para que el navegador elija la variante justa del srcset)
const UG_SIZES_FICHA = '(min-width: 900px) 760px, calc(100vw - 40px)';
// Escalera de anchos de la ficha (la misma que usa la portada de la ficha): galería y portada comparten descarga
const UG_SS_FICHA = [480, 640, 800, 1280, 1600];

function openDetail(item) {
  currentItem = item;
  ugSeo(item);
  const ls = item.linkStatus||(item.reportes>=3?'revision':'online');
  const isVideoItem = item.category === 'Video';

  // Para videos: el link ES el video; para otros: medias son imágenes/previews
  const rawMedias = [item.image, ...(item.images||[])].filter(m=>m&&m.trim());
  const allMedias = isVideoItem && item.link
    ? [item.link, ...rawMedias.filter(m=>m!==item.link)]
    : rawMedias;

  const firstVideo = isVideoItem
    ? (item.link || allMedias[0] || '')
    : (allMedias.find(m=>isYouTubeUrl(m)||ugEsVideoArchivo(m)) || allMedias[0] || '');
  const primaryMedia = firstVideo || allMedias[0] || '';

  function loadSheetMedia(mediaUrl) {
    const img2 = document.getElementById('ds-media-img');
    const vid2 = document.getElementById('ds-media-vid');
    const sheetMedia = document.querySelector('.sheet-media');
    const overlay = sheetMedia.querySelector('.sheet-media-overlay');

    // Limpiar inyecciones previas
    const oldIf  = document.getElementById('ds-yt-iframe');
    const oldVid = document.getElementById('ds-injected-vid');
    if(oldIf)  oldIf.remove();
    if(oldVid) oldVid.remove();

    const isYT2  = isYouTubeUrl(mediaUrl);
    const isMp42 = ugEsVideoArchivo(mediaUrl);
    // Con un reproductor arriba, el título no se monta sobre sus controles
    document.getElementById('detail-sheet').classList.toggle('ds-media-video', isYT2 || (isMp42 && isVideoItem));

    if(isYT2) {
      img2.style.display='none'; vid2.style.display='none'; vid2.src='';
      if(overlay) overlay.style.display = isVideoItem ? 'none' : '';

      const yti = document.createElement('iframe');
      yti.id = 'ds-yt-iframe';
      const autoplay = isVideoItem ? 1 : 0;
      const mute     = isVideoItem ? 0 : 1;
      const ytId = getYouTubeId(mediaUrl);
      yti.src = `https://www.youtube.com/embed/${ytId}?autoplay=${autoplay}&mute=${mute}&controls=1&rel=0&playsinline=1${isVideoItem ? '' : ('&loop=1&playlist=' + ytId)}`;
      yti.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      yti.allowFullscreen = true;
      yti.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:none;border-radius:16px;';
      sheetMedia.appendChild(yti);

    } else if(isMp42) {
      img2.style.display = 'none';

      if(isVideoItem) {
        // Video item: inyectar <video> limpio con controls, igual que el iframe de YT
        vid2.style.display = 'none'; vid2.src = '';
        if(overlay) overlay.style.display = 'none';

        const nv = document.createElement('video');
        nv.id = 'ds-injected-vid';
        nv.src = ugVideoSrc(mediaUrl);
        if (ugVideoThumb(mediaUrl)) nv.poster = ugVideoThumb(mediaUrl);
        nv.controls = true;
        nv.autoplay  = true;
        nv.playsInline = true;
        // Sin border-radius en el elemento video — Android WebView lo bloquea al hacer fullscreen
        nv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:none;background:#000;object-fit:contain;';
        sheetMedia.appendChild(nv);

        // Botón de fullscreen explícito (usa la API del navegador, no el control nativo)
        // para evitar que overflow:hidden/clip del contenedor lo bloquee
        const fsBtn = document.createElement('button');
        fsBtn.id = 'ds-vid-fs-btn';
        fsBtn.setAttribute('aria-label','Pantalla completa');
        fsBtn.innerHTML = '<ion-icon name="expand-outline"></ion-icon>';
        fsBtn.style.cssText = [
          'position:absolute','bottom:10px','right:10px','z-index:20',
          'background:rgba(0,0,0,.6)','backdrop-filter:blur(6px)',
          'border:1px solid rgba(90,200,250,.35)','border-radius:8px',
          'color:#5AC8FA','font-size:1.05rem',
          'width:34px','height:34px',
          'display:flex','align-items:center','justify-content:center',
          'cursor:pointer','transition:opacity .15s'
        ].join(';');
        fsBtn.onclick = (e) => {
          e.stopPropagation();
          if      (nv.requestFullscreen)        nv.requestFullscreen();
          else if (nv.webkitRequestFullscreen)  nv.webkitRequestFullscreen();
          else if (nv.webkitEnterFullscreen)    nv.webkitEnterFullscreen(); // iOS/Safari
        };
        sheetMedia.appendChild(fsBtn);

        // Ocultar botón cuando el browser ya está en fullscreen
        const onFsChange = () => {
          const inFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
          fsBtn.style.display = inFs ? 'none' : 'flex';
        };
        document.addEventListener('fullscreenchange',       onFsChange);
        document.addEventListener('webkitfullscreenchange', onFsChange);
        // Limpiar listeners al cerrar
        nv._fsCleanup = () => {
          document.removeEventListener('fullscreenchange',       onFsChange);
          document.removeEventListener('webkitfullscreenchange', onFsChange);
        };
      } else {
        // Preview de juego: usar el <video> existente muted loop
        if(overlay) overlay.style.display = '';
        vid2.style.display = 'block';
        vid2.muted = true; vid2.loop = true;
        vid2.removeAttribute('controls');
        vid2.src = mediaUrl;
      }

    } else {
      // Imagen estática
      vid2.style.display = 'none'; vid2.src = '';
      if(overlay) overlay.style.display = '';
      // Tamaño justo para la pantalla (antes se bajaba la imagen original completa)
      // Si es la misma imagen que ya muestra la portada de la ficha, se usa esa misma descarga (sin otra variante)
      const misma = window.R2?.urlPortada?.(mediaUrl);
      const ss = misma ? null : cldSrcset(mediaUrl, UG_SS_FICHA, UG_SIZES_FICHA, true);
      img2.loading = 'lazy'; img2.decoding = 'async';   // la galería queda bajo la portada: se pide cuando se acerca
      if (ss) { img2.srcset = ss.srcset; img2.sizes = ss.sizes; } else { img2.removeAttribute('srcset'); img2.removeAttribute('sizes'); }
      img2.style.display = 'block'; img2.src = misma || cldOpt(mediaUrl, 'c_limit,w_800,q_auto,f_auto');
      img2.onerror = () => { img2.onerror = null; img2.removeAttribute('srcset'); img2.src = window.UG_PH; };
    }
  }
  // Varias imágenes o videos: la portada es un carrusel deslizable (las miniaturas quedan para los videos)
  ugCarruselQuitar();
  const conCarrusel = !isVideoItem && allMedias.length > 1;
  if (conCarrusel) ugCarruselFicha([primaryMedia, ...allMedias.filter(m => m !== primaryMedia)]);
  else if (isYouTubeUrl(primaryMedia) || ugEsVideoArchivo(primaryMedia)) {
    // Reproductores (iframe de YouTube, <video>): se montan al terminar la apertura; mientras, la portada ya está
    document.getElementById('ds-media-img').style.display = 'none';
    document.getElementById('ds-yt-iframe')?.remove(); document.getElementById('ds-injected-vid')?.remove();
    ugTrasApertura(item, () => loadSheetMedia(primaryMedia));
  } else loadSheetMedia(primaryMedia);

  // Galería de miniaturas
  const galleryEl = document.getElementById('ds-gallery');
  if(allMedias.length > 1 && !conCarrusel) {
    galleryEl.style.display='flex'; galleryEl.innerHTML='';
    allMedias.forEach((m,i)=>{
      const th=document.createElement('div');
      th.className='gallery-thumb'+(m===primaryMedia?' active':'');
      const isYTt=isYouTubeUrl(m);
      const isMp4t=ugEsVideoArchivo(m);

      if(isMp4t) {
        // Punto 9: auto-capturar frame del video via canvas
        th.innerHTML=`<img src="${window.UG_PH}" alt="media ${i+1}">
          <div class="gallery-yt-icon"><ion-icon name="play-circle"></ion-icon></div>`;
        // Cloudinary da el fotograma ya hecho (antes se bajaba el video entero para capturarlo)
        const thC = ugVideoThumb(m);
        if (thC) { th.querySelector('img').src = thC.replace('c_limit,w_960', 'c_fill,w_288,h_208'); }
        // Otros servidores: captura de frame en segundo plano
        const tmpVid = thC ? null : document.createElement('video');
        if (tmpVid) ugTrasApertura(item, () => {
        tmpVid.src = ugVideoSrc(m); tmpVid.crossOrigin = 'anonymous';
        tmpVid.muted = true; tmpVid.preload = 'metadata';
        tmpVid.currentTime = 1;
        tmpVid.addEventListener('loadeddata', () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = 144; canvas.height = 104;
            canvas.getContext('2d').drawImage(tmpVid, 0, 0, 144, 104);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
            const imgEl = th.querySelector('img');
            if(imgEl) imgEl.src = dataUrl;
            tmpVid.src = '';
          } catch(_) { tmpVid.src = ''; }
        }, { once: true });
        });
      } else {
        const tSrc=isYTt?getYouTubeThumbnail(m):cldOpt(m,'c_fill,w_288,h_208,g_auto,q_auto,f_auto');   // miniatura, no el original completo
        th.innerHTML=`<img src="${escH(tSrc)}" alt="media ${i+1}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=window.UG_PH">
          ${isYTt?'<div class="gallery-yt-icon"><ion-icon name="play-circle"></ion-icon></div>':''}`;
      }
      th.onclick=()=>{
        document.querySelectorAll('.gallery-thumb').forEach(t2=>t2.classList.remove('active'));
        th.classList.add('active'); loadSheetMedia(m);
      };
      galleryEl.appendChild(th);
    });
  } else { galleryEl.style.display='none'; galleryEl.innerHTML=''; }

  document.getElementById('ds-cat').textContent=catLabel(item.category);
  document.getElementById('ds-title').textContent=item.title;
  document.getElementById('ds-dl').textContent=fmt(item.category === 'Video' ? vistasVideo(item) : item.descargasEfectivas||0);
  const repEl = document.getElementById('ds-rep'); if (repEl) repEl.textContent = item.reportes||0;
  const updEl = document.getElementById('ds-upd');
  if (updEl) { const f = item.updatedAt || item.createdAt; updEl.textContent = f ? ugHace(f) : '—'; updEl.title = f ? new Date(f).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; }
  document.getElementById('ds-desc').textContent=item.description||'Sin descripción.';
  ugTrasApertura(item, () => renderSerieDetalle(item));
  ugTrasApertura(item, () => window.UGUX?.guiaDetalle(item));
  const askBtn = document.getElementById('ds-btn-nexus');
  if (askBtn) askBtn.onclick = () => nexusPreguntar(item.category === 'Video'
    ? `Cuéntame sobre el video "${item.title}" de @${item.usuario} y qué contenido relacionado hay en Lurveta.`
    : `¿Qué es "${item.title}" (${catLabel(item.category)}) de @${item.usuario}? ¿Cómo lo instalo y qué necesito? ¿Hay algo parecido en Lurveta?`);

  // ── Entrada destacada (solo para videos) ───────────────
  const featEl = document.getElementById('ds-featured-entry');
  if(featEl) {
    if(isVideoItem && item.featuredItemId) {
      featEl.style.display = '';
      featEl.innerHTML = '<div class="ds-featured-entry"><div class="ds-featured-label"><ion-icon name="sync-outline" style="animation:spinAnim .8s linear infinite"></ion-icon> Cargando entrada\u2026</div></div>';
      const cached = todosLosItems.find(i => i._id === item.featuredItemId);
      if(cached) {
        renderFeaturedEntry(featEl, cached);
      } else ugTrasApertura(item, () => {
        fetch(`${API_URL}/items/${encodeURIComponent(item.featuredItemId)}`)
          .then(r => r.ok ? r.json() : null)
          .then(d => { if(d && d._id) renderFeaturedEntry(featEl, d); else featEl.style.display = 'none'; })
          .catch(() => { featEl.style.display = 'none'; });
      });
    } else {
      featEl.style.display = 'none';
      featEl.innerHTML = '';
    }
  }

  // ← FIX bug 2: actualizar el stat-box de FAVS/likes con el número real
  const dsLikesEl = document.getElementById('ds-likes');
  if(dsLikesEl) {
    dsLikesEl.textContent = fmt(item.likesCount||0);
  } else {
    // Fallback: buscar el tercer stat-box y rellenar su stat-val
    const statBoxes = document.querySelectorAll('.sheet-stats .stat-box');
    if(statBoxes[2]) {
      const val = statBoxes[2].querySelector('.stat-val');
      if(val) val.textContent = fmt(item.likesCount||0);
    }
  }

  // Etiquetas adaptadas por tipo
  const dlStatLbl = document.querySelector('#ds-dl')?.closest?.('.stat-box')?.querySelector?.('.stat-lbl');
  if(dlStatLbl) dlStatLbl.textContent = isVideoItem ? 'Vistas' : 'Descargas';

  // Author
  document.getElementById('ds-av-letter').textContent=avatarLetter(item.usuario);
  document.getElementById('ds-author-name').innerHTML=`@${escH(item.usuario||'Cloud')} ${getBadge(item.usuario)}`;
  document.getElementById('ds-author').onclick=()=>visitarPerfil(item.usuario);

  // Status
  const sb = document.getElementById('ds-status');
  const st = document.getElementById('ds-status-text');
  sb.className='sheet-status-bar '+ls;
  st.textContent=ls==='online'?'✓ Link Activo':ls==='revision'?'⚠️ En Revisión':'✗ Link Caído';

  // Download / Ver video
  const dlBtn = document.getElementById('ds-download');
  if(isVideoItem) {
    // Video: el player está embebido arriba — ningún botón de acción aplica
    dlBtn.style.display = 'none';
    dlBtn.onclick = null;
    // Limpia el wrapper que pudo quedar de una card anterior
    const _vWrap = document.getElementById('ds-action-wrap');
    if(_vWrap) _vWrap.remove();
  } else {
    dlBtn.style.display = '';
    // Descarga directa: el servidor resuelve el destino por id (sin página puente, espera ni anuncios)
    const _dlUrl = `${API_URL}/descargas/${item._id}`;
    dlBtn.href = _dlUrl;
    dlBtn.innerHTML = '<ion-icon name="cloud-download-outline"></ion-icon> DESCARGAR';
    dlBtn.onclick = async function(e) {
      marcarDescargada(item._id);
      if(ls === 'caido') {
        e.preventDefault();
        if(await customConfirm({ icon: '⚠️', title: 'Enlace reportado como caído', msg: 'Otros usuarios dicen que este enlace ya no funciona. ¿Quieres intentarlo de todas formas?', okText: 'Intentar' })) {
          window.open(_dlUrl, '_blank', 'noopener');
        }
      }
    };

    // Limpia el wrapper de una card anterior
    const _existWrap = document.getElementById('ds-action-wrap');
    if(_existWrap) { _existWrap.parentNode.insertBefore(dlBtn, _existWrap); _existWrap.remove(); }
  }

  // Fav button
  const favIds = LS.getJSON('favoritos', []);
  const isFav = favIds.includes(item._id);
  const btnFav = document.getElementById('ds-btn-fav');
  btnFav.className='action-pill'+(isFav?' fav-active':'');
  btnFav.innerHTML=`<ion-icon name="${isFav?'heart':'heart-outline'}"></ion-icon> ${isFav?'Guardado':'Favorito'}`;
  btnFav.onclick=()=>{ fav(item._id); };

  document.getElementById('ds-btn-share').onclick=()=>share(item._id);
  document.getElementById('ds-btn-write').onclick=()=>{ window.location.href='./blog.html?juego='+encodeURIComponent(item._id); };
  document.getElementById('ds-btn-report').onclick=()=>openReportModal(item._id);

  // Comments
  document.getElementById('ds-comments-list').innerHTML='<div class="no-comments">Cargando...</div>';
  ugTrasApertura(item, () => loadComments(item._id));
  document.getElementById('ds-comment-post').onclick=()=>postComment(item._id);
  document.getElementById('ds-comment-input').onkeypress=e=>{
    if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();postComment(item._id);}
  };

  fichaTienda(item, ls, isVideoItem);

  // Open sheet
  document.getElementById('detail-overlay').classList.add('show');
  document.getElementById('detail-sheet').classList.add('open');
  document.body.style.overflow='hidden';
  // Autor (foto, marco, fondo, insignias): información esencial de la ficha. Con sus datos ya en caché (se piden al tocar
  // la tarjeta) queda pintado antes de mostrarla y no desplaza nada después
  const autorPintado = !!window.UGX?.pintarAutor; autorPintado && window.UGX.pintarAutor(item);
  ugTrasApertura(item, () => window.UGX?.alAbrirDetalle(item, autorPintado));   // botón "Apoyar" (usos extra de los Lurs)
  ugTrasApertura(item, () => window.UGR?.resenas(item));          // reseñas con estrellas + colecciones donde aparece
  ugTrasApertura(item, () => window.dispatchEvent(new CustomEvent('ug:detalle', { detail: item._id })));   // guía, compatibilidad, métricas

  // Registrar vista si es un video (usa ruta dedicada /items/vistas/:id con dedup IP)
  if(isVideoItem) ugTrasApertura(item, () => {
    registrarVista(item);
    // Punto 12: inyectar botón teatro en .sheet-media
    const sheetMediaEl = document.querySelector('.sheet-media');
    if(sheetMediaEl && !document.getElementById('ds-btn-theater')) {
      const theatBtn = document.createElement('button');
      theatBtn.id = 'ds-btn-theater';
      theatBtn.setAttribute('aria-label', 'Modo teatro');
      theatBtn.title = 'Modo teatro';
      theatBtn.innerHTML = '<ion-icon name="tv-outline"></ion-icon>';
      theatBtn.onclick = (e) => { e.stopPropagation(); openTheater(item); };
      sheetMediaEl.appendChild(theatBtn);
    }
    // Punto 6: escuchar evento ended en el video inyectado o iframe
    setTimeout(() => { if (currentItem === item) attachAutoplayListener(item); }, 800);
  });
}

// ── Ficha estilo tienda (portada a sangre teñida, título centrado, valoración real,
//    panel de cristal con «Gratis» + Obtener link + Favorito, y fila de datos) ─────
function fichaTienda(item, ls, isVideoItem) {
  const sheet = document.getElementById('detail-sheet'), scroll = sheet?.querySelector('.sheet-scroll');
  if (!sheet || !scroll) return;
  sheet.classList.add('ds-tienda');
  // La «X» flota sobre la portada (como el «atrás» de la tienda): pasa a ser hija directa de la hoja
  const cerrar = document.getElementById('ds-close'); if (cerrar && cerrar.parentNode !== sheet) sheet.appendChild(cerrar);
  // Tinte: color dominante de la portada (o uno estable por publicación mientras carga)
  sheet.style.setProperty('--dsh', window.UGMatiz ? window.UGMatiz(item._id) : 150);
  const portada = typeof cldOpt === 'function' ? cldOpt(item.image || '', 'c_limit,w_32,q_auto,f_auto') : item.image;
  const pedido = item._id; sheet.dataset.tono = pedido;
  ugTrasApertura(item, () => window.UGTono?.(portada, h => { if (sheet.dataset.tono === pedido) sheet.style.setProperty('--dsh', h); }));

  // Bloque nuevo, creado una vez: valoración, panel de compra y fila de datos
  let caja = document.getElementById('ds-tienda');
  if (!caja) {
    caja = document.createElement('div');
    caja.id = 'ds-tienda';
    caja.innerHTML = `<div class="dst-val" id="dst-val"></div>
      <div class="dst-panel">
        <div class="dst-precio"><strong>Gratis</strong><small id="dst-precio-sub">Sin cuenta ni tarjeta</small></div>
        <div class="dst-acc" id="dst-acc"><button type="button" class="dst-fav" id="dst-fav" aria-label="Guardar en favoritos"><ion-icon name="heart-outline"></ion-icon></button></div>
      </div>
      <div class="dst-chips" id="dst-chips" role="list"></div>`;
    document.getElementById('ds-author').after(caja);
    // El botón de favoritos de la ficha sigue siendo la fuente de verdad: este lo refleja
    const orig = document.getElementById('ds-btn-fav');
    const reflejar = () => { const on = orig.classList.contains('fav-active'); const b = document.getElementById('dst-fav'); b.classList.toggle('on', on); b.querySelector('ion-icon').setAttribute('name', on ? 'heart' : 'heart-outline'); };
    new MutationObserver(reflejar).observe(orig, { attributes: true, childList: true, subtree: true });
    document.getElementById('dst-fav').onclick = () => orig.click();
  }
  // El botón de descarga de siempre (descarga directa) pasa al panel
  const dl = document.getElementById('ds-download'), acc = document.getElementById('dst-acc');
  if (dl && dl.parentNode !== acc) acc.insertBefore(dl, acc.firstChild);
  if (dl && !isVideoItem) dl.innerHTML = '<ion-icon name="cloud-download-outline"></ion-icon> Obtener link';
  document.getElementById('dst-precio-sub').textContent = isVideoItem ? 'Míralo aquí mismo' : 'Sin cuenta ni tarjeta';
  document.getElementById('dst-fav').classList.toggle('solo', !!isVideoItem);
  const orig = document.getElementById('ds-btn-fav'), on = orig?.classList.contains('fav-active');
  const fb = document.getElementById('dst-fav'); fb.classList.toggle('on', !!on); fb.querySelector('ion-icon').setAttribute('name', on ? 'heart' : 'heart-outline');

  // Valoración real (reseñas con estrellas); sin reseñas, datos reales de uso
  const r = item.resenas, val = document.getElementById('dst-val');
  const dls = item.descargasEfectivas || 0, nfx = n => (typeof fmt === 'function' ? fmt(n) : String(n));
  if (r && r.n) {
    const p = +r.promedio || 0;
    val.innerHTML = `<b>${p >= 4.2 ? 'Muy positivas' : p >= 3.5 ? 'Mayormente positivas' : 'Opiniones mixtas'}</b><small>★ ${p.toFixed(1).replace('.', ',')} · ${nfx(r.n)} reseña${r.n === 1 ? '' : 's'}</small>`;
  } else {
    const nuevo = Date.now() - new Date(item.createdAt || 0) < 30 * 864e5;
    val.innerHTML = `<b>${nuevo ? 'Recién llegado' : 'Sin reseñas todavía'}</b><small>${isVideoItem ? '' : dls ? `${nfx(dls)} descarga${dls === 1 ? '' : 's'}` : 'Sé de los primeros en probarlo'}</small>`;
  }
  fichaV6(item, isVideoItem, sheet, caja, r, dls, nfx);
  // Fila de datos (como las etiquetas de la tienda): estado del enlace, categoría y números reales
  const est = ls === 'online' ? ['ok', 'Enlace activo'] : ls === 'revision' ? ['rev', 'En revisión'] : ['mal', 'Enlace caído'];
  const upd = item.updatedAt || item.createdAt, dias = upd ? Math.floor((Date.now() - new Date(upd)) / 864e5) : null;
  const chips = [
    isVideoItem ? null : `<span class="dst-chip dst-${est[0]}" role="listitem"><i></i>${est[1]}</span>`,
    `<span class="dst-chip" role="listitem">${escH(item.category || 'General')}</span>`,
    isVideoItem ? null : `<span class="dst-chip" role="listitem"><ion-icon name="cloud-download-outline"></ion-icon>${nfx(dls)}</span>`,
    `<span class="dst-chip" role="listitem"><ion-icon name="heart-outline"></ion-icon>${nfx(item.likesCount || 0)}</span>`,
    dias == null ? null : `<span class="dst-chip" role="listitem">${dias === 0 ? 'Actualizado hoy' : dias === 1 ? 'Actualizado ayer' : `Actualizado hace ${dias} días`}</span>`,
  ].filter(Boolean);
  document.getElementById('dst-chips').innerHTML = chips.join('');
  sheet.classList.toggle('dst-aviso', ls !== 'online' && !isVideoItem);   // en revisión o caído, el aviso grande sigue visible
  // Icono de la publicación (cabecera estilo tienda del modo claro)
  const ico = document.getElementById('ds-icono');
  if (ico) {
    const m = item.image || '';
    ico.src = isYouTubeUrl(m) ? getYouTubeThumbnail(m) : ugEsVideoArchivo(m) ? (ugVideoThumb(m) || window.UG_PH) : (m ? cldOpt(m, 'c_fill,w_168,h_168,g_auto,q_auto,f_auto') : window.UG_PH);
  }
  fichaModo();
}

// ── Ficha como página de producto (estilos en lurveta-cards.css, ambos modos):
//    icono, título y autor arriba; datos y «Obtener»; las capturas van dentro de la ficha.
function fichaModo() {
  const sheet = document.getElementById('detail-sheet'), scroll = sheet?.querySelector('.sheet-scroll'), media = sheet?.querySelector('.sheet-media');
  if (scroll && media && media.parentNode !== scroll) scroll.appendChild(media);
}

// ── Ficha v6: portada que se funde con un brillo de su color, fila de 4 datos,
//    «Ver perfil» junto al autor y la nota del destino externo bajo el botón ─────
const UG_CAT_V6 = { Optimizacion: 'Optimización', Ajustes: 'Herramientas' };
function fichaV6(item, isVideoItem, sheet, caja, r, dls, nfx) {
  let st = document.getElementById('v6-stats');
  if (!st) {
    const panel = caja.querySelector('.dst-panel');
    st = document.createElement('div'); st.id = 'v6-stats'; st.className = 'v6-stats'; panel.before(st);
    const nt = document.createElement('div'); nt.id = 'v6-nota'; nt.className = 'v6-nota'; panel.after(nt);
    const amb = document.createElement('div'); amb.id = 'v6-amb'; amb.className = 'v6-amb'; amb.setAttribute('aria-hidden', 'true');
    sheet.insertBefore(amb, sheet.firstChild);
    const vp = document.createElement('button'); vp.type = 'button'; vp.id = 'v6-perfil'; vp.className = 'v6-perfil'; vp.textContent = 'Ver perfil';
    document.getElementById('ds-author').appendChild(vp);   // el clic sube a #ds-author, que ya abre el perfil
  }
  const conRes = r && r.n, cat = item.category || 'General';
  const celdas = [
    conRes ? [(+r.promedio || 0).toFixed(1).replace('.', ',') + ' ★', `${nfx(r.n)} reseña${r.n === 1 ? '' : 's'}`] : ['Nuevo', 'sin reseñas'],
    isVideoItem ? [nfx(item.vistas || 0), 'vistas'] : [nfx(dls), dls === 1 ? 'descarga' : 'descargas'],
    [UG_CAT_V6[cat] || cat, 'categoría'],
    isVideoItem ? ['Video', 'gratis'] : ['Gratis', 'sin tarjeta'],
  ];
  st.innerHTML = celdas.map(([b, s]) => `<div><b>${escH(String(b))}</b><span>${s}</span></div>`).join('');
  document.getElementById('v6-nota').textContent = isVideoItem ? '' : 'Archivo alojado en Lurveta y analizado con antivirus. Ningún antivirus garantiza que un archivo sea seguro.';
  const img = item.image || '', amb = document.getElementById('v6-amb');
  amb.style.backgroundImage = img && !/\.(mp4|webm|mov)(\?|$)/i.test(img) ? `url("${typeof cldOpt === 'function' ? cldOpt(img, 'c_limit,w_480,q_auto,f_auto') : img}")` : 'none';
}

// ── Renderiza la entrada destacada en el detail sheet ─────
function renderFeaturedEntry(container, item) {
  const cat   = item.category || 'General';
  const title = item.title    || 'Sin título';
  const img   = item.image    || '';
  const dl    = fmt(item.descargasEfectivas || 0);
  const ls    = item.linkStatus || 'online';
  const lsColor = ls === 'online' ? 'var(--g)' : ls === 'revision' ? '#ffcc00' : '#ff4343';
  const lsDot   = `<span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:${lsColor};margin-right:4px;vertical-align:middle"></span>`;

  container.innerHTML = `
    <div class="ds-featured-entry">
      <div class="ds-featured-label">
        <ion-icon name="pin"></ion-icon>
        Entrada del autor
      </div>
      <div class="ds-featured-card">
        <img src="${typeof cldOpt === 'function' ? cldOpt(img, 'c_limit,w_320,q_auto,f_auto') : img}" alt="${title}" loading="lazy" decoding="async"
             onerror="this.onerror=null;this.src=window.UG_PH">
        <div class="ds-featured-info">
          <div class="ds-featured-cat">${catLabel(cat)}</div>
          <div class="ds-featured-title">${title}</div>
          <div class="ds-featured-meta">
            ${lsDot}
            <ion-icon name="cloud-download-outline"></ion-icon>${dl} descargas
          </div>
        </div>
        <div class="ds-featured-arrow">
          <ion-icon name="chevron-forward-outline"></ion-icon>
        </div>
      </div>
    </div>`;

  container.querySelector('.ds-featured-card').addEventListener('click', () => openDetail(item));
}

// "hoy", "hace 3 días", "hace 2 meses"… (fecha de actualización en la ficha)
function ugHace(f) {
  const d = Math.floor((Date.now() - new Date(f)) / 864e5);
  if (!(d >= 0)) return '—';
  if (d < 1) return 'Hoy'; if (d < 2) return 'Ayer'; if (d < 7) return `Hace ${d} días`;
  if (d < 30) { const s = Math.floor(d / 7); return `Hace ${s} sem.`; }
  if (d < 365) { const m = Math.floor(d / 30); return `Hace ${m} ${m === 1 ? 'mes' : 'meses'}`; }
  const a = Math.floor(d / 365); return `Hace ${a} ${a === 1 ? 'año' : 'años'}`;
}

function closeDetail() {
  window.dispatchEvent(new Event('ug:detalle-cerrado'));
  ugSeo(null);
  // Cancelar vista pendiente si el usuario cierra antes del minuto
  if(_vistaTimer) { clearTimeout(_vistaTimer); _vistaTimer = null; }
  document.getElementById('detail-overlay').classList.remove('show');
  document.getElementById('detail-sheet').classList.remove('open');
  if(!tutActive && !nxOpen) document.body.style.overflow='';
  currentItem=null;
  const vid=document.getElementById('ds-media-vid'); vid.src=''; vid.style.display='none';
  const ytIf=document.getElementById('ds-yt-iframe'); if(ytIf) ytIf.remove();
  const injVid=document.getElementById('ds-injected-vid');
  if(injVid){ if(injVid._fsCleanup) injVid._fsCleanup(); injVid.remove(); }
  const fsBtn=document.getElementById('ds-vid-fs-btn'); if(fsBtn) fsBtn.remove();
  const theatBtn2=document.getElementById('ds-btn-theater'); if(theatBtn2) theatBtn2.remove();
  const apPanel=document.getElementById('autoplay-panel'); if(apPanel) apPanel.remove();
  if(_autoplayTimer){ clearTimeout(_autoplayTimer); _autoplayTimer=null; }
  // Restaurar overlay
  const overlay = document.querySelector('.sheet-media .sheet-media-overlay');
  if(overlay) overlay.style.display = '';
  const gal=document.getElementById('ds-gallery');
  if(gal){ gal.innerHTML=''; gal.style.display='none'; }
  ugCarruselQuitar();
}

// ── Carrusel de la portada (publicaciones con varias imágenes o videos) ──
function ugCarruselQuitar() {
  document.getElementById('ds-car')?.remove();
  document.getElementById('ds-car-dots')?.remove();
  document.getElementById('detail-sheet').classList.remove('ds-media-video');
}
function ugCarruselFicha(medias) {
  const caja = document.querySelector('#detail-sheet .sheet-media'), sheet = document.getElementById('detail-sheet');
  const img = document.getElementById('ds-media-img'), vid = document.getElementById('ds-media-vid');
  document.getElementById('ds-yt-iframe')?.remove();
  document.getElementById('ds-injected-vid')?.remove();
  img.style.display = 'none'; vid.style.display = 'none'; vid.src = '';
  const n = medias.length;
  const pista = document.createElement('div'); pista.id = 'ds-car'; pista.className = 'ds-car';
  pista.innerHTML = medias.map((m, i) => {
    if (isYouTubeUrl(m)) return `<div class="ds-slide" data-yt="${escH(getYouTubeId(m))}"><img src="${escH(getYouTubeThumbnail(m))}" alt="Video ${i + 1} de ${n}"><button type="button" class="ds-car-play" aria-label="Reproducir video"><ion-icon name="play"></ion-icon></button></div>`;
    // Videos: solo el póster hasta que su diapositiva se muestra (antes se pedían todos a la vez)
    if (ugEsVideoArchivo(m)) { const p = ugVideoThumb(m); return `<div class="ds-slide"><video src="${escH(ugVideoSrc(m))}"${p ? ` poster="${escH(p)}"` : ''} muted loop playsinline preload="none"></video></div>`; }
    const misma = window.R2?.urlPortada?.(m);
    return `<div class="ds-slide"><img src="${escH(misma || cldOpt(m, 'c_limit,w_800,q_auto,f_auto'))}"${misma ? '' : cldSrcset(m, UG_SS_FICHA, UG_SIZES_FICHA)} alt="Imagen ${i + 1} de ${n}" loading="lazy" decoding="async" onerror="this.onerror=null;this.removeAttribute('srcset');this.src=window.UG_PH"></div>`;
  }).join('');
  const puntos = document.createElement('div'); puntos.id = 'ds-car-dots'; puntos.className = 'ds-car-dots';
  puntos.innerHTML = medias.map((_, i) => `<button type="button" aria-label="Ver ${i + 1} de ${n}"${i ? '' : ' class="on"'}></button>`).join('');
  caja.insertBefore(pista, caja.querySelector('.sheet-media-overlay'));
  caja.appendChild(puntos);

  const slides = [...pista.children], botones = [...puntos.children];
  let actual = -1;
  const mostrar = () => {
    const paso = slides[1] ? slides[1].offsetLeft - slides[0].offsetLeft : (pista.clientWidth || 1);
    aplicar(Math.min(slides.length - 1, Math.round(pista.scrollLeft / (paso || 1))));
  };
  const aplicar = k => {
    if (k === actual) return; actual = k;
    botones.forEach((b, i) => b.classList.toggle('on', i === k));
    slides.forEach((s, i) => {
      const v = s.querySelector('video'); if (v) { if (i === k) v.play().catch(() => {}); else v.pause(); }
      if (i !== k && s._html) { s.innerHTML = s._html; s._html = null; }   // al salir de un video de YouTube se detiene
    });
    sheet.classList.toggle('ds-media-video', !!slides[k]?._html);
  };
  pista.addEventListener('scroll', mostrar, { passive: true });
  botones.forEach((b, i) => b.onclick = () => pista.scrollTo({ left: slides[i].offsetLeft - slides[0].offsetLeft, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  pista.addEventListener('click', e => {
    const s = e.target.closest('.ds-car-play')?.closest('.ds-slide'); if (!s) return;
    s._html = s.innerHTML;
    s.innerHTML = `<iframe src="https://www.youtube.com/embed/${s.dataset.yt}?autoplay=1&controls=1&rel=0&playsinline=1" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    sheet.classList.add('ds-media-video');
  });
  // Al abrir siempre se ve la primera diapositiva: se aplica sin medir (y su video, si lo hay, tras la apertura)
  if (window.R2?.trasApertura) { botones[0]?.classList.add('on'); const it0 = currentItem; window.R2.trasApertura(() => { if (currentItem === it0 && pista.isConnected) aplicar(0); }); }
  else aplicar(0);
}

document.getElementById('ds-close').addEventListener('click', closeDetail);
document.getElementById('detail-overlay').addEventListener('click', closeDetail);

// ── SWIPE DOWN para cerrar el detail sheet ────────────────
(function initSheetSwipe() {
  const sheet = document.getElementById('detail-sheet');
  const handle = sheet.querySelector('.sheet-handle');
  let startY = 0, startScroll = 0, dragging = false;
  const THRESHOLD = 90; // px hacia abajo para cerrar

  function onStart(e) {
    const scroll = sheet.querySelector('.sheet-scroll');
    // Solo iniciar swipe si el scroll interno está en top=0
    if(scroll && scroll.scrollTop > 4) return;
    startY = e.touches ? e.touches[0].clientY : e.clientY;
    startScroll = scroll ? scroll.scrollTop : 0;
    dragging = true;
    sheet.style.transition = 'none';
  }
  function onMove(e) {
    if(!dragging) return;
    const y = e.touches ? e.touches[0].clientY : e.clientY;
    const dy = y - startY;
    if(dy > 0) {
      e.preventDefault();
      sheet.style.transform = `translateY(${dy}px)`;
    }
  }
  function onEnd(e) {
    if(!dragging) return;
    dragging = false;
    sheet.style.transition = '';
    const y = e.changedTouches ? e.changedTouches[0].clientY : e.clientY;
    const dy = y - startY;
    if(dy > THRESHOLD) {
      sheet.style.transform = '';
      closeDetail();
    } else {
      sheet.style.transform = '';
    }
  }
  handle.addEventListener('touchstart', onStart, {passive:true});
  sheet.addEventListener('touchmove', onMove, {passive:false});
  sheet.addEventListener('touchend', onEnd, {passive:true});
})();

// ── COMMENTS ─────────────────────────────────────────────
async function loadComments(id) {
  const list = document.getElementById('ds-comments-list');
  try {
    const r = await fetch(`${API_URL}/comentarios/${id}`);
    const comms = await r.json();
    if(!comms.length) {
      list.innerHTML='<div class="no-comments">Sé el primero en comentar</div>';
      return;
    }
    list.innerHTML=comms.map(c=>`
      <div class="comment-item" data-u="${escH(c.usuario)}">
        <div class="comment-head">
          <div class="comment-avatar">${escH(avatarLetter(c.usuario))}</div>
          <div class="comment-user"><span class="cu-n">@${escH(c.usuario)}</span>${getBadge(c.usuario)}</div>
          <div class="comment-time">${timeAgo(c.fecha)}</div>
        </div>
        <div class="comment-text">${escH(c.texto)}</div>
      </div>`).join('');
    window.UGX?.estilizarComentarios?.(list);   // foto, marco, color e insignias de cada autor
  } catch(e) {
    list.innerHTML='<div class="no-comments" style="color:#ff4343">Error al cargar</div>';
  }
}

async function postComment(id) {
  const user = LS.get('user_admin');
  if(!user) { ugPedirSesion('comentar'); return; }
  const input = document.getElementById('ds-comment-input');
  const texto = input.value.trim();
  if(!texto) return;
  try {
    const r = await fetch(`${API_URL}/comentarios`,{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${LS.get('token')}`},
      body:JSON.stringify({itemId:id,texto})
    });
    if(r.ok) {
      input.value='';
      loadComments(id);
      toast('✅ Comentario publicado');
    } else {
      const d = await r.json().catch(() => ({}));   // antes un error no mostraba nada
      toast('❌ ' + (d.error || (r.status === 401 ? 'Inicia sesión de nuevo para comentar' : 'No se pudo publicar el comentario')));
    }
  } catch(e) { toast('❌ Error al comentar'); }
}

// ── FAVORITES ────────────────────────────────────────────
// Invitados: el favorito se guarda en este teléfono (favoritos + favoritos_inv) y, al
// crear la cuenta o iniciar sesión, se suben solos (ugSubirFavsInvitado). Al tercero se
// invita a crear la cuenta para no perderlos; antes no se interrumpe.
function ugPintarFav(id, on) {
  document.querySelectorAll(`[data-id="${id}"] .tile-fav-quick`).forEach(b => {
    b.className = 'tile-fav-quick' + (on ? ' active' : '');
    b.innerHTML = `<ion-icon name="${on ? 'heart' : 'heart-outline'}"></ion-icon>`;
  });
  const btnFav = document.getElementById('ds-btn-fav');
  if (btnFav && currentItem && currentItem._id === id) {
    btnFav.className = 'action-pill' + (on ? ' fav-active' : '');
    btnFav.innerHTML = `<ion-icon name="${on ? 'heart' : 'heart-outline'}"></ion-icon> ${on ? 'Guardado' : 'Favorito'}`;
  }
}
function ugFavInvitado(id) {
  let favs = LS.getJSON('favoritos_inv', []);
  const on = !favs.includes(id);
  favs = on ? [...favs, id].slice(-200) : favs.filter(f => f !== id);
  LS.setJSON('favoritos_inv', favs); LS.setJSON('favoritos', favs);
  ugPintarFav(id, on);
  window.dispatchEvent(new CustomEvent('ug:fav', { detail: { id, on } }));
  if (!on) { toast('💔 Quitado de favoritos'); return; }
  window.dispatchEvent(new CustomEvent('ug:guia', { detail: 'favorito' }));
  if (favs.length >= 3 && !LS.get('ug_fav_aviso')) {
    LS.set('ug_fav_aviso', '1');
    toast('Guardado en este dispositivo. Inicia sesión desde Perfil si quieres sincronizarlo.');
  } else toast(favs.length === 1 ? '🔖 Guardado en Favoritos (en este teléfono)' : `🔖 Guardado · llevas ${favs.length} en Favoritos`);
}
async function ugSubirFavsInvitado() {
  const pend = LS.getJSON('favoritos_inv', []), token = LS.get('token');
  if (!pend.length || !token || !LS.get('user_admin')) return;
  const hechos = [];
  for (const itemId of pend) {
    try {
      const r = await fetch(`${API_URL}/favoritos/add`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ itemId }) });
      if (r.ok || r.status === 400 || r.status === 409) hechos.push(itemId);
    } catch (_) {}
  }
  const quedan = LS.getJSON('favoritos_inv', []).filter(f => !hechos.includes(f));
  if (quedan.length) LS.setJSON('favoritos_inv', quedan); else LS.remove('favoritos_inv');
  const local = LS.getJSON('favoritos', []); hechos.forEach(f => { if (!local.includes(f)) local.push(f); }); LS.setJSON('favoritos', local);
  if (hechos.length) toast(`🔖 ${hechos.length} favorito${hechos.length > 1 ? 's' : ''} guardado${hechos.length > 1 ? 's' : ''} en tu cuenta`);
}
setTimeout(ugSubirFavsInvitado, 2500);

async function fav(id) {
  const user = LS.get('user_admin');
  if(!user || !LS.get('token')) { ugFavInvitado(id); return; }
  try {
    const cr = await fetch(`${API_URL}/favoritos/${user}`);
    if (!cr.ok) throw new Error('favoritos');
    const favs = await cr.json();
    const isFav = Array.isArray(favs) && favs.some(f=>f._id===id);
    if(isFav) {
      const rq = await fetch(`${API_URL}/favoritos/remove`,{
        method:'DELETE',
        headers:{'Content-Type':'application/json','Authorization':`Bearer ${LS.get('token')}`},
        body:JSON.stringify({itemId:id})
      });
      if (!rq.ok) throw new Error('favoritos');   // antes un 500 se anunciaba como hecho
      toast('💔 Eliminado de favoritos');
      let local=LS.getJSON('favoritos', []);
      local=local.filter(f=>f!==id);
      LS.setJSON('favoritos', local);
    } else {
      const rq = await fetch(`${API_URL}/favoritos/add`,{
        method:'POST',
        headers:{'Content-Type':'application/json','Authorization':`Bearer ${LS.get('token')}`},
        body:JSON.stringify({itemId:id})
      });
      if (!rq.ok) throw new Error('favoritos');
      toast('🔖 Guardado en Favoritos');
      window.dispatchEvent(new CustomEvent('ug:guia', { detail: 'favorito' }));
      let local=LS.getJSON('favoritos', []);
      if(!local.includes(id)){local.push(id); LS.setJSON('favoritos', local);}
      // La notificación al autor ahora la crea el backend en /favoritos/add
    }
    window.dispatchEvent(new CustomEvent('ug:fav', { detail: { id, on: !isFav } }));
    // Update all heart buttons for this id
    document.querySelectorAll(`[data-id="${id}"] .tile-fav-quick`).forEach(b=>{
      const newFav=!isFav;
      b.className='tile-fav-quick'+(newFav?' active':'');
      b.innerHTML=`<ion-icon name="${newFav?'heart':'heart-outline'}"></ion-icon>`;
    });
    // Actualizar likesCount en el item local y reflejar en todas las tiles
    const newFavGlobal = !isFav;
    const localItem = todosLosItems.find(i => i._id === id);
    if(localItem) {
      localItem.likesCount = Math.max(0, (localItem.likesCount||0) + (newFavGlobal ? 1 : -1));
      // Reflejar el contador en tiles normales y featured
      document.querySelectorAll(`[data-id="${id}"] .tile-downloads, [data-id="${id}"] .ft-dl`).forEach(el => {
        el.innerHTML = `<ion-icon name="heart"></ion-icon>${fmt(localItem.likesCount)}`;
        el.style.display = localItem.likesCount > 0 ? '' : 'none';
      });
      // Reflejar en tile-yt-likes (video tiles)
      document.querySelectorAll(`[data-id="${id}"] .tile-yt-likes`).forEach(el => {
        el.innerHTML = `<ion-icon name="heart"></ion-icon>${fmt(localItem.likesCount)}`;
      });
    }
    // Actualizar tambien el boton del detail sheet si el item abierto es este
    const btnFav = document.getElementById('ds-btn-fav');
    if(btnFav && currentItem && currentItem._id === id) {
      btnFav.className = 'action-pill' + (newFavGlobal ? ' fav-active' : '');
      btnFav.innerHTML = `<ion-icon name="${newFavGlobal?'heart':'heart-outline'}"></ion-icon> ${newFavGlobal?'Guardado':'Favorito'}`;
    }
  } catch(e) { toast('❌ Error al guardar'); window.dispatchEvent(new CustomEvent('ug:fav', { detail: { id, error: true } })); }
}

// ── SHARE ─────────────────────────────────────────────────
// Tarjeta para compartir: portada + título + descargas + marca, compuesta por Cloudinary
// (la misma que usan las páginas /p/ para WhatsApp y Facebook: modulos/seo.js → tarjeta)
function ugTarjeta(it) {
  const m = String(it?.image || '').match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)((?:[^/]+\/)*?)(v\d+\/.+)$/);
  if (!m || ugEsVideoArchivo(it.image)) return null;
  const enc = t => encodeURIComponent(String(t).replace(/[\u{10000}-\u{10FFFF}]/gu, '').replace(/\s+/g, ' ').trim())
    .replace(/%2C/g, '%252C').replace(/%2F/g, '%252F').replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29');
  const corta = (t, n) => { t = String(t || '').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
  const esV = it.category === 'Video', n = esV ? vistasVideo(it) : (it.descargasEfectivas || 0);
  const l2 = [n > 0 ? `${n.toLocaleString('es-CO')} ${esV ? 'vistas' : 'descargas'}` : catLabel(it.category), it.usuario ? '@' + it.usuario : ''].filter(Boolean).join(' · ');
  return m[1] + m[2] + ['c_fill,g_auto,w_1200,h_630', 'e_gradient_fade:40,y_-0.6,b_rgb:07080c',
    `l_text:Arial_60_bold:${enc(corta(it.title, 64))},co_white,c_fit,w_1080`, 'fl_layer_apply,g_south_west,x_60,y_120',
    `l_text:Arial_32_bold:${enc(l2)},co_rgb:F2A65A`, 'fl_layer_apply,g_south_west,x_60,y_62',
    'l_text:Arial_30_bold:lurveta,co_rgb:F2A65A,b_rgb:07080c,bo_14px_solid_rgb:07080c', 'fl_layer_apply,g_north_east,x_40,y_36',
    'q_auto:good,f_jpg'].join('/') + '/' + m[3];
}
// Enlace para compartir: la página estática (/p/…) si ya existe, que trae la vista previa lista
function ugUrlCompartir(it) {
  if (!it) return '';
  const estatica = (!it.status || it.status === 'aprobado') && it.createdAt && Date.now() - new Date(it.createdAt) > UG_PAGINA_LISTA_MS;
  // Nombre fijo por id: no depende del título (si el autor lo cambiaba, el enlace ya compartido daba 404)
  return estatica ? `https://lurveta.com/public/p/${it._id}.html` : `https://lurveta.com/?id=${it._id}`;
}
async function share(id) {
  const it = (currentItem && currentItem._id === id) ? currentItem : todosLosItems.find(i => i._id === id);
  const url = it ? ugUrlCompartir(it) : `${location.origin}${location.pathname}?id=${id}`;
  const titulo = it ? `${it.title} en Lurveta` : 'Mira este contenido en Lurveta';
  if(navigator.share) {
    // Se comparte el ENLACE de la publicación (antes iba la tarjeta como archivo de imagen y
    // WhatsApp y otras apps mandaban solo la foto, sin enlace). La vista previa con la portada
    // la pone la app de destino a partir del enlace (páginas /p/).
    try {
      await navigator.share({ title: titulo, text: `${titulo} 👇`, url });
      toast('✅ Compartido');
    } catch(e) { if (e?.name !== 'AbortError') copyToClipboard(url); }
  } else {
    copyToClipboard(url);
  }
}
function copyToClipboard(t) {
  if(navigator.clipboard) {
    navigator.clipboard.writeText(t).then(()=>toast('📋 Enlace copiado')).catch(()=>fallbackCopy(t));
  } else { fallbackCopy(t); }
}
function fallbackCopy(t) {
  const inp=document.createElement('input');
  inp.value=t; document.body.appendChild(inp);
  inp.select(); inp.setSelectionRange(0,99999);
  try{document.execCommand('copy');toast('📋 Enlace copiado');}catch(_){toast('❌ No se pudo copiar');}
  inp.remove();
}

// ── REPORT ────────────────────────────────────────────────
function openReportModal(id) {
  if (!ugPedirSesion('reportar contenido')) return;
  reportItemId=id;
  document.getElementById('report-modal').classList.add('show');
}
function closeReportModal() {
  document.getElementById('report-modal').classList.remove('show');
  reportItemId=null;
}
document.querySelectorAll('.report-opt').forEach(btn=>{
  btn.addEventListener('click',function() {
    const motivo=this.dataset.motivo;
    sendReport(reportItemId,motivo);
    closeReportModal();
  });
});

async function sendReport(id, motivo) {
  try {
    const user=LS.get('user_admin','Anónimo');
    const r=await fetch(`${API_URL}/items/report/${id}`,{
      method:'PUT',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${LS.get('token')}`},
      body:JSON.stringify({motivo,usuario:user})
    });
    const data=await r.json();
    if(r.ok) {
      const labels={caido:'Link caído',viejo:'Obsoleto',malware:'Malware'};
      toast(`✅ Reporte enviado: ${labels[motivo]||motivo}`);
      if(data.linkStatus==='revision') {
        document.querySelectorAll(`[data-id="${id}"] .tile-status`).forEach(s=>{
          s.className='tile-status revision';
          s.innerHTML='<span class="tile-status-dot"></span>Revisión';
        });
      }
    } else if(r.status===429) {
      toast('⏱️ Ya reportaste este contenido recientemente');
    } else { toast('❌ Error al reportar'); }
  } catch(e) { toast('❌ Error de conexión'); }
}

// ── PROFILE NAVIGATION ───────────────────────────────────
function visitarPerfil(usuario) {
  window.location.href=`./perfil-publico.html?usuario=${encodeURIComponent(usuario)}`;
}

// ── HANDLE MAIL (abuse) ─────────────────────────────────
function handleMail(e) {
  if(e) e.preventDefault();
  const email='mr.m0onster@protonmail.com';
  const sub=encodeURIComponent('Soporte - LURVETA');
  const body=encodeURIComponent('Hola, necesito ayuda con...\n\n[Describe tu problema aquí]');
  window.location.href=`mailto:${email}?subject=${sub}&body=${body}`;
}

// ── BOTTOM NAV TABS ───────────────────────────────────────
document.querySelectorAll('.nav-tab[data-tab]').forEach(tab=>{
  tab.addEventListener('click',function(){
    const t=this.dataset.tab;
    switchTab(t);
  });
});

// ── El inicio recuerda en qué parte ibas ──
// · Al cambiar de pestaña y volver, el catálogo queda donde estaba (las demás pestañas empiezan arriba).
// · Al volver a Lurveta desde otra página (perfil, blog…) o al recargar, se restaura la posición
//   si fue hace menos de 30 min, con la misma categoría y sin una búsqueda distinta.
const UG_POS = 'ug_pos_inicio';
let ugScrollInicio = 0, ugGuardarPosT = null;
const lvTabPositions = new Map(); let lvTabFrame = 0;
// Posición relativa al catálogo: lo de arriba (carrusel, avisos) puede pintarse después y no debe correrla
const ugTopCatalogo = () => { const o = document.getElementById('output'); return o ? o.getBoundingClientRect().top + scrollY : 0; };
function ugGuardarPosicion() {
  if (typeof currentTab !== 'undefined' && currentTab !== 'main') return;
  if (document.getElementById('detail-sheet')?.classList.contains('open')) return;
  try { sessionStorage.setItem(UG_POS, JSON.stringify({ y: Math.round(scrollY), d: Math.round(scrollY - ugTopCatalogo()), t: Date.now(), cat: typeof activeCategory !== 'undefined' ? activeCategory : '', q: document.getElementById('buscador')?.value || '' })); } catch (_) {}
}
addEventListener('scroll', () => { clearTimeout(ugGuardarPosT); ugGuardarPosT = setTimeout(ugGuardarPosicion, 250); }, { passive: true });
addEventListener('pagehide', ugGuardarPosicion);
document.addEventListener('visibilitychange', () => { if (document.hidden) ugGuardarPosicion(); });
(function ugRestaurarPosicion() {
  let p; try { p = JSON.parse(sessionStorage.getItem(UG_POS) || 'null'); } catch (_) {}
  const q = new URLSearchParams(location.search);
  if (location.hash || !p || p.y < 200 || Date.now() - p.t > 30 * 60e3 || q.has('id') || q.has('v') || q.has('tab')) return;
  try { history.scrollRestoration = 'manual'; } catch (_) {}
  const t0 = Date.now();
  (function intentar() {
    if (Date.now() - t0 > 8000) return;   // el catálogo no llegó: se queda arriba
    const lista = document.querySelectorAll('#output .game-tile').length;
    const mismaVista = (typeof activeCategory === 'undefined' || activeCategory === p.cat) && (document.getElementById('buscador')?.value || '') === p.q;
    if (lista && !mismaVista) return;
    const meta = () => p.d == null ? p.y : Math.round(ugTopCatalogo() + p.d);
    if (lista && document.documentElement.scrollHeight >= meta() + innerHeight * .5) {
      scrollTo({ top: meta(), behavior: 'instant' });
      // Lo de arriba aún puede crecer: se corrige ~2 s mientras la persona no toque la página
      let tocó = false; const t = () => { tocó = true; }; ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(e => addEventListener(e, t, { once: true, passive: true }));
      const fin = Date.now() + 2000;
      (function ajustar() { if (tocó || Date.now() > fin) return; if (Math.abs(scrollY - meta()) > 30) scrollTo({ top: meta(), behavior: 'instant' }); setTimeout(ajustar, 150); })();
      return;
    }
    setTimeout(intentar, 120);
  })();
})();

function switchTab(t) {
  if (t === 'upload' && !ugPedirSesion('publicar contenido')) return;
  const desde = typeof currentTab !== 'undefined' ? currentTab : '';
  if (desde && desde !== t && !document.getElementById('detail-sheet')?.classList.contains('open')) lvTabPositions.set(desde, scrollY);
  if (desde === 'main' && t !== 'main') ugScrollInicio = scrollY;
  const abrirPublicar = t === 'upload';
  if(t==='upload') t='profile';
  if(abrirPublicar) setTimeout(() => pfOpenPublish && pfOpenPublish(true), 150);
  currentTab=t;
  document.body.dataset.tab = t;   // la cabecera de la app se oculta en Perfil (upgames-v6.css)
  window.dispatchEvent(new CustomEvent('ug:tab', { detail: t }));   // pistas de la guía (upgames-guia.js)
  document.querySelectorAll('.nav-tab').forEach(x=>x.classList.remove('active'));
  // Favoritos y Ganancias/Economía se abren desde el Perfil: la barra marca Perfil (data-tabs)
  const navBtn = [...document.querySelectorAll('.nav-tab[data-tab]')].find(b => (b.dataset.tabs || b.dataset.tab).split(' ').includes(t));
  if(navBtn) navBtn.classList.add('active');
  document.getElementById('main-view').style.display=t==='main'?'':'none';
  document.getElementById('category-row').style.display=t==='main'?'':'none';
  // Carousel: reanudar en main, pausar en otros tabs
  if(t==='main') heroStartAutoplay && heroStartAutoplay();
  else heroStop && heroStop();
  const favsView     = document.getElementById('favs-view');
  const economiaView = document.getElementById('economia-view');
  const profileView  = document.getElementById('profile-view');
  document.getElementById('new-view')?.classList.toggle('active', t==='new');
  if(t==='new') window.UGNew?.abrir();
  favsView.classList.toggle('active',     t==='favs');
  economiaView.classList.toggle('active', t==='economia');
  profileView.classList.toggle('active',  t==='profile');
  if(t==='favs')     renderFavs();
  if(t==='economia') { renderEconomia(); pfStartEcoPolling(); ecoCargarPlan(); window.UGX?.hub(); }
  else               { pfStopEcoPolling(); }
  if(t==='profile')  renderProfile();
  // Cada pestaña empieza arriba; el inicio vuelve a donde lo dejaste
  if (desde !== t) { cancelAnimationFrame(lvTabFrame); lvTabFrame = requestAnimationFrame(() => { if (currentTab === t) scrollTo({ top: lvTabPositions.get(t) ?? (t === 'main' ? ugScrollInicio : 0), behavior: 'instant' }); }); }
}

// Volver desde Chats o un perfil con «atrás» (sin caché de página): se recupera la pestaña y su scroll.
// El inicio ya recuerda su posición (ugRestaurarPosicion); aquí se cubren Perfil, Favoritos, Economía y NEW.
(function lvRestaurarPestana() {
  addEventListener('pagehide', () => { try { sessionStorage.setItem('lv_bib_estado', JSON.stringify({ tab: typeof currentTab !== 'undefined' ? currentTab : 'main', y: Math.round(scrollY), t: Date.now() })); } catch (_) {} });
  let tipo = 'navigate'; try { tipo = performance.getEntriesByType('navigation')[0]?.type || 'navigate'; } catch (_) {}
  if (tipo !== 'back_forward' || new URLSearchParams(location.search).has('tab')) return;
  let e = null; try { e = JSON.parse(sessionStorage.getItem('lv_bib_estado') || 'null'); } catch (_) {}
  if (!e || !e.tab || e.tab === 'main' || Date.now() - e.t > 30 * 60e3) return;
  document.addEventListener('DOMContentLoaded', () => setTimeout(() => {
    if (typeof switchTab !== 'function' || currentTab !== 'main') return;
    switchTab(e.tab);
    setTimeout(() => scrollTo({ top: e.y, behavior: 'instant' }), 450);
  }, 320), { once: true });
})();

// ── FAVORITES VIEW ────────────────────────────────────────
async function renderFavs() {
  const user = LS.get('user_admin');
  const cont = document.getElementById('favs-grid');
  if(!cont) return;
  if(!user && LS.getJSON('favoritos_inv', []).length) {
    const ids = LS.getJSON('favoritos_inv', []);
    const items = ids.map(id => todosLosItems.find(i => i._id === id)).filter(Boolean).reverse();
    cont.innerHTML = `<div class="ugx-fav-cta"><b>❤️ ${ids.length} favorito${ids.length > 1 ? 's' : ''} guardado${ids.length > 1 ? 's' : ''} en este teléfono</b><span>Crea tu cuenta gratis y tenlos en todos tus dispositivos.</span><a href="${ugUrlLogin(true)}" class="btn-login-action">Crear cuenta gratis</a></div>`;
    items.forEach(it => cont.appendChild(createTile(it, false)));
    return;
  }
  if(!user) {
    cont.innerHTML=`<div class="empty-state">
      <ion-icon name="person-circle-outline"></ion-icon>
      <h3>Inicia sesión</h3>
      <p>Guarda tus juegos favoritos y recíbelos en todos tus dispositivos.</p><a href="${ugUrlLogin(true)}" class="btn-login-action" style="margin-top:14px;display:inline-flex">Crear cuenta gratis</a><p style="margin-top:10px;font-size:.82rem"><a href="${ugUrlLogin(false)}" style="color:#32D583">Ya tengo cuenta</a></p>
    </div>`;
    return;
  }
  cont.innerHTML='<div class="pf-empty"><ion-icon name="sync-outline"></ion-icon><p>Cargando...</p></div>';
  try {
    const res = await fetch(`${API_URL}/favoritos/${user}`);
    const data = await res.json();
    const favs = Array.isArray(data) ? data : [];
    if(!favs.length) {
      cont.innerHTML=`<div class="empty-state">
        <ion-icon name="heart-outline"></ion-icon>
        <h3>Sin favoritos aún</h3>
        <p>Guarda contenido que te guste pulsando ❤️</p>
      </div>`;
      return;
    }
    cont.innerHTML='';
    favs.forEach(item => {
      if(!item) return;
      const card = document.createElement('div');
      card.className='pf-vault-card';
      card.innerHTML=`
        <img src="${escH(cldOpt(item.image||window.UG_PH, CLD_TILE))}" alt="${escH(item.title||'')}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=window.UG_PH">
        <div class="pf-vault-info">
          <div class="pf-vault-title">${escH(String(item.title||'Sin título').substring(0,40))}</div>
          <div class="pf-vault-user">@${escH(item.usuario||'Anónimo')}</div>
          <div class="pf-vault-actions">
            <button class="pf-vault-btn access" onclick="window.open('${API_URL}/descargas/${item._id}','_blank','noopener')"><ion-icon name="cloud-download"></ion-icon> Acceder</button>
            <button class="pf-vault-btn remove" onclick="pfRemoveFav('${item._id}')"><ion-icon name="trash"></ion-icon> Quitar</button>
          </div>
        </div>`;
      cont.appendChild(card);
    });
  } catch(e) {
    cont.innerHTML='<div class="pf-empty" style="color:#ff4343"><p>Error al cargar favoritos</p></div>';
  }
}

// ── ECONOMIA VIEW ──────────────────────────────────────────
async function renderEconomia() {
  const user = LS.get('user_admin');
  if(!user) {
    const cont = document.getElementById('economia-view');
    if(cont) cont.innerHTML=`
      <div class="favs-header"><ion-icon name="cash-outline"></ion-icon> Mi Economía</div>
      <div class="empty-state" style="padding:40px 20px">
        <ion-icon name="person-circle-outline"></ion-icon>
        <h3>Inicia sesión</h3>
        <p>Con una cuenta publicas tus creaciones, recibes regalos en tus lives y apoyos de la comunidad en Lurs (la moneda de Lurveta), y puedes hacerte Premium: 50 mensajes de Nexa cada 3 horas (hasta 700 por semana) y más visibilidad. Descargar es gratis y sin anuncios, con o sin cuenta.</p><a href="${ugUrlLogin(true)}" class="btn-login-action" style="margin-top:14px;display:inline-flex">Crear cuenta gratis</a><p style="margin-top:10px;font-size:.82rem"><a href="${ugUrlLogin(false)}" style="color:#32D583">Ya tengo cuenta</a></p>
      </div>`;
    return;
  }
  // Setear pfUser si aún no está seteado
  if(!pfUser) pfUser = user;
  // Registrar listeners de botones (por si es la primera vez que se abre esta vista)
  const btnPago   = document.getElementById('pf-btn-solicitar-pago');
  if(btnPago && !btnPago._listenerAdded) {
    btnPago.addEventListener('click', pfSolicitarPago);
    btnPago._listenerAdded = true;
  }
  pfStartEcoPolling();
}

// ── PROFILE TAB ──────────────────────────────────────────
function renderProfile() {
  const user = LS.get('user_admin');
  if(!user) {
    document.getElementById('pf-not-logged').style.display='';
    document.getElementById('pf-logged').style.display='none';
    return;
  }
  document.getElementById('pf-not-logged').style.display='none';
  document.getElementById('pf-logged').style.display='';
  pfInit(user);
}

// ═══════════════════════════════════════════════════════════
// PERFIL INTEGRADO — FULL LOGIC
// ═══════════════════════════════════════════════════════════
const PF_API = window.UG_CONFIG?.API_URL || "https://api.lurveta.com";
let pfUser = null;
let pfInitialized = false;
let pfCurrentEditId = null;
let pfPerfilSolicitud = 0;
function pfInvalidarPerfil() { ++pfPerfilSolicitud; }
function pfMostrarAvatar(url) {
  const valor = typeof url === 'string' ? url.trim() : '';
  const img = document.getElementById('pf-avatar-img'), ico = document.getElementById('pf-avatar-icon');
  if (img) { img.onerror = () => { img.style.display = 'none'; if (ico) ico.style.display = ''; }; if (valor) img.src = cldOpt(valor, CLD_AVATAR); else img.removeAttribute('src'); img.style.display = valor ? 'block' : 'none'; }
  if (ico) ico.style.display = valor ? 'none' : '';
  const inp = document.getElementById('pf-input-avatar-url'); if (inp) inp.value = valor;
  const prev = document.getElementById('pf-preview-avatar');
  if (prev) { prev.innerHTML = '<ion-icon name="person"></ion-icon>'; if (valor) { const pi = document.createElement('img'); pi.alt = 'Avatar'; pi.onerror = () => { if (prev.firstChild === pi) prev.innerHTML = '<ion-icon name="person"></ion-icon>'; }; pi.src = valor; prev.replaceChildren(pi); } }
}
function pfMostrarBio(bio) {
  const valor = typeof bio === 'string' ? bio : '';
  const el = document.getElementById('pf-bio'); if (el) el.textContent = valor.trim() ? valor : 'Sin biografía';
  const inp = document.getElementById('pf-input-bio'); if (inp) inp.value = valor;
  const count = document.getElementById('pf-bio-count'); if (count) count.textContent = String(valor.length);
}

function pfInit(user) {
  pfUser = user;
  if(pfInitialized) {
    // Refresh data
    pfChatBadge();
    pfLoadUserData();
    pfLoadHistorial();
    pfLoadEconomia();
    pfLoadTarjetas();
    return;
  }
  pfInitialized = true;
  pfChatBadge();
  pfLoadUserData();
  pfLoadHistorial();
  pfLoadBoveda();
  pfLoadEconomia();
  pfLoadTarjetas();
  pfInitForm();
  if (document.documentElement.dataset.experiencia !== 'business') pfSwitchTab('colecciones');
}

// ── Load user data (badge, bio, avatar, stats) ──
async function pfLoadUserData() {
  if(!pfUser) return;
  const usuario = pfUser, solicitud = ++pfPerfilSolicitud;
  const vigente = () => solicitud === pfPerfilSolicitud && pfUser === usuario;
  document.getElementById('pf-username').textContent = usuario;
  const hd = document.getElementById('pf-handle'); if (hd) hd.textContent = '@' + pfUser;

  try {
    // Solo MI perfil (antes se descargaba la lista de TODOS los usuarios para buscarlo)
    const res = await fetch(`${PF_API}/usuarios/perfil-publico/${encodeURIComponent(pfUser)}`);
    const pd  = await res.json();
    const ud  = pd && pd.usuario;
    if (!vigente()) return;
    if (!res.ok || !ud) return;
    pfApplyBanner(ud.banner || '');
    if (typeof pfSetMeta === 'function') pfSetMeta({ socialLinks: Array.isArray(ud.socialLinks) ? ud.socialLinks : [] });
    if (typeof pfRenderSocialLinks === 'function') pfRenderSocialLinks(ud.socialLinks);
    // Píldoras bajo el nombre (v6): Premium y fecha de alta
    const pills = document.getElementById('pf-pills');
    if (pills) {
      const f = new Date(ud.createdAt || ud.fecha || 0), mes = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sep.', 'oct.', 'nov.', 'dic.'];
      pills.innerHTML = [ud.premium ? '<span class="pf-pill oro">★ Premium</span>' : '', f.getTime() > 0 ? `<span class="pf-pill">Desde ${mes[f.getMonth()]} ${f.getFullYear()}</span>` : ''].join('');
    }

    const nivel = Number(ud.verificadoNivel) || 0;
    document.getElementById('pf-badge').innerHTML = '';
    if(nivel > 0) {
      const cls = ['','lv1','lv2','lv3'][nivel]||'lv3';
      const ico = nivel === 3 ? 'checkmark-done-circle-sharp' : 'checkmark-circle';
      document.getElementById('pf-badge').innerHTML =
        `<ion-icon name="${ico}" class="verificado-badge ${cls}" title="Verificado nivel ${nivel}"></ion-icon>`;
    }

    pfMostrarAvatar(ud.avatar);
    pfMostrarBio(ud.bio);
    document.getElementById('pf-stat-followers').textContent = ud.seguidores || 0;
    document.getElementById('pf-stat-following').textContent = ud.siguiendo || 0;
  } catch(e) { console.error('pfLoadUserData', e); }

  // Stats
  try {
    const sr = await fetch(`${PF_API}/usuarios/stats-seguimiento/${encodeURIComponent(usuario)}`);
    if(sr.ok) {
      const sd = await sr.json();
      if (!vigente()) return;
      if(sd.stats) {
        document.getElementById('pf-stat-followers').textContent = sd.stats.seguidores || 0;
        document.getElementById('pf-stat-following').textContent = sd.stats.siguiendo || 0;
      }
    }
  } catch(e) {}

  // (El contador de publicaciones lo actualiza pfLoadHistorial: evita descargar dos veces la lista)

  // Gamificación — XP y nivel en header de perfil
  try {
    const token = LS.get('token');
    if(token) {
      const gr = await fetch(`${PF_API}/gamification/me`, { headers: { Authorization: `Bearer ${token}` } });
      if(gr.ok) {
        const gd = await gr.json();
        if (!vigente()) return;
        const g = gd.gamification || gd;
        if(g && g.nivel) {
          const xpEl = document.getElementById('pf-stat-xp');
          if(xpEl) { xpEl.textContent = `Nv.${g.nivel} · ${(g.xp||0).toLocaleString()} XP`; }
        }
      }
    }
  } catch(_) {}
}

// ── Inner tab switching ──
function pfSwitchTab(tabName, el) {
  if (document.documentElement.dataset.experiencia !== 'business' && ['historial','pagos','reportes','publicar'].includes(tabName)) { tabName = 'colecciones'; el = null; }
  if (tabName === 'publicar') { pfOpenPublish(true); return; }
  document.querySelectorAll('.perfil-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.perfil-tab-content').forEach(c => c.classList.remove('active'));
  if(el) el.classList.add('active');
  else document.querySelector(`[data-pftab="${tabName}"]`)?.classList.add('active');
  const tc = document.getElementById(`pf-tab-${tabName}`);
  if(tc) tc.classList.add('active');
  if(tabName === 'historial') pfLoadHistorial();
  if(tabName === 'boveda') pfLoadBoveda();
  if(tabName === 'reportes') pfLoadReportes();
  if(tabName === 'pagos') pfLoadHistorialPagos();
  if(tabName === 'colecciones') window.UGR?.colecciones(localStorage.getItem('user_admin') || '', document.getElementById('pf-colecciones'), { propio: true });
  if(tabName === 'economia') pfStartEcoPolling();
  else pfStopEcoPolling();
}

// ── Historial sub-nav ──
function histSwitchSubTab(tab, el) {
  document.querySelectorAll('.hist-subnav-tab').forEach(t => t.classList.remove('active'));
  if(el) el.classList.add('active');
  const panelPub = document.getElementById('hist-panel-publicaciones');
  const panelVid = document.getElementById('hist-panel-videos');
  if(panelPub) panelPub.style.display = tab === 'publicaciones' ? 'block' : 'none';
  if(panelVid) panelVid.style.display = tab === 'videos' ? 'block' : 'none';
}

// ── Publicaciones / Videos (pestañas superiores tipo Instagram) ──
function pfShowPosts(sub, el) {
  sub = sub === 'videos' ? 'videos' : 'publicaciones';
  const btn = el || document.querySelector(`.perfil-tab[data-sub="${sub}"]`);
  pfSwitchTab('historial', btn);
  histSwitchSubTab(sub);
  if (!el) document.getElementById('pf-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ── Menús de la fila de acciones del perfil (Publicar y Ajustes) ──
function pfMenu(id, btn) {
  const m = document.getElementById(id); if (!m) return;
  const abrir = m.hidden;
  pfMenuCerrar();
  if (!abrir) return;
  m.hidden = false; btn.setAttribute('aria-expanded', 'true');
  pfMenuEncajar(m);
  pfMenuAbierto = m;
  window.visualViewport?.addEventListener('resize', pfMenuReencajar);
  window.addEventListener('resize', pfMenuReencajar);
  window.addEventListener('scroll', pfMenuReencajar, { passive: true });   // arriba o abajo según dónde quede el botón
  setTimeout(() => document.addEventListener('click', pfMenuFuera), 0);
}
// El menú se ancla al botón, pero nunca sale de la pantalla visible: sin «Publicar» (cuenta personal) el botón de
// Ajustes queda a la izquierda y el menú alineado a su derecha se salía por el borde izquierdo.
let pfMenuAbierto = null;
let pfMenuMarco = 0;
function pfMenuReencajar() { cancelAnimationFrame(pfMenuMarco); pfMenuMarco = requestAnimationFrame(() => { if (pfMenuAbierto && !pfMenuAbierto.hidden) pfMenuEncajar(pfMenuAbierto); }); }
function pfMenuEncajar(m) {
  const M = 12, vv = window.visualViewport;
  const vx = vv ? vv.offsetLeft : 0, vy = vv ? vv.offsetTop : 0, vw = vv ? vv.width : innerWidth, vh = vv ? vv.height : innerHeight;
  Object.assign(m.style, { left: '', right: '', top: '', bottom: '', maxWidth: `${vw - 2 * M}px`, maxHeight: '', overflowY: '' });
  const ancla = m.offsetParent?.getBoundingClientRect(); if (!ancla) return;
  // Caja de maquetación (offset*), no getBoundingClientRect: la animación de entrada la escala al 96 %
  const caja = () => { const left = ancla.left + m.offsetLeft, top = ancla.top + m.offsetTop; return { left, top, right: left + m.offsetWidth, bottom: top + m.offsetHeight, height: m.offsetHeight }; };
  let r = caja();
  const dx = r.left < vx + M ? vx + M - r.left : r.right > vx + vw - M ? vx + vw - M - r.right : 0;
  if (dx) Object.assign(m.style, { left: `${r.left + dx - ancla.left}px`, right: 'auto' });
  // Vertical: debajo si cabe; si no, encima si hay más sitio; si tampoco, con su propio scroll
  const nav = document.getElementById('bottom-nav')?.getBoundingClientRect();   // solo cuenta si es una barra inferior (en escritorio no lo es)
  const suelo = (nav && nav.height && nav.bottom >= vy + vh - 2 && nav.top > vy + vh / 2 ? nav.top : vy + vh) - M;
  r = caja();
  if (r.bottom > suelo) {
    const abajo = suelo - r.top, arriba = ancla.top - 8 - (vy + M);
    if (arriba > abajo) { Object.assign(m.style, { top: 'auto', bottom: 'calc(100% + 8px)' }); if (r.height > arriba) Object.assign(m.style, { maxHeight: `${arriba}px`, overflowY: 'auto' }); }
    else Object.assign(m.style, { maxHeight: `${Math.max(abajo, 120)}px`, overflowY: 'auto' });
  }
}
function pfMenuCerrar() {
  document.querySelectorAll('#profile-view .pf-menu').forEach(m => { m.hidden = true; });
  document.querySelectorAll('#profile-view [aria-haspopup="menu"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  document.removeEventListener('click', pfMenuFuera);
  window.visualViewport?.removeEventListener('resize', pfMenuReencajar);
  window.removeEventListener('resize', pfMenuReencajar);
  window.removeEventListener('scroll', pfMenuReencajar);
  pfMenuAbierto = null;
}
function pfMenuFuera(e) { if (!e.target.closest('.pf-dd')) pfMenuCerrar(); }
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !pfMenuAbierto) return;
  const btn = document.querySelector('#profile-view [aria-haspopup="menu"][aria-expanded="true"]');
  pfMenuCerrar(); btn?.focus();   // el foco vuelve al botón que abrió el menú
});

// ── "Crear publicación": botón que despliega todo el formulario ──
function pfOpenPublish(open) {
  const wrap = document.getElementById('pf-publish-wrap');
  const btn  = document.getElementById('pf-create-btn');
  if (!wrap) return;
  const abrir = open === undefined ? wrap.hidden : !!open;
  if (abrir && document.documentElement.dataset.experiencia !== 'business') { window.LurvetaBusiness?.abrir(); return; }
  wrap.hidden = !abrir;
  btn?.setAttribute('aria-expanded', String(abrir));
  btn?.classList.toggle('open', abrir);
  if (typeof pfpVigilar === 'function') pfpVigilar(abrir);   // vista previa en vivo solo con el formulario abierto
  if (abrir) {
    wrap.classList.remove('pf2-publish-in'); void wrap.offsetWidth; wrap.classList.add('pf2-publish-in');
    setTimeout(() => (btn && btn.offsetParent ? btn : wrap).scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }
}
function pfTogglePublish() { pfOpenPublish(); }

// ── Mensajes sin leer (botón Chats del perfil) ──
async function pfChatBadge() {
  const el = document.getElementById('pf-chat-n');
  const token = LS.get('token');
  if (!el) return;
  if (!token) { el.hidden = true; el.textContent = ''; return; }
  try {
    // Chats privados + grupos (si el servidor aún no tiene grupos, cuenta 0)
    const h = { headers: { Authorization: `Bearer ${token}` } };
    const [d, g] = await Promise.all([fetch(`${PF_API}/chat/no-leidos`, h), fetch(`${PF_API}/grupos/no-leidos`, h)].map(p => p.then(r => r.ok ? r.json() : null).catch(() => null)));
    if (LS.get('token') !== token) return;
    const n = (Number(d?.noLeidos) || 0) + (Number(g?.noLeidos) || 0);
    el.textContent = n > 99 ? '99+' : n; el.hidden = !n;
  } catch (_) {}
}
setInterval(() => { if (!document.hidden && currentTab === 'profile') pfChatBadge(); }, 30000);

// ── Compartir el perfil público ──
async function pfShareProfile() {
  if (!pfUser) return;
  const url = new URL(`perfil-publico.html?usuario=${encodeURIComponent(pfUser)}`, document.baseURI).href;   // baseURI = /public/ también en la portada (/)
  try {
    if (navigator.share) { await navigator.share({ title: `@${pfUser} en Lurveta`, url }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('🔗 Enlace de tu perfil copiado'); }
  catch (_) { prompt('Copia el enlace de tu perfil:', url); }
}

// ── Form: upload ──
function pfInitForm() {
  ['pf-addTitle','pf-addDescription','pf-addLink','pf-addImage'].forEach(id => {
    const el = document.getElementById(id);
    if(el) el.addEventListener('input', pfUpdatePreview);
    if(id === 'pf-addTitle' && el) el.addEventListener('input', pfValidateTitle);
  });
  const btn = document.getElementById('pf-subirBtn');
  if(btn) btn.addEventListener('click', pfSubirJuego);
  const btnV = document.getElementById('pf-subirVideoBtn');
  if(btnV) btnV.addEventListener('click', pfSubirVideo);
  // Video preview live update
  const vidTitle = document.getElementById('pf-vid-title');
  if(vidTitle) vidTitle.addEventListener('input', pfUpdateVideoPreview);
  document.addEventListener('click', e => {
    if(!e.target.closest('.pf-info-icon') && !e.target.closest('.pf-tooltip')) {
      document.querySelectorAll('.pf-tooltip').forEach(t => t.classList.remove('active'));
    }
  });
  // PayPal
  document.getElementById('pf-btn-solicitar-pago')?.addEventListener('click', pfSolicitarPago);
  // Edit save
  document.getElementById('pf-edit-save-btn')?.addEventListener('click', pfSaveEdit);
  // Init category form state
  pfOnCategoryChange('Juego', document.querySelector('.pf-cat-btn[data-cat="Juego"]'));
}

const PF_BANNED = ['crack','cracked','crackeado','crackeo','pirata','pirateado','piratear',
  'gratis','free','gratuito','full','completo','complete','premium gratis','pro gratis',
  'descargar gratis','download free'];
const PF_BANNED_VISUAL = ['crack','cracked','crackeado','crackeo','pirata','pirateado',
  'gratis','free','gratuito','full','completo','complete','premium','pro','descargar','download'];
const PF_ALLOWED_LINKS = ['mediafire.com','mega.nz','mega.co.nz','drive.google.com',
  'gofile.io','onedrive.live.com','icloud.com','proton.me','pcloud.com',
  'pixeldrain.com','1fichier.com','qiwi.gg','krakenfiles.com','dropbox.com','github.com','github.io','sto.romsfast.com','clarodrive.com', 'cdn-icons-png.flaticon.com',
  'api.lurveta.com'];

function pfAnalizarLink(url) {
  if(!url) return { ok: null };
  try {
    const h = new URL(url).hostname.replace('www.','');
    const ok = PF_ALLOWED_LINKS.some(d => h === d || h.endsWith('.'+d));
    if(!ok) return { ok:false, msg:'❌ Solo se permite MediaFire, Mega, Drive, etc. Sin acortadores.' };
    if(url.toLowerCase().endsWith('.exe')||url.toLowerCase().endsWith('.msi'))
      return { ok:false, msg:'⚠️ No enlaces directos a .exe. Usa .zip o .rar' };
    return { ok:true };
  } catch(e) { return { ok:false, msg:'❌ Formato de enlace inválido.' }; }
}

function pfPreviewSlot(slotIdx) {
  const ids = ['pf-addImage','pf-addImage2','pf-addImage3','pf-addImage4'];
  const url = document.getElementById(ids[slotIdx])?.value.trim();
  const prev = document.getElementById('pf-slot-prev-' + slotIdx);
  if(!prev) return;
  if(!url) { prev.classList.remove('show'); return; }
  const img = prev.querySelector('img');
  const displaySrc = isYouTubeUrl(url) ? getYouTubeThumbnail(url) : url;
  img.src = displaySrc;
  img.onerror = () => { prev.classList.remove('show'); prev.classList.add('rota'); };   // (via.placeholder.com ya no existe)
  img.onload = () => prev.classList.remove('rota');
  prev.classList.add('show');
  if (slotIdx === 0) pfpRender();
}

function pfUpdatePreview() {
  pfpRender();
  const linkEl = document.getElementById('pf-addLink');
  if(linkEl && linkEl.value.trim()) {
    const r = pfAnalizarLink(linkEl.value.trim());
    linkEl.classList.toggle('valid', r.ok === true);
    linkEl.classList.toggle('invalid', r.ok === false);
  } else if(linkEl) { linkEl.classList.remove('valid','invalid'); }
}

/* ── Vista previa fiel de la publicación: como la tarjeta del catálogo, con tu estilo ──
   Antes usaba via.placeholder.com (ya no existe: imagen rota) y solo cambiaba al pegar la portada. */
let _pfpSnap = '', _pfpTimer = null;
function pfpRender() {
  const v = id => (document.getElementById(id)?.value || '').trim();
  const titulo = v('pf-addTitle'), cat = v('pf-addCategory') || 'Juego', img = v('pf-addImage'), link = v('pf-addLink'), desc = v('pf-addDescription');
  const snap = [titulo, cat, img, link, desc.length].join('|'); if (snap === _pfpSnap) return; _pfpSnap = snap;
  const t = document.getElementById('pf-prev-title'); if (t) t.textContent = titulo || 'Título de tu publicación';
  const tag = document.getElementById('pf-prev-tag'); if (tag) tag.textContent = catLabel(cat).toUpperCase();
  const box = document.getElementById('pfp-prev-img');
  if (box) {
    const src = img ? (isYouTubeUrl(img) ? getYouTubeThumbnail(img) : img) : '';
    if (src) { box.innerHTML = `<img src="${ugEsc(src)}" alt="">${isYouTubeUrl(img) ? '<i class="pfp-play">▶</i>' : ''}`; box.querySelector('img').onerror = () => { box.innerHTML = '<span>⚠️ No se pudo cargar la imagen</span>'; }; }
    else box.innerHTML = '<span>Sin portada</span>';
  }
  document.getElementById('pfp-portada')?.classList.toggle('con', !!img);
  const yo = LS.get('user_admin', ''), au = document.getElementById('pfp-prev-autor');
  if (au && !au.dataset.ok && yo) { au.dataset.ok = '1'; au.innerHTML = `<span class="pfp-prev-av"></span><span class="pfp-prev-n">@${ugEsc(yo)}</span>`; window.UGX?.tarjetas?.([yo]).then(ts => { const tj = ts[yo.toLowerCase()]; window.UGX?.pintarAvatar?.(au.querySelector('.pfp-prev-av'), tj, yo[0].toUpperCase()); window.UGX?.aplicarEstilo?.(tj?.estilo || {}, { nombre: au.querySelector('.pfp-prev-n') }); }); }
  // Lista de lo que falta (simple y en lenguaje claro)
  const lk = link ? pfAnalizarLink(link) : { ok: null };
  const items = [
    [titulo.length >= 5, titulo ? (titulo.length >= 5 ? 'Título listo' : 'El título es muy corto') : 'Escribe un título'],
    [lk.ok === true, !link ? 'Pega el enlace de descarga' : lk.ok ? 'Enlace permitido' : (lk.msg || 'Revisa el enlace').replace(/^\W+\s*/, '')],
    [!!img, img ? 'Portada lista' : 'Agrega una portada (las publicaciones con portada se descargan mucho más)'],
    [desc.length >= 30, desc.length >= 30 ? 'Descripción lista' : 'Opcional: una descripción ayuda a que te encuentren'],
  ];
  const ul = document.getElementById('pfp-check');
  if (ul) ul.innerHTML = items.map(([ok, txt], i) => `<li class="${ok ? 'ok' : i === 3 ? 'opc' : 'falta'}">${ok ? '✓' : i === 3 ? '○' : '•'} ${ugEsc(txt)}</li>`).join('');
}
// Plantillas de descripción por categoría (modulos/plantillas.js) y "Que Nexa la escriba"
let _pfpPlantillas = null;
// modo 'edit' = mismos botones dentro del modal Editar publicación
const pfpIds = modo => modo === 'edit'
  ? { desc: 'pf-edit-description', title: 'pf-edit-title', cat: 'pf-edit-category', btn: 'pfe-nexus-desc', extras: 'pf-edit-extra-fields' }
  : { desc: 'pf-addDescription', title: 'pf-addTitle', cat: 'pf-addCategory', btn: 'pfp-nexus-desc', extras: 'pf-extra-fields' };
async function pfpPlantilla(modo) {
  const I = pfpIds(modo);
  const ta = document.getElementById(I.desc); if (!ta) return;
  try { if (!_pfpPlantillas) _pfpPlantillas = (await (await fetch(`${API_URL}/items/plantillas`)).json()).plantillas || {}; } catch (_) { return toast('⚠️ No se pudo cargar la plantilla'); }
  const cat = document.getElementById(I.cat)?.value || 'Juego', tpl = _pfpPlantillas[cat] || _pfpPlantillas.Juego || '';
  if (ta.value.trim() && !(await customConfirm({ icon: '📋', title: '¿Usar la plantilla?', msg: 'Reemplazará lo que ya escribiste en la descripción.', okText: 'Reemplazar' }))) return;
  ta.value = tpl; ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus();
  const i = tpl.indexOf('• \n'); if (i >= 0) ta.setSelectionRange(i + 2, i + 2);   // cursor en el primer espacio por llenar
}
async function pfpNexusDescribe(modo) {
  const I = pfpIds(modo);
  const ta = document.getElementById(I.desc), b = document.getElementById(I.btn); if (!ta || !b) return;
  const title = (document.getElementById(I.title)?.value || '').trim();
  if (title.length < 3) return toast('✏️ Escribe primero el título');
  const tk = LS.get('token'); if (!tk) return ugPedirSesion('usar Nexa');
  if (ta.value.trim() && !(await customConfirm({ icon: '✦', title: '¿Que Nexa la escriba?', msg: 'Nexa reemplazará lo que escribiste en la descripción.', okText: 'Continuar' }))) return;
  const extras = pfLeerExtras(document.getElementById(I.extras));
  b.disabled = true; const txt = b.textContent; b.textContent = '✦ Escribiendo…';
  try {
    const r = await fetch(`${API_URL}/items/describir`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` },
      body: JSON.stringify({ title, category: document.getElementById(I.cat)?.value || 'Juego', extras }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.success) return toast('⚠️ ' + (d.error || 'Nexa no pudo escribirla ahora'));
    ta.value = d.descripcion; ta.dispatchEvent(new Event('input', { bubbles: true }));
    toast(d.fuente === 'nexus' ? '✦ Lista. Revísala y completa lo que diga "(complétalo)"' : '📋 Te dejamos la plantilla con lo que sabemos del título');
  } catch (_) { toast('⚠️ Error de conexión'); }
  finally { b.disabled = false; b.textContent = txt; }
}

// Los campos que llenan la nube o Nexa cambian sin evento "input": se revisa cada 700 ms solo con el formulario abierto
function pfpVigilar(on) { clearInterval(_pfpTimer); _pfpTimer = on ? setInterval(() => { if (!document.hidden) pfpRender(); }, 700) : null; if (on) { _pfpSnap = ''; pfpRender(); } }
document.getElementById('pf-tab-publicar')?.addEventListener('input', () => pfpRender());

function pfValidateTitle() {
  const el = document.getElementById('pf-addTitle');
  if(!el) return;
  const txt = el.value.toLowerCase();
  const bad = PF_BANNED_VISUAL.some(k => new RegExp('\\b'+k+'\\b','i').test(txt));
  el.classList.toggle('invalid', bad && txt.length > 0);
  if(bad && txt.length > 0) el.classList.remove('valid');
}

// ══════════════════════════════════════════════════════
// FORMULARIO DINÁMICO POR CATEGORÍA
// ══════════════════════════════════════════════════════

const CLOUDINARY_CLOUD_NAME = 'dd4w2plxn';
const CLOUDINARY_UPLOAD_PRESET = 'upgames_videos';

// Config por categoría: icono, label, campos extra
const CAT_CONFIG = {
  Juego: {
    icon: 'game-controller', label: 'SUBIR JUEGO',
    extras: [
      { id:'pf-ex-plataforma', label:'Plataforma', type:'select',
        options:['PC','Android','iOS','PlayStation','Xbox','Nintendo Switch','Multi-plataforma'] },
      { id:'pf-ex-size', label:'Tamaño del archivo', type:'text', placeholder:'Ej: 25 GB' },
      { id:'pf-ex-requisitos', label:'Requisitos mínimos (opcional)', type:'textarea', placeholder:'CPU, RAM, GPU...' },
    ]
  },
  Mod: {
    icon: 'construct', label: 'SUBIR MOD',
    extras: [
      { id:'pf-ex-juego-base', label:'Juego base', type:'text', placeholder:'Ej: GTA V, Minecraft...' },
      { id:'pf-ex-version', label:'Versión compatible', type:'text', placeholder:'Ej: v1.0.3' },
    ]
  },
  Apps: {
    icon: 'phone-portrait', label: 'SUBIR APP',
    extras: [
      { id:'pf-ex-so', label:'Sistema Operativo', type:'select',
        options:['Android','iOS','Windows','macOS','Linux','Multi-plataforma'] },
      { id:'pf-ex-version', label:'Versión de la app', type:'text', placeholder:'Ej: 2.4.1' },
      { id:'pf-ex-size', label:'Tamaño', type:'text', placeholder:'Ej: 120 MB' },
    ]
  },
  Software: {
    icon: 'code-slash', label: 'SUBIR SOFTWARE',
    extras: [
      { id:'pf-ex-licencia', label:'Licencia', type:'select',
        options:['Open Source','Freeware','Shareware','MIT','GPL','Apache 2.0','Otro'] },
      { id:'pf-ex-so', label:'Sistema Operativo', type:'select',
        options:['Windows','macOS','Linux','Multi-plataforma'] },
      { id:'pf-ex-version', label:'Versión', type:'text', placeholder:'Ej: 3.2.0' },
    ]
  },
  Ajustes: {
    icon: 'settings', label: 'SUBIR HERRAMIENTA',
    extras: [
      { id:'pf-ex-tipo-herramienta', label:'Tipo de herramienta', type:'select',
        options:['Config / CFG','Script','Plugin','Extension','Pack de texturas','Otro'] },
      { id:'pf-ex-compatible', label:'Compatible con', type:'text', placeholder:'Ej: Windows 10/11, GTA V...' },
    ]
  },
  Optimizacion: {
    icon: 'speedometer', label: 'SUBIR OPTIMIZACIÓN',
    extras: [
      { id:'pf-ex-tipo-opt', label:'Tipo de mejora', type:'select',
        options:['Mejora de FPS','Reducción de lag','Visual/Gráficos','Audio','Red / Latencia','Otro'] },
      { id:'pf-ex-compatible', label:'Compatible con', type:'text', placeholder:'Ej: Windows 10/11...' },
    ]
  }
};

let pfCurrentCategory = 'Juego';
let pfCloudinaryWidget = null;
let pfVideoUrl = '';
let pfVideoSelectedType = 'Tutorial';

function pfOnCategoryChange(cat, btnEl) {
  pfCurrentCategory = cat;
  // Update hidden input
  const catInput = document.getElementById('pf-addCategory');
  if(catInput) catInput.value = cat;

  // Update category button styles
  document.querySelectorAll('#pf-cat-grid .pf-cat-btn').forEach(b => b.classList.remove('active'));
  if(btnEl) btnEl.classList.add('active');

  const formStd = document.getElementById('pf-form-standard');
  const formVid = document.getElementById('pf-form-video');

  if(cat === 'Video') {
    if(formStd) formStd.style.display = 'none';
    if(formVid) formVid.style.display = 'block';
    pfLoadFeaturedSelector();
    return;
  }

  if(formStd) formStd.style.display = 'block';
  if(formVid) formVid.style.display = 'none';

  const cfg = CAT_CONFIG[cat] || CAT_CONFIG['Juego'];

  // Update header icon + label
  const icon  = document.getElementById('pf-form-icon');
  const label = document.getElementById('pf-form-cat-label');
  if(icon)  icon.setAttribute('name', cfg.icon);
  if(label) label.textContent = cfg.label;

  // Render extra fields
  pfRenderExtras(document.getElementById('pf-extra-fields'), cat, 'pf-ex-');
}

// Campos extra de una categoría (plataforma, tamaño, consola…). Los usa Publicar
// (prefijo pf-ex-) y Editar (prefijo pf-edit-ex-, con los valores que ya tenía).
const pfExKey = id => id.replace(/^pf-ex-/, '');
function pfRenderExtras(zone, cat, prefijo, valores) {
  if(!zone) return;
  const cfg = CAT_CONFIG[cat] || CAT_CONFIG['Juego'];
  valores = valores || {};
  zone.innerHTML = '';
  (cfg.extras || []).forEach(field => {
    const key = pfExKey(field.id), id = prefijo + key, val = valores[key] != null ? String(valores[key]) : '';
    const group = document.createElement('div');
    group.className = 'pf-form-group';
    let inputHTML = '';
    if(field.type === 'select') {
      const opts = val && !field.options.includes(val) ? [...field.options, val] : field.options;
      inputHTML = `<select id="${id}" class="pf-select" data-key="${key}">
        <option value="">— Sin especificar —</option>
        ${opts.map(o=>`<option value="${ugEsc(o)}"${o === val ? ' selected' : ''}>${ugEsc(o)}</option>`).join('')}
      </select>`;
    } else if(field.type === 'textarea') {
      inputHTML = `<textarea id="${id}" class="pf-textarea" data-key="${key}" maxlength="600" placeholder="${ugEsc(field.placeholder||'')}">${ugEsc(val)}</textarea>`;
    } else {
      inputHTML = `<input type="text" id="${id}" class="pf-input" data-key="${key}" maxlength="120" placeholder="${ugEsc(field.placeholder||'')}" value="${ugEsc(val)}">`;
    }
    group.innerHTML = `<label class="pf-label" for="${id}">${field.label}</label>${inputHTML}`;
    zone.appendChild(group);
  });
}
function pfLeerExtras(zone) {
  const out = {};
  zone?.querySelectorAll('[data-key]').forEach(x => { const v = (x.value || '').trim(); if (v) out[x.dataset.key] = v; });
  return out;
}

// ── Video type selector ──
function pfSelectVidType(type, btnEl) {
  pfVideoSelectedType = type;
  document.querySelectorAll('.pf-vid-type-btn').forEach(b => b.classList.remove('active'));
  if(btnEl) btnEl.classList.add('active');
  document.getElementById('pf-vid-type').value = type;
  pfUpdateVideoPreview();
}

// ══════════════════════════════════════════════════════
// FEATURED ENTRY SELECTOR — Video Form
// ══════════════════════════════════════════════════════
let pfFeaturedItems = [];   // cache of non-video items for the selector

async function pfLoadFeaturedSelector() {
  if(!pfUser) return;

  // If an item is already selected, don't re-render the list
  const alreadySelected = document.getElementById('pf-vid-featured-id')?.value;
  if(alreadySelected) return;

  const list    = document.getElementById('pf-featured-list');
  const loading = document.getElementById('pf-featured-loading');
  if(!list) return;

  if(loading) { loading.style.display = 'flex'; list.innerHTML = ''; list.appendChild(loading); }

  try {
    const token = LS.get('token');
    const res = await fetch(`${PF_API}/items/user/${pfUser}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    const data = await res.json();
    const items = Array.isArray(data) ? data : [];
    // Only approved, non-video items
    pfFeaturedItems = items.filter(i => i.category !== 'Video' && i.status !== 'pendiente' && i.status !== 'pending');
    pfRenderFeaturedList(pfFeaturedItems);
  } catch(e) {
    if(list) list.innerHTML = '<div style="padding:14px;color:var(--txt3);font-size:.75rem;text-align:center">Error al cargar publicaciones</div>';
  }
}

function pfRenderFeaturedList(items) {
  const list = document.getElementById('pf-featured-list');
  if(!list) return;

  if(!items.length) {
    list.innerHTML = `<div style="padding:16px;color:var(--txt3);font-size:.75rem;text-align:center;display:flex;flex-direction:column;gap:6px;align-items:center">
      <ion-icon name="cloud-offline-outline" style="font-size:1.4rem"></ion-icon>
      <span>No tienes publicaciones aprobadas disponibles</span>
    </div>`;
    return;
  }

  list.innerHTML = items.map(item => {
    // Argumentos como JSON y luego escapados para el atributo: una comilla del título no sale del string de JS
    const args = escH(JSON.stringify([String(item._id || ''), item.title || '', item.image || '', item.category || 'General']));
    return `
      <div class="pf-featured-item" onclick="pfSelectFeaturedItem(...${args})">
        <img src="${escH(item.image || window.UG_PH)}"
             alt="" loading="lazy"
             onerror="this.onerror=null;this.src=window.UG_PH">
        <div class="pf-featured-item-info">
          <div class="pf-featured-item-cat">${catLabel(item.category)}</div>
          <div class="pf-featured-item-title">${(item.title || 'Sin título').substring(0, 52)}</div>
        </div>
        <ion-icon name="pin-outline" class="pf-featured-item-add"></ion-icon>
      </div>`;
  }).join('');
}

function pfFilterFeaturedItems(query) {
  if(!query.trim()) { pfRenderFeaturedList(pfFeaturedItems); return; }
  const q = query.toLowerCase();
  const filtered = pfFeaturedItems.filter(i =>
    (i.title    || '').toLowerCase().includes(q) ||
    (i.category || '').toLowerCase().includes(q)
  );
  pfRenderFeaturedList(filtered);
}

function pfSelectFeaturedItem(id, title, image, cat) {
  document.getElementById('pf-vid-featured-id').value = id;
  const img = document.getElementById('pf-featured-sel-img');
  img.src = image || window.UG_PH;
  img.onerror = () => { img.src = window.UG_PH; };
  document.getElementById('pf-featured-sel-title').textContent = title;
  document.getElementById('pf-featured-sel-cat').textContent   = cat;
  document.getElementById('pf-featured-selected').style.display = 'flex';
  // Hide search + list
  const wrap = document.getElementById('pf-featured-search-wrap');
  const list = document.getElementById('pf-featured-list');
  if(wrap) wrap.style.display = 'none';
  if(list) list.style.display = 'none';
  toast('📌 Entrada anclada al video');
}

function pfClearFeaturedItem() {
  document.getElementById('pf-vid-featured-id').value = '';
  document.getElementById('pf-featured-selected').style.display = 'none';
  const wrap = document.getElementById('pf-featured-search-wrap');
  const list = document.getElementById('pf-featured-list');
  if(wrap) { wrap.style.display = ''; const inp = document.getElementById('pf-featured-search'); if(inp) inp.value = ''; }
  if(list) list.style.display = '';
  pfRenderFeaturedList(pfFeaturedItems);
}

// ── Cloudinary Widget UNIVERSAL (imágenes y videos) ──
// Usa sources:['local'] → abre directo el selector de archivos del teléfono (rápido).
// El widget maneja el preset correctamente (por eso no da "cloud_name is disabled").
let pfUniversalWidget = null;
let pfWidgetCallback  = null;

function pfGetUniversalWidget() {
  if(!pfUniversalWidget) {
    pfUniversalWidget = cloudinary.createUploadWidget({
      cloudName: CLOUDINARY_CLOUD_NAME,
      uploadPreset: CLOUDINARY_UPLOAD_PRESET,
      sources: ['local'],
      resourceType: 'auto',
      maxFileSize: 1610612736, // 1,5 GB (el plan de Cloudinary puede fijar un tope menor: ver el mensaje de error abajo)
      maxChunkSize: 20000000,  // sube por partes de 20 MB: aguanta mejor los datos móviles
      multiple: false,
      cropping: false,
      showAdvancedOptions: false,
      showSkipCropButton: false,
      styles: {
        palette: {
          window: '#0A0B0F', windowBorder: '#32D583', tabIcon: '#32D583',
          menuIcons: '#9090aa', textDark: '#f0f0f8', textLight: '#f0f0f8',
          link: '#32D583', action: '#32D583', inactiveTabIcon: '#555570',
          error: '#ff4343', inProgress: '#5AC8FA', complete: '#32D583', sourceBg: '#0d0d1a'
        }
      }
    }, (error, result) => {
      if(error) {
        const msg = String(error.message || error.statusText || error || 'Error');
        // El plan de almacenamiento rechaza archivos más pesados que su tope: explicar qué hacer
        const tope = /exceeds maximum|too large|maximum allowed/i.test(msg);
        if(pfWidgetCallback) pfWidgetCallback({ error: tope ? 'Ese archivo pesa más de lo que hoy acepta la nube de Lurveta (100 MB por video). Comprímelo (p. ej. a 720p) o súbelo a YouTube y pega el enlace.' : msg });
        return;
      }
      if(result.event === 'progress' && pfWidgetCallback) {
        pfWidgetCallback({ progress: Math.round(result.info.progress || 0) });
      }
      if(result.event === 'success' && pfWidgetCallback) {
        pfWidgetCallback({ url: result.info.secure_url });
      }
    });
  }
  return pfUniversalWidget;
}

// Abre el widget y resuelve con la URL subida
// ── Widget de IMAGEN con recorte (portada 3:1, foto 1:1) ──
// Devuelve una URL de Cloudinary ya recortada y optimizada (formato y tamaño
// automáticos), así una foto de 4000px o HEIC del móvil se ve bien y carga rápido.
const _pfImgWidgets = {};
// El widget de Cloudinary se descarga en segundo plano (biblioteca.html → ugCargarCloudinary);
// si el usuario publica antes de que termine, se espera aquí.
function ugCloudinaryListo() {
  if (window.cloudinary) return Promise.resolve();
  const p = window.ugCargarCloudinary && window.ugCargarCloudinary();
  return p ? p.catch(() => { throw new Error('No se pudo cargar el subidor. Revisa tu conexión.'); })
           : Promise.reject(new Error('No se pudo cargar el subidor. Revisa tu conexión.'));
}

function pfImageUpload(opts = {}) {
  return ugCloudinaryListo().then(() => pfImageUploadListo(opts));
}
function pfImageUploadListo({ aspect = 1, transform = CLD_AVATAR, folder = 'avatars' } = {}) {
  return new Promise((resolve, reject) => {
    const key = String(aspect);
    let done = false;
    const finish = (fn, v) => { if (!done) { done = true; fn(v); } };
    _pfImgWidgets[key + '_cb'] = { resolve: v => finish(resolve, v), reject: e => finish(reject, e) };
    if (!_pfImgWidgets[key]) {
      _pfImgWidgets[key] = cloudinary.createUploadWidget({
        cloudName: CLOUDINARY_CLOUD_NAME,
        uploadPreset: CLOUDINARY_UPLOAD_PRESET,
        folder,
        sources: ['local', 'camera', 'url'],
        resourceType: 'image',
        clientAllowedFormats: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'avif'],
        maxImageFileSize: 25 * 1024 * 1024,
        multiple: false,
        cropping: true,
        croppingAspectRatio: aspect,
        croppingCoordinatesMode: 'custom',
        croppingShowDimensions: true,
        showSkipCropButton: false,
        language: 'es',
        text: { es: { crop: { title: aspect === 1 ? 'Recorta tu foto' : 'Recorta tu portada', crop_btn: 'Listo' } } },
        styles: { palette: { window: '#0A0B0F', windowBorder: '#32D583', tabIcon: '#32D583', menuIcons: '#9090aa', textDark: '#f0f0f8', textLight: '#f0f0f8', link: '#32D583', action: '#32D583', inactiveTabIcon: '#555570', error: '#ff4343', inProgress: '#5AC8FA', complete: '#32D583', sourceBg: '#0d0d1a' } }
      }, (error, result) => {
        const cb = _pfImgWidgets[key + '_cb'];
        if (!cb) return;
        if (error) { cb.reject(new Error(error.message || error.statusText || 'No se pudo subir la imagen')); return; }
        if (result.event === 'success') {
          const info = result.info || {};
          let url = info.secure_url || '';
          const c = info.coordinates && info.coordinates.custom && info.coordinates.custom[0];
          const crop = c ? `c_crop,x_${Math.round(c[0])},y_${Math.round(c[1])},w_${Math.round(c[2])},h_${Math.round(c[3])}/` : '';
          url = url.replace('/image/upload/', `/image/upload/${crop}${transform}/`).replace(/\.(heic|heif)$/i, '.jpg');
          cb.resolve(url);
          try { _pfImgWidgets[key].close(); } catch (_) {}
        }
        if (result.event === 'close') cb.resolve(null);   // cerró sin subir
      });
    }
    _pfImgWidgets[key].open();
  });
}

function pfWidgetUpload(onProgress) {
  return new Promise((resolve, reject) => {
    pfWidgetCallback = (res) => {
      if(res.error) { reject(new Error(res.error)); pfWidgetCallback = null; }
      else if(res.progress !== undefined && onProgress) onProgress(res.progress);
      else if(res.url) { resolve({ success: true, url: res.url }); pfWidgetCallback = null; }
    };
    ugCloudinaryListo().then(() => pfGetUniversalWidget().open(), e => { pfWidgetCallback = null; reject(e); });
  });
}

// ── Video form: usa el widget universal ──
function pfOpenCloudinaryWidget() { pfOpenVideoUpload(); }

async function pfOpenVideoUpload() {
  pfCldShowUploading();
  try {
    const data = await pfWidgetUpload((pct) => {
      const fill = document.getElementById('pf-cld-progress-fill');
      if(fill) fill.style.width = pct + '%';
    });
    if(data.success) {
      pfVideoUrl = data.url;
      document.getElementById('pf-vid-url').value = pfVideoUrl;
      pfCldShowDone(pfVideoUrl);
      toast('✅ Video subido a la nube');
    }
  } catch(e) {
    toast('❌ ' + e.message);
    pfCldShowIdle();
  }
}

function pfCldShowIdle() {
  document.getElementById('pf-cld-idle').style.display = '';
  document.getElementById('pf-cld-uploading').style.display = 'none';
  document.getElementById('pf-cld-done').style.display = 'none';
}
function pfCldShowUploading() {
  document.getElementById('pf-cld-idle').style.display = 'none';
  document.getElementById('pf-cld-uploading').style.display = '';
  document.getElementById('pf-cld-done').style.display = 'none';
}
function pfCldShowDone(url) {
  document.getElementById('pf-cld-idle').style.display = 'none';
  document.getElementById('pf-cld-uploading').style.display = 'none';
  document.getElementById('pf-cld-done').style.display = '';
  const vid = document.getElementById('pf-vid-preview');
  if(vid) { vid.src = ugVideoSrc(url); }
  pfUpdateVideoPreview();
}

// ── Video card preview update ──
function pfUpdateVideoPreview() {
  const title = document.getElementById('pf-vid-title')?.value || 'Título del Video';
  const thumb = document.getElementById('pf-vid-thumbnail')?.value || '';
  const type  = pfVideoSelectedType || 'Tutorial';

  document.getElementById('pf-vpc-title').textContent = title;
  document.getElementById('pf-vpc-type').textContent  = type;

  const img = document.getElementById('pf-vpc-img');
  if(thumb) {
    img.src = thumb;
    const prev = document.getElementById('pf-vid-thumb-prev');
    if(prev) { prev.querySelector('img').src = thumb; prev.classList.add('show'); }
  } else if(pfVideoUrl) {
    // Auto-generate thumbnail from Cloudinary (replace extension with .jpg)
    img.src = ugVideoThumb(pfVideoUrl) || pfVideoUrl.replace(/\.(mp4|webm|mov|avi)/i, '.jpg');
  }
}

// ── Upload Video to backend ──
async function pfSubirVideo() {
  if(!pfUser) return toast('⚠️ Debes iniciar sesión.');
  const ahora = Date.now();
  const ult = LS.get('ultima_publicacion');
  if(ult && ahora - parseInt(ult) < 30000) {
    const s = Math.ceil((30000-(ahora-parseInt(ult)))/1000);
    return toast(`⏱️ Anti-spam: Espera ${s}s antes de publicar.`);
  }

  const titulo = document.getElementById('pf-vid-title')?.value.trim();
  const desc   = document.getElementById('pf-vid-description')?.value.trim();
  const vidUrl = document.getElementById('pf-vid-url')?.value.trim();
  const thumb  = document.getElementById('pf-vid-thumbnail')?.value.trim();
  const type   = document.getElementById('pf-vid-type')?.value || 'Tutorial';
  const duracion = document.getElementById('pf-vid-duracion')?.value.trim() || '';
  const featuredItemId = document.getElementById('pf-vid-featured-id')?.value.trim() || '';

  if(!titulo)  return toast('⚠️ El título es obligatorio.');
  if(!vidUrl)  return toast('⚠️ Debes subir un video primero.');

  // Auto-thumb desde Cloudinary si no hay manual
  // Sin portada manual: fotograma del video (antes, con un .3gp quedaba el mismo video como "imagen")
  const thumbFinal = thumb || ugVideoThumb(vidUrl) || (ugEsVideoArchivo(vidUrl) ? '' : vidUrl);

  const token = LS.get('token');
  if(!token) { toast('⚠️ Tu sesión expiró. Vuelve a entrar.'); setTimeout(() => { location.href='../login.html'; }, 1200); return; }

  const btn = document.getElementById('pf-subirVideoBtn');
  btn.textContent = 'Publicando...'; btn.disabled = true;
  try {
    const res = await fetch(`${PF_API}/items/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({
        title:    titulo,
        description: desc,
        link:     vidUrl,
        image:    thumbFinal,
        images:   [],
        category: 'Video',
        videoType: type,
        extraData: duracion ? { duracion } : {},
        featuredItemId: featuredItemId || undefined,
        usuario:  pfUser,
        status:   'pendiente'
      })
    });
    if(res.ok) {
      LS.set('ultima_publicacion', Date.now().toString());
      window.dispatchEvent(new CustomEvent('ug:guia', { detail: 'publicar' }));
      toast('✅ Video publicado. Esperando aprobación.');
      window.UGPublicar?.reiniciar();
      // Reset form
      document.getElementById('pf-vid-title').value = '';
      document.getElementById('pf-vid-description').value = '';
      document.getElementById('pf-vid-thumbnail').value = '';
      document.getElementById('pf-vid-url').value = '';
      pfVideoUrl = '';
      pfCldShowIdle();
      pfCloudinaryWidget = null;
      pfUpdateVideoPreview();
      // Reset featured selector
      pfFeaturedItems = [];
      pfClearFeaturedItem();
      pfLoadHistorial();
      pfLoadUserData();
    } else {
      const err = await res.json();
      toast('❌ ' + (err.error || err.message || 'Error al publicar'));
    }
  } catch(e) { toast('❌ Error de conexión'); }
  finally { btn.innerHTML='<ion-icon name="cloud-upload"></ion-icon> PUBLICAR VIDEO'; btn.disabled=false; }
}

// ── Nexa: revisar la publicación antes de enviarla ──
let _pfNx = null;   // { firma, res } — última revisión hecha
function pfFormPublicacion() {
  const v = id => (document.getElementById(id)?.value || '').trim();
  // Archivo alojado en Lurveta (paso 3): sustituye al enlace externo
  const archivoId = window.UGArchivoPub?.archivoId() || null;
  return { title: v('pf-addTitle'), description: v('pf-addDescription'), link: archivoId ? '' : v('pf-addLink'), archivoId, image: v('pf-addImage'),
    images: ['pf-addImage2', 'pf-addImage3', 'pf-addImage4'].map(v).filter(Boolean), category: document.getElementById('pf-addCategory')?.value || pfCurrentCategory };
}
async function pfRevisarConNexus(conIA) {
  const d = pfFormPublicacion(), out = document.getElementById('pf-nexus-res'), btn = document.getElementById('pf-nexus-btn');
  if (!d.title || !(d.link || d.archivoId)) { if (conIA) toast('✦ Escribe al menos el título y sube el archivo para que Nexa lo revise'); return null; }
  const token = LS.get('token'); if (!token) return null;
  if (conIA && out) {
    out.innerHTML = `<div class="pf-nx-load"><span class="pf-nx-orb"></span><div><b>Nexa está revisando tu publicación…</b><small>Abriendo tu enlace, comprobando la portada y el texto</small></div></div>`;
    if (btn) btn.disabled = true;
  }
  try {
    const r = await fetch(`${PF_API}/items/precheck`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ ...d, ia: !!conIA }) });
    const res = await r.json().catch(() => ({}));
    if (!r.ok || !res.success) { if (out && conIA) out.innerHTML = `<div class="pf-nx-res warn">${ugEsc(res.error || 'Nexa no pudo revisar ahora. Puedes publicar igualmente.')}</div>`; return null; }
    _pfNx = { firma: [d.title, d.link || d.archivoId, d.image, d.description.length].join('|'), res };
    if (out) pfPintarNexus(res, out);
    return res;
  } catch (_) { return null; } finally { if (btn) btn.disabled = false; }
}
function pfPintarNexus(r, out) {
  const ic = { ok: '✅', info: 'ℹ️', warn: '⚠️', bad: '❌' };
  const orden = { bad: 0, warn: 1, info: 2, ok: 3 };
  const hechos = [...r.hechos].sort((a, b) => orden[a.tipo] - orden[b.tipo]);
  out.innerHTML = `<div class="pf-nx-res ${r.problemas ? 'bad' : r.avisos ? 'warn' : 'ok'}">
    <div class="pf-nx-h"><span class="pf-nexus-ic">✦</span><b>${r.problemas ? `${r.problemas} problema(s) por corregir` : r.avisos ? 'Casi lista: revisa los avisos' : '¡Lista para publicar!'}</b></div>
    <p>${ugEsc(r.resumen || '')}</p>
    <ul>${hechos.map(h => `<li class="${h.tipo}"><span>${ic[h.tipo] || '•'}</span>${ugEsc(h.texto)}</li>`).join('')}</ul>
    ${(r.sugerencias || []).length ? `<div class="pf-nx-sug"><b>Sugerencias de Nexa</b>${r.sugerencias.slice(0, 4).map(x => `<div>💡 ${ugEsc(x)}</div>`).join('')}</div>` : ''}
    <small class="pf-nx-src">${r.fuente ? 'Analizado por ' + ugEsc(r.fuente) : 'Comprobaciones automáticas de Nexa'}</small>
  </div>`;
}

async function pfSubirJuego() {
  if(!pfUser) return toast('🔒 Debes iniciar sesión para publicar.');
  const ahora = Date.now();
  const ult = LS.get('ultima_publicacion');
  if(ult && ahora - parseInt(ult) < 30000) {
    const s = Math.ceil((30000-(ahora-parseInt(ult)))/1000);
    return toast(`⏱️ Anti-spam: Espera ${s}s antes de publicar.`);
  }
  const titulo = document.getElementById('pf-addTitle').value.trim();
  const desc = document.getElementById('pf-addDescription').value.trim();
  // «Alojar en Lurveta»: el archivo subido sustituye al enlace (el servidor comprueba que es tuyo y está sin publicar)
  const aloj = window.UGArchivoPub && window.UGArchivoPub.modo() === 'lurveta';
  if (aloj && window.UGArchivoPub.mensaje()) return toast(window.UGArchivoPub.mensaje());
  const archivoId = aloj ? window.UGArchivoPub.archivoId() : null;
  const link = archivoId ? '' : document.getElementById('pf-addLink').value.trim();
  const imagen = document.getElementById('pf-addImage').value.trim();
  const cat = document.getElementById('pf-addCategory')?.value || pfCurrentCategory;
  // Recoger campos extra dinámicos
  const extraData = pfLeerExtras(document.getElementById('pf-extra-fields'));
  // Recoger medias adicionales slots 2-4 (opcionales)
  const imagesExtra = [
    document.getElementById('pf-addImage2')?.value.trim() || '',
    document.getElementById('pf-addImage3')?.value.trim() || '',
    document.getElementById('pf-addImage4')?.value.trim() || '',
  ].filter(u => u.length > 0);

  const bad = PF_BANNED.find(k => new RegExp('\\b'+k+'\\b','i').test(titulo.toLowerCase()));
  if(bad) return toast(`🚫 Palabra prohibida: "${bad}"`);
  if(!archivoId) { const vLink = pfAnalizarLink(link); if(vLink.ok === false) return toast(vLink.msg); }
  if(!titulo || !(link || archivoId)) return toast('⚠️ Completa el título y sube el archivo.');
  if(!imagen) return toast('⚠️ La portada es obligatoria. Agrega al menos una imagen o video.');
  // Validar que sea URL válida de imagen o video (acepta URLs sin extensión como Google Drive, Imgur, etc.)
  function esMediaValida(url) {
    if(!url) return false;
    try { new URL(url); } catch(_) { return false; }
    // Extensión de imagen
    if(/\.(jpg|jpeg|png|webp|gif|avif|svg)(\?.*)?$/i.test(url)) return true;
    // Extensión de video
    if(ugEsVideoArchivo(url)) return true;
    // URLs de servicios conocidos que no terminan en extensión
    const knownHosts = ['imgur.com','i.imgur.com','drive.google.com','lh3.googleusercontent.com',
      'googleusercontent.com','pbs.twimg.com','cdn.discordapp.com','media.discordapp.net',
      'i.redd.it','preview.redd.it','images.unsplash.com','raw.githubusercontent.com',
      'user-images.githubusercontent.com','postimg.cc','i.postimg.cc','ibb.co','i.ibb.co',
      'upload.wikimedia.org','media.tenor.com','c.tenor.com','giphy.com','media.giphy.com',
      'cloudinary.com','res.cloudinary.com','media1.tenor.com','media2.tenor.com',
      'via.placeholder.com','placehold.co','picsum.photos'];
    try {
      const host = new URL(url).hostname.replace('www.','');
      if(knownHosts.some(h => host === h || host.endsWith('.'+h))) return true;
    } catch(_) {}
    // Si no reconocemos el host, igual la aceptamos (el creador es responsable)
    return true;
  }
  if(imagen && !esMediaValida(imagen)) return toast('⚠️ El enlace de imagen no parece válido. Usa una URL directa de imagen o video.');
  // Categoría Juego: declaración obligatoria (soy el autor o tengo permiso; no es un juego comercial completo)
  const declara = !!document.getElementById('pf-declara')?.checked;
  if(cat === 'Juego' && !declara) { document.getElementById('pfw-declara')?.classList.add('pfw-falta'); return toast('☑️ Marca la declaración para publicar en Juegos'); }

  const token = LS.get('token');
  if(!token) { toast('⚠️ Tu sesión expiró. Vuelve a entrar.'); setTimeout(() => { location.href='../login.html'; }, 1200); return; }

  const btn = document.getElementById('pf-subirBtn');
  // Nexa revisa rápido (sin IA) antes de enviar, salvo que ya lo hayas revisado con estos datos
  const firma = [titulo, link || archivoId, imagen, desc.length].join('|');
  let rev = _pfNx && _pfNx.firma === firma ? _pfNx.res : null;
  if(!rev) {
    btn.innerHTML = '<span class="pf-nexus-ic">✦</span> Nexa está revisando…'; btn.disabled = true;
    rev = await pfRevisarConNexus(false);
    btn.innerHTML = '<ion-icon name="cloud-upload"></ion-icon> ENVIAR A REVISIÓN'; btn.disabled = false;
  }
  if(rev && rev.problemas > 0) {
    const lista = rev.hechos.filter(h => h.tipo === 'bad').map(h => '• ' + h.texto).join('\n');
    if(!(await customConfirm({ icon: '✦', title: `Nexa encontró ${rev.problemas} problema(s)`, msg: `Podrían hacer que rechacen tu publicación:\n\n${lista}\n\n¿Publicar igualmente?`, okText: 'Publicar igual', okDanger: true }))) return;
  }
  btn.textContent = 'Enviando...'; btn.disabled = true;
  try {
    const res = await fetch(`${PF_API}/items/add`, {
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${token}`},
      body: JSON.stringify({ title:titulo, description:desc, link, ...(archivoId ? { archivoId } : {}), image:imagen, images:imagesExtra, category:cat, extraData, usuario:pfUser, status:'pendiente', declaraDerechos: cat === 'Juego' ? declara : undefined, ...(window.UGUX?.leerGuia('pf') || {}) })
    });
    if(res.ok) {
      const dataPub = await res.json().catch(() => ({}));
      LS.set('ultima_publicacion', Date.now().toString());
      window.dispatchEvent(new CustomEvent('ug:guia', { detail: 'publicar' }));
      if (dataPub.sospecha) {
        // Nombre de un juego comercial que no parece un mod: publicada, sin Lurs hasta revisar
        customConfirm({ icon: '🔎', title: 'Publicada · en verificación', okText: 'Entendido', cancelText: '',
          msg: `"${titulo}" coincide con el juego comercial ${dataPub.sospecha.juego}.\n\nYa está publicada y visible, pero no generará Lurs mientras el equipo verifica que no sea el juego completo.\n\nSi es un mod, parche o configuración, edita el título para indicarlo.` });
      } else toast(archivoId ? '✅ Publicado. «Descargar» entrega tu archivo desde Lurveta cuando el antivirus termine de analizarlo.' : '✅ Publicado. Aparecerá como "En revisión" hasta verificar el enlace.');
      const decl = document.getElementById('pf-declara'); if (decl) decl.checked = false;
      window.UGPublicar?.reiniciar();
      document.getElementById('pf-addTitle').value='';
      document.getElementById('pf-addDescription').value='';
      window.UGUX?.limpiarGuia('pf');
      document.getElementById('pf-addLink').value='';
      window.UGArchivoPub?.reiniciar();
      document.getElementById('pf-addImage').value='';
      ['pf-addImage2','pf-addImage3','pf-addImage4'].forEach(id=>{
        const el=document.getElementById(id); if(el) el.value='';
      });
      [0,1,2,3].forEach(i=>{
        const p=document.getElementById('pf-slot-prev-'+i); if(p) p.classList.remove('show');
      });
      pfUpdatePreview();
      pfLoadHistorial();
      pfLoadUserData();
    } else {
      const err = await res.json();
      toast('❌ ' + (err.error || err.message || 'Error al publicar'));
    }
  } catch(e) { toast('❌ Error de conexión'); }
  finally { btn.innerHTML='<ion-icon name="cloud-upload"></ion-icon> ENVIAR A REVISIÓN'; btn.disabled=false; }
}

// ── Historial ──
// ── Utilidades de imagen ──────────────────────────────────
function ugEsc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/**
 * Entrega optimizada de Cloudinary: tamaño justo + formato automático.
 * Las fotos de iPhone (HEIC) no se ven en Chrome/Android y las de 4000px
 * pesan varios MB: con f_auto,q_auto y un ancho fijo cargan rápido y en todos lados.
 */
function cldOpt(url, t) {
  const u = String(url || '');
  if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(u)) return u;
  // No convertir vectores, animaciones ni URLs firmadas; mantener el original almacenado.
  if (/\.(gif|svg)(?:\?|$)/i.test(u) || /\/s--[^/]+--\//.test(u)) return u;
  const transformed = /\/image\/upload\/(?!v\d+\/)[a-z]{1,3}_[^/]*\//.test(u);
  if (transformed) {
    if (/\bf_auto(?=[,\/])/.test(u)) return u.replace(/\bf_auto(?=[,\/])/g, 'f_webp');
    return u.replace(/(\/image\/upload\/.*?)(\/v\d+\/)/, '$1/f_webp$2');
  }
  const opts = String(t || 'q_auto:good,f_webp').replace(/\bf_auto\b/g, 'f_webp');
  return u.replace('/image/upload/', '/image/upload/' + opts + '/');
}
// srcset: cada pantalla recibe su tamaño exacto. En móviles premium (DPR 3) las
// portadas se ven nítidas y en los demás no se baja de más.
const UG_SS_TILE = [320, 480, 640, 800, 1000], UG_SS_GRANDE = [640, 960, 1280, 1600, 2000];
const UG_SIZES_TILE = '(min-width: 1100px) 22vw, (min-width: 700px) 31vw, 47vw';
function cldSrcset(url, anchos, sizes, comoObjeto) {
  const u = String(url || '');
  const t = w => `c_limit,w_${w},q_auto,f_auto`;
  if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(u) || /\/image\/upload\/(?!v\d+\/)[a-z]{1,3}_[^/]*\//.test(u) || cldOpt(u, t(1)) === u) return comoObjeto ? null : '';
  const srcset = anchos.map(w => `${cldOpt(u, t(w))} ${w}w`).join(', ');
  return comoObjeto ? { srcset, sizes } : ` srcset="${escH(srcset)}" sizes="${escH(sizes)}"`;
}
const CLD_BANNER = 'c_fill,g_auto,w_1500,h_500,q_auto,f_auto';
const CLD_AVATAR = 'c_fill,g_face,w_400,h_400,q_auto,f_auto';
const CLD_TILE   = 'c_fill,g_auto,w_420,h_420,q_auto,f_auto';
const UG_VIDEO_RE = { test: u => ugEsVideoArchivo(u) };   // portadas que en realidad son video

// ── Publicaciones del perfil: cuadrícula tipo Instagram ──
let _pfMisItems = [];
function pfTileHTML(item, i) {
  const isVideo   = item.category === 'Video';
  const isPending = item.status === 'pendiente' || item.status === 'pending';
  const ls        = item.linkStatus || 'online';
  const img       = item.image && !UG_VIDEO_RE.test(item.image) ? cldOpt(item.image, CLD_TILE) : '';
  const n         = isVideo ? vistasVideo(item) : (item.descargasEfectivas || 0);
  const est = isPending ? ['pend', 'Pendiente'] : ls === 'online' ? ['ok', 'Activo'] : ls === 'caido' ? ['bad', 'Caído'] : ['warn', 'En revisión'];
  return `<div class="pf-card"><button type="button" class="pf2-tile${img ? '' : ' no-img'}" onclick="pfOpenPostSheet(${i})" aria-label="${ugEsc(item.title || 'Publicación')}">
      <span class="pf-est pf-est-${est[0]}"><i></i>${est[1]}</span>
      ${img ? `<img src="${ugEsc(img)}" alt="" loading="lazy" onerror="this.remove();this.parentElement.classList.add('no-img')">` : ''}
      <span class="pf2-tile-ph"><ion-icon name="${isVideo ? 'play' : 'game-controller'}"></ion-icon><em>${ugEsc(item.title || '')}</em></span>
      ${isPending ? '<span class="pf2-tile-badge">Pendiente</span>' : ''}
      ${!isPending && ls !== 'online' ? `<span class="pf2-tile-badge ${ls === 'caido' ? 'bad' : 'warn'}">${ls === 'caido' ? 'Link caído' : 'Revisión'}</span>` : ''}
      ${isVideo ? '<span class="pf2-tile-type"><ion-icon name="play"></ion-icon></span>' : ''}
      <span class="pf2-tile-meta"><ion-icon name="${isVideo ? 'eye-outline' : 'cloud-download-outline'}"></ion-icon>${pfFmt ? pfFmt(n) : n}</span>
    </button>
    <button type="button" class="pf-card-t" onclick="pfOpenPostSheet(${i})">${ugEsc(item.title || '')}</button>
    <div class="pf-card-d">${pfFmt ? pfFmt(n) : n} ${isVideo ? 'vistas' : (n === 1 ? 'descarga' : 'descargas')}</div></div>`;
}

async function pfLoadHistorial() {
  const cont      = document.getElementById('pf-showContent');
  const vidCont   = document.getElementById('pf-showVideos');
  const vidCount  = document.getElementById('pf-hist-vid-count');
  if(!cont || !pfUser) return;
  // Hallazgo 32: en Personal la galería es profesional (oculta): solo se cuentan publicaciones y descargas del encabezado,
  // sin pintar mosaicos ni descargar sus imágenes. Al pasar a Profesional, lurveta-business.js la carga.
  const profesional = () => document.documentElement.dataset.experiencia === 'business';
  const skel = '<div class="pf2-grid">' + '<span class="pf2-tile pf2-skel"></span>'.repeat(6) + '</div>';
  if (profesional()) { cont.innerHTML = skel; if (vidCont) vidCont.innerHTML = skel; }
  try {
    const token = LS.get('token');
    const res = await fetch(`${PF_API}/items/user/${encodeURIComponent(pfUser)}`, {
      headers: token ? { Authorization:`Bearer ${token}` } : {}
    });
    const data = await res.json();
    // Lo más reciente primero (como Instagram/TikTok)
    _pfMisItems = (Array.isArray(data) ? data : [])
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    const up = document.getElementById('pf-stat-uploads');
    if (up) up.textContent = _pfMisItems.filter(i => i.status === 'aprobado').length;
    const dlEl = document.getElementById('pf-stat-downloads');
    if (dlEl) dlEl.textContent = (typeof pfFmt === 'function' ? pfFmt : String)(_pfMisItems.filter(i => i.category !== 'Video').reduce((a, i) => a + (i.descargasEfectivas || 0), 0));
    window.pfHistorialPendiente = !profesional();
    if (window.pfHistorialPendiente) { cont.innerHTML = ''; if (vidCont) vidCont.innerHTML = ''; return; }

    const idx = it => _pfMisItems.indexOf(it);
    const juegos = _pfMisItems.filter(i => i.category !== 'Video');
    const videos = _pfMisItems.filter(i => i.category === 'Video');

    cont.innerHTML = juegos.length
      ? `<div class="pf2-grid">${juegos.map(it => pfTileHTML(it, idx(it))).join('')}</div>`
      : `<div class="pf2-empty"><ion-icon name="images-outline"></ion-icon><h4>Aún no tienes publicaciones</h4><p>Comparte tu primer juego, mod o app con la comunidad.</p><button type="button" class="pf2-btn pf2-btn-primary" onclick="pfOpenPublish(true)">Crear publicación</button></div>`;

    if (vidCount) { vidCount.textContent = videos.length; vidCount.style.display = videos.length ? 'inline-flex' : 'none'; }
    if (vidCont) vidCont.innerHTML = videos.length
      ? `<div class="pf2-grid">${videos.map(it => pfTileHTML(it, idx(it))).join('')}</div>`
      : `<div class="pf2-empty"><ion-icon name="videocam-outline"></ion-icon><h4>Aún no tienes videos</h4><p>Sube tutoriales, gameplays o reviews.</p><button type="button" class="pf2-btn pf2-btn-primary" onclick="pfOpenPublish(true);pfOnCategoryChange && pfOnCategoryChange('Video', document.querySelector('.pf-cat-btn[data-cat=&quot;Video&quot;]'))">Subir video</button></div>`;
  } catch(e) {
    cont.innerHTML='<div class="pf2-empty"><ion-icon name="cloud-offline-outline"></ion-icon><h4>No se pudieron cargar tus publicaciones</h4><button type="button" class="pf2-btn" onclick="pfLoadHistorial()">Reintentar</button></div>';
  }
}

// ── Hoja de acciones al tocar una publicación propia ──
function pfOpenPostSheet(i) {
  const item = _pfMisItems[i];
  if (!item) return;
  const isVideo   = item.category === 'Video';
  const isPending = item.status === 'pendiente' || item.status === 'pending';
  const isRejected = item.status === 'rechazado';
  const ls = item.linkStatus || 'online';
  const lsTxt = ls === 'online' ? '🟢 Online' : ls === 'revision' ? '🟡 En revisión' : '🔴 Caído';
  const img = item.image && !UG_VIDEO_RE.test(item.image) ? cldOpt(item.image, 'c_fill,g_auto,w_900,h_506,q_auto,f_auto') : '';
  const m = item.nexusMentor;
  const mentorHTML = m && (m.analisis || (m.mejoras || []).length) ? `<div class="pf2-nexus">
      <div class="pf2-nexus-h"><span class="pf2-nexus-ic">✦</span><b>Consejos de Nexa</b>${m.puntuacion != null ? `<span class="pf2-nexus-score">${ugEsc(Number(m.puntuacion).toFixed(1))}/10</span>` : ''}</div>
      ${m.analisis ? `<p>${ugEsc(String(m.analisis).slice(0, 400))}</p>` : ''}
      ${(m.mejoras || []).length ? `<ul>${m.mejoras.slice(0, 4).map(x => `<li>${ugEsc(x)}</li>`).join('')}</ul>` : ''}
      ${(m.alertas || []).length ? `<div class="pf2-nexus-alert">⚠️ ${ugEsc(m.alertas.slice(0, 2).join(' · '))}</div>` : ''}
    </div>` : '';
  let ov = document.getElementById('pf2-sheet');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'pf2-sheet'; ov.className = 'pf2-sheet-ov';
    ov.addEventListener('click', e => { if (e.target === ov) pfClosePostSheet(); });
    document.body.appendChild(ov);
  }
  ov.innerHTML = `<div class="pf2-sheet" role="dialog" aria-modal="true" aria-label="${ugEsc(item.title)}">
      <span class="pf2-sheet-grab"></span>
      ${img ? `<img class="pf2-sheet-img" src="${ugEsc(img)}" alt="" onerror="this.remove()">` : ''}
      <div class="pf2-sheet-body">
        <div class="pf2-sheet-cat">${ugEsc(catLabel(item.category))} · <span class="${isRejected ? 'bad' : isPending ? 'warn' : 'ok'}">${isRejected ? 'Rechazado' : isPending ? 'Pendiente de revisión' : 'Aprobado'}</span></div>
        <h3>${ugEsc(item.title || 'Sin título')}</h3>
        <div class="pf2-sheet-stats">
          <div><b>${isVideo ? vistasVideo(item) : item.descargasEfectivas || 0}</b><span>${isVideo ? 'Vistas' : 'Aperturas'}</span></div>
          <div><b>${item.likesCount || 0}</b><span>Likes</span></div>
          <div><b style="color:${(item.reportes || 0) >= 3 ? '#ff4343' : 'inherit'}">${item.reportes || 0}</b><span>Reportes</span></div>
          <div><b style="font-size:.78rem">${lsTxt}</b><span>Enlace</span></div>
        </div>
        ${isRejected ? `<div class="pf2-rechazo"><b>Motivo del rechazo:</b> ${ugEsc(item.motivoRechazo || 'No cumple las normas de publicación.')}<br><small>Corrígelo con Editar o publícalo de nuevo.</small></div>` : ''}
        ${mentorHTML}
        <button type="button" class="pf2-btn pf2-btn-nexus" onclick="pfClosePostSheet();nexusPreguntar(${ugEsc(JSON.stringify(`¿Cómo puedo mejorar mi publicación "${item.title}" para conseguir más descargas?`))})"><span class="pf2-nexus-ic">✦</span> Pedir consejo a Nexa</button>
        ${isPending ? `<div class="pf2-destacar" id="pf2-prioridad">${item.prioridadDesde
          ? `<span>⚡ <b>Revisión prioritaria activa</b>: va primera en la fila${item.prioridadReembolso ? ' (te devolvimos los Lurs por la espera)' : ''}</span>`
          : `<span>⚡ <b>Revisión prioritaria</b>: pasa al frente de la fila por 🪙 <b data-ugx-precio="prioridad">30</b> UC. Si no se revisa en 24 h, te devolvemos los Lurs.</span><button type="button" class="pf2-btn" onclick="UGX.prioridad('${item._id}', this)">Priorizar</button>`}</div>` : ''}
        ${!isPending && !isRejected ? `<div class="pf2-destacar" id="pf2-destacar">${item.destacadoHasta && new Date(item.destacadoHasta) > new Date()
          ? `<span>🚀 Promocionada${item.promoUCDia && window.UGRank ? ` (pesa ${Math.round(window.UGRank.pesoDeUCDia(item.promoUCDia) * 100)} %)` : ''} hasta el ${new Date(item.destacadoHasta).toLocaleString('es-CO')}</span><button type="button" class="pf2-btn" onclick="pfDestacar('${item._id}')">Extender</button>`
          : `<span>🚀 <b>Promociónala</b>: elige días y nivel desde 🪙 50 Lurs</span><button type="button" class="pf2-btn" onclick="pfDestacar('${item._id}')">Promocionar</button>`}</div><div id="pf2-destacar-pago"></div>` : ''}
        <div class="pf2-sheet-actions">
          ${!isPending && !isRejected ? `<button type="button" class="pf2-btn pf2-btn-primary" onclick="pfVerPublicacion(${i})"><ion-icon name="open-outline"></ion-icon> Ver publicación</button>` : ''}
          <button type="button" class="pf2-btn" onclick="pfClosePostSheet();${isVideo ? `pfOpenEditVideoModal('${item._id}')` : `pfOpenEditModal('${item._id}')`}"><ion-icon name="create-outline"></ion-icon> Editar</button>
          <button type="button" class="pf2-btn pf2-btn-danger" onclick="pfClosePostSheet();${isVideo ? `pfEliminarVideo('${item._id}')` : `pfEliminar('${item._id}')`}"><ion-icon name="trash-outline"></ion-icon> Borrar</button>
        </div>
      </div>
    </div>`;
  ov.classList.add('show');
  document.body.style.overflow = 'hidden';
}
// Destacar una publicación propia con Lurs (sale arriba marcada como "Promocionado")
// Promocionar con Lurs: el creador elige los días y cuánto invertir (niveles rápidos o una
// cantidad libre). Más Lurs por día = más peso en el feed de Nexa (30 % → hasta 85 %), con
// toda su fuerza para quienes les gusta ese tipo de contenido (public/upgames-ranking.js).
async function pfDestacar(id) {
  const caja = document.getElementById('pf2-destacar-pago'); if (!caja) return;
  const R = window.UGRank;
  if (!R) { toast('No se pudo cargar la promoción'); return; }
  const item = (_pfMisItems || []).find(x => x._id === id);
  const activo = item?.destacadoHasta && new Date(item.destacadoHasta) > new Date();
  let dias = 7, nivel = 'plus', libre = null;   // libre: monto escrito por el creador
  const monto = () => (libre != null ? libre : R.precioPromo(dias, nivel));
  const pintar = () => {
    const min = R.precioPromo(dias, 'estandar'), m = monto(), valido = !!R.montoPromoValido(dias, m);
    const peso = valido ? R.pesoDeUCDia(R.ucDiaEquivalente(m, dias)) : 0;
    caja.innerHTML = `<div class="ugx-promo">
      <div class="ugx-promo-h"><b>🚀 Promocionar</b><small>${activo ? 'Se suma a la promoción que ya tiene.' : 'Sale marcada como "Promocionado".'}</small></div>
      <div class="ugx-promo-lbl">Duración</div>
      <div class="ugx-promo-chips">${R.PROMO_DIAS.map(d => `<button type="button" class="${d === dias ? 'on' : ''}" data-dias="${d}">${d} día${d > 1 ? 's' : ''}</button>`).join('')}</div>
      <div class="ugx-promo-lbl">Inversión · cuánto pesa la promoción en el feed de Nexa</div>
      <div class="ugx-promo-niv">${R.PROMO_NIVELES.map(x => `<button type="button" class="${libre == null && x.id === nivel ? 'on' : ''}" data-nivel="${x.id}"><b>${x.nombre}</b><span>${Math.round(x.peso * 100)} %</span><small>🪙 ${fmt(R.precioPromo(dias, x.id))}</small></button>`).join('')}</div>
      <label class="ugx-promo-libre ${libre != null ? 'on' : ''}"><span>Otra cantidad</span><input type="number" inputmode="numeric" min="${min}" step="50" placeholder="Desde ${fmt(min)} Lurs" value="${libre != null ? libre : ''}"><b>Lurs</b></label>
      <div class="ugx-promo-medidor" aria-hidden="true"><i style="width:${Math.round(peso / R.PROMO_PESO_MAX * 100)}%"></i></div>
      <p class="ugx-promo-res">${valido ? `Peso de la promoción: <b>${Math.round(peso * 100)} %</b> de su posición${peso >= R.PROMO_PESO_MAX ? ' (el máximo)' : ''}.` : `Mínimo 🪙 ${fmt(min)} Lurs para ${dias} día${dias > 1 ? 's' : ''}.`}</p>
      <p class="ugx-promo-nota">🎯 Nexa la muestra a todos, pero con toda su fuerza a quienes ya eligieron contenido parecido (mismo juego o género, p. ej. carreras). El resto de la posición la gana tu publicación con sus reseñas, me gusta, guardados y descargas.</p>
      <button type="button" class="pf2-btn pf2-btn-primary ugx-promo-ir" ${valido ? '' : 'disabled'}>Continuar · 🪙 ${Number(m || 0).toLocaleString('es-CO')} Lurs · ${dias} día${dias > 1 ? 's' : ''}</button>
    </div>`;
    caja.querySelectorAll('[data-dias]').forEach(b => b.onclick = () => { dias = +b.dataset.dias; pintar(); });
    caja.querySelectorAll('[data-nivel]').forEach(b => b.onclick = () => { nivel = b.dataset.nivel; libre = null; pintar(); });
    const inp = caja.querySelector('.ugx-promo-libre input');
    inp.oninput = () => {
      const v = parseInt(inp.value, 10); libre = Number.isFinite(v) && v > 0 ? v : null;
      const val = libre != null ? libre : 0, ok = !!R.montoPromoValido(dias, val), p = ok ? R.pesoDeUCDia(R.ucDiaEquivalente(val, dias)) : 0;
      caja.querySelectorAll('[data-nivel]').forEach(b => b.classList.toggle('on', libre == null && b.dataset.nivel === nivel));
      caja.querySelector('.ugx-promo-libre').classList.toggle('on', libre != null);
      caja.querySelector('.ugx-promo-medidor i').style.width = Math.round(p / R.PROMO_PESO_MAX * 100) + '%';
      caja.querySelector('.ugx-promo-res').innerHTML = ok ? `Peso de la promoción: <b>${Math.round(p * 100)} %</b> de su posición${p >= R.PROMO_PESO_MAX ? ' (el máximo)' : ''}.` : `Mínimo 🪙 ${fmt(R.precioPromo(dias, 'estandar'))} Lurs para ${dias} día${dias > 1 ? 's' : ''}.`;
      const ir = caja.querySelector('.ugx-promo-ir'); ir.disabled = !ok && libre != null; ir.textContent = `Continuar · 🪙 ${Number(monto() || 0).toLocaleString('es-CO')} Lurs · ${dias} día${dias > 1 ? 's' : ''}`;
    };
    caja.querySelector('.ugx-promo-ir').onclick = async () => {
      const m2 = monto();
      if (!R.montoPromoValido(dias, m2)) { toast(`Mínimo ${fmt(R.precioPromo(dias, 'estandar'))} Lurs para ${dias} días`); return; }
      const producto = libre != null ? `impulso:${id}:${dias}:uc${m2}` : `impulso:${id}:${dias}:${nivel}`;
      caja.innerHTML = '<div class="eco-spin"><ion-icon name="sync-outline"></ion-icon></div>';
      try { await ugPagosListo(); window.UGPagos.pagar(caja, { producto, alExito: () => { pfClosePostSheet(); ugContadorUC(); pfLoadHistorial(); } }); }
      catch (_) { caja.innerHTML = ''; toast('No se pudo cargar el pago'); }
    };
  };
  pintar();
}
function pfClosePostSheet() {
  const ov = document.getElementById('pf2-sheet');
  if (ov) ov.classList.remove('show');
  document.body.style.overflow = '';
}
function pfVerPublicacion(i) {
  const item = _pfMisItems[i];
  pfClosePostSheet();
  if (item && typeof window.openDetail === 'function') window.openDetail(todosLosItems.find(x => x._id === item._id) || item);
}

// ── Eliminar Video ──
async function pfEliminarVideo(id) {
  const ok = await customConfirm({
    icon: '🎬',
    title: '¿Eliminar este video?',
    msg: 'Se eliminará de la plataforma y de Cloudinary. No se puede deshacer.',
    okText: 'Eliminar',
    okDanger: true
  });
  if(!ok) return;
  const token = LS.get('token');
  if(!token) { toast('⚠️ Sesión expirada'); location.href='../login.html'; return; }
  try {
    const res = await fetch(`${PF_API}/items/${id}/video`, {
      method: 'DELETE',
      headers: { Authorization:`Bearer ${token}` }
    });
    if(res.ok) { toast('✅ Video eliminado.'); pfLoadHistorial(); pfLoadUserData(); }
    else { const e = await res.json(); toast('❌ '+(e.error||'Error al eliminar')); }
  } catch(e) { toast('❌ Error de conexión'); }
}

// ── Abrir modal editar video ──
let pfCurrentEditVideoId = null;
async function pfOpenEditVideoModal(itemId) {
  pfCurrentEditVideoId = itemId;
  try {
    const token = LS.get('token');
    const res = await fetch(`${PF_API}/items/user/${pfUser}`, {
      headers: token ? { Authorization:`Bearer ${token}` } : {}
    });
    const data = await res.json();
    const item = data.find(i => i._id === itemId);
    if(!item) { toast('❌ Video no encontrado'); return; }
    document.getElementById('pf-edit-vid-id').value    = item._id;
    document.getElementById('pf-edit-vid-title').value = item.title||'';
    document.getElementById('pf-edit-vid-desc').value  = item.description||'';
    document.getElementById('pf-edit-vid-thumb').value = item.image||'';
    const durEl = document.getElementById('pf-edit-vid-duracion');
    if(durEl) durEl.value = item.extraData?.duracion || '';
    const prevImg = document.getElementById('pf-edit-vid-thumb-prev');
    if(prevImg && item.image) { prevImg.src=item.image; prevImg.style.display='block'; }
    const currentType = item.videoType||'Tutorial';
    document.querySelectorAll('.pf-edit-vid-type-btn').forEach(b=>{
      b.classList.toggle('active', b.dataset.type===currentType);
    });
    document.getElementById('pf-edit-vid-type').value = currentType;
    document.getElementById('pf-editVideoModal').classList.add('show');
    document.body.style.overflow='hidden';
  } catch(e) { toast('❌ Error al cargar video'); }
}
function pfCloseEditVideoModal() {
  document.getElementById('pf-editVideoModal').classList.remove('show');
  document.body.style.overflow='';
  pfCurrentEditVideoId = null;
}
function pfEditVidSelectType(type, btn) {
  document.querySelectorAll('.pf-edit-vid-type-btn').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('pf-edit-vid-type').value = type;
}
async function pfSaveEditVideo() {
  if(!pfCurrentEditVideoId) return;
  const title    = document.getElementById('pf-edit-vid-title').value.trim();
  const desc     = document.getElementById('pf-edit-vid-desc').value.trim();
  const thumb    = document.getElementById('pf-edit-vid-thumb').value.trim();
  const type     = document.getElementById('pf-edit-vid-type').value;
  const duracion = document.getElementById('pf-edit-vid-duracion')?.value.trim() || '';
  if(!title) { toast('⚠️ El título es obligatorio'); return; }
  const token = LS.get('token');
  if(!token) { toast('⚠️ Sesión expirada'); return; }
  const btn = document.getElementById('pf-edit-vid-save-btn');
  btn.textContent = 'Guardando...'; btn.disabled = true;
  try {
    const res = await fetch(`${PF_API}/items/${pfCurrentEditVideoId}`, {
      method: 'PUT',
      headers: { 'Content-Type':'application/json', Authorization:`Bearer ${token}` },
      body: JSON.stringify({
        title, description:desc, image:thumb, videoType:type, category:'Video',
        extraData: { duracion: duracion || '' }
      })
    });
    if(res.ok) { toast('✅ Video actualizado'); pfCloseEditVideoModal(); pfLoadHistorial(); }
    else { const e=await res.json(); toast('❌ '+(e.error||'Error al guardar')); }
  } catch(e) { toast('❌ Error de conexión'); }
  finally { btn.innerHTML='<ion-icon name="checkmark-circle"></ion-icon> GUARDAR CAMBIOS'; btn.disabled=false; }
}

async function pfEliminar(id) {
  if(!confirm('¿Eliminar este archivo de la nube?')) return;
  const token = LS.get('token');
  if(!token) { toast('⚠️ Sesión expirada'); location.href='../login.html'; return; }
  try {
    const res = await fetch(`${PF_API}/items/${id}`,{
      method:'DELETE', headers:{'Authorization':`Bearer ${token}`}
    });
    if(res.ok) { toast('✅ Eliminado.'); pfLoadHistorial(); pfLoadUserData(); }
    else { const e=await res.json(); toast('❌ '+(e.mensaje||e.error||'Error')); }
  } catch(e) { toast('❌ Error de conexión'); }
}

// ── Edit Modal ──
// Todas las claves de campos extra que existen (para limpiar las de otra categoría al cambiarla)
const PF_EX_TODAS = [...new Set(Object.values(CAT_CONFIG).flatMap(c => (c.extras || []).map(f => pfExKey(f.id))))];
let pfEditItem = null;

async function pfOpenEditModal(itemId) {
  pfCurrentEditId = itemId;
  try {
    const token = LS.get('token');
    const res = await fetch(`${PF_API}/items/user/${pfUser}`,{
      headers: token ? { Authorization:`Bearer ${token}` } : {}
    });
    const data = await res.json();
    const item = (Array.isArray(data) ? data : []).find(i => i._id === itemId);
    if(!item) { toast('❌ Item no encontrado'); return; }
    pfEditItem = item;
    document.getElementById('pf-edit-id').value = item._id;
    document.getElementById('pf-edit-title').value = item.title||'';
    document.getElementById('pf-edit-description').value = item.description||'';
    // Archivo alojado en Lurveta: no tiene enlace externo que editar (el archivo se cambia en el panel Business › Archivos)
  const linkEd = document.getElementById('pf-edit-link'), alojado = item.link === 'lurveta:alojado';
  linkEd.value = alojado ? '' : (item.link||'');
  linkEd.readOnly = alojado;
  linkEd.placeholder = alojado ? 'Archivo alojado en Lurveta · se cambia en el panel Business › Archivos' : 'https://…';
    document.getElementById('pf-edit-image').value = item.image||'';
    // Cargar medias adicionales (images[])
    const imgs = item.images || [];
    ['pf-edit-image2','pf-edit-image3','pf-edit-image4'].forEach((id, i) => {
      const el = document.getElementById(id);
      if(el) el.value = imgs[i] || '';
    });
    pfEditCategoria(CAT_CONFIG[item.category] ? item.category : 'Juego', item.extraData || {});
    window.UGUX?.ponerGuia('pfe', item);
    [0,1,2,3].forEach(pfEditPrevSlot);
    pfValidateEditTitle(); pfValidateEditLink(); pfValidateEditImage(); pfEditContador(); pfEditDetectar();
    // Estado actual: si está rechazada o en revisión, se explica por qué
    const est = document.getElementById('pf-edit-estado');
    if (est) {
      const rech = item.status === 'rechazado';
      const msg = rech ? `❌ Rechazada${item.motivoRechazo ? ': ' + item.motivoRechazo : ''}. Corrígela y guarda.`
        : item.linkStatus === 'caido' ? '⚠️ El enlace está marcado como caído: pega uno nuevo.'
        : item.linkStatus === 'revision' ? '⏳ En revisión: estamos comprobando el enlace.' : '';
      est.textContent = msg; est.hidden = !msg; est.className = 'pfe-estado' + (rech || item.linkStatus === 'caido' ? ' mal' : '');
    }
    document.getElementById('pf-edit-nexus-res').innerHTML = '';
    document.getElementById('pf-editModal').classList.add('show');
    document.body.style.overflow='hidden';
  } catch(e) { toast('❌ Error al cargar'); }
}
// Cambia la categoría en el editor y pinta sus campos extra (conservando lo ya escrito)
function pfEditCategoria(cat, valores) {
  const zona = document.getElementById('pf-edit-extra-fields');
  const previos = valores || { ...(pfEditItem?.extraData || {}), ...pfLeerExtras(zona) };
  document.getElementById('pf-edit-category').value = cat;
  document.querySelectorAll('#pf-edit-cat-grid .pf-cat-btn').forEach(b => b.classList.toggle('active', b.dataset.cat === cat));
  pfRenderExtras(zona, cat, 'pf-edit-ex-', previos);
}
function pfEditPrevSlot(i) {
  const ids = ['pf-edit-image','pf-edit-image2','pf-edit-image3','pf-edit-image4'];
  const url = (document.getElementById(ids[i])?.value || '').trim();
  const prev = document.getElementById('pf-edit-prev-' + i); if (!prev) return;
  if (!url) { prev.classList.remove('show','rota'); return; }
  const img = prev.querySelector('img');
  img.onerror = () => { prev.classList.remove('show'); prev.classList.add('rota'); };
  img.onload = () => prev.classList.remove('rota');
  img.src = isYouTubeUrl(url) ? getYouTubeThumbnail(url) : url;
  prev.classList.add('show');
}
function pfEditContador() {
  const ta = document.getElementById('pf-edit-description'), n = document.getElementById('pf-edit-desc-n');
  if (ta && n) n.textContent = `${ta.value.length} / 1000`;
}
let _pfEditDetT = null;
function pfEditDetectar() {
  clearTimeout(_pfEditDetT);
  _pfEditDetT = setTimeout(async () => {
    const t = (document.getElementById('pf-edit-title')?.value || '').trim();
    const box = document.getElementById('pf-edit-detectado'); if (!box) return;
    const pinta = nombre => { box.style.display = nombre ? 'flex' : 'none'; if (nombre) document.getElementById('pf-edit-detectado-n').textContent = '🎮 Detectado: ' + nombre; };
    const prev = pfEditItem?.extraData?.detectedGame;
    if (prev && t === (pfEditItem?.title || '')) return pinta(prev.gameName);
    if (t.length < 3) return pinta('');
    try {
      const d = await fetch(`${PF_API}/items/detect-game`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: t }) }).then(x => x.json());
      if ((document.getElementById('pf-edit-title')?.value || '').trim() === t) pinta(d && d.detected ? d.gameName : '');
    } catch (_) { pinta(''); }
  }, 600);
}
function pfFormEdicion() {
  const v = id => (document.getElementById(id)?.value || '').trim();
  return { title: v('pf-edit-title'), description: v('pf-edit-description'), link: v('pf-edit-link'), image: v('pf-edit-image'),
    images: ['pf-edit-image2','pf-edit-image3','pf-edit-image4'].map(v).filter(Boolean), category: v('pf-edit-category') || 'Juego' };
}
async function pfRevisarEdicionConNexus() {
  const d = pfFormEdicion(), out = document.getElementById('pf-edit-nexus-res'), btn = document.getElementById('pf-edit-nexus-btn');
  if (!d.title || !(d.link || pfEditItem?.link === 'lurveta:alojado')) return toast('✦ Escribe al menos el título y sube el archivo para que Nexa lo revise');
  const token = LS.get('token'); if (!token) return;
  out.innerHTML = `<div class="pf-nx-load"><span class="pf-nx-orb"></span><div><b>Nexa está revisando tus cambios…</b><small>Abriendo tu enlace, comprobando la portada y el texto</small></div></div>`;
  if (btn) btn.disabled = true;
  try {
    const r = await fetch(`${PF_API}/items/precheck`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ ...d, ia: true, editId: pfCurrentEditId }) });
    const res = await r.json().catch(() => ({}));
    if (!r.ok || !res.success) { out.innerHTML = `<div class="pf-nx-res warn">${ugEsc(res.error || 'Nexa no pudo revisar ahora. Puedes guardar igualmente.')}</div>`; return; }
    pfPintarNexus(res, out);
  } catch (_) { out.innerHTML = '<div class="pf-nx-res warn">Error de conexión</div>'; }
  finally { if (btn) btn.disabled = false; }
}
function pfCloseEditModal() {
  document.getElementById('pf-editModal').classList.remove('show');
  document.body.style.overflow='';
  pfCurrentEditId = null;
  pfEditItem = null;
  // Reset validation states
  ['pf-edit-title','pf-edit-link','pf-edit-image','pf-edit-image2','pf-edit-image3','pf-edit-image4','pf-edit-description'].forEach(id=>{
    const el=document.getElementById(id);
    if(el) { el.classList.remove('valid','invalid'); el.value=''; }
  });
  [0,1,2,3].forEach(i => document.getElementById('pf-edit-prev-' + i)?.classList.remove('show','rota'));
  const zona = document.getElementById('pf-edit-extra-fields'); if (zona) zona.innerHTML = '';
  ['pf-edit-title-hint','pf-edit-link-hint','pf-edit-image-hint'].forEach(id=>{
    const el=document.getElementById(id);
    if(el) el.textContent='';
  });
  document.querySelectorAll('.pf-tooltip').forEach(t=>t.classList.remove('active'));
}
// ── Edit Modal field validators ──
function pfValidateEditTitle() {
  const el = document.getElementById('pf-edit-title');
  const hint = document.getElementById('pf-edit-title-hint');
  if(!el) return;
  const txt = el.value;
  const bad = PF_BANNED_VISUAL.some(k => new RegExp('\\b'+k+'\\b','i').test(txt));
  if(bad && txt.length > 0) {
    el.classList.add('invalid'); el.classList.remove('valid');
    if(hint) hint.innerHTML='<span style="color:#ff4343">🚫 Palabra prohibida detectada</span>';
  } else if(txt.length > 0) {
    el.classList.remove('invalid'); el.classList.add('valid');
    if(hint) hint.textContent = '';
  } else {
    el.classList.remove('invalid','valid');
    if(hint) hint.textContent = '';
  }
}
function pfValidateEditLink() {
  const el = document.getElementById('pf-edit-link');
  const hint = document.getElementById('pf-edit-link-hint');
  if(!el) return;
  const val = el.value.trim();
  if(!val) { el.classList.remove('valid','invalid'); if(hint) hint.textContent=''; return; }
  const r = pfAnalizarLink(val);
  el.classList.toggle('valid', r.ok === true);
  el.classList.toggle('invalid', r.ok === false);
  if(hint) hint.innerHTML = r.ok === false ? `<span style="color:#ff4343">${r.msg}</span>` : r.ok === true ? '<span style="color:var(--g)">✅ Plataforma permitida</span>' : '';
}
function pfValidateEditImage() {
  const el = document.getElementById('pf-edit-image');
  const hint = document.getElementById('pf-edit-image-hint');
  if(!el) return;
  const val = el.value.trim();
  if(!val) { el.classList.remove('valid','invalid'); if(hint) hint.textContent=''; return; }
  // Acepta imagen, video, y URLs conocidas sin extensión
  const ok = /\.(jpg|jpeg|png|webp|gif|avif|svg|mp4|webm|mov)(\?.*)?$/i.test(val) || val.length > 10;
  el.classList.toggle('valid', ok);
  el.classList.toggle('invalid', !ok);
  if(hint) hint.innerHTML = !ok ? '<span style="color:#ffcc00">⚠️ Debe terminar en .jpg .png .webp o .gif</span>' : '';
}

async function pfSaveEdit() {
  if(!pfCurrentEditId) return;
  const upd = pfFormEdicion();
  // Campos extra: los de la categoría actual; los de otras categorías se borran ('' = quitar)
  const ex = pfLeerExtras(document.getElementById('pf-edit-extra-fields'));
  upd.extraData = {};
  PF_EX_TODAS.forEach(k => { upd.extraData[k] = ex[k] || ''; });
  Object.assign(upd, window.UGUX?.leerGuia('pfe') || {});
  if(!upd.image) { toast('⚠️ La portada es obligatoria.'); return; }
  // Solo alojamiento: fuera de los videos el enlace no se edita (el archivo se cambia en Archivos)
  const alojadoEd = pfEditItem?.category !== 'Video' || (pfEditItem?.link === 'lurveta:alojado' && !upd.link);
  if (alojadoEd) delete upd.link;   // sigue con su archivo alojado
  else {
    const vl = pfAnalizarLink(upd.link);
    if(vl.ok===false) { toast(vl.msg); return; }
  }
  if(!upd.title||!(upd.link || alojadoEd)) { toast('⚠️ Título y enlace requeridos'); return; }
  const bad = PF_BANNED.find(k => new RegExp('\\b'+k+'\\b','i').test(upd.title.toLowerCase()));
  if(bad) { toast(`🚫 Palabra prohibida: "${bad}"`); return; }
  // La imagen puede ser cualquier URL válida (imagen, video, CDN sin extensión)
  const token = LS.get('token');
  if(!token) { toast('Sesión expirada'); return; }
  try {
    const res = await fetch(`${PF_API}/items/${pfCurrentEditId}`,{
      method:'PUT',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${token}`},
      body: JSON.stringify(upd)
    });
    if(res.ok) {
      const cambioLink = !alojadoEd && pfEditItem && (pfEditItem.link || '').trim() !== upd.link;
      toast(cambioLink ? '✅ Guardado. El nuevo enlace queda "En revisión" hasta comprobarlo.' : '✅ Cambios guardados');
      pfCloseEditModal(); pfLoadHistorial();
    }
    else { const e=await res.json(); toast('❌ '+(e.error||'Error')); }
  } catch(e) { toast('❌ Error de conexión'); }
}

// ── Bóveda ──
async function pfLoadBoveda() {
  const cont = document.getElementById('pf-vaultContent');
  if(!cont||!pfUser) return;
  cont.innerHTML='<div class="pf-empty"><ion-icon name="sync-outline"></ion-icon><p>Cargando...</p></div>';
  try {
    const res = await fetch(`${PF_API}/favoritos/${pfUser}`);
    const data = await res.json();
    const favs = Array.isArray(data) ? data : [];
    if(!favs.length) {
      cont.innerHTML='<div class="pf-empty"><ion-icon name="heart-dislike-outline"></ion-icon><p>Tu bóveda está vacía.<br>Agrega favoritos desde la biblioteca.</p></div>';
      return;
    }
    cont.innerHTML='';
    favs.forEach(item => {
      if(!item) return;
      const card = document.createElement('div');
      card.className='pf-vault-card';
      card.innerHTML=`
        <img src="${escH(item.image||window.UG_PH)}" alt="${escH(item.title||'')}" onerror="this.onerror=null;this.src=window.UG_PH">
        <div class="pf-vault-info">
          <div class="pf-vault-title">${(item.title||'Sin título').substring(0,40)}</div>
          <div class="pf-vault-user">@${escH(item.usuario||'Anónimo')}</div>
          <div class="pf-vault-actions">
            <button class="pf-vault-btn access" onclick="window.open('${API_URL}/descargas/${item._id}','_blank','noopener')"><ion-icon name="cloud-download"></ion-icon> Acceder</button>
            <button class="pf-vault-btn remove" onclick="pfRemoveFav('${item._id}')"><ion-icon name="trash"></ion-icon> Quitar</button>
          </div>
        </div>`;
      cont.appendChild(card);
    });
  } catch(e) { cont.innerHTML='<div class="pf-empty" style="color:#ff4343"><p>Error al cargar favoritos</p></div>'; }
}
async function pfRemoveFav(itemId) {
  const ok = await customConfirm({
    icon: '💔',
    title: '¿Quitar de tu bóveda?',
    msg: 'Este contenido se eliminará de tus favoritos guardados.',
    okText: 'Quitar',
    okDanger: true
  });
  if(!ok) return;
  try {
    const token = LS.get('token');
    const res = await fetch(`${PF_API}/favoritos/remove`,{
      method:'DELETE',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${token}`},
      body: JSON.stringify({ itemId })
    });
    const d = await res.json();
    if(d.success||d.ok) { toast('💔 Eliminado de favoritos'); pfLoadBoveda(); }
    else toast('❌ '+(d.error||'Error'));
  } catch(e) { toast('❌ Error de conexión'); }
}

// ── Reportes ──
async function pfLoadReportes() {
  const cont = document.getElementById('pf-reportesContent');
  if(!cont||!pfUser) return;
  cont.innerHTML='<div class="pf-empty"><ion-icon name="sync-outline"></ion-icon><p>Cargando...</p></div>';
  try {
    const res = await fetch(`${PF_API}/items/mis-reportes/${pfUser}`);
    const data = await res.json();
    if(!data.success||!data.publicaciones||!data.publicaciones.length) {
      cont.innerHTML=`<div class="pf-empty"><ion-icon name="happy-outline"></ion-icon><p>¡Excelente! No tienes publicaciones con reportes activos.</p></div>`;
      return;
    }
    cont.innerHTML='';
    data.publicaciones.forEach(pub => {
      const d = pub.reportesDesglose||{caido:0,viejo:0,malware:0};
      const sColor = pub.linkStatus==='online'?'var(--g)':pub.linkStatus==='revision'?'#ffcc00':'#ff4343';
      const sText = pub.linkStatus==='online'?'🟢 Online':pub.linkStatus==='revision'?'🟡 En Revisión':'🔴 Caído';
      const card = document.createElement('div');
      card.className='pf-reporte-card';
      card.style.borderLeftColor = sColor;
      card.innerHTML=`
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px">
          <div><div class="pf-reporte-title">${escH(pub.title)}</div>
          <div class="pf-reporte-date">${new Date(pub.createdAt).toLocaleDateString('es-ES')}</div></div>
          <div style="text-align:right">
            <div class="pf-reporte-badge">${pub.reportes} Reportes</div>
            <div style="font-size:.65rem;font-weight:700;margin-top:4px;color:${sColor}">${sText}</div>
          </div>
        </div>
        <div class="pf-reporte-motivos">
          <div class="pf-reporte-motivo"><ion-icon name="link-outline" style="color:#ff4343"></ion-icon><span style="font-weight:700;color:#ff4343">${d.caido||0}</span><span>Link caído</span></div>
          <div class="pf-reporte-motivo"><ion-icon name="time-outline" style="color:#ffaa00"></ion-icon><span style="font-weight:700;color:#ffaa00">${d.viejo||0}</span><span>Obsoleto</span></div>
          <div class="pf-reporte-motivo"><ion-icon name="shield-outline" style="color:#ff00ff"></ion-icon><span style="font-weight:700;color:#ff00ff">${d.malware||0}</span><span>Malware</span></div>
        </div>
        <div class="pf-reporte-tip">💡 <strong>Consejo:</strong> Actualiza tu link para mantener tu reputación y tus ganancias.</div>
        <button class="pf-reporte-ver" onclick="window.open('/?id=${pub._id}','_blank')"><ion-icon name="eye-outline"></ion-icon> Ver Publicación</button>`;
      cont.appendChild(card);
    });
  } catch(e) { cont.innerHTML='<div class="pf-empty" style="color:#ff4343"><p>Error al cargar reportes</p></div>'; }
}

// ── Economía ──
// ── polling state ──
let _ecoPollingTimer = null;

function _animateValue(el, from, to, decimals, prefix, duration) {
  if (!el) return;
  const start = performance.now();
  const diff = to - from;
  if (diff === 0) { el.textContent = prefix + to.toFixed(decimals); return; }
  function step(now) {
    const elapsed = now - start;
    const progress = Math.min(elapsed / duration, 1);
    const ease = 1 - Math.pow(1 - progress, 3);
    const current = from + diff * ease;
    el.textContent = prefix + current.toFixed(decimals);
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

async function pfLoadEconomia() {
  const token = LS.get('token');
  if(!token) return;
  try {
    const res = await fetch(`${PF_API}/economia/mi-saldo`,{
      headers:{ Authorization:`Bearer ${token}` }
    });
    if(!res.ok) return;
    const d = await res.json();
    if(d.success) {
      // Saldo — 4 decimales con animacion
      // Todo en Lurs: total gastable + desglose (retirables = ganados como creador)
      const uc = d.upcoins || { total: (d.monedas || 0) + (d.saldo || 0) / 0.02, ganadas: (d.saldo || 0) / 0.02, compradas: d.monedas || 0, retenidas: (d.saldoRetenido || 0) / 0.02 };
      const saldoEl = document.getElementById('pf-saldo-display');
      const prevSaldo = parseFloat(saldoEl.dataset.val || '0');
      const newSaldo = uc.compradas + uc.ganadas;
      // Siempre el mismo valor truncado (como la cabecera): con 866,73 toFixed(0) mostraba 867 y luego 866 en cada sondeo
      const alvo = newSaldo < 100 ? Math.floor(newSaldo * 100) / 100 : Math.floor(newSaldo);
      saldoEl.dataset.val = alvo;
      _animateValue(saldoEl, prevSaldo, alvo, newSaldo < 100 ? 2 : 0, '', 800);   // la moneda la dibuja el diseño (lurveta-economia.css)
      setTimeout(() => { saldoEl.textContent = alvo.toLocaleString('es-CO', { maximumFractionDigits: 2 }); }, 850);   // separadores del español (1.234 · 12,5)   // igual que la cabecera (sin redondear hacia arriba)
      const fx = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
      fx('eco-retirables', (uc.ganadas || 0).toLocaleString('es-CO', { maximumFractionDigits: 2 }));
      fx('eco-retirables-usd', `≈ US$${(d.saldo || 0).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
      fx('eco-monedas', (uc.compradas || 0).toLocaleString('es-CO'));
      fx('eco-retenido', (uc.retenidas || 0).toLocaleString('es-CO', { maximumFractionDigits: 2 }));
      ecoPintarRetencion(uc.retenidas || 0, d.retencion);
      ecoPintarPubPendiente(d.publicidadPendienteUsd || 0);
      // Shield H23: el servidor dice qué política aplica; los textos de ayuda la siguen (no es un control de seguridad)
      if (d.retencion && d.retencion.soloPublicidad) {
        document.querySelectorAll('[data-h23-texto]').forEach(e => { e.textContent = e.dataset.h23Texto; });
        document.querySelectorAll('[data-h23-title]').forEach(e => { e.title = e.dataset.h23Title; });
      }
      window.LVE?.saldo?.(d, uc);   // barra de distribución, meta de retiro y estado (lurveta-economia.js)
      window.ugContadorUC?.(uc.total);

      // Descargas totales con animacion
      const dlEl = document.getElementById('pf-descargas-totales');
      const prevDl = parseInt(dlEl.dataset.val || '0', 10);
      const newDl = d.descargasTotales || 0;
      dlEl.dataset.val = newDl;
      _animateValue(dlEl, prevDl, newDl, 0, '', 600);

      // Juegos con ganancias con animacion
      const jgEl = document.getElementById('pf-juegos-elegibles');
      const prevJg = parseInt(jgEl.dataset.val || '0', 10);
      const newJg = d.juegosElegibles || 0;
      jgEl.dataset.val = newJg;
      _animateValue(jgEl, prevJg, newJg, 0, '', 600);

      ecoCobroPintar(d.metodoCobro, d.esperaCobroHasta);
      document.getElementById('pf-estado-verificacion').style.display = d.isVerificado && d.verificadoNivel >= 1 ? 'none' : 'flex';
      document.getElementById('pf-solicitud-pendiente').style.display = d.solicitudPagoPendiente ? 'flex' : 'none';
      const btnP = document.getElementById('pf-btn-solicitar-pago');
      const habilitado = !!d.puedeRetirar && !d.solicitudPagoPendiente;
      btnP.disabled = !habilitado;
      btnP.classList.toggle('enabled', habilitado);

      // ── Dashboard update ──
      if (document.documentElement.dataset.experiencia === 'business') ecoUpdateDashboard(d);
    }
  } catch(e) { console.error('pfLoadEconomia', e); }
}

function pfStartEcoPolling() {
  pfStopEcoPolling();
  pfLoadEconomia();
  _ecoPollingTimer = setInterval(pfLoadEconomia, 8000);
}

function pfStopEcoPolling() {
  if(_ecoPollingTimer) { clearInterval(_ecoPollingTimer); _ecoPollingTimer = null; }
}

/* ═══════════════════════════════════════════════════════════
   CREATOR STUDIO DASHBOARD — RENDERING ENGINE
═══════════════════════════════════════════════════════════ */
let _ecoPeriodDays  = 7;
// Estadísticas reales de /economia/mis-estadisticas (declaradas aquí: las usa la gráfica)
let _ecoStats = null, _ecoStatsT = 0, _ecoStatsDias = 0, _ecoStatsCargando = false, _ecoPsOrden = 'descargas';
let _ecoLastData    = null;
let _ecoChartTimer  = null;

function ecoSetPeriod(days, btn) {
  _ecoPeriodDays = days;
  ecoCargarStats(true);
  document.querySelectorAll('.eco-period-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  if (_ecoLastData) ecoUpdateDashboard(_ecoLastData);
}

function ecoUpdateDashboard(d) {
  _ecoLastData = d;
  // user_admin es un string plano con el nombre de usuario
  const username = LS.get('user_admin', '');

  // Mis publicaciones: las del servidor (incluye pendientes) o, mientras cargan, las del catálogo
  const allMyContent = _ecoMias();
  ecoCargarStats();

  const totalDl       = d.descargasTotales || 0;
  const saldo         = d.saldo || 0;
  const juegosEleg    = d.juegosElegibles  || 0;
  const totalContent  = allMyContent.length;

  // ── Saldo progress ring toward $10 ──
  const ringPct = Math.min(saldo / 10, 1);
  const circumference = 314.16; // 2π×50
  const ringEl  = document.getElementById('eco-ring-fill');
  const pctEl   = document.getElementById('eco-ring-pct');
  if (ringEl) ringEl.style.strokeDashoffset = circumference * (1 - ringPct);
  if (pctEl)  pctEl.textContent = Math.round(ringPct * 100) + '%';

  // ── Trend badge ──
  const trendTxt = document.getElementById('eco-trend-txt');
  if (trendTxt) trendTxt.textContent = totalDl > 0 ? `${pfFmt(totalDl)} aperturas de descarga en total` : 'Aún sin descargas';

  // ── RPM (revenue per download) ──
  const rpmEl = document.getElementById('eco-kpi-rpm');
  if (rpmEl) rpmEl.textContent = totalDl > 0 ? (saldo / totalDl / 0.02).toLocaleString('es-CO', { maximumFractionDigits: 3 }) + ' Lurs' : '0 Lurs';   // Lurs ganados por apertura (promedio histórico)

  // ── Content subtitle ──
  const ctEl = document.getElementById('eco-kpi-content-total');
  if (ctEl) ctEl.textContent = `de ${totalContent} publicaciones`;

  // ── Followers ──
  const flEl = document.getElementById('eco-kpi-followers');
  // (antes usaba `userObj`, que no existía → ReferenceError y el panel se cortaba aquí)
  if (flEl) {
    flEl.textContent = document.getElementById('pf-stat-followers')?.textContent || '0';
    if (username) fetch(`${PF_API}/usuarios/stats-seguimiento/${encodeURIComponent(username)}`)
      .then(r => r.ok ? r.json() : null)
      .then(sd => { if (sd?.stats) flEl.textContent = pfFmt(sd.stats.seguidores || 0); })
      .catch(() => {});
  }

  // ── Period delta for KPI ──
  const dlDeltaEl = document.getElementById('eco-kpi-dl-delta');
  if (dlDeltaEl) {
    // Real (antes: total × días / 365, una estimación)
    dlDeltaEl.textContent = _ecoStats ? `${pfFmt(_ecoStats.totales.descargas)} en ${_ecoStats.dias} días` : '…';
  }

  // ── Chart badge ──
  const chartBadge = document.getElementById('eco-chart-badge');
  if (chartBadge) chartBadge.textContent = pfFmt(totalDl) + ' aperturas';

  // ── Render sub-sections ──
  ecoDrawChart(totalDl, _ecoPeriodDays);
  ecoRenderLeaderboard(allMyContent);
  ecoRenderHealth(allMyContent);
  ecoRenderCategories(allMyContent);
  ecoRenderFunnel(totalDl, juegosEleg, saldo);
  ecoRenderGoals(saldo, totalDl, totalContent, juegosEleg);
  ecoRenderContentTable(allMyContent);
  window.LVE?.periodo?.();
}

/* ── Colores del tema (Lurveta One) para dibujar en canvas ── */
function ecoTema() {
  const v = getComputedStyle(document.getElementById('economia-view') || document.documentElement);
  const g = (n, d) => (v.getPropertyValue(n) || '').trim() || d;
  const claro = document.documentElement.dataset.modo === 'claro';
  return { ok: claro ? '#08734e' : '#71edba', ok2: claro ? '#2fa476' : '#2fd37f', info: claro ? '#205994' : '#9bc8ff', txt: g('--lv-text', claro ? '#12151a' : '#eef5f3'), mut: g('--lv-muted', claro ? '#4a515d' : '#9eadaf'), bd: claro ? 'rgba(18,21,26,.08)' : 'rgba(219,249,240,.08)', fondo: claro ? '#ffffff' : '#172229', claro };
}
const ECO_CAT_COL = { Juego: '#71edba', Mod: '#f5b86b', Apps: '#9bc8ff', Video: '#ff8fb1', Software: '#c4a7ff', Ajustes: '#f4c451', Optimizacion: '#ff9b8a' };
const ECO_CAT_IC = { Juego: 'game-controller-outline', Mod: 'construct-outline', Apps: 'apps-outline', Video: 'play-circle-outline', Software: 'code-slash-outline', Ajustes: 'options-outline', Optimizacion: 'speedometer-outline' };
let _ecoChartSel = -1;

/* ── Gráfica: área suavizada + tendencia, con lectura por día al tocar ── */
function ecoDrawChart(totalDl, periodDays) {
  const canvas = document.getElementById('eco-bar-chart');
  if (!canvas) return;
  const T = ecoTema(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.parentElement.offsetWidth || 320, H = W < 560 ? 190 : 240;
  canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Datos REALES por día (/economia/mis-estadisticas)
  const serie = _ecoStats?.serie || [];
  const n = serie.length || 30;
  const counts = serie.length ? serie.map(x => x.d || 0) : Array(n).fill(0);
  const maxVal = Math.max(...counts, 4) * 1.15;
  const padL = 36, padR = 10, padT = 14, padB = 26, cw = W - padL - padR, ch = H - padT - padB;
  const X = i => padL + (n === 1 ? cw / 2 : i * cw / (n - 1)), Y = v => padT + ch - (v / maxVal) * ch;
  ctx.clearRect(0, 0, W, H);
  ctx.font = `500 10.5px Inter, system-ui, sans-serif`; ctx.textAlign = 'right'; ctx.fillStyle = T.mut;
  for (let i = 0; i <= 3; i++) {
    const v = maxVal * (1 - i / 3), y = padT + ch * i / 3;
    ctx.strokeStyle = T.bd; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    ctx.fillText(v >= 1000 ? (v / 1000).toFixed(1) + 'K' : Math.round(v), padL - 8, y + 3.5);
  }
  const curva = pts => { ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], mx = (x0 + x1) / 2; ctx.bezierCurveTo(mx, y0, mx, y1, x1, y1); } };
  const pts = counts.map((v, i) => [X(i), Y(v)]);
  const grad = ctx.createLinearGradient(0, padT, 0, padT + ch);
  grad.addColorStop(0, T.claro ? 'rgba(8,115,78,.28)' : 'rgba(113,237,186,.36)'); grad.addColorStop(1, 'rgba(113,237,186,0)');
  ctx.beginPath(); curva(pts); ctx.lineTo(X(n - 1), padT + ch); ctx.lineTo(X(0), padT + ch); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
  ctx.beginPath(); curva(pts); ctx.strokeStyle = T.ok; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();
  const ma = counts.map((_, i) => { const s = counts.slice(Math.max(0, i - 2), i + 3); return s.reduce((a, b) => a + b, 0) / s.length; });
  ctx.beginPath(); curva(ma.map((v, i) => [X(i), Y(v)])); ctx.strokeStyle = T.info; ctx.globalAlpha = .75; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  // Fechas
  ctx.fillStyle = T.mut; ctx.textAlign = 'center';
  const fecha = i => { const d = serie[i]?.dia ? new Date(serie[i].dia + 'T12:00:00') : new Date(Date.now() - (n - 1 - i) * 864e5); return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }).replace('.', ''); };
  (n > 2 ? [0, Math.floor((n - 1) / 2), n - 1] : [0, n - 1]).forEach(i => ctx.fillText(fecha(i), Math.min(W - padR - 18, Math.max(padL + 18, X(i))), H - 7));
  // Lectura del día elegido
  const sel = _ecoChartSel >= 0 && _ecoChartSel < n ? _ecoChartSel : -1;
  if (sel >= 0) {
    const x = X(sel), y = Y(counts[sel]), s = serie[sel] || {};
    ctx.strokeStyle = T.ok; ctx.globalAlpha = .35; ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + ch); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fillStyle = T.fondo; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = T.ok; ctx.stroke();
    const l1 = fecha(sel), l2 = `${pfFmt(s.d || 0)} aperturas`, l3 = `${pfFmt(s.v || 0)} vistas · ${((s.g || 0) / 0.02).toLocaleString('es-CO', { maximumFractionDigits: 1 })} Lurs`;
    ctx.font = '600 11.5px Inter, system-ui, sans-serif';
    const bw = Math.max(...[l1, l2, l3].map(t => ctx.measureText(t).width)) + 22, bh = 60, bx = Math.min(W - padR - bw, Math.max(padL, x - bw / 2)), by = Math.max(2, y - bh - 14);
    ctx.fillStyle = T.claro ? 'rgba(18,21,26,.92)' : 'rgba(238,245,243,.96)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, 10) : ctx.rect(bx, by, bw, bh); ctx.fill();
    ctx.fillStyle = T.claro ? '#fff' : '#08231a'; ctx.textAlign = 'left';
    ctx.font = '700 12px Inter, system-ui, sans-serif'; ctx.fillText(l1, bx + 11, by + 18);
    ctx.font = '500 11.5px Inter, system-ui, sans-serif'; ctx.fillText(l2, bx + 11, by + 35); ctx.fillText(l3, bx + 11, by + 51);
  }
  if (!canvas._lvc) {
    canvas._lvc = true;
    const elegir = e => { const r = canvas.getBoundingClientRect(), nn = (_ecoStats?.serie || []).length || 30; const i = Math.round((e.clientX - r.left - padL) / ((r.width - padL - padR) / Math.max(1, nn - 1))); _ecoChartSel = Math.max(0, Math.min(nn - 1, i)); ecoDrawChart(0, _ecoPeriodDays); };
    canvas.addEventListener('pointermove', elegir); canvas.addEventListener('pointerdown', elegir);
    canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { _ecoChartSel = -1; ecoDrawChart(0, _ecoPeriodDays); } });
  }
  // Indicador grande del periodo
  const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  const tot = counts.reduce((a, b) => a + b, 0);
  set('lvc-k-dl', _ecoStats ? pfFmt(tot) : '—');
  const sp = document.getElementById('lvc-spark-d');
  if (sp && serie.length) {
    const m = Math.max(...counts, 1), p = counts.map((v, i) => `${(i / Math.max(1, n - 1) * 100).toFixed(2)},${(30 - v / m * 26).toFixed(2)}`).join(' ');
    sp.innerHTML = `<polyline points="0,32 ${p} 100,32" fill="currentColor" fill-opacity=".14" stroke="none"/><polyline points="${p}" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`;
  }
  const sub = document.getElementById('lvc-chart-sub'); if (sub && _ecoStats) sub.textContent = `Últimos ${_ecoStats.dias} días${periodDays > 90 || periodDays === 0 ? ' (se guardan hasta 90 días por día)' : ''} · toca la gráfica para ver cada día`;
}

/* ── Lo que más rinde ── */
function ecoRenderLeaderboard(items) {
  const el = document.getElementById('eco-leaderboard');
  if (!el) return;
  if (!items.length) { el.innerHTML = `<div class="lvc-empty"><ion-icon name="albums-outline" aria-hidden="true"></ion-icon><p>Cuando publiques, aquí verás tus publicaciones con más descargas.</p></div>`; return; }
  const sorted = [...items].sort((a, b) => (b.descargasEfectivas || 0) - (a.descargasEfectivas || 0)).slice(0, 5);
  const maxDl = sorted[0]?.descargasEfectivas || 1;
  el.innerHTML = `<ol class="lvc-rank">${sorted.map((item, i) => {
    const dl = item.descargasEfectivas || 0, cat = item.category || item.categoria || '';
    const img = /^https:\/\//.test(item.image || '') ? `<img src="${ugEsc(item.image)}" alt="" loading="lazy" onerror="this.remove()">` : '';
    return `<li><button type="button" onclick="ecoAbrir('${ugEsc(String(item._id || ''))}')">
      <span class="lvc-rank-n">${i + 1}</span>
      <span class="lvc-thumb" style="--c:${ECO_CAT_COL[cat] || '#9eadaf'}"><ion-icon name="${ECO_CAT_IC[cat] || 'cube-outline'}" aria-hidden="true"></ion-icon>${img}</span>
      <span class="lvc-rank-b"><b>${ugEsc(item.title || item.titulo || 'Sin título')}</b><small>${ugEsc(catLabel(cat))}</small><span class="lvc-bar"><i style="width:${Math.max(3, dl / maxDl * 100)}%;background:${ECO_CAT_COL[cat] || '#9eadaf'}"></i></span></span>
      <span class="lvc-rank-v"><b>${pfFmt(dl)}</b><small>aperturas</small></span></button></li>`;
  }).join('')}</ol>`;
}

/* ── Salud ── */
function ecoRenderHealth(items) {
  const totalReports = items.reduce((s, i) => s + (i.reportes || 0), 0);
  const totalDl = items.reduce((s, i) => s + (i.descargasEfectivas || 0), 0);
  const activeCount = items.filter(i => (i.descargasEfectivas || 0) > 0).length;
  const caidosCount = items.filter(i => (i.reportes || 0) > 0).length;
  let score = items.length === 0 ? 0 : 100;
  if (totalDl > 0) score -= Math.min(50, (totalReports / totalDl) * 600);
  score = Math.max(0, Math.round(score));
  const grade = score >= 95 ? 'A+' : score >= 85 ? 'A' : score >= 75 ? 'B+' : score >= 65 ? 'B' : score >= 50 ? 'C' : 'D';
  const T = ecoTema(), gradeColor = score >= 85 ? T.ok : score >= 60 ? '#e8b23a' : '#ff7b8a';
  const arcLen = 163.4, gaugeEl = document.getElementById('eco-gauge-arc');
  if (gaugeEl) { gaugeEl.style.strokeDasharray = arcLen; gaugeEl.style.strokeDashoffset = arcLen - (score / 100) * arcLen; gaugeEl.style.stroke = gradeColor; }
  const vEl = document.getElementById('eco-health-val'), gEl = document.getElementById('eco-health-grade');
  if (vEl) vEl.textContent = items.length ? score : '—';
  if (gEl) { gEl.textContent = items.length ? `Nota ${grade}` : 'Sin publicaciones'; gEl.style.color = gradeColor; }
  const rEl = document.getElementById('eco-h-reports'), aEl = document.getElementById('eco-h-active'), cEl = document.getElementById('eco-h-caidos');
  if (rEl) { rEl.textContent = totalReports; rEl.className = `eco-hv eco-hv--${totalReports === 0 ? 'good' : totalReports < 3 ? 'warn' : 'bad'}`; }
  if (aEl) { aEl.textContent = `${activeCount}/${items.length}`; aEl.className = 'eco-hv eco-hv--good'; }
  if (cEl) { cEl.textContent = caidosCount; cEl.className = `eco-hv eco-hv--${caidosCount === 0 ? 'good' : 'bad'}`; }
}

/* ── Catálogo por categoría: barra apilada + leyenda ── */
function ecoRenderCategories(items) {
  const el = document.getElementById('eco-cat-list');
  if (!el) return;
  if (!items.length) { el.innerHTML = `<div class="lvc-empty sm"><p>Aún no tienes publicaciones.</p></div>`; return; }
  const cats = {};
  items.forEach(i => { const c = i.category || i.categoria || 'Otro'; cats[c] = (cats[c] || 0) + 1; });
  const total = items.length, sorted = Object.entries(cats).sort((a, b) => b[1] - a[1]);
  el.innerHTML = `<div class="lvc-stackbar" role="img" aria-label="Publicaciones por categoría">${sorted.map(([c, n]) => `<i style="flex:${n};background:${ECO_CAT_COL[c] || '#9eadaf'}"></i>`).join('')}</div>
    <ul class="lvc-catlist">${sorted.map(([c, n]) => `<li><span class="lvc-dot" style="background:${ECO_CAT_COL[c] || '#9eadaf'}"></span><span>${ugEsc(catLabel(c))}</span><b>${n}</b><small>${Math.round(n / total * 100)}%</small></li>`).join('')}</ul>`;
}

/* ── Conversion Funnel ── */
function ecoRenderFunnel(totalDl, elegibles, saldo) {
  // Vistas, descargas y apoyos reales del periodo (antes: vistas = descargas × 4,2 inventado)
  const t = _ecoStats?.totales || { vistas: 0, descargas: 0, apoyos: 0 };
  const estViews = t.vistas, estInteract = t.descargas;
  totalDl = t.apoyos;
  const maxV = Math.max(estViews, estInteract, 1);

  const set = (id, val) => { const e = document.getElementById(id); if (e) e.textContent = val; };
  const setW = (id, pct) => { const e = document.getElementById(id); if (e) e.style.width = pct + '%'; };

  set('eco-rv-views',    pfFmt(estViews));
  set('eco-rv-interact', pfFmt(estInteract));
  set('eco-rv-dl',       pfFmt(totalDl));
  set('eco-rv-earn',     pfFmt(elegibles));

  setW('eco-rb-views',    (estViews / maxV) * 100);
  setW('eco-rb-interact', (estInteract / maxV) * 100);
  setW('eco-rb-dl',       (totalDl / maxV) * 100);
  setW('eco-rb-earn',     (elegibles / Math.max(_ecoMias().length, 1)) * 100);

  const cvrEl = document.getElementById('eco-cvr');
  if (cvrEl) cvrEl.textContent = estViews > 0 ? ((estInteract / estViews) * 100).toFixed(1) + '%' : '—%';
  const nota = document.getElementById('eco-funnel-nota');
  if (nota) nota.textContent = _ecoStats ? `Datos reales de los últimos ${_ecoStats.dias} días` : 'Cargando datos…';
}

/* ── Hitos ── */
function ecoRenderGoals(saldo, totalDl, totalContent, elegibles) {
  const el = document.getElementById('eco-goals');
  if (!el) return;
  const uc = v => Math.floor(v / 0.02).toLocaleString('es-CO');
  const goals = [
    { ic: 'sparkles-outline', label: 'Primer Lur ganado', target: 0.02, curr: saldo, fmt: v => uc(v) + ' Lurs' },
    { ic: 'eye-outline', label: '50 aperturas de descarga', target: 50, curr: totalDl, fmt: v => pfFmt(v) },
    { ic: 'albums-outline', label: '5 publicaciones', target: 5, curr: totalContent, fmt: v => v },
    { ic: 'trending-up-outline', label: '100 aperturas de descarga', target: 100, curr: totalDl, fmt: v => pfFmt(v) },
    { ic: 'cash-outline', label: 'Retiro disponible (500 Lurs)', target: 10, curr: saldo, fmt: v => uc(v) + ' Lurs' },
    { ic: 'layers-outline', label: '10 publicaciones', target: 10, curr: totalContent, fmt: v => v },
    { ic: 'star-outline', label: '500 aperturas de descarga', target: 500, curr: totalDl, fmt: v => pfFmt(v) },
    { ic: 'flame-outline', label: '1.000 aperturas de descarga', target: 1000, curr: totalDl, fmt: v => pfFmt(v) },
    { ic: 'ribbon-outline', label: '10 contenidos monetizados', target: 10, curr: elegibles, fmt: v => v },
    { ic: 'diamond-outline', label: '5.000 aperturas de descarga', target: 5000, curr: totalDl, fmt: v => pfFmt(v) },
  ].map(g => ({ ...g, pct: Math.min(100, g.curr / g.target * 100) }));
  const hechos = goals.filter(g => g.pct >= 100), pend = goals.filter(g => g.pct < 100);
  const n = document.getElementById('lvc-goals-n'); if (n) n.textContent = `${hechos.length} de ${goals.length} logrados`;
  const fila = (g, prox) => `<li class="${g.pct >= 100 ? 'done' : prox ? 'next' : ''}">
    <span class="lvc-goal-ic" style="--p:${g.pct}"><ion-icon name="${g.pct >= 100 ? 'checkmark' : g.ic}" aria-hidden="true"></ion-icon></span>
    <span class="lvc-goal-b"><b>${g.label}</b><small>${g.pct >= 100 ? 'Logrado' : `${g.fmt(g.curr)} de ${g.fmt(g.target)}`}</small></span>
    ${g.pct < 100 ? `<span class="lvc-goal-p">${Math.floor(g.pct)}%</span>` : ''}</li>`;
  el.innerHTML = `<ul class="lvc-goal-list">${pend.slice(0, 3).map((g, i) => fila(g, i === 0)).join('')}${hechos.slice(-2).reverse().map(g => fila(g)).join('')}</ul>`;
}

/* ── All Content Table ── */
function ecoRenderContentTable(items) {
  const el       = document.getElementById('eco-content-table');
  const countEl  = document.getElementById('eco-table-count');
  if (!el) return;
  if (countEl) countEl.textContent = items.length + ' items';

  if (!items.length) {
    el.innerHTML = `<div class="eco-empty-mini"><ion-icon name="albums-outline"></ion-icon><p>Aún no tienes publicaciones</p></div>`;
    return;
  }

  const sorted = [...items].sort((a, b) => (b.descargasEfectivas || 0) - (a.descargasEfectivas || 0));
  const maxDl  = sorted[0]?.descargasEfectivas || 1;
  const colors = { Juego:'var(--g)', Mod:'#ff9800', Apps:'var(--cy)', Video:'#ff4c8b', Software:'#a78bfa', Ajustes:'#ffd700', Optimizacion:'#ff6b6b' };
  const catShort = c => ({ Juego:'JUG', Mod:'MOD', Apps:'APP', Video:'VID', Software:'SW', Ajustes:'HER', Optimizacion:'OPT' }[c] || ugEsc(String(catLabel(c)).slice(0, 3).toUpperCase()));

  el.innerHTML = `
    <div class="eco-table-header">
      <span>CONTENIDO</span><span style="text-align:center">CAT.</span><span style="text-align:center">DL</span><span style="text-align:center">REP.</span>
    </div>
    <div class="eco-table-body">
      ${sorted.map(item => {
        const dl  = item.descargasEfectivas || 0;
        const rep = item.reportes || 0;
        const col = colors[item.categoria] || '#888';
        return `<div class="eco-table-row">
          <div class="eco-table-title-col">
            <div class="eco-table-title">${ugEsc(item.title || item.titulo || '—')}</div>
            <div class="eco-table-bar-wrap"><div class="eco-table-bar" style="width:${(dl/maxDl)*100}%;background:${col}"></div></div>
          </div>
          <div class="eco-table-cat" style="color:${col}">${catShort(item.category || item.categoria)}</div>
          <div class="eco-table-dl">${pfFmt(dl)}</div>
          <div class="eco-table-reps ${rep > 0 ? 'eco-reps-warn' : ''}">${rep}</div>
        </div>`;
      }).join('')}
    </div>`;
}

/* ── Re-draw chart on resize ── */
window.addEventListener('resize', () => {
  clearTimeout(_ecoChartTimer);
  _ecoChartTimer = setTimeout(() => {
    if (_ecoLastData) ecoDrawChart(_ecoLastData.descargasTotales || 0, _ecoPeriodDays);
  }, 200);
});
function pfFmt(n) {
  if(!n) return '0';
  if(n>=1e6) return (n/1e6).toFixed(1)+'M';
  if(n>=1e3) return (n/1e3).toFixed(1)+'K';
  return n.toString();
}
// ── MÉTODO DE COBRO (PayPal, Mercado Pago) ──
let _ecoCobroCfg = null;
function ecoCobroPintar(m, espera) {
  const box = document.getElementById('eco-cobro'); if (!box || box.dataset.editando) return;
  const marca = { paypal: ['PayPal', 'P', 'pp'], mercadopago: ['Mercado Pago', 'MP', 'mp'] }[m?.tipo] || ['Cuenta', '', 'ot'];
  box.innerHTML = m
    ? `<div class="eco-cobro-act"><span class="eco-cobro-ic ${marca[2]}" aria-hidden="true">${marca[1]}</span><div><b>${escH(marca[0])}</b><small>${escH(String(m.resumen || '').replace(/^(PayPal|Mercado Pago)\s*·\s*/i, ''))}</small>${espera ? `<small class="espera"><ion-icon name="lock-closed-outline" aria-hidden="true"></ion-icon>Por seguridad podrás retirar desde el ${new Date(espera).toLocaleString('es-CO')}</small>` : '<small class="ok"><ion-icon name="checkmark-circle" aria-hidden="true"></ion-icon>Aquí te enviamos tus retiros</small>'}</div><button type="button" class="eco-cobro-btn" onclick="ecoCobroEditar()">Cambiar</button></div>`
    : `<div class="eco-cobro-vacio"><span class="eco-cobro-ic ot" aria-hidden="true"><ion-icon name="wallet-outline"></ion-icon></span><p>Aún no has dicho dónde quieres recibir tu dinero.</p><button type="button" class="eco-cobro-btn p" onclick="ecoCobroEditar()">Configurar método de cobro</button></div>`;
}
async function ecoCobroEditar() {
  const box = document.getElementById('eco-cobro'); if (!box) return;
  try { if (!_ecoCobroCfg) _ecoCobroCfg = await (await fetch(`${PF_API}/economia/metodo-cobro`, { headers: { Authorization: `Bearer ${LS.get('token')}` } })).json(); }
  catch (_) { toast('❌ Error de conexión'); return; }
  const c = _ecoCobroCfg; box.dataset.editando = '1';
  const opt = (arr, sel) => arr.map(x => `<option ${x === sel ? 'selected' : ''}>${escH(x)}</option>`).join('');
  const campos = {
    paypal: `<input name="email" type="email" placeholder="Email de tu cuenta PayPal" autocomplete="email">`,
    mercadopago: `<input name="cuenta" placeholder="Email o celular de tu cuenta Mercado Pago"><input name="titular" placeholder="Nombre del titular">`,
  };
  box.innerHTML = `<div class="eco-cobro-form">
    <div class="eco-cobro-tipos">${c.tipos.map((t, i) => `<button type="button" data-t="${t.id}" class="${i === 0 ? 'on' : ''}">${escH(t.nombre)}</button>`).join('')}</div>
    <div class="eco-cobro-campos"></div>
    <input name="password" type="password" placeholder="Tu contraseña de Lurveta (para confirmar)" autocomplete="current-password">
    <p class="eco-cobro-nota">Tus datos se guardan cifrados y solo se usan para enviarte tus retiros. Si cambias un método ya configurado, por seguridad los retiros quedan en espera ${c.esperaHoras} h y te avisamos por email.
      <b>No se puede pagar a un número de tarjeta</b>: si tienes tarjeta débito, usa PayPal o Mercado Pago.</p>
    <div class="eco-cobro-acc"><button type="button" class="eco-cobro-btn" data-a="cancelar">Cancelar</button><button type="button" class="eco-cobro-btn p" data-a="guardar">Guardar</button></div></div>`;
  let tipo = c.tipos[0].id;
  const pintarCampos = () => { box.querySelector('.eco-cobro-campos').innerHTML = campos[tipo]; };
  pintarCampos();
  box.querySelectorAll('.eco-cobro-tipos button').forEach(b => b.onclick = () => { tipo = b.dataset.t; box.querySelectorAll('.eco-cobro-tipos button').forEach(x => x.classList.toggle('on', x === b)); pintarCampos(); });
  box.querySelector('[data-a="cancelar"]').onclick = () => { delete box.dataset.editando; pfLoadEconomia(); };
  box.querySelector('[data-a="guardar"]').onclick = async e => {
    const datos = {}; box.querySelectorAll('.eco-cobro-campos [name]').forEach(x => datos[x.name] = x.value);
    const password = box.querySelector('[name="password"]').value;
    if (!password) { toast('⚠️ Escribe tu contraseña para confirmar'); return; }
    e.target.disabled = true;
    try {
      const r = await fetch(`${PF_API}/economia/metodo-cobro`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${LS.get('token')}` }, body: JSON.stringify({ tipo, datos, password }) });
      const d = await r.json();
      if (d.success) { toast('✅ ' + d.mensaje); delete box.dataset.editando; ecoCobroPintar(d.metodo, d.esperaHasta); pfLoadEconomia(); }
      else { toast('❌ ' + (d.error || 'Error')); e.target.disabled = false; }
    } catch (_) { toast('❌ Error de conexión'); e.target.disabled = false; }
  };
}
async function pfSolicitarPago() {
  const ok = await customConfirm({
    icon: '💸',
    title: 'Solicitar pago',
    msg: '¿Confirmas que deseas retirar tus Lurs ganados? Te pagamos su valor en dinero al método de cobro que configuraste, normalmente en 24-72 h hábiles.',
    okText: 'Solicitar',
    okDanger: false
  });
  if(!ok) return;
  const token = LS.get('token');
  try {
    const res = await fetch(`${PF_API}/economia/solicitar-pago`,{
      method:'POST', headers:{ Authorization:`Bearer ${token}` }
    });
    const d = await res.json();
    if(d.success) { toast('✅ '+d.mensaje); pfLoadEconomia(); }
    else toast('❌ '+(d.error||'Error'));
  } catch(e) { toast('❌ Error de conexión'); }
}

// ── TARJETAS ──────────────────────────────────────────────
let _tarjetaFormVisible = false;

function _detectarTipoTarjeta(num) {
  const n = num.replace(/\D/g,'');
  if (/^4/.test(n)) return 'visa';
  if (/^5[1-5]/.test(n) || /^2(2[2-9]|[3-6]\d|7[01]\d|720)/.test(n)) return 'mastercard';
  if (/^3[47]/.test(n)) return 'amex';
  return 'otro';
}

function _luhnCheck(num) {
  const digits = num.replace(/\D/g,'').split('').reverse().map(Number);
  const sum = digits.reduce((acc, d, i) => {
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    return acc + d;
  }, 0);
  return sum % 10 === 0;
}

function _onCardNumInput(input) {
  const raw = input.value.replace(/\D/g,'').substring(0, 16);
  input.value = raw.replace(/(.{4})/g,'$1 ').trim();
  const tipo = _detectarTipoTarjeta(raw);
  const tipoEl = document.getElementById('pf-tarjeta-tipo-detected');
  if (tipoEl) {
    const names = { visa:'VISA', mastercard:'MC', amex:'AMEX', otro:'' };
    tipoEl.textContent = names[tipo] || '';
    tipoEl.className = `pf-tipo-badge pf-tipo-badge--${tipo}`;
  }
}

function pfMostrarFormTarjeta() {
  const form = document.getElementById('pf-form-tarjeta');
  if (!form) return;
  _tarjetaFormVisible = !_tarjetaFormVisible;
  form.style.display = _tarjetaFormVisible ? 'block' : 'none';
  const btn = document.getElementById('pf-btn-add-tarjeta');
  if (btn) btn.innerHTML = _tarjetaFormVisible
    ? '<ion-icon name="close-outline"></ion-icon> CANCELAR'
    : '<ion-icon name="add-circle-outline"></ion-icon> AGREGAR';
  if (_tarjetaFormVisible) {
    setTimeout(() => form.scrollIntoView({ behavior:'smooth', block:'nearest' }), 100);
  }
}

async function pfLoadTarjetas() {
  const token = LS.get('token');
  if (!token) return;
  const list = document.getElementById('pf-tarjetas-list');
  if (!list) return;
  try {
    const res = await fetch(`${PF_API}/economia/mis-tarjetas`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) return;
    const d = await res.json();
    if (!d.success || !d.tarjetas?.length) {
      list.innerHTML = `<div class="pf-tarjetas-empty">
        <ion-icon name="card-outline"></ion-icon>
        <p>No tienes tarjetas registradas</p>
      </div>`;
      return;
    }
    const logos = { visa:'VISA', mastercard:'MC', amex:'AMEX', otro:'···' };
    const propLabel = { cobros:'↓ Cobros', pagos:'↑ Pagos', ambos:'↕ Ambos' };
    list.innerHTML = d.tarjetas.map(t => `
      <div class="pf-tarjeta-card${t.esPrincipal ? ' principal' : ''}" data-id="${t._id}">
        <div class="pf-tarjeta-left">
          <div class="pf-tarjeta-logo pf-tarjeta-logo--${ugEsc(t.tipo)}">${logos[t.tipo]||'···'}</div>
          <div class="pf-tarjeta-info">
            <div class="pf-tarjeta-num">•••• •••• •••• ${ugEsc(t.ultimos4)}</div>
            <div class="pf-tarjeta-titular">${ugEsc(t.titular)}</div>
            <div class="pf-tarjeta-meta">
              <span class="pf-tarjeta-exp">Exp: ${ugEsc(t.mesExp)}/${ugEsc(t.anioExp)}</span>
              <span class="pf-tarjeta-prop pf-tarjeta-prop--${ugEsc(t.proposito)}">${propLabel[t.proposito]||'↕ Ambos'}</span>
            </div>
            ${t.alias ? `<div class="pf-tarjeta-alias">${ugEsc(t.alias)}</div>` : ''}
          </div>
        </div>
        <div class="pf-tarjeta-actions">
          ${!t.esPrincipal
            ? `<button class="pf-tarjeta-btn principal-btn" onclick="pfSetTarjetaPrincipal('${t._id}')" title="Principal"><ion-icon name="star-outline"></ion-icon></button>`
            : `<span class="pf-tarjeta-principal-badge" title="Tarjeta principal"><ion-icon name="star"></ion-icon></span>`
          }
          <button class="pf-tarjeta-btn del-btn" onclick="pfEliminarTarjeta('${t._id}')" title="Eliminar"><ion-icon name="trash-outline"></ion-icon></button>
        </div>
      </div>`).join('');
  } catch(e) {
    list.innerHTML = `<div class="pf-tarjetas-empty" style="color:#ff4343"><p>Error al cargar tarjetas</p></div>`;
  }
}

async function pfGuardarTarjeta() {
  const numEl   = document.getElementById('pf-input-card-num');
  const titEl   = document.getElementById('pf-input-card-tit');
  const mesEl   = document.getElementById('pf-input-card-mes');
  const anioEl  = document.getElementById('pf-input-card-anio');
  const propEl  = document.getElementById('pf-input-card-prop');
  const aliasEl = document.getElementById('pf-input-card-alias');
  if (!numEl) return;

  const rawNum  = numEl.value.replace(/\D/g,'');
  const titular = titEl.value.trim();
  const mes     = mesEl.value.trim();
  const anio    = anioEl.value.trim();
  const prop    = propEl.value;
  const alias   = aliasEl.value.trim();

  if (rawNum.length < 13 || rawNum.length > 19) { toast('⚠️ Número de tarjeta inválido'); return; }
  if (!_luhnCheck(rawNum)) { toast('⚠️ Número de tarjeta incorrecto'); return; }
  if (!titular) { toast('⚠️ Ingresa el nombre del titular'); return; }
  const mesN = parseInt(mes, 10);
  if (!mes || mesN < 1 || mesN > 12) { toast('⚠️ Mes inválido (01-12)'); return; }
  const anioN = parseInt(anio, 10);
  const now = new Date();
  const nowYear = now.getFullYear() % 100;
  const nowMonth = now.getMonth() + 1;
  if (!anio || anioN < nowYear || (anioN === nowYear && mesN < nowMonth)) { toast('⚠️ Tarjeta vencida'); return; }

  const ultimos4 = rawNum.slice(-4);
  const tipo = _detectarTipoTarjeta(rawNum);
  const token = LS.get('token');

  const btn = document.getElementById('pf-btn-guardar-tarjeta');
  if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }

  try {
    const res = await fetch(`${PF_API}/economia/agregar-tarjeta`, {
      method: 'POST',
      headers: { 'Content-Type':'application/json', Authorization:`Bearer ${token}` },
      body: JSON.stringify({ ultimos4, titular, mesExp: mes.padStart(2,'0'), anioExp: anio, tipo, proposito: prop, alias })
    });
    const d = await res.json();
    if (d.success) {
      toast('✅ Tarjeta registrada');
      numEl.value=''; titEl.value=''; mesEl.value=''; anioEl.value=''; aliasEl.value=''; propEl.value='ambos';
      const tipoEl = document.getElementById('pf-tarjeta-tipo-detected');
      if (tipoEl) { tipoEl.textContent=''; tipoEl.className='pf-tipo-badge'; }
      if (_tarjetaFormVisible) pfMostrarFormTarjeta();
      await pfLoadTarjetas();
    } else {
      toast('❌ '+(d.error||'Error al guardar'));
    }
  } catch(e) {
    toast('❌ Error de conexión');
  } finally {
    if (btn) { btn.disabled=false; btn.innerHTML='<ion-icon name="save-outline"></ion-icon> GUARDAR TARJETA'; }
  }
}

async function pfEliminarTarjeta(tarjetaId) {
  const ok = await customConfirm({
    icon: '🗑️',
    title: 'Eliminar tarjeta',
    msg: '¿Confirmas que deseas eliminar esta tarjeta?',
    okText: 'Eliminar',
    okDanger: true
  });
  if (!ok) return;
  const token = LS.get('token');
  try {
    const res = await fetch(`${PF_API}/economia/eliminar-tarjeta/${tarjetaId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    const d = await res.json();
    if (d.success) { toast('✅ Tarjeta eliminada'); pfLoadTarjetas(); }
    else toast('❌ '+(d.error||'Error'));
  } catch(e) { toast('❌ Error de conexión'); }
}

async function pfSetTarjetaPrincipal(tarjetaId) {
  const token = LS.get('token');
  try {
    const res = await fetch(`${PF_API}/economia/tarjeta-principal/${tarjetaId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` }
    });
    const d = await res.json();
    if (d.success) { toast('⭐ Tarjeta principal actualizada'); pfLoadTarjetas(); }
    else toast('❌ '+(d.error||'Error'));
  } catch(e) { toast('❌ Error de conexión'); }
}

// ── Settings Modal ──
// Editar perfil: 3 grupos (Perfil · Estilo · Cuenta) con vista previa en vivo.
// pfOpenSettings('avatar'|'portada'|'bio'|'links'|'nombre'|'email'|'pass'|'repair'|'estilo') sigue funcionando.
const PFX_GRUPO = { avatar: 'perfil', portada: 'perfil', bio: 'perfil', links: 'perfil', estilo: 'estilo', nombre: 'cuenta', email: 'cuenta', pass: 'cuenta', repair: 'cuenta' };
function pfOpenSettings(tab) {
  document.getElementById('pf-settingsModal').classList.add('show');
  document.body.style.overflow='hidden';
  pfSwitchSettings(typeof tab === 'string' ? tab : 'avatar');
  pfxVista();
}
function pfCloseSettings() {
  document.getElementById('pf-settingsModal').classList.remove('show');
  document.body.style.overflow='';
}
function pfxGrupo(g) {
  document.querySelectorAll('#pf-settingsModal .pfx-tabs [data-g]').forEach(b => { const on = b.dataset.g === g; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  document.querySelectorAll('#pf-settingsModal .pfx-grupo').forEach(x => x.classList.toggle('on', x.dataset.g === g));
  if (g === 'estilo') window.UGX?.tienda?.(pfxGrupo.tipo || 'pack', document.getElementById('pfx-estilo'));   // abre en Packs (si no hay, en Marcos)
}
function pfSwitchSettings(type, el) {
  const g = PFX_GRUPO[type] || 'perfil';
  pfxGrupo(g);
  const card = document.getElementById(`pf-settings-${type}`);
  if (card?.classList.contains('pfx-plegable')) card.classList.add('abierto');
  if (card && type !== 'avatar') setTimeout(() => card.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  else document.querySelector('#pf-settingsModal .pf-modal-sheet')?.scrollTo({ top: 0 });
}
function pfxPlegar(b) { b.closest('.pfx-plegable')?.classList.toggle('abierto'); }
document.querySelectorAll('#pf-settingsModal .pfx-tabs [data-g]').forEach(b => b.addEventListener('click', () => pfxGrupo(b.dataset.g)));
/** Vista previa: foto, portada o fondo, color del nombre e insignias, tal como te ven los demás. */
async function pfxVista() {
  const yo = LS.get('user_admin', ''); if (!yo) return;
  const av = document.getElementById('pfx-vista-av'), nom = document.getElementById('pfx-vista-nombre'), fondo = document.getElementById('pfx-vista-fondo');
  if (!av) return;
  const img = document.getElementById('pf-avatar-img'), foto = img && img.style.display !== 'none' ? img.getAttribute('src') : '';
  nom.textContent = '@' + yo;
  document.getElementById('pfx-vista-bio').textContent = (document.getElementById('pf-bio')?.textContent || '').replace(/^Sin biografía$/, '').slice(0, 90);
  const banner = document.getElementById('pf-cover')?.style.backgroundImage || '';
  const mio = await window.UGX?.cargarMio?.().catch(() => null), est = mio?.estilo || {};
  window.UGX?.pintarAvatar?.(av, { avatar: foto, estilo: est }, (yo[0] || '?').toUpperCase());
  window.UGX?.aplicarEstilo?.(est, { nombre: nom, fondo });
  fondo.style.backgroundImage = !est.fondo && /url\(/.test(banner) ? banner : '';
  document.getElementById('pfx-vista-ins').innerHTML = window.UGX?.insigniasHTML?.(est.insignias) || '';
}
window.pfxVista = pfxVista;
function pfUpdateAvatarPreview() {
  const url = document.getElementById('pf-input-avatar-url').value;
  const prev = document.getElementById('pf-preview-avatar');
  if(PF_BANNER_RE.test(url.trim())) { prev.innerHTML=''; const pi=document.createElement('img'); pi.alt='Avatar'; pi.onerror=()=>{ if(prev.firstChild===pi) prev.innerHTML='<ion-icon name="person"></ion-icon>'; }; pi.src=url.trim(); prev.appendChild(pi); }
  else prev.innerHTML='<ion-icon name="person"></ion-icon>';
}
async function pfSaveAvatar() {
  const url = document.getElementById('pf-input-avatar-url').value.trim();
  if(!PF_BANNER_RE.test(url)) { toast('⚠️ Ingresa una URL HTTPS de avatar válida'); return; }
  try {
    const _avatarToken = LS.get('token');
    const res = await fetch(`${PF_API}/usuarios/update-avatar`,{
      method:'PUT',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${_avatarToken}`},
      body: JSON.stringify({ nuevaFoto:url })
    });
    const d = await res.json().catch(() => ({}));
    if(res.ok && d.success) {
      toast('✅ Avatar actualizado');
      pfInvalidarPerfil();
      pfMostrarAvatar(d.avatar || url);
      pfCloseSettings();
    } else { toast('❌ ' + (d.error || 'Error al actualizar avatar')); }
  } catch(e) { toast('❌ Error de conexión'); }
}

// ══════════════════════════════════════════════════
// PORTADA DEL PERFIL (imagen detrás del avatar)
// ══════════════════════════════════════════════════
const PF_BANNER_RE = /^https:\/\/[^\s"'<>`\\]+$/i;
function pfCssUrl(u) { return `url("${String(u).replace(/["\\\n]/g, '')}")`; }
function pfApplyBanner(url) {
  const cover = document.getElementById('pf-cover');
  const prev  = document.getElementById('pf-preview-banner');
  const rm    = document.getElementById('pf-bn-remove-btn');
  const inp   = document.getElementById('pf-input-banner-url');
  const ok = url && PF_BANNER_RE.test(url);
  const shown = ok ? cldOpt(url, CLD_BANNER) : '';
  if (cover) { cover.style.backgroundImage = ok ? pfCssUrl(shown) : ''; cover.classList.toggle('has-banner', !!ok); }
  const amb = document.getElementById('pf-amb'); if (amb) amb.style.backgroundImage = ok ? pfCssUrl(cldOpt(url, 'c_limit,w_480,q_auto,f_auto')) : '';
  if (prev)  { prev.style.backgroundImage  = ok ? pfCssUrl(shown) : ''; prev.classList.toggle('has-banner', !!ok); }
  if (rm) rm.style.display = ok ? '' : 'none';
  if (inp) inp.value = ok ? url : '';
}
function pfPreviewBanner(url) {
  const prev = document.getElementById('pf-preview-banner');
  if (!prev) return;
  const ok = PF_BANNER_RE.test((url || '').trim());
  prev.style.backgroundImage = ok ? pfCssUrl(cldOpt(url.trim(), CLD_BANNER)) : '';
  prev.classList.toggle('has-banner', ok);
}
async function pfSaveBanner(url) {
  url = (url || '').trim();
  if (url && !PF_BANNER_RE.test(url)) { toast('⚠️ La URL debe empezar por https:// y no tener espacios'); return; }
  if (url && ugEsVideoArchivo(url)) { toast('⚠️ La portada debe ser una imagen, no un video'); return; }
  try {
    const res = await fetch(`${PF_API}/usuarios/update-banner`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${LS.get('token')}` },
      body: JSON.stringify({ bannerUrl: url })
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !d.success) { toast('❌ ' + (d.error || 'No se pudo guardar la portada')); return; }
    pfInvalidarPerfil();
    pfApplyBanner(d.banner || '');
    if (!d.banner) { const inp = document.getElementById('pf-input-banner-url'); if (inp) inp.value = ''; }
    toast(d.banner ? '✅ Portada actualizada' : '🗑️ Portada eliminada');
    pfCloseSettings();
  } catch(e) { toast('❌ Error de conexión'); }
}
function pfRemoveBanner() {
  if (!confirm('¿Quitar tu imagen de portada?')) return;
  pfSaveBanner('');
}
async function pfUploadBanner() {
  const btn = document.getElementById('pf-bn-upload-btn');
  const orig = btn ? btn.innerHTML : '';
  try {
    const url = await pfImageUpload({ aspect: 3, transform: CLD_BANNER, folder: 'banners' });
    if (!url) return;                       // el usuario cerró el widget
    if (btn) { btn.innerHTML = '<ion-icon name="sync-outline" style="animation:spin .8s linear infinite"></ion-icon> Guardando...'; btn.disabled = true; }
    await pfSaveBanner(url);
  } catch(e) {
    toast('❌ ' + e.message);
  } finally {
    if (btn) { btn.innerHTML = orig; btn.disabled = false; }
  }
}

// ══════════════════════════════════════════════════
// SUBIR FOTO DE PERFIL / PORTADAS / MINIATURA
// Todo usa el widget universal (mismo que video)
// ══════════════════════════════════════════════════

// Avatar: cambia entre modo URL y modo Subir
function pfSwitchAvatarMode(mode) {
  const urlDiv = document.getElementById('pf-av-mode-url');
  const upDiv  = document.getElementById('pf-av-mode-upload');
  const tUrl   = document.getElementById('pf-av-tab-url');
  const tUp    = document.getElementById('pf-av-tab-upload');
  if(mode === 'url') {
    urlDiv.style.display = ''; upDiv.style.display = 'none';
    tUrl.classList.add('active'); tUp.classList.remove('active');
  } else {
    urlDiv.style.display = 'none'; upDiv.style.display = '';
    tUrl.classList.remove('active'); tUp.classList.add('active');
  }
}

// Avatar: subir foto vía widget y guardar
async function pfUploadAvatar() {
  const btn = document.getElementById('pf-av-upload-btn');
  const orig = btn ? btn.innerHTML : '';
  try {
    const url = await pfImageUpload({ aspect: 1, transform: CLD_AVATAR, folder: 'avatars' });
    if(!url) return;                        // el usuario cerró el widget
    const data = { success: true, url };
    if(btn) { btn.innerHTML = '<ion-icon name="sync-outline" style="animation:spin .8s linear infinite"></ion-icon> Guardando...'; btn.disabled = true; }
    // guardar en backend
    const token = LS.get('token');
    const res = await fetch(`${PF_API}/usuarios/update-avatar`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ nuevaFoto: data.url })
    });
    const guardado = await res.json().catch(() => ({}));
    if(res.ok && guardado.success) {
      toast('✅ Foto de perfil actualizada');
      pfInvalidarPerfil();
      pfMostrarAvatar(guardado.avatar || data.url);
      pfCloseSettings();
    } else toast('❌ Error al guardar avatar');
  } catch(e) {
    toast('❌ ' + e.message);
  } finally {
    if(btn) { btn.innerHTML = orig; btn.disabled = false; }
  }
}

// Portadas (slots 0-3): subir imagen o video
async function pfOpenCoverWidget(slot) {
  const ids = ['pf-addImage','pf-addImage2','pf-addImage3','pf-addImage4'];
  const btn = document.querySelector(`[onclick="pfOpenCoverWidget(${slot})"]`);
  const orig = btn ? btn.innerHTML : '';
  if(btn) { btn.innerHTML = '<ion-icon name="sync-outline" style="animation:spin .8s linear infinite"></ion-icon>'; btn.disabled = true; }
  try {
    const data = await pfWidgetUpload();
    if(data.success) {
      const inp = document.getElementById(ids[slot]);
      if(inp) { inp.value = data.url; inp.dispatchEvent(new Event('input')); }
      toast('✅ Media subida a la nube');
    }
  } catch(e) {
    toast('❌ ' + e.message);
  } finally {
    if(btn) { btn.innerHTML = orig; btn.disabled = false; }
  }
}

// Miniatura de video: subir imagen
async function pfOpenThumbnailWidget() {
  const btn = document.querySelector('[onclick="pfOpenThumbnailWidget()"]');
  const orig = btn ? btn.innerHTML : '';
  if(btn) { btn.innerHTML = '<ion-icon name="sync-outline" style="animation:spin .8s linear infinite"></ion-icon>'; btn.disabled = true; }
  try {
    const data = await pfWidgetUpload();
    if(data.success) {
      const inp = document.getElementById('pf-vid-thumbnail');
      if(inp) { inp.value = data.url; inp.dispatchEvent(new Event('input')); }
      toast('✅ Miniatura subida a la nube');
    }
  } catch(e) {
    toast('❌ ' + e.message);
  } finally {
    if(btn) { btn.innerHTML = orig; btn.disabled = false; }
  }
}

// ── EDITAR PUBLICACIÓN: subir imagen/video directo a la nube (no solo links) ──
async function pfOpenEditCoverWidget(slot) {
  const ids = ['pf-edit-image','pf-edit-image2','pf-edit-image3','pf-edit-image4'];
  const btn = document.querySelector(`[onclick="pfOpenEditCoverWidget(${slot})"]`);
  const orig = btn ? btn.innerHTML : '';
  if(btn) { btn.innerHTML = '<ion-icon name="sync-outline" style="animation:spin .8s linear infinite"></ion-icon>'; btn.disabled = true; }
  try {
    const data = await pfWidgetUpload();
    if(data.success) {
      const inp = document.getElementById(ids[slot]);
      if(inp) { inp.value = data.url; inp.dispatchEvent(new Event('input')); }
      toast('✅ Media subida a la nube');
    }
  } catch(e) {
    toast('❌ ' + e.message);
  } finally {
    if(btn) { btn.innerHTML = orig; btn.disabled = false; }
  }
}

// ── EDITAR VIDEO: subir miniatura directo a la nube ──
async function pfOpenEditVideoThumbWidget() {
  const btn = document.querySelector('[onclick="pfOpenEditVideoThumbWidget()"]');
  const orig = btn ? btn.innerHTML : '';
  if(btn) { btn.innerHTML = '<ion-icon name="sync-outline" style="animation:spin .8s linear infinite"></ion-icon>'; btn.disabled = true; }
  try {
    const data = await pfWidgetUpload();
    if(data.success) {
      const inp = document.getElementById('pf-edit-vid-thumb');
      if(inp) { inp.value = data.url; inp.dispatchEvent(new Event('input')); }
      toast('✅ Miniatura subida a la nube');
    }
  } catch(e) {
    toast('❌ ' + e.message);
  } finally {
    if(btn) { btn.innerHTML = orig; btn.disabled = false; }
  }
}
async function pfSaveBio() {
  const bio = document.getElementById('pf-input-bio').value.trim();
  if(bio.length > 200) { toast('⚠️ Máximo 200 caracteres'); return; }
  try {
    const _bioToken = LS.get('token');
    const res = await fetch(`${PF_API}/usuarios/update-bio`,{
      method:'PUT',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${_bioToken}`},
      body: JSON.stringify({ bio })
    });
    if(res.ok) {
      toast('✅ Bio actualizada');
      pfInvalidarPerfil();
      pfMostrarBio(bio);
      pfCloseSettings();
    } else toast('❌ Error al actualizar bio');
  } catch(e) { toast('❌ Error de conexión'); }
}

// ── Category info modal ──
function pfOpenCatInfo() {
  document.getElementById('pf-catModal').classList.add('show');
  document.body.style.overflow='hidden';
}
function pfCloseCatInfo() {
  document.getElementById('pf-catModal').classList.remove('show');
  document.body.style.overflow='';
}

// ── Tooltips ──
function pfToggleTooltip(id) {
  document.querySelectorAll('.pf-tooltip').forEach(t => { if(t.id!==id) t.classList.remove('active'); });
  document.getElementById(id)?.classList.toggle('active');
}
function pfCloseTooltip(id) {
  document.getElementById(id)?.classList.remove('active');
}

// ── Logout ──
// Borra la sesión de este navegador (la usan «Cerrar sesión» y «No acepto» del banner legal)
function ugCerrarSesionLocal() {
  ['user_admin','token','RefreshToken','user_avatar','user_verified','user_rol',
   'upgames_items_cache','upgames_users_cache'].forEach(k => LS.remove(k));
  // Limpiar los datos de la cuenta en este navegador (se conservan las preferencias del dispositivo)
  try { const keep = ['ug_vid', 'ug_modo', 'ug_mus_off', 'ug_mus_vol', 'ug_mus_ult', 'upgames_terms_v', 'ug_legal_inv'], g = {};
    // Solo se conserva la fecha de campaña vigente, con clave seudonimizada; nunca sesión ni datos financieros.
    const ahora = Date.now();
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (/^lve_campana_v2_[a-f0-9]{64}$/.test(k || '')) {
        const t = Number(localStorage.getItem(k));
        if (t > 0 && t <= ahora && ahora - t < 7 * 864e5) keep.push(k);
      }
    }
    keep.forEach(k => { const v = localStorage.getItem(k); if (v !== null) g[k] = v; }); localStorage.clear(); Object.entries(g).forEach(([k, v]) => localStorage.setItem(k, v)); } catch(_) {}
  // Lo de la cuenta que vive en esta pestaña y en la caché del service worker tampoco pasa a la siguiente sesión
  try { ['ug_gustos_srv', 'ug_mg_ok'].forEach(k => sessionStorage.removeItem(k)); navigator.serviceWorker?.controller?.postMessage({ type: 'LIMPIAR_API' }); } catch(_) {}
}
async function pfLogout() {
  const ok = await customConfirm({
    icon: '👋',
    title: '¿Cerrar sesión?',
    msg: 'Tu sesión local se eliminará. Podrás volver a iniciar sesión en cualquier momento.',
    okText: 'Cerrar sesión',
    okDanger: true
  });
  if(!ok) return;
  // Sesión de cookie (Shield H01): primero se revoca en el servidor; si no se puede, no se finge el cierre
  if (window.UG_SESION && !(await window.UG_SESION.cerrar(API_URL, LS.get('token')))) { toast('No se pudo cerrar la sesión en el servidor. Reintenta.'); return; }
  ugCerrarSesionLocal();
  toast('👋 Sesión cerrada');
  // replace() elimina biblioteca.html del historial — el botón "atrás" no puede regresar
  setTimeout(()=>{ location.replace('../login.html'); }, 800);
}
// Shield: revoca en el servidor todas las sesiones de la cuenta (otros navegadores, apps y un token robado)
async function pfLogoutTodos() {
  const ok = await customConfirm({ icon: '🔒', title: '¿Cerrar sesión en todos los dispositivos?', msg: 'Se cerrará tu sesión aquí y en cualquier otro navegador o app. Tendrás que volver a entrar.', okText: 'Cerrar en todos', okDanger: true });
  if(!ok) return;
  try {
    const r = await fetch(`${API_URL}/auth/logout-all`, { method: 'POST', headers: { 'Authorization': `Bearer ${LS.get('token')}` } });
    if (!r.ok) throw new Error();
  } catch(_) { toast('No se pudo cerrar la sesión en el servidor. Reintenta.'); return; }
  ugCerrarSesionLocal();
  toast('🔒 Sesión cerrada en todos los dispositivos');
  setTimeout(()=>{ location.replace('../login.html'); }, 800);
}

// Close modals on overlay click
['pf-settingsModal','pf-editModal','pf-catModal'].forEach(id => {
  document.getElementById(id)?.addEventListener('click', function(e) {
    if(e.target===this) {
      this.classList.remove('show');
      document.body.style.overflow='';
    }
  });
});
// Escape closes pf modals
document.addEventListener('keydown', e => {
  if(e.key==='Escape') {
    pfCloseSettings(); pfCloseEditModal(); pfCloseCatInfo();
    document.querySelectorAll('.pf-tooltip').forEach(t=>t.classList.remove('active'));
  }
});

// ── ACEPTACIÓN LEGAL · banner «Antes de continuar» ───────────────────────────
// La landing (/) presenta Lurveta; aquí solo se pide aceptar los Términos y la Privacidad.
//   · Invitado: la primera vez (y con cada versión nueva). Se recuerda en este navegador.
//   · Con cuenta: después de CADA inicio de sesión, aunque haya aceptado como invitado.
//     La constancia (cuenta, sesión, versión y fecha) queda en el servidor: /legal/aceptacion.
//   · Recargar, cambiar de pestaña o navegar en la misma sesión no lo vuelve a mostrar.
//   · Solo cuenta «Aceptar y continuar», habilitado al llegar al final del resumen.
//     Hacer scroll, navegar o tocar fuera no acepta nada. «No acepto» lleva a la landing
//     (y cierra la sesión si la hay).
(function ugAceptacionLegal() {
  // Súbela al publicar una versión nueva de los Términos o de la Privacidad (igual que modulos/versionLegal.js)
  const TERMINOS_VERSION = 'T9.3-P4.8';
  const [, VT, VP] = /^T([\d.]+)-P([\d.]+)$/.exec(TERMINOS_VERSION);
  const K_INV = 'ug_legal_inv', K_SES = 'ug_legal_ses';
  const LANDING = '/';
  window.ugAbrirBienvenida = () => { location.href = LANDING; };   // «Descubre Lurveta» (guía) abre la landing
  window.UG_LEGAL_ABIERTO = false;
  if (/bot|crawl|spider|slurp|lighthouse|headless|preview/i.test(navigator.userAgent || '')) return;

  const tpl = document.getElementById('ug-legal-tpl');
  if (!tpl) return;

  // Huella de la sesión: SHA-256 del token (la misma que guarda el servidor). Nunca se guarda el token.
  async function huella(token) {
    try {
      const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
      return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (_) {   // sin crypto.subtle (http): huella local FNV-1a, solo para no repetir el banner en este navegador
      let h = 0x811c9dc5; for (let i = 0; i < token.length; i++) { h ^= token.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
      return 'f' + h.toString(16) + token.length;
    }
  }
  const sesion = () => { const token = LS.get('token'), usuario = LS.get('user_admin'); return token && usuario ? { token, usuario } : null; };
  const marcaInvitado = () => LS.getJSON(K_INV)?.v === TERMINOS_VERSION;
  const marcaSesion = (s, h) => { const m = LS.getJSON(K_SES); return !!m && m.v === TERMINOS_VERSION && m.u === s.usuario && m.s === h; };
  const api = (s, opts = {}) => fetch(`${API_URL}/legal/aceptacion`, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.token}`, ...(opts.headers || {}) } });

  async function decidir() {
    const s = sesion();
    if (!s) { if (!marcaInvitado()) mostrar(null, ''); return; }
    const h = await huella(s.token);
    if (marcaSesion(s, h)) return;
    // Sin marca en este navegador (datos borrados, otra pestaña…): el servidor sabe si esta sesión ya aceptó
    try {
      const r = await api(s), d = await r.json().catch(() => ({}));
      if (r.ok && d.enSesion && d.version === TERMINOS_VERSION) { LS.setJSON(K_SES, { v: TERMINOS_VERSION, u: s.usuario, s: h, f: d.fecha }); return; }
    } catch (_) {}
    if (sesion()?.token === s.token) mostrar(s, h);
  }

  function mostrar(s, h) {
    if (document.getElementById('ug-legal')) return;
    document.body.appendChild(tpl.content.cloneNode(true));
    const raiz = document.getElementById('ug-legal');
    const caja = raiz.querySelector('.ugl'), cuerpo = raiz.querySelector('.ugl-cuerpo');
    const barra = raiz.querySelector('.ugl-prog'), relleno = barra.querySelector('i');
    const estado = raiz.querySelector('.ugl-estado'), si = raiz.querySelector('.ugl-si'), no = raiz.querySelector('.ugl-no');
    raiz.querySelector('[data-ugl="vt"]').textContent = 'v' + VT;
    raiz.querySelector('[data-ugl="vp"]').textContent = 'v' + VP;
    const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const previo = document.activeElement;
    let listo = false, ocupado = false, cerrado = false;

    // El resto de la página queda inactiva (sin tapar la pantalla): ni el teclado ni los toques la alcanzan
    const inertes = [...document.body.children].filter(el => el !== raiz && !el.inert && !/^(SCRIPT|TEMPLATE|STYLE|LINK)$/.test(el.tagName));
    inertes.forEach(el => { el.inert = true; });
    document.documentElement.classList.add('ugl-abierto');
    window.UG_LEGAL_ABIERTO = true;

    const avisar = (txt, tipo = '') => { estado.textContent = txt; estado.className = 'ugl-estado' + (tipo ? ' ' + tipo : ''); };
    avisar('Desliza hasta el final del resumen para aceptar.');
    function medir() {
      const max = cuerpo.scrollHeight - cuerpo.clientHeight;
      const pct = max <= 4 ? 1 : Math.min(1, Math.max(0, cuerpo.scrollTop / max));
      relleno.style.transform = `scaleX(${pct})`;
      barra.setAttribute('aria-valuenow', String(Math.round(pct * 100)));
      // Todo visible sin desplazar (pantallas grandes) o llegó al final: se habilita y ya no se vuelve a bloquear
      if (!listo && (max <= 4 || max - cuerpo.scrollTop <= 6)) {
        listo = true;
        si.setAttribute('aria-disabled', 'false');
        cuerpo.classList.add('fin');
        avisar('Listo. Ya puedes aceptar.', 'listo');
      }
    }
    cuerpo.addEventListener('scroll', medir, { passive: true });
    const ro = 'ResizeObserver' in window ? new ResizeObserver(medir) : null;
    if (ro) { ro.observe(cuerpo); ro.observe(raiz.querySelector('.ugl-secs')); } else addEventListener('resize', medir);

    function cerrar(alTerminar) {
      if (cerrado) return; cerrado = true;
      ro?.disconnect(); removeEventListener('resize', medir); removeEventListener('storage', otraPestana); document.removeEventListener('keydown', teclado, true);
      inertes.forEach(el => { el.inert = false; });
      document.documentElement.classList.remove('ugl-abierto');
      window.UG_LEGAL_ABIERTO = false;
      raiz.classList.add('sale');
      setTimeout(() => { raiz.remove(); alTerminar && alTerminar(); }, reducido ? 0 : 280);
      try { if (previo && previo.focus && document.contains(previo)) previo.focus({ preventScroll: true }); } catch (_) {}
    }
    const llamar = () => { if (reducido) return; caja.classList.remove('llama'); void caja.offsetWidth; caja.classList.add('llama'); };

    async function aceptar() {
      if (ocupado) return;
      if (!listo) { llamar(); cuerpo.focus({ preventScroll: true }); cuerpo.scrollBy({ top: cuerpo.clientHeight * .8, behavior: reducido ? 'auto' : 'smooth' }); avisar('Primero lee el resumen hasta el final.'); return; }
      const fecha = new Date().toISOString();
      if (!s) {
        LS.setJSON(K_INV, { v: TERMINOS_VERSION, f: fecha });
      } else {
        if (sesion()?.token !== s.token) { location.reload(); return; }   // la sesión cambió en otra pestaña
        ocupado = true; si.setAttribute('aria-busy', 'true'); avisar('Registrando tu aceptación…');
        try {
          const r = await api(s, { method: 'POST', body: JSON.stringify({ version: TERMINOS_VERSION, acepto: true }) });
          const d = await r.json().catch(() => ({}));
          if (!r.ok || !d.success) {
            ocupado = false; si.removeAttribute('aria-busy');
            if (d.code === 'VERSION_DESACTUALIZADA') { avisar('Los documentos se actualizaron. Recargando…', 'error'); setTimeout(() => location.reload(), 1200); return; }
            avisar(d.error || 'No pudimos registrar tu aceptación. Reintenta.', 'error'); return;
          }
          LS.setJSON(K_SES, { v: TERMINOS_VERSION, u: s.usuario, s: h, f: d.fecha || fecha });
        } catch (_) {
          ocupado = false; si.removeAttribute('aria-busy');
          avisar('Sin conexión. Conéctate y vuelve a tocar «Aceptar y continuar».', 'error'); return;
        }
      }
      LS.set('upgames_terms_v', TERMINOS_VERSION);   // compatibilidad: la guía de inicio lo usa como «ya pasó la bienvenida»
      cerrar(() => window.dispatchEvent(new CustomEvent('ug:legal-aceptado', { detail: { version: TERMINOS_VERSION, cuenta: !!s } })));
    }
    function rechazar() {
      if (ocupado) return;
      ocupado = true;   // se va de la biblioteca: el banner se queda hasta que cargue la landing
      if (s && typeof ugCerrarSesionLocal === 'function') ugCerrarSesionLocal();
      location.replace(LANDING);
    }
    si.addEventListener('click', aceptar);
    no.addEventListener('click', rechazar);
    raiz.querySelector('.ugl-velo').addEventListener('click', () => { llamar(); avisar(listo ? 'Elige «Aceptar y continuar» o «No acepto».' : 'Desliza hasta el final del resumen para aceptar.', listo ? 'listo' : ''); });

    // Teclado: el foco no sale del banner; Escape no cierra (cerrar no es aceptar)
    function teclado(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); llamar(); avisar('Para continuar elige «Aceptar y continuar» o «No acepto».'); return; }
      if (e.key !== 'Tab') return;
      const f = [...caja.querySelectorAll('a[href],button,[tabindex="0"]')].filter(el => el.offsetParent !== null);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    }
    document.addEventListener('keydown', teclado, true);

    // Aceptó en otra pestaña con la misma sesión: este banner sobra
    function otraPestana(e) {
      if (e.key !== K_SES && e.key !== K_INV) return;
      if (s ? marcaSesion(s, h) : marcaInvitado()) cerrar();
    }
    addEventListener('storage', otraPestana);

    requestAnimationFrame(() => {
      raiz.classList.add('on');
      medir();
      cuerpo.focus({ preventScroll: true });
    });
  }

  // Después de la pantalla de carga (se cierra sola en ~0,5 s), para no aparecer encima de ella
  const iniciar = () => {
    const t0 = Date.now();
    (function esperar() {
      const pl = document.getElementById('preloader');
      if (!pl || pl.classList.contains('hide') || Date.now() - t0 > 4000) setTimeout(() => decidir().catch(() => {}), 250);
      else setTimeout(esperar, 100);
    })();
  };
  if (window.UG_INTRO_ACTIVA) addEventListener('ug:intro-fin', iniciar, { once: true }); else iniciar();
})();
// ── NEXA · IA de Lurveta (nativa) ────────────────────────
// El nombre público es Nexa; los identificadores (nx*, /nexus/*, nx_hist_inv) se conservan.
// Nexa vive en el backend de Lurveta (/nexus/*): misma base de datos y
// servidor. Aquí solo está el chat: mensajes, tarjetas tocables y botones.
let nxOpen=false, nxExpanded=false;
const NX = { cargado:false, enviando:false, msgs:[], ayuda:null };   // msgs: [{rol, texto, items, acciones}] · ayuda: por dónde va la respuesta de ayuda (sin lo que se escribió)
const nxZona = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) { return ''; } };
// Tarjetas de bienvenida: cada una empieza una conversación real («duda» deja escribir la pregunta)
const NX_INICIOS = [
  ['Explorar', 'Lurveta', '¿Qué puedo hacer en Lurveta? Muéstrame por dónde empezar.', '<path d="M12 3l9 4.5-9 4.5-9-4.5z"/><path d="M3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5"/>'],
  ['Resolver', 'una duda', '', '<path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M9.8 8.6a2.3 2.3 0 1 1 3.3 2.1c-.7.4-1.1.8-1.1 1.6M12 14.6v.1"/>'],
  ['Aprender', 'algo nuevo', 'Quiero aprender algo nuevo. ¿Qué me recomiendas?', '<path d="M12 6.5C10.3 5.2 7.5 4.6 3.5 5v13c4-.4 6.8.2 8.5 1.5 1.7-1.3 4.5-1.9 8.5-1.5V5c-4-.4-6.8.2-8.5 1.5zM12 6.5v13"/>'],
];
const nxToken = () => { const t = LS.get('token'); return t && t !== 'null' && t.length > 20 ? t : ''; };
// Aislamiento por sesión. Cada operación asíncrona (historial, borrado, envío, cuota) nace ligada a la sesión que la
// inició: { epoca, token }. Sus peticiones llevan ESE token (nunca el que haya en ese momento), se cancelan si la
// cuenta cambia y, al volver, no tocan el estado si la sesión ya es otra. Así nada iniciado en una cuenta puede leer,
// mostrar ni borrar datos de otra.
let _nxSesion = null, _nxEpoca = 0, _nxCorte = new AbortController();
function nxAislar() {
  const t = nxToken();
  if (_nxSesion !== null && t !== _nxSesion) {
    _nxEpoca++; _nxCorte.abort(); _nxCorte = new AbortController();   // cancela lo que siga en vuelo de la sesión anterior
    _nxCarga = null; NX.msgs = []; NX.ayuda = null; NX.cargado = false; NX.enviando = false; NX.borrando = false;
    // nada de la cuenta anterior queda a la vista: borrador, cuota, botones bloqueados y aviso de respuesta
    const q = id => document.getElementById(id);
    q('nxSend')?.removeAttribute('disabled'); q('nxNuevo')?.removeAttribute('disabled');
    if (q('nxInput')) { q('nxInput').value = ''; q('nxInput').style.height = ''; }
    if (q('nxCuota')) { q('nxCuota').hidden = true; q('nxCuota').innerHTML = ''; }
    if (typeof _clearNxFabBadge === 'function') _clearNxFabBadge();
  }
  _nxSesion = t;
  return _nxEpoca;
}
const nxSesion = () => ({ epoca: nxAislar(), token: nxToken() });
const nxViva = s => nxAislar() === s.epoca && nxToken() === s.token;
/** Petición de Nexa ligada a la sesión `s`. Lanza si la sesión ya cambió, antes de enviar o al recibir la respuesta. */
async function nxFetch(s, ruta, ms, opts = {}) {
  if (!nxViva(s)) throw new Error('nx-sesion');
  const corte = _nxCorte, ctl = new AbortController(), tid = setTimeout(() => ctl.abort(), ms), cortar = () => ctl.abort();
  corte.signal.addEventListener('abort', cortar);
  const headers = { 'Content-Type':'application/json' }; if (s.token) headers.Authorization = `Bearer ${s.token}`;
  try {
    const r = await fetch(`${API_URL}${ruta}`, { ...opts, headers, signal: ctl.signal });
    if (!nxViva(s)) throw new Error('nx-sesion');
    return r;
  } finally { clearTimeout(tid); corte.signal.removeEventListener('abort', cortar); }
}

// Para llamadas sueltas de otros módulos (eventos, perfil de gustos): el token del momento
const nxHeaders = () => { const h = { 'Content-Type':'application/json' }; const t = nxToken(); if (t) h.Authorization = `Bearer ${t}`; return h; };

const nxEsModal = () => innerWidth < 900 || nxExpanded;
const nxMarcarModal = () => document.getElementById('nxPanel')?.setAttribute('aria-modal', nxEsModal());
let _nxFoco = null, _nxScroll = 0;   // foco y desplazamiento de la biblioteca al abrir: se restauran al cerrar   // quién tenía el foco al abrir: lo recupera al cerrar
function nxToggle() {
  if (nxOpen) return nxClose();
  if (!ugPedirSesion('usar Nexa')) return;
  nxAislar();
  nxOpen = true; _nxFoco = document.activeElement; _nxScroll = scrollY;
  nxCargarCuota();
  const panel = document.getElementById('nxPanel');
  panel.classList.add('open'); nxMarcarModal();
  document.body.style.overflow = innerWidth < 900 ? 'hidden' : '';   // en escritorio es una ventana flotante
  document.body.classList.add('nx-open');
  _clearNxFabBadge(); nxCargar();
  setTimeout(() => { if (nxOpen) (matchMedia('(pointer:coarse)').matches ? panel.querySelector('.nx-ibtn-x') : document.getElementById('nxInput'))?.focus({ preventScroll:true }); }, 300);
}
function nxClose() {
  if (!nxOpen) return;
  nxOpen=false;
  const panel = document.getElementById('nxPanel'), dentro = panel.contains(document.activeElement) || document.activeElement === document.body;   // en móvil el campo suelta el foco al enviar (teclado): body también cuenta
  panel.classList.remove('open');
  document.body.style.overflow = '';
  document.body.classList.remove('nx-open');
  if (Math.abs(scrollY - _nxScroll) > 1) scrollTo({ top: _nxScroll, behavior: 'instant' });   // la biblioteca queda donde estaba
  const f = _nxFoco;
  if (dentro && f?.isConnected) {
    f.focus({ preventScroll:true });
    // En móvil la barra reaparece con transición: en su primer instante aún no admite foco.
    if (document.activeElement !== f) setTimeout(() => { const a = document.activeElement; if (!nxOpen && (!a || a === document.body || panel.contains(a))) f.focus({ preventScroll:true }); }, 60);
  }
  _nxFoco = null;
}
function nxExpand() {
  nxExpanded=!nxExpanded;
  document.getElementById('nxPanel').classList.toggle('expanded',nxExpanded); nxMarcarModal();
  const ico=document.getElementById('nxExpBtn');
  ico.title = nxExpanded ? 'Reducir' : 'Expandir'; ico.setAttribute('aria-label', ico.title); ico.setAttribute('aria-pressed', nxExpanded);
  ico.innerHTML = nxExpanded
    ? '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M6 2v4H2M10 2v4h4M10 14v-4h4M6 14v-4H2"/></svg>'
    : '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/></svg>';
}

// Historial: con sesión vive en el servidor (cualquier dispositivo); invitado, en este navegador
// La carga es una sola promesa: enviar y «Nuevo chat» la esperan, así una respuesta tardía no pisa mensajes nuevos.
let _nxCarga = null;
function nxCargar() {
  const s = nxSesion();
  return _nxCarga ||= (async () => {
    let ok = true;
    if (s.token) {
      try {
        const r = await nxFetch(s, '/nexus/historial', 8000);
        if (!r.ok) throw new Error('historial');
        const hist = ((await r.json()).historial || []).slice(-24).map(m => m.rol === 'assistant' && m.texto ? { ...m, texto: m.texto.replace(/\bNEXUS\b|\bNexus\b/g, 'Nexa') } : m);   // respuestas guardadas antes del cambio de nombre
        if (!nxViva(s)) return;   // llegó tarde: ya es otra sesión
        NX.msgs = [...hist, ...(NX.enviando ? NX.msgs.slice(-1) : [])];   // el servidor manda; solo se conserva el mensaje que se está enviando
      } catch (_) { ok = false; }
    } else NX.msgs = LS.getJSON('nx_hist_inv', []).slice(-20);
    if (!nxViva(s)) return;   // ni el estado de carga ni el reintento de una sesión anterior tocan la actual
    NX.cargado = true;
    if (!ok) _nxCarga = null;   // falló la primera petición: la próxima apertura o envío lo reintenta
    nxPintar(NX.enviando);
  })();
}
function nxGuardarLocal() { if (!nxToken()) LS.setJSON('nx_hist_inv', NX.msgs.filter(m => !m.ayuda).slice(-20).map(m => ({ rol:m.rol, texto:m.texto, items:m.items||[], acciones:m.acciones||[] }))); }

async function nxNuevaConversacion() {
  const s = nxSesion();
  if (NX.enviando || NX.borrando) return;
  if (s.token) {
    const btn = document.getElementById('nxNuevo');
    NX.borrando = true; if (btn) btn.disabled = true;
    try {
      await nxCargar();
      // Si la cuenta cambió mientras se esperaba el historial, nxFetch no llega a enviar el DELETE (y si lo enviara,
      // llevaría el token de quien lo pidió, no el de la cuenta nueva).
      const r = await nxFetch(s, '/nexus/historial', 8000, { method:'DELETE' });
      if (!r.ok) throw new Error('historial');
    } catch (_) { if (nxViva(s)) toast('No se pudo empezar un chat nuevo. Inténtalo otra vez.'); return; }   // la conversación sigue como estaba
    finally { if (nxViva(s)) { NX.borrando = false; if (btn) btn.disabled = false; } }   // el estado de otra sesión no se toca
    if (!nxViva(s)) return;
    _nxCarga = Promise.resolve();   // historial vacío confirmado por el servidor: no hace falta volver a pedirlo
  }
  if (!nxViva(s)) return;
  NX.msgs = []; NX.ayuda = null; nxGuardarLocal();
  nxPintar();
}

// Texto de Nexa → HTML seguro (negritas, listas y saltos de línea)
function nxFormato(t) {
  const lineas = escH(t).split('\n');
  let html = '', enLista = false;
  for (const l of lineas) {
    const m = l.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)$/);
    if (m) { if (!enLista) { html += '<ul>'; enLista = true; } html += `<li>${m[1]}</li>`; continue; }
    if (enLista) { html += '</ul>'; enLista = false; }
    html += l.trim() ? `<p>${l}</p>` : '';
  }
  if (enLista) html += '</ul>';
  return html.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<i>$2</i>');
}
function nxTarjetas(items) {
  if (!items?.length) return '';
  return `<div class="nx-cards">${items.map(it => {
    const img = it.imagen && !UG_VIDEO_RE.test(it.imagen) ? cldOpt(it.imagen, 'c_fill,g_auto,w_320,h_180,q_auto,f_auto') : '';
    return `<button type="button" class="nx-card" data-nx-item="${escH(it.id)}">
      <span class="nx-card-img">${img ? `<img src="${escH(img)}" alt="" loading="lazy" onerror="this.remove()">` : '<ion-icon name="cube-outline"></ion-icon>'}${it.partes > 1 ? `<span class="nx-card-pts">${escH(it.partes)} partes</span>` : ''}</span>
      <span class="nx-card-t">${escH(it.titulo)}</span>
      <span class="nx-card-m">${escH(catLabel(it.categoria))} · ${escH(it.descargas || 0)} ↓${it.autor ? ` · @${escH(it.autor)}` : ''}</span>
    </button>`; }).join('')}</div>`;
}
function nxBotones(acciones) {
  if (!acciones?.length) return '';
  return `<div class="nx-acts">${acciones.map((a, i) => `<button type="button" class="nx-act" data-nx-act="${i}">${escH(a.etiqueta || a.valor)} <ion-icon name="arrow-forward"></ion-icon></button>`).join('')}</div>`;
}
function nxPintar(pensando = false) {
  const box = document.getElementById('nxMsgs');
  if (!box) return;
  let hola = box.querySelector('.nx-hola:not(.nx-sale)');
  if (!NX.msgs.length && !pensando) {
    if (hola) return;   // la bienvenida ya está pintada: no se recrea (sin parpadeo ni reinicio del núcleo)
    box.innerHTML = `<div class="nx-hola">
      <div class="nx-core" aria-hidden="true"><picture><source srcset="/public/nexa/nucleo.avif" type="image/avif"><source srcset="/public/nexa/nucleo.webp" type="image/webp"><img src="/public/nexa/nucleo.jpg" width="880" height="684" alt="" decoding="async"></picture></div>
      <h3>Más allá de una<br>respuesta<em>.</em></h3>
      <p>¿Qué quieres explorar hoy?</p>
      <div class="nx-sugs">${NX_INICIOS.map(([a, b, q, ic]) => `<button type="button" class="nx-sug" data-nx-sug="${escH(q)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ic}</svg><span>${a}<br>${b}</span></button>`).join('')}</div>
    </div>`;
    box.scrollTop = 0;
    return;
  }
  let html = '';
  html += NX.msgs.map((m, i) => m.rol === 'user'
    ? `<div class="nx-msg nx-yo"><div class="nx-bub">${escH(m.texto).replace(/\n/g, '<br>')}</div></div>`
    : m.upsell ? `<div class="nx-msg nx-ia" data-nx-i="${i}"><div class="nx-bub">${escH(m.texto)}<div class="nx-upsell"><div class="nx-upsell-acc"><button type="button" class="uc" onclick="nxDesbloquear(this)">${m.code === 'IA_SIN_LURS' ? '🪙 Recargar Lurs' : '🪙 Seguir con Lurs'}</button><button type="button" class="pr" onclick="nxIrPremium()">⭐ Premium: 50 cada 3 horas</button></div><div class="nx-upsell-pago"></div></div></div></div>`
    : `<div class="nx-msg nx-ia${m.error ? ' nx-err' : ''}" data-nx-i="${i}"><div class="nx-bub">${nxFormato(m.texto)}</div>${m.limitada ? '<p class="nx-nota">La IA está con disponibilidad limitada: esta es una respuesta básica.</p>' : ''}${nxTarjetas(m.items)}${nxBotones(m.acciones)}</div>`).join('');
  if (pensando) html += '<div class="nx-msg nx-ia"><div class="nx-bub nx-typing"><i></i><i></i><i></i></div></div>';
  box.innerHTML = html;
  // Primer mensaje: la bienvenida se contrae y se desvanece sobre la conversación (solo transform/opacity)
  // (va en .nx-body, fuera de la lista: si la respuesta llega enseguida, repintar no corta la salida)
  // un historial largo se muestra ya en su último mensaje: recorrerlo con desplazamiento suave tardaba segundos
  const alFinal = () => box.scrollTo({ top: box.scrollHeight, behavior: box.scrollHeight - box.scrollTop > box.clientHeight * 3 ? 'instant' : 'auto' });
  // al retirarse la bienvenida cambia el alto disponible: se vuelve a llevar al último mensaje
  if (hola) { hola.classList.add('nx-sale'); box.parentElement.append(hola); setTimeout(() => { hola.remove(); alFinal(); }, 520); }
  alFinal();
}

function nxContexto() {
  return {
    pestana: currentTab || 'main',
    categoria: activeCategory || null,
    busqueda: document.getElementById('buscador')?.value?.trim() || null,
    itemId: document.getElementById('detail-sheet')?.classList.contains('open') ? (_viewItemId || null) : null,
  };
}

async function nxEnviar(texto, extra) {
  texto = String(texto || '').trim().slice(0, 1500);
  const s = nxSesion();
  if (!texto || NX.enviando || NX.borrando) return false;   // false: no se aceptó; quien llama conserva el texto escrito
  NX.enviando = true;
  const carga = nxCargar();   // invitado: ya quedó cargado; con sesión se espera antes de pedir la respuesta
  window.dispatchEvent(new CustomEvent('ug:guia', { detail: 'nexus' }));
  const historialInv = s.token ? undefined : NX.msgs.filter(m => !m.error && !m.ayuda).slice(-10).map(m => ({ rol:m.rol, texto:m.texto }));
  const mio = { rol:'user', texto };
  NX.msgs.push(mio);
  nxPintar(true);
  const input = document.getElementById('nxInput'), send = document.getElementById('nxSend');
  if (send) send.disabled = true;
  try {
    await carga;
    if (!nxViva(s)) return true;
    const r = await nxFetch(s, '/nexus/chat', 40000, { method:'POST', body: JSON.stringify({ mensaje:texto, historial:historialInv, contexto:{ ...nxContexto(), ...(extra || {}) }, ayuda:{ estado:NX.ayuda, zona:nxZona(), tarjeta:true } }) });
    const d = await r.json().catch(() => ({}));
    if (!nxViva(s)) return true;   // respuesta de una sesión anterior: no se muestra en esta cuenta
    if (d.cuota) nxPintarCuota(d.cuota);
    // Sin cupo: se ofrece seguir con Lurs (IA_LIMITE) o recargar si ya los usa y no le alcanzan (IA_SIN_LURS). El texto queda guardado para reenviarlo
    if (r.status === 402 && (d.code === 'IA_LIMITE' || d.code === 'IA_SIN_LURS')) { NX.msgs.pop(); NX.msgs.push({ rol:'assistant', upsell:true, texto:d.error, code:d.code, pendiente:texto }); return; }
    if (!r.ok || !d.ok) throw new Error(d.error || 'Nexa no pudo responder ahora.');
    if (d.ayuda?.tarjeta && window.LurvetaApoyo) { NX.msgs = NX.msgs.filter(m => m !== mio && !m.ayuda); NX.ayuda = null; nxApoyo(s, d); return true; }   // la respuesta de ayuda sale en su tarjeta; aquí no queda nada de lo que escribió
    NX.ayuda = d.ayuda?.estado || null; if (d.ayuda) mio.ayuda = true;   // no se guarda en este navegador
    NX.msgs.push({ rol:'assistant', texto:d.texto, items:d.items || [], acciones:d.acciones || [], limitada: !!d.limitada, ...(d.ayuda ? { ayuda:true } : {}) });
  } catch (e) {
    if (nxViva(s)) NX.msgs.push({ rol:'assistant', error:true, texto: e.name === 'AbortError' ? 'Tardé demasiado en responder. Inténtalo otra vez.' : (e.message || 'Sin conexión. Inténtalo otra vez.') });
  } finally {
    if (nxViva(s)) {   // el final de un envío de otra sesión no desbloquea ni repinta la actual
      NX.enviando = false;
      if (send) send.disabled = false;
      nxGuardarLocal();
      nxPintar();
      if (!nxOpen) _showNxFabBadge();
    }
  }
  return true;
}

/** La tarjeta de apoyo (public/lurveta-apoyo.js), encima del panel. Si después habla de otra cosa, esa respuesta sigue en el chat. */
function nxApoyo(s, respuesta) {
  window.LurvetaApoyo.abrir({
    respuesta,
    enviar: async (mensaje, estado) => { const r = await nxFetch(s, '/nexus/chat', 40000, { method:'POST', body: JSON.stringify({ mensaje, contexto:nxContexto(), ayuda:{ estado, zona:nxZona(), tarjeta:true } }) }); return r.ok ? r.json() : null; },
    alSalir: (d, mensaje) => { if (!d || !nxViva(s)) return; NX.msgs.push({ rol:'user', texto:mensaje }, { rol:'assistant', texto:d.texto, items:d.items || [], acciones:d.acciones || [], limitada: !!d.limitada }); nxGuardarLocal(); nxPintar(); },
  });
}

// ── Cuota de Nexa: mensajes gratis del día, créditos y Premium ──
function nxPintarCuota(c) {
  const el = document.getElementById('nxCuota'); if (!el || !c) return;
  el.hidden = false; el.classList.toggle('prem', !!c.premium);
  // Premium: dos límites (cada 3 horas y por semana); se muestra lo que queda y cuándo se reinicia cada uno
  const hora = d => new Date(d).toLocaleString('es-CO', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const lim = (c.premiumLimites || []).map(l => `${l.quedan}/${l.max} ${l.nombre}, se reinicia ${hora(l.reinicio)}`).join(' · ');
  // «Seguir con Lurs» activo: saldo disponible y cómo pausarlo
  const lurs = c.lurs?.activo ? ` · 🪙 con Lurs (<b>${c.lurs.disponibles}</b>) <button type="button" class="nx-cuota-pausa" onclick="nxPausarLurs()" title="Dejar de usar Lurs cuando se acabe el cupo">Pausar</button>` : '';
  // «Tu uso de Nexa» (el servidor lo manda cuando está encendido): porcentaje y cuándo se renueva cada tope
  if (c.uso) {
    const det = c.uso.limites.map(l => `${l.queda} % ${l.nombre}, se renueva ${hora(l.reinicio)}`).join(' · ');
    el.innerHTML = `<span title="${escH(det)}">${c.premium ? '⭐ ' : ''}<b>Tu uso de Nexa</b> · te queda <b>${c.uso.queda} %</b>${c.creditos ? ` · <b>${c.creditos}</b> extra` : ''}${lurs}</span><small class="nx-cuota-det">${escH(det)}</small>${c.premium ? '' : '<button type="button" onclick="nxIrPremium()">Nexa Premium</button>'}`;
    return;
  }
  el.innerHTML = c.premium ? `<span title="${lim ? escH(lim) : 'Nexa Premium'}">⭐ <b>Nexa Premium</b>${c.premiumLimites ? ` · te quedan <b>${c.premiumQuedan}</b>` : ''}</span>${lim ? `<small class="nx-cuota-det">${escH(lim)}</small>` : ''}${c.premiumQuedan === 0 && c.creditos ? ` · <b>${c.creditos}</b> extra` : ''}${lurs}`
    : `<span><b>${c.restantesHoy}</b> de ${c.gratisDia} mensajes gratis hoy${c.creditos ? ` · <b>${c.creditos}</b> extra` : ''}${lurs}</span><button type="button" onclick="nxIrPremium()">Nexa Premium</button>`;
}
function nxCargarCuota() {
  const s = nxSesion();
  if (!s.token) return;
  nxFetch(s, '/nexus/cuota', 8000).then(r => r.ok ? r.json() : null).then(d => d?.ok && nxViva(s) && nxPintarCuota(d)).catch(() => {});
}
// «Seguir con Lurs»: se activa una vez y se reenvía la pregunta que se quedó sin cupo. Sin Lurs suficientes: a la tienda
async function nxDesbloquear(btn) {
  const caja = btn.closest('.nx-upsell')?.querySelector('.nx-upsell-pago'); if (!caja) return;
  const i = +btn.closest('[data-nx-i]')?.dataset.nxI, m = NX.msgs[i];
  if (m?.code === 'IA_SIN_LURS') { nxClose(); switchTab('economia'); window.ecoSec?.('upcoins'); return; }
  caja.innerHTML = '<div class="eco-spin"><ion-icon name="sync-outline"></ion-icon></div>';
  try {
    const s = nxSesion(), r = await nxFetch(s, '/nexus/lurs', 8000, { method:'POST', body: JSON.stringify({ activo:true }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) throw new Error(d.error);
    if (!nxViva(s)) return;
    if (d.cuota) nxPintarCuota(d.cuota);
    if (m === NX.msgs[i]) NX.msgs.splice(i, 1);
    nxPintar();
    if (m?.pendiente) nxEnviar(m.pendiente);
  } catch (e) { caja.innerHTML = `<p style="font-size:.8rem">${escH(e?.message || 'No se pudo activar. Inténtalo de nuevo.')}</p>`; }
}
// Pausar «Seguir con Lurs» desde la barra de cuota
async function nxPausarLurs() {
  const s = nxSesion();
  try { const r = await nxFetch(s, '/nexus/lurs', 8000, { method:'POST', body: JSON.stringify({ activo:false }) }); const d = await r.json().catch(() => ({})); if (d.cuota && nxViva(s)) nxPintarCuota(d.cuota); } catch (_) {}
}
function nxIrPremium() { nxClose(); switchTab('economia'); setTimeout(() => ecoCargarPlan(true), 300); }

async function nexusAbrirItem(itemId) {
  let item = todosLosItems.find(i => i._id === itemId);
  if (!item) {
    try {
      const r = await fetchTimeout(`${API_URL}/items/${encodeURIComponent(itemId)}`, 8000);
      if (r.ok) item = await r.json();
    } catch(_) {}
  }
  if (!item || !item._id) { toast('No pude abrir ese contenido'); return; }
  nxClose();
  window.openDetail(item);
}
function nxEjecutar(a) {
  if (!a) return;
  nxClose();
  if (a.tipo === 'filtrar_categoria') {
    if (currentTab !== 'main') switchTab('main');
    document.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.dataset.cat === a.valor));
    activeCategory = a.valor;
    const b = document.getElementById('buscador'); if (b) b.value = '';
    filteredItems = todosLosItems.filter(i => i.category === a.valor);
    render(filteredItems);
    nexusTrack('category', { categoria: a.valor });
  } else if (a.tipo === 'ir_a') {
    // Las páginas se resuelven aquí (lista fija): el servidor solo dice el destino, nunca una dirección
    const pagina = { academy: './academy.html', chats: './chats.html', business: './business.html' }[a.valor];
    if (pagina) location.href = pagina + (a.valor === 'academy' && /^[a-z0-9-]{1,60}$/.test(a.curso || '') ? `?c=${a.curso}` : '');
    else if (['main', 'new', 'favs', 'economia', 'profile'].includes(a.valor)) switchTab(a.valor);
  } else if (a.tipo === 'buscar') {
    if (currentTab !== 'main') switchTab('main');
    const b = document.getElementById('buscador');
    if (b) { b.value = a.valor; b.dispatchEvent(new Event('input', { bubbles:true })); }
  }
}

(function nxInitUI() {
  const panel = document.getElementById('nxPanel'), box = document.getElementById('nxMsgs');
  const form = document.getElementById('nxForm'), input = document.getElementById('nxInput');
  if (!panel || !box || !form || !input) return;
  // El texto solo se borra si el envío se aceptó: con una respuesta en curso o un «Nuevo chat» a medias se conserva
  form.addEventListener('submit', e => { e.preventDefault(); if (!input.value.trim() || NX.enviando || NX.borrando) return; const t = input.value; input.value = ''; input.style.height = ''; nxEnviar(t); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  input.addEventListener('input', () => { input.style.height = ''; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; });
  box.addEventListener('click', e => {
    const sug = e.target.closest('[data-nx-sug]'); if (sug) return sug.dataset.nxSug ? void nxEnviar(sug.dataset.nxSug) : (input.placeholder = 'Escribe tu duda…', input.focus());
    const card = e.target.closest('[data-nx-item]'); if (card) return nexusAbrirItem(card.dataset.nxItem);
    const act = e.target.closest('[data-nx-act]');
    if (act) { const m = NX.msgs[+act.closest('[data-nx-i]')?.dataset.nxI]; return nxEjecutar(m?.acciones?.[+act.dataset.nxAct]); }
  });
  // Dictado por voz (solo donde el navegador lo trae: Chrome, Edge, Safari)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = document.getElementById('nxMic');
  if (SR && mic) {
    let rec = null;
    mic.hidden = false;
    const apagar = () => { rec = null; mic.classList.remove('on'); mic.setAttribute('aria-pressed', 'false'); };
    mic.addEventListener('click', () => {
      if (rec) return rec.stop();
      rec = new SR(); rec.lang = 'es-CO'; rec.interimResults = true;
      const base = input.value.trim() ? input.value.replace(/\s*$/, ' ') : '';
      rec.onresult = e => { input.value = base + [...e.results].map(r => r[0].transcript).join(''); input.dispatchEvent(new Event('input')); };
      rec.onend = apagar; rec.onerror = apagar;
      try { rec.start(); mic.classList.add('on'); mic.setAttribute('aria-pressed', 'true'); } catch (_) { apagar(); }
    });
  }
  // En escritorio la barra de navegación sigue visible con Nexa abierto: tocar otra pestaña lo cierra
  document.getElementById('bottom-nav')?.addEventListener('click', e => { if (nxOpen && e.target.closest('.nav-tab') && !e.target.closest('.nav-nexus')) nxClose(); }, true);
  // Otra pestaña cambió de cuenta o cerró sesión: esta deja de mostrar la conversación anterior
  window.addEventListener('storage', e => { if (e.key !== 'token') return; const antes = _nxEpoca; if (nxAislar() !== antes) { nxPintar(); if (nxOpen) nxToken() ? nxCargar() : nxClose(); } });
  // Teclado virtual: el panel termina donde empieza el teclado, así el compositor no queda tapado
  const vv = window.visualViewport;
  if (vv) { const kb = () => panel.style.setProperty('--nx-kb', Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) + 'px'); vv.addEventListener('resize', kb); vv.addEventListener('scroll', kb); }
  // Modal (móvil o expandido): Tab y Mayús+Tab dan la vuelta dentro del panel. La ventana flotante de escritorio no es modal.
  panel.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || !nxOpen || !nxEsModal()) return;
    const f = [...panel.querySelectorAll('button, textarea, a[href], input, [tabindex]')].filter(x => !x.disabled && x.tabIndex >= 0 && x.getClientRects().length);
    if (!f.length) return;
    const fuera = !panel.contains(document.activeElement);
    if (e.shiftKey ? fuera || document.activeElement === f[0] : fuera || document.activeElement === f[f.length - 1]) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  });
  matchMedia('(min-width:900px)').addEventListener('change', nxMarcarModal);
  // Tocar fuera de la hoja (zona oscurecida) la cierra
  panel.addEventListener('click', e => { if (e.target === panel && !nxExpanded && e.clientY < panel.getBoundingClientRect().top) nxClose(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && nxOpen) nxClose(); });
})();

// Abre Nexa y le hace una pregunta en nombre del usuario (botones "Pregúntale a Nexa")
async function nexusPreguntar(texto) {
  if (!ugPedirSesion('preguntarle a Nexa')) return;
  const itemId = document.getElementById('detail-sheet')?.classList.contains('open') ? _viewItemId : null;
  if (typeof closeDetail === 'function' && document.getElementById('detail-sheet')?.classList.contains('open')) { try { closeDetail(); } catch (_) {} }
  if (!nxOpen) nxToggle();
  await nxCargar();
  nxEnviar(texto, itemId ? { itemId } : null);
}
window.nexusPreguntar = nexusPreguntar;

// Punto verde en el botón de Nexa cuando responde con el panel cerrado
let _nxFabBadgeEl = null;
function _showNxFabBadge() {
  const fab = document.querySelector('.nav-nexus') || document.getElementById('nxFab');
  if (!fab || _nxFabBadgeEl) return;
  _nxFabBadgeEl = document.createElement('span');
  _nxFabBadgeEl.className = 'nx-fab-badge';
  fab.style.position = 'relative';
  fab.appendChild(_nxFabBadgeEl);
}
function _clearNxFabBadge() { if (_nxFabBadgeEl) { _nxFabBadgeEl.remove(); _nxFabBadgeEl = null; } }
document.querySelectorAll('.nav-nexus, #nxFab').forEach(b => b.addEventListener('click', _clearNxFabBadge));

// ── TUTORIAL ─────────────────────────────────────────────
// Cada paso puede tener:
//   sel      → selector CSS del elemento a destacar
//   title    → título del tooltip
//   body     → explicación detallada
//   onEnter  → función que se ejecuta al llegar a este paso
//   onExit   → función que se ejecuta al salir de este paso
//   scrollEl → selector del contenedor a hacer scroll (para elementos dentro del sheet)

// Recorrido rápido (opcional, desde Ayuda → "Recorrido de 1 min"). Antes eran 54 pasos que
// arrancaban solos y bloqueaban la pantalla; lo demás se aprende con la Guía de inicio y
// pistas puntuales (upgames-guia.js).
const TUT_STEPS = [
  { sel: '#lv-search-toggle', title: '🔍 Busca lo que quieras', body: 'Escribe el nombre de un juego, mod, app o creador: los resultados aparecen mientras escribes.' },
  { sel: '#lv-search-toggle', title: '🏷️ Filtra por categoría', body: 'Abre el buscador para descubrir juegos, mods, apps, software y videos.' },
  { sel: '.game-tile', title: '📦 Abre una publicación', body: 'Toca una tarjeta para ver su detalle: portada, descripción, comentarios y el botón para <strong>descargar</strong>.' },
  { sel: '#hdr-uc, #lv-services-toggle', title: '🪙 Tus Lurs', body: 'La moneda de Lurveta. Tócala para recargar y úsala en lives, Nexa, Premium y el estilo de tu perfil. Si aún no tienes cuenta, entra desde Perfil.' },
  { sel: '#bottom-nav', title: '🧭 Navegación', body: '<strong>Inicio</strong>, <strong>Videos</strong>, <strong>Nexa</strong> (tu asistente de IA), <strong>Blogs</strong> (publicaciones de la comunidad) y tu <strong>Perfil</strong> (publicar, ajustes, Favoritos, Ganancias y Economía).' },
  { sel: '#tut-fab', title: '❔ Ayuda y guía de inicio', body: 'Aquí tienes tu lista de primeros pasos, guías cortas con buscador y acceso a Nexa y soporte. ¡Listo! 🚀' },
];

let tutIdx=0, tutActive=false, tutLastEl=null;

function startTutorial() {
  tutIdx=0;
  tutActive=true;
  if(nxOpen) nxToggle();
  closeDetail();
  switchTab('main'); // siempre empieza en main
  document.getElementById('btut-lock').classList.add('on');
  document.getElementById('btut-lock').classList.remove('dim');
  document.getElementById('btut-tooltip').style.display='flex';
  document.body.style.overflow='hidden';
  renderTut();
}

function finishTutorial() {
  tutActive=false;
  const lock = document.getElementById('btut-lock');
  lock.classList.remove('on','dim');
  document.getElementById('btut-spotlight').style.display='none';
  document.getElementById('btut-tooltip').style.display='none';
  document.body.style.overflow='';
  clearPulse();
  if(nxOpen) nxToggle();
  closeDetail();
  switchTab('main');
  LS.set('upgames_onboarding_done','1');
}

function renderTut() {
  const s    = TUT_STEPS[tutIdx];
  const lock = document.getElementById('btut-lock');
  const sp   = document.getElementById('btut-spotlight');
  const tip  = document.getElementById('btut-tooltip');

  // Ejecutar onEnter si existe
  if(s.onEnter) s.onEnter();

  // Contenido del tooltip
  document.getElementById('btut-badge').textContent     = `Paso ${tutIdx+1} de ${TUT_STEPS.length}`;
  document.getElementById('btut-title').textContent     = s.title;
  document.getElementById('btut-body').innerHTML        = s.body;
  document.getElementById('btut-next').textContent      = tutIdx === TUT_STEPS.length-1 ? '¡Listo! ✓' : 'Siguiente →';
  document.getElementById('btut-prev').style.visibility = tutIdx === 0 ? 'hidden' : 'visible';

  // Dots (máximo 20 visibles para no desbordar)
  const dotsEl = document.getElementById('btut-dots');
  dotsEl.innerHTML = '';
  const total = TUT_STEPS.length;
  const maxDots = 20;
  if(total <= maxDots) {
    TUT_STEPS.forEach((_,i) => {
      const d = document.createElement('span');
      d.className = 'btut-dot' + (i===tutIdx ? ' on' : '');
      dotsEl.appendChild(d);
    });
  } else {
    // Solo mostrar rango alrededor del actual
    const half = Math.floor(maxDots/2);
    let start = Math.max(0, tutIdx - half);
    let end   = Math.min(total-1, start + maxDots - 1);
    start = Math.max(0, end - maxDots + 1);
    for(let i=start; i<=end; i++){
      const d = document.createElement('span');
      d.className = 'btut-dot' + (i===tutIdx ? ' on' : '');
      dotsEl.appendChild(d);
    }
  }

  clearPulse();
  sp.style.display='none';

  // Delay: si hay onEnter (cambio de tab/sheet) esperamos más
  const delay = s.onEnter ? 900 : 50;

  // Intentar spotlight con reintentos si el elemento no está visible aún
  function trySpot(attempts) {
    if(!tutActive) return;
    const el = s.sel ? document.querySelector(s.sel) : null;
    if(el) {
      const r = el.getBoundingClientRect();
      // Si el elemento no tiene dimensiones aún, reintentamos
      if((r.width === 0 || r.height === 0) && attempts > 0) {
        setTimeout(() => trySpot(attempts-1), 200);
        return;
      }
      lock.classList.remove('dim');
      // Scroll para que sea visible
      try { el.scrollIntoView({behavior:'smooth', block:'center'}); } catch(_){}
      setTimeout(() => {
        if(!tutActive) return;
        const r2 = el.getBoundingClientRect();
        const PAD = 10;
        sp.style.top    = (r2.top    - PAD) + 'px';
        sp.style.left   = (r2.left   - PAD) + 'px';
        sp.style.width  = (r2.width  + PAD*2) + 'px';
        sp.style.height = (r2.height + PAD*2) + 'px';
        sp.style.display = 'block';
        el.classList.add('btut-pulse');
        tutLastEl = el;
        // Tooltip arriba si elemento está en mitad inferior de pantalla
        if(r2.top > window.innerHeight * 0.45) {
          tip.classList.add('at-top');
        } else {
          tip.classList.remove('at-top');
        }
      }, 300);
    } else {
      // Sin selector: fondo oscuro, tooltip centrado abajo
      sp.style.display='none';
      lock.classList.add('dim');
      tip.classList.remove('at-top');
    }
  }

  setTimeout(() => trySpot(5), delay);

  // Animación de entrada del tooltip
  tip.classList.remove('btut-in');
  void tip.offsetWidth;
  tip.classList.add('btut-in');
}

function clearPulse() {
  if(tutLastEl) { tutLastEl.classList.remove('btut-pulse'); tutLastEl=null; }
}

document.getElementById('btut-next').addEventListener('click', () => {
  if(tutIdx < TUT_STEPS.length-1) { tutIdx++; renderTut(); }
  else finishTutorial();
});
document.getElementById('btut-prev').addEventListener('click', () => {
  if(tutIdx > 0) { tutIdx--; renderTut(); }
});
document.getElementById('btut-close').addEventListener('click', finishTutorial);

// ── Enlace directo a Ajustes del perfil: biblioteca.html?ajustes=portada ──
(function abrirPestanaDesdeURL() {
  // Acceso directo de la app instalada: biblioteca.html?tab=perfil
  const t = new URLSearchParams(location.search).get('tab');
  if (t === 'perfil' && LS.get('token')) setTimeout(() => switchTab('profile'), 300);
  if (t === 'videos') document.addEventListener('DOMContentLoaded', () => window.UGVideos?.abrir(), { once: true });
  if (t === 'new') setTimeout(() => switchTab('new'), 300);   // biblioteca.html?tab=new abre NEW
  if (t === 'publicar') setTimeout(() => switchTab('upload'), 600);   // «Publicar mi proyecto» de la portada (pide sesión si no hay)
})();
(function abrirAjustesDesdeURL() {
  const tab = new URLSearchParams(location.search).get('ajustes');
  if (!tab || !/^[a-z]+$/.test(tab) || !LS.get('token')) return;
  const go = () => {
    switchTab('profile');
    setTimeout(() => pfOpenSettings(tab), 400);
    // Limpiar el parámetro para que recargar no vuelva a abrir el modal
    try { history.replaceState(null, '', location.pathname); } catch(_) {}
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(go, 300));
  else setTimeout(go, 300);
})();

// ── INIT ─────────────────────────────────────────────────
window.startBibliotecaTutorial = startTutorial;
if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded', loadContent);
} else { loadContent(); }

// ══════════════════════════════════════════════════════════════════
//  Nexa APRENDE TUS GUSTOS
//  Lo que miras y las categorías que filtras llegan a /nexus/evento (los
//  favoritos, búsquedas y descargas los registra el servidor). Con eso
//  Nexa personaliza sus recomendaciones y el orden del inicio.
// ══════════════════════════════════════════════════════════════════

function nexusTrack(tipo, datos = {}) {
  const t = nxToken();
  if (!t) return; // sin sesión no hay perfil que construir
  fetch(`${API_URL}/nexus/evento`, { method:'POST', headers:nxHeaders(), body: JSON.stringify({ tipo, ...datos }) }).catch(() => {});
}

// Apertura de detalle → vista (solo si se queda más de 3 s mirando)
const _openDetailOriginal = window.openDetail || openDetail;
let _viewItemId = null, _viewTimer = null;
window.openDetail = function(item) {
  _openDetailOriginal(item);
  _viewItemId = item?._id || null;
  clearTimeout(_viewTimer);
  if (_viewItemId) { const id = _viewItemId; _viewTimer = setTimeout(() => { if (_viewItemId === id) {
    nexusTrack('view', { itemId:id });
    // Vista para las estadísticas del creador (1 por persona y día; el servidor ignora al autor)
    const tk = LS.get('token');
    fetch(`${API_URL}/items/${encodeURIComponent(id)}/vista`, { method: 'POST', keepalive: true, headers: tk ? { Authorization: `Bearer ${tk}` } : {} }).catch(() => {});
  } }, 3000); }
};
const _closeDetailOriginal = window.closeDetail || closeDetail;
window.closeDetail = function() {
  _closeDetailOriginal();
  clearTimeout(_viewTimer);
  _viewItemId = null;
};

document.querySelectorAll('.chip').forEach(chip => {
  chip.addEventListener('click', function() {
    const cat = this.dataset.cat;
    if (cat) nexusTrack('category', { categoria: cat });
  });
});

// Reordena el inicio según los gustos aprendidos (los 3 primeros se quedan fijos)
async function nexusCargarPerfil() {
  const s = nxSesion();   // ligado a la sesión: los gustos de una cuenta no reordenan el inicio de otra
  if (!s.token) return;
  try {
    const r = await nxFetch(s, '/nexus/perfil', 8000);
    if (!r.ok) return;
    const perfil = await r.json();
    if (nxViva(s) && perfil?.categorias?.length) nexusAplicarPerfil(perfil);
  } catch(_) {}
}

function nexusAplicarPerfil(perfil) {
  if (!perfil?.categorias?.length || !todosLosItems.length) return;
  const maxCat = perfil.categorias[0].peso || 1, maxTag = perfil.tags?.[0]?.peso || 1;
  const pesoCat = {}, pesoTag = {};
  perfil.categorias.forEach(c => { pesoCat[c.nombre] = (c.peso / maxCat) * 10; });
  (perfil.tags || []).forEach(t => { pesoTag[t.tag] = (t.peso / maxTag) * 5; });
  const recientes = new Set(perfil.recientes || []);
  const TOP_FIJOS = 3;
  const fijos = todosLosItems.slice(0, TOP_FIJOS);
  const resto = todosLosItems.slice(TOP_FIJOS).map(item => ({
    item,
    score: (item.scoreRecomendacion || 0) + (pesoCat[item.category] || 0)
      + (item.tags || []).reduce((acc, t) => acc + (pesoTag[String(t).toLowerCase()] || 0), 0)
      - (recientes.has(item._id) ? 3 : 0),
  })).sort((a, b) => b.score - a.score).map(x => x.item);
  todosLosItems = [...fijos, ...resto];
  const query = document.getElementById('buscador')?.value?.trim() || '';
  if (currentTab === 'main' && !query) {
    filteredItems = activeCategory ? todosLosItems.filter(i => ugEnCat(i)) : todosLosItems.filter(i => i.category !== 'Video');
    render(filteredItems);
  }
}
setTimeout(nexusCargarPerfil, 2000);

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  AUTOPLAY — SIGUIENTE VIDEO (punto 6)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

let _autoplayTimer = null;

/**
 * Obtiene hasta 3 videos relacionados (misma categoría Video, excluyendo el actual)
 */
function getRelatedVideos(currentItem, count=3) {
  return todosLosItems
    .filter(i => i.category === 'Video' && i._id !== currentItem._id)
    .sort((a,b) => (b.likesCount||0) - (a.likesCount||0))
    .slice(0, count);
}

/**
 * Adjunta listener al video MP4 inyectado para disparar autoplay al terminar
 */
function attachAutoplayListener(item) {
  const injVid = document.getElementById('ds-injected-vid');
  if(!injVid) return;
  injVid.addEventListener('ended', () => { triggerAutoplay(item); }, { once: true });
}

/**
 * Muestra el panel de autoplay con countdown de 5s
 */
function triggerAutoplay(currentItem) {
  const sheetMedia = document.querySelector('.sheet-media');
  if(!sheetMedia) return;

  const related = getRelatedVideos(currentItem, 3);
  if(!related.length) return;

  const nextItem = related[0];
  let countdown = 5;

  // Crear panel
  const panel = document.createElement('div');
  panel.id = 'autoplay-panel';
  panel.innerHTML = `
    <div class="autoplay-label">A CONTINUACIÓN</div>
    <div class="autoplay-next-title">${escH(nextItem.title)}</div>
    <div class="autoplay-related">
      ${related.map((v,i) => {
        const thumb = v.image || window.UG_PH;
        return `<div class="autoplay-rel-thumb" data-id="${v._id}">
          <img src="${escH(thumb)}" alt="${escH(v.title)}" onerror="this.onerror=null;this.src=window.UG_PH">
          <span>${escH(v.title)}</span>
        </div>`;
      }).join('')}
    </div>
    <div class="autoplay-countdown" id="ap-countdown">${countdown}</div>
    <div class="autoplay-actions">
      <button class="autoplay-btn autoplay-btn--play" id="ap-btn-play">▶ Ver ahora</button>
      <button class="autoplay-btn autoplay-btn--cancel" id="ap-btn-cancel">Cancelar</button>
    </div>
  `;
  sheetMedia.appendChild(panel);
  // forzar reflow para que la transición funcione
  panel.offsetHeight;
  panel.classList.add('show');

  // Clicks en miniaturas relacionadas
  panel.querySelectorAll('.autoplay-rel-thumb').forEach(th => {
    th.onclick = () => {
      if(_autoplayTimer){ clearTimeout(_autoplayTimer); _autoplayTimer=null; }
      panel.remove();
      const v = todosLosItems.find(i => i._id === th.dataset.id);
      if(v) openDetail(v);
    };
  });

  // Botón "Ver ahora"
  document.getElementById('ap-btn-play').onclick = () => {
    if(_autoplayTimer){ clearTimeout(_autoplayTimer); _autoplayTimer=null; }
    panel.remove();
    openDetail(nextItem);
  };

  // Botón cancelar
  document.getElementById('ap-btn-cancel').onclick = () => {
    if(_autoplayTimer){ clearTimeout(_autoplayTimer); _autoplayTimer=null; }
    panel.classList.remove('show');
    setTimeout(() => panel.remove(), 350);
  };

  // Countdown automático
  _autoplayTimer = setInterval(() => {
    countdown--;
    const cdEl = document.getElementById('ap-countdown');
    if(cdEl) cdEl.textContent = countdown;
    if(countdown <= 0) {
      clearInterval(_autoplayTimer); _autoplayTimer = null;
      panel.remove();
      openDetail(nextItem);
    }
  }, 1000);
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  MODO TEATRO (punto 12)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

// Crear el overlay de teatro en el DOM (una sola vez)
(function initTheaterOverlay() {
  if(document.getElementById('theater-overlay')) return;
  const ov = document.createElement('div');
  ov.id = 'theater-overlay';
  ov.innerHTML = `
    <div id="theater-player-wrap"></div>
    <div id="theater-info">
      <div id="theater-title"></div>
      <div id="theater-meta"></div>
    </div>
    <button id="theater-close" aria-label="Cerrar modo teatro">
      <ion-icon name="close"></ion-icon>
    </button>
  `;
  document.body.appendChild(ov);
  document.getElementById('theater-close').onclick = closeTheater;
  ov.addEventListener('keydown', e => { if(e.key==='Escape') closeTheater(); });
})();

function openTheater(item) {
  if(!item) return;
  const ov = document.getElementById('theater-overlay');
  const wrap = document.getElementById('theater-player-wrap');
  const titleEl = document.getElementById('theater-title');
  const metaEl  = document.getElementById('theater-meta');
  if(!ov || !wrap) return;

  // Limpiar player anterior
  wrap.innerHTML = '';

  const isYT2  = isYouTubeUrl(item.link);
  const isMp42 = ugEsVideoArchivo(item.link);

  if(isYT2) {
    const ytId = getYouTubeId(item.link);
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube.com/embed/${ytId}?autoplay=1&controls=1&rel=0&playsinline=1`;
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    iframe.allowFullscreen = true;
    wrap.appendChild(iframe);
  } else if(isMp42) {
    const nv = document.createElement('video');
    nv.src = ugVideoSrc(item.link);
    if (ugVideoThumb(item.link)) nv.poster = ugVideoThumb(item.link);
    nv.controls = true;
    nv.autoplay = true;
    nv.playsInline = true;
    nv.style.cssText = 'width:100%;height:100%;object-fit:contain;background:#000;';
    wrap.appendChild(nv);
    // Autoplay siguiente al terminar
    nv.addEventListener('ended', () => { triggerAutoplay(item); }, { once: true });
  }

  titleEl.textContent = item.title;
  metaEl.innerHTML = `
    <span>@${escH(item.usuario||'Cloud')}</span>
    ${item.videoType ? `<span>· ${escH(item.videoType)}</span>` : ''}
    <span>· ${fmt(vistasVideo(item))} vistas</span>
    <span>· ${fmt(item.likesCount||0)} likes</span>
  `;

  ov.classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeTheater() {
  const ov = document.getElementById('theater-overlay');
  if(!ov) return;
  ov.classList.remove('open');
  document.body.style.overflow = '';
  // Detener video / iframe
  const wrap = document.getElementById('theater-player-wrap');
  if(wrap) wrap.innerHTML = '';
  if(_autoplayTimer){ clearInterval(_autoplayTimer); _autoplayTimer=null; }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  NOTIFICACIONES — panel Liquid Glass, isla flotante y push al móvil
//  • Panel: agrupado por día, filtros, ajustes de avisos y tarjeta para
//    activar las notificaciones del móvil.
//  • Isla: cuando llega algo con la app abierta (polling o push del service
//    worker), una "isla" flotante arriba; al tocarla te lleva al contenido.
//  • Push: Web Push con claves VAPID del servidor; llega aunque Lurveta
//    esté cerrado (en iPhone, con la app instalada en la pantalla de inicio).
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const UGN = { lista: [], filtro: 'todas', vistos: new Set(), inicio: Date.now(), abierto: false, ultimoConteo: null, cola: [], islaT: null };
const UGN_TIPOS = {
  nueva_publicacion: { ic: 'cloud-upload', c: '#32D583', cat: 'publicaciones' },
  nueva_entrada: { ic: 'newspaper', c: '#5AC8FA', cat: 'publicaciones' },
  actualizacion: { ic: 'refresh-circle', c: '#32D583', cat: 'publicaciones' },
  favorito:   { ic: 'heart', c: '#ff5c7a', cat: 'social' },
  republicacion: { ic: 'repeat', c: '#5AC8FA', cat: 'social' },
  comentario: { ic: 'chatbubble', c: '#5AC8FA', cat: 'social' },
  seguidor:   { ic: 'person-add', c: '#a78bfa', cat: 'social' },
  logro:      { ic: 'trophy', c: '#ffd23f', cat: 'social' },
  descarga:   { ic: 'download', c: '#32D583', cat: 'social' },
};
function ugnMeta(n) {
  const t = n.itemTitle || '';
  if (n.tipo === 'sistema') {
    if (t.startsWith('Mensaje')) return { ic: 'chatbubbles', c: '#5AC8FA', cat: 'mensajes' };
    if (t === 'En vivo') return { ic: 'radio', c: '#ff4d6d', cat: 'social' };
    if (t === 'Verifica tu email') return { ic: 'mail-unread', c: '#ffcc4d', cat: 'anuncios' };
    if (t === 'Tu pase vence' || t === 'Tu Premium vence') return { ic: 'star', c: '#5AC8FA', cat: 'anuncios' };
    if (t === 'Anuncio') return { ic: 'megaphone', c: '#32D583', cat: 'anuncios' };
    if (t === 'Revisión') return { ic: 'shield-checkmark', c: '#ff8a8d', cat: 'anuncios' };
    if (t === 'Equipo') return { ic: 'shield-half', c: '#a78bfa', cat: 'anuncios' };
    if (t === 'Business') return { ic: 'briefcase', c: '#5AC8FA', cat: 'anuncios' };   // Lurveta Business: invitaciones, roles, accesos
    return { ic: 'notifications', c: '#8f98a8', cat: 'anuncios' };
  }
  return UGN_TIPOS[n.tipo] || { ic: 'notifications', c: '#8f98a8', cat: 'anuncios' };
}
// Texto plano de una notificación (los mensajes del servidor llegan con HTML escapado)
const ugnPlano = s => { const d = document.createElement('textarea'); d.innerHTML = String(s || '').replace(/<[^>]*>/g, ''); return d.value; };
function ugnTexto(n) {
  if (n._push) return { quien: n._push.title || 'Lurveta', accion: '', sub: n._push.body || '', anuncio: true };
  const e = n.emisor === 'NEXUS' ? 'Nexa' /* valor guardado; el nombre público es Nexa */ : n.emisor && n.emisor !== 'UpGames' ? '@' + n.emisor : 'Lurveta', t = n.itemTitle || '', msg = ugnPlano(n.mensaje);
  switch (n.tipo) {
    case 'nueva_publicacion': return { quien: e, accion: 'publicó algo nuevo', sub: t };
    case 'nueva_entrada': return { quien: e, accion: 'publicó en su blog', sub: t };
    case 'actualizacion': return { quien: e, accion: 'actualizó una publicación que guardaste', sub: t };
    case 'favorito':   return { quien: e, accion: 'guardó tu publicación', sub: t };
    case 'republicacion': return { quien: e, accion: 'republicó tu publicación', sub: msg || t };
    case 'comentario': return { quien: e, accion: 'comentó tu publicación', sub: msg || t };
    case 'seguidor':   return { quien: e, accion: 'empezó a seguirte', sub: 'Toca para ver su perfil' };
    case 'logro':      return { quien: '🏆', accion: msg || '¡Nuevo logro desbloqueado!', sub: t };
    case 'descarga':   return { quien: e, accion: 'descargó tu contenido', sub: t };
  }
  if (t.startsWith('Mensaje')) return { quien: e, accion: 'te envió un mensaje', sub: 'Toca para responder' };
  if (t === 'En vivo') return { quien: e, accion: 'hizo un directo', sub: 'Toca para ver su perfil' };
  if (t === 'Verifica tu email') return { quien: 'Verifica tu email', accion: '', sub: msg.replace(/^📧\s*/, '') };
  if (t === 'Tu pase vence' || t === 'Tu Premium vence') return { quien: 'Tu Premium vence pronto', accion: '', sub: msg.replace(/^⏳\s*/, '') };
  if (t === 'Anuncio') return { quien: 'Lurveta', accion: '', sub: msg.replace(/^📢\s*/, ''), anuncio: true };
  if (t === 'Revisión') return { quien: 'Revisión', accion: '', sub: msg, anuncio: true };
  if (t === 'Equipo') return { quien: 'Equipo Lurveta', accion: '', sub: msg, anuncio: true };
  if (t === 'Business') return { quien: e, accion: msg, sub: 'Lurveta Business' };
  return { quien: e, accion: msg || 'Notificación', sub: t };
}
function ugnAvatar(n, meta) {
  const sistema = !n.emisor || n.emisor === 'Lurveta' || n.emisor === 'NEXUS' || n.emisor === 'UpGames' /* avisos guardados antes del cambio de marca */ || ugnTexto(n).anuncio;
  const letra = sistema ? '' : escH((n.emisor[0] || '?').toUpperCase());
  let h = 0; for (const ch of n.emisor || 'u') h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `<div class="ugn-av" style="${sistema ? '' : `background:linear-gradient(135deg,hsl(${h} 70% 55%),hsl(${(h + 50) % 360} 75% 45%))`}">
      ${sistema ? '<img src="./icons/icon-96.png?v=4" alt="">' : letra}
      <span class="ugn-av-ic" style="background:${meta.c}"><ion-icon name="${meta.ic}"></ion-icon></span></div>`;
}
const ugnAuth = () => ({ Authorization: `Bearer ${LS.get('token')}` });

// ── Botón de campana + panel ─────────────────────────
function _initNotifUI() {
  const hdrActions = document.querySelector('.hdr-actions');
  if (!hdrActions || document.getElementById('notif-btn')) return;
  const btn = document.createElement('button');
  btn.id = 'notif-btn'; btn.type = 'button'; btn.title = 'Notificaciones'; btn.setAttribute('aria-label', 'Notificaciones');
  btn.className = 'hdr-btn';
  btn.innerHTML = '<ion-icon name="notifications-outline"></ion-icon><span id="notif-badge" class="ugn-badge" hidden>0</span>';
  btn.onclick = e => { e.stopPropagation(); ugnToggle(); };
  hdrActions.insertBefore(btn, hdrActions.firstChild);

  const panel = document.createElement('div');
  panel.id = 'ugn-panel'; panel.className = 'ugn-panel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Notificaciones');
  panel.innerHTML = `
    <div class="ugn-head">
      <div><h3>Notificaciones</h3><span id="ugn-sub">Al día</span></div>
      <div class="ugn-head-acts">
        <button class="ugn-ib" onclick="ugnMarcarTodas()" title="Marcar todas como leídas"><ion-icon name="checkmark-done"></ion-icon></button>
        <button class="ugn-ib" onclick="ugnAjustes(true)" title="Ajustes de avisos"><ion-icon name="settings-outline"></ion-icon></button>
        <button class="ugn-ib" onclick="ugnCerrar()" title="Cerrar"><ion-icon name="close"></ion-icon></button>
      </div>
    </div>
    <div id="ugn-main">
      <div id="ugn-push"></div>
      <div class="ugn-chips" id="ugn-chips">
        <button data-f="todas" class="on">Todas</button><button data-f="noleidas">Sin leer</button>
        <button data-f="publicaciones">Publicaciones</button><button data-f="mensajes">Mensajes</button>
        <button data-f="social">Social</button><button data-f="anuncios">Anuncios</button>
      </div>
      <div class="ugn-list" id="notif-list"></div>
      <div class="ugn-foot"><button onclick="ugnVaciar()"><ion-icon name="trash-outline"></ion-icon> Vaciar todo</button></div>
    </div>
    <div id="ugn-settings" hidden></div>`;
  document.body.appendChild(panel);
  const scrim = document.createElement('div'); scrim.id = 'ugn-scrim'; scrim.className = 'ugn-scrim'; scrim.onclick = ugnCerrar;
  document.body.appendChild(scrim);
  panel.querySelector('#ugn-chips').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    UGN.filtro = b.dataset.f; panel.querySelectorAll('#ugn-chips button').forEach(x => x.classList.toggle('on', x === b)); ugnPintar();
  });
  panel.querySelector('#notif-list').addEventListener('click', e => {
    const del = e.target.closest('[data-del]'); if (del) { e.stopPropagation(); return ugnEliminar(del.dataset.del); }
    const row = e.target.closest('[data-id]'); if (row) ugnAbrir(UGN.lista.find(n => n._id === row.dataset.id));
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && UGN.abierto) ugnCerrar(); });
}
function ugnToggle() { UGN.abierto ? ugnCerrar() : ugnAbrirPanel(); }
function ugnAbrirPanel() {
  const p = document.getElementById('ugn-panel'); if (!p) return;
  UGN.abierto = true; ugnAjustes(false);
  p.classList.add('open'); document.getElementById('ugn-scrim')?.classList.add('open');
  ugnPintarPush(); _cargarNotificaciones();
}
function ugnCerrar() {
  UGN.abierto = false;
  document.getElementById('ugn-panel')?.classList.remove('open'); document.getElementById('ugn-scrim')?.classList.remove('open');
}
const _toggleNotifPanel = ugnToggle;   // compatibilidad

async function _cargarNotificaciones() {
  const usuario = LS.get('user_admin'), token = LS.get('token');
  if (!usuario || !token) return;
  const list = document.getElementById('notif-list');
  if (list && !UGN.lista.length) list.innerHTML = '<div class="ugn-skel"></div><div class="ugn-skel"></div><div class="ugn-skel"></div>';
  try {
    const r = await fetch(`${API_URL}/notificaciones/${encodeURIComponent(usuario)}`, { headers: ugnAuth() });
    const d = r.ok ? await r.json() : null;
    if (!d?.success) return;
    UGN.lista = d.notificaciones || [];
    _updateNotifBadge(d.noLeidas || 0);
    ugnPintar();
    return UGN.lista;
  } catch (_) {}
}
function ugnPintar() {
  const list = document.getElementById('notif-list'); if (!list) return;
  const f = UGN.filtro;
  const items = UGN.lista.filter(n => f === 'todas' || (f === 'noleidas' ? !n.leida : ugnMeta(n).cat === f));
  const sinLeer = UGN.lista.filter(n => !n.leida).length;
  const sub = document.getElementById('ugn-sub'); if (sub) sub.textContent = sinLeer ? `${sinLeer} sin leer` : 'Al día';
  if (!items.length) {
    list.innerHTML = `<div class="ugn-empty"><div class="ugn-empty-ic"><ion-icon name="notifications-off-outline"></ion-icon></div>
      <b>${f === 'todas' ? 'No tienes notificaciones' : 'Nada por aquí'}</b><span>Sigue a creadores para enterarte cuando publiquen.</span></div>`;
    return;
  }
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const grupo = d => { const t = new Date(d).getTime(); return t >= hoy ? 'Hoy' : t >= hoy - 864e5 ? 'Ayer' : t >= hoy - 6 * 864e5 ? 'Esta semana' : 'Antes'; };
  let actual = '', html = '';
  for (const n of items) {
    const g = grupo(n.fecha); if (g !== actual) { actual = g; html += `<div class="ugn-group">${g}</div>`; }
    const meta = ugnMeta(n), tx = ugnTexto(n);
    const img = /^https?:\/\//.test(n.itemImage || '') && !ugEsVideoArchivo(n.itemImage) ? n.itemImage : '';
    html += `<div class="ugn-item ${n.leida ? '' : 'unread'} ${tx.anuncio ? 'anuncio' : ''}" data-id="${escH(n._id)}" role="button" tabindex="0">
      ${ugnAvatar(n, meta)}
      <div class="ugn-body">
        <div class="ugn-line"><b>${escH(tx.quien)}</b> ${escH(tx.accion)}</div>
        ${tx.sub ? `<div class="ugn-subl ${tx.anuncio ? 'full' : ''}">${escH(tx.sub)}</div>` : ''}
        <div class="ugn-time">${_timeAgo(new Date(n.fecha))}</div>
      </div>
      ${img ? `<img class="ugn-thumb" src="${escH(img)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
      ${n.leida ? '' : '<span class="ugn-dot"></span>'}
      <button class="ugn-del" data-del="${escH(n._id)}" title="Eliminar" aria-label="Eliminar"><ion-icon name="close"></ion-icon></button>
    </div>`;
  }
  list.innerHTML = html;
}

// ── Abrir el contenido de una notificación ───────────
async function ugnAbrir(n) {
  if (!n) return;
  if (!n.leida) {
    n.leida = true; ugnPintar(); _updateNotifBadge(UGN.lista.filter(x => !x.leida).length);
    fetch(`${API_URL}/notificaciones/leida/${n._id}`, { method: 'PUT', headers: ugnAuth() }).catch(() => {});
  }
  const t = n.itemTitle || '';
  if (n.tipo === 'sistema' && t.startsWith('Mensaje')) { location.href = `./chats.html?usuario=${encodeURIComponent(n.emisor || '')}`; return; }
  if (n.tipo === 'sistema' && t === 'Verifica tu email') { ugnCerrar(); window.ugVerifMostrar?.(); return; }
  if (n.tipo === 'sistema' && (t === 'Tu pase vence' || t === 'Tu Premium vence')) { ugnCerrar(); switchTab('economia'); setTimeout(() => ecoCargarPlan(true), 500); return; }
  if (n.tipo === 'sistema' && t === 'En vivo') { if (n.emisor && typeof visitarPerfil === 'function') visitarPerfil(n.emisor); return; }   // los directos se retiraron: lleva al perfil
  if (n.tipo === 'sistema' && t === 'Business') { location.href = './business.html'; return; }
  if (n.tipo === 'seguidor') { location.href = `./perfil-publico.html?u=${encodeURIComponent(n.emisor || '')}`; return; }
  if (t === 'Revisión') { ugnCerrar(); switchTab('profile'); return; }
  if (ugnTexto(n).anuncio) return;   // el anuncio ya se lee completo en la tarjeta
  if (['comentario', 'republicacion'].includes(n.tipo) && n.itemId) {
    try {
      const u = new URL(n.itemId);
      if (u.origin === location.origin && u.pathname === '/public/biblioteca.html' && u.searchParams.get('tab') === 'new') {
        ugnCerrar(); location.href = u.href; return;
      }
    } catch (_) {}
  }
  if (n.tipo === 'nueva_entrada' && /^https:\/\//.test(n.itemId || '')) { ugnCerrar(); window.open(n.itemId, '_blank', 'noopener'); return; }
  if (n.itemId) { ugnCerrar(); _abrirItemDesdeNotif(n.itemId); }
}
async function _abrirItemDesdeNotif(itemId) {
  if (!itemId) return;
  ugnCerrar();
  if (typeof currentTab !== 'undefined' && currentTab !== 'main' && typeof switchTab === 'function') switchTab('main');
  const item = todosLosItems.find(i => i._id === itemId);
  if (item) return openDetail(item);
  try { const r = await fetch(`${API_URL}/items/${itemId}`, { headers: LS.get('token') ? ugnAuth() : {} }); if (r.ok) { const d = await r.json(); if (d && d._id) openDetail(d); else toast('Esa publicación ya no está disponible'); } } catch (_) {}
}
async function ugnMarcarTodas() {
  const usuario = LS.get('user_admin'); if (!usuario) return;
  UGN.lista.forEach(n => { n.leida = true; }); ugnPintar(); _updateNotifBadge(0);
  fetch(`${API_URL}/notificaciones/marcar-leidas/${encodeURIComponent(usuario)}`, { method: 'PUT', headers: ugnAuth() }).catch(() => {});
}
const _marcarTodasLeidas = ugnMarcarTodas;
async function ugnEliminar(id) {
  const row = document.querySelector(`#notif-list [data-id="${CSS.escape(id)}"]`);
  if (row) { row.classList.add('bye'); }
  UGN.lista = UGN.lista.filter(n => n._id !== id);
  setTimeout(ugnPintar, 220); _updateNotifBadge(UGN.lista.filter(x => !x.leida).length);
  fetch(`${API_URL}/notificaciones/${id}`, { method: 'DELETE', headers: ugnAuth() }).catch(() => {});
}
async function ugnVaciar() {
  const usuario = LS.get('user_admin'); if (!usuario || !UGN.lista.length) return;
  if (!confirm('¿Borrar todas tus notificaciones?')) return;
  UGN.lista = []; ugnPintar(); _updateNotifBadge(0);
  fetch(`${API_URL}/notificaciones/todas/${encodeURIComponent(usuario)}`, { method: 'DELETE', headers: ugnAuth() }).catch(() => {});
}

function _updateNotifBadge(count) {
  const b = document.getElementById('notif-badge');
  if (b) { b.hidden = !(count > 0); b.textContent = count > 99 ? '99+' : count; }
  try { if ('setAppBadge' in navigator) count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge(); } catch (_) {}
}
// Conteo periódico: si sube, trae las nuevas y las muestra en la isla
async function _pollNotifBadge() {
  const usuario = LS.get('user_admin'), token = LS.get('token');
  if (!usuario || !token) return;
  try {
    const r = await fetch(`${API_URL}/notificaciones/count/${encodeURIComponent(usuario)}`, { headers: ugnAuth() });
    const d = r.ok ? await r.json() : null; if (!d?.success) return;
    const c = d.noLeidas || 0;
    _updateNotifBadge(c);
    if (UGN.ultimoConteo !== null && c > UGN.ultimoConteo) {
      const lista = await _cargarNotificaciones();
      (lista || []).filter(n => !n.leida && !UGN.vistos.has(n._id) && new Date(n.fecha).getTime() > UGN.inicio - 5000)
        .slice(0, 3).reverse().forEach(n => ugnIsla(n));
    }
    if (UGN.ultimoConteo === null) { const l = await _cargarNotificaciones(); (l || []).forEach(n => UGN.vistos.add(n._id)); }
    UGN.ultimoConteo = c;
  } catch (_) {}
}
function _timeAgo(date) {
  const diff = (Date.now() - date.getTime()) / 1000;
  if (diff < 60) return 'ahora';
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
  if (diff < 604800) return `hace ${Math.floor(diff / 86400)} d`;
  return date.toLocaleDateString('es', { day: 'numeric', month: 'short' });
}

// ── Isla flotante ─────────────────────────────────────
function ugnIsla(n) {
  if (!n || UGN.vistos.has(n._id || n.id)) return;
  UGN.vistos.add(n._id || n.id);
  UGN.cola.push(n);
  if (!document.getElementById('ugn-island')?.classList.contains('show')) ugnSiguienteIsla();
}
function ugnSiguienteIsla() {
  const n = UGN.cola.shift(); if (!n) return;
  let isla = document.getElementById('ugn-island');
  if (!isla) {
    isla = document.createElement('div'); isla.id = 'ugn-island'; isla.className = 'ugn-island'; isla.setAttribute('role', 'status');
    document.body.appendChild(isla);
    let y0 = null;
    isla.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
    isla.addEventListener('touchend', e => { if (y0 !== null && e.changedTouches[0].clientY - y0 < -25) ugnOcultarIsla(); y0 = null; }, { passive: true });
  }
  const meta = ugnMeta(n), tx = ugnTexto(n);
  isla.innerHTML = `${ugnAvatar(n, meta)}
    <div class="ugn-isla-tx"><b>${escH(tx.anuncio ? tx.quien : `${tx.quien} ${tx.accion}`)}</b><span>${escH(tx.sub || 'Toca para verla')}</span></div>
    <button class="ugn-isla-x" aria-label="Cerrar"><ion-icon name="close"></ion-icon></button><i class="ugn-isla-bar"></i>`;
  isla.onclick = e => {
    if (e.target.closest('.ugn-isla-x')) return ugnOcultarIsla();
    ugnOcultarIsla();
    if (n._onClick) return n._onClick();
    const real = n._id && UGN.lista.find(x => x._id === n._id);
    if (real) return ugnAbrir(real);
    const url = n._push?.url; if (url) location.href = url;
  };
  isla.classList.remove('show'); void isla.offsetWidth; isla.classList.add('show');
  if (navigator.vibrate) try { navigator.vibrate(30); } catch (_) {}
  clearTimeout(UGN.islaT); UGN.islaT = setTimeout(ugnOcultarIsla, 5500);
}
function ugnOcultarIsla() {
  const isla = document.getElementById('ugn-island'); clearTimeout(UGN.islaT);
  if (!isla) return; isla.classList.remove('show');
  setTimeout(ugnSiguienteIsla, 450);
}

// ── Push al móvil ─────────────────────────────────────
const ugnPushSoportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const ugnEsIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const ugnInstalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function ugnClaveBytes(b64) { const p = '='.repeat((4 - b64.length % 4) % 4); const raw = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...raw].map(c => c.charCodeAt(0))); }
async function ugnSuscribir(silencioso) {
  try {
    if (!ugnPushSoportado() || !LS.get('token')) return false;
    if (Notification.permission !== 'granted') {
      if (silencioso) return false;
      const p = await Notification.requestPermission();
      if (p !== 'granted') { ugnPintarPush(); return false; }
    }
    const reg = await navigator.serviceWorker.ready;
    const { publicKey } = await (await fetch(`${API_URL}/push/clave`)).json();
    if (!publicKey) return false;
    let sub = await reg.pushManager.getSubscription();
    // Si el servidor cambió de clave, la suscripción vieja ya no sirve
    if (sub && sub.options?.applicationServerKey) {
      const actual = btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      if (actual !== publicKey) { await sub.unsubscribe().catch(() => {}); sub = null; }
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: ugnClaveBytes(publicKey) });
    const r = await fetch(`${API_URL}/push/suscribir`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...ugnAuth() }, body: JSON.stringify({ subscription: sub.toJSON() }) });
    LS.set('ugn_push_on', r.ok ? '1' : '');
    ugnPintarPush();
    return r.ok;
  } catch (e) { console.warn('[push]', e); ugnPintarPush(); return false; }
}
async function ugnDesuscribir() {
  try {
    const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    if (sub) { fetch(`${API_URL}/push/desuscribir`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...ugnAuth() }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {}); await sub.unsubscribe(); }
  } catch (_) {}
  LS.set('ugn_push_on', ''); ugnPintarPush(); ugnAjustes(true);
}
function ugnPintarPush() {
  const box = document.getElementById('ugn-push'); if (!box) return;
  const activo = ugnPushSoportado() && Notification.permission === 'granted' && LS.get('ugn_push_on') === '1';
  if (activo) { box.innerHTML = ''; return; }
  let txt, btn = '<button class="ugn-push-btn" onclick="ugnSuscribir(false)">Activar</button>';
  if (ugnEsIOS() && !ugnInstalada()) { txt = 'En iPhone: toca <b>Compartir → Añadir a pantalla de inicio</b> y abre Lurveta desde ahí para recibir avisos.'; btn = ''; }
  else if (!ugnPushSoportado()) { txt = 'Tu navegador no admite avisos push. Prueba con Chrome.'; btn = ''; }
  else if (Notification.permission === 'denied') { txt = 'Bloqueaste los avisos. Actívalos en el candado 🔒 de la barra de direcciones → Notificaciones → Permitir.'; btn = ''; }
  else txt = 'Entérate al instante cuando un creador que sigues publique, te escriban o haya novedades, aunque no estés en Lurveta.';
  box.innerHTML = `<div class="ugn-push"><div class="ugn-push-ic"><ion-icon name="phone-portrait-outline"></ion-icon></div><div class="ugn-push-tx"><b>Avisos en tu móvil</b><span>${txt}</span></div>${btn}</div>`;
}
async function ugnAjustes(mostrar) {
  const main = document.getElementById('ugn-main'), set = document.getElementById('ugn-settings'); if (!main || !set) return;
  main.hidden = !!mostrar; set.hidden = !mostrar;
  if (!mostrar) return;
  set.innerHTML = '<div class="ugn-skel"></div>';
  let prefs = { publicaciones: true, mensajes: true, social: true, anuncios: true }, dispositivos = 0;
  try { const d = await (await fetch(`${API_URL}/push/prefs`, { headers: ugnAuth() })).json(); if (d.success) { prefs = d.prefs; dispositivos = d.dispositivos; } } catch (_) {}
  const activo = ugnPushSoportado() && Notification.permission === 'granted' && LS.get('ugn_push_on') === '1';
  const fila = (k, ic, t, s) => `<label class="ugn-set"><ion-icon name="${ic}"></ion-icon><span><b>${t}</b><small>${s}</small></span><input type="checkbox" data-k="${k}" ${prefs[k] !== false ? 'checked' : ''}><i class="ugn-sw"></i></label>`;
  set.innerHTML = `<button class="ugn-back" onclick="ugnAjustes(false)"><ion-icon name="chevron-back"></ion-icon> Notificaciones</button>
    <div class="ugn-set-card ${activo ? 'on' : ''}"><ion-icon name="${activo ? 'notifications' : 'notifications-off-outline'}"></ion-icon>
      <div><b>${activo ? 'Avisos activados en este dispositivo' : 'Avisos desactivados en este dispositivo'}</b><small>${dispositivos} dispositivo(s) recibiendo avisos</small></div></div>
    <div class="ugn-set-row">${activo ? '<button onclick="ugnProbar()">Enviar aviso de prueba</button><button class="ghost" onclick="ugnDesuscribir()">Desactivar aquí</button>' : '<button onclick="ugnSuscribir(false).then(()=>ugnAjustes(true))">Activar avisos aquí</button>'}</div>
    <div class="ugn-group">Qué quieres recibir en el móvil</div>
    ${fila('publicaciones', 'cloud-upload-outline', 'Publicaciones', 'Cuando un creador que sigues sube algo o actualiza algo que guardaste')}
    ${fila('mensajes', 'chatbubbles-outline', 'Mensajes', 'Mensajes privados del chat')}
    ${fila('social', 'heart-outline', 'Actividad social', 'Seguidores, me gusta, comentarios y logros')}
    ${fila('anuncios', 'megaphone-outline', 'Anuncios de Lurveta', 'Novedades y actualizaciones')}
    <p class="ugn-note">Los avisos sobre la revisión de tus publicaciones siempre se envían.</p>`;
  set.querySelectorAll('input[data-k]').forEach(i => i.addEventListener('change', () =>
    fetch(`${API_URL}/push/prefs`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...ugnAuth() }, body: JSON.stringify({ [i.dataset.k]: i.checked }) }).then(() => toast('✓ Preferencias guardadas')).catch(() => {})));
}
async function ugnProbar() {
  try { const d = await (await fetch(`${API_URL}/push/prueba`, { method: 'POST', headers: ugnAuth() })).json(); toast(d.enviados ? '🔔 Aviso de prueba enviado' : 'No hay dispositivos suscritos'); } catch (_) {}
}
// Invitación suave (una vez por semana) para activar los avisos del móvil
function ugnInvitarPush() {
  if (!ugnPushSoportado() || Notification.permission !== 'default' || LS.get('ugn_push_on') === '1') return;
  if (Date.now() - parseInt(LS.get('ugn_push_ask') || '0') < 7 * 864e5) return;
  LS.set('ugn_push_ask', Date.now().toString());
  ugnIsla({ id: 'push-invite', _push: { title: 'Avisos en tu móvil', body: '🔔 ¿Te avisamos cuando tus creadores publiquen? Toca para activarlo.' }, _onClick: () => ugnSuscribir(false) });
}

// Mensajes del service worker: push recibido con la app abierta → isla
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => {
  if (e.data?.type !== 'UG_PUSH') return;
  const d = e.data.data || {};
  ugnIsla({ id: d.id || 'p' + Date.now(), _id: d.id || undefined, tipo: 'sistema', _push: d });
  _pollNotifBadge();
});

// Inicializar cuando el usuario esté logueado
function ugnArrancar() {
  if (!LS.get('user_admin') || !LS.get('token')) return;
  _initNotifUI(); _pollNotifBadge();
  if (!UGN.timer) UGN.timer = setInterval(() => { if (!document.hidden) _pollNotifBadge(); }, 30000);
  if (ugnPushSoportado() && Notification.permission === 'granted') ugnSuscribir(true);   // re-sincroniza la suscripción
  else setTimeout(ugnInvitarPush, 25000);
}
window.addEventListener('load', () => setTimeout(ugnArrancar, 1200));
document.addEventListener('visibilitychange', () => { if (!document.hidden && UGN.timer) _pollNotifBadge(); });
const _origSwitchTab = window.switchTab;
window.switchTab = function (tab) {
  if (typeof _origSwitchTab === 'function') _origSwitchTab(tab);
  if (tab === 'main') setTimeout(() => { if (!document.getElementById('notif-btn')) ugnArrancar(); }, 300);
};
Object.assign(window, { ugnSuscribir, ugnDesuscribir, ugnAjustes, ugnProbar, ugnMarcarTodas, ugnVaciar, ugnCerrar });

// ═══════════════════════════════════════════════════════════
// PAGOS TAB — historial de retiros del creador
// ═══════════════════════════════════════════════════════════
let _pagosLoaded = false;
async function pfLoadHistorialPagos() {
  if(_pagosLoaded) return;
  _pagosLoaded = true;
  const el = document.getElementById('pf-pagos-content');
  if(!el) return;
  const token = LS.get('token');
  if(!token) { el.innerHTML = '<div class="pf-empty"><ion-icon name="lock-closed"></ion-icon><p>Inicia sesión para ver tus retiros</p></div>'; return; }
  try {
    const r = await fetch(`${PF_API}/economia/historial-pagos`, { headers: { Authorization: `Bearer ${token}` } });
    const d = await r.json();
    if(!d.success || !d.historial.length) {
      el.innerHTML = '<div class="pf-empty"><ion-icon name="cash-outline"></ion-icon><p>Aún no tienes solicitudes de retiro</p></div>';
      return;
    }
    const colorEstado = { completado:'#32D583', pendiente:'#ffd23f', rechazado:'#ff4d6d', procesado:'#5AC8FA' };
    el.innerHTML = `
      <div style="display:grid;gap:10px;padding:4px 0">
        ${d.historial.map(p => `
          <div style="background:#1a1a28;border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:14px 16px;display:flex;justify-content:space-between;align-items:center">
            <div>
              <div style="font-weight:700;font-size:16px;color:#f0f0f8">$${parseFloat(p.monto).toFixed(2)} <span style="font-size:11px;color:#60607a">USD</span></div>
              <div style="font-size:11px;color:#60607a;margin-top:3px">${new Date(p.fecha).toLocaleDateString('es-ES',{year:'numeric',month:'short',day:'numeric'})}</div>
              ${(p.resumen || p.paypalEmail) ? `<div style="font-size:11px;color:#60607a">→ ${escH(p.resumen || p.paypalEmail)}</div>` : ''}
              ${p.referencia ? `<div style="font-size:11px;color:#32D583">Comprobante: ${escH(p.referencia)}</div>` : ''}
              ${p.notas ? `<div style="font-size:11px;color:#a0a0b8;margin-top:4px">${escH(p.notas)}</div>` : ''}
            </div>
            <span style="padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;background:rgba(0,0,0,.3);color:${colorEstado[p.estado]||'#aaa'};border:1px solid ${colorEstado[p.estado]||'#aaa'}">${(p.estado||'').toUpperCase()}</span>
          </div>`).join('')}
      </div>`;
  } catch(e) {
    el.innerHTML = '<div class="pf-empty"><ion-icon name="warning"></ion-icon><p>Error al cargar historial</p></div>';
    _pagosLoaded = false;
  }
}

// ═══════════════════════════════════════════════════════════
// SEARCH AUTOCOMPLETE
// ═══════════════════════════════════════════════════════════
(function initAutocomplete() {
  const input = document.getElementById('buscador');
  const drop  = document.getElementById('autocomplete-dropdown');
  if(!input || !drop) return;

  let _acTimer = null;

  function closeDropdown() { drop.style.display = 'none'; drop.innerHTML = ''; }

  input.addEventListener('input', function() {
    const q = this.value.trim();
    clearTimeout(_acTimer);
    if(q.length < 2) { closeDropdown(); return; }
    _acTimer = setTimeout(async () => {
      try {
        const r = await fetch(`${API_URL}/search/autocomplete?q=${encodeURIComponent(q)}&limit=6`);
        if(!r.ok) return;
        const d = await r.json();
        const sugs = d.suggestions || d.results || d.items || [];
        if(!sugs.length) { closeDropdown(); return; }
        // Construido con DOM: los títulos vienen de usuarios (antes se insertaban como HTML → XSS)
        drop.replaceChildren(...sugs.map(s => {
          const titulo = String((s && s.title) || s || '');
          const row = document.createElement('div');
          row.className = 'ac-item';
          row.style.cssText = 'padding:10px 16px;cursor:pointer;display:flex;align-items:center;gap:10px;border-bottom:1px solid rgba(255,255,255,.05);transition:background .15s';
          row.onmouseover = () => { row.style.background = 'rgba(50,213,131,.07)'; };
          row.onmouseout  = () => { row.style.background = ''; };
          row.onclick = () => {
            const b = document.getElementById('buscador');
            b.value = titulo; b.dispatchEvent(new Event('input'));
            drop.style.display = 'none';
          };
          const img = s && /^https:\/\//i.test(s.image || '') ? Object.assign(document.createElement('img'), { src: s.image, onerror() { this.style.display = 'none'; } }) : null;
          if (img) img.style.cssText = 'width:32px;height:32px;border-radius:6px;object-fit:cover';
          const ico = img || Object.assign(document.createElement('ion-icon'), { name: 'search-outline' });
          if (!img) ico.style.cssText = 'color:#60607a;font-size:18px';
          const txt = document.createElement('div');
          const t = document.createElement('div'); t.style.cssText = 'font-size:13px;color:#f0f0f8'; t.textContent = titulo;
          txt.appendChild(t);
          if (s && s.category) { const c = document.createElement('div'); c.style.cssText = 'font-size:10px;color:#60607a'; c.textContent = s.category; txt.appendChild(c); }
          row.append(ico, txt);
          return row;
        }));
        drop.style.display = 'block';
      } catch(_) {}
    }, 250);
  });

  document.addEventListener('click', function(e) {
    if(!drop.contains(e.target) && e.target !== input) closeDropdown();
  });

  input.addEventListener('keydown', function(e) {
    if(e.key === 'Escape') closeDropdown();
  });
})();


// Los directos (Lurveta Live) se retiraron en diciembre de 2026: ya no se consulta /live/activos.


// ── Economía: tienda de Lurs con tarjeta o PayPal (carga el procesador solo al abrirla) ──
let _ugPagosJs = null;
const ugPagosListo = () => (_ugPagosJs = _ugPagosJs || new Promise((ok, ko) => {
  if (window.UGPagos) return ok();
  const s = document.createElement('script');
  s.src = './upgames-pagos.js?v=20261226a'; s.onload = ok; s.onerror = () => { _ugPagosJs = null; ko(); };
  document.head.appendChild(s);
}));
function ecoAbrirTienda() {
  if (!LS.get('token')) { ugPedirSesion('conseguir Lurs'); return; }
  if (currentTab !== 'economia') switchTab('economia');
  window.ecoSec?.('upcoins');   // la tienda vive en su propia sección (lurveta-economia.js)
}


// ── Verificación de email: aviso con reenvío (solo a quien aún no verificó) ──
(function ugVerif() {
  const box = document.getElementById('ug-verif');
  const token = LS.get('token');
  if (!box || !token) return;
  const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const forzado = new URLSearchParams(location.search).get('verificar') === '1';
  let oculto = false; try { oculto = Date.now() - (+localStorage.getItem('ug_verif_oculto') || 0) < 864e5; } catch (_) {}
  function mostrar(email) {
    if (email) document.getElementById('ug-verif-sub').textContent = `Te enviaremos un enlace a ${email} para proteger tu cuenta y desbloquear los retiros.`;
    box.hidden = false;
    if (forzado) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  window.ugVerifMostrar = () => fetch(`${API_URL}/auth/email-estado`, { headers: H }).then(r => r.json()).then(d => { if (d.success && !d.verificado) mostrar(d.email); else if (d.verificado && forzado) toast('✅ Tu email ya está verificado'); }).catch(() => {});   // el aviso solo si vino a verificar
  if (!oculto || forzado) setTimeout(window.ugVerifMostrar, 1800);
  document.getElementById('ug-verif-x').onclick = () => { box.hidden = true; try { localStorage.setItem('ug_verif_oculto', String(Date.now())); } catch (_) {} };
  document.getElementById('ug-verif-btn').onclick = async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Enviando…';
    try {
      const d = await fetch(`${API_URL}/auth/email-reenviar`, { method: 'POST', headers: H }).then(r => r.json());
      if (d.yaVerificado) { box.hidden = true; toast('✅ Tu email ya estaba verificado'); return; }
      if (!d.success) throw new Error(d.error);
      box.classList.add('ok');
      document.getElementById('ug-verif-sub').textContent = `Listo: revisa ${d.email} (también la carpeta de spam) y toca el enlace.`;
      b.textContent = 'Enviado ✓';
      setTimeout(() => { b.disabled = false; b.textContent = 'Reenviar'; }, 120000);
    } catch (err) { toast(err.message || 'No se pudo enviar el correo'); b.disabled = false; b.textContent = 'Reintentar'; }
  };
  // Volver de verificar: avisar y ocultar
  // ?verificado=1: el login avisa que se verificó (?verif lo atiende /login.html, que muestra el resultado)
  if (new URLSearchParams(location.search).get('verificado') === '1') { toast('✅ ¡Email verificado!'); box.hidden = true; }
})();


// ── Mi Premium (ver, renovar, cambiar, recordatorio, historial) ──
const ECO_METODO = { tarjeta_mp: 'Tarjeta', paypal: 'PayPal', saldo: 'Lurs', monedas: 'Lurs', upcoins: 'Lurs', '': '—' };
async function ecoCargarPlan(desplazar) {
  if (!LS.get('token')) return;
  if (desplazar) window.ecoSec?.('premium');   // Mi Premium vive en la sección Premium
  try { await window.LVE?.cargar?.(true); } catch (_) {}
}
// Enlace directo a Mi plan: biblioteca.html?plan=1 (desde el puente o el aviso de vencimiento)
if (new URLSearchParams(location.search).get('plan') === '1') {
  setTimeout(() => { try { switchTab('economia'); } catch (_) {} setTimeout(() => ecoCargarPlan(true), 600); }, 1500);
}
// De vuelta de la página de Mercado Pago (PSE, saldo o tarjeta): biblioteca.html?compra=ID. Se pregunta al servidor cómo quedó.
(function ugVueltaDePago() {
  const q = new URLSearchParams(location.search);
  if (!q.has('compra')) return;
  const id = q.get('compra');
  try { const u = new URL(location.href); u.searchParams.delete('compra'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (_) {}
  const planes = () => window.LurvetaV3?.planes ? window.LurvetaV3.planes() : ecoCargarPlan(true);
  setTimeout(() => ugPagosListo().then(() => window.UGPagos.vuelta(id, { alReintentar: planes })).catch(() => {}), 300);
})();

// ── ?q=búsqueda (buscador de Google y enlaces compartidos) ──
(function buscarDesdeURL() {
  const q = (new URLSearchParams(location.search).get('q') || '').slice(0, 80);
  if (!q) return;
  const go = () => { const i = document.getElementById('buscador'); if (!i) return; i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(go, 800)); else setTimeout(go, 800);
})();


/* ═══════════════════════════════════════════════════════════
   ECONOMÍA — submenú por secciones + estadísticas reales
═══════════════════════════════════════════════════════════ */
const _ecoDiasStats = () => (_ecoPeriodDays === 7 ? 7 : _ecoPeriodDays === 30 ? 30 : 90);   // se guardan hasta 90 días por publicación

function _ecoMias() {
  const yo = LS.get('user_admin', '');
  const cat = (typeof todosLosItems !== 'undefined' ? todosLosItems : []).filter(i => i.usuario === yo);
  if (!_ecoStats) return cat;
  const rep = Object.fromEntries(cat.map(i => [i._id, i.reportes || 0]));
  return _ecoStats.publicaciones.map(p => ({ _id: p.id, title: p.title, category: p.category, image: p.image, status: p.status, descargasEfectivas: p.totalDescargas, reportes: rep[p.id] || 0 }));
}

async function ecoCargarStats(forzar) {
  const dias = _ecoDiasStats(), tok = LS.get('token');
  if (!tok || _ecoStatsCargando) return;
  if (!forzar && _ecoStats && _ecoStatsDias === dias && Date.now() - _ecoStatsT < 60000) return;
  _ecoStatsCargando = true;
  try {
    const r = await fetch(`${API_URL}/economia/mis-estadisticas?dias=${dias}`, { headers: { Authorization: `Bearer ${tok}` } });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.success) {
      _ecoStats = d; _ecoStatsT = Date.now(); _ecoStatsDias = dias;
      if (_ecoLastData) ecoUpdateDashboard(_ecoLastData);
      ecoRenderPubStats();
    }
  } catch (_) {} finally { _ecoStatsCargando = false; }
}

// Secciones: inicio (Resumen) · premium · upcoins · actividad · creador. Los nombres antiguos siguen funcionando:
// 'resumen' y 'publicaciones' (analítica) → creador; 'cobros' (retiro y método de cobro) → creador; 'ganar' (#ugx-hub) → upcoins.
const ECO_ALIAS = { resumen: 'creador', publicaciones: 'creador', cobros: 'creador', ganar: 'upcoins', tienda: 'upcoins', plan: 'premium', ganancias: 'creador' };
function ecoSec(nombre) {
  const nav = document.getElementById('eco-subnav'); if (!nav) return;
  nombre = ECO_ALIAS[nombre] || nombre;
  if (nombre === 'creador' && document.documentElement.dataset.experiencia !== 'business') nombre = 'inicio';
  if (!nav.querySelector(`[data-sec="${nombre}"]`)) nombre = 'inicio';
  nav.querySelectorAll('button[data-sec]').forEach(b => { const on = b.dataset.sec === nombre; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
  document.querySelectorAll('#economia-view .eco-sec').forEach(x => x.classList.toggle('active', x.dataset.sec === nombre));
  document.getElementById('economia-view')?.setAttribute('data-lve-sec', nombre);
  try { localStorage.setItem('ug_eco_sec', nombre); } catch (_) {}
  if (nombre === 'creador') { if (_ecoLastData) setTimeout(() => ecoDrawChart(0, _ecoPeriodDays), 30); ecoRenderPubStats(); }   // el canvas oculto mide 0 de ancho
  window.LVE?.alAbrir?.(nombre);
}
window.ecoSec = ecoSec;
document.getElementById('eco-subnav')?.addEventListener('click', e => {
  const b = e.target.closest('button[data-sec]'); if (!b) return;
  ecoSec(b.dataset.sec);
  const nav = document.getElementById('eco-subnav'), top = nav.getBoundingClientRect().top;
  if (top < 0 || top > innerHeight * .6) nav.scrollIntoView({ block: 'start', behavior: 'smooth' });
});
try { const q = new URLSearchParams(location.search).get('eco'), g = localStorage.getItem('ug_eco_sec'); if (q) ecoSec(q); else if (['inicio', 'premium', 'upcoins', 'actividad', 'creador'].includes(g)) ecoSec(g); } catch (_) {}   // ?eco=premium abre directo esa sección


function ecoAbrir(id) {
  const it = (typeof todosLosItems !== 'undefined' ? todosLosItems : []).find(x => x._id === id);
  if (it && typeof window.openDetail === 'function') window.openDetail(it);
}

function ecoPintarRetencion(uc, r) {
  const box = document.getElementById('eco-hero-extra'); if (!box) return;
  let info = document.getElementById('eco-ret-info');
  if (!uc) { info?.remove(); return; }
  if (!info) { info = document.createElement('div'); info.id = 'eco-ret-info'; info.className = 'eco-ret-info'; box.after(info); }
  const nombres = { regalo: 'regalos en lives', superchat: 'Super Chat', apoyo: 'apoyos', acceso: 'accesos directos y Premium' };
  const de = Object.entries(r?.origen || {}).filter(([, v]) => v > 0).map(([k, v]) => `${nombres[k] || k} ${v.toLocaleString('es-CO', { maximumFractionDigits: 2 })}`).join(' · ');
  const cuando = r?.proxima ? new Date(r.proxima).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  const n = v => (v || 0).toLocaleString('es-CO', { maximumFractionDigits: 2 }), dias = r?.dias || 7, mad = r?.maduracionDias || 0;
  const plazo = mad ? `${dias} días, o hasta ${mad} en lo pagado con Lurs comprados` : `${dias} días`;
  const revision = r?.enRevisionUC ? ` ${n(r.enRevisionUC)} Lurs están en revisión del equipo: no se pierden, se liberan cuando se aprueben.` : '';
  info.innerHTML = `<details><summary><ion-icon name="lock-closed-outline" aria-hidden="true"></ion-icon> Pasan solos a retirables en ${plazo}${cuando ? ` · próxima: <b>${ugEsc(cuando)}</b>` : ''}</summary>
    <div style="margin-top:4px">Lo que ganas con ${de ? ugEsc(de) : 'regalos, Super Chat, apoyos y accesos'} (Lurs) espera ${plazo} por seguridad, por si un pago se devuelve. No tienes que hacer nada.${cuando ? ` El próximo ingreso (${n(r.proximaUC)} Lurs) se libera el ${ugEsc(cuando)}.` : ''}${revision}</div></details>`;
}

// Publicidad sin conciliar con el proveedor: todavía no es retirable (modulos/publicidad.js en el servidor)
function ecoPintarPubPendiente(usd) {
  const box = document.getElementById('eco-hero-extra'); if (!box) return;
  let info = document.getElementById('eco-pub-info');
  if (!usd) { info?.remove(); return; }
  if (!info) { info = document.createElement('div'); info.id = 'eco-pub-info'; info.className = 'eco-ret-info'; box.after(info); }
  info.innerHTML = `<details><summary><ion-icon name="hourglass-outline" aria-hidden="true"></ion-icon> Publicidad anterior por confirmar: <b>${(usd / 0.02).toLocaleString('es-CO', { maximumFractionDigits: 2 })} Lurs</b></summary>
    <div style="margin-top:4px">Lurveta ya no muestra publicidad. Lo que ganaste por visualizaciones antes de su retirada sigue pendiente hasta que Lurveta lo confirma con el informe de la red de anuncios. Lo confirmado pasa solo a Ganados; lo que la red no registró no se acredita. Mientras está pendiente no se puede retirar.</div></details>`;
}

function ecoRenderPubStats() {
  const el = document.getElementById('eco-pubstats'); if (!el) return;
  const badge = document.getElementById('eco-pub-rango');
  if (!_ecoStats) { el.innerHTML = LS.get('token') ? '<div class="lve-sk" style="height:140px"></div>' : '<div class="lvc-empty sm"><p>Inicia sesión para ver tus estadísticas</p></div>'; return; }
  if (badge) badge.textContent = `${_ecoStats.dias} días`;
  const reps = Object.fromEntries(_ecoMias().map(i => [i._id, i.reportes || 0]));
  const ps = _ecoStats.publicaciones.map(p => ({ ...p, reportes: reps[p.id] || 0 }));
  if (!ps.length) { el.innerHTML = '<div class="lvc-empty"><ion-icon name="cloud-upload-outline" aria-hidden="true"></ion-icon><p>Publica tu primer contenido y aquí verás sus vistas, descargas, apoyos y ganancias día a día.</p></div>'; return; }
  const clave = { descargas: 'descargas', vistas: 'vistas', ganancias: 'gananciaUsd', apoyos: 'apoyos' }[_ecoPsOrden];
  const orden = [...ps].sort((a, b) => (b[clave] - a[clave]) || (b.totalDescargas - a.totalDescargas));
  const t = _ecoStats.totales, f = n => pfFmt(Math.round(n || 0)), uc = usd => (usd / 0.02).toLocaleString('es-CO', { maximumFractionDigits: usd < 0.2 ? 2 : 0 });
  const estado = { pendiente: '<span class="lvc-tag warn">En revisión</span>', rechazado: '<span class="lvc-tag bad">Rechazada</span>' };
  const linea = serie => { const s = serie.slice(-30), m = Math.max(...s, 1), n = s.length; if (!s.some(Boolean)) return ''; const p = s.map((v, i) => `${(i / Math.max(1, n - 1) * 100).toFixed(1)},${(28 - v / m * 24).toFixed(1)}`).join(' ');
    return `<svg class="lvc-ps-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polyline points="0,30 ${p} 100,30" fill="currentColor" fill-opacity=".14" stroke="none"/><polyline points="${p}" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`; };
  el.innerHTML = `
    <div class="lvc-ps-tot">
      <div><span>Vistas</span><b>${f(t.vistas)}</b></div><div><span>Descargas</span><b>${f(t.descargas)}</b></div>
      <div><span>Apoyos</span><b>${f(t.apoyos)}</b></div><div class="gan"><span>Lurs ganados</span><b>${uc(t.gananciaUsd)}</b></div>
    </div>
    <div class="lvc-ps-ord" role="group" aria-label="Ordenar">${[['descargas', 'Más descargadas'], ['vistas', 'Más vistas'], ['ganancias', 'Más ganancias'], ['apoyos', 'Más apoyadas']].map(([k, l]) => `<button type="button" data-o="${k}" aria-pressed="${k === _ecoPsOrden}">${l}</button>`).join('')}</div>
    <ul class="lvc-ps-list">${orden.slice(0, 50).map(p => {
      const conv = p.vistas ? Math.round(p.descargas / p.vistas * 100) : null;
      const img = /^https:\/\//.test(p.image || '') ? `<img src="${ugEsc(p.image)}" alt="" loading="lazy" onerror="this.remove()">` : '';
      return `<li><button type="button" class="lvc-ps" data-id="${ugEsc(p.id)}">
        <span class="lvc-thumb" style="--c:${ECO_CAT_COL[p.category] || '#9eadaf'}"><ion-icon name="${ECO_CAT_IC[p.category] || 'cube-outline'}" aria-hidden="true"></ion-icon>${img}</span>
        <span class="lvc-ps-t"><b>${ugEsc(p.title || 'Sin título')}</b><small>${ugEsc(catLabel(p.category))} · ${f(p.totalDescargas)} en total${conv !== null ? ` · ${conv}% de las vistas descargan` : ''}</small>${estado[p.status] || ''}${p.reportes ? `<span class="lvc-tag bad">${p.reportes} reporte${p.reportes === 1 ? '' : 's'}</span>` : ''}</span>
        <span class="lvc-ps-m"><span><b>${f(p.vistas)}</b><small>vistas</small></span><span><b>${f(p.descargas)}</b><small>descargas</small></span><span><b>${f(p.apoyos)}</b><small>apoyos</small></span><span class="gan"><b>${uc(p.gananciaUsd)}</b><small>Lurs</small></span></span>
        ${linea(p.serie)}
      </button></li>`; }).join('')}</ul>
    <p class="lve-note">Las ganancias incluyen lo que aún está en retención.</p>`;
  el.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { _ecoPsOrden = b.dataset.o; ecoRenderPubStats(); });
  el.querySelectorAll('.lvc-ps').forEach(x => x.onclick = () => ecoAbrir(x.dataset.id));
}


// ── Referidos: enlace de invitación ?ref=usuario (se recuerda 30 días para el registro) ──
(function ugRef() {
  try {
    const ref = (new URLSearchParams(location.search).get('ref') || '').replace(/[^\w.-]/g, '').slice(0, 40);
    if (!ref) return;
    localStorage.setItem('ug_ref', JSON.stringify({ c: ref, t: Date.now() }));
    if (window.UG_INVITADO) setTimeout(() => toast(`🎁 @${ref} te invitó: crea tu cuenta gratis y recibe Lurs de bienvenida`, 5000), 2500);
  } catch (_) {}
})();

(function () {
  'use strict';
  const raiz = document.getElementById('new-view');
  if (!raiz) return;
  const $ = sel => raiz.querySelector(sel);
  const cuerpo = $('#ugn-cuerpo'), compositor = $('#editorial-composer');
  const lector = $('#editorial-reader'), secundario = $('#editorial-action');
  const lectorCuerpo = $('#editorial-reader-body'), accionCuerpo = $('#editorial-action-body');
  const filtros = { todo: 'Para ti', siguiendo: 'Siguiendo', explorar: 'Explorar', populares: 'Tendencias', recientes: 'Recientes', guardados: 'Guardados' };
  const estados = new Map(), entradas = new Map();
  const params = new URLSearchParams(location.search);
  let filtro = Object.hasOwn(filtros, params.get('vista')) ? params.get('vista') : 'todo';
  let tema = params.get('tema') || '', consulta = params.get('qEditorial') || '', sitios = null, tematicas = [], recomendaciones, lecturaActual;
  let abierto = false, secuencia = 0, respondido = null, perfilActual, volverA;
  const cabeza = n => `<ion-icon name="${n}" aria-hidden="true"></ion-icon>`;
  const yo = () => LS.get('user_admin').toLowerCase();
  const clave = () => `${filtro}:${tema}:${consulta}`;
  const nuevoEstado = () => ({ ids: [], siguiente: null, cargado: false, cargando: false, error: '' });
  const estado = () => { if (!estados.has(clave())) estados.set(clave(), nuevoEstado()); return estados.get(clave()); };
  const esc = escH;
  let avisoTimer;
  function aviso(texto) {
    const el = $('#editorial-toast');
    el.textContent = texto; el.hidden = false;
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => { el.hidden = true; }, 4200);
  }
  function segura(v) {
    try {
      const url = new URL(v);
      return (url.protocol === 'https:' || (url.protocol === 'http:' && url.origin === location.origin)) ? url.href : '';
    } catch (_) { return ''; }
  }
  const etiqueta = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const fecha = v => v ? new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(v)) : '';
  const numero = n => new Intl.NumberFormat('es', { notation: 'compact' }).format(n || 0);
  const enlaceComunidad = (tipo, id) => {
    const url = new URL('/public/biblioteca.html', location.origin);
    url.searchParams.set('tab', 'new');
    url.searchParams.set(tipo, id);
    return url.href;
  };
  const avatar = (usuario, src) => segura(src) ? `<img class="editorial-avatar" src="${esc(segura(src))}" alt="" loading="lazy">`
    : `<span class="editorial-avatar" aria-hidden="true">${esc((usuario || '?').split(/[ _-]/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase())}</span>`;
  const imagen = (src, clase = '', alt = '') => segura(src) ? `<img class="${clase}" src="${esc(segura(src))}" alt="${esc(alt)}" loading="lazy" decoding="async">` : '';
  const foto = (src, clase = '') => imagen(src, clase);
  const boton = (accion, label, icono, atributos = '') => `<button type="button" data-editorial="${accion}" aria-label="${esc(label)}" title="${esc(label)}" ${atributos}>${cabeza(icono)}</button>`;

  async function api(ruta, metodo = 'GET', data) {
    const token = LS.get('token');
    const r = await fetch(API_URL + ruta, { method: metodo, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(data ? { 'Content-Type': 'application/json' } : {}) }, body: data ? JSON.stringify(data) : undefined });
    const d = await r.json();
    if (!r.ok || d.success === false) throw Object.assign(new Error(d.error || 'No se pudo completar. Inténtalo de nuevo.'), { code: d.code });
    return d;
  }

  function adjuntos(e, videoActivo) {
    return (e.media || []).map(m => {
      if (m.tipo === 'imagen') return foto(m.url, 'editorial-photo');
      if (m.tipo === 'galeria') return `<div class="editorial-gallery">${m.urls.map(u => foto(u, 'editorial-photo')).join('')}</div>`;
      if (m.tipo !== 'video' || !/^[\w-]{11}$/.test(m.id)) return '';
      return videoActivo
        ? `<iframe class="editorial-video" src="https://www.youtube-nocookie.com/embed/${m.id}" title="Vídeo de YouTube" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe>`
        : `<button type="button" class="editorial-video-link" data-editorial="leer" data-id="${e.id}">${cabeza('play-circle-outline')} Ver vídeo de YouTube</button>`;
    }).join('');
  }

  function tarjetaEnlace(e) {
    const link = e.enlace, url = segura(link?.url);
    if (!url) return '';
    const host = new URL(url).hostname;
    return `<a class="editorial-link-card" href="${esc(url)}" target="_blank" rel="ugc nofollow noopener noreferrer">
      ${foto(link.imagen, 'editorial-link-image')}<span><small>${esc(host)}</small><strong>${esc(link.titulo || host)}</strong>
      ${link.descripcion ? `<span>${esc(link.descripcion)}</span>` : ''}</span>${cabeza('open-outline')}</a>`;
  }

  function articulo(e, lectura) {
    const titulo = esc(e.titulo);
    const cuerpo = `<h${lectura ? 1 : 3}>${titulo}</h${lectura ? 1 : 3}>
      ${e.resumen ? `<p>${esc(e.resumen)}</p>` : ''}`;
    const portada = foto(e.portada, 'editorial-cover');
    if (lectura) return `<div class="editorial-article-title">${cuerpo}</div>${portada}`;
    return `<a class="editorial-article-link${portada ? ' con-portada' : ''}" href="${esc(enlaceComunidad('publicacion', e.id))}" data-editorial="leer" data-id="${e.id}">${portada}<div class="editorial-article-title">${cuerpo}</div></a>`;
  }

  function controles(e) {
    const datos = `data-id="${e.id}"`;
    return `<footer class="editorial-controls">
      <button type="button" data-editorial="gusta" ${datos} aria-pressed="${e.meGusta}" aria-label="Me gusta">${cabeza(e.meGusta ? 'heart' : 'heart-outline')}<span>${numero(e.gusta)}</span></button>
      <button type="button" data-editorial="conversar" ${datos} aria-label="Comentarios">${cabeza('chatbubble-outline')}<span>${numero(e.comentarios)}</span></button>
      <button type="button" data-editorial="republicar" ${datos} aria-label="Republicar">${cabeza('repeat-outline')}<span>${numero(e.republicaciones)}</span></button>
      ${boton('guardar', 'Guardar', e.guardada ? 'bookmark' : 'bookmark-outline', `${datos} aria-pressed="${e.guardada}"`)}
      ${boton('compartir', 'Compartir', 'share-outline', datos)}
      <details class="editorial-menu"><summary aria-label="Más acciones">${cabeza('ellipsis-horizontal')}</summary>
        <div><button type="button" data-editorial="copiar" ${datos}>Copiar enlace</button>${e.propia ? `${e.tipo !== 'entrada' ? `<button type="button" data-editorial="borrar" ${datos}>Eliminar</button>` : ''}`
          : `<button type="button" data-editorial="reportar" ${datos}>Reportar</button><button type="button" data-editorial="silenciar" ${datos}>Silenciar autor</button><button type="button" data-editorial="bloquear" ${datos}>Bloquear autor</button>`}</div>
      </details>
    </footer>`;
  }

  function presentacion(e, lectura = false, cita = false) {
    const esArticulo = e.tipo === 'entrada';
    const destacado = e.destacada || !!recomendaciones?.destacadas?.some(x => x.id === e.id);
    const perfil = enlaceComunidad('perfilBlog', e.blogId);
    return `<article class="editorial-post ${esArticulo ? 'editorial-article' : 'editorial-note'}${destacado ? ' editorial-featured' : ''}" data-publicacion="${e.id}">
      <div class="editorial-byline">
        <a class="editorial-who" href="${esc(perfil)}" data-editorial="perfil" data-id="${e.blogId}">${avatar(e.blog, e.avatar)}
          <span><strong>${esc(e.blog)}</strong><small>@${esc(e.usuario)} · <time>${esc(fecha(e.fecha))}</time></small></span></a>
        ${!cita && !e.propia ? `<button type="button" class="editorial-follow" data-editorial="seguir-blog" data-id="${e.blogId}" aria-pressed="${e.sigoBlog}">${e.sigoBlog ? 'Siguiendo' : 'Seguir blog'}</button>` : ''}
      </div>
      ${e.tipo === 'republicacion' ? '<small class="editorial-type">Republicación</small>' : ''}
      ${esArticulo ? articulo(e, lectura) : `${e.texto ? `<p class="editorial-note-text">${esc(e.texto)}</p>` : ''}${adjuntos(e, lectura)}${tarjetaEnlace(e)}`}
      ${e.original ? `<div class="editorial-original">${presentacion(e.original, false, true)}
        <button type="button" class="editorial-inline" data-editorial="leer" data-id="${e.original.id}">Abrir publicación original</button></div>` : ''}
      <div class="editorial-post-meta">
        ${destacado ? '<span>Destacado</span>' : ''}${esArticulo ? `<span>${e.lectura} min de lectura</span>` : ''}
        ${(e.temas?.slice(0, 1) || []).map(t => `<button type="button" data-editorial="tema" data-tema="${etiqueta(t)}">${esc(t)}</button>`).join('')}
        ${(e.etiquetas || []).slice(0, 2).map(t => `<button type="button" data-editorial="tema" data-tema="${etiqueta(t)}">#${esc(t)}</button>`).join('')}
      </div>
      ${cita ? '' : controles(e)}
    </article>`;
  }

  function guardarEntrada(e) {
    if (e.original) guardarEntrada(e.original);
    entradas.set(e.id, e);
    return e.id;
  }

  function aside() {
    const lista = estado().ids.map(id => entradas.get(id));
    const blogs = [...new Map(lista.filter(e => !e.propia && !e.sigoBlog).map(e => [e.blogId, e])).values()].slice(0, 4);
    const temas = [...new Set(lista.flatMap(e => e.temas))].slice(0, 7);
    const destacados = recomendaciones?.destacadas?.length ? recomendaciones.destacadas : recomendaciones?.populares || [];
    const sugeridas = (destacados.length ? destacados : recomendaciones?.nexus || []).slice(0, 3);
    $('#editorial-aside').innerHTML = (blogs.length ? `<section><h2>Blogs para seguir</h2>${blogs.map(e => `<div class="editorial-aside-person"><a href="${esc(enlaceComunidad('perfilBlog', e.blogId))}" data-editorial="perfil" data-id="${e.blogId}">${avatar(e.blog, e.avatar)}<span><b>${esc(e.blog)}</b><small>@${esc(e.usuario)}</small></span></a><button type="button" data-editorial="seguir-blog" data-id="${e.blogId}" class="editorial-follow">Seguir</button></div>`).join('')}</section>` : '')
      + (temas.length ? `<section><h2>Temáticas</h2><div class="editorial-tags">${temas.map(t => `<button type="button" data-editorial="tema" data-tema="${etiqueta(t)}">${esc(t)}</button>`).join('')}</div></section>` : '')
      + (destacados.length ? `<section><h2>Lecturas destacadas</h2>${destacados.map(e => `<a class="editorial-aside-article" href="${esc(segura(e.url))}" data-editorial="leer" data-id="${e.id}"><b>${esc(e.titulo)}</b><small>${esc(e.blog)}</small></a>`).join('')}</section>` : '');
  }

  const requiereSesion = () => ['guardados', 'siguiendo'].includes(filtro) && !ugSesion();
  function pintar() {
    const s = estado();
    raiz.querySelectorAll('[data-ugn]').forEach(b => {
      if (b.dataset.ugn === filtro) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    $('#editorial-current').textContent = consulta ? `Resultados para «${consulta}»` : filtros[filtro];
    $('#editorial-progress').textContent = s.cargando ? 'Cargando…' : s.error;
    const el = $('#editorial-topics');
    el.hidden = filtro !== 'explorar' && !tema;
    el.innerHTML = el.hidden ? '' : `<div class="editorial-tags"><button type="button" data-editorial="tema" data-tema="" aria-pressed="${!tema}">Todas</button>${tematicas.map(t => `<button type="button" data-editorial="tema" data-tema="${etiqueta(t)}" aria-pressed="${etiqueta(t) === tema}">${esc(t)}</button>`).join('')}</div>`;
    const mas = $('#editorial-more');
    mas.hidden = !(s.siguiente || s.error); mas.disabled = s.cargando;
    mas.textContent = s.error ? 'Reintentar' : 'Cargar más';
    if (requiereSesion()) {
      cuerpo.innerHTML = `<div class="editorial-empty"><p>Inicia sesión para ver ${filtro === 'guardados' ? 'tus publicaciones guardadas' : 'los blogs y autores que sigues'}.</p><a class="editorial-secondary" href="${esc(ugUrlLogin(false))}">Iniciar sesión</a></div>`;
    } else if (!s.ids.length) {
      cuerpo.innerHTML = s.cargando ? '<div class="editorial-skeleton" aria-hidden="true"></div>'
        : s.cargado ? '<div class="editorial-empty">Todavía no hay publicaciones en esta sección.</div>' : '';
    } else {
      cuerpo.innerHTML = s.ids.map(id => presentacion(entradas.get(id))).join('');
    }
    aside();
  }

  async function cargar({ reiniciar = false } = {}) {
    if (requiereSesion()) return pintar();
    if (reiniciar) estados.set(clave(), nuevoEstado());
    const k = clave(), s = estado();
    if (s.cargando || (s.cargado && !s.siguiente && !s.error)) return pintar();
    s.cargando = true; s.error = '';
    pintar();
    try {
      const q = new URLSearchParams({ vista: filtro, ...(tema ? { tema } : {}), ...(consulta ? { q: consulta } : {}), ...(s.siguiente ? { cursor: s.siguiente } : {}) });
      const d = await api('/blogs/descubrir?' + q);
      s.ids = [...new Set([...s.ids, ...d.entradas.map(guardarEntrada)])];
      s.siguiente = d.siguiente; s.cargado = true;
    } catch (e) { if (e.code === 'CURSOR_CADUCADO' && s.siguiente) { s.siguiente = null; s.cargado = false; s.ids = []; s.error = 'El feed se actualizó. Pulsa Reintentar para cargarlo de nuevo.'; } else s.error = e.message || 'No se pudo cargar el feed.'; }
    finally { s.cargando = false; if (clave() === k) pintar(); }
  }

  async function autorizar(peticion) {
    if (!ugSesion()) {
      if (lector.open) miniFormulario('Inicia sesión para participar', `<p><a class="editorial-primary" href="${esc(ugUrlLogin(false))}">Iniciar sesión</a></p>`, 'Volver', async () => {});
      else ugPedirSesion(peticion);
      return false;
    }
    return true;
  }

  const tituloSitio = b => /^upgames\s+news$/i.test(String(b.titulo || '').trim()) ? 'Mi sitio editorial' : b.titulo;
  async function misSitios(actualizar = false) {
    if (!ugSesion()) { sitios = null; return []; }
    if (!sitios || actualizar) {
      const d = await api('/blogs/mios');
      sitios = d.blogs.filter(b => b.estado === 'activo' && b.visibilidad === 'publico');
    }
    const eleccion = compositor.elements.blog.value;
    compositor.elements.blog.innerHTML = sitios.length ? sitios.map(b => `<option value="${b.id}">${esc(tituloSitio(b))}</option>`).join('')
      : '<option value="">Crea un sitio público</option>';
    if (sitios.some(b => b.id === eleccion)) compositor.elements.blog.value = eleccion;
    const gestionar = $('#editorial-manage-site');
    if (gestionar) { gestionar.href = compositor.elements.blog.value ? './blog.html?vista=ajustes&sitio=' + encodeURIComponent(compositor.elements.blog.value) : './blog.html?crear=1'; gestionar.textContent = compositor.elements.blog.value ? 'Gestionar sitio' : 'Crear sitio'; }
    return sitios;
  }

  compositor.elements.blog.addEventListener('change', () => { const a = $('#editorial-manage-site'); if (a) a.href = './blog.html?vista=ajustes&sitio=' + encodeURIComponent(compositor.elements.blog.value); });
  function mensajeCompositor(t, crear) {
    const el = $('#editorial-compose-status');
    el.textContent = t; el.hidden = !t;
    if (crear) el.insertAdjacentHTML('beforeend', ' <a href="./blog.html?crear=1">Crear sitio</a>');
  }
  compositor.elements.archivos.addEventListener('change', async ev => {
    const campo = ev.currentTarget;
    const archivos = [...campo.files].slice(0, 4);
    if (!archivos.length || !(await autorizar('adjuntar imágenes'))) { campo.value = ''; return; }
    const publicar = compositor.querySelector('[type=submit]');
    if (publicar.disabled) return;
    campo.disabled = publicar.disabled = true;
    mensajeCompositor('Subiendo imágenes…');
    try {
      const urls = compositor.elements.imagenes.value.split('\n').map(v => v.trim()).filter(Boolean);
      for (const archivo of archivos.slice(0, Math.max(0, 4 - urls.length))) {
        urls.push(await window.UGBlogSubirImagen(archivo, () => api('/upload/sign?folder=covers')));
        compositor.elements.imagenes.value = urls.join('\n');
      }
      mensajeCompositor('Imágenes adjuntas.');
    } catch (err) { mensajeCompositor(err.message); }
    finally { campo.value = ''; campo.disabled = publicar.disabled = false; }
  });
  compositor.addEventListener('submit', async e => {
    e.preventDefault();
    if (!(await autorizar('publicar una nota'))) return;
    const publicar = compositor.querySelector('[type=submit]');
    if (publicar.disabled) return;
    publicar.disabled = true; mensajeCompositor('');
    try {
      if (!(await misSitios(true)).length) return mensajeCompositor('Necesitas un sitio público como identidad editorial.', true);
      const f = Object.fromEntries(new FormData(compositor));
      const imagenes = f.imagenes.split('\n').map(x => x.trim()).filter(Boolean);
      const enlace = f.url ? { url: f.url, titulo: f.titulo, descripcion: f.descripcion, imagen: f.imagen } : null;
      await api('/blogs/comunidad/notas', 'POST', { blog: f.blog, texto: f.texto, imagenes, video: f.video.trim(), enlace, etiquetas: [f.tematica, f.etiquetas].filter(Boolean).join(', ').slice(0, 220), alcance: f.alcance });
      compositor.reset();
      estados.clear();
      elegir('recientes', '');
      mensajeCompositor('Nota publicada.');
    } catch (err) { mensajeCompositor(err.message); }
    finally { publicar.disabled = false; }
  });

  const buscador = document.getElementById('editorial-search');
  buscador.elements.q.value = consulta;
  buscador.addEventListener('submit', e => {
    e.preventDefault();
    elegir('explorar', '', buscador.elements.q.value.trim());
  });

  function elegir(nueva, etiquetaTema = '', busqueda = '') {
    ocultarLectura();
    filtro = nueva; tema = etiquetaTema; consulta = busqueda; buscador.elements.q.value = busqueda;
    const u = new URL(location.href);
    u.searchParams.set('tab', 'new'); u.searchParams.set('vista', filtro);
    if (tema) u.searchParams.set('tema', tema); else u.searchParams.delete('tema');
    if (consulta) u.searchParams.set('qEditorial', consulta); else u.searchParams.delete('qEditorial');
    history.replaceState(history.state, '', u);
    if (estado().cargado) pintar(); else cargar();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function abrirDialogo(tipo, id, desdeHistorial) {
    if (!lector.open) {
      volverA = document.activeElement;
      lector.showModal();
    }
    if (!desdeHistorial) {
      const u = new URL(location.href);
      u.searchParams.set('tab', 'new');
      u.searchParams.delete('perfilBlog'); u.searchParams.delete('publicacion');
      u.searchParams.set(tipo, id);
      const previo = history.state?.blogReader;
      history[previo ? 'replaceState' : 'pushState']({ ...history.state, blogReader: true }, '', u);
    }
    $('#editorial-reader-title').textContent = tipo === 'perfilBlog' ? 'Perfil editorial' : 'Lectura';
    lectorCuerpo.innerHTML = '<div class="editorial-empty">Cargando…</div>';
    lector.scrollTop = 0;
    return ++secuencia;
  }

  function ocultarLectura() {
    if (!lector.open) return;
    secuencia++; lecturaActual = null; perfilActual = null; respondido = null;
    lector.close();
    volverA?.focus({ preventScroll: true });
  }

  function cerrarLectura() {
    ocultarLectura();
    if (history.state?.blogReader) history.back();
    else {
      const url = new URL(location.href);
      url.searchParams.delete('perfilBlog'); url.searchParams.delete('publicacion');
      history.replaceState(history.state, '', url);
    }
  }
  lector.addEventListener('cancel', e => { e.preventDefault(); cerrarLectura(); });

  async function leer(id, conversar = false, desdeHistorial = false) {
    const n = abrirDialogo('publicacion', id, desdeHistorial);
    lecturaActual = null; perfilActual = null; respondido = null;
    try {
      const d = await api('/blogs/comunidad/publicaciones/' + id);
      if (n !== secuencia) return;
      const e = d.entrada;
      guardarEntrada(e); lecturaActual = e.id;
      lectorCuerpo.innerHTML = presentacion(e, true)
        + (d.contenido ? `<div class="editorial-reading-text">${d.contenido}</div>` : '')
        + (e.tipo === 'entrada' || e.url !== enlaceComunidad('publicacion', id) ? `<p class="editorial-original-link"><a href="${esc(segura(e.url))}" ${d.externa ? 'target="_blank" rel="noopener noreferrer"' : ''}>${d.externa ? 'Leer en el dominio original' : e.tipo === 'entrada' ? 'Ir al artículo original' : 'Ver en el sitio'} ${cabeza('open-outline')}</a></p>` : '')
        + `<section id="editorial-conversation"><h2>Conversación</h2><div role="status" id="editorial-comments-status"></div><div id="editorial-comments"></div>
          <form id="editorial-comment-form"><span id="editorial-reply" hidden></span><textarea name="texto" required maxlength="500" rows="2" aria-label="Comentario" placeholder="Escribe un comentario"></textarea><button type="submit" class="editorial-primary">Comentar</button></form></section>`;
      cargarComentarios(id);
      if (conversar) $('#editorial-conversation').scrollIntoView({ block: 'start' });
    } catch (e) {
      if (n === secuencia) lectorCuerpo.textContent = e.message;
    }
  }

  async function cargarComentarios(id) {
    try {
      const d = await api('/blogs/comentarios/' + id);
      if (lecturaActual !== id) return;
      const porId = new Map(d.comentarios.map(c => [c.id, c]));
      $('#editorial-comments-status').textContent = '';
      $('#editorial-comments').innerHTML = d.comentarios.length ? d.comentarios.map(c =>
        `<div class="editorial-comment${c.padre ? ' editorial-reply' : ''}">${avatar(c.usuario, c.avatar)}<div><b>@${esc(c.usuario)}</b><small> · ${esc(fecha(c.fecha))}</small>
          ${c.padre && porId.get(c.padre) ? `<small class="editorial-reply-to">En respuesta a @${esc(porId.get(c.padre).usuario)}</small>` : ''}<p>${esc(c.texto)}</p>
          <button type="button" class="editorial-inline" data-editorial="responder" data-id="${c.id}" data-autor="${esc(c.usuario)}">Responder</button>
          ${yo() === c.usuario || yo() === d.dueno ? `<button type="button" class="editorial-inline" data-editorial="borrar-comentario" data-id="${c.id}">Eliminar</button>` : ''}</div></div>`).join('')
        : '<p class="editorial-muted">Empieza la conversación.</p>';
    } catch (e) {
      if (lecturaActual !== id) return;
      $('#editorial-comments-status').innerHTML = `${esc(e.message)} <button class="editorial-inline" type="button" data-editorial="comentarios">Reintentar</button>`;
    }
  }

  async function perfil(id, desdeHistorial = false) {
    const n = abrirDialogo('perfilBlog', id, desdeHistorial);
    lecturaActual = null;
    try {
      const [{ perfil: p }, d] = await Promise.all([api('/blogs/comunidad/perfiles/' + id), api('/blogs/comunidad/feed?vista=perfil&blog=' + id)]);
      if (n !== secuencia) return;
      perfilActual = { ...p, siguiente: d.siguiente };
      lectorCuerpo.innerHTML = `<div class="editorial-profile">${foto(p.portada, 'editorial-profile-cover')}
        ${avatar(p.titulo, p.avatar)}<h1>${esc(p.titulo)}</h1><p>@${esc(p.usuario)} · ${numero(p.seguidores)} seguidores del blog · ${numero(p.seguidoresAutor)} del autor</p>
        ${p.descripcion ? `<p>${esc(p.descripcion)}</p>` : ''}${p.bio ? `<p>${esc(p.bio)}</p>` : ''}
        <div class="editorial-profile-actions"><a class="editorial-secondary" href="${esc(segura(p.url))}">Visitar sitio ${cabeza('open-outline')}</a>
        ${p.propia ? '' : `<button class="editorial-primary" type="button" data-editorial="seguir-blog" data-id="${p.id}" aria-pressed="${p.sigoBlog}">${p.sigoBlog ? 'Siguiendo blog' : 'Seguir blog'}</button>
        <button class="editorial-secondary" type="button" data-editorial="seguir-autor" data-autor="${esc(p.usuario)}" aria-pressed="${p.sigoAutor}">${p.sigoAutor ? 'Siguiendo autor' : 'Seguir autor'}</button>
        ${p.sigoBlog ? `<label>Avisos <select id="editorial-frecuencia"><option value="cada-articulo">Cada artículo</option><option value="sin-avisos"${p.frecuencia === 'sin-avisos' ? ' selected' : ''}>Sin avisos</option></select></label>` : ''}`}
        </div><div class="editorial-tags">${p.temas.map(t => `<button data-editorial="tema" data-tema="${etiqueta(t)}">${esc(t)}</button>`).join('')}</div>
        <div class="editorial-profile-links">${p.enlaces.filter(a => segura(a.url)).map(a => `<a href="${esc(segura(a.url))}" rel="ugc noopener">${esc(a.texto)}</a>`).join('')}</div>
        </div>${p.destacadas?.length ? `<div class="editorial-profile-pinned"><h2>Destacadas</h2>${p.destacadas.map(e => `<a href="${esc(enlaceComunidad('publicacion', e.id))}" class="editorial-aside-article" data-editorial="leer" data-id="${e.id}">${esc(e.titulo)}</a>`).join('')}</div>` : ''}
        <h2 class="editorial-profile-publicaciones">Publicaciones</h2><div id="editorial-profile-feed">${d.entradas.length ? d.entradas.map(e => presentacion(entradas.get(guardarEntrada(e)))).join('') : '<p class="editorial-empty">Este sitio todavía no tiene publicaciones en la comunidad.</p>'}</div>
        <button class="editorial-secondary" type="button" data-editorial="mas-perfil" ${d.siguiente ? '' : 'hidden'}>Cargar más</button>`;
    } catch (e) {
      if (n === secuencia) lectorCuerpo.textContent = e.message;
    }
  }

  function abrirDesdeUrl(inicial = false) {
    const u = new URL(location.href);
    const tipo = ['publicacion', 'perfilBlog'].find(k => /^[a-f0-9]{24}$/.test(u.searchParams.get(k) || ''));
    if (!tipo) return ocultarLectura();
    const id = u.searchParams.get(tipo);
    const crearHistorial = inicial && !history.state?.blogReader;
    if (crearHistorial) {
      u.searchParams.delete('publicacion'); u.searchParams.delete('perfilBlog');
      history.replaceState(history.state, '', u);
    }
    return tipo === 'publicacion' ? leer(id, false, !crearHistorial) : perfil(id, !crearHistorial);
  }
  window.addEventListener('popstate', () => { if (raiz.classList.contains('active')) abrirDesdeUrl(); });

  function actualizarEntrada(e) {
    entradas.set(e.id, e);
    for (const el of raiz.querySelectorAll(`[data-publicacion="${e.id}"]`)) {
      const pie = el.querySelector(':scope > .editorial-controls');
      if (pie) pie.outerHTML = controles(e);
    }
  }

  function miniFormulario(titulo, campos, etiquetaBoton, fn) {
    accionCuerpo.innerHTML = `<form><h2>${esc(titulo)}</h2>${campos}<p role="status" class="editorial-muted"></p><div><button class="editorial-secondary" type="button" data-editorial="cancelar">Cancelar</button><button class="editorial-primary" type="submit">${esc(etiquetaBoton)}</button></div></form>`;
    secundario.showModal();
    const f = accionCuerpo.querySelector('form');
    f.onsubmit = async e => {
      e.preventDefault();
      const b = f.querySelector('[type=submit]'); b.disabled = true;
      try { await fn(Object.fromEntries(new FormData(f))); secundario.close(); }
      catch (err) { f.querySelector('[role=status]').textContent = err.message; }
      finally { b.disabled = false; }
    };
  }

  async function accion(a, b) {
    const id = b.dataset.id, e = entradas.get(id);
    if (a === 'adjuntos') {
      const campos = $('#editorial-attachments');
      campos.hidden = !campos.hidden;
      b.setAttribute('aria-expanded', String(!campos.hidden));
      if (!campos.hidden) compositor.elements.imagenes.focus();
      return;
    }
    if (a === 'tema') return elegir('explorar', b.dataset.tema);
    if (a === 'mas') return cargar();
    if (a === 'leer' || a === 'conversar') {
      if (a === 'conversar' && lecturaActual === id) return $('#editorial-conversation').scrollIntoView();
      return leer(id, a === 'conversar');
    }
    if (a === 'perfil') return perfil(id);
    if (a === 'volver') return cerrarLectura();
    if (a === 'cancelar') return secundario.close();
    if (a === 'comentarios') return cargarComentarios(lecturaActual);
    if (a === 'mas-perfil') {
      const p = perfilActual;
      const d = await api(`/blogs/comunidad/feed?vista=perfil&blog=${p.id}&cursor=${encodeURIComponent(p.siguiente)}`);
      if (perfilActual !== p) return;
      $('#editorial-profile-feed').insertAdjacentHTML('beforeend', d.entradas.map(x => presentacion(entradas.get(guardarEntrada(x)))).join(''));
      p.siguiente = d.siguiente; b.hidden = !p.siguiente;
      return;
    }
    if (a === 'compartir' || a === 'copiar') {
      const url = segura(e.url) || enlaceComunidad('publicacion', id);
      if (a === 'compartir' && navigator.share) {
        try { await navigator.share({ title: e.titulo || e.blog, url }); return; }
        catch (err) { if (err.name === 'AbortError') return; }
      }
      if (navigator.clipboard) { await navigator.clipboard.writeText(url); return aviso('Enlace copiado.'); }
      return miniFormulario('Compartir publicación', `<input value="${esc(url)}" readonly aria-label="Enlace para copiar">`, 'Cerrar', async () => {});
    }
    if (!(await autorizar('interactuar con la comunidad'))) return;
    if (a === 'responder') {
      respondido = id;
      const msg = $('#editorial-reply'); msg.hidden = false;
      msg.innerHTML = `Respondiendo a @${esc(b.dataset.autor)} <button type="button" class="editorial-inline" data-editorial="cancelar-respuesta">Cancelar</button>`;
      $('#editorial-comment-form textarea').focus();
      return;
    }
    if (a === 'cancelar-respuesta') { respondido = null; $('#editorial-reply').hidden = true; return; }
    if (a === 'borrar-comentario') {
      const idLectura = lecturaActual;
      await api(`/blogs/comentarios/${idLectura}/${id}`, 'DELETE');
      const publicacion = entradas.get(idLectura);
      if (publicacion) actualizarEntrada({ ...publicacion, comentarios: Math.max(0, publicacion.comentarios - 1) });
      return cargarComentarios(idLectura);
    }
    if (a === 'gusta' || a === 'guardar') {
      const d = await api(`/blogs/comunidad/publicaciones/${id}/interaccion`, 'PUT', { tipo: a, activo: a === 'gusta' ? !e.meGusta : !e.guardada });
      actualizarEntrada({ ...entradas.get(id), gusta: d.gusta, ...(a === 'gusta' ? { meGusta: d.activo } : { guardada: d.activo }) });
      if (a === 'guardar') {
        for (const k of estados.keys()) if (k.startsWith('guardados:')) estados.delete(k);
        if (filtro === 'guardados') cargar();
      }
      return;
    }
    if (a === 'seguir-blog') {
      const activo = b.getAttribute('aria-pressed') !== 'true';
      const d = await api(`/blogs/comunidad/perfiles/${id}/seguir`, 'PUT', { activo });
      for (const x of entradas.values()) if (x.blogId === id) x.sigoBlog = d.activo;
      for (const btn of raiz.querySelectorAll(`[data-editorial="seguir-blog"][data-id="${id}"]`)) {
        btn.setAttribute('aria-pressed', String(d.activo)); btn.textContent = d.activo ? 'Siguiendo' : 'Seguir blog';
      }
      for (const k of estados.keys()) if (k.startsWith('siguiendo:')) estados.delete(k);
      aside();
      if (perfilActual?.id === id) await perfil(id, true);
      return;
    }
    if (a === 'seguir-autor') {
      const d = await api(`/usuarios/toggle-seguir/${encodeURIComponent(yo())}/${encodeURIComponent(b.dataset.autor)}`, 'PUT');
      b.setAttribute('aria-pressed', String(!!d.siguiendo));
      b.textContent = d.siguiendo ? 'Siguiendo autor' : 'Seguir autor';
      for (const k of estados.keys()) if (k.startsWith('siguiendo:')) estados.delete(k);
      return;
    }
    if (a === 'republicar') {
      const mios = await misSitios(true);
      if (!mios.length) { mensajeCompositor('Crea un sitio público para republicar.', true); return aviso('Elige una identidad editorial en Mis blogs.'); }
      return miniFormulario('Republicar', `<label>Publicar como <select name="blog">${mios.map(b => `<option value="${b.id}">${esc(tituloSitio(b))}</option>`).join('')}</select></label>
        <label>Comentario opcional <textarea name="texto" maxlength="500" rows="3"></textarea></label>`, 'Republicar', async f => {
        await api(`/blogs/comunidad/publicaciones/${e.original?.id || id}/republicar`, 'POST', f);
        estados.clear(); elegir('recientes'); aviso('Publicación compartida.');
      });
    }
    if (a === 'reportar') return miniFormulario('Reportar publicación', '<label>Motivo <select name="motivo"><option>Spam</option><option>Estafa</option><option>Acoso</option><option>Contenido inapropiado</option><option>Otro</option></select></label><label>Detalles <textarea name="detalle" maxlength="300"></textarea></label>', 'Enviar reporte', async f => {
      await api(`/blogs/comunidad/publicaciones/${id}/reportar`, 'POST', f); aviso('Reporte recibido.');
    });
    if (a === 'silenciar' || a === 'bloquear') return miniFormulario(`${a === 'silenciar' ? 'Silenciar' : 'Bloquear'} @${e.usuario}`, '<p>Las publicaciones de esta persona se ocultarán en tu feed.</p>', a === 'silenciar' ? 'Silenciar' : 'Bloquear', async () => {
      const usuario = encodeURIComponent(e.usuario);
      if (a === 'silenciar') await api(`/blogs/comunidad/autores/${usuario}/silenciar`, 'PUT', { activo: true });
      else await api(`/chat/bloqueo/${usuario}`, 'POST');
      if (lector.open) cerrarLectura();
      estados.clear(); cargar(); aviso('Preferencia guardada.');
    });
    if (a === 'silenciados') {
      const { autores } = await api('/blogs/comunidad/silenciados');
      return miniFormulario('Autores silenciados', autores.length ? `<label>Volver a mostrar <select name="autor">${autores.map(u => `<option>${esc(u)}</option>`).join('')}</select></label>` : '<p>No tienes autores silenciados.</p>', autores.length ? 'Mostrar' : 'Cerrar', async f => {
        if (!f.autor) return;
        await api(`/blogs/comunidad/autores/${encodeURIComponent(f.autor)}/silenciar`, 'PUT', { activo: false });
        estados.clear(); cargar();
      });
    }
    if (a === 'borrar') return miniFormulario('Eliminar publicación', '<p>Se retirará de la comunidad y del sitio.</p>', 'Eliminar', async () => {
      await api(`/blogs/comunidad/publicaciones/${id}`, 'DELETE');
      if (lector.open) cerrarLectura();
      estados.clear(); cargar(); aviso('Publicación eliminada.');
    });
  }

  raiz.addEventListener('click', async ev => {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const f = ev.target.closest('[data-ugn]');
    if (f) return elegir(f.dataset.ugn);
    const b = ev.target.closest('[data-editorial]');
    if (!b || b.dataset.ocupado) return;
    ev.preventDefault(); b.dataset.ocupado = 'true';
    try { await accion(b.dataset.editorial, b); }
    catch (e) { aviso(e.message); }
    finally { delete b.dataset.ocupado; }
  });

  lectorCuerpo.addEventListener('submit', async ev => {
    if (ev.target.id !== 'editorial-comment-form') return;
    ev.preventDefault();
    if (!(await autorizar('comentar'))) return;
    const f = ev.target, b = f.querySelector('button[type=submit]'), id = lecturaActual;
    if (b.disabled) return;
    b.disabled = true;
    try {
      await api('/blogs/comentarios/' + id, 'POST', { texto: f.elements.texto.value, padre: respondido });
      const e = entradas.get(id);
      if (e) actualizarEntrada({ ...e, comentarios: e.comentarios + 1 });
      if (lecturaActual === id) {
        f.reset(); respondido = null; $('#editorial-reply').hidden = true;
        await cargarComentarios(id);
      }
    } catch (e) { aviso(e.message); }
    finally { b.disabled = false; }
  });

  lectorCuerpo.addEventListener('change', async e => {
    if (e.target.id !== 'editorial-frecuencia' || !perfilActual) return;
    const p = perfilActual, anterior = p.frecuencia, valor = e.target.value;
    try {
      const d = await api(`/blogs/comunidad/perfiles/${p.id}/seguir`, 'PUT', { activo: true, frecuencia: valor });
      p.frecuencia = d.frecuencia; aviso('Preferencia de avisos guardada.');
    } catch (err) { e.target.value = anterior; aviso(err.message); }
  });

  const mas = $('#editorial-more');
  if ('IntersectionObserver' in window) new IntersectionObserver(([v]) => {
    const s = estado();
    if (v.isIntersecting && !s.cargando && s.siguiente && !s.error) cargar();
  }, { rootMargin: '120px' }).observe(mas);

  window.UGNew = { abrir() {
    if (!abierto) {
      abierto = true;
      $('#editorial-muted').hidden = !ugSesion();
      $('#editorial-demo').hidden = !['localhost', '127.0.0.1'].includes(location.hostname);
      misSitios(true).then(l => { if (ugSesion() && !l.length) mensajeCompositor('Crea un sitio para publicar como autor.', true); }).catch(e => mensajeCompositor(e.message));
      api('/blogs/temas').then(d => { tematicas = d.TEMATICAS || []; pintar(); }).catch(() => {});
      api('/blogs/descubrir').then(d => { recomendaciones = d.secciones; pintar(); }).catch(() => {});
      abrirDesdeUrl(true);
    } else misSitios(true).catch(e => mensajeCompositor(e.message));
    if (estado().cargado) pintar(); else cargar();
  } };
})();