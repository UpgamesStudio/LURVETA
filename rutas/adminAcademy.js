/**
 * Lurveta Academy · panel administrativo (/admin/academy/*).
 *
 * Permiso «academy» (rutas/adminPanel.js). Las compras y reembolsos además piden «finanzas»
 * (lo resuelve permisoRequerido). Todo lo que se edita es BORRADOR: los estudiantes solo ven
 * lo publicado, y publicar valida el curso completo antes de crear la nueva versión.
 */
'use strict';

const express = require('express');
const mongoose = require('mongoose');
const M = require('../modulos/academy/modelos');
const V = require('../modulos/academy/validar');
const A = require('../modulos/academy/acceso');
const { FORMATO } = require('../modulos/academy/importar');
const { conBorrador } = require('../modulos/academy/borrador');
const PE = require('../modulos/academy/progresoEvaluacion');

const esId = s => mongoose.isValidObjectId(String(s || ''));

function registrar(app, deps) {
    const { verificarAdmin, Usuario, LiveTx, logger, academy } = deps;
    const { compras, contenido, media } = academy;
    const importador = require('../modulos/academy/importar').crear({ M, logger });
    const ok = (res, d) => res.json({ success: true, ...d });
    const err = (res, code, error, extra) => res.status(code).json({ success: false, error, ...extra });
    const fallo = (res, e, donde) => { if (e.status) return err(res, e.status, e.message, e.errores ? { errores: e.errores } : undefined); logger.error(`[admin/academy] ${donde}: ${e.message}`); err(res, 500, 'Error del servidor'); };
    const quien = req => req.admin?.usuario || 'admin';
    const json8 = express.json({ limit: '8mb' });

    async function cursoPorSlug(slug) { return V.slugValido(slug) ? M.Curso.findOne({ slug }) : null; }

    // ── Resumen y estadísticas ──────────────────────────────────────────
    app.get('/admin/academy/resumen', verificarAdmin, async (req, res) => {
        try {
            const hace30 = new Date(Date.now() - 30 * 864e5);
            const [cursos, adq, ingresos, estudiantes, activos30, certs, entregas, incid, premiumAcademy] = await Promise.all([
                M.Curso.find().select('slug estado prueba version publicadoEn actualizado b.titulo b.lenguajeNombre p.titulo').sort({ orden: 1 }).lean(),
                M.Adquisicion.aggregate([{ $group: { _id: { curso: '$cursoSlug', estado: '$estado', origen: '$origen' }, n: { $sum: 1 } } }]),
                LiveTx.aggregate([{ $match: { tipo: 'curso', estado: { $ne: 'revertida' } } }, { $group: { _id: '$planId', uc: { $sum: '$monedas' }, n: { $sum: 1 } } }]),
                M.Progreso.aggregate([{ $group: { _id: '$cursoId', n: { $sum: 1 } } }]),
                M.Progreso.countDocuments({ actualizado: { $gte: hace30 } }),
                M.Certificado.aggregate([{ $match: { revocado: false } }, { $group: { _id: '$cursoSlug', n: { $sum: 1 } } }]),
                M.Entrega.countDocuments({ estado: 'pendiente' }),
                M.Incidencia.countDocuments({ estado: 'abierta' }),
                Usuario.countDocuments({ academyHasta: { $gt: new Date() } }),
            ]);
            ok(res, { cursos, adquisiciones: adq, ingresos, estudiantes, activos30, certificados: certs, entregasPendientes: entregas, incidenciasAbiertas: incid, premiumAcademy, precioUC: A.PRECIO_UC, modoPrueba: A.modoPrueba(), formato: FORMATO, almacen: media.almacen });
        } catch (e) { fallo(res, e, 'resumen'); }
    });

    app.get('/admin/academy/cursos/:slug/estadisticas', verificarAdmin, async (req, res) => {
        try {
            const curso = await cursoPorSlug(req.params.slug); if (!curso) return err(res, 404, 'Curso no encontrado');
            const progs = await M.Progreso.find({ cursoId: curso._id }).select('lecciones evaluaciones').lean();
            const { lecciones: lecs, modulos: mods } = await contenido.publicado(curso);
            const porSesion = lecs.map(l => ({ clave: l.clave, titulo: l.p.titulo, abiertas: progs.filter(p => p.lecciones?.[l.clave]?.abiertaEn).length, completadas: progs.filter(p => p.lecciones?.[l.clave]?.completadaEn).length }));
            const porModulo = mods.sort((a, b) => a.p.orden - b.p.orden).map(m => {
                const ev = progs.map(p => p.evaluaciones?.[m.clave]).filter(Boolean);
                return { clave: m.clave, titulo: m.p.titulo, intentaron: ev.length, aprobaron: ev.filter(e => e.aprobado).length, media: ev.length ? Math.round(ev.reduce((s, e) => s + (e.mejor || 0), 0) / ev.length) : null };
            });
            ok(res, { estudiantes: progs.length, porSesion, porModulo });
        } catch (e) { fallo(res, e, 'estadisticas'); }
    });

    // ── Academy Analytics + Nexa Analytics (datos reales; solo lectura) ─
    const { PLANES } = require('./tienda');
    const analitica = require('../modulos/academy/analitica').crear({ M, Usuario, LiveTx, contenido, planesAcademy: PLANES.filter(p => p.academy) });
    app.get('/admin/academy/analitica', verificarAdmin, async (req, res) => {
        try {
            const q = req.query || {};
            if (!V.slugValido(q.curso)) return err(res, 400, 'Elige un curso');
            // Las fechas del filtro son días en la zona del administrador (tz = Date#getTimezoneOffset; por defecto Colombia)
            const tz = Number.isInteger(parseInt(q.tz, 10)) && Math.abs(parseInt(q.tz, 10)) <= 840 ? parseInt(q.tz, 10) : 300;
            const fecha = (v, fin) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v || ''))) return null; const d = new Date(Date.parse(`${v}T${fin ? '23:59:59.999' : '00:00:00.000'}Z`) + tz * 60000); return Number.isNaN(d.getTime()) ? null : d; };
            const desde = fecha(q.desde), hasta = fecha(q.hasta, true);
            if (desde && hasta && desde > hasta) return err(res, 400, 'La fecha inicial es posterior a la final');
            const clave = v => (V.claveValida(v) ? String(v) : null);
            const r = await analitica.calcular({ slug: q.curso, modulo: clave(q.modulo), leccion: clave(q.leccion), desde, hasta });
            if (!r) return err(res, 404, 'Curso no encontrado o sin versión publicada');
            ok(res, r);
        } catch (e) { fallo(res, e, 'analitica'); }
    });

    // ── Cursos ──────────────────────────────────────────────────────────
    app.post('/admin/academy/cursos', verificarAdmin, async (req, res) => {
        try {
            const slug = String(req.body?.slug || '').toLowerCase().trim();
            if (!V.slugValido(slug)) return err(res, 400, 'Identificador no válido: minúsculas, números y guiones');
            const v = V.curso(req.body || {});
            if (!v.ok) return err(res, 400, 'Hay campos por corregir', { errores: v.errores });
            if (await M.Curso.exists({ slug })) return err(res, 409, 'Ya existe un curso con ese identificador');
            const c = await M.Curso.create({ slug, prueba: req.body?.prueba === true, b: v.datos, creadoPor: quien(req), orden: await M.Curso.countDocuments() });
            ok(res, { curso: { slug: c.slug, estado: c.estado } });
        } catch (e) { fallo(res, e, 'crear curso'); }
    });

    // Árbol completo del borrador (con respuestas: solo el equipo lo ve)
    app.get('/admin/academy/cursos/:slug', verificarAdmin, async (req, res) => {
        try {
            const curso = await M.Curso.findOne({ slug: String(req.params.slug) }).lean(); if (!curso) return err(res, 404, 'Curso no encontrado');
            const [mods, lecs, med] = await Promise.all([
                M.Modulo.find({ cursoId: curso._id }).lean(), M.Leccion.find({ cursoId: curso._id }).select('clave moduloClave eliminado b.titulo b.orden b.duracionMin b.gratis b.narracion b.animacion.tipo p.titulo actualizado').lean(),
                M.Media.find({ cursoSlug: curso.slug }).select('nombre tipo mime tamano fecha').sort({ nombre: 1 }).lean(),
            ]);
            if (curso.publicacionId) {
                const arbol = await contenido.publicado(curso);
                for (const m of mods) m.p = arbol.modPorClave.get(m.clave)?.p || null;
                for (const l of lecs) { const anterior = arbol.porClave.get(l.clave)?.l?.p; l.p = anterior ? { titulo: anterior.titulo } : null; }
            }
            const pendientes = mods.some(m => m.actualizado > (curso.publicadoEn || 0)) || lecs.some(l => l.actualizado > (curso.publicadoEn || 0)) || (curso.actualizado > (curso.publicadoEn || 0));
            ok(res, { curso, modulos: mods.sort((a, b) => (a.b.orden || 0) - (b.b.orden || 0)), sesiones: lecs.sort((a, b) => (a.b.orden || 0) - (b.b.orden || 0)), media: med, cambiosSinPublicar: pendientes, lenguajes: V.LENGUAJES });
        } catch (e) { fallo(res, e, 'curso'); }
    });

    app.put('/admin/academy/cursos/:slug', verificarAdmin, async (req, res) => {
        try {
            const curso = await cursoPorSlug(req.params.slug); if (!curso) return err(res, 404, 'Curso no encontrado');
            const v = V.curso(req.body?.datos || {});
            if (!v.ok) return err(res, 400, 'Hay campos por corregir', { errores: v.errores });
            curso.b = v.datos; curso.markModified('b');
            if (typeof req.body?.prueba === 'boolean') curso.prueba = req.body.prueba;
            if (Number.isFinite(Number(req.body?.orden))) curso.orden = Number(req.body.orden);
            curso.actualizado = new Date();
            await conBorrador(M, curso.slug, async lock => {
                await lock.comprobar();
                const cambios = { b: v.datos, actualizado: new Date() };
                if (typeof req.body?.prueba === 'boolean') cambios.prueba = req.body.prueba;
                if (Number.isFinite(Number(req.body?.orden))) cambios.orden = Number(req.body.orden);
                const result = await M.Curso.updateOne({ _id: curso._id, borradorLock: lock.id, borradorLockHasta: { $gt: new Date() } }, { $set: cambios });
                if (!result.matchedCount) throw Object.assign(new Error('Se perdió el bloqueo del borrador'), { status: 409 });
            });
            ok(res, { guardado: true });
        } catch (e) { fallo(res, e, 'editar curso'); }
    });

    app.post('/admin/academy/cursos/:slug/publicar', verificarAdmin, async (req, res) => {
        try {
            const curso = await cursoPorSlug(req.params.slug); if (!curso) return err(res, 404, 'Curso no encontrado');
            const r = await contenido.publicar(curso._id, quien(req));
            ok(res, r);
        } catch (e) { fallo(res, e, 'publicar'); }
    });

    app.post('/admin/academy/cursos/:slug/estado', verificarAdmin, async (req, res) => {
        try {
            const estado = req.body?.estado;
            if (!['borrador', 'archivado'].includes(estado) && !(estado === 'publicado')) return err(res, 400, 'Estado no válido');
            const curso = await cursoPorSlug(req.params.slug); if (!curso) return err(res, 404, 'Curso no encontrado');
            if (estado === 'publicado' && !curso.p) return err(res, 409, 'Publica una versión primero');
            // Retirar del catálogo no quita el acceso a quien lo compró: solo deja de listarse y de venderse
            await conBorrador(M, curso.slug, async lock => {
                const actual = await M.Curso.findById(curso._id).lean();
                if (estado === 'publicado' && !actual?.p) throw Object.assign(new Error('Publica una versión primero'), { status: 409 });
                await lock.comprobar();
                const result = await M.Curso.updateOne({ _id: curso._id, borradorLock: lock.id, borradorLockHasta: { $gt: new Date() } }, { $set: { estado, actualizado: new Date() } });
                if (!result.matchedCount) throw Object.assign(new Error('Se perdió el bloqueo del borrador'), { status: 409 });
            });
            ok(res, { estado });
        } catch (e) { fallo(res, e, 'estado'); }
    });

    app.delete('/admin/academy/cursos/:slug', verificarAdmin, async (req, res) => {
        try {
            const curso = await cursoPorSlug(req.params.slug); if (!curso) return err(res, 404, 'Curso no encontrado');
            if (curso.version > 0 || await M.Adquisicion.exists({ cursoId: curso._id })) return err(res, 409, 'Un curso publicado o con estudiantes no se borra: archívalo');
            await conBorrador(M, curso.slug, async () => {
                const actual = await M.Curso.findById(curso._id).lean();
                if (actual.version > 0 || await M.Adquisicion.exists({ cursoId: curso._id })) throw Object.assign(new Error('Un curso publicado o con estudiantes no se borra'), { status: 409 });
                await Promise.all([M.Modulo.deleteMany({ cursoId: curso._id }), M.Leccion.deleteMany({ cursoId: curso._id }), M.Publicacion.deleteMany({ cursoId: curso._id }), M.Curso.deleteOne({ _id: curso._id })]);
            });
            ok(res, { borrado: true });
        } catch (e) { fallo(res, e, 'borrar curso'); }
    });

    // ── Módulos ─────────────────────────────────────────────────────────
    app.put('/admin/academy/cursos/:slug/modulos/:clave', verificarAdmin, async (req, res) => {
        try {
            const curso = await cursoPorSlug(req.params.slug); if (!curso) return err(res, 404, 'Curso no encontrado');
            if (!V.claveValida(req.params.clave)) return err(res, 400, 'Clave no válida');
            const v = V.modulo(req.body?.datos || {});
            if (!v.ok) return err(res, 400, 'Hay campos por corregir', { errores: v.errores });
            await conBorrador(M, curso.slug, () => M.Modulo.updateOne({ cursoId: curso._id, clave: req.params.clave }, { $set: { b: v.datos, eliminado: false, actualizado: new Date() } }, { upsert: true }));
            ok(res, { guardado: true });
        } catch (e) { fallo(res, e, 'modulo'); }
    });
    app.get('/admin/academy/cursos/:slug/modulos/:clave', verificarAdmin, async (req, res) => {
        try {
            const curso = await cursoPorSlug(req.params.slug); if (!curso) return err(res, 404, 'Curso no encontrado');
            const m = await M.Modulo.findOne({ cursoId: curso._id, clave: req.params.clave }).lean();
            if (!m) return err(res, 404, 'Módulo no encontrado');
            if (curso.publicacionId) m.p = (await contenido.publicado(curso)).modPorClave.get(m.clave)?.p || null;
            ok(res, { modulo: m });
        } catch (e) { fallo(res, e, 'ver modulo'); }
    });
    app.delete('/admin/academy/cursos/:slug/modulos/:clave', verificarAdmin, async (req, res) => {
        try {
            const curso = await cursoPorSlug(req.params.slug); if (!curso) return err(res, 404, 'Curso no encontrado');
            await conBorrador(M, curso.slug, async () => {
                await M.Modulo.updateOne({ cursoId: curso._id, clave: req.params.clave }, { $set: { eliminado: true, actualizado: new Date() } });
                await M.Leccion.updateMany({ cursoId: curso._id, moduloClave: req.params.clave }, { $set: { eliminado: true, actualizado: new Date() } });
            });
            ok(res, { eliminado: true, nota: 'Desaparece para los estudiantes al publicar la próxima versión' });
        } catch (e) { fallo(res, e, 'borrar modulo'); }
    });

    // ── Sesiones ────────────────────────────────────────────────────────
    app.get('/admin/academy/cursos/:slug/sesiones/:clave', verificarAdmin, async (req, res) => {
        try {
            const curso = await cursoPorSlug(req.params.slug); if (!curso) return err(res, 404, 'Curso no encontrado');
            const l = await M.Leccion.findOne({ cursoId: curso._id, clave: req.params.clave }).lean();
            if (!l) return err(res, 404, 'Sesión no encontrada');
            if (curso.publicacionId) l.p = (await contenido.publicado(curso)).porClave.get(l.clave)?.l?.p || null;
            ok(res, { sesion: l });
        } catch (e) { fallo(res, e, 'ver sesion'); }
    });
    app.put('/admin/academy/cursos/:slug/sesiones/:clave', verificarAdmin, json8, async (req, res) => {
        try {
            const curso = await cursoPorSlug(req.params.slug); if (!curso) return err(res, 404, 'Curso no encontrado');
            if (!V.claveValida(req.params.clave)) return err(res, 400, 'Clave no válida');
            const moduloClave = String(req.body?.modulo || '');
            if (!(await M.Modulo.exists({ cursoId: curso._id, clave: moduloClave, eliminado: false }))) return err(res, 400, 'El módulo no existe');
            const v = V.leccion(req.body?.datos || {});
            const porNombre = await require('../modulos/academy/importar').mediaPorNombre(M, curso.slug);
            const faltan = require('../modulos/academy/importar').resolverMedia(v.datos, porNombre);
            if (!v.ok || faltan.length) return err(res, 400, 'Hay campos por corregir', { errores: [...v.errores, ...faltan.map(f => `Falta subir el archivo «${f}»`)] });
            await conBorrador(M, curso.slug, async () => {
                if (!(await M.Modulo.exists({ cursoId: curso._id, clave: moduloClave, eliminado: false }))) throw Object.assign(new Error('El módulo dejó de existir'), { status: 409 });
                const ids = new Set((await M.Media.find({ cursoSlug: curso.slug }).select('_id').lean()).map(m => 'media:' + m._id));
                for (const [o,k] of require('../modulos/academy/importar').referencias(v.datos)) if (!ids.has(o[k])) throw Object.assign(new Error('Un archivo dejó de existir'), { status: 409 });
                await M.Leccion.updateOne({ cursoId: curso._id, clave: req.params.clave }, { $set: { moduloClave, b: v.datos, eliminado: false, actualizado: new Date() } }, { upsert: true });
            });
            ok(res, { guardado: true });
        } catch (e) { fallo(res, e, 'sesion'); }
    });
    app.delete('/admin/academy/cursos/:slug/sesiones/:clave', verificarAdmin, async (req, res) => {
        try {
            const curso = await cursoPorSlug(req.params.slug); if (!curso) return err(res, 404, 'Curso no encontrado');
            await conBorrador(M, curso.slug, () => M.Leccion.updateOne({ cursoId: curso._id, clave: req.params.clave }, { $set: { eliminado: true, actualizado: new Date() } }));
            ok(res, { eliminado: true });
        } catch (e) { fallo(res, e, 'borrar sesion'); }
    });

    // Reordenar: { modulos: ['m01','m02',…], sesiones: { m01: ['m01s01',…] } } (también mueve sesiones entre módulos)
    app.put('/admin/academy/cursos/:slug/orden', verificarAdmin, async (req, res) => {
        try {
            const curso = await cursoPorSlug(req.params.slug); if (!curso) return err(res, 404, 'Curso no encontrado');
            const ops = [], ahora = new Date();
            (Array.isArray(req.body?.modulos) ? req.body.modulos : []).slice(0, 500).forEach((c, i) => V.claveValida(c) && ops.push(() => M.Modulo.updateOne({ cursoId: curso._id, clave: c }, { $set: { 'b.orden': i + 1, actualizado: ahora } })));
            for (const [mod, lista] of Object.entries(req.body?.sesiones || {}).slice(0, 500)) {
                if (!V.claveValida(mod) || !Array.isArray(lista)) continue;
                lista.slice(0, 500).forEach((c, i) => V.claveValida(c) && ops.push(() => M.Leccion.updateOne({ cursoId: curso._id, clave: c }, { $set: { moduloClave: mod, 'b.orden': i + 1, actualizado: ahora } })));
            }
            await conBorrador(M, curso.slug, async lock => { for (const op of ops) { await lock.comprobar(); await op(); } });
            ok(res, { cambios: ops.length });
        } catch (e) { fallo(res, e, 'orden'); }
    });

    // ── Importación ─────────────────────────────────────────────────────
    app.post('/admin/academy/importar', verificarAdmin, express.json({ limit: '25mb' }), async (req, res) => {
        try {
            const r = await importador.importar(req.body?.paquete, { simular: req.body?.simular === true, modo: req.body?.modo === 'reemplazar' ? 'reemplazar' : 'fusionar', por: quien(req) });
            res.status(r.ok ? 200 : 422).json({ success: r.ok, ...r });
        } catch (e) { fallo(res, e, 'importar'); }
    });

    // ── Archivos (subida en bruto: el nombre va en ?nombre=audio/m01s01.mp3) ──
    app.post('/admin/academy/cursos/:slug/media', verificarAdmin, express.raw({ type: () => true, limit: '300mb' }), async (req, res) => {
        try {
            const curso = await cursoPorSlug(req.params.slug); if (!curso) return err(res, 404, 'Curso no encontrado');
            const m = await conBorrador(M, curso.slug, () => media.guardar({ cursoSlug: curso.slug, nombre: req.query.nombre, mime: String(req.headers['content-type'] || '').split(';')[0], datos: req.body, por: quien(req) }));
            ok(res, { media: { id: String(m._id), nombre: m.nombre, tipo: m.tipo, tamano: m.tamano } });
        } catch (e) { fallo(res, e, 'subir media'); }
    });
    app.get('/admin/academy/cursos/:slug/media', verificarAdmin, async (req, res) => {
        try { ok(res, { media: await M.Media.find({ cursoSlug: String(req.params.slug) }).select('nombre tipo mime tamano fecha subidoPor').sort({ nombre: 1 }).lean() }); }
        catch (e) { fallo(res, e, 'media'); }
    });
    app.get('/admin/academy/media/:id/ver', verificarAdmin, async (req, res) => {
        try { ok(res, { url: `/academy/media/${req.params.id}?t=${encodeURIComponent(media.token(req.params.id, quien(req)))}` }); }
        catch (e) { fallo(res, e, 'ver media'); }
    });
    app.delete('/admin/academy/media/:id', verificarAdmin, async (req, res) => {
        try { const anterior = await M.Media.findById(req.params.id).lean(); if (!anterior) return err(res, 404, 'No encontrado'); const m = await conBorrador(M, anterior.cursoSlug, () => media.borrar(req.params.id)); m ? ok(res, { borrado: true }) : err(res, 404, 'No encontrado'); }
        catch (e) { fallo(res, e, 'borrar media'); }
    });

    // ── Entregas de proyectos ───────────────────────────────────────────
    app.get('/admin/academy/entregas', verificarAdmin, async (req, res) => {
        try {
            const estado = ['pendiente', 'aprobada', 'rechazada'].includes(req.query.estado) ? req.query.estado : 'pendiente';
            ok(res, { entregas: await M.Entrega.find({ estado }).sort({ fecha: 1 }).limit(200).lean() });
        } catch (e) { fallo(res, e, 'entregas'); }
    });
    app.put('/admin/academy/entregas/:id', verificarAdmin, async (req, res) => {
        try {
            const estado = req.body?.estado;
            if (!['aprobada', 'rechazada'].includes(estado)) return err(res, 400, 'Estado no válido');
            const nota = req.body?.nota == null ? null : Math.max(0, Math.min(100, Number(req.body.nota)));
            const comentario = String(req.body?.comentario || '').slice(0, 2000);
            if (estado === 'rechazada' && comentario.length < 10) return err(res, 400, 'Explica al estudiante qué mejorar (mínimo 10 caracteres)');
            const e = await M.Entrega.findOneAndUpdate({ _id: req.params.id, estado: 'pendiente' }, { $set: { estado, nota, comentario, revisor: quien(req), revisadaEn: new Date(), ...(estado === 'rechazada' ? { activaUnica: false } : {}) } }, { returnDocument: 'after' }).lean();
            if (!e) return err(res, 409, 'La entrega ya fue revisada o no existe');
            deps.Notificacion?.create?.({ destinatario: e.usuario, tipo: 'sistema', emisor: 'Lurveta Academy', itemTitle: 'Proyecto', mensaje: estado === 'aprobada' ? `✅ Tu proyecto (${e.moduloClave === 'final' ? 'final' : e.moduloClave}) fue aprobado.` : `✍️ Tu proyecto (${e.moduloClave}) necesita cambios: ${comentario.slice(0, 200)}`, leida: false, fecha: new Date() }).catch(() => {});
            ok(res, { entrega: e });
        } catch (e) { fallo(res, e, 'revisar entrega'); }
    });

    // Intentos con preguntas de código: revisión manual
    app.get('/admin/academy/intentos', verificarAdmin, async (req, res) => {
        try { ok(res, { intentos: await M.Intento.find({ estado: 'revision' }).sort({ enviadoEn: 1 }).limit(100).lean() }); }
        catch (e) { fallo(res, e, 'intentos'); }
    });
    app.put('/admin/academy/intentos/:id', verificarAdmin, async (req, res) => {
        try {
            const puntos = req.body?.puntos && typeof req.body.puntos === 'object' ? req.body.puntos : {};
            const i = await M.Intento.findOne({ _id: req.params.id, estado: 'revision' }).lean();
            if (!i) return err(res, 404, 'Intento no encontrado o ya revisado');
            const curso = await M.Curso.findById(i.cursoId).lean();
            const mod = curso && (await contenido.publicado(curso)).modPorClave.get(i.moduloClave);
            const ev = i.evaluacionSnapshot || (i.version === curso?.version ? mod?.p?.evaluacion : null); if (!ev) return err(res, 409, 'La versión histórica de la evaluación requiere revisión');
            let tot = 0, max = 0; const detalle = { ...i.detalle };
            for (const q of ev.preguntas.filter(q => i.orden.includes(q.id))) {
                const d = detalle[q.id] || { puntos: 0, max: q.puntos || 1 };
                if (d.revision) { d.puntos = Math.max(0, Math.min(d.max, Number(puntos[q.id]) || 0)); d.correcta = d.puntos >= d.max; d.revision = false; }
                detalle[q.id] = d; tot += d.puntos; max += d.max;
            }
            const nota = max ? Math.round(tot / max * 1000) / 10 : 0;
            const aprobado = !i.fueraDeTiempo && nota >= ev.notaAprobar;
            const guardado = await M.Intento.findOneAndUpdate({ _id: i._id, estado: 'revision' }, { $set: { estado: 'enviado', detalle, nota, aprobado, progresoPendiente: true } }, { returnDocument: 'after' }).lean();
            if (!guardado) return err(res, 409, 'La evaluación ya fue revisada');
            await PE.aplicar(M, guardado);
            ok(res, { nota, aprobado });
        } catch (e) { fallo(res, e, 'revisar intento'); }
    });

    // ── Compras y accesos (auditoría) ───────────────────────────────────
    app.get('/admin/academy/compras', verificarAdmin, async (req, res) => {
        try {
            const f = {};
            if (req.query.usuario) f.usuario = String(req.query.usuario).toLowerCase().replace(/^@/, '').slice(0, 20);
            if (req.query.curso && V.slugValido(req.query.curso)) f.cursoSlug = req.query.curso;
            if (['pendiente', 'activa', 'reembolsoPendiente', 'reembolsada', 'suspendida'].includes(req.query.estado)) f.estado = req.query.estado;
            const [adquisiciones, movimientos] = await Promise.all([
                M.Adquisicion.find(f).sort({ fecha: -1 }).limit(300).lean(),
                LiveTx.find({ tipo: 'curso', ...(f.usuario ? { usuario: f.usuario } : {}) }).sort({ fecha: -1 }).limit(300).select('-_id usuario monedas usd planId ref estado metodo fecha').lean(),
            ]);
            ok(res, { adquisiciones, movimientos });
        } catch (e) { fallo(res, e, 'compras'); }
    });
    app.post('/admin/academy/compras/:id/reembolsar', verificarAdmin, async (req, res) => {
        try {
            const nota = String(req.body?.nota || '');
            if (nota.length < 5) return err(res, 400, 'Escribe el motivo del reembolso');
            const r = await compras.reembolsar({ id: req.params.id, por: quien(req), nota });
            r ? ok(res, { adquisicion: r }) : err(res, 409, 'No se puede reembolsar (no es una compra activa o suspendida)');
        } catch (e) { fallo(res, e, 'reembolsar'); }
    });
    app.post('/admin/academy/compras/:id/estado', verificarAdmin, async (req, res) => {
        try {
            const estado = req.body?.estado;
            if (!['suspendida', 'activa'].includes(estado)) return err(res, 400, 'Estado no válido');
            const r = await compras.cambiarEstado({ id: req.params.id, estado, por: quien(req), nota: req.body?.nota });
            r ? ok(res, { adquisicion: r }) : err(res, 409, 'No se pudo cambiar el estado');
        } catch (e) { fallo(res, e, 'estado compra'); }
    });
    app.post('/admin/academy/cortesia', verificarAdmin, async (req, res) => {
        try {
            const usuario = String(req.body?.usuario || '').toLowerCase().replace(/^@/, '');
            if (!(await Usuario.exists({ usuario }))) return err(res, 404, 'Usuario no encontrado');
            const curso = await cursoPorSlug(req.body?.curso); if (!curso) return err(res, 404, 'Curso no encontrado');
            const nota = String(req.body?.nota || '');
            if (nota.length < 5) return err(res, 400, 'Escribe el motivo (soporte, premio, prensa…)');
            ok(res, { adquisicion: await compras.cortesia({ usuario, curso, por: quien(req), nota }) });
        } catch (e) { fallo(res, e, 'cortesia'); }
    });

    // ── Certificados ────────────────────────────────────────────────────
    app.get('/admin/academy/certificados', verificarAdmin, async (req, res) => {
        try { ok(res, { certificados: await M.Certificado.find(req.query.usuario ? { usuario: String(req.query.usuario).toLowerCase() } : {}).sort({ emitido: -1 }).limit(200).lean() }); }
        catch (e) { fallo(res, e, 'certificados'); }
    });
    app.post('/admin/academy/certificados/:codigo/revocar', verificarAdmin, async (req, res) => {
        try {
            const motivo = String(req.body?.motivo || '');
            if (motivo.length < 5) return err(res, 400, 'Escribe el motivo');
            const c = await M.Certificado.findOneAndUpdate({ codigo: String(req.params.codigo).toUpperCase(), revocado: false }, { $set: { revocado: true, motivoRevocado: motivo.slice(0, 300), visible: false } }, { returnDocument: 'after' }).lean();
            c ? ok(res, { certificado: c }) : err(res, 404, 'No encontrado o ya revocado');
        } catch (e) { fallo(res, e, 'revocar'); }
    });

    // ── Rutas de aprendizaje ────────────────────────────────────────────
    app.get('/admin/academy/rutas', verificarAdmin, async (req, res) => {
        try { const c = await mongoose.connection.collection('academy_config').findOne({ _id: 'rutas' }); ok(res, { rutas: c?.rutas || null }); }
        catch (e) { fallo(res, e, 'rutas'); }
    });
    app.put('/admin/academy/rutas', verificarAdmin, async (req, res) => {
        try {
            const rutas = (Array.isArray(req.body?.rutas) ? req.body.rutas : []).slice(0, 20).map(r => ({
                id: V.claveValida(r?.id) ? r.id : null, titulo: String(r?.titulo || '').trim().slice(0, 80), descripcion: String(r?.descripcion || '').trim().slice(0, 300),
                cursos: (Array.isArray(r?.cursos) ? r.cursos : []).filter(V.slugValido).slice(0, 12),
            })).filter(r => r.id && r.titulo && r.cursos.length);
            await mongoose.connection.collection('academy_config').updateOne({ _id: 'rutas' }, { $set: { rutas, por: quien(req), fecha: new Date() } }, { upsert: true });
            ok(res, { rutas });
        } catch (e) { fallo(res, e, 'guardar rutas'); }
    });

    // ── Incidencias ─────────────────────────────────────────────────────
    app.get('/admin/academy/incidencias', verificarAdmin, async (req, res) => {
        try { ok(res, { incidencias: await M.Incidencia.find({ estado: ['abierta', 'resuelta', 'descartada'].includes(req.query.estado) ? req.query.estado : 'abierta' }).sort({ fecha: 1 }).limit(200).lean() }); }
        catch (e) { fallo(res, e, 'incidencias'); }
    });
    app.put('/admin/academy/incidencias/:id', verificarAdmin, async (req, res) => {
        try {
            const estado = ['resuelta', 'descartada', 'abierta'].includes(req.body?.estado) ? req.body.estado : null;
            if (!estado) return err(res, 400, 'Estado no válido');
            const i = await M.Incidencia.findByIdAndUpdate(req.params.id, { $set: { estado, respuesta: String(req.body?.respuesta || '').slice(0, 2000), por: quien(req) } }, { returnDocument: 'after' }).lean();
            if (!i) return err(res, 404, 'No encontrada');
            if (i.respuesta) deps.Notificacion?.create?.({ destinatario: i.usuario, tipo: 'sistema', emisor: 'Lurveta Academy', itemTitle: 'Soporte', mensaje: `💬 Respuesta del equipo de Academy: ${i.respuesta.slice(0, 300)}`, leida: false, fecha: new Date() }).catch(() => {});
            ok(res, { incidencia: i });
        } catch (e) { fallo(res, e, 'incidencia'); }
    });
}

module.exports = { registrar };
