/* Nexa para Android — la interfaz.
 *
 * Habla con la misma API que la web (https://api.lurveta.com): /auth/login, /nexus/chat, /nexus/historial.
 * La sesión es el token Bearer que da /auth/login a las apps instaladas (30 días) y se guarda solo en este
 * teléfono, en el almacenamiento privado de la app. La contraseña no se guarda.
 *
 * Voz (window.NexaNativo, VozNexa.java): dictado con el reconocimiento de voz del teléfono y lectura con su
 * motor de voz. El modo conversación encadena las dos cosas por turnos: escucha → Nexa responde → lo lee →
 * vuelve a escuchar. Cada turno es un mensaje normal de Nexa (gasta lo mismo que escribirlo).
 *
 * Teléfono (window.NexaTelefono, TelefonoNexa.java):
 *   · Avisos: la campana lista los avisos de tu cuenta (los mismos de la web) y, si los enciendes, la app
 *     revisa cada ~15 minutos y muestra los nuevos como notificación de Android.
 *   · Manos: con la accesibilidad encendida y el modo teléfono activo, lo que escribes o dictas es una orden
 *     para el teléfono. Las órdenes directas («abre WhatsApp», «pon Soda Stereo en Spotify», «envíale a mamá
 *     por WhatsApp que ya voy», «busca arepas en Google») las entiende la parte nativa (Ordenes.java) y no salen
 *     del teléfono; lo demás se le encarga a Nexa, que decide los pasos en el servidor (POST /nexus/manos).
 *     Con las manos encendidas Nexa también queda sobre las otras apps (botón flotante) y, si se enciende,
 *     escucha siempre para activarse al decir «nexa».
 *
 * Todo lo que llega del servidor se pinta como texto (createElement/textContent): nada de innerHTML.
 */
(function () {
  'use strict';
  const API = 'https://api.lurveta.com';
  const WEB = 'https://lurveta.com';
  const N = window.NexaNativo || null;                    // null en un navegador: la app funciona sin voz
  const T = window.NexaTelefono || null;                  // null en un navegador: sin avisos de Android ni manos
  const raiz = document.getElementById('app');

  // ── Utilidades ──────────────────────────────────────────────────────────────
  const guardado = {
    leer: k => { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } },
    poner: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (_) {} },
  };
  function h(tag, attrs, ...hijos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(e.dataset, v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of hijos.flat()) if (c != null && c !== false) e.append(c);
    return e;
  }
  const SVG = 'http://www.w3.org/2000/svg';
  function svg(d, tam = 20, relleno = false) {
    const s = document.createElementNS(SVG, 'svg');
    s.setAttribute('width', tam); s.setAttribute('height', tam); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d);
    if (relleno) p.setAttribute('fill', relleno);
    else { s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.6'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); }
    s.append(p);
    return s;
  }
  const P = {
    nexa: 'M12 1.5c.7 5.4 3 8.3 9 9-6 .7-8.3 3.6-9 9-.7-5.4-3-8.3-9-9 6-.7 8.3-3.6 9-9z',
    up: 'M12 19V5M5.5 11.5L12 5l6.5 6.5', arrow: 'M5 12h13M13 6l6 6-6 6',
    mic: 'M12 3.5a3 3 0 00-3 3v5a3 3 0 006 0v-5a3 3 0 00-3-3zM5.5 11.5a6.5 6.5 0 0013 0M12 18v3',
    menu: 'M5 7h14M5 12h14M5 17h14',
    voz: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11',
    parar: 'M7 7h10v10H7z', copiar: 'M8 8h11v12H8zM5 16V4h11',
    hablar: 'M4 12h2M8 8v8M12 5v14M16 8v8M20 12h-2',
    colgar: 'M3.5 14.5c5-4.5 12-4.5 17 0l-2 2.2-3.2-1.4v-2.6a10 10 0 00-6.6 0v2.6l-3.2 1.4z',
    campana: 'M6 16.5V11a6 6 0 0112 0v5.5l1.5 2h-15zM10 20.5a2 2 0 004 0',
    tel: 'M8.5 3.5h7A1.5 1.5 0 0117 5v14a1.5 1.5 0 01-1.5 1.5h-7A1.5 1.5 0 017 19V5a1.5 1.5 0 011.5-1.5zM10.5 17.5h3',
  };
  const estrella = tam => svg(P.nexa, tam, '#B3A8FF');
  // El logo de Lurveta («Órbita»): un círculo abierto del que sale un punto
  function orbita(tam) {
    const s = document.createElementNS(SVG, 'svg');
    s.setAttribute('width', tam); s.setAttribute('height', tam); s.setAttribute('viewBox', '0 4 100 100'); s.setAttribute('aria-hidden', 'true');
    const arco = document.createElementNS(SVG, 'path');
    arco.setAttribute('d', 'M74.37 49.97A29 29 0 1 1 52.03 27.63'); arco.setAttribute('fill', 'none'); arco.setAttribute('stroke', '#F4F1EC'); arco.setAttribute('stroke-width', '14'); arco.setAttribute('stroke-linecap', 'round');
    const punto = document.createElementNS(SVG, 'circle');
    punto.setAttribute('cx', '77'); punto.setAttribute('cy', '25'); punto.setAttribute('r', '10.5'); punto.setAttribute('fill', '#F2A65A');
    s.append(arco, punto);
    return s;
  }
  function tostada(texto) {
    document.querySelectorAll('.tostada').forEach(t => t.remove());
    const t = h('div', { class: 'tostada', role: 'status' }, texto);
    raiz.append(t);
    setTimeout(() => t.remove(), 3200);
  }
  function abrirWeb(ruta) {
    const url = WEB + (ruta || '/');
    if (N && N.abrir(url)) return;
    try { window.open(url, '_blank', 'noopener'); } catch (_) {}
  }

  // La altura sigue al teclado (visualViewport), como en la web
  function alto() {
    const v = window.visualViewport;
    document.documentElement.style.setProperty('--alto', (v ? v.height : window.innerHeight) + 'px');
    if (v && v.offsetTop) window.scrollTo(0, 0);
  }
  if (window.visualViewport) { window.visualViewport.addEventListener('resize', alto); window.visualViewport.addEventListener('scroll', alto); }
  window.addEventListener('resize', alto); alto();

  // ── Estado ──────────────────────────────────────────────────────────────────
  const S = {
    token: guardado.leer('nexa_token'), usuario: guardado.leer('nexa_usuario'),
    turnos: [],              // { q, estado: 'pensando'|'ok'|'error', texto, items, acciones, lurs, error, code, viejo }
    cargado: false, enviando: false, cuota: null,
    leer: guardado.leer('nexa_leer') === '1',     // leer cada respuesta en voz alta
    hablando: null,          // id de la lectura en curso
    dictando: false,
    llamada: null,           // { estado, dicho, silencios }
    noLeidas: 0,             // avisos sin leer (campana)
    manos: false,            // modo teléfono: lo que se envía es una orden para el teléfono
    tarea: null,             // { turno, listo } mientras Nexa usa el teléfono
    agente: null,            // lo que el agente de Nexa decidió en la plataforma (solo la cuenta del dueño lo recibe)
  };
  const telefono = () => { try { return T ? JSON.parse(T.estado() || '{}') : {}; } catch (_) { return {}; } };
  const sincronizar = () => { if (T) T.sesion(S.token, S.usuario); };
  let sec = 0;
  const nuevoId = () => 'n' + (++sec).toString(36) + Date.now().toString(36).slice(-5);

  // ── API ─────────────────────────────────────────────────────────────────────
  async function api(ruta, { metodo = 'GET', cuerpo, ms = 15000, sinSesion = false } = {}) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const cab = {};
      if (cuerpo) cab['Content-Type'] = 'application/json';
      if (S.token && !sinSesion) cab.Authorization = 'Bearer ' + S.token;
      const r = await fetch(API + ruta, { method: metodo, headers: cab, body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: ctl.signal, cache: 'no-store', credentials: 'omit' });
      const d = await r.json().catch(() => ({}));
      return { ok: r.ok, status: r.status, d };
    } catch (e) {
      return { ok: false, status: 0, d: { error: e.name === 'AbortError' ? 'Tardó demasiado. Inténtalo otra vez.' : 'Sin conexión. Revisa tu internet e inténtalo otra vez.' } };
    } finally { clearTimeout(t); }
  }
  const SESION_FIN = ['NO_TOKEN', 'SESSION_REVOKED', 'TOKEN_EXPIRED', 'TOKEN_INVALID'];
  function cerrarSesion(mensaje) {
    callar(); finLlamada(true);
    if (S.tarea) { const t = S.tarea; S.tarea = null; t.listo(null); }
    S.token = ''; S.turnos = []; S.cargado = false; S.cuota = null; S.noLeidas = 0; S.manos = false; S.agente = null;
    guardado.poner('nexa_token', '');
    if (T) T.cerrarSesion();
    pintarEntrar(mensaje || '');
  }

  // ── Texto de Nexa: Markdown seguro (mismo criterio que la web) ──────────────
  const RE_UL = /^\s*[-•*+]\s+(.+)$/, RE_OL = /^\s*(\d{1,3})[.)]\s+(.+)$/;
  function bloques(t) {
    const L = String(t || '').replace(/\r\n?/g, '\n').split('\n'), out = [];
    let i = 0, par = [];
    const cerrar = () => { if (par.length) { out.push({ tipo: 'p', lineas: par }); par = []; } };
    while (i < L.length) {
      const l = L[i], f = l.match(/^\s*```\s*([\w+#.-]*)\s*$/);
      if (f) { cerrar(); const cod = []; i++; while (i < L.length && !/^\s*```\s*$/.test(L[i])) cod.push(L[i++]); i++; out.push({ tipo: 'code', texto: cod.join('\n') }); continue; }
      if (!l.trim() || /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(l) || /^\s*\|[\s:|-]+\|\s*$/.test(l)) { cerrar(); i++; continue; }
      const enc = l.match(/^\s*#{1,6}\s+(.+)$/);
      if (enc) { cerrar(); out.push({ tipo: 'h', texto: enc[1] }); i++; continue; }
      const ul = l.match(RE_UL), ol = !ul && l.match(RE_OL);
      if (ul || ol) {
        cerrar();
        const re = ul ? RE_UL : RE_OL, items = [];
        while (i < L.length) {
          const m = L[i].match(re);
          if (m) { items.push(ul ? m[1] : m[2]); i++; }
          else if (items.length && /^\s{2,}\S/.test(L[i]) && !RE_UL.test(L[i]) && !RE_OL.test(L[i])) { items[items.length - 1] += ' ' + L[i].trim(); i++; }
          else break;
        }
        out.push({ tipo: ul ? 'ul' : 'ol', items, inicio: ol ? +ol[1] : 1 }); continue;
      }
      par.push(/^\s*\|.*\|\s*$/.test(l) ? l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()).filter(Boolean).join(' · ') : l.trim()); i++;
    }
    cerrar();
    return out;
  }
  const plano = x => String(x || '').replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
  function partir(t) {
    const bl = bloques(t);
    if (!bl.length || bl[0].tipo !== 'p') return { lead: '', bloques: bl };
    const [l0, ...mas] = bl[0].lineas;
    let lead = '', resto = '';
    if (plano(l0).length <= 130) lead = l0;
    else { const m = l0.match(/^(.{4,130}?[.!?…:])(\s+|$)/); if (!m || plano(m[1]).length > 130) return { lead: '', bloques: bl }; lead = m[1]; resto = l0.slice(m[0].length).trim(); }
    const lineas = [resto, ...mas].filter(Boolean), cuerpo = bl.slice(1);
    if (lineas.length) cuerpo.unshift({ tipo: 'p', lineas });
    return { lead: plano(lead), bloques: cuerpo };
  }
  // Negrita, cursiva y código en línea → nodos. Los enlaces quedan como texto: la app no abre lo que venga en una respuesta.
  function enLinea(t) {
    const frag = document.createDocumentFragment();
    const re = /`([^`\n]+)`|\*\*([^*\n]+?)\*\*|__([^_\n]+?)__|\[([^\]\n]+)\]\([^)\s]+\)|\*([^*\s][^*\n]*?)\*/g;
    const s = String(t || '');
    const suelto = x => x.replace(/\*{2,}/g, '');     // una negrita que quedó abierta («Mostrar **») no deja asteriscos a la vista
    let ult = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > ult) frag.append(suelto(s.slice(ult, m.index)));
      if (m[1] != null) frag.append(h('code', null, m[1]));
      else if (m[2] != null || m[3] != null) frag.append(h('strong', null, m[2] || m[3]));
      else if (m[4] != null) frag.append(m[4]);
      else frag.append(h('em', null, m[5]));
      ult = re.lastIndex;
    }
    if (ult < s.length) frag.append(suelto(s.slice(ult)));
    return frag;
  }
  function nodosCuerpo(bl) {
    return bl.map(b => {
      if (b.tipo === 'p') { const p = h('p', { class: 'txt' }); b.lineas.forEach((l, i) => { if (i) p.append(h('br')); p.append(enLinea(l)); }); return p; }
      if (b.tipo === 'h') return h('p', { class: 'enc' }, plano(b.texto));
      if (b.tipo === 'code') {
        const copiar = h('button', { type: 'button', 'aria-label': 'Copiar el código', onclick: async () => {
          try { await navigator.clipboard.writeText(b.texto); tostada('Código copiado'); } catch (_) { tostada('No se pudo copiar'); }
        } }, svg(P.copiar, 14), 'Copiar');
        return h('div', { class: 'codigo' }, h('pre', { tabindex: '0', 'aria-label': 'Código' }, h('code', null, b.texto)), copiar);
      }
      const l = h(b.tipo, { class: 'lista', role: 'list' }, b.items.map(x => h('li', null, enLinea(x))));
      if (b.tipo === 'ol' && b.inicio !== 1) l.style.setProperty('--desde', String(b.inicio - 1));
      return l;
    });
  }
  // Lo que se lee en voz alta: sin formato y sin bloques de código
  function paraVoz(turno) {
    if (turno.voz) return turno.voz;
    const { lead, bloques: bl } = partir(turno.texto || '');
    const trozos = [lead];
    let codigo = false;
    for (const b of bl) {
      if (b.tipo === 'p') trozos.push(b.lineas.map(plano).join(' '));
      else if (b.tipo === 'h') trozos.push(plano(b.texto) + '.');
      else if (b.tipo === 'code') codigo = true;
      else trozos.push(b.items.map(x => plano(x).replace(/[.;,:]+$/, '')).join('. ') + '.');
    }
    if (codigo) trozos.push('Te dejé el código en el chat.');
    const n = (turno.items || []).length;
    if (n) trozos.push(`Te dejé ${n} resultado${n === 1 ? '' : 's'} en el chat.`);
    return trozos.filter(Boolean).join(' ').replace(/https?:\/\/\S+/g, 'un enlace').slice(0, 2400);
  }

  // ── Voz ─────────────────────────────────────────────────────────────────────
  const conVoz = () => !!(N && N.vozDisponible());
  const conDictado = () => !!(N && N.dictadoDisponible());
  function leerTurno(turno) {
    if (!conVoz()) { tostada('Este teléfono no tiene un motor de voz activo.'); return null; }
    const id = nuevoId();
    S.hablando = id; turno.vozId = id;
    N.hablar(paraVoz(turno), id);
    marcarOir();
    return id;
  }
  function callar() {
    if (N && S.hablando) N.callar();
    S.hablando = null; S.seguir = null; marcarOir();
  }
  function marcarOir() {
    document.querySelectorAll('.oir').forEach(b => {
      const activo = !!S.hablando && b.dataset.voz === S.hablando;
      b.classList.toggle('activo', activo);
      b.lastChild.textContent = activo ? 'Parar' : 'Escuchar';
    });
  }
  const ERR_OIDO = {
    'sin-permiso': 'Para hablarle a Nexa hay que permitir el micrófono. Puedes activarlo en los ajustes de Android, en Aplicaciones, Nexa, Permisos.',
    'sin-servicio': 'Este teléfono no tiene activo el reconocimiento de voz de Android.',
    red: 'El reconocimiento de voz necesita conexión y no respondió.',
    ocupado: 'El micrófono está ocupado. Inténtalo otra vez.',
    fallo: 'No pude escucharte. Inténtalo otra vez.',
  };
  // Avisos de VozNexa.java
  window.__nexaNativo = (evento, d) => {
    d = d || {};
    if (evento === 'manos-paso') { if (S.tarea) { S.tarea.turno.paso = String(d.texto || ''); const e = document.querySelector('.pensando .paso'); if (e) e.textContent = S.tarea.turno.paso; } return; }
    if (evento === 'manos-fin') return finTarea(d);
    if (evento === 'avisos-permiso') return permisoAvisos(!!d.ok);
    if (evento === 'pendiente') return alVolver();
    if (evento === 'emergencia') { if (d.dicho) tostada(String(d.dicho)); if (hojaEmergencia && hojaEmergencia.isConnected) { hojaEmergencia.remove(); abrirEmergencia(); } return; }
    if (evento === 'telefono-permiso') { const i = document.querySelector(`.interruptor[data-cual="${d.cual}"]`); if (i) { i.classList.toggle('si', !!d.ok); i.parentNode.setAttribute('aria-checked', String(!!d.ok)); } if (!d.ok && d.cual === 'contactos') tostada('Sin el permiso de Contactos no puedo escribirle a nadie por WhatsApp.'); return; }
    if (evento === 'voz-fin') {
      if (d.id !== S.hablando) return;
      S.hablando = null; marcarOir();
      if (S.llamada && S.llamada.estado === 'hablando') escucharLlamada();
      // Conversación abierta: si el turno fue por voz, al terminar de leerlo el micrófono se abre solo para lo siguiente
      else if (d.id === S.seguir && !S.llamada && !S.dictando && !S.enviando && !S.tarea && !document.hidden && conDictado() && telefono().conversa !== false) { S.seguir = null; S.seguimiento = true; dictar(); }
      return;
    }
    if (S.llamada) return oidoLlamada(evento, d);
    if (!S.dictando) return;
    const campo = document.getElementById('q');
    if (evento === 'oido-parcial' && campo) campo.value = d.texto || '';
    else if (evento === 'oido-final') {
      // El reconocedor da el texto final cuando pasan 1 o 2 segundos sin palabras: ahí se envía solo.
      // Sin texto (silencio desde el principio) no se envía nada.
      const seguia = !!S.seguimiento;
      finDictado();
      const texto = String(d.texto || '').trim();
      if (campo) campo.value = '';
      // «gracias» o «eso es todo» cierran la conversación abierta sin gastar un mensaje
      if (seguia && CIERRE.test(llano(texto))) return;
      if (texto) { S.porVoz = true; preguntar(texto); }
    }
    else if (evento === 'oido-error') { finDictado(); if (d.codigo !== 'silencio') tostada(ERR_OIDO[d.codigo] || ERR_OIDO.fallo); }
  };
  function dictar() {
    if (S.dictando) { N.dejarDeEscuchar(); finDictado(); return; }
    if (!conDictado()) { tostada(ERR_OIDO['sin-servicio']); return; }
    callar();
    S.dictando = true; marcarDictado();
    N.escuchar();
  }
  function finDictado() { S.dictando = false; S.seguimiento = false; marcarDictado(); }
  const llano = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const CIERRE = /^(?:(?:no|ya|listo|ok|okay|bueno|vale|perfecto) )*(?:gracias|muchas gracias|mil gracias|eso es todo|eso era todo|nada mas|ya no mas|es todo|seria todo|chao|adios|hasta luego|ya|listo|ok|okay|vale|perfecto|no|nada)(?: (?:gracias|muchas gracias|eso es todo|nada mas|por ahora|nexa|chao))*$/;
  function marcarDictado() {
    const c = document.querySelector('.compositor'), m = document.querySelector('.mic'), q = document.getElementById('q');
    if (c) c.classList.toggle('dictando', S.dictando);
    if (m) { m.classList.toggle('activo', S.dictando); m.setAttribute('aria-pressed', String(S.dictando)); }
    if (q) q.placeholder = S.dictando ? 'Te escucho…' : S.manos ? 'Orden para tu teléfono' : 'Pregúntale a Nexa';
  }

  // ── Entrar ──────────────────────────────────────────────────────────────────
  function pintarEntrar(mensaje) {
    let pide2fa = false, ocupado = false;
    const usuario = h('input', { id: 'u', name: 'usuario', type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', value: S.usuario, enterkeyhint: 'next' });
    const clave = h('input', { id: 'p', name: 'password', type: 'password', autocomplete: 'current-password', enterkeyhint: 'go' });
    const codigo = h('input', { id: 'c', name: 'codigo', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '16', enterkeyhint: 'go' });
    const campo2fa = h('label', { class: 'campo oculto', for: 'c' }, 'Código de verificación (2FA)', codigo);
    const aviso = h('p', { class: 'aviso', role: 'alert' }, mensaje || '');
    const boton = h('button', { class: 'principal', type: 'submit' }, 'Entrar');
    const form = h('form', { class: 'campos', novalidate: true, onsubmit: async e => {
      e.preventDefault();
      if (ocupado) return;
      const u = usuario.value.trim(), p = clave.value;
      if (!u || !p) { aviso.textContent = 'Escribe tu usuario o correo y tu contraseña.'; return; }
      if (pide2fa && !codigo.value.trim()) { aviso.textContent = 'Escribe el código de tu app de verificación.'; return; }
      ocupado = true; boton.disabled = true; boton.textContent = 'Entrando…'; aviso.textContent = '';
      const r = await api('/auth/login', { metodo: 'POST', sinSesion: true, cuerpo: { usuario: u, password: p, ...(pide2fa ? { token2fa: codigo.value.trim() } : {}) } });
      ocupado = false; boton.disabled = false; boton.textContent = 'Entrar';
      if (r.ok && r.d.token) {
        S.token = r.d.token; S.usuario = r.d.usuario || u;
        guardado.poner('nexa_token', S.token); guardado.poner('nexa_usuario', S.usuario);
        clave.value = ''; codigo.value = '';
        sincronizar();
        pintarChat(); cargarHistorial();
        return;
      }
      if (r.d.require2FA) { pide2fa = true; campo2fa.classList.remove('oculto'); codigo.focus(); aviso.textContent = r.d.code === '2FA_REQUERIDO' ? 'Tu cuenta pide un código de verificación.' : (r.d.error || 'Código incorrecto.'); return; }
      aviso.textContent = r.d.error || (r.status === 429 ? 'Demasiados intentos. Espera unos minutos.' : 'No se pudo entrar. Inténtalo otra vez.');
    } },
      h('label', { class: 'campo', for: 'u' }, 'Usuario o correo', usuario),
      h('label', { class: 'campo', for: 'p' }, 'Contraseña', clave),
      campo2fa, aviso, boton);
    raiz.replaceChildren(
      h('div', { class: 'halo', 'aria-hidden': 'true' }),
      h('main', { class: 'entrar' },
        h('img', { class: 'logo sube', src: 'lurveta.svg', alt: 'Lurveta', width: '132', height: '49' }),
        h('div', { class: 'marca sube' }, estrella(14), 'NEXA'),
        h('h1', { class: 'sube' }, 'La IA de Lurveta, en tu teléfono.'),
        h('p', { class: 'sub sube' }, 'Entra con tu cuenta de Lurveta para hablar con Nexa, por escrito o por voz.'),
        form,
        h('div', { class: 'pie' },
          h('button', { class: 'enlace', type: 'button', onclick: () => abrirWeb('/login.html') }, 'Crear cuenta u olvidé mi contraseña'),
        ),
        h('p', { class: 'nota' }, 'Tu contraseña va solo a api.lurveta.com y no se guarda en el teléfono.'),
      ));
  }

  // ── Chat ────────────────────────────────────────────────────────────────────
  let hilo = null;
  const IDEAS = ['¿Qué hay nuevo en Lurveta?', '¿Cómo van mis publicaciones?', 'Recomiéndame algo para jugar sin conexión'];
  function pintarChat() {
    hilo = h('main', { class: 'hilo', id: 'hilo' });
    const q = h('input', { id: 'q', name: 'q', type: 'text', placeholder: 'Pregúntale a Nexa', autocomplete: 'off', enterkeyhint: 'send', maxlength: '1500' });
    const mic = N ? h('button', { class: 'mic', type: 'button', 'aria-label': 'Dictar por voz', 'aria-pressed': 'false', onclick: dictar }, svg(P.mic, 20)) : null;
    const tel = T ? h('button', { class: 'tel', type: 'button', 'aria-label': 'Modo teléfono: lo que escribas es una orden para tu teléfono', 'aria-pressed': 'false', onclick: alternarManos }, svg(P.tel, 20)) : null;
    const form = h('form', { class: 'compositor', onsubmit: e => { e.preventDefault(); if (S.dictando) { N.dejarDeEscuchar(); finDictado(); } const t = q.value; q.value = ''; preguntar(t); } },
      estrella(16), h('label', { class: 'solo-lector', for: 'q' }, 'Escríbele a Nexa'), q, tel, mic,
      h('button', { class: 'mandar', type: 'submit', 'aria-label': 'Preguntar a Nexa' }, svg(P.up, 18)));
    raiz.replaceChildren(
      h('div', { class: 'halo', 'aria-hidden': 'true' }),
      h('header', { class: 'barra' },
        h('div', { class: 'titulo' }, h('b', null, estrella(14), 'NEXA'), h('span', null, S.usuario ? '@' + S.usuario : '')),
        h('button', { class: 'redondo campana', type: 'button', 'aria-label': 'Avisos de Lurveta', onclick: abrirAvisos }, svg(P.campana, 20), h('i', { class: 'sin-leer oculto', 'aria-hidden': 'true' })),
        N ? h('button', { class: 'redondo', type: 'button', 'aria-label': 'Hablar con Nexa en modo conversación', onclick: abrirLlamada }, svg(P.hablar, 20)) : null,
        h('button', { class: 'redondo', type: 'button', 'aria-label': 'Opciones', onclick: abrirMenu }, svg(P.menu, 20))),
      hilo,
      h('footer', { class: 'pie-chat' }, form, h('p', { class: 'cuota', id: 'cuota' })));
    pintarHilo();
    marcarManos(); marcarCampana();
  }
  function textoCuota() {
    const c = S.cuota;
    if (!c) return '';
    if (c.premium) return c.premiumQuedan != null ? `Premium · te quedan ${c.premiumQuedan} mensajes en este tramo` : 'Premium';
    if (c.restantesHoy > 0) return `Te quedan ${c.restantesHoy} de ${c.gratisDia} mensajes gratis hoy`;
    return c.lurs && c.lurs.activo ? 'Sin mensajes gratis hoy · sigues con Lurs' : 'Sin mensajes gratis por hoy';
  }
  function nodoTurno(t) {
    const frag = document.createDocumentFragment();
    frag.append(h('div', { class: 'yo' + (t.viejo ? '' : ' sube') }, h('span', null, t.q)));
    const caja = h('section', { class: 'nexa' + (t.viejo ? '' : ' sube') }, h('div', { class: 'quien' }, estrella(12), 'NEXA'));
    if (t.estado === 'pensando' && t.manos) caja.append(h('div', { class: 'pensando', role: 'status' }, h('span', null, 'Nexa está usando tu teléfono', h('span', { class: 'paso' }, t.paso || '')),
      h('button', { class: 'secundario parar', type: 'button', onclick: () => { if (T) T.parar(); } }, 'Parar')));
    else if (t.estado === 'pensando') caja.append(h('div', { class: 'pensando', role: 'status' }, 'Nexa está pensando', h('span', { class: 'puntos' }, h('span', { class: 'punto' }), h('span', { class: 'punto' }), h('span', { class: 'punto' }))));
    else if (t.estado === 'error') {
      const E = { IA_LIMITE: ['Llegaste a tu límite de Nexa.', 'Ver opciones en Lurveta', () => abrirWeb('/')], IA_SIN_LURS: ['Te faltan Lurs para seguir.', 'Recargar en Lurveta', () => abrirWeb('/')] }[t.code]
        || ['Nexa no pudo responder.', 'Intentar otra vez', () => { S.turnos = S.turnos.filter(x => x !== t); preguntar(t.q); }];
      caja.append(h('div', { class: 'fallo' }, h('b', null, E[0]), h('span', null, t.error || ''), h('button', { class: 'principal', type: 'button', onclick: E[2] }, E[1])));
    } else {
      const { lead, bloques: bl } = partir(t.texto || '');
      if (lead) caja.append(h('h2', { class: 'lead' + (lead.length <= 60 ? ' corta' : '') }, lead));
      caja.append(...nodosCuerpo(bl));
      if ((t.acciones || []).length) caja.append(h('div', { class: 'chips' }, t.acciones.slice(0, 3).map(a => h('button', { class: 'chip', type: 'button', onclick: () => accion(a) }, a.etiqueta || a.valor || 'Abrir', svg(P.arrow, 15)))));
      if ((t.items || []).length) caja.append(h('div', { class: 'tarjetas' }, t.items.slice(0, 10).map(tarjeta)));
      const pie = h('div', { class: 'pie-turno' });
      if (N) pie.append(h('button', { class: 'oir', type: 'button', dataset: { voz: t.vozId || '' }, onclick: e => {
        const b = e.currentTarget;
        if (S.hablando && b.dataset.voz === S.hablando) { callar(); return; }
        callar(); const id = leerTurno(t); if (id) { b.dataset.voz = id; marcarOir(); }
      } }, svg(P.voz, 15), 'Escuchar'));
      if (t.lurs && t.lurs.costo != null) pie.append(h('small', null, `Esta respuesta costó ${String(Math.round(t.lurs.costo * 100) / 100).replace('.', ',')} Lurs.`));
      if (pie.childNodes.length) caja.append(pie);
    }
    frag.append(caja);
    return frag;
  }
  function tarjeta(it) {
    const id = String(it._id || it.id || ''), titulo = it.title || it.titulo || 'Publicación', img = it.image || it.imagen || '';
    const b = h('button', { class: 'tarjeta', type: 'button', 'aria-label': 'Abrir ' + titulo + ' en Lurveta', onclick: () => { if (/^[a-f\d]{24}$/i.test(id)) abrirWeb('/?id=' + id); } });
    // Solo portadas por https; los vídeos no se cargan como imagen
    if (/^https:\/\//i.test(img) && !/\.(mp4|webm|mov|m4v)(\?|$)/i.test(img)) b.append(h('img', { src: img.replace('/upload/', '/upload/c_fill,g_auto,w_400,h_500,q_auto,f_auto/'), alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }));
    b.append(h('span', { class: 'velo' }), h('span', { class: 'datos' }, h('b', null, titulo), h('span', null, [it.category || it.categoria, it.usuario ? '@' + it.usuario : ''].filter(Boolean).join(' · '))));
    return b;
  }
  function pintarHilo(bajar = true) {
    if (!hilo) return;
    if (!S.turnos.length) {
      hilo.replaceChildren(h('div', { class: 'vacio' },
        h('div', { class: 'astro sube', 'aria-hidden': 'true' }, orbita(132)),
        h('h2', { class: 'sube' }, S.cargado ? '¿En qué te ayudo?' : 'Un momento…'),
        h('p', { class: 'sube' }, N ? 'Escríbeme, díctame con el micrófono o toca el botón de arriba para conversar por voz.' : 'Escríbeme lo que necesites.'),
        h('div', { class: 'ideas' }, IDEAS.map(t => h('button', { class: 'idea sube', type: 'button', onclick: () => preguntar(t) }, t, svg(P.arrow, 16))))));
    } else {
      hilo.replaceChildren(...S.turnos.map(nodoTurno));
      if (bajar) requestAnimationFrame(() => { const u = hilo.querySelectorAll('.yo'); const y = u[u.length - 1]; if (y) hilo.scrollTop = Math.max(0, y.offsetTop - 12); });
    }
    const c = document.getElementById('cuota'); if (c) c.textContent = textoCuota();
    marcarOir();
  }
  async function cargarHistorial() {
    const r = await api('/nexus/historial');
    if (r.status === 401 && SESION_FIN.includes(r.d.code)) return cerrarSesion('Tu sesión terminó. Entra otra vez.');
    S.cargado = true;
    if (r.ok && Array.isArray(r.d.historial) && !S.turnos.length) {
      const turnos = [];
      for (const m of r.d.historial) {
        if (m.rol === 'user') turnos.push({ q: String(m.texto || ''), estado: 'pendiente' });
        else if (m.rol === 'assistant' && turnos.length && turnos[turnos.length - 1].estado === 'pendiente') Object.assign(turnos[turnos.length - 1], { estado: 'ok', texto: String(m.texto || ''), items: m.items || [], acciones: [], viejo: true });
      }
      S.turnos = turnos.filter(t => t.estado === 'ok' && t.q).slice(-12);
    }
    pintarHilo();
    api('/nexus/cuota').then(c => { if (c.ok) { S.cuota = c.d; const e = document.getElementById('cuota'); if (e) e.textContent = textoCuota(); } });
    contarAvisos(); leerAgente();
  }
  /** Manda un mensaje a Nexa. Devuelve el turno ya resuelto (lo usa el modo conversación). */
  async function preguntar(q) {
    const texto = String(q || '').trim().slice(0, 1500);
    const porVoz = !!S.porVoz;                 // lo dictado se contesta también en voz alta
    S.porVoz = false;
    if (!texto || S.enviando || S.tarea) return null;
    callar();
    if (S.manos && T) return enTelefono(texto, porVoz);
    S.enviando = true;
    const turno = { q: texto, estado: 'pensando' };
    S.turnos.push(turno); S.turnos = S.turnos.slice(-30);
    pintarHilo();
    const r = await api('/nexus/chat', { metodo: 'POST', cuerpo: { mensaje: texto, contexto: { pestana: 'app' } }, ms: 40000 });
    S.enviando = false;
    if (r.status === 401 && (r.d.code === 'IA_LOGIN' || SESION_FIN.includes(r.d.code))) { cerrarSesion('Tu sesión terminó. Entra otra vez.'); return null; }
    if (r.d.cuota) S.cuota = r.d.cuota;
    if (!r.ok || !r.d.ok) Object.assign(turno, { estado: 'error', code: r.d.code || '', error: r.d.error || (r.status === 429 ? 'Espera unos segundos y vuelve a preguntar.' : 'Nexa no pudo responder ahora.') });
    else {
      const items = Array.isArray(r.d.items) ? r.d.items : [];
      Object.assign(turno, { estado: 'ok', texto: String(r.d.texto || '').trim() || (items.length ? `Encontré ${items.length} resultado${items.length === 1 ? '' : 's'}.` : 'Esta vez no tengo una respuesta.'), items, acciones: Array.isArray(r.d.acciones) ? r.d.acciones : [], lurs: r.d.lurs || null });
    }
    pintarHilo();
    if (turno.estado === 'ok' && (S.leer || porVoz) && !S.llamada && conVoz()) { const id = leerTurno(turno); if (porVoz) S.seguir = id; }
    else if (turno.estado === 'error' && porVoz && !S.llamada && conVoz()) N.hablar(String(turno.error || 'Nexa no pudo responder ahora.'), nuevoId());
    return turno;
  }
  // Lo que Nexa propone: «buscar» se resuelve aquí con el buscador del catálogo (no gasta otro mensaje);
  // lo demás son pantallas de Lurveta y se abren en el navegador.
  async function accion(a) {
    if (a && a.tipo === 'buscar' && a.valor) {
      const q = String(a.valor).trim().slice(0, 80);
      const turno = { q: 'Buscar: ' + q, estado: 'pensando' };
      S.turnos.push(turno); pintarHilo();
      const r = await api(`/search/query?q=${encodeURIComponent(q)}&limit=12`);
      const items = r.ok && Array.isArray(r.d.items) ? r.d.items : [];
      Object.assign(turno, { estado: 'ok', texto: items.length ? `Encontré ${items.length} resultado${items.length === 1 ? '' : 's'}.` : 'Esta vez no hay coincidencias.', items, acciones: [] });
      pintarHilo();
      return;
    }
    abrirWeb(a && a.valor === 'academy' ? '/academy/' : '/');
  }

  // ── Menú ────────────────────────────────────────────────────────────────────
  function hoja(...hijos) {
    const f = h('div', { class: 'fondo', onclick: e => { if (e.target === f) f.remove(); } }, h('div', { class: 'hoja', role: 'dialog', 'aria-modal': 'true' }, hijos));
    raiz.append(f);
    return f;
  }
  function abrirMenu() {
    const palanca = h('span', { class: 'interruptor' + (S.leer ? ' si' : ''), 'aria-hidden': 'true' });
    const f = hoja(
      h('h3', null, 'Opciones'),
      N ? h('button', { class: 'fila', type: 'button', role: 'switch', 'aria-checked': String(S.leer), onclick: e => {
        S.leer = !S.leer; guardado.poner('nexa_leer', S.leer ? '1' : ''); palanca.classList.toggle('si', S.leer); e.currentTarget.setAttribute('aria-checked', String(S.leer)); if (!S.leer) callar();
      } }, h('span', null, 'Leer las respuestas en voz alta', h('small', null, 'Usa la voz de tu teléfono. No cuesta nada.')), palanca) : null,
      S.agente ? h('button', { class: 'fila', type: 'button', onclick: () => { f.remove(); abrirAgente(); } }, h('span', null, 'Decisiones de Nexa en Lurveta', h('small', null, S.agente.pendientes.length ? `${S.agente.pendientes.length} esperan tu revisión.` : 'Nada espera tu revisión.'))) : null,
      T ? h('button', { class: 'fila', type: 'button', onclick: () => { f.remove(); abrirManos(); } }, h('span', null, 'Que Nexa use mi teléfono', h('small', null, telefono().manos ? 'Encendido. Nexa puede abrir y manejar otras apps.' : 'Apagado. Se enciende en la accesibilidad de Android.'))) : null,
      T && T.emergencia ? h('button', { class: 'fila', type: 'button', onclick: () => { f.remove(); abrirEmergencia(); } }, h('span', null, 'Emergencia', h('small', null, (() => { const n = (emergencia().contactos || []).length; return n ? `${n} contacto${n === 1 ? '' : 's'}. Di «nexa, ayuda» y los llamo.` : 'Elige a quién llamo si dices «nexa, ayuda».'; })()))) : null,
      h('button', { class: 'fila', type: 'button', onclick: () => { f.remove(); confirmarNueva(); } }, h('span', null, 'Nueva conversación', h('small', null, 'Nexa olvida lo que hablaron hasta ahora.'))),
      h('button', { class: 'fila', type: 'button', onclick: () => { f.remove(); abrirWeb('/'); } }, h('span', null, 'Abrir Lurveta', h('small', null, 'Planes, tu perfil y tus publicaciones están en la web.'))),
      h('button', { class: 'fila peligro', type: 'button', onclick: () => { f.remove(); cerrarSesion(''); } }, h('span', null, 'Cerrar sesión', h('small', null, S.usuario ? '@' + S.usuario : ''))));
  }
  // ── Emergencia: a quién llama y le escribe Nexa cuando dices «nexa, ayuda» ───
  const emergencia = () => { try { return JSON.parse((T && T.emergencia && T.emergencia()) || '{}'); } catch (_) { return {}; } };
  let hojaEmergencia = null;
  function abrirEmergencia() {
    const e = emergencia(), lista = Array.isArray(e.contactos) ? e.contactos : [];
    const filas = lista.map((c, i) => h('div', { class: 'fila contacto' },
      h('span', null, String(c.nombre || ''), h('small', null, (i === 0 ? 'Principal · ' : `Número ${i + 1} · `) + 'termina en ' + String(c.fin || ''))),
      i > 0 ? h('button', { class: 'mini', type: 'button', 'aria-label': `Poner a ${c.nombre} de primero`, onclick: () => T.emergenciaPrincipal(String(c.nombre)) }, 'Primero') : null,
      h('button', { class: 'mini', type: 'button', 'aria-label': `Quitar a ${c.nombre}`, onclick: () => T.emergenciaQuitar(String(c.nombre)) }, 'Quitar')));
    const faltan = [!e.llamar && 'llamar', !e.sms && 'enviar SMS', !e.ubicacion && 'ver tu ubicación'].filter(Boolean);
    const palanca = h('span', { class: 'interruptor' + (e.boton !== false ? ' si' : ''), 'aria-hidden': 'true' });
    hojaEmergencia = hoja(h('h3', null, 'Emergencia'),
      h('p', null, lista.length ? 'Di «nexa, ayuda» y llamo al primero con altavoz, sin preguntar. Si no contesta, sigo con el siguiente. A todos les escribo un SMS con tu ubicación.' : 'Elige a quién llamo cuando digas «nexa, ayuda». El primero de la lista es el principal.'),
      ...filas,
      lista.length < (e.maximo || 5) ? h('button', { class: 'fila', type: 'button', onclick: () => T.emergenciaAgregar() }, h('span', null, 'Agregar un contacto', h('small', null, 'Lo eliges de tu agenda. También por voz: «nexa, agrega a mamá como contacto de emergencia».'))) : null,
      faltan.length ? h('button', { class: 'fila', type: 'button', onclick: () => T.emergenciaPermisos() }, h('span', null, 'Dar los permisos que faltan', h('small', null, 'Falta permiso para ' + faltan.join(', ') + '. Android te los pregunta uno por uno.'))) : null,
      !faltan.length && e.ubicacion && !e.siempre ? h('button', { class: 'fila', type: 'button', onclick: () => T.emergenciaSiempre() }, h('span', null, 'Ubicación con la app cerrada', h('small', null, 'Para mandar dónde estás aunque Nexa no esté abierta. En Android elige «Permitir todo el tiempo».'))) : null,
      h('button', { class: 'fila', type: 'button', role: 'switch', 'aria-checked': String(e.boton !== false), onclick: ev => { const q = !palanca.classList.contains('si'); T.emergenciaBoton(q); palanca.classList.toggle('si', q); ev.currentTarget.setAttribute('aria-checked', String(q)); } },
        h('span', null, 'Tres toques al botón de volumen', h('small', null, 'Pide ayuda sin hablar. Nexa vibra y espera 3 segundos: otro toque o decir «cancela» la detiene. Con la pantalla apagada puede no funcionar.')), palanca),
      lista.length ? h('button', { class: 'fila', type: 'button', onclick: () => { if (telefono().manos) { hojaEmergencia.remove(); S.porVoz = true; enTelefono('prueba de emergencia', true); } else tostada('Enciende primero «Que Nexa use mi teléfono».'); } }, h('span', null, 'Probar sin llamar', h('small', null, 'Nexa dice a quién llamaría y a quién le escribiría. No llama ni escribe.'))) : null,
      h('p', { class: 'nota' }, 'No es un sistema de emergencias certificado. Android no deja que una app marque sola al 123: Nexa lo deja en el marcador y falta un toque.'));
    hojaEmergencia.classList.add('alta');
  }
  function confirmarNueva() {
    const si = h('button', { class: 'principal', type: 'button', onclick: async () => {
      si.disabled = true; si.textContent = 'Borrando…';
      const r = await api('/nexus/historial', { metodo: 'DELETE' });
      f.remove();
      if (!r.ok) { tostada('No se pudo empezar de cero. Inténtalo otra vez.'); return; }
      callar(); S.turnos = []; pintarHilo(); tostada('Conversación nueva. Nexa ya no recuerda lo anterior.');
    } }, 'Empezar de cero');
    const f = hoja(h('h3', null, '¿Empezar una conversación nueva?'), h('p', null, 'Se borra lo que Nexa recuerda de esta conversación, también en la web.'),
      h('div', { class: 'botones' }, h('button', { class: 'secundario', type: 'button', onclick: () => f.remove() }, 'Cancelar'), si));
  }

  // ── Avisos de Lurveta ───────────────────────────────────────────────────────
  const rutaAvisos = extra => '/notificaciones/' + (extra || '') + encodeURIComponent(S.usuario);
  function marcarCampana() {
    const p = document.querySelector('.campana .sin-leer');
    if (p) p.classList.toggle('oculto', !S.noLeidas);
  }
  async function contarAvisos() {
    if (!S.token || !S.usuario) return;
    const r = await api(rutaAvisos('count/'));
    if (r.ok) { S.noLeidas = +r.d.noLeidas || 0; marcarCampana(); }
  }
  const sinHtml = x => String(x || '').replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e])).trim();
  // Las mismas frases que la campana de la web
  function textoAviso(n) {
    const e = n.emisor === 'NEXUS' ? 'Nexa' : n.emisor && n.emisor !== 'UpGames' && n.emisor !== 'Lurveta' ? '@' + n.emisor : 'Lurveta';
    const t = sinHtml(n.itemTitle), msg = sinHtml(n.mensaje);
    const F = {
      nueva_publicacion: ['publicó algo nuevo', t], nueva_entrada: ['publicó en su blog', t], actualizacion: ['actualizó una publicación que guardaste', t],
      favorito: ['guardó tu publicación', t], republicacion: ['republicó tu publicación', msg || t], comentario: ['comentó tu publicación', msg || t],
      seguidor: ['empezó a seguirte', ''], descarga: ['descargó tu contenido', t],
    }[n.tipo];
    if (F) return { quien: e, accion: F[0], sub: F[1] };
    if (n.tipo === 'logro') return { quien: 'Lurveta', accion: msg || 'Nuevo logro desbloqueado', sub: t };
    return { quien: e, accion: msg || t || 'Tienes un aviso', sub: '' };
  }
  function hace(fecha) {
    const m = Math.max(0, Math.round((Date.now() - new Date(fecha).getTime()) / 60000));
    if (!isFinite(m)) return '';
    if (m < 1) return 'ahora';
    if (m < 60) return `hace ${m} min`;
    if (m < 1440) return `hace ${Math.round(m / 60)} h`;
    return `hace ${Math.round(m / 1440)} d`;
  }
  let palancaAvisos = null;
  function permisoAvisos(ok) {
    if (palancaAvisos) { palancaAvisos.classList.toggle('si', ok); palancaAvisos.parentNode.setAttribute('aria-checked', String(ok)); }
    if (!ok && T && telefono().avisos === false && palancaAvisos && palancaAvisos.dataset.pidio) tostada('Android no deja mostrar notificaciones de Nexa. Puedes permitirlas en Ajustes, Aplicaciones, Nexa.');
    if (palancaAvisos) delete palancaAvisos.dataset.pidio;
  }
  async function abrirAvisos() {
    const lista = h('div', { class: 'avisos', role: 'list' }, h('p', null, 'Un momento…'));
    const leidas = h('button', { class: 'enlace oculto', type: 'button', onclick: async () => {
      leidas.disabled = true;
      const r = await api(rutaAvisos('marcar-leidas/'), { metodo: 'PUT' });
      if (!r.ok) { leidas.disabled = false; tostada('No se pudieron marcar. Inténtalo otra vez.'); return; }
      S.noLeidas = 0; marcarCampana(); leidas.classList.add('oculto');
      lista.querySelectorAll('.nuevo').forEach(a => a.classList.remove('nuevo'));
    } }, 'Marcar todo como leído');
    let fila = null;
    if (T) {
      const activos = !!telefono().avisos;
      palancaAvisos = h('span', { class: 'interruptor' + (activos ? ' si' : ''), 'aria-hidden': 'true' });
      fila = h('button', { class: 'fila', type: 'button', role: 'switch', 'aria-checked': String(activos), onclick: () => {
        const quiere = !palancaAvisos.classList.contains('si');
        if (quiere) palancaAvisos.dataset.pidio = '1';
        T.activarAvisos(quiere);
      } }, h('span', null, 'Avisarme en el teléfono', h('small', null, 'Nexa revisa cada 15 minutos y te muestra lo nuevo como notificación.')), palancaAvisos);
    }
    const f = hoja(h('h3', null, 'Avisos'), fila, lista, leidas);
    f.classList.add('alta');
    const r = await api(rutaAvisos());
    if (r.status === 401 && SESION_FIN.includes(r.d.code)) { f.remove(); return cerrarSesion('Tu sesión terminó. Entra otra vez.'); }
    if (!r.ok || !Array.isArray(r.d.notificaciones)) { lista.replaceChildren(h('p', null, r.d.error || 'No pude cargar tus avisos. Inténtalo otra vez.')); return; }
    S.noLeidas = +r.d.noLeidas || 0; marcarCampana();
    leidas.classList.toggle('oculto', !S.noLeidas);
    if (!r.d.notificaciones.length) { lista.replaceChildren(h('p', null, 'No tienes avisos por ahora.')); return; }
    lista.replaceChildren(...r.d.notificaciones.slice(0, 50).map(n => {
      const t = textoAviso(n), id = String(n.itemId || '');
      return h('button', { class: 'aviso' + (n.leida ? '' : ' nuevo'), type: 'button', role: 'listitem', onclick: () => { if (/^[a-f\d]{24}$/i.test(id)) abrirWeb('/?id=' + id); } },
        h('span', { class: 'que' }, h('b', null, t.quien), ' ', t.accion),
        t.sub ? h('span', { class: 'sub' }, t.sub) : null,
        h('small', null, hace(n.fecha)));
    }));
  }

  // ── Órdenes al agente de Nexa en la plataforma ──────────────────────────────
  // GET /nexus/agente y POST /nexus/agente/decisiones/:id/{revisar,deshacer}: solo responden a la cuenta del
  // dueño; para cualquier otra cuenta (o si el servidor aún no las tiene) esta parte no aparece.
  async function leerAgente() {
    const r = await api('/nexus/agente');
    S.agente = r.ok && r.d.ok && Array.isArray(r.d.pendientes) ? r.d : null;
    return S.agente;
  }
  const TXT_DECISION = { aprobar: 'aprobar', revisar: 'dejar en revisión', ocultar: 'ocultar', rechazar: 'rechazar' };
  async function abrirAgente() {
    const lista = h('div', { class: 'avisos', role: 'list' }, h('p', null, 'Un momento…'));
    const cabeza = h('p', null, '');
    const f = hoja(h('h3', null, 'Decisiones de Nexa'), cabeza, lista);
    f.classList.add('alta');
    const a = await leerAgente();
    if (!a) { lista.replaceChildren(h('p', null, 'No pude leer las decisiones de Nexa. Inténtalo otra vez.')); return; }
    cabeza.textContent = !a.encendido ? 'El agente está apagado.' : a.actua ? 'El agente está encendido y actúa.' : 'El agente está en modo observador: decide y registra, no ejecuta.';
    if (!a.pendientes.length) { lista.replaceChildren(h('p', null, 'Nada espera tu revisión.')); return; }
    lista.replaceChildren(...a.pendientes.slice(0, 30).map(d => {
      const fila = h('div', { class: 'decision', role: 'listitem' });
      const mandar = async (ruta, cuerpo, hecho) => {
        fila.querySelectorAll('button').forEach(b => { b.disabled = true; });
        const r = await api(`/nexus/agente/decisiones/${encodeURIComponent(d.id)}/${ruta}`, { metodo: 'POST', cuerpo });
        if (!r.ok) { fila.querySelectorAll('button').forEach(b => { b.disabled = false; }); tostada(r.d.error || 'No se pudo guardar. Inténtalo otra vez.'); return; }
        fila.replaceChildren(h('small', null, hecho));
        S.agente.pendientes = S.agente.pendientes.filter(x => x.id !== d.id);
      };
      fila.append(
        h('span', { class: 'que' }, h('b', null, String(d.titulo || 'Publicación')), d.autor ? ' de @' + d.autor : ''),
        h('span', { class: 'sub' }, `Nexa ${d.ejecutada && !d.deshecha ? 'decidió' : 'propone'} ${TXT_DECISION[d.decision] || d.decision}` + (d.confianza != null ? ` · ${Math.round(d.confianza * (d.confianza <= 1 ? 100 : 1))} % segura` : '')),
        (d.razones || []).length ? h('small', null, String(d.razones[0])) : null,
        h('div', { class: 'botones' },
          h('button', { class: 'secundario', type: 'button', onclick: () => mandar('revisar', { acuerdo: false }, 'Anotado: no estás de acuerdo.') }, 'No estoy de acuerdo'),
          d.ejecutada && !d.deshecha ? h('button', { class: 'secundario', type: 'button', onclick: () => mandar('deshacer', {}, 'Deshecho.') }, 'Deshacer') : null,
          h('button', { class: 'principal', type: 'button', onclick: () => mandar('revisar', { acuerdo: true }, 'Anotado: estás de acuerdo.') }, 'De acuerdo')));
      return fila;
    }));
  }

  // ── Manos: que Nexa use el teléfono ─────────────────────────────────────────
  function marcarManos() {
    const b = document.querySelector('.tel'), q = document.getElementById('q');
    if (b) { b.classList.toggle('activo', S.manos); b.setAttribute('aria-pressed', String(S.manos)); }
    if (q && !S.dictando) q.placeholder = S.manos ? 'Orden para tu teléfono' : 'Pregúntale a Nexa';
  }
  function alternarManos() {
    if (S.manos) { S.manos = false; marcarManos(); return; }
    if (!telefono().manos) { abrirManos(); return; }
    S.manos = true; marcarManos();
    tostada('Modo teléfono. Lo que envíes ahora es una orden para tu teléfono.');
  }
  let hojaManos = null;
  function abrirManos() {
    const activo = !!telefono().manos;
    const ejemplos = h('p', null, 'Prueba con: pon Soda Stereo en Spotify, envíale a mamá por WhatsApp que ya voy, llama a mamá, busca arepas en Google, ¿cuánta batería tengo?, sube el brillo, abre YouTube.');
    const e = telefono();
    const palanca = (cual, si, titulo, sub, alTocar) => {
      const i = h('span', { class: 'interruptor' + (si ? ' si' : ''), 'aria-hidden': 'true', dataset: { cual } });
      return h('button', { class: 'fila', type: 'button', role: 'switch', 'aria-checked': String(!!si), onclick: () => alTocar(!i.classList.contains('si'), i) }, h('span', null, titulo, h('small', null, sub)), i);
    };
    const directo = (quiere, i) => { i.classList.toggle('si', quiere); i.parentNode.setAttribute('aria-checked', String(quiere)); };
    hojaManos = activo
      ? hoja(h('h3', null, 'Nexa ya puede usar tu teléfono'),
          h('p', null, 'Toca el botón del teléfono junto al micrófono y dile qué hacer. Mientras trabaja verás una burbuja con el botón Parar.'), ejemplos,
          palanca('flotante', e.flotante, 'Botón de Nexa sobre otras apps', 'Un botón flotante para pedirle algo sin abrir esta app.', (q, i) => { T.flotante(q); directo(q, i); }),
          palanca('escucha', e.escucha, 'Activarla diciendo «nexa»', 'Experimental. El micrófono queda siempre encendido: gasta batería y Android muestra un aviso fijo.', q => T.escucha(q)),
          palanca('conversa', e.conversa !== false, 'Seguir oyendo entre órdenes', 'Después de una orden por voz, Nexa escucha unos segundos más sin que repitas «nexa». Se cierra con «gracias» o con silencio.', (q, i) => { T.voz('conversa', q); directo(q, i); }),
          palanca('sonidos', e.sonidos !== false, 'Tonos al escuchar', 'Un tono corto cuando Nexa empieza a oírte y otro cuando deja de oír.', (q, i) => { T.voz('sonidos', q); directo(q, i); }),
          palanca('interrumpir', !!e.interrumpir, 'Callarla hablándole encima', 'Experimental. Depende de que tu teléfono quite bien el eco; funciona mejor con audífonos.', (q, i) => { T.voz('interrumpir', q); directo(q, i); }),
          palanca('mensajes', !!e.mensajes, 'Leer mis mensajes', 'Para leerte en voz alta los mensajes de WhatsApp y WhatsApp Business sin abrir el chat, y responderlos. Se da en Android, en «Acceso a notificaciones»; Nexa solo mira las de WhatsApp.', () => T.ajustesMensajes()),
          palanca('camara', !!e.camara, 'Ver con la cámara', 'Para decirte de cuánto es un billete, leerte un papel o contarte qué tienes al frente. Las fotos no se guardan; el billete y el papel se leen dentro del teléfono.', (q, i) => { if (q) T.pedirCamara(); else { directo(true, i); tostada('Ese permiso se quita en los ajustes de Android, en Aplicaciones, Nexa.'); } }),
          palanca('ubicacion', !!e.ubicacion, 'Saber dónde estoy', 'Para decirte en qué dirección estás, guardar tu casa u otros lugares y abrirte la ruta. La dirección la averigua el teléfono: tu ubicación no pasa por Lurveta.', (q, i) => { if (q) T.pedirUbicacion(); else { directo(true, i); tostada('Ese permiso se quita en los ajustes de Android, en Aplicaciones, Nexa.'); } }),
          palanca('calendario', !!e.calendario, 'Citas en mi calendario', 'Los recordatorios y las citas que le dictas a Nexa se guardan en el teléfono y suenan solos. Con esto, las citas quedan además en tu calendario.', (q, i) => { if (q) T.pedirCalendario(); else { directo(true, i); tostada('Ese permiso se quita en los ajustes de Android, en Aplicaciones, Nexa.'); } }),
          palanca('contactos', e.contactos, 'Contactos y llamadas', 'Para escribirle o llamar a alguien por su nombre, y para decirte quién llama y contestar por voz.', (q, i) => { if (q) T.pedirContactos(); else { directo(true, i); tostada('Ese permiso se quita en los ajustes de Android, en Aplicaciones, Nexa.'); } }),
          h('button', { class: 'fila', type: 'button', onclick: () => T.ajustesManos() }, h('span', null, 'Apagarlo', h('small', null, 'Se apaga en la accesibilidad de Android, donde lo encendiste.'))))
      : hoja(h('h3', null, 'Que Nexa use tu teléfono'),
          h('p', null, 'Con la accesibilidad de Android encendida, Nexa puede leer la pantalla y tocar, escribir y deslizar en cualquier app cuando se lo pidas aquí.'),
          h('button', { class: 'fila', type: 'button', onclick: () => T.ajustesManos() }, h('span', null, '1. Abrir Accesibilidad', h('small', null, 'Busca Nexa y enciéndela. Si Android dice que es un ajuste restringido, haz el paso 2 y vuelve a este.'))),
          h('button', { class: 'fila', type: 'button', onclick: () => T.ajustesApp() }, h('span', null, '2. Abrir la ficha de Nexa', h('small', null, 'Toca los tres puntos de arriba y Permitir ajustes restringidos. Solo aparece en Android 13 o más nuevo, después de intentar el paso 1.'))));
    if (activo) hojaManos.classList.add('alta');
    hojaManos.dataset.activo = String(activo);
  }
  // La ayuda sale de la lista única de capacidades de la app (Capacidades.java); el texto fijo solo cubre un navegador
  const AYUDA_ORDENES = (T && typeof T.capacidades === 'function' && T.capacidades()) || '- abre WhatsApp, abre Lurveta, entra a YouTube\n- busca arepas en Google, busca Soda Stereo en YouTube\n- pon Soda Stereo en Spotify, pausa, siguiente\n- entra al chat de mamá, dile a mamá por WhatsApp que ya voy\n- llama a mamá, cuelga\n- sube el brillo, más bajito, silencio, brillo al 40\n- ¿cuánta batería tengo?, prende la linterna, pon una alarma a las 7\n- describe mi pantalla, lee la pantalla, traduce la pantalla\n- apaga la pantalla, toma una captura, apaga el celular';
  /** Manda una orden al teléfono. Devuelve una promesa con el turno ya resuelto (lo usa el modo conversación). */
  function enTelefono(texto, porVoz) {
    if (!telefono().manos) { S.manos = false; marcarManos(); abrirManos(); return Promise.resolve(null); }
    const turno = { q: texto, estado: 'pensando', manos: true, paso: '', porVoz: !!porVoz };
    S.turnos.push(turno); S.turnos = S.turnos.slice(-30);
    pintarHilo();
    if (!T.pedir(texto)) {
      Object.assign(turno, { estado: 'ok', texto: 'Ahora mismo no puedo usar el teléfono.\n\nRevisa que Nexa siga encendida en la accesibilidad de Android, o espera a que termine lo que está haciendo.', items: [], acciones: [] });
      pintarHilo();
      return Promise.resolve(turno);
    }
    return new Promise(listo => { S.tarea = { turno, listo }; });
  }
  function finTarea(d) {
    const t = S.tarea;
    if (!t) return;
    S.tarea = null;
    if (T) T.resultado();                                  // ya lo tenemos: que no se repita al volver a la app
    d = d || {};
    if (d.codigo === 'SESION') { t.listo(null); cerrarSesion('Tu sesión terminó. Entra otra vez.'); return; }
    const pasos = Array.isArray(d.pasos) ? d.pasos : [];
    const hechos = pasos.map(p => String((p && p.texto) || '')).filter(Boolean);
    const mensaje = String(d.mensaje || '').trim();
    // Solo el resultado, no la bitácora: el mensaje de Nexa; si algo falló, lo que falló (nunca «Hecho» delante); si salió, lo último
    const fallo = (pasos.filter(p => p && p.ok === false).map(p => String(p.texto || '')).filter(Boolean).pop()) || '';
    const punto = x => /\n/.test(x) || /[.!?…»:*)]$/.test(x) ? x : x + '.';
    const resultado = punto(mensaje || (d.ok ? (hechos[hechos.length - 1] || 'Hecho') : (fallo || hechos[hechos.length - 1] || 'No pude terminar')));
    const detalle = pasos.map(p => p && p.detalle).filter(Boolean).pop();
    let texto;
    if (d.codigo === 'SIN_CEREBRO') texto = 'Todavía no puedo pensar los pasos por mi cuenta.\n\nEsa parte va en el servidor de Lurveta y aún no está publicada. Mientras tanto entiendo órdenes directas como estas:\n\n' + AYUDA_ORDENES;
    else texto = detalle || resultado;
    Object.assign(t.turno, { estado: 'ok', texto, items: [], acciones: [], voz: detalle ? resultado : '' });   // con detalle en pantalla, en voz va la versión corta
    pintarHilo();
    // d.mudo: ya suena el audio que pidió oír, así que el resultado se muestra y no se dice encima
    if (!d.mudo && (S.leer || t.turno.porVoz) && !S.llamada && conVoz() && !document.hidden) { const id = leerTurno(t.turno); if (t.turno.porVoz) S.seguir = id; }
    t.listo(t.turno);
  }
  // Al volver a la app: avisos nuevos, una notificación tocada, el fin de una tarea o la accesibilidad recién encendida
  function alVolver() {
    if (!S.token) return;
    contarAvisos();
    if (!T) return;
    if (T.pendiente() === 'avisos' && !document.querySelector('.avisos')) abrirAvisos();
    if (S.tarea) { let r = null; try { r = JSON.parse(T.resultado() || 'null'); } catch (_) {} if (r) finTarea(r); }
    if (hojaManos && hojaManos.isConnected && hojaManos.dataset.activo === 'false' && telefono().manos) {
      hojaManos.remove(); hojaManos = null;
      S.manos = true; marcarManos();
      tostada('Listo. Nexa ya puede usar tu teléfono.');
    }
    if (S.manos && !telefono().manos) { S.manos = false; marcarManos(); }
  }

  // ── Modo conversación (por turnos) ──────────────────────────────────────────
  const TXT_ESTADO = { escuchando: 'Te escucho', pensando: 'Pensando…', hablando: 'Nexa habla', pausa: 'En pausa' };
  const AYUDA = { escuchando: 'Habla con normalidad. Cuando hagas una pausa, Nexa responde.', pensando: 'Cada turno cuenta como un mensaje de Nexa.', hablando: 'Toca el círculo para interrumpirla y hablar tú.', pausa: 'Toca el círculo para seguir hablando.' };
  let vista = null;
  function abrirLlamada() {
    if (!conDictado()) { tostada(ERR_OIDO['sin-servicio']); return; }
    if (S.enviando) { tostada('Nexa sigue con tu mensaje anterior.'); return; }
    if (S.dictando) { N.dejarDeEscuchar(); finDictado(); }
    callar();
    document.querySelectorAll('.tostada, .fondo').forEach(t => t.remove());
    S.llamada = { estado: 'pausa', dicho: '', silencios: 0 };
    const estado = h('div', { class: 'estado', role: 'status' }), dicho = h('div', { class: 'dicho' }), ayuda = h('div', { class: 'ayuda' });
    const orbe = h('button', { class: 'orbe', type: 'button', 'aria-label': 'Interrumpir o seguir hablando', onclick: () => {
      if (!S.llamada) return;
      if (S.llamada.estado === 'hablando') { callar(); escucharLlamada(); }
      else if (S.llamada.estado === 'pausa') { S.llamada.silencios = 0; escucharLlamada(); }
    } }, h('span', { class: 'nucleo' }, estrella(40)));
    vista = { caja: h('div', { class: 'llamada', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Conversación por voz con Nexa' },
      h('div', { class: 'marca' }, estrella(14), 'NEXA · CONVERSACIÓN'),
      h('div', { class: 'centro' }, orbe, estado, dicho),
      h('div', { class: 'abajo' }, ayuda, h('button', { class: 'colgar', type: 'button', 'aria-label': 'Terminar la conversación', onclick: () => finLlamada() }, svg(P.colgar, 30, '#fff')))), estado, dicho, ayuda, orbe };
    raiz.append(vista.caja);
    N.pantallaEncendida(true);
    try { history.pushState({ llamada: 1 }, ''); } catch (_) {}
    escucharLlamada();
  }
  function ponerEstado(e, dicho) {
    if (!S.llamada || !vista) return;
    S.llamada.estado = e;
    if (dicho != null) S.llamada.dicho = dicho;
    vista.caja.dataset.estado = e;
    vista.estado.textContent = TXT_ESTADO[e];
    vista.dicho.textContent = S.llamada.dicho;
    vista.ayuda.textContent = AYUDA[e];
    if (e !== 'escuchando') vista.orbe.style.setProperty('--nivel', '1');
  }
  function escucharLlamada() {
    if (!S.llamada) return;
    ponerEstado('escuchando', '');
    N.escuchar();
  }
  async function oidoLlamada(evento, d) {
    const L = S.llamada;
    if (!L || L.estado !== 'escuchando') return;
    if (evento === 'oido-nivel') { vista.orbe.style.setProperty('--nivel', (1 + 0.35 * (d.nivel || 0)).toFixed(2)); return; }
    if (evento === 'oido-parcial') { vista.dicho.textContent = d.texto || ''; return; }
    if (evento === 'oido-error') {
      if (d.codigo === 'silencio') { if (++L.silencios >= 2) ponerEstado('pausa', 'No te escuché.'); else N.escuchar(); return; }
      if (d.codigo === 'sin-permiso' || d.codigo === 'sin-servicio') { finLlamada(); tostada(ERR_OIDO[d.codigo]); return; }
      ponerEstado('pausa', ERR_OIDO[d.codigo] || ERR_OIDO.fallo); return;
    }
    if (evento !== 'oido-final') return;
    const texto = String(d.texto || '').trim();
    if (!texto) { if (++L.silencios >= 2) ponerEstado('pausa', 'No te escuché.'); else N.escuchar(); return; }
    L.silencios = 0;
    ponerEstado('pensando', texto);
    const turno = await preguntar(texto);
    if (!S.llamada) return;                         // colgó mientras Nexa pensaba
    if (!turno) { finLlamada(); return; }
    if (turno.estado !== 'ok') { ponerEstado('pausa', turno.error || 'Nexa no pudo responder.'); if (turno.code === 'IA_LIMITE' || turno.code === 'IA_SIN_LURS') finLlamada(); return; }
    const hablado = paraVoz(turno);
    ponerEstado('hablando', hablado.length > 320 ? hablado.slice(0, 320) + '…' : hablado);
    if (!conVoz()) { ponerEstado('pausa', hablado); return; }
    const id = nuevoId(); S.hablando = id; turno.vozId = id;
    N.hablar(hablado, id);
  }
  function finLlamada(sinHistoria) {
    if (!S.llamada) return;
    S.llamada = null;
    if (N) { N.dejarDeEscuchar(); N.callar(); N.pantallaEncendida(false); }
    S.hablando = null;
    if (vista) { vista.caja.remove(); vista = null; }
    if (!sinHistoria && history.state && history.state.llamada) { try { history.back(); } catch (_) {} }
    pintarHilo();
  }
  // El botón Atrás de Android cierra la conversación o el menú antes de salir de la app
  window.addEventListener('popstate', () => { if (S.llamada) finLlamada(true); document.querySelectorAll('.fondo').forEach(f => f.remove()); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) alVolver(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S.dictando) finDictado(); if (S.llamada && S.llamada.estado !== 'pensando') { callar(); if (N) N.dejarDeEscuchar(); ponerEstado('pausa', ''); } else callar(); } });

  // ── Arranque ────────────────────────────────────────────────────────────────
  if (S.token) { sincronizar(); pintarChat(); cargarHistorial(); alVolver(); } else pintarEntrar('');
})();
