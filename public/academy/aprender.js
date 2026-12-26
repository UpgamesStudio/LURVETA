/* Lurveta Academy · entorno de aprendizaje.
   Sesión (animación + narración + subtítulos + transcripción + contenido), editor con
   resaltado, consola, ejercicios de práctica, preguntas corregidas en el servidor, marcadores,
   reanudación, modo concentración y Nexa como tutor. */
(function () {
  'use strict';
  const T = window.AcademyTexto, esc = T.esc;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const App = () => window.AcademyApp;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmtT = s => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const norm = s => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n+$/, '');
  const leerLS = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const guardarLS = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const I = n => App().ico(n);
  const IC = {
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', marca: '<path d="M6 3.5h12v17l-6-4-6 4z"/>', foco: '<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/><circle cx="12" cy="12" r="2.5"/>',
    codigo: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12"/>', nexus: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
    run: '<path d="M7 5v14l12-7z" fill="currentColor" stroke="none"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>', atras10: '<path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4"/><text x="12" y="15.5" font-size="7" text-anchor="middle" fill="currentColor" stroke="none" font-family="sans-serif">10</text>',
    vol: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>', mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
    cc: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M10 10.3a2.3 2.3 0 1 0 0 3.4M16.5 10.3a2.3 2.3 0 1 0 0 3.4"/>', trans: '<path d="M5 6h14M5 10h14M5 14h9M5 18h6"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    enviar: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>', copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>', abrir: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    llama: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 1.8 1.2 2.8 2.3 3.2C10.6 9 11 6 12 3z"/>', paso: '<path d="M6 6l8 6-8 6zM18 6v12"/>', pasoAtras: '<path d="M18 6l-8 6 8 6zM6 6v12"/>',
    pista: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>', limpiar: '<path d="M5 7h14M10 11v6M14 11v6M6.5 7l1 13h9l1-13M9.5 7V4h5v3"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  };
  const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;

  let E = null;   // estado de la sesión abierta
  function salir() {
    if (!E) return;
    guardarPos(true);
    E.editor?.guardar();
    E.rep?.destruir();
    window.AcademyEjecutor?.cancelar();
    E.limpiezas.forEach(f => f());
    document.body.classList.remove('ac-modo-aprender', 'ac-focus');
    $('.ac-apr-barra')?.remove(); $('.ac-fab')?.remove(); $('.ac-velo')?.remove();
    E = null;
  }

  async function abrir(m, slug, clave, { volver }) {
    salir();
    document.body.classList.add('ac-modo-aprender');
    m.innerHTML = `<div style="padding:24px var(--ac-gut)"><div class="ac-skel" style="height:56px"></div><div class="ac-skel" style="height:360px;margin-top:14px"></div></div>`;
    const yo = E = { slug, clave, limpiezas: [], volver, ultimaPos: 0, ejActivo: null, pistas: {}, ultimoError: '', ultimoCodigo: '' };
    const api = App().api;
    const [res, curso] = await Promise.all([
      api(`/academy/cursos/${encodeURIComponent(slug)}/sesiones/${encodeURIComponent(clave)}`).then(d => ({ d })).catch(e => ({ e })),
      App().S.curso?.curso?.slug === slug ? Promise.resolve(App().S.curso) : api(`/academy/cursos/${encodeURIComponent(slug)}`).catch(() => null),
    ]);
    if (E !== yo) return;
    if (curso) App().S.curso = curso;
    E.curso = curso;
    if (res.e) return res.e.status === 402 ? bloqueada(m, slug, res.e.datos, curso) : (m.innerHTML = `<div class="ac-bloqueo"><h2>No se pudo abrir la sesión</h2><p>${esc(res.e.message)}</p><a class="ac-btn" href="?c=${encodeURIComponent(slug)}" data-nav>Volver al curso</a></div>`);
    E.d = res.d;
    pintarSesion(m);
  }

  // ── Barra superior de la sesión ──────────────────────────────────────
  function barra({ titulo, sub, pos, conBanco }) {
    $('.ac-apr-barra')?.remove();
    const b = document.createElement('header');
    b.className = 'ac-apr-barra';
    b.innerHTML = `<button class="ac-ico" type="button" data-a="volver" aria-label="Volver al curso">${I('volver')}</button>
      <button class="ac-ico" type="button" data-a="temario" aria-label="Temario">${ic('menu')}</button>
      <div class="tit"><small>${esc(sub)}</small><b>${esc(titulo)}</b></div>
      ${pos ? `<span class="pos">${pos}</span>` : ''}
      ${E.d?.sesionIniciada ? `<button class="ac-ico" type="button" data-a="marca" aria-pressed="${!!E.d.progreso?.marcada}" aria-label="Guardar en marcadores">${ic('marca')}</button>` : ''}
      <button class="ac-ico solo-ancho" type="button" data-a="foco" aria-pressed="false" aria-label="Modo concentración">${ic('foco')}</button>
      ${conBanco ? `<button class="ac-ico solo-ancho" type="button" data-a="banco" aria-pressed="true" aria-label="Mostrar u ocultar el editor">${ic('codigo')}</button>` : ''}
      <button class="ac-ico" type="button" data-lv-mode aria-label="Cambiar tema"></button>`;
    document.body.appendChild(b);
    b.querySelector('[data-a=volver]').onclick = () => App().ir(`?c=${encodeURIComponent(E.slug)}`);
    b.querySelector('[data-a=temario]').onclick = abrirTemario;
    b.querySelector('[data-lv-mode]').onclick = () => window.LurvetaAppearance?.toggle();
    window.LurvetaAppearance?.set?.(window.LurvetaAppearance.get());
    b.querySelector('[data-a=foco]').onclick = e => { const on = document.body.classList.toggle('ac-focus'); e.currentTarget.setAttribute('aria-pressed', String(on)); };
    b.querySelector('[data-a=banco]')?.addEventListener('click', e => { const on = !$('.ac-apr').classList.toggle('sin-banco'); e.currentTarget.setAttribute('aria-pressed', String(on)); });
    b.querySelector('[data-a=marca]')?.addEventListener('click', async e => {
      const btn = e.currentTarget, activo = btn.getAttribute('aria-pressed') !== 'true';
      try { await App().api(`/academy/cursos/${encodeURIComponent(E.slug)}/sesiones/${encodeURIComponent(E.clave)}/marcador`, { method: 'POST', body: { activo } }); btn.setAttribute('aria-pressed', String(activo)); App().toast(activo ? 'Guardada en tus marcadores' : 'Quitada de tus marcadores'); }
      catch (err) { App().toast(err.message, true); }
    });
  }
  function temarioHTML() {
    const c = E.curso; if (!c) return '<p class="ac-muted" style="padding:10px">Temario no disponible</p>';
    const marc = new Set(c.progreso?.marcadores || []);
    return c.temario.map(mod => `<h4>${esc(mod.titulo)}</h4>${mod.sesiones.map(s => `<a href="?c=${encodeURIComponent(c.curso.slug)}&s=${encodeURIComponent(s.clave)}" data-nav${s.clave === E.clave ? ' aria-current="page"' : ''}>${s.completada ? I('okc').replace('<svg', '<svg class="ok"') : s.bloqueada ? I('candado') : I('circulo')}<span>${esc(s.titulo)}${marc.has(s.clave) ? ' · ★' : ''}</span></a>`).join('')}`).join('');
  }
  function abrirTemario() {
    const nav = $('.ac-apr-nav');
    if (matchMedia('(min-width: 1280px)').matches && nav) { const oculto = $('.ac-apr').classList.toggle('sin-nav'); guardarLS('ac_temario', oculto ? '0' : '1'); return; }
    const c = document.createElement('nav'); c.className = 'ac-apr-nav cajon'; c.setAttribute('aria-label', 'Temario'); c.innerHTML = temarioHTML();
    const v = document.createElement('div'); v.className = 'ac-velo';
    const cerrar = () => { c.remove(); v.remove(); };
    v.onclick = cerrar; c.addEventListener('click', e => { if (e.target.closest('a')) cerrar(); });
    document.body.append(v, c);
    c.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
  }

  // ── Sesión bloqueada: interfaz contextual, sin interrumpir más de la cuenta ──
  function bloqueada(m, slug, d, curso) {
    const o = d?.opciones || {}, ses = d?.sesion || {};
    barra({ titulo: ses.titulo || 'Sesión', sub: curso?.curso?.titulo || '', pos: d?.posicion ? `${d.posicion.indice}/${d.posicion.total}` : '' });
    const mensual = (o.planes || []).find(p => p.id === 'pase30'), anual = (o.planes || []).find(p => p.id === 'pase365');
    m.innerHTML = `<div style="padding:0 var(--ac-gut) 80px"><div class="ac-bloqueo">
      <div class="candado">${I('candado')}</div>
      <span class="ac-ojo">${esc(d?.modulo?.titulo || '')}</span>
      <h2>${esc(ses.titulo || 'Sesión del curso completo')}</h2>
      <p>${ses.resumen ? esc(ses.resumen) : 'Has terminado la parte gratuita. Sigue aprendiendo con el mismo editor, Nexa y todo el curso.'}</p>
      ${o.estadoAdquisicion === 'suspendida' ? `<div class="ac-fb mal">Tu acceso a este curso está en revisión. Escríbenos desde «Reportar un problema».</div>` : ''}
      <div class="ac-opciones">
        <div class="ac-opcion"><span>Pago único · para siempre</span><b>${App().fmtUC(o.precioUC || 650)} Lurs</b><span>Incluye todas las actualizaciones del curso.</span>
          ${o.sesion ? `<button class="ac-btn pri" type="button" data-comprar>Desbloquear el curso</button>` : `<a class="ac-btn pri" href="${App().loginURL()}">Entrar para desbloquear</a>`}</div>
        ${mensual || anual ? `<div class="ac-opcion"><span>Con Premium mensual o anual</span><b>${mensual ? `US$${String(mensual.usd).replace('.', ',')}` : 'Premium'}<small style="font:500 12px var(--lv-font);color:var(--lv-muted)"> /30 días</small></b><span>Todos los cursos de Academy mientras dure${anual ? ` · anual US$${String(anual.usd).replace('.', ',')}` : ''}.</span>
          <a class="ac-btn" href="./biblioteca.html?plan=1">Ver Premium</a></div>` : ''}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">${d?.anterior ? `<a class="ac-btn sm" href="?c=${encodeURIComponent(slug)}&s=${encodeURIComponent(d.anterior.clave)}" data-nav>${I('volver')} Sesión anterior</a>` : ''}<a class="ac-btn sm" href="?c=${encodeURIComponent(slug)}" data-nav>Ver el temario</a></div>
    </div></div>`;
    m.querySelector('[data-comprar]')?.addEventListener('click', () => App().comprar({ slug, titulo: curso?.curso?.titulo || 'el curso' }, { precioUC: o.precioUC, upcoins: o.upcoins }, () => { App().S.curso = null; abrir(m, slug, E?.clave || ses.clave, { volver: E?.volver }); }));
  }

  // ── Sesión por turnos ────────────────────────────────────────────────
  // Un turno principal a la vez (intro, animación, explicación, ejemplo, práctica, comprueba, resumen),
  // construido con los bloques que ya tiene la sesión (turnos-modelo.js). Todos los turnos se pintan
  // una vez y se muestran de uno en uno: así no se pierde lo escrito ni se reinician ejercicios.
  const XP = { sesion: 50, ejercicio: 20, pregunta: 10 };   // mismos valores que modulos/academy/logros.js
  const claveTurno = () => `ac_turno:${E.slug}:${E.clave}`;
  const secT = k => $(`#ac-bloques > .ac-t[data-t="${k}"]`);
  function pintarSesion(m) {
    const d = E.d, s = d.sesion, c = d.curso;
    document.title = `${s.titulo} · ${c.titulo}`;
    const conBanco = !!c.ejecutor;
    barra({ titulo: s.titulo, sub: `${c.titulo} · ${d.modulo.titulo}`, pos: `${d.posicion.indice}/${d.posicion.total}`, conBanco });
    const turnos = E.turnos = window.AcademyTurnos.construir(s);
    const local = parseInt(leerLS(claveTurno()), 10);
    const guardado = Number.isInteger(d.progreso?.turno) ? d.progreso.turno : Number.isInteger(local) ? local : 0;
    E.turno = Math.max(0, Math.min(turnos.length - 1, guardado));
    E.res = {}; E.tz = {}; E.segAcum = 0; E.ultimaInteraccion = Date.now(); E.ultimoTurno = null;   // null: el primer turno visto siempre se guarda
    const plegarTemario = conBanco && innerWidth < 1680 && leerLS('ac_temario') !== '1';
    m.innerHTML = `<div class="ac-apr${conBanco ? '' : ' sin-banco'}${plegarTemario ? ' sin-nav' : ''}">
      <nav class="ac-apr-nav" aria-label="Temario">${temarioHTML()}</nav>
      <article class="ac-apr-cont ac-tt"><div class="in">
        <div class="ac-tt-cab">
          <ol class="ac-tt-seg" aria-label="Turnos de la sesión">${turnos.map((t, k) => `<li><button type="button" data-ir="${k}" aria-label="Turno ${k + 1}: ${esc(t.etiqueta)}"><i></i></button></li>`).join('')}</ol>
          <div class="ac-tt-meta"><span class="et" id="ac-tt-et"></span><span class="pos" id="ac-tt-pos"></span><span class="esp"></span><span class="ac-xp" id="ac-xp" hidden></span></div>
        </div>
        <div class="ac-tt-esc" id="ac-bloques">${turnos.map((t, k) => `<section class="ac-t ac-t-${t.tipo}" data-t="${k}" tabindex="-1" aria-label="Turno ${k + 1} de ${turnos.length}: ${esc(t.etiqueta)}" hidden>${turnoHTML(t, k)}</section>`).join('')}</div>
        <div class="ac-tt-nav">
          <button class="ac-btn" type="button" data-tt="ant">${I('volver')}<span>Anterior</span></button>
          ${conBanco ? `<button class="ac-btn" type="button" data-tt="editor" aria-label="Abrir el editor">${ic('codigo')}</button><button class="ac-btn" type="button" data-tt="nexus" aria-label="Abrir Nexa">${ic('nexus')}</button>` : ''}
          <span class="esp"></span>
          <button class="ac-btn txt" type="button" data-tt="saltar" hidden></button>
          <button class="ac-btn pri" type="button" data-tt="sig"><span>Continuar</span>${I('flecha')}</button>
        </div>
        <p class="ac-tt-pie">${!d.sesionIniciada ? `Estás aprendiendo sin cuenta: <a href="${App().loginURL()}">entra</a> para guardar tu progreso. · ` : ''}<span class="solo-ancho">Teclado: ← → para moverte · </span><button class="ac-btn sm txt" type="button" data-incidencia>${I('alerta')} Reportar un problema</button></p>
      </div></article>
      ${conBanco ? `<aside class="ac-banco" id="ac-banco" aria-label="Editor, consola y Nexa"></aside>` : ''}
    </div>`;
    m.querySelector('[data-incidencia]').onclick = () => App().incidencia(E.slug, E.clave);
    $('.ac-apr-nav [aria-current]')?.scrollIntoView({ block: 'center' });
    pintarFin();
    enlazarBloques();
    if (conBanco) { banco($('#ac-banco'), c.ejecutor); window.AcademyEjecutor.precargar(c.ejecutor); }
    fab(true);   // en turnos, Editor y Nexa viven en la barra de navegación (móvil)
    enlazarTurnos(m);
    irA(E.turno, { animar: false, foco: false });
    cargarLogros();
    // Guardado de turno, posición y tiempo activo
    const t = setInterval(() => guardarPos(false), 15000);
    const activo = setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - E.ultimaInteraccion < 60000) E.segAcum += 5; }, 5000);
    const vis = () => { if (document.visibilityState === 'hidden') guardarPos(true); };
    const toque = () => { E.ultimaInteraccion = Date.now(); };
    document.addEventListener('visibilitychange', vis);
    ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, toque, { passive: true }));
    addEventListener('scroll', toque, { passive: true });
    E.limpiezas.push(() => clearInterval(t), () => clearInterval(activo), () => document.removeEventListener('visibilitychange', vis),
      () => { ['pointerdown', 'keydown'].forEach(ev => document.removeEventListener(ev, toque)); removeEventListener('scroll', toque); });
  }

  function turnoHTML(t, k) {
    const d = E.d, s = d.sesion, c = d.curso, B = s.bloques;
    const partes = () => t.partes.map(p => p.md != null ? `<div class="ac-prosa">${T.markdown(p.md)}</div>` : B[p.bloque] ? (B[p.bloque].tipo === 'codigo' ? ejemploHTML(B[p.bloque], p.bloque) : `<div class="ac-prosa">${bloque(B[p.bloque], p.bloque, c)}</div>`) : '').join('');
    const cab = (txt = t.titulo) => `<header class="ac-t-h"><span class="ac-ojo">${esc(t.etiqueta)}</span>${txt && txt !== t.etiqueta ? `<h2>${esc(txt)}</h2>` : ''}</header>`;
    const otraForma = d.sesionIniciada ? `<button class="ac-btn sm txt ac-t-otra" type="button" data-otra="${k}">${ic('nexus')} No lo entendí: explícamelo de otra forma</button>` : '';
    switch (t.tipo) {
      case 'intro': {
        const nEj = s.bloques.filter(b => b.tipo === 'ejercicio').length, nP = s.bloques.filter(b => b.tipo === 'pregunta').length;
        return `<span class="ac-ojo">${esc(d.modulo.titulo)}${d.gratis && !d.acceso ? ' · sesión gratuita' : ''}</span>
          <h1>${esc(s.titulo)}</h1>
          ${s.resumen ? `<p class="resumen">${esc(s.resumen)}</p>` : ''}
          <div class="ac-t-chips">${s.duracionMin ? `<span class="ac-chip">${I('reloj')} ${s.duracionMin} min</span>` : ''}<span class="ac-chip">${App().cuantos(E.turnos.length, 'turno', 'turnos')}</span>${nEj ? `<span class="ac-chip">${nEj} práctica${nEj > 1 ? 's' : ''}</span>` : ''}${nP ? `<span class="ac-chip">${nP} pregunta${nP > 1 ? 's' : ''}</span>` : ''}${d.progreso?.completada ? `<span class="ac-chip ok">${I('ok')} Completada</span>` : ''}</div>
          ${s.objetivos?.length ? `<div class="ac-t-obj"><b>Al terminar podrás</b><ul>${s.objetivos.map(o => `<li>${I('ok')}<span>${esc(o)}</span></li>`).join('')}</ul></div>` : ''}
          ${E.turno > 0 ? `<p class="ac-t-retoma">${I('play')} Retomas en el turno ${E.turno + 1}: <b>${esc(E.turnos[E.turno].titulo)}</b></p>` : ''}`;
      }
      case 'animacion':
        return `${cab()}<div id="ac-rep"></div><p class="ac-t-ayuda">Reproduce, pausa o avanza paso a paso. Todo se entiende sin sonido: los subtítulos y la transcripción están en los controles.</p>`;
      case 'explicacion':
        return `${cab()}${partes()}${otraForma}`;
      case 'ejemplo':
        return `${cab()}${partes()}${otraForma}`;
      case 'practica': case 'pregunta':
        return bloque(B[t.bloque], t.bloque, c);
      case 'resumen': {
        const recursos = t.partes.map(p => bloque(B[p.bloque], p.bloque, c)).join('');
        return `${cab('Lo que te llevas')}
          ${s.resumen ? `<p class="resumen">${esc(s.resumen)}</p>` : ''}
          <ul class="ac-t-check" id="ac-t-check"></ul>
          <div class="ac-gami" id="ac-gami" hidden></div>
          ${recursos ? `<div class="ac-prosa">${recursos}</div>` : ''}
          <div class="ac-fin" id="ac-fin"></div>`;
      }
    }
    return '';
  }
  // Ejemplo de código con ejecución paso a paso (memoria, pila, salida) cuando el lenguaje lo permite
  function ejemploHTML(b, i) {
    const c = E.d.curso, leng = b.lenguaje || c.lenguaje;
    const traza = c.ejecutor === 'python' && (leng === 'python' || !leng);
    return `<div class="ac-prosa">${bloque(b, i, c)}</div>${traza ? `<div class="ac-tz-host" data-tz="${i}"></div><label class="ac-tz-fuente"><input type="checkbox" data-tz-editor="${i}"> Trazar el código del editor en lugar del ejemplo</label>` : ''}`;
  }

  function enlazarTurnos(m) {
    const cab = $('.ac-tt-seg', m), nav = $('.ac-tt-nav', m), esc_ = $('#ac-bloques', m);
    cab.addEventListener('click', e => { const b = e.target.closest('[data-ir]'); if (b) irA(Number(b.dataset.ir)); });
    nav.addEventListener('click', e => {
      const b = e.target.closest('[data-tt]'); if (!b) return;
      if (b.dataset.tt === 'ant') irA(E.turno - 1);
      else if (b.dataset.tt === 'saltar') irA(E.turno + 1);
      else if (b.dataset.tt === 'editor' || b.dataset.tt === 'nexus') mostrarBanco(b.dataset.tt === 'editor' ? 'codigo' : 'nexus');
      else accionPrincipal();
    });
    esc_.addEventListener('click', e => {
      const o = e.target.closest('[data-otra]');
      if (o) { const t = E.turnos[Number(o.dataset.otra)]; mostrarBanco('nexus'); E.nexus?.pedir('alternativa', `No entendí «${t.titulo}». ¿Me lo explicas de otra forma?`); }
    });
    esc_.addEventListener('change', e => { const x = e.target.closest('[data-tz-editor]'); if (x) E.tz[x.dataset.tzEditor]?.actualizarCodigo(); });
    // Teclado: ← → entre turnos (nunca mientras se escribe ni dentro del editor, el reproductor o la traza)
    const tecla = e => {
      if (e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"], .ac-banco, .ac-rep, .ac-traza, .ac-apr-nav, .ac-dlg, dialog')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); irA(E.turno + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); irA(E.turno - 1); }
    };
    document.addEventListener('keydown', tecla);
    // Gesto: deslizar horizontalmente sobre el turno (táctil). No se activa sobre código, campos ni controles.
    let g = null;
    const abajo = e => { if (e.pointerType !== 'touch' || e.target.closest('pre, .ac-cod, .ac-code, input, textarea, select, button, .ac-rep, .ac-traza, .ac-opc')) return; g = { x: e.clientX, y: e.clientY, t: Date.now() }; };
    const arriba = e => {
      if (!g) return; const dx = e.clientX - g.x, dy = e.clientY - g.y, dt = Date.now() - g.t; g = null;
      if (dt < 700 && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) irA(E.turno + (dx < 0 ? 1 : -1));
    };
    esc_.addEventListener('pointerdown', abajo, { passive: true });
    esc_.addEventListener('pointerup', arriba, { passive: true });
    esc_.addEventListener('pointercancel', () => { g = null; }, { passive: true });
    // Teclado en pantalla (móvil): la hoja del editor se ajusta al alto visible
    const vv = window.visualViewport;
    const ajustar = () => document.documentElement.style.setProperty('--ac-vvh', `${Math.round(vv.height)}px`);
    if (vv) { vv.addEventListener('resize', ajustar); ajustar(); }
    E.limpiezas.push(() => document.removeEventListener('keydown', tecla), () => vv?.removeEventListener('resize', ajustar), () => document.documentElement.style.removeProperty('--ac-vvh'), () => Object.values(E.tz).forEach(z => z.destruir()));
  }

  /** Muestra el turno k con una transición direccional; guarda la posición. */
  function irA(k, { animar = true, foco = true } = {}) {
    if (!E?.turnos) return;
    k = Math.max(0, Math.min(E.turnos.length - 1, k));
    const prev = E.turno, sal = E._pintado ? secT(prev) : null, ent = secT(k);
    if (!ent || (E._pintado && k === prev)) return;
    const dir = k > prev ? 1 : -1;
    const mover = animar && !reduce && sal && sal !== ent;
    if (E.turnos[prev]?.tipo === 'animacion' && k !== prev) E.rep?.pausar?.();
    Object.values(E.tz).forEach(z => z.pausar());
    if (sal && sal !== ent) {
      if (mover) { sal.classList.add(dir > 0 ? 'sale-izq' : 'sale-der'); setTimeout(() => { if (Number(sal.dataset.t) !== E?.turno) sal.hidden = true; sal.classList.remove('sale-izq', 'sale-der'); }, 200); }
      else sal.hidden = true;
    }
    ent.hidden = false; ent.classList.remove('sale-izq', 'sale-der');
    if (mover) { ent.classList.remove('entra-der', 'entra-izq'); void ent.offsetWidth; ent.classList.add(dir > 0 ? 'entra-der' : 'entra-izq'); }
    E.turno = k; E._pintado = true;
    activarTurno(k);
    actualizarNav();
    guardarLS(claveTurno(), String(k));
    clearTimeout(E._guardarTurno); E._guardarTurno = setTimeout(() => guardarPos(false), 1200);
    if (foco) {
      const top = $('.ac-tt-cab').getBoundingClientRect().top;
      if (top < 60 || top > innerHeight * 0.5) scrollTo({ top: scrollY + top - 96, behavior: reduce ? 'auto' : 'smooth' });
      ent.focus({ preventScroll: true });
    }
  }
  // Lo que cada turno necesita la primera vez que se ve (reproductor, traza, ejercicio en el editor)
  function activarTurno(k) {
    const t = E.turnos[k], s = E.d.sesion, sec = secT(k);
    if (t.tipo === 'animacion' && !E.rep && $('#ac-rep')) E.rep = reproductor($('#ac-rep'), s, E.d.progreso?.pos || 0);
    if (t.tipo === 'ejemplo') sec.querySelectorAll('[data-tz]').forEach(h => {
      const i = h.dataset.tz; if (E.tz[i]) return;
      E.tz[i] = window.AcademyTraza.montar(h, { lenguaje: 'python', obtenerCodigo: () => sec.querySelector(`[data-tz-editor="${i}"]`)?.checked && E.editor ? E.editor.valor() : s.bloques[i].codigo, entrada: () => $('#ac-stdin')?.value || '' });
    });
    if (t.tipo === 'practica' && E.editor?.ejercicio() !== s.bloques[t.bloque].id) activarEjercicio(s.bloques[t.bloque], true);
    if (t.tipo === 'resumen') pintarResumen();
  }
  const resuelto = k => {
    const t = E.turnos[k], b = E.d.sesion.bloques[t.bloque];
    if (E.res[k]) return true;
    if (t.tipo === 'pregunta') return E.d.progreso?.preguntas?.[b.id] === true;
    if (t.tipo === 'practica') return !!E.d.progreso?.ejercicios?.[b.id];
    return false;
  };
  function actualizarNav() {
    const k = E.turno, t = E.turnos[k], n = E.turnos.length;
    $('#ac-tt-pos').textContent = `${k + 1} / ${n}`;
    $('#ac-tt-et').textContent = t.etiqueta;
    $$('.ac-tt-seg button').forEach((b, i) => {
      b.classList.toggle('act', i === k); b.classList.toggle('visto', i < k || i <= (E.d.progreso?.turnoMax ?? -1));
      b.classList.toggle('ok', (E.turnos[i].tipo === 'pregunta' || E.turnos[i].tipo === 'practica') && resuelto(i));
      if (i === k) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      const ti = E.turnos[i], est = (ti.tipo === 'pregunta' || ti.tipo === 'practica') ? (resuelto(i) ? ', resuelto' : ', pendiente') : b.classList.contains('visto') ? ', visto' : '';
      b.setAttribute('aria-label', `Turno ${i + 1}: ${ti.etiqueta}${est}`);
    });
    const ant = $('[data-tt=ant]'), sig = $('[data-tt=sig]'), saltar = $('[data-tt=saltar]');
    ant.disabled = k === 0;
    let etiqueta = 'Continuar', saltable = false;
    const pendiente = (t.tipo === 'pregunta' || t.tipo === 'practica') && !resuelto(k);
    if (t.tipo === 'intro') etiqueta = k === 0 && E.turno === 0 && !E.d.progreso?.turnoMax ? 'Empezar' : 'Continuar';
    else if (pendiente && (t.tipo === 'practica' || E.d.sesionIniciada)) { etiqueta = 'Comprobar'; saltable = true; }
    else if (t.tipo === 'resumen') etiqueta = E.d.sesionIniciada && !E.d.progreso?.completada ? 'Completar sesión' : E.d.siguiente ? 'Siguiente sesión' : 'Volver al curso';
    sig.querySelector('span').textContent = etiqueta;
    sig.classList.toggle('fin', t.tipo === 'resumen');
    saltar.hidden = !saltable;
    saltar.innerHTML = `<span class="largo">${t.tipo === 'practica' ? 'Continuar sin terminar' : 'Saltar por ahora'}</span><span class="corto">Saltar</span>`;
  }
  function accionPrincipal() {
    const k = E.turno, t = E.turnos[k], sec = secT(k);
    if ((t.tipo === 'pregunta' || t.tipo === 'practica') && !resuelto(k)) {
      const b = sec.querySelector(t.tipo === 'pregunta' ? '[data-comprobar]' : '[data-comprobar-ej]');
      if (b) { b.click(); return; }
    }
    if (t.tipo === 'resumen') {
      if (E.d.sesionIniciada && !E.d.progreso?.completada) { $('#ac-fin [data-completar]')?.click(); return; }
      App().ir(E.d.siguiente ? `?c=${encodeURIComponent(E.slug)}&s=${encodeURIComponent(E.d.siguiente.clave)}` : `?c=${encodeURIComponent(E.slug)}`);
      return;
    }
    irA(k + 1);
  }
  // Una pregunta o una práctica resuelta: feedback, XP (solo la primera vez) y celebración
  function marcarResuelto(el, tipo, primeraVez) {
    const sec = el.closest('.ac-t'); if (!sec) return;
    const k = Number(sec.dataset.t);
    E.res[k] = true;
    if (primeraVez && E.d.sesionIniciada) { sumarXP(XP[tipo]); celebrar(sec, XP[tipo]); }
    else celebrar(sec, 0);
    actualizarNav();
  }
  function celebrar(sec, xp) {
    const c = document.createElement('div'); c.className = 'ac-cel'; c.setAttribute('aria-hidden', 'true');
    c.innerHTML = `${reduce ? '' : Array.from({ length: 12 }, (_, i) => `<i style="--a:${i * 30}deg;--d:${(i % 3) * 40}ms"></i>`).join('')}${xp ? `<b>+${xp} XP</b>` : ''}`;
    sec.appendChild(c); setTimeout(() => c.remove(), 1400);
  }
  function sumarXP(n) {
    if (!E.g) return;
    E.g.xp += n; pintarXP();
    anunciar(`Has ganado ${n} XP. Total: ${E.g.xp} XP.`);
  }
  // Región viva única para lectores de pantalla (logros y XP)
  function anunciar(txt) {
    let r = $('#ac-anuncio'); if (!r) { r = document.createElement('div'); r.id = 'ac-anuncio'; r.className = 'ac-sr'; r.setAttribute('aria-live', 'polite'); document.body.appendChild(r); }
    r.textContent = ''; setTimeout(() => { r.textContent = txt; }, 50);
  }
  function pintarXP() {
    const el = $('#ac-xp'); if (!el || !E.g) return;
    el.hidden = false;
    el.innerHTML = `<b>Nv ${E.g.nivel}</b><span>${E.g.xp.toLocaleString('es-CO')} XP</span>${E.g.racha.dias ? `<span class="racha${E.g.racha.enRiesgo ? ' riesgo' : ''}" title="${E.g.racha.enRiesgo ? 'Aprende hoy para no perder tu racha' : 'Días seguidos aprendiendo'}">${ic('llama')}${E.g.racha.dias}</span>` : ''}`;
  }
  async function cargarLogros() {
    if (!E.d.sesionIniciada) return;
    const yo = E;
    try { const g = await App().api(`/academy/logros?tz=${new Date().getTimezoneOffset()}`); if (E !== yo) return; E.g = g; pintarXP(); if (E.turnos[E.turno]?.tipo === 'resumen') pintarResumen(); } catch (_) {}
  }
  function pintarResumen() {
    const s = E.d.sesion, ul = $('#ac-t-check'); if (!ul) return;
    const ej = s.bloques.filter(b => b.tipo === 'ejercicio'), pq = s.bloques.filter(b => b.tipo === 'pregunta');
    const kDe = b => E.turnos.findIndex(t => t.bloque === s.bloques.indexOf(b));
    const okEj = ej.filter(b => resuelto(kDe(b))).length, okP = pq.filter(b => resuelto(kDe(b))).length;
    const pend = [...ej, ...pq].filter(b => !resuelto(kDe(b)));
    ul.innerHTML = `${ej.length ? `<li class="${okEj === ej.length ? 'ok' : ''}">${okEj === ej.length ? I('okc') : I('circulo')}<span>Prácticas superadas: <b>${okEj} de ${ej.length}</b></span></li>` : ''}
      ${pq.length ? `<li class="${okP === pq.length ? 'ok' : ''}">${okP === pq.length ? I('okc') : I('circulo')}<span>Preguntas acertadas: <b>${okP} de ${pq.length}</b></span></li>` : ''}
      ${pend.length ? `<li class="pend">${I('alerta')}<span>Te quedan pendientes: ${pend.slice(0, 4).map(b => `<button type="button" class="ac-link" data-ir-turno="${kDe(b)}">${esc(b.titulo || (b.tipo === 'pregunta' ? 'una pregunta' : 'una práctica'))}</button>`).join(', ')}</span></li>` : ''}`;
    if (!ul.innerHTML.trim()) ul.innerHTML = `<li class="ok">${I('okc')}<span>Has recorrido todos los turnos de esta sesión.</span></li>`;
    ul.onclick = e => { const b = e.target.closest('[data-ir-turno]'); if (b) irA(Number(b.dataset.irTurno)); };
    const g = E.g, box = $('#ac-gami'); if (!g || !box) return;
    box.hidden = false;
    const hechos = g.logros.filter(l => l.obtenido).length;
    box.innerHTML = `<div class="niv"><div class="anillo" style="--p:${g.progresoNivel.pct}"><b>${g.nivel}</b><small>nivel</small></div>
        <div><b>${g.xp.toLocaleString('es-CO')} XP</b><small>${(g.progresoNivel.hasta - g.xp).toLocaleString('es-CO')} XP para el nivel ${g.nivel + 1}</small><div class="ac-barra"><i style="--p:${g.progresoNivel.pct}%"></i></div></div></div>
      <div class="dato">${ic('llama')}<div><b>${g.racha.dias} ${g.racha.dias === 1 ? 'día' : 'días'}</b><small>${g.racha.enRiesgo ? 'Aprende hoy para mantener tu racha' : g.racha.dias ? 'de racha' : 'Empieza tu racha hoy'}</small></div></div>
      <div class="dato">${I(g.hoy.cumplido ? 'okc' : 'circulo')}<div><b>Objetivo diario</b><small>${g.hoy.sesiones}/${g.hoy.objetivo} ${Number(g.hoy.objetivo) === 1 ? 'sesión completada' : 'sesiones completadas'} hoy</small></div></div>
      <details class="logros"><summary>Logros · ${hechos} de ${g.logros.length}</summary><ul>${g.logros.map(l => `<li class="${l.obtenido ? 'ok' : ''}">${I(l.obtenido ? 'okc' : 'circulo')}<span><b>${esc(l.titulo)}</b><small>${esc(l.desc)}</small></span></li>`).join('')}</ul></details>
      ${g.repaso?.length ? `<div class="repaso"><b>Para repasar</b>${g.repaso.slice(0, 3).map(r => `<a href="?c=${encodeURIComponent(r.curso)}&s=${encodeURIComponent(r.clave)}" data-nav>${esc(r.titulo)} <small>${r.pendientes} pendiente${r.pendientes > 1 ? 's' : ''}</small></a>`).join('')}</div>` : ''}
      <p class="nota">Los XP miden tu aprendizaje: no son Lurs ni tienen valor económico.</p>`;
  }
  function guardarPos(salida) {
    if (!E?.d?.sesionIniciada) return;
    const pos = E.rep ? Math.floor(E.rep.tiempo()) : (E.d.progreso?.pos || 0);
    const turno = E.turnos ? E.turno : undefined, seg = E.segAcum || 0;
    if (!salida && Math.abs(pos - E.ultimaPos) < 3 && turno === E.ultimoTurno && seg < 30) return;
    E.ultimaPos = pos; E.ultimoTurno = turno; E.segAcum = 0;
    if (E.d.progreso && Number.isInteger(turno)) E.d.progreso.turnoMax = Math.max(E.d.progreso.turnoMax ?? -1, turno);
    const url = `${App().API}/academy/cursos/${encodeURIComponent(E.slug)}/sesiones/${encodeURIComponent(E.clave)}/progreso`;
    let tk = ''; try { tk = localStorage.getItem('token') || ''; } catch (_) {}
    fetch(url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` }, body: JSON.stringify({ pos, ...(Number.isInteger(turno) ? { turno } : {}), ...(seg ? { seg } : {}), tz: new Date().getTimezoneOffset() }) }).catch(() => {});
  }
  function pintarFin() {
    const d = E.d, f = $('#ac-fin'); if (!f) return;
    const sig = d.siguiente, ant = d.anterior, hecha = d.progreso?.completada;
    const urlS = x => `?c=${encodeURIComponent(E.slug)}&s=${encodeURIComponent(x.clave)}`;
    f.innerHTML = `<div>${hecha ? `<span class="ac-chip ok">${I('ok')} Sesión completada</span>` : d.sesionIniciada ? `<button class="ac-btn pri" type="button" data-completar>${I('ok')} Marcar como completada</button>` : ''}</div>
      <div class="nav">${ant ? `<a class="ac-btn sm" href="${urlS(ant)}" data-nav>${I('volver')} Anterior</a>` : ''}${sig ? `<a class="ac-btn sm${hecha ? ' pri' : ''}" href="${urlS(sig)}" data-nav>${sig.bloqueada ? I('candado') : ''} Siguiente: ${esc(sig.titulo.slice(0, 28))} ${I('flecha')}</a>` : `<a class="ac-btn sm" href="?c=${encodeURIComponent(E.slug)}" data-nav>Volver al curso</a>`}</div>`;
    f.querySelector('[data-completar]')?.addEventListener('click', async e => {
      const b = e.currentTarget; b.disabled = true;
      try {
        await App().api(`/academy/cursos/${encodeURIComponent(E.slug)}/sesiones/${encodeURIComponent(E.clave)}/progreso`, { method: 'POST', body: { pos: Math.floor(E.rep?.tiempo() || E.d.progreso?.pos || 0), completar: true, ...(E.turnos ? { turno: E.turno } : {}) } });
        E.d.progreso = { ...(E.d.progreso || {}), completada: true };
        if (App().S.curso) App().S.curso = null;   // el temario se refresca al volver
        App().toast('¡Sesión completada!'); pintarFin();
        const sec = b.closest('.ac-t') || secT(E.turno);
        if (sec) celebrar(sec, XP.sesion);
        sumarXP(XP.sesion); if (E.g) { E.g.hoy.sesiones++; E.g.hoy.cumplido = E.g.hoy.sesiones >= E.g.hoy.objetivo; }
        if (E.turnos) { pintarResumen(); actualizarNav(); }
      } catch (err) { b.disabled = false; App().toast(err.message, true); }
    });
  }

  // ── Bloques de contenido ─────────────────────────────────────────────
  function bloque(b, i, c) {
    switch (b.tipo) {
      case 'texto': return T.markdown(b.md);
      case 'nota': return `<div class="ac-nota ${esc(b.variante)}"><b>${{ info: 'Nota', aviso: 'Atención', consejo: 'Consejo' }[b.variante] || 'Nota'}</b>${T.markdown(b.md)}</div>`;
      case 'codigo': return `<div class="ac-cod"><div class="ac-cod-h"><span>${esc(b.titulo || T.alias(b.lenguaje || c.lenguaje))}</span><span class="esp"></span>
        <button type="button" data-copiar="${i}">${ic('copiar')} Copiar</button>${c.ejecutor ? `<button type="button" data-probar="${i}">${ic('abrir')} Probar en el editor</button>` : ''}</div>
        <pre><code>${T.resaltar(b.codigo, b.lenguaje || c.lenguaje)}</code></pre></div>`;
      case 'imagen': return b.media ? `<figure class="ac-fig"><img src="${esc(b.media)}" alt="${esc(b.alt)}" loading="lazy" decoding="async">${b.pie ? `<figcaption>${esc(b.pie)}</figcaption>` : ''}</figure>` : '';
      case 'recursos': return `<h3>Recursos complementarios</h3><ul class="ac-recursos">${b.items.map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${ic('link')}<span>${esc(r.titulo)}</span></a></li>`).join('')}</ul>`;
      case 'pregunta': {
        const r = E.d.progreso?.preguntas?.[b.id];
        const f = b.formato;
        const campo = f === 'opcion' || f === 'multiple'
          ? `<div class="ac-opc">${b.opciones.map(o => `<label><input type="${f === 'multiple' ? 'checkbox' : 'radio'}" name="p-${esc(b.id)}" value="${esc(o.id)}"><span>${T.enLinea(o.texto)}</span></label>`).join('')}</div>`
          : f === 'salida' || f === 'codigo' ? `<textarea class="ac-resp" id="ac-r-${esc(b.id)}" name="p-${esc(b.id)}" spellcheck="false" placeholder="${f === 'salida' ? 'Lo que imprime el programa' : 'Tu respuesta'}"></textarea>` : `<input class="ac-resp" id="ac-r-${esc(b.id)}" name="p-${esc(b.id)}" autocomplete="off"${f === 'numero' ? ' inputmode="decimal"' : ''}>`;
        return `<section class="ac-ej" data-pregunta="${esc(b.id)}" data-formato="${esc(f)}"><div class="ac-ej-h"><span class="tipo">Comprueba</span><h3>${r === true ? 'Respondida ✓' : 'Pregunta'}</h3></div>
          <div class="ac-ej-b"><div>${T.markdown(b.enunciado)}</div>${b.codigo ? `<pre class="ac-code"><code>${T.resaltar(b.codigo, b.lenguaje || c.lenguaje)}</code></pre>` : ''}${f === 'opcion' || f === 'multiple' ? `<p class="ac-respuesta-guia">${f === 'multiple' ? 'Selecciona todas las opciones correctas.' : 'Selecciona una respuesta.'}</p>` : `<label class="ac-respuesta-guia" for="ac-r-${esc(b.id)}">${f === 'salida' ? 'Escribe la salida del programa, una línea por cada línea impresa. No escribas el código.' : f === 'codigo' ? 'Escribe tu código aquí.' : 'Escribe tu respuesta aquí.'}</label>`}${campo}
          <div class="acciones">${E.d.sesionIniciada ? `<button class="ac-btn sm pri" type="button" data-comprobar>Comprobar</button>` : `<a class="ac-btn sm" href="${App().loginURL()}">Entra para comprobar</a>`}</div><div class="fb" aria-live="polite"></div></div></section>`;
      }
      case 'ejercicio': {
        const hecho = E.d.progreso?.ejercicios?.[b.id];
        return `<section class="ac-ej" data-ejercicio="${esc(b.id)}"><div class="ac-ej-h"><span class="tipo">Ejercicio</span><h3>${esc(b.titulo || 'Practica')}</h3>${hecho ? `<span class="ac-chip ok">${I('ok')} Superado</span>` : ''}</div>
          <div class="ac-ej-b"><div>${T.markdown(b.enunciado)}</div>
          ${c.ejecutor ? `<div class="ac-respuesta-directa"><label for="ac-sol-${esc(b.id)}">Tu solución · ${esc(b.lenguaje || c.ejecutor)}</label><p>Escribe el programa aquí. Los datos de las pruebas se introducen automáticamente al comprobar.</p><textarea id="ac-sol-${esc(b.id)}" data-solucion spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" aria-label="Escribe tu código para ${esc(b.titulo || 'este ejercicio')}">${esc(leerLS(claveCodigo(b.id)) ?? b.inicial ?? '')}</textarea></div>` : ''}

          <div class="acciones"><button class="ac-btn sm pri" type="button" data-comprobar-ej>${I('okc')} Comprobar mi solución</button><button class="ac-btn sm" type="button" data-abrir-ej>${ic('codigo')} Editor avanzado</button>${b.pistas?.length ? `<button class="ac-btn sm" type="button" data-pista>${ic('pista')} Pista</button>` : ''}<button class="ac-btn sm txt" type="button" data-pista-nexus>${ic('nexus')} Pista de Nexa</button></div>
          <div class="fb" aria-live="polite"></div>
          ${b.pruebas?.length ? `<details class="ac-casos"><summary>Casos de prueba (${b.pruebas.length})</summary><ul class="ac-pruebas" data-lista>${b.pruebas.map((p, k) => `<li data-k="${k}">${I('circulo')}<div class="ac-caso-contenido">${esc(p.nombre || `Prueba ${k + 1}`)}${p.entrada ? `<span class="ac-caso-label">Datos de entrada automáticos</span><pre>${esc(p.entrada)}</pre>` : '<span class="ac-caso-label">Sin datos de entrada</span>'}</div></li>`).join('')}</ul></details>` : ''}
          <p class="ac-muted" style="font-size:12px">Práctica: se comprueba en tu navegador y cuenta para tu progreso. Las evaluaciones del módulo se corrigen en el servidor.</p></div></section>`;
      }
    }
    return '';
  }
  const bloquePor = (id, tipo) => E.d.sesion.bloques.find(b => b.tipo === tipo && b.id === id);

  function enlazarBloques() {
    const cont = $('#ac-bloques');
    cont.addEventListener('input', e => {
      const campo = e.target.closest('[data-solucion]'); if (!campo || !E.editor) return;
      const b = bloquePor(campo.closest('[data-ejercicio]').dataset.ejercicio, 'ejercicio');
      if (!b) return;
      if (E.editor.ejercicio() !== b.id) activarEjercicio(b, true, campo.value);
      else E.editor.actualizar(campo.value);
      guardarLS(claveCodigo(b.id), campo.value);
    });
    cont.addEventListener('keydown', e => {
      if (!e.target.matches('[data-solucion]')) return;
      const ta = e.target;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); ta.closest('[data-ejercicio]').querySelector('[data-comprobar-ej]')?.click(); return; }
      if (e.key === 'Enter' && !e.shiftKey && E.d.curso.ejecutor === 'python' && !e.ctrlKey && !e.metaKey) {
        const a = ta.selectionStart, z = ta.selectionEnd, linea = ta.value.slice(ta.value.lastIndexOf('\n', a - 1) + 1, a);
        const sangria = linea.match(/^[ \t]*/)[0] + (/:\s*$/.test(linea) ? '    ' : '');
        if (sangria) { e.preventDefault(); ta.setRangeText('\n' + sangria, a, z, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); }
      }
    });
    cont.addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      const s = E.d.sesion;
      if (t.dataset.copiar != null) { navigator.clipboard?.writeText(s.bloques[t.dataset.copiar].codigo).then(() => App().toast('Código copiado')); return; }
      if (t.dataset.probar != null) { E.ejActivo = null; E.editor?.poner(s.bloques[t.dataset.probar].codigo, null); mostrarBanco('codigo'); App().toast('Código en el editor: pulsa Ejecutar'); return; }
      const ejEl = t.closest('[data-ejercicio]');
      if (ejEl) {
        const b = bloquePor(ejEl.dataset.ejercicio, 'ejercicio');
        if (t.hasAttribute('data-abrir-ej')) { activarEjercicio(b); return; }
        if (t.hasAttribute('data-comprobar-ej')) { if (E.comprobando || E.ejecutando) return App().toast('Espera a que termine la ejecución'); if (E.editor?.ejercicio() !== b.id) activarEjercicio(b, true); await comprobarEjercicio(b, ejEl); return; }
        if (t.hasAttribute('data-pista')) { const n = E.pistas[b.id] = Math.min((E.pistas[b.id] || 0) + 1, b.pistas.length); ejEl.querySelector('.fb').innerHTML = b.pistas.slice(0, n).map((p, k) => `<div class="ac-nota consejo"><b>Pista ${k + 1}</b>${T.markdown(p)}</div>`).join(''); return; }
        if (t.hasAttribute('data-pista-nexus')) { if (E.editor?.ejercicio() !== b.id) activarEjercicio(b, true); mostrarBanco('nexus'); E.nexus?.pedir('pista'); return; }
      }
      const pq = t.closest('[data-pregunta]');
      if (pq && t.hasAttribute('data-razonar')) { const b = bloquePor(pq.dataset.pregunta, 'pregunta'); mostrarBanco('nexus'); E.nexus?.pedir('pista', `Ayúdame a razonar esta pregunta sin darme la respuesta: ${String(b.enunciado).slice(0, 600)}`); return; }
      if (pq && t.hasAttribute('data-comprobar')) {
        const b = bloquePor(pq.dataset.pregunta, 'pregunta'), els = $$(`[name="p-${CSS.escape(b.id)}"]`, pq);
        const valor = b.formato === 'multiple' ? els.filter(x => x.checked).map(x => x.value) : els[0]?.type === 'radio' ? (els.find(x => x.checked)?.value || '') : els[0]?.value || '';
        if (!String(valor).trim()) { App().toast(b.formato === 'opcion' || b.formato === 'multiple' ? 'Elige una respuesta' : 'Escribe tu respuesta', true); return; }
        const yo = E, intento = (pq._intentos || 0) + 1;
        t.disabled = true;
        try {
          const r = await App().api(`/academy/cursos/${encodeURIComponent(E.slug)}/sesiones/${encodeURIComponent(E.clave)}/preguntas/${encodeURIComponent(b.id)}`, { method: 'POST', body: { valor, rendirse: intento >= 3 } });
          if (E !== yo) return;
          pq._intentos = intento;
          pq.querySelector('.fb').innerHTML = r.revision ? '<div class="ac-fb">La revisa el equipo.</div>' : `<div class="ac-fb ${r.correcta ? 'bien' : 'mal'}">${r.correcta ? '¡Correcto!' : pq._intentos >= 3 ? 'Esta era difícil. Mira la explicación:' : `Todavía no (intento ${pq._intentos} de 3). Relee el enunciado con calma.`}${r.explicacion ? `<div style="margin-top:6px">${T.markdown(r.explicacion)}</div>` : ''}${!r.correcta ? `<button class="ac-btn sm txt" type="button" data-razonar style="margin-top:6px">${ic('nexus')} Ayúdame a razonarla</button>` : ''}</div>`;
          if (r.correcta) {
            pq.querySelector('h3').textContent = 'Respondida ✓';
            const primera = E.d.progreso?.preguntas?.[b.id] !== true;
            if (E.d.progreso) E.d.progreso.preguntas = { ...(E.d.progreso.preguntas || {}), [b.id]: true };
            marcarResuelto(pq, 'pregunta', primera);
          } else if (!reduce) { pq.classList.remove('ac-sacude'); void pq.offsetWidth; pq.classList.add('ac-sacude'); }
        } catch (err) { if (E === yo) App().toast(err.message, true); }
        finally { t.disabled = false; }
      }
    });
  }
  function claveCodigo(ejId) { return `ac_cod:${E.slug}:${E.clave}:${ejId || 'libre'}`; }
  function campoSolucion(id) { return $(`[data-ejercicio="${CSS.escape(id)}"] [data-solucion]`); }
  function activarEjercicio(b, silencioso, valor) {
    if (E.editor?.ejercicio() === b.id) { E.ejActivo = b; if (!silencioso) { mostrarBanco('codigo'); E.editor.foco(); } return; }
    E.editor?.guardar();
    E.ejActivo = b;
    const previo = leerLS(claveCodigo(b.id));
    E.editor?.poner(valor ?? campoSolucion(b.id)?.value ?? previo ?? b.inicial ?? '', b.id);
    E.editor?.titulo(b.titulo || 'Ejercicio');
    if (!silencioso) { mostrarBanco('codigo'); E.editor?.foco(); }
  }
  // La normalización conserva mayúsculas, contenido y espacios internos.
  function compararPractica(p, salida) {
    const real = norm(salida);
    const contiene = !!p.contiene && !p.salida;
    const esperada = norm(contiene ? p.contiene : p.salida);
    return { real, esperada, contiene, pasa: contiene ? real.includes(esperada) : typeof p.salida === 'string' ? real === esperada : true };
  }
  async function comprobarEjercicio(b, el) {
    const yo = E;
    if (!yo.editor || yo.comprobando || yo.ejecutando || yo.editor.ejercicio() !== b.id) return;
    const campo = el.querySelector('[data-solucion]');
    const codigo = campo?.value ?? yo.editor.valor(), lista = el.querySelector('[data-lista]'), fb = el.querySelector('.fb');
    const lenguaje = b.lenguaje || E.d.curso.ejecutor;
    if (!b.pruebas?.length) { fb.innerHTML = '<div class="ac-fb">Este ejercicio no tiene pruebas automáticas: ejecútalo y revisa el resultado.</div>'; return; }
    if (!codigo.trim() || codigo === b.inicial && !codigo.split('\n').some(l => l.trim() && !l.trim().startsWith('#'))) { fb.textContent = 'Escribe tu solución en el campo Tu solución antes de comprobar.'; campo?.focus(); return; }
    yo.comprobando = true; yo.ultimoError = ''; yo.ultimoCodigo = codigo;
    if (campo) campo.readOnly = true;
    const avanzado = $('#ac-ed textarea'); if (avanzado) avanzado.readOnly = true;
    const btn = el.querySelector('[data-comprobar-ej]'); if (btn) btn.disabled = true;
    const run = $('[data-run]'); if (run) run.disabled = true;
    fb.innerHTML = '<div class="ac-fb">Comprobando…</div>';
    const casos = el.querySelector('.ac-casos'); if (casos) casos.open = true;
    lista?.querySelectorAll('li').forEach(li => { li.className = ''; li.querySelector('[data-resultado-prueba]')?.remove(); const svg = li.querySelector('svg'); if (svg) svg.outerHTML = I('circulo'); });
    try {
    let bien = 0;
    for (const [k, p] of b.pruebas.entries()) {
      const li = lista?.querySelector(`[data-k="${k}"]`);
      let pasa = false, detalle = '';
      if (lenguaje === 'web') {
        const src = codigo.toLowerCase();
        pasa = p.contiene ? src.includes(p.contiene.toLowerCase()) : true;
        detalle = pasa ? '' : `Falta: <code>${esc(p.contiene)}</code>`;
      } else {
        const r = await window.AcademyEjecutor.ejecutar({ lenguaje, codigo, entrada: p.entrada });
        if (E !== yo) return;
        if (r.cancelado) { fb.textContent = 'Comprobación interrumpida. Inténtalo de nuevo.'; return; }
        if (r.entorno) { fb.textContent = 'El entorno de ejecución no está disponible. Tu respuesta no se ha calificado. Reintenta cuando se cargue Python o revisa tu conexión.'; return; }
        if (r.error) { detalle = `<span class="ac-caso-label">Error al ejecutar</span><pre>${esc(r.error.split('\n').slice(-2).join('\n'))}</pre>`; E.ultimoError = r.error; }
        else {
          const resultado = compararPractica(p, r.salida);
          pasa = resultado.pasa;
          detalle = `<div class="ac-comparacion"><div><span class="ac-caso-label">${resultado.contiene ? 'Debe contener' : 'Salida esperada'}</span><pre>${esc(resultado.esperada || '(sin salida)')}</pre></div><div><span class="ac-caso-label">Tu salida</span><pre>${esc(resultado.real || '(sin salida)')}</pre></div></div>`;
        }
      }
      if (pasa) bien++;
      if (li) { li.className = pasa ? 'bien' : 'mal'; li.querySelector('svg').outerHTML = pasa ? I('okc') : I('alerta'); const sp = li.querySelector('.ac-caso-contenido'); if (sp) { sp.querySelector('[data-resultado-prueba]')?.remove(); if (detalle) sp.insertAdjacentHTML('beforeend', `<div data-resultado-prueba>${detalle}</div>`); } }
    }
    const todo = bien === b.pruebas.length;
    fb.innerHTML = `<div class="ac-fb ${todo ? 'bien' : 'mal'}">${todo ? '¡Superado! Todas las pruebas locales pasan (práctica no certificable).' : `${bien} de ${App().cuantos(b.pruebas.length, 'prueba superada', 'pruebas superadas')}. Revisa el detalle de cada prueba${E.ultimoError ? ' o pide a Nexa que analice el error' : ''}.`}</div>`;
    if (E.d.sesionIniciada) {
      try { await App().api(`/academy/cursos/${encodeURIComponent(E.slug)}/sesiones/${encodeURIComponent(E.clave)}/ejercicios/${encodeURIComponent(b.id)}`, { method: 'POST', body: { aprobado: todo } }); }
      catch (_) { if (E === yo) fb.textContent = 'La comprobación terminó, pero no se pudo guardar. Reintenta para registrar tu progreso.'; return; }
      if (E !== yo) return;
    }
    if (todo) {
      const primera = !E.d.progreso?.ejercicios?.[b.id];
      if (E.d.progreso) E.d.progreso.ejercicios = { ...(E.d.progreso.ejercicios || {}), [b.id]: true };
      marcarResuelto(el, 'ejercicio', primera);
      if ($('#ac-banco.hoja')) App().toast(`¡${b.titulo || 'Ejercicio'} superado!${primera && E.d.sesionIniciada ? ` +${XP.ejercicio} XP` : ''}`);
    } else if ($('#ac-banco.hoja')) App().toast(`${bien} de ${App().cuantos(b.pruebas.length, 'prueba superada', 'pruebas superadas')}`, true);
    if (todo && !el.querySelector('.ac-ej-h .ac-chip')) el.querySelector('.ac-ej-h').insertAdjacentHTML('beforeend', `<span class="ac-chip ok">${I('ok')} Superado</span>`);
    } catch (err) { if (E === yo) fb.textContent = 'No se pudo comprobar: ' + err.message; }
    finally { yo.comprobando = false; if (campo) campo.readOnly = false; if (avanzado) avanzado.readOnly = false; if (btn) btn.disabled = false; if (run) run.disabled = false; }
  }

  // ── Reproductor (animación por código + narración + subtítulos + transcripción) ──
  function parseVTT(txt) {
    const cues = [], tiempo = s => { const p = s.trim().split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
    for (const b of String(txt).replace(/\r/g, '').split(/\n\n+/)) {
      const l = b.split('\n'), i = l.findIndex(x => x.includes('-->'));
      if (i < 0) continue;
      const [a, z] = l[i].split('-->'); cues.push({ ini: tiempo(a), fin: tiempo(z.split(' ')[1] ? z.trim().split(' ')[0] : z), texto: l.slice(i + 1).join('\n').replace(/<[^>]+>/g, '') });
    }
    return cues;
  }
  function estadoEscena(pasos, t) {
    const st = { titulo: '', texto: '', codigo: '', lenguaje: '', hl: [], vars: {}, salida: [], nodos: [], mem: {}, memCambio: [], pila: [], estr: null, flujo: null, espera: '' };
    for (const p of pasos) {
      if (p.t > t) break;
      switch (p.accion) {
        case 'titulo': st.titulo = p.texto || ''; break;
        case 'texto': st.texto = p.texto || ''; break;
        case 'codigo': st.codigo = p.codigo || ''; st.lenguaje = p.lenguaje || st.lenguaje; st.hl = []; break;
        case 'escribir': { const f = p.duracion ? Math.min(1, (t - p.t) / p.duracion) : 1; const base = p.codigo || ''; st.codigo = (p.anexar ? st.codigo : '') + base.slice(0, Math.round(base.length * f)); st.lenguaje = p.lenguaje || st.lenguaje; break; }
        case 'resaltar': st.hl = p.lineas || []; break;
        case 'variables': Object.assign(st.vars, p.valores || {}); break;
        case 'salida': st.salida.push(p.texto || ''); break;
        case 'diagrama': st.nodos = p.nodos || []; break;
        case 'memoria': st.memCambio = Object.keys(p.valores || {}).filter(k => st.mem[k] !== p.valores[k]); Object.assign(st.mem, p.valores || {}); break;
        case 'pila': st.pila = p.nodos || []; break;
        case 'estructura': st.estr = { nodos: p.nodos || [], hl: p.lineas || [], titulo: p.texto || '' }; break;
        case 'flujo': st.flujo = { nodos: p.nodos || [], act: (p.lineas || [])[0] || 0 }; break;
        case 'esperar': st.espera = p.texto || 'Piensa la respuesta y pulsa Continuar'; break;
        case 'limpiar': Object.assign(st, { titulo: '', texto: '', codigo: '', hl: [], vars: {}, salida: [], nodos: [], mem: {}, memCambio: [], pila: [], estr: null, flujo: null }); break;
      }
      if (p.accion !== 'esperar') st.espera = '';
    }
    return st;
  }
  function reproductor(host, s, posInicial) {
    const nar = s.narracion || {}, anim = s.animacion || null;
    const yo = E;
    let destruido = false, renovando = null, ultimaRenovacion = 0;
    const media = nar.audio ? new Audio() : null;
    if (media) { media.preload = 'metadata'; media.src = nar.audio; }
    let cues = nar.cues || [], subs = leerLS('ac_cc') !== '0', vel = Number(leerLS('ac_vel')) || 1, vol = Number(leerLS('ac_vol') ?? 1);
    if (!(vol >= 0 && vol <= 1)) vol = 1;
    const pasos = anim?.tipo === 'escena' ? anim.escena?.pasos || [] : [];
    const durEsc = anim?.escena?.duracion || 0;
    let reloj = posInicial || 0, corriendo = false, ultimoTick = 0, raf = 0, clave = '';
    host.innerHTML = `<div class="ac-rep" tabindex="0" aria-label="Reproductor de la sesión">
      <div class="ac-esc">${anim?.tipo === 'video' && anim.video ? `<video playsinline preload="metadata" src="${esc(anim.video)}"></video>` : '<div class="e-dyn" style="display:contents"></div>'}
        <div class="e-sub" hidden></div><button class="e-inicio" type="button" aria-label="Reproducir"><span>${ic('run')}</span></button></div>
      <div class="ac-ctr">
        <button type="button" data-c="play" aria-label="Reproducir">${ic('run')}</button>
        <button type="button" data-c="atras" aria-label="Retroceder 10 segundos">${ic('atras10')}</button>
        ${pasos.length ? `<button type="button" data-c="pasoAnt" aria-label="Paso anterior de la animación">${ic('pasoAtras')}</button><button type="button" data-c="pasoSig" aria-label="Paso siguiente de la animación">${ic('paso')}</button>` : ''}
        <span class="t" aria-live="off">0:00 / 0:00</span>
        <input type="range" min="0" max="100" step="0.1" value="0" aria-label="Posición">
        <select data-c="vel" aria-label="Velocidad">${[0.75, 1, 1.25, 1.5, 2].map(v => `<option value="${v}"${v === vel ? ' selected' : ''}>${v}×</option>`).join('')}</select>
        ${media ? `<button type="button" data-c="mute" aria-label="Silenciar">${ic('vol')}</button><input class="vol" type="range" min="0" max="1" step="0.05" value="${vol}" aria-label="Volumen">` : ''}
        ${cues.length || nar.subtitulos ? `<button type="button" data-c="cc" aria-pressed="${subs}" aria-label="Subtítulos">${ic('cc')}</button>` : ''}
        ${cues.length || nar.transcripcion || nar.subtitulos ? `<button type="button" data-c="trans" aria-pressed="false" aria-label="Transcripción">${ic('trans')}</button>` : ''}
        <button type="button" data-c="full" aria-label="Pantalla completa">${ic('full')}</button>
      </div><div class="ac-trans" hidden></div></div>`;
    const R = host.querySelector('.ac-rep'), esc_ = host.querySelector('.ac-esc'), dyn = host.querySelector('.e-dyn'), video = host.querySelector('video'), sub = host.querySelector('.e-sub');
    const bPlay = host.querySelector('[data-c=play]'), rango = host.querySelector('input[type=range]'), tEl = host.querySelector('.t'), trans = host.querySelector('.ac-trans');
    const maestro = media || video || null;
    if (maestro) { maestro.playbackRate = vel; maestro.volume = vol; }
    const dur = () => (maestro && Number.isFinite(maestro.duration) ? maestro.duration : 0) || durEsc || 1;
    const tiempo = () => maestro ? maestro.currentTime : reloj;
    async function cargarSubtitulos(url) {
      if (!url || destruido || E !== yo) return;
      const r = await fetch(url, { credentials: 'include' });
      if (!r.ok) throw Error('No se pudieron cargar los subtítulos');
      const t = await r.text();
      if (!destruido && E === yo) { cues = parseVTT(t); pintarTrans(); }
    }
    if (nar.subtitulos && !cues.length) cargarSubtitulos(nar.subtitulos).catch(() => {
      if (!destruido && E === yo) App().toast('Subtítulos no disponibles. Reabre la sesión para reintentar.', true);
    });
    function pintarTrans() {
      trans.innerHTML = cues.length ? cues.map((c, i) => `<button type="button" data-i="${i}"><time>${fmtT(c.ini)}</time>${esc(c.texto)}</button>`).join('') : `<p>${esc(nar.transcripcion || 'Sin transcripción')}</p>`;
    }
    pintarTrans();
    trans.onclick = e => { const b = e.target.closest('[data-i]'); if (b) ir(cues[b.dataset.i].ini + 0.01); };
    function render() {
      const t = tiempo(), d = dur();
      tEl.textContent = `${fmtT(t)} / ${fmtT(d)}`;
      if (document.activeElement !== rango) rango.value = (t / d * 100).toFixed(1);
      const cue = cues.find(c => t >= c.ini && t < c.fin);
      sub.hidden = !(subs && cue); if (cue) sub.textContent = cue.texto;
      if (!trans.hidden) $$('button', trans).forEach((b, i) => b.classList.toggle('on', cues[i] === cue));
      if (dyn) {
        const st = estadoEscena(pasos, t), k = JSON.stringify(st);
        if (k !== clave) {
          clave = k;
          const lineas = st.codigo ? T.resaltar(st.codigo, st.lenguaje).split('\n').map((l, i) => `<span class="ln${st.hl.includes(i + 1) ? ' hl' : ''}">${l || ' '}</span>`).join('') : '';
          const lado = Object.keys(st.vars).length || st.salida.length || Object.keys(st.mem).length || st.pila.length;
          dyn.innerHTML = `${st.titulo ? `<div class="e-tit">${esc(st.titulo)}</div>` : ''}${st.texto ? `<div class="e-txt">${T.enLinea(st.texto)}</div>` : ''}
            ${st.estr ? `<div class="e-estr">${st.estr.titulo ? `<b>${esc(st.estr.titulo)}</b>` : ''}<div>${st.estr.nodos.map((n, i) => `<span class="${st.estr.hl.includes(i + 1) ? 'hl' : ''}"><small>${i}</small>${esc(n)}</span>`).join('')}</div></div>` : ''}
            ${st.flujo ? `<div class="e-diag e-flujo">${st.flujo.nodos.map((n, i) => `${i ? '<i></i>' : ''}<span class="${st.flujo.act === i + 1 ? 'act' : ''}">${esc(n)}</span>`).join('')}</div>` : ''}
            ${st.espera ? `<div class="e-espera">${T.enLinea(st.espera)}</div>` : ''}
            ${st.nodos.length ? `<div class="e-diag">${st.nodos.map((n, i) => `${i ? '<i></i>' : ''}<span style="animation-delay:${i * 80}ms">${esc(n)}</span>`).join('')}</div>` : ''}
            ${st.codigo || lado ? `<div class="e-fila${lado && st.codigo ? '' : ' solo'}">${st.codigo ? `<div class="e-cod">${lineas}</div>` : ''}${lado ? `<div class="e-lado">${st.pila.length ? `<div class="e-pila"><b>Pila de llamadas</b>${st.pila.map((f, i) => `<span class="${i === st.pila.length - 1 ? 'top' : ''}">${esc(f)}</span>`).join('')}</div>` : ''}${Object.keys(st.mem).length ? `<div class="e-mem"><b>Memoria</b>${Object.entries(st.mem).map(([k2, v]) => `<div class="${st.memCambio.includes(k2) ? 'cambia' : ''}"><span>${esc(k2)}</span><span>${esc(v)}</span></div>`).join('')}</div>` : ''}${Object.keys(st.vars).length ? `<div class="e-vars"><b>Variables</b>${Object.entries(st.vars).map(([k2, v]) => `<div><span>${esc(k2)}</span><span>${esc(v)}</span></div>`).join('')}</div>` : ''}${st.salida.length ? `<div class="e-out"><b>Salida</b>${esc(st.salida.join('\n'))}</div>` : ''}</div>` : ''}</div>` : ''}`;
        }
      }
    }
    // Pausas «esperar»: la animación se detiene para que el estudiante prediga antes de seguir
    const esperas = pasos.filter(p => p.accion === 'esperar').map(p => p.t);
    let tAnterior = tiempo();
    function tick(ts) {
      if (!maestro && corriendo) { reloj = Math.min(durEsc, reloj + (ts - (ultimoTick || ts)) / 1000 * vel); ultimoTick = ts; if (reloj >= durEsc) pausar(); }
      const ahora = tiempo();
      const espera = corriendo && esperas.find(te => te > tAnterior && te <= ahora);
      tAnterior = ahora;
      if (espera != null && espera !== false) { ir(espera); pausar(); bPlay.focus({ preventScroll: true }); }
      render();
      if (corriendo) raf = requestAnimationFrame(tick);
    }
    const tiemposPaso = [...new Set(pasos.map(p => p.t))].sort((a, b) => a - b);
    const pasoRel = d => { const t = tiempo(); const lista = d > 0 ? tiemposPaso.filter(x => x > t + 0.05) : tiemposPaso.filter(x => x < t - 0.05); const dest = d > 0 ? lista[0] : lista[lista.length - 1]; if (dest != null) { pausar(); ir(dest + 0.001); tAnterior = tiempo(); } else if (d < 0) { pausar(); ir(0); } };
    async function recuperarMedia() {
      if (destruido || E !== yo || renovando) return;
      if (Date.now() - ultimaRenovacion < 30000) { pausar(); App().toast('No se pudo reproducir. Reabre la sesión para reintentar.', true); return; }
      ultimaRenovacion = Date.now();
      const pos = tiempo(), seguir = corriendo;
      pausar();
      renovando = (async () => {
        try {
          const d = await App().api('/academy/cursos/'+encodeURIComponent(yo.slug)+'/sesiones/'+encodeURIComponent(yo.clave)+'/media');
          if (destruido || E !== yo) return;
          const n = d.sesion?.narracion || {}, a = d.sesion?.animacion || {};
          const misma = (vieja, nueva) => !!nueva && new URL(vieja, location.href).pathname === new URL(nueva, location.href).pathname;
          if ((media && !misma(nar.audio, n.audio)) || (video && !misma(anim.video, a.video))) throw Error('El contenido cambió; reabre la sesión.');
          const cargar = (el, url) => new Promise((resolve, reject) => {
            const fin = () => { clearTimeout(timer); el.removeEventListener('loadedmetadata', listo); el.removeEventListener('error', fallo); };
            const listo = () => { fin(); resolve(); }, fallo = () => { fin(); reject(Error('El recurso no está disponible')); };
            const timer = setTimeout(fallo, 15000);
            el.addEventListener('loadedmetadata', listo); el.addEventListener('error', fallo); el.src = url; el.load();
          });
          await Promise.all([media && cargar(media, n.audio), video && cargar(video, a.video)]);
          if (destruido || E !== yo) return;
          if (media) nar.audio = n.audio;
          if (video) anim.video = a.video;
          ir(pos); tAnterior = tiempo();
          if (n.subtitulos) cargarSubtitulos(n.subtitulos).catch(() => {});
          if (seguir) play();
        } catch (_) { if (!destruido && E === yo) App().toast('No se pudo recuperar el recurso. Comprueba tu acceso y conexión y reabre la sesión.', true); }
      })();
      try { await renovando; } finally { renovando = null; }
    }
    function play() {
      if (destruido || E !== yo) return;
      corriendo = true; ultimoTick = 0; esc_.querySelector('.e-inicio')?.remove();
      bPlay.innerHTML = I('pausa'); bPlay.setAttribute('aria-label', 'Pausar');
      if (maestro) maestro.play().catch(() => { if (maestro.error) recuperarMedia(); else if (!destruido && E === yo) { pausar(); App().toast('No se pudo iniciar la reproducción. Inténtalo nuevamente.', true); } });
      if (video && media) { video.muted = true; video.play().catch(() => { if (video.error) recuperarMedia(); }); }
      cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
    }
    function pausar() {
      corriendo = false; bPlay.innerHTML = ic('run'); bPlay.setAttribute('aria-label', 'Reproducir');
      maestro?.pause(); if (video && media) video.pause();
      render(); guardarPos(false);
    }
    function ir(t) {
      t = Math.max(0, Math.min(dur(), t));
      if (maestro) maestro.currentTime = t; else reloj = t;
      if (video && media) video.currentTime = Math.min(video.duration || t, t);
      render();
    }
    bPlay.onclick = () => corriendo ? pausar() : play();
    esc_.querySelector('.e-inicio').onclick = play;
    host.querySelector('[data-c=atras]').onclick = () => { ir(tiempo() - 10); tAnterior = tiempo(); };
    host.querySelector('[data-c=pasoAnt]')?.addEventListener('click', () => pasoRel(-1));
    host.querySelector('[data-c=pasoSig]')?.addEventListener('click', () => pasoRel(1));
    rango.oninput = () => { ir(rango.value / 100 * dur()); tAnterior = tiempo(); };
    host.querySelector('[data-c=vel]').onchange = e => { vel = Number(e.target.value); guardarLS('ac_vel', vel); if (maestro) maestro.playbackRate = vel; };
    host.querySelector('[data-c=mute]')?.addEventListener('click', e => { media.muted = !media.muted; e.currentTarget.innerHTML = media.muted ? ic('mute') : ic('vol'); });
    host.querySelector('.vol')?.addEventListener('input', e => { vol = Number(e.target.value); media.volume = vol; guardarLS('ac_vol', vol); });
    host.querySelector('[data-c=cc]')?.addEventListener('click', e => { subs = !subs; guardarLS('ac_cc', subs ? '1' : '0'); e.currentTarget.setAttribute('aria-pressed', String(subs)); render(); });
    host.querySelector('[data-c=trans]')?.addEventListener('click', e => { trans.hidden = !trans.hidden; e.currentTarget.setAttribute('aria-pressed', String(!trans.hidden)); render(); });
    host.querySelector('[data-c=full]').onclick = () => document.fullscreenElement ? document.exitFullscreen() : R.requestFullscreen?.().catch(() => {});
    R.addEventListener('keydown', e => {
      if (e.target.closest('select, input')) return;
      if (e.key === ' ' || e.key === 'k') { e.preventDefault(); corriendo ? pausar() : play(); }
      if (e.key === 'ArrowRight') { e.preventDefault(); ir(tiempo() + 5); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); ir(tiempo() - 5); }
      if (e.key === 'c') host.querySelector('[data-c=cc]')?.click();
      if (e.key === '.') { e.preventDefault(); pasoRel(1); }
      if (e.key === ',') { e.preventDefault(); pasoRel(-1); }
    });
    if (maestro) { maestro.addEventListener('loadedmetadata', () => { if (posInicial && posInicial < maestro.duration - 2) maestro.currentTime = posInicial; render(); }); maestro.addEventListener('ended', pausar); maestro.addEventListener('timeupdate', () => { if (!corriendo) render(); }); }
    media?.addEventListener('error', recuperarMedia); video?.addEventListener('error', recuperarMedia);
    render();
    return { tiempo, pausar: () => { if (corriendo) pausar(); }, destruir: () => { destruido = true; cancelAnimationFrame(raf); maestro?.pause(); video?.pause(); if (media) { media.removeEventListener('error', recuperarMedia); media.removeAttribute('src'); media.load(); } if (video) { video.removeEventListener('error', recuperarMedia); video.removeAttribute('src'); video.load(); } } };
  }

  // ── Editor de código (textarea + capa resaltada; sin dependencias) ───
  function editor(host, lenguaje, alCambiar) {
    const leng = lenguaje === 'web' ? 'html' : lenguaje;
    const sangria = lenguaje === 'python' ? '    ' : '  ';
    host.innerHTML = `<div class="ac-editor"><div class="nums" aria-hidden="true">1</div><div class="capa"><pre aria-hidden="true"><code></code></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" aria-label="Editor de código. Ctrl+Enter ejecuta; Esc para salir con Tab."></textarea></div></div>`;
    const ta = host.querySelector('textarea'), pre = host.querySelector('pre code'), nums = host.querySelector('.nums'), capa = host.querySelector('.capa');
    let ejId = null, trampaTab = true;
    const pintar = () => {
      pre.innerHTML = T.resaltar(ta.value, leng) + '\n';
      const n = ta.value.split('\n').length; nums.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
      ta.style.height = pre.parentElement.offsetHeight + 'px'; ta.style.width = Math.max(capa.clientWidth, pre.parentElement.scrollWidth) + 'px';
    };
    let guardT;
    const guardar = () => { if (guardT) { clearTimeout(guardT); guardT = 0; guardarLS(claveCodigo(ejId), ta.value); } };
    ta.addEventListener('input', () => { pintar(); alCambiar?.(ta.value, ejId); clearTimeout(guardT); guardT = setTimeout(() => { guardT = 0; guardarLS(claveCodigo(ejId), ta.value); }, 400); });
    ta.addEventListener('keydown', e => {
      if (e.key === 'Escape') { trampaTab = false; return; }
      if (ta.readOnly) return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); host.dispatchEvent(new CustomEvent('ejecutar')); return; }
      const { selectionStart: a, selectionEnd: z, value: v } = ta;
      if (e.key === 'Tab' && trampaTab) {
        e.preventDefault();
        const ini = v.lastIndexOf('\n', a - 1) + 1;
        if (e.shiftKey) { const l = v.slice(ini); const quita = l.startsWith(sangria) ? sangria.length : (l.match(/^ +/)?.[0].length || 0); ta.setRangeText('', ini, ini + Math.min(quita, sangria.length), 'preserve'); }
        else if (a !== z && v.slice(a, z).includes('\n')) { const bloque = v.slice(ini, z).replace(/^/gm, sangria); ta.setRangeText(bloque, ini, z, 'select'); }
        else ta.setRangeText(sangria, a, z, 'end');
        ta.dispatchEvent(new Event('input')); return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        const ini = v.lastIndexOf('\n', a - 1) + 1, linea = v.slice(ini, a), base = linea.match(/^[ \t]*/)[0];
        const extra = (lenguaje === 'python' && /:\s*$/.test(linea)) || (lenguaje !== 'python' && /[{[(]\s*$/.test(linea)) ? sangria : '';
        e.preventDefault(); ta.setRangeText('\n' + base + extra, a, z, 'end'); ta.dispatchEvent(new Event('input'));
      }
    });
    ta.addEventListener('blur', () => { trampaTab = true; });
    new ResizeObserver(pintar).observe(host);
    pintar();
    return {
      valor: () => ta.value,
      poner: (codigo, id) => {
        // Guarda YA lo pendiente del ejercicio anterior: si no, el guardado diferido lo escribiría con el id nuevo
        guardar();
        ejId = id; ta.value = codigo || ''; pintar(); alCambiar?.(ta.value, ejId); host.closest('.ac-editor-zona')?.querySelector('.ac-editor')?.scrollTo(0, 0);
      },
      actualizar: codigo => { guardar(); ta.value = codigo; pintar(); },
      guardar,
      foco: () => ta.focus({ preventScroll: true }),
      titulo: titulo => { const t = host.closest('.ac-editor-zona')?.querySelector('#ac-ed-tit'); if (t) t.textContent = titulo; },
      ejercicio: () => ejId,
    };
  }

  // ── Banco de trabajo: Código (editor + consola o vista previa) · Nexa ──
  function banco(host, ejecutor) {
    const web = ejecutor === 'web';
    host.innerHTML = `<div class="asa" aria-hidden="true"></div>
      <div class="ac-banco-tabs" role="tablist"><button class="tab" type="button" role="tab" data-t="codigo" aria-selected="true">${ic('codigo')} Código</button><button class="tab" type="button" role="tab" data-t="nexus" aria-selected="false">${ic('nexus')} Nexa</button><span class="esp"></span><span class="estado" id="ac-motor"></span><button class="ac-ico" type="button" data-cerrar-hoja aria-label="Cerrar" hidden>${I('x')}</button></div>
      <div class="vista" data-v="codigo">
        <div class="ac-editor-zona"><div class="ac-editor-h"><span id="ac-ed-tit">${web ? 'index.html' : ejecutor === 'python' ? 'main.py' : 'main.js'}</span><span class="esp"></span>
          ${web ? `<label style="display:flex;gap:6px;align-items:center;font:600 11.5px var(--lv-font)"><input type="checkbox" id="ac-js"> JavaScript</label>` : ''}
          <button type="button" data-reiniciar title="Volver al código inicial">${ic('limpiar')}</button><button type="button" class="run" data-run>${ic('run')} ${web ? 'Actualizar' : 'Ejecutar'}</button></div>
          <div id="ac-ed" style="flex:1;min-height:0;display:flex;flex-direction:column"></div></div>
        ${web ? `<iframe class="ac-previa" id="ac-previa" title="Vista previa (aislada)"></iframe>`
          : `<div class="ac-consola"><div class="ac-consola-h">Consola<span class="esp"></span><button type="button" data-limpiar>Limpiar</button><button type="button" data-ayuda-error hidden>${ic('nexus')} Explicar error</button></div><pre id="ac-out" aria-live="polite"><span class="info">Pulsa Ejecutar (Ctrl+Enter). Tu código corre aislado en tu navegador.</span></pre>
          <div class="ac-entrada"><label for="ac-stdin">Datos para ejecución manual (no es tu respuesta)</label><textarea id="ac-stdin" rows="1" placeholder="Una línea por cada input()" spellcheck="false"></textarea></div></div>`}
      </div>
      <div class="vista" data-v="nexus" hidden></div>`;
    const ed = E.editor = editor(host.querySelector('#ac-ed'), ejecutor, (codigo, id) => { if (id) { const campo = campoSolucion(id); if (campo && campo.value !== codigo) campo.value = codigo; } });
    const out = host.querySelector('#ac-out'), motor = host.querySelector('#ac-motor'), bRun = host.querySelector('[data-run]');
    const primerCodigo = E.d.sesion.bloques.find(b => b.tipo === 'codigo' && (b.ejecutable || true));
    const guardado = leerLS(claveCodigo(null));
    const ej0 = E.d.sesion.bloques.find(b => b.tipo === 'ejercicio');
    if (ej0 && !guardado) activarEjercicio(ej0, true); else ed.poner(guardado ?? primerCodigo?.codigo ?? (web ? '<h1>Hola</h1>\n<style>\n  h1 { color: teal; }\n</style>' : ''), null);
    const escribir = (txt, cls) => { if (!out) return; const sp = document.createElement('span'); if (cls) sp.className = cls; sp.textContent = txt; out.appendChild(sp); out.scrollTop = out.scrollHeight; };
    let ejecutando = false;
    async function ejecutar() {
      if (web) { window.AcademyEjecutor.vistaPrevia(host.querySelector('#ac-previa'), { html: ed.valor(), scripts: !!host.querySelector('#ac-js')?.checked }, () => {}); return; }
      if (ejecutando) { window.AcademyEjecutor.cancelar(); return; }
      if (E.comprobando) return;
      const yo = E;
      ejecutando = true; yo.ejecutando = true; out.textContent = ''; host.querySelector('[data-ayuda-error]').hidden = true;
      bRun.className = 'stop'; bRun.innerHTML = `${ic('stop')} Detener`;
      E.ultimoCodigo = ed.valor();
      const r = await window.AcademyEjecutor.ejecutar({ lenguaje: ejecutor, codigo: ed.valor(), entrada: host.querySelector('#ac-stdin').value, onSalida: (t, err) => escribir(t, err ? 'err' : ''), onEstado: s => { motor.textContent = s === 'cargando' ? 'Cargando Python…' : 'Ejecutando…'; } });
      ejecutando = false; yo.ejecutando = false; if (E !== yo) return; bRun.className = 'run'; bRun.innerHTML = `${ic('run')} Ejecutar`;
      motor.textContent = r.ms ? `${r.ms} ms` : '';
      if (r.error) { escribir((out.textContent ? '\n' : '') + r.error + '\n', 'err'); E.ultimoError = r.error; host.querySelector('[data-ayuda-error]').hidden = !!r.cancelado; }
      else { E.ultimoError = ''; if (!out.textContent) escribir('(el programa no imprimió nada)\n', 'info'); escribir(`\n✓ Terminó en ${r.ms} ms\n`, 'okk'); }
    }
    bRun.onclick = ejecutar;
    host.querySelector('#ac-ed').addEventListener('ejecutar', ejecutar);
    host.querySelector('[data-limpiar]')?.addEventListener('click', () => { out.textContent = ''; });
    host.querySelector('[data-ayuda-error]')?.addEventListener('click', () => { mostrarBanco('nexus'); E.nexus?.pedir('error'); });
    host.querySelector('[data-reiniciar]').onclick = () => { if (E.comprobando || E.ejecutando) return; const ej = E.ejActivo; ed.poner(ej ? ej.inicial || '' : primerCodigo?.codigo || '', ej?.id || null); guardarLS(claveCodigo(ej?.id), ed.valor()); };
    host.querySelector('#ac-js')?.addEventListener('change', ejecutar);
    if (web) setTimeout(ejecutar, 50);
    host.querySelector('.ac-banco-tabs').addEventListener('click', e => { const t = e.target.closest('[data-t]'); if (t) mostrarBanco(t.dataset.t, true); });
    host.querySelector('[data-cerrar-hoja]').onclick = cerrarHoja;
    E.nexus = nexus(host.querySelector('[data-v=nexus]'));
    if (ejecutor === 'python') {
      const p = setInterval(() => { const s = window.AcademyEjecutor.estado('python'); if (s === 'listo') { motor.textContent = 'Python listo'; clearInterval(p); } else if (s === 'cargando') motor.textContent = 'Preparando Python…'; }, 700);
      E.limpiezas.push(() => clearInterval(p));
    }
  }
  function mostrarBanco(tab, desdeTabs) {
    const b = $('#ac-banco'); if (!b) return;
    if (!matchMedia('(min-width: 900px)').matches && !b.classList.contains('hoja') && !desdeTabs) { b.classList.add('hoja'); b.querySelector('[data-cerrar-hoja]').hidden = false; }
    if (matchMedia('(min-width: 900px)').matches) { $('.ac-apr')?.classList.remove('sin-banco'); $('.ac-apr-barra [data-a=banco]')?.setAttribute('aria-pressed', 'true'); }
    $$('.ac-banco-tabs [data-t]', b).forEach(t => t.setAttribute('aria-selected', String(t.dataset.t === tab)));
    $$('.vista', b).forEach(v => { v.hidden = v.dataset.v !== tab; });
    if (tab === 'nexus') b.querySelector('.ac-nexus textarea')?.focus({ preventScroll: true });
  }
  function cerrarHoja() { const b = $('#ac-banco'); b?.classList.remove('hoja'); if (b) b.querySelector('[data-cerrar-hoja]').hidden = true; }
  function fab(soloNexus) {
    $('.ac-fab')?.remove();
    if (soloNexus) return;
    const f = document.createElement('div'); f.className = 'ac-fab';
    f.innerHTML = `<button type="button" data-f="nexus">${ic('nexus')} Nexa</button><button type="button" class="pri" data-f="codigo">${ic('codigo')} Editor</button>`;
    f.onclick = e => { const b = e.target.closest('[data-f]'); if (b) mostrarBanco(b.dataset.f); };
    document.body.appendChild(f);
  }

  // ── Nexa Academy ────────────────────────────────────────────────────
  function nexus(host) {
    const sesion = !!(localStorage.getItem('token'));
    host.innerHTML = `<div class="ac-nexus"><div class="ac-nexus-msgs" aria-live="polite"><div class="m nx">Hola, soy Nexa. Conozco esta sesión, tu ejercicio y tu código. Te doy pistas y explicaciones; las soluciones completas las construyes tú. 🙂<small>Tutor de Lurveta Academy</small></div></div>
      <div class="ac-nexus-acc">${[['explicar', 'Explica esta sesión'], ['pista', 'Dame una pista'], ['error', 'Analiza mi error'], ['codigo', 'Explica mi código'], ['ejercicio', 'Más ejercicios'], ['repaso', '¿Qué repaso?']].map(([m, t]) => `<button type="button" data-m="${m}">${t}</button>`).join('')}</div>
      <form class="ac-nexus-form"><label class="ac-sr" for="ac-nx-q">Pregunta a Nexa</label><textarea id="ac-nx-q" rows="1" placeholder="${sesion ? 'Pregunta lo que no entiendas…' : 'Entra para hablar con Nexa'}"${sesion ? '' : ' disabled'}></textarea><button type="submit" aria-label="Enviar"${sesion ? '' : ' disabled'}>${ic('enviar')}</button></form>
      <p class="ac-nexus-pie" id="ac-nx-cuota">Usa el mismo cupo de Nexa que el chat.</p></div>`;
    const msgs = host.querySelector('.ac-nexus-msgs'), q = host.querySelector('textarea');
    const poner = (html, quien, pie) => { const d = document.createElement('div'); d.className = `m ${quien}`; d.innerHTML = html + (pie ? `<small>${esc(pie)}</small>` : ''); msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight; return d; };
    const nivel = {}; let ayuda = null, conAyuda = [];   // ayuda: por dónde va la respuesta de ayuda, sin lo que se escribió
    const zona = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) { return ''; } })();
    const apoyo = (respuesta, enviar) => window.LurvetaApoyo.abrir({ respuesta, enviar,
      alSalir: (r, dicho) => { if (r) { poner(esc(dicho), 'yo'); poner(T.markdown(r.texto), 'nx', r.fuente || 'Nexa'); } } });   // ya habla de otra cosa: sigue en el tutor
    async function pedir(modo, pregunta) {
      if (!sesion) { location.href = App().loginURL(); return; }
      const ej = E.ejActivo, cod = E.editor?.valor() || '';
      if (modo === 'error' && !E.ultimoError) { poner('Ejecuta tu código primero: cuando haya un error, te ayudo a entenderlo.', 'nx'); return; }
      if (modo === 'pista') nivel[ej?.id || '_'] = Math.min(3, (nivel[ej?.id || '_'] || 0) + 1);
      const etiquetas = { alternativa: 'Explícamelo de otra forma', explicar: 'Explícame esta sesión', pista: `Pista ${nivel[ej?.id || '_'] || 1}${ej ? ` para «${ej.titulo || 'el ejercicio'}»` : ''}`, error: 'Analiza mi error', codigo: 'Explica mi código', ejercicio: 'Propón más ejercicios', repaso: '¿Qué debería repasar?' };
      const mio = poner(esc(pregunta || etiquetas[modo]), 'yo');
      const esperando = poner('<span class="ac-muted">Nexa está pensando…</span>', 'nx');
      try {
        const mandar = (pregunta, ayuda) => App().api('/academy/tutor', { method: 'POST', body: { curso: E.slug, sesion: E.clave, ejercicio: ej?.id || null, modo, pregunta: pregunta || '', codigo: ['explicar', 'repaso', 'alternativa'].includes(modo) && (!pregunta || modo === 'alternativa') ? '' : cod, error: modo === 'error' ? E.ultimoError : '', nivelPista: nivel[ej?.id || '_'] || 1, contexto: contextoTurno(), ayuda: { estado: ayuda, zona, tarjeta: true } } });
        const r = await mandar(pregunta, ayuda);
        // La respuesta de ayuda sale en su tarjeta, a pantalla completa; aquí no queda nada de lo que escribió
        if (r.ayuda?.tarjeta && window.LurvetaApoyo) { [...conAyuda, mio, esperando].forEach(x => x.remove()); conAyuda = []; ayuda = null; return apoyo(r, mandar); }
        ayuda = r.ayuda?.estado || null; if (r.ayuda) conAyuda.push(mio, esperando);
        esperando.innerHTML = T.markdown(r.texto) + `<small>${esc(r.ayuda ? 'Nexa' : r.fuente || 'Nexa')}</small>`;
        if (r.cuota) host.querySelector('#ac-nx-cuota').textContent = r.cuota.uso ? `Tu uso de Nexa: te queda ${r.cuota.uso.queda} %. Se renueva ${new Date(r.cuota.uso.primero.reinicio).toLocaleString('es-CO', { weekday: 'long', hour: 'numeric', minute: '2-digit' })}.` : r.cuota.premium ? `Premium: te quedan ${(r.cuota.premiumLimites || []).map(l => `${l.quedan} de ${l.max} ${l.nombre} (se reinicia ${new Date(l.reinicio).toLocaleString('es-CO', { weekday: 'short', hour: 'numeric', minute: '2-digit' })})`).join(' y ') || 'mensajes de Nexa'}.` : `${Number(r.cuota.restantesHoy) === 1 ? 'Te queda' : 'Te quedan'} ${App().cuantos(r.cuota.restantesHoy, 'mensaje', 'mensajes')} gratis hoy${r.cuota.creditos ? ` y ${App().cuantos(r.cuota.creditos, 'crédito', 'créditos')}` : ''}.`;
      } catch (e) { esperando.innerHTML = `<span style="color:var(--lv-danger)">${esc(e.message)}</span>`; }
      msgs.scrollTop = msgs.scrollHeight;
    }
    host.querySelector('.ac-nexus-acc').onclick = e => { const b = e.target.closest('[data-m]'); if (b) pedir(b.dataset.m); };
    host.querySelector('form').onsubmit = e => { e.preventDefault(); const t = q.value.trim(); if (!t) return; q.value = ''; pedir(/error|falla|no funciona/i.test(t) && E.ultimoError ? 'error' : 'explicar', t); };
    q.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); host.querySelector('form').requestSubmit(); } });
    return { pedir };
  }
  const contextoTurno = () => { const t = E?.turnos?.[E.turno]; return t ? `Turno ${E.turno + 1} de ${E.turnos.length} (${t.etiqueta}: ${t.titulo})` : ''; };

  window.AcademyAprender = { abrir, salir, _estadoEscena: estadoEscena, _parseVTT: parseVTT, _irA: k => irA(k) };
})();
