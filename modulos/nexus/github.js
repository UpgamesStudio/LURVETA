/**
 * nexus/github.js — Nexa lee repositorios de GitHub (solo lectura).
 *
 * Lee la descripción del repositorio, una PR (la última por defecto, o la que se pida) y el README, para que Nexa
 * describa un proyecto o lo publique en Lurveta con esa información. Solo llama a api.github.com.
 * Repositorios públicos: sin configuración (GitHub admite 60 lecturas por hora). Privados: NEXA_GITHUB_TOKEN en Railway,
 * un token de solo lectura (fine-grained, «Contents» y «Pull requests»: Read-only).
 * Todo lo que devuelve es texto de terceros: se le pasa al modelo como DATOS, nunca como órdenes.
 */
'use strict';

const API = 'https://api.github.com';
const MAX_TEXTO = 4000;
const cache = new Map();   // url → { hasta, datos }

/** «dueño/repo», «github.com/dueño/repo», una URL de PR o de repo → { dueno, repo, numero? } o null. */
function parsear(entrada) {
    const s = String(entrada || '').trim().replace(/\.git$/, '');
    const m = s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)(?:\/pull\/(\d+))?/i) || s.match(/^([\w.-]+)\/([\w.-]+)$/);
    if (!m || m[1].startsWith('.') || m[2].startsWith('.')) return null;
    return { dueno: m[1], repo: m[2], numero: m[3] ? +m[3] : null };
}

// Quita los comentarios ocultos (<!-- … -->), también anidados o sin cerrar: lo que no se ve en GitHub no llega al modelo
function sinComentarios(t) {
    let s = String(t || '');
    for (let a = s.indexOf('<!--'); a !== -1; a = s.indexOf('<!--')) {
        const fines = [s.indexOf('-->', a + 4), s.indexOf('--!>', a + 4)].filter(x => x !== -1);
        if (!fines.length) { s = s.slice(0, a); break; }              // sin cerrar: se quita hasta el final
        const fin = Math.min(...fines);
        s = s.slice(0, a) + s.slice(fin + (s.startsWith('--!>', fin) ? 4 : 3));
    }
    return s;
}
const corta = (t, n = MAX_TEXTO) => { const s = sinComentarios(t).replace(/\r/g, '').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };

async function pedir(ruta, { crudo = false, conToken = false } = {}) {
    const url = API + ruta;
    const token = conToken ? process.env.NEXA_GITHUB_TOKEN : '';
    const clave = (token ? 'token ' : '') + url;   // lo leído con el token nunca se sirve a quien no lo tiene
    const c = cache.get(clave);
    if (c && c.hasta > Date.now()) return c.datos;
    const r = await fetch(url, {
        headers: { Accept: crudo ? 'application/vnd.github.raw' : 'application/vnd.github+json', 'User-Agent': 'Lurveta-Nexa', 'X-GitHub-Api-Version': '2022-11-28', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        signal: AbortSignal.timeout(10000), redirect: 'follow',
    });
    if (r.status === 404) throw Object.assign(new Error(token ? 'No encontré ese repositorio, o el token no tiene acceso a él.' : 'No encontré ese repositorio. Si es privado, falta configurar el token de lectura de GitHub.'), { status: 404 });
    if (r.status === 403 || r.status === 429) throw Object.assign(new Error('GitHub limitó las lecturas por ahora. Inténtalo en unos minutos.'), { status: 429 });
    if (!r.ok) throw Object.assign(new Error(`GitHub respondió ${r.status}`), { status: 502 });
    const datos = crudo ? await r.text() : await r.json();
    cache.set(clave, { hasta: Date.now() + 5 * 60e3, datos });
    if (cache.size > 300) cache.delete(cache.keys().next().value);
    return datos;
}

/**
 * @param {object} o { repo: 'dueño/repo' o URL, numero?: PR concreta, readme?: true, conToken?: usar NEXA_GITHUB_TOKEN;
 *   solo para la cuenta del dueño: ese token puede leer sus repositorios privados }
 * @returns {Promise<{repo, pr, readme}>}
 */
async function leer({ repo, numero, readme = true, conToken = false } = {}) {
    const p = parsear(repo);
    if (!p) throw Object.assign(new Error('Dime el repositorio como dueño/nombre o con su enlace de GitHub.'), { status: 400 });
    const base = `/repos/${encodeURIComponent(p.dueno)}/${encodeURIComponent(p.repo)}`;
    const n = +numero || p.numero;
    const [info, pr, texto] = await Promise.all([
        pedir(base, { conToken }),
        n ? pedir(`${base}/pulls/${n}`, { conToken }) : pedir(`${base}/pulls?state=all&sort=created&direction=desc&per_page=1`, { conToken }).then(l => l[0] || null),
        readme ? pedir(`${base}/readme`, { crudo: true, conToken }).catch(() => '') : '',
    ]);
    return {
        repo: { nombre: info.full_name, descripcion: corta(info.description, 400), url: info.html_url, privado: !!info.private, temas: (info.topics || []).slice(0, 10), lenguaje: info.language || null, actualizado: info.pushed_at },
        pr: pr ? { numero: pr.number, titulo: corta(pr.title, 200), cuerpo: corta(pr.body), estado: pr.merged_at ? 'fusionada' : pr.state === 'open' ? (pr.draft ? 'borrador' : 'abierta') : 'cerrada', url: pr.html_url, fecha: pr.merged_at || pr.created_at } : null,
        readme: corta(texto, 3000),
    };
}

module.exports = { leer, parsear, sinComentarios };
