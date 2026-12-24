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
TRAMPAS = ["conexión", "anexo", "anexa", "nexo", "nexos", "next", "alexa", "necesita", "en esa", "nena", "la mesa",
           "vanessa", "texas", "sexta", "flexible", "netflix", "conexa", "anexar", "next song", "la próxima",
           "nadie", "necesito", "a esa", "ella sa", "nexus", "neza", "mesa", "pesa", "extra", "excelente", "existe",
           "anexo dos", "hay un nexo", "conexión perdida", "necesita ayuda", "en esa casa", "oye alexa", "hey alexa",
           "hola vanessa", "oye nena", "hey next", "la conexa", "nexo causal", "que se anexe", "next level"]
FRASES_COMUNES = ["mañana hay reunión a las diez", "qué rico estuvo el almuerzo", "vamos a la casa de mi abuela",
                  "el bus pasa a las seis", "pásame la sal por favor", "no sé qué decirte", "estoy cansado hoy",
                  "dónde dejaste las llaves", "llámame cuando llegues", "ya casi termino la tarea",
                  "hoy juega la selección", "me gusta esa canción", "qué hubo parce", "nos vemos el sábado"]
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
    for o in ORDENES:
        f.append(("orden", "nexa " + o))
        f.append(("orden", "oye nexa, " + o))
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
            for i in range(24):
                a, b = rng.sample(base + otras, 2)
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
def mls(division, horas):
    from huggingface_hub import list_repo_files, hf_hub_download
    import pyarrow.parquet as pq
    import soundfile as sf
    archivos = sorted(f for f in list_repo_files("facebook/multilingual_librispeech", repo_type="dataset")
                      if f.startswith("spanish/%s" % division) and f.endswith(".parquet"))
    p("MLS español %s: %d archivos" % (division, len(archivos)))
    trozos, seg = [], 0.0
    for f in archivos:
        t = pq.read_table(hf_hub_download("facebook/multilingual_librispeech", f, repo_type="dataset"), columns=["audio"])
        for fila in t.column("audio").to_pylist():
            try:
                a, sr = sf.read(io.BytesIO(fila["bytes"]), dtype="float32")
            except Exception:
                continue
            a = a16k(a if a.ndim == 1 else a.mean(1), sr)
            trozos.append(a)
            seg += len(a) / SR
            if seg >= horas * 3600:
                p("  %.2f h de habla de %d grabaciones" % (seg / 3600, len(trozos)))
                return trozos
    p("  %.2f h de habla de %d grabaciones" % (seg / 3600, len(trozos)))
    return trozos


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
habla_train = mls("train", float(os.environ.get("HORAS_TRAIN", "3")))
habla_prueba = mls("test", float(os.environ.get("HORAS_PRUEBA", "2")))

VT, VP = lista_voces(False), lista_voces(True)
p("voces para entrenar: %d · voces solo para la prueba: %d (%s)" % (len(VT), len(VP), ", ".join(v[0] for v in VP)))
POS = positivas()


def generar(voces, frases, por_frase, repeticiones, positivo, habla, tope):
    clips, info = [], []
    t0 = time.time()
    for frase in frases:
        tipo, texto = frase if isinstance(frase, tuple) else ("", frase)
        for voz in rng.sample(voces, min(por_frase, len(voces))):
            a = decir(voz, texto, rng.uniform(0.8, 1.25))
            if a is None or len(a) < SR * 0.15:
                continue
            a = normal(a[np.argmax(np.abs(a) > 0.01):], 0.5)
            for _ in range(repeticiones):
                if positivo and tipo == "orden":
                    # «nexa abre youtube»: el detector debe saltar al terminar «nexa», no al final de la orden.
                    # Se corta el audio a ~0,55 s tras el comienzo (solo «oye nexa» o «nexa»), lo de después va de fondo.
                    corte = int(SR * rng.uniform(0.55, 0.9)) if texto.startswith("nexa") else int(SR * rng.uniform(0.9, 1.3))
                    x = al_final(a[:corte])
                else:
                    x = al_final(a) if positivo else al_final(a, margen=int(SR * rng.uniform(0, 1.0)))
                clips.append(ensuciar(x, habla))
                info.append((tipo, voz[0], texto))
            if len(clips) >= tope or time.time() - T0 > float(os.environ.get("TOPE_GENERAR_S", "7200")):
                return clips, info
    p("  %d ejemplos en %.0f s" % (len(clips), time.time() - t0))
    return clips, info


p("\n1. Ejemplos para entrenar")
pos_t, _ = generar(VT, POS * 2, 30, 3, True, habla_train, 12000)
trampa_t, _ = generar(VT, TRAMPAS, 30, 2, False, habla_train, 7000)
alma_t, _ = generar(VT, ALMA_TRAIN, 4, 1, False, habla_train, 1500)
comun_t, _ = generar(VT, FRASES_COMUNES, 15, 1, False, habla_train, 600)
p("  llamadas %d · trampas %d · voz de Nexa %d · frases comunes %d" % (len(pos_t), len(trampa_t), len(alma_t), len(comun_t)))

# Habla real y ruido como negativos (ventanas de 2 s cada 1 s)
neg_habla = []
for t in habla_train:
    for i in range(0, max(1, len(t) - CLIP), SR):
        w = t[i:i + CLIP]
        if len(w) == CLIP:
            neg_habla.append(ensuciar(w, None, fuerte=False) if rng.random() < 0.3 else w)
neg_ruido = [np.clip(ruido_color(CLIP) * rng.uniform(0.001, 0.3), -1, 1) for _ in range(1500)]
p("  ventanas de habla real %d · de ruido %d" % (len(neg_habla), len(neg_ruido)))

p("\n2. Rasgos")
Xp = rasgos(pos_t)
Xn = np.concatenate([rasgos(trampa_t), rasgos(alma_t), rasgos(comun_t), rasgos(neg_habla), rasgos(neg_ruido)])
Wn = np.concatenate([np.full(len(trampa_t), 3.0), np.full(len(alma_t), 2.0), np.full(len(comun_t), 1.5),
                     np.full(len(neg_habla), 1.0), np.full(len(neg_ruido), 1.0)]).astype(np.float32)
p("  positivos %s · negativos %s" % (Xp.shape, Xn.shape))
del pos_t, trampa_t, alma_t, comun_t, neg_habla, neg_ruido

# ───────────────────────── 3. Entrenar ─────────────────────────
import torch
from torch import nn

torch.manual_seed(11)


class Detector(nn.Module):
    def __init__(self, ancho=64):
        super().__init__()
        self.red = nn.Sequential(nn.Flatten(), nn.Linear(16 * 96, ancho), nn.LayerNorm(ancho), nn.ReLU(),
                                 nn.Linear(ancho, ancho), nn.LayerNorm(ancho), nn.ReLU(), nn.Linear(ancho, 1), nn.Sigmoid())

    def forward(self, x):
        return self.red(x)


def entrenar(Xp, Xn, Wn, pasos=12000, ancho=64):
    m = Detector(ancho)
    opt = torch.optim.AdamW(m.parameters(), lr=1e-3, weight_decay=1e-3)
    Xp_t, Xn_t, Wn_t = torch.tensor(Xp), torch.tensor(Xn), torch.tensor(Wn)
    bce = nn.BCELoss(reduction="none")
    for paso in range(pasos):
        ip = torch.randint(0, len(Xp_t), (256,))
        ineg = torch.randint(0, len(Xn_t), (768,))
        x = torch.cat([Xp_t[ip], Xn_t[ineg]])
        y = torch.cat([torch.ones(256), torch.zeros(768)])
        # Los falsos despertares cuestan más a medida que avanza (como openWakeWord)
        w = torch.cat([torch.ones(256), Wn_t[ineg] * (1 + 9 * paso / pasos)])
        out = m(x).squeeze(1)
        loss = (bce(out, y) * w).mean()
        opt.zero_grad(); loss.backward(); opt.step()
        if paso % 2000 == 0:
            p("  paso %d · pérdida %.4f" % (paso, loss.item()))
    m.eval()
    return m


p("\n3. Entrenar")
modelo = entrenar(Xp, Xn, Wn)
onnx_ruta = os.path.join(SALIDA, "nexa.onnx")
torch.onnx.export(modelo, torch.zeros(1, 16, 96), onnx_ruta, input_names=["x"], output_names=["nexa"], opset_version=13, dynamo=False)
p("  modelo guardado: %d bytes" % os.path.getsize(onnx_ruta))
del Xp, Xn

# ───────────────────────── 4. Medir con lo que no vio ─────────────────────────
from openwakeword.model import Model as OWW


DET = OWW(wakeword_models=[onnx_ruta], inference_framework="onnx")


def puntajes(audio):
    d = DET
    d.reset()
    x = a_int16(audio)
    s = []
    for i in range(0, len(x) - 1279, 1280):
        r = d.predict(x[i:i + 1280])
        s.append(list(r.values())[0])
    return np.array(s)


def despierta(audio, umbral):
    return bool(np.max(puntajes(np.concatenate([np.zeros(SR, np.float32), audio, np.zeros(SR // 2, np.float32)]))) >= umbral)


p("\n4. Prueba con voces y habla que no vio al entrenar")
UMBRALES = [0.3, 0.5, 0.7, 0.85, 0.95]
prueba_pos = {"sola": [], "con": [], "orden": []}
for tipo, texto in POS:
    for voz in VP:
        a = decir(voz, texto, rng.uniform(0.85, 1.15))
        if a is None:
            continue
        a = normal(a, 0.5)
        for cond in ("limpio", "ruido", "lejos"):
            if cond == "limpio":
                x = a
            elif cond == "ruido":
                x = mezclar(a, ruido_color(len(a)) + tomar(habla_prueba, len(a)), rng.uniform(5, 15))
            else:
                x = eco(normal(a, 0.08))
            prueba_pos[tipo].append((cond, np.clip(x, -1, 1).astype(np.float32)))
pp = {t: [(c, np.max(puntajes(np.concatenate([np.zeros(SR, np.float32), x, np.zeros(SR // 2, np.float32)])))) for c, x in v]
      for t, v in prueba_pos.items()}

trampas_p = []
for texto in TRAMPAS + FRASES_COMUNES:
    for voz in VP:
        a = decir(voz, texto, rng.uniform(0.85, 1.15))
        if a is not None:
            trampas_p.append((texto, normal(a, 0.5)))
alma_p = []
for texto in ALMA_PRUEBA:
    voz = rng.choice(VP)
    a = decir(voz, texto, rng.uniform(0.85, 1.15))
    if a is not None:
        alma_p.append((texto, normal(a, 0.5)))
pt = [(t, np.max(puntajes(np.concatenate([np.zeros(SR, np.float32), a, np.zeros(SR // 2, np.float32)])))) for t, a in trampas_p]
pa = [(t, np.max(puntajes(np.concatenate([np.zeros(SR, np.float32), a, np.zeros(SR // 2, np.float32)])))) for t, a in alma_p]

# Habla continua de otras personas: se cuentan los despertares (con 2 s de pausa entre uno y otro)
continua = np.concatenate(habla_prueba)
horas = len(continua) / SR / 3600
sc = puntajes(continua)


def contar(s, umbral):
    n, ult = 0, -100
    for i, v in enumerate(s):
        if v >= umbral and i - ult > 25:
            n += 1
            ult = i
    return n


p("habla continua de prueba: %.2f h · trampas: %d · voz de Nexa: %d" % (horas, len(pt), len(pa)))
mejor = None
for u in UMBRALES:
    linea = []
    total_b = total_n = 0
    for tipo in ("sola", "con", "orden"):
        b = sum(1 for _, s in pp[tipo] if s >= u)
        linea.append("%s %d/%d (%.0f%%)" % ({"sola": "«nexa» sola", "con": "«oye/hey/hola nexa»", "orden": "«nexa + orden»"}[tipo],
                                             b, len(pp[tipo]), 100 * b / max(1, len(pp[tipo]))))
        total_b += b; total_n += len(pp[tipo])
    por_cond = {}
    for tipo in pp:
        for c, s in pp[tipo]:
            x, y = por_cond.get(c, (0, 0)); por_cond[c] = (x + (s >= u), y + 1)
    ft = [t for t, s in pt if s >= u]
    fa = [t for t, s in pa if s >= u]
    fh = contar(sc, u) / max(horas, 1e-9)
    p("\n== umbral %.2f ==" % u)
    p("aciertos: %d de %d (%.0f%%) · %s" % (total_b, total_n, 100 * total_b / total_n, " · ".join(linea)))
    p("  por condición: " + " · ".join("%s %d/%d" % (c, x, y) for c, (x, y) in por_cond.items()))
    p("falsos en habla continua: %d en %.2f h = %.2f por hora" % (contar(sc, u), horas, fh))
    p("falsos con trampas y frases comunes: %d de %d%s" % (len(ft), len(pt), (" · " + " | ".join(sorted(set(ft))[:8])) if ft else ""))
    p("falsos con la voz de Nexa: %d de %d" % (len(fa), len(pa)))
    if total_b / total_n >= 0.9 and fh < 1 and (mejor is None or u < mejor[0]):
        mejor = (u, total_b / total_n, fh)
p("\nmeta (90%% y menos de un falso por hora): %s" % ("SÍ, umbral %.2f: %.0f%% y %.2f por hora" % (mejor[0], 100 * mejor[1], mejor[2]) if mejor else "no se llega"))
json.dump({"umbrales": UMBRALES, "meta": mejor}, open(os.path.join(SALIDA, "meta.json"), "w"))
p("tiempo total: %.0f min" % ((time.time() - T0) / 60))
REP.close()
