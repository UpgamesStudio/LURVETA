/* ══════════════════════════════════════════════════════════════════
   Lurveta · Pagos — un componente para todos los cobros.
   Métodos, en este orden:
     1. 💳 Tarjeta de crédito o débito — Mercado Pago (Card Payment Brick);
        si Mercado Pago no está activo, el botón de tarjeta de PayPal.
        En los planes Premium, además, «PSE o saldo de Mercado Pago»: se paga en la página de Mercado Pago y se vuelve solo.
     2. PayPal.
     3. Lurs (los comprados y los ganados como creador: una sola moneda).
   Los formularios de tarjeta los dibujan Mercado Pago / PayPal: los datos de la
   tarjeta nunca pasan por Lurveta.
   Uso:
     UGPagos.pagar(el, { producto: 'plan:pase30', alExito })
     UGPagos.tienda(el, { alComprar })        // paquetes de Lurs
     UGPagos.planes(el, { alComprar })        // Premium
     UGPagos.vuelta(id)                       // al volver de la página de Mercado Pago (?compra=ID)
     UGPagos.pagar(el, { producto: 'business:<espacio>:<plan>', alExito })   // plan Business: solo tarjeta (Mercado Pago), precio cotizado por el servidor
   ══════════════════════════════════════════════════════════════════ */
'use strict';
(() => {
  if (window.UGPagos) return;
  const API = (window.UG_CONFIG && window.UG_CONFIG.API_URL) || 'https://api.lurveta.com';
  const token = () => { try { return localStorage.getItem('token') || ''; } catch (_) { return ''; } };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => { n = +n || 0; return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n); };
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9_-]/g, '');
  const local = (monto, moneda) => { try { return new Intl.NumberFormat('es-CO', { style: 'currency', currency: moneda, maximumFractionDigits: moneda === 'COP' || moneda === 'CLP' ? 0 : 2 }).format(monto); } catch (_) { return `${moneda} ${monto}`; } };

  async function api(path, opts = {}) {
    const r = await fetch(API + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(token() ? { Authorization: `Bearer ${token()}` } : {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.success === false) { const e = new Error(d.error || 'Error de conexión'); e.status = r.status; e.data = d; throw e; }
    return d;
  }
  // Reporta al servidor un fallo que solo ocurre en el navegador del usuario
  const diag = (nombre, mensaje, contexto = '') => {
    try { fetch(API + '/live/diag', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: 'pagos', nombre, mensaje: String(mensaje).slice(0, 240), contexto }), keepalive: true }).catch(() => {}); } catch (_) {}
  };

  const css = `
  .ugp{display:flex;flex-direction:column;gap:10px;font-family:inherit}
  .ugp-card{position:relative;padding:14px;border-radius:16px;background:linear-gradient(135deg,rgba(50,213,131,.16),rgba(90,200,250,.10));border:1.5px solid rgba(50,213,131,.55);box-shadow:0 10px 30px -14px rgba(50,213,131,.6)}
  .ugp-card-h{display:flex;align-items:center;gap:10px;margin-bottom:10px}
  .ugp-card-h b{font-size:1rem;color:#fff;display:block;line-height:1.25}
  .ugp-card-h small{display:block;color:#A3A8B6;font-size:.75rem;margin-top:2px}
  .ugp-ic{width:40px;height:40px;border-radius:12px;background:#32D583;color:#06210f;display:flex;align-items:center;justify-content:center;font-size:1.3rem;flex-shrink:0}
  .ugp-tag{position:absolute;top:-9px;right:12px;padding:2px 8px;border-radius:6px;background:#32D583;color:#06210f;font-size:.62rem;font-weight:800;letter-spacing:.04em}
  .ugp-brands{display:flex;gap:6px;margin:-2px 0 10px 50px;flex-wrap:wrap}
  .ugp-brands span{padding:2px 7px;border-radius:5px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12);font-size:.62rem;font-weight:800;letter-spacing:.04em;color:#dfe3ea}
  .ugp-precio{margin-left:auto;text-align:right;font-weight:800;color:#fff;font-size:1rem;white-space:nowrap}
  .ugp-precio small{display:block;color:#A3A8B6;font-size:.68rem;font-weight:600}
  .ugp-com{display:block;color:#9AA0AE;font-size:.72rem;margin:2px 0 6px}
  .ugp-or{display:flex;align-items:center;gap:10px;color:#6C7180;font-size:.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.08em}
  .ugp-or::before,.ugp-or::after{content:'';flex:1;height:1px;background:rgba(255,255,255,.1)}
  .ugp-resumen{padding:11px 13px;border-radius:12px;background:rgba(90,200,250,.07);border:1px solid rgba(90,200,250,.22);font-size:.82rem;line-height:1.5;color:#dfe6f2}
  .ugp-resumen small{display:block;margin-top:6px;color:#9aa3b5;font-size:.72rem}.ugp-resumen a{color:#5AC8FA}
  .ugp-safe{font-size:.72rem;color:#8a90a0;line-height:1.5;text-align:center;margin:0}
  .ugp-msg{font-size:.8rem;color:#A3A8B6;text-align:center;padding:10px;border-radius:12px;background:rgba(255,255,255,.04);margin:0}
  .ugp-msg.warn{color:#ffd27a;background:rgba(255,204,77,.08);border:1px solid rgba(255,204,77,.22)}
  .ugp-msg.ok{color:#7ff0b5;background:rgba(50,213,131,.1);border:1px solid rgba(50,213,131,.3)}
  .ugp-preg{padding:16px;border-radius:14px;background:rgba(255,204,77,.08);border:1px solid rgba(255,204,77,.32);display:flex;flex-direction:column;gap:10px}
  .ugp-preg p{margin:0;color:#fff;font-size:1rem;line-height:1.45;font-weight:600;outline:none;border-radius:6px}.ugp-preg p:focus-visible{box-shadow:0 0 0 2px #ffd27a}
  .ugp-preg .ugp-alt{justify-content:center;min-height:48px;text-align:center}
  .ugp-load{height:48px;border-radius:24px;background:linear-gradient(90deg,rgba(255,255,255,.05),rgba(255,255,255,.1),rgba(255,255,255,.05));background-size:200% 100%;animation:ugpSk 1.2s infinite}
  @keyframes ugpSk{to{background-position:-200% 0}}
  .ugp-alt{display:flex;align-items:center;gap:10px;width:100%;padding:12px 14px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#fff;font:inherit;font-weight:700;font-size:.88rem;cursor:pointer;text-align:left}
  .ugp-alt:disabled{opacity:.5;cursor:default}
  .ugp-alt small{display:block;color:#A3A8B6;font-weight:500;font-size:.72rem}
  .ugp-alt .e{font-size:1.3rem}
  .ugp-alt .p{margin-left:auto;color:#ffcc4d;white-space:nowrap}
  .ugp-packs{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:10px}
  .ugp-pack{position:relative;padding:14px 8px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);text-align:center;cursor:pointer;color:inherit;font:inherit;transition:border-color .15s,background .15s,transform .12s}
  .ugp-pack:active{transform:scale(.97)}
  .ugp-pack.on{border-color:#ffcc4d;background:rgba(255,204,77,.09)}
  .ugp-pack .m{font-size:1.1rem;font-weight:800;color:#ffcc4d}
  .ugp-pack .u{font-size:.82rem;color:#A3A8B6;font-weight:700;margin-top:2px}
  .ugp-pack .x{position:absolute;top:-8px;right:8px;padding:2px 6px;border-radius:6px;background:#32D583;color:#06210f;font-size:.62rem;font-weight:800}
  .ugp-plan .m{color:#5AC8FA}
  .ugp-bal{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:14px;background:rgba(255,204,77,.08);border:1px solid rgba(255,204,77,.22)}
  .ugp-bal b{font-size:1.4rem;color:#ffcc4d}
  .ugp-bal small{color:#A3A8B6;font-size:.75rem}
  .ugp-mp{min-height:60px}
  .ugp-uc{border-color:rgba(255,204,77,.35)!important;background:rgba(255,204,77,.07)!important}
  .ugp-fiesta{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.65);backdrop-filter:blur(5px);padding:16px}
  .ugp-fiesta-c{width:min(380px,100%);text-align:center;background:linear-gradient(160deg,#16202a,#0e1117);border:1px solid rgba(255,204,77,.4);border-radius:22px;padding:26px 20px;color:#eef1f6;animation:ugpPop .35s cubic-bezier(.2,1.4,.4,1)}
  .ugp-fiesta-ic{font-size:3.2rem;animation:ugpBrillo 1.6s ease-in-out infinite}
  .ugp-fiesta-c b{display:block;font-size:1.25rem;margin:8px 0 6px}.ugp-fiesta-c p{margin:0 0 16px;color:#b9c0cd;font-size:.9rem;line-height:1.5}
  .ugp-fiesta-c button{border:0;border-radius:12px;padding:12px 26px;background:#32D583;color:#04110a;font-weight:800;font-size:.95rem;cursor:pointer;font-family:inherit}
  @keyframes ugpPop{from{transform:scale(.6);opacity:0}}@keyframes ugpBrillo{50%{transform:scale(1.15);filter:drop-shadow(0 0 14px rgba(255,204,77,.8))}}`;
  function estilos() { if (document.getElementById('ugp-css')) return; const s = document.createElement('style'); s.id = 'ugp-css'; s.textContent = css; document.head.appendChild(s); }

  const MOTIVOS = {
    sin_configurar: 'Los pagos con tarjeta se están activando. Vuelve en unos minutos.',
    credenciales_invalidas: 'Los pagos con tarjeta están en mantenimiento en este momento. Puedes pagar con tus Lurs.',
    no_disponible: 'El procesador de pagos no responde en este momento. Inténtalo de nuevo en unos minutos.',
  };

  let desfase = null;   // hora del servidor menos el reloj interno de la página (que no cambia si alguien mueve la hora del celular)
  const horaServidor = () => desfase == null ? undefined : Math.round(desfase + performance.now());
  let cat = null, nexaTexto = '50 mensajes de Nexa cada 3 horas (hasta 700 por semana)';   // los límites de Nexa Premium los fija el servidor (/tienda/catalogo)
  const catalogo = () => (cat = cat || api('/tienda/catalogo').then(c => { nexaTexto = c?.nexaPremium?.texto || nexaTexto; if (c?.ahora) desfase = c.ahora - performance.now(); return c; }).catch(e => { cat = null; throw e; }));
  const UGPAGOS_NEXA = () => nexaTexto;
  // Compatibilidad: el live usaba /live/config
  const config = catalogo;

  const sdks = new Map();
  function cargarScript(src, global) {
    if (window[global]) return Promise.resolve(window[global]);
    if (sdks.has(src)) return sdks.get(src);
    const promesa = new Promise((ok, ko) => {
      const s = document.createElement('script'); s.src = src; s.async = true;
      const fallo = () => { clearTimeout(reloj); s.onload = s.onerror = null; s.remove();
        diag('sdk_no_carga', src.split('?')[0], navigator.onLine ? 'online' : 'offline');
        ko(new Error('No se pudo cargar el procesador de pagos.')); };
      const reloj = setTimeout(fallo, 15000);
      s.onload = () => { if (!window[global]) return fallo(); clearTimeout(reloj); ok(window[global]); };
      s.onerror = fallo; document.head.appendChild(s);
    });
    sdks.set(src, promesa);
    promesa.catch(() => { if (sdks.get(src) === promesa) sdks.delete(src); });
    return promesa;
  }
  const cargarPayPal = id => cargarScript(`https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(id)}&currency=USD&intent=capture&components=buttons,funding-eligibility&enable-funding=card&disable-funding=paylater,venmo`, 'paypal');
  const cargarMP = () => cargarScript('https://sdk.mercadopago.com/js/v2', 'MercadoPago');
  // En la app v3 el formulario de tarjeta toma los colores del diseño (ámbar sobre negro) en vez del azul y turquesa de Mercado Pago
  const V3_MP = { baseColor: '#F2A65A', baseColorFirstVariant: '#E8954A', baseColorSecondVariant: '#F7C48F', formBackgroundColor: '#0F0E13', inputBackgroundColor: '#16141B',
    secondaryBackgroundColor: '#16141B', tertiaryBackgroundColor: '#1E1A17', textPrimaryColor: '#F4F1EC', textSecondaryColor: '#A39C93', buttonTextColor: '#0B0A0C',
    outlinePrimaryColor: 'rgba(255,255,255,.14)', outlineSecondaryColor: 'rgba(242,166,90,.55)', fontSizeMedium: '15px', borderRadiusMedium: '14px', borderRadiusLarge: '18px', borderRadiusFull: '999px', formPadding: '18px' };

  /** Precio en USD del producto según el catálogo (el servidor vuelve a calcularlo al cobrar). */
  function usdDe(c, producto, metodo) {
    const [t, id] = producto.split(':');
    if (t === 'monedas') { const p = c.paquetes.find(x => x.id === id); return p.total?.[metodo] ?? p.usd; }   // + comisión de la pasarela
    if (t === 'plan') return c.planes.find(x => x.id === id).usd;
    if (t === 'acceso') return c.acceso.usd;
    return (ucDe(c, producto) || 0) * c.monedaUsd;
  }
  /** Precio en Lurs (null: se compra con dinero, p. ej. un paquete de Lurs). */
  function ucDe(c, producto) {
    const [t, id] = producto.split(':');
    if (t === 'plan') return c.planes.find(x => x.id === id).monedas;
    if (t === 'acceso') return c.acceso.monedas;
    if (t === 'ia') return c.ia?.find(x => x.id === id)?.monedas ?? null;
    if (t === 'impulso') {   // impulso:<id> (1 día Estándar) o impulso:<id>:<días>:<nivel>
      const [, , dias, nivel] = producto.split(':');
      if (/^uc\d+$/.test(nivel || '')) return Number(nivel.slice(2));   // inversión libre
      return dias ? (c.impulso?.precios?.[nivel]?.[dias] ?? null) : (c.impulso?.monedas ?? null);
    }
    return null;
  }
  const soloUC = producto => /^(ia|impulso):/.test(producto);

  /** Celebración al terminar una compra (la notificación queda además en la campana). */
  function celebrar(d, producto) {
    const t = producto.split(':')[0];
    const [ic, titulo, sub] = t === 'business' ? ['💼', '¡Plan Business activado!', d.business?.hasta ? `Tu espacio tiene el plan hasta el ${new Date(d.business.hasta).toLocaleDateString('es-CO')}. Sin renovación automática.` : 'Tu espacio ya tiene el plan.']
      : t === 'plan' ? ['⭐', '¡Has desbloqueado Premium!', `Activo hasta el ${new Date(d.hasta).toLocaleDateString('es-CO')}: ${UGPAGOS_NEXA()} y más visibilidad.${d.monedasRegalo ? ` + 🪙 ${fmt(d.monedasRegalo)} Lurs de regalo.` : ''}`]
      : t === 'monedas' ? ['🪙', `¡Has adquirido ${fmt(d.acreditadas || 0)} Lurs!`, `${d.bono ? `Incluye ${fmt(d.bono)} extra por ser Premium. ` : ''}Úsalos en lives, Nexa, Premium o para destacar tus publicaciones.`]
      : t === 'ia' ? ['🧠', `+${d.mensajes} mensajes de Nexa`, 'Ya puedes seguir conversando.']
      : t === 'impulso' ? ['🚀', '¡Publicación promocionada!', `Nexa la mostrará con más fuerza en el feed hasta el ${new Date(d.destacadoHasta).toLocaleString('es-CO')}.`]
      : ['⚡', '¡Acceso directo desbloqueado!', 'Queda registrado en tu cuenta.'];
    const o = document.createElement('div');
    o.className = 'ugp-fiesta'; o.setAttribute('role', 'dialog');
    o.innerHTML = `<div class="ugp-fiesta-c"><div class="ugp-fiesta-ic">${ic}</div><b>${esc(titulo)}</b><p>${esc(sub)}</p><button type="button">¡Genial!</button></div>`;
    o.onclick = e => { if (e.target === o || e.target.tagName === 'BUTTON') o.remove(); };
    document.body.appendChild(o);
    setTimeout(() => o.remove(), 9000);
    try { window.dispatchEvent(new CustomEvent('ug:upcoins')); } catch (_) {}   // refrescar contadores
  }
  const localDe = (c, producto) => c.local ? c.local[producto] ?? (producto.startsWith('acceso:') ? c.local.acceso : null) : null;

  /**
   * Monta todas las formas de pago para un producto.
   * opts: { producto, alExito(resultado), alError?(msg), saldo?: bool, monedas?: bool, estado?: {saldo, monedas, saldoBloqueado} }
   */
  const montajes = new WeakMap();
  function desmontar(el) {
    const anterior = montajes.get(el);
    if (anterior) { montajes.delete(el); anterior.cancelar?.(); }
  }
  async function pagar(el, opts) {
    desmontar(el);
    const montaje = {};
    montajes.set(el, montaje);
    const vigente = () => montajes.get(el) === montaje && el.isConnected;
    estilos();
    el.innerHTML = '<div class="ugp"><div class="ugp-load"></div></div>';
    let c, est = opts.estado;
    try { [c, est] = await Promise.all([catalogo(), est ? Promise.resolve(est) : (token() ? api('/tienda/mi-plan').catch(() => null) : null)]); }
    catch (e) { if (vigente()) el.innerHTML = '<p class="ugp-msg warn">' + esc(e.message) + '</p>'; return; }
    if (!vigente()) return;
    // Un pago del plan en revisión (PSE, banco): no se ofrece pagar otra vez hasta que respondan. Otro plan sí: el servidor pregunta antes
    if (opts.producto.startsWith('plan:') && c.metodos?.ventana && token()) {
      const r = await api('/tienda/ventana').catch(() => null);
      if (!vigente()) return;
      if (r?.compra?.estado === 'pendiente' && r.compra.producto === opts.producto) return enRevision(el, r.compra, vigente, opts);
    }
    // Con «Tu uso de Nexa» encendido, lo gastado en la semana cuenta también en el plan mayor: se dice antes de pagar
    let alSubir = null;
    if (opts.producto.startsWith('plan:') && c.nexaPremium?.bolsa && token()) {
      alSubir = (await api('/tienda/mi-plan').catch(() => null))?.alSubir?.[/^plan:avanzado/.test(opts.producto) ? 'avanzado' : 'premium'] || null;
      if (!vigente()) return;
    }
    const abierta = horaServidor();   // cuándo se abrió esta pantalla: el servidor pregunta antes de cobrar algo que ya se recibió después
    const m = c.metodos, producto = opts.producto, biz = producto.startsWith('business:');
    // Plan Business: el precio lo fija el servidor con el plan del panel admin; se paga solo con Mercado Pago
    let cot = null;
    if (biz) {
      try { cot = await api('/tienda/cotizar?producto=' + encodeURIComponent(producto)); }
      catch (e) { if (vigente()) el.innerHTML = '<p class="ugp-msg warn">' + esc(e.message) + '</p>'; return; }
      if (!vigente()) return;
    }
    const aviso = msg => { if (!vigente()) return; el.querySelector('[data-ugp="aviso"]').innerHTML = msg ? `<p class="ugp-msg warn">${esc(msg)}</p>` : ''; (opts.alError || (() => {}))(msg); };
    /** La pregunta del servidor antes de cobrar, en la misma pantalla. El foco va al texto: ningún botón queda elegido. → true solo si toca el sí */
    const preguntar = q => new Promise(resolver => {
      const caja = vigente() && el.querySelector('[data-ugp="aviso"]');
      if (!caja) return resolver(false);
      caja.innerHTML = `<div class="ugp-preg" role="group" aria-labelledby="ugp-preg-t"><p id="ugp-preg-t" tabindex="-1">${esc(q.texto)}</p>
        <button type="button" class="ugp-alt" data-r="no">No, no cobrar</button><button type="button" class="ugp-alt" data-r="si">${esc(q.boton)}</button></div>`;
      const texto = caja.querySelector('p');
      caja.querySelectorAll('button').forEach(b => { b.onclick = () => { aviso(''); caja.tabIndex = -1; caja.focus({ preventScroll: true }); resolver(b.dataset.r === 'si'); }; });
      texto.scrollIntoView({ block: 'center' }); texto.focus({ preventScroll: true });
    });
    /** Cobra; si el servidor pregunta algo antes, lo muestra y solo sigue con un sí, que vale para esta compra. `otra`: se llama antes de repetir. */
    async function cobrar(ruta, cuerpo, otra, si = []) {
      for (;;) {
        try { return await api(ruta, { method: 'POST', body: { ...cuerpo(), abierta, si } }); }
        catch (e) {
          const q = e.data?.pregunta;
          if (!q || si.includes(q.si)) throw e;
          if (!(await preguntar(q))) { e.message = 'No se te cobró nada.'; throw e; }
          si.push(q.si); otra?.();
        }
      }
    }
    const exito = d => { if (!vigente()) { celebrar(d, producto); return; } if (d?.hasta && producto.startsWith('plan:')) try { localStorage.setItem('ug_pase_hasta', localStorage.getItem('user_admin') + '|' + (+new Date(d.hasta))); } catch (_) {}
      el.querySelector('[data-ugp="aviso"]').innerHTML = '<p class="ugp-msg ok">✅ ¡Pago confirmado!</p>';
      celebrar(d, producto); opts.alExito?.(d); };
    const plan = producto.startsWith('plan:') ? c.planes.find(x => `plan:${x.id}` === producto) : null;
    const precioUC = ucDe(c, producto);
    const ucs = est?.upcoins || { total: est?.monedas || 0, bloqueadas: false };
    const puedeUC = precioUC != null && opts.monedas !== false && est;
    const conDinero = !soloUC(producto);

    // Lo que recibe, dicho antes de pagar (Ley 1480: información clara y previa)
    const paq = producto.startsWith('monedas:') ? c.paquetes.find(x => `monedas:${x.id}` === producto) : null;
    const pIA = producto.startsWith('ia:') ? c.ia?.find(x => `ia:${x.id}` === producto) : null;
    const recibes = biz ? `<b>Lurveta Business · ${esc(cot.nombre)}</b> durante 1 ${esc(cot.periodo)} para este espacio: sus límites y funciones (Academy para el equipo si el plan la incluye) se activan al aprobarse el pago. Si ya tienes este plan, el periodo se suma al actual; si cambias desde otro plan pagado, el tiempo que te queda se convierte según lo que pagaste.`
      : plan ? `<b>${esc(plan.nombre)}</b> durante ${plan.dias} días: ${UGPAGOS_NEXA()}, más visibilidad para tus publicaciones e insignia ⭐ en los lives. <b>Pagando con dinero</b> recibes además 🪙 ${fmt(plan.monedasRegalo || 0)} Lurs de regalo. Los días se suman si ya eres Premium.`
      : paq ? `<b>🪙 ${fmt(paq.monedas)} Lurs</b>${est?.plan && (paq.bonoPase ?? 0) > 0 ? ` + ${fmt(paq.bonoPase)} extra por ser Premium` : ''}, para regalos en lives, Nexa, Premium, accesos directos o destacar tus publicaciones. No vencen.`
      : pIA ? `<b>${pIA.mensajes} mensajes de Nexa</b> para usar cuando se acaben tus mensajes gratis del día. No vencen.`
      : producto.startsWith('impulso:') ? (() => {
          const [, , dias = '1', nivel = 'estandar'] = producto.split(':');
          const R = window.UGRank, uc = ucDe(c, producto) || 0;
          const peso = R ? R.pesoDeUCDia(R.ucDiaEquivalente(uc, Number(dias))) : (c.impulso?.niveles?.find(x => x.id === nivel)?.peso || 0.3);
          return `<b>Promocionar tu publicación ${dias} día${dias === '1' ? '' : 's'} · 🪙 ${fmt(uc)} Lurs</b>: la promoción pesa hasta el ${Math.round(peso * 100)} % de su posición en el feed de Nexa, con toda su fuerza para quienes les gusta ese tipo de contenido, y sale marcada como "Promocionado".`;
        })()
      : `<b>Acceso directo</b> a esta publicación: queda desbloqueada en tu cuenta.`;
    const resumen = `<div class="ugp-resumen"><div>${recibes}</div><small>Pago único · <b>sin renovación automática</b> · retracto en 5 días hábiles si no lo has usado · <a href="./terminos_condiciones.html#pagos" target="_blank" rel="noopener">Términos</a></small></div>`;
    const tarjeta = biz ? (m.tarjeta === 'mercadopago' ? 'mercadopago' : null) : m.tarjeta;
    const metodoT = tarjeta === 'mercadopago' ? 'tarjeta_mp' : 'paypal';
    const usd = biz ? cot.usd : conDinero ? usdDe(c, producto, metodoT) : 0;
    // La comisión de la pasarela la paga quien compra (Términos v8.7): se muestra aparte, antes de pagar
    const neto = biz ? (cot.neto ?? cot.usd) : paq ? paq.usd : usd;
    const comision = (u, metodo) => u > neto + 0.004 ? `<small class="ugp-com">Incluye US$${(u - neto).toFixed(2)} de comisión de ${metodo}: la paga quien compra, no el creador</small>` : '';
    const visto = plan ? usd : undefined;   // el precio que se leyó: si cambió con la tienda abierta, el servidor avisa en vez de cobrar otro
    const usdPP = paq ? usdDe(c, producto, 'paypal') : usd;
    const localP = biz ? cot.local : localDe(c, producto);

    el.innerHTML = `<div class="ugp">
      ${resumen}
      ${alSubir ? `<p class="ugp-msg">${esc(alSubir)}</p>` : ''}
      <div data-ugp="aviso" aria-live="polite"></div>
      ${puedeUC ? `<button type="button" class="ugp-alt ugp-uc" data-ugp="upcoins" ${ucs.total < precioUC ? 'disabled' : ''}>
        <span class="e">🪙</span><span>Pagar con Lurs<small>${ucs.total < precioUC ? `Tienes ${fmt(Math.floor(ucs.total))} · te faltan ${fmt(Math.ceil(precioUC - ucs.total))}` : `Tienes ${fmt(Math.floor(ucs.total))}`}${ucs.bloqueadas ? ' · los ganados están reservados por un retiro pendiente' : ''}</small></span><span class="p">${fmt(precioUC)} Lurs</span></button>` : ''}
      ${conDinero ? (tarjeta ? `<div class="ugp-card">
        <span class="ugp-tag">RECOMENDADO</span>
        <div class="ugp-card-h"><div class="ugp-ic">💳</div><div><b>Tarjeta de crédito o débito</b><small>${tarjeta === 'mercadopago' ? 'Visa, Mastercard, Amex, débito · Mercado Pago' : 'Sin cuenta de PayPal · en segundos'}</small></div>
          <div class="ugp-precio">US$${usd.toFixed(2)}${m.mercadopago && localP ? `<small>${esc(local(localP, m.mercadopago.moneda))}</small>` : ''}</div></div>
        ${comision(usd, tarjeta === 'mercadopago' ? 'Mercado Pago' : 'PayPal')}
        <div class="ugp-brands"><span>VISA</span><span>MASTERCARD</span><span>AMEX</span><span>DÉBITO</span></div>
        <div data-ugp="tarjeta" class="ugp-mp"><div class="ugp-load"></div></div>
      </div>` : `<p class="ugp-msg warn">${esc(MOTIVOS[c.pagos] || MOTIVOS.sin_configurar)}</p>`) : ''}
      ${plan && m.ventana ? `<button type="button" class="ugp-alt" data-ugp="ventana"><span class="e">🏦</span><span>${m.mercadopago?.moneda === 'COP' ? 'PSE o saldo de Mercado Pago' : 'Saldo de Mercado Pago'}<small>Pagas en la página de Mercado Pago y vuelves aquí</small></span><span class="p">${localP ? esc(local(localP, m.mercadopago.moneda)) : `US$${usd.toFixed(2)}`}</span></button>` : ''}
      ${conDinero && !biz && m.paypal && m.tarjeta === 'mercadopago' ? `<div class="ugp-or">o</div>${usdPP > neto + 0.004 ? `<p class="ugp-msg">Con PayPal: <b>US$${usdPP.toFixed(2)}</b>${comision(usdPP, 'PayPal')}</p>` : ''}<div data-ugp="paypal"></div>` : ''}
      ${conDinero && tarjeta ? `<p class="ugp-safe">🔒 Pago cifrado. ${tarjeta === 'mercadopago' ? 'Mercado Pago' : 'PayPal'} procesa tu tarjeta: Lurveta nunca ve ni guarda sus datos.</p>` : ''}
      ${!conDinero && ucs.total < precioUC ? `<button type="button" class="ugp-alt" data-ugp="recargar"><span class="e">➕</span><span>Conseguir Lurs<small>Desde US$5 con tarjeta o PayPal</small></span></button>` : ''}
    </div>`;

    // Lurs (instantáneo): primero los comprados, luego los ganados
    const bUC = el.querySelector('[data-ugp="upcoins"]');
    // Una clave por compra: si la respuesta no llegó (red o servidor), el reintento usa la misma y no se cobra dos veces.
    // Solo cambia cuando el servidor dio una respuesta definitiva (rechazo o datos inválidos).
    const definitivo = e => e && e.status >= 400 && e.status < 500;
    let claveUC = uid();
    if (bUC) bUC.onclick = async () => {
      bUC.disabled = true;
      try { exito(await cobrar('/tienda/pagar', () => ({ producto, metodo: 'upcoins', clave: claveUC, visto: plan ? precioUC : undefined }), () => { claveUC = uid(); })); claveUC = uid(); }
      catch (e) { if (definitivo(e)) claveUC = uid(); aviso(e.message); bUC.disabled = false; }
    };
    const bRec = el.querySelector('[data-ugp="recargar"]');
    if (bRec) bRec.onclick = () => tienda(el, { alComprar: () => pagar(el, opts) });
    if (!conDinero) return;

    // PSE y saldo: la página de Mercado Pago. Al volver (?compra=ID) se le pregunta al servidor cómo quedó.
    const bV = el.querySelector('[data-ugp="ventana"]');
    if (bV) bV.onclick = async () => {
      if (!token()) return aviso('Inicia sesión para pagar.');
      bV.disabled = true; bV.setAttribute('aria-busy', 'true');
      try { const d = await cobrar('/tienda/ventana', () => ({ producto, medio: 'mercadopago', canal: 'web', visto }));
        if (!/^https:\/\/([a-z0-9-]+\.)*mercadopago\.com(\.[a-z]{2})?\//.test(d.url || '')) throw new Error('No se pudo abrir Mercado Pago. Inténtalo en un momento.');
        location.assign(d.url); setTimeout(() => { bV.disabled = false; bV.removeAttribute('aria-busy'); }, 6000); }
      catch (e) { bV.disabled = false; bV.removeAttribute('aria-busy');
        if (e.data?.code === 'PAGO_PENDIENTE' && e.data.compra && vigente()) return enRevision(el, e.data.compra, vigente, opts);
        aviso(e.message); }
    };

    // Tarjeta con Mercado Pago (Card Payment Brick)
    const caja = el.querySelector('[data-ugp="tarjeta"]');
    if (caja && tarjeta === 'mercadopago') {
      let secuencia = 0, controlador = null, reloj = null, claveMP = uid();
      const liberar = () => {
        clearTimeout(reloj);
        if (controlador) { try { controlador.unmount(); } catch (_) {} controlador = null; }
      };
      montaje.cancelar = () => { secuencia++; liberar(); };
      async function iniciarTarjeta() {
        const n = ++secuencia; liberar(); delete caja.dataset.mpError;
        if (!vigente()) return;
        caja.replaceChildren();
        const estado = document.createElement('div');
        estado.className = 'ugp-msg'; estado.setAttribute('role', 'status');
        estado.textContent = 'Cargando formulario seguro de Mercado Pago…';
        const host = document.createElement('div');
        host.id = 'ugp-mp-' + uid();
        caja.append(estado, host);
        const activo = () => vigente() && n === secuencia && host.isConnected;
        let listo = false, fallo = false;
        const error = codigo => {
          if (!activo() || fallo) return;
          diag('brick_error', codigo, producto);
          caja.dataset.mpError = String(codigo).slice(0, 100);
          if (listo) { aviso('Mercado Pago informó un error. Revisa los datos o utiliza otro medio de pago.'); return; }
          fallo = true; liberar(); host.hidden = true;
          estado.className = 'ugp-msg warn'; estado.setAttribute('role', 'alert');
          estado.textContent = 'No se pudo cargar el formulario de tarjeta. No se ha realizado ningún cobro.';
          const boton = document.createElement('button');
          boton.type = 'button'; boton.className = 'ugp-alt'; boton.textContent = 'Reintentar formulario';
          boton.addEventListener('click', iniciarTarjeta, { once: true });
          estado.append(document.createElement('br'), boton);
        };
        reloj = setTimeout(() => error('ready_timeout'), 20000);
        try {
          const monto = Number(localP);
          if (!Number.isFinite(monto) || monto <= 0 || !m.mercadopago?.publicKey) { error('configuracion_invalida'); return; }
          const MP = await cargarMP();
          if (!activo() || fallo) return;
          const mp = new MP(m.mercadopago.publicKey, { locale: 'es-CO' });
          const instancia = await mp.bricks().create('cardPayment', host.id, {
            initialization: { amount: monto },
            customization: { paymentMethods: { maxInstallments: 1 }, visual: { style: { theme: 'dark', ...(document.documentElement.classList.contains('lv3app') ? { customVariables: V3_MP } : {}) } } },
            callbacks: {
              onReady: () => { if (!activo() || fallo) return; listo = true; host.dataset.mpReady = '1'; clearTimeout(reloj); estado.remove(); },
              onError: e => error(String(e?.type || e?.cause || 'error')),
              onSubmit: formData => {
                if (!activo() || fallo || !listo) return Promise.reject(new Error('Formulario no disponible'));
                return cobrar('/pagos/mp/pagar', () => ({ producto, formData, clave: claveMP, visto }), () => { claveMP = uid(); })
                  .then(d => { if (d.estado === 'pendiente') aviso(d.mensaje); else { claveMP = uid(); exito(d); } })
                  .catch(e => { if (definitivo(e)) claveMP = uid(); aviso(e.message); throw e; });
              },
            },
          });
          if (!activo() || fallo) { try { instancia.unmount(); } catch (_) {} return; }
          controlador = instancia;
        } catch (_) { error('error_inicializacion'); }
      }
      // PayPal no depende de la disponibilidad de Mercado Pago.
      void iniciarTarjeta();
    }

    // PayPal (como botón de tarjeta si no hay Mercado Pago, o como segunda opción)
    const ppCaja = biz ? null : m.tarjeta === 'paypal' ? caja : el.querySelector('[data-ugp="paypal"]');
    if (ppCaja && m.paypal) {
      try {
        const cfgLive = await api('/live/config');
        if (!vigente()) return;
        if (!cfgLive.paypal) throw new Error(MOTIVOS[cfgLive.pagos] || MOTIVOS.sin_configurar);
        const pp = await cargarPayPal(cfgLive.paypal.clientId);
        if (!vigente()) return;
        ppCaja.innerHTML = '';
        let orden = null, si = [], lista = false;
        const comunes = {
          // La orden se pide al tocar, antes de abrir la ventana: si no se puede cobrar o hay algo que preguntar, se dice aquí
          onClick: async (_, actions) => {
            if (lista) { lista = false; return actions.resolve(); }   // ya dijo que sí y la orden está hecha
            let pregunto = false; aviso(''); si = [];
            try { orden = (await cobrar('/tienda/paypal/orden', () => ({ producto, visto }), () => { pregunto = true; }, si)).orderID; }
            catch (e) { aviso(e.message); return actions.reject(); }
            if (!pregunto) return actions.resolve();
            lista = true; aviso('Listo. Toca otra vez el botón de PayPal para pagar.'); return actions.reject();
          },
          createOrder: async () => orden,
          onApprove: async (data, actions) => {
            try { exito(await cobrar('/tienda/paypal/capturar', () => ({ orderID: data.orderID }), null, si)); }
            catch (e) { if (e.data?.reintentar) return actions.restart(); aviso(e.message); }
          },
          onError: err => { diag('boton_error', err?.message || err); aviso('No se pudo procesar el pago. Intenta de nuevo o usa otra tarjeta.'); },
        };
        const fuente = m.tarjeta === 'paypal' ? pp.FUNDING.CARD : pp.FUNDING.PAYPAL;
        const b = pp.Buttons({ ...comunes, fundingSource: fuente, style: { layout: 'vertical', shape: 'pill', height: 46, ...(fuente === pp.FUNDING.PAYPAL ? { color: 'gold', label: 'pay' } : {}) } });
        if (b.isEligible()) await b.render(ppCaja);
        else if (m.tarjeta === 'paypal') {
          const alt = pp.Buttons({ ...comunes, fundingSource: pp.FUNDING.PAYPAL, style: { layout: 'vertical', color: 'gold', shape: 'pill', label: 'pay', height: 46 } });
          ppCaja.insertAdjacentHTML('beforebegin', '<p class="ugp-msg">Pulsa el botón y elige <b>“Pagar con tarjeta de débito o crédito”</b> en la ventana segura.</p>');
          await alt.render(ppCaja);
        }
      } catch (e) { ppCaja.innerHTML = `<p class="ugp-msg warn">${esc(e.message)}</p>`; }
    }
  }

  /** En lugar de los medios de pago, cuando ya hay uno en revisión. */
  function enRevision(el, compra, vigente, opts) {
    el.innerHTML = `<div class="ugp"><div class="ugp-msg warn" role="status"><b>Tu pago está en revisión</b><br>${esc(compra.nombre || 'Premium')} · ${esc(local(compra.monto, compra.moneda))}. Tu plan se enciende solo cuando lo aprueben. No pagues otra vez.</div>
      <button type="button" class="ugp-alt" data-ugp="mirar"><span class="e">🔄</span><span>Ver cómo va</span></button></div>`;
    const b = el.querySelector('[data-ugp="mirar"]');
    b.onclick = async () => {
      b.disabled = true;
      const r = await api(`/tienda/ventana/${encodeURIComponent(compra.id)}`).catch(() => null);
      if (!vigente()) return;
      if (r?.compra?.estado === 'pendiente' || !r) { b.disabled = false; b.querySelector('span:last-child').textContent = r ? 'Sigue en revisión. Ver otra vez' : 'No pude revisar. Intentar otra vez'; return; }
      if (r.compra.estado === 'aprobada') { const d = await planListo(r.compra); if (vigente()) opts.alExito?.(d); return; }
      pagar(el, opts);
    };
  }
  /** El plan ya está encendido en el servidor: se lee de allí y se celebra. */
  async function planListo(compra) {
    const mio = await api('/tienda/mi-plan').catch(() => null), d = { estado: 'aprobado', hasta: mio?.plan?.hasta || null, monedasRegalo: compra.regalo };
    if (d.hasta) try { localStorage.setItem('ug_pase_hasta', localStorage.getItem('user_admin') + '|' + (+new Date(d.hasta))); } catch (_) {}
    if (d.hasta) celebrar(d, compra.producto); else cartel('⭐', '¡Pago confirmado!', 'Tu plan ya está activo.');
    return d;
  }
  function cartel(ic, titulo, texto, boton = 'Entendido', alCerrar) {
    document.getElementById('ugp-vuelta')?.remove();
    const o = document.createElement('div');
    o.id = 'ugp-vuelta'; o.className = 'ugp-fiesta'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', titulo);
    o.innerHTML = `<div class="ugp-fiesta-c"><div class="ugp-fiesta-ic" aria-hidden="true">${ic}</div><b aria-live="polite">${esc(titulo)}</b><p>${esc(texto)}</p><button type="button">${esc(boton)}</button></div>`;
    const b = o.querySelector('button');
    b.onclick = () => { o.remove(); alCerrar?.(); };
    document.body.appendChild(o); b.focus();
    return o;
  }
  /**
   * De vuelta de la página de Mercado Pago. Lo que diga la dirección no vale: se le pregunta al servidor, y este al proveedor.
   * alReintentar: abrir otra vez los planes. → el último estado visto
   */
  async function vuelta(id, { alReintentar, cada = 4000, veces = 20 } = {}) {
    if (!/^[a-f\d]{24}$/.test(String(id || ''))) return null;
    estilos();
    if (!token()) { cartel('👋', 'Inicia sesión para ver tu pago', 'Entra con la cuenta con la que pagaste. Si el pago pasó, tu plan se enciende solo.'); return null; }
    let abierto = true; const cerrar = () => { abierto = false; };
    cartel('⏳', 'Revisando tu pago…', 'Le estamos preguntando a Mercado Pago. Toma unos segundos.', 'Seguir en Lurveta', cerrar);
    let estado = null;
    for (let i = 0; i < veces && abierto; i++) {
      let c = null;
      try { c = (await api(`/tienda/ventana/${id}`)).compra; }
      catch (e) { if (e.status === 404 || e.status === 401) { cartel('👋', 'No encontramos ese pago en tu cuenta', 'Entra con la cuenta con la que pagaste.'); return null; } }
      if (c) {
        const era = estado; estado = c.estado;
        if (!abierto && estado !== 'aprobada') return estado;   // la persona cerró el aviso: no se le vuelve a poner encima
        if (estado === 'aprobada') { document.getElementById('ugp-vuelta')?.remove(); await planListo(c); return estado; }
        if (estado === 'rechazada') { cartel('💳', 'El pago no pasó', `${c.motivo || 'El banco lo rechazó.'} No se cobró nada.`, 'Elegir cómo pagar', alReintentar); return estado; }
        if (estado === 'cancelada' || estado === 'vencida') { cartel('↩️', 'No se hizo el pago', c.motivo || 'No se cobró nada.', 'Elegir cómo pagar', alReintentar); return estado; }
        if (estado === 'pendiente' && era !== 'pendiente' && abierto) cartel('🏦', 'Tu pago está en revisión', 'Tu plan se enciende solo cuando lo aprueben. Puedes seguir en Lurveta. No pagues otra vez.', 'Entendido', cerrar);
        if (estado === 'abierta' && i >= 2) { cartel('↩️', 'Todavía no vemos el pago', 'Si no pagaste, no se cobró nada. Si ya pagaste, tu plan se enciende solo en unos minutos.', 'Elegir cómo pagar', alReintentar); return estado; }
      }
      await new Promise(r => setTimeout(r, cada));
    }
    return estado;
  }

  /** Compatibilidad con la página puente anterior (PayPal con órdenes propias). */
  async function botones(el, opts) { return pagar(el, { producto: opts.producto || 'acceso:x', alExito: opts.alExito, alError: opts.alError }); }

  /** Tienda de monedas: saldo + paquetes + pago. */
  async function tienda(el, { alComprar, aviso } = {}) {
    estilos();
    if (!token()) { el.innerHTML = '<p class="ugp-msg">Inicia sesión para conseguir Lurs.</p>'; return; }
    el.innerHTML = '<div class="ugp"><div class="ugp-load"></div></div>';
    let c, est;
    try { [c, est] = await Promise.all([catalogo(), api('/tienda/mi-plan')]); }
    catch (e) { el.innerHTML = `<p class="ugp-msg warn">${esc(e.message)}</p>`; return; }
    el.innerHTML = `<div class="ugp">
      <div class="ugp-bal"><div><small>Tus Lurs</small><br><b data-ugp="bal">🪙 ${fmt(Math.floor(est.upcoins?.total ?? est.monedas))}</b></div><small style="text-align:right">${aviso || `1 Lur = US$0,02<br>úsalos en lives, Nexa, Premium y más`}</small></div>
      <div class="ugp-packs">${c.paquetes.map(p => `<button type="button" class="ugp-pack" data-p="${esc(p.id)}">${p.extra ? `<span class="x">${esc(p.extra)}</span>` : ''}<div class="m">🪙 ${fmt(p.monedas)}</div><div class="u">US$${p.usd.toFixed(2)}</div></button>`).join('')}</div>
      <div data-ugp="pago"><p class="ugp-msg">Elige un paquete para pagar con tarjeta o PayPal.${est.plan && c.bonoPaquete > 0 ? ` <b style="color:#FFC83D">Por ser Premium recibes +${Math.round(c.bonoPaquete * 100)}% de Lurs extra.</b>` : ''}</p></div>
      <p class="ugp-safe">Los Lurs comprados se usan dentro de Lurveta y no se cambian por dinero (los que ganas como creador sí se pueden retirar). Si no los usas, puedes retractarte en 5 días hábiles. <a href="./terminos_condiciones.html#pagos" target="_blank" style="color:#32D583">Términos</a></p>
    </div>`;
    el.querySelectorAll('.ugp-pack').forEach(b => b.onclick = () => {
      el.querySelectorAll('.ugp-pack').forEach(x => x.classList.toggle('on', x === b));
      pagar(el.querySelector('[data-ugp="pago"]'), {
        producto: `monedas:${b.dataset.p}`, estado: est, monedas: false,
        alExito: async d => { try { const e2 = await api('/tienda/mi-plan'); const bal = el.querySelector('[data-ugp="bal"]'); if (bal) bal.textContent = `🪙 ${fmt(Math.floor(e2.upcoins?.total ?? e2.monedas))}`; } catch (_) {} alComprar?.(d); },
      });
    });
  }

  /** Premium: elegir plan y pagarlo (con dinero o con Lurs). */
  async function planes(el, { alComprar, estado } = {}) {
    estilos();
    el.innerHTML = '<div class="ugp"><div class="ugp-load"></div></div>';
    let c, est = estado;
    try { [c, est] = await Promise.all([catalogo(), est ? Promise.resolve(est) : api('/tienda/mi-plan')]); }
    catch (e) { el.innerHTML = `<p class="ugp-msg warn">${esc(e.message)}</p>`; return; }
    el.innerHTML = `<div class="ugp">
      <div class="ugp-packs">${c.planes.map(p => `<button type="button" class="ugp-pack ugp-plan" data-p="${esc(p.id)}">${p.destacado ? '<span class="x">POPULAR</span>' : ''}<div class="m">${esc(p.nombre)}</div><div class="u">US$${p.usd.toFixed(2)} · 🪙 ${fmt(p.monedas)}</div><div class="u" style="font-weight:700;font-size:.72rem;color:#FFC83D">+🪙 ${fmt(p.monedasRegalo || 0)} de regalo pagando con dinero</div><div class="u" style="font-weight:500;font-size:.7rem">${esc(p.dias)} días · ${esc(p.resumen)}</div></button>`).join('')}</div>
      <div data-ugp="pago"><p class="ugp-msg">Elige tu Premium. ${est.plan ? 'Los días se suman a tu Premium actual.' : 'Sin cobros automáticos: pagas solo cuando quieras renovar.'}</p></div>
    </div>`;
    el.querySelectorAll('.ugp-pack').forEach(b => b.onclick = () => {
      el.querySelectorAll('.ugp-pack').forEach(x => x.classList.toggle('on', x === b));
      pagar(el.querySelector('[data-ugp="pago"]'), { producto: `plan:${b.dataset.p}`, estado: est, alExito: d => alComprar?.(d) });
    });
  }

  /** Créditos de Nexa: elegir paquete y pagarlo con Lurs. */
  async function creditosIA(el, { alComprar } = {}) {
    estilos();
    el.innerHTML = '<div class="ugp"><div class="ugp-load"></div></div>';
    let c; try { c = await catalogo(); } catch (e) { el.innerHTML = `<p class="ugp-msg warn">${esc(e.message)}</p>`; return; }
    el.innerHTML = `<div class="ugp"><div class="ugp-packs">${(c.ia || []).map(p => `<button type="button" class="ugp-pack" data-p="${esc(p.id)}">${p.extra ? `<span class="x">${esc(p.extra)}</span>` : ''}<div class="m">🧠 ${p.mensajes} mensajes</div><div class="u">🪙 ${fmt(p.monedas)} Lurs</div></button>`).join('')}</div><div data-ugp="pago"></div></div>`;
    el.querySelectorAll('.ugp-pack').forEach(b => b.onclick = () => {
      el.querySelectorAll('.ugp-pack').forEach(x => x.classList.toggle('on', x === b));
      pagar(el.querySelector('[data-ugp="pago"]'), { producto: `ia:${b.dataset.p}`, alExito: d => alComprar?.(d) });
    });
  }

  window.UGPagos = { api, config, catalogo, pagar, vuelta, desmontar, botones, tienda, planes, creditosIA, fmt, uid };
})();
