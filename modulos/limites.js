/**
 * Límites anti-abuso guardados en MongoDB (colección `limites`).
 *
 * Antes cada límite vivía en un Map en memoria: se reiniciaba con cada despliegue y,
 * si Railway corre varias copias del servidor, cada una llevaba su propia cuenta.
 * Aquí la cuenta es compartida y sobrevive reinicios. Ventanas fijas (balde por
 * ventana) con TTL: Mongo borra solo los baldes viejos.
 *
 * Si la base falla, se usa un respaldo en memoria para no bloquear a nadie por error.
 */
const mongoose = require('mongoose');

const col = () => mongoose.connection.collection('limites');
let indice = false;
function asegurarIndice() {
    if (indice) return; indice = true;
    col().createIndex({ expira: 1 }, { expireAfterSeconds: 0 }).catch(() => { indice = false; });
}

// Respaldo en memoria (solo si Mongo no responde)
const mem = new Map();
function memoria(id, n) {
    const v = (mem.get(id) || 0) + n; mem.set(id, v);
    if (mem.size > 50000) mem.clear();
    return v;
}

// `desfase` (ms) corre el inicio de las ventanas, p. ej. a la medianoche de Colombia; 0 = alineadas a la época UTC
const balde = (clave, ventanaMs, ahora = Date.now(), desfase = 0) => {
    const b = Math.floor((ahora - desfase) / ventanaMs);
    return { id: `${clave}|${ventanaMs}${desfase ? '+' + desfase : ''}|${b}`, expira: new Date((b + 2) * ventanaMs + desfase), reinicio: new Date((b + 1) * ventanaMs + desfase) };
};

/** Suma 1 al contador y devuelve el total de la ventana actual (o de la ventana del instante `en`). */
async function sumar(clave, ventanaMs, n = 1, desfase = 0, en = Date.now()) {
    const { id, expira } = balde(clave, ventanaMs, en, desfase);
    try {
        asegurarIndice();
        const r = await col().findOneAndUpdate({ _id: id }, { $inc: { n }, $setOnInsert: { expira } }, { upsert: true, returnDocument: 'after' });
        return (r && (r.value !== undefined ? r.value : r))?.n || n;
    } catch (_) { return memoria(id, n); }
}

/** Total de la ventana actual sin sumar. */
async function leer(clave, ventanaMs, desfase = 0) {
    const { id } = balde(clave, ventanaMs, Date.now(), desfase);
    try { return (await col().findOne({ _id: id }))?.n || 0; } catch (_) { return mem.get(id) || 0; }
}

/**
 * ¿Se permite una acción más? reglas = [[ventanaMs, máximo, desfase?], …]. Si todas tienen
 * cupo, la cuenta en todas y devuelve true; si alguna está llena, no cuenta nada. `en`: el instante con que se cuenta,
 * para poder devolverla después a esas mismas ventanas (devolver); sin él, ahora.
 */
async function permitir(clave, reglas, en) {
    // Primero se suma (cada $inc es atómico y devuelve su propio puesto) y, si alguna regla quedó por
    // encima del máximo, se deshace todo. Leer y luego sumar dejaba pasar a muchas peticiones simultáneas.
    const totales = await Promise.all(reglas.map(([v, , d]) => sumar(clave, v, 1, d, en)));
    if (totales.every((n, i) => n <= reglas[i][1])) return true;
    await Promise.all(reglas.map(([v, , d]) => sumar(clave, v, -1, d, en)));
    return false;
}
/** Devuelve una acción contada por permitir() (p. ej. si falló después). `en`: cuándo se contó, para devolverla a esa misma ventana. */
async function devolver(clave, reglas, en) { await Promise.all(reglas.map(([v, , d]) => sumar(clave, v, -1, d, en))); }
/** Estado de cada regla, sin contar: [{ max, usados, quedan, reinicio }]. */
async function consultar(clave, reglas) {
    return Promise.all(reglas.map(async ([v, max, d = 0]) => {
        const usados = Math.max(0, await leer(clave, v, d));
        return { max, usados, quedan: Math.max(0, max - usados), reinicio: balde(clave, v, Date.now(), d).reinicio };
    }));
}

/** Reserva un intento antes de hacerlo (p. ej. probar una contraseña): false si ya no quedan. Atómico. */
async function reservar(clave, ventanaMs, max) {
    if ((await sumar(clave, ventanaMs)) <= max) return true;
    await sumar(clave, ventanaMs, -1);
    return false;
}

/** ¿Ya se alcanzó el máximo? (para contar solo los fallos, p. ej. contraseñas) */
async function lleno(clave, ventanaMs, max) { return (await leer(clave, ventanaMs)) >= max; }

/** Borra el contador de la ventana actual (p. ej. tras acertar la contraseña). */
async function reiniciar(clave, ventanaMs) {
    const { id } = balde(clave, ventanaMs); mem.delete(id);
    try { await col().deleteOne({ _id: id }); } catch (_) {}
}

/** Almacén compartido para express-rate-limit (v7). */
class MongoStore {
    constructor(prefijo) { this.prefijo = prefijo; this.localKeys = false; }
    init(opciones) { this.windowMs = opciones.windowMs; }
    async increment(key) {
        const k = `${this.prefijo}:${key}`;
        return { totalHits: await sumar(k, this.windowMs), resetTime: balde(k, this.windowMs).reinicio };
    }
    async decrement(key) { await sumar(`${this.prefijo}:${key}`, this.windowMs, -1); }
    async resetKey(key) { try { await col().deleteOne({ _id: balde(`${this.prefijo}:${key}`, this.windowMs).id }); } catch (_) {} }
}

const MIN = 60000, HORA = 3600000, DIA = 864e5;
module.exports = { sumar, leer, permitir, devolver, consultar, balde, reservar, lleno, reiniciar, MongoStore, MIN, HORA, DIA };
