/**
 * navegador.js — El navegador de la casa: abre una página y devuelve lo que dice. No hace clic, no escribe y no envía.
 *
 * Habla con un Chromium que vive en otro contenedor, sin claves ni archivos. Cada encargo estrena navegador: sin sesiones ni
 * cookies de antes. Sin dependencias: Node trae WebSocket.
 */
'use strict';
const dns = require('node:dns/promises');
const espera = ms => new Promise(r => setTimeout(r, ms));
const TROZO = 9000, PAGINA = 25_000, LLAMADA = 20_000;

// Corre dentro de la página, en un mundo aparte: la página no puede cambiarle las funciones
function leer(desde, trozo) {
    const visible = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
    const limpio = s => String(s || '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    const cuerpo = document.querySelector('main, [role=main], article'), base = cuerpo && cuerpo.innerText.length > 600 ? cuerpo : document.body;
    // Precio y nombre que la tienda declara para los buscadores: más fiable que adivinarlo en el texto
    const datos = []; for (const s of [...document.querySelectorAll('script[type="application/ld+json"]')].slice(0, 12)) try {
        for (const x of [JSON.parse(s.textContent)].flat().flatMap(y => y['@graph'] || y)) if (/Product/.test(x['@type'])) { const o = [x.offers].flat()[0] || {}; datos.push(`Ficha: ${x.name || ''} · ${o.price || o.lowPrice || ''} ${o.priceCurrency || ''}`); }
    } catch (_) { /* mal escrita: se deja */ }
    const texto = limpio([...datos.slice(0, 5), base ? base.innerText : ''].join('\n')).slice(0, 200000), vistos = new Set(), enlaces = [];
    for (const a of (base || document).querySelectorAll('a[href]')) { if (enlaces.length >= 60) break; const t = limpio(a.innerText || a.getAttribute('aria-label') || a.title).replace(/\n/g, ' ').slice(0, 110); if (t.length < 3 || !/^https?:/.test(a.href) || vistos.has(a.href) || a.href.split('#')[0] === location.href.split('#')[0] || !visible(a)) continue; vistos.add(a.href); enlaces.push({ t, u: a.href }); }
    return { url: location.href, titulo: limpio(document.title).slice(0, 160), texto: texto.slice(desde, desde + trozo), mas: texto.length > desde + trozo, enlaces };
}

class Navegador {
    /** `puede(url)`: pregunta a Lurveta si se puede entrar ahí. Si no contesta, no se entra. */
    constructor({ donde, puede }) { this.donde = donde; this.puede = puede; this.n = 0; this.pend = new Map(); this.sitios = new Map(); }

    async conectar() {
        if (this.ws?.readyState === 1) return;
        // Chromium solo atiende por IP. La red privada puede dar IPv6, IPv4 o las dos: sirve la primera que conteste
        const { hostname, port } = new URL(this.donde); let ip, v, falla;
        for (const x of (await dns.lookup(hostname.replace(/^\[|\]$/g, ''), { all: true })).sort((a, b) => b.family - a.family)) try { ip = x.family === 6 ? `[${x.address}]` : x.address; const r = await fetch(`http://${ip}:${port}/json/version`, { signal: AbortSignal.timeout(60_000) }); if (!r.ok) throw new Error('el navegador no contesta'); v = await r.json(); break; } catch (e) { falla = e; }
        if (!v) throw falla || new Error('el navegador no contesta');
        const ws = new WebSocket(`ws://${ip}:${port}${new URL(v.webSocketDebuggerUrl).pathname}`);
        await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('el navegador no contesta')); setTimeout(() => no(new Error('el navegador no contesta')), 5000); });
        ws.onmessage = m => this.#llega(JSON.parse(m.data));
        ws.onclose = e => { const m = e.reason === 'memoria' ? 'esa página pesa demasiado' : 'el navegador se cerró'; for (const p of this.pend.values()) p.no(new Error(m)); this.pend.clear(); this.pag?.cargo?.(); this.pag = null; this.causa = m; };
        this.ws = ws; this.pag = null;
        this.agente = `${v['User-Agent'].replace('Headless', '')} NexaLurveta/1.0`;   // se presenta con su nombre
    }
    #llega(m) {
        if (m.id) { const p = this.pend.get(m.id); this.pend.delete(m.id); if (p) m.error ? p.no(new Error(m.error.message)) : p.ok(m.result); return; }
        const s = this.pag; if (!s) return;
        if (m.method === 'Target.targetCreated' && m.params.targetInfo.type === 'page' && m.params.targetInfo.openerId) this.di('Target.closeTarget', { targetId: m.params.targetInfo.targetId }, null).catch(() => {});   // ventanas que la página abre sola
        if (m.sessionId !== s.id) return;
        if (m.method === 'Inspector.targetCrashed') { for (const p of this.pend.values()) p.no(new Error('esa página pesa demasiado')); this.pend.clear(); s.murio = true; s.cargo?.(); return; }   // se llenó la memoria de esa página
        if (m.method === 'Page.loadEventFired') s.cargo?.();
        if (m.method === 'Network.responseReceived' && m.params.type === 'Document' && m.params.frameId === s.marco) s.estado = m.params.response.status;
        if (m.method === 'Page.javascriptDialogOpening') this.di('Page.handleJavaScriptDialog', { accept: false }).catch(() => {});
        if (m.method === 'Network.requestWillBeSent') s.red.add(m.params.requestId);
        if (/^Network\.loading(?:Finished|Failed)$/.test(m.method)) { s.red.delete(m.params.requestId); s.quieta = Date.now(); }
        if (m.method === 'Fetch.requestPaused') this.#pasa(s, m.params).catch(() => {});
    }
    /** Cada página nueva, y cada desvío, se revisa antes de entrar. Una página no puede mandar un formulario. «Aborted» deja en pantalla la que ya estaba. */
    async #pasa(s, p) {
        const marco = p.frameId === s.marco, u = p.request.url;
        let ok = p.request.method === 'GET' && /^https?:/.test(u);
        if (ok && marco) { const sitio = new URL(u).origin; if (!this.sitios.has(sitio)) this.sitios.set(sitio, await this.puede(u).catch(() => false)); ok = this.sitios.get(sitio); if (!ok) { this.sitios.delete(sitio); s.vetada = true; } }
        await this.di(ok ? 'Fetch.continueRequest' : 'Fetch.failRequest', { requestId: p.requestId, ...(ok ? {} : { errorReason: 'Aborted' }) });
    }
    di(metodo, params = {}, sesion = this.pag?.id) {
        if (sesion && this.pag?.murio) return Promise.reject(new Error('esa página pesa demasiado'));
        return new Promise((ok, no) => { const id = ++this.n, t = setTimeout(() => { this.pend.delete(id); no(new Error('el navegador tardó demasiado')); }, LLAMADA), fin = f => x => { clearTimeout(t); f(x); };
            this.pend.set(id, { ok: fin(ok), no: fin(no) }); this.ws.send(JSON.stringify({ id, method: metodo, params, ...(sesion ? { sessionId: sesion } : {}) })); });
    }
    async #pestana() {
        if (this.pag) await this.di('Target.closeTarget', { targetId: this.pag.tab }, null).catch(() => {}); this.pag = null;
        await this.di('Target.setDiscoverTargets', { discover: true }, null); await this.di('Browser.setDownloadBehavior', { behavior: 'deny' }, null);
        const { targetId } = await this.di('Target.createTarget', { url: 'about:blank', width: 1200, height: 1600 }, null), { sessionId } = await this.di('Target.attachToTarget', { targetId, flatten: true }, null);
        const s = this.pag = { id: sessionId, tab: targetId, marco: targetId, red: new Set(), quieta: Date.now() };
        await Promise.all([this.di('Page.enable'), this.di('Network.enable'), this.di('Fetch.enable', { patterns: [{ resourceType: 'Document' }] }), this.di('Network.setUserAgentOverride', { userAgent: this.agente, acceptLanguage: 'es-CO,es;q=0.9,en;q=0.6' }),
            this.di('Page.addScriptToEvaluateOnNewDocument', { source: 'window.open = () => null' }), this.di('Network.setBlockedURLs', { urls: ['*.mp4', '*.webm', '*.m3u8', '*.mp3', '*.woff2', '*.zip', '*.exe', '*.apk'] }), this.di('Emulation.setTimezoneOverride', { timezoneId: 'America/Bogota' })]);
        return s;
    }
    /** Abre y lee. Nunca lanza: si no se pudo, la vista trae `error`. */
    async abrir(url) {
        try {
            await this.conectar(); this.usado = true; const s = await this.#pestana(), carga = new Promise(r => { s.cargo = r; });
            const r = await this.di('Page.navigate', { url }).catch(e => ({ errorText: e.message }));
            if (r.errorText) return { url: s.vetada ? null : url, error: s.vetada ? 'ahí no entro' : `no abrió (${r.errorText.replace('net::', '')})`, titulo: '', texto: '', enlaces: [] };
            await Promise.race([carga, espera(PAGINA)]);
            if (s.murio) throw new Error('esa página pesa demasiado');
            const t = Date.now(); while (!s.murio && Date.now() - t < 6000 && (s.red.size > 2 || Date.now() - s.quieta < 700)) await espera(150);
            await this.#corre('scrollTo(0, document.body ? document.body.scrollHeight : 0)').catch(() => {}); await espera(700);
            if (s.vetada) return { url: null, error: 'ahí no entro', titulo: '', texto: '', enlaces: [] };
            // Un «acceso denegado» o un «no existe» también trae texto, pero no es la página que se pidió
            if (s.estado >= 400) return { url, error: [401, 403, 429, 503].includes(s.estado) ? `esa página no deja leer (${s.estado})` : `esa página no está (${s.estado})`, titulo: '', texto: '', enlaces: [] };
            this.desde = 0; const v = await this.#corre(`(${leer})(0, ${TROZO})`);
            return v.texto.length < 40 && !v.enlaces.length ? { ...v, error: 'la página no mostró nada' } : v;
        } catch (e) { return { url, error: e.message, titulo: '', texto: '', enlaces: [] }; }
    }
    async leerMas() { try { if (!this.pag) return { url: null, error: 'se cerró; ábrela otra vez', titulo: '', texto: '', enlaces: [] }; this.desde += TROZO; return await this.#corre(`(${leer})(${this.desde}, ${TROZO})`); } catch (e) { return { url: null, error: e.message, titulo: '', texto: '', enlaces: [] }; } }
    async #corre(codigo) {
        if (!this.pag) throw new Error(this.causa || 'el navegador se cerró');
        const { executionContextId } = await this.di('Page.createIsolatedWorld', { frameId: this.pag.marco, worldName: 'nexa' });
        const r = await this.di('Runtime.evaluate', { expression: codigo, contextId: executionContextId, returnByValue: true, timeout: 8000 });
        if (r.exceptionDetails) throw new Error('la página no se dejó leer'); return r.result.value;
    }
    /**
     * Cierra Chromium del todo, se haya abierto una página o no: si quedara conectado, seguiría prendido. Su contenedor arranca otro vacío.
     * Con la guardia de Railway cada conexión ya trae uno recién nacido: sin conexión no hay nada que cerrar, y así cada encargo usa uno solo.
     */
    async estrenar() {
        if (this.ws?.readyState === 1 || (this.usado !== false && !this.guardia)) try { await this.conectar(); await this.di('Browser.close', {}, null); } catch (_) { /* ya estaba cerrado */ }
        try { this.ws?.close(); } catch (_) { /* ya */ } this.ws = this.pag = null; this.usado = false; this.sitios.clear(); }
    /** Espera a que el navegador conteste. false si en ese rato no volvió. */
    async listo(ms = 60_000, sigue = () => true) { for (const t = Date.now(); Date.now() - t < ms && sigue(); await espera(1000)) try { await this.conectar(); return true; } catch (_) { /* está arrancando */ } return false; }
    /** ¿Hay alguien del otro lado? No prende el navegador ni abre sesión: solo toca la puerta. */
    async vive() {
        try { const { hostname, port } = new URL(this.donde); for (const x of await dns.lookup(hostname.replace(/^\[|\]$/g, ''), { all: true })) if (await fetch(`http://${x.family === 6 ? `[${x.address}]` : x.address}:${port}/vida`, { signal: AbortSignal.timeout(5000) }).then(r => { this.guardia = r.status === 200; return r.status !== 503; }, () => false)) return true; } catch (_) { /* sin nombre todavía */ }
        return false;
    }
}
module.exports = { Navegador };
