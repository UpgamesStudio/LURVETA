#!/usr/bin/env python3
"""Los planos de «La ventana», rodados con Blender (Cycles).

  python3 escenas.py <plano> [desde] [hasta] [--alto]   graba cuadros en cuadros/<plano>/ (--alto: versión vertical)
  python3 escenas.py <plano> 1,40,90 --prueba           solo esos cuadros, en previas/
Cada plano empieza en el cuadro 1. 24 cuadros por segundo; un compás de la música son 72 cuadros.
"""
import sys
from kit import *
from kit import _mats
TX = lambda n: os.path.join(AQUI, 'texturas', n + '.png')
AMBAR, CREMA, NOCHE = '#F2A65A', '#F4F1EC', '#0B0A0C'
ALTO = '--alto' in sys.argv
def suave(x): x = max(0, min(1, x)); return x * x * x * (x * (x * 6 - 15) + 10)
def mez(a, b, k): return a + (b - a) * k
def por_cuadro(n, f, fin=None):
    """Anima con una función del cuadro, clave a clave: los movimientos salen exactos."""
    for q in range(0, n + 2): f(q)
def enciende(entrada, q, v, dur=3, antes=0.):
    """Un interruptor de verdad: salta, baja un instante y se queda."""
    for c, x in ((1, antes), (q - 1, antes), (q, v * .85), (q + 1, v * .35), (q + dur, v)): entrada.default_value = x; entrada.keyframe_insert('default_value', frame=c)
def enciende_luz(o, q, w, dur=3, antes=0.):
    for c, x in ((1, antes), (q - 1, antes), (q, w * .85), (q + 1, w * .35), (q + dur, w)): o.data.energy = x; o.data.keyframe_insert('energy', frame=c)
def idea(r=.011, w=1.2, fuerza=2.2):
    """El punto de luz: la idea. Es el mismo punto ámbar del logo."""
    m, f = luz_mat('#FF8A22', fuerza); m.cycles.emission_sampling = 'NONE'; o = esfera(r, (0, 0, 0), m); l = foco('POINT', (0, 0, 0), '#FFA04D', w, r * 2, padre=o); return o, l, f
def sin_muestreo(m): m.cycles.emission_sampling = 'NONE'; return m
def letrero(txt, pos, tam=.3, m=None, italica=False, grueso=.008, padre=None, rot=(90, 0, 0), alinea='CENTER'):
    c = bpy.data.curves.new('letra', 'FONT'); c.body = txt; c.font = bpy.data.fonts.load(os.path.join(AQUI, 'fuentes', 'serif-i.ttf' if italica else 'serif.ttf'), check_existing=True); c.size = tam; c.extrude = grueso; c.bevel_depth = .0012; c.align_x = alinea; c.align_y = 'CENTER'
    o = bpy.data.objects.new('letra', c); bpy.context.scene.collection.objects.link(o); o.location = pos; o.rotation_euler = [R(a) for a in rot]; o.parent = padre; c.materials.append(m or mat(CREMA, .6)); return o

# ── 1 · La fachada: todo apagado, menos una ventana ──
def fachada():
    mundo('#16243F', .6); N = 144; muro = mat('#6B5346', .92, relieve=.5, varia=.16, escala=14); cem = mat('#7D7168', .9, relieve=.3, varia=.1, escala=20); marco = mat('#2A2422', .5); vid = mat('#0A0F18', .04, barniz=1); tela = mat('#A79A88', .95, varia=.08, tela=.4); hier = mat('#151313', .45, .6); rnd = random.Random(5)
    BX, BZ, aw, ah = 2.7, 2.95, 1.45, 1.5; cols, pisos = range(-5, 6), range(-3, 5); LIT = (0, 0)
    for p in pisos:
        z = p * BZ; caja((BX * 11 + 1, .12, .12), (0, -.05, z - 1.5), cem, w=.01)
        for c in cols:
            x = c * BX; l = (BX - aw) / 2
            for s in (-1, 1): caja((l, .32, BZ), (x + s * (aw + l) / 2, .16, z), muro, w=0)
            caja((aw, .32, (BZ - ah) / 2), (x, .16, z + (ah + (BZ - ah) / 2) / 2), muro, w=0); caja((aw, .32, (BZ - ah) / 2), (x, .16, z - (ah + (BZ - ah) / 2) / 2), muro, w=0)
            caja((aw + .22, .2, .06), (x, -.07, z - ah / 2 - .02), cem, w=.008)
            for s in (-1, 0, 1): caja((.05, .05, ah), (x + s * (aw / 2 - .025), .2, z), marco, w=.006)
            for s in (-1, 1): caja((aw, .05, .05), (x, .2, z + s * (ah / 2 - .025)), marco, w=.006)
            if (c, p) == LIT: continue
            lamina(aw, ah, vid, (x, .21, z)); k = rnd.random()
            if k < .7: cortina(aw * rnd.uniform(.5, 1), ah, tela, (x + rnd.uniform(-.2, .2), .3, z - ah / 2), ondas=rnd.randint(6, 10), sem=c * 7 + p)
            if k < .22:   # aire acondicionado
                caja((.72, .3, .46), (x + .1, -.25, z - ah / 2 - .5), mat('#8C8984', .6, varia=.05), w=.02); torno([(0, 0), (.17, 0), (.17, .02), (0, .02)], hier, (x + .02, -.41, z - ah / 2 - .5), rot=(90, 0, 0))
            elif k < .46:   # balcón
                caja((aw + .6, .8, .1), (x, -.4, z - ah / 2 - .25), cem, w=.01)
                for i in range(17): caja((.018, .018, .85), (x - (aw + .5) / 2 + i * (aw + .5) / 16, -.77, z - ah / 2 + .2), hier, w=0)
                caja((aw + .56, .04, .04), (x, -.77, z - ah / 2 + .63), hier, w=.004)
                if rnd.random() < .6: planta((x + rnd.choice((-.6, .6)), -.5, z - ah / 2 - .2), .6, sem=c + p * 9)
            elif k > .86:   # ropa tendida
                tubo([(x - .9, -.35, z - .75), (x, -.36, z - .82), (x + .9, -.35, z - .75)], .004, hier)
                for i in range(4): cortina(.3, .5 + .1 * (i % 2), mat(rnd.choice(['#8C4A3A', '#D9CDB9', '#3C4B63', '#B58B52']), .95), (x - .62 + i * .4, -.36, z - 1.32 - .1 * (i % 2)), ondas=2, hondo=.02, sem=i)
    # el cuarto encendido
    p = mat('#B4713C', .95); caja((3, .05, 3), (0, 2.6, 0), p, w=0); caja((.05, 2.4, 3), (-1.3, 1.4, 0), p, w=0); caja((.05, 2.4, 3), (1.3, 1.4, 0), p, w=0); caja((3, 2.4, .05), (0, 1.4, 1.35), p, w=0)
    b, _ = luz_mat('#FFC680', 0); sin_muestreo(b); e = b.node_tree.nodes['Emission' if 'Emission' in b.node_tree.nodes else 0].inputs['Strength']; esfera(.07, (.33, 1.0, .18), b); enciende(e, 19, 16)
    torno([(.10, .16), (.17, -.07)], mat('#E9C79A', .9, sss=.3), (.33, 1.0, .2)); tubo([(.33, 1.0, -.6), (.33, 1.0, .1)], .012, hier)
    l = foco('POINT', (.33, .95, .15), '#FFB469', 0, .09); enciende_luz(l, 19, 130); l2 = foco('AREA', (0, .32, .1), '#FFAE62', 0, 1.2, hacia=(0, -4, -.6)); enciende_luz(l2, 19, 26)
    caja((.5, .03, .32), (-.28, .9, -.42), mat('#161416', .5), w=.01); cortina(.42, ah, mat('#E6C08C', .95, sss=.2), (-.53, .27, -ah / 2), ondas=4, hondo=.03); planta((.5, .31, -ah / 2 + .02), .34, 8, 4)
    libros((-.15, 2.4, .2), 1.0, 8); caja((1.3, .25, .03), (.3, 2.45, .18), madera(), w=.003)
    foco('SUN', (-6, -8, 12), '#7FA0E0', .75, .06, hacia=(2, 0, -2)); foco('AREA', (7, -6, -9), '#FF9A55', 130, 2, hacia=(3, 0, -3))
    c, a = camara(42 if not ALTO else 40, 2.8)
    def f(q):
        k = suave((q - 1) / 230) * 1.9; d = mez(15.5, 7.5, k); ox = 0 if ALTO else .17 * d; clave(c, 'location', q, (ox + .9 - k * .8, -d, -.5 + .4 * k), 1); clave(a, 'location', q, (ox * .98, 0, mez(.5, .12, k) + (.9 if ALTO else 0) * (1 - k * .5)), 1)
    por_cuadro(N, f); c.data.dof.focus_object = None; c.data.dof.focus_distance = 11; return N

# ── 2, 3 y 4 · La mesa ──
T = .7425
def mesa_base(pantalla=.55, lamp=14):
    mundo('#16264A', .45); caja((2.3, 1.05 + .9 * ALTO, .045), (0, -.45 * ALTO, .72), madera('#7A4A2A', '#452816'), w=.006); pared = mat('#7B4530', .92, relieve=.35, varia=.12, escala=25)
    caja((1.1, .12, 3), (-1.5, .98, 1.3), pared, w=0); caja((1.1, .12, 3), (1.55, .98, 1.3), pared, w=0); caja((3.4, .12, .95), (0, .98, .42), pared, w=0); caja((2.1, .22, .04), (.02, .9, .905), mat('#D9CDBB', .5, varia=.04), w=.005)
    marco = mat('#D9CDBB', .5, varia=.04)
    for x in (-.93, .02, .98): caja((.045, .06, 1.6), (x, .97, 1.7), marco, w=.005)
    lampara((-.38, .24, T), -38, vatios=lamp); taza((.33, .1, T), asa=-35); cuaderno((.02, -.1, T), 7, TX('boceto-izq'), TX('boceto-der')); lapiz((.125, -.17, T + .021), (0, 87, 38)); papel_arrugado((.45, -.16, T + .024), .028); papel_arrugado((.54, .0, T + .02), .024, 3); papel_arrugado((-.42, -.1, T + .022), .026, 8)
    _, f = portatil((-.03, .25, T), 3, TX('carpeta'), pantalla); libros((.55, .33, T), .38, 3); planta((-.78, .34, T), .42, sem=5)
    for i, col in enumerate(('#E9B25E', '#D98B5A', '#E6DCC8')): caja((.075, .0008, .075), (-1.02 + .0, 0, 0), mat(col, .9), w=0).location = (-1.06 + i * .1, .917, 1.33 - (i % 2) * .05)
    for i in range(150):
        r = random.Random(i); az = r.random() < .45; m, _ = luz_mat(r.choice(['#FFB46B', '#FFD0A0', '#FF8A4A']) if not az else r.choice(['#8FB4FF', '#BFD2FF']), r.uniform(.5, 3.2)); sin_muestreo(m); esfera(r.uniform(.06, .13), (r.uniform(-16, 16), r.uniform(20, 46), r.uniform(-5, 4.5)), m, sub=2)
    foco('AREA', (1.3, .8, 2.6), '#6E93E6', 9, 1.1, hacia=(0, 0, .7)); return f
def mesa():
    N = 144; mesa_base(); o, l, _ = idea(.0095, .9); c, a = camara(50 if not ALTO else 34, 2.2)
    def f(q):
        k = suave((q - 42) / 60); s = q / 24; o.scale = (max(.001, k),) * 3; o.keyframe_insert('scale', frame=q); clave(o, 'location', q, (.045 + .012 * math.sin(s * 1.3), -.1 + .01 * math.cos(s * 1.1), T + .03 + .125 * k + .006 * math.sin(s * 2)), 1); clave(l.data, 'energy', q, .9 * k, 1)
        u = suave((q + 30) / (N + 90)); clave(c, 'location', q, (mez(.52, .2, u), mez(-1.22, -.98, u), mez(1.34, 1.12, u)), 1); clave(a, 'location', q, (mez(.0, .05, u), mez(-.02, -.06, u), T + mez(.05, .11, u) + (.06 if ALTO else 0)), 1)
    por_cuadro(N, f); return N
def boceto():
    N = 72; mesa_base(.3, 8); o, l, _ = idea(.006, .34); c, a = camara(70, 2.0)
    def f(q):
        u = q / N; clave(o, 'location', q, (mez(-.095, .125, u), -.12 + .035 * math.sin(u * 5.2), T + .052 + .014 * math.sin(u * 7)), 1); clave(c, 'location', q, (mez(-.12, .1, u), mez(-.47, -.44, u), T + mez(.30, .26, u)), 1); clave(a, 'location', q, (mez(-.07, .09, u), -.098, T + .016), 1)
    por_cuadro(N, f); return N
def carpeta():
    N = 72; mesa_base(.7, 7); o, l, _ = idea(.006, .25); c, a = camara(85, 2.4); g = V((-.03, .25, T))
    def f(q):
        u = suave(q / N * .8 + .1); clave(o, 'location', q, (.13 + .006 * math.sin(q / 9), .235, T + .15 - .02 * u), 1); v = -.07 * ALTO; clave(c, 'location', q, (v + mez(-.14, -.05, u), mez(-.33, -.22, u) - .12 * ALTO, T + mez(.27, .20, u)), 1); clave(a, 'location', q, (v * .9 + mez(-.075, -.045, u), .385, T + mez(.15, .118, u)), 1)
    por_cuadro(N, f); return N

# ── 5 · La ciudad: la idea sale a buscar ──
def edificio(pos, t, sem, tono, base):
    k = ('edif', tono, sem % 6)
    if k not in _mats:
        m, n, b = nodos('edificio'); L = n.links.new; g = n.nodes.new('ShaderNodeTexCoord'); w = n.nodes.new('ShaderNodeTexBrick'); w.offset = 0; w.inputs['Scale'].default_value = 1; w.inputs['Brick Width'].default_value = 1.5; w.inputs['Row Height'].default_value = 1.5; w.inputs['Mortar Size'].default_value = .36; w.inputs['Mortar Smooth'].default_value = 0; w.inputs['Bias'].default_value = -.965
        s = n.nodes.new('ShaderNodeSeparateXYZ'); u = n.nodes.new('ShaderNodeCombineXYZ'); ad = n.nodes.new('ShaderNodeMath'); L(g.outputs['Object'], s.inputs[0]); L(s.outputs[0], ad.inputs[0]); L(s.outputs[1], ad.inputs[1]); L(ad.outputs[0], u.inputs[0]); L(s.outputs[2], u.inputs[1]); L(u.outputs[0], w.inputs['Vector'])
        w.inputs['Color1'].default_value = (0, 0, 0, 1); w.inputs['Color2'].default_value = hexa('#8FB0F0'); w.inputs['Mortar'].default_value = (0, 0, 0, 1)
        mx = n.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (.006, .008, .014, 1); mx.inputs[7].default_value = hexa(tono); L(w.outputs['Fac'], mx.inputs[0]); L(mx.outputs[2], b.inputs['Base Color']); r = n.nodes.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value = .12; r.inputs['To Max'].default_value = .9; L(w.outputs['Fac'], r.inputs['Value']); L(r.outputs[0], b.inputs['Roughness']); L(w.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = .22; sin_muestreo(m); _mats[k] = m
    x, y, z = t; caja(t, (pos[0], pos[1], base + z / 2), _mats[k], w=0); tc = mat('#3B3430', .95, varia=.1); tp = base + z
    for s in (-1, 1): caja((x, .2, .7), (pos[0], pos[1] + s * (y / 2 - .1), tp + .35), tc, w=0); caja((.2, y, .7), (pos[0] + s * (x / 2 - .1), pos[1], tp + .35), tc, w=0)
    r = random.Random(sem)
    if r.random() < .55: torno([(0, 0), (.9, 0), (.95, 1.5), (.3, 1.9), (0, 1.9)], mat('#20262E', .6), (pos[0] + r.uniform(-.25, .25) * x, pos[1] + r.uniform(-.2, .2) * y, tp + .5), 20)
    if r.random() < .6: caja((2.6, 2.2, 2.2), (pos[0] + r.uniform(-.3, .3) * x, pos[1] + r.uniform(-.3, .3) * y, tp + 1.1), tc, w=.05)
    if r.random() < .5: tubo([(pos[0], pos[1], tp), (pos[0], pos[1], tp + r.uniform(3, 6))], .04, mat('#111111', .5))
def cielo_noche(azul='#15233F', alto='#05070D', f=.55, halo='#3A3350'):
    w = bpy.data.worlds.new('cielo'); w.use_nodes = True; bpy.context.scene.world = w; n = w.node_tree; b = n.nodes.get('Background') or n.nodes.new('ShaderNodeBackground'); L = n.links.new; g = n.nodes.new('ShaderNodeTexCoord'); s = n.nodes.new('ShaderNodeSeparateXYZ'); r = n.nodes.new('ShaderNodeValToRGB'); L(g.outputs['Generated'], s.inputs[0]); L(s.outputs[2], r.inputs[0]); e = r.color_ramp.elements; e[0].position = .0; e[0].color = hexa(halo); e[1].position = .55; e[1].color = hexa(alto); q = e.new(.14); q.color = hexa(azul); L(r.outputs[0], b.inputs[0]); b.inputs[1].default_value = f
def ciudad():
    N = 144; cielo_noche(f=1.3); rnd = random.Random(21); tonos = ['#4A3A33', '#3A3A42', '#54463A', '#40352F']
    for i in range(-9, 10):
        for j in range(0, 20):
            if abs(i) < 1 and j < 3: continue
            x, y = i * 15 + rnd.uniform(-2, 2) + (j % 2) * 5, j * 17 + rnd.uniform(-2, 2); h = rnd.uniform(14, 33) + (abs(i) > 3) * rnd.uniform(0, 10); edificio((x, y), (rnd.uniform(9, 12.5), rnd.uniform(9, 13), h), i * 31 + j, rnd.choice(tonos), -26)
    caja((900, 900, .2), (0, 300, -26), mat('#0C0D12', .9), w=0)
    for k in range(6): caja((400, 1, 60 + k * 12), (0, 380 + k * 60, -36), sin_muestreo(luz_mat(['#0D1424', '#101A2E', '#142138', '#192844', '#1E2E4E', '#223355'][k], .55)[0]), w=0)   # lejanía con bruma
    foco('SUN', (-9, -3, 9), '#8FACEA', 2.2, .05, hacia=(3, 6, -3)); o, l, e = idea(.2, 1600, 3); c, a = camara(35 if not ALTO else 30, 2.4)
    def P(q): u = max(0, (q - 1) / N); return V((mez(-3.2, 2.2, suave(u * 1.25)) + 1.2 * math.sin(u * 7) + u ** 3 * 26, 9 + 205 * u ** 2.3, 1.2 + 2.3 * math.sin(u * 4.3) + 7 * u ** 1.6))
    def f(q):
        u = (q - 1) / N; p = P(q); clave(o, 'location', q, p, 1); k = suave(u); clave(c, 'location', q, (mez(-1.5, 1, k), mez(-4, 4, k), mez(4.2, 8.5, k)), 1); m = V((mez(-1.2, 2.2, k), 60, mez(.5, 2.0, k))); clave(a, 'location', q, m, 1)
    por_cuadro(N, f); c.data.dof.focus_object = o; return N

# ── La casa: su planta es el logo ──
U = .5; RC, AN, AL = 29 * U, 7 * U, 6.6; A0, A1 = R(78), R(372)
def borde(d, n=150, k=14):
    """Contorno de la planta (el trazo del logo), metido `d` metros hacia adentro."""
    w = AN - d; p = [((RC + w) * math.cos(a), (RC + w) * math.sin(a)) for a in (mez(A0, A1, i / n) for i in range(n + 1))]
    def punta(ang, s): cx, cy = RC * math.cos(ang), RC * math.sin(ang); return [(cx + w * math.cos(ang + s * math.pi * i / k), cy + w * math.sin(ang + s * math.pi * i / k)) for i in range(1, k)]
    return p + punta(A1, 1) + [((RC - w) * math.cos(a), (RC - w) * math.sin(a)) for a in (mez(A1, A0, i / n) for i in range(n + 1))] + [q for q in reversed(punta(A0, -1))]
def casa(encendida=None, detalle=True):
    """Devuelve las ventanas: [(ángulo desde la entrada 0-1, interior?, piso, entrada de fuerza)]."""
    yeso = mat('#E6DCCB', .9, relieve=.35, varia=.07, escala=9); import bmesh; v = []; c = []; per = [(0, 0), (0, 3.18), (-.09, 3.2), (-.09, 3.42), (0, 3.44), (0, AL - .45), (.06, AL - .2), (.2, AL - .05), (.4, AL), (.62, AL), (.66, AL - .35), (.9, AL - .38)]; n = len(borde(0))
    for d, z in per: v += [(x, y, z) for x, y in borde(d)]
    for j in range(len(per) - 1):
        for i in range(n): p, q = j * n + i, j * n + (i + 1) % n; c.append((p, q, q + n, p + n))
    o = objeto('casa', v, c, yeso, True); b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); ult = [b.verts[(len(per) - 1) * n + i] for i in range(n)]; es = [b.edges.get((ult[i], ult[(i + 1) % n])) for i in range(n)]; bmesh.ops.triangle_fill(b, use_beauty=True, edges=es); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); o.modifiers.new('s', 'EDGE_SPLIT').split_angle = R(40)
    ms = mat('#8A5A36', .5, varia=.1); vs = []; arco = [(-.48, 0), (.48, 0), (.48, 1.35)] + [(.48 * math.cos(a), 1.35 + .48 * math.sin(a)) for a in (math.pi * i / 12 for i in range(1, 12))] + [(-.48, 1.35)]; rnd = random.Random(3)
    for dentro in (1, 0):
        rad = RC - AN if dentro else RC + AN; nv = 24 if dentro else 38
        for piso in (0, 1):
            for i in range(nv):
                u = (i + .5) / nv; an = mez(A0, A1, u); s = -1 if dentro else 1; g = grupo((rad * math.cos(an), rad * math.sin(an), .75 + piso * 3.28), math.degrees(an) + (90 if not dentro else -90))
                m, e = luz_mat(rnd.choice(['#FF9A3C', '#FFA64E', '#FF9030', '#FFB468']), 0); t = m.node_tree; em = t.nodes['Emission']; co = t.nodes.new('ShaderNodeTexCoord'); no = t.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 1.7; t.links.new(co.outputs['Object'], no.inputs['Vector']); mm = t.nodes.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; va = t.nodes.new('ShaderNodeValue'); cr = t.nodes.new('ShaderNodeMapRange'); cr.inputs['From Min'].default_value = .36; cr.inputs['From Max'].default_value = .62; cr.inputs['To Min'].default_value = .72; cr.inputs['To Max'].default_value = 1.15; t.links.new(no.outputs['Fac'], cr.inputs[0]); t.links.new(va.outputs[0], mm.inputs[0]); t.links.new(cr.outputs[0], mm.inputs[1]); t.links.new(mm.outputs[0], em.inputs['Strength'])
                p = objeto('vidrio', [(x, .02 if 0 else -.03, z) for x, z in arco], [tuple(range(len(arco)))], m, padre=g); no.inputs['Scale'].default_value = rnd.uniform(1, 2.6)
                if detalle:
                    tubo([(x * 1.06, -.05, z if z else -.02) for x, z in arco[2:] + arco[:2]] , .045, ms, g, cicl=True, suave=False, res=1); caja((.03, .05, 1.8), (0, -.05, .9), ms, w=0, padre=g); caja((.94, .05, .03), (0, -.05, 1.3), ms, w=0, padre=g); caja((1.25, .24, .07), (0, -.1, -.08), yeso, w=.01, padre=g)
                vs.append((u, dentro, piso, va.outputs[0], g))
    return vs
def suelo_casa(estanque=True):
    hi = mat('#080907', .98, relieve=1., varia=.5, escala=3.2); objeto('suelo', [(-3000, -3000, 0), (3000, -3000, 0), (3000, 3000, 0), (-3000, 3000, 0)], [(0, 1, 2, 3)], hi)
    pie = mat('#3A342E', .9, relieve=.4, varia=.18, escala=6); torno([(0, .012), (RC - AN - .0, .012)], pie, n=128); torno([(RC - AN - 2.2, .0), (RC - AN - 2.2, .16), (RC - AN - 1.95, .16), (RC - AN - 1.95, 0)], mat('#8F8474', .85, varia=.1), n=128)
    if estanque:
        m, t, b = nodos('agua'); b.inputs['Base Color'].default_value = (.002, .003, .005, 1); b.inputs['Roughness'].default_value = .03; b.inputs['IOR'].default_value = 1.33; co = t.nodes.new('ShaderNodeTexCoord'); n = t.nodes.new('ShaderNodeTexNoise'); n.noise_dimensions = '4D'; n.inputs['Scale'].default_value = 1.5; n.inputs['Detail'].default_value = 2; t.links.new(co.outputs['Object'], n.inputs['Vector']); q = t.nodes.new('ShaderNodeBump'); q.inputs['Strength'].default_value = .06; q.inputs['Distance'].default_value = .1; t.links.new(n.outputs['Fac'], q.inputs['Height']); t.links.new(q.outputs['Normal'], b.inputs['Normal'])
        w = n.inputs['W']; w.default_value = 0; w.keyframe_insert('default_value', frame=1); w.default_value = 2.6; w.keyframe_insert('default_value', frame=300)
        for f in (t.animation_data.action.fcurves if hasattr(t.animation_data.action, 'fcurves') else []): f.keyframe_points[0].interpolation = 'LINEAR'
        torno([(0, .1), (RC - AN - 2.2, .1)], m, n=128)
    cm = mat('#1B2A1E', .9, relieve=1, varia=.3, escala=8); rnd = random.Random(12)
    for i in range(64):
        a = rnd.random() * 6.283; r = rnd.uniform(33, 105); x, y = r * math.cos(a), r * math.sin(a)
        if abs(math.degrees(math.atan2(y, x)) - 45) < 14 and r < 60: continue
        h = rnd.uniform(5, 11); o = torno([(0, 0), (.16, 0), (.16, .7), (h * .1, 1.1), (h * .125, h * .3), (h * .09, h * .65), (0, h)], cm, (x, y, 0), 14)
        for vv in o.data.vertices: vv.co += V((noise.noise(vv.co * 1.3 + V((i, 0, 0))), noise.noise(vv.co * 1.3 + V((0, i, 0))), 0)) * .5 * min(1, vv.co.z / 1.2)
def punto_casa(w=5200):
    """El punto del logo: una gran lámpara de papel junto a la entrada."""
    d = 31 * U; m, f = luz_mat('#FF9E48', .95); t = m.node_tree; lw = t.nodes.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .35; cr = t.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = hexa('#FF9434'); cr.color_ramp.elements[1].color = hexa('#C8500C'); t.links.new(lw.outputs['Facing'], cr.inputs[0]); t.links.new(cr.outputs[0], t.nodes['Emission'].inputs['Color']); sin_muestreo(m)
    o = esfera(10.5 * U, (d, d, 10.5 * U + .25), m, sub=5); o.visible_shadow = False; l = foco('POINT', (d, d, 10.5 * U + .25), '#FFCFA2', w, 10.5 * U); return o, l, f
def prende_casa(vs, desde, dur, fuerza=2.1, orden=None):
    for u, de, p, e, g in vs: k = abs(u - .5) * 2; q = int(desde + dur * (orden(u, de, p) if orden else (1 - k) * .92 + random.Random(int(u * 999) + p * 7 + de).random() * .08)); x = fuerza * random.Random(int(u * 777) + p + de * 3).uniform(.45, 1.15); enciende(e, max(2, q), x)

def llegada():
    N = 144; cielo_noche('#131F38', '#04060B', .5, '#0B0F1A'); vs = casa(); suelo_casa(); prende_casa(vs, 74, 52); foco('SUN', (-20, -10, 24), '#86A6EA', .42, .04, hacia=(0, 0, 0)); o, l, e = punto_casa(0); c, a = camara(32 if not ALTO else 26, 5.6); d = 31 * U
    def f(q):
        u = suave((q - 4) / 62); s = mez(.045, 1, suave((q - 50) / 26)); p = V((mez(-34, d, u), mez(-62, d, u), mez(17, 10.5 * U + .25, u) + 9 * math.sin(u * math.pi))); clave(o, 'location', q, p, 1); clave(o, 'scale', q, (s,) * 3, 1); clave(l, 'location', q, p, 1); clave(l.data, 'energy', q, mez(700, 6200, suave((q - 50) / 26)), 1)
        k = suave((q + 24) / (N + 60)); an = R(mez(-122, -101, k)); r = mez(66, 47, k); clave(c, 'location', q, (r * math.cos(an), r * math.sin(an), mez(15, 20, k)), 1); clave(a, 'location', q, (1.5, 2, mez(4.4, 1.4, k)), 1)
    por_cuadro(N, f); c.data.dof.use_dof = False; return N
def patio():
    N = 216; cielo_noche('#131F38', '#04060B', .45, '#0B0F1A'); vs = casa(); suelo_casa(); [(lambda z, x: enciende(e, max(2, int(z.uniform(8, 190))) if z.random() < .6 else 2, x, antes=x if z.random() < .25 else 0))(random.Random(int(u * 991) + p * 5), random.Random(int(u * 313) + p).uniform(.9, 2.2)) for u, de, p, e, g in vs]; punto_casa(3200); foco('SUN', (-20, -10, 24), '#86A6EA', .3, .04, hacia=(0, 0, 0))
    c, a = camara(30 if not ALTO else 22, 2.8); den = [v for v in vs if v[1]]; an0 = R(226); meta = min(den, key=lambda v: abs(mez(A0, A1, v[0]) - an0) + (v[2] != 1)); M = meta[4].location + V((-math.cos(an0) * .5, -math.sin(an0) * .5, .9)); meta[3].id_data.animation_data_clear(); meta[3].default_value = 3
    rnd = random.Random(8); orig = [v for v in den if v is not meta and abs(mez(A0, A1, v[0]) - an0) < 1.5]; rnd.shuffle(orig); im = sin_muestreo(luz_mat('#FF8A22', 2.6)[0]); brillo = foco('POINT', M, '#FFA24A', 30, .3)
    for i in range(30):   # los apoyos: luces que salen de otras ventanas y llegan a una
        v = orig[i % len(orig)]; aa = mez(A0, A1, v[0]); P0 = v[4].location + V((-math.cos(aa) * .25, -math.sin(aa) * .25, 1)); q0 = 14 + i * 5.3; d = 58; H = rnd.uniform(1.2, 3.4); C = V((-math.cos(aa) * rnd.uniform(3, 6.5), -math.sin(aa) * rnd.uniform(3, 6.5), 0)); o = esfera(.085, P0, im, sub=3)
        for s in range(0, d + 1, 2): u = suave(s / d); p = P0.lerp(M, u) + C * math.sin(u * math.pi) + V((0, 0, H * math.sin(u * math.pi))); clave(o, 'location', q0 + s, p, 1)
        for q, z in ((0, .001), (q0 - 1, .001), (q0 + 5, 1), (q0 + d - 4, 1), (q0 + d, .001)): clave(o, 'scale', q, (z,) * 3, 1)
    for q in range(1, N, 12): clave(brillo.data, 'energy', q, 30 + min(1, max(0, (q - 70) / 110)) * 190, 1)
    def f(q): k = suave((q + 20) / (N + 60)); an = R(mez(22, 58, k)); r = mez(4.6, 8.4, k); clave(c, 'location', q, (r * math.cos(an), r * math.sin(an), mez(1.0, 3.3, k)), 1); clave(a, 'location', q, (-7.2, -7.6, mez(2.7, 3.2, k)), 1)
    por_cuadro(N, f); return N
def cielo():
    """La cámara sube hasta que el edificio es el símbolo del logo, a la escala exacta a la que se escribe «lurveta» al lado."""
    N = 288; cielo_noche('#131F38', '#04060B', .42, '#0B0F1A'); vs = casa(); suelo_casa(); ya = {(.521, 1, 1): 0, (.479, 1, 1): 17.5 / 76}   # las dos que se ven tras el interruptor: una en el corte, otra un pulso después
    prende_casa(vs, 2, 76, 2.1, lambda u, d, p: ya.get((round(u, 3), d, p), random.Random(int(u * 555) + d * 7 + p * 3).random() ** .8)); punto_casa(7200); foco('SUN', (-20, -10, 30), '#A9BEEA', .35, .1, hacia=(0, 0, 0))
    cen = foco('SUN', (0, 0, 60), '#FFF0DC', 0, .2, hacia=(0, 0, 0)); cen.visible_glossy = False; c, a = camara(40, 8); c.data.dof.use_dof = False; c.constraints.clear(); w = .5625 if ALTO else 1; h = 1 if ALTO else .5625
    alto = lambda vista: vista / .9 + AL; H1 = alto(41 / (.8 * w) if ALTO else 41 / (.74 * h)); H2 = alto(409.4 * U / ((.8 if ALTO else .66) * w)); vista2 = (H2 - AL) * .9
    def f(q):
        k = suave((q - 1) / 168); g = suave((q - 176) / 84); H = math.exp(mez(mez(math.log(4.6), math.log(H1), k ** 1.15), math.log(H2), g)); r = 9.2 * (1 - suave((q - 1) / 150)); an = R(mez(228, 268, k)) + math.pi; m = suave((q - 1) / 120); tx, ty = mez(-10.5, 1.4, m), mez(-11, 1.4, m); d = V((-math.cos(an) * r, -math.sin(an) * r, mez(3.9, 0, k) - H))
        yw = math.atan2(d.y, d.x) if r > 1e-3 else an - math.pi; yw = mez(yw % (2 * math.pi), R(90), suave((q - 62) / 100)); pi = mez(math.asin(max(-1, min(1, -d.z / d.length))), R(90), suave((q - 70) / 92)); c.location = (tx - d.x, ty - d.y, H); c.rotation_euler = (R(90) - pi, 0, yw - R(90)); c.keyframe_insert('location', frame=q); c.keyframe_insert('rotation_euler', frame=q)
        clave(c.data, 'shift_x', q, g * ((214.7 - 46) * U - 1.4) / vista2, 1); clave(c.data, 'shift_y', q, g * (-1.4 + (56 - 53.25) * U - (14 if ALTO else 9) * U) / vista2, 1); clave(cen.data, 'energy', q, 1.5 * suave((q - 60) / 110), 1)
    por_cuadro(N, f); return N

# ── 7 a 11 · Los cuartos, en un solo plano secuencia ──
AC, FO, AT, MU = 3.5, 3.0, 2.75, .16
def silla(pos, rot, color='#8A5A36', padre=None):
    g = grupo(pos, rot, padre); m = madera('#A06A3E', '#6B4226', escala=2); caja((.44, .42, .035), (0, 0, .45), mat(color, .9, tela=.5, relieve=.2), w=.015, padre=g, seg=3)
    for x in (-1, 1): tubo([(x * .18, -.17, .44), (x * .2, -.2, 0)], .014, m, g, suave=False); tubo([(x * .18, .17, .44), (x * .2, .22, 0)], .014, m, g, suave=False); tubo([(x * .18, .18, .44), (x * .19, .24, .9)], .013, m, g, suave=False)
    caja((.42, .025, .16), (0, .245, .8), m, (-7, 0, 0), .01, g); return g
def monitor(pos, ancho, img, rot=0, brillo=1.6, padre=None, alto=None):
    g = grupo(pos, rot, padre); h = alto or ancho * .5625; n = mat('#151416', .4); caja((ancho + .02, .035, h + .02), (0, .02, .1 + h / 2), n, w=.006, padre=g); m, f = imagen_mat(img, brillo, .25, .2); lamina(ancho, h, m, (0, -.001, .1 + h / 2), padre=g); caja((.05, .03, .16), (0, .05, .08), n, w=.006, padre=g); caja((.24, .17, .012), (0, .04, .006), n, w=.005, padre=g); return f
def escritorio(x, w, y=.95, padre=None, a='#8A5836', b='#54321C'):
    g = grupo((x, y, 0), 0, padre); caja((w, .62, .04), (0, 0, .72), madera(a, b), w=.006, padre=g)
    for i in (-1, 1):
        for j in (-1, 1): tubo([(i * (w / 2 - .1), j * .24, .7), (i * (w / 2 - .05), j * .27, 0)], .016, madera(a, b), g, suave=False)
    return g
def cuartos():
    N = 360; mundo('#101A30', .1); pisoM = madera('#7C5030', '#4A2C18', .38, 0, .5); ui = []
    cols = ['#8E4E3E', '#A97A42', '#5E4470', '#3C6E66', '#C2B199']; frases = [('Publica', 'tu juego o tu app.'), ('Escribe', 'en tu propio sitio.'), ('Sube', 'tus videos.'), ('Aprende', 'a programar.'), ('Pregúntale', 'a Nexa.')]
    for i, col in enumerate(cols):
        x = i * (AC + MU); g = grupo((x, 0, 0)); p = mat(col, .93, relieve=.3, varia=.07, escala=18); q0 = 1 if i == 0 else i * 72 + 1
        caja((AC, .1, AT), (0, FO / 2, AT / 2), p, w=0, padre=g); caja((AC, FO + .1, .1), (0, 0, -.05), pisoM, w=0, padre=g); caja((AC + MU, FO + .1, .14), (0, 0, AT + .07), mat('#D9CCB8', .9, relieve=.2), w=.004, padre=g)
        for s in ((-1, 1) if i == 0 else (1,)): caja((MU, FO + .1, AT + .3), (s * (AC + MU) / 2, 0, AT / 2), mat('#D9CCB8', .9, relieve=.3, varia=.05), w=.004, padre=g)
        for s in (-1, 1): caja((.004, FO - .1, AT), (s * (AC / 2 - .003), .02, AT / 2), p, w=0, padre=g)
        caja((AC, .02, .1), (0, FO / 2 - .06, .05), mat('#D9CCB8', .7), w=.004, padre=g)
        cl = mat('#F6EFE3', .55) if i != 4 else mat('#2A160C', .6); ca = mat('#FFC07A', .5) if i != 4 else mat('#9A4208', .5)
        for m_, e_ in ((cl, '#FFF3E0'), (ca, '#FFB765')) if i != 4 else (): b = m_.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = hexa(e_); b.inputs['Emission Strength'].default_value = .4
        letrero(frases[i][0], (0, FO / 2 - .07, 2.33), .33, cl, False, .004, padre=g); letrero(frases[i][1], (0, FO / 2 - .07, 2.03), .27, ca, True, .004, padre=g)
        k = foco('AREA', (-.7, -.5, AT - .12), '#FFE6CC', 0, .7, hacia=(.1, .7, .9), padre=g); enciende_luz(k, max(2, q0 + 3 if i else 4), [62, 50, 60, 62, 44][i], antes=.8); h = foco('POINT', (1.15, .9, 1.75), '#FFC796', 0, .07, padre=g); enciende_luz(h, max(2, q0 + 3 if i else 4), [9, 9, 6, 9, 9][i])
        ui.append(g)
    g = ui[0]; escritorio(.15, 1.75, padre=g); monitor((.14, 1.08, .74), 1.14, TX('ui-publicar'), 0, 1.5, g); silla((.35, .25, 0), 205, '#C77B3B', g); planta((-1.35, 1.0, 0), 1.15, 11, 3, padre=g); te = mat('#1A191C', .5); caja((.46, .15, .018), (.05, .82, .75), te, w=.005, padre=g)
    for a in range(3):
        for b in range(12): caja((.028, .03, .01), (-.145 + b * .035, .865 - a * .04, .764), mat(CREMA if (a * 5 + b) % 7 else AMBAR, .5), w=.003, padre=g, seg=1)
    m = grupo((.55, .84, .775), (8, 0, -25), g); mm = mat('#E9E2D6', .35, barniz=.3); caja((.1, .05, .03), (0, 0, 0), mm, w=.014, padre=m, seg=4); [torno([(0, 0), (.022, 0), (.03, .02), (.018, .034), (0, .034)], mm, (s * .06, -.012, -.016), padre=m) for s in (-1, 1)]; [torno([(0, .0), (.008, 0), (.011, .012), (0, .013)], te, (s * .03, -.008, .014), padre=m) for s in (-1, 1)]
    caja((.2, .42, .44), (-.62, 1.02, .96), mat('#1B1A1D', .3), w=.01, padre=g); r, _ = luz_mat('#FF8A22', 1.1); torno([(.05, 0), (.062, 0)], sin_muestreo(r), (-.62, .808, .98), rot=(90, 0, 0), padre=g); torno([(.05, 0), (.062, 0)], r, (-.62, .808, 1.1 - .24), rot=(90, 0, 0), padre=g); taza((.9, .85, .74), padre=g)
    caja((.9, .2, .03), (1.05, 1.38, 1.5), madera(), w=.004, padre=g); libros((.68, 1.38, 1.515), .4, 5, g, .2); esfera(.07, (1.3, 1.36, 1.6), mat('#C9A0E8', .4, barniz=.4), g); torno([(.09, 0), (.13, .004), (.09, .008)], mat('#E8D6B8', .4), (1.3, 1.36, 1.6), padre=g, rot=(18, 0, 0))
    g = ui[1]; escritorio(-.1, 1.6, padre=g, a='#5C3A26', b='#34200F'); portatil((-.1, .95, .74), 0, TX('ui-blog'), 1.5, g, 104)[0].scale = (1.55,) * 3; silla((.1, .2, 0), 168, '#7A2E1D', g); lampara((.52, 1.05, .74), 200, padre=g); [libro((.21, .03 + .008 * (i % 2), .15), (-.72, .95, .757 + i * .034), c, (90, 0, 12 * (-1) ** i), g) for i, c in enumerate(('#7A2E1D', '#E3D9C8', '#2B4A45', '#C77B3B'))]; taza((.3, .8, .74), padre=g)
    for z in (.02, .42, .82, 1.22, 1.62): caja((.7, .28, .025), (1.36, 1.3, z), madera('#5C3A26', '#34200F'), w=.003, padre=g); z < 1.6 and libros((1.03, 1.3, z + .0125), .66, int(z * 100) + 3, g, .3)
    for s in (-1, 1): caja((.025, .28, 1.64), (1.36 + s * .35, 1.3, .82), madera('#5C3A26', '#34200F'), w=.003, padre=g)
    planta((-1.35, .95, 0), .95, 10, 9, padre=g, maceta='#E3D9C8'); papel_arrugado((-.5, .1, .03), .035, 2, g); papel_arrugado((-.3, -.15, .03), .03, 5, g)
    g = ui[2]; escritorio(.55, 1.4, padre=g); monitor((.52, 1.08, .74), 1.06, TX('ui-video'), 0, 1.4, g); ng = mat('#141316', .45)
    tr = grupo((-.75, .25, 0), 30, g); [tubo([(0, 0, 1.12), (.34 * math.cos(a), .34 * math.sin(a), 0)], .014, ng, tr, suave=False) for a in (.4, 2.5, 4.6)]; cu = grupo((0, 0, 1.24), (0, 0, 0), tr); caja((.12, .17, .11), (0, 0, 0), ng, w=.012, padre=cu, seg=3); torno([(0, 0), (.046, 0), (.046, .05), (.052, .055), (.052, .12), (.043, .12), (.04, .1), (0, .095)], ng, (0, -.08, 0), rot=(90, 0, 0), padre=cu); torno([(0, .098), (.04, .1)], mat('#1A0E22', .03, barniz=1), (0, -.08, 0), rot=(90, 0, 0), padre=cu); caja((.05, .07, .035), (0, 0, .07), ng, w=.006, padre=cu); r, _ = luz_mat('#FF4A30', 12); esfera(.006, (.045, -.086, .04), sin_muestreo(r), cu)
    al = grupo((-1.3, .95, 0), 0, g); tubo([(0, 0, 0), (0, 0, 1.6)], .013, ng, al, suave=False); [tubo([(0, 0, .25), (.25 * math.cos(a), .25 * math.sin(a), 0)], .01, ng, al, suave=False) for a in (0, 2.1, 4.2)]; r, f = luz_mat('#FFE3C2', 0); an = tubo([(.22 * math.cos(a), 0, 1.62 + .22 * math.sin(a)) for a in (i * math.pi / 8 for i in range(16))], .02, r, al, cicl=True); enciende(f, 150, 4)
    silla((.75, .2, 0), 195, '#C9A0E8', g); planta((1.5, 1.2, 0), .8, 8, 6, padre=g); [caja((.3, .03, .3), (-.55 + (i % 2) * .32, 1.43, 1.05 + (i // 2) * .32), mat('#2C1B35', .98, relieve=.8, escala=60), w=.01, padre=g) for i in range(4)]
    g = ui[3]; escritorio(0, 1.9, padre=g); monitor((-.28, 1.1, .74), 1.1, TX('ui-academy'), 4, 1.5, g); silla((-.1, .2, 0), 175, '#E3D9C8', g); lampara((.72, 1.05, .74), 205, cuerpo='#C77B3B', padre=g); caja((.46, .15, .018), (-.2, .82, .75), te, w=.005, padre=g); cuaderno((.38, .85, .74), -10, TX('boceto-izq'), TX('boceto-der'), g); lapiz((.5, .8, .763), (0, 88, 20), padre=g)
    caja((1.0, .2, .03), (1.05, 1.38, 1.4), madera(), w=.004, padre=g); libros((.62, 1.38, 1.415), .55, 14, g, .24); esfera(.1, (1.36, 1.37, 1.54), mat('#C77B3B', .4, varia=.4, escala=30, barniz=.4), g); planta((-1.38, 1.0, 0), 1.3, 12, 7, padre=g)
    for i, (w, c) in enumerate(((.34, AMBAR), (.24, CREMA), (.29, '#9FC7B8'), (.18, CREMA))): caja((w, .02, .035), (-1.42 + .16 * (i in (1, 2)) + w / 2, 1.43, 1.52 - i * .075), mat(c, .7), w=.008, padre=g)   # un «programa» de madera en la pared
    g = ui[4]; caja((1.5, .42, .5), (.05, 1.15, .27), madera('#8A5836', '#54321C'), w=.008, padre=g); [caja((.72, .01, .42), (.05 + s * .37, .935, .27), madera('#9A6640', '#5E3A20'), w=.006, padre=g) for s in (-1, 1)]; r, f = luz_mat('#FFF3E2', 0); aro = grupo((.05, 1.3, 1.17), 0, g); R0 = .36
    tubo([(R0 * math.cos(mez(A0, A1, i / 40)), 0, R0 * math.sin(mez(A0, A1, i / 40))) for i in range(41)], .085, mat('#EFE7DA', .35, barniz=.4, sss=.2), aro); b, f2 = luz_mat('#FF9434', 0); esfera(.13, (R0 * 1.51 * math.cos(R(45)), 0, R0 * 1.51 * math.sin(R(45))), sin_muestreo(b), aro); enciende(f2, 294, 1); lz = foco('POINT', (.05 + .385, 1.05, 1.17 + .385), '#FFA04D', 0, .13, padre=g); enciende_luz(lz, 294, 16)
    ph = grupo((-.95, .2, 0), 24, g); torno([(0, 0), (.16, 0), (.17, .02), (.02, .03), (.018, .6), (.2, .62), (.2, .64), (0, .64)], madera('#8A5836', '#54321C'), padre=ph); ma, _ = imagen_mat(TX('ui-nexa'), 1.5, .2, .3); t = grupo((0, 0, .64), (-14, 0, 0), ph); caja((.235, .012, .46), (0, .008, .235), mat('#1A191C', .3, .5), w=.02, padre=t, seg=4); lamina(.22, .44, ma, (0, .0005, .235), padre=t); planta((1.35, 1.0, 0), 1.2, 11, 5, padre=g, maceta='#8E3B25'); taza((.55, 1.1, .52), padre=g); libros((-.6, 1.12, .52), .25, 31, g, .2)
    if ALTO:   # en vertical la casa se ve en corte: fachada con ventanas apagadas encima y debajo de los cuartos
        ye = mat('#D9CCB8', .9, relieve=.35, varia=.08, escala=9); vi = mat('#07090E', .08, barniz=1); ms = mat('#8A5A36', .5); ar = [(-.48, 0), (.48, 0), (.48, 1.35)] + [(.48 * math.cos(x), 1.35 + .48 * math.sin(x)) for x in (math.pi * i / 12 for i in range(1, 12))] + [(-.48, 1.35)]
        for z0, zc in ((AT + .14, AT + 1.89), (-.1, -1.85)):
            caja((24, .3, 3.5), (7, -FO / 2 + .1, zc), ye, w=.01); caja((24, .5, .12), (7, -FO / 2 + .05, z0 + (.02 if z0 > 0 else -.02)), ye, w=.02)
            for i in range(-1, 11): g = grupo((i * (AC + MU) / 2 - .915, -FO / 2 - .06, zc - .75)); objeto('v', [(x, 0, z) for x, z in ar], [tuple(range(len(ar)))], vi, padre=g); tubo([(x * 1.06, -.02, z) for x, z in ar[2:] + ar[:2]], .045, ms, g, cicl=True, suave=False, res=1); caja((.03, .04, 1.8), (0, -.02, .9), ms, w=0, padre=g); caja((.94, .04, .03), (0, -.02, 1.3), ms, w=0, padre=g)
        foco('SUN', (-3, -7, 7), '#8FACEA', .42, .1, hacia=(0, 0, 0))
    c, a = camara(43 if not ALTO else 27, 3.2); paso = AC + MU
    def f(q):
        t = q - 1; x = paso * sum(suave((t - 72 * j - 56) / 30) for j in range(4)) + .07 * math.sin(t / 23)   # se detiene en cada cuarto y pasa al siguiente a caballo del compás
        z = 1.4; clave(c, 'location', q, (x, -4.35 + .1 * math.cos(q / 72 * 2 * math.pi), z + .03), 1); clave(a, 'location', q, (x * 1 + .0, 1.0, z - .02), 1)
    por_cuadro(N, f); return N

# ── 13 y 14 · El cuarto apagado: el tuyo ──
def tuyo_base():
    mundo('#1E3056', 1.5); p = mat('#A9683F', .93, relieve=.3, varia=.08, escala=16); cr = mat('#D9CCB8', .85, relieve=.2); caja((4.4, 3.6, .1), (0, 0, -.05), madera('#8A5836', '#54321C', .34, 0, .5), w=0); caja((4.4, 3.6, .1), (0, 0, 2.85), cr, w=0); caja((.1, 3.6, 2.8), (2.25, 0, 1.4), p, w=0)
    caja((4.4, .1, 2.8), (0, 1.85, 1.4), p, w=0); n = 14; w, zb, za = .55, .8, 1.75   # pared izquierda con ventana en arco
    for t, c in (((.16, 1.25, 2.8), (-2.25, -1.17, 1.4)), ((.16, 1.25, 2.8), (-2.25, 1.17, 1.4)), ((.16, 1.1, .8), (-2.25, 0, .4)), ((.16, 1.1, .5), (-2.25, 0, 2.55))): caja(t, c, p, w=0)
    v = []; f = []
    for i in range(n + 1):
        a = math.pi * i / n; y, z = w * math.cos(a), za + w * math.sin(a)
        for x in (-2.33, -2.17): v += [(x, y, z), (x, y, 2.32)]
    for i in range(n): q = i * 4; f += [(q, q + 4, q + 5, q + 1), (q + 2, q + 3, q + 7, q + 6), (q, q + 2, q + 6, q + 4)]
    objeto('arco', v, f, p); ms = mat('#3A2618', .5); caja((.05, .04, 1.55), (-2.25, 0, 1.55), ms, w=.004); caja((.05, 1.1, .04), (-2.25, 0, 1.72), ms, w=.004); caja((.26, 1.25, .04), (-2.2, 0, .79), cr, w=.006); caja((.02, 3.5, .1), (2.19, 0, .05), cr, w=.003); caja((4.3, .02, .1), (0, 1.79, .05), cr, w=.003)
    caja((.1, 6, 6), (-2.3, -4.79, 2), p, w=0); l = foco('SUN', (-9.5, -6, 4.2), '#86A6FF', 5.5, .012, hacia=(-.95, 0, 1.55)); return p
def tuyo():
    N = 144; tuyo_base(); escritorio(.35, 1.5, 1.42); silla((.3, .72, 0), 170, '#C77B3B'); lampara((.85, 1.45, .74), 200, vatios=0)[2].default_value = 0; cuaderno((.25, 1.35, .74), 4); lapiz((.45, 1.33, .762), (0, 88, 50)); planta((-1.75, 1.3, 0), 1.0, 11, 4); caja((.08, .014, .125), (1.55, 1.79, 1.2), mat('#EDE5D7', .35, barniz=.3), w=.006); caja((.024, .02, .044), (1.55, 1.778, 1.2), mat('#F5EEE2', .3), (14, 0, 0), .003)
    for i in (1, 2): caja((.38, .3, .3), (-1.0, 1.5, .15 + .302 * (i - 1)), mat('#A5794B', .95, varia=.05), (0, 0, 8 * i), .004)
    c, a = camara(30 if not ALTO else 24, 2.4)
    def f(q): u = suave((q + 20) / (N + 40)); clave(c, 'location', q, (mez(-.75, .05, u), mez(-2.75, -2.05, u), mez(1.5, 1.36, u)), 1); clave(a, 'location', q, (mez(-.12, .45, u), 1.4, mez(1.12, 1.1, u)), 1)
    por_cuadro(N, f); return N
CLIC = 37
def interruptor():
    N = 72; tuyo_base(); pl = mat('#EDE5D7', .35, barniz=.35, varia=.02); g = grupo((1.55, 1.795, 1.2)); caja((.082, .01, .126), (0, 0, 0), pl, w=.004, padre=g, seg=4); caja((.03, .004, .054), (0, -.005, 0), mat('#CFC5B3', .5), w=.001, padre=g); [torno([(0, 0), (.0032, 0), (.0028, .0012), (0, .0014)], mat('#B9A58A', .3, 1), (0, -.005, s * .046), rot=(90, 0, 0), padre=g) for s in (-1, 1)]; p = grupo((0, -.004, 0), 0, g); caja((.0165, .024, .017), (0, -.013, 0), mat('#F7F0E4', .28, barniz=.5), w=.004, padre=p, seg=4)
    for q, an in ((1, -26), (CLIC - 5, -26), (CLIC - 2, -14), (CLIC, 26), (CLIC + 3, 23)): clave(p, 'rotation_euler', q, (R(an), 0, 0), 1)
    l = foco('POINT', (.3, .2, 2.1), '#FFB469', 0, .12); enciende_luz(l, CLIC, 95, 4); l = foco('AREA', (.8, .9, 1.5), '#FFC78C', 0, .4, hacia=(1.55, 1.8, 1.2)); enciende_luz(l, CLIC, 7, 4); foco('AREA', (.2, .9, 1.7), '#7EA2F0', 1.1, .3, hacia=(1.55, 1.8, 1.2)); c, a = camara(80, 2.8)
    def f(q): u = q / N; clave(c, 'location', q, (mez(1.33, 1.36, u), mez(1.17, 1.24, u), mez(1.23, 1.22, u)), 1); clave(a, 'location', q, (1.55 - (0 if ALTO else .05), 1.778, 1.2), 1)
    por_cuadro(N, f); c.data.dof.focus_object = None; c.data.dof.focus_distance = .58; c.data.dof.keyframe_insert('focus_distance', frame=1); return N

# plano: (función, compás en que entra, muestras, umbral de ruido, exposición)
PLANOS = {'fachada': (fachada, 0, 14, .05, 1.1), 'mesa': (mesa, 2, 12, .05, .9), 'boceto': (boceto, 4, 12, .05, .9), 'carpeta': (carpeta, 5, 12, .05, .8), 'ciudad': (ciudad, 6, 14, .05, 1.0), 'llegada': (llegada, 8, 16, .05, .9), 'cuartos': (cuartos, 10, 10, .05, .5), 'patio': (patio, 15, 12, .05, .9), 'tuyo': (tuyo, 18, 14, .05, 1.3), 'interruptor': (interruptor, 20, 12, .05, .8), 'cielo': (cielo, 21, 16, .05, .8)}
if __name__ == '__main__':
    ar = [x for x in sys.argv[1:] if not x.startswith('--')]; n = ar[0]; f, _, mu, um, ex = PLANOS[n]; limpia(); N = f(); W, H = (720, 1280) if ALTO else (1920, 1080); prueba = '--prueba' in sys.argv
    boceto_ = '--animatic' in sys.argv; prueba |= boceto_; d = 4 if boceto_ else 2 if prueba else 1
    ajusta(W // d, H // d, 4 if boceto_ else mu, um, ex); c = bpy.context.scene.cycles; c.use_light_tree = False; c.denoising_prefilter = 'FAST'; c.adaptive_min_samples = 6; c.max_bounces = 4; c.diffuse_bounces = c.glossy_bounces = 2
    import time; carpeta_ = os.path.join(AQUI, 'previas' if prueba else 'cuadros' + ('-alto' if ALTO else ''), '' if prueba else n); os.makedirs(carpeta_, exist_ok=True)
    qs = range(1, N + 1, 12) if boceto_ else [int(x) for x in ar[1].split(',')] if prueba else range(int(ar[1]) if len(ar) > 1 else 1, (int(ar[2]) if len(ar) > 2 else N) + 1)
    for q in qs:
        r = os.path.join(carpeta_, (f'{n}-' if prueba else '') + f'{q:04d}.png')
        if not prueba and os.path.exists(r): continue
        t = time.time(); graba(r + '.tmp.png', q); os.replace(r + '.tmp.png', r); print('CUADRO', n, q, round(time.time() - t, 1), flush=True)
