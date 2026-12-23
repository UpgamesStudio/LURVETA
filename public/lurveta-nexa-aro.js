/**
 * El aro de Nexa en la web (diseño «Nexa en la web», aprobado por Jhonatan el 22 dic 2026): el mismo que en la app de Android.
 * Un trazo abierto con un punto en el hueco dice en qué está Nexa:
 *   oye      gira y sus marcas se mueven mientras escucha
 *   piensa   el punto da vueltas y deja estela
 *   escribe  el punto se va al final del texto y vuelve al terminar
 *   falla    el punto se cae
 *   listo    quieto, como el logo
 * Lo usa lurveta-v3app.js. Con «reducir movimiento» se dibuja quieto en cada estado.
 */
(function () {
  'use strict';
  const d = document, CREMA = '#F4F1EC', AMBAR = '#F2A65A', CARRIL = '#232227', APAGADO = '#55514C', NS = 'http://www.w3.org/2000/svg';
  const quieto = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } };
  const n2 = x => Math.round(x * 100) / 100;
  const polar = (c, r, g) => [c + r * Math.cos(g * Math.PI / 180), c + r * Math.sin(g * Math.PI / 180)];
  function arco(c, r, a, b) {
    if (b - a < .05) return '';
    if (b - a >= 359.9) return arco(c, r, a, a + 180) + arco(c, r, a + 180, a + 359.99);
    const p = polar(c, r, a), q = polar(c, r, b);
    return `M${n2(p[0])} ${n2(p[1])}A${n2(r)} ${n2(r)} 0 ${b - a > 180 ? 1 : 0} 1 ${n2(q[0])} ${n2(q[1])}`;
  }
  const mezcla = (a, b, p) => a.map((x, i) => Math.round(x + (b[i] - x) * p));
  const s = (tag, attrs) => { const n = d.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };

  /** El logo como firma de Nexa. sinPunto: el punto está al final del texto que se escribe. */
  const logo = (z, o = {}) => `<svg class="nxa-logo${o.clase ? ' ' + o.clase : ''}"${o.viaja ? ' data-nxa-viaja' : ''} width="${z}" height="${z}" viewBox="10 14.5 77.5 77.5" aria-hidden="true" style="flex:none;display:block;overflow:visible"><path d="M74.37 49.97A29 29 0 1 1 52.03 27.63" fill="none" stroke="${CREMA}" stroke-width="14" stroke-linecap="round"></path>${o.sinPunto ? '' : `<circle class="nxa-punto" cx="77" cy="25" r="10.5" fill="${AMBAR}"></circle>`}</svg>`;

  // ── El aro que se mueve ─────────────────────────────────────────────────────
  const ESTELA = 14, vivos = new Set();
  let cuadro = 0, inicio = 0;   // inicio: cuándo empezó la fase; así un repintado no reinicia el giro
  function bucle(ahora) {
    for (const a of vivos) if (a.nodo.isConnected) { a.visto = true; a.pinta(ahora / 1000); } else if (a.visto) vivos.delete(a);
    cuadro = vivos.size ? requestAnimationFrame(bucle) : 0;
  }
  /** @param {{r: number, w: number, estado: string}} o → { nodo, pon(estado), nivel(0 a 1) } */
  function crear({ r, w, estado }) {
    const nodo = s('svg', { width: 2 * r, height: 2 * r, viewBox: `0 0 ${2 * r} ${2 * r}`, class: 'nxa-aro', 'aria-hidden': 'true' });
    const trazo = (c, g) => s('path', { fill: 'none', stroke: c, 'stroke-width': g, 'stroke-linecap': 'round' });
    const quietas = trazo(APAGADO, 3.2), fuertes = trazo(CREMA, 3.2), carril = trazo(CARRIL, w), aro = trazo(CREMA, w), punto = s('circle', { fill: AMBAR });
    const estela = Array.from({ length: ESTELA }, (_, i) => { const c = mezcla([35, 34, 39], [244, 241, 236], 1 - i / ESTELA); return trazo(`rgb(${c})`, w); }).reverse();
    nodo.append(quietas, fuertes, carril, ...estela, aro, punto);
    let e = estado, nivel = .7, visto = .7, viaje = null;
    const grueso = k => { [carril, aro, ...estela].forEach(x => x.setAttribute('stroke-width', n2(w * k))); punto.setAttribute('r', e === 'escribe' ? 0 : n2(w * .82 * k)); };
    const a = {
      nodo, visto: false,
      pon(x) { if (x === e) return; e = x; if (quieto()) a.pinta(0); else if (nodo.animate) nodo.animate([{ opacity: .2 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' }); },
      /** Mientras viaja, el trazo pasa del grosor que traía (veces el suyo) al suyo. */
      viaja(veces, ms) { viaje = { veces, ms, t: performance.now() }; },
      nivel(x) { nivel = Math.max(0, Math.min(1, x)); },
      pinta(ahora) {
        const fijo = quieto();
        if (!inicio) inicio = ahora;
        const dt = fijo ? 9 : Math.max(0, ahora - inicio), t = fijo ? .6 : dt;
        const piensa = e === 'piensa', falla = e === 'falla', oye = e === 'oye', escribe = e === 'escribe';
        visto += ((oye ? nivel : .32) - visto) * .12;
        carril.setAttribute('d', piensa ? arco(r, r, -90, 270) : '');
        const cabeza = -45 + t * 230, u = Math.min(1, dt / .6), cae = u < .7 ? Math.pow(u / .7, 2) : 1 - .12 * Math.sin(Math.PI * (u - .7) / .3);
        estela.forEach((x, k) => { const i = ESTELA - 1 - k; x.setAttribute('d', piensa ? arco(r, r, cabeza - 20 - (i + 1) * 9.5, cabeza - 20 - i * 9.5) : ''); });
        const g = falla ? 90 : oye ? -45 + t * 26 : -45, h = falla ? 10 + 14 * cae : r < 60 ? 16 : 9;
        aro.setAttribute('d', piensa ? '' : arco(r, r, g + h, g + 360 - h));
        // Marcas de la voz: el navegador no da el volumen, así que siguen a las palabras que van llegando
        let f = '', q = '';
        if ((oye || escribe) && !fijo) {
          const n = r < 60 ? 30 : 72;
          for (let i = 0; i < n; i++) {
            const m = i * 360 / n, z = ((m - g) % 360 + 360) % 360;
            if (z < h + 5 || z > 355 - h) continue;
            const v0 = (z - h) / (360 - 2 * h), v = visto * Math.pow(Math.sin(Math.PI * v0), .6) * Math.pow(Math.abs(Math.sin(v0 * 17 + t * 6) * .6 + Math.sin(v0 * 41 - t * 9) * .4), 1.3);
            const p1 = polar(r, r + w / 2 + 9, m), p2 = polar(r, r + w / 2 + 12 + v * r * .27, m), l = `M${n2(p1[0])} ${n2(p1[1])}L${n2(p2[0])} ${n2(p2[1])}`;
            if (v > .05) f += l; else q += l;
          }
        }
        fuertes.setAttribute('d', f); quietas.setAttribute('d', q);
        const p = piensa ? polar(r, r, cabeza) : falla ? [r, 2 * r + cae * (r < 60 ? 26 : 36)] : polar(r, r + 3, g);
        punto.setAttribute('cx', n2(p[0])); punto.setAttribute('cy', n2(p[1])); punto.setAttribute('r', escribe ? 0 : n2(w * .82));
        if (viaje) { const u2 = Math.min(1, (performance.now() - viaje.t) / viaje.ms), s2 = u2 * u2 * (3 - 2 * u2); grueso(viaje.veces + (1 - viaje.veces) * s2); if (u2 === 1) viaje = null; }
      }
    };
    a.pinta(performance.now() / 1000);
    if (!quieto()) { vivos.add(a); if (!cuadro) cuadro = requestAnimationFrame(bucle); }
    return a;
  }

  /** Hueco donde va un aro que se mueve; se llena tras pintar la pantalla (llenar). */
  const hueco = (estado, r, w, estilo = '') => `<span data-nxa="${estado}" data-r="${r}" data-w="${w}" data-nxa-viaja style="flex:none;display:block;width:${2 * r}px;height:${2 * r}px;${estilo}"></span>`;
  let actual = null;   // el aro de la pantalla que escucha, para moverlo con la voz
  function llenar(raiz) { actual = null; raiz.querySelectorAll('[data-nxa]').forEach(h => { const a = crear({ r: +h.dataset.r, w: +h.dataset.w, estado: h.dataset.nxa }); h.replaceChildren(a.nodo); h.nxa = a; if (h.dataset.nxa === 'oye') actual = a; }); }

  // ── Los viajes: es el mismo aro el que pasa de un sitio a otro ───────────────
  /** Centro y diámetro del aro que se ve, para salir de ahí en la pantalla siguiente. */
  function medir(raiz) {
    const v = [...raiz.querySelectorAll('[data-nxa-viaja]')].filter(x => x.getClientRects().length).pop();
    const c = raiz.querySelector('.nxa-cursor'), pc = c && c.getBoundingClientRect();
    return { aro: v ? sitio(v) : null, cursor: pc && pc.width ? { x: pc.left + pc.width / 2, y: pc.top + pc.height / 2 } : null };
  }
  function sitio(x) {
    const b = x.getBoundingClientRect(), esLogo = x.tagName.toLowerCase() === 'svg';
    // f: qué tan grueso es el trazo para su tamaño (el logo es más grueso que el aro grande)
    return esLogo ? { x: b.left + b.width * .4645, y: b.top + b.height * .5355, d: b.width * 58 / 77.5, f: 14 / 58 } : { x: b.left + b.width / 2, y: b.top + b.height / 2, d: b.width, f: x.dataset.w / (2 * x.dataset.r) };
  }
  function viajar(raiz, desde, ms) {
    const x = [...raiz.querySelectorAll('[data-nxa-viaja]')].filter(v => v.getClientRects().length).pop();
    if (!x || !desde || quieto() || !x.animate) return;
    const a = sitio(x);
    if (!a.d) return;
    if (x.nxa) x.nxa.viaja(desde.f / a.f, ms);
    else {
      const op = { duration: ms, easing: 'ease-in-out' }, g = desde.f * 58, p = x.querySelector('.nxa-punto');
      x.querySelector('path').animate([{ strokeWidth: n2(g) }, { strokeWidth: 14 }], op);
      if (p) p.animate([{ r: n2(g * .82) + 'px' }, { r: '10.5px' }], op);
    }
    x.style.transformOrigin = x.tagName.toLowerCase() === 'svg' ? '46.45% 53.55%' : '50% 50%';
    x.animate([{ transform: `translate(${n2(desde.x - a.x)}px, ${n2(desde.y - a.y)}px) scale(${n2(desde.d / a.d) || .01})` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.65,0,.35,1)' });
  }
  /** Al terminar de escribir, el punto vuelve del final del texto a su hueco. */
  function volverPunto(raiz, desde) {
    const p = [...raiz.querySelectorAll('#nx-actual .nxa-punto')].filter(x => x.getClientRects().length).pop();
    if (!p || !desde || quieto() || !p.animate) return;
    const b = p.getBoundingClientRect(), v = d.createElement('span');
    v.className = 'nxa-vuela'; v.setAttribute('aria-hidden', 'true'); v.style.left = desde.x - 5 + 'px'; v.style.top = desde.y - 5 + 'px';
    p.style.opacity = 0; d.body.appendChild(v);
    const fin = () => { v.remove(); p.style.opacity = ''; }, an = v.animate([{ transform: 'none' }, { transform: `translate(${n2(b.left + b.width / 2 - desde.x)}px, ${n2(b.top + b.height / 2 - desde.y)}px) scale(${n2(b.width / 10)})` }], { duration: 600, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' });
    an.onfinish = fin; an.oncancel = fin;
  }
  /** El punto al final de lo que se va escribiendo. */
  function ponerCursor(caja) {
    if (!caja) return;
    const bloques = [...caja.querySelectorAll('p, li, h2, code')], u = bloques[bloques.length - 1];
    if (!u) return;
    const c = d.createElement('span'); c.className = 'nxa-cursor'; c.setAttribute('aria-hidden', 'true');
    // El texto de un elemento de lista cierra con su último nodo; la viñeta va delante
    u.appendChild(c);
  }

  // ── Computador: el aro grande en el espacio vacío de la izquierda ────────────
  const ROTULOS = { oye: ['Te escucho', 'Cuando te calles, te respondo'], piensa: ['Pensando', 'Busco la mejor respuesta'], escribe: ['Te respondo', ''], falla: ['No pude responder', ''], listo: ['', ''] };
  let lado = null, ladoAro = null;
  function ponerLado(raiz, estado) {
    if (!lado) { lado = d.createElement('div'); lado.id = 'nxa-lado'; lado.setAttribute('aria-hidden', 'true'); lado.innerHTML = '<div class="nxa-lado-aro"></div><p class="nxa-lado-t"></p><p class="nxa-lado-s"></p>'; }
    if (!lado.isConnected) raiz.prepend(lado);
    lado.classList.toggle('nxa-ve', !!estado);
    if (!estado) { ladoAro = null; return; }
    if (!ladoAro || !vivos.has(ladoAro)) { ladoAro = crear({ r: 130, w: 15, estado }); lado.firstChild.replaceChildren(ladoAro.nodo); }
    ladoAro.pon(estado); lado.dataset.estado = estado;
    lado.children[1].textContent = ROTULOS[estado][0]; lado.children[2].textContent = ROTULOS[estado][1];
  }

  // ── Oír: el dictado del navegador (Chrome, Edge, Safari). Donde no existe no hay micrófono ──
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  /**
   * Pide el micrófono (el permiso sale aquí, al tocar) y escucha una frase.
   * alEmpezar: ya oye · alOir(texto): lo que lleva · alAcabar({ texto, error }): se calló, falló o se canceló.
   * → { parar, cancelar }
   */
  function escuchar({ alEmpezar, alOir, alAcabar }) {
    const rec = new SR(); let texto = '', error = '', cancelado = false, acabo = false;
    rec.lang = 'es-CO'; rec.interimResults = true; rec.continuous = false;
    const voz = x => { if (actual) actual.nivel(x); if (ladoAro) ladoAro.nivel(x); };
    const fin = () => { if (acabo) return; acabo = true; alAcabar({ texto: texto.trim(), error: cancelado ? 'cancelado' : error }); };
    rec.onstart = () => { if (!cancelado) alEmpezar(); };
    rec.onspeechstart = () => voz(.8); rec.onspeechend = () => voz(.05);
    rec.onresult = e => { texto = [...e.results].map(x => x[0].transcript).join(' ').replace(/\s+/g, ' '); voz(.8); if (!cancelado) alOir(texto.trim()); };
    rec.onerror = e => { error = e.error || 'error'; };
    rec.onend = fin;
    try { rec.start(); } catch (_) { error = 'error'; setTimeout(fin, 0); }
    return { parar: () => { try { rec.stop(); } catch (_) { fin(); } }, cancelar: () => { cancelado = true; try { rec.abort(); } catch (_) {} setTimeout(fin, 300); } };
  }

  window.NexaAro = { fase: () => { inicio = performance.now() / 1000; }, logo, hueco, llenar, medir, viajar, volverPunto, ponerCursor, ponerLado, escuchar, hayVoz: () => !!SR };
})();
