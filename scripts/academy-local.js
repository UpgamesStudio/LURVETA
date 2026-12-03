#!/usr/bin/env node
/**
 * Lurveta Academy en local, de punta a punta, para probar compras, suscripciones, acceso,
 * progreso y administración ANTES del lanzamiento. No toca producción ni cobra dinero real:
 * todo se paga con UpCoins de prueba en una base de datos local.
 *
 *   npm install            (una vez)
 *   node scripts/academy-local.js            → MongoDB en memoria (se borra al cerrar)
 *   MONGODB_URI=mongodb://127.0.0.1/academy-dev node scripts/academy-local.js   → base local que persiste
 *   PUERTO=10090 GROQ_API_KEY=gsk_… node scripts/academy-local.js            → con NEXUS real
 *
 * Qué hace: arranca el servidor real (index.js) en modo desarrollo, crea cuentas de prueba, sube los
 * archivos de prueba e importa y publica los tres cursos POR LA API DEL PANEL (el mismo camino que
 * usará el equipo), y compra Premium mensual/anual con UpCoins para dos de las cuentas.
 */
'use strict';

const path = require('path');
const { spawn } = require('child_process');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const semilla = require('./academy-semilla');

const REPO = path.join(__dirname, '..');
const CLAVE = 'Academy2026!';
const OWNER = 'admin@academy.local';
const CUENTAS = [
    { usuario: 'admin', email: OWNER, monedas: 0, nota: 'dueño del panel (/admin)' },
    { usuario: 'estudiante', email: 'estudiante@academy.local', monedas: 2000, nota: '2.000 UC: puede comprar cursos' },
    { usuario: 'sinsaldo', email: 'sinsaldo@academy.local', monedas: 100, nota: '100 UC: saldo insuficiente' },
    { usuario: 'semanal', email: 'semanal@academy.local', monedas: 120, nota: 'Premium semanal (no incluye Academy)', plan: 'pase7' },
    { usuario: 'mensual', email: 'mensual@academy.local', monedas: 520, nota: 'Premium mensual (incluye Academy)', plan: 'pase30' },
    { usuario: 'anual', email: 'anual@academy.local', monedas: 3150, nota: 'Premium anual (incluye Academy)', plan: 'pase365' },
];

async function levantar({ puerto = Number(process.env.PUERTO) || 10090, uri = process.env.MONGODB_URI, silencioso = false, replica = false, env: envExtra = {} } = {}) {
    const log = (...a) => { if (!silencioso) console.log(...a); };
    let memoria = null;
    if (!uri) {
        const { MongoMemoryServer, MongoMemoryReplSet } = require('mongodb-memory-server');
        memoria = replica ? await MongoMemoryReplSet.create({ replSet: { count: 1 } }) : await MongoMemoryServer.create();
        uri = memoria.getUri('lurveta-academy');
        log('· MongoDB en memoria (los datos se borran al cerrar)');
    }
    // Cuentas de prueba (directamente en la base: es un entorno local)
    await mongoose.connect(uri);
    const col = mongoose.connection.collection('usuarios');
    const hash = await bcrypt.hash(CLAVE, 10);
    for (const c of CUENTAS) {
        await col.updateOne({ usuario: c.usuario }, { $setOnInsert: { usuario: c.usuario, email: c.email, password: hash, saldo: 0, ucv: 2, sesionVer: 0, emailVerificado: true, isVerificado: true, verificadoNivel: 1, fecha: new Date(), createdAt: new Date(), updatedAt: new Date(), ultimoLogin: new Date(), aceptoTerminos: true }, $set: { monedas: c.monedas } }, { upsert: true });
    }
    await mongoose.disconnect();

    const url = `http://localhost:${puerto}`;
    const env = {
        ...process.env, MONGODB_URI: uri, PORT: String(puerto), NODE_ENV: 'development', LURVETA_PREVIA_LOCAL: '1',
        JWT_SECRET: process.env.JWT_SECRET || 'academy-local-secreto-largo-solo-para-desarrollo-0123456789', OWNER_EMAIL: OWNER,
        APP_URL: url, CORS_ORIGINS: url, ACADEMY_MODO_PRUEBA: '1', HTTPS_PROXY: '', HTTP_PROXY: '', https_proxy: '', http_proxy: '',
        PAYPAL_CLIENT_ID: '', PAYPAL_CLIENT_SECRET: '', MERCADOPAGO_ACCESS_TOKEN: '', ...envExtra,
    };
    const srv = spawn('node', ['index.js'], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let salida = '';
    srv.stdout.on('data', d => { salida += d; if (process.env.ACADEMY_LOG === '1') process.stdout.write(d); });
    srv.stderr.on('data', d => { salida += d; if (process.env.ACADEMY_LOG === '1') process.stderr.write(d); });
    const cerrar = async () => { srv.kill('SIGTERM'); await new Promise(r => setTimeout(r, 400)); if (memoria) await memoria.stop(); };
    for (let i = 0; i < 120; i++) {
        try { const r = await fetch(`${url}/salud`); if (r.ok) break; } catch (_) {}
        if (srv.exitCode != null) { console.error(salida.slice(-3000)); throw new Error('El servidor no arrancó'); }
        await new Promise(r => setTimeout(r, 250));
        if (i === 119) { console.error(salida.slice(-3000)); throw new Error('El servidor tardó demasiado'); }
    }
    log(`· Servidor real en ${url}`);

    const pedir = async (ruta, { method = 'GET', body, token, admin, raw, tipo } = {}) => {
        const h = {};
        if (token) h.Authorization = `Bearer ${token}`;
        if (admin) h['x-admin-token'] = admin;
        if (body !== undefined) h['Content-Type'] = tipo || 'application/json';
        const r = await fetch(url + ruta, { method, headers: h, body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined });
        const d = await r.json().catch(() => ({}));
        return { status: r.status, d };
    };
    const a = await pedir('/admin/auth/login', { method: 'POST', body: { email: OWNER, password: CLAVE } });
    const admin = a.d.adminToken;
    if (!admin) throw new Error('No se pudo entrar al panel: ' + JSON.stringify(a.d));

    // Contenido: archivos → importación → publicación (por la API del panel)
    for (const m of semilla.media()) {
        const r = await pedir(`/admin/academy/cursos/${m.curso}/media?nombre=${encodeURIComponent(m.nombre)}`, { method: 'POST', admin, body: m.datos, raw: true, tipo: m.mime });
        if (r.status === 404) {
            // el curso aún no existe: se crea con la importación y se reintenta
        } else if (r.status !== 200) throw new Error(`media ${m.nombre}: ${JSON.stringify(r.d)}`);
    }
    for (const p of semilla.paquetes()) {
        const sim = await pedir('/admin/academy/importar', { method: 'POST', admin, body: { paquete: p, simular: true } });
        if (!sim.d.success && !(sim.d.errores || []).every(e => /Falta subir el archivo/.test(e.mensaje))) throw new Error(`importar ${p.curso.slug}: ${JSON.stringify(sim.d.errores?.slice(0, 5))}`);
        if (!sim.d.success) {
            // primera vez: crear el curso con un paquete sin módulos, subir archivos y luego importar todo
            await pedir('/admin/academy/importar', { method: 'POST', admin, body: { paquete: { ...p, modulos: [] } } });
            for (const m of semilla.media().filter(x => x.curso === p.curso.slug)) {
                const r = await pedir(`/admin/academy/cursos/${m.curso}/media?nombre=${encodeURIComponent(m.nombre)}`, { method: 'POST', admin, body: m.datos, raw: true, tipo: m.mime });
                if (r.status !== 200) throw new Error(`media ${m.nombre}: ${JSON.stringify(r.d)}`);
            }
        }
        const imp = await pedir('/admin/academy/importar', { method: 'POST', admin, body: { paquete: p } });
        if (!imp.d.success) throw new Error(`importar ${p.curso.slug}: ${JSON.stringify(imp.d.errores?.slice(0, 5))}`);
        const pub = await pedir(`/admin/academy/cursos/${p.curso.slug}/publicar`, { method: 'POST', admin, body: {} });
        if (!pub.d.success) throw new Error(`publicar ${p.curso.slug}: ${JSON.stringify(pub.d)}`);
        log(`· ${p.curso.slug}: ${imp.d.resumen.modulos} módulos, ${imp.d.resumen.sesiones} sesiones → v${pub.d.version}`);
    }

    // Premium comprado por la tienda real (con UpCoins)
    const tokens = {};
    for (const c of CUENTAS) {
        const l = await pedir('/auth/login', { method: 'POST', body: { usuario: c.usuario, password: CLAVE } });
        tokens[c.usuario] = l.d.token;
        if (c.plan) {
            const r = await pedir('/tienda/pagar', { method: 'POST', token: l.d.token, body: { producto: `plan:${c.plan}`, metodo: 'upcoins', clave: `local-${c.usuario}-${c.plan}` } });
            if (!r.d.success && !r.d.repetida) log(`  ! Premium de ${c.usuario}: ${r.d.error}`);
        }
    }
    return { url, admin, tokens, pedir, cerrar, uri, salida: () => salida };
}

module.exports = { levantar, CUENTAS, CLAVE };

if (require.main === module) {
    levantar().then(({ url, cerrar }) => {
        console.log(`\n✓ Lurveta Academy lista (entorno local de pruebas, sin dinero real)\n`);
        console.log(`  Academy  ${url}/public/academy.html`);
        console.log(`  Entrar   ${url}/login.html?volver=./public/academy.html`);
        console.log(`  Panel    ${url}/admin/?api=${url}   → sección «Academy»\n`);
        console.log(`  Cuentas (contraseña para todas: ${CLAVE})`);
        for (const c of CUENTAS) console.log(`   · ${c.usuario.padEnd(11)} ${c.nota}`);
        console.log('\n  Ctrl+C para cerrar.');
        const fin = () => cerrar().then(() => process.exit(0));
        process.on('SIGINT', fin); process.on('SIGTERM', fin);
    }).catch(e => { console.error('✗', e.message); process.exit(1); });
}
