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
    : m.upsell ? `<div class="nx-msg nx-ia" data-nx-i="${i}"><div class="nx-bub">${escH(m.texto)}<div class="nx-upsell"><div class="nx-upsell-acc"><button type="button" class="uc" onclick="nxDesbloquear(this)">${m.code === 'IA_SIN_LURS' ? '🪙 Recargar Lurs' : '🪙 Seguir con Lurs'}</button><button type="button" class="pr" onclick="nxIrPremium()">⭐ Ver Premium</button></div><div class="nx-upsell-pago"></div></div></div></div>`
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
    el.innerHTML = `<span title="${escH(det)}">${c.premium ? '⭐ ' : ''}<b>Tu uso de Nexa</b> · te queda <b>${c.uso.queda} %</b>, se renueva ${hora(c.uso.primero.reinicio)}${c.creditos ? ` · <b>${c.creditos}</b> extra` : ''}${lurs}</span><small class="nx-cuota-det">${escH(det)}</small>${c.premium ? '' : '<button type="button" onclick="nxIrPremium()">Nexa Premium</button>'}`;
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

