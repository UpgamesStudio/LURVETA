// Nexa como chat. Regla de todo el archivo: el hilo y el campo viven siempre. Cuando algo cambia de tamaño se acomoda una sola vez
// y el cambio se ve con transform (acomoda), así no hay pantallas que se apaguen ni saltos.
{
  'use strict';
  const { ARCHIVOS, CARTA, MANOS, FOTOS, CIEGO } = window.Ejemplos, A = window.Arte, $ = (s, n = document) => n.querySelector(s), todos = (s, n = document) => [...n.querySelectorAll(s)];
  const app = $('#app'), charla = $('#charla'), hilo = $('#hilo'), muelle = $('#muelle'), caja = $('#caja'), texto = $('#texto'), adjuntos = $('#adjuntos'), tec = $('#tec'), mas = $('#mas'), voz = $('#voz'), bajar = $('#bajar');
  const E = 'cubic-bezier(.2,.8,.2,1)', pausa = ms => new Promise(k => setTimeout(k, ms)), vibra = p => { try { navigator.vibrate?.(p); } catch { /* sin vibración */ } };
  const h = (t, a = {}, ...hijos) => { const n = document.createElement(t); for (const k in a) { const v = a[k]; if (v == null || v === false) continue; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); } n.append(...hijos.flat().filter(x => x != null && x !== false && x !== "")); return n; };
  const svg = (d, c) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (c) s.setAttribute('class', c); s.innerHTML = `<path d="${d}"/>`; return s; };
  const IC = { foto: 'M4.5 4.5h15v15h-15zM4.5 16l4.5-4.5 4 4 2.5-2.5 4 4M15 8.2a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z', hoja: 'M6 3.5h8l4.5 4.5v12.5H6zM14 3.5V8h4.5M9 13h6.5M9 16.5h4.5', tabla: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14', lapiz: 'M5 19l1-4L16.5 4.5l3 3L9 18zM14 7l3 3', codigo: 'M8.5 7L4 12l4.5 5M15.5 7L20 12l-4.5 5', guarda: 'M12 4v11M7 10.5l5 5 5-5M5 20h14', comparte: 'M12 15.5V4M7.5 8L12 3.5 16.5 8M5 13v7h14v-7', deshace: 'M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3', abre: 'M5 5h6M5 5v14h14v-6M13 4.5h6.5V11M19 5l-8 8', x: 'M6 6l12 12M18 6L6 18', senala: 'M12 4a8 8 0 1 0 8 8M12 9a3 3 0 1 0 3 3M20 4l-5 5', otra: 'M5 12a7 7 0 0 1 12-5l2 2M19 5v4h-4M19 12a7 7 0 0 1-12 5l-2-2M5 19v-4h4', campana: 'M6.5 16V11a5.5 5.5 0 0 1 11 0v5l1.5 2H5zM10 20.5h4', reloj: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.5l3 2', ajustes: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM8 14.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z', ojo: 'M3 3l18 18M10 5.7A9.5 9.5 0 0 1 21.5 12a14 14 0 0 1-2.6 3.3M6.5 7.3A14 14 0 0 0 2.5 12s3.5 6.5 9.5 6.5a9 9 0 0 0 4-.9', voz: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11', letra: 'M4 18L9 6l5 12M5.8 14h6.4M15 18l2.8-7 2.8 7M16 15.5h3.6' };
  const marca = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 32 32'); s.setAttribute('class', 'marca'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = '<g><path d="M17.6 6.1A10 10 0 1 0 25.9 14.4"/><circle cx="24.6" cy="7.4" r="3.5"/></g>'; return s; };
  const S = { piso: '', alza: 0, adj: [], ref: null, oyendo: false, ocupada: false, habla: false, porVoz: false, turno: 0 };

  // ── Movimiento ──
  const mueve = (n, de, a, ms, op = {}) => n.animate([de, a], { duration: A.quieto() ? 1 : ms, easing: E, ...op });
  const abajoDelTodo = () => charla.scrollHeight - charla.scrollTop - charla.clientHeight < 60;
  /** Hace un cambio de tamaño y lo convierte en un solo movimiento: el hilo y el campo se acomodan una vez y viajan juntos */
  function acomoda(cambio, { ms = 300, sigue = abajoDelTodo() } = {}) {
    const s0 = charla.scrollTop, h0 = caja.offsetHeight, a0 = S.alza; cambio(); const h1 = caja.offsetHeight;
    hilo.style.paddingBottom = muelle.offsetHeight + S.alza + 22 + 'px'; if (sigue) charla.scrollTop = charla.scrollHeight; else if (S.alza !== a0) charla.scrollTop = s0 + S.alza - a0;
    const d = charla.scrollTop - s0; if (Math.abs(d) > .5) mueve(hilo, { transform: `translateY(${d}px)` }, { transform: 'translateY(0)' }, ms, { composite: 'add' });
    if (h1 !== h0) mueve(caja, { height: h0 + 'px' }, { height: h1 + 'px' }, ms);
    if (S.alza !== a0) { muelle.style.transform = `translateY(${-S.alza}px)`; mueve(muelle, { transform: `translateY(${S.alza - a0}px)` }, { transform: 'translateY(0)' }, ms, { composite: 'add' }); }
    bajar.style.transform = `translateY(${-(muelle.offsetHeight + S.alza + 8)}px)`;
  }
  /** Debajo del campo: nada, el teclado o el panel del «+». Comparten sitio, así pasar de uno a otro no mueve el campo */
  function piso(cual) {
    if (S.piso === cual) return; const antes = S.piso; S.piso = cual; app.classList.toggle('abierto', !!cual); const K = $('#piso').offsetHeight; mas.inert = cual !== 'mas'; tec.inert = cual !== 'tec'; $('#b-mas').setAttribute('aria-expanded', cual === 'mas'); $('#b-mas').setAttribute('aria-label', cual === 'mas' ? 'Cerrar' : 'Agregar foto o archivo'); caja.classList.toggle('viva', cual === 'tec');
    if (cual === 'tec') frases(); if (cual === 'mas' && !$('#recientes').children.length) recientes();
    const sube = cual === 'tec', y0 = antes ? (antes === 'tec' ? 0 : K) : (sube ? 0 : K), y1 = cual ? (sube ? 0 : K) : (antes === 'tec' ? 0 : K); tec.style.transform = `translateY(${y1}px)`; if (y0 !== y1) mueve(tec, { transform: `translateY(${y0}px)` }, { transform: `translateY(${y1}px)` }, 280);
    if (!!antes !== !!cual) acomoda(() => { S.alza = cual ? K : 0; }, { ms: 300 });
  }
  const di = t => { voz.textContent = ''; setTimeout(() => { voz.textContent = t; }, 60); };
  let tAviso; const aviso = t => { const n = $('#aviso'); n.textContent = t; n.classList.add('ve'); clearTimeout(tAviso); tAviso = setTimeout(() => n.classList.remove('ve'), 2400); };
  // La voz del propio celular, solo si se habló con ella o si se pidió
  const limpio = t => t.replace(/\*\*/g, ''); let hablando = null;
  function dice(t, fin) { calla(); const s = window.speechSynthesis; if (!s) return fin?.(false); const u = new SpeechSynthesisUtterance(limpio(t)); u.lang = 'es-CO'; const v = s.getVoices().filter(x => x.lang.startsWith('es')); u.voice = v.find(x => /CO|US|MX/.test(x.lang)) || v[0] || null; u.onend = () => { if (hablando === u) { hablando = null; fin?.(true); } }; hablando = u; try { s.speak(u); } catch { fin?.(false); } setTimeout(() => { if (hablando === u && !s.speaking) { hablando = null; fin?.(false); } }, 1500); }
  function calla() { hablando = null; try { window.speechSynthesis?.cancel(); } catch { /* sin voz */ } todos('.callar').forEach(n => n.remove()); }

  // ── Piezas del hilo ──
  const hojita = ext => h('span', { class: 'hojita', 'aria-hidden': 'true' }, (() => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 42 51'); s.innerHTML = '<path d="M5 2h22l12 12v33a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM27 2v12h12"/>'; return s; })(), h('b', {}, ext));
  const docu = (nombre, ext, info, al) => h('button', { class: 'doc', 'aria-label': `${nombre}, ${info}. Abrir`, onclick: al }, hojita(ext), h('strong', {}, nombre), h('small', {}, info));
  const accion = (ic, t, al, va) => h('button', { class: 'ac' + (va ? ' va' : ''), onclick: al }, svg(IC[ic]), t);
  const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function entra(n, desde = 'translateY(1.2rem)') { mueve(n, { opacity: 0, transform: desde }, { opacity: 1, transform: 'none' }, 340); }
  function pon(n, desde) { acomoda(() => hilo.append(n), { ms: 340, sigue: true }); entra(n, desde); return n; }

  function turnoTuyo(t, adj) {
    const n = h('div', { class: 'tu' }, h('span', { class: 'sv' }, 'Tú: ')); for (const a of adj) n.append(a.tipo === 'foto' ? h('button', { class: 'foto', 'aria-label': `${a.nombre}. Ver grande`, onclick: e => visor(a.lienzo, e.currentTarget) }, A.copia(a.lienzo, 400)) : docu(a.nombre, a.ext, a.info, () => verDoc(a.nombre)));
    if (t) n.append(h('p', {}, t)); return pon(n, 'translateY(3.5rem) scale(.94)');
  }
  /** El turno de Nexa es un solo nodo de principio a fin: piensa, cuenta en qué va y escribe ahí mismo */
  function turnoNexa() {
    const estado = h('p', { class: 'dice estado' }, 'Pensando'), cuerpo = h('div', { class: 'cuerpo' }, estado), m = marca(), n = h('div', { class: 'nx piensa' }, m, cuerpo); pon(n); di('Nexa está pensando');
    const T = { n, cuerpo, vivo: true, bloque(b, desde) { b.classList.add('bloque'); acomoda(() => n.append(b), { ms: 340 }); entra(b, desde || 'translateY(.9rem)'); return b; },
      va(t) { if (estado.textContent === t) return; mueve(estado, { opacity: 0 }, { opacity: 1 }, 240); estado.textContent = t; di(t); }, quieta() { const g = m.firstChild; if (A.quieto()) n.classList.remove('piensa'); else g.addEventListener('animationiteration', () => n.classList.remove('piensa'), { once: true }); },
      async escribe(t) { const p = h('p', { class: 'dice' }); T.quieta(); acomoda(() => { estado.isConnected ? estado.replaceWith(p) : cuerpo.append(p); }); di(limpio(t)); const suena = S.porVoz || S.habla; if (suena) { dice(t, () => T.fin?.remove()); T.fin = h('button', { class: 'callar', onclick: calla }, h('i'), 'Callar'); acomoda(() => n.append(T.fin)); }
        let gruesa = null, alto = p.offsetHeight; for (const trozo of t.split(/(\*\*|\s+)/)) { if (!trozo) continue; if (trozo === '**') { gruesa = gruesa ? null : p.appendChild(document.createElement('b')); continue; } const donde = gruesa || p; if (/^\s+$/.test(trozo)) { donde.append(trozo); continue; } const s = h('span', {}, trozo); s.style.opacity = 1; const al = p.offsetHeight; donde.append(s); if (p.offsetHeight !== al) { const q = p.offsetHeight; acomodaLinea(q - al); } if (!A.quieto()) await pausa(26); if (S.turno !== T.id) break; }
        setTimeout(() => todos('span', p).forEach(s => s.replaceWith(...s.childNodes)), 400); acomoda(() => {}); } };
    T.id = S.turno; return T;
  }
  // Cada renglón nuevo empuja el hilo con el mismo movimiento corto
  function acomodaLinea() { const pegado = S.sigue; if (!pegado) return; const s0 = charla.scrollTop; charla.scrollTop = charla.scrollHeight; const d = charla.scrollTop - s0; if (d > .5) mueve(hilo, { transform: `translateY(${d}px)` }, { transform: 'translateY(0)' }, 240, { composite: 'add' }); }
  S.sigue = true; charla.addEventListener('scroll', () => { S.sigue = abajoDelTodo(); const ver = !S.sigue && !!hilo.querySelector('.nx'); if (bajar.hidden === ver) bajar.hidden = !ver; }, { passive: true });
  bajar.onclick = () => charla.scrollTo({ top: charla.scrollHeight, behavior: A.quieto() ? 'auto' : 'smooth' });

  // Un resultado grande pide espacio: el teclado baja solo
  const baja = () => { if (S.piso && !texto.value) { texto.blur(); piso(''); } };
  const obra = (T, estados) => { const t = h('span', {}, estados[0]), p = h('i', { class: 'puntos' }), n = h('div', { class: 'obra', role: 'progressbar', 'aria-label': 'Avance' }, t, p); T.bloque(n); baja(); return { n, async corre(ms) { for (let i = 0; i < estados.length; i++) { t.textContent = estados[i]; if (i) di(estados[i]); p.style.setProperty('--l', (i + 1) / estados.length); await pausa(ms); } } }; };
  const cambia = (viejo, nuevo) => { acomoda(() => viejo.replaceWith(nuevo), { ms: 340 }); nuevo.classList.add('bloque'); mueve(nuevo, { opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }, 320); return nuevo; };
  const guarda = q => { vibra(12); aviso(`${q} en Descargas`); di(`${q} en Descargas`); }, comparte = () => aviso('Aquí sale el menú de compartir de tu celular');

  /** Imagen con sus versiones. «antes» pone la comparación que se mueve con el dedo */
  function lamina(fuente, alt, antes) {
    const caja2 = h('div', { class: 'lamina' }), dos = h('div'); const final = A.copia(fuente, 720), n = h('figure', {}, caja2, dos);
    const listo = () => { const b = h('button', { 'aria-label': alt + '. Ver grande', onclick: () => visor(fuente, caja2) }); caja2.append(b); if (antes) { const v = A.copia(antes, 720); const corta = x => { v.style.clipPath = `inset(0 ${100 - x}% 0 0)`; }; corta(0); caja2.insertBefore(v, b); let solo = true; const r = h('input', { type: 'range', min: 0, max: 100, value: 0, 'aria-label': 'Comparar antes y después', oninput: e => { solo = false; corta(e.target.value); } });
        // Se muestra sola una vez: asoma el antes y vuelve, para que se entienda que se puede mover
        const t0 = performance.now() + 350, asoma = t => { if (!solo) return; const u = Math.max(0, Math.min(1, (t - t0) / 1500)), x = Math.sin(Math.PI * u) * 62 * (1 - u * .2) + 9 * u; r.value = x; corta(x); if (u < 1) requestAnimationFrame(asoma); }; if (A.quieto()) { r.value = 9; corta(9); } else requestAnimationFrame(asoma); acomoda(() => dos.append(h('div', { class: 'compara' }, r, h('div', {}, h('span', {}, 'Antes'), h('span', {}, 'Después'))))); }
      acomoda(() => n.append(h('div', { class: 'acc' }, accion('guarda', 'Guardar', () => guarda('Imagen guardada'), true), accion('lapiz', 'Corregir', () => refiere(fuente, alt)), accion('comparte', 'Compartir', comparte)))); };
    return { n, caja: caja2, pon() { caja2.append(final); listo(); }, listo, final };
  }
  async function pintaImagen(T, fuente, alt, antes, ms) { const L = lamina(fuente, alt, antes), a = A.espera(360); L.caja.append(a.nodo); T.bloque(L.n); baja(); await pausa(ms); T.va('Terminando los detalles'); await a.llega(fuente); L.caja.append(L.final); mueve(L.final, { opacity: 0 }, { opacity: 1 }, 260); vibra(10); await pausa(120); L.listo(); }

  // ── Lo que Nexa contesta en el ejemplo ──
  let ultimaImagen = null, luna = .05, luz = '#FFF3D0', luces = [];
  async function responde(t, adj, ref) {
    const T = turnoNexa(), q = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); await pausa(650); const foto = adj.find(a => a.tipo === 'foto'), doc = adj.find(a => a.tipo === 'doc');
    if (ref || (ultimaImagen && !adj.length && /(luna|luz|lampara|farol|naranja|mas grande)/.test(q))) return corrige(T, q, ref || ultimaImagen);
    if (foto) return conFoto(T, q, foto); if (doc) return conDoc(T, doc);
    if (/(imagen|dibuj|faro|foto de)/.test(q)) { T.va('Dibujando tu imagen'); luna = .05; luz = '#FFF3D0'; luces = []; const f = A.dibuja('faro', { luna, luz }); await pintaImagen(T, f, 'Un faro blanco con franjas rojas en un desierto de noche, con luna y estrellas', null, 2300); ultimaImagen = { lienzo: f, tipo: 'faro' }; await T.escribe('Ahí está tu faro. Dime qué le cambio, o toca la imagen y señálame la parte.'); return sugiere('Ponle la luna más grande y la luz naranja'); }
    if (/(word|carta|documento|pdf)/.test(q)) { const o = obra(T, CARTA.estados); T.va('Haciendo tu Word'); await o.corre(1000); cambia(o.n, nuevoDoc(CARTA)); await T.escribe(CARTA.dice); return sugiere('Cámbiala para que sea más corta'); }
    if (/mas corta/.test(q)) return T.escribe('Hecho: quedó en tres renglones. Es la misma carta, versión 2.');
    if (/^(llama|dile|abre|busca|quiero publicar|que dice)/.test(q)) { const r = /^llama/.test(q) ? 'Llamando a ' + (t.slice(8).trim().replace(/[.!]$/, '') || 'mamá') + '. Di «cuelga» para parar.' : /^dile/.test(q) ? 'Se lo escribo y te lo leo antes de mandarlo.' : /^abre/.test(q) ? 'Abriendo ' + (t.slice(5).trim() || 'la app') + '.' : /^busca/.test(q) ? 'Buscando ' + (t.slice(6).trim() || 'eso') + '.' : /publicar/.test(q) ? 'Claro. ¿Es un juego, un mod o una app? Mándame el archivo con el «+» y yo lleno lo demás.' : 'Miro la pantalla y te la leo.'; return T.escribe(r); }
    if (/(gracias|listo|ok)\b/.test(q)) return T.escribe('Con gusto. Aquí quedo.');
    return T.escribe('En este prototipo solo sé hacer los ejemplos: editar una foto, crear una imagen, arreglar un archivo o escribir una carta. En la app, aquí va la respuesta de verdad.');
  }
  async function conFoto(T, q, foto) {
    T.va('Mirando la foto'); await pausa(700); const o = foto.obra; if (!o) { await T.escribe('Recibí tu foto. En el prototipo no la edito ni sale de tu celular: para ver un cambio de verdad, prueba con la primera foto de ejemplo.'); return; }
    if (/(quita|borra|cable|tarde|atardecer|cambia|ponl)/.test(q)) { const nueva = A.dibuja(o[0], { ...o[1], cables: /(quita|borra|cable)/.test(q) ? undefined : o[1].cables, tarde: /(tarde|atardecer)/.test(q) ? 1 : o[1].tarde }); T.va('Cambiando solo lo que pediste'); await pintaImagen(T, nueva, 'Páramo al atardecer, sin cables', foto.lienzo, 1900); ultimaImagen = { lienzo: nueva, tipo: 'foto', obra: o }; return T.escribe(/cable|quita/.test(q) ? 'Quité los postes y los cables, y puse luz de tarde. Lo demás sigue igual. Mueve los puntos para comparar.' : 'Puse luz de tarde. Lo demás sigue igual. Mueve los puntos para comparar.'); }
    await T.escribe(foto.alt + '. ¿Qué le cambio?'); sugiere('Quítale los cables y ponla al atardecer'); foto.sigue = true; ultimaFoto = foto;
  }
  let ultimaFoto = null;
  async function corrige(T, q, ref) {
    if (ref.tipo !== 'faro') { T.va('Cambiando la foto'); await pausa(900); return T.escribe('En el prototipo esta foto ya no cambia más. Prueba a corregir la imagen del faro.'); }
    if (ref.zona) { luces = [...luces, ref.zona]; T.va('Cambiando solo esa parte'); } else { if (/luna/.test(q)) luna = .12; if (/(naranja|luz)/.test(q)) luz = '#FFB25C'; if (!/(luna|naranja|luz)/.test(q)) luna = .09; T.va('Cambiando solo lo que pediste'); }
    const f = A.dibuja('faro', { luna, luz, luces }); await pintaImagen(T, f, 'El faro con el cambio que pediste', ref.lienzo, 1500); ultimaImagen = { lienzo: f, tipo: 'faro' }; await T.escribe(ref.zona ? 'Puse un farol donde señalaste. El resto no lo toqué.' : 'La luna quedó más grande y la luz del faro naranja. El resto no lo toqué.');
  }
  async function conDoc(T, d) {
    const a = ARCHIVOS[d.nombre]; if (!a) { T.va('Leyendo ' + d.nombre); await pausa(800); return T.escribe('Recibí tu archivo. En el prototipo no lo abro ni sale de tu celular. Prueba con uno de los de ejemplo.'); }
    T.va('Leyendo ' + d.nombre); const o = obra(T, a.estados); await o.corre(950); if (!a.sale) { acomoda(() => o.n.remove()); return T.escribe(a.dice); }
    cambia(o.n, nuevoDoc(a, d.nombre)); await T.escribe(a.dice);
  }
  function nuevoDoc(a, original) {
    const abre = () => verDoc(original, a), n = h('div', {}, docu(a.sale, a.ext, a.salida, abre)); if (a.cambios) n.append(h('ul', { class: 'cambios', 'aria-label': 'Qué cambió' }, a.cambios.map(c => h('li', {}, c))));
    const d = original && accion('deshace', 'Deshacer', () => { aviso('Volviste a ' + original); }); n.append(h('div', { class: 'acc' }, accion('guarda', 'Guardar', () => guarda('Archivo guardado'), true), accion('abre', 'Abrir', abre), d)); return n;
  }

  // ── Enviar ──
  let propuesta = '';
  const sugiere = t => { propuesta = t; if (S.piso === 'tec') frases(); };
  async function manda(t = texto.value.trim(), porVoz = false) {
    if (S.ocupada || (!t && !S.adj.length)) return; const adj = S.adj, ref = S.ref; S.ocupada = true; S.porVoz = porVoz; S.turno++; calla(); vibra(8);
    const v = $('#vacio'); if (v) { aro?.para(); const f = v.getBoundingClientRect(), c = app.getBoundingClientRect(); v.style.cssText = `position:absolute;left:${f.left - c.left}px;width:${f.width}px;top:${f.top - c.top}px;pointer-events:none`; app.insertBefore(v, muelle); v.inert = true; mueve(v, { opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-2.5rem)' }, 260, { fill: 'forwards' }).onfinish = () => v.remove(); charla.scrollTop = 0; }
    acomoda(() => { texto.value = ''; texto.style.height = ''; S.adj = []; S.ref = null; adjuntos.replaceChildren(); propuesta = ''; estadoBoton(); }, { sigue: true });
    turnoTuyo(t, ref ? [{ tipo: 'foto', lienzo: ref.lienzo, nombre: ref.zona ? 'Imagen con la parte señalada' : 'Imagen que se corrige' }] : adj); if (S.piso === 'mas') piso(''); if (S.piso === 'tec') frases(); await pausa(260);
    try { await responde(t, adj, ref); } finally { S.ocupada = false; if (S.piso === 'tec') frases(); }
  }
  const lleno = () => !!texto.value.trim() || (S.adj.length > 0 && !S.ref);
  function estadoBoton() { const v = lleno() || S.oyendo; const b = $('#b-habla'); if (b.classList.contains('envia') !== v) { b.classList.toggle('envia', v); brilla(b); } b.setAttribute('aria-label', v ? 'Enviar' : 'Hablar con Nexa'); $('#cara-habla').setAttribute('aria-hidden', 'true'); $('#cara-envia').setAttribute('aria-hidden', 'true'); $('#b-dicta').hidden = !v || S.oyendo; }
  function alto() { const a = texto.style.height; texto.style.height = '0'; const n = Math.min(texto.scrollHeight, 138); texto.style.height = a; if (Math.abs(n - texto.offsetHeight) > 2) acomoda(() => { texto.style.height = n + 'px'; }, { ms: 160 }); }
  texto.addEventListener('input', () => { alto(); estadoBoton(); });
  texto.addEventListener('focus', () => { if (!S.oyendo) piso('tec'); }); texto.addEventListener('click', () => piso('tec'));
  texto.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); manda(); } });
  charla.addEventListener('click', e => { if (!e.target.closest('button,input') && S.piso) { texto.blur(); piso(''); } });
  function escribeEn(t, junto) { const a = texto.selectionStart ?? texto.value.length, b = texto.selectionEnd ?? a; if (junto) texto.value = t; else texto.setRangeText(t, a, b, 'end'); texto.dispatchEvent(new Event('input', { bubbles: true })); texto.scrollTop = 1e4; if (junto) texto.setSelectionRange(t.length, t.length); }

  // ── El teclado de ejemplo ──
  let mayus = true; const FILAS = ['qwertyuiop', 'asdfghjklñ', 'zxcvbnm'], FLECHA = 'M12 5l-7 8h4v6h6v-6h4z', BORRA = 'M9 6h11v12H9l-5.5-6zM12 9.5l5 5M17 9.5l-5 5';
  function pintaTeclas() { $('#teclas').replaceChildren(...FILAS.map((f, i) => h('div', {}, i === 2 && h('button', { class: 'a', 'data-t': 'may', 'aria-label': 'Mayúsculas' }, svg(FLECHA)), [...f].map(c => h('button', { 'data-t': c }, mayus ? c.toUpperCase() : c)), i === 2 && h('button', { class: 'a', 'data-t': 'bor', 'aria-label': 'Borrar' }, svg(BORRA)))), h('div', {}, h('button', { 'data-t': '¿', class: 'a' }, '¿'), h('button', { 'data-t': ',' }, ','), h('button', { 'data-t': ' ', class: 'e' }, 'espacio'), h('button', { 'data-t': '.' }, '.'), h('button', { 'data-t': '?', class: 'a' }, '?'))); }
  $('#teclas').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); tecla(b.dataset.t); }); $('#teclas').addEventListener('click', e => { if (e.detail === 0) tecla(e.target.closest('button')?.dataset.t); });
  function tecla(t) { if (!t) return; vibra(5); if (t === 'may') { mayus = !mayus; return letras(); } if (t === 'bor') { const a = texto.selectionStart, b = texto.selectionEnd; if (a === b && a > 0) texto.setRangeText('', a - 1, b, 'end'); else texto.setRangeText('', a, b, 'end'); texto.dispatchEvent(new Event('input', { bubbles: true })); } else escribeEn(mayus ? t.toUpperCase() : t); const m = !texto.value || t === '.'; if (m !== mayus && t !== ' ') { mayus = m; letras(); } }
  const letras = () => todos('#teclas [data-t]').forEach(b => { if (/^[a-zñ]$/.test(b.dataset.t)) b.textContent = mayus ? b.dataset.t.toUpperCase() : b.dataset.t; });
  $('#frases').addEventListener('pointerdown', e => e.preventDefault());
  const orden = () => S.ref ? (S.ref.zona ? 'Ponle un farol aquí' : S.ref.tipo === 'faro' ? 'Ponle la luna más grande y la luz naranja' : 'Súbele un poco la luz') : S.adj[0]?.tipo === 'foto' ? 'Quítale los cables y ponla al atardecer' : S.adj[0] ? ARCHIVOS[S.adj[0].nombre]?.orden || 'Léelo' : propuesta;
  function frases() { const o = orden(), L = o ? [o, 'Gracias'] : ['Crea una imagen de un faro en el desierto', 'Hazme una carta en Word para cambiar de turno', 'Llama a mamá']; $('#frases').replaceChildren(...L.map(t => h('button', { onclick: () => { escribeEn(t, true); mayus = false; letras(); } }, t))); }

  // ── Hablar: el mismo campo se vuelve la franja que escucha; el chat sigue arriba ──
  let ola = null, tOye = 0;
  async function oye() {
    if (S.oyendo) return; calla(); const mio = ++tOye, frase = orden() || (hilo.querySelector('.nx') ? 'Hazme una carta en Word para cambiar de turno' : 'Crea una imagen de un faro en el desierto, de noche'); S.oyendo = true; vibra([14, 50, 14]); texto.blur(); piso('');
    acomoda(() => { $('#escribe').hidden = true; $('#oye').hidden = false; $('#oido').textContent = ''; $('#nota-voz').hidden = false; $('#b-mas').setAttribute('aria-expanded', 'true'); $('#b-mas').setAttribute('aria-label', 'Dejar de escuchar'); caja.classList.add('oyendo'); estadoBoton(); }); entra($('#oye'), 'translateY(.8rem)'); ola = A.onda($('#onda')); di('Te escucho');
    await pausa(800); for (const p of frase.split(' ')) { if (tOye !== mio || !S.oyendo) return; ola.nivel(.55 + Math.random() * .5); const s = h('span', {}, p + ' '); const al = $('#oido').offsetHeight; $('#oido').append(s); mueve(s, { opacity: 0 }, { opacity: 1 }, 160); if ($('#oido').offsetHeight !== al) acomoda(() => {}, { ms: 200 }); await pausa(130 + p.length * 26); } ola.nivel(.1); await pausa(1000); if (tOye === mio && S.oyendo) cierraOye(frase);
  }
  function cierraOye(frase) { if (!S.oyendo) return; S.oyendo = false; tOye++; ola?.para(); ola = null; const c = $('#onda'); c.replaceWith(h('canvas', { id: 'onda', 'aria-hidden': 'true' })); acomoda(() => { $('#escribe').hidden = false; $('#oye').hidden = true; $('#nota-voz').hidden = true; $('#b-mas').setAttribute('aria-expanded', 'false'); $('#b-mas').setAttribute('aria-label', 'Agregar foto o archivo'); caja.classList.remove('oyendo'); estadoBoton(); }); if (frase) manda(frase, true); }
  $('#b-habla').onclick = () => { if (S.oyendo) return cierraOye($('#oido').textContent.trim() || null); if (lleno()) { const t = texto.value.trim() || ''; return manda(t || orden()); } brilla($('#b-habla')); oye(); };
  $('#b-dicta').onclick = () => { texto.value = ''; oye(); };
  for (const b of todos('.pie button')) b.addEventListener('pointerdown', e => e.preventDefault());   // tocar un botón no le quita el cursor al campo ni cierra el teclado
  function brilla(b) { const c = $('canvas', b), t0 = performance.now(), ms = 520; if (A.quieto()) return A.senal(c, 0); const f = t => { const u = Math.min(1, (t - t0) / ms); A.senal(c, u < 1 ? Math.sin(Math.PI * u) * .9 : 0); if (u < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }

  // ── El «+» ──
  $('#b-mas').onclick = () => { if (S.oyendo) return cierraOye(); if (S.piso === 'mas') { texto.focus({ preventScroll: true }); return piso('tec'); } texto.blur(); piso('mas'); $('#mas button').focus({ preventScroll: true }); };
  const fotoDe = i => { const [t, o, alt] = FOTOS[i]; return { tipo: 'foto', lienzo: A.dibuja(t, o), nombre: alt, alt, obra: [t, o] }; };
  const minis = al => FOTOS.map(([, , alt], i) => h('button', { 'aria-label': alt, onclick: e => al(i, e.currentTarget) }, A.copia(fotoDe(i).lienzo, 200)));
  function recientes() { $('#recientes').replaceChildren(...minis((i, n) => agrega(fotoDe(i), n))); $('#riel-mas').replaceChildren(...MANOS.map(([t, x]) => h('button', { onclick: () => { texto.focus({ preventScroll: true }); piso('tec'); escribeEn(x, true); } }, t))); }
  /** Lo que se agrega viaja desde donde se tocó hasta el campo */
  function agrega(a, desde) {
    const de = desde?.getBoundingClientRect?.(); S.ref = null; const quita = h('button', { 'aria-label': 'Quitar ' + a.nombre, onclick: () => { acomoda(() => { S.adj = S.adj.filter(x => x !== a); n.remove(); estadoBoton(); }); if (S.piso === 'tec') frases(); } }, svg(IC.x));
    const n = a.tipo === 'foto' ? h('div', { class: 'adj sola' }, a.img || A.copia(a.lienzo, 200), quita) : h('div', { class: 'adj' }, hojita(a.ext), h('span', {}, a.nombre), quita); acomoda(() => { if (!S.adj.length) adjuntos.replaceChildren(); S.adj.push(a); adjuntos.append(n); estadoBoton(); }); adjuntos.scrollLeft = 1e4; di(a.nombre + ', agregado');
    if (de && !A.quieto()) { const r = n.getBoundingClientRect(), vuela = a.tipo === 'foto' ? A.copia(a.lienzo || n.firstChild, 240) : null; if (vuela) { const c = app.getBoundingClientRect(); vuela.style.cssText = `position:absolute;z-index:9;left:0;top:0;width:${de.width}px;height:${de.height}px;object-fit:cover;border-radius:12px;transform-origin:0 0;pointer-events:none`; app.append(vuela); n.style.opacity = 0; mueve(vuela, { transform: `translate(${de.left - c.left}px,${de.top - c.top}px)` }, { transform: `translate(${r.left - c.left}px,${r.top - c.top}px) scale(${56 / de.width},${r.height / de.height})` }, 380, { fill: 'forwards' }); setTimeout(() => { vuela.remove(); n.style.opacity = ''; }, 380); } else entra(n); } else entra(n);
    setTimeout(() => { if (S.piso === 'tec') return frases(); texto.focus({ preventScroll: true }); piso('tec'); }, 420);
  }
  function refiere(lienzo, alt, zona) { const a = { tipo: ultimaImagen?.lienzo === lienzo ? ultimaImagen.tipo : 'faro', lienzo, nombre: zona ? 'Parte señalada' : 'Corregir esta imagen', zona }; const c = A.copia(lienzo, 200); if (zona) { const g = c.getContext('2d'); g.strokeStyle = '#FFB35C'; g.lineWidth = 5; g.setLineDash([.1, 9]); g.lineCap = 'round'; g.beginPath(); g.ellipse(zona[0] * c.width, zona[1] * c.height, Math.max(16, zona[2] * c.width), Math.max(16, zona[3] * c.height), 0, 0, 7); g.stroke(); a.lienzo = lienzo; }
    const n = h('div', { class: 'adj' }, c, h('span', {}, a.nombre), h('button', { 'aria-label': 'Quitar', onclick: () => { acomoda(() => { S.ref = null; n.remove(); estadoBoton(); }); if (S.piso === 'tec') frases(); } }, svg(IC.x))); acomoda(() => { S.adj = []; S.ref = a; adjuntos.replaceChildren(n); estadoBoton(); }); entra(n); texto.focus({ preventScroll: true }); piso('tec'); frases(); }
  const elige = h('input', { type: 'file', hidden: true, id: 'del-celular' }); document.body.append(elige);
  elige.onchange = () => { const f = elige.files[0]; elige.value = ''; if (!f) return; cierraHoja(); if (f.type.startsWith('image/')) { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { const c = h('canvas', { width: 720, height: 864 }), k = Math.max(720 / i.width, 864 / i.height); c.getContext('2d').drawImage(i, (720 - i.width * k) / 2, (864 - i.height * k) / 2, i.width * k, i.height * k); URL.revokeObjectURL(u); agrega({ tipo: 'foto', lienzo: c, nombre: 'Tu foto', alt: 'Tu foto' }); }; i.onerror = () => aviso('Esa imagen no se pudo abrir'); i.src = u; } else agrega({ tipo: 'doc', nombre: f.name, ext: (f.name.split('.').pop() || '?').slice(0, 4).toUpperCase(), info: Math.max(1, Math.round(f.size / 1024)) + ' KB' }); };
  const MAS = {
    galeria() { const g = h('div', { class: 'rejilla' }, minis((i, n) => { const q = n.getBoundingClientRect(); cierraHoja(); agrega(fotoDe(i), { getBoundingClientRect: () => q }); })); hoja('Tus fotos', h('div', {}, g, h('p', { class: 'ejemplo' }, 'Fotos dibujadas de ejemplo. También puedes poner una tuya: se queda en tu celular.'), h('div', { class: 'acc' }, accion('foto', 'Elegir una mía', () => { elige.accept = 'image/*'; elige.click(); })))); },
    archivo() { hoja('Tus archivos', h('div', {}, h('ul', { class: 'lista' }, Object.entries(ARCHIVOS).map(([n, a]) => h('li', {}, h('button', { onclick: () => { cierraHoja(); agrega({ tipo: 'doc', nombre: n, ext: a.ext, info: a.info }, true); } }, hojita(a.ext), h('span', {}, h('strong', {}, n), h('small', {}, a.info)))))), h('p', { class: 'ejemplo' }, 'Archivos inventados para el ejemplo.'), h('div', { class: 'acc' }, accion('hoja', 'Elegir uno mío', () => { elige.accept = ''; elige.click(); })))); },
    camara() {
      const C = $('#camara'), luz2 = h('div', { class: 'luz' }), vista = h('div', { class: 'vista' }, A.copia(fotoDe(0).lienzo), luz2), cierra = () => mueve(C, { transform: 'none' }, { transform: 'translateY(100%)' }, 260, { fill: 'forwards' }).onfinish = e => { C.hidden = true; e.target.cancel(); };
      const tiro = h('button', { 'aria-label': 'Tomar la foto', onclick: () => { vibra(20); mueve(luz2, { opacity: .85 }, { opacity: 0 }, 240); const r = vista.getBoundingClientRect(); setTimeout(() => { C.hidden = true; agrega(fotoDe(0), { getBoundingClientRect: () => r }); }, 170); } }, h('i'));
      C.replaceChildren(h('div', { class: 'barra' }, h('button', { 'aria-label': 'Cerrar la cámara', onclick: cierra }, svg(IC.x)), h('span', { class: 'ejemplo', style: 'margin:0 .6rem 0 0' }, 'Cámara de ejemplo')), vista, h('div', { class: 'tiro' }, tiro)); C.hidden = false; mueve(C, { transform: 'translateY(100%)' }, { transform: 'none' }, 340); tiro.focus({ preventScroll: true });
    },
  };
  for (const b of todos('[data-mas]')) b.onclick = () => MAS[b.dataset.mas]();

  // ── Hoja que sube, con arrastre para cerrar ──
  const H = $('#hoja'), velo = $('#velo'); let vuelve = null;
  function hoja(t, cont) { const sube = H.hidden; if (sube) vuelve = document.activeElement; $('#hoja-t').textContent = t; $('#hoja-c').replaceChildren(cont); $('#hoja-c').scrollTop = 0; H.hidden = velo.hidden = false; H.style.transform = ''; if (sube) { mueve(H, { transform: 'translateY(100%)' }, { transform: 'none' }, 380); mueve(velo, { opacity: 0 }, { opacity: 1 }, 260); } for (const n of [charla, muelle]) n.inert = true; $('#hoja-t').focus({ preventScroll: true }); }
  function cierraHoja() { if (H.hidden) return; for (const n of [charla, muelle]) n.inert = false; const y = new DOMMatrix(getComputedStyle(H).transform).m42; mueve(velo, { opacity: 1 }, { opacity: 0 }, 240, { fill: 'forwards' }).onfinish = e => { velo.hidden = true; e.target.cancel(); }; mueve(H, { transform: `translateY(${y}px)` }, { transform: 'translateY(100%)' }, 260, { fill: 'forwards' }).onfinish = e => { H.hidden = true; H.style.transform = ''; e.target.cancel(); }; if (vuelve?.isConnected && vuelve !== texto) vuelve.focus({ preventScroll: true }); }
  $('#hoja-x').onclick = velo.onclick = cierraHoja;
  { let y0 = null, v = 0, u = 0, ty = 0; const c = $('#hoja header'); c.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; y0 = e.clientY; u = y0; ty = e.timeStamp; v = 0; c.setPointerCapture(e.pointerId); }); c.addEventListener('pointermove', e => { if (y0 == null) return; const d = Math.max(0, e.clientY - y0); v = (e.clientY - u) / Math.max(1, e.timeStamp - ty); u = e.clientY; ty = e.timeStamp; H.style.transform = `translateY(${d}px)`; }); const s = () => { if (y0 == null) return; const d = Math.max(0, u - y0); y0 = null; if (d > 110 || v > .5) cierraHoja(); else { H.style.transform = ''; mueve(H, { transform: `translateY(${d}px)` }, { transform: 'none' }, 260); } }; c.addEventListener('pointerup', s); c.addEventListener('pointercancel', s); }

  function verDoc(nombre, a) {
    const o = ARCHIVOS[nombre], nuevo = a || null, quien = nuevo || o; if (!quien) return aviso('Aquí se abre tu archivo'); const cod = ds => { const n = h('div', { class: 'codigo', tabindex: 0, role: 'region', 'aria-label': 'Código' }); n.append(...ds.map(([c, t]) => h('div', { class: c }, t))); return n; }, de = s => { const n = h('div'); n.innerHTML = s; return n; };
    const caras = quien.dif ? { Antes: () => cod(quien.dif.filter(x => x[0] !== 'm').map(([c, t]) => ['', t.replace(/^-/, ' ')])), Cambios: () => cod(quien.dif) } : o?.antes ? { Antes: () => de(o.antes), Después: () => de(o.despues) } : quien.despues ? { '': () => de(quien.despues) } : { '': () => h('p', {}, 'En la app, aquí se ven las páginas del archivo.') };
    const cuerpo = h('div'), L = Object.keys(caras), ver = k => { cuerpo.replaceChildren(caras[k]()); mueve(cuerpo, { opacity: 0 }, { opacity: 1 }, 200); todos('[aria-pressed]', r).forEach(b => b.setAttribute('aria-pressed', b.textContent === k)); }, r = h('div', { class: 'riel antes', role: 'group', 'aria-label': 'Versión' }, L.length > 1 && (nuevo || !o.sale) ? L.map(k => h('button', { 'aria-pressed': 'false', onclick: () => ver(k) }, k)) : []);
    hoja(nuevo ? nuevo.sale : nombre, h('div', {}, r, cuerpo)); ver(nuevo ? L[L.length - 1] : L[0]);
  }

  // ── Ver grande y señalar una parte con el dedo ──
  function visor(fuente, origen) {
    const V = $('#visor'), c = A.copia(fuente), marco = h('div', {}, c), mesa = h('div', { class: 'mesa' }, marco), pie = h('div', { class: 'acc' }); const r0 = origen?.getBoundingClientRect(); vuelve = document.activeElement;
    const cierra = () => { const r1 = marco.getBoundingClientRect(), q = origen?.getBoundingClientRect(), d = q && q.width ? `translate(${q.left + q.width / 2 - r1.left - r1.width / 2}px,${q.top + q.height / 2 - r1.top - r1.height / 2}px) scale(${q.width / r1.width})` : 'scale(.9)'; mueve(marco, { transform: 'none', opacity: 1 }, { transform: d, opacity: q ? 1 : 0 }, 280, { fill: 'forwards' }); mueve(V, { backgroundColor: '#060504' }, { backgroundColor: '#06050400' }, 260, { fill: 'forwards' }).onfinish = e => { V.hidden = true; e.target.cancel(); }; [V.firstChild, pie].forEach(n => mueve(n, { opacity: 1 }, { opacity: 0 }, 140, { fill: 'forwards' })); vuelve?.isConnected && vuelve.focus?.({ preventScroll: true }); };
    const normal = () => pie.replaceChildren(accion('guarda', 'Guardar', () => guarda('Imagen guardada'), true), accion('lapiz', 'Corregir', () => { cierra(); refiere(fuente, ''); }), accion('senala', 'Señalar', senala));
    function senala() {
      const t = h('canvas', { class: 'trazo', width: 720, height: 864, role: 'img', 'aria-label': 'Encierra con el dedo la parte que quieres cambiar' }), g = t.getContext('2d'); marco.append(t); let P = []; pie.replaceChildren(h('span', { role: 'status' }, 'Encierra la parte que quieres cambiar')); di('Encierra la parte que quieres cambiar, o cierra y dila con palabras');
      const en = e => { const r = t.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }, pinta = () => { g.clearRect(0, 0, 720, 864); g.fillStyle = '#FFB35C'; let ac = 0; for (let i = 1; i < P.length; i++) { const [x0, y0] = P[i - 1], [x1, y1] = P[i], d = Math.hypot((x1 - x0) * 720, (y1 - y0) * 864); while (ac < d) { const k = ac / d; g.beginPath(); g.arc((x0 + (x1 - x0) * k) * 720, (y0 + (y1 - y0) * k) * 864, 5, 0, 7); g.fill(); ac += 17; } ac -= d; } };
      t.onpointerdown = e => { t.setPointerCapture(e.pointerId); P = [en(e)]; }; t.onpointermove = e => { if (!P.length || !t.hasPointerCapture(e.pointerId)) return; P.push(en(e)); pinta(); }; t.onpointerup = () => { if (!P.length) return; const xs = P.map(p => p[0]), ys = P.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), m = Math.min(...ys), q = Math.max(...ys); if (P.length > 2) { P.push(P[0]); pinta(); } vibra(12); const z = [(a + b) / 2, (m + q) / 2, (b - a) / 2, (q - m) / 2]; pie.replaceChildren(accion('ok' in IC ? 'ok' : 'lapiz', 'Cambiar esta parte', () => { cierra(); refiere(fuente, '', z); }, true), accion('otra', 'Otra vez', () => { t.remove(); senala(); })); };
    }
    normal(); V.replaceChildren(h('div', { class: 'barra' }, h('button', { 'aria-label': 'Cerrar', onclick: cierra }, svg(IC.x)), h('span')), mesa, pie); V.hidden = false; V.cierra = cierra; const r1 = marco.getBoundingClientRect(); mueve(V, { backgroundColor: '#06050400' }, { backgroundColor: '#060504' }, 260); if (r0) mueve(marco, { transform: `translate(${r0.left + r0.width / 2 - r1.left - r1.width / 2}px,${r0.top + r0.height / 2 - r1.top - r1.height / 2}px) scale(${r0.width / r1.width})` }, { transform: 'none' }, 360); [V.firstChild, pie].forEach(n => mueve(n, { opacity: 0 }, { opacity: 1 }, 320)); $('.barra button', V).focus({ preventScroll: true });
  }

  // ── Sin ver: lo mismo, solo con la voz ──
  function ciego() {
    cierraHoja(); const C = $('#ciego'), dicho = h('div', { class: 'dicho', role: 'log' }), b = h('button', { class: 'senal', 'aria-label': 'Hablar' }, h('canvas', { 'aria-hidden': 'true' }), h('span', { class: 'cara' }, svg('M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3'), h('span', {}, 'Hablar'))); let i = 0, vivo = true;
    const di2 = ([q, t]) => { const p = h('p', { class: q === 'mio' ? 'mio' : '' }, t); dicho.append(p); entra(p, 'translateY(1rem)'); while (dicho.children.length > 4) dicho.firstChild.remove(); return p; }, turno2 = async () => { b.disabled = true; if (CIEGO[i]?.[0] === 'mio') { calla(); vibra([14, 50, 14]); brilla(b); di2(CIEGO[i++]); await pausa(1100); } if (!vivo) return; if (CIEGO[i]) { di2(CIEGO[i]); dice(CIEGO[i++][1]); } b.disabled = false; if (i >= CIEGO.length) { i = 1; $('.cara span', b).textContent = 'Otra vez'; } else $('.cara span', b).textContent = 'Hablar'; };
    b.onclick = turno2; C.replaceChildren(h('p', { class: 'ejemplo', style: 'margin:0' }, 'Así se oye con el celular boca abajo. Toca «Hablar» para el siguiente turno. Tu micrófono no se usa.'), dicho, b, h('button', { onclick: () => { vivo = false; calla(); mueve(C, { opacity: 1 }, { opacity: 0 }, 220).onfinish = () => { C.hidden = true; }; } }, 'Volver al chat')); C.hidden = false; mueve(C, { opacity: 0 }, { opacity: 1 }, 260); A.senal($('canvas', b), 0); turno2(); b.focus({ preventScroll: true });
  }

  // ── Medir en el celular de verdad: cuadros por segundo y el peor tirón desde que se empezó ──
  let midiendo = 0;
  function mide() { cierraHoja(); const n = $('#medida'); if (midiendo) { midiendo = 0; n.textContent = ''; return; } const yo = midiendo = performance.now(); let c = 0, t0 = 0, a = 0, peor = 0, desde = yo + 900; const f = t => { if (midiendo !== yo) return; if (t > desde && a) peor = Math.max(peor, t - a); a = t; c++; t0 ||= t; if (t - t0 >= 1000) { n.textContent = `${Math.round(c * 1000 / (t - t0))} por segundo, peor ${Math.round(peor)} ms`; c = 0; t0 = t; } requestAnimationFrame(f); }; requestAnimationFrame(f); aviso('Ahora usa el chat y mira el número'); }

  // ── Menú ──
  const igual = t => () => aviso(t + ' queda como está hoy en la app');
  $('#b-menu').onclick = () => { const fila = (ic, t, s, al) => h('li', {}, h('button', { onclick: al }, svg(IC[ic]), h('span', {}, h('strong', {}, t), s && h('small', {}, s)))), llave = (ic, t, s, id, on, al) => h('li', {}, h('label', { for: id }, svg(IC[ic]), h('span', {}, h('strong', {}, t), h('small', {}, s)), h('input', { type: 'checkbox', class: 'int', id, checked: on, onchange: e => al(e.target.checked) })));
    hoja('Nexa', h('ul', { class: 'lista' }, fila('ojo', 'Oírla sin ver la pantalla', 'La misma conversación, solo con la voz', ciego), llave('voz', 'Que siempre hable', 'Lee en voz alta cada respuesta', 'i-voz', S.habla, v => { S.habla = v; if (!v) calla(); }), llave('letra', 'Lectura clara', 'Negro puro y letra más grande', 'i-clara', document.documentElement.classList.contains('clara'), v => { document.documentElement.classList.toggle('clara', v); acomoda(() => {}); }), fila('otra', midiendo ? 'Dejar de medir' : 'Medir la fluidez', 'Cuadros por segundo, arriba junto al nombre', mide), fila('campana', 'Recordatorios', '', igual('Recordatorios')), fila('reloj', 'Rutinas', '', igual('Rutinas')), fila('ajustes', 'Ajustes', '', igual('Ajustes')))); };
  $('#b-nuevo').onclick = () => { S.turno++; calla(); cierraOye(); S.adj = []; S.ref = null; S.ocupada = false; ultimaImagen = null; propuesta = ''; mueve(hilo, { opacity: 1 }, { opacity: 0 }, 140).onfinish = () => { adjuntos.replaceChildren(); texto.value = ''; texto.style.height = ''; estadoBoton(); hilo.replaceChildren(); texto.blur(); piso(''); inicio(); mueve(hilo, { opacity: 0 }, { opacity: 1 }, 260); }; };
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!$('#visor').hidden) $('#visor').cierra(); else if (!$('#ciego').hidden) $('#ciego>button:last-child').click(); else if (!$('#camara').hidden) $('#camara .barra button').click(); else if (!H.hidden) cierraHoja(); else if (S.oyendo) cierraOye(); else if (S.piso) { texto.blur(); piso(''); } });

  // ── Al abrir: ya es el chat ──
  let aro = null;
  function inicio() {
    const ej = (ic, t, al) => h('li', {}, h('button', { onclick: al }, svg(IC[ic]), t)), escribir = t => { texto.focus({ preventScroll: true }); piso('tec'); escribeEn(t, true); }, c = h('canvas', { 'aria-hidden': 'true' }); const titulo = h('h2', {}, '¿Qué hacemos '); titulo.append(h('em', {}, 'hoy'), '?');
    const v = h('div', { id: 'vacio' }, c, titulo, h('p', {}, 'Di «Nexa», toca Hablar o escríbeme.'), h('ul', { id: 'pruebas' }, ej('foto', 'Edita una foto', e => agrega(fotoDe(0), $('svg', e.currentTarget))), ej('tabla', 'Arregla un Excel', () => agrega({ tipo: 'doc', nombre: 'ventas-diciembre.xlsx', ext: 'XLS', info: ARCHIVOS['ventas-diciembre.xlsx'].info }, true)), ej('lapiz', 'Crea una imagen', () => escribir('Crea una imagen de un faro en el desierto')), ej('hoja', 'Haz un Word desde cero', () => escribir('Hazme una carta en Word para cambiar de turno'))));
    hilo.append(v); aro = A.aro(c); hilo.style.paddingBottom = muelle.offsetHeight + S.alza + 22 + 'px';
  }
  // Las fotos de ejemplo se dibujan de a una, cuando el celular está desocupado
  { const cola = [...FOTOS.map(([t, o]) => [t, o]), ['paramo', { ...FOTOS[0][1], cables: undefined, tarde: 1 }], ['faro', { luna: .05, luz: '#FFF3D0' }], ['faro', { luna: .12, luz: '#FFB25C', luces: [] }]], cuando = window.requestIdleCallback || (f => setTimeout(f, 300)), sigue = () => { const x = cola.shift(); if (x) { A.dibuja(...x); setTimeout(() => cuando(sigue), 120); } }; setTimeout(() => cuando(sigue), 1500); }
  pintaTeclas(); tec.style.transform = `translateY(${$('#piso').offsetHeight}px)`; inicio(); estadoBoton(); A.senal($('#b-habla canvas'), 0); document.fonts?.ready.then(() => acomoda(() => {}, { ms: 1, sigue: false }));
  new ResizeObserver(() => { acomoda(() => {}, { ms: 1 }); }).observe(app);
}
