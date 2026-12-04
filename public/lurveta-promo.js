/* ══════════════════════════════════════════════════════════════════
   Lurveta · Banner promocional de Premium (no modal, con cierre visible)

   - Solo para cuentas con sesión, sin Premium activo, en el inicio de la biblioteca y nunca
     durante tareas críticas (pago, formularios, NEXUS, fichas abiertas, autenticación).
   - Quien tuvo Premium y venció ve un mensaje de renovación distinto.
   - Frecuencia: una impresión REAL (el banner visible al menos a la mitad) cada `cadaDias`
     (7 por defecto). Recargar la página no lo repite. Se coordina entre pestañas.
   - Persistencia: por cuenta y por navegador (localStorage). Guardarla entre dispositivos y
     administrar la campaña desde el panel necesita un contrato nuevo en el servidor: está
     documentado en docs/economia-rediseno.md y NO se activó sin autorización.
   - Configuración: valores por defecto de aquí, que se pueden sustituir con window.LV_PROMO_CONFIG
     antes de cargar este archivo. Si la configuración falla, el banner no aparece y nada se bloquea.
   - Sin temporizadores, sin urgencia artificial y sin precios: los precios se ven en la comparación.

   La decisión es una función pura (decidir) probada con reloj simulado en test/economiaCentro.test.js.
   ══════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  const DIA = 864e5;
  const PREDETERMINADA = {
    activo: true,
    cadaDias: 7,
    desde: null, hasta: null,          // vigencia opcional de la campaña (ISO)
    destino: 'premium',                // sección del centro económico que abre el CTA
    textos: {
      titulo: 'Desbloquea tu potencial',
      cuerpo: 'Descubre Premium y aprende programación con Lurveta Academy en los planes elegibles.',
      cta: 'Comparar planes',
      renovarTitulo: 'Tu Premium venció',
      renovarCuerpo: 'Renuévalo cuando quieras. Tu progreso en Academy y los cursos que compraste se conservan.',
      renovarCta: 'Ver planes',
    },
  };

  /** Une la configuración por defecto con la recibida, descartando valores inválidos. */
  function configurar(cfg) {
    const c = { ...PREDETERMINADA, textos: { ...PREDETERMINADA.textos } };
    if (!cfg || typeof cfg !== 'object') return c;
    if (typeof cfg.activo === 'boolean') c.activo = cfg.activo;
    const d = Number(cfg.cadaDias);
    if (Number.isFinite(d) && d >= 1 && d <= 90) c.cadaDias = d;
    for (const k of ['desde', 'hasta']) if (cfg[k] && Number.isFinite(Date.parse(cfg[k]))) c[k] = cfg[k];
    if (/^(premium|upcoins|inicio)$/.test(cfg.destino || '')) c.destino = cfg.destino;
    if (cfg.textos && typeof cfg.textos === 'object') for (const k of Object.keys(c.textos)) if (typeof cfg.textos[k] === 'string' && cfg.textos[k].trim()) c.textos[k] = cfg.textos[k].trim().slice(0, 160);
    return c;
  }

  /**
   * ¿Se muestra ahora? Pura: todo entra por parámetros (también la hora).
   * plan: 'activo' | 'vencido' | 'gratis' | null (desconocido → no se muestra)
   * registro: { ultima } (ms de la última impresión real o cierre)
   * contexto: { tab, critico }
   */
  function decidir({ cfg, ahora, usuario, plan, registro = {}, contexto = {} }) {
    const no = motivo => ({ mostrar: false, motivo });
    if (!cfg || !cfg.activo) return no('campaña inactiva');
    if (cfg.desde && ahora < Date.parse(cfg.desde)) return no('campaña aún no empieza');
    if (cfg.hasta && ahora > Date.parse(cfg.hasta)) return no('campaña terminada');
    if (!usuario) return no('invitado');
    if (plan === 'activo') return no('premium activo');
    if (plan !== 'vencido' && plan !== 'gratis') return no('estado desconocido');
    if (contexto.critico) return no('tarea crítica');
    if (contexto.tab && contexto.tab !== 'main') return no('fuera del inicio');
    const ultima = Number(registro.ultima) || 0;
    if (ultima && ahora - ultima < cfg.cadaDias * DIA) return no('frecuencia');
    return { mostrar: true, variante: plan === 'vencido' ? 'renovar' : 'promo', motivo: 'ok' };
  }

  const puro = { PREDETERMINADA, configurar, decidir };
  if (typeof module !== 'undefined' && module.exports) { module.exports = puro; return; }
  if (!root || !root.document) return;

  // ── Navegador ──
  const d = root.document;
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };
  const usuario = () => (ls.get('token') && ls.get('user_admin')) || '';
  const clave = u => `lv_promo:v1:${u}`;
  const leer = u => { try { return JSON.parse(ls.get(clave(u)) || '{}') || {}; } catch (_) { return {}; } };
  const guardar = (u, cambios) => ls.set(clave(u), JSON.stringify({ ...leer(u), ...cambios }));
  const evento = (nombre, datos = {}) => { try { root.dispatchEvent(new CustomEvent('lv:eco', { detail: { evento: nombre, ...datos, t: Date.now() } })); } catch (_) {} };
  const pestana = Math.random().toString(36).slice(2);
  let cfg; try { cfg = configurar(root.LV_PROMO_CONFIG); } catch (_) { return; }

  function critico() {
    if (d.hidden) return true;
    const a = d.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
    // Diálogos abiertos de verdad: algunos (#nxPanel) llevan aria-modal siempre y solo se ocultan con CSS
    const visible = e => { const c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > 0 && e.getClientRects().length > 0; };
    return [...d.querySelectorAll('#detail-sheet.open, #nxPanel.open, .pf-modal-overlay.show, .modal-overlay.show, .ugp-fiesta, .ugx-ov, .ugl, [role="dialog"][aria-modal="true"]:not([hidden])')].some(visible);
  }
  function planLocal(u) {
    const v = ls.get('ug_pase_hasta') || '';
    const [quien, hasta] = v.split('|');
    return quien === u && +hasta > Date.now() ? 'activo' : null;
  }
  async function planServidor() {
    const API = root.UG_CONFIG?.API_URL || 'https://api.lurveta.com';
    const r = await fetch(API + '/tienda/mi-plan', { headers: { Authorization: `Bearer ${ls.get('token')}` } });
    if (!r.ok) return null;
    const m = await r.json();
    return m.plan ? 'activo' : m.vencido ? 'vencido' : 'gratis';
  }

  let el = null, obs = null;
  function quitar() { obs?.disconnect(); obs = null; el?.remove(); el = null; }

  function pintar(u, variante) {
    const t = cfg.textos, renovar = variante === 'renovar';
    el = d.createElement('aside');
    el.className = 'lv-promo' + (renovar ? ' renovar' : '');
    el.setAttribute('aria-labelledby', 'lv-promo-t');
    el.innerHTML = `<div class="lv-promo-ic" aria-hidden="true">${renovar ? '⏳' : '★'}</div>
      <div class="lv-promo-tx"><p class="lv-promo-t" id="lv-promo-t"></p><p class="lv-promo-c"></p></div>
      <div class="lv-promo-acc"><button type="button" class="lv-promo-cta"></button></div>
      <button type="button" class="lv-promo-x" aria-label="Cerrar aviso de Premium"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>`;
    el.querySelector('.lv-promo-t').textContent = renovar ? t.renovarTitulo : t.titulo;
    el.querySelector('.lv-promo-c').textContent = renovar ? t.renovarCuerpo : t.cuerpo;
    el.querySelector('.lv-promo-cta').textContent = renovar ? t.renovarCta : t.cta;
    el.querySelector('.lv-promo-x').onclick = () => { guardar(u, { ultima: Date.now(), cerrado: Date.now() }); evento('promo_cierre', { variante }); quitar(); };
    el.querySelector('.lv-promo-cta').onclick = () => {
      evento('promo_clic', { variante }); quitar();
      root.switchTab?.('economia'); setTimeout(() => root.ecoSec?.(cfg.destino), 120);
    };
    const ref = d.getElementById('output'), destino = d.getElementById('main-view');
    if (ref?.parentNode) ref.parentNode.insertBefore(el, ref);
    else if (destino) destino.prepend(el);
    else { el = null; return; }
    // Impresión real: visible al menos a la mitad. Solo entonces cuenta para la frecuencia.
    const anotar = () => { const r = leer(u); guardar(u, { ultima: Date.now(), impresiones: (r.impresiones || 0) + 1 }); evento('promo_impresion', { variante }); };
    if ('IntersectionObserver' in root) {
      obs = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting && e.intersectionRatio >= .5)) { obs.disconnect(); obs = null; anotar(); } }, { threshold: [.5] });
      obs.observe(el);
    } else anotar();
  }

  let evaluando = false;
  async function evaluar() {
    if (el || evaluando) return;
    const u = usuario();
    const base = { cfg, ahora: Date.now(), usuario: u, registro: u ? leer(u) : {}, contexto: { tab: d.body.dataset.tab || 'main', critico: critico() } };
    // Primero sin red: si no toca (frecuencia, invitado, Premium local), no se consulta nada
    const previo = decidir({ ...base, plan: planLocal(u) || 'gratis' });
    if (!previo.mostrar) return;
    evaluando = true;
    try {
      const plan = await planServidor().catch(() => null);
      const dec = decidir({ ...base, ahora: Date.now(), plan, registro: leer(u), contexto: { tab: d.body.dataset.tab || 'main', critico: critico() } });
      if (!dec.mostrar) return;
      // Coordinación entre pestañas: solo una lo muestra
      ls.set('lv_promo_turno', JSON.stringify({ p: pestana, t: Date.now() }));
      await new Promise(r => setTimeout(r, 80));
      let turno = {}; try { turno = JSON.parse(ls.get('lv_promo_turno') || '{}'); } catch (_) {}
      if (turno.p !== pestana) return;
      pintar(u, dec.variante);
    } catch (_) { /* nunca bloquea la navegación */ } finally { evaluando = false; }
  }

  root.addEventListener('ug:tab', e => { if (e.detail !== 'main') quitar(); else setTimeout(evaluar, 600); });
  root.addEventListener('storage', e => {
    const u = usuario();
    if (!el) return;
    if (!u || e.key === 'token' || e.key === 'user_admin') return quitar();   // cambio de sesión
    if (e.key === clave(u) || e.key === 'ug_pase_hasta' && planLocal(u) === 'activo') quitar();
  });
  root.addEventListener('ug:upcoins', () => { if (planLocal(usuario()) === 'activo') quitar(); });
  const iniciar = () => setTimeout(evaluar, 4000);   // después de la carga y de los avisos de la primera visita
  if (d.readyState === 'complete') iniciar(); else root.addEventListener('load', iniciar);

  root.LVPromo = { ...puro, evaluar, quitar, config: () => cfg };
})(typeof window !== 'undefined' ? window : null);
