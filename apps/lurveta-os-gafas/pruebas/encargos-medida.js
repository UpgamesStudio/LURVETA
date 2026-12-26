/**
 * Cuánto gasta un carril: memoria y procesador, leyendo webs de verdad. No es una prueba que pase o falle: deja números para saber
 * cuántas personas caben en una máquina. Uso (con sudo, en una máquina de usar y botar): node encargos-medida.js <repo de Lurveta> <salida> [1,2,4]
 * El modelo es simulado y tarda 3 segundos por respuesta.
 */
'use strict';
const { spawn, execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const [, , repo, salida, que = '1,2,4'] = process.argv, PL = 3900, B = `http://127.0.0.1:${PL}`, S = path.join(__dirname, '..', 'servidor', 'encargos.sh');
const espera = ms => new Promise(r => setTimeout(r, ms)), corre = (...x) => { try { return execFileSync(x[0], x.slice(1), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { return ''; } };
const de = async (u, m, r, b) => (await fetch(B + r, { method: m, headers: { 'x-yo': u, 'Content-Type': 'application/json' }, body: b && JSON.stringify(b) })).json();
const lee = f => { try { return fs.readFileSync(f, 'utf8'); } catch (_) { return ''; } }, MB = 1048576;
const lineas = [], di = s => { lineas.push(s); console.log(s); };
(async () => {
    corre('ip', 'addr', 'add', '203.0.113.1/32', 'dev', 'lo'); const L = spawn('node', [path.join(__dirname, 'encargos-lurveta.js'), repo, PL, 3981], { stdio: ['ignore', 'pipe', 'inherit'] }); let t = ''; L.stdout.on('data', d => { t += d; }); while (!/listo/.test(t)) await espera(300);
    const { casa } = await de('jefe', 'POST', '/casa/comunes', { carriles: 32 }); await fetch(B + '/prueba?lento=3000');
    const os = require('node:os'); di(`Máquina: ${os.cpus().length} × ${os.cpus()[0].model}, ${Math.round(os.totalmem() / MB / 1024)} GB`); let p = 0;
    for (const N of que.split(',').map(Number)) {
        await new Promise(ok => { const h = spawn('bash', [S, 'instalar', 'http://lurveta:' + PL, String(N)], { stdio: ['pipe', 'inherit', 'inherit'], env: { ...process.env, EXTRA_ENCARGOS: '--add-host lurveta:203.0.113.1' } }); h.stdin.end(casa.clave + '\n'); h.on('close', ok); });
        const libre = os.freemem(), l = []; for (let k = 0; k < N; k++) l.push({ u: 'p' + p, e: (await de('p' + p++, 'POST', '/casa/encargos', { orden: `recorre las webs de medir ${N} ${k}`, pedido: `medida-${N}-${k}-x` })).encargo });
        const nombres = Array.from({ length: N }, (_, k) => [`nexa-navegador-${k + 1}`, `nexa-encargos-${k + 1}`]).flat(), pico = {}, cpu = {}, antes = {}; const T = Date.now(); let juntos = 0, media = 0, n = 0;
        for (;;) {
            let suma = 0; for (const x of nombres) { const id = corre('docker', 'inspect', '-f', '{{.Id}}', x), g = `/sys/fs/cgroup/system.slice/docker-${id}.scope/`, m = lee(g + 'memory.stat'), v = ['anon', 'shmem', 'kernel'].reduce((a, k) => a + +(m.match(new RegExp(`^${k} (\\d+)`, 'm'))?.[1] || 0), 0) / MB, c = +(lee(g + 'cpu.stat').match(/usage_usec (\d+)/)?.[1] || 0) / 1e6; suma += v; pico[x] = Math.max(pico[x] || 0, v); cpu[x] = (cpu[x] || 0) + (c >= (antes[x] || 0) ? c - (antes[x] || 0) : c); antes[x] = c; }
            juntos = Math.max(juntos, suma); media += suma; n++; const e = await Promise.all(l.map(x => de(x.u, 'GET', '/casa/encargos/' + x.e.id))); if (e.every(x => ['listo', 'fallo', 'pausa'].includes(x.encargo.estado)) || Date.now() - T > 240_000) { l.fin = e.map(x => x.encargo); break; } await espera(700);
        }
        const nav = nombres.filter(x => x.includes('navegador')), prom = a => a.reduce((x, y) => x + y, 0) / a.length;
        di(`\n${N} a la vez: ${((Date.now() - T) / 1000).toFixed(0)} s, ${l.fin.map(x => x.estado).join(' ')}`); di(`  páginas que abrieron: ${l.fin.map(x => x.resultado?.texto).join(' · ')}`);
        di(`  navegador, pico: ${nav.map(x => pico[x].toFixed(0)).join(', ')} MB · quien lo maneja: ${nombres.filter(x => x.includes('encargos')).map(x => pico[x].toFixed(0)).join(', ')} MB`); di(`  todos juntos: pico ${juntos.toFixed(0)} MB, promedio ${(media / n).toFixed(0)} MB`); di(`  procesador por encargo: ${prom(nav.map((x, k) => cpu[x] + cpu[`nexa-encargos-${k + 1}`])).toFixed(1)} s de un núcleo`);
    }
    fs.mkdirSync(salida, { recursive: true }); fs.writeFileSync(path.join(salida, 'medida-encargos.txt'), lineas.join('\n') + '\n'); L.kill('SIGKILL'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
