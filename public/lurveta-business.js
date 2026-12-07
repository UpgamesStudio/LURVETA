/* ═══════════════════════════════════════════════════════════════
   Lurveta Business · cliente compartido (biblioteca y panel Business)
   - Ajustes del perfil → «Tipo de cuenta» y, en Business, «Panel Business».
   - A quien nunca eligió se le pregunta una vez «Cambiar cuenta»; «Ahora no» = Personal.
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
  const NOMBRES = { personal: 'Cuenta personal', business: 'Cuenta profesional' };
  const PANEL = '/public/business.html';
  const canal = 'BroadcastChannel' in window ? new BroadcastChannel('lurveta-business') : null;
  let estado = null, dlg = null, leidoEn = 0;
  // Diálogo: un solo render() decide textos y botones a partir de `fase` y `fallo`.
  // fase: 'cargando' (aún no se conoce la cuenta) | 'listo' | 'guardando' | 'error' (sin estado utilizable)
  let fase = 'cargando', fallo = null, tocado = false;
  document.documentElement.dataset.experiencia = 'personal';
  const oyentes = new Set();

  // Hallazgo 02: cada sesión tiene su generación. Cerrar sesión o cambiar de cuenta aborta lo pendiente y descarta
  // cualquier respuesta que llegue después (`obsoleta`): nada de la cuenta anterior vuelve a pintarse.
  let sesion = 0;
  const enCurso = new Set();
  const OBSOLETA = { ok: false, status: 0, obsoleta: true, d: {} };
  /** Petición a la API con la sesión común, tiempo límite y reintentos solo donde es seguro (GET). `opts.signal` la cancela. */
  async function api(path, opts = {}) {
    const metodo = opts.method || 'GET', t = tok(), gen = sesion;
    const intentos = metodo === 'GET' ? 3 : 1;   // escribir dos veces no es seguro: un solo intento
    for (let i = 0; ; i++) {
      if (gen !== sesion || (opts.signal && opts.signal.aborted)) return OBSOLETA;
      const ctl = new AbortController(), reloj = setTimeout(() => ctl.abort(), 12000);
      const cortar = () => ctl.abort();
      enCurso.add(ctl);
      if (opts.signal) opts.signal.addEventListener('abort', cortar, { once: true });
      try {
        const r = await fetch(API + path, {
          method: metodo, cache: 'no-store', signal: ctl.signal,
          credentials: t ? 'same-origin' : 'include',
          headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : { 'x-lurveta-session': 'cookie' }) },
          body: opts.body ? JSON.stringify(opts.body) : undefined,
        });
        const d = await r.json().catch(() => ({}));
        if (gen !== sesion) return OBSOLETA;
        if (r.status >= 500 && i + 1 < intentos) throw new Error('reintentar');
        return { ok: r.ok && d.success === true, status: r.status, d };
      } catch (e) {
        if (gen !== sesion || (opts.signal && opts.signal.aborted)) return OBSOLETA;
        if (i + 1 >= intentos) return { ok: false, status: 0, d: { error: 'Sin conexión con Lurveta. Revisa tu red e inténtalo de nuevo.' } };
        await new Promise(r => setTimeout(r, 700 * (i + 1) + Math.random() * 300));
      } finally { clearTimeout(reloj); enCurso.delete(ctl); if (opts.signal) opts.signal.removeEventListener('abort', cortar); }
    }
  }
  const mensaje = r => r.status === 401 ? 'Tu sesión expiró: vuelve a iniciar sesión.' : (r.d && r.d.error) || 'No se pudo completar. Inténtalo de nuevo.';
  /** Error → texto accionable. Cada 404 se distingue por su `code`: no todos son «función apagada». */
  function describir(r) {
    const c = r.d && r.d.code;
    if (r.status === 401) return { texto: 'Tu sesión expiró: vuelve a iniciar sesión para cambiar de cuenta.' };
    if (r.status === 404 && c === 'NO_DISPONIBLE') return { texto: 'La cuenta profesional está desactivada temporalmente en el servidor. Tu cuenta personal sigue igual; inténtalo más tarde.', reintentar: true };
    if (r.status === 404 && c === 'NO_ENCONTRADO') return { texto: 'No encontramos tu cuenta. Cierra sesión y vuelve a entrar.' };
    if (r.status === 404) return { texto: 'El servicio de cuentas no respondió como esperábamos (404). Inténtalo más tarde.', reintentar: true };
    if (r.status === 429) return { texto: 'Demasiados intentos seguidos. Espera un momento y vuelve a intentarlo.', reintentar: true };
    return { texto: mensaje(r), reintentar: r.status === 0 || r.status >= 500 };
  }

  let css = null;
  function cargarCss() {   // el diálogo se abre con su estilo ya cargado (sin parpadeo sin estilo)
    if (css) return css;
    if (document.getElementById('lvb-css')) return (css = Promise.resolve());
    const l = document.createElement('link');
    l.id = 'lvb-css'; l.rel = 'stylesheet'; l.href = '/public/lurveta-business.css?v=5';
    css = new Promise(ok => { l.onload = l.onerror = ok; setTimeout(ok, 3000); });
    document.head.appendChild(l);
    return css;
  }

  /** Única puerta para cambiar el estado: viene del servidor (aquí o en otra pestaña). */
  function aplicar(e, { difundir = false } = {}) {
    if (!e || !('modo' in e)) return;
    // Hallazgo 17: la versión de la cuenta solo sube. Una respuesta con una versión anterior (un GET lento que salió
    // antes de un cambio) no deshace lo que ya se sabe; la misma versión sí se aplica (trae espacios e invitaciones).
    if (estado && (Number(e.rev) || 0) < estado.rev) return;
    const eraBusiness = estado && estado.modo === 'business';
    estado = { modo: e.modo, rev: e.rev || 0, workspace: e.workspace || null, espacios: e.espacios || [], invitaciones: e.invitaciones || 0 };
    leidoEn = Date.now();
    document.documentElement.dataset.experiencia = estado.modo || 'personal';   // gancho de estilo; no es un permiso
    const sub = document.getElementById('lvb-menu-modo');
    if (sub) sub.textContent = (NOMBRES[estado.modo] || NOMBRES.personal) + ' · Cambiar a ' + (estado.modo === 'business' ? 'cuenta personal' : 'cuenta profesional');
    const panel = document.getElementById('lvb-menu-panel');
    // Panel: en Business con espacio propio, o si eres miembro de algún espacio o tienes invitaciones
    const conPanel = estado.modo === 'business' && (estado.workspace || estado.espacios.length || estado.invitaciones > 0);
    if (panel) panel.style.display = conPanel ? '' : 'none';   // .pf-menu button fija display: [hidden] no basta
    const nota = document.getElementById('lvb-menu-panel-nota');
    if (nota) nota.textContent = estado.invitaciones > 0 ? `${estado.invitaciones} invitación(es) pendiente(s)` : 'Proyectos, equipo y analítica';
    if (estado.modo !== 'business' && document.getElementById('profile-view')?.classList.contains('active')) {
      window.pfOpenPublish?.(false);
      if (document.querySelector('#pf-tabs [data-lv-prof].active')) window.pfSwitchTab?.('colecciones');
    }
    if (estado.modo !== 'business' && document.querySelector('#economia-view .eco-sec.active[data-sec="creador"]')) window.ecoSec?.('inicio');
    // Hallazgo 32: el perfil Personal no carga la galería profesional; se carga al pasar a la cuenta profesional
    if (estado.modo === 'business' && !eraBusiness && window.pfHistorialPendiente) window.pfLoadHistorial?.();
    if (difundir && canal) try { canal.postMessage({ usuario: localStorage.getItem('user_admin'), estado }); } catch (_) {}
    if (dlg && dlg.open) {
      // Un estado que llega tarde no pisa la elección que la persona ya hizo en el diálogo
      if (fase === 'cargando' || fase === 'error') { fase = 'listo'; fallo = null; if (!tocado) dlg.querySelector('form').modo.value = estado.modo || 'personal'; }
      render();
    }
    oyentes.forEach(f => { try { f(estado); } catch (_) {} });
  }
  /** Sin sesión o con otra identidad: nada de la cuenta anterior queda en la página. */
  function reiniciar() {
    sesion++; enCurso.forEach(c => c.abort()); enCurso.clear();
    estado = null; leidoEn = 0;
    document.documentElement.dataset.experiencia = 'personal';
    const panel = document.getElementById('lvb-menu-panel'); if (panel) panel.style.display = 'none';
    const sub = document.getElementById('lvb-menu-modo'); if (sub) sub.textContent = NOMBRES.personal + ' · Cambiar a cuenta profesional';
    if (dlg && dlg.open) dlg.close();
    oyentes.forEach(f => { try { f(null); } catch (_) {} });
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
    b.innerHTML = '<ion-icon name="swap-horizontal-outline"></ion-icon><span><b>Cambiar cuenta</b><small id="lvb-menu-modo">Cuenta personal · Cambiar a cuenta profesional</small></span>';
    b.addEventListener('click', () => { try { window.pfMenuCerrar && window.pfMenuCerrar(); } catch (_) {} abrir(false); });
    const a = document.createElement('button');
    a.type = 'button'; a.id = 'lvb-menu-panel'; a.setAttribute('role', 'menuitem'); a.style.display = 'none';
    a.addEventListener('click', () => { location.href = PANEL; });
    a.innerHTML = '<ion-icon name="briefcase-outline"></ion-icon><span><b>Panel profesional</b><small id="lvb-menu-panel-nota">Proyectos, equipo y analítica</small></span>';
    // Orden: Editar perfil · Cambiar cuenta · Panel profesional · claro/oscuro · Cerrar sesión
    const editar = menu.firstElementChild;
    if (editar && !editar.classList.contains('peligro')) editar.after(b, a); else menu.prepend(b, a);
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
            <span><b>Cuenta personal</b><small>Explora, disfruta de la comunidad, aprende y gestiona tus UpCoins.</small></span></label>
          <label class="lvb-op"><input type="radio" name="modo" value="business">
            <span><b>Cuenta profesional</b><small>Publicaciones, Blogs, directos, ingresos, proyectos, equipos y panel Business.</small></span></label>
        </fieldset>
        <div class="lvb-ws" hidden>
          <label>Nombre del espacio <span class="lvb-opc">(opcional)</span><input name="nombre" maxlength="60" autocomplete="organization"></label>
          <label>Actividad <span class="lvb-opc">(opcional)</span>
            <select name="actividad"><option value="">Prefiero no decirlo</option><option value="creador">Creador</option><option value="desarrollador">Desarrollador</option><option value="startup">Startup</option><option value="empresa">Empresa</option></select></label>
        </div>
        <p class="lvb-nota" id="lvb-nota"></p>
        <p class="lvb-error" role="alert" hidden></p>
        <div class="lvb-acc">
          <button type="button" class="lvb-sec lvb-reintentar" hidden>Reintentar</button>
          <button type="button" class="lvb-sec lvb-cerrar" value="cerrar"></button>
          <button type="submit" class="lvb-pri" value="guardar">Guardar</button>
        </div>
      </form>`;
    document.body.appendChild(dlg);
    const f = dlg.querySelector('form');
    f.addEventListener('change', () => { tocado = true; render(); });
    dlg.querySelector('.lvb-reintentar').addEventListener('click', cargarEstado);   // relee la cuenta; los campos se conservan
    dlg.querySelector('.lvb-cerrar').addEventListener('click', () => {
      if (dlg.dataset.onboarding === '1') guardar('personal');   // «Ahora no» = Personal (se recuerda en todos tus dispositivos)
      else dlg.close();
    });
    f.addEventListener('submit', ev => { ev.preventDefault(); const m = f.modo.value; if (m) guardar(m); });
  }

  function render() {
    const f = dlg.querySelector('form'), m = f.modo.value, ws = estado && estado.workspace;
    dlg.querySelector('.lvb-ws').hidden = !(m === 'business' && !ws);
    dlg.querySelector('#lvb-nota').textContent = 'Cambiar de cuenta no tiene costo y no cambia tu saldo, tu plan, tus compras ni tus publicaciones.'
      + (m === 'personal' && ws ? ` Tu espacio Business «${ws.nombre}» se conserva y puedes volver cuando quieras.` : '')
      + (m === 'business' && ws ? ` Volverás a tu espacio «${ws.nombre}».` : '');
    const err = dlg.querySelector('.lvb-error');
    err.hidden = !fallo; err.textContent = fallo ? fallo.texto : '';
    dlg.querySelector('.lvb-reintentar').hidden = !(fallo && fallo.reintentar) || fase === 'guardando';
    dlg.querySelector('.lvb-ops').disabled = fase === 'guardando';
    const btn = dlg.querySelector('.lvb-pri');
    btn.disabled = fase !== 'listo' || !m;   // sin estado conocido o con una petición en curso no se guarda
    btn.textContent = fase === 'guardando' ? 'Guardando…' : fase === 'cargando' ? 'Cargando…' : 'Guardar';
    if (fase === 'guardando' || fase === 'cargando') btn.setAttribute('aria-busy', 'true'); else btn.removeAttribute('aria-busy');
  }

  async function cargarEstado() {
    fase = 'cargando'; fallo = null; render();
    const r = await releer();   // si responde bien, aplicar() pasa el diálogo a «listo»
    if (fase === 'cargando') { fase = estado ? 'listo' : 'error'; fallo = describir(r.ok ? { status: 0, d: {} } : r); }
    if (dlg.open) render();
  }

  async function guardar(modo) {
    if (fase !== 'listo') return;   // doble clic o estado desconocido: una sola petición, nunca a ciegas
    const f = dlg.querySelector('form');
    fase = 'guardando'; fallo = null; render();
    try {
      const r = await api('/business/me/experience', { method: 'PATCH', body: { modo, rev: estado.rev, nombre: f.nombre.value, actividad: f.actividad.value } });
      if (r.obsoleta) return;   // la sesión cambió mientras tanto: reiniciar() ya cerró el diálogo
      if (r.ok) {
        aplicar(r.d, { difundir: true });   // la interfaz cambia solo con la respuesta del servidor
        fase = 'listo'; dlg.close();
        try { window.toast && window.toast(modo === 'business' ? '💼 Cuenta profesional activada' : '🙂 Cuenta personal activada'); } catch (_) {}
        return;
      }
      if ((r.status === 409 || r.status === 428) && r.d.actual) {   // otra pestaña o dispositivo cambió la cuenta: se muestra lo vigente
        fase = 'listo'; aplicar(r.d.actual, { difundir: true });
        fallo = { texto: (r.d.error || 'Tu cuenta cambió en otro dispositivo') + '. Revisa la opción y vuelve a guardar.' };
        return;
      }
      if (r.status === 0 || r.status >= 500) {
        // Resultado incierto: se consulta al servidor y NO se reenvía el cambio
        fase = 'cargando';
        const v = await releer();
        if (v.obsoleta) return;
        if (v.ok && estado && estado.modo === modo) { if (canal) aplicar(estado, { difundir: true }); fase = 'listo'; dlg.close(); return; }
        fase = v.ok ? 'listo' : 'error';
        fallo = v.ok ? { texto: 'No se pudo guardar: tu cuenta sigue como estaba. Vuelve a intentarlo.' } : { texto: 'No pudimos confirmar si se guardó. Revisa tu conexión y pulsa Reintentar.', reintentar: true };
        return;
      }
      fallo = describir(r);
      fase = r.status === 401 ? 'error' : 'listo';
    } finally {
      if (fase === 'guardando') fase = estado ? 'listo' : 'error';
      if (dlg.open) render();
    }
  }

  async function abrir(onboarding) {
    await cargarCss();
    if (!dlg) construir();
    if (dlg.open) return;
    const f = dlg.querySelector('form');
    dlg.dataset.onboarding = onboarding ? '1' : '';
    f.reset(); tocado = false; fallo = null;
    f.modo.value = estado?.modo || 'personal';
    dlg.querySelector('.lvb-cerrar').textContent = onboarding ? 'Ahora no' : 'Cancelar';
    fase = estado ? 'listo' : 'cargando';
    render();
    dlg.showModal();
    if (!estado) cargarEstado();
  }

  // Otras pestañas: aplican lo que el servidor respondió allí. Al volver a esta, se relee (máx. cada 30 s).
  // El mensaje solo es una pista: debe ser de la misma cuenta y no más viejo que lo que ya se tiene.
  if (canal) canal.onmessage = ev => {
    const e = ev.data && ev.data.estado;
    if (!tok() || !e || ev.data.usuario !== localStorage.getItem('user_admin')) return;
    if (estado && (Number(e.rev) || 0) < estado.rev) return;
    aplicar(e);
  };
  document.addEventListener('visibilitychange', () => { if (estado && document.visibilityState === 'visible' && Date.now() - leidoEn > 30000) releer(); });
  // Entrar, salir o cambiar de cuenta en otra pestaña: nada de la identidad anterior se reutiliza
  window.addEventListener('storage', ev => { if (ev.key !== 'token' && ev.key !== 'user_admin') return; reiniciar(); if (tok()) iniciar(true); });

  let inicioEnCurso = false, intentoEn = 0;
  async function iniciar(forzar) {
    if (document.body && document.body.dataset.lvbSinSelector === '1') return;   // el panel gestiona su propia carga
    // localStorage.token es el JWT (Bearer) o, con sesión en cookie HttpOnly, el marcador «cookie:<id>» que
    // ug-session.js cambia por la cookie: sin él no hay sesión de ningún tipo.
    if (!tok() || inicioEnCurso || (!forzar && Date.now() - intentoEn < 3000)) return;
    itemMenu();
    inicioEnCurso = true; intentoEn = Date.now();
    const usuario = localStorage.getItem('user_admin');
    let r;
    try { r = await api('/business/me'); } finally { inicioEnCurso = false; }
    itemMenu(); // La opción no desaparece si el servidor está temporalmente indisponible.
    if (r.obsoleta || usuario !== localStorage.getItem('user_admin')) return iniciar(true);   // respuesta de la sesión anterior: se descarta y se pide la actual
    if (!r.ok || !('modo' in r.d)) return;
    aplicar(r.d);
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
