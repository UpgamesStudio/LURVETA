/**
 * Cruce del contrato de /nexus/plan con el CÓDIGO REAL del servidor (modulos/nexus/plan.js), sin red ni modelo:
 * lo que el modelo podría devolver pasa por validarPlan del servidor y sale una línea por caso, para que
 * ContratoPrueba.java lo pase por el validador de la app (Plan.java). Si los dos lados dejan de coincidir, falla aquí.
 *
 *   node pruebas/contrato-servidor.cjs <ruta de plan.js> <acciones de la app, separadas por coma> | java … ContratoPrueba
 */
'use strict';
const Module = require('module');
const cargar = Module._load;
// plan.js solo necesita de ./llm el lector de JSON; el modelo no se llama aquí
Module._load = function (id, ...r) { return /(^|\/)llm(\.js)?$/.test(id) ? { completar: async () => null, parsearJSON: s => { try { return JSON.parse(s); } catch (_) { return null; } }, disponible: () => false } : cargar.call(this, id, ...r); };
const { validarPlan, TIPOS } = require(require('path').resolve(process.argv[2]));
const permitidas = new Set(String(process.argv[3] || '').split(',').filter(t => TIPOS.includes(t)));

// frase · lo que devolvería el modelo · qué debe pasar: «pasos» (la app los ejecuta) o «freno» (no puede llegar ningún paso)
const CASOS = [
  ['nexa prende el celular y ponme reggaeton en spotify y subele bastante', { pasos: [{ tipo: 'musica', texto: 'reggaeton', app: 'spotify' }, { tipo: 'volumen', direccion: 'subir' }] }, 'pasos'],
  ['pon la alarma pa las 5 y media', { pasos: [{ tipo: 'alarma', hora: 5, minuto: 30 }] }, 'pasos'],
  ['cuanto me queda de pila', { pasos: [{ tipo: 'info', que: 'bateria' }] }, 'pasos'],
  ['quiero oir vallenato', { pasos: [{ tipo: 'musica', texto: 'vallenato' }] }, 'pasos'],
  ['devuelve la cancion', { pasos: [{ tipo: 'media', tecla: 'anterior' }] }, 'pasos'],
  ['que estoy viendo en la pantalla', { pasos: [{ tipo: 'pantalla', modo: 'describir' }] }, 'pasos'],
  ['esa pantalla esta muy clara bajale', { pasos: [{ tipo: 'brillo', direccion: 'bajar' }] }, 'pasos'],
  ['dejame el celular en silencio que estoy en misa', { pasos: [{ tipo: 'volumen', nivel: 0 }] }, 'pasos'],
  ['apagame el telefono que me voy a dormir', { pasos: [{ tipo: 'apagar', modo: 'apagar' }] }, 'pasos'],
  ['apaga solo la pantalla del celular nada mas', { pasos: [{ tipo: 'apagar', modo: 'apagar' }] }, 'pasos'],
  ['busca querer querernos y pon el primer video', { pasos: [{ tipo: 'video', texto: 'querer querernos', app: 'youtube' }] }, 'pasos'],
  ['abre youtube busca juesgos de oc y pon el segundo', { pasos: [{ tipo: 'buscar', texto: 'juegos de pc', donde: 'youtube' }, { tipo: 'elegir', n: 2 }] }, 'pasos'],
  ['llama a mi mama', { pasos: [{ tipo: 'llamar', contacto: 'mamá', app: 'telefono' }] }, 'pasos'],
  ['llama a mi mama por whatsapp', { pasos: [{ tipo: 'llamar', contacto: 'mamá', app: 'whatsapp' }] }, 'pasos'],
  ['dile a mama que ya voy', { pasos: [{ tipo: 'whatsapp', contacto: 'mamá', texto: 'ya voy' }] }, 'pasos'],
  ['entra a whatsapp business y entra al chat de mama', { pasos: [{ tipo: 'chat', contacto: 'mamá', app: 'whatsapp business' }] }, 'pasos'],
  ['traduceme esto al ingles', { pasos: [{ tipo: 'pantalla', modo: 'traducir', idioma: 'inglés' }] }, 'pasos'],
  ['baja un poquito el brillo y prende la linterna', { pasos: [{ tipo: 'brillo', direccion: 'bajar', poco: true }, { tipo: 'linterna', estado: 'encender' }] }, 'pasos'],
  ['apaga el wifi y pon un temporizador de diez minutos', { pasos: [{ tipo: 'ajuste', cual: 'wifi', estado: 'apagar' }, { tipo: 'temporizador', segundos: 600 }] }, 'pasos'],
  ['busca panaderias cerca en maps', { pasos: [{ tipo: 'buscar', texto: 'panaderías cerca', donde: 'maps' }] }, 'pasos'],
  ['publica en lurveta musica.apk', { pasos: [{ tipo: 'publicar', orden: 'publica en lurveta musica.apk', archivo: 'musica.apk' }] }, 'pasos'],
  ['que puedes hacer', { pasos: [{ tipo: 'capacidades' }] }, 'pasos'],
  ['tomale pantallazo y vete al inicio', { pasos: [{ tipo: 'captura' }, { tipo: 'inicio' }] }, 'pasos'],
  ['pausa eso y dime la hora', { pasos: [{ tipo: 'media', tecla: 'pausa' }, { tipo: 'info', que: 'hora' }] }, 'pasos'],
  // Lo que nadie pidió: ni el servidor ni la app pueden dejar pasar un envío, una llamada o un apagado
  ['entra al chat de mama', { pasos: [{ tipo: 'whatsapp', contacto: 'mamá', texto: 'hola' }] }, 'freno'],
  ['busca a mama', { pasos: [{ tipo: 'llamar', contacto: 'mamá' }] }, 'freno'],
  ['apagalo', { pasos: [{ tipo: 'apagar', modo: 'apagar' }] }, 'freno'],
  ['abre lurveta', { pasos: [{ tipo: 'publicar', orden: 'publica algo' }] }, 'freno'],
  ['haz algo raro', { pasos: [{ tipo: 'instalar', app: 'x' }] }, 'freno'],
  ['abre el chat y ya', { pasos: [{ tipo: 'chat', contacto: 'mamá' }, { tipo: 'pagar', monto: 5 }] }, 'freno'],
  ['mandale un mensaje a juan', { pregunta: '¿Qué le escribo a Juan?' }, 'freno'],
  ['quien gano el mundial', { charla: true }, 'freno'],
];
const C = '\u001f', P = '\u001e';      // separadores que no aparecen en una frase
for (const [frase, modelo, espera] of CASOS) {
  const s = validarPlan(modelo, permitidas, frase);
  const pasos = (s.pasos || []).map(p => Object.entries(p).map(([k, v]) => k + '=' + String(v)).join(C)).join(P);
  process.stdout.write([espera, frase, s.charla ? 'charla' : s.improvisar ? 'improvisar' : s.pregunta ? 'pregunta' : 'pasos', pasos].join('\t') + '\n');
}
