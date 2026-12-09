'use strict';
const DIA = 86400000;
const DIAS = { pase7: 7, pase30: 30, pase365: 365 };
function datos(tx) {
    const dias = Number(tx.planDias || DIAS[tx.planId]);
    if (!Number.isInteger(dias) || dias <= 0) return null;
    let academy = tx.planAcademy;
    if (typeof academy !== 'boolean') {
        if (tx.planId === 'pase7') academy = false;
        else if (tx.metodo === 'upcoins') academy = tx.planId === 'pase30' ? tx.monedas >= 500 : tx.monedas >= 3000;
        else academy = tx.planId === 'pase30' ? tx.usd >= 9.99 : tx.usd >= 59.99;
    }
    return { dias, academy };
}
function calendario(filas) {
    let premium = 0, academy = 0, ultimo = '';
    const orden = [...filas].sort((a, b) => +new Date(a.fecha) - +new Date(b.fecha) || String(a.ref).localeCompare(String(b.ref)));
    for (const tx of orden) {
        const d = datos(tx), inicio = +new Date(tx.fecha);
        if (!d || !Number.isFinite(inicio)) continue;
        premium = Math.max(premium, inicio) + d.dias * DIA;
        if (d.academy) academy = Math.max(academy, inicio) + d.dias * DIA;   // igual que la entrega: los días de un semanal no cuentan
        ultimo = tx.planId;
    }
    return { premium, academy, ultimo };
}
function recalcular(filas, ref, cuenta, ahora = Date.now()) {
    const antes = calendario(filas), despues = calendario(filas.filter(x => x.ref !== ref));
    const pendiente = (a, b) => Math.max(0, Math.max(ahora, a) - Math.max(ahora, b));
    const quitar = (actual, ms) => {
        if (!actual) return null;
        const t = +new Date(actual);
        if (!Number.isFinite(t)) throw new Error('Vigencia inválida');
        return new Date(t > ahora ? Math.max(ahora, t - ms) : t);
    };
    // Conserva la parte de la vigencia que no explica el plan reembolsado,
    // incluidas extensiones manuales. No revive una vigencia ya vencida.
    const planHasta = quitar(cuenta.planHasta, pendiente(antes.premium, despues.premium));
    const academyHasta = quitar(cuenta.academyHasta, pendiente(antes.academy, despues.academy));
    return { planHasta, academyHasta, planId: despues.premium > ahora && despues.ultimo ? despues.ultimo : cuenta.planId };
}
module.exports = { datos, calendario, recalcular };
