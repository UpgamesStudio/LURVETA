/* Lurveta Academy · texto seguro y resaltado de sintaxis.
   El contenido de los cursos llega como texto/markdown reducido: TODO se escapa primero y
   después se aplican marcas conocidas. Nunca se inserta HTML del contenido tal cual. */
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ── Resaltado (Python, JavaScript, HTML, CSS) ─────────────────────────
  const KW = {
    python: 'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case',
    javascript: 'await break case catch class const continue debugger default delete do else export extends false finally for function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while with yield async',
  };
  const BUILTIN = {
    python: 'print input len range int float str list dict set tuple bool type isinstance enumerate zip map filter sorted sum min max abs open round self',
    javascript: 'console document window Math JSON Array Object String Number Boolean Promise Map Set Date parseInt parseFloat require module fetch',
  };
  const alias = l => ({ py: 'python', js: 'javascript', ts: 'javascript', typescript: 'javascript', mjs: 'javascript', htm: 'html', 'html-css': 'html', xml: 'html' }[String(l || '').toLowerCase()] || String(l || '').toLowerCase());
  const tok = (t, c) => c ? `<span class="tk-${c}">${esc(t)}</span>` : esc(t);

  function resaltarScript(src, lang) {
    const kw = new Set((KW[lang] || '').split(' ')), bi = new Set((BUILTIN[lang] || '').split(' '));
    const re = lang === 'python'
      ? /("""[\s\S]*?"""|'''[\s\S]*?'''|[rbfu]?"(?:\\.|[^"\\\n])*"|[rbfu]?'(?:\\.|[^'\\\n])*')|(#[^\n]*)|(\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?j?\b)|([A-Za-z_]\w*)|(@\w+)|(\s+)|(.)/gi
      : /(`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?n?\b)|([A-Za-z_$][\w$]*)|(@\w+)|(\s+)|(.)/gi;
    let out = '', m, prev = '';
    while ((m = re.exec(src))) {
      const [t, str, com, num, id, deco, ws] = m;
      if (str) out += tok(t, 'str');
      else if (com) out += tok(t, 'com');
      else if (num) out += tok(t, 'num');
      else if (id) {
        const sig = src.slice(re.lastIndex).match(/^\s*\(/);
        out += tok(t, kw.has(id) ? 'kw' : bi.has(id) ? 'bi' : (prev === 'def' || prev === 'class' || prev === 'function') ? 'fn' : sig ? 'call' : '');
        prev = id;
        continue;
      } else if (deco) out += tok(t, 'deco');
      else if (ws) out += esc(t);
      else out += tok(t, /[=+\-*/%<>!&|^~?:]/.test(t) ? 'op' : '');
      if (!ws) prev = '';
    }
    return out;
  }
  function resaltarCSS(src) {
    return src.replace(/(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|([\w-]+)(\s*:)|(#[0-9a-f]{3,8}\b|\b\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|s|ms|fr|deg)?\b)|([^{};:\s"'#/]+)(?=\s*\{)|([\s\S])/gi,
      (t, com, str, prop, colon, num, sel, otro) => com ? tok(com, 'com') : str ? tok(str, 'str') : prop ? tok(prop, 'attr') + esc(colon) : num ? tok(num, 'num') : sel ? tok(sel, 'tag') : esc(otro));
  }
  function resaltarHTML(src) {
    return src.replace(/(<!--[\s\S]*?-->)|(<\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?>)|([^<]+|<)/g, (t, com, abre, tag, attrs, cierra, texto) => {
      if (com) return tok(com, 'com');
      if (tag) return tok(abre, 'op') + tok(tag, 'tag') + esc(attrs).replace(/([\w:-]+)(=)(&quot;.*?&quot;|&#39;.*?&#39;|[^\s&]+)?/g, (x, a, eq, v) => `<span class="tk-attr">${a}</span>${eq}${v ? `<span class="tk-str">${v}</span>` : ''}`) + tok(cierra, 'op');
      return esc(texto);
    });
  }
  function resaltar(src, lenguaje) {
    const l = alias(lenguaje);
    src = String(src ?? '');
    if (l === 'python' || l === 'javascript') return resaltarScript(src, l);
    if (l === 'css') return resaltarCSS(src);
    if (l === 'html') return resaltarHTML(src);
    return esc(src);
  }

  // ── Markdown reducido: títulos, párrafos, listas, **negrita**, *cursiva*, `código`, ```bloques```, [enlaces](https://…) ──
  function enLinea(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (m, t, u) => `<a href="${u.replace(/"/g, '%22')}" target="_blank" rel="noopener noreferrer">${t}</a>`);
  }
  function markdown(md) {
    const lineas = String(md ?? '').replace(/\r\n?/g, '\n').split('\n');
    let html = '', lista = null, parrafo = [], i = 0;
    const cerrarP = () => { if (parrafo.length) { html += `<p>${parrafo.map(enLinea).join('<br>')}</p>`; parrafo = []; } };
    const cerrarL = () => { if (lista) { html += `</${lista}>`; lista = null; } };
    while (i < lineas.length) {
      const l = lineas[i];
      const f = /^```(\w*)\s*$/.exec(l);
      if (f) {
        cerrarP(); cerrarL();
        const cuerpo = []; i++;
        while (i < lineas.length && !/^```\s*$/.test(lineas[i])) cuerpo.push(lineas[i++]);
        html += `<pre class="ac-code" data-lang="${esc(f[1])}"><code>${resaltar(cuerpo.join('\n'), f[1])}</code></pre>`;
        i++; continue;
      }
      const h = /^(#{1,4})\s+(.+)$/.exec(l);
      const li = /^\s*(?:[-*]|(\d+)\.)\s+(.+)$/.exec(l);
      if (h) { cerrarP(); cerrarL(); const n = Math.min(4, h[1].length + 1); html += `<h${n}>${enLinea(h[2])}</h${n}>`; }
      else if (li) { cerrarP(); const tipo = li[1] ? 'ol' : 'ul'; if (lista !== tipo) { cerrarL(); html += `<${tipo}>`; lista = tipo; } html += `<li>${enLinea(li[2])}</li>`; }
      else if (/^>\s?/.test(l)) { cerrarP(); cerrarL(); html += `<blockquote>${enLinea(l.replace(/^>\s?/, ''))}</blockquote>`; }
      else if (!l.trim()) { cerrarP(); cerrarL(); }
      else { cerrarL(); parrafo.push(l); }
      i++;
    }
    cerrarP(); cerrarL();
    return html;
  }

  window.AcademyTexto = { esc, resaltar, markdown, enLinea, alias };
})();
