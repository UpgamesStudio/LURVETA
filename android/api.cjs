// API de mentira para el diagnóstico: una cuenta inventada y respuestas fijas
const https = require('https'), fs = require('fs');
const R = ['¡Hola! ¿Qué necesitas hoy?', 'Claro. Para una salida corta al páramo lleva chaqueta impermeable, agua y algo dulce. Sal temprano: después del mediodía suele nublarse.\n\nSi quieres, te armo la lista completa.', 'Listo, ya quedó anotado.'];
let n = 0;
https.createServer({ key: fs.readFileSync('/tmp/k.pem'), cert: fs.readFileSync('/tmp/c.pem') }, (q, r) => {
  let c = ''; q.on('data', d => c += d).on('end', () => {
    const u = new URL(q.url, 'http://x').pathname, h = { 'content-type': 'application/json', 'access-control-allow-origin': q.headers.origin || '*', 'access-control-allow-headers': '*, authorization, content-type, ' + (q.headers['access-control-request-headers'] || ''), 'access-control-allow-methods': '*, GET, POST, PUT, DELETE', 'access-control-allow-credentials': 'true' };
    if (q.method === 'OPTIONS') { r.writeHead(204, h); return r.end(); }
    console.log(q.method, u);
    const di = (d, ms = 0, s = 200) => setTimeout(() => { r.writeHead(s, h); r.end(JSON.stringify(d)); }, ms);
    if (u === '/auth/login') return di({ success: true, token: 'aaaa.bbbb.cccc', usuario: 'valentina' });
    if (u === '/nexus/historial') return di({ ok: true, historial: [] });
    if (u === '/nexus/chat') return di({ ok: true, texto: R[n++ % R.length], acciones: [], items: [] }, 1300);
    if (u === '/nexus/cuota') return di({ ok: true });
    di({ ok: false, success: false }, 0, 404);
  });
}).listen(8443, () => console.log('lista'));
