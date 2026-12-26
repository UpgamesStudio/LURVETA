/* Lurveta Academy · aplicación (portada, catálogo, curso, mi aprendizaje, certificados, evaluaciones).
   El servidor decide el acceso; aquí solo se pinta lo que devuelve. Rutas por query (?c=, ?s=, ?ev=,
   ?v=, ?cert=) para que el login pueda devolver al mismo sitio. */
(function () {
  'use strict';
  const T = window.AcademyTexto, esc = T.esc;
  const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
  const API = (window.UG_CONFIG && window.UG_CONFIG.API_URL) || (LOCAL ? location.origin : 'https://api.lurveta.com');
  const $ = (s, r = document) => r.querySelector(s);
  const token = () => { try { return localStorage.getItem('token') || ''; } catch (_) { return ''; } };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmtUC = n => Math.floor(Number(n) || 0).toLocaleString('es-CO');
  const fmtUSD = n => 'US$' + Number(n).toFixed(2).replace('.', ',');
  const fecha = d => d ? new Date(d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const clave = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^A-Za-z0-9_-]/g, '');
  const DIF = { inicial: 'Inicial', intermedio: 'Intermedio', avanzado: 'Avanzado', experto: 'Experto' };

  // ── Iconos (trazo, sin emoji) ─────────────────────────────────────────
  const P = {
    volver: '<path d="M15 18l-6-6 6-6"/>', buscar: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>', pausa: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
    ok: '<path d="M5 12.5l4.2 4.2L19 7"/>', okc: '<circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.7 2.7L16.5 9"/>', candado: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    circulo: '<circle cx="12" cy="12" r="9"/>', gratis: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9l6 3-6 3z"/>', libro: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20"/>',
    explorar: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>', mio: '<path d="M4 19V5M4 19h16M8 15l3-4 3 2 5-6"/>', cert: '<circle cx="12" cy="9" r="6"/><path d="M8.5 13.8L7 22l5-3 5 3-1.5-8.2"/>',
    estrella: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8L3.5 9.7l5.9-.9z"/>', proyecto: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M8 10l-2 2 2 2M16 10l2 2-2 2M13 9l-2 6"/>',
    eval: '<path d="M9 4h6M9 4a1 1 0 0 0-1 1v1h8V5a1 1 0 0 0-1-1M8 6H6.5A1.5 1.5 0 0 0 5 7.5v12A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-12A1.5 1.5 0 0 0 17.5 6H16"/><path d="M8.5 13.5l2 2 4-4.5"/>',
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', capas: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>', escudo: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    flecha: '<path d="M5 12h14M13 6l6 6-6 6"/>', mas: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', alerta: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
    imprimir: '<path d="M6 9V3h12v6M6 18H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-2"/><rect x="6" y="14" width="12" height="7"/>', compartir: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
  };
  const ico = (n, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

  /** Cantidad con su palabra: 1 módulo, 2 módulos (se cuenta como singular solo el 1) */
  const cuantos = (n, uno, varios) => `${n} ${Number(n) === 1 ? uno : varios}`;

  // ── API ──────────────────────────────────────────────────────────────
  async function api(ruta, { method = 'GET', body } = {}) {
    const h = { Accept: 'application/json' };
    if (body !== undefined) h['Content-Type'] = 'application/json';
    if (token()) h.Authorization = `Bearer ${token()}`;
    let r;
    try { r = await fetch(API + ruta, { method, credentials: 'include', headers: h, body: body !== undefined ? JSON.stringify(body) : undefined }); }
    catch (_) { throw Object.assign(new Error('Sin conexión con Lurveta. Revisa tu internet.'), { status: 0 }); }
    const d = await r.json().catch(() => ({}));
    if (r.status === 401 && token()) { try { localStorage.removeItem('token'); } catch (_) {} }
    if (!r.ok) throw Object.assign(new Error(d.error || `Error ${r.status}`), { status: r.status, datos: d });
    return d;
  }

  // ── Avisos y diálogos ────────────────────────────────────────────────
  let tT;
  function toast(msg, mal = false) {
    let t = $('#ac-toast'); if (!t) { t = document.createElement('div'); t.id = 'ac-toast'; t.className = 'ac-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.toggle('mal', mal); t.classList.add('on'); clearTimeout(tT); tT = setTimeout(() => t.classList.remove('on'), 3600);
  }
  function dialogo(html, alAbrir) {
    const d = document.createElement('dialog'); d.className = 'ac-dlg'; d.innerHTML = `<div>${html}</div>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => setTimeout(() => d.remove(), 50));
    d.addEventListener('click', e => { if (e.target === d) d.close(); if (e.target.closest('[data-cerrar]')) d.close(); });
    d.showModal(); alAbrir?.(d);
    return d;
  }
  const loginURL = () => `../login.html?volver=${encodeURIComponent('./public/academy.html' + location.search)}`;

  // ── Estado y navegación ──────────────────────────────────────────────
  const S = { catalogo: null, inicio: null, filtros: { q: '', lenguaje: '', tecnologia: '', dificultad: '' }, profundidad: 0 };
  window.AcademyApp = { cuantos, api, toast, dialogo, ico, esc, fmtUC, fecha, clave, loginURL, ir, S, API, comprar, refrescarSaldo };
  function ir(url, { reemplazar = false } = {}) {
    const u = new URL(url, location.href);
    if (u.origin !== location.origin || u.pathname !== location.pathname) { location.href = u.href; return; }
    if (reemplazar) history.replaceState({ ac: S.profundidad }, '', u.search || location.pathname);
    else { S.profundidad++; history.pushState({ ac: S.profundidad }, '', u.search || location.pathname); }
    pintar();
  }
  addEventListener('popstate', e => { S.profundidad = e.state?.ac || 0; pintar(); });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[data-nav]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault(); ir(a.getAttribute('href'));
  });
  function volver() {
    const q = new URLSearchParams(location.search);
    if (S.profundidad > 0) return history.back();
    if (q.get('s') || q.get('ev')) return ir(`?c=${encodeURIComponent(q.get('c'))}`, { reemplazar: true });
    if (q.get('c') || q.get('v') || q.get('cert')) return ir('?', { reemplazar: true });
    if (window.LurvetaRetorno) return window.LurvetaRetorno.volver({ pasos: 0 });
    location.href = './biblioteca.html';
  }

  // ── Cromo ────────────────────────────────────────────────────────────
  const K3 = { inicio: 'ACADEMY', curso: 'CURSO', mio: 'MI APRENDIZAJE', certificados: 'CERTIFICADOS', cert: 'CERTIFICADO', eval: 'EVALUACIÓN' };
  const SV = (d, n = 19) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"></path></svg>`;
  const D3 = { back: 'M15 5l-7 7 7 7', chev: 'M9 5l7 7-7 7', cap: 'M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5v4.5c3.5 2.4 7.5 2.4 11 0v-4.5M21.5 9.5v5', play: 'M8 5.5v13l11-6.5z',
    chart: 'M4 20V10M10 20V4M16 20v-7M2.5 20.5h19', star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z', lock: 'M6.5 10.5h11v9.5h-11zM8.5 10.5V8a3.5 3.5 0 017 0v2.5',
    up: 'M12 19V5M6.5 10.5L12 5l5.5 5.5', flag: 'M5.5 21V4M5.5 4.5h11l-2 4 2 4h-11', route: 'M6 19a2 2 0 100-4 2 2 0 000 4zM18 9a2 2 0 100-4 2 2 0 000 4zM6 15V9a3 3 0 013-3h6M18 9v6a3 3 0 01-3 3H9', coin: 'M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM9.5 9.5h4a1.75 1.75 0 010 3.5h-3a1.75 1.75 0 000 3.5h4M12 7.5v1.5M12 16.5V18', dot: 'M12 12m-3 0a3 3 0 106 0 3 3 0 10-6 0' };
  /** Fila del diseño: ícono, título, detalle, insignia y flecha. `tag` permite <a data-nav> o <button>. */
  function fila3({ href, attrs = '', clase = '', path, titulo, sub = '', badge = '', badgeClase = '', tono = '', h3 = false }) {
    const t = h3 ? `<h3>${esc(titulo)}</h3>` : `<b>${esc(titulo)}</b>`;
    const dentro = `<span class="ac3-ic${tono ? ' ' + tono : ''}">${SV(path)}</span><span class="ac3-tx">${t}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${badge ? `<em class="ac3-badge ${badgeClase}">${esc(badge)}</em>` : ''}<span class="ac3-chev">${SV(D3.chev, 18)}</span>`;
    return href ? `<a class="ac3-fila ${clase}" href="${href}" data-nav ${attrs}>${dentro}</a>` : `<button type="button" class="ac3-fila ${clase}" ${attrs}>${dentro}</button>`;
  }
  const h1v3 = (a, em) => `<h1 class="ac3-h1 ac3-rise">${esc(a)} <em>${esc(em)}</em></h1>`;
  const lead3 = t => `<p class="ac3-lead ac3-rise">${t}</p>`;
  const nota3 = (t, tono = '') => `<div class="ac3-nota ${tono} ac3-b">${SV(tono === 'acento' ? D3.coin : D3.dot, 18)}<span>${t}</span></div>`;
  const sec3 = (t, r = '') => `<div class="ac3-sec ac3-b"><span>${esc(t)}</span>${r ? `<small>${esc(r)}</small>` : ''}</div>`;
  /** Pastillas Explorar · Mi aprendizaje · Certificados (en lugar del dock) */
  function pestanas3(act) {
    return `<nav class="ac3-pastillas ac3-b" aria-label="Academy">${[['?', 'Explorar', 'inicio'], ['?v=mio', 'Mi aprendizaje', 'mio'], ['?v=certificados', 'Certificados', 'certificados']]
      .map(([h, t, k]) => `<a href="${h}" data-nav${k === act ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
  }
  function cromo(vista) {
    $('#ac-top').innerHTML = `<button class="ac-ico ac3-volver" type="button" data-acc="volver" aria-label="Volver">${SV(D3.back, 20)}</button>
      <span class="ac3-k">${K3[vista] || 'ACADEMY'}</span><span class="ac3-esp" aria-hidden="true"></span>`;
    $('#ac-dock').innerHTML = '';
    $('#ac-top [data-acc="volver"]').onclick = volver;
  }
  async function refrescarSaldo(valor) {
    const el = $('#ac-saldo'); if (!el) return;   // el diseño v3 no muestra el saldo en la barra
    if (valor != null) { el.textContent = fmtUC(valor); return; }
    try { const d = await api('/monedas/saldo'); el.textContent = fmtUC(d.upcoins?.total ?? d.monedas); } catch (_) {}
  }
  // El diseño v3 no tiene barra flotante: la cabecera va con la página

  // ── Componentes ──────────────────────────────────────────────────────
  const glifo = (c, cls = '') => `<span class="ac-glifo ${cls}" style="--c:${esc(c.identidad?.color || '#71edba')}" aria-hidden="true">${esc(c.identidad?.glifo || c.lenguajeNombre?.slice(0, 2) || '?')}</span>`;
  function chipAcceso(c) {
    if (c.acceso === 'adquirido') return `<span class="ac-chip ok">${ico('ok')} Adquirido</span>`;
    if (c.acceso === 'premium') return `<span class="ac-chip prem">${ico('estrella')} En tu Premium</span>`;
    if (c.acceso === 'business') return `<span class="ac-chip prem">${ico('estrella')} En tu plan Business</span>`;
    return '';
  }
  function tarjetaCurso(c) {
    const pct = c.progreso?.pct || 0;
    const sub = c.acceso ? `${cuantos(c.modulos, 'módulo', 'módulos')} · ${pct ? `${pct} % completado` : 'Listo para empezar'}`
      : `${cuantos(c.modulos, 'módulo', 'módulos')} · ${c.gratis ? `${cuantos(c.gratis, 'sesión', 'sesiones')} gratis · ` : ''}${fmtUC(c.precioUC)} Lurs`;
    const badge = c.prueba ? 'PRUEBA' : c.acceso === 'adquirido' ? 'ADQUIRIDO' : c.acceso === 'premium' ? 'EN PREMIUM' : c.acceso === 'business' ? 'BUSINESS' : '';
    return fila3({ href: `?c=${encodeURIComponent(c.slug)}`, clase: 'ac-curso', path: D3.cap, titulo: c.titulo, sub, badge, badgeClase: c.prueba ? 'ac-chip prueba' : '', h3: true });
  }
  const skel = (n, h) => Array.from({ length: n }, () => `<div class="ac-skel" style="height:${h}px"></div>`).join('');

  // ── Portada (Explorar) ───────────────────────────────────────────────
  const DEMOS = {
    python: { nombre: 'python', archivo: 'saludo.py', codigo: 'estudiantes = ["Ana", "Luis", "Sofía"]\n\nfor nombre in estudiantes:\n    print(f"Hola, {nombre} 👋")\n\nprint("Total:", len(estudiantes))', salida: 'Hola, Ana 👋\nHola, Luis 👋\nHola, Sofía 👋\nTotal: 3' },
    javascript: { nombre: 'js', archivo: 'saludo.js', codigo: 'const estudiantes = ["Ana", "Luis", "Sofía"];\n\nfor (const nombre of estudiantes) {\n  console.log(`Hola, ${nombre} 👋`);\n}\n\nconsole.log("Total:", estudiantes.length);', salida: 'Hola, Ana 👋\nHola, Luis 👋\nHola, Sofía 👋\nTotal: 3' },
    html: { nombre: 'html', archivo: 'index.html', codigo: '<main class="tarjeta">\n  <h1>Hola, mundo</h1>\n  <p>Mi primera página.</p>\n</main>\n\n<style>\n  .tarjeta { padding: 2rem; border-radius: 1rem; }\n</style>', salida: '✓ Vista previa lista' },
  };
  let demoTimer = null;
  function terminal(lang = 'python') {
    const d = DEMOS[lang], pre = $('#ac-term-code'), out = $('#ac-term-out');
    if (!pre) return;
    $$('#ac-term [data-demo]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.demo === lang)));
    $('#ac-term-file').textContent = d.archivo;
    clearTimeout(demoTimer); out.textContent = '';
    if (reduce) { pre.innerHTML = T.resaltar(d.codigo, lang); out.textContent = d.salida; return; }
    let i = 0;
    const paso = () => {
      i = Math.min(d.codigo.length, i + 1 + (Math.random() < .3 ? 1 : 0));
      pre.innerHTML = T.resaltar(d.codigo.slice(0, i), lang) + '<span class="ac-caret"></span>';
      if (i < d.codigo.length) demoTimer = setTimeout(paso, d.codigo[i] === '\n' ? 140 : 26);
      else demoTimer = setTimeout(() => { out.textContent = d.salida; demoTimer = setTimeout(() => terminal(lang === 'python' ? 'javascript' : lang === 'javascript' ? 'html' : 'python'), 4200); }, 500);
    };
    paso();
  }
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  async function vistaInicio(m) {
    const codigo = 'def saludo(nombre):\n    return f"Hola, {nombre}"\n\nprint(saludo("Lurveta"))';
    m.innerHTML = `${h1v3('Aprende a', 'programar de verdad.')}
      ${pestanas3('inicio')}
      <pre class="ac3-code ac3-b" aria-label="Ejemplo de código en Python">${esc(codigo)}</pre>
      <section id="catalogo" class="ac3-b"><div class="ac3-campo"><label for="ac-q">Buscar cursos</label><input id="ac-q" type="search" placeholder="Python, HTML, CSS…" autocomplete="off" enterkeyhint="search"></div>
        <div class="ac3-chips ac3-b" id="ac-filtros" role="group" aria-label="Filtrar cursos"></div>
        <nav class="ac3-filas ac3-b" id="ac-cursos" aria-label="Cursos">${skel(2, 60)}</nav></section>
      <section id="ac-premium"></section>
      <nav class="ac3-filas ac3-b" aria-label="Tu progreso">${fila3({ href: '?v=mio', path: D3.chart, titulo: 'Mi aprendizaje', sub: 'Sesiones, XP y logros' })}${fila3({ href: '?v=certificados', path: D3.star, titulo: 'Certificados', sub: 'Verificables con un código', attrs: 'id="ac-fila-cert"' })}</nav>
      <section id="ac-rutas" hidden></section>`;
    const [cat, ini] = await Promise.all([api('/academy/catalogo').catch(e => ({ error: e })), token() ? api('/academy/inicio').catch(() => null) : null]);
    if (cat.error) { $('#ac-cursos').innerHTML = `<div class="ac-vacio">${esc(cat.error.message)}</div>`; return; }
    S.catalogo = cat; S.inicio = ini;
    if (!cat.cursos.length) {   // antes del lanzamiento: sin cursos publicados
      $('#catalogo').innerHTML = `<div class="ac-bloqueo"><div class="candado">${ico('libro')}</div><h2>Lurveta Academy llega pronto</h2><p>Estamos preparando los primeros cursos: Python, JavaScript y HTML y CSS. Te avisaremos cuando abran.</p></div>`;
      $('#ac-premium').remove(); return;
    }
    if (ini?.upcoins) refrescarSaldo(ini.upcoins.total);
    if (ini?.certificados) { const fc = $('#ac-fila-cert small'); if (fc) fc.textContent = ini.certificados.length ? `${ini.certificados.length} obtenido${ini.certificados.length === 1 ? '' : 's'}` : 'Todavía ninguno'; }
    const sigue = ini?.continuar?.filter(x => x.sesion).slice(0, 2) || [];
    // Filtros en pastillas: lenguajes y niveles del catálogo (se puede quitar tocando otra vez)
    const uniq = arr => [...new Set(arr.filter(Boolean))];
    const f = S.filtros;
    const opciones = [...uniq(cat.cursos.map(c => c.lenguaje)).map(l => ['lenguaje', l, cat.cursos.find(c => c.lenguaje === l).lenguajeNombre]), ...uniq(cat.cursos.map(c => c.dificultad)).map(dv => ['dificultad', dv, DIF[dv] || dv])];
    const pintarFiltros = () => { $('#ac-filtros').innerHTML = opciones.map(([k, v, t]) => `<button type="button" data-fk="${k}" data-fv="${esc(v)}" aria-pressed="${f[k] === v}">${esc(t)}</button>`).join(''); };
    $('#ac-q').value = f.q;
    const filtrar = () => {
      f.q = $('#ac-q').value.trim();
      const q = f.q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      const lista = cat.cursos.filter(c => (!f.lenguaje || c.lenguaje === f.lenguaje) && (!f.tecnologia || (c.tecnologias || []).includes(f.tecnologia)) && (!f.dificultad || c.dificultad === f.dificultad)
        && (!q || [c.titulo, c.subtitulo, c.descripcion, c.lenguajeNombre, ...(c.tecnologias || []), ...(c.temas || [])].join(' ').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q)));
      $('#ac-cursos').innerHTML = (lista.length ? lista.map(tarjetaCurso).join('') : `<div class="ac-vacio">Ningún curso coincide${f.q ? ` con «${esc(f.q)}»` : ''}. Prueba con otro filtro.</div>`)
        + sigue.map(x => fila3({ href: `?c=${encodeURIComponent(x.slug)}&s=${encodeURIComponent(x.sesion.clave)}`, path: D3.play, titulo: `Continuar: ${x.sesion.titulo}`, sub: x.progreso ? `${x.progreso.completadas} de ${cuantos(x.progreso.total, 'sesión', 'sesiones')} · ${x.titulo || ''}` : (x.titulo || '') })).join('');
    };
    $('#ac-filtros').onclick = e => { const b = e.target.closest('[data-fk]'); if (!b) return; f[b.dataset.fk] = f[b.dataset.fk] === b.dataset.fv ? '' : b.dataset.fv; pintarFiltros(); filtrar(); };
    let deb; $('#ac-q').oninput = () => { clearTimeout(deb); deb = setTimeout(filtrar, 120); };
    pintarFiltros(); filtrar();
    // Rutas de aprendizaje
    const rutas = (cat.rutas || []).map(r => ({ ...r, cursos: r.cursos.map(s2 => cat.cursos.find(c => c.slug === s2)).filter(Boolean) })).filter(r => r.cursos.length);
    if (rutas.length) {
      const r = $('#ac-rutas'); r.hidden = false;
      r.innerHTML = sec3('Rutas de aprendizaje', 'en orden') + `<nav class="ac3-filas ac3-b">${rutas.map(ru => fila3({ href: `?c=${encodeURIComponent(ru.cursos[0].slug)}`, clase: 'ac-ruta', path: D3.route, titulo: ru.titulo, sub: ru.cursos.map(c => c.titulo).join(' → ') })).join('')}</nav>`;
    }
    premiumSeccion($('#ac-premium'), cat);
    if (location.hash === '#catalogo') setTimeout(() => $('#catalogo')?.scrollIntoView(), 50);
  }

  function premiumSeccion(el, cat) {
    const p = cat.premium, plan = id => cat.planes.find(x => x.id === id);
    if (!plan('pase30') && !plan('pase365')) { el.innerHTML = nota3(`Curso individual: ${fmtUC(cat.precioUC)} Lurs, pago único y acceso permanente.`, 'acento'); return; }
    el.innerHTML = nota3(p?.academy ? `Tu Premium incluye Academy hasta el ${fecha(p.academyHasta)}. Cada curso también se puede comprar para siempre por ${fmtUC(cat.precioUC)} Lurs.`
      : `Curso individual: ${fmtUC(cat.precioUC)} Lurs, pago único y acceso permanente. Premium mensual o anual incluye Academy. <a href="./biblioteca.html?plan=1">Ver Premium</a>`, 'acento');
  }

  // ── Página del curso ─────────────────────────────────────────────────
  async function vistaCurso(m, slug) {
    m.innerHTML = `<div class="ac-skel" style="height:220px"></div><div class="ac-skel" style="height:420px;margin-top:16px"></div>`;
    let d;
    try { d = await api(`/academy/cursos/${encodeURIComponent(slug)}`); }
    catch (e) { m.innerHTML = `<div class="ac-vacio">${esc(e.message)} · <a href="?" data-nav>Volver a Academy</a></div>`; return; }
    S.curso = d;
    const c = d.curso, ac = d.acceso, pr = d.progreso;
    document.title = `${c.titulo} · Lurveta Academy`;
    const niveles = new Map((c.niveles || []).map(n => [n.id, n.nombre]));
    const grupos = [];
    for (const mod of d.temario) { const g = grupos.at(-1); if (g && g.nivel === mod.nivel) g.mods.push(mod); else grupos.push({ nivel: mod.nivel, mods: [mod] }); }
    const entrega = clave => d.entregas.find(e => e.moduloClave === clave && e.estado !== 'rechazada') || d.entregas.find(e => e.moduloClave === clave);
    let n = 0;
    const temario = grupos.map(g => `<div class="ac-nivel">${g.nivel ? `<h3>${esc(niveles.get(g.nivel) || g.nivel)}</h3>` : ''}${g.mods.map(mod => {
      n++;
      const hechas = mod.sesiones.filter(s => s.completada).length, todo = hechas === mod.sesiones.length && mod.sesiones.length;
      const en = entrega(mod.clave);
      // Fila del diseño: ícono (hecho, reproducir o candado), título y detalle; se despliega para ver las sesiones
      const bloq = mod.sesiones.length && mod.sesiones.every(x => x.bloqueada), gratisMod = !ac.tipo && mod.sesiones.some(x => x.gratis);
      return `<details class="ac-mod">
        <summary><span class="num${todo ? ' ok' : ''}" aria-hidden="true">${todo ? ico('ok') : bloq ? ico('candado') : ico('play')}</span><div><b>Módulo ${n} · ${esc(mod.titulo)}</b><small>${cuantos(mod.sesiones.length, 'sesión', 'sesiones')}${mod.evaluacion ? ' · evaluación' : ''}${mod.proyecto ? ' · proyecto' : ''}${hechas ? ` · ${hechas}/${mod.sesiones.length}` : ''}</small></div>${gratisMod ? '<em class="ac3-badge">GRATIS</em>' : '<span></span>'}<span class="chev"></span></summary>
        <ul class="ac-ses">${mod.sesiones.map(s => `<li><a href="?c=${encodeURIComponent(c.slug)}&s=${encodeURIComponent(s.clave)}" data-nav>
          ${s.completada ? ico('okc', 'ic ok') : s.bloqueada ? ico('candado', 'ic') : s.gratis && !ac.tipo ? ico('gratis', 'ic ok') : ico('circulo', 'ic')}
          <span>${esc(s.titulo)}</span><span class="lado">${s.gratis && !ac.tipo ? '<span class="ac-chip ok">Gratis</span>' : ''}${s.duracionMin ? `${s.duracionMin} min` : ''}</span></a></li>`).join('')}</ul>
        ${mod.evaluacion || mod.proyecto ? `<div class="ac-ses extra">
          ${mod.evaluacion ? `<a class="ac-btn sm" href="?c=${encodeURIComponent(c.slug)}&ev=${encodeURIComponent(mod.clave)}" data-nav>${ico('eval')} Evaluación${mod.evaluacion.mejor != null ? ` · ${mod.evaluacion.mejor} %` : ''}${mod.evaluacion.aprobado ? ' ✓' : ''}</a>` : ''}
          ${mod.proyecto ? `<button class="ac-btn sm" type="button" data-entregar="${esc(mod.clave)}" data-titulo="${esc(mod.proyecto.titulo)}">${ico('proyecto')} ${esc(mod.proyecto.titulo)}${en ? ` · ${en.estado}` : ''}</button>` : ''}
        </div>` : ''}
      </details>`;
    }).join('')}</div>`).join('');

    // Panel de acceso (según el estado real que dio el servidor)
    const sig = d.siguiente;
    const urlSig = sig ? `?c=${encodeURIComponent(c.slug)}&s=${encodeURIComponent(sig.clave)}` : '';
    const gratisPrimera = d.temario[0]?.sesiones.find(s => s.gratis);
    let panel;
    if (ac.tipo) {
      panel = `<div class="estado">${ico(ac.tipo === 'adquirido' ? 'okc' : 'estrella')}<div><b>${ac.tipo === 'adquirido' ? 'Curso adquirido' : ac.tipo === 'business' ? 'Incluido en tu plan Business' : 'Incluido en tu Premium'}</b><div class="nota">${ac.tipo === 'adquirido' ? 'Acceso permanente con todas las actualizaciones' : ac.hasta ? `Hasta el ${fecha(ac.hasta)}. Tu progreso se conserva aunque venza.` : 'Mientras tu espacio mantenga el plan. Tu progreso se conserva.'}</div></div></div>
        ${pr ? `<div><div class="ac-barra" style="--c:${esc(c.identidad.color)}"><i style="--p:${pr.pct}%"></i></div><div class="nota" style="margin-top:6px">${pr.completadas} de ${cuantos(pr.total, 'sesión', 'sesiones')} · ${pr.pct} %</div></div>` : ''}
        ${sig ? `<a class="ac-btn pri" href="${urlSig}" data-nav>${ico('play')} ${pr?.completadas ? 'Continuar' : 'Empezar'}: ${esc(sig.titulo.slice(0, 34))}</a>` : '<span class="ac-chip ok">¡Completaste todas las sesiones!</span>'}
        ${ac.tipo === 'premium' || ac.tipo === 'business' ? `<hr><div class="nota">¿Lo quieres para siempre? Cómpralo por <b>${fmtUC(ac.precioUC)} Lurs</b> y no dependerá de ningún plan.</div><button class="ac-btn sm" type="button" data-comprar>Comprar para siempre</button>` : ''}`;
    } else {
      panel = `<div class="precio">${fmtUC(ac.precioUC)} Lurs<small>acceso permanente</small></div>
        ${ac.estadoAdquisicion === 'suspendida' ? `<div class="ac-fb mal">Tu acceso a este curso está en revisión. Escríbenos desde «Reportar un problema».</div>` : ''}
        ${gratisPrimera ? `<a class="ac-btn${ac.sesion ? '' : ' pri'}" href="?c=${encodeURIComponent(c.slug)}&s=${encodeURIComponent((pr && sig && !sig.bloqueada ? sig : gratisPrimera).clave)}" data-nav>${ico('play')} ${pr?.completadas ? 'Seguir con lo gratis' : `Probar gratis (${cuantos(c.gratis, 'sesión', 'sesiones')})`}</a>` : ''}
        ${ac.sesion ? `<button class="ac-btn pri" type="button" data-comprar>Desbloquear el curso</button>` : `<a class="ac-btn pri" href="${loginURL()}">Entrar para desbloquear</a>`}
        ${ac.planes?.length ? `<hr><div class="nota"><b>O con Premium mensual o anual</b>: todos los cursos de Academy mientras dure.</div>
        <a class="ac-btn sm" href="./biblioteca.html?plan=1">Ver Premium</a>` : ''}`;
    }
    const lista = (t, arr) => arr?.length ? `<section class="ac-bloque"><h2>${t}</h2><ul class="ac-lista-ok">${arr.map(x => `<li>${ico('ok')}<span>${esc(x)}</span></li>`).join('')}</ul></section>` : '';
    const cert = d.certificacion, est = cert.estado;
    m.innerHTML = `<div class="ac-ficha" style="--c:${esc(c.identidad.color)}">
      <div>
        <header class="ac-ficha-h">
          ${(() => { const p = String(c.titulo).split(':')[0].trim().split(/\s+/), ult = p.length > 1 ? p.pop() : p[0]; return h1v3(p.length && p[0] !== ult ? p.join(' ') : '', ult.replace(/[.!?]+$/, '') + '.'); })()}
          ${lead3(`${cuantos(c.modulos, 'módulo', 'módulos')} · ${cuantos(c.sesiones, 'sesión', 'sesiones')}${c.version ? ` · versión ${esc(c.version)}` : ''}${c.prueba ? ' · contenido de prueba' : ''}`)}
          ${pr ? `<div class="ac3-prog ac3-b"><div class="ac3-barra"><i style="width:${Math.max(2, pr.pct)}%"></i></div><small>${pr.completadas} de ${cuantos(pr.total, 'sesión', 'sesiones')}</small></div>` : ''}
          <p class="sub ac3-sr">${esc(c.titulo)}. ${esc(c.subtitulo)}</p>
        </header>
        <section class="ac-bloque ac3-temario"><h2 class="ac3-sr">Temario</h2>${temario}</section>
        <aside class="ac-panel" aria-label="Acceso al curso">${panel}</aside>
        <div style="margin-top:22px">
          ${c.descripcion ? `<section class="ac-bloque"><h2>Sobre el curso</h2><p class="txt">${esc(c.descripcion)}</p></section>` : ''}
          ${lista('Lo que aprenderás', c.aprenderas)}
          ${lista('Objetivos', c.objetivos)}
          ${c.proyectos?.length || c.proyectoFinal ? `<section class="ac-bloque"><h2>Proyectos prácticos</h2><ul class="ac-lista-ok">${(c.proyectos || []).map(p => `<li>${ico('proyecto')}<span><b>${esc(p.titulo)}</b><br><span class="ac-muted">${esc(p.descripcion)}</span></span></li>`).join('')}${c.proyectoFinal ? `<li>${ico('estrella')}<span><b>Proyecto final: ${esc(c.proyectoFinal.titulo)}</b><br><span class="ac-muted">Lo revisa el equipo de Lurveta Academy.</span></span></li>` : ''}</ul>
            ${c.proyectoFinal && ac.tipo ? `<div style="margin-top:14px"><button class="ac-btn sm" type="button" data-entregar="final" data-titulo="${esc(c.proyectoFinal.titulo)}">${ico('proyecto')} Entregar proyecto final${(() => { const e = entrega('final'); return e ? ` · ${e.estado}` : ''; })()}</button></div>` : ''}</section>` : ''}
          ${lista('Requisitos previos', c.requisitos.length ? c.requisitos : ['Ninguno: empezamos desde cero.'])}
          <section class="ac-bloque"><h2>Certificación</h2>
            <ul class="ac-lista-ok"><li>${ico('eval')}<span>Nota media de evaluaciones de al menos <b>${cert.requisitos.notaMinima} %</b></span></li>${cert.requisitos.proyectoFinal ? `<li>${ico('estrella')}<span>Proyecto final aprobado por el equipo</span></li>` : ''}${cert.requisitos.leccionesMin ? `<li>${ico('libro')}<span>Completar el ${cert.requisitos.leccionesMin} % de las sesiones</span></li>` : ''}${cert.requisitos.proyectosModulo !== 'ninguno' ? `<li>${ico('proyecto')}<span>Proyectos de módulo ${cert.requisitos.proyectosModulo}</span></li>` : ''}<li>${ico('escudo')}<span>Código único verificable públicamente</span></li></ul>
            ${cert.certificado ? `<div class="ac-fb bien" style="margin-top:14px">Certificado obtenido: <a href="?cert=${esc(cert.certificado.codigo)}" data-nav>${esc(cert.certificado.codigo)}</a></div>`
              : est ? (est.cumple ? `<div style="margin-top:14px"><button class="ac-btn pri" type="button" data-certificar>${ico('cert')} Obtener mi certificado</button></div>` : `<details style="margin-top:14px"><summary class="ac-muted" style="cursor:pointer">Lo que te falta (${est.faltan.length})</summary><ul>${est.faltan.map(f => `<li class="ac-muted">${esc(f)}</li>`).join('')}</ul></details>`) : ''}
            <p class="ac-muted" style="font-size:12.5px;margin-top:12px">${esc(cert.aviso)}</p></section>
          <nav class="ac3-filas ac3-b">${fila3({ attrs: 'data-incidencia', path: D3.flag, titulo: 'Reportar un problema', sub: 'Contenido, editor, compra o certificado' })}</nav>
        </div>
      </div>
    </div>`;
    m.querySelectorAll('[data-comprar]').forEach(b => b.onclick = () => comprar(c, ac));
    m.querySelector('[data-certificar]')?.addEventListener('click', () => certificar(c.slug));
    m.querySelectorAll('[data-entregar]').forEach(b => b.onclick = () => entregarProyecto(c.slug, b.dataset.entregar, b.dataset.titulo));
    m.querySelector('[data-incidencia]').onclick = () => incidencia(c.slug);
  }

  /** Compra con confirmación. `ac` = acceso actual (saldo incluido). */
  function comprar(c, ac, alTerminar) {
    if (!token()) { location.href = loginURL(); return; }
    const saldo = ac?.upcoins?.total ?? null, precio = ac?.precioUC ?? 650;
    const alcanza = saldo == null || saldo >= precio;
    const k = clave();
    const d = dialogo(`<h2>Desbloquear «${esc(c.titulo)}»</h2>
      <p class="ac-muted">Pago único. El curso es tuyo para siempre, con todas sus actualizaciones, aunque no tengas Premium.</p>
      <div class="resumen"><span>Precio</span><b>${fmtUC(precio)} Lurs</b>${saldo != null ? `<span>Tu saldo</span><b>${fmtUC(saldo)} Lurs</b><span>Después</span><b>${alcanza ? fmtUC(saldo - precio) : '—'} Lurs</b>` : ''}</div>
      ${alcanza ? '' : `<div class="ac-fb mal">Te faltan ${fmtUC(precio - saldo)} Lurs.</div>`}
      <div class="acciones"><button class="ac-btn" type="button" data-cerrar>Cancelar</button>${alcanza ? `<button class="ac-btn pri" type="button" data-si>Pagar ${fmtUC(precio)} Lurs</button>` : `<a class="ac-btn pri" href="./biblioteca.html?tab=economia">Recargar Lurs</a>`}</div>`);
    const si = d.querySelector('[data-si]');
    if (si) si.onclick = async () => {
      si.disabled = true; si.textContent = 'Procesando…';
      try {
        const r = await api(`/academy/cursos/${encodeURIComponent(c.slug)}/comprar`, { method: 'POST', body: { clave: k } });   // misma clave en cada reintento: idempotente
        d.close();
        toast(r.estado === 'ya_adquirido' ? 'Ya tenías este curso.' : '¡Curso desbloqueado para siempre!');
        if (r.upcoins) refrescarSaldo(r.upcoins.total);
        alTerminar ? alTerminar() : pintar();
      } catch (e) { si.disabled = false; si.textContent = 'Reintentar'; toast(e.message, true); }
    };
  }

  async function certificar(slug) {
    try { const r = await api(`/academy/cursos/${encodeURIComponent(slug)}/certificado`, { method: 'POST', body: {} }); toast('¡Certificado emitido!'); ir(`?cert=${encodeURIComponent(r.certificado.codigo)}`); }
    catch (e) { toast(e.datos?.faltan?.[0] || e.message, true); }
  }

  function entregarProyecto(slug, modulo, titulo) {
    const d = dialogo(`<h2>Entregar: ${esc(titulo)}</h2>
      <p class="ac-muted">Lo revisa una persona del equipo. Recibirás una notificación con el resultado.</p>
      <label>Enlace al proyecto (GitHub, Replit, tu web…)<input type="url" name="url" placeholder="https://"></label>
      <label>O pega tu código<textarea name="codigo" spellcheck="false" style="font-family:var(--lv-mono)"></textarea></label>
      <label>Comentarios para quien revisa (opcional)<textarea name="texto" style="min-height:70px"></textarea></label>
      <div class="acciones"><button class="ac-btn" type="button" data-cerrar>Cancelar</button><button class="ac-btn pri" type="button" data-si>Enviar</button></div>`);
    d.querySelector('[data-si]').onclick = async e => {
      const b = e.currentTarget; b.disabled = true;
      try { await api(`/academy/cursos/${encodeURIComponent(slug)}/entregas`, { method: 'POST', body: { modulo, url: d.querySelector('[name=url]').value, codigo: d.querySelector('[name=codigo]').value, texto: d.querySelector('[name=texto]').value } }); d.close(); toast('Proyecto enviado a revisión'); pintar(); }
      catch (err) { b.disabled = false; toast(err.message, true); }
    };
  }

  function incidencia(curso, sesion) {
    if (!token()) { location.href = loginURL(); return; }
    const d = dialogo(`<h2>Reportar un problema</h2>
      <label>Tipo<select name="tipo"><option value="contenido">Error en el contenido</option><option value="ejecucion">El editor o la consola</option><option value="acceso">Acceso o compra</option><option value="certificado">Certificado</option><option value="otro">Otro</option></select></label>
      <label>Qué pasó<textarea name="mensaje" placeholder="Cuéntanos qué esperabas y qué ocurrió"></textarea></label>
      <div class="acciones"><button class="ac-btn" type="button" data-cerrar>Cancelar</button><button class="ac-btn pri" type="button" data-si>Enviar</button></div>`);
    d.querySelector('[data-si]').onclick = async () => {
      try { await api('/academy/incidencias', { method: 'POST', body: { curso, sesion, tipo: d.querySelector('[name=tipo]').value, mensaje: d.querySelector('[name=mensaje]').value } }); d.close(); toast('Gracias: el equipo lo revisará'); }
      catch (e) { toast(e.message, true); }
    };
  }
  window.AcademyApp.incidencia = incidencia;

  // ── Mi aprendizaje ───────────────────────────────────────────────────
  async function vistaMio(m) {
    if (!token()) { m.innerHTML = `${h1v3('Tu', 'progreso.')}${pestanas3('mio')}<div class="ac-bloqueo ac3-b"><h2>Tu aprendizaje</h2><p>Entra para guardar tu progreso, continuar donde lo dejaste y obtener certificados.</p><a class="ac-btn pri" href="${loginURL()}">Entrar o crear cuenta</a></div>`; return; }
    m.innerHTML = `${h1v3('Tu', 'progreso.')}${pestanas3('mio')}<div class="ac3-b">${skel(1, 180)}</div>`;
    const [ini, cat, g] = await Promise.all([api('/academy/inicio'), S.catalogo ? S.catalogo : api('/academy/catalogo'), api(`/academy/logros?tz=${new Date().getTimezoneOffset()}`).catch(() => null)])
      .catch(e => { m.innerHTML = `${h1v3('Tu', 'progreso.')}${pestanas3('mio')}<div class="ac-vacio ac3-b">${esc(e.message)}</div>`; return []; });
    if (!ini) return;
    S.catalogo = cat; refrescarSaldo(ini.upcoins?.total);
    const mios = [...new Map([...cat.cursos, ...(ini.retirados || [])].map(c => [c.slug, c])).values()].filter(c => c.acceso || c.progreso);
    const tot = mios.reduce((a, c) => a + (c.progreso?.completadas || 0), 0);
    const nl = n => Number(n || 0).toLocaleString('es-CO');
    const kp = g ? [['XP', nl(g.xp), `nivel ${g.nivel}`, 1], ['Racha', `${g.racha?.dias || 0} día${g.racha?.dias === 1 ? '' : 's'}`, `objetivo diario: ${g.hoy?.objetivo || 2} sesi${(g.hoy?.objetivo || 2) === 1 ? 'ón' : 'ones'}`], ['Sesiones', nl(g.totales?.sesiones ?? tot), (g.totales?.sesiones ?? tot) === 1 ? 'completada' : 'completadas'], ['Logros', `${(g.logros || []).filter(x => x.obtenido).length} de ${(g.logros || []).length}`, '']]
      : [['Sesiones', nl(tot), tot === 1 ? 'completada' : 'completadas', 1], ['Cursos', nl(ini.adquiridos.length), ini.adquiridos.length === 1 ? 'adquirido' : 'adquiridos'], ['Certificados', nl(ini.certificados.length), ''], ['Premium', ini.premium?.academy ? 'Sí' : 'No', ini.premium?.academy ? `hasta ${fecha(ini.premium.academyHasta)}` : 'Academy en Premium']];
    const sigue = ini.continuar.filter(x => x.sesion);
    m.innerHTML = `${h1v3('Tu', 'progreso.')}${pestanas3('mio')}
      <div class="ac3-kpis ac3-b">${kp.map(([k, v, dsc, ac]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b><small${ac ? ' class="ac"' : ''}>${esc(dsc)}</small></div>`).join('')}</div>
      <nav class="ac3-filas ac3-b" aria-label="Tus cursos">${mios.length ? mios.map(c => fila3({ href: `?c=${encodeURIComponent(c.slug)}`, clase: 'ac-curso', path: D3.cap, titulo: c.titulo, sub: `${c.progreso?.pct || 0} % completado`, h3: true })).join('') : ''}
        ${sigue.map(x => fila3({ href: `?c=${encodeURIComponent(x.slug)}&s=${encodeURIComponent(x.sesion.clave)}`, path: D3.play, titulo: `Continuar: ${x.sesion.titulo}`, sub: x.titulo || '' })).join('')}</nav>
      ${mios.length ? '' : `<div class="ac-vacio ac3-b">Aún no empiezas ningún curso. <a href="?" data-nav>Explora el catálogo</a>.</div>`}
      ${nota3('Los XP miden tu aprendizaje: no son Lurs.')}
      ${ini.recomendaciones.length ? sec3('Recomendado para ti') + `<nav class="ac3-filas ac3-b">${ini.recomendaciones.map(r => fila3({ href: `?c=${encodeURIComponent(r.slug)}`, path: D3.cap, titulo: r.titulo, sub: r.motivo || r.subtitulo || '' })).join('')}</nav>` : ''}`;
  }

  // ── Certificados ─────────────────────────────────────────────────────
  async function vistaCertificados(m) {
    const cab = `${h1v3('Tus', 'certificados.')}${pestanas3('certificados')}`;
    if (!token()) { m.innerHTML = `${cab}<div class="ac-bloqueo ac3-b"><h2>Tus certificados</h2><p>Completa un curso y supera sus evaluaciones para obtener un certificado verificable.</p><a class="ac-btn pri" href="${loginURL()}">Entrar</a></div>`; return; }
    const ini = await api('/academy/inicio').catch(e => { m.innerHTML = `${cab}<div class="ac-vacio ac3-b">${esc(e.message)}</div>`; return null; });
    if (!ini) return;
    const l = ini.certificados, cur = (ini.continuar || [])[0];
    m.innerHTML = `${cab}
      ${l.length ? `<nav class="ac3-filas ac3-b" aria-label="Certificados">${l.map(c => fila3({ href: `?cert=${encodeURIComponent(c.codigo)}`, path: D3.star, titulo: c.cursoTitulo, sub: `Código ${c.codigo} · ${c.nota} % · verificable` })).join('')}</nav>
        ${sec3('En tu perfil')}<div class="ac3-toggles ac3-b">${l.map(c => `<label class="ac3-toggle"><span><b>${esc(c.cursoTitulo)}</b><small>Mostrar en mi perfil público</small></span><input type="checkbox" role="switch" data-visible="${esc(c.codigo)}"${c.visible ? ' checked' : ''}><i aria-hidden="true"></i></label>`).join('')}</div>` : ''}
      <div class="ac3-vacio ac3-b"><span class="ac3-vic">${SV(D3.cap, 26)}</span><b>${l.length ? 'Más por venir' : 'Tu primer certificado'}</b><p>${cur ? `Termina ${esc(cur.titulo || 'tu curso')} para tu siguiente certificado.` : 'Completa un curso, aprueba sus evaluaciones y su proyecto final.'}</p>
        <a class="ac3-pild" href="${cur ? `?c=${encodeURIComponent(cur.slug)}` : '?'}" data-nav>${cur ? 'Ir al curso' : 'Explorar cursos'}</a></div>`;
    m.querySelectorAll('[data-visible]').forEach(i => i.onchange = async () => {
      try { await api(`/academy/certificados/${encodeURIComponent(i.dataset.visible)}/visible`, { method: 'PUT', body: { visible: i.checked } }); toast(i.checked ? 'Se mostrará en tu perfil público' : 'Oculto de tu perfil'); }
      catch (e) { i.checked = !i.checked; toast(e.message, true); }
    });
  }

  async function vistaVerificar(m, codigo) {
    m.innerHTML = skel(1, 420);
    try {
      const { certificado: c, aviso } = await api(`/academy/certificados/${encodeURIComponent(codigo)}`);
      document.title = `Certificado ${c.codigo} · Lurveta Academy`;
      const valido = c.autentico && !c.revocado;
      m.innerHTML = `<article class="ac-diploma"><span class="ac-ojo">Lurveta Academy · Certificado de finalización</span>
        <h1>${esc(c.nombre || '@' + c.usuario)}</h1><p class="ac-muted">completó el curso</p><p class="curso">${esc(c.curso)}</p>
        <div style="margin-top:16px"><span class="verif ${valido ? 'si' : 'no'}">${ico(valido ? 'escudo' : 'alerta')} ${valido ? 'Certificado auténtico y vigente' : c.revocado ? `Revocado: ${esc(c.motivoRevocado)}` : 'La firma no coincide: no es auténtico'}</span></div>
        <div class="datos"><div><b>${esc(c.codigo)}</b><span>Código de verificación</span></div><div><b>${c.nota} %</b><span>Nota final</span></div><div><b>${fecha(c.emitido)}</b><span>Fecha de emisión</span></div>${c.horas ? `<div><b>${c.horas} h</b><span>Duración del curso</span></div>` : ''}<div><b>@${esc(c.usuario)}</b><span>Cuenta de Lurveta</span></div></div>
        <p class="aviso">${esc(aviso)}</p>
        <div class="ac-no-print" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:18px"><button class="ac-btn sm" type="button" onclick="print()">${ico('imprimir')} Imprimir o guardar PDF</button><button class="ac-btn sm" type="button" data-copiar>${ico('compartir')} Copiar enlace</button></div></article>`;
      m.querySelector('[data-copiar]').onclick = () => navigator.clipboard?.writeText(location.href).then(() => toast('Enlace copiado'));
    } catch (e) { m.innerHTML = `<div class="ac-bloqueo"><div class="candado">${ico('alerta')}</div><h2>Certificado no encontrado</h2><p>${esc(e.message)}</p></div>`; }
  }

  // ── Evaluación de módulo ─────────────────────────────────────────────
  async function vistaEvaluacion(m, slug, mod) {
    if (!token()) { location.href = loginURL(); return; }
    document.body.classList.add('ac-modo-eval');
    m.innerHTML = skel(1, 200);
    let info;
    try { info = await api(`/academy/cursos/${encodeURIComponent(slug)}/modulos/${encodeURIComponent(mod)}/evaluacion`); }
    catch (e) { m.innerHTML = `<div class="ac-bloqueo"><div class="candado">${ico('candado')}</div><h2>Evaluación no disponible</h2><p>${esc(e.message)}</p><a class="ac-btn" href="?c=${encodeURIComponent(slug)}" data-nav>Volver al curso</a></div>`; return; }
    const ev = info.evaluacion, st = info.estado;
    const puede = st.restantes > 0 && !st.esperaHasta;
    m.innerHTML = `<div class="ac-eval"><div class="ac-bloqueo" style="margin-top:2vh">
      <div class="candado">${ico('eval')}</div><h2>${esc(ev.titulo)}</h2>
      <p>${cuantos(ev.preguntas, 'pregunta', 'preguntas')} · ${cuantos(ev.minutos, 'minuto', 'minutos')} · apruebas con ${ev.notaAprobar} %. Tienes ${cuantos(ev.intentosMax, 'intento', 'intentos')}; las preguntas se corrigen en el servidor.</p>
      <div class="ac-stats" style="width:100%"><div class="ac-stat"><b>${st.mejor ? st.mejor + ' %' : '—'}</b><span>mejor nota</span></div><div class="ac-stat"><b>${st.restantes}</b><span>${Number(st.restantes) === 1 ? 'intento restante' : 'intentos restantes'}</span></div><div class="ac-stat"><b>${st.aprobado ? 'Sí' : 'No'}</b><span>aprobada</span></div></div>
      ${st.esperaHasta ? `<div class="ac-fb mal">Podrás reintentar el ${new Date(st.esperaHasta).toLocaleString('es-CO')}. Mientras, repasa con Nexa.</div>` : ''}
      <p class="ac-muted" style="font-size:12.5px">Durante la evaluación Nexa está en pausa. Tus respuestas se guardan solas.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center"><a class="ac-btn" href="?c=${encodeURIComponent(slug)}" data-nav>Volver al curso</a>${st.abierto ? `<button class="ac-btn pri" type="button" data-empezar>Continuar intento</button>` : puede ? `<button class="ac-btn pri" type="button" data-empezar>${st.aprobado ? 'Intentar mejorar la nota' : 'Empezar evaluación'}</button>` : ''}</div>
    </div></div>`;
    m.querySelector('[data-empezar]')?.addEventListener('click', () => hacerEvaluacion(m, slug, mod, st.aprobado));
  }
  async function hacerEvaluacion(m, slug, mod, mejorar) {
    let d;
    try { d = await api(`/academy/cursos/${encodeURIComponent(slug)}/modulos/${encodeURIComponent(mod)}/evaluacion/iniciar`, { method: 'POST', body: { mejorar } }); }
    catch (e) { toast(e.message, true); return; }
    const resp = { ...(d.intento.respuestas || {}) };
    const campo = q => {
      const v = resp[q.id];
      if (q.tipo === 'opcion' || q.tipo === 'multiple') return `<div class="ac-opc">${q.opciones.map(o => `<label><input type="${q.tipo === 'opcion' ? 'radio' : 'checkbox'}" name="q-${esc(q.id)}" value="${esc(o.id)}"${(Array.isArray(v) ? v : [v]).includes(o.id) ? ' checked' : ''}><span>${T.enLinea(o.texto)}</span></label>`).join('')}</div>`;
      if (q.tipo === 'codigo' || q.tipo === 'salida') return `<textarea class="ac-resp" name="q-${esc(q.id)}" spellcheck="false" placeholder="${q.tipo === 'salida' ? 'Escribe exactamente lo que imprime el programa' : 'Escribe tu código'}">${esc(v || '')}</textarea>`;
      return `<input class="ac-resp" name="q-${esc(q.id)}" ${q.tipo === 'numero' ? 'inputmode="decimal"' : ''} value="${esc(v || '')}" autocomplete="off">`;
    };
    m.innerHTML = `<div class="ac-eval"><div class="ac-eval-h"><b>${esc(d.evaluacion.titulo)}</b><span class="reloj" id="ac-reloj" aria-live="off">--:--</span></div>
      <form id="ac-ev">${d.preguntas.map((q, i) => `<fieldset class="ac-preg" data-q="${esc(q.id)}" style="border-width:1px"><legend class="ac-sr">Pregunta ${i + 1}</legend><div class="n"><span>Pregunta ${i + 1} de ${d.preguntas.length}</span><span>${q.puntos} pt</span></div>
        <div class="ac-prosa">${T.markdown(q.enunciado)}</div>${q.codigo ? `<pre class="ac-code"><code>${T.resaltar(q.codigo, q.lenguaje)}</code></pre>` : ''}${campo(q)}</fieldset>`).join('')}
        <div class="ac-fin"><span class="ac-muted">Revisa antes de enviar: cada envío consume un intento.</span><button class="ac-btn pri" type="submit">Enviar evaluación</button></div></form></div>`;
    const leer = () => { for (const q of d.preguntas) { const els = [...m.querySelectorAll(`[name="q-${CSS.escape(q.id)}"]`)]; resp[q.id] = q.tipo === 'multiple' ? els.filter(e => e.checked).map(e => e.value) : q.tipo === 'opcion' ? (els.find(e => e.checked)?.value || '') : (els[0]?.value || ''); } return resp; };
    let guardT;
    m.querySelector('#ac-ev').addEventListener('input', () => { clearTimeout(guardT); guardT = setTimeout(() => api(`/academy/cursos/${encodeURIComponent(slug)}/modulos/${encodeURIComponent(mod)}/evaluacion/borrador`, { method: 'PUT', body: { intento: d.intento.id, respuestas: leer() } }).catch(() => {}), 900); });
    const fin = new Date(d.intento.expira).getTime();
    const reloj = setInterval(() => { const r = Math.max(0, fin - Date.now()), el = $('#ac-reloj'); if (!el) return clearInterval(reloj); el.textContent = `${String(Math.floor(r / 60000)).padStart(2, '0')}:${String(Math.floor(r / 1000) % 60).padStart(2, '0')}`; el.classList.toggle('poco', r < 120000); if (r <= 0) { clearInterval(reloj); enviar(true); } }, 500);
    let enviando = false;
    async function enviar(auto) {
      if (enviando) return; enviando = true; clearInterval(reloj);
      try {
        const r = await api(`/academy/cursos/${encodeURIComponent(slug)}/modulos/${encodeURIComponent(mod)}/evaluacion/enviar`, { method: 'POST', body: { intento: d.intento.id, respuestas: leer() } });
        const res = r.resultado;
        Object.entries(res.correccion || {}).forEach(([id, v]) => m.querySelector(`[data-q="${CSS.escape(id)}"]`)?.classList.add(v === 'bien' ? 'bien' : v === 'mal' ? 'mal' : 'x'));
        m.querySelector('.ac-eval-h').insertAdjacentHTML('afterend', `<div class="ac-res-eval"><span class="ac-ojo">${auto ? 'Tiempo agotado' : 'Resultado'}</span><div class="nota">${res.estado === 'revision' ? '…' : res.nota + ' %'}</div>
          <p>${res.estado === 'revision' ? 'Tiene preguntas de código: el equipo las revisará y verás tu nota en el curso.' : res.aprobado ? '¡Aprobada! Sigue así.' : `Necesitas ${res.notaAprobar} % para aprobar. Repasa las preguntas marcadas y vuelve a intentarlo.`}</p>
          <a class="ac-btn pri" href="?c=${encodeURIComponent(slug)}" data-nav>Volver al curso</a></div>`);
        m.querySelectorAll('#ac-ev input, #ac-ev textarea, #ac-ev button').forEach(e => e.disabled = true);
        scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      } catch (e) { enviando = false; toast(e.message, true); }
    }
    m.querySelector('#ac-ev').onsubmit = e => { e.preventDefault(); enviar(false); };
  }

  // ── Render principal ─────────────────────────────────────────────────
  async function pintar() {
    const q = new URLSearchParams(location.search), m = $('#ac-main');
    const c = q.get('c'), s = q.get('s'), ev = q.get('ev'), v = q.get('v'), cert = q.get('cert');
    document.body.classList.remove('ac-modo-aprender', 'ac-modo-eval', 'ac-focus');
    window.AcademyAprender?.salir?.();
    document.title = 'Lurveta Academy';
    if (c && s && window.AcademyAprender) { $('#ac-top').hidden = true; $('#ac-dock').hidden = true; return window.AcademyAprender.abrir(m, c, s, { volver }); }
    $('#ac-top').hidden = false; $('#ac-dock').hidden = false;
    const vista = cert ? 'cert' : c ? (ev ? 'eval' : 'curso') : v === 'mio' ? 'mio' : v === 'certificados' ? 'certificados' : 'inicio';
    cromo(vista);
    if (vista !== 'inicio') clearTimeout(demoTimer);
    if (!history.state) history.replaceState({ ac: 0 }, '', location.search || location.pathname);
    scrollTo(0, 0);
    if (vista === 'cert') return vistaVerificar(m, cert);
    if (vista === 'eval') return vistaEvaluacion(m, c, ev);
    if (vista === 'curso') return vistaCurso(m, c);
    if (vista === 'mio') return vistaMio(m);
    if (vista === 'certificados') return vistaCertificados(m);
    return vistaInicio(m);
  }
  document.addEventListener('DOMContentLoaded', pintar);
})();
