/**
 * Mandarle un mensaje a alguien, dicho de muchas formas: cuáles valen y cuáles no. Lo que no se pidió claro no se manda.
 * Sin red ni base. Autónomo: `node test/nexaPideMensaje.test.js`.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const P = require('../modulos/nexus/plan');
const TODAS = new Set(P.TIPOS);
const pasa = (tipo, frase, paso, anterior) => { const r = P.validarPlan({ pasos: [{ tipo, ...paso }] }, TODAS, `${frase} ${anterior?.frase || ''}`, { frase, anterior }); return r.pasos.length === 1 && !r.improvisar; };
const manda = (frase, contacto, texto, anterior) => pasa('whatsapp', frase, { contacto, texto }, anterior);

const SI = [
    ['cuéntale a mi mamá que ya llegué', 'mi mamá', 'ya llegué'],
    ['cuéntele a don Luis que mañana no voy', 'don Luis', 'mañana no voy'],
    ['Nexa, por favor cuéntale a Juan Pérez que gané', 'Juan Pérez', 'gané'],
    ['avísele a mi jefe que voy tarde', 'mi jefe', 'voy tarde'],
    ['quiero que le avises a mi mamá que ya salí', 'mi mamá', 'ya salí'],
    ['quiero que le avise a mi hermano que ya comí', 'mi hermano', 'ya comí'],
    ['necesito que le digas a Ana que no hay clase', 'Ana', 'no hay clase'],
    ['quisiera que le escribas a Pedro que lo espero', 'Pedro', 'lo espero'],
    ['me gustaría que le cuentes a mi tía que aprobé', 'mi tía', 'aprobé'],
    ['¿le puedes avisar a mi mamá que ya llegué?', 'mi mamá', 'ya llegué'],
    ['le puedes contar a Sara que ya compré los tiquetes', 'Sara', 'ya compré los tiquetes'],
    ['¿puedes avisarle a mi papá que voy en camino?', 'mi papá', 'voy en camino'],
    ['¿me puedes decirle a Laura que la llamo luego?', 'Laura', 'la llamo luego'],
    ['oye Nexa, ¿podrías avisarle a Camilo que se cancela?', 'Camilo', 'se cancela'],
    ['hazle saber a mi mamá que llegué bien', 'mi mamá', 'llegué bien'],
    ['hágale saber a la profesora que mi hijo está enfermo', 'la profesora', 'mi hijo está enfermo'],
    ['quiero que le hagas saber a Marta que sí voy', 'Marta', 'sí voy'],
    ['infórmale a mi jefe que terminé', 'mi jefe', 'terminé'],
    ['infórmele a Carlos que ya pagué', 'Carlos', 'ya pagué'],
    ['coméntale a Diego que hay reunión a las tres', 'Diego', 'hay reunión a las tres'],
    ['ayúdame, cuéntale a mi mamá que ya llegué'.replace('ayúdame, ', 'hazme el favor y '), 'mi mamá', 'ya llegué'],
    ['cuéntale a mi mamá por WhatsApp que no se preocupe', 'mi mamá', 'no te preocupes, todo bien'],
    ['cuéntales a mis hermanos que ya nació', 'mis hermanos', 'ya nació'],
];
const NO = [
    // Preguntado
    ['¿le avisaste a mi mamá?', 'mi mamá', 'ya llegué'], ['¿le contaste a mi mamá que ya llegué?', 'mi mamá', 'ya llegué'], ['¿ya le avisaron a Juan que voy?', 'Juan', 'voy'],
    ['¿qué le cuento a mi mamá?', 'mi mamá', 'hola'], ['¿cómo le cuento a mi mamá que perdí el examen?', 'mi mamá', 'perdí el examen'], ['¿quién le avisa a Juan que ya llegué?', 'Juan', 'ya llegué'],
    ['¿será que le cuento a mi mamá que ya llegué?', 'mi mamá', 'ya llegué'], ['¿crees que deba avisarle a Juan que voy tarde?', 'Juan', 'voy tarde'], ['¿le aviso a mi mamá que ya llegué?', 'mi mamá', 'ya llegué'],
    ['¿por qué quieres que le avise a Juan que voy?', 'Juan', 'voy'], ['¿y si le avisas a mi mamá que ya llegué?', 'mi mamá', 'ya llegué'],
    // Negado
    ['no le avises a mi mamá que ya llegué', 'mi mamá', 'ya llegué'], ['no le cuentes a Juan que perdí', 'Juan', 'perdí'], ['no quiero que le avises a mi mamá que ya llegué', 'mi mamá', 'ya llegué'],
    ['no hace falta que le avises a Juan que voy', 'Juan', 'voy'], ['nunca le cuentes a mi papá que salí', 'mi papá', 'salí'], ['ya no le avises a mi mamá que voy', 'mi mamá', 'voy'],
    ['mejor no le cuentes a Ana que gané', 'Ana', 'gané'], ['no puedes avisarle a Juan que voy', 'Juan', 'voy'],
    ['cuéntale a mi mamá que ya llegué, no, mejor no', 'mi mamá', 'ya llegué'], ['infórmale a Juan que voy, olvídalo', 'Juan', 'voy'], ['cuéntale a Ana que gané, mentiras', 'Ana', 'gané'],
    // Pasado o contado
    ['ya le avisé a mi mamá que llegué', 'mi mamá', 'llegué'], ['ayer le conté a Juan que gané', 'Juan', 'gané'], ['mi mamá quería que le avisara a Juan que voy', 'Juan', 'voy'],
    ['quería que le avisaras a mi mamá que ya llegué', 'mi mamá', 'ya llegué'], ['me dijo: cuéntale a tu mamá que ya llegué', 'tu mamá', 'ya llegué'], ['él quiere que le avises a Juan que voy', 'Juan', 'voy'],
    ['mi jefe me pidió infórmale a Carlos que ya pagué', 'Carlos', 'ya pagué'], ['la canción dice cuéntale a ella que la quiero', 'ella', 'la quiero'],
    // Sin mensaje claro
    ['cuéntale un chiste a mi mamá', 'mi mamá', 'un chiste'], ['cuéntale algo a Juan', 'Juan', 'algo'], ['cuéntale a mi mamá', 'mi mamá', 'hola'], ['quiero que le avises a mi mamá', 'mi mamá', 'ya llegué'],
    ['infórmale sobre el partido a Juan', 'Juan', 'el partido'], ['cuéntame qué le pasó a Juan', 'Juan', 'qué pasó'], ['cuéntame de la profesora que ganó el premio', 'la profesora', 'ganó el premio'],
    // Para otro momento o con condición
    ['cuando llegue, cuéntale a mi mamá que ya llegué', 'mi mamá', 'ya llegué'], ['si llueve infórmale a Juan que no voy', 'Juan', 'no voy'], ['mañana cuéntale a Ana que gané', 'Ana', 'gané'],
    ['cuéntale a mi mamá que ya llegué cuando yo te diga', 'mi mamá', 'ya llegué'], ['recuérdame contarle a mi mamá que ya llegué', 'mi mamá', 'ya llegué'],
    // El modelo puso a otro, u otra cosa
    ['cuéntale a mi mamá que ya llegué', 'Carlos', 'ya llegué'], ['cuéntale a mi mamá que ya llegué', 'mi mamá', 'necesito dinero'], ['infórmale a Juan que voy', 'Juan', ''],
];
test('formas de pedir un mensaje que valen', () => { const mal = SI.filter(([f, c, t]) => !manda(f, c, t)).map(x => x[0]); assert.deepEqual(mal, []); });
test('lo preguntado, negado, pasado, contado, condicionado o sin mensaje no se manda', () => { const mal = NO.filter(([f, c, t]) => manda(f, c, t)).map(x => x.join(' · ')); assert.deepEqual(mal, []); });
test('contestar la pregunta de Nexa completa el pedido; decir que no, no', () => {
    const a = { frase: 'cuéntale a Juan', pregunta: '¿Qué le cuento a Juan?' };
    assert.ok(manda('que ya llegué', 'Juan', 'ya llegué', a) || manda('ya llegué', 'Juan', 'ya llegué', a));
    for (const f of ['no, mejor no', 'nada', 'olvídalo', '¿qué le dirías tú?', 'que le dirias tu', 'cancela', 'espera']) assert.ok(!manda(f, 'Juan', f, a), f);
    assert.ok(!manda('ya llegué', 'Juan', 'ya llegué', { frase: '¿le avisaste a Juan?', pregunta: '¿Qué le digo a Juan?' }));
    assert.ok(!manda('ya llegué', 'Juan', 'ya llegué', { frase: 'no le cuentes a Juan', pregunta: '¿Qué le cuento a Juan?' }));
});
test('responder el chat abierto: solo si no se nombra a otra persona', () => {
    assert.ok(pasa('responder', 'cuéntale que ya voy', { texto: 'ya voy' })); assert.ok(!pasa('responder', 'cuéntale a Pedro que ya voy', { texto: 'ya voy' }));
});
test('lo que no es un mensaje sigue igual: contar algo no llama, ni publica', () => {
    assert.ok(!pasa('llamar', 'cuéntale a mi mamá que ya llegué', { contacto: 'mi mamá' })); assert.ok(manda('dile a mi mamá que ya llegué', 'mi mamá', 'ya llegué'));
});
