/* Vista previa local: no escribe en API ni altera el perfil publicado. */
(function () {
  'use strict';
  const modal = document.getElementById('pf-settingsModal');
  if (!modal) return;
  const get = id => document.getElementById(id);
  const fields = ['pf-input-avatar-url','pf-input-banner-url','pf-input-bio','pf-input-username','pf-link-0','pf-link-1','pf-link-2','pf-link-3'];
  const values = () => Object.fromEntries(fields.map(id => [id, get(id)?.value || '']));
  const safeImage = value => {
    try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''; } catch (_) { return ''; }
  };
  let baseline = {}, opened = false;
  const name = get('lve-name'), bio = get('lve-bio'), avatar = get('lve-avatar'), cover = get('lve-cover'), links = get('lve-links'), status = get('lve-status');
  if (!name || !bio || !avatar || !cover || !links || !status) return;
  function draw() {
    if (!opened) return;
    const v = values();
    const username = v['pf-input-username'].trim() || get('pf-username')?.textContent?.replace(/^@/, '') || 'usuario';
    name.textContent = '@' + username.replace(/^@/, '');
    bio.textContent = v['pf-input-bio'] || 'Sin biografía';
    const src = safeImage(v['pf-input-avatar-url'].trim());
    if (avatar.dataset.src !== src || avatar.dataset.initial !== username.charAt(0)) {
      avatar.dataset.src = src; avatar.dataset.initial = username.charAt(0);
      const initial = () => { avatar.textContent = username.charAt(0).toUpperCase() || '?'; };
      initial();
      if (src) { const img = document.createElement('img'); img.alt = ''; img.referrerPolicy = 'no-referrer'; img.addEventListener('error', () => { if (avatar.firstChild === img) initial(); }, {once:true}); img.src = src; avatar.replaceChildren(img); }
    }
    const bg = safeImage(v['pf-input-banner-url'].trim());
    cover.style.backgroundImage = bg ? 'url(' + JSON.stringify(bg) + ')' : '';
    links.replaceChildren(...(window.LVPerfil?.redes(fields.slice(4).map(id => v[id]).filter(Boolean)) || []).map(({red}) => { const chip = document.createElement('span'); chip.textContent = red.l; return chip; }));
    status.textContent = fields.some(id => v[id] !== baseline[id]) ? 'Vista previa con cambios' : 'Vista previa del perfil';
  }
  function syncTabs() {
    const tabs = [...modal.querySelectorAll('.pfx-tabs [data-g]')];
    tabs.forEach(tab => {
      const active = tab.classList.contains('on');
      tab.setAttribute('aria-selected', String(active)); tab.tabIndex = active ? 0 : -1;
      const panel = modal.querySelector('.pfx-grupo[data-g="' + tab.dataset.g + '"]');
      if (panel) { panel.setAttribute('aria-hidden', String(!active)); }
    });
    const style = tabs.some(t => t.dataset.g === 'estilo' && t.classList.contains('on'));
    get('pfx-vista').hidden = !style; get('lve-draft').hidden = style;
  }
  modal.addEventListener('input', e => { if (fields.includes(e.target.id)) draw(); });
  modal.querySelector('.pfx-tabs')?.addEventListener('keydown', e => {
    const tabs = [...modal.querySelectorAll('.pfx-tabs [data-g]')], i = tabs.indexOf(document.activeElement);
    if (i < 0 || !['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
    e.preventDefault(); const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length-1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    tabs[next].click(); tabs[next].focus();
  });
  new MutationObserver(() => {
    const visible = modal.classList.contains('show');
    if (visible && !opened) { opened = true; baseline = values(); draw(); syncTabs(); }
    else if (!visible) opened = false;
  }).observe(modal, {attributes:true, attributeFilter:['class']});
  const tabs = modal.querySelector('.pfx-tabs');
  if (tabs) new MutationObserver(syncTabs).observe(tabs, {subtree:true, attributes:true, attributeFilter:['class']});
  syncTabs();
})();
