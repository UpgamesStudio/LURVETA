/**
 * MCP de Lurveta (solo lectura): deja que Claude lea en tiempo real las cifras de Lurveta, las mismas del panel admin.
 *
 * Transporte: MCP «Streamable HTTP» sin estado (JSON-RPC 2.0 por POST, respuesta JSON). Dirección:
 *     https://api.lurveta.com/mcp/<LURVETA_MCP_TOKEN>
 * Se conecta en Claude como conector personalizado pegando esa dirección (sin OAuth: el token va en la ruta).
 *
 * Seguridad y privacidad:
 *  - Apagado si LURVETA_MCP_TOKEN no está configurado o tiene menos de 32 caracteres (404, como si no existiera).
 *  - Comparación en tiempo constante; tope de peticiones por minuto; cada llamada queda en el log (solo el nombre).
 *  - SOLO LECTURA: ninguna herramienta escribe, borra, paga ni envía nada.
 *  - Solo cifras agregadas y datos públicos (nombre de usuario, título, categoría). Nunca correos, IPs, datos de cobro,
 *    saldos individuales, mensajes privados, claves ni tokens.
 */
'use strict';

const crypto = require('crypto');
const PV = require('./panelVivo');

const VERSIONES = ['2025-06-18', '2025-03-26', '2024-11-05'];
const TOPE_MIN = 120;
let ventana = { t: 0, n: 0 };

function tokenValido(env = process.env) {
    const t = String(env.LURVETA_MCP_TOKEN || '').trim();
    return t.length >= 32 ? t : null;
}
const huella = s => crypto.createHash('sha256').update(String(s)).digest();
function coincide(dado, esperado) { return !!dado && crypto.timingSafeEqual(huella(dado), huella(esperado)); }

const entero = { type: 'integer', minimum: 1, maximum: 50 };
const HERRAMIENTAS = [
    { name: 'lurveta_resumen', description: 'Todas las cifras de Lurveta ahora mismo: usuarios (total, hoy, en línea), publicaciones (alojadas, videos, en análisis, con enlace externo), descargas, almacenamiento y antivirus, autoprueba de la subida, Lurs en circulación, ventas (hoy y 30 días), retiros por pagar, Nexa, Business y alertas.', inputSchema: { type: 'object', properties: {} } },
    { name: 'lurveta_alertas', description: 'Lo que requiere atención en Lurveta ahora (subidas o antivirus apagados, autoprueba fallida, enlaces externos, retiros por pagar, configuración que falta).', inputSchema: { type: 'object', properties: {} } },
    { name: 'lurveta_almacenamiento', description: 'Estado del alojamiento de archivos (R2 + antivirus ClamAV): subidas y descargas activas, uso frente al tope, archivos por estado y el último resultado de la autoprueba de la subida paso a paso.', inputSchema: { type: 'object', properties: {} } },
    { name: 'lurveta_publicaciones_recientes', description: 'Últimas publicaciones (título, autor, categoría, estado, si está alojada, descargas).', inputSchema: { type: 'object', properties: { limite: entero, categoria: { type: 'string', description: 'Categoría exacta, por ejemplo Mod, Juego, Apps, Software o Video' } } } },
    { name: 'lurveta_top_publicaciones', description: 'Publicaciones aprobadas con más descargas.', inputSchema: { type: 'object', properties: { limite: entero } } },
    { name: 'lurveta_top_creadores', description: 'Creadores con más descargas en sus publicaciones aprobadas.', inputSchema: { type: 'object', properties: { limite: entero } } },
    { name: 'lurveta_cuentas_recientes', description: 'Últimas cuentas creadas (solo nombre de usuario, fecha y si verificó el correo; nunca el correo).', inputSchema: { type: 'object', properties: { limite: entero } } },
    { name: 'lurveta_serie_diaria', description: 'Por día (hora de Colombia): cuentas nuevas, publicaciones nuevas y ventas con dinero (cantidad y US$).', inputSchema: { type: 'object', properties: { dias: { type: 'integer', minimum: 1, maximum: 90 } } } },
    { name: 'lurveta_salud', description: 'Estado del servidor de Lurveta: versión desplegada, tiempo encendido, conexión con la base y memoria.', inputSchema: { type: 'object', properties: {} } },
].map(h => ({ ...h, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }));

function registrar(app, { mongoose, logger = console, Archivos = null, AutoP = null, env = process.env }) {
    const deps = { env, Archivos, AutoP };
    const ejecutores = {
        lurveta_resumen: () => PV.resumen(deps),
        lurveta_alertas: async () => ({ alertas: (await PV.resumen(deps)).alertas }),
        lurveta_almacenamiento: async () => ({ estado: Archivos ? await Archivos.estadoAdmin() : null, autoprueba: AutoP ? await AutoP.ultimo(mongoose) : null }),
        lurveta_publicaciones_recientes: a => PV.publicacionesRecientes(a),
        lurveta_top_publicaciones: a => PV.topPublicaciones(a),
        lurveta_top_creadores: a => PV.topCreadores(a),
        lurveta_cuentas_recientes: a => PV.cuentasRecientes(a),
        lurveta_serie_diaria: a => PV.serieDiaria(a),
        lurveta_salud: async () => ({ version: String(env.UPGAMES_COMMIT || '').slice(0, 12) || null, encendidoSegundos: Math.round(process.uptime()), base: ['desconectada', 'conectada', 'conectando', 'desconectando'][mongoose.connection.readyState] || 'desconocido', memoriaMb: Math.round(process.memoryUsage().rss / 1048576), fecha: new Date() }),
    };

    const NOMBRES = Object.keys(ejecutores);
    // Al registro solo llega un nombre de nuestra propia lista, nunca texto del cliente.
    const nombreConocido = n => NOMBRES.find(k => k === n) || 'otra';

    const responder = (id, result) => ({ jsonrpc: '2.0', id, result });
    const fallo = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

    async function atender(msg) {
        if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return fallo(msg?.id, -32600, 'Petición no válida');
        const { id, method, params = {} } = msg;
        if (id === undefined) return null;   // notificación (p. ej. notifications/initialized): sin respuesta
        switch (method) {
            case 'initialize': {
                const v = VERSIONES.includes(params.protocolVersion) ? params.protocolVersion : VERSIONES[0];
                return responder(id, { protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'lurveta', title: 'Lurveta', version: '1.0.0' },
                    instructions: 'Datos de Lurveta en tiempo real, solo lectura. Montos en US$; 1 Lur = US$0,02. Las fechas de "hoy" usan la hora de Colombia.' });
            }
            case 'ping': return responder(id, {});
            case 'tools/list': return responder(id, { tools: HERRAMIENTAS });
            case 'tools/call': {
                const fn = Object.hasOwn(ejecutores, params.name) ? ejecutores[params.name] : null;
                if (!fn) return fallo(id, -32602, `Herramienta desconocida: ${String(params.name).slice(0, 60)}`);
                try {
                    const datos = await fn(params.arguments && typeof params.arguments === 'object' ? params.arguments : {});
                    return responder(id, { content: [{ type: 'text', text: JSON.stringify(datos, null, 1) }], structuredContent: Array.isArray(datos) ? { lista: datos } : datos, isError: false });
                } catch (e) {
                    logger.warn(`[mcp] fallo al leer ${nombreConocido(params.name)} (${e?.name || 'Error'})`);
                    return responder(id, { content: [{ type: 'text', text: 'No se pudo leer ese dato ahora. Inténtalo de nuevo en unos segundos.' }], isError: true });
                }
            }
            default: return fallo(id, -32601, `Método no disponible: ${String(method).slice(0, 60)}`);
        }
    }

    const handler = async (req, res) => {
        const esperado = tokenValido(env);
        const dado = req.params.token;
        if (!esperado || !coincide(dado, esperado)) return res.status(404).json({ error: 'No encontrado' });
        res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
        if (req.method === 'GET') return res.status(405).set('Allow', 'POST').json({ error: 'Usa POST (MCP Streamable HTTP)' });
        if (req.method === 'DELETE') return res.status(204).end();   // sin sesiones: nada que cerrar
        const ahora = Date.now();
        if (ahora - ventana.t > 60e3) ventana = { t: ahora, n: 0 };
        if (++ventana.n > TOPE_MIN) return res.status(429).json(fallo(null, -32000, 'Demasiadas peticiones: espera un minuto'));
        const cuerpo = req.body;
        try {
            if (Array.isArray(cuerpo)) {
                const r = (await Promise.all(cuerpo.slice(0, 20).map(atender))).filter(Boolean);
                return r.length ? res.json(r) : res.status(202).end();
            }
            const r = await atender(cuerpo);
            if (r?.result?.content) logger.info(`[mcp] ${nombreConocido(cuerpo.params?.name)}`);
            return r ? res.json(r) : res.status(202).end();
        } catch (e) {
            logger.warn(`[mcp] error interno (${e?.name || 'Error'})`);
            return res.status(500).json(fallo(cuerpo?.id, -32603, 'Error interno'));
        }
    };
    app.all('/mcp/:token', handler);
    if (tokenValido(env)) logger.info('[mcp] MCP de Lurveta activo (solo lectura)');
}

module.exports = { registrar, HERRAMIENTAS, tokenValido };
