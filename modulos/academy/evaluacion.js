/**
 * Lurveta Academy · corrección en el servidor (funciones puras).
 *
 * Qué cuenta para el certificado y qué no:
 *   - Preguntas de evaluación (opción, múltiple, número, texto, salida de un programa): se corrigen
 *     aquí, con las respuestas guardadas en el servidor; el navegador nunca las recibe.
 *   - Preguntas «codigo»: las corrige una persona del equipo (no se ejecuta código del estudiante
 *     en el servidor principal).
 *   - Ejercicios del editor: se comprueban en el navegador del estudiante. Sirven para practicar
 *     y para el progreso, pero NO cuentan para el certificado (el navegador se puede manipular).
 *   - Proyectos de módulo y proyecto final: revisión humana.
 */
'use strict';

const norm = s => String(s ?? '').normalize('NFKC').replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n+$/, '');
const normTexto = s => norm(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

/** Una pregunta. → { correcta, puntos, max, revision } */
function corregir(q, valor) {
    const max = q.puntos || 1;
    let correcta = false;
    switch (q.tipo) {
        case 'opcion': correcta = String(valor ?? '') === String(q.respuesta); break;
        case 'multiple': {
            const v = new Set((Array.isArray(valor) ? valor : []).map(String));
            const r = new Set((q.respuesta || []).map(String));
            correcta = v.size === r.size && [...r].every(x => v.has(x));
            break;
        }
        case 'numero': {
            const x = Number(String(valor ?? '').replace(',', '.'));
            correcta = Number.isFinite(x) && Math.abs(x - Number(q.respuesta)) <= (q.tolerancia || 0) + 1e-9;
            break;
        }
        case 'texto': correcta = (q.respuesta || []).some(r => normTexto(r) === normTexto(valor)); break;
        case 'salida': correcta = norm(valor) === norm(q.respuesta); break;
        case 'codigo': return { correcta: null, puntos: 0, max, revision: true };
    }
    return { correcta, puntos: correcta ? max : 0, max, revision: false };
}

/** Intento completo. → { nota (0–100), detalle, pendienteRevision } */
function corregirIntento(preguntas, respuestas = {}) {
    let puntos = 0, max = 0, pendiente = false;
    const detalle = {};
    for (const q of preguntas) {
        const r = corregir(q, respuestas[q.id]);
        detalle[q.id] = r;
        if (r.revision) { pendiente = true; continue; }   // no suma ni resta hasta que se revise
        puntos += r.puntos; max += r.max;
    }
    return { nota: max ? Math.round(puntos / max * 1000) / 10 : 0, detalle, pendienteRevision: pendiente };
}

/** Preguntas sin respuestas ni explicaciones (lo que viaja al navegador). */
function publicas(preguntas, orden) {
    const porId = new Map(preguntas.map(q => [q.id, q]));
    return (orden || preguntas.map(q => q.id)).map(id => porId.get(id)).filter(Boolean).map(q => ({
        id: q.id, tipo: q.tipo, enunciado: q.enunciado, codigo: q.codigo || '', lenguaje: q.lenguaje || '', puntos: q.puntos || 1,
        opciones: (q.opciones || []).map(o => ({ id: o.id, texto: o.texto })),
    }));
}

/** Baraja (Fisher-Yates) con Math.random: el orden no es secreto, solo dificulta copiar. */
function barajar(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/**
 * Requisitos del certificado con el estado del estudiante. Todo se calcula con datos del servidor.
 * → { cumple, nota, faltan[], detalle }
 */
function estadoCertificado({ cursoP, modulos, lecciones, progreso, entregas }) {
    const cert = { notaMinima: 80, proyectoFinal: true, proyectosModulo: 'entregados', leccionesMin: 100, ...(cursoP?.certificacion || {}) };
    const faltan = [];
    const hechas = lecciones.filter(l => progreso?.lecciones?.[l.clave]?.completadaEn).length;
    const pctLecciones = lecciones.length ? Math.round(hechas / lecciones.length * 1000) / 10 : 0;
    if (pctLecciones < cert.leccionesMin) faltan.push(`Completar el ${cert.leccionesMin} % de las sesiones (llevas ${pctLecciones} %)`);

    const conEval = modulos.filter(m => m.p.evaluacion?.preguntas?.length);
    let suma = 0, pesos = 0, sinAprobar = 0;
    for (const m of conEval) {
        const e = progreso?.evaluaciones?.[m.clave];
        const peso = m.p.evaluacion.peso ?? 1;
        suma += (e?.mejor || 0) * peso; pesos += peso;
        if (!e?.aprobado) sinAprobar++;
    }
    const nota = pesos ? Math.round(suma / pesos * 10) / 10 : 0;
    if (sinAprobar) faltan.push(`Aprobar ${sinAprobar} evaluación${sinAprobar > 1 ? 'es' : ''} de módulo`);
    if (!conEval.length) faltan.push('El curso aún no tiene evaluaciones publicadas');
    if (nota < cert.notaMinima) faltan.push(`Nota media de evaluaciones de al menos ${cert.notaMinima} % (tienes ${nota} %)`);

    const porModulo = new Map();
    for (const e of entregas || []) {
        const prev = porModulo.get(e.moduloClave);
        if (!prev || e.estado === 'aprobada' || (prev.estado !== 'aprobada' && new Date(e.fecha) > new Date(prev.fecha))) porModulo.set(e.moduloClave, e);
    }
    if (cert.proyectosModulo !== 'ninguno') {
        const conProyecto = modulos.filter(m => m.p.proyecto);
        const malos = conProyecto.filter(m => { const e = porModulo.get(m.clave); return cert.proyectosModulo === 'aprobados' ? e?.estado !== 'aprobada' : (!e || e.estado === 'rechazada'); });
        if (malos.length) faltan.push(`${cert.proyectosModulo === 'aprobados' ? 'Aprobar' : 'Entregar'} ${malos.length} proyecto${malos.length > 1 ? 's' : ''} de módulo`);
    }
    if (cert.proyectoFinal) {
        const f = porModulo.get('final');
        if (f?.estado !== 'aprobada') faltan.push(f?.estado === 'pendiente' ? 'Proyecto final en revisión' : 'Proyecto final aprobado por el equipo');
    }
    return { cumple: faltan.length === 0, nota, faltan, detalle: { pctLecciones, hechas, total: lecciones.length, evaluaciones: conEval.length, sinAprobar, requisitos: cert } };
}

module.exports = { corregir, corregirIntento, publicas, barajar, estadoCertificado, norm, normTexto };
