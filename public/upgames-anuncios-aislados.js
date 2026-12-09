// Los anuncios se ejecutan en un marco con origen opaco, separado de la sesión.
window.ugMarcoAnuncio = function (slot, ancho, alto) {
    const marco = document.createElement('iframe');
    marco.title = 'Publicidad';
    marco.src = '/public/anuncio-aislado.html?v=2&slot=' + encodeURIComponent(slot);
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
