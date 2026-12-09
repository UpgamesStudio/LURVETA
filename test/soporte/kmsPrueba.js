/**
 * Proveedor KMS SOLO PARA PRUEBAS (modulos/shield/kms.js). Envuelve con AES-256-GCM y una KEK aleatoria
 * que solo existe en la memoria de este proceso: lo envuelto no sobrevive al proceso ni sirve de nada fuera.
 * Imposible en producción por diseño: no está en modulos/, ninguna variable de entorno lo selecciona,
 * declara soloPruebas (kms.js lo rechaza en producción) y se niega a cargarse con NODE_ENV=production.
 */
'use strict';
if (process.env.NODE_ENV === 'production') throw new Error('kmsPrueba: proveedor de pruebas cargado en producción');
const crypto = require('crypto');

function crear(nombre = 'prueba') {
    const kek = crypto.randomBytes(32);
    const aad = c => Buffer.from(JSON.stringify([c.app, c.kid, c.entorno]));
    return {
        nombre, soloPruebas: true, llamadas: { wrap: 0, unwrap: 0 },
        async wrapKey(dek, c) {
            this.llamadas.wrap++;
            const n = crypto.randomBytes(12), x = crypto.createCipheriv('aes-256-gcm', kek, n, { authTagLength: 16 });
            x.setAAD(aad(c));
            const ct = Buffer.concat([x.update(dek), x.final()]);
            return [n, ct, x.getAuthTag()].map(b => b.toString('base64url')).join('.');
        },
        async unwrapKey(blob, c) {
            this.llamadas.unwrap++;
            const [n, ct, tag] = blob.split('.').map(s => Buffer.from(s, 'base64url'));
            const d = crypto.createDecipheriv('aes-256-gcm', kek, n, { authTagLength: 16 });
            d.setAAD(aad(c)); d.setAuthTag(tag);
            return Buffer.concat([d.update(ct), d.final()]);
        },
    };
}
module.exports = { crear };
