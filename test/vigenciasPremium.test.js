'use strict';
const assert = require('node:assert/strict');
const V = require('../modulos/vigenciasPremium');
const d = 86400000, now = Date.UTC(2026, 11, 2);
const a = { ref: 'a', planId: 'pase30', planDias: 30, planAcademy: true, fecha: new Date(now - 5*d) };
const b = { ...a, ref: 'b', fecha: new Date(now - 2*d) };
const v = V.recalcular([a,b], 'a', { planHasta: new Date(now+55*d), academyHasta: new Date(now+55*d), planId: 'pase30' }, now);
assert.equal(+v.planHasta, now+28*d); assert.equal(+v.academyHasta, now+28*d);
const c = V.recalcular([{...a,fecha:new Date(now-60*d)}], 'a', {planHasta:new Date(now+10*d),academyHasta:null,planId:'cortesia'}, now);
assert.equal(+c.planHasta,now+10*d); assert.equal(c.academyHasta,null);
// Semanal y una hora después mensual: Premium 37 días, Academy solo los 30 pagados (igual que la entrega en rutas/tienda.js)
const sem = { ref: 's', planId: 'pase7', planDias: 7, planAcademy: false, fecha: new Date(now - 36e5) }, men = { ...a, ref: 'm', fecha: new Date(now) };
const k = V.calendario([sem, men]);
assert.equal(k.premium, now - 36e5 + 37*d); assert.equal(k.academy, now + 30*d);
// Avanzado (F3): su propio vencimiento; reembolsarlo quita solo sus días de Avanzado, y un Premium normal no lo alarga
const av = { ref: 'v', planId: 'avanzado30', planDias: 30, planAcademy: true, planAvanzado: true, fecha: new Date(now - d) }, p30 = { ...a, ref: 'p', fecha: new Date(now) };
assert.equal(V.calendario([av, p30]).avanzado, now - d + 30*d);
const r = V.recalcular([av, p30], 'v', { planHasta: new Date(now + 59*d), academyHasta: new Date(now + 59*d), avanzadoHasta: new Date(now + 29*d), planId: 'pase30' }, now);
assert.equal(+r.avanzadoHasta, now); assert.equal(+r.planHasta, now + 30*d);
assert.equal(V.datos({ planId: 'pase30', planDias: 30, planAcademy: true }).avanzado, false, 'filas anteriores: sin Avanzado');
console.log('Vigencias Premium: conserva el otro periodo pagado, la cortesía posterior y no suma a Academy los días del semanal.');
