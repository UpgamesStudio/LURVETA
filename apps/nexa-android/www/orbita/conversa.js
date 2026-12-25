/**
 * Órbita · conversar. Cuando Nexa pregunta algo, se queda escuchando sola: el aro abierto y «Te escucho» van primero, y los
 * botones siguen ahí, debajo y en segundo plano. No hay que tocar nada para contestar ni decir «Nexa» otra vez.
 *
 * O.conversa.entiende no toca el DOM (se prueba con Node): convierte una respuesta natural en la acción de esa pantalla.
 * O.conversa.une pone la franja en una pantalla. Al final, todas las que preguntan quedan unidas. Se carga de último.
 */
(function (raiz) {
  'use strict';
  const O = raiz.Orbita;
  const SI = /\b(?:si|sip|claro|dale|de una|hagale|hazlo|por favor|ok|okey|okay|bueno|listo|correcto|perfecto|asi esta bien|esta bien|exacto|obvio)\b/, NO = /\b(?:no|nop|nada|negativo|para nada|tampoco)\b/;
  /**
   * Cada pantalla que pregunta: `di`, lo que se lee bajo «Te escucho», y qué frase lleva a qué acción. Va primero lo específico;
   * después, `no` y `si`, la acción de un no o un sí a secas.
   */
  const PREGUNTAN = {
    ayContactos: { di: 'Dime un nombre' },
    ayAgregar: { di: 'Di «sí» o qué cambio', si: 'guardar', no: 'cambiar', cancelar: /\bcancel/ },
    ayVolumen: { di: 'Di «no» si fue sin querer', ambar: true, no: 'no', si: 'ya', frases: { no: /\bsin querer|falsa alarma|cancel|estoy bien/, ya: /\bllama|ayuda/ } },
    aySigue: { di: 'Di «sí» o «no contestó»', ambar: true, si: 'hable', no: 'siguiente', frases: { hable: /\bya hable|si pude|falsa alarma|estoy bien/, siguiente: /\bllama|siguiente|buzon/ } },
    aySinSenal: { di: 'Di «haz ruido» o «falsa alarma»', ambar: true, frases: { falsa: /\bfalsa alarma|estoy bien|cancel/, ruido: /\bruido|suena|pita|grita/ } },
    ayNadie: { di: 'Di «sí» o un nombre', ambar: true, si: 'si', frases: { si: /\b123|emergencias|marca|policia|ambulancia|bomberos/ } },
    ayBien: { di: 'Di «sí» o «no»', si: 'avisar', no: 'no', frases: { avisar: /\bavisa/ } },
    camMirar: { di: 'Pregúntame lo que quieras', frases: { billete: /\bbillete|de cuanto|cuanta plata/, papel: /\blee|papel|carta|recibo|que dice/, frente: /\bfrente|que hay|que ves|que es/ } },
    camFrente: { di: 'Pregúntame algo más', no: 'cerrar', frases: { otra: /\botra vez|mira de nuevo|vuelve a mirar/, cerrar: /\bcierra|eso es todo|gracias/ } },
    camPapel: { di: '¿Te leo el resto?', si: 'todo', no: 'otro', frases: { recordar: /\brecuerda|avisame/, otro: /\botro/, todo: /\btodo|el resto|sigue|repite|otra vez/ } },
    camBillete: { di: 'Muéstrame otro o di «listo»', no: 'cerrar', frases: { otro: /\botro|este|siguiente/, cerrar: /\bcierra|listo|eso es todo|gracias/ } },
    camDuda: { di: 'Di «ya» cuando lo acerques', si: 'otra', frases: { segundo: /\blinterna|luz|internet/, otra: /\bya|ahora|otra vez|mira/ } },
    msQuien: { di: 'Di «léemelos» o un nombre', si: 'todos', no: 'no', frases: { todos: /\btodos|leemelos|leelos/, no: /\bdespues|luego|mas tarde/ } },
    msLee: { di: 'Contéstame o di «sigue»', no: 'siguiente', si: 'siguiente', frases: { responder: /\bresponde|contesta|dile/, repetir: /\brepite|otra vez|que dijo|como asi/, siguiente: /\bsigue|siguiente|otro/ } },
    msAudio: { di: 'Di «sí» o «no»', si: 'si', no: 'no', frases: { si: /\bponlo|escuchar|reproduce|quiero oir/, no: /\bsigue|siguiente|despues|luego/ } },
    recGuardado: { di: 'Di «sí» o corrígeme', si: 'bien', frases: { borrar: /\bborra|cancela|quita/ } },
    recFalta: { di: 'Di la hora' },
    recSuena: { di: 'Contéstame sin tocar nada', ambar: false, si: 'listo', no: 'luego', frases: { luego: /\bminutos?|despues|luego|mas tarde|ahorita|espera/, listo: /\blisto|ya|hecho/ } },
    recPaso: { di: 'Di «ya lo hice» o «luego»', si: 'hecho', no: 'luego', frases: { hecho: /\bya lo hice|ya esta/, luego: /\bhora|luego|despues|mas tarde/ } },
    recLista: { di: 'Di «léemelos» o qué borro', si: 'leer', frases: { leer: /\blee/, nuevo: /\bnuevo|agrega|recuerdame/ } },
    recPagos: { di: 'Di «léemelos» o cuál pagaste', si: 'leer', frases: { leer: /\blee/, nuevo: /\bnuevo|agrega|recuerdame/ } },
    recBorrado: { di: 'Di «deshacer» si fue sin querer', frases: { deshacer: /\bdeshaz|deshacer|sin querer|devuelve/, lista: /\bque (?:mas )?(?:viene|falta|tengo)|los demas/ } },
    enviar: { di: 'Di «espera» o «envíalo»', frases: { esperar: /\bespera|para|detente|alto|cancela/, ya: /\benvialo|mandalo|enviar ya|envia ya/ } },
    cual: { di: 'Di «la primera» o el apellido', frases: { ninguna: /\bningun/ } },
    apagar: { di: 'Di «sí, apágalo» o «no»', si: 'apagar', no: 'nada', frases: { bloquear: /\bpantalla|bloquea/ } },
    llamada: { di: 'Di «sí» o «no»', si: 'contestar', no: 'rechazar', frases: { contestar: /\bcontesta|responde/, rechazar: /\brechaza|cuelga/ } },
    noEntendi: { di: 'Dímelo otra vez', frases: { ultima: /\brepite/, ayuda: /\bque puedes|que sabes|ayuda/ } }
  };
  const limpia = O.orden.limpia, veces = (t, re) => (t.match(new RegExp(re.source, 'g')) || []).length;
  /**
   * @param {string} cual nombre de la pantalla @param {string} oido lo que se oyó @param {string} leyendo lo que Nexa está diciendo ahora: el
   *   micrófono también la oye a ella, y una palabra solo cuenta si suena más veces de las que Nexa la dice.
   * @returns {string|null} la acción (clave de `ac`), o null si hay que tratarlo como una orden normal o preguntar otra vez
   */
  function entiende(cual, oido, leyendo) {
    const q = PREGUNTAN[cual], t = limpia(oido), eco = limpia(leyendo); if (!q || !t) return null;
    const suena = (re, x = t) => veces(x, re) > veces(eco, re);
    // «no lo leas» o «no respondas» no son ni leer ni responder
    const sinNegar = t.replace(/\bno (?:(?:le|lo|la|me|les|los|las|se) )*\w+/g, 'no');
    for (const k in q.frases || {}) if (suena(q.frases[k], sinNegar)) return k;
    if (q.cancelar && suena(q.cancelar, sinNegar)) return 'cancelar';
    if (q.no && suena(NO)) return q.no;
    if (q.si && suena(SI) && !suena(NO)) return q.si;
    return null;
  }
  O.conversa = { PREGUNTAN, entiende };
  if (!O.h || !O.pantallas) return;   // en las pruebas sin navegador no hay pantallas

  const { h, COLOR, entre } = O, P = O.pantallas, { linea } = O.maqueta;
  const ESTADOS = { habla: 'Te hablo', oye: 'Te escucho', pausa: 'Toca para hablar' };
  /**
   * Pone la franja de escucha en el pie. → la misma pantalla con `oido`:
   *   estado('habla' | 'oye' | 'pausa') · nivel(0 a 1), la voz de la persona · oye(texto), lo que se va entendiendo ('' lo borra)
   * Nace en 'oye'. Mientras Nexa habla también escucha: se le puede interrumpir.
   */
  function une(p, { di, ambar, alTocar }) {
    di = p.di || di;
    const pie = p.nodo.querySelector('.ob-pie'), botones = [...pie.querySelectorAll('.ob-boton')], sobra = botones.find(b => b.dataset.ico === 'mic' && /^(?:Hablar|Decir|Preguntar)\b/.test(b.textContent));
    const aro = O.aroQueOye({ r: 22, w: 7, h: 16, pr: 5.6, pd: 2.5, voz: .8, color: ambar ? COLOR.fondo : COLOR.crema, vel: 40 });
    if (ambar) { const [q, f, , d] = aro.nodo.children; q.setAttribute('stroke', '#B97B3C'); f.setAttribute('stroke', COLOR.fondo); d.setAttribute('fill', COLOR.crema); }
    const que = linea(23, '', { p: 500, tag: 'span' }), nota = linea(17, '', { c: 'gris', tag: 'span' }), franja = h('button', { type: 'button', class: 'ob-conv', onclick: () => alTocar && alTocar() }, aro.nodo, h('span', { class: 'ob-conv-t', role: 'status' }, que, nota));
    let estado = '', dicho = '';
    function pinta() {
      const t = dicho ? `«${dicho}»` : ESTADOS[estado], n = dicho ? 'Te oigo' : estado === 'habla' ? 'Puedes interrumpirme' : di;
      if (que.textContent !== t) que.textContent = t; if (nota.textContent !== n) nota.textContent = n; franja.dataset.estado = estado;
    }
    const oido = {
      estado(e) { if (e === estado) return; estado = e; dicho = ''; aro.nivel ? aro.nivel(e === 'oye' ? .35 : 0) : 0; pinta(); },
      nivel(v) { if (estado === 'oye' && aro.nivel) aro.nivel(entre(.25 + v)); },
      /** Si la persona habla encima de Nexa, la franja pasa sola a escuchar. */
      oye(t) { t = String(t || '').trim(); if (t && estado !== 'oye') oido.estado('oye'); dicho = t.length > 34 ? '…' + t.slice(-32).replace(/^\S*\s/, '') : t; pinta(); },
      get estadoActual() { return estado; }, get texto() { return dicho; }
    };
    oido.estado('oye'); if (O.reloj.fijo != null && aro.nivel) aro.pinta({ voz: .8 });
    // El botón de micrófono ya no hace falta: la franja es ese botón
    const quedan = botones.filter(b => b !== sobra), fila = quedan.length ? h('div', { class: 'ob-conv-b' + (quedan.length > 2 ? ' ob-tres' : '') }, quedan) : null;
    if (sobra) franja.addEventListener('click', () => sobra.click());
    pie.replaceChildren(franja, ...(fila ? [fila] : [])); pie.classList.add('ob-pie-conv');
    p.nodo.classList.add('ob-conversa'); p.oido = oido; return p;
  }
  O.conversa.une = une;
  for (const k in PREGUNTAN) {
    const f = P[k]; if (!f) continue;
    P[k] = (d, ac = {}) => { const x = f(d, ac); if (x.callada || (d && d.grande)) return x; const p = une(x, { ...PREGUNTAN[k], alTocar: ac.oir }); p.pregunta = k; return p; };
  }
})(typeof window !== 'undefined' ? window : globalThis);
