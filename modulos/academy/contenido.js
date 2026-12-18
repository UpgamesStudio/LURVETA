/**
 * Lurveta Academy · lectura del contenido publicado, publicación de versiones y
 * preparación de una sesión para el estudiante (sin respuestas, con URLs firmadas).
 */
'use strict';

const V = require('./validar');
const crypto = require('node:crypto');
const { referencias } = require('./importar');
const { conBorrador } = require('./borrador');

function crear({ M, media, logger = console }) {
    // Caché del árbol publicado por curso y versión (se invalida sola al publicar: cambia la versión)
    const cache = new Map();

    async function publicado(curso) {
        const k = `${curso._id}:${curso.version}`;
        const c = cache.get(k);
        if (c) return c;
        let mods, lecs;
        if (curso.publicacionId) {
            const filas = await M.Publicacion.find({ cursoId: curso._id, publicacionId: curso.publicacionId }).select('tipo clave moduloClave p').lean();
            mods = filas.filter(x => x.tipo === 'modulo');
            lecs = filas.filter(x => x.tipo === 'leccion');
            if (!mods.length || !lecs.length) throw new Error('Generación publicada incompleta');
        } else {
            [mods, lecs] = await Promise.all([
                M.Modulo.find({ cursoId: curso._id, p: { $ne: null } }).select('clave p').lean(),
                M.Leccion.find({ cursoId: curso._id, p: { $ne: null } }).select('clave moduloClave p').lean(),
            ]);
        }
        const modulos = mods.sort((a, b) => (a.p.orden - b.p.orden) || a.clave.localeCompare(b.clave));
        const ordenMod = new Map(modulos.map((m, i) => [m.clave, i]));
        const lecciones = lecs.filter(l => ordenMod.has(l.moduloClave))
            .sort((a, b) => (ordenMod.get(a.moduloClave) - ordenMod.get(b.moduloClave)) || (a.p.orden - b.p.orden) || a.clave.localeCompare(b.clave));
        const arbol = { modulos, lecciones, porClave: new Map(lecciones.map((l, i) => [l.clave, { l, i }])), modPorClave: new Map(modulos.map(m => [m.clave, m])) };
        for (const key of cache.keys()) if (key.startsWith(`${curso._id}:`)) cache.delete(key);
        cache.set(k, arbol);
        if (cache.size > 200) cache.delete(cache.keys().next().value);
        return arbol;
    }

    /** Publica el borrador completo como nueva versión. → { version, modulos, sesiones } o lanza con errores[]. */
    async function publicar(cursoId, por) {
        const c = await M.Curso.findById(cursoId).select('slug').lean();
        if (!c) throw Object.assign(new Error('Curso no encontrado'), { status: 404 });
        return conBorrador(M, c.slug, lock => publicarBloqueado(cursoId, por, lock));
    }
    async function publicarBloqueado(cursoId, por, lock) {
        const inicio = new Date();
        const curso = await M.Curso.findById(cursoId);
        if (!curso) throw Object.assign(new Error('Curso no encontrado'), { status: 404 });
        const [mods, lecs, med] = await Promise.all([
            M.Modulo.find({ cursoId }).lean(), M.Leccion.find({ cursoId }).lean(), M.Media.find({ cursoSlug: curso.slug }).select('_id').lean(),
        ]);
        const ids = new Set(med.map(m => String(m._id)));
        const errores = [];
        const vc = V.curso(curso.b || {}); if (!vc.ok) errores.push(...vc.errores.map(e => `curso: ${e}`));
        const vivos = mods.filter(m => !m.eliminado), clavesVivas = new Set(vivos.map(m => m.clave));
        if (!vivos.length) errores.push('El curso necesita al menos un módulo');
        for (const m of vivos) { const r = V.modulo(m.b || {}); if (!r.ok) errores.push(...r.errores.map(e => `${m.clave}: ${e}`)); }
        const lecVivas = lecs.filter(l => !l.eliminado && clavesVivas.has(l.moduloClave));
        if (!lecVivas.length) errores.push('El curso necesita al menos una sesión');
        for (const l of lecVivas) {
            const r = V.leccion(l.b || {}); if (!r.ok) errores.push(...r.errores.map(e => `${l.clave}: ${e}`));
            for (const [o, k] of referencias(l.b || {})) {
                const m = /^media:([a-f\d]{24})$/i.exec(o[k]);
                if (!m || !ids.has(m[1].toLowerCase())) errores.push(`${l.clave}: archivo «${o[k]}» no está subido`);
            }
        }
        if (errores.length) throw Object.assign(new Error('El borrador tiene errores'), { status: 422, errores: errores.slice(0, 200) });
        // Se escribe primero una generación nueva, sin modificar la versión visible.
        // La única operación que la publica es el CAS del documento del curso.
        // Fijar intentos previos que aún se pueden recuperar con la versión activa.
        if (curso.version > 0 && curso.p) {
            const anterior = await publicado(curso);
            for (const m of anterior.modulos) if (m.p.evaluacion?.preguntas?.length) {
                await M.Intento.updateMany({ cursoId, moduloClave: m.clave, version: curso.version, estado: { $in: ['abierto','revision'] }, evaluacionSnapshot: null }, { $set: { evaluacionSnapshot: m.p.evaluacion } });
            }
        }
        const publicacionId = crypto.randomUUID();
        const filas = [
            ...vivos.map(m => ({ cursoId, publicacionId, gestionada: true, version: curso.version + 1, tipo: 'modulo', clave: m.clave, p: V.modulo(m.b).datos })),
            ...lecVivas.map(l => ({ cursoId, publicacionId, gestionada: true, version: curso.version + 1, tipo: 'leccion', clave: l.clave, moduloClave: l.moduloClave, p: V.leccion(l.b).datos }))
        ];
        try { await M.Publicacion.insertMany(filas, { ordered: true }); }
        catch (e) { await M.Publicacion.deleteMany({ cursoId, publicacionId }).catch(() => {}); throw e; }
        await lock.comprobar();
        const r = await M.Curso.findOneAndUpdate(
            { _id: cursoId, version: curso.version, actualizado: curso.actualizado, borradorLock: lock.id, borradorLockHasta: { $gt: new Date() } },
            { $set: { p: vc.datos, publicacionId, estado: 'publicado', publicadoEn: inicio }, $max: { actualizado: inicio }, $inc: { version: 1 }, $addToSet: { generacionesConfirmadas: { $each: [curso.publicacionId, publicacionId].filter(Boolean) } } },
            { returnDocument: 'after' }).lean();
        if (!r) {
            // CAS rechazado: esta generación nunca pudo ser visible.
            await M.Publicacion.deleteMany({ cursoId, publicacionId }).catch(e => logger.warn?.('[academy] generación no publicada: ' + e.message));
            throw Object.assign(new Error('El curso cambió durante la publicación. Revisa el borrador y vuelve a publicar.'), { status: 409 });
        }
        logger.info?.(`[academy] @${por} publicó «${r.slug}» v${r.version}: ${vivos.length} módulos, ${lecVivas.length} sesiones`);
        return { version: r.version, modulos: vivos.length, sesiones: lecVivas.length };
    }

    /** Sesión lista para el navegador: sin respuestas y con archivos como URLs firmadas que caducan. */
    function paraEstudiante(l, { usuario, api, vinculo = '' }) {
        const p = JSON.parse(JSON.stringify(l.p));
        const firmar = ref => {
            const m = /^media:([a-f\d]{24})$/i.exec(ref || '');
            return m ? `${api}/academy/media/${m[1]}?t=${encodeURIComponent(media.token(m[1], usuario, vinculo))}` : '';
        };
        if (p.narracion) { p.narracion.audio = firmar(p.narracion.audio); p.narracion.subtitulos = firmar(p.narracion.subtitulos); }
        if (p.animacion?.tipo === 'video') p.animacion.video = firmar(p.animacion.video);
        p.bloques = (p.bloques || []).map(b => {
            if (b.tipo === 'pregunta') { const { respuesta, explicacion, tolerancia, ...resto } = b; return resto; }
            if (b.tipo === 'imagen') return { ...b, media: firmar(b.media) };
            if (b.tipo === 'recursos') return { ...b, items: b.items.map(it => ({ titulo: it.titulo, url: it.media ? firmar(it.media) : it.url })) };
            return b;
        });
        return { clave: l.clave, moduloClave: l.moduloClave, ...p };
    }

    // Retención conservadora: versiones publicadas y generaciones históricas sin
    // manifiesto nunca se borran automáticamente. Solo staging abandonado >48 h.
    let limpiando = false;
    async function limpiarAbandonadas() {
        if (limpiando) return 0;
        limpiando = true; let n = 0;
        try {
            const corte = new Date(Date.now() - 48 * 3600e3);
            const filas = await M.Publicacion.aggregate([{ $match: { gestionada: true, fecha: { $lt: corte } } },
                { $group: { _id: { cursoId: '$cursoId', publicacionId: '$publicacionId' } } },
                { $lookup: { from: M.Curso.collection.name, localField: '_id.cursoId', foreignField: '_id', as: 'curso' } },
                { $unwind: '$curso' },
                { $match: { $expr: { $and: [
                    { $ne: ['$_id.publicacionId', '$curso.publicacionId'] },
                    { $not: [{ $in: ['$_id.publicacionId', { $ifNull: ['$curso.generacionesConfirmadas', []] }] }] }
                ] } } }, { $limit: 100 }]);
            for (const f of filas) {
                const c = await M.Curso.findById(f._id.cursoId).lean();
                if (!c || c.publicacionId === f._id.publicacionId || (c.generacionesConfirmadas || []).includes(f._id.publicacionId)) continue;
                try { await conBorrador(M, c.slug, async lock => {
                    const actual = await M.Curso.findById(c._id).lean();
                    if (!actual || actual.publicacionId === f._id.publicacionId || (actual.generacionesConfirmadas || []).includes(f._id.publicacionId)) return;
                    await lock.comprobar();
                    const r = await M.Publicacion.deleteMany({ cursoId: c._id, publicacionId: f._id.publicacionId, gestionada: true, fecha: { $lt: corte } });
                    n += r.deletedCount || 0;
                }); } catch (e) { logger.warn?.('[academy] limpieza omitida: ' + e.message); }
            }
            return n;
        } finally { limpiando = false; }
    }
    return { publicado, publicar, paraEstudiante, limpiarAbandonadas, limpiarCache: () => cache.clear() };
}

module.exports = { crear };
