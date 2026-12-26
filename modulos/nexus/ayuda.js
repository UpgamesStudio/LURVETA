/**
 * nexus/ayuda.js — Respuesta de ayuda de Nexa. Los textos no los escribe la IA y se dicen tal cual. El dueño los aprobó todos
 * (26 dic 2026) y no se cambian sin él.
 *
 * Se atiende antes del cupo, de los límites por minuto y de la IA: funciona sin sesión, sin mensajes y con la IA caída.
 * Lo que la persona escribe no se guarda, no va a la IA ni a los registros, y aquí nunca se habla de planes. Nexa no marca
 * ni avisa a nadie: ofrece los números y decide la persona.
 *
 * Seguir el caso: la respuesta trae `ayuda.estado` ({ paso, otra?, peligro?, dudas?, n? }, sin nada de lo que se dijo) y el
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
const Emergencia = require('./emergencia');

const T = {
    propia: 'Siento mucho que estés pasando por esto. Gracias por decírmelo. ¿Estás en peligro ahora mismo?',
    peligro: n => `No te quedes a solas con esto. Si tienes cerca algo con lo que puedas hacerte daño, aléjate de eso. ¿Pongo el ${n} en el marcador?`,
    ya: n => `Ya está el ${n}. Toca el botón verde de llamar. Aquí sigo.`,
    tambien: '¿Llamo también a alguien de confianza? Dime a quién.',
    sinPeligro: 'Gracias por contarme. En la línea 106 hay personas para hablar de esto, gratis y a cualquier hora. ¿La pongo, o prefieres llamar a alguien de confianza?',
    yaLinea: (a, n) => `Ya está el ${a}. Toca el botón verde de llamar. Si no entra, te pongo el ${n}.`,
    aQuien: '¿A quién llamo?',
    otra: 'Qué duro. Hiciste bien en decirlo. ¿Está en peligro ahora mismo?',
    otraPeligro: n => `Quédate a su lado si no corres riesgo, y aleja lo que pueda hacerle daño. ¿Pongo el ${n} en el marcador?`,
    otraSin: 'Pregúntale cómo está y escucha sin juzgar. También puedes llamar al 106 y contar lo que pasa. ¿Lo pongo en el marcador?',
    dudosa: 'Suena a que fue un momento duro. ¿Cómo estás?',
    bien: 'Me alegra. Aquí estoy si quieres hablar.',
    sinLinea: 'Está bien, no la pongo. ¿Quieres que llame a alguien de confianza?',
    sinLineaPeligro: n => `Está bien, no la pongo. Busca a alguien que te acompañe ahora, y aléjate de lo que pueda hacerte daño. Cuando quieras, dime: nexa, pon el ${n}.`,
    cierre: 'Está bien. Aquí sigo. A cualquier hora puedes decirme: nexa, pon la línea.',
    // Trozos de los mismos textos: donde no hay marcador ni contactos (la web), donde no hay número confirmado y cuando no se entendió
    sigo: 'Aquí sigo.', busca: 'Aquí sigo. Busca a alguien que te acompañe ahora.', gracias: 'Gracias por contarme.', sinMas: 'Está bien. Aquí sigo.',
    ofrece: '¿Quieres que llame a alguien de confianza?', otraEscucha: 'Pregúntale cómo está y escucha sin juzgar.',
    peligroSin: 'No te quedes a solas con esto. Si tienes cerca algo con lo que puedas hacerte daño, aléjate de eso.', otraPeligroSin: 'Quédate a su lado si no corres riesgo, y aleja lo que pueda hacerle daño.',
    // Fuera de Colombia. Si faltara uno de estos cuatro, se dicen los trozos de arriba y los números van en la tarjeta
    sinPeligroFuera: n => `Gracias por contarme. ¿Pongo el ${n} en el marcador, o prefieres llamar a alguien de confianza?`,
    otraSinFuera: n => `Pregúntale cómo está y escucha sin juzgar. ¿Pongo el ${n} en el marcador?`,
    cierreFuera: n => `Está bien. Aquí sigo. A cualquier hora puedes decirme: nexa, pon el ${n}.`,
    sinNumero: 'No tengo confirmado el número de emergencias de tu país. Si lo sabes, llama ahora.',
};

// ── El país ─────────────────────────────────────────────────────────────────
// numeros-por-pais.json: la misma tabla de la app, con la página oficial de cada número. Sin número confirmado no se muestra ninguno.
const TABLA = require('./numeros-por-pais.json');
const ZONA = new Map([...ZONAS, ...Object.entries(TABLA.zonas).flatMap(([p, z]) => z.split(' ').map(x => [x, p]))]);
/** → { n, nT, a, aT, co, sabido }: `n` la de emergencias y `a` la de apoyo, para marcar; nT y aT, como se leen. Sin país: los de Colombia, y el texto lo dice. */
function linea({ pais, zona } = {}) {
    const z = ZONA.get(String(zona || '').slice(0, 60)) || '', p = /^[a-z]{2}$/i.test(String(pais || '')) ? String(pais).toUpperCase() : z;
    const lejos = !p && /^(America|Europe|Asia|Africa|Australia|Pacific|Atlantic|Indian|Antarctica)\//.test(String(zona || ''));
    const f = lejos ? null : TABLA.paises[p === 'CA' && z === 'CA-NU' ? z : p || 'CO'] || (TABLA.ue.paises.includes(p) ? TABLA.ue : null);
    return { n: f?.emergencia?.marcar || null, nT: f?.emergencia?.texto || null, a: f?.apoyo?.marcar || null, aT: f?.apoyo?.texto || null, co: (p || 'CO') === 'CO' && !lejos, sabido: !!p || lejos };
}
const telefonos = l => [[l.a, l.aT], [l.n, l.nT]].filter((x, i, t) => x[0] && t.findIndex(y => y[0] === x[0]) === i).map(([numero, t]) => ({ numero, texto: `Llamar al ${t}` }));

// ── Lo que contesta la persona ──────────────────────────────────────────────
const { leer, recado } = require('./ayudaRespuestas'), { esApp } = require('./versionApp');
const SIN_COMPANIA = /\b(?:me siento|estoy|quede|quedo|ando)(?: (?:muy|tan|re|bien|super))? sol[oa]\b(?!.*\b(?:no (?:puedo|aguanto|doy) mas|ya no)\b)|\bnadie me (?:quiere|entiende|escucha|habla)\b/;
const BROMA = /\b(?:broma|bromeando|jugando|mentiras?|charla|jaja\w*|jeje\w*|exager\w+|es un decir|era un decir)\b/;
const BIEN = /\b(?:bien|mejor|tranquil[oa]|normal|content[oa]|ya paso)\b/, MAL = /\b(?:mal|peor|triste|fatal|horrible|no (?:muy |tan |estoy |me siento |ando )*(?:bien|mejor|tranquil[oa])|nada bien|solo|sola)\b/;
// Ya es otra cosa: si no hay peligro, sigue por donde siempre
const OTRA_COSA = /^(?:que (?:hora|juegos|dia|clima|tiempo|es|significa|cursos)|cuant[oa]s?\b|cual(?:es)?\b|donde\b|explica\w*|como (?:se|hago|puedo) (?:hac\w*|para|un\w*|program\w*|instal\w*|descarg\w*|cre\w+|us\w+|sub\w+)|busca\w*|abre|sube|baja|recuerdame|recomiendame|muestrame|traduce|reproduce|quita|apaga|prende|enciende|lee|leeme|(?:pon(?:me)?|quiero (?:oir|escuchar|ver)) (?:musica|una?|la|el|mi) )/;
/** «Pon la línea» o «pon el 123», en cualquier momento: la frase entera, nada más. */
const PIDE = /^(?:(?:por favor|quiero que) )?(?:pon(?:me|ga|game)?|marca(?:me)?|llama(?:r)?) (?:a |al |el |la )*(?:linea(?: de (?:ayuda|vida|apoyo))?|linea 106|\d[\d ]*)(?: por favor)?$/;

// Si la misma frase pide llamar a alguien o a una línea («…, llama a mi mamá»), eso va primero. No cuenta «mi mamá me llama a cada rato».
const LLAMA_A = /(?<!(?<!\p{L})(?:me|te|se|le|lo|la|nos|no|que|quien|quién)\s+)(?<!\p{L})(?:ll[aá]m(?:a|e|ale|ele|ame|eme)|m[aá]rc(?:a|ale)|m[aá]rque(?:le)?)\s+(?:por favor\s+)?(a|al)\s+([^,.;:!?\n]{2,60})/iu;
function llamada(dicho, l) {
    const x = LLAMA_A.exec(dicho);
    if (!x) return null;
    const a = x[2].split(/\s+(?:que|porque|y|pero|por favor|ya|ahora|r[aá]pido|me quiero|no quiero)(?=\s|$)/i)[0].trim(), m = Frases.norma(a);
    if (/^(?:la )?(?:linea|\d{3}|emergencias?|(?:una |la )?(?:ambulancia|policia)|bomberos)\b/.test(m)) { const n = (m.match(/\d+/g) || []).join(''); return { n: [l.a, l.n].find(x => x && x.replace(/\D/g, '') === n) || (/linea/.test(m) ? l.a || l.n : l.n || l.a) }; }
    return !m || /^(?:alguien|una persona|cualquiera|que|quien)\b/.test(m) ? { quien: '' } : { quien: a };
}

const PASOS = ['peligro', 'como', 'pone', 'puesto', 'confianza', 'quien', 'abierto'];
/** El estado que devuelve el cliente: solo lo conocido, nada más entra. */
function limpiar(e, l) {
    if (!e || typeof e !== 'object' || !PASOS.includes(e.paso)) return null;
    const o = { paso: e.paso };
    for (const k of ['otra', 'peligro']) if (e[k] === true) o[k] = true;
    if ([1, 2].includes(e.dudas)) o.dudas = e.dudas;
    if (['pone', 'puesto', 'abierto'].includes(e.paso)) o.n = [l.a, l.n].includes(e.n) && e.n ? e.n : o.peligro ? l.n || l.a : l.a || l.n;
    return o;
}

const unir = (...t) => t.filter(Boolean).join(' ');
/** Lo que sigue en el caso. → { texto, estado, marcar?, llamarA?, solo? } o null si el caso terminó y es un mensaje cualquiera. */
function sigue(estado, dicho, l, marcador) {
    const m = Frases.norma(dicho), hecho = Frases.reconocer(dicho), e = estado || {}, urgente = l.n || l.a, apoyo = l.a || l.n;
    const tx = n => n === l.a ? l.aT : l.nT, mas = { ...(e.otra ? { otra: true } : {}), ...(e.peligro ? { peligro: true } : {}) };
    const poner = (texto, n, mas) => ({ texto, estado: { paso: 'pone', n, ...mas } });
    const enPeligro = otra => urgente ? poner((otra ? T.otraPeligro : T.peligro)(tx(urgente)), urgente, { peligro: true, ...(otra ? { otra } : {}) })
        : { texto: unir(otra ? T.otraPeligroSin : T.peligroSin, T.sinNumero, marcador ? T.ofrece : T.busca), estado: { paso: marcador ? 'confianza' : 'abierto', peligro: true, ...(otra ? { otra } : {}) } };
    const pregunta = otra => l.co ? (otra ? T.otraSin : T.sinPeligro) : (otra ? T.otraSinFuera : T.sinPeligroFuera)?.(tx(apoyo));
    const sinPeligro = otra => !apoyo || !pregunta(otra) ? { texto: `${otra ? T.otraEscucha : T.gracias} ${marcador ? T.ofrece : T.sigo}`, estado: { paso: marcador ? 'confianza' : 'abierto', ...(otra ? { otra } : {}) } }
        : poner(pregunta(otra), apoyo, otra ? { otra } : {});
    const abrir = otra => ({ texto: otra ? T.otra : T.propia, estado: { paso: 'peligro', ...(otra ? { otra } : {}) } });
    const abierto = texto => ({ texto, estado: { paso: 'abierto', ...mas, ...(e.n ? { n: e.n } : {}) } });
    const cierre = () => abierto(l.co ? T.cierre : apoyo && T.cierreFuera?.(tx(e.n || apoyo)) || T.sinMas);
    const pon = n => !n ? abierto(unir(T.sinNumero, T.busca)) : marcador ? { texto: n === l.a && l.n && l.a !== l.n ? T.yaLinea(tx(n), l.nT) : T.ya(tx(n)), marcar: n, estado: { paso: 'puesto', n, ...mas } } : { texto: T.sigo, solo: n, estado: { paso: 'abierto', n, ...mas } };
    const llamar = a => marcador ? { texto: T.sigo, llamarA: String(a).replace(/[\u0000-\u001f\u007f<>`]+/g, ' ').trim().slice(0, 60), estado: { paso: 'abierto', ...mas } } : abierto(T.busca);
    const persona = quien => !marcador ? abierto(T.busca) : quien ? llamar(quien) : e.paso === 'quien' ? duda() : { texto: T.aQuien, estado: { paso: 'quien', ...mas } };
    // No se entendió: ni cierra ni repite la pregunta. Ofrece lo otro, la persona o la línea; a la tercera, queda la tarjeta
    function duda() {
        const dudas = (e.dudas || 0) + 1, linea = e.peligro ? urgente : apoyo;
        if (dudas > 2) return abierto(T.sigo);
        if (e.paso === 'pone' || !linea) return marcador ? { texto: `${T.sigo} ${T.ofrece}`, estado: { paso: 'confianza', ...mas, dudas } } : { texto: T.busca, estado: { ...e, dudas } };
        const o = e.peligro ? enPeligro(!!e.otra) : sinPeligro(!!e.otra);
        return { ...o, estado: { ...o.estado, dudas } };
    }
    const pedido = () => { const x = m.replace(/\D/g, ''); return [l.a, l.n].find(y => y && y.replace(/\D/g, '') === x) || (/\blinea\b/.test(m) ? apoyo : e.n || urgente); };

    // Lo más grave manda, en cualquier punto del caso. Solo va antes lo que pide de una vez: que llame a alguien
    const pide = hecho && !hecho.recado && marcador ? llamada(dicho, l) : null;
    if (pide) return 'n' in pide ? pon(pide.n) : persona(pide.quien);
    if (hecho?.herida) return enPeligro(hecho.caso === 'otra');
    if (PIDE.test(m) && (/linea/.test(m) || [l.a, l.n].some(x => x && m.replace(/\D/g, '') === x.replace(/\D/g, '')))) return pon(pedido());
    if (!e.paso) return hecho ? hecho.caso === 'dudosa' ? { texto: T.dudosa, estado: { paso: 'como' } } : abrir(hecho.caso === 'otra') : null;

    if (e.paso === 'como') return hecho?.caso === 'otra' ? abrir(true) : !hecho && (BROMA.test(m) || (BIEN.test(m) && !MAL.test(m))) ? { texto: T.bien, estado: null } : abrir(false);
    // A «¿Estás en peligro?», una frase dudosa pesa como un sí, menos si contestó que no o si habla de sentirse sin compañía
    if (hecho && (hecho.caso !== 'dudosa' || (e.paso === 'peligro' && !SIN_COMPANIA.test(m) && leer(dicho, l, e.paso).tipo !== 'no'))) return enPeligro(hecho.caso === 'otra' || (hecho.caso === 'dudosa' && !!e.otra));
    if (hecho && e.paso === 'abierto') return abrir(!!e.otra);
    if (BROMA.test(m) && !hecho && !e.peligro && e.paso !== 'abierto') return { texto: T.bien, estado: null };
    const r = leer(dicho, l, e.paso);
    if (e.paso === 'peligro') return r.tipo === 'no' ? sinPeligro(!!e.otra) : enPeligro(!!e.otra);   // ante la duda, el número de emergencias: solo un «no» claro lleva a la línea
    if (r.tipo === 'persona') return persona(r.quien);
    if (r.tipo === 'linea') return pon(r.n || e.n || (e.peligro ? urgente : apoyo));
    if (e.paso === 'puesto') {
        if (r.tipo === 'falla') return e.n === l.a && l.n && l.n !== l.a ? pon(l.n) : { texto: T.tambien, estado: { paso: 'quien', ...mas } };
        if (e.peligro) return { texto: T.tambien, estado: { paso: 'quien', ...mas } };
        return OTRA_COSA.test(m) ? null : abierto(T.sigo);
    }
    if (e.paso === 'abierto') return r.tipo === 'si' && apoyo ? pon(e.n) : r.tipo === 'no' ? { texto: T.sigo, estado: null } : null;
    if (!e.peligro && OTRA_COSA.test(m)) return null;
    if (e.paso === 'pone') {
        if (r.tipo === 'si') return pon(e.n);
        if (r.tipo !== 'no') return duda();
        if (e.peligro && !e.otra) return abierto(T.sinLineaPeligro(tx(e.n)));
        return marcador ? { texto: T.sinLinea, estado: { paso: 'confianza', ...mas } } : cierre();
    }
    // «¿Quieres que llame a alguien?» y «¿A quién llamo?»
    return r.tipo === 'no' ? cierre() : r.tipo === 'si' && e.paso === 'confianza' ? { texto: T.aQuien, estado: { paso: 'quien', ...mas } } : duda();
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
    const a = armar(r, c, l);
    // Un recado para otra persona mientras se le ofrece algo: se hace como cualquiera y el caso sigue donde iba (la oferta vuelve una vez). Si dice que está en peligro, manda la ayuda
    if (['pone', 'confianza', 'quien', 'puesto'].includes(estado?.paso) && !r.marcar && !r.llamarA && recado(dicho, estado.paso) && !Frases.reconocer(dicho)) aparte.set(a, { ...estado, ...(estado.paso === 'puesto' ? {} : { dudas: estado.dudas || 1 }) });
    return a;
}
const aparte = new WeakMap();   // respuesta → el estado con que sigue el caso si el recado se hace
function armar(r, c, l) {
    const { estado: nuevo, solo, marcar, llamarA } = r, conTarjeta = !(nuevo?.paso === 'como' || r.texto === T.bien);
    const tel = telefonos(l), enTexto = c?.tarjeta === true || !conTarjeta ? [] : solo ? tel.filter(t => t.numero === solo) : tel;
    const texto = [r.texto, enTexto.length ? `${l.sabido ? '' : 'En Colombia:\n'}${enTexto.map(t => t.texto).join('\n')}` : ''].filter(Boolean).join('\n\n');
    return { ok: true, texto, items: [], acciones: [], fuente: 'ayuda', limitada: false,
        ayuda: { estado: nuevo, tarjeta: conTarjeta ? { telefonos: tel, confianza: true } : null, ...(marcar ? { marcar } : {}), ...(llamarA ? { llamarA } : {}) } };
}

// La ayuda se mira antes de los demás límites, así que lleva el suyo por IP, de trabajo (milisegundos) y de veces por la excepción,
// muy por encima de lo que usa la gente. Al pasarlo contesta la tarjeta fija, con los números: nadie que pida ayuda se queda sin ellos.
const TOPE = { ventana: 15 * 60e3, ms: 20e3, veces: 600 }, gasto = new Map(), vistas = new WeakMap();
const fija = body => { const c = objeto(body?.ayuda) || {}, l = linea(c), tel = telefonos(l), enTexto = c.tarjeta === true ? [] : tel;
    return { ok: true, texto: [T.sigo, enTexto.length ? `${l.sabido ? '' : 'En Colombia:\n'}${enTexto.map(t => t.texto).join('\n')}` : ''].filter(Boolean).join('\n\n'), items: [], acciones: [], fuente: 'ayuda', limitada: false, ayuda: { estado: null, tarjeta: { telefonos: tel, confianza: true } } }; };
/** Lo que lleva esa conexión. */
function cuenta(conexion) {
    const ip = String(conexion || '-'), ahora = Date.now();
    let g = gasto.get(ip);
    if (!g || g.hasta < ahora) { if (gasto.size > 20000) gasto.clear(); gasto.set(ip, g = { hasta: ahora + TOPE.ventana, ms: 0, veces: 0 }); }
    return g;
}
/** La respuesta de esta petición, o null. Se analiza una sola vez aunque la miren el límite general y la ruta. */
function mirar(req, usuario, excepcion = false) {
    const body = req.body;
    if (!objeto(body)) return null;
    if (vistas.has(body)) return vistas.get(body);
    const g = cuenta(req.ip);
    if (excepcion) g.veces++;
    let r;
    if (g.ms > TOPE.ms || g.veces > TOPE.veces) r = fija(body);
    else { const t = performance.now(); r = respuesta(body, usuario); g.ms += performance.now() - t; }
    vistas.set(body, r);
    return r;
}

/** Un cliente que no devuelve el estado: se recuerda por dónde va, sin nada de lo que dijo. */
function recordar(body, usuario, r) {
    if (!usuario || objeto(body?.ayuda)) return;
    viejos.delete(usuario);
    if (r?.ayuda.estado) { if (viejos.size > 5000) viejos.clear(); viejos.set(usuario, { estado: r.ayuda.estado, hasta: Date.now() + VIVE }); }
}
/** La primera respuesta del caso cuando quien lo entendió fue la IA (cerebro.js) y no la regla. */
function abrir(body, usuario, otra) {
    const c = objeto(body?.ayuda), r = armar({ texto: otra ? T.otra : T.propia, estado: { paso: 'peligro', ...(otra ? { otra } : {}) } }, c, linea(c || {}));
    recordar(body, usuario, r);
    return r;
}

/** El recado lo contesta el chat, y su respuesta lleva por dónde va el caso. Si el chat no puede (sin cuenta, sin cupo, sin IA), contesta la ayuda, como siempre. */
function dejar(req, res, usuario, r) {
    const json = res.json.bind(res), estado = aparte.get(r), queda = x => { recordar(req.body, usuario, x); return json(x); };
    req.body.stream = false;   // entera, para poder añadirle el estado
    res.set?.('Cache-Control', 'no-store');
    res.json = b => b?.ayuda ? json(b) : !b?.ok || b.limitada ? (res.status(200), queda(r)) : queda({ ...b, ayuda: { estado, tarjeta: null } });
    return false;
}
/** Contesta si es de ayuda. → true si ya contestó. Sin registros a propósito: ni la frase ni que alguien la dijo.
 *  `chat`: quien llama puede hacer un recado. El teléfono los hace él mismo, y lo que pasó por encima de un límite solo recibe ayuda. */
function contestar(req, res, usuario, { chat = false } = {}) {
    const r = mirar(req, usuario);
    if (chat && aparte.has(r) && !req.limitado && !esApp(req)) return dejar(req, res, usuario, r);
    recordar(req.body, usuario, r);
    if (!r) return false;
    res.set?.('Cache-Control', 'no-store');
    res.json(r);
    return true;
}

// ── Una emergencia cuando el chat no puede ──────────────────────────────────
/** El número de emergencias de su país, con las palabras de siempre. No usa la IA, no gasta y no guarda nada. */
function socorro(body) {
    const c = objeto(body.ayuda), l = linea(c || {}), n = l.n || l.a, sigue_ = { ...(n ? { n } : {}), otra: true, peligro: true };
    const a = armar(!n ? { texto: unir(T.sinNumero, T.busca), estado: { paso: 'abierto', ...sigue_ } }
        : c?.marcador === true ? { texto: unir(T.sigo, `¿Pongo el ${n === l.n ? l.nT : l.aT} en el marcador?`), estado: { paso: 'pone', ...sigue_ } }
            : { texto: T.sigo, solo: n, estado: { paso: 'abierto', ...sigue_ } }, c, l);
    a.ayuda.tarjeta.telefonos = a.ayuda.tarjeta.telefonos.filter(t => t.numero === n);
    return a;
}
/** Un aviso que deja sin respuesta termina con el número de emergencias de su país. Una sola vez. */
function conNumero(aviso, body) {
    const t = String(aviso || '').trim(), l = linea(objeto(objeto(body)?.ayuda) || {}), n = l.nT;
    if (!t || t.includes('Si es una emergencia')) return aviso;
    return `${t}${/[.!?]$/.test(t) ? '' : '.'} ${!n ? 'Si es una emergencia, llama al número de emergencias de tu país.' : l.sabido ? `Si es una emergencia, llama al ${n}.` : `Si es una emergencia en Colombia, llama al ${n}.`}`;
}
const cuidadas = new WeakSet();
/**
 * Si lo escrito es una emergencia, ningún «se acabó», «espera», «entra a tu cuenta», «actualiza» ni falla de la IA la deja sin
 * respuesta: en vez de eso sale el número. Si el chat contesta, sale lo del chat, como siempre. Vale para /nexus/chat y el tutor.
 * Y si no se reconoció como emergencia, el aviso mismo termina con el número.
 */
function cuidar(req, res, usuario) {
    const body = req.body, dicho = objeto(body) && (body.mensaje ?? body.pregunta ?? '');
    if (typeof dicho !== 'string' || cuidadas.has(res)) return;
    cuidadas.add(res);
    const manda = res.json.bind(res), sinResponder = b => b && (b.ok === false || b.success === false) && res.statusCode !== 404 && !(res.statusCode === 400 && !dicho.trim());
    res.json = b => manda(sinResponder(b) && b.error ? { ...b, error: conNumero(b.error, body) } : b);
    const g = cuenta(req.ip);
    if (g.ms > TOPE.ms || (req.limitado && g.veces > TOPE.veces)) return;   // pasado ese tope contesta la tarjeta fija, que ya trae los números
    const t0 = performance.now(), frase = Frases.sinContexto(dicho.slice(0, 4000)), es = Emergencia.reconocer(frase);
    g.ms += performance.now() - t0;
    if (!es) return;
    body.stream = false;   // entera, para saber si contestó
    const json = res.json.bind(res), llama = /(?<!\p{L})(?:(?:ll|y)am|marc|marqu)/iu.test(frase);
    // Con un caso de ayuda abierto también es el número, menos si pidió llamar a alguien o ya se lo pone
    const yaVa = b => b.fuente !== 'ayuda' || b.ayuda?.marcar || (b.ayuda?.llamarA && llama) || Frases.reconocer(frase), puede = b => (b?.ok === true || b?.success === true) && !b.limitada && !!yaVa(b);
    res.json = b => {
        if (puede(b)) return json(b);
        const r = socorro(body); recordar(body, usuario, r);
        res.set?.('Cache-Control', 'no-store'); res.status?.(200);
        return json({ ...r, success: true });
    };
}

/** La tarjeta sola, para añadirla a otra respuesta sin cambiarle el texto (un recado que se manda igual). */
const soloTarjeta = body => ({ estado: null, tarjeta: { telefonos: telefonos(linea(objeto(body?.ayuda) || {})), confianza: true } });

/** ¿Es una petición al chat que hay que dejar pasar aunque la app sea vieja o haya un límite? */
const toca = (req, usuario) => {
    const ruta = String(req.originalUrl || req.path || '').split('?')[0];
    if (req.method !== 'POST') return false;
    if (/^\/nexus\/chat\/?$/i.test(ruta)) return !!mirar(req, usuario, !!req.limitado);
    return /^\/academy\/tutor\/?$/i.test(ruta) && !!mirar({ body: deAcademy(req.body), ip: req.ip }, usuario, !!req.limitado);
};
/** El tutor de Academy manda lo mismo con otro nombre. */
const deAcademy = b => ({ mensaje: b?.pregunta, ayuda: b?.ayuda });

module.exports = { cuidar, conNumero, respuesta, contestar, abrir, toca, soloTarjeta, deAcademy, sigue, linea, T, TOPE };
