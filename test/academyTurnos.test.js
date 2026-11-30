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
    assert.deepStrictEqual(An.recomendar({ ...vacio, embudo: [{ clave: 's', titulo: 'S', abiertas: 5, completadas: 0 }] }), []);
    const r = An.recomendar({ ...vacio, embudo: [{ clave: 's', titulo: 'S', abiertas: 20, completadas: 4 }], ejercicios: [{ id: 'e', sesion: 's', titulo: 'E', intentaron: 12, tasaFallo: 75, intentosMedios: 4 }] });
    assert.strictEqual(r.length, 2); assert.ok(r.every(x => x.n >= An.MUESTRA_MIN));
});

console.log(`\n${ok} bien · ${mal} mal`);
