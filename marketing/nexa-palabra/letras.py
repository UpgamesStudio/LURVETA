"""Saca de la fuente de la app (Outfit 600) el contorno de las letras del video → letras.json. pip install fonttools brotli skia-pathops"""
import io, json, os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont, OverlapMode
from fontTools.pens.basePen import BasePen
aqui = os.path.dirname(os.path.abspath(__file__))
f = instantiateVariableFont(TTFont(os.path.join(aqui, '../../apps/nexa-android/www/orbita/outfit.woff2')), {'wght': 600}, overlap=OverlapMode.REMOVE)
b = io.BytesIO(); f.flavor = None; f.save(b); b.seek(0); f = TTFont(b); g, c, em = f.getGlyphSet(), f.getBestCmap(), f['head'].unitsPerEm

class Trazo(BasePen):
    """Órdenes planas: M x y · L x y · Q cx cy x y"""
    def __init__(s): super().__init__(g); s.d = []
    def pon(s, k, *q): s.d.append([k] + [round(v / em, 4) for p in q for v in p])
    def _moveTo(s, p): s.pon('M', p)
    def _lineTo(s, p): s.pon('L', p)
    def _qCurveToOne(s, a, p): s.pon('Q', a, p)
    def _curveToOne(s, a, b, p): s.pon('C', a, b, p)

sal = {}
for x in sorted(set('Di una palabra.léeme los mensajesrecuérdamelo¿qué tengo al frente?ayudaNexahace el resto.para Android, de Lurveta')):
    p = Trazo(); g[c[ord(x)]].draw(p); sal[x] = {'a': g[c[ord(x)]].width / em, 'd': p.d}
json.dump(sal, open(os.path.join(aqui, 'letras.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(sal), 'letras')
