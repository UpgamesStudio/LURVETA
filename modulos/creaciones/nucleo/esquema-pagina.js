'use strict';
// Lo que la IA de Nexa llena para una página. Formato exacto (json_schema estricto): todo obligatorio, sin campos de más.
const S = { type: 'string' }, SN = { type: ['string', 'null'] }, N = { type: 'number' }, NN = { type: ['number', 'null'] };
const obj = p => ({ type: 'object', additionalProperties: false, required: Object.keys(p), properties: p });
const lista = items => ({ type: 'array', items });
const bloque = (tipo, p) => obj({ tipo: { type: 'string', enum: [tipo] }, ...p });
const BLOQUES = {
  texto: bloque('texto', { titulo: SN, parrafos: lista(S) }),
  puntos: bloque('puntos', { titulo: SN, puntos: lista(obj({ nombre: S, detalle: S })) }),
  pasos: bloque('pasos', { titulo: SN, pasos: lista(obj({ que: S, detalle: SN })) }),
  ciclo: bloque('ciclo', { titulo: SN, etapas: lista(obj({ nombre: S, detalle: S })) }),
  linea: bloque('linea', { titulo: SN, momentos: lista(obj({ cuando: S, que: S })) }),
  tabla: bloque('tabla', { titulo: SN, columnas: lista(S), filas: lista(lista(S)) }),
  barras: bloque('barras', { titulo: S, unidad: S, barras: lista(obj({ nombre: S, valor: N })) }),
  cifras: bloque('cifras', { titulo: SN, cifras: lista(obj({ valor: S, que: S })) }),
  formula: bloque('formula', { titulo: SN, formula: S, se_lee: S, explica: SN }),
  cuentas: bloque('cuentas', { titulo: SN, moneda: { type: 'string', enum: ['COP', 'USD', 'EUR', 'MXN', 'PEN', 'CLP', 'ARS'] }, items: lista(obj({ que: S, cantidad: N, precio: N })), descuento_pct: NN, iva_pct: NN, nota: SN }),
  preguntas: bloque('preguntas', { titulo: SN, preguntas: lista(obj({ pregunta: S, opciones: lista(S), correcta: { type: 'integer' }, porque: S })) }),
  evento: bloque('evento', { titulo: SN, fecha: SN, hora: SN, lugar: SN, nota: SN }),
  marcar: bloque('marcar', { titulo: SN, cosas: lista(S) }),
  nota: bloque('nota', { titulo: SN, texto: S }),
};
const COLORES = ['ambar', 'azul', 'verde', 'coral', 'violeta'];
const ESQUEMA = obj({
  titulo: S, bajada: S, color: { type: 'string', enum: COLORES }, voz: S,
  faltan: lista(S), bloques: lista({ anyOf: Object.values(BLOQUES) }),
});
module.exports = { ESQUEMA, BLOQUES, COLORES };
