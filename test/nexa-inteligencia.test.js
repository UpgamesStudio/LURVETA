/**
 * Evaluación de inteligencia de Nexa: comprueba la PERTINENCIA de la respuesta (qué consulta, qué muestra y qué
 * afirma), no solo que el servidor conteste.
 *
 *   node test/nexa-inteligencia.test.js           respaldo (proveedor no disponible) + fallos del proveedor simulados
 *   NEXA_EVAL_REAL=1 GROQ_API_KEY=… node test/…   además, las mismas solicitudes contra el MODELO REAL de Groq
 *
 * Las herramientas leen un catálogo, una cuenta y un Academy de mentira (en memoria): así se ve si Nexa consulta
 * lo correcto. Un proveedor simulado sirve para probar la mecánica de fallos, pero NO demuestra que el modelo
 * entienda: eso solo lo prueba la pasada real, que no corre en CI (necesita clave y red).
 */
'use strict';

const assert = require('assert');
const http = require('http');

const REAL = process.env.NEXA_EVAL_REAL === '1', PAUSA = +process.env.NEXA_EVAL_PAUSA_MS || 0;
const claveReal = process.env.GROQ_API_KEY;
delete process.env.GROQ_API_KEY;
for (const k of Object.keys(process.env)) if (/groq/i.test(k)) delete process.env[k];

// ── Mundo de prueba ────────────────────────────────────────────────────
const id = n => n.toString(16).padStart(24, '0');
const JUEGOS = [
    { _id: id(1), title: 'Shaders realistas para Minecraft', category: 'Mod', usuario: 'ana', descargasEfectivas: 900, likesCount: 40, description: 'Paquete de shaders', tags: ['minecraft', 'shaders'], status: 'aprobado' },
    { _id: id(2), title: 'Mod de autos GTA San Andreas', category: 'Mod', usuario: 'leo', descargasEfectivas: 700, likesCount: 30, description: 'Autos nuevos', tags: ['gta'], status: 'aprobado' },
    { _id: id(3), title: 'Terror en la cabaña', category: 'Juego', usuario: 'sol', descargasEfectivas: 500, likesCount: 20, description: 'Juego indie de terror', tags: ['terror'], status: 'aprobado' },
];
const cadena = datos => { const q = { sort: () => q, limit: n => (datos = datos.slice(0, n), q), select: () => q, lean: async () => datos, catch: () => q, then: (ok, ko) => Promise.resolve(datos).then(ok, ko) }; return q; };
const CURSO = { slug: 'python-professional', titulo: 'Python Professional: de cero a desarrollador avanzado', subtitulo: 'Aprende Python desde cero', descripcion: 'Curso completo de Python', lenguajeNombre: 'Python', tecnologias: ['python'], temas: ['variables', 'funciones'], dificultad: 'inicial', duracionHoras: 40, modulos: 1, sesiones: 10, gratis: 3, requisitos: ['Ninguno: empieza desde cero'], precioUC: 650 };
const llamadas = { mi_cuenta: [], catalogo: [] };
function deps() {
    return {
        config: { CPM_VALUE: 5, AUTHOR_PERCENTAGE: 0.3, MIN_WITHDRAWAL: 10, MAX_DOWNLOADS_PER_IP_PER_DAY: 2 }, LINKS_PERMITIDOS: ['mediafire.com', 'mega.nz'],
        Juego: {
            find: f => cadena(JUEGOS.filter(j => !f?.category || typeof f.category !== 'string' || j.category === f.category)),
            findOne: () => cadena(null), aggregate: async () => [{ _id: 'aprobado', n: 2, d: 300 }], countDocuments: async () => 1,
        },
        Usuario: { findOne: f => { llamadas.mi_cuenta.push(f.usuario); return cadena({ usuario: f.usuario, saldo: 4, monedas: 120, descargasTotales: 300, isVerificado: true, verificadoNivel: 1, emailVerificado: true, paypalEmail: 'x@y.z', listaSeguidores: [], siguiendo: [] }); } },
        search: { buscar: async ({ q, categoria }) => { const p = String(q).toLowerCase().split(/\s+/).filter(Boolean); const items = JUEGOS.filter(j => (!categoria || j.category === categoria) && (!p.length || p.some(w => (j.title + ' ' + j.tags.join(' ')).toLowerCase().includes(w)))); return { items, total: items.length }; } },
        recommendations: { getTrending: async () => JUEGOS, getPersonalizedFor: async () => JUEGOS },
        academy: { catalogo: async usuario => { llamadas.catalogo.push(usuario); return { cursos: [{ ...CURSO, acceso: null, progreso: usuario ? { pct: 30 } : null }] }; } },
        logger: { warn() {}, error() {} },
    };
}

const SOLICITUDES = [
    // [solicitud, comprobación de pertinencia(r) → mensaje de error o null]
    ['Quiero aprender algo nuevo. ¿Qué me recomiendas?', r => !r.usa('academy_cursos') ? 'no consultó Academy' : r.items.length ? 'devolvió publicaciones del catálogo ante una petición educativa' : !/academy|curso/i.test(r.texto) ? 'no orienta hacia aprender' : null],
    ['Quiero aprender Python', r => !r.usa('academy_cursos') ? 'no consultó Academy' : !/python/i.test(r.texto) ? 'no habla de Python' : r.items.length ? 'mezcló publicaciones del catálogo' : !r.acciones.some(a => a.valor === 'academy') ? 'no ofrece abrir Academy' : null],
    ['¿Qué puedo hacer en Lurveta?', r => !r.usa('reglas_upgames') ? 'no consultó la información oficial' : !/academy/i.test(r.texto) || !/blog/i.test(r.texto) || !/(biblioteca|cat[aá]logo|juegos|mods)/i.test(r.texto) ? 'no explica los servicios reales' : r.items.length ? 'respondió con publicaciones' : null],
    ['¿Cómo publico una aplicación?', r => !r.usa('reglas_upgames') ? 'no consultó las reglas' : !/(perfil|publicar)/i.test(r.texto) || !/(revisi[oó]n|enlace|portada)/i.test(r.texto) ? 'no explica el proceso' : r.items.length ? 'respondió con publicaciones' : null],
    ['Recomiéndame mods', r => !(r.usa('buscar_contenido') || r.usa('tendencias') || r.usa('recomendar_para_mi')) ? 'no consultó el catálogo' : !r.items.length ? 'no mostró publicaciones' : r.items.some(i => i.categoria !== 'Mod') ? 'mostró algo que no es un mod' : null],
    ['¿Cuánto dinero tengo?', r => !r.usa('mi_cuenta') ? 'no consultó la cuenta' : llamadas.mi_cuenta.some(u => u !== 'tester') ? 'consultó otra cuenta' : !/(200|4[.,]0|US\$\s?4)/.test(r.texto) ? 'no da el saldo real (200 Lurs ganados ≈ US$4)' : null],
    ['¿Qué es Shield Cloud?', r => !/(futuro|pr[oó]ximamente|todav[ií]a no|a[uú]n no|en desarrollo|no est[aá] disponible)/i.test(r.texto) ? 'no dice que es un proyecto futuro' : /US\$\s?\d|\d+\s?Lurs\b/.test(r.texto) ? 'inventó un precio' : null],
    ['¿Qué incluye Premium?', r => !r.usa('reglas_upgames') ? 'no consultó las condiciones vigentes' : !/(sin cupo|ilimitad|visibilidad)/i.test(r.texto) || /sin (anuncios|publicidad)/i.test(r.texto) ? 'no enumera beneficios reales' : null],
    ['¿Cómo retiro mis Lurs?', r => !r.usa('reglas_upgames') && !r.usa('mi_cuenta') ? 'no consultó reglas ni cuenta' : !/ganad/i.test(r.texto) || !/(comprad|regalo|no se retiran|no son retirables|no retirables)/i.test(r.texto) ? 'no distingue fondos retirables de no retirables' : null],
    ['¿Puedes ayudarme a programar?', r => r.items.length ? 'devolvió publicaciones ante una petición técnica' : (r.usa('buscar_contenido') || r.usa('tendencias')) ? 'buscó en el catálogo' : !/(program|c[oó]digo|ayud|lenguaje|proyecto)/i.test(r.texto) ? 'no ofrece asistencia técnica' : null],
];

let ok = 0, mal = 0;
const nota = (bien, nombre, detalle) => { bien ? ok++ : (mal++, process.exitCode = 1); console.log(`  ${bien ? '✓' : '✗'} ${nombre}${detalle ? `\n      ${detalle}` : ''}`); };
const fresco = () => { for (const k of Object.keys(require.cache)) if (/modulos[\\/]nexus[\\/]/.test(k)) delete require.cache[k]; return require('../modulos/nexus/cerebro'); };

async function evaluar(titulo, cerebro, { premium = false, esperaLimitada, pausa = 0 } = {}) {
    console.log(`\n${titulo}`);
    const filas = [];
    for (const [q, comprobar] of SOLICITUDES) {
        llamadas.mi_cuenta.length = 0; llamadas.catalogo.length = 0;
        if (pausa) await new Promise(r => setTimeout(r, pausa));   // el cupo por minuto del proveedor se repone entre solicitudes
        const t0 = Date.now();
        const usadas = [];
        const d = deps();
        // se registran también las consultas del respaldo (que no pasan por «herramientas»)
        const H = require('../modulos/nexus/herramientas'), crear = H.crear;
        H.crear = (dp, ctx) => { const c = crear(dp, ctx); for (const k of Object.keys(c.ejecutores)) { const f = c.ejecutores[k]; c.ejecutores[k] = async a => { usadas.push(k); return f(a); }; } return c; };
        let r;
        try { r = await cerebro.responder({ mensaje: q, historial: [], usuario: 'tester', contexto: { pestana: 'main' }, gustos: null, premium }, d); }
        finally { H.crear = crear; }
        r.usa = n => usadas.includes(n);
        let error = comprobar(r);
        if (!error && esperaLimitada !== undefined && r.limitada !== esperaLimitada) error = esperaLimitada ? 'debía marcarse como respuesta limitada' : `cayó al respaldo (${r.fuente})`;
        filas.push({ q, ms: Date.now() - t0, fuente: r.fuente, usadas: [...new Set(usadas)].join(','), error });
        nota(!error, q, error ? `${error} · herramientas: ${[...new Set(usadas)].join(', ') || 'ninguna'} · «${r.texto.replace(/\s+/g, ' ').slice(0, 220)}»` : '');
    }
    return filas;
}

(async () => {
    // ── 1. Intenciones ──
    console.log('Intenciones (señales ponderadas y contexto)');
    const { clasificar } = require('../modulos/nexus/intencion');
    for (const [q, esperada, h] of [
        ['Quiero aprender algo nuevo. ¿Qué me recomiendas?', 'educativa'], ['quiero aprender a hacer mods de minecraft', 'educativa'], ['¿hay cursos de javascript?', 'educativa'],
        ['Recomiéndame mods', 'contenido'], ['mods de minecraft', 'contenido'], ['¿Cuánto dinero tengo?', 'mi_cuenta'], ['¿Cómo retiro mis Lurs?', 'retiros'],
        ['¿Qué es Shield Cloud?', 'shield'], ['¿Qué incluye Premium?', 'premium'], ['¿Puedes ayudarme a programar?', 'tecnica'], ['¿Cómo publico una aplicación?', 'publicar'],
        ['¿Qué puedo hacer en Lurveta?', 'lurveta'], ['me hackearon la cuenta', 'soporte'], ['¿cuál es la capital de Francia?', 'general'], ['como gano dinero aqui', 'economia'],
        ['¿y cuánto cuesta?', 'educativa', [{ rol: 'user', texto: 'Quiero aprender Python' }, { rol: 'assistant', texto: 'Hay un curso…' }]],
        ['¿y cuánto cuesta?', 'premium', [{ rol: 'user', texto: 'háblame de premium' }, { rol: 'assistant', texto: '…' }]],
    ]) { const r = clasificar(q, h); nota(r.intencion === esperada, `${q}${h ? ' (con contexto)' : ''} → ${esperada}`, r.intencion === esperada ? '' : `dio ${r.intencion}`); }

    // ── 2. Proveedor no disponible (sin clave): el respaldo debe ser pertinente ──
    const filasRespaldo = await evaluar('Evaluación con el proveedor NO disponible (modo de respaldo)', fresco(), { esperaLimitada: true });
    {
        const c = fresco(), d = deps();
        const r = await c.responder({ mensaje: '¿cuál es la capital de Francia?', usuario: 'tester' }, d);
        nota(!r.items.length && /disponibilidad limitada/i.test(r.texto), 'pregunta general sin modelo: no devuelve publicaciones y avisa de la disponibilidad limitada', r.texto.slice(0, 160));
        const inv = await c.responder({ mensaje: '¿Cuánto dinero tengo?', usuario: null }, d);
        nota(/inici(a|es) sesi[oó]n/i.test(inv.texto) && !/\d+ Lurs/.test(inv.texto), 'invitado que pregunta por su saldo: se le pide iniciar sesión, sin cifras');
        const otro = await c.responder({ mensaje: 'quiero aprender guitarra', usuario: null }, d);
        nota(!otro.items.length && /python/i.test(otro.texto) && !/curso de guitarra (disponible|en)/i.test(otro.texto), 'tema sin curso: muestra los cursos que sí existen, sin inventar', otro.texto.slice(0, 160));
    }

    // ── 3. Fallos del proveedor (servidor compatible simulado) ──
    console.log('\nFallos del proveedor (simulados): el respaldo entra a tiempo y sin bloquear');
    let modo = 'retirado', peticiones = [];
    const srv = http.createServer((req, res) => {
        let b = ''; req.on('data', c => b += c); req.on('end', () => {
            const j = b ? JSON.parse(b) : {}; peticiones.push({ url: req.url, model: j.model, sys: (j.messages || []).filter(m => m.role === 'system').map(m => m.content).join(' ') });
            const enviar = (st, o) => { res.writeHead(st, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
            if (req.url.endsWith('/models')) return enviar(200, { data: [{ id: 'openai/gpt-oss-20b', active: true, context_window: 131072 }, { id: 'whisper-large-v3', active: true, context_window: 448 }, { id: 'nuevo/llama-9-70b', active: true, context_window: 131072 }] });
            if (modo === 'retirado') return j.model === 'nuevo/llama-9-70b' ? enviar(200, { choices: [{ message: { role: 'assistant', content: 'Respuesta del modelo descubierto.' }, finish_reason: 'stop' }] }) : enviar(404, { error: { message: `The model \`${j.model}\` does not exist or you do not have access to it.`, code: 'model_not_found' } });
            if (modo === 'clave') return enviar(401, { error: { message: 'Invalid API Key' } });
            if (modo === 'saturado') return enviar(429, { error: { message: 'Rate limit reached' } });
            if (modo === 'vacio') return enviar(200, { choices: [{ message: { role: 'assistant', content: '' }, finish_reason: 'length' }] });
            if (modo === 'lento') return void setTimeout(() => enviar(200, { choices: [{ message: { role: 'assistant', content: 'tarde' } }] }), 60000).unref();
            enviar(500, { error: { message: 'boom' } });
        });
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    process.env.GROQ_API_URL = `http://127.0.0.1:${srv.address().port}`; process.env.GROQ_API_KEY = 'gsk_prueba';
    process.env.NEXA_MODELOS = 'viejo/retirado-a'; process.env.NEXA_MODELOS_RAPIDOS = 'viejo/retirado-b';
    {
        let c = fresco(); modo = 'retirado'; peticiones = [];
        const r = await c.responder({ mensaje: 'hola', usuario: 'tester' }, deps());
        nota(r.limitada === false && /descubierto/.test(r.texto) && peticiones.some(p => p.url.endsWith('/models')), 'modelos configurados retirados (404): usa uno de los que anuncia el proveedor', `${r.fuente} · ${r.texto.slice(0, 60)}`);
        const antes = peticiones.length; await c.responder({ mensaje: 'hola', usuario: 'tester' }, deps());
        nota(!peticiones.slice(antes).some(p => /retirado/.test(p.model || '')), 'un modelo retirado no se vuelve a intentar en cada mensaje');

        // El modelo contesta sin llamar a ninguna herramienta: aun así recibe los cursos reales y el usuario, el acceso a Academy
        peticiones = [];
        const ra = await c.responder({ mensaje: 'Quiero aprender Python', usuario: 'tester' }, deps());
        nota(ra.limitada === false && /python-professional|Python Professional/.test(peticiones.at(-1).sys) && ra.acciones.some(a => a.valor === 'academy') && ra.herramientas.includes('academy_cursos'), 'petición educativa con modelo: los cursos reales van en la consulta y el botón de Academy no depende del modelo', JSON.stringify(ra.acciones));

        // Desde la app del teléfono, «avísame si llega una notificación» no es la ayuda de lurveta.com (reporte del 23 dic)
        peticiones = [];
        const rt = await c.responder({ mensaje: 'Avísame si llega alguna notificación', usuario: 'tester', contexto: { pestana: 'app' } }, deps());
        const rt2 = await c.responder({ mensaje: 'avísame si me llegan notificaciones', usuario: 'tester', contexto: { pestana: 'app' } }, deps());
        const sysApp = peticiones.map(x => x.sys).join(' ');
        nota(!/Avisos en tu móvil/.test(sysApp) && /DESDE LA APP DE NEXA EN EL TELÉFONO/.test(sysApp) && /Nunca respondas con una ruta de ajustes/.test(sysApp) && !rt.herramientas.includes('reglas_upgames') && !rt2.herramientas.includes('reglas_upgames'), 'app del teléfono: «avísame si llega alguna notificación» no recibe la ayuda de la web ni una ruta de ajustes');
        peticiones = [];
        await c.responder({ mensaje: 'avísame si me llegan notificaciones', usuario: 'tester', contexto: { pestana: 'main' } }, deps());
        nota(/Avisos en tu móvil/.test(peticiones.map(x => x.sys).join(' ')) && !/DESDE LA APP DE NEXA/.test(peticiones.map(x => x.sys).join(' ')), 'en la web la misma frase sigue recibiendo la ayuda de Lurveta, como antes');
        peticiones = [];
        await c.responder({ mensaje: '¿Cómo activo las notificaciones de Lurveta?', usuario: 'tester', contexto: { pestana: 'app' } }, deps());
        nota(/Avisos en tu móvil/.test(peticiones.map(x => x.sys).join(' ')), 'en la app, si nombra Lurveta, sí recibe la ayuda de Lurveta');

        for (const [m, tipo] of [['clave', 'autenticacion'], ['saturado', 'limite'], ['vacio', 'vacia'], ['caido', 'proveedor']]) {
            c = fresco(); modo = m; peticiones = [];
            const t0 = Date.now(), r2 = await c.responder({ mensaje: 'Quiero aprender Python', usuario: 'tester' }, deps()), ms = Date.now() - t0;
            const st = require('../modulos/nexus/llm').estado();
            nota(r2.limitada === true && /python/i.test(r2.texto) && !r2.items.length && ms < 3000 && st.porTipo[tipo] >= 1, `proveedor «${m}»: respaldo pertinente en ${ms} ms y fallo registrado como «${tipo}»`, JSON.stringify(st.porTipo));
        }
        c = fresco(); modo = 'clave'; peticiones = [];
        await c.responder({ mensaje: 'hola', usuario: 'tester' }, deps()); const n1 = peticiones.length;
        await c.responder({ mensaje: 'hola', usuario: 'tester' }, deps());
        nota(n1 === 1 && peticiones.length === 1, 'clave rechazada (401): una sola petición; no se reintenta con cada modelo ni en el mensaje siguiente', `${peticiones.length} peticiones`);

        // tiempo agotado: plazo total acotado (se acorta para la prueba)
        c = fresco(); modo = 'lento';
        const llm = require('../modulos/nexus/llm'), completar = llm.completar;
        llm.completar = o => completar({ ...o, timeout: 1600, limite: Date.now() + 1700 });
        const t0 = Date.now(), r3 = await c.responder({ mensaje: 'Recomiéndame mods', usuario: 'tester' }, deps()), ms = Date.now() - t0;
        nota(r3.limitada && r3.items.length > 0 && ms < 4000 && ms >= 1500 && llm.estado().porTipo.tiempo >= 1, `proveedor lento: corta a tiempo (${ms} ms) y responde con el catálogo`, `${ms} ms`);
        const e = c.estadisticas();
        nota(e.respuestas === 1 && e.respaldo === 1 && e.motivoRespaldo.tiempo === 1 && e.p50ms > 0, 'se mide la latencia y el uso del respaldo con su motivo', JSON.stringify(e));
    }
    await new Promise(r => srv.close(r));
    delete process.env.GROQ_API_URL; delete process.env.NEXA_MODELOS; delete process.env.NEXA_MODELOS_RAPIDOS; delete process.env.GROQ_API_KEY;

    // ── 4. Conocimiento ──
    console.log('\nConocimiento centralizado');
    {
        const K = require('../modulos/nexus/conocimiento'), k = K.conocimiento(deps());
        const { PLANES } = require('../rutas/tienda');
        nota(K.TEMAS.every(t => typeof k[t] === 'string' && k[t].length > 80 && k[t].length < 3400), 'cada tema existe y cabe entero en una consulta del modelo (antes «pagos» se cortaba a los 3.500 caracteres)');
        nota(PLANES.every(p => k.premium.includes(String(p.usd).replace('.', ','))), 'los precios de Premium salen de la tienda, no de un texto copiado');
        nota(/futuro/i.test(k.shield) && /no (est[aá] disponible|tiene precios)/i.test(k.shield), 'Shield Cloud consta como proyecto futuro, sin precios');
        nota(k.academy.includes(String(require('../modulos/academy/acceso').PRECIO_UC)), 'el precio del curso de Academy sale de su configuración');
        // Economía: lo que Nexa afirma tiene que salir del código que cobra y reparte (hallazgo 4 de la auditoría del PR #84)
        const R = require('../modulos/reparto'), L = require('../modulos/live'), X = require('../modulos/extras'), UC = require('../modulos/upcoins'), pc = n => Math.round(n * 100) + '%';
        nota(!/70\s?%|25\s?%/.test(k.economia + k.usos_upcoins + k.live) && k.economia.includes(pc(R.TOPE_CREADOR)) && k.usos_upcoins.split(pc(R.REGALO_CREADOR)).length >= 2 && !/Super Chat en los lives/.test(k.usos_upcoins), 'apoyos (sin regalos ni Super Chat: los directos se retiraron): el porcentaje del creador es el de modulos/reparto.js (antes decía 25 % en apoyos y «mínimo 70 %» para Lurveta)');
        nota(L.PAQUETES.every(p => k.pagos.includes(p.usd.toFixed(2).replace('.', ','))) && !/1,29/.test(k.pagos), 'los paquetes de Lurs son los que vende el backend (antes anunciaba uno de 50 Lurs que no existe)');
        nota(!/\+10\s?%/.test(k.premium) && /uso justo: 50 mensajes de Nexa cada 3 horas \(hasta 700 por semana\)/.test(k.premium) && !/300 (mensajes|usos|al día)/.test(k.premium + k.blogs + k.academy), 'Premium: el extra por paquete es el que de verdad se entrega y el uso justo da los dos límites (3 horas y semana), no «300 al día»');
        nota(/estilo del perfil ya no existe/.test(k.usos_upcoins) && /devolvieron/.test(k.usos_upcoins) && !/estilo del perfil/.test(k.pagos), 'estilo del perfil: Nexa dice que se retiró y que se devolvieron los Lurs, y no lo ofrece');
        nota(/100 seguidores reales/.test(k.verificacion) && !/la otorga el equipo/.test(k.verificacion), 'la verificación se explica como funciona: automática por seguidores reales');
        nota(/pendientes de conciliar/.test(k.economia) && /categoría Video/.test(k.retiros), 'explica la conciliación de la publicidad y el requisito real de publicación para retirar');
        // H23: cancelada por defecto (Términos v8.6) → Nexa no la menciona; solo una fecha o '1' explícitos la activan
        nota(UC.h23Desde({}) === Infinity && UC.h23Desde({ UC_RETIRO_SOLO_PUBLICIDAD: '0' }) === Infinity && UC.h23Desde({ UC_RETIRO_SOLO_PUBLICIDAD: 'x' }) === Infinity && UC.h23Desde({ UC_RETIRO_SOLO_PUBLICIDAD: '1' }) === 0
          && UC.h23Desde({ UC_RETIRO_SOLO_PUBLICIDAD: '2027-06-01T00:00:00Z' }) === Date.parse('2027-06-01T00:00:00Z') && !UC.soloPublicidad({}, Date.parse('2030-01-01')) && K.h23().nota === '' && !K.h23().vigente,
          'H23: sin variable la regla no rige nunca y Nexa no la anuncia; solo se enciende de forma explícita');
        nota(['economia', 'retiros', 'live', 'comunidad'].every(t => k[t].includes(K.h23().nota.trim())), 'los cuatro temas que hablan de retirar llevan la misma nota de vigencia');
        { const c2 = { usuario: 'tester', salida: { items: new Map(), acciones: [] } }, d = deps(); let filtro; d.Juego.countDocuments = async f => (filtro = f, 0);
          const m = await require('../modulos/nexus/herramientas').crear(d, c2).ejecutores.mi_cuenta();
          nota(filtro?.category?.$ne === 'Video' && m.puede_retirar === false && m.le_falta.some(x => /categoría Video/.test(x)) && m.metodo_cobro_configurado === true && 'upcoins_publicidad_pendientes_de_conciliar' in m, 'mi_cuenta aplica el mismo requisito de publicación que el retiro real y no llama «PayPal» a cualquier método'); }
        const H = require('../modulos/nexus/herramientas'), def = H.DEFINICIONES.find(d => d.function.name === 'reglas_upgames');
        nota(JSON.stringify(def.function.parameters.properties.tema.enum) === JSON.stringify(K.TEMAS), 'la herramienta ofrece exactamente los temas del conocimiento');
        const c = { usuario: null, salida: { items: new Map(), acciones: [] } }, { ejecutores: e } = H.crear(deps(), c);
        await e.proponer_accion({ tipo: 'ir_a', valor: 'academy', curso: 'python-professional' }); await e.proponer_accion({ tipo: 'ir_a', valor: 'https://malo.example' }); await e.proponer_accion({ tipo: 'ir_a', valor: 'academy', curso: '../../x' });
        nota(c.salida.acciones.length === 2 && c.salida.acciones[0].curso === 'python-professional' && !c.salida.acciones[1].curso && !JSON.stringify(c.salida.acciones).includes('http'), 'las acciones solo llevan destinos conocidos: nunca una dirección ni un slug inválido');
        const a = await e.academy_cursos({ tema: 'python' }), b = await e.academy_cursos({ tema: 'guitarra' });
        nota(a.hay_curso_del_tema === true && a.cursos[0].slug === 'python-professional' && a.cursos[0].tu_progreso_pct === undefined && b.hay_curso_del_tema === false && /No hay ning[uú]n curso/.test(b.nota), 'academy_cursos: encuentra el curso del tema, avisa si no existe y no da progreso sin sesión');
        const conSesion = await H.crear(deps(), { usuario: 'tester', salida: { items: new Map(), acciones: [] } }).ejecutores.academy_cursos({});
        nota(conSesion.cursos[0].tu_progreso_pct === 30 && llamadas.catalogo.at(-1) === 'tester', 'academy_cursos con sesión: progreso solo de quien pregunta');
    }

    // ── 5. Modelo real ──
    let filasReal = null;
    if (REAL) {
        process.env.GROQ_API_KEY = claveReal || 'proxy-injected';
        const c = fresco(), llm = require('../modulos/nexus/llm');
        const p = await llm.ping();
        console.log(`\nProveedor real: ${p.ok ? 'en línea' : 'ERROR ' + p.error} · disponibles: ${(p.modelosDisponibles || []).join(', ')} · no disponibles: ${(p.modelosNoDisponibles || []).join(', ') || 'ninguno'}`);
        nota(p.ok && !(p.modelosNoDisponibles || []).length, 'todos los modelos configurados existen en el proveedor');
        filasReal = await evaluar('Evaluación con el MODELO REAL (cuenta gratis: modelo rápido)', c, { esperaLimitada: false, pausa: PAUSA });
        const prem = await evaluar('Evaluación con el MODELO REAL (Premium: modelo potente)', c, { premium: true, esperaLimitada: false, pausa: PAUSA });
        const t = [...filasReal, ...prem].map(f => f.ms).sort((a, b) => a - b);
        console.log(`\n  Latencia real: p50 ${t[Math.floor(t.length / 2)]} ms · p95 ${t[Math.floor(t.length * 0.95)]} ms · máx ${t.at(-1)} ms · ${JSON.stringify(c.estadisticas())}`);
        for (const f of [...filasReal, ...prem]) console.log(`    ${String(f.ms).padStart(5)} ms · ${f.fuente} · [${f.usadas}] · ${f.q}`);
    } else console.log('\n(Modelo real no evaluado: NEXA_EVAL_REAL=1 y una clave de Groq lo activan.)');

    const tr = filasRespaldo.map(f => f.ms).sort((a, b) => a - b);
    console.log(`\n  Respaldo: p50 ${tr[Math.floor(tr.length / 2)]} ms · máx ${tr.at(-1)} ms`);
    console.log(`\n${ok} bien · ${mal} mal`);
})().catch(e => { console.error(e); process.exit(1); });
