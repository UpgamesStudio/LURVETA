/**
 * El enlace de descarga de una publicación no viaja en los listados públicos (catálogo, perfil,
 * búsqueda, recomendaciones): se entrega al pulsar «Descargar» (GET /descargas/:id), donde el
 * servidor revalida el estado de la publicación y cuenta la apertura como métrica.
 *
 * Este middleware quita `link` de toda publicación (que no sea Video: en los videos el
 * enlace ES el video) en las respuestas GET públicas. El autor sigue viendo sus enlaces
 * en GET /items/user/<él mismo> y los admins en /admin/*.
 */
'use strict';
const { destino } = require('./descargas');
const { filtrarPublicacion } = require('./textoPublico');   // textos visibles sin palabras vetadas

const esPublicacion = o => o && typeof o === 'object' && !Array.isArray(o) && 'link' in o && o.category !== 'Video'
    && ('title' in o || 'titulo' in o) && ('_id' in o || 'id' in o);

function limpiar(x, prof = 0, conEnlace = false) {
    if (prof > 5 || !x || typeof x !== 'object') return x;
    if (Array.isArray(x)) return x.map(v => limpiar(v, prof + 1, conEnlace));
    if (x instanceof Date || (x.constructor && x.constructor.name === 'ObjectId')) return x;
    if (typeof x.toJSON === 'function' && !(x.constructor === Object)) x = x.toJSON();
    const out = {};
    if ('title' in x || 'titulo' in x) x = filtrarPublicacion(x);
    const quitar = !conEnlace && esPublicacion(x);
    for (const [k, v] of Object.entries(x)) {
        if (quitar && k === 'link') { const d = destino(v); if (d) out.linkDominio = d.dominio; continue; }   // solo el dominio: «Enlace externo · mediafire.com»
        out[k] = (v && typeof v === 'object') ? limpiar(v, prof + 1, conEnlace) : v;
    }
    return out;
}

/**
 * @param {object} o { usuarioOpcional(req) → nombre | null }
 */
function middleware({ usuarioOpcional }) {
    return (req, res, next) => {
        if (req.method !== 'GET' || /^\/admin\b/.test(req.path) || /^\/acceso-directo\b/.test(req.path)) return next();
        // El autor viendo su propio perfil necesita sus enlaces (editar publicación)
        const m = req.path.match(/^\/items\/user\/([^/]+)$/);
        const propio = !!(m && (yo => yo && yo === decodeURIComponent(m[1]).toLowerCase())(usuarioOpcional(req)));
        const json = res.json.bind(res);
        res.json = cuerpo => json(limpiar(cuerpo, 0, propio));   // en su propio perfil conserva los enlaces
        next();
    };
}

module.exports = { middleware, limpiar };
