#!/usr/bin/env python3
"""
Mide si el oído propio (Vosk con el modelo español pequeño) reconoce «nexa» y cuántas veces despierta sin que nadie la
llame. Corre en GitHub Actions, que sí puede bajar el modelo. Voz sintética en español (espeak-ng, varias voces,
velocidades y tonos), con y sin ruido. Las frases de la propia Nexa (alma-frases.txt) cuentan como «no debe despertar».

Uso: medir.py <carpeta del modelo> <alma-frases.txt> <salida.txt>
"""
import io, json, os, random, re, subprocess, sys, wave
import numpy as np
from vosk import Model, KaldiRecognizer, SetLogLevel

SetLogLevel(-1)
modelo_dir, frases_alma, salida = sys.argv[1], sys.argv[2], sys.argv[3]
random.seed(7)
out = open(salida, "w", encoding="utf-8")


def p(*a):
    s = " ".join(str(x) for x in a)
    print(s)
    out.write(s + "\n")
    out.flush()


# 1. ¿Está la palabra en el vocabulario del modelo? El modelo pequeño no trae la lista de palabras: se pregunta a Vosk
#    en un proceso aparte, que avisa «missing in vocabulary» cuando una palabra de la lista corta no la conoce.
CANDIDATAS = ["nexa", "nexo", "nexos", "anexa", "anexo", "next", "alexa", "neza", "nesa", "necsa", "nexus", "texas",
              "flexa", "nex", "neka", "nexia", "oye", "hey", "hola", "hello", "hi", "conexa", "sexta", "mexa"]
prueba_vocab = """
import json, sys
from vosk import Model, KaldiRecognizer, SetLogLevel
SetLogLevel(0)
m = Model(sys.argv[1])
for w in sys.argv[2:]:
    sys.stderr.write("@@" + w + "\\n"); sys.stderr.flush()
    KaldiRecognizer(m, 16000, json.dumps([w, "[unk]"]))
"""
r = subprocess.run([sys.executable, "-c", prueba_vocab, modelo_dir] + CANDIDATAS, capture_output=True, text=True)
faltan, actual = set(), None
for l in r.stderr.splitlines():
    if l.startswith("@@"):
        actual = l[2:]
    elif "missing in vocabulary" in l and actual:
        faltan.add(actual)
vocab = {w for w in CANDIDATAS if w not in faltan}
p("palabras probadas:", len(CANDIDATAS), "· que el modelo conoce:", len(vocab))
for w in CANDIDATAS:
    p("  en el vocabulario «%s»: %s" % (w, "si" if w in vocab else "no"))

modelo = Model(modelo_dir)
SR = 16000


def tts(texto, voz, vel, tono):
    w = subprocess.run(["espeak-ng", "-v", voz, "-s", str(vel), "-p", str(tono), "--stdout", texto], capture_output=True).stdout
    with wave.open(io.BytesIO(w)) as r:
        a = np.frombuffer(r.readframes(r.getnframes()), dtype=np.int16).astype(np.float32)
        sr = r.getframerate()
    n = int(len(a) * SR / sr)
    a = np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a)
    return a


def con_ruido(a, snr):
    if snr is None:
        return a
    ruido = np.random.default_rng(len(a)).normal(0, 1, len(a)).astype(np.float32)
    ruido = np.convolve(ruido, np.ones(8) / 8, mode="same")          # un ruido más grave, de cuarto
    pa, pr = np.mean(a ** 2) + 1e-9, np.mean(ruido ** 2) + 1e-9
    return a + ruido * np.sqrt(pa / (pr * 10 ** (snr / 10)))


def pcm(a):
    silencio = np.zeros(int(SR * 0.4), dtype=np.float32)
    a = np.concatenate([silencio, a, silencio])
    a = a / (np.max(np.abs(a)) + 1e-9) * 12000
    return a.astype(np.int16).tobytes()


VARIANTES = [("es", 165, 50), ("es+m3", 150, 40), ("es+f2", 175, 65), ("es-419", 160, 55), ("es-419+f4", 185, 70),
             ("es-419+m1", 140, 35), ("es+f4", 155, 60), ("es-419+m7", 170, 45)]
RUIDOS = [None, 20, 10]


def oir(audio, gramatica):
    r = KaldiRecognizer(modelo, SR, json.dumps(gramatica)) if gramatica else KaldiRecognizer(modelo, SR)
    r.SetWords(True)
    b = pcm(audio)
    textos = []
    for i in range(0, len(b), 3200):
        if r.AcceptWaveform(b[i:i + 3200]):
            textos.append(json.loads(r.Result()))
    textos.append(json.loads(r.FinalResult()))
    palabras = [w for t in textos for w in t.get("result", [])]
    return " ".join(t.get("text", "") for t in textos).strip(), palabras


INICIO = False      # «solo al inicio»: la palabra clave abre la frase (tras «oye», «hey» u «hola» si los hay)


def despierta(palabras, clave, minimo):
    if INICIO:
        resto = [w for w in palabras if w["word"] not in ("oye", "hey", "hola", "[unk]")]
        if not resto:
            return False
        w = resto[0]
        previas = [x for x in palabras if x["end"] <= w["start"] and x["word"] not in ("oye", "hey", "hola")]
        return w["word"] in clave and w.get("conf", 0) >= minimo and not previas
    return any(w["word"] in clave and w.get("conf", 0) >= minimo for w in palabras)


LLAMADAS = ["nexa", "oye nexa", "hey nexa", "hola nexa", "nexa abre youtube", "nexa qué hora es", "nexa ponme música",
            "oye nexa llama a mamá", "hello nexa", "hi nexa"]
NO_LLAMADAS = ["anexa el archivo al correo", "hay un nexo entre las dos", "pon la siguiente canción", "next", "alexa",
               "necesito agua", "el próximo bus pasa a las seis", "mañana hay reunión", "qué rico estuvo el almuerzo",
               "nada de eso", "nena ven acá", "la mesa está lista", "pásame la sal", "texas es grande", "me llamo vanessa",
               "conexión perdida", "en la sexta calle", "una cosa más", "vamos a la casa", "flexible", "anexo dos"]
alma = []
for l in open(frases_alma, encoding="utf-8"):
    l = l.strip()
    if l and not l.startswith("#") and not l.startswith("["):
        alma.append(re.sub(r"\{[a-z]+\}", "diez", l))
random.shuffle(alma)
alma = alma[:120]

# 2. Sin lista corta: qué escribe el modelo cuando se le dice «nexa» (para saber qué palabras buscar)
from collections import Counter
oidas = Counter()
for frase in ["nexa", "oye nexa", "hey nexa", "hola nexa"]:
    for voz, vel, tono in VARIANTES:
        for snr in RUIDOS:
            t, _ = oir(con_ruido(tts(frase, voz, vel, tono), snr), None)
            for w in t.split():
                if w not in ("oye", "hey", "hola", "ey", "o"):
                    oidas[w] += 1
p("\n== lo que escribe el modelo, sin lista, cuando la llaman (96 audios) ==")
for w, n in oidas.most_common(20):
    p("  «%s»: %d" % (w, n))

# Las gramáticas que se comparan: con la palabra que el modelo conozca para «nexa»
claves = [w for w in ["nexa", "nexo", "neza", "next"] if w in vocab]
if not claves:
    p("NINGUNA palabra cercana a «nexa» está en el vocabulario")
gramaticas = {}
for k in claves:
    gramaticas[k] = (["%s" % k, "oye %s" % k, "hey %s" % k, "hola %s" % k, "[unk]"], {k})
# Varias palabras a la vez: lo que el modelo suele escribir por «nexa» (las más oídas en el paso 2 que conoce)
juntas = [w for w, _ in oidas.most_common(6) if w in vocab] or claves[:3]
if len(juntas) > 1:
    gramaticas["juntas: " + " ".join(juntas)] = ([x for w in juntas for x in (w, "oye " + w, "hey " + w, "hola " + w)] + ["[unk]"], set(juntas))
gramaticas["libre"] = (None, set(w for w, _ in oidas.most_common(3)) | {"nexa"})

variantes = [(n, g, c, m, False) for n, (g, c) in gramaticas.items() for m in (0.75, 0.9)]
variantes += [(n, g, c, m, True) for n, (g, c) in gramaticas.items() if n != "libre" for m in (0.6, 0.75, 0.9)]
for nombre, gram, clave, minimo, inicio in variantes:
    INICIO = inicio
    if True:
        p("\n== lista corta «%s»%s · confianza mínima %.2f ==" % (nombre, " · solo al inicio" if inicio else "", minimo))
        bien = total = 0
        por_ruido = {}
        for frase in LLAMADAS:
            for voz, vel, tono in VARIANTES:
                base = tts(frase, voz, vel, tono)
                for snr in RUIDOS:
                    _, pal = oir(con_ruido(base, snr), gram)
                    ok = despierta(pal, clave, minimo)
                    bien += ok; total += 1
                    k = "sin ruido" if snr is None else "ruido %d dB" % snr
                    a, b = por_ruido.get(k, (0, 0)); por_ruido[k] = (a + ok, b + 1)
        p("aciertos al llamarla: %d de %d (%.0f%%)" % (bien, total, 100 * bien / total))
        for k, (a, b) in por_ruido.items():
            p("  %s: %d de %d" % (k, a, b))
        falsos = 0; seg = 0.0; ejemplos = []
        for grupo, frases in (("frases comunes", NO_LLAMADAS), ("la voz de la propia Nexa", alma)):
            fg = 0
            for frase in frases:
                voz, vel, tono = random.choice(VARIANTES)
                audio = con_ruido(tts(frase, voz, vel, tono), random.choice(RUIDOS))
                seg += len(audio) / SR
                _, pal = oir(audio, gram)
                if despierta(pal, clave, minimo):
                    fg += 1
                    if len(ejemplos) < 6:
                        ejemplos.append(frase)
            p("despertares falsos con %s: %d de %d" % (grupo, fg, len(frases)))
            falsos += fg
        p("despertares falsos por hora de voz: %.1f" % (falsos * 3600 / max(seg, 1)))
        if ejemplos:
            p("  ejemplos: " + " | ".join(ejemplos))
out.close()
