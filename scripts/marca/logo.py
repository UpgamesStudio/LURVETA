"""Marca de Lurveta («Órbita»): un aro abierto del que sale un punto, y «lurveta» en minúsculas.
Escribe los SVG de public/icons/. El nombre va convertido a trazos (Inter Tight 600, cuerpo 100,
espaciado -0.012 em), así que ni este script ni los SVG necesitan la fuente instalada.
Uso: python3 scripts/marca/logo.py   ·   después: python3 scripts/marca/render.py (PNG y JPG)"""
import os

TINTA, CREMA, AMBAR, AMBAR_OSC, NEGRO = '#07070A', '#F4F1EC', '#F2A65A', '#C9701F', '#16141A'

# Símbolo en una caja de 100: aro (centro 46,56 · radio 29 · trazo 14) abierto arriba a la derecha, y el punto que sale
ARO = 'M74.37 49.97A29 29 0 1 1 52.03 27.63'
PUNTO = (77, 25, 10.5)
# «lurveta» a la derecha del símbolo, línea base en y=89
NOMBRE = 'M131.6 16.2V89H118.7V16.2Z M174.6 66.1V34.4H187.5V89H175V79.3H174.4Q172.6 83.9 168.4 86.8Q164.2 89.7 158 89.7Q152.6 89.7 148.6 87.3Q144.5 84.9 142.2 80.3Q139.9 75.7 139.9 69.2V34.4H152.7V67.2Q152.7 72.3 155.5 75.4Q158.4 78.5 163 78.5Q165.9 78.5 168.5 77.1Q171.2 75.7 172.9 73Q174.6 70.2 174.6 66.1Z M195.7 89V34.4H208.2V43.6H208.8Q210.2 38.8 213.9 36.2Q217.6 33.7 222.2 33.7Q223.3 33.7 224.6 33.8Q226 33.9 226.8 34V45.8Q226 45.5 224.2 45.3Q222.5 45.2 220.9 45.2Q217.3 45.2 214.5 46.7Q211.7 48.2 210.2 50.8Q208.6 53.5 208.6 57V89Z M280.9 34.4 261.4 89H247.2L227.8 34.4H241.5L254.1 75H254.7L267.3 34.4Z M307.1 90.1Q298.9 90.1 292.9 86.6Q287 83.2 283.8 76.9Q280.6 70.6 280.6 62Q280.6 53.6 283.8 47.2Q286.9 40.9 292.7 37.3Q298.5 33.7 306.3 33.7Q311.3 33.7 315.8 35.3Q320.3 36.9 323.8 40.3Q327.3 43.7 329.3 48.9Q331.3 54.1 331.3 61.3V65.3H286.6V56.6H324.9L318.9 59.2Q318.9 54.5 317.5 51.1Q316.1 47.6 313.3 45.7Q310.5 43.7 306.4 43.7Q302.2 43.7 299.3 45.7Q296.4 47.6 294.8 50.9Q293.3 54.2 293.3 58.3V64.3Q293.3 69.3 295.1 72.8Q296.8 76.4 299.9 78.2Q303.1 80.1 307.3 80.1Q310 80.1 312.3 79.3Q314.6 78.5 316.2 76.9Q317.8 75.3 318.7 73L330.7 74.4Q329.6 79.1 326.4 82.7Q323.3 86.2 318.4 88.1Q313.4 90.1 307.1 90.1Z M364.2 34.4V44.4H333V34.4ZM340.6 21.4H353.5V72.6Q353.5 75.8 354.9 77.4Q356.3 78.9 359.4 78.9Q360.2 78.9 361.2 78.7Q362.2 78.6 363.1 78.4L365.3 88.5Q363.2 89.1 361.1 89.4Q359 89.7 356.9 89.7Q349.3 89.7 345 85.7Q340.6 81.7 340.6 74.7Z M385.9 90.1Q380.6 90.1 376.5 88.2Q372.3 86.4 369.9 82.7Q367.5 79 367.5 73.7Q367.5 69.1 369.3 66.1Q371 63 373.9 61.2Q376.9 59.4 380.6 58.5Q384.3 57.5 388.2 57.1Q393.1 56.6 396.1 56.2Q399 55.8 400.4 54.9Q401.7 54 401.7 52.2V51.9Q401.7 48 399.4 45.8Q397 43.6 392.5 43.6Q387.8 43.6 385 45.6Q382.3 47.7 381.3 50.5L369.3 48.8Q370.8 43.8 374 40.4Q377.3 37.1 382 35.4Q386.7 33.7 392.4 33.7Q396.4 33.7 400.3 34.6Q404.2 35.5 407.4 37.7Q410.7 39.8 412.7 43.4Q414.6 47.1 414.6 52.5V89H402.3V81.5H401.9Q400.7 83.7 398.6 85.7Q396.4 87.7 393.3 88.9Q390.1 90.1 385.9 90.1ZM389.1 80.7Q393 80.7 395.9 79.1Q398.7 77.6 400.3 75Q401.8 72.4 401.8 69.4V63Q401.2 63.5 399.8 63.9Q398.4 64.3 396.5 64.7Q394.7 65 393 65.3Q391.3 65.5 390 65.7Q387.1 66.1 384.9 67Q382.6 67.9 381.3 69.4Q379.9 71 379.9 73.5Q379.9 77 382.5 78.8Q385.1 80.7 389.1 80.7Z'
# Cajas ajustadas (sin aire): logo horizontal y símbolo solo
CAJA_LOGO = (10, 14.5, 409.4, 77.5)
CAJA_SIMBOLO = (10, 14.5, 77.5, 77.5)


def simbolo(fg=CREMA, ac=AMBAR):
    return (f'<path d="{ARO}" fill="none" stroke="{fg}" stroke-width="14" stroke-linecap="round"/>'
            f'<circle cx="{PUNTO[0]}" cy="{PUNTO[1]}" r="{PUNTO[2]}" fill="{ac}"/>')


def logo(fg=CREMA, ac=AMBAR):
    return simbolo(fg, ac) + f'<path d="{NOMBRE}" fill="{fg}"/>'


def svg(contenido, caja):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{caja[0]} {caja[1]} {caja[2]} {caja[3]}" role="img" aria-label="Lurveta">'
            f'<title>Lurveta</title>{contenido}</svg>\n')


def cuadro(lado, pct, fondo=TINTA, fg=CREMA, ac=AMBAR, brillo=True):
    """Interior de un SVG cuadrado: fondo, luz ámbar arriba y el símbolo centrado ocupando pct del lado."""
    s = lado * pct / 77.5
    ox, oy = (lado - 77.5 * s) / 2 - 10 * s, (lado - 77.5 * s) / 2 - 14.5 * s
    luz = ('<radialGradient id="luz" cx="50%" cy="-10%" r="95%"><stop offset="0" stop-color="#F28C46" stop-opacity=".36"/>'
           '<stop offset="1" stop-color="#F28C46" stop-opacity="0"/></radialGradient>'
           f'<rect width="{lado}" height="{lado}" fill="url(#luz)"/>') if brillo else ''
    return (f'<rect width="{lado}" height="{lado}" fill="{fondo}"/>{luz}'
            f'<g transform="translate({ox:.3f} {oy:.3f}) scale({s:.5f})">{simbolo(fg, ac)}</g>')


ARCHIVOS = {
    'logo-lurveta.svg': lambda: svg(logo(CREMA, AMBAR), CAJA_LOGO),              # sobre fondo oscuro
    'logo-lurveta-claro.svg': lambda: svg(logo(NEGRO, AMBAR_OSC), CAJA_LOGO),    # sobre fondo claro
    'simbolo-lurveta.svg': lambda: svg(simbolo(CREMA, AMBAR), CAJA_SIMBOLO),
    'simbolo-lurveta-claro.svg': lambda: svg(simbolo(NEGRO, AMBAR_OSC), CAJA_SIMBOLO),
}

if __name__ == '__main__':
    destino = os.path.join(os.path.dirname(__file__), '../../public/icons')
    for nombre, hacer in ARCHIVOS.items():
        open(os.path.join(destino, nombre), 'w').write(hacer()); print('ok', nombre)
