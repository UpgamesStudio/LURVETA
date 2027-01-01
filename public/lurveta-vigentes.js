/* Lurveta · Lo borrado deja de ofrecerse al momento.
   La portada (pie «Explora Lurveta») y las páginas /public/p, /u y /j son archivos que una acción de GitHub rehace cada
   varias horas. Entre una pasada y otra se pregunta al servidor (GET /seo/vigentes) qué publicaciones siguen a la vista:
   se quitan los enlaces a las que ya no están, la portada suma las recién aprobadas y la página de una publicación
   borrada lo dice y pide a los buscadores que no la indexen (en la siguiente pasada su dirección ya responde 404).
   Si el servidor no contesta, no cambia nada. */
(() => {
  'use strict';
  if (!window.fetch) return;
  const d = document, API = (window.UG_CONFIG && window.UG_CONFIG.API_URL) || 'https://api.lurveta.com';
  const idDe = a => ((a.getAttribute('href') || '').match(/\/p\/(?:[a-z0-9-]*-)?([a-f\d]{24})\.html$/i) || [])[1];
  const enlaces = [...d.querySelectorAll('a[href*="/p/"]')].map(a => ({ a, id: idDe(a) })).filter(x => x.id);
  const ficha = d.querySelector('[data-publicacion]'), propia = ficha && ficha.dataset.publicacion;
  const ids = [...new Set([propia, ...enlaces.map(x => x.id)].filter(Boolean))].slice(0, 100);
  if (!ids.length) return;

  // Quita un enlace (con su <li>) y, si su lista queda vacía, también la lista y su título
  function quitar(a) {
    const el = a.closest('li') || a, lista = el.parentElement;
    el.remove();
    if (!lista || lista.querySelector('a')) return;
    const t = lista.previousElementSibling;
    if (t && /^H[23]$/.test(t.tagName)) t.remove();
    lista.remove();
  }
  // Portada: las 12 más recientes de verdad. Las que aún no tienen su página abren la publicación en la biblioteca
  function recientes(lista, items) {
    const ya = new Map([...lista.querySelectorAll('a')].map(a => [idDe(a), a.closest('li')]));
    lista.replaceChildren(...items.map(it => {
      const li = ya.get(it.id); if (li) return li;
      const nuevo = d.createElement('li'), a = d.createElement('a');
      a.href = '/?id=' + encodeURIComponent(it.id); a.textContent = it.title;
      nuevo.append(a); return nuevo;
    }));
  }
  function retirada() {
    const robots = d.createElement('meta'); robots.name = 'robots'; robots.content = 'noindex'; d.head.append(robots);
    d.querySelectorAll('script[type="application/ld+json"]').forEach(s => s.remove());
    d.title = 'Publicación no disponible — Lurveta';
    const c = d.createElement('div'), h = d.createElement('h1'), p = d.createElement('p'), b = d.createElement('a');
    c.className = 'c'; p.className = 'desc'; b.className = 'btn'; b.href = '/';
    h.textContent = 'Esta publicación ya no está disponible';
    p.textContent = 'Su creador la quitó o dejó de estar publicada en Lurveta.';
    b.textContent = 'Explorar Lurveta';
    c.append(h, p, b); ficha.replaceChildren(c);
  }

  const ctl = new AbortController(); setTimeout(() => ctl.abort(), 8000);
  fetch(`${API}/seo/vigentes?ids=${ids.join(',')}`, { signal: ctl.signal }).then(r => r.ok ? r.json() : null).then(r => {
    // total 0: catálogo vacío inesperado; igual que scripts/generar-paginas.js, se conserva lo que hay
    if (!r || !r.success || !Array.isArray(r.vigentes) || !r.total) return;
    const vivas = new Set(r.vigentes), consultadas = new Set(ids);
    const primera = enlaces.find(x => x.a.closest('.lp-explora')), lista = primera && primera.a.closest('ul');
    if (lista && Array.isArray(r.recientes) && r.recientes.length) recientes(lista, r.recientes.filter(it => it && it.id && it.title));
    enlaces.forEach(({ a, id }) => { if (a.isConnected && consultadas.has(id) && !vivas.has(id)) quitar(a); });
    if (propia && !vivas.has(propia)) retirada();
  }).catch(() => {});
})();
