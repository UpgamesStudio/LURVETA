"""Utilería de «La ventana»: materiales, formas y objetos modelados por código con Blender (bpy). Medidas en metros."""
import bpy, math, os, random
from mathutils import Vector, noise
AQUI = os.path.dirname(os.path.abspath(__file__))
V = Vector; R = math.radians

def hexa(h, a=1):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return (*[x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c], a)
def limpia():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for g in (bpy.data.materials, bpy.data.meshes): 
        for x in list(g): g.remove(x)
    _mats.clear()

# ── Materiales ──
_mats = {}
def nodos(nombre):
    m = bpy.data.materials.new(nombre); m.use_nodes = True; n = m.node_tree; return m, n, n.nodes['Principled BSDF']
def mat(color, rug=.6, metal=0, relieve=0, escala=40, varia=.0, barniz=0, sss=0, trans=0, nombre=None, tela=0):
    """Superficie con variación de tono y de rugosidad: nada real es de un solo color."""
    k = (color, rug, metal, relieve, escala, varia, barniz, sss, trans, tela)
    if k in _mats: return _mats[k]
    m, t, b = nodos(nombre or color); L = t.links.new; b.inputs['Base Color'].default_value = hexa(color); b.inputs['Roughness'].default_value = rug; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = barniz; b.inputs['Coat Roughness'].default_value = .15; b.inputs['Transmission Weight'].default_value = trans; b.inputs['Sheen Weight'].default_value = tela
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.02, .008, .004)
    if relieve or varia:
        co = t.nodes.new('ShaderNodeTexCoord'); n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = escala; n.inputs['Detail'].default_value = 5; n.inputs['Roughness'].default_value = .62; L(co.outputs['Object'], n.inputs['Vector'])
        if relieve: q = t.nodes.new('ShaderNodeBump'); q.inputs['Strength'].default_value = relieve; q.inputs['Distance'].default_value = .004; L(n.outputs['Fac'], q.inputs['Height']); L(q.outputs['Normal'], b.inputs['Normal'])
        if varia:
            g = t.nodes.new('ShaderNodeTexNoise'); g.inputs['Scale'].default_value = escala / 14; g.inputs['Detail'].default_value = 3; L(co.outputs['Object'], g.inputs['Vector'])
            h = t.nodes.new('ShaderNodeHueSaturation'); h.inputs['Color'].default_value = hexa(color); r = t.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .3; r.inputs['From Max'].default_value = .7; r.inputs['To Min'].default_value = 1 - varia; r.inputs['To Max'].default_value = 1 + varia
            L(g.outputs['Fac'], r.inputs['Value']); L(r.outputs['Result'], h.inputs['Value']); L(h.outputs['Color'], b.inputs['Base Color'])
    _mats[k] = m; return m
def madera(a='#6B4226', b='#3E2414', rug=.42, eje=0, escala=1.):
    k = ('madera', a, b, rug, eje, escala)
    if k in _mats: return _mats[k]
    m, t, s = nodos('madera'); L = t.links.new; co = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); e = [9 * escala] * 3; e[eje] = .7 * escala; mp.inputs['Scale'].default_value = e; L(co.outputs['Object'], mp.inputs['Vector'])
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 3; n.inputs['Detail'].default_value = 8; n.inputs['Distortion'].default_value = 1.2; L(mp.outputs['Vector'], n.inputs['Vector'])
    f = t.nodes.new('ShaderNodeTexNoise'); f.inputs['Scale'].default_value = 26; f.inputs['Detail'].default_value = 4; L(mp.outputs['Vector'], f.inputs['Vector'])
    c = t.nodes.new('ShaderNodeValToRGB'); c.color_ramp.elements[0].position = .33; c.color_ramp.elements[0].color = hexa(b); c.color_ramp.elements[1].position = .68; c.color_ramp.elements[1].color = hexa(a); L(n.outputs['Fac'], c.inputs['Fac']); L(c.outputs['Color'], s.inputs['Base Color'])
    q = t.nodes.new('ShaderNodeBump'); q.inputs['Strength'].default_value = .18; q.inputs['Distance'].default_value = .002; L(f.outputs['Fac'], q.inputs['Height']); L(q.outputs['Normal'], s.inputs['Normal'])
    r = t.nodes.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value = rug - .1; r.inputs['To Max'].default_value = rug + .15; L(f.outputs['Fac'], r.inputs['Value']); L(r.outputs['Result'], s.inputs['Roughness']); _mats[k] = m; return m
def luz_mat(color, fuerza):
    """Material que emite. Devuelve (material, entrada de fuerza) para poder animarla."""
    m = bpy.data.materials.new('luz'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); e.inputs['Color'].default_value = hexa(color); e.inputs['Strength'].default_value = fuerza; t.links.new(e.outputs[0], o.inputs[0]); return m, e.inputs['Strength']
def imagen_mat(ruta, fuerza=0, rug=.5, barniz=0):
    m, t, b = nodos('imagen'); i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(ruta, check_existing=True); i.extension = 'EXTEND'
    b.inputs['Roughness'].default_value = rug; b.inputs['Coat Weight'].default_value = barniz; b.inputs['Coat Roughness'].default_value = .05
    if fuerza: t.links.new(i.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = fuerza; b.inputs['Base Color'].default_value = (.004, .004, .005, 1)
    else: t.links.new(i.outputs[0], b.inputs['Base Color'])
    return m, b.inputs['Emission Strength']

# ── Formas ──
def objeto(nombre, verts, caras, m=None, suave=False, padre=None):
    me = bpy.data.meshes.new(nombre); me.from_pydata(verts, [], caras); me.update(); o = bpy.data.objects.new(nombre, me); bpy.context.scene.collection.objects.link(o)
    if m: me.materials.append(m)
    if suave: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if padre: o.parent = padre
    return o
def grupo(pos=(0, 0, 0), rot=0, padre=None):
    o = bpy.data.objects.new('grupo', None); bpy.context.scene.collection.objects.link(o); o.location = pos; o.rotation_euler = (0, 0, R(rot)) if isinstance(rot, (int, float)) else [R(a) for a in rot]; o.parent = padre; return o
def bisel(o, w=.003, seg=2):
    b = o.modifiers.new('b', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; b.harden_normals = False; o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); return o
def caja(t, pos=(0, 0, 0), m=None, rot=(0, 0, 0), w=.003, padre=None, seg=2):
    x, y, z = [a / 2 for a in t]; o = objeto('caja', [(i * x, j * y, k * z) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, padre=padre)
    o.location = pos; o.rotation_euler = [R(a) for a in rot]; return bisel(o, min(w, min(t) * .45), seg) if w else o
def torno(perfil, m=None, pos=(0, 0, 0), n=48, padre=None, rot=(0, 0, 0)):
    """Gira un perfil [(radio, altura)…] alrededor de Z."""
    v = []; c = []
    for i in range(n):
        a = 2 * math.pi * i / n; v += [(r * math.cos(a), r * math.sin(a), z) for r, z in perfil]
    k = len(perfil)
    for i in range(n):
        for j in range(k - 1): p, q = i * k + j, (i + 1) % n * k + j; c.append((p, q, q + 1, p + 1))
    o = objeto('torno', v, c, m, True, padre); o.location = pos; o.rotation_euler = [R(a) for a in rot]; s = o.modifiers.new('s', 'EDGE_SPLIT'); s.split_angle = R(50); return o
def tubo(pts, r, m=None, padre=None, res=10, cicl=False, suave=True):
    c = bpy.data.curves.new('tubo', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 5; c.resolution_u = res; c.use_fill_caps = True
    s = c.splines.new('NURBS' if suave else 'POLY'); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    s.use_cyclic_u = cicl
    if suave: s.use_endpoint_u = not cicl; s.order_u = min(4, len(pts))
    o = bpy.data.objects.new('tubo', c); bpy.context.scene.collection.objects.link(o)
    if m: c.materials.append(m)
    o.parent = padre; return o
def esfera(r, pos, m, padre=None, sub=4):
    import bmesh; b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=sub, radius=r); me = bpy.data.meshes.new('esfera'); b.to_mesh(me); b.free(); me.materials.append(m); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new('esfera', me); bpy.context.scene.collection.objects.link(o); o.location = pos; o.parent = padre; return o
def lamina(w, h, m, pos=(0, 0, 0), rot=(0, 0, 0), padre=None, curva=0, nx=1):
    """Hoja plana con UV, mirando a −Y; `curva` la dobla como papel."""
    v = []; c = []; uv = []
    for j in (0, 1):
        for i in range(nx + 1): u = i / nx; v.append(((u - .5) * w, curva * math.sin(u * math.pi), (j - .5) * h))
    for i in range(nx): c.append((i, i + 1, nx + 2 + i, nx + 1 + i)); uv += [(i / nx, 0), ((i + 1) / nx, 0), ((i + 1) / nx, 1), (i / nx, 1)]
    o = objeto('lamina', v, c, m, True, padre); l = o.data.uv_layers.new(name='uv')
    for k, q in enumerate(uv): l.data[k].uv = q
    o.location = pos; o.rotation_euler = [R(a) for a in rot]; return o
def foco(tipo, pos, color, vatios, tam=.1, hacia=None, padre=None, **k):
    l = bpy.data.lights.new('luz', tipo); l.color = hexa(color)[:3]; l.energy = vatios
    if tipo == 'AREA': l.size = tam
    elif tipo == 'SUN': l.angle = tam
    else: l.shadow_soft_size = tam
    for a, b in k.items(): setattr(l, a, b)
    o = bpy.data.objects.new('luz', l); bpy.context.scene.collection.objects.link(o); o.location = pos; o.parent = padre
    if hacia is not None: o.rotation_euler = (V(hacia) - V(pos)).to_track_quat('-Z', 'Y').to_euler()
    return o
def clave(o, campo, t, v, fps=24, curva='BEZIER', i=-1):
    if v is not None:
        if i >= 0: getattr(o, campo)[i] = v
        else: setattr(o, campo, v)
    o.keyframe_insert(campo, frame=t * fps, index=i)

# ── Objetos ──
def taza(pos, m=None, padre=None, asa=20):
    m = m or mat('#E9E2D6', .28, barniz=.5, varia=.05); g = grupo(pos, asa, padre)
    torno([(0, 0), (.032, 0), (.036, .004), (.041, .03), (.042, .088), (.0405, .0905), (.039, .088), (.038, .03), (.034, .008), (0, .007)], m, padre=g)
    tubo([(.040, 0, .074), (.058, 0, .078), (.071, 0, .062), (.070, 0, .036), (.055, 0, .022), (.039, 0, .027)], .0052, m, g)
    torno([(0, .077), (.0393, .077)], mat('#1B0C05', .06), padre=g); return g
def lampara(pos, rot=0, color='#F2A65A', padre=None, cuerpo='#E9E2D6', vatios=14, alcance=.34, temp='#FFC07A'):
    """Flexo de escritorio. Devuelve (grupo, luz, filamento) para encenderlo en escena."""
    g = grupo(pos, rot, padre); m = mat(cuerpo, .35, barniz=.3, varia=.04); laton = mat('#B98A4A', .28, 1)
    torno([(0, 0), (.078, 0), (.082, .006), (.08, .014), (.02, .02), (.012, .03), (0, .03)], m, padre=g)
    tubo([(0, 0, .02), (-.11, 0, .30)], .0055, laton, g, suave=False); tubo([(-.11, 0, .30), (alcance * .55, 0, .47)], .0055, laton, g, suave=False)
    for p in ((-.11, 0, .30), (alcance * .55, 0, .47)): torno([(0, -.012), (.013, -.012), (.014, 0), (.013, .012), (0, .012)], laton, p, 24, g, (90, 0, 0))
    c = grupo((alcance * .55, 0, .47), (0, 24, 0), g); torno([(.016, .035), (.03, .03), (.038, .0), (.088, -.085), (.0865, -.086), (.036, -.002), (.026, .026), (.014, .03)], m, padre=c)
    fm, f = luz_mat(temp, 60); esfera(.024, (0, 0, -.045), fm, c); l = foco('SPOT', (0, 0, -.04), temp, vatios, .03, padre=c, spot_size=R(125), spot_blend=.6); return g, l, f
def cuaderno(pos, rot=0, izq=None, der=None, padre=None):
    g = grupo(pos, rot, padre); tapa = mat('#2A1A14', .6, relieve=.2); papel = mat('#EFE7D8', .85, relieve=.05, varia=.03)
    caja((.31, .215, .004), (0, 0, .002), tapa, w=.002, padre=g)
    for s, img in ((-1, izq), (1, der)):
        v = []; c = []; n = 14
        for j in (0, 1):
            for i in range(n + 1): u = i / n; v.append((s * u * .148, (j - .5) * .205, .006 + .012 * math.sin(min(1, u * 1.6) * math.pi * .5) * (1 - u * .55) + .0012))
        for i in range(n): c.append((i, i + 1, n + 2 + i, n + 1 + i) if s > 0 else (i + 1, i, n + 1 + i, n + 2 + i))
        o = objeto('hoja', v, c, imagen_mat(img, rug=.85)[0] if img else papel, True, g); l = o.data.uv_layers.new(name='uv')
        for f in o.data.polygons:
            for li in f.loop_indices: p = o.data.vertices[o.data.loops[li].vertex_index].co; l.data[li].uv = (p.x / .148 if s > 0 else 1 + p.x / .148, p.y / .205 + .5)
        caja((.146, .204, .008), (s * .0745, 0, .007), papel, w=.002, padre=g)
    return g
def lapiz(pos, rot=(0, 90, 30), color='#F2A65A', padre=None):
    g = grupo(pos, rot, padre); torno([(.0037, 0), (.0037, .15)], mat(color, .35, barniz=.4), n=6, padre=g); torno([(.0008, -.018), (.0037, 0)], mat('#D9B98C', .7), n=12, padre=g); torno([(0, -.022), (.001, -.0175)], mat('#111111', .4), n=8, padre=g); torno([(.0039, .15), (.0039, .16)], mat('#B98A4A', .3, 1), n=16, padre=g); torno([(.0036, .16), (.0036, .168), (0, .17)], mat('#C4574A', .8), n=16, padre=g); return g
def papel_arrugado(pos, r=.03, sem=1, padre=None):
    o = esfera(r, pos, mat('#E8E0D2', .9), padre, 4); random.seed(sem); d = V((random.random() * 9, sem, 3))
    for v in o.data.vertices: n = v.co.normalized(); v.co *= .78 + .5 * abs(noise.noise(n * 2.4 + d)) + .22 * abs(noise.noise(n * 6 + d))
    o.data.polygons.foreach_set('use_smooth', [False] * len(o.data.polygons)); return o
def portatil(pos, rot=0, img=None, brillo=1.2, padre=None, abre=108):
    g = grupo(pos, rot, padre); al = mat('#3A3836', .38, .9, varia=.03); caja((.325, .225, .013), (0, 0, .0075), al, w=.006, padre=g, seg=4); te = mat('#0C0B0D', .55)
    for f in range(5):
        for c in range(13): caja((.0185, .0165, .0028), (-.126 + c * .021, .078 - f * .0195, .0146), te, w=.0012, padre=g, seg=1)
    caja((.105, .0165, .0028), (0, -.0195, .0146), te, w=.0012, padre=g, seg=1); caja((.11, .062, .0006), (0, -.072, .0141), mat('#2E2C2B', .3, .8), w=0, padre=g)
    t = grupo((0, .108, .013), (-(abre - 90), 0, 0), g); caja((.325, .006, .216), (0, 0, .108), al, w=.003, padre=t); caja((.317, .0006, .208), (0, -.0032, .108), mat('#050506', .12), w=0, padre=t)
    f = None
    if img: m, f = imagen_mat(img, brillo, .15, .6); lamina(.305, .305 * .625, m, (0, -.0039, .11), padre=t)
    return g, f
def libro(t, pos, color, rot=(0, 0, 0), padre=None):
    g = grupo(pos, rot, padre); x, y, z = t; m = mat(color, .7, relieve=.15, varia=.08); caja((x, .003, z), (0, -y / 2, 0), m, w=.0012, padre=g, seg=1); caja((x, .003, z), (0, y / 2, 0), m, w=.0012, padre=g, seg=1); caja((.003, y, z), (-x / 2, 0, 0), m, w=.0012, padre=g, seg=1); caja((x - .008, y - .003, z - .008), (-.001, 0, 0), mat('#DDD2BE', .9, relieve=.4, escala=300), w=0, padre=g); return g
def libros(pos, ancho, sem=1, padre=None, alto=.22):
    g = grupo(pos, 0, padre); rnd = random.Random(sem); x = 0; cols = ['#7A2E1D', '#C77B3B', '#E3D9C8', '#3B2F4F', '#2B4A45', '#8C4A2A', '#1F1D22', '#B8492E', '#D9B47A']
    while x < ancho - .05:
        w = rnd.uniform(.016, .042); h = alto * rnd.uniform(.72, 1); i = rnd.random() < .12
        if x + w > ancho: break
        o = libro((.15 * rnd.uniform(.85, 1), w, h), (x + w / 2, rnd.uniform(-.006, .006), h / 2), rnd.choice(cols), (0, 0, 90), g)
        if i: o.rotation_euler = (0, R(9), R(90)); x += .02
        x += w + .001
    return g
def cortina(w, h, m, pos, padre=None, ondas=9, hondo=.035, sem=1):
    n, k = ondas * 12, 10; v = []; c = []
    for j in range(k + 1):
        z = j / k
        for i in range(n + 1): u = i / n; a = hondo * (1 - .35 * z) * math.sin(u * ondas * 2 * math.pi + .6 * math.sin(u * 7 + sem)) + .012 * noise.noise(V((u * 6, z * 3, sem))); v.append(((u - .5) * w * (1 + .04 * (1 - z)), a, z * h))
    for j in range(k):
        for i in range(n): p = j * (n + 1) + i; c.append((p, p + 1, p + n + 2, p + n + 1))
    o = objeto('cortina', v, c, m, True, padre); o.location = pos; return o
def planta(pos, h=.6, n=9, sem=2, maceta='#B5532E', padre=None, hoja='#3E5A3A'):
    g = grupo(pos, 0, padre); rnd = random.Random(sem); e = h / .6
    torno([(0, 0), (.075 * e, 0), (.1 * e, .15 * e), (.108 * e, .15 * e), (.108 * e, .175 * e), (.098 * e, .175 * e), (.094 * e, .15 * e), (0, .15 * e)], mat(maceta, .85, relieve=.3, varia=.12), padre=g); m = mat(hoja, .42, varia=.25, escala=30, sss=.05)
    for i in range(n):
        a = i * 2.4 + rnd.random() * .5; L = h * rnd.uniform(.55, .95); inc = rnd.uniform(.25, 1.0); v = []; c = []; q = 10; an = .055 * e * rnd.uniform(.8, 1.2)
        for j in range(q + 1):
            s = j / q; r = L * .62 * s * inc; z = .15 * e + L * (s - .42 * inc * s * s); w = an * math.sin(math.pi * min(1, .06 + s * .94)) ** .8 * (s > .25) * (1 if s > .35 else .6) + .003
            for d in (-1, 0, 1): v.append((r * math.cos(a) - d * w * math.sin(a), r * math.sin(a) + d * w * math.cos(a), z + abs(d) * w * .35))
        for j in range(q): p = j * 3; c += [(p, p + 1, p + 4, p + 3), (p + 1, p + 2, p + 5, p + 4)]
        o = objeto('hoja', v, c, m, True, g); o.modifiers.new('s', 'SUBSURF').render_levels = 1
    return g

# ── Cámara y grabación ──
def camara(mm=50, f=2.8, foco_en=None):
    c = bpy.data.cameras.new('cam'); c.lens = mm; c.sensor_width = 36; c.dof.use_dof = True; c.dof.aperture_fstop = f; c.dof.aperture_blades = 9; c.clip_start = .01; c.clip_end = 2000; o = bpy.data.objects.new('cam', c); bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera = o
    a = bpy.data.objects.new('mira', None); bpy.context.scene.collection.objects.link(a); k = o.constraints.new('TRACK_TO'); k.target = a; k.track_axis = 'TRACK_NEGATIVE_Z'; k.up_axis = 'UP_Y'; c.dof.focus_object = a; return o, a
def mundo(color='#0A1020', fuerza=.4):
    w = bpy.data.worlds.new('mundo'); w.use_nodes = True; bpy.context.scene.world = w; b = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); b.inputs[0].default_value = hexa(color); b.inputs[1].default_value = fuerza; return b
def ajusta(w=1920, h=1080, muestras=64, umbral=.04, exp=0., mblur=True):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.device = 'CPU'; c.samples = muestras; c.use_adaptive_sampling = True; c.adaptive_threshold = umbral; c.adaptive_min_samples = 12; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.max_bounces = 6; c.diffuse_bounces = 3; c.glossy_bounces = 3; c.transmission_bounces = 4; c.transparent_max_bounces = 6; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 4; c.blur_glossy = .6; c.use_light_tree = True; c.use_animated_seed = True
    s.render.resolution_x = w; s.render.resolution_y = h; s.render.resolution_percentage = 100; s.render.fps = 24; s.render.use_motion_blur = mblur; s.render.motion_blur_shutter = .5; s.render.use_persistent_data = True
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = exp; i = s.render.image_settings; i.file_format = 'PNG'; i.color_mode = 'RGB'; i.color_depth = '8'; i.compression = 30; s.render.dither_intensity = 1
def graba(ruta, cuadro=1):
    s = bpy.context.scene; s.frame_set(cuadro); s.render.filepath = ruta; bpy.ops.render.render(write_still=True)
