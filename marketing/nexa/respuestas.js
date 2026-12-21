#!/usr/bin/env node
/**
 * Respuestas REALES de Nexa para el video: el cerebro del repo (modulos/nexus) con el modelo real del proveedor,
 * leyendo el catálogo y los cursos públicos de producción (solo GET). No usa ninguna cuenta.
 * Uso: GROQ_API_KEY=… node marketing/nexa/respuestas.js   → marketing/nexa/respuestas.json
 * shortcut: la búsqueda es un filtro por palabras sobre /items (no el buscador de producción); cambiar si el catálogo crece.
 */
'use strict';
const fs = require('fs'), path = require('path');
const API = 'https://api.lurveta.com';
const PREGUNTAS = (process.env.PREGUNTAS || 'Recomiéndame mods|Quiero aprender Python|¿Cómo retiro mis Lurs?|¿Qué es Shield Cloud?').split('|');

const cadena = datos => { const q = { sort: () => q, limit: n => (datos = datos.slice(0, n), q), select: () => q, lean: async () => datos, catch: () => q, then: (ok, ko) => Promise.resolve(datos).then(ok, ko) }; return q; };
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

(async () => {
    const items = (await (await fetch(`${API}/items`)).json()).filter(j => !/upgames/i.test(j.title)).map(j => ({ ...j, status: 'aprobado', tags: j.tags || [] }));
    const academy = await (await fetch(`${API}/academy/catalogo`)).json();
    const orden = [...items].sort((a, b) => (b.descargasEfectivas || 0) - (a.descargasEfectivas || 0));
    const deps = {
        config: { CPM_VALUE: 5, AUTHOR_PERCENTAGE: 0.3, MIN_WITHDRAWAL: 10, MAX_DOWNLOADS_PER_IP_PER_DAY: 2 }, LINKS_PERMITIDOS: ['mediafire.com', 'mega.nz'],
        Juego: { find: f => cadena(orden.filter(j => !f?.category || typeof f.category !== 'string' || j.category === f.category)), findOne: () => cadena(null), aggregate: async () => [], countDocuments: async () => 0 },
        Usuario: { findOne: () => cadena(null) },
        search: { buscar: async ({ q, categoria }) => { const p = norm(q).split(/\s+/).filter(w => w.length > 2); const r = orden.filter(j => (!categoria || j.category === categoria) && (!p.length || p.some(w => norm(`${j.title} ${j.juego} ${j.description} ${j.category}`).includes(w)))); return { items: r, total: r.length }; } },
        recommendations: { getTrending: async () => orden, getPersonalizedFor: async () => orden },
        academy: { catalogo: async () => academy },
        logger: { warn: console.warn, error: console.error },
    };
    const cerebro = require('../../modulos/nexus/cerebro'), H = require('../../modulos/nexus/herramientas'), crear = H.crear;
    const F = path.join(__dirname, 'respuestas.json');
    const salida = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')).filter(r => !PREGUNTAS.includes(r.pregunta)) : [];   // se conservan las demás
    for (const q of PREGUNTAS) {
        const usadas = [];
        H.crear = (dp, ctx) => { const c = crear(dp, ctx); for (const k of Object.keys(c.ejecutores)) { const f = c.ejecutores[k]; c.ejecutores[k] = async a => { usadas.push(k); return f(a); }; } return c; };
        const r = await cerebro.responder({ mensaje: q, historial: [], usuario: null, contexto: { pestana: 'main' }, gustos: null, premium: false }, deps);
        H.crear = crear;
        if (r.limitada) throw new Error(`«${q}» cayó al respaldo (${r.fuente}): no es una respuesta del modelo`);
        salida.push({ pregunta: q, texto: r.texto, items: r.items, acciones: r.acciones, herramientas: [...new Set(usadas)], fuente: r.fuente });
        console.log(`\n── ${q}  [${salida.at(-1).herramientas}] ${r.fuente}\n${r.texto}\n${r.items.map(i => `  · ${i.titulo} (${i.categoria})`).join('\n')}\n  → ${r.acciones.map(a => a.etiqueta || a.valor).join(' | ')}`);
        await new Promise(s => setTimeout(s, 2500));
    }
    fs.writeFileSync(F, JSON.stringify(salida, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
