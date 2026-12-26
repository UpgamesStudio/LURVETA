#!/usr/bin/env python3
"""Diálogos del corto con Supertonic 3 (voz sintética local; pip install supertonic soundfile numpy). Ninguna voz imita a una persona real.
  python voces.py            escribe voces/<id>.wav (48 kHz, mono)
Las frases de Nexa son las de la app: Mensajes.java, ManosNexa.java y Billetes.java."""
import os, subprocess, numpy as np, soundfile as sf
from supertonic import TTS
AQUI = os.path.dirname(os.path.abspath(__file__)); SAL = os.path.join(AQUI, 'voces'); os.makedirs(SAL, exist_ok=True)
# id: (voz, texto, velocidad, semitonos, temblor)
FRASES = {
    'e1': ('F5', '¡Ay, no! Estas letras cada día son más chiquitas.', .90, -.6, 1),
    'e2': ('F5', 'Nexa, léeme los mensajes.', .80, -.6, 1),
    'n1': ('F1', 'Lucía, por WhatsApp: «Abuela, ¿vienes a mi cumpleaños?»', 1.0, 0, 0),
    'e3': ('F5', '¡Claro que sí! Dile que ya voy.', .80, -.2, 1),
    'n2': ('F1', 'Enviado a Lucía.', .85, 0, 0),
    'e4': ('F5', 'Nexa, ¿de cuánto es este billete?', .78, -.6, 1),
    'n3': ('F1', 'Cincuenta mil pesos.', .85, 0, 0),
    't1': ('M2', '¡Que lo disfruten!', .75, -1, 0),
    'l1': ('F4', '¡Abuela!', .72, 4.2, 0),
    'l2': ('F4', '¡Viniste!', .72, 4.2, 0),
    'e5': ('F5', '¿Y cómo me lo iba a perder?', .72, -.4, 1),
}
if __name__ == '__main__':
    t = TTS(auto_download=True)
    for k, (v, x, vel, st, temb) in FRASES.items():
        w, _ = t.synthesize(x, voice_style=t.get_voice_style(voice_name=v), lang='es', total_steps=16, speed=vel); w = np.asarray(w).squeeze(); sf.write('/tmp/ya-voy.wav', w, t.sample_rate); sr = t.sample_rate; r = 2 ** (st / 12)
        f = f'asetrate={int(sr * r)},aresample=48000,atempo={1 / r ** .5:.4f}' + (',vibrato=f=5.2:d=.05,tremolo=f=4.6:d=.10' if temb else '') + ',silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,highpass=f=80,loudnorm=I=-18:TP=-2'
        s = os.path.join(SAL, k + '.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/ya-voy.wav', '-af', f, '-ar', '48000', '-ac', '1', s], check=True); print(k, round(sf.info(s).duration, 2), x, flush=True)
