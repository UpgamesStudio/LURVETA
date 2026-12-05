/* ═══════════════════════════════════════════════════════════════
   Lurveta Business · Fase 1: elegir experiencia Personal o Business
   - Ajustes del perfil → «Tipo de cuenta».
   - A quien nunca eligió se le pregunta una vez «¿Cómo quieres usar Lurveta?»; «Ahora no» = Personal.
   El servidor decide si la función existe (GET /business/me → 404 si la bandera está apagada) y
   guarda la elección. Aquí no hay permisos: la experiencia no concede capacidades ni cambia el plan.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const API = (window.UG_CONFIG && window.UG_CONFIG.API_URL) || 'https://api.lurveta.com';
  const tok = () => { try { return localStorage.getItem('token'); } catch (_) { return null; } };
  const NOMBRES = { personal: 'Personal', business: 'Business' };
  let estado = null, dlg = null;

  async function api(path, opts = {}) {
    const r = await fetch(API + path, { method: opts.method || 'GET', cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok() }, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok && d.success !== false, status: r.status, d };
  }

  let css = null;
  function cargarCss() {   // el diálogo se abre con su estilo ya cargado (sin parpadeo sin estilo)
    if (css) return css;
    const l = document.createElement('link');
    l.id = 'lvb-css'; l.rel = 'stylesheet'; l.href = '/public/lurveta-business.css?v=1';
    css = new Promise(ok => { l.onload = l.onerror = ok; setTimeout(ok, 3000); });
    document.head.appendChild(l);
    return css;
  }

  function aplicar(e) {
    estado = e;
    document.documentElement.dataset.experiencia = e.modo || 'personal';   // gancho para la Fase 2 (layout); no es un permiso
    const sub = document.getElementById('lvb-menu-modo');
    if (sub) sub.textContent = NOMBRES[e.modo] || 'Personal';
  }

  function itemMenu() {
    const menu = document.getElementById('pf-menu-aj');
    if (!menu || document.getElementById('lvb-menu')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'lvb-menu'; b.setAttribute('role', 'menuitem');
    b.innerHTML = '<ion-icon name="swap-horizontal-outline"></ion-icon><span><b>Tipo de cuenta</b><small id="lvb-menu-modo"></small></span>';
    b.addEventListener('click', () => { try { window.pfMenuCerrar && window.pfMenuCerrar(); } catch (_) {} abrir(false); });
    menu.insertBefore(b, menu.querySelector('.peligro') || null);
    aplicar(estado);
  }

  function construir() {
    dlg = document.createElement('dialog');
    dlg.className = 'lvb-dlg'; dlg.setAttribute('aria-labelledby', 'lvb-titulo');
    dlg.innerHTML = `
      <form method="dialog" class="lvb-caja">
        <h2 id="lvb-titulo">¿Cómo quieres usar Lurveta?</h2>
        <fieldset class="lvb-ops">
          <legend class="lvb-oculto">Experiencia</legend>
          <label class="lvb-op"><input type="radio" name="modo" value="personal">
            <span><b>Personal</b><small>Descubre, aprende en Academy y comparte con la comunidad.</small></span></label>
          <label class="lvb-op"><input type="radio" name="modo" value="business">
            <span><b>Business</b><small>Para creadores, desarrolladores y empresas: tus proyectos en un espacio propio.</small></span></label>
        </fieldset>
        <div class="lvb-ws" hidden>
          <label>Nombre del espacio <span class="lvb-opc">(opcional)</span><input name="nombre" maxlength="60" autocomplete="organization"></label>
          <label>Actividad <span class="lvb-opc">(opcional)</span>
            <select name="actividad"><option value="">Prefiero no decirlo</option><option value="creador">Creador</option><option value="desarrollador">Desarrollador</option><option value="startup">Startup</option><option value="empresa">Empresa</option></select></label>
        </div>
        <p class="lvb-nota" id="lvb-nota"></p>
        <p class="lvb-error" role="alert" hidden></p>
        <div class="lvb-acc">
          <button type="button" class="lvb-sec" value="cerrar"></button>
          <button type="submit" class="lvb-pri" value="guardar">Guardar</button>
        </div>
      </form>`;
    document.body.appendChild(dlg);
    const f = dlg.querySelector('form');
    f.addEventListener('change', pintarNota);
    dlg.querySelector('.lvb-sec').addEventListener('click', () => {
      if (dlg.dataset.onboarding === '1') guardar('personal');   // «Ahora no» = Personal (se recuerda en todos tus dispositivos)
      else dlg.close();
    });
    f.addEventListener('submit', ev => { ev.preventDefault(); const m = f.modo.value; if (m) guardar(m); });
  }

  function pintarNota() {
    const f = dlg.querySelector('form'), m = f.modo.value, ws = estado && estado.workspace;
    dlg.querySelector('.lvb-ws').hidden = !(m === 'business' && !ws);
    const nota = dlg.querySelector('#lvb-nota');
    nota.textContent = 'Cambiar de experiencia no tiene costo y no cambia tu saldo, tu plan, tus compras ni tus publicaciones.'
      + (m === 'personal' && ws ? ` Tu espacio Business «${ws.nombre}» se conserva y puedes volver cuando quieras.` : '')
      + (m === 'business' && ws ? ` Volverás a tu espacio «${ws.nombre}».` : '');
    dlg.querySelector('.lvb-pri').disabled = !m;
  }

  async function guardar(modo) {
    const f = dlg.querySelector('form'), err = dlg.querySelector('.lvb-error'), btn = dlg.querySelector('.lvb-pri');
    err.hidden = true; btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    try {
      const r = await api('/business/me/experience', { method: 'PATCH', body: { modo, nombre: f.nombre.value, actividad: f.actividad.value } });
      if (!r.ok) throw new Error(r.status === 401 ? 'Tu sesión expiró: vuelve a iniciar sesión.' : (r.d.error || 'No se pudo guardar. Inténtalo de nuevo.'));
      aplicar(r.d);   // la interfaz cambia solo con la respuesta del servidor
      dlg.close();
      try { window.toast && window.toast(modo === 'business' ? '💼 Experiencia Business activada' : '🙂 Experiencia Personal activada'); } catch (_) {}
    } catch (e) {
      err.textContent = e.message || 'Sin conexión. Inténtalo de nuevo.'; err.hidden = false;
    } finally { btn.disabled = false; btn.removeAttribute('aria-busy'); }
  }

  async function abrir(onboarding) {
    await cargarCss();
    if (!dlg) construir();
    if (dlg.open) return;
    const f = dlg.querySelector('form');
    dlg.dataset.onboarding = onboarding ? '1' : '';
    f.reset();
    if (estado && estado.modo) f.modo.value = estado.modo;
    dlg.querySelector('.lvb-sec').textContent = onboarding ? 'Ahora no' : 'Cancelar';
    dlg.querySelector('.lvb-error').hidden = true;
    pintarNota();
    dlg.showModal();
  }

  async function iniciar() {
    if (!tok()) return;
    let r;
    try { r = await api('/business/me'); } catch (_) { return; }   // sin red: la app sigue igual, sin selector
    // 404 = función apagada en el servidor; 401 = sesión caída (otra parte de la app lo atiende).
    // Solo una respuesta con la forma de /business/me activa el selector (no un 200 genérico de un proxy o caché).
    if (!r.ok || r.d.success !== true || !('modo' in r.d)) return;
    aplicar(r.d);
    itemMenu();   // #pf-menu-aj está en el HTML de biblioteca.html desde el inicio
    // Preguntar una vez por pestaña a quien nunca eligió, cuando la página ya está tranquila
    let preguntado = false; try { preguntado = sessionStorage.getItem('lvb_preguntado') === '1'; sessionStorage.setItem('lvb_preguntado', '1'); } catch (_) {}
    if (!r.d.modo && !preguntado) setTimeout(() => { if (!document.querySelector('dialog[open]')) abrir(true); }, 1500);
  }

  window.LurvetaBusiness = { abrir: () => abrir(false), estado: () => estado };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
