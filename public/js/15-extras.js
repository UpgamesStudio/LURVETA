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


// ── Live: punto rojo en el header si hay alguien transmitiendo ──
(function ugLiveDot() {
  const dot = document.getElementById('hdr-live-dot');   // punto del antiguo menú rápido (si existe)
  const revisar = () => {
    if (document.hidden) return;
    const tk = LS.get('token');
    fetch(`${API_URL}/live/activos`, tk ? { headers: { Authorization: `Bearer ${tk}` } } : {}).then(r => r.ok ? r.json() : null).then(d => {
      const n = d?.lives?.length || 0;
      ugPintarVivos(d?.lives || []);
      if (dot) dot.hidden = !n;
      dot?.closest('button')?.setAttribute('aria-label', n ? `Transmisiones en vivo · ${n} en vivo ahora` : 'Transmisiones en vivo');
    }).catch(() => {});
  };
  setTimeout(revisar, 2500);
  setInterval(revisar, 60000);
})();
// Franja "En vivo ahora" en Explorar: los que sigues primero, después por puntaje del servidor
function ugPintarVivos(lives) {
  const box = document.getElementById('ug-vivos'); if (!box) return;
  const l = [...lives].sort((a, b) => (b.sigo - a.sigo) || (b.puntaje - a.puntaje)).slice(0, 12);
  box.hidden = !l.length; if (!l.length) { box.innerHTML = ''; return; }
  const av = x => /^https:\/\//.test(x.avatar || '') ? `style="background-image:url('${ugEsc(x.avatar)}')"` : '';
  box.innerHTML = `<div class="ug-vivos-h"><b>En vivo ahora · ${l.length}</b><a href="./live.html">Ver todos →</a></div>
    <div class="ug-vivos-l">${l.map(x => `<a class="ug-vivo${x.sigo ? ' sigo' : ''}" href="./live.html?u=${encodeURIComponent(x.creador)}">
      ${x.promocionado ? '<i>🚀</i>' : ''}<span class="av" ${av(x)}>${x.avatar ? '' : ugEsc(String(x.creador).slice(0, 1).toUpperCase())}</span>
      <b>@${ugEsc(x.creador)}</b><small>${x.sigo ? '💚 Lo sigues · ' : ''}👁 ${pfFmt(x.espectadores || 0)} · ${ugEsc(x.titulo || '')}</small></a>`).join('')}</div>`;
}


// ── Economía: tienda de UpCoins con tarjeta o PayPal (carga el procesador solo al abrirla) ──
let _ugPagosJs = null;
const ugPagosListo = () => (_ugPagosJs = _ugPagosJs || new Promise((ok, ko) => {
  if (window.UGPagos) return ok();
  const s = document.createElement('script');
  s.src = './upgames-pagos.js?v=20261219c'; s.onload = ok; s.onerror = () => { _ugPagosJs = null; ko(); };
  document.head.appendChild(s);
}));
function ecoAbrirTienda() {
  if (!LS.get('token')) { ugPedirSesion('conseguir UpCoins'); return; }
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
const ECO_METODO = { tarjeta_mp: 'Tarjeta', paypal: 'PayPal', saldo: 'UpCoins', monedas: 'UpCoins', upcoins: 'UpCoins', '': '—' };
async function ecoCargarPlan(desplazar) {
  if (!LS.get('token')) return;
  if (desplazar) window.ecoSec?.('premium');   // Mi Premium vive en la sección Premium
  try { await window.LVE?.cargar?.(true); } catch (_) {}
}
// Enlace directo a Mi plan: biblioteca.html?plan=1 (desde el puente o el aviso de vencimiento)
if (new URLSearchParams(location.search).get('plan') === '1') {
  setTimeout(() => { try { switchTab('economia'); } catch (_) {} setTimeout(() => ecoCargarPlan(true), 600); }, 1500);
}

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
  const plazo = mad ? `${dias} días, o hasta ${mad} en lo pagado con UpCoins comprados` : `${dias} días`;
  const revision = r?.enRevisionUC ? ` ${n(r.enRevisionUC)} UC están en revisión del equipo: no se pierden, se liberan cuando se aprueben.` : '';
  info.innerHTML = `<details><summary><ion-icon name="lock-closed-outline" aria-hidden="true"></ion-icon> Pasan solos a retirables en ${plazo}${cuando ? ` · próxima: <b>${ugEsc(cuando)}</b>` : ''}</summary>
    <div style="margin-top:4px">Lo que ganas con ${de ? ugEsc(de) : 'regalos, Super Chat, apoyos y accesos'} (UC) espera ${plazo} por seguridad, por si un pago se devuelve. No tienes que hacer nada.${cuando ? ` El próximo ingreso (${n(r.proximaUC)} UC) se libera el ${ugEsc(cuando)}.` : ''}${revision}</div></details>`;
}

// Publicidad sin conciliar con el proveedor: todavía no es retirable (modulos/publicidad.js en el servidor)
function ecoPintarPubPendiente(usd) {
  const box = document.getElementById('eco-hero-extra'); if (!box) return;
  let info = document.getElementById('eco-pub-info');
  if (!usd) { info?.remove(); return; }
  if (!info) { info = document.createElement('div'); info.id = 'eco-pub-info'; info.className = 'eco-ret-info'; box.after(info); }
  info.innerHTML = `<details><summary><ion-icon name="hourglass-outline" aria-hidden="true"></ion-icon> Publicidad anterior por confirmar: <b>${(usd / 0.02).toLocaleString('es-CO', { maximumFractionDigits: 2 })} UC</b></summary>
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
      <div><span>Apoyos</span><b>${f(t.apoyos)}</b></div><div class="gan"><span>UC ganados</span><b>${uc(t.gananciaUsd)}</b></div>
    </div>
    <div class="lvc-ps-ord" role="group" aria-label="Ordenar">${[['descargas', 'Más descargadas'], ['vistas', 'Más vistas'], ['ganancias', 'Más ganancias'], ['apoyos', 'Más apoyadas']].map(([k, l]) => `<button type="button" data-o="${k}" aria-pressed="${k === _ecoPsOrden}">${l}</button>`).join('')}</div>
    <ul class="lvc-ps-list">${orden.slice(0, 50).map(p => {
      const conv = p.vistas ? Math.round(p.descargas / p.vistas * 100) : null;
      const img = /^https:\/\//.test(p.image || '') ? `<img src="${ugEsc(p.image)}" alt="" loading="lazy" onerror="this.remove()">` : '';
      return `<li><button type="button" class="lvc-ps" data-id="${ugEsc(p.id)}">
        <span class="lvc-thumb" style="--c:${ECO_CAT_COL[p.category] || '#9eadaf'}"><ion-icon name="${ECO_CAT_IC[p.category] || 'cube-outline'}" aria-hidden="true"></ion-icon>${img}</span>
        <span class="lvc-ps-t"><b>${ugEsc(p.title || 'Sin título')}</b><small>${ugEsc(catLabel(p.category))} · ${f(p.totalDescargas)} en total${conv !== null ? ` · ${conv}% de las vistas descargan` : ''}</small>${estado[p.status] || ''}${p.reportes ? `<span class="lvc-tag bad">${p.reportes} reporte${p.reportes === 1 ? '' : 's'}</span>` : ''}</span>
        <span class="lvc-ps-m"><span><b>${f(p.vistas)}</b><small>vistas</small></span><span><b>${f(p.descargas)}</b><small>descargas</small></span><span><b>${f(p.apoyos)}</b><small>apoyos</small></span><span class="gan"><b>${uc(p.gananciaUsd)}</b><small>UC</small></span></span>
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
    if (window.UG_INVITADO) setTimeout(() => toast(`🎁 @${ref} te invitó: crea tu cuenta gratis y recibe UpCoins de bienvenida`, 5000), 2500);
  } catch (_) {}
})();

