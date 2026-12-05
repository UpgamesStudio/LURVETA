/* ═══════════════════════════════════════════════════════════════
   Lurveta Business · Panel (public/business.html)
   Solo datos reales del servidor:
     /business/me, /business/me/resumen, /business/me/proyectos  (rutas/business.js)
     /economia/mis-estadisticas                                   (estadísticas de creador ya existentes)
   Lo que aún no existe se muestra como «No disponible», nunca con cifras de relleno.
   Los textos del usuario se pintan con textContent (nunca innerHTML).
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const LB = () => window.LurvetaBusiness;
  const main = document.getElementById('lvp-main');
  const tabs = document.getElementById('lvp-tabs');
  const nf = new Intl.NumberFormat('es');
  const usd = new Intl.NumberFormat('es', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
  const ACTIVIDADES = { '': 'Prefiero no decirlo', creador: 'Creador', desarrollador: 'Desarrollador', startup: 'Startup', empresa: 'Empresa' };
  let estado = null, seccion = 'resumen', stats = null, statsDias = 30;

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
  const pintar = (...nodos) => { main.replaceChildren(...nodos); };
  const tarjeta = (titulo, ...cuerpo) => h('section', { class: 'lvp-card' }, titulo && h('h2', null, titulo), ...cuerpo);
  const aviso = (texto, tipo = 'info') => h('p', { class: 'lvp-aviso lvp-' + tipo, role: tipo === 'error' ? 'alert' : null }, texto);
  const cargando = texto => h('div', { class: 'lvp-cargando' }, h('span', { class: 'lvp-spin', 'aria-hidden': 'true' }), ' ', texto || 'Cargando…');

  // ── Estados de entrada (sin sesión, función apagada, sin espacio) ──
  function sinSesion() {
    tabs.hidden = true;
    pintar(tarjeta('Inicia sesión para usar Lurveta Business', h('p', null, 'Business usa tu misma cuenta de Lurveta.'), h('a', { class: 'lvp-btn lvp-pri', href: '/login.html' }, 'Iniciar sesión')));
  }
  function noDisponible() {
    tabs.hidden = true;
    pintar(tarjeta('Lurveta Business aún no está disponible', h('p', null, 'Estamos preparando esta función. Tu cuenta y todo lo demás siguen igual.'), h('a', { class: 'lvp-btn', href: '/public/biblioteca.html' }, 'Volver a Lurveta')));
  }
  function activar(e) {
    tabs.hidden = true;
    const ws = e.workspace;
    if (ws && ws.estado === 'suspendido') return pintar(tarjeta('Tu espacio Business está suspendido', h('p', null, 'Escríbenos a soporte para revisarlo. Tu cuenta personal no se ve afectada.')));
    pintar(tarjeta(ws ? `Tu espacio «${ws.nombre}» está en pausa` : 'Activa Lurveta Business',
      h('p', null, ws ? 'Vuelve a Business para retomar tus proyectos. Nada se perdió.' : 'Organiza tus publicaciones en proyectos, mira su rendimiento y administra tu espacio profesional. Sin costo y sin cambiar tu saldo ni tu plan.'),
      h('button', { type: 'button', class: 'lvp-btn lvp-pri', onclick: () => LB().abrir() }, ws ? 'Volver a Business' : 'Activar Business'),
      ' ', h('a', { class: 'lvp-btn', href: '/public/biblioteca.html' }, 'Ahora no')));
  }

  let firma = '';
  function alEstado(e) {
    // Releer al volver a la pestaña no debe borrar lo que se está escribiendo: solo se repinta si algo cambió
    const nueva = JSON.stringify([e.modo, e.workspace && [e.workspace.id, e.workspace.estado, e.workspace.rev]]);
    if (nueva === firma) { estado = e; return; }
    firma = nueva; estado = e;
    document.getElementById('lvp-ws-nombre').textContent = e.workspace && e.modo === 'business' ? e.workspace.nombre : '';
    document.getElementById('lvp-cambiar').hidden = e.modo !== 'business';
    if (e.modo !== 'business' || !e.workspace || e.workspace.estado !== 'activo') return activar(e);
    tabs.hidden = false;
    ir(seccion);
  }

  function ir(sec) {
    seccion = sec;
    tabs.querySelectorAll('button').forEach(b => b.dataset.sec === sec ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    try { history.replaceState(null, '', '#' + sec); } catch (_) {}
    ({ resumen, proyectos, analitica, espacio, seguridad })[sec]();
  }
  tabs.addEventListener('click', ev => { const b = ev.target.closest('button[data-sec]'); if (b) ir(b.dataset.sec); });

  async function cargarStats(dias) {
    if (stats && statsDias === dias) return stats;
    const r = await LB().api('/economia/mis-estadisticas?dias=' + dias);
    if (!r.ok) return null;
    statsDias = dias; stats = r.d;
    return stats;
  }

  const kpi = (etiqueta, valor, nota) => h('div', { class: 'lvp-kpi' }, h('span', null, etiqueta), h('b', null, valor), nota && h('small', null, nota));
  const ND = 'No disponible';

  // ── Resumen ──
  async function resumen() {
    pintar(cargando('Cargando el resumen…'));
    const [r, st] = await Promise.all([LB().api('/business/me/resumen'), cargarStats(30)]);
    if (seccion !== 'resumen') return;
    if (!r.ok) return pintar(tarjeta('Resumen', aviso(LB().mensaje(r), 'error'), h('button', { type: 'button', class: 'lvp-btn', onclick: resumen }, 'Reintentar')));
    const d = r.d, p = d.publicaciones, t = st && st.totales;
    const alertas = d.alertas.length
      ? h('ul', { class: 'lvp-lista' }, d.alertas.map(a => h('li', null, h('b', null, a.publicacion.titulo || 'Publicación'), ' — ',
          a.tipo === 'enlace_caido' ? 'el enlace está caído' : a.tipo === 'enlace_revision' ? 'el enlace está en revisión' : `${a.reportes} reporte(s) de la comunidad`)))
      : h('p', { class: 'lvp-tenue' }, 'Sin alertas en tus publicaciones.');
    const servicios = h('ul', { class: 'lvp-lista' }, [['Shield Cloud', d.servicios.shieldCloud], ['Equipos', d.servicios.equipos], ['Facturación Business', d.servicios.facturacion]]
      .map(([n, s]) => h('li', null, h('b', null, n), ' ', h('span', { class: 'lvp-chip' }, s.estado === 'no_disponible' ? 'No disponible' : s.estado), h('small', null, s.motivo))));
    pintar(
      h('div', { class: 'lvp-kpis' },
        kpi('Proyectos activos', nf.format(d.proyectos.activos), d.proyectos.archivados ? `${d.proyectos.archivados} archivado(s)` : null),
        kpi('Publicaciones', nf.format(p.total), `${p.aprobadas} aprobadas · ${p.pendientes} pendientes`),
        kpi('Descargas verificadas', nf.format(p.descargas), 'desde siempre'),
        kpi('Me gusta', nf.format(p.likes)),
        kpi('Vistas (30 días)', t ? nf.format(t.vistas) : ND),
        kpi('Ingresos (30 días)', t ? usd.format(t.gananciaUsd) : ND, 'publicidad verificada')),
      tarjeta('Alertas', alertas),
      tarjeta('Servicios', servicios));
  }

  // ── Proyectos ──
  async function proyectos() {
    pintar(cargando('Cargando proyectos…'));
    const [r, st] = await Promise.all([LB().api('/business/me/proyectos'), cargarStats(statsDias)]);
    if (seccion !== 'proyectos') return;
    if (!r.ok) return pintar(tarjeta('Proyectos', aviso(LB().mensaje(r), 'error'), h('button', { type: 'button', class: 'lvp-btn', onclick: proyectos }, 'Reintentar')));
    const pubs = (st && st.publicaciones) || [];
    const porId = new Map(pubs.map(x => [x.id, x]));
    const lista = r.d.proyectos;
    const nuevo = formProyecto(null, pubs, async datos => {
      const c = await LB().api('/business/me/proyectos', { method: 'POST', body: datos });
      if (!c.ok) throw new Error(LB().mensaje(c));
      proyectos();
    });
    const bloque = (titulo, items) => items.length ? tarjeta(titulo, h('div', { class: 'lvp-proyectos' }, items.map(p => fichaProyecto(p, porId, pubs)))) : null;
    pintar(
      tarjeta('Nuevo proyecto', nuevo),
      lista.length ? null : aviso('Aún no tienes proyectos. Crea uno para agrupar tus juegos, apps o videos y ver cómo rinden juntos.'),
      bloque('Activos', lista.filter(p => p.estado === 'activo')),
      bloque('Archivados', lista.filter(p => p.estado === 'archivado')));
  }

  function fichaProyecto(p, porId, pubs) {
    const recursos = p.recursos.map(id => porId.get(id)).filter(Boolean);
    const suma = k => recursos.reduce((s, x) => s + (x[k] || 0), 0);
    const cuerpo = h('div', { class: 'lvp-proyecto' + (p.estado === 'archivado' ? ' lvp-archivado' : '') },
      h('h3', null, p.nombre),
      p.descripcion && h('p', null, p.descripcion),
      h('div', { class: 'lvp-mini' },
        kpi('Publicaciones', nf.format(p.recursos.length)),
        kpi(`Vistas (${statsDias} d)`, nf.format(suma('vistas'))),
        kpi(`Descargas (${statsDias} d)`, nf.format(suma('descargas'))),
        kpi(`Ingresos (${statsDias} d)`, usd.format(suma('gananciaUsd')))),
      recursos.length ? h('ul', { class: 'lvp-lista lvp-compacta' }, recursos.map(x => h('li', null, x.title || 'Sin título', h('small', null, ` · ${nf.format(x.totalDescargas)} descargas`)))) : null,
      h('div', { class: 'lvp-acc' },
        h('button', { type: 'button', class: 'lvp-btn', onclick: () => cuerpo.replaceWith(h('div', { class: 'lvp-proyecto' }, formProyecto(p, pubs, async datos => editar(p, datos), () => proyectos()))) }, 'Editar'),
        h('button', { type: 'button', class: 'lvp-btn', onclick: async ev => { ev.target.disabled = true; try { await editar(p, { estado: p.estado === 'activo' ? 'archivado' : 'activo' }); } catch (e) { cuerpo.append(aviso(e.message, 'error')); ev.target.disabled = false; } } }, p.estado === 'activo' ? 'Archivar' : 'Restaurar')));
    return cuerpo;
  }

  async function editar(p, datos) {
    const r = await LB().api('/business/me/proyectos/' + encodeURIComponent(p.id), { method: 'PATCH', body: { rev: p.rev, ...datos } });
    if (r.status === 409) { await proyectos(); throw new Error('El proyecto cambió en otra pestaña o dispositivo. Te mostramos la versión actual.'); }
    if (!r.ok) throw new Error(LB().mensaje(r));
    proyectos();
  }

  function formProyecto(p, pubs, enviar, cancelar) {
    const err = aviso('', 'error'); err.hidden = true;
    const elegidas = new Set(p ? p.recursos : []);
    const f = h('form', { class: 'lvp-form' },
      h('label', null, 'Nombre', h('input', { name: 'nombre', required: true, maxlength: 80, value: p ? p.nombre : '' })),
      h('label', null, 'Descripción ', h('span', { class: 'lvp-tenue' }, '(opcional)'), h('textarea', { name: 'descripcion', maxlength: 500, rows: 2 })),
      pubs.length
        ? h('fieldset', { class: 'lvp-pubs' }, h('legend', null, 'Publicaciones del proyecto'),
            pubs.map(x => h('label', { class: 'lvp-check' }, h('input', { type: 'checkbox', name: 'recursos', value: x.id, checked: elegidas.has(x.id) }), x.title || 'Sin título')))
        : h('p', { class: 'lvp-tenue' }, 'Cuando publiques juegos, apps o videos podrás agregarlos aquí.'),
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

  // ── Analítica (datos de /economia/mis-estadisticas) ──
  async function analitica() {
    pintar(cargando('Cargando analítica…'));
    const st = await cargarStats(statsDias);
    if (seccion !== 'analitica') return;
    if (!st) return pintar(tarjeta('Analítica', aviso('No pudimos cargar tus estadísticas. Inténtalo de nuevo.', 'error'), h('button', { type: 'button', class: 'lvp-btn', onclick: analitica }, 'Reintentar')));
    const periodo = h('div', { class: 'lvp-seg', role: 'group', 'aria-label': 'Periodo' }, [7, 30, 90].map(d =>
      h('button', { type: 'button', 'aria-pressed': String(d === statsDias), onclick: async () => { stats = null; statsDias = d; analitica(); } }, `${d} días`)));
    const t = st.totales;
    const max = Math.max(1, ...st.serie.map(x => x.d));
    const barras = h('div', { class: 'lvp-barras', role: 'img', 'aria-label': `Descargas por día en los últimos ${st.dias} días: ${nf.format(t.descargas)} en total` },
      st.serie.map(x => h('span', { style: `--h:${Math.round(x.d / max * 100)}%`, title: `${x.dia}: ${x.d} descargas · ${x.v} vistas` })));
    const filas = st.publicaciones.filter(x => x.vistas || x.descargas || x.gananciaUsd).slice(0, 50);
    pintar(
      h('div', { class: 'lvp-cab' }, h('h2', null, 'Analítica'), periodo),
      h('div', { class: 'lvp-kpis' },
        kpi('Vistas', nf.format(t.vistas)), kpi('Descargas', nf.format(t.descargas)),
        kpi('Conversión', t.conversion == null ? ND : `${t.conversion} %`), kpi('Ingresos', usd.format(t.gananciaUsd), 'publicidad verificada')),
      tarjeta('Descargas por día', t.descargas ? barras : h('p', { class: 'lvp-tenue' }, 'Sin descargas en este periodo.')),
      tarjeta('Por publicación', filas.length
        ? h('div', { class: 'lvp-tabla-envoltura' }, h('table', { class: 'lvp-tabla' },
            h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Publicación'), h('th', { scope: 'col' }, 'Vistas'), h('th', { scope: 'col' }, 'Descargas'), h('th', { scope: 'col' }, 'Ingresos'))),
            h('tbody', null, filas.map(x => h('tr', null, h('th', { scope: 'row' }, x.title || 'Sin título'), h('td', null, nf.format(x.vistas)), h('td', null, nf.format(x.descargas)), h('td', null, usd.format(x.gananciaUsd)))))))
        : h('p', { class: 'lvp-tenue' }, 'Sin actividad en este periodo.')));
  }

  // ── Espacio: datos profesionales, pausa y eliminación ──
  function espacio() {
    const ws = estado.workspace;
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
      const r = await LB().api('/business/me/workspace', { method: 'PATCH', body: { rev: estado.workspace.rev, nombre: f.nombre.value, actividad: f.actividad.value, perfil: { descripcion: f.descripcion.value, sitioWeb: f.sitioWeb.value } } });
      btn.disabled = false;
      if (r.status === 409 && r.d.actual) {
        LB().aplicar({ modo: estado.modo, workspace: r.d.actual });   // otra pestaña guardó antes: se muestra lo vigente
        return setTimeout(() => { const e = main.querySelector('.lvp-aviso.lvp-error'); if (e) { e.textContent = r.d.error; e.hidden = false; } });
      }
      if (!r.ok) { err.textContent = LB().mensaje(r); err.hidden = false; return; }
      LB().aplicar(r.d);
      setTimeout(() => { const o = main.querySelector('.lvp-aviso.lvp-ok'); if (o) o.hidden = false; });
    });

    const confirmar = h('input', { name: 'confirmar', autocomplete: 'off', 'aria-describedby': 'lvp-borrar-ayuda' });
    const errB = aviso('', 'error'); errB.hidden = true;
    const borrar = h('form', { class: 'lvp-form' },
      h('p', { id: 'lvp-borrar-ayuda' }, 'Se eliminan el espacio y sus proyectos. Tus publicaciones, tu saldo, tus UpCoins y tu plan no cambian. Escribe ', h('b', null, ws.nombre), ' para confirmar.'),
      h('label', null, 'Nombre del espacio', confirmar), errB,
      h('div', { class: 'lvp-acc' }, h('button', { type: 'submit', class: 'lvp-btn lvp-peligro' }, 'Eliminar espacio')));
    borrar.addEventListener('submit', async ev => {
      ev.preventDefault();
      const btn = borrar.querySelector('button'); if (btn.disabled) return; btn.disabled = true;
      const r = await LB().api('/business/me/workspace', { method: 'DELETE', body: { confirmar: confirmar.value } });
      btn.disabled = false;
      if (!r.ok) { errB.textContent = LB().mensaje(r); errB.hidden = false; return; }
      LB().aplicar(r.d);
    });

    pintar(
      tarjeta('Tu espacio', f),
      tarjeta('Pausar Business', h('p', null, 'Vuelves a la experiencia Personal y tu espacio queda guardado. Puedes retomarlo cuando quieras.'),
        h('button', { type: 'button', class: 'lvp-btn', onclick: async ev => { ev.target.disabled = true; const r = await LB().api('/business/me/workspace/desactivar', { method: 'POST' }); ev.target.disabled = false; if (r.ok) LB().aplicar(r.d); } }, 'Pausar espacio')),
      tarjeta('Eliminar espacio', borrar));
  }

  // ── Seguridad: estado real de Shield Cloud (sin puntuaciones inventadas) ──
  function seguridad() {
    pintar(tarjeta('Shield Cloud',
      h('p', null, h('span', { class: 'lvp-chip' }, 'No disponible'), ' Shield Cloud será el servicio de seguridad de Lurveta para tus proyectos. Todavía no protege ningún proyecto.'),
      h('p', null, 'Antes de abrirlo deben cumplirse estos requisitos:'),
      h('ul', { class: 'lvp-lista' },
        h('li', null, 'Sesiones web en cookies HttpOnly y gestión de claves (KMS) en Lurveta.'),
        h('li', null, 'Infraestructura y base de datos aisladas de Lurveta, con credenciales por proyecto.'),
        h('li', null, 'Pruebas de aislamiento entre clientes y revisión de seguridad independiente.'),
        h('li', null, 'Términos, privacidad y acuerdo de tratamiento de datos aprobados.')),
      h('p', { class: 'lvp-tenue' }, 'Cuando esté disponible verás aquí proyectos registrados, credenciales, políticas, eventos y alertas reales.')));
  }

  // ── Arranque ──
  document.getElementById('lvp-cambiar').addEventListener('click', async ev => {
    ev.target.disabled = true;
    const r = await LB().api('/business/me/experience', { method: 'PATCH', body: { modo: 'personal' } });
    ev.target.disabled = false;
    if (r.ok) { LB().aplicar(r.d); location.href = '/public/biblioteca.html'; }
  });

  async function iniciar() {
    const s = (location.hash || '').slice(1);
    if (['resumen', 'proyectos', 'analitica', 'espacio', 'seguridad'].includes(s)) seccion = s;
    let token = null; try { token = localStorage.getItem('token'); } catch (_) {}
    if (!token) return sinSesion();
    const r = await LB().api('/business/me');
    if (r.status === 404 && r.d.code === 'NO_DISPONIBLE') return noDisponible();
    if (r.status === 401) return sinSesion();
    if (!r.ok || !('modo' in r.d)) return pintar(tarjeta('No pudimos cargar tu panel', aviso(LB().mensaje(r), 'error'), h('button', { type: 'button', class: 'lvp-btn', onclick: iniciar }, 'Reintentar')));
    LB().alCambiar(alEstado);   // cambios de esta pestaña, de otras pestañas y al volver a ella
    LB().aplicar(r.d);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
