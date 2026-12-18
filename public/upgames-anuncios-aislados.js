// Códigos de Adsterra (una sola lista para la página y para el marco). Identificadores, dominios y formatos originales.
window.UG_ANUNCIOS = {
    vertical: { src: 'https://bellnewyork.org/22/3a2de494b19c1fb87df753f008b4708a', key: '3a2de494b19c1fb87df753f008b4708a', ancho: 160, alto: 600 },
    social: { src: 'https://bellnewyork.org/21/1b0c5611d1dc45f25d288db5d96d347b', contenedor: 'container-1b0c5611d1dc45f25d288db5d96d347b', async: true, ancho: 300, alto: 250 },
    'puente-1': { src: 'https://accountut.com/1/32204a1a154b1a348fdd42106443ddaa' },   // popunder
    'puente-2': { src: 'https://bellnewyork.org/14/40859ae82c08051736703f780ad18103' },  // social bar
};
// HTML del anuncio tal como lo da Adsterra; lo escribe el marco con document.write mientras SU documento se carga.
window.ugCodigoAnuncio = function (slot) {
    const a = window.UG_ANUNCIOS[slot];
    if (!a) return '';
    return (a.key ? '<script>atOptions = { key: "' + a.key + '", format: "iframe", height: ' + a.alto + ', width: ' + a.ancho + ', params: {} };<\/script>' : '')
        + '<script ' + (a.async ? 'async fetchpriority="high" ' : '') + 'data-cfasync="false" src="' + a.src + '"><\/script>'
        + (a.contenedor ? '<div id="' + a.contenedor + '"></div>' : '');
};
// Sin token de sesión legible por JavaScript (sin sesión, o sesión en cookie HttpOnly): misma regla que puente.html.
window.ugAnunciosDirectos = function () { try { const t = localStorage.getItem('token'); return !t || /^cookie:[a-f0-9]{32}$/.test(t); } catch (_) { return false; } };

// Marco del anuncio: de origen opaco (separado de la sesión) salvo que no haya ningún token legible que proteger.
window.ugMarcoAnuncio = function (slot, ancho, alto, sinAislar) {
    const marco = document.createElement('iframe');
    marco.title = 'Publicidad';
    marco.src = '/public/anuncio-aislado.html?v=6&slot=' + encodeURIComponent(slot);
    if (!sinAislar) marco.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
    // Solo el origen (https://lurveta.com/): la red de anuncios necesita saber en qué sitio está; nada de la URL de la página.
    marco.referrerPolicy = 'origin';
    // La página es oscura y el marco claro: sin esto Chrome pinta de blanco el marco mientras no hay anuncio.
    marco.style.colorScheme = 'light';
    marco.style.background = 'transparent';
    marco.width = ancho;
    marco.height = alto;
    marco.style.border = '0';
    marco.style.maxWidth = '100%';
    return marco;
};

// Lo que de verdad pasó con cada formato (no es una impresión confirmada: eso solo lo dice el panel del proveedor):
// inaccesible (el proveedor no responde desde esta red) · solicitado · descargado · renderizado · vacio · sin-respuesta · error
window.UG_ESTADO_ANUNCIOS = {};

// ¿Responde el proveedor desde esta red? Un <script> a un host que no contesta deja la página «cargando» hasta que
// el navegador se rinde y no se puede cancelar; esta petición sí (fetch no retiene el evento load y se aborta sola).
const ugSondas = {};
window.ugProveedorResponde = function (origen, ms) {
    return ugSondas[origen] || (ugSondas[origen] = new Promise(function (listo) {
        const c = new AbortController(), t = setTimeout(function () { c.abort(); }, ms || 6000);
        fetch(origen + '/favicon.ico?sonda=1', { mode: 'no-cors', cache: 'no-store', signal: c.signal })
            .then(function () { listo(true); }, function () { listo(false); }).finally(function () { clearTimeout(t); });
    }));
};

// Monta un formato en su hueco sin document.write en la página ni bloquear su carga.
//  · directo (sin token legible): popunder, barra social y nativo son los <script> oficiales en la página;
//    el banner 160×600 usa document.write, así que va en un marco propio del mismo origen.
//  · aislado (token Bearer guardado): banners en marcos de origen opaco; el popunder y la barra social necesitan
//    la página principal y aislados no llegan a mostrarse, así que no se piden.
window.ugMontarAnuncio = function (slot, hueco, directo) {
    const a = window.UG_ANUNCIOS[slot], E = window.UG_ESTADO_ANUNCIOS;
    if (!a || (!directo && !a.ancho)) return;
    window.ugProveedorResponde(new URL(a.src).origin).then(function (responde) {
        if (!responde) { E[slot] = 'inaccesible'; return; }
        E[slot] = 'solicitado';
        if (directo && !a.key) {
            const s = document.createElement('script');
            if (a.async) s.setAttribute('fetchpriority', 'high');
            s.setAttribute('data-cfasync', 'false');
            s.onload = function () { if (E[slot] === 'solicitado') E[slot] = 'descargado'; };
            s.onerror = function () { E[slot] = 'error'; };
            s.src = a.src;
            hueco.appendChild(s);
            if (a.contenedor) {
                const d = document.createElement('div');
                d.id = a.contenedor;
                new MutationObserver(function () { if (d.childElementCount) E[slot] = 'renderizado'; }).observe(d, { childList: true });
                hueco.appendChild(d);
            }
            return;
        }
        const marco = window.ugMarcoAnuncio(slot, a.ancho, a.alto, directo);
        // Sin creativo o sin respuesta: se retira el marco (cancela lo pendiente y no deja un hueco vacío).
        const retirar = function (estado) { clearTimeout(limite); removeEventListener('message', oir); marco.remove(); E[slot] = estado; };
        const oir = function (e) {
            if (e.source !== marco.contentWindow || !e.data || e.data.tipo !== 'ug-anuncio') return;
            if (e.data.estado === 'renderizado') { clearTimeout(limite); E[slot] = 'renderizado'; }
            else if (e.data.estado === 'vacio') retirar('vacio');
        };
        const limite = setTimeout(function () { retirar('sin-respuesta'); }, 12000);
        addEventListener('message', oir);
        hueco.appendChild(marco);
    });
};
