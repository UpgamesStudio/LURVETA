// ========================================
// 🛰️ SERVICE WORKER - LURVETA PWA
// ========================================
//
// Gestiona:
//   - Caché de assets estáticos (HTML, CSS, JS, imágenes)
//   - Estrategia offline-first para navegación básica
//   - Estrategia network-first para API calls (con fallback a cache)
//   - Actualización automática cuando hay nueva versión
//
// IMPORTANTE: bump CACHE_VERSION cuando cambies archivos estáticos.
//
// Vive en la RAÍZ (/service-worker.js) con alcance "/": la portada (/) es la biblioteca y GitHub Pages no permite
// enviar Service-Worker-Allowed para que uno de /public/ controle "/". El antiguo /public/service-worker.js solo
// migra a quien lo tenía instalado (borra sus cachés y se da de baja). Rutas absolutas en todo este archivo.
// No toca /admin/ (datos privados del panel), /games/ ni /studio/ (tienen su propio service worker).
// ========================================

const CACHE_VERSION = 'upgames-v8.17.66';   // portada nueva: tu casa por salas, la arena y los botones que se deslizan; antes: botón para ver la contraseña al entrar; antes: tarjeta fija de Lurveta new en Blog; antes: página nueva de Nexa y su tarjeta en el catálogo; antes: planes, Economía y guías con «Tu uso de Nexa»; Términos 9.4; antes: la respuesta de ayuda de Nexa en el chat y en Academy; antes: «Tu uso de Nexa» (si NEXA_BOLSA=1); antes: PSE y saldo de Mercado Pago en los planes; antes: fotos de perfil en toda la app v3 (lurveta-avatares.js); antes: portada: dos videos nuevos, solo en WebM; antes: Nexa con el aro y el micrófono; antes: portada: video de presentación en su propia sección; antes: inicio: bienvenidas que rotan cada 2 s; antes: Nexa: las conversaciones de otros días van a «Historial», un solo «Nueva conversación»; antes: Nexa: el modo chat se ve como un chat (burbujas, letra de lectura, entradas suaves); el catálogo no cambia; antes: Nexa: ¿me funciona en mi celular? y consejos dentro del chat; antes: Nexa responde en vivo (si NEXA_STREAM=1); antes: Nexa: la conversación se ve, Nueva conversación y Copiar en el código; antes: Nexa con formato (listas, negrita, código), botones y errores claros; antes: borrar tus propias publicaciones desde Editar y sin campo de enlace; antes: pósteres de la portada sin Racing (?v=2); antes: solo alojamiento: Publicar sube el archivo a Lurveta, sin enlaces externos; antes: portada con video de fondo (AV1 + MP4, póster al instante); antes: auditoría: navegación (Atrás sin bucles ni entradas muertas), portada con previa, pagos en el historial; antes: sin la sugerencia «Prueba» del Inicio; antes: arreglos de la v3 (Planes, banner de planes, barra de Nexa abajo, sin tienda de estilo); antes: la app v3 real (lurveta-v3app.js: Inicio, Explorar, Nexa, Publicación, Perfil, Blog, Video); antes: Publicar sube el archivo a Lurveta (lurveta-publicar-archivo.js); antes: rediseño v3; antes: UpCoins pasan a llamarse Lurs, Nexa con Lurs por tokens, Términos v8.9 y Privacidad v4.6; antes: lurveta-r2.js v5 (la ficha no reaparece al cerrar)
const CACHE_STATIC  = `${CACHE_VERSION}-static`;
const CACHE_RUNTIME = `${CACHE_VERSION}-runtime`;
const CACHE_API     = `${CACHE_VERSION}-api`;
// Imágenes: caché propio que NO se borra al desplegar (las portadas no cambian de URL al cambiar el código)
const CACHE_IMG     = 'upgames-img-v3';   // v3: logo «Órbita» e íconos nuevos con la misma URL; v2: logo e iconos nuevos (Lurveta)
const IMG_MAX       = 400;                       // entradas como máximo (se van las más viejas)
const IMG_REVALIDAR = 7 * 24 * 3600 * 1000;      // las que no son de Cloudinary se refrescan cada 7 días

// Assets esenciales que se precachean
const PRECACHE_URLS = [
    '/',
    '/public/lurveta-home.css?v=1',
    '/public/lurveta-home-arena.js?v=1',
    '/public/lurveta-home.js?v=1',
    '/public/portada/casa/n-entrada.webp',
    '/public/portada/casa/d-entrada.webp',
    '/public/portada/casa/serif.woff2',
    '/public/portada/casa/serif-i.woff2',
    '/public/portada/casa/outfit.woff2',
    '/public/lurveta-v3.css?v=3',
    '/public/lurveta-v3.js?v=3',
    '/public/lurveta-v3app.css?v=10',
    '/public/lurveta-nexa-aro.js?v=1',
    '/public/lurveta-avatares.js?v=1',
    '/public/lurveta-v3app.js?v=55',
    '/public/upgames-app.css',
    '/public/upgames-estilo.css',
    '/public/lurveta-glass-base.css',
    '/public/upgames-neo-paginas.css',
    '/public/perfil-publico.html',
    '/public/chats.html',
    '/public/politica-privacidad.html',
    '/public/terminos_condiciones.html',
    '/public/upgames-extras.js',
    '/public/upgames-social.js',
    '/public/upgames-guia.js',
    '/public/upgames-errores.js',
    '/public/script.js',
    '/public/upgames-motion.js',
    '/public/upgames-tema.js',
    '/public/upgames-nexus-plus.js',
    '/public/upgames-musica.js',
    '/public/upgames-videos.js',
    '/public/upgames-ux.js',
    '/public/upgames-ranking.js',
    '/public/upgames-publicar.js',
    '/public/upgames-compat.js',
    '/public/upgames-metricas.js',
    '/public/manifest.json',
    '/public/icons/logo-lurveta.svg?v=2',
    '/public/icons/icon-192.png?v=4',
    '/public/icons/icon-512.png?v=4',
    '/public/offline.html',
    '/public/biblioteca.html',   // entrada a la biblioteca sin conexión
    '/public/lurveta-cards.css?v=8',
    '/public/lurveta-liquid.css?v=3',
    '/public/lurveta-liquid.js?v=3',
    '/public/lurveta-r2.css?v=6',
    '/public/lurveta-r2.js?v=6',
    '/public/portada/r2-arte-1.svg',
    '/public/lurveta-login.css',
    '/public/lurveta-consistency.css?v=8',
    '/public/lurveta-consistency.js?v=8',
    '/public/og-upgames.jpg'
];
// Páginas de entrada: al instalar se leen y se precachean los CSS/JS/imágenes que enlazan con su ?v= EXACTO,
// así la copia sin conexión de cada página siempre va con sus propios recursos (nada de HTML nuevo con JS viejo).
const PAGINAS = ['/', '/public/biblioteca.html', '/login.html', '/public/chats.html'];   // Chats: sus estilos viven en lurveta-chats.css
const RECURSO = /(?:src|href)="([^"]+?\.(?:css|js|json|webp|png|jpe?g|svg)(?:\?[^"]*)?)"/gi;
async function precachear(cache) {
    const enlazados = new Set();
    await Promise.allSettled(PAGINAS.map(async pagina => {
        const r = await fetch(pagina, { cache: 'no-cache' });
        if (!r.ok) return;
        await cache.put(pagina, r.clone());
        for (const [, ref] of (await r.text()).matchAll(RECURSO)) {
            const u = new URL(ref.replace(/&amp;/g, '&'), new URL(pagina, self.location.origin));
            if (u.origin === self.location.origin && !/^\/(admin|games|studio)\//.test(u.pathname)) enlazados.add(u.pathname + u.search);
        }
    }));
    // addAll falla si UNA URL falla: cada recurso por separado
    await Promise.allSettled([...new Set([...PRECACHE_URLS, ...enlazados])].map(url => cache.add(url).catch(err => {
        console.warn('[SW] No se pudo cachear:', url, err.message);
    })));
}

// ======================================================================
// INSTALL
// ======================================================================
self.addEventListener('install', (event) => {
    console.log('[SW] Instalando v' + CACHE_VERSION);
    event.waitUntil(
        caches.open(CACHE_STATIC).then(precachear).then(() => self.skipWaiting())
    );
});

// ======================================================================
// ACTIVATE: limpiar cachés viejos
// ======================================================================
self.addEventListener('activate', (event) => {
    console.log('[SW] Activando v' + CACHE_VERSION);
    event.waitUntil(
        caches.keys().then((nombres) => {
            return Promise.all(
                nombres
                    // Solo cachés de Lurveta: los juegos (apexgp-*, studio-*) tienen las suyas en este mismo dominio
                    .filter(n => n.startsWith('upgames-') && !n.startsWith(CACHE_VERSION) && n !== CACHE_IMG)
                    .map(n => {
                        console.log('[SW] Borrando caché viejo:', n);
                        return caches.delete(n);
                    })
            );
        }).then(() => self.clients.claim())
    );
});

// ======================================================================
// FETCH: estrategias de caché
// ======================================================================
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // Ignorar non-GET y extensiones
    if (request.method !== 'GET') return;
    if (url.protocol === 'chrome-extension:') return;
    // Panel de administración (datos privados) y juegos con su propio service worker: siempre directo a la red
    if (url.origin === self.location.origin && /^\/(admin|games|studio)\//.test(url.pathname)) return;
    if (request.headers.has('x-admin-token') || request.headers.has('Authorization') || request.headers.has('x-lurveta-session')) return;
    // credentials=include es normal en documentos del mismo origen; no excluir HTML offline.
    if (isApiRequest(url) && request.credentials === 'include') return;
    // Tiempo real y video en vivo: nunca pasar por caché (Socket.IO, HLS)
    if (url.pathname.startsWith('/socket.io/') || /\.(m3u8|m4s|ts)(\?|$)/i.test(url.pathname)) return;
    // Video y audio: el navegador los pide por rangos (Range/206) para avanzar y adelantar; no se guardan en caché
    if (request.destination === 'video' || request.destination === 'audio' || request.headers.has('range') || (/\/video\/upload\//.test(url.pathname) && !/\.(jpe?g|png|webp|gif)$/i.test(url.pathname))) return;
    // Pagos: el SDK de PayPal es dinámico (sesión, riesgo, idioma) → siempre de la red
    if (/(^|\.)(paypal|paypalobjects|mercadopago|mercadolibre|mlstatic|mercadolivre)\.com(\.\w+)?$/i.test(url.hostname)) return;


    // Estrategia 1: API calls → Network first, fallback a cache
    if (isApiRequest(url)) {
        event.respondWith(networkFirstAPI(request));
        return;
    }

    // Estrategia 2: Imágenes externas (cloudinary, etc) → Cache first, refresh en background
    if (isImageRequest(request)) {
        event.respondWith(cacheFirstImages(request));
        return;
    }

    // Estrategia 3: Navegación (HTML) → Network first, fallback a cache, luego offline page
    if (request.mode === 'navigate' || request.destination === 'document') {
        event.respondWith(networkFirstNavigation(request));
        return;
    }

    // Estrategia 4a: JS/CSS PROPIOS CON VERSIÓN (?v=…) → se sirven del caché al instante y se revalidan en segundo
    // plano. Cada despliegue cambia el ?v= en el HTML (que siempre llega de la red), así que el HTML nuevo nunca
    // recibe un JS viejo; antes cada visita esperaba ~35 peticiones a la red antes de pintar.
    if (url.origin === self.location.origin && url.searchParams.has('v') && ['script', 'style'].includes(request.destination)) {
        event.respondWith(staleWhileRevalidateStatic(request, event));
        return;
    }

    // Estrategia 4b: JS/CSS PROPIOS SIN VERSIÓN → Network first (fallback a caché sin conexión).
    // Antes eran cache-first: tras cada despliegue el usuario recibía el HTML
    // nuevo con el script.js VIEJO (botones nuevos sin función, p. ej. Portada).
    if (url.origin === self.location.origin) {
        event.respondWith(networkFirstStatic(request));
        return;
    }

    // Solo recursos estáticos de terceros; las llamadas fetch no reconocidas van a red, nunca a una caché compartida.
    if (!['script','style','font'].includes(request.destination)) return;
    event.respondWith(cacheFirstStale(request));
});

// ======================================================================
// HELPERS
// ======================================================================

function isApiRequest(url) {
    if (url.hostname === 'api.lurveta.com') return true;
    const apiDomains = [
        'up-games-backend',     // Old Render
        'upgames-backend',      // Railway
        'railway.app',
        'onrender.com'
    ];
    return apiDomains.some(d => url.hostname.includes(d));
}

// API: solo se guardan respuestas de rutas PÚBLICAS conocidas (catálogo, fichas, perfiles públicos, comentarios,
// tienda y feed editorial sin sesión). Todo lo demás (saldo, avisos, chats, cobros, admin…) va siempre a la red.
const API_PUBLICA = [/^\/items\/?$/, /^\/items\/[0-9a-f]{24}$/i, /^\/items\/user\/[\w.-]+$/, /^\/usuarios\/(perfil-publico|stats-seguimiento)\/[\w.-]+$/,
    /^\/auth\/users\/public$/, /^\/comentarios\/[0-9a-f]{24}$/i, /^\/tienda\/catalogo$/, /^\/blogs\/comunidad\/(feed|publicaciones\/[0-9a-f]{24})$/i];
function apiPublica(request) {
    if (request.headers.has('Authorization') || request.headers.has('x-admin-token') || request.headers.has('x-lurveta-session') || request.credentials === 'include') return false;
    return API_PUBLICA.some(r => r.test(new URL(request.url).pathname));
}
// El servidor también decide: private/no-store o una cookie en la respuesta → no se guarda
const guardable = response => response.ok && !/private|no-store/i.test(response.headers.get('Cache-Control') || '') && !response.headers.has('Set-Cookie');

function isImageRequest(request) {
    const dest = request.destination;
    return dest === 'image' || /\.(png|jpg|jpeg|gif|webp|svg|avif)$/i.test(request.url);
}

// ---------- Estrategias ----------

async function networkFirstAPI(request) {
    // Peticiones con sesión o de rutas no públicas (saldo, notificaciones, chats…) NUNCA se guardan:
    // en un dispositivo compartido otro usuario podría verlas sin conexión.
    const privada = !apiPublica(request);
    try {
        const response = await fetch(request);
        if (!privada && guardable(response) && request.method === 'GET') {
            const cache = await caches.open(CACHE_API);
            cache.put(request, response.clone()).catch(() => {});
        }
        return response;
    } catch (err) {
        // Sin conexión → devolver del caché si existe (solo públicas)
        const cached = privada ? null : await caches.match(request);
        if (cached) return cached;
        // Respuesta de fallback genérica para que la app no crashee
        return new Response(
            JSON.stringify({ error: 'offline', message: 'Sin conexión. Por favor intenta más tarde.' }),
            { status: 503, headers: { 'Content-Type': 'application/json' } }
        );
    }
}

// Cloudinary: una URL = un archivo que nunca cambia (la versión va en la URL) → se sirve del caché sin volver a bajarlo.
// Se pide en modo CORS: así la respuesta se puede guardar de verdad (una respuesta "opaca" ocupa ~7 MB de cuota en Chrome).
const esCloudinary = url => /(^|\.)res\.cloudinary\.com$/i.test(new URL(url).hostname);
let recortando = null, guardadas = 0;
async function recortarImagenes(cache) {
    if (recortando) return recortando;
    recortando = (async () => {
        const claves = await cache.keys();
        if (claves.length > IMG_MAX) await Promise.all(claves.slice(0, claves.length - IMG_MAX).map(k => cache.delete(k)));
    })().finally(() => { recortando = null; });
    return recortando;
}
async function guardarImagen(request, response) {
    if (!response || !response.ok || response.type === 'opaque') return;
    const tipo = response.headers.get('Content-Type') || '';
    if (tipo && !/^image\//i.test(tipo)) return;
    const cache = await caches.open(CACHE_IMG);
    // Marca de cuándo se guardó (para refrescar las que no son de Cloudinary)
    const h = new Headers(response.headers); h.set('X-UG-Guardada', String(Date.now()));
    const cuerpo = await response.blob();
    await cache.put(request.url, new Response(cuerpo, { status: 200, headers: h }));
    // Recortar cada 25 guardadas (listar 400 entradas en cada imagen era trabajo de sobra)
    if (++guardadas % 25 === 0) recortarImagenes(cache).catch(() => {});
}
async function bajarImagen(request) {
    const url = request.url;
    if (esCloudinary(url) || new URL(url).origin === self.location.origin) {
        try { return await fetch(url, { mode: 'cors', credentials: 'omit' }); } catch (_) { /* cae al pedido normal */ }
    }
    return fetch(request);
}
async function cacheFirstImages(request) {
    const cache = await caches.open(CACHE_IMG);
    const cached = await cache.match(request.url);
    if (cached) {
        const edad = Date.now() - Number(cached.headers.get('X-UG-Guardada') || 0);
        if (!esCloudinary(request.url) && edad > IMG_REVALIDAR)
            bajarImagen(request).then(r => guardarImagen(request, r.clone ? r.clone() : r)).catch(() => {});
        return cached;
    }
    try {
        const response = await bajarImagen(request);
        guardarImagen(request, response.clone()).catch(() => {});
        return response;
    } catch (err) {
        // Placeholder SVG genérico para imágenes que fallan offline
        return new Response(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect fill="#1a1a2e" width="100" height="100"/><text x="50" y="50" text-anchor="middle" fill="#fff" font-size="10">Sin conexión</text></svg>',
            { headers: { 'Content-Type': 'image/svg+xml' } }
        );
    }
}

async function networkFirstNavigation(request) {
    try {
        const response = await fetch(request);
        if (response.ok) {
            const cache = await caches.open(CACHE_RUNTIME);
            cache.put(request, response.clone()).catch(() => {});
        }
        return response;
    } catch (err) {
        // Las páginas son estáticas (los datos llegan por la API): sin conexión vale la copia sin query (/?tab=perfil → /)
        const cached = await caches.match(request) || await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        // Fallback a página offline
        const offline = await caches.match('/public/offline.html');
        if (offline) return offline;
        return new Response('Sin conexión', { status: 503 });
    }
}

async function networkFirstStatic(request) {
    try {
        const response = await fetch(request);
        if (response.ok) {
            const cache = await caches.open(CACHE_STATIC);
            cache.put(request, response.clone()).catch(() => {});
        }
        return response;
    } catch (err) {
        // Primero la versión exacta (?v=) que pide la página; solo si no está, otra copia del mismo archivo
        const cached = await caches.match(request) || await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        return new Response('Sin conexión', { status: 503 });
    }
}

// Versión exacta del caché al instante; la red la actualiza para la próxima visita (si alguien cambió un archivo
// sin subir su ?v=, la copia nueva llega en la siguiente carga). Sin copia, se espera a la red como antes.
async function staleWhileRevalidateStatic(request, event) {
    const cache = await caches.open(CACHE_STATIC);
    const cached = await cache.match(request);
    const red = fetch(request).then(response => {
        if (response.ok) return cache.put(request, response.clone()).then(() => response, () => response);
        return response;
    });
    if (cached) {
        event.waitUntil(red.catch(() => {}));
        return cached;
    }
    try {
        return await red;
    } catch (err) {
        const otra = await caches.match(request, { ignoreSearch: true });
        if (otra) return otra;
        return new Response('Sin conexión', { status: 503 });
    }
}

async function cacheFirstStale(request) {
    const cached = await caches.match(request);
    if (cached) {
        fetch(request).then(async (r) => {
            if (guardable(r)) {
                const cache = await caches.open(CACHE_STATIC);
                cache.put(request, r).catch(() => {});
            }
        }).catch(() => {});
        return cached;
    }

    try {
        const response = await fetch(request);
        if (guardable(response)) {
            const cache = await caches.open(CACHE_STATIC);
            cache.put(request, response.clone()).catch(() => {});
        }
        return response;
    } catch (err) {
        return new Response('Sin conexión', { status: 503 });
    }
}

// ======================================================================
// MESSAGE: comunicación con la page
// ======================================================================
self.addEventListener('message', (event) => {
    if (event.data?.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
    if (event.data?.type === 'CLEAR_CACHE') {
        caches.keys().then(names => {
            return Promise.all(names.filter(n => n.startsWith('upgames-')).map(n => caches.delete(n)));
        }).then(() => {
            event.ports[0]?.postMessage({ ok: true });
        });
    }
    // Cambio de cuenta: la caché de API solo tiene datos públicos, pero se vacía igual (no queda nada de la sesión anterior)
    if (event.data?.type === 'LIMPIAR_API') {
        caches.delete(CACHE_API).then(() => event.ports[0]?.postMessage({ ok: true }));
    }
    if (event.data?.type === 'GET_VERSION') {
        event.ports[0]?.postMessage({ version: CACHE_VERSION });
    }
});

// ======================================================================
// PUSH NOTIFICATIONS — avisos reales aunque Lurveta esté cerrado
// ======================================================================
self.addEventListener('push', (event) => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch (_) { data = { body: event.data && event.data.text() }; }
    event.waitUntil((async () => {
        const ventanas = await clients.matchAll({ type: 'window', includeUncontrolled: true });
        // Lurveta abierto y a la vista → la isla flotante dentro de la app (sin duplicar)
        const abierta = ventanas.find(c => c.visibilityState === 'visible' && new URL(c.url).pathname === '/');
        if (abierta) { abierta.postMessage({ type: 'UG_PUSH', data }); return; }
        const opciones = {
            body: data.body || 'Nueva actividad en Lurveta',
            icon: data.icon || '/public/icons/icon-192.png?v=4',
            badge: data.badge || '/public/icons/insignia-96.png',
            tag: data.tag || 'upgames',
            renotify: true,
            timestamp: Date.now(),
            vibrate: [80, 40, 80],
            data: { url: data.url || '/', id: data.id || '' },
        };
        if (data.image) opciones.image = data.image;
        await self.registration.showNotification(data.title || 'Lurveta', opciones);
        if (self.navigator && 'setAppBadge' in self.navigator) self.navigator.setAppBadge().catch(() => {});
    })());
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = new URL(event.notification.data?.url || '/', self.location.href).href;
    event.waitUntil((async () => {
        const ventanas = await clients.matchAll({ type: 'window', includeUncontrolled: true });
        // Reutilizar una pestaña de Lurveta si hay alguna abierta
        const propia = ventanas.find(c => c.url.startsWith(self.location.origin + '/') &&   // todo el sitio (este código también corre en el registro viejo de /public/)
             !/^\/(admin|games|studio)\//.test(new URL(c.url).pathname));
        if (propia) {
            await propia.focus();
            if ('navigate' in propia) return propia.navigate(url).catch(() => clients.openWindow(url));
        }
        return clients.openWindow(url);
    })());
});
