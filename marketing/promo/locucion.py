#!/usr/bin/env python3
"""Locución provisional (Piper, voz neuronal local) y subtítulos sincronizados a partir de guion.json.

  python3 locucion.py --voces /ruta/a/voces [--velocidad 1.0]

Escribe voz.wav (48 kHz, mono), subtitulos.srt y tiempos.json. Cada frase empieza en su `inicio` (fijado por las
escenas de video.html); si una frase no cabe antes de la siguiente, avisa. Si se graba una voz humana, basta con
reemplazar voz.wav (mismo inicio por frase) y volver a correr `SOLO_AUDIO=1 node render.js`.
Voces: huggingface.co/rhasspy/piper-voices (es/es_MX/claude/high).
"""
import argparse, json, os, re, subprocess, tempfile, wave, array

AQUI = os.path.dirname(os.path.abspath(__file__))
SR, DUR = 48000, 71.0

def srt_t(s):
    ms = int(round(s * 1000)); return f'{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}'

def sintetizar(modelo, texto, velocidad, tmp):
    crudo, limpio = os.path.join(tmp, 'c.wav'), os.path.join(tmp, 'l.wav')
    subprocess.run(['python3', '-m', 'piper', '-m', modelo, '-f', crudo, '--length-scale', str(velocidad), '--sentence-silence', '0.32'],
                   input=texto.encode('utf-8'), check=True, stderr=subprocess.DEVNULL)
    corte = 'silenceremove=start_periods=1:start_threshold=-48dB'   # quita el silencio de los bordes
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', crudo, '-af', f'{corte},areverse,{corte},areverse', '-ar', str(SR), '-ac', '1', '-c:a', 'pcm_s16le', limpio], check=True)
    with wave.open(limpio) as w: return array.array('h', w.readframes(w.getnframes()))

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--voces', required=True); ap.add_argument('--velocidad', type=float, default=1.0)
    a = ap.parse_args()
    g = json.load(open(os.path.join(AQUI, 'guion.json'), encoding='utf-8'))
    modelo = os.path.join(a.voces, g['voz'] + '.onnx')
    total, tiempos, srt = array.array('h', [0] * int(DUR * SR)), [], []
    with tempfile.TemporaryDirectory() as tmp:
        for k, f in enumerate(g['frases']):
            leido = re.sub(r'\s+', ' ', f['texto'].replace('|', ' ').replace('/', ' ')).strip()
            m = sintetizar(modelo, leido, a.velocidad, tmp)
            i0, dur = int(f['inicio'] * SR), len(m) / SR
            fin = f['inicio'] + dur
            sig = g['frases'][k + 1]['inicio'] if k + 1 < len(g['frases']) else DUR - 1.5
            if fin > sig - .25: print(f'AVISO: la frase {k + 1} termina en {fin:.2f} s y la siguiente empieza en {sig:.2f} s')
            total[i0:i0 + len(m)] = m
            tiempos.append({'inicio': f['inicio'], 'fin': round(fin, 3)})
            # Subtítulos: cada tramo «|» dura en proporción a sus letras
            tramos = [t.strip() for t in f['texto'].split('|')]
            pesos = [len(t.replace('/', '')) for t in tramos]; t = f['inicio']
            for j, (tr, p) in enumerate(zip(tramos, pesos)):
                d = dur * p / sum(pesos)
                srt.append((t, t + d + (.3 if j == len(tramos) - 1 else 0), '\n'.join(x.strip() for x in tr.split('/')))); t += d
            print(f'{k + 1}. {f["inicio"]:5.2f} → {fin:5.2f} s  {leido}')
    with wave.open(os.path.join(AQUI, 'voz.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(total.tobytes())
    with open(os.path.join(AQUI, 'subtitulos.srt'), 'w', encoding='utf-8') as s:
        for n, (a0, b0, tx) in enumerate(srt, 1):
            s.write(f'{n}\n{srt_t(a0)} --> {srt_t(b0)}\n{tx}\n\n')
    json.dump(tiempos, open(os.path.join(AQUI, 'tiempos.json'), 'w'), indent=1)

if __name__ == '__main__':
    main()
