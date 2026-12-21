/* ═══════════════════════════════════════════════════════════════
   Publicar · «Alojar en Lurveta» (paso 3 del asistente de Publicar)
   El archivo va DIRECTO del navegador al almacenamiento de Lurveta, por partes, con URLs firmadas de pocos minutos
   (mismas rutas que el panel Business: /business/ws/:ws/archivos → modulos/archivos.js). El servidor decide espacio,
   cuota, tamaño de parte y cuándo está completo; después el antivirus lo analiza. Al publicar solo se envía su id
   (items/add → archivoId) y el servidor comprueba que el archivo es de tu espacio y aún no tiene publicación.
   Un fallo de subida nunca se presenta como archivo listo. Los textos del usuario se pintan con textContent.
   API: window.UGArchivoPub = { modo(), archivoId(), pendiente(), mensaje(), reiniciar() }
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const PARALELO = 3, INTENTOS = 5, LOTE_URLS = 6, VIGILAR_MS = 4000, VIGILAR_MAX = 45;
  const COMPRIMIDO = /\.(zip|rar|7z|tar|gz|tgz|bz2|xz)$/i;
  const $ = id => document.getElementById(id);
  // Solo alojamiento: ya no hay «Enlace externo»; modo queda fijo en 'lurveta' (la API se mantiene por compatibilidad)
  let modo = 'lurveta', t = null, gen = 0, vigia = null;

  function tamano(b) {
    if (b < 1e3) return `${b} B`;
    const u = ['KB', 'MB', 'GB', 'TB']; let i = -1, v = b;
    do { v /= 1e3; i++; } while (v >= 1e3 && i < u.length - 1);
    return `${String(+v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)).replace('.', ',')} ${u[i]}`;
  }
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const idem = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, x => x.toString(16).padStart(2, '0')).join(''); };
  const LB = () => window.LurvetaBusiness;
  const mensaje = r => r.status === 401 ? 'Tu sesión expiró: vuelve a iniciar sesión.' : (r.d && r.d.error) || 'No se pudo completar. Inténtalo de nuevo.';

  async function llamar(ruta, opts) {
    const L = LB();
    if (!L) throw Object.assign(new Error('No se pudo conectar con tu espacio de Lurveta. Recarga la página.'), { fin: true });
    const r = await L.api(ruta, opts);
    if (r.obsoleta) throw Object.assign(new Error('La sesión cambió. La subida se detuvo.'), { fin: true });
    if (!r.ok) throw Object.assign(new Error(mensaje(r)), { r, fin: r.status >= 400 && r.status < 500 && r.status !== 429 });
    return r.d;
  }

  // ── Pintado ──
  function pintar() {
    const caja = $('pf-arc'); if (!caja) return;
    const elegir = $('pf-arc-elegir');
    caja.hidden = !t;
    if (elegir) {
      elegir.hidden = !!t && t.estado !== 'error';
      elegir.lastChild.textContent = t && t.estado === 'error' ? 'Elegir otro archivo' : 'Elegir archivo';
    }
    if (!t) return;
    $('pf-arc-nombre').textContent = t.nombre;
    $('pf-arc-tam').textContent = tamano(t.bytes);
    const pct = t.estado === 'subiendo' ? Math.floor(100 * enviados() / Math.max(1, t.bytes)) : ['cerrando', 'analisis', 'listo'].includes(t.estado) ? 100 : 0;
    const barra = caja.querySelector('.pf-arc-barra');
    barra.setAttribute('aria-valuenow', String(pct));
    $('pf-arc-relleno').style.width = pct + '%';
    const textos = {
      preparando: 'Preparando la subida…',
      subiendo: t.sinRed ? 'Sin conexión: la subida sigue cuando vuelva la red.' : `Subiendo… ${pct} %`,
      cerrando: 'Comprobando que llegó completo…',
      analisis: 'Subido. El antivirus lo está analizando: puedes publicar ya y «Descargar» se activa cuando termine.',
      listo: 'Listo: el antivirus no detectó nada. «Descargar» lo entregará desde Lurveta.',
      error: t.error || 'No se pudo subir el archivo.',
    };
    const estado = $('pf-arc-estado');
    estado.textContent = textos[t.estado] || '';
    caja.dataset.estado = t.estado;
    const quitar = $('pf-arc-quitar');
    quitar.textContent = ['preparando', 'subiendo', 'cerrando'].includes(t.estado) ? 'Cancelar' : 'Quitar';
  }
  function enviados() { let s = 0; for (const n of t.hechas) s += t.tam(n); for (const v of t.curso.values()) s += v; return Math.min(s, t.bytes); }

  function elegirModo(m) {
    modo = 'lurveta';
    document.querySelectorAll('.v3-aloj [role="radio"]').forEach(b => {
      const on = b.dataset.aloj === modo;
      b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1;
    });
    const panel = $('v3-aloj-lurveta'); if (panel) panel.hidden = modo !== 'lurveta';
    const grupo = $('pf-link-grupo'); if (grupo) grupo.hidden = modo === 'lurveta';
    if (typeof window.pfUpdatePreview === 'function') window.pfUpdatePreview();
  }

  // ── Subida ──
  function fallo(texto) { if (!t) return; t.estado = 'error'; t.error = texto; for (const x of t.xhrs) x.abort(); pintar(); }

  function ponerParte(n, url) {
    return new Promise((ok, no) => {
      const x = new XMLHttpRequest(), ini = (n - 1) * t.parteBytes, yo = t;
      yo.xhrs.add(x);
      x.open('PUT', url);
      x.upload.onprogress = e => { yo.curso.set(n, e.loaded); if (yo === t) pintar(); };
      const fin = fn => () => { yo.xhrs.delete(x); yo.curso.delete(n); fn(); };
      x.onload = fin(() => x.status >= 200 && x.status < 300 ? ok() : no(Object.assign(new Error('El almacenamiento rechazó una parte del archivo.'), { status: x.status })));
      x.onerror = fin(() => no(Object.assign(new Error('Se cortó la conexión.'), { status: 0 })));
      x.onabort = fin(() => no(Object.assign(new Error('detenida'), { detenida: true })));
      x.send(yo.archivo.slice(ini, ini + yo.tam(n)));
    });
  }

  async function urlDe(n) {
    const c = t.urls.get(n);
    if (c && c.hasta > Date.now()) { t.urls.delete(n); return c.url; }
    const d = await llamar(`${t.base}/${t.id}/partes`, { method: 'POST', body: { partes: [n, ...t.cola.slice(0, LOTE_URLS - 1)] } });
    const hasta = Date.now() + Math.max(15, d.ttl - 30) * 1000;
    for (const u of d.urls) t.urls.set(u.n, { url: u.url, hasta });
    const mia = t.urls.get(n); t.urls.delete(n);
    return mia.url;
  }

  async function subirParte(n, mi) {
    for (let i = 1; ; i++) {
      if (mi !== gen || t.estado !== 'subiendo') return;
      try { await ponerParte(n, await urlDe(n)); t.hechas.add(n); pintar(); return; }
      catch (e) {
        if (e.detenida || mi !== gen) return;
        if (e.fin || i >= INTENTOS) throw e;
        if (e.status === 403) t.urls.delete(n);   // la firma caducó: se pide otra
        if (navigator.onLine === false) { t.sinRed = true; pintar(); await new Promise(r => window.addEventListener('online', r, { once: true })); t.sinRed = false; pintar(); }
        else await espera(Math.min(8000, 500 * 2 ** i));
      }
    }
  }

  async function subir(archivo) {
    detener();
    const mi = ++gen;
    t = { nombre: archivo.name, bytes: archivo.size, archivo, estado: 'preparando', error: '', hechas: new Set(), curso: new Map(), xhrs: new Set(), urls: new Map(), cola: [], sinRed: false, id: null };
    pintar();
    try {
      if (!archivo.size) throw Object.assign(new Error('El archivo está vacío.'), { fin: true });
      const L = LB();
      let ws = L && L.estado() && L.estado().workspace;
      if (!ws && L) { await L.releer(); ws = L.estado() && L.estado().workspace; }
      // Sin espacio propio (o en pausa): se crea o se reactiva solo, con su cuota gratis. No cambia a la experiencia Business.
      if ((!ws || ws.estado === 'desactivado') && L) { await llamar('/business/me/almacenamiento', { method: 'POST', body: {} }); await L.releer(); ws = L.estado() && L.estado().workspace; }
      if (mi !== gen) return;
      if (!ws || !ws.id) throw Object.assign(new Error('No se pudo preparar tu espacio de archivos. Recarga la página e inténtalo de nuevo.'), { fin: true });
      t.base = `/business/ws/${encodeURIComponent(ws.id)}/archivos`;
      const info = await llamar(t.base);
      if (mi !== gen) return;
      const al = info.almacenamiento || {};
      if (!al.subidas) throw Object.assign(new Error(al.motivo || 'La subida de archivos no está disponible en este momento. Inténtalo de nuevo en unos minutos.'), { fin: true });
      if (al.maxArchivoBytes && archivo.size > al.maxArchivoBytes) throw Object.assign(new Error(`El archivo supera el máximo por archivo (${tamano(al.maxArchivoBytes)}).`), { fin: true });
      if (al.limiteBytes && (al.usadoBytes || 0) + archivo.size > al.limiteBytes)
        throw Object.assign(new Error(`No queda espacio suficiente: usas ${tamano(al.usadoBytes || 0)} de ${tamano(al.limiteBytes)}. Libera espacio en tus archivos o amplía tu plan.`), { fin: true });
      const d = await llamar(t.base, { method: 'POST', body: { nombre: archivo.name, bytes: archivo.size, tipo: archivo.type || '', idem: idem() } });
      if (mi !== gen) { llamar(`${t.base}/${d.archivo.id}/cancelar`, { method: 'POST' }).catch(() => {}); return; }
      const a = d.archivo;
      Object.assign(t, { id: a.id, partes: a.partes, parteBytes: a.parteBytes, estado: 'subiendo', tam: n => n < a.partes ? a.parteBytes : a.bytes - a.parteBytes * (a.partes - 1) });
      window.addEventListener('beforeunload', antesDeSalir);
      pintar();
      for (let vuelta = 0; vuelta < 3; vuelta++) {
        t.cola = []; for (let n = 1; n <= t.partes; n++) if (!t.hechas.has(n)) t.cola.push(n);
        const obrero = async () => { for (let n; mi === gen && t.estado === 'subiendo' && (n = t.cola.shift()) !== undefined;) await subirParte(n, mi); };
        await Promise.all(Array.from({ length: Math.min(PARALELO, t.cola.length) }, obrero));
        if (mi !== gen) return;
        t.estado = 'cerrando'; pintar();
        try { await llamar(`${t.base}/${t.id}/completar`, { method: 'POST' }); break; }
        catch (e) {
          // El servidor cuenta lo que realmente llegó: si falta alguna parte, se vuelve a subir solo esa
          const faltan = e.r && e.r.d && e.r.d.code === 'INCOMPLETA' && e.r.d.faltan;
          if (!faltan || vuelta === 2) throw e;
          for (const n of faltan) t.hechas.delete(n);
          t.estado = 'subiendo';
        }
      }
      if (mi !== gen) return;
      window.removeEventListener('beforeunload', antesDeSalir);
      t.estado = 'analisis'; pintar();
      vigilar(mi);
    } catch (e) {
      window.removeEventListener('beforeunload', antesDeSalir);
      if (mi !== gen) return;
      if (t.id && t.estado !== 'analisis') llamar(`${t.base}/${t.id}/cancelar`, { method: 'POST' }).catch(() => {});   // si falla, el servidor la expira sola
      fallo(e.message || 'No se pudo subir el archivo.');
    }
  }

  /** Mientras la página está abierta, consulta si el antivirus terminó (solo informa: publicar no depende de esto). */
  function vigilar(mi) {
    let n = 0;
    clearTimeout(vigia);
    const paso = async () => {
      if (mi !== gen || !t || t.estado !== 'analisis' || ++n > VIGILAR_MAX) return;
      try {
        const d = await llamar(`${t.base}/${t.id}`);
        if (mi !== gen || !t) return;
        const e = d.archivo && d.archivo.estado;
        if (e === 'aprobado') { t.estado = 'listo'; pintar(); return; }
        if (e === 'rechazado' || e === 'eliminado' || e === 'expirado') {
          const motivo = d.archivo.motivo ? ` (${d.archivo.motivo})` : '';
          t.id = null; return fallo(`El antivirus rechazó el archivo${motivo}. No se publicará; si es un comprimido con contraseña, súbelo sin contraseña.`);
        }
      } catch (_) { /* sin red o error puntual: se vuelve a intentar */ }
      vigia = setTimeout(paso, VIGILAR_MS);
    };
    vigia = setTimeout(paso, VIGILAR_MS);
  }

  const antesDeSalir = e => { e.preventDefault(); e.returnValue = ''; };

  /** Detiene la subida en curso (sin publicar nada). Lo ya subido y sin publicar se puede borrar desde el panel Business. */
  function detener() {
    clearTimeout(vigia);
    window.removeEventListener('beforeunload', antesDeSalir);
    if (t) {
      for (const x of t.xhrs) x.abort();
      if (t.id && ['preparando', 'subiendo', 'cerrando'].includes(t.estado)) llamar(`${t.base}/${t.id}/cancelar`, { method: 'POST' }).catch(() => {});
    }
    gen++; t = null;
  }

  function reiniciar() { detener(); const i = $('pf-arc-input'); if (i) i.value = ''; elegirModo('lurveta'); pintar(); }

  window.UGArchivoPub = {
    modo: () => modo,
    /** id del archivo listo para publicar (subido y en análisis o disponible), o null */
    archivoId: () => (modo === 'lurveta' && t && ['analisis', 'listo'].includes(t.estado) && t.id) || null,
    pendiente: () => modo === 'lurveta' && !!t && ['preparando', 'subiendo', 'cerrando'].includes(t.estado),
    /** Qué falta para seguir con el archivo alojado (texto para el aviso), o '' si está listo */
    mensaje() {
      if (modo !== 'lurveta') return '';
      if (!t) return '📦 Elige el archivo para subirlo a Lurveta';
      if (t.estado === 'error') return '⚠️ ' + (t.error || 'La subida falló. Elige el archivo de nuevo.');
      if (!['analisis', 'listo'].includes(t.estado)) return '⏳ Espera a que termine la subida del archivo';
      return '';
    },
    reiniciar,
  };

  function iniciar() {
    const grupo = document.querySelector('.v3-aloj'); if (!grupo) return;
    grupo.addEventListener('click', e => { const b = e.target.closest('[role="radio"]'); if (b) elegirModo(b.dataset.aloj); });
    grupo.addEventListener('keydown', e => {
      if (!/^Arrow(Up|Down|Left|Right)$/.test(e.key)) return;
      e.preventDefault();
      const r = [...grupo.querySelectorAll('[role="radio"]')], i = r.indexOf(e.target.closest('[role="radio"]'));
      const sig = r[(i + (/Down|Right/.test(e.key) ? 1 : r.length - 1)) % r.length];
      elegirModo(sig.dataset.aloj); sig.focus();
    });
    const input = $('pf-arc-input');
    $('pf-arc-elegir')?.addEventListener('click', () => input && input.click());
    input?.addEventListener('change', () => {
      const f = input.files && input.files[0]; if (!f) return;
      const nota = $('pf-arc-nota');
      if (nota) nota.textContent = COMPRIMIDO.test(f.name) ? 'Si este comprimido tiene contraseña, el antivirus lo rechazará: súbelo sin contraseña.' : 'El antivirus lo analiza en cuanto termine de subir.';
      subir(f);
    });
    $('pf-arc-quitar')?.addEventListener('click', () => { detener(); if (input) input.value = ''; pintar(); });
    elegirModo('lurveta');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
