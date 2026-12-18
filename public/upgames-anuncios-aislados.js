// Códigos de Adsterra (una sola lista para la página y para el marco aislado).
window.UG_ANUNCIOS = {
    vertical: { src: 'https://bellnewyork.org/22/3a2de494b19c1fb87df753f008b4708a', key: '3a2de494b19c1fb87df753f008b4708a', ancho: 160, alto: 600 },
    social: { src: 'https://bellnewyork.org/21/1b0c5611d1dc45f25d288db5d96d347b', contenedor: 'container-1b0c5611d1dc45f25d288db5d96d347b', async: true },
    'puente-1': { src: 'https://accountut.com/1/32204a1a154b1a348fdd42106443ddaa' },   // popunder
    'puente-2': { src: 'https://bellnewyork.org/14/40859ae82c08051736703f780ad18103' },  // social bar
};
// HTML del anuncio tal como lo da Adsterra; se escribe con document.write mientras la página se carga.
window.ugCodigoAnuncio = function (slot) {
    const a = window.UG_ANUNCIOS[slot];
    if (!a) return '';
    return (a.contenedor ? '<div id="' + a.contenedor + '"></div>' : '')
        + (a.key ? '<script>atOptions = { key: "' + a.key + '", format: "iframe", height: ' + a.alto + ', width: ' + a.ancho + ', params: {} };<\/script>' : '')
        + '<script ' + (a.async ? 'async ' : '') + 'data-cfasync="false" src="' + a.src + '"><\/script>';
};

// Con sesión iniciada los anuncios se ejecutan en un marco con origen opaco, separado de la sesión.
window.ugMarcoAnuncio = function (slot, ancho, alto) {
    const marco = document.createElement('iframe');
    marco.title = 'Publicidad';
    marco.src = '/public/anuncio-aislado.html?v=4&slot=' + encodeURIComponent(slot);
    marco.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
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

/** Monta cada formato de forma independiente. Los formatos iframe que usan document.write
 * se ejecutan en un documento propio, nunca en el parser del puente. */
window.ugMontarAnuncio = function (host, slot, directos) {
    const a = window.UG_ANUNCIOS[slot];
    if (!a || host.dataset.ugMontado) return;
    host.dataset.ugMontado = '1';
    if (!directos || a.key) {
        const ancho = a.ancho || (a.contenedor ? 300 : 0);
        const alto = a.alto || (a.contenedor ? 250 : 0);
        const marco = ugMarcoAnuncio(slot, ancho, alto);
        if (alto) {
            // Mantener el espacio mientras se solicita el anuncio; si no hay creativo
            // detectable, no dejar al usuario una pantalla de 600px vacía.
            let visto = false;
            const recibir = e => {
                if (e.source !== marco.contentWindow || e.origin !== 'null' ||
                    !e.data || e.data.tipo !== 'ug-anuncio-contenido' || e.data.slot !== slot) return;
                visto = true;
                marco.height = alto;
            };
            window.addEventListener('message', recibir);
            setTimeout(() => { if (!visto) marco.height = 0; }, 8000);
            window.addEventListener('pagehide', () => window.removeEventListener('message', recibir), { once: true });
        }
        host.appendChild(marco);
        return;
    }
    if (a.contenedor) {
        const cont = document.createElement('div');
        cont.id = a.contenedor;
        host.appendChild(cont);
    }
    const script = document.createElement('script');
    script.async = true;
    script.setAttribute('data-cfasync', 'false');
    if (a.contenedor) script.setAttribute('fetchpriority', 'high');
    script.src = a.src;
    script.onerror = () => { console.warn('[puente] anuncio no disponible:', slot); };
    host.appendChild(script);
};
