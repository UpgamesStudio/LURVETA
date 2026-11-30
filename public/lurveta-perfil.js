/* Lurveta · Perfil (lógica de presentación compartida por perfil público y perfil propio)
   Antes cada página tenía su propia lista de redes, formato de cifras, insignia de verificación,
   compartir y certificados. Ahora es una sola fuente. No hace peticiones de escritura salvo
   guardar la composición elegida por el propio usuario (PUT /usuarios/update-perfil-composicion). */
(function () {
  'use strict';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => { n = Number(n) || 0; return n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')} M` : n >= 1e4 ? `${(n / 1e3).toFixed(1).replace(/\.0$/, '')} K` : n.toLocaleString('es-CO'); };
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const API = () => window.UG_CONFIG?.API_URL || (['localhost', '127.0.0.1'].includes(location.hostname) ? location.origin : 'https://upgames-production.up.railway.app');

  // Redes reconocidas (antes duplicadas en perfil-publico.html y biblioteca.html)
  const REDES = [
    { m: ['github.com'], i: 'logo-github', c: '#a7b4c2', l: 'GitHub', dev: 1 },
    { m: ['linkedin.com'], i: 'logo-linkedin', c: '#0A66C2', l: 'LinkedIn', dev: 2 },
    { m: ['youtube.com', 'youtu.be'], i: 'logo-youtube', c: '#FF0000', l: 'YouTube' },
    { m: ['tiktok.com'], i: 'logo-tiktok', c: '#00c9c3', l: 'TikTok' },
    { m: ['instagram.com'], i: 'logo-instagram', c: '#E1306C', l: 'Instagram' },
    { m: ['facebook.com', 'fb.com', 'fb.watch'], i: 'logo-facebook', c: '#1877F2', l: 'Facebook' },
    { m: ['twitter.com', 'x.com'], i: 'logo-twitter', c: '#a7b4c2', l: 'X' },
    { m: ['twitch.tv'], i: 'logo-twitch', c: '#9146FF', l: 'Twitch' },
    { m: ['discord.gg', 'discord.com'], i: 'logo-discord', c: '#5865F2', l: 'Discord' },
    { m: ['kick.com'], i: 'videocam', c: '#53FC18', l: 'Kick' },
    { m: ['wa.me', 'whatsapp.com'], i: 'logo-whatsapp', c: '#25D366', l: 'WhatsApp' },
    { m: ['t.me', 'telegram.me'], i: 'paper-plane', c: '#29A9EB', l: 'Telegram' },
  ];
  /** Enlaces → [{ href, red }] (solo http/https; máx. 4, como guarda el servidor) */
  function redes(links) {
    return (Array.isArray(links) ? links : []).slice(0, 4).map(raw => {
      let url; try { url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch (_) { return null; }
      if (!/^https?:$/.test(url.protocol)) return null;
      const host = url.hostname.toLowerCase().replace(/^www\./, '');
      const red = REDES.find(x => x.m.some(m => host === m || host.endsWith('.' + m))) || { i: 'link-outline', c: '', l: host };
      return { href: url.href, red };
    }).filter(Boolean);
  }
  function pintarRedes(box, links, { comp } = {}) {
    if (!box) return;
    let r = redes(links);
    if (comp === 'desarrollador') r = r.sort((a, b) => (a.red.dev || 9) - (b.red.dev || 9));
    box.innerHTML = r.map(({ href, red }) => `<a class="lvp-red" href="${esc(href)}" target="_blank" rel="noopener nofollow ugc" style="${red.c ? `--lvp-red-c:${red.c}` : ''}"><ion-icon name="${red.i}" aria-hidden="true"></ion-icon><span>${esc(red.l)}</span></a>`).join('');
  }
  /** Insignia de verificación (niveles 1–3), misma en ambos perfiles */
  function insignia(nivel) {
    nivel = Number(nivel) || 0; if (!nivel) return '';
    const ico = nivel >= 3 ? 'checkmark-done-circle-sharp' : 'checkmark-circle';
    return `<ion-icon name="${ico}" class="verificado-badge level-${Math.min(nivel, 3)} lv${Math.min(nivel, 3)}" role="img" aria-label="Verificado, nivel ${nivel}" title="Verificado · nivel ${nivel}"></ion-icon>`;
  }
  const desde = f => { const d = new Date(f); return !f || isNaN(d) ? '' : d.toLocaleDateString('es-CO', { month: 'short', year: 'numeric' }).replace('.', ''); };
  function toast(msg) {
    let t = document.getElementById('lvp-toast');
    if (!t) { t = document.createElement('div'); t.id = 'lvp-toast'; t.setAttribute('role', 'status'); t.style.cssText = 'position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:3000;padding:11px 16px;border-radius:14px;background:var(--lv-glass-solid,#17282e);color:var(--lv-text,#eef5f3);border:1px solid var(--lv-border,#ffffff26);box-shadow:0 14px 40px -12px #0009;font:600 14px var(--lv-font,system-ui);opacity:0;transition:opacity .2s;pointer-events:none;max-width:90vw'; document.body.appendChild(t); }
    t.textContent = msg; t.style.opacity = '1';
    clearTimeout(t._h); t._h = setTimeout(() => { t.style.opacity = '0'; }, 2600);
  }
  async function compartir(usuario) {
    const url = new URL(`/public/perfil-publico.html?usuario=${encodeURIComponent(usuario)}`, location.origin.includes('localhost') || location.origin.includes('127.0.0.1') ? location.origin : 'https://lurveta.com').href;
    try { if (navigator.share) { await navigator.share({ title: `@${usuario} en Lurveta`, url }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); toast('Enlace del perfil copiado'); } catch (_) { prompt('Copia el enlace del perfil:', url); }
  }
  /** Avatar: imagen o inicial (antes uno ponía un icono y el otro una letra) */
  function avatar(img, alt, usuario, src) {
    if (!img) return;
    if (src) { img.src = src; img.alt = `Foto de perfil de @${usuario}`; img.style.display = 'block'; if (alt) alt.style.display = 'none'; }
    else { img.removeAttribute('src'); img.style.display = 'none'; if (alt) { alt.style.display = ''; if (alt.tagName !== 'ION-ICON') alt.textContent = String(usuario || '?').charAt(0).toUpperCase(); } }
  }
  /** Portada + luz ambiental con la misma imagen */
  function portada(cover, luz, url, cld) {
    if (!cover) return;
    const ok = url && /^https:\/\/[^\s"'<>`\\]+$/i.test(url);
    cover.style.backgroundImage = ok ? `url("${cld ? cld(url, 'c_fill,g_auto,w_1600,h_520,q_auto,f_auto') : url}")` : '';
    cover.classList.toggle('has-banner', !!ok);
    if (luz) luz.style.backgroundImage = ok ? `url("${cld ? cld(url, 'c_limit,w_480,q_auto,f_auto') : url}")` : '';
  }

  // ── Composiciones ────────────────────────────────────────────────
  const COMPOSICIONES = [
    { id: 'creador', t: 'Creador', d: 'Portada protagonista, cifras visibles y tus publicaciones más descargadas arriba.' },
    { id: 'minimalista', t: 'Minimalista', d: 'Sin portada. Tu nombre, tu bio y lo esencial, centrado y en calma.' },
    { id: 'desarrollador', t: 'Desarrollador', d: 'Tipografía de código, GitHub y LinkedIn primero, certificados de Academy delante.' },
    { id: 'portafolio', t: 'Portafolio', d: 'Portada grande y tarjetas amplias: para mostrar trabajo visual.' },
    { id: 'comunidad', t: 'Comunidad', d: 'Seguidores y seguidos destacados, colecciones como primera pestaña.' },
  ];
  const valida = c => (COMPOSICIONES.some(x => x.id === c) ? c : 'creador');
  function aplicarComposicion(root, comp) { if (root) root.dataset.lvpComp = valida(comp); }

  /** Hoja para elegir composición. Guarda en el servidor y solo confirma si el servidor lo acepta. */
  function elegirComposicion({ actual, root, alCambiar, opener }) {
    if (document.querySelector('.lvp-hoja')) return;
    const previo = valida(actual);
    let guardando = false;
    const h = document.createElement('div');
    h.className = 'lvp-hoja'; h.setAttribute('role', 'dialog'); h.setAttribute('aria-modal', 'true'); h.setAttribute('aria-labelledby', 'lvp-hoja-t');
    h.innerHTML = `<div><h2 id="lvp-hoja-t">Diseño del perfil</h2><p>Cambia cómo se presenta tu perfil a los demás. Tus datos no cambian. Mientras eliges, ves la vista previa detrás.</p>
      <div class="lvp-comps" role="radiogroup" aria-label="Composición">${COMPOSICIONES.map(c => `<label class="lvp-comp"><input type="radio" name="lvp-comp" value="${c.id}"${c.id === previo ? ' checked' : ''}>
        <span class="lvp-mini" data-m="${c.id}" aria-hidden="true"><i class="c"></i><i class="a"></i><i class="n"></i><i class="t"></i><i class="s"></i></span><b>${c.t}</b><small>${c.d}</small></label>`).join('')}</div>
      <div class="lvp-hoja-pie"><button type="button" class="lvp-btn" data-h="no">Cancelar</button><button type="button" class="lvp-btn pri" data-h="si">Guardar diseño</button></div></div>`;
    const fuera = [...document.body.children].filter(e => e !== h && !e.inert);   // la página de detrás no recibe foco mientras está abierto
    const cerrar = restaurar => { if (guardando) return; if (restaurar) aplicarComposicion(root, previo); fuera.forEach(e => { e.inert = false; }); h.remove(); document.removeEventListener('keydown', tecla); (quien && quien.offsetParent ? quien : opener)?.focus?.(); };
    const tecla = e => {
      if (e.key === 'Escape') { e.preventDefault(); cerrar(true); }
      if (e.key !== 'Tab') return;
      const activos = [...h.querySelectorAll('input:checked:not(:disabled), button:not(:disabled)')];
      if (!activos.length) { e.preventDefault(); return; }
      const primero = activos[0], ultimo = activos[activos.length - 1];
      if (e.shiftKey && (document.activeElement === primero || !h.contains(document.activeElement))) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && (document.activeElement === ultimo || !h.contains(document.activeElement))) { e.preventDefault(); primero.focus(); }
    };
    const quien = document.activeElement;
    h.addEventListener('change', e => { if (e.target.name === 'lvp-comp') aplicarComposicion(root, e.target.value); });   // vista previa en vivo
    h.addEventListener('click', async e => {
      if (e.target === h) return cerrar(true);
      const b = e.target.closest('[data-h]'); if (!b) return;
      if (b.dataset.h === 'no') return cerrar(true);
      const elegido = h.querySelector('input:checked')?.value || previo;
      if (elegido === previo) return cerrar(false);
      guardando = true;
      const controles = [...h.querySelectorAll('input, button')];
      controles.forEach(c => { c.disabled = true; });
      h.setAttribute('aria-busy', 'true');
      h.tabIndex = -1; h.focus(); b.textContent = 'Guardando…';
      try {
        const tk = localStorage.getItem('token') || '';
        const headers = { 'Content-Type': 'application/json' };
        if (tk) headers.Authorization = `Bearer ${tk}`;
        const r = await fetch(`${API()}/usuarios/update-perfil-composicion`, { method: 'PUT', credentials: 'include', headers, body: JSON.stringify({ composicion: elegido }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.success) throw new Error(d.error || 'No se pudo guardar');
        guardando = false; cerrar(false); aplicarComposicion(root, elegido); alCambiar?.(elegido); toast('Diseño del perfil guardado');
      } catch (err) { guardando = false; controles.forEach(c => { c.disabled = false; }); h.removeAttribute('aria-busy'); b.textContent = 'Guardar diseño'; b.focus(); toast(err.message || 'No se pudo guardar'); }
    });
    document.addEventListener('keydown', tecla);
    document.body.appendChild(h);
    fuera.forEach(e => { e.inert = true; });
    h.querySelector('input:checked')?.focus();
  }

  // ── Pestañas con indicador deslizante ────────────────────────────
  function pestanas(nav) {
    if (!nav || nav._lvp) return; nav._lvp = true;
    const ind = document.createElement('i'); ind.className = 'lvp-tab-ind'; ind.setAttribute('aria-hidden', 'true'); nav.prepend(ind);
    nav.setAttribute('role', 'tablist');
    const marcar = () => nav.querySelectorAll('.lvp-tab').forEach(t => { const on = t.classList.contains('active'); t.setAttribute('role', 'tab'); t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1; });
    const mover = () => {
      marcar();
      const a = nav.querySelector('.lvp-tab.active'); if (!a || !a.offsetParent) return;
      ind.style.width = `${a.offsetWidth}px`; ind.style.transform = `translateX(${a.offsetLeft}px)`;
      if (!nav.classList.contains('lvp-tabs-listo')) nav.classList.add('lvp-tabs-listo');
      if (a.offsetLeft < nav.scrollLeft || a.offsetLeft + a.offsetWidth > nav.scrollLeft + nav.clientWidth) nav.scrollTo({ left: a.offsetLeft - 16, behavior: reduce() ? 'auto' : 'smooth' });
    };
    // Solo cambios de clase de las pestañas (no del propio nav: evitaría un bucle con la clase «lista»)
    new MutationObserver(ms => { if (ms.some(m => m.target !== nav && m.target.classList?.contains('lvp-tab'))) mover(); }).observe(nav, { attributes: true, subtree: true, attributeFilter: ['class'] });
    addEventListener('resize', mover, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(mover).observe(nav);
    // flechas entre pestañas (patrón de tablist)
    nav.addEventListener('keydown', e => {
      if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
      // orden visual (una composición puede reordenar con CSS `order`), no el del DOM
      const ts = [...nav.querySelectorAll('.lvp-tab')].filter(t => t.offsetParent).sort((a, b) => a.offsetLeft - b.offsetLeft); const i = ts.indexOf(document.activeElement); if (i < 0) return;
      e.preventDefault(); const sig = ts[(i + (e.key === 'ArrowRight' ? 1 : -1) + ts.length) % ts.length]; sig.focus(); sig.click();
    });
    mover(); setTimeout(mover, 300);
  }
  /** Entrada única de la cabecera (respetando movimiento reducido) */
  function entrar(root) {
    if (!root || reduce() || root._entro) return; root._entro = true;
    root.querySelectorAll('.lvp-stat').forEach((s, i) => s.style.setProperty('--i', i));
    root.classList.add('lvp-entra');
    setTimeout(() => root.classList.remove('lvp-entra'), 1400);
  }

  // ── Certificados de Lurveta Academy (antes solo en el perfil público) ──
  async function certificados(usuario, destino) {
    if (!destino) return;
    const solicitud = Symbol('certificados');
    destino._lvpCertSolicitud = solicitud;
    destino.querySelector('.lvp-certs')?.remove();
    if (!/^[a-z0-9_.-]{3,20}$/i.test(usuario || '')) return;
    try {
      const r = await fetch(`${API()}/academy/perfil/${encodeURIComponent(String(usuario).toLowerCase())}/certificados`);
      const d = r.ok ? await r.json() : null; const certs = d?.certificados || [];
      if (destino._lvpCertSolicitud !== solicitud || !Array.isArray(certs) || !certs.length) return;
      const s = document.createElement('section'); s.className = 'lvp-certs'; s.setAttribute('aria-label', 'Certificados de Lurveta Academy');
      s.innerHTML = `<h3><ion-icon name="ribbon-outline" aria-hidden="true"></ion-icon>Certificados de Lurveta Academy</h3><ul>${certs.map(c => `<li><a href="/public/academy.html?cert=${encodeURIComponent(c.codigo)}"><ion-icon name="school-outline" aria-hidden="true"></ion-icon><b>${esc(c.cursoTitulo)}</b><small>${esc(c.nota)} % · ${new Date(c.emitido).toLocaleDateString('es-CO')} · verificable</small></a></li>`).join('')}</ul>`;
      destino.prepend(s);
    } catch (_) {}
  }

  window.LVPerfil = { esc, fmt, REDES, redes, pintarRedes, insignia, desde, toast, compartir, avatar, portada, COMPOSICIONES, valida, aplicarComposicion, elegirComposicion, pestanas, entrar, certificados };
})();
