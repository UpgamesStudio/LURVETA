// ── NEXA · IA de Lurveta (nativa) ────────────────────────
// El nombre público es Nexa; los identificadores (nx*, /nexus/*, nx_hist_inv) se conservan.
// Nexus vive en el backend de Lurveta (/nexus/*): misma base de datos y
// servidor. Aquí solo está el chat: mensajes, tarjetas tocables y botones.
let nxOpen=false, nxExpanded=false;
const NX = { cargado:false, enviando:false, msgs:[] };   // msgs: [{rol, texto, items, acciones}]
// Tarjetas de bienvenida: cada una empieza una conversación real («duda» deja escribir la pregunta)
const NX_INICIOS = [
  ['Explorar', 'Lurveta', '¿Qué puedo hacer en Lurveta? Muéstrame por dónde empezar.', '<path d="M12 3l9 4.5-9 4.5-9-4.5z"/><path d="M3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5"/>'],
  ['Resolver', 'una duda', '', '<path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M9.8 8.6a2.3 2.3 0 1 1 3.3 2.1c-.7.4-1.1.8-1.1 1.6M12 14.6v.1"/>'],
  ['Aprender', 'algo nuevo', 'Quiero aprender algo nuevo. ¿Qué me recomiendas?', '<path d="M12 6.5C10.3 5.2 7.5 4.6 3.5 5v13c4-.4 6.8.2 8.5 1.5 1.7-1.3 4.5-1.9 8.5-1.5V5c-4-.4-6.8.2-8.5 1.5zM12 6.5v13"/>'],
];
const nxToken = () => { const t = LS.get('token'); return t && t !== 'null' && t.length > 20 ? t : ''; };
const nxHeaders = () => { const h = { 'Content-Type':'application/json' }; const t = nxToken(); if (t) h.Authorization = `Bearer ${t}`; return h; };

const nxEsModal = () => innerWidth < 900 || nxExpanded;
const nxMarcarModal = () => document.getElementById('nxPanel')?.setAttribute('aria-modal', nxEsModal());
let _nxFoco = null;   // quién tenía el foco al abrir: lo recupera al cerrar
function nxToggle() {
  if (nxOpen) return nxClose();
  if (!ugPedirSesion('usar Nexa')) return;
  nxOpen = true; _nxFoco = document.activeElement;
  nxCargarCuota();
  const panel = document.getElementById('nxPanel'), cab = document.getElementById('app-header')?.getBoundingClientRect();
  panel.style.setProperty('--nx-top', (cab && cab.height && cab.bottom > 0 ? Math.round(cab.bottom) + 8 : 0) + 'px');   // en móvil queda bajo la cabecera real de Lurveta
  panel.classList.add('open'); nxMarcarModal();
  document.body.style.overflow = innerWidth < 900 ? 'hidden' : '';   // en escritorio es una ventana flotante
  document.body.classList.add('nx-open');
  _clearNxFabBadge(); nxCargar();
  setTimeout(() => { if (nxOpen) (matchMedia('(pointer:coarse)').matches ? panel.querySelector('.nx-ibtn-x') : document.getElementById('nxInput'))?.focus({ preventScroll:true }); }, 300);
}
function nxClose() {
  if (!nxOpen) return;
  nxOpen=false;
  const panel = document.getElementById('nxPanel'), dentro = panel.contains(document.activeElement);
  panel.classList.remove('open');
  document.body.style.overflow = '';
  document.body.classList.remove('nx-open');
  if (dentro && _nxFoco?.isConnected) _nxFoco.focus({ preventScroll:true });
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
  return _nxCarga ||= (async () => {
    if (nxToken()) {
      try {
        const r = await fetchTimeout(`${API_URL}/nexus/historial`, 8000, { headers: nxHeaders() });
        if (r.ok) NX.msgs = [...((await r.json()).historial || []).slice(-24), ...NX.msgs];   // lo anterior primero; lo recién escrito se conserva
      } catch (_) {}
    } else NX.msgs = LS.getJSON('nx_hist_inv', []).slice(-20);
    NX.cargado = true;
    nxPintar(NX.enviando);
  })();
}
function nxGuardarLocal() { if (!nxToken()) LS.setJSON('nx_hist_inv', NX.msgs.slice(-20).map(m => ({ rol:m.rol, texto:m.texto, items:m.items||[], acciones:m.acciones||[] }))); }

async function nxNuevaConversacion() {
  if (NX.enviando || NX.borrando) return;
  if (nxToken()) {
    const btn = document.getElementById('nxNuevo');
    NX.borrando = true; if (btn) btn.disabled = true;
    try {
      await nxCargar();
      const r = await fetchTimeout(`${API_URL}/nexus/historial`, 8000, { method:'DELETE', headers:nxHeaders() });
      if (!r.ok) throw new Error('historial');
    } catch (_) { toast('No se pudo empezar un chat nuevo. Inténtalo otra vez.'); return; }   // la conversación sigue como estaba
    finally { NX.borrando = false; if (btn) btn.disabled = false; }
  }
  NX.msgs = []; nxGuardarLocal();
  nxPintar();
}

// Texto de Nexus → HTML seguro (negritas, listas y saltos de línea)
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
    : m.upsell ? `<div class="nx-msg nx-ia" data-nx-i="${i}"><div class="nx-bub">${escH(m.texto)}<div class="nx-upsell"><div class="nx-upsell-acc"><button type="button" class="uc" onclick="nxDesbloquear(this)">🪙 Más mensajes con UpCoins</button><button type="button" class="pr" onclick="nxIrPremium()">⭐ Premium: Nexa ilimitado</button></div><div class="nx-upsell-pago"></div></div></div></div>`
    : `<div class="nx-msg nx-ia${m.error ? ' nx-err' : ''}" data-nx-i="${i}"><div class="nx-bub">${nxFormato(m.texto)}</div>${nxTarjetas(m.items)}${nxBotones(m.acciones)}</div>`).join('');
  if (pensando) html += '<div class="nx-msg nx-ia"><div class="nx-bub nx-typing"><i></i><i></i><i></i></div></div>';
  box.innerHTML = html;
  // Primer mensaje: la bienvenida se contrae y se desvanece sobre la conversación (solo transform/opacity)
  // (va en .nx-body, fuera de la lista: si la respuesta llega enseguida, repintar no corta la salida)
  if (hola) { hola.classList.add('nx-sale'); box.parentElement.append(hola); setTimeout(() => hola.remove(), 520); }
  box.scrollTop = box.scrollHeight;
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
  if (!texto || NX.enviando || NX.borrando) return;
  NX.enviando = true;
  const carga = nxCargar();   // invitado: ya quedó cargado; con sesión se espera antes de pedir la respuesta
  window.dispatchEvent(new CustomEvent('ug:guia', { detail: 'nexus' }));
  const historialInv = nxToken() ? undefined : NX.msgs.filter(m => !m.error).slice(-10).map(m => ({ rol:m.rol, texto:m.texto }));
  NX.msgs.push({ rol:'user', texto });
  nxPintar(true);
  const input = document.getElementById('nxInput'), send = document.getElementById('nxSend');
  if (send) send.disabled = true;
  try {
    await carga;
    const r = await fetchTimeout(`${API_URL}/nexus/chat`, 60000, { method:'POST', headers:nxHeaders(), body: JSON.stringify({ mensaje:texto, historial:historialInv, contexto:{ ...nxContexto(), ...(extra || {}) } }) });
    const d = await r.json().catch(() => ({}));
    if (d.cuota) nxPintarCuota(d.cuota);
    if (r.status === 402 && d.code === 'IA_LIMITE') { NX.msgs.pop(); NX.msgs.push({ rol:'assistant', upsell:true, texto:d.error }); return; }
    if (!r.ok || !d.ok) throw new Error(d.error || 'Nexa no pudo responder ahora.');
    NX.msgs.push({ rol:'assistant', texto:d.texto, items:d.items || [], acciones:d.acciones || [] });
  } catch (e) {
    NX.msgs.push({ rol:'assistant', error:true, texto: e.name === 'AbortError' ? 'Tardé demasiado en responder. Inténtalo otra vez.' : (e.message || 'Sin conexión. Inténtalo otra vez.') });
  } finally {
    NX.enviando = false;
    if (send) send.disabled = false;
    nxGuardarLocal();
    nxPintar();
    if (!nxOpen) _showNxFabBadge();
  }
}

// ── Cuota de NEXUS: mensajes gratis del día, créditos y Premium ──
function nxPintarCuota(c) {
  const el = document.getElementById('nxCuota'); if (!el || !c) return;
  el.hidden = false; el.classList.toggle('prem', !!c.premium);
  el.innerHTML = c.premium ? '<span title="Ilimitado con el modelo más potente">⭐ <b>Nexa Premium</b></span>'
    : `<span><b>${c.restantesHoy}</b> de ${c.gratisDia} mensajes gratis hoy${c.creditos ? ` · <b>${c.creditos}</b> extra` : ''}</span><button type="button" onclick="nxIrPremium()">Nexa Premium</button>`;
}
function nxCargarCuota() {
  if (!nxToken()) return;
  fetch(`${API_URL}/nexus/cuota`, { headers: nxHeaders() }).then(r => r.ok ? r.json() : null).then(d => d?.ok && nxPintarCuota(d)).catch(() => {});
}
async function nxDesbloquear(btn) {
  const caja = btn.closest('.nx-upsell')?.querySelector('.nx-upsell-pago'); if (!caja) return;
  caja.innerHTML = '<div class="eco-spin"><ion-icon name="sync-outline"></ion-icon></div>';
  try { await ugPagosListo(); window.UGPagos.creditosIA(caja, { alComprar: () => { nxCargarCuota(); ugContadorUC(); } }); }
  catch (_) { caja.innerHTML = '<p style="font-size:.8rem">No se pudo cargar. Inténtalo de nuevo.</p>'; }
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
    if (['main', 'new', 'favs', 'economia', 'profile'].includes(a.valor)) switchTab(a.valor);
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
  form.addEventListener('submit', e => { e.preventDefault(); const t = input.value; input.value = ''; input.style.height = ''; nxEnviar(t); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  input.addEventListener('input', () => { input.style.height = ''; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; });
  box.addEventListener('click', e => {
    const sug = e.target.closest('[data-nx-sug]'); if (sug) return sug.dataset.nxSug ? nxEnviar(sug.dataset.nxSug) : (input.placeholder = 'Escribe tu duda…', input.focus());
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
  // Con Nexus abierto la barra inferior sigue visible: tocar otra pestaña lo cierra
  document.getElementById('bottom-nav')?.addEventListener('click', e => { if (nxOpen && e.target.closest('.nav-tab') && !e.target.closest('.nav-nexus')) nxClose(); }, true);
  // En móvil la cabecera real de Lurveta queda visible sobre Nexa: usar sus controles la cierra
  document.getElementById('app-header')?.addEventListener('click', () => { if (nxOpen && innerWidth < 900) nxClose(); }, true);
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

// Abre Nexus y le hace una pregunta en nombre del usuario (botones "Pregúntale a Nexa")
async function nexusPreguntar(texto) {
  if (!ugPedirSesion('preguntarle a Nexa')) return;
  const itemId = document.getElementById('detail-sheet')?.classList.contains('open') ? _viewItemId : null;
  if (typeof closeDetail === 'function' && document.getElementById('detail-sheet')?.classList.contains('open')) { try { closeDetail(); } catch (_) {} }
  if (!nxOpen) nxToggle();
  await nxCargar();
  nxEnviar(texto, itemId ? { itemId } : null);
}
window.nexusPreguntar = nexusPreguntar;

// Punto verde en el botón de Nexus cuando responde con el panel cerrado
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

