// MCP de Lurveta (modulos/mcpLurveta.js): protocolo, token y solo lectura. Las cifras se simulan (panelVivo aparte).
'use strict';
const assert = require('assert');
const express = require('express');
const PV = require('../modulos/panelVivo');
const MCP = require('../modulos/mcpLurveta');

(async () => {
    const TOKEN = 'a'.repeat(20) + 'b'.repeat(20);
    PV.resumen = async () => ({ usuarios: { total: 7 }, alertas: [{ id: 'x', texto: 'prueba' }] });
    PV.topCreadores = async ({ limite }) => [{ usuario: 'ana', descargas: 3, limite }];
    const logs = [], logger = { info: m => logs.push(m), warn: m => logs.push(m) };
    const montar = env => { const app = express(); app.use(express.json()); MCP.registrar(app, { mongoose: { connection: { readyState: 1 } }, logger, env }); return new Promise(ok => { const s = app.listen(0, () => ok(s)); }); };
    const pedir = async (s, ruta, cuerpo, metodo = 'POST') => { const r = await fetch(`http://127.0.0.1:${s.address().port}${ruta}`, { method: metodo, headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: cuerpo && JSON.stringify(cuerpo) }); return { s: r.status, d: await r.json().catch(() => null) }; };

    // Sin token configurado (o corto): no existe
    let s = await montar({});
    assert.equal((await pedir(s, '/mcp/' + TOKEN, { jsonrpc: '2.0', id: 1, method: 'ping' })).s, 404);
    s.close(); s = await montar({ LURVETA_MCP_TOKEN: 'corto' });
    assert.equal((await pedir(s, '/mcp/corto', { jsonrpc: '2.0', id: 1, method: 'ping' })).s, 404);
    s.close();
    console.log('  ✓ apagado sin LURVETA_MCP_TOKEN de 32 caracteres o más');

    s = await montar({ LURVETA_MCP_TOKEN: TOKEN, UPGAMES_COMMIT: 'abc123' });
    assert.equal((await pedir(s, '/mcp/otro-token-que-no-es-el-bueno-xxxxxxxx', { jsonrpc: '2.0', id: 1, method: 'ping' })).s, 404, 'token equivocado → 404');
    assert.equal((await pedir(s, '/mcp/' + TOKEN, null, 'GET')).s, 405);
    let r = await pedir(s, '/mcp/' + TOKEN, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'prueba', version: '1' } } });
    assert.deepEqual([r.s, r.d.result.protocolVersion, r.d.result.serverInfo.name, !!r.d.result.capabilities.tools], [200, '2025-06-18', 'lurveta', true]);
    assert.equal((await pedir(s, '/mcp/' + TOKEN, { jsonrpc: '2.0', method: 'notifications/initialized' })).s, 202, 'una notificación no lleva respuesta');
    r = await pedir(s, '/mcp/' + TOKEN, { jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const nombres = r.d.result.tools.map(t => t.name);
    assert.ok(nombres.includes('lurveta_resumen') && nombres.includes('lurveta_almacenamiento'));
    assert.ok(r.d.result.tools.every(t => t.annotations.readOnlyHint === true && t.annotations.destructiveHint === false), 'todas son de solo lectura');
    assert.ok(!nombres.some(n => /borrar|eliminar|crear|enviar|pagar|editar/.test(n)), 'ninguna herramienta escribe');
    console.log('  ✓ initialize, notificaciones y lista de herramientas (todas de solo lectura)');

    r = await pedir(s, '/mcp/' + TOKEN, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'lurveta_resumen', arguments: {} } });
    assert.equal(r.d.result.isError, false); assert.equal(JSON.parse(r.d.result.content[0].text).usuarios.total, 7); assert.equal(r.d.result.structuredContent.usuarios.total, 7);
    r = await pedir(s, '/mcp/' + TOKEN, { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'lurveta_top_creadores', arguments: { limite: 3 } } });
    assert.deepEqual(r.d.result.structuredContent.lista, [{ usuario: 'ana', descargas: 3, limite: 3 }]);
    r = await pedir(s, '/mcp/' + TOKEN, { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'lurveta_salud' } });
    assert.equal(r.d.result.structuredContent.version, 'abc123');
    r = await pedir(s, '/mcp/' + TOKEN, { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'borrar_todo' } });
    assert.equal(r.d.error.code, -32602);
    r = await pedir(s, '/mcp/' + TOKEN, { jsonrpc: '2.0', id: 7, method: 'resources/list' });
    assert.equal(r.d.error.code, -32601);
    assert.ok(!logs.some(l => l.includes(TOKEN)), 'el token no sale en el log');
    console.log('  ✓ tools/call devuelve las cifras (texto y estructurado); herramienta o método desconocido → error JSON-RPC; el token no se registra');
    s.close();
    console.log('mcpLurveta: OK');
})().catch(e => { console.error(e); process.exit(1); });
