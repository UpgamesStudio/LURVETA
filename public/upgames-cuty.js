/* ═══════════════════════════════════════════════════════════════
   Lurveta · Acortador de anuncios (Cuty.io)

   El enlace final de una descarga pasa por Cuty (anuncios que pagan a
   Lurveta) salvo con Premium o cuando viene de un blog sin monetizar.
   Genera el mismo enlace que su script de página completa actual
   (cdn.cuty.io/fps.js: https://cuty.io/fps?token=…&link=base64url(href)),
   pero solo para el botón de descarga y solo cuando el servidor lo decide
   (nunca con Premium), sin cargar un script de terceros que reescriba la página.
   Lo usan puente.html (window.UGCuty) y el servidor (require()).
   ═══════════════════════════════════════════════════════════════ */
(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.UGCuty = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TOKEN = '8e33fae42bd0348823959f775';
  // Nunca se acortan enlaces de Lurveta (descargas oficiales, la propia web) ni los que ya son de Cuty
  const PROPIOS = /(^|\.)(lurveta\.com|upgames-production\.up\.railway\.app|cuty\.io|cuttty\.com)$/i;   // solo el servidor de Lurveta, no cualquier *.up.railway.app

  // Como fps.js: base64 del href normalizado (solo ASCII) en variante URL: + → -, / → _, sin =
  const base64url = s => (typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'utf8').toString('base64'))
    .replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' })[c]);

  /** ¿Se puede acortar? Solo enlaces http(s) válidos que no son de Lurveta ni de Cuty. */
  function aplica(url) {
    try { const u = new URL(url); return /^https?:$/.test(u.protocol) && !PROPIOS.test(u.hostname); } catch (_) { return false; }
  }
  /** Enlace con anuncios de Cuty, o el mismo enlace si no aplica. */
  function enlace(url) {
    return aplica(url) ? `https://cuty.io/fps?token=${TOKEN}&link=${base64url(new URL(url).href)}` : url;
  }
  // Solo para destinos entregados por el servidor al puente monetizado.
  // No volver a envolver Cuty ni aceptar un ciclo hacia el puente.
  function enlacePuente(url) {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) throw new Error('Destino no válido');
    if (/(^|\.)(cuty\.io|cuttty\.com)$/i.test(u.hostname)) return u.href;
    if (/(^|\.)lurveta\.com$/i.test(u.hostname) && /^\/public\/puente(?:\.html)?\/?$/i.test(u.pathname)) throw new Error('Destino circular');
    return `https://cuty.io/fps?token=${TOKEN}&link=${base64url(u.href)}`;
  }
  return { TOKEN, aplica, enlace, enlacePuente };
});
