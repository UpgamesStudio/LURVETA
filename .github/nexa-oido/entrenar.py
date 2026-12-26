#!/usr/bin/env python3
"""
Entrena y mide un detector propio de «nexa» (openWakeWord: su extractor de rasgos de audio + un clasificador pequeño
entrenado aquí). Corre en GitHub Actions. Nada de esto entra a la app hasta que dé la meta y las licencias estén limpias.

Datos (todo de fuentes oficiales; la licencia de cada voz se imprime de su ficha):
  - Voces que dicen «nexa» y frases trampa: Kokoro-82M (Apache 2.0) con sus voces y mezclas de ellas, Piper (voces en
    español, licencia en la ficha de cada una) y espeak-ng.
  - Habla normal en español: Multilingual LibriSpeech, español (CC BY 4.0). Entrenar con «train», medir con «test»
    (otras personas).
  - Ruido, lejanía (eco de cuarto simulado), volumen bajo, y habla de fondo.
Prueba aparte: voces que NUNCA se usan al entrenar (Piper es_AR-daniela, es_MX-claude y la voz de Kokoro em_santa) y
horas de habla de MLS «test».

Uso: entrenar.py <carpeta de trabajo> <frases-de-nexa.txt> <salida/>
"""
import glob, io, json, math, os, random, re, subprocess, sys, time, wave
import numpy as np

T0 = time.time()
TRABAJO, FRASES_NEXA, SALIDA = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(TRABAJO, exist_ok=True)
os.makedirs(SALIDA, exist_ok=True)
REP = open(os.path.join(SALIDA, "informe.txt"), "w", encoding="utf-8")
SR = 16000
CLIP = int(SR * 2.0)          # 2 s por ejemplo: «nexa» termina cerca del final
rng = random.Random(11)
nrng = np.random.default_rng(11)


def p(*a):
    s = " ".join(str(x) for x in a)
    print("[%5.0fs] %s" % (time.time() - T0, s), flush=True)
    REP.write(s + "\n")
    REP.flush()


def a16k(a, sr):
    a = np.asarray(a, dtype=np.float32).reshape(-1)
    if sr == SR:
        return a
    n = int(len(a) * SR / sr)
    return np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a).astype(np.float32)


def normal(a, pico=0.5):
    m = np.max(np.abs(a)) + 1e-9
    return (a / m * pico).astype(np.float32)


# ───────────────────────── Frases ─────────────────────────
LLAMADA_SOLA = ["nexa", "nexa.", "¡nexa!", "nexa?"]
LLAMADA_CON = ["oye nexa", "hey nexa", "hola nexa", "oye, nexa", "hey, nexa", "hola, nexa", "ey nexa", "hello nexa"]
ORDENES = ["abre youtube", "qué hora es", "ponme música", "llama a mamá", "sube el volumen", "escríbele a nati",
           "busca en google", "prende la linterna", "baja el brillo", "abre whatsapp", "qué tengo hoy", "pon una alarma"]
TRAMPAS = ["conexión", "anexo", "anexa", "nexo", "nexos", "next", "necesita", "en esa", "nena", "la mesa",
           "vanessa", "texas", "sexta", "flexible", "netflix", "conexa", "anexar", "next song", "la próxima",
           "nadie", "necesito", "a esa", "ella sa", "nexus", "neza", "mesa", "pesa", "extra", "excelente", "existe",
           "anexo dos", "hay un nexo", "conexión perdida", "necesita ayuda", "en esa casa",
           "hola vanessa", "oye nena", "hey next", "la conexa", "nexo causal", "que se anexe", "next level"]
FRASES_COMUNES = ["mañana hay reunión a las diez", "qué rico estuvo el almuerzo", "vamos a la casa de mi abuela",
                  "el bus pasa a las seis", "pásame la sal por favor", "no sé qué decirte", "estoy cansado hoy",
                  "dónde dejaste las llaves", "llámame cuando llegues", "ya casi termino la tarea",
                  "hoy juega la selección", "me gusta esa canción", "qué hubo parce", "nos vemos el sábado"]
PARECIDOS = ["nitza", "netza", "neksa", "alexa"]
NOMBRE_AL_EMPEZAR = ("nexa",) + tuple(PARECIDOS)
alma = []
for l in open(FRASES_NEXA, encoding="utf-8"):
    l = l.strip()
    if l and not l.startswith("#") and not l.startswith("["):
        alma.append(re.sub(r"\{[a-z_]+\}", "diez", l))
rng.shuffle(alma)
ALMA_TRAIN, ALMA_PRUEBA = alma[:200], alma[200:320]


def positivas():
    f = []
    for x in LLAMADA_SOLA:
        f.append(("sola", x))
    for x in LLAMADA_CON:
        f.append(("con", x))
        f.append(("con", x))          # es como más la llaman: el doble de ejemplos
    for o in ORDENES:
        f.append(("orden", "nexa " + o))
        f.append(("orden", "oye nexa, " + o))
    # Quinta vuelta: también responde a los nombres parecidos que él pidió («nexa, nitza, alexa, etc»)
    for n in PARECIDOS:
        f.append(("sola", n))
        f.append(("con", "oye " + n))
        for o in rng.sample(ORDENES, 4):
            f.append(("orden", n + " " + o))
    return f


# ───────────────────────── Voces ─────────────────────────
def voces_espeak():
    vs = []
    for v in ["es", "es-419", "es+m3", "es+f2", "es-419+f4", "es-419+m1", "es+f4", "es-419+m7", "es+m5", "es-419+f3"]:
        vs.append(("espeak:" + v, v))
    return vs


def decir_espeak(v, texto, vel):
    w = subprocess.run(["espeak-ng", "-v", v, "-s", str(vel), "-p", str(rng.randint(30, 75)), "--stdout", texto],
                       capture_output=True).stdout
    with wave.open(io.BytesIO(w)) as r:
        a = np.frombuffer(r.readframes(r.getnframes()), dtype=np.int16).astype(np.float32) / 32768
        return a16k(a, r.getframerate())


# Kokoro
kokoro = None
try:
    import torch
    from kokoro import KPipeline
    from huggingface_hub import hf_hub_download, list_repo_files
    kokoro = KPipeline(lang_code="e", repo_id="hexgrad/Kokoro-82M")
    kv = sorted(f[7:-3] for f in list_repo_files("hexgrad/Kokoro-82M") if f.startswith("voices/") and f.endswith(".pt"))
    KV = {v: torch.load(hf_hub_download("hexgrad/Kokoro-82M", "voices/%s.pt" % v), weights_only=True) for v in kv}
    p("Kokoro-82M: %d voces (licencia Apache 2.0 del modelo y sus voces, según su ficha)" % len(KV))
except Exception as e:
    p("Kokoro no arrancó:", repr(e)[:300])
    KV = {}


def decir_kokoro(voz, texto, vel):
    partes = [a for _, _, a in kokoro(texto, voice=voz, speed=vel)]
    if not partes:
        return None
    a = np.concatenate([np.asarray(x, dtype=np.float32) for x in partes])
    return a16k(a, 24000)


# Piper
PIPER = {}
PIPER_VOCES = ["es/es_MX/ald/medium/es_MX-ald-medium", "es/es_ES/davefx/medium/es_ES-davefx-medium",
               "es/es_ES/sharvard/medium/es_ES-sharvard-medium", "es/es_ES/carlfm/x_low/es_ES-carlfm-x_low",
               "es/es_ES/mls_10246/low/es_ES-mls_10246-low", "es/es_ES/mls_9972/low/es_ES-mls_9972-low",
               "es/es_AR/daniela/high/es_AR-daniela-high", "es/es_MX/claude/high/es_MX-claude-high"]
try:
    from piper import PiperVoice
    from huggingface_hub import hf_hub_download
    for ruta in PIPER_VOCES:
        nombre = ruta.split("/")[-1]
        try:
            m = hf_hub_download("rhasspy/piper-voices", ruta + ".onnx")
            hf_hub_download("rhasspy/piper-voices", ruta + ".onnx.json")
            try:
                ficha = open(hf_hub_download("rhasspy/piper-voices", "/".join(ruta.split("/")[:-1]) + "/MODEL_CARD"),
                             encoding="utf-8").read()
                lic = [l.strip() for l in ficha.splitlines() if "icense" in l or "icencia" in l or "CC" in l or "MIT" in l]
                p("Piper %s · ficha: %s" % (nombre, " | ".join(lic[:3]) or "(sin línea de licencia)"))
            except Exception as e:
                p("Piper %s · sin ficha (%s)" % (nombre, repr(e)[:80]))
            PIPER[nombre] = PiperVoice.load(m)
        except Exception as e:
            p("Piper %s no cargó: %s" % (nombre, repr(e)[:200]))
except Exception as e:
    p("Piper no arrancó:", repr(e)[:300])


def decir_piper(nombre, texto, vel, hablante=None):
    v = PIPER[nombre]
    sr = v.config.sample_rate
    try:
        from piper import SynthesisConfig
        cfg = SynthesisConfig(length_scale=1.0 / vel, noise_scale=rng.uniform(0.5, 0.9), noise_w_scale=rng.uniform(0.6, 1.0),
                              speaker_id=hablante)
        a = np.concatenate([c.audio_int16_array for c in v.synthesize(texto, syn_config=cfg)]).astype(np.float32) / 32768
    except ImportError:
        a = np.frombuffer(b"".join(v.synthesize_stream_raw(texto, length_scale=1.0 / vel)), dtype=np.int16).astype(np.float32) / 32768
    return a16k(a, sr)


PRUEBA_PIPER = {"es_AR-daniela-high", "es_MX-claude-high"}
PRUEBA_KOKORO = {"em_santa"}


def lista_voces(prueba):
    vs = []
    if not prueba:
        vs += voces_espeak()
    for n in PIPER:
        if (n in PRUEBA_PIPER) == prueba:
            hs = [None]
            try:
                k = PIPER[n].config.num_speakers
                if k and k > 1:
                    hs = list(range(min(k, 4)))
            except Exception:
                pass
            for h in hs:
                vs.append(("piper:%s:%s" % (n, h), (n, h)))
    if KV:
        es = [v for v in KV if v[:2] in ("ef", "em")]
        if prueba:
            for v in es:
                if v in PRUEBA_KOKORO:
                    vs.append(("kokoro:" + v, KV[v]))
        else:
            base = [v for v in es if v not in PRUEBA_KOKORO]
            otras = [v for v in KV if v[:2] not in ("ef", "em")]
            for v in base:
                vs.append(("kokoro:" + v, KV[v]))
            # Voces de otros idiomas diciendo español (acentos distintos) y mezclas, para tener más «personas»
            for v in rng.sample(otras, min(14, len(otras))):
                vs.append(("kokoro:" + v, KV[v]))
            for i in range(int(os.environ.get("MEZCLAS", "80"))):
                a, b = rng.sample(base + otras, 2)
                w = rng.uniform(0.3, 0.7)
                vs.append(("kokoro:%s+%s" % (a, b), KV[a] * w + KV[b] * (1 - w)))
            # Voces de mujer: en la tercera vuelta casi no oía a una mujer que no conocía (2 de 36)
            mujeres = [v for v in base + otras if len(v) > 1 and v[1] == "f"]
            ya = {n for n, _ in vs}
            for v in mujeres:
                if "kokoro:" + v not in ya:
                    vs.append(("kokoro:" + v, KV[v]))
            for i in range(int(os.environ.get("MEZCLAS_MUJER", "60"))):
                a, b = rng.sample(mujeres, 2)
                w = rng.uniform(0.3, 0.7)
                vs.append(("kokoro:%s+%s" % (a, b), KV[a] * w + KV[b] * (1 - w)))
    return vs


def decir(voz, texto, vel):
    tipo = voz[0].split(":")[0]
    try:
        if tipo == "espeak":
            return decir_espeak(voz[1], texto, int(160 * vel))
        if tipo == "piper":
            return decir_piper(voz[1][0], texto, vel, voz[1][1])
        if tipo == "kokoro":
            return decir_kokoro(voz[1], texto, vel)
    except Exception as e:
        if rng.random() < 0.02:
            p("  falló una voz %s: %s" % (voz[0], repr(e)[:120]))
    return None


# ───────────────────────── Habla real (MLS español, CC BY 4.0) ─────────────────────────
def mls(division, horas, saltar_h=0.0):
    """Graba por grabación (audio a 16 kHz, transcripción) de MLS español, sin guardar todo en memoria."""
    from huggingface_hub import list_repo_files, hf_hub_download
    import pyarrow.parquet as pq
    import soundfile as sf
    archivos = sorted(f for f in list_repo_files("facebook/multilingual_librispeech", repo_type="dataset")
                      if f.startswith("spanish/%s" % division) and f.endswith(".parquet"))
    seg = 0.0
    for f in archivos:
        pf = pq.ParquetFile(hf_hub_download("facebook/multilingual_librispeech", f, repo_type="dataset"))
        for lote in pf.iter_batches(batch_size=64, columns=["audio", "transcript"]):
            for fila, texto in zip(lote.column("audio").to_pylist(), lote.column("transcript").to_pylist()):
                try:
                    a, sr = sf.read(io.BytesIO(fila["bytes"]), dtype="float32")
                except Exception:
                    continue
                a = a16k(a if a.ndim == 1 else a.mean(1), sr)
                seg += len(a) / SR
                if seg <= saltar_h * 3600:
                    continue
                yield a, texto or ""
                if seg >= (saltar_h + horas) * 3600:
                    return


# ───────────────────────── Cuarto, ruido, lejanía ─────────────────────────
def eco(a):
    t60 = rng.uniform(0.2, 0.8)
    n = int(SR * t60)
    rir = nrng.normal(0, 1, n).astype(np.float32) * np.exp(-6.9 * np.arange(n) / n).astype(np.float32)
    rir[0] = 1.0 + rng.uniform(0, 3)
    return np.convolve(a, rir / np.sum(np.abs(rir)) * 4)[: len(a)].astype(np.float32)


def ruido_color(n):
    w = nrng.normal(0, 1, n).astype(np.float32)
    k = rng.choice([1, 4, 16, 64])
    return np.convolve(w, np.ones(k) / k, mode="same").astype(np.float32)


def mezclar(a, fondo, snr):
    pa, pf = np.mean(a ** 2) + 1e-9, np.mean(fondo ** 2) + 1e-9
    return a + fondo * np.sqrt(pa / (pf * 10 ** (snr / 10)))


def tomar(trozos, n):
    t = trozos[rng.randrange(len(trozos))]
    if len(t) <= n:
        return np.pad(t, (0, n - len(t)))
    i = rng.randrange(len(t) - n)
    return t[i:i + n]


def al_final(a, n=CLIP, margen=None):
    """Pone la voz con su final a 0,1-0,4 s del final del ejemplo (así «nexa» queda en la ventana que mira el detector)."""
    margen = int(SR * rng.uniform(0.1, 0.4)) if margen is None else margen
    a = a[: n - margen]
    o = np.zeros(n, dtype=np.float32)
    o[n - margen - len(a): n - margen] = a
    return o


def tono(a, f):
    """Cambia tono y ritmo a la vez (como otra persona que habla más agudo o más grave)."""
    n = int(len(a) / f)
    return np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a).astype(np.float32)


def ensuciar(x, habla, fuerte=True):
    x = normal(x, rng.uniform(0.05, 0.9))
    if rng.random() < 0.5:
        x = eco(x)
    r = rng.random()
    if r < 0.3:
        x = mezclar(x, ruido_color(len(x)), rng.uniform(0, 25) if fuerte else rng.uniform(10, 30))
    elif r < 0.6 and habla:
        x = mezclar(x, tomar(habla, len(x)) * rng.uniform(0.5, 1), rng.uniform(3, 20))
    elif r < 0.75:
        x = mezclar(x, ruido_color(len(x)) + tomar(habla, len(x)) if habla else ruido_color(len(x)), rng.uniform(5, 20))
    return np.clip(x, -1, 1).astype(np.float32)


def a_int16(x):
    return (np.clip(x, -1, 1) * 32767).astype(np.int16)


# ───────────────────────── Música y ruido de casa (MUSAN) ─────────────────────────
def bajar_musan(dest, h_musica=1.5, h_ruido=1.5):
    """Baja MUSAN de OpenSLR leyendo el tar sobre la marcha: guarda solo hasta h_* horas por carpeta y sus notas de licencia."""
    import urllib.request, tarfile
    urls = os.environ.get("MUSAN_URL", "").split()
    if not urls or os.path.isdir(os.path.join(dest, "music")):
        return
    usado = {}
    for url in urls:
      if usado:
        break
      p("  MUSAN: bajando de %s (solo unas horas por carpeta)" % url)
      try:
        with urllib.request.urlopen(url, timeout=120) as r, tarfile.open(fileobj=r, mode="r|gz") as t:
            for m in t:
                partes = m.name.split("/")
                if len(partes) >= 2 and partes[1] == "speech" and usado:
                    break                               # la música y el ruido van antes que el habla: ya está todo
                partes = m.name.split("/")
                if len(partes) < 4 or partes[1] not in ("music", "noise"):
                    continue
                sub = partes[1] + "/" + partes[2]
                os.makedirs(os.path.join(dest, partes[1], partes[2]), exist_ok=True)
                if not m.isfile():
                    continue
                if partes[3] in ("ANNOTATIONS", "LICENSE", "README"):
                    open(os.path.join(dest, partes[1], partes[2], partes[3]), "wb").write(t.extractfile(m).read()); continue
                if not partes[3].endswith(".wav"):
                    continue
                tope = (h_musica if partes[1] == "music" else h_ruido) * 3600 * SR * 2
                if usado.get(sub, 0) >= tope:
                    continue
                datos = t.extractfile(m).read()
                usado[sub] = usado.get(sub, 0) + len(datos)
                open(os.path.join(dest, partes[1], partes[2], partes[3]), "wb").write(datos)
      except Exception as e:
        p("  MUSAN: se cortó (%s); sigo con lo bajado" % repr(e)[:120])
    p("  MUSAN: " + ", ".join("%s %.1f h" % (k, v / SR / 2 / 3600) for k, v in sorted(usado.items())))


def mitad_de(nombre):
    import zlib
    return zlib.crc32(nombre.encode()) % 2


def musan_mitad(mitad, horas):
    """Archivos de MUSAN ya bajados (música y ruido), solo los de una mitad (por el nombre), sin los «no comercial»."""
    import soundfile as sf
    if os.environ.get("MUSAN"):
        bajar_musan(os.environ["MUSAN"], 2.0, 1.0)
    raiz = os.environ.get("MUSAN", "")
    if not raiz or not os.path.isdir(raiz):
        p("  MUSAN no está"); return
    nc, malos = set(), set()
    for lic in glob.glob(os.path.join(raiz, "*", "*", "LICENSE")) + glob.glob(os.path.join(raiz, "*", "*", "README")):
        if re.search(r"non.?commercial|by-nc|\bnc\b", open(lic, encoding="utf-8", errors="ignore").read(), re.I):
            nc.add(os.path.dirname(lic))
    for anot in glob.glob(os.path.join(raiz, "*", "*", "ANNOTATIONS")):
        for l in open(anot, encoding="utf-8", errors="ignore"):
            if l.split() and re.search(r"\bnc\b|non.?commercial|by-nc", l, re.I):
                malos.add(l.split()[0])
    archivos = sorted(glob.glob(os.path.join(raiz, "*", "*", "*.wav")))
    rng.shuffle(archivos)
    seg = 0.0
    for f in archivos:
        n = os.path.splitext(os.path.basename(f))[0]
        if os.path.dirname(f) in nc or n in malos or mitad_de(n) != mitad:
            continue
        try:
            a, sr = sf.read(f, dtype="float32")
        except Exception:
            continue
        a = a16k(a if a.ndim == 1 else a.mean(1), sr)
        for i in range(0, len(a) - SR * 4, SR * 30):          # trozos de hasta 30 s
            yield a[i:i + SR * 30]
        seg += len(a) / SR
        if seg >= horas * 3600:
            return


# ───────────────────────── Rasgos de openWakeWord ─────────────────────────
import openwakeword
from openwakeword.utils import AudioFeatures
try:
    openwakeword.utils.download_models(model_names=["__ninguno__"])
except Exception as e:
    p("modelos base de openWakeWord:", repr(e)[:200])
RASGOS = AudioFeatures(inference_framework="onnx", ncpu=4)
p("openWakeWord %s · extractor de rasgos listo (código Apache 2.0; melspectrograma y embedding de Google, Apache 2.0)" %
  getattr(openwakeword, "__version__", "?"))


def rasgos(clips):
    """clips: lista de arrays de 2 s → (N, 16, 96) (las últimas 1,28 s, como el detector en el teléfono)."""
    if not clips:
        return np.zeros((0, 16, 96), dtype=np.float32)
    x = np.stack([a_int16(c) for c in clips])
    e = RASGOS.embed_clips(x, batch_size=256, ncpu=4)
    return e[:, -16:, :].astype(np.float32)


# ───────────────────────── 1. Generar ─────────────────────────
# Habla real: 1 h para mezclar de fondo; las horas de entrenamiento se pasan a rasgos sin guardar el audio
H_TRAIN = float(os.environ.get("HORAS_TRAIN", "30"))
H_MINAR = float(os.environ.get("HORAS_MINAR", "4"))
H_PRUEBA = float(os.environ.get("HORAS_PRUEBA", "8"))
fondo, frases_mls = [], []
for a, t in mls("train", 1.0):
    fondo.append(a)
    if t:
        frases_mls.append(t)
habla_train = fondo
p("habla de fondo: %d grabaciones (1 h)" % len(fondo))

def generar(voces, frases, por_frase, repeticiones, positivo, habla, tope):
    clips, info = [], []
    t0 = time.time()
    for frase in frases:
        tipo, texto = frase if isinstance(frase, tuple) else ("", frase)
        for voz in rng.sample(voces, min(por_frase, len(voces))):
            a = decir(voz, texto, rng.uniform(0.8, 1.25))
            if a is None or len(a) < SR * 0.15:
                continue
            voz_on = np.flatnonzero(np.abs(a) > 0.01 * np.max(np.abs(a)) / 0.5) if np.max(np.abs(a)) > 0 else []
            if len(voz_on) == 0:
                continue
            # Sin el silencio de antes ni el de después: así «nexa» queda de verdad al final del ejemplo
            a = normal(a[voz_on[0]:voz_on[-1] + int(SR * 0.05)], 0.5)
            base_a = a
            for _ in range(repeticiones):
                a = tono(base_a, rng.uniform(0.84, 1.38)) if positivo and rng.random() < 0.6 else base_a
                if positivo and tipo == "orden":
                    # «nexa abre youtube»: el detector debe saltar al terminar «nexa», no al final de la orden.
                    # Se corta el audio a ~0,55 s tras el comienzo (solo «oye nexa» o «nexa»), lo de después va de fondo.
                    corte = int(SR * rng.uniform(0.55, 0.9)) if texto.startswith(NOMBRE_AL_EMPEZAR) else int(SR * rng.uniform(0.9, 1.3))
                    x = al_final(a[:corte])
                else:
                    x = al_final(a) if positivo else al_final(a, margen=int(SR * rng.uniform(0, 1.0)))
                clips.append(ensuciar(x, habla))
                info.append((tipo, voz[0], texto))
            if len(clips) >= tope or time.time() - T0 > float(os.environ.get("TOPE_GENERAR_S", "7200")):
                return clips, info
    p("  %d ejemplos en %.0f s" % (len(clips), time.time() - t0))
    return clips, info


VT, VP = lista_voces(False), lista_voces(True)
p("voces para entrenar: %d · voces solo para la prueba: %d (%s)" % (len(VT), len(VP), ", ".join(v[0] for v in VP)))
POS = positivas()

# Frases de libro (las transcripciones de MLS) dichas por las MISMAS voces sintéticas: así el detector no puede
# aprender «voz sintética = nexa» y tiene que fijarse en la palabra
SOLO = bool(os.environ.get("SOLO_MEDIR"))
if not SOLO:
    trozos_mls = []
    for t in frases_mls:
        w = t.split()
        for _ in range(2):
            if len(w) > 4:
                n = rng.randint(3, 9); i0 = rng.randrange(max(1, len(w) - n))
                trozos_mls.append(" ".join(w[i0:i0 + n]))
    rng.shuffle(trozos_mls)

    p("\n1. Ejemplos para entrenar")
    pos_t, _ = generar(VT, POS * 3, 40, 3, True, habla_train, 15000)
    # Quinta vuelta: más llamadas dichas por voces de mujer (espeak +f, Kokoro de mujer y sus mezclas, Piper con varias
    # hablantes), porque a una mujer que no conoce la oía menos. daniela y claude siguen fuera: son la prueba.
    VM = [v for v in VT if (v[0].startswith("espeak:") and "+f" in v[0]) or (v[0].startswith("kokoro:") and
          all(len(x) > 1 and x[1] == "f" for x in v[0][7:].split("+"))) or "sharvard" in v[0] or "mls_9972" in v[0]]
    p("  voces de mujer para reforzar: %d" % len(VM))
    if VM:
        pos_m, _ = generar(VM, POS * 2, 25, 3, True, habla_train, int(os.environ.get("TOPE_MUJER", "8000")))
        pos_t += pos_m
    trampa_t, _ = generar(VT, TRAMPAS, 30, 2, False, habla_train, 7000)
    alma_t, _ = generar(VT, ALMA_TRAIN, 4, 1, False, habla_train, 1500)
    comun_t, _ = generar(VT, FRASES_COMUNES, 15, 1, False, habla_train, 600)
    libro_t, _ = generar(VT, trozos_mls[:int(os.environ.get("FRASES_LIBRO", "2500"))], 1, 1, False, habla_train, 3000)
    p("  llamadas %d · trampas %d · voz de Nexa %d · frases comunes %d · frases de libro %d" % (
        len(pos_t), len(trampa_t), len(alma_t), len(comun_t), len(libro_t)))

    p("\n2. Rasgos")


def secuencia(audio):
    """Todos los rasgos de un audio largo, uno cada 80 ms: (n, 96)."""
    x = a_int16(audio)
    if len(x) < SR * 1.5:
        x = np.pad(x, (int(SR * 1.5) - len(x), 0))
    e = RASGOS._get_embeddings(x)
    return np.asarray(e, dtype=np.float32).reshape(-1, 96)


class Bolsa:
    """Ventanas de 16 rasgos tomadas de secuencias largas, sin copiarlas (un solo arreglo y sus comienzos)."""
    def __init__(self):
        self.partes, self.inicios, self.pesos, self.n = [], [], [], 0

    def poner(self, e, peso, paso=2):
        if len(e) < 16:
            return
        self.partes.append(e.astype(np.float16))
        self.inicios.append(self.n + np.arange(0, len(e) - 15, paso))
        self.pesos.append(np.full(len(self.inicios[-1]), peso, np.float32))
        self.n += len(e)

    def cerrar(self):
        self.E = np.concatenate(self.partes); self.I = np.concatenate(self.inicios); self.W = np.concatenate(self.pesos)
        del self.partes
        return self

    def tomar(self, idx):
        return self.E[self.I[idx][:, None] + np.arange(16)].astype(np.float32)


if not SOLO:
    Xp = rasgos(pos_t)
    neg = Bolsa()
    for grupo, peso in ((trampa_t, 3.0), (alma_t, 2.0), (comun_t, 1.5), (libro_t, 2.0)):
        for x in grupo:
            neg.poner(secuencia(x), peso, paso=1)
    del pos_t, trampa_t, alma_t, comun_t, libro_t
    for _ in range(800):
        neg.poner(secuencia(np.clip(ruido_color(CLIP * 2) * rng.uniform(0.001, 0.3), -1, 1)), 1.0)
    # Quinta vuelta: música y ruido de casa (MUSAN, sin lo que diga «no comercial»), solo la mitad de los archivos: la
    # otra mitad es la que usa la medición con ruido, así la prueba no oye lo mismo que el entrenamiento
    h_mus = 0.0
    for a in musan_mitad(0, float(os.environ.get("HORAS_MUSICA", "4"))):
        neg.poner(secuencia(a), 2.0, paso=2)
        h_mus += len(a) / SR / 3600
    p("  música y ruido de casa de entrenamiento: %.2f h" % h_mus)
    horas_neg = 0.0
    for a, _ in mls("train", H_TRAIN, saltar_h=1.0):
        neg.poner(secuencia(a), 1.0, paso=2)
        horas_neg += len(a) / SR / 3600
    neg.cerrar()
    p("  positivos %s · ventanas negativas %d (habla real de entrenamiento: %.1f h)" % (Xp.shape, len(neg.I), horas_neg))

    # ───────────────────────── 3. Entrenar ─────────────────────────
    import torch
    from torch import nn

    torch.manual_seed(11)


    class Detector(nn.Module):
        def __init__(self, ancho=64, caida=0.3):
            super().__init__()
            self.red = nn.Sequential(nn.Flatten(), nn.Linear(16 * 96, ancho), nn.LayerNorm(ancho), nn.ReLU(),
                                     nn.Linear(ancho, ancho), nn.LayerNorm(ancho), nn.ReLU(), nn.Linear(ancho, 1), nn.Sigmoid())
            self.caida = nn.Dropout(caida)

        def forward(self, x):
            r = self.red
            h = r[3](r[2](r[1](r[0](x))))
            if self.training:
                h = self.caida(h)
            h = r[6](r[5](r[4](h)))
            if self.training:
                h = self.caida(h)
            return r[8](r[7](h))


    def entrenar(Xp, bolsa, extra=None, pasos=15000, ancho=64):
        m = Detector(ancho)
        opt = torch.optim.AdamW(m.parameters(), lr=1e-3, weight_decay=1e-2)
        sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, pasos)
        Xp_t = torch.tensor(Xp)
        bce = nn.BCELoss(reduction="none")
        for paso in range(pasos):
            m.train()
            ip = torch.randint(0, len(Xp_t), (256,))
            ineg = np.random.randint(0, len(bolsa.I), 1536)
            xn = torch.tensor(bolsa.tomar(ineg)); wn = torch.tensor(bolsa.W[ineg])
            if extra is not None and len(extra) > 0:
                ie = np.random.randint(0, len(extra), 256)
                xn = torch.cat([xn, torch.tensor(extra[ie])]); wn = torch.cat([wn, torch.full((256,), 4.0)])
            x = torch.cat([Xp_t[ip], xn])
            y = torch.cat([torch.full((256,), 0.95), torch.zeros(len(xn))])
            w = torch.cat([torch.ones(256), wn * (1 + 19 * paso / pasos)])
            loss = (bce(m(x).squeeze(1), y) * w).mean()
            opt.zero_grad(); loss.backward(); opt.step(); sched.step()
            if paso % 3000 == 0:
                p("  paso %d · pérdida %.4f" % (paso, loss.item()))
        m.eval()
        return m


def puntuar(m, ventanas):
    with torch.no_grad():
        return np.concatenate([m(torch.tensor(ventanas[i:i + 4096])).squeeze(1).numpy() for i in range(0, len(ventanas), 4096)]) if len(ventanas) else np.zeros(0)


def ventanas_de(e):
    return np.stack([e[i:i + 16] for i in range(len(e) - 15)]) if len(e) >= 16 else np.zeros((0, 16, 96), np.float32)


if not SOLO:
    p("\n3. Entrenar el detector")
    modelo = entrenar(Xp, neg)
    onnx_ruta = os.path.join(SALIDA, "nexa.onnx")
    torch.onnx.export(modelo, torch.zeros(1, 16, 96), onnx_ruta, input_names=["x"], output_names=["nexa"], opset_version=13, dynamo=False)
    p("  detector guardado: %d bytes" % os.path.getsize(onnx_ruta))

    # Segundo paso: un verificador entrenado con los falsos del detector en otras horas de habla (que tampoco se usan al probar)
    p("\n3b. Verificador: los falsos del detector en %.0f h de habla que no vio" % H_MINAR)
    duros = []
    for a, _ in mls("train", H_MINAR, saltar_h=1.0 + H_TRAIN):
        v = ventanas_de(secuencia(a))
        if len(v):
            sc = puntuar(modelo, v)
            duros.extend(v[sc >= 0.1])
    duros = np.array(duros, dtype=np.float32) if duros else np.zeros((0, 16, 96), np.float32)
    p("  ventanas que lo engañaron: %d" % len(duros))
    torch.manual_seed(12)
    verificador = entrenar(Xp, neg, extra=duros, pasos=15000)
    ver_ruta = os.path.join(SALIDA, "verificador.onnx")
    torch.onnx.export(verificador, torch.zeros(1, 16, 96), ver_ruta, input_names=["x"], output_names=["nexa"], opset_version=13, dynamo=False)

import torch
if SOLO:
    # Solo medir: los modelos de la vuelta anterior (rama capturas-nexa-oido), sin reentrenar
    import onnxruntime as ort
    class Sesion:
        def __init__(self, ruta): self.s = ort.InferenceSession(ruta)
        def __call__(self, x):
            a = x.numpy().astype(np.float32)
            return torch.tensor(np.concatenate([self.s.run(None, {"x": a[i:i + 1]})[0] for i in range(len(a))]))
    modelo = Sesion(os.path.join(SALIDA, "nexa.onnx")); verificador = Sesion(os.path.join(SALIDA, "verificador.onnx"))
    p("solo medir: detector y verificador de la vuelta anterior")
# ───────────────────────── 4. Medir con lo que no vio ─────────────────────────
p("\n4. Prueba con voces y personas que no se usaron al entrenar ni al ajustar")
prueba_pos = {"sola": [], "con": [], "orden": []}
fondo_prueba = [a for a, _ in mls("dev", 0.5)]
for tipo, texto in dict.fromkeys(POS):       # sin los ejemplos repetidos del entrenamiento
    for voz in VP:
        a = decir(voz, texto, rng.uniform(0.85, 1.15))
        if a is None:
            continue
        a = normal(a, 0.5)
        for cond in ("limpio", "ruido", "lejos"):
            if cond == "limpio":
                x = a
            elif cond == "ruido":
                x = mezclar(a, ruido_color(len(a)) + tomar(fondo_prueba, len(a)), rng.uniform(5, 15))
            else:
                x = eco(normal(a, 0.08))
            prueba_pos[tipo].append(((cond, voz[0], texto), ventanas_de(secuencia(np.concatenate([np.zeros(SR, np.float32), np.clip(x, -1, 1), np.zeros(SR // 2, np.float32)])))))
otras = []
for texto in TRAMPAS + FRASES_COMUNES:
    for voz in VP:
        a = decir(voz, texto, rng.uniform(0.85, 1.15))
        if a is not None:
            otras.append(("trampa", texto, ventanas_de(secuencia(np.concatenate([np.zeros(SR, np.float32), normal(a, 0.5), np.zeros(SR // 2, np.float32)])))))
for texto in ALMA_PRUEBA:
    a = decir(rng.choice(VP), texto, rng.uniform(0.85, 1.15))
    if a is not None:
        otras.append(("alma", texto, ventanas_de(secuencia(np.concatenate([np.zeros(SR, np.float32), normal(a, 0.5), np.zeros(SR // 2, np.float32)])))))

# Habla continua de personas que no están en el entrenamiento (MLS «test»: otras personas, otros libros)
cont_a, cont_v, cont_seg = [], [], 0.0
for a, _ in mls("test", H_PRUEBA):
    v = ventanas_de(secuencia(a))
    if len(v):
        cont_a.append(puntuar(modelo, v)); cont_v.append(puntuar(verificador, v))
    cont_seg += len(a) / SR
horas = cont_seg / 3600


def decide(sa, sv, u, seguidos, uv):
    """¿Despierta? sa/sv: puntajes de cada 80 ms; pide `seguidos` trozos seguidos ≥ u y, si uv, el verificador ≥ uv."""
    if len(sa) == 0:
        return np.zeros(0, bool)
    ok = (sa >= u)
    if uv is not None:
        ok &= (sv >= uv)
    if seguidos > 1:
        c = np.convolve(ok.astype(np.int32), np.ones(seguidos, np.int32), mode="full")[:len(ok)]
        ok = c >= seguidos
    return ok


def contar(ok):
    n, ult = 0, -100
    for i in np.flatnonzero(ok):
        if i - ult > 25:
            n += 1; ult = i
    return n


pp = {t: [(c, puntuar(modelo, v), puntuar(verificador, v)) for c, v in l] for t, l in prueba_pos.items()}
oo = [(g, t, puntuar(modelo, v), puntuar(verificador, v)) for g, t, v in otras]
p("audio de prueba: %d llamadas de %d voces que no vio · %d frases trampa y de Nexa · %.1f h de habla continua de otras personas" % (
    sum(len(v) for v in pp.values()), len(VP), len(oo), horas))
filas = []
for u in (0.2, 0.3, 0.5, 0.7, 0.85):
    for seguidos in (1, 2, 3):
        for uv in (None, 0.3, 0.5, 0.8):
            r = {}
            for tipo, l in pp.items():
                r[tipo] = (sum(1 for _, a, v in l if decide(a, v, u, seguidos, uv).any()), len(l))
            ft = sum(1 for g, _, a, v in oo if g == "trampa" and decide(a, v, u, seguidos, uv).any())
            fa = sum(1 for g, _, a, v in oo if g == "alma" and decide(a, v, u, seguidos, uv).any())
            fc = sum(contar(decide(a, v, u, seguidos, uv)) for a, v in zip(cont_a, cont_v))
            filas.append((u, seguidos, uv, r, ft, fa, fc))
nt = sum(1 for g, *_ in oo if g == "trampa"); na = sum(1 for g, *_ in oo if g == "alma")
p("\numbral · seguidos · verificador | «nexa» sola | «oye/hey/hola nexa» | «nexa + orden» | trampas | voz de Nexa | falsos en %.1f h (por hora)" % horas)
mejor = None
for u, sg, uv, r, ft, fa, fc in filas:
    pct = {k: 100.0 * a / max(1, b) for k, (a, b) in r.items()}
    p("%.2f · %d · %s | %d/%d (%.0f%%) | %d/%d (%.0f%%) | %d/%d (%.0f%%) | %d/%d | %d/%d | %d (%.2f)" % (
        u, sg, "no" if uv is None else "%.1f" % uv, r["sola"][0], r["sola"][1], pct["sola"], r["con"][0], r["con"][1], pct["con"],
        r["orden"][0], r["orden"][1], pct["orden"], ft, nt, fa, na, fc, fc / max(horas, 1e-9)))
    if min(pct["sola"], pct["con"]) >= 90 and fc / max(horas, 1e-9) < 1 and (mejor is None or fc < mejor[-1]):
        mejor = (u, sg, uv, pct["sola"], pct["con"], fc)
p("\nmeta (90%% en «nexa» sola y en «oye/hey/hola nexa», y menos de un falso por hora en %.1f h): %s" % (
    horas, ("SÍ: umbral %.2f, %d seguidos, verificador %s · %.0f%% y %.0f%% · %d falsos" % mejor) if mejor else "no se llega"))
p("nota: con %.1f h de habla, aunque salgan 0 falsos solo se puede afirmar (con 95%% de confianza) menos de %.2f por hora; con %d falsos, el número es una estimación." % (
    horas, 3.0 / max(horas, 1e-9), mejor[-1] if mejor else -1))
# Dónde falla: por condición, por voz y por frase, con dos ajustes que casi llegan
for u, sg, uv in [(0.5, 1, 0.5), (0.85, 2, 0.3)]:
    p("\ndónde falla con umbral %.2f · %d seguidos · verificador %s:" % (u, sg, uv))
    for nombre, clave in (("condición", 0), ("voz", 1)):
        cuentas = {}
        for tipo, l in pp.items():
            if tipo == "orden":
                continue
            for c, a, v in l:
                k = c[clave]; t = cuentas.setdefault(k, [0, 0])
                t[0] += int(decide(a, v, u, sg, uv).any()); t[1] += 1
        p("  por %s: %s" % (nombre, " · ".join("%s %d/%d" % (k, a, b) for k, (a, b) in sorted(cuentas.items()))))
    falla = {}
    for tipo in ("sola", "con"):
        for c, a, v in pp[tipo]:
            t = falla.setdefault(c[2], [0, 0]); t[0] += int(decide(a, v, u, sg, uv).any()); t[1] += 1
    p("  por frase: %s" % " · ".join("«%s» %d/%d" % (k, a, b) for k, (a, b) in falla.items()))
    mx = {}
    for c, a, v in pp["sola"] + pp["con"]:
        if not decide(a, v, u, sg, uv).any():
            mx.setdefault(c[0], []).append(float(a.max()) if len(a) else 0.0)
    p("  puntaje más alto en las que no oyó: %s" % " · ".join("%s %s" % (k, ",".join("%.2f" % x for x in sorted(l)[-6:])) for k, l in mx.items()))
json.dump({"meta": mejor, "horas_prueba": horas}, open(os.path.join(SALIDA, "meta.json"), "w"))
p("tiempo total: %.0f min" % ((time.time() - T0) / 60))
REP.close()
