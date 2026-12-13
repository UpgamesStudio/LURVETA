// ══════════════════════════════════════════════════
// PORTADA DEL PERFIL (imagen detrás del avatar)
// ══════════════════════════════════════════════════
const PF_BANNER_RE = /^https:\/\/[^\s"'<>`\\]+$/i;
function pfCssUrl(u) { return `url("${String(u).replace(/["\\\n]/g, '')}")`; }
function pfApplyBanner(url) {
  const cover = document.getElementById('pf-cover');
  const prev  = document.getElementById('pf-preview-banner');
  const rm    = document.getElementById('pf-bn-remove-btn');
  const inp   = document.getElementById('pf-input-banner-url');
  const ok = url && PF_BANNER_RE.test(url);
  const shown = ok ? cldOpt(url, CLD_BANNER) : '';
  if (cover) { cover.style.backgroundImage = ok ? pfCssUrl(shown) : ''; cover.classList.toggle('has-banner', !!ok); }
  const amb = document.getElementById('pf-amb'); if (amb) amb.style.backgroundImage = ok ? pfCssUrl(cldOpt(url, 'c_limit,w_480,q_auto,f_auto')) : '';
  if (prev)  { prev.style.backgroundImage  = ok ? pfCssUrl(shown) : ''; prev.classList.toggle('has-banner', !!ok); }
  if (rm) rm.style.display = ok ? '' : 'none';
  if (inp) inp.value = ok ? url : '';
}
function pfPreviewBanner(url) {
  const prev = document.getElementById('pf-preview-banner');
  if (!prev) return;
  const ok = PF_BANNER_RE.test((url || '').trim());
  prev.style.backgroundImage = ok ? pfCssUrl(cldOpt(url.trim(), CLD_BANNER)) : '';
  prev.classList.toggle('has-banner', ok);
}
async function pfSaveBanner(url) {
  url = (url || '').trim();
  if (url && !PF_BANNER_RE.test(url)) { toast('⚠️ La URL debe empezar por https:// y no tener espacios'); return; }
  if (url && ugEsVideoArchivo(url)) { toast('⚠️ La portada debe ser una imagen, no un video'); return; }
  try {
    const res = await fetch(`${PF_API}/usuarios/update-banner`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${LS.get('token')}` },
      body: JSON.stringify({ bannerUrl: url })
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !d.success) { toast('❌ ' + (d.error || 'No se pudo guardar la portada')); return; }
    pfInvalidarPerfil();
    pfApplyBanner(d.banner || '');
    if (!d.banner) { const inp = document.getElementById('pf-input-banner-url'); if (inp) inp.value = ''; }
    toast(d.banner ? '✅ Portada actualizada' : '🗑️ Portada eliminada');
    pfCloseSettings();
  } catch(e) { toast('❌ Error de conexión'); }
}
function pfRemoveBanner() {
  if (!confirm('¿Quitar tu imagen de portada?')) return;
  pfSaveBanner('');
}
async function pfUploadBanner() {
  const btn = document.getElementById('pf-bn-upload-btn');
  const orig = btn ? btn.innerHTML : '';
  try {
    const url = await pfImageUpload({ aspect: 3, transform: CLD_BANNER, folder: 'banners' });
    if (!url) return;                       // el usuario cerró el widget
    if (btn) { btn.innerHTML = '<ion-icon name="sync-outline" style="animation:spin .8s linear infinite"></ion-icon> Guardando...'; btn.disabled = true; }
    await pfSaveBanner(url);
  } catch(e) {
    toast('❌ ' + e.message);
  } finally {
    if (btn) { btn.innerHTML = orig; btn.disabled = false; }
  }
}

// ══════════════════════════════════════════════════
// SUBIR FOTO DE PERFIL / PORTADAS / MINIATURA
// Todo usa el widget universal (mismo que video)
// ══════════════════════════════════════════════════

// Avatar: cambia entre modo URL y modo Subir
function pfSwitchAvatarMode(mode) {
  const urlDiv = document.getElementById('pf-av-mode-url');
  const upDiv  = document.getElementById('pf-av-mode-upload');
  const tUrl   = document.getElementById('pf-av-tab-url');
  const tUp    = document.getElementById('pf-av-tab-upload');
  if(mode === 'url') {
    urlDiv.style.display = ''; upDiv.style.display = 'none';
    tUrl.classList.add('active'); tUp.classList.remove('active');
  } else {
    urlDiv.style.display = 'none'; upDiv.style.display = '';
    tUrl.classList.remove('active'); tUp.classList.add('active');
  }
}

// Avatar: subir foto vía widget y guardar
async function pfUploadAvatar() {
  const btn = document.getElementById('pf-av-upload-btn');
  const orig = btn ? btn.innerHTML : '';
  try {
    const url = await pfImageUpload({ aspect: 1, transform: CLD_AVATAR, folder: 'avatars' });
    if(!url) return;                        // el usuario cerró el widget
    const data = { success: true, url };
    if(btn) { btn.innerHTML = '<ion-icon name="sync-outline" style="animation:spin .8s linear infinite"></ion-icon> Guardando...'; btn.disabled = true; }
    // guardar en backend
    const token = LS.get('token');
    const res = await fetch(`${PF_API}/usuarios/update-avatar`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ nuevaFoto: data.url })
    });
    const guardado = await res.json().catch(() => ({}));
    if(res.ok && guardado.success) {
      toast('✅ Foto de perfil actualizada');
      pfInvalidarPerfil();
      pfMostrarAvatar(guardado.avatar || data.url);
      pfCloseSettings();
    } else toast('❌ Error al guardar avatar');
  } catch(e) {
    toast('❌ ' + e.message);
  } finally {
    if(btn) { btn.innerHTML = orig; btn.disabled = false; }
  }
}

// Portadas (slots 0-3): subir imagen o video
async function pfOpenCoverWidget(slot) {
  const ids = ['pf-addImage','pf-addImage2','pf-addImage3','pf-addImage4'];
  const btn = document.querySelector(`[onclick="pfOpenCoverWidget(${slot})"]`);
  const orig = btn ? btn.innerHTML : '';
  if(btn) { btn.innerHTML = '<ion-icon name="sync-outline" style="animation:spin .8s linear infinite"></ion-icon>'; btn.disabled = true; }
  try {
    const data = await pfWidgetUpload();
    if(data.success) {
      const inp = document.getElementById(ids[slot]);
      if(inp) { inp.value = data.url; inp.dispatchEvent(new Event('input')); }
      toast('✅ Media subida a la nube');
    }
  } catch(e) {
    toast('❌ ' + e.message);
  } finally {
    if(btn) { btn.innerHTML = orig; btn.disabled = false; }
  }
}

// Miniatura de video: subir imagen
async function pfOpenThumbnailWidget() {
  const btn = document.querySelector('[onclick="pfOpenThumbnailWidget()"]');
  const orig = btn ? btn.innerHTML : '';
  if(btn) { btn.innerHTML = '<ion-icon name="sync-outline" style="animation:spin .8s linear infinite"></ion-icon>'; btn.disabled = true; }
  try {
    const data = await pfWidgetUpload();
    if(data.success) {
      const inp = document.getElementById('pf-vid-thumbnail');
      if(inp) { inp.value = data.url; inp.dispatchEvent(new Event('input')); }
      toast('✅ Miniatura subida a la nube');
    }
  } catch(e) {
    toast('❌ ' + e.message);
  } finally {
    if(btn) { btn.innerHTML = orig; btn.disabled = false; }
  }
}

// ── EDITAR PUBLICACIÓN: subir imagen/video directo a la nube (no solo links) ──
async function pfOpenEditCoverWidget(slot) {
  const ids = ['pf-edit-image','pf-edit-image2','pf-edit-image3','pf-edit-image4'];
  const btn = document.querySelector(`[onclick="pfOpenEditCoverWidget(${slot})"]`);
  const orig = btn ? btn.innerHTML : '';
  if(btn) { btn.innerHTML = '<ion-icon name="sync-outline" style="animation:spin .8s linear infinite"></ion-icon>'; btn.disabled = true; }
  try {
    const data = await pfWidgetUpload();
    if(data.success) {
      const inp = document.getElementById(ids[slot]);
      if(inp) { inp.value = data.url; inp.dispatchEvent(new Event('input')); }
      toast('✅ Media subida a la nube');
    }
  } catch(e) {
    toast('❌ ' + e.message);
  } finally {
    if(btn) { btn.innerHTML = orig; btn.disabled = false; }
  }
}

// ── EDITAR VIDEO: subir miniatura directo a la nube ──
async function pfOpenEditVideoThumbWidget() {
  const btn = document.querySelector('[onclick="pfOpenEditVideoThumbWidget()"]');
  const orig = btn ? btn.innerHTML : '';
  if(btn) { btn.innerHTML = '<ion-icon name="sync-outline" style="animation:spin .8s linear infinite"></ion-icon>'; btn.disabled = true; }
  try {
    const data = await pfWidgetUpload();
    if(data.success) {
      const inp = document.getElementById('pf-edit-vid-thumb');
      if(inp) { inp.value = data.url; inp.dispatchEvent(new Event('input')); }
      toast('✅ Miniatura subida a la nube');
    }
  } catch(e) {
    toast('❌ ' + e.message);
  } finally {
    if(btn) { btn.innerHTML = orig; btn.disabled = false; }
  }
}
async function pfSaveBio() {
  const bio = document.getElementById('pf-input-bio').value.trim();
  if(bio.length > 200) { toast('⚠️ Máximo 200 caracteres'); return; }
  try {
    const _bioToken = LS.get('token');
    const res = await fetch(`${PF_API}/usuarios/update-bio`,{
      method:'PUT',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${_bioToken}`},
      body: JSON.stringify({ bio })
    });
    if(res.ok) {
      toast('✅ Bio actualizada');
      pfInvalidarPerfil();
      pfMostrarBio(bio);
      pfCloseSettings();
    } else toast('❌ Error al actualizar bio');
  } catch(e) { toast('❌ Error de conexión'); }
}

// ── Category info modal ──
function pfOpenCatInfo() {
  document.getElementById('pf-catModal').classList.add('show');
  document.body.style.overflow='hidden';
}
function pfCloseCatInfo() {
  document.getElementById('pf-catModal').classList.remove('show');
  document.body.style.overflow='';
}

// ── Tooltips ──
function pfToggleTooltip(id) {
  document.querySelectorAll('.pf-tooltip').forEach(t => { if(t.id!==id) t.classList.remove('active'); });
  document.getElementById(id)?.classList.toggle('active');
}
function pfCloseTooltip(id) {
  document.getElementById(id)?.classList.remove('active');
}

// ── Logout ──
// Borra la sesión de este navegador (la usan «Cerrar sesión» y «No acepto» del banner legal)
function ugCerrarSesionLocal() {
  ['user_admin','token','RefreshToken','user_avatar','user_verified','user_rol',
   'upgames_items_cache','upgames_users_cache'].forEach(k => LS.remove(k));
  // Limpiar los datos de la cuenta en este navegador (se conservan las preferencias del dispositivo)
  try { const keep = ['ug_vid', 'ug_modo', 'ug_mus_off', 'ug_mus_vol', 'ug_mus_ult', 'upgames_terms_v', 'ug_legal_inv'], g = {};
    // Solo se conserva la fecha de campaña vigente, con clave seudonimizada; nunca sesión ni datos financieros.
    const ahora = Date.now();
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (/^lve_campana_v2_[a-f0-9]{64}$/.test(k || '')) {
        const t = Number(localStorage.getItem(k));
        if (t > 0 && t <= ahora && ahora - t < 7 * 864e5) keep.push(k);
      }
    }
    keep.forEach(k => { const v = localStorage.getItem(k); if (v !== null) g[k] = v; }); localStorage.clear(); Object.entries(g).forEach(([k, v]) => localStorage.setItem(k, v)); } catch(_) {}
  // Lo de la cuenta que vive en esta pestaña y en la caché del service worker tampoco pasa a la siguiente sesión
  try { ['ug_gustos_srv', 'ug_mg_ok'].forEach(k => sessionStorage.removeItem(k)); navigator.serviceWorker?.controller?.postMessage({ type: 'LIMPIAR_API' }); } catch(_) {}
}
async function pfLogout() {
  const ok = await customConfirm({
    icon: '👋',
    title: '¿Cerrar sesión?',
    msg: 'Tu sesión local se eliminará. Podrás volver a iniciar sesión en cualquier momento.',
    okText: 'Cerrar sesión',
    okDanger: true
  });
  if(!ok) return;
  // Sesión de cookie (Shield H01): primero se revoca en el servidor; si no se puede, no se finge el cierre
  if (window.UG_SESION && !(await window.UG_SESION.cerrar(API_URL, LS.get('token')))) { toast('No se pudo cerrar la sesión en el servidor. Reintenta.'); return; }
  ugCerrarSesionLocal();
  toast('👋 Sesión cerrada');
  // replace() elimina biblioteca.html del historial — el botón "atrás" no puede regresar
  setTimeout(()=>{ location.replace('../login.html'); }, 800);
}
// Shield: revoca en el servidor todas las sesiones de la cuenta (otros navegadores, apps y un token robado)
async function pfLogoutTodos() {
  const ok = await customConfirm({ icon: '🔒', title: '¿Cerrar sesión en todos los dispositivos?', msg: 'Se cerrará tu sesión aquí y en cualquier otro navegador o app. Tendrás que volver a entrar.', okText: 'Cerrar en todos', okDanger: true });
  if(!ok) return;
  try {
    const r = await fetch(`${API_URL}/auth/logout-all`, { method: 'POST', headers: { 'Authorization': `Bearer ${LS.get('token')}` } });
    if (!r.ok) throw new Error();
  } catch(_) { toast('No se pudo cerrar la sesión en el servidor. Reintenta.'); return; }
  ugCerrarSesionLocal();
  toast('🔒 Sesión cerrada en todos los dispositivos');
  setTimeout(()=>{ location.replace('../login.html'); }, 800);
}

// Close modals on overlay click
['pf-settingsModal','pf-editModal','pf-catModal'].forEach(id => {
  document.getElementById(id)?.addEventListener('click', function(e) {
    if(e.target===this) {
      this.classList.remove('show');
      document.body.style.overflow='';
    }
  });
});
// Escape closes pf modals
document.addEventListener('keydown', e => {
  if(e.key==='Escape') {
    pfCloseSettings(); pfCloseEditModal(); pfCloseCatInfo();
    document.querySelectorAll('.pf-tooltip').forEach(t=>t.classList.remove('active'));
  }
});

