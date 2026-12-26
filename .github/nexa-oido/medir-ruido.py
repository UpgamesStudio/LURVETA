#!/usr/bin/env python3
"""
Mide el detector de «nexa» QUE VA EN LA APP (nexa.bin y verificador.bin de la rama dada) con audio de una casa de verdad:
música con y sin voz, tele (habla con música de fondo), charla en español de Colombia, habla espontánea, golpes y ruidos.
Compara la regla de hoy (0.6.10) con reglas de «segunda comprobación muda» y dice cuántos despertares falsos por hora
quedan y cuántas llamadas de verdad se pierden, también dichas con música o ruido de fondo.

Solo mide: no entrena ni cambia la app. Nada del audio se guarda en los resultados.

Uso: medir-ruido.py <salida/> <carpeta con nexa.bin y verificador.bin> <carpeta con melspectrogram.onnx y embedding_model.onnx>
"""
import io, json, os, random, struct, subprocess, sys, tarfile, time, wave, zipfile
import numpy as np
import onnxruntime as ort

T0 = time.time()
SALIDA, APP, BASE = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(SALIDA, exist_ok=True)
REP = open(os.path.join(SALIDA, "informe.txt"), "w", encoding="utf-8")
SR = 16000
rng = random.Random(23)
nrng = np.random.default_rng(23)
H = lambda k, d: float(os.environ.get(k, d))


def p(*a):
    s = " ".join(str(x) for x in a)
    print("[%5.0fs] %s" % (time.time() - T0, s), flush=True)
    REP.write(s + "\n")
    REP.flush()


def a16k(a, sr):
    a = np.asarray(a, dtype=np.float32)
    if a.ndim > 1:
        a = a.mean(axis=1)
    if sr == SR:
        return a
    n = int(len(a) * SR / sr)
    return np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a).astype(np.float32)


# ───────────────────────── El detector de la app ─────────────────────────
mel = ort.InferenceSession(os.path.join(BASE, "melspectrogram.onnx"))
emb = ort.InferenceSession(os.path.join(BASE, "embedding_model.onnx"))


def leer_bin(ruta):
    """El mismo formato que DetectorNexa.Clasificador.leer: dos capas con normalización y una salida."""
    b = open(ruta, "rb").read()
    o = [0]

    def i32():
        v = struct.unpack_from("<i", b, o[0]); o[0] += 4; return v[0]

    def fl(n):
        v = np.frombuffer(b, dtype="<f4", count=n, offset=o[0]); o[0] += 4 * n; return v.astype(np.float32)

    assert i32() == 0x4e455841, "no es el detector de nexa"
    ent, ancho = i32(), i32()
    w1 = fl(ancho * ent).reshape(ancho, ent); b1, g1, e1 = fl(ancho), fl(ancho), fl(ancho)
    w2 = fl(ancho * ancho).reshape(ancho, ancho); b2, g2, e2 = fl(ancho), fl(ancho), fl(ancho)
    w3 = fl(ancho); b3 = fl(1)[0]
    return (w1, b1, g1, e1, w2, b2, g2, e2, w3, b3)


def capa(x, w, b, g, e):
    y = x @ w.T + b
    m = y.mean(1, keepdims=True); v = ((y - m) ** 2).mean(1, keepdims=True)
    return np.maximum(0, (y - m) / np.sqrt(v + 1e-5) * g + e)


def mlp(m, X):
    w1, b1, g1, e1, w2, b2, g2, e2, w3, b3 = m
    h = capa(capa(X, w1, b1, g1, e1), w2, b2, g2, e2)
    return 1 / (1 + np.exp(-(h @ w3 + b3)))


DET = leer_bin(os.path.join(APP, "nexa.bin"))
VER = leer_bin(os.path.join(APP, "verificador.bin")) if os.path.exists(os.path.join(APP, "verificador.bin")) else None


def rasgos(x):
    """Rasgos de 80 ms (como openWakeWord), del audio en números de 16 bits."""
    m = np.squeeze(mel.run(None, {mel.get_inputs()[0].name: x.astype(np.float32)[None]})[0]) / 10 + 2
    v = [m[i:i + 76] for i in range(0, len(m) - 75, 8)]
    if not v:
        return np.zeros((0, 96), np.float32)
    v = np.array(v, np.float32)[:, :, :, None]
    return np.concatenate([np.asarray(emb.run(None, {emb.get_inputs()[0].name: v[i:i + 128]})[0]).reshape(-1, 96)
                           for i in range(0, len(v), 128)])


def puntajes(x):
    """Puntaje del detector y del verificador por cada trozo de 80 ms. Audio largo: por bloques de 60 s que se solapan."""
    x16 = np.clip(x * 32767, -32768, 32767).astype(np.float32)
    BL, SOL = 60 * SR, 3 * SR
    sd, sv = [], []
    ini = 0
    primero = True
    while ini < len(x16):
        bl = x16[max(0, ini - (0 if primero else SOL)):ini + BL]
        e = rasgos(bl)
        if len(e) >= 16:
            w = np.stack([e[i:i + 16].reshape(-1) for i in range(len(e) - 15)]).astype(np.float32)
            a = mlp(DET, w); b = mlp(VER, w) if VER is not None else np.ones_like(a)
            if not primero:
                k = int(round(SOL / SR / 0.08)) - 16
                a, b = a[max(0, k):], b[max(0, k):]
            sd.append(a); sv.append(b)
        primero = False
        ini += BL
    if not sd:
        return np.zeros(0, np.float32), np.zeros(0, np.float32)
    return np.concatenate(sd), np.concatenate(sv)


# ───────────────────────── Reglas ─────────────────────────
# hoy (0.6.10): un trozo con detector ≥ 0,85 y verificador ≥ 0,5 despierta
# muda(K, n, u, v, m): tras ese primer trozo, se miran los K trozos siguientes (K×80 ms, en silencio): despierta solo si
# al menos n de ellos pasan detector ≥ u y verificador ≥ v, y el detector llega a m. Si no, vuelve a dormir sin hacer
# nada y no mira de nuevo durante `pausa` trozos.
REGLAS = [("hoy (0.6.10)", None)]
for K in (4, 6, 8, 10):
    for n in (2, 3, 4, 5, 6):
        if n > K:
            continue
        for u in (0.85, 0.92):
            for v in (0.5, 0.7, 0.85):
                for m in (0.9, 0.95, 0.97):
                    REGLAS.append(("muda K=%d n=%d u=%.2f v=%.2f m=%.2f" % (K, n, u, v, m), (K, n, u, v, m)))


def despertares(sd, sv, regla, pausa=25):
    """Índices de los trozos donde despertaría (y cuántos trozos de espera agregó la confirmación)."""
    t, demoras = [], []
    i, N = 0, len(sd)
    while i < N:
        if not (sd[i] >= 0.85 and sv[i] >= 0.5):
            i += 1; continue
        if regla is None:
            t.append(i); demoras.append(0); i += 25; continue
        K, n, u, v, m = regla
        ok, cuenta, maximo = None, 0, 0.0
        for j in range(i, min(N, i + K)):
            if sd[j] >= u and sv[j] >= v:
                cuenta += 1
            maximo = max(maximo, sd[j])
            if cuenta >= n and maximo >= m:
                ok = j; break
        if ok is not None:
            t.append(ok); demoras.append(ok - i); i = ok + 25
        else:
            i += pausa
    return t, demoras


# ───────────────────────── Audio de una casa ─────────────────────────
from huggingface_hub import hf_hub_download, list_repo_files
import soundfile as sf

EXT = (".wav", ".flac", ".mp3", ".ogg", ".au", ".m4a", ".opus")


def decodificar(datos, nombre=""):
    try:
        a, sr = sf.read(io.BytesIO(datos), dtype="float32")
        return a16k(a, sr)
    except Exception:
        pass
    try:
        r = subprocess.run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", str(SR), "-f", "f32le", "pipe:1"],
                           input=datos, capture_output=True, timeout=120)
        a = np.frombuffer(r.stdout, np.float32)
        return a if len(a) else None
    except Exception:
        return None


def de_hf(repo, horas, dentro=(), fuera=(), columna_filtro=None, valores=None):
    """Audio de un conjunto de Hugging Face (parquet o archivos comprimidos), hasta `horas`. Dice qué encontró."""
    try:
        fs = list_repo_files(repo, repo_type="dataset")
    except Exception as e:
        p("  %s: no se pudo listar (%s)" % (repo, repr(e)[:120])); return
    sel = [f for f in fs if all(d in f for d in dentro) and not any(x in f for x in fuera)]
    pq = sorted(f for f in sel if f.endswith(".parquet"))
    arch = sorted(f for f in sel if f.endswith((".tar.gz", ".tgz", ".tar", ".zip")))
    sueltos = sorted(f for f in sel if f.lower().endswith(EXT))
    p("  %s: %d parquet, %d comprimidos, %d sueltos (de %d archivos)" % (repo, len(pq), len(arch), len(sueltos), len(fs)))
    seg = 0.0
    if pq:
        import pyarrow.parquet as pqm
        rng.shuffle(pq)
        for f in pq:
            try:
                pf = pqm.ParquetFile(hf_hub_download(repo, f, repo_type="dataset"))
            except Exception as e:
                p("    %s no bajó: %s" % (f, repr(e)[:100])); continue
            cols = pf.schema_arrow.names
            ca = next((c for c in cols if c.lower() in ("audio", "audios", "sound", "wav")), None)
            if ca is None:
                p("    %s sin columna de audio (%s)" % (f, cols[:8])); continue
            leer = [ca] + ([columna_filtro] if columna_filtro and columna_filtro in cols else [])
            for lote in pf.iter_batches(batch_size=32, columns=leer):
                filas = lote.column(ca).to_pylist()
                filtro = lote.column(columna_filtro).to_pylist() if len(leer) > 1 else [None] * len(filas)
                for fila, fv in zip(filas, filtro):
                    if valores and not any(str(x).lower() in str(fv).lower() for x in valores):
                        continue
                    a = None
                    if isinstance(fila, dict):
                        if fila.get("bytes"):
                            a = decodificar(fila["bytes"])
                        elif fila.get("array") is not None:
                            a = a16k(np.asarray(fila["array"], np.float32), int(fila.get("sampling_rate") or SR))
                    if a is None or len(a) < SR // 2:
                        continue
                    seg += len(a) / SR
                    yield a
                    if seg >= horas * 3600:
                        return
    for f in arch:
        try:
            ruta = hf_hub_download(repo, f, repo_type="dataset")
        except Exception as e:
            p("    %s no bajó: %s" % (f, repr(e)[:100])); continue
        try:
            if f.endswith(".zip"):
                z = zipfile.ZipFile(ruta)
                miembros = [(n, lambda n=n: z.read(n)) for n in z.namelist() if n.lower().endswith(EXT)]
            else:
                t = tarfile.open(ruta)
                miembros = [(m.name, lambda m=m: t.extractfile(m).read()) for m in t.getmembers() if m.isfile() and m.name.lower().endswith(EXT)]
        except Exception as e:
            p("    %s no abrió: %s" % (f, repr(e)[:100])); continue
        rng.shuffle(miembros)
        for nombre, datos in miembros:
            if valores and not any(str(x).lower() in nombre.lower() for x in valores):
                continue
            a = decodificar(datos(), nombre)
            if a is None or len(a) < SR // 2:
                continue
            seg += len(a) / SR
            yield a
            if seg >= horas * 3600:
                return
    for f in sueltos[:4000]:
        try:
            a = decodificar(open(hf_hub_download(repo, f, repo_type="dataset"), "rb").read(), f)
        except Exception:
            continue
        if a is None:
            continue
        seg += len(a) / SR
        yield a
        if seg >= horas * 3600:
            return


def juntar(gen, horas, nombre):
    """Una sola tira de audio con todo, con 0,3 s de silencio entre trozos y volumen de habitación."""
    partes, seg = [], 0.0
    for a in gen:
        a = a / (np.max(np.abs(a)) + 1e-6) * rng.uniform(0.15, 0.6)
        partes.append(a.astype(np.float32)); partes.append(np.zeros(int(0.3 * SR), np.float32))
        seg += len(a) / SR
        if seg >= horas * 3600:
            break
    p("  %s: %.2f h juntadas" % (nombre, seg / 3600))
    return np.concatenate(partes) if partes else np.zeros(0, np.float32)


FUENTES = {
    # nombre: (lista de (repo, horas, dentro, fuera, columna_filtro, valores))
    "música (varios géneros, con y sin voz)": [("marsyas/gtzan", H("H_MUSICA", 3), (), (), None, None),
                                              ("lewtun/music_genres", H("H_MUSICA", 3), (), (), None, None)],
    "música latina y pop con voz": [("lewtun/music_genres", H("H_MUSICA_LATINA", 2), (), (), "genre", ("latin", "international", "pop", "hip-hop", "rock", "electronic")),
                                    ("lewtun/music_genres_small", H("H_MUSICA_LATINA", 2), (), (), "genre", ("latin", "international", "pop", "hip-hop", "rock"))],
    "charla en español de Colombia": [("ylacombe/google-colombian-spanish", H("H_COLOMBIA", 3), (), (), None, None)],
    "habla espontánea en español (parlamento)": [("facebook/voxpopuli", H("H_ESPONTANEA", 2), ("es",), ("train",), None, None),
                                                 ("google/fleurs", H("H_ESPONTANEA", 2), ("es_419",), ("train",), None, None)],
    "golpes y ruidos de la casa": [("ashraq/esc50", H("H_RUIDO", 3), (), (), None, None),
                                   ("karolpiczak/ESC-50", H("H_RUIDO", 3), (), (), None, None)],
    "libros leídos (la medida de antes)": [("facebook/multilingual_librispeech", H("H_LIBROS", 1.5), ("spanish/test",), (), None, None)],
}

p("Detector de la app:", os.path.join(APP, "nexa.bin"), "· verificador:", "sí" if VER is not None else "no")
p("1. Audio de una casa (Hugging Face; solo se mide, no se guarda)")
NEG = {}
if os.environ.get("NEG_LOCAL"):
    import glob
    for d in sorted(glob.glob(os.path.join(os.environ["NEG_LOCAL"], "*"))):
        def gen(d=d):
            for f in sorted(glob.glob(os.path.join(d, "*.wav"))):
                yield decodificar(open(f, "rb").read())
        NEG[os.path.basename(d)] = juntar(gen(), 10, os.path.basename(d))
    FUENTES = {}
for nombre, cands in FUENTES.items():
    tira = np.zeros(0, np.float32)
    for repo, horas, dentro, fuera, cf, vals in cands:
        tira = juntar(de_hf(repo, horas, dentro, fuera, cf, vals), horas, nombre + " ← " + repo)
        if len(tira) > 600 * SR:
            break
    if len(tira) > 60 * SR:
        NEG[nombre] = tira
# Tele: habla espontánea o de Colombia con música debajo
musica = NEG.get("música (varios géneros, con y sin voz)", NEG.get("música latina y pop con voz", np.zeros(0, np.float32)))
habla = NEG.get("charla en español de Colombia", NEG.get("habla espontánea en español (parlamento)", np.zeros(0, np.float32)))
if len(musica) > 60 * SR and len(habla) > 60 * SR:
    n = min(len(habla), len(musica), int(H("H_TELE", 2) * 3600 * SR))
    NEG["tele (habla con música debajo)"] = (habla[:n] + musica[-n:] * 0.5).astype(np.float32)

# ───────────────────────── Llamadas de verdad ─────────────────────────
p("2. Llamadas de verdad, solas y con música, tele o ruido de fondo")
VOCES = []
for v in ("es-419", "es", "es-419+f3", "es+f2", "es+m3", "es-419+m7"):
    VOCES.append(("espeak:" + v, v))
PIPER = {}
try:
    from piper import PiperVoice
    for ruta in ("es/es_AR/daniela/high/es_AR-daniela-high", "es/es_MX/claude/high/es_MX-claude-high", "es/es_MX/ald/medium/es_MX-ald-medium"):
        try:
            m = hf_hub_download("rhasspy/piper-voices", ruta + ".onnx"); hf_hub_download("rhasspy/piper-voices", ruta + ".onnx.json")
            PIPER[ruta.split("/")[-1]] = PiperVoice.load(m); VOCES.append(("piper:" + ruta.split("/")[-1], ruta.split("/")[-1]))
        except Exception as e:
            p("  Piper %s no cargó: %s" % (ruta, repr(e)[:120]))
except Exception as e:
    p("  Piper no arrancó:", repr(e)[:200])


def decir(voz, texto, vel=1.0):
    tipo = voz[0].split(":")[0]
    try:
        if tipo == "espeak":
            w = subprocess.run(["espeak-ng", "-v", voz[1], "-s", str(int(160 * vel)), "-p", str(rng.randint(35, 70)), "--stdout", texto], capture_output=True).stdout
            with wave.open(io.BytesIO(w)) as r:
                return a16k(np.frombuffer(r.readframes(r.getnframes()), np.int16).astype(np.float32) / 32768, r.getframerate())
        if tipo == "piper":
            v = PIPER[voz[1]]
            try:
                from piper import SynthesisConfig
                cfg = SynthesisConfig(length_scale=1.0 / vel, noise_scale=rng.uniform(0.5, 0.9), noise_w_scale=rng.uniform(0.6, 1.0))
                a = np.concatenate([c.audio_int16_array for c in v.synthesize(texto, syn_config=cfg)]).astype(np.float32) / 32768
            except ImportError:
                a = np.frombuffer(b"".join(v.synthesize_stream_raw(texto, length_scale=1.0 / vel)), np.int16).astype(np.float32) / 32768
            return a16k(a, v.config.sample_rate)
    except Exception:
        return None


LLAMADAS = {"«nexa» sola": ["nexa", "¡nexa!", "nexa?"],
            "«oye/hey/hola nexa»": ["oye nexa", "hey nexa", "hola nexa", "oye, nexa"],
            "«nexa» y una orden": ["nexa, abre youtube", "nexa, qué hora es", "nexa, llama a mamá", "nexa, cállate", "nexa, sube el volumen", "nexa, pon música"]}


def fondo_de(tira, n):
    if len(tira) <= n:
        return None
    i = rng.randrange(0, len(tira) - n)
    return tira[i:i + n]


FONDOS = [("en silencio", None, None)]
if len(musica):
    FONDOS += [("con música a 10 dB", musica, 10), ("con música fuerte (5 dB)", musica, 5)]
if "tele (habla con música debajo)" in NEG:
    FONDOS.append(("con la tele a 10 dB", NEG["tele (habla con música debajo)"], 10))
if "golpes y ruidos de la casa" in NEG:
    FONDOS.append(("con ruido de la casa a 10 dB", NEG["golpes y ruidos de la casa"], 10))

POS = []          # (tipo, fondo, audio, inicio_de_la_voz)
for voz in VOCES:
    for tipo, frases in LLAMADAS.items():
        for fr in frases:
            for vel in (0.9, 1.1):
                a = decir(voz, fr, vel)
                if a is None or len(a) < SR // 4:
                    continue
                a = a / (np.max(np.abs(a)) + 1e-6) * rng.uniform(0.3, 0.7)
                for fnom, ftira, snr in FONDOS:
                    lead = int(1.6 * SR)
                    clip = np.concatenate([np.zeros(lead, np.float32), a, np.zeros(int(1.2 * SR), np.float32)])
                    if ftira is not None:
                        f = fondo_de(ftira, len(clip))
                        if f is None:
                            continue
                        clip = clip + f * (np.sqrt(np.mean(a ** 2)) / (np.sqrt(np.mean(f ** 2)) + 1e-9)) / (10 ** (snr / 20))
                    else:
                        clip = clip + nrng.normal(0, 0.002, len(clip)).astype(np.float32)
                    POS.append((tipo, fnom, np.clip(clip, -1, 1).astype(np.float32), lead))
p("  %d voces, %d llamadas en total" % (len(VOCES), len(POS)))

# ───────────────────────── Medición ─────────────────────────
p("3. Puntajes")
NEGP = {}
for k, tira in NEG.items():
    NEGP[k] = (puntajes(tira), len(tira) / SR / 3600)
    p("  %s: %.2f h" % (k, NEGP[k][1]))
POSP = []
for tipo, fnom, clip, lead in POS:
    sd, sv = puntajes(clip)
    POSP.append((tipo, fnom, sd, sv, int(lead / SR / 0.08) - 16))

res = []
for nombre, regla in REGLAS:
    fila = {"regla": nombre, "falsos": {}, "aciertos": {}, "demora_ms": 0}
    for k, ((sd, sv), horas) in NEGP.items():
        t, _ = despertares(sd, sv, regla)
        fila["falsos"][k] = (len(t), horas)
    dem = []
    for tipo, fnom, sd, sv, ini in POSP:
        t, d = despertares(sd, sv, regla)
        ok = [x for x, dd in zip(t, d) if x >= ini - 2]
        key = tipo + " · " + fnom
        b, n = fila["aciertos"].get(key, (0, 0))
        fila["aciertos"][key] = (b + (1 if ok else 0), n + 1)
        if ok:
            dem.append(d[t.index(ok[0])])
    fila["demora_ms"] = int(np.mean(dem) * 80) if dem else 0
    res.append(fila)

json.dump(res, open(os.path.join(SALIDA, "medida.json"), "w"), ensure_ascii=False, indent=1)


def total_falsos(f):
    n = sum(v[0] for v in f["falsos"].values()); h = sum(v[1] for v in f["falsos"].values())
    return n, h


def aciertos(f, filtro=lambda k: True):
    b = sum(v[0] for k, v in f["aciertos"].items() if filtro(k)); n = sum(v[1] for k, v in f["aciertos"].items() if filtro(k))
    return b, n


p("\n4. Resultados (falsos por hora en cada audio; aciertos por tipo de llamada y fondo)")
hoy = res[0]
cand = sorted(res[1:], key=lambda f: (-(aciertos(f, lambda k: "silencio" in k)[0]), total_falsos(f)[0]))
mostrar = [hoy] + cand[:12]
cats = list(NEGP.keys())
for f in mostrar:
    n, h = total_falsos(f)
    b, t = aciertos(f)
    bs, ts = aciertos(f, lambda k: "silencio" in k)
    p("\n%s · demora extra %d ms" % (f["regla"], f["demora_ms"]))
    p("  falsos: %d en %.1f h (%.2f por hora) · " % (n, h, n / max(h, 1e-6)) + " · ".join("%s %d (%.2f/h)" % (k, f["falsos"][k][0], f["falsos"][k][0] / max(f["falsos"][k][1], 1e-6)) for k in cats))
    p("  aciertos: %d/%d en total · en silencio %d/%d" % (b, t, bs, ts))
    for k in sorted(f["aciertos"]):
        p("    %s: %d/%d" % (k, *f["aciertos"][k]))

# Sin perder ni una llamada en silencio frente a hoy, la que menos falsos deja
bh = aciertos(hoy, lambda k: "silencio" in k)[0]
sin_perder = [f for f in res[1:] if aciertos(f, lambda k: "silencio" in k)[0] >= bh]
if sin_perder:
    mejor = min(sin_perder, key=lambda f: (total_falsos(f)[0], -aciertos(f)[0], f["demora_ms"]))
    p("\nMEJOR SIN PERDER LLAMADAS EN SILENCIO: %s · falsos %d (hoy %d) · aciertos %d/%d (hoy %d/%d) · demora %d ms" % (
        mejor["regla"], total_falsos(mejor)[0], total_falsos(hoy)[0], *aciertos(mejor), *aciertos(hoy), mejor["demora_ms"]))
else:
    p("\nNinguna regla muda conserva todas las llamadas en silencio de hoy.")
# Con música sonando en el teléfono la app puede usar otra regla: la que menos falsos deja con música y tele sin perder
# llamadas dichas con música frente a hoy
mus = [k for k in NEGP if "música" in k or "tele" in k]
if mus:
    fm = lambda f: sum(f["falsos"][k][0] for k in mus)
    bm = aciertos(hoy, lambda k: "música" in k or "tele" in k)[0]
    ok = [f for f in res[1:] if aciertos(f, lambda k: "música" in k or "tele" in k)[0] >= bm * 0.9]
    if ok:
        mm = min(ok, key=lambda f: (fm(f), -aciertos(f)[0], f["demora_ms"]))
        p("MEJOR CON MÚSICA (pierde como mucho 10%% de llamadas con música): %s · falsos con música/tele %d (hoy %d) · aciertos con música %d/%d (hoy %d/%d) · en silencio %d/%d · demora %d ms" % (
            mm["regla"], fm(mm), fm(hoy), *aciertos(mm, lambda k: "música" in k or "tele" in k), *aciertos(hoy, lambda k: "música" in k or "tele" in k), *aciertos(mm, lambda k: "silencio" in k), mm["demora_ms"]))
p("listo en %.0f s" % (time.time() - T0))
