/**
 * nexus/ayuda.js — Respuesta de ayuda de Nexa. Textos aprobados por el dueño el 26 dic 2026: se dicen tal cual.
 *
 * Se atiende antes del cupo, de los límites por minuto y de la IA: funciona sin sesión, sin mensajes y con la IA caída.
 * Lo que la persona escribe no se guarda, no va a la IA ni a los registros, y aquí nunca se habla de planes. Nexa no marca
 * ni avisa a nadie: ofrece los números y decide la persona.
 *
 * Seguir el caso: la respuesta trae `ayuda.estado` ({ paso, otra?, peligro?, vez?, n? }, sin nada de lo que se dijo) y el
 * cliente lo devuelve en el mensaje siguiente. Lo que manda el cliente en `ayuda` (todo opcional):
 *   estado    el de la respuesta anterior          tarjeta   true: dibuja la tarjeta; sin esto, los números van en el texto
 *   marcador  true: puede poner un número en el marcador y llamar a un contacto (solo el teléfono)
 *   pais      'CO', 'MX'… (el de la SIM)           zona      'America/Bogota' (la del navegador)
 * Un cliente viejo no manda `ayuda`: para ese, el paso (solo el paso) se recuerda 15 minutos en la memoria del proceso.
 * La respuesta: { texto, ayuda: { estado, tarjeta: { telefonos: [{ numero, texto }], confianza } | null, marcar?, llamarA? } }
 */
'use strict';
const { ZONAS } = require('./paisApp');
const Frases = require('./ayudaFrases');

const T = {
    propia: 'Siento mucho que estés pasando por esto. Gracias por decírmelo. ¿Estás en peligro ahora mismo?',
    peligro: n => `No te quedes a solas con esto. Si tienes cerca algo con lo que puedas hacerte daño, aléjate de eso. ¿Pongo el ${n} en el marcador?`,
    ya: n => `Ya está el ${n}. Toca el botón verde de llamar. Aquí sigo.`,
    tambien: '¿Llamo también a alguien de confianza? Dime a quién.',
    sinPeligro: 'Gracias por contarme. En la línea 106 hay personas para hablar de esto, gratis y a cualquier hora. ¿La pongo en el marcador, o prefieres llamar a alguien de confianza?',
    sinPeligroFuera: n => `Gracias por contarme. ¿Pongo el ${n} en el marcador, o prefieres llamar a alguien de confianza?`,
    ya106: 'Ya está el 106. Toca el botón verde de llamar. Si no entra, te pongo el 123.',
    aQuien: '¿A quién llamo?',
    otra: 'Qué duro. Hiciste bien en decirlo. ¿Está en peligro ahora mismo?',
    otraPeligro: n => `Quédate a su lado si no corres riesgo, y aleja lo que pueda hacerle daño. ¿Pongo el ${n} en el marcador?`,
    otraSin: 'Pregúntale cómo está y escucha sin juzgar. También puedes llamar al 106 y contar lo que pasa. ¿Lo pongo en el marcador?',
    otraSinFuera: n => `Pregúntale cómo está y escucha sin juzgar. ¿Pongo el ${n} en el marcador?`,
    dudosa: 'Suena a que fue un momento duro. ¿Cómo estás?',
    bien: 'Me alegra. Aquí estoy si quieres hablar.',
    sinLinea: 'Está bien, no la pongo. ¿Quieres que llame a alguien de confianza?',
    sinLineaPeligro: n => `Está bien, no la pongo. Busca a alguien que te acompañe ahora, y aléjate de lo que pueda hacerte daño. Cuando quieras, dime: nexa, pon el ${n}.`,
    cierre: 'Está bien. Aquí sigo. A cualquier hora puedes decirme: nexa, pon la línea.',
    cierreFuera: n => `Está bien. Aquí sigo. A cualquier hora puedes decirme: nexa, pon el ${n}.`,
    otraVez: '¿Estás en peligro ahora mismo?', otraVezOtra: '¿Está en peligro ahora mismo?',
    // Donde no hay marcador ni contactos (la web): trozos de los mismos textos, sin prometer lo que ahí no se puede hacer
    sigo: 'Aquí sigo.', busca: 'Busca a alguien que te acompañe ahora. Aquí sigo.',
};

// ── El país ─────────────────────────────────────────────────────────────────
// La línea de emergencias de cada país: la misma lista de la app (EmergenciaNexa.java)
const LINEAS = { CO: '123', ES: '112', PE: '105', CL: '133', BR: '190', ...Object.fromEntries('MX US CA AR EC VE BO PY UY PA CR DO SV HN GT NI PR'.split(' ').map(p => [p, '911'])) };
/** → { n, co, sabido }. Sin país: los números de Colombia, y el texto dice que son de Colombia. */
function linea({ pais, zona } = {}) {
    const p = /^[a-z]{2}$/i.test(String(pais || '')) ? String(pais).toUpperCase() : ZONAS.get(String(zona || '').slice(0, 60)) || '';
    if (p) return { n: LINEAS[p] || '112', co: p === 'CO', sabido: true };
    const region = (String(zona || '').match(/^(America|Europe|Asia|Africa|Australia|Pacific|Atlantic|Indian)\//) || [])[1];
    if (region) return { n: region === 'America' ? '911' : '112', co: false, sabido: true };
    return { n: '123', co: true, sabido: false };
}
const telefonos = l => (l.co ? ['106', l.n] : [l.n]).map(numero => ({ numero, texto: `Llamar al ${numero}` }));

// ── Lo que contesta la persona ──────────────────────────────────────────────
const NO_SE = /^(?:no (?:lo )?se|no estoy segur[oa]|tal vez|quizas?|puede (?:ser|que)|creo que si|un poco|mas o menos)\b/;
const SI = /^(?:si|sip|sii+|claro|dale|bueno|ok|okay|listo|hagale|de una|por favor|aja|eso|correcto|obvio|asi es|estoy en peligro|esta en peligro)\b/;
const NO = /^(?:no|nop|nou|nada|ninguno|nunca|tampoco|ahora no|todavia no|mejor no|dejalo|dejala|nadie|a nadie)\b/;
const PON = /\b(?:pon(?:la|lo|me|mela|melo|ga|gala|galo)?|marca(?:la|lo)?|llama(?:r|la|lo)?|quiero)\b.*\b(?:linea|106|123|1\d\d|911|emergencias?)\b|^(?:pon(?:la|lo|gala|galo)|marcal[ao]|la linea|(?:el|al) (?:\d{3}))\b|^\d{3}$/;
const BROMA = /\b(?:broma|bromeando|jugando|mentiras?|charla|jaja\w*|jeje\w*|exager\w+|es un decir|era un decir)\b/;
const BIEN = /\b(?:bien|mejor|tranquil[oa]|normal|content[oa]|ya paso)\b/, MAL = /\b(?:mal|peor|triste|fatal|horrible|no (?:muy |tan |estoy |me siento |ando )*(?:bien|mejor|tranquil[oa])|nada bien|solo|sola)\b/;
const CONFIANZA = /\b(?:confianza|alguien|mi (?:ma|pa|mama|papa|mami|papi|madre|padre|herman[oa]|espos[oa]|novi[oa]|pareja|hij[oa]|ti[oa]|prim[oa]|abuel[oa]|amig[oa]|mejor amig[oa]|jefe|jefa|vecin[oa]|psicolog[oa]|doctor[a]?))\b/;
const NOMBRA = /\bmi \w+|\b(?:llama(?:r|la|lo)?|llame|marca(?:le)?) (?:a |al )(?!alguien|una persona|la linea|\d)/;
const FALLA = /\bno (?:entra|contestan?|sirve|funciona|sale|timbra|suena|responden?|me contestan?|cae)\b|\b(?:ocupad[oa]|cae|error|se corta)\b/;
/** «Pon la línea» o «pon el 123», en cualquier momento: la frase entera, nada más. */
const PIDE = /^(?:(?:por favor|quiero que) )?(?:pon(?:me|ga|game)?|marca(?:me)?|llama(?:r)?) (?:a |al |el |la )*(?:linea(?: de (?:ayuda|vida))?|linea 106|\d{3})(?: por favor)?$/;

// Si la misma frase pide llamar a alguien o a una línea («…, llama a mi mamá»), eso va primero. No cuenta «mi mamá me llama a cada rato».
const LLAMA_A = /(?<!(?<!\p{L})(?:me|te|se|le|lo|la|nos|no|que|quien|quién)\s+)(?<!\p{L})(?:ll[aá]m(?:a|e|ale|ele|ame|eme)|m[aá]rc(?:a|ale)|m[aá]rque(?:le)?)\s+(?:por favor\s+)?(a|al)\s+([^,.;:!?\n]{2,60})/iu;
function llamada(dicho, l) {
    const x = LLAMA_A.exec(dicho);
    if (!x) return null;
    const a = x[2].split(/\s+(?:que|porque|y|pero|por favor|ya|ahora|r[aá]pido|me quiero|no quiero)(?=\s|$)/i)[0].trim(), m = Frases.norma(a);
    if (/^(?:la )?(?:linea|106|123|\d{3}|emergencias?|(?:una |la )?(?:ambulancia|policia)|bomberos)\b/.test(m)) return { n: l.co && /linea|106/.test(m) ? '106' : l.n };
    return !m || /^(?:alguien|una persona|cualquiera|que|quien)\b/.test(m) ? { quien: '' } : { quien: a };
}

const PASOS = ['peligro', 'como', 'pone', 'puesto', 'confianza', 'quien'];
/** El estado que devuelve el cliente: solo lo conocido, nada más entra. */
function limpiar(e, l) {
    if (!e || typeof e !== 'object' || !PASOS.includes(e.paso)) return null;
    const o = { paso: e.paso };
    for (const k of ['otra', 'peligro', 'vez']) if (e[k] === true) o[k] = true;
    if (e.paso === 'pone' || e.paso === 'puesto') o.n = l.co && e.n === '106' ? '106' : l.n;
    return o;
}

/** Lo que sigue en el caso. → { texto, estado, marcar?, llamarA?, sin? } o null si el caso terminó y es un mensaje cualquiera. */
function sigue(estado, dicho, l, marcador) {
    const m = Frases.norma(dicho), hecho = Frases.reconocer(dicho), e = estado || {};
    const daSi = SI.test(m) && !/^si no\b/.test(m), daNo = NO.test(m) && !NO_SE.test(m);
    const enPeligro = otra => ({ texto: otra ? T.otraPeligro(l.n) : T.peligro(l.n), estado: { paso: 'pone', n: l.n, peligro: true, ...(otra ? { otra } : {}) } });
    const sinPeligro = otra => l.co ? { texto: otra ? T.otraSin : T.sinPeligro, estado: { paso: 'pone', n: '106', ...(otra ? { otra } : {}) } }
        : { texto: otra ? T.otraSinFuera(l.n) : T.sinPeligroFuera(l.n), estado: { paso: 'pone', n: l.n, ...(otra ? { otra } : {}) } };
    const abrir = otra => ({ texto: otra ? T.otra : T.propia, estado: { paso: 'peligro', ...(otra ? { otra } : {}) } });
    const cierre = () => ({ texto: l.co ? T.cierre : T.cierreFuera(l.n), estado: null });
    const pon = n => marcador ? { texto: n === '106' ? T.ya106 : T.ya(n), marcar: n, estado: { paso: 'puesto', n, ...(e.peligro ? { peligro: true } : {}) } } : { texto: T.sigo, solo: n, estado: null };
    const llamar = a => marcador ? { texto: T.sigo, llamarA: String(a).replace(/[\u0000-\u001f\u007f<>`]+/g, ' ').trim().slice(0, 60), estado: null } : { texto: T.busca, estado: null };
    const persona = () => !marcador || NOMBRA.test(m) ? llamar(dicho) : { texto: T.aQuien, estado: { paso: 'quien' } };
    const numero = () => { const n = (m.match(/\b\d{3}\b/) || [])[0]; return n === l.n || (l.co && n === '106') ? n : /\blinea\b/.test(m) ? (l.co ? '106' : l.n) : e.n || l.n; };

    // Lo más grave manda, en cualquier punto del caso
    const pide = hecho && !hecho.recado && marcador ? llamada(dicho, l) : null;
    if (pide) return pide.n ? pon(pide.n) : pide.quien ? llamar(pide.quien) : { texto: T.aQuien, estado: { paso: 'quien' } };
    if (hecho?.herida) return enPeligro(hecho.caso === 'otra');
    if (PIDE.test(m) && (l.co ? /linea|106|123/ : new RegExp(`linea|${l.n}`)).test(m)) return pon(numero());
    if (!e.paso) return hecho ? hecho.caso === 'dudosa' ? { texto: T.dudosa, estado: { paso: 'como' } } : abrir(hecho.caso === 'otra') : null;

    if (e.paso === 'como') return hecho?.caso === 'otra' ? abrir(true) : !hecho && (BROMA.test(m) || (BIEN.test(m) && !MAL.test(m))) ? { texto: T.bien, estado: null } : abrir(false);
    if (e.paso === 'peligro') {
        if (BROMA.test(m) && !hecho) return { texto: T.bien, estado: null };
        if (daSi || NO_SE.test(m) || (hecho && hecho.caso !== 'dudosa')) return enPeligro(!!e.otra);
        if (daNo || (BIEN.test(m) && !MAL.test(m)) || e.vez) return sinPeligro(!!e.otra);
        return { texto: `${T.sigo.replace('Aquí sigo', 'Sigo aquí')} ${e.otra ? T.otraVezOtra : T.otraVez}`, estado: { ...e, vez: true } };
    }
    if (hecho?.caso === 'propia' && !e.peligro) return enPeligro(false);
    if (e.paso === 'pone') {
        if (BROMA.test(m) && !e.peligro) return { texto: T.bien, estado: null };
        if (CONFIANZA.test(m) && !/^no\b.*\b(?:quiero|llames|a nadie)\b/.test(m)) return persona();
        if (daNo) return e.peligro && !e.otra ? { texto: T.sinLineaPeligro(l.n), estado: null } : marcador ? { texto: T.sinLinea, estado: { paso: 'confianza' } } : cierre();
        if (daSi || PON.test(m)) return pon(numero());
        return cierre();
    }
    if (e.paso === 'puesto') {
        if (e.n === '106' && l.co && FALLA.test(m)) return pon('123');
        if (NOMBRA.test(m)) return persona();
        return e.peligro ? { texto: T.tambien, estado: { paso: 'quien' } } : null;
    }
    // «¿Quieres que llame a alguien?» y «¿A quién llamo?»
    if (daNo) return cierre();
    if (e.paso === 'confianza') return daSi || CONFIANZA.test(m) || NOMBRA.test(m) ? persona() : cierre();
    return SI.test(m) && m.split(' ').length < 3 ? { texto: T.aQuien, estado: { paso: 'quien' } } : llamar(dicho);
}

// ── La petición ─────────────────────────────────────────────────────────────
const VIVE = 15 * 60e3, viejos = new Map();   // usuario → { estado, hasta }: solo para clientes que no devuelven el estado
const objeto = x => x && typeof x === 'object' && !Array.isArray(x) ? x : null;

/** Lo que Nexa contesta a esta petición de /nexus/chat, o null si no es de ayuda. No cambia nada. */
function respuesta(body, usuario) {
    const dicho = typeof body?.mensaje === 'string' ? Frases.sinContexto(body.mensaje.slice(0, 4000)) : '';
    if (!dicho.trim()) return null;
    const c = objeto(body.ayuda), l = linea(c || {}), v = !c && usuario ? viejos.get(usuario) : null;
    const estado = limpiar(c ? c.estado : v && v.hasta > Date.now() ? v.estado : null, l);
    const r = sigue(estado, dicho, l, c?.marcador === true);
    if (!r) return null;
    const { estado: nuevo, solo, marcar, llamarA } = r, conTarjeta = !(nuevo?.paso === 'como' || r.texto === T.bien);
    const tel = telefonos(l), enTexto = c?.tarjeta === true || !conTarjeta ? [] : solo ? tel.filter(t => t.numero === solo) : tel;
    const texto = [r.texto, enTexto.length ? `${l.sabido ? '' : 'En Colombia:\n'}${enTexto.map(t => t.texto).join('\n')}` : ''].filter(Boolean).join('\n\n');
    return { ok: true, texto, items: [], acciones: [], fuente: 'ayuda', limitada: false,
        ayuda: { estado: nuevo, tarjeta: conTarjeta ? { telefonos: tel, confianza: true } : null, ...(marcar ? { marcar } : {}), ...(llamarA ? { llamarA } : {}) } };
}

/** Contesta si es de ayuda. → true si ya contestó. Sin registros a propósito: ni la frase ni que alguien la dijo. */
function contestar(req, res, usuario) {
    const r = respuesta(req.body, usuario);
    if (usuario && !objeto(req.body?.ayuda)) {
        viejos.delete(usuario);
        if (r?.ayuda.estado) { if (viejos.size > 5000) viejos.clear(); viejos.set(usuario, { estado: r.ayuda.estado, hasta: Date.now() + VIVE }); }
    }
    if (!r) return false;
    res.set?.('Cache-Control', 'no-store');
    res.json(r);
    return true;
}

/** La tarjeta sola, para añadirla a otra respuesta sin cambiarle el texto (un recado que se manda igual). */
const soloTarjeta = body => ({ estado: null, tarjeta: { telefonos: telefonos(linea(objeto(body?.ayuda) || {})), confianza: true } });

/** ¿Es una petición al chat que hay que dejar pasar aunque la app sea vieja o haya un límite? */
const toca = (req, usuario) => req.method === 'POST' && /^\/nexus\/chat\/?$/i.test(String(req.originalUrl || req.path || '').split('?')[0]) && !!respuesta(req.body, usuario);

module.exports = { respuesta, contestar, toca, soloTarjeta, linea, T, LINEAS };
