"""Taller del corto «Ya voy»: plastilina, tubos, cajas y los personajes. Blender como módulo (pip install bpy numpy, Python 3.13).
Unidades: metros de maqueta; z arriba; los personajes miran a −y."""
import bpy, math, random
import numpy as np
from mathutils import Vector, Matrix, Quaternion

AZAR = random.Random(5); BRILLOS = []          # nodos de ruido que «hierven» un poco en cada cuadro, como la plastilina tocada a mano
def lin(h): return tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4))
def limpia():
    bpy.ops.wm.read_factory_settings(use_empty=True); BRILLOS.clear(); _MAT.clear()

# ── materiales ──
_MAT = {}
def mat(color, tipo='barro', aspero=.62, luz=0, img=None):
    k = (color, tipo, aspero, luz, img)
    if k in _MAT: return _MAT[k]
    m = _MAT[k] = bpy.data.materials.new(f'{tipo}-{color}'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; c = (*lin(color), 1)
    b.inputs['Base Color'].default_value = c; b.inputs['Roughness'].default_value = aspero
    if tipo == 'liso': b.inputs['Coat Weight'].default_value = .5; return m
    if tipo == 'metal': b.inputs['Metallic'].default_value = 1; return m
    if tipo == 'luz':
        b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = luz
        if img:
            t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(img, check_existing=True); L.new(t.outputs[0], b.inputs['Emission Color']); b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Roughness'].default_value = .25
        return m
    # El relieve viene de una imagen y solo lo calcula lo que mira la cámara; los rebotes de luz ven un color liso (4 veces más rápido)
    co = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); t = N.new('ShaderNodeTexImage'); t.image = relieve(tipo); esc = dict(barro=2.2, piel=2.6, punto=1, tela=7, madera=1.6)[tipo]; mp.inputs['Scale'].default_value = (esc,) * 3
    if tipo != 'punto': t.projection = 'BOX'; t.projection_blend = .25
    if tipo in ('barro', 'piel'): BRILLOS.append(mp)
    L.new(co.outputs['UV' if tipo == 'punto' else 'Object'], mp.inputs[0]); L.new(mp.outputs[0], t.inputs[0]); f, d = dict(barro=(.42, .010), piel=(.20, .008), punto=(.9, .012), tela=(.4, .003), madera=(.4, .006))[tipo]
    bu = N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = f; bu.inputs['Distance'].default_value = d; L.new(t.outputs[0], bu.inputs['Height']); L.new(bu.outputs[0], b.inputs['Normal'])
    mx = N.new('ShaderNodeMixRGB'); q = dict(piel=.88, madera=.55, punto=.5).get(tipo, .8); mx.inputs[1].default_value = tuple(v * q for v in c[:3]) + (1,); mx.inputs[2].default_value = tuple(min(1, v * 1.1) for v in c[:3]) + (1,); L.new(t.outputs[0], mx.inputs[0]); L.new(mx.outputs[0], b.inputs['Base Color'])
    lp = N.new('ShaderNodeLightPath'); di = N.new('ShaderNodeBsdfDiffuse'); di.inputs[0].default_value = c; me = N.new('ShaderNodeMixShader'); L.new(lp.outputs['Is Camera Ray'], me.inputs[0]); L.new(di.outputs[0], me.inputs[1]); L.new(b.outputs[0], me.inputs[2]); L.new(me.outputs[0], N['Material Output'].inputs[0])
    return m
def relieve(tipo, n=512):
    """Imagen de relieve que se repite sin costuras: barro con huellas, punto de lana, tela o veta de madera."""
    k = 'relieve-' + tipo
    if k in bpy.data.images: return bpy.data.images[k]
    g = np.random.default_rng(3); fx = np.fft.fftfreq(n)[:, None] * n; fy = np.fft.fftfreq(n)[None] * n; R = np.hypot(fx, fy); y, x = np.mgrid[0:n, 0:n] / n
    def ruido(a, b, ax=1, ay=1): q = np.hypot(fx * ax, fy * ay); z = np.fft.ifft2(np.fft.fft2(g.normal(size=(n, n))) * ((q >= a) & (q <= b)) / np.maximum(q, 1)).real; return (z - z.min()) / (z.max() - z.min())
    if tipo in ('barro', 'piel'):
        h = .75 * ruido(1, 14) + .16 * ruido(14, 90)
        for _ in range(5):          # huellas dactilares
            cx, cy = g.random(2); dx, dy = (x - cx + .5) % 1 - .5, (y - cy + .5) % 1 - .5; a = g.random() * 6; u, v = dx * math.cos(a) + dy * math.sin(a), -dx * math.sin(a) + dy * math.cos(a); r = np.hypot(u, v * .7); h += .05 * np.sin(r * 420 + 5 * ruido(1, 4)) * np.exp(-(r / .10) ** 4)
    elif tipo == 'punto': t = np.abs((x * 2) % 1 - .5) * 2; f = (y * 2 + t * .5) % 1; h = np.sin(f * math.pi) ** .7 * (1 - np.abs(t - .5) * 2) ** .45
    elif tipo == 'tela': h = .5 * (np.sin(x * 64 * 2 * math.pi) * np.sin(y * 64 * 2 * math.pi)) + ruido(4, 120)
    else: h = ruido(1, 60, .12, 1) + .4 * ruido(1, 8)
    h = (h - h.min()) / (h.max() - h.min()); im = bpy.data.images.new(k, n, n, float_buffer=False); im.colorspace_settings.name = 'Non-Color'; q = np.ones((n, n, 4), np.float32); q[..., :3] = h[..., None]; im.pixels.foreach_set(q.ravel()); im.pack(); return im

# ── piezas ──
def mete(me, m, padre=None, pos=(0, 0, 0), rot=(0, 0, 0), esc=(1, 1, 1), liso=True):
    o = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(o); o.location, o.rotation_euler, o.scale = pos, rot, esc; o.parent = padre
    if m: me.materials.clear(); me.materials.append(m)
    if liso and hasattr(me, 'polygons'): me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o
def malla(v, f, uv=None):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(p) for p in v], [], f); me.update()
    if uv is not None:
        l = me.uv_layers.new()
        for p in me.polygons:
            us = [uv[me.loops[i].vertex_index] for i in p.loop_indices]
            for i, (a, b) in zip(p.loop_indices, us): l.data[i].uv = (a, b)
    return me
_ESF = {}
def bola(m, pos=(0, 0, 0), r=(.1, .1, .1), padre=None, rot=(0, 0, 0), n=28, corte=None, bulto=0):
    """Esfera; corte=(el0) deja solo la parte de arriba de esa altura (−1..1). bulto: deformación a mano."""
    r = (r,) * 3 if isinstance(r, (int, float)) else r; e0 = -math.pi / 2 if corte is None else math.asin(corte); v, f = [], []; a, b = n * 2, n; s = AZAR.random() * 99
    for i in range(b + 1):
        e = e0 + (math.pi / 2 - e0) * i / b
        for j in range(a): t = 2 * math.pi * j / a; v.append(Vector((math.cos(t) * math.cos(e), math.sin(t) * math.cos(e), math.sin(e))))
    if bulto: v = [p * (1 + bulto * (math.sin(p.x * 3 + s) + math.sin(p.y * 3.7 + s * 2) + math.sin(p.z * 3.3 + s * 3)) / 3) for p in v]
    for i in range(b):
        for j in range(a): f.append((i * a + j, i * a + (j + 1) % a, (i + 1) * a + (j + 1) % a, (i + 1) * a + j))
    return mete(malla(v, f), m, padre, pos, rot, r)
def torno(perfil, m, padre=None, pos=(0, 0, 0), n=72, arco=None, onda=0, k=0, uvs=(30, 20), gordo=0, rot=(0, 0, 0)):
    """Superficie de revolución (perfil suave de (r, z)); arco=(a0, a1) la deja abierta; onda·k: pliegues de falda."""
    P = suave(perfil, 6); a0, a1 = arco or (0, 2 * math.pi); v, uv, f = [], [], []; c = n + 1
    for i, (r, z) in enumerate(P):
        q = i / (len(P) - 1)
        for j in range(c): t = a0 + (a1 - a0) * j / n; R = r * (1 + onda * math.cos(k * t) * max(0, 1 - q * 1.6)); v.append((R * math.cos(t), R * math.sin(t), z)); uv.append((j / n * uvs[0], q * uvs[1]))
    for i in range(len(P) - 1):
        for j in range(n): f.append((i * c + j, i * c + j + 1, (i + 1) * c + j + 1, (i + 1) * c + j))
    o = mete(malla(v, f, uv), m, padre, pos, rot)
    if gordo: s = o.modifiers.new('g', 'SOLIDIFY'); s.thickness = gordo; s.offset = 1; b = o.modifiers.new('b', 'BEVEL'); b.width = gordo * .45; b.segments = 3
    return o
def suave(p, k):
    p = [Vector(q) for q in p]; o = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(0, i - 1)], p[i], p[i + 1], p[min(len(p) - 1, i + 2)]
        for j in range(k): t = j / k; o.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return o + [p[-1]]
def tubo(pts, r, m, padre=None, cerrado=False, res=5):
    """Rollito de plastilina por esos puntos; r fijo o uno por punto."""
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1; cu.bevel_resolution = res; cu.use_fill_caps = True; sp = cu.splines.new('POLY'); pone(cu, pts, r, cerrado); o = mete(cu, m, padre, liso=False); return o
def pone(cu, pts, r, cerrado=False, punta=.55):
    P = [Vector(p) for p in pts]; R = [r] * len(P) if isinstance(r, (int, float)) else list(r)
    if len(P) > 2 and not cerrado: Q = suave(P, 5); R = [np.interp(i / 5, range(len(R)), R) for i in range(len(Q))]; P = Q
    sp = cu.splines[0]
    if len(sp.points) != len(P):
        cu.splines.clear(); sp = cu.splines.new('POLY'); sp.points.add(len(P) - 1)
    sp.use_cyclic_u = cerrado; sp.use_smooth = True
    if not cerrado:                      # puntas redondas
        R = list(R); R[0] *= punta; R[-1] *= punta
    for q, a, b in zip(sp.points, P, R): q.co = (*a, 1); q.radius = b
def caja(m, pos, tam, padre=None, rot=(0, 0, 0), bisel=.015, seg=3):
    x, y, z = (t / 2 for t in tam); v = [(a, b, c) for a in (-x, x) for b in (-y, y) for c in (-z, z)]; o = mete(malla(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]), m, padre, pos, rot, liso=bool(bisel))
    if bisel: b = o.modifiers.new('b', 'BEVEL'); b.width = min(bisel, min(tam) * .49); b.segments = seg; b.harden_normals = False; w = o.modifiers.new('w', 'WEIGHTED_NORMAL')
    return o
def vacio(padre=None, pos=(0, 0, 0)): o = bpy.data.objects.new('v', None); bpy.context.collection.objects.link(o); o.parent = padre; o.location = pos; return o

# ── personajes ──
class Persona:
    """Muñeco de plastilina. Medidas por parámetros; se posa cuadro a cuadro con pose()."""
    def __init__(s, alto=1.0, cab=(.235, .225, .25), piel='c98a62', hombro=.17, zh=.86, brazo=.23, grosor=.062, manga='2f8f8a', tman='punto', labio='a8574a', ojo=.052, zc=1.12, pupila='1c1412'):
        s.raiz = vacio(); s.torso = vacio(s.raiz); s.cab = vacio(s.torso, (0, -.015, zc)); s.R = Vector(cab); s.zc = zc; s.piel = mat(piel, 'piel', .55); s.osc = mat('%02x%02x%02x' % tuple(int(int(piel[i:i + 2], 16) * .74) for i in (0, 2, 4)), 'piel', .6)
        s.hom, s.zh, s.L, s.g = hombro, zh, brazo, grosor; s.tr = ojo
        bola(s.piel, r=cab, padre=s.cab, n=40, bulto=.012); bola(s.piel, (0, 0, zc - cab[2] * .98), (.075, .07, .09), s.torso)
        # ojos: bola, pupila y párpado que gira
        s.ojos = []
        for l in (-1, 1):
            c = s.en(l * .36, .10, -.035); e = vacio(s.cab, c); bola(mat('f7f2ea', 'liso', .18), r=ojo, padre=e); p = vacio(e); bola(mat(pupila, 'liso', .12), (0, -ojo * .93, 0), (ojo * .5, ojo * .2, ojo * .5), p); bola(mat('ffffff', 'luz', .3, 1.2), (ojo * .17, -ojo * 1.12, ojo * .2), ojo * .1, p)
            k = vacio(e); bola(s.piel, r=ojo * 1.1, padre=k, corte=0); k2 = vacio(e); bola(s.piel, r=ojo * 1.09, padre=k2, corte=0, rot=(math.pi, 0, 0)); ra = tubo([(math.sin(q) * ojo * .74, -ojo * 1.10 * math.cos(q * .8), -ojo * .28 + ojo * .42 * math.cos(q * 1.5)) for q in np.linspace(-1, 1, 9)], ojo * .075, mat('3a231b', 'liso', .5), e); s.ojos.append((e, p, k, k2, ra))
        s.labio = mat(labio, 'piel', .5); s.boca = [None] * 4; s.labios = tubo([(0, 0, 0)] * 3, .01, s.labio, s.cab)
        s.cejas = [tubo([(0, 0, 0)] * 4, .01, s.osc, s.cab) for _ in (0, 1)]; s.rceja = .013
        s.brazos = [tubo([(0, 0, 0)] * 3, grosor, mat(manga, tman, .8)) for _ in (0, 1)]; s.manos = [s._mano(l) for l in (-1, 1)]
        s.pies = []
    def en(s, az, el, fuera=0):
        d = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))); p = Vector((d.x * s.R.x, d.y * s.R.y, d.z * s.R.z)); return p * (1 + fuera / p.length)
    def _mano(s, l):
        """Palma hacia −z local, dedos hacia +y local. Dos formas: abierta y agarrando."""
        b = vacio(); g = .021 * s.g / .062; esc = s.g / .062; F = []
        bola(s.piel, (0, .045 * esc, 0), (.046 * esc, .052 * esc, .027 * esc), b)
        for cerr in (0, 1):
            h = vacio(b)
            for i in range(4):
                x = (-.033 + .022 * i) * esc; la = (.058, .068, .066, .052)[i] * esc; y0 = .082 * esc
                tubo([(x, y0 - .02, 0), (x * 1.12, y0 + la * .5, -.004), (x * 1.18, y0 + la, -.012)] if not cerr else [(x, y0 - .02, 0), (x, y0 + la * .45, -.012), (x, y0 + la * .42, -.05 * esc), (x, y0 + la * .02, -.062 * esc)], g * .82, s.piel, h)
            tubo([(-l * .035 * esc, .03 * esc, -.004), (-l * .068 * esc, .058 * esc, -.014), (-l * .07 * esc, .088 * esc, -.024)] if not cerr else [(-l * .035 * esc, .03 * esc, -.006), (-l * .058 * esc, .05 * esc, -.035 * esc), (-l * .03 * esc, .075 * esc, -.062 * esc)], g * .95, s.piel, h); F.append(h)
        c = bpy.data.objects.new('puño', None); return b, F, l
    def puno(s, m, r=None):
        for b, _, _ in s.manos: t = [(math.cos(a) * (r or s.g * .92), 0, math.sin(a) * (r or s.g * .92) * .8) for a in np.linspace(0, 2 * math.pi, 25)[:-1]]; tubo(t, s.g * .24, m, b, cerrado=True)
    def parche(s, i, cx, cy, w, h, sonr, m, fuera, y0=-1, y1=1):
        """Trozo de boca pegado a la curva de la cara. Rejilla en un disco; y0..y1 recorta (lengua, dientes)."""
        v, f = [], []; A, B = 24, 5
        for b in range(B + 1):
            for a in range(A):
                t = 2 * math.pi * a / A; q = b / B; x, y = q * math.cos(t), max(y0, min(y1, q * math.sin(t) if abs(math.sin(t)) > 0 else 0)); v.append(s.en(cx + x * w, cy + y * h + sonr * x * x, fuera))
        for b in range(B):
            for a in range(A): f.append((b * A + a, b * A + (a + 1) % A, (b + 1) * A + (a + 1) % A, (b + 1) * A + a))
        me = malla(v, [q[::-1] for q in f])
        if s.boca[i] is None: s.boca[i] = mete(me, m, s.cab)
        else: o = s.boca[i]; vieja = o.data; me.materials.append(m); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o.data = me; bpy.data.meshes.remove(vieja)
        s.boca[i].hide_render = h < .035
    def pose(s, pos=(0, 0, 0), giro=0, inclina=0, lado=0, cab=(0, 0, 0), ojos=(1, 1), mira=(0, 0), boca=(0, .2, .1), cejas=(0, 0), manos=None, dedos=(0, 0), codo=(None, None), respira=0):
        """giro/inclina/cab en grados. boca=(abre 0..1, ancho, sonrisa). cejas=(sube, frunce). manos=[(pos mundo, rot euler grados)|None]*2"""
        g = math.radians; s.raiz.location = pos; s.raiz.rotation_euler = (0, 0, g(giro)); s.torso.rotation_euler = (g(inclina), g(lado), 0); s.torso.scale = (1 + respira * .006, 1 + respira * .01, 1 + respira * .004)
        s.cab.rotation_mode = 'YXZ'; s.cab.rotation_euler = (g(cab[0]), g(cab[2]), g(cab[1]))
        for i, (e, p, k, k2, ra) in enumerate(s.ojos):
            p.rotation_euler = (g(-mira[1]), 0, g(mira[0])); ab = ojos[i] if isinstance(ojos, (tuple, list)) else ojos; cerr = ab < .25; ra.hide_render = not cerr
            for o in p.children: o.hide_render = cerr
            k.rotation_euler = (g(88 - 138 * max(0, ab) ** .6), 0, 0); k2.rotation_euler = (g(22 + 40 * ab), 0, 0)
        a, w, so = boca; ce = -.46; h = .02 + .24 * a; s.parche(0, 0, ce, w, h, so, mat('4a1218', 'liso', .4), .004); s.parche(1, 0, ce - h * .52, w * .62, h * .42, so * .5, mat('d8706c', 'liso', .4), .0065); s.parche(2, 0, ce + h * .72, w * .74, h * .22, so * .6, mat('fbf6ec', 'liso', .25), .0075)
        s.boca[1].hide_render = s.boca[2].hide_render = a < .3
        T = np.linspace(0, 2 * math.pi, 33)[:-1]; pone(s.labios.data, [s.en(w * 1.02 * math.cos(t), ce + h * 1.04 * math.sin(t) + so * math.cos(t) ** 2, .005) for t in T], .0095 + .002 * a, True)
        for i, c in enumerate(s.cejas):
            l = (-1, 1)[i]; pone(c.data, [s.en(l * (.17 + .13 * j), .42 + cejas[0] * .12 + (.035, .06, .05, .0)[j] + cejas[1] * (-.09, -.03, .02, .03)[j], .012) for j in range(4)], [s.rceja * .8, s.rceja, s.rceja, s.rceja * .6])
        bpy.context.view_layer.update(); M = s.torso.matrix_world
        for i, l in enumerate((-1, 1)):
            H = M @ Vector((l * s.hom, 0, s.zh)); b, F, _ = s.manos[i]
            t = manos[i] if manos and manos[i] else (M @ Vector((l * (s.hom + .1), -.03, s.zh - s.L * 1.78)), (-90, 0, 0), True)
            P = Vector(t[0]); d = P - H; n = min(d.length, s.L * 1.98); P = H + d.normalized() * n; cx = math.sqrt(max(0, s.L ** 2 - (n / 2) ** 2)); hint = M.to_3x3() @ Vector(codo[i] or (l * .75, .35, -.8)); u = d.normalized(); hint = (hint - u * hint.dot(u)).normalized(); E = H + u * n / 2 + hint * cx
            R = Matrix.Rotation(g(t[1][2]), 3, 'Z') @ Matrix.Rotation(g(t[1][0]), 3, 'X') @ Matrix.Rotation(g(t[1][1]), 3, 'Y')
            if len(t) > 2: R = M.to_3x3().normalized() @ R
            b.matrix_world = Matrix.Translation(P) @ R.to_4x4(); eje = R @ Vector((0, 1, 0)); dentro = M @ Vector((l * s.hom * .45, 0, s.zh - .02)); pone(s.brazos[i].data, [dentro, H, H.lerp(E, .55) + hint * .006, E, E.lerp(P, .55), P - eje * .004], [s.g * .9, s.g * 1.14, s.g * 1.08, s.g, s.g * .95, s.g * .9], punta=1)
            for j, h in enumerate(F):
                for o in h.children: o.hide_render = j != int(dedos[i])

def flores(o_perfil, padre, n, cols, z0, z1, onda=0, k=0, r=.017, atras=True):
    """Florecitas de plastilina pegadas a la falda."""
    P = suave(o_perfil, 6); puestos = []
    for _ in range(n * 30):
        if len(puestos) >= n: break
        q = AZAR.uniform(0, 1); i = q * (len(P) - 1); a, b = P[int(i)], P[min(len(P) - 1, int(i) + 1)]; R, z = a.lerp(b, i % 1)
        if not z0 < z < z1: continue
        t = AZAR.uniform(0, 2 * math.pi); R *= 1 + onda * math.cos(k * t) * max(0, 1 - q * 1.6); p = Vector((R * math.cos(t), R * math.sin(t), z))
        if any((p - x).length < r * 4.4 for x in puestos): continue
        puestos.append(p); nz = (a.x - b.x) / max(1e-6, (b - a).length); d = Vector((math.cos(t), math.sin(t), nz)).normalized(); rot = d.to_track_quat('Z', 'Y').to_euler(); e = vacio(padre, p); e.rotation_euler = rot; c = AZAR.choice(cols)
        for j in range(5): w = 2 * math.pi * j / 5; bola(mat(c), (math.cos(w) * r * .8, math.sin(w) * r * .8, 0), (r * .62, r * .62, r * .3), e, n=8)
        bola(mat('f4c542'), (0, 0, r * .15), (r * .42, r * .42, r * .32), e, n=8)

def abuela():
    s = Persona(piel='cf9068', manga='3a9d94', hombro=.175, zh=.835, zc=1.13, brazo=.235); cana = 'e9e6e1'
    falda = [(.30, .10), (.315, .13), (.285, .32), (.235, .52), (.205, .64), (.20, .76), (.165, .87), (.085, .93), (.05, .95)]; torno(falda, mat('f3e9d7', 'tela', .85), s.torso, onda=.045, k=11, n=132); flores(falda, s.torso, 62, ['d9475b', 'e87f9b', '4a7fc1'], .13, .72, .045, 11)
    torno([(.262, .43), (.243, .52), (.226, .64), (.222, .76), (.186, .865), (.11, .93)], mat('3a9d94', 'punto', .85), s.torso, n=120, arco=(-math.pi / 2 + .42, 1.5 * math.pi - .42), uvs=(34, 17), gordo=.016)
    for l in (-1, 1):       # vuelta del saco, zapatos y medias
        a = -math.pi / 2 + l * .42; tubo([(r * math.cos(a), r * math.sin(a), z) for r, z in ((.272, .43), (.253, .52), (.238, .64), (.234, .76), (.198, .865), (.13, .93))], .014, mat('2f857d', 'barro'), s.torso)
        torno([(.048, .02), (.045, .10), (.05, .2)], mat('d8b79a', 'tela'), s.raiz, (l * .09, 0, 0)); s.pies.append(bola(mat('6d3b2e', 'liso', .4), (l * .095, -.045, .035), (.062, .105, .045), s.raiz))
        # cuello blanco y aretes
        tubo([(l * .02, -.105, .925), (l * .07, -.115, .905), (l * .105, -.07, .925), (l * .1, .0, .945)], [.016, .026, .024, .016], mat('fdfaf3', 'tela'), s.torso); e = s.en(l * 1.50, -.02, -.004); bola(s.piel, e, (.024, .04, .058), s.cab, bulto=.05); bola(mat('fbf4ea', 'liso', .15), e + Vector((l * .012, -.012, -.062)), .016, s.cab)
    for z in (.50, .60, .70, .80): a = -math.pi / 2 + .42; r = np.interp(z, (.43, .52, .64, .76, .865), (.272, .253, .238, .234, .198)); bola(mat('f4c542', 'liso', .3), (r * math.cos(a) + .012, r * math.sin(a) - .012, z), (.016, .009, .016), s.torso)
    s.puno(mat('2f857d', 'barro'))
    # nariz, cachetes y arrugas
    bola(s.piel, s.en(0, -.10, .012), (.040, .044, .036), s.cab, bulto=.03); nz = mat('d8866a', 'piel', .55)
    for l in (-1, 1):
        bola(nz, s.en(l * .58, -.26, -.016), (.05, .032, .042), s.cab, rot=(0, 0, l * .5))
        tubo([s.en(l * x, y, .000) for x, y in ((.21, -.16), (.31, -.27), (.37, -.42))], .0042, s.osc, s.cab); [tubo([s.en(l * (.64 + .02 * j), .13 - .07 * j, 0), s.en(l * (.74 + .02 * j), .16 - .105 * j, 0)], .0035, s.osc, s.cab) for j in range(3)]
        tubo([s.en(l * x, y, .001) for x, y in ((.20, -.045), (.34, -.09), (.50, -.05))], .0040, s.osc, s.cab)
    for j, y in enumerate((.60, .69)): tubo([s.en(x, y + .03 * math.cos(x * 5), .000) for x in np.linspace(-.3 + j * .06, .3 - j * .06, 5)], .0038, s.osc, s.cab)
    # pelo blanco recogido en un moño, mechón a mechón
    m, m2 = mat(cana, 'barro', .6), mat('d6d1ca', 'barro', .65); mono = Vector((0, .75, .66)).normalized()
    bola(m2, (0, .022, .018), (s.R.x * 1.03, s.R.y * 1.02, s.R.z * 1.03), s.cab, rot=(-.72, 0, 0), corte=.06)
    for i in range(46):
        a = (i + .5) / 46 * 2 - 1; az = a * 1.72; el = .98 - .20 * abs(a) - .72 * abs(a) ** 3 ; d0 = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))); pts = []
        for q in np.linspace(0, 1, 9): d = d0.lerp(mono, q).normalized(); d += Vector((0, 0, .10 * math.sin(q * math.pi))) * (1 - abs(a)); d.normalize(); pts.append(Vector((d.x * s.R.x, d.y * s.R.y, d.z * s.R.z)) * (1.03 + .07 * math.sin(q * math.pi) + AZAR.uniform(-.006, .006)))
        tubo(pts, [.011, .016, .017, .017, .017, .017, .016, .014, .010], m if i % 3 else m2, s.cab, res=3)
    c = Vector((mono.x * s.R.x, mono.y * s.R.y, mono.z * s.R.z)) * 1.24; bola(m2, c, .078, s.cab)
    e = vacio(s.cab, c); e.rotation_euler = mono.to_track_quat('Z', 'Y').to_euler()
    for j in range(4): h = np.linspace(0, 1, 14); tubo([(.083 * math.sin(math.pi * q * .93 + .1) * math.cos(j * math.pi / 2 + q * 3.4), .083 * math.sin(math.pi * q * .93 + .1) * math.sin(j * math.pi / 2 + q * 3.4), .083 * math.cos(math.pi * q * .93 + .1)) for q in h], .0165, m, e, res=3)
    for i, x in enumerate(s.cejas): x.data.materials.clear(); x.data.materials.append(m)
    s.rceja = .014
    # gafas
    oro = mat('8c2f39', 'liso', .25); s.gafas = vacio(s.cab)
    for l in (-1, 1):
        c = s.en(l * .36, .09, .040); e = vacio(s.gafas, c); e.rotation_euler = (0, 0, l * .22); tubo([(math.cos(t) * .079, 0, math.sin(t) * .072) for t in np.linspace(0, 2 * math.pi, 41)[:-1]], .0078, oro, e, cerrado=True)
        tubo([c + Vector((l * .076, .012, .012)), s.en(l * 1.0, .10, .024), s.en(l * 1.46, .10, .012)], .0062, oro, s.gafas)
    tubo([s.en(-.13, .105, .036), s.en(0, .135, .034), s.en(.13, .105, .036)], .007, oro, s.gafas)
    return s

def nina():
    """Lucía, seis o siete años: vestido amarillo, dos coletas y gorrito de cumpleaños."""
    s = Persona(piel='c4814f', cab=(.215, .205, .22), manga='f6f1e7', tman='tela', hombro=.115, zh=.515, zc=.765, brazo=.155, grosor=.043, labio='b0524c', ojo=.054, pupila='241510'); neg = mat('2a1a14', 'barro', .5); ama = mat('f2b632', 'tela', .8)
    falda = [(.235, .10), (.245, .125), (.205, .27), (.135, .40), (.125, .47), (.12, .53), (.05, .585)]; torno(falda, ama, s.torso, onda=.07, k=9, n=108); torno([(.139, .385), (.139, .415)], mat('e2556a', 'tela'), s.torso, gordo=.01); flores(falda, s.torso, 26, ['ffffff'], .12, .36, .07, 9, r=.013)
    for l in (-1, 1):
        torno([(.032, .02), (.032, .10), (.035, .18)], mat('fdfaf3', 'tela'), s.raiz, (l * .065, 0, 0)); s.pies.append(bola(mat('d9475b', 'liso', .3), (l * .068, -.035, .03), (.047, .078, .036), s.raiz)); bola(s.piel, s.en(l * 1.5, -.04, -.004), (.02, .034, .046), s.cab); bola(mat('d9705c', 'piel'), s.en(l * .60, -.28, -.02), (.046, .03, .038), s.cab, rot=(0, 0, l * .5))
        # coletas
        c = s.en(l * 1.95, .30, .03); tubo([c + Vector((0, math.sin(t) * .024, math.cos(t) * .024)) for t in np.linspace(0, 6.28, 13)[:-1]], .012, mat('e2556a', 'liso'), s.cab, cerrado=True)
        for j in range(5): a = j * 1.257; o = Vector((l * .02, .03 * math.cos(a), .03 * math.sin(a))); tubo([c, c + Vector((l * .07, .02, .02)) + o * 1.1, c + Vector((l * .115, .035, -.07)) + o * 1.2, c + Vector((l * .10, .04, -.155)) + o * .6], [.016, .026, .024, .010], neg, s.cab, res=3)
    bola(s.piel, s.en(0, -.13, .006), (.027, .028, .024), s.cab); bola(neg, (0, .016, .014), (s.R.x * 1.035, s.R.y * 1.03, s.R.z * 1.035), s.cab, rot=(-.62, 0, 0), corte=-.02)
    for i in range(30):     # flequillo y raya al medio
        a = (i + .5) / 30 * 2 - 1; l = 1 if a > 0 else -1; q0 = Vector((.02 * l, -.35, .95)).normalized(); az = a * 1.75; el = .60 - .42 * abs(a) ** 2; q1 = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
        tubo([Vector((d.x * s.R.x, d.y * s.R.y, d.z * s.R.z)) * 1.045 for d in (q0.lerp(q1, q).normalized() for q in np.linspace(0, 1, 6))], [.010, .015, .017, .017, .015, .009], neg, s.cab, res=3)
    g = vacio(s.cab, (0, .03, s.R.z * .98)); g.rotation_euler = (.10, .10, 0); torno([(.088, 0), (.045, .11), (.004, .215)], mat('4a7fc1', 'barro'), g, n=40); bola(mat('f4c542'), (0, 0, .222), .024, g)
    for z, r in ((.03, .077), (.075, .060), (.12, .042)): tubo([(math.cos(t) * r, math.sin(t) * r, z) for t in np.linspace(0, 6.28, 25)[:-1]], .0075, mat('fbf6ec'), g, cerrado=True)
    s.puno(mat('e2556a', 'barro')); s.rceja = .011
    for x in s.cejas: x.data.materials.clear(); x.data.materials.append(neg)
    return s
def pastelero():
    s = Persona(piel='b8784e', cab=(.225, .22, .24), manga='fbf6ec', tman='tela', hombro=.20, zh=.93, zc=1.24, brazo=.26, grosor=.068, labio='96503f', ojo=.048); neg = mat('3a2a22', 'barro', .55)
    torno([(.20, .1), (.25, .3), (.275, .55), (.26, .74), (.215, .93), (.10, 1.0), (.05, 1.03)], mat('fbf6ec', 'tela'), s.torso); torno([(.262, .1), (.268, .3), (.288, .55), (.272, .74), (.228, .92)], mat('d9475b', 'tela'), s.torso, arco=(-math.pi / 2 - .95, -math.pi / 2 + .95), gordo=.01)
    bola(s.piel, s.en(0, -.10, .012), (.044, .05, .042), s.cab); [bola(s.piel, s.en(l * 1.5, -.02, -.004), (.024, .04, .056), s.cab) for l in (-1, 1)]; [bola(mat('cf7358', 'piel'), s.en(l * .6, -.25, -.018), (.048, .032, .04), s.cab, rot=(0, 0, l * .5)) for l in (-1, 1)]
    for l in (-1, 1): tubo([s.en(l * .02, -.27, .014), s.en(l * .20, -.29, .022), s.en(l * .38, -.22, .016)], [.022, .03, .010], neg, s.cab)
    bola(neg, (0, .02, .0), (s.R.x * 1.03, s.R.y * 1.03, s.R.z * 1.03), s.cab, rot=(-.95, 0, 0), corte=-.05); g = vacio(s.cab, (0, .02, s.R.z * .72)); g.rotation_euler = (-.08, 0, 0); torno([(.185, -.02), (.19, .07), (.188, .09)], mat('fdfbf6', 'tela'), g)
    for j in range(9): a = j * .698; bola(mat('fdfbf6', 'tela'), (.115 * math.cos(a), .115 * math.sin(a), .15), (.105, .105, .095), g)
    bola(mat('fdfbf6', 'tela'), (0, 0, .19), .13, g); s.rceja = .015
    for x in s.cejas: x.data.materials.clear(); x.data.materials.append(neg)
    return s
def telefono():
    """Teléfono grande de maqueta; la pantalla mira a −y local."""
    e = vacio(); caja(mat('20242c', 'liso', .3), (0, 0, 0), (.128, .016, .262), e, bisel=.016, seg=5); v = [(-.057, -.0086, -.124), (.057, -.0086, -.124), (.057, -.0086, .124), (-.057, -.0086, .124)]
    p = mete(malla(v, [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)]), mat('0a0c10', 'liso', .2), e, liso=False); return e, p

def camara(pos, mira, mm=50, foco=None, f=2.8, vertical=True):
    c = bpy.context.scene.camera
    if not c: d = bpy.data.cameras.new('c'); c = bpy.data.objects.new('c', d); bpy.context.collection.objects.link(c); bpy.context.scene.camera = c
    c.location = pos; c.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = mm; c.data.sensor_width = 24; c.data.sensor_fit = 'VERTICAL' if vertical else 'HORIZONTAL'; c.data.sensor_height = 36; c.data.dof.use_dof = True; c.data.dof.focus_distance = (Vector(foco or mira) - Vector(pos)).length; c.data.dof.aperture_fstop = f
    return c
def motor(w, h, muestras=24):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.device = 'CPU'; c.samples = muestras; c.use_light_tree = False; c.use_adaptive_sampling = True; c.adaptive_threshold = .06; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_prefilter = 'FAST'; c.denoising_quality = 'BALANCED'; c.max_bounces = 3; c.diffuse_bounces = 2; c.glossy_bounces = c.transmission_bounces = 1; c.use_fast_gi = True; c.fast_gi_method = 'REPLACE'; c.ao_bounces_render = 1; s.world.light_settings.distance = 1.2; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 4
    s.render.resolution_x, s.render.resolution_y = w, h; s.render.resolution_percentage = 100; s.render.use_persistent_data = True; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .22; s.render.image_settings.file_format = 'JPEG'; s.render.image_settings.quality = 96
def area(pos, mira, tam, fuerza, color='ffffff'):
    d = bpy.data.lights.new('l', 'AREA'); d.size = tam; d.energy = fuerza; d.color = lin(color); o = bpy.data.objects.new('l', d); bpy.context.collection.objects.link(o); o.location = pos; o.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; return o
def cielo(color, fuerza): w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (*lin(color), 1); b.inputs[1].default_value = fuerza
def hierve(n):
    for i, x in enumerate(BRILLOS): x.inputs['Location'].default_value = (i * .37 + n * .013, i * .71 + n * .009, i * .13)
