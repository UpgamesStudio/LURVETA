"""Taller espacial de «Las dos manos ocupadas»: cielo, casco, naves, rocas, fuego y vuelo. Reusa las piezas de ../ya-voy/taller.py.
Unidades: la nave mide unos 6; el morro mira a +y, z arriba."""
import os, sys, math, random
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(AQUI, '..', 'ya-voy'))
import bpy, bmesh, numpy as np, taller as T
from taller import mat, lin, malla, mete, bola, tubo, torno, caja, vacio, Vector
from mathutils import Matrix, Quaternion, noise
HUESO, NEGRO, NARANJA, ROJO = 'e9e6df', '14161b', 'f0963c', 'ff2a1c'
CACHE = os.path.join(AQUI, 'cuadros'); os.makedirs(CACHE, exist_ok=True)
def S(a, b, t): x = min(1, max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x)
def mz(a, b, k): return a + (b - a) * k
def tiembla(t, g=1, s=0): return Vector([g * (math.sin(t * 23 + s + k * 2.1) * .5 + math.sin(t * 37.3 + s * 2 + k * 4.7) * .35 + math.sin(t * 7.1 + k + s) * .6) for k in range(3)])

# ── imágenes hechas con números ──
def fbm(n, m, a, b, semilla, exp=1.0):
    g = np.random.default_rng(semilla); fy, fx = np.fft.fftfreq(n)[:, None] * n, np.fft.fftfreq(m)[None] * n; q = np.hypot(fx, fy)
    z = np.fft.ifft2(np.fft.fft2(g.normal(size=(n, m))) * ((q >= a) & (q <= b)) / np.maximum(q, 1) ** exp).real; return (z - z.min()) / (z.max() - z.min())
def imagen(nombre, hace, datos=True):
    f = os.path.join(CACHE, nombre + '.png')
    if not os.path.exists(f):
        a = hace(); a = np.dstack([a] * 3) if a.ndim == 2 else a; h, w = a.shape[:2]; im = bpy.data.images.new('x', w, h); q = np.ones((h, w, 4), np.float32); q[..., :3] = np.clip(a, 0, 1); im.pixels.foreach_set(q.ravel()); im.filepath_raw = f; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)
    im = bpy.data.images.load(f, check_existing=True); im.colorspace_settings.name = 'Non-Color' if datos else 'sRGB'; return im
def _cielo():
    h, w = 4096, 8192; g = np.random.default_rng(11); a = fbm(h, w, 1, 60, 2, 1.7); b = fbm(h, w, 2, 200, 3, 1.5); c = fbm(h, w, 1, 30, 9, 1.6); y = np.abs(np.linspace(-1, 1, h))[:, None]
    nube = np.clip((a - .40) * 2.4, 0, 1) ** 1.3 * (1 - y ** 2); polvo = np.clip((c - .46) * 2.8, 0, 1) ** 1.5 * b * (1 - y ** 2)
    im = np.zeros((h, w, 3)); im += np.array([.016, .022, .034]); im += nube[..., None] * np.array([.10, .50, .62]) * (.35 + b[..., None]); im += polvo[..., None] * np.array([.80, .50, .30])
    n = 17000; yy, xx = (np.arccos(g.uniform(-.99, .99, n)) / math.pi * (h - 3)).astype(int) + 1, g.integers(1, w - 1, n); br = g.pareto(2.0, n) * .16 + .08; tono = np.array([[1, .86, .7], [.75, .87, 1], [1, 1, 1]])[g.integers(0, 3, n)]
    for dy, dx, k in ((0, 0, 1), (0, 1, .6), (1, 0, .6), (0, -1, .6), (-1, 0, .6), (1, 1, .4), (1, -1, .4), (-1, 1, .4), (-1, -1, .4)): np.maximum.at(im, (yy + dy, xx + dx), np.minimum(1, br * k)[:, None] * tono)
    return im
def _panel():
    n = 1024; g = np.random.default_rng(4); v = np.full((n, n), .80); alto = np.ones((n, n)); cola = [(0, 0, n, n)]
    while cola:
        x, y, w, h = cola.pop()
        if (w > 230 or h > 230 or g.random() < .62) and max(w, h) > 60:
            if w > h: c = int(w * g.uniform(.3, .7)); cola += [(x, y, c, h), (x + c, y, w - c, h)]
            else: c = int(h * g.uniform(.3, .7)); cola += [(x, y, w, c), (x, y + c, w, h - c)]
        else:
            v[y:y + h, x:x + w] = g.choice([.80, .86, .92, .97, .62], p=[.25, .3, .25, .14, .06]); v[y:y + 3, x:x + w] = v[y:y + h, x:x + 3] = .16; alto[y:y + 4, x:x + w] = alto[y:y + h, x:x + 4] = 0
            if g.random() < .3 and w > 40 and h > 40: v[y + h // 3:y + h // 3 + 8, x + 12:x + w - 12] = .22; alto[y + h // 3:y + h // 3 + 8, x + 12:x + w - 12] = .3
    return np.dstack([v * (.86 + .22 * fbm(n, n, 2, 200, 5)), alto, fbm(n, n, 2, 90, 6)])
def _roca(): n = 1024; a = fbm(n, n, 3, 400, 7, 1.15); b = fbm(n, n, 1, 12, 8); return np.dstack([a, b, a])

def cielo(luz=.10, estrellas=1.0, giro=0):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; b = N['Background']; e = N.new('ShaderNodeTexEnvironment'); e.image = imagen('cielo', _cielo, False); m = N.new('ShaderNodeMapping'); c = N.new('ShaderNodeTexCoord'); m.inputs['Rotation'].default_value[2] = giro
    L.new(c.outputs['Generated'], m.inputs[0]); L.new(m.outputs[0], e.inputs[0]); L.new(e.outputs[0], b.inputs[0]); b.inputs[1].default_value = estrellas; b2 = N.new('ShaderNodeBackground'); b2.inputs[0].default_value = (*lin('5f8fa8'), 1); b2.inputs[1].default_value = luz
    p = N.new('ShaderNodeLightPath'); x = N.new('ShaderNodeMixShader'); L.new(p.outputs['Is Camera Ray'], x.inputs[0]); L.new(b2.outputs[0], x.inputs[1]); L.new(b.outputs[0], x.inputs[2]); L.new(x.outputs[0], N['World Output'].inputs[0]); w.cycles.sampling_method = 'NONE'
def sol(hacia, fuerza=5, color='ffe2bd', ang=.6): d = bpy.data.lights.new('s', 'SUN'); d.energy = fuerza; d.angle = math.radians(ang); d.color = lin(color); o = bpy.data.objects.new('s', d); bpy.context.collection.objects.link(o); o.rotation_euler = Vector(hacia).to_track_quat('-Z', 'Y').to_euler(); return o
def foco(pos, fuerza, color, r=.3, padre=None): d = bpy.data.lights.new('p', 'POINT'); d.energy = fuerza; d.shadow_soft_size = r; d.color = lin(color); o = bpy.data.objects.new('p', d); bpy.context.collection.objects.link(o); o.location = pos; o.parent = padre; return o

# ── materiales ──
_M = {}
def casco(color, esc=.42, metal=.0, aspero=.38, roca=False):
    k = (color, esc, metal, roca)
    if k in _M: return _M[k]
    m = _M[k] = bpy.data.materials.new('casco'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; c = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (esc,) * 3
    t = N.new('ShaderNodeTexImage'); t.image = imagen('roca', _roca) if roca else imagen('panel', _panel); t.projection = 'BOX'; t.projection_blend = .3 if roca else 0; L.new(c.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], t.inputs[0]); s = N.new('ShaderNodeSeparateColor'); L.new(t.outputs[0], s.inputs[0])
    x = N.new('ShaderNodeMixRGB'); q = lin(color); x.inputs[1].default_value = tuple(v * (.25 if roca else .02) for v in q) + (1,); x.inputs[2].default_value = tuple(min(1, v * (1.5 if roca else 1.1)) for v in q) + (1,); L.new(s.outputs[0], x.inputs[0]); L.new(x.outputs[0], b.inputs['Base Color']); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = .95 if roca else aspero
    u = N.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .9 if roca else .5; u.inputs['Distance'].default_value = .5 if roca else .02; L.new(s.outputs[0 if roca else 1], u.inputs['Height']); L.new(u.outputs[0], b.inputs['Normal']); return m
def brillo(color, f): return mat(color, 'luz', luz=f)
def humo(color, f, borde=2.0, eje=None):
    """Luz que se desvanece hacia el borde (o a lo largo de y si eje): estelas, conos y halos."""
    k = ('humo', color, f, borde, eje)
    if k in _M: return _M[k]
    m = _M[k] = bpy.data.materials.new('humo'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); o = N.new('ShaderNodeOutputMaterial'); e = N.new('ShaderNodeEmission'); e.inputs[0].default_value = (*lin(color), 1); e.inputs[1].default_value = f; t = N.new('ShaderNodeBsdfTransparent'); x = N.new('ShaderNodeAddShader')
    w = N.new('ShaderNodeLayerWeight'); w.inputs[0].default_value = .5; p = N.new('ShaderNodeMath'); p.operation = 'SUBTRACT'; p.inputs[0].default_value = 1; L.new(w.outputs['Facing'], p.inputs[1]); q = N.new('ShaderNodeMath'); q.operation = 'POWER'; q.inputs[1].default_value = borde; L.new(p.outputs[0], q.inputs[0]); sal = q
    if eje: c = N.new('ShaderNodeTexCoord'); s = N.new('ShaderNodeSeparateXYZ'); L.new(c.outputs['Generated'], s.inputs[0]); r = N.new('ShaderNodeMath'); r.operation = 'POWER'; r.inputs[1].default_value = eje; L.new(s.outputs[1], r.inputs[0]); sal = N.new('ShaderNodeMath'); sal.operation = 'MULTIPLY'; L.new(q.outputs[0], sal.inputs[0]); L.new(r.outputs[0], sal.inputs[1])
    z = N.new('ShaderNodeMath'); z.operation = 'MULTIPLY'; z.inputs[1].default_value = f; L.new(sal.outputs[0], z.inputs[0]); L.new(z.outputs[0], e.inputs[1]); L.new(e.outputs[0], x.inputs[0]); L.new(t.outputs[0], x.inputs[1]); L.new(x.outputs[0], o.inputs[0]); m.cycles.emission_sampling = 'NONE'; return m
def limpia(): T.limpia(); _M.clear(); _R.clear(); _F.clear()

# ── formas ──
def lofta(sec, m, padre=None, n=40, pos=(0, 0, 0), rot=(0, 0, 0)):
    """Fuselaje por secciones (y, x, z, ancho, alto, cuadratura)."""
    v, f = [], []
    for y, cx, cz, w, h, e in sec:
        for j in range(n): a = 2 * math.pi * j / n; c, s = math.cos(a), math.sin(a); v.append((cx + w * math.copysign(abs(c) ** (2 / e), c), y, cz + h * math.copysign(abs(s) ** (2 / e), s)))
    for i in range(len(sec) - 1):
        for j in range(n): k = (j + 1) % n; f.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
    f += [tuple(range(n)), tuple(range((len(sec) - 1) * n, len(sec) * n))]; me = malla(v, f); b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free(); o = mete(me, m, padre, pos, rot); w = o.modifiers.new('e', 'EDGE_SPLIT'); w.split_angle = math.radians(38); return o
def placa(pts, g, m, padre=None, pos=(0, 0, 0), rot=(0, 0, 0), punta=.35):
    """Ala: contorno (x, y) con grosor g que se afina hacia el x más lejano."""
    n = len(pts); X = max(abs(p[0]) for p in pts); v = [(x, y, s * g * mz(1, punta, abs(x) / X)) for s in (1, -1) for x, y in pts]; f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    me = malla(v, f); b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free(); o = mete(me, m, padre, pos, rot, liso=False); q = o.modifiers.new('b', 'BEVEL'); q.width = g * .3; q.segments = 2; return o
def aro(R, r, m, padre=None, pos=(0, 0, 0), a0=0, a1=360, n=90):
    """Aro en el plano xz, abierto entre a1 y a0 si no da la vuelta."""
    p = [(R * math.cos(math.radians(a)), 0, R * math.sin(math.radians(a))) for a in np.linspace(a0, a1, n, endpoint=a1 - a0 < 360)]; o = tubo(p, r, m, padre, cerrado=a1 - a0 >= 360, res=8); o.location = pos; return o
def tobera(x, z, y, r, padre, color, largo=2.6, f=9):
    lofta([(y + .5, x, z, r * 1.02, r * 1.02, 2), (y + .1, x, z, r * 1.12, r * 1.12, 2), (y, x, z, r * 1.0, r * 1.0, 2)], mat('3a3f49', 'metal', .35), padre, 28); d = torno([(.001, 0), (r * .86, 0)], brillo(color, f), padre, (x, y - .012, z), n=28, rot=(math.pi / 2, 0, 0)); q = bola(humo(color, f * .55, 2.2, 1.6), (x, y - largo * .42, z), (r * .85, largo * .5, r * .85), padre, n=20); return q
def letras(txt, tam, m, padre, pos, rot):
    c = bpy.data.curves.new('t', 'FONT'); c.body = txt; c.size = tam; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.space_character = 1.12; c.extrude = .03
    c.font = bpy.data.fonts.load(FUENTE, check_existing=True); o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); c.materials.append(m); o.parent = padre; o.location = pos; o.rotation_euler = rot; return o
FUENTE = os.path.join(AQUI, '../../apps/nexa-android/android/app/src/main/assets/outfit-500.ttf')

def marca(R, padre, pos=(0, 0, 0), m=None, luz=6, grueso=.17):
    """La marca de Nexa: aro abierto y punto naranja. Vista desde −y queda como en la app."""
    e = vacio(padre, pos); aro(R, R * grueso, m or brillo('fff4e4', luz), e, a0=75, a1=378 - 10); bola(brillo('ff6a08', .95), (R * .74, 0, R * .74), R * .235, e, n=20); return e

def nave():
    """La nave de Lurveta: cerámica color hueso, filos naranja y el aro de Nexa de motor."""
    e = vacio(); h, k, na = casco(HUESO), casco('2a2e37', .6, .3), mat(NARANJA, 'liso', .3)
    lofta([(3.55, 0, -.10, .03, .02, 2), (3.1, 0, -.08, .17, .09, 2.3), (2.3, 0, -.02, .36, .22, 2.5), (1.2, 0, .03, .60, .38, 2.7), (.1, 0, .06, .78, .48, 3), (-1.2, 0, .06, .80, .48, 3.2), (-2.2, 0, .04, .62, .42, 3), (-2.5, 0, .04, .5, .36, 2.6)], h, e, 56)
    lofta([(2.7, 0, -.17, .16, .08, 2.4), (1.4, 0, -.24, .46, .20, 3), (-.4, 0, -.30, .62, .26, 3.4), (-2.1, 0, -.22, .46, .22, 3)], k, e)
    lofta([(2.35, 0, .17, .05, .02, 2), (2.0, 0, .22, .20, .13, 2.1), (1.45, 0, .32, .30, .25, 2.2), (.8, 0, .42, .32, .26, 2.3), (.15, 0, .46, .26, .16, 2.4), (-.3, 0, .48, .16, .07, 2.4)], mat('10151c', 'liso', .06), e, 36)
    for y in (1.95, 1.15, .45): tubo([(.33 * math.cos(a), 0, .30 * math.sin(a)) for a in np.linspace(0, math.pi, 9)], .017, k, e).location = (0, y, .25 if y > 1.5 else .30 if y > 1 else .36)
    lofta([(.0, 0, .50, .13, .09, 3), (-1.0, 0, .58, .19, .15, 3.4), (-2.3, 0, .52, .15, .12, 3)], k, e, 24)      # lomo
    for s in (1, -1):
        placa([(s * .55, .95), (s * 1.5, .15), (s * 3.5, -1.55), (s * 3.62, -2.25), (s * 1.5, -1.75), (s * .55, -1.7)], .13, h, e, (0, 0, -.05), (0, s * math.radians(7), 0)); placa([(s * 2.86, -1.03), (s * 3.52, -1.58), (s * 3.64, -2.28), (s * 2.96, -2.12)], .052, na, e, (0, 0, -.045), (0, s * math.radians(7), 0))
        placa([(0, .5), (.75, -.25), (.85, -.6), (0, -.45)], .035, k, e, (s * 3.52, -1.75, -.42), (0, math.radians(-90 + s * 12), 0)); placa([(s * .40, 2.05), (s * 1.12, 1.45), (s * 1.12, 1.2), (s * .5, 1.35)], .03, na, e, (0, 0, -.03))
        lofta([(.75, s * 1.28, .02, .17, .17, 2), (.55, s * 1.28, .02, .28, .28, 2.2), (-.6, s * 1.28, .02, .34, .33, 2.4), (-2.0, s * 1.28, .02, .29, .29, 2.2), (-2.35, s * 1.28, .02, .25, .25, 2)], h, e, 32); aro(.23, .035, na, e, (s * 1.28, .76, .02)); bola(mat('07080a', 'liso', .4), (s * 1.28, .70, .02), (.2, .06, .2), e, n=14)
        lofta([(1.7, s * 1.9, -.20, .025, .025, 2), (.1, s * 1.9, -.20, .035, .035, 2), (-.05, s * 1.9, -.20, .075, .075, 3), (-1.3, s * 1.9, -.20, .085, .085, 3)], k, e, 14); letras('LURVETA', .33, mat('191c22', 'liso', .5), e, (s * 1.60, -.72, .03), (math.pi / 2, 0, s * math.pi / 2)); bola(brillo('ff3b22' if s < 0 else '35ff9a', 14), (s * 3.56, -1.72, -.36), .035, e, n=10)
        for q in range(9): T.AZAR.seed(q * 3 + 1); caja(k, (s * T.AZAR.uniform(.2, .55), T.AZAR.uniform(-1.9, -.1), .48 + T.AZAR.uniform(-.02, .03)), (T.AZAR.uniform(.05, .16), T.AZAR.uniform(.1, .34), .07), e, bisel=.008, seg=1)
    F = [tobera(s * 1.28, .02, -2.35, .24, e, 'ffb067') for s in (1, -1)] + [tobera(0, .04, -2.5, .36, e, 'ffb067', 3.4)]; mr = marca(1.02, e, (0, -2.62, .04), mat('f7f3ea', 'liso', .3), 5, .085)
    aro(1.02, .03, brillo('fff0da', 7), e, (0, -2.72, .04), 77, 366); [tubo([(.42 * math.cos(a), -2.45, .42 * math.sin(a)), (1.0 * math.cos(a), -2.62, 1.0 * math.sin(a))], .05, k, e, res=2) for a in (math.radians(135), math.radians(225), math.radians(315))]; foco((0, -3.4, .1), 90, 'ffb067', .5, e)
    FUEGOS[e.name] = [(o, tuple(o.scale), tuple(o.location)) for o in F]; return e
FUEGOS = {}
def acelera(e, k, t=0):
    for i, (o, s, p) in enumerate(FUEGOS[e.name]): q = k * (1 + .10 * math.sin(t * 61 + i * 2)); o.scale = (s[0] * (.8 + .2 * q), s[1] * q, s[2] * (.8 + .2 * q)); o.location = (p[0], p[1] - s[1] * .84 * (q - 1), p[2])

def cazador():
    """Los que persiguen: cuña negra de aristas vivas con un ojo rojo."""
    e = vacio(); k, m = casco('3b404c', .5, .35, .36), casco('6d7380', .7, .4, .35)
    lofta([(2.3, 0, 0, .04, .03, 1.6), (1.0, 0, .02, .34, .20, 1.5), (-.6, 0, .05, .52, .34, 1.5), (-1.7, 0, .05, .36, .24, 1.6)], k, e, 16)
    for s in (1, -1): placa([(s * .3, .5), (s * 1.3, .1), (s * 2.3, 1.9), (s * 2.2, -.2), (s * 1.6, -1.5), (s * .3, -1.2)], .10, k, e, (0, 0, .02), (0, s * math.radians(-14), 0)); placa([(s * 1.55, .35), (s * 2.28, 1.88), (s * 2.18, -.2), (s * 1.8, -1.0)], .06, m, e, (0, 0, .10), (0, s * math.radians(-14), 0)); caja(brillo(ROJO, 9), (s * .20, 1.12, .13), (.22, .30, .02), e, (math.radians(-9), s * math.radians(24), 0), bisel=0)
    caja(brillo(ROJO, 22), (0, 1.50, .10), (.20, .10, .035), e, bisel=0); FUEGOS[e.name] = [(o, tuple(o.scale), tuple(o.location)) for o in [tobera(s * .22, .05, -1.7, .17, e, 'ff4a2a', 2.2, 10) for s in (1, -1)]]; return e
def misil():
    e = vacio(); lofta([(.75, 0, 0, .01, .01, 2), (.5, 0, 0, .08, .08, 2), (-.5, 0, 0, .085, .085, 2)], casco('3a3d45', 1, .5), e, 16); [placa([(0, .1), (.26, -.12), (.26, -.28), (0, -.25)], .012, mat('b3261a', 'liso'), e, (0, -.25, 0), (0, a * math.pi / 2, 0)) for a in range(4)]; tobera(0, 0, -.5, .07, e, 'ffd9a0', 2.6, 26); aro(.086, .012, brillo(ROJO, 14), e, (0, .42, 0)); foco((0, -.8, 0), 60, 'ff8a50', .2, e); return e

# ── rocas ──
_R = {}
def _roca_malla(k, sub):
    if (k, sub) in _R: return _R[k, sub]
    b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=sub, radius=1); g = random.Random(k * 7 + 1); o = Vector((k * 13.1, k * 5.7, k * 3.3)); cr = [(Vector([g.gauss(0, 1) for _ in range(3)]).normalized(), g.uniform(.16, .48)) for _ in range(9)]
    for v in b.verts:
        p = v.co.normalized(); d = 1 + .42 * noise.noise(p * 1.1 + o) + .20 * noise.noise(p * 2.7 + o) + .10 * (1 - 2 * abs(noise.noise(p * 5 + o))) + .035 * noise.noise(p * 13 + o)
        for c, r in cr:
            q = (p - c).length / r
            if q < 1.25: d -= .13 * r * 2 * (1 - q * q) if q < 1 else -.05 * r * (1.25 - q) * 4
        v.co = Vector((p.x * d, p.y * d * mz(.8, 1.25, g.random() * 0 + .5), p.z * d * .86))
    me = bpy.data.meshes.new('r'); b.to_mesh(me); b.free(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.materials.append(casco('8a7c70', .55, roca=True)); _R[k, sub] = me; return me
def roca(pos, r, k=0, giro=(0, 0, 0), sub=5):
    o = bpy.data.objects.new('r', _roca_malla(k % 6, sub)); bpy.context.collection.objects.link(o); o.location = pos; o.scale = (r,) * 3 if isinstance(r, (int, float)) else r; o.rotation_euler = giro; return o
def campo(n, caja_, libre=None, r=(.5, 4), semilla=1):
    """Asteroides al azar dentro de ((x0,x1),(y0,y1),(z0,z1)); libre(p, r) dice si ese sitio no estorba la ruta."""
    g = random.Random(semilla); out = []
    while len(out) < n:
        R = r[0] * (r[1] / r[0]) ** (g.random() ** 2.0); p = Vector([g.uniform(*c) for c in caja_])
        if libre is None or libre(p, R): out.append(roca(p, R, g.randrange(6), [g.uniform(0, 6.28) for _ in range(3)], 5 if R > 1.6 else 4))
    return out

# ── fuego ──
_F = {}
def _llama():
    n = 512; y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j]; r = np.hypot(x, y); a = fbm(n, n, 2, 90, 21, 1.35); b = fbm(n, n, 4, 160, 22, 1.2); q = np.clip(1.15 - r - .55 * (1 - a) + .12 * (b - .5), 0, 1); q = q / q.max(); borde = np.clip((1 - r) * 4, 0, 1); return np.dstack([q * borde, a, b])
def explosion(pos, tam=3, semilla=0, n=11):
    """Bola de fuego de láminas que miran a la cámara, esquirlas, onda y destello. Devuelve anima(edad en segundos)."""
    g = random.Random(semilla); P = []; im = imagen('llama', _llama)
    for i in range(n):
        m = bpy.data.materials.new('f'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); o = N.new('ShaderNodeOutputMaterial'); t = N.new('ShaderNodeTexImage'); t.image = im; t.extension = 'CLIP'; s = N.new('ShaderNodeSeparateColor'); L.new(t.outputs[0], s.inputs[0]); u = N.new('ShaderNodeTexCoord'); L.new(u.outputs['UV'], t.inputs[0])
        c = N.new('ShaderNodeMath'); c.operation = 'SUBTRACT'; c.use_clamp = True; L.new(s.outputs[0], c.inputs[0]); k = N.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.use_clamp = True; L.new(c.outputs[0], k.inputs[0]); k.inputs[1].default_value = 2.2; ra = N.new('ShaderNodeValToRGB'); e = ra.color_ramp.elements; e[0].color = (0, 0, 0, 1); e[1].position = 1; e[1].color = (1, .80, .45, 1)
        for p, q in ((.12, (.05, .012, .006, 1)), (.35, (.55, .07, .012, 1)), (.65, (1, .30, .05, 1))): e.new(p).color = q
        L.new(k.outputs[0], ra.inputs[0]); em = N.new('ShaderNodeEmission'); L.new(ra.outputs[0], em.inputs[0]); tr = N.new('ShaderNodeBsdfTransparent'); mx = N.new('ShaderNodeMixShader'); al = N.new('ShaderNodeMath'); al.operation = 'MULTIPLY'; al.use_clamp = True; al.inputs[1].default_value = 1.6; L.new(k.outputs[0], al.inputs[0]); L.new(al.outputs[0], mx.inputs[0]); L.new(tr.outputs[0], mx.inputs[1]); L.new(em.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], o.inputs[0]); m.cycles.emission_sampling = 'NONE'
        q = mete(malla([(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)]), m, liso=False); P.append((q, c, em, Vector([g.gauss(0, 1) for _ in range(3)]).normalized() * g.uniform(.1, .75), g.uniform(.5, 1.0), g.uniform(0, 6.28), g.uniform(0, .10)))
    E = [(bola(brillo('ff8a3a' if j % 3 else 'fff0c8', 26), pos, .001, n=4), Vector([g.gauss(0, 1) for _ in range(3)]).normalized() * g.uniform(3, 9), g.uniform(.012, .032)) for j in range(70)]; Z = [(roca(pos, .001, j, sub=3), Vector([g.gauss(0, 1) for _ in range(3)]).normalized() * g.uniform(1.2, 4.5), g.uniform(.05, .20), Vector((g.random() * 9, g.random() * 9, 0))) for j in range(16)]
    lu = foco(pos, 0, 'ff9a50', tam * .3)
    def an(d, cam):
        Q = (Vector(cam) - Vector(pos)).to_track_quat('Z', 'Y')
        for q, c, em, dir_, r, gi, ret in P: k = max(0, d - ret); cr = 1 - math.exp(-k * 5.5); q.location = Vector(pos) + dir_ * tam * cr * .9; q.scale = (max(1e-4, tam * r * cr * (1 + .25 * k)),) * 3; q.rotation_euler = (Q @ Quaternion((0, 0, 1), gi + k * .35)).to_euler(); c.inputs[1].default_value = min(1, .02 + k * .62); em.inputs[1].default_value = 7 * math.exp(-k * 5) + 1.1
        for q, v, r in E: q.location = Vector(pos) + v * tam * (1 - math.exp(-max(0, d) * 1.9)) * .8; q.scale = (max(1e-4, r * tam * .4 * math.exp(-max(0, d) * 1.7)) if d > 0 else 1e-4,) * 3
        for q, v, r, w in Z: q.location = Vector(pos) + v * tam * max(0, d) * .9; q.scale = (r * tam * .5 if d > .02 else 1e-4,) * 3; q.rotation_euler = w * d
        lu.data.energy = 1500 * tam * tam * math.exp(-max(0, d) * 5) if d >= 0 else 0
    return an

def rayo(color=ROJO, largo=2.6, r=.05): e = vacio(); bola(brillo(color, 26), (0, 0, 0), (r, largo, r), e, n=8); bola(humo(color, 3, 2.4), (0, 0, 0), (r * 4.5, largo * 1.15, r * 4.5), e, n=12); return e
def vuela(o, pos, dir_, alabeo=0): o.location = pos; o.rotation_euler = (Vector(dir_).to_track_quat('Y', 'Z') @ Quaternion((0, 1, 0), alabeo)).to_euler()
def camara(pos, mira, mm, V, alabeo=0, foco_=None, f=0):
    c = T.camara(pos, mira, mm, foco=foco_, f=f or 5.6, vertical=V); c.data.dof.use_dof = bool(f); c.data.clip_end = 6000; c.data.clip_start = .02
    c.rotation_euler = ((Vector(mira) - Vector(pos)).to_track_quat('-Z', 'Y') @ Quaternion((0, 0, 1), alabeo)).to_euler(); return c
