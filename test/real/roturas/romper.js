// Temporal: rompe a propósito una cosa de la página. Falla si no encuentra qué romper.
const fs = require('fs'); const S = 'public/script.js', U = 'public/upgames-ux.js', R = 'public/lurveta-r2.js';
const M = {
  'memoria-no-baja': [[S, "scrollTo({ top: meta(), behavior: 'instant' });\n", '\n'], [S, "if (Math.abs(scrollY - meta()) > 30) scrollTo({ top: meta(), behavior: 'instant' });", '']],
  'sin-memoria-de-posicion': [[S, '(function ugRestaurarPosicion() {', '(function ugRestaurarPosicion() { return;']],
  'sin-recordar-pestana': [[S, "lvTabPositions.get(t) ?? (t === 'main' ? ugScrollInicio : 0)", '0']],
  'falta-una-tarjeta': [[S, 'list.forEach((item, idx) => {', 'list.slice(1).forEach((item, idx) => {']],
  'videos-en-el-catalogo': [[S, ": ordenados.filter(i=>i.category!=='Video');", ': ordenados;']],
  'pierde-una-publicacion': [[S, 'todosLosItems = ordenados;', 'todosLosItems = ordenados.slice(1);']],
  'filas-con-pocas': [[U, '(R2 && conCat ? 3 : 8)', '1'], [R, 'orden, min = 3 }', 'orden, min = 1 }']],
  'sin-recomendados': [[U, "items: recR2, tipo: 'rec'", "items: [], tipo: 'rec'"]],
}[process.argv[2]] || [];
for (const [f, a, b] of M) { const s = fs.readFileSync(f, 'utf8'); if (!s.includes(a)) { console.error('No está: ' + a); process.exit(1); } fs.writeFileSync(f, s.replace(a, b)); console.log('roto', f); }
