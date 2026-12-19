/* Panel admin · Lurveta Academy. Usa la sesión y utilidades del panel (api, esc, toast, S, API, fetchAdmin, can).
   Todo lo que se edita es borrador; «Publicar versión» valida el curso completo y crea la versión que ven los estudiantes. */
(function () {
  'use strict';
  const st = document.createElement('style');
  st.textContent = `
  .aca-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px}.aca-tabs .chip{cursor:pointer}
  .aca-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));margin-bottom:14px}
  .aca-k{padding:14px;border-radius:14px;border:1px solid var(--line);background:var(--glass)}.aca-k b{display:block;font-size:1.5rem;font-family:var(--ff-mono)}.aca-k span{font-size:.78rem;color:var(--tx2)}
  .aca-t{width:100%;border-collapse:collapse;font-size:.84rem}.aca-t th,.aca-t td{padding:9px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}.aca-t th{font-size:.7rem;text-transform:uppercase;letter-spacing:.06em;color:var(--tx2)}
  .aca-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.aca-sp{flex:1}
  .aca-json{width:100%;min-height:320px;font:12.5px/1.5 var(--ff-mono,monospace);background:rgba(0,0,0,.3);color:var(--tx);border:1px solid var(--line2);border-radius:12px;padding:12px;tab-size:2}
  .aca-err{margin:8px 0;padding:10px 12px;border-radius:10px;background:rgba(255,90,95,.1);border:1px solid rgba(255,90,95,.3);font-size:.8rem;max-height:220px;overflow:auto}.aca-err li{margin:2px 0}
  .aca-okk{margin:8px 0;padding:10px 12px;border-radius:10px;background:rgba(50,213,131,.1);border:1px solid rgba(50,213,131,.3);font-size:.84rem}
  .aca-mod{border:1px solid var(--line);border-radius:12px;margin-bottom:8px}.aca-mod>div{display:flex;gap:8px;align-items:center;padding:9px 10px;flex-wrap:wrap}.aca-mod ul{list-style:none;margin:0;padding:0 10px 8px}.aca-mod li{display:flex;gap:6px;align-items:center;padding:5px 0;border-top:1px solid var(--line);font-size:.82rem;flex-wrap:wrap}
  .aca-mod .del{opacity:.5;text-decoration:line-through}.aca-lbl{font-size:.72rem;color:var(--tx2);display:block;margin:10px 0 4px}
  .aca-f{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-bottom:12px}.aca-f label{display:flex;flex-direction:column;gap:4px;font-size:.72rem;color:var(--tx2)}.aca-f .in{min-width:130px}
  .aca-sec{font-size:.72rem;text-transform:uppercase;letter-spacing:.1em;color:var(--tx2);margin:18px 0 8px;font-family:var(--ff-mono,monospace)}
  .aca-k small{display:block;font-size:.7rem;color:var(--tx2);margin-top:2px}
  .aca-est{display:flex;height:12px;border-radius:6px;overflow:hidden;margin:8px 0 6px;background:var(--line)}.aca-est i{display:block;height:100%}
  .aca-ley{display:flex;gap:12px;flex-wrap:wrap;font-size:.74rem;color:var(--tx2)}.aca-ley span::before{content:'';display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:5px;background:var(--c)}
  .aca-emb{display:grid;gap:5px;max-height:560px;overflow:auto;padding-right:4px}.aca-emb>div{display:grid;grid-template-columns:minmax(120px,1.4fr) 3fr 64px;gap:10px;align-items:center;font-size:.8rem}.aca-emb .b{position:relative;height:18px;border-radius:6px;background:var(--line);overflow:hidden}.aca-emb .b i{position:absolute;inset:0 auto 0 0;border-radius:6px}.aca-emb .b i.a{background:rgba(130,170,255,.35)}.aca-emb .b i.c{background:rgba(50,213,131,.8)}.aca-emb small{color:var(--tx2);font-family:var(--ff-mono,monospace)}
  .aca-calor{display:inline-block;min-width:52px;text-align:center;padding:2px 7px;border-radius:7px;font-family:var(--ff-mono,monospace);font-size:.78rem}
  .aca-rec{display:grid;gap:8px}.aca-rec>div{padding:11px 13px;border-radius:12px;border:1px solid var(--line);background:var(--glass);font-size:.86rem;display:flex;gap:10px;align-items:flex-start}.aca-rec .tag{flex:0 0 auto}
  .aca-falta{margin:6px 0;padding:9px 12px;border-radius:10px;border:1px dashed var(--line2);font-size:.8rem;color:var(--tx2)}
  .aca-dlg{position:fixed;inset:0;z-index:300;background:rgba(0,0,0,.6);display:grid;place-items:center;padding:16px}.aca-dlg>div{width:min(920px,100%);max-height:92vh;overflow:auto;background:var(--bg1,#111);border:1px solid var(--line2);border-radius:18px;padding:18px}`;
  document.head.appendChild(st);

  const $a = s => document.querySelector(s);
  const A = { tab: 'analitica', curso: null, datos: null };
  const pedir = async (ruta, o = {}) => { const r = await api(ruta, o); if (!r.ok) throw Object.assign(new Error(r.d?.error || `Error ${r.status}`), { d: r.d }); return r.d; };
  const errores = e => e?.d?.errores?.length ? `<ul class="aca-err">${e.d.errores.slice(0, 80).map(x => `<li>${esc(typeof x === 'string' ? x : `${x.ruta}: ${x.mensaje}`)}</li>`).join('')}</ul>` : `<div class="aca-err">${esc(e.message)}</div>`;
  const f = d => d ? new Date(d).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
  const kb = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB';
  function dlg(html) { const d = document.createElement('div'); d.className = 'aca-dlg'; d.innerHTML = `<div>${html}</div>`; d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-x]')) d.remove(); }); document.body.appendChild(d); return d; }

  const TABS = [['analitica', 'Analytics'], ['cursos', 'Cursos'], ['importar', 'Importar'], ['entregas', 'Proyectos'], ['intentos', 'Revisión de código'], ['compras', 'Compras y accesos'], ['certificados', 'Certificados'], ['incidencias', 'Incidencias'], ['rutas', 'Rutas']];
  async function abrir() {
    const v = $a('#v-acad'); if (!v) return;
    v.innerHTML = `<div class="vh"><div><h2>Lurveta Academy</h2><p>Cursos, sesiones, importación, proyectos, compras y certificados. Lo que editas es borrador hasta publicar una versión.</p></div>
      <div class="row" style="gap:8px"><a class="btn sm" href="../public/academy.html" target="_blank" rel="noopener"><ion-icon name="open-outline"></ion-icon> Abrir Academy</a><button class="btn sm" id="acaRec"><ion-icon name="refresh-outline"></ion-icon> Recargar</button></div></div>
      <div class="aca-grid" id="acaK"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>
      <div class="aca-tabs">${TABS.map(([k, t]) => `<button class="chip${A.tab === k ? ' on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div>
      <div id="acaV"></div>`;
    v.querySelector('#acaRec').onclick = abrir;
    v.querySelector('.aca-tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b) return; A.tab = b.dataset.tab; A.curso = null; v.querySelectorAll('.aca-tabs .chip').forEach(c => c.classList.toggle('on', c === b)); vista(); };
    try {
      const r = await pedir('/admin/academy/resumen'); A.resumen = r;
      const uc = r.ingresos.reduce((a, x) => a + x.uc, 0), n = r.ingresos.reduce((a, x) => a + x.n, 0);
      $a('#acaK').innerHTML = [[r.cursos.length, 'cursos'], [r.estudiantes.reduce((a, x) => a + x.n, 0), 'inscripciones'], [r.activos30, 'activos (30 días)'], [`${uc.toLocaleString('es-CO')} Lurs`, `${n} ventas (US$${(uc * 0.02).toFixed(2)})`], [r.premiumAcademy, 'con Premium + Academy'], [r.certificados.reduce((a, x) => a + x.n, 0), 'certificados'], [r.entregasPendientes, 'proyectos por revisar'], [r.incidenciasAbiertas, 'incidencias abiertas']]
        .map(([b, s]) => `<div class="aca-k"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
    } catch (e) { $a('#acaK').innerHTML = errores(e); }
    vista();
  }
  function vista() { ({ analitica, cursos, importar, entregas, intentos, compras, certificados, incidencias, rutas })[A.tab]?.($a('#acaV')); }


  // ── Academy Analytics + Nexa Analytics ───────────────────────────────
  // Datos reales del servidor (GET /admin/academy/analitica). Nada se estima en el navegador.
  const calor = (v, inv) => { if (v == null) return '<span class="aca-calor" style="background:var(--line)">—</span>'; const x = Math.max(0, Math.min(100, inv ? 100 - v : v)); const h = Math.round(140 - x * 1.4); return `<span class="aca-calor" style="background:hsla(${h},70%,45%,.22);color:hsl(${h},70%,${x > 50 ? 70 : 62}%)">${v} %</span>`; };
  const mmss = s => s == null ? '—' : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
  async function analitica(el) {
    const cursosP = (A.resumen?.cursos || []).filter(c => c.p);
    if (!cursosP.length) { el.innerHTML = '<div class="card"><p class="muted">Aún no hay cursos publicados: la analítica aparece cuando un curso tiene una versión publicada.</p></div>'; return; }
    const F = A.filtroA = A.filtroA || { curso: (cursosP.find(c => c.slug === 'python-professional') || cursosP[0]).slug, modulo: '', leccion: '', desde: '', hasta: '' };
    el.innerHTML = '<div class="skel" style="height:320px"></div>';
    let r;
    try { r = await pedir(`/admin/academy/analitica?${new URLSearchParams([...Object.entries(F).filter(([, v]) => v), ['tz', String(new Date().getTimezoneOffset())]])}`); }
    catch (e) { el.innerHTML = errores(e); return; }
    const c = r.comercial, e = r.educativo, est = e.estados, totEst = Object.values(est).reduce((a, b) => a + b, 0);
    const k = (b, t, sub = '') => `<div class="aca-k"><b>${esc(b)}</b><span>${esc(t)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
    const COL = { activo: '#32d583', inactivo: '#f2c94c', abandono: '#ff6b6b', completado: '#82aaff', limiteGratis: '#b48cff' };
    const NOM = { activo: 'progreso activo', inactivo: 'inactividad temporal', abandono: 'abandono confirmado', completado: 'completado', limiteGratis: 'terminó lo gratuito' };
    el.innerHTML = `<div class="card">
      <div class="aca-f">
        <label>Curso<select class="in" id="fC">${cursosP.map(x => `<option value="${esc(x.slug)}"${x.slug === F.curso ? ' selected' : ''}>${esc(x.p?.titulo || x.slug)}</option>`).join('')}</select></label>
        <label>Módulo<select class="in" id="fM"><option value="">Todos</option>${r.opciones.modulos.map(m => `<option value="${esc(m.clave)}"${m.clave === F.modulo ? ' selected' : ''}>${esc(m.clave)} · ${esc(m.titulo)}</option>`).join('')}</select></label>
        <label>Sesión<select class="in" id="fL"><option value="">Todas</option>${r.opciones.lecciones.filter(l => !F.modulo || l.modulo === F.modulo).map(l => `<option value="${esc(l.clave)}"${l.clave === F.leccion ? ' selected' : ''}>${esc(l.clave)} · ${esc(l.titulo)}</option>`).join('')}</select></label>
        <label>Desde<input class="in" type="date" id="fD" value="${esc(F.desde)}"></label><label>Hasta<input class="in" type="date" id="fH" value="${esc(F.hasta)}"></label>
        <button class="btn sm pri" id="fOk">Aplicar</button><span class="aca-sp"></span><small class="muted">Generado ${f(r.generado)} · v${r.curso.version}</small>
      </div>
      ${r.faltan.map(x => `<div class="aca-falta">${esc(x)}</div>`).join('')}
      <p class="aca-sec">Comercial · compras y transacciones del periodo</p>
      <div class="aca-grid">${k(c.compradoresUnicos, 'compradores únicos', 'con al menos un cobro en el periodo')}${k(c.comprasEfectivas, 'compras efectivas', `${c.comprasCobradas} cobradas · ${c.revertidas} revertidas`)}${k(c.reembolsos, 'reembolsos', c.suspensiones ? `${c.suspensiones} suspensiones` : 'según el historial')}${k(`${c.ingresosUC.toLocaleString('es-CO')} Lurs`, 'ingresos netos', `brutos ${c.ingresosBrutosUC.toLocaleString('es-CO')} Lurs`)}${k(c.premiumAcademyVigentes, 'Premium con Academy', 'vigentes hoy · toda la plataforma')}${k(c.cortesias, 'cortesías concedidas')}${k(c.conversion.pct == null ? '—' : `${c.conversion.pct} %`, 'conversión gratis → compra', `${c.conversion.convertidos} de ${c.conversion.base}${c.conversion.reembolsados ? ` · ${c.conversion.reembolsados} reembolsados (no cuentan)` : ''}`)}${k(c.conversion.pctPremium == null ? '—' : `${c.conversion.pctPremium} %`, 'gratis → Premium con Academy', `${c.conversion.aPremium} de ${c.conversion.base} · ${c.conversion.compraDirecta} compra directa · ${c.conversion.premiumDesdeInicio} ya con Premium al empezar`)}</div>
      <p class="cs">Acceso actual de la cohorte: ${Object.entries({ compra: 'compra', premium: 'Premium', cortesia: 'cortesía', suspendida: 'suspendida (en revisión)', reembolsada: 'reembolsada', gratis: 'solo gratis' }).map(([kk, t]) => `<b>${c.accesos[kk]}</b> ${t}`).join(' · ')}</p>
      <p class="aca-sec">Educativo · ${esc(r.definiciones.cohorte)}</p>
      <div class="aca-grid">${k(e.registrados, 'estudiantes', 'abrieron al menos una sesión')}${k(e.regresan, 'regresan', 'actividad en 2 o más días')}${k(e.sesionesCompletadas, 'sesiones completadas')}${k(e.modulosCompletados, 'módulos completados')}${k(e.cursosCompletados, 'cursos completados')}${k(mmss(e.tiempoMedioSesionSeg), 'tiempo por sesión (mediana)', `muestra: ${e.muestraTiempo} sesiones`)}${k(e.progresoMedioPct == null ? '—' : `${e.progresoMedioPct} %`, 'progreso medio')}${k(e.evaluaciones.notaMedia == null ? '—' : `${e.evaluaciones.notaMedia} %`, 'nota media en evaluaciones', `${e.evaluaciones.aprobados}/${e.evaluaciones.intentos} intentos aprobados`)}${k(e.consultasNexus, 'consultas a Nexa')}</div>
      ${totEst ? `<div class="aca-est">${Object.entries(est).map(([n, v]) => v ? `<i style="width:${v / totEst * 100}%;background:${COL[n]}" title="${n}: ${v}"></i>` : '').join('')}</div><div class="aca-ley">${Object.entries(est).map(([n, v]) => `<span style="--c:${COL[n]}">${NOM[n]}: <b>${v}</b></span>`).join('')}</div>` : ''}
    </div>
    <div class="grid2" style="margin-top:12px">
      <div class="card"><p class="ct">Embudo de retención por sesión</p><p class="cs">Azul: cuántos llegan a abrirla respecto a la primera sesión. Verde: ${esc(r.definiciones.retencion)}.</p>
        <div class="aca-emb">${r.embudo.map(s => `<div><span title="${esc(s.titulo)}"><b>${esc(s.clave)}</b> ${esc(s.titulo.slice(0, 26))}</span><div class="b"><i class="a" style="width:${s.alcance ?? 0}%"></i><i class="c" style="width:${(s.alcance ?? 0) * (s.retencionMadura ?? 0) / 100}%"></i></div><small title="completadas / abiertas">${s.completadas}/${s.abiertas}</small></div>`).join('') || '<p class="muted">Sin datos</p>'}</div></div>
      <div class="card"><p class="ct">Pérdida por módulo</p><table class="aca-t"><thead><tr><th>Módulo</th><th>Iniciaron</th><th>Completaron</th><th title="Entre quienes lo empezaron hace más de 3 días">Pérdida</th></tr></thead><tbody>${r.modulos.map(m => `<tr><td>${esc(m.clave)} · ${esc(m.titulo)}</td><td>${m.iniciaron}</td><td>${m.completaron}</td><td>${calor(m.perdida)}<br><small class="muted">n = ${m.maduros}</small></td></tr>`).join('')}</tbody></table>
        <p class="ct" style="margin-top:14px">Turnos de estancamiento</p><p class="cs">${esc(r.definiciones.estancamiento)}.</p><table class="aca-t"><tbody>${r.estancamiento.map(x => `<tr><td><b>${esc(x.clave)}</b> ${esc(x.titulo)}</td><td>turno ${x.turno + 1} · ${esc(x.etiqueta)}</td><td>${x.n} de ${x.total}${x.otraVersion ? `<br><small class="muted">${x.otraVersion} de otra versión</small>` : ''}</td></tr>`).join('') || '<tr><td class="muted">Sin datos de turnos todavía</td></tr>'}</tbody></table></div>
    </div>
    <div class="grid2" style="margin-top:12px">
      <div class="card"><p class="ct">Mapa de dificultad · prácticas autodeclaradas</p><table class="aca-t"><thead><tr><th>Ejercicio</th><th>Lo intentaron</th><th>Intentos medios</th><th>No lo superan</th></tr></thead><tbody>${r.ejercicios.map(x => `<tr><td><b>${esc(x.titulo)}</b><br><small class="muted">${esc(x.sesion)} · ${esc(x.id)}</small></td><td>${x.intentaron}</td><td>${x.intentosMedios}</td><td>${calor(x.tasaFallo)}</td></tr>`).join('') || '<tr><td class="muted">Sin intentos registrados</td></tr>'}</tbody></table></div>
      <div class="card"><p class="ct">Mapa de dificultad · preguntas</p><table class="aca-t"><thead><tr><th>Pregunta</th><th>Estudiantes</th><th>Intentos medios</th><th>A la primera</th><th>Al final</th></tr></thead><tbody>${r.preguntas.map(x => `<tr><td>${esc(x.id)}<br><small class="muted">${esc(x.sesion)}</small></td><td>${x.estudiantes}</td><td>${x.intentosMedios}</td><td>${calor(x.aciertoPrimera, true)}</td><td>${calor(x.acierto, true)}</td></tr>`).join('') || '<tr><td class="muted">Sin respuestas registradas</td></tr>'}</tbody></table>
        <p class="ct" style="margin-top:14px">Consultas a Nexa por sesión</p><table class="aca-t"><tbody>${r.nexus.map(x => `<tr><td><b>${esc(x.clave)}</b> ${esc(x.titulo)}</td><td>${x.estudiantes} de ${x.abiertas} estudiantes</td><td><small class="muted">${x.consultas} consultas</small></td></tr>`).join('') || '<tr><td class="muted">Sin consultas registradas</td></tr>'}</tbody></table></div>
    </div>
    <div class="card" style="margin-top:12px"><p class="ct">Nexa Analytics · recomendaciones</p><p class="cs">Reglas sobre métricas agregadas. Solo se recomienda con al menos ${r.muestraMinima} estudiantes por elemento; cada recomendación indica su muestra (n).</p>
      <div class="aca-rec">${r.recomendaciones.map(x => `<div><span class="tag t-info">${esc(x.tipo)}</span><span>${esc(x.texto)} <small class="muted">· n = ${x.n}</small></span></div>`).join('') || '<p class="muted">Sin recomendaciones con evidencia suficiente.</p>'}</div>
      <p class="cs" style="margin-top:10px">${esc(r.definiciones.tiempo)} · ${esc(r.definiciones.preguntas)}.</p><p class="cs">Definiciones: activo = ${esc(r.definiciones.activo)} · inactivo = ${esc(r.definiciones.inactivo)} · abandono = ${esc(r.definiciones.abandono)} · terminó lo gratuito = ${esc(r.definiciones.limiteGratis)} · conversión = ${esc(r.definiciones.conversion)}.</p></div>`;
    const leer = () => ({ curso: el.querySelector('#fC').value, modulo: el.querySelector('#fM').value, leccion: el.querySelector('#fL').value, desde: el.querySelector('#fD').value, hasta: el.querySelector('#fH').value });
    el.querySelector('#fOk').onclick = () => { A.filtroA = leer(); analitica(el); };
    el.querySelector('#fC').onchange = () => { A.filtroA = { ...leer(), modulo: '', leccion: '' }; analitica(el); };
    el.querySelector('#fM').onchange = () => { A.filtroA = { ...leer(), leccion: '' }; analitica(el); };
  }

  // ── Cursos ─────────────────────────────────────────────────────────────
  async function cursos(el) {
    if (A.curso) return editorCurso(el, A.curso);
    const r = A.resumen || await pedir('/admin/academy/resumen');
    el.innerHTML = `<div class="card"><div class="aca-row" style="margin-bottom:10px"><p class="ct" style="margin:0">Cursos</p><span class="aca-sp"></span><button class="btn sm pri" id="acaNuevo"><ion-icon name="add-outline"></ion-icon> Nuevo curso</button></div>
      <table class="aca-t"><thead><tr><th>Curso</th><th>Estado</th><th>Versión</th><th>Ventas</th><th></th></tr></thead><tbody>${r.cursos.map(c => {
        const v = r.adquisiciones.filter(a => a._id.curso === c.slug && a._id.estado === 'activa').reduce((s, a) => s + a.n, 0);
        return `<tr><td><b>${esc(c.b?.titulo || c.slug)}</b><br><small class="muted">${esc(c.slug)} · ${esc(c.b?.lenguajeNombre || '')}</small></td><td><span class="tag ${c.estado === 'publicado' ? 't-ok' : 't-mut'}">${esc(c.estado)}</span>${c.prueba ? ' <span class="tag t-warn">prueba</span>' : ''}${c.actualizado > (c.publicadoEn || '') && c.publicadoEn ? ' <span class="tag t-info">cambios sin publicar</span>' : ''}</td><td>v${c.version}<br><small class="muted">${f(c.publicadoEn)}</small></td><td>${v}</td><td><button class="btn sm" data-editar="${esc(c.slug)}">Editar</button></td></tr>`;
      }).join('')}</tbody></table></div>`;
    el.querySelector('#acaNuevo').onclick = () => {
      const d = dlg(`<h3>Nuevo curso</h3><label class="aca-lbl">Identificador (URL)</label><input class="in" id="nS" placeholder="typescript-profesional"><label class="aca-lbl">Título</label><input class="in" id="nT"><label class="aca-lbl">Lenguaje (python, javascript, html-css, typescript, rust, c, cpp, csharp, sql, go, kotlin, swift…)</label><input class="in" id="nL"><label class="chip" style="margin-top:10px"><input type="checkbox" id="nP" checked> Contenido de prueba (no sale en producción)</label><div class="aca-row" style="margin-top:14px"><span class="aca-sp"></span><button class="btn" data-x>Cancelar</button><button class="btn pri" id="nOk">Crear</button></div><div id="nE"></div>`);
      d.querySelector('#nOk').onclick = async () => { try { await pedir('/admin/academy/cursos', { method: 'POST', body: { slug: d.querySelector('#nS').value.trim(), titulo: d.querySelector('#nT').value, lenguaje: d.querySelector('#nL').value.trim(), prueba: d.querySelector('#nP').checked } }); d.remove(); A.curso = d.querySelector('#nS').value.trim(); toast('Curso creado'); abrir(); } catch (e) { d.querySelector('#nE').innerHTML = errores(e); } };
    };
    el.querySelectorAll('[data-editar]').forEach(b => b.onclick = () => { A.curso = b.dataset.editar; cursos(el); });
  }

  async function editorCurso(el, slug) {
    el.innerHTML = '<div class="skel" style="height:300px"></div>';
    let d; try { d = A.datos = await pedir(`/admin/academy/cursos/${encodeURIComponent(slug)}`); } catch (e) { el.innerHTML = errores(e); return; }
    const c = d.curso, b = c.b || {};
    const mods = d.modulos, ses = d.sesiones;
    el.innerHTML = `<div class="card" style="margin-bottom:12px"><div class="aca-row"><button class="btn sm" id="acaAtras"><ion-icon name="chevron-back"></ion-icon> Cursos</button><b style="font-size:1.05rem">${esc(b.titulo)}</b><span class="tag t-mut">v${c.version}</span><span class="tag ${c.estado === 'publicado' ? 't-ok' : 't-mut'}">${esc(c.estado)}</span>${c.prueba ? '<span class="tag t-warn">prueba</span>' : ''}${d.cambiosSinPublicar ? '<span class="tag t-info">cambios sin publicar</span>' : ''}<span class="aca-sp"></span>
        <a class="btn sm" href="../public/academy.html?c=${encodeURIComponent(slug)}" target="_blank" rel="noopener">Ver como estudiante</a>
        <button class="btn sm" id="acaEst">Estadísticas</button>${c.estado === 'publicado' ? `<button class="btn sm warn" id="acaArch">Retirar del catálogo</button>` : c.p ? `<button class="btn sm" id="acaRep">Volver al catálogo</button>` : ''}<button class="btn sm pri" id="acaPub"><ion-icon name="rocket-outline"></ion-icon> Publicar versión ${c.version + 1}</button></div><div id="acaPubR"></div></div>
      <div class="grid2" style="margin-bottom:12px">
        <div class="card"><p class="ct">Datos del curso</p>
          <label class="aca-lbl">Título</label><input class="in" id="cT" value="${esc(b.titulo)}">
          <label class="aca-lbl">Subtítulo</label><input class="in" id="cS" value="${esc(b.subtitulo)}">
          <label class="aca-lbl">Sesiones gratis del primer módulo</label><input class="in" id="cG" type="number" min="0" max="20" value="${b.leccionesGratis ?? 3}">
          <label class="aca-lbl">Certificado: nota mínima (%)</label><input class="in" id="cN" type="number" min="50" max="100" value="${b.certificacion?.notaMinima ?? 80}">
          <label class="aca-lbl">Proyectos de módulo para certificar</label><select class="in" id="cPM">${['ninguno', 'entregados', 'aprobados'].map(x => `<option${b.certificacion?.proyectosModulo === x ? ' selected' : ''}>${x}</option>`).join('')}</select>
          <label class="chip" style="margin-top:10px"><input type="checkbox" id="cPF"${b.certificacion?.proyectoFinal !== false ? ' checked' : ''}> Proyecto final obligatorio</label>
          <label class="chip" style="margin-top:10px"><input type="checkbox" id="cPr"${c.prueba ? ' checked' : ''}> Contenido de prueba</label>
          <div class="aca-row" style="margin-top:12px"><button class="btn sm" id="cJson">Editar todo (JSON)</button><span class="aca-sp"></span><button class="btn sm pri" id="cG2">Guardar borrador</button></div><div id="cE"></div></div>
        <div class="card"><div class="aca-row"><p class="ct" style="margin:0">Archivos privados (${d.media.length})</p><span class="aca-sp"></span><label class="btn sm"><ion-icon name="cloud-upload-outline"></ion-icon> Subir<input type="file" id="mF" multiple hidden></label><label class="btn sm">Carpeta<input type="file" id="mD" webkitdirectory hidden></label></div>
          <p class="cs">Audio (ElevenLabs), video, subtítulos .vtt, imágenes y recursos. Nunca tienen enlace público: se entregan con URLs firmadas que caducan. En las sesiones se citan por su nombre (p. ej. <code>audio/m01s01.mp3</code>).</p><div id="mP"></div>
          <div style="max-height:300px;overflow:auto"><table class="aca-t"><tbody>${d.media.map(m => `<tr><td><code>${esc(m.nombre)}</code><br><small class="muted">${esc(m.tipo)} · ${kb(m.tamano)}</small></td><td style="text-align:right"><button class="btn sm" data-ver="${m._id}">Ver</button> <button class="btn sm bad" data-borrar-m="${m._id}">Borrar</button></td></tr>`).join('') || '<tr><td class="muted">Sin archivos</td></tr>'}</tbody></table></div></div>
      </div>
      <div class="card"><div class="aca-row" style="margin-bottom:8px"><p class="ct" style="margin:0">Temario (${mods.filter(m => !m.eliminado).length} módulos · ${ses.filter(s => !s.eliminado).length} sesiones)</p><span class="aca-sp"></span><button class="btn sm" id="nuevoMod"><ion-icon name="add-outline"></ion-icon> Módulo</button></div>
        ${mods.map((m, i) => `<div class="aca-mod"><div><b class="${m.eliminado ? 'del' : ''}">${esc(m.clave)} · ${esc(m.b?.titulo)}</b>${m.b?.nivel ? `<span class="tag t-mut">${esc(m.b.nivel)}</span>` : ''}${m.b?.evaluacion ? `<span class="tag t-info">evaluación · ${m.b.evaluacion.preguntas?.length || 0} preg.</span>` : ''}${m.b?.proyecto ? '<span class="tag t-mut">proyecto</span>' : ''}<span class="aca-sp"></span>
          <button class="btn sm" data-sub-m="${i}" title="Subir">↑</button><button class="btn sm" data-baj-m="${i}" title="Bajar">↓</button><button class="btn sm" data-ed-m="${esc(m.clave)}">Editar</button><button class="btn sm" data-nueva-s="${esc(m.clave)}">+ Sesión</button>${m.eliminado ? '' : `<button class="btn sm bad" data-del-m="${esc(m.clave)}">Quitar</button>`}</div>
          <ul>${ses.filter(s => s.moduloClave === m.clave).map((s, j, arr) => `<li class="${s.eliminado ? 'del' : ''}"><code>${esc(s.clave)}</code> ${esc(s.b?.titulo)} <small class="muted">${s.b?.duracionMin || 0} min${s.b?.narracion?.audio ? ' · audio' : ''}${s.b?.animacion ? ' · animación' : ''}${s.b?.gratis === true ? ' · gratis' : ''}${!s.p ? ' · nueva' : ''}</small><span class="aca-sp"></span><button class="btn sm" data-sub-s="${esc(m.clave)}:${j}">↑</button><button class="btn sm" data-baj-s="${esc(m.clave)}:${j}">↓</button><button class="btn sm" data-ed-s="${esc(s.clave)}">Editar</button>${s.eliminado ? '' : `<button class="btn sm bad" data-del-s="${esc(s.clave)}">Quitar</button>`}</li>`).join('')}</ul></div>`).join('')}</div>`;
    const base = `/admin/academy/cursos/${encodeURIComponent(slug)}`;
    el.querySelector('#acaAtras').onclick = () => { A.curso = null; cursos(el); };
    el.querySelector('#acaPub').onclick = async () => { if (!confirm(`¿Publicar la versión ${c.version + 1}? Los estudiantes verán el contenido actual del borrador.`)) return; try { const r = await pedir(`${base}/publicar`, { method: 'POST', body: {} }); el.querySelector('#acaPubR').innerHTML = `<div class="aca-okk">Publicada la versión ${r.version}: ${r.modulos} módulos, ${r.sesiones} sesiones.</div>`; toast('Versión publicada'); setTimeout(() => editorCurso(el, slug), 1200); } catch (e) { el.querySelector('#acaPubR').innerHTML = errores(e); } };
    el.querySelector('#acaArch')?.addEventListener('click', async () => { if (!confirm('Retirar del catálogo: deja de venderse y de listarse. Quien lo compró lo conserva.')) return; await pedir(`${base}/estado`, { method: 'POST', body: { estado: 'archivado' } }); editorCurso(el, slug); });
    el.querySelector('#acaRep')?.addEventListener('click', async () => { await pedir(`${base}/estado`, { method: 'POST', body: { estado: 'publicado' } }); editorCurso(el, slug); });
    el.querySelector('#acaEst').onclick = async () => { const s = await pedir(`${base}/estadisticas`); dlg(`<h3>Estadísticas · ${s.estudiantes} estudiantes</h3><table class="aca-t"><thead><tr><th>Módulo</th><th>Intentaron</th><th>Aprobaron</th><th>Media</th></tr></thead><tbody>${s.porModulo.map(m => `<tr><td>${esc(m.titulo)}</td><td>${m.intentaron}</td><td>${m.aprobaron}</td><td>${m.media ?? '—'}</td></tr>`).join('')}</tbody></table><h4>Sesiones</h4><table class="aca-t"><thead><tr><th>Sesión</th><th>Abiertas</th><th>Completadas</th></tr></thead><tbody>${s.porSesion.map(x => `<tr><td>${esc(x.clave)} ${esc(x.titulo)}</td><td>${x.abiertas}</td><td>${x.completadas}</td></tr>`).join('')}</tbody></table><button class="btn" data-x style="margin-top:10px">Cerrar</button>`); };
    const guardarCurso = async datos => { try { await pedir(base, { method: 'PUT', body: { datos, prueba: el.querySelector('#cPr').checked } }); toast('Borrador guardado'); editorCurso(el, slug); } catch (e) { el.querySelector('#cE').innerHTML = errores(e); } };
    el.querySelector('#cG2').onclick = () => guardarCurso({ ...b, titulo: el.querySelector('#cT').value, subtitulo: el.querySelector('#cS').value, leccionesGratis: Number(el.querySelector('#cG').value), certificacion: { ...(b.certificacion || {}), notaMinima: Number(el.querySelector('#cN').value), proyectosModulo: el.querySelector('#cPM').value, proyectoFinal: el.querySelector('#cPF').checked } });
    el.querySelector('#cJson').onclick = () => editorJSON('Curso (borrador)', b, guardarCurso);
    // Archivos
    const subir = async (files, quitarRaiz) => {
      const p = el.querySelector('#mP'); let n = 0;
      for (const file of files) {
        const nombre = quitarRaiz && file.webkitRelativePath ? file.webkitRelativePath.split('/').slice(1).join('/') : file.name;
        p.innerHTML = `<div class="aca-okk">Subiendo ${++n}/${files.length}: ${esc(nombre)}</div>`;
        const r = await fetchAdmin(`${API}${base}/media?nombre=${encodeURIComponent(nombre)}`, { method: 'POST', headers: { 'x-admin-token': S.token, 'Content-Type': file.type || 'application/octet-stream' }, body: file });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { p.innerHTML = `<div class="aca-err">${esc(nombre)}: ${esc(j.error || r.status)}</div>`; return; }
      }
      toast(`${files.length} archivo(s) subidos`); editorCurso(el, slug);
    };
    el.querySelector('#mF').onchange = e => subir([...e.target.files], false);
    el.querySelector('#mD').onchange = e => subir([...e.target.files], true);
    el.querySelectorAll('[data-ver]').forEach(x => x.onclick = async () => { const r = await pedir(`/admin/academy/media/${x.dataset.ver}/ver`); window.open(API + r.url, '_blank', 'noopener'); });
    el.querySelectorAll('[data-borrar-m]').forEach(x => x.onclick = async () => { if (!confirm('¿Borrar este archivo? El servidor protegerá los recursos utilizados en sesiones.')) return; try { await pedir(`/admin/academy/media/${x.dataset.borrarM}`, { method: 'DELETE' }); editorCurso(el, slug); } catch (e) { toast(e.message); } });
    // Módulos y sesiones
    const ordenMods = () => mods.map(m => m.clave);
    const ordenSes = mc => ses.filter(s => s.moduloClave === mc).map(s => s.clave);
    const mover = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return null; [arr[i], arr[j]] = [arr[j], arr[i]]; return arr; };
    el.querySelectorAll('[data-sub-m],[data-baj-m]').forEach(x => x.onclick = async () => { const o = mover(ordenMods(), Number(x.dataset.subM ?? x.dataset.bajM), x.dataset.subM != null ? -1 : 1); if (o) { await pedir(`${base}/orden`, { method: 'PUT', body: { modulos: o } }); editorCurso(el, slug); } });
    el.querySelectorAll('[data-sub-s],[data-baj-s]').forEach(x => x.onclick = async () => { const [mc, j] = (x.dataset.subS ?? x.dataset.bajS).split(':'); const o = mover(ordenSes(mc), Number(j), x.dataset.subS != null ? -1 : 1); if (o) { await pedir(`${base}/orden`, { method: 'PUT', body: { sesiones: { [mc]: o } } }); editorCurso(el, slug); } });
    el.querySelectorAll('[data-del-m]').forEach(x => x.onclick = async () => { if (!confirm('El módulo y sus sesiones desaparecen al publicar la próxima versión.')) return; await pedir(`${base}/modulos/${x.dataset.delM}`, { method: 'DELETE' }); editorCurso(el, slug); });
    el.querySelectorAll('[data-del-s]').forEach(x => x.onclick = async () => { await pedir(`${base}/sesiones/${x.dataset.delS}`, { method: 'DELETE' }); editorCurso(el, slug); });
    el.querySelectorAll('[data-ed-m]').forEach(x => x.onclick = () => { const m = mods.find(y => y.clave === x.dataset.edM); editorJSON(`Módulo ${m.clave} (borrador · incluye evaluación y proyecto)`, m.b, async datos => { try { await pedir(`${base}/modulos/${m.clave}`, { method: 'PUT', body: { datos } }); toast('Módulo guardado'); editorCurso(el, slug); return true; } catch (e) { return e; } }); });
    el.querySelectorAll('[data-ed-s]').forEach(x => x.onclick = async () => { const s = (await pedir(`${base}/sesiones/${x.dataset.edS}`)).sesion; editorJSON(`Sesión ${s.clave} (borrador)`, s.b, async datos => { try { await pedir(`${base}/sesiones/${s.clave}`, { method: 'PUT', body: { modulo: s.moduloClave, datos } }); toast('Sesión guardada'); editorCurso(el, slug); return true; } catch (e) { return e; } }); });
    el.querySelector('#nuevoMod').onclick = () => { const clave = prompt('Clave del nuevo módulo (p. ej. m21):'); if (!clave) return; editorJSON(`Nuevo módulo ${clave}`, { orden: mods.length + 1, titulo: '', nivel: '', descripcion: '', proyecto: null, evaluacion: { titulo: 'Evaluación del módulo', notaAprobar: 70, intentosMax: 3, minutos: 20, preguntas: [] } }, async datos => { try { await pedir(`${base}/modulos/${encodeURIComponent(clave)}`, { method: 'PUT', body: { datos } }); editorCurso(el, slug); return true; } catch (e) { return e; } }); };
    el.querySelectorAll('[data-nueva-s]').forEach(x => x.onclick = () => { const mc = x.dataset.nuevaS; const clave = prompt('Clave de la nueva sesión (p. ej. m01s07):'); if (!clave) return; editorJSON(`Nueva sesión ${clave}`, { orden: ordenSes(mc).length + 1, titulo: '', resumen: '', duracionMin: 10, narracion: { audio: '', subtitulos: '', transcripcion: '' }, animacion: null, bloques: [{ tipo: 'texto', md: '' }] }, async datos => { try { await pedir(`${base}/sesiones/${encodeURIComponent(clave)}`, { method: 'PUT', body: { modulo: mc, datos } }); editorCurso(el, slug); return true; } catch (e) { return e; } }); });
  }
  function editorJSON(titulo, valor, guardar) {
    const d = dlg(`<h3>${esc(titulo)}</h3><p class="cs">Formato documentado en docs/academy.md. Las preguntas guardan su respuesta aquí; los estudiantes nunca la reciben.</p><textarea class="aca-json" spellcheck="false">${esc(JSON.stringify(valor, null, 2))}</textarea><div id="jE"></div><div class="aca-row" style="margin-top:10px"><span class="aca-sp"></span><button class="btn" data-x>Cancelar</button><button class="btn pri" id="jOk">Guardar borrador</button></div>`);
    d.querySelector('#jOk').onclick = async () => {
      let v; try { v = JSON.parse(d.querySelector('textarea').value); } catch (e) { d.querySelector('#jE').innerHTML = `<div class="aca-err">JSON no válido: ${esc(e.message)}</div>`; return; }
      const r = await guardar(v); if (r === true || r === undefined) d.remove(); else d.querySelector('#jE').innerHTML = errores(r);
    };
  }

  // ── Importación ────────────────────────────────────────────────────────
  function importar(el) {
    el.innerHTML = `<div class="card"><p class="ct">Importar contenido (JSON «lurveta-academy@1»)</p>
      <p class="cs">1) Crea el curso o importa una vez sin módulos; 2) sube los archivos (botón «Carpeta» del curso conserva las rutas); 3) <b>Simular</b> para ver errores sesión por sesión; 4) Importar. Solo escribe el borrador: publica cuando lo revises. Ejemplo: <code>academy/importacion/ejemplo-python.json</code>.</p>
      <div class="aca-row"><label class="btn sm"><ion-icon name="document-outline"></ion-icon> Elegir archivo .json<input type="file" id="iF" accept=".json,application/json" hidden></label><select class="in" id="iM" style="width:auto"><option value="fusionar">Fusionar (añade y actualiza)</option><option value="reemplazar">Reemplazar (lo que no venga se quita al publicar)</option></select><span class="aca-sp"></span><button class="btn sm" id="iS">Simular</button><button class="btn sm pri" id="iI">Importar</button></div>
      <textarea class="aca-json" id="iT" placeholder='{ "formato": "lurveta-academy@1", "curso": { … }, "modulos": [ … ] }' style="margin-top:10px"></textarea><div id="iR"></div></div>`;
    el.querySelector('#iF').onchange = async e => { el.querySelector('#iT').value = await e.target.files[0].text(); };
    const correr = async simular => {
      let paquete; try { paquete = JSON.parse(el.querySelector('#iT').value); } catch (e) { el.querySelector('#iR').innerHTML = `<div class="aca-err">JSON no válido: ${esc(e.message)}</div>`; return; }
      const r = await api('/admin/academy/importar', { method: 'POST', body: { paquete, simular, modo: el.querySelector('#iM').value } });
      const d = r.d || {};
      el.querySelector('#iR').innerHTML = d.success ? `<div class="aca-okk">${simular ? 'Simulación correcta' : 'Importado al borrador'}: ${d.resumen.modulos} módulos, ${d.resumen.sesiones} sesiones, ${d.resumen.preguntas} preguntas${d.resumen.sesionesNuevas != null ? ` (${d.resumen.sesionesNuevas} sesiones nuevas)` : ''}.${d.avisos?.length ? `<br>Avisos: ${d.avisos.map(a => esc(a.mensaje)).join(' · ')}` : ''}</div>` : errores({ d, message: d.error || 'Error' });
    };
    el.querySelector('#iS').onclick = () => correr(true);
    el.querySelector('#iI').onclick = () => correr(false);
  }

  // ── Proyectos, revisión, compras, certificados, incidencias, rutas ─────
  async function entregas(el, estado = 'pendiente') {
    const r = await pedir(`/admin/academy/entregas?estado=${estado}`);
    el.innerHTML = `<div class="card"><div class="aca-row" style="margin-bottom:10px"><p class="ct" style="margin:0">Proyectos entregados</p><span class="aca-sp"></span>${['pendiente', 'aprobada', 'rechazada'].map(x => `<button class="chip${x === estado ? ' on' : ''}" data-e="${x}">${x}</button>`).join('')}</div>
      <table class="aca-t"><thead><tr><th>Estudiante</th><th>Curso / proyecto</th><th>Entrega</th><th></th></tr></thead><tbody>${r.entregas.map(e => `<tr><td>@${esc(e.usuario)}<br><small class="muted">${f(e.fecha)}</small></td><td>${esc(e.cursoSlug)}<br><b>${e.moduloClave === 'final' ? 'Proyecto final' : esc(e.moduloClave)}</b></td><td>${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">${esc(e.url)}</a>` : ''}${e.codigo ? `<details><summary>Código (${e.codigo.length} car.)</summary><pre style="white-space:pre-wrap;max-height:240px;overflow:auto">${esc(e.codigo)}</pre></details>` : ''}${e.texto ? `<p class="muted">${esc(e.texto)}</p>` : ''}${e.comentario ? `<p><i>${esc(e.comentario)}</i></p>` : ''}</td><td>${e.estado === 'pendiente' ? `<input class="in" data-nota="${e._id}" type="number" min="0" max="100" placeholder="Nota" style="width:80px"><textarea class="in" data-com="${e._id}" placeholder="Comentario" style="margin-top:4px"></textarea><div class="aca-row" style="margin-top:4px"><button class="btn sm ok" data-ap="${e._id}">Aprobar</button><button class="btn sm bad" data-re="${e._id}">Pedir cambios</button></div>` : `${esc(e.estado)}${e.nota != null ? ` · ${e.nota}` : ''}<br><small class="muted">@${esc(e.revisor)}</small>`}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nada por aquí</td></tr>'}</tbody></table></div>`;
    el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => entregas(el, b.dataset.e));
    const revisar = async (id, estado) => { try { await pedir(`/admin/academy/entregas/${id}`, { method: 'PUT', body: { estado, nota: el.querySelector(`[data-nota="${id}"]`).value || null, comentario: el.querySelector(`[data-com="${id}"]`).value } }); toast('Revisado'); entregas(el, estado === 'aprobada' ? 'pendiente' : 'pendiente'); } catch (e) { toast(e.message, 'bad'); } };
    el.querySelectorAll('[data-ap]').forEach(b => b.onclick = () => revisar(b.dataset.ap, 'aprobada'));
    el.querySelectorAll('[data-re]').forEach(b => b.onclick = () => revisar(b.dataset.re, 'rechazada'));
  }
  async function intentos(el) {
    const r = await pedir('/admin/academy/intentos');
    el.innerHTML = `<div class="card"><p class="ct">Evaluaciones con preguntas de código</p><p class="cs">El código del estudiante no se ejecuta en el servidor: lo revisa una persona y asigna los puntos.</p>${r.intentos.map(i => `<div class="aca-mod"><div><b>@${esc(i.usuario)}</b> · ${esc(i.moduloClave)} · ${f(i.enviadoEn)}</div><ul>${Object.entries(i.detalle).filter(([, v]) => v.revision).map(([q, v]) => `<li style="display:block"><b>${esc(q)}</b> (máx. ${v.max})<pre style="white-space:pre-wrap">${esc(i.respuestas[q] || '')}</pre><input class="in" type="number" min="0" max="${v.max}" data-i="${i._id}" data-q="${esc(q)}" placeholder="Puntos" style="width:100px"></li>`).join('')}</ul><div style="padding:0 10px 10px"><button class="btn sm pri" data-guardar="${i._id}">Guardar corrección</button></div></div>`).join('') || '<p class="muted">Nada por revisar</p>'}</div>`;
    el.querySelectorAll('[data-guardar]').forEach(b => b.onclick = async () => { const puntos = Object.fromEntries([...el.querySelectorAll(`[data-i="${b.dataset.guardar}"]`)].map(x => [x.dataset.q, Number(x.value) || 0])); try { const x = await pedir(`/admin/academy/intentos/${b.dataset.guardar}`, { method: 'PUT', body: { puntos } }); toast(`Nota ${x.nota} %`); intentos(el); } catch (e) { toast(e.message, 'bad'); } });
  }
  async function compras(el) {
    const q = A.filtroC || {};
    const r = await pedir(`/admin/academy/compras?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`);
    const fin = typeof can === 'function' ? can('finanzas') : true;
    el.innerHTML = `<div class="card" style="margin-bottom:12px"><div class="aca-row"><input class="in" id="cU" placeholder="@usuario" value="${esc(q.usuario || '')}" style="width:160px"><input class="in" id="cC" placeholder="curso" value="${esc(q.curso || '')}" style="width:200px"><select class="in" id="cE" style="width:auto"><option value="">Todos</option>${['activa', 'pendiente', 'reembolsoPendiente', 'reembolsada', 'suspendida'].map(x => `<option${q.estado === x ? ' selected' : ''}>${x}</option>`).join('')}</select><button class="btn sm" id="cBus">Filtrar</button><span class="aca-sp"></span>${fin ? '<button class="btn sm" id="cCor">Dar acceso de cortesía</button>' : ''}</div></div>
      <div class="card" style="overflow:auto"><table class="aca-t"><thead><tr><th>Usuario</th><th>Curso</th><th>Estado</th><th>Cobro</th><th>Fecha</th><th></th></tr></thead><tbody>${r.adquisiciones.map(a => `<tr><td>@${esc(a.usuario)}</td><td>${esc(a.cursoSlug)}</td><td><span class="tag ${a.estado === 'activa' ? 't-ok' : a.estado === 'suspendida' ? 't-warn' : 't-mut'}">${esc(a.estado)}</span> <small class="muted">${esc(a.origen)}</small>${a.nota ? `<br><small class="muted">${esc(a.nota)}</small>` : ''}</td><td>${a.uc} Lurs<br><small class="muted">${a.cobro?.deCompradas || 0} comprados · ${a.cobro?.deGanadas || 0} ganados</small></td><td>${f(a.fecha)}</td><td>${fin && a.origen === 'compra' && ['activa', 'suspendida', 'reembolsoPendiente'].includes(a.estado) ? `<button class="btn sm warn" data-reem="${a._id}">Reembolsar</button>` : ''}${fin && a.estado === 'activa' ? ` <button class="btn sm" data-sus="${a._id}">Suspender</button>` : ''}${fin && a.estado === 'suspendida' ? ` <button class="btn sm ok" data-act="${a._id}">Reactivar</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Sin resultados</td></tr>'}</tbody></table>
      <p class="ct" style="margin-top:14px">Historial de operaciones (live_transacciones)</p><table class="aca-t"><tbody>${r.movimientos.map(m => `<tr><td>@${esc(m.usuario)}</td><td>${esc(m.planId)}</td><td>${m.monedas} Lurs</td><td>${esc(m.estado)}</td><td><code>${esc(m.ref)}</code></td><td>${f(m.fecha)}</td></tr>`).join('')}</tbody></table></div>`;
    el.querySelector('#cBus').onclick = () => { A.filtroC = { usuario: el.querySelector('#cU').value.trim(), curso: el.querySelector('#cC').value.trim(), estado: el.querySelector('#cE').value }; compras(el); };
    const accion = async (ruta, body) => { try { await pedir(ruta, { method: 'POST', body }); toast('Hecho'); compras(el); } catch (e) { toast(e.message, 'bad'); } };
    el.querySelectorAll('[data-reem]').forEach(b => b.onclick = () => { const nota = prompt('Motivo del reembolso (se devuelven los Lurs tal como se pagaron; el progreso se conserva):'); if (nota) accion(`/admin/academy/compras/${b.dataset.reem}/reembolsar`, { nota }); });
    el.querySelectorAll('[data-sus]').forEach(b => b.onclick = () => { const nota = prompt('Motivo de la suspensión:'); if (nota) accion(`/admin/academy/compras/${b.dataset.sus}/estado`, { estado: 'suspendida', nota }); });
    el.querySelectorAll('[data-act]').forEach(b => b.onclick = () => accion(`/admin/academy/compras/${b.dataset.act}/estado`, { estado: 'activa', nota: 'Revisado' }));
    el.querySelector('#cCor')?.addEventListener('click', () => { const usuario = prompt('@usuario:'); if (!usuario) return; const curso = prompt('Curso (identificador):'); if (!curso) return; const nota = prompt('Motivo:'); if (nota) accion('/admin/academy/cortesia', { usuario, curso, nota }); });
  }
  async function certificados(el) {
    const r = await pedir('/admin/academy/certificados');
    el.innerHTML = `<div class="card" style="overflow:auto"><table class="aca-t"><thead><tr><th>Código</th><th>Estudiante</th><th>Curso</th><th>Nota</th><th>Emitido</th><th></th></tr></thead><tbody>${r.certificados.map(c => `<tr><td><a href="../public/academy.html?cert=${esc(c.codigo)}" target="_blank" rel="noopener"><code>${esc(c.codigo)}</code></a></td><td>@${esc(c.usuario)}</td><td>${esc(c.cursoTitulo)}</td><td>${c.nota} %</td><td>${f(c.emitido)}</td><td>${c.revocado ? `<span class="tag t-bad">revocado</span>` : `<button class="btn sm bad" data-rev="${esc(c.codigo)}">Revocar</button>`}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Aún no hay certificados</td></tr>'}</tbody></table></div>`;
    el.querySelectorAll('[data-rev]').forEach(b => b.onclick = async () => { const motivo = prompt('Motivo de la revocación (se mostrará en la verificación pública):'); if (!motivo) return; try { await pedir(`/admin/academy/certificados/${b.dataset.rev}/revocar`, { method: 'POST', body: { motivo } }); certificados(el); } catch (e) { toast(e.message, 'bad'); } });
  }
  async function incidencias(el, estado = 'abierta') {
    const r = await pedir(`/admin/academy/incidencias?estado=${estado}`);
    el.innerHTML = `<div class="card"><div class="aca-row" style="margin-bottom:10px"><p class="ct" style="margin:0">Incidencias</p><span class="aca-sp"></span>${['abierta', 'resuelta', 'descartada'].map(x => `<button class="chip${x === estado ? ' on' : ''}" data-e="${x}">${x}</button>`).join('')}</div>${r.incidencias.map(i => `<div class="aca-mod"><div><b>@${esc(i.usuario)}</b><span class="tag t-mut">${esc(i.tipo)}</span><small class="muted">${esc(i.cursoSlug)} ${esc(i.leccion)} · ${f(i.fecha)}</small></div><div style="display:block"><p>${esc(i.mensaje)}</p>${i.estado === 'abierta' ? `<textarea class="in" data-r="${i._id}" placeholder="Respuesta (le llega como notificación)"></textarea><div class="aca-row" style="margin-top:6px"><button class="btn sm ok" data-res="${i._id}">Resolver</button><button class="btn sm" data-des="${i._id}">Descartar</button></div>` : `<p class="muted">${esc(i.respuesta)}</p>`}</div></div>`).join('') || '<p class="muted">Nada por aquí</p>'}</div>`;
    el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => incidencias(el, b.dataset.e));
    const cambiar = async (id, estado) => { await pedir(`/admin/academy/incidencias/${id}`, { method: 'PUT', body: { estado, respuesta: el.querySelector(`[data-r="${id}"]`).value } }); incidencias(el); };
    el.querySelectorAll('[data-res]').forEach(b => b.onclick = () => cambiar(b.dataset.res, 'resuelta'));
    el.querySelectorAll('[data-des]').forEach(b => b.onclick = () => cambiar(b.dataset.des, 'descartada'));
  }
  async function rutas(el) {
    const r = await pedir('/admin/academy/rutas');
    el.innerHTML = `<div class="card"><p class="ct">Rutas de aprendizaje</p><p class="cs">Lista ordenada de cursos por objetivo. Vacío = rutas por defecto.</p><textarea class="aca-json" id="rT" style="min-height:220px">${esc(JSON.stringify(r.rutas || [{ id: 'web', titulo: 'Desarrollo web', descripcion: '', cursos: ['html-css-profesional', 'javascript-cero-avanzado'] }], null, 2))}</textarea><div class="aca-row" style="margin-top:8px"><span class="aca-sp"></span><button class="btn sm pri" id="rG">Guardar</button></div></div>`;
    el.querySelector('#rG').onclick = async () => { try { await pedir('/admin/academy/rutas', { method: 'PUT', body: { rutas: JSON.parse(el.querySelector('#rT').value) } }); toast('Rutas guardadas'); } catch (e) { toast(e.message, 'bad'); } };
  }

  window.AcademyAdmin = { abrir };
})();
