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
const salud = { ok: 0, fallos: 0, ultimoOk: null, ultimoError: null, ultimoModelo: null, ms: null, porTipo: {} };
// Modelo saturado → se salta durante unos segundos; modelo inexistente → durante una hora
const enfriando = new Map();
let claveRechazadaHasta = 0;   // 401/403: la clave no sirve para ningún modelo; no se insiste durante un minuto
const tiempos = [];            // últimas latencias correctas (ms), para p50/p95 en el diagnóstico

// Registro operativo: tipo de fallo, modelo y código HTTP. Nunca el contenido de la conversación ni la clave.
let logger = null; const avisado = new Map();
const usarLogger = l => { logger = l; };
function fallo(tipo, model, detalle) {
    salud.fallos++; salud.porTipo[tipo] = (salud.porTipo[tipo] || 0) + 1;
    salud.ultimoError = `${model}: ${detalle}`; salud.ultimoErrorTipo = tipo; salud.ultimoErrorEn = new Date();
    const k = `${tipo}:${model}`;
    if ((avisado.get(k) || 0) < Date.now() - 5 * 60e3) { avisado.set(k, Date.now()); logger?.warn?.(`[nexus/llm] ${tipo} · ${model} · ${detalle}`); }
}
const tipoHttp = (status, det) => status === 401 || status === 403 ? 'autenticacion'
    : /tool_use_failed|failed_generation/i.test(det) ? 'herramienta'
    : status === 404 || /model_not_found|decommission|does not exist/i.test(det) ? 'modelo'
    : status === 429 ? 'limite' : status === 413 ? 'tamano' : status >= 500 ? 'proveedor' : 'peticion';

// Si ningún modelo configurado existe ya, se pregunta al proveedor cuáles tiene (como mucho una vez por hora)
let descubiertos = { t: 0, ids: [] };
const PREFERENCIA = [/gpt-oss-120b/, /gpt-oss-20b/, /llama.*70b/, /qwen/, /llama/, /gemma|mistral|deepseek|kimi/];
async function descubrir(key) {
    if (descubiertos.t > Date.now() - 3600e3) return descubiertos.ids;
    descubiertos = { t: Date.now(), ids: [] };
    try {
        const r = await fetch(url().replace(/\/chat\/completions$/, '/models'), { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(6000) });
        const ids = ((await r.json()).data || []).filter(m => m.active !== false && (m.context_window || 0) >= 8000).map(m => m.id).filter(id => !/guard|whisper|tts|orpheus|embed/i.test(id));
        descubiertos.ids = PREFERENCIA.flatMap(re => ids.filter(id => re.test(id))).filter((id, i, a) => a.indexOf(id) === i).slice(0, 3);
        if (descubiertos.ids.length) logger?.warn?.(`[nexus/llm] modelos configurados no disponibles; se usan los del proveedor: ${descubiertos.ids.join(', ')}`);
    } catch (_) {}
    return descubiertos.ids;
}

const limpiar = s => String(s || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();

/**
 * Una llamada al modelo. Devuelve { mensaje, modelo } o null si ningún modelo respondió.
 * @param {object} o { mensajes, herramientas, maxTokens, temperatura, json, rapido, timeout, limite }
 *   limite: instante (ms) en que quien llama deja de esperar; ninguna petición se alarga más allá.
 */
async function completar({ mensajes, herramientas, maxTokens = 900, temperatura = 0.4, json = false, rapido = false, timeout = 25000, modelos, limite }) {
    const key = clave();
    if (!key || claveRechazadaHasta > Date.now()) return null;
    const cadena = modelos?.length ? modelos : rapido ? MODELOS_RAPIDOS : MODELOS;   // modelos: cadena propia (p. ej. visión)
    const intentar = async cadena => { for (const model of cadena) {
        if ((enfriando.get(model) || 0) > Date.now()) continue;
        const espera = limite ? Math.min(timeout, limite - Date.now()) : timeout;
        if (espera < 1500) return null;   // no queda tiempo útil: mejor el respaldo que una respuesta que ya nadie espera
        const body = { model, temperature: temperatura, max_tokens: maxTokens, messages: mensajes };
        if (json) body.response_format = { type: 'json_object' };
        if (herramientas?.length) { body.tools = herramientas; body.tool_choice = 'auto'; }
        if (/gpt-oss/.test(model)) body.reasoning_effort = 'low';
        const t0 = Date.now();
        const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), espera);
        try {
            const r = await fetch(url(), {
                method: 'POST', signal: ctl.signal,
                headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (!r.ok) {
                const det = (await r.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160);
                const tipo = tipoHttp(r.status, det);
                fallo(tipo, model, `HTTP ${r.status} ${det}`);
                if (tipo === 'autenticacion') { claveRechazadaHasta = Date.now() + 60e3; return null; }   // la clave falla igual en todos
                if (tipo === 'modelo') enfriando.set(model, Date.now() + 3600e3);
                else if (tipo === 'limite') {
                    // El proveedor dice cuánto esperar (el cupo por minuto se repone de forma continua)
                    const s = Math.min(60, Math.max(1, parseFloat(r.headers.get('retry-after')) || 20));
                    enfriando.set(model, Date.now() + s * 1000);
                }
                else if (tipo === 'proveedor') enfriando.set(model, Date.now() + 8000);
                continue;
            }
            const j = await r.json();
            const mensaje = j.choices?.[0]?.message;
            const contenido = limpiar(mensaje?.content);
            if (!mensaje || (!contenido && !mensaje.tool_calls?.length)) { fallo('vacia', model, `respuesta sin contenido (${j.choices?.[0]?.finish_reason || 'sin motivo'})`); continue; }
            salud.ok++; salud.ultimoOk = new Date(); salud.ultimoModelo = model; salud.ms = Date.now() - t0;
            salud.cupo = { modelo: model, tokensMin: +r.headers.get('x-ratelimit-limit-tokens') || null, tokensRestantes: +r.headers.get('x-ratelimit-remaining-tokens') || null, usados: j.usage?.total_tokens || null };
            tiempos.push(salud.ms); if (tiempos.length > 100) tiempos.shift();
            return { mensaje: { ...mensaje, content: contenido }, modelo: model };
        } catch (e) {
            fallo(e.name === 'AbortError' ? 'tiempo' : 'red', model, e.name === 'AbortError' ? `tiempo agotado (${espera} ms)` : e.message);
        } finally { clearTimeout(to); }
    } return undefined; };
    const r = await intentar(cadena);
    if (r !== undefined) return r;   // respondió, o no tiene sentido seguir (clave rechazada, sin tiempo)
    // Todos los modelos configurados fueron retirados por el proveedor: se usan los que él anuncia
    if (!modelos?.length && cadena.every(m => (enfriando.get(m) || 0) > Date.now() + 60e3)) return (await intentar((await descubrir(key)).filter(m => !cadena.includes(m)))) || null;
    return null;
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
        return { ok: r.ok, status: r.status, ms: Date.now() - t0, modelosDisponibles: configurados.filter(m => ids.includes(m)), modelosNoDisponibles: r.ok ? configurados.filter(m => !ids.includes(m)) : [], error: r.ok ? undefined : (j.error?.message || `HTTP ${r.status}`) };
    } catch (e) { return { ok: false, error: e.name === 'AbortError' ? 'tiempo agotado' : e.message, ms: Date.now() - t0 }; }
    finally { clearTimeout(to); }
}

const estado = () => ({ configurado: disponible(), variable: process.env.GROQ_API_KEY?.trim() ? 'GROQ_API_KEY' : (Object.keys(process.env).find(n => /groq/i.test(n) && /^\s*gsk_/.test(process.env[n] || '')) || null), modelos: MODELOS, modelosRapidos: MODELOS_RAPIDOS, ...salud, ...percentiles() });
function percentiles() { const o = [...tiempos].sort((a, b) => a - b); return o.length ? { muestras: o.length, p50ms: o[Math.floor(o.length * 0.5)], p95ms: o[Math.min(o.length - 1, Math.floor(o.length * 0.95))] } : { muestras: 0 }; }

module.exports = { completar, texto, json, parsearJSON, disponible, estado, ping, usarLogger, MODELOS, MODELOS_RAPIDOS };
