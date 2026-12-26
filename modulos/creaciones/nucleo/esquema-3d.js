'use strict';
const S = { type: 'string' }, N = { type: 'number' };
const obj = p => ({ type: 'object', additionalProperties: false, required: Object.keys(p), properties: p });
const lista = items => ({ type: 'array', items });
const f = (t, p) => obj({ tipo: { type: 'string', enum: [t] }, ...p });
const en = (...l) => ({ type: 'string', enum: l });
const FORMAS = {
  caja: f('caja', { ancho: N, alto: N, fondo: N, redondeo: N }),
  caja_hueca: f('caja_hueca', { ancho: N, alto: N, fondo: N, pared: N, abierta: en('arriba', 'abajo', 'frente', 'atras') }),
  cilindro: f('cilindro', { diametro: N, diametro_arriba: N, alto: N }),
  tubo: f('tubo', { diametro: N, hueco: N, alto: N }),
  esfera: f('esfera', { diametro: N, mitad: { type: 'boolean' } }),
  aro: f('aro', { diametro: N, grosor: N }),
  torno: f('torno', { perfil: lista(obj({ radio: N, altura: N })) }),
  placa: f('placa', { contorno: lista(obj({ x: N, y: N })), agujeros: lista(obj({ x: N, y: N, diametro: N })), grosor: N }),
  varilla: f('varilla', { puntos: lista(obj({ x: N, y: N, z: N })), grosor: N }),
};
const MATERIALES = ['metal', 'metal_oscuro', 'oro', 'cobre', 'plastico', 'plastico_brillante', 'goma', 'vidrio', 'madera', 'tela', 'piel', 'piedra', 'pintura', 'luz'];
const xyz = obj({ x: N, y: N, z: N });
const ESQUEMA3D = obj({
  nombre: S, descripcion: S, voz: S, unidad: en('mm', 'cm', 'm'), supuse: lista(S),
  piezas: lista(obj({
    id: S, nombre: S, para_que: S, forma: { anyOf: Object.values(FORMAS) },
    eje: en('y', 'x', 'z'), giro: xyz,
    junto_a: { type: ['string', 'null'] }, cara: en('centro', 'arriba', 'abajo', 'derecha', 'izquierda', 'frente', 'atras'), mover: xyz,
    repetir: { anyOf: [{ type: 'null' }, obj({ modo: en('circulo'), veces: { type: 'integer' }, radio: N }), obj({ modo: en('fila'), veces: { type: 'integer' }, paso: xyz }), obj({ modo: en('espejo'), eje: en('x', 'z') })] },
    material: en(...MATERIALES), color: S,
  })),
});
module.exports = { ESQUEMA3D, FORMAS, MATERIALES };
