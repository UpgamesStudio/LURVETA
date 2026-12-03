/**
 * Lurveta Academy · gamificación educativa (funciones puras).
 *
 * Todo se DERIVA del progreso real que ya guarda el servidor (sesiones completadas, ejercicios
 * superados, preguntas acertadas, evaluaciones aprobadas y días con actividad). No hay un saldo de
 * XP aparte que se pueda inflar ni que haya que migrar: si el progreso existe, los XP existen.
 *
 * Los XP son educativos: no se convierten en UpCoins, no tienen valor económico y no generan
 * ninguna obligación financiera. No tocan modulos/upcoins.js ni ninguna transacción.
 */
'use strict';

const XP = Object.freeze({ sesion: 50, ejercicio: 20, pregunta: 10, evaluacion: 150 });
const OBJETIVO_DIARIO = 1;   // sesiones completadas al día

// Días en la zona horaria del estudiante: tz = minutos de Date#getTimezoneOffset() (Colombia: 300).
const tzValida = tz => (Number.isInteger(tz) && tz >= -840 && tz <= 840 ? tz : 300);   // sin dato: Colombia
const hoy = (d = new Date(), tz = 0) => new Date(new Date(d).getTime() - tzValida(tz) * 60000).toISOString().slice(0, 10);
const diaDe = (v, tz = 0) => { if (!v) return null; const d = new Date(v); return Number.isNaN(d.getTime()) ? null : hoy(d, tz); };

/** Umbral de XP para alcanzar el nivel n (n ≥ 1): 0, 100, 300, 600, 1000… */
const xpParaNivel = n => 50 * n * (n - 1);
const nivelDe = xp => Math.max(1, Math.floor((1 + Math.sqrt(1 + Math.max(0, xp) / 12.5)) / 2));

/** Días (AAAA-MM-DD) con actividad: los anotados más los que se deducen de fechas del progreso. */
function diasActivos(progresos, tz = 0) {
    const s = new Set();
    for (const p of progresos || []) {
        (p.dias || []).forEach(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && s.add(d));
        for (const l of Object.values(p.lecciones || {})) { const a = diaDe(l?.abiertaEn, tz), c = diaDe(l?.completadaEn, tz); if (a) s.add(a); if (c) s.add(c); }
        for (const e of Object.values(p.ejercicios || {})) { const a = diaDe(e?.aprobadoEn, tz); if (a) s.add(a); }
    }
    return s;
}

/** Racha de días consecutivos. Si hoy aún no hay actividad, la racha de ayer sigue viva («en riesgo»). */
function racha(dias, ahora = new Date(), tz = 0) {
    const dia = 864e5, t0 = Date.parse(hoy(ahora, tz));
    const activo = k => dias.has(hoy(t0 - k * dia));
    const hoyActivo = activo(0);
    let n = 0;
    for (let k = hoyActivo ? 0 : 1; activo(k); k++) n++;
    // Mejor racha histórica
    const orden = [...dias].sort();
    let mejor = 0, run = 0, prev = null;
    for (const d of orden) { const t = Date.parse(d); run = prev != null && t - prev === dia ? run + 1 : 1; prev = t; mejor = Math.max(mejor, run); }
    return { dias: n, hoyActivo, enRiesgo: !hoyActivo && n > 0, mejor };
}

function totales(progresos, { ahora = new Date(), tz = 0 } = {}) {
    const t = { sesiones: 0, ejercicios: 0, preguntas: 0, evaluaciones: 0, hoySesiones: 0 };
    const h = hoy(ahora, tz);
    for (const p of progresos || []) {
        for (const l of Object.values(p.lecciones || {})) if (l?.completadaEn) { t.sesiones++; if (diaDe(l.completadaEn, tz) === h) t.hoySesiones++; }
        t.ejercicios += Object.values(p.ejercicios || {}).filter(e => e?.aprobadoEn).length;
        t.preguntas += Object.values(p.preguntas || {}).filter(q => q?.correcta === true).length;
        t.evaluaciones += Object.values(p.evaluaciones || {}).filter(e => e?.aprobado).length;
    }
    return t;
}

const LOGROS = [
    { id: 'primer-paso', titulo: 'Primer paso', desc: 'Completa tu primera sesión', ok: (t) => t.sesiones >= 1 },
    { id: 'constancia', titulo: 'Constancia', desc: 'Completa 10 sesiones', ok: (t) => t.sesiones >= 10 },
    { id: 'manos-al-codigo', titulo: 'Manos al código', desc: 'Supera 10 ejercicios prácticos', ok: (t) => t.ejercicios >= 10 },
    { id: 'buena-lectura', titulo: 'Buena lectura', desc: 'Acierta 25 preguntas de comprensión', ok: (t) => t.preguntas >= 25 },
    { id: 'modulo-superado', titulo: 'Módulo superado', desc: 'Aprueba una evaluación de módulo', ok: (t) => t.evaluaciones >= 1 },
    { id: 'racha-3', titulo: 'Tres días seguidos', desc: 'Aprende 3 días consecutivos', ok: (t, r) => r.mejor >= 3 },
    { id: 'racha-7', titulo: 'Semana completa', desc: 'Aprende 7 días consecutivos', ok: (t, r) => r.mejor >= 7 },
    { id: 'racha-30', titulo: 'Hábito', desc: 'Aprende 30 días consecutivos', ok: (t, r) => r.mejor >= 30 },
];

/** → { xp, nivel, progresoNivel, racha, hoy, logros, totales, xpPor } */
function calcular(progresos, { ahora = new Date(), tz = 0 } = {}) {
    tz = tzValida(tz);
    const t = totales(progresos, { ahora, tz });
    const xp = t.sesiones * XP.sesion + t.ejercicios * XP.ejercicio + t.preguntas * XP.pregunta + t.evaluaciones * XP.evaluacion;
    const nivel = nivelDe(xp), base = xpParaNivel(nivel), sig = xpParaNivel(nivel + 1);
    const r = racha(diasActivos(progresos, tz), ahora, tz);
    return {
        xp, nivel, xpPractica: t.ejercicios * XP.ejercicio, xpSinPractica: xp - t.ejercicios * XP.ejercicio, verificacionPractica: 'cliente',
        progresoNivel: { desde: base, hasta: sig, pct: Math.round((xp - base) / (sig - base) * 100) },
        racha: r,
        hoy: { sesiones: t.hoySesiones, objetivo: OBJETIVO_DIARIO, cumplido: t.hoySesiones >= OBJETIVO_DIARIO },
        logros: LOGROS.map(l => ({ id: l.id, titulo: l.titulo, desc: l.desc, obtenido: !!l.ok(t, r) })),
        totales: t, xpPor: XP,
    };
}

module.exports = { XP, OBJETIVO_DIARIO, hoy, tzValida, xpParaNivel, nivelDe, diasActivos, racha, totales, calcular, LOGROS };
