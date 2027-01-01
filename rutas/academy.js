/**
 * Lurveta Academy · API del estudiante (/academy/*).
 *
 * El servidor decide SIEMPRE el acceso (modulos/academy/acceso.js): el navegador solo pinta.
 * Lo pagado (sesiones, evaluaciones, archivos) no sale de aquí sin comprobar compra o Premium
 * con Academy. El progreso es del estudiante y no depende de que Premium siga vigente.
 */
'use strict';

const M = require('../modulos/academy/modelos');
const A = require('../modulos/academy/acceso');
const E = require('../modulos/academy/evaluacion');
const PE = require('../modulos/academy/progresoEvaluacion');
const C = require('../modulos/academy/certificados');
const L = require('../modulos/academy/logros');
const Turnos = require('../public/academy/turnos-modelo');
const UC = require('../modulos/upcoins');
const Ayuda = require('../modulos/nexus/ayuda');
const Grupos = require('../modulos/nexus/grupos');
const Agotada = require('../modulos/nexus/iaAgotada');
const { PLANES } = require('./tienda');

const numEnv = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
const MIN_SEG = Math.max(0, numEnv(process.env.ACADEMY_MIN_SEG, 10));                    // mínimo para completar una sesión
const FACTOR_SEG = Math.max(0, Math.min(1, numEnv(process.env.ACADEMY_FACTOR_SEG, 0.15)));   // fracción de su duración
const r1 = n => Math.round(n * 10) / 10;

function limitador(porMinuto) {
    const uso = new Map();
    return clave => {
        const t = Date.now(), l = (uso.get(clave) || []).filter(x => x > t - 60e3);
        if (l.length >= porMinuto) return true;
        l.push(t); uso.set(clave, l); if (uso.size > 50000) uso.clear(); return false;
    };
}

function registrar(app, deps) {
    const { verificarToken, usuarioOpcional, Usuario, LiveTx, Notificacion, logger, llm, nexusCuota, apiUrl = '', cloudinary = null, env = process.env } = deps;
    const avisar = (destinatario, itemTitle, mensaje) => Notificacion?.create?.({ destinatario, tipo: 'sistema', emisor: 'Lurveta Academy', itemTitle, mensaje, leida: false, fecha: new Date() }).catch(() => {});
    const media = require('../modulos/academy/media').crear({ M, env, cloudinary, logger });
    const contenido = require('../modulos/academy/contenido').crear({ M, media, logger });
    const compras = require('../modulos/academy/compras').crear({ M, Usuario, LiveTx, logger, avisar });
    const tutor = require('../modulos/academy/tutor').crear({ llm, cuota: nexusCuota, M, logger });
    const ok = (res, d) => res.json({ success: true, ...d });
    const err = (res, code, error, extra) => res.status(code).json({ success: false, error, ...extra });
    const fallo = (res, e, donde) => { if (e.status) return err(res, e.status, e.message, e.code ? { code: e.code, errores: e.errores } : undefined); logger.error(`[academy] ${donde}: ${e.message}`); err(res, 500, 'Algo falló en Academy. Inténtalo de nuevo.'); };
    const lim = { general: limitador(90), pregunta: limitador(30), compra: limitador(Math.max(1, numEnv(env.ACADEMY_COMPRAS_MIN, 10))), incidencia: limitador(5) };
    const api = req => apiUrl || `${req.protocol}://${req.get('host')}`;
    const planesAcademy = () => PLANES.filter(p => p.academy && !p.avanzado).map(({ id, nombre, dias, usd, monedas }) => ({ id, nombre, dias, usd, monedas }));

    // ── Ayudantes ───────────────────────────────────────────────────────
    // Academy incluida en un plan Business vigente. Solo se consulta si no hay otro acceso; un fallo deniega (fallo cerrado).
    const Negocio = require('../modulos/businessEquipos');
    async function conNegocio(u, adq) {
        if (!u?._id || adq?.estado === 'activa' || A.premiumAcademy(u)) return u;
        const academyNegocio = await Negocio.academyDe(u._id).catch(e => { logger.warn(`[academy] Business: ${e.message}`); return null; });
        return academyNegocio ? { ...u, academyNegocio } : u;
    }
    async function cursoVisible(slug) {
        if (!/^[a-z0-9-]{1,60}$/.test(String(slug || ''))) return null;
        return M.Curso.findOne({ slug, ...A.filtroVisible(env) }).lean();
    }
    async function contexto(req, slug) {
        const usuario = usuarioOpcional(req);
        let curso = await cursoVisible(slug);
        if (!curso && usuario && /^[a-z0-9-]{1,60}$/.test(String(slug || ''))) {
            const retirado = await M.Curso.findOne({ slug, estado: { $in: ['archivado', 'borrador'] }, p: { $ne: null }, version: { $gt: 0 }, ...(A.modoPrueba(env) ? {} : { prueba: { $ne: true } }) }).lean();
            if (retirado && await M.Adquisicion.exists({ usuario, cursoId: retirado._id, estado: 'activa' })) curso = retirado;
        }
        if (!curso) return null;
        const [arbol, u0, adq, progreso] = await Promise.all([
            contenido.publicado(curso),
            usuario ? Usuario.findOne({ usuario }).select('usuario planId planHasta academyHasta monedas saldo solicitudPagoPendiente listaNegraAdmin').lean() : null,
            usuario ? M.Adquisicion.findOne({ usuario, cursoId: curso._id }).lean() : null,
            usuario ? M.Progreso.findOne({ usuario, cursoId: curso._id }).lean() : null,
        ]);
        const u = await conNegocio(u0, adq);
        const gratis = A.gratuitas(curso.p, arbol.modulos, arbol.lecciones);
        const acceso = A.accesoCurso({ u, adquisicion: adq });
        return { curso, usuario, u, adq, progreso, arbol, gratis, acceso, puedeVer: clave => !!acceso.tipo || gratis.has(clave) };
    }
    const resumenCurso = (curso, arbol, gratis) => ({
        slug: curso.slug, version: curso.version, prueba: !!curso.prueba,
        titulo: curso.p.titulo, subtitulo: curso.p.subtitulo, descripcion: curso.p.descripcion.slice(0, 400),
        lenguaje: curso.p.lenguaje, lenguajeNombre: curso.p.lenguajeNombre, tecnologias: curso.p.tecnologias, identidad: curso.p.identidad,
        dificultad: curso.p.dificultad, duracionHoras: curso.p.duracionHoras, requisitos: curso.p.requisitos || [],
        modulos: arbol.modulos.length, sesiones: arbol.lecciones.length, gratis: gratis.size,
        niveles: curso.p.niveles, precioUC: A.PRECIO_UC,
        temas: [...(curso.p.aprenderas || []), ...arbol.modulos.map(m => m.p.titulo)].slice(0, 60),   // para el buscador contextual
    });
    const pctDe = (progreso, arbol) => {
        const hechas = arbol.lecciones.filter(l => progreso?.lecciones?.[l.clave]?.completadaEn).length;
        return { completadas: hechas, total: arbol.lecciones.length, pct: arbol.lecciones.length ? Math.round(hechas / arbol.lecciones.length * 100) : 0 };
    };
    const premiumDe = u => ({ planId: A.premiumVigente(u) ? u.planId : null, hasta: A.premiumVigente(u) ? u.planHasta : null, academy: A.premiumAcademy(u), academyHasta: A.premiumAcademy(u) ? u.academyHasta : null,
        business: A.negocioAcademy(u) ? { hasta: u.academyNegocio.hasta } : null });

    // Rutas de aprendizaje: se editan en el panel (academy_config); sin configurar, estas por defecto
    const RUTAS_DEFECTO = [
        { id: 'web', titulo: 'Desarrollo web', descripcion: 'De tu primera página a aplicaciones interactivas.', cursos: ['html-css-profesional', 'javascript-cero-avanzado'] },
        { id: 'python', titulo: 'Programador Python', descripcion: 'Desde cero hasta nivel profesional, con proyecto final.', cursos: ['python-professional'] },
    ];
    async function rutasAprendizaje() {
        const c = await require('mongoose').connection.collection('academy_config').findOne({ _id: 'rutas' }).catch(() => null);
        return Array.isArray(c?.rutas) ? c.rutas : RUTAS_DEFECTO;
    }

    // ── Catálogo e inicio ───────────────────────────────────────────────
    // También lo consulta Nexa (modulos/nexus/herramientas.js → academy_cursos): una sola fuente del catálogo
    async function catalogo(usuario) {
            const cursos = await M.Curso.find(A.filtroVisible(env)).sort({ orden: 1, publicadoEn: 1 }).lean();
            const [u0, adqs, progs] = usuario ? await Promise.all([
                Usuario.findOne({ usuario }).select('planId planHasta academyHasta').lean(),
                M.Adquisicion.find({ usuario, estado: 'activa' }).select('cursoId').lean(),
                M.Progreso.find({ usuario }).select('cursoId lecciones ultima actualizado').lean(),
            ]) : [null, [], []];
            const u = await conNegocio(u0);
            const propio = new Set(adqs.map(a => String(a.cursoId)));
            const progPor = new Map(progs.map(p => [String(p.cursoId), p]));
            const lista = [];
            for (const c of cursos) {
                const arbol = await contenido.publicado(c);
                const gratis = A.gratuitas(c.p, arbol.modulos, arbol.lecciones);
                const pr = progPor.get(String(c._id));
                lista.push({ ...resumenCurso(c, arbol, gratis),
                    acceso: propio.has(String(c._id)) ? 'adquirido' : A.accesoCurso({ u }).tipo,
                    progreso: pr ? { ...pctDe(pr, arbol), ultima: pr.ultima?.leccion || null, actualizado: pr.actualizado } : null });
            }
            return { cursos: lista, rutas: await rutasAprendizaje(), modoPrueba: A.modoPrueba(env), precioUC: A.PRECIO_UC, planes: planesAcademy(), sesion: !!usuario, premium: u ? premiumDe(u) : null };
    }
    app.get('/academy/catalogo', async (req, res) => {
        try { ok(res, await catalogo(usuarioOpcional(req))); }
        catch (e) { fallo(res, e, 'catalogo'); }
    });

    app.get('/academy/inicio', verificarToken, async (req, res) => {
        try {
            const usuario = req.usuario;
            const [u0, progs, adqs, certs] = await Promise.all([
                Usuario.findOne({ usuario }).select('planId planHasta academyHasta monedas saldo solicitudPagoPendiente').lean(),
                M.Progreso.find({ usuario }).sort({ actualizado: -1 }).limit(20).lean(),
                M.Adquisicion.find({ usuario, estado: 'activa' }).select('cursoId cursoSlug fecha origen').lean(),
                M.Certificado.find({ usuario, revocado: false }).select('-_id codigo cursoSlug cursoTitulo nota emitido visible').sort({ emitido: -1 }).lean(),
            ]);
            const u = await conNegocio(u0);
            const cursos = await M.Curso.find({ $or: [A.filtroVisible(env), { _id: { $in: adqs.map(a => a.cursoId) }, estado: { $in: ['archivado','borrador'] }, p: { $ne: null }, version: { $gt: 0 }, ...(A.modoPrueba(env) ? {} : { prueba: { $ne: true } }) }] }).lean();
            const porId = new Map(cursos.map(c => [String(c._id), c]));
            const continuar = [], retirados = [];
            for (const c of cursos.filter(c => c.estado !== 'publicado')) {
                const arbol = await contenido.publicado(c), gratis = A.gratuitas(c.p, arbol.modulos, arbol.lecciones), pr = progs.find(p => String(p.cursoId) === String(c._id));
                retirados.push({ ...resumenCurso(c, arbol, gratis), acceso: 'adquirido', retirado: true, progreso: pr ? { ...pctDe(pr, arbol), ultima: pr.ultima?.leccion || null } : null });
            }
            for (const p of progs) {
                const c = porId.get(String(p.cursoId)); if (!c) continue;
                const arbol = await contenido.publicado(c);
                const pct = pctDe(p, arbol);
                if (pct.pct >= 100 && !p.ultima?.leccion) continue;
                let sig = p.ultima?.leccion && arbol.porClave.get(p.ultima.leccion)?.l;
                if (!sig || p.lecciones?.[sig.clave]?.completadaEn) sig = arbol.lecciones.find(l => !p.lecciones?.[l.clave]?.completadaEn) || sig;
                continuar.push({ slug: c.slug, titulo: c.p.titulo, lenguajeNombre: c.p.lenguajeNombre, identidad: c.p.identidad, ...pct, sesion: sig ? { clave: sig.clave, titulo: sig.p.titulo, pos: p.ultima?.leccion === sig.clave ? p.ultima.pos : 0 } : null, actualizado: p.actualizado });
            }
            // Recomendaciones: lo que no ha empezado, primero de su mismo nivel; con el motivo a la vista
            const empezados = new Set(progs.map(p => String(p.cursoId)));
            const nivelMax = Math.max(0, ...progs.map(p => ['inicial', 'intermedio', 'avanzado', 'experto'].indexOf(porId.get(String(p.cursoId))?.p?.dificultad || 'inicial')));
            const recomendaciones = cursos.filter(c => c.estado === 'publicado' && !empezados.has(String(c._id))).map(c => {
                const d = ['inicial', 'intermedio', 'avanzado', 'experto'].indexOf(c.p.dificultad);
                const relacionado = progs.some(p => { const pc = porId.get(String(p.cursoId))?.p; return pc && (pc.tecnologias || []).some(t => (c.p.tecnologias || []).includes(t)); });
                return { slug: c.slug, titulo: c.p.titulo, lenguajeNombre: c.p.lenguajeNombre, identidad: c.p.identidad, dificultad: c.p.dificultad,
                    motivo: !progs.length ? 'Ideal para empezar' : relacionado ? 'Complementa lo que estás aprendiendo' : d <= nivelMax ? 'Encaja con tu nivel' : 'Tu siguiente reto', peso: (relacionado ? 2 : 0) + (d <= nivelMax + 1 ? 1 : 0) - d * 0.1 };
            }).sort((a, b) => b.peso - a.peso).slice(0, 3).map(({ peso, ...r }) => r);
            ok(res, { premium: premiumDe(u), upcoins: UC.saldoUC(u || {}), continuar, adquiridos: adqs.map(a => ({ slug: a.cursoSlug, origen: a.origen, fecha: a.fecha })), certificados: certs, recomendaciones, retirados });
        } catch (e) { fallo(res, e, 'inicio'); }
    });

    // ── Página del curso ────────────────────────────────────────────────
    app.get('/academy/cursos/:slug', async (req, res) => {
        try {
            const x = await contexto(req, req.params.slug);
            if (!x) return err(res, 404, 'Curso no encontrado');
            const { curso, arbol, gratis, acceso, progreso, u, adq, usuario } = x;
            const temario = arbol.modulos.map(m => ({
                clave: m.clave, titulo: m.p.titulo, nivel: m.p.nivel, descripcion: m.p.descripcion,
                proyecto: m.p.proyecto ? { titulo: m.p.proyecto.titulo } : null,
                evaluacion: m.p.evaluacion?.preguntas?.length ? { preguntas: m.p.evaluacion.preguntas.length, minutos: m.p.evaluacion.minutos, notaAprobar: m.p.evaluacion.notaAprobar, intentosMax: m.p.evaluacion.intentosMax, mejor: progreso?.evaluaciones?.[m.clave]?.mejor ?? null, aprobado: !!progreso?.evaluaciones?.[m.clave]?.aprobado } : null,
                sesiones: arbol.lecciones.filter(l => l.moduloClave === m.clave).map(l => ({ clave: l.clave, titulo: l.p.titulo, duracionMin: l.p.duracionMin, gratis: gratis.has(l.clave), completada: !!progreso?.lecciones?.[l.clave]?.completadaEn, bloqueada: !acceso.tipo && !gratis.has(l.clave), conNarracion: !!l.p.narracion?.audio, conAnimacion: !!l.p.animacion, ejercicios: l.p.bloques.filter(b => b.tipo === 'ejercicio').length })),
            }));
            const [cert, entregas] = usuario ? await Promise.all([
                M.Certificado.findOne({ usuario, cursoId: curso._id, revocado: false }).select('-_id codigo nota emitido visible').lean(),
                M.Entrega.find({ usuario, cursoId: curso._id }).select('moduloClave estado nota fecha comentario').sort({ fecha: -1 }).lean(),
            ]) : [null, []];
            const estadoCert = usuario ? E.estadoCertificado({ cursoP: curso.p, modulos: arbol.modulos, lecciones: arbol.lecciones, progreso, entregas }) : null;
            let siguiente = arbol.lecciones.find(l => !progreso?.lecciones?.[l.clave]?.completadaEn && x.puedeVer(l.clave)) || null;
            if (progreso?.ultima?.leccion && arbol.porClave.has(progreso.ultima.leccion) && !progreso.lecciones?.[progreso.ultima.leccion]?.completadaEn) siguiente = arbol.porClave.get(progreso.ultima.leccion).l;
            const { certificacion, seo, ...meta } = curso.p;
            ok(res, {
                curso: { ...meta, retirado: curso.estado !== 'publicado', slug: curso.slug, version: curso.version, prueba: !!curso.prueba, publicadoEn: curso.publicadoEn, modulos: arbol.modulos.length, sesiones: arbol.lecciones.length, gratis: gratis.size, precioUC: A.PRECIO_UC },
                temario,
                acceso: { tipo: acceso.tipo, permanente: !!acceso.permanente, hasta: acceso.hasta || null, estadoAdquisicion: adq?.estado || null, sesion: !!usuario, precioUC: A.PRECIO_UC, upcoins: u ? UC.saldoUC(u) : null, premium: u ? premiumDe(u) : null, planes: planesAcademy() },
                progreso: progreso ? { ...pctDe(progreso, arbol), marcadores: progreso.marcadores || [], ultima: progreso.ultima } : null,
                siguiente: siguiente ? { clave: siguiente.clave, titulo: siguiente.p.titulo } : null,
                certificacion: { requisitos: { notaMinima: certificacion.notaMinima, proyectoFinal: certificacion.proyectoFinal, proyectosModulo: certificacion.proyectosModulo, leccionesMin: certificacion.leccionesMin }, aviso: C.AVISO, estado: estadoCert, certificado: cert },
                entregas,
            });
        } catch (e) { fallo(res, e, 'curso'); }
    });

    // ── Compra (650 Lurs) ─────────────────────────────────────────────────
    app.post('/academy/cursos/:slug/comprar', verificarToken, async (req, res) => {
        try {
            if (lim.compra(req.usuario)) return err(res, 429, 'Demasiados intentos seguidos. Espera un minuto.');
            const clave = String(req.body?.clave || '');
            if (!/^[A-Za-z0-9_-]{8,64}$/.test(clave)) return err(res, 400, 'Falta la clave de la compra');
            const curso = await cursoVisible(req.params.slug);
            if (!curso) return err(res, 404, 'Curso no encontrado');
            const r = await compras.comprar({ usuario: req.usuario, curso, clave });
            ok(res, { estado: r.estado, precioUC: A.PRECIO_UC, upcoins: r.upcoins || UC.saldoUC(await Usuario.findOne({ usuario: req.usuario }).select('monedas saldo solicitudPagoPendiente').lean() || {}) });
        } catch (e) { fallo(res, e, 'comprar'); }
    });

    // ── Sesión ──────────────────────────────────────────────────────────
    app.get('/academy/cursos/:slug/sesiones/:clave', async (req, res) => {
        try {
            if (lim.general(usuarioOpcional(req) || req.ip)) return err(res, 429, 'Demasiadas peticiones');
            const x = await contexto(req, req.params.slug);
            if (!x) return err(res, 404, 'Curso no encontrado');
            const hit = x.arbol.porClave.get(String(req.params.clave));
            if (!hit) return err(res, 404, 'Sesión no encontrada');
            const { l, i } = hit;
            const mod = x.arbol.modPorClave.get(l.moduloClave);
            const vecino = j => { const v = x.arbol.lecciones[j]; return v ? { clave: v.clave, titulo: v.p.titulo, bloqueada: !x.puedeVer(v.clave) } : null; };
            const base = { modulo: { clave: mod.clave, titulo: mod.p.titulo, nivel: mod.p.nivel }, anterior: vecino(i - 1), siguiente: vecino(i + 1), posicion: { indice: i + 1, total: x.arbol.lecciones.length } };
            if (!x.puedeVer(l.clave)) {
                return res.status(402).json({ success: false, code: 'BLOQUEADA', error: 'Esta sesión es parte del curso completo', ...base,
                    sesion: { clave: l.clave, titulo: l.p.titulo, resumen: l.p.resumen, duracionMin: l.p.duracionMin },
                    opciones: { precioUC: A.PRECIO_UC, planes: planesAcademy(), sesion: !!x.usuario, upcoins: x.u ? UC.saldoUC(x.u) : null, estadoAdquisicion: x.adq?.estado || null } });
            }
            let prog = null;
            if (x.usuario) {
                const k = `lecciones.${l.clave}`;
                await M.Progreso.updateOne({ usuario: x.usuario, cursoId: x.curso._id }, { $setOnInsert: { iniciado: new Date() } }, { upsert: true }).catch(e => { if (e.code !== 11000) throw e; });
                await M.Progreso.updateOne({ usuario: x.usuario, cursoId: x.curso._id, [`${k}.abiertaEn`]: { $exists: false } }, { $set: { [`${k}.abiertaEn`]: new Date() } });
                const p = await M.Progreso.findOneAndUpdate({ usuario: x.usuario, cursoId: x.curso._id }, { $inc: { [`${k}.vistas`]: 1 }, $set: { 'ultima.leccion': l.clave, 'ultima.fecha': new Date(), actualizado: new Date() } }, { returnDocument: 'after' }).lean();
                const e = p.lecciones?.[l.clave] || {};
                prog = { completada: !!e.completadaEn, pos: e.pos || 0, turno: e.turno ?? null, turnoMax: e.turnoMax ?? null, marcada: (p.marcadores || []).includes(l.clave),
                    ejercicios: Object.fromEntries(l.p.bloques.filter(b => b.tipo === 'ejercicio').map(b => [b.id, !!p.ejercicios?.[b.id]?.aprobadoEn])),
                    preguntas: Object.fromEntries(l.p.bloques.filter(b => b.tipo === 'pregunta').map(b => [b.id, p.preguntas?.[b.id]?.correcta ?? null])) };
            }
            ok(res, { ...base, curso: { slug: x.curso.slug, titulo: x.curso.p.titulo, lenguaje: x.curso.p.lenguaje, lenguajeNombre: x.curso.p.lenguajeNombre, ejecutor: x.curso.p.ejecutor, identidad: x.curso.p.identidad },
                sesion: contenido.paraEstudiante(l, { usuario: x.usuario, api: api(req), vinculo: x.gratis.has(l.clave) ? '' : media.vincular(req, res, x.usuario) }), gratis: x.gratis.has(l.clave), acceso: x.acceso.tipo, progreso: prog, sesionIniciada: !!x.usuario });
        } catch (e) { fallo(res, e, 'sesion'); }
    });

    /** Comprueba acceso a una sesión para las acciones del estudiante. → { x, l } o responde el error */
    async function sesionPermitida(req, res) {
        const x = await contexto(req, req.params.slug);
        if (!x) { err(res, 404, 'Curso no encontrado'); return null; }
        const hit = x.arbol.porClave.get(String(req.params.clave));
        if (!hit) { err(res, 404, 'Sesión no encontrada'); return null; }
        if (!x.puedeVer(hit.l.clave)) { err(res, 402, 'Esta sesión es parte del curso completo', { code: 'BLOQUEADA' }); return null; }
        return { x, l: hit.l };
    }

    app.post('/academy/cursos/:slug/sesiones/:clave/progreso', verificarToken, async (req, res) => {
        try {
            if (lim.general(req.usuario)) return err(res, 429, 'Demasiadas peticiones');
            const s = await sesionPermitida(req, res); if (!s) return;
            const { x, l } = s;
            const pos = Math.max(0, Math.min(86400, Number(req.body?.pos) || 0));
            const k = `lecciones.${l.clave}`;
            const set = { [`${k}.pos`]: pos, 'ultima.leccion': l.clave, 'ultima.pos': pos, 'ultima.fecha': new Date(), actualizado: new Date() };
            // Turno exacto (experiencia por turnos), tiempo activo y día de actividad: opcionales y acotados
            const previo = await M.Progreso.findOne({ usuario: req.usuario, cursoId: x.curso._id }).select(`${k}.segEn tz`).lean();
            const extra = {};
            const nTurnos = Turnos.construir(l.p).length;
            if (Number.isInteger(req.body?.turno) && req.body.turno >= 0 && req.body.turno < nTurnos) {
                set[`${k}.turno`] = req.body.turno; set['ultima.turno'] = req.body.turno;
                set[`${k}.turnoV`] = x.curso.version;   // los índices de turno solo valen para la versión publicada en que se guardaron
                extra.$max = { [`${k}.turnoMax`]: req.body.turno };
            }
            // Segundos activos: nunca más que el tiempo real transcurrido desde el último guardado de esta sesión (+ margen)
            const seg = Math.floor(Number(req.body?.seg) || 0);
            if (seg > 0) {
                const ultimo = previo?.lecciones?.[l.clave]?.segEn ? new Date(previo.lecciones[l.clave].segEn).getTime() : 0;
                const real = ultimo ? Math.max(0, (Date.now() - ultimo) / 1000) + 5 : 90;
                const sumar = Math.floor(Math.min(seg, 90, real));
                if (sumar > 0) { extra.$inc = { [`${k}.seg`]: sumar }; set[`${k}.segEn`] = new Date(); }
            }
            // Día en la zona horaria del estudiante, calculado en el servidor. La zona se fija la primera vez
            // (cambiarla no permite «fabricar» días seguidos en una misma sesión).
            const tzCliente = L.tzValida(parseInt(req.body?.tz, 10));
            const tz = Number.isInteger(previo?.tz) ? previo.tz : tzCliente;
            if (!Number.isInteger(previo?.tz) && Number.isInteger(parseInt(req.body?.tz, 10))) set.tz = tzCliente;
            extra.$addToSet = { dias: L.hoy(new Date(), tz) };
            if (req.body?.completar === true) {
                const p = await M.Progreso.findOne({ usuario: req.usuario, cursoId: x.curso._id }).select(k).lean();
                const abierta = p?.lecciones?.[l.clave]?.abiertaEn;
                const minimo = Math.min(300, Math.max(MIN_SEG, (l.p.duracionMin || 0) * 60 * FACTOR_SEG));
                if (!abierta) return err(res, 409, 'Abre la sesión antes de completarla');
                const faltan = Math.ceil(minimo - (Date.now() - new Date(abierta)) / 1000);
                if (faltan > 0) return err(res, 409, `Dedica un poco más a esta sesión antes de marcarla (${faltan} s)`, { code: 'PRONTO', faltan });
                await M.Progreso.updateOne({ usuario: req.usuario, cursoId: x.curso._id, [`${k}.completadaEn`]: { $exists: false } }, { $set: { [`${k}.completadaEn`]: new Date() } });
            }
            await M.Progreso.updateOne({ usuario: req.usuario, cursoId: x.curso._id }, { $set: set, ...extra });
            const p = await M.Progreso.findOne({ usuario: req.usuario, cursoId: x.curso._id }).lean();
            if ((p.dias || []).length > 450) await M.Progreso.updateOne({ _id: p._id }, { $set: { dias: [...p.dias].sort().slice(-400) } });   // ~13 meses: conserva rachas largas
            ok(res, { completada: !!p.lecciones?.[l.clave]?.completadaEn, ...pctDe(p, x.arbol) });
        } catch (e) { fallo(res, e, 'progreso'); }
    });

    app.post('/academy/cursos/:slug/sesiones/:clave/marcador', verificarToken, async (req, res) => {
        try {
            const s = await sesionPermitida(req, res); if (!s) return;
            const op = req.body?.activo === false ? { $pull: { marcadores: s.l.clave } } : { $addToSet: { marcadores: s.l.clave } };
            const p = await M.Progreso.findOneAndUpdate({ usuario: req.usuario, cursoId: s.x.curso._id }, op, { returnDocument: 'after', upsert: true }).lean();
            ok(res, { marcadores: p.marcadores });
        } catch (e) { fallo(res, e, 'marcador'); }
    });

    // Pregunta de comprobación dentro de una sesión: se corrige en el servidor
    app.post('/academy/cursos/:slug/sesiones/:clave/preguntas/:pid', verificarToken, async (req, res) => {
        try {
            if (lim.pregunta(req.usuario)) return err(res, 429, 'Vas muy rápido: piensa la respuesta 🙂');
            const s = await sesionPermitida(req, res); if (!s) return;
            const q = s.l.p.bloques.find(b => b.tipo === 'pregunta' && b.id === req.params.pid);
            if (!q) return err(res, 404, 'Pregunta no encontrada');
            const r = E.corregir({ ...q, tipo: q.formato }, req.body?.valor);
            const k = `preguntas.${q.id}`;
            await M.Progreso.updateOne({ usuario: req.usuario, cursoId: s.x.curso._id }, { $inc: { [`${k}.intentos`]: 1 }, ...(r.correcta ? { $set: { [`${k}.correcta`]: true } } : { $max: { [`${k}.correcta`]: false } }) }, { upsert: true });
            ok(res, { correcta: r.correcta, explicacion: r.correcta || req.body?.rendirse === true ? q.explicacion : '', revision: r.revision });
        } catch (e) { fallo(res, e, 'pregunta'); }
    });

    // Ejercicio de práctica superado en el navegador: cuenta para el progreso, NO para el certificado
    app.post('/academy/cursos/:slug/sesiones/:clave/ejercicios/:eid', verificarToken, async (req, res) => {
        try {
            if (lim.general(req.usuario)) return err(res, 429, 'Demasiadas peticiones');
            const s = await sesionPermitida(req, res); if (!s) return;
            const ej = s.l.p.bloques.find(b => b.tipo === 'ejercicio' && b.id === req.params.eid);
            if (!ej) return err(res, 404, 'Ejercicio no encontrado');
            const k = `ejercicios.${ej.id}`;
            const set = { $set: { [`${k}.verificacion`]: 'cliente', ...(req.body?.aprobado === true ? { [`${k}.aprobadoEn`]: new Date() } : {}) } };
            await M.Progreso.updateOne({ usuario: req.usuario, cursoId: s.x.curso._id }, { $inc: { [`${k}.intentos`]: 1 }, ...set }, { upsert: true });
            ok(res, { registrado: true, certificable: false });
        } catch (e) { fallo(res, e, 'ejercicio'); }
    });

    // ── Evaluación de módulo ────────────────────────────────────────────
    async function evaluacionDe(req, res) {
        const x = await contexto(req, req.params.slug);
        if (!x) { err(res, 404, 'Curso no encontrado'); return null; }
        const vigente = x.arbol.modPorClave.get(String(req.params.mod));
        let m = vigente;
        const intento = await M.Intento.findOne({ usuario: req.usuario, cursoId: x.curso._id, moduloClave: String(req.params.mod), estado: 'abierto' }).lean();
        if (intento?.evaluacionSnapshot) m = { clave: intento.moduloClave, p: { ...(m?.p || {}), evaluacion: intento.evaluacionSnapshot } };
        if (!m?.p.evaluacion?.preguntas?.length) { err(res, 404, 'Este módulo no tiene evaluación'); return null; }
        if (!x.acceso.tipo) { err(res, 402, 'Las evaluaciones son parte del curso completo', { code: 'BLOQUEADA' }); return null; }
        return { x, m, vigente, ev: m.p.evaluacion };
    }
    async function estadoEvaluacion(usuario, cursoId, m, ev) {
        const intentos = await M.Intento.find({ usuario, cursoId, moduloClave: m.clave }).sort({ inicio: -1 }).select('estado inicio expira nota aprobado fueraDeTiempo enviadoEn').lean();
        const usados = intentos.length;
        const abierto = intentos.find(i => i.estado === 'abierto' && new Date(i.expira) > new Date());
        const ultimo = intentos.find(i => i.estado !== 'abierto');
        const esperaHasta = ultimo && !ultimo.aprobado ? new Date(new Date(ultimo.enviadoEn || ultimo.inicio).getTime() + ev.esperaMin * 60e3) : null;
        const aprobado = intentos.some(i => i.aprobado);
        return { usados, restantes: Math.max(0, ev.intentosMax - usados), abierto: abierto ? String(abierto._id) : null, mejor: intentos.reduce((a, i) => Math.max(a, i.nota ?? 0), 0), aprobado,
            esperaHasta: esperaHasta && esperaHasta > new Date() ? esperaHasta : null, historial: intentos.slice(0, 10).map(i => ({ estado: i.estado, nota: i.nota, aprobado: i.aprobado, fecha: i.enviadoEn || i.inicio, fueraDeTiempo: i.fueraDeTiempo })) };
    }

    app.get('/academy/cursos/:slug/modulos/:mod/evaluacion', verificarToken, async (req, res) => {
        try {
            const s = await evaluacionDe(req, res); if (!s) return;
            ok(res, { evaluacion: { titulo: s.ev.titulo, preguntas: s.ev.preguntas.length, minutos: s.ev.minutos, notaAprobar: s.ev.notaAprobar, intentosMax: s.ev.intentosMax, esperaMin: s.ev.esperaMin }, estado: await estadoEvaluacion(req.usuario, s.x.curso._id, s.m, s.ev) });
        } catch (e) { fallo(res, e, 'evaluacion'); }
    });

    app.post('/academy/cursos/:slug/modulos/:mod/evaluacion/iniciar', verificarToken, async (req, res) => {
        try {
            const s = await evaluacionDe(req, res); if (!s) return;
            const { x, m } = s; let ev = s.ev;
            const base = { usuario: req.usuario, cursoId: x.curso._id, moduloClave: m.clave };
            // Intentos abiertos caducados: se cierran como enviados (sin respuestas = lo que haya)
            const caducados = await M.Intento.find({ ...base, estado: 'abierto', expira: { $lte: new Date(Date.now() - 60e3) } }).lean();
            for (const i of caducados) await cerrarIntento(i, i.respuestas || {}, x.curso, m, true);
            let abierto = await M.Intento.findOne({ ...base, estado: 'abierto' }).lean();
            if (!abierto) {
                ev = s.vigente?.p.evaluacion;
                if (!ev?.preguntas?.length) return err(res, 404, 'Este módulo ya no ofrece una evaluación');
                const st = await estadoEvaluacion(req.usuario, x.curso._id, m, ev);
                if (st.aprobado && req.body?.mejorar !== true) return err(res, 409, 'Ya aprobaste esta evaluación', { code: 'APROBADA' });
                if (st.restantes <= 0) return err(res, 409, 'No te quedan intentos para esta evaluación', { code: 'SIN_INTENTOS' });
                if (st.esperaHasta) return err(res, 409, `Repasa y vuelve a intentarlo a partir de las ${st.esperaHasta.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota' })}`, { code: 'ESPERA', esperaHasta: st.esperaHasta });
                try {
                    abierto = (await M.Intento.create({ ...base, version: x.curso.version, evaluacionSnapshot: ev, orden: E.barajar(ev.preguntas.map(q => q.id)), expira: new Date(Date.now() + ev.minutos * 60e3) })).toObject();
                } catch (e) { if (e.code !== 11000) throw e; abierto = await M.Intento.findOne({ ...base, estado: 'abierto' }).lean(); }
            }
            const fija = evaluacionIntento(abierto, x.curso, ev);
            ok(res, { intento: { id: String(abierto._id), expira: abierto.expira, respuestas: abierto.respuestas || {} }, preguntas: E.publicas(fija.preguntas, abierto.orden), evaluacion: { titulo: fija.titulo, notaAprobar: fija.notaAprobar } });
        } catch (e) { fallo(res, e, 'iniciar evaluacion'); }
    });

    function evaluacionIntento(intento, curso, actual) {
        if (intento.evaluacionSnapshot) return intento.evaluacionSnapshot;
        if (intento.version === curso.version && actual) return actual;
        throw Object.assign(new Error('La evaluación histórica requiere revisión del equipo; no se calificará con preguntas de otra versión.'), { status: 409, code: 'VERSION_EVALUACION' });
    }
    async function cerrarIntento(intento, respuestas, curso, m, caducado = false) {
        const ev = evaluacionIntento(intento, curso, m.p.evaluacion);
        // Corrección contra la versión fijada al iniciar.
        const preguntas = ev.preguntas.filter(q => intento.orden.includes(q.id));
        const limpias = Object.fromEntries(Object.entries(respuestas || {}).filter(([k]) => intento.orden.includes(k)).map(([k, v]) => [k, Array.isArray(v) ? v.slice(0, 10).map(x => String(x).slice(0, 200)) : String(v ?? '').slice(0, 5000)]));
        const fuera = caducado || Date.now() > new Date(intento.expira).getTime() + 30e3;
        const r = E.corregirIntento(preguntas, limpias);
        const aprobado = !fuera && !r.pendienteRevision && r.nota >= ev.notaAprobar;
        const fin = await M.Intento.findOneAndUpdate({ _id: intento._id, estado: 'abierto' },
            { $set: { estado: r.pendienteRevision ? 'revision' : 'enviado', enviadoEn: new Date(), respuestas: limpias, detalle: r.detalle, nota: fuera ? 0 : r.nota, aprobado, fueraDeTiempo: fuera, progresoPendiente: !r.pendienteRevision } }, { returnDocument: 'after' }).lean();
        if (!fin) return null;   // ya se había enviado (doble envío)
        if (!r.pendienteRevision) await PE.aplicar(M, fin);
        return fin;
    }

    app.post('/academy/cursos/:slug/modulos/:mod/evaluacion/enviar', verificarToken, async (req, res) => {
        try {
            const s = await evaluacionDe(req, res); if (!s) return;
            const id = String(req.body?.intento || '');
            if (!/^[a-f\d]{24}$/i.test(id)) return err(res, 400, 'Falta el intento');
            const intento = await M.Intento.findOne({ _id: id, usuario: req.usuario, cursoId: s.x.curso._id, moduloClave: s.m.clave }).lean();
            if (!intento) return err(res, 404, 'Intento no encontrado');
            if (intento.estado !== 'abierto') { await PE.aplicar(M, intento); return ok(res, { resultado: { nota: intento.nota, aprobado: intento.aprobado, estado: intento.estado }, repetido: true }); }
            const fin = await cerrarIntento(intento, req.body?.respuestas || {}, s.x.curso, s.m);
            if (!fin) { const i = await M.Intento.findById(id).lean(); return ok(res, { resultado: { nota: i.nota, aprobado: i.aprobado, estado: i.estado }, repetido: true }); }
            // Solo se dice qué preguntas fallaron, no la respuesta correcta (las preguntas se reutilizan en otros intentos)
            const correccion = Object.fromEntries(Object.entries(fin.detalle || {}).map(([k, v]) => [k, v.revision ? 'revision' : v.correcta ? 'bien' : 'mal']));
            ok(res, { resultado: { nota: fin.nota, aprobado: fin.aprobado, estado: fin.estado, fueraDeTiempo: fin.fueraDeTiempo, notaAprobar: evaluacionIntento(intento, s.x.curso, s.ev).notaAprobar, correccion }, estado: await estadoEvaluacion(req.usuario, s.x.curso._id, s.m, s.ev) });
        } catch (e) { fallo(res, e, 'enviar evaluacion'); }
    });

    // Guardado parcial de respuestas (si se cierra la pestaña no se pierde lo escrito)
    app.put('/academy/cursos/:slug/modulos/:mod/evaluacion/borrador', verificarToken, async (req, res) => {
        try {
            const id = String(req.body?.intento || '');
            if (!/^[a-f\d]{24}$/i.test(id)) return err(res, 400, 'Falta el intento');
            const resp = req.body?.respuestas && typeof req.body.respuestas === 'object' ? req.body.respuestas : {};
            const limpias = Object.fromEntries(Object.entries(resp).slice(0, 100).map(([k, v]) => [String(k).slice(0, 40), Array.isArray(v) ? v.slice(0, 10).map(x => String(x).slice(0, 200)) : String(v ?? '').slice(0, 5000)]));
            const r = await M.Intento.updateOne({ _id: id, usuario: req.usuario, estado: 'abierto', expira: { $gt: new Date() } }, { $set: { respuestas: limpias } });
            ok(res, { guardado: r.modifiedCount > 0 || r.matchedCount > 0 });
        } catch (e) { fallo(res, e, 'borrador evaluacion'); }
    });

    // ── Proyectos ───────────────────────────────────────────────────────
    app.post('/academy/cursos/:slug/entregas', verificarToken, async (req, res) => {
        try {
            if (lim.incidencia(req.usuario)) return err(res, 429, 'Espera un momento antes de volver a entregar');
            const x = await contexto(req, req.params.slug);
            if (!x) return err(res, 404, 'Curso no encontrado');
            if (!x.acceso.tipo) return err(res, 402, 'Los proyectos son parte del curso completo', { code: 'BLOQUEADA' });
            const mod = String(req.body?.modulo || '');
            if (mod === 'final' ? !x.curso.p.proyectoFinal : !x.arbol.modPorClave.get(mod)?.p.proyecto) return err(res, 404, 'Ese proyecto no existe');
            const url = String(req.body?.url || '').trim().slice(0, 500);
            if (url) { try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) throw 0; } catch (_) { return err(res, 400, 'El enlace debe empezar por https://'); } }
            const texto = String(req.body?.texto || '').slice(0, 6000), codigo = String(req.body?.codigo || '').slice(0, 60000);
            if (!url && !codigo.trim()) return err(res, 400, 'Incluye el enlace a tu proyecto o tu código');
            if (await M.Entrega.exists({ usuario: req.usuario, cursoId: x.curso._id, moduloClave: mod, estado: { $in: ['pendiente', 'aprobada'] } })) return err(res, 409, 'Ya tienes una entrega pendiente o aprobada de este proyecto');
            await M.Entrega.init(); // esperar el índice antes de admitir escrituras nuevas
            let e;
            try { e = await M.Entrega.create({ usuario: req.usuario, cursoId: x.curso._id, cursoSlug: x.curso.slug, moduloClave: mod, url, texto, codigo, activaUnica: true }); }
            catch (e) { if (e.code === 11000) return err(res, 409, 'Ya tienes una entrega pendiente o aprobada de este proyecto'); throw e; }
            ok(res, { entrega: { id: String(e._id), estado: e.estado, fecha: e.fecha } });
        } catch (e) { fallo(res, e, 'entrega'); }
    });

    // ── Certificados ────────────────────────────────────────────────────
    app.post('/academy/cursos/:slug/certificado', verificarToken, async (req, res) => {
        try {
            const x = await contexto(req, req.params.slug);
            if (!x) return err(res, 404, 'Curso no encontrado');
            const previo = await M.Certificado.findOne({ usuario: req.usuario, cursoId: x.curso._id, revocado: false }).lean();
            if (previo) return ok(res, { certificado: { codigo: previo.codigo }, repetido: true });
            const entregas = await M.Entrega.find({ usuario: req.usuario, cursoId: x.curso._id }).lean();
            const st = E.estadoCertificado({ cursoP: x.curso.p, modulos: x.arbol.modulos, lecciones: x.arbol.lecciones, progreso: x.progreso, entregas });
            if (!st.cumple) return err(res, 409, 'Aún no cumples los requisitos del certificado', { code: 'REQUISITOS', faltan: st.faltan });
            const u = await Usuario.findOne({ usuario: req.usuario }).select('usuario nombre').lean();
            const datos = { codigo: C.codigo(), usuario: req.usuario, nombre: String(u?.nombre || req.usuario).slice(0, 80), cursoId: x.curso._id, cursoSlug: x.curso.slug, cursoTitulo: x.curso.p.titulo, version: x.curso.version, nota: r1(st.nota), horas: x.curso.p.duracionHoras, emitido: new Date() };
            datos.firma = C.firmar(datos, env);
            try { await M.Certificado.create(datos); }
            catch (e) { if (e.code !== 11000) throw e; const c = await M.Certificado.findOne({ usuario: req.usuario, cursoId: x.curso._id, revocado: false }).lean(); return ok(res, { certificado: { codigo: c.codigo }, repetido: true }); }
            avisar(req.usuario, 'Academy', `🏅 ¡Felicidades! Obtuviste el certificado de «${x.curso.p.titulo}» (código ${datos.codigo}).`);
            logger.info(`[academy] certificado ${datos.codigo} para @${req.usuario} (${x.curso.slug}, ${datos.nota} %)`);
            ok(res, { certificado: { codigo: datos.codigo, nota: datos.nota, emitido: datos.emitido } });
        } catch (e) { fallo(res, e, 'certificado'); }
    });

    app.get('/academy/certificados/:codigo', async (req, res) => {
        try {
            const codigo = String(req.params.codigo || '').toUpperCase();
            if (!C.valido(codigo)) return err(res, 404, 'Código no válido');
            const c = await M.Certificado.findOne({ codigo }).lean();
            if (!c) return err(res, 404, 'No existe ningún certificado con ese código');
            ok(res, { certificado: { codigo: c.codigo, usuario: c.usuario, nombre: c.nombre, curso: c.cursoTitulo, cursoSlug: c.cursoSlug, nota: c.nota, horas: c.horas, emitido: c.emitido, version: c.version, revocado: c.revocado, motivoRevocado: c.revocado ? c.motivoRevocado : '', autentico: C.verificar(c, env) }, aviso: C.AVISO });
        } catch (e) { fallo(res, e, 'verificar certificado'); }
    });

    app.put('/academy/certificados/:codigo/visible', verificarToken, async (req, res) => {
        try {
            const r = await M.Certificado.findOneAndUpdate({ codigo: String(req.params.codigo).toUpperCase(), usuario: req.usuario, revocado: false }, { $set: { visible: req.body?.visible === true } }, { returnDocument: 'after' }).lean();
            if (!r) return err(res, 404, 'Certificado no encontrado');
            ok(res, { visible: r.visible });
        } catch (e) { fallo(res, e, 'visible'); }
    });

    app.get('/academy/perfil/:usuario/certificados', async (req, res) => {
        try {
            const usuario = String(req.params.usuario || '').toLowerCase();
            if (!/^[a-z0-9_.-]{3,20}$/.test(usuario)) return ok(res, { certificados: [] });
            const certs = await M.Certificado.find({ usuario, visible: true, revocado: false }).select('-_id codigo cursoTitulo cursoSlug nota emitido').sort({ emitido: -1 }).limit(30).lean();
            ok(res, { certificados: certs });
        } catch (e) { fallo(res, e, 'perfil certificados'); }
    });

    // ── Nexa Academy ───────────────────────────────────────────────────
    app.post('/academy/tutor', verificarToken, async (req, res) => {
        try {
            const b = req.body || {};
            Ayuda.cuidar(req, res, req.usuario);   // una emergencia nunca se queda sin el número
            // Respuesta de ayuda de Nexa: antes del curso, el cupo, los límites y la IA (modulos/nexus/ayuda.js)
            if (Ayuda.contestar({ body: Ayuda.deAcademy(b), ip: req.ip }, { set: (k, v) => res.set(k, v), json: d => ok(res, d) }, req.usuario)) return;
            const x = await contexto(req, b.curso);
            if (!x) return err(res, 404, 'Curso no encontrado');
            if (await Grupos.frena(req, req.usuario, { Usuario, logger })) return err(res, 429, Agotada.texto('cuentas'), { code: Agotada.CODE });   // muchas cuentas nuevas de una misma persona
            let leccion = null, modulo = null;
            if (b.sesion) {
                const hit = x.arbol.porClave.get(String(b.sesion));
                if (!hit || !x.puedeVer(hit.l.clave)) return err(res, 402, 'Nexa te ayuda con las sesiones a las que tienes acceso', { code: 'BLOQUEADA' });
                leccion = hit.l.p; modulo = x.arbol.modPorClave.get(hit.l.moduloClave);
            }
            const temario = x.arbol.lecciones.slice(0, 160).map(l => `${l.clave}: ${l.p.titulo}`).join('\n');
            const r = await tutor.preguntar({ usuario: req.usuario, curso: x.curso, modulo, leccion, ejercicioId: b.ejercicio ? String(b.ejercicio).slice(0, 40) : null, modo: String(b.modo || 'explicar'), pregunta: b.pregunta, codigo: b.codigo, error: b.error, nivelPista: Number(b.nivelPista) || 1, progreso: x.progreso, temario, contexto: b.contexto });
            // Analítica: solo cuántas consultas hubo por sesión (nunca el texto). Solo respuestas servidas.
            const claveNx = b.sesion && x.arbol.porClave.has(String(b.sesion)) ? String(b.sesion) : '_curso';
            M.Progreso.updateOne({ usuario: req.usuario, cursoId: x.curso._id }, { $inc: { [`nexus.${claveNx}`]: 1 }, $addToSet: { dias: L.hoy(new Date(), Number.isInteger(x.progreso?.tz) ? x.progreso.tz : 0) } }, { upsert: true }).catch(() => {});
            ok(res, { texto: r.texto, fuente: r.fuente, cuota: await nexusCuota.cuota(req.usuario).catch(() => null) });
        } catch (e) { fallo(res, e, 'tutor'); }
    });

    // ── Gamificación educativa (XP, nivel, racha, logros, repaso) ───────
    // Derivada del progreso real; los XP no son dinero ni se convierten en Lurs.
    app.get('/academy/logros', verificarToken, async (req, res) => {
        try {
            const progs = await M.Progreso.find({ usuario: req.usuario }).select('cursoId lecciones ejercicios preguntas evaluaciones dias tz actualizado').sort({ actualizado: -1 }).lean();
            // Zona horaria: la guardada con su progreso (la elige el servidor, no cada petición)
            const tzGuardada = progs.find(p => Number.isInteger(p.tz))?.tz;
            const g = L.calcular(progs, { tz: Number.isInteger(tzGuardada) ? tzGuardada : L.tzValida(parseInt(req.query?.tz, 10)) });
            // Repaso: preguntas falladas y ejercicios con varios intentos sin superar, de cursos que puede ver
            const repaso = [];
            const cursos = await M.Curso.find({ _id: { $in: progs.map(p => p.cursoId) }, ...A.filtroVisible(env) }).lean();
            for (const c of cursos) {
                if (repaso.length >= 6) break;
                const p = progs.find(x => String(x.cursoId) === String(c._id)); if (!p) continue;
                const arbol = await contenido.publicado(c);
                for (const l of arbol.lecciones) {
                    const falla = l.p.bloques.filter(b => (b.tipo === 'pregunta' && p.preguntas?.[b.id]?.correcta === false) || (b.tipo === 'ejercicio' && !p.ejercicios?.[b.id]?.aprobadoEn && (p.ejercicios?.[b.id]?.intentos || 0) >= 3)).length;
                    if (falla) repaso.push({ curso: c.slug, clave: l.clave, titulo: l.p.titulo, pendientes: falla });
                    if (repaso.length >= 6) break;
                }
            }
            ok(res, { ...g, repaso: repaso.slice(0, 6) });
        } catch (e) { fallo(res, e, 'logros'); }
    });

    // ── Incidencias ─────────────────────────────────────────────────────
    app.post('/academy/incidencias', verificarToken, async (req, res) => {
        try {
            if (lim.incidencia(req.usuario)) return err(res, 429, 'Espera un momento');
            const mensaje = String(req.body?.mensaje || '').trim().slice(0, 2000);
            if (mensaje.length < 10) return err(res, 400, 'Cuéntanos un poco más (mínimo 10 caracteres)');
            const tipo = ['contenido', 'ejecucion', 'pago', 'acceso', 'certificado', 'otro'].includes(req.body?.tipo) ? req.body.tipo : 'otro';
            if ((await M.Incidencia.countDocuments({ usuario: req.usuario, estado: 'abierta' })) >= 10) return err(res, 409, 'Ya tienes varias incidencias abiertas: te responderemos pronto');
            const i = await M.Incidencia.create({ usuario: req.usuario, cursoSlug: String(req.body?.curso || '').slice(0, 60), leccion: String(req.body?.sesion || '').slice(0, 40), tipo, mensaje });
            ok(res, { incidencia: { id: String(i._id), estado: i.estado } });
        } catch (e) { fallo(res, e, 'incidencia'); }
    });

    // ── Archivos privados ───────────────────────────────────────────────
    // Renovar URLs sin contar vistas ni modificar el progreso.
    app.get('/academy/cursos/:slug/sesiones/:clave/media', async (req, res) => {
        try {
            if (lim.general(usuarioOpcional(req) || req.ip)) return err(res, 429, 'Demasiadas peticiones');
            const x = await contexto(req, req.params.slug);
            const l = x?.arbol.porClave.get(String(req.params.clave))?.l;
            if (!l) return err(res, 404, 'Sesión no encontrada');
            if (!x.puedeVer(l.clave)) return err(res, 402, 'Acceso a la sesión no disponible');
            res.setHeader('Cache-Control', 'private, no-store');
            ok(res, { sesion: contenido.paraEstudiante(l, { usuario: x.usuario, api: api(req), vinculo: x.gratis.has(l.clave) ? '' : media.vincular(req, res, x.usuario) }) });
        } catch (e) { fallo(res, e, 'renovar media'); }
    });
    async function permitirMedia(d, m) {
        const curso = await M.Curso.findOne({ slug: m.cursoSlug, p: { $ne: null }, version: { $gt: 0 }, ...(A.modoPrueba(env) ? {} : { prueba: { $ne: true } }) }).select('_id estado').lean();
        if (!curso) return false;
        const [u0, adq] = await Promise.all([
            Usuario.findOne({ usuario: d.u }).select('usuario academyHasta suspendido').lean(),
            M.Adquisicion.findOne({ usuario: d.u, cursoId: curso._id }).lean()
        ]);
        if (!u0 || u0.suspendido) return false;
        const u = await conNegocio(u0, adq);
        return curso.estado === 'publicado' ? !!A.accesoCurso({ u, adquisicion: adq }).tipo : adq?.estado === 'activa';
    }
    app.get('/academy/media/:id', (req, res) => media.servir(req, res, permitirMedia).catch(e => fallo(res, e, 'media')));

    // ── Páginas públicas (SEO, preparado): solo metadatos, nunca contenido de pago ni de prueba ──
    app.get('/academy/publico/cursos', async (req, res) => {
        try {
            const cursos = await M.Curso.find({ estado: 'publicado', p: { $ne: null }, prueba: { $ne: true }, 'p.seo.indexable': true }).lean();
            const out = [];
            for (const c of cursos) {
                const arbol = await contenido.publicado(c);
                out.push({ slug: c.slug, titulo: c.p.titulo, descripcion: c.p.seo?.descripcion || c.p.subtitulo, lenguaje: c.p.lenguajeNombre, dificultad: c.p.dificultad, duracionHoras: c.p.duracionHoras, actualizado: c.publicadoEn,
                    temario: arbol.modulos.map(m => ({ titulo: m.p.titulo, sesiones: arbol.lecciones.filter(l => l.moduloClave === m.clave).map(l => l.p.titulo) })) });
            }
            res.setHeader('Cache-Control', 'public, max-age=600');
            ok(res, { cursos: out });
        } catch (e) { fallo(res, e, 'publico'); }
    });

    // Reservas de compra interrumpidas: se resuelven solas (entregar si se cobró, liberar si no)
    const t = setInterval(() => compras.recuperar().catch(e => logger.warn(`[academy] recuperar: ${e.message}`)), 60e3);
    t.unref?.();
    let conciliandoProgreso = false;
    const progresoTimer = setInterval(async () => {
        if (conciliandoProgreso) return;
        conciliandoProgreso = true;
        try { await PE.recuperar(M, logger); } catch (e) { logger.warn('[academy] recuperar progreso: '+e.message); } finally { conciliandoProgreso = false; }
    }, 60e3); progresoTimer.unref?.();
    const limpieza = setInterval(() => contenido.limpiarAbandonadas().catch(e => logger.warn('[academy] limpiar generaciones: ' + e.message)), 6 * 3600e3); limpieza.unref?.();

    return { catalogo, compras, contenido, media, alRevertirCompra: tx => compras.alRevertirCompra(tx) };
}

module.exports = { registrar };
