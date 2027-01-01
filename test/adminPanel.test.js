/**
 * Tests de los roles exclusivos del panel admin (rutas/adminPanel.js).
 * Autónomo: `node test/adminPanel.test.js` (o `npm test`).
 */
'use strict';

const assert = require('assert');
const { permisoRequerido, limiteRevision, normalizarPermisos, ROLES, PERMISOS } = require('../rutas/adminPanel');

let passed = 0;
function test(name, fn) {
    try { fn(); passed++; console.log(`  ✓ ${name}`); }
    catch (e) { console.error(`  ✗ ${name}\n    ${e.message}`); process.exitCode = 1; }
}

// ¿Un sub-admin con estos permisos puede usar la ruta?
const puede = (permisos, m, p) => { const r = permisoRequerido(m, p); return r === null || (Array.isArray(r) && r.some(x => permisos.includes(x))); };

console.log('permisoRequerido');
const casos = [
    ['GET', '/admin/equipo', 'owner'], ['PUT', '/admin/equipo/pepe', 'owner'], ['POST', '/admin/equipo-emergencia', 'owner'],
    ['GET', '/admin/nexa/reportes', 'owner'], ['PUT', '/admin/nexa/reportes/1', 'owner'], ['DELETE', '/admin/nexa/reportes/1', 'owner'],
    ['GET', '/admin/auditoria', 'owner'], ['GET', '/admin/auth/me', null],
    ['GET', '/admin/empresa', 'owner'], ['POST', '/admin/empresa/respaldo', 'owner'], ['DELETE', '/admin/empresa/costos/1', 'owner'],
    ['POST', '/admin/sistema/anuncio', ['anuncios']], ['GET', '/admin/sistema/diagnostico', ['sistema']],
    ['GET', '/admin/stats/dashboard', ['estadisticas']], ['GET', '/analytics/admin/funnel', ['estadisticas']],
    ['POST', '/admin/finanzas/procesar-pago/1', ['finanzas']], ['PUT', '/admin/users/ajustar-saldo/1', ['finanzas']],
    // Incidencias de payouts de PayPal (solo quien tiene el permiso de finanzas)
    ['GET', '/admin/finanzas/incidencias', ['finanzas']], ['GET', '/admin/finanzas/pagos/1', ['finanzas']], ['POST', '/admin/finanzas/pagos/1/resolver', ['finanzas']],
    ['POST', '/admin/finanzas/pagos/1/paypal-estado', ['finanzas']], ['POST', '/admin/finanzas/pagos/1/paypal-cancelar', ['finanzas']], ['POST', '/admin/finanzas/pagos/1/incidencia', ['finanzas']],
    ['GET', '/admin/finanzas/pagos-en-revision', ['finanzas']], ['POST', '/admin/finanzas/reconciliar-pago/1', ['finanzas']],
    ['PUT', '/admin/users/suspender/1', ['sanciones']], ['DELETE', '/auth/users/1', ['sanciones']], ['DELETE', '/admin/users/1/items', ['sanciones']],
    ['GET', '/auth/users', ['usuarios', 'sanciones', 'finanzas']], ['PUT', '/admin/users/lista-negra/1', ['usuarios']],
    ['PUT', '/auth/admin/verificacion/pepe', ['usuarios']], ['DELETE', '/comentarios/1', ['comentarios']],
    ['DELETE', '/items/1', ['contenido']], ['PUT', '/admin/items/1', ['revision', 'contenido']], ['GET', '/admin/items', ['revision', 'contenido']],
    ['GET', '/admin/ruta-desconocida', ['sistema']],
    ['GET', '/admin/nexus/briefing', null], ['POST', '/admin/nexus/chat', null], ['POST', '/admin/nexus/fraud-analyze', ['usuarios']],
];
for (const [m, p, e] of casos) test(`${m} ${p}`, () => assert.deepStrictEqual(permisoRequerido(m, p), e));

console.log('roles exclusivos');
test('Tesorero solo ve finanzas', () => {
    const t = ROLES.tesorero.permisos;
    assert.ok(puede(t, 'POST', '/admin/finanzas/procesar-pago/1'));
    for (const [m, p] of [['GET', '/admin/items'], ['DELETE', '/comentarios/1'], ['GET', '/admin/stats/dashboard'], ['PUT', '/admin/users/suspender/1'], ['POST', '/admin/sistema/anuncio']])
        assert.ok(!puede(t, m, p), `${m} ${p}`);
});
test('Solo finanzas toca las incidencias de payouts (revisor, moderador y soporte no)', () => {
    for (const rol of Object.keys(ROLES).filter(r => Array.isArray(ROLES[r].permisos))) {   // los roles sin lista fija (a medida) se prueban aparte
        const tiene = ROLES[rol].permisos.includes('finanzas');
        assert.strictEqual(puede(ROLES[rol].permisos, 'POST', '/admin/finanzas/pagos/1/resolver'), tiene, rol);
    }
});
test('Revisor no puede borrar ni ver usuarios', () => {
    const r = ROLES.revisor.permisos;
    assert.ok(puede(r, 'PUT', '/admin/items/1'));
    assert.ok(!puede(r, 'DELETE', '/items/1'));
    assert.ok(!puede(r, 'GET', '/auth/users'));
});
test('Moderador solo comentarios', () => {
    const r = ROLES.moderador.permisos;
    assert.ok(puede(r, 'DELETE', '/comentarios/1'));
    assert.ok(!puede(r, 'GET', '/admin/items'));
});
test('todas las plantillas usan permisos existentes', () => {
    for (const [k, r] of Object.entries(ROLES)) if (r.permisos) r.permisos.forEach(p => assert.ok(PERMISOS[p], `${k}: ${p}`));
});

test('Nexa · Agente: quien revisa publicaciones entra; un técnico, no', () => {
    for (const [m, p] of [['GET', '/admin/nexa/agente'], ['GET', '/admin/nexa/decisiones'], ['POST', '/admin/nexa/decisiones/1/revisar'], ['PUT', '/admin/nexa/agente']])
        assert.deepStrictEqual(permisoRequerido(m, p), ['revision', 'contenido']);
    assert.deepStrictEqual(permisoRequerido('GET', '/admin/nexa/otra-cosa'), ['sistema']);   // lo que no se conoce sigue cerrado
});

console.log('limiteRevision');
const rq = (method, path, body) => ({ method, path, body });
test('revisor puede cambiar estado', () => assert.strictEqual(limiteRevision(rq('PUT', '/admin/items/1', { status: 'aprobado', linkStatus: 'online', reportes: 0 })), null));
test('revisor puede decidir en turno sin permiso de edición', () => {
    const esperado = { status: 'pendiente', linkStatus: 'revision', reportes: 0 };
    assert.strictEqual(limiteRevision(rq('PUT', '/admin/items/1', { status: 'aprobado', linkStatus: 'online', reportes: 0, esperado, comprobaciones: [true, true, true, true] })), null);
    assert.strictEqual(limiteRevision(rq('PUT', '/admin/items/1', { linkStatus: 'caido', esperado, resolverReportes: true })), null);
    assert.ok(limiteRevision(rq('PUT', '/admin/items/1', { link: 'https://x', esperado, comprobaciones: [true, true, true, true] })));
    assert.ok(limiteRevision(rq('PUT', '/admin/items/1', { title: 'nuevo', resolverReportes: true })));
});
test('revisor no puede cambiar el enlace', () => assert.ok(limiteRevision(rq('PUT', '/admin/items/1', { link: 'https://x' }))));
test('revisor no puede eliminar en lote', () => assert.ok(limiteRevision(rq('PUT', '/admin/items/bulk-action', { action: 'eliminar' }))));
test('revisor puede aprobar en lote', () => assert.strictEqual(limiteRevision(rq('PUT', '/admin/items/bulk-action', { action: 'aprobar' })), null));

console.log('normalizarPermisos');
test('permisos de la v1 se amplían', () => assert.deepStrictEqual(normalizarPermisos({ adminPermisos: ['contenido'] }).sort(), ['comentarios', 'contenido', 'estadisticas', 'revision']));
test('permisos v2 se respetan tal cual', () => assert.deepStrictEqual(normalizarPermisos({ adminPermisos: ['finanzas'], adminPermisosV: 2 }), ['finanzas']));
test('descarta permisos desconocidos', () => assert.deepStrictEqual(normalizarPermisos({ adminPermisos: ['finanzas', 'hack'], adminPermisosV: 2 }), ['finanzas']));

console.log(`\n${passed} pruebas OK`);

// Otras pruebas del panel (van aquí para no alargar el comando de package.json)
require('./iconosPanel.test');
require('./adminNexus.test');
