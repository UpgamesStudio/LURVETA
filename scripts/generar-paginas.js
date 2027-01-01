#!/usr/bin/env node
/**
 * Escribe public/p/<slug>-<id>.html para cada publicación aprobada (ver modulos/seo.js)
 * y public/j/<slug>.html para cada juego o tema con varias publicaciones.
 * Lo corre cada hora .github/workflows/sitemap.yml (y el backend al publicar). Borra las páginas de publicaciones
 * que ya no están (eliminadas o rechazadas) para no dejar páginas huérfanas indexadas.
 *
 *   node scripts/generar-paginas.js [archivo.json | URL]
 */
'use strict';
const fs = require('fs'), path = require('path');
const Seo = require('../modulos/seo');

(async () => {
    const fuente = process.argv[2] || 'https://api.lurveta.com/seo/paginas.json';
    async function cargar(f) {
        if (!/^https?:/.test(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
        const r = await fetch(f, { signal: AbortSignal.timeout(60000) });
        if (!r.ok) throw new Error(`SEO HTTP ${r.status}: ${f}`);
        return r.json();
    }
    const data = await cargar(fuente);
    if (!data?.success || !Array.isArray(data.items)) throw new Error('Respuesta inválida del backend');
    const dir = process.env.SEO_DIR || path.join(__dirname, '..', 'public', 'p');   // SEO_DIR: carpeta de pruebas
    fs.mkdirSync(dir, { recursive: true });
    const quedan = new Set();
    const validos = data.items.filter(it => /^[a-f\d]{24}$/i.test(it.id) && it.title);
    if (validos.length !== data.items.length || new Set(validos.map(it => it.id)).size !== validos.length) throw new Error('SEO: publicaciones inválidas o duplicadas; se conserva la versión anterior');
    const anteriores = fs.readdirSync(dir).filter(f => /\.html$/.test(f));
    if (!validos.length && anteriores.length && process.env.SEO_ALLOW_EMPTY !== '1') throw new Error('SEO: respuesta vacía inesperada; se conserva la versión anterior');
    const grupos = Seo.grupos(validos);
    // Cada publicación enlaza a su juego (o, si no tiene, a su primer tema)
    const grupoDe = new Map();
    for (const g of [...grupos.filter(g => g.juego), ...grupos.filter(g => !g.juego)]) for (const it of g.items) if (!grupoDe.has(it.id)) grupoDe.set(it.id, g);
    // Perfiles de creadores (también para enlazar cada ficha a la página estática de su creador)
    const fuenteP = process.argv[3] || fuente.replace(/paginas\.json$/, 'perfiles.json');
    let dp = null;
    try { dp = await cargar(fuenteP); } catch (e) { console.warn('Perfiles: ' + e.message); }
    const conPerfil = new Set(dp?.success && Array.isArray(dp.perfiles) ? dp.perfiles.map(p => p.usuario).filter(Seo.usuarioValido) : []);
    const porId = new Map(validos.map(it => [it.id, it]));
    // Relacionadas: primero las de su juego o tema, luego las del mismo creador, luego las de su categoría (más descargadas primero)
    const orden = (a, b) => (b.descargas || 0) - (a.descargas || 0) || String(b.fecha).localeCompare(String(a.fecha)) || a.id.localeCompare(b.id);
    const porDescargas = [...validos].sort(orden);
    const relacionados = it => {
        const vistos = new Set([it.id]), out = [];
        const g = grupoDe.get(it.id);
        for (const lista of [g ? g.items : [], porDescargas.filter(x => x.usuario === it.usuario), porDescargas.filter(x => x.category === it.category)])
            for (const x of lista) { if (out.length >= 6) return out; if (!vistos.has(x.id)) { vistos.add(x.id); out.push(x); } }
        return out;
    };
    for (const it of validos) {
        const f = Seo.archivo(it); quedan.add(f);
        const html = Seo.pagina(it, grupoDe.get(it.id), { relacionados: relacionados(it), perfil: conPerfil.has(it.usuario) }), ruta = path.join(dir, f);
        if (!fs.existsSync(ruta) || fs.readFileSync(ruta, 'utf8') !== html) fs.writeFileSync(ruta, html);
        // Copia con nombre fijo (<id>.html): es el enlace que se comparte. No depende del título, así que
        // sigue funcionando aunque el autor lo cambie (antes el enlace compartido daba 404). Su canónica es la de arriba.
        // Quien abre el enlace compartido va DIRECTO a la publicación dentro de Lurveta. WhatsApp, Telegram y
        // Google puede ejecutar scripts: las fichas canónicas no redirigen; los alias compartidos conservan el flujo de la app.
        // Directo a la portada (la biblioteca): sin pasar por el puente /public/biblioteca.html
        const directo = html.replace('</title>', `</title>\n<script>location.replace(${JSON.stringify(`${Seo.INICIO}?id=${it.id}`)})</script>`);
        const fijo = `${it.id}.html`, rutaFija = path.join(dir, fijo); quedan.add(fijo);
        if (!fs.existsSync(rutaFija) || fs.readFileSync(rutaFija, 'utf8') !== directo) fs.writeFileSync(rutaFija, directo);
    }
    let borradas = 0, historicas = 0;
    for (const f of anteriores) {
        if (quedan.has(f)) continue;
        const id = f.match(/-([a-f\d]{24})\.html$/i)?.[1];
        const it = porId.get(id);
        if (it) {
            const destino = Seo.urlPagina(it); // URL canónica vigente; el slug se genera con caracteres seguros.
            const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Publicación en Lurveta</title><link rel="canonical" href="${destino}"><meta http-equiv="refresh" content="0;url=${destino}"></head><body><a href="${destino}">Ver publicación en Lurveta</a></body></html>\n`;
            const ruta = path.join(dir, f);
            if (fs.readFileSync(ruta, 'utf8') !== html) fs.writeFileSync(ruta, html);
            historicas++;
        } else { fs.unlinkSync(path.join(dir, f)); borradas++; }
    }
    console.log(`Páginas: ${validos.length} · históricas: ${historicas} · borradas: ${borradas}`);

    // Juegos y temas → public/j/<slug>.html
    const dirJ = process.env.SEO_DIR_J || path.join(dir, '..', 'j');
    fs.mkdirSync(dirJ, { recursive: true });
    const quedanJ = new Set();
    for (const g of grupos) {
        const f = `${g.slug}.html`; quedanJ.add(f);
        const html = Seo.paginaGrupo(g, grupos), ruta = path.join(dirJ, f);
        if (!fs.existsSync(ruta) || fs.readFileSync(ruta, 'utf8') !== html) fs.writeFileSync(ruta, html);
    }
    let bj = 0;
    for (const f of fs.readdirSync(dirJ)) if (f.endsWith('.html') && !quedanJ.has(f)) { fs.unlinkSync(path.join(dirJ, f)); bj++; }
    console.log(`Juegos y temas: ${quedanJ.size} · borradas: ${bj}`);

    // Perfiles de creadores → public/u/<usuario>.html (datos ya descargados arriba)
    if (dp?.success && Array.isArray(dp.perfiles)) {
        const dirU = process.env.SEO_DIR_U || path.join(dir, '..', 'u');
        fs.mkdirSync(dirU, { recursive: true });
        const quedanU = new Set();
        for (const p of dp.perfiles) {
            if (!Seo.usuarioValido(p.usuario)) continue;
            const f = `${p.usuario}.html`; quedanU.add(f);
            const html = Seo.paginaPerfil(p), ruta = path.join(dirU, f);
            if (!fs.existsSync(ruta) || fs.readFileSync(ruta, 'utf8') !== html) fs.writeFileSync(ruta, html);
        }
        let bu = 0;
        for (const f of fs.readdirSync(dirU)) if (f.endsWith('.html') && !quedanU.has(f)) { fs.unlinkSync(path.join(dirU, f)); bu++; }
        console.log(`Perfiles: ${quedanU.size} · borrados: ${bu}`);
    }

    // Sitemap descargado del backend: sin la dirección vieja de la portada y con la raíz primero
    // (por si el backend desplegado aún es el anterior: así el proceso automático no la vuelve a meter)
    const sm = process.env.SEO_SITEMAP || path.join(__dirname, '..', 'public', 'sitemap.xml');
    if (fs.existsSync(sm)) {
        const antes = fs.readFileSync(sm, 'utf8'), despues = Seo.limpiarSitemap(antes, Object.fromEntries(['', 'nexa/', 'lurveta-new/'].map(r => {
            const f = path.join(__dirname, '..', r, 'index.html');
            return [Seo.INICIO + r, fs.existsSync(f) ? Seo.fechaPagina(fs.readFileSync(f, 'utf8')) : ''];
        })));
        if (despues !== antes) { fs.writeFileSync(sm, despues); console.log('Sitemap: limpiado (portada en la raíz)'); }
    }

    // Portada: enlaces rastreables a temas, publicaciones recientes y creadores
    const portada = process.env.SEO_PORTADA || path.join(__dirname, '..', 'index.html');
    if (fs.existsSync(portada)) {
        const antes = fs.readFileSync(portada, 'utf8');
        const despues = Seo.ponerEnlacesPortada(antes, Seo.enlacesPortada({ grupos, items: validos, perfiles: dp?.success ? dp.perfiles : [] }));
        if (despues !== antes) { fs.writeFileSync(portada, despues); console.log('Portada: enlaces actualizados'); }
    }
})().catch(e => { console.error(e.message); process.exit(1); });
