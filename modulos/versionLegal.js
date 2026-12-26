/**
 * Versión de los documentos legales que se acepta en la biblioteca.
 *
 * Es la misma versión que muestran los documentos («Versión 9.3» en los Términos y
 * «Versión 4.8» en la Privacidad). Al publicar una versión nueva de cualquiera de los
 * dos, cámbiala aquí, en public/js/11-bienvenida.js y en login.html (TERMINOS_VERSION): a todos se les
 * vuelve a pedir la aceptación. test/aceptacionLegal.test.js falla si no coinciden.
 */
'use strict';

const TERMINOS = '9.3';
const PRIVACIDAD = '4.8';

// Los documentos completos, para abrirlos desde la app
const DOCUMENTOS = Object.freeze([
    { id: 'terminos', titulo: 'Términos y Condiciones', version: TERMINOS, url: 'https://lurveta.com/public/terminos_condiciones.html' },
    { id: 'privacidad', titulo: 'Política de Privacidad', version: PRIVACIDAD, url: 'https://lurveta.com/public/politica-privacidad.html' },
]);
// Lo que la app de Nexa muestra y lee en voz alta antes de aceptar, una idea por renglón. Es un resumen: mandan los documentos.
// Se revisa con ellos cada vez que cambian; no puede prometer nada que ellos no digan.
const RESUMEN_APP = Object.freeze([
    'Nexa para Android es una beta, una versión de prueba: puede fallar o equivocarse. No la uses como único medio para algo importante.',
    'Debes tener 18 años o más.',
    'Para hacer lo que pides, lo que dices y el texto o la imagen de tu pantalla pueden ir a Lurveta y a Groq, que pone la inteligencia artificial. Pueden incluir mensajes y nombres de otras personas.',
    'Tu conversación queda 30 días en tu cuenta. Lurveta no guarda la imagen de tu pantalla ni la de tu cámara. Tu voz la convierte en texto tu Android, que puede usar el servicio de Google; Lurveta no recibe el audio.',
    'Cada permiso se pide cuando enciendes su función, y puedes quitarlo en los ajustes de Android. Nexa no entra a aplicaciones de bancos ni guarda tu PIN.',
    'La emergencia llama y escribe a tus contactos desde tu teléfono, sin internet. Depende de tu señal, tu saldo y tus permisos. No reemplaza la línea de emergencias de tu país, y no depende de que aceptes esto.',
    'Si no aceptas, tu cuenta, tus Lurs y tu saldo ganado quedan iguales, y puedes pedir tus datos, tu saldo o el cierre de la cuenta por correo.',
]);
const CONTACTO = 'mr.m0onster@protonmail.com';   // el mismo de los documentos y del aviso de la biblioteca

module.exports = { TERMINOS, PRIVACIDAD, DOCUMENTOS, RESUMEN_APP, CONTACTO, VERSION: `T${TERMINOS}-P${PRIVACIDAD}` };
