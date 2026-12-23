/**
 * rutaSegura.js — La ruta de una petición lista para escribirla en los registros.
 *
 * Algunas rutas llevan una clave dentro de la propia dirección (el conector MCP, el enlace de verificar el correo).
 * Esa parte nunca se escribe: quien lea los registros no debe poder usarla. También se tapa cualquier tramo que sea
 * solo una clave hexadecimal larga (32 o más), por si aparece en otra ruta o en una dirección mal escrita.
 */
'use strict';

const TRAS = /(\/(?:mcp|verify-email)\/+)[^/]+/gi;
const HEX_LARGO = /\/[a-f0-9]{32,}(?=\/|$)/gi;

const paraRegistro = ruta => String(ruta ?? '').replace(TRAS, '$1[oculto]').replace(HEX_LARGO, '/[oculto]').slice(0, 300);

module.exports = { paraRegistro };
