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
 * Todo lo que llega del servidor se pinta como texto (createElement/textContent): nada de innerHTML.
 */
(function () {
  'use strict';
  const API = 'https://api.lurveta.com';
  const WEB = 'https://lurveta.com';
  const N = window.NexaNativo || null;                    // null en un navegador: la app funciona sin voz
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
  };
  const estrella = tam => svg(P.nexa, tam, '#B3A8FF');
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
  };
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
    S.token = ''; S.turnos = []; S.cargado = false; S.cuota = null;
    guardado.poner('nexa_token', '');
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
    return { lead: plano(lead).replace(/:$/, '.'), bloques: cuerpo };
  }
  // Negrita, cursiva y código en línea → nodos. Los enlaces quedan como texto: la app no abre lo que venga en una respuesta.
  function enLinea(t) {
    const frag = document.createDocumentFragment();
    const re = /`([^`\n]+)`|\*\*([^*\n]+?)\*\*|__([^_\n]+?)__|\[([^\]\n]+)\]\([^)\s]+\)|\*([^*\s][^*\n]*?)\*/g;
    const s = String(t || '');
    let ult = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > ult) frag.append(s.slice(ult, m.index));
      if (m[1] != null) frag.append(h('code', null, m[1]));
      else if (m[2] != null || m[3] != null) frag.append(h('strong', null, m[2] || m[3]));
      else if (m[4] != null) frag.append(m[4]);
      else frag.append(h('em', null, m[5]));
      ult = re.lastIndex;
    }
    if (ult < s.length) frag.append(s.slice(ult));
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
    S.hablando = null; marcarOir();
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
    if (evento === 'voz-fin') {
      if (d.id !== S.hablando) return;
      S.hablando = null; marcarOir();
      if (S.llamada && S.llamada.estado === 'hablando') escucharLlamada();
      return;
    }
    if (S.llamada) return oidoLlamada(evento, d);
    if (!S.dictando) return;
    const campo = document.getElementById('q');
    if (evento === 'oido-parcial' && campo) campo.value = d.texto || '';
    else if (evento === 'oido-final') { if (campo && d.texto) campo.value = d.texto; finDictado(); if (campo) campo.focus(); }
    else if (evento === 'oido-error') { finDictado(); if (d.codigo !== 'silencio') tostada(ERR_OIDO[d.codigo] || ERR_OIDO.fallo); }
  };
  function dictar() {
    if (S.dictando) { N.dejarDeEscuchar(); finDictado(); return; }
    if (!conDictado()) { tostada(ERR_OIDO['sin-servicio']); return; }
    callar();
    S.dictando = true; marcarDictado();
    N.escuchar();
  }
  function finDictado() { S.dictando = false; marcarDictado(); }
  function marcarDictado() {
    const c = document.querySelector('.compositor'), m = document.querySelector('.mic'), q = document.getElementById('q');
    if (c) c.classList.toggle('dictando', S.dictando);
    if (m) { m.classList.toggle('activo', S.dictando); m.setAttribute('aria-pressed', String(S.dictando)); }
    if (q) q.placeholder = S.dictando ? 'Te escucho…' : 'Pregúntale a Nexa';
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
    const form = h('form', { class: 'compositor', onsubmit: e => { e.preventDefault(); if (S.dictando) { N.dejarDeEscuchar(); finDictado(); } const t = q.value; q.value = ''; preguntar(t); } },
      estrella(16), h('label', { class: 'solo-lector', for: 'q' }, 'Escríbele a Nexa'), q, mic,
      h('button', { class: 'mandar', type: 'submit', 'aria-label': 'Preguntar a Nexa' }, svg(P.up, 18)));
    raiz.replaceChildren(
      h('div', { class: 'halo', 'aria-hidden': 'true' }),
      h('header', { class: 'barra' },
        h('div', { class: 'titulo' }, h('b', null, estrella(14), 'NEXA'), h('span', null, S.usuario ? '@' + S.usuario : '')),
        N ? h('button', { class: 'redondo', type: 'button', 'aria-label': 'Hablar con Nexa en modo conversación', onclick: abrirLlamada }, svg(P.hablar, 20)) : null,
        h('button', { class: 'redondo', type: 'button', 'aria-label': 'Opciones', onclick: abrirMenu }, svg(P.menu, 20))),
      hilo,
      h('footer', { class: 'pie-chat' }, form, h('p', { class: 'cuota', id: 'cuota' })));
    pintarHilo();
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
    if (t.estado === 'pensando') caja.append(h('div', { class: 'pensando', role: 'status' }, 'Nexa está pensando', h('span', { class: 'puntos' }, h('span', { class: 'punto' }), h('span', { class: 'punto' }), h('span', { class: 'punto' }))));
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
        h('img', { class: 'sube', src: 'nucleo.webp', alt: '', width: '880', height: '684' }),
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
  }
  /** Manda un mensaje a Nexa. Devuelve el turno ya resuelto (lo usa el modo conversación). */
  async function preguntar(q) {
    const texto = String(q || '').trim().slice(0, 1500);
    if (!texto || S.enviando) return null;
    callar();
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
    if (turno.estado === 'ok' && S.leer && !S.llamada && conVoz()) leerTurno(turno);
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
      h('button', { class: 'fila', type: 'button', onclick: () => { f.remove(); confirmarNueva(); } }, h('span', null, 'Nueva conversación', h('small', null, 'Nexa olvida lo que hablaron hasta ahora.'))),
      h('button', { class: 'fila', type: 'button', onclick: () => { f.remove(); abrirWeb('/'); } }, h('span', null, 'Abrir Lurveta', h('small', null, 'Planes, tu perfil y tus publicaciones están en la web.'))),
      h('button', { class: 'fila peligro', type: 'button', onclick: () => { f.remove(); cerrarSesion(''); } }, h('span', null, 'Cerrar sesión', h('small', null, S.usuario ? '@' + S.usuario : ''))));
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
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S.dictando) finDictado(); if (S.llamada && S.llamada.estado !== 'pensando') { callar(); if (N) N.dejarDeEscuchar(); ponerEstado('pausa', ''); } else callar(); } });

  // ── Arranque ────────────────────────────────────────────────────────────────
  if (S.token) { pintarChat(); cargarHistorial(); } else pintarEntrar('');
})();
