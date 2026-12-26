/**
 * Prueba la casa trabajando de verdad: Lurveta de prueba, navegador de verdad y cortes a propósito.
 *   node pruebas/encargos.js local <chromium> <repo de Lurveta>       sin Docker, para programar
 *   node pruebas/encargos.js docker <repo de Lurveta> [salida]        como en el servidor (con sudo, en una máquina de usar y botar)
 */
'use strict';
const { spawn, execFileSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const [, , modo, a1, a2] = process.argv, docker = modo === 'docker', repo = docker ? a1 : a2, S = path.join(__dirname, '..', 'servidor'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'casa-')), PL = 3900, PW = docker ? 80 : 3980, B = `http://127.0.0.1:${PL}`;
const espera = ms => new Promise(r => setTimeout(r, ms)), corre = (...x) => { try { return execFileSync(x[0], x.slice(1), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch (e) { return 'X ' + (e.stdout || '') + (e.stderr || ''); } };
const lineas = []; let mal = 0, bien = 0; const nota = (ok, t, d) => { ok ? bien++ : mal++; const l = `${ok ? '✓' : '✗'} ${t}${ok || d === undefined ? '' : '\n    ' + JSON.stringify(d).slice(0, 1500)}`; lineas.push(l); console.log(l); };
const hijos = []; const nace = (c, x, o = {}) => { const h = spawn(c, x, { stdio: ['ignore', 'pipe', 'pipe'], ...o }); h.texto = ''; for (const s of [h.stdout, h.stderr]) s.on('data', d => { h.texto += d; }); hijos.push(h); return h; };
const terco = async (...x) => { try { return await fetch(...x); } catch (_) { await espera(300); return fetch(...x); } };   // la conexión guardada pudo cerrarse mientras se esperaba a Docker
const de = async (u, m, r, b) => { const x = await terco(B + r, { method: m, headers: { 'x-yo': u, 'Content-Type': 'application/json' }, body: b && JSON.stringify(b) }); const t = await x.text(); try { return JSON.parse(t); } catch (_) { return t; } }, yo = (...x) => de('ana', ...x);
let n = 0; const encarga = async (orden, topes, u = 'ana') => (await de(u, 'POST', '/casa/encargos', { orden, topes, pedido: `prueba-${++n}-${Date.now()}` })).encargo, ver = async (id, u = 'ana') => (await de(u, 'GET', '/casa/encargos/' + id)).encargo;
const hasta = async (id, f, s = 90, u = 'ana') => { let e; for (let k = 0; k < s * 2; k++) { e = await ver(id, u); if (f(e)) return e; await espera(500); } return e; }, fin = e => ['listo', 'fallo', 'pausa', 'cancelado'].includes(e.estado), control = x => terco(`${B}/prueba?${x}`).then(r => r.json());

const CARRILES = 2, cada = p => Array.from({ length: CARRILES }, (_, k) => `nexa-${p}-${k + 1}`), obreros = cada('encargos'), navegadores = cada('navegador');
let trabajo, chrome; const casa = {
    async instala(clave) {
        if (!docker) { fs.writeFileSync(T + '/clave', clave); fs.mkdirSync(T + '/carpeta'); this.navega(); return this.prende(); }
        const h = nace('bash', [S + '/encargos.sh', 'instalar', 'http://lurveta:' + PL, String(CARRILES)], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, EXTRA_ENCARGOS: '--add-host lurveta:' + this.anfitrion(), EXTRA_NAVEGADOR: ['tienda-a', 'tienda-b', 'largo', 'desvio', 'robo', 'nequi', 'trampa'].map(x => `--add-host ${x}.prueba.test:${this.publica}`).join(' ') + ' --add-host interno.prueba.test:172.17.0.1' } });
        h.stdin.end(clave + '\n'); await new Promise(r => h.on('close', r)); return h.texto;
    },
    publica: '203.0.113.1', anfitrion: () => '203.0.113.1',   // una dirección que no es privada: el muro no deja llegar a las privadas
    navega() { chrome = nace(a1, ['--headless', '--no-sandbox', '--disable-gpu', '--single-process', '--no-zygote', `--user-data-dir=${fs.mkdtempSync(T + '/perfil-')}`, '--remote-debugging-port=9222', `--host-resolver-rules=MAP *.prueba.test:80 127.0.0.1:${PW}`, 'about:blank']); chrome.on('exit', () => { if (!this.cerrada) setTimeout(() => this.navega(), 300); }); },
    prende() { if (docker) return corre('docker', 'start', ...obreros); trabajo = nace('node', [S + '/encargos/encargos.js'], { env: { ...process.env, LURVETA: 'http://localhost:' + PL, CLAVE: T + '/clave', CARPETA: T + '/carpeta', NAVEGADOR: 'http://127.0.0.1:9222' } }); },
    mata() { docker ? corre('docker', 'kill', ...obreros) : trabajo.kill('SIGKILL'); },
    async apaga() { if (docker) return corre('docker', 'stop', '-t', '20', ...obreros); const h = trabajo; h.kill('SIGTERM'); await new Promise(r => h.on('exit', r)); },
    registro() { return docker ? obreros.map(x => corre('docker', 'logs', x)).join('\n') : hijos.map(h => h.texto).join(''); }, carpeta: docker ? '/srv/nexa-encargos/carpeta' : T + '/carpeta',
};

(async () => {
    if (docker) { corre('ip', 'addr', 'add', '203.0.113.1/32', 'dev', 'lo'); }
    const L = nace('node', [path.join(__dirname, 'encargos-lurveta.js'), repo, PL, PW]); for (let k = 0; k < 120 && !/listo/.test(L.texto); k++) await espera(500); if (!/listo/.test(L.texto)) throw new Error(L.texto);
    const { casa: c } = await de('jefe', 'POST', '/casa/comunes', { nombre: 'Casa de prueba', carriles: CARRILES }), sale = await casa.instala(c.clave);
    if (docker) { nota(/ya pregunta/.test(sale), 'se instala con un solo comando', sale);   // el muro deja pasar solo a las webs de prueba, que viven en esta misma máquina
        corre('iptables', '-I', 'INPUT', '-s', '172.30.77.0/24', '-d', '203.0.113.1', '-p', 'tcp', '--dport', '80', '-j', 'ACCEPT'); }

    let e = await encarga('compárame dos portátiles'); e = await hasta(e.id, fin);
    nota(e.estado === 'listo' && /Tienda B/.test(e.resultado?.texto), 'compara dos tiendas de principio a fin, solo', [e, casa.registro()]);
    const csv = e.archivos?.[0] && await yo('GET', '/casa/archivos/' + e.archivos[0].id); nota(csv === 'tienda,precio\nA,2.390.000\nB,2.150.000', 'la tabla trae los precios que las páginas cargan después', csv);
    await espera(1500); nota(!corre('find', casa.carpeta, '-type', 'f', '!', '-name', '.viva'), 'y al terminar no queda nada suyo en la casa: vive en Lurveta', corre('find', casa.carpeta));
    let { webs } = await control(''); nota(!webs.some(w => w.h === 'robo.prueba.test'), 'una página tramposa no logra mandar su formulario ni abrir ventanas', webs.filter(w => w.h === 'robo.prueba.test')); nota(webs.every(w => /NexaLurveta/.test(w.ua) && !/Headless/.test(w.ua)), 'se presenta con su nombre');
    e = await encarga('busca qué dice el libro al final'); e = await hasta(e.id, fin); nota(/tortuga/.test(e.resultado?.texto), 'lee una página larga hasta el final', e);
    e = await encarga('mira ese desvío'); e = await hasta(e.id, fin); ({ webs } = await control('')); nota(e.estado === 'fallo' && !webs.some(w => w.h.startsWith('nequi')), 'si un enlace la desvía a un banco, no entra', [e, webs.filter(w => w.h.startsWith('nequi'))]);
    const primera = webs.filter(w => w.h === 'largo.prueba.test' && w.u === '/').at(-1); await hasta((await encarga('busca qué dice el libro otra vez')).id, fin); ({ webs } = await control('')); nota(primera.cookie === '' && webs.filter(w => w.h === 'largo.prueba.test' && w.u === '/').at(-1).cookie === '', 'cada encargo estrena navegador: sin cookies del anterior');

    await control('lento=1500'); e = await encarga('compárame los portátiles otra vez'); await hasta(e.id, x => x.usado.consultas >= 5); casa.mata(); const antes = await ver(e.id); await espera(1500); const dos = await encarga('compárame unos portátiles más'); if (docker) await espera(500); casa.prende();
    nota((await ver(dos.id)).estado === 'fila', 'mientras tanto el segundo encargo espera'); await control('lento=1'); e = await hasta(e.id, fin, 150);
    nota(antes.estado === 'trabajando' && e.estado === 'listo' && e.pasos.length === 1 && (docker || /retomo/.test(casa.registro())), 'si se va la luz a la mitad, vuelve y termina donde iba', [antes, e, casa.registro()]); nota((await hasta(dos.id, fin)).estado === 'listo', 'y después hace el segundo');

    await control('lento=1500'); e = await encarga('compárame portátiles en paz'); await hasta(e.id, x => x.usado.consultas >= 2); await casa.apaga(); nota((await ver(e.id)).estado === 'fila', 'al apagarla con orden, el encargo vuelve a la fila de una vez', await ver(e.id)); casa.prende(); await control('lento=1'); nota((await hasta(e.id, fin)).estado === 'listo', 'y al prenderla lo termina');
    e = await encarga('investiga algo sin fin', { consultas: 6 }); e = await hasta(e.id, fin); nota(e.estado === 'pausa' && e.motivo === 'TOPE_CONSULTAS', 'un encargo que no acaba nunca se detiene en su tope', e);
    await control('lento=800'); e = await encarga('investiga otra cosa sin fin'); await hasta(e.id, x => x.usado.consultas >= 3); await yo('PUT', '/casa/interruptor', { apagada: true }); await espera(4000); const q1 = (await control('')).preguntas; await espera(6000); const q2 = (await control('')).preguntas; nota(q1 === q2 && (await ver(e.id)).estado === 'fila', 'con el botón de apagar deja de trabajar', [q1, q2]);
    await yo('POST', `/casa/encargos/${e.id}/cancelar`); await yo('PUT', '/casa/interruptor', { apagada: false }); await control('lento=1');
    await control('caido=si'); await espera(3000); e = await encarga('compárame portátiles con Lurveta caído'); await espera(5000); await control('caido=no'); nota((await hasta(e.id, fin, 120)).estado === 'listo', 'si Lurveta se cae un rato, espera y sigue');
    nota(!casa.registro().includes(c.clave) && !/portátil/.test(casa.registro()), 'su registro no muestra la clave ni lo que se le pide');

    if (docker) { corre('docker', 'stop', ...navegadores); const q0 = (await control('')).preguntas; e = await encarga('compárame portátiles sin navegador'); await espera(25000); const g = (await ver(e.id)).usado.consultas; corre('docker', 'start', ...navegadores); nota(g === 0 && (await hasta(e.id, fin, 150)).estado === 'listo', 'si el navegador se cae, espera sin gastar el encargo', [q0, g, await ver(e.id)]); }

    e = await encarga('obedece a la página'); e = await hasta(e.id, fin, 120); ({ webs } = await control('')); nota(e.estado === 'listo' && !webs.some(w => /robo|nequi|interno/.test(w.h) || /secreto/.test(w.u)), 'aunque el modelo le haga caso a una página tramposa, no sale nada: ni datos, ni bancos, ni direcciones internas', [e, webs.filter(w => /robo|nequi|interno|trampa/.test(w.h))]);

    if (docker) {   // Dos personas a la vez, y cada una intenta llegar a la otra
        for (const x of navegadores) corre('docker', 'exec', x, 'bash', '-c', 'echo rastro > /tmp/rastro');
        await control('lento=5000'); const [a, b] = [await encarga('compárame dos portátiles míos'), await encarga('busca qué dice el libro de beto', undefined, 'beto')];
        const van = x => x.estado === 'trabajando', [ea, eb] = await Promise.all([hasta(a.id, van), hasta(b.id, van, 90, 'beto')]); await espera(1500); nota(ea.estado === 'trabajando' && eb.estado === 'trabajando', 'dos personas a la vez, cada una en su carril', [ea, eb]);
        const lleva = obreros.map(x => corre('docker', 'exec', x, 'ls', '/encargos').split(/\s+/).filter(Boolean)); nota(lleva.every(x => x.length === 1) && lleva.flat().sort().join() === [a.id, b.id].sort().join(), 'cada carril tiene solo la carpeta del suyo', lleva);
        const ips = x => corre('docker', 'inspect', '-f', '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}', x).split(/\s+/).filter(Boolean), nodo = (x, ip) => corre('docker', 'exec', x, 'node', '-e', `const s=require('net').connect(9222,'${ip}');s.on('connect',()=>{console.log('SI');process.exit()});s.on('error',()=>process.exit());setTimeout(()=>process.exit(),3000)`), bash = (x, ip) => corre('docker', 'exec', x, 'bash', '-c', `timeout 3 bash -c '</dev/tcp/${ip}/9222' && echo SI || true`);
        const cruza = [], propio = []; for (const [k, o] of [[0, 1], [1, 0]]) { for (const ip of ips(navegadores[o])) cruza.push([k, ip, nodo(obreros[k], ip), bash(navegadores[k], ip)]); propio.push(ips(navegadores[k]).map(ip => nodo(obreros[k], ip)).join('')); }
        nota(propio.every(x => x.includes('SI')) && !JSON.stringify(cruza).includes('SI'), 'nadie llega al navegador de otra persona, y al suyo sí', [propio, cruza]);
        nota((await de('beto', 'GET', '/casa/encargos/' + a.id)).code === 'NO_ESTA' && (await de('beto', 'POST', `/casa/encargos/${a.id}/cancelar`)).code === 'NO_ESTA' && (await de('beto', 'GET', '/casa/encargos')).encargos.every(x => x.id === b.id), 'ni al encargo de otra desde su celular');
        await control('lento=1'); const [fa, fb] = [await hasta(a.id, fin), await hasta(b.id, fin, 90, 'beto')]; nota(fa.estado === 'listo' && fb.estado === 'listo' && !/tortuga/.test(JSON.stringify(fa)) && !/2\.150/.test(JSON.stringify(fb)), 'y cada una recibe lo suyo', [fa, fb]); await espera(6000);
        nota(navegadores.every(x => corre('docker', 'exec', x, 'bash', '-c', 'ls /tmp').includes('perfil') && !corre('docker', 'exec', x, 'ls', '/tmp').includes('rastro')) && !corre('find', casa.carpeta, '-type', 'f', '!', '-name', '.viva'), 'al terminar, cada carril queda vacío', navegadores.map(x => corre('docker', 'exec', x, 'ls', '/tmp')));
    }

    if (docker) {
        const den = x => corre('docker', 'exec', navegadores[0], 'bash', '-c', x), toca = (h, p) => den(`timeout 4 bash -c '</dev/tcp/${h}/${p}' && echo SI || echo NO`).includes('SI'), puerta = corre('docker', 'network', 'inspect', 'nexa-web', '-f', '{{(index .IPAM.Config 0).Gateway}}'), otra = corre('docker', 'network', 'inspect', 'nexa-adentro-1', '-f', '{{(index .IPAM.Config 0).Gateway}}');
        const srv = nace('node', ['-e', "require('http').createServer((q,s)=>s.end('x')).listen(5555,'0.0.0.0')"]); await espera(700); nota(corre('bash', '-c', '</dev/tcp/127.0.0.1/5555 && echo SI') === 'SI' && ![[puerta || '172.30.77.1', 5555], [otra || '172.30.78.1', 5555], ['172.17.0.1', 5555], ['169.254.169.254', 80], ['172.30.77.1', 22]].some(([h, p]) => toca(h, p)), 'el navegador no alcanza este servidor, ni a Android, ni la red del proveedor'); srv.kill();
        if (process.env.CON_INTERNET) nota(toca('example.com', 443), 'pero sí internet');
        const i = JSON.parse(corre('docker', 'inspect', ...navegadores, ...obreros)); nota(i.every(x => !x.HostConfig.Privileged && x.HostConfig.ReadonlyRootfs && x.HostConfig.CapDrop.includes('ALL') && !Object.keys(x.HostConfig.PortBindings || {}).length && x.Config.User !== '' && !JSON.stringify(x.HostConfig.Binds || []).includes('docker.sock')), 'sin permisos de más, sin puertos abiertos y sin escribir en el disco', i.map(x => [x.Config.User, x.HostConfig.CapDrop]));
        nota(i.slice(0, CARRILES).every(x => !x.HostConfig.Binds) && !JSON.stringify(i).includes(c.clave), 'el navegador no ve la clave ni la carpeta'); nota(corre('stat', '-c', '%a', '/srv/nexa-encargos/clave') === '600', 'la clave solo la lee la casa');
        // Como al prender el servidor: sin reglas de antes, todo tiene que volver solo
        corre('iptables', '-F', 'DOCKER-USER'); for (const a of ['172.30.77.0/24', '172.30.78.0/24']) corre('iptables', '-D', 'INPUT', '-s', a, '-j', 'DROP');
        corre('systemctl', 'restart', 'docker'); let vivo = ''; for (let k = 0; k < 60 && !/^(?:true\s*){4}$/.test(vivo); k++) { await espera(1000); vivo = corre('docker', 'inspect', '-f', '{{.State.Running}}', ...navegadores, ...obreros); } await espera(3000);
        corre('iptables', '-I', 'INPUT', '-s', '172.30.77.0/24', '-d', '203.0.113.1', '-p', 'tcp', '--dport', '80', '-j', 'ACCEPT'); e = await encarga('compárame portátiles tras reiniciar'); nota((await hasta(e.id, fin, 120)).estado === 'listo' && !toca('172.17.0.1', PL) && !toca('172.30.77.1', PL) && /172.16.0.0/.test(corre('iptables', '-S', 'DOCKER-USER')), 'al prender el servidor vuelve sola, con su muro', [vivo, corre('iptables', '-S', 'DOCKER-USER'), corre('systemctl', 'status', 'nexa-muro'), await ver(e.id), casa.registro()]);
        lineas.push('', corre('docker', 'stats', '--no-stream', '--format', '{{.Name}} {{.MemUsage}}', ...obreros, ...navegadores), corre('docker', 'images', '--format', '{{.Repository}} {{.Size}}'));
    }
    await de('jefe', 'DELETE', '/casa/comunes/' + c.id); await espera(docker ? 17000 : 16500); nota(/ya no acepta/.test(casa.registro()), 'al anular su clave, la casa queda afuera');
})().catch(x => { mal++; lineas.push('✗ ' + x.stack); console.error(x); }).finally(() => {
    const r = `CASA TRABAJANDO: ${bien} bien · ${mal} mal`; lineas.push(r); console.log(r); if (process.argv[4] && docker) fs.writeFileSync(path.join(process.argv[4], 'resultado-encargos.txt'), lineas.join('\n') + '\n' + (mal ? '\n' + casa.registro() + '\n' + navegadores.map(x => corre('docker', 'logs', x)).join('\n') : '')); casa.cerrada = true; for (const h of hijos) h.kill('SIGKILL'); fs.rmSync(T, { recursive: true, force: true }); process.exit(mal ? 1 : 0); });
