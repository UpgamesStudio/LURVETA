/**
 * Órbita · señales. Cada estado suena y vibra distinto, para saber qué pasa sin mirar.
 * Notas: [frecuencia en Hz, cuándo empieza en s, cuánto dura en s]. Vibración: ms encendido, apagado, encendido…
 */
(function (raiz) {
  'use strict';
  const O = raiz.Orbita;
  const SENALES = {
    escucha: { notas: [[660, 0, .09]], vibra: [18] },
    trabaja: { notas: [[440, 0, .07]], vibra: [10] },
    paso: { notas: [[520, 0, .05]], vibra: [8] },
    hecho: { notas: [[523, 0, .1], [784, .11, .18]], vibra: [20, 60, 40] },
    fallo: { notas: [[330, 0, .14], [220, .15, .24]], vibra: [70, 70, 70] },
    espera: { notas: [[587, 0, .08], [587, .16, .08]], vibra: [25, 70, 25] }
  };
  let audio = null;
  O.SENALES = SENALES;
  /** @param {keyof SENALES} cual @param {{sonido?: boolean, vibra?: boolean}} o */
  O.senal = function (cual, o = {}) {
    const x = SENALES[cual];
    if (!x) return;
    if (o.vibra !== false && navigator.vibrate) navigator.vibrate(x.vibra);
    if (o.sonido === false) return;
    const Audio = raiz.AudioContext || raiz.webkitAudioContext;
    if (!Audio) return;
    try {
      audio = audio || new Audio();
      if (audio.state === 'suspended') audio.resume();
      for (const [hz, a, d] of x.notas) {
        const t = audio.currentTime + a, osc = audio.createOscillator(), vol = audio.createGain();
        osc.type = 'sine'; osc.frequency.value = hz;
        vol.gain.setValueAtTime(0, t); vol.gain.linearRampToValueAtTime(.12, t + .012); vol.gain.exponentialRampToValueAtTime(.0001, t + d);
        osc.connect(vol).connect(audio.destination); osc.start(t); osc.stop(t + d + .02);
      }
    } catch (_) { /* sin audio queda la vibración */ }
  };
})(typeof window !== 'undefined' ? window : globalThis);
