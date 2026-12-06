#!/usr/bin/env node
/**
 * Lurveta Shield H09 — abre un respaldo cifrado (.lrvb) y escribe el JSON (EJSON canónico) para restaurarlo con
 * mongoimport (docs/panel-admin.md). Comprueba la autenticidad de todo el archivo ANTES de escribir nada: si la
 * frase no es la correcta, si el archivo se alteró o está cortado, no produce salida.
 * La frase se lee de RESPALDO_FRASE o de la entrada estándar (no se pasa como argumento: quedaría en el historial).
 * Uso: node scripts/shield/respaldo-descifrar.js Lurveta-respaldo.lrvb salida.json
 *      (entrada «-»: el respaldo llega por la entrada estándar y la frase debe ir en RESPALDO_FRASE)
 */
'use strict';
const fs = require('fs');
const { descifrar } = require('../../modulos/shield/respaldo');

async function frase() {
    if (process.env.RESPALDO_FRASE) return process.env.RESPALDO_FRASE;
    process.stderr.write('Frase del respaldo: ');
    let t = ''; for await (const c of process.stdin) { t += c; if (t.includes('\n')) break; }
    return t.replace(/\r?\n[\s\S]*$/, '');
}

if (require.main === module) {
    const [entrada, salida] = process.argv.slice(2);
    if (!entrada || !salida) { console.error('Uso: respaldo-descifrar.js <entrada.lrvb> <salida.json>'); process.exit(2); }
    (async () => {
        if (entrada === '-' && !process.env.RESPALDO_FRASE) throw new Error('con entrada «-» la frase debe ir en RESPALDO_FRASE');
        const { datos } = descifrar(fs.readFileSync(entrada === '-' ? 0 : entrada), await frase());
        fs.writeFileSync(salida, datos, { mode: 0o600, flag: 'wx' });   // no pisa un archivo existente
        console.error(`Respaldo verificado y descifrado: ${salida} (${Math.round(datos.length / 1048576 * 10) / 10} MB)`);
    })().catch(e => { console.error('respaldo-descifrar: ' + e.message); process.exit(1); });
}
