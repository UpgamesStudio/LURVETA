/* Lurveta Academy · entorno de aprendizaje.
   Sesión (animación + narración + subtítulos + transcripción + contenido), editor con
   resaltado, consola, ejercicios de práctica, preguntas corregidas en el servidor, marcadores,
   reanudación, modo concentración y NEXUS como tutor. */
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
    pista: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>', limpiar: '<path d="M5 7h14M10 11v6M14 11v6M6.5 7l1 13h9l1-13M9.5 7V4h5v3"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  };
  const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;

  let E = null;   // estado de la sesión abierta
  function salir() {
    if (!E) return;
    guardarPos(true);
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
    if (matchMedia('(min-width: 1280px)').matches && nav) { $('.ac-apr').classList.toggle('sin-nav'); return; }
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
      <p>${ses.resumen ? esc(ses.resumen) : 'Has terminado la parte gratuita. Sigue aprendiendo con el mismo editor, NEXUS y todo el curso.'}</p>
      ${o.estadoAdquisicion === 'suspendida' ? `<div class="ac-fb mal">Tu acceso a este curso está en revisión. Escríbenos desde «Reportar un problema».</div>` : ''}
      <div class="ac-opciones">
        <div class="ac-opcion"><span>Pago único · para siempre</span><b>${App().fmtUC(o.precioUC || 650)} UC</b><span>Incluye todas las actualizaciones del curso.</span>
          ${o.sesion ? `<button class="ac-btn pri" type="button" data-comprar>Desbloquear el curso</button>` : `<a class="ac-btn pri" href="${App().loginURL()}">Entrar para desbloquear</a>`}</div>
        ${mensual || anual ? `<div class="ac-opcion"><span>Con Premium mensual o anual</span><b>${mensual ? `US$${String(mensual.usd).replace('.', ',')}` : 'Premium'}<small style="font:500 12px var(--lv-font);color:var(--lv-muted)"> /30 días</small></b><span>Todos los cursos de Academy mientras dure${anual ? ` · anual US$${String(anual.usd).replace('.', ',')}` : ''}.</span>
          <a class="ac-btn" href="./biblioteca.html?plan=1">Ver Premium</a></div>` : ''}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">${d?.anterior ? `<a class="ac-btn sm" href="?c=${encodeURIComponent(slug)}&s=${encodeURIComponent(d.anterior.clave)}" data-nav>${I('volver')} Sesión anterior</a>` : ''}<a class="ac-btn sm" href="?c=${encodeURIComponent(slug)}" data-nav>Ver el temario</a></div>
    </div></div>`;
    m.querySelector('[data-comprar]')?.addEventListener('click', () => App().comprar({ slug, titulo: curso?.curso?.titulo || 'el curso' }, { precioUC: o.precioUC, upcoins: o.upcoins }, () => { App().S.curso = null; abrir(m, slug, E?.clave || ses.clave, { volver: E?.volver }); }));
  }

  // ── Sesión ───────────────────────────────────────────────────────────
  function pintarSesion(m) {
    const d = E.d, s = d.sesion, c = d.curso;
    document.title = `${s.titulo} · ${c.titulo}`;
    const ej = s.bloques.filter(b => b.tipo === 'ejercicio');
    const conBanco = !!c.ejecutor;
    barra({ titulo: s.titulo, sub: `${c.titulo} · ${d.modulo.titulo}`, pos: `${d.posicion.indice}/${d.posicion.total}`, conBanco });
    m.innerHTML = `<div class="ac-apr${conBanco ? '' : ' sin-banco'}">
      <nav class="ac-apr-nav" aria-label="Temario">${temarioHTML()}</nav>
      <article class="ac-apr-cont"><div class="in">
        <span class="ac-ojo">${esc(d.modulo.titulo)}${d.gratis && !d.acceso ? ' · sesión gratuita' : ''}</span>
        <h1>${esc(s.titulo)}</h1>
        ${s.resumen ? `<p class="resumen">${esc(s.resumen)}</p>` : ''}
        ${s.narracion || s.animacion ? '<div id="ac-rep"></div>' : ''}
        ${s.objetivos?.length ? `<div class="ac-nota consejo" style="margin-top:18px"><b>En esta sesión</b><ul style="margin:6px 0 0;padding-left:20px">${s.objetivos.map(o => `<li>${esc(o)}</li>`).join('')}</ul></div>` : ''}
        <div class="ac-prosa" id="ac-bloques" style="margin-top:22px">${s.bloques.map((b, i) => bloque(b, i, c)).join('')}</div>
        <div class="ac-fin" id="ac-fin"></div>
        ${!d.sesionIniciada ? `<p class="ac-muted" style="margin-top:14px;font-size:13px">Estás aprendiendo sin cuenta: <a href="${App().loginURL()}">entra</a> para guardar tu progreso.</p>` : ''}
        <p style="margin-top:10px"><button class="ac-btn sm txt" type="button" data-incidencia>${I('alerta')} Reportar un problema</button></p>
      </div></article>
      ${conBanco ? `<aside class="ac-banco" id="ac-banco" aria-label="Editor, consola y NEXUS"></aside>` : ''}
    </div>`;
    m.querySelector('[data-incidencia]').onclick = () => App().incidencia(E.slug, E.clave);
    $('.ac-apr-nav [aria-current]')?.scrollIntoView({ block: 'center' });
    if (s.narracion || s.animacion) E.rep = reproductor($('#ac-rep'), s, d.progreso?.pos || 0);
    pintarFin();
    enlazarBloques();
    if (conBanco) { banco($('#ac-banco'), c.ejecutor); fab(); window.AcademyEjecutor.precargar(c.ejecutor); }
    else fab(true);
    // Guardado de posición
    const t = setInterval(() => guardarPos(false), 15000);
    const vis = () => { if (document.visibilityState === 'hidden') guardarPos(true); };
    document.addEventListener('visibilitychange', vis);
    E.limpiezas.push(() => clearInterval(t), () => document.removeEventListener('visibilitychange', vis));
  }
  function guardarPos(salida) {
    if (!E?.d?.sesionIniciada) return;
    const pos = E.rep ? Math.floor(E.rep.tiempo()) : 0;
    if (!salida && Math.abs(pos - E.ultimaPos) < 3) return;
    E.ultimaPos = pos;
    const url = `${App().API}/academy/cursos/${encodeURIComponent(E.slug)}/sesiones/${encodeURIComponent(E.clave)}/progreso`;
    let tk = ''; try { tk = localStorage.getItem('token') || ''; } catch (_) {}
    fetch(url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` }, body: JSON.stringify({ pos }) }).catch(() => {});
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
        await App().api(`/academy/cursos/${encodeURIComponent(E.slug)}/sesiones/${encodeURIComponent(E.clave)}/progreso`, { method: 'POST', body: { pos: Math.floor(E.rep?.tiempo() || 0), completar: true } });
        E.d.progreso = { ...(E.d.progreso || {}), completada: true };
        if (App().S.curso) App().S.curso = null;   // el temario se refresca al volver
        App().toast('¡Sesión completada!'); pintarFin();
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
          : f === 'salida' || f === 'codigo' ? `<textarea class="ac-resp" name="p-${esc(b.id)}" spellcheck="false" placeholder="${f === 'salida' ? 'Lo que imprime el programa' : 'Tu respuesta'}"></textarea>` : `<input class="ac-resp" name="p-${esc(b.id)}" autocomplete="off"${f === 'numero' ? ' inputmode="decimal"' : ''}>`;
        return `<section class="ac-ej" data-pregunta="${esc(b.id)}" data-formato="${esc(f)}"><div class="ac-ej-h"><span class="tipo">Comprueba</span><h3>${r === true ? 'Respondida ✓' : 'Pregunta'}</h3></div>
          <div class="ac-ej-b"><div>${T.markdown(b.enunciado)}</div>${b.codigo ? `<pre class="ac-code"><code>${T.resaltar(b.codigo, b.lenguaje || c.lenguaje)}</code></pre>` : ''}${campo}
          <div class="acciones">${E.d.sesionIniciada ? `<button class="ac-btn sm pri" type="button" data-comprobar>Comprobar</button>` : `<a class="ac-btn sm" href="${App().loginURL()}">Entra para comprobar</a>`}</div><div class="fb" aria-live="polite"></div></div></section>`;
      }
      case 'ejercicio': {
        const hecho = E.d.progreso?.ejercicios?.[b.id];
        return `<section class="ac-ej" data-ejercicio="${esc(b.id)}"><div class="ac-ej-h"><span class="tipo">Ejercicio</span><h3>${esc(b.titulo || 'Practica')}</h3>${hecho ? `<span class="ac-chip ok">${I('ok')} Superado</span>` : ''}</div>
          <div class="ac-ej-b"><div>${T.markdown(b.enunciado)}</div>
          ${b.pruebas?.length ? `<ul class="ac-pruebas" data-lista>${b.pruebas.map((p, k) => `<li data-k="${k}">${I('circulo')}<span>${esc(p.nombre || `Prueba ${k + 1}`)}${p.entrada ? ` · entrada: <code>${esc(p.entrada.replace(/\n/g, '⏎'))}</code>` : ''}</span></li>`).join('')}</ul>` : ''}
          <div class="acciones"><button class="ac-btn sm pri" type="button" data-abrir-ej>${ic('codigo')} Abrir en el editor</button><button class="ac-btn sm" type="button" data-comprobar-ej>Comprobar</button>${b.pistas?.length ? `<button class="ac-btn sm" type="button" data-pista>${ic('pista')} Pista</button>` : ''}<button class="ac-btn sm txt" type="button" data-pista-nexus>${ic('nexus')} Pista de NEXUS</button></div>
          <div class="fb" aria-live="polite"></div><p class="ac-muted" style="font-size:12px">Práctica: se comprueba en tu navegador y cuenta para tu progreso. Las evaluaciones del módulo se corrigen en el servidor.</p></div></section>`;
      }
    }
    return '';
  }
  const bloquePor = (id, tipo) => E.d.sesion.bloques.find(b => b.tipo === tipo && b.id === id);

  function enlazarBloques() {
    const cont = $('#ac-bloques');
    cont.addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      const s = E.d.sesion;
      if (t.dataset.copiar != null) { navigator.clipboard?.writeText(s.bloques[t.dataset.copiar].codigo).then(() => App().toast('Código copiado')); return; }
      if (t.dataset.probar != null) { E.editor?.poner(s.bloques[t.dataset.probar].codigo, null); mostrarBanco('codigo'); App().toast('Código en el editor: pulsa Ejecutar'); return; }
      const ejEl = t.closest('[data-ejercicio]');
      if (ejEl) {
        const b = bloquePor(ejEl.dataset.ejercicio, 'ejercicio');
        if (t.hasAttribute('data-abrir-ej')) { activarEjercicio(b); return; }
        if (t.hasAttribute('data-comprobar-ej')) { if (E.ejActivo?.id !== b.id) activarEjercicio(b, true); await comprobarEjercicio(b, ejEl); return; }
        if (t.hasAttribute('data-pista')) { const n = E.pistas[b.id] = Math.min((E.pistas[b.id] || 0) + 1, b.pistas.length); ejEl.querySelector('.fb').innerHTML = b.pistas.slice(0, n).map((p, k) => `<div class="ac-nota consejo"><b>Pista ${k + 1}</b>${T.markdown(p)}</div>`).join(''); return; }
        if (t.hasAttribute('data-pista-nexus')) { if (E.ejActivo?.id !== b.id) activarEjercicio(b, true); mostrarBanco('nexus'); E.nexus?.pedir('pista'); return; }
      }
      const pq = t.closest('[data-pregunta]');
      if (pq && t.hasAttribute('data-comprobar')) {
        const b = bloquePor(pq.dataset.pregunta, 'pregunta'), els = $$(`[name="p-${CSS.escape(b.id)}"]`, pq);
        const valor = b.formato === 'multiple' ? els.filter(x => x.checked).map(x => x.value) : els[0]?.type === 'radio' ? (els.find(x => x.checked)?.value || '') : els[0]?.value || '';
        pq._intentos = (pq._intentos || 0) + 1;
        t.disabled = true;
        try {
          const r = await App().api(`/academy/cursos/${encodeURIComponent(E.slug)}/sesiones/${encodeURIComponent(E.clave)}/preguntas/${encodeURIComponent(b.id)}`, { method: 'POST', body: { valor, rendirse: pq._intentos >= 3 } });
          pq.querySelector('.fb').innerHTML = r.revision ? '<div class="ac-fb">La revisa el equipo.</div>' : `<div class="ac-fb ${r.correcta ? 'bien' : 'mal'}">${r.correcta ? '¡Correcto!' : pq._intentos >= 3 ? 'Esta era difícil. Mira la explicación:' : 'Todavía no. Piénsalo otra vez (puedes pedir ayuda a NEXUS).'}${r.explicacion ? `<div style="margin-top:6px">${T.markdown(r.explicacion)}</div>` : ''}</div>`;
          if (r.correcta) pq.querySelector('h3').textContent = 'Respondida ✓';
        } catch (err) { App().toast(err.message, true); }
        t.disabled = false;
      }
    });
  }
  function claveCodigo(ejId) { return `ac_cod:${E.slug}:${E.clave}:${ejId || 'libre'}`; }
  function activarEjercicio(b, silencioso) {
    E.ejActivo = b;
    const previo = leerLS(claveCodigo(b.id));
    E.editor?.poner(previo ?? b.inicial ?? '', b.id);
    E.editor?.titulo(b.titulo || 'Ejercicio');
    if (!silencioso) { mostrarBanco('codigo'); E.editor?.foco(); }
  }
  async function comprobarEjercicio(b, el) {
    const codigo = E.editor.valor(), lista = el.querySelector('[data-lista]'), fb = el.querySelector('.fb');
    const lenguaje = b.lenguaje || E.d.curso.ejecutor;
    if (!b.pruebas?.length) { fb.innerHTML = '<div class="ac-fb">Este ejercicio no tiene pruebas automáticas: ejecútalo y revisa el resultado.</div>'; return; }
    fb.innerHTML = '<div class="ac-fb">Comprobando…</div>';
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
        if (r.error) { detalle = `<code>${esc(r.error.split('\n').slice(-2).join('\n'))}</code>`; E.ultimoError = r.error; }
        else if (p.salida) { pasa = norm(r.salida) === norm(p.salida); if (!pasa) detalle = `Se esperaba <code>${esc(p.salida)}</code> y salió <code>${esc(norm(r.salida) || '(nada)')}</code>`; }
        else if (p.contiene) { pasa = r.salida.includes(p.contiene); if (!pasa) detalle = `La salida debe incluir <code>${esc(p.contiene)}</code>`; }
        else pasa = true;
      }
      if (pasa) bien++;
      if (li) { li.className = pasa ? 'bien' : 'mal'; li.querySelector('svg').outerHTML = pasa ? I('okc') : I('alerta'); if (detalle) li.querySelector('span').insertAdjacentHTML('beforeend', `<br>${detalle}`); }
      if (li && li.querySelectorAll('br').length > 1) { const sp = li.querySelector('span'); sp.innerHTML = sp.innerHTML.split('<br>').slice(0, 2).join('<br>'); }
    }
    const todo = bien === b.pruebas.length;
    fb.innerHTML = `<div class="ac-fb ${todo ? 'bien' : 'mal'}">${todo ? '¡Superado! Todas las pruebas pasan.' : `${bien} de ${b.pruebas.length} pruebas superadas.`}</div>`;
    if (E.d.sesionIniciada) App().api(`/academy/cursos/${encodeURIComponent(E.slug)}/sesiones/${encodeURIComponent(E.clave)}/ejercicios/${encodeURIComponent(b.id)}`, { method: 'POST', body: { aprobado: todo } }).catch(() => {});
    if (todo && !el.querySelector('.ac-ej-h .ac-chip')) el.querySelector('.ac-ej-h').insertAdjacentHTML('beforeend', `<span class="ac-chip ok">${I('ok')} Superado</span>`);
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
    const st = { titulo: '', texto: '', codigo: '', lenguaje: '', hl: [], vars: {}, salida: [], nodos: [] };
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
        case 'limpiar': Object.assign(st, { titulo: '', texto: '', codigo: '', hl: [], vars: {}, salida: [], nodos: [] }); break;
      }
    }
    return st;
  }
  function reproductor(host, s, posInicial) {
    const nar = s.narracion || {}, anim = s.animacion || null;
    const media = nar.audio ? new Audio() : null;
    if (media) { media.preload = 'metadata'; media.src = nar.audio; media.crossOrigin = 'anonymous'; }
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
    if (nar.subtitulos && !cues.length) fetch(nar.subtitulos).then(r => r.ok ? r.text() : '').then(t => { cues = parseVTT(t); pintarTrans(); }).catch(() => {});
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
          const lado = Object.keys(st.vars).length || st.salida.length;
          dyn.innerHTML = `${st.titulo ? `<div class="e-tit">${esc(st.titulo)}</div>` : ''}${st.texto ? `<div class="e-txt">${T.enLinea(st.texto)}</div>` : ''}
            ${st.nodos.length ? `<div class="e-diag">${st.nodos.map((n, i) => `${i ? '<i></i>' : ''}<span style="animation-delay:${i * 80}ms">${esc(n)}</span>`).join('')}</div>` : ''}
            ${st.codigo || lado ? `<div class="e-fila${lado && st.codigo ? '' : ' solo'}">${st.codigo ? `<div class="e-cod">${lineas}</div>` : ''}${lado ? `<div class="e-lado">${Object.keys(st.vars).length ? `<div class="e-vars"><b>Variables</b>${Object.entries(st.vars).map(([k2, v]) => `<div><span>${esc(k2)}</span><span>${esc(v)}</span></div>`).join('')}</div>` : ''}${st.salida.length ? `<div class="e-out"><b>Salida</b>${esc(st.salida.join('\n'))}</div>` : ''}</div>` : ''}</div>` : ''}`;
        }
      }
    }
    function tick(ts) {
      if (!maestro && corriendo) { reloj = Math.min(durEsc, reloj + (ts - (ultimoTick || ts)) / 1000 * vel); ultimoTick = ts; if (reloj >= durEsc) pausar(); }
      render();
      if (corriendo) raf = requestAnimationFrame(tick);
    }
    function play() {
      corriendo = true; ultimoTick = 0; esc_.querySelector('.e-inicio')?.remove();
      bPlay.innerHTML = I('pausa'); bPlay.setAttribute('aria-label', 'Pausar');
      if (maestro) maestro.play().catch(() => pausar());
      if (video && media) { video.muted = true; video.play().catch(() => {}); }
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
    host.querySelector('[data-c=atras]').onclick = () => ir(tiempo() - 10);
    rango.oninput = () => ir(rango.value / 100 * dur());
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
    });
    if (maestro) { maestro.addEventListener('loadedmetadata', () => { if (posInicial && posInicial < maestro.duration - 2) maestro.currentTime = posInicial; render(); }); maestro.addEventListener('ended', pausar); maestro.addEventListener('timeupdate', () => { if (!corriendo) render(); }); }
    render();
    return { tiempo, destruir: () => { cancelAnimationFrame(raf); maestro?.pause(); if (media) media.src = ''; } };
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
    ta.addEventListener('input', () => { pintar(); clearTimeout(guardT); guardT = setTimeout(() => { guardarLS(claveCodigo(ejId), ta.value); alCambiar?.(); }, 400); });
    ta.addEventListener('keydown', e => {
      if (e.key === 'Escape') { trampaTab = false; return; }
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
      poner: (codigo, id) => { ejId = id; ta.value = codigo || ''; pintar(); host.closest('.ac-editor-zona')?.querySelector('.ac-editor')?.scrollTo(0, 0); },
      foco: () => ta.focus({ preventScroll: true }),
      titulo: () => {},
      ejercicio: () => ejId,
    };
  }

  // ── Banco de trabajo: Código (editor + consola o vista previa) · NEXUS ──
  function banco(host, ejecutor) {
    const web = ejecutor === 'web';
    host.innerHTML = `<div class="asa" aria-hidden="true"></div>
      <div class="ac-banco-tabs" role="tablist"><button class="tab" type="button" role="tab" data-t="codigo" aria-selected="true">${ic('codigo')} Código</button><button class="tab" type="button" role="tab" data-t="nexus" aria-selected="false">${ic('nexus')} NEXUS</button><span class="esp"></span><span class="estado" id="ac-motor"></span><button class="ac-ico" type="button" data-cerrar-hoja aria-label="Cerrar" hidden>${I('x')}</button></div>
      <div class="vista" data-v="codigo">
        <div class="ac-editor-zona"><div class="ac-editor-h"><span id="ac-ed-tit">${web ? 'index.html' : ejecutor === 'python' ? 'main.py' : 'main.js'}</span><span class="esp"></span>
          ${web ? `<label style="display:flex;gap:6px;align-items:center;font:600 11.5px var(--lv-font)"><input type="checkbox" id="ac-js"> JavaScript</label>` : ''}
          <button type="button" data-reiniciar title="Volver al código inicial">${ic('limpiar')}</button><button type="button" class="run" data-run>${ic('run')} ${web ? 'Actualizar' : 'Ejecutar'}</button></div>
          <div id="ac-ed" style="flex:1;min-height:0;display:flex;flex-direction:column"></div></div>
        ${web ? `<iframe class="ac-previa" id="ac-previa" title="Vista previa (aislada)"></iframe>`
          : `<div class="ac-consola"><div class="ac-consola-h">Consola<span class="esp"></span><button type="button" data-limpiar>Limpiar</button><button type="button" data-ayuda-error hidden>${ic('nexus')} Explicar error</button></div><pre id="ac-out" aria-live="polite"><span class="info">Pulsa Ejecutar (Ctrl+Enter). Tu código corre aislado en tu navegador.</span></pre>
          <div class="ac-entrada"><label for="ac-stdin">Entrada</label><textarea id="ac-stdin" rows="1" placeholder="Una línea por cada input()" spellcheck="false"></textarea></div></div>`}
      </div>
      <div class="vista" data-v="nexus" hidden></div>`;
    const ed = E.editor = editor(host.querySelector('#ac-ed'), ejecutor);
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
      ejecutando = true; out.textContent = ''; host.querySelector('[data-ayuda-error]').hidden = true;
      bRun.className = 'stop'; bRun.innerHTML = `${ic('stop')} Detener`;
      E.ultimoCodigo = ed.valor();
      const r = await window.AcademyEjecutor.ejecutar({ lenguaje: ejecutor, codigo: ed.valor(), entrada: host.querySelector('#ac-stdin').value, onSalida: (t, err) => escribir(t, err ? 'err' : ''), onEstado: s => { motor.textContent = s === 'cargando' ? 'Cargando Python…' : 'Ejecutando…'; } });
      ejecutando = false; bRun.className = 'run'; bRun.innerHTML = `${ic('run')} Ejecutar`;
      motor.textContent = r.ms ? `${r.ms} ms` : '';
      if (r.error) { escribir((out.textContent ? '\n' : '') + r.error + '\n', 'err'); E.ultimoError = r.error; host.querySelector('[data-ayuda-error]').hidden = !!r.cancelado; }
      else { E.ultimoError = ''; if (!out.textContent) escribir('(el programa no imprimió nada)\n', 'info'); escribir(`\n✓ Terminó en ${r.ms} ms\n`, 'okk'); }
    }
    bRun.onclick = ejecutar;
    host.querySelector('#ac-ed').addEventListener('ejecutar', ejecutar);
    host.querySelector('[data-limpiar]')?.addEventListener('click', () => { out.textContent = ''; });
    host.querySelector('[data-ayuda-error]')?.addEventListener('click', () => { mostrarBanco('nexus'); E.nexus?.pedir('error'); });
    host.querySelector('[data-reiniciar]').onclick = () => { const ej = E.ejActivo; ed.poner(ej ? ej.inicial || '' : primerCodigo?.codigo || '', ej?.id || null); guardarLS(claveCodigo(ej?.id), ed.valor()); };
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
    f.innerHTML = `<button type="button" data-f="nexus">${ic('nexus')} NEXUS</button><button type="button" class="pri" data-f="codigo">${ic('codigo')} Editor</button>`;
    f.onclick = e => { const b = e.target.closest('[data-f]'); if (b) mostrarBanco(b.dataset.f); };
    document.body.appendChild(f);
  }

  // ── NEXUS Academy ────────────────────────────────────────────────────
  function nexus(host) {
    const sesion = !!(localStorage.getItem('token'));
    host.innerHTML = `<div class="ac-nexus"><div class="ac-nexus-msgs" aria-live="polite"><div class="m nx">Hola, soy NEXUS. Conozco esta sesión, tu ejercicio y tu código. Te doy pistas y explicaciones; las soluciones completas las construyes tú. 🙂<small>Tutor de Lurveta Academy</small></div></div>
      <div class="ac-nexus-acc">${[['explicar', 'Explica esta sesión'], ['pista', 'Dame una pista'], ['error', 'Analiza mi error'], ['codigo', 'Explica mi código'], ['ejercicio', 'Más ejercicios'], ['repaso', '¿Qué repaso?']].map(([m, t]) => `<button type="button" data-m="${m}">${t}</button>`).join('')}</div>
      <form class="ac-nexus-form"><label class="ac-sr" for="ac-nx-q">Pregunta a NEXUS</label><textarea id="ac-nx-q" rows="1" placeholder="${sesion ? 'Pregunta lo que no entiendas…' : 'Entra para hablar con NEXUS'}"${sesion ? '' : ' disabled'}></textarea><button type="submit" aria-label="Enviar"${sesion ? '' : ' disabled'}>${ic('enviar')}</button></form>
      <p class="ac-nexus-pie" id="ac-nx-cuota">Usa tu cuota de NEXUS (Premium: sin límite con uso justo).</p></div>`;
    const msgs = host.querySelector('.ac-nexus-msgs'), q = host.querySelector('textarea');
    const poner = (html, quien, pie) => { const d = document.createElement('div'); d.className = `m ${quien}`; d.innerHTML = html + (pie ? `<small>${esc(pie)}</small>` : ''); msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight; return d; };
    const nivel = {};
    async function pedir(modo, pregunta) {
      if (!sesion) { location.href = App().loginURL(); return; }
      const ej = E.ejActivo, cod = E.editor?.valor() || '';
      if (modo === 'error' && !E.ultimoError) { poner('Ejecuta tu código primero: cuando haya un error, te ayudo a entenderlo.', 'nx'); return; }
      if (modo === 'pista') nivel[ej?.id || '_'] = Math.min(3, (nivel[ej?.id || '_'] || 0) + 1);
      const etiquetas = { explicar: 'Explícame esta sesión', pista: `Pista ${nivel[ej?.id || '_'] || 1}${ej ? ` para «${ej.titulo || 'el ejercicio'}»` : ''}`, error: 'Analiza mi error', codigo: 'Explica mi código', ejercicio: 'Propón más ejercicios', repaso: '¿Qué debería repasar?' };
      poner(esc(pregunta || etiquetas[modo]), 'yo');
      const esperando = poner('<span class="ac-muted">NEXUS está pensando…</span>', 'nx');
      try {
        const r = await App().api('/academy/tutor', { method: 'POST', body: { curso: E.slug, sesion: E.clave, ejercicio: ej?.id || null, modo, pregunta: pregunta || '', codigo: ['explicar', 'repaso'].includes(modo) && !pregunta ? '' : cod, error: modo === 'error' ? E.ultimoError : '', nivelPista: nivel[ej?.id || '_'] || 1 } });
        esperando.innerHTML = T.markdown(r.texto) + `<small>${esc(r.fuente || 'NEXUS')}</small>`;
        if (r.cuota) host.querySelector('#ac-nx-cuota').textContent = r.cuota.premium ? 'Premium: NEXUS sin límite (uso justo).' : `Te quedan ${r.cuota.restantesHoy} mensajes gratis hoy${r.cuota.creditos ? ` y ${r.cuota.creditos} créditos` : ''}.`;
      } catch (e) { esperando.innerHTML = `<span style="color:var(--lv-danger)">${esc(e.message)}</span>`; }
      msgs.scrollTop = msgs.scrollHeight;
    }
    host.querySelector('.ac-nexus-acc').onclick = e => { const b = e.target.closest('[data-m]'); if (b) pedir(b.dataset.m); };
    host.querySelector('form').onsubmit = e => { e.preventDefault(); const t = q.value.trim(); if (!t) return; q.value = ''; pedir(/error|falla|no funciona/i.test(t) && E.ultimoError ? 'error' : 'explicar', t); };
    q.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); host.querySelector('form').requestSubmit(); } });
    return { pedir };
  }

  window.AcademyAprender = { abrir, salir, _estadoEscena: estadoEscena, _parseVTT: parseVTT };
})();
