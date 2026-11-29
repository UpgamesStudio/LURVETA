/**
 * Versión de los documentos legales que se acepta en la biblioteca.
 *
 * Es la misma versión que muestran los documentos («Versión 8.4» en los Términos y
 * «Versión 4.3» en la Privacidad). Al publicar una versión nueva de cualquiera de los
 * dos, cámbiala aquí y en public/js/11-bienvenida.js (TERMINOS_VERSION): a todos se les
 * vuelve a pedir la aceptación. test/aceptacionLegal.test.js falla si no coinciden.
 */
'use strict';

const TERMINOS = '8.4';
const PRIVACIDAD = '4.3';

module.exports = { TERMINOS, PRIVACIDAD, VERSION: `T${TERMINOS}-P${PRIVACIDAD}` };
