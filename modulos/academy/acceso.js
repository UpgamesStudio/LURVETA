/**
 * Lurveta Academy · quién puede ver qué. ÚNICA autoridad: el servidor.
 *
 * Una sesión es accesible si se cumple CUALQUIERA de:
 *   - es gratuita: está entre las primeras `leccionesGratis` del primer módulo (o marcada gratis);
 *   - el usuario adquirió el curso (adquisición «activa»: compra o cortesía). Permanente;
 *   - el usuario tiene Premium con Academy vigente (`academyHasta` > ahora). Solo lo dan los
 *     planes mensual y anual comprados con esta versión; el semanal no lo incluye;
 *   - pertenece a un espacio Business cuyo plan vigente incluye Academy (`u.academyNegocio`, que
 *     calcula el servidor con businessEquipos.academyDe en cada petición; nunca viene del navegador).
 * Lo publicado manda: una sesión sin versión publicada no existe para el estudiante.
 */
'use strict';

const PRECIO_UC = 650;                        // precio fijo de cada curso completo (no se configura por curso)

const ahora = () => new Date();
const premiumAcademy = u => !!(u?.academyHasta && new Date(u.academyHasta) > ahora());
const premiumVigente = u => !!(u?.planHasta && new Date(u.planHasta) > ahora());
const negocioAcademy = u => !!u?.academyNegocio && (!u.academyNegocio.hasta || new Date(u.academyNegocio.hasta) > ahora());

/** Modo prueba: los cursos marcados `prueba` solo existen fuera de producción (o si se fuerza con la variable). */
function modoPrueba(env = process.env) {
    if (env.ACADEMY_MODO_PRUEBA === '1') return true;
    if (env.ACADEMY_MODO_PRUEBA === '0') return false;
    return (env.NODE_ENV || 'development') !== 'production';
}
/** Filtro de cursos visibles para estudiantes. */
const filtroVisible = (env) => ({ estado: 'publicado', p: { $ne: null }, ...(modoPrueba(env) ? {} : { prueba: { $ne: true } }) });

/**
 * Marca qué sesiones publicadas son gratis. `modulos` y `lecciones` ya ordenados y publicados.
 * → Set de claves de sesión gratuitas.
 */
function gratuitas(cursoP, modulos, lecciones) {
    const set = new Set();
    const primero = modulos[0]?.clave;
    const n = Math.max(0, cursoP?.leccionesGratis ?? 3);
    let i = 0;   // posición dentro del primer módulo: «leccionesGratis: 3» = sesiones 1, 2 y 3
    for (const l of lecciones) {
        const pos = l.moduloClave === primero ? i++ : Infinity;
        if (l.p.gratis === true || (l.p.gratis !== false && pos < n)) set.add(l.clave);
    }
    return set;
}

/**
 * Acceso completo al curso. → { tipo: 'adquirido'|'premium'|'business'|null, permanente, hasta }
 * `u` = documento del usuario con planId planHasta academyHasta.
 */
function accesoCurso({ u, adquisicion }) {
    if (adquisicion?.estado === 'activa') return { tipo: 'adquirido', permanente: true };
    if (premiumAcademy(u)) return { tipo: 'premium', permanente: false, hasta: u.academyHasta };
    if (negocioAcademy(u)) return { tipo: 'business', permanente: false, hasta: u.academyNegocio.hasta };
    return { tipo: null };
}

module.exports = { PRECIO_UC, premiumAcademy, negocioAcademy, premiumVigente, modoPrueba, filtroVisible, gratuitas, accesoCurso };
