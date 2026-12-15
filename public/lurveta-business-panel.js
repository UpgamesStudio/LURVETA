/* ═══════════════════════════════════════════════════════════════
   Lurveta Business · Panel (public/business.html)
   Solo datos reales del servidor (rutas/business.js):
     /business/me · /business/invitaciones · /business/ws/:ws/(resumen|proyectos|analitica|miembros|equipos|
     actividad|plan|facturacion|publicaciones|transferencia)
   Navegación: cinco destinos a un toque (Inicio · Servicios · Proyectos · Planes · Ajustes), barra lateral en
   escritorio y barra inferior en móvil (el mismo <nav>). Equipo y Analítica viven junto a Proyectos, e Historial
   junto a Ajustes, como pestañas de contexto; cada vista tiene su #hash (el botón Atrás funciona).
   Los destinos y acciones visibles salen de los permisos que devuelve el servidor para tu rol; el servidor
   los vuelve a validar en cada petición (la interfaz no es un control de seguridad).
   Lo que aún no existe se muestra como «No disponible», nunca con cifras de relleno.
   Los textos del usuario se pintan con textContent (nunca innerHTML).
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const LB = () => window.LurvetaBusiness;
  const main = document.getElementById('lvp-main');
  const tabs = document.getElementById('lvp-tabs');
  const sub = document.getElementById('lvp-sub'), pag = document.getElementById('lvp-pag');
  const sel = document.getElementById('lvp-ws-sel');
  const nf = new Intl.NumberFormat('es');
  const usd = new Intl.NumberFormat('es', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
  const fecha = d => d ? new Date(d).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
  const fechaHora = d => d ? new Date(d).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
  const ACTIVIDADES = { '': 'Prefiero no decirlo', creador: 'Creador', desarrollador: 'Desarrollador', startup: 'Startup', empresa: 'Empresa' };
  // Destinos principales: [vista, rótulo, icono]. SUB: pestañas de contexto de un destino. PADRE: destino de cada vista.
  const NAV = [['resumen', 'Inicio', 'inicio'], ['servicios', 'Servicios', 'servicios'], ['proyectos', 'Proyectos', 'proyectos'], ['plan', 'Planes', 'plan'], ['espacio', 'Ajustes', 'config']];
  const SUB = { proyectos: [['proyectos', 'Proyectos'], ['equipo', 'Equipo'], ['analitica', 'Analítica']], espacio: [['espacio', 'Espacio'], ['actividad', 'Historial']] };
  const PADRE = { equipo: 'proyectos', analitica: 'proyectos', actividad: 'espacio', seguridad: 'servicios' };
  const PERMISO = { plan: 'plan.ver', equipo: 'miembros.ver', analitica: 'analitica.ver', actividad: 'actividad.ver' };
  // Título y propósito de cada vista (Inicio y las fichas de servicio pintan su propia cabecera)
  const PAGINAS = {
    resumen: null, seguridad: null,
    servicios: ['Servicios', 'Todo lo que puedes usar en Lurveta Business, qué resuelve cada servicio y lo que viene.'],
    proyectos: ['Proyectos', 'Agrupa tus publicaciones y mira cómo rinden juntas.'],
    equipo: ['Equipo', 'Las personas con acceso a este espacio, sus roles y sus equipos.'],
    analitica: ['Analítica', 'Vistas, descargas e ingresos de las publicaciones del espacio.'],
    plan: ['Planes y facturación', 'Tu plan, lo que incluye, lo que pagas y tus movimientos.'],
    espacio: ['Ajustes del espacio', 'Datos del espacio y opciones administrativas.'],
    actividad: ['Historial', 'Quién hizo qué en este espacio.'],
  };
  const ICONOS = {
    inicio: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    servicios: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
    proyectos: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    plan: '<path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18"/>',
    config: '<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h10M18 18h2"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    equipo: '<path d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M21 19v-1a4 4 0 0 0-3-3.9M15.5 4.6a3.5 3.5 0 0 1 0 6.8"/><circle cx="9.5" cy="8" r="3.5"/>',
    analitica: '<path d="M4 20V10M10 20V4M16 20v-7M2 20h20"/>',
    historial: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    publicar: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    academy: '<path d="m3 9 9-5 9 5-9 5zM7 11.5V16c1.5 1.4 3.2 2 5 2s3.5-.6 5-2v-4.5"/>',
    mas: '<path d="M12 5v14M5 12h14"/>',
  };
  /** Icono de línea (constantes propias; nunca texto del usuario). */
  function ico(n) {
    const e = document.createElement('span'); e.className = 'lvp-ico'; e.setAttribute('aria-hidden', 'true');
    e.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONOS[n] || ''}</svg>`;
    return e;
  }
  const ACCIONES = {
    'espacio.editar': 'editó el espacio', 'espacio.pausar': 'pausó el espacio', 'proyecto.crear': 'creó el proyecto', 'proyecto.editar': 'editó el proyecto',
    'proyecto.archivar': 'archivó el proyecto', 'proyecto.restaurar': 'restauró el proyecto', 'miembro.invitar': 'invitó a', 'miembro.unirse': 'se unió',
    'miembro.rechazar': 'rechazó la invitación', 'miembro.rol': 'cambió el rol de', 'miembro.revocar': 'quitó el acceso a', 'miembro.cancelar_invitacion': 'canceló la invitación de',
    'miembro.salir': 'salió del espacio', 'equipo.crear': 'creó el equipo', 'equipo.editar': 'editó el equipo', 'equipo.eliminar': 'eliminó el equipo',
    'propiedad.proponer': 'propuso transferir la propiedad a', 'propiedad.cancelar': 'canceló la transferencia de propiedad', 'propiedad.aceptar': 'aceptó la propiedad del espacio',
    'propiedad.rechazar': 'rechazó la propiedad del espacio', 'plan.suscribir': 'cambió el plan a', 'plan.cancelar': 'canceló la renovación del plan', 'plan.reanudar': 'reanudó el plan',
  };
  const MOVIMIENTOS = { alta: 'Alta', cambio: 'Cambio de plan', renovacion: 'Renovación', cancelacion: 'Cancelación', reanudacion: 'Reanudación', vencimiento: 'Vencimiento', asignacion: 'Asignado por Lurveta', revocacion: 'Retirado por Lurveta', reembolso: 'Reembolso' };
  // stats: { clave: 'espacio|días', d } (hallazgo 07). statsDias: periodo elegido en Analítica; null = el del plan.
  let estado = null, seccion = 'resumen', wsId = null, ctx = null, stats = null, statsDias = null, recibidas = null;

  // Hallazgos 01/02: cambiar de espacio, de cuenta o cerrar sesión invalida lo pendiente (se aborta y su respuesta
  // nunca resuelve), así nada del espacio anterior se pinta. Hallazgos 08/09: cada carga de vista toma un turno y
  // solo pinta el último.
  let gen = 0, corte = new AbortController(), vista = 0;
  const NUNCA = new Promise(() => {});
  function invalidar() { gen++; vista++; corte.abort(); corte = new AbortController(); }
  async function api(ruta, opts = {}) {
    const g = gen;
    const r = await LB().api(ruta, (opts.method || 'GET') === 'GET' ? { ...opts, signal: corte.signal } : opts);
    return g !== gen || r.obsoleta ? NUNCA : r;
  }
  const turno = () => { const v = ++vista; return () => v === vista; };
  const vetados = new Set();   // hallazgo 14: espacios que respondieron 403/404; no se vuelven a elegir solos

  /** h('div', { class: 'x', onclick: f }, 'texto', otroNodo) — texto siempre como textContent */
  function h(tag, attrs, ...hijos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of hijos.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return e;
  }
  const pintar = (...nodos) => { main.replaceChildren(...nodos.filter(Boolean)); };
  const tarjeta = (titulo, ...cuerpo) => h('section', { class: 'lvp-card' }, titulo && h('h2', null, titulo), ...cuerpo);
  const aviso = (texto, tipo = 'info') => h('p', { class: 'lvp-aviso lvp-' + tipo, role: tipo === 'error' ? 'alert' : null }, texto);
  const cargando = texto => h('div', { class: 'lvp-cargando' }, h('span', { class: 'lvp-spin', 'aria-hidden': 'true' }), ' ', texto || 'Cargando…');
  const kpi = (etiqueta, valor, nota) => h('div', { class: 'lvp-kpi' }, h('span', null, etiqueta), h('b', null, valor), nota && h('small', null, nota));
  const ND = 'No disponible';
  const puede = p => !!ctx && ctx.permisos.includes(p);
  const escribe = p => puede(p) && !ctx.soloLectura;
  const W = ruta => `/business/ws/${encodeURIComponent(wsId)}${ruta || ''}`;
  const accesible = sec => !PERMISO[sec] || puede(PERMISO[sec]);
  const servicioDe = sec => sec === 'seguridad' ? SERVICIOS[0] : sec.startsWith('servicio-') ? SERVICIOS.find(x => x.id === sec.slice(9)) : null;
  const existe = sec => Object.hasOwn(PAGINAS, sec) || !!servicioDe(sec);
  const sinNav = () => { tabs.hidden = true; sub.hidden = true; pag.hidden = true; };
  /** Botón que lleva a otra vista del panel (un solo oyente de [data-sec] en el documento). */
  const enlace = (sec, texto, clase = 'lvp-btn') => h('button', { type: 'button', class: clase, 'data-sec': sec }, texto);
  const LURVETA = '/public/biblioteca.html', PERFIL = '/public/biblioteca.html?tab=perfil';
  const reintentar = fn => h('button', { type: 'button', class: 'lvp-btn', onclick: fn }, 'Reintentar');
  const ROLES_N = { propietario: 'Propietario', admin: 'Administrador', desarrollador: 'Desarrollador', colaborador: 'Colaborador', analista: 'Analista', lector: 'Solo lectura' };
  const rolNombre = id => (ctx && ctx.roles.find(r => r.id === id) || {}).nombre || ROLES_N[id] || id;

  /** Botón que bloquea el doble clic y muestra el error junto a él. */
  function accion(texto, fn, { clase = 'lvp-btn', confirmar } = {}) {
    const b = h('button', { type: 'button', class: clase }, texto);
    b.addEventListener('click', async () => {
      if (b.disabled || (confirmar && !window.confirm(confirmar))) return;
      b.disabled = true;
      const previo = b.parentNode && b.parentNode.querySelector(':scope > .lvp-aviso.lvp-error');
      if (previo) previo.remove();
      try { await fn(); }
      catch (e) { b.after(aviso(e.message, 'error')); }
      finally { b.disabled = false; }
    });
    return b;
  }
  /** Petición que lanza el mensaje del servidor si falla. */
  async function pedir(ruta, opts) {
    const r = await api(ruta, opts);
    if (!r.ok) throw Object.assign(new Error(LB().mensaje(r)), { r });
    return r.d;
  }

  // ── Estados de entrada ──
  function sinSesion() {
    // Sin sesión no queda nada de la cuenta anterior: ni el nombre del espacio ni el botón de su cuenta
    sinNav(); sel.hidden = true; sel.replaceChildren();
    document.getElementById('lvp-ws-nombre').textContent = ''; document.getElementById('lvp-cambiar').hidden = true;
    pintar(tarjeta('Inicia sesión para usar Lurveta Business', h('p', null, 'Business usa tu misma cuenta de Lurveta.'), h('a', { class: 'lvp-btn lvp-pri', href: '/login.html' }, 'Iniciar sesión')));
  }
  function noDisponible() {
    sinNav(); sel.hidden = true;
    pintar(tarjeta('Lurveta Business aún no está disponible', h('p', null, 'Estamos preparando esta función. Tu cuenta y todo lo demás siguen igual.'), h('a', { class: 'lvp-btn', href: '/public/biblioteca.html' }, 'Volver a Lurveta')));
  }
  function activar(e) {
    sinNav();
    const ws = e.workspace;
    if (ws && ws.estado === 'suspendido') return pintar( tarjeta('Tu espacio Business está suspendido', h('p', null, 'Escríbenos a soporte para revisarlo. Tu cuenta personal no se ve afectada.')));
    pintar(tarjeta(ws ? `Tu espacio «${ws.nombre}» está en pausa` : 'Activa Lurveta Business',
      h('p', null, ws ? 'Vuelve a Business para retomar tus proyectos y tu equipo. Nada se perdió.' : 'Organiza tus publicaciones en proyectos, trabaja en equipo y mira su rendimiento. Sin costo y sin cambiar tu saldo ni tu plan.'),
      !ws && h('ul', { class: 'lvp-vinetas' }, h('li', null, 'Proyectos: agrupa juegos, apps y videos y mide cada lanzamiento.'), h('li', null, 'Equipo: invita a otras cuentas con un rol, sin compartir contraseñas.'),
        h('li', null, 'Analítica: vistas, descargas e ingresos reales.'), h('li', null, 'Shield Cloud (próximamente): seguridad para tus aplicaciones.')),
      h('button', { type: 'button', class: 'lvp-btn lvp-pri', onclick: () => LB().abrir() }, ws ? 'Volver a Business' : 'Activar Business'),
      ' ', h('a', { class: 'lvp-btn', href: '/public/biblioteca.html' }, 'Ahora no')));
  }

  // ── Invitaciones y transferencias recibidas (de cualquier espacio) ──
  function bandejaRecibidas() {
    if (!recibidas || (!recibidas.invitaciones.length && !recibidas.transferencias.length)) return null;
    const responder = (ruta, okTexto) => async () => {
      const d = await pedir(ruta, { method: 'POST' });
      recibidas = null;
      // Aceptar abre el espacio aceptado: wsId tiene prioridad en elegirEspacio, así que dejarlo en el espacio
      // propio mostraba las pestañas de propietario en lugar de las del rol recibido.
      if (d.espacio && okTexto) { wsId = d.espacio; vetados.delete(d.espacio); try { sessionStorage.setItem('lvp_ws', d.espacio); } catch (_) {} }
      LB().aplicar(d);
    };
    // Hallazgos 25/26: la bandeja llega por páginas de 50; «Ver más» pide la siguiente de cada lista que tenga más
    const sig = recibidas.siguiente || {};
    const mas = (sig.invitaciones || sig.transferencias) && accion('Ver más', async () => {
      const d = await pedir('/business/invitaciones?' + new URLSearchParams({ antes: sig.invitaciones || '', antesTra: sig.transferencias || '' }));
      recibidas = {
        invitaciones: [...recibidas.invitaciones, ...(sig.invitaciones ? d.invitaciones : [])],
        transferencias: [...recibidas.transferencias, ...(sig.transferencias ? d.transferencias : [])],
        siguiente: { invitaciones: sig.invitaciones ? d.siguiente.invitaciones : null, transferencias: sig.transferencias ? d.siguiente.transferencias : null },
      };
      caja.replaceWith(bandejaRecibidas() || '');
    });
    const caja = tarjeta('Invitaciones para ti',
      h('ul', { class: 'lvp-lista' },
        recibidas.invitaciones.map(i => h('li', { 'data-invitacion': i.id }, h('b', null, i.espacio.nombre), ` · ${rolNombre(i.rol)}`,
          h('small', null, `${i.invitadoPor ? '@' + i.invitadoPor + ' te invitó' : 'Invitación'} · vence el ${fecha(i.expira)}`),
          h('div', { class: 'lvp-acc' }, accion('Rechazar', responder(`/business/invitaciones/${i.id}/rechazar`)), accion('Aceptar', responder(`/business/invitaciones/${i.id}/aceptar`, true), { clase: 'lvp-btn lvp-pri' })))),
        recibidas.transferencias.map(t => h('li', { 'data-transferencia': t.espacio.id }, h('b', null, t.espacio.nombre), ' · Te ofrecen la propiedad',
          h('small', null, `${t.de ? '@' + t.de : 'El propietario'} quiere transferirte el espacio. Serás responsable de su plan y de eliminarlo si hace falta. Vence el ${fecha(t.expira)}.`),
          h('div', { class: 'lvp-acc' }, accion('Rechazar', responder(`/business/transferencias/${t.espacio.id}/rechazar`)), accion('Aceptar la propiedad', responder(`/business/transferencias/${t.espacio.id}/aceptar`, true), { clase: 'lvp-btn lvp-pri' }))))),
      mas);
    return caja;
  }
  async function cargarRecibidas() {
    const r = await api('/business/invitaciones');
    recibidas = r.ok ? r.d : { invitaciones: [], transferencias: [] };
  }

  // ── Estado de cuenta → espacio elegido → contexto (rol, permisos, capacidades) ──
  let firma = '';
  function elegirEspacio(e) {
    let guardado = null; try { guardado = sessionStorage.getItem('lvp_ws'); } catch (_) {}
    const visibles = e.espacios.filter(x => (x.estado !== 'suspendido' || x.rol === 'propietario') && !vetados.has(x.id));
    const propio = e.workspace && e.modo === 'business' && e.workspace.estado === 'activo' ? e.workspace.id : null;
    return (visibles.find(x => x.id === wsId) || visibles.find(x => x.id === guardado) || visibles.find(x => x.id === propio) || visibles.find(x => x.rol !== 'propietario') || {}).id || null;
  }
  async function alEstado(e) {
    // Releer al volver a la pestaña no debe borrar lo que se está escribiendo: solo se repinta si cambia la
    // estructura (modo, espacios, roles, estados, invitaciones). Un cambio de nombre solo actualiza los rótulos;
    // los formularios abiertos conservan su versión y el servidor detecta el conflicto (409) si guardas.
    const nueva = JSON.stringify([e.modo, e.workspace && [e.workspace.id, e.workspace.estado], (e.espacios || []).map(x => [x.id, x.estado, x.rol]), e.invitaciones]);
    estado = { espacios: [], invitaciones: 0, ...e };
    if (nueva === firma) {
      const yo = ctx && estado.espacios.find(x => x.id === ctx.workspace.id);
      if (yo) document.getElementById('lvp-ws-nombre').textContent = `${yo.nombre} · ${rolNombre(ctx.rol)}`;
      pintarSelector();
      return;
    }
    firma = nueva;
    invalidar();   // lo que cargaba con la estructura anterior ya no se pinta
    document.getElementById('lvp-cambiar').hidden = e.modo !== 'business';
    if (e.modo !== 'business') { ctx = null; wsId = null; recibidas = null; document.getElementById('lvp-ws-nombre').textContent = ''; pintarSelector(); return activar(estado); }
    await cargarRecibidas();
    wsId = elegirEspacio(estado);
    pintarSelector();
    if (!wsId) { ctx = null; document.getElementById('lvp-ws-nombre').textContent = ''; return activar(estado); }
    await cargarCtx();
  }
  function pintarSelector() {
    const opciones = estado.espacios.filter(x => x.estado !== 'suspendido' || x.rol === 'propietario');
    sel.hidden = opciones.length < 2;
    sel.replaceChildren(...opciones.map(x => h('option', { value: x.id, selected: x.id === wsId }, `${x.nombre} · ${x.rol === 'propietario' ? 'Propietario' : rolNombre(x.rol)}`)));
  }
  sel.addEventListener('change', () => { wsId = sel.value; vetados.delete(wsId); statsDias = null; try { sessionStorage.setItem('lvp_ws', wsId); } catch (_) {} cargarCtx(); });

  async function cargarCtx() {
    invalidar();   // hallazgo 01: lo pendiente del espacio anterior no llega a pintarse
    pintar(cargando('Cargando el espacio…'));
    const r = await api(W());
    if (!r.ok) {
      // Hallazgo 14: un 403/404 ya no relee la cuenta en bucle. Suspendido se muestra tal cual; sin acceso, el
      // espacio se descarta en esta página (y de la sesión) y se relee la cuenta una vez para elegir otro.
      if (r.status === 403 && r.d.code === 'SUSPENDIDO') {
        sinNav();
        return pintar(tarjeta('Este espacio está suspendido', h('p', null, LB().mensaje(r)), h('p', { class: 'lvp-tenue' }, 'Tu cuenta personal no se ve afectada.'),
          estado.espacios.length > 1 ? h('p', null, 'Elige otro espacio en el selector.') : h('a', { class: 'lvp-btn', href: '/public/biblioteca.html' }, 'Volver a Lurveta')));
      }
      if (r.status === 404 || r.status === 403) {
        vetados.add(wsId);
        try { if (sessionStorage.getItem('lvp_ws') === wsId) sessionStorage.removeItem('lvp_ws'); } catch (_) {}
        wsId = null; ctx = null; firma = ''; recibidas = null;
        return LB().releer();
      }
      return pintar(tarjeta('No pudimos cargar el espacio', aviso(LB().mensaje(r), 'error'), reintentar(cargarCtx)));
    }
    ctx = r.d;
    document.getElementById('lvp-ws-nombre').textContent = `${ctx.workspace.nombre} · ${rolNombre(ctx.rol)}`;
    const propio = ctx.rol === 'propietario';
    if (propio && ctx.workspace.estado !== 'activo' && estado.modo !== 'business') return activar({ ...estado, workspace: ctx.workspace });
    tabs.replaceChildren(...NAV.filter(([id]) => accesible(id)).map(([id, t, i]) => h('button', { type: 'button', 'data-sec': id }, ico(i), h('span', null, t))));
    tabs.hidden = false;
    ir(seccion);
  }

  function ir(sec) {
    if (!existe(sec) || !accesible(sec)) sec = 'resumen';
    const cambia = sec !== seccion;
    seccion = sec;
    const padre = PADRE[sec] || (servicioDe(sec) ? 'servicios' : sec);
    tabs.querySelectorAll('button').forEach(b => b.dataset.sec === padre ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    const grupo = (SUB[padre] || []).filter(([id]) => accesible(id));
    sub.hidden = grupo.length < 2;
    sub.replaceChildren(...grupo.map(([id, t]) => h('button', { type: 'button', 'data-sec': id, 'aria-current': id === sec ? 'page' : null }, t)));
    const cab = PAGINAS[sec];
    pag.hidden = !cab;
    if (cab) { document.getElementById('lvp-titulo').textContent = cab[0]; document.getElementById('lvp-desc').textContent = cab[1]; }
    document.title = `${cab ? cab[0] : servicioDe(sec) ? servicioDe(sec).nombre : 'Inicio'} · Lurveta Business`;
    try { if (location.hash !== '#' + sec) history.replaceState(null, '', '#' + sec); } catch (_) {}
    if (cambia) window.scrollTo(0, 0);
    const vistas = { resumen, servicios, proyectos, analitica, equipo, plan, actividad, espacio };
    (Object.hasOwn(vistas, sec) ? vistas[sec] : () => fichaServicio(servicioDe(sec)))();
  }
  /** Ir a una vista dejando huella en el historial: Atrás vuelve a la vista anterior, no sale del panel. */
  const navegar = sec => { if (location.hash === '#' + sec) ir(sec); else location.hash = sec; };
  document.addEventListener('click', ev => { const b = ev.target.closest('[data-sec]'); if (b && ctx && !tabs.hidden) navegar(b.dataset.sec); });
  window.addEventListener('hashchange', () => { const s = location.hash.slice(1); if (ctx && !tabs.hidden && s !== seccion) ir(s); });
  const cabecera = () => [bandejaRecibidas(),
    ctx.finalizando ? h('div', { class: 'lvp-aviso lvp-info', role: 'status' }, 'Estamos terminando la transferencia de propiedad. Puedes consultar el espacio; los cambios se habilitan en unos segundos. ', reintentar(cargarCtx))
      : ctx.soloLectura ? aviso(ctx.workspace.estado === 'desactivado' ? 'Este espacio está en pausa: puedes consultarlo, pero no hacer cambios.' : 'Este espacio no está activo.', 'info') : null,
    transferenciaPendiente()];

  /** Analítica del espacio para un periodo (null = el predeterminado del plan). Caché por espacio y periodo (hallazgo 07). */
  async function cargarStats(dias) {
    if (!puede('analitica.ver')) return { ok: false, status: 403, d: {} };
    const clave = `${wsId}|${dias || ''}`;
    if (stats && stats.clave === clave) return { ok: true, d: stats.d };
    const r = await api(W('/analitica' + (dias ? '?dias=' + dias : '')));
    if (r.ok) stats = { clave, d: r.d };
    return r;
  }

  // ── Piezas compartidas por Inicio y Planes ──
  const barraUso = (n, uso, lim) => h('div', { class: 'lvp-uso' }, h('div', { class: 'lvp-uso-cab' }, h('span', null, n), h('b', null, `${nf.format(uso)} de ${nf.format(lim)}`)),
    h('div', { class: 'lvp-uso-barra', role: 'progressbar', 'aria-label': n, 'aria-valuemin': '0', 'aria-valuemax': String(lim), 'aria-valuenow': String(uso) }, h('span', { style: `--p:${lim ? Math.min(100, Math.round(uso / lim * 100)) : 100}%` })));
  const precioTxt = p => p && p.precio ? `${p.precio.moneda === 'UC' ? nf.format(p.precio.importe) + ' UC' : usd.format(p.precio.importe)} / ${p.precio.periodo}` : 'Sin costo';
  const vigenciaTxt = s => s && s.origen === 'proveedor' ? `Pagado hasta el ${fecha(s.fin)} · sin renovación automática.`
    : s ? (s.estado === 'cancelada' ? `No se renovará. Vigente hasta el ${fecha(s.fin)}.` : s.fin ? `${s.renovacionAuto ? 'Se renueva' : 'Vence'} el ${fecha(s.fin)}.` : 'Sin vencimiento.') : 'Incluido con tu cuenta.';
  const itemActividad = a => h('li', null, h('b', null, a.actor ? '@' + a.actor : 'Alguien'), ' ', ACCIONES[a.accion] || a.accion, a.objetivo && a.objetivo.nombre ? ` «${a.objetivo.nombre}»` : '',
    h('small', null, fechaHora(a.fecha) + (a.detalle ? ' · ' + a.detalle : '')));
  /** Fila con título, explicación y una acción a la derecha (pendientes, siguientes pasos, servicios). */
  const fila = (titulo, nota, ...acc) => h('li', null, h('div', { class: 'lvp-item-txt' }, h('b', null, titulo), nota && h('small', null, nota)), ...acc);
  const tarjetaCab = (titulo, acc, ...cuerpo) => h('section', { class: 'lvp-card' }, h('div', { class: 'lvp-cab' }, h('h2', null, titulo), acc), ...cuerpo);
  const ETIQUETA = { no_disponible: 'Próximamente', disponible: 'Disponible', sin_cobros: 'Sin cobros' };

  // ── Inicio: qué pasa, qué requiere acción, cuánto se paga y accesos directos ──
  async function resumen() {
    const vigente = turno();
    pintar(cargando('Cargando tu panel…'));
    const [r, rs, rp, rpr, ra] = await Promise.all([api(W('/resumen')), cargarStats(null), puede('plan.ver') ? api(W('/plan')) : null,
      api(W('/proyectos?estado=activo&orden=reciente&limite=4')), puede('actividad.ver') ? api(W('/actividad')) : null]);
    if (!vigente()) return;
    if (!r.ok) return pintar(tarjeta('Inicio', aviso(LB().mensaje(r), 'error'), reintentar(resumen)));
    const st = rs.ok ? rs.d : null, d = r.d, p = d.publicaciones, t = st && st.totales;
    const c = rp && rp.ok ? rp.d.capacidades : null, s = c && c.suscripcion;
    const recientes = rpr.ok ? rpr.d.proyectos : [];
    const propietario = ctx.rol === 'propietario';

    // Lo que requiere una acción (solo hechos del servidor)
    const pendientes = d.alertas.map(a => fila(`${a.publicacion.titulo || 'Publicación'} — ${a.tipo === 'enlace_caido' ? 'el enlace está caído' : a.tipo === 'enlace_revision' ? 'el enlace está en revisión' : `${a.reportes} reporte(s) de la comunidad`}`,
      a.tipo === 'reportes' ? 'Revisa la publicación en Lurveta.' : 'Corrige el enlace desde tus publicaciones en Lurveta.', propietario && h('a', { class: 'lvp-btn lvp-chico', href: PERFIL }, 'Abrir en Lurveta')));
    if (s && s.fin && (s.origen === 'proveedor' || s.estado === 'cancelada' || !s.renovacionAuto) && new Date(s.fin) - Date.now() < 14 * 864e5)
      pendientes.push(fila(`Tu plan ${c.plan.nombre} vence el ${fecha(s.fin)}`, 'Después volverás al plan base. No se cobra nada automáticamente.', enlace('plan', 'Ver planes', 'lvp-btn lvp-chico')));
    if (c) for (const [k, n] of [['proyectos', 'proyectos'], ['miembros', 'miembros e invitaciones'], ['equipos', 'equipos']])
      if (c.limites[k] && c.uso[k] / c.limites[k] >= 0.9) pendientes.push(fila(`Has usado ${nf.format(c.uso[k])} de ${nf.format(c.limites[k])} ${n}`, 'Al llegar al límite no podrás crear más.', enlace('plan', 'Ver planes', 'lvp-btn lvp-chico')));

    // Siguientes pasos: recomendaciones según lo que aún no has hecho
    const pasos = [
      !d.proyectos.activos && escribe('proyectos.crear') && fila('Crea tu primer proyecto', 'Agrupa juegos, apps o videos para ver cómo rinden juntos.', enlace('proyectos', 'Crear proyecto', 'lvp-btn lvp-pri lvp-chico')),
      !p.total && propietario && fila('Publica tu primer contenido', 'Las publicaciones se crean en Lurveta, desde tu perfil profesional.', h('a', { class: 'lvp-btn lvp-chico', href: PERFIL }, 'Ir a mi perfil')),
      c && !c.uso.miembros && escribe('miembros.gestionar') && fila('Invita a tu equipo', 'Cada persona entra con su propia cuenta y el rol que le des.', enlace('equipo', 'Invitar', 'lvp-btn lvp-chico')),
      escribe('espacio.editar') && !ctx.workspace.perfil.descripcion && fila('Completa el perfil del espacio', 'Una descripción y tu sitio web ayudan a tu equipo a reconocerlo.', enlace('espacio', 'Completar', 'lvp-btn lvp-chico')),
    ].filter(Boolean);

    const atajo = (sec, icono, texto) => accesible(sec) && h('button', { type: 'button', class: 'lvp-atajo', 'data-sec': sec }, ico(icono), h('span', null, texto));
    const actividadR = ra && ra.ok ? ra.d.actividad.slice(0, 5) : null;
    pintar(...cabecera(),
      h('header', { class: 'lvp-hola' },
        h('div', null, h('h1', null, `Hola, @${ctx.usuario}`), h('p', null, `${ctx.workspace.nombre} · ${rolNombre(ctx.rol)}`)),
        h('div', { class: 'lvp-acc' }, escribe('miembros.gestionar') && enlace('equipo', 'Invitar a alguien'), escribe('proyectos.crear') && enlace('proyectos', 'Nuevo proyecto', 'lvp-btn lvp-pri'))),
      pendientes.length ? h('section', { class: 'lvp-card lvp-atencion' }, h('h2', null, `Requiere tu atención · ${pendientes.length}`), h('ul', { class: 'lvp-items' }, pendientes)) : null,
      // Con la cuenta recién creada, los primeros pasos van antes que las cifras (que aún son cero)
      pasos.length ? tarjeta('Siguientes pasos', h('ul', { class: 'lvp-items' }, pasos)) : null,
      h('div', { class: 'lvp-kpis' },
        kpi('Publicaciones', nf.format(p.total), p.total ? `${p.aprobadas} aprobadas · ${p.pendientes} en revisión` : 'aún no has publicado'),
        kpi('Descargas verificadas', nf.format(p.descargas), 'desde siempre'),
        puede('analitica.ver') && kpi(st ? `Vistas (${st.dias} días)` : 'Vistas', t ? nf.format(t.vistas) : ND, 'de tus publicaciones'),
        st && st.ingresos && kpi(`Ingresos (${st.dias} días)`, usd.format(t.gananciaUsd), 'publicidad verificada')),
      h('nav', { class: 'lvp-atajos', 'aria-label': 'Accesos rápidos' },
        atajo('analitica', 'analitica', 'Analítica'), atajo('equipo', 'equipo', 'Equipo'), atajo('actividad', 'historial', 'Historial'),
        propietario && h('a', { class: 'lvp-atajo', href: PERFIL }, ico('publicar'), h('span', null, 'Publicar en Lurveta'))),
      h('section', { class: 'lvp-card lvp-shield' }, ico('shield'),
        h('div', null, h('h2', null, 'Lurveta Shield Cloud ', h('span', { class: 'lvp-chip lvp-pronto' }, 'Próximamente')),
          h('p', null, 'Seguridad para las aplicaciones y proyectos que construyes: análisis de código, detección de vulnerabilidades y monitorización. Aún no está disponible ni protege proyectos.')),
        enlace('seguridad', 'Conocer Shield Cloud')),
      h('div', { class: 'lvp-dos' },
        h('div', { class: 'lvp-col' },
          tarjetaCab(`Proyectos activos · ${nf.format(d.proyectos.activos)}`, enlace('proyectos', 'Ver todos', 'lvp-btn lvp-chico'),
            recientes.length ? h('ul', { class: 'lvp-items' }, recientes.map(x => fila(x.nombre, `${nf.format(x.recursos.length)} ${x.recursos.length === 1 ? 'publicación' : 'publicaciones'}${x.descripcion ? ' · ' + x.descripcion : ''}`)))
              : h('p', { class: 'lvp-tenue' }, 'Aún no hay proyectos. Un proyecto agrupa varias publicaciones (un juego y sus mods, por ejemplo) y suma sus cifras.')),
          actividadR && tarjetaCab('Actividad reciente', enlace('actividad', 'Ver historial', 'lvp-btn lvp-chico'),
            actividadR.length ? h('ul', { class: 'lvp-lista lvp-compacta' }, actividadR.map(itemActividad))
              : h('p', { class: 'lvp-tenue' }, 'Aún no hay actividad. Aquí verás quién crea proyectos, invita personas o cambia el plan.'))),
        h('div', { class: 'lvp-col' },
          c && tarjetaCab('Tu plan', enlace('plan', 'Planes y facturación', 'lvp-btn lvp-chico'),
            h('p', { class: 'lvp-plan-linea' }, h('b', null, c.plan.nombre), ' · ', precioTxt(rp.d.planes.find(x => x.id === c.plan.id))),
            h('p', { class: 'lvp-tenue' }, vigenciaTxt(s)),
            barraUso('Proyectos', c.uso.proyectos, c.limites.proyectos), barraUso('Miembros e invitaciones', c.uso.miembros, c.limites.miembros)),
          tarjetaCab('Estado de los servicios', enlace('servicios', 'Ver servicios', 'lvp-btn lvp-chico'),
            h('ul', { class: 'lvp-lista' }, [['Equipos', d.servicios.equipos], ['Cobro de planes', d.servicios.facturacion], ['Shield Cloud', d.servicios.shieldCloud]]
              .map(([n, x]) => h('li', null, h('b', null, n), ' ', h('span', { class: 'lvp-chip' }, ETIQUETA[x.estado] || x.estado), h('small', null, x.motivo))))))));
  }

  // ── Servicios: qué es cada uno, para quién, qué incluye, en qué plan y cómo empezar ──
  // Solo lo que existe en el servidor. Shield Cloud va primero y marcado como próximo: aún no hay motor ni precios.
  const SERVICIOS = [
    { id: 'shield', sec: 'seguridad', icono: 'shield', nombre: 'Lurveta Shield Cloud', lema: 'Seguridad para las aplicaciones y proyectos que construyes.', estado: () => ['Próximamente', 'pronto'] },
    { id: 'proyectos', icono: 'proyectos', nombre: 'Proyectos', lema: 'Agrupa tus publicaciones y mide cada lanzamiento completo.', estado: () => ['Disponible', 'ok'],
      que: 'Un proyecto reúne varias de tus publicaciones de Lurveta (juegos, apps, mods o videos) bajo un mismo nombre.',
      problema: 'Con muchas publicaciones es difícil saber cómo va un lanzamiento completo. El proyecto suma sus cifras en un solo lugar.',
      para: 'Creadores, desarrolladores y estudios con más de una publicación.',
      incluye: ['Crear, editar, archivar y restaurar proyectos', 'Vincular tus publicaciones a cada proyecto', 'Vistas, descargas e ingresos del periodo por proyecto', 'Búsqueda, filtros y orden'],
      beneficios: ['Ves el rendimiento de un lanzamiento completo de un vistazo', 'Puedes dar acceso a cada equipo solo a sus proyectos'],
      planes: c => c ? `Incluido en tu plan: hasta ${nf.format(c.limites.proyectos)} proyectos.` : 'Incluido. El número de proyectos depende del plan del espacio.',
      empezar: 'Abre Proyectos y crea el primero: solo necesita un nombre.', cta: ['proyectos', 'Ir a Proyectos'] },
    { id: 'equipo', icono: 'equipo', nombre: 'Equipo y roles', lema: 'Trabaja con más personas sin compartir contraseñas.', estado: () => ['Disponible', 'ok'],
      que: 'Invita a otras cuentas de Lurveta a tu espacio y decide con un rol qué puede hacer cada una.',
      problema: 'Compartir una contraseña es inseguro. Aquí cada persona entra con su propia cuenta y solo ve lo que su rol permite.',
      para: 'Estudios, startups y creadores que trabajan con más personas.',
      incluye: ['Invitaciones por nombre de usuario, que vencen en 7 días', 'Seis roles: Propietario, Administrador, Desarrollador, Colaborador, Analista y Solo lectura', 'Equipos con acceso a proyectos concretos', 'Transferencia de propiedad con doble confirmación', 'Historial de lo que hace cada persona'],
      beneficios: ['Quitas un acceso al instante', 'Los permisos se comprueban en el servidor en cada acción'],
      planes: c => c ? `Incluido en tu plan: hasta ${nf.format(c.limites.miembros)} miembros y ${nf.format(c.limites.equipos)} equipos.` : 'Incluido. El número de miembros y equipos depende del plan del espacio.',
      empezar: 'Abre Equipo e invita a alguien con su nombre de usuario de Lurveta.', cta: ['equipo', 'Ir a Equipo'] },
    { id: 'analitica', icono: 'analitica', nombre: 'Analítica', lema: 'Decide con datos reales, no con estimaciones.', estado: () => ['Disponible', 'ok'],
      que: 'Las cifras de las publicaciones del espacio: vistas, descargas, conversión e ingresos por publicidad verificada.',
      problema: 'Saber qué publicación funciona y cuál no, sin hojas de cálculo.',
      para: 'Quien publica y quiere entender a su audiencia.',
      incluye: ['Periodos desde 7 días; el máximo depende de tu plan', 'Descargas por día', 'Tabla por publicación', 'Ingresos visibles solo para los roles autorizados'],
      beneficios: ['Datos medidos por Lurveta', 'Cada rol ve solo lo que le corresponde'],
      planes: c => c ? `Tu plan incluye hasta ${c.limites.analiticaDias} días de historial.` : 'Incluida. Los días de historial dependen del plan del espacio.',
      empezar: 'Abre Analítica y elige el periodo.', cta: ['analitica', 'Ir a Analítica'] },
    { id: 'publicar', icono: 'publicar', nombre: 'Publicación y ganancias', lema: 'Publica en Lurveta y gana con la publicidad de tus contenidos.', estado: () => ['Disponible', 'ok'],
      que: 'Con la cuenta profesional publicas juegos, apps, mods, videos y blogs en Lurveta, emites en directo y consultas tus ganancias.',
      problema: 'Llegar a la comunidad de Lurveta y cobrar por la publicidad que generan tus publicaciones.',
      para: 'Creadores y desarrolladores.',
      incluye: ['Publicar desde tu perfil profesional', 'Blogs y directos', 'Ganancias por publicidad verificada, en Economía › Creador'],
      beneficios: ['Usar Business no cambia tu saldo, tus UpCoins ni tu Premium', 'Tus publicaciones alimentan Proyectos y Analítica'],
      planes: () => 'Incluido con la cuenta profesional, sin costo.',
      empezar: 'Ve a tu perfil en Lurveta y pulsa Publicar.', href: [PERFIL, 'Abrir mi perfil en Lurveta'] },
    { id: 'academy', icono: 'academy', nombre: 'Academy para equipos', lema: 'Cursos de Lurveta Academy para los miembros del espacio.', estado: c => !c ? ['Según el plan', ''] : c.funciones.academy ? ['Incluida en tu plan', 'ok'] : ['No incluida en tu plan', ''],
      que: 'Acceso a los cursos de Lurveta Academy para el propietario y los miembros activos, mientras el plan del espacio lo incluya.',
      problema: 'Formar al equipo sin comprar cursos por separado.',
      para: 'Equipos que quieren aprender juntos.',
      incluye: ['Acceso para el propietario y los miembros activos', 'El progreso de cada persona se conserva aunque cambie el plan'],
      beneficios: ['Un solo plan cubre al equipo'],
      planes: () => 'Solo en planes de pago o asignados por Lurveta que la incluyan. El plan base no la incluye.',
      empezar: 'Revisa en Planes si algún plan disponible la incluye.', cta: ['plan', 'Ver planes'] },
  ];
  const chipEstado = ([texto, tipo]) => h('span', { class: 'lvp-chip' + (tipo ? ' lvp-' + tipo : '') }, texto);
  const ctaServicio = (x, clase) => x.href ? h('a', { class: clase, href: x.href[0] }, x.href[1]) : x.cta && accesible(x.cta[0]) ? enlace(x.cta[0], x.cta[1], clase) : null;
  /** Capacidades del plan para las fichas (null si tu rol no puede ver el plan: las fichas lo dicen en general). */
  async function capacidadesPlan() { if (!puede('plan.ver')) return null; const r = await api(W('/plan')); return r.ok ? r.d.capacidades : null; }

  async function servicios() {
    const vigente = turno();
    pintar(cargando('Cargando servicios…'));
    const c = await capacidadesPlan();
    if (!vigente()) return;
    const [shield, ...resto] = SERVICIOS;
    pintar(...cabecera(),
      h('section', { class: 'lvp-card lvp-shield lvp-shield-grande' }, ico('shield'),
        h('div', null, h('h2', null, shield.nombre, ' ', chipEstado(shield.estado())),
          h('p', null, shield.lema + ' Análisis de seguridad de código, detección de vulnerabilidades, integración con repositorios, monitorización e informes técnicos.'),
          h('p', { class: 'lvp-tenue' }, 'En desarrollo: todavía no protege ningún proyecto, no tiene precio y no se cobra nada.')),
        enlace('seguridad', 'Conocer Shield Cloud', 'lvp-btn lvp-pri')),
      h('div', { class: 'lvp-servicios' }, resto.map(x => h('article', { class: 'lvp-card lvp-servicio', 'data-servicio': x.id },
        h('div', { class: 'lvp-servicio-cab' }, ico(x.icono), h('h3', null, x.nombre), chipEstado(x.estado(c))),
        h('p', null, x.lema),
        h('p', { class: 'lvp-tenue' }, h('b', null, 'Para: '), x.para),
        h('p', { class: 'lvp-tenue' }, x.planes(c)),
        h('div', { class: 'lvp-acc' }, enlace('servicio-' + x.id, 'Qué incluye'), ctaServicio(x, 'lvp-btn lvp-pri'))))));
  }

  async function fichaServicio(x) {
    if (x.id === 'shield') return shieldCloud();
    const vigente = turno();
    pintar(cargando('Cargando…'));
    const c = await capacidadesPlan();
    if (!vigente()) return;
    const lista = xs => h('ul', { class: 'lvp-vinetas' }, xs.map(t => h('li', null, t)));
    pintar(...cabecera(), enlace('servicios', '‹ Todos los servicios', 'lvp-btn lvp-chico lvp-atras'),
      h('section', { class: 'lvp-card lvp-ficha-cab' }, ico(x.icono),
        h('div', null, h('h1', null, x.nombre, ' ', chipEstado(x.estado(c))), h('p', null, x.lema)), ctaServicio(x, 'lvp-btn lvp-pri')),
      h('div', { class: 'lvp-servicios' },
        tarjeta('Qué es', h('p', null, x.que)), tarjeta('Qué problema resuelve', h('p', null, x.problema)), tarjeta('Para quién es', h('p', null, x.para)),
        tarjeta('Qué incluye', lista(x.incluye)), tarjeta('Beneficios', lista(x.beneficios)),
        tarjeta('Planes', h('p', null, x.planes(c)), accesible('plan') && x.id !== 'academy' && enlace('plan', 'Ver planes', 'lvp-btn lvp-chico')),
        tarjeta('Cómo empezar', h('p', null, x.empezar), ctaServicio(x, 'lvp-btn lvp-pri'))));
  }

  // ── Proyectos ──
  // Listado paginado en el servidor: filtro, búsqueda, orden y página viven aquí; nunca se cargan todos.
  const listaP = { estado: 'activo', q: '', orden: 'reciente', pagina: 1 };
  async function proyectos() {
    const vigente = turno();
    pintar(cargando('Cargando proyectos…'));
    const conPubs = puede('proyectos.crear') || puede('proyectos.editar');
    const qs = new URLSearchParams({ estado: listaP.estado, orden: listaP.orden, pagina: String(listaP.pagina), limite: '20', ...(listaP.q ? { q: listaP.q } : {}) });
    const [r, rs, pb] = await Promise.all([api(W('/proyectos?' + qs)), cargarStats(statsDias), conPubs ? api(W('/publicaciones')) : null]);
    if (!vigente()) return;
    const st = rs.ok ? rs.d : null;
    if (!r.ok) return pintar(tarjeta('Proyectos', aviso(LB().mensaje(r), 'error'), reintentar(proyectos)));
    const pubs = (pb && pb.ok && pb.d.publicaciones) || [];
    const porId = new Map(((st && st.publicaciones) || pubs).map(x => [x.id, x]));
    const { proyectos: lista, total, pagina, paginas } = r.d;
    listaP.pagina = pagina || 1;
    const nuevo = escribe('proyectos.crear') && formProyecto(null, pubs, async datos => { await pedir(W('/proyectos'), { method: 'POST', body: datos }); listaP.estado = 'activo'; listaP.pagina = 1; proyectos(); });
    const alcance = ['desarrollador', 'colaborador'].includes(ctx.rol) ? aviso('Ves los proyectos asignados a tus equipos y los que creaste.') : null;
    const ir = cambios => { Object.assign(listaP, cambios); proyectos(); };
    const busca = h('input', { type: 'search', name: 'q', value: listaP.q, maxlength: '80', placeholder: 'Buscar por nombre', 'aria-label': 'Buscar proyectos' });
    const filtros = h('form', { class: 'lvp-filtros', role: 'search', onsubmit: e => { e.preventDefault(); ir({ q: busca.value.trim(), pagina: 1 }); } },
      h('label', null, h('span', { class: 'lvp-sr' }, 'Estado'),
        h('select', { 'aria-label': 'Estado', onchange: e => ir({ estado: e.target.value, pagina: 1 }) },
          [['activo', 'Activos'], ['archivado', 'Archivados']].map(([v, t]) => h('option', { value: v, selected: listaP.estado === v }, t)))),
      h('label', null, h('span', { class: 'lvp-sr' }, 'Orden'),
        h('select', { 'aria-label': 'Ordenar', onchange: e => ir({ orden: e.target.value, pagina: 1 }) },
          [['reciente', 'Recientes'], ['nombre', 'Nombre'], ['creado', 'Fecha de creación']].map(([v, t]) => h('option', { value: v, selected: listaP.orden === v }, t)))),
      busca, h('button', { type: 'submit', class: 'lvp-btn' }, 'Buscar'));
    const paginador = paginas > 1 && h('nav', { class: 'lvp-paginas', 'aria-label': 'Páginas de proyectos' },
      h('button', { type: 'button', class: 'lvp-btn', disabled: pagina <= 1, onclick: () => ir({ pagina: pagina - 1 }) }, 'Anterior'),
      h('span', { 'aria-live': 'polite' }, `Página ${pagina} de ${paginas}`),
      h('button', { type: 'button', class: 'lvp-btn', disabled: pagina >= paginas, onclick: () => ir({ pagina: pagina + 1 }) }, 'Siguiente'));
    const titulo = `${listaP.estado === 'activo' ? 'Activos' : 'Archivados'} · ${nf.format(total)}${listaP.q ? ` que ${total === 1 ? 'coincide' : 'coinciden'} con «${listaP.q}»` : ''}`;
    pintar(...cabecera(), alcance,
      nuevo && tarjeta('Nuevo proyecto', nuevo),
      tarjeta(titulo, filtros,
        lista.length ? h('div', { class: 'lvp-proyectos', id: 'lvp-lista-proyectos' }, lista.map(p => fichaProyecto(p, porId, pubs, st)))
          : h('p', { class: 'lvp-tenue' }, listaP.q ? 'Ningún proyecto coincide con la búsqueda.' : listaP.estado === 'archivado' ? 'No hay proyectos archivados.' : nuevo ? 'Aún no hay proyectos. Crea uno para agrupar juegos, apps o videos y ver cómo rinden juntos.' : 'Aún no tienes proyectos visibles en este espacio.'),
        paginador));
  }

  function fichaProyecto(p, porId, pubs, st) {
    const recursos = p.recursos.map(id => porId.get(id)).filter(Boolean);
    const suma = k => recursos.reduce((s, x) => s + (x[k] || 0), 0);
    const cuerpo = h('div', { class: 'lvp-proyecto' + (p.estado === 'archivado' ? ' lvp-archivado' : '') },
      h('h3', null, p.nombre),
      p.descripcion && h('p', null, p.descripcion),
      h('div', { class: 'lvp-mini' },
        kpi('Publicaciones', nf.format(p.recursos.length)),
        st && kpi(`Vistas (${st.dias} d)`, nf.format(suma('vistas'))),
        st && kpi(`Descargas (${st.dias} d)`, nf.format(suma('descargas'))),
        st && st.ingresos && kpi(`Ingresos (${st.dias} d)`, usd.format(suma('gananciaUsd')))),
      recursos.length ? h('ul', { class: 'lvp-lista lvp-compacta' }, recursos.map(x => h('li', null, x.title || 'Sin título', x.totalDescargas != null && h('small', null, ` · ${nf.format(x.totalDescargas)} descargas`)))) : null,
      h('div', { class: 'lvp-acc' },
        escribe('proyectos.editar') && h('button', { type: 'button', class: 'lvp-btn', onclick: () => cuerpo.replaceWith(h('div', { class: 'lvp-proyecto' }, formProyecto(p, pubs, async datos => editar(p, datos), () => proyectos(), porId))) }, 'Editar'),
        escribe('proyectos.archivar') && accion(p.estado === 'activo' ? 'Archivar' : 'Restaurar', () => editar(p, { estado: p.estado === 'activo' ? 'archivado' : 'activo' }))));
    return cuerpo;
  }

  async function editar(p, datos) {
    const r = await api(W('/proyectos/' + encodeURIComponent(p.id)), { method: 'PATCH', body: { rev: p.rev, ...datos } });
    if (r.status === 409 && r.d.code === 'CONFLICTO') { await proyectos(); throw new Error('El proyecto cambió en otra pestaña o dispositivo. Te mostramos la versión actual.'); }
    if (!r.ok) throw new Error(LB().mensaje(r));
    proyectos();
  }

  function formProyecto(p, pubs, enviar, cancelar, porId) {
    const err = aviso('', 'error'); err.hidden = true;
    const elegidas = new Set(p ? p.recursos : []);
    // Hallazgo 05: la lista trae las 300 publicaciones más recientes; las vinculadas que no están en ella se muestran
    // igual (marcadas) para que guardar no las quite del proyecto.
    const listadas = new Set(pubs.map(x => x.id));
    pubs = [...(p ? p.recursos.filter(id => !listadas.has(id)).map(id => ({ id, title: (porId && porId.get(id) || {}).title || 'Publicación vinculada (no está entre las 300 más recientes)' })) : []), ...pubs];
    const f = h('form', { class: 'lvp-form' },
      h('label', null, 'Nombre', h('input', { name: 'nombre', required: true, maxlength: 80, value: p ? p.nombre : '' })),
      h('label', null, 'Descripción ', h('span', { class: 'lvp-tenue' }, '(opcional)'), h('textarea', { name: 'descripcion', maxlength: 500, rows: 2 })),
      pubs.length
        ? h('fieldset', { class: 'lvp-pubs' }, h('legend', null, 'Publicaciones del proyecto'),
            pubs.map(x => h('label', { class: 'lvp-check' }, h('input', { type: 'checkbox', name: 'recursos', value: x.id, checked: elegidas.has(x.id) }), x.title || 'Sin título')))
        : h('p', { class: 'lvp-tenue' }, 'Cuando el propietario publique juegos, apps o videos podrás agregarlos aquí.'),
      err,
      h('div', { class: 'lvp-acc' },
        cancelar && h('button', { type: 'button', class: 'lvp-btn', onclick: cancelar }, 'Cancelar'),
        h('button', { type: 'submit', class: 'lvp-btn lvp-pri' }, p ? 'Guardar cambios' : 'Crear proyecto')));
    f.descripcion.value = p ? p.descripcion : '';
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      const btn = f.querySelector('button[type=submit]');
      if (btn.disabled) return;
      btn.disabled = true; err.hidden = true;
      try { await enviar({ nombre: f.nombre.value, descripcion: f.descripcion.value, recursos: [...f.querySelectorAll('input[name=recursos]:checked')].map(i => i.value) }); }
      catch (e) { err.textContent = e.message; err.hidden = false; btn.disabled = false; }
    });
    return f;
  }

  // ── Analítica (datos del espacio; ingresos solo si tu rol los puede ver) ──
  async function analitica() {
    const vigente = turno();
    pintar(cargando('Cargando analítica…'));
    const r = await cargarStats(statsDias);
    if (!vigente()) return;
    // Un periodo elegido en otro espacio puede superar el plan de este: se vuelve al predeterminado
    if (!r.ok && r.d.code === 'PLAN' && statsDias) { statsDias = null; return analitica(); }
    if (!r.ok) return pintar(h('div', { class: 'lvp-cab' }, h('h2', null, 'Analítica')), tarjeta(null, aviso(LB().mensaje(r), 'error'), reintentar(analitica)));
    const st = r.d, t = st.totales;
    // Hallazgo 29: los periodos son los que ofrece el plan (hasta 365 días), no una lista fija
    const periodo = h('div', { class: 'lvp-seg', role: 'group', 'aria-label': 'Periodo' }, (st.opciones || [st.dias]).map(d =>
      h('button', { type: 'button', 'aria-pressed': String(d === st.dias), onclick: () => { statsDias = d; analitica(); } }, `${d} días`)));
    const max = Math.max(1, ...st.serie.map(x => x.d));
    const barras = h('div', { class: 'lvp-barras', role: 'img', 'aria-label': `Descargas por día en los últimos ${st.dias} días: ${nf.format(t.descargas)} en total` },
      st.serie.map(x => h('span', { style: `--h:${Math.round(x.d / max * 100)}%`, title: `${x.dia}: ${x.d} descargas · ${x.v} vistas` })));
    const filas = st.publicaciones.filter(x => x.vistas || x.descargas || x.gananciaUsd).slice(0, 50);
    const conversion = t.vistas ? `${Math.round(t.descargas / t.vistas * 1000) / 10} %` : ND;
    pintar(...cabecera(),
      h('div', { class: 'lvp-cab' }, h('h2', null, 'Analítica'), periodo),
      h('div', { class: 'lvp-kpis' },
        kpi('Vistas', nf.format(t.vistas)), kpi('Descargas', nf.format(t.descargas)), kpi('Conversión', conversion),
        st.ingresos && kpi('Ingresos', usd.format(t.gananciaUsd), 'publicidad verificada')),
      tarjeta('Descargas por día', t.descargas ? barras : h('p', { class: 'lvp-tenue' }, 'Sin descargas en este periodo.')),
      tarjeta('Por publicación', filas.length
        ? h('div', { class: 'lvp-tabla-envoltura' }, h('table', { class: 'lvp-tabla' },
            h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Publicación'), h('th', { scope: 'col' }, 'Vistas'), h('th', { scope: 'col' }, 'Descargas'), st.ingresos && h('th', { scope: 'col' }, 'Ingresos'))),
            h('tbody', null, filas.map(x => h('tr', null, h('th', { scope: 'row' }, x.title || 'Sin título'), h('td', null, nf.format(x.vistas)), h('td', null, nf.format(x.descargas)), st.ingresos && h('td', null, usd.format(x.gananciaUsd)))))))
        : h('p', { class: 'lvp-tenue' }, 'Sin actividad en este periodo.')));
  }

  // ── Equipo: miembros, invitaciones, equipos y roles ──
  /** Hallazgo 19: todos los proyectos activos, de 100 en 100 (el máximo por petición). */
  async function todosLosProyectos() {
    const vistos = new Map();
    for (let pagina = 1; ; pagina++) {
      const r = await api(W(`/proyectos?estado=activo&orden=nombre&limite=100&pagina=${pagina}`));
      if (!r.ok) return r;
      for (const p of r.d.proyectos) vistos.set(p.id, p);
      if (pagina >= (r.d.paginas || 1)) return { ok: true, d: { proyectos: [...vistos.values()] } };
    }
  }
  async function equipo() {
    const vigente = turno();
    pintar(cargando('Cargando el equipo…'));
    const [rm, re, rp] = await Promise.all([api(W('/miembros')), api(W('/equipos')), puede('equipos.gestionar') ? todosLosProyectos() : null]);
    if (!vigente()) return;
    if (!rm.ok || !re.ok) return pintar(tarjeta('Equipo', aviso(LB().mensaje(rm.ok ? re : rm), 'error'), reintentar(equipo)));
    const miembros = rm.d.miembros, activos = miembros.filter(m => m.estado === 'activo' && m.id !== 'propietario');
    const gestiona = escribe('miembros.gestionar');
    const nivel = id => ['lector', 'analista', 'colaborador', 'desarrollador', 'admin', 'propietario'].indexOf(id);
    const sobre = rol => ctx.rol === 'propietario' || nivel(rol) < nivel(ctx.rol);
    const asignables = ctx.roles.filter(r => r.id !== 'propietario' && sobre(r.id));

    const fila = m => {
      const editable = gestiona && m.id !== 'propietario' && sobre(m.rol) && m.usuario !== ctx.usuario;   // tu propio rol no se cambia (el servidor también lo impide)
      const rolSel = editable && m.estado === 'activo'
        ? h('select', { 'aria-label': `Rol de @${m.usuario}`, class: 'lvp-rol', onchange: async ev => {
            const s = ev.target; s.disabled = true;
            const r = await api(W('/miembros/' + m.id), { method: 'PATCH', body: { rol: s.value, rev: m.rev } });
            s.disabled = false;
            if (!r.ok) { s.after(aviso(LB().mensaje(r), 'error')); s.value = m.rol; return; }
            equipo();
          } }, asignables.map(r => h('option', { value: r.id, selected: r.id === m.rol }, r.nombre)))
        : h('span', { class: 'lvp-chip' }, rolNombre(m.rol));
      return h('li', { 'data-miembro': m.usuario || '' },
        h('b', null, m.usuario ? '@' + m.usuario : 'Cuenta eliminada'), ' ', rolSel,
        m.estado === 'invitado' && h('span', { class: 'lvp-chip' }, 'Invitación pendiente'),
        h('small', null, m.estado === 'invitado' ? `Invitado por @${m.invitadoPor || '—'} · vence el ${fecha(m.expira)}` : `Desde el ${fecha(m.desde)}`),
        editable && h('div', { class: 'lvp-acc' }, accion(m.estado === 'invitado' ? 'Cancelar invitación' : 'Quitar acceso',
          async () => { await pedir(W('/miembros/' + m.id), { method: 'DELETE' }); equipo(); },
          { clase: 'lvp-btn lvp-peligro', confirmar: m.estado === 'invitado' ? `¿Cancelar la invitación de @${m.usuario}?` : `¿Quitar el acceso de @${m.usuario} a este espacio? Lo pierde de inmediato.` })));
    };

    let invitar = null;
    if (gestiona) {
      const err = aviso('', 'error'); err.hidden = true;
      const ok = aviso('', 'ok'); ok.hidden = true;
      invitar = h('form', { class: 'lvp-form lvp-fila' },
        h('label', null, 'Nombre de usuario', h('input', { name: 'usuario', required: true, maxlength: 40, autocomplete: 'off', placeholder: '@usuario', autocapitalize: 'none', spellcheck: 'false' })),
        h('label', null, 'Rol', h('select', { name: 'rol' }, asignables.map(r => h('option', { value: r.id, selected: r.id === 'colaborador' }, r.nombre)))),
        err, ok,
        h('div', { class: 'lvp-acc' }, h('button', { type: 'submit', class: 'lvp-btn lvp-pri' }, 'Enviar invitación')));
      invitar.addEventListener('submit', async ev => {
        ev.preventDefault();
        const b = invitar.querySelector('button[type=submit]'); if (b.disabled) return;
        b.disabled = true; err.hidden = true; ok.hidden = true;
        const r = await api(W('/miembros'), { method: 'POST', body: { usuario: invitar.usuario.value, rol: invitar.rol.value } });
        b.disabled = false;
        if (!r.ok) { err.textContent = LB().mensaje(r); err.hidden = false; return; }
        equipo();
      });
    }

    const equipos = re.d.equipos, proyectosWs = rp && rp.ok ? rp.d.proyectos : [];
    pintar(...cabecera(),
      tarjeta('Miembros', h('p', { class: 'lvp-tenue' }, 'Cada persona usa su propia cuenta de Lurveta. Los permisos se comprueban en cada acción.'),
        h('ul', { class: 'lvp-lista', id: 'lvp-miembros' }, miembros.map(fila))),
      invitar && tarjeta('Invitar a una persona', h('p', { class: 'lvp-tenue' }, 'La persona recibe un aviso en Lurveta y decide si acepta. La invitación vence en 7 días.'), invitar),
      tarjeta('Equipos', equipos.length ? h('div', { class: 'lvp-proyectos' }, equipos.map(e => fichaEquipo(e, activos, proyectosWs))) : h('p', { class: 'lvp-tenue' }, 'Aún no hay equipos. Un equipo agrupa personas y les da acceso a los proyectos asignados.'),
        escribe('equipos.gestionar') && formEquipo(null, activos, proyectosWs)),
      tarjeta('Roles y permisos', matriz()));
  }

  function fichaEquipo(e, activos, proyectosWs) {
    const c = h('div', { class: 'lvp-proyecto', 'data-equipo': e.nombre },
      h('h3', null, e.nombre), e.descripcion && h('p', null, e.descripcion),
      h('p', null, h('b', null, 'Personas: '), e.miembros.length ? e.miembros.map(m => '@' + (m.usuario || '—')).join(', ') : 'ninguna'),
      h('p', null, h('b', null, 'Proyectos: '), e.proyectos.length ? e.proyectos.map(p => p.nombre).join(', ') : 'ninguno'),
      escribe('equipos.gestionar') && h('div', { class: 'lvp-acc' },
        h('button', { type: 'button', class: 'lvp-btn', onclick: () => c.replaceWith(h('div', { class: 'lvp-proyecto' }, formEquipo(e, activos, proyectosWs))) }, 'Editar'),
        accion('Eliminar', async () => { await pedir(W('/equipos/' + e.id), { method: 'DELETE' }); equipo(); }, { clase: 'lvp-btn lvp-peligro', confirmar: `¿Eliminar el equipo «${e.nombre}»? Sus personas pierden el acceso que les daba.` })));
    return c;
  }

  function formEquipo(e, activos, proyectosWs) {
    const err = aviso('', 'error'); err.hidden = true;
    const enM = new Set(e ? e.miembros.map(m => m.id) : []), enP = new Set(e ? e.proyectos.map(p => p.id) : []);
    // Los ya asignados se muestran siempre (p. ej. archivados, que no se listan): guardar no debe quitarlos
    const vistos = new Set(proyectosWs.map(p => p.id));
    proyectosWs = [...(e ? e.proyectos.filter(p => !vistos.has(p.id)) : []), ...proyectosWs];
    const f = h('form', { class: 'lvp-form' },
      !e && h('h3', null, 'Nuevo equipo'),
      h('label', null, 'Nombre', h('input', { name: 'nombre', required: true, maxlength: 60, value: e ? e.nombre : '' })),
      h('label', null, 'Descripción ', h('span', { class: 'lvp-tenue' }, '(opcional)'), h('input', { name: 'descripcion', maxlength: 280, value: e ? e.descripcion : '' })),
      h('fieldset', { class: 'lvp-pubs' }, h('legend', null, 'Personas'),
        activos.length ? activos.map(m => h('label', { class: 'lvp-check' }, h('input', { type: 'checkbox', name: 'miembros', value: m.id, checked: enM.has(m.id) }), '@' + m.usuario))
          : h('p', { class: 'lvp-tenue' }, 'Aún no hay miembros activos.')),
      h('fieldset', { class: 'lvp-pubs' }, h('legend', null, 'Proyectos asignados'),
        proyectosWs.length ? proyectosWs.map(p => h('label', { class: 'lvp-check' }, h('input', { type: 'checkbox', name: 'proyectos', value: p.id, checked: enP.has(p.id) }), p.nombre)) : h('p', { class: 'lvp-tenue' }, 'Aún no hay proyectos.')),
      err,
      h('div', { class: 'lvp-acc' }, e && h('button', { type: 'button', class: 'lvp-btn', onclick: () => equipo() }, 'Cancelar'), h('button', { type: 'submit', class: 'lvp-btn lvp-pri' }, e ? 'Guardar equipo' : 'Crear equipo')));
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      const b = f.querySelector('button[type=submit]'); if (b.disabled) return;
      b.disabled = true; err.hidden = true;
      const marcados = n => [...f.querySelectorAll(`input[name=${n}]:checked`)].map(i => i.value);
      const body = { nombre: f.nombre.value, descripcion: f.descripcion.value, miembros: marcados('miembros'), proyectos: marcados('proyectos'), ...(e ? { rev: e.rev } : {}) };
      const r = await api(e ? W('/equipos/' + e.id) : W('/equipos'), { method: e ? 'PATCH' : 'POST', body });
      b.disabled = false;
      if (!r.ok) { err.textContent = r.status === 409 && r.d.code === 'CONFLICTO' ? 'El equipo cambió en otra pestaña. Vuelve a abrirlo.' : LB().mensaje(r); err.hidden = false; return; }
      equipo();
    });
    return f;
  }

  /** Matriz real de permisos (la misma que aplica el servidor). */
  function matriz() {
    const roles = ctx.roles;
    return h('div', { class: 'lvp-tabla-envoltura' }, h('table', { class: 'lvp-tabla lvp-matriz' },
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Permiso'), roles.map(r => h('th', { scope: 'col', title: r.descripcion }, r.nombre)))),
      h('tbody', null, ctx.matriz.map(p => h('tr', null, h('th', { scope: 'row' }, p.nombre),
        roles.map(r => h('td', { 'aria-label': p.roles.includes(r.id) ? 'Sí' : 'No' }, p.roles.includes(r.id) ? '✓' : '—')))))));
  }

  // ── Plan, consumo y facturación ──
  // Los planes de pago se cobran con el checkout común de Lurveta (upgames-pagos.js → Mercado Pago), cargado al usarse
  let pagosJs = null;
  const cargarPagos = () => window.UGPagos ? Promise.resolve() : (pagosJs = pagosJs || new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = '/public/upgames-pagos.js?v=20261209b'; s.onload = ok; s.onerror = () => { pagosJs = null; ko(new Error('No se pudo cargar el pago. Revisa tu conexión.')); };
    document.head.appendChild(s);
  }));
  /** Abre el checkout del plan `p` en `caja`; al aprobarse, el plan ya está activo en el servidor y se repinta. */
  async function pagarPlan(p, caja) {
    await cargarPagos();
    caja.hidden = false;
    caja.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    window.UGPagos.pagar(caja, { producto: `business:${wsId}:${p.id}`, alExito: () => setTimeout(plan, 1200) });
  }
  async function plan() {
    const vigente = turno();
    pintar(cargando('Cargando el plan…'));
    const [rp, rf] = await Promise.all([api(W('/plan')), api(W('/facturacion'))]);
    if (!vigente()) return;
    if (!rp.ok) return pintar(tarjeta('Plan', aviso(LB().mensaje(rp), 'error'), reintentar(plan)));
    const { capacidades: c, planes, funciones } = rp.d, s = c.suscripcion;
    const gestiona = escribe('plan.gestionar');
    const pagado = s && s.origen === 'proveedor';
    const actual = planes.find(p => p.id === c.plan.id);
    const pagable = p => p.precio && p.precio.moneda === 'USD' && rp.d.cobros && gestiona && !(s && s.origen === 'admin');
    const caja = h('section', { class: 'lvp-card lvp-pago', hidden: true, 'aria-label': 'Pago del plan' });
    const si = (ok, texto) => h('li', { class: ok ? 'lvp-si' : 'lvp-no' }, h('span', { 'aria-hidden': 'true' }, ok ? '✓' : '—'), h('span', { class: 'lvp-sr' }, ok ? 'Incluye: ' : 'No incluye: '), texto);
    // Cada plan con lo mismo en el mismo orden, para comparar de un vistazo (precios del catálogo del servidor)
    const fichaPlan = p => { const mio = p.id === c.plan.id; return h('div', { class: 'lvp-plan' + (mio ? ' lvp-plan-mio' : ''), 'data-plan': p.id },
      h('h3', null, p.nombre, mio && h('span', { class: 'lvp-chip lvp-ok' }, 'Tu plan')), h('p', { class: 'lvp-plan-precio' }, precioTxt(p)), p.descripcion && h('p', { class: 'lvp-tenue' }, p.descripcion),
      h('ul', { class: 'lvp-incluye' }, si(true, `${nf.format(p.limites.proyectos)} proyectos`), si(true, `${nf.format(p.limites.miembros)} miembros`), si(true, `${nf.format(p.limites.equipos)} equipos`), si(true, `Analítica de hasta ${p.limites.analiticaDias} días`),
        Object.entries(funciones).filter(([k]) => k !== 'shieldCloud').map(([k, n]) => si(p.funciones[k], n)), si(false, 'Shield Cloud (próximamente)')),
      mio ? null
        : p.precio && !rp.d.cobros ? h('p', { class: 'lvp-tenue' }, 'Los planes de pago aún no están disponibles. No se cobra nada.')
        : p.precio ? pagable(p) && h('div', { class: 'lvp-acc' }, accion('Pagar con tarjeta', () => pagarPlan(p, caja), { clase: 'lvp-btn lvp-pri' }))
        : pagado ? h('p', { class: 'lvp-tenue' }, 'Disponible cuando termine tu periodo pagado.')
        : gestiona && !(s && s.origen === 'admin') && h('div', { class: 'lvp-acc' }, accion(p.id === 'base' ? 'Volver al plan base' : 'Cambiar a este plan', async () => { await pedir(W('/plan/suscribir'), { method: 'POST', body: { planId: p.id } }); plan(); }, { clase: 'lvp-btn lvp-pri' }))); };
    pintar(...cabecera(),
      h('div', { class: 'lvp-dos' },
        tarjeta('Tu plan', h('p', { class: 'lvp-plan-linea' }, h('b', null, c.plan.nombre), ' ', h('span', { class: 'lvp-chip' }, s && s.origen === 'admin' ? 'Asignado por Lurveta' : pagado ? 'Plan de pago' : s ? 'Suscripción' : 'Base')),
          h('p', { class: 'lvp-plan-precio' }, precioTxt(actual)),
          h('p', { class: 'lvp-tenue' }, vigenciaTxt(s)),
          pagado && actual && pagable(actual) && h('div', { class: 'lvp-acc' }, accion('Sumar un periodo', () => pagarPlan(actual, caja), { clase: 'lvp-btn lvp-pri' })),
          gestiona && s && s.origen !== 'admin' && !pagado && h('div', { class: 'lvp-acc' },
            s.estado === 'activa' && accion('Cancelar renovación', async () => { await pedir(W('/plan/cancelar'), { method: 'POST' }); plan(); }, { confirmar: s.fin ? 'El plan seguirá hasta el fin del periodo y luego volverás al plan base.' : 'Volverás al plan base ahora.' }),
            s.estado === 'cancelada' && accion('Reanudar', async () => { await pedir(W('/plan/reanudar'), { method: 'POST' }); plan(); }, { clase: 'lvp-btn lvp-pri' })),
          h('h3', null, 'Incluido ahora'),
          h('ul', { class: 'lvp-lista lvp-compacta' }, Object.entries(funciones).map(([k, n]) => h('li', null, h('b', null, n), ' ',
            h('span', { class: 'lvp-chip' }, c.funciones[k] ? 'Incluida' : k === 'shieldCloud' ? 'No disponible' : 'No incluida'))))),
        tarjeta('Consumo', h('p', { class: 'lvp-tenue' }, 'Lo que usas frente a lo que permite tu plan.'), barraUso('Proyectos', c.uso.proyectos, c.limites.proyectos), barraUso('Miembros e invitaciones', c.uso.miembros, c.limites.miembros), barraUso('Equipos', c.uso.equipos, c.limites.equipos),
          h('p', { class: 'lvp-tenue' }, `Analítica de hasta ${c.limites.analiticaDias} días.`))),
      tarjeta('Comparar planes', h('p', { class: 'lvp-tenue' }, planes.length > 1 ? 'Los precios son los del catálogo vigente. Verás el total antes de pagar.' : 'Por ahora este es el único plan disponible.'),
        planes.length > 1 && h('div', { class: 'lvp-planes' }, planes.map(fichaPlan))),
      caja,
      tarjeta('Historial de pagos', rf.ok && rf.d.movimientos.length
        ? h('div', { class: 'lvp-tabla-envoltura' }, h('table', { class: 'lvp-tabla' },
            h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Fecha'), h('th', { scope: 'col' }, 'Movimiento'), h('th', { scope: 'col' }, 'Plan'), h('th', { scope: 'col' }, 'Importe'))),
            h('tbody', { id: 'lvp-movimientos' }, filasMov(rf.d.movimientos))), masMov(rf.d.movimientos))
        : h('p', { class: 'lvp-tenue' }, rf.ok ? 'Sin movimientos. No se ha cobrado nada.' : LB().mensaje(rf))),
      tarjeta('Forma de pago y renovaciones', h('p', null, rp.d.cobros ? 'Los planes de pago se cobran con tarjeta (Mercado Pago) por periodos, sin renovación automática: tú decides cuándo sumar otro periodo. Tu saldo, tus UpCoins y tu Premium no cambian.'
          : 'Los cobros Business están desactivados hasta que se aprueben las condiciones comerciales. Tu saldo, tus UpCoins, tu Premium y Academy no cambian.')));
  }

  const filasMov = ms => ms.map(m => h('tr', null, h('th', { scope: 'row' }, fecha(m.fecha)), h('td', null, MOVIMIENTOS[m.tipo] || m.tipo), h('td', null, m.plan), h('td', null, m.importe ? usd.format(m.importe) : 'Sin cobro')));
  /** Hallazgo 27: la facturación llega por páginas de 50 con cursor «fecha|id». */
  function masMov(ms) {
    if (ms.length < 50) return null;
    const v = vista;
    const b = accion('Ver más movimientos', async () => {
      const ult = ms[ms.length - 1];
      const d = await pedir(W('/facturacion?antes=' + encodeURIComponent(`${ult.fecha}|${ult.id}`)));
      const tb = main.querySelector('#lvp-movimientos'); if (!tb || v !== vista) return;
      tb.append(...filasMov(d.movimientos));
      b.replaceWith(masMov(d.movimientos) || '');
    });
    return b;
  }

  // ── Actividad ──
  async function actividad(antes) {
    const v = vista, vigente = antes ? () => v === vista : turno();   // «Ver más» vale mientras siga esta vista
    if (!antes) pintar(cargando('Cargando la actividad…'));
    const r = await api(W('/actividad' + (antes ? '?antes=' + encodeURIComponent(antes) : '')));
    if (!vigente()) return;
    if (!r.ok) return pintar(tarjeta('Actividad', aviso(LB().mensaje(r), 'error'), reintentar(() => actividad())));
    const items = r.d.actividad.map(itemActividad);
    // Hallazgo 28: cursor «fecha|id»; con la fecha sola se perdían entradas del mismo instante
    const ult = r.d.actividad[49];
    const mas = r.d.actividad.length === 50 && accion('Ver más', async () => { mas.remove(); await actividad(`${ult.fecha}|${ult.id}`); });
    if (antes) { const ul = main.querySelector('#lvp-actividad'); if (ul) { ul.append(...items); if (mas) ul.after(mas); } return; }
    pintar(...cabecera(), tarjeta(null, items.length ? h('ul', { class: 'lvp-lista', id: 'lvp-actividad' }, items) : h('p', { class: 'lvp-tenue' }, 'Aún no hay actividad registrada.'), mas));
  }

  // ── Espacio: datos, transferencia, pausa, eliminación o salida ──
  function transferenciaPendiente() {
    const t = ctx && ctx.transferencia;
    if (!t || t.paraMi) return null;
    return tarjeta('Transferencia de propiedad pendiente', h('p', null, `Propusiste transferir este espacio a @${t.a}. Vence el ${fecha(t.expira)}.`),
      h('div', { class: 'lvp-acc' }, accion('Cancelar transferencia', async () => { await pedir(W('/transferencia'), { method: 'DELETE' }); await cargarCtx(); })));
  }

  async function espacio() {
    const vigente = turno();
    const ws = ctx.workspace, propietario = ctx.rol === 'propietario';
    const bloques = [];
    if (escribe('espacio.editar')) {
      const err = aviso('', 'error'); err.hidden = true;
      const okMsg = aviso('Cambios guardados.', 'ok'); okMsg.hidden = true;
      const f = h('form', { class: 'lvp-form' },
        h('label', null, 'Nombre del espacio', h('input', { name: 'nombre', required: true, maxlength: 60, value: ws.nombre, autocomplete: 'organization' })),
        h('label', null, 'Actividad', h('select', { name: 'actividad' }, Object.entries(ACTIVIDADES).map(([v, t]) => h('option', { value: v, selected: v === ws.actividad }, t)))),
        h('label', null, 'Descripción profesional ', h('span', { class: 'lvp-tenue' }, '(opcional)'), h('textarea', { name: 'descripcion', maxlength: 280, rows: 3 })),
        h('label', null, 'Sitio web ', h('span', { class: 'lvp-tenue' }, '(opcional, https://)'), h('input', { name: 'sitioWeb', type: 'url', maxlength: 200, value: ws.perfil.sitioWeb, placeholder: 'https://', inputmode: 'url' })),
        err, okMsg,
        h('div', { class: 'lvp-acc' }, h('button', { type: 'submit', class: 'lvp-btn lvp-pri' }, 'Guardar')));
      f.descripcion.value = ws.perfil.descripcion;
      f.addEventListener('submit', async ev => {
        ev.preventDefault();
        const btn = f.querySelector('button[type=submit]'); if (btn.disabled) return;
        btn.disabled = true; err.hidden = true; okMsg.hidden = true;
        const r = await api(W(), { method: 'PATCH', body: { rev: ctx.workspace.rev, nombre: f.nombre.value, actividad: f.actividad.value, perfil: { descripcion: f.descripcion.value, sitioWeb: f.sitioWeb.value } } });
        btn.disabled = false;
        if (r.status === 409 && r.d.actual) {   // otra pestaña guardó antes: se muestra lo vigente
          ctx.workspace = r.d.actual; await espacio();
          const e = main.querySelector('.lvp-aviso.lvp-error'); if (e) { e.textContent = r.d.error; e.hidden = false; }
          return;
        }
        if (!r.ok) { err.textContent = LB().mensaje(r); err.hidden = false; return; }
        ctx.workspace = r.d.workspace;
        document.getElementById('lvp-ws-nombre').textContent = `${ctx.workspace.nombre} · ${rolNombre(ctx.rol)}`;
        LB().releer({ difundir: true });   // el nombre también aparece en el selector y en otras pestañas
        okMsg.hidden = false;
      });
      bloques.push(tarjeta('Datos del espacio', f));
    } else {
      bloques.push(tarjeta('Datos del espacio', h('p', null, h('b', null, ws.nombre)), ws.perfil.descripcion && h('p', null, ws.perfil.descripcion),
        ws.perfil.sitioWeb && h('p', null, h('a', { href: ws.perfil.sitioWeb, rel: 'noopener noreferrer nofollow', target: '_blank' }, ws.perfil.sitioWeb)),
        h('p', { class: 'lvp-tenue' }, `Tu rol: ${rolNombre(ctx.rol)}.`)));
    }

    if (escribe('propiedad.transferir') && !ctx.transferencia) {
      const rm = await api(W('/miembros'));
      if (!vigente()) return;
      const candidatos = rm.ok ? rm.d.miembros.filter(m => m.estado === 'activo' && m.id !== 'propietario') : [];
      if (candidatos.length) {
        const err = aviso('', 'error'); err.hidden = true;
        const ft = h('form', { class: 'lvp-form' },
          h('p', null, 'La persona elegida recibe un aviso y debe aceptar. Al aceptar pasa a ser la propietaria (plan incluido) y tú quedas como administrador. Escribe ', h('b', null, ws.nombre), ' para confirmar.'),
          h('label', null, 'Nuevo propietario', h('select', { name: 'a' }, candidatos.map(m => h('option', { value: m.id }, '@' + m.usuario)))),
          h('label', null, 'Nombre del espacio', h('input', { name: 'confirmar', autocomplete: 'off' })), err,
          h('div', { class: 'lvp-acc' }, h('button', { type: 'submit', class: 'lvp-btn' }, 'Proponer transferencia')));
        ft.addEventListener('submit', async ev => {
          ev.preventDefault();
          const b = ft.querySelector('button[type=submit]'); if (b.disabled) return; b.disabled = true; err.hidden = true;
          const r = await api(W('/transferencia'), { method: 'POST', body: { a: ft.a.value, confirmar: ft.confirmar.value } });
          b.disabled = false;
          if (!r.ok) { err.textContent = LB().mensaje(r); err.hidden = false; return; }
          await cargarCtx();
        });
        bloques.push(tarjeta('Transferir la propiedad', ft));
      }
    }

    if (propietario) {
      const confirmar = h('input', { name: 'confirmar', autocomplete: 'off', 'aria-describedby': 'lvp-borrar-ayuda' });
      const errB = aviso('', 'error'); errB.hidden = true;
      const borrar = h('form', { class: 'lvp-form' },
        h('p', { id: 'lvp-borrar-ayuda' }, 'Se eliminan el espacio, sus proyectos, equipos, miembros y su historial. Tus publicaciones, tu saldo, tus UpCoins y tu plan no cambian. Escribe ', h('b', null, ws.nombre), ' para confirmar.'),
        h('label', null, 'Nombre del espacio', confirmar), errB,
        h('div', { class: 'lvp-acc' }, h('button', { type: 'submit', class: 'lvp-btn lvp-peligro' }, 'Eliminar espacio')));
      borrar.addEventListener('submit', async ev => {
        ev.preventDefault();
        const btn = borrar.querySelector('button'); if (btn.disabled) return; btn.disabled = true;
        const r = await api('/business/me/workspace', { method: 'DELETE', body: { confirmar: confirmar.value } });
        btn.disabled = false;
        if (!r.ok) { errB.textContent = LB().mensaje(r); errB.hidden = false; return; }
        try { sessionStorage.removeItem('lvp_ws'); } catch (_) {}
        wsId = null; LB().aplicar(r.d);
      });
      if (ws.estado === 'activo') bloques.push(tarjeta('Pausar Business', h('p', null, 'Vuelves a la experiencia Personal y el espacio queda en solo lectura para tu equipo. Puedes retomarlo cuando quieras.'),
        accion('Pausar espacio', async () => { LB().aplicar(await pedir('/business/me/workspace/desactivar', { method: 'POST', body: { rev: estado.rev } })); })));
      bloques.push(tarjeta('Eliminar espacio', borrar));
    } else {
      bloques.push(tarjeta('Salir del espacio', h('p', null, 'Pierdes el acceso a este espacio y a sus proyectos. Tu cuenta no cambia.'),
        accion('Salir del espacio', async () => {
          const d = await pedir(W('/salir'), { method: 'POST' });
          try { sessionStorage.removeItem('lvp_ws'); } catch (_) {}
          wsId = null; LB().aplicar(d);
        }, { clase: 'lvp-btn lvp-peligro', confirmar: `¿Salir de «${ws.nombre}»?` })));
    }
    if (vigente()) pintar(...cabecera(), ...bloques);
  }

  // ── Shield Cloud: presentación del servicio futuro (sin motor, sin precios, sin puntuaciones) ──
  // Todo lo que se anuncia va marcado «En desarrollo»: SHIELD_CLOUD_OPERATIVO es false en el servidor.
  const SHIELD = [
    ['Protección de aplicaciones y proyectos', 'Registra tus proyectos y aplica políticas de seguridad a cada uno.'],
    ['Análisis de seguridad de código', 'Revisión del código de tus proyectos en busca de fallos de seguridad.'],
    ['Detección de vulnerabilidades', 'Avisos cuando aparezca un problema conocido en tu proyecto.'],
    ['Integración con repositorios', 'Conecta tu repositorio para analizar cada cambio.'],
    ['Monitorización de seguridad', 'Eventos y alertas de tus proyectos protegidos.'],
    ['Informes técnicos', 'Resultados detallados para tu equipo.'],
    ['Gestión de proyectos protegidos', 'Credenciales y permisos por proyecto, con los roles de tu espacio.'],
    ['Servicios mediante API', 'Acceso programático para integrarlo en tus herramientas.'],
    ['Actualizaciones de seguridad', 'Mejoras continuas del servicio sin cambios de tu parte.'],
  ];
  function shieldCloud() {
    turno();
    pintar(...cabecera(), enlace('servicios', '‹ Todos los servicios', 'lvp-btn lvp-chico lvp-atras'),
      h('section', { class: 'lvp-card lvp-shield lvp-shield-grande' }, ico('shield'),
        h('div', null, h('h1', null, 'Lurveta Shield Cloud ', h('span', { class: 'lvp-chip lvp-pronto' }, 'Próximamente')),
          h('p', null, 'Seguridad para las aplicaciones y proyectos que construyes, gestionada desde tu espacio Business.'),
          h('p', { class: 'lvp-tenue' }, 'No disponible todavía. Todavía no protege ningún proyecto, no tiene precio definido y no se cobra nada.'))),
      tarjeta('Qué podrás hacer', h('p', { class: 'lvp-tenue' }, 'Estas funciones están en desarrollo; ninguna está activa hoy.'),
        h('div', { class: 'lvp-funciones' }, SHIELD.map(([t, d]) => h('div', { class: 'lvp-funcion' }, h('b', null, t), h('span', { class: 'lvp-chip lvp-pronto' }, 'En desarrollo'), h('p', null, d))))),
      h('div', { class: 'lvp-dos' },
        tarjeta('Shield Core', h('p', null, h('span', { class: 'lvp-chip lvp-ok' }, 'En uso dentro de Lurveta')),
          h('p', null, 'Es la seguridad interna de Lurveta: protege tu cuenta y la plataforma (sesiones, cifrado, permisos y auditoría). No se contrata ni se configura: ya trabaja por ti.')),
        tarjeta('Shield Cloud', h('p', null, h('span', { class: 'lvp-chip lvp-pronto' }, 'Servicio futuro')),
          h('p', null, 'Será un servicio para proteger tus propias aplicaciones. Funcionará aparte de Lurveta, con infraestructura y datos aislados por cliente.'))),
      h('div', { class: 'lvp-dos' },
        tarjeta('Qué falta para abrirlo', h('ul', { class: 'lvp-vinetas' },
          h('li', null, 'Sesiones web en cookies HttpOnly y gestión de claves (KMS) en Lurveta.'),
          h('li', null, 'Infraestructura y base de datos aisladas de Lurveta, con credenciales por proyecto.'),
          h('li', null, 'Pruebas de aislamiento entre clientes y revisión de seguridad independiente.'),
          h('li', null, 'Términos, privacidad y acuerdo de tratamiento de datos aprobados.'))),
        tarjeta('Precio y cómo prepararte', h('p', null, 'Aún no hay precios ni planes de Shield Cloud. Cuando existan aparecerán en Planes y facturación antes de cualquier cobro.'),
          h('p', null, 'Shield Cloud usará los proyectos y roles de tu espacio: tenerlos al día es la mejor preparación.'),
          h('div', { class: 'lvp-acc' }, enlace('proyectos', 'Organizar mis proyectos', 'lvp-btn lvp-pri')))));
  }

  // ── Arranque ──
  // Hallazgo 31: cualquier error al volver a Personal se muestra (antes solo se atendía el 409)
  document.getElementById('lvp-cambiar').addEventListener('click', async ev => {
    const b = ev.currentTarget;
    if (b.disabled) return;
    b.disabled = true;
    const previo = document.getElementById('lvp-cambiar-error'); if (previo) previo.remove();
    const r = await LB().api('/business/me/experience', { method: 'PATCH', body: { modo: 'personal', rev: estado && estado.rev } });
    b.disabled = false;
    if (r.obsoleta) return;
    if (r.ok) { LB().aplicar(r.d); location.href = '/public/biblioteca.html'; return; }
    if (r.status === 409 && r.d.actual) LB().aplicar(r.d.actual);
    const e = aviso(r.status === 409 && r.d.actual ? 'Tu cuenta cambió en otra pestaña o dispositivo. Revisa el estado actual y vuelve a intentarlo.' : LB().mensaje(r), 'error');
    e.id = 'lvp-cambiar-error';
    main.prepend(e);
  });

  async function iniciar() {
    const s = (location.hash || '').slice(1);
    if (existe(s)) seccion = s;
    let token = null; try { token = localStorage.getItem('token'); } catch (_) {}
    if (!token) return sinSesion();
    const r = await api('/business/me');
    if (r.status === 404 && r.d.code === 'NO_DISPONIBLE') return noDisponible();
    if (r.status === 401) return sinSesion();
    if (!r.ok || !('modo' in r.d)) return pintar(tarjeta('No pudimos cargar tu panel', aviso(LB().mensaje(r), 'error'), reintentar(iniciar)));
    // null: se cerró la sesión o cambió la cuenta en otra pestaña → nada del espacio anterior queda en pantalla
    LB().alCambiar(e => { if (e) return alEstado(e); invalidar(); ctx = null; wsId = null; firma = ''; let t = null; try { t = localStorage.getItem('token'); } catch (_) {} if (t) location.reload(); else sinSesion(); });
    LB().aplicar(r.d);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
