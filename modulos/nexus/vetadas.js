/**
 * nexus/vetadas.js — Apps donde Nexa no entra nunca: bancos, billeteras, inversiones, cripto y gestores de claves.
 *
 * Decisión del dueño (23 dic 2026). Es la segunda cerradura: la primera vive en la app, que ni siquiera debe mandar
 * esas pantallas. Aquí el servidor no las lee, no propone acciones sobre ellas y no propone abrirlas, aunque lo pida la
 * tarea, el modelo o un texto en la pantalla. No hay interruptor para apagarla. Ante la duda, se bloquea.
 */
'use strict';

const normal = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

// Trozos que delatan una app o una web de dinero o de claves, estén donde estén en el nombre del paquete o del dominio
const TROZOS = /banc[ao]|bank|wallet|billetera|nequi|daviplata|davivienda|bbva|colpatria|paypal|mercadopago|rappipay|binance|coinbase|metamask|crypto|cripto|bitcoin|trading|broker|invest(?!iga)|inversion|finance|finanz|fintech|credito|authenticator|onepassword|1password|bitwarden|lastpass|dashlane|keepass|passwordmanager/;
// Nombres cortos: solo si son un tramo entero (com.nu.production, nu.com.co), para no confundirlos con otras palabras
const TRAMOS = new Set(['nu', 'itau', 'uala', 'movii', 'tpaga', 'powwi', 'spay', 'spaylite', 'paisa', 'lulo']);
// El nombre que se ve bajo el icono o que dice la persona
const NOMBRES = /\b(?:bancos?|banca|bancolombia|[a-z]*bank[a-z]*|wallet|billetera|nequi|daviplata|davivienda|bbva|colpatria|paypal|mercado ?pago|rappi ?pay|google pay|gpay|samsung pay|binance|coinbase|metamask|crypto|criptomonedas?|bitcoin|trading|broker|authenticator|1password|bitwarden|lastpass|dashlane|keepass[a-z0-9]*)\b/;
const NOMBRES_ENTEROS = new Set(['nu', 'itau', 'uala', 'movii', 'tpaga', 'powwi', 'lulo']);

/** ¿Este paquete de Android (o dominio) es de una app vetada? */
function paqueteVetado(paquete) {
    const p = normal(paquete);
    return !!p && (TROZOS.test(p) || p.split(/[._-]+/).some(t => TRAMOS.has(t)));
}
/** ¿Este nombre de app («Nequi», «Banco de Bogotá») es de una app vetada? */
function nombreVetado(nombre) {
    const n = normal(nombre).replace(/\s+/g, ' ');
    return !!n && (NOMBRES.test(n) || NOMBRES_ENTEROS.has(n));
}

const NAVEGADOR = /chrome|firefox|mozilla|browser|opera|brave|emmx|duckduckgo|quicksearchbox/;
const DIRECCION = /^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[/:?#]\S*)?$/i;
const INICIO = /launcher|\.home$|quicksearchbox|^com\.android\.systemui$/;   // pantalla de inicio, buscador y cortina de avisos

/** ¿La pantalla (ya limpia) es de una app vetada, o de la web de un banco abierta en el navegador? */
function pantallaVetada(pantalla) {
    if (!pantalla) return false;
    if (paqueteVetado(pantalla.paquete)) return true;
    if (!NAVEGADOR.test(normal(pantalla.paquete))) return false;
    return (pantalla.nodos || []).some((n, k) => {
        if (!(n.e || k < 8 || /edit/i.test(n.c || ''))) return false;   // la barra de direcciones, no los resultados
        return [n.t, n.d].some(x => { const m = DIRECCION.exec(String(x || '').trim()); return !!m && paqueteVetado(m[1]); });
    });
}

/** ¿Esta acción abriría una app vetada? `apps`: las instaladas [{nombre, paquete}] cuando la app las manda. */
function accionVetada(a, pantalla, apps = []) {
    if (!a) return false;
    if (a.tipo === 'abrir_app') {
        if (paqueteVetado(a.paquete) || nombreVetado(a.app)) return true;
        const n = normal(a.app);
        return !!n && apps.some(x => normal(x.nombre) === n && paqueteVetado(x.paquete));
    }
    if (a.tipo === 'tocar' && INICIO.test(normal(pantalla?.paquete))) {
        const debajo = n => a.i != null ? n.i === a.i : a.x != null && Array.isArray(n.r) && a.x >= n.r[0] && a.x <= n.r[2] && a.y >= n.r[1] && a.y <= n.r[3];
        return nombreVetado(a.texto) || (pantalla.nodos || []).some(n => debajo(n) && (nombreVetado(n.t) || nombreVetado(n.d)));
    }
    return false;
}

const EN_PANTALLA = new Set(['tocar', 'escribir', 'elegir', 'pantalla', 'captura']);
/** ¿Algún paso del plan abre una app vetada, o actúa sobre la que ya está delante? Mira también dentro de las rutinas. */
function planVetado(pasos, paqueteDelante) {
    const delante = paqueteVetado(paqueteDelante);
    let abierta = delante;
    return (pasos || []).some(p => {
        if (accionVetada(p) || (abierta && EN_PANTALLA.has(p.tipo))) return true;
        if (p.tipo === 'inicio' || p.tipo === 'abrir_app') abierta = false;   // ya salió de ella
        return Array.isArray(p.pasos) && planVetado(p.pasos, '');
    });
}

const AVISO = 'No entro a apps de bancos, de dinero ni de claves. Es por tu seguridad: ahí solo tú.';

module.exports = { paqueteVetado, nombreVetado, pantallaVetada, accionVetada, planVetado, AVISO };
