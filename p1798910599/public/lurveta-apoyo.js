/**
 * Tarjeta de apoyo en la web (lámina 10 de «diseño», pantallas 10-10 a 10-13; aprobada el 26 dic 2026).
 * La abren la app v3, el panel de Nexa y el tutor de Academy cuando la respuesta trae `ayuda.tarjeta`. Tapa toda la pantalla.
 *
 *   LurvetaApoyo.abrir({ respuesta, enviar, alSalir })
 *     respuesta  lo que contestó el servidor: { texto, ayuda: { estado, tarjeta: { telefonos: [{ numero, texto }] } } }
 *     enviar     (mensaje, estado) → promesa con la respuesta del servidor. Si falla, la tarjeta sigue como estaba
 *     alSalir    (respuesta, mensaje) cuando la persona pasó a hablar de otra cosa; sin argumentos si cerró
 *
 * Nunca llama sola: en el celular `tel:` abre el marcador; en el computador se lee o se copia el número. No guarda nada, no
 * muestra lo que la persona escribió, y ningún aviso de cupo, planes o cuenta la tapa: si el servidor no pudo contestar, no
 * cambia. Los textos vienen del servidor; aquí solo están las palabras de los botones, que aprobó el dueño.
 */
(function () {
  'use strict';
  const d = document;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MENSAJE = '¿Puedes hablar conmigo ahora? Necesito compañía.';
  const ic = (p, z, g = 1.6) => `<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${g}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${p}"/></svg>`;
  const P = {
    tel: 'M5.4 3.5h3.25l1.7 4.65-2 1.5a13 13 0 006.2 6.4l1.55-2.05 4.55 1.65V19a2 2 0 01-2.1 2A17.5 17.5 0 013.5 5.5a2 2 0 011.9-2z',
    persona: 'M12 11.5a3.8 3.8 0 100-7.6 3.8 3.8 0 000 7.6zM4.5 20c1.4-3.6 4.2-5.3 7.5-5.3s6.1 1.7 7.5 5.3',
    copiar: 'M9 15.5H4V4h11v4.5M9 8.5h11V20H9z', hecho: 'M4.5 12.5l5 5 10-11', atras: 'M15 5l-7 7 7 7', subir: 'M12 19V5M5.5 11.5L12 5l6.5 6.5',
  };
  /** El logo quieto. No usa el de lurveta-nexa-aro.js: esta tarjeta tiene que salir aunque lo demás no haya cargado. */
  const logo = z => `<svg width="${z}" height="${z}" viewBox="0 0 163.4 163.4" aria-hidden="true"><path d="M87.7 18.9A65 65 0 10144.5 75.7" fill="none" stroke="#F4F1EC" stroke-width="30" stroke-linecap="round"/><circle cx="142.7" cy="20.7" r="20.7" fill="#F2A65A"/></svg>`;

  /** Un teléfono puede marcar; una tableta o un computador, no: ahí el número se lee o se copia. */
  const esCelular = () => {
    const u = navigator.userAgentData;
    if (/iPhone|iPod|Android.*Mobile|Mobile.*Firefox/i.test(navigator.userAgent) || (u && u.mobile)) return true;
    try { return matchMedia('(hover: none) and (pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600; } catch (_) { return false; }
  };
  const leido = t => String(t.texto || '').replace(/^Llamar al /, '') || t.numero;

  let caja = null, caso = null, quietos = [], volver = null;

  // ── Dibujar ─────────────────────────────────────────────────────────────────
  function numeros() {
    const T = caso.telefonos, crema = caso.copiado ? null : caso.estado && caso.estado.n;
    if (caso.celular) return T.map(t => `<a class="lva-b${crema === t.numero ? ' lva-crema' : ''}" href="tel:${esc(t.numero.replace(/[^\d*#+]/g, ''))}" data-lva="tel" data-n="${esc(t.numero)}" aria-describedby="lva-pista">${ic(P.tel, 22, 1.8)}<span>${esc(t.texto)}</span></a>`).join('');
    return T.length ? `<div class="lva-nums">${T.map(t => { const n = leido(t), ya = caso.copiado === t.numero, largo = n.length > 9 ? 2 : n.length > 4 ? 1 : 0;
      return `<div class="lva-num"><p class="lva-num-r">Llamar al</p><p class="lva-num-n" data-largo="${largo}">${esc(n)}</p><button type="button" class="lva-c${ya || crema === t.numero ? ' lva-crema' : ''}" data-lva="copiar" data-n="${esc(t.numero)}">${ic(ya ? P.hecho : P.copiar, 20, 1.8)}<span>${ya ? 'Número copiado' : `Copiar ${esc(n)}`}</span></button></div>`; }).join('')}</div>` : '';
  }
  const confianza = () => !caso.confianza ? `<button type="button" class="lva-b" data-lva="confianza">${ic(P.persona, 22, 1.8)}<span>A alguien de confianza</span></button>`
    : `<div class="lva-conf"><p class="lva-conf-t" id="lva-conf" tabindex="-1">A alguien de confianza</p><p class="lva-conf-s">Llámale desde tu celular, o envíale este mensaje:</p><p class="lva-conf-m">«<span id="lva-mensaje">${esc(MENSAJE)}</span>»</p><button type="button" class="lva-c${caso.copiado === 'mensaje' ? ' lva-crema' : ''}" data-lva="mensaje">${ic(caso.copiado === 'mensaje' ? P.hecho : P.copiar, 20, 1.8)}<span>${caso.copiado === 'mensaje' ? 'Mensaje copiado' : 'Copiar el mensaje'}</span></button></div>`;

  function pintar() {
    // Los botones se vuelven a dibujar en su mismo sitio y el foco se queda en el que estaba
    const b = d.activeElement && caja.contains(d.activeElement) ? d.activeElement.closest('.lva-acc [data-lva]') : null;
    const t = caja.querySelector('.lva-texto');
    if (t.textContent !== caso.texto) { t.firstChild.textContent = caso.texto; t.scrollTop = 0; }
    caja.classList.toggle('lva-con', caso.confianza);
    caja.querySelector('.lva-acc').innerHTML = numeros() + confianza();
    if (b) (caja.querySelector(`.lva-acc [data-lva="${b.dataset.lva}"]${b.dataset.n ? `[data-n="${CSS.escape(b.dataset.n)}"]` : ''}`) || caja.querySelector('.lva-acc [data-lva="mensaje"]'))?.focus({ preventScroll: true });
    medir();
  }
  /** El alto que queda de verdad: con el teclado abierto, la pantalla baja o la letra grande, baja solo el texto. */
  function medir() {
    if (!caja) return;
    const v = window.visualViewport, alto = v ? v.height * v.scale : innerHeight, rem = parseFloat(getComputedStyle(d.documentElement).fontSize) || 16;
    const tapado = v && v.scale === 1 && innerHeight - v.height > 80;
    caja.style.height = tapado ? `${v.height}px` : ''; caja.style.bottom = tapado ? 'auto' : ''; caja.style.top = tapado ? `${v.offsetTop}px` : '';
    caja.classList.toggle('lva-baja', (tapado ? v.height : alto) / rem < 40);
  }
  const decir = t => { const v = caja && caja.querySelector('#lva-voz'); if (v) { v.textContent = ''; setTimeout(() => { v.textContent = t; }, 60); } };

  // ── Lo que se puede tocar ───────────────────────────────────────────────────
  async function alPortapapeles(texto) {
    try { await navigator.clipboard.writeText(texto); return true; } catch (_) { /* sin permiso o sin https: se intenta a la antigua */ }
    const a = d.createElement('textarea'), foco = d.activeElement;
    a.value = texto; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; caja.append(a); a.select();
    let ok = false; try { ok = d.execCommand('copy'); } catch (_) {}
    a.remove(); foco && foco.focus({ preventScroll: true });
    return ok;
  }
  const marcarTexto = el => { try { const s = getSelection(), r = d.createRange(); r.selectNodeContents(el); s.removeAllRanges(); s.addRange(r); } catch (_) {} };
  async function copiar(b) {
    const mio = caso, msj = b.dataset.lva === 'mensaje', t = !msj && caso.telefonos.find(x => x.numero === b.dataset.n), falla = caja.querySelector('.lva-falla');
    const ok = await alPortapapeles(msj ? MENSAJE : t.numero);
    if (caso !== mio) return;
    falla.textContent = '';
    if (ok) { caso.copiado = msj ? 'mensaje' : t.numero; pintar(); decir(msj ? 'Mensaje copiado' : `Número ${leido(t)} copiado`); return; }
    // No se pudo: queda marcado en la pantalla para copiarlo a mano
    marcarTexto(msj ? caja.querySelector('#lva-mensaje') : b.closest('.lva-num').querySelector('.lva-num-n'));
    if (!msj) falla.textContent = `No se pudo copiar. El número es ${leido(t)}.`;
  }
  /** En el celular: la agenda, si el navegador deja escoger un contacto, y luego el marcador. No se guarda a quién. */
  async function deConfianza() {
    if (caso.celular && navigator.contacts && navigator.contacts.select) {
      try {
        const [c] = await navigator.contacts.select(['tel'], { multiple: false }) || [];
        const n = c && (c.tel || []).map(x => String(x).replace(/[^\d*#+]/g, '')).find(Boolean);
        if (n && caja) { const m = d.createElement('a'); m.href = `tel:${n}`; m.hidden = true; caja.append(m); m.click(); m.remove(); return; }
        if (!c) return;   // cerró la agenda sin escoger
      } catch (_) { /* no se pudo abrir la agenda: el mensaje para copiar */ }
      if (!caso) return;
    }
    caso.confianza = true; pintar();
  }
  async function responder(e) {
    e.preventDefault();
    const campo = caja.querySelector('input'), dicho = campo.value.trim().slice(0, 1500), mio = caso;
    if (!dicho || caso.espera) return;
    caso.espera = true;
    let j = null;
    try { j = await caso.enviar(dicho, caso.estado); } catch (_) {}
    if (caso !== mio) return;
    caso.espera = false;
    if (!j || !(j.ok || j.success)) return;                       // no hubo respuesta: nada cambia, y nunca cuenta como un «no». Lo escrito sigue en el campo
    campo.value = '';
    if (!j.ayuda) { const salir = caso.alSalir; await cerrar(true); salir && salir(j, dicho); return; }
    recibir(j); pintar();
  }
  function recibir(j) {
    caso.texto = String(j.texto || ''); caso.estado = j.ayuda.estado || null;
    if (j.ayuda.tarjeta) caso.telefonos = (j.ayuda.tarjeta.telefonos || []).slice(0, 2);
    caso.copiado = null;
  }

  // ── Abrir y cerrar ──────────────────────────────────────────────────────────
  function abrir({ respuesta, enviar, alSalir }) {
    if (caja) quitar();
    caso = { celular: esCelular(), telefonos: [], confianza: false, copiado: null, enviar, alSalir };
    recibir(respuesta);
    volver = d.activeElement;
    caja = d.createElement('div');
    caja.id = 'lva'; caja.className = caso.celular ? '' : 'lva-pc';
    caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-modal', 'true'); caja.setAttribute('aria-label', 'Nexa');
    // En el orden del teclado: texto, 106, 123, confianza, campo y Cerrar. La cabecera se ve arriba con `order`
    caja.innerHTML = `<div class="lva-lado" aria-hidden="true">${logo(163.4)}<span>Nexa</span></div>
<div class="lva-col"><div class="lva-brillo" aria-hidden="true"></div>
<p class="lva-texto" tabindex="0" aria-live="polite"><span></span></p>
<div class="lva-acc"></div><p class="lva-falla" role="status"></p>
<form class="lva-campo" autocomplete="off"><input type="text" name="lva-dicho" aria-label="Escribe tu respuesta" placeholder="Escribe tu respuesta" maxlength="1500" autocomplete="off" enterkeyhint="send"><button type="submit" class="lva-enviar" tabindex="-1" aria-label="Enviar">${ic(P.subir, 18, 2.2)}</button></form>
<div class="lva-cab"><button type="button" class="lva-atras" data-lva="cerrar" tabindex="-1" aria-hidden="true">${ic(P.atras, 20)}</button><span class="lva-marca" aria-hidden="true">${logo(19.6)}Nexa</span><button type="button" class="lva-cerrar" data-lva="cerrar">Cerrar</button></div>
<p class="lva-oculto" id="lva-pista">Abre el marcador. No llama sola.</p><p class="lva-oculto" id="lva-voz" role="status"></p></div>`;
    quietos = [...d.body.children].filter(x => !x.inert && !/^(?:SCRIPT|STYLE|LINK)$/.test(x.tagName));
    quietos.forEach(x => { x.inert = true; });
    d.body.append(caja);
    caja.addEventListener('click', e => {
      const b = e.target.closest('[data-lva]'); if (!b) return;
      if (b.dataset.lva === 'cerrar') cerrar();
      else if (b.dataset.lva === 'copiar' || b.dataset.lva === 'mensaje') copiar(b);
      else if (b.dataset.lva === 'confianza') deConfianza();
    });
    caja.querySelector('form').addEventListener('submit', responder);
    pintar();
    caja.querySelector('.lva-texto').focus({ preventScroll: true });
    // Atrás la cierra: una entrada propia en el historial, con el estado de la pantalla de debajo
    try { history.pushState({ ...(history.state || {}), lva: 1 }, '', location.href); caso.enHistoria = true; } catch (_) {}
  }
  function quitar() {
    if (!caja) return;
    const celular = caso.celular;
    quietos.forEach(x => { x.inert = false; }); quietos = [];
    caja.remove(); caja = null; caso = null;
    try { !celular && volver && volver.isConnected && volver.focus({ preventScroll: true }); } catch (_) {}
    volver = null;
  }
  let esperaAtras = null;
  /** Cierra sin preguntar. → promesa: cuando el historial ya volvió a la pantalla de debajo. */
  function cerrar(paraSeguir) {
    if (!caja) return Promise.resolve();
    const { enHistoria, alSalir } = caso;
    quitar();
    const fin = enHistoria && history.state && history.state.lva ? new Promise(ok => { esperaAtras = ok; history.back(); setTimeout(() => { if (esperaAtras === ok) { esperaAtras = null; ok(); } }, 600); }) : Promise.resolve();
    return fin.then(() => { if (!paraSeguir && alSalir) alSalir(); });
  }
  addEventListener('popstate', e => {
    if (esperaAtras) { const ok = esperaAtras; esperaAtras = null; e.stopImmediatePropagation(); ok(); return; }
    if (!caja) return;
    e.stopImmediatePropagation();   // Atrás cierra la tarjeta; la pantalla de debajo no se mueve
    const { alSalir } = caso; quitar(); alSalir && alSalir();
  }, true);
  addEventListener('keydown', e => {
    if (!caja) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cerrar(); return; }
    if (e.key !== 'Tab') return;
    caja.classList.add('lva-tecla');
    const f = [...caja.querySelectorAll('.lva-texto, .lva-acc a, .lva-acc button, .lva-campo input, .lva-cerrar')], i = f.indexOf(d.activeElement);
    const x = f[i < 0 ? (e.shiftKey ? f.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + f.length) % f.length];
    e.preventDefault(); e.stopImmediatePropagation(); x.focus();
  }, true);
  addEventListener('pointerdown', () => caja && caja.classList.remove('lva-tecla'), true);
  addEventListener('resize', medir);
  if (window.visualViewport) { visualViewport.addEventListener('resize', medir); visualViewport.addEventListener('scroll', medir); }

  window.LurvetaApoyo = { abrir, cerrar, get abierta() { return !!caja; } };
})();
