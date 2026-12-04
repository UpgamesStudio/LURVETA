/* ══════════════════════════════════════════════════════════════════
   Lurveta · Centro económico (billetera, tienda de UpCoins, Premium, Academy y actividad)

   Reglas que este archivo NO rompe:
   - Las cifras (saldo, paquetes, precios, bonos, planes, vencimientos) vienen SIEMPRE del
     servidor: /tienda/catalogo, /tienda/mi-plan, /academy/catalogo y /economia/historial-pagos.
     Aquí solo se presentan y se hacen cuentas de presentación (equivalencias, ahorro).
   - El cobro lo hace upgames-pagos.js (UGPagos.pagar), igual que antes: Mercado Pago, PayPal o
     UpCoins. Nunca se acredita nada desde el navegador; tras pagar se vuelve a pedir el saldo.
   - Nada se preselecciona: el usuario elige el paquete o el plan antes de ver el pago.

   La parte pura (sin DOM) se exporta para las pruebas: test/economiaCentro.test.js.
   ══════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  // ── Lógica pura ─────────────────────────────────────────────────────
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const usd = n => 'US$' + r2(n).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const uc = n => Math.floor(Number(n) || 0).toLocaleString('es-CO');

  /** Estado del usuario según /tienda/mi-plan. */
  function estadoUsuario(mp) {
    if (!mp) return 'invitado';
    if (mp.plan) return 'activo';
    if (mp.vencido) return 'vencido';
    return 'gratis';
  }

  /**
   * Comparación de planes con los datos vigentes. El ahorro del anual se calcula frente a
   * doce pagos del plan de 30 días; si no hay ahorro real, no se anuncia.
   */
  function compararPlanes(planes = []) {
    const mensual = planes.find(p => p.dias === 30) || null;
    const anual = planes.find(p => p.dias === 365) || null;
    let ahorro = null;
    if (mensual && anual) {
      const doce = r2(mensual.usd * 12), dif = r2(doce - anual.usd);
      if (dif > 0) ahorro = { doce, anual: r2(anual.usd), dif, pct: Math.round(dif / doce * 100), porMes: r2(anual.usd / 12), mensualId: mensual.id, anualId: anual.id };
    }
    const filas = planes.map(p => ({
      ...p,
      porMes: p.dias === 365 ? r2(p.usd / 12) : null,             // anual: equivalente mensual (12 meses), igual que el aviso de ahorro
      mejorValor: !!(ahorro && p.id === ahorro.anualId),
      academy: p.academy === true,                                // explícito: el semanal no lo incluye
    }));
    return { filas, ahorro };
  }

  /** Paquete de UpCoins con su equivalencia y el bono Premium REAL que daría el servidor. */
  function describirPaquete(p, { premium = false } = {}) {
    const bono = premium ? Math.max(0, Math.floor(p.bonoPase || 0)) : 0;
    return { ...p, bono, total: p.monedas + bono, ucPorDolar: p.usd > 0 ? Math.round(p.monedas / p.usd * 10) / 10 : 0 };
  }

  /** El paquete más barato (para "desde US$…"), calculado y no escrito a mano. */
  const desde = (paquetes = []) => paquetes.length ? paquetes.reduce((a, b) => (b.usd < a.usd ? b : a)) : null;

  /** Texto de una operación del historial. */
  function concepto(h, planes = []) {
    if (h.tipo === 'plan') return planes.find(x => x.id === h.planId)?.nombre || 'Premium';
    if (h.tipo === 'acceso') return 'Acceso directo a un enlace';
    if (/^ia:/.test(h.planId || '')) return 'Mensajes de NEXUS IA';
    if (/^impulso:/.test(h.planId || '')) return 'Publicación promocionada';
    if (/^curso:/.test(h.planId || '')) return 'Curso de Lurveta Academy';
    return `${uc(h.monedas)} UpCoins`;
  }
  const PAGO_UC = ['monedas', 'saldo', 'upcoins'];
  const METODO = { tarjeta_mp: 'Tarjeta', paypal: 'PayPal', saldo: 'UpCoins', monedas: 'UpCoins', upcoins: 'UpCoins' };
  const montoOp = h => PAGO_UC.includes(h.metodo) ? `🪙 ${uc(h.monedas || Math.round((h.usd || 0) / 0.02))} UC` : usd(h.usd || 0);
  /** Categoría para los filtros de Actividad. */
  const categoria = h => h.tipo === 'plan' ? 'premium' : (h.tipo === 'compra' && !h.planId && !PAGO_UC.includes(h.metodo)) ? 'recargas' : 'compras';

  const puro = { r2, usd, uc, estadoUsuario, compararPlanes, describirPaquete, desde, concepto, montoOp, categoria };
  if (typeof module !== 'undefined' && module.exports) { module.exports = puro; return; }
  if (!root || !root.document) return;

  // ── Navegador ───────────────────────────────────────────────────────
  const d = root.document;
  const $ = id => d.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fecha = f => new Date(f).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
  const sesion = () => { try { return !!localStorage.getItem('token'); } catch (_) { return false; } };
  const ir = sec => root.ecoSec?.(sec);

  let cat = null, mp = null, acad = null, retiros = null, error = null, cargando = null, filtro = 'todo';

  // Eventos de producto: deduplicados por sesión de página y SIN datos personales ni importes de tarjeta.
  // Se publican como `lv:eco` en window; el envío al servidor necesita ampliar /m/e (ver docs/economia-rediseno.md).
  const vistos = new Set();
  function evento(nombre, datos = {}, unaVez = true) {
    const k = nombre + ':' + JSON.stringify(datos);
    if (unaVez && vistos.has(k)) return;
    vistos.add(k);
    try { root.dispatchEvent(new CustomEvent('lv:eco', { detail: { evento: nombre, ...datos, t: Date.now() } })); } catch (_) {}
  }

  async function cargar(forzar) {
    if (!sesion()) { mp = null; error = null; return; }
    if (cargando && !forzar) return cargando;
    cargando = (async () => {
      try {
        if (typeof ugPagosListo === 'function') await ugPagosListo();   // const global de script.js (no vive en window)
        const P = root.UGPagos;
        if (!P) throw Object.assign(new Error('No se pudo cargar el módulo de pagos'), { status: 0 });
        const [c, m] = await Promise.all([P.catalogo(), P.api('/tienda/mi-plan')]);
        cat = c; mp = m; error = null;
        P.api('/academy/catalogo').then(a => { acad = a; pintarAcademy(); pintarInicio(); }).catch(() => { acad = { cursos: [] }; pintarAcademy(); });
      } catch (e) { error = e; }
      finally { cargando = null; }
    })();
    return cargando;
  }

  // ── Estados comunes ──
  function estadoError(destino) {
    const vencida = error?.status === 401 || error?.status === 403 && /sesi[oó]n|token/i.test(error.message || '');
    const login = typeof root.ugUrlLogin === 'function' ? root.ugUrlLogin(false) : '/login.html';
    destino.innerHTML = vencida
      ? `<div class="lve-card lve-aviso" role="alert"><b>Tu sesión venció</b><p>Vuelve a entrar para ver tu saldo y tus compras. No se perdió nada.</p><a class="lve-btn p" href="${esc(login)}">Iniciar sesión</a></div>`
      : `<div class="lve-card lve-aviso" role="alert"><b>No pudimos cargar tu economía</b><p>${esc(error?.message || 'Error de conexión')}. Tus datos están a salvo.</p><button type="button" class="lve-btn" data-lve-reintentar>Reintentar</button></div>`;
    destino.querySelector('[data-lve-reintentar]')?.addEventListener('click', () => refrescar(true));
  }
  const skeleton = el => { if (el) el.innerHTML = '<div class="lve-sk"></div><div class="lve-sk"></div>'; };

  // ── Chip de Premium en la billetera ──
  function pintarChip() {
    const el = $('lve-plan-chip'); if (!el) return;
    const est = estadoUsuario(mp);
    if (!mp) { el.innerHTML = ''; return; }
    el.innerHTML = est === 'activo'
      ? `<button type="button" class="lve-chip on" data-lve-ir="premium"><ion-icon name="star" aria-hidden="true"></ion-icon><span><b>${esc(mp.plan.nombre)}</b> · vence el ${fecha(mp.plan.hasta)}</span></button>`
      : est === 'vencido'
        ? `<button type="button" class="lve-chip warn" data-lve-ir="premium"><ion-icon name="time-outline" aria-hidden="true"></ion-icon><span>Tu Premium venció el ${fecha(mp.vencido.hasta)} · <b>Renovar</b></span></button>`
        : `<button type="button" class="lve-chip" data-lve-ir="premium"><ion-icon name="star-outline" aria-hidden="true"></ion-icon><span>Plan gratuito · <b>Ver Premium</b></span></button>`;
  }

  // ── Inicio ──
  function pintarInicio() {
    const el = $('lve-inicio'); if (!el) return;
    if (error) return estadoError(el);
    if (!mp || !cat) return skeleton(el);
    const est = estadoUsuario(mp);
    const barato = desde(cat.paquetes);
    const cursos = (acad?.cursos || []);
    const recientes = (mp.historial || []).slice(0, 3);
    const s = mp.upcoins || {};

    const premium = est === 'activo'
      ? `<article class="lve-card lve-premium-on"><div class="lve-card-h"><span class="lve-ic oro" aria-hidden="true">★</span><div><h3>${esc(mp.plan.nombre)}</h3><p>Vence el ${fecha(mp.plan.hasta)} · ${mp.plan.diasRestantes} día${mp.plan.diasRestantes === 1 ? '' : 's'}${mp.academy?.activo ? ' · Academy incluido' : ''}</p></div></div>
          <div class="lve-barra" role="progressbar" aria-label="Días restantes de Premium" aria-valuemin="0" aria-valuemax="${mp.plan.dias || 30}" aria-valuenow="${mp.plan.diasRestantes}"><i style="width:${Math.max(4, Math.min(100, mp.plan.diasRestantes / (mp.plan.dias || 30) * 100))}%"></i></div>
          <div class="lve-fila"><button type="button" class="lve-btn" data-lve-ir="premium">Gestionar Premium</button></div></article>`
      : est === 'vencido'
        ? `<article class="lve-card lve-premium-venc"><div class="lve-card-h"><span class="lve-ic warn" aria-hidden="true">⏳</span><div><h3>Tu Premium venció</h3><p>${esc(mp.vencido.nombre || 'Premium')} terminó el ${fecha(mp.vencido.hasta)}. Tu progreso en Academy y los cursos que compraste se conservan.</p></div></div>
            <div class="lve-fila"><button type="button" class="lve-btn p" data-lve-ir="premium">Ver planes para renovar</button></div></article>`
        : `<article class="lve-card lve-premium-off"><div class="lve-card-h"><span class="lve-ic" aria-hidden="true">☆</span><div><h3>Premium</h3><p>Sin esperas ni anuncios en la página puente, NEXUS ilimitado${(cat.planes || []).some(p => p.academy) ? ' y Lurveta Academy en los planes de 30 días y 1 año' : ''}. Pago único, sin renovación automática.</p></div></div>
            <div class="lve-fila"><button type="button" class="lve-btn p" data-lve-ir="premium">Comparar planes</button></div></article>`;

    const recarga = barato ? `<article class="lve-card lve-mini"><div class="lve-card-h"><span class="lve-ic uc" aria-hidden="true">🪙</span><div><h3>Recargar UpCoins</h3><p>${cat.paquetes.length} paquetes desde ${usd(barato.usd)}. Para lives, NEXUS, Premium, cursos y destacar publicaciones.</p></div></div>
        <div class="lve-fila"><button type="button" class="lve-btn" data-lve-ir="upcoins">Ver paquetes</button></div></article>` : '';

    const academy = cursos.length ? `<article class="lve-card lve-mini"><div class="lve-card-h"><span class="lve-ic ac" aria-hidden="true">{ }</span><div><h3>Lurveta Academy</h3><p>${cursos.length} curso${cursos.length === 1 ? '' : 's'} publicado${cursos.length === 1 ? '' : 's'}. Las primeras sesiones son gratis.</p></div></div>
        <div class="lve-fila"><a class="lve-btn" href="./academy.html">Explorar Academy</a><button type="button" class="lve-btn g" data-lve-ir="premium" data-lve-ancla="lve-academy">Formas de acceso</button></div></article>` : '';

    const creador = (s.ganadas > 0 || s.retenidas > 0) ? `<article class="lve-card lve-mini"><div class="lve-card-h"><span class="lve-ic cr" aria-hidden="true">↗</span><div><h3>Ganancias de creador</h3><p>${uc(s.ganadas)} UC retirables${s.retenidas ? ` · ${uc(s.retenidas)} UC en retención` : ''}.</p></div></div>
        <div class="lve-fila"><button type="button" class="lve-btn" data-lve-ir="creador">Abrir Creator Studio</button></div></article>` : '';

    const actividad = `<article class="lve-card"><div class="lve-card-h solo"><h3>Actividad reciente</h3><button type="button" class="lve-link" data-lve-ir="actividad">Ver todo</button></div>
        ${recientes.length ? `<ul class="lve-ops">${recientes.map(opHTML).join('')}</ul>` : '<p class="lve-vacio">Aún no tienes compras. Cuando recargues o compres Premium, aparecerán aquí.</p>'}</article>`;

    // Orden según el estado: quien no es Premium ve primero la comparación; quien lo es, su actividad
    const orden = est === 'activo' ? [premium, actividad, academy, recarga, creador] : [premium, recarga, academy, actividad, creador];
    el.innerHTML = `<div class="lve-grid">${orden.filter(Boolean).join('')}</div>`;
  }

  function opHTML(h) {
    const rev = h.estado === 'revertida';
    return `<li class="${rev ? 'rev' : ''}"><span class="lve-op-t"><b>${esc(concepto(h, cat?.planes))}</b><small>${fecha(h.fecha)} · ${esc(METODO[h.metodo] || h.metodo || '—')}${rev ? ' · Reembolsada' : ''}</small></span><span class="lve-op-m">${esc(montoOp(h))}</span></li>`;
  }

  // ── Tienda de UpCoins ──
  let paqSel = null;
  function pintarTienda() {
    const el = $('eco-tienda'); if (!el) return;
    if (error) return estadoError(el);
    if (!mp || !cat) return skeleton(el);
    const premium = estadoUsuario(mp) === 'activo';
    const paqs = (cat.paquetes || []).map(p => describirPaquete(p, { premium }));
    const loc = cat.metodos?.mercadopago ? { moneda: cat.metodos.mercadopago.moneda, de: id => cat.local?.[`monedas:${id}`] } : null;
    const fmtLocal = (m, mon) => { try { return new Intl.NumberFormat('es-CO', { style: 'currency', currency: mon, maximumFractionDigits: mon === 'COP' || mon === 'CLP' ? 0 : 2 }).format(m); } catch (_) { return `${mon} ${m}`; } };
    if (!paqs.length) { el.innerHTML = '<div class="lve-card lve-aviso"><b>No hay paquetes disponibles ahora</b><p>Vuelve a intentarlo más tarde.</p></div>'; return; }
    const sinPagos = !cat.metodos?.tarjeta && !cat.metodos?.paypal;
    el.innerHTML = `<div class="lve-tienda-grid">
      <section class="lve-card" aria-labelledby="lve-tienda-t">
        <div class="lve-card-h solo"><div><h3 id="lve-tienda-t">Recarga UpCoins</h3><p>1 UpCoin = ${usd(cat.monedaUsd || 0.02)}. Precio y cantidad los fija el servidor.</p></div></div>
        <fieldset class="lve-paqs"><legend class="lve-vh">Elige un paquete de UpCoins</legend>
        ${paqs.map(p => `<label class="lve-paq">
            <input type="radio" name="lve-paq" value="${esc(p.id)}" ${paqSel === p.id ? 'checked' : ''}>
            <span class="lve-paq-c">
              ${p.extra ? `<span class="lve-tag">${esc(p.extra)}</span>` : ''}
              <span class="lve-paq-uc">🪙 ${uc(p.monedas)}</span>
              <span class="lve-paq-usd">${usd(p.usd)}${loc?.de(p.id) ? `<small>≈ ${esc(fmtLocal(loc.de(p.id), loc.moneda))}</small>` : ''}</span>
              <span class="lve-paq-eq">${p.ucPorDolar.toLocaleString('es-CO')} UC por dólar${p.bono ? ` · <b>+${uc(p.bono)} por Premium</b>` : ''}</span>
            </span></label>`).join('')}
        </fieldset>
        ${premium && !paqs.some(p => p.bono) ? '<p class="lve-nota">Con tu Premium actual no hay bono adicional en estos paquetes.</p>' : ''}
      </section>
      <aside class="lve-card lve-resumen" id="lve-resumen" aria-live="polite" aria-labelledby="lve-resumen-t"></aside>
    </div>
    <div id="lve-pago-uc" class="lve-pago"></div>
    <p class="lve-letra">Los UpCoins comprados se usan dentro de Lurveta, no vencen y no se cambian por dinero (los ganados como creador sí se retiran). Retracto en 5 días hábiles si no los usaste. <a href="./terminos_condiciones.html#pagos" target="_blank" rel="noopener">Términos de pago</a></p>`;

    const resumen = () => {
      const box = $('lve-resumen'); const p = paqs.find(x => x.id === paqSel);
      if (!p) { box.innerHTML = `<h3 id="lve-resumen-t">Resumen</h3><p class="lve-vacio">Elige un paquete para ver el total.</p><p class="lve-bal">Tienes <b>🪙 ${uc(mp.upcoins?.total ?? mp.monedas)}</b></p>`; return; }
      box.innerHTML = `<h3 id="lve-resumen-t">Resumen</h3>
        <dl class="lve-dl">
          <div><dt>Paquete</dt><dd>🪙 ${uc(p.monedas)} UpCoins</dd></div>
          ${p.bono ? `<div><dt>Bono por tu Premium</dt><dd>+${uc(p.bono)} UC</dd></div>` : ''}
          <div><dt>Recibes</dt><dd><b>🪙 ${uc(p.total)} UC</b></dd></div>
          <div class="tot"><dt>Total a pagar</dt><dd><b>${usd(p.usd)}</b>${loc?.de(p.id) ? `<small>≈ ${esc(fmtLocal(loc.de(p.id), loc.moneda))} con tarjeta</small>` : ''}</dd></div>
        </dl>
        <p class="lve-nota">Pago único. Se acredita cuando el procesador confirma el pago.</p>
        ${sinPagos ? '<p class="lve-nota warn">Los pagos con tarjeta y PayPal no están disponibles en este momento.</p>' : ''}
        <button type="button" class="lve-btn p full" data-lve-pagar ${sinPagos ? 'disabled' : ''}>Continuar al pago · ${usd(p.usd)}</button>`;
      box.querySelector('[data-lve-pagar]')?.addEventListener('click', e => {
        e.currentTarget.disabled = true;   // un solo checkout por selección (el doble clic no abre dos)
        const pago = $('lve-pago-uc');
        evento('checkout_inicio', { producto: `monedas:${p.id}` }, false);
        pago.innerHTML = `<div class="lve-card"><div class="lve-card-h solo"><h3>Pagar ${usd(p.usd)}</h3><button type="button" class="lve-link" data-lve-cancelar>Cambiar paquete</button></div><div data-lve-ugp></div></div>`;
        pago.querySelector('[data-lve-cancelar]').onclick = () => { pago.innerHTML = ''; evento('checkout_cancelado', { producto: `monedas:${p.id}` }, false); resumen(); $('lve-resumen')?.scrollIntoView({ block: 'nearest' }); };
        root.UGPagos.pagar(pago.querySelector('[data-lve-ugp]'), {
          producto: `monedas:${p.id}`, estado: mp, monedas: false,
          alExito: r => { evento('compra_confirmada', { producto: `monedas:${p.id}` }, false); alComprar(r); },
        });
        pago.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    };
    el.querySelectorAll('input[name="lve-paq"]').forEach(i => i.addEventListener('change', () => {
      paqSel = i.value; $('lve-pago-uc').innerHTML = ''; resumen();
      evento('paquete_seleccionado', { paquete: i.value });
    }));
    resumen();
  }

  // ── Premium: mi plan + comparación ──
  let planSel = null;
  function pintarMiPlan() {
    const el = $('eco-plan'); if (!el) return;
    if (error) return estadoError(el);
    if (!mp || !cat) return skeleton(el);
    const est = estadoUsuario(mp), p = mp.plan;
    try { p ? localStorage.setItem('ug_pase_hasta', localStorage.getItem('user_admin') + '|' + (+new Date(p.hasta))) : localStorage.removeItem('ug_pase_hasta'); } catch (_) {}   // la página puente no carga anuncios con Premium
    el.innerHTML = est === 'activo' ? `<section class="lve-card lve-premium-on" aria-labelledby="lve-mp-t">
        <div class="lve-card-h"><span class="lve-ic oro" aria-hidden="true">★</span><div><h3 id="lve-mp-t">${esc(p.nombre)} <span class="lve-estado on">Activo</span></h3><p>Vence el ${fecha(p.hasta)} · quedan ${p.diasRestantes} día${p.diasRestantes === 1 ? '' : 's'}</p></div></div>
        <div class="lve-barra" role="progressbar" aria-label="Días restantes" aria-valuemin="0" aria-valuemax="${p.dias || 30}" aria-valuenow="${p.diasRestantes}"><i style="width:${Math.max(4, Math.min(100, p.diasRestantes / (p.dias || 30) * 100))}%"></i></div>
        <ul class="lve-kv">
          <li><span>Lurveta Academy</span><b>${mp.academy?.activo ? `Incluido hasta el ${fecha(mp.academy.hasta)}` : 'No incluido en tu plan'}</b></li>
          <li><span>Enlaces abiertos con Premium (30 días)</span><b>${uc(mp.descargasConPase30d)}</b></li>
          ${mp.accesosComprados ? `<li><span>Accesos directos comprados</span><b>${uc(mp.accesosComprados)}</b></li>` : ''}
        </ul>
        <div class="lve-fila">${p.dias ? `<button type="button" class="lve-btn p" data-lve-plan="${esc(p.id)}">Renovar (+${p.dias} días)</button>` : ''}<button type="button" class="lve-btn" data-lve-ancla="lve-planes">Cambiar de plan</button></div>
        <label class="lve-toggle"><input type="checkbox" id="eco-plan-rec" ${mp.recordatorio ? 'checked' : ''}><span>Avisarme 2 días antes de que venza</span></label>
        <p class="lve-nota">Sin cobros automáticos: renovar o cambiar de plan suma los días a tu vencimiento actual. Si no renuevas, Premium vence y vuelves al plan gratuito.</p>
      </section>`
      : est === 'vencido' ? `<section class="lve-card lve-premium-venc"><div class="lve-card-h"><span class="lve-ic warn" aria-hidden="true">⏳</span><div><h3>Tu ${esc(mp.vencido.nombre || 'Premium')} venció el ${fecha(mp.vencido.hasta)}</h3><p>Elige un plan para renovarlo. Tu progreso en Academy y los cursos comprados se conservan.</p></div></div></section>`
        : `<section class="lve-card lve-intro"><p class="lve-eyebrow">Premium</p><h3>Más Lurveta, sin esperas</h3><p>Compara los planes y elige uno. Pagas una sola vez y no se renueva solo.</p></section>`;
    $('eco-plan-rec')?.addEventListener('change', e => root.UGPagos.api('/tienda/mi-plan/recordatorio', { method: 'PUT', body: { activo: e.target.checked } })
      .then(() => root.toast?.(e.target.checked ? 'Te avisaremos antes de que venza' : 'Recordatorio desactivado'))
      .catch(() => { e.target.checked = !e.target.checked; root.toast?.('No se pudo guardar'); }));
  }

  function pintarPlanes() {
    const el = $('lve-planes'); if (!el) return;
    if (error) { el.innerHTML = ''; return; }
    if (!mp || !cat) return skeleton(el);
    const { filas, ahorro } = compararPlanes(cat.planes || []);
    const est = estadoUsuario(mp);
    const loc = cat.metodos?.mercadopago;
    const local = id => { const m = cat.local?.[`plan:${id}`]; if (!m || !loc) return ''; try { return new Intl.NumberFormat('es-CO', { style: 'currency', currency: loc.moneda, maximumFractionDigits: loc.moneda === 'COP' || loc.moneda === 'CLP' ? 0 : 2 }).format(m); } catch (_) { return ''; } };
    const hayAcademy = filas.some(p => p.academy);
    evento('vista_planes', { estado: est });
    el.innerHTML = `<section class="lve-card" aria-labelledby="lve-planes-t">
      <div class="lve-card-h solo"><div><h3 id="lve-planes-t">Planes Premium</h3><p>Pago único · sin renovación automática${est === 'activo' ? ' · los días se suman a tu Premium actual' : ''}</p></div></div>
      ${ahorro ? `<p class="lve-ahorro"><b>El plan de 1 año cuesta ${usd(ahorro.anual)}</b> frente a ${usd(ahorro.doce)} de doce pagos del plan de 30 días: ahorras ${usd(ahorro.dif)} (${ahorro.pct} %). Equivale a ${usd(ahorro.porMes)} al mes, cobrado una sola vez al año.</p>` : ''}
      <div class="lve-planes" role="list">
        ${filas.map(p => `<article class="lve-plan${p.mejorValor ? ' top' : ''}${planSel === p.id ? ' sel' : ''}" role="listitem" aria-labelledby="lve-plan-${esc(p.id)}">
          ${p.mejorValor ? '<span class="lve-tag oro">Mejor valor</span>' : ''}
          <h4 id="lve-plan-${esc(p.id)}">${esc(p.nombre)}</h4>
          <p class="lve-plan-precio"><b>${usd(p.usd)}</b><span>por ${p.dias} días</span></p>
          ${local(p.id) ? `<p class="lve-plan-sub">≈ ${esc(local(p.id))} con tarjeta</p>` : ''}
          ${p.porMes ? `<p class="lve-plan-sub">Equivale a ${usd(p.porMes)} al mes, cobrado una vez</p>` : ''}
          <ul class="lve-plan-l">
            ${hayAcademy ? `<li class="${p.academy ? 'si' : 'no'}">${p.academy ? 'Incluye Lurveta Academy mientras esté vigente' : 'No incluye Lurveta Academy'}</li>` : ''}
            <li class="si">Todos los beneficios Premium</li>
            ${p.monedasRegalo ? `<li class="si">🪙 ${uc(p.monedasRegalo)} UC de regalo si pagas con dinero</li>` : ''}
            <li class="si">O págalo con 🪙 ${uc(p.monedas)} UC</li>
          </ul>
          <button type="button" class="lve-btn ${planSel === p.id ? 'p' : ''} full" data-lve-plan="${esc(p.id)}" aria-pressed="${planSel === p.id}">${planSel === p.id ? 'Elegido' : `Elegir ${esc(p.nombre)}`}</button>
        </article>`).join('')}
      </div>
      <details class="lve-beneficios"><summary>Qué incluye Premium</summary>
        <ul>${(cat.beneficios || []).map(b => `<li>${esc(b)}</li>`).join('')}<li>Los creadores siguen ganando con tus aperturas, aunque no veas anuncios</li></ul>
        <p class="lve-nota">El bono de UpCoins por paquete tiene un tope; en la tienda ves el bono exacto de cada paquete antes de pagar.</p>
      </details>
    </section>
    <div id="lve-plan-resumen" aria-live="polite"></div>
    <div id="lve-plan-pago" class="lve-pago"></div>`;
    if (planSel) resumenPlan();
  }

  function resumenPlan() {
    const box = $('lve-plan-resumen'); if (!box) return;
    const p = (cat.planes || []).find(x => x.id === planSel);
    if (!p) { box.innerHTML = ''; return; }
    const activo = estadoUsuario(mp) === 'activo';
    box.innerHTML = `<section class="lve-card lve-resumen" aria-labelledby="lve-pr-t"><h3 id="lve-pr-t">Resumen</h3>
      <dl class="lve-dl">
        <div><dt>Plan</dt><dd>${esc(p.nombre)}</dd></div>
        <div><dt>Duración</dt><dd>${p.dias} días${activo ? ', sumados a tu vencimiento actual' : ' desde que se confirme el pago'}</dd></div>
        <div><dt>Lurveta Academy</dt><dd>${p.academy ? 'Incluido mientras el plan esté vigente' : 'No incluido'}</dd></div>
        <div class="tot"><dt>Total</dt><dd><b>${usd(p.usd)}</b><small>o 🪙 ${uc(p.monedas)} UC</small></dd></div>
      </dl>
      <p class="lve-nota">Pago único: no se renueva solo ni guarda tu tarjeta.</p>
      <div class="lve-fila"><button type="button" class="lve-btn p" data-lve-ir-pago>Continuar al pago</button><button type="button" class="lve-btn g" data-lve-quitar>Elegir otro plan</button></div></section>`;
    box.querySelector('[data-lve-quitar]').onclick = () => { planSel = null; $('lve-plan-pago').innerHTML = ''; pintarPlanes(); $('lve-planes')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    box.querySelector('[data-lve-ir-pago]').onclick = e => {
      e.currentTarget.disabled = true;
      evento('checkout_inicio', { producto: `plan:${p.id}` }, false);
      const pago = $('lve-plan-pago');
      root.UGPagos.pagar(pago, { producto: `plan:${p.id}`, estado: mp, alExito: () => { evento('compra_confirmada', { producto: `plan:${p.id}` }, false); planSel = null; alComprar(); } });
      pago.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  }
  function elegirPlan(id) {
    planSel = id; evento('plan_seleccionado', { plan: id }, false);
    $('lve-plan-pago') && ($('lve-plan-pago').innerHTML = '');
    pintarPlanes();
    setTimeout(() => $('lve-plan-resumen')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 40);
  }

  // ── Academy: solo cursos que el servidor publica ──
  function pintarAcademy() {
    const el = $('lve-academy'); if (!el) return;
    const cursos = acad?.cursos || [];
    if (!cursos.length || !cat) { el.innerHTML = ''; return; }
    const planesAc = (cat.planes || []).filter(p => p.academy).map(p => p.nombre);
    const precio = acad.precioUC;
    el.innerHTML = `<section class="lve-card" aria-labelledby="lve-ac-t">
      <div class="lve-card-h solo"><div><h3 id="lve-ac-t">Lurveta Academy</h3><p>Tres formas de aprender: sesiones gratis, curso individual${precio ? ` (${uc(precio)} UC, acceso permanente)` : ''}${planesAc.length ? ` o incluido en ${planesAc.map(esc).join(' y ')}` : ''}.</p></div></div>
      <ul class="lve-cursos">${cursos.map(c => {
        const acc = c.acceso === 'adquirido' ? '<span class="lve-estado on">Acceso permanente</span>' : c.acceso === 'premium' ? '<span class="lve-estado on">Incluido en tu Premium</span>' : '';
        const pct = c.progreso?.pct ?? c.progreso?.porcentaje;
        return `<li><div><b>${esc(c.titulo)}</b>${c.prueba ? ' <span class="lve-tag">Contenido de prueba</span>' : ''} ${acc}
          <small>${c.sesiones ? `${uc(c.sesiones)} sesiones` : ''}${c.gratis ? ` · las primeras ${c.gratis} gratis` : ''}${Number.isFinite(pct) ? ` · tu progreso: ${Math.round(pct)} %` : ''}</small></div>
          <a class="lve-btn" href="./academy.html">${c.acceso ? 'Continuar' : 'Ver curso'}</a></li>`; }).join('')}</ul>
      <p class="lve-nota">El acceso por Premium dura mientras el plan esté vigente. Los cursos comprados y tu progreso se conservan aunque Premium venza.</p>
    </section>`;
  }

  // ── Actividad ──
  async function pintarActividad() {
    const el = $('lve-actividad'); if (!el) return;
    if (error) return estadoError(el);
    if (!mp) return skeleton(el);
    if (retiros === null) {
      retiros = [];
      root.UGPagos.api('/economia/historial-pagos').then(r => { retiros = r.historial || []; pintarActividad(); }).catch(() => {});
    }
    const ops = (mp.historial || []).filter(h => filtro === 'todo' || categoria(h) === filtro);
    const filtros = [['todo', 'Todo'], ['recargas', 'Recargas'], ['premium', 'Premium'], ['compras', 'Otras compras']];
    el.innerHTML = `<section class="lve-card" aria-labelledby="lve-act-t">
      <div class="lve-card-h solo"><h3 id="lve-act-t">Compras y recargas</h3></div>
      <div class="lve-filtros" role="group" aria-label="Filtrar actividad">${filtros.map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${filtro === k}">${l}</button>`).join('')}</div>
      ${ops.length ? `<ul class="lve-ops">${ops.map(opHTML).join('')}</ul>` : '<p class="lve-vacio">No hay operaciones en esta categoría.</p>'}
      <p class="lve-nota">Se muestran tus últimas 25 operaciones. Los cursos de Academy pagados con UpCoins figuran en Academy.</p>
    </section>
    ${retiros.length ? `<section class="lve-card" aria-labelledby="lve-ret-t"><div class="lve-card-h solo"><h3 id="lve-ret-t">Retiros</h3><button type="button" class="lve-link" data-lve-ir="creador" data-lve-ancla="lve-retiros">Gestionar</button></div>
      <ul class="lve-ops">${retiros.map(r => `<li><span class="lve-op-t"><b>${usd(r.monto)}</b><small>${fecha(r.fecha)}${r.resumen ? ` · ${esc(r.resumen)}` : ''}${r.referencia ? ` · comprobante ${esc(r.referencia)}` : ''}</small></span><span class="lve-estado ${r.estado === 'completado' ? 'on' : r.estado === 'rechazado' ? 'off' : 'warn'}">${esc(r.estado || '')}</span></li>`).join('')}</ul></section>` : ''}`;
    el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filtro = b.dataset.f; pintarActividad(); });
  }

  // ── Orquestación ──
  function pintarTodo() { pintarChip(); pintarInicio(); pintarTienda(); pintarMiPlan(); pintarPlanes(); pintarAcademy(); pintarActividad(); }
  async function refrescar(forzar) {
    if (!$('economia-view') || !sesion()) return;
    const sync = $('lve-sync');
    if (sync && mp) sync.textContent = 'Actualizando…';
    await cargar(forzar);
    if (sync) sync.textContent = error ? '' : 'Actualizado';
    pintarTodo();
  }
  function alComprar() {
    // El saldo y el plan se vuelven a pedir al servidor: lo que muestra la pantalla es lo acreditado
    retiros = null;
    root.pfLoadEconomia?.(); root.ugContadorUC?.();
    refrescar(true);
  }

  // Delegación: accesos que llevan a otra sección, a un plan o a un ancla
  d.addEventListener('click', e => {
    const t = e.target.closest?.('#economia-view [data-lve-ir], #economia-view [data-lve-plan], #economia-view [data-lve-ancla]');
    if (!t) return;
    if (t.dataset.lvePlan) { if (t.closest('#eco-plan')) ir('premium'); elegirPlan(t.dataset.lvePlan); return; }
    if (t.dataset.lveIr) ir(t.dataset.lveIr);
    if (t.dataset.lveAncla) setTimeout(() => $(t.dataset.lveAncla)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  });
  root.addEventListener('ug:upcoins', () => { if (d.getElementById('economia-view')?.classList.contains('active')) refrescar(true); });

  root.LVEco = { ...puro, refrescar, cargar, elegirPlan, evento, estado: () => ({ mp, cat, acad, error }) };
})(typeof window !== 'undefined' ? window : null);
