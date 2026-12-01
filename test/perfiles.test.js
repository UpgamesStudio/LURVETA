/**
 * Perfiles · composición del perfil (fase 2) con el servidor REAL (index.js) y MongoDB en memoria.
 * Comprueba que el diseño elegido solo lo cambia su dueño, con valores de una lista cerrada,
 * que el perfil público lo devuelve al momento (la caché se vacía) y que la lista blanca
 * del perfil público no filtra datos privados.
 * `node test/perfiles.test.js`
 */
'use strict';

const assert = require('assert');
const { levantar } = require('../scripts/academy-local');

let ok = 0, mal = 0;
async function test(nombre, fn) {
    try { await fn(); ok++; console.log(`  ✓ ${nombre}`); }
    catch (e) { mal++; console.error(`  ✗ ${nombre}\n    ${String(e.message).slice(0, 600)}`); process.exitCode = 1; }
}

(async () => {
    console.log('\nPerfiles · composición');
    const X = await levantar({ puerto: 10095, silencioso: true });
    const { pedir, tokens: T } = X;
    const RUTA = '/usuarios/update-perfil-composicion';
    try {
        await test('sin composición guardada: el perfil público no la inventa (el cliente usa "creador")', async () => {
            const r = await pedir('/usuarios/perfil-publico/estudiante');
            assert.strictEqual(r.status, 200);
            assert.strictEqual(r.d.usuario.perfilComposicion, undefined);
        });

        await test('las cinco composiciones se guardan y el perfil público las devuelve al instante', async () => {
            for (const c of ['minimalista', 'desarrollador', 'portafolio', 'comunidad', 'creador']) {
                await pedir('/usuarios/perfil-publico/estudiante');                       // llena la caché
                const g = await pedir(RUTA, { method: 'PUT', token: T.estudiante, body: { composicion: c } });
                assert.strictEqual(g.status, 200, JSON.stringify(g.d));
                assert.strictEqual(g.d.composicion, c);
                const p = await pedir('/usuarios/perfil-publico/estudiante');
                assert.strictEqual(p.d.usuario.perfilComposicion, c, 'la escritura debe vaciar la caché');
            }
        });

        await test('valores fuera de la lista, vacíos o con HTML → 400 y no cambia nada', async () => {
            for (const composicion of ['<script>', 'admin', '', null, 42, ['creador']]) {
                const r = await pedir(RUTA, { method: 'PUT', token: T.estudiante, body: { composicion } });
                assert.strictEqual(r.status, 400, `aceptó ${JSON.stringify(composicion)}`);
            }
            const p = await pedir('/usuarios/perfil-publico/estudiante');
            assert.strictEqual(p.d.usuario.perfilComposicion, 'creador');
        });

        await test('sin sesión o con token falso → 401; cada uno solo cambia el suyo', async () => {
            assert.strictEqual((await pedir(RUTA, { method: 'PUT', body: { composicion: 'portafolio' } })).status, 401);
            assert.ok([401, 403].includes((await pedir(RUTA, { method: 'PUT', token: 'x'.repeat(40), body: { composicion: 'portafolio' } })).status));
            // otro usuario guarda la suya: no toca la de «estudiante»
            const g = await pedir(RUTA, { method: 'PUT', token: T.mensual, body: { composicion: 'portafolio', usuario: 'estudiante' } });
            assert.strictEqual(g.status, 200);
            assert.strictEqual((await pedir('/usuarios/perfil-publico/estudiante')).d.usuario.perfilComposicion, 'creador');
        });

        await test('lista blanca del perfil público: ningún dato privado sale junto con la composición', async () => {
            const u = (await pedir('/usuarios/perfil-publico/estudiante')).d.usuario;
            for (const k of ['email', 'password', 'saldo', 'monedas', 'paypalEmail', 'resetPasswordToken', 'planHasta', 'cosmeticos', '_id', 'listaSeguidores'])
                assert.ok(!(k in u), `el perfil público expone ${k}`);
        });
    } finally {
        await X.cerrar();
    }
    console.log(`\n${ok} bien · ${mal} mal`);
    process.exit(process.exitCode || 0);
})();
