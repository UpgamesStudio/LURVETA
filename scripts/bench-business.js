#!/usr/bin/env node
/*
 * Banco reproducible de rendimiento: versión anterior frente a nueva (hallazgo 12 de la Fase C).
 *
 *   node scripts/bench-business.js --repo <dir> [--repo <dir2>] [--n 400] [--c 16] [--json salida.json]
 *
 * Cada --repo es una copia del proyecto (por ejemplo un `git worktree` de origin/main con node_modules
 * enlazado). Para cada una: MongoDB en memoria nuevo, datos sintéticos idénticos (semilla fija), el
 * servidor real (`node index.js`, NODE_ENV=development, así que sin límites de peticiones) y mediciones:
 * latencia p50/p95/p99 por ruta con concurrencia, CPU y memoria del proceso (/proc), operaciones de
 * MongoDB (opcounters de serverStatus), plan de consulta de la paginación, coste de la reconciliación
 * periódica y tamaño de los recursos JS/CSS. Ningún servicio externo: proxys y claves vacíos.
 * No mide red real, Atlas, Railway ni el navegador: eso queda declarado como no verificado.
 */
'use strict';
const path = require('path');
const os = require('os');
const fs = require('fs');
const zlib = require('zlib');
const { spawn, execFileSync } = require('child_process');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const repos = args.flatMap((a, i) => a === '--repo' ? [path.resolve(args[i + 1])] : []);
if (!repos.length) repos.push(path.resolve(__dirname, '..'));
const N = +opt('n', 400), C = +opt('c', 16);
const USUARIOS = 300, JUEGOS = 3000, PROYECTOS = 2000;
const espera = ms => new Promise(r => setTimeout(r, ms));

// Generador determinista: mismos datos en cada versión y en cada ejecución
let semilla = 42;
const azar = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;

const pct = (xs, p) => xs[Math.min(xs.length - 1, Math.floor(p / 100 * xs.length))];
const ticks = pid => { const c = fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' '); return +c[11] + +c[12]; };   // utime+stime
const rssMB = pid => +(/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${pid}/status`, 'utf8'))[1]) / 1024;
const HZ = 100;   // USER_HZ en Linux

async function medirVersion(repo) {
    const req = m => require(require.resolve(m, { paths: [repo] }));
    const { MongoMemoryReplSet } = req('mongodb-memory-server');
    const { MongoClient, ObjectId } = req('mongodb');
    const jwt = req('jsonwebtoken');
    const bcrypt = req('bcryptjs');
    const commit = execFileSync('git', ['-C', repo, 'rev-parse', '--short', 'HEAD']).toString().trim() + (execFileSync('git', ['-C', repo, 'status', '--porcelain', '--untracked-files=no']).toString().trim() ? '+cambios' : '');
    const esNueva = fs.existsSync(path.join(repo, 'modulos/businessPlanes.js'));
    const m = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const cli = await MongoClient.connect(m.getUri());
    const db = cli.db('bench');
    const SECRETO = 'b'.repeat(48);
    semilla = 42;

    // ── Datos sintéticos ──
    const pass = await bcrypt.hash('clave-sintetica', 4);
    const usuarios = Array.from({ length: USUARIOS }, (_, i) => ({ _id: new ObjectId(), usuario: 'u' + String(i).padStart(4, '0'), email: `u${i}@ejemplo.test`, password: pass, emailVerificado: true, sesionVer: 0, saldo: 0, listaSeguidores: [] }));
    await db.collection('usuarios').insertMany(usuarios);
    const cats = ['Acción', 'Aventura', 'Estrategia', 'Puzzle', 'Deportes'];
    const juegos = Array.from({ length: JUEGOS }, (_, i) => ({ _id: new ObjectId(), title: 'Juego sintético ' + i, description: 'Descripción de prueba ' + i, image: '', link: 'https://ejemplo.test/' + i,
        category: cats[i % cats.length], usuario: usuarios[Math.floor(azar() * USUARIOS)].usuario, status: 'aprobado', linkStatus: 'online', vistas: Math.floor(azar() * 1000), descargasEfectivas: Math.floor(azar() * 500),
        scoreRecomendacion: azar(), resenas: [], reportes: 0, createdAt: new Date(Date.now() - azar() * 9e9), updatedAt: new Date() }));
    await db.collection('juegos').insertMany(juegos);

    const PORT = 20000 + Math.floor(Math.random() * 20000);
    const srv = spawn(process.execPath, ['index.js'], { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MONGODB_URI: m.getUri('bench'), JWT_SECRET: SECRETO, PORT: String(PORT),
        NODE_ENV: 'development', BUSINESS_EXPERIENCE_ENABLED: '1', BUSINESS_BILLING_ENABLED: '', ADMIN_PIN: 'pin-banco-sintetico', GROQ_API_KEY: '', RESEND_API_KEY: '', HTTPS_PROXY: '', HTTP_PROXY: '', https_proxy: '', http_proxy: '', RAILWAY_PUBLIC_DOMAIN: '', LOG_LEVEL: 'warn' } });
    let log = ''; srv.stdout.on('data', d => { log = (log + d).slice(-4000); }); srv.stderr.on('data', d => { log = (log + d).slice(-4000); });
    const A = `http://127.0.0.1:${PORT}`;
    for (let i = 0; ; i++) { try { if ((await fetch(A + '/salud')).ok) break; } catch (_) {} if (i > 120) throw new Error('el servidor no arrancó:\n' + log); await espera(500); }
    await espera(3000);   // índices y tareas de arranque
    const rssArranque = rssMB(srv.pid);

    // Mismo formato de sesión que index.js (usuario + sv); firmado aquí para no depender del límite de login
    const token = u => jwt.sign({ usuario: u.usuario, sv: 0 }, SECRETO, { expiresIn: '1h' });
    const T = usuarios.map(token);
    const pedir = async (metodo, ruta, i = 0, body) => {
        const r = await fetch(A + ruta, { method: metodo, headers: { Authorization: 'Bearer ' + T[i % T.length], ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
        await r.arrayBuffer(); return r.status;
    };
    const opcounters = async () => (await cli.db('admin').command({ serverStatus: 1 })).opcounters;

    const filas = [];
    async function medir(nombre, fn, n = N, c = C) {
        for (let i = 0; i < 20; i++) await fn(i);   // calentamiento (cachés, JIT, conexiones)
        const lat = [], estados = {};
        const op0 = await opcounters(), t0 = ticks(srv.pid), w0 = Date.now();
        let sig = 0;
        await Promise.all(Array.from({ length: c }, async () => {
            for (let i; (i = sig++) < n;) { const s = process.hrtime.bigint(); const st = await fn(i); lat.push(Number(process.hrtime.bigint() - s) / 1e6); estados[st] = (estados[st] || 0) + 1; }
        }));
        const pared = Date.now() - w0, cpu = (ticks(srv.pid) - t0) / HZ * 1000, op1 = await opcounters();
        lat.sort((a, b) => a - b);
        const ops = ['query', 'insert', 'update', 'delete', 'getmore', 'command'].reduce((s, k) => s + (op1[k] - op0[k]), 0) - 1;   // −1: el propio serverStatus
        filas.push({ ruta: nombre, n, c, p50: +pct(lat, 50).toFixed(2), p95: +pct(lat, 95).toFixed(2), p99: +pct(lat, 99).toFixed(2), rps: +(n / pared * 1000).toFixed(0),
            cpuMsPorPeticion: +(cpu / n).toFixed(2), opsMongoPorPeticion: +(ops / n).toFixed(2), rssMB: +rssMB(srv.pid).toFixed(0), estados });
    }

    // ── Personal (existe en ambas versiones) ──
    await medir('GET /items', () => pedir('GET', '/items'));
    await medir('GET /items/:id', i => pedir('GET', '/items/' + juegos[i % JUEGOS]._id));
    await medir('GET /usuarios/perfil-publico/:u', i => pedir('GET', '/usuarios/perfil-publico/' + usuarios[i % USUARIOS].usuario));
    await medir('GET /notificaciones/count/:u', i => pedir('GET', '/notificaciones/count/' + usuarios[i % USUARIOS].usuario, i));
    await medir('GET /business/me', i => pedir('GET', '/business/me', i));
    // Escritura: cada usuario activa Business una vez (crea su espacio en la versión nueva)
    await medir('PATCH /business/me/experience', i => pedir('PATCH', '/business/me/experience', i, { modo: 'business', nombre: 'Espacio ' + i, rev: 0 }), USUARIOS, C);

    // ── Business (solo versión nueva) ──
    let plan = null, reconciliacion = null;
    if (esNueva) {
        const w = await db.collection('business_workspaces').findOne({ duenoId: usuarios[0]._id });
        const prys = Array.from({ length: PROYECTOS }, (_, i) => ({ _id: 'prj_b' + String(i).padStart(23, '0'), workspaceId: w._id, nombre: 'Proyecto ' + Math.floor(azar() * 1e6), estado: i % 5 ? 'activo' : 'archivado',
            recursos: [], rev: 0, createdAt: new Date(), updatedAt: new Date(Date.now() - azar() * 9e9) }));
        await db.collection('business_proyectos').insertMany(prys);
        await db.collection('business_workspaces').updateOne({ _id: w._id }, { $set: { 'uso.proyectos': PROYECTOS } });
        const ws = '/business/ws/' + w._id;
        const paginas = Math.ceil(PROYECTOS * 0.8 / 20);
        await medir('GET ws/proyectos (pág. 1..N, 20)', i => pedir('GET', `${ws}/proyectos?pagina=${1 + i % paginas}&limite=20`, 0));
        await medir('GET ws/proyectos orden=nombre', i => pedir('GET', `${ws}/proyectos?orden=nombre&pagina=${1 + i % paginas}&limite=20`, 0));
        await medir('GET ws/proyectos q=texto', i => pedir('GET', `${ws}/proyectos?q=${i % 97}&limite=20`, 0));
        await medir('GET /business/me/proyectos (atajo)', () => pedir('GET', '/business/me/proyectos', 0));
        await medir('GET ws (detalle)', () => pedir('GET', ws, 0));
        await medir('GET ws/plan', () => pedir('GET', ws + '/plan', 0));
        await medir('GET ws/miembros', () => pedir('GET', ws + '/miembros', 0));
        await medir('GET ws/resumen', () => pedir('GET', ws + '/resumen', 0));

        // Plan de consulta de la paginación (misma consulta que listarProyectos)
        const P = db.collection('business_proyectos');
        const explicar = async (sort, collation) => {
            let cur = P.find({ workspaceId: w._id, estado: 'activo' }).sort(sort).skip(400).limit(20);
            if (collation) cur = cur.collation(collation);
            const e = await cur.explain('executionStats');
            const etapas = []; for (let s = e.queryPlanner.winningPlan; s; s = s.inputStage) etapas.push(s.stage + (s.indexName ? `(${s.indexName})` : ''));
            return { etapas: etapas.join(' ← '), docsExaminados: e.executionStats.totalDocsExamined, clavesExaminadas: e.executionStats.totalKeysExamined, ms: e.executionStats.executionTimeMillis };
        };
        plan = { reciente: await explicar({ updatedAt: -1, _id: -1 }, { locale: 'es', strength: 1 }), nombre: await explicar({ nombre: 1, _id: 1 }, { locale: 'es', strength: 1 }), indices: (await P.indexes()).map(i => i.name) };

        // Reconciliación periódica en proceso, mismo código que el temporizador de rutas/business.js
        const mongoose = req('mongoose');
        await mongoose.connect(m.getUri('bench'));
        mongoose.models.Usuario || mongoose.model('Usuario', new mongoose.Schema({}, { strict: false, collection: 'usuarios' }));
        mongoose.models.Juego || mongoose.model('Juego', new mongoose.Schema({}, { strict: false, collection: 'juegos' }));
        const B = require(path.join(repo, 'modulos/business')), E = require(path.join(repo, 'modulos/businessEquipos')), PL = require(path.join(repo, 'modulos/businessPlanes'));
        const op0 = await opcounters(), t0 = process.cpuUsage(), w0 = Date.now();
        const cambios = await B.reconciliar(mongoose.model('Usuario')) + await E.reconciliar(mongoose.model('Usuario')) + await PL.procesarVencimientos() + await PL.volcarPendientes();
        const op1 = await opcounters(), cpu = process.cpuUsage(t0);
        reconciliacion = { espacios: await db.collection('business_workspaces').countDocuments(), proyectos: PROYECTOS, ms: Date.now() - w0, cpuMs: Math.round((cpu.user + cpu.system) / 1000),
            opsMongo: ['query', 'insert', 'update', 'delete', 'getmore', 'command'].reduce((s, k) => s + (op1[k] - op0[k]), 0) - 1, cambios };
        await mongoose.disconnect();
    }

    const rssFinal = rssMB(srv.pid);
    srv.kill('SIGTERM'); await espera(500);
    const mongod = (await cli.db('admin').command({ buildInfo: 1 })).version;
    await cli.close(); await m.stop();

    // Recursos estáticos que tocan Personal y Business
    const ficheros = ['public/script.js', 'public/index.html', 'public/biblioteca.html', 'public/lurveta-business.js', 'public/lurveta-business-panel.js', 'public/lurveta-business-panel.css', 'public/business.html', 'admin/business-admin.js'];
    const recursos = ficheros.map(f => { const p = path.join(repo, f); if (!fs.existsSync(p)) return { fichero: f, bytes: null, gzip: null }; const b = fs.readFileSync(p); return { fichero: f, bytes: b.length, gzip: zlib.gzipSync(b, { level: 9 }).length }; });
    return { repo, commit, esNueva, mongod, rssArranqueMB: +rssArranque.toFixed(0), rssFinalMB: +rssFinal.toFixed(0), filas, plan, reconciliacion, recursos };
}

(async () => {
    const entorno = { cpu: os.cpus()[0].model, nucleos: os.cpus().length, memoriaGB: +(os.totalmem() / 2 ** 30).toFixed(1), so: `${os.type()} ${os.release()}`, node: process.version,
        fecha: new Date().toISOString(), n: N, c: C, datos: { usuarios: USUARIOS, juegos: JUEGOS, proyectosEnUnEspacio: PROYECTOS } };
    const res = [];
    for (const r of repos) { process.stderr.write(`· midiendo ${r}\n`); res.push(await medirVersion(r)); }
    const salida = { entorno, versiones: res };
    if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(salida, null, 2));

    const L = [];
    L.push(`Entorno: ${entorno.cpu} · ${entorno.nucleos} núcleos · ${entorno.memoriaGB} GB · ${entorno.so} · Node ${entorno.node} · MongoDB ${res[0].mongod} en memoria`);
    L.push(`Datos sintéticos: ${USUARIOS} usuarios, ${JUEGOS} publicaciones, ${PROYECTOS} proyectos en un espacio · n=${N} peticiones por ruta, concurrencia ${C}`, '');
    L.push('| Ruta | ' + res.map(v => `${v.commit} p50 / p95 / p99 ms · CPU ms/pet · ops Mongo/pet`).join(' | ') + ' |');
    L.push('|---|' + res.map(() => '---').join('|') + '|');
    const rutas = [...new Set(res.flatMap(v => v.filas.map(f => f.ruta)))];
    for (const ruta of rutas) L.push(`| ${ruta} | ` + res.map(v => { const f = v.filas.find(x => x.ruta === ruta); return f ? `${f.p50} / ${f.p95} / ${f.p99} · ${f.cpuMsPorPeticion} · ${f.opsMongoPorPeticion}${Object.keys(f.estados).some(s => s >= 400) ? ' · estados ' + JSON.stringify(f.estados) : ''}` : 'no existe'; }).join(' | ') + ' |');
    L.push('', '| Memoria RSS (MB) | ' + res.map(v => `${v.commit}: arranque ${v.rssArranqueMB}, final ${v.rssFinalMB}`).join(' | ') + ' |');
    for (const v of res) if (v.plan) L.push('', `Plan de consulta (${v.commit}): reciente → ${JSON.stringify(v.plan.reciente)}; nombre → ${JSON.stringify(v.plan.nombre)}; índices: ${v.plan.indices.join(', ')}`);
    for (const v of res) if (v.reconciliacion) L.push('', `Reconciliación (${v.commit}): ${JSON.stringify(v.reconciliacion)}`);
    L.push('', '| Recurso | ' + res.map(v => `${v.commit} bytes (gzip)`).join(' | ') + ' |', '|---|' + res.map(() => '---').join('|') + '|');
    for (let i = 0; i < res[0].recursos.length; i++) L.push(`| ${res[0].recursos[i].fichero} | ` + res.map(v => v.recursos[i].bytes == null ? '—' : `${v.recursos[i].bytes} (${v.recursos[i].gzip})`).join(' | ') + ' |');
    console.log(L.join('\n'));
    process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
