// Solo en el prototipo: enseña qué tan fluida va la página en tu celular. Se enciende desde el menú o con #fps en la dirección. No pasa a Lurveta.
(() => {
  const b = document.querySelector('#medir'); let caja = null, ms = [], antes = 0, t0 = 0;
  const cuadro = t => { if (!caja) return; requestAnimationFrame(cuadro); if (antes && t - antes < 1000) { ms.push(t - antes); } antes = t; if (t - t0 < 500 || ms.length < 2) return; t0 = t; const e = window.__casa.estado(); caja.textContent = `${Math.round(1000 * ms.length / ms.reduce((a, b) => a + b))} cuadros por segundo · arena ${Math.round(e.dens * 100)} %`; ms = []; };
  const pon = si => { if (si && !caja) { caja = document.createElement('div'); caja.className = 'medidor'; caja.setAttribute('aria-hidden', 'true'); document.body.append(caja); antes = 0; requestAnimationFrame(cuadro); } else if (!si && caja) { caja.remove(); caja = null; } b.setAttribute('aria-pressed', String(!!caja)); b.textContent = caja ? 'Quitar el medidor' : 'Medir la fluidez'; };
  b.onclick = () => { pon(!caja); document.querySelector('#menu').close(); }; if (/fps/.test(location.hash + location.search)) pon(true);
})();
