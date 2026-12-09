/* ═══════════════════════════════════════════════════════════════
   Lurveta Business · Panel (public/business.html)
   Solo datos reales del servidor (rutas/business.js):
     /business/me · /business/invitaciones · /business/ws/:ws/(resumen|proyectos|analitica|miembros|equipos|
     actividad|plan|facturacion|publicaciones|transferencia)
   Las pestañas y acciones visibles salen de los permisos que devuelve el servidor para tu rol; el servidor
   los vuelve a validar en cada petición (la interfaz no es un control de seguridad).
   Lo que aún no existe se muestra como «No disponible», nunca con cifras de relleno.
   Los textos del usuario se pintan con textContent (nunca innerHTML).
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const LB = () => window.LurvetaBusiness;
  const main = document.getElementById('lvp-main');
  const tabs = document.getElementById('lvp-tabs');
  const sel = document.getElementById('lvp-ws-sel');
  const nf = new Intl.NumberFormat('es');
  const usd = new Intl.NumberFormat('es', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
  const fecha = d => d ? new Date(d).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
  const fechaHora = d => d ? new Date(d).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
  const ACTIVIDADES = { '': 'Prefiero no decirlo', creador: 'Creador', desarrollador: 'Desarrollador', startup: 'Startup', empresa: 'Empresa' };
  const SECCIONES = [['resumen', 'Resumen'], ['proyectos', 'Proyectos'], ['analitica', 'Analítica', 'analitica.ver'], ['equipo', 'Equipo', 'miembros.ver'],
    ['plan', 'Plan', 'plan.ver'], ['actividad', 'Actividad', 'actividad.ver'], ['espacio', 'Espacio'], ['seguridad', 'Seguridad']];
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
    tabs.hidden = true; sel.hidden = true; sel.replaceChildren();
    document.getElementById('lvp-ws-nombre').textContent = ''; document.getElementById('lvp-cambiar').hidden = true;
    pintar(tarjeta('Inicia sesión para usar Lurveta Business', h('p', null, 'Business usa tu misma cuenta de Lurveta.'), h('a', { class: 'lvp-btn lvp-pri', href: '/login.html' }, 'Iniciar sesión')));
  }
  function noDisponible() {
    tabs.hidden = true; sel.hidden = true;
    pintar(tarjeta('Lurveta Business aún no está disponible', h('p', null, 'Estamos preparando esta función. Tu cuenta y todo lo demás siguen igual.'), h('a', { class: 'lvp-btn', href: '/public/biblioteca.html' }, 'Volver a Lurveta')));
  }
  function activar(e) {
    tabs.hidden = true;
    const ws = e.workspace;
    if (ws && ws.estado === 'suspendido') return pintar( tarjeta('Tu espacio Business está suspendido', h('p', null, 'Escríbenos a soporte para revisarlo. Tu cuenta personal no se ve afectada.')));
    pintar(tarjeta(ws ? `Tu espacio «${ws.nombre}» está en pausa` : 'Activa Lurveta Business',
      h('p', null, ws ? 'Vuelve a Business para retomar tus proyectos y tu equipo. Nada se perdió.' : 'Organiza tus publicaciones en proyectos, trabaja en equipo y mira su rendimiento. Sin costo y sin cambiar tu saldo ni tu plan.'),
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
        tabs.hidden = true;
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
    tabs.replaceChildren(...SECCIONES.filter(([, , p]) => !p || puede(p)).map(([id, t]) => h('button', { type: 'button', 'data-sec': id }, t)));
    tabs.hidden = false;
    if (!tabs.querySelector(`[data-sec="${seccion}"]`)) seccion = 'resumen';
    ir(seccion);
  }

  function ir(sec) {
    seccion = sec;
    tabs.querySelectorAll('button').forEach(b => b.dataset.sec === sec ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    try { history.replaceState(null, '', '#' + sec); } catch (_) {}
    const vistas = { resumen, proyectos, analitica, equipo, plan, actividad, espacio, seguridad };
    (Object.hasOwn(vistas, sec) ? vistas[sec] : vistas.resumen)();
  }
  tabs.addEventListener('click', ev => { const b = ev.target.closest('button[data-sec]'); if (b) ir(b.dataset.sec); });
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

  // ── Resumen ──
  async function resumen() {
    const vigente = turno();
    pintar(cargando('Cargando el resumen…'));
    const [r, rs] = await Promise.all([api(W('/resumen')), cargarStats(null)]);
    if (!vigente()) return;
    if (!r.ok) return pintar(tarjeta('Resumen', aviso(LB().mensaje(r), 'error'), reintentar(resumen)));
    const st = rs.ok ? rs.d : null, d = r.d, p = d.publicaciones, t = st && st.totales;
    const alertas = d.alertas.length
      ? h('ul', { class: 'lvp-lista' }, d.alertas.map(a => h('li', null, h('b', null, a.publicacion.titulo || 'Publicación'), ' — ',
          a.tipo === 'enlace_caido' ? 'el enlace está caído' : a.tipo === 'enlace_revision' ? 'el enlace está en revisión' : `${a.reportes} reporte(s) de la comunidad`)))
      : h('p', { class: 'lvp-tenue' }, 'Sin alertas en las publicaciones del espacio.');
    const etiqueta = { no_disponible: 'No disponible', disponible: 'Disponible', sin_cobros: 'Sin cobros' };
    const servicios = h('ul', { class: 'lvp-lista' }, [['Shield Cloud', d.servicios.shieldCloud], ['Equipos', d.servicios.equipos], ['Facturación Business', d.servicios.facturacion]]
      .map(([n, s]) => h('li', null, h('b', null, n), ' ', h('span', { class: 'lvp-chip' }, etiqueta[s.estado] || s.estado), h('small', null, s.motivo))));
    pintar(...cabecera(),
      h('div', { class: 'lvp-kpis' },
        kpi('Proyectos activos', nf.format(d.proyectos.activos), d.proyectos.archivados ? `${d.proyectos.archivados} archivado(s)` : null),
        kpi('Publicaciones', nf.format(p.total), `${p.aprobadas} aprobadas · ${p.pendientes} pendientes`),
        kpi('Descargas verificadas', nf.format(p.descargas), 'desde siempre'),
        kpi('Me gusta', nf.format(p.likes)),
        puede('analitica.ver') && kpi(st ? `Vistas (${st.dias} días)` : 'Vistas', t ? nf.format(t.vistas) : ND),
        st && st.ingresos && kpi(`Ingresos (${st.dias} días)`, usd.format(t.gananciaUsd), 'publicidad verificada')),
      tarjeta('Alertas', alertas),
      tarjeta('Servicios', servicios));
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
    const barra = (n, uso, lim) => h('div', { class: 'lvp-uso' }, h('div', { class: 'lvp-uso-cab' }, h('span', null, n), h('b', null, `${nf.format(uso)} de ${nf.format(lim)}`)),
      h('div', { class: 'lvp-uso-barra', role: 'progressbar', 'aria-label': n, 'aria-valuemin': '0', 'aria-valuemax': String(lim), 'aria-valuenow': String(uso) }, h('span', { style: `--p:${lim ? Math.min(100, Math.round(uso / lim * 100)) : 100}%` })));
    const pagado = s && s.origen === 'proveedor';
    const vigencia = pagado ? `Pagado hasta el ${fecha(s.fin)} · sin renovación automática.` : s ? (s.estado === 'cancelada' ? `No se renovará. Vigente hasta el ${fecha(s.fin)}.` : s.fin ? `${s.renovacionAuto ? 'Se renueva' : 'Vence'} el ${fecha(s.fin)}.` : 'Sin vencimiento.') : 'Incluido con tu cuenta.';
    const precio = p => p.precio ? `${p.precio.moneda === 'UC' ? nf.format(p.precio.importe) + ' UC' : usd.format(p.precio.importe)} / ${p.precio.periodo}` : 'Sin costo';
    const otros = planes.filter(p => p.id !== c.plan.id);
    const actual = planes.find(p => p.id === c.plan.id);
    const pagable = p => p.precio && p.precio.moneda === 'USD' && rp.d.cobros && gestiona && !(s && s.origen === 'admin');
    const caja = h('section', { class: 'lvp-card lvp-pago', hidden: true, 'aria-label': 'Pago del plan' });
    pintar(...cabecera(),
      tarjeta('Tu plan', h('p', null, h('b', null, c.plan.nombre), ' ', h('span', { class: 'lvp-chip' }, s && s.origen === 'admin' ? 'Asignado por Lurveta' : pagado ? 'Plan de pago' : s ? 'Suscripción' : 'Base')),
        h('p', { class: 'lvp-tenue' }, vigencia),
        pagado && actual && pagable(actual) && h('div', { class: 'lvp-acc' }, accion('Sumar un periodo', () => pagarPlan(actual, caja), { clase: 'lvp-btn lvp-pri' })),
        gestiona && s && s.origen !== 'admin' && !pagado && h('div', { class: 'lvp-acc' },
          s.estado === 'activa' && accion('Cancelar renovación', async () => { await pedir(W('/plan/cancelar'), { method: 'POST' }); plan(); }, { confirmar: s.fin ? 'El plan seguirá hasta el fin del periodo y luego volverás al plan base.' : 'Volverás al plan base ahora.' }),
          s.estado === 'cancelada' && accion('Reanudar', async () => { await pedir(W('/plan/reanudar'), { method: 'POST' }); plan(); }, { clase: 'lvp-btn lvp-pri' }))),
      tarjeta('Consumo', barra('Proyectos', c.uso.proyectos, c.limites.proyectos), barra('Miembros e invitaciones', c.uso.miembros, c.limites.miembros), barra('Equipos', c.uso.equipos, c.limites.equipos),
        h('p', { class: 'lvp-tenue' }, `Analítica de hasta ${c.limites.analiticaDias} días.`)),
      tarjeta('Capacidades', h('ul', { class: 'lvp-lista' }, Object.entries(funciones).map(([k, n]) => h('li', null, h('b', null, n), ' ',
        h('span', { class: 'lvp-chip' }, c.funciones[k] ? 'Incluida' : k === 'shieldCloud' ? 'No disponible' : 'No incluida'))))),
      otros.length ? tarjeta('Otros planes', h('div', { class: 'lvp-proyectos' }, otros.map(p => h('div', { class: 'lvp-proyecto', 'data-plan': p.id },
        h('h3', null, p.nombre), p.descripcion && h('p', null, p.descripcion), h('p', null, h('b', null, precio(p))),
        h('p', { class: 'lvp-tenue' }, `${p.limites.proyectos} proyectos · ${p.limites.miembros} miembros · ${p.limites.equipos} equipos`),
        p.precio && !rp.d.cobros ? h('p', { class: 'lvp-tenue' }, 'Los planes de pago aún no están disponibles. No se cobra nada.')
          : p.precio ? pagable(p) && h('div', { class: 'lvp-acc' }, accion('Pagar con tarjeta', () => pagarPlan(p, caja), { clase: 'lvp-btn lvp-pri' }))
          : pagado ? h('p', { class: 'lvp-tenue' }, 'Disponible cuando termine tu periodo pagado.')
          : gestiona && !(s && s.origen === 'admin') && h('div', { class: 'lvp-acc' }, accion(p.id === 'base' ? 'Volver al plan base' : 'Cambiar a este plan', async () => { await pedir(W('/plan/suscribir'), { method: 'POST', body: { planId: p.id } }); plan(); }, { clase: 'lvp-btn lvp-pri' }))))))
        : null,
      caja,
      tarjeta('Facturación', rf.ok && rf.d.movimientos.length
        ? h('div', { class: 'lvp-tabla-envoltura' }, h('table', { class: 'lvp-tabla' },
            h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Fecha'), h('th', { scope: 'col' }, 'Movimiento'), h('th', { scope: 'col' }, 'Plan'), h('th', { scope: 'col' }, 'Importe'))),
            h('tbody', { id: 'lvp-movimientos' }, filasMov(rf.d.movimientos))), masMov(rf.d.movimientos))
        : h('p', { class: 'lvp-tenue' }, rf.ok ? 'Sin movimientos. No se ha cobrado nada.' : LB().mensaje(rf)),
        h('p', { class: 'lvp-tenue' }, rp.d.cobros ? 'Los planes de pago se cobran con tarjeta (Mercado Pago) por periodos, sin renovación automática. Tu saldo, tus UpCoins y tu Premium no cambian.'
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
    const items = r.d.actividad.map(a => h('li', null, h('b', null, a.actor ? '@' + a.actor : 'Alguien'), ' ', ACCIONES[a.accion] || a.accion, a.objetivo && a.objetivo.nombre ? ` «${a.objetivo.nombre}»` : '',
      h('small', null, fechaHora(a.fecha) + (a.detalle ? ' · ' + a.detalle : ''))));
    // Hallazgo 28: cursor «fecha|id»; con la fecha sola se perdían entradas del mismo instante
    const ult = r.d.actividad[49];
    const mas = r.d.actividad.length === 50 && accion('Ver más', async () => { mas.remove(); await actividad(`${ult.fecha}|${ult.id}`); });
    if (antes) { const ul = main.querySelector('#lvp-actividad'); if (ul) { ul.append(...items); if (mas) ul.after(mas); } return; }
    pintar(...cabecera(), tarjeta('Actividad del espacio', items.length ? h('ul', { class: 'lvp-lista', id: 'lvp-actividad' }, items) : h('p', { class: 'lvp-tenue' }, 'Aún no hay actividad registrada.'), mas));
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

  // ── Seguridad: estado real de Shield Cloud (sin puntuaciones inventadas) ──
  function seguridad() {
    turno();
    pintar(...cabecera(), tarjeta('Shield Cloud',
      h('p', null, h('span', { class: 'lvp-chip' }, 'No disponible'), ' Shield Cloud será el servicio de seguridad de Lurveta para tus proyectos. Todavía no protege ningún proyecto.'),
      h('p', null, 'Antes de abrirlo deben cumplirse estos requisitos:'),
      h('ul', { class: 'lvp-lista' },
        h('li', null, 'Sesiones web en cookies HttpOnly y gestión de claves (KMS) en Lurveta.'),
        h('li', null, 'Infraestructura y base de datos aisladas de Lurveta, con credenciales por proyecto.'),
        h('li', null, 'Pruebas de aislamiento entre clientes y revisión de seguridad independiente.'),
        h('li', null, 'Términos, privacidad y acuerdo de tratamiento de datos aprobados.')),
      h('p', { class: 'lvp-tenue' }, 'Cuando esté disponible verás aquí proyectos registrados, credenciales, políticas, eventos y alertas reales, con los mismos roles de tu espacio.')));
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
    if (SECCIONES.some(([id]) => id === s)) seccion = s;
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
