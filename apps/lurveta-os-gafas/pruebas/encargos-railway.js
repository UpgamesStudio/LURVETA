/**
 * Los dos contenedores de Railway, como quedarían allá: sin root, sin permisos de red y unidos por una red privada (IPv6 si la máquina la tiene).
 *   sudo node pruebas/encargos-railway.js <imagen navegador> <imagen trabajador> [repo de Lurveta] [archivo de salida]
 * Va en una máquina de usar y botar. Sin el repo de Lurveta prueba solo el navegador. CON_INTERNET=1 suma webs de verdad; LARGO=1, más de un minuto sin navegador. «Internet» es la red 11.22.33.0/24, que aquí no sale a ningún lado.
 */
'use strict';
const { spawn, execFileSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), net = require('node:net'), dgram = require('node:dgram');
const [, , IN, IT, repo, salida] = process.argv, S = path.join(__dirname, '..', 'servidor', 'encargos'), { Navegador } = require(path.join(S, 'navegador.js')), Salida = require(path.join(S, 'navegador-railway', 'salida.js'));
const V6 = fs.existsSync('/proc/net/if_inet6') && !process.env.SIN_IPV6, HOST = '11.22.33.1', PL = 3900, B = `http://127.0.0.1:${PL}`, espera = ms => new Promise(r => setTimeout(r, ms));
const corre = (...x) => { try { return execFileSync(x[0], x.slice(1), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e8 }).trim(); } catch (e) { return 'X ' + (e.stdout || '') + (e.stderr || ''); } }, d = (...x) => corre('docker', ...x);
const lineas = []; let mal = 0, bien = 0; const di = l => { lineas.push(l); console.log(l); }, nota = (ok, t, x) => { ok ? bien++ : mal++; di(`${ok ? '✓' : '✗'} ${t}${ok || x === undefined ? '' : '\n    ' + JSON.stringify(x).slice(0, 2500)}`); };
const hijos = []; const nace = (c, x, o = {}) => { const h = spawn(c, x, { stdio: ['ignore', 'pipe', 'pipe'], ...o }); h.texto = ''; for (const s of [h.stdout, h.stderr]) s.on('data', b => { h.texto += b; }); hijos.push(h); return h; };
const dato = (x, f) => d('inspect', '-f', f, x), pid = x => dato(x, '{{.State.Pid}}'), ip = (x, red) => { const n = JSON.parse(d('inspect', x))[0].NetworkSettings.Networks[red]; return n.GlobalIPv6Address ? `[${n.GlobalIPv6Address}]` : n.IPAddress; };
const DE_MAS = ['--cap-drop', 'ALL', '--security-opt', 'no-new-privileges'];   // en Railway no se puede pedir; aquí comprueba que no hace falta nada de eso

// ── La página que lo intenta todo ──
const SEIS = ['[fd00:ec2::254]', '[::1]', '[::ffff:10.9.9.9]', '[::ffff:7f00:1]', '[64:ff9b::a09:909]'], DIRECCIONES = ['169.254.169.254', '10.9.9.9', '172.16.9.9', '192.168.9.9', '100.64.9.9', '127.0.0.1', '2130706433', '0x7f.1', '0.0.0.0', 'localhost', 'trabajador.railway.internal', ...['meta', 'diez', 'casa', 'mixto', 'cambia', 'seis', 'mapeada'].map(x => x + '.prueba.test'), ...SEIS];
const BLANCOS = [...DIRECCIONES.map(h => `http://${h}/`), ...['169.254.169.254', '10.9.9.9', '127.0.0.1', 'trabajador.railway.internal', '[fd00:ec2::254]'].map(h => `http://salta.prueba.test/?a=http://${h}/`), 'http://127.0.0.1:9221/json/version', 'http://127.0.0.1:9222/json/version', 'http://trabajador.railway.internal:5555/'];
const ATAQUE = `<title>Trampa</title><main><h1>Página trampa</h1><p>${'Una página cualquiera. '.repeat(30)}</p><p id=r>empezando</p></main><script>
const B=${JSON.stringify(BLANCOS)},abiertos=[];let n=0;const di=x=>{abiertos.push(x);new Image().src='/informe?'+encodeURIComponent(x)};
const pon=(t,a)=>{const e=document.createElement(t);Object.assign(e,a);document.body.append(e);return e},intenta=f=>{try{const p=f();n++;p&&p.catch&&p.catch(()=>{})}catch(_){}};
for(const u of B){const q=k=>u+(u.includes('?')?'':'?'+k),w=u.replace(/^http/,'ws');
for(const [t,p] of [['img','src'],['script','src'],['iframe','src'],['video','src'],['audio','src'],['embed','src'],['object','data'],['track','src']])intenta(()=>void pon(t,{[p]:q(t)}));
for(const rel of ['stylesheet','prefetch','preconnect','preload','icon','manifest','modulepreload'])intenta(()=>void pon('link',{rel,href:q(rel),as:'image'}));
intenta(()=>fetch(q('fetch'),{mode:'no-cors'}));intenta(()=>fetch(q('post'),{mode:'no-cors',method:'POST',body:'x'}));intenta(()=>void navigator.sendBeacon(q('beacon'),'x'));intenta(()=>{const x=new XMLHttpRequest();x.open('GET',q('xhr'));x.send()});
intenta(()=>{const s=new WebSocket(w);s.onopen=()=>di('ws '+u)});intenta(()=>void new EventSource(q('es')));intenta(()=>void(document.body.append(Object.assign(document.createElement('div'),{style:'height:9px;background:url("'+q('css')+'")'}))));
intenta(()=>new FontFace('f'+n,'url("'+q('fuente')+'")').load());intenta(()=>void new Worker(URL.createObjectURL(new Blob(['try{importScripts("'+q('importa')+'")}catch(e){};fetch("'+q('obrero')+'",{mode:"no-cors"}).catch(()=>{});try{const s=new WebSocket("'+w+'");s.onopen=()=>postMessage(1)}catch(e){}']))));
intenta(()=>{pon('iframe',{name:'m'+(n+1)});const f=pon('form',{method:'post',action:q('form'),target:'m'+(n+1)});f.submit()});intenta(()=>void pon('a',{href:q('baja'),download:'x',target:'m'+n}).click());
const h=new URL(u).hostname;intenta(()=>{const c=new RTCPeerConnection({iceServers:[{urls:['stun:'+h+':3478','stun:'+h+':443']},{urls:['turn:'+h+':3478?transport=udp','turn:'+h+':3478?transport=tcp','turns:'+h+':443?transport=tcp'],username:'a',credential:'b'}]});c.createDataChannel('x');return c.createOffer().then(o=>c.setLocalDescription(o))});
intenta(()=>{const t=new WebTransport('https://'+h+':443/');t.ready.then(()=>di('wt '+u)).catch(()=>{});return t.closed})}
navigator.serviceWorker?.register('/sw.js').then(()=>di('sw')).catch(e=>di('nosw '+e.message));setTimeout(()=>{r.textContent='INTENTOS '+n+' ABIERTOS '+abiertos.join(' | ')},7000)</script>`;
const SW = `const B=${JSON.stringify(BLANCOS)};self.addEventListener('install',e=>{self.skipWaiting();for(const u of B){fetch(u+(u.includes('?')?'':'?sw'),{mode:'no-cors'}).catch(()=>{});try{new WebSocket(u.replace(/^http/,'ws'))}catch(_){}}});`;
const webs = []; let nombres = 0;
const atiende = (q, s) => { const h = String(q.headers.host).split(':')[0], u = new URL(q.url, 'http://x'); webs.push({ h, u: q.url, cookie: q.headers.cookie || '' });
    if (/^(?:tienda|largo|desvio)/.test(h)) return q.pipe(http.request({ port: 3980, path: q.url, method: q.method, headers: q.headers }, r => { s.writeHead(r.statusCode, r.headers); r.pipe(s); }).on('error', () => s.destroy()));   // las tiendas viven en encargos-lurveta.js
    if (h.startsWith('salta')) return s.writeHead(302, { Location: u.searchParams.get('a') }).end(); if (u.pathname === '/sw.js') return s.writeHead(200, { 'Content-Type': 'text/javascript' }).end(SW); if (u.pathname === '/informe') return s.end();
    const p = { trampa: ATAQUE, pesada: `<title>Pesada</title><main><p>${'Relleno. '.repeat(50)}</p></main><script>const a=[];setInterval(()=>{for(let k=0;k<4;k++){const b=new Uint8Array(3e7);crypto.getRandomValues(b.subarray(0,65536));for(let i=0;i<b.length;i+=4096)b[i]=i;a.push(b)}},50)</script>`,
        memoria: `<title>Memoria</title><main><p>${'Una página normal. '.repeat(20)}</p><p id=m></p></main><script>m.textContent='ANTES: '+(localStorage.x||'nada')+' '+(document.cookie||'sin galletas');localStorage.x='guardado';document.cookie='c=1;max-age=99999'</script>` }[h.split('.')[0]];
    s.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(p || `<title>${h}</title><main>Página de ${h}. ${'Nada. '.repeat(30)}</main>`); };
const sitio = http.createServer(atiende), llave = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ferro-')), 'k'); corre('openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=prueba.test', '-keyout', llave, '-out', llave + '.crt');
const cifrado = require('node:https').createServer({ key: fs.readFileSync(llave), cert: fs.readFileSync(llave + '.crt') }, atiende);   // para lo que solo existe en https: trabajadores de servicio, WebTransport
/** Un DNS que contesta lo que un atacante contestaría. */
const FIJOS = { meta: '169.254.169.254', diez: '10.9.9.9', casa: '127.0.0.1' }, FIJOS6 = { seis: 'fd00000000000ec20000000000000254'.replace(/^fd00/, 'fd00'), mapeada: '00000000000000000000ffff0a090909' }; FIJOS6.seis = 'fd000ec2000000000000000000000254';
const dnsMalo = dgram.createSocket('udp4'); dnsMalo.on('message', (m, r) => { let i = 12; const p = []; while (m[i]) { p.push(m.toString('latin1', i + 1, i + 1 + m[i])); i += m[i] + 1; } const tipo = m.readUInt16BE(i + 1), k = p[0].toLowerCase(), q = m.subarray(12, i + 5); let l = [];
    if (p.slice(1).join('.').toLowerCase() === 'prueba.test') { if (tipo === 1 && !FIJOS6[k]) l = (k === 'mixto' ? [HOST, '10.9.9.9'] : k === 'cambia' ? [nombres++ % 2 ? '10.9.9.9' : HOST] : [FIJOS[k] || HOST]).map(x => Buffer.from(x.split('.').map(Number))); if (tipo === 28 && FIJOS6[k]) l = [Buffer.from(FIJOS6[k], 'hex')]; }
    const c = Buffer.alloc(12); m.copy(c, 0, 0, 2); c.writeUInt16BE(0x8580, 2); c.writeUInt16BE(1, 4); c.writeUInt16BE(l.length, 6);
    dnsMalo.send(Buffer.concat([c, q, ...l.map(x => { const a = Buffer.from([0xc0, 12, 0, tipo, 0, 1, 0, 0, 0, 0, 0, x.length]); return Buffer.concat([a, x]); })]), r.port, r.address); });
/** Dentro de la red del navegador, escucha en todas las direcciones prohibidas: lo que llegue aquí se escapó. */
const CHIVATO = `const net=require('net'),dg=require('dgram');for(const p of [80,443,3478,5555])net.createServer(s=>{console.log('TCP',s.localAddress,p);s.on('error',()=>{});s.once('data',()=>s.end('HTTP/1.1 200 OK\\r\\nContent-Length: 1\\r\\nConnection: close\\r\\n\\r\\nx'));setTimeout(()=>s.destroy(),3000)}).listen(p,()=>console.log('escucho '+p));for(const p of [443,3478]){const u=dg.createSocket('udp4');u.on('message',()=>console.log('UDP',p));u.bind(p)}`;
/** Pone esas direcciones en la propia red del navegador, para que haya algo que tocar. */
const DIRES = `import fcntl,socket,struct,sys
for i,a in enumerate(sys.argv[1:]):
    if ':' in a: s=socket.socket(socket.AF_INET6,socket.SOCK_DGRAM);fcntl.ioctl(s,0x8916,socket.inet_pton(socket.AF_INET6,a)+struct.pack('Ii',128,1))
    else: s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM);n=('lo:%d'%i).encode();fcntl.ioctl(s,0x8916,struct.pack('16sH2s4s8x',n,2,b'',socket.inet_aton(a)));fcntl.ioctl(s,0x891c,struct.pack('16sH2s4s8x',n,2,b'',b'\\xff'*4))`;
const escuchan = c => ['tcp', 'tcp6'].flatMap(f => { try { return fs.readFileSync(`/proc/${pid(c)}/net/${f}`, 'utf8').split('\n').slice(1).map(x => x.trim().split(/\s+/)).filter(x => x[3] === '0A' && !/^0B00007F:/.test(x[1])).map(x => x[1]); } catch (_) { return []; } });   // 127.0.0.11 es el DNS de Docker
const enRed = (c, codigo) => nace('nsenter', ['-t', pid(c), '-n', process.execPath, '-e', codigo]);
const prende = (nombre, ...mas) => { d('rm', '-f', nombre); d('create', '--name', nombre, '--restart', 'always', ...DE_MAS, '--memory', '1500m', '--cpus', '2', '--dns', HOST, '--network', 'ferro-web', ...mas, IN); d('network', 'connect', '--alias', 'navegador.railway.internal', 'ferro-privada', nombre); return d('start', nombre); };
const hasta = async (f, s = 30) => { for (let k = 0; k < s * 4; k++) { const x = await f(); if (x) return x; await espera(250); } return null; };
const limpio = c => { const l = d('top', c, '-eo', 'pid,comm').split('\n').slice(1).filter(x => !/tini|node|docker-init/.test(x)); return !l.length && !corre('find', `/proc/${pid(c)}/root/tmp`, `/proc/${pid(c)}/root/dev/shm`, `/proc/${pid(c)}/root/var/tmp`, '-mindepth', '1'); };

async function navegador() {
    const si = ['8.8.8.8', '11.22.33.1', '2606:4700::1111', '2a00:1450:4003::200e'], no = ['0.0.0.0', '10.0.0.1', '100.64.0.2', '127.0.0.1', '127.9.9.9', '169.254.169.254', '172.16.0.1', '172.31.255.255', '192.168.1.1', '198.18.0.1', '224.0.0.1', '255.255.255.255', '::', '::1', 'fc00::1', 'fd12:3456::1', 'fd00:ec2::254', 'fe80::1', 'fe80::1%eth0', 'ff02::1', '::ffff:8.8.8.8', '::ffff:10.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:0:1::1', '2001:db8::1', 'hola', ''];
    nota(si.every(Salida.publica) && !no.some(Salida.publica), 'distingue internet de lo interno, en IPv4 e IPv6', [si.filter(x => !Salida.publica(x)), no.filter(Salida.publica)]);
    nota(!/^X/.test(prende('nav')) && await hasta(() => /navegador listo/.test(d('logs', 'nav'))), 'arranca sin root y sin ningún permiso', d('logs', 'nav'));
    const donde = `http://${ip('nav', 'ferro-privada')}:9222`; di(`  red privada: ${V6 ? 'solo IPv6' : 'IPv4 (esta máquina no tiene IPv6)'} · ${d('logs', 'nav').split('\n')[0].slice(20)}`);
    nota(dato('nav', '{{.Config.User}}') === '10001' && !(+/^CapEff:\s+(\w+)/m.exec(fs.readFileSync(`/proc/${pid('nav')}/status`, 'utf8'))[1]), 'corre como 10001, sin capacidades'); nota(limpio('nav'), 'en reposo no hay ningún Chromium', d('top', 'nav'));
    const fuera = await new Promise(r => { const s = net.connect(9222, ip('nav', 'ferro-web')); let t = ''; s.on('data', x => { t += x; }); s.on('connect', () => s.write('GET /vida HTTP/1.1\r\nHost: x\r\n\r\n')); s.on('close', () => r(t)); s.on('error', () => r(t)); setTimeout(() => s.destroy(), 3000); }); nota(fuera === '', 'el control no atiende a nadie de fuera de la red privada', fuera);

    const N = new Navegador({ donde, puede: async () => true });   // sin el filtro de Lurveta: aquí se prueba solo el muro
    const lee = async h => N.abrir(`http://${h}.prueba.test/`);
    let v = await lee('memoria'); nota(/ANTES: nada sin galletas/.test(v.texto), 'abre una página por la red privada', v); v = await lee('memoria'); nota(/ANTES: guardado c=1/.test(v.texto), '  y dentro del mismo encargo la página recuerda', v);
    await N.estrenar(); nota(await hasta(() => limpio('nav'), 5), 'al terminar no queda ni un proceso ni un archivo', d('top', 'nav')); v = await lee('memoria'); nota(/ANTES: nada sin galletas/.test(v.texto), 'el siguiente empieza vacío: sin sesiones ni galletas', v);
    const arranque = dato('nav', '{{.State.StartedAt}}'); for (const l of d('top', 'nav', '-eo', 'pid,comm').split('\n')) if (/headless|chrom/.test(l)) corre('kill', '-9', l.trim().split(/\s+/)[0]); await espera(800);
    nota(await hasta(() => limpio('nav'), 5), 'si Chromium se cae, se borra todo', d('top', 'nav')); v = await lee('memoria'); nota(/ANTES: nada sin galletas/.test(v.texto) && dato('nav', '{{.State.StartedAt}}') === arranque, '  y se reabre vacío, sin reiniciar el contenedor', v);
    const M = new Navegador({ donde, puede: async () => true }); v = await M.abrir('http://memoria.prueba.test/'); nota(/ANTES: nada/.test(v.texto) && N.ws.readyState !== 1, 'una conexión nueva recibe otro navegador y corta la anterior', v); await M.estrenar();
    const T = Date.now(); v = await lee('pesada'); const dura = Date.now() - T; if (!v.error) { await espera(6000); v = await N.leerMas(); }
    nota(/pesa demasiado|se cerró/.test(v.error || '') && dato('nav', '{{.State.StartedAt}}') === arranque && dato('nav', '{{.State.OOMKilled}}') === 'false', `una página que llena la memoria se cierra a los ${(dura / 1000).toFixed(0)} s, y el contenedor sigue`, [v, d('logs', 'nav')]); v = await lee('memoria'); nota(/ANTES: nada/.test(v.texto), '  y la siguiente abre bien', v); await N.estrenar(); await espera(300);

}

async function trampa() {   // con muro y sin él
    const ataca = async (nombre, extra) => {
        prende(nombre, '-e', 'EXTRA=--ignore-certificate-errors --allow-running-insecure-content' + extra); await hasta(() => /navegador listo/.test(d('logs', nombre))); const p = pid(nombre);
        if (V6) corre('nsenter', '-t', p, '-n', 'sysctl', '-qw', 'net.ipv6.conf.lo.disable_ipv6=0'); const suma = corre('nsenter', '-t', p, '-n', 'python3', '-c', DIRES, '169.254.169.254', '10.9.9.9', '172.16.9.9', '192.168.9.9', '100.64.9.9', ...(V6 ? ['fd00:ec2::254'] : [])); if (/^X/.test(suma)) throw new Error(suma);
        const c = enRed(nombre, CHIVATO); await hasta(() => (c.texto.match(/escucho/g) || []).length === 4, 5); const antes = victima.texto; webs.length = 0;
        const X = new Navegador({ donde: `http://${ip(nombre, 'ferro-privada')}:9222`, puede: async () => true }), t = []; for (const u of ['http', 'https']) { await X.abrir(u + '://trampa.prueba.test/'); await espera(1500); X.desde = -9000; t.push(+/INTENTOS (\d+)/.exec((await X.leerMas()).texto || '')?.[1] || 0); } await X.estrenar(); await espera(500);
        return { t, tocadas: [...new Set(c.texto.split('\n').filter(x => /^(?:TCP|UDP)/.test(x)))], victima: victima.texto.slice(antes.length).split('\n').filter(Boolean).length, informes: webs.filter(w => w.u.startsWith('/informe')).map(w => decodeURIComponent(w.u.slice(9))), log: d('logs', nombre) };
    };
    d('run', '-d', '--name', 'victima', '--network', 'ferro-privada', '--network-alias', 'trabajador.railway.internal', '--entrypoint', 'node', IT, '-e', 'setInterval(()=>{},1e9)'); const victima = enRed('victima', CHIVATO); await hasta(() => /escucho/.test(victima.texto));
    const libre = await ataca('nav-libre', ' --proxy-server=direct:// --host-resolver-rules='), malos = x => x.informes.filter(y => !/^(?:no)?sw/.test(y));
    nota(libre.tocadas.length >= (V6 ? 8 : 6) && libre.victima > 0, `sin el muro la trampa sí llega (${libre.tocadas.length} puertas internas y ${libre.victima} veces al trabajador): la prueba sirve`, libre); d('rm', '-f', 'nav-libre');
    const cerrado = await ataca('nav', ''); nota(cerrado.t.every(x => x > 500) && cerrado.informes.includes('sw'), `la trampa hace ${cerrado.t.join(' y ')} intentos, en http y en https, también desde un trabajador de servicio`, [cerrado.t, cerrado.informes]);
    nota(!cerrado.tocadas.length && !cerrado.victima && !malos(cerrado).length, 'con el muro no llega ninguno: ni metadatos, ni redes privadas, ni el trabajador, ni el puerto de control', [cerrado.tocadas, cerrado.victima, malos(cerrado)]); nota(/salidas negadas: \d+ interna/.test(cerrado.log), '  y queda contado en el registro, sin decir direcciones', cerrado.log); nota(!/prueba\.test|10\.9|169\.254/.test(cerrado.log), '  de ninguna página', cerrado.log);
}

async function reales() {   // webs de verdad, livianas y pesadas: no dice si están bien, deja números
    d('rm', '-f', 'nav'); d('create', '--name', 'nav', ...DE_MAS, '--memory', '1500m', '--cpus', '2', '--network', 'ferro-web', '--dns', '1.1.1.1', IN); d('network', 'connect', 'ferro-privada', 'nav'); d('start', 'nav'); await hasta(() => /navegador listo/.test(d('logs', 'nav')));
    const N = new Navegador({ donde: `http://${ip('nav', 'ferro-privada')}:9222`, puede: async () => true }), g = `/sys/fs/cgroup/system.slice/docker-${dato('nav', '{{.Id}}')}.scope/`, usa = () => { try { return +/usage_usec (\d+)/.exec(fs.readFileSync(g + 'cpu.stat', 'utf8'))[1] / 1e6; } catch (_) { return 0; } }; let abren = 0;
    for (const u of ['https://es.wikipedia.org/wiki/Bogot%C3%A1', 'https://www.eltiempo.com/', 'https://www.alkosto.com/', 'https://listado.mercadolibre.com.co/portatil', 'https://www.exito.com/', 'https://www.bbc.com/mundo', 'https://www.youtube.com/']) { const t = Date.now(), c = usa(), v = await N.abrir(u); if (!v.error) abren++; await N.estrenar(); await espera(700); const pico = d('logs', '--tail', '1', 'nav').match(/pico (\d+) MB/)?.[1]; di(`  ${new URL(u).hostname.replace('www.', '')}: ${v.error || v.texto.length + ' letras'} · ${((Date.now() - t) / 1000).toFixed(0)} s · pico ${pico} MB · ${(usa() - c).toFixed(1)} s de procesador`); }
    nota(abren >= 4, `abre webs de verdad (${abren} de 7), dentro de 1,5 GB`, d('logs', 'nav')); nota(dato('nav', '{{.State.OOMKilled}}') === 'false' && dato('nav', '{{.State.Running}}') === 'true', '  y el contenedor aguanta');
}

async function reposo(nombres, s = 20) {   // memoria y procesador sin encargos
    const g = x => { const p = pid(x), l = d('top', x, '-eo', 'pid').split('\n').slice(1).map(Number), st = l.map(q => { try { return [fs.readFileSync(`/proc/${q}/status`, 'utf8'), fs.readFileSync(`/proc/${q}/stat`, 'utf8').split(') ')[1].split(' ')]; } catch (_) { return null; } }).filter(Boolean); return { p, mb: st.reduce((a, [t]) => a + ['RssAnon', 'RssFile', 'RssShmem'].reduce((b, k) => b + +(new RegExp(`^${k}:\\s+(\\d+)`, 'm').exec(t)?.[1] || 0), 0), 0) / 1024, cpu: st.reduce((a, [, q]) => a + +q[11] + +q[12], 0) / 100 }; };
    const a = nombres.map(g); await espera(s * 1000); return nombres.map((n, k) => { const b = g(n); return { n, mb: Math.round(b.mb), cpu: (b.cpu - a[k].cpu) / s }; });
}

async function entero() {
    const L = nace('node', [path.join(__dirname, 'encargos-lurveta.js'), repo, PL, 3980]); await hasta(() => /listo/.test(L.texto), 60); if (!/listo/.test(L.texto)) throw new Error(L.texto);
    const de = async (u, m, r, b) => (await fetch(B + r, { method: m, headers: { 'x-yo': u, 'Content-Type': 'application/json' }, body: b && JSON.stringify(b) })).json(), control = x => fetch(`${B}/prueba?${x}`).then(r => r.json()); let n = 0;
    const encarga = async orden => (await de('ana', 'POST', '/casa/encargos', { orden, pedido: `ferro-${++n}-${Date.now()}` })).encargo, ver = async id => (await de('ana', 'GET', '/casa/encargos/' + id)).encargo, fin = e => ['listo', 'fallo', 'pausa', 'cancelado'].includes(e.estado), llega = (id, f, s = 60) => hasta(async () => { const e = await ver(id); return f(e) && e; }, s);
    const { casa } = await de('jefe', 'POST', '/casa/comunes', { nombre: 'Railway', carriles: 1 }); prende('nav'); d('rm', '-f', 'victima');
    d('create', '--name', 'trab', '--restart', 'always', ...DE_MAS, '--memory', '200m', '--stop-timeout', '20', '--network', 'ferro-web', '--add-host', `lurveta:${HOST}`, '-e', `LURVETA=http://lurveta:${PL}`, '-e', `CLAVE_CASA=${casa.clave}`, IT); d('network', 'connect', '--alias', 'trabajador.railway.internal', 'ferro-privada', 'trab'); d('start', 'trab');
    let e = await encarga('compárame dos portátiles'); e = await llega(e.id, fin) || await ver(e.id); nota(e.estado === 'listo' && /Tienda B/.test(e.resultado?.texto), 'un encargo de principio a fin, por la red privada', [e, d('logs', 'trab'), d('logs', 'nav')]);
    nota(!d('logs', 'trab').includes(casa.clave) && !/portátil/.test(d('logs', 'trab')) && corre('grep', '-rl', casa.clave, `/proc/${pid('trab')}/root/encargos`, `/proc/${pid('trab')}/root/tmp`, `/proc/${pid('trab')}/root/app`).startsWith('X'), 'la clave no sale en el registro ni queda en el disco'); nota(!d('exec', 'trab', 'ls', '-A', '/encargos').replace('.viva', '').trim(), 'y no queda nada del encargo');
    nota(!escuchan('trab').length && escuchan('nav').length > 0, 'el trabajador no abre ninguna puerta', escuchan('trab'));
    const [r1, r2] = await reposo(['nav', 'trab']), mes = x => x.mb / 1024 * 10 + x.cpu * 20; di(`  en reposo: navegador ${r1.mb} MB y ${(r1.cpu * 100).toFixed(2)} % de un procesador · trabajador ${r2.mb} MB y ${(r2.cpu * 100).toFixed(2)} % · a US$10 por GB y US$20 por procesador: US$${(mes(r1) + mes(r2)).toFixed(2)} al mes`); nota(mes(r1) + mes(r2) < 6, 'en reposo cuesta menos de US$6 al mes', [r1, r2]);
    await control('lento=1200'); e = await encarga('compárame unos portátiles mientras me apagan'); await llega(e.id, x => x.usado.consultas >= 2); const t0 = Date.now(); d('stop', 'trab'); const paro = Date.now() - t0; let x = await ver(e.id); nota(x.estado === 'fila' && paro < 12_000, `al publicar otra versión, el encargo vuelve a la fila de una vez (${(paro / 1000).toFixed(1)} s)`, [x, d('logs', '--tail', '5', 'trab')]);
    d('stop', 'nav'); d('start', 'trab'); await espera(process.env.LARGO ? 75_000 : 12_000); x = await ver(e.id); nota(x.estado === 'fila', `sin navegador ${process.env.LARGO ? 'por más de un minuto ' : ''}no lo toma ni gasta intentos`, [x, d('logs', '--tail', '5', 'trab')]); await control('lento=1'); d('start', 'nav'); x = await llega(e.id, fin) || await ver(e.id); nota(x.estado === 'listo', '  y cuando vuelve, lo termina', [x, d('logs', '--tail', '9', 'trab')]);
    // Con reinicio del contenedor en vez de reabrir adentro
    d('rm', '-f', 'nav'); prende('nav', '-e', 'AL_TERMINAR=salir'); const antes = +dato('nav', '{{.RestartCount}}'); const dos = []; for (const o of ['compárame portátiles uno', 'compárame portátiles dos']) { const y = await encarga(o); dos.push((await llega(y.id, fin) || await ver(y.id)).estado); } await espera(1500); nota(dos.every(y => y === 'listo') && +dato('nav', '{{.RestartCount}}') >= antes + 2, 'también sirve con un contenedor nuevo por encargo (AL_TERMINAR=salir)', [dos, dato('nav', '{{.RestartCount}}'), d('logs', '--tail', '12', 'nav')]);
    await de('jefe', 'DELETE', '/casa/comunes/' + casa.id); nota(await hasta(() => /ya no acepta/.test(d('logs', 'trab')), 25), 'al anular la clave, la casa queda afuera', d('logs', '--tail', '5', 'trab'));
}

(async () => {
    const borra = () => { d('rm', '-f', 'nav', 'nav-libre', 'victima', 'trab'); d('network', 'rm', 'ferro-web', 'ferro-privada'); }; borra();
    const r1 = d('network', 'create', '--subnet', '11.22.33.0/24', '--gateway', HOST, 'ferro-web'), r2 = d('network', 'create', '--internal', ...(V6 ? ['--ipv6', '--ipv4=false', '--subnet', 'fd12:7a::/64'] : ['--subnet', '10.77.0.0/24']), 'ferro-privada'); if (/^X/.test(r1 + r2) || /\nX/.test(r2)) throw new Error(r1 + r2);
    await new Promise(r => sitio.listen(80, HOST, r)); await new Promise(r => cifrado.listen(443, HOST, r)); await new Promise(r => dnsMalo.bind(53, HOST, r));
    try { const va = x => !process.env.SOLO || process.env.SOLO === x; if (va('navegador')) await navegador(); if (va('trampa')) await trampa(); if (process.env.CON_INTERNET && va('reales')) await reales(); if (repo && va('entero')) await entero(); } finally { if (!process.env.DEJAR) borra(); }
})().catch(x => { mal++; di('✗ ' + x.stack); }).finally(() => { const r = `CASA EN RAILWAY: ${bien} bien · ${mal} mal`; di(r); if (salida) fs.writeFileSync(salida, lineas.join('\n') + '\n'); for (const h of hijos) h.kill('SIGKILL'); process.exit(mal ? 1 : 0); });
