/* Lurveta Academy · visualizador de ejecución paso a paso (motor de animaciones educativas).
   Ejecuta el código REAL del estudiante con el trazador aislado de ejecutor.js y lo anima:
   línea actual, marcos de llamada (pila), variables en memoria (con lo que cambia en cada paso),
   salida acumulada y una explicación en texto de lo que hace Python. Sin audio: todo se entiende
   leyendo. Reproducir, pausar, reiniciar y avanzar o retroceder paso a paso; teclado incluido. */
(function () {
  'use strict';
  const T = () => window.AcademyTexto;
  const esc = s => T().esc(s);
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ICO = {
    play: '<path d="M7 5v14l12-7z" fill="currentColor" stroke="none"/>', pausa: '<path d="M8 5v14M16 5v14"/>',
    atras: '<path d="M18 6l-8 6 8 6zM6 6v12"/>', adelante: '<path d="M6 6l8 6-8 6zM18 6v12"/>', reiniciar: '<path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4"/>',
  };
  const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[n]}</svg>`;

  // Variables de un marco como mapa nombre → [tipo, valor]
  const mapa = fr => fr ? fr.v || {} : {};
  function cambios(prev, act) {
    if (!prev) return [];
    const a = prev.pila[prev.pila.length - 1], b = act.pila[act.pila.length - 1];
    if (!a || !b || a.f !== b.f || prev.pila.length !== act.pila.length) return [];
    const va = mapa(a), vb = mapa(b), out = [];
    for (const k of Object.keys(vb)) {
      if (vb[k][0] === 'función' || vb[k][0] === 'clase') continue;
      if (!va[k]) out.push(`${k} = ${vb[k][1]}`);
      else if (va[k][1] !== vb[k][1]) out.push(`${k}: ${va[k][1]} → ${vb[k][1]}`);
    }
    return out;
  }
  function describir(p, prev, lineas, datos) {
    if (p.ev === 'fin') return datos.error ? `El programa se detuvo: ${datos.error}` : datos.truncado ? 'Se mostraron los primeros pasos: el programa sigue (¿un bucle muy largo?).' : 'El programa terminó. Esta es la memoria final.';
    if (p.ev === 'exception') return `Aquí ocurre un error: ${p.exc} en la línea ${p.l}.`;
    const fr = p.pila[p.pila.length - 1] || { f: '<module>' };
    if (p.ev === 'return') return fr.f === '<module>' ? 'Se terminó de ejecutar el programa principal.' : `La función ${fr.f}() termina y devuelve ${p.ret}. Su marco desaparece de la memoria.`;
    const txt = (lineas[p.l - 1] || '').trim();
    const ch = cambios(prev, p);
    const efecto = ch.length ? ` Tras la línea anterior: ${ch.slice(0, 3).join(' · ')}.` : '';
    if (prev && prev.pila.length < p.pila.length) return `Llamada a ${fr.f}(): Python crea un marco nuevo en la memoria con sus parámetros.${''}`;
    const prevFr = prev && prev.pila[prev.pila.length - 1];
    if (prev && prev.ev === 'line' && prevFr && prevFr.f === fr.f && prev.pila.length === p.pila.length && p.l <= prev.l && !/^(def|class)\b/.test(txt)) return `Vuelve a la línea ${p.l}: el bucle se repite.${efecto}`;
    let m;
    if ((m = /^(if|elif|while)\s+(.+?):\s*$/.exec(txt))) return `Línea ${p.l}: evalúa la condición «${m[2]}». Si es verdadera, entra en su bloque.${efecto}`;
    if (/^else\s*:/.test(txt)) return `Línea ${p.l}: ninguna condición anterior se cumplió, así que entra en «else».${efecto}`;
    if ((m = /^for\s+(.+?)\s+in\s+(.+?):\s*$/.exec(txt))) return `Línea ${p.l}: el bucle toma el siguiente valor de ${m[2]} y lo guarda en ${m[1]}.${efecto}`;
    if ((m = /^def\s+(\w+)/.exec(txt))) return `Línea ${p.l}: define la función ${m[1]}() y la guarda en memoria. Todavía no la ejecuta.${efecto}`;
    if ((m = /^return\b\s*(.*)$/.exec(txt))) return `Línea ${p.l}: calcula ${m[1] || 'el resultado'} para devolverlo.${efecto}`;
    if (/\bprint\s*\(/.test(txt)) return `Línea ${p.l}: escribe en la salida.${efecto}`;
    if (/\binput\s*\(/.test(txt)) return `Línea ${p.l}: espera un dato del usuario (usa la entrada de la consola).${efecto}`;
    if ((m = /^([A-Za-z_][\w.,\s]*?)\s*([+\-*/%]|\/\/|\*\*)?=(?!=)\s*(.+)$/.exec(txt))) return `Línea ${p.l}: primero calcula ${m[3].length > 40 ? 'la expresión de la derecha' : `«${m[3]}»`} y después lo guarda en ${m[1].trim()}.${efecto}`;
    return `Python va a ejecutar la línea ${p.l}.${efecto}`;
  }

  /** Monta el visualizador. → { trazar(codigo), destruir() } */
  function montar(host, { lenguaje, obtenerCodigo, entrada = () => '' }) {
    const soporta = lenguaje === 'python';
    host.innerHTML = `<div class="ac-traza" tabindex="0" aria-label="Ejecución paso a paso">
      <div class="tz-cab"><b>Ejecución paso a paso</b><span class="tz-n" aria-hidden="true"></span>
        <label class="tz-pred"><span>¿Qué imprimirá?</span><input type="text" autocomplete="off" spellcheck="false" placeholder="Tu predicción (opcional)"></label></div>
      <div class="tz-cuerpo">
        <div class="tz-cod" aria-label="Código"></div>
        <div class="tz-lado"><div class="tz-mem" aria-label="Memoria"><span class="tz-vacio">${soporta ? 'Pulsa «Ver paso a paso» para ver cómo cambia la memoria línea a línea.' : 'La vista de memoria paso a paso está disponible para Python. Ejecuta el ejemplo en el editor para ver su salida.'}</span></div>
          <div class="tz-out" aria-label="Salida"><small>Salida</small><pre></pre></div></div>
      </div>
      <p class="tz-txt" aria-live="polite"></p>
      <div class="tz-ctr">
        <button type="button" class="tz-go pri" data-z="trazar">${ic('play')}<span>Ver paso a paso</span></button>
        <button type="button" data-z="atras" aria-label="Paso anterior" disabled>${ic('atras')}</button>
        <button type="button" data-z="play" aria-label="Reproducir" disabled>${ic('play')}</button>
        <button type="button" data-z="adelante" aria-label="Paso siguiente" disabled>${ic('adelante')}</button>
        <button type="button" data-z="reiniciar" aria-label="Reiniciar" disabled>${ic('reiniciar')}</button>
        <input type="range" min="0" max="0" value="0" aria-label="Paso" disabled>
        <select aria-label="Velocidad">${[[1400, '0,5×'], [800, '1×'], [400, '2×']].map(([v, t]) => `<option value="${v}"${v === 800 ? ' selected' : ''}>${t}</option>`).join('')}</select>
      </div></div>`;
    const R = host.querySelector('.ac-traza'), cod = R.querySelector('.tz-cod'), mem = R.querySelector('.tz-mem'), out = R.querySelector('.tz-out pre'), txt = R.querySelector('.tz-txt'), nEl = R.querySelector('.tz-n');
    const btn = n => R.querySelector(`[data-z="${n}"]`), rango = R.querySelector('input[type=range]'), vel = R.querySelector('select'), pred = R.querySelector('.tz-pred input');
    let datos = null, k = 0, timer = 0, lineas = [], codigoTrazado = '';

    function pintarCodigo(codigo) {
      lineas = String(codigo).split('\n');
      const html = T().resaltar(codigo, 'python').split('\n');
      cod.innerHTML = html.map((l, i) => `<span class="ln" data-l="${i + 1}"><i>${i + 1}</i>${l || ' '}</span>`).join('');
    }
    function pintar() {
      if (!datos) return;
      const p = datos.pasos[k], prev = k ? datos.pasos[k - 1] : null;
      nEl.textContent = `Paso ${k + 1} de ${datos.pasos.length}`;
      rango.value = String(k);
      cod.querySelectorAll('.ln').forEach(el => { const l = Number(el.dataset.l); el.classList.toggle('act', l === p.l); el.classList.toggle('prev', !!prev && l === prev.l && l !== p.l); el.classList.toggle('err', p.ev === 'exception' && l === p.l); });
      const act = cod.querySelector('.ln.act'); if (act) { const top = act.offsetTop - cod.clientHeight / 2; if (Math.abs(cod.scrollTop - top) > cod.clientHeight / 3) cod.scrollTo({ top, behavior: reduce() ? 'auto' : 'smooth' }); }
      // Memoria: un marco por llamada activa; lo nuevo o cambiado se marca
      const pv = prev ? prev.pila : [];
      mem.innerHTML = p.pila.map((fr, i) => {
        const antes = pv[i] && pv[i].f === fr.f ? mapa(pv[i]) : null;
        const vars = Object.entries(mapa(fr));
        return `<div class="tz-marco${i === p.pila.length - 1 ? ' top' : ''}"><small>${fr.f === '<module>' ? 'Programa principal' : `${esc(fr.f)}()`}</small>${vars.length ? vars.map(([n, [t, v]]) => {
          const estado = !antes || !antes[n] ? (antes ? 'nueva' : '') : antes[n][1] !== v ? 'cambia' : '';
          return `<div class="tz-var ${estado}"><span class="n">${esc(n)}</span><span class="t">${esc(t)}</span><span class="v">${esc(v)}</span></div>`;
        }).join('') : '<span class="tz-vacio">sin variables todavía</span>'}${p.ev === 'return' && i === p.pila.length - 1 && fr.f !== '<module>' ? `<div class="tz-ret">devuelve ${esc(p.ret)}</div>` : ''}</div>`;
      }).join('');
      out.textContent = datos.salida.slice(0, p.out) || '';
      txt.textContent = describir(p, prev, lineas, datos);
      ['atras', 'reiniciar'].forEach(n => { btn(n).disabled = k === 0; });
      btn('adelante').disabled = k >= datos.pasos.length - 1;
      if (k >= datos.pasos.length - 1) { pausar(); comparar(); }
    }
    function comparar() {
      const v = pred.value.trim(); if (!v || !datos) return;
      const real = datos.salida.trim();
      const bien = v.replace(/\s+/g, ' ') === real.replace(/\s+/g, ' ');
      txt.textContent += bien ? ' ✓ ¡Tu predicción era correcta!' : ` Tu predicción: «${v}». Salida real: «${real || '(nada)'}». Repasa los pasos donde cambió la memoria.`;
      R.classList.toggle('acierto', bien);
    }
    function ir(n) { if (!datos) return; k = Math.max(0, Math.min(datos.pasos.length - 1, n)); pintar(); }
    function reproducir() {
      if (!datos) return;
      if (k >= datos.pasos.length - 1) k = 0;
      btn('play').innerHTML = ic('pausa'); btn('play').setAttribute('aria-label', 'Pausar');
      txt.setAttribute('aria-live', 'off');   // durante la reproducción no se inunda al lector de pantalla
      clearInterval(timer); timer = setInterval(() => { if (k >= datos.pasos.length - 1) return pausar(); ir(k + 1); }, Number(vel.value));
      ir(k);
    }
    function pausar() { clearInterval(timer); timer = 0; btn('play').innerHTML = ic('play'); btn('play').setAttribute('aria-label', 'Reproducir'); txt.setAttribute('aria-live', 'polite'); }
    async function trazar() {
      if (!soporta || !window.AcademyEjecutor?.trazar) return;
      pausar();
      const codigo = obtenerCodigo();
      pintarCodigo(codigo); codigoTrazado = codigo;
      R.classList.remove('acierto');
      btn('trazar').disabled = true; txt.textContent = window.AcademyEjecutor.estado('python') === 'listo' ? 'Ejecutando…' : 'Preparando Python (la primera vez tarda unos segundos)…';
      const r = await window.AcademyEjecutor.trazar({ codigo, entrada: entrada() });
      btn('trazar').disabled = false;
      if (!r.traza || !Array.isArray(r.traza.pasos) || !r.traza.pasos.length) { datos = null; txt.textContent = r.error || 'No se pudo ejecutar el ejemplo.'; return; }
      datos = r.traza; k = 0;
      ['play', 'adelante'].forEach(n => { btn(n).disabled = false; });
      rango.disabled = false; rango.max = String(datos.pasos.length - 1);
      btn('trazar').querySelector('span').textContent = 'Volver a trazar';
      host.dispatchEvent(new CustomEvent('trazado', { bubbles: true }));
      if (reduce()) pintar(); else reproducir();
    }
    R.addEventListener('click', e => {
      const b = e.target.closest('[data-z]'); if (!b) return;
      ({ trazar, atras: () => { pausar(); ir(k - 1); }, adelante: () => { pausar(); ir(k + 1); }, reiniciar: () => { pausar(); ir(0); }, play: () => (timer ? pausar() : reproducir()) })[b.dataset.z]?.();
    });
    rango.addEventListener('input', () => { pausar(); ir(Number(rango.value)); });
    vel.addEventListener('change', () => { if (timer) reproducir(); });
    R.addEventListener('keydown', e => {
      if (e.target.closest('input, select, button') || !datos) return;   // Espacio/Enter en un botón lo pulsan, como siempre
      if (e.key === '.') { e.preventDefault(); pausar(); ir(k + 1); }
      if (e.key === ',') { e.preventDefault(); pausar(); ir(k - 1); }
      if (e.key === ' ' || e.key === 'k') { e.preventDefault(); timer ? pausar() : reproducir(); }
    });
    pintarCodigo(obtenerCodigo());
    return { trazar, pausar, actualizarCodigo: () => { if (!datos || obtenerCodigo() !== codigoTrazado) { datos = null; pintarCodigo(obtenerCodigo()); } }, destruir: () => pausar() };
  }

  window.AcademyTraza = { montar, _describir: describir, _cambios: cambios };
})();
