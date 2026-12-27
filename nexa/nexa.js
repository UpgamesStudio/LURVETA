// La descarga de Nexa (lurveta.com/nexa). El tamaño, la versión y la huella son los de la APK publicada: los da el servidor.
// Sin versión publicada o con la puerta cerrada no hay nada que bajar, y se dice. El país es un límite honesto, no un candado.
// El movimiento de la página va aparte, en mover.js: si ese falla, la descarga sigue.
(() => {
  'use strict';
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const API = local ? location.origin : 'https://api.lurveta.com';
  const $ = id => document.getElementById(id), todos = s => document.querySelectorAll(s);
  const zona = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } })();
  let declara = false, datos = null, ocupado = false;
  try { declara = sessionStorage.getItem('nexa_latam') === '1'; } catch { /* sin memoria */ }
  const q = () => '?nexa_c=publica&zona=' + encodeURIComponent(zona) + (declara ? '&declara=1' : '');
  const archivo = v => 'Nexa-' + v.nombre + '.apk';

  // Fuera de Latinoamérica solo cambia el botón: el resto de la página se lee igual (también para los buscadores)
  function ver() {
    const fuera = !!(datos && datos.abierta && !datos.permitido);
    $('fuera').hidden = !fuera; $('bajar').hidden = $('datos').hidden = fuera;
  }
  // Cada respuesta tiene su dirección (#instalar, #permisos, #oficial): al llegar, el lector de pantalla empieza en su título
  addEventListener('hashchange', () => {
    const s = $(location.hash.slice(1)), t = s && s.querySelector('h1,h2');
    if (t) t.focus({ preventScroll: true });
  });

  // Cerrada: ningún botón promete una descarga. Al abrirse, cada uno recupera sus palabras
  function pronto(si) {
    for (const b of todos('[data-bajar],[data-rotulo]')) {
      b.dataset.abierta = b.dataset.abierta || b.textContent;
      b.textContent = si ? 'Muy pronto' : b.dataset.abierta;
      b.classList.toggle('pronto', si && b.hasAttribute('data-bajar'));
    }
  }
  function decir(t) { $('datos').textContent = t; }
  async function cargar() {
    try {
      const r = await fetch(API + '/nexus/publica' + q(), { cache: 'no-store' });
      if (!r.ok) throw 0;
      datos = await r.json();
    } catch { decir('No pude conectarme. Revisa tu internet y vuelve a abrir la página.'); return; }
    const v = datos.abierta && datos.version;
    $('bajar').disabled = !v; pronto(!v);
    if (!v) { decir('La descarga se abre en esta misma página.'); ver(); return; }
    const ficha = Math.round(v.bytes / 1048576) + ' MB · Android 8 o más nuevo';
    decir(ficha);
    if (datos.permitido) for (const n of todos('[data-datos]')) n.textContent = ficha;
    for (const n of todos('[data-archivo]')) n.textContent = archivo(v);
    try { const f = $('ficha'), j = JSON.parse(f.textContent); j.softwareVersion = v.nombre; f.textContent = JSON.stringify(j); } catch { /* la ficha queda como estaba */ }
    $('huella').textContent = v.sha256; $('copiar').hidden = !navigator.clipboard;
    ver();
  }

  async function bajar() {
    const v = datos && datos.version;
    if (!v || ocupado) return;
    let token = '';
    try { token = localStorage.getItem('token') || ''; } catch { /* sin memoria */ }
    // La app se usa con la cuenta de Lurveta: si no ha entrado, entra y vuelve aquí
    if (!token) { location.href = '/login.html?volver=' + encodeURIComponent('./nexa/'); return; }
    ocupado = true; $('bajar').disabled = true; decir('Preparando la descarga');
    try {
      const r = await fetch(API + '/nexus/app/apk/' + v.codigo + q(), { headers: { Authorization: 'Bearer ' + token } });
      if (r.status === 401) {
        // La sesión venció: se suelta, para que el inicio de sesión no lo devuelva aquí en círculo
        try { localStorage.removeItem('token'); localStorage.removeItem('user_admin'); } catch { /* sin memoria */ }
        location.href = '/login.html?volver=' + encodeURIComponent('./nexa/'); return; }
      const d = await r.json();
      if (r.status === 451) { datos.permitido = false; ver(); $('titulo').focus(); return; }
      if (!r.ok || !/^https:\/\//.test(d.url || '')) throw 0;
      location.href = d.url;
      decir('Se está descargando ' + archivo(v));
      setTimeout(() => { location.hash = 'instalar'; }, 1200);
    } catch { decir('No se pudo descargar. Inténtalo en unos minutos.'); }
    finally { ocupado = false; $('bajar').disabled = false; }
  }
  $('bajar').onclick = bajar;
  // Los otros botones de descarga suben al principio, donde se ve qué pasa, y bajan de una vez si ya se puede
  for (const b of todos('[data-bajar]')) b.addEventListener('click', e => {
    e.preventDefault(); $('inicio').scrollIntoView(); $('titulo').focus({ preventScroll: true });
    if (datos && datos.abierta && datos.permitido) bajar();
  });
  $('declara').onclick = () => { declara = true; try { sessionStorage.setItem('nexa_latam', '1'); } catch { /* sin memoria */ } cargar().then(() => { ($('bajar').hidden ? $('titulo') : $('bajar')).focus(); }); };
  $('copiar').onclick = () => navigator.clipboard.writeText($('huella').textContent).then(() => { $('copiar').textContent = 'Copiada'; });

  // Los precios salen de la misma tienda que cobra. Si no contesta, no se inventa ninguno: queda el enlace a los planes.
  async function precios() {
    let planes = [];
    try { const r = await fetch(API + '/tienda/catalogo'); planes = (await r.json()).planes || []; } catch { /* sin precios */ }
    for (const n of todos('[data-precio]')) {
      const suyos = planes.filter(p => (/^avanzado/.test(p.id) ? 'avanzado' : 'premium') === n.dataset.precio && p.usd > 0).sort((a, b) => a.dias - b.dias), p = suyos[0];
      const pequeno = document.createElement('small');
      if (p) { n.textContent = 'US$' + p.usd.toLocaleString('es-CO', { minimumFractionDigits: 2 }); pequeno.textContent = p.dias >= 365 ? 'por 1 año' : 'por ' + p.dias + ' días'; }
      else { n.textContent = ''; pequeno.textContent = 'Mira el precio de hoy en Lurveta'; }
      n.append(pequeno);
    }
  }

  ver(); cargar();
  // Quien dejó la página abierta con la descarga cerrada la encuentra abierta al volver, sin recargar
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !(datos && datos.abierta) && !ocupado) cargar(); });
  if ('IntersectionObserver' in window) { const o = new IntersectionObserver(e => { if (e[0].isIntersecting) { o.disconnect(); precios(); } }, { rootMargin: '600px' }); o.observe($('planes')); } else precios();
})();
