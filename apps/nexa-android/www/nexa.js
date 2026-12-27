/* Nexa para Android — la interfaz, con el diseño Órbita (www/orbita/).
 *
 * Las pantallas son de Órbita: solo dibujan y avisan qué se tocó. Este archivo es quien habla con el servidor y con el
 * teléfono, y decide qué pantalla va en cada momento.
 *
 * Servidor: la misma API de la web (https://api.lurveta.com): /auth/login, /nexus/chat, /nexus/historial, avisos y agente.
 * La sesión es el token Bearer que da /auth/login a las apps instaladas y se guarda solo en este teléfono. La contraseña
 * no se guarda.
 *
 * Voz (window.NexaNativo, VozNexa.java): dictado con el reconocimiento de voz del teléfono y lectura con su motor de voz.
 * Hablar es lo principal: después de cada pregunta de Nexa el micrófono se abre solo, y los botones siguen ahí.
 *
 * Teléfono (window.NexaTelefono, TelefonoNexa.java): con la accesibilidad encendida, lo que se escribe o se dice es una
 * orden. Las directas las entiende la parte nativa (Ordenes.java) sin salir del teléfono. Un mensaje para alguien pasa
 * primero por «antes de enviar»: Nexa lo lee, cuenta 3 segundos y solo entonces sale; «espera» lo detiene.
 *
 * Todo lo que llega del servidor se pinta como texto: nada de innerHTML.
 */
(function () {
  'use strict';
  const O = window.Orbita, P = O.pantallas, h = O.h;
  const API = 'https://api.lurveta.com';
  const WEB = 'https://lurveta.com';
  const N = window.NexaNativo || null;                    // null en un navegador: la app funciona sin voz
  const T = window.NexaTelefono || null;                  // null en un navegador: sin avisos de Android ni manos
  const raiz = document.getElementById('app');
  const escena = O.escena(raiz);
  /** La versión pública (0.7): con los planes, los límites y cada permiso a su tiempo. La de prueba sigue como siempre. */
  const PUB = !!(T && typeof T.publica === 'function' && T.publica() === true);

  // ── Utilidades ──────────────────────────────────────────────────────────────
  const guardado = {
    leer: k => { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } },
    poner: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (_) {} },
  };
  const json = (t, si) => { try { const v = JSON.parse(t || ''); return v == null ? si : v; } catch (_) { return si; } };
  // La sesión: en el teléfono la guarda cifrada la parte nativa y aquí no queda copia. Lo que la 0.5 dejó en claro se
  // pasa a la parte nativa una vez y se borra. En un navegador (pruebas de interfaz) sigue en el almacenamiento local.
  const cofre = !!(T && typeof T.sesionGuardada === 'function');
  const sesionInicial = () => {
    if (!cofre) return { token: guardado.leer('nexa_token'), usuario: guardado.leer('nexa_usuario') };
    const viejo = guardado.leer('nexa_token');
    if (viejo) { T.sesion(viejo, guardado.leer('nexa_usuario')); guardado.poner('nexa_token', ''); }
    const s = json(T.sesionGuardada(), {});
    return { token: s.token || '', usuario: s.usuario || guardado.leer('nexa_usuario') };
  };
  const guardaSesion = () => {
    guardado.poner('nexa_usuario', S.usuario);
    if (cofre) { T.sesion(S.token, S.usuario); guardado.poner('nexa_token', ''); } else guardado.poner('nexa_token', S.token);
  };
  const mayus = t => { t = String(t || '').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
  const llano = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  function tostada(texto) {
    document.querySelectorAll('.tostada').forEach(t => t.remove());
    if (!texto) return;
    const t = h('div', { class: 'tostada', role: 'status' }, String(texto));
    raiz.append(t);
    setTimeout(() => t.remove(), 3600);
  }
  function abrirWeb(ruta) {
    const url = WEB + (ruta || '/');
    if (N && N.abrir(url)) return;
    try { window.open(url, '_blank', 'noopener'); } catch (_) {}
  }
  // La altura sigue al teclado (visualViewport)
  function alto() {
    const v = window.visualViewport;
    document.documentElement.style.setProperty('--alto', (v ? v.height : window.innerHeight) + 'px');
    if (v && v.offsetTop) window.scrollTo(0, 0);
  }
  if (window.visualViewport) { window.visualViewport.addEventListener('resize', alto); window.visualViewport.addEventListener('scroll', alto); }
  window.addEventListener('resize', alto); alto();
  /** La letra del teléfono está agrandada: el inicio y «antes de enviar» pasan a su versión grande. */
  let grandeYa = null;
  const letraGrande = () => {
    if (grandeYa != null) return grandeYa;
    const s = h('span', { class: 'sonda' }, 'M');
    document.body.append(s); grandeYa = s.offsetHeight >= 128; s.remove();
    return grandeYa;
  };

  // ── Lectura clara y tamaño de letra ─────────────────────────────────────────
  // En el teléfono las guarda la parte nativa (las usan también la burbuja, las hojas y el mensaje del día) y ella pone
  // el tamaño, sumado al del teléfono. En un navegador quedan aquí. Gratis en todos los planes: es para poder leer.
  const TAMANOS = [100, 115, 130, 150], nativa = !!(T && typeof T.lectura === 'function' && T.lectura());
  const lectura = () => {
    const l = nativa ? json(T.lectura(), {}) : { si: guardado.leer('nexa_clara') === '1', tam: guardado.leer('nexa_letra') || (guardado.leer('nexa_clara') === '1' ? 1 : 0) };
    return { si: !!l.si, tam: Math.max(0, Math.min(3, Number(l.tam) || 0)) };
  };
  function ponLectura() {
    const l = lectura();
    escena.clara(l.si); document.documentElement.classList.toggle('nx-clara', l.si);
    if (!nativa) document.documentElement.style.setProperty('-webkit-text-size-adjust', TAMANOS[l.tam] + '%');
    grandeYa = null;
    if (escena.actual && escena.actual.lectura) escena.actual.lectura(l);
    return l;
  }
  function cambiaLectura(si) {
    if (nativa) T.lecturaClara(si);
    else { guardado.poner('nexa_clara', si ? '1' : ''); if (si && guardado.leer('nexa_letra') === '0') guardado.poner('nexa_letra', ''); }
    ponLectura();
  }
  function cambiaTamano(i) { if (nativa) T.tamanoLetra(i); else guardado.poner('nexa_letra', String(i)); ponLectura(); }

  // ── Estado ──────────────────────────────────────────────────────────────────
  const S = {
    ...sesionInicial(),
    turnos: [],              // la conversación de ahora: { de: 'tu'|'nexa', txt, filas? }
    viejos: [],              // lo último que se habló antes de abrir la app (del servidor)
    cuota: null,
    leer: guardado.leer('nexa_leer') !== '0',     // leer cada respuesta en voz alta: encendido mientras la persona no lo apague
    lista: guardado.leer('nexa_lista') === '1',   // inicio en lista, sin dial
    noLeidas: 0,             // avisos sin leer (campana)
    agente: null,            // lo que el agente de Nexa decidió en la plataforma (solo la cuenta del dueño lo recibe)
    tarea: null,             // { texto, porVoz, pant, pasos, hechos } mientras Nexa usa el teléfono
    espera: null,            // { tipo, falta }: la pregunta que el teléfono dejó pendiente; lo siguiente que se diga la contesta
    pensando: null,          // el turno «Pensando…» mientras llega la respuesta
    ultima: '',              // la última orden
    enviando: false,
  };
  const telefono = () => json(T && T.estado(), {});
  const conManos = () => !!(T && telefono().manos);
  const sincronizar = () => { if (T) T.sesion(S.token, S.usuario); };
  const entiende = t => (T && typeof T.entender === 'function' ? json(T.entender(t), {}) : {});
  const persona = (nombre, app) => (T && typeof T.persona === 'function' ? json(T.persona(nombre, app || ''), {}) : {});
  let sec = 0;
  const nuevoId = () => 'n' + (++sec).toString(36) + Date.now().toString(36).slice(-5);
  const pon = (de, txt, mas) => { const t = Object.assign({ de, txt: String(txt || '') }, mas || {}); S.turnos.push(t); S.turnos = S.turnos.slice(-40); return t; };
  /** Lo último que dijo se quita de la conversación (una frase de ayuda no se guarda). */
  const quitaDicho = txt => { for (let i = S.turnos.length - 1; i >= 0; i--) if (S.turnos[i].de === 'tu' && S.turnos[i].txt === txt) { S.turnos.splice(i, 1); break; } S.ultima = ''; };
  // Un aviso que deja sin respuesta termina con el número de emergencias del país del teléfono, una sola vez. En voz va primero: así lo
  // último que suena no es el 123, que el micrófono, al abrirse, podría tomar por un pedido
  const urgente = () => (T && typeof T.avisoEmergencia === 'function' && T.avisoEmergencia()) || 'Si estás en peligro, busca el número de emergencias de tu país.';
  const URGENTE = /\s*Si estás en peligro, [^.]*\.\s*$/, VIEJA = /Si es una emergencia[^.]*, llama (?:también )?al [^.]*\./g;
  const conNumero = txt => { const t = txt.replace(VIEJA, () => urgente()); return URGENTE.test(t) ? t : `${t.replace(/([^.!?…])$/, '$1.')} ${urgente()}`; };
  const numeroEnVoz = txt => { const t = txt.replace(VIEJA, () => urgente()), m = URGENTE.exec(t); return `${m ? m[0].trim() : urgente()} ${t.replace(URGENTE, '')}`; };
  const quitaPensando = () => { if (S.pensando) { S.turnos = S.turnos.filter(t => t !== S.pensando); S.pensando = null; } };

  // ── API ─────────────────────────────────────────────────────────────────────
  async function api(ruta, { metodo = 'GET', cuerpo, ms = 15000, sinSesion = false } = {}) {
    if (PUB && S.token && !sinSesion && !rutaLibre(ruta, metodo) && !terminosHechos()) {      // 0.7: sin los Términos aceptados no sale nada al servidor
      return { ok: false, status: 428, d: { code: 'TERMINOS_PENDIENTES', error: 'Para eso falta que aceptes los Términos. Ábreme y te los leo.' } };
    }
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const cab = {};
      if (cuerpo) cab['Content-Type'] = 'application/json';
      if (S.token && !sinSesion) cab.Authorization = 'Bearer ' + S.token;
      // 0.6.7: la versión va en la dirección y no en una cabecera, para no cambiar lo que el servidor de hoy acepta (CORS)
      const v = (T && typeof T.version === 'function' ? (ruta.includes('?') ? '&' : '?') + 'nexa_v=' + encodeURIComponent(String(T.version())) : '') + (PUB ? '&nexa_c=publica' : '');
      const r = await fetch(API + ruta + v, { method: metodo, headers: cab, body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: ctl.signal, cache: 'no-store', credentials: 'omit' });
      const d = await r.json().catch(() => ({}));
      if (r.status === 426 && d.code === 'ACTUALIZACION_REQUERIDA' && T && typeof T.actualizacionRequerida === 'function') T.actualizacionRequerida(JSON.stringify(d));
      return { ok: r.ok, status: r.status, d };
    } catch (e) {
      return { ok: false, status: 0, d: { error: e.name === 'AbortError' ? 'Tardó demasiado. Inténtalo otra vez.' : 'Sin conexión. Revisa tu internet e inténtalo otra vez.' } };
    } finally { clearTimeout(t); }
  }
  const SESION_FIN = ['NO_TOKEN', 'SESSION_REVOKED', 'TOKEN_EXPIRED', 'TOKEN_INVALID'];
  function cerrarSesion(mensaje) {
    callar(); dejaDeOir();
    S.tarea = null; S.espera = null; S.pensando = null; S.enviando = false;
    // Cerrarla de verdad: el servidor deja de aceptar ese pase. En el teléfono lo avisa la parte nativa; sin ella, desde aquí.
    if (S.token && !T && !mensaje) api('/auth/logout', { metodo: 'POST', ms: 8000 }).catch(() => {});
    S.token = ''; S.turnos = []; S.viejos = []; S.cuota = null; S.noLeidas = 0; S.agente = null;
    guardado.poner('nexa_token', ''); guardado.poner('nexa_terminos', ''); terminosYa = false; tm = null; terminosTecla(false); tmPantalla(false);
    // «Tu sesión terminó» que llega de otro servidor (solo en la versión de prueba) no borra la sesión del teléfono
    if (T && (!mensaje || typeof T.mismoServidor !== 'function' || T.mismoServidor() !== false)) T.cerrarSesion();
    verEntrar(mensaje || '');
  }

  // ── Texto de Nexa: del Markdown del servidor a texto llano. Los enlaces quedan como texto: la app no abre lo que venga en una respuesta ──
  const plano = x => String(x || '').replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*([^*\s][^*\n]*?)\*/g, '$1').replace(/\*{2,}/g, '').trim();
  function parrafos(t) {
    const out = [];
    let codigo = false;
    for (const l of String(t || '').replace(/\r\n?/g, '\n').split('\n')) {
      if (/^\s*```/.test(l)) { codigo = !codigo; continue; }
      if (codigo) { if (l.trim()) out.push(l); continue; }
      if (!l.trim() || /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(l) || /^\s*\|[\s:|-]+\|\s*$/.test(l)) continue;
      const enc = l.match(/^\s*#{1,6}\s+(.+)$/), ul = l.match(/^\s*[-•*+]\s+(.+)$/), ol = l.match(/^\s*(\d{1,3})[.)]\s+(.+)$/);
      if (enc) out.push(plano(enc[1]));
      else if (ul) out.push('• ' + plano(ul[1]));
      else if (ol) out.push(ol[1] + '. ' + plano(ol[2]));
      else if (/^\s*\|.*\|\s*$/.test(l)) out.push(l.trim().replace(/^\||\|$/g, '').split('|').map(c => plano(c)).filter(Boolean).join(' · '));
      else out.push(plano(l));
    }
    return out.filter(Boolean);
  }
  const paraPantalla = t => parrafos(t).join('\n');
  /** Lo que se dice en voz alta: sin formato, sin enlaces y sin bloques de código. */
  function paraVoz(t, items) {
    const trozos = [];
    let codigo = false;
    for (const l of String(t || '').replace(/\r\n?/g, '\n').split('\n')) {
      if (/^\s*```/.test(l)) { if (!codigo) trozos.push('Te dejé el código en la pantalla.'); codigo = !codigo; continue; }
      if (codigo || !l.trim() || /^\s*(?:-{3,}|\*{3,}|_{3,}|\|[\s:|-]+\|)\s*$/.test(l)) continue;
      const x = plano(l.replace(/^\s*(?:#{1,6}|[-•*+]|\d{1,3}[.)])\s+/, '')).replace(/[;,:]+$/, '');
      if (x) trozos.push(/[.!?…]$/.test(x) ? x : x + '.');
    }
    const n = (items || []).length;
    if (n) trozos.push(`Te dejé ${n} resultado${n === 1 ? '' : 's'} en la pantalla.`);
    return trozos.join(' ').replace(/https?:\/\/\S+/g, 'un enlace').slice(0, 2400);
  }

  // ── Voz ─────────────────────────────────────────────────────────────────────
  const conVoz = () => !!(N && N.vozDisponible());
  const conDictado = () => !!(N && N.dictadoDisponible());
  let vozId = null, vozFin = null;
  /** Dice el texto. Resuelve true cuando terminó de decirlo; false si no pudo o lo callaron. */
  function di(texto) {
    callar();
    texto = String(texto || '').trim();
    if (!conVoz() || !texto) return Promise.resolve(false);
    return new Promise(ok => { vozId = nuevoId(); vozFin = ok; N.hablar(texto.slice(0, 2400), vozId); });
  }
  function callar() {
    const f = vozFin, habia = vozId;
    vozId = null; vozFin = null;
    if (N && habia) N.callar();
    if (f) f(false);
  }
  const ERR_OIDO = {
    'sin-permiso': 'Para hablarle a Nexa hay que permitir el micrófono. Puedes activarlo en los ajustes de Android, en Aplicaciones, Nexa, Permisos.',
    'sin-servicio': 'Este teléfono no tiene activo el reconocimiento de voz de Android.',
    red: 'El reconocimiento de voz necesita conexión y no respondió.',
    ocupado: 'El micrófono está ocupado. Inténtalo otra vez.',
    fallo: 'No pude escucharte. Inténtalo otra vez.',
  };
  let oidor = null;        // quien recibe lo que oye el micrófono: { parcial, final, error, nivel, listo }
  /** Abre el micrófono para `o`. Solo hay un oyente a la vez. */
  function oye(o) {
    dejaDeOir();
    if (!conDictado()) { if (o.error) o.error('sin-servicio'); return false; }
    oidor = o;
    N.escuchar();
    return true;
  }
  function dejaDeOir() { if (oidor) { oidor = null; if (N) N.dejarDeEscuchar(); } }
  // «gracias» o «eso es todo» cierran la conversación abierta sin gastar un mensaje
  const CIERRE = /^(?:(?:no|ya|listo|ok|okay|bueno|vale|perfecto) )*(?:gracias|muchas gracias|mil gracias|eso es todo|eso era todo|nada mas|ya no mas|es todo|seria todo|chao|adios|hasta luego|ya|listo|ok|okay|vale|perfecto|no|nada)(?: nexa)?$/;

  // Avisos de VozNexa.java y TelefonoNexa.java
  let pidioAvisos = false;
  window.__nexaNativo = (evento, d) => {
    d = d || {};
    if (evento === 'voz-fin') { if (d.id && d.id === vozId) { const f = vozFin; vozId = null; vozFin = null; if (f) f(true); } return; }
    if (evento === 'manos-paso') return pasoTarea();
    if (evento === 'manos-fin') return finTarea(d);
    if (evento === 'pendiente') return alVolver();
    if (evento === 'compra-vuelta') return volvioDePagar(String(d.id || ''), !!d.no);
    if (evento === 'datos-borrados') return datosBorrados(!!d.cuenta);
    if (evento === 'lectura') return void ponLectura();
    if (evento === 'terminos-tecla') return teclaDeTerminos(d);
    if (evento === 'terminos-documento') { if (tm && tm.pantalla === 'doc' && tm.doc === d.id && tm.docPon) tm.docPon(Array.isArray(d.parrafos) ? d.parrafos.map(String) : []); return; }
    if (evento === 'creacion') { quitaPensando(); const t = String(d.texto || ''); if (!t) return; pon('nexa', t); return verConversacion({ texto: t, mudo: !S.leer }); }
    if (evento === 'apoyo-habla') return escuchar();
    if (evento === 'encargos' || evento === 'encargo-tocado') return encargosCambio(d);
    if (evento === 'avisos-permiso' || evento === 'telefono-permiso') {
      if (!d.ok && evento === 'avisos-permiso' && pidioAvisos) tostada('Android no deja mostrar notificaciones de Nexa. Puedes permitirlas en Ajustes, Aplicaciones, Nexa.');
      if (!d.ok && d.cual === 'escucha') tostada('Sin el micrófono no puedo oír «nexa».');
      pidioAvisos = false;
      return repinta();
    }
    if (evento === 'emergencia') {
      if (d.dicho) { tostada(String(d.dicho)); if (S.leer) di(String(d.dicho)); }
      if (en('ay-contactos') || en('ay-agregar')) verContactos({ callada: true }); else repinta();
      return;
    }
    if (evento === 'emergencia-elegido') return verAgregar(d);
    const o = oidor;
    if (!o) return;
    if (evento === 'oido-listo') { if (o.listo) o.listo(); }
    else if (evento === 'oido-parcial') { if (o.parcial) o.parcial(String(d.texto || '')); }
    else if (evento === 'oido-nivel') { if (o.nivel) o.nivel(+d.nivel || 0); }
    else if (evento === 'oido-final') { oidor = null; o.final(String(d.texto || '').trim()); }
    else if (evento === 'oido-error') { oidor = null; if (o.error) o.error(String(d.codigo || 'fallo')); }
  };

  // ── La escena ───────────────────────────────────────────────────────────────
  const en = nombre => !!(escena.actual && escena.actual.nodo.dataset.pantalla === nombre);
  let repintar = null;      // cómo volver a dibujar la pantalla actual con datos frescos (al volver a la app o cambiar un permiso)
  const repinta = () => { if (repintar) repintar(); };
  let fuera = false;        // hay una pantalla encima del inicio: el botón Atrás de Android vuelve al inicio
  /** Pone una pantalla. `de`: cómo volver a dibujarla. `casa`: es el inicio (o la entrada), de ahí Atrás sale de la app. */
  // 0.6, punto 27: las pantallas de la contraseña y del código no se dejan capturar ni grabar; todas las demás sí
  const seguro = si => { try { if (T && T.seguro) T.seguro(!!si); } catch (_) {} };
  function ir(p, { foco, de, casa, secreta } = {}) {
    seguro(secreta);
    repintar = de || null;
    if (!casa && !fuera) { fuera = true; try { history.pushState({ nexa: 1 }, ''); } catch (_) {} }
    if (casa) fuera = false;
    return escena.ir(p, { foco });
  }
  window.addEventListener('popstate', () => { if (!fuera) return; fuera = false; callar(); dejaDeOir(); if (S.token) verInicio(); });
  // El botón Atrás de Android lo pregunta la app: vale también cuando a la pantalla se llegó hablando, sin tocar nada (el navegador, sin un toque, se salta ese paso)
  window.nexaAtras = () => { if (!fuera) return false; fuera = false; callar(); dejaDeOir(); if (S.token) verInicio(); return true; };
  /** Las acciones de la cabecera y del campo de abajo, iguales en todas las pantallas. */
  const base = () => ({
    pendientes: S.noLeidas > 0 || !!(S.agente && S.agente.pendientes.length),
    avisos: () => verAvisos(), ajustes: () => verAjustes(),
    escribir: () => verEscribir(), hablar: () => escuchar(),
  });
  const verCasa = () => (S.turnos.length ? verConversacion() : verInicio());

  /**
   * Dice `texto` y se queda escuchando en la franja de la pantalla `p` (la tienen las pantallas que preguntan).
   * `acciones`: qué hacer con cada respuesta que la pantalla entiende («sí», «borra», «en diez minutos»); `acciones.otra(texto)`
   * puede resolver lo demás; si no, lo dicho es una orden normal.
   */
  async function conversar(p, { texto = '', acciones = {}, porVoz = false, mudo = false, alCerrar } = {}) {
    const oido = p.oido, dice = !!(texto && !mudo && conVoz() && (porVoz || S.leer));
    if (!oido) { if (dice) di(texto); return; }
    const escucha = () => {
      if (escena.actual !== p) return;
      callar();
      oido.estado('oye');
      const bien = oye({
        parcial: t => oido.oye(t), nivel: v => oido.nivel(v),
        final: t => {
          oido.oye('');
          if (!t) return oido.estado('pausa');
          const k = p.pregunta ? O.conversa.entiende(p.pregunta, t, '') : null;
          if (k && acciones[k]) return acciones[k](t);
          if (acciones.otra && acciones.otra(t)) return;
          if (!S.espera && CIERRE.test(llano(t))) return (alCerrar || verCasa)();
          pedido(t, { porVoz: true });
        },
        error: c => { oido.estado('pausa'); if (c !== 'silencio') tostada(ERR_OIDO[c] || ERR_OIDO.fallo); else if (alCerrar && !p.pregunta) alCerrar(); },
      });
      if (!bien) oido.estado('pausa');
    };
    p.escucha = escucha;
    if (dice) { oido.estado('habla'); await di(texto); if (escena.actual !== p) return; }
    if ((porVoz || p.pregunta) && conDictado() && telefono().conversa !== false) escucha(); else oido.estado('pausa');
  }
  /** Para las acciones de una pantalla que pregunta: tocar la franja abre el micrófono. */
  const conOido = (ac, ref) => Object.assign(ac, { oir: () => { const p = ref(); if (p && p.escucha) p.escucha(); } });

  // ── Entrar ──────────────────────────────────────────────────────────────────
  function verEntrar(mensaje) {
    let ocupado = false;
    const p = P.entrar({ usuario: S.usuario, error: mensaje || '', aviso: urgente() }, {
      crear: () => abrirWeb('/login.html'), ayuda: PUB ? () => pedirAyudaSinAceptar() : null,
      entrar: async ({ usuario, clave }) => {
        if (ocupado) return;
        if (!usuario || !clave) return p.error('Escribe tu usuario o correo y tu contraseña.');
        ocupado = true; p.error('');
        const r = await entrarCon(usuario, clave, '');
        ocupado = false;
        if (r === true) return;
        if (r && r.dosPasos) return verCodigo(usuario, clave);
        p.error(r);
      },
    });
    ir(p, { casa: true, secreta: true });
  }
  /** → true si entró, { dosPasos } si la cuenta pide el código, o el texto del error. */
  async function entrarCon(usuario, clave, codigo) {
    const r = await api('/auth/login', { metodo: 'POST', sinSesion: true, cuerpo: Object.assign({ usuario, password: clave }, codigo ? { token2fa: codigo } : {}) });
    if (r.ok && r.d.token) {
      S.token = r.d.token; S.usuario = r.d.usuario || usuario;
      guardaSesion();
      sincronizar();
      empezar(true);
      return true;
    }
    if (r.d.require2FA && !codigo) return { dosPasos: true };
    return r.d.error || (r.status === 429 ? 'Demasiados intentos. Espera unos minutos.' : codigo ? 'Código incorrecto. Inténtalo otra vez.' : 'No se pudo entrar. Inténtalo otra vez.');
  }
  // La contraseña solo vive en memoria mientras se escribe el código; no se guarda en ningún lado
  function verCodigo(usuario, clave) {
    let ocupado = false;
    const p = P.codigo({}, { entrar: async codigo => {
      if (ocupado || String(codigo || '').length < 6) return;
      ocupado = true;
      const r = await entrarCon(usuario, clave, String(codigo));
      ocupado = false;
      if (r !== true) { tostada(typeof r === 'string' ? r : 'Código incorrecto. Inténtalo otra vez.'); p.pon(''); }
    } });
    ir(p, { secreta: true });
  }
  /** Con sesión: el historial, la cuota y los avisos; la primera vez, los permisos. */
  let terminosYa = false;
  function empezar(recien) {
    if (PUB && !terminosYa) {
      // Lámina 9: aceptar va antes del micrófono y de todo lo demás. Si esta sesión ya aceptó, no se espera al servidor
      // (sin internet entra normal); se vuelve a consultar al llegar a Inicio y, si cambiaron, se preguntan ahí
      if (terminosHechos()) { terminosYa = true; S.terminosVisto = 0; }
      else return verTerminos(() => { terminosYa = true; empezar(recien); });
    }
    if (PUB && !guardado.leer('nexa_micro')) verMicro();          // pública: lo primero que se elige es cuándo te oye, y los permisos salen con cada función
    else if (recien && !PUB && T && !telefono().manos && !guardado.leer('nexa_pasos')) { guardado.poner('nexa_pasos', '1'); verPermisos(); }
    else verInicio();
    cargarHistorial();
    if (PUB) retomarCompra();
  }
  async function cargarHistorial() {
    const r = await api('/nexus/historial');
    if (r.status === 401 && SESION_FIN.includes(r.d.code)) return cerrarSesion('Tu sesión terminó. Entra otra vez.');
    if (r.ok && Array.isArray(r.d.historial)) {
      const turnos = [];
      for (const m of r.d.historial.slice(-16)) {
        const txt = m.rol === 'assistant' ? paraPantalla(m.texto) : String(m.texto || '').trim();
        if (txt && (m.rol === 'user' || m.rol === 'assistant')) turnos.push({ de: m.rol === 'user' ? 'tu' : 'nexa', txt });
      }
      while (turnos.length && turnos[0].de !== 'tu') turnos.shift();
      S.viejos = turnos;      // se ve al abrir la conversación; el inicio sigue siendo el inicio
    }
    api('/nexus/cuota').then(c => { if (c.ok) S.cuota = c.d; });
    contarAvisos(); leerAgente();
  }

  // ── Inicio ──────────────────────────────────────────────────────────────────
  const PREFIJOS = { llamar: 'llama a ', escribir: 'escríbele a ', buscar: 'busca ', abrir: 'abre ', publicar: 'publica ' };
  const PROMESAS = { llamar: 'llamo', escribir: 'te lo leo antes de enviar', buscar: 'lo busco', abrir: 'la abro', publicar: 'te leo el borrador' };
  function elegir(a) {
    if (!a) return;
    if (a.id === 'leer' || a.id === 'traducir') {
      // Aquí adentro lo que hay en pantalla es Nexa: se lee o se traduce la app que esté abierta, con la burbuja o diciendo «nexa»
      pon('tu', a.id === 'leer' ? 'Leer la pantalla' : 'Traducir la pantalla');
      const t = `Abre la app que quieres que ${a.id === 'leer' ? 'te lea' : 'te traduzca'} y di «Nexa, ${a.id === 'leer' ? '¿qué dice aquí?' : 'tradúceme esto'}». También puedes tocar mi burbuja.`;
      pon('nexa', t);
      return verConversacion({ texto: t });
    }
    escuchar({ prefijo: PREFIJOS[a.id] || '', promesa: PROMESAS[a.id] });
  }
  function verInicio() {
    callar(); dejaDeOir(); revisarTerminos();
    const ac = Object.assign(base(), { elegir });
    const p = S.lista ? P.lista({}, ac) : letraGrande() ? P.inicioGrande({}, ac) : P.inicio({}, ac);
    return ir(p, { casa: true, de: verInicio });
  }

  /**
   * El diseño pinta cada turno como un titular. Una respuesta larga no cabe así: su primera frase queda de titular y
   * el resto baja a letra de lectura, con sus párrafos y listas.
   */
  function parteLarga(e) {
    e.style.whiteSpace = 'pre-line';
    const nodo = e.lastChild;
    if (!nodo || nodo.nodeType !== 3) return;
    const t = nodo.nodeValue, corte = t.indexOf('\n');
    if (t.length <= 120 && corte < 0) return;
    let titulo = corte >= 0 ? t.slice(0, corte) : '', resto = corte >= 0 ? t.slice(corte).replace(/^\n+/, '') : t;
    if (titulo.length > 120) { titulo = ''; resto = t; }
    if (!titulo) { const m = /^(.{12,110}?[.!?…:])\s+([\s\S]+)$/.exec(resto); if (m) { titulo = m[1]; resto = m[2]; } }
    nodo.nodeValue = titulo;
    e.append(h('span', { class: 'nx-resto' + (titulo ? '' : ' nx-solo') }, resto));
  }

  // ── Conversación ────────────────────────────────────────────────────────────
  /** o: { texto, porVoz, mudo }: lo que Nexa dice al mostrarla. Si se le habló, después se queda escuchando en la franja. */
  function verConversacion(o = {}) {
    const turnos = S.turnos.length ? S.turnos : (S.viejos.length ? S.viejos : [{ de: 'nexa', txt: '¿En qué te ayudo?', filas: P.PUEDO }]);
    const p = P.conversacion({ turnos }, Object.assign(base(), { ejemplo }));
    for (const e of p.nodo.querySelectorAll('.ob-cuerpo > p.ob-t')) parteLarga(e);
    const oyendo = !!(o.porVoz && conDictado() && telefono().conversa !== false && !S.pensando);
    // Si se le habló, se queda oyendo en la franja; si no hay respuesta, vuelve el campo de escribir
    if (oyendo) O.conversa.une(p, { di: 'Dime qué más, o «gracias»', alTocar: () => p.escucha && p.escucha() });
    const abajo = () => { p.nodo.scrollTop = p.nodo.scrollHeight; };
    const fin = ir(p, { foco: false, de: () => verConversacion() }).then(abajo);
    abajo();
    if (oyendo) conversar(p, { texto: o.texto, porVoz: true, mudo: o.mudo, alCerrar: () => verConversacion() });
    else if (o.texto && !o.mudo && (o.porVoz || S.leer)) di(o.texto);
    return fin;
  }
  /** Una fila tocada en la conversación: un ejemplo («Llama a Camila») o algo que Nexa propuso. */
  function ejemplo(f) {
    if (f && f[3]) return accion(f[3]);
    const m = /«([^»]+)»/.exec((f && f[2]) || '');
    verEscribir({ valor: m ? m[1].replace(/[¿?]/g, '') : '' });
  }
  // Lo que Nexa propone: «buscar» se resuelve aquí con el buscador del catálogo (no gasta otro mensaje);
  // lo demás son pantallas de Lurveta y se abren en el navegador.
  async function accion(a) {
    if (a && a.tipo === 'buscar' && a.valor) {
      const q = String(a.valor).trim().slice(0, 80);
      const r = await api(`/search/query?q=${encodeURIComponent(q)}&limit=12`);
      const items = r.ok && Array.isArray(r.d.items) ? r.d.items : [];
      if (!items.length) { pon('tu', 'Buscar: ' + q); pon('nexa', 'Esta vez no hay coincidencias.'); return verConversacion(); }
      return verResultados('Buscar: ' + q, `Encontré ${items.length} resultado${items.length === 1 ? '' : 's'}`, items);
    }
    abrirWeb(a && a.valor === 'academy' ? '/academy/' : '/');
  }
  const PORTADA = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 222 280"><rect width="222" height="280" fill="#151418"/><circle cx="111" cy="120" r="44" fill="none" stroke="#F4F1EC" stroke-width="12"/><circle cx="146" cy="88" r="10" fill="#F2A65A"/></svg>');
  function verResultados(pedidoDicho, titulo, items, o = {}) {
    const lista = items.slice(0, 10).map(it => {
      const img = String(it.image || it.imagen || '');
      return {
        id: String(it._id || it.id || ''), nombre: String(it.title || it.titulo || 'Publicación'),
        nota: [it.category || it.categoria, it.usuario ? '@' + it.usuario : ''].filter(Boolean).join(' · '),
        // Solo portadas por https; los vídeos no se cargan como imagen
        img: /^https:\/\//i.test(img) && !/\.(mp4|webm|mov|m4v)(\?|$)/i.test(img) ? img.replace('/upload/', '/upload/c_fill,g_auto,w_444,h_560,q_auto,f_auto/') : PORTADA,
      };
    });
    const p = P.resultados({ pedido: pedidoDicho, titulo: String(titulo).slice(0, 80), items: lista }, Object.assign(base(), { abrir: x => { if (x && /^[a-f\d]{24}$/i.test(x.id)) abrirWeb('/?id=' + x.id); } }));
    ir(p, { de: () => verResultados(pedidoDicho, titulo, items) });
    if (o.texto && (o.porVoz || S.leer)) di(o.texto);
  }

  // ── Escuchar y escribir ─────────────────────────────────────────────────────
  /**
   * Abre el micrófono con la pantalla «Te escucho». Al callar 1 o 2 segundos, lo dicho sale solo. Si va largo (más de 14
   * palabras) pasa a dictado largo: ahí las pausas no envían, se envía al decir «listo» o tocar el botón.
   * o: { prefijo, promesa, alTexto(texto) en vez de tratarlo como orden, vuelve() al cancelar }
   */
  function escuchar(o = {}) {
    if (!conDictado()) { tostada(ERR_OIDO['sin-servicio']); return; }
    callar();
    const vuelve = o.vuelve || verCasa;
    let largo = null, acumulado = '', ultimo = '', silencios = 0;
    const cancelar = () => { dejaDeOir(); vuelve(); };
    const pant = P.escuchando({ promesa: o.promesa || 'lo hago', nivel: .3 }, Object.assign(base(), { cancelar }));
    const junto = t => (acumulado ? acumulado + ' ' : '') + t;
    const manda = t => {
      dejaDeOir();
      t = String(t || '').trim();
      if (!t) return vuelve();
      if (o.alTexto) return o.alTexto(t);
      // Con un verbo ya elegido en el dial («Llamar»), basta decir el resto
      // «a mamá» tras «Llamar» es «llama a mamá», y «al taller», «llama al taller»
      if (o.prefijo && !entiende(t).pasos) t = / a $/.test(o.prefijo) && /^al?\s/i.test(t) ? o.prefijo.slice(0, -2) + t : o.prefijo + t;
      pedido(t, { porVoz: true });
    };
    const abre = () => oye({
      parcial: t => {
        ultimo = junto(t);
        if (!largo && ultimo.split(/\s+/).length > (letraGrande() ? 3 : 14)) { largo = P.largo({ texto: ultimo, titulo: letraGrande() ? 'Sigue, te oigo' : undefined }, Object.assign(base(), { listo: () => manda(ultimo), cancelar })); ir(largo, { foco: false }); }
        (largo || pant).oye(ultimo);
      },
      nivel: v => { if (!largo) pant.nivel(v); },
      final: t => {
        if (!largo) return manda(junto(t));
        const todo = junto(t).trim(), m = /^(.*?)[\s,.]*\blisto[.!]?$/i.exec(todo);
        if (m) return manda(m[1]);
        acumulado = ultimo = todo; largo.oye(todo); silencios = 0; abre();
      },
      error: c => {
        if (largo) { if (c === 'silencio' && ++silencios < 4) abre(); return; }     // queda en pausa, con «Listo» y «Cancelar»
        if (c !== 'silencio') tostada(ERR_OIDO[c] || ERR_OIDO.fallo);
        vuelve();
      },
    });
    ir(pant);
    abre();
  }
  const EJEMPLOS = ['Abre Lurveta', 'Busca relojes en Google', '¿Qué dice esta pantalla?'];
  /** o: { valor, alTexto(texto) en vez de tratarlo como orden } */
  function verEscribir(o = {}) {
    callar(); dejaDeOir();
    const p = P.escribir({ ejemplos: o.alTexto ? [] : EJEMPLOS, valor: o.valor || '' }, Object.assign(base(), { enviar: t => { t = String(t || '').trim().slice(0, 1500); if (!t) return; if (o.alTexto) o.alTexto(t); else pedido(t, {}); } }));
    ir(p);
  }

  // ── Lo que se pide ──────────────────────────────────────────────────────────
  /** Todo lo que la persona escribe o dice pasa por aquí. */
  function pedido(texto, { porVoz = false } = {}) {
    texto = String(texto || '').trim().slice(0, 1500);
    if (!texto || S.enviando) return;
    if (S.tarea) { if (telefono().ocupado) return tostada('Sigo con lo anterior. Di «para» o toca Parar.'); S.tarea = null; }   // una tarea que el teléfono ya soltó no bloquea
    callar(); dejaDeOir();
    if (deAyuda(texto, porVoz)) return;      // antes de anotarla: esa frase no queda en la conversación
    S.ultima = texto;
    pon('tu', texto);
    if (!T) return charla(texto, porVoz);
    // La respuesta a una pregunta del teléfono («¿a cuál?», «¿apago?») vuelve al teléfono tal cual
    if (S.espera && conManos()) { S.espera = null; return enTelefono(texto, porVoz, null, { respuesta: true }); }
    const e = entiende(texto);
    if (PUB && e.pasos && e.pasos.length === 1 && e.pasos[0].tipo === 'planes') return ({ mio: verMiPlan, premium: () => verPlan('premium'), avanzado: () => verPlan('avanzado') }[e.pasos[0].cual] || verPlanes)();
    if (PUB && e.pasos && e.pasos.length === 1 && e.pasos[0].tipo === 'borrar_datos') return verBorrar();
    if (e.pasos && e.pasos.length) {
      // «No veo bien», «letra más grande»: es de la propia app, así que se hace aunque Nexa no tenga permiso para usar el teléfono
      if (!conManos() && nativa && e.pasos.every(p => p.tipo === 'lectura')) {
        let t = ''; e.pasos.forEach(p => { t = T.pideLectura(p.clara || '', p.letra || '', p.segun || ''); });
        pon('nexa', t); return verConversacion({ texto: t, porVoz });
      }
      if (!conManos() && e.pasos.length === 1 && e.pasos[0].tipo === 'crear' && T.crear) return enTelefono(texto, porVoz, e.pasos);
      if (!conManos()) { pon('nexa', 'Para hacer eso en tu teléfono primero necesito la accesibilidad de Android.'); return verPermisos(); }
      const m = e.pasos.length === 1 && e.pasos[0];
      if (m && m.tipo === 'whatsapp' && m.contacto && m.texto) return antesDeEnviar({ contacto: m.contacto, app: m.app || '', texto: m.texto }, porVoz);
      return enTelefono(texto, porVoz, e.pasos);
    }
    if (e.pregunta || !conManos()) return charla(texto, porVoz);
    return enTelefono(texto, porVoz, null);          // hay que pensarlo: el teléfono le pide el plan al servidor
  }

  /** Respuesta de ayuda: la contesta el teléfono en la tarjeta de apoyo, sin internet, sin IA y sin cupo. Esas vueltas no quedan en la conversación. */
  function deAyuda(texto, porVoz) {
    if (!T || typeof T.ayuda !== 'function') return false;
    return enTarjeta(json(T.ayuda(texto, !!porVoz), null), porVoz);
  }
  function enTarjeta(r, porVoz) {
    if (!r) return false;
    S.espera = null; S.ultima = ''; verInicio();
    if (porVoz && !r.dicho && r.texto) setTimeout(() => di(r.texto), 1200);      // la tarjeta ya tapó la app, y al taparla se había callado
    return true;
  }

  /** Los cupos nuevos («Tu uso de Nexa»): cuál se acabó y cuándo vuelve. null con los de antes, por día. */
  function cupoLleno(c) {
    // `primero` es el que se acaba antes. Si el servidor no lo manda, el que menos porcentaje tiene; y si empatan, el que vuelve más tarde
    const u = c && c.uso, l = u && (u.primero || (Array.isArray(u.limites) ? u.limites.slice().sort((a, b) => a.queda - b.queda || new Date(b.reinicio) - new Date(a.reinicio))[0] : null));
    if (!l) return null;
    const f = new Date(l.reinicio), h = f.getHours(), hora = `a la${h % 12 === 1 ? '' : 's'} ${h % 12 || 12}${f.getMinutes() ? ':' + String(f.getMinutes()).padStart(2, '0') : ''} ${h < 12 ? 'a. m.' : 'p. m.'}`;
    return { semana: l.id === 'semana', cuando: (f.toDateString() === new Date().toDateString() ? '' : `el ${['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][f.getDay()]} `) + hora };
  }

  function sesionVencida(enVoz) { const t = 'Tu sesión terminó. Entra otra vez.'; cerrarSesion(t); if (enVoz) di(numeroEnVoz(t)); }

  /** Una pregunta para Nexa: va al servidor y la respuesta se ve en la conversación (y se dice, si se preguntó por voz). */
  async function charla(texto, porVoz) {
    S.enviando = true; S.pensando = pon('nexa', 'Pensando…');
    verConversacion();
    const r = await api('/nexus/chat', { metodo: 'POST', cuerpo: Object.assign({ mensaje: texto, contexto: { pestana: 'app' } }, T && T.ayudaPide ? { ayuda: json(T.ayudaPide(), {}) } : {}), ms: 40000 });
    S.enviando = false;
    quitaPensando();
    if (r.status === 401 && (r.d.code === 'IA_LOGIN' || SESION_FIN.includes(r.d.code))) return sesionVencida(porVoz || S.leer);
    if (r.d.cuota) S.cuota = r.d.cuota;
    if (!r.ok || !r.d.ok) {
      if (r.status === 0) {
        O.senal('fallo', { sonido: false });
        ir(P.sinRed({ aviso: urgente() }, Object.assign(base(), { hablar: () => escuchar() })));
        if (porVoz || S.leer) di(numeroEnVoz('No hay internet. Sin internet puedo llamar, abrir tus apps y cambiar el brillo o el volumen.'));
        return;
      }
      if (PUB && r.d.code === 'IA_LIMITE' && !(r.d.cuota && r.d.cuota.premium)) {
        const lleno = cupoLleno(r.d.cuota); if (lleno) lleno.cuando = lleno.cuando.replace(/\.$/, '');   // «p. m.» ya trae su punto
        ir(P.cupo({ lleno, aviso: urgente() }, { volver: verCasa, seguir: () => verPlan('premium'), no: () => verInicio() }));
        if (porVoz || S.leer) di(numeroEnVoz(lleno ? `Se acabó tu uso de Nexa de ${lleno.semana ? 'esta semana' : 'estas 3 horas'}. Se renueva ${lleno.cuando}. Llamar, escribir, leerte mensajes, la cámara, los recordatorios y la emergencia siguen funcionando.` : 'Se acabó tu uso de Nexa de hoy. Se renueva mañana. Llamar, escribir, leerte mensajes, la cámara, los recordatorios y la emergencia siguen funcionando.'));
        return;
      }
      if (!PUB && (r.d.code === 'IA_LIMITE' || r.d.code === 'IA_SIN_LURS')) {
        const lleno = cupoLleno(r.d.cuota), se = lleno ? `Se acabó tu uso de Nexa de ${lleno.semana ? 'esta semana' : 'estas 3 horas'}. Se renueva ${lleno.cuando}` : 'Se acabó tu uso de Nexa de hoy. Se renueva mañana.';
        ir(P.limite({ lleno, aviso: urgente() }, Object.assign(base(), { opciones: () => abrirWeb('/'), no: () => verInicio() })));
        if (porVoz || S.leer) di(numeroEnVoz(`${se} Puedes seguir con Lurs o hacerte Premium.`));
        return;
      }
      const lleno = r.d.code === 'IA_LIMITE' && cupoLleno(r.d.cuota);      // con plan también se acaba: lo mismo, sin números de mensajes
      const error = lleno ? `Se acabó tu uso de Nexa de ${lleno.semana ? 'esta semana' : 'estas 3 horas'}. Se renueva ${lleno.cuando}` : r.d.error || (r.status === 429 ? 'Espera unos segundos y vuelve a preguntar.' : 'Nexa no pudo responder ahora.');
      pon('nexa', conNumero(error));
      return verConversacion({ texto: numeroEnVoz(error), porVoz });
    }
    // El servidor reconoció una frase de ayuda que el teléfono no: va en la tarjeta, y ni la frase ni la respuesta quedan aquí
    if (r.d.fuente === 'ayuda' && T && T.ayudaServidor && enTarjeta(json(T.ayudaServidor(JSON.stringify(r.d), !!porVoz), null), porVoz)) return quitaDicho(texto);
    const items = Array.isArray(r.d.items) ? r.d.items : [];
    const crudo = String(r.d.texto || '').trim() || (items.length ? `Encontré ${items.length} resultado${items.length === 1 ? '' : 's'}.` : 'Esta vez no tengo una respuesta.');
    const filas = (Array.isArray(r.d.acciones) ? r.d.acciones : []).slice(0, 3).map(a => [a.tipo === 'buscar' ? 'lupa' : 'abrir', String(a.etiqueta || a.valor || 'Abrir'), a.tipo === 'buscar' ? 'Buscar en Lurveta' : 'Abrir en Lurveta', a]);
    pon('nexa', paraPantalla(crudo), filas.length ? { filas } : null);
    if (items.length) return verResultados(texto, parrafos(crudo)[0] || 'Esto encontré', items, { texto: paraVoz(crudo, items), porVoz });
    verConversacion({ texto: paraVoz(crudo), porVoz });
  }

  // ── Antes de enviar ─────────────────────────────────────────────────────────
  const appDe = t => (/business|negocio/i.test(t || '') ? 'WhatsApp Business' : 'WhatsApp');
  /**
   * Un mensaje para alguien no sale de una: Nexa lee a quién, por dónde y qué dice, cuenta 3 segundos y entonces lo envía.
   * «Espera» o tocar una pieza lo detiene; «envíalo» lo manda ya. Si la voz falla, no sale nada solo. m: { contacto, app, texto }
   */
  function antesDeEnviar(m, porVoz) {
    const r = persona(m.contacto, m.app);
    if (r.permiso === false) { pon('nexa', 'Para escribirle a alguien por su nombre necesito el permiso de Contactos.'); return verPermisos(); }
    if (r.varios && Array.isArray(r.contactos)) return verCual(m.contacto, r.contactos, n => antesDeEnviar(Object.assign({}, m, { contacto: n }), porVoz), verCasa, porVoz);
    if (!r.nombre) {
      const motivo = `${mayus(m.contacto)} no está en tus contactos`;
      pon('nexa', motivo + '. No escribí ni envié nada.');
      O.senal('fallo', { sonido: false });
      ir(P.noPude({ en: 2, de: 4, motivo, hecho: 'No escribí ni envié nada.', salidas: [{ txt: 'Buscar otro nombre', al: () => otroNombre(m, porVoz) }] }, Object.assign(base(), { reintentar: () => antesDeEnviar(m, porVoz), dejar: verCasa })));
      if (porVoz || S.leer) di(motivo + '. No escribí ni envié nada.');
      return;
    }
    const d = { quien: r.nombre, app: appDe(m.app), dice: mayus(m.texto) };
    let sal = null, pan = null;
    const envia = () => {
      dejaDeOir();
      const pasos = [{ tipo: 'whatsapp', contacto: d.quien, app: d.app.toLowerCase(), texto: d.dice }];
      enTelefono(`Escríbele a ${d.quien} por ${d.app}: ${d.dice}`, porVoz, pasos, { directo: pasos, quien: d.quien, dice: d.dice, app: d.app });
    };
    /** Mientras cuenta, el micrófono oye «espera», «envíalo» o «cambia Camila por Tomás». `suelta`: ya está detenida y se tocó la franja. */
    let reintentos = 0;
    const oyeEspera = (suelta, leyendo) => {
      if (!pan.oido || !conDictado()) return;
      if (!leyendo) pan.oido.estado('oye');
      // Mientras lee, el reconocedor puede cortarse con la propia voz de Nexa: se vuelve a abrir, unas pocas veces
      const sigue = () => { if (sal.fase === 'lee' && reintentos++ < 6) { oyeEspera(false, true); return true; } return false; };
      const resuelve = t => {
        const e = suelta ? (O.orden.entiende(t, '') || (/\b(?:si|dale|envia|manda)\b/.test(llano(t)) ? { tipo: 'ya' } : null)) : sal.oye(t);
        if (!e) return false;
        dejaDeOir();
        if (e.tipo === 'cambia') {
          sal.espera();
          const q = persona(e.a, m.app);
          if (q.nombre) { d.quien = q.nombre; arma(); } else { tostada(`No encontré a ${mayus(e.a)} en tus contactos.`); pan.oido.estado('pausa'); }
        } else if (e.tipo === 'ya') { if (suelta) envia(); }
        else if (suelta || !porVoz) pan.oido.estado('pausa');
        else {
          // Detenida de palabra: lo dice y sigue oyendo, para que «envíalo» o un cambio no necesiten tocar nada
          const aqui = pan;
          pan.oido.estado('habla');
          di('Espero. ¿Qué cambio?').then(() => { if (pan === aqui && escena.actual === aqui && sal.fase !== 'cuenta' && sal.fase !== 'enviada') oyeEspera(true); });
        }
        return true;
      };
      oye({
        parcial: t => { if (sal.fase !== 'lee') pan.oido.oye(t); resuelve(t); }, nivel: v => { if (sal.fase !== 'lee') pan.oido.nivel(v); },
        final: t => { pan.oido.oye(''); if (!resuelve(t) && !sigue() && sal.fase !== 'cuenta' && sal.fase !== 'enviada') pan.oido.estado('pausa'); },
        error: () => { if (!sigue() && sal.fase !== 'cuenta' && sal.fase !== 'lee') pan.oido.estado('pausa'); },
      });
    };
    const cambia = i => {
      if (i === 0) return otroNombre(Object.assign({}, m, { texto: d.dice, app: d.app }), porVoz, arma);
      if (i === 1) { const e = telefono(); if (e.whatsapp && e.negocio) d.app = d.app === 'WhatsApp' ? 'WhatsApp Business' : 'WhatsApp'; else tostada('Solo tienes un WhatsApp en este teléfono.'); return arma(); }
      verEscribir({ valor: d.dice, alTexto: t => { d.dice = mayus(t); arma(); } });
    };
    function arma() {
      if (sal) sal.cierra();
      const esta = P.enviar({ quien: d.quien, app: d.app, dice: d.dice, fase: 'lee', grande: letraGrande(), nota: 'Toca una pieza para cambiarla, o di «espera».' }, conOido(Object.assign(base(), {
        cambiar: i => { sal.espera(); dejaDeOir(); cambia(i); },
        ya: () => sal.yaMismo(), esperar: () => { sal.espera(); dejaDeOir(); },
      }), () => pan));
      pan = esta;
      const mia = O.orden.salida({
        textos: [`Le escribo a ${d.quien}`, `por ${d.app}`, d.dice], segundos: O.orden.SEGUNDOS,
        hablar: t => di(t), callar,
        alCambio: e => {
          if (pan !== esta) return;
          esta.pon(e, mia ? mia.avance() : 0);
          if (e.fase === 'espera' || e.fase === 'muda') O.senal('espera', { sonido: false });
          if (!esta.oido) return;
          // Con «callarla hablándole encima» encendido, «espera» también se oye mientras lee (la orden descuenta su propia voz)
          if (e.fase === 'lee') { esta.oido.estado('habla'); if (telefono().interrumpir && !oidor) oyeEspera(false, true); }
          else if (e.fase === 'cuenta') { if (oidor) esta.oido.estado('oye'); else oyeEspera(false); }
          else esta.oido.estado('pausa');
        },
        enviar: envia,
      });
      sal = mia;
      esta.une(mia);
      esta.escucha = () => { if (mia.fase === 'espera' || mia.fase === 'muda') oyeEspera(true); };
      ir(esta, { foco: false }).then(() => { if (escena.actual === esta) mia.lee(); });
    }
    arma();
  }
  /** Cambiar a quién: se dice o se escribe otro nombre y se busca en los contactos. */
  function otroNombre(m, porVoz, vuelve) {
    const con = t => {
      const q = persona(t, m.app);
      if (q.nombre || q.varios) return antesDeEnviar(Object.assign({}, m, { contacto: q.nombre || t }), porVoz);
      tostada(`No encontré a ${mayus(t)} en tus contactos.`);
      (vuelve || verCasa)();
    };
    if (porVoz && conDictado()) return escuchar({ promesa: 'busco ese nombre', alTexto: con, vuelve: vuelve || verCasa });
    verEscribir({ alTexto: con });
  }
  /** Varias personas con ese nombre. `alElegir(nombre)`. */
  function verCual(nombre, nombres, alElegir, alNinguna, porVoz, texto) {
    const contactos = nombres.slice(0, 4).map(n => ({ nombre: String(n), nota: 'En tus contactos' }));
    let p = null;
    const elige = i => { dejaDeOir(); callar(); alElegir(contactos[i].nombre); };
    const ninguna = () => { dejaDeOir(); callar(); alNinguna(); };
    p = P.cual({ nombre: mayus(nombre), contactos }, conOido(Object.assign(base(), { elegir: elige, ninguna }), () => p));
    ir(p);
    conversar(p, {
      texto: texto || `Tengo ${contactos.length} con ese nombre: ${contactos.map(c => c.nombre).join(', ')}. ¿A cuál?`, porVoz,
      acciones: { ninguna, otra: t => {
        const l = llano(t).split(' '), orden = [/^primer/, /^segund/, /^tercer/, /^cuart/].findIndex(re => l.some(w => re.test(w)));
        // «la primera», o una palabra del nombre que solo tenga una de las personas («Rojas»)
        const i = orden >= 0 && orden < contactos.length ? orden : contactos.findIndex(c => llano(c.nombre).split(' ').some(w => w.length > 2 && l.includes(w) && contactos.filter(x => llano(x.nombre).split(' ').includes(w)).length === 1));
        if (i < 0) return false;
        elige(i); return true;
      } },
    });
  }

  // ── Que Nexa use el teléfono ────────────────────────────────────────────────
  // Lo que solo contesta o guarda algo: no hay «pasos» que mostrar, la respuesta va a la conversación
  const DICE = /^(?:crear|info|hora|fecha|bateria|almacenamiento|red|decir|capacidades|agenda|recordatorio|recordatorio_quitar|recordatorio_deshacer|recordatorio_hecho|codigo|estafa|lurveta|recordatorio_respuesta|lugares|lugar_guardar|lugar_quitar|ubicacion|rutinas|rutina_que|rutina_crear|rutina_agregar|rutina_borrar|rutinas_restaurar|auto_crear|auto_lista|auto_cambia|auto_carro|auto_ya|revisar|mensajes|responder|camara|pantalla|resumen|repite|siguiente|emergencia_contacto|notificaciones|apagar)$/;
  const cita = t => (t ? `«${String(t).slice(0, 28)}${String(t).length > 28 ? '…' : ''}»` : '');
  function etiqueta(p) {
    const app = mayus(p.app || p.texto || 'la app'), q = cita(p.texto), a = (v, hecho, ahora, falta) => ({ verbo: v, hecho, ahora, falta });
    switch (p.tipo) {
      case 'abrir_app': return a('Abriendo', `Abrí ${app}`, `Abro ${app}`, `Abrir ${app}`);
      case 'buscar': return a('Buscando', `Busqué ${q}`, `Busco ${q}`, `Buscar ${q}`);
      case 'musica': case 'video': return a('Poniendo', `Puse ${q}`, `Pongo ${q}`, `Poner ${q}`);
      case 'llamar': return a('Llamando', `Llamé a ${mayus(p.contacto)}`, `Llamo a ${mayus(p.contacto)}`, `Llamar a ${mayus(p.contacto)}`);
      case 'chat': return a('Abriendo', `Abrí el chat de ${mayus(p.contacto)}`, `Abro el chat de ${mayus(p.contacto)}`, `Abrir el chat de ${mayus(p.contacto)}`);
      case 'whatsapp': return a('Escribiendo', `Le escribí a ${mayus(p.contacto)}`, `Le escribo a ${mayus(p.contacto)}`, `Escribirle a ${mayus(p.contacto)}`);
      case 'brillo': case 'volumen': case 'ajuste': case 'linterna': case 'media': return a('Ajustando', 'Lo ajusté', 'Lo ajusto', 'Ajustarlo');
      case 'navegar': return a('Abriendo', 'Abrí la ruta', 'Abro la ruta', 'Abrir la ruta');
      case 'publicar': return a('Preparando', 'Preparé la publicación', 'Preparo la publicación', 'Preparar la publicación');
      case 'rutina': return a('Haciendo', `Hice ${cita(p.nombre)}`, `Hago ${cita(p.nombre)}`, `Hacer ${cita(p.nombre)}`);
      case 'bloquear': return a('Bloqueando', 'Bloqueé el teléfono', 'Bloqueo el teléfono', 'Bloquear el teléfono');
      case 'emergencia': return a('Llamando', 'Pedí ayuda', 'Pido ayuda', 'Pedir ayuda');
      default: return a('Haciendo', 'Hecho', 'Lo hago', 'Hacerlo');
    }
  }
  const PENSAR = () => [{ verbo: 'Pensando', hecho: 'Pensé los pasos', ahora: 'Pienso los pasos', falta: 'Pensar los pasos' }, { verbo: 'Haciendo', hecho: 'Lo hice en tu teléfono', ahora: 'Lo hago en tu teléfono', falta: 'Hacerlo en tu teléfono' }];
  const ENVIO = x => [{ verbo: 'Abriendo', hecho: `Abrí ${x.app}`, ahora: `Abro ${x.app}`, falta: `Abrir ${x.app}` }, { verbo: 'Buscando', hecho: `Abrí el chat de ${x.quien}`, ahora: `Busco el chat de ${x.quien}`, falta: `Buscar el chat de ${x.quien}` }, { verbo: 'Escribiendo', hecho: `Escribí ${cita(x.dice)}`, ahora: `Escribo ${cita(x.dice)}`, falta: `Escribir ${cita(x.dice)}` }, { verbo: 'Enviando', hecho: 'Lo envié', ahora: 'Lo envío', falta: 'Enviarlo' }];
  /**
   * Manda una orden al teléfono. plan: los pasos que ya se entendieron (para dibujarlos), o null si hay que pensarlos.
   * o.directo: pasos ya revisados en «antes de enviar», que se ejecutan tal cual. o.respuesta: contesta una pregunta del teléfono.
   */
  function enTelefono(texto, porVoz, plan, o = {}) {
    // Láminas 18 a 20: una página, un modelo o un documento no necesita usar el teléfono; se abre en su pantalla
    if (!conManos() && T && T.crear && plan && plan.length === 1 && plan[0].tipo === 'crear') { S.pensando = pon('nexa', '…'); T.crear(JSON.stringify(plan[0])); return verConversacion(); }
    if (!conManos()) { pon('nexa', 'Para hacer eso en tu teléfono primero necesito la accesibilidad de Android.'); return verPermisos(); }
    const actua = !o.respuesta && (o.directo || !plan || plan.some(p => !DICE.test(p.tipo)));
    let pant = null, pasos = [];
    if (actua) {
      pasos = o.directo && o.quien ? ENVIO(o) : plan ? plan.map(etiqueta) : PENSAR();
      pant = P.orden({ pasos, p: .5, alHecho: 'Listo' }, Object.assign(base(), { parar: () => { if (T) T.parar(); }, abrir: () => { dejaDeOir(); callar(); verCasa(); } }));
      ir(pant);
      O.senal('trabaja', { sonido: false });
    } else { S.pensando = pon('nexa', '…'); verConversacion(); }
    const bien = o.directo ? T.ordenar(JSON.stringify(o.directo)) : T.pedir(texto);
    if (!bien) {
      quitaPensando();
      const t = 'Ahora mismo no puedo usar el teléfono. Revisa que Nexa siga encendida en la accesibilidad de Android, o espera a que termine lo que está haciendo.';
      pon('nexa', t);
      return verConversacion({ texto: t, porVoz });
    }
    S.tarea = { texto, porVoz, pant, pasos, hechos: 0, plan: !!plan || !!o.directo };
  }
  function pasoTarea() {
    const t = S.tarea;
    if (!t || !t.pant) return;
    t.hechos++;
    // con plan, un tramo del aro por cada paso hecho, y el último lo cierra el final; sin plan, el primer paso quiere decir que ya pensó
    const q = Math.min(t.plan ? t.hechos + .5 : 1.5, t.pasos.length - .5);
    if (escena.actual === t.pant) { t.pant.avanza(q); O.senal('paso', { sonido: false }); }
  }
  function finTarea(d) {
    const t = S.tarea;
    if (!t) return;
    S.tarea = null;
    quitaPensando();
    if (T) T.resultado();                                  // ya lo tenemos: que no se repita al volver a la app
    d = d || {};
    if (d.codigo === 'SESION') return sesionVencida(!d.mudo && (t.porVoz || S.leer));
    const pasos = Array.isArray(d.pasos) ? d.pasos : [];
    const hechos = pasos.map(p => String((p && p.texto) || '')).filter(Boolean);
    const mensaje = String(d.mensaje || '').trim();
    // Solo el resultado, no la bitácora: el mensaje de Nexa; si algo falló, lo que falló (nunca «Hecho» delante); si salió, lo último
    const fallo = (pasos.filter(p => p && p.ok === false).map(p => String(p.texto || '')).filter(Boolean).pop()) || '';
    const punto = x => (/\n/.test(x) || /[.!?…»:*)]$/.test(x) ? x : x + '.');
    const resultado = punto(mensaje || (d.ok ? (hechos[hechos.length - 1] || 'Hecho') : (fallo || hechos[hechos.length - 1] || 'No pude terminar')));
    const ultimo = pasos[pasos.length - 1] || {}, dato = ultimo.dato || null;
    const detalle = pasos.map(p => p && p.detalle).filter(Boolean).pop();
    const porVoz = t.porVoz, mudo = !!d.mudo, sinRespuesta = !d.ok && /^(?:CHAT|RED|IA_SIN_CUPO)$/.test(d.codigo || '');      // sin red o sin IA: el aviso lleva el número
    S.espera = d.espera ? (d.pregunta || { tipo: '', falta: '' }) : null;
    if (d.codigo === 'SIN_CEREBRO') {
      const txt = 'Todavía no puedo pensar los pasos por mi cuenta. Mientras tanto entiendo órdenes directas: di «¿qué puedes hacer?» y te las cuento.';
      pon('nexa', txt);
      return verConversacion({ texto: txt, porVoz });
    }

    // Una pregunta del teléfono: su pantalla, y Nexa ya está escuchando la respuesta
    if (S.espera) {
      const q = S.espera;
      pon('nexa', resultado);
      if (q.tipo === 'encargo') { if (dato && dato.encargo) return verEncargoNuevo(dato.encargo, resultado, porVoz); if (q.falta === 'ahora' && /Avanzado/.test(resultado)) return verEncargoPlan(resultado, porVoz); if (q.falta === 'leer' && dato && dato.encargos) return verEncargos({ texto: resultado, porVoz }); }
      if (q.tipo === 'rutina' && dato && dato.nueva) return verSolaNueva(dato.nueva, resultado, porVoz);
      if (q.tipo === 'apagar' && q.falta === 'confirmar') return verApagar(resultado, porVoz);
      if (dato && Array.isArray(dato.contactos) && dato.contactos.length > 1) return verCual(dato.nombre || '', dato.contactos, n => responder(n, porVoz), () => responder('ninguno', porVoz), porVoz, resultado);
      if (q.tipo === 'recordatorio' && (q.falta === 'hora' || q.falta === 'ampm' || q.falta === 'repite') && dato) return verRecFalta(dato, q.falta, resultado, porVoz);
      return verConversacion({ texto: resultado, porVoz: porVoz || conDictado(), mudo: mudo || !(porVoz || S.leer) });
    }

    // Recordatorios y contactos de emergencia tienen su pantalla
    if (d.ok && ultimo.accion === 'recordatorio' && dato && dato.id) { const r = recordatorios().find(x => x.id === dato.id); if (r) { pon('nexa', resultado); return verRecGuardado(r, resultado, porVoz, { sinHora: !!dato.sinHora }); } }
    if (d.ok && dato && dato.pagos) { pon('nexa', resultado); return verPagos(dato, { texto: resultado, porVoz }); }
    if (d.ok && ultimo.accion === 'recordatorio_quitar' && dato && dato.texto) { pon('nexa', resultado); return verRecBorrado(dato, resultado, porVoz); }
    if (d.ok && dato && dato.encargos) { pon('nexa', resultado); return trasEncargo(resultado, porVoz); }
    if (d.ok && dato && dato.solas) { pon('nexa', resultado); return verSolas({ texto: resultado, porVoz }); }
    if (d.ok && ultimo.accion === 'agenda') { pon('nexa', resultado); return verRecLista({ texto: resultado, porVoz }); }
    if (d.ok && ultimo.accion === 'emergencia_contacto') { pon('nexa', resultado); return verContactos({ texto: resultado, porVoz }); }

    // Usó el teléfono: la lista de pasos queda en «Hecho», o dice en cuál paró
    if (t.pant && escena.actual === t.pant && !(sinRespuesta && !pasos.length && !t.plan)) {
      pon('nexa', resultado);
      if (d.ok) {
        t.pasos[t.pasos.length - 1].hecho = resultado.replace(/\.$/, '').slice(0, 60);
        t.pant.avanza(t.pasos.length);
        O.senal('hecho', { sonido: false });
        O.conversa.une(t.pant, { di: 'Dime qué más, o «gracias»', alTocar: () => t.pant.escucha && t.pant.escucha() });
        return conversar(t.pant, { texto: resultado, porVoz, mudo, alCerrar: verCasa });
      }
      O.senal('fallo', { sonido: false });
      const paro = Math.min(t.pasos.length, Math.max(1, (t.plan ? t.hechos : 1) + 1)), antes = hechos.slice(0, -1).pop();
      const p = pasos.length || t.plan
        ? P.noPude({ en: paro, de: Math.max(paro, t.pasos.length), motivo: (sinRespuesta ? resultado.replace(VIEJA, () => urgente()).replace(URGENTE, '') : resultado).replace(/\.$/, ''), hecho: (antes ? punto(antes) : 'No hice nada más.') + (sinRespuesta ? ' ' + urgente() : '') }, Object.assign(base(), { reintentar: () => pedido(t.texto, { porVoz }), dejar: verCasa }))
        : noEntendi(t.texto);
      ir(p);
      if (p.oido) conversar(p, { texto: resultado, porVoz, mudo, acciones: { ultima: () => verEscribir({ valor: t.texto }), ayuda: () => pedido('¿Qué puedes hacer?', { porVoz }) } });
      else if (!mudo && (porVoz || S.leer)) di(sinRespuesta ? numeroEnVoz(resultado) : resultado);
      return;
    }
    // Solo contestó: a la conversación. Con detalle en pantalla, en voz va la versión corta
    pon('nexa', detalle ? paraPantalla(detalle) : sinRespuesta ? conNumero(resultado) : resultado);
    verConversacion({ texto: sinRespuesta ? numeroEnVoz(resultado) : resultado, porVoz, mudo });
  }
  /** La respuesta a una pregunta del teléfono, dada con un botón. */
  function responder(texto, porVoz) { dejaDeOir(); callar(); pedido(texto, { porVoz }); }
  function noEntendi(oido) {
    let p = null;
    p = P.noEntendi({ oido: String(oido || '').slice(0, 60), ultima: 'Escribirlo' }, conOido(Object.assign(base(), {
      ultima: () => verEscribir({ valor: oido }), ayuda: () => pedido('¿Qué puedes hacer?', {}), hablar: () => escuchar(),
    }), () => p));
    return p;
  }
  function verApagar(texto, porVoz) {
    let p = null;
    const ac = conOido(Object.assign(base(), {
      apagar: () => responder('sí, apágalo', porVoz), bloquear: () => responder('bloquea la pantalla', porVoz), nada: () => responder('no', porVoz),
    }), () => p);
    p = P.apagar({}, ac);
    ir(p);
    conversar(p, { texto, porVoz, acciones: { apagar: ac.apagar, bloquear: ac.bloquear, nada: ac.nada } });
  }
  // Al volver a la app: avisos nuevos, una notificación tocada, el fin de una tarea o un permiso recién dado
  function alVolver() {
    ponLectura();
    if (!S.token) return;
    contarAvisos();
    if (!T) return;
    const pide = T.pendiente();
    if (pide === 'avisos' && !en('avisos')) return verAvisos();
    if (pide === 'ajustes' && !en('ajustes')) return verAjustes();
    if (pide === 'encargos') { verEncargos({}); if (T.encargosMirar) T.encargosMirar(); return; }
    // Un aviso tocado de «lo tuyo en Lurveta»: se vuelve a mirar, para que los números sean los de ahora
    if (/^creador:/.test(pide || '')) { const d = { dia: 'mi día en Lurveta', semana: 'dame el informe semanal', alerta: 'muéstrame mis alertas', luego: 'publica la que tengo lista' }[pide.slice(8)]; if (d) return responder(d, false); }
    if (PUB && pide === 'miplan') return verMiPlan();
    if (PUB && pide === 'planes') return verPlanes();
    if (PUB && (pide === 'premium' || pide === 'avanzado')) return verPlan(pide);
    if (PUB && pago && pago.fuera) return volvioDePagar(pago.id, false, true);
    if (PUB && en('permiso') && permisoAbierto && permisoAbierto.dado()) return permisoAbierto.sigue();
    if (S.tarea) { const r = json(T.resultado(), null); if (r) return finTarea(r); }
    if (en('permisos') || (en('ajustes') && !en('permiso')) || en('ay-prueba') || en('ay-contactos') || en('rec-lista')) repinta();
  }

  // ── Recordatorios y citas ───────────────────────────────────────────────────
  const recordatorios = () => json(T && T.recordatorios && T.recordatorios(), []);
  function verRecGuardado(r, texto, porVoz, o = {}) {
    let p = null;
    const borrar = () => { dejaDeOir(); callar(); T.recordatorioBorrar(r.id); verRecBorrado(r, `Borré ${cita(r.texto)}. Di «deshacer» si no era ese.`, porVoz); };
    const bien = () => { dejaDeOir(); callar(); verCasa(); };
    const fresco = () => recordatorios().find(x => x.id === r.id) || r;
    const ac = conOido(Object.assign(base(), {
      bien, borrar,
      cambiar: c => {
        dejaDeOir(); callar();
        if (c === 'hora') return ir(P.recHora({ hora: r.hora, minuto: r.minuto, texto: r.texto, dia: r.dia }, Object.assign(base(), {
          guardar: (hh, mm) => { const pudo = T.recordatorioCambiar(r.id, hh, mm, -1); if (!pudo) tostada('Esa hora ya pasó: lo dejé como estaba.'); const n = fresco(); verRecGuardado(n, pudo ? `Quedó para ${O.recordatorio.dicha(n.hora, n.minuto)}.` : '', porVoz); },
          cancelar: () => verRecGuardado(r, '', porVoz),
        })));
        if (c === 'antes' && r.cita) { T.recordatorioCambiar(r.id, r.hora, r.minuto, { 60: 30, 30: 15, 15: 120, 120: 60 }[r.antes] || 60); return verRecGuardado(fresco(), '', porVoz); }
        // el día o el texto: se dice o se escribe otra vez, y este se reemplaza al guardar el nuevo
        verEscribir({ valor: `Recuérdame ${String(r.texto).toLowerCase()} ${String(r.repite || r.dia).toLowerCase().replace(',', '')} a las ${r.hora}:${String(r.minuto).padStart(2, '0')}`, alTexto: t => { T.recordatorioBorrar(r.id); pedido(t, {}); } });
      },
    }), () => p);
    p = P.recGuardado({ piezas: r.piezas, pago: !!r.pago, corrido: !!r.corrido, nota: r.nota || '', sinHora: !!o.sinHora, voz: !!porVoz, dia: r.dia, hora: r.hora, minuto: r.minuto, texto: r.texto, cita: !!r.cita, antes: r.cita ? r.antes : 0 }, ac);
    ir(p);
    conversar(p, { texto, porVoz, acciones: { bien, borrar } });
  }
  function verRecBorrado(r, texto, porVoz) {
    let p = null;
    const lista = () => { dejaDeOir(); callar(); verRecLista({}); };
    const deshacer = () => { dejaDeOir(); callar(); tostada(T.recordatorioDeshacer() ? 'Lo dejé como estaba.' : 'Ya no puedo deshacerlo.'); verRecLista({}); };
    p = P.recBorrado({ dia: r.dia, hora: r.hora, minuto: r.minuto, texto: r.texto }, conOido(Object.assign(base(), { deshacer, lista }), () => p));
    ir(p);
    conversar(p, { texto, porVoz, acciones: { deshacer, lista } });
  }
  /** Falta la hora, o no se sabe si es de la mañana o de la noche. */
  function verRecFalta(dato, falta, texto, porVoz) {
    let p = null;
    const hora = +dato.hora || 0, h12 = hora % 12 === 0 ? 12 : hora % 12, minuto = +dato.minuto || 0;
    const o = { dia: mayus(String(dato.dia || 'hoy').replace(/^manana$/, 'mañana')), texto: mayus(dato.texto || 'Recordatorio') };
    if (falta === 'ampm') Object.assign(o, { pregunta: '¿Mañana o noche?', hueco: `¿${h12} a. m. o p. m.?`, opciones: [{ txt: 'De la mañana', hora: h12 % 12, minuto }, { txt: h12 === 12 || h12 < 7 ? 'De la tarde' : 'De la noche', hora: h12 % 12 + 12, minuto }] });
    if (dato.piezas && dato.piezas.length) { o.dia = mayus(dato.piezas.map(x => x[1]).join(' ')); if (falta === 'repite') Object.assign(o, { piezas: dato.piezas, voz: !!porVoz }, P.CADA[dato.cada] || P.CADA['?']); }
    const ac = conOido(Object.assign(base(), {
      elegir: op => responder(op.di ? op.di : falta === 'ampm' ? op.txt.toLowerCase() : 'a ' + O.recordatorio.dicha(op.hora, op.minuto || 0), porVoz),
      hablar: () => p.escucha ? p.escucha() : escuchar({ alTexto: t => responder(t, true), vuelve: () => verRecFalta(dato, falta, '', false) }), cambiar: () => verEscribir({ valor: S.ultima }),
    }), () => p);
    p = P.recFalta(o, ac);
    ir(p);
    conversar(p, { texto, porVoz });
  }
  function verRecLista(o = {}) {
    const todos = recordatorios(), dias = [];
    for (const r of todos) { const d = dias.find(x => x.dia === r.dia) || dias[dias.push({ dia: r.dia, items: [] }) - 1]; d.items.push({ id: r.id, texto: r.texto, hora: r.hora, minuto: r.minuto, antes: r.cita ? r.antes : 0, dia: r.dia, cita: !!r.cita, repite: r.repite || '' }); }
    let p = null;
    const leer = () => di(O.recordatorio.di.lista({ dias }));
    const nuevo = () => escuchar({ promesa: 'lo guardo', prefijo: 'recuérdame ', vuelve: () => verRecLista({}) });
    const ac = conOido(Object.assign(base(), {
      abrir: it => { const r = todos.find(x => x.id === (it && it.id)); if (r) { dejaDeOir(); verRecGuardado(r, '', false); } },
      borrar: it => { if (!it) return; dejaDeOir(); callar(); T.recordatorioBorrar(it.id); verRecBorrado(it, '', false); },
      leer, nuevo,
    }), () => p);
    p = P.recLista({ dias }, ac);
    ir(p, { de: () => verRecLista({}) });
    conversar(p, { texto: o.texto || '', porVoz: !!o.porVoz, acciones: { leer, nuevo } });
  }

  /** Lámina 10-4. Tocar «Ya lo pagué» cierra esa vez; Nexa no paga ni abre el banco. */
  function verPagos(d, o = {}) {
    let p = null;
    const otra = (texto, porVoz) => verPagos(json(T.pagos && T.pagos(d.rango || 'mes'), d), { texto, porVoz });
    const leer = () => di(d.dicho || ''), nuevo = () => escuchar({ promesa: 'lo guardo', prefijo: 'recuérdame pagar ', vuelve: () => otra('', false) });
    const ac = conOido(Object.assign(base(), {
      leer, nuevo, pagado: f => { dejaDeOir(); callar(); otra(T.recordatorioPagado(f.id), false); },
      abrir: f => { const r = recordatorios().find(x => x.id === f.id); if (r) { dejaDeOir(); callar(); verRecGuardado(r, '', false); } },
    }), () => p);
    p = P.recPagos(Object.assign({}, d, { voz: !!o.porVoz }), ac);
    ir(p, { de: () => otra('', false) });
    conversar(p, { texto: o.texto || '', porVoz: !!o.porVoz, acciones: { leer, nuevo } });
  }

  // ── Lo que hace sola (lámina 12) ─────────────────────────────────────────────
  const solas = () => json(T && T.solas && T.solas(), {}).solas || [];
  function verSolas(o = {}) {
    let p = null;
    const crear = () => escuchar({ promesa: 'te lo repito antes de guardarla', vuelve: () => verSolas({}) });
    p = P.solas({ solas: solas(), voz: !!o.porVoz }, conOido(Object.assign(base(), {
      crear, abrir: x => { dejaDeOir(); callar(); verSola(x); },
      poner: (x, si) => { if (!T.solaPoner(x.id, si)) { tostada('Esa ya no está.'); return verSolas({}); } if (S.leer) di(`${x.titulo}: ${si ? 'prendida' : 'en pausa'}.`); },
    }), () => p));
    ir(p, { de: () => verSolas({}) });
    conversar(p, { texto: o.texto || '', porVoz: !!o.porVoz });
  }
  /** Todavía sin guardar: con «sí» o el botón queda; lo demás que diga la cambia. */
  function verSolaNueva(x, texto, porVoz) {
    let p = null;
    p = P.solaNueva(Object.assign({}, x, { voz: !!porVoz }), conOido(Object.assign(base(), {
      guardar: () => responder('guárdala', porVoz), cambiar: () => responder('cambiar algo', porVoz), pieza: () => verEscribir({ valor: x.valor }),
    }), () => p));
    ir(p);
    conversar(p, { texto, porVoz: porVoz || conDictado(), mudo: !(porVoz || S.leer) });
  }
  /** Una guardada: se oye al abrirla, y desde aquí se cambia o se borra. */
  function verSola(x) {
    let p = null;
    const quita = () => { dejaDeOir(); callar(); T.solaBorrar(x.id); tostada(`Borré la de ${x.titulo.charAt(0).toLowerCase() + x.titulo.slice(1)}.`); verSolas({}); };
    p = P.solaUna(x, conOido(Object.assign(base(), {
      bien: () => { dejaDeOir(); callar(); verSolas({}); }, borrar: quita, pieza: () => verEscribir({ valor: x.valor, alTexto: t => { T.solaBorrar(x.id); pedido(t, {}); } }),
    }), () => p));
    ir(p);
    conversar(p, { texto: x.dicho });
  }

  // ── Tus encargos (lámina 14): los que siguen con el celular apagado ──────────
  const encargos = () => json(T && T.encargos && T.encargos(), {}).encargos || [], andando = e => /^(?:fila|trabajando|espera_si|pausa)$/.test(e.estado);
  let miraEncargos = 0;
  /** Con uno en la fila o andando se pregunta cada 15 segundos, en cualquier pantalla de la app, y apenas se vuelve a ella. */
  function vigilaEncargos(ya) { if (!document.hidden && T && T.encargosMirar && encargos().some(e => /^(?:fila|trabajando)$/.test(e.estado)) && (ya || Date.now() - miraEncargos > 14000)) { miraEncargos = Date.now(); T.encargosMirar(); } }
  setInterval(vigilaEncargos, 5000);
  document.addEventListener('visibilitychange', () => vigilaEncargos(true));
  const trasEncargo = (texto, porVoz) => { const l = encargos(), v = l.find(e => e.estado === 'trabajando') || l.find(andando); return v && !l.some(e => !andando(e)) || /^(?:Listo, (?:ya lo empecé|quedó|sigo|dejé)|Sigo con)/.test(texto) && v ? verEncargoVoy(v, { texto, porVoz }) : verEncargos({ texto, porVoz }); };
  function verEncargos(o = {}) {
    let p = null; const otro = () => escuchar({ promesa: 'te lo repito antes de empezar', vuelve: () => verEncargos({}) });
    p = P.encargos({ encargos: encargos(), voz: !!o.porVoz }, conOido(Object.assign(base(), { otro, abrir: e => { dejaDeOir(); callar(); if (andando(e)) verEncargoVoy(e); else verEncargoTodo(e.id); }, leer: () => responder('léeme el encargo', o.porVoz) }), () => p));
    ir(p, { de: () => verEncargos({}) });
    if (!o.refresco) conversar(p, { texto: o.texto || '', porVoz: !!o.porVoz });
  }
  function verEncargoVoy(e, o = {}) {
    let p = null; const toca = que => () => { dejaDeOir(); callar(); T.encargoTocar(e.id, que); };
    p = P.encargoVoy(Object.assign({}, e, { voz: !!o.porVoz }), conOido(Object.assign(base(), { pausar: toca('pausar'), seguir: toca('seguir'), cancelar: toca('cancelar') }), () => p));
    p.encargo = e.id; ir(p, { de: () => verEncargos({}) });
    if (!o.refresco) conversar(p, { texto: o.texto || '', porVoz: !!o.porVoz });
  }
  function verEncargoTodo(id) {
    const e = json(T && T.encargo && T.encargo(id), {}); if (!e.id) return verEncargos({}); let p = null, seguro = 0;
    p = P.encargoTodo(e, conOido(Object.assign(base(), { leer: () => di([e.texto, ...(e.filas || []).slice(1, 9).map(f => e.cols.map(k => f[k]).filter(Boolean).join(', '))].filter(Boolean).join('. ')),
      borrar: () => { if (Date.now() - seguro > 5000) { seguro = Date.now(); tostada('Toca otra vez para borrarlo con lo que trajo.'); if (S.leer) di('¿Lo borro? Toca otra vez para borrarlo con lo que trajo.'); return; } T.encargoTocar(e.id, 'borrar'); } }), () => p));
    p.encargo = e.id; ir(p, { de: () => verEncargos({}) });
  }
  /** Llegó algo nuevo del servidor, o se pausó, siguió o borró uno. */
  function encargosCambio(d) {
    if (d && d.texto) { tostada(d.texto); if (S.leer) di(d.texto); }
    const p = escena.actual; if (en('encargos')) return verEncargos({ refresco: true });
    if (en('encargo-voy')) { const e = encargos().find(x => x.id === p.encargo); return e && andando(e) ? verEncargoVoy(e, { refresco: true }) : verEncargos({ refresco: true }); }
    if (en('encargo-todo') && d && d.ok && d.texto) verEncargos({});
  }
  function verEncargoNuevo(x, texto, porVoz) {
    let p = null; p = P.encargoNuevo(Object.assign({}, x, { voz: !!porVoz }), conOido(Object.assign(base(), { empezar: () => responder('sí, empieza', porVoz), cambiar: () => responder('cambiar algo', porVoz) }), () => p));
    ir(p); conversar(p, { texto, porVoz: porVoz || conDictado(), mudo: !(porVoz || S.leer) });
  }
  function verEncargoPlan(texto, porVoz) {
    let p = null; p = P.encargoPlan({ voz: !!porVoz }, conOido(Object.assign(base(), { ahora: () => responder('búscalo ahora', porVoz), ver: () => responder('ver avanzado', porVoz) }), () => p));
    ir(p); conversar(p, { texto, porVoz: porVoz || conDictado(), mudo: !(porVoz || S.leer) });
  }

  // ── Emergencia: a quién llama y le escribe Nexa cuando dices «nexa, ayuda» ───
  const emergencia = () => json(T && T.emergencia && T.emergencia(), {});
  let quitar = { nombre: '', hasta: 0 };
  function verContactos(o = {}) {
    const e = emergencia(), lista = Array.isArray(e.contactos) ? e.contactos : [];
    const contactos = lista.map(c => ({ nombre: String(c.nombre || ''), nota: 'Termina en ' + String(c.fin || '') }));
    let p = null;
    const ac = conOido(Object.assign(base(), {
      // Tocar a alguien dos veces seguidas lo quita: una sola vez no borra nada
      abrir: i => {
        const c = contactos[i]; if (!c) return;
        if (quitar.nombre === c.nombre && Date.now() < quitar.hasta) { quitar = { nombre: '', hasta: 0 }; return T.emergenciaQuitar(c.nombre); }
        quitar = { nombre: c.nombre, hasta: Date.now() + 4000 };
        tostada(`Toca otra vez para quitar a ${c.nombre}. También puedes decir «quita a ${c.nombre.split(' ')[0]} de emergencia».`);
      },
      mover: (i, a) => { const c = contactos[i]; if (c) T.emergenciaMover(c.nombre, a); },
      agregar: () => { dejaDeOir(); callar(); if (lista.length >= (e.maximo || 5)) return tostada(`Ya tienes ${lista.length}. Quita uno antes de agregar otro.`); T.emergenciaAgregar(); },
      probar: () => { dejaDeOir(); callar(); verPrueba(); },
    }), () => p);
    p = P.ayContactos({ contactos }, ac);
    ir(p, { foco: !o.callada, de: () => verContactos({ callada: true }) });
    // Sin nadie guardado la pantalla pregunta a quién; decir un nombre lo agrega
    if (p.oido && !o.callada) conversar(p, { texto: o.texto || O.ayuda.di.contactos({ contactos }), porVoz: !!o.porVoz, acciones: { otra: t => { pedido(`agrega a ${t} como contacto de emergencia`, { porVoz: true }); return true; } } });
    else if (p.oido) p.oido.estado('pausa');
    else if (o.texto && (o.porVoz || S.leer)) di(o.texto);
  }
  /** Antes de guardar al contacto recién elegido en la agenda: a quién y en qué puesto. */
  function verAgregar(d) {
    const cuantos = (emergencia().contactos || []).length;
    let puesto = Math.max(0, Math.min(d.puesto == null ? cuantos : +d.puesto, cuantos)), p = null, primera = true;
    const pinta = () => {
      const cual = O.ayuda.PUESTOS[puesto] || 'último';
      const ac = conOido(Object.assign(base(), {
        guardar: () => { dejaDeOir(); callar(); T.emergenciaGuardar(puesto); },
        cancelar: () => { dejaDeOir(); callar(); T.emergenciaDescartar(); verContactos({ callada: true }); },
        cambiar: c => {
          if (c === 'nombre') { dejaDeOir(); callar(); T.emergenciaDescartar(); return T.emergenciaAgregar(); }
          if (c === 'puesto') { puesto = (puesto + 1) % (cuantos + 1); return pinta(); }
          tostada('La ubicación va para todos tus contactos de emergencia, por mensaje de texto.');
        },
      }), () => p);
      p = P.ayAgregar({ nombre: String(d.nombre || ''), puesto: cual, ubicacion: true }, ac);
      ir(p, { foco: primera });
      conversar(p, { texto: O.ayuda.di.agregar({ nombre: String(d.nombre || ''), puesto: cual }), mudo: !primera, acciones: { guardar: ac.guardar, cancelar: ac.cancelar, cambiar: () => ac.cambiar('puesto') } });
      primera = false;
    };
    pinta();
  }
  /** Probar sin llamar: qué está listo y qué falta. No llama ni le escribe a nadie. */
  function verPrueba() {
    const e = emergencia(), t = telefono(), n = (e.contactos || []).length;
    const pruebas = [
      { txt: t.oyendo ? 'Te oigo con la pantalla apagada' : 'No estoy oyendo «nexa» todo el tiempo', bien: !!t.oyendo, arregla: () => T.escucha(true), boton: 'Encender la escucha' },
      { txt: e.boton !== false ? 'Tres toques al volumen' : 'Los tres toques al volumen están apagados', bien: e.boton !== false, arregla: () => { T.emergenciaBoton(true); verPrueba(); }, boton: 'Encender los tres toques' },
      { txt: !n ? 'No tienes a quién llamar' : e.llamar ? `Puedo llamar a ${n === 1 ? 'tu contacto' : 'tus ' + n + ' contactos'}` : 'Falta el permiso para llamar', bien: !!e.llamar && n > 0, arregla: () => (n ? T.emergenciaPermisos() : verContactos({ callada: true })), boton: n ? 'Dar el permiso' : 'Agregar a alguien' },
      { txt: e.sms ? 'Puedo mandar mensajes de texto' : 'Falta el permiso de mensajes de texto', bien: !!e.sms, arregla: () => T.emergenciaPermisos(), boton: 'Dar el permiso' },
      { txt: e.ubicacion ? (e.siempre ? 'Sé dónde estás' : 'Falta la ubicación con la app cerrada') : 'Falta el permiso de ubicación', bien: !!e.ubicacion && !!e.siempre, arregla: () => (e.ubicacion ? T.emergenciaSiempre() : T.emergenciaPermisos()), boton: 'Dar el permiso' },
    ];
    const mal = pruebas.find(x => !x.bien), bien = pruebas.filter(x => x.bien).length;
    const p = P.ayPrueba({ pruebas: pruebas.map(x => ({ txt: x.txt, bien: x.bien })), arreglo: mal ? { txt: mal.boton } : null }, Object.assign(base(), {
      arreglar: () => mal && mal.arregla(), repetir: () => verPrueba(), listo: () => verContactos({ callada: true }),
    }));
    ir(p, { de: verPrueba });
    if (S.leer) di(`Prueba terminada: ${bien} de ${pruebas.length}.${mal ? ' ' + mal.txt + '.' : ''} No llamé ni escribí a nadie.`);
  }

  // ── Avisos de Lurveta y decisiones del agente ───────────────────────────────
  const rutaAvisos = extra => '/notificaciones/' + (extra || '') + encodeURIComponent(S.usuario);
  async function contarAvisos() {
    if (!S.token || !S.usuario) return;
    const r = await api(rutaAvisos('count/'));
    if (!r.ok) return;
    const antes = S.noLeidas;
    S.noLeidas = +r.d.noLeidas || 0;
    if (!!antes !== !!S.noLeidas) campana();
  }
  /** El punto de la campana cambia en su sitio: repintar la pantalla entera se vería como un parpadeo. */
  function campana() {
    const hay = !!(S.noLeidas || (S.agente && S.agente.pendientes && S.agente.pendientes.length));
    for (const b of raiz.querySelectorAll('.ob-pantalla:not([inert]) .ob-cab [aria-label^="Avisos"]')) { b.classList.toggle('ob-punto', hay); b.setAttribute('aria-label', hay ? 'Avisos: hay algo pendiente' : 'Avisos'); }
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
  const TXT_DECISION = { aprobar: 'aprobar', revisar: 'dejar en revisión', ocultar: 'ocultar', rechazar: 'rechazar' };
  const fraseDecision = d => `${d.ejecutada && !d.deshecha ? 'Decidí' : 'Propongo'} ${TXT_DECISION[d.decision] || d.decision} «${String(d.titulo || 'Publicación').slice(0, 40)}»`;
  async function verAvisos() {
    callar(); dejaDeOir();
    let hoy = [], cargando = true;
    const pinta = () => {
      const d = S.agente && S.agente.pendientes[0];
      const pregunta = d ? { txt: `${fraseDecision(d)}. ¿De acuerdo?`, si: 'De acuerdo', no: 'Verla' } : null;
      const filas = cargando ? [{ txt: 'Un momento…', nota: '' }] : hoy.length ? hoy : [{ txt: 'No tienes avisos por ahora', nota: '' }];
      const p = P.avisos({ pregunta, hoy: filas }, Object.assign(base(), {
        si: () => d && revisar(d, true).then(pinta), no: () => verDecisiones(),
        abrir: a => { if (a && /^[a-f\d]{24}$/i.test(a.id || '')) abrirWeb('/?id=' + a.id); },
        leer: () => di(hoy.length ? hoy.slice(0, 8).map(a => a.txt + (a.sub ? ': ' + a.sub : '')).join('. ') + '.' : 'No tienes avisos por ahora.'),
      }));
      ir(p, { foco: cargando, de: pinta });
    };
    pinta();
    const r = await api(rutaAvisos());
    cargando = false;
    if (r.status === 401 && SESION_FIN.includes(r.d.code)) return cerrarSesion('Tu sesión terminó. Entra otra vez.');
    if (!en('avisos')) return;
    if (!r.ok || !Array.isArray(r.d.notificaciones)) { hoy = [{ txt: r.d.error || 'No pude cargar tus avisos. Inténtalo otra vez.', nota: '' }]; return pinta(); }
    hoy = r.d.notificaciones.slice(0, 30).map(n => { const t = textoAviso(n); return { id: String(n.itemId || ''), txt: `${t.quien} ${t.accion}`, sub: t.sub, nota: [t.sub, hace(n.fecha)].filter(Boolean).join(' · '), nuevo: !n.leida }; });
    pinta();
    // Verlos es leerlos: la campana se apaga
    if (+r.d.noLeidas) api(rutaAvisos('marcar-leidas/'), { metodo: 'PUT' }).then(x => { if (x.ok) S.noLeidas = 0; });
  }
  // GET /nexus/agente y POST /nexus/agente/decisiones/:id/{revisar,deshacer}: solo responden a la cuenta del dueño;
  // para cualquier otra cuenta (o si el servidor aún no las tiene) esta parte no aparece.
  async function leerAgente() {
    const r = await api('/nexus/agente');
    S.agente = r.ok && r.d.ok && Array.isArray(r.d.pendientes) ? r.d : null;
    return S.agente;
  }
  async function revisar(d, acuerdo, deshacer) {
    const r = await api(`/nexus/agente/decisiones/${encodeURIComponent(d.id)}/${deshacer ? 'deshacer' : 'revisar'}`, { metodo: 'POST', cuerpo: deshacer ? {} : { acuerdo } });
    if (!r.ok) { tostada(r.d.error || 'No se pudo guardar. Inténtalo otra vez.'); return false; }
    if (S.agente) S.agente.pendientes = S.agente.pendientes.filter(x => x.id !== d.id);
    tostada(deshacer ? 'Deshecho.' : acuerdo ? 'Anotado: estás de acuerdo.' : 'Anotado: no estás de acuerdo.');
    return true;
  }
  function verDecisiones() {
    const l = (S.agente && S.agente.pendientes) || [];
    if (!l.length) { tostada('Nada espera tu revisión.'); return verAvisos(); }
    const d = l[0], hecha = d.ejecutada && !d.deshecha;
    const sigue = bien => { if (bien) ((S.agente && S.agente.pendientes.length) ? verDecisiones() : verAvisos()); };
    const segura = d.confianza != null ? Math.max(0, Math.min(1, d.confianza > 1 ? d.confianza / 100 : d.confianza)) : .5;
    ir(P.decisiones({ i: 1, de: l.length, segura, titulo: fraseDecision(d), motivo: String((d.razones || [])[0] || 'Sin más detalle.'), autor: String(d.autor || 'alguien'), no: hecha ? 'Deshacer' : 'No estoy de acuerdo' }, Object.assign(base(), {
      si: () => revisar(d, true).then(sigue), no: () => revisar(d, false, hecha).then(sigue),
    })), { de: verDecisiones });
  }

  // ── Permisos y ajustes ──────────────────────────────────────────────────────
  const COMO = 'Toca el botón y se abre Accesibilidad. Busca Nexa en la lista y enciéndela. Si Android dice que es un ajuste restringido, abre la ficha de Nexa, toca los tres puntos de arriba y elige Permitir ajustes restringidos. Después vuelve aquí.';
  function verPermisos() {
    callar(); dejaDeOir();
    if (!T) return verInicio();
    const e = telefono();
    if (PUB && !e.manos) return verPermiso('manos');
    const l = [
      { nombre: 'Micrófono', para: 'Para oírte', si: e.microfono != null ? !!e.microfono : !!(N && N.permisoMicrofono()), boton: 'Dar el micrófono', dar: () => oye({ listo: () => { dejaDeOir(); verPermisos(); }, final: () => verPermisos(), error: () => verPermisos() }) },
      { nombre: 'Accesibilidad', para: 'Para tocar y escribir por ti', si: !!e.manos, boton: 'Encender accesibilidad', dar: () => T.ajustesManos() },
      { nombre: 'Contactos y llamadas', para: 'Para llamar y contestar', si: !!e.contactos, boton: 'Dar contactos y llamadas', dar: () => T.pedirContactos() },
      { nombre: 'Mostrar sobre otras apps', para: 'Para la burbuja', si: !!e.flotante, boton: 'Encender la burbuja', dar: () => { T.flotante(true); verPermisos(); } },
    ];
    const ahora = l.find(x => !x.si);
    ir(P.permisos({ permisos: l.map(x => ({ nombre: x.nombre, para: x.para, estado: x.si ? 'dado' : x === ahora ? 'ahora' : 'falta' })), boton: ahora ? ahora.boton : 'Listo' }, {
      dar: () => (ahora ? ahora.dar() : verInicio()),
      leer: () => { if (conVoz()) di(COMO); else tostada(COMO); },
    }), { de: verPermisos });
  }
  function verAjustes() {
    callar(); dejaDeOir();
    const e = telefono(), em = emergencia();
    // Pantalla 1-5 aprobada: «Voz» con despertar, tonos y leer; debajo, el último problema del oído y cómo preguntar por él
    const grupos = [{ titulo: 'Voz', filas: [
      T ? { id: 'despertar', nombre: 'Despertar con «Nexa»', nota: e.oidoCorto || (e.escucha ? 'Micrófono siempre encendido' : 'Apagado: te oigo cuando tocas la burbuja'), si: !!e.escucha } : null,
      T ? { id: 'sonidos', nombre: 'Tonos al escuchar', nota: 'Un sonido corto al empezar y al terminar', si: e.sonidos !== false } : null,
      N ? { id: 'leer', nombre: 'Leer en voz alta', nota: 'Respuestas y mensajes', si: S.leer } : null,
    ].filter(Boolean) }];
    if (T) grupos.push({ titulo: 'Conversación', filas: [
      { id: 'conversa', nombre: 'Seguir oyendo entre órdenes', nota: 'Se cierra con «gracias» o con silencio', si: e.conversa !== false },
      { id: 'interrumpir', nombre: 'Callarla hablándole encima', nota: 'Mejor con audífonos', si: !!e.interrumpir },
    ] });
    if (T) grupos.push({ titulo: 'Teléfono', filas: [
      { id: 'burbuja', nombre: 'Burbuja sobre otras apps', nota: 'La mueves con el dedo', si: !!e.flotante },
      { id: 'contactos', nombre: 'Contactos y llamadas', si: !!e.contactos },
      { id: 'mensajes', nombre: 'Leer mis mensajes', nota: 'WhatsApp y WhatsApp Business', si: !!e.mensajes },
      { id: 'camara', nombre: 'Ver con la cámara', nota: 'Billetes, papeles y lo que tienes al frente', si: !!e.camara },
      { id: 'ubicacion', nombre: 'Saber dónde estoy', si: !!e.ubicacion },
      { id: 'calendario', nombre: 'Citas en mi calendario', si: !!e.calendario },
      { id: 'volumen', nombre: 'Ayuda con tres toques al volumen', nota: 'Espera 3 segundos antes de llamar', si: em.boton !== false },
      { id: 'avisos', nombre: 'Avisarme de Lurveta', nota: 'Revisa cada 15 minutos', si: !!e.avisos },
    ] });
    grupos.push({ titulo: 'Pantalla', filas: [{ id: 'lista', nombre: 'Inicio en lista', nota: 'Sin dial, con botones grandes', si: S.lista }] });
    if (!grupos[0].filas.length) grupos.shift();
    const problema = T && e.oidoFalla ? { titulo: 'Último problema del oído', nota: e.oidoFalla } : null;
    const p = P.ajustes({ lectura: lectura(), grupos, problema, pista: T ? 'Pregúntame «¿me oyes?» y te digo cómo estoy oyendo.' : '' }, {
      inicio: T && T.inicioOs && T.inicioOs() ? () => T.abrirInicioOs() : null,   // solo la versión de prueba lo trae
      mano: T && T.manoOs && T.manoOs() ? () => T.abrirManoOs() : null,
      volver: () => { if (fuera) history.back(); else verInicio(); },
      tamano: cambiaTamano,
      cambia: (id, si) => {
        if (id === 'lectura') cambiaLectura(si);
        else if (id === 'leer') { S.leer = si; guardado.poner('nexa_leer', si ? '1' : '0'); if (!si) callar(); }
        else if (id === 'lista') { S.lista = si; guardado.poner('nexa_lista', si ? '1' : ''); }
        else if (id === 'despertar' && PUB && si) verMicro(verAjustes);
        else if (id === 'despertar') T.escucha(si);
        else if (id === 'conversa' || id === 'sonidos' || id === 'interrumpir') T.voz(id, si);
        else if (id === 'burbuja') T.flotante(si);
        else if (id === 'volumen') T.emergenciaBoton(si);
        else if (id === 'avisos') { pidioAvisos = si; T.activarAvisos(si); }
        else if (!si) { tostada('Ese permiso se quita en los ajustes de Android, en Aplicaciones, Nexa.'); verAjustes(); }
        else if (PUB && PERMISO[id]) verPermiso(id, verAjustes);
        else if (id === 'contactos') T.pedirContactos();
        else if (id === 'mensajes') T.ajustesMensajes();
        else if (id === 'camara') T.pedirCamara();
        else if (id === 'ubicacion') T.pedirUbicacion();
        else if (id === 'calendario') T.pedirCalendario();
      },
      nueva: confirmarNueva, lurveta: () => abrirWeb('/'), salir: () => cerrarSesion(''),
    });
    // Lo que tiene pantalla propia va con el mismo renglón de «Empezar conversación nueva»
    const van = p.nodo.querySelectorAll('.ob-va'), primero = van[T && T.manoOs && T.manoOs() && T.inicioOs && T.inicioOs() ? 1 : 0];      // «Realidad aumentada» se queda junto a «Lurveta OS como inicio»
    if (primero && T) {
      const va = (txt, al) => { const b = h('button', { type: 'button', class: 'ob-va', onclick: al }, O.maqueta.linea(19, txt, { p: 500, tag: 'span' }), O.icono('flecha', 24, 1.8)); b.style.setProperty('--sep', '0px'); return b; };
      primero.after(
        ...(PUB ? [va('Tu plan', () => verMiPlan()), va('Tu micrófono', () => verMicro(verAjustes)), va('Tus datos', () => verDatos())] : []),
        va('Contactos de emergencia', () => verContactos({ callada: true })),
        va('Tu app con cada persona', () => verApps()),
        va('Lo que aprendí de ti', () => verAprendi()),
        va('Recordatorios y citas', () => verRecLista({})),
        va('Mis lugares', () => pedido('¿Qué lugares tengo guardados?', {})),
        va('Mis rutinas', () => pedido('¿Qué rutinas tengo?', {})),
        ...(!T.haySolas || T.haySolas() ? [va('Lo que hago sola', () => verSolas({}))] : []),
        ...(json(T.encargos && T.encargos(), {}).hay ? [va('Tus encargos', () => { verEncargos({}); if (T.encargosMirar) T.encargosMirar(); })] : []),
        ...(T.hayCreaciones && T.hayCreaciones() > 0 ? [va('Mis creaciones', () => T.creaciones())] : []),
        ...(PUB ? [] : [va('Permisos de Nexa', () => verPermisos())]));
    }
    ir(p, { de: verAjustes });
  }
  // ── La versión pública (0.7): micrófono, permisos, datos, planes y compra ────────────────────────────
  const dice = t => { if (S.leer) di(t); };
  /** Lee la pantalla y, si se puede dictar, espera una respuesta corta. opciones: [[expresión, acción]]. Lo que no sea eso es una orden normal. */
  async function preguntaVoz(p, texto, opciones) {
    if (!S.leer || !conVoz()) return;
    await di(texto);
    if (escena.actual !== p || !conDictado() || !(N && N.permisoMicrofono()) || telefono().conversa === false) return;
    oye({ final: t => { if (escena.actual !== p || !t) return; const l = llano(t), o = opciones.find(x => x[0].test(l)); if (o) o[1](); else if (!CIERRE.test(l)) pedido(t, { porVoz: true }); }, error: () => {} });
  }

  // ── Lámina 9: aceptar los Términos (solo la pública) ──────────────────────────────────────────────────
  // Va después de entrar y antes del micrófono y de cualquier permiso. Cuenta solo cuando el servidor responde bien: Nexa
  // nunca acepta por la persona, ni la edad. La emergencia no depende de esto («Pedir ayuda» abre el marcador sin permiso).
  const TM = O.terminos;
  let tm = null;                     // { info, modo, despues, p, lee, intentos, guardando, tecla }
  const terminosHechos = () => !PUB || !!(T && typeof T.terminos === 'function' ? T.terminos() : guardado.leer('nexa_terminos'));
  const terminosGuarda = v => { if (T && typeof T.terminosGuardar === 'function') T.terminosGuardar(v || ''); else guardado.poner('nexa_terminos', v || ''); };
  const terminosTecla = si => { if (T && typeof T.terminosTecla === 'function') T.terminosTecla(!!si); if (tm) tm.tecla = !!si; };
  const tmPantalla = si => { if (T && typeof T.terminosPantalla === 'function') T.terminosPantalla(!!si); };
  const terminosEstado = () => json(T && typeof T.terminosEstado === 'function' && T.terminosEstado(), {});
  /** Lo que se puede pedir al servidor sin haber aceptado: entrar, aceptar, actualizar y borrar lo suyo. */
  const rutaLibre = (ruta, metodo) => { const r = String(ruta).split('?')[0]; return /^\/(?:auth\/|legal\/aceptacion$|nexus\/app\/version$|nexus\/app\/apk\/)/.test(r) || metodo === 'DELETE' && /^\/(?:nexus\/(?:datos|historial)$|(?:nexus\/)?(?:casa|creaciones)(?:\/|$))/.test(r); };

  async function verTerminos(despues) {
    callar(); dejaDeOir(); terminosTecla(false);
    const r = await api('/legal/aceptacion', { ms: 12000 });
    if (r.status === 401) return cerrarSesion(SESION_FIN.includes(r.d.code) ? 'Tu sesión terminó. Entra otra vez.' : '');
    if (!r.ok || typeof r.d.aceptada !== 'boolean') {
      if (terminosHechos()) return despues();             // sin internet y ya se sabe que aceptó: entra normal
      return verTerminosSinRed(despues);
    }
    S.terminosVisto = Date.now();
    if (r.d.aceptada) { terminosGuarda(r.d.version); return despues(); }
    terminosGuarda('');
    tm = { info: r.d, modo: r.d.anterior ? 'cambio' : 'primera', despues, intentos: 0 };
    mostrarTerminos(true);
  }
  // Para las pruebas del emulador (y sin daño en uso): vuelve a consultar los Términos como al abrir
  window.nexaTerminos = () => { if (PUB && !S.token && cofre) { const x = sesionInicial(); S.token = x.token; S.usuario = x.usuario || S.usuario; } if (PUB && S.token) { terminosYa = false; tm = null; verTerminos(() => { terminosYa = true; verInicio(); }); } };
  /** Una vez al día, al volver a Inicio: si cambiaron, se preguntan otra vez. Nunca en medio de una tarea o una emergencia. */
  function revisarTerminos() {
    if (!PUB || !S.token || Date.now() - (S.terminosVisto || 0) < 864e5 || S.tarea || S.pensando || S.enviando) return;
    S.terminosVisto = Date.now();
    api('/legal/aceptacion', { ms: 12000 }).then(r => { if (r.ok && r.d.aceptada === false && en('inicio') && !S.tarea) verTerminos(verInicio); });
  }
  const docsDe = () => (tm && tm.info && Array.isArray(tm.info.documentos) ? tm.info.documentos : []).filter(d => d && /^(?:terminos|privacidad)$/.test(d.id));
  function mostrarTerminos(leer) {
    callar(); dejaDeOir(); terminosTecla(false); tmPantalla(true);
    const e = terminosEstado();
    const p = P.terminos({ modo: tm.modo, documentos: docsDe(), grande: letraGrande() }, {
      acepto: () => aceptar(), no: () => noAcepta(), doc: id => verDocTerminos(id), leer: () => leerTerminos(), decir: () => decirTerminos(), ayuda: () => pedirAyudaSinAceptar(),
    });
    tm.p = p; tm.pantalla = 'terminos';
    ir(p, { casa: true });
    if (e.volumenCero && T && T.terminosVibra) { T.terminosVibra(); p.estado(TM.di.volumen); }
    if (leer && !e.lector) leePregunta(p, TM.di[tm.modo]);    // con TalkBack, Nexa no habla encima y la tecla no se usa
  }
  /** Lee (si hace falta, el texto de antes) y la pregunta. Solo si terminó de leerla entera, la tecla de volumen vale. */
  async function leePregunta(p, antes, otraVez) {
    const bien = await di(`${antes ? antes + ' ' : ''}${TM.PREG} ${TM.di.tecla}`);
    if (!tm || escena.actual !== p) return;
    if (bien) return terminosTecla(true);
    if (!otraVez && conVoz()) { await new Promise(ok => setTimeout(ok, 400)); if (tm && escena.actual === p && !tm.guardando) leePregunta(p, '', true); }   // se cortó: vuelve a leer la pregunta
  }
  /** 9-2: «Léemelo». El resumen del servidor (manda sobre la pantalla), la pregunta y cómo contestar. */
  async function leerTerminos() {
    callar(); dejaDeOir(); terminosTecla(false); tmPantalla(true);
    const resumen = TM.di.resumen(tm.info.resumen);
    const p = P.terminosLee({ cambio: tm.modo === 'cambio', grande: letraGrande() }, { acepto: () => aceptar(), no: () => noAcepta() });
    tm.p = p; tm.pantalla = 'lee';
    ir(p, { casa: true });
    const texto = `${resumen} ${TM.PREG} ${TM.di.tecla}`, t0 = Date.now(), dura = Math.max(4000, texto.length * 62);
    let vivo = true; const paso = () => { if (!vivo || escena.actual !== p) return; p.avance(Math.min(.98, (Date.now() - t0) / dura)); requestAnimationFrame(paso); }; paso();
    const bien = await di(texto); vivo = false;
    if (!tm || escena.actual !== p) return;
    p.avance(1);
    if (bien && !terminosEstado().lector) terminosTecla(true);
    else if (!bien && conVoz()) leePregunta(p, '', true);
  }
  /** Un documento dentro de la app: «Volver» regresa a la misma pantalla. */
  function verDocTerminos(id) {
    callar(); dejaDeOir(); terminosTecla(false);
    const d = docsDe().find(x => x.id === id); if (!d) return;
    const titulo = id === 'terminos' ? `Términos ${d.version}` : `Privacidad ${d.version}`;
    let parrafos = null;
    const p = P.terminosDoc({ titulo }, { volver: () => { callar(); mostrarTerminos(false); }, leer: () => { if (parrafos && parrafos.length) di(TM.di.documento(parrafos)); } });
    tm.p = p; tm.pantalla = 'doc'; tm.doc = id; tm.docPon = l => { parrafos = l; p.pon(l); };
    ir(p, { casa: true });
    if (T && typeof T.terminosDocumento === 'function') T.terminosDocumento(id);
    else abrirWeb(id === 'terminos' ? '/public/terminos_condiciones.html' : '/public/politica-privacidad.html');
  }
  /** 9-5: decirlo. Sin permiso del micrófono, primero se explica para qué es; Android pregunta en su ventana. */
  function decirTerminos(sinExplicar) {
    callar(); dejaDeOir(); terminosTecla(false);
    if (!conDictado()) return tostada('Este teléfono no tiene activo el reconocimiento de voz de Android. Usa los botones o el volumen.');
    if (!sinExplicar && !(N && N.permisoMicrofono())) {
      const p = P.permiso({ titulo: 'Tu micrófono', pide: 'Para esto necesito el micrófono', hago: ['Lo uso ahora para oír tu respuesta'], nohago: ['No guardo tu voz'], toque: VENTANA, abrir: 'Seguir' }, { volver: () => mostrarTerminos(false), abrir: () => decirTerminos(true), no: () => mostrarTerminos(false) });
      tm.p = p; tm.pantalla = 'permiso'; return ir(p, { casa: true });
    }
    const p = P.terminosVoz({ cambio: tm.modo === 'cambio', grande: letraGrande() }, { acepto: () => aceptar(), no: () => noAcepta() });
    tm.p = p; tm.pantalla = 'voz'; tm.intentos = 0;
    ir(p, { casa: true });
    pregunta(p, `${TM.PREG} ${TM.di.frase}`);
  }
  /** Pregunta y oye. El micrófono se abre 0,7 s después de que Nexa terminó, para que no se oiga a sí misma. Solo el resultado final cuenta. */
  async function pregunta(p, texto) {
    await di(texto);
    if (!tm || escena.actual !== p) return;
    await new Promise(ok => setTimeout(ok, 700));
    if (!tm || escena.actual !== p || tm.guardando) return;
    const otra = () => { if (!tm || escena.actual !== p) return; if (++tm.intentos >= 2) { p.estado(TM.di.noEntendi); return di(`${TM.di.noEntendi} Usa los botones de abajo.`); } pregunta(p, `${TM.di.noEntendi} ${TM.PREG} ${TM.di.frase}`); };
    oye({ nivel: v => p.nivel && p.nivel(v),
      final: t => {
        if (!tm || escena.actual !== p) return;
        const k = TM.entiende(t);                          // lo dicho no se guarda: se mira aquí y se suelta
        if (k === 'acepto') return aceptar();
        if (k === 'no') return noAcepta();
        if (k === 'leer') return leerTerminos();
        if (k === 'tuya') { p.estado(TM.di.tuya); return di(`${TM.di.tuya} ${TM.PREG}`).then(() => otra()); }
        otra();
      },
      error: () => otra() });
  }
  /** Acepto: POST con la versión que dio el GET. Mientras, los botones quietos. Solo con respuesta buena se guarda y sigue. */
  async function aceptar() {
    if (!tm || tm.guardando) return;
    callar(); dejaDeOir(); terminosTecla(false);
    tm.guardando = true;
    const p = tm.p.estado ? tm.p : null;
    if (p) { p.quieto(true); p.estado(TM.di.guardando + '…'); }
    const r = await api('/legal/aceptacion', { metodo: 'POST', cuerpo: { version: tm.info.version, acepto: true }, ms: 20000 });
    tm.guardando = false;
    if (r.ok && r.d && r.d.success !== false && r.d.version === tm.info.version) {
      terminosGuarda(r.d.version); tmPantalla(false);
      const sigue = tm.despues; tm = null;
      tostada(TM.di.listo); di(TM.di.listo);
      return sigue();
    }
    if (r.status === 401) return cerrarSesion(SESION_FIN.includes(r.d.code) ? 'Tu sesión terminó. Entra otra vez.' : '');
    if (r.status === 409) {                                 // cambiaron mientras: se muestran otra vez, nunca se acepta solo
      tostada(TM.di.cambiaron); await di(TM.di.cambiaron);
      return verTerminos(tm ? tm.despues : verInicio);
    }
    if (r.status === 0) return verTerminosSinRed(tm.despues);
    if (p) { p.quieto(false); p.estado(TM.di.noGuardo, true); p.foco('acepto'); }
    di(TM.di.noGuardo);
  }
  /** Ahora no (9-6): lo de siempre sigue; lo que usa el servidor espera. */
  function noAcepta() {
    if (!tm || tm.guardando) return;
    callar(); dejaDeOir(); terminosTecla(false); tmPantalla(true);
    const t = tm;
    const p = P.terminosNo({}, {
      escribir: () => { if (!(T && typeof T.terminosCorreo === 'function' && T.terminosCorreo(String(t.info.contacto || '')))) tostada(`Escríbenos a ${t.info.contacto || 'Lurveta'}.`); },
      ver: () => { tm = t; mostrarTerminos(true); },
      ayuda: () => pedirAyudaSinAceptar(),
      seguir: () => { callar(); tm = null; tmPantalla(false); t.despues(); },
      solo: () => { callar(); tm = null; tmPantalla(false); t.despues(); },
      salir: () => { callar(); tm = null; tmPantalla(false); cerrarSesion(); },
    });
    tm.p = p; tm.pantalla = 'no';
    ir(p, { casa: true });
    if (!terminosEstado().lector) di(TM.di.no);
  }
  /** 9-7: sin internet no se guarda ni se da por aceptado. */
  function verTerminosSinRed(despues) {
    callar(); dejaDeOir(); terminosTecla(false); tmPantalla(true);
    const p = P.terminosSinRed({}, { ayuda: () => pedirAyudaSinAceptar(), otra: () => verTerminos(despues), seguir: () => { callar(); tm = null; tmPantalla(false); despues(); } });
    if (tm) { tm.p = p; tm.pantalla = 'sin-red'; }
    ir(p, { casa: true });
    if (!terminosEstado().lector) di(TM.di.sinRed);
  }
  /** «Pedir ayuda» sin aceptar: el marcador, con el primer contacto de emergencia o la línea del país. La persona toca llamar. */
  function pedirAyudaSinAceptar() {
    callar(); dejaDeOir();
    const t = T && typeof T.pedirAyuda === 'function' ? T.pedirAyuda() : '';
    if (t) tostada(t); else tostada('Marca el número de emergencias de tu país.');
  }
  /** La tecla de volumen (la parte nativa avisa): 9-3 mientras se mantiene, y al llegar a 3 s, la misma respuesta que el botón. */
  function teclaDeTerminos(d) {
    if (!tm) return;
    if (d.que === 'empieza') {
      const de = tm.p, sube = d.tecla === 'subir';
      tm.oprime = P.terminosOprime({ tecla: d.tecla, documentos: docsDe() }, { cancelar: () => { terminosTecla(false); vuelveDeOprimir(de); } });
      tm.oprimeDe = de; tm.oprime.cuenta(0, 0);
      ir(tm.oprime, { casa: true });
      di(sube ? TM.di.oprime : TM.di.oprimeNo);
      return;
    }
    if (d.que === 'segundo' && tm.oprime) { tm.oprime.cuenta(d.segundos, d.segundos / 3); if (d.segundos < 3) di(d.segundos === 1 ? 'dos' : 'uno'); return; }
    if (d.que === 'suelta') { const de = tm.oprimeDe; tm.oprime = null; di(d.tecla === 'subir' ? 'No aceptaste nada.' : 'No pasa nada.'); vuelveDeOprimir(de); return; }
    if (d.que === 'listo') {
      const de = tm.oprimeDe; tm.oprime = null;
      if (de && escena.actual !== de) { de.nodo.inert = false; ir(de, { casa: true }); }
      return d.tecla === 'subir' ? aceptar() : noAcepta();
    }
  }
  function vuelveDeOprimir(de) {
    if (!tm) return;
    if (de) { tm.p = de; de.nodo.inert = false; ir(de, { casa: true }); }
    if (!terminosEstado().lector) setTimeout(() => { if (tm && escena.actual === de) terminosTecla(true); }, 300);    // ya había leído la pregunta: la tecla sigue valiendo
  }

  /** 7-1: la persona elige cuándo se abre el micrófono. Nada queda encendido sin que lo escoja. */
  function verMicro(despues) {
    callar(); dejaDeOir();
    const e = telefono(), sigue = typeof despues === 'function' ? despues : verInicio;
    const elige = siempre => {
      callar(); dejaDeOir(); guardado.poner('nexa_micro', siempre ? 'siempre' : 'toque');
      T.escucha(siempre);                                    // pide el permiso si hace falta; «solo si toco» la apaga
      if (!siempre && !(N && N.permisoMicrofono()) && conDictado()) { oye({ listo: () => { dejaDeOir(); sigue(); }, final: () => sigue(), error: () => sigue() }); return; }
      sigue();
    };
    const p = P.micro({ siempre: guardado.leer('nexa_micro') ? !!e.escucha : null }, { volver: sigue, seguir: elige });
    ir(p);
    preguntaVoz(p, O.publica.di.micro, [
      // Primero lo que lo deja apagado: «Nexa, solo si toco» o «no quiero que esté siempre encendido» nunca lo encienden
      [/\b(?:toco|toque|toca|tocar|tocarla|burbuja|segunda)\b|\b(?:no|nunca)\b.*\b(?:siempre|encendid[oa]|diga|oigas|primera)\b|^solo(?: eso)?$/, () => elige(false)], [/\b(?:diga|siempre|primera|encendido)\b|^(?:con )?nexa$/, () => elige(true)]]);
  }

  // 7-2: antes de abrir cada permiso, para qué es, qué no hace y quién da el último toque
  const AJUSTES = 'Te abro la pantalla de Android. Busca Nexa y enciéndelo. Yo no lo toco por ti.', VENTANA = 'Android te lo pregunta en su ventana. Toca Permitir. Yo no lo toco por ti.';
  const PERMISO = {
    manos: { titulo: 'Usar tu teléfono', pide: 'Para esto necesito la accesibilidad de Android', hago: ['Abro, toco y escribo lo que me pides', 'Te leo lo que hay en la pantalla'], nohago: ['No toco nada sin que lo pidas', 'No entro a la app de tu banco'], toque: AJUSTES, abrir: () => T.ajustesManos(), dado: () => !!telefono().manos },
    mensajes: { titulo: 'Leerte los mensajes', pide: 'Para esto necesito ver tus notificaciones', hago: ['Te digo quién escribió y te lo leo', 'Respondo solo lo que me dictes'], nohago: ['No guardo los mensajes que te leo', 'No entro a la app de tu banco'], toque: AJUSTES, abrir: () => T.ajustesMensajes(), dado: () => !!telefono().mensajes },
    contactos: { titulo: 'Llamar y escribir', pide: 'Para esto necesito tus contactos y llamadas', hago: ['Busco a quién llamar o escribir', 'Te digo quién llama y contesto si quieres'], nohago: ['No llamo a nadie sin que lo pidas', 'No cambio ni borro contactos'], toque: VENTANA, boton: 'Seguir', abrir: () => T.pedirContactos(), dado: () => !!telefono().contactos },
    camara: { titulo: 'Ver con la cámara', pide: 'Para esto necesito abrir tu cámara', hago: ['Te digo de cuánto es un billete', 'Leo papeles y te cuento qué hay al frente'], nohago: ['No guardo lo que ve la cámara', 'No la abro sin que lo pidas'], toque: VENTANA, boton: 'Seguir', abrir: () => T.pedirCamara(), dado: () => !!telefono().camara },
    ubicacion: { titulo: 'Saber dónde estás', pide: 'Para esto necesito tu ubicación', hago: ['Te digo dónde estás y cómo llegar', 'Va en tu mensaje si pides ayuda'], nohago: ['No la publico en Lurveta', 'No se la mando a nadie más'], toque: VENTANA, boton: 'Seguir', abrir: () => T.pedirUbicacion(), dado: () => !!telefono().ubicacion },
    calendario: { titulo: 'Tus citas', pide: 'Para esto necesito ver tu calendario', hago: ['Anoto las citas que me dictes', 'Te aviso antes de cada una'], nohago: ['No borro citas que no me pidas', 'No invito a nadie'], toque: VENTANA, boton: 'Seguir', abrir: () => T.pedirCalendario(), dado: () => !!telefono().calendario },
  };
  let permisoAbierto = null;
  function verPermiso(cual, despues) {
    callar(); dejaDeOir();
    const x = PERMISO[cual], sigue = () => { permisoAbierto = null; (despues || verCasa)(); }, abrir = () => { callar(); dejaDeOir(); x.abrir(); };
    permisoAbierto = { dado: x.dado, sigue: () => { tostada('Listo, ya puedo.'); sigue(); } };
    const p = P.permiso({ titulo: x.titulo, pide: x.pide, hago: x.hago, nohago: x.nohago, toque: x.toque, abrir: x.boton || 'Abrir Ajustes' }, { volver: sigue, abrir, no: sigue });
    ir(p, { de: () => { if (x.dado()) permisoAbierto && permisoAbierto.sigue(); } });
    preguntaVoz(p, `${x.pide}. ${x.hago.join('. ')}. ${x.nohago.join('. ')}. ${x.toque}`, [[/^(?:no|ahora no|despues|cancela)/, sigue], [/^(?:si|abre|abrir|dale|sigue|seguir|listo|de una|ok)/, abrir]]);
  }

  // 7-5 y 7-6
  function verDatos() {
    callar(); dejaDeOir();
    const p = P.datos({}, { volver: verAjustes, borrar: verBorrar }); ir(p);
    preguntaVoz(p, O.publica.di.datos, [[/^(?:si )?(?:borra|borralo|borrar)/, verBorrar], [/^(?:listo|no|volver)/, verAjustes]]);
  }
  let borrando = false;
  function verBorrar() {
    callar(); dejaDeOir();
    const no = () => { callar(); dejaDeOir(); if (!borrando) verDatos(); };
    const si = () => { if (borrando) return; borrando = true; callar(); dejaDeOir(); tostada('Borrando…'); T.borrarDatos(); };
    const p = P.borrar({}, { si, no }); ir(p);
    preguntaVoz(p, O.publica.di.borrar, [
      // Borrarlo todo pide un sí sin peros: «sí, pero espera» u «ok, olvídalo» no borran
      [/\b(?:no|nada|mejor|pero|esper\w*|cancel\w*|olvid\w*|dej[aeo]\w*|quit\w*|par[ae](?:lo|le)?|volver)\b/, no], [/^(?:(?:si|dale|claro|ok|de una|por favor|nexa|ya|hazlo|hagale|borr[ae](?:lo|la|los|las)?|elimin[ae](?:lo)?|todo|estoy segur[oa]) ?)+$/, si]]);
  }
  function datosBorrados(cuenta) {
    borrando = false; S.turnos = []; S.viejos = []; S.espera = null;
    const t = cuenta ? 'Listo, borré todo lo que sabía de ti. Tus contactos de emergencia siguen guardados.' : 'Borré todo lo de este celular. Lo de tu cuenta no pude, porque no hubo conexión. Pídemelo otra vez cuando tengas internet.';
    pon('nexa', t); verConversacion({ texto: t });
  }

  // Los planes: qué trae cada uno y cuánto vale lo dice siempre el servidor
  let tienda = null;
  async function leerTienda() {
    const [c, m] = await Promise.all([api('/tienda/catalogo', { sinSesion: true }), api('/nexus/app/plan')]);
    if (m.status === 401 && SESION_FIN.includes(m.d.code)) { cerrarSesion('Tu sesión terminó. Entra otra vez.'); return null; }
    if (!c.ok || !m.ok || !Array.isArray(c.d.planes)) { tostada((!c.ok ? c : m).d.error || 'No pude cargar los planes. Inténtalo otra vez.'); return null; }
    const precios = av => c.d.planes.filter(x => !!x.avanzado === av).sort((a, b) => a.dias - b.dias);
    tienda = { mio: m.d.plan || 'gratis', hasta: m.d.hasta, funciones: O.publica.conUso(m.d.funciones || [], c.d.nexaPremium), premium: precios(false), avanzado: precios(true), metodos: c.d.metodos || {}, local: c.d.local || {}, nexa: c.d.nexaPremium || {} };
    return tienda;
  }
  const conTienda = async fn => { callar(); dejaDeOir(); const aqui = escena.actual, d = await leerTienda(); if (d && escena.actual === aqui) fn(d); };
  const desde = l => (l.length ? 'desde US$' + Math.min(...l.map(x => x.usd)).toLocaleString('es-CO', { minimumFractionDigits: 2 }) : '');
  const sinUso = d => d.funciones.filter(f => !/^uso_/.test(f.id));      // poder usarla más no es una función aparte
  function verPlanes() { return conTienda(d => {
    const hay = x => O.publica.trae(x, sinUso(d)).length;
    const datos = { mio: d.mio, planes: [{ id: 'gratis', nombre: 'Gratis', precio: 'US$0', nota: O.publica.uso('gratis', d.nexa) }, { id: 'premium', nombre: 'Premium', precio: desde(d.premium), nota: d.funciones.some(f => f.plan === 'premium' && !['conversar_mas', 'uso_premium'].includes(f.id)) ? 'Cosas que se hacen solas y más conversación' : 'Más conversación, con el modelo más potente' },
      { id: 'avanzado', nombre: 'Avanzado', precio: desde(d.avanzado), nota: hay('avanzado') ? 'Todo lo de Premium, a tu medida' : 'Todo lo de Premium y más espacio en Lurveta' }].filter(x => x.precio) };
    const p = P.planes(datos, { volver: verAjustes, comparar: () => pintaPlan('premium', d), elegir: x => (x.id === d.mio && x.id !== 'gratis' ? verMiPlan() : x.id === 'gratis' ? null : pintaPlan(x.id, d)) });
    ir(p, { de: null });
    preguntaVoz(p, O.publica.di.planes(datos), [[/avan[sz]ado/, () => pintaPlan('avanzado', d)], [/premiu|premium/, () => pintaPlan('premium', d)]]);
  }); }
  const verPlan = cual => conTienda(d => pintaPlan(cual, d));
  function pintaPlan(cual, d) {
    callar(); dejaDeOir();
    const precios = d[cual], gb = (/(\d+) GB/.exec((precios[0] && precios[0].resumen) || '') || [])[1];
    const extra = cual === 'avanzado' && !O.publica.trae('avanzado', sinUso(d)).length ? ['Todo lo de Premium', ...(gb ? [`${gb} GB para tus archivos en Lurveta`] : [])] : [];
    if (!precios.length) return tostada('Ese plan no está a la venta ahora.');
    const p = P.plan({ plan: cual, precios, sel: Math.max(0, precios.findIndex(x => x.dias === 30)), funciones: d.funciones, extra }, { volver: verPlanes, pagar: x => verPagar(x, d), otro: () => pintaPlan(cual === 'avanzado' ? 'premium' : 'avanzado', d) });
    ir(p);
    const por = dias => () => verPagar(precios.find(x => (dias > 300 ? x.dias > 300 : x.dias === dias)) || precios[p.sel], d);
    preguntaVoz(p, O.publica.di.plan({ plan: cual, precios, funciones: d.funciones, extra }) + ' Dime por cuánto tiempo lo quieres.', [[/^(?:no|ahora no|despues|volver)/, verPlanes], [/\b(?:siete|7|semana)\b/, por(7)], [/\b(?:ano|365)\b/, por(365)], [/\b(?:treinta|30|mes)\b/, por(30)], [/avan[sz]ado/, () => pintaPlan('avanzado', d)], [/premium/, () => pintaPlan('premium', d)]]);
  }
  function verMiPlan() { return conTienda(async d => {
    if (d.mio === 'gratis') return verPlanes();
    const c = await api('/nexus/cuota'), u = c.ok && c.d.uso || {}, lim = Array.isArray(u.limites) ? u.limites : [], v = c.ok && Array.isArray(c.d.premiumLimites) ? c.d.premiumLimites[0] : null,
      // El que se acaba antes manda. El otro se dice si no lo contradice: quien compró con el cupo de antes puede tener uno en cero y seguir
      uno = u.primero || lim.slice().sort((a, b) => a.queda - b.queda)[0] || (v && v.max > 0 ? { id: '3h', queda: Math.floor(100 * Math.max(0, Math.min(1, v.quedan / v.max))), reinicio: v.reinicio } : null),
      dos = uno && lim.find(x => x.id !== uno.id && x.queda >= uno.queda), l = [uno, dos].find(x => x && x.id !== 'semana'), sem = [uno, dos].find(x => x && x.id === 'semana'), dias = Math.max(1, Math.ceil((new Date(d.hasta) - Date.now()) / 864e5));
    const hora = f => { const x = new Date(f), hh = x.getHours(); return `${hh > 12 ? hh - 12 : hh || 12}${x.getMinutes() ? ':' + String(x.getMinutes()).padStart(2, '0') : ''} ${hh < 12 ? 'a. m.' : 'p. m.'}`; };
    const nombre = d.mio === 'avanzado' ? 'Avanzado' : 'Premium', filas = [l && ['Tu uso de Nexa', `Te queda ${l.queda} % hasta las ${hora(l.reinicio)}`], sem && ['Tu uso esta semana', `Te queda ${sem.queda} % hasta el ${['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][new Date(sem.reinicio).getDay()]}`], ['Asistencia', 'Gratis, con o sin plan']].filter(Boolean);
    const p = P.miPlan({ nombre, hasta: d.hasta, dias, total: dias > 30 ? 365 : 30, filas }, { volver: verAjustes, renovar: () => pintaPlan(d.mio, d) });
    ir(p);
    preguntaVoz(p, `Tienes ${nombre} hasta el ${O.publica.dia(d.hasta)}: te quedan ${dias} día${dias === 1 ? '' : 's'}. No se renueva solo.${l ? ` De tu uso de Nexa te queda ${l.queda} por ciento hasta las ${hora(l.reinicio)}` : ''}${sem ? `${l ? ', y' : ' De tu uso de Nexa te queda'} ${sem.queda} por ciento de esta semana` : ''}`, [[/renov|renuev/, () => pintaPlan(d.mio, d)], [/^(?:listo|no)/, verAjustes]]);
  }); }

  // La compra: la ventana es del proveedor y ahí paga la persona. El plan lo enciende el servidor; aquí solo se pregunta cómo va.
  let pago = null;           // { id, medio, nombre, dias, plan, fuera, turno }
  const nombreDe = x => (x.avanzado ? 'Avanzado' : 'Premium');
  const hastaCon = (x, d) => new Date(Math.max(Date.now(), d.mio !== 'gratis' && (!x.avanzado || d.mio === 'avanzado') ? +new Date(d.hasta) : 0) + x.dias * 864e5);
  function verPagar(x, d, medio, antes = '') {
    callar(); dejaDeOir();
    const l = [], pesos = d.local['plan:' + x.id];
    if (d.metodos.ventana && pesos) l.push({ id: 'mercadopago', monto: pesos, moneda: (d.metodos.mercadopago && d.metodos.mercadopago.moneda) || 'COP' });
    if (d.metodos.paypal) l.push({ id: 'paypal', monto: x.usd, moneda: 'USD' });
    if (!l.length) return tostada('Los pagos no están disponibles en este momento. Inténtalo más tarde.');
    const datos = { nombre: nombreDe(x), dias: x.dias, hasta: hastaCon(x, d), medios: l, sel: Math.max(0, l.findIndex(m => m.id === medio)), regalo: x.monedasRegalo || 0 };
    const p = P.pagarCon(datos, { volver: () => pintaPlan(x.avanzado ? 'avanzado' : 'premium', d), pagar: m => abrirPago(p, x, d, m) });
    ir(p);
    preguntaVoz(p, (antes ? antes + ' ' : '') + O.publica.di.pagar(datos), [[/^(?:no|ahora no|volver|cancela)/, () => pintaPlan(x.avanzado ? 'avanzado' : 'premium', d)], ...l.map(m => [m.id === 'paypal' ? /pay ?pal|dolar/ : /mercado|pse|tarjeta|peso|saldo/, () => abrirPago(p, x, d, m)])]);
  }
  let pagando = false;       // una sola petición de pago a la vez, venga de un toque, de la voz o de la pregunta
  /** si: las preguntas del servidor que la persona ya aceptó en esta compra. Sin ninguna, la petición es la de siempre. */
  async function abrirPago(p, x, d, m, si = []) {
    if (escena.actual !== p) return;
    if (pagando) return tostada('Un momento.');
    pagando = true; callar(); dejaDeOir(); p.espera(true);
    let r;
    try { r = await api('/tienda/ventana', { metodo: 'POST', cuerpo: Object.assign({ producto: 'plan:' + x.id, medio: m.id, visto: x.usd }, si.length ? { si } : {}), ms: 30000 }); } finally { pagando = false; }
    if (escena.actual !== p) return p.espera(false);
    if (r.status === 401 && SESION_FIN.includes(r.d.code)) return cerrarSesion('Tu sesión terminó. Entra otra vez.');
    // El precio cambió con esta pantalla abierta: no se cobró nada. Se trae el de hoy y se vuelve a preguntar; quien decide es la persona
    if (r.d.code === 'PRECIO_CAMBIO') {
      p.espera(false);
      return conTienda(d2 => {
        const x2 = [...d2.premium, ...d2.avanzado].find(y => y.id === x.id), t = 'El precio de este plan cambió y no se te cobró nada.';
        tostada(t); if (!x2) { dice(t); return verPlanes(); }
        verPagar(x2, d2, m.id, t);
      });
    }
    const base0 = { medio: m.id, x, d, turno: 0 }, q = !r.ok && r.d.pregunta;
    // Antes de cobrar, el servidor pregunta algo: solo la persona contesta. Si vuelve a preguntar lo ya aceptado, no se insiste
    if (q && q.texto && q.boton && q.si && !si.includes(String(q.si))) return preguntaPago({ texto: String(q.texto), boton: String(q.boton), que: `${nombreDe(x)} por ${O.publica.tiempo(x.dias)}`, monto: m.monto, moneda: m.moneda }, pp => abrirPago(pp, x, d, m, [...si, String(q.si)]));
    // Un pago de antes sin resolver: se dice y no se vuelve a pedir. Aunque la compra siga «abierta», no es que haya salido sin pagar
    if (r.d.code === 'PAGO_POR_CONFIRMAR' || (r.d.code === 'PAGO_PENDIENTE' && !r.d.compra)) return pagoEnDuda(r.d.error);
    if (!r.ok && r.d.compra) { pago = Object.assign(base0, { id: r.d.compra.id, medio: r.d.compra.medio }); return pintaCompra(r.d.compra); }      // ya pagada o en revisión: no se cobra otra vez
    if (!r.ok || !r.d.url) { p.espera(false); const t = r.d.error || 'No se pudo abrir la ventana de pago. Inténtalo en un momento.'; tostada(t); return dice(t); }
    pago = Object.assign(base0, { id: String(r.d.compra.id), medio: m.id, fuera: true });
    if (!T.abrirPago(String(r.d.url), pago.id)) { pago = null; p.espera(false); const t = 'No pude abrir la ventana de pago: este celular no tiene un navegador que la muestre.'; tostada(t); return dice(t); }
    // Detrás de la ventana queda «Confirmando»: es lo que se ve al volver
    setTimeout(() => { if (pago && escena.actual === p) verConfirmando(); }, 400);
  }
  /** La pregunta del servidor antes de cobrar. Sigue solo con el botón o con su frase completa dicha en voz alta; un «sí» suelto no compra. */
  function preguntaPago(q, sigue) {
    callar(); dejaDeOir();
    const no = () => { if (escena.actual !== p) return; callar(); dejaDeOir(); verInicio(); const t = 'No compré nada y no se te cobró.'; tostada(t); dice(t); };
    const si = () => sigue(p);             // abrirPago no deja salir dos peticiones ni seguir si ya se cambió de pantalla
    const p = P.pagoPregunta(q, { volver: no, si, no });
    ir(p);
    // Lo que Nexa dice en voz alta nunca lleva la frase entera: si el micrófono recoge su eco, no puede comprar. Con un lector de
    // pantalla encendido, que sí lee el botón entero, por voz solo se puede decir que no
    const frase = llano(q.boton), resto = (/^\s*s[ií][\s,]+(.+)$/i.exec(q.boton) || [])[1] || '', porVoz = frase.split(' ').length > 2 && !!resto && !telefono().lector;
    const como = `Si no quieres, di «no». Para seguir, toca el botón${porVoz ? `, o di «sí» y enseguida «${resto}»` : ': por voz no vale'}.`;
    let dicho = ' ', ecos = 4;
    const oir = (texto, veces) => {
      if (texto) dicho += llano(texto) + ' ';
      preguntaVoz(p, texto, [
        [/^(?:nexa )?(?:que )?(?:no|nada|mejor no|ahora no|cancel\w*|dej[ae]\w*|olvid\w*|volver|atras)\b/, no],
        [{ test: l => l.includes(' ') && dicho.includes(' ' + l + ' ') }, () => { if (ecos-- > 0) oir('', veces); }],      // es su propia voz: ni compra ni es una orden
        [{ test: l => porVoz && l.replace(/^nexa /, '').replace(/(?: (?:por favor|porfa|nexa))+$/, '') === frase }, si],
        // «sí», «dale» o «cómpralo» sueltos pueden ser para otra persona o venir de un televisor: no compran
        [/^(?:nexa )?(?:si|sip|sisas|claro|dale|hagale|hazlo|listo|ok|okay|vale|bueno|ya|de una|obvio|por supuesto|confirm\w*|acept\w*|adelante|correcto|compr\w*|pag\w*|quiero)\b/, () => { if (veces) oir('Con eso no compro. ' + como, veces - 1); }]]);
    };
    // El texto del servidor no siempre dice qué es ni cuánto vale: se dice y se ve en la hoja, antes del botón
    oir(`${q.texto} Es ${q.que}, ${q.moneda === 'USD' ? O.publica.plata(q.monto, 'USD').replace('US$', '') + ' dólares' : Math.round(q.monto).toLocaleString('es-CO') + ' pesos'}. ${como}`, 2);
  }
  /** Un pago anterior sigue sin resolver: el texto del servidor y nada que cobre. */
  function pagoEnDuda(texto) {
    callar(); dejaDeOir(); O.senal('fallo', { sonido: false });
    const t = String(texto || 'Estamos confirmando tu pago anterior y no te cobramos otra vez.');
    ir(P.pagoDuda({ texto: t }, { volver: verInicio, listo: () => { callar(); verInicio(); } }));
    return dice(t);
  }
  function verConfirmando() { const p = P.pagoEspera({ medio: pago.medio }, { volver: verCasa, seguir: () => { callar(); verInicio(); } }); ir(p); return p; }
  /** Al volver de la ventana. no: el proveedor dijo que salió sin pagar; sinEnlace: solo cerró la ventana; sigue: ya se estaba confirmando y se vuelve a mirar. */
  async function volvioDePagar(id, no, sinEnlace, sigue) {
    if (!PUB || !S.token || !/^[a-f\d]{24}$/.test(id)) return;
    if (!pago || pago.id !== id) pago = { id, medio: 'mercadopago', turno: 0 };
    pago.fuera = false;
    const yo = ++pago.turno, mia = pago, vigente = () => pago === mia && mia.turno === yo;
    const p = en('pago-espera') ? escena.actual : verConfirmando();
    if (!no && !sinEnlace && !sigue) dice(`Confirmando con ${O.publica.MEDIO[pago.medio]}. Un momento.`);
    const veces = no || sigue ? 1 : sinEnlace ? 4 : 12;
    let c = null;
    for (let i = 0; i < veces; i++) {
      if (i) await new Promise(ok => setTimeout(ok, 2500));
      if (!vigente()) return;
      const r = await api('/tienda/ventana/' + id);
      if (!vigente()) return;
      if (r.ok && r.d.compra) { c = r.d.compra; mia.medio = c.medio || mia.medio; if (c.estado !== 'abierta') break; }
      else if (r.status === 404) return tostada('No encontré esa compra.');
    }
    // Cerró la ventana sin pagar: se le pregunta al servidor antes de decirlo (si el pago entró, gana el pago). Si volvió por el enlace, puede estar en camino: se sigue esperando.
    if ((!c || c.estado === 'abierta') && (no || sinEnlace)) { const r = await api(`/tienda/ventana/${id}/cancelar`, { metodo: 'POST', cuerpo: {} }); if (!vigente()) return; if (r.ok && r.d.compra) c = r.d.compra; }
    // Sin internet o todavía en camino: mientras «Confirmando» siga en la pantalla no deja de preguntarle al servidor (el teléfono, además, avisa)
    if (!c || c.estado === 'abierta') {
      do { await new Promise(ok => setTimeout(ok, 12000)); if (!vigente() || escena.actual !== p) return; } while (document.hidden);
      return volvioDePagar(id, no, sinEnlace, true);
    }
    if (escena.actual === p) pintaCompra(c); else if (c.estado === 'aprobada') tostada(`Ya tienes ${/avanzado/i.test(c.nombre) ? 'Avanzado' : 'Premium'}.`);
  }
  async function pintaCompra(c) {
    const nombre = /avanzado/i.test(c.nombre || '') ? 'Avanzado' : 'Premium', x = pago && pago.x, d = pago && pago.d;
    const otra = medio => () => { callar(); if (x && d) verPagar(x, d, medio); else verPlan(nombre === 'Avanzado' ? 'avanzado' : 'premium'); };
    if (c.estado === 'aprobada') {
      const m = await api('/nexus/app/plan');
      if (T.compraVista) T.compraVista();
      const hasta = (m.ok && m.d.hasta) || Date.now(), p = P.pagoListo({ nombre, hasta, regalo: c.regalo || 0, monto: c.monto, moneda: c.moneda, medio: c.medio }, { volver: verInicio, empezar: () => { callar(); verInicio(); } });
      pago = null; tienda = null; ir(p); O.senal('hecho', { sonido: false });
      return dice(`Ya tienes ${nombre}, hasta el ${O.publica.dia(hasta)}, aquí y en Lurveta punto com.${c.regalo ? ` Te sumé ${c.regalo} Lurs de regalo.` : ''}`);
    }
    if (c.estado === 'pendiente') { ir(P.pagoRevision({ nombre }, { volver: verInicio, listo: () => { callar(); verInicio(); } })); return dice(`Tu banco está revisando el pago. No pagues otra vez: apenas lo aprueben enciendo ${nombre} y te aviso.`); }
    if (T.compraVista && c.estado !== 'rechazada') T.compraVista();
    O.senal('fallo', { sonido: false });
    if (c.estado === 'rechazada') {
      const motivo = String(c.motivo || 'El banco no lo aprobó').replace(/[.\s]*$/, '.'), p = P.pagoNo({ motivo }, { volver: verInicio, otra: otra(c.medio), medio: otra(c.medio === 'paypal' ? 'mercadopago' : 'paypal') });
      ir(p); return preguntaVoz(p, `El pago no pasó. ${motivo} No compraste nada y tu asistencia sigue igual. ¿Otro intento u otro medio?`, [[/medio|otra forma/, otra(c.medio === 'paypal' ? 'mercadopago' : 'paypal')], [/intento|intenta|otra vez|^si/, otra(c.medio)], [/^no/, verInicio]]);
    }
    const p = P.pagoFuera({}, { volver: verInicio, otra: otra(c.medio), no: () => { callar(); verInicio(); } }), id = c.id;
    ir(p); preguntaVoz(p, 'Saliste sin pagar. No se cobró nada. ¿Volvemos a pagar, o ahora no?', [[/^(?:no|ahora no|despues)/, verInicio], [/^si|volver|vuelve|pagar/, otra(c.medio)]]);
    // Un pago puede entrar segundos después de cerrar la ventana: si entra, se dice
    for (let i = 0; i < 8; i++) { await new Promise(ok => setTimeout(ok, 5000)); if (escena.actual !== p) return; const r = await api('/tienda/ventana/' + id); if (r.ok && r.d.compra && r.d.compra.estado === 'aprobada' && escena.actual === p) return pintaCompra(r.d.compra); }
  }
  /** Al abrir la app con una compra en camino: si ya se resolvió, se muestra; si no, no se interrumpe a nadie. */
  async function retomarCompra() {
    const id = T.compraPendiente ? String(T.compraPendiente() || '') : '';
    if (!/^[a-f\d]{24}$/.test(id) || pago) return;
    const r = await api('/tienda/ventana/' + id);
    if (r.ok && r.d.compra && r.d.compra.estado === 'aprobada' && !pago && en('inicio')) pintaCompra(r.d.compra);
  }

  // ── Lo que Nexa aprendió de cada persona (pantallas 2-5 y 3-4). Vive solo en el teléfono ─────────────
  function aprendido() { try { const l = JSON.parse(T.aprendido() || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  const APP_DICHA = v => (/business/i.test(v) ? 'WhatsApp Business' : /whatsapp/i.test(v) ? 'WhatsApp' : /sms|texto/i.test(v) ? 'Mensaje de texto' : String(v || ''));
  function verApps() {
    callar(); dejaDeOir();
    if (!T) return verAjustes();
    const personas = aprendido().filter(x => x.que === 'app').map(x => ({ clave: String(x.clave), nombre: String(x.nombre || x.clave), app: APP_DICHA(x.valor) }));
    ir(P.apps({ personas }, {
      volver: () => verAjustes(), listo: () => verAjustes(),
      cambiar: i => { const q = personas[i]; if (!q) return; const v = APP_DICHA(T.cambiarApp(q.clave)); tostada(`A ${q.nombre}, siempre por ${v}.`); verApps(); },
    }), { de: verApps });
  }
  function horaDicha(h) {
    const h12 = h % 12 === 0 ? 12 : h % 12, parte = h === 12 ? 'del mediodía' : h < 6 ? 'de la madrugada' : h < 12 ? 'de la mañana' : h < 19 ? 'de la tarde' : 'de la noche';
    return (h12 === 1 ? 'A la 1 ' : 'A las ' + h12 + ' ') + parte;
  }
  function cuandoDicho(ms) {
    if (!ms) return 'Lo aprendí antes';
    const d = new Date(ms), hoy = new Date(), ayer = new Date(Date.now() - 864e5);
    const igual = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    if (igual(d, hoy)) return 'Me lo dijiste hoy';
    if (igual(d, ayer)) return 'Me lo dijiste ayer';
    return 'Lo aprendí el ' + d.getDate() + ' de ' + ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][d.getMonth()];
  }
  function verAprendi() {
    callar(); dejaDeOir();
    if (!T) return verAjustes();
    const l = aprendido();
    const cosas = l.map(x => ({
      que: x.que, clave: String(x.clave),
      texto: x.que === 'costumbre' ? `${horaDicha(Number(x.hora))} sueles abrir ${x.nombre}`
        : x.que === 'trato' ? `A ${x.nombre} le hablas de ${x.valor === 'usted' ? 'usted' : 'tú'}` : `A ${x.nombre} le escribes por ${APP_DICHA(x.valor)}`,
      nota: x.que === 'costumbre' ? (x.valor === 'si' ? 'Te la propongo a esa hora' : `Lo vi ${Number(x.dias) || 0} días`) : cuandoDicho(Number(x.cuando) || 0),
    }));
    ir(P.aprendi({ cosas }, {
      volver: () => verAjustes(),
      olvidar: i => { const c = cosas[i]; if (!c) return; T.olvidar(c.que, c.clave); tostada('Listo, lo olvidé.'); verAprendi(); },
    }), { de: verAprendi });
  }

  // «Empezar conversación nueva» borra lo que Nexa recuerda: pide un segundo toque
  let nueva = 0;
  async function confirmarNueva() {
    if (Date.now() > nueva) { nueva = Date.now() + 4000; return tostada('Toca otra vez para borrar lo que Nexa recuerda de esta conversación, también en la web.'); }
    nueva = 0;
    const r = await api('/nexus/historial', { metodo: 'DELETE' });
    if (!r.ok) return tostada('No se pudo empezar de cero. Inténtalo otra vez.');
    callar(); S.turnos = []; S.viejos = [];
    tostada('Conversación nueva. Nexa ya no recuerda lo anterior.');
    verInicio();
  }

  // ── Arranque ────────────────────────────────────────────────────────────────
  // Si la app deja de verse, Nexa se calla y suelta el micrófono (y «antes de enviar» no cuenta a escondidas)
  document.addEventListener('visibilitychange', () => { if (document.hidden) { callar(); dejaDeOir(); } else alVolver(); });
  function arranca() {
    ponLectura();
    if (S.token) { sincronizar(); empezar(false); } else verEntrar('');
  }
  // La letra del diseño va dentro de la app; si tarda, no se espera por ella
  const lista = document.fonts && document.fonts.load ? document.fonts.load("500 20px 'Outfit'") : Promise.resolve();
  Promise.race([lista, new Promise(ok => setTimeout(ok, 1200))]).then(arranca, arranca);
})();
