# Cuánto tarda en confirmar el nombre por el texto, y si un trozo más corto o un reconocedor más chico pierde llamadas.
# Solo mide: voces sintéticas (espeak-ng y Piper, licencias libres), nunca la voz de nadie. No guarda audio.
import io, json, os, random, re, subprocess, sys, time, unicodedata, wave
import numpy as np

SR = 16000
rng = random.Random(7)
SALIDA = sys.argv[1] if len(sys.argv) > 1 else "salida"
os.makedirs(SALIDA, exist_ok=True)
LOG = open(os.path.join(SALIDA, "espera.txt"), "w")


def p(*a):
    s = " ".join(str(x) for x in a); print(s, flush=True); LOG.write(s + "\n"); LOG.flush()


def a16k(a, sr):
    if sr == SR:
        return a.astype(np.float32)
    n = int(len(a) * SR / sr)
    return np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a).astype(np.float32)


VOCES = [("espeak", v) for v in ("es-419", "es", "es-419+f3", "es+f2", "es+m3", "es-419+m7")]
PIPER = {}
try:
    from huggingface_hub import hf_hub_download
    from piper import PiperVoice
    for ruta in ("es/es_AR/daniela/high/es_AR-daniela-high", "es/es_MX/claude/high/es_MX-claude-high", "es/es_MX/ald/medium/es_MX-ald-medium"):
        try:
            m = hf_hub_download("rhasspy/piper-voices", ruta + ".onnx"); hf_hub_download("rhasspy/piper-voices", ruta + ".onnx.json")
            PIPER[ruta.split("/")[-1]] = PiperVoice.load(m); VOCES.append(("piper", ruta.split("/")[-1]))
        except Exception as e:
            p("  Piper %s no cargó: %s" % (ruta, repr(e)[:120]))
except Exception as e:
    p("  Piper no arrancó:", repr(e)[:200])


def decir(voz, texto):
    if not texto:
        return np.zeros(0, np.float32)
    if voz[0] == "espeak":
        w = subprocess.run(["espeak-ng", "-v", voz[1], "-s", "160", "-p", str(rng.randint(35, 70)), "--stdout", texto], capture_output=True).stdout
        with wave.open(io.BytesIO(w)) as r:
            a = a16k(np.frombuffer(r.readframes(r.getnframes()), np.int16).astype(np.float32) / 32768, r.getframerate())
    else:
        v = PIPER[voz[1]]
        try:
            a = np.concatenate([c.audio_int16_array for c in v.synthesize(texto)]).astype(np.float32) / 32768
        except Exception:
            a = np.frombuffer(b"".join(v.synthesize_stream_raw(texto)), np.int16).astype(np.float32) / 32768
        a = a16k(a, v.config.sample_rate)
    # sin el silencio de los bordes, para saber dónde termina cada parte
    k = np.flatnonzero(np.abs(a) > 0.02)
    return a[k[0]:k[-1] + 1] if len(k) else a


CHARLA = ["ayer fuimos al mercado y compramos frutas", "el partido de esta noche va a estar muy bueno", "mañana tengo que madrugar para el trabajo",
          "dicen que va a llover toda la semana", "en las noticias hablaron del tráfico de la ciudad", "la novela de las ocho se puso interesante"]
LLAMADAS = {"«nexa» sola": [("", "nexa", "")], "«oye/hola nexa»": [("oye", "nexa", ""), ("hola", "nexa", "")],
            "«nexa» y una orden": [("", "nexa", "abre youtube"), ("", "nexa", "sube el volumen"), ("", "nexa", "llama a mamá")]}


def ruido_rosa(n):
    b = np.cumsum(np.random.default_rng(rng.randint(0, 9999)).standard_normal(n)); b -= np.convolve(b, np.ones(400) / 400, "same")
    return (b / (np.abs(b).max() + 1e-9)).astype(np.float32)


def fondo(n, cual):
    if cual == "silencio":
        return np.zeros(n, np.float32)
    v = VOCES[rng.randrange(len(VOCES))]; habla = np.concatenate([decir(v, rng.choice(CHARLA)) for _ in range(4)])
    habla = np.resize(habla, n)
    return (0.6 * habla + 0.4 * ruido_rosa(n)).astype(np.float32)   # tele: habla con un colchón de ruido debajo


def a_db(sen, ruido, db):
    ps, pr = np.mean(sen ** 2) + 1e-9, np.mean(ruido ** 2) + 1e-9
    return ruido * np.sqrt(ps / (pr * 10 ** (db / 10))) if pr > 1e-8 else ruido


CASOS = []   # (tipo, fondo, audio, fin del nombre en s)
for tipo, frases in LLAMADAS.items():
    for v in VOCES:
        for pre, nom, suf in frases:
            for cual in ("silencio", "tele a 10 dB"):
                a, n, s = decir(v, pre), decir(v, nom), decir(v, suf)
                g = np.zeros(int(0.12 * SR), np.float32); lead = np.zeros(int(rng.uniform(1.2, 2.2) * SR), np.float32)
                partes = [lead] + ([a, g] if len(a) else []) + [n]
                fin = sum(len(x) for x in partes) / SR
                partes += ([g, s] if len(s) else []) + [np.zeros(int(1.2 * SR), np.float32)]
                x = np.concatenate(partes)
                if cual != "silencio":
                    x = x + a_db(x, fondo(len(x), cual), 10)
                CASOS.append((tipo, cual, (0.3 * x / (np.abs(x).max() + 1e-9)).astype(np.float32), fin))
NEGS = []
for i in range(40):
    x = fondo(int(4.5 * SR), "tele"); NEGS.append((0.3 * x / (np.abs(x).max() + 1e-9)).astype(np.float32))
p("%d llamadas en %d voces, %d trozos de tele sola" % (len(CASOS), len(VOCES), len(NEGS)))


def llano(t):
    t = unicodedata.normalize("NFD", t.lower()); t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9 ]+", " ", t).split()


def lev(a, b):
    r = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        q = [i]
        for j, y in enumerate(b, 1):
            q.append(min(r[j] + 1, q[j - 1] + 1, r[j - 1] + (x != y)))
        r = q
    return r[-1]


def un_nombre(t):
    w = [x for x in llano(t) if any(lev(x, b) <= 1 for b in ("nexa", "alexa", "nitza")) or re.search(r"(nexa|lexa|nexs|itza)", x)]
    return len(w) == 1


from faster_whisper import WhisperModel
MODELOS = {}


def modelo(tam, hilos):
    k = (tam, hilos)
    if k not in MODELOS:
        MODELOS[k] = WhisperModel(tam, device="cpu", compute_type="int8", cpu_threads=hilos)
        MODELOS[k].transcribe(np.zeros(SR, np.float32), language="es")   # que la primera vez no cuente
    return MODELOS[k]


# (nombre, tamaño, hilos, segundos antes del fin del nombre, después, tope de palabras del texto, sin marcas de tiempo)
CONF = [("hoy: base, 2 s antes y 1 s después", "base", 4, 2.0, 1.0, None, False),
        ("base, 1,4 s antes y 0,4 después", "base", 4, 1.4, 0.4, None, False),
        ("base, 1,4 + 0,4 s, tope de 8 piezas", "base", 4, 1.4, 0.4, 8, True),
        ("base, 1,4 + 0,4 s, tope de 8, 2 hilos", "base", 2, 1.4, 0.4, 8, True),
        ("tiny, 1,4 + 0,4 s, tope de 8", "tiny", 4, 1.4, 0.4, 8, True),
        ("tiny, 2 + 1 s", "tiny", 4, 2.0, 1.0, None, False)]
RES = {}
for nom, tam, hilos, antes, despues, tope, sints in CONF:
    m = modelo(tam, hilos); kw = dict(language="es", beam_size=1, vad_filter=False, condition_on_previous_text=False, initial_prompt="Nexa, Nitza, Alexa.")
    if tope:
        kw["max_new_tokens"] = tope
    if sints:
        kw["without_timestamps"] = True

    def txt(w):
        t0 = time.time(); seg, _ = m.transcribe(w, **kw); t = " ".join(s.text for s in seg); return t, time.time() - t0
    tiempos, aciertos, tot, por = [], 0, 0, {}
    for tipo, cual, x, fin in CASOS:
        w = x[int(max(0, fin - antes) * SR):int(min(len(x) / SR, fin + despues) * SR)]
        t, s = txt(w); tiempos.append(s); ok = un_nombre(t); aciertos += ok; tot += 1
        k = tipo + " · " + cual; a, b = por.get(k, (0, 0)); por[k] = (a + ok, b + 1)
    tn, falsos = [], 0
    for x in NEGS:
        for j in range(3):
            w = x[int(j * 1.0 * SR):int((j * 1.0 + antes + despues) * SR)]
            t, s = txt(w); tn.append(s); falsos += un_nombre(t)
    tt = sorted(tiempos + tn)
    RES[nom] = {"media": sum(tt) / len(tt), "p90": tt[int(.9 * (len(tt) - 1))], "max": tt[-1], "aciertos": [aciertos, tot], "por": por,
                "tele_sola_con_nombre": [falsos, len(tn)], "media_llamadas": sum(tiempos) / len(tiempos), "media_tele": sum(tn) / len(tn)}
    p("\n%s\n  espera: %.2f s de media, %.2f s el 10 %% más lento, %.2f s la peor (llamadas %.2f, tele sola %.2f)" % (
        nom, RES[nom]["media"], RES[nom]["p90"], RES[nom]["max"], RES[nom]["media_llamadas"], RES[nom]["media_tele"]))
    p("  llamadas con el nombre en el texto: %d de %d · tele sola que dice un nombre: %d de %d" % (aciertos, tot, falsos, len(tn)))
    for k in sorted(por):
        p("    %s: %d/%d" % (k, por[k][0], por[k][1]))
json.dump(RES, open(os.path.join(SALIDA, "espera.json"), "w"), ensure_ascii=False, indent=1)
p("\nnúcleos de la máquina:", os.cpu_count())
