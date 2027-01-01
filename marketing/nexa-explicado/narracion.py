#!/usr/bin/env python3
"""Locución de «Cómo funciona Nexa», con Qwen3-TTS (abierto, Apache 2.0, corre en CPU).

  python3 narracion.py tomas [id…]   genera TOMAS versiones de cada frase en narracion/tomas/
  python3 narracion.py elige         oye las tomas con Whisper, se queda con la más fiel y escribe narracion.flac y tiempos.json

Las dos voces son inventadas (no imitan a nadie): se diseñaron con una descripción y quedaron en voces/*.flac. Cada frase se
genera a partir de esa muestra, para que la voz sea la misma en todo el video. Necesita: pip install qwen-tts librosa
"""
import difflib, json, os, re, subprocess, sys, unicodedata
import numpy as np, soundfile as sf

AQUI = os.path.dirname(os.path.abspath(__file__)); SR = 48000; TOMAS = 4
SALIDA = os.path.join(AQUI, 'narracion'); CRUDAS = os.path.join(SALIDA, 'tomas')
MUESTRA = {
    'n': ('nexa.flac', 'Soy Nexa, la asistente de voz de Lurveta. Me hablas como le hablarías a una persona, y yo lo hago en tu celular. Te voy a mostrar cómo funciono por dentro.'),
    'u': ('persona.flac', 'Nexa, escríbele a Camila por WhatsApp, que ya voy para allá. Gracias.'),
}
guion = json.load(open(os.path.join(AQUI, 'guion.json'), encoding='utf-8'))

def tomas(solo):
    import torch
    from qwen_tts import Qwen3TTSModel
    m = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-Base', device_map='cpu', dtype=torch.bfloat16)
    voz = {k: m.create_voice_clone_prompt(ref_audio=os.path.join(AQUI, 'voces', f), ref_text=t) for k, (f, t) in MUESTRA.items()}
    os.makedirs(CRUDAS, exist_ok=True)
    for s in range(TOMAS):
        for f in guion['frases']:
            if solo and f['id'] not in solo: continue
            torch.manual_seed(100 * s + len(f['texto']))
            w, sr = m.generate_voice_clone(text=f.get('dicho', f['texto']).replace('«', '').replace('»', ''), language='Spanish', voice_clone_prompt=voz[f['voz']])
            sf.write(os.path.join(CRUDAS, f"{f['id']}-{s}.wav"), w[0], sr); print(f['id'], s, round(len(w[0]) / sr, 2), flush=True)

def plano(t): return re.sub(r'[^a-zñ ]', '', ''.join(c for c in unicodedata.normalize('NFD', t.lower()) if unicodedata.category(c) != 'Mn')).split()

def oir(ruta):
    """Whisper: lo que se entiende y cuándo suena cada palabra."""
    r = subprocess.run(['curl', '-s', '--retry', '8', '--retry-delay', '8', '--retry-all-errors', 'https://api.groq.com/openai/v1/audio/transcriptions', '-H', f"Authorization: Bearer {os.environ.get('GROQ_API_KEY', 'gsk_x')}", '-F', f'file=@{ruta}',
        '-F', 'model=whisper-large-v3', '-F', 'language=es', '-F', 'response_format=verbose_json', '-F', 'timestamp_granularities[]=word', '-F', 'timestamp_granularities[]=segment', '--form-string', 'prompt=Nexa, la asistente de voz de Lurveta.'], capture_output=True, text=True, check=True).stdout
    return json.loads(r.strip().splitlines()[-1])   # si hubo reintento por límite, antes vienen los errores

def recortar(y, sr, margen=.05):
    e = np.sqrt(np.convolve(y ** 2, np.ones(480) / 480, 'same')); i = np.flatnonzero(e > .012 * e.max() + 1e-4)
    return y[max(0, i[0] - int(margen * sr)):i[-1] + int(2.4 * margen * sr)]

def elige():
    import librosa
    total, t, frases = [np.zeros(int(guion['inicio'] * SR))], guion['inicio'], []
    for f in guion['frases']:
        mejores = []
        for s in range(TOMAS):
            ruta = os.path.join(CRUDAS, f"{f['id']}-{s}.wav")
            if not os.path.exists(ruta) or (f.get('toma') is not None and f['toma'] != s): continue
            y, sr = librosa.load(ruta, sr=SR); y = recortar(y, SR); limpia = os.path.join(CRUDAS, f"{f['id']}-{s}.limpia.wav"); sf.write(limpia, y, SR)
            o = oir(limpia); fiel = difflib.SequenceMatcher(None, plano(f['texto']), plano(o['text'])).ratio(); seg = np.mean([x['avg_logprob'] for x in o['segments']] or [-9])
            mejores.append((fiel + .25 * seg, s, y, o, fiel))
        _, s, y, o, fiel = max(mejores, key=lambda x: x[0])
        y = y * (.1 / np.sqrt(np.mean(y[np.abs(y) > .01] ** 2)))          # todas las frases al mismo nivel
        n = int(.008 * SR); y[:n] *= np.linspace(0, 1, n); y[-4 * n:] *= np.linspace(1, 0, 4 * n)
        dur = len(y) / SR
        print(f"{f['id']:9} toma {s} {dur:5.2f}s fiel {fiel:.2f} {'' if fiel == 1 else '← ' + o['text']}")
        frases.append({'id': f['id'], 'voz': f['voz'], 'texto': f['texto'], 'inicio': round(t, 3), 'fin': round(t + dur, 3), 'palabras': [[w['word'].strip(), round(t + w['start'], 3), round(t + w['end'], 3)] for w in o['words']]})
        total += [y, np.zeros(int(f['pausa'] * SR))]; t += dur + f['pausa']
    total.append(np.zeros(int(guion['cola'] * SR))); t += guion['cola']; x = np.concatenate(total).astype('float32')
    sf.write(os.path.join(AQUI, 'narracion.flac'), x, SR)
    # Volumen de la voz 60 veces por segundo (0 a 1): mueve las marcas del aro
    paso = SR // 60; v = np.array([np.sqrt(np.mean(x[i:i + paso * 2] ** 2)) for i in range(0, len(x), paso)]); v = np.minimum(1, v / np.percentile(v[v > .005], 95))
    json.dump({'duracion': round(t, 3), 'frases': frases, 'nivel': [round(float(q), 2) for q in v]}, open(os.path.join(AQUI, 'tiempos.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'{t:.1f} s')

if __name__ == '__main__':
    {'tomas': lambda: tomas(sys.argv[2:]), 'elige': elige}[sys.argv[1]]()
