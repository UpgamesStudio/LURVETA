/* Panel admin · Nexa como agente. Usa la sesión y utilidades del panel (api, esc, toast).
   Nexa recibe cada publicación nueva y cada reporte, decide y lo deja aquí. En modo «observador» no ejecuta nada;
   en modo «actuar» (etapa 2) hace solo lo que el dueño permitió, y cada acción se puede deshacer.
   El equipo marca si está de acuerdo para medir cuánto acierta. */
(function () {
  'use strict';
  const st = document.createElement('style');
  st.textContent = `
  .nxa-k{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));margin:12px 0 16px}
  .nxa-k>div{padding:13px 14px;border-radius:14px;border:1px solid var(--line);background:var(--glass)}.nxa-k b{display:block;font-size:1.45rem;font-family:var(--ff-mono,monospace)}.nxa-k span{font-size:.76rem;color:var(--tx2)}
  .nxa-est{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 16px;border-radius:14px;border:1px solid var(--line2);background:var(--glass2)}
  .nxa-est .pt{width:10px;height:10px;border-radius:50%;flex:none}.nxa-est p{margin:0;flex:1;min-width:200px;font-size:.86rem;color:var(--tx2)}.nxa-est p b{color:var(--tx)}
  .nxa-tabs{display:flex;gap:6px;margin:18px 0 12px;flex-wrap:wrap}.nxa-tabs .chip{cursor:pointer}
  .nxa-l{display:grid;gap:10px}
  .nxa-d{padding:13px 15px;border-radius:14px;border:1px solid var(--line);background:var(--glass)}
  .nxa-d header{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.nxa-d header strong{flex:1;min-width:160px;font-size:.92rem}
  .nxa-d ul{margin:8px 0 0;padding-left:18px;font-size:.83rem;color:var(--tx2)}.nxa-d .ac{margin:8px 0 0;font-size:.83rem}
  .nxa-d footer{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px;font-size:.75rem;color:var(--tx2)}
  .nxa-r{padding:12px 14px;border-radius:14px;border:1px solid var(--line);background:var(--glass);margin-bottom:10px}
  .nxa-r .fila{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}.nxa-r .fila .in{width:auto;flex:1;min-width:110px;padding:8px 10px}
  .nxa-r .fila label{display:flex;align-items:center;gap:5px;font-size:.78rem;color:var(--tx2)}
  .nxa-lbl{font-size:.72rem;color:var(--tx2);display:block;margin:12px 0 5px}
  .nxa-err{margin:10px 0;padding:10px 12px;border-radius:10px;background:rgba(255,90,95,.1);border:1px solid rgba(255,90,95,.3);font-size:.8rem}`;
  document.head.appendChild(st);

  const $n = s => document.querySelector(s);
  const pedir = async (ruta, o = {}) => { const r = await api(ruta, o); if (!r.ok) throw Object.assign(new Error(r.d?.error || `Error ${r.status}`), { d: r.d }); return r.d; };
  const f = d => d ? new Date(d).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
  const DEC = { aprobar: ['Aprobar', 't-ok'], revisar: ['Revisar', 't-warn'], ocultar: ['Ocultar', 't-bad'], rechazar: ['Rechazar', 't-bad'], sin_accion: ['Sin acción', ''] };
  const EVT = { publicacion_nueva: 'Publicación nueva', reporte: 'Reporte' };
  const FUENTE = { reglas: 'por tus reglas', modelo: 'razonando', 'reglas+modelo': 'reglas y razonamiento', sin_modelo: 'sin modelo disponible' };
  const OPS = { '<': 'menor que', '<=': 'menor o igual', '>': 'mayor que', '>=': 'mayor o igual', '=': 'igual a', '!=': 'distinto de', contiene: 'contiene', no_contiene: 'no contiene' };
  const N = { tab: 'registro', filtro: 'pendientes', estado: null, lista: [], borrador: null, errores: [], evaluacion: null, corrigiendo: null };
  const copia = r => JSON.parse(JSON.stringify({ criterio: r.criterio || '', reglas: r.reglas || [], modo: r.modo || 'observador', acciones: r.acciones || [], umbral: r.umbral ?? 0.85, topeDiario: r.topeDiario ?? 20 }));

  async function abrir() {
    const v = $n('#v-nxagente'); if (!v) return;
    v.innerHTML = `<div class="vh"><div><h2>✦ Nexa · Agente</h2><p>Nexa mira cada publicación nueva y cada reporte, decide y lo deja aquí. Solo actúa si tú lo permites, y todo lo que hace se puede deshacer.</p></div>
      <button class="btn sm" id="nxaRec"><ion-icon name="refresh-outline"></ion-icon> Recargar</button></div><div id="nxaCuerpo"><div class="skel"></div></div>`;
    $n('#nxaRec').onclick = () => cargar();
    await cargar();
  }

  async function cargar() {
    try {
      const [e, l] = await Promise.all([pedir('/admin/nexa/agente'), pedir('/admin/nexa/decisiones?filtro=' + N.filtro)]);
      N.estado = e; N.lista = l.decisiones || []; N.borrador = copia(e.reglamento); N.errores = [];
      pintar();
    } catch (err) { $n('#nxaCuerpo').innerHTML = `<div class="nxa-err">${esc(err.message)}</div>`; }
  }

  function pintar() {
    const E = N.estado, R = E.resumen || {}, on = E.encendido;
    const kpi = (b, s) => `<div><b>${esc(String(b))}</b><span>${esc(s)}</span></div>`;
    const pd = R.porDecision || {};
    $n('#nxaCuerpo').innerHTML = `
      <div class="nxa-est"><span class="pt" style="background:${on ? '#32d583' : '#8e8880'}"></span>
        <p><b>${!on ? 'Apagada' : E.actua ? 'Encendida y actuando' : 'Encendida en modo observador'}</b>${E.apagadoEnServidor ? ' · apagada en el servidor (NEXA_AGENTE=0)' : ''}. ${!on ? 'No revisa publicaciones ni reportes.' : E.actua ? `Puede ${E.reglamento.acciones.map(a => (DEC[a] || [a])[0].toLowerCase()).join(' y ')} sola, con confianza de ${Math.round((E.reglamento.umbral ?? 0.85) * 100)} % o más y hasta ${E.reglamento.topeDiario ?? 20} al día.` : 'Registra sus decisiones; ninguna se aplica.'}${on && E.reglamento.modo === 'actuar' && !E.accionesEnServidor ? ' Elegiste «actuar», pero el servidor no lo permite todavía (NEXA_AGENTE_ACCIONES).' : ''}</p>
        ${E.puedeEditar && !E.apagadoEnServidor ? `<button class="btn sm ${on ? '' : 'pri'}" id="nxaOn">${on ? 'Apagar a Nexa' : 'Encender a Nexa'}</button>` : ''}</div>
      <div class="nxa-k">${kpi(R.total ?? 0, 'decisiones en 7 días')}${kpi(R.pendientes ?? 0, 'para revisar')}${kpi(R.acierto == null ? '—' : R.acierto + ' %', 'acierto según el equipo')}${kpi(pd.aprobar || 0, 'aprobaría')}${kpi((pd.revisar || 0) + (pd.ocultar || 0), 'revisaría u ocultaría')}${kpi(pd.rechazar || 0, 'rechazaría')}${kpi(R.ejecutadas ?? 0, 'acciones hechas')}${kpi(R.deshechas ?? 0, 'deshechas')}${kpi(R.escaladas ?? 0, 'no estuvo segura')}${kpi(R.correcciones ?? 0, 'correcciones aprendidas')}</div>
      <div class="nxa-tabs" role="tablist">${[['registro', 'Registro'], ['reglamento', 'Reglamento']].map(([k, t]) => `<button class="chip ${N.tab === k ? 'on' : ''}" data-t="${k}" role="tab" aria-selected="${N.tab === k}">${t}</button>`).join('')}</div>
      <div id="nxaTab"></div>`;
    $n('#nxaCuerpo').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { N.tab = b.dataset.t; pintar(); });
    const bOn = $n('#nxaOn'); if (bOn) bOn.onclick = () => encender(!on, bOn);
    N.tab === 'registro' ? pintarRegistro() : pintarReglamento();
  }

  function pintarRegistro() {
    const filtros = [['pendientes', 'Para revisar'], ['escaladas', 'No estuvo segura'], ['ejecutadas', 'Hechas por Nexa'], ['todas', 'Todas'], ['acuerdo', 'De acuerdo'], ['desacuerdo', 'En desacuerdo']];
    const fila = d => {
      const [t, c] = DEC[d.decision] || [d.decision, ''];
      const rev = d.revision?.fecha && d.revision.acuerdo == null ? `<span class="tag">Cerrada al decidir la publicación · @${esc(d.revision.por)}</span>`
        : d.revision?.fecha ? `<span class="tag ${d.revision.acuerdo ? 't-ok' : 't-bad'}">${d.revision.acuerdo ? 'De acuerdo' : 'En desacuerdo' + (d.revision.correcta ? ': debió ' + esc((DEC[d.revision.correcta] || [d.revision.correcta])[0].toLowerCase()) : '')} · @${esc(d.revision.por)}</span>`
        : `<button class="btn sm" data-r="${esc(d._id)}" data-a="1">De acuerdo</button><button class="btn sm ghost" data-r="${esc(d._id)}" data-a="0">No de acuerdo</button>`;
      const corr = N.corrigiendo === String(d._id) ? `<div class="nxa-r nxa-corr" style="margin-top:10px"><strong style="font-size:.85rem">¿Qué debió decidir Nexa?</strong>
        <div class="fila"><select class="in c-correcta">${Object.entries(DEC).filter(([k]) => k !== d.decision).map(([k, [t]]) => `<option value="${k}">${esc(t)}</option>`).join('')}</select></div>
        <div class="fila"><input class="in c-nota" maxlength="300" placeholder="Por qué (opcional): Nexa lo usará como ejemplo"></div>
        <div class="fila"><button class="btn sm pri" data-corr="${esc(d._id)}">Guardar corrección</button><button class="btn sm ghost" data-corr-x="1">Cancelar</button></div></div>` : '';
      return `<article class="nxa-d"><header><span class="tag">${esc(EVT[d.evento] || d.evento)}</span>${d.escalada ? '<span class="tag t-warn">No estuvo segura</span>' : ''}<strong>${esc(d.objetivo?.titulo || '')} <span class="muted small">@${esc(d.objetivo?.usuario || '')}</span></strong><span class="tag ${c}">${esc(t)}</span></header>
        ${(d.razones || []).length ? `<ul>${d.razones.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        ${d.ejecutada ? `<p class="ac"><span class="tag ${d.deshecha?.fecha ? '' : 't-warn'}">${d.deshecha?.fecha ? `Deshecha por @${esc(d.deshecha.por)}` : 'Hecho por Nexa'}</span> ${esc(d.accion || '')}${!d.deshecha?.fecha ? ` <button class="btn sm" data-undo="${esc(d._id)}">Deshacer</button>` : ''}</p>`
          : `<p class="ac">Haría: ${esc(d.accion || '')} <span class="muted small">(no lo hizo${d.ejecucion?.motivoNo ? ': ' + esc(d.ejecucion.motivoNo) : ''})</span></p>`}
        ${d.verificacion ? `<p class="muted small" style="margin:6px 0 0">Segunda revisión: ${d.verificacion.acuerdo ? 'de acuerdo' : 'no estuvo de acuerdo'}${d.verificacion.nota ? ' · ' + esc(d.verificacion.nota) : ''}</p>` : ''}
        <footer><span>${f(d.fecha)} · ${esc(FUENTE[d.fuente] || d.fuente || '')}${d.confianza != null ? ` · confianza ${Math.round(d.confianza * 100)} %` : ''}</span><span style="flex:1"></span>${rev}</footer>${corr}</article>`;
    };
    $n('#nxaTab').innerHTML = `<div class="chips" id="nxaF" style="margin-bottom:12px">${filtros.map(([k, t]) => `<button class="chip ${N.filtro === k ? 'on' : ''}" data-f="${k}">${t}</button>`).join('')}</div>
      <div class="nxa-l">${N.lista.length ? N.lista.map(fila).join('') : `<p class="muted">${N.filtro === 'pendientes' ? 'Nada pendiente: Nexa no dejó decisiones para revisar.' : 'Todavía no hay decisiones aquí.'}</p>`}</div>`;
    $n('#nxaF').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; N.filtro = b.dataset.f; cargar(); };
    $n('#nxaTab').querySelectorAll('[data-r]').forEach(b => b.onclick = () => { if (b.dataset.a === '1') revisar(b.dataset.r, true, b); else { N.corrigiendo = b.dataset.r; pintarRegistro(); } });
    $n('#nxaTab').querySelectorAll('[data-corr]').forEach(b => b.onclick = () => { const c = b.closest('.nxa-corr'); revisar(b.dataset.corr, false, b, { correcta: c.querySelector('.c-correcta').value, nota: c.querySelector('.c-nota').value }); });
    $n('#nxaTab').querySelectorAll('[data-corr-x]').forEach(b => b.onclick = () => { N.corrigiendo = null; pintarRegistro(); });
    $n('#nxaTab').querySelectorAll('[data-undo]').forEach(b => b.onclick = () => deshacer(b.dataset.undo, b));
  }

  function pintarReglamento() {
    const E = N.estado, B = N.borrador, ed = E.puedeEditar;
    const sel = (cls, opts, val, dis) => `<select class="in ${cls}"${dis ? ' disabled' : ''}>${opts.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    const regla = (r, i) => `<div class="nxa-r" data-i="${i}">
      <div class="fila"><input class="in r-nombre" value="${esc(r.nombre || '')}" maxlength="100" aria-label="Nombre de la regla"${ed ? '' : ' disabled'}>
        ${sel('r-evento', E.eventos.map(x => [x, EVT[x] || x]), r.evento, !ed)}
        <label><input type="checkbox" class="r-activa"${r.activa !== false ? ' checked' : ''}${ed ? '' : ' disabled'}> Activa</label>${ed ? `<button class="btn sm ghost" data-del="${i}">Quitar</button>` : ''}</div>
      ${(r.si || []).map((c, j) => `<div class="fila" data-j="${j}"><span class="muted small">${j ? 'y' : 'Si'}</span>${sel('c-campo', (E.campos[r.evento] || []).map(x => [x, x]), c.campo, !ed)}${sel('c-op', E.operadores.map(o => [o, OPS[o] || o]), c.op, !ed)}<input class="in c-valor" value="${esc(String(c.valor ?? ''))}" aria-label="Valor"${ed ? '' : ' disabled'}>${ed && r.si.length > 1 ? `<button class="btn sm ghost" data-delc="${i}:${j}">−</button>` : ''}</div>`).join('')}
      <div class="fila">${ed ? `<button class="btn sm ghost" data-addc="${i}">+ condición</button>` : ''}<span class="muted small">entonces</span>${sel('r-decision', E.decisiones.map(x => [x, (DEC[x] || [x])[0]]), r.decision, !ed)}
        <label title="Si se cumple, Nexa decide solo con esta regla, sin razonar"><input type="checkbox" class="r-final"${r.final ? ' checked' : ''}${ed ? '' : ' disabled'}> Decide sola</label></div></div>`;
    const modoHtml = `<div class="nxa-r nxa-modo"><strong style="font-size:.9rem">Qué puede hacer Nexa</strong>
      <div class="fila"><label><input type="radio" name="nxaModo" value="observador"${B.modo !== 'actuar' ? ' checked' : ''}${ed ? '' : ' disabled'}> Solo observar y registrar</label>
        <label><input type="radio" name="nxaModo" value="actuar"${B.modo === 'actuar' ? ' checked' : ''}${ed ? '' : ' disabled'}> Actuar en lo que permitas</label></div>
      <div class="fila"><span class="muted small">Puede sola:</span>${(E.ejecutables || []).map(a => `<label><input type="checkbox" class="m-acc" value="${a}"${B.acciones.includes(a) ? ' checked' : ''}${ed ? '' : ' disabled'}> ${a === 'revisar' ? 'Mandar a revisión (sigue visible)' : 'Ocultar del catálogo'}</label>`).join('')}</div>
      <div class="fila"><label>Confianza mínima <input class="in" id="nxaUmb" type="number" min="50" max="100" step="5" value="${Math.round(B.umbral * 100)}" style="width:80px"${ed ? '' : ' disabled'}> %</label>
        <label>Tope al día <input class="in" id="nxaTope" type="number" min="1" max="200" value="${B.topeDiario}" style="width:80px"${ed ? '' : ' disabled'}></label></div>
      <p class="muted small" style="margin:8px 0 0">Nunca rechaza, borra, avisa a usuarios ni toca dinero. Cada acción se puede deshacer desde el registro.${E.accionesEnServidor ? '' : ' Ahora el servidor no permite acciones (falta NEXA_AGENTE_ACCIONES=1): aunque elijas «actuar», solo registrará.'}</p></div>`;
    $n('#nxaTab').innerHTML = `${N.errores.length ? `<div class="nxa-err">${N.errores.map(esc).join('<br>')}</div>` : ''}${modoHtml}
      <label class="nxa-lbl" for="nxaCrit">Criterio para los casos que tus reglas no cubren (Nexa lo usa al razonar)</label>
      <textarea class="in" id="nxaCrit" rows="3" maxlength="2000"${ed ? '' : ' disabled'}>${esc(B.criterio)}</textarea>
      <span class="nxa-lbl">Reglas: se revisan primero y no gastan modelo. Si varias se cumplen, gana la decisión más prudente.</span>
      ${N.evaluacion ? `<div class="nxa-r nxa-eval"><strong style="font-size:.88rem">Casos de prueba: ${N.evaluacion.bien} de ${N.evaluacion.total} bien</strong>${N.evaluacion.casos.map(c => `<div class="fila" style="margin-top:6px"><span class="tag ${c.ok ? 't-ok' : 't-bad'}">${c.ok ? 'Bien' : 'Revisar'}</span><span class="small">${esc(c.nombre)}: ${c.obtenido ? esc((DEC[c.obtenido] || [c.obtenido])[0]) : 'ninguna regla'}${c.esperado ? ` (se espera ${esc((DEC[c.esperado] || [c.esperado])[0].toLowerCase())})` : ' (no debe frenarla)'}</span></div>`).join('')}</div>` : ''}
      <div id="nxaReglas">${B.reglas.map(regla).join('')}</div>
      ${ed ? `<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px"><button class="btn sm" id="nxaAdd">+ Regla</button><button class="btn sm" id="nxaProbar">Probar con casos</button><span style="flex:1"></span><button class="btn sm ghost" id="nxaDes">Descartar cambios</button><button class="btn sm pri" id="nxaGuardar">Guardar reglamento</button></div>`
        : '<p class="muted small">Solo el dueño puede cambiar el reglamento.</p>'}`;
    if (!ed) return;
    const leer = () => {
      B.criterio = $n('#nxaCrit').value;
      B.modo = $n('input[name="nxaModo"]:checked')?.value || 'observador';
      B.acciones = [...document.querySelectorAll('#nxaTab .m-acc:checked')].map(x => x.value);
      B.umbral = (Number($n('#nxaUmb').value) || 85) / 100; B.topeDiario = Number($n('#nxaTope').value) || 20;
      $n('#nxaReglas').querySelectorAll('.nxa-r').forEach(el => {
        const r = B.reglas[+el.dataset.i];
        const evento = el.querySelector('.r-evento').value;
        Object.assign(r, { nombre: el.querySelector('.r-nombre').value, activa: el.querySelector('.r-activa').checked, decision: el.querySelector('.r-decision').value, final: el.querySelector('.r-final').checked });
        r.si = [...el.querySelectorAll('[data-j]')].map(c => { const v = c.querySelector('.c-valor').value.trim(); return { campo: c.querySelector('.c-campo').value, op: c.querySelector('.c-op').value, valor: v === 'true' ? true : v === 'false' ? false : v !== '' && !isNaN(+v) ? +v : v }; });
        if (evento !== r.evento) { r.evento = evento; r.si = r.si.map(c => (E.campos[evento] || []).includes(c.campo) ? c : { ...c, campo: E.campos[evento][0] }); }
      });
    };
    $n('#nxaReglas').addEventListener('change', e => { if (e.target.classList.contains('r-evento')) { leer(); pintarReglamento(); } });
    $n('#nxaTab').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { leer(); B.reglas.splice(+b.dataset.del, 1); pintarReglamento(); });
    $n('#nxaTab').querySelectorAll('[data-addc]').forEach(b => b.onclick = () => { leer(); const r = B.reglas[+b.dataset.addc]; r.si.push({ campo: E.campos[r.evento][0], op: '>=', valor: 1 }); pintarReglamento(); });
    $n('#nxaTab').querySelectorAll('[data-delc]').forEach(b => b.onclick = () => { leer(); const [i, j] = b.dataset.delc.split(':').map(Number); B.reglas[i].si.splice(j, 1); pintarReglamento(); });
    $n('#nxaProbar').onclick = async () => {
      leer(); const b = $n('#nxaProbar'); b.disabled = true;
      try { N.evaluacion = (await pedir('/admin/nexa/agente/evaluar', { method: 'POST', body: { criterio: B.criterio, reglas: B.reglas, modo: B.modo, acciones: B.acciones, umbral: B.umbral, topeDiario: B.topeDiario } })).evaluacion; N.errores = []; }
      catch (err) { N.errores = err.d?.errores || [err.message]; }
      pintarReglamento();
    };
    $n('#nxaAdd').onclick = () => { leer(); B.reglas.push({ id: 'regla-' + Date.now().toString(36), nombre: 'Regla nueva', evento: 'reporte', si: [{ campo: 'publicacion.reportes', op: '>=', valor: 3 }], decision: 'revisar', final: false, activa: true }); pintarReglamento(); };
    $n('#nxaDes').onclick = () => { N.borrador = copia(E.reglamento); N.errores = []; pintarReglamento(); };
    $n('#nxaGuardar').onclick = async () => {
      leer(); const b = $n('#nxaGuardar'); b.disabled = true; b.textContent = 'Guardando…';
      if (B.modo === 'actuar' && E.reglamento.modo !== 'actuar' && !confirm(`Nexa podrá ${B.acciones.length ? B.acciones.map(a => a === 'revisar' ? 'mandar a revisión' : 'ocultar').join(' y ') : 'nada todavía (marca qué puede hacer)'} publicaciones sin preguntarte. Todo se podrá deshacer. ¿Guardar?`)) { b.disabled = false; b.textContent = 'Guardar reglamento'; return; }
      try { const g = await pedir('/admin/nexa/agente', { method: 'PUT', body: { activo: E.reglamento.activo !== false, criterio: B.criterio, reglas: B.reglas, modo: B.modo, acciones: B.acciones, umbral: B.umbral, topeDiario: B.topeDiario } }); toast(g.evaluacion && !g.evaluacion.ok ? `Guardado. Ojo: ${g.evaluacion.total - g.evaluacion.bien} caso(s) de prueba no dan lo esperado` : 'Reglamento de Nexa guardado', g.evaluacion && !g.evaluacion.ok ? 'err' : 'ok'); await cargar(); N.evaluacion = g.evaluacion || null; N.tab = 'reglamento'; pintar(); }
      catch (err) { N.errores = err.d?.errores || [err.message]; b.disabled = false; b.textContent = 'Guardar reglamento'; pintarReglamento(); }
    };
  }

  async function encender(activo, b) {
    b.disabled = true;
    try { await pedir('/admin/nexa/agente', { method: 'PUT', body: { activo } }); toast(activo ? 'Nexa encendida' : 'Nexa apagada', 'ok'); await cargar(); }
    catch (err) { toast(err.message, 'err'); b.disabled = false; }
  }
  async function deshacer(id, b) {
    if (!confirm('¿Devolver la publicación a como estaba antes de la acción de Nexa?')) return;
    b.disabled = true;
    try { await pedir(`/admin/nexa/decisiones/${id}/deshacer`, { method: 'POST' }); toast('Acción deshecha', 'ok'); await cargar(); }
    catch (err) { toast(err.message, 'err'); b.disabled = false; }
  }
  async function revisar(id, acuerdo, b, extra = {}) {
    b.disabled = true;
    try { await pedir(`/admin/nexa/decisiones/${id}/revisar`, { method: 'POST', body: { acuerdo, ...extra } }); N.corrigiendo = null; toast(acuerdo ? 'Anotado: Nexa acertó' : 'Corrección guardada: Nexa la usará como ejemplo', 'ok'); await cargar(); }
    catch (err) { toast(err.message, 'err'); b.disabled = false; }
  }

  window.NexaAgenteAdmin = { abrir };
})();
