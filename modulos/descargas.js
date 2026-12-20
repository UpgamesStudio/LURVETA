/**
 * Descarga directa (sin página puente, espera ni publicidad).
 *
 * El destino SIEMPRE sale de la publicación guardada en el servidor (por id): nunca de un parámetro de la URL,
 * así que GET /descargas/:id no es una redirección abierta. Abrir un enlace es una MÉTRICA, no dinero:
 * no prueba que el archivo se descargó y no abona nada a nadie.
 */
'use strict';

/**
 * Valor de `link` de una publicación cuyo archivo está alojado en Lurveta (R2) y no tiene enlace externo.
 * No es una URL: destino() devuelve null, así que nada redirige a él; la descarga sale del archivo vigente
 * (modulos/archivos.js → descargaDe) o, si aún no hay uno disponible, la publicación no se puede descargar.
 */
const ALOJADO = 'lurveta:alojado';
const esAlojado = link => String(link || '').trim() === ALOJADO;

/** → { url, dominio } si el enlace guardado es http(s) válido y sin credenciales incrustadas; si no, null. */
function destino(link) {
    try {
        const u = new URL(String(link || '').trim());
        if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
        return { url: u.href, dominio: u.hostname.replace(/^www\./i, '').toLowerCase() };
    } catch (_) { return null; }
}

/** Página mínima cuando el enlace no se puede resolver: sin estilos en línea (CSP), sin anuncios, con salida útil. */
function paginaNoDisponible(appUrl, id = '') {
    const ficha = /^[a-f0-9]{24}$/i.test(id) ? `<p><a href="${appUrl}/?id=${id}">Ver la publicación</a></p>` : '';
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Descarga no disponible · Lurveta</title></head><body><main><h1>Esta descarga no está disponible</h1><p>La publicación fue retirada, está en revisión o su enlace ya no es válido.</p>${ficha}<p><a href="${appUrl}/">Volver al catálogo de Lurveta</a></p></main></body></html>`;
}

module.exports = { destino, paginaNoDisponible, ALOJADO, esAlojado };
