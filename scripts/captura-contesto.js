/* Solo para capturas (rama temporal): chats.html con la API simulada, mensajes de Nexa «Contesto por ti». */
const { chromium } = require('playwright'), fs = require('node:fs');
const h = (m, s = 0) => new Date(Date.UTC(2026, 11, 23, 19, m, s)).toISOString();
const MSGS = [
    { id: 'a1', de: 'mama', para: 'jhonatan', texto: 'hola mijo, ¿cómo estás?', fecha: h(2), leido: true },
    { id: 'a2', de: 'jhonatan', para: 'mama', texto: 'Hola, Mamita. Soy Nexa, la asistente de Jhonatan. Ahorita está ocupado, pero me dejó pendiente de ti. ¿Le digo algo, o es urgente?', fecha: h(2, 6), leido: true, deNexa: true },
    { id: 'a3', de: 'mama', para: 'jhonatan', texto: 'dile que me llame cuando pueda, no es urgente', fecha: h(3), leido: true },
    { id: 'a4', de: 'jhonatan', para: 'mama', texto: 'Listo, Mamita, ya le dejé tu mensaje.', fecha: h(3, 5), leido: true, deNexa: true },
    { id: 'a5', de: 'jhonatan', para: 'mama', texto: 'Ya estoy aquí, mamá. Te llamo en un rato.', fecha: h(41), leido: false },
];
const conv = yo => ({ success: true, conversaciones: [{ contacto: yo === 'jhonatan' ? 'mama' : 'jhonatan', avatar: '', verificadoNivel: 0, online: true, bloqueado: false, existe: true, noLeidos: 0,
    ultimoMensaje: { texto: 'Listo, Mamita, ya le dejé tu mensaje.', de: 'jhonatan', fecha: h(3, 5), leido: true, borrado: false, deNexa: true } },
    { contacto: 'cliente_relojes', avatar: '', verificadoNivel: 0, online: false, bloqueado: false, existe: true, noLeidos: 0,
      ultimoMensaje: { texto: 'Eso te lo confirma Jhonatan directamente. Ya le dejé tu mensaje.', de: 'jhonatan', fecha: h(1), leido: true, borrado: false, deNexa: true } }] });
(async () => {
    const browser = await chromium.launch(); fs.mkdirSync('capturas', { recursive: true });
    for (const yo of ['jhonatan', 'mama']) for (const modo of ['oscuro', 'claro']) for (const vista of ['chat', 'lista']) {
        if (yo === 'mama' && vista === 'lista') continue;
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'America/Bogota', locale: 'es-CO' });
        await ctx.addInitScript(([m, u]) => { localStorage.setItem('ug_modo', m); localStorage.setItem('token', 'x'); localStorage.setItem('user_admin', u); }, [modo, yo]);
        await ctx.route('**/*', r => {
            const u = new URL(r.request().url());
            // En 127.0.0.1 chats.html usa el mismo origen como API: todo lo que no es un archivo es la API simulada
            if (u.hostname === 'api.lurveta.com' || (u.hostname === '127.0.0.1' && !/\.[a-z0-9]+$/i.test(u.pathname))) {
                const p = u.pathname;
                let b = { success: true };
                if (p === '/chat/conversaciones') b = conv(yo);
                else if (p.startsWith('/chat/mensajes/')) b = { success: true, mensajes: u.searchParams.get('desde') ? [] : (yo === 'mama' ? MSGS.slice(0, 4) : MSGS), hayMas: false, cursor: Date.now(), escribiendo: false };
                else if (p.startsWith('/chat/contacto/')) b = { success: true, contacto: { usuario: p.split('/').pop(), avatar: '', verificadoNivel: 0, online: true, yoSigo: true, meSigue: true, yoBloqueo: false, meBloqueo: false, puedeChatear: true, existe: true } };
                else if (p.startsWith('/grupos')) b = { success: true, grupos: [] };
                return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
            }
            return u.hostname === '127.0.0.1' || ['fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com', 'cdn.jsdelivr.net'].includes(u.hostname) ? r.continue() : r.abort();
        });
        const p = await ctx.newPage();
        await p.goto('http://127.0.0.1:8765/public/chats.html', { waitUntil: 'domcontentloaded' });
        await p.waitForTimeout(1500);
        await p.evaluate(m => { document.documentElement.dataset.modo = m; const l = document.getElementById('lvc'); if (l) l.dataset.modo = m; }, modo);
        if (vista === 'chat') { await p.evaluate(o => openChat(o), yo === 'jhonatan' ? 'mama' : 'jhonatan'); await p.waitForTimeout(1500); }
        await p.screenshot({ path: `capturas/contesto-${yo}-${vista}-${modo}.png`, animations: 'disabled' });
        await ctx.close();
    }
    await browser.close();
})().catch(e => { console.error(e); process.exitCode = 1; });
