#!/usr/bin/env python3
"""
Mide sherpa-onnx (buscador de palabras clave, Apache 2.0, sin internet) para despertar a Nexa con «nexa».
A diferencia de Vosk, no necesita que «nexa» sea palabra del diccionario: se le da cómo suena, en piezas del modelo.
Mismas pruebas que medir.py: voz sintética española (espeak-ng) con y sin ruido; las frases de la propia Nexa y
frases comunes cuentan como «no debe despertar».

Uso: medir-sherpa.py <carpeta del modelo kws> <alma-frases.txt> <salida.txt>
"""
import io, os, random, re, subprocess, sys, wave
import numpy as np
import sherpa_onnx

modelo_dir, frases_alma, salida = sys.argv[1], sys.argv[2], sys.argv[3]
random.seed(7)
out = open(salida, "w", encoding="utf-8")
SR = 16000


def p(*a):
    s = " ".join(str(x) for x in a)
    print(s, flush=True)
    out.write(s + "\n")
    out.flush()


def archivo(patron):
    for f in sorted(os.listdir(modelo_dir)):
        if re.match(patron, f):
            return os.path.join(modelo_dir, f)
    raise SystemExit("falta en el modelo: " + patron)


ENC, DEC, JOI = archivo(r"encoder.*\.onnx$"), archivo(r"decoder.*\.onnx$"), archivo(r"joiner.*\.onnx$")
TOK, BPE = os.path.join(modelo_dir, "tokens.txt"), os.path.join(modelo_dir, "bpe.model")
p("modelo:", os.path.basename(modelo_dir), "·", os.path.basename(ENC))


def tts(texto, voz, vel, tono):
    w = subprocess.run(["espeak-ng", "-v", voz, "-s", str(vel), "-p", str(tono), "--stdout", texto], capture_output=True).stdout
    with wave.open(io.BytesIO(w)) as r:
        a = np.frombuffer(r.readframes(r.getnframes()), dtype=np.int16).astype(np.float32)
        sr = r.getframerate()
    n = int(len(a) * SR / sr)
    return np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a)


def con_ruido(a, snr):
    if snr is None:
        return a
    ruido = np.random.default_rng(len(a)).normal(0, 1, len(a)).astype(np.float32)
    ruido = np.convolve(ruido, np.ones(8) / 8, mode="same")
    pa, pr = np.mean(a ** 2) + 1e-9, np.mean(ruido ** 2) + 1e-9
    return a + ruido * np.sqrt(pa / (pr * 10 ** (snr / 10)))


def onda(a):
    silencio = np.zeros(int(SR * 0.5), dtype=np.float32)
    a = np.concatenate([silencio, a, silencio])
    return (a / (np.max(np.abs(a)) + 1e-9) * 0.37).astype(np.float32)


VARIANTES = [("es", 165, 50), ("es+m3", 150, 40), ("es+f2", 175, 65), ("es-419", 160, 55), ("es-419+f4", 185, 70),
             ("es-419+m1", 140, 35), ("es+f4", 155, 60), ("es-419+m7", 170, 45)]
RUIDOS = [None, 20, 10]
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

# Cómo suena «nexa», escrito de varias maneras en inglés (el modelo es inglés: se le da el sonido, no la palabra)
ESCRITAS = ["NEXA", "NEKSA", "NECKSA", "NEXAH", "NEK SA"]
for esc in ESCRITAS:
    try:
        piezas = sherpa_onnx.text2token([esc], tokens=TOK, tokens_type="bpe", bpe_model=BPE)[0]
        p("  «%s» en piezas: %s" % (esc, " ".join(piezas)))
    except Exception as e:
        p("  «%s»: no se pudo partir (%s)" % (esc, e))

# Audio preparado una vez para todas las pruebas
llamadas = [(onda(con_ruido(tts(f, *v), r)), r) for f in LLAMADAS for v in VARIANTES for r in RUIDOS]
otras = []
for grupo, frases in (("comunes", NO_LLAMADAS), ("propia", alma)):
    for f in frases:
        otras.append((grupo, f, onda(con_ruido(tts(f, *random.choice(VARIANTES)), random.choice(RUIDOS)))))
seg_otras = sum(len(a) for _, _, a in otras) / SR
p("audios: %d llamadas · %d frases que no la llaman (%.0f s de voz)" % (len(llamadas), len(otras), seg_otras))


def detector(escritas, umbral, empuje):
    lineas = []
    for esc in escritas:
        piezas = sherpa_onnx.text2token([esc], tokens=TOK, tokens_type="bpe", bpe_model=BPE)[0]
        lineas.append(" ".join(piezas) + " :%.1f #%.2f @%s" % (empuje, umbral, esc.replace(" ", "_")))
    kf = os.path.join(os.environ.get("RUNNER_TEMP", "/tmp"), "claves.txt")
    open(kf, "w").write("\n".join(lineas) + "\n")
    return sherpa_onnx.KeywordSpotter(tokens=TOK, encoder=ENC, decoder=DEC, joiner=JOI, num_threads=2,
                                      max_active_paths=4, keywords_file=kf, keywords_score=empuje,
                                      keywords_threshold=umbral, provider="cpu")


def despierta(kws, a):
    s = kws.create_stream()
    s.accept_waveform(SR, a)
    s.input_finished()
    while kws.is_ready(s):
        kws.decode_stream(s)
        if kws.get_result(s):
            return True
    return False


PRUEBAS = []
for escritas in (["NEXA"], ["NEXA", "NEKSA"], ["NEXA", "NEKSA", "NECKSA"]):
    for umbral in (0.10, 0.20, 0.30, 0.45):
        for empuje in (1.0, 2.0):
            PRUEBAS.append((escritas, umbral, empuje))

for escritas, umbral, empuje in PRUEBAS:
    try:
        kws = detector(escritas, umbral, empuje)
    except Exception as e:
        p("\n== %s · umbral %.2f · empuje %.1f: no arrancó (%s)" % ("+".join(escritas), umbral, empuje, e))
        continue
    bien = 0
    por = {}
    for a, r in llamadas:
        ok = despierta(kws, a)
        bien += ok
        k = "sin ruido" if r is None else "ruido %d dB" % r
        x, y = por.get(k, (0, 0)); por[k] = (x + ok, y + 1)
    falsos = {"comunes": 0, "propia": 0}
    ejemplos = []
    for grupo, f, a in otras:
        if despierta(kws, a):
            falsos[grupo] += 1
            if len(ejemplos) < 6:
                ejemplos.append(f)
    total_f = falsos["comunes"] + falsos["propia"]
    p("\n== sherpa %s · umbral %.2f · empuje %.1f ==" % ("+".join(escritas), umbral, empuje))
    p("aciertos al llamarla: %d de %d (%.0f%%) · %s" % (bien, len(llamadas), 100 * bien / len(llamadas),
                                                       " · ".join("%s %d/%d" % (k, x, y) for k, (x, y) in por.items())))
    p("despertares falsos: comunes %d de %d · voz de Nexa %d de %d · por hora de voz: %.1f" % (
        falsos["comunes"], len(NO_LLAMADAS), falsos["propia"], len(alma), total_f * 3600 / max(seg_otras, 1)))
    if ejemplos:
        p("  ejemplos: " + " | ".join(ejemplos))
out.close()
