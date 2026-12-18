#!/usr/bin/env node
/**
 * Comprobación de puesta en marcha de R2: lee las variables del entorno y pregunta a Cloudflare si las credenciales
 * alcanzan los buckets (HeadBucket). No lee, escribe ni borra objetos, y no imprime ningún secreto.
 * Uso (con las variables ya cargadas, p. ej. `railway run node scripts/r2-prueba.js`): node scripts/r2-prueba.js
 */
'use strict';
const A = require('../modulos/almacenamiento');
(async () => {
    const c = A.config();
    console.log(`Entorno: ${c.produccion ? 'producción' : 'staging'} · subidas ${c.subidas ? 'encendidas' : 'apagadas'} · descargas ${c.descargas ? 'encendidas' : 'apagadas'} · tope global ${c.limiteGlobal || 'sin definir'}`);
    if (!c.configurado) { console.error(`Sin configurar. Faltan: ${c.faltan.join(', ') || '(ninguna)'}${c.endpointValido ? '' : ' · R2_ENDPOINT no es una URL https válida'}`); process.exit(1); }
    const r = await A.crear().probar();
    for (const [bucket, estado] of Object.entries(r)) console.log(`${estado === 'ok' ? '✓' : '✗'} ${bucket}: ${estado}`);
    process.exit(Object.values(r).every(v => v === 'ok') ? 0 : 1);
})().catch(e => { console.error('FALLO', e.name); process.exit(1); });
