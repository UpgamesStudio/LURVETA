/* Lurveta Academy · ejecución aislada del código del estudiante (en su navegador, nunca en el servidor).

   Aislamiento, en capas:
   1. Cada motor vive en un <iframe sandbox="allow-scripts"> SIN allow-same-origin: origen opaco.
      No puede leer localStorage, cookies, el token de sesión ni el DOM de Lurveta.
   2. Dentro del marco, el código corre en un Web Worker: un bucle infinito no congela la página.
   3. Política de contenido propia en el marco: Python solo puede descargar Pyodide del CDN;
      JavaScript no tiene red (connect-src 'none'). La vista previa HTML no tiene red ni scripts
      salvo que la sesión los permita.
   4. Límite de tiempo y de salida: al pasarse (o al pulsar «Detener») se destruye el marco
      entero, lo que mata el worker. El motor se recrea al siguiente uso.
   Los mensajes se aceptan solo si vienen del marco propio (event.source) y llevan su canal. */
(function () {
  'use strict';
  const PYODIDE = (window.ACADEMY_PYODIDE_URL || 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/').replace(/\/?$/, '/');
  const SALIDA_MAX = 200000;
  const LIMITE = { python: 10000, javascript: 5000 };

  // ── Código de los workers (se pasan como texto a un Blob dentro del marco) ──
  const WORKER_PY = `
    importScripts(${JSON.stringify(PYODIDE + 'pyodide.js')});
    let py = null;
    const listo = loadPyodide({ indexURL: ${JSON.stringify(PYODIDE)} }).then(p => { py = p; postMessage({ tipo: 'listo' }); })
      .catch(e => postMessage({ tipo: 'fallo', error: 'No se pudo cargar Python: ' + e.message }));
    const limpiar = t => String(t).split('\\n').filter(l => !/\\/lib\\/python\\d|_pyodide|pyodide\\.asm|^\\s*\\^+\\s*$/.test(l) || /File "<exec>"/.test(l)).join('\\n').replace(/File "<exec>"/g, 'Línea del programa').trim();
    onmessage = async e => {
      const { id, codigo, entrada, trazador } = e.data || {};
      await listo; if (!py) return postMessage({ id, tipo: 'fin', error: 'Python no está disponible' });
      const lineas = String(entrada || '').split('\\n'); let k = 0;
      py.setStdin({ stdin: () => k < lineas.length ? lineas[k++] : null, isatty: false });
      // Conservar bytes y saltos reales: batched también se dispara con flush,
      // por lo que añadir un salto por callback falseaba algunas salidas.
      const canal = err => {
        const decoder = new TextDecoder();
        const emitir = texto => { if (texto) postMessage({ id, tipo: 'salida', texto, ...(err ? { err: true } : {}) }); };
        return { write: bytes => { emitir(decoder.decode(bytes, { stream: true })); return bytes.length; }, terminar: () => emitir(decoder.decode()) };
      };
      const stdout = canal(false), stderr = canal(true);
      py.setStdout({ write: stdout.write, isatty: false });
      py.setStderr({ write: stderr.write, isatty: false });
      const terminar = error => {
        try { py.runPython('import sys; sys.stdout.flush(); sys.stderr.flush()'); } catch (_) {}
        stdout.terminar(); stderr.terminar();
        postMessage({ id, tipo: 'fin', ...(error ? { error } : {}) });
      };
      const ns = py.globals.get('dict')();
      if (trazador) {
        // Ejecución paso a paso: el trazador (sys.settrace) corre el programa y devuelve los pasos en JSON
        try { await py.loadPackagesFromImports(codigo); ns.set('__lva_src', String(codigo)); const r = await py.runPythonAsync(String(trazador), { globals: ns }); postMessage({ id, tipo: 'traza', datos: String(r) }); terminar(); }
        catch (err) { terminar(limpiar(err.message || err)); }
        finally { try { ns.destroy(); } catch (_) {} }
        return;
      }
      try { await py.loadPackagesFromImports(codigo); await py.runPythonAsync(codigo, { globals: ns }); terminar(); }
      catch (err) { terminar(limpiar(err.message || err)); }
      finally { try { ns.destroy(); } catch (_) {} }
    };`;
  const WORKER_JS = `
    self.fetch = undefined; self.XMLHttpRequest = undefined; self.WebSocket = undefined; self.importScripts = undefined; self.EventSource = undefined;
    const fmt = (v, d = 0) => {
      if (typeof v === 'string') return d ? JSON.stringify(v) : v;
      if (v === undefined) return 'undefined'; if (v === null) return 'null';
      if (typeof v === 'function') return '[Function ' + (v.name || 'anónima') + ']';
      if (typeof v === 'bigint') return v + 'n';
      if (typeof v !== 'object') return String(v);
      if (v instanceof Error) return v.name + ': ' + v.message;
      if (d > 3) return Array.isArray(v) ? '[Array]' : '[Object]';
      if (Array.isArray(v)) return '[ ' + v.slice(0, 100).map(x => fmt(x, d + 1)).join(', ') + (v.length > 100 ? ', …' : '') + ' ]';
      if (v instanceof Map) return 'Map(' + v.size + ') { ' + [...v].slice(0, 50).map(([a, b]) => fmt(a, d + 1) + ' => ' + fmt(b, d + 1)).join(', ') + ' }';
      if (v instanceof Set) return 'Set(' + v.size + ') { ' + [...v].slice(0, 50).map(x => fmt(x, d + 1)).join(', ') + ' }';
      const k = Object.keys(v); return (v.constructor && v.constructor.name !== 'Object' ? v.constructor.name + ' ' : '') + '{ ' + k.slice(0, 50).map(x => x + ': ' + fmt(v[x], d + 1)).join(', ') + ' }';
    };
    onmessage = async e => {
      const { id, codigo, entrada } = e.data || {};
      const out = (err, args) => postMessage({ id, tipo: 'salida', texto: args.map(a => fmt(a)).join(' ') + '\\n', err });
      const consola = { log: (...a) => out(false, a), info: (...a) => out(false, a), debug: (...a) => out(false, a), warn: (...a) => out(true, a), error: (...a) => out(true, a), table: t => out(false, [t]) };
      const lineas = String(entrada || '').split('\\n'); let k = 0;
      const prompt = m => { if (m) out(false, [m]); return k < lineas.length ? lineas[k++] : null; };
      try { await (new Function('console', 'prompt', 'alert', '"use strict";\\nreturn (async () => {\\n' + codigo + '\\n})()'))(consola, prompt, m => out(false, [m])); postMessage({ id, tipo: 'fin' }); }
      catch (err) {
        const m = /<anonymous>:(\\d+):(\\d+)/.exec(String(err && err.stack || ''));
        postMessage({ id, tipo: 'fin', error: (err && err.name ? err.name + ': ' + err.message : String(err)) + (m ? ' (línea ' + Math.max(1, m[1] - 3) + ')' : '') });
      }
    };`;

  const CSP = {
    python: "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://cdn.jsdelivr.net blob:; worker-src blob:; connect-src https://cdn.jsdelivr.net",
    javascript: "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; connect-src 'none'",
  };
  const marcoDoc = (lenguaje, worker) => `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${CSP[lenguaje]}"></head><body><script>
    (function () {
      var w;
      try { w = new Worker(URL.createObjectURL(new Blob([${JSON.stringify(worker)}], { type: 'text/javascript' }))); }
      catch (e) { parent.postMessage({ canal: 'lva', tipo: 'fallo', error: 'Tu navegador no permite el entorno aislado: ' + e.message }, '*'); return; }
      w.onmessage = function (e) { var d = e.data || {}; d.canal = 'lva'; parent.postMessage(d, '*'); };
      w.onerror = function (e) { parent.postMessage({ canal: 'lva', tipo: 'fallo', error: e.message || 'Error del entorno' }, '*'); };
      addEventListener('message', function (e) { if (e.source === parent) w.postMessage(e.data); });
      parent.postMessage({ canal: 'lva', tipo: 'marco' }, '*');
    })();
  <\/script></body></html>`;

  const motores = {};
  function motor(lenguaje) {
    if (motores[lenguaje]?.estado === 'fallo') destruir(lenguaje);
    if (motores[lenguaje]) return motores[lenguaje];
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts');
    f.setAttribute('aria-hidden', 'true');
    f.tabIndex = -1;
    f.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
    f.srcdoc = marcoDoc(lenguaje, lenguaje === 'python' ? WORKER_PY : WORKER_JS);
    const m = { f, listo: false, cola: [], oyentes: new Set(), estado: lenguaje === 'python' ? 'cargando' : 'listo' };
    m.alMarco = new Promise(ok => { m._marco = ok; });
    m.alListo = lenguaje === 'python' ? new Promise((ok, mal) => { m._ok = ok; m._mal = mal; }) : m.alMarco;
    m.alListo.catch(() => {}); // la precarga puede fallar antes de que se solicite una ejecución
    m.onmsg = e => {
      if (e.source !== f.contentWindow || e.data?.canal !== 'lva') return;
      const d = e.data;
      if (d.tipo === 'marco') { m._marco(); return; }
      if (d.tipo === 'listo') { m.estado = 'listo'; m._ok?.(); }
      else if (d.tipo === 'fallo') { m.estado = 'fallo'; m._mal?.(new Error(d.error)); m.oyentes.forEach(o => o({ tipo: 'fin', error: d.error, entorno: true })); }
      else m.oyentes.forEach(o => o(d));
    };
    addEventListener('message', m.onmsg);
    document.body.appendChild(f);
    motores[lenguaje] = m;
    return m;
  }
  function destruir(lenguaje) {
    const m = motores[lenguaje]; if (!m) return;
    removeEventListener('message', m.onmsg);
    m.f.remove();   // mata el worker y cualquier bucle infinito
    delete motores[lenguaje];
  }

  // ── Trazador de Python (ejecución paso a paso para el motor de animaciones educativas) ──
  // Corre DENTRO del worker aislado, igual que el código normal. Registra, para cada línea que Python va
  // a ejecutar, la pila de llamadas con sus variables (repr recortado), y cuánta salida había. Tope de pasos.
  const TRAZADOR_PY = String.raw`
import sys, io, json, reprlib
_lva_buf = io.StringIO()
_lva_pasos = []
_lva_max = 400
_lva_trunc = False
# BaseException: un «except Exception» del estudiante no puede tragarse el tope de pasos
class _LvaTope(BaseException):
    pass
# reprlib: nunca convierte a texto un objeto enorme entero (listas de un millón de elementos, cadenas largas…)
_lva_r = reprlib.Repr()
_lva_r.maxstring = 50; _lva_r.maxother = 50; _lva_r.maxlist = 8; _lva_r.maxtuple = 8; _lva_r.maxset = 8; _lva_r.maxdict = 6; _lva_r.maxlevel = 2
def _lva_rep(v):
    try:
        r = _lva_r.repr(v)
    except BaseException:
        r = '<?>'
    return r if len(r) <= 60 else r[:57] + '…'
def _lva_vars(d):
    o = {}
    for k, v in list(d.items())[:20]:
        if k.startswith('__'):
            continue
        t = type(v).__name__
        if t in ('module', 'builtin_function_or_method'):
            continue
        if t == 'function':
            o[k] = ['función', k + '()']
        elif t == 'type':
            o[k] = ['clase', k]
        else:
            o[k] = [t, _lva_rep(v)]
    return o
def _lva_pila(fr):
    p = []
    while fr is not None:
        if fr.f_code.co_filename == '<alumno>':
            # solo los 6 marcos superiores llevan variables (recursión profunda: el resto, solo el nombre)
            p.append({'f': fr.f_code.co_name, 'l': fr.f_lineno, 'v': _lva_vars(fr.f_locals) if len(p) < 6 else {}})
        fr = fr.f_back
    return p[::-1][-30:]
def _lva_traza(fr, ev, arg):
    global _lva_trunc
    if fr.f_code.co_filename != '<alumno>':
        return None
    if ev in ('line', 'return', 'exception'):
        if len(_lva_pasos) >= _lva_max:
            _lva_trunc = True
            raise _LvaTope()
        paso = {'ev': ev, 'l': fr.f_lineno, 'pila': _lva_pila(fr), 'out': len(_lva_buf.getvalue())}
        if ev == 'return':
            paso['ret'] = _lva_rep(arg)
        if ev == 'exception':
            paso['exc'] = getattr(arg[0], '__name__', 'Error')
        _lva_pasos.append(paso)
    return _lva_traza
_lva_g = {'__name__': '__main__'}
_lva_err = None
_lva_out0, _lva_err0 = sys.stdout, sys.stderr
sys.stdout = _lva_buf
try:
    _lva_cod = compile(__lva_src, '<alumno>', 'exec')
    sys.settrace(_lva_traza)
    exec(_lva_cod, _lva_g)
except _LvaTope:
    pass
except SyntaxError as e:
    _lva_err = 'SyntaxError: ' + str(e.msg) + ' (línea ' + str(e.lineno) + ')'
except BaseException as e:
    tb = e.__traceback__
    ln = None
    while tb is not None:
        if tb.tb_frame.f_code.co_filename == '<alumno>':
            ln = tb.tb_lineno
        tb = tb.tb_next
    _lva_err = type(e).__name__ + ': ' + str(e) + (' (línea ' + str(ln) + ')' if ln else '')
finally:
    sys.settrace(None)
    sys.stdout, sys.stderr = _lva_out0, _lva_err0
_lva_pasos.append({'ev': 'fin', 'l': None, 'pila': [{'f': '<module>', 'l': None, 'v': _lva_vars(_lva_g)}], 'out': len(_lva_buf.getvalue())})
_lva_json = json.dumps({'pasos': _lva_pasos, 'salida': _lva_buf.getvalue()[:20000], 'error': _lva_err, 'truncado': _lva_trunc})
# Tope de tamaño del resultado (~1,5 MB): si se pasa, se recortan pasos y se avisa
while len(_lva_json) > 1500000 and len(_lva_pasos) > 20:
    _lva_pasos = _lva_pasos[:len(_lva_pasos) // 2] + [_lva_pasos[-1]]
    _lva_trunc = True
    _lva_json = json.dumps({'pasos': _lva_pasos, 'salida': _lva_buf.getvalue()[:20000], 'error': _lva_err, 'truncado': _lva_trunc})
_lva_json
`;

  let enCurso = null;
  /** Ejecuta. → Promise<{ salida, error, ms, agotado, cancelado }> · onSalida(texto, esError) en vivo · onEstado('cargando'|'ejecutando') */
  function ejecutar({ lenguaje, codigo, entrada = '', limiteMs, onSalida, onEstado, _traza }) {
    if (!['python', 'javascript'].includes(lenguaje)) return Promise.resolve({ salida: '', error: 'Este lenguaje aún no se ejecuta en el navegador' });
    cancelar();
    const m = motor(lenguaje);
    const id = Math.random().toString(36).slice(2);
    let salida = '', stderr = '', total = 0, traza = null;
    return new Promise(resuelve => {
      let reloj = null, t0 = 0, terminado = false;
      const fin = (r) => {
        if (terminado) return; terminado = true;
        clearTimeout(reloj); m.oyentes.delete(oir); enCurso = null;
        if (r.agotado || r.cancelado || r.excedido || r.entorno) destruir(lenguaje);
        resuelve({ salida, stderr, ms: t0 ? Math.round(performance.now() - t0) : 0, ...(traza ? { traza } : {}), ...r });
      };
      const oir = d => {
        if (d.id && d.id !== id) return;
        if (d.tipo === 'salida') {
          total += d.texto.length;
          if (total > SALIDA_MAX) return fin({ excedido: true, error: 'El programa escribió demasiado (más de 200 KB). ¿Hay un bucle sin fin?' });
          if (d.err) stderr += d.texto; else salida += d.texto; onSalida?.(d.texto, !!d.err);
        } else if (d.tipo === 'traza') { try { traza = JSON.parse(d.datos); } catch (_) { traza = null; } }
        else if (d.tipo === 'fin') fin({ error: d.error || null, ...(d.entorno ? { entorno: true } : {}) });
      };
      m.oyentes.add(oir);
      enCurso = { fin, lenguaje };
      if (m.estado === 'cargando') onEstado?.('cargando');
      m.alListo.then(() => {
        if (terminado) return;
        onEstado?.('ejecutando');
        t0 = performance.now();
        reloj = setTimeout(() => fin({ agotado: true, error: `Se detuvo tras ${Math.round((limiteMs || LIMITE[lenguaje]) / 1000)} s. Revisa si hay un bucle que nunca termina.` }), limiteMs || LIMITE[lenguaje]);
        m.f.contentWindow.postMessage({ id, codigo: String(codigo), entrada: String(entrada), ...(_traza ? { trazador: TRAZADOR_PY } : {}) }, '*');
      }, e => fin({ error: e.message, entorno: true }));
      // Python: el primer arranque descarga Pyodide (unos MB). Tope de 90 s para cargar.
      if (m.estado === 'cargando') setTimeout(() => { if (!terminado && m.estado === 'cargando') fin({ agotado: true, entorno: true, error: 'Python tarda demasiado en cargar. Revisa tu conexión e inténtalo otra vez.' }); }, 90000);
    });
  }
  function cancelar() { if (enCurso) enCurso.fin({ cancelado: true, error: 'Ejecución detenida' }); }
  /** Ejecución paso a paso (solo Python). → Promise<{ traza: { pasos, salida, error, truncado }, error, agotado }> */
  function trazar({ codigo, entrada = '', onEstado }) {
    return ejecutar({ lenguaje: 'python', codigo, entrada, onEstado, _traza: true });
  }
  /** Precarga Python en segundo plano (al abrir una sesión de Python). */
  function precargar(lenguaje) { if (lenguaje === 'python') motor('python'); }
  const estado = lenguaje => motores[lenguaje]?.estado || 'apagado';

  // ── Vista previa HTML/CSS (y JS opcional) ─────────────────────────────
  function documentoWeb({ html = '', css = '', js = '', scripts = false }) {
    const csp = `default-src 'none'; img-src data: blob:; media-src data: blob:; style-src 'unsafe-inline'; font-src data:; script-src ${scripts ? "'unsafe-inline'" : "'none'"}; connect-src 'none'; form-action 'none'; base-uri 'none'`;
    const meta = `<meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="viewport" content="width=device-width,initial-scale=1">`;
    const puente = scripts ? `<script>(function(){var p=function(t,a){try{parent.postMessage({canal:'lva-web',tipo:t,texto:[].map.call(a,function(x){try{return typeof x==='object'?JSON.stringify(x):String(x)}catch(e){return String(x)}}).join(' ')},'*')}catch(e){}};['log','info','warn','error'].forEach(function(k){var o=console[k];console[k]=function(){p(k,arguments);o&&o.apply(console,arguments)}});addEventListener('error',function(e){p('error',[e.message+' (línea '+e.lineno+')'])});})();<\/script>` : '';
    const estilo = css ? `<style>${String(css).replace(/<\/style/gi, '<\\/style')}</style>` : '';
    const guion = scripts && js ? `<script>${String(js).replace(/<\/script/gi, '<\\/script')}<\/script>` : '';
    let doc = String(html);
    if (/<head[^>]*>/i.test(doc)) doc = doc.replace(/<head[^>]*>/i, m => m + meta + puente + estilo);
    else doc = `<!doctype html><html lang="es"><head>${meta}${puente}${estilo}</head><body>${doc}</body></html>`;
    return doc.replace(/<\/body>/i, guion + '</body>') + (/<\/body>/i.test(doc) ? '' : guion);
  }
  function vistaPrevia(iframe, datos, onConsola) {
    iframe.setAttribute('sandbox', datos.scripts ? 'allow-scripts' : '');   // nunca allow-same-origin
    iframe.setAttribute('referrerpolicy', 'no-referrer');
    if (iframe._lvaOir) removeEventListener('message', iframe._lvaOir);
    iframe._lvaOir = e => { if (e.source === iframe.contentWindow && e.data?.canal === 'lva-web') onConsola?.(e.data.texto, e.data.tipo === 'error' || e.data.tipo === 'warn'); };
    addEventListener('message', iframe._lvaOir);
    iframe.srcdoc = documentoWeb(datos);
  }

  window.AcademyEjecutor = { ejecutar, trazar, cancelar, precargar, estado, vistaPrevia, documentoWeb, LIMITE };
})();
