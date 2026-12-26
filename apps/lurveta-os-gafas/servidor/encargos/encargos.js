/**
 * encargos.js — La parte de la casa que trabaja: pregunta a Lurveta por el siguiente encargo, hace una acción, cuenta qué vio
 * y vuelve a preguntar. No decide permisos, no guarda la clave del modelo y no abre ningún puerto.
 *
 *   LURVETA=https://…   CLAVE=/run/clave   NAVEGADOR=http://navegador:9222   CARPETA=/encargos
 */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const { Navegador } = require('./navegador');
const { LURVETA = '', CLAVE = '/run/clave', NAVEGADOR = 'http://navegador:9222', CARPETA = '/encargos' } = process.env;
const base = new URL(LURVETA); if (base.protocol !== 'https:' && base.hostname.includes('.')) throw new Error('Lurveta va por https');
const clave = fs.readFileSync(CLAVE, 'utf8').trim(), DIAS = 30;
let parar = false, dormir = null;
const di = (...x) => console.log(new Date().toISOString().slice(0, 19), ...x);   // nunca la clave, la orden ni lo que dice una página
const espera = ms => new Promise(r => { const t = setTimeout(r, ms); dormir = () => { clearTimeout(t); r(); }; });
class Lurveta extends Error { constructor(s, c) { super(c); this.status = s; this.code = c; } }

async function pide(ruta, cuerpo = {}, ms = 150_000) {
    const r = await fetch(new URL('/casa/trabajo' + ruta, base), { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Casa ${clave}` }, body: JSON.stringify(cuerpo), redirect: 'error', signal: AbortSignal.timeout(ms) });
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.success) throw new Lurveta(r.status, j.code || `HTTP ${r.status}`); return j;
}
/** Sin internet, o con Lurveta reiniciando, insiste con paciencia: 2, 4, 8… hasta 60 segundos. Un «no» de Lurveta sí es final. */
async function insiste(ruta, cuerpo) {
    for (let k = 1; ; k++) try { return await pide(ruta, cuerpo); } catch (e) {
        if (parar || (e instanceof Lurveta && e.status < 500 && e.status !== 429)) throw e;
        di('sin respuesta de Lurveta:', e.code || e.name); await espera(Math.min(60_000, 1000 * 2 ** k));
    }
}
const nav = new Navegador({ donde: NAVEGADOR, puede: async url => (await pide('/direccion', { url }, 10_000)).puede === true });

async function trabaja(e) {
    const dir = path.join(CARPETA, path.basename(e.id)), diario = path.join(dir, '.vista.json'); fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const guarda = (f, x) => { fs.writeFileSync(f + '.tmp', x, { mode: 0o600 }); fs.renameSync(f + '.tmp', f); };   // o queda entero o no queda
    let vista = null; try { vista = JSON.parse(fs.readFileSync(diario, 'utf8')); di('retomo', e.id); } catch (_) { di('empiezo', e.id); await nav.estrenar(); }
    const senal = setInterval(() => pide(`/${e.id}/senal`, { ficha: e.ficha }, 10_000).catch(() => {}), 25_000);
    try {
        for (;;) {
            if (parar) { await pide(`/${e.id}/dejar`, { ficha: e.ficha }, 8000); return di('lo dejo en la fila', e.id); }
            // Sin navegador no se le pregunta nada al modelo: se gastaría el encargo en intentos
            if (!await nav.listo()) { await pide(`/${e.id}/dejar`, { ficha: e.ficha }, 8000); di('el navegador no arranca; lo dejo en la fila', e.id); return void await espera(60_000); }
            const r = await insiste(`/${e.id}/pensar`, { ficha: e.ficha, vista });
            if (!r.sigue) { di(r.estado, e.id); break; }
            if (r.archivo) guarda(path.join(dir, path.basename(r.archivo.nombre)), r.archivo.contenido);
            const nueva = r.vista || (r.abrir ? await nav.abrir(r.abrir) : r.leerMas ? await nav.leerMas() : null);
            if (nueva) { vista = nueva; guarda(diario, JSON.stringify(vista)); }
            if (r.espera) await espera(r.espera * 1000);
        }
    } catch (x) { if (!(x instanceof Lurveta)) throw x; di('paro', e.id, x.code); }   // pausa, cancelación, tope o casa apagada
    finally { clearInterval(senal); }
    fs.rmSync(diario, { force: true }); await nav.estrenar();   // no quedan páginas ni cookies para el siguiente
}
function barre() { for (const d of fs.readdirSync(CARPETA)) { const p = path.join(CARPETA, d); if (Date.now() - fs.statSync(p).mtimeMs > DIAS * 864e5) fs.rmSync(p, { recursive: true, force: true }); } }

(async () => {
    di('casa lista'); let limpia = 0;
    while (!parar) {
        if (Date.now() - limpia > 6 * 3600_000) { limpia = Date.now(); try { barre(); } catch (e) { di('no pude barrer:', e.code); } }
        try { const { encargo, espera: s = 15 } = await pide('/tomar', {}, 20_000); fs.writeFileSync(path.join(CARPETA, '.viva'), ''); if (encargo) await trabaja(encargo); else await espera(s * 1000); }
        catch (e) { if (parar) break; di(e.status === 401 ? 'Lurveta ya no acepta la clave de esta casa' : 'espero:', e.code || e.message); await espera(e.status === 401 ? 300_000 : 20_000); }
    }
    di('casa apagada'); process.exit(0);
})();
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { parar = true; dormir?.(); });
