"""Rasteriza la marca de Lurveta a todos los PNG y JPG que usa la web, sin navegador.
Parte de scripts/marca/logo.py (símbolo y nombre) y de dos fuentes con el texto ya en trazos:
compartir.svg (imagen al compartir, 1200×630) y portada-cuadrada.svg (2048×2048).
Uso: pip install cairosvg pillow && python3 scripts/marca/logo.py && python3 scripts/marca/render.py"""
import io, os, sys
import cairosvg
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from logo import logo, simbolo, cuadro, svg, CAJA_LOGO, CAJA_SIMBOLO, CREMA, AMBAR

R = lambda p: os.path.join(os.path.dirname(__file__), '../..', p)


def png(svg_txt, ancho, alto=None):
    return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=svg_txt.encode(), output_width=ancho, output_height=alto)))


def cuadrado(lado, pct):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {lado} {lado}">{cuadro(lado, pct)}</svg>'


def con_aire(contenido, caja, aire):
    x, y, w, h = caja
    return svg(contenido, (x - aire, y - aire, w + 2 * aire, h + 2 * aire))


# Íconos de la app y de la pestaña: cuadro lleno (el sistema recorta las esquinas), símbolo al 58 %
for n in (48, 72, 96, 144, 192, 512):
    png(cuadrado(512, .58), n).convert('RGB').save(R(f'public/icons/icon-{n}.png'), optimize=True)
png(cuadrado(512, .56), 180).convert('RGB').save(R('public/icons/apple-touch-icon.png'), optimize=True)
# favicon.ico en la raíz: lo que piden por su cuenta los navegadores y varios buscadores (16, 32 y 48 px, cada uno dibujado a su tamaño)
ico = [png(cuadrado(512, .62 if n < 48 else .58), n).convert('RGBA') for n in (48, 32, 16)]
ico[0].save(R('favicon.ico'), format='ICO', sizes=[(48, 48), (32, 32), (16, 16)], append_images=ico[1:])
# Íconos adaptables de Android: todo dentro del círculo seguro del 80 %
for n in (192, 512):
    png(cuadrado(512, .46), n).convert('RGB').save(R(f'public/icons/maskable-{n}.png'), optimize=True)
# Insignia de las notificaciones (Android la pinta de un solo color: solo cuenta la transparencia)
png(con_aire(simbolo('#FFFFFF', '#FFFFFF'), CAJA_SIMBOLO, 6), 96).save(R('public/icons/insignia-96.png'), optimize=True)
# Logo para los correos (los correos no muestran SVG) y para la intro, con fondo transparente
png(con_aire(logo(CREMA, AMBAR), CAJA_LOGO, 4), 640).save(R('public/icons/logo-lurveta-correo.png'), optimize=True)
png(con_aire(logo(CREMA, AMBAR), CAJA_LOGO, 40), 1658).save(R('public/intro/logo.png'), optimize=True)
# Imagen al compartir y portada cuadrada
png(open(R('scripts/marca/compartir.svg')).read(), 1200, 630).convert('RGB').save(R('public/og-upgames.jpg'), quality=90, optimize=True)
png(open(R('scripts/marca/portada-cuadrada.svg')).read(), 2048, 2048).convert('RGB').save(R('public/og-cover.png'), optimize=True)
print('ok')
