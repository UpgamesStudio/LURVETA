#!/usr/bin/env python3
"""
Construye la casa del film y hornea su luz con Cycles (Blender como módulo: pip install bpy numpy fonttools brotli shapely, Python 3.13).
  python construir.py geo                 geometría → luz/casa.bin, luz/arbol.bin, luz/casa.json
  python construir.py luz 3 dia [128]     luz de la sala 3 a su hora (o «noche»), con esas muestras → luz/3-dia.bin (RGB16F)
  python construir.py ver 0 salida.png    prueba rápida de una sala en Cycles
Coordenadas del film: x hacia el agua, y arriba, el recorrido va hacia −z. Blender: (x, −z, y).
La luz horneada es todo menos el sol directo: ese lo calcula video.html en cada cuadro, para que se mueva.
"""
import bpy, bmesh, sys, os, json, math, random
import numpy as np
from mathutils import Matrix, Vector

AQUI = os.path.dirname(os.path.abspath(__file__)); LUZ = os.path.join(AQUI, 'luz'); os.makedirs(LUZ, exist_ok=True)
SALAS, L, W, H = 8, 8.0, 4.5, 5.6
RES = 2048
# hora de cada sala: dirección hacia el sol, color del sol, color del cielo (cénit y horizonte), lámparas
HORAS = [
    dict(sol=(.74, .20, .52), cs=(5.2, 2.5, 1.05), z=(.20, .30, .56), h=(1.0, .60, .42), lamp=0),
    dict(sol=(.72, .42, .42), cs=(6.4, 4.6, 2.9), z=(.26, .46, .86), h=(.95, .86, .76), lamp=0),
    dict(sol=(.62, .72, .18), cs=(7.2, 6.3, 5.1), z=(.26, .50, .98), h=(.80, .90, 1.0), lamp=0),
    dict(sol=(.72, .58, -.16), cs=(7.0, 5.7, 4.1), z=(.26, .48, .92), h=(.90, .90, .88), lamp=.25),
    dict(sol=(.76, .30, -.40), cs=(6.4, 3.5, 1.5), z=(.24, .36, .64), h=(1.2, .74, .42), lamp=0),
    dict(sol=(.80, .13, -.50), cs=(4.2, 1.9, .95), z=(.24, .26, .50), h=(1.15, .60, .46), lamp=.3),
    dict(sol=(.80, -.05, -.50), cs=(0, 0, 0), z=(.055, .085, .20), h=(.38, .20, .24), lamp=1),
    dict(sol=(.80, -.3, -.50), cs=(0, 0, 0), z=(.010, .018, .050), h=(.030, .045, .10), lamp=1)]
NOCHE = dict(HORAS[7])

def lin(h): return tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4))
YESO, PIEDRA, ROBLE, BRONCE, LINO, BARRO, NEGRO = (.74, .68, .60), (.58, .52, .45), (.42, .25, .13), (.09, .065, .045), (.62, .55, .46), (.55, .27, .16), (.03, .028, .027)
M = dict(yeso=0, piso=1, madera=2, metal=3, tela=4, barro=5, liso=6, lampara=7, hoja=8, terraza=9, letra=10)
azar = random.Random(7)
MUROS = ['efe6d8', 'e6dccb', 'f1ece3', '4a2219', 'd9a878', 'dba897', 'b9b09f', '4b4541']   # un color por sala; la fachada es siempre de yeso claro
NOMBRES = [(None, 'Un solo lugar para crear'), ('Academy', 'Programación con certificado'), ('Biblioteca', 'Juegos, mods, apps y software'), ('Videos', 'Tutoriales y gameplays'), ('Blogs', 'Tu propio sitio, con tu dominio'), ('Chats', 'Privados y en grupo'), ('Business', 'Tu equipo y tus números'), ('Nexa', 'La IA que lo hace por ti')]

# ── modelado: cada pieza deja triángulos con color y material ──
class Malla:
    def __init__(s): s.bm = bmesh.new(); s.c = s.bm.loops.layers.float_color.new('c'); s.m = s.bm.faces.layers.int.new('m')
    def mete(s, bm, mat, color, m):
        me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); [me.attributes.remove(a) for a in list(me.attributes) if not a.is_required and a.name not in ('sharp_face', 'sharp_edge', '.corner_vert', '.corner_edge', '.edge_verts', 'position')]; me.transform(mat); n0 = len(s.bm.faces); s.bm.from_mesh(me); bpy.data.meshes.remove(me); s.bm.faces.ensure_lookup_table()
        for f in s.bm.faces[n0:]:
            f[s.m] = M[m]
            for l in f.loops: l[s.c] = (*color, 1)
    def caja(s, x0, x1, y0, y1, z0, z1, color, m, b=0, seg=3, giro=0):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(x1 - x0, z1 - z0, y1 - y0), verts=bm.verts)
        if b: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(b, .49 * min(x1 - x0, y1 - y0, z1 - z0)), segments=seg, profile=.5, affect='EDGES'); [setattr(f, 'smooth', True) for f in bm.faces]
        s.mete(bm, Matrix.Translation(((x0 + x1) / 2, -(z0 + z1) / 2, (y0 + y1) / 2)) @ Matrix.Rotation(giro, 4, 'Z'), color, m)
    def torno(s, x, y, z, perfil, color, m, n=40):
        bm = bmesh.new(); anillos = [[bm.verts.new((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), h)) for i in range(n)] for r, h in perfil]
        for a, b in zip(anillos, anillos[1:]):
            for i in range(n): f = bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])); f.smooth = True
        for q, r in ((anillos[0], True), (anillos[-1], False)):
            if perfil[0 if r else -1][0] > .002: bm.faces.new(q[::-1] if r else q)
        s.mete(bm, Matrix.Translation((x, -z, y)), color, m)
    def losa(s, contorno, huecos, espesor, mat, color, m):
        cu = bpy.data.curves.new('l', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = espesor / 2
        for pts in [contorno] + huecos:
            sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1); sp.use_cyclic_u = True
            for p, (a, b) in zip(sp.points, pts): p.co = (a, b, 0, 1)
        ob = bpy.data.objects.new('l', cu); bpy.context.collection.objects.link(ob); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob)
        bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me)
        # la curva deja el canto de los huecos mirando hacia dentro del muro y Cycles lo hornea negro: se orienta todo hacia fuera
        c = bm.copy(); bmesh.ops.remove_doubles(c, verts=c.verts, dist=1e-5); bmesh.ops.recalc_face_normals(c, faces=c.faces); assert len(c.faces) == len(bm.faces), 'losa: caras perdidas'
        for a, b in zip(bm.faces, c.faces): a.normal.dot(b.normal) < 0 and a.normal_flip()
        c.free(); s.mete(bm, mat, color, m)

def fuente(n, peso=None):
    f = os.path.join(LUZ, n + '.ttf')
    if not os.path.exists(f):
        from fontTools.ttLib import TTFont
        from fontTools.varLib.instancer import instantiateVariableFont
        t = TTFont(os.path.join(AQUI, '../creadores/fuentes', n + '.woff2')); t = instantiateVariableFont(t, dict(wght=peso)) if peso else t; t.flavor = None; t.save(f)
    return bpy.data.fonts.load(f, check_existing=True)
def letrero(s, texto, tam, fondo, mat, color, f):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = texto; cu.font = f; cu.size = tam; cu.extrude = fondo / 2; cu.resolution_u = 5; cu.space_character = .97 if tam > .3 else 1.0; ob = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(ob); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob); bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me); s.mete(bm, mat, color, 'letra')
def logo(s, ancho, fondo, mat, color):
    """El logo de public/icons/logo-lurveta.svg en relieve."""
    from fontTools.svgLib.path import parse_path
    from fontTools.pens.recordingPen import RecordingPen
    import re; svg = open(os.path.join(AQUI, '../../public/icons/logo-lurveta.svg')).read(); d = [m for m in re.findall(r' d="([^"]+)"', svg) if len(m) > 200][0]; k = ancho / 409.4; pen = RecordingPen(); parse_path(d, pen); q = lambda x, y: ((x - 10) * k, (92 - y) * k); cs, c = [], []
    for op, a in pen.value:
        if op == 'moveTo': c = [a[0]]
        elif op == 'lineTo': c.append(a[0])
        elif op == 'qCurveTo': p0, (p1, p2) = c[-1], a; c += [tuple((1 - t) ** 2 * p0[j] + 2 * t * (1 - t) * p1[j] + t * t * p2[j] for j in (0, 1)) for t in (.2, .4, .6, .8, 1)]
        elif op in ('closePath', 'endPath') and len(c) > 2: cs.append([q(*p) for p in (c[:-1] if math.dist(c[0], c[-1]) < 1e-3 else c)]); c = []
    a0, a1 = math.radians(-12), math.radians(282); P = lambda a, rr: (46 + rr * math.cos(a), 56 + rr * math.sin(a)); cap = lambda a, g: [(P(a, 29)[0] + 7 * math.cos(a + g * u), P(a, 29)[1] + 7 * math.sin(a + g * u)) for u in [math.pi * j / 10 for j in range(1, 10)]]
    aro = [P(a0 + (a1 - a0) * j / 60, 36) for j in range(61)] + cap(a1, 1) + [P(a1 - (a1 - a0) * j / 60, 22) for j in range(61)] + [(P(a0, 29)[0] - 7 * math.cos(a0 - u), P(a0, 29)[1] - 7 * math.sin(a0 - u)) for u in [-math.pi * j / 10 for j in range(1, 10)]]
    n0 = len(s.bm.faces); s.losa([q(*p) for p in aro], [], fondo, mat, color, 'letra'); s.losa([q(77 + 10.5 * math.cos(t * math.pi / 20), 25 + 10.5 * math.sin(t * math.pi / 20)) for t in range(40)], [], fondo * 1.4, mat, lin('d9822f'), 'letra')
    # los contornos de la fuente se pisan a sí mismos (la «e»): se rehacen por regla de giro distinto de cero
    from shapely import LineString, union_all, polygonize
    def giro(p): return sum((1 if b[1] > p.y else -1) for c in cs for a, b in zip(c, c[1:] + c[:1]) if (a[1] > p.y) != (b[1] > p.y) and p.x < a[0] + (p.y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]))
    U = union_all([f for f in polygonize([union_all([LineString(c + c[:1]) for c in cs])]).geoms if giro(f.representative_point())])
    for g in getattr(U, 'geoms', [U]): s.losa(list(g.exterior.coords)[:-1], [list(h.coords)[:-1] for h in g.interiors], fondo, mat, color, 'letra')

def arco(cx, r, y0, imposta, n=36): return [(cx + r, y0), *[(cx + r * math.cos(math.pi * i / n), imposta + r * math.sin(math.pi * i / n)) for i in range(n + 1)], (cx - r, y0)]
def rect(a, b, c, d): return [(a, c), (b, c), (b, d), (a, d)]
FRENTE = lambda z: Matrix.Translation((0, -z, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'X')                         # plano x–y mirando a +z
LADO = lambda x: Matrix.Translation((x, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X')   # plano (−z)–y mirando a +x

def sillon(s, x, z, giro, color):
    c, q = math.cos(giro), math.sin(giro)
    def p(a, b, y0, y1, d, e, r=.09): X, Z = x + a * c + d * q, z - a * q + d * c; s.caja(X - b / 2, X + b / 2, y0, y1, Z - e / 2, Z + e / 2, color, 'tela', r, 5, giro)
    p(0, .86, .16, .44, 0, .86); p(0, .86, .30, .84, -.40, .24, .11); p(-.44, .20, .16, .62, 0, .88); p(.44, .20, .16, .62, 0, .88); p(0, .66, .42, .54, .06, .66, .06)
def planta(s, x, z, h=.5):
    s.torno(x, 0, z, [(.16, 0), (.25, .10), (.29, .30), (.24, h), (.20, h + .03), (.18, h), (.17, h - .06), (.001, h - .06)], BARRO, 'barro')
def mesa(s, x0, x1, z0, z1, y, color=ROBLE, m='madera'):
    s.caja(x0, x1, y - .06, y, z0, z1, color, m, .012)
    for a in (x0 + .12, x1 - .20):
        for b in (z0 + .12, z1 - .20): s.caja(a, a + .07, 0, y - .06, b, b + .07, color, m, .008)
def silla(s, x, z, giro=0, color=ROBLE):
    c, q = math.cos(giro), math.sin(giro)
    def p(a, b, y0, y1, d, e, r=.008, k=color, m='madera'): X, Z = x + a * c + d * q, z - a * q + d * c; s.caja(X - b / 2, X + b / 2, y0, y1, Z - e / 2, Z + e / 2, k, m, r, 3, giro)
    p(0, .46, .43, .47, 0, .44, .015); p(0, .42, .47, .50, 0, .40, .014, LINO, 'tela')
    for a in (-.20, .20): p(a, .035, 0, .44, .19, .035); p(a, .035, 0, .86, -.20, .035)
    p(0, .44, .66, .86, -.20, .022, .009)
def libro_fila(s, x0, x1, y, z0, lado):
    x = x0
    while x < x1 - .05:
        g, h, d = azar.uniform(.022, .055), azar.uniform(.20, .31), azar.uniform(.16, .22)
        if azar.random() < .13: x += azar.uniform(.06, .30); continue
        k = azar.choice([lin('e8dcc6'), lin('c9b79a'), lin('8f3f22'), lin('e09a4c'), lin('33302d'), lin('5b6a68'), lin('d9cbb4'), lin('6b4a33')]); s.caja(x, x + g, y, y + h, z0, z0 + d, k, 'liso', .003, 1); x += g + .002

def sala(i):
    s = Malla(); z0, z1 = -L * i, -L * (i + 1); zc = (z0 + z1) / 2; esp = .36; MURO = lin(MUROS[i]); SUELO = lin('1c1a19') if i == 7 else lin('8a7a6b') if i == 3 else PIEDRA
    s.caja(-W, W, -.30, 0, z1, z0, SUELO, 'piso'); s.caja(W, 7.4, -.30, 0, z1, z0, PIEDRA, 'terraza')
    s.caja(-W - .4, -W, -.3, H + .5, z1, z0, MURO, 'yeso')
    # techo: viga de borde y, en la biblioteca, un lucernario junto al muro
    if i == 2: s.caja(-W + .75, 5.0, H, H + .5, z1, z0, YESO, 'yeso'); s.caja(-W, -W + .75, H, H + .5, z1, z1 + .9, YESO, 'yeso'); s.caja(-W, -W + .75, H, H + .5, z0 - .9, z0, YESO, 'yeso')
    else: s.caja(-W, 5.0, H, H + .5, z1, z0, MURO, 'yeso')
    if i in (1, 4, 6):   # vigas de roble
        for k in range(10): s.caja(-W, W - .5, H - .24, H, z1 + .5 + k * .75, z1 + .5 + k * .75 + .10, ROBLE, 'madera', .006, 1)
    # muro del fondo con el paso en arco; la última sala lo tiene cerrado
    s.losa(rect(-W, W, 0, H), [] if i == 7 else [arco(2.5, 1.0, 0, 2.55)[::-1]], esp, FRENTE(z1 + esp / 2), MURO, 'yeso')
    if i == 0: s.losa(rect(-W, W, 0, H), [arco(2.5, 1.0, 0, 2.55)[::-1]], esp, FRENTE(z0 + esp / 2), YESO, 'yeso')
    # fachada: un gran arco por sala; la de videos, tres angostos
    h = [arco(-z0 + 4 + d, .62, 0, 3.3)[::-1] for d in (-2.1, 0, 2.1)] if i == 3 else [arco(-z0 + 4, 2.75, 0, 2.35, 64)[::-1]]
    s.losa(rect(-z0, -z1, 0, H), h, .5, LADO(W + .25), YESO, 'yeso')
    if i == 1:
        for k in range(12):
            a = -2.6 + k * .473; t = 2.35 + math.sqrt(max(0, 2.75 ** 2 - a * a)); s.caja(W + .16, W + .34, 0, t, zc + a - .03, zc + a + .03, ROBLE, 'madera', .006, 1)
    p = next(q for q in PANT if q['sala'] == i); base = (LADO if p['muro'] == 'lado' else FRENTE)(-W + .03 if p['muro'] == 'lado' else p['z'] + .03); x0 = (-p['z'] if p['muro'] == 'lado' else p['x']) - .89; tinta = lin('f3e9da') if i in (3, 6, 7) else lin('3a2c22'); a, b = NOMBRES[i]
    if a: letrero(s, a, .66, .05, base @ Matrix.Translation((x0 - .03, 4.72, 0)), tinta, fuente('InstrumentSerif'))
    else: logo(s, 1.78, .05, base @ Matrix.Translation((x0, 4.76, 0)), tinta)
    letrero(s, b, .118, .02, base @ Matrix.Translation((x0, 4.45, -.018)), tinta, fuente('InterTight', 500))
    # zócalo de luz: una ranura encendida en el muro cerrado y sobre el fondo
    y = H - .25 if i in (1, 4, 6) else H; s.caja(-W + .30, -W + .42, y - .012, y - .002, z1 + .6, z0 - .3, (1, 1, 1), 'lampara'); s.caja(-3.9, 1.2, y - .012, y - .002, z1 + esp + .30, z1 + esp + .42, (1, 1, 1), 'lampara')
    # muebles
    if i == 0: s.caja(-3.9, -3.3, 0, .42, z0 - 5.6, z0 - 2.6, PIEDRA, 'liso', .03); s.torno(-3.55, 0, z0 - 6.7, [(.20, 0), (.34, .20), (.40, .52), (.30, .88), (.15, 1.02), (.17, 1.10), (.14, 1.09), (.12, 1.0), (.001, .9)], (.70, .62, .52), 'barro', 56)
    if i == 1:
        x0, x1, zf = -4.2, 1.0, z1 + esp
        for y in (0, .55, 1.0, 1.45, 1.9, 2.35, 2.8, 3.25, 3.7): s.caja(x0, x1, y, y + .035, zf, zf + .34, ROBLE, 'madera', .004, 1)
        for x in (x0, -2.9, -1.6, -.3, x1 - .035): s.caja(x, x + .035, 0, 3.735, zf, zf + .34, ROBLE, 'madera', .004, 1)
        for y in (.55, 1.0, 1.45, 1.9, 2.35, 2.8, 3.25):
            for a, b in ((x0, -2.9), (-2.9, -1.6), (-1.6, -.3), (-.3, x1)): libro_fila(s, a + .05, b, y + .036, zf + .06, 0)
        mesa(s, -3.55, -2.65, zc - 2.9, zc - 1.5, .74); silla(s, -2.35, zc - 2.2, -math.pi / 2 + .25)
    if i == 2:
        s.caja(-.7, .1, 0, .43, zc - 1.4, zc + 1.0, PIEDRA, 'liso', .03)
        for z, h, c in ((zc + 2.7, 1.05, YESO), (zc - 2.9, .8, YESO)): s.caja(-3.6, -3.1, 0, h, z - .25, z + .25, c, 'yeso', .01, 1)
        s.torno(-3.35, 1.05, zc + 2.7, [(.001, 0), (.11, .02), (.17, .16), (.11, .30), (.001, .32)], BARRO, 'barro'); planta(s, -3.9, z1 + 1.1)
    if i == 3:
        for k in (0, 1):
            for j, x in enumerate((-3.0, -1.95, -.9, .15)): sillon(s, x, zc - .3 + k * 1.75, math.pi, (.20, .075, .055))
    if i == 4:
        mesa(s, -3.3, -2.35, zc - 3.1, zc - 1.2, .74); silla(s, -2.0, zc - 2.2, -math.pi / 2 - .2); s.caja(-2.95, -2.68, .741, .752, zc - 2.4, zc - 2.0, (.8, .77, .7), 'liso', giro=.15); s.torno(-3.05, .74, zc - 1.55, [(.09, 0), (.09, .015), (.012, .02), (.012, .42), (.13, .40), (.07, .56), (.001, .57)], BRONCE, 'metal'); planta(s, -3.7, zc + 2.9)
    if i == 5:
        s.torno(-1.4, 0, zc + .2, [(1.95, 0), (1.95, .018), (.001, .019)], (.50, .40, .32), 'tela', 72); sillon(s, -2.55, zc + .1, math.pi / 2 - .15, (.46, .20, .11)); sillon(s, -.2, zc + .5, -math.pi / 2 - .25, LINO); s.torno(-1.4, 0, zc - .3, [(.19, 0), (.19, .02), (.03, .03), (.03, .42), (.27, .43), (.27, .455), (.001, .456)], BRONCE, 'metal', 48); s.torno(-1.33, .456, zc - .3, [(.03, 0), (.042, .03), (.044, .09), (.040, .088), (.001, .02)], (.75, .70, .62), 'barro', 28)
    if i == 6:
        mesa(s, -2.6, -1.5, zc - 1.9, zc + 1.9, .74)
        for k in range(4): silla(s, -1.2, zc - 1.35 + k * .9, -math.pi / 2 + azar.uniform(-.15, .15)); silla(s, -2.9, zc - 1.35 + k * .9, math.pi / 2 + azar.uniform(-.15, .15))
        for k in (-1.4, 1.4): s.torno(-2.05, 2.55, zc + k, [(.17, 0), (.15, .10), (.05, .19), (.012, .21), (.006, H - 2.55)], BRONCE, 'metal', 32); s.torno(-2.05, 2.555, zc + k, [(.13, 0), (.13, .01), (.001, .011)], (1, 1, 1), 'lampara', 24)
    if i == 7: s.caja(-3.0, -2.4, 0, .42, zc + 1.7, zc + 3.3, PIEDRA, 'liso', .03)
    if i in (0, 5): planta(s, -.2 if i == 0 else 3.9, z1 + .9 if i == 0 else z1 + 1.0, .46)
    return s

def objeto(s, n):
    me = bpy.data.meshes.new(n); bmesh.ops.remove_doubles(s.bm, verts=s.bm.verts, dist=1e-5); bmesh.ops.dissolve_degenerate(s.bm, dist=1e-5, edges=s.bm.edges); s.bm.to_mesh(me); s.bm.free(); ob = bpy.data.objects.new(n, me); bpy.context.collection.objects.link(ob); return ob

def desplegar(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; ob.data.uv_layers.new(name='luz'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0, area_weight=0); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    # más puntos de luz para lo menudo (muebles, vigas), casi ninguno para el techo y la espalda de la casa, que no se ven
    me = ob.data; uv = me.uv_layers.active.data; m = me.attributes['m'].data
    for f in me.polygons:
        x, z = f.center.x, f.center.z; k = .12 if (f.normal.z > .9 and z > H - .01) or (f.normal.x < -.9 and x < -W - .05) else 2.4 if m[f.index].value in (M['madera'], M['metal'], M['tela'], M['barro']) else .3 if m[f.index].value == M['letra'] else 1
        if k != 1:
            for l in f.loop_indices: uv[l].uv = uv[l].uv * k
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=3 / RES, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')

# lo que emite luz en cada sala: pantallas (x, y, z, ancho, alto, muro, color medio)
PANT = json.load(open(os.path.join(AQUI, 'salas.json')))
def pantallas(s, i, k):
    for p in PANT:
        if p['sala'] != i: continue
        w, h, e = p['w'] / 2, p['h'] / 2, .05; x, y, z = p['x'], p['y'], p['z']; c = [v * k for v in p['luz']]
        s.caja(x, x + e, y - h, y + h, z - w, z + w, c, 'lampara') if p['muro'] == 'lado' else s.caja(x - w, x + w, y - h, y + h, z, z + e, c, 'lampara')

def arbol(semilla, alto=4.6):
    r = random.Random(semilla); s = Malla(); hojas = []
    def rama(p, d, l, g, n):
        q = p + d * l; eje = d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); bm = bmesh.new(); bmesh.ops.create_cone(bm, segments=7, radius1=g, radius2=g * .72, depth=l * 1.04); [setattr(f, 'smooth', True) for f in bm.faces]; s.mete(bm, Matrix.Translation((p + q) / 2) @ eje, (.16, .12, .09), 'liso')
        if n == 0 or l < .25: hojas.extend((q + Vector((r.gauss(0, .16), r.gauss(0, .16), r.gauss(0, .13))), ) for _ in range(26)); return
        for _ in range(r.choice((2, 3))): rama(q, (d + Vector((r.gauss(0, .55), r.gauss(0, .55), r.uniform(-.05, .45)))).normalized(), l * r.uniform(.66, .86), g * .68, n - 1)
        if n < 3: hojas.extend((p.lerp(q, r.random()) + Vector((r.gauss(0, .12), r.gauss(0, .12), r.gauss(0, .1))), ) for _ in range(10))
    rama(Vector((0, 0, 0)), Vector((.08, .03, 1)).normalized(), alto * .30, .075, 5); bm = bmesh.new()
    for (p,) in hojas:
        d = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, .6))).normalized(); t = d.cross(Vector((r.gauss(0, 1), r.gauss(0, 1), 1))).normalized(); a = r.uniform(.045, .075); b = a * .34; bm.faces.new([bm.verts.new(p + v) for v in (-d * a, t * b, d * a, -t * b)])
    s.mete(bm, Matrix(), (.17, .20, .10), 'hoja'); return s
ARBOLES = [(7.0, 0, .35, .95, 0), (7.0, -16.0, 2.1, .95, 1), (7.0, -32.1, 4.0, .92, 0), (7.0, -40.0, 1.2, .95, 1), (7.0, -56.0, 5.2, .95, 0)]   # x, z, giro, tamaño, modelo
MACETAS = [(-.2, -7.1, .4, .30, 1, .46), (-3.9, -22.9, 2.2, .36, 0, .5), (-3.7, -33.1, 1.0, .40, 1, .5), (3.9, -47.0, 3.0, .34, 0, .46)]

def escena(hacer_uv=True, luces=None):
    bpy.ops.wm.read_factory_settings(use_empty=True); obs = []
    for i in range(SALAS): obs.append(objeto(sala(i), f'sala{i}'))
    if hacer_uv: [desplegar(o) for o in obs]
    return obs

def volcar(ob, uv):
    me = ob.data; me.calc_loop_triangles(); n = len(me.loop_triangles) * 3; li = np.empty(n, np.int32); me.loop_triangles.foreach_get('loops', li); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    no = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3)[li]; p = co[vi[li]]; c = np.empty(len(me.loops) * 4, np.float32); me.color_attributes['c'].data.foreach_get('color', c); c = c.reshape(-1, 4)[li, :3]
    m = np.empty(len(me.polygons), np.int32); me.attributes['m'].data.foreach_get('value', m); pi = np.empty(len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('polygon_index', pi); m = np.repeat(m[pi], 3).astype(np.float32)[:, None]
    u = np.zeros((n, 2), np.float32)
    if uv: q = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['luz'].data.foreach_get('uv', q); u = q.reshape(-1, 2)[li]
    g = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); return np.concatenate([g(p), g(no), u, c, m], 1).astype(np.float32)   # 12 flotantes por vértice

def geo():
    obs = escena(); idx = dict(salas=[], arboles=[], sitio=ARBOLES, macetas=MACETAS, horas=HORAS); buf = []; k = 0
    for o in obs: a = volcar(o, True); idx['salas'].append([k, len(a)]); k += len(a); buf.append(a)
    np.concatenate(buf).tofile(os.path.join(LUZ, 'casa.bin')); buf = []; k = 0
    for q in (3, 11): a = volcar(objeto(arbol(q), f'arbol{q}'), False); idx['arboles'].append([k, len(a)]); k += len(a); buf.append(a)
    np.concatenate(buf).tofile(os.path.join(LUZ, 'arbol.bin')); json.dump(idx, open(os.path.join(LUZ, 'casa.json'), 'w')); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(LUZ, 'casa.blend')); print('triángulos', idx)

def iluminar(i, momento):
    h = NOCHE if momento == 'noche' else HORAS[i]; sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('HILOS', 4))
    def material(n, luz):   # lo que no emite va aparte: si no, Cycles reparte las muestras de luz entre cien mil triángulos apagados
        m = bpy.data.materials.new(n); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); a, b, o, t = [nt.nodes.new(x) for x in ('ShaderNodeVertexColor', 'ShaderNodeEmission' if luz else 'ShaderNodeBsdfDiffuse', 'ShaderNodeOutputMaterial', 'ShaderNodeTexImage')]
        a.layer_name = 'c'; nt.links.new(b.outputs[0], o.inputs[0]); nt.nodes.active = t; m.cycles.emission_sampling = 'FRONT_BACK' if luz else 'NONE'
        if luz == 1: b.inputs['Color'].default_value = (1, .60, .30, 1); b.inputs['Strength'].default_value = 26 * h['lamp']
        else: nt.links.new(a.outputs[0], b.inputs[0])
        if luz == 2: b.inputs['Strength'].default_value = 1.6
        return m, t
    (mat, tx), (lam, tl), (m2, _) = material('m', 0), material('l', 1), material('p', 2)
    for o in list(bpy.data.objects):
        if o.type == 'MESH':
            me = o.data; me.materials.clear(); me.materials.append(mat); me.materials.append(lam); m = np.empty(len(me.polygons), np.int32); me.attributes['m'].data.foreach_get('value', m); me.polygons.foreach_set('material_index', (m == M['lampara']).astype(np.int32))
    s = Malla(); [pantallas(s, j, 1) for j in range(SALAS) if abs(j - i) < 2]; p = objeto(s, 'pant'); p.data.materials.append(m2)
    for (x, z, g, t, k) in ARBOLES:
        if abs(z + L * i + 4) < 14: o = bpy.data.objects[f'arbol{(3, 11)[k]}'].copy(); o.location = (x, -z, 0); o.rotation_euler = (0, 0, g); o.scale = (t,) * 3; bpy.context.collection.objects.link(o)
    for k in (3, 11): bpy.data.objects[f'arbol{k}'].location.z = -50
    lago = Malla(); lago.caja(7.4, 300, -.3, -.01, -300, 300, (.10, .13, .14), 'liso'); objeto(lago, 'lago').data.materials.append(mat)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; g, sp, cr, r = t.nodes.new('ShaderNodeTexCoord'), t.nodes.new('ShaderNodeSeparateXYZ'), t.nodes.new('ShaderNodeValToRGB'), t.nodes['Background'] if 'Background' in t.nodes else t.nodes.new('ShaderNodeBackground')
    if not r.outputs[0].links: t.links.new(r.outputs[0], (t.nodes.get('World Output') or t.nodes.new('ShaderNodeOutputWorld')).inputs[0])
    t.links.new(g.outputs['Generated'], sp.inputs[0]); t.links.new(sp.outputs['Z'], cr.inputs[0]); t.links.new(cr.outputs[0], r.inputs[0]); cr.color_ramp.elements[0].color = (*h['h'], 1); cr.color_ramp.elements[1].color = (*h['z'], 1); cr.color_ramp.elements[1].position = .65; r.inputs[1].default_value = 1.5
    sol = None
    if sum(h['cs']): d = bpy.data.lights.new('sol', 'SUN'); d.angle = .012; d.energy = math.pi; d.color = h['cs']; sol = bpy.data.objects.new('sol', d); x, y, z = h['sol']; sol.rotation_euler = Vector((x, -z, y)).to_track_quat('Z', 'Y').to_euler(); bpy.context.collection.objects.link(sol)
    c = sc.cycles; c.max_bounces = 10; c.diffuse_bounces = 8; c.sample_clamp_indirect = 6; c.use_adaptive_sampling = False; sc.view_settings.view_transform = 'Standard'; return sol, (tx, tl)

def limpia(a):
    """Rellena lo vacío entre islas y quita el grano con Open Image Denoise (viene dentro de bpy)."""
    import ctypes as C, glob
    def llena(c, w):
        if c.shape[0] == 1: return c / np.maximum(w, 1e-6)
        q = lambda x: x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2]
        g = llena(q(c), q(w)); return np.where(w > 0, c / np.maximum(w, 1e-6), g.repeat(2, 0).repeat(2, 1))
    w = (a.sum(2, keepdims=True) > 0).astype(np.float32); a = np.ascontiguousarray(llena(a * w, w).astype(np.float32)); o = np.zeros_like(a)
    D = C.CDLL(glob.glob(os.path.join(os.path.dirname(os.path.dirname(np.__file__)), 'bpy/lib/libOpenImageDenoise.so*'))[0]); P = C.c_void_p
    for f, res, arg in (('oidnNewDevice', P, [C.c_int]), ('oidnCommitDevice', None, [P]), ('oidnNewFilter', P, [P, C.c_char_p]), ('oidnSetSharedFilterImage', None, [P, C.c_char_p, P, C.c_int] + [C.c_size_t] * 5), ('oidnSetFilterBool', None, [P, C.c_char_p, C.c_bool]), ('oidnCommitFilter', None, [P]), ('oidnExecuteFilter', None, [P]), ('oidnGetDeviceError', C.c_int, [P, C.POINTER(C.c_char_p)])): g = getattr(D, f); g.restype = res; g.argtypes = arg
    d = D.oidnNewDevice(1); D.oidnCommitDevice(d); f = D.oidnNewFilter(d, b'RT'); D.oidnSetFilterBool(f, b'hdr', True)
    for n, x in ((b'color', a), (b'output', o)): D.oidnSetSharedFilterImage(f, n, x.ctypes.data, 3, a.shape[1], a.shape[0], 0, 0, 0)   # 3 = FLOAT3
    D.oidnCommitFilter(f); D.oidnExecuteFilter(f); e = C.c_char_p()
    if D.oidnGetDeviceError(d, C.byref(e)): raise RuntimeError(e.value)
    return o

def luz(i, momento, n):
    bpy.ops.wm.open_mainfile(filepath=os.path.join(LUZ, 'casa.blend')); sol, tx = iluminar(i, momento); sc = bpy.context.scene; ob = bpy.data.objects[f'sala{i}']; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; ob.data.uv_layers.active = ob.data.uv_layers['luz']
    sc.cycles.samples = n; sc.render.bake.margin = 0; suma = 0
    for filtro, consol in (({'INDIRECT'}, True), ({'DIRECT'}, False)):   # rebotes de todo, y luego lo directo sin el sol
        im = bpy.data.images.new('b', RES, RES, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; tx[0].image = tx[1].image = im
        if sol: sol.hide_render = not consol
        bpy.ops.object.bake(type='DIFFUSE', pass_filter=filtro, use_clear=True); a = np.empty(RES * RES * 4, np.float32); im.pixels.foreach_get(a); suma = suma + a.reshape(RES, RES, 4)
    a = np.ones((RES, RES, 4), np.float16); a[..., :3] = limpia(suma[..., :3]); a.tofile(os.path.join(LUZ, f'{i}-{momento}.bin')); print('sala', i, momento, 'media', a[..., :3].mean((0, 1), dtype=np.float32))

def ver(i, salida):
    bpy.ops.wm.open_mainfile(filepath=os.path.join(LUZ, 'casa.blend')); iluminar(i, 'dia'); sc = bpy.context.scene; d = bpy.data.cameras.new('c'); d.sensor_fit = 'VERTICAL'; d.angle = math.radians(58); cam = bpy.data.objects.new('c', d); bpy.context.collection.objects.link(cam); x, y, z = .9, 1.9, -L * i - .6; cam.location = (x, -z, y); cam.rotation_euler = Vector((-.12, 1, .07)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 400, 640; sc.cycles.samples = int(os.environ.get('MUESTRAS', 12)); sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = -.4 if i < 6 else 1; sc.render.filepath = salida; bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    q = sys.argv[1]
    if q == 'geo': geo()
    elif q == 'luz': luz(int(sys.argv[2]), sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 128)
    elif q == 'ver': ver(int(sys.argv[2]), os.path.abspath(sys.argv[3]))
