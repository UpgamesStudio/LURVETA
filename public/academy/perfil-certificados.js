/* Lurveta Academy · certificados en el perfil público (solo los que el estudiante marcó como visibles). */
(function () {
  'use strict';
  const p = new URLSearchParams(location.search), u = (p.get('usuario') || p.get('u') || '').toLowerCase();
  if (!/^[a-z0-9_.-]{3,20}$/.test(u)) return;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const API = (window.UG_CONFIG && window.UG_CONFIG.API_URL) || (local ? location.origin : 'https://upgames-production.up.railway.app');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  fetch(`${API}/academy/perfil/${encodeURIComponent(u)}/certificados`).then(r => r.ok ? r.json() : null).then(d => {
    const certs = d?.certificados || [];
    const destino = document.getElementById('pp-top');
    if (!certs.length || !destino) return;
    const s = document.createElement('section');
    s.className = 'pp-academy';
    s.setAttribute('aria-label', 'Certificados de Lurveta Academy');
    s.innerHTML = `<style>.pp-academy{margin:0 0 18px}.pp-academy h3{margin:0 0 10px;font-size:1rem}.pp-academy ul{list-style:none;margin:0;padding:0;display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}.pp-academy a{display:block;padding:12px 14px;border-radius:14px;border:1px solid var(--lv-border,#ffffff22);background:var(--lv-surface,#ffffff08);color:inherit;text-decoration:none}.pp-academy b{display:block;font-size:.92rem}.pp-academy small{opacity:.7;font-size:.75rem}</style>
      <h3>Certificados de Lurveta Academy</h3><ul>${certs.map(c => `<li><a href="./academy.html?cert=${encodeURIComponent(c.codigo)}"><b>${esc(c.cursoTitulo)}</b><small>${esc(c.nota)} % · ${new Date(c.emitido).toLocaleDateString('es-CO')} · verificable</small></a></li>`).join('')}</ul>`;
    destino.parentNode.insertBefore(s, destino);
  }).catch(() => {});
})();
