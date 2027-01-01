/* Lurveta · Economía — centro económico, Premium, tienda de Lurs, actividad y campaña Premium.
   Solo presentación: los precios, planes, beneficios y paquetes salen del servidor (/tienda/catalogo,
   /tienda/mi-plan, /academy/catalogo) y TODO cobro pasa por UGPagos.pagar (upgames-pagos.js), igual que antes.
   Lo usan 15-extras.js (ecoSec, ecoCargarPlan, ecoAbrirTienda) y 09-economia.js (saldo). */
(() => {
  'use strict';
  const view = document.getElementById('economia-view');
  if (!view || window.LVE) return;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (n, max = 0, min = 0) => Number(n || 0).toLocaleString('es-CO', { minimumFractionDigits: min, maximumFractionDigits: max });
  const usd = n => 'US$' + Number(n || 0).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fecha = (f, o) => new Date(f).toLocaleDateString('es-CO', o || { day: 'numeric', month: 'short', year: 'numeric' });
  const ls = k => { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } };
  const tok = () => ls('token'), yo = () => ls('user_admin');
  const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const aviso = m => { try { window.toast?.(m); } catch (_) {} };
  const ic = n => `<ion-icon name="${n}" aria-hidden="true"></ion-icon>`;
  const UC_ART = ['upcoin', 'upcoin-pila', 'upcoin-grupo', 'upcoin-boveda'];
  const moneda = (cls = 'lve-uc-ic', art = 'upcoin') => `<img class="${cls}" src="/public/icons/${art}.svg" alt="" aria-hidden="true" decoding="async">`;
  const localDe = (c, producto) => {
    const m = c?.local?.[producto], mon = c?.metodos?.mercadopago?.moneda;
    if (m == null || !mon) return '';
    try { return new Intl.NumberFormat('es-CO', { style: 'currency', currency: mon, maximumFractionDigits: ['COP', 'CLP'].includes(mon) ? 0 : 2 }).format(m); } catch (_) { return `${mon} ${m}`; }
  };

  const E = { d: null, c: null, ac: null, acPedido: false, retiros: null, retirosError: false, t: 0, carga: null, err: null,
    plan: null, pack: null, pasoPlan: 'elegir', pasoPack: 'elegir', fil: 'todo', abierto: null, saldo: null };

  async function pagos() {
    if (typeof ugPagosListo === 'function') await ugPagosListo();   // 15-extras.js: carga upgames-pagos.js al usarse
    if (!window.UGPagos) throw new Error('No se pudo cargar el módulo de pagos');
    return window.UGPagos;
  }

  /* ───────────────────────── Datos ───────────────────────── */
  async function cargar(forzar) {
    if (!tok()) return;
    if (!forzar && E.d && !E.err && !E.retirosError && Date.now() - E.t < 30000) { pintar(); return; }
    if (E.carga) return E.carga;
    E.carga = (async () => {
      try {
        const P = await pagos();
        const [c, d, ret] = await Promise.all([P.catalogo(), P.api('/tienda/mi-plan'), P.api('/economia/historial-pagos').catch(() => null)]);
        E.c = c; E.d = d; E.t = Date.now(); E.err = null;
        E.retirosError = !Array.isArray(ret?.historial);
        if (!E.retirosError) E.retiros = ret.historial;
        // Vigencia de Premium para el resto de la interfaz (mismo dato que guardaba ecoCargarPlan)
        try { d.plan ? localStorage.setItem('ug_pase_hasta', yo() + '|' + (+new Date(d.plan.hasta))) : localStorage.removeItem('ug_pase_hasta'); } catch (_) {}
        pintar();
        if (c.planes?.some(p => p.academy) && !E.acPedido) academy(P);
      } catch (e) { E.err = e; E.retirosError = true; pintar(); }
      finally { E.carga = null; }
    })();
    return E.carga;
  }
  function academy(P) {
    E.acPedido = true;
    return (E.acProm = academyCargar(P));
  }
  async function academyCargar(P) {
    try {
      const r = await P.api('/academy/catalogo');
      const cursos = r.cursos || [];
      E.ac = cursos.find(x => /python/i.test(`${x.lenguaje || ''} ${x.slug || ''}`)) || cursos[0] || null;
      if (E.ac) { E.ac.precioUC = r.precioUC ?? E.ac.precioUC; E.ac.planesAcademy = r.planes || []; }
      pintarPremium(); pintarFeature();
    } catch (_) { E.ac = null; }
  }

  /* ───────────────────────── Escena visual (Premium × Academy) ───────────────────────── */
  const conAcademy = () => !!E.c?.planes?.some(p => p.academy);
  // Nexa con Premium: dos límites (sale del servidor: /tienda/catalogo → nexaPremium)
  const nx3h = () => Number(E.c?.nexaPremium?.cada3h) || 50, nxSem = () => Number(E.c?.nexaPremium?.semana) || 700;
  // Con «Tu uso de Nexa» el servidor manda los renglones ya escritos, sin números de mensajes: { textos: { gratis, premium, avanzado } }
  const nxUso = () => (E.c?.nexaPremium?.bolsa ? E.c.nexaPremium.textos : null);
  const nxPlan = () => nxUso()?.premium || nxTexto();
  const nxTexto = () => (nxUso() && E.c.nexaPremium.texto) || `${nx3h()} mensajes de Nexa cada 3 horas (hasta ${nxSem()} por semana)`;
  const nxGratis = () => (nxUso()?.gratis || '10 mensajes al día');
  const corto = p => { const n = { 7: 'Semanal', 30: 'Mensual', 365: 'Anual' }[p.dias] || p.nombre.replace(/^Premium\s*/, '') || p.nombre; return p.avanzado ? `Avanzado ${n.toLowerCase()}` : n; };
  const mejorValorDe = planes => mejorValor(planes.filter(p => !p.avanzado));
  const yLista = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1] : (a[0] || '');
  const oLista = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' o ' + a[a.length - 1] : (a[0] || '');
  function escena({ grande } = {}) {
    const temas = (E.ac?.temas || []).filter(Boolean).slice(0, 4);
    const codigo = `<div class="lve-plate lve-p-code"><div class="lve-dots"><i></i><i></i><i></i><span>python</span></div><pre><span class="k">nombre</span> = <span class="f">input</span>(<span class="s">"¿Cómo te llamas? "</span>)
<span class="k">horas</span> = <span class="f">float</span>(<span class="f">input</span>(<span class="s">"Horas de práctica: "</span>))
<span class="f">print</span>(<span class="s">f"{nombre}: {horas * 60:.0f} min"</span>)</pre></div>`;
    const lecciones = temas.length ? `<div class="lve-plate lve-p-les"><p>${esc((E.ac?.titulo || 'Lurveta Academy').split(':')[0])} · aprenderás</p><ul>${temas.slice(0, 3).map((t, i) => `<li><span>${i + 1}</span><i>${esc(t)}</i></li>`).join('')}</ul></div>` : '';
    const enlace = `<div class="lve-plate lve-p-link"><span class="lve-p-bolt">${ic('flash')}</span><span><b>Enlace directo</b><small>Sin los 30 s de espera</small></span></div>`;
    const nexus = `<div class="lve-plate lve-p-nx"><span class="lve-p-bolt alt">${ic('sparkles')}</span><span><b>Nexa</b><small>${nxUso() ? 'El doble de uso' : `${nx3h()} cada 3 h · ${nxSem()}/semana`}</small></span></div>`;
    const curso = conAcademy() && E.ac ? `<div class="lve-plate lve-p-course"><span class="lve-p-cic">${ic('logo-python')}</span><span><b>${esc((E.ac.titulo || '').split(':')[0])}</b><small>${nf(E.ac.modulos)} módulos · ${nf(E.ac.sesiones)} sesiones${E.ac.gratis ? ` · ${nf(E.ac.gratis)} gratis` : ''}</small></span></div>` : '';
    const monedas = `<img class="lve-p-coin c1" src="/public/icons/upcoin.svg" alt=""><img class="lve-p-coin c2" src="/public/icons/upcoin.svg" alt="">`;
    return `<div class="lve-scene${grande ? ' grande' : ''}${conAcademy() ? ' academy' : ''}" aria-hidden="true"><div class="lve-orb"></div><div class="lve-grid-fx"></div>${conAcademy() ? codigo + (grande && curso ? curso : lecciones) : nexus}${enlace}${grande ? monedas : ''}</div>`;
  }

  /* ───────────────────────── Resumen: módulo Premium ───────────────────────── */
  function pintarFeature() {
    const box = $('#lve-feature'); if (!box) return;
    const d = E.d, c = E.c;
    const tool = $('#lve-tool-premium');
    if (E.err && !d) { box.innerHTML = `<div class="lve-card lve-err" role="alert">${ic('cloud-offline-outline')}<div><b>No pudimos cargar Premium</b><p class="lve-note">Tu saldo y tus compras están seguros. Revisa tu conexión.</p></div><button type="button" class="lve-btn lve-btn-g" data-lve-accion="reintentar">Reintentar</button></div>`; return; }
    if (!d || !c) return;
    const p = d.plan;
    if (tool) tool.textContent = p ? `Activo · ${p.diasRestantes} día${p.diasRestantes === 1 ? '' : 's'}` : 'Planes y beneficios';
    if (p) {
      const pct = Math.max(3, Math.min(100, p.diasRestantes / (p.dias || p.diasRestantes || 1) * 100));
      box.innerHTML = `<div class="lve-stage lve-stage-plan">
        <img class="lve-crest" src="/public/icons/premium-crest.svg" alt="" aria-hidden="true">
        <div class="lve-stage-in">
          <div class="lve-row-b"><p class="lve-kicker">Tu plan</p><span class="lve-pill on">${ic('checkmark-circle')}Activo</span></div>
          <h2 class="lve-stage-h">${esc(p.nombre)}</h2>
          <div class="lve-days"><b>${p.diasRestantes}</b><span>día${p.diasRestantes === 1 ? '' : 's'} restantes<br><small>Vence el ${fecha(p.hasta)}</small></span></div>
          <div class="lve-prog" role="img" aria-label="Quedan ${p.diasRestantes} de ${p.dias || p.diasRestantes} días"><i style="width:${pct}%"></i></div>
          <ul class="lve-ticks">
            <li>${ic('trending-up')}Más visibilidad para tus publicaciones</li>
            <li>${ic('sparkles')}${nxPlan()}</li>
            ${d.academy?.activo ? `<li>${ic('school')}Lurveta Academy hasta el ${fecha(d.academy.hasta)}</li>` : ''}
          </ul>
          <div class="lve-acts"><button type="button" class="lve-btn lve-btn-p" data-lve-ir="premium">Gestionar mi Premium</button><span class="lve-note on-dark">Sin cobros automáticos</span></div>
        </div>
      </div>`;
      return;
    }
    const desde = [...(c.planes || [])].sort((a, b) => a.usd - b.usd)[0];
    const ac = conAcademy();
    const planesAc = (c.planes || []).filter(x => x.academy).map(corto);
    box.innerHTML = `<div class="lve-stage lve-stage-promo">
      ${escena()}
      <div class="lve-stage-in">
        <p class="lve-kicker">${d.vencido ? `Tu ${esc(d.vencido.nombre || 'Premium')} venció el ${fecha(d.vencido.hasta)}` : ac ? 'Lurveta Premium × Academy' : 'Lurveta Premium'}</p>
        <h2 class="lve-stage-h">${ac ? 'Más posibilidades.<br>Nuevas habilidades.' : 'Más Nexa. Más visibilidad.'}</h2>
        <ul class="lve-ticks">
          <li>${ic('gift')}Lurs de regalo al pagar con dinero</li>
          <li>${ic('sparkles')}${nxPlan()}</li>
          ${ac ? `<li>${ic('school')}${esc(E.ac?.titulo?.split(':')[0] || 'Lurveta Academy')} incluido en ${esc(yLista(planesAc))}</li>` : `<li>${ic('trending-up')}Más visibilidad para tus publicaciones</li>`}
        </ul>
        <div class="lve-acts">
          <button type="button" class="lve-btn lve-btn-p" data-lve-ir="premium">${d.vencido ? 'Renovar Premium' : 'Ver planes y beneficios'}${ic('arrow-forward')}</button>
          ${desde ? `<span class="lve-note on-dark">Desde <b>${usd(desde.usd)}</b> · ${desde.dias} días</span>` : ''}
        </div>
      </div>
    </div>`;
  }

  /* ───────────────────────── Premium ───────────────────────── */
  const GRUPOS = [
    { id: 'ia', t: 'Crea con Nexa', ic: 'sparkles-outline', re: /nexa|nexus/i },
    { id: 'uc', t: 'Rinden más tus Lurs', ic: 'wallet-outline', re: /upcoins|lurs|paquete/i },
    { id: 'cr', t: 'Destaca como creador', ic: 'trending-up-outline', re: /visibilidad|insignia|lives/i },
  ];
  function grupos(beneficios) {
    const g = GRUPOS.map(x => ({ ...x, items: [] })), mas = { id: 'mas', t: 'Además', ic: 'add-circle-outline', items: [] };
    for (const b of beneficios || []) (g.find(x => x.re.test(b)) || mas).items.push(b.replace(/\s*⭐\s*/g, ' '));
    return [...g, mas].filter(x => x.items.length);
  }
  function mejorValor(planes) {
    const mes = planes.find(p => p.dias === 30), anio = planes.find(p => p.dias === 365);
    if (!mes || !anio) return null;
    const doce = Math.round(mes.usd * 12 * 100) / 100, ahorro = Math.round((doce - anio.usd) * 100) / 100;
    return ahorro > 0 ? { id: anio.id, doce, ahorro, pct: Math.round(ahorro / doce * 100), mes: anio.usd / 12 } : null;
  }

  function pintarPremium() {
    const box = $('#eco-plan'); if (!box) return;
    if (E.pasoPlan === 'pagar' && box.querySelector('#lve-plan-pago')?.dataset.producto === E.plan) return;
    window.UGPagos?.desmontar?.(box.querySelector('#lve-plan-pago'));   // no romper un pago en curso
    const d = E.d, c = E.c;
    if (!d || !c) { if (E.err) box.innerHTML = `<div class="lve-card lve-err" role="alert">${ic('cloud-offline-outline')}<div><b>No se pudo cargar tu plan</b><p class="lve-note">${esc(E.err.message)}</p></div><button type="button" class="lve-btn lve-btn-g" data-lve-accion="reintentar">Reintentar</button></div>`; return; }
    const p = d.plan, planes = c.planes || [], ac = conAcademy(), mv = mejorValorDe(planes);
    const planesAc = planes.filter(x => x.academy);
    const curso = E.ac;

    const gestion = p ? `<section class="lve-mine" aria-labelledby="lve-mine-t"><img class="lve-crest sm" src="/public/icons/premium-crest.svg" alt="" aria-hidden="true">
      <div class="lve-mine-main">
        <div class="lve-row-b"><p class="lve-kicker">Mi Premium</p><span class="lve-pill on">${ic('checkmark-circle')}Activo</span></div>
        <h2 class="lve-h1" id="lve-mine-t">${esc(p.nombre)}</h2>
        <p class="lve-note">Vence el <b>${fecha(p.hasta)}</b> · quedan ${p.diasRestantes} día${p.diasRestantes === 1 ? '' : 's'}</p>
        <div class="lve-prog" role="img" aria-label="Quedan ${p.diasRestantes} de ${p.dias} días"><i style="width:${Math.max(3, Math.min(100, p.diasRestantes / p.dias * 100))}%"></i></div>
        <div class="lve-acts">
          <button type="button" class="lve-btn lve-btn-p" data-lve-plan="${esc(p.id)}" data-lve-accion="renovar">Renovar (+${p.dias} días)</button>
          <a class="lve-btn lve-btn-g" href="#lve-planes">Cambiar de plan</a>
        </div>
      </div>
      <div class="lve-mine-side">
        <div class="lve-stat"><b>${nf(d.descargasConPase30d)}</b><small>Enlaces abiertos con Premium (30 días)</small></div>
        <div class="lve-stat"><b>${nf(d.accesosComprados)}</b><small>Accesos directos comprados</small></div>
        <div class="lve-stat"><b>${d.academy?.activo ? 'Activa' : 'No incluida'}</b><small>${d.academy?.activo ? `Lurveta Academy hasta el ${fecha(d.academy.hasta)}` : 'Lurveta Academy en tu plan actual'}</small></div>
        <label class="lve-switch"><span><b>Recordatorio</b><small>Avisarme 2 días antes de que venza</small></span><input type="checkbox" id="eco-plan-rec" ${d.recordatorio ? 'checked' : ''}><i aria-hidden="true"></i></label>
      </div>
    </section>` : '';

    const venc = !p && d.vencido ? `<div class="lve-banner" role="status">${ic('time-outline')}<span>Tu <b>${esc(d.vencido.nombre || 'Premium')}</b> venció el ${fecha(d.vencido.hasta)}. Volviste al modo gratuito${ac ? '; tu progreso en Academy se conserva' : ''}.</span></div>` : '';

    const hero = p ? '' : `<section class="lve-stage lve-hero" aria-labelledby="lve-hero-t">
      <div class="lve-stage-in">
        <p class="lve-kicker">${ac ? 'Lurveta Premium × Academy' : 'Lurveta Premium'}</p>
        <h2 class="lve-display" id="lve-hero-t">${ac ? 'Más posibilidades.<br><span>Nuevas habilidades.</span>' : 'Más Nexa. <span>Más visibilidad.</span>'}</h2>
        <p class="lve-lead">Usa Nexa con su modelo más potente (${nxTexto()}), gana visibilidad para lo que publicas y recibe Lurs de regalo al pagar con dinero.${ac ? ` Con el plan ${esc(oLista(planesAc.map(corto)))}, además aprendes programación en Lurveta Academy.` : ''}</p>
        <div class="lve-acts"><a class="lve-btn lve-btn-p lve-btn-l" href="#lve-planes">Elegir mi plan${ic('arrow-down')}</a>${ac && curso ? '<a class="lve-btn lve-btn-g lve-btn-l" href="#lve-academy">Ver el curso</a>' : ''}</div>
        <p class="lve-note on-dark">Prepago · sin renovación automática · desde ${usd(Math.min(...planes.map(x => x.usd)))}</p>
      </div>
      ${escena({ grande: true })}
    </section>`;

    const gs = grupos(c.beneficios);
    const beneficios = `<section class="lve-benefits" aria-labelledby="lve-ben-t">
      <header class="lve-sec-h"><p class="lve-kicker">${p ? 'Activo en tu cuenta' : 'Qué cambia'}</p><h2 class="lve-h2" id="lve-ben-t">${p ? 'Tus beneficios Premium' : 'Todo lo que incluye Premium'}</h2></header>
      <div class="lve-bento">
        ${gs.map((g, i) => `<article class="lve-ben lve-ben-${g.id}">
          <span class="lve-ben-ic">${ic(g.ic)}</span>
          <h3>${esc(g.t)}</h3>
          <ul>${g.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
          ${g.id === 'ia' ? `<div class="lve-meter" aria-label="Sin Premium: ${nxGratis()}. Con Premium: ${nxTexto()}.">
            <div><span>Gratis</span><span class="lve-pips">${'<i></i>'.repeat(10)}</span><b>${nxUso() ? 'Se renueva cada 3 h' : '10 al día'}</b></div>
            <div><span>Premium</span><span class="lve-inf">${ic('flash')}</span><b>${nxUso() ? 'El doble cada 3 h' : `${nx3h()} cada 3 h`}</b></div></div>` : ''}
          ${g.id === 'uc' ? `<img class="lve-ben-art" src="/public/icons/upcoin-pila.svg" alt="" aria-hidden="true">` : ''}
          ${g.id === 'cr' ? `<div class="lve-chatmock" aria-hidden="true"><span class="av">${esc((yo() || 'tú')[0].toUpperCase())}</span><span><b>@${esc(yo() || 'tu_usuario')}</b><em><img src="/public/icons/premium-crest.svg" alt="">Premium</em><small>¡Qué buen directo!</small></span></div>` : ''}
        </article>`).join('')}
        ${ac ? `<article class="lve-ben lve-ben-ac"><span class="lve-ben-py" aria-hidden="true">${ic('logo-python')}</span><span class="lve-ben-ic">${ic('school-outline')}</span><h3>Aprende con Lurveta Academy</h3><ul><li>${esc(curso?.titulo || 'Cursos de Lurveta Academy')} incluido mientras tu plan ${esc(oLista(planesAc.map(corto)))} esté vigente</li><li>No incluido en el plan ${esc(oLista(planes.filter(x => !x.academy).map(corto)) || 'restante')}</li></ul></article>` : ''}
      </div>
    </section>`;

    const academia = ac && curso ? `<section class="lve-academy" id="lve-academy" aria-labelledby="lve-ac-t">
      <div class="lve-academy-b">
        <p class="lve-kicker">Lurveta Academy${curso.lenguajeNombre ? ` · ${esc(curso.lenguajeNombre)}` : ''}</p>
        <h2 class="lve-h2" id="lve-ac-t">${esc(curso.titulo)}</h2>
        ${curso.subtitulo ? `<p class="lve-lead">${esc(curso.subtitulo)}</p>` : ''}
        <div class="lve-facts">
          <div><b>${nf(curso.modulos)}</b><small>módulos</small></div>
          <div><b>${nf(curso.sesiones)}</b><small>sesiones</small></div>
          ${curso.gratis ? `<div><b>${nf(curso.gratis)}</b><small>gratis para probar</small></div>` : ''}
          ${curso.duracionHoras ? `<div><b>${nf(curso.duracionHoras)} h</b><small>de contenido</small></div>` : ''}
        </div>
        ${curso.progreso ? `<p class="lve-note">Llevas ${curso.progreso.pct}% (${curso.progreso.completadas} de ${curso.progreso.total} sesiones).</p>` : ''}
        <div class="lve-acts"><a class="lve-btn lve-btn-s" href="./academy.html">${curso.acceso ? 'Continuar en Academy' : 'Probar las sesiones gratis'}${ic('arrow-forward')}</a></div>
      </div>
      <div class="lve-academy-ways">
        <p class="lve-kicker">Formas de acceder</p>
        ${curso.gratis ? `<div class="lve-way"><span class="lve-tag ok">Gratis</span><p>Las primeras ${nf(curso.gratis)} sesiones, con tu cuenta</p></div>` : ''}
        <div class="lve-way"><span class="lve-tag pr">Premium</span><p>Incluido en los planes ${esc(yLista(planesAc.map(corto)))} mientras estén vigentes</p></div>
        <div class="lve-way"><span class="lve-tag uc">${nf(curso.precioUC)} Lurs</span><p>Compra individual del curso, con acceso permanente</p></div>
        ${curso.acceso === 'adquirido' ? '<p class="lve-note">Ya compraste este curso: lo conservas con o sin Premium.</p>' : ''}
        ${curso.temas?.length ? `<div class="lve-chips-s">${curso.temas.slice(0, 8).map(t => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
      </div>
    </section>` : '';

    const sel = planes.find(x => x.id === E.plan) || null;
    const cards = planes.map(x => {
      const on = sel?.id === x.id, best = mv?.id === x.id, actual = p?.id === x.id;
      return `<button type="button" class="lve-plancard${on ? ' on' : ''}${x.destacado ? ' dest' : ''}" data-lve-plan="${esc(x.id)}" aria-pressed="${on}">
        <span class="lve-plan-top">${best ? `<span class="lve-tag gold">Mejor valor · ahorra ${mv.pct}%</span>` : x.destacado ? '<span class="lve-tag pr">Recomendado</span>' : '<span></span>'}<span class="lve-radio" aria-hidden="true">${ic('checkmark')}</span></span>
        <span class="lve-plan-n">${esc(corto(x))}</span>
        <span class="lve-plan-d">${esc(x.nombre)}${actual ? ' · <b>tu plan</b>' : ''}</span>
        <span class="lve-plan-p"><b>${usd(x.usd)}</b><small>${best ? `equivale a ${usd(mv.mes)} al mes` : 'pago único'}</small></span>
        <span class="lve-plan-f">
          <span class="${x.academy ? 'si' : 'no'}">${ic(x.academy ? 'school' : 'remove-circle-outline')}${x.academy ? 'Incluye Lurveta Academy' : 'Sin Lurveta Academy'}</span>
          <span class="si">${moneda('lve-uc-xs')}+${nf(x.monedasRegalo)} Lurs de regalo pagando con dinero</span>
          <span class="si">${ic('swap-horizontal')}O págalo con ${nf(x.monedas)} Lurs</span>
        </span>
        ${x.resumen && !/academy/i.test(x.resumen) ? `<span class="lve-plan-r">${esc(x.resumen)}</span>` : ''}
      </button>`;
    }).join('');

    const resumen = sel ? `<p class="lve-kicker">Tu selección</p>
        <h3 class="lve-h2">${esc(sel.nombre)}</h3>
        <div class="lve-kv"><span>Duración</span><b>${sel.dias} días${p ? ' (se suman a tu vigencia)' : ''}</b></div>
        <div class="lve-kv"><span>Lurveta Academy</span><b>${sel.academy ? 'Incluida' : 'No incluida'}</b></div>
        <div class="lve-kv"><span>Regalo pagando con dinero</span><b>+${nf(sel.monedasRegalo)} Lurs</b></div>
        <div class="lve-kv"><span>Renovación</span><b>Manual, sin cobro automático</b></div>
        <div class="lve-total"><span>Total</span><b>${usd(sel.usd)}</b></div>
        ${localDe(c, `plan:${sel.id}`) ? `<p class="lve-note lve-r">≈ ${esc(localDe(c, `plan:${sel.id}`))} con tarjeta</p>` : ''}
        <button type="button" class="lve-btn lve-btn-p lve-btn-w" data-lve-accion="pagar-plan">Continuar al pago${ic('lock-closed')}</button>`
      : `<p class="lve-kicker">Tu selección</p><p class="lve-note">Elige un plan para ver el total, lo que incluye y continuar. No hay nada seleccionado por defecto.</p>`;

    const pago = E.pasoPlan === 'pagar' && sel ? `<section class="lve-checkout" id="lve-plan-pago-box" aria-labelledby="lve-co-t">
      <header class="lve-co-h"><button type="button" class="lve-back sm" data-lve-accion="volver-plan">${ic('chevron-back')}Cambiar de plan</button><ol class="lve-steps"><li class="ok">Elegir</li><li class="on">Pagar</li><li>Listo</li></ol></header>
      <h3 class="lve-h2" id="lve-co-t">Paga ${esc(sel.nombre)} · ${usd(sel.usd)}</h3>
      <p class="lve-note">Elige cómo pagar. Lurveta confirma la compra solo cuando el servidor recibe el pago; nunca ve ni guarda los datos de tu tarjeta.</p>
      <div id="lve-plan-pago" class="lve-pay"></div>
    </section>` : '';

    box.innerHTML = `${gestion}${venc}${hero}${beneficios}${academia}
      <section class="lve-plans" id="lve-planes" aria-labelledby="lve-pl-t">
        <header class="lve-sec-h"><p class="lve-kicker">${p ? 'Renovar o cambiar' : 'Planes'}</p><h2 class="lve-h2" id="lve-pl-t">Elige tu Premium</h2>
          <p class="lve-note">Todos son prepago: pagas una vez y duran los días del plan. ${p ? 'Los días se suman a tu Premium actual.' : 'Ninguno se renueva solo.'}</p></header>
        <div class="lve-plans-grid">
          <div class="lve-plans-list" role="group" aria-label="Planes de Premium">${cards}</div>
          <aside class="lve-aside" aria-live="polite">${resumen}</aside>
        </div>
        ${mv ? `<p class="lve-note">Mejor valor calculado: 12 × ${usd(planes.find(x => x.dias === 30).usd)} = ${usd(mv.doce)} frente a ${usd(planes.find(x => x.id === mv.id).usd)}. Ahorras ${usd(mv.ahorro)}.</p>` : ''}
        ${pago}
      </section>
      <details class="lve-details lve-cond">
        <summary>Condiciones de Premium${ic('chevron-down')}</summary>
        <ul class="lve-req">
          <li><b>Sin cobros automáticos:</b> nunca te cobramos sin que lo pidas. Renovar o cambiar de plan suma los días al vencimiento actual; si no renuevas, Premium vence y vuelves al modo gratuito.</li>
          <li>Pagando con dinero recibes Lurs de regalo; pagando con Lurs, no.</li>
          ${ac ? '<li>Lurveta Academy se incluye solo en los planes que lo indican y mientras estén vigentes. Tu progreso y los cursos comprados con Lurs se conservan.</li>' : ''}
          <li>Puedes retractarte en 5 días hábiles si no lo has empezado a usar. <a href="./terminos_condiciones.html#pagos" target="_blank" rel="noopener">Términos</a></li>
        </ul>
      </details>
      ${sel && E.pasoPlan !== 'pagar' ? `<div class="lve-sum" role="region" aria-label="Plan elegido"><div><b>${usd(sel.usd)} · ${esc(corto(sel))}</b><small>${sel.dias} días · ${sel.academy ? 'con Academy' : 'sin Academy'} · sin renovación automática</small></div><button type="button" class="lve-btn lve-btn-p" data-lve-accion="pagar-plan">Continuar</button></div>` : ''}`;

    const rec = $('#eco-plan-rec');
    if (rec) rec.onchange = e => window.UGPagos?.api('/tienda/mi-plan/recordatorio', { method: 'PUT', body: { activo: e.target.checked } })
      .then(() => aviso(e.target.checked ? 'Te avisaremos antes de que venza' : 'Recordatorio desactivado')).catch(() => aviso('No se pudo guardar'));
    if (E.pasoPlan === 'pagar' && sel) montarPago('plan', sel.id);
  }

  /* ───────────────────────── Lurs ───────────────────────── */
  function pintarTienda() {
    const box = $('#eco-tienda'); if (!box) return;
    if (E.pasoPack === 'pagar' && box.querySelector('#lve-pack-pago')?.dataset.producto === E.pack) return;
    window.UGPagos?.desmontar?.(box.querySelector('#lve-pack-pago'));
    const d = E.d, c = E.c;
    if (!d || !c) { if (E.err) box.innerHTML = `<div class="lve-card lve-err" role="alert">${ic('cloud-offline-outline')}<div><b>No se pudo cargar la tienda</b><p class="lve-note">${esc(E.err.message)}</p></div><button type="button" class="lve-btn lve-btn-g" data-lve-accion="reintentar">Reintentar</button></div>`; return; }
    const total = d.upcoins?.total ?? d.monedas ?? 0, premium = !!d.plan;
    const paqs = c.paquetes || [];
    const sel = paqs.find(x => x.id === E.pack) || null;
    const bono = x => premium ? (x.bonoPase ?? 0) : 0;
    const cards = paqs.map((x, i) => {
      const on = sel?.id === x.id, rate = x.monedas / x.usd;
      return `<button type="button" class="lve-pack${on ? ' on' : ''}" data-lve-pack="${esc(x.id)}" aria-pressed="${on}" aria-label="${nf(x.monedas)} Lurs por ${usd(x.usd)}" style="--i:${i}">
        <span class="lve-radio" aria-hidden="true">${ic('checkmark')}</span>
        <span class="lve-pack-art" aria-hidden="true">${moneda('lve-pack-img', UC_ART[Math.min(i, 3)])}</span>
        <span class="lve-pack-uc"><b>${nf(x.monedas)}</b><small>Lurs</small></span>
        ${premium ? `<span class="lve-pack-bono">+${nf(bono(x))} por Premium</span>` : ''}
        <span class="lve-pack-f"><b class="lve-pack-usd">${usd(x.usd)}</b>${x.extra ? `<span class="lve-tag gold">${esc(x.extra)}</span>` : ''}</span>
        <span class="lve-pack-rate">${nf(rate, 1)} Lurs por cada dólar</span>
      </button>`;
    }).join('');
    const resumen = sel ? `<p class="lve-kicker">Resumen</p>
        <h3 class="lve-h2">${nf(sel.monedas)} Lurs</h3>
        <div class="lve-kv"><span>Recibes</span><b>${nf(sel.monedas + bono(sel))} Lurs${premium ? ` (incluye ${nf(bono(sel))} por Premium)` : ''}</b></div>
        <div class="lve-kv"><span>Saldo después</span><b>${nf(Math.floor(total + sel.monedas + bono(sel)))} Lurs</b></div>
        <div class="lve-kv"><span>Vencimiento</span><b>No vencen</b></div>
        <div class="lve-total"><span>Total</span><b>${usd(sel.usd)}</b></div>
        ${localDe(c, `monedas:${sel.id}`) ? `<p class="lve-note lve-r">≈ ${esc(localDe(c, `monedas:${sel.id}`))} con tarjeta</p>` : ''}
        <button type="button" class="lve-btn lve-btn-p lve-btn-w" data-lve-accion="pagar-pack">Continuar al pago${ic('lock-closed')}</button>`
      : `<p class="lve-kicker">Resumen</p><p class="lve-note">Elige un paquete para ver cuánto recibes, el total y tu saldo después de la compra.</p>`;
    const pago = E.pasoPack === 'pagar' && sel ? `<section class="lve-checkout" aria-labelledby="lve-cop-t">
      <header class="lve-co-h"><button type="button" class="lve-back sm" data-lve-accion="volver-pack">${ic('chevron-back')}Cambiar de paquete</button><ol class="lve-steps"><li class="ok">Elegir</li><li class="on">Pagar</li><li>Listo</li></ol></header>
      <div class="lve-co-prod">${moneda('lve-co-art', UC_ART[Math.min(paqs.indexOf(sel), 3)])}<div><h3 class="lve-h2" id="lve-cop-t">${nf(sel.monedas)} Lurs · ${usd(sel.usd)}</h3><p class="lve-note">${premium ? `Recibes ${nf(sel.monedas + bono(sel))} Lurs con tu bono Premium` : 'Se suman a tus Lurs comprados'}</p></div></div>
      <p class="lve-note">Con tarjeta (Mercado Pago) o PayPal. Los Lurs se acreditan cuando el servidor confirma el pago, una sola vez.</p>
      <div id="lve-pack-pago" class="lve-pay"></div>
    </section>` : '';
    box.innerHTML = `<section class="lve-store-hero" aria-labelledby="lve-st-t">
        <div class="lve-store-hero-b">
          <p class="lve-kicker">Tienda de Lurs</p>
          <h2 class="lve-display sm" id="lve-st-t">Recarga y úsalos<br><span>en toda Lurveta.</span></h2>
          <ul class="lve-uses">
            <li>${ic('gift-outline')}Regalos en lives</li><li>${ic('sparkles-outline')}Mensajes de Nexa</li><li>${ic('diamond-outline')}Premium</li>
            ${conAcademy() || E.ac ? `<li>${ic('school-outline')}Cursos de Academy</li>` : ''}<li>${ic('rocket-outline')}Destacar publicaciones</li><li>${ic('color-palette-outline')}Estilo del perfil</li>
          </ul>
        </div>
        <div class="lve-store-bal">
          ${moneda('lve-store-coin', 'upcoin-grupo')}
          <div><small>Tienes</small><b>${nf(Math.floor(total))}</b><small>Lurs · 1 Lur = US$0,02</small></div>
        </div>
      </section>
      <section class="lve-plans" aria-labelledby="lve-pk-t">
        <header class="lve-sec-h lve-sec-h-row"><div><p class="lve-kicker">Paso 1</p><h2 class="lve-h2" id="lve-pk-t">Elige un paquete</h2></div>${premium && c.bonoPaquete > 0 ? `<span class="lve-tag pr">Premium: +${Math.round(c.bonoPaquete * 100)}% en cada paquete</span>` : ''}</header>
        <div class="lve-plans-grid">
          <div class="lve-packs" role="group" aria-label="Paquetes de Lurs">${cards}</div>
          <aside class="lve-aside" aria-live="polite">${resumen}</aside>
        </div>
        ${pago}
        <p class="lve-note">Los Lurs comprados se usan dentro de Lurveta y no se cambian por dinero (los que ganas como creador sí se pueden retirar). Si no los usas, puedes retractarte en 5 días hábiles. <a href="./terminos_condiciones.html#pagos" target="_blank" rel="noopener">Términos</a></p>
      </section>
      ${c.nexaTarifa ? `<p class="lve-note lve-nx-tarifa">${ic('sparkles-outline')}<span><b>Nexa con Lurs:</b> cuando se acaba tu cupo, cada respuesta se cobra por los tokens que usa: ${nf(c.nexaTarifa.lursMillonEntrada)} Lurs por millón de tokens de entrada y ${nf(c.nexaTarifa.lursMillonSalida)} Lurs por millón de salida. Se activa desde Nexa con «Seguir con Lurs» y puedes pausarlo cuando quieras.</span></p>` : ''}
      ${c.ia?.length ? `<details class="lve-details lve-ia"><summary><span>${ic('sparkles-outline')}Mensajes extra de Nexa <small>${c.ia.map(x => `${x.mensajes} por ${nf(x.monedas)} Lurs`).join(' · ')}</small></span>${ic('chevron-down')}</summary><div id="lve-ia-pago"></div></details>` : ''}
      ${sel && E.pasoPack !== 'pagar' ? `<div class="lve-sum" role="region" aria-label="Paquete elegido"><div><b>${usd(sel.usd)} · ${nf(sel.monedas)} Lurs</b><small>Saldo después: ${nf(Math.floor(total + sel.monedas + bono(sel)))} Lurs</small></div><button type="button" class="lve-btn lve-btn-p" data-lve-accion="pagar-pack">Continuar</button></div>` : ''}`;
    const ia = $('.lve-ia', box);
    if (ia) ia.addEventListener('toggle', () => { if (ia.open && !$('#lve-ia-pago .ugp', ia)) pagos().then(P => P.creditosIA($('#lve-ia-pago'), { alComprar: () => { cargar(true); window.pfLoadEconomia?.(); } })).catch(e => aviso(e.message)); });
    if (E.pasoPack === 'pagar' && sel) montarPago('pack', sel.id);
  }

  async function montarPago(tipo, id) {
    const el = $(tipo === 'plan' ? '#lve-plan-pago' : '#lve-pack-pago'); if (!el) return;
    el.dataset.producto = id;
    try {
      const P = await pagos();
      if (!el.isConnected) return;
      const fin = () => {
        if (tipo === 'plan') { E.pasoPlan = 'elegir'; E.plan = null; } else { E.pasoPack = 'elegir'; E.pack = null; }
        cargar(true); try { window.pfLoadEconomia?.(); window.ugContadorUC?.(); } catch (_) {}
      };
      await P.pagar(el, tipo === 'plan'
        ? { producto: `plan:${id}`, estado: E.d, alExito: () => setTimeout(fin, 1200) }
        : { producto: `monedas:${id}`, estado: E.d, monedas: false, alExito: () => setTimeout(fin, 1200) });
    } catch (e) { el.innerHTML = `<p class="lve-note" role="alert">${esc(e.message)}</p>`; }
  }

  /* ───────────────────────── Actividad ───────────────────────── */
  const METODO = { tarjeta_mp: 'Tarjeta · Mercado Pago', paypal: 'PayPal', saldo: 'Lurs', monedas: 'Lurs', upcoins: 'Lurs', pase: 'Premium' };
  const conUC = h => ['monedas', 'saldo', 'upcoins'].includes(h.metodo);
  function movimientos() {
    const d = E.d; if (!d) return [];
    const out = [];
    (d.historial || []).forEach((h, i) => {
      const plan = h.tipo === 'plan', acc = h.tipo === 'acceso', ia = /^ia:/.test(h.planId || ''), imp = /^impulso:/.test(h.planId || ''), curso = /^curso:/.test(h.planId || '');
      const uso = acc || ia || imp;
      const titulo = plan ? ((E.c?.planes || d.planes || []).find(x => x.id === h.planId)?.nombre || 'Premium') : acc ? 'Acceso directo a un enlace' : ia ? 'Mensajes de Nexa' : imp ? 'Publicación destacada' : curso ? 'Curso de Lurveta Academy' : `Paquete de ${nf(h.monedas)} Lurs`;
      const pagaUC = conUC(h), uc = h.monedas || Math.round((h.usd || 0) / 0.02);
      const rev = h.estado === 'revertida';
      out.push({ id: 'h' + i, tipo: plan ? 'premium' : uso ? 'uso' : 'compra', titulo, fecha: h.fecha, metodo: METODO[h.metodo] || h.metodo || '—',
        ic: plan ? 'diamond-outline' : acc ? 'flash-outline' : ia ? 'sparkles-outline' : imp ? 'rocket-outline' : curso ? 'school-outline' : 'wallet-outline',
        monto: pagaUC ? `−${nf(uc)} Lurs` : (!plan && !uso && !curso) ? `+${nf(h.monedas)} Lurs` : usd(h.usd), sub: pagaUC ? '' : (!plan && !uso && !curso) ? usd(h.usd) : '',
        pos: !pagaUC && !plan && !uso && !curso, estado: rev ? 'Revertida' : 'Completada', cls: rev ? 'no' : 'ok',
        expl: rev ? 'El pago se devolvió o se anuló y lo recibido se descontó.' : plan ? 'Premium se activó al confirmarse el pago. Los días se suman a tu vigencia.' : uso ? 'Pagado con tu saldo de Lurs.' : 'El servidor confirmó el pago y acreditó los Lurs una sola vez.' });
    });
    (E.retiros || []).forEach((r, i) => {
      const e = String(r.estado || '').toLowerCase();
      out.push({ id: 'r' + i, tipo: 'retiro', titulo: 'Retiro de ganancias', fecha: r.fecha, metodo: r.resumen || r.paypalEmail || '—', ic: 'cash-outline',
        monto: usd(r.monto), sub: '', pos: false, estado: e ? e[0].toUpperCase() + e.slice(1) : '—', cls: e === 'rechazado' ? 'no' : e === 'pendiente' ? 'wait' : 'ok',
        ref: r.referencia, nota: r.notas, expl: e === 'pendiente' ? 'En revisión. Tus Lurs ganados quedan reservados para este pago hasta que se procese.' : e === 'rechazado' ? 'El retiro no se pagó; revisa la nota.' : 'Pagado a tu método de cobro.' });
    });
    return out.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  }
  const fila = (m, abierto) => `<li class="lve-mv${abierto ? ' open' : ''}">
    <button type="button" class="lve-mv-b" data-lve-mov="${m.id}" aria-expanded="${!!abierto}">
      <span class="lve-mv-ic t-${m.tipo}">${ic(m.ic)}</span>
      <span class="lve-mv-t"><b>${esc(m.titulo)}</b><small><span class="lve-st ${m.cls}">${esc(m.estado)}</span>${fecha(m.fecha, { day: 'numeric', month: 'short' })} · ${esc(m.metodo)}</small></span>
      <span class="lve-mv-a${m.pos ? ' pos' : ''}"><b>${esc(m.monto)}</b>${m.sub ? `<small>${esc(m.sub)}</small>` : ''}</span>
    </button>
    ${abierto ? `<div class="lve-mv-d">
      <div class="lve-kv"><span>Fecha</span><b>${new Date(m.fecha).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })}</b></div>
      <div class="lve-kv"><span>Método</span><b>${esc(m.metodo)}</b></div>
      <div class="lve-kv"><span>Importe</span><b>${esc(m.monto)}${m.sub ? ` · ${esc(m.sub)}` : ''}</b></div>
      ${m.ref ? `<div class="lve-kv"><span>Comprobante</span><b class="lve-mono">${esc(m.ref)}</b></div>` : ''}
      ${m.nota ? `<div class="lve-kv"><span>Nota</span><b>${esc(m.nota)}</b></div>` : ''}
      <p class="lve-note">${esc(m.expl)}</p>
    </div>` : ''}
  </li>`;
  const avisoHistorial = () => (E.err || E.retirosError) ? `<p class="lve-note" role="status">${E.err ? 'No se pudo actualizar la actividad.' : 'No se pudo actualizar el historial de retiros.'} ${E.retiros !== null || E.err ? 'Los datos disponibles pueden estar desactualizados.' : 'El número de retiros aún no está disponible.'} <button type="button" class="lve-btn lve-btn-g" data-lve-accion="reintentar">Reintentar</button></p>` : '';
  function pintarActividad() {
    const box = $('#lve-actividad'); if (!box) return;
    if (!E.d) { if (E.err) box.innerHTML = `<div class="lve-card lve-err" role="alert">${ic('cloud-offline-outline')}<div><b>No se pudo cargar tu actividad</b><p class="lve-note">${esc(E.err.message)}</p></div><button type="button" class="lve-btn lve-btn-g" data-lve-accion="reintentar">Reintentar</button></div>`; return; }
    const todos = movimientos();
    const F = [['todo', 'Todo'], ['compra', 'Compras'], ['premium', 'Premium'], ['uso', 'Usos'], ['retiro', 'Retiros']];
    const lista = todos.filter(m => E.fil === 'todo' || m.tipo === E.fil);
    const grupos = [];
    for (const m of lista) { const k = new Date(m.fecha).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }); let g = grupos.find(x => x.k === k); if (!g) grupos.push(g = { k, items: [] }); g.items.push(m); }
    const r = E.saldo?.uc?.retenidas || 0, ret = E.saldo?.d?.retencion;
    const comprado = todos.filter(m => m.tipo === 'compra' && m.cls === 'ok').length, gastos = todos.filter(m => m.tipo === 'uso' || m.tipo === 'premium').length;
    box.innerHTML = `<header class="lve-sec-h lve-sec-h-row"><div><p class="lve-kicker">Historial</p><h2 class="lve-h2">Actividad</h2></div>
        <div class="lve-chips" role="group" aria-label="Filtrar movimientos">${F.map(([k, l]) => `<button type="button" data-lve-fil="${k}" aria-pressed="${E.fil === k}">${l}</button>`).join('')}</div></header>
      <div class="lve-act-grid">
        <div class="lve-card lve-act-list">
          ${avisoHistorial()}
          ${grupos.length ? grupos.map(g => `<p class="lve-grp">${esc(g.k)}</p><ul class="lve-mvs">${g.items.map(m => fila(m, E.abierto === m.id)).join('')}</ul>`).join('')
            : `<div class="lve-empty">${ic('receipt-outline')}<b>${E.err || (E.retirosError && ['todo', 'retiro'].includes(E.fil)) ? 'Historial incompleto' : E.fil === 'todo' ? 'Aún no tienes movimientos' : 'Nada en este filtro'}</b><p class="lve-note">Tus compras, planes, usos de Lurs y retiros aparecerán aquí con su estado.</p><button type="button" class="lve-btn lve-btn-g" data-lve-ir="upcoins">Recargar Lurs</button></div>`}
        </div>
        <aside class="lve-act-side">
          ${r > 0 ? `<div class="lve-card lve-hold">${ic('lock-closed-outline')}<div><b>${nf(r, 2)} Lurs en retención</b><p class="lve-note">Pasan solos a retirables en ${ret?.dias || 7} días${ret?.proxima ? `. Próximo: ${new Date(ret.proxima).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}.</p></div></div>` : ''}
          <div class="lve-card lve-act-sum"><div><b>${comprado}</b><small>compras confirmadas</small></div><div><b>${gastos}</b><small>usos y planes</small></div><div><b>${E.retiros === null ? '—' : E.retiros.length}</b><small>retiros</small></div></div>
          <p class="lve-note">Se muestran tus últimas 25 compras y tus retiros. Los regalos que envías en lives están en el historial del live.</p>
        </aside>
      </div>`;
  }
  function pintarRecientes() {
    const box = $('#lve-recent'); if (!box || !E.d) return;
    const m = movimientos().slice(0, 4);
    box.innerHTML = avisoHistorial() + (m.length ? `<ul class="lve-mvs">${m.map(x => fila(x, false).replace('data-lve-mov', 'data-lve-mov-ir')).join('')}</ul>`
      : `<div class="lve-empty sm">${ic('receipt-outline')}<p class="lve-note">${E.err || E.retirosError ? 'No se pudo comprobar toda tu actividad.' : 'Tu primera recarga o tu primer plan aparecerán aquí.'}</p></div>`);
  }

  function pintar() { pintarFeature(); pintarPremium(); pintarTienda(); pintarActividad(); pintarRecientes(); pintarRetiros(); periodo(); estado(); }
  function estado() {
    const el = $('#lve-estado'); if (!el) return;
    el.innerHTML = E.d?.plan ? `<span class="lve-pill on">${ic('diamond')}Premium</span>` : E.err ? `<span class="lve-pill off">${ic('cloud-offline-outline')}Sin conexión</span>` : '';
  }

  /* ───────────────────────── Saldo (desde 09-economia.js) ───────────────────────── */
  function saldo(d, uc) {
    E.saldo = { d, uc };
    const c = uc.compradas || 0, g = uc.ganadas || 0, r = uc.retenidas || 0, t = c + g + r;
    const bar = $('#lve-bar');
    if (bar) {
      bar.classList.toggle('vacia', !t);
      const [ic_, ig, ir] = $$('i', bar);
      ic_.style.width = t ? `${c / t * 100}%` : '0'; ig.style.width = t ? `${g / t * 100}%` : '0'; ir.style.width = t ? `${r / t * 100}%` : '0';
      bar.setAttribute('aria-label', `Comprados ${nf(c)} Lurs, ganados ${nf(g, 2)} Lurs, en retención ${nf(r, 2)} Lurs`);
    }
    const s = d.saldo || 0, min = d.minRetiroUC || 500, pct = Math.min(1, g / min);
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set('lve-ret-uc', nf(g, 2)); set('lve-ret-usd', usd(s));
    const fill = $('#lve-goal-fill'); if (fill) fill.style.width = `${pct * 100}%`;
    set('lve-goal-txt', d.solicitudPagoPendiente ? 'Tienes un retiro en revisión: tus Lurs ganados están reservados para ese pago.'
      : d.puedeRetirar ? `Ya puedes retirar ${nf(g, 2)} Lurs (${usd(s)}).`
      : g >= min ? 'Alcanzaste el mínimo. Completa los requisitos para poder retirar.'
      : `Te faltan ${nf(min - g, 2)} Lurs ganados para tu primer retiro (mínimo ${nf(min)} UC = US$10).`);
    set('lve-mc-txt', g >= min ? 'Llegaste al mínimo de retiro.' : `Llevas ${nf(g, 2)} de ${nf(min)} Lurs ganados para retirar.`);
    set('lvc-hold', `${nf(r, 2)} Lurs`);
    set('lvc-hold-txt', r > 0 && d.retencion?.proxima ? `Próxima liberación: ${new Date(d.retencion.proxima).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : `Pasa sola a retirables en ${d.retencion?.dias || 7} días`);
    periodo();
    const req = $('#lvc-req');
    if (req) {
      const actividad = (d.juegosElegibles || 0) > 0 || d.ingresosLive === true || d.puedeRetirar === true;
      const actividadConocida = typeof d.ingresosLive === 'boolean';
      const it = [[g >= min, `Mínimo ${nf(min)} Lurs ganados`, g >= min ? 'Listo' : `Te faltan ${nf(min - g, 2)} Lurs`],
        [!!(d.isVerificado && d.verificadoNivel >= 1), 'Verificación nivel 1 o más', d.isVerificado && d.verificadoNivel >= 1 ? `Nivel ${d.verificadoNivel}` : 'Pendiente'],
        [actividad, 'Descargas en tus aportes o ingresos de lives liberados', actividad ? 'Cumplido' : actividadConocida ? 'Pendiente' : 'Por confirmar con el servidor'],
        [!!d.metodoCobro, 'Método de cobro configurado', d.metodoCobro ? esc(d.metodoCobro.resumen) : 'Configúralo abajo'],
        [!!d.metodoCobro && !d.esperaCobroHasta, 'Método de cobro habilitado', d.esperaCobroHasta ? `Disponible desde ${esc(new Date(d.esperaCobroHasta).toLocaleString('es-CO'))}` : d.metodoCobro ? 'Listo' : 'Configúralo abajo'],
        [!!d.emailVerificado, 'Email verificado', d.emailVerificado ? 'Listo' : 'Pendiente']];
      req.innerHTML = it.map(([ok, t, sub]) => `<li class="${ok ? 'ok' : ''}"><span class="lvc-chk" aria-hidden="true">${ic(ok ? 'checkmark' : 'ellipse-outline')}</span><span><b>${t}</b><small>${sub}</small></span><span class="lve-sr">${ok ? 'cumplido' : 'pendiente'}</span></li>`).join('');
    }
    if (!E.d) estado();
    if ($('#economia-view')?.dataset.lveSec === 'actividad' && E.d && r !== (E._r || 0)) { E._r = r; pintarActividad(); }
  }

  function periodo() {
    const st = typeof _ecoStats !== 'undefined' ? _ecoStats : null, el = $('#lvc-per'); if (!el) return;
    if (!st) { el.textContent = '—'; return; }
    el.textContent = `${nf((st.totales?.gananciaUsd || 0) / 0.02, 1)} Lurs`;
    const t = $('#lvc-per-txt'); if (t) t.textContent = `Últimos ${st.dias} días · incluye retención`;
  }
  function pintarRetiros() {
    const box = $('#lvc-retiros'); if (!box) return;
    if (!E.retiros) { if (E.d || E.err) box.innerHTML = avisoHistorial(); return; }
    if (!E.retiros.length) { box.innerHTML = avisoHistorial() + (E.retirosError ? '' : `<div class="lvc-empty sm">${ic('cash-outline')}<p>Aún no has solicitado retiros. Cuando llegues a 500 Lurs ganados podrás pedir el primero.</p></div>`); return; }
    const col = { completado: 'ok', procesado: 'ok', pendiente: 'wait', rechazado: 'no' };
    box.innerHTML = avisoHistorial() + `<ol class="lvc-tl">${E.retiros.slice(0, 8).map(r => { const e = String(r.estado || '').toLowerCase(); return `<li class="${col[e] || ''}"><span class="lvc-tl-dot" aria-hidden="true"></span>
      <span class="lvc-tl-b"><b>${usd(r.monto)}</b><small>${fecha(r.fecha)} · ${esc(r.resumen || r.paypalEmail || '—')}</small>${r.referencia ? `<small class="lve-mono">Comprobante ${esc(r.referencia)}</small>` : ''}${r.notas ? `<small>${esc(r.notas)}</small>` : ''}</span>
      <span class="lve-st ${col[e] || 'wait'}">${esc(e ? e[0].toUpperCase() + e.slice(1) : '—')}</span></li>`; }).join('')}</ol>`;
  }

  /* ───────────────────────── Navegación ───────────────────────── */
  function tinta() {
    const nav = $('#eco-subnav'), on = nav && $('button[data-sec].active', nav), i = nav && $('.lve-nav-ink', nav);
    if (!on || !i) return;
    i.style.width = `${on.offsetWidth}px`; i.style.transform = `translateX(${on.offsetLeft}px)`;
    if (on.offsetLeft < nav.scrollLeft || on.offsetLeft + on.offsetWidth > nav.scrollLeft + nav.clientWidth) nav.scrollTo({ left: on.offsetLeft - 16, behavior: quieto() ? 'auto' : 'smooth' });
  }
  function ir(sec, ancla) {
    window.ecoSec?.(sec);
    const top = $('#eco-subnav');
    requestAnimationFrame(() => {
      const el = ancla ? $(ancla) : null;
      if (el) el.scrollIntoView({ behavior: quieto() ? 'auto' : 'smooth', block: 'start' });
      else if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ behavior: 'auto', block: 'start' });
    });
  }
  function alAbrir(sec) {
    tinta();
    if (['inicio', 'premium', 'upcoins', 'actividad', 'creador'].includes(sec)) cargar();
    if (sec === 'creador') setTimeout(periodo, 900);
    view.classList.remove('lve-entra'); void view.offsetWidth; if (!quieto()) view.classList.add('lve-entra');
  }

  view.addEventListener('click', e => {
    const t = e.target.closest('[data-lve-ir],[data-lve-plan],[data-lve-pack],[data-lve-accion],[data-lve-fil],[data-lve-mov],[data-lve-mov-ir]');
    if (!t || !view.contains(t)) return;
    const a = t.dataset.lveAccion;
    if (t.dataset.lveIr) { ir(t.dataset.lveIr, t.dataset.lveAncla); return; }
    if (t.dataset.lveMovIr) { E.abierto = t.dataset.lveMovIr; ir('actividad'); pintarActividad(); return; }
    if (t.dataset.lveMov) { E.abierto = E.abierto === t.dataset.lveMov ? null : t.dataset.lveMov; pintarActividad(); $(`[data-lve-mov="${t.dataset.lveMov}"]`)?.focus(); return; }
    if (t.dataset.lveFil) { E.fil = t.dataset.lveFil; E.abierto = null; pintarActividad(); $(`[data-lve-fil="${E.fil}"]`)?.focus(); return; }
    if (a === 'reintentar') { E.err = null; cargar(true); return; }
    if (a === 'renovar') { E.plan = t.dataset.lvePlan; E.pasoPlan = 'pagar'; pintarPremium(); $('#lve-plan-pago-box')?.scrollIntoView({ behavior: quieto() ? 'auto' : 'smooth', block: 'start' }); return; }
    if (t.dataset.lvePlan && !a) {
      if (E.pasoPlan === 'pagar') E.pasoPlan = 'elegir';
      E.plan = E.plan === t.dataset.lvePlan ? null : t.dataset.lvePlan; pintarPremium(); $(`[data-lve-plan="${t.dataset.lvePlan}"]`)?.focus(); return;
    }
    if (t.dataset.lvePack) {
      if (E.pasoPack === 'pagar') E.pasoPack = 'elegir';
      E.pack = E.pack === t.dataset.lvePack ? null : t.dataset.lvePack; pintarTienda(); $(`[data-lve-pack="${t.dataset.lvePack}"]`)?.focus(); return;
    }
    if (a === 'pagar-plan' && E.plan) { E.pasoPlan = 'pagar'; pintarPremium(); requestAnimationFrame(() => $('#lve-plan-pago-box')?.scrollIntoView({ behavior: quieto() ? 'auto' : 'smooth', block: 'start' })); return; }
    if (a === 'pagar-pack' && E.pack) { E.pasoPack = 'pagar'; pintarTienda(); requestAnimationFrame(() => $('#lve-pack-pago')?.closest('.lve-checkout')?.scrollIntoView({ behavior: quieto() ? 'auto' : 'smooth', block: 'start' })); return; }
    if (a === 'volver-plan') { E.pasoPlan = 'elegir'; pintarPremium(); $('#lve-planes')?.scrollIntoView({ block: 'start' }); return; }
    if (a === 'volver-pack') { E.pasoPack = 'elegir'; pintarTienda(); return; }
  });
  // Pestañas con teclado (flechas, Inicio, Fin)
  $('#eco-subnav')?.addEventListener('keydown', e => {
    const bs = $$('#eco-subnav button[data-sec]'), i = bs.indexOf(document.activeElement); if (i < 0) return;
    const j = e.key === 'ArrowRight' ? (i + 1) % bs.length : e.key === 'ArrowLeft' ? (i - 1 + bs.length) % bs.length : e.key === 'Home' ? 0 : e.key === 'End' ? bs.length - 1 : -1;
    if (j < 0) return; e.preventDefault(); bs[j].focus(); window.ecoSec?.(bs[j].dataset.sec);
  });
  addEventListener('resize', () => requestAnimationFrame(tinta), { passive: true });
  window.addEventListener('ug:tab', e => { if (e.detail === 'economia') requestAnimationFrame(tinta); });
  window.addEventListener('ug:upcoins', () => { if (E.d) setTimeout(() => cargar(true), 600); });

  /* ───────────────────────── Campaña Premium (periódica) ─────────────────────────
     Para cuentas sin Premium vigente: como mucho una vez cada 7 días por cuenta (desde que se muestra),
     nunca sobre otro diálogo, un pago, la ficha de una publicación, Nexa o el banner legal. */
  const CADA = 7 * 864e5;
  async function claveCampana(cuenta) {
    try {
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cuenta));
      return 'lve_campana_v2_' + [...new Uint8Array(bytes)].map(n => n.toString(16).padStart(2, '0')).join('');
    } catch (_) { return ''; }
  }
  const conPase = () => { const v = ls('ug_pase_hasta').split('|'); return v[0] === yo() && +v[1] > Date.now(); };
  function bloqueada() {
    const tab = document.body.dataset.tab || 'main';
    const v3 = document.documentElement.classList.contains('lv3app') && !document.documentElement.classList.contains('v3-legado') && !['home', 'explore'].includes(document.documentElement.dataset.v3 || 'home');   // app v3: no interrumpe un flujo (publicar, ficha, ajustes…)
    return document.hidden || v3 || !['main', 'economia'].includes(tab) || (tab === 'economia' && view.dataset.lveSec !== 'inicio')
      || !!document.querySelector('dialog[open], .modal-overlay.show, #detail-sheet.open, #detail-overlay.show, #nxPanel.open, .ugp-fiesta, .pf-modal.show, .show[role="dialog"], .ugv-abierto, #pf-settingsModal.show')
      || [...document.querySelectorAll('.ugl-raiz, #ug-legal, [data-ugl]')].some(x => x.offsetParent !== null);
  }
  function campanaHTML() {
    const c = E.c || {}, planes = c.planes || [], ac = conAcademy();
    const ref = planes.find(p => p.destacado) || planes[0];
    const planesAc = planes.filter(p => p.academy).map(corto);
    return `<div class="lve-camp-in">
      <button type="button" class="lve-camp-x" data-lve-camp="cerrar" aria-label="Cerrar">${ic('close')}</button>
      <div class="lve-camp-art"><img class="lve-camp-crest" src="/public/icons/premium-crest.svg" alt="" aria-hidden="true">${escena({ grande: true })}</div>
      <div class="lve-camp-b">
        <p class="lve-kicker">${ac ? 'Nuevo · Lurveta Premium × Academy' : 'Lurveta Premium'}</p>
        <h2 class="lve-display" id="lve-camp-t">${ac ? 'Más posibilidades.<br><span>Nuevas habilidades.</span>' : 'Más Nexa.<br><span>Más visibilidad.</span>'}</h2>
        <p class="lve-lead">${ac ? `Premium te da ${nxTexto()} y más visibilidad. Con el plan ${esc(oLista(planesAc))}, además aprendes Python en Lurveta Academy.` : `${nxPlan()}, más visibilidad para lo que publicas y Lurs de regalo al pagar con dinero.`}</p>
        <ul class="lve-ticks">
          <li>${ic('gift')}Lurs de regalo al pagar con dinero</li>
          <li>${ic('sparkles')}${nxPlan()}</li>
          ${ac ? `<li>${ic('school')}${esc(E.ac?.titulo?.split(':')[0] || 'Python Professional')} en Lurveta Academy${E.ac?.gratis ? ` · ${E.ac.gratis} sesiones gratis` : ''}</li>` : `<li>${ic('trending-up')}Más visibilidad en el inicio</li>`}
        </ul>
        ${ref ? `<p class="lve-camp-price"><b>${usd(ref.usd)}</b><span>Plan ${esc(corto(ref))} · ${ref.dias} días${ref.academy ? ' con Academy' : ''}<br><small>Prepago · sin renovación automática</small></span></p>` : ''}
        <div class="lve-acts"><button type="button" class="lve-btn lve-btn-p lve-btn-l" data-lve-camp="ver">Ver planes y beneficios${ic('arrow-forward')}</button><button type="button" class="lve-btn lve-btn-g lve-btn-l" data-lve-camp="cerrar">Ahora no</button></div>
      </div>
    </div>`;
  }
  async function mostrarCampana() {
    const cuenta = yo();
    if (!tok() || !cuenta || !E.d || E.err || bloqueada() || conPase() || E.d.plan) return false;
    const clave = await claveCampana(cuenta);
    if (cuenta !== yo() || !tok() || E.err || bloqueada() || conPase() || E.d?.plan) return false;
    const legacy = `lve_campana_${cuenta}`;
    const anterior = Math.max(Number(ls(clave)) || 0, Number(ls(legacy)) || 0);
    if (Date.now() - anterior < CADA) {
      if (clave) try { localStorage.setItem(clave, String(anterior)); localStorage.removeItem(legacy); } catch (_) {}
      return true;
    }
    let dlg = $('#lve-campana');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'lve-campana'; dlg.className = 'lve-camp'; dlg.setAttribute('aria-labelledby', 'lve-camp-t');
      document.body.appendChild(dlg);
      const cerrar = () => { dlg.classList.add('sale'); setTimeout(() => { dlg.close(); dlg.classList.remove('sale'); }, quieto() ? 0 : 220); };
      dlg.addEventListener('click', e => {
        const b = e.target.closest('[data-lve-camp]');
        if (e.target === dlg) return cerrar();   // fuera del panel
        if (!b) return;
        if (b.dataset.lveCamp === 'ver') { dlg.close(); if (window.ugPedirSesion?.('ver Premium') !== false) { window.switchTab?.('economia'); setTimeout(() => window.ecoSec?.('premium'), 60); } }
        else cerrar();
      });
      dlg.addEventListener('cancel', e => { e.preventDefault(); cerrar(); });
    }
    dlg.innerHTML = campanaHTML();
    dlg.showModal();
    try { localStorage.setItem(clave || legacy, String(Date.now())); if (clave) localStorage.removeItem(legacy); } catch (_) {}
    $('[data-lve-camp="ver"]', dlg)?.focus();
    return true;
  }
  async function campana(intento = 0) {
    // Con la app v3 la promoción de planes es su banner (una o dos veces por semana): este aviso antiguo no se muestra
    if (document.documentElement.classList.contains('lv3app')) return;
    const cuenta = yo();
    if (!tok() || !cuenta || conPase()) return;
    const clave = await claveCampana(cuenta);
    if (!tok() || cuenta !== yo()) return;
    if (Date.now() - (Number(ls(clave)) || 0) < CADA) return;
    if (bloqueada()) { if (intento < 8) setTimeout(() => campana(intento + 1), 7000); return; }
    await cargar(); await E.acProm;
    if (cuenta !== yo() || !tok() || !E.d || E.err || E.d.plan) return;
    if (!await mostrarCampana() && intento < 8) setTimeout(() => campana(intento + 1), 7000);
  }
  if (document.readyState === 'complete') setTimeout(campana, 9000); else addEventListener('load', () => setTimeout(campana, 9000));

  // Iconos de los componentes existentes de upgames-extras.js (misiones, regalos, nombre, referidos, promoción) sin emojis
  const ICX = { misiones: 'trophy-outline', regalar: 'gift-outline', nombre: 'create-outline', estilo: 'color-palette-outline' };
  const iconos = () => {
    $$('#ugx-hub .ugx-tile[data-ugx]').forEach(b => { const sp = b.querySelector(':scope > span:first-child'); if (sp && !sp.querySelector('ion-icon')) sp.innerHTML = ic(ICX[b.dataset.ugx] || 'sparkles-outline'); });
    $$('#ugx-referidos .ugx-ref-ic, #ugx-promo-live .ugx-ref-ic').forEach(x => { if (!x.querySelector('ion-icon')) x.innerHTML = ic(x.closest('#ugx-promo-live') ? 'rocket-outline' : 'people-outline'); });
  };
  ['#ugx-hub', '#ugx-referidos', '#ugx-promo-live'].forEach(s => { const el = $(s); if (el) new MutationObserver(iconos).observe(el, { childList: true, subtree: true }); });

  window.LVE = { cargar, saldo, alAbrir, ir, periodo, campana: mostrarCampana };
  requestAnimationFrame(tinta);
})();
