#!/usr/bin/env python3
"""Música original, efectos y mezcla de «Cómo funciona Nexa». Todo sintetizado aquí: sin muestras ni licencias.
Lee narracion.flac, tiempos.json y sfx.json (lo que pide cada escena). Escribe sonido.wav (48 kHz, −14 LUFS) y subtitulos.srt.

Re mayor, 76 pulsos por minuto: piano de fieltro, colchón de cuerdas y un pulso grave que entra cuando Nexa trabaja.
La música se aparta sola cuando alguien habla.
"""
import json, os, subprocess
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

AQUI = os.path.dirname(os.path.abspath(__file__)); SR = 48000; en = lambda f: os.path.join(AQUI, f)
T = json.load(open(en('tiempos.json'))); X = json.load(open(en('sfx.json'))); C = X['cortes']; DUR = T['duracion']; N = int(DUR * SR)
az = np.random.default_rng(11); hz = lambda m: 440 * 2 ** ((m - 69) / 12)
filtro = lambda x, f, tipo='low', o=2: sosfilt(butter(o, f, tipo, fs=SR, output='sos'), x, axis=-1)
piano, colchon, grave, efectos, sala = (np.zeros((2, N + SR * 8), 'float32') for _ in range(5))

def pon(pista, t, x, g=1., pan=0., envio=0.):
    i = int(t * SR)
    if i < 0 or i >= N: return
    y = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)]) * g; n = min(y.shape[1], pista.shape[1] - i)
    pista[:, i:i + n] += y[:, :n]
    if envio: sala[:, i:i + n] += y[:, :n] * envio

def tecla(m, g=1., dur=5.):
    """Piano de fieltro: parciales un poco desafinados que se apagan antes cuanto más agudos, y el roce del martillo."""
    t = np.arange(int(dur * SR)) / SR; f = hz(m); y = np.zeros_like(t)
    for k in range(1, 9):
        fk = f * k * np.sqrt(1 + .0004 * k * k)
        if fk > 9000: break
        a = k ** -1.75 * np.exp(-.18 * (k - 1) * (1.2 - .5 * g)); tau = 2.6 / (1 + .42 * (k - 1)) * (60 / m) ** 1.3
        y += a * np.exp(-t / tau) * (np.sin(2 * np.pi * fk * .9996 * t) + .8 * np.sin(2 * np.pi * fk * 1.0005 * t + .7))
    y *= 1 - np.exp(-t / .006); y[:int(.05 * SR)] += filtro(az.standard_normal(int(.05 * SR)), 700) * np.exp(-t[:int(.05 * SR)] / .012) * .35
    return y * g * np.minimum(1, (dur - t) / .5) * .3

def cuerdas(t0, t1, notas, g):
    d = t1 - t0 + 3.2; t = np.arange(int(d * SR)) / SR; env = np.minimum(1, t / 2.2) ** 1.5 * np.minimum(1, np.maximum(0, (d - t) / 3.2)) ** 1.5
    for j, m in enumerate(notas):
        for lado in (-1, 1):
            f = hz(m) * (1 + lado * .0016 + .0006 * np.sin(2 * np.pi * (.17 + .03 * j) * t + j)); fase = 2 * np.pi * np.cumsum(f) / SR + az.random() * 6
            y = sum(np.sin(k * fase) / k ** 1.9 for k in range(1, 7)); pon(colchon, t0, filtro(y * env, 1500), g * .05, lado * .7, .5)

# ── Forma: cada acorde dura dos compases de cuatro pulsos ──
P = 60 / 76; COMPAS = 4 * P
RUEDA = [([50, 57, 61, 64, 66], 38), ([47, 54, 57, 62, 66], 35), ([43, 54, 59, 62, 66], 31), ([45, 55, 59, 62, 64], 33)]   # Re maj9 · Si m7 · Sol maj7 · La 6/9 sus
ARP = [0, 2, 4, 3, 1, 3, 4, 2]; MELO = [[78, None, 76, 73], [74, None, None, 73], [71, None, 74, 78], [76, None, None, None]]
t, k = C['nace'] + .7, 0; cae = C['cierre'] - .1
while t < DUR - 2:
    notas, bajo = RUEDA[k % 4]; fin = t + COMPAS
    if t < cae <= fin: fin = cae
    obra = C['paso1'] < t + 1 < C['nunca'] - 1; quieto = C['nunca'] - 1 <= t + 1 < C['gratis']; final = t >= cae - .01
    if final: notas, bajo = [50, 57, 62, 66, 69, 76], 38; fin = DUR - 3
    cuerdas(t, fin, notas, 1.25 if final else .75 if quieto else 1.); pon(grave, t, tecla(bajo, .8, 6), .9, 0, .2)
    if final:
        for i, m in enumerate([62, 66, 69, 74, 78, 81, 86]): pon(piano, t + i * .11, tecla(m, .75, 7), .9, -.4 + i * .13, .6)
        break
    paso = P if quieto else P / 2
    for i in range(int(round((fin - t) / paso))):
        if quieto and i % 2: continue
        m = notas[ARP[i % 8] % len(notas)] + 12; pon(piano, t + i * paso + az.normal(0, .006), tecla(m, (.62 if i % 4 == 0 else .42) + az.normal(0, .03), 3.5), .62, -.35 + .1 * (i % 8), .45)
    if not quieto and k % 2 == 0 and k:
        for i, m in enumerate(MELO[(k // 2) % 4]):
            if m and t + i * P < fin: pon(piano, t + i * P + .01, tecla(m, .55, 5), .6, .3, .8)
    if obra:   # el pulso: un latido grave y un roce de aire, muy por debajo de la voz
        for i in range(int(round((fin - t) / P))):
            q = np.arange(int(.4 * SR)) / SR; pon(grave, t + i * P, np.sin(2 * np.pi * np.cumsum(46 + 44 * np.exp(-q * 32)) / SR) * np.exp(-q / .13), .34 if i % 2 == 0 else .2)
            r = np.arange(int(.09 * SR)) / SR; pon(efectos, t + (i + .5) * P, filtro(az.standard_normal(len(r)), 6500, 'high') * np.exp(-r / .02), .022, .25, .3)
    t = fin; k += 1

# ── Efectos ──
seg = lambda d: np.arange(int(d * SR)) / SR
def campana(t0, m, g, pan=0., d=2.2, envio=.7): q = seg(d); f = hz(m); pon(efectos, t0, (np.sin(2 * np.pi * f * q + 1.1 * np.exp(-q / .12) * np.sin(2 * np.pi * 2 * f * q)) + .3 * np.sin(2 * np.pi * 2.003 * f * q) * np.exp(-q / .2)) * np.exp(-q / (d / 4.5)) * (1 - np.exp(-q / .003)), g * .15, pan, envio)
def aire(t0, d, f0, f1, g, pico=.5):
    n = int(d * SR); u = np.arange(n) / n; r = az.standard_normal(n); y = np.zeros(n); b = 512
    for c, (lo, hi) in enumerate([(f0, f0 * 2), ((f0 + f1) / 2, f0 + f1), (f1, f1 * 1.8)]): y += filtro(r, [lo, min(hi, 20000)], 'band') * np.exp(-((u - [.2, .5, .8][c]) / .28) ** 2)
    e = np.where(u < pico, u / pico, (1 - u) / (1 - pico)) ** 1.8; pon(efectos, t0, y * e, g * .2, -.3, .4); pon(efectos, t0 + .012, y * e, g * .2, .3, .4)
EF = {
    'nace': lambda t, g, p: [campana(t, 74, g * .8), campana(t + .05, 81, g * .5, .2, 3), pon(efectos, t, (lambda q: np.sin(2 * np.pi * np.cumsum(52 + 30 * np.exp(-q * 9)) / SR) * np.exp(-q / .5) * (1 - np.exp(-q / .01)))(seg(2)), g * .4, 0, .3)],
    'traza': lambda t, g, p: aire(t, 1.3, 500, 2600, g * .5, .7), 'soplo': lambda t, g, p: aire(t - .2, 1.1, 300, 1500, g * .7, .45),
    'toque': lambda t, g, p: [campana(t, 86, g * .5, .3, .5, .3), pon(efectos, t, np.sin(2 * np.pi * 150 * seg(.08)) * np.exp(-seg(.08) / .02), g * .25)],
    'abre': lambda t, g, p: [campana(t, 78, g * .5, .2, 1.4), campana(t + .09, 85, g * .5, .35, 1.8)], 'hondo': lambda t, g, p: [aire(t - .5, 1.5, 120, 700, g * .9, .65), pon(efectos, t + .3, (lambda q: np.sin(2 * np.pi * np.cumsum(38 + 26 * np.exp(-q * 5)) / SR) * np.exp(-q / .7) * (1 - np.exp(-q / .02)))(seg(2.6)), g * .5, 0, .25)],
    'pieza': lambda t, g, p: campana(t, [78, 81, 85, 86][p], g * .55, -.3 + .2 * p, 1.5), 'tic': lambda t, g, p: [campana(t, 90 + 2 * p, g * .28, .2, .35, .25), pon(efectos, t, filtro(az.standard_normal(800), 2500, 'high') * np.exp(-np.arange(800) / 120), g * .05)],
    'listo': lambda t, g, p: [campana(t, 81, g * .6, -.15, 1.6), campana(t + .11, 86, g * .75, .15, 2.8)], 'golpe': lambda t, g, p: [pon(efectos, t, (lambda q: np.sin(2 * np.pi * np.cumsum(55 + 50 * np.exp(-q * 26)) / SR) * np.exp(-q / .22))(seg(1)), g * .55, 0, .35), campana(t, 62, g * .3, 0, 1.6)],
    'brilla': lambda t, g, p: [campana(t + i * .06, m, g * .3, -.4 + .2 * i, 2.6, 1) for i, m in enumerate([74, 78, 81, 86, 90])],
}
for c in X['sfx']: EF[c['tipo']](c['t'], c['g'], int(c['p']))

# ── Mezcla ──
q = seg(3.2); ir = np.stack([filtro(az.standard_normal(len(q)), 5200) * np.exp(-q / .62) * np.minimum(1, q / .018) for _ in range(2)]); ir /= np.sqrt((ir ** 2).sum(1, keepdims=True))
def reverb(x): return filtro(np.stack([fftconvolve(x[c], ir[c])[:x.shape[1]] for c in (0, 1)]), 180, 'high')
voz = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', en('narracion.flac'), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], check=True, capture_output=True).stdout, 'float32'); voz = np.pad(voz, (0, max(0, N + 8 * SR - len(voz))))[:N + 8 * SR]
voz = filtro(voz, 75, 'high'); voz += .22 * filtro(voz, [3000, 9000], 'band', 1) - .12 * filtro(voz, [220, 420], 'band', 1)      # quita retumbo y caja, y aclara
env = np.sqrt(np.maximum(0, filtro(voz ** 2, 12, o=1))); red = np.minimum(1, .075 / np.maximum(env, 1e-4)) ** .45; voz *= red * 1.25                     # compresión suave
habla = np.zeros(N + 8 * SR, 'float32')
for f in T['frases']: habla[int((f['inicio'] - .25) * SR):int((f['fin'] + .3) * SR)] = 1
habla = np.clip(filtro(habla, 1.3, o=1), 0, 1)                                                                                                            # se aparta y vuelve sin que se note
sitio = np.zeros((2, N + 8 * SR), 'float32'); sitio += voz * .05
musica = filtro(piano, 5500) * 1.0 + filtro(colchon, 140, 'high') * 1.15 + grave * .8
mez = musica * (1 - .64 * habla) * .52 + efectos * (1 - .45 * habla) * .7 + reverb(sala) * .42 * (1 - .4 * habla) + reverb(sitio) * .5 + np.stack([voz, voz]) * 1.35
mez = mez[:, :N]; u = np.arange(N) / SR; mez *= np.minimum(1, u / .4) * np.clip((DUR - .05 - u) / 2.2, 0, 1) ** 1.3
mez = np.tanh(mez / max(1e-6, np.abs(mez).max()) * 1.15); wavfile.write(en('sonido.crudo.wav'), SR, (mez.T * .9).astype('float32'))
def ff(*a): return subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-y', *a], check=True, capture_output=True, text=True).stderr
# −14 LUFS en dos pasadas: una sola ganancia para todo, sin que el nivel suba y baje
m = json.loads('{' + ff('-i', en('sonido.crudo.wav'), '-af', 'loudnorm=I=-14:TP=-1.5:LRA=12:print_format=json', '-f', 'null', '-').rsplit('{', 1)[1])
ff('-i', en('sonido.crudo.wav'), '-af', f"volume={-14 - float(m['input_i']):.2f}dB,aresample=192000,alimiter=limit=0.8:level=false:attack=3:release=80,aresample={SR}", '-c:a', 'pcm_s24le', en('sonido.wav')); os.remove(en('sonido.crudo.wav'))

hora = lambda s: f'{int(s // 3600):02}:{int(s // 60 % 60):02}:{int(s % 60):02},{int(s * 1000 % 1000):03}'
with open(en('subtitulos.srt'), 'w', encoding='utf-8') as f:
    for i, x in enumerate(T['frases']): f.write(f"{i + 1}\n{hora(x['inicio'])} --> {hora(max(x['fin'] + .25, x['inicio'] + 1))}\n{'— ' if x['voz'] == 'u' else ''}{x['texto']}\n\n")
print(f"Sonido: {DUR:.1f} s, entrada a {m['input_i']} LUFS")
