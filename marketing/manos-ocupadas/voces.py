#!/usr/bin/env python3
"""Diálogos de «Las dos manos ocupadas» con Supertonic 3 (voz sintética local; pip install supertonic soundfile numpy). Ninguna voz imita a una persona real.
  python voces.py            escribe voces/<id>.wav (48 kHz, mono)
Las frases de Nexa son las de la app: Mensajes.java, CreacionesNexa.java, Recordatorios.java y rutas/nexaLurveta.js."""
import os, subprocess, numpy as np, soundfile as sf
from supertonic import TTS
AQUI = os.path.dirname(os.path.abspath(__file__)); SAL = os.path.join(AQUI, 'voces'); os.makedirs(SAL, exist_ok=True)
# id: (voz, texto, velocidad, semitonos, temblor)
FRASES = {
    'p0': ('F3', '¡Nexa, tengo las dos manos ocupadas!', .92, .3, 0),
    'n1': ('F1', 'Mamá, por WhatsApp: «¿Ya vienes?»', 1.0, 0, 0),
    'p1': ('F3', '¡Dile que ya casi llego!', .82, .3, 0),
    'n2': ('F1', 'A Mamá, por WhatsApp: «Ya casi llego». Lo envío en tres segundos.', 1.12, 0, 0),
    'n3': ('F1', 'Enviado, a Mamá.', .8, 0, 0),
    'p2': ('F3', 'Nexa, ¿cómo va mi aplicación en Lurveta?', .92, .1, 0),
    'n4': ('F1', '«Bitácora» lleva doscientas cuarenta descargas, treinta y un favoritos y dieciocho comentarios.', 1.12, 0, 0),
    'p3': ('F3', 'Hazme un modelo en tres dé, de mi nave.', .92, .1, 0),
    'n5': ('F1', 'Lo estoy haciendo. Te aviso apenas esté.', 1.08, 0, 0),
    'n6': ('F1', 'Listo, tu nave, pieza por pieza.', 1.0, 0, 0),
    'n7': ('F1', 'Tienes un recordatorio. A las nueve de la mañana, pagar la luz.', 1.0, 0, 0),
    'p4': ('F3', 'Nexa... silencio.', .85, -.8, 0),
    'p5': ('F3', '¡Ahora sí! ¡Vámonos!', 1.05, .4, 0),
    'n8': ('F1', 'Mamá, por WhatsApp: «Te guardé comida».', .92, 0, 0),
    'p6': ('F3', '¡Por eso venía tan rápido!', 1.0, .2, 0),
}
if __name__ == '__main__':
    t = TTS(auto_download=True)
    for k, (v, x, vel, st, temb) in FRASES.items():
        w, _ = t.synthesize(x, voice_style=t.get_voice_style(voice_name=v), lang='es', total_steps=16, speed=vel); w = np.asarray(w).squeeze(); sf.write('/tmp/manos.wav', w, t.sample_rate); sr = t.sample_rate; r = 2 ** (st / 12)
        f = f'asetrate={int(sr * r)},aresample=48000,atempo={1 / r ** .5:.4f}' + (',vibrato=f=5.2:d=.05,tremolo=f=4.6:d=.10' if temb else '') + ',silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,highpass=f=80,loudnorm=I=-18:TP=-2'
        s = os.path.join(SAL, k + '.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/manos.wav', '-af', f, '-ar', '48000', '-ac', '1', s], check=True); print(k, round(sf.info(s).duration, 2), x, flush=True)
