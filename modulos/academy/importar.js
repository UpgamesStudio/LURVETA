/**
 * Lurveta Academy · importación de contenido por JSON (+ archivos multimedia subidos aparte).
 *
 * Formato «lurveta-academy@1» (ver docs/academy.md y academy/importacion/ejemplo-python.json):
 *   { formato, curso: { slug, prueba?, ...datos del curso },
 *     modulos: [ { clave, ...datos del módulo, sesiones: [ { clave, ...datos de la sesión } ] } ] }
 *
 * - Escribe SOLO el borrador (b). Lo publicado no cambia hasta pulsar «Publicar versión».
 * - Idempotente: módulos y sesiones se identifican por `clave`; reimportar actualiza.
 * - modo «fusionar» (por defecto) deja lo que no viene; «reemplazar» marca como eliminado
 *   en el borrador lo que no viene (desaparece al publicar).
 * - Los archivos se referencian por su nombre (p. ej. "audio/m01s01.mp3"): se resuelven contra
 *   los subidos al curso y se guardan como media:<id>. Un nombre sin archivo es un error.
 * - `simular: true` valida todo y devuelve el informe sin escribir nada.
 */
'use strict';

const V = require('./validar');
const { conBorrador } = require('./borrador');

const FORMATO = 'lurveta-academy@1';

/** Rutas de archivos dentro de una sesión: [obj, campo] */
function referencias(l) {
    const r = [];
    if (l.narracion) r.push([l.narracion, 'audio'], [l.narracion, 'subtitulos']);
    if (l.animacion?.tipo === 'video') r.push([l.animacion, 'video']);
    for (const b of l.bloques || []) {
        if (b.tipo === 'imagen') r.push([b, 'media']);
        if (b.tipo === 'recursos') for (const it of b.items || []) r.push([it, 'media']);
    }
    return r.filter(([o, k]) => o[k]);
}

/** Cambia nombres por media:<id>. → lista de nombres que no existen. */
function resolverMedia(l, porNombre) {
    const faltan = [];
    for (const [o, k] of referencias(l)) {
        if (/^media:[a-f\d]{24}$/i.test(o[k])) continue;
        const m = porNombre.get(o[k]);
        if (m) o[k] = `media:${m._id}`; else faltan.push(o[k]);
    }
    return faltan;
}

async function mediaPorNombre(M, slug) {
    const filas = await M.Media.find({ cursoSlug: slug }).select('_id nombre nombreOriginal fecha').sort({ fecha: 1, _id: 1 }).lean();
    const mapa = new Map(filas.map(m => [m.nombre, m]));
    for (const m of filas) if (m.nombreOriginal) mapa.set(m.nombreOriginal, m);
    return mapa;
}
function crear({ M, logger = console }) {
    async function importar(paquete, { simular = false, modo = 'fusionar', por = '' } = {}) {
        const errores = [], avisos = [];
        const err = (ruta, mensajes) => [].concat(mensajes).forEach(m => errores.push({ ruta, mensaje: m }));
        if (!paquete || typeof paquete !== 'object') return { ok: false, errores: [{ ruta: '', mensaje: 'El paquete debe ser un objeto JSON' }] };
        if (paquete.formato && paquete.formato !== FORMATO) err('formato', `Formato no compatible (se espera ${FORMATO})`);
        const slug = String(paquete.curso?.slug || '').toLowerCase().trim();
        if (!V.slugValido(slug)) err('curso.slug', 'Obligatorio: minúsculas, números y guiones (p. ej. python-professional)');
        const vc = V.curso(paquete.curso || {});
        if (!vc.ok) err('curso', vc.errores);

        const mods = Array.isArray(paquete.modulos) ? paquete.modulos : [];
        if (mods.length > 200) err('modulos', 'Máximo 200 módulos por curso');
        const porNombre = slug ? await mediaPorNombre(M, slug) : new Map();
        const clavesMod = new Set(), clavesSes = new Set();
        const planM = [], planL = [];
        mods.forEach((m, i) => {
            const ruta = `modulos[${i}]`;
            const clave = String(m?.clave || '');
            if (!V.claveValida(clave)) err(`${ruta}.clave`, 'Obligatoria (p. ej. m01)');
            else if (clavesMod.has(clave)) err(`${ruta}.clave`, `Repetida: ${clave}`);
            clavesMod.add(clave);
            const vm = V.modulo({ orden: i + 1, ...m });
            if (!vm.ok) err(ruta, vm.errores);
            if (vm.datos.nivel && vc.datos.niveles.length && !vc.datos.niveles.some(n => n.id === vm.datos.nivel)) avisos.push({ ruta: `${ruta}.nivel`, mensaje: `Nivel «${vm.datos.nivel}» no está en curso.niveles` });
            planM.push({ clave, datos: vm.datos });
            (Array.isArray(m?.sesiones) ? m.sesiones : []).forEach((s, j) => {
                const rs = `${ruta}.sesiones[${j}]`;
                const cs = String(s?.clave || '');
                if (!V.claveValida(cs)) err(`${rs}.clave`, 'Obligatoria (p. ej. m01s01)');
                else if (clavesSes.has(cs)) err(`${rs}.clave`, `Repetida en el curso: ${cs}`);
                clavesSes.add(cs);
                const vl = V.leccion({ orden: j + 1, ...s });
                if (!vl.ok) err(rs, vl.errores);
                const faltan = resolverMedia(vl.datos, porNombre);
                if (faltan.length) err(rs, faltan.map(f => `Falta subir el archivo «${f}»`));
                planL.push({ clave: cs, moduloClave: clave, datos: vl.datos });
            });
        });
        const resumen = { curso: slug, modulos: planM.length, sesiones: planL.length, preguntas: planM.reduce((n, m) => n + (m.datos.evaluacion?.preguntas?.length || 0), 0) };
        if (errores.length || simular) return { ok: !errores.length, simulado: true, resumen, errores: errores.slice(0, 500), avisos };

        // Escritura (solo borrador)
        const ahora = new Date();
        let curso = await M.Curso.findOne({ slug });
        if (!curso) curso = await M.Curso.create({ slug, prueba: paquete.curso.prueba === true, b: vc.datos, creadoPor: por, actualizado: ahora });
        return conBorrador(M, slug, async lock => {
        curso = await M.Curso.findOne({ slug });
        { curso.b = vc.datos; if (typeof paquete.curso.prueba === 'boolean') curso.prueba = paquete.curso.prueba; curso.actualizado = ahora; curso.markModified('b'); await curso.save(); }
        let mc = 0, lc = 0;
        const disponibles = new Set((await M.Media.find({ cursoSlug: slug }).select('_id').lean()).map(m => 'media:' + m._id));
        for (const l of planL) for (const [o,k] of referencias(l.datos)) if (!disponibles.has(o[k])) throw Object.assign(new Error('Un archivo del borrador dejó de existir'), { status: 409 });
        for (const m of planM) { await lock.comprobar();
            const r = await M.Modulo.updateOne({ cursoId: curso._id, clave: m.clave }, { $set: { b: m.datos, eliminado: false, actualizado: ahora } }, { upsert: true });
            mc += r.upsertedCount ? 1 : 0;
        }
        for (const l of planL) { await lock.comprobar();
            const r = await M.Leccion.updateOne({ cursoId: curso._id, clave: l.clave }, { $set: { moduloClave: l.moduloClave, b: l.datos, eliminado: false, actualizado: ahora } }, { upsert: true });
            lc += r.upsertedCount ? 1 : 0;
        }
        if (modo === 'reemplazar') { await lock.comprobar();
            await M.Modulo.updateMany({ cursoId: curso._id, clave: { $nin: [...clavesMod] } }, { $set: { eliminado: true, actualizado: ahora } });
            await M.Leccion.updateMany({ cursoId: curso._id, clave: { $nin: [...clavesSes] } }, { $set: { eliminado: true, actualizado: ahora } });
        }
        logger.info?.(`[academy] importación de ${slug} por @${por}: ${planM.length} módulos (${mc} nuevos), ${planL.length} sesiones (${lc} nuevas)`);
        return { ok: true, simulado: false, resumen: { ...resumen, modulosNuevos: mc, sesionesNuevas: lc }, errores: [], avisos };
        });
    }
    return { importar };
}

module.exports = { crear, FORMATO, resolverMedia, referencias, mediaPorNombre };
