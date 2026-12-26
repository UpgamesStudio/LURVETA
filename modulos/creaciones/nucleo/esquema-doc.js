'use strict';
// Lo que la IA llena para Word y PDF, Excel y presentaciones. Nunca escribe el archivo ni una fórmula: describe y Lurveta arma.
const S = { type: 'string' }, SN = { type: ['string', 'null'] }, N = { type: 'number' };
const obj = p => ({ type: 'object', additionalProperties: false, required: Object.keys(p), properties: p });
const lista = items => ({ type: 'array', items }), en = (...l) => ({ type: 'string', enum: l }), b = (t, p) => obj({ tipo: en(t), ...p });
const { BLOQUES, COLORES } = require('./esquema-pagina');
const comun = { titulo: S, color: en(...COLORES), voz: S, faltan: lista(S) };
const DOC = {
  texto: BLOQUES.texto, puntos: BLOQUES.puntos, pasos: BLOQUES.pasos, tabla: BLOQUES.tabla, cuentas: BLOQUES.cuentas, linea: BLOQUES.linea, nota: BLOQUES.nota,
  datos: b('datos', { titulo: SN, datos: lista(obj({ que: S, valor: SN })) }),
  firmas: b('firmas', { firmas: lista(obj({ nombre: SN, cargo: SN })) }),
  hoja_nueva: b('hoja_nueva', {}),
};
const ESQUEMA_DOC = obj({ ...comun, clase: en('trabajo', 'carta', 'informe', 'hoja_de_vida', 'cotizacion', 'acta', 'otro'), subtitulo: SN, lugar_y_fecha: SN, portada: { type: 'boolean' }, bloques: lista({ anyOf: Object.values(DOC) }) });
const ESQUEMA_HOJA = obj({ ...comun, moneda: en('COP', 'USD', 'EUR', 'MXN', 'PEN', 'CLP', 'ARS'), hojas: lista(obj({
  nombre: S,
  columnas: lista(obj({ nombre: S, clase: en('texto', 'numero', 'plata', 'porcentaje', 'fecha'), calcula: { anyOf: [{ type: 'null' }, obj({ op: en('multiplica', 'suma', 'resta', 'divide', 'promedio', 'porcentaje_de', 'saldo'), con: lista(S), por: { type: ['number', 'null'] } })] }, total: { anyOf: [{ type: 'null' }, en('suma', 'promedio', 'cuenta', 'maximo', 'minimo')] } })),
  filas: lista(lista({ type: ['string', 'number', 'null'] })), filas_vacias: { type: 'integer' },
})) });
const LAM = {
  puntos: b('puntos', { titulo: S, puntos: lista(S) }),
  frase: b('frase', { texto: S }),
  cifra: b('cifra', { titulo: S, valor: S, explica: S }),
  dos: b('dos', { titulo: S, izquierda: obj({ nombre: S, puntos: lista(S) }), derecha: obj({ nombre: S, puntos: lista(S) }) }),
  linea: b('linea', { titulo: S, momentos: lista(obj({ cuando: S, que: S })) }),
  barras: b('barras', { titulo: S, unidad: S, barras: lista(obj({ nombre: S, valor: N })) }),
  tabla: b('tabla', { titulo: S, columnas: lista(S), filas: lista(lista(S)) }),
};
const ESQUEMA_PRES = obj({ ...comun, subtitulo: SN, laminas: lista(obj({ lamina: { anyOf: Object.values(LAM) }, para_decir: S })) });
module.exports = { ESQUEMA_DOC, ESQUEMA_HOJA, ESQUEMA_PRES, DOC, LAM };
