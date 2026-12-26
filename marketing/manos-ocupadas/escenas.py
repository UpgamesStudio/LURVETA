"""Las tomas de «Las dos manos ocupadas». Cada función arma su decorado y devuelve anima(t). V: vertical. Tiempos en guion.json."""
import json
from naves import *
G = json.load(open(os.path.join(AQUI, 'guion.json'))); VEL = 45; Q = math.pi

def estrellado(giro=0, luz=.22, frente=False): cielo(luz, 1.9, giro); sol((-.55, -.70 if frente else .75, -.55), 6.5); sol((.9, .35 if frente else -.35, .30), 2.6, '5fb4ff', 3)
def lejos_de(ruta, d, t1, paso=.05):
    pts = [ruta(k * paso) for k in range(int(t1 / paso) + 1)]; return lambda p, r: min((p - q).length for q in pts) > d + r * 1.35
def andanada(de, a, n, t0, t1, semilla, fallo=2.6, vel=190, color=ROJO):
    """Disparos que salen de cada perseguidor hacia la nave y siempre pasan rozando."""
    g = random.Random(semilla); B = []
    for i in range(n):
        ts = mz(t0, t1, (i + g.random() * .8) / n); o = Vector(de[i % len(de)](ts)); an = g.uniform(0, 6.28); f = Vector((math.cos(an), 0, math.sin(an))) * g.uniform(fallo * .75, fallo * 1.7); d = (Vector(a(ts + .14)) + f - o).normalized(); B.append((rayo(color), ts, o, d * vel + Vector((0, VEL, 0))))
    def an_(t):
        for o, ts, p, v in B: vuela(o, p + v * (t - ts) if t >= ts else (0, -5000, -5000), v)
    return an_
def deriva(ruta, o, t, alabeo, k=1): v = Vector(ruta(t + .03)) - Vector(ruta(t - .03)); v = Vector((v.x * k, v.y, v.z * k)); vuela(o, ruta(t), v, alabeo)

def asalto(V):     # 1 · la nave viene hacia la cámara con tres detrás y pasa por encima
    estrellado(.4, frente=True); n = nave(); C = [cazador() for _ in range(3)]; R = lambda t: Vector((3.2 * math.sin(1.5 * t), VEL * t, 1.4 * math.sin(2.1 * t))); D = [(-7, -20, 3.2), (6.5, -25, 5.5), (1, -33, -3)]
    E = [lambda t, d=d, i=i: R(t - .25) + Vector(d) + Vector((1.6 * math.sin(2 * t + i), -7 * S(2.6, 3.5, t) * 0, 1.2 * math.cos(1.7 * t + i * 2))) for i, d in enumerate(D)]
    campo(210, ((-55, 55), (-110, 200), (-48, 48)), lejos_de(R, 8, 5), (.5, 8), 3); fu = andanada(E, R, 17, .05, 3.3, 5)
    def anima(t):
        deriva(R, n, t, .75 * math.sin(1.5 * t + .5)); acelera(n, 1.15, t); [deriva(e, c, t, .6 * math.sin(2 * t + i)) for i, (e, c) in enumerate(zip(E, C))]; fu(t)
        k = S(2.45, 3.35, t); c = Vector((R(t).x * .6, R(t).y, R(t).z * .6)) + Vector((mz(2.6, 1.6, k), mz(10.5 if V else 10, -11, k), mz(1.5, 0, k) - 6.6 * math.sin(Q * k))) + tiembla(t, .05 + .22 * math.exp(-((t - 2.95) / .16) ** 2)); camara(c, R(t) + Vector((0, 0, .4 if V else .1)), 30 if V else 32, V, .10 * math.sin(1.3 * t))
    return anima

def atras(V):      # 3 · detrás de la nave: su motor es el aro de Nexa; le sueltan un misil
    estrellado(2.2); n = nave(); m = misil(); R = lambda t: Vector((5 * math.sin(1.7 * t), VEL * t, 2.5 * math.sin(1.3 * t + .6))); campo(190, ((-50, 50), (-10, 230), (-40, 40)), lejos_de(R, 6.5, 5.5), (.6, 8.5), 12); de = [lambda t: R(t) + Vector((5, -17, 6)), lambda t: R(t) + Vector((-6, -17, 4))]; fu = andanada(de, lambda t: R(t) + Vector((0, 12, 0)), 9, 0, 1.6, 8, 3.2)
    M = lambda t: R(t - .06) + Vector((mz(3.4, 1.2, S(1.0, 2.5, t)), mz(-22, -2.6, S(.95, 2.7, t)), mz(3.0, .9, S(1.0, 2.5, t))))
    def anima(t):
        deriva(R, n, t, .95 * math.sin(1.7 * t + .4)); acelera(n, 1.25, t); fu(t); deriva(M, m, t, t * 5); r = R(t - .10); c = Vector((r.x * .8, R(t).y - 8.6, r.z * .8 + 2.5)) + tiembla(t, .06); camara(c, R(t) + Vector((0, 6, .2 if V else -.6)), 27 if V else 23, V, -.16 * math.sin(1.7 * t))
    return anima

def misil_(V):     # 5 · tonel, el misil sigue derecho y revienta contra la roca
    estrellado(5.0, .42); n = nave(); m = misil(); X = G['choque']; R = lambda t: Vector((0, VEL * t, 12.5 * S(X - .75, X + .55, t))); pr = Vector((0, VEL * X + 5.5, -6.2)); ro = roca(pr, 7.2, 2, (.3, 0, 1.2), 6); campo(230, ((-62, 50), (-40, 330), (-45, 45)), lambda p, r: (abs(p.x) > 8 + r or abs(p.z) > 15 + r) and (p - Vector((10, 150, 6))).length > 18 + r and not (0 < p.x < 24 + r and abs(p.z) < 14 + r), (.6, 9), 31)
    M = lambda t: Vector((0, VEL * t + mz(-11, -3.4, S(.1, X - .6, t)) + 5.6 * S(X - .6, X, t), .1 * math.sin(9 * t))); ch = Vector((0, VEL * X - .6, 0)); bum = explosion(ch + Vector((0, 0, 1.2)), 6.0, 4, 14)
    def anima(t):
        deriva(R, n, t, 2 * Q * S(.7, 1.75, t) + .5 * math.sin(3 * t)); acelera(n, 1.1 + .7 * S(X - .7, X - .3, t), t); deriva(M, m, t, t * 6); m.location = m.location if t < X else (0, -5000, 0); k = S(.9, X, t); y = VEL * min(t, X + .05) + 8 * max(0, t - X)
        c = Vector((mz(11.5, 12.5, k), y + mz(-1, 21, k), mz(1.6, 7.5, k))) + tiembla(t, .05 + 1.1 * math.exp(-max(0, t - X) * 4) * (t > X)); bum(t - X, c); camara(c, (R(t).lerp(Vector((0, VEL * X + 4, 6.5)), S(X - .2, X + .5, t) * .34) if V else R(t).lerp(Vector((0, VEL * X + 2, 1.5)), S(X - .8, X + .1, t) * .58)) + Vector((0, -1.6 * (1 - k), 0)), mz(27, 24, k) if V else mz(30, 20, k), V, .12 * math.sin(t))
    return anima

def canon(V):      # 6 · rasante por una garganta de roca, volcada de lado
    estrellado(3.4, .30, True); n = nave(); C = [cazador() for _ in range(2)]; R = lambda t: Vector((3.5 * math.sin(1.9 * t), VEL * t, 1.2 * math.sin(2.6 * t))); g = random.Random(8)
    for y in range(-60, 250, 11):
        for s in (1, -1): roca((R(y / VEL).x + s * g.uniform(12.5, 15), y + g.uniform(-3, 3), g.uniform(-9, 9)), (g.uniform(7, 9.5), g.uniform(8, 11), g.uniform(11, 17)), g.randrange(6), (g.uniform(-.4, .4), g.uniform(-.3, .3), g.random() * 6))
        roca((g.uniform(-6, 6), y, -17), g.uniform(8, 10), g.randrange(6), (0, 0, g.random() * 6))
    E = [lambda t, i=i: R(t - .4) + Vector(((-3.4, 3.0)[i], (-16, -23)[i] + 0, (2.4, -.5)[i])) for i in range(2)]; fu = andanada(E, R, 12, .1, 2.9, 15, 2.4)
    def anima(t):
        deriva(R, n, t, 1.25 * math.sin(1.9 * t + .5)); acelera(n, 1.2, t); [deriva(e, c, t, .9 * math.sin(1.9 * t + i * .6)) for i, (e, c) in enumerate(zip(E, C))]; fu(t); c = Vector((R(t + .22).x * .8 + mz(2.4, -2.2, S(.3, 2.7, t)), R(t).y + 9.0, R(t).z - .3 + .9 * math.sin(t))) + tiembla(t, .09); camara(c, R(t) + Vector((0, 0, .5)), 27, V, .14 * math.sin(1.9 * t))
    return anima

def roza(V):       # 9 · un perseguidor se come una roca
    estrellado(1.4); n = nave(); C = [cazador() for _ in range(2)]; X = 1.35; R = lambda t: Vector((6 * math.sin(1.5 * t - .4), VEL * t + 15, 3 * math.sin(1.9 * t) + 1)); A = lambda t: Vector((3.0 * math.sin(1.5 * t - 1.0) + 1.2 * S(X - .5, X, t), VEL * t, 1.2 * math.sin(1.9 * t - .8))); B = lambda t: A(t) + Vector((-6.5, -4 + 3 * t, 3.5))
    ch = A(X); roca(ch + Vector((3.6, 5.2, -1.2)), 5.0, 4, (1, 2, 0), 6); campo(190, ((-50, 50), (-10, 230), (-40, 40)), lambda p, r, a=lejos_de(R, 6, 4), b=lejos_de(A, 9, 4): a(p, r) and b(p, r), (.5, 7), 44); bum = explosion(ch, 4.6, 9, 12); fu = andanada([A, B], R, 8, 0, 1.25, 3, 2.4)
    def anima(t):
        deriva(R, n, t, .9 * math.sin(1.5 * t)); acelera(n, 1.25, t); deriva(A, C[0], t, .5 * math.sin(1.5 * t) + 5 * S(X - .22, X, t)); C[0].location = C[0].location if t < X + .03 else (0, -5000, 0); deriva(B, C[1], t, -.4); fu(t)
        y = VEL * t - 12 + 0 if t < X else VEL * X - 12 + VEL * .55 * (t - X); c = Vector((A(min(t, X)).x * .7 - 1.8 - 3.5 * max(0, t - X), y, A(min(t, X)).z * .6 + 2.6 + 1.2 * max(0, t - X))) + tiembla(t, .06 + .8 * math.exp(-max(0, t - X) * 4) * (t > X)); bum(t - X, c); camara(c, A(min(t, X)).lerp(R(t), .2) + Vector((0, 5, .3)), 28, V, .10 * math.sin(2 * t))
    return anima

def escondite(V):  # 11 · motores apagados bajo una roca; las linternas pasan de largo
    cielo(.10, 1.5, 4.2); sol((.35, .8, -.25), 2.4, '7fc0e8', 2); sol((-.7, -.5, -.2), .9, '4f8fb8', 5); n = nave(); n.location = (0, 0, 0); n.rotation_euler = (0, math.radians(5), math.radians(-8)); roca((-3, -5, -12.5), 10.5, 1, (.2, .5, 1), 6); roca((4, -9, 13.5), (15, 13, 9.5), 3, (.1, -.2, 2), 6); roca((-15, -4, 1), (7, 8, 10), 0, (1, .3, 0), 6); roca((12.5, 7, -7.5), 5.5, 5, (0, 1, 2), 6); campo(40, ((-70, 70), (-120, -45), (-30, 45)), None, (1, 9), 6)
    foco((.25, 1.35, .66), 7, 'ffcf9a', .05, n); C = [cazador() for _ in range(2)]; L_ = []
    for c in C:
        d = bpy.data.lights.new('b', 'SPOT'); d.energy = 90000; d.spot_size = math.radians(24); d.spot_blend = .5; d.shadow_soft_size = .2; d.color = lin('ffd9c4'); o = bpy.data.objects.new('b', d); bpy.context.collection.objects.link(o); o.location = (0, 1.6, -.4); o.parent = c; L_.append(o)
        q = torno([(.05, 0), (5.2, -26)], humo('ffb59a', .055, .6), o, n=40)
    P = [lambda t: Vector((mz(-46, 40, (t - 1.6) / 5.6), -22, 7.5 + math.sin(t))), lambda t: Vector((mz(-66, 22, (t - 1.9) / 5.6), -33, 12 + math.cos(t)))]
    def anima(t):
        acelera(n, .06, 0); n.location.z = .10 * math.sin(t * .9)
        for i, (p, c, l) in enumerate(zip(P, C, L_)): vuela(c, p(t), (1, .12, -.02), .15 * math.sin(t + i)); c.scale = (1.5,) * 3; l.rotation_euler = (math.radians(38 + 16 * math.sin(1.5 * t + i)), 0, math.radians(-62 + 24 * math.sin(1.1 * t + 2 * i)))
        k = S(0, 7.5, t); camara((mz(6.2, 4.6, k), mz(9.5, 8.2, k), mz(1.5, 1.1, k)) if not V else (mz(5.0, 3.8, k), mz(10.4, 9.0, k), mz(1.9, 1.5, k)), (-.5, -1, .7 if not V else 1.7), 27 if not V else 30, V)
    return anima

def salto(V):      # 12 · acelera a fondo y las estrellas se estiran
    estrellado(2.2); n = nave(); g = random.Random(2); m = brillo('cfe6ff', 5); mn = brillo('ffb060', 4); E = []
    for i in range(230): a = g.uniform(0, 6.28); r = g.uniform(5, 60); E.append((bola(m if i % 5 else mn, (r * math.cos(a), g.uniform(10, 300), r * math.sin(a)), .03, n=5), g.uniform(.02, .05) * (1 + r / 25)))
    campo(26, ((-60, 60), (30, 200), (-40, 40)), lambda p, r: math.hypot(p.x, p.z) > 11 + r, (.6, 6), 5)
    def anima(t):
        k = max(0, t - 1.15); y = 55 * k ** 2 * 3 + 900 * max(0, k - .45) ** 2.2; vuela(n, (.25 * math.sin(2 * t), y, .1 * math.sin(3 * t)), (0, 1, 0), .10 * math.sin(2 * t)); acelera(n, 1 + 2.4 * S(.3, 1.2, t), t); L_ = 1 + 1500 * S(.95, 2.3, t) ** 2
        for o, r in E: o.scale = (r, r * L_, r)
        c = Vector((.6 * (1 - S(.2, 1.4, t)), -9 + 1.2 * S(.2, 1.1, t) + min(60, y * .25), mz(2.6, .9, S(.1, 1.3, t)))) + tiembla(t, .02 + .14 * S(.4, 1.3, t)); camara(c, (0, y + 8, .2 if V else mz(-.8, .2, S(.6, 1.3, t))), mz(30 if V else 22, 20, S(1.1, 2.3, t)), V)
    return anima

def tunel(V):      # 13 · el hiperespacio, en bucle de 2 s: detrás de las pantallas de la 0.7
    cielo(0, 0); g = random.Random(6); M = [brillo('bfe2ff', 3), brillo('3f8fb8', 2.2), brillo('ff9a3c', 2.6), brillo('ffffff', 5)]; E = []; Lb = 160
    for i in range(420): a = g.uniform(0, 6.28); r = g.uniform(3.4, 15); E.append((bola(M[g.choice([0, 1, 1, 1, 2, 3])], (0, 0, 0), (.012 * r ** .8, g.uniform(3, 13), .012 * r ** .8), n=5), a, r, g.uniform(0, Lb), g.choice([1, 1, 2])))
    A = [(aro(9.5, .10, brillo('ff9a3c' if i % 2 else 'dff1ff', 4), None, a0=0, a1=300), i * Lb / 4, i) for i in range(4)]
    def anima(t):
        k = t / 2
        for o, a, r, y0, v in E: b = a + .5 * math.sin(2 * Q * k) * .3; o.location = (r * math.cos(b), (y0 - v * Lb * k) % Lb - 18, r * math.sin(b))
        for o, y0, i in A: o.location = (0, (y0 - Lb * k) % Lb - 18, 0); o.rotation_euler = (0, i * 1.3 + 2 * Q * k, 0)
        camara((.5 * math.sin(2 * Q * k), 0, .4 * math.cos(2 * Q * k)), (0, 40, 0), 20 if V else 17, V)
    return anima

def _planeta():
    h, w = 1024, 2048; y = np.linspace(0, 1, h)[:, None]; a = fbm(h, w, 1, 40, 31, 1.4); b = fbm(h, w, 3, 300, 32, 1.2); f = y * 9 + .55 * a + .14 * b; k = .5 + .5 * np.sin(f * 2.6) * np.sin(f * 1.1 + 1); c = np.array([[.12, .20, .27], [.30, .42, .46], [.80, .66, .50], [.93, .87, .76]]); q = np.clip(k * 3, 0, 2.999); i = q.astype(int); r = (q - i)[..., None]; return (c[i] * (1 - r) + c[np.minimum(3, i + 1)] * r) * (.72 + .4 * b[..., None])
def llegada(V):    # 14 · el puerto de Lurveta: la marca, del tamaño de una ciudad
    cielo(.05, 1.6, .9); sol((.55, .55, -.42), 6, 'ffe4c4', .5); sol((-.8, .3, .3), .7, '4fa3d8', 4); n = nave(); z = (0, 430, 34) if V else (85, 640, 20)   # acostado, la estación va a la derecha y más lejos: a la izquierda entra el texto
    m = bpy.data.materials.new('pl'); m.use_nodes = True; N_, L_ = m.node_tree.nodes, m.node_tree.links; b = N_['Principled BSDF']; t_ = N_.new('ShaderNodeTexImage'); t_.image = imagen('planeta', _planeta, False); t_.projection = 'SPHERE'; tc = N_.new('ShaderNodeTexCoord'); L_.new(tc.outputs['Object'], t_.inputs[0]); L_.new(t_.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 1
    w = N_.new('ShaderNodeLayerWeight'); w.inputs[0].default_value = .22; L_.new(w.outputs['Fresnel'], b.inputs['Emission Strength']); b.inputs['Emission Color'].default_value = (*lin('5fc0e8'), 1); p = bola(m, (-520 if V else -900, 2300, -780 if V else -560), 900 if V else 820, rot=(.25, .35, 0), n=90)
    e = vacio(None, z); R = 62; h = casco('dcd8cf', .055, .1); k = casco('3a3f49', .09, .3); aro(R, 7.4, h, e, a0=78, a1=366, n=160); [aro(R + d, 1.1, k, e, (0, -5.6, 0), 80, 364, 160) for d in (-4, 4)]; aro(R, .55, brillo('fff0d8', 5), e, (0, -7.6, 0), 79, 365, 160); bola(mat('ff8a2a', 'luz', luz=.75), (R * .74, 0, R * .74), 12.5, e, n=48); g = random.Random(4); vt = brillo('ffd9a0', 9)
    for i in range(230): a = math.radians(g.uniform(82, 362)); b_ = g.uniform(-1.1, 1.1); rr = 7.5; caja(vt, ((R + rr * math.sin(b_)) * math.cos(a), -rr * math.cos(b_), (R + rr * math.sin(b_)) * math.sin(a)), (g.uniform(.3, 1.3), .25, .3), e, (0, -a, 0), bisel=0)
    for i in range(26): a = math.radians(84 + i * 11); caja(k, ((R + 8.2) * math.cos(a), 0, (R + 8.2) * math.sin(a)), (3.2, 5, g.uniform(2, 6)), e, (0, Q / 2 - a, 0), bisel=.2)
    T_ = [(rayo('ffcf8a' if i % 2 else 'bfe0ff', 1.2, .16), g.uniform(-60, 60), g.uniform(-50, 40), g.uniform(220, 520), g.choice((-1, 1)) * g.uniform(9, 22)) for i in range(22)]
    def anima(t):
        y = 38 * t - 1.15 * t * t; vuela(n, (.9 * math.sin(.7 * t) + (0 if V else -1.5), y, .3 * math.sin(.9 * t)), (.05 * math.cos(.7 * t), 1, .05), .16 * math.sin(.7 * t + .4)); acelera(n, mz(1.5, .8, S(0, 3, t)), t); e.rotation_euler = (0, 0, math.radians(mz(-9, 3, S(0, 10, t))))
        for o, x, zz, yy, v in T_: vuela(o, (x + v * t, yy, zz), (v, 0, 0))
        c = Vector((.4, y - mz(9.5, 15, S(0, 7, t)), mz(1.9, 2.7, S(0, 7, t)))) + tiembla(t, .30 * math.exp(-t * 2.2)); camara(c, (0, y + 60, 9.5 if V else -1.2), 26 if V else 22, V)
    return anima

# ── adentro de la nave (metros; la piloto mira a +y) ──
def puesto(con_fondo=True):
    """Cabina: silla, tablero con luces, timón, arcos del vidrio y el teléfono en su soporte. Afuera, las rocas pasan hacia atrás."""
    k, o, g_ = mat('1b1e25', 'liso', .45), mat('2c313b', 'liso', .5), mat('0c0e12', 'liso', .3); g = random.Random(3); T.AZAR.seed(4); caja(o, (0, -.17, .82), (.52, .16, 1.05), rot=(math.radians(-8), 0, 0), bisel=.06, seg=4); caja(k, (0, -.155, 1.27), (.30, .13, .22), rot=(math.radians(-8), 0, 0), bisel=.05, seg=4)
    for s in (1, -1):
        caja(k, (s * .33, -.10, .95), (.12, .16, .60), rot=(math.radians(-8), 0, 0), bisel=.04); caja(o, (s * .52, .35, .58), (.20, 1.1, .22), bisel=.03); tubo([(s * .66, 1.25, .52), (s * .70, .75, 1.10), (s * .55, .15, 1.62), (s * .30, -.35, 1.80)], .026, k); tubo([(s * .66, -.35, .7), (s * .74, -.35, 1.2), (s * .30, -.35, 1.80)], .03, k)
        for i in range(26): caja(brillo(g.choice(['ffb35c', '7fd0ff', 'ffffff', 'ff5a3c', '6fe0a8']), g.uniform(1.2, 3)), (s * g.uniform(.45, .58), g.uniform(-.1, .85), .695), (.012, .018, .008), bisel=0)
    tubo([(-.30, -.35, 1.80), (0, -.35, 1.83), (.30, -.35, 1.80)], .03, k); caja(o, (0, .78, .64), (1.12, .34, .22), rot=(math.radians(18), 0, 0), bisel=.05, seg=4); caja(k, (0, .66, .735), (1.02, .03, .13), rot=(math.radians(-22), 0, 0), bisel=.012); caja(k, (0, .74, .42), (1.3, .06, .56), bisel=.01)
    for i, x in enumerate((-.118, .118, -.25, .25, -.38, .38)): torno([(.001, 0), (.044, 0), (.05, .006), (.05, -.01)], g_, None, (x, .636, .735), n=36, rot=(math.radians(68), 0, 0)); a = vacio(None, (x, .628, .738)); a.rotation_euler = (math.radians(-22), 0, 0); aro(.036, .0028, brillo(('ffb35c', '7fd0ff')[i % 2], 2.4), a, a0=-40, a1=(130, 200, 90, 215, 160, 60)[i]); tubo([(0, -.002, 0), (.026 * math.cos(i * 2 + 1), -.002, .026 * math.sin(i * 2 + 1))], .0018, brillo('ffffff', 2), a, res=2)
    for i in range(22): caja(brillo(g.choice(['ffb35c', '7fd0ff', 'ffffff']), g.uniform(1, 2.6)), (g.choice((-1, 1)) * g.uniform(.12, .48), .652 + .0, .688), (.016, .006, .006), rot=(math.radians(-22), 0, 0), bisel=0)
    tel, p = T.telefono(); tel.location = (0, .585, .875); tel.rotation_euler = (math.radians(-16), 0, 0); caja(k, (0, .62, .80), (.05, .05, .16), rot=(math.radians(-16), 0, 0), bisel=.01); [caja(k, (s * .068, .586, .86), (.012, .03, .05), rot=(math.radians(-16), 0, 0), bisel=.004) for s in (1, -1)]
    return tel, p
def guante(s, pos, padre=None):
    """Mano enguantada cerrada sobre el mando."""
    m, n_, k = mat('d9d4ca', 'tela', .8), mat(NARANJA, 'tela', .8), mat('15171c', 'liso', .4); e = vacio(padre, pos); tubo([(0, 0, -.13), (0, 0, .085)], .017, k, e); bola(k, (0, 0, .09), (.022, .022, .018), e, n=12); bola(brillo('ff5a2c', 3), (0, .006, .106), .007, e, n=8); bola(m, (s * .024, -.022, 0), (.028, .040, .048), e, n=20)
    for i in range(4): z = .036 - i * .023; tubo([(s * .036, -.006, z), (s * .030, .030, z), (0, .034, z - .002), (-s * .024, .014, z - .003)], .0125, m, e)
    tubo([(s * .012, -.044, .030), (-s * .014, -.030, .052), (-s * .018, .004, .062)], .0125, m, e); return e
def piloto():
    e = vacio(); t = mat('66727f', 'tela', .85); n_ = mat(NARANJA, 'tela', .7); h = mat('ece8df', 'liso', .22); k = mat('15171c', 'liso', .35); lofta([(-.0, 0, 0, .15, .10, 2.4), (.18, 0, 0, .175, .115, 2.5), (.36, 0, 0, .205, .12, 2.6), (.47, 0, 0, .17, .10, 2.3), (.53, 0, 0, .075, .07, 2)], t, e, 40, (0, .0, .52), (math.pi / 2, 0, 0)); [tubo([(s * .10, .126, .58), (s * .105, .137, .78), (s * .10, .115, .93), (s * .085, .0, 1.02)], .018, n_, e) for s in (1, -1)]; caja(k, (0, .135, .74), (.075, .03, .075), e, bisel=.012); marca(.020, e, (0, .154, .74), brillo('fff4e4', 2), 2).rotation_euler = (0, 0, Q)
    torno([(.10, -.02), (.115, .0), (.10, .025), (.085, .03)], k, e, (0, .005, 1.045), n=40); c = vacio(e, (0, .01, 1.19)); bola(h, (0, -.012, .012), (.142, .165, .155), c, n=44); bola(mat('0b0e13', 'liso', .035), (0, .040, -.008), (.129, .137, .108), c, n=44); tubo([(.131 * math.cos(a), .040 + .072 * abs(math.sin(a)) ** .5 * 0 + .055 - .055 * abs(math.cos(a)) ** 3, -.008 + .112 * math.sin(a)) for a in np.linspace(0, 2 * Q, 40, endpoint=False)], .008, k, c, cerrado=True)
    tubo([(0, -.178, .02), (0, -.12, .135), (0, .0, .172), (0, .095, .137), (0, .125, .112)], .010, n_, c); mr = marca(.024, c, (.0, .118, .128), mat('191c22', 'liso', .4), 1, .24); mr.rotation_euler = (math.radians(38), 0, Q); [torno([(.001, .018), (.03, .018), (.038, .008), (.038, 0)], k, c, (s * .137, -.01, -.01), n=28, rot=(0, s * Q / 2, 0)) for s in (1, -1)]; tubo([(.142, .02, -.05), (.12, .12, -.092), (.03, .168, -.098)], .005, k, c)
    for z_, w_ in ((.62, .186), (.70, .192), (.78, .199)): lofta([(-.004, 0, 0, w_, .121, 2.5), (.004, 0, 0, w_, .121, 2.5)], mat('49535f', 'tela', .9), e, 40, (0, 0, z_), (math.pi / 2, 0, 0))
    caja(mat('49535f', 'tela', .9), (.115 * 1.0, .124, .86), (.075, .012, .05), e, bisel=.006); letras('LURVETA', .015, mat('f4f1ea', 'liso', .5), e, (.115, .131, .86), (Q / 2, 0, Q)); tubo([(-.05, .13, .72), (-.13, .16, .70), (-.16, .10, .88), (-.09, .07, 1.03)], .011, k, e)
    B = []
    for s in (1, -1): bola(t, (s * .205, -.0, .945), (.085, .085, .09), e, n=24); g = guante(s, (s * .205, .44, .80)); b = tubo([(0, 0, 0)] * 4, .05, t, e); pu = torno([(.001, 0), (.046, 0), (.049, .010), (.047, .034), (.001, .034)], n_, e, n=28); B.append((s, g, b, pu))
    def pose(t_, cab=(0, 0, 0), tim=0, cuerpo=(0, 0)):
        c.rotation_euler = [math.radians(a) for a in cab]; e.rotation_euler = (math.radians(cuerpo[0]), math.radians(cuerpo[1]), 0)
        for s, g, b, pu in B: w = Vector((s * .205, .44 + .03 * s * tim, .80 - .045 * s * tim)); g.location = w; g.rotation_euler = (math.radians(-12), math.radians(16 * tim), 0); m_ = w + Vector((s * .022, -.045, -.004)); a = Vector((s * .215, .0, .93)); co = (a + m_) / 2 + Vector((s * .075, -.045, -.10)); T.pone(b.data, [a, co, m_], [.064, .054, .072]); pu.location = m_ - (m_ - co).normalized() * .062; pu.rotation_euler = (m_ - co).normalized().to_track_quat('Z', 'Y').to_euler()
    return pose
def afuera(n=90, semilla=2):
    """Todo lo de fuera cuelga de un eje que alabea con la nave; el sol también, para que la luz barra la cabina."""
    e = vacio(None, (0, 0, 1)); cielo(.16, 1.5, 1.0); s = sol((-.5, -.75, -.42), 5.5, ang=1); s.parent = e; g = random.Random(semilla); P = []
    for o in campo(n, ((-70, 70), (-260, 240), (-50, 50)), lambda p, r: math.hypot(p.x, p.z) > 6 + r * 1.4, (.5, 7), semilla): o.parent = e; P.append((o, o.location.y))
    M = [x for x in bpy.context.scene.world.node_tree.nodes if x.type == 'MAPPING'][0]
    def an(t, alabeo):
        e.rotation_euler = (0, alabeo, 0); M.inputs['Rotation'].default_value[1] = -alabeo
        for o, y in P: o.location.y = (y - VEL * t + 260) % 500 - 260
    return an
def _dentro(V, pide):
    tel, p = puesto(); an = afuera(110, 5 if pide else 2); po = piloto(); p.data.materials[0] = brillo('dfe6ee', .8); foco((0, .46, .90), .35, 'dfe8f2', .05); ro = foco((-.7, -.9, 1.5), 0, 'ff4a30', .15); T.area((1.0, 1.0, 1.75), (0, 0, 1.1), .6, 17, '8fd0f8'); T.area((-.2, .80, .76), (0, .1, 1.1), .5, 6, 'ffc98a'); g = random.Random(9); F = [(g.uniform(.1, 2.9), g.choice((-1, 1)), g.uniform(-.5, .9)) for _ in range(9)]; Y = [(rayo(ROJO, 3.0, .05), ts, s, z) for ts, s, z in F]
    def anima(t):
        al = (.55 * math.sin(1.7 * t + .3)) if not pide else (-.9 * math.sin(1.5 * t + .6)); an(t, al); q = tiembla(t, .006, 2)
        mira = S(.35, .7, t) * (1 - S(2.35, 2.7, t)) if not pide else S(.05, .3, t) * (1 - S(1.7, 2.0, t)); po(t, (-6 - 20 * mira + 2 * math.sin(9 * t), 7 * math.sin(1.7 * t), (10 if pide else -6) * (1 - mira) * math.sin(1.4 * t + 1)), .9 * math.sin((1.5 if pide else 1.7) * t + .5), (-2 + 2.5 * math.sin(3.1 * t), 5 * math.sin(1.7 * t)))
        d = max([math.exp(-((t - ts) / .07) ** 2) for ts, _, _ in F]); ro.data.energy = 26 * d
        for o, ts, s, z in Y: vuela(o, (s * 1.9, -34 + 210 * (t - ts + .14), 1.2 + z) if t > ts - .3 else (0, -5000, 0), (0, 1, 0))
        if pide: camara(Vector((mz(-.62, -.52, S(0, 2.2, t)), .98 if V else 1.12, 1.17)) + q, (0, .08, 1.10 if V else .98), 40 if V else 21, V, .05 * math.sin(2 * t), (0, .12, 1.19), 2.4)
        else: camara(Vector((.20, mz(1.50, 1.28, S(0, 3, t)), 1.26)) + q, (.0, 0, 1.06 if V else 1.01), 40 if V else 25, V, -.06 * math.sin(1.7 * t), (0, .12, 1.19), 2.4)
    return anima
def cabina(V): return _dentro(V, False)
def pide(V): return _dentro(V, True)
def tablero(V):    # la foto fija desde los ojos de la piloto: el vidrio queda transparente y el video pone detrás lo que pasa
    tel, p = puesto(); cielo(.30, 0); sol((-.45, -.6, -.55), 3.0, ang=2); T.area((.6, .2, 1.8), (0, .6, .8), .6, 12, '9fd4f5'); T.area((-.8, .3, 1.3), (0, .5, .8), .4, 6, 'ffb870'); po = piloto(); po(0)
    for s, o in zip((1, -1), [q for q in bpy.data.objects if q.type == 'EMPTY' and abs(abs(q.location.x) - .205) < 1e-3 and abs(q.location.y - .44) < 1e-3]): o.location = (s * (.150 if V else .215), .50, .775); o.rotation_euler = (math.radians(-14), 0, math.radians(s * 14))
    p.data.materials[0] = mat('050608', 'liso', .1)
    def anima(t): camara((.0, .20, 1.085) if V else (.0, .20, 1.07), (0, .60, .872 if V else .868), 31 if V else 19, V, 0, (0, .57, .88), 5.6)
    return anima
def fondo(V):      # lo que se ve por el vidrio en las tomas del teléfono: 3 s en bucle
    an = afuera(120, 8)
    def anima(t): an(t, .35 * math.sin(2 * Q * t / 3)); camara((0, 0, 1), (0, 30, 1), 24, V)
    return anima
def esquinas(p):
    from bpy_extras.object_utils import world_to_camera_view as f
    bpy.context.view_layer.update(); return [(lambda q: (q.x, 1 - q.y))(f(bpy.context.scene, bpy.context.scene.camera, p.matrix_world @ p.data.vertices[i].co)) for i in (3, 2, 1, 0)]
