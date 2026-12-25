// Temporal: API local que lee la real y devuelve /items con el tamaño pedido (N publicaciones sin contar videos).
const http = require('http'); const N = +process.env.N, REAL = 'https://api.lurveta.com';
http.createServer(async (q, r) => {
  try {
    const x = await fetch(REAL + q.url, { headers: { origin: 'https://lurveta.com', referer: 'https://lurveta.com/' } });
    let b = await x.text();
    if (q.url.split('?')[0] === '/items') { const d = JSON.parse(b), base = d.filter(i => i.category !== 'Video'), v = d.filter(i => i.category === 'Video'), o = base.slice(0, N);
      for (let k = 0; o.length < N; k++) o.push({ ...base[k % base.length], _id: k.toString(16).padStart(24, 'a') });
      b = JSON.stringify(N ? [...o, ...v] : []); }
    r.writeHead(x.status, { 'content-type': 'application/json' }); r.end(b);
  } catch (e) { r.writeHead(502); r.end('{}'); }
}).listen(8099, '127.0.0.1');
