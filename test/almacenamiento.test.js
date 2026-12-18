// Adaptador de R2: firma SigV4 contra el ejemplo oficial de AWS, y que nada se active sin configuración completa.
'use strict';
const assert = require('assert');
const A = require('../modulos/almacenamiento');

// Ejemplo de la documentación de AWS («Authenticating Requests: Using Query Parameters»).
const u = A.prefirmar({ metodo: 'GET', host: 'examplebucket.s3.amazonaws.com', ruta: '/test.txt', region: 'us-east-1',
    accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', expira: 86400, ahora: new Date('2013-05-24T00:00:00Z') });
assert.ok(u.endsWith('X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404'), u);

assert.deepStrictEqual(A.estado({}), { configurado: false, faltan: A.VARIABLES, subidas: false });
assert.throws(() => A.crear({}), /faltan/);

const env = { R2_ACCOUNT_ID: 'cuenta', R2_ACCESS_KEY_ID: 'id', R2_SECRET_ACCESS_KEY: 'secreto-de-prueba', R2_ENDPOINT: 'https://cuenta.r2.cloudflarestorage.com',
    R2_BUCKET_PRODUCTION: 'prod', R2_BUCKET_QUARANTINE: 'cuarentena', R2_BUCKET_STAGING: 'staging' };
assert.strictEqual(A.estado(env).subidas, false, 'configurado no basta: las subidas se encienden aparte');
const s = A.crear(env);
assert.throws(() => s.urlSubida('u/1/a.zip'), /desactivadas/);
assert.ok(s.urlDescarga('u/1/a.zip').startsWith('https://cuenta.r2.cloudflarestorage.com/staging/u/1/a.zip?'), 'fuera de producción nunca el bucket real');
assert.ok(!s.urlDescarga('u/1/a.zip').includes('secreto-de-prueba'));
for (const mala of ['../x', '/x', 'a/../b', 'A B', '']) assert.throws(() => s.urlDescarga(mala), /no válida/, mala);

const on = A.crear({ ...env, STORAGE_UPLOADS_ENABLED: '1', NODE_ENV: 'production' });
assert.ok(on.urlSubida('u/1/a.zip').includes('/cuarentena/u/1/a.zip?'), 'toda subida entra por cuarentena');
assert.ok(on.urlDescarga('u/1/a.zip').includes('/prod/u/1/a.zip?'));
console.log('almacenamiento: OK');
