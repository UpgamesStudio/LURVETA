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

const DIA = 864e5;
const MUESTRA_MIN = 10;                 // por debajo, no se recomienda nada
const ACTIVO_DIAS = 7, ABANDONO_DIAS = 30;
const pct = (a, b) => (b ? Math.round(a / b * 1000) / 10 : null);
const media = arr => (arr.length ? Math.round(arr.reduce((s, x) => s + x, 0) / arr.length) : null);

/** Estado de un estudiante en un curso a partir de su progreso. Pura. */
function estadoEstudiante(p, totalLecciones, ahora = Date.now()) {
    const hechas = Object.values(p.lecciones || {}).filter(l => l?.completadaEn).length;
    if (totalLecciones && hechas >= totalLecciones) return 'completado';
    const dias = (ahora - new Date(p.actualizado || p.iniciado || 0).getTime()) / DIA;
    if (dias <= ACTIVO_DIAS) return 'activo';
    if (dias <= ABANDONO_DIAS) return 'inactivo';
    return 'abandono';
}

/** Recomendaciones con evidencia. Pura: recibe las tablas ya calculadas. */
function recomendar({ embudo, ejercicios, preguntas, estancamiento, nexus, turnosPor }) {
    const r = [];
    for (const s of embudo) {
        if (s.abiertas < MUESTRA_MIN) continue;
        const ret = pct(s.completadas, s.abiertas);
        if (ret != null && ret < 50) {
            const est = estancamiento.find(e => e.clave === s.clave);
            r.push({ tipo: 'retencion', prioridad: 100 - ret, sesion: s.clave, n: s.abiertas,
                texto: `«${s.titulo}» la completa solo el ${ret} % de quienes la abren.${est ? ` La mayoría se detiene en el turno ${est.turno + 1} (${est.etiqueta}).` : ''} Revisa ese tramo: divídelo o añade un ejemplo intermedio.` });
        }
    }
    for (const e of ejercicios) {
        if (e.intentaron < MUESTRA_MIN) continue;
        if (e.tasaFallo >= 60) r.push({ tipo: 'ejercicio', prioridad: e.tasaFallo, sesion: e.sesion, n: e.intentaron,
            texto: `El ejercicio «${e.titulo}» (${e.sesion}) no lo supera el ${e.tasaFallo} % de quienes lo intentan (media de ${e.intentosMedios} intentos). Añade una pista intermedia o un ejemplo previo más cercano.` });
    }
    for (const q of preguntas) {
        if (q.intentos < MUESTRA_MIN) continue;
        if (q.acierto != null && q.acierto < 50) r.push({ tipo: 'explicacion', prioridad: 100 - q.acierto, sesion: q.sesion, n: q.intentos,
            texto: `La pregunta ${q.id} (${q.sesion}) solo se acierta el ${q.acierto} % de las veces. La explicación previa probablemente necesita otro ejemplo.` });
    }
    for (const x of nexus) {
        if (x.abiertas < MUESTRA_MIN) continue;
        const ratio = x.consultas / x.abiertas;
        if (ratio >= 0.5) r.push({ tipo: 'dudas', prioridad: Math.round(ratio * 50), sesion: x.clave, n: x.abiertas,
            texto: `«${x.titulo}» genera ${x.consultas} consultas a NEXUS por ${x.abiertas} estudiantes (${Math.round(ratio * 100)} por cada 100). Es el concepto que más dudas causa: refuérzalo en el texto.` });
    }
    for (const e of estancamiento) {
        const t = turnosPor.get(e.clave)?.[e.turno];
        if (e.n >= MUESTRA_MIN && t?.tipo === 'animacion') r.push({ tipo: 'animacion', prioridad: 40, sesion: e.clave, n: e.n,
            texto: `${e.n} estudiantes se quedaron en la animación de «${e.titulo}». Puede ser larga o poco clara: acórtala o añade pausas «esperar».` });
    }
    return r.sort((a, b) => b.prioridad - a.prioridad).slice(0, 20);
}

function crear({ M, Usuario, LiveTx, contenido }) {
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

        // ── Comercial ───────────────────────────────────────────────────
        const [adqs, tx, premiumAcademy, progs] = await Promise.all([
            M.Adquisicion.find({ cursoId: curso._id, fecha: enPeriodo }).select('usuario estado origen uc fecha activadaEn').lean(),
            LiveTx.find({ tipo: 'curso', planId: `curso:${curso.slug}`, fecha: enPeriodo }).select('usuario monedas estado').lean().catch(() => []),
            Usuario.countDocuments({ academyHasta: { $gt: new Date() } }),
            M.Progreso.find({ cursoId: curso._id, iniciado: enPeriodo }).select('usuario lecciones ejercicios preguntas evaluaciones dias nexus iniciado actualizado').lean(),
        ]);
        const compras = adqs.filter(a => a.origen === 'compra');
        const compradores = new Set(compras.filter(a => a.estado !== 'pendiente').map(a => a.usuario));
        const efectivas = compras.filter(a => a.estado === 'activa');
        const txValidas = tx.filter(t => t.estado !== 'revertida');
        const comprador = new Map(compras.filter(a => a.estado === 'activa' || a.estado === 'suspendida').map(a => [a.usuario, a]));
        // Conversión: estudiantes que empezaron gratis (progreso antes de comprar) y luego compraron
        const empezaronGratis = progs.filter(p => { const a = comprador.get(p.usuario); return !a || new Date(p.iniciado) < new Date(a.activadaEn || a.fecha); });
        const convertidos = empezaronGratis.filter(p => comprador.has(p.usuario));
        const comercial = {
            compradoresUnicos: compradores.size,
            comprasEfectivas: efectivas.length,
            reembolsos: compras.filter(a => a.estado === 'reembolsada').length,
            suspendidas: compras.filter(a => a.estado === 'suspendida').length,
            cortesias: adqs.filter(a => a.origen === 'cortesia' && a.estado === 'activa').length,
            ingresosUC: txValidas.reduce((s, t) => s + (t.monedas || 0), 0),
            transacciones: txValidas.length, revertidas: tx.length - txValidas.length,
            premiumAcademyVigentes: premiumAcademy,
            estudiantesGratis: empezaronGratis.length - convertidos.length,
            conversion: { convertidos: convertidos.length, base: empezaronGratis.length, pct: pct(convertidos.length, empezaronGratis.length) },
        };
        if (!tx.length && compras.length) faltan.push('Hay compras sin transacción en live_transacciones dentro del periodo: revisa la recuperación de compras.');

        // ── Filtros de contenido ────────────────────────────────────────
        const lecciones = arbol.lecciones.filter(l => (!f.modulo || l.moduloClave === f.modulo) && (!f.leccion || l.clave === f.leccion));
        const turnosPor = new Map(arbol.lecciones.map(l => [l.clave, Turnos.construir(l.p)]));
        const total = arbol.lecciones.length;

        // ── Educativo ───────────────────────────────────────────────────
        const ahora = Date.now();
        const estados = { activo: 0, inactivo: 0, abandono: 0, completado: 0 };
        progs.forEach(p => { estados[estadoEstudiante(p, total, ahora)]++; });
        const iniciados = progs.filter(p => Object.values(p.lecciones || {}).some(l => l?.abiertaEn)).length;
        const segs = [], pcts = [];
        let sesionesCompletadas = 0, modulosCompletados = 0, consultasNexus = 0;
        for (const p of progs) {
            const L = p.lecciones || {};
            for (const l of lecciones) { const e = L[l.clave]; if (e?.completadaEn) sesionesCompletadas++; if (e?.completadaEn && e?.seg > 0) segs.push(Math.min(e.seg, 4 * 3600)); }
            pcts.push(total ? Object.values(L).filter(x => x?.completadaEn).length / total * 100 : 0);
            for (const m of arbol.modulos) { const ls = arbol.lecciones.filter(l => l.moduloClave === m.clave); if (ls.length && ls.every(l => L[l.clave]?.completadaEn)) modulosCompletados++; }
            consultasNexus += Object.values(p.nexus || {}).reduce((s, n) => s + (Number(n) || 0), 0);
        }
        if (!segs.length) faltan.push('Tiempo medio: aún no hay sesiones completadas con tiempo registrado (se mide desde la experiencia por turnos).');
        const intentos = await M.Intento.find({ cursoId: curso._id, estado: { $ne: 'abierto' }, inicio: enPeriodo, ...(f.modulo ? { moduloClave: f.modulo } : {}) }).select('usuario nota aprobado').lean();
        const educativo = {
            registrados: progs.length, iniciados, estados,
            regresan: progs.filter(p => new Set(p.dias || []).size >= 2).length,
            sesionesCompletadas, modulosCompletados, cursosCompletados: estados.completado,
            tiempoMedioSesionSeg: media(segs), muestraTiempo: segs.length,
            progresoMedioPct: media(pcts),
            evaluaciones: { intentos: intentos.length, aprobados: intentos.filter(i => i.aprobado).length, notaMedia: media(intentos.filter(i => i.nota != null).map(i => i.nota)), estudiantes: new Set(intentos.map(i => i.usuario)).size },
            consultasNexus,
        };
        if (!progs.length) faltan.push('Ningún estudiante empezó este curso en el periodo elegido.');

        // ── Embudo por sesión y retención por módulo ────────────────────
        const embudo = lecciones.map(l => {
            const abiertas = progs.filter(p => p.lecciones?.[l.clave]?.abiertaEn).length;
            return { clave: l.clave, modulo: l.moduloClave, titulo: l.p.titulo, abiertas, completadas: progs.filter(p => p.lecciones?.[l.clave]?.completadaEn).length };
        });
        const base0 = embudo[0]?.abiertas || 0;
        embudo.forEach(s => { s.retencion = pct(s.completadas, s.abiertas); s.alcance = pct(s.abiertas, base0); });
        const modulos = arbol.modulos.filter(m => !f.modulo || m.clave === f.modulo).map(m => {
            const ls = arbol.lecciones.filter(l => l.moduloClave === m.clave);
            const iniciaron = progs.filter(p => ls.some(l => p.lecciones?.[l.clave]?.abiertaEn)).length;
            const completaron = progs.filter(p => ls.length && ls.every(l => p.lecciones?.[l.clave]?.completadaEn)).length;
            return { clave: m.clave, titulo: m.p.titulo, iniciaron, completaron, perdida: iniciaron ? Math.round((1 - completaron / iniciaron) * 1000) / 10 : null };
        });

        // ── Turnos de estancamiento: último turno de quien abrió y no completó ──
        const estancamiento = [];
        for (const l of lecciones) {
            const cuenta = new Map();
            for (const p of progs) { const e = p.lecciones?.[l.clave]; if (e?.abiertaEn && !e.completadaEn && Number.isInteger(e.turno)) cuenta.set(e.turno, (cuenta.get(e.turno) || 0) + 1); }
            const [turno, n] = [...cuenta].sort((a, b) => b[1] - a[1])[0] || [];
            if (n) { const t = turnosPor.get(l.clave)?.[turno]; estancamiento.push({ clave: l.clave, titulo: l.p.titulo, turno, n, etiqueta: t ? `${t.etiqueta}: ${t.titulo}` : 'turno que ya no existe en esta versión', distribucion: Object.fromEntries(cuenta) }); }
        }
        estancamiento.sort((a, b) => b.n - a.n);
        if (!estancamiento.length && progs.length) faltan.push('Turnos de estancamiento: aún no hay datos de turnos (se registran desde que se usa la experiencia por turnos).');

        // ── Dificultad: ejercicios y preguntas ──────────────────────────
        const ejercicios = [], preguntas = [];
        for (const l of lecciones) for (const b of l.p.bloques) {
            if (b.tipo === 'ejercicio') {
                const datos = progs.map(p => p.ejercicios?.[b.id]).filter(e => e?.intentos);
                if (!datos.length) continue;
                const aprob = datos.filter(e => e.aprobadoEn).length;
                ejercicios.push({ id: b.id, sesion: l.clave, titulo: b.titulo || b.id, intentaron: datos.length, aprobados: aprob, intentosMedios: Math.round(datos.reduce((s, e) => s + e.intentos, 0) / datos.length * 10) / 10, tasaFallo: Math.round((1 - aprob / datos.length) * 1000) / 10 });
            } else if (b.tipo === 'pregunta') {
                const datos = progs.map(p => p.preguntas?.[b.id]).filter(q => q?.intentos);
                if (!datos.length) continue;
                const int = datos.reduce((s, q) => s + q.intentos, 0), bien = datos.filter(q => q.correcta === true).length;
                preguntas.push({ id: b.id, sesion: l.clave, estudiantes: datos.length, intentos: int, acierto: pct(bien, int) });
            }
        }
        ejercicios.sort((a, b) => b.tasaFallo - a.tasaFallo || b.intentosMedios - a.intentosMedios);
        preguntas.sort((a, b) => (a.acierto ?? 100) - (b.acierto ?? 100));

        // ── Consultas a NEXUS por sesión ────────────────────────────────
        const nexus = lecciones.map(l => ({ clave: l.clave, titulo: l.p.titulo, consultas: progs.reduce((s, p) => s + (Number(p.nexus?.[l.clave]) || 0), 0), abiertas: embudo.find(e => e.clave === l.clave)?.abiertas || 0 }))
            .filter(x => x.consultas).sort((a, b) => b.consultas - a.consultas);

        const recomendaciones = recomendar({ embudo, ejercicios, preguntas, estancamiento, nexus, turnosPor });
        if (!recomendaciones.length) faltan.push(`Nexus Analytics: no hay suficientes datos para recomendar (se exige una muestra de al menos ${MUESTRA_MIN} estudiantes por elemento).`);

        return {
            curso: { slug: curso.slug, titulo: curso.p.titulo, version: curso.version },
            filtros: { modulo: f.modulo || null, leccion: f.leccion || null, desde, hasta },
            opciones: { modulos: arbol.modulos.map(m => ({ clave: m.clave, titulo: m.p.titulo })), lecciones: arbol.lecciones.map(l => ({ clave: l.clave, modulo: l.moduloClave, titulo: l.p.titulo })) },
            comercial, educativo, embudo, modulos, estancamiento: estancamiento.slice(0, 30), ejercicios: ejercicios.slice(0, 40), preguntas: preguntas.slice(0, 40), nexus: nexus.slice(0, 30),
            recomendaciones, muestraMinima: MUESTRA_MIN, faltan, generado: new Date(),
            definiciones: { activo: `actividad en los últimos ${ACTIVO_DIAS} días`, inactivo: `sin actividad entre ${ACTIVO_DIAS} y ${ABANDONO_DIAS} días`, abandono: `más de ${ABANDONO_DIAS} días sin actividad sin haber terminado`, cohorte: 'estudiantes que empezaron el curso dentro del periodo' },
        };
    }
    return { calcular };
}

module.exports = { crear, estadoEstudiante, recomendar, MUESTRA_MIN };
