/**
 * nexus/cuentaNexa.js — Todo lo que Nexa guarda de una cuenta, en un solo sitio: para borrarlo entero y para que la siga si cambia
 * de nombre. Cada función de Nexa guarda lo suyo aparte; lo que se quede por fuera de esta lista sobrevive a «borra lo que sabes de mí».
 *
 * Va por nombre de colección y no por modelo: la casa y las creaciones apagadas no deben crear nada al cargarse, y si se apagan
 * después de usarse también hay que poder borrar lo que dejaron. Borrar en una colección que no existe no la crea.
 */
'use strict';
const mongoose = require('mongoose');

const POR_USUARIO = ['casa_encargos', 'casa_archivos', 'casa_equipos', 'nexa_creaciones', 'nexa_reportes'];
const POR_ID = ['nexa_rutinas', 'casa_interruptor', 'casa_turnos'];
const col = n => mongoose.connection.collection(n);

/** Los números del mes (cuántos encargos y creaciones lleva): los de este mes y los tres de antes. */
function delMes(usuario, ahora = new Date()) {
    const meses = [0, 1, 2, 3].map(k => new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - k, 1)).toISOString().slice(0, 7));
    return meses.flatMap(m => [['casa_cuentas', `m:${m}:${usuario}`], ['nexa_creaciones_mes', `${usuario}|${m}`]]);
}

/**
 * Borra lo de esas cuentas. Los números del mes y «Tu uso de Nexa» se quedan, para que borrar no devuelva el cupo; al cerrar la cuenta (`cierre`)
 * se van también, junto con las conversaciones, los gustos y «Contesto por ti».
 */
async function borrar(usuarios, { cierre = false } = {}) {
    const l = [].concat(usuarios).filter(Boolean).map(String);
    if (!l.length) return;
    await Promise.all([
        ...POR_USUARIO.map(n => col(n).deleteMany({ usuario: { $in: l } })),
        ...[...POR_ID, 'nexa_parejas'].map(n => col(n).deleteMany({ _id: { $in: l } })),
        ...(cierre ? [col('nexus_memoria').deleteMany({ _id: { $in: l } }), col('nexa_bolsa').deleteMany({ _id: { $in: l } }), col('nexa_ausencias').deleteMany({ usuario: { $in: l } }), col('nexa_avisos_pendientes').deleteMany({ usuario: { $in: l } }),
            ...['casa_cuentas', 'nexa_creaciones_mes'].map(n => col(n).deleteMany({ _id: { $in: l.flatMap(u => delMes(u)).filter(x => x[0] === n).map(x => x[1]) } }))] : []),
    ]);
}

/** El cambio de nombre, dentro de su misma transacción (rutas/perfil.js). Lo que va por modelo con `usuario` ya lo pasó esa cascada. */
async function renombrar(viejo, nuevo, session) {
    const o = { session };
    for (const n of POR_USUARIO) await col(n).updateMany({ usuario: viejo }, { $set: { usuario: nuevo } }, o);
    // Aquí el nombre es el _id, que no se puede cambiar: se copia con el nuevo y se quita el viejo
    const porId = [...['nexus_memoria', 'nexa_bolsa', ...POR_ID].map(n => [n, viejo, nuevo]), ...delMes(viejo).map(([n, id], k) => [n, id, delMes(nuevo)[k][1]])];
    for (const [n, de, a] of porId) {
        const d = await col(n).findOne({ _id: de }, o);
        if (!d) continue;
        await col(n).replaceOne({ _id: a }, { ...d, _id: a }, { ...o, upsert: true });
        await col(n).deleteOne({ _id: de }, o);
    }
    await col('nexa_parejas').deleteMany({ _id: viejo }, o);   // un saludo a medias entre dos celulares: se empieza otra vez
    // La compra viva es única por cuenta: si se queda con el nombre viejo, con un PSE en revisión se podría pagar dos veces
    await col('compras_ventana').updateMany({ viva: viejo }, { $set: { viva: nuevo } }, o);
}

module.exports = { borrar, renombrar, delMes };
