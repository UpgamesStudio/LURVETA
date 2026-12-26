/**
 * ══════════════════════════════════════════════════════════════════
 *  nexus/llm.js — Cerebro de Nexa: cliente Groq nativo de Lurveta
 *
 *  Nexa vive dentro de este servidor: usa GROQ_API_KEY directamente,
 *  sin ningún servicio intermedio. Si un modelo está saturado (429) o
 *  falla, prueba el siguiente de la cadena.
 *
 *  • completar()  → una vuelta del modelo (admite herramientas)
 *  • texto()      → respuesta de texto simple    → { texto, fuente } | null
 *  • json()       → respuesta JSON ya parseada   → objeto | null
 *  • sinCupo()    → tras un null, si fue por cupo: 'minuto' | 'dia' | 'pausa' | null
 *  • estado()     → para el diagnóstico del panel admin
 *
 *  GROQ_API_URL permite apuntar a otro endpoint compatible (pruebas).
 * ══════════════════════════════════════════════════════════════════
 */
'use strict';

// Modelos vigentes en Groq (comprobados contra /models en diciembre de 2026). llama-3.3-70b-versatile y
// llama-3.1-8b-instant fueron retirados por Groq en agosto de 2026: la cadena rápida solo los tenía a ellos, así
// que todas las conversaciones gratis caían al modo de respaldo. NEXA_MODELOS / NEXA_MODELOS_RAPIDOS (listas separadas
// por comas) permiten cambiarlos sin desplegar; y si todos los configurados dejan de existir, se usan los que el
// propio proveedor anuncia (descubrir()).
const lista = (v, def) => { const l = String(v || '').split(',').map(x => x.trim()).filter(Boolean); return l.length ? l : def; };
// Cada modelo tiene su propio cupo de tokens por minuto en Groq: la cadena reparte la carga cuando uno se satura.
const MODELOS = lista(process.env.NEXA_MODELOS, ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b']);
const MODELOS_RAPIDOS = lista(process.env.NEXA_MODELOS_RAPIDOS, ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'qwen/qwen3.8-27b']);
// Visión (moderación de imágenes): los llama-4 scout/maverick fueron retirados; hoy el único modelo del proveedor que
// acepta imágenes es qwen3.8 (comprobado con una llamada real). Si deja de existir, se buscan los que anuncien entrada de imagen.
const MODELOS_VISION = lista(process.env.NEXA_MODELOS_VISION || process.env.NEXUS_VISION_MODELOS, ['qwen/qwen3.8-27b']);

const url = () => (process.env.GROQ_API_URL || 'https://api.groq.com/openai/v1').replace(/\/+$/, '') + '/chat/completions';
// GROQ_API_KEY; si en Railway quedó con otro nombre (GROQ_KEY, espacios…), se busca cualquier variable GROQ* con una clave gsk_
const clave = () => {
    const v = (process.env.GROQ_API_KEY || '').trim();
    if (v) return v;
    const k = Object.keys(process.env).find(n => /groq/i.test(n) && /^\s*gsk_/.test(process.env[n] || ''));
    return k ? process.env[k].trim() : '';
};
const disponible = () => !!clave();

// Salud reciente (se muestra en el panel admin)
const salud = { ok: 0, fallos: 0, ultimoOk: null, ultimoError: null, ultimoModelo: null, ms: null, porTipo: {}, porModelo: {}, tokens: { entrada: 0, salida: 0 }, http429: 0, esperas: 0, recuperadas: 0 };
// Modelo saturado → se salta durante unos segundos; modelo inexistente → durante una hora
const enfriando = new Map(), saturados = new Set();   // saturados: en reposo por límite de cupo (429)
let claveRechazadaHasta = 0;   // 401/403: la clave no sirve para ningún modelo; no se insiste durante un minuto
const tiempos = [];            // últimas latencias correctas (ms), para p50/p95 en el diagnóstico

// Registro operativo ESTRUCTURADO Y SANEADO: tipo de fallo, modelo, código HTTP y un código corto del proveedor.
// Nunca se guarda ni se registra el texto de la respuesta de error (puede repetir el prompt, datos del usuario o
// fragmentos de la clave), ni la conversación, ni la clave.
let logger = null; const avisado = new Map();
const usarLogger = l => { logger = l; };
/** Código corto y seguro del error del proveedor (p. ej. rate_limit_exceeded). Cualquier otra cosa → ''. */
function codigoSeguro(cuerpo) {
    let j; try { j = JSON.parse(cuerpo); } catch (_) { return ''; }
    const c = j?.error?.code || j?.error?.type;
    return typeof c === 'string' && /^[a-z][a-z0-9_]{1,39}$/.test(c) ? c : '';
}
function fallo(tipo, model, status, codigo) {
    salud.fallos++; salud.porTipo[tipo] = (salud.porTipo[tipo] || 0) + 1;
    salud.ultimoError = `${model}: ${tipo}${status ? ` · HTTP ${status}` : ''}${codigo ? ` · ${codigo}` : ''}`; salud.ultimoErrorTipo = tipo; salud.ultimoErrorEn = new Date();
    const k = `${tipo}:${model}`;
    // Como mucho un aviso por tipo y modelo cada 5 minutos, y un máximo de claves recordadas
    if ((avisado.get(k) || 0) < Date.now() - 5 * 60e3) {
        if (avisado.size >= 100) avisado.clear();
        avisado.set(k, Date.now());
        logger?.warn?.(`[nexus/llm] fallo tipo=${tipo} modelo=${model} http=${status || '-'} codigo=${codigo || '-'}`);
    }
}
// El texto del error solo se usa aquí, para clasificar; no sale de esta función.
const tipoHttp = (status, det) => status === 401 || status === 403 ? 'autenticacion'
    : /tool_use_failed|failed_generation/i.test(det) ? 'herramienta'
    : /blocked_api_access/.test(det) ? 'pausa'
    : status === 404 || /model_not_found|decommission/i.test(det) ? 'modelo'
    : status === 429 ? 'limite' : status === 413 ? 'tamano' : status >= 500 ? 'proveedor' : 'peticion';

// ── Sin cupo ────────────────────────────────────────────────────────────────
// Un 429 por minuto se arregla en segundos; uno del día o el corte por gasto, no. Ahí se descansa 10 minutos y se prueba otra
// vez: no se insiste en cadena, y si la cuenta pasa a un plan de pago vuelve sola, sin reiniciar ni tocar nada.
const DESCANSO = 10 * 60e3;
const agotado = new Map();   // modelo → { limite: 'minuto' | 'dia', desde, hasta, vuelve: cuándo dijo el proveedor que vuelve, o 0 }
let pausa = { desde: 0, hasta: 0 }, apreton = 0;   // pausa: corte por gasto, vale para todos los modelos · apreton: aquí no cupo una petición
/** ¿Qué límite dice este 429? Primero lo que diga el proveedor; si no lo dice, los pedidos del día que quedan o cuánto pide esperar. */
const limiteDe = (det, h, esperaS) => /per day|\b(?:RPD|TPD)\b/i.test(det) ? 'dia' : /per minute|\b(?:RPM|TPM)\b/i.test(det) ? 'minuto'
    : h.get('x-ratelimit-remaining-requests') === '0' || esperaS > 90 ? 'dia' : 'minuto';
function agotar(model, limite, ms, vuelve = 0) {
    const antes = agotado.get(model), hasta = Date.now() + ms;
    agotado.set(model, { limite, desde: antes?.limite === limite && antes.hasta > Date.now() - DESCANSO ? antes.desde : Date.now(), hasta, vuelve });
    enfriando.set(model, hasta);
}
/**
 * Después de un completar() sin respuesta: ¿fue por cupo? → 'minuto' | 'dia' | 'pausa' | null (otro fallo, o sí hay cupo).
 * Con las mismas opciones de la petición. Los modelos que el proveedor retiró no cuentan.
 */
function sinCupo({ rapido = false, vision = false } = {}) {
    const n = Date.now();
    if (pausa.hasta > n) return 'pausa';
    const l = (vision ? MODELOS_VISION : rapido ? MODELOS_RAPIDOS : MODELOS).map(m => ({ a: agotado.get(m)?.hasta > n ? agotado.get(m).limite : null, retirado: (enfriando.get(m) || 0) > n + 60e3 }))
        .filter(x => x.a || !x.retirado);
    if (l.length && l.every(x => x.a)) return l.some(x => x.a === 'minuto') ? 'minuto' : 'dia';
    return apreton > n ? 'minuto' : null;
}

/** Agotado el cupo del día: cuándo dijo el proveedor que se puede volver a intentar (el primero de los modelos), o null si alguno no lo dijo. */
function vuelve({ vision = false } = {}) {
    const n = Date.now(), l = (vision ? MODELOS_VISION : MODELOS).map(m => agotado.get(m)).filter(a => a?.hasta > n && a.limite === 'dia').map(a => a.vuelve);
    return l.length && l.every(v => v > n) ? Math.min(...l) : null;
}

// ── Capacidad: cupo por modelo, reparto y cola ──────────────────────────────
// Cada modelo tiene su propio cupo de tokens por minuto, que se repone de forma continua. Aquí se lleva la cuenta de
// cada cupo (lo que el proveedor dice en las cabeceras x-ratelimit-*, menos lo que ya se ha enviado y aún no ha
// contado) para mandar cada petición al modelo con hueco y, si ninguno lo tiene, esperar justo lo que tarda en
// reponerse ANTES de enviar, en vez de provocar un 429 y reintentar.
const SUPUESTO = 6000;       // tokens/min que se suponen a un modelo hasta que el proveedor dice su cupo real
const cupos = new Map();     // modelo → { lim, tok, t, rate (tokens/ms), pend, visto }
const cupo = m => cupos.get(m) || (cupos.set(m, { lim: SUPUESTO, tok: SUPUESTO, t: Date.now(), rate: SUPUESTO / 60e3, pend: 0, visto: false }), cupos.get(m));
const alDia = c => { const n = Date.now(); c.tok = Math.min(c.lim, c.tok + (n - c.t) * c.rate); c.t = n; return c; };
const duracion = v => { const x = String(v || ''); let ms = 0, ok = false; for (const [, n, u] of x.matchAll(/([\d.]+)(ms|s|m|h)/g)) { ok = true; ms += n * { ms: 1, s: 1e3, m: 6e4, h: 36e5 }[u]; } return ok ? ms : (parseFloat(x) || 0) * 1000; };
/** ms hasta que el modelo tenga cupo para `est` tokens (0 = ya). Solo es fiable con el cupo confirmado (visto). */
const faltaMs = (m, est) => { const c = alDia(cupo(m)); return c.tok >= Math.min(est, c.lim) ? 0 : Math.ceil((Math.min(est, c.lim) - c.tok) / c.rate); };
const apretado = (m, est) => { const c = cupo(m); return c.visto ? faltaMs(m, est) > 0 : c.pend + est > SUPUESTO; };
/** Los modelos con cupo para esta petición primero (en su orden de preferencia); los agotados, al final. */
const repartir = (cadena, est) => [...cadena.filter(m => !apretado(m, est)), ...cadena.filter(m => apretado(m, est))];
const reservar = (c, est) => { alDia(c); c.tok -= est; c.pend += est; };
const liberar = (c, est, devolver) => { c.pend = Math.max(0, c.pend - est); if (devolver) c.tok += est; };
/** Lo que dice el proveedor manda: cupo real, lo que queda y a qué ritmo se repone. */
function sincronizar(c, h) {
    const rest = h.get('x-ratelimit-remaining-tokens'); if (rest == null || rest === '') return;
    const lim = +h.get('x-ratelimit-limit-tokens') || 0, reset = duracion(h.get('x-ratelimit-reset-tokens'));
    if (lim > 0) { c.lim = lim; c.rate = reset > 0 && lim > +rest ? (lim - +rest) / reset : lim / 60e3; c.visto = true; }
    c.tok = (+rest || 0) - c.pend; c.t = Date.now();
}

// Cola: como mucho MAX_SIMULTANEAS peticiones al proveedor a la vez; el resto espera su turno por orden de llegada
// (gratis y Premium por igual) hasta su propio plazo. Con la cola llena se responde ya con el respaldo.
const MAX_SIMULTANEAS = Math.max(1, parseInt(process.env.NEXA_CONCURRENCIA, 10) || 8), MAX_COLA = 200;
let activas = 0; const cola = []; const carga = { maxActivas: 0, maxCola: 0, esperaron: 0, sinTurno: 0 };
function turno(msMax) {
    if (activas < MAX_SIMULTANEAS) { activas++; carga.maxActivas = Math.max(carga.maxActivas, activas); return Promise.resolve(true); }
    if (cola.length >= MAX_COLA || msMax < 1500) { carga.sinTurno++; return Promise.resolve(false); }
    return new Promise(res => {
        const e = { res }; cola.push(e); carga.esperaron++; carga.maxCola = Math.max(carga.maxCola, cola.length);
        e.t = setTimeout(() => { const i = cola.indexOf(e); if (i >= 0) { cola.splice(i, 1); carga.sinTurno++; res(false); } }, msMax - 1500);
    });
}
function soltar() { const e = cola.shift(); if (e) { clearTimeout(e.t); e.res(true); } else activas--; }
const dormir = ms => new Promise(r => setTimeout(r, ms));

// Si ningún modelo configurado existe ya, se pregunta al proveedor cuáles tiene (como mucho una vez por hora)
const descubiertos = { texto: { t: 0, ids: [] }, vision: { t: 0, ids: [] } };
const PREFERENCIA = [/gpt-oss-120b/, /gpt-oss-20b/, /llama.*70b/, /qwen/, /llama/, /gemma|mistral|deepseek|kimi/];
/** El JSON que el proveedor botó por no calzar exacto con el esquema, o null si venía cortado o no era un objeto. */
function casiBueno(cuerpo) {
    try { const e = JSON.parse(cuerpo).error; if (e?.code !== 'json_validate_failed') return null; const o = JSON.parse(e.failed_generation); return o && typeof o === 'object' && !Array.isArray(o) ? JSON.stringify(o) : null; } catch (_) { return null; }
}
async function descubrir(key, vision = false) {
    const d = descubiertos[vision ? 'vision' : 'texto'];
    if (d.t > Date.now() - 3600e3) return d.ids;
    d.t = Date.now(); d.ids = [];
    try {
        const r = await fetch(url().replace(/\/chat\/completions$/, '/models'), { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(6000) });
        const vivos = ((await r.json()).data || []).filter(m => m.active !== false && (m.context_window || 0) >= 8000 && typeof m.id === 'string' && !/guard|whisper|tts|orpheus|embed/i.test(m.id));
        // visión: solo modelos que declaran entrada de imagen (nunca se manda una imagen a un modelo de solo texto)
        const ids = (vision ? vivos.filter(m => (m.input_modalities || []).includes('image')) : vivos).map(m => m.id);
        d.ids = (vision ? ids : PREFERENCIA.flatMap(re => ids.filter(id => re.test(id))).filter((id, i, a) => a.indexOf(id) === i)).slice(0, 3);
        if (d.ids.length) logger?.warn?.(`[nexus/llm] modelos ${vision ? 'de visión ' : ''}configurados no disponibles; se usan los del proveedor: ${d.ids.join(', ')}`);
    } catch (_) {}
    return d.ids;
}

/** Suma lo que costó al tope del día entre todas las cuentas (topeDia.js). Sin el uso que informa el proveedor, un estimado. */
const gastar = (modelo, uso, estimado) => { require('./topeDia').anotar(modelo, uso?.prompt_tokens || uso?.completion_tokens ? { entrada: uso.prompt_tokens || 0, salida: uso.completion_tokens || 0 } : { entrada: estimado, salida: 0 }); };

const limpiar = s => String(s || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();

/**
 * Una llamada al modelo. Devuelve { mensaje, modelo } o null si ningún modelo respondió.
 * @param {object} o { mensajes, herramientas, maxTokens, temperatura, json, rapido, timeout, limite }
 *   limite: instante (ms) en que quien llama deja de esperar; ninguna petición se alarga más allá.
 *   aguanta: cuánto puede esperar en total a que se reponga el cupo del minuto (8 s). Con el plan gratis de Groq, a dos o tres personas a la
 *   vez les toca esperar más que eso; quien tenga a la app esperando 40 s puede pedir más, y así contesta tarde en vez de no contestar.
 */
/**
 * Lee una respuesta en streaming (SSE del proveedor, formato OpenAI) y la devuelve con la misma forma que la normal.
 * alTexto(acumulado) se llama con todo el texto recibido hasta ahora, solo mientras el modelo no pida herramientas.
 * El uso de tokens llega en el último fragmento (usage o x_groq.usage); si no llega, queda vacío.
 */
async function leerStream(r, alTexto) {
    const msg = { role: 'assistant', content: '', tool_calls: [] }; let usage = null, buf = '';
    const dec = new TextDecoder();
    for await (const trozo of r.body) {
        buf += dec.decode(trozo, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
            const linea = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
            if (!linea.startsWith('data:')) continue;
            const dato = linea.slice(5).trim(); if (!dato || dato === '[DONE]') continue;
            let o; try { o = JSON.parse(dato); } catch (_) { continue; }
            const u = o.usage || o.x_groq?.usage; if (u) usage = u;
            const dl = o.choices?.[0]?.delta; if (!dl) continue;
            for (const t of dl.tool_calls || []) {
                const k = Number.isInteger(t.index) ? t.index : msg.tool_calls.length;
                const x = msg.tool_calls[k] || (msg.tool_calls[k] = { id: '', type: 'function', function: { name: '', arguments: '' } });
                if (t.id) x.id = t.id; if (t.function?.name) x.function.name += t.function.name; if (t.function?.arguments) x.function.arguments += t.function.arguments;
            }
            if (dl.content) { msg.content += dl.content; if (!msg.tool_calls.length) { try { alTexto(msg.content); } catch (_) {} } }
        }
    }
    msg.tool_calls = msg.tool_calls.filter(Boolean);
    if (!msg.tool_calls.length) delete msg.tool_calls;
    return { choices: [{ message: msg }], usage: usage || {} };
}

async function completar({ mensajes, herramientas, maxTokens = 900, temperatura = 0.4, json = false, rapido = false, timeout = 25000, modelos, vision = false, limite, alTexto, esfuerzo = 'low', esquema, aguanta = 8000 }) {
    const key = clave();
    if (!key || claveRechazadaHasta > Date.now() || pausa.hasta > Date.now()) return null;
    const cadena = vision ? MODELOS_VISION : modelos?.length ? modelos : rapido ? MODELOS_RAPIDOS : MODELOS;   // modelos: cadena propia
    const fin = limite || Date.now() + timeout + aguanta;   // sin plazo de quien llama: el de la petición más una espera corta
    // Estimación de tokens de la petición (≈ 1 token por 3,5 caracteres) + la respuesta: para repartir entre modelos
    // Una imagen cuesta un número fijo de tokens (~1.500), no lo que ocupa su base64: contarla por caracteres hacía
    // que un fotograma de un live «no cupiera» nunca y se descartara sin llegar a enviarse.
    let imagenes = 0; const sinImagenes = JSON.stringify(mensajes, (k, v) => k === 'image_url' ? (imagenes++, undefined) : v);
    const estimado = Math.ceil((sinImagenes.length + (herramientas?.length ? JSON.stringify(herramientas).length : 0) + (esquema ? JSON.stringify(esquema.forma).length : 0)) / 3.5) + imagenes * 1500 + Math.ceil(maxTokens / 2);
    if (!(await turno(fin - Date.now()))) { apreton = Date.now() + 5000; fallo('cola', cadena[0], 0, ''); return null; }
    // Una espera larga no ocupa el turno: mientras tanto pasa otra petición, que quizá va a otro modelo
    let conTurno = true;
    const descansar = async ms => { if (ms < 2000) { await dormir(ms); return true; } soltar(); conTurno = false; await dormir(ms); return conTurno = await turno(fin - Date.now()); };
    try {
    const intentar = async cadena => { for (const model of repartir(cadena, estimado)) {
        if ((enfriando.get(model) || 0) > Date.now()) continue;
        const espera = Math.min(timeout, fin - Date.now());
        if (espera < 1500) return null;   // no queda tiempo útil: mejor el respaldo que una respuesta que ya nadie espera
        const body = { model, temperature: temperatura, max_tokens: maxTokens, messages: mensajes };
        if (json) body.response_format = { type: 'json_object' };
        if (esquema) body.response_format = { type: 'json_schema', json_schema: { name: esquema.nombre, strict: true, schema: esquema.forma } };   // la respuesta sale con esa forma exacta
        if (herramientas?.length) { body.tools = herramientas; body.tool_choice = 'auto'; }
        if (/gpt-oss/.test(model)) body.reasoning_effort = ['low', 'medium', 'high'].includes(esfuerzo) ? esfuerzo : 'low';
        const enVivo = typeof alTexto === 'function' && !json && !esquema;
        if (enVivo) body.stream = true;
        const t0 = Date.now(), c = cupo(model);
        const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), espera);
        reservar(c, estimado); let contado = false;
        try {
            const r = await fetch(url(), {
                method: 'POST', signal: ctl.signal,
                headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            liberar(c, estimado, false); contado = true; sincronizar(c, r.headers);
            if (!r.ok) {
                const entero = await r.text().catch(() => ''), cuerpo = entero.slice(0, 2000);
                // Con esquema, el proveedor a veces rechaza un JSON bueno por un detalle (un «titulo» de más, probado el 26 dic 2026) y lo
                // devuelve en failed_generation: se aprovecha, porque quien pide con esquema revisa y limpia cada dato por su cuenta.
                const casi = esquema && r.status === 400 && casiBueno(entero);
                if (casi) { gastar(model, null, estimado); salud.ok++; salud.ultimoOk = new Date(); salud.ultimoModelo = model; salud.ms = Date.now() - t0; return { mensaje: { role: 'assistant', content: casi }, modelo: model, tokens: 0, uso: { entrada: Math.ceil(JSON.stringify(mensajes).length / 3.6), salida: Math.ceil(casi.length / 2.6) }, rescatado: true }; }
                const tipo = tipoHttp(r.status, cuerpo);
                fallo(tipo, model, r.status, codigoSeguro(cuerpo));
                if (tipo === 'autenticacion') { claveRechazadaHasta = Date.now() + 60e3; return null; }   // la clave falla igual en todos
                if (tipo === 'pausa') { pausa = { desde: pausa.desde && pausa.hasta > Date.now() - DESCANSO ? pausa.desde : Date.now(), hasta: Date.now() + DESCANSO }; return null; }   // corta a toda la cuenta
                if (tipo === 'modelo') enfriando.set(model, Date.now() + 3600e3);
                else if (tipo === 'limite') {
                    const pide = parseFloat(r.headers.get('retry-after')); salud.http429++;
                    if (limiteDe(cuerpo, r.headers, pide) === 'dia') { agotar(model, 'dia', Math.min(DESCANSO, Math.max(60e3, pide * 1000 || DESCANSO)), pide > 0 ? Date.now() + pide * 1000 : 0); saturados.delete(model); continue; }
                    // El proveedor dice cuánto esperar (Retry-After); si no, lo que tarde en reponerse su cupo
                    const dice = (pide * 1000) || duracion(r.headers.get('x-ratelimit-reset-tokens')), ms = Math.min(60e3, Math.max(1000, dice || 20e3));
                    agotar(model, 'minuto', ms); if (dice) saturados.add(model); else saturados.delete(model);   // sin decir cuánto falta, nadie se queda esperando a ciegas: respaldo ya
                }
                else if (tipo === 'proveedor') { enfriando.set(model, Date.now() + 8000); saturados.delete(model); }
                continue;
            }
            const j = enVivo && /event-stream/i.test(r.headers.get('content-type') || '') ? await leerStream(r, alTexto) : await r.json();
            gastar(model, j.usage, estimado);
            const mensaje = j.choices?.[0]?.message;
            const contenido = limpiar(mensaje?.content);
            if (!mensaje || (!contenido && !mensaje.tool_calls?.length)) { fallo('vacia', model, 200, ''); continue; }
            saturados.delete(model); agotado.delete(model);
            salud.ok++; salud.ultimoOk = new Date(); salud.ultimoModelo = model; salud.ms = Date.now() - t0;
            salud.porModelo[model] = (salud.porModelo[model] || 0) + 1;
            salud.tokens.entrada += j.usage?.prompt_tokens || 0; salud.tokens.salida += j.usage?.completion_tokens || 0;
            salud.cupo = { modelo: model, tokensMin: +r.headers.get('x-ratelimit-limit-tokens') || null, tokensRestantes: +r.headers.get('x-ratelimit-remaining-tokens') || null, usados: j.usage?.total_tokens || null };
            tiempos.push(salud.ms); if (tiempos.length > 200) tiempos.shift();
            return { mensaje: { ...mensaje, content: contenido }, modelo: model, tokens: j.usage?.total_tokens || 0, uso: { entrada: j.usage?.prompt_tokens || 0, salida: j.usage?.completion_tokens || 0 } };
        } catch (e) {
            // solo el tipo de error de red (ECONNRESET…): el mensaje puede llevar direcciones o datos de la petición
            fallo(e.name === 'AbortError' ? 'tiempo' : 'red', model, 0, e.name === 'AbortError' ? '' : codigoSeguro(JSON.stringify({ error: { code: String(e.cause?.code || e.name || '').toLowerCase() } })));
        } finally { clearTimeout(to); if (!contado) liberar(c, estimado, true); }   // sin respuesta: el proveedor no la contó
    } return undefined; };
    // Si ya se sabe que ningún modelo tiene cupo ahora mismo, se espera lo que tarda en reponerse (se reserva el turno:
    // quien llega después espera más) en lugar de enviar para recibir un 429. Solo si cabe en el plazo; si no, respaldo ya.
    let esperado = 0;
    const cabe = ms => ms > 0 && esperado + ms <= aguanta && fin - Date.now() - ms >= 4000;
    const vivos = cadena.filter(m => (enfriando.get(m) || 0) <= Date.now());
    if (vivos.length && vivos.every(m => cupo(m).visto && faltaMs(m, estimado) > 0)) {
        const m = vivos.reduce((a, b) => faltaMs(a, estimado) <= faltaMs(b, estimado) ? a : b), ms = faltaMs(m, estimado);
        if (!cabe(ms)) { apreton = Date.now() + 5000; fallo('cupo', m, 0, ''); return null; }
        const c = cupo(m); reservar(c, estimado);
        salud.esperas++; esperado += ms; const sigue = await descansar(ms);
        liberar(c, estimado, true); if (!sigue) return null;   // la reserva pasa a ser el envío (sin ningún await entre medias)
    }
    let r = await intentar(cadena);
    if (r) { if (esperado) salud.recuperadas++; return r; }
    if (r === null) return null;   // no tiene sentido seguir (clave rechazada, sin tiempo)
    // Todos los modelos configurados fueron retirados por el proveedor: se usan los que él anuncia
    if ((vision || !modelos?.length) && cadena.every(m => (enfriando.get(m) || 0) > Date.now() + 60e3 && !(agotado.get(m)?.hasta > Date.now()))) return (await intentar((await descubrir(key, vision)).filter(m => !cadena.includes(m)))) || null;
    // Aun así llegó un 429 (el cupo real era menor que el estimado): se espera al primer modelo que se libere y se
    // reintenta. Acotado: como mucho dos esperas (cuatro si puede aguantar más de 8 s) y `aguanta` en total; si no cabe en el plazo, respaldo inmediato.
    // (solo por límite de cupo: un proveedor caído no se arregla esperando unos segundos)
    for (let vez = 0; vez < (aguanta > 8000 ? 4 : 2); vez++) {
        const sat = cadena.filter(m => saturados.has(m) && (enfriando.get(m) || 0) > Date.now());
        if (!sat.length) break;
        // un pequeño desfase aleatorio: que no despierten a la vez todas las peticiones que esperaban al mismo modelo
        const aguarda = Math.min(...sat.map(m => enfriando.get(m))) - Date.now() + 50 + Math.floor(Math.random() * 400);
        if (!cabe(aguarda)) break;
        salud.esperas++; esperado += aguarda; if (!(await descansar(aguarda))) return null;
        r = await intentar(cadena);
        if (r) { salud.recuperadas++; return r; }
        if (r === null) return null;
    }
    return null;
    } finally { if (conTurno) soltar(); }
}

/** Texto simple. mensajes: [{role:'user'|'assistant', content}] */
async function texto(sistema, mensajes, opts = {}) {
    const r = await completar({ ...opts, mensajes: [{ role: 'system', content: sistema }, ...mensajes] });
    const t = r?.mensaje?.content;
    return t ? { texto: t, fuente: `Nexa · ${r.modelo}` } : null;
}

/** Extrae el primer objeto JSON de un texto (los modelos a veces lo envuelven en ```). */
function parsearJSON(t) {
    const s = String(t || ''); const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    try { return JSON.parse(s.slice(a, b + 1)); } catch (_) { return null; }
}

/** Respuesta JSON parseada (con la fuente en _fuente) o null. */
async function json(sistema, usuario, opts = {}) {
    const r = await completar({ temperatura: 0.2, maxTokens: 700, ...opts, json: true, mensajes: [{ role: 'system', content: sistema }, { role: 'user', content: usuario }] });
    const o = parsearJSON(r?.mensaje?.content);
    return o ? { ...o, _fuente: `Nexa · ${r.modelo}` } : null;
}

/** Comprueba la clave con Groq sin gastar tokens (lista de modelos). */
let ultimoPing = null;
async function ping() {
    if (ultimoPing && ultimoPing.t > Date.now() - 60000) return ultimoPing.r;
    const r = await pingReal();
    ultimoPing = { t: Date.now(), r };
    return r;
}
async function pingReal() {
    const key = clave();
    if (!key) return { ok: false, error: 'Falta GROQ_API_KEY' };
    const t0 = Date.now(); const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 8000);
    try {
        const r = await fetch(url().replace(/\/chat\/completions$/, '/models'), { headers: { Authorization: `Bearer ${key}` }, signal: ctl.signal });
        const j = await r.json().catch(() => ({}));
        const ids = (j.data || []).map(m => m.id);
        const configurados = [...new Set([...MODELOS, ...MODELOS_RAPIDOS])];
        const conImagen = (j.data || []).filter(m => (m.input_modalities || []).includes('image')).map(m => m.id);
        return { ok: r.ok, status: r.status, ms: Date.now() - t0, modelosDisponibles: configurados.filter(m => ids.includes(m)), modelosNoDisponibles: r.ok ? configurados.filter(m => !ids.includes(m)) : [],
            vision: { configurados: MODELOS_VISION, disponibles: MODELOS_VISION.filter(m => ids.includes(m)), conImagenEnProveedor: conImagen.slice(0, 5) },
            error: r.ok ? undefined : `HTTP ${r.status}${codigoSeguro(JSON.stringify(j)) ? ' · ' + codigoSeguro(JSON.stringify(j)) : ''}` };
    } catch (e) { return { ok: false, error: e.name === 'AbortError' ? 'tiempo agotado' : 'sin conexión con el proveedor', ms: Date.now() - t0 }; }
    finally { clearTimeout(to); }
}

// Diagnóstico (solo panel admin): números, nombres de modelo y códigos. Ningún texto de conversaciones ni del proveedor.
const estado = () => ({ configurado: disponible(), variable: process.env.GROQ_API_KEY?.trim() ? 'GROQ_API_KEY' : (Object.keys(process.env).find(n => /groq/i.test(n) && /^\s*gsk_/.test(process.env[n] || '')) ? 'otra variable GROQ*' : null),
    modelos: MODELOS, modelosRapidos: MODELOS_RAPIDOS, modelosVision: MODELOS_VISION, ...salud, ...percentiles(),
    sinCupo: { ahora: sinCupo(), rapido: sinCupo({ rapido: true }), vision: sinCupo({ vision: true }), pausaDesde: pausa.hasta > Date.now() ? new Date(pausa.desde) : null,
        modelos: Object.fromEntries([...agotado].filter(([, a]) => a.hasta > Date.now()).map(([m, a]) => [m, { limite: a.limite, desde: new Date(a.desde), hasta: new Date(a.hasta) }])) },
    carga: { simultaneasMax: MAX_SIMULTANEAS, activas, enCola: cola.length, ...carga },
    cupos: Object.fromEntries([...cupos].map(([m, c]) => [m, { tokensPorMinuto: c.visto ? Math.round(c.rate * 60e3) : null, tokensRestantes: Math.round(alDia(c).tok), enVuelo: c.pend, enReposoS: Math.max(0, Math.round(((enfriando.get(m) || 0) - Date.now()) / 1000)) }])) });
function percentiles() { const o = [...tiempos].sort((a, b) => a - b); return o.length ? { muestras: o.length, p50ms: o[Math.floor(o.length * 0.5)], p95ms: o[Math.min(o.length - 1, Math.floor(o.length * 0.95))], p99ms: o[Math.min(o.length - 1, Math.floor(o.length * 0.99))] } : { muestras: 0 }; }

/** Tokens por minuto que da la cuenta, según lo último que contestó el proveedor; null si aún no se sabe. */
const cupoMinuto = () => salud.cupo?.tokensMin || null;
/** Cuánto falta para que el modelo grande vuelva a recibir: por el corte por gasto, por su cupo del día o del minuto. 0 = ya. Para trabajos que pueden esperar. */
const espera = (estimado = 6000, m = MODELOS[0]) => { const n = Date.now(); return Math.max(0, pausa.hasta - n, (agotado.get(m)?.hasta || 0) - n, saturados.has(m) ? (enfriando.get(m) || 0) - n : 0, cupo(m).visto ? faltaMs(m, estimado) : 0); };
module.exports = { vuelve, espera, cupoMinuto, sinCupo, completar, leerStream, limpiar, texto, json, parsearJSON, disponible, estado, ping, usarLogger, codigoSeguro, MODELOS, MODELOS_RAPIDOS, MODELOS_VISION };
