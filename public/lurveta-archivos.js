/* ═══════════════════════════════════════════════════════════════
   Lurveta Business · Archivos alojados (vista «Archivos» del panel)
   Se carga solo al abrir esa vista (lurveta-business-panel.js): el resto del panel y el catálogo no lo descargan.
   Servidor: /business/ws/:ws/archivos (rutas/business.js → modulos/archivos.js).

   Subida: el archivo va DIRECTO del navegador al almacenamiento, por partes, con URLs firmadas de pocos minutos que
   se piden de nuevo cada vez (nunca se guardan). El servidor decide cuota, tamaño de parte y cuándo está completo.
   Se puede pausar, reanudar (también tras recargar, eligiendo de nuevo el mismo archivo) y cancelar. Sin red espera
   a que vuelva. Un fallo de subida nunca se presenta como archivo publicado.
   Los textos del usuario se pintan con textContent.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const PARALELO = 3, INTENTOS = 5, LOTE_URLS = 6;
  const ESTADOS = { subiendo: 'Subida sin terminar', cuarentena: 'En análisis', aprobado: 'Disponible', rechazado: 'Rechazado', eliminando: 'Eliminando…' };
  const tareas = new Map();   // id de archivo → subida en curso de esta pestaña (sobrevive a cambiar de vista)
  let k = null, base = '', lista = null, alm = null, pubs = null, siguiente = null, filtro = '', repintar = () => {};

  /** 1 GB = 1.000.000.000 bytes, igual que la cuota del plan. */
  function tamano(b) {
    if (b < 1e3) return `${b} B`;
    const u = ['KB', 'MB', 'GB', 'TB']; let i = -1, v = b;
    do { v /= 1e3; i++; } while (v >= 1e3 && i < u.length - 1);
    return `${String(+v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)).replace('.', ',')} ${u[i]}`;
  }
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const enLinea = () => navigator.onLine !== false ? Promise.resolve() : new Promise(r => window.addEventListener('online', r, { once: true }));
  const idem = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, x => x.toString(16).padStart(2, '0')).join(''); };

  /** Petición al servidor fuera del ciclo de vistas del panel: una subida sigue aunque cambies de pestaña. */
  async function llamar(t, ruta, opts) {
    const r = await k.LB().api(t.base + ruta, opts);
    if (r.obsoleta) throw Object.assign(new Error('La sesión cambió. La subida se detuvo.'), { fin: true });
    if (!r.ok) throw Object.assign(new Error(k.LB().mensaje(r)), { r, fin: r.status >= 400 && r.status < 500 && r.status !== 429 });
    return r.d;
  }

  // ── Motor de subida ──
  function avisar(t) { if (t.pintar) t.pintar(); }
  const enviados = t => { let s = 0; for (const n of t.hechas) s += t.tam(n); for (const v of t.curso.values()) s += v; return Math.min(s, t.bytes); };

  function ponerParte(t, n, url) {
    return new Promise((ok, no) => {
      const x = new XMLHttpRequest(), ini = (n - 1) * t.parteBytes;
      t.xhrs.add(x);
      x.open('PUT', url);
      x.upload.onprogress = e => { t.curso.set(n, e.loaded); avisar(t); };
      const fin = fn => () => { t.xhrs.delete(x); t.curso.delete(n); fn(); };
      x.onload = fin(() => x.status >= 200 && x.status < 300 ? ok() : no(Object.assign(new Error('El almacenamiento rechazó una parte del archivo.'), { status: x.status })));
      x.onerror = fin(() => no(Object.assign(new Error('Se cortó la conexión.'), { status: 0 })));
      x.onabort = fin(() => no(Object.assign(new Error('detenida'), { detenida: true })));
      x.send(t.archivo.slice(ini, ini + t.tam(n)));
    });
  }

  /** URL firmada de una parte. Se piden por lotes pequeños y se descartan al usarse o al acercarse su caducidad. */
  async function urlDe(t, n) {
    const c = t.urls.get(n);
    if (c && c.hasta > Date.now()) { t.urls.delete(n); return c.url; }
    const pedir = [n, ...t.cola.slice(0, LOTE_URLS - 1)];
    const d = await llamar(t, `/${t.id}/partes`, { method: 'POST', body: { partes: pedir } });
    const hasta = Date.now() + Math.max(15, d.ttl - 30) * 1000;
    for (const u of d.urls) t.urls.set(u.n, { url: u.url, hasta });
    const mia = t.urls.get(n); t.urls.delete(n);
    return mia.url;
  }

  async function subirParte(t, n) {
    for (let i = 1; ; i++) {
      if (t.estado !== 'subiendo') return;
      try { await ponerParte(t, n, await urlDe(t, n)); t.hechas.add(n); avisar(t); return; }
      catch (e) {
        if (e.detenida || e.fin || t.estado !== 'subiendo') { if (e.fin) throw e; return; }
        if (i >= INTENTOS) throw e;
        if (e.status === 403) t.urls.delete(n);   // la firma caducó: se pide otra
        if (navigator.onLine === false) { t.sinRed = true; avisar(t); await enLinea(); t.sinRed = false; avisar(t); }
        else await espera(Math.min(8000, 500 * 2 ** i));
      }
    }
  }

  async function correr(t) {
    t.estado = 'subiendo'; t.error = ''; avisar(t);
    try {
      for (let vuelta = 0; vuelta < 3; vuelta++) {
        t.cola = []; for (let n = 1; n <= t.partes; n++) if (!t.hechas.has(n)) t.cola.push(n);
        const obrero = async () => { for (let n; t.estado === 'subiendo' && (n = t.cola.shift()) !== undefined;) await subirParte(t, n); };
        await Promise.all(Array.from({ length: Math.min(PARALELO, t.cola.length) }, obrero));
        if (t.estado !== 'subiendo') return;
        t.estado = 'cerrando'; avisar(t);
        try { await llamar(t, `/${t.id}/completar`, { method: 'POST' }); t.estado = 'hecha'; break; }
        catch (e) {
          // El servidor cuenta lo que realmente llegó: si falta alguna parte, se vuelve a subir solo esa
          const faltan = e.r && e.r.d && e.r.d.code === 'INCOMPLETA' && e.r.d.faltan;
          if (!faltan || vuelta === 2) throw e;
          for (const n of faltan) t.hechas.delete(n);
          t.estado = 'subiendo';
        }
      }
      tareas.delete(t.id); guardia();
      await recargar();
    } catch (e) {
      if (t.estado === 'cancelada') return;
      for (const x of t.xhrs) x.abort();
      t.estado = 'error'; t.error = e.message; t.fatal = !!e.fin;
      if (t.fatal) { tareas.delete(t.id); guardia(); await recargar().catch(() => {}); if (alerta) alerta(`«${t.nombre}»: ${e.message}`); }
      else avisar(t);
    }
  }

  function pausar(t) { if (t.estado !== 'subiendo') return; t.estado = 'pausada'; for (const x of t.xhrs) x.abort(); avisar(t); }
  async function reanudar(t) {
    if (!['pausada', 'error'].includes(t.estado)) return;
    t.estado = 'subiendo'; t.error = ''; avisar(t);
    try { const d = await llamar(t, `/${t.id}`); t.hechas = new Set(d.recibidas); }   // lo que el servidor ya tiene manda
    catch (e) { t.estado = 'error'; t.error = e.message; return avisar(t); }
    correr(t);
  }
  async function cancelar(t) {
    t.estado = 'cancelada'; for (const x of t.xhrs) x.abort();
    tareas.delete(t.id); guardia();
    await llamar(t, `/${t.id}/cancelar`, { method: 'POST' }).catch(() => {});   // si falla, el servidor la expira sola
    await recargar();
  }

  function tarea(a, archivo, hechas) {
    const t = {
      id: a.id, nombre: a.nombre, bytes: a.bytes, partes: a.partes, parteBytes: a.parteBytes, archivo, base, estado: 'subiendo', error: '', sinRed: false,
      hechas: new Set(hechas || []), curso: new Map(), xhrs: new Set(), urls: new Map(), cola: [], pintar: null,
      tam: n => n < a.partes ? a.parteBytes : a.bytes - a.parteBytes * (a.partes - 1),
    };
    tareas.set(t.id, t); guardia();
    return t;
  }

  // Cerrar la pestaña con una subida a medias la interrumpe: el navegador pregunta antes
  const antesDeSalir = e => { e.preventDefault(); e.returnValue = ''; };
  function guardia() {
    const activa = [...tareas.values()].some(t => ['subiendo', 'cerrando', 'pausada'].includes(t.estado));
    window[activa ? 'addEventListener' : 'removeEventListener']('beforeunload', antesDeSalir);
  }

  // ── Vista ──
  let alerta = null;
  async function recargar() {
    if (!k || base !== k.W('/archivos')) return;   // se cambió de espacio: esa vista ya no está
    const d = await k.pedir(k.W(`/archivos${filtro ? '?estado=' + filtro : ''}`));
    lista = d.archivos; alm = d.almacenamiento; siguiente = d.siguiente;
    repintar();
  }

  function progreso(t) {
    const h = k.h;
    const barra = h('span'), caja = h('div', { class: 'lvp-uso-barra', role: 'progressbar', 'aria-label': `Subida de ${t.nombre}`, 'aria-valuemin': '0', 'aria-valuemax': '100' }, barra);
    const texto = h('small', { 'aria-live': 'off' }), estado = h('small', { class: 'lvp-arc-estado', role: 'status' });
    const acc = h('div', { class: 'lvp-acc' });
    let ultimo = '', cuadro = 0;
    const pinta = () => {
        cuadro = 0;
        const p = t.estado === 'cerrando' || t.estado === 'hecha' ? 100 : Math.floor(enviados(t) / t.bytes * 100);
        barra.style.setProperty('--p', p + '%'); caja.setAttribute('aria-valuenow', String(p));
        texto.textContent = `${tamano(enviados(t))} de ${tamano(t.bytes)} · ${p} %`;
        const e = t.sinRed ? 'Sin conexión. Seguirá sola cuando vuelva la red.' : t.estado === 'subiendo' ? 'Subiendo…' : t.estado === 'pausada' ? 'En pausa.'
          : t.estado === 'cerrando' ? 'Comprobando el archivo…' : t.estado === 'error' ? `No se pudo continuar: ${t.error}` : '';
        if (e !== ultimo) {   // el lector de pantalla solo oye los cambios de estado, no cada porcentaje
          ultimo = e; estado.textContent = e; estado.classList.toggle('lvp-arc-mal', t.estado === 'error');
          acc.replaceChildren(...[
            t.estado === 'subiendo' && h('button', { type: 'button', class: 'lvp-btn lvp-chico', onclick: () => pausar(t) }, 'Pausar'),
            t.estado === 'pausada' && h('button', { type: 'button', class: 'lvp-btn lvp-chico lvp-pri', onclick: () => reanudar(t) }, 'Reanudar'),
            t.estado === 'error' && h('button', { type: 'button', class: 'lvp-btn lvp-chico lvp-pri', onclick: () => reanudar(t) }, 'Reintentar'),
            t.estado !== 'cerrando' && h('button', { type: 'button', class: 'lvp-btn lvp-chico', onclick: () => { if (window.confirm(`¿Cancelar la subida de «${t.nombre}»? Lo subido se descarta.`)) cancelar(t); } }, 'Cancelar subida'),
          ].filter(Boolean));
        }
    };
    t.pintar = () => { if (!cuadro) cuadro = requestAnimationFrame(pinta); };
    pinta();   // la primera vez sin esperar al siguiente cuadro: al volver a la vista el estado ya está escrito
    return h('div', { class: 'lvp-arc-prog' }, caja, texto, estado, acc);
  }

  /** Subida que quedó a medias en otra sesión o tras recargar: hace falta volver a elegir el mismo archivo. */
  function retomar(a) {
    const h = k.h, entrada = h('input', { type: 'file', hidden: true });
    const nota = h('small', { class: 'lvp-arc-estado', role: 'status' }, `Quedó a medias. Puedes retomarla hasta el ${k.fechaHora(a.expira)} eligiendo el mismo archivo.`);
    entrada.addEventListener('change', async () => {
      const f = entrada.files[0]; entrada.value = '';
      if (!f) return;
      if (f.size !== a.bytes) { nota.textContent = `Ese archivo pesa ${tamano(f.size)} y la subida es de ${tamano(a.bytes)}: no es el mismo.`; nota.classList.add('lvp-arc-mal'); return; }
      try { const d = await k.pedir(k.W(`/archivos/${a.id}`)); correr(tarea(a, f, d.recibidas)); repintar(); }
      catch (e) { nota.textContent = e.message; nota.classList.add('lvp-arc-mal'); }
    });
    return h('div', { class: 'lvp-arc-prog' }, nota, entrada, h('div', { class: 'lvp-acc' },
      h('button', { type: 'button', class: 'lvp-btn lvp-chico lvp-pri', onclick: () => entrada.click() }, 'Retomar subida'),
      k.accion('Cancelar subida', async () => { await k.pedir(k.W(`/archivos/${a.id}/cancelar`), { method: 'POST' }); await recargar(); }, { clase: 'lvp-btn lvp-chico', confirmar: `¿Cancelar la subida de «${a.nombre}»? Lo subido se descarta.` })));
  }

  function fila(a) {
    const h = k.h, t = tareas.get(a.id), pub = a.juegoId && pubs && pubs.find(p => p.id === a.juegoId);
    const sube = k.escribe('archivos.subir');
    const chip = h('span', { class: 'lvp-chip' + (a.estado === 'aprobado' ? ' lvp-ok' : a.estado === 'cuarentena' ? ' lvp-pronto' : '') }, ESTADOS[a.estado] || a.estado);
    const detalle = a.estado === 'cuarentena' ? 'El antivirus lo está analizando (suele tardar unos minutos; recarga para ver el resultado). Mientras tanto nadie puede descargarlo. Si detecta algo o no puede analizarlo, se rechaza y se borra.'
      : a.estado === 'rechazado' ? `Motivo: ${a.motivo || 'no indicado'}. No se entrega; puedes eliminarlo y subir una versión corregida.`
      : a.estado === 'aprobado' ? (a.vigente ? 'Es el archivo que entrega «Descargar» en su publicación.' : a.juegoId ? 'Versión anterior: ya no es la que se entrega.' : 'Asígnalo a una publicación para que se pueda descargar.') + ` ${a.revision.alcance}`
      : '';
    let asignar = null;
    if (sube && pubs && ['cuarentena', 'aprobado'].includes(a.estado)) {
      const s = h('select', { 'aria-label': `Publicación de ${a.nombre}` }, h('option', { value: '' }, 'Sin publicación'),
        pubs.filter(p => p.status !== 'rechazado' || p.id === a.juegoId).map(p => h('option', { value: p.id, selected: p.id === a.juegoId }, p.title || 'Sin título')));
      const hacer = k.accion(a.estado === 'aprobado' && a.juegoId && !a.vigente ? 'Volver a entregar esta versión' : 'Guardar', async () => { await k.pedir(k.W(`/archivos/${a.id}`), { method: 'PATCH', body: { juegoId: s.value || null } }); await recargar(); }, { clase: 'lvp-btn lvp-chico' });
      asignar = h('div', { class: 'lvp-arc-asignar' }, s, hacer);
    }
    return h('li', { class: 'lvp-arc' },
      h('div', { class: 'lvp-item-txt' },
        h('b', null, a.nombre),
        h('small', null, `${tamano(a.bytes)} · ${pub ? `«${pub.title}» · versión ${a.version}` : a.juegoId ? `versión ${a.version}` : 'sin publicación'} · ${k.fechaHora(a.creado)}`),
        detalle && h('small', null, detalle)),
      chip,
      a.estado === 'subiendo' ? (t ? progreso(t) : sube ? retomar(a) : h('small', { class: 'lvp-arc-estado' }, 'Subida en curso desde otro dispositivo.')) : null,
      asignar,
      k.escribe('archivos.eliminar') && ['cuarentena', 'aprobado', 'rechazado'].includes(a.estado) && h('div', { class: 'lvp-acc' },
        k.accion('Eliminar', async () => { await k.pedir(k.W(`/archivos/${a.id}`), { method: 'DELETE' }); await recargar(); },
          { clase: 'lvp-btn lvp-chico lvp-peligro', confirmar: `¿Eliminar «${a.nombre}»?${a.vigente ? ' Su publicación dejará de poder descargarse hasta que subas otro archivo.' : ''} No se puede deshacer.` })));
  }

  // Aviso previo (decisión del propietario): el antivirus rechaza lo cifrado o con contraseña porque no puede analizarlo
  const SIN_CLAVE = 'No se admiten archivos con contraseña ni cifrados (ZIP, RAR, 7z, PDF u otros): el antivirus no puede analizarlos y se rechazan.';
  const COMPRIMIDO = /\.(zip|rar|7z|apk|jar|pdf|docx?|xlsx?|pptx?)$/i;
  function formulario() {
    const h = k.h;
    const entrada = h('input', { type: 'file', name: 'archivo', required: true });
    const pub = h('select', { name: 'juegoId' }, h('option', { value: '' }, 'Decidir después'), (pubs || []).filter(p => p.status !== 'rechazado').map(p => h('option', { value: p.id }, p.title || 'Sin título')));
    const nota = h('p', { class: 'lvp-tenue', role: 'status' });
    const boton = h('button', { type: 'submit', class: 'lvp-btn lvp-pri' }, 'Subir archivo');
    const libre = alm.limiteBytes - alm.usadoBytes;
    const revisar = () => {
      const f = entrada.files[0]; nota.classList.remove('lvp-arc-mal'); boton.disabled = false;
      if (!f) return void (nota.textContent = '');
      const mal = !f.size ? 'El archivo está vacío.' : f.size > alm.maxArchivoBytes ? `Pesa ${tamano(f.size)} y el máximo por archivo es ${tamano(alm.maxArchivoBytes)}. Divídelo en partes (Parte 1, Parte 2…) y súbelas por separado.`
        : f.size > libre ? `Pesa ${tamano(f.size)} y te quedan ${tamano(Math.max(0, libre))}. Elimina archivos que no uses o revisa tu plan.` : '';
      nota.textContent = mal || `${tamano(f.size)}. Se sube por partes; puedes pausar y continuar.${COMPRIMIDO.test(f.name) ? ' Si este archivo tiene contraseña, se rechazará: súbelo sin contraseña.' : ''}`;
      nota.classList.toggle('lvp-arc-mal', !!mal); boton.disabled = !!mal;
    };
    entrada.addEventListener('change', revisar);
    const form = h('form', { class: 'lvp-form', onsubmit: async ev => {
      ev.preventDefault();
      const f = entrada.files[0]; if (!f || boton.disabled) return;
      boton.disabled = true; nota.classList.remove('lvp-arc-mal'); nota.textContent = 'Preparando la subida…';
      try {
        const d = await k.pedir(k.W('/archivos'), { method: 'POST', body: { nombre: f.name, bytes: f.size, tipo: f.type || undefined, juegoId: pub.value || undefined, idem: idem() } });
        correr(tarea(d.archivo, f));
        await recargar();
      } catch (e) { nota.textContent = e.message; nota.classList.add('lvp-arc-mal'); boton.disabled = false; }
    } },
      h('label', null, 'Archivo', entrada),
      pubs && h('label', null, h('span', null, 'Publicación ', h('span', { class: 'lvp-tenue' }, '(opcional)')), pub),
      nota, h('div', { class: 'lvp-acc' }, boton));
    return form;
  }

  function dibujar() {
    const h = k.h, activas = (lista || []).filter(a => a.estado === 'subiendo').length;
    const pct = alm.limiteBytes ? Math.min(100, Math.round(alm.usadoBytes / alm.limiteBytes * 100)) : 0;
    const cuota = h('div', { class: 'lvp-uso' },
      h('div', { class: 'lvp-uso-cab' }, h('span', null, 'Almacenamiento del espacio'), h('b', null, `${tamano(alm.usadoBytes)} de ${tamano(alm.limiteBytes)}`)),
      h('div', { class: 'lvp-uso-barra', role: 'progressbar', 'aria-label': 'Almacenamiento usado', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct) }, h('span', { style: `--p:${pct}%` })),
      h('small', { class: 'lvp-tenue' }, 'Lo comparte todo el espacio. Cuenta lo disponible, lo que está en análisis, las versiones anteriores y las subidas en curso. 1 GB = 1.000.000.000 bytes.'));
    const zonaAlerta = h('div', { role: 'alert' });
    alerta = texto => zonaAlerta.replaceChildren(k.aviso(texto, 'error'));
    const subir = !alm.subidas ? k.tarjeta('Subir un archivo', k.aviso(alm.motivo, 'info'))
      : !k.escribe('archivos.subir') ? null
      : activas >= alm.simultaneas ? k.tarjeta('Subir un archivo', k.aviso(`Hay ${activas} subidas sin terminar. Termina o cancela alguna para empezar otra.`, 'info'))
      : k.tarjeta('Subir un archivo', k.aviso(SIN_CLAVE, 'info'), h('p', { class: 'lvp-tenue' }, `Hasta ${tamano(alm.maxArchivoBytes)} por archivo. ${alm.analisis}`), formulario());
    const filtros = h('div', { class: 'lvp-filtros' }, h('label', null, h('span', { class: 'lvp-sr' }, 'Estado'),
      h('select', { 'aria-label': 'Filtrar por estado', onchange: async e => { filtro = e.target.value; lista = null; repintar(); await recargar().catch(err => alerta(err.message)); } },
        [['', 'Todos'], ['subiendo', 'Subidas sin terminar'], ['cuarentena', 'En análisis'], ['aprobado', 'Disponibles'], ['rechazado', 'Rechazados']].map(([v, t]) => h('option', { value: v, selected: v === filtro }, t)))));
    const mas = siguiente && k.accion('Ver más', async () => {
      const d = await k.pedir(k.W(`/archivos?antes=${encodeURIComponent(siguiente)}${filtro ? '&estado=' + filtro : ''}`));
      lista = lista.concat(d.archivos); siguiente = d.siguiente; repintar();
    });
    k.pintar(...k.cabecera(), zonaAlerta, k.tarjeta(null, cuota), subir,
      k.tarjeta('Archivos', filtros,
        !lista ? k.cargando('Cargando…')
          : lista.length ? h('ul', { class: 'lvp-items', id: 'lvp-lista-archivos' }, lista.map(fila))
          : h('p', { class: 'lvp-tenue' }, filtro ? 'No hay archivos en ese estado.' : 'Aún no hay archivos alojados. Sube uno desde aquí o desde Publicar.'),
        mas || null));
  }

  /** Punto de entrada: lo llama el panel cada vez que se abre la vista «Archivos». */
  async function vista(kit) {
    k = kit; base = k.W('/archivos'); lista = null; alm = null; siguiente = null; filtro = '';
    const vigente = k.turno();
    repintar = () => { if (vigente() && alm) dibujar(); };
    k.pintar(k.cargando('Cargando archivos…'));
    const conPubs = k.puede('archivos.subir');
    const [r, pb] = await Promise.all([k.api(k.W('/archivos')), conPubs ? k.api(k.W('/publicaciones')) : null]);
    if (!vigente()) return;
    if (!r.ok) return k.pintar(k.tarjeta('Archivos', k.aviso(k.LB().mensaje(r), 'error'), k.reintentar(() => vista(kit))));
    pubs = pb && pb.ok ? pb.d.publicaciones : null;
    lista = r.d.archivos; alm = r.d.almacenamiento; siguiente = r.d.siguiente;
    dibujar();
  }

  window.LurvetaArchivos = { vista, tamano, _tareas: tareas };
})();
