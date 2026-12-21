// Autoprueba del alojamiento (modulos/autopruebaAlmacenamiento.js) con el doble en memoria de R2 y un antivirus falso
'use strict';
const assert = require('assert');
const A = require('../modulos/almacenamiento');
const P = require('../modulos/autopruebaAlmacenamiento');

const env = { R2_ACCOUNT_ID: 'a', R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's', R2_ENDPOINT: 'https://r2.prueba/', R2_BUCKET_PRODUCTION: 'b-prod', R2_BUCKET_QUARANTINE: 'b-cuar', R2_BUCKET_STAGING: 'b-staging',
    STORAGE_UPLOAD_ENABLED: '1', STORAGE_DOWNLOAD_ENABLED: '1', STORAGE_GLOBAL_LIMIT_BYTES: '1000000000', STORAGE_SCAN_ENABLED: '1', STORAGE_SCAN_PROVIDER: 'clamav', CLAMAV_HOST: 'clamav.local' };
const leer = async s => { const t = []; for await (const d of s) t.push(Buffer.from(d)); return Buffer.concat(t).toString(); };
const av = (detecta = true) => ({ config: { activo: true }, version: async () => 'ClamAV prueba',
    escanear: async s => (detecta && (await leer(s)).includes('EICAR-STANDARD')) ? { resultado: 'infectado', firma: 'Eicar-Signature' } : { resultado: 'limpio' } });

(async () => {
    // 1. Todo funciona: cada paso en verde y no queda ningún objeto
    let m = A.memoria();
    let r = await P.ejecutar({ env, adaptador: m, analizador: av() });
    assert.strictEqual(r.ok, true, JSON.stringify(r.pasos));
    assert.ok(r.pasos.length >= 9, 'recorre todos los pasos');
    assert.strictEqual(m.objetos.cuarentena.size + m.objetos.definitivo.size + m.subidas.size, 0, 'borra lo que creó');
    console.log('  ✓ la autoprueba recorre subida, cierre, antivirus, copia, descarga y borrado, y no deja objetos');

    // 2. Un antivirus que no detecta EICAR es un fallo (no bloquearía nada)
    m = A.memoria();
    r = await P.ejecutar({ env, adaptador: m, analizador: av(false) });
    assert.strictEqual(r.ok, false);
    assert.ok(r.pasos.find(p => /EICAR/.test(p.nombre) && !p.ok), 'marca el paso de EICAR como fallido');
    assert.strictEqual(m.objetos.cuarentena.size + m.objetos.definitivo.size, 0);
    console.log('  ✓ si el antivirus no detecta la firma de prueba, la autoprueba falla');

    // 3. Si el almacenamiento falla a mitad, se aborta la subida y no queda nada
    m = A.memoria(); m.fallar.cerrar = 'una';
    r = await P.ejecutar({ env, adaptador: m, analizador: av() });
    assert.strictEqual(r.ok, false);
    assert.strictEqual(m.subidas.size + m.objetos.cuarentena.size, 0, 'aborta la subida abierta');
    console.log('  ✓ un fallo del almacenamiento a mitad se informa y no deja subidas abiertas');

    // 4. Sin configuración no intenta nada
    r = await P.ejecutar({ env: {}, analizador: av() });
    assert.strictEqual(r.ok, false); assert.strictEqual(r.pasos[0].nombre, 'configuración');
    console.log('  ✓ sin R2 configurado responde con el motivo');
    console.log('autoprueba del almacenamiento: OK');
})().catch(e => { console.error(e); process.exit(1); });
