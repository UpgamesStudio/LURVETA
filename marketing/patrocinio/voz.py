#!/usr/bin/env python3
"""Locución del video 2 con la marca Lurveta (la grabación original decía «UpGames»).

Sintetiza cada frase con Piper y la coloca en el mismo instante y con la misma duración
que tenía en la locución original, para que las escenas y los subtítulos sigan en sincronía.

  pip install piper-tts
  # voz: huggingface.co/rhasspy/piper-voices → es/es_MX/ald/medium (.onnx y .onnx.json)
  python3 voz.py ruta/es_MX-ald-medium.onnx      → voz_lurveta_2.mp3
"""
import os, subprocess, sys, tempfile, wave
import numpy as np

# [inicio, fin] de cada frase en la locución original (Whisper) y su texto
FRASES = [
    (0.30, 2.56, '¡Atención, creadores y desarrolladores indie!'),
    (2.92, 8.84, '¿Llevas meses trabajando en tu proyecto, pero no sabes dónde publicarlo, o cómo conseguir visualizaciones reales?'),
    (9.10, 9.90, 'Escucha esto.'),
    (10.34, 13.30, 'En Lurveta estamos patrocinando el talento independiente.'),
    (13.64, 15.76, 'Queremos elevar tu nivel de profesionalismo.'),
    (16.08, 17.54, 'Olvídate de los links perdidos.'),
    (17.88, 20.80, 'Te damos un espacio premium para que presentes tus proyectos,'),
    (21.06, 25.16, 'alcances visibilidad masiva y construyas una comunidad de fans que te apoye.'),
    (25.48, 29.50, 'Si quieres que el mundo por fin descubra lo que has creado, esta es tu oportunidad.'),
    (30.02, 30.60, '¿Qué esperas?'),
    (30.82, 34.70, 'Publica tu trabajo totalmente gratis entrando a Lurveta punto com,'),
    (34.90, 40.10, 'o comunícate con nosotros por nuestras redes para hacerte una promoción oficial sin costo alguno.'),
    (40.18, 42.20, '¡El ecosistema Lurveta te está esperando!'),
]
DUR = 42.71
AQUI = os.path.dirname(os.path.abspath(__file__))


def decir(modelo, texto, escala):
    """Devuelve (muestras sin silencios en los extremos, frecuencia de muestreo)."""
    with tempfile.NamedTemporaryFile(suffix='.wav') as f:
        subprocess.run([sys.executable, '-m', 'piper', '-m', modelo, '-f', f.name, '--length-scale', f'{escala:.3f}'],
                       input=texto.encode(), check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        with wave.open(f.name) as w:
            sr = w.getframerate()
            x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
    voz = np.flatnonzero(np.abs(x) > .02)
    return x[max(voz[0] - 200, 0):voz[-1] + 2000], sr


def main():
    modelo = sys.argv[1]
    pista = sr = None
    for ini, fin, texto in FRASES:
        # se repite corrigiendo el ritmo hasta durar lo mismo que la frase original (dentro de lo natural)
        escala = 1.0
        for _ in range(3):
            x, sr = decir(modelo, texto, escala)
            escala = min(max(escala * (fin - ini) / (len(x) / sr), .72), 1.25)
        x, sr = decir(modelo, texto, escala)
        if pista is None:
            pista = np.zeros(int(DUR * sr), np.float32)
        a = int(ini * sr)
        x = x[:len(pista) - a]
        pista[a:a + len(x)] += x
        print(f'{ini:6.2f}  original {fin - ini:.2f} s · nueva {len(x) / sr:.2f} s · ritmo ×{escala:.2f}  {texto}')
    pista *= .8 / np.abs(pista).max()
    wav = os.path.join(AQUI, 'voz_lurveta_2.wav')
    with wave.open(wav, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((pista * 32767).astype(np.int16).tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '128k', wav[:-4] + '.mp3'], check=True)
    os.remove(wav)


if __name__ == '__main__':
    main()
