/* Identidad Liquid Glass única; preferencia claro/oscuro del dispositivo. */
(function () {
  'use strict';
  const html = document.documentElement;
  html.dataset.tema = 'liquid';
  try { localStorage.removeItem('ug_tema'); } catch (_) {}
  const MODOS = { oscuro: 'Oscuro', claro: 'Claro' };
  const leerModo = () => { try { const m = localStorage.getItem('ug_modo'); return MODOS[m] ? m : 'oscuro'; } catch (_) { return 'oscuro'; } };
  function setModo(m) {
    if (!MODOS[m]) return;
    try { localStorage.setItem('ug_modo', m); } catch (_) {}
    html.dataset.modo = m;
    window.dispatchEvent(new CustomEvent('ug:modo', { detail: m }));
  }

  html.dataset.modo = leerModo();
  document.addEventListener('DOMContentLoaded', () => {
    // Interruptor claro/oscuro: junto al «01 / DISCOVER» del inicio (lo crea lurveta-liquid.js, que es defer y ya corrió)
    if (!document.getElementById('ug-modo-btn')) {
      const intro = document.querySelector('.lv-home-intro'), marca = intro?.querySelector('.lv-intro-mark');
      if (intro && marca) {
        const b = document.createElement('button');
        b.id = 'ug-modo-btn'; b.type = 'button'; b.className = 'ug-modo-btn';
        const pintar = () => {
          const claro = html.dataset.modo === 'claro', ico = claro ? 'moon-outline' : 'sunny-outline';
          b.setAttribute('aria-label', claro ? 'Cambiar al modo oscuro' : 'Cambiar al modo claro');
          b.innerHTML = `<ion-icon name="${ico}" aria-hidden="true"></ion-icon>`;
        };
        pintar();
        window.addEventListener('ug:modo', pintar);
        b.addEventListener('click', e => {
          e.stopPropagation();
          setModo(html.dataset.modo === 'claro' ? 'oscuro' : 'claro'); pintar();
          try { window.toast?.(html.dataset.modo === 'claro' ? '☀️ Modo claro activado' : '🌙 Modo oscuro activado'); } catch (_) {}
        });
        const lado = document.createElement('div'); lado.className = 'lv-intro-side';
        marca.replaceWith(lado); lado.append(marca, b);
      }
    }
  });
  window.UGTema = { setModo, getModo: () => html.dataset.modo, MODOS };
})();
