"""Las escenas de «Ya voy». Cada una construye su decorado y devuelve anima(t), que posa todo en el segundo t (la llama rodar.py)."""
import json, wave, os
from taller import *
AQUI = os.path.dirname(os.path.abspath(__file__)); G = json.load(open(os.path.join(AQUI, 'guion.json')))
G['inicio'] = {e: sum(G['dur'][x] for x in G['orden'][:i]) for i, e in enumerate(G['orden'])}; G['voces'] = {k: G['inicio'][e] + t for k, (e, t) in G['voz'].items()}
APP = os.path.join(AQUI, '..', 'nexa-futuro', 'tomas')
def S(a, b, t): x = min(1, max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x)
def L(a, b, k): return tuple(x + (y - x) * k for x, y in zip(a, b)) if isinstance(a, tuple) else a + (b - a) * k
def salta(a, b, t): x = min(1, max(0, (t - a) / (b - a))); return 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2      # llega, se pasa un poco y vuelve
RAD = math.radians

# ── voz → boca ──
_V = {}
def _voz(k):
    if k not in _V:
        w = wave.open(os.path.join(AQUI, 'voces', k + '.wav')); x = np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768; n = 4000; R, C = [], []
        for i in range(0, len(x), n):
            q = x[i:i + n]; R.append(np.sqrt((q ** 2).mean())); f = np.abs(np.fft.rfft(q * np.hanning(len(q)))); C.append((f * np.arange(len(f))).sum() / max(1e-6, f.sum()) * 48000 / len(q))
        _V[k] = np.array(R) / max(R), np.array(C)
    return _V[k]
def boca(esc, quien, t, feliz=.06, ancho=.20):
    """Forma de la boca de quien habla en el segundo t de la escena."""
    for k, ini in G['voces'].items():
        u = ini - G['inicio'][esc]
        if not k.startswith(quien): continue
        r, c = _voz(k); i = int((t - u) * 12 + .01)
        if t >= u - .01 and i < len(r):
            a = min(1, max(0, (float(r[i]) - .10) * 1.05)); return (a * .85, ancho * (.62 + .5 * min(1, float(c[i]) / 3200)), feliz * .7)
    return (0, ancho * 1.1, feliz)
def parpadeo(t, cada=2.3, fase=.4): x = (t + fase) % cada; return .05 if x < .09 else .5 if x < .17 else 1

# ── cosas ──
def planta(pos, h=.16, maceta='c8553d', n=9, tono='4f8f4a'):
    e = vacio(None, pos); torno([(.055, 0), (.062, .03), (.075, .10), (.082, .10), (.082, .122), (.066, .122), (.06, .10)], mat(maceta), e, n=28); bola(mat('5b3b28'), (0, 0, .10), (.064, .064, .012), e)
    for i in range(n): a = i * 2.4; r = .05 + .06 * AZAR.random(); z = .11 + h * (.5 + .6 * AZAR.random()); tubo([(0, 0, .1), (math.cos(a) * r * .4, math.sin(a) * r * .4, z * .8), (math.cos(a) * r, math.sin(a) * r, z)], .005, mat('3f7a3f'), e, res=2); o = bola(mat(tono), (math.cos(a) * r, math.sin(a) * r, z), (.036, .018, .05), e, rot=(.5 * math.sin(a), .5 * math.cos(a), a), n=12)
    return e
def arbol(pos, esc=1, tono='6aa35a'):
    e = vacio(None, pos); e.scale = (esc,) * 3; tubo([(0, 0, 0), (.01, 0, .3), (0, 0, .55)], [.05, .035, .03], mat('7a5236'), e)
    for i in range(9): a = i * 2.4; bola(mat(tono if i % 2 else '7fb566'), (math.cos(a) * .15 * (i > 0), math.sin(a) * .15 * (i > 0), .62 + .16 * (i % 3) * .8), .17 - .012 * (i % 3), e, n=16, bulto=.10)
def frasco(pos, color, h=.13, r=.045): e = vacio(None, pos); torno([(r, 0), (r * 1.05, .01), (r * 1.05, h * .8), (r * .8, h * .92), (r * .8, h)], mat(color, 'liso', .35), e, n=28); torno([(r * .9, h * .96), (r * .9, h * 1.12), (.002, h * 1.14)], mat('b5824f', 'madera'), e, n=24)
def taza(pos, color, r=.042): e = vacio(None, pos); torno([(.002, .004), (r * .8, .004), (r, .03), (r, .075), (r * .88, .075), (r * .86, .03), (.002, .02)], mat(color, 'liso', .3), e, n=32); tubo([(r * .95, 0, .062), (r * 1.6, 0, .055), (r * 1.55, 0, .025), (r * .9, 0, .018)], .009, mat(color, 'liso', .3), e); return e
def cuadro(pos, tam, dibuja, padre=None, rot=(0, 0, 0), marco='b5824f'):
    e = vacio(padre, pos); e.rotation_euler = rot; w, h = tam
    if marco: caja(mat(marco, 'madera'), (0, 0, 0), (w + .03, .018, h + .03), e, bisel=.007)
    caja(mat('fdf8ec', 'tela'), (0, -.006, 0), (w, .012, h), e, bisel=.003); dibuja(e, w, h); return e
def dibujo_casa(e, w, h):      # el dibujo de Lucía: dos figuras de la mano y un sol
    m = lambda c: mat(c); y = -.015; bola(m('f4c542'), (w * .30, y, h * .30), (.022, .004, .022), e, n=12)
    for i in range(7): a = i * .9; tubo([(w * .30 + math.cos(a) * .028, y, h * .30 + math.sin(a) * .028), (w * .30 + math.cos(a) * .042, y, h * .30 + math.sin(a) * .042)], .0025, m('f4c542'), e, res=2)
    for x, k, c, p in ((-.22, 1.15, '3a9d94', 'e9e6e1'), (.10, .8, 'f2b632', '2a1a14')):
        X = x * w; z0 = -h * .34; tubo([(X, y, z0 + .015), (X, y, z0 + .075 * k)], [.016 * k, .008], m(c), e, res=2); bola(m('cf9068'), (X, y, z0 + .098 * k), (.016 * k, .005, .016 * k), e, n=12); bola(m(p), (X, y + .001, z0 + .108 * k), (.018 * k, .005, .012 * k), e, n=12)
    tubo([(-.22 * w, y, -h * .16), (-.06 * w, y, -h * .20), (.10 * w, y, -h * .18)], .003, m('cf9068'), e, res=2); tubo([(-w * .45, y, -h * .36), (0, y, -h * .345), (w * .45, y, -h * .36)], .004, m('6aa35a'), e, res=2)
def foto_nina(e, w, h): y = -.014; bola(mat('9fd0e8'), (0, y + .004, 0), (w * .48, .003, h * .48), e, n=12); bola(mat('f2b632'), (0, y, -h * .36), (.036, .006, .03), e, n=12); bola(mat('c4814f'), (0, y - .002, 0), (.030, .008, .031), e, n=16); bola(mat('2a1a14'), (0, y, .012), (.034, .007, .026), e, n=14); [bola(mat('2a1a14'), (l * .038, y, .0), (.011, .006, .018), e, n=10) for l in (-1, 1)]; [bola(mat('241510', 'liso'), (l * .011, y - .010, .0), .0035, e, n=8) for l in (-1, 1)]; tubo([(-.010, y - .010, -.012), (0, y - .011, -.017), (.010, y - .010, -.012)], .0022, mat('b0524c'), e, res=2)
def bolso(padre): torno([(.07, -.09), (.095, -.07), (.10, .0), (.085, .055), (.07, .06)], mat('b5473c', 'barro'), padre, n=36).scale = (1, .55, 1); tubo([(-.07, 0, .05), (-.05, 0, .15), (.05, 0, .15), (.07, 0, .05)], .009, mat('8c3329'), padre); bola(mat('f4c542', 'metal', .3), (0, -.05, .045), .014, padre)
def pastel(padre, velas=0, prende=False):
    torno([(.002, 0), (.20, 0), (.20, .012), (.03, .012)], mat('fbf6ec', 'liso', .3), padre, n=48); torno([(.155, .012), (.16, .02), (.16, .115), (.15, .125), (.002, .125)], mat('f6b9c4'), padre, n=60); torno([(.10, .125), (.104, .13), (.104, .20), (.096, .21), (.002, .21)], mat('fdf6e8'), padre, n=48)
    for i in range(18): a = i / 18 * 6.283; bola(mat('fdfbf6'), (.158 * math.cos(a), .158 * math.sin(a), .022), .021, padre, n=12); bola(mat('fdfbf6'), (.150 * math.cos(a), .150 * math.sin(a), .125), .015, padre, n=10)
    for i in range(12): a = i / 12 * 6.283; bola(mat('e2556a'), (.092 * math.cos(a), .092 * math.sin(a), .213), .014, padre, n=12); tubo([(.105 * math.cos(a), .105 * math.sin(a), .205), (.112 * math.cos(a + .05), .112 * math.sin(a + .05), .165 + .015 * (i % 3))], .010, mat('f6b9c4'), padre, res=3)
    ll = []
    for i in range(velas): a = i / velas * 6.283 + .4; x, y = .052 * math.cos(a), .052 * math.sin(a); tubo([(x, y, .205), (x, y, .285)], .0065, mat(('4a7fc1', 'f2b632', '3a9d94')[i % 3], 'liso'), padre, res=3); ll.append(bola(mat('ffb03a', 'luz', .5, 14), (x, y, .308), (.0085, .0085, .018), padre, n=10))
    return ll
def caja_pastel(padre): caja(mat('f2a7b5', 'barro'), (0, 0, .09), (.30, .30, .18), padre, bisel=.012); caja(mat('f7c4cd', 'barro'), (0, 0, .185), (.315, .315, .035), padre, bisel=.01); r = mat('fdfbf6', 'liso', .4); caja(r, (0, 0, .101), (.035, .322, .206), padre, bisel=.004); caja(r, (0, 0, .101), (.322, .035, .206), padre, bisel=.004); [tubo([(0, 0, .208), (l * .05, -.02, .265), (l * .10, 0, .235), (l * .05, .02, .215), (0, 0, .208)], .014, r, padre) for l in (-1, 1)]; bola(r, (0, 0, .215), .022, padre)
def billete(padre):
    """El mismo billete de muestra que enseña la app."""
    v, f = [], []; n = 10
    for i in range(n + 1): x = -.115 + .23 * i / n; z = .010 * math.sin(i / n * math.pi); v += [(x, z, -.052), (x, z, .052)]
    f = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)]; im = os.path.join(AQUI, 'papel', 'billete.png'); m = mat('a78bda', 'tela'); o = mete(malla(v, f, [(i // 2 / n, i % 2) for i in range(2 * n + 2)]), None, padre); q = bpy.data.materials.new('billete'); q.use_nodes = True; t = q.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(im, check_existing=True); q.node_tree.links.new(t.outputs[0], q.node_tree.nodes['Principled BSDF'].inputs[0]); q.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .8; o.data.materials.append(q); s = o.modifiers.new('g', 'SOLIDIFY'); s.thickness = .002; return o
class Pantalla:
    """La pantalla del teléfono: cuadros reales de la app (nexa-futuro/capturar.js)."""
    def __init__(s, o, luz=1.5): Pantalla.puesta = s; s.o = o; s.m = bpy.data.materials.new('pantalla'); s.m.use_nodes = True; N = s.m.node_tree.nodes; b = N['Principled BSDF']; b.inputs[0].default_value = (0, 0, 0, 1); b.inputs['Roughness'].default_value = .22; s.t = N.new('ShaderNodeTexImage'); s.m.node_tree.links.new(s.t.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = luz; o.data.materials.clear(); o.data.materials.append(s.m); s.i = None
    def pon(s, toma, n):
        f = os.path.join(APP, toma, f'{int(n):05d}.jpg'); v = s.i; s.i = bpy.data.images.load(f, check_existing=True); s.t.image = s.i
        s.va = f'{toma}/{int(n):05d}.jpg'
        if v and v != s.i: bpy.data.images.remove(v)
def suelo_damas(x0, x1, y0, y1, a, b, q=.24):
    nx, ny = round((x1 - x0) / q), round((y1 - y0) / q)
    for c, col in enumerate((a, b)):
        v, f = [], []
        for i in range(nx):
            for j in range(ny):
                if (i + j) % 2 == c: k = len(v); g = .004; X, Y = x0 + i * q, y0 + j * q; v += [(X + g, Y + g, 0), (X + q - g, Y + g, 0), (X + q - g, Y + q - g, 0), (X + g, Y + q - g, 0)]; f.append((k, k + 1, k + 2, k + 3))
        mete(malla(v, f), mat(col, 'barro', .42), liso=False)
    caja(mat('b9ab95'), ((x0 + x1) / 2, (y0 + y1) / 2, -.03), (x1 - x0, y1 - y0, .055), bisel=0)
def guirnalda(a, b, n=9, cae=.12, cols=('e2556a', 'f2b632', '3a9d94', '4a7fc1', 'f08fa6')):
    a, b = Vector(a), Vector(b); p = lambda q: a.lerp(b, q) - Vector((0, 0, cae * 4 * q * (1 - q))); tubo([p(q) for q in np.linspace(0, 1, 13)], .006, mat('fbf6ec'), res=2)
    for i in range(n): q = (i + .5) / n; c = p(q); w = .055; v = [(-w, 0, 0), (w, 0, 0), (0, 0, -.13)]; o = mete(malla(v, [(0, 1, 2)]), mat(cols[i % len(cols)], 'tela'), None, c); o.rotation_euler = (AZAR.uniform(-.15, .15), 0, math.atan2(b.y - a.y, b.x - a.x)); s = o.modifiers.new('g', 'SOLIDIFY'); s.thickness = .008
def globo(pos, color, r=.14): bola(mat(color, 'liso', .22), pos, (r, r, r * 1.2), n=24); x, y, z = pos; bola(mat(color, 'liso', .22), (x, y, z - r * 1.22), (.018, .018, .014), n=8); tubo([(x, y, z - r * 1.23), (x + .02, y, z - r * 2.2), (x - .01, y, z - r * 3.6)], .003, mat('fbf6ec'), res=2)

# ── cocina ──
def cocina():
    cielo('cfe3f5', .55); area((-2.3, -1.5, 2.5), (.1, 0, .9), 1.1, 120, 'fff0d8'); area((2.0, -1.8, 1.5), (0, 0, 1), 1.6, 26, 'cfe0ff'); area((-.45, 1.9, 1.9), (-.1, 0, .9), .8, 38, 'fff3dc')
    suelo_damas(-1.92, 1.92, -1.92, 1.2, 'f3ead8', '8fc7b5'); Y = 1.15; cre = mat('fbe6b8', 'barro', .85)
    vx, vz, vw, vh = -.42, 1.34, .74, .72      # la pared, con el hueco de la ventana
    for x0, x1, z0, z1 in ((-2, vx - vw / 2, .62, 2.6), (vx + vw / 2, 2, .62, 2.6), (vx - vw / 2, vx + vw / 2, .62, vz - vh / 2), (vx - vw / 2, vx + vw / 2, vz + vh / 2, 2.6)): caja(cre, ((x0 + x1) / 2, Y + .05, (z0 + z1) / 2), (x1 - x0, .1, z1 - z0), bisel=0)
    for i in range(26):        # azulejos
        for j in range(3): caja(mat(('fdfaf2', 'f4f7f2', 'eaf3ee')[AZAR.randrange(3)], 'liso', .3), (-1.92 + i * .152, Y - .008, .70 + j * .125), (.146, .02, .119), bisel=.006, seg=2)
    for x in np.arange(-1.85, 1.9, .235):       # papel de pared con florecitas
        for j, z in enumerate(np.arange(1.18, 2.5, .2)):
            X = x + (.118 if j % 2 else 0)
            if abs(X - vx) < vw / 2 + .08 and abs(z - vz) < vh / 2 + .08: continue
            bola(mat('f0a48f'), (X, Y - .002, z), (.015, .006, .015), n=8); [bola(mat('8bb98a'), (X + l * .018, Y - .001, z - .016), (.011, .005, .006), rot=(0, l * .6, 0), n=8) for l in (-1, 1)]
    bl = mat('fdfaf2', 'barro', .5)
    for x, z, w, h in ((vx, vz + vh / 2, vw + .1, .06), (vx, vz - vh / 2, vw + .16, .06), (vx - vw / 2, vz, .06, vh), (vx + vw / 2, vz, .06, vh), (vx, vz, .03, vh), (vx, vz + .05, vw, .03)): caja(bl, (x, Y - .01, z), (w, .12, h), bisel=.012)
    caja(mat('a9d8ef', 'luz', .5, 1.15), (vx, Y + 1.6, vz + .3), (4, .02, 3), bisel=0); [bola(mat('ffffff', 'luz', .5, 1.3), (vx + x, Y + 1.5, vz + z), (r, .05, r * .55), n=12) for x, z, r in ((-.32, .34, .15), (-.18, .38, .13), (.3, .22, .12), (.42, .25, .10))]; bola(mat('8cc07a'), (vx - .4, Y + 1.2, vz - 1.02), (1.1, .5, .75)); bola(mat('77ae69'), (vx + .8, Y + 1.3, vz - 1.05), (.9, .5, .85)); arbol((vx + .24, Y + .75, vz - .75), .8)
    for l in (-1, 1): tubo([(vx + l * .40, Y - .08, vz + .39), (vx + l * .39, Y - .09, vz + .1), (vx + l * .43, Y - .08, vz - .2), (vx + l * .41, Y - .08, vz - .42)], [.05, .062, .04, .055], mat('f08f7a', 'tela'))
    for l in (-1, 1): [tubo([(vx + l * (.40 - k * .05), Y - .075, vz + .39), (vx + l * (.36 - k * .06), Y - .08, vz + .1), (vx + l * (.42 - k * .02), Y - .07, vz - .18), (vx + l * (.40 - k * .04), Y - .07, vz - .42)], [.03, .04, .025, .04], mat('f4a08c', 'tela')) for k in (1, 2)]
    tubo([(vx - .5, Y - .08, vz + .42), (vx + .5, Y - .08, vz + .42)], .012, mat('b5824f', 'madera')); planta((vx - .22, Y - .08, vz - .33), .13); planta((vx + .2, Y - .08, vz - .33), .10, '4a7fc1', 7, '7fb566')
    # mesón, estufa y nevera
    mb = mat('7fbfb0', 'barro', .5); caja(mb, (-.52, .86, .30), (2.3, .5, .6), bisel=.015); caja(mat('e9d3ae', 'madera'), (-.52, .845, .625), (2.36, .56, .05), bisel=.014)
    for i in range(5): x = -1.44 + i * .46; caja(mat('95cfc1', 'barro', .5), (x, .602, .29), (.40, .025, .46), bisel=.012); bola(mat('f4c542', 'metal', .3), (x + (.13 if i % 2 else -.13), .58, .36), .017, n=10)
    caja(mat('3b3f46', 'liso', .3), (-1.05, .84, .66), (.44, .42, .025), bisel=.01); o = vacio(None, (-1.12, .84, .675)); torno([(.09, 0), (.115, .03), (.11, .10), (.06, .15), (.05, .155), (.002, .16)], mat('d9475b', 'liso', .22), o, n=40); bola(mat('2a2420', 'liso'), (0, 0, .175), .018, o); tubo([(-.08, 0, .13), (-.06, 0, .22), (.06, 0, .22), (.08, 0, .13)], .012, mat('2a2420', 'liso'), o); tubo([(.10, 0, .05), (.15, 0, .09), (.18, 0, .14)], [.026, .018, .014], mat('d9475b', 'liso', .22), o)
    n = mat('f7f1e3', 'liso', .28); caja(mat('e2556a', 'liso', .28), (1.12, .84, .62), (.62, .56, 1.24), bisel=.07, seg=6); caja(mat('ea6a7d', 'liso', .28), (1.12, .555, .42), (.58, .03, .76), bisel=.05); caja(mat('ea6a7d', 'liso', .28), (1.12, .555, 1.02), (.58, .03, .36), bisel=.05); [tubo([(.89, .53, z - h), (.89, .515, z), (.89, .53, z + h)], .012, mat('e8e8ea', 'metal', .25)) for z, h in ((.62, .09), (1.0, .07))]
    cuadro((1.13, .535, .52), (.20, .24), dibujo_casa, marco=None, rot=(0, .06, 0)); cuadro((1.24, .535, 1.03), (.15, .12), dibujo_casa, marco=None, rot=(0, -.08, 0)); [bola(mat(c, 'liso'), p, .016, n=10) for c, p in (('4a7fc1', (1.13, .52, .63)), ('f4c542', (1.24, .52, 1.08)), ('3a9d94', (1.02, .53, 1.10)))]; frasco((1.0, .8, 1.24), 'f2b632', .16, .06); planta((1.26, .8, 1.24), .15, '4a7fc1')
    # repisa
    caja(mat('b5824f', 'madera'), (.38, Y - .10, 1.47), (.62, .18, .03), bisel=.008); [frasco((.16 + i * .115, Y - .10, 1.485), c, h, r) for i, (c, h, r) in enumerate((('f3d9a0', .15, .045), ('d98a5b', .12, .042), ('b7d08c', .16, .046)))]; cuadro((.57, Y - .09, 1.58), (.12, .15), foto_nina, rot=(-.12, 0, 0)); cuadro((.42, Y - .0, 1.98), (.30, .22), dibujo_casa)
    for i, c in enumerate(('f08fa6', '4a7fc1', 'f2b632')): tubo([(.22 + i * .14, Y - .1, 1.455), (.22 + i * .14, Y - .1, 1.42)], .004, mat('e8e8ea', 'metal')); taza((.22 + i * .14, Y - .1, 1.345), c)
    frasco((.18, .86, .65), 'fbf6ec', .15, .05); taza((-.12, .80, .65), 'f2b632'); caja(mat('d9a878', 'madera'), (-.55, 1.03, .80), (.26, .03, .30), rot=(-.12, 0, 0), bisel=.02)
    [bola(mat(c, 'liso', .35), (.44 + x, .80 + y, .70 + z), .048, n=16, bulto=.03) for c, x, y, z in (('d9475b', 0, 0, 0), ('f2b632', .09, .03, 0), ('6aa35a', .04, -.06, 0), ('d9475b', .045, .0, .07))]; torno([(.05, 0), (.13, .03), (.155, .07), (.145, .07), (.12, .035), (.002, .015)], mat('4a7fc1', 'liso', .3), None, (.485, .80, .65), n=40)
    tubo([(.0, -.15, 2.6), (.0, -.15, 2.05)], .006, mat('3b3f46')); torno([(.17, 0), (.14, .06), (.06, .13), (.02, .15)], mat('f2b632', 'liso', .3), None, (0, -.15, 1.93), gordo=.006)
def mesa(x, y, r=.42, h=.62):
    torno([(r * 1.02, h - .20), (r * 1.03, h - .05), (r * .99, h - .004), (r * .8, h), (.002, h)], mat('fdfaf2', 'tela', .9), None, (x, y, 0), n=120, onda=.05, k=13); torno([(r * 1.045, h - .205), (r * 1.045, h - .19)], mat('d9475b', 'tela'), None, (x, y, 0), n=120, onda=.05, k=13, gordo=.006)
    for i in range(10): a = i * .628; bola(mat('d9475b'), (x + r * .72 * math.cos(a), y + r * .72 * math.sin(a), h + .001), (.022, .022, .004), n=10)
    tubo([(x, y, 0), (x, y, h - .1)], .05, mat('b5824f', 'madera')); torno([(.2, 0), (.18, .03), (.05, .06)], mat('b5824f', 'madera'), None, (x, y, 0))

def lee(V):       # 1 · cocina: acerca y aleja el teléfono, no alcanza a leer
    cocina(); a = abuela(); tel, p = telefono(); P = Pantalla(p, 1.2)
    def anima(t):
        P.pon('leer', 95); k = .5 - .5 * math.cos(min(t, 3.6) * 1.75); lejos = S(3.7, 4.3, t)
        d = L(-.36, -.47, k); m = (-.17 + .015 * math.sin(t * 3), d, 1.0 + .015 * k); q = L((62, 38, -20), (66, 30, -14), k)
        gaf = S(.7, 1.1, t) * (1 - S(3.3, 3.8, t)); d2 = L((.30, -.10, .66), (.262, -.235, 1.155), gaf)
        a.pose((0, .05, 0), giro=6 - 2 * k, inclina=6 * (1 - k) - 1, cab=(9 - 12 * k + 4 * lejos, -9 + 3 * math.sin(t * 2.1), 5 * math.sin(t * 1.3)), ojos=L(.55, .95, S(3.8, 4.1, t)) * parpadeo(t, 1.9), mira=(-7, -8 + 14 * lejos), boca=boca('lee', 'e', t, -.05 - .03 * lejos, .17), cejas=(.35 + .4 * lejos, -.9), manos=[((m[0] - .052, m[1] + .03, m[2] - .085), q), (d2, (70, 20, 24))], dedos=(1, 0), respira=math.sin(t * 4))
        tel.location = m; tel.rotation_euler = (RAD(-12 + 5 * k), RAD(3), math.pi - RAD(14))
        z = S(0, 5, t); camara(L((.30, -3.5, 1.30), (.22, -3.05, 1.27), z) if V else L((.45, -3.3, 1.30), (.36, -2.95, 1.27), z), (-.02, 0, 1.12 if V else 1.13), 62 if V else 52, foco=(0, -.2, 1.13), f=.9, vertical=V)
    return anima
def borroso(V):   # 2 · lo que ella ve: la pantalla desenfocada
    cocina(); tel, p = telefono(); P = Pantalla(p, 1.6); a = abuela()
    def anima(t):
        P.pon('leer', 95); w = math.sin(t * 5) * .006; m = (.0 + w, -.55, 1.0 + .006 * math.sin(t * 7)); tel.location = m; tel.rotation_euler = (RAD(-6), RAD(2 + 2 * math.sin(t * 3)), 0)
        a.pose((-.06, -.62 + .30, -.28), giro=0, manos=[((m[0] - .075, m[1] + .012, m[2] - .10), (92, 60, 0)), None], dedos=(1, 0)); a.raiz.scale = (1, 1, 1)
        for o in a.raiz.children_recursive: o.hide_render = True
        a.brazos[1].hide_render = True
        for o in a.manos[1][0].children_recursive: o.hide_render = True
        f = L(.50, .74, .5 - .5 * math.cos(t * 3.4)); camara((0, -1.35, 1.03), (0, 0, .99 if V else 1.0), 62 if V else 40, foco=(0, -1.35 + f, 1.0), f=.30, vertical=V)
    return anima
def pide(V):      # 3 · deja el teléfono en la mesa y le habla
    cocina(); mesa(-.18, -.42); a = abuela(); tel, p = telefono(); P = Pantalla(p, 1.5); frasco((-.42, -.36, .62), 'f08fa6', .15, .055); taza((.0, -.62, .62), '4a7fc1')
    def anima(t):
        baja = S(0, .75, t); suelta = S(.85, 1.25, t); P.pon('abuela', max(0, min(63, (t - 1.35) * 32))); fin = Vector((-.36, -.44, .747)); m = Vector((-.05, -.38, 1.0)).lerp(fin, baja); tel.location = m; tel.rotation_euler = (RAD(L(-20, -16, baja)), 0, RAD(L(110, 48, baja)))
        mano = m + Vector((.075, .01, -.02)); fuera = Vector((.06, -.20, .80)); h = mano.lerp(fuera, suelta)
        a.pose((.17, .02, 0), giro=L(-6, -24, baja), inclina=L(4, 11, S(.9, 1.4, t)), cab=(4 + 4 * S(1, 1.4, t), L(-6, -8, baja), -7 * S(1.2, 1.6, t)), ojos=parpadeo(t, 2.6, 1.9), mira=(-10, -14), boca=boca('pide', 'e', t, .10, .20), cejas=(.45, -.4), manos=[(h, L((68, 40, -50), (64, 0, -50), suelta)), ((.28, -.22, .76), (50, 20, 5))], dedos=(1 if suelta < .4 else 0, 0), codo=(None, (.35, .3, -1)), respira=math.sin(t * 4))
        z = S(0, 4, t); camara(L((-.55, -3.6, 1.30), (-.50, -3.2, 1.24), z) if V else L((-.60, -3.3, 1.28), (-.55, -3.0, 1.22), z), (-.02 if V else -.05, 0, .98 if V else 1.02), 52 if V else 41, foco=(0, -.2, 1.0), f=1.1, vertical=V)
    return anima
def oye(V):       # 4 · la pantalla real: Nexa lee el mensaje de Lucía
    cocina(); mesa(-.18, -.42); a = abuela(); tel, p = telefono(); P = Pantalla(p, 1.7); frasco((-.22, -.24, .62), 'f08fa6', .15, .055); taza((.02, -.50, .62), '4a7fc1'); tel.location = (-.18, -.40, .747); tel.rotation_euler = (RAD(-14), 0, RAD(6))
    def anima(t):
        P.pon('abuela', 74 if t < .1 else min(134, 80 + t * 12)); a.pose((.42, .42, 0), giro=-28, cab=(8, -8, 4), ojos=parpadeo(t), mira=(-12, -20), cejas=(.5 + .4 * S(1.6, 2.2, t), -.3), boca=(0, .2, L(.02, .10, S(1.6, 2.4, t))), manos=[((.26, .16, .78), (60, 0, -20)), ((.32, .13, .80), (60, 0, 20))])
        camara((-.225, -1.20, .845), (-.165 if V else -.06, -.1, .70 if V else .745), 66 if V else 42, foco=(-.18, -.41, .76), f=1.0, vertical=V)
    return anima
def claro(V):     # 5 · se le ilumina la cara
    cocina(); a = abuela(); tel, p = telefono(); tel.location = (0, 0, -3)
    def anima(t):
        j = S(.05, .4, t); e = salta(.1, .5, t); br = abs(math.sin(max(0, t - .3) * 5.2)) * .02 * (t < 3); w = S(2.6, 3.0, t); jun = .03 * math.sin(t * 9) * (t > 2.7)
        a.pose((0, .05, br), giro=4 + 3 * math.sin(t * 2.2), inclina=-3 * e, lado=3 * math.sin(t * 2.6), cab=(-4 * e, -6 + 6 * math.sin(t * 2), 7 * math.sin(t * 2.4)), ojos=min(1.08, .7 + .4 * e) * parpadeo(t, 2.5, 1.2), mira=(-3, -2), boca=boca('claro', 'e', t, .11, .235), cejas=(.4 + .6 * e, -.25), manos=[((-.13 - .02 * j + jun, -.26, L(.66, .775, j)), (74, 12, -34)), ((.13 + .02 * j - jun, -.26, L(.66, .775, j)), (74, -12, 34))], respira=math.sin(t * 5))
        z = S(0, 4, t); camara(L((.25, -3.3, 1.26), (.12, -2.75, 1.22), z) if V else L((.35, -3.1, 1.25), (.2, -2.7, 1.22), z), (0, 0, 1.12), 62 if V else 52, foco=(0, -.2, 1.13), f=.9, vertical=V)
    return anima

# ── calle ──
def fachada(x, w, h, color, puerta, zoc, y=.9, puer=0):
    caja(mat(color, 'barro', .85), (x, y + .2, h / 2), (w - .01, .4, h), bisel=.012); caja(mat(zoc, 'barro', .8), (x, y - .005, .13), (w - .01, .03, .26), bisel=.008); caja(mat('fdfaf2'), (x, y - .02, h - .03), (w + .02, .1, .07), bisel=.015)
    for i in range(int(w / .10) + 1): bola(mat('c8653f'), (x - w / 2 + .05 + i * .10, y - .01, h + .05), (.056, .16, .05), n=10)
    px = x + puer * w * .24; m = mat('fdfaf2'); caja(m, (px, y - .01, .42), (.42, .05, .86), bisel=.012); caja(mat(puerta, 'madera'), (px, y - .035, .41), (.34, .04, .80), bisel=.01); [caja(mat(puerta, 'barro'), (px + l * .08, y - .058, z), (.11, .02, .28), bisel=.01) for l in (-1, 1) for z in (.24, .60)]; bola(mat('f4c542', 'metal', .3), (px + .12, y - .075, .42), .017, n=10)
    vx = x - puer * w * .24 if puer else None
    if vx is not None: caja(m, (vx, y - .01, .60), (.36, .05, .44), bisel=.012); caja(mat('86b7cf', 'liso', .15), (vx, y - .03, .60), (.29, .03, .37), bisel=.004); caja(m, (vx, y - .045, .60), (.02, .02, .37), bisel=.004); caja(mat('8a5a3a', 'madera'), (vx, y - .09, .36), (.38, .12, .08), bisel=.012); [bola(mat(AZAR.choice(['e2556a', 'f08fa6', 'f2b632', 'fbf6ec'])), (vx - .15 + i * .05, y - .11, .43 + .02 * (i % 2)), .027, n=10) for i in range(7)]; [bola(mat('5d9a54'), (vx - .15 + i * .06, y - .09, .405), .033, n=10) for i in range(6)]
    if h > 1.5:     # balcón
        z = 1.22; caja(m, (x, y - .01, z + .2), (.42, .05, .62), bisel=.012); [caja(mat(puerta, 'madera'), (x + l * .09, y - .03, z + .2), (.165, .04, .56), bisel=.008) for l in (-1, 1)]; caja(mat('8a5a3a', 'madera'), (x, y - .12, z - .12), (.66, .26, .04), bisel=.008); caja(mat('8a5a3a', 'madera'), (x, y - .24, z + .10), (.66, .03, .03), bisel=.008); [caja(mat('8a5a3a', 'madera'), (x - .30 + i * .10, y - .24, z), (.018, .018, .20), bisel=.004) for i in range(7)]; [bola(mat(AZAR.choice(['e2556a', 'f08fa6', 'f2b632'])), (x - .28 + i * .07, y - .27, z + .14 + .02 * (i % 2)), .034, n=10) for i in range(9)]; [bola(mat('5d9a54'), (x - .28 + i * .08, y - .26, z + .10), .042, n=10) for i in range(8)]
def calle(V):     # 6 · sale a la calle
    cielo('bfe0f7', .85); area((-2.6, -3, 3.6), (0, 0, .7), 1.0, 330, 'ffeccc'); caja(mat('9ad2f0', 'luz', .5, 1.0), (0, 5, 3), (24, .02, 12), bisel=0); [bola(mat('ffffff', 'luz', .5, 1.12), (x, 4.7, z), (r, .1, r * .5), n=12) for x, z, r in ((-1.6, 3.0, .5), (-1.1, 3.1, .4), (1.5, 2.7, .45), (2.0, 2.8, .35), (3.6, 3.2, .5))]
    F = [(-2.7, 1.0, 1.75, '4a9fb8', 'd9475b', '2f6d80', 1), (-1.75, .9, 1.3, 'f2b632', '3a7d9d', 'c98a1e', -1), (-.75, 1.1, 1.85, 'f08f7a', '3a9d94', 'b5574a', 1), (.35, 1.1, 1.35, 'fdf3dc', '4a7fc1', '4a7fc1', -1), (1.4, 1.0, 1.8, '8fc7a0', 'd9475b', '4f8f6a', 1), (2.4, 1.0, 1.4, 'c79ad0', 'f2b632', '8a5f96', -1), (3.4, 1.0, 1.8, 'f2b632', '3a9d94', 'c98a1e', 1)]
    for x, w, h, c, p, z, l in F: fachada(x, w, h, c, p, z, puer=l)
    caja(mat('d9cdb8', 'barro'), (0, .35, .0), (12, 1.1, .08), bisel=.02); [caja(mat(AZAR.choice(['a89f92', 'b3aa9c', '9c9488']), 'barro'), (-4 + i * .21 + (.1 if j % 2 else 0), -.33 - j * .16, -.05), (.20, .15, .06), bisel=.02, seg=2) for i in range(40) for j in range(11)]
    for x in (-1.2, .95): tubo([(x, .02, .04), (x, .02, 1.25)], [.024, .016], mat('2f4a45', 'liso', .4)); bola(mat('fff2c8', 'liso', .3), (x, .02, 1.34), .065); torno([(.08, 0), (.05, .05), (.004, .08)], mat('2f4a45', 'liso'), None, (x, .02, 1.385))
    arbol((2.1, .1, .04), 1.0); planta((-.32, .72, .04), .2, 'c8553d', 11); planta((.95, .70, .04), .22, '4a7fc1', 11); a = abuela(); b = vacio(); bolso(b)
    def anima(t):
        x = -1.35 + .72 * t; f = t * 2.15 * math.pi; s1 = math.sin(f); br = abs(math.cos(f)) * .028; p = (x, -.12, .04 + br)
        a.pose(p, giro=68, inclina=4, lado=4.5 * s1, cab=(-3, -34, -3 * s1), ojos=parpadeo(t, 1.7), mira=(-8, 3), boca=(.10 + .1 * abs(s1), .22, .11), cejas=(.6, -.2), manos=[((x + .13 * s1 + .03, -.36, .66 + br), (-60, 0, 90)), ((x - .10 * s1 + .06, .14, .68 + br), (-60, 0, 90))], dedos=(1, 0))
        for i, z in enumerate(a.pies): l = (-1, 1)[i]; u = math.sin(f + i * math.pi); z.location = (l * .095, -.045 - .13 * u, .035 + max(0, math.cos(f + i * math.pi)) * .055 - br * .6)
        b.location = (x + .13 * s1 + .05, -.37, .50 + br); b.rotation_euler = (0, .22 * s1, 0)
        camara((x + .35, -4.4, 1.05), (x + (.06 if V else .15), 0, .92 if V else .84), 55 if V else 40, foco=(x, -.2, .9), f=1.6, vertical=V)
    return anima

# ── pastelería ──
def tienda():
    cielo('fbe9d8', .55); area((-1.7, -2.4, 2.5), (0, 0, .9), 1.2, 120, 'fff0dc'); area((1.8, -2.0, 1.9), (.2, 0, .9), 1.4, 40, 'ffe0ea'); area((0, .2, 2.5), (0, .2, .8), 1.0, 30, 'fff4e0'); suelo_damas(-1.92, 1.92, -1.92, 1.2, 'fdf3e6', 'e8a9a5'); Y = 1.15
    caja(mat('f9d3cf', 'barro', .85), (0, Y + .05, 1.5), (4, .1, 3), bisel=0); [caja(mat('fdeeea', 'barro', .85), (-1.95 + i * .30, Y - .003, 1.5), (.13, .02, 3), bisel=0) for i in range(14)]; caja(mat('fdfaf2'), (0, Y - .02, .42), (4, .05, .84), bisel=.01); [caja(mat('fbf1e6'), (-1.8 + i * .4, Y - .05, .42), (.33, .02, .62), bisel=.012) for i in range(10)]
    for z in (1.06, 1.42, 1.78): caja(mat('c99a63', 'madera'), (.42, Y - .13, z), (1.5, .26, .035), bisel=.008)
    def pan(x, z, k):
        y = Y - .14
        if k == 0: [bola(mat('d99a55'), (x + (i - 1) * .055, y, z + .035 + (.045 if i == 1 else 0)), (.05, .05, .036), n=14, bulto=.05) for i in range(3)]
        elif k == 1: e = vacio(None, (x, y, z)); e.scale = (.55,) * 3; pastel(e)
        elif k == 2: [(torno([(.026, 0), (.036, .035), (.03, .04)], mat('8a5a3a'), None, (x + (i - 1) * .085, y, z), n=20), bola(mat(('f6b9c4', 'fdf6e8', 'b7dcd0')[i]), (x + (i - 1) * .085, y, z + .052), (.036, .036, .03), n=14), bola(mat('d9475b', 'liso'), (x + (i - 1) * .085, y, z + .086), .011, n=8)) for i in range(3)]
        elif k == 3: tubo([(x - .10, y, z + .03), (x, y - .02, z + .055), (x + .10, y, z + .03)], [.03, .042, .03], mat('cf8a45')); [tubo([(x + d - .012, y - .05, z + .05), (x + d + .012, y - .02, z + .09)], .006, mat('f0c98a'), res=2) for d in (-.05, 0, .05)]
        else: frasco((x - .05, y, z), 'e2556a', .13, .04); frasco((x + .06, y, z), 'f2b632', .11, .038)
    for j, z in enumerate((1.08, 1.44, 1.80)): [pan(-.15 + i * .285, z, (i + j * 2) % 5) for i in range(5)]
    e = vacio(None, (-.98, Y - .02, 1.62)); caja(mat('b5824f', 'madera'), (0, 0, 0), (.62, .03, .50), e, bisel=.012); caja(mat('2f4a45', 'tela'), (0, -.012, 0), (.56, .02, .44), e, bisel=.004); pastelito = vacio(e, (0, -.03, -.13)); pastelito.scale = (.62, .06, .8); pastel(pastelito); tubo([(-.2, -.028, .15), (-.1, -.028, .17), (0, -.028, .15), (.1, -.028, .17), (.2, -.028, .15)], .006, mat('fdfaf2'), e, res=2)
    guirnalda((-1.9, Y - .1, 2.25), (1.9, Y - .1, 2.25), 17, .14)
def mostrador(x=.30):
    caja(mat('f6f1e7', 'barro', .5), (x + .06, -.05, .33), (.44, 1.35, .66), bisel=.02); caja(mat('c99a63', 'madera'), (x + .06, -.05, .68), (.50, 1.42, .05), bisel=.014); [caja(mat('f2a7b5'), (x + .06, -.74, .12 + i * .135), (.40, .02, .07), bisel=.01) for i in range(4)]
    e = vacio(None, (x + .06, .42, .705)); torno([(.10, 0), (.03, .03), (.025, .14), (.17, .165), (.17, .175), (.002, .175)], mat('fdfaf2', 'liso', .3), e, n=40); [bola(mat(c, 'liso', .5), (.09 * math.cos(i * 1.257), .09 * math.sin(i * 1.257), .20), (.05, .05, .036), e, n=16) for i, c in enumerate(('f6b9c4', '8a5a3a', 'fdf6e8', 'b7dcd0', 'f2b632'))]
def paga(V):      # 7 · ¿de cuánto es este billete?
    tienda(); mostrador(); a = abuela(); q = pastelero(); tel, p = telefono(); P = Pantalla(p, 1.6); bi = vacio(); billete(bi); c = vacio(); caja_pastel(c)
    def anima(t):
        P.pon('mirar', 5); v = S(.1, .6, t); m = Vector((-.05, -.36, .845)); tel.location = m; tel.rotation_euler = (RAD(-24), 0, RAD(-52 + 180)); b = Vector((.10, -.36, .60)).lerp(Vector((.155, -.225, .84)), v); bi.location = b; bi.rotation_euler = (RAD(-6), RAD(4), RAD(-60)); c.location = (.36, .02, .706)
        a.pose((-.33, -.06, 0), giro=52, inclina=5, cab=(11, -20, 5), ojos=(.8, .8) if parpadeo(t) > .9 else parpadeo(t), mira=(4, -14), boca=boca('paga', 'e', t, .03, .18), cejas=(.35, -.6), manos=[((m.x - .02, m.y - .055, m.z - .09), (72, 60, 40)), ((b.x - .02, b.y + .035, b.z - .055), (60, -30, 40))], dedos=(1, 1), respira=math.sin(t * 4))
        q.pose((.80, .12, 0), giro=-46, inclina=5, cab=(6, 16, -4), ojos=parpadeo(t, 2.1, 1), mira=(6, -8), boca=(0, .22, .09), cejas=(.5, -.2), manos=[((.47, -.10, .80), (30, 0, 60)), ((.52, .16, .80), (30, 0, 60))], respira=math.sin(t * 3))
        z = S(0, 3, t); camara(L((-.35, -3.9, 1.30), (-.28, -3.5, 1.24), z) if V else L((-.35, -3.4, 1.30), (-.28, -3.15, 1.26), z), (.17 if V else .15, 0, 1.0), 50 if V else 41, foco=(-.1, -.1, 1.05), f=1.3, vertical=V)
    return anima
def cincuenta(V): # 8 · la app responde
    tienda(); tel, p = telefono(); P = Pantalla(p, 1.7); a = abuela(); bi = vacio(); billete(bi)
    for o in a.raiz.children_recursive: o.hide_render = True
    def anima(t):
        P.pon('mirar', L(40, 46, S(0, .3, t)) if t < .5 else 62); w = .003 * math.sin(t * 5); m = (.0 + w, -.55, 1.0); tel.location = m; tel.rotation_euler = (RAD(-6), RAD(-2), RAD(4)); bi.location = (.165, -.50, .985 + w); bi.rotation_euler = (RAD(4), RAD(-78), RAD(-8))
        a.pose((.04, -.30, -.28), manos=[((m[0] - (.105 if V else .078), m[1] + .012, m[2] - .10), (92, 62, 0)), ((.175, -.49, .845), (92, -10, 0))], dedos=(1, 1))
        for o in a.raiz.children_recursive: o.hide_render = True
        camara((.06, -1.58, 1.03), (.075 if V else .10, 0, .985), 62 if V else 38, foco=(0, -.56, 1.0), f=1.2, vertical=V)
    return anima
def lleva(V):     # 9 · paga tranquila y se lleva el pastel
    tienda(); mostrador(); a = abuela(); q = pastelero(); bi = vacio(); billete(bi); c = vacio(); caja_pastel(c)
    def anima(t):
        d = S(.05, .55, t); b = Vector((.10, -.28, .93)).lerp(Vector((.40, -.12, .90)), d); r = S(.75, 1.2, t); bi.location = b.lerp(Vector((.72, .02, .82)), r); bi.rotation_euler = (RAD(-20), RAD(4), RAD(-50)); co = S(1.1, 1.7, t); up = S(1.7, 2.1, t); c.location = L((.36, .06, .706), (.10, -.12, .74 + .03 * up), co)
        ma = Vector((-.14, -.33, .80)).lerp(Vector((c.location.x - .10, c.location.y - .15, c.location.z + .06)), S(1.2, 1.6, t)); mb = Vector((b.x - .05, b.y + .01, b.z - .02)).lerp(Vector((c.location.x + .08, c.location.y + .17, c.location.z + .06)), S(.9, 1.5, t)); mb = b - Vector((.06, 0, .02)) if t < .7 else mb
        a.pose((-.36, -.06, .012 * abs(math.sin(t * 6)) * up), giro=52, inclina=6 * d - 4 * up, cab=(-3, -20 * up - 6, 5 * math.sin(t * 2.5)), ojos=parpadeo(t, 1.9, .3), mira=(4, 2), boca=boca('lleva', 'e', t, .11, .24), cejas=(.7, -.2), manos=[(ma, (20, 40, 60)), (mb, (30, -20, 60))], dedos=(0, 1 if t < .8 else 0))
        g = L((.60, -.12, .84), (.70, .0, .84), r); q.pose((.80, .12, 0), giro=-46, inclina=7, cab=(4 + 6 * abs(math.sin(t * 3)) * (t > 1.5), 14, 5), ojos=parpadeo(t, 2.1, 1), mira=(6, -4), boca=boca('lleva', 't', t, .10, .22), cejas=(.7, -.2), manos=[(g, (20, 0, 66)), ((.54, .20, .80), (30, 0, 60))], dedos=(1 if .55 < t < 1.6 else 0, 0))
        camara((-.28, -3.5, 1.24) if V else (-.28, -3.15, 1.26), (.17 if V else .15, 0, 1.0 if V else 1.0), 50 if V else 41, foco=(.0, -.1, 1.05), f=1.3, vertical=V)
    return anima

# ── casa de Lucía ──
def sala(puerta=False, texto=False):      # texto: deja libre la pared izquierda para el cierre horizontal
    Y = 1.15; suelo_damas(-2.88, 2.88, -1.92, 1.2, 'd9a878', 'cf9a68'); pared = mat('bcd9e6', 'barro', .85); pw = .82 if puerta else 0; ph = 1.62
    if puerta:
        for x0, x1, z0, z1 in ((-2, -pw / 2, 0, 2.8), (pw / 2, 2, 0, 2.8), (-pw / 2, pw / 2, ph, 2.8)): caja(pared, ((x0 + x1) / 2, Y + .05, (z0 + z1) / 2), (x1 - x0, .1, z1 - z0), bisel=0)
        b = mat('fdfaf2', 'barro', .5); [caja(b, (l * (pw / 2 + .03), Y - .01, ph / 2), (.08, .14, ph + .06), bisel=.012) for l in (-1, 1)]; caja(b, (0, Y - .01, ph + .03), (pw + .16, .16, .08), bisel=.012)
    else: caja(pared, (0, Y + .05, 2.2), (8, .1, 4.4), bisel=0)
    [caja(mat('fdfaf2'), (l * (1.5 + pw / 4 + .03), Y - .015, .06), (3 - pw / 2 - .1, .04, .12), bisel=.012) for l in (-1, 1)]
    for x in np.arange(-1.85, 1.9, .25):
        for j, z in enumerate(np.arange(.35, 2.7, .25)):
            X = x + (.125 if j % 2 else 0)
            if abs(X) > pw / 2 + .12 or z > ph + .15: bola(mat('e8f4f8'), (X, Y - .001, z), (.018, .005, .018), n=8)
    guirnalda((-1.9, .75, 2.18), (0, .80, 2.12), 9, .16); guirnalda((0, .80, 2.12), (1.9, .75, 2.18), 9, .16)
    [globo(p, c, r) for p, c, r in (((-.86, .82, 1.62), 'e2556a', .14), ((-1.12, .90, 1.44), 'f2b632', .13), ((.90, .84, 1.66), '3a9d94', .14), ((1.15, .90, 1.46), 'f08fa6', .13), ((-1.02, .95, 1.82), '4a7fc1', .12), ((1.08, .95, 1.88), 'f2b632', .12)) if not (texto and p[0] < 0)]
    texto or cuadro((-1.35, Y - .02, 1.05), (.30, .24), dibujo_casa); cuadro((1.38, Y - .02, 1.05), (.24, .30), foto_nina); torno([(.95, .004), (.95, .012), (.002, .014)], mat('e8a08c', 'tela'), None, (0, -.1, 0), n=72); torno([(.80, .013), (.80, .017), (.002, .018)], mat('fdf3dc', 'tela'), None, (0, -.1, 0), n=72)
def puerta(V):    # 10 · la puerta se abre: «¡Abuela! ¡Viniste!»
    sala(True); cielo('f7c9a0', .5); area((0, 3.6, 2.6), (0, 0, .7), 1.2, 330, 'ffc078'); area((-1.9, -2.2, 2.3), (0, .3, .9), 1.5, 80, 'ffe8cf'); area((1.8, -1.6, 1.8), (0, .4, .9), 1.4, 38, 'ffdcc4')
    caja(mat('ffd9a0', 'luz', .5, 1.3), (0, 5.2, 2), (16, .02, 9), bisel=0); bola(mat('fff1c8', 'luz', .5, 5), (.62, 5.0, 1.55), .34, n=20); fachada(-1.0, 1.2, 1.7, 'f08f7a', '3a9d94', 'b5574a', y=3.1, puer=1); fachada(1.35, 1.1, 1.4, 'f2b632', '4a7fc1', 'c98a1e', y=3.1, puer=-1); caja(mat('c9b79c', 'barro'), (0, 2.6, -.04), (6, 2.9, .08), bisel=0); arbol((.42, 2.5, 0), 1.0, '8fae5a'); planta((-.62, 1.5, 0), .24, 'c8553d', 11)
    h = vacio(None, (-.41, 1.13, 0)); caja(mat('3a9d94', 'madera'), (.41, 0, .81), (.80, .05, 1.60), h, bisel=.012); [caja(mat('2f857d', 'barro'), (.41 + l * .17, s_ * .03, z), (.26, .02, .50), h, bisel=.012) for l in (-1, 1) for z in (.45, 1.12) for s_ in (-1, 1)]; bola(mat('f4c542', 'metal', .3), (.72, -.05, .80), .028, h)
    a = abuela(); n = nina(); c = vacio(); caja_pastel(c)
    def anima(t):
        ab = salta(.35, .95, t); h.rotation_euler = (0, 0, RAD(-102 * ab)); ent = S(1.5, 2.4, t); y = 1.82 - .62 * ent; br = .02 * abs(math.sin(t * 7)) * (0 < ent < 1); al = salta(.75, 1.1, t)
        c.location = (.0, y - .37, .74 + br); a.pose((0, y, br), giro=0, inclina=-2, cab=(7, 0, 4 * math.sin(t * 2.4)), ojos=parpadeo(t, 2.4, .6), mira=(0, -12), boca=(.42 * al, .24, .11) if t > .7 else (0, .23, .10), cejas=(.4 + .5 * al, -.25), manos=[((-.165, y - .40, .81 + br), (30, 80, -10)), ((.165, y - .40, .81 + br), (30, -80, 10))])
        s_ = abs(math.sin(max(0, t - .8) * 7.4)) * .13 * (.8 < t < 2.2); co = S(2.05, 2.6, t); ny = L(-.05, .42, co); k = salta(.75, 1.05, t)
        n.pose((L(-.12, -.05, co), ny, s_), giro=180 - 14 + 8 * co, inclina=-3, cab=(-14, 0, 5 * math.sin(t * 6)), ojos=1, boca=boca('puerta', 'l', t, .1, .25), cejas=(.8, 0), manos=[((L(.10, .16, k) - .02, ny + .05, L(.40, .98, k) + s_), (100, 0, 170)), ((L(-.34, -.42, k) + .07 * co, ny + .05, L(.40, .98, k) + s_), (100, 0, 190))])
        z = S(0, 3.4, t); camara(L((.95, -3.0, 1.18), (1.0, -2.45, 1.20), z) if V else L((1.15, -2.7, 1.15), (1.1, -2.35, 1.18), z), (-.02, .8, .95 if V else .98), 50 if V else 39, foco=(0, 1.0, 1.0), f=1.5, vertical=V)
    return anima
def abrazo(V):    # 11 · el abrazo
    sala(); cielo('fbd9b8', .5); area((-1.8, -2.0, 2.2), (0, 0, .9), 1.2, 105, 'ffe0b8'); area((1.9, -1.4, 1.6), (0, 0, .9), 1.3, 45, 'ffd0c0'); area((.6, .4, 2.6), (0, 0, .9), .9, 30, 'fff0dc'); a = abuela(); n = nina()
    def anima(t):
        ap = salta(.0, .5, t); me = 2.2 * math.sin(t * 2.4)
        a.pose((-.245, .06, .0), giro=46, inclina=7 + me * .3, lado=me * .5, cab=(-2, -20, -7 + me), ojos=.02 if t > .35 else .5, mira=(8, -10), boca=boca('abrazo', 'e', t, .12, .24), cejas=(.6, -.5), manos=[((.235, -.235, L(.62, .54, ap)), (50, 40, 62)), ((.25, .10, L(.70, .64, ap)), (50, -30, 62))], codo=((-.2, -1, -.4), (.9, .2, -.4)), respira=math.sin(t * 4))
        n.pose((.17, -.09, -.02), giro=-50, inclina=9, lado=me * .5, cab=(-6, 26, 10 + me), ojos=.02 if t > .15 else .5, boca=(.0, .23, .13), cejas=(.6, -.4), manos=[((-.20, -.26, .60), (60, -40, -62)), ((-.12, .16, .64), (60, 30, -62))], codo=((.2, -1, -.4), (-.9, .2, -.4)))
        z = S(0, 3.6, t); camara(L((.10, -3.3, 1.12), (.04, -2.75, 1.08), z) if V else L((.12, -3.0, 1.06), (.04, -2.6, 1.02), z), (.0, 0, .93 if V else .86), 58 if V else 41, foco=(0, -.12, .98), f=1.0, vertical=V)
    return anima
def fiesta(V):    # 12 · la mesa, las velas y el cierre
    sala(texto=not V); cielo('5a4a6a', .34); area((-1.6, -2.4, 2.4), (0, 0, .9), 1.4, 34, 'ffcf9a'); area((1.7, .2, 2.2), (0, 0, .9), 1.1, 26, 'a9b8ff'); mesa(0, -.40, .52, .56); a = abuela(); n = nina(); q = vacio(None, (0, -.42, .56)); ll = pastel(q, 7); d = bpy.data.lights.new('v', 'POINT'); d.color = lin('ffb45a'); d.shadow_soft_size = .06; v = bpy.data.objects.new('v', d); bpy.context.collection.objects.link(v); v.location = (0, -.46, .95)
    tel, p = telefono(); P = Pantalla(p, 1.3); tel.location = (.36, -.60, .665); tel.rotation_euler = (RAD(-24), 0, RAD(-14)); frasco((.375, -.50, .56), 'f2b632', .10, .04); [taza((x, y, .56), c) for x, y, c in ((-.36, -.56, 'e2556a'), (-.30, -.28, '4a7fc1'))]
    luces = [(o, o.data.energy) for o in bpy.data.objects if o.type == 'LIGHT' and o.data.type == 'AREA']
    def anima(t):
        P.pon('abuela', 63); so = S(1.5, 1.9, t); ap = t > 2.15; fl = 1 + .10 * math.sin(t * 31) + .06 * math.sin(t * 47); d.energy = 0 if ap else 9 * fl; [setattr(o.data, 'energy', e * L(1, 3.7, S(2.15, 2.45, t))) for o, e in luces]
        for i, x in enumerate(ll): x.hide_render = ap; x.scale = (.0085, .0085, .018 * (1 + .14 * math.sin(t * 29 + i * 2)) * (1 - .4 * so)); x.rotation_euler = (.5 * so, .15 * math.sin(t * 17 + i), 0)
        f = salta(2.2, 2.7, t); br = abs(math.sin(max(0, t - 2.4) * 7)) * .05 * (2.4 < t < 5)
        n.pose((.17, .08, .10 + br), giro=-8, inclina=L(2, 13, so) * (1 - f), cab=(4 * so, 4, 4 * math.sin(t * 2)), ojos=1 if not .9 < t < 1.5 else .02, mira=(-4, -10 + 8 * f), boca=(.22, .10, 0) if 1.5 < t < 2.15 else (.6 * f, .24, .11), cejas=(.6, -.2), manos=[((L(.02, -.10, f), -.12 - .05 * f, L(.60, 1.04, f) + br), L((40, 0, 10), (80, 0, 16), f)), ((L(.30, .47, f), -.12 - .05 * f, L(.60, 1.04, f) + br), L((40, 0, -10), (80, 0, -16), f))])
        ap2 = abs(math.sin(max(0, t - 2.4) * 8)) * .05 * f
        a.pose((-.24, .16, 0), giro=10, inclina=3, lado=2 * math.sin(t * 2), cab=(5, 12 - 6 * f, 5 * math.sin(t * 1.7)), ojos=parpadeo(t, 2.7, 1.1), mira=(8, -10), boca=(.25 * f, .235, .12), cejas=(.6, -.3), manos=[((-.30 - ap2, -.17, L(.76, .80, f)), (76, 10, -24)), ((-.17 + ap2, -.20, L(.76, .80, f)), (76, -10, 24))], respira=math.sin(t * 4))
        z = S(0, 5, t); camara(L((.0, -3.9, 1.22), (.0, -4.5, 1.30), z) if V else L((.0, -3.4, 1.2), (.0, -4.1, 1.28), z), (0 if V else L(0, -.66, S(2.6, 4.2, t)), 0, L(.96, 1.36, S(2.6, 4.2, t)) if V else L(.98, 1.0, S(2.6, 4.2, t))), 50 if V else 36, foco=(0, -.1, .95), f=1.5, vertical=V)
    return anima
def esquinas():
    """Dónde cae la pantalla en el cuadro (fracción, desde arriba a la izquierda) y qué captura lleva: video.html pone encima la original, nítida."""
    from bpy_extras.object_utils import world_to_camera_view as ve
    P = Pantalla.puesta; bpy.context.view_layer.update(); q = [ve(bpy.context.scene, bpy.context.scene.camera, P.o.matrix_world @ P.o.data.vertices[i].co) for i in (3, 2, 1, 0)]; return [P.va, [[round(v.x, 5), round(1 - v.y, 5)] for v in q]]
