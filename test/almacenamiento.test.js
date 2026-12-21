// Adaptador de R2: configuración (nada se enciende solo), separación de entornos y URLs firmadas generadas sin red.
'use strict';
const assert = require('assert');
const A = require('../modulos/almacenamiento');

(async () => {
    const env = { R2_ACCOUNT_ID: 'cuenta', R2_ACCESS_KEY_ID: 'AKIDPRUEBA', R2_SECRET_ACCESS_KEY: 'secreto-de-prueba-no-real', R2_ENDPOINT: 'https://cuenta.r2.cloudflarestorage.com',
        R2_BUCKET_PRODUCTION: 'lurveta-files-production', R2_BUCKET_QUARANTINE: 'lurveta-files-quarantine', R2_BUCKET_STAGING: 'lurveta-files-staging' };

    // Sin configuración: todo apagado y sin lanzar al consultar el estado
    const vacio = A.config({});
    assert.deepStrictEqual([vacio.configurado, vacio.subidas, vacio.descargas, vacio.faltan], [false, false, false, A.VARIABLES]);
    assert.throws(() => A.crear({}), /faltan/);
    // Configurado no basta: cada interruptor exige '1' explícito, y sin tope global no hay cifra por defecto
    const c = A.config(env);
    assert.deepStrictEqual([c.configurado, c.subidas, c.descargas, c.limiteGlobal], [true, false, false, 0]);
    assert.strictEqual(A.config({ ...env, STORAGE_UPLOAD_ENABLED: 'true' }).subidas, false, "solo '1' enciende");
    // F3: subir exige además el antivirus (nada se publica sin analizar)
    const av = { STORAGE_SCAN_ENABLED: '1', STORAGE_SCAN_PROVIDER: 'clamav', CLAMAV_HOST: 'clamav.railway.internal' };
    assert.strictEqual(A.config({ ...env, ...av, STORAGE_UPLOAD_ENABLED: '1', STORAGE_DOWNLOAD_ENABLED: '1' }).subidas, true);
    const sinAv = A.config({ ...env, STORAGE_UPLOAD_ENABLED: '1' });
    assert.deepStrictEqual([sinAv.subidas, sinAv.subidasPedidas, sinAv.analisis.activo], [false, true, false], 'sin antivirus no se sube');
    assert.strictEqual(A.config({ ...env, ...av, STORAGE_UPLOAD_ENABLED: '1', R2_BUCKET_STAGING: ' ' }).subidas, false, 'falta una variable → apagado');
    for (const malo of ['http://cuenta.r2.cloudflarestorage.com', 'no-es-url', 'https://u:p@x.test', 'https://x.test/ruta'])
        assert.strictEqual(A.config({ ...env, R2_ENDPOINT: malo }).configurado, false, malo);
    // El análisis solo figura activo con el host de ClamAV; el estado no expone nada más que host y puerto
    assert.strictEqual(A.config({ ...env, STORAGE_SCAN_ENABLED: '1', STORAGE_SCAN_PROVIDER: 'clamav' }).analisis.activo, false);
    assert.deepStrictEqual(A.config({ ...env, ...av }).analisis, { activo: true, proveedor: 'clamav', pedido: true, host: 'clamav.railway.internal', puerto: 3310 });
    // Valores fuera de rango no se aceptan: se usa el valor seguro por defecto
    assert.strictEqual(A.config({ ...env, STORAGE_SIGNED_URL_TTL_SECONDS: '999999' }).ttl, 300);
    assert.strictEqual(A.config({ ...env, STORAGE_MAX_FILE_BYTES: String(50 * A.GB) }).maxArchivo, 2 * A.GB, 'por encima de lo que se puede copiar en una llamada no se admite');
    assert.strictEqual(A.config({ ...env, STORAGE_PART_BYTES: '1024' }).parte, 16 * A.MIB);
    console.log('  ✓ configuración: apagado por defecto, interruptores explícitos, rangos seguros');

    // Fuera de producción nunca se nombran los buckets reales
    const st = A.config(env).buckets;
    assert.deepStrictEqual([st.cuarentena, st.definitivo, st.prefijos], ['lurveta-files-staging', 'lurveta-files-staging', { cuarentena: 'cuarentena/', definitivo: 'archivos/' }]);
    const pr = A.config({ ...env, NODE_ENV: 'production' }).buckets;
    assert.deepStrictEqual([pr.cuarentena, pr.definitivo], ['lurveta-files-quarantine', 'lurveta-files-production']);

    // URLs firmadas reales (el SDK firma en local, sin red): bucket y prefijo correctos, vida corta, sin el secreto
    const s = A.crear(env), clave = 'ws/ws_aaaaaaaaaaaaaaaaaaaaaaaa/arc_bbbbbbbbbbbbbbbbbbbbbbbb/0123abcd';
    const up = new URL(await s.urlParte(clave, 'SUBIDA1', 3, 120));
    assert.strictEqual(up.host, 'cuenta.r2.cloudflarestorage.com');
    assert.strictEqual(up.pathname, `/lurveta-files-staging/cuarentena/${clave}`);
    assert.deepStrictEqual([up.searchParams.get('partNumber'), up.searchParams.get('uploadId'), up.searchParams.get('X-Amz-Expires')], ['3', 'SUBIDA1', '120']);
    assert.ok(!/checksum/i.test(up.search), 'sin sumas de comprobación que R2 no admite en URLs firmadas');
    const down = new URL(await s.urlDescarga(clave, { nombre: 'Mi "juego" ñ/..\\v1.zip', ttl: 60 }));
    assert.strictEqual(down.pathname, `/lurveta-files-staging/archivos/${clave}`);
    const cd = down.searchParams.get('response-content-disposition');
    assert.strictEqual(cd, `attachment; filename="Mi _juego_ __.._v1.zip"; filename*=UTF-8''Mi%20_juego_%20%C3%B1_.._v1.zip`, 'sin comillas, barras ni rutas');
    assert.strictEqual(down.searchParams.get('response-content-type'), 'application/octet-stream', 'el navegador descarga, no interpreta');
    assert.strictEqual(down.searchParams.get('X-Amz-Expires'), '60');
    for (const u of [up, down]) assert.ok(!u.href.includes('secreto-de-prueba'), 'el secreto nunca viaja en la URL');
    const prod = A.crear({ ...env, NODE_ENV: 'production' });
    assert.ok((await prod.urlParte(clave, 'S', 1)).includes('/lurveta-files-quarantine/ws/'), 'en producción toda subida entra por cuarentena');
    assert.ok((await prod.urlDescarga(clave)).includes('/lurveta-files-production/ws/'));
    for (const mala of ['../x', '/x', 'a//b', 'A B', '', 'a/../b', null, 'x'.repeat(300)]) await assert.rejects(async () => s.urlDescarga(mala), /no válida/, String(mala));
    console.log('  ✓ URLs firmadas: entorno, bucket, caducidad y nombre de descarga seguros');

    // El doble de pruebas cumple el mismo contrato que el adaptador real
    const m = A.memoria();
    assert.deepStrictEqual(Object.keys(s).filter(k => typeof s[k] === 'function').sort(), Object.keys(m).filter(k => typeof m[k] === 'function' && !['_puede', 'subir'].includes(k)).sort());
    console.log('almacenamiento: OK');
})().catch(e => { console.error(e); process.exit(1); });

// Nombre de bucket pegado como URL completa (fallo real de producción, dic-2026): se usa el nombre del final
{
    const A2 = require('../modulos/almacenamiento');
    require('assert').strictEqual(A2.bucket('https://cuenta.r2.cloudflarestorage.com/lurveta-files-quarantine'), 'lurveta-files-quarantine');
    require('assert').strictEqual(A2.bucket(' lurveta-files-production '), 'lurveta-files-production');
    require('assert').strictEqual(A2.bucket('mal/nombre'), '');
    console.log('  ✓ el nombre del bucket se limpia si se pegó la URL completa');
}
