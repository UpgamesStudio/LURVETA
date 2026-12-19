/* Panel admin · Lurveta Business. Usa la sesión y utilidades del panel (api, esc, toast, can).
   Rutas: /admin/business/* (rutas/business.js). Permisos y auditoría los aplica el servidor (verificarAdmin):
   ver = usuarios/sanciones/estadísticas/finanzas · suspender = sanciones · planes y asignaciones = finanzas.
   Todo texto que viene del servidor pasa por esc(). Sin cifras inventadas: solo lo que devuelve la API. */
(function () {
  'use strict';
  const st = document.createElement('style');
  st.textContent = `
  .bz-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px}.bz-tabs .chip{cursor:pointer}
  .bz-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));margin-bottom:14px}
  .bz-k{padding:14px;border-radius:14px;border:1px solid var(--line);background:var(--glass)}.bz-k b{display:block;font-size:1.5rem;font-family:var(--ff-mono)}.bz-k span{font-size:.78rem;color:var(--tx2)}
  .bz-t{width:100%;border-collapse:collapse;font-size:.84rem}.bz-t th,.bz-t td{padding:9px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}.bz-t th{font-size:.7rem;text-transform:uppercase;letter-spacing:.06em;color:var(--tx2)}
  .bz-t tbody tr{cursor:pointer}.bz-t tbody tr:hover{background:rgba(255,255,255,.03)}
  .bz-f{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-bottom:12px}.bz-f label{display:flex;flex-direction:column;gap:4px;font-size:.72rem;color:var(--tx2)}.bz-f .in{min-width:120px}
  .bz-sec{font-size:.72rem;text-transform:uppercase;letter-spacing:.1em;color:var(--tx2);margin:18px 0 8px;font-family:var(--ff-mono,monospace)}
  .bz-err{margin:8px 0;padding:10px 12px;border-radius:10px;background:rgba(255,90,95,.1);border:1px solid rgba(255,90,95,.3);font-size:.82rem}
  .bz-info{margin:8px 0;padding:10px 12px;border-radius:10px;border:1px dashed var(--line2);font-size:.82rem;color:var(--tx2)}
  .bz-plan{padding:14px;border-radius:14px;border:1px solid var(--line);background:var(--glass);margin-bottom:10px}
  .bz-plan .bz-f{margin:10px 0 0}.bz-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.bz-sp{flex:1}
  .bz-dlg{position:fixed;inset:0;z-index:300;background:rgba(0,0,0,.6);display:grid;place-items:center;padding:16px}.bz-dlg>div{width:min(860px,100%);max-height:92vh;overflow:auto;background:var(--bg1,#111);border:1px solid var(--line2);border-radius:18px;padding:18px}
  .bz-lst{list-style:none;margin:0;padding:0;display:grid;gap:4px;font-size:.84rem}.bz-lst li{padding:6px 0;border-bottom:1px solid var(--line)}.bz-lst small{color:var(--tx2)}`;
  document.head.appendChild(st);

  const $b = s => document.querySelector(s);
  const B = { tab: 'espacios', q: '', estado: '', planes: null, turno: 0 };   // turno: solo pinta la última carga de la vista (hallazgo 23)
  const f = d => d ? new Date(d).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
  const ESTADOS = { activo: 'Activo', desactivado: 'En pausa', suspendido: 'Suspendido', eliminando: 'Eliminándose' };
  const ROLES = { admin: 'Administrador', desarrollador: 'Desarrollador', colaborador: 'Colaborador', analista: 'Analista', lector: 'Solo lectura' };
  async function pedir(ruta, o) { const r = await api(ruta, o); if (!r.ok) throw Object.assign(new Error(r.d?.error || `Error ${r.status}`), { code: r.d?.code, status: r.status }); return r.d; }
  const error = e => `<div class="bz-err">${esc(e.message)}</div>`;
  function dlg(html) { const d = document.createElement('div'); d.className = 'bz-dlg'; d.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-x]')) d.remove(); }); document.body.appendChild(d); return d; }

  async function abrir() {
    const v = $b('#v-business'); if (!v) return;
    v.innerHTML = `<div class="vh"><div><h2>Lurveta Business</h2><p>Espacios de empresas y creadores, su plan y su actividad. Suspender requiere «Sanciones»; planes y asignaciones, «Finanzas».</p></div>
      <div class="row" style="gap:8px"><button class="btn sm" id="bzRec"><ion-icon name="refresh-outline"></ion-icon> Recargar</button></div></div>
      <div class="bz-grid" id="bzK"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>
      <div class="bz-tabs"><button class="chip${B.tab === 'espacios' ? ' on' : ''}" data-tab="espacios">Espacios</button><button class="chip${B.tab === 'planes' ? ' on' : ''}" data-tab="planes">Planes</button><button class="chip${B.tab === 'archivos' ? ' on' : ''}" data-tab="archivos">Archivos</button></div>
      <div id="bzV"></div>`;
    v.querySelector('#bzRec').onclick = abrir;
    v.querySelector('.bz-tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b) return; B.tab = b.dataset.tab; v.querySelectorAll('.bz-tabs .chip').forEach(c => c.classList.toggle('on', c === b)); vista(); };
    try {
      const r = await pedir('/admin/business/estado');
      $b('#bzK').innerHTML = [[r.bandera ? 'Encendida' : 'Apagada', 'Experiencia Business'], [r.cobros ? 'Activos' : 'Desactivados', 'Cobros Business'],
        ...Object.entries(r.espacios).map(([k, n]) => [n, `espacios ${(ESTADOS[k] || k).toLowerCase()}`]), [r.proyectos, 'proyectos']]
        .map(([b, s]) => `<div class="bz-k"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
    } catch (e) { $b('#bzK').innerHTML = error(e); }
    vista();
  }
  const vista = () => ({ planes, archivos }[B.tab] || espacios)($b('#bzV'));

  // ── Espacios ──
  async function espacios(el, antes) {
    const n = ++B.turno;
    if (!antes) el.innerHTML = `<div class="bz-f"><label>Buscar<input class="in" id="bzQ" placeholder="Nombre del espacio o @dueño" value="${esc(B.q)}"></label>
      <label>Estado<select class="in" id="bzE"><option value="">Todos</option>${Object.entries(ESTADOS).map(([k, t]) => `<option value="${k}"${B.estado === k ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <button class="btn sm" id="bzBuscar">Buscar</button></div><div class="card" style="padding:4px 6px;overflow-x:auto"><table class="bz-t"><thead><tr><th>Espacio</th><th>Dueño</th><th>Estado</th><th>Proyectos</th><th>Creado</th></tr></thead><tbody id="bzL"></tbody></table></div>
      <div style="text-align:center;margin-top:12px"><button class="btn" id="bzMas" hidden>Cargar más</button></div>`;
    const buscar = () => { B.q = $b('#bzQ').value.trim(); B.estado = $b('#bzE').value; espacios(el); };
    $b('#bzBuscar').onclick = buscar; $b('#bzQ').onkeydown = e => { if (e.key === 'Enter') buscar(); };
    try {
      const qs = new URLSearchParams({ q: B.q, estado: B.estado, ...(antes ? { antes } : {}) });
      const { espacios: xs } = await pedir('/admin/business/espacios?' + qs);
      if (n !== B.turno) return;   // otra búsqueda, filtro o pestaña llegó después
      const filas = xs.map(w => `<tr data-ws="${esc(w.id)}"><td><b>${esc(w.nombre)}</b><br><small style="color:var(--tx2)">${esc(w.id)}</small></td><td>${w.dueno ? '@' + esc(w.dueno) : '—'}</td><td><span class="chip">${esc(ESTADOS[w.estado] || w.estado)}</span></td><td>${esc(w.proyectos)}</td><td>${esc(f(w.creado))}</td></tr>`).join('');
      const tb = $b('#bzL');
      if (antes) tb.insertAdjacentHTML('beforeend', filas); else tb.innerHTML = filas || '<tr><td colspan="5" style="color:var(--tx2)">Sin espacios con esos filtros.</td></tr>';
      tb.onclick = e => { const tr = e.target.closest('tr[data-ws]'); if (tr) detalle(tr.dataset.ws); };
      const mas = $b('#bzMas'); mas.hidden = xs.length < 50; mas.onclick = () => espacios(el, xs[xs.length - 1].id);
    } catch (e) { if (n === B.turno) $b('#bzL').innerHTML = `<tr><td colspan="5">${error(e)}</td></tr>`; }
  }

  async function detalle(ws) {
    const d = dlg('<div class="skel"></div>');
    const caja = d.firstElementChild;
    let w;
    try { w = (await pedir('/admin/business/espacios/' + encodeURIComponent(ws))).espacio; }
    catch (e) { caja.innerHTML = error(e) + '<button class="btn" data-x>Cerrar</button>'; return; }
    // Hallazgo 30: el catálogo se relee en cada detalle (otro admin pudo crear, retirar o editar planes)
    if (can('finanzas')) try { B.planes = (await pedir('/admin/business/planes')).planes; } catch (_) { B.planes = B.planes || []; }
    if (!d.isConnected) return;   // se cerró mientras cargaba
    const c = w.capacidades, s = c.suscripcion;
    const miembros = w.miembros.length ? w.miembros.map(m => `${esc(ROLES[m.rol] || m.rol)}${m.estado === 'invitado' ? ' (invitación)' : ''}: ${esc(m.n)}`).join(' · ') : 'Solo el propietario';
    caja.innerHTML = `<div class="bz-row"><h3 style="margin:0">${esc(w.nombre)}</h3><span class="chip">${esc(ESTADOS[w.estado] || w.estado)}</span><span class="bz-sp"></span><button class="btn sm" data-x>Cerrar</button></div>
      <p style="color:var(--tx2);font-size:.84rem">${esc(w.id)} · dueño ${w.dueno ? '@' + esc(w.dueno) : '—'} · creado ${esc(f(w.creado))}</p>
      ${w.suspension ? `<div class="bz-info">Suspendido el ${esc(f(w.suspension.fecha))} por @${esc(w.suspension.por)}: ${esc(w.suspension.motivo)}</div>` : ''}
      <div class="bz-grid"><div class="bz-k"><b>${esc((w.proyectos.activo || 0))}</b><span>proyectos activos</span></div><div class="bz-k"><b>${esc((w.proyectos.archivado || 0))}</b><span>archivados</span></div><div class="bz-k"><b>${esc(w.equipos)}</b><span>equipos</span></div><div class="bz-k"><b>${esc(c.uso.miembros)}</b><span>miembros e invitaciones</span></div></div>
      <p style="font-size:.84rem">${miembros}</p>
      <div class="bz-sec">Plan</div>
      <p style="font-size:.86rem"><b>${esc(c.plan.nombre)}</b> ${s ? `· ${esc(s.origen === 'admin' ? (s.prueba ? 'prueba privada asignada por Lurveta' : 'asignado por Lurveta') : 'suscripción')} · ${esc(s.estado)}${s.fin ? ' · hasta ' + esc(f(s.fin)) : ' · sin vencimiento'}` : '· base'}<br>
      <small style="color:var(--tx2)">Uso: ${esc(c.uso.proyectos)}/${esc(c.limites.proyectos)} proyectos · ${esc(c.uso.miembros)}/${esc(c.limites.miembros)} miembros · ${esc(c.uso.equipos)}/${esc(c.limites.equipos)} equipos</small></p>
      <div id="bzAcc"></div>
      <div class="bz-sec">Facturación (sin cobros)</div>
      <ul class="bz-lst">${w.facturacion.length ? w.facturacion.map(m => `<li>${esc(f(m.fecha))} · ${esc(m.tipo)} · ${esc(m.plan)}${m.detalle ? ' · ' + esc(m.detalle) : ''} <small>${esc(m.por || '')}${m.admin ? ' (@' + esc(m.admin) + ')' : ''}</small></li>`).join('') : '<li><small>Sin movimientos.</small></li>'}</ul>
      <div class="bz-sec">Actividad reciente</div>
      <ul class="bz-lst">${w.actividad.length ? w.actividad.map(a => `<li>${esc(f(a.fecha))} · ${a.actor ? '@' + esc(a.actor) : '—'} · ${esc(a.accion)}${a.objetivo ? ' «' + esc(a.objetivo) + '»' : ''}${a.detalle ? ' <small>' + esc(a.detalle) + '</small>' : ''}</li>`).join('') : '<li><small>Sin actividad.</small></li>'}</ul>`;

    const acc = caja.querySelector('#bzAcc'), partes = [];
    if (can('sanciones') && w.estado !== 'eliminando')
      partes.push(w.estado === 'suspendido'
        ? `<div class="bz-f"><button class="btn sm" data-a="reactivar">Reactivar espacio</button></div>`
        : `<div class="bz-f"><label style="flex:1">Motivo de la suspensión<input class="in" id="bzMot" maxlength="300" placeholder="Se notifica en la auditoría"></label><button class="btn sm bad" data-a="suspender">Suspender</button></div>`);
    if (can('finanzas') && B.planes) {
      const opciones = B.planes.filter(p => p.id !== 'base' && p.estado !== 'retirado').map(p => `<option value="${esc(p.id)}">${esc(p.nombre)}${p.estado === 'borrador' ? ' (borrador)' : ''}</option>`).join('');
      partes.push(`<div class="bz-f"><label>Asignar plan<select class="in" id="bzPlan">${opciones}</select></label><label>Hasta (opcional)<input class="in" id="bzHasta" type="date"></label><label style="flex:1">Motivo<input class="in" id="bzPMot" maxlength="300" placeholder="Alianza, prueba, soporte…"></label><label><input type="checkbox" id="bzPrueba"> Prueba privada (permite borradores)</label><button class="btn sm" data-a="asignar"${opciones ? '' : ' disabled'}>Asignar</button></div>`
        + (s ? `<div class="bz-f"><label style="flex:1">Motivo para volver al plan base<input class="in" id="bzRMot" maxlength="300"></label><button class="btn sm" data-a="revocar">Volver al plan base</button></div>` : ''));
    }
    acc.innerHTML = partes.join('') + '<div id="bzAccErr"></div>';
    acc.onclick = async e => {
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      b.disabled = true; acc.querySelector('#bzAccErr').innerHTML = '';
      const base = '/admin/business/espacios/' + encodeURIComponent(ws);
      try {
        if (b.dataset.a === 'suspender') await pedir(base + '/suspender', { method: 'POST', body: { motivo: acc.querySelector('#bzMot').value } });
        if (b.dataset.a === 'reactivar') await pedir(base + '/reactivar', { method: 'POST' });
        const rev = w.suscripcion ? w.suscripcion.rev : null;   // versión vista: si otro admin cambió el plan, 409
        if (b.dataset.a === 'asignar') { const hasta = acc.querySelector('#bzHasta').value; await pedir(base + '/plan', { method: 'POST', body: { planId: acc.querySelector('#bzPlan').value, motivo: acc.querySelector('#bzPMot').value, prueba: acc.querySelector('#bzPrueba').checked, rev, ...(hasta ? { hasta: new Date(hasta + 'T23:59:59').toISOString() } : {}) } }); }
        if (b.dataset.a === 'revocar') await pedir(base + '/plan', { method: 'DELETE', body: { motivo: acc.querySelector('#bzRMot').value, rev } });
        toast('Cambio guardado y auditado', 'ok'); d.remove(); detalle(ws); if (B.tab === 'espacios') espacios($b('#bzV'));
      } catch (err) {
        if (err.code === 'CONFLICTO') { toast(err.message, 'err'); d.remove(); detalle(ws); return; }   // muestra el estado vigente
        acc.querySelector('#bzAccErr').innerHTML = error(err); b.disabled = false;
      }
    };
  }

  // ── Planes ──
  async function planes(el) {
    const n = ++B.turno;
    el.innerHTML = '<div class="skel"></div>';
    let r;
    try { r = await pedir('/admin/business/planes'); } catch (e) { if (n === B.turno) el.innerHTML = error(e); return; }
    if (n !== B.turno) return;
    B.planes = r.planes;
    const edita = can('finanzas');
    const campos = (p, n) => `
      <div class="bz-f"><label>Nombre<input class="in" name="nombre" maxlength="60" value="${esc(p?.nombre || '')}"></label>
        <label style="flex:1">Descripción<input class="in" name="descripcion" maxlength="300" value="${esc(p?.descripcion || '')}"></label>
        <label>Estado<select class="in" name="estado"${p?.id === 'base' ? ' disabled' : ''}>${['borrador', 'activo', 'retirado'].map(e => `<option${(p?.estado || 'borrador') === e ? ' selected' : ''}>${e}</option>`).join('')}</select></label></div>
      <div class="bz-f">${['proyectos', 'miembros', 'equipos', 'analiticaDias', 'almacenamientoGb'].map(k => `<label>${{ analiticaDias: 'Días de analítica', almacenamientoGb: 'GB de archivos' }[k] || 'Máx. ' + k}<input class="in" name="l_${k}" type="number" min="0" step="1" value="${esc(p?.limites?.[k] ?? '')}"></label>`).join('')}</div>
      <div class="bz-f">${Object.entries(r.funciones).map(([k, t]) => `<label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" name="f_${k}"${p?.funciones?.[k] ? ' checked' : ''}> ${esc(t)}</label>`).join('')}</div>
      ${p?.id === 'base' ? '' : `<div class="bz-f"><label>Precio (vacío = sin costo)<input class="in" name="importe" type="number" min="0" step="0.01" value="${esc(p?.precio?.importe ?? '')}"></label>
        <label>Moneda<select class="in" name="moneda">${['USD', 'UC'].map(m => `<option${(p?.precio?.moneda || 'USD') === m ? ' selected' : ''} value="${m}">${m === 'UC' ? 'Lurs' : m}</option>`).join('')}</select></label>
        <label>Periodo<select class="in" name="periodo">${['mes', 'año'].map(m => `<option${(p?.precio?.periodo || 'mes') === m ? ' selected' : ''} value="${m}">${m === 'UC' ? 'Lurs' : m}</option>`).join('')}</select></label></div>`}
      <div class="bz-row"><span class="bz-sp"></span><button class="btn sm pri" data-guardar="${esc(n)}">${p ? 'Guardar' : 'Crear plan'}</button></div><div data-err></div>`;
    el.innerHTML = `${r.cobros ? '' : '<div class="bz-info">Cobros Business desactivados: un plan con precio solo puede quedar en borrador hasta que el propietario apruebe las condiciones comerciales. Ningún espacio paga nada.</div>'}
      ${r.planes.map(p => `<form class="bz-plan" data-plan="${esc(p.id)}"><div class="bz-row"><b>${esc(p.nombre)}</b><span class="chip">${esc(p.estado)}</span><small style="color:var(--tx2)">${esc(p.id)} · v${esc(p.rev)}${p.actualizadoPor ? ' · @' + esc(p.actualizadoPor) : ''}</small></div>${edita ? campos(p, p.id) : `<p style="font-size:.84rem;color:var(--tx2)">${esc(p.limites.proyectos)} proyectos · ${esc(p.limites.miembros)} miembros · ${esc(p.limites.equipos)} equipos · ${esc(p.limites.analiticaDias)} días · ${esc(p.limites.almacenamientoGb ?? 0)} GB de archivos</p>`}</form>`).join('')}
      ${edita ? `<div class="bz-sec">Nuevo plan</div><form class="bz-plan" data-plan=""><div class="bz-f"><label>Identificador<input class="in" name="id" placeholder="equipo-anual" maxlength="30"></label></div>${campos(null, '')}</form>` : ''}`;
    el.onclick = async e => {
      const b = e.target.closest('[data-guardar]'); if (!b || b.disabled) return;
      e.preventDefault();
      const fm = b.closest('form'), id = fm.dataset.plan, p = r.planes.find(x => x.id === id);
      const v = n => fm.querySelector(`[name="${n}"]`);
      const body = { nombre: v('nombre').value, descripcion: v('descripcion').value, limites: {}, funciones: {} };
      if (!v('estado').disabled) body.estado = v('estado').value;
      for (const k of ['proyectos', 'miembros', 'equipos', 'analiticaDias', 'almacenamientoGb']) if (v('l_' + k).value !== '') body.limites[k] = Number(v('l_' + k).value);
      for (const k of Object.keys(r.funciones)) body.funciones[k] = v('f_' + k).checked;
      if (v('importe')) body.precio = v('importe').value === '' ? null : { importe: Number(v('importe').value), moneda: v('moneda').value, periodo: v('periodo').value };
      if (p) body.rev = p.rev; else body.id = v('id').value;
      b.disabled = true; fm.querySelector('[data-err]').innerHTML = '';
      try {
        await pedir(p ? '/admin/business/planes/' + encodeURIComponent(id) : '/admin/business/planes', { method: p ? 'PATCH' : 'POST', body });
        toast(p ? 'Plan actualizado y auditado' : 'Plan creado y auditado', 'ok'); planes(el);
      } catch (err) {
        if (err.code === 'CONFLICTO') { toast(err.message, 'err'); planes(el); return; }   // otro admin lo cambió: se muestra lo vigente
        fm.querySelector('[data-err]').innerHTML = error(err); b.disabled = false;
      }
    };
  }

  // ── Archivos alojados: antivirus automático (ClamAV); el panel solo rechaza o retira ──
  const tam = n => { n = Number(n) || 0; const u = ['B', 'kB', 'MB', 'GB', 'TB']; let i = 0; while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; } return `${i && n < 100 ? n.toFixed(1) : Math.round(n)} ${u[i]}`; };
  const EST_ARC = { cuarentena: 'En análisis', aprobado: 'Aprobados', rechazado: 'Rechazados', subiendo: 'Subiendo', expirado: 'Expirados', eliminando: 'Eliminándose', eliminado: 'Eliminados' };
  async function archivos(el, antes) {
    const n = ++B.turno, estado = B.arcEstado || 'cuarentena', revisa = can('sanciones');
    if (!antes) el.innerHTML = '<div class="skel"></div>';
    let e, r;
    try { [e, r] = await Promise.all([antes ? null : pedir('/admin/business/archivos/estado'), pedir(`/admin/business/archivos?estado=${estado}${antes ? '&antes=' + encodeURIComponent(antes) : ''}`)]); }
    catch (x) { if (n === B.turno) el.innerHTML = error(x); return; }
    if (n !== B.turno) return;
    if (e) {
      const si = v => v ? 'Encendidas' : 'Apagadas';
      el.innerHTML = `<div class="bz-grid">${[[e.configurado ? (e.entorno === 'produccion' ? 'Producción' : 'Staging') : 'Sin configurar', 'Almacenamiento R2'], [si(e.subidas), 'Subidas'], [si(e.descargas), 'Descargas alojadas'],
          [`${tam(e.usoGlobalBytes)}${e.limiteGlobalBytes ? ' de ' + tam(e.limiteGlobalBytes) : ''}`, 'Uso reservado global'], [tam(e.maxArchivoBytes), 'Máximo por archivo'], [e.analisis?.activo ? 'ClamAV' : 'Apagado', 'Antivirus'], [e.porEstado.cuarentena?.n || 0, 'en análisis']]
          .map(([b, t]) => `<div class="bz-k"><b style="font-size:1.1rem">${esc(b)}</b><span>${esc(t)}</span></div>`).join('')}</div>
        ${e.configurado ? '' : `<div class="bz-info">Falta configuración en el servidor${e.faltan.length ? ': ' + esc(e.faltan.join(', ')) : ''}${e.endpointValido || e.faltan.includes('R2_ENDPOINT') ? '' : ' · R2_ENDPOINT no es una URL https válida'}. Nadie puede subir ni descargar archivos alojados.</div>`}
        <div class="bz-info">${e.analisis?.activo ? `Cada archivo lo analiza ClamAV (${esc(e.analisis.host)}:${esc(e.analisis.puerto)}). Si no hay detecciones se publica; si detecta algo o no puede analizarlo, se rechaza y se borra.` : 'El antivirus está apagado: las subidas no se aceptan y lo que esté en cuarentena espera.'} No hay aprobación manual. «Sin detecciones» no significa libre de malware: retira cualquier archivo reportado. Si descargas uno para revisarlo, hazlo en un equipo aislado.</div>
        <div class="bz-f"><label>Estado<select class="in" id="bzAE">${Object.entries(EST_ARC).map(([k, t]) => `<option value="${k}"${k === estado ? ' selected' : ''}>${t} (${e.porEstado[k]?.n || 0})</option>`).join('')}</select></label></div>
        <div class="card" style="padding:4px 6px;overflow-x:auto"><table class="bz-t"><thead><tr><th>Archivo</th><th>Espacio</th><th>Tamaño</th><th>Subido</th><th>Revisión</th><th></th></tr></thead><tbody id="bzAL"></tbody></table></div>
        <div style="text-align:center;margin-top:12px"><button class="btn" id="bzAMas" hidden>Cargar más</button></div>`;
      $b('#bzAE').onchange = x => { B.arcEstado = x.target.value; archivos(el); };
    }
    const tb = $b('#bzAL');
    tb.insertAdjacentHTML('beforeend', r.archivos.map(a => `<tr data-arc="${esc(a.id)}" style="cursor:default"><td><b>${esc(a.nombre)}</b><br><small style="color:var(--tx2)">${esc(a.tipo || 'tipo no declarado')}${a.juegoId ? ' · publicación ' + esc(a.juegoId) + (a.vigente ? ' (vigente)' : '') : ' · sin publicación'}</small></td>
      <td>${esc(a.espacio || a.workspaceId)}</td><td>${tam(a.bytes)}</td><td>${f(a.creado)}</td>
      <td>${a.revision?.por ? (a.revision.metodo === 'antivirus' ? 'Antivirus' : '@' + esc(a.revision.por)) + '<br><small style="color:var(--tx2)">' + f(a.revision.fecha) + (a.revision.motor ? ' · ' + esc(a.revision.motor) : '') + (a.revision.motivo ? ' · ' + esc(a.revision.motivo) : '') + '</small>' : '—'}</td>
      <td><div class="bz-row">${revisa && ['cuarentena', 'aprobado'].includes(a.estado) ? `<button class="btn sm" data-a="muestra">Descargar para revisar</button><button class="btn sm" data-a="rechazar">${a.estado === 'aprobado' ? 'Retirar' : 'Rechazar'}</button>` : ''}</div></td></tr>`).join(''));
    if (!tb.children.length) tb.innerHTML = `<tr style="cursor:default"><td colspan="6" style="color:var(--tx2)">Nada en «${esc(EST_ARC[estado])}».</td></tr>`;
    const mas = $b('#bzAMas'); mas.hidden = !r.siguiente; mas.onclick = () => archivos(el, r.siguiente);
    tb.onclick = async x => {
      const b = x.target.closest('[data-a]'); if (!b || b.disabled) return;
      const id = b.closest('tr').dataset.arc, a = b.dataset.a, nombre = b.closest('tr').querySelector('b').textContent;
      let body;
      if (a === 'rechazar') { const m = prompt(`Motivo para rechazar o retirar «${nombre}» (lo verá el espacio). El archivo se borra y no se puede recuperar:`, ''); if (!m || !m.trim()) return; body = { motivo: m }; }
      b.disabled = true;
      try {
        const d = await pedir(`/admin/business/archivos/${encodeURIComponent(id)}/${a}`, { method: 'POST', body });
        if (a === 'muestra') { const l = document.createElement('a'); l.href = d.url; l.rel = 'noopener noreferrer'; l.click(); b.disabled = false; return; }   // enlace de minutos: no se muestra ni se guarda
        toast('Archivo rechazado: se borró y se liberó su cuota', 'ok'); archivos(el);
      } catch (err) { toast(err.message, 'err'); b.disabled = false; if (err.code === 'ESTADO' || err.code === 'NO_ENCONTRADO') archivos(el); }
    };
  }

  window.BusinessAdmin = { abrir };
})();
