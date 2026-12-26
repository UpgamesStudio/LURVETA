/**
 * Limpieza de textos: quita las etiquetas («<…>») de lo que escribe la gente. La usan comentarios, reseñas, colecciones,
 * grupos, los comentarios de los blogs y los avisos.
 * Va de «<» al primer «>» que sigue, aunque haya otros «<» o saltos de línea en medio; un «<» que nunca se cierra se queda.
 */
'use strict';

/** @param {string} s */
module.exports = s => {
    let sale = '', i = 0;
    for (;;) {
        const abre = s.indexOf('<', i), cierra = abre < 0 ? -1 : s.indexOf('>', abre + 1);
        if (cierra < 0) return i ? sale + s.slice(i) : s;
        sale += s.slice(i, abre);
        i = cierra + 1;
    }
};
