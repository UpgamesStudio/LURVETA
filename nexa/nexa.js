// La descarga de Nexa (lurveta.com/nexa). El tamaño, la versión y la huella son los de la APK publicada: los da el servidor.
// Sin versión publicada o con la puerta cerrada no hay nada que bajar, y se dice. El país es un límite honesto, no un candado.
(() => {
  'use strict';
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const API = local ? location.origin : 'https://api.lurveta.com';
  const $ = id => document.getElementById(id);
  const zona = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } })();
  let declara = false, datos = null;
  try { declara = sessionStorage.getItem('nexa_latam') === '1'; } catch { /* sin memoria */ }
  const q = () => '?nexa_c=publica&zona=' + encodeURIComponent(zona) + (declara ? '&declara=1' : '');
  const archivo = v => 'Nexa-' + v.nombre + '.apk';

  // Cada respuesta es una pantalla; «atrás» del celular vuelve a la anterior
  const PANTALLAS = ['inicio', 'instalar', 'permisos', 'oficial'];
  function ver(foco) {
    const h = location.hash.slice(1), fuera = datos && datos.abierta && !datos.permitido;
    const p = PANTALLAS.includes(h) ? h : 'inicio', cual = p === 'inicio' && fuera ? 'fuera' : p;
    for (const s of document.querySelectorAll('section')) s.hidden = s.id !== cual;
    if (foco) { scrollTo(0, 0); const t = $(cual).querySelector('h1'); t.tabIndex = -1; t.focus({ preventScroll: true }); }
  }
  addEventListener('hashchange', () => ver(true));

  function decir(t) { $('datos').textContent = t; }
  async function cargar() {
    try {
      const r = await fetch(API + '/nexus/publica' + q(), { cache: 'no-store' });
      if (!r.ok) throw 0;
      datos = await r.json();
    } catch { decir('No pude conectarme. Revisa tu internet y vuelve a abrir la página.'); return; }
    const v = datos.abierta && datos.version;
    if (!v) { decir('Muy pronto'); ver(); return; }
    decir(Math.round(v.bytes / 1048576) + ' MB · Android 8 o más nuevo');
    for (const n of document.querySelectorAll('[data-archivo]')) n.textContent = archivo(v);
    $('huella').textContent = v.sha256; $('copiar').hidden = !navigator.clipboard;
    $('bajar').disabled = false;
    ver();
  }

  $('bajar').onclick = async () => {
    const v = datos && datos.version;
    if (!v) return;
    let token = '';
    try { token = localStorage.getItem('token') || ''; } catch { /* sin memoria */ }
    // La app se usa con la cuenta de Lurveta: si no ha entrado, entra y vuelve aquí
    if (!token) { location.href = '/login.html?volver=' + encodeURIComponent('./nexa/'); return; }
    $('bajar').disabled = true; decir('Preparando la descarga');
    try {
      const r = await fetch(API + '/nexus/app/apk/' + v.codigo + q(), { headers: { Authorization: 'Bearer ' + token } });
      if (r.status === 401) {
        // La sesión venció: se suelta, para que el inicio de sesión no lo devuelva aquí en círculo
        try { localStorage.removeItem('token'); localStorage.removeItem('user_admin'); } catch { /* sin memoria */ }
        location.href = '/login.html?volver=' + encodeURIComponent('./nexa/'); return; }
      const d = await r.json();
      if (r.status === 451) { datos.permitido = false; ver(true); return; }
      if (!r.ok || !/^https:\/\//.test(d.url || '')) throw 0;
      location.href = d.url;
      decir('Se está descargando ' + archivo(v));
      setTimeout(() => { location.hash = 'instalar'; }, 1200);
    } catch { decir('No se pudo descargar. Inténtalo en unos minutos.'); }
    $('bajar').disabled = false;
  };
  $('declara').onclick = () => { declara = true; try { sessionStorage.setItem('nexa_latam', '1'); } catch { /* sin memoria */ } cargar().then(() => ver(true)); };
  $('copiar').onclick = () => navigator.clipboard.writeText($('huella').textContent).then(() => { $('copiar').textContent = 'Copiada'; });

  ver(); cargar();
})();
