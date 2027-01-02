#!/usr/bin/env python3
"""Música original, efectos y mezcla de «La ventana». Escribe salida/sonido.wav (48 kHz, −14 LUFS).

80 pulsos por minuto: un compás = 3 s = 72 cuadros. El motivo (do-fa-sol-la) nace con la primera ventana, se queda solo en la ciudad
y vuelve completo al final. El «clic» del interruptor abre la pieza, marca el ritmo de los cuartos y dispara el final.
Las muestras (piano Salamander, violonchelo y violín) van en muestras/: ver LICENCIAS.md. Todo lo demás se sintetiza aquí.
"""
import glob, os, subprocess
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
AQUI = os.path.dirname(os.path.abspath(__file__)); SR = 48000; B = 3.0; P = B / 4; DUR = 28 * B; N = int(DUR * SR); az = np.random.default_rng(7)
def filtro(x, f, tipo='low', o=2): return sosfilt(butter(o, f, tipo, fs=SR, output='sos'), x, axis=-1)
NOTAS = dict(C=0, Cs=1, D=2, Ds=3, E=4, F=5, Fs=6, G=7, Gs=8, A=9, As=10, B=11)
def midi(n): return NOTAS[n[:-1]] + 12 * int(n[-1]) + 12
def carga(pref):
    d = {}
    for f in glob.glob(f'{AQUI}/muestras/{pref}_*.wav'):
        n = os.path.basename(f)[len(pref) + 1:-4]
        if '_v2' in n: continue
        x, _ = sf.read(f, dtype='float32', always_2d=True); d[midi(n.split('v')[0])] = x.T
    return d
def banco_piano(v): return {midi(os.path.basename(f)[2:-4].split('v')[0]): f for f in glob.glob(f'{AQUI}/muestras/p_*v{v}.wav')}
PIANO = {v: banco_piano(v) for v in (4, 8, 11)}; CHELO, VIOLIN = carga('cello'), carga('violin'); _c = {}; CHELO.pop(40, 0); CHELO.pop(70, 0)   # dos muestras desafinadas de origen
assert len(PIANO[4]) == 30 and len(CHELO) > 30 and len(VIOLIN) == 15, 'faltan muestras: ver README.md'
def afina(x, semis):
    if not semis: return x
    k = 2 ** (semis / 12); n = int(x.shape[1] / k); i = np.arange(n) * k; return np.stack([np.interp(i, np.arange(x.shape[1]), c) for c in x]).astype('float32')
pistas = {k: np.zeros((2, N + SR * 10), 'float32') for k in ('piano', 'cuerdas', 'ritmo', 'efectos', 'aire', 'sala')}
def pon(k, t, x, g=1., pan=0., sala=0.):
    i = int(round(t * SR))
    if i < 0: x = x[..., -i:]; i = 0
    if x.ndim == 1: x = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)]) * 1.2
    n = min(x.shape[1], pistas[k].shape[1] - i)
    if n <= 0: return
    pistas[k][:, i:i + n] += x[:, :n] * g
    if sala: pistas['sala'][:, i:i + n] += x[:, :n] * g * sala
def piano(t, m, g=.5, dur=6., sala=.35):
    v = 4 if g < .55 else 8 if g < .85 else 11; b = min(PIANO[v], key=lambda k: abs(k - m)); k = (v, m)
    if k not in _c: x, _ = sf.read(PIANO[v][b], dtype='float32', always_2d=True); _c[k] = filtro(afina(x.T[:, :SR * 9], m - b), 1900 + 2600 * g)   # el fieltro
    x = _c[k][:, :int(dur * SR)].copy(); f = int(.5 * SR); x[:, -f:] *= np.linspace(1, 0, f); pon('piano', t + az.normal(0, .005), x, g * {4: 2.3, 8: 1.5, 11: 1.1}[v], 0, sala)
def arco(t, d, m, g=.3, inst='c', ataque=.7, suelta=.9, pan=0., sala=.5, k='cuerdas'):
    """Nota sostenida: se encadenan golpes de arco con fundidos, y dos atriles un poco desafinados."""
    bco = CHELO if inst == 'c' else VIOLIN; b = min(bco, key=lambda q: abs(q - m)); L = d + suelta
    for at, ds in ((-.35, -.05), (.35, .06)):
        x = afina(bco[b][:1], m - b + ds)[0]; e = np.abs(x).max(); x = x / max(e, 1e-6); x = x[int((.12 + az.random() * .1) * SR):]; x = x[:int(len(x) * .8)]; cr = int(.55 * SR); y = np.zeros(int(L * SR) + len(x)); p = 0
        while p < L * SR: w = np.ones(len(x)); w[:cr] = np.sin(np.linspace(0, np.pi / 2, cr)); w[-cr:] = np.cos(np.linspace(0, np.pi / 2, cr)); y[p:p + len(x)] += x * w; p += len(x) - cr
        y = y[:int(L * SR)]; tt = np.arange(len(y)) / SR; env = np.clip(tt / ataque, 0, 1) ** 1.3 * np.clip((L - tt) / suelta, 0, 1) ** 1.3; pon(k, t, filtro(y * env, 2600 if inst == 'c' else 3400).astype('float32'), g, pan + at, sala)

# ── Efectos ──
def golpe(f, tau, n=.2): t = np.arange(int(n * SR)) / SR; return np.sin(2 * np.pi * f * t) * np.exp(-t / tau)
def ruido(d): return az.standard_normal(int(d * SR))
def clic(t, g=1., pan=0., sala=.25, tono=1.):
    """Un interruptor de pared: el muelle, el golpe seco del contacto y el cuerpo de la caja."""
    for dt, a in ((0, .32), (.026, 1.)):
        r = ruido(.05); r *= np.exp(-np.arange(len(r)) / SR / .0022); x = np.zeros(int(.2 * SR)); x[:len(r)] += filtro(r, [1800 * tono, 7500], 'band') * 1.1; x += golpe(2350 * tono, .006) * .34 + golpe(1180 * tono, .010) * .4 + golpe(310, .016) * .5; pon('efectos', t - .026 + dt, x, a * g * .5, pan, sala)
def soplo(t, d, f0, f1, g, pan0=0., pan1=0., pico=.6, k='efectos'):
    n = int(d * SR); u = np.linspace(0, 1, n); r = ruido(d); o = np.zeros(n); bl = 1024
    fr = np.geomspace(f0, f1, n // bl + 1); ve = np.hanning(bl * 2)
    for i in range(n // bl - 1): a = i * bl; o[a:a + 2 * bl] += filtro(r[a:a + 2 * bl], [fr[i] * .6, min(fr[i] * 1.6, 20000)], 'band') * ve
    env = np.where(u < pico, (u / pico) ** 2.2, ((1 - u) / (1 - pico)) ** 1.6); p = np.linspace(pan0, pan1, n); pon(k, t, np.stack([o * np.cos((p + 1) * np.pi / 4), o * np.sin((p + 1) * np.pi / 4)]) * env, g, 0, .3)
def campana(t, m, g=.1, pan=0.):
    f = 440 * 2 ** ((m - 69) / 12); n = np.arange(int(2.6 * SR)) / SR; x = sum(a * np.sin(2 * np.pi * f * r * n) * np.exp(-n / tau) for r, a, tau in ((1, 1, .9), (2.0, .25, .5), (3.01, .12, .25), (5.4, .05, .1))) * (1 - np.exp(-n / .004)); pon('efectos', t, x, g, pan, .8)
def bombo(t, g=.5): n = np.arange(int(.5 * SR)) / SR; pon('ritmo', t, np.sin(2 * np.pi * (46 * n + 26 * .035 * (1 - np.exp(-n / .035)))) * np.exp(-n / .16) * (1 - np.exp(-n / .002)), g, 0, .05)
def hondo(t, g=.6, d=3.5): n = np.arange(int(d * SR)) / SR; x = np.sin(2 * np.pi * (38 * n + 20 * .12 * (1 - np.exp(-n / .12)))) * np.exp(-n / (d / 3.2)) + filtro(ruido(d), 180) * np.exp(-n / .25) * 1.2; pon('efectos', t, x, g, 0, .4)
def lecho(t0, t1, banda, g, ent=1.5, sal=1.5, lento=.13):
    n = int((t1 - t0) * SR); u = np.arange(n) / SR; e = np.clip(u / ent, 0, 1) * np.clip((t1 - t0 - u) / sal, 0, 1); x = np.stack([filtro(az.standard_normal(n), banda, 'band') * (1 + .5 * np.sin(2 * np.pi * lento * u + f)) for f in (0, 1.3)]) * e; pon('aire', t0, x.astype('float32'), g)
C = lambda compas, cuadro=1: compas * B + (cuadro - 1) / 24    # tiempo de un cuadro de un plano que entra en ese compás

# ── Partitura: [acorde de piano/cuerdas, bajo] por compás ──
Dm, Bb, F, Cm, Gm, Am = [62, 65, 69, 72, 76], [62, 65, 70, 74, 77], [60, 65, 69, 72, 77], [60, 64, 67, 72, 74], [58, 62, 65, 70, 74], [60, 64, 69, 72, 76]
MOTIVO = (72, 77, 79, 81)   # do fa sol la
# 0-1 · la fachada: la ciudad dormida, un clic, y una sola nota que se atreve
lecho(0, 6.6, [60, 380], .085, 1.2); lecho(0, 6.4, [2800, 5200], .004, .5); clic(C(0, 19), 1.25, -.25, .7); pon('aire', C(0, 19), filtro(np.sin(2 * np.pi * 120 * np.arange(int(5 * SR)) / SR) + .4 * np.sin(2 * np.pi * 240 * np.arange(int(5 * SR)) / SR), 600) * np.clip(np.arange(int(5 * SR)) / SR / .2, 0, 1) * np.linspace(1, 0, int(5 * SR)), .012, -.25)
piano(C(0, 19) + P, 50, .5, 7); piano(C(0, 19) + P, 69, .45, 7); piano(B + 2 * P, 72, .4); piano(B + 3 * P, 77, .42); arco(B, 2.8, 38, .10, ataque=2.2)
# 2-5 · la mesa: nace la idea y se llena el cuaderno
for c, (a, b, mel) in enumerate([(Dm, 38, (None, None, 72, 77)), (Bb, 34, (79, None, 81, None)), (F, 41, (84, 81, 79, 77)), (Cm, 36, (79, None, 76, None))]):
    t = (2 + c) * B; piano(t, b + 12, .5); arco(t, B, b, .12 + .02 * c, ataque=1.0); arco(t, B, a[0], .07 + .02 * c, pan=-.3, ataque=1.2); arco(t, B, a[2], .05 + .02 * c, 'v', 1.2, pan=.35)
    for i in range(8):
        if c == 0 and i < 4: continue
        piano(t + i * P / 2, a[(0, 2, 1, 3, 2, 4, 3, 1)[i]] - (12 if i % 4 == 0 else 0), .24 + .03 * c)
    for i, m in enumerate(mel):
        if m: piano(t + i * P, m, .48 + .04 * c)
lecho(5.6, 18.2, [90, 300], .03); soplo(C(2, 42), 2.0, 900, 5200, .05, pico=.75); [campana(C(2, 60) + i * .16, m, .045, -.2 + i * .1) for i, m in enumerate((81, 84, 89, 93))]
for i, t in enumerate(np.arange(12.15, 14.7, .27)):   # el lápiz
    d = .12 + .1 * az.random(); r = filtro(ruido(d), [2300, 6800], 'band') * np.hanning(int(d * SR)) * (1 + .5 * np.sin(np.arange(int(d * SR)) / SR * 2 * np.pi * 55)); pon('efectos', t + az.random() * .05, r, .055, .1, .1)
for i in range(5): clic(15 + i * P * .5 + .2, .13, .2, .1, 1.7)   # el ratón, recorriendo versiones
# 6-7 · la ciudad: todo se va y queda el chelo
soplo(17.2, 1.1, 500, 3800, .12, pico=.8); lecho(17.6, 24.6, [110, 700], .10, .8, 2, .21); lecho(17.6, 24.4, [700, 1700], .016, 2, 2, .31)
arco(18, 3.0, 62, .17, ataque=.35, sala=.9); arco(21, 1.45, 60, .16, ataque=.25, sala=.9); arco(22.5, 1.6, 57, .13, ataque=.25, suelta=1.6, sala=.9); arco(18, 6, 43, .07, ataque=2); piano(18 + 2 * P, 77, .26, sala=.9); piano(21 + P, 76, .24, sala=.9); piano(23.25, 72, .22, sala=.9)
# 8-9 · la llegada: la luz encuentra su sitio
for c, (a, b) in enumerate(((Gm, 43), (Cm, 36))):
    t = (8 + c) * B; arco(t, B, b, .16 + .08 * c, ataque=1.2); [arco(t, B, m, .07 + .05 * c, 'v' if j else 'c', 1.4 - .6 * c, pan=-.5 + j * .35) for j, m in enumerate(a[:4])]; [piano(t + i * P / 2, a[i % 5], .26 + .02 * i + .1 * c) for i in range(8)]
soplo(C(8, 4), 2.9, 400, 6000, .11, .7, .1, .88); hondo(C(8, 73), .5); campana(C(8, 73), 77, .12); campana(C(8, 73) + .05, 84, .08, .3)
for i, q in enumerate(np.sort(az.uniform(76, 126, 46))): clic(C(8, q), .09 + .12 * i / 46, az.uniform(-.8, .8), .5, az.uniform(.8, 1.5))
# 10-14 · los cuartos: el interruptor se vuelve ritmo
for c, (a, b) in enumerate(((F, 41), (Cm, 40), (Dm, 38), (Bb, 34), (Cm, 36))):
    t = (10 + c) * B; clic(C(10 + c, 5 if c == 0 else 4), 1.15, 0, .35); hondo(t + .1, .16, 1.6); arco(t, B, b, .19, ataque=.12, suelta=.3); piano(t, b + 12, .62)
    for j, m in enumerate(a[:4]): arco(t, B, m, .075 + .008 * c, 'v' if j > 1 else 'c', .5, .6, -.5 + j * .33)
    for i in range(8): piano(t + i * P / 2, a[(0, 2, 3, 2, 4, 2, 3, 1)[i]], .42 + .05 * (i % 4 == 0) + .02 * c, 3)
    for i, m in enumerate(((77, 79, 81, None), (79, None, 76, 72), (77, 79, 81, 84), (86, None, 84, 81), (79, 81, 83 if 0 else 84, 88))[c]):
        if m: piano(t + i * P, m, .62 + .03 * c)
    for i in range(4):
        bombo(t + i * P, .42 if i % 2 == 0 else .2)
        if i or c == 0: clic(t + i * P + P / 2, .16, .3, .1, 1.35); i % 2 and clic(t + i * P, .26, -.25, .15, .9)
        clic(t + i * P + P * .75, .07, -.4, .1, 1.7)
    if c < 4: soplo(t + 2.2, 1.2, 600, 2600, .10, -.6, .6, .55)
# 15-17 · el patio: la comunidad
hondo(45, .3)
for c, (a, b) in enumerate(((F, 41), (Am, 45), (Bb, 34))):
    t = (15 + c) * B; arco(t, B, b, .22, ataque=.5); arco(t, B, b + 12, .12, ataque=.7, pan=.2); [arco(t, B, m + (12 if j == 3 else 0), .10, 'v' if j > 1 else 'c', .8, 1, -.6 + j * .4) for j, m in enumerate(a[:4])]; piano(t, b + 12, .6)
    for i in range(8): piano(t + i * P / 2, a[(0, 2, 1, 3, 2, 4, 3, 2)[i]], .36)
    for i, m in enumerate(((84, None, 81, 77), (79, None, 76, None), (77, 79, 81, None))[c]):
        if m: piano(t + i * P, m, .7)
    bombo(t, .25); bombo(t + 2 * P, .15)
for i in range(30):   # cada apoyo que llega
    q = 14 + i * 5.3 + 58
    if q < 212: campana(C(15, q), (77, 81, 84, 89, 86, 93, 84, 88)[i % 8], .05, az.uniform(-.3, .3))
lecho(45, 54.5, [350, 1400], .012, 2, 2, .4)
# 18-20 · el cuarto a oscuras: casi nada
clic(54.02, .7, -.2, .5, .75)
lecho(53.6, 62.4, [70, 320], .06, 1, .15); lecho(54, 62.4, [2500, 4800], .003, 1, .1); piano(54, 50, .42, 8, .7); piano(54 + 2 * P, 69, .3, 8, .7); piano(57 + P, 72, .3, 8, .7); piano(57 + 3 * P, 77, .28, 8, .7); arco(54, 5.4, 38, .07, ataque=2.5, suelta=1.2)
K = C(20, 37); clic(K, 1.5, .25, .45); hondo(K + .02, .22, 2); [piano(K + .02 + i * .035, m, .5, 5, .5) for i, m in enumerate((48, 55, 60, 64, 67, 72))]; [arco(K, 63 - K, m, .11, 'c' if m < 62 else 'v', .5, .5, -.5 + i * .25) for i, m in enumerate((36, 55, 60, 64, 67))]; soplo(K, 63 - K + .1, 500, 7000, .12, -.3, .3, .93)
# 21-24 · el cielo: el motivo, completo
hondo(63, .55, 4)
for i, q in enumerate(np.sort(az.uniform(3, 84, 60) ** .97)): clic(C(21, q), .16 * (1 - .4 * i / 60) + .04, az.uniform(-.9, .9), .5, az.uniform(.8, 1.5))
for c, (a, b) in enumerate(((F, 41), (Dm, 38), (Bb, 34), (Cm, 36))):
    t = (21 + c) * B; g = (1, .8, 1.2, 1.05)[c]; arco(t, B, b, .24 * g, ataque=.25); arco(t, B, b + 12, .14 * g, ataque=.4, pan=.25); piano(t, b + 12, .75); piano(t, b, .6)
    for j, m in enumerate(a[:5]): arco(t, B, m + (12 if j > 3 else 0), .105 * g, 'v' if j > 1 else 'c', .5, .9, -.7 + j * .35)
    for i in range(8): piano(t + i * P / 2, a[(0, 2, 3, 2, 4, 2, 3, 1)[i]], .46, 4)
    for i, m in enumerate(((72, 77, 79, 81), (84, None, 81, 79), (77, 79, 81, 86), (84, None, 79, 76))[c]):
        if m: piano(t + i * P, m + 12 if c == 2 else m, .86)
    for i in range(4): bombo(t + i * P, (.44 if i % 2 == 0 else .2) * (.4 if c == 1 else 1)); clic(t + i * P + P / 2, .12, .3, .1, 1.35)
hondo(69, .4, 3); soplo(72.4, 2.6, 500, 7000, .09, -.5, .5, .97)
# 25-27 · el logo: se queda encendido
hondo(75, .45, 4.5); clic(75.03, .8, .2, .5); [arco(75, 5.2, m, g, 'c' if m < 62 else 'v', .3, 3.4, p) for m, g, p in ((29 + 12, .2, 0), (53, .13, -.3), (60, .11, .3), (65, .10, -.5), (69, .09, .5), (77, .07, .1))]
piano(75, 41, .75, 9, .6); piano(75, 53, .6, 9, .6); [piano(75 + .04 * i, m, .55, 9, .6) for i, m in enumerate((60, 65, 69))]; [piano(76.5 + i * P, m, .5 - .05 * i, 7, .8) for i, m in enumerate(MOTIVO)]; piano(81, 89, .3, 6, .9); campana(81, 89, .03)

# ── Sala y mezcla ──
n = int(3.6 * SR); u = np.arange(n) / SR; ir = np.stack([filtro(az.standard_normal(n), 5200) * np.exp(-u / .62) + .5 * filtro(az.standard_normal(n), 1400) * np.exp(-u / 1.1) for _ in (0, 1)]); ir[:, :int(.018 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(1, keepdims=True))
sala = filtro(np.stack([fftconvolve(pistas['sala'][i], ir[i])[:pistas['sala'].shape[1]] for i in (0, 1)]), 170, 'high')
NIVEL = dict(piano=1.25, cuerdas=.62, ritmo=.8, efectos=.85, aire=1.)
if __name__ == '__main__':
    os.makedirs(f'{AQUI}/salida', exist_ok=True); m = sum(NIVEL[k] * pistas[k] for k in NIVEL) + .55 * sala; m = filtro(m, 28, 'high')[:, :N]; f = int(2.2 * SR); m[:, -f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 1.5
    m /= np.abs(m).max() * 1.1; sf.write(f'{AQUI}/salida/_crudo.wav', m.T, SR, subtype='FLOAT')
    # compresión suave, limitador y −14 LUFS (dos pasadas para no bombear)
    cad = 'acompressor=threshold=-20dB:ratio=1.8:attack=30:release=260:makeup=1.5'
    med = subprocess.run(['ffmpeg', '-hide_banner', '-i', f'{AQUI}/salida/_crudo.wav', '-af', cad + ',ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr; I = float(med.split('I:')[-1].split('LUFS')[0]); g = -14 - I
    for _ in range(3):
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', f'{AQUI}/salida/_crudo.wav', '-af', f'{cad},volume={g:.2f}dB,aresample=192000,alimiter=limit=0.84:attack=4:release=90:level=false,aresample=48000', '-c:a', 'pcm_s24le', f'{AQUI}/salida/sonido.wav'], check=True)
        r = subprocess.run(['ffmpeg', '-hide_banner', '-i', f'{AQUI}/salida/sonido.wav', '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr.split('Summary')[-1]; I = float(r.split('I:')[1].split('LUFS')[0])
        if abs(I + 14) < .15: break
        g += -14 - I
    os.remove(f'{AQUI}/salida/_crudo.wav'); print(' '.join(r.split()))
