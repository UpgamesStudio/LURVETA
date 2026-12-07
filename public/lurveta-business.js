/* ═══════════════════════════════════════════════════════════════
   Lurveta Business · cliente compartido (biblioteca y panel Business)
   - Ajustes del perfil → «Tipo de cuenta» y, en Business, «Panel Business».
   - A quien nunca eligió se le pregunta una vez «¿Cómo quieres usar Lurveta?»; «Ahora no» = Personal.
   - Misma sesión que el resto de Lurveta: Bearer si la página lo tiene; si no, cookie HttpOnly opt-in.
   - El servidor es la fuente de verdad: cada pestaña pinta solo respuestas del servidor y avisa a las
     demás (BroadcastChannel); al volver a una pestaña se relee el estado.
   - Si Business no responde, el resto de la página sigue igual (sin selector).
   Aquí no hay permisos: la experiencia no concede capacidades ni cambia el plan.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const API = (window.UG_CONFIG && window.UG_CONFIG.API_URL) || 'https://api.lurveta.com';
  const tok = () => { try { return localStorage.getItem('token'); } catch (_) { return null; } };
  const NOMBRES = { personal: 'Personal', business: 'Business' };
  const PANEL = '/public/business.html';
  const canal = 'BroadcastChannel' in window ? new BroadcastChannel('lurveta-business') : null;
  let estado = null, dlg = null, leidoEn = 0;
  const oyentes = new Set();

  /** Petición a la API con la sesión común, tiempo límite y reintentos solo donde es seguro (GET). */
  async function api(path, opts = {}) {
    const metodo = opts.method || 'GET', t = tok();
    const intentos = metodo === 'GET' ? 3 : 1;   // escribir dos veces no es seguro: un solo intento
    for (let i = 0; ; i++) {
      const ctl = new AbortController(), reloj = setTimeout(() => ctl.abort(), 12000);
      try {
        const r = await fetch(API + path, {
          method: metodo, cache: 'no-store', signal: ctl.signal,
          credentials: t ? 'same-origin' : 'include',
          headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : { 'x-lurveta-session': 'cookie' }) },
          body: opts.body ? JSON.stringify(opts.body) : undefined,
        });
        const d = await r.json().catch(() => ({}));
        if (r.status >= 500 && i + 1 < intentos) throw new Error('reintentar');
        return { ok: r.ok && d.success === true, status: r.status, d };
      } catch (e) {
        if (i + 1 >= intentos) return { ok: false, status: 0, d: { error: 'Sin conexión con Lurveta. Revisa tu red e inténtalo de nuevo.' } };
        await new Promise(r => setTimeout(r, 700 * (i + 1) + Math.random() * 300));
      } finally { clearTimeout(reloj); }
    }
  }
  const mensaje = r => r.status === 401 ? 'Tu sesión expiró: vuelve a iniciar sesión.' : (r.d && r.d.error) || 'No se pudo completar. Inténtalo de nuevo.';

  let css = null;
  function cargarCss() {   // el diálogo se abre con su estilo ya cargado (sin parpadeo sin estilo)
    if (css) return css;
    if (document.getElementById('lvb-css')) return (css = Promise.resolve());
    const l = document.createElement('link');
    l.id = 'lvb-css'; l.rel = 'stylesheet'; l.href = '/public/lurveta-business.css?v=3';
    css = new Promise(ok => { l.onload = l.onerror = ok; setTimeout(ok, 3000); });
    document.head.appendChild(l);
    return css;
  }

  /** Única puerta para cambiar el estado: viene del servidor (aquí o en otra pestaña). */
  function aplicar(e, { difundir = false } = {}) {
    if (!e || !('modo' in e)) return;
    estado = { modo: e.modo, rev: e.rev || 0, workspace: e.workspace || null, espacios: e.espacios || [], invitaciones: e.invitaciones || 0 };
    leidoEn = Date.now();
    document.documentElement.dataset.experiencia = estado.modo || 'personal';   // gancho de estilo; no es un permiso
    const sub = document.getElementById('lvb-menu-modo');
    if (sub) sub.textContent = NOMBRES[estado.modo] || 'Personal';
    const directo = document.getElementById('lvb-perfil');
    if (directo) directo.querySelector('span').textContent = (NOMBRES[estado.modo] || 'Personal') + ' · Cambiar perfil';
    const panel = document.getElementById('lvb-menu-panel');
    // Panel: en Business con espacio propio, o si eres miembro de algún espacio o tienes invitaciones
    const conPanel = (estado.modo === 'business' && estado.workspace) || estado.espacios.some(x => x.rol !== 'propietario') || estado.invitaciones > 0;
    if (panel) panel.style.display = conPanel ? '' : 'none';   // .pf-menu button fija display: [hidden] no basta
    const nota = document.getElementById('lvb-menu-panel-nota');
    if (nota) nota.textContent = estado.invitaciones > 0 ? `${estado.invitaciones} invitación(es) pendiente(s)` : 'Proyectos, equipo y analítica';
    if (difundir && canal) try { canal.postMessage(estado); } catch (_) {}
    oyentes.forEach(f => { try { f(estado); } catch (_) {} });
  }

  async function releer({ difundir = false } = {}) {
    const r = await api('/business/me');
    if (r.ok && 'modo' in r.d) aplicar(r.d, { difundir });
    return r;
  }

  function itemMenu() {
    const menu = document.getElementById('pf-menu-aj');
    if (!menu || document.getElementById('lvb-menu')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'lvb-menu'; b.setAttribute('role', 'menuitem');
    b.innerHTML = '<ion-icon name="swap-horizontal-outline"></ion-icon><span><b>Cambiar perfil</b><small id="lvb-menu-modo"></small></span>';
    b.addEventListener('click', () => { try { window.pfMenuCerrar && window.pfMenuCerrar(); } catch (_) {} abrir(false); });
    const a = document.createElement('button');
    a.type = 'button'; a.id = 'lvb-menu-panel'; a.setAttribute('role', 'menuitem'); a.style.display = 'none';
    a.addEventListener('click', () => { location.href = PANEL; });
    a.innerHTML = '<ion-icon name="briefcase-outline"></ion-icon><span><b>Panel Business</b><small id="lvb-menu-panel-nota">Proyectos, equipo y analítica</small></span>';
    const antes = menu.querySelector('.peligro') || null;
    menu.insertBefore(b, antes); menu.insertBefore(a, antes);
    const referencia = document.getElementById('pf-handle');
    if (referencia && !document.getElementById('lvb-perfil')) {
      const directo = document.createElement('button');
      directo.id = 'lvb-perfil'; directo.type = 'button'; directo.className = 'lvb-perfil';
      directo.innerHTML = '<ion-icon name="swap-horizontal-outline" aria-hidden="true"></ion-icon><span>Cambiar perfil</span>';
      directo.addEventListener('click', () => abrir(false));
      referencia.after(directo);
      cargarCss();
    }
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
    if (btn.getAttribute('aria-busy') === 'true') return;   // doble clic: una sola petición
    err.hidden = true; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = 'Guardando…';
    try {
      const r = await api('/business/me/experience', { method: 'PATCH', body: { modo, rev: estado ? estado.rev : undefined, nombre: f.nombre.value, actividad: f.actividad.value } });
      if (r.status === 409 && r.d.code === 'CONFLICTO_MODO' && r.d.actual) { aplicar(r.d.actual, { difundir: true }); pintarNota(); throw new Error(r.d.error + '. Revisa la opción y vuelve a guardar.'); }
      if (!r.ok) {
        // Sin respuesta no sabemos si se guardó: se relee del servidor antes de mostrar el error
        if (r.status === 0) { const v = await releer(); if (v.ok && v.d.modo === modo) { aplicar(v.d, { difundir: true }); dlg.close(); return; } }
        throw new Error(mensaje(r));
      }
      aplicar(r.d, { difundir: true });   // la interfaz cambia solo con la respuesta del servidor
      dlg.close();
      try { window.toast && window.toast(modo === 'business' ? '💼 Experiencia Business activada' : '🙂 Experiencia Personal activada'); } catch (_) {}
    } catch (e) {
      err.textContent = e.message; err.hidden = false;
    } finally { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = 'Guardar'; }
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

  // Otras pestañas: aplican lo que el servidor respondió allí. Al volver a esta, se relee (máx. cada 30 s).
  if (canal) canal.onmessage = ev => aplicar(ev.data);
  document.addEventListener('visibilitychange', () => { if (estado && document.visibilityState === 'visible' && Date.now() - leidoEn > 30000) releer(); });
  window.addEventListener('storage', ev => { if (ev.key === 'token' && estado) { if (ev.newValue) releer(); else aplicar({ modo: null, workspace: null, espacios: [], invitaciones: 0 }); } });   // entrar/salir en otra pestaña

  let inicioEnCurso = false, intentoEn = 0;
  async function iniciar() {
    if (document.body && document.body.dataset.lvbSinSelector === '1') return;   // el panel gestiona su propia carga
    // Sin token en la página no hay sesión Bearer; la cookie HttpOnly solo existe tras migrar el login (PR de sesiones)
    if (!tok() || inicioEnCurso || Date.now() - intentoEn < 3000) return;
    inicioEnCurso = true; intentoEn = Date.now();
    let r;
    try { r = await api('/business/me'); } finally { inicioEnCurso = false; }
    // 404 = función apagada en el servidor; 401 = sesión caída (otra parte de la app lo atiende).
    // Solo una respuesta con la forma de /business/me activa el selector (no un 200 genérico de un proxy o caché).
    if (!r.ok || !('modo' in r.d)) return;
    aplicar(r.d);
    itemMenu();   // #pf-menu-aj está en el HTML de biblioteca.html desde el inicio
    // Preguntar una vez por pestaña a quien nunca eligió, cuando la página ya está tranquila
    let preguntado = false; try { preguntado = sessionStorage.getItem('lvb_preguntado') === '1'; sessionStorage.setItem('lvb_preguntado', '1'); } catch (_) {}
    if (!r.d.modo && !preguntado) setTimeout(() => { if (!document.querySelector('dialog[open]')) abrir(true); }, 1500);
  }

  window.addEventListener('ug:tab', e => { if (e.detail === 'profile' && !estado) iniciar(); });
  window.addEventListener('online', () => { if (!estado) iniciar(); });
  document.addEventListener('visibilitychange', () => { if (!estado && document.visibilityState === 'visible') iniciar(); });
  window.LurvetaBusiness = {
    abrir: () => abrir(false), estado: () => estado, api, mensaje, releer, PANEL,
    aplicar: e => aplicar(e, { difundir: true }),
    alCambiar: f => { oyentes.add(f); return () => oyentes.delete(f); },
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
