/**
 * Lurveta Academy · analítica administrativa (Academy Analytics) y recomendaciones (Nexus Analytics).
 *
 * Solo datos reales que ya existen en MongoDB: academy_progreso (incluidos turno/seg/dias/nexus de la
 * experiencia por turnos), academy_adquisiciones, live_transacciones (tipo «curso»), academy_intentos y
 * el contenido publicado. No se inventa nada: cuando una métrica no tiene datos se devuelve null y se
 * explica en «faltan». Las recomendaciones exigen un tamaño de muestra mínimo y lo muestran.
 *
 * Esta analítica LEE la economía; no la modifica (ni saldos, ni transacciones, ni contabilidad).
 */
'use strict';

const Turnos = require('../../public/academy/turnos-modelo');
const A = require('./acceso');
const Vigencias = require('../vigenciasPremium');
const LIMITE_COHORTE = 2000, LIMITE_MOVIMIENTOS = 20000;
async function acotar(query, limite, mensaje) { const filas = await query.limit(limite + 1).lean(); if (filas.length > limite) throw Object.assign(new Error(mensaje), { status: 413 }); return filas; }

const DIA = 864e5;
const MUESTRA_MIN = 10;                 // por debajo, no se recomienda nada
const ACTIVO_DIAS = 7, ABANDONO_DIAS = 30;
const MADURA_DIAS = 3;                  // una apertura cuenta para la retención cuando ya tuvo tiempo de completarse
const pct = (a, b) => (b ? Math.round(a / b * 1000) / 10 : null);
const media = arr => (arr.length ? Math.round(arr.reduce((s, x) => s + x, 0) / arr.length) : null);
const mediana = arr => { if (!arr.length) return null; const o = [...arr].sort((a, b) => a - b), m = o.length >> 1; return Math.round(o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2); };

/**
 * Estado de un estudiante en un curso a partir de su progreso. Pura.
 * «limiteGratis»: terminó todo lo gratuito y no tiene acceso de pago; no es un abandono del curso.
 */
function estadoEstudiante(p, totalLecciones, ahora = Date.now(), { gratis = null, conAcceso = true, claves = null } = {}) {
    const L = p.lecciones || {};
    // Solo cuentan las sesiones que existen hoy en el curso (una sesión retirada no completa el curso)
    const hechas = (claves ? claves.filter(k => L[k]?.completadaEn) : Object.values(L).filter(l => l?.completadaEn)).length;
    if (totalLecciones && hechas >= totalLecciones) return 'completado';
    if (!conAcceso && gratis && gratis.size && [...gratis].every(k => L[k]?.completadaEn)) return 'limiteGratis';
    const dias = (ahora - new Date(p.actualizado || p.iniciado || 0).getTime()) / DIA;
    if (dias <= ACTIVO_DIAS) return 'activo';
    if (dias <= ABANDONO_DIAS) return 'inactivo';
    return 'abandono';
}

/** Tipo de acceso de un estudiante a ESTE curso: compra · cortesia · suspendida · premium · reembolsada · gratis. Pura. */
function accesoDe(adq, u, ahora = Date.now()) {
    if (adq?.estado === 'activa') return adq.origen === 'cortesia' ? 'cortesia' : 'compra';
    if (adq?.estado === 'suspendida' || adq?.estado === 'reembolsoPendiente') return 'suspendida';   // acceso.js lo retira mientras se revisa
    if (u?.academyHasta && new Date(u.academyHasta).getTime() > ahora) return 'premium';
    if (adq?.estado === 'reembolsada' && (adq.cambios || []).some(c => c.estado === 'reembolsada')) return 'reembolsada';
    return 'gratis';
}
/** Fecha de la PRIMERA activación por compra (no cortesía) según el historial. */
const primeraCompra = adq => { const c = (adq?.cambios || []).filter(x => x.estado === 'activa' && x.nota === 'compra').map(x => new Date(x.fecha).getTime()).sort((a, b) => a - b)[0]; return c ?? (adq?.origen === 'compra' && adq.activadaEn ? new Date(adq.activadaEn).getTime() : null); };
const primeraApertura = p => Math.min(...Object.values(p.lecciones || {}).map(l => (l?.abiertaEn ? new Date(l.abiertaEn).getTime() : Infinity)));

/** Recomendaciones con evidencia. Pura: recibe las tablas ya calculadas. */
function recomendar({ embudo, ejercicios, preguntas, estancamiento, nexus, turnosPor }) {
    const r = [];
    for (const s of embudo) {
        if (s.maduras < MUESTRA_MIN) continue;   // solo aperturas con más de unos días: quien la abrió hoy aún no la ha «perdido»
        const ret = s.retencionMadura;
        if (ret != null && ret < 50) {
            const est = estancamiento.find(e => e.clave === s.clave && e.turno != null);
            const conTurno = est && est.n >= MUESTRA_MIN;
            r.push({ tipo: 'retencion', prioridad: 100 - ret, sesion: s.clave, n: s.maduras,
                texto: `«${s.titulo}» la completa solo el ${ret} % de quienes la abrieron hace más de ${MADURA_DIAS} días.${conTurno ? ` El turno más avanzado donde más se detienen es el ${est.turno + 1} (${est.etiqueta}): ${est.n} de ${est.total}.` : ''} Revisa ese tramo: divídelo o añade un ejemplo intermedio.` });
        }
    }
    for (const e of ejercicios) {
        if (e.intentaron < MUESTRA_MIN) continue;
        if (e.tasaFallo >= 60) r.push({ tipo: 'ejercicio', prioridad: e.tasaFallo, sesion: e.sesion, n: e.intentaron,
            texto: `Según las prácticas autodeclaradas (no certificables), el ejercicio «${e.titulo}» (${e.sesion}) no lo supera el ${e.tasaFallo} % de quienes lo intentan (media de ${e.intentosMedios} intentos). Añade una pista intermedia o un ejemplo previo más cercano.` });
    }
    for (const q of preguntas) {
        if (q.estudiantes < MUESTRA_MIN) continue;
        if (q.aciertoPrimera != null && q.aciertoPrimera < 50) r.push({ tipo: 'explicacion', prioridad: 100 - q.aciertoPrimera, sesion: q.sesion, n: q.estudiantes,
            texto: `La pregunta ${q.id} (${q.sesion}) solo la acierta a la primera el ${q.aciertoPrimera} % de quienes la intentan (${q.intentosMedios} intentos de media). La explicación previa probablemente necesita otro ejemplo.` });
    }
    for (const x of nexus) {
        if (x.abiertas < MUESTRA_MIN) continue;
        const ratio = x.estudiantes / x.abiertas;   // personas, no mensajes: un estudiante con muchas preguntas no infla la señal
        if (ratio >= 0.3) r.push({ tipo: 'dudas', prioridad: Math.round(ratio * 60), sesion: x.clave, n: x.abiertas,
            texto: `En «${x.titulo}», ${x.estudiantes} de ${x.abiertas} estudiantes (${Math.round(ratio * 100)} %) recurrieron a NEXUS (${x.consultas} consultas en total). Es un concepto que genera dudas: refuérzalo en el texto.` });
    }
    for (const e of estancamiento) {
        const t = turnosPor.get(e.clave)?.[e.turno];
        if (e.n >= MUESTRA_MIN && e.turno != null && t?.tipo === 'animacion') r.push({ tipo: 'animacion', prioridad: 40, sesion: e.clave, n: e.n,
            texto: `${e.n} estudiantes se quedaron en la animación de «${e.titulo}». Puede ser larga o poco clara: acórtala o añade pausas «esperar».` });
    }
    return r.sort((a, b) => b.prioridad - a.prioridad).slice(0, 20);
}

function crear({ M, Usuario, LiveTx, contenido, planesAcademy = [] }) {
    /**
     * @param {{ slug: string, modulo?: string, leccion?: string, desde?: Date, hasta?: Date }} f
     *   El periodo filtra las compras y transacciones por fecha y, en lo educativo, la cohorte de
     *   estudiantes que EMPEZARON el curso dentro del periodo.
     */
    async function calcular(f) {
        const curso = await M.Curso.findOne({ slug: f.slug }).lean();
        if (!curso || !curso.p) return null;
        const arbol = await contenido.publicado(curso);
        const desde = f.desde || new Date(0), hasta = f.hasta || new Date();
        const enPeriodo = { $gte: desde, $lte: hasta };
        const faltan = [];
        const ahora = Date.now();
        const claves = arbol.lecciones.map(l => l.clave), total = claves.length;
        const lecPorMod = new Map(arbol.modulos.map(m => [m.clave, arbol.lecciones.filter(l => l.moduloClave === m.clave)]));
        const maduraDesde = ahora - MADURA_DIAS * DIA;
        const madura = e => e?.abiertaEn && new Date(e.abiertaEn).getTime() < maduraDesde;

        // ── Comercial ───────────────────────────────────────────────────
        // Cobros: live_transacciones (una por compra, ref única; «revertida» al reembolsar).
        // Reembolsos: el historial de la adquisición (un pago fallido antes de cobrar queda «reembolsada»
        // SIN entrada en el historial: no es un reembolso y no se cuenta).
        const [adqsTodas, tx, premiumAcademy, todos] = await Promise.all([
            acotar(M.Adquisicion.find({ cursoId: curso._id }).select('usuario estado origen fecha activadaEn cambios'), LIMITE_MOVIMIENTOS, 'Demasiadas adquisiciones para calcular en memoria; requiere analítica agregada'),
            acotar(LiveTx.find({ tipo: 'curso', planId: `curso:${curso.slug}`, fecha: enPeriodo }).select('usuario monedas estado fecha'), LIMITE_MOVIMIENTOS, 'Reduce el intervalo de transacciones'),
            Usuario.countDocuments({ academyHasta: { $gt: new Date() } }),
            acotar(M.Progreso.find({ cursoId: curso._id, iniciado: enPeriodo }).select('usuario lecciones ejercicios preguntas evaluaciones dias nexus ultima iniciado actualizado'), LIMITE_COHORTE, 'Reduce el intervalo de la cohorte para obtener estadísticas completas'),
        ]);
        // Un documento de progreso sin ninguna sesión abierta (p. ej. creado por un marcador) no es un estudiante del curso
        const progs = todos.filter(p => Number.isFinite(primeraApertura(p)));
        const nombres = progs.map(p => p.usuario);
        const [usuarios, planes] = await Promise.all([
            Usuario.find({ usuario: { $in: nombres } }).select('usuario academyHasta').lean(),
            nombres.length ? acotar(LiveTx.find({ tipo: 'plan', estado: { $ne: 'revertida' }, acreditada: { $ne: false }, $or: [{ usuario: { $in: nombres }, destinatario: { $in: ['', null] } }, { destinatario: { $in: nombres } }] }).select('usuario destinatario planId planDias planAcademy metodo monedas usd fecha'), LIMITE_MOVIMIENTOS, 'Reduce la cohorte: demasiados pases históricos') : [],
        ]);
        const uPor = new Map(usuarios.map(u => [u.usuario, u])), adqPor = new Map(adqsTodas.map(a => [a.usuario, a]));
        // ¿Tenía Premium con Academy en el instante t? (cada pase cubre al menos sus días desde que se pagó)
        // (aproximación por defecto: un pase comprado antes de que venciera otro alarga el periodo; aquí se cuenta solo su propia duración)
        const planesPorUsuario = new Map();
        for (const x of planes) {
            const u = x.destinatario || x.usuario, t = new Date(x.fecha).getTime();
            if (!Number.isFinite(t)) continue;
            const arr = planesPorUsuario.get(u) || [];
            const d = Vigencias.datos(x); if (!d) continue;
            arr.push({ inicio: t, dias: d.dias, academy: d.academy });
            planesPorUsuario.set(u, arr);
        }
        for (const arr of planesPorUsuario.values()) {
            arr.sort((a, b) => a.inicio - b.inicio);
            let hasta = 0;
            for (const x of arr) { hasta = Math.max(hasta, x.inicio) + x.dias * DIA; x.hasta = hasta; }
        }
        const premiumEn = (usuario, t) => (planesPorUsuario.get(usuario) || []).some(x => x.academy && x.inicio <= t && t <= x.hasta);
        const primerPremium = usuario => planesPorUsuario.get(usuario)?.find(x => x.academy)?.inicio ?? null;
        const dentro = d => { const t = new Date(d).getTime(); return t >= desde.getTime() && t <= hasta.getTime(); };
        const txValidas = tx.filter(t => t.estado !== 'revertida');
        const eventos = adqsTodas.flatMap(a => (a.cambios || []).map(c => ({ ...c, usuario: a.usuario }))).filter(c => dentro(c.fecha));
        const accesos = { compra: 0, cortesia: 0, suspendida: 0, premium: 0, reembolsada: 0, gratis: 0 };
        const accesoPor = new Map(progs.map(p => { const a = accesoDe(adqPor.get(p.usuario), uPor.get(p.usuario), ahora); accesos[a]++; return [p.usuario, a]; }));
        // Conversión: base = quienes EMPEZARON sin acceso de pago (primera apertura antes de cualquier compra y sin
        // Premium con Academy en ese momento). Convertido por compra = compró después y la compra sigue vigente.
        // Quien compró y luego fue reembolsado no cuenta como convertido; quien pasó a Premium se informa aparte.
        let base = 0, porCompra = 0, porPremium = 0, reembolsados = 0, directos = 0, premiumInicio = 0, sinFecha = 0;
        for (const p of progs) {
            const a = adqPor.get(p.usuario), acc = accesoPor.get(p.usuario);
            if (acc === 'cortesia') continue;
            const abre = primeraApertura(p), compra = primeraCompra(a);
            if (compra != null && compra <= abre) { directos++; continue; }
            if (premiumEn(p.usuario, abre)) { premiumInicio++; continue; }
            if (acc === 'premium' && primerPremium(p.usuario) == null) { sinFecha++; continue; }   // Premium sin pase registrado (p. ej. concedido a mano): no se puede fechar
            base++;
            if (compra != null && (acc === 'compra' || acc === 'suspendida')) porCompra++;
            else if (compra != null && acc === 'reembolsada') reembolsados++;
            else { const pp = primerPremium(p.usuario); if (pp != null && pp > abre) porPremium++; }
        }
        if (sinFecha) faltan.push(`${sinFecha} estudiante(s) con Premium sin un pase registrado: quedan fuera de la conversión porque no se sabe desde cuándo lo tienen.`);
        const comercial = {
            compradoresUnicos: new Set(tx.map(t => t.usuario)).size,
            comprasCobradas: tx.length,
            comprasEfectivas: txValidas.length,
            reembolsos: eventos.filter(e => e.estado === 'reembolsada').length,
            suspensiones: eventos.filter(e => e.estado === 'suspendida').length,
            cortesias: eventos.filter(e => e.estado === 'activa' && e.nota === 'cortesía').length,
            ingresosUC: txValidas.reduce((s, t) => s + (t.monedas || 0), 0),
            ingresosBrutosUC: tx.reduce((s, t) => s + (t.monedas || 0), 0),
            transacciones: txValidas.length, revertidas: tx.length - txValidas.length,
            premiumAcademyVigentes: premiumAcademy,
            accesos,
            estudiantesGratis: accesos.gratis,
            conversion: { base, convertidos: porCompra, pct: pct(porCompra, base), aPremium: porPremium, pctPremium: pct(porPremium, base), reembolsados, compraDirecta: directos, premiumDesdeInicio: premiumInicio },
        };
        if (comercial.comprasCobradas && !progs.length) faltan.push('Hay compras en el periodo pero ningún estudiante de la cohorte: la cohorte se filtra por la fecha en que empezó el curso.');

        // ── Filtros de contenido ────────────────────────────────────────
        const lecciones = arbol.lecciones.filter(l => (!f.modulo || l.moduloClave === f.modulo) && (!f.leccion || l.clave === f.leccion));
        const turnosPor = new Map(arbol.lecciones.map(l => [l.clave, Turnos.construir(l.p)]));
        const modulosF = arbol.modulos.filter(m => !f.modulo || m.clave === f.modulo);

        // ── Educativo ───────────────────────────────────────────────────
        const estados = { activo: 0, inactivo: 0, abandono: 0, completado: 0, limiteGratis: 0 };
        const gratisSet = A.gratuitas(curso.p, arbol.modulos, arbol.lecciones);
        progs.forEach(p => { const acc = accesoPor.get(p.usuario); estados[estadoEstudiante(p, total, ahora, { gratis: gratisSet, conAcceso: acc === 'compra' || acc === 'cortesia' || acc === 'premium', claves })]++; });
        const segs = [], pcts = [];
        let sesionesCompletadas = 0, modulosCompletados = 0, consultasNexus = 0;
        for (const p of progs) {
            const L = p.lecciones || {};
            for (const l of lecciones) { const e = L[l.clave]; if (e?.completadaEn) sesionesCompletadas++; if (e?.completadaEn && e?.seg > 0) segs.push(Math.min(e.seg, 4 * 3600)); }
            pcts.push(total ? claves.filter(k => L[k]?.completadaEn).length / total * 100 : 0);
            for (const m of modulosF) { const ls = lecPorMod.get(m.clave); if (ls.length && ls.every(l => L[l.clave]?.completadaEn)) modulosCompletados++; }
            consultasNexus += Object.values(p.nexus || {}).reduce((s, n) => s + (Number(n) || 0), 0);
        }
        if (!segs.length) faltan.push('Tiempo por sesión: aún no hay sesiones completadas con tiempo registrado (se mide desde la experiencia por turnos).');
        const cohorte = new Set(nombres);
        const intentos = (await acotar(M.Intento.find({ cursoId: curso._id, estado: { $ne: 'abierto' }, usuario: { $in: nombres }, ...(f.modulo ? { moduloClave: f.modulo } : {}) }).select('usuario nota aprobado'), LIMITE_MOVIMIENTOS, 'Reduce la cohorte: demasiados intentos de evaluación')).filter(i => cohorte.has(i.usuario));
        const educativo = {
            registrados: progs.length, iniciados: progs.length, sinActividad: todos.length - progs.length, estados,
            regresan: progs.filter(p => new Set(p.dias || []).size >= 2).length,
            sesionesCompletadas, modulosCompletados, cursosCompletados: estados.completado,
            tiempoMedioSesionSeg: mediana(segs), muestraTiempo: segs.length,
            progresoMedioPct: media(pcts),
            evaluaciones: { intentos: intentos.length, aprobados: intentos.filter(i => i.aprobado).length, notaMedia: media(intentos.filter(i => i.nota != null).map(i => i.nota)), estudiantes: new Set(intentos.map(i => i.usuario)).size },
            consultasNexus,
        };
        if (!progs.length) faltan.push('Ningún estudiante empezó este curso en el periodo elegido.');

        // ── Embudo por sesión y pérdida por módulo (solo aperturas maduras para hablar de pérdida) ──
        const embudo = lecciones.map(l => {
            const abiertas = progs.filter(p => p.lecciones?.[l.clave]?.abiertaEn).length;
            const mad = progs.filter(p => madura(p.lecciones?.[l.clave]));
            return { clave: l.clave, modulo: l.moduloClave, titulo: l.p.titulo, abiertas, completadas: progs.filter(p => p.lecciones?.[l.clave]?.completadaEn).length, maduras: mad.length, retencionMadura: pct(mad.filter(p => p.lecciones[l.clave].completadaEn).length, mad.length) };
        });
        const base0 = embudo[0]?.abiertas || 0;
        embudo.forEach(s => { s.alcance = pct(s.abiertas, base0); });
        const modulos = modulosF.map(m => {
            const ls = lecPorMod.get(m.clave);
            const primera = p => Math.min(...ls.map(l => (p.lecciones?.[l.clave]?.abiertaEn ? new Date(p.lecciones[l.clave].abiertaEn).getTime() : Infinity)));
            const ini = progs.filter(p => Number.isFinite(primera(p)));
            const iniMad = ini.filter(p => primera(p) < maduraDesde);
            const hecho = p => ls.length && ls.every(l => p.lecciones?.[l.clave]?.completadaEn);
            return { clave: m.clave, titulo: m.p.titulo, iniciaron: ini.length, completaron: ini.filter(hecho).length, maduros: iniMad.length, perdida: iniMad.length ? Math.round((1 - iniMad.filter(hecho).length / iniMad.length) * 1000) / 10 : null };
        });

        // ── Turnos de estancamiento: hasta dónde LLEGÓ (turnoMax) quien abrió la sesión hace más de
        // MADURA_DIAS días y no la completó. Si el turno se guardó con otra versión del curso, no se mapea.
        const estancamiento = [];
        for (const l of lecciones) {
            const cuenta = new Map(); let otraVersion = 0, totalNo = 0;
            for (const p of progs) {
                const e = p.lecciones?.[l.clave];
                if (!madura(e) || e.completadaEn) continue;
                totalNo++;
                const t = Number.isInteger(e.turnoMax) ? e.turnoMax : Number.isInteger(e.turno) ? e.turno : null;
                if (t == null) continue;
                if (e.turnoV != null && e.turnoV !== curso.version) { otraVersion++; continue; }
                cuenta.set(t, (cuenta.get(t) || 0) + 1);
            }
            const [turno, n] = [...cuenta].sort((a, b) => b[1] - a[1])[0] || [];
            if (n) { const t = turnosPor.get(l.clave)?.[turno]; estancamiento.push({ clave: l.clave, titulo: l.p.titulo, turno, n, total: totalNo, otraVersion, etiqueta: t ? `${t.etiqueta}: ${t.titulo}` : 'turno que ya no existe en esta versión', distribucion: Object.fromEntries(cuenta) }); }
        }
        estancamiento.sort((a, b) => b.n - a.n);
        if (!estancamiento.length && progs.length) faltan.push(`Turnos de estancamiento: aún no hay datos (se registran desde que se usa la experiencia por turnos y cuentan a partir de ${MADURA_DIAS} días de la apertura).`);

        // ── Dificultad: ejercicios (cohorte madura) y preguntas (acierto a la primera) ──
        const ejercicios = [], preguntas = [];
        faltan.push('Prácticas: resultado informado por el navegador, no verificado de forma independiente ni certificable.');
        for (const l of lecciones) for (const b of l.p.bloques) {
            if (b.tipo === 'ejercicio') {
                const datos = progs.filter(p => madura(p.lecciones?.[l.clave])).map(p => p.ejercicios?.[b.id]).filter(e => e?.intentos);
                if (!datos.length) continue;
                const aprob = datos.filter(e => e.aprobadoEn).length;
                ejercicios.push({ verificacion: 'cliente', id: b.id, sesion: l.clave, titulo: b.titulo || b.id, intentaron: datos.length, aprobados: aprob, intentosMedios: Math.round(datos.reduce((s, e) => s + e.intentos, 0) / datos.length * 10) / 10, tasaFallo: Math.round((1 - aprob / datos.length) * 1000) / 10 });
            } else if (b.tipo === 'pregunta') {
                const datos = progs.map(p => p.preguntas?.[b.id]).filter(q => q?.intentos);
                if (!datos.length) continue;
                const int = datos.reduce((s, q) => s + q.intentos, 0);
                preguntas.push({ id: b.id, sesion: l.clave, estudiantes: datos.length, intentos: int, intentosMedios: Math.round(int / datos.length * 10) / 10,
                    acierto: pct(datos.filter(q => q.correcta === true).length, datos.length),
                    aciertoPrimera: pct(datos.filter(q => q.correcta === true && q.intentos === 1).length, datos.length) });
            }
        }
        ejercicios.sort((a, b) => b.tasaFallo - a.tasaFallo || b.intentosMedios - a.intentosMedios);
        preguntas.sort((a, b) => (a.aciertoPrimera ?? 100) - (b.aciertoPrimera ?? 100));

        // ── NEXUS por sesión: personas distintas y consultas totales ────
        const nexus = lecciones.map(l => ({ clave: l.clave, titulo: l.p.titulo, estudiantes: progs.filter(p => Number(p.nexus?.[l.clave]) > 0).length, consultas: progs.reduce((s, p) => s + (Number(p.nexus?.[l.clave]) || 0), 0), abiertas: embudo.find(e => e.clave === l.clave)?.abiertas || 0 }))
            .filter(x => x.consultas).sort((a, b) => b.estudiantes - a.estudiantes || b.consultas - a.consultas);

        const recomendaciones = recomendar({ embudo, ejercicios, preguntas, estancamiento, nexus, turnosPor });
        if (!recomendaciones.length) faltan.push(`Nexus Analytics: no hay suficientes datos para recomendar (se exige una muestra de al menos ${MUESTRA_MIN} estudiantes por elemento).`);

        return {
            curso: { slug: curso.slug, titulo: curso.p.titulo, version: curso.version },
            filtros: { modulo: f.modulo || null, leccion: f.leccion || null, desde, hasta },
            opciones: { modulos: arbol.modulos.map(m => ({ clave: m.clave, titulo: m.p.titulo })), lecciones: arbol.lecciones.map(l => ({ clave: l.clave, modulo: l.moduloClave, titulo: l.p.titulo })) },
            comercial, educativo, embudo, modulos, estancamiento: estancamiento.slice(0, 30), ejercicios: ejercicios.slice(0, 40), preguntas: preguntas.slice(0, 40), nexus: nexus.slice(0, 30),
            recomendaciones, muestraMinima: MUESTRA_MIN, faltan, generado: new Date(),
            definiciones: { activo: `actividad en los últimos ${ACTIVO_DIAS} días`, inactivo: `sin actividad entre ${ACTIVO_DIAS} y ${ABANDONO_DIAS} días`, abandono: `más de ${ABANDONO_DIAS} días sin actividad sin haber terminado`, limiteGratis: 'terminó las sesiones gratuitas y no tiene acceso de pago', cohorte: 'estudiantes que empezaron el curso dentro del periodo', retencion: `de quienes abrieron la sesión hace más de ${MADURA_DIAS} días, cuántos la completaron`, estancamiento: `turno más avanzado al que llegó quien abrió la sesión hace más de ${MADURA_DIAS} días sin completarla`, conversion: 'de quienes empezaron sin acceso de pago (sin compra previa ni Premium con Academy), cuántos compraron después y siguen con la compra; quien pasó a Premium se cuenta aparte', tiempo: 'mediana del tiempo activo en las sesiones completadas', preguntas: 'acierto a la primera: estudiantes que respondieron bien en su primer intento' },
        };
    }
    return { calcular };
}

module.exports = { crear, estadoEstudiante, accesoDe, primeraCompra, recomendar, MUESTRA_MIN, MADURA_DIAS };
