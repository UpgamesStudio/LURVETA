/**
 * nexaVarios.js — Nexa 0.7: las mismas rutinas en varios celulares de una cuenta (lámina 15-4). Avanzado: varios_equipos.
 *
 *   GET    /nexus/rutinas          → { version, bloque }        el bloque cifrado, o '' si no hay
 *   PUT    /nexus/rutinas          { version, bloque }          solo si nadie guardó antes (409 VIEJA: juntar y repetir)
 *   DELETE /nexus/rutinas          lo borra todo. Nunca pide plan: dejar de compartir siempre se puede
 *   GET    /nexus/rutinas/pareja   → lo que va del saludo entre los dos celulares
 *   POST   /nexus/rutinas/pareja   { paso: abre | llega | muestra | pasa | cierra, … }
 *
 * Aquí no se puede leer nada: el bloque va cifrado con una llave que nace en un celular y pasa al otro cerrada con un secreto que
 * acuerdan los dos (ECDH). Un número de seis cifras, que la persona compara, delata a quien se meta en medio, este servidor incluido:
 * por eso el primero se compromete antes de ver lo del otro, y aquí se exige ese orden. El saludo se borra solo a los diez minutos.
 * Nada de esto va a los registros.
 */
'use strict';
const mongoose = require('mongoose');
const Limites = require('../modulos/limites');
const PlanApp = require('../modulos/nexus/planApp');
const Dueno = require('../modulos/dueno');

const MAX = 90 * 1024;                // 64 KB cifrados, en base64
const RATO = 10 * 60e3, OLVIDO = 400 * 864e5;
const { Schema } = mongoose;
const modelo = (n, e) => mongoose.models[n] || mongoose.model(n, e);
const Bloque = modelo('NexaRutinas', new Schema({ _id: String, version: { type: Number, required: true }, bloque: { type: String, required: true, maxlength: MAX }, expira: { type: Date, index: { expireAfterSeconds: 0 } } }, { collection: 'nexa_rutinas', versionKey: false }));
const Pareja = modelo('NexaPareja', new Schema({ _id: String, compromiso: String, pubB: String, azarB: String, pubA: String, azarA: String, envuelta: String, expira: { type: Date, index: { expireAfterSeconds: 0 } } }, { collection: 'nexa_parejas', versionKey: false }));

const b64 = (v, bytes) => typeof v === 'string' && v.length <= MAX && /^[A-Za-z0-9+/]+={0,2}$/.test(v) && v.length % 4 === 0 && (Array.isArray(bytes) ? (n => n >= bytes[0] && n <= bytes[1])(Buffer.from(v, 'base64').length) : Buffer.from(v, 'base64').length === bytes);
/** Todo lo de esas cuentas: al cerrarlas o purgarlas. */
const olvidar = usuarios => Promise.all([Bloque, Pareja].map(m => m.deleteMany({ _id: { $in: [].concat(usuarios).map(String) } })));

function registrar(app, { verificarToken, Usuario, logger }) {
    const permisos = PlanApp.permisos({ esDueno: u => Dueno.es(Usuario, u), cuenta: u => Usuario.findOne({ usuario: u }).select(PlanApp.CAMPOS).lean(), logger });
    const tope = async (req, res, next) => (await Limites.permitir(`nexa-varios:${req.usuario}`, [[Limites.MIN, 120]])) ? next() : res.status(429).json({ ok: false, error: 'Vas muy rápido. Espera un momento.' });
    const mal = (res, error, code = 'DATOS') => res.status(400).json({ ok: false, code, error });
    const h = fn => async (req, res) => { try { await fn(req, res); } catch (e) { logger.error(`[nexa varios] ${e.message}`); res.status(500).json({ ok: false, error: 'No pude guardarlo ahora. Inténtalo otra vez.' }); } };
    const con = [verificarToken, tope, permisos.con('varios_equipos')], sinPlan = [verificarToken, tope, permisos.app()];

    app.get('/nexus/rutinas', ...con, h(async (req, res) => { const x = await Bloque.findById(req.usuario).lean(); res.set?.('Cache-Control', 'no-store'); res.json({ ok: true, version: x?.version || 0, bloque: x?.bloque || '' }); }));
    app.put('/nexus/rutinas', ...con, h(async (req, res) => {
        const { version, bloque } = req.body || {}, u = req.usuario; if (!Number.isInteger(version) || version < 0 || !b64(bloque, [29, 64 * 1024])) return mal(res, 'No pude guardar eso.');
        const nuevo = { version: version + 1, bloque, expira: new Date(Date.now() + OLVIDO) }; let ok;
        if (version === 0) { try { await Bloque.create({ _id: u, ...nuevo }); ok = true; } catch (e) { if (e.code !== 11000) throw e; ok = false; } }
        else ok = (await Bloque.updateOne({ _id: u, version }, { $set: nuevo })).matchedCount === 1;
        if (!ok) return res.status(409).json({ ok: false, code: 'VIEJA', error: 'Otro celular guardó antes.' });
        res.json({ ok: true, version: nuevo.version });
    }));
    app.delete('/nexus/rutinas', ...sinPlan, h(async (req, res) => { await olvidar(req.usuario); res.json({ ok: true }); }));

    const vive = u => ({ _id: u, expira: { $gt: new Date() } });
    app.get('/nexus/rutinas/pareja', ...con, h(async (req, res) => { const x = await Pareja.findOne(vive(req.usuario)).lean(); const { _id, expira, ...d } = x || {}; res.set?.('Cache-Control', 'no-store'); res.json({ ok: true, ...d }); }));
    app.post('/nexus/rutinas/pareja', ...con, h(async (req, res) => {
        const u = req.usuario, b = req.body || {}, hecho = r => r.matchedCount === 1 ? res.json({ ok: true }) : res.status(409).json({ ok: false, code: 'FUERA_DE_ORDEN', error: 'Ese paso ya no va. Empieza otra vez.' });
        switch (b.paso) {
            // El que tiene las rutinas: se compromete con lo suyo. Empezar otra vez borra lo anterior
            case 'abre': if (!b64(b.compromiso, 32)) return mal(res, 'Falta algo.'); await Pareja.replaceOne({ _id: u }, { compromiso: b.compromiso, expira: new Date(Date.now() + RATO) }, { upsert: true }); return res.json({ ok: true });
            // El nuevo muestra lo suyo, una sola vez
            case 'llega': if (!b64(b.pub, 65) || !b64(b.azar, 16)) return mal(res, 'Falta algo.'); return hecho(await Pareja.updateOne({ ...vive(u), pubB: { $exists: false } }, { $set: { pubB: b.pub, azarB: b.azar } }));
            // El primero muestra lo que había prometido, cuando ya no puede cambiarlo
            case 'muestra': if (!b64(b.pub, 65) || !b64(b.azar, 16)) return mal(res, 'Falta algo.'); return hecho(await Pareja.updateOne({ ...vive(u), pubB: { $exists: true }, pubA: { $exists: false } }, { $set: { pubA: b.pub, azarA: b.azar } }));
            case 'pasa': if (!b64(b.envuelta, 60)) return mal(res, 'Falta algo.'); return hecho(await Pareja.updateOne({ ...vive(u), pubA: { $exists: true }, envuelta: { $exists: false } }, { $set: { envuelta: b.envuelta } }));
            case 'cierra': await Pareja.deleteOne({ _id: u }); return res.json({ ok: true });
            default: return mal(res, 'Ese paso no existe.');
        }
    }));
}
module.exports = { registrar, olvidar, Bloque, Pareja, b64 };
