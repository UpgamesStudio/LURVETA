#!/usr/bin/env python3
"""Montaje de «La ventana»: une los planos, enciende la tipografía, da el acabado y codifica.

  python3 montaje.py                     salida/la-ventana-4k.mp4 (3840×2160) y la versión para publicar en 1080p
  python3 montaje.py --alto              salida/la-ventana-vertical.mp4 (1080×1920)
  python3 montaje.py --cuadro 2.5,8      solo esos segundos, en previas/
  --animatic                             usa los bocetos de previas/ en vez de cuadros/
"""
import os, subprocess, sys
from multiprocessing import Pool
import cv2, numpy as np
AQUI = os.path.dirname(os.path.abspath(__file__)); ALTO = '--alto' in sys.argv; BOC = '--animatic' in sys.argv; cv2.setNumThreads(1)
W, H = (1080, 1920) if ALTO else (3840, 2160); K = W / (1080 if ALTO else 3840); FPS = 24; COMPAS = 72; TOTAL = 28 * COMPAS
PLANOS = [('fachada', 0, 144), ('mesa', 2, 144), ('boceto', 4, 72), ('carpeta', 5, 72), ('ciudad', 6, 144), ('llegada', 8, 144), ('cuartos', 10, 360), ('patio', 15, 216), ('tuyo', 18, 144), ('interruptor', 20, 72), ('cielo', 21, 504)]   # el último se queda quieto al llegar
FUNDE = {'mesa': 12, 'llegada': 14}   # cuadros de fundido al entrar; el resto entra por corte, sobre el compás
C = lambda compas, cuadro: compas * COMPAS + cuadro - 1
# texto, entra, sale, (x, y) del borde izquierdo o del centro (c) en 4K, (centro x, y) en vertical
TEXTOS = [
    ('hora', C(0, 37), C(1, 2), (2150, 1690), (540, 1480)), ('duermen', C(1, 8), C(1, 66), (1950, 1560), (540, 1420)), ('tuno', C(1, 37), C(1, 66), (1950, 1800), (540, 1560)),
    ('idea', C(2, 55), C(3, 66), (170, 1590), (540, 1560)), ('carpeta', C(5, 19), C(5, 68), (190, 1650), (540, 1480)),
    ('mil', C(6, 19), C(7, 1), ('c', 210), (540, 330)), ('ninguno', C(7, 10), C(7, 66), ('c', 210), (540, 330)),
    ('ysi', C(8, 10), C(8, 70), ('c', 1660), (540, 1400)), ('esto', C(9, 10), C(9, 68), ('c', 1850), (540, 1470)),
    ('apoya', C(15, 19), C(16, 10), ('c', 1800), (540, 1480)), ('noventa', C(16, 19), C(17, 12), ('c', 1740), (540, 1430)), ('nota', C(16, 28), C(17, 12), ('c', 1985), (540, 1740)), ('tuyo', C(17, 19), C(17, 70), ('c', 1800), (540, 1480)),
    ('empieza', C(18, 19), C(19, 64), ('c', 170), (540, 300)), ('esperan', C(19, 10), C(19, 64), ('c', 400), (540, 580)),
    ('enciende', C(20, 39), C(20, 72) + 1, (420, 720), (540, 330)),
    ('crea', C(21, 64), C(21, 112), ('c', 930), (540, 865)), ('vive', C(23, 14), C(23, 50), (2640, 930), (540, 1560)),
    ('logo', C(25, 1), TOTAL + 9, None, None), ('url', C(25, 37), TOTAL + 9, ('c', 1420), (540, 1200)), ('gratis', C(26, 1), TOTAL + 9, ('c', 1690), (540, 1470))]
OSCURECE = {'apoya', 'noventa', 'nota', 'tuyo', 'idea', 'duermen', 'tuno', 'hora'}
_t, _m = {}, {}
def suave(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)
def texto(n):
    if n not in _t:
        a = cv2.imread(f"{AQUI}/textos/{'v' if ALTO else 'h'}/{n}.png", cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
        if n == 'logo': a[:, :int(a.shape[1] * 100 / 409.4)] = 0   # el símbolo ya está: es el edificio
        m = int(60 * K) * 2; a = cv2.copyMakeBorder(a, m, m, m, m, cv2.BORDER_CONSTANT); rgb, al = a[..., :3] * a[..., 3:], a[..., 3]; s = 26 * K * (2 if ALTO else 1); _t[n] = (rgb, al, cv2.GaussianBlur(rgb, (0, 0), s), cv2.GaussianBlur(al, (0, 0), s * 2.2), m)
    return _t[n]
def lee(plano, q):
    if BOC: q = (q - 1) // 12 * 12 + 1; ruta = f'{AQUI}/previas/{plano}-{q:04d}.png'
    else: ruta = f"{AQUI}/cuadros{'-alto' if ALTO else ''}/{plano}/{q:04d}.png"
    a = cv2.imread(ruta)
    if a is None: raise FileNotFoundError(ruta)
    return cv2.resize(a, (W, H), interpolation=cv2.INTER_LANCZOS4).astype(np.float32) / 255
ULTIMO = {'cielo': 288}
def plano(f):
    for i in range(len(PLANOS) - 1, -1, -1):
        n, c, d = PLANOS[i]
        if f >= c * COMPAS: break
    q = f - c * COMPAS + 1; a = lee(n, min(q, ULTIMO.get(n, d))); k = FUNDE.get(n, 0)
    if q <= k: p = PLANOS[i - 1]; m = suave(q / (k + 1)); b = lee(p[0], p[2]); a = 1 - (1 - b * (1 - m)) * (1 - a * m) if n == 'mesa' else b * (1 - m) + a * m
    return a
def encendido(f, e, s):
    """Una frase se enciende como una lámpara: salta, baja un instante y se queda; al salir, se enfría."""
    d = f - e; on = 0 if d < 0 else (.8, .3, .9)[d] if d < 3 else 1; return on * (1 - suave((f - s + 7) / 7)), max(0, 1 - d / 22) if d >= 0 else 0
def pon(img, n, f, e, s, ph, pv):
    v, calor = encendido(f, e, s)
    if v <= 0: return
    rgb, al, halo, som, m = texto(n); h, w = al.shape
    if n == 'logo':
        an = W * (.8 if ALTO else .66); u = an / 409.4; x = (W - an) / 2; y = H / 2 - 77.5 * u / 2 - (14 if ALTO else 9) * u
    elif ALTO: x = pv[0] * K - (w - 2 * m) / 2; y = pv[1] * K
    else: x = (W - (w - 2 * m)) / 2 if ph[0] == 'c' else ph[0]; y = ph[1]
    x, y = int(round(x)) - m, int(round(y)) - m; x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h); r = np.s_[y0 - y:y1 - y, x0 - x:x1 - x]; z = img[y0:y1, x0:x1]
    oscuro = n == 'enciende'
    if not oscuro: z *= 1 - som[r][..., None] * v * (.85 if n in OSCURECE else .4)
    z[:] = z * (1 - al[r][..., None] * v) + rgb[r] * v
    if not oscuro: z[:] = 1 - (1 - z) * (1 - np.clip(halo[r] * v * (.16 + .75 * calor), 0, 1))
def cuadro(f):
    a = plano(f); pq = cv2.resize(a, (W // 8, H // 8), interpolation=cv2.INTER_AREA); br = np.clip(pq - .62, 0, 1) * np.array([.62, .84, 1.12], np.float32)   # resplandor cálido de lo que brilla
    gl = cv2.GaussianBlur(br, (0, 0), 5 * W / 3840 * 2) * .55 + cv2.GaussianBlur(br, (0, 0), 22 * W / 3840 * 2) * .6; a = 1 - (1 - a) * (1 - np.clip(cv2.resize(gl, (W, H), interpolation=cv2.INTER_LINEAR), 0, 1))
    if 'vi' not in _m:
        y, x = np.mgrid[-1:1:H * 1j, -1:1:W * 1j].astype(np.float32); _m['vi'] = (1 - .26 * np.clip((x * x + y * y) / 2, 0, 1) ** 1.3)[..., None]
        rg = np.random.default_rng(3); g = [cv2.GaussianBlur(rg.standard_normal((H + 64, W + 64), np.float32), (0, 0), 1.1 if not ALTO else .7) for _ in range(3)]; _m['gr'] = [x / x.std() for x in g]
    if C(15, 1) <= f < C(18, 1): y = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]; u, v = (.58, .72) if ALTO else (.70, .80); a *= 1 - .86 * np.clip((y - u) / (v - u), 0, 1) * suave((f - C(15, 8)) / 14)   # el agua se oscurece para que se lea
    a *= _m['vi']; a = a * (1 - .035) + .035 * a.mean(2, keepdims=True)
    for n, e, s, ph, pv in TEXTOS:
        if e <= f < s: pon(a, n, f, e, s, ph, pv)
    g = _m['gr'][f % 3]; dx, dy = (f * 37) % 64, (f * 23) % 64; lu = a.mean(2, keepdims=True); a += g[dy:dy + H, dx:dx + W, None] * (.0075 + .02 * np.sqrt(np.clip(lu, 0, 1)) * (1 - lu))   # grano: une el 3D ampliado con las letras nítidas
    a *= suave((f + 1) / 8) * (1 - suave((f - TOTAL + 20) / 19)); return (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
def crudo(f): return cuadro(f).tobytes()
if __name__ == '__main__':
    if '--cuadro' in sys.argv:
        os.makedirs(f'{AQUI}/previas', exist_ok=True)
        for t in sys.argv[sys.argv.index('--cuadro') + 1].split(','): cv2.imwrite(f'{AQUI}/previas/m-{float(t):06.2f}.jpg', cuadro(int(float(t) * 24)), [cv2.IMWRITE_JPEG_QUALITY, 92])
        sys.exit()
    sal = f"{AQUI}/salida/" + ('la-ventana-vertical' if ALTO else 'la-ventana-4k') + ('-animatic' if BOC else '') + '.mp4'; az = ['-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p']; col = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-movflags', '+faststart']
    cal = ['-crf', '18', '-maxrate', '14M', '-bufsize', '28M'] if ALTO else ['-crf', '18', '-maxrate', '45M', '-bufsize', '90M']
    p = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-i', f'{AQUI}/salida/sonido.wav', *az, '-c:v', 'libx264', '-preset', 'medium', *cal, '-x264-params', 'aq-mode=3', *col, '-c:a', 'aac', '-b:a', '320k', '-shortest', sal], stdin=subprocess.PIPE)
    with Pool(4) as pool:
        for i, x in enumerate(pool.imap(crudo, range(TOTAL), 4)):
            p.stdin.write(x)
            if i % 100 == 0: print(i, flush=True)
    p.stdin.close(); assert p.wait() == 0
    if not ALTO and not BOC: subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', sal, '-vf', 'scale=1920:1080:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-maxrate', '9M', '-bufsize', '18M', '-x264-params', 'aq-mode=3', *col, '-c:a', 'aac', '-b:a', '256k', f'{AQUI}/salida/la-ventana-1080p.mp4'], check=True)
