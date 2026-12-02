/**
 * Lurveta Academy · experiencia por turnos, gamificación y analítica (funciones puras, sin servidor).
 * `node test/academyTurnos.test.js`
 */
'use strict';

const assert = require('assert');
const Turnos = require('../public/academy/turnos-modelo');
const L = require('../modulos/academy/logros');
const An = require('../modulos/academy/analitica');
const V = require('../modulos/academy/validar');

let ok = 0, mal = 0;
function test(nombre, fn) {
    try { fn(); ok++; console.log(`  ✓ ${nombre}`); }
    catch (e) { mal++; console.error(`  ✗ ${nombre}\n    ${e.message}`); process.exitCode = 1; }
}

console.log('\nTurnos');
test('sesión real de Python (m01): intro, animación, explicación, ejemplo, prácticas, preguntas y resumen', () => {
    const d = require('../academy/importacion/python-m01-sin-audio.json');
    for (const s of d.modulos[0].sesiones) {
        const t = Turnos.construir(s);
        assert.strictEqual(t[0].tipo, 'intro'); assert.strictEqual(t[1].tipo, 'animacion'); assert.strictEqual(t.at(-1).tipo, 'resumen');
        assert.strictEqual(t.filter(x => x.tipo === 'practica').length, s.bloques.filter(b => b.tipo === 'ejercicio').length);
        assert.strictEqual(t.filter(x => x.tipo === 'pregunta').length, s.bloques.filter(b => b.tipo === 'pregunta').length);
        assert.ok(t.some(x => x.tipo === 'ejemplo'), `${s.clave}: el código queda en un turno de ejemplo`);
        // Todos los bloques aparecen exactamente una vez (no se pierde contenido)
        const usados = t.flatMap(x => x.partes.map(p => p.bloque)).filter(i => s.bloques[i].tipo !== 'texto');
        assert.strictEqual(new Set(usados).size, s.bloques.filter(b => b.tipo !== 'texto').length);
        t.forEach((x, k) => assert.strictEqual(x.indice, k));
    }
});
test('es determinista y no depende de respuestas (lo que recibe el estudiante da los mismos turnos)', () => {
    const s = { titulo: 'X', bloques: [{ tipo: 'texto', md: 'Intro corta' }, { tipo: 'pregunta', id: 'p', respuesta: 'a' }] };
    const sin = { ...s, bloques: [s.bloques[0], { tipo: 'pregunta', id: 'p' }] };
    assert.deepStrictEqual(Turnos.construir(s).map(t => t.tipo), Turnos.construir(sin).map(t => t.tipo));
});
test('el número de turnos sale del contenido: sin animación ni ejercicios no se inventan turnos', () => {
    assert.deepStrictEqual(Turnos.construir({ titulo: 'Solo texto', bloques: [{ tipo: 'texto', md: 'Hola' }] }).map(t => t.tipo), ['intro', 'explicacion', 'resumen']);
    assert.deepStrictEqual(Turnos.construir({}).map(t => t.tipo), ['intro', 'resumen']);
});
test('secciones «##» largas son turnos; las cortas se unen al turno anterior', () => {
    const largo = 'a'.repeat(400);
    const t = Turnos.construir({ bloques: [{ tipo: 'texto', md: `## Uno\n\n${largo}\n\n## Dos\n\n${largo}\n\n## Nota\n\ncorta` }] });
    assert.deepStrictEqual(t.map(x => x.tipo), ['intro', 'explicacion', 'explicacion', 'resumen']);
    assert.strictEqual(t[2].partes.length, 2);
});
test('validar: acepta las nuevas acciones de escena y sigue aceptando las anteriores', () => {
    for (const a of ['memoria', 'pila', 'estructura', 'flujo', 'esperar', 'titulo', 'variables', 'diagrama']) assert.ok(V.ESCENA_ACCIONES.includes(a), a);
});

console.log('\nGamificación');
test('niveles: 0 → 1, 100 → 2, 300 → 3, 600 → 4; umbrales coherentes', () => {
    assert.strictEqual(L.nivelDe(0), 1); assert.strictEqual(L.nivelDe(99), 1); assert.strictEqual(L.nivelDe(100), 2);
    assert.strictEqual(L.nivelDe(300), 3); assert.strictEqual(L.nivelDe(599), 3); assert.strictEqual(L.nivelDe(600), 4);
    for (let n = 1; n < 30; n++) assert.strictEqual(L.nivelDe(L.xpParaNivel(n)), n);
});
test('racha: días consecutivos hasta hoy; si hoy aún no hay actividad, sigue viva pero «en riesgo»', () => {
    const ahora = new Date('2026-11-30T15:00:00Z');
    const r = L.racha(new Set(['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30']), ahora);
    assert.deepStrictEqual([r.dias, r.hoyActivo, r.enRiesgo, r.mejor], [4, true, false, 4]);
    const r2 = L.racha(new Set(['2026-11-28', '2026-11-29']), ahora);
    assert.deepStrictEqual([r2.dias, r2.enRiesgo], [2, true]);
    const r3 = L.racha(new Set(['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-28']), ahora);
    assert.deepStrictEqual([r3.dias, r3.mejor], [0, 3]);
});
test('XP derivados del progreso real (sin saldo aparte) y logros', () => {
    const hoy = new Date();
    const g = L.calcular([{ lecciones: { a: { abiertaEn: hoy, completadaEn: hoy }, b: { abiertaEn: hoy } }, ejercicios: { e1: { aprobadoEn: hoy, intentos: 2 }, e2: { intentos: 5 } }, preguntas: { p1: { correcta: true }, p2: { correcta: false } }, evaluaciones: { m01: { aprobado: true } }, dias: [] }]);
    assert.strictEqual(g.xp, 50 + 20 + 10 + 150);
    assert.strictEqual(g.hoy.sesiones, 1); assert.ok(g.hoy.cumplido);
    assert.ok(g.logros.find(l => l.id === 'primer-paso').obtenido); assert.ok(g.logros.find(l => l.id === 'modulo-superado').obtenido);
    assert.ok(!g.logros.find(l => l.id === 'constancia').obtenido);
    assert.strictEqual(g.racha.dias, 1);
});


// ── calcular() con modelos en memoria: escenarios de conversión que señaló la auditoría ──
async function conModelos() {
    const DIA = 864e5, ahora = Date.now(), hace = d => new Date(ahora - d * DIA);
    const q = arr => { let resultado = arr; return { select() { return this; }, sort() { return this; }, limit(n) { resultado = resultado.slice(0, n); return this; }, lean: async () => resultado, catch() { return this; } }; };
    const filtra = (arr, f) => arr.filter(x => Object.entries(f).every(([k, v]) => {
        if (k === '$or') return v.some(o => filtra([x], o).length);
        if (v && typeof v === 'object' && !(v instanceof Date)) {
            if ('$in' in v) return v.$in.includes(x[k]) || (x[k] === undefined && v.$in.includes(null));
            if ('$ne' in v) return x[k] !== v.$ne;
            if ('$gte' in v) return new Date(x[k]) >= v.$gte && new Date(x[k]) <= v.$lte;
            return true;
        }
        return String(x[k]) === String(v);
    }));
    const lecs = ['a', 'b', 'c', 'd'].map((c, i) => ({ clave: c, moduloClave: 'm1', p: { titulo: c.toUpperCase(), bloques: [] } }));
    const curso = { _id: 'C', slug: 'py', version: 1, p: { titulo: 'Py', leccionesGratis: 2 } };
    const prog = (usuario, d) => ({ usuario, cursoId: 'C', iniciado: hace(d), actualizado: hace(1), lecciones: { a: { abiertaEn: hace(d) } } });
    const progs = [prog('reembolsado', 20), prog('premiumInicio', 20), prog('premiumDespues', 20), prog('compro', 20), prog('directo', 10), prog('gratis', 20)];
    const compra = (usuario, d, estado, extra = []) => ({ usuario, cursoId: 'C', estado, origen: 'compra', fecha: hace(d), cambios: [{ estado: 'activa', nota: 'compra', fecha: hace(d) }, ...extra] });
    const adqs = [compra('reembolsado', 15, 'reembolsada', [{ estado: 'reembolsada', fecha: hace(14) }]), compra('compro', 15, 'activa'), compra('directo', 12, 'activa')];
    const plan = (usuario, d) => ({ tipo: 'plan', usuario, planId: 'pase30', planDias: 30, planAcademy: true, acreditada: true, destinatario: '', estado: 'completada', fecha: hace(d) });
    const tx = [{ tipo: 'curso', planId: 'curso:py', usuario: 'compro', monedas: 650, estado: 'completada', fecha: hace(15) }, { tipo: 'curso', planId: 'curso:py', usuario: 'reembolsado', monedas: 650, estado: 'revertida', fecha: hace(15) }, { tipo: 'curso', planId: 'curso:py', usuario: 'directo', monedas: 650, estado: 'completada', fecha: hace(12) }, plan('premiumInicio', 25), plan('premiumDespues', 10)];
    const usuarios = [{ usuario: 'premiumInicio', academyHasta: new Date(ahora + 5 * DIA) }, { usuario: 'premiumDespues', academyHasta: new Date(ahora + 20 * DIA) }];
    const M = { Curso: { findOne: () => q(curso) }, Adquisicion: { find: f => q(filtra(adqs, f)) }, Progreso: { find: f => q(filtra(progs, f)) }, Intento: { find: () => q([]) } };
    const Usuario = { countDocuments: async () => 2, find: f => q(filtra(usuarios, f)) };
    const LiveTx = { find: f => q(filtra(tx, f)) };
    const contenido = { publicado: async () => ({ modulos: [{ clave: 'm1', p: { titulo: 'M1' } }], lecciones: lecs }) };
    return An.crear({ M, Usuario, LiveTx, contenido, planesAcademy: [{ id: 'pase30', dias: 30 }] }).calcular({ slug: 'py' });
}
console.log('\nAnalítica');
test('estado del estudiante: activo, inactividad temporal, abandono confirmado, completado', () => {
    const ahora = Date.parse('2026-11-30T00:00:00Z'), d = n => new Date(ahora - n * 864e5);
    assert.strictEqual(An.estadoEstudiante({ actualizado: d(2), lecciones: {} }, 10, ahora), 'activo');
    assert.strictEqual(An.estadoEstudiante({ actualizado: d(15), lecciones: {} }, 10, ahora), 'inactivo');
    assert.strictEqual(An.estadoEstudiante({ actualizado: d(45), lecciones: {} }, 10, ahora), 'abandono');
    assert.strictEqual(An.estadoEstudiante({ actualizado: d(90), lecciones: { a: { completadaEn: d(90) } } }, 1, ahora), 'completado');
});
test('Nexus Analytics: sin muestra suficiente no recomienda; con evidencia, indica n', () => {
    const vacio = { embudo: [], ejercicios: [], preguntas: [], estancamiento: [], nexus: [], turnosPor: new Map() };
    assert.deepStrictEqual(An.recomendar({ ...vacio, embudo: [{ clave: 's', titulo: 'S', abiertas: 5, completadas: 0, maduras: 5, retencionMadura: 0 }] }), []);
    const r = An.recomendar({ ...vacio, embudo: [{ clave: 's', titulo: 'S', abiertas: 20, completadas: 4, maduras: 20, retencionMadura: 20 }], ejercicios: [{ id: 'e', sesion: 's', titulo: 'E', intentaron: 12, tasaFallo: 75, intentosMedios: 4 }] });
    assert.strictEqual(r.length, 2); assert.ok(r.every(x => x.n >= An.MUESTRA_MIN));
});

test('acceso: compra, cortesía, Premium vigente/vencido, reembolso real y pago fallido (no es reembolso)', () => {
    const ahora = Date.parse('2026-11-30T00:00:00Z');
    assert.strictEqual(An.accesoDe({ estado: 'activa', origen: 'compra' }, null, ahora), 'compra');
    assert.strictEqual(An.accesoDe({ estado: 'suspendida', origen: 'compra' }, null, ahora), 'suspendida', 'suspendida no da acceso (acceso.js)');
    assert.strictEqual(An.accesoDe({ estado: 'activa', origen: 'cortesia' }, null, ahora), 'cortesia');
    assert.strictEqual(An.accesoDe(null, { academyHasta: new Date(ahora + 864e5) }, ahora), 'premium');
    assert.strictEqual(An.accesoDe(null, { academyHasta: new Date(ahora - 864e5) }, ahora), 'gratis');
    assert.strictEqual(An.accesoDe({ estado: 'reembolsada', cambios: [{ estado: 'activa' }, { estado: 'reembolsada' }] }, null, ahora), 'reembolsada');
    assert.strictEqual(An.accesoDe({ estado: 'reembolsada', cambios: [] }, null, ahora), 'gratis', 'un cobro fallido no es un reembolso');
    // La compra vigente pesa más que Premium: quien compró sigue siendo comprador
    assert.strictEqual(An.accesoDe({ estado: 'activa', origen: 'compra' }, { academyHasta: new Date(ahora + 864e5) }, ahora), 'compra');
});
test('primera compra: la del historial, no la recompra tras reembolso', () => {
    const a = { origen: 'compra', activadaEn: new Date('2026-11-20'), cambios: [{ estado: 'activa', nota: 'compra', fecha: new Date('2026-11-01') }, { estado: 'reembolsada', fecha: new Date('2026-11-05') }, { estado: 'activa', nota: 'compra', fecha: new Date('2026-11-20') }] };
    assert.strictEqual(An.primeraCompra(a), Date.parse('2026-11-01'));
    assert.strictEqual(An.primeraCompra({ origen: 'cortesia', cambios: [{ estado: 'activa', nota: 'cortesía', fecha: new Date() }] }), null);
});
test('estado: solo cuentan las sesiones que existen hoy (una sesión retirada no completa el curso)', () => {
    const ahora = Date.now(), d = new Date();
    const p = { actualizado: d, lecciones: { vieja: { completadaEn: d }, a: { completadaEn: d } } };
    assert.strictEqual(An.estadoEstudiante(p, 2, ahora, { claves: ['a', 'b'] }), 'activo');
    assert.strictEqual(An.estadoEstudiante({ ...p, lecciones: { ...p.lecciones, b: { completadaEn: d } } }, 2, ahora, { claves: ['a', 'b'] }), 'completado');
});
test('estado: quien terminó todo lo gratuito sin acceso no cuenta como abandono', () => {
    const ahora = Date.parse('2026-11-30T00:00:00Z'), viejo = new Date(ahora - 60 * 864e5);
    const p = { actualizado: viejo, lecciones: { a: { completadaEn: viejo }, b: { completadaEn: viejo } } };
    assert.strictEqual(An.estadoEstudiante(p, 10, ahora, { gratis: new Set(['a', 'b']), conAcceso: false }), 'limiteGratis');
    assert.strictEqual(An.estadoEstudiante(p, 10, ahora, { gratis: new Set(['a', 'b']), conAcceso: true }), 'abandono');
});
test('días en la zona del estudiante: a las 20:00 en Bogotá sigue siendo «hoy» (no mañana UTC)', () => {
    const noche = new Date('2026-11-30T01:00:00Z');   // 29-nov 20:00 en Bogotá
    assert.strictEqual(L.hoy(noche, 300), '2026-11-29'); assert.strictEqual(L.hoy(noche, 0), '2026-11-30');
    const g = L.calcular([{ lecciones: { a: { abiertaEn: noche, completadaEn: noche } } }], { ahora: noche, tz: 300 });
    assert.ok(g.hoy.cumplido); assert.strictEqual(g.racha.dias, 1);
    assert.strictEqual(L.tzValida(99999), 300, 'zona inválida → Colombia'); assert.strictEqual(L.tzValida(0), 0);
});
test('recomendaciones: aperturas recientes no cuentan como pérdida; n = estudiantes', () => {
    const vacio = { embudo: [], ejercicios: [], preguntas: [], estancamiento: [], nexus: [], turnosPor: new Map() };
    assert.deepStrictEqual(An.recomendar({ ...vacio, embudo: [{ clave: 's', titulo: 'S', abiertas: 50, completadas: 0, maduras: 4, retencionMadura: 0 }] }), []);
    assert.deepStrictEqual(An.recomendar({ ...vacio, preguntas: [{ id: 'q', sesion: 's', estudiantes: 4, intentos: 40, intentosMedios: 10, aciertoPrimera: 10 }] }), []);
    const r = An.recomendar({ ...vacio, preguntas: [{ id: 'q', sesion: 's', estudiantes: 12, intentos: 30, intentosMedios: 2.5, acierto: 95, aciertoPrimera: 25 }] });
    assert.strictEqual(r[0].n, 12, 'n = estudiantes'); assert.match(r[0].texto, /a la primera/);
    // NEXUS: un solo estudiante con muchas consultas no basta
    assert.deepStrictEqual(An.recomendar({ ...vacio, nexus: [{ clave: 's', titulo: 'S', estudiantes: 1, consultas: 60, abiertas: 10 }] }), []);
    const nx = An.recomendar({ ...vacio, nexus: [{ clave: 's', titulo: 'S', estudiantes: 6, consultas: 9, abiertas: 12 }] });
    assert.ok(nx.length === 1 && /6 de 12/.test(nx[0].texto));
    // Retención: el turno solo se cita con muestra suficiente y sin decir «la mayoría»
    const ret = An.recomendar({ ...vacio, embudo: [{ clave: 's', titulo: 'S', abiertas: 30, completadas: 5, maduras: 30, retencionMadura: 16.7 }], estancamiento: [{ clave: 's', turno: 3, n: 2, total: 25, etiqueta: 'Ejemplo' }] });
    assert.ok(!/turno/.test(ret[0].texto) && !/mayoría/.test(ret[0].texto));
});

(async () => {
    try {
        const r = await conModelos(), c = r.comercial.conversion;
        assert.deepStrictEqual({ base: c.base, convertidos: c.convertidos, aPremium: c.aPremium, reembolsados: c.reembolsados, directo: c.compraDirecta, premiumInicio: c.premiumDesdeInicio },
            { base: 4, convertidos: 1, aPremium: 1, reembolsados: 1, directo: 1, premiumInicio: 1 });
        assert.strictEqual(c.pct, 25);
        assert.strictEqual(r.comercial.reembolsos, 1); assert.strictEqual(r.comercial.ingresosUC, 1300); assert.strictEqual(r.comercial.comprasCobradas, 3);
        assert.strictEqual(r.comercial.accesos.premium, 2); assert.strictEqual(r.comercial.accesos.reembolsada, 1);
        ok++; console.log('  ✓ conversión: reembolsado no convierte, Premium desde el inicio fuera de la base, Premium posterior aparte, compra directa aparte');
    } catch (e) { mal++; console.error(`  ✗ conversión con modelos en memoria\n    ${e.message}`); process.exitCode = 1; }
    console.log(`\n${ok} bien · ${mal} mal`);
})();
