/* Lurveta Academy · modelo de turnos (compartido navegador ↔ servidor).
   Convierte los bloques que YA existen en una sesión en una secuencia de turnos, sin reimportar
   cursos ni cambiar su formato. El número de turnos sale del contenido real:
     intro → animación (si la hay) → explicación / ejemplo (por cada sección «## …») →
     práctica (un ejercicio por turno) → comprueba (una pregunta por turno) → resumen.
   Es determinista: el servidor usa la misma función para saber qué es el turno N en la analítica. */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.AcademyTurnos = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const CORTA = 180;   // una sección más corta que esto se une al turno anterior

  const ETIQUETAS = { intro: 'Introducción', animacion: 'Animación', explicacion: 'Explicación', ejemplo: 'Ejemplo', practica: 'Práctica', pregunta: 'Comprueba', resumen: 'Resumen' };

  /** Parte un markdown en secciones por «## ». → [{ titulo, md }] */
  function secciones(md) {
    const txt = String(md || '').replace(/\r\n?/g, '\n').trim();
    if (!txt) return [];
    return txt.split(/^(?=## )/m).map(s => {
      const m = /^## +(.+)\n?/.exec(s);
      return { titulo: m ? m[1].trim() : '', md: (m ? s.slice(m[0].length) : s).trim() };
    }).filter(s => s.titulo || s.md);
  }
  const largo = s => String(s || '').replace(/```[\s\S]*?```/g, m => m.slice(0, 40)).length;

  /** sesion = { titulo, resumen, objetivos, narracion, animacion, bloques } → [turno]
      turno = { tipo, titulo, partes: [{ bloque, md? }], bloque? } */
  function construir(sesion) {
    const s = sesion || {}, bloques = Array.isArray(s.bloques) ? s.bloques : [];
    const T = [{ tipo: 'intro', titulo: s.titulo || '', partes: [] }];
    const nar = s.narracion || {};
    if (s.animacion || nar.audio || (Array.isArray(nar.cues) && nar.cues.length)) T.push({ tipo: 'animacion', titulo: 'Míralo en movimiento', partes: [] });
    const ultimo = () => T[T.length - 1];
    const explicativo = t => t && (t.tipo === 'explicacion' || t.tipo === 'ejemplo');
    const recursos = [];

    bloques.forEach((b, i) => {
      switch (b && b.tipo) {
        case 'texto':
          secciones(b.md).forEach(sec => {
            const u = ultimo();
            if (explicativo(u) && largo(sec.md) < CORTA) u.partes.push({ bloque: i, md: (sec.titulo ? `#### ${sec.titulo}\n\n` : '') + sec.md });
            else T.push({ tipo: 'explicacion', titulo: sec.titulo, partes: [{ bloque: i, md: sec.md }] });
          });
          break;
        case 'nota': case 'imagen': {
          const u = ultimo();
          if (explicativo(u)) u.partes.push({ bloque: i });
          else T.push({ tipo: 'explicacion', titulo: '', partes: [{ bloque: i }] });
          break;
        }
        case 'codigo': {
          const u = ultimo();
          // El código se queda con la explicación que lo introduce si esta es breve: ejemplo guiado
          if (u && u.tipo === 'explicacion' && !u.partes.some(p => bloques[p.bloque] && bloques[p.bloque].tipo === 'codigo') && u.partes.reduce((a, p) => a + largo(p.md), 0) < 700) { u.tipo = 'ejemplo'; u.partes.push({ bloque: i }); }
          else T.push({ tipo: 'ejemplo', titulo: b.titulo || 'Ejemplo', partes: [{ bloque: i }] });
          break;
        }
        case 'ejercicio': T.push({ tipo: 'practica', titulo: b.titulo || 'Práctica', bloque: i, partes: [{ bloque: i }] }); break;
        case 'pregunta': T.push({ tipo: 'pregunta', titulo: 'Comprueba', bloque: i, partes: [{ bloque: i }] }); break;
        case 'recursos': recursos.push(i); break;
        default: break;
      }
    });
    T.push({ tipo: 'resumen', titulo: 'Resumen', partes: recursos.map(bloque => ({ bloque })) });
    T.forEach((t, k) => { t.indice = k; t.etiqueta = ETIQUETAS[t.tipo]; if (!t.titulo) t.titulo = t.etiqueta; });
    return T;
  }

  return { construir, secciones, ETIQUETAS };
});
