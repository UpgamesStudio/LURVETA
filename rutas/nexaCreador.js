/**
 * nexaCreador.js — Nexa 0.7: lo de los planes para quien publica (láminas 13 y 15).
 *
 *   GET /nexus/lurveta/dia                    el día, para decirlo a la hora que escogió        (Premium: resumen_dia)
 *   GET /nexus/lurveta/comparar?a=&b=         dos publicaciones en sus primeros días            (Premium: comparar)
 *   GET /nexus/lurveta/alerta?de=&que=        cuánto lleva ahora lo que vigila una alerta       (Avanzado: alertas)
 *   GET /nexus/lurveta/semana                 la semana pasada, de lunes a domingo              (Avanzado: informe)
 *
 * Solo lee, y solo lo de la cuenta que pregunta. Las alertas y las horas se guardan en el celular: aquí no queda nada. Cifras
 * reales siempre; nunca dice por qué subieron o bajaron. Pedir sus números hablando sigue gratis en rutas/nexaLurveta.js.
 */
'use strict';
const Limites = require('../modulos/limites');
const Stats = require('../modulos/statsItems');
const PlanApp = require('../modulos/nexus/planApp');
const Dueno = require('../modulos/dueno');

const DIA = 864e5, COL = 5 * 3600e3;
const n = v => Math.max(0, Math.round(Number(v) || 0));
const mil = v => n(v).toLocaleString('es-CO');
const plural = (c, uno, varios) => `${mil(c)} ${n(c) === 1 ? uno : varios}`;
const corta = (s, k) => { s = String(s ?? '').replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/https?:\/\/\S+|www\.\S+/gi, '').replace(/\s+/g, ' ').trim(); return s.length > k ? s.slice(0, k - 1) + '…' : s; };
const normal = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const esId = v => typeof v === 'string' && /^[a-f\d]{24}$/i.test(v);
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/**
 * La que nombró, entre las suyas: por id, por nombre completo o por las palabras que dijo. Devuelve { una } o { varias } si dos
 * se parecen igual: ahí se pregunta, no se adivina.
 */
function cual(todas, dicho) {
    if (esId(dicho)) return { una: todas.find(j => String(j._id) === dicho) || null };
    const q = normal(dicho); if (!q) return { una: null };
    if (/^(?:la )?(?:ultima|mas nueva|mas reciente)$/.test(q)) return { una: todas[0] || null };
    if (/^(?:la )?(?:anterior|penultima)$/.test(q)) return { una: todas[1] || null };
    const igual = todas.filter(j => normal(j.title) === q);
    if (igual.length === 1) return { una: igual[0] };
    const p = q.split(' ').filter(w => w.length > 2 || /^\d+$/.test(w));
    const puntos = todas.map(j => { const t = normal(j.title).split(' '); return p.filter(w => t.some(x => x === w || (w.length > 3 && x.startsWith(w)))).length; });
    const max = Math.max(0, ...puntos);
    if (!max || max < Math.ceil(p.length / 2)) return { una: null };
    const mejores = todas.filter((_, i) => puntos[i] === max);
    return mejores.length === 1 ? { una: mejores[0] } : { varias: mejores.slice(0, 3) };
}

/** El lunes de la semana pasada, en hora de Colombia. → [AAAA-MM-DD × 7] y las 7 de antes. */
function semanas(ahora = Date.now()) {
    const hoy = new Date(ahora - COL), cuanto = (hoy.getUTCDay() + 6) % 7, lunes = Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate()) - cuanto * DIA;
    // El domingo desde las 6 de la tarde ya cuenta la semana que se está acabando: es la hora del informe
    const cerrada = hoy.getUTCDay() === 0 && hoy.getUTCHours() >= 18, desde = cerrada ? lunes : lunes - 7 * DIA;
    const de = t => Array.from({ length: 7 }, (_, i) => new Date(t + i * DIA).toISOString().slice(0, 10));
    return { dias: de(desde), antes: de(desde - 7 * DIA), desde: new Date(desde + COL), hasta: new Date(desde + 7 * DIA + COL) };
}

function registrar(app, deps) {
    const { verificarToken, Juego, Usuario, Comentario, logger } = deps;
    const Permisos = PlanApp.permisos({ esDueno: u => Dueno.es(Usuario, u), cuenta: u => Usuario.findOne({ usuario: u }).select(PlanApp.CAMPOS).lean(), logger });
    const tope = async (req, res, next) => (await Limites.permitir(`nexa-lurveta:${req.usuario}`, [[Limites.MIN, 60]])) ? next() : res.status(429).json({ ok: false, error: 'Vas muy rápido. Espera un momento.' });
    const ruta = (camino, funcion, fn) => app.get(camino, verificarToken, tope, Permisos.con(funcion), async (req, res) => {
        try { await fn(req, res); }
        catch (e) { logger.error(`[nexa creador] ${camino}: ${e.message}`); res.status(500).json({ ok: false, error: 'No pude leerlo ahora. Inténtalo otra vez.' }); }
    });
    const suyas = u => Juego.find({ usuario: u }).sort({ createdAt: -1 }).limit(50).select('title status createdAt descargasEfectivas vistas likesCount').lean();
    const ficha = j => ({ id: String(j._id), titulo: corta(j.title, 80) });
    const noEsta = (res, todas, r, dicho) => r.varias
        ? res.status(409).json({ ok: false, code: 'CUAL', error: `Hay varias parecidas: ${r.varias.map(j => `«${corta(j.title, 60)}»`).join(', ')}. ¿Cuál?`, publicaciones: r.varias.map(ficha) })
        : res.status(404).json({ ok: false, code: 'NO_ENCONTRADA', error: `No encuentro «${corta(dicho, 60)}» entre tus publicaciones.`, publicaciones: todas.slice(0, 5).map(ficha) });

    /** Los comentarios de otros sin una respuesta suya después, en esas publicaciones y desde ese momento. */
    async function sinResponder(u, ids, desde, hasta) {
        if (!ids.length) return 0;
        const coms = await Comentario.find({ itemId: { $in: ids }, fecha: { $gte: desde } }).sort({ fecha: -1 }).limit(500).select('usuario itemId padre texto fecha').lean();
        const mios = coms.filter(c => c.usuario === u);
        return coms.filter(c => c.usuario !== u && (!hasta || c.fecha < hasta) && !mios.some(m => m.itemId === c.itemId && m.fecha > c.fecha
            && (String(m.padre || '') === String(c._id) || normal(m.texto).startsWith(normal(c.usuario))))).length;
    }
    const mejorDe = (items, todas, k) => {
        const t = new Map(todas.map(j => [String(j._id), j])), l = Object.entries(items).filter(([id, x]) => t.has(id) && x[k] > 0).sort((a, b) => b[1][k] - a[1][k])[0];
        return l ? { ...ficha(t.get(l[0])), cuantas: n(l[1][k]) } : null;
    };

    // ── 13-1 · Tu día ──
    ruta('/nexus/lurveta/dia', 'resumen_dia', async (req, res) => {
        const u = req.usuario, todas = await suyas(u);
        if (!todas.length) return res.json({ ok: true, ninguna: true, quieto: true, texto: 'Todavía no tienes publicaciones en Lurveta.' });
        const [dos, hoy] = await Promise.all([Stats.delAutor(u, 2), Stats.delAutor(u, 1)]);
        const inicio = new Date(Date.parse(Stats.dia()) + COL), ids = todas.map(j => String(j._id));
        const h = dos.serie[1], a = dos.serie[0], falta = await sinResponder(u, ids, inicio), visto = mejorDe(hoy.items, todas, 'v');
        const dif = n(h.d) - n(a.d), quieto = !n(h.d) && !n(h.v) && !falta;
        const partes = quieto ? ['Hoy estuvo quieto en Lurveta.'] : [`Hoy llevas ${plural(h.d, 'descarga', 'descargas')}${n(a.d) === n(h.d) ? ', igual que ayer' : `, ${mil(Math.abs(dif))} ${dif > 0 ? 'más' : 'menos'} que ayer`}.`,
            visto ? `Lo más visto fue «${visto.titulo}», con ${plural(visto.cuantas, 'vista', 'vistas')}.` : '', falta ? `Tienes ${plural(falta, 'comentario de hoy', 'comentarios de hoy')} sin responder.` : ''];
        res.json({ ok: true, quieto, hoy: { descargas: n(h.d), vistas: n(h.v) }, ayer: { descargas: n(a.d), vistas: n(a.v) }, masVisto: visto, sinResponder: falta, texto: partes.filter(Boolean).join(' ') });
    });

    // ── 13-2 · Una frente a otra, las dos en sus primeros días ──
    ruta('/nexus/lurveta/comparar', 'comparar', async (req, res) => {
        const u = req.usuario, todas = await suyas(u);
        if (todas.length < 2) return res.json({ ok: true, una: true, texto: todas.length ? 'Solo tienes una publicación, así que no hay otra con qué compararla.' : 'Todavía no tienes publicaciones en Lurveta.' });
        const da = corta(req.query.a, 120), db = corta(req.query.b, 120), ra = da ? cual(todas, da) : { una: todas[0] };
        if (!ra.una) return noEsta(res, todas, ra, da);
        const rb = db ? cual(todas, db) : { una: todas[todas.indexOf(ra.una) + 1] || todas.find(j => j !== ra.una) };
        if (!rb.una) return noEsta(res, todas, rb, db);
        if (ra.una === rb.una) return res.status(400).json({ ok: false, code: 'LA_MISMA', error: 'Esas dos son la misma. ¿Con cuál otra la comparo?' });
        const viva = j => Math.floor((Date.now() - new Date(j.createdAt)) / DIA) + 1, dias = Math.min(7, viva(ra.una), viva(rb.una));
        const mide = async j => {
            const id = String(j._id), t0 = +new Date(j.createdAt), ds = Array.from({ length: dias }, (_, i) => Stats.dia(t0 + i * DIA));
            const filas = await require('mongoose').connection.collection('stats_items').find({ autor: u, itemId: id, dia: { $in: ds } }).project({ d: 1, v: 1 }).toArray();
            const comentarios = await Comentario.countDocuments({ itemId: id, usuario: { $ne: u }, fecha: { $lt: new Date(t0 + dias * DIA) } });
            return { descargas: n(filas.reduce((s, x) => s + (x.d || 0), 0)), vistas: n(filas.reduce((s, x) => s + (x.v || 0), 0)), comentarios };
        };
        // Lo de cada día se guarda 400 días: de una más vieja ya no quedan sus primeros días, y se dice en vez de poner ceros
        const vieja = [ra.una, rb.una].find(j => viva(j) > 392);
        if (vieja) return res.json({ ok: true, vieja: true, texto: `De «${corta(vieja.title, 60)}» ya no guardo los primeros días. Pregúntame cómo va y te digo sus totales.` });
        const [a, b] = await Promise.all([mide(ra.una), mide(rb.una)]), ta = corta(ra.una.title, 60), tb = corta(rb.una.title, 60);
        const cuando = dias === 7 ? 'en su primera semana' : dias === 1 ? 'en su primer día' : `en sus primeros ${dias} días`, gana = a.descargas === b.descargas ? '' : a.descargas > b.descargas ? ta : tb;
        const titulo = gana ? `«${gana}» va mejor ${cuando}.` : `Van iguales en descargas ${cuando}.`;
        const linea = (x, t) => `«${t}»: ${plural(x.descargas, 'descarga', 'descargas')}, ${plural(x.vistas, 'vista', 'vistas')} y ${plural(x.comentarios, 'comentario', 'comentarios')}.`;
        res.json({ ok: true, dias, titulo, a: { ...ficha(ra.una), ...a }, b: { ...ficha(rb.una), ...b }, texto: `${titulo} ${linea(a, ta)} ${linea(b, tb)}` });
    });

    // ── 13-3 · Lo que vigila una alerta ──
    const QUE = { descargas: ['descarga', 'descargas'], vistas: ['vista', 'vistas'], favoritos: ['favorito', 'favoritos'], comentarios: ['comentario', 'comentarios'], seguidores: ['seguidor', 'seguidores'] };
    ruta('/nexus/lurveta/alerta', 'alertas', async (req, res) => {
        const u = req.usuario, que = Object.hasOwn(QUE, req.query.que) ? req.query.que : 'descargas', de = corta(req.query.de, 120);
        if (que === 'seguidores') { const c = n(await Usuario.countDocuments({ siguiendo: u })); return res.json({ ok: true, que, van: c, texto: `Tienes ${plural(c, ...QUE.seguidores)}.` }); }
        const todas = await suyas(u);
        if (!todas.length) return res.json({ ok: true, ninguna: true, texto: 'Todavía no tienes publicaciones en Lurveta.' });
        const r = de ? cual(todas, de) : { una: todas[0] };
        if (!r.una) return noEsta(res, todas, r, de);
        const j = r.una, van = que === 'descargas' ? n(j.descargasEfectivas) : que === 'vistas' ? n(j.vistas) : que === 'favoritos' ? n(j.likesCount) : await Comentario.countDocuments({ itemId: String(j._id), usuario: { $ne: u } });
        res.json({ ok: true, que, publicacion: ficha(j), van, texto: `«${corta(j.title, 60)}» lleva ${plural(van, ...QUE[que])}.` });
    });

    // ── 15-3 · Tu semana ──
    ruta('/nexus/lurveta/semana', 'informe', async (req, res) => {
        const u = req.usuario, todas = await suyas(u), s = semanas();
        if (!todas.length) return res.json({ ok: true, ninguna: true, texto: 'Todavía no tienes publicaciones en Lurveta.' });
        const cubre = Math.round((Date.parse(Stats.dia()) - Date.parse(s.antes[0])) / DIA) + 1, t = await Stats.delAutor(u, cubre), por = new Map(t.serie.map(x => [x.dia, x]));
        const dias = s.dias.map(d => ({ dia: d, nombre: DIAS[new Date(d).getUTCDay()], descargas: n(por.get(d)?.d), vistas: n(por.get(d)?.v) }));
        const suma = l => l.reduce((x, d) => x + n(por.get(d)?.d), 0), total = suma(s.dias), antes = suma(s.antes);
        const deLaSemana = {}; for (const [id, x] of Object.entries(t.items)) deLaSemana[id] = { d: s.dias.reduce((c, d) => c + n(x.serie[d]), 0) };
        const gusto = mejorDe(deLaSemana, todas, 'd'), falta = await sinResponder(u, todas.map(j => String(j._id)), s.desde, s.hasta);
        const max = Math.max(...dias.map(d => d.descargas)), mejores = dias.filter(d => d.descargas === max), mejor = max > 0 && mejores.length === 1 ? mejores[0] : null;
        const partes = total ? [mejor ? `Tu mejor día fue el ${mejor.nombre}, con ${plural(mejor.descargas, 'descarga', 'descargas')}.` : 'Fue una semana pareja.', `En la semana sumaste ${plural(total, 'descarga', 'descargas')}; la anterior fueron ${mil(antes)}.`,
            gusto ? `Lo que más descargaron fue «${gusto.titulo}», ${mil(gusto.cuantas)}.` : ''] : [`Esta semana no hubo descargas${antes ? `; la anterior fueron ${mil(antes)}` : ''}.`];
        if (falta) partes.push(`Te quedan ${plural(falta, 'comentario', 'comentarios')} de esa semana sin responder.`);
        res.json({ ok: true, dias, desde: s.dias[0], hasta: s.dias[6], mejor, total, antes, gusto, sinResponder: falta, texto: partes.filter(Boolean).join(' ') });
    });
}
module.exports = { registrar, cual, semanas };
