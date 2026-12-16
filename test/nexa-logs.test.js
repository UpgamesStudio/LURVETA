/**
 * Registros de Nexa sin datos sensibles (hallazgo 5 de la auditoría del PR #84).
 * Un proveedor simulado responde errores que REPITEN el prompt, un correo, una clave y un token:
 * nada de eso puede salir en el log, en estado(), en ping() ni en el motivo que ve el panel.
 *   node test/nexa-logs.test.js
 */
'use strict';
const http = require('http');
let bien = 0, mal = 0;
const nota = (ok, n, det = '') => { ok ? bien++ : mal++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || !det ? '' : `\n      ${det}`}`); };

const SECRETOS = ['mi diagnóstico médico privado', 'ana.perez@correo.example', 'gsk_SECRETO1234567890abcdef', 'eyJhbGciOiJIUzI1NiJ9.token.privado', 'org_01secretaXYZ', 'Calle Falsa 123'];
const CUERPOS = {
    'modelo-a': [400, { error: { message: `Invalid request: messages[1].content "${SECRETOS[0]} ${SECRETOS[1]}" (${SECRETOS[5]})`, type: 'invalid_request_error', code: 'bad_request', param: SECRETOS[0] } }],
    'modelo-b': [429, { error: { message: `Rate limit reached for organization ${SECRETOS[4]} with key ${SECRETOS[2]}`, type: 'tokens', code: 'rate_limit_exceeded' } }, { 'retry-after': '1' }],
    'modelo-c': [500, `<html>Traceback… Authorization: Bearer ${SECRETOS[3]} prompt=${SECRETOS[0]}</html>`],
    // un «código» que en realidad es texto libre con un dato personal: no puede pasar como código seguro
    'modelo-d': [403, { error: { message: 'x', code: `${SECRETOS[1]} dijo: ${SECRETOS[0]}` } }],
};

(async () => {
    const srv = http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
        if (req.url.endsWith('/models')) { res.writeHead(401, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: { message: `Invalid API Key ${SECRETOS[2]} for ${SECRETOS[1]}`, code: 'invalid_api_key' } })); }
        const [st, cuerpo, h] = CUERPOS[JSON.parse(b).model] || [404, { error: { message: SECRETOS[0], code: 'model_not_found' } }];
        res.writeHead(st, { 'content-type': typeof cuerpo === 'string' ? 'text/html' : 'application/json', ...h }); res.end(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo));
    }); });
    await new Promise(r => srv.listen(0, r));
    process.env.GROQ_API_URL = `http://127.0.0.1:${srv.address().port}`; process.env.GROQ_API_KEY = SECRETOS[2];
    process.env.NEXA_MODELOS = Object.keys(CUERPOS).join(','); process.env.NEXA_MODELOS_RAPIDOS = process.env.NEXA_MODELOS;
    const llm = require('../modulos/nexus/llm');
    const lineas = [], guarda = (...a) => lineas.push(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
    llm.usarLogger({ warn: guarda, info: guarda, error: guarda });
    const consola = {}; for (const k of ['log', 'warn', 'error', 'info']) { consola[k] = console[k]; console[k] = guarda; }

    const mensajes = [{ role: 'system', content: 'sistema' }, { role: 'user', content: `${SECRETOS[0]}, escríbeme a ${SECRETOS[1]}` }];
    let r; for (let i = 0; i < 3; i++) r = await llm.completar({ mensajes, timeout: 3000, limite: Date.now() + 4000 });
    const ping = await llm.ping(), estado = llm.estado();
    for (const k of Object.keys(consola)) console[k] = consola[k];
    await new Promise(r => srv.close(r));

    console.log('\nRegistros y diagnósticos de Nexa');
    const fuga = t => SECRETOS.filter(s => t.includes(s) || t.includes(s.slice(0, 12)));
    nota(r === null, 'sin modelo disponible, completar() devuelve null (el cerebro responde con el respaldo)');
    nota(lineas.length > 0 && !fuga(lineas.join('\n')).length, 'el log no contiene el prompt, el correo, la clave, el token ni la organización', fuga(lineas.join('\n')).join(' | '));
    nota(lineas.every(l => /^\[nexus\/llm\] (fallo tipo=[a-z_]+ modelo=[\w./-]+ http=[\d-]+ codigo=[a-z0-9_-]+|modelos )/.test(l)), 'cada línea es estructurada: tipo, modelo, HTTP y un código seguro', lineas.find(l => !/^\[nexus\/llm\]/.test(l)) || lineas[0]);
    nota(lineas.length <= Object.keys(CUERPOS).length + 2, `el mismo fallo no se repite en el log en cada petición (${lineas.length} líneas en 3 peticiones a 4 modelos)`);
    nota(!fuga(JSON.stringify(estado)).length, 'estado() (panel de administración) no contiene nada sensible', fuga(JSON.stringify(estado)).join(' | '));
    nota(!fuga(JSON.stringify(ping)).length && /^HTTP 401( · invalid_api_key)?$/.test(ping.error || ''), 'ping() informa el HTTP y un código, no el mensaje del proveedor', ping.error);
    nota(/^[\w./-]+: [a-z_]+ · HTTP \d+( · [a-z0-9_]+)?$/.test(estado.ultimoError || ''), 'el último error es «modelo: tipo · HTTP · código»', estado.ultimoError);
    nota(llm.codigoSeguro(JSON.stringify(CUERPOS['modelo-d'][1])) === '' && llm.codigoSeguro(JSON.stringify(CUERPOS['modelo-b'][1])) === 'rate_limit_exceeded' && llm.codigoSeguro(CUERPOS['modelo-c'][1]) === '', 'un código con texto libre se descarta; solo pasan identificadores cortos');
    nota(Object.values(estado.porTipo || {}).reduce((a, b) => a + b, 0) >= 4 && estado.http429 >= 1, 'aun así quedan métricas suficientes para diagnosticar (fallos por tipo, 429)', JSON.stringify(estado).slice(0, 700));

    console.log(`\n${bien} bien · ${mal} mal`);
    process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
