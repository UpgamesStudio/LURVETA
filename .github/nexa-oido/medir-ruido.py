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
for f in (None, 0.35, 0.6):
    for K in (4, 6, 8):
        for n in (2, 3, 4):
            for u in (0.85, 0.92):
                for v in (0.5, 0.7):
                    for m in (0.9, 0.95):
                        REGLAS.append(("muda K=%d n=%d u=%.2f v=%.2f m=%.2f%s" % (K, n, u, v, m, "" if f is None else " pausa<%.2f" % f), (K, n, u, v, m, f)))
    if f is not None:
        REGLAS.append(("hoy + pausa<%.2f" % f, (1, 1, 0.85, 0.5, 0.85, f)))


def energia(x):
    """El nivel de cada trozo de 80 ms (para ver si hubo una pausa antes del nombre)."""
    n = len(x) // 1280
    return np.sqrt(np.mean(x[:n * 1280].reshape(n, 1280) ** 2, axis=1) + 1e-12) if n else np.zeros(0)


def hubo_pausa(E, j, f):
    """¿Antes del nombre hubo una pausa? Al llamar a alguien se empieza a hablar; al nombrarlo en una charla, no."""
    k = int((0.08 * j + 1.96) / 0.08)
    pre, pal = E[max(0, k - 13):max(0, k - 9)], E[max(0, k - 8):k + 1]
    if len(pre) == 0 or len(pal) == 0:
        return True
    return float(np.median(pre)) < f * float(np.max(pal))


def despertares(sd, sv, regla, pausa=25, E=None):
    """Índices de los trozos donde despertaría (y cuántos trozos de espera agregó la confirmación)."""
    t, demoras = [], []
    i, N = 0, len(sd)
    while i < N:
        if not (sd[i] >= 0.85 and sv[i] >= 0.5):
            i += 1; continue
        if regla is None:
            t.append(i); demoras.append(0); i += 25; continue
        K, n, u, v, m, fp = regla
        ok, cuenta, maximo = None, 0, 0.0
        for j in range(i, min(N, i + K)):
            if sd[j] >= u and sv[j] >= v:
                cuenta += 1
            maximo = max(maximo, sd[j])
            if cuenta >= n and maximo >= m:
                ok = j; break
        if ok is not None and fp is not None and E is not None and not hubo_pausa(E, ok, fp):
            ok = None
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


# Solo audio cuya licencia deja usarlo así (medir un producto): MUSAN (Creative Commons; se usa solo lo que su
# ANNOTATIONS o LICENSE marque sin «no comercial»), habla de Colombia (CC BY-SA 4.0), VoxPopuli (CC0), FLEURS (CC BY 4.0)
# y MLS (CC BY 4.0). Nada de conjuntos «solo investigación» ni «no comercial».
FUENTES = {
    "charla en español de Colombia": [("ylacombe/google-colombian-spanish", H("H_COLOMBIA", 3), (), (), None, None)],
    "habla espontánea en español (parlamento)": [("facebook/voxpopuli", H("H_ESPONTANEA", 2), ("es",), ("train",), None, None),
                                                 ("google/fleurs", H("H_ESPONTANEA", 2), ("es_419",), ("train",), None, None)],
    "libros leídos (la medida de antes)": [("facebook/multilingual_librispeech", H("H_LIBROS", 1.5), ("spanish/test",), (), None, None)],
}


def musan(sub, horas, voz=None):
    """Audio de MUSAN ya bajado (lo baja el flujo desde OpenSLR, sin guardarlo): música con o sin voz, o ruido.
    Se salta todo archivo cuya licencia diga «no comercial» (NC)."""
    raiz = os.environ.get("MUSAN", "")
    base = os.path.join(raiz, sub)
    if not raiz or not os.path.isdir(base):
        p("  MUSAN/%s: no está" % sub); return
    import glob
    malos, notas = set(), {}
    carpetas_nc = set()
    for lic in glob.glob(os.path.join(base, "*", "LICENSE")) + glob.glob(os.path.join(base, "*", "README")):
        txt = open(lic, encoding="utf-8", errors="ignore").read()
        if re.search(r"non.?commercial|by-nc|\bnc\b", txt, re.I) and not re.search(r"ANNOTATIONS", txt):
            carpetas_nc.add(os.path.basename(os.path.dirname(lic)))
    if carpetas_nc:
        p("  MUSAN/%s: carpetas fuera por licencia no comercial: %s" % (sub, ", ".join(sorted(carpetas_nc))))
    for anot in glob.glob(os.path.join(base, "*", "ANNOTATIONS")):
        for l in open(anot, encoding="utf-8", errors="ignore"):
            partes = l.split()
            if not partes:
                continue
            nombre = partes[0]
            if re.search(r"\bnc\b|non.?commercial|by-nc", l, re.I):
                malos.add(nombre)
            notas[nombre] = l.lower()
    archivos = sorted(glob.glob(os.path.join(base, "*", "*.wav")))
    rng.shuffle(archivos)
    seg, saltados = 0.0, 0
    for f in archivos:
        n = os.path.splitext(os.path.basename(f))[0]
        if n in malos or os.path.basename(os.path.dirname(f)) in carpetas_nc:
            saltados += 1; continue
        if voz is not None:
            l = notas.get(n, "")
            tiene = bool(re.search(r"\b(y|yes|vocals?)\b", " ".join(l.split()[1:3]))) if l else None
            if (tiene if tiene is not None else True) != voz:     # sin nota, va con la música con voz
                continue
        a = decodificar(open(f, "rb").read())
        if a is None:
            continue
        seg += len(a) / SR
        yield a
        if seg >= horas * 3600:
            break
    p("  MUSAN/%s%s: %.2f h (saltados por licencia NC: %d)" % (sub, "" if voz is None else (" con voz" if voz else " sin voz"), seg / 3600, saltados))


import re
import zlib


def bajar_musan(dest, h_musica=1.5, h_ruido=1.5):
    """Baja MUSAN de OpenSLR leyendo el tar sobre la marcha: guarda solo hasta h_* horas por carpeta y sus notas de licencia."""
    import urllib.request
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
                if os.environ.get("MUSAN_MITAD") and zlib.crc32(partes[3].encode()) % 2 != int(os.environ["MUSAN_MITAD"]):
                    continue                            # la otra mitad es la del entrenamiento
                tope = (h_musica if partes[1] == "music" else h_ruido) * 3600 * SR * 2
                if usado.get(sub, 0) >= tope:
                    continue
                datos = t.extractfile(m).read()
                usado[sub] = usado.get(sub, 0) + len(datos)
                open(os.path.join(dest, partes[1], partes[2], partes[3]), "wb").write(datos)
      except Exception as e:
        p("  MUSAN: se cortó (%s); sigo con lo bajado" % repr(e)[:120])
    p("  MUSAN: " + ", ".join("%s %.1f h" % (k, v / SR / 2 / 3600) for k, v in sorted(usado.items())))
p("Detector de la app:", os.path.join(APP, "nexa.bin"), "· verificador:", "sí" if VER is not None else "no")
p("1. Audio de una casa (Hugging Face; solo se mide, no se guarda)")
NEG = {}
if os.environ.get("MUSAN"):
    bajar_musan(os.environ["MUSAN"])
for nombre, sub, h, voz in (("música con voz", "music", H("H_MUSICA", 3), True), ("música sin voz", "music", H("H_MUSICA", 3), False),
                            ("golpes y ruidos de la casa", "noise", H("H_RUIDO", 3), None)):
    t = juntar(musan(sub, h, voz), h, nombre)
    if len(t) > 60 * SR:
        NEG[nombre] = t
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
musica = NEG.get("música con voz", NEG.get("música sin voz", np.zeros(0, np.float32)))
habla = NEG.get("charla en español de Colombia", NEG.get("habla espontánea en español (parlamento)", np.zeros(0, np.float32)))
if len(musica) > 60 * SR and len(habla) > 60 * SR:
    n = min(len(habla), len(musica), int(H("H_TELE", 2) * 3600 * SR))
    NEG["tele (habla con música debajo)"] = (habla[:n] + musica[-n:] * 0.5).astype(np.float32)
if len(musica) > 60 * SR:
    NEG["música del propio celular (restada)"] = (musica * 0.1).astype(np.float32)   # unos 20 dB menos tras restar el eco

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


NOMBRADA = ["ayer nexa me apagó la tele", "le dije a nexa que pusiera música", "nexa es la asistente de lurveta", "mi mamá dice que nexa habla bonito",
            "estaba hablando con nexa hace rato", "eso lo hizo nexa sola", "la aplicación se llama nexa", "y entonces nexa no me hacía caso",
            "qué tal te parece nexa", "voy a probar a nexa mañana", "el otro día nexa se despertó sola", "le pregunté a nexa la hora"]
PARECIDOS = ["nitza", "netza", "neksa", "oye nitza", "hola netza", "alexa", "oye alexa", "nitza, pon música", "alexa, qué hora es"]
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
    FONDOS += [("con música a 10 dB", musica, 10), ("con música fuerte (5 dB)", musica, 5),
               ("con música del propio celular (restada)", musica, 25)]
if "tele (habla con música debajo)" in NEG:
    FONDOS.append(("con la tele a 10 dB", NEG["tele (habla con música debajo)"], 10))
if "golpes y ruidos de la casa" in NEG:
    FONDOS.append(("con ruido de la casa a 10 dB", NEG["golpes y ruidos de la casa"], 10))

POS = []          # (tipo, fondo, audio, inicio_de_la_voz, voz)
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
                    POS.append((tipo, fnom, np.clip(clip, -1, 1).astype(np.float32), lead, voz[0]))
p("  %d voces, %d llamadas en total" % (len(VOCES), len(POS)))
# Frases donde se NOMBRA a Nexa sin llamarla, y nombres parecidos (solo para informar)
EXTRA = []
for voz in VOCES:
    for grupo, frases in (("nombrada en una charla", NOMBRADA), ("nombres parecidos", PARECIDOS)):
        for fr in frases:
            a = decir(voz, fr, 1.0)
            if a is None:
                continue
            a = a / (np.max(np.abs(a)) + 1e-6) * rng.uniform(0.3, 0.7)
            # dentro de una charla: con habla antes y después, no con silencio
            if grupo == "nombrada en una charla" and len(habla) > 10 * SR:
                antes, despues = fondo_de(habla, int(1.6 * SR)), fondo_de(habla, int(1.2 * SR))
                clip = np.concatenate([antes / (np.max(np.abs(antes)) + 1e-6) * 0.5, a, despues / (np.max(np.abs(despues)) + 1e-6) * 0.5])
            else:
                clip = np.concatenate([np.zeros(int(1.6 * SR), np.float32), a, np.zeros(int(1.2 * SR), np.float32)])
            EXTRA.append((grupo, np.clip(clip, -1, 1).astype(np.float32), voz[0]))

# ───────────────────────── Medición ─────────────────────────
p("3. Puntajes")
NEGP = {}
for k, tira in NEG.items():
    NEGP[k] = (puntajes(tira), len(tira) / SR / 3600, energia(tira))
    p("  %s: %.2f h" % (k, NEGP[k][1]))
POSP = []
for tipo, fnom, clip, lead, vz in POS:
    sd, sv = puntajes(clip)
    POSP.append((tipo, fnom, sd, sv, int(lead / SR / 0.08) - 16, energia(clip), vz))

EXTRAP = [(g, *puntajes(c), energia(c), vz) for g, c, vz in EXTRA]

# Los puntajes trozo a trozo (nunca el audio), para buscar reglas sin volver a medir
def _junta(listas):
    off = np.cumsum([0] + [len(x) for x in listas]); return (np.concatenate(listas).astype(np.float32) if listas else np.zeros(0, np.float32)), off
_neg = list(NEGP.items())
_a = {}
for nom, idx in (("neg_sd", 0), ("neg_sv", 1)):
    _a[nom], _a["neg_off"] = _junta([v[0][idx] for k, v in _neg])
_a["neg_E"], _ = _junta([v[2] for k, v in _neg])
_a["neg_E_off"] = np.cumsum([0] + [len(v[2]) for k, v in _neg])
_a["pos_sd"], _a["pos_off"] = _junta([x[2] for x in POSP]); _a["pos_sv"], _ = _junta([x[3] for x in POSP])
_a["pos_E"], _a["pos_E_off"] = _junta([x[5] for x in POSP])
_a["ext_sd"], _a["ext_off"] = _junta([x[1] for x in EXTRAP]); _a["ext_sv"], _ = _junta([x[2] for x in EXTRAP])
_a["ext_E"], _a["ext_E_off"] = _junta([x[3] for x in EXTRAP])
np.savez_compressed(os.path.join(SALIDA, "puntajes.npz"), **_a)
json.dump({"neg": [[k, v[1]] for k, v in _neg], "pos": [[x[0], x[1], x[4], x[6]] for x in POSP], "ext": [[x[0], x[4]] for x in EXTRAP]},
          open(os.path.join(SALIDA, "puntajes.json"), "w"), ensure_ascii=False)
# ───────────────────────── Confirmar por el texto ─────────────────────────
# Cada vez que el detector se acerca a «nexa» (aunque no llegue al umbral) se pasa un trozo corto del audio (2 s antes
# del final del nombre y 1 s después) por un reconocedor que corre dentro del teléfono, y se mira si el texto empieza
# por un nombre de la lista. Solo se guardan sí/no y las primeras palabras; nunca el audio.
NOMBRES = re.compile(r"^(?:nexa|nexsa|neksa|nekza|neza|nesa|netza|netsa|nitza|nitsa|nitsha|niza|nisa|nicsa|alexa|alexia|aleksa|alesa|lexa|next|nexo|nexus)$")
RELLENO = {"oye", "oiga", "hey", "ey", "ei", "hola", "ok", "okay", "okey", "bueno", "ay", "uy", "eh", "mira", "buenos", "dias", "días", "buenas", "a", "ver", "y", "pues", "ya", "este", "ah"}


def llano(t):
    import unicodedata
    t = unicodedata.normalize("NFD", t.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9 ]+", " ", t).split()


def llama(texto):
    """¿El texto llama a Nexa? Un nombre de la lista al empezar (tras saludos o muletillas), o al final de una orden corta."""
    w = llano(texto)
    for i, x in enumerate(w[:4]):
        if NOMBRES.match(x):
            return all(y in RELLENO for y in w[:i])
        if x not in RELLENO:
            break
    return 2 <= len(w) - 1 <= 7 and bool(NOMBRES.match(w[-1]))


def eventos(sd, sv, L=0.3, V=0.1):
    c = np.flatnonzero((sd >= L) & (sv >= V)); t = []; i = -99
    for x in c:
        if x >= i:
            t.append(int(x)); i = x + 25
    return t


def ventana(audio, j):
    fin = 0.08 * j + 1.96
    a, b = int(max(0, fin - 2.0) * SR), int(min(len(audio) / SR, fin + 1.0) * SR)
    return audio[a:b]


TXT = {}
try:
    if os.environ.get("SIN_VOSK"):
        raise RuntimeError("no se pidió")
    from vosk import Model as VModel, KaldiRecognizer, SetLogLevel
    SetLogLevel(-1)
    _vm = VModel(os.environ.get("VOSK_MODELO", ""))

    def _vosk(a):
        r = KaldiRecognizer(_vm, SR); r.AcceptWaveform((np.clip(a, -1, 1) * 32767).astype(np.int16).tobytes())
        return json.loads(r.FinalResult()).get("text", "")
    TXT["vosk pequeño"] = _vosk
except Exception as e:
    p("  sin vosk: %s" % e)
try:
    from faster_whisper import WhisperModel
    for tam in ("tiny", "base"):
        _wm = WhisperModel(tam, device="cpu", compute_type="int8")

        def _wh(a, _wm=_wm):
            seg, _ = _wm.transcribe(a.astype(np.float32), language="es", beam_size=1, vad_filter=False, condition_on_previous_text=False,
                                   initial_prompt="Nexa, Nitza, Alexa.")
            return " ".join(x.text for x in seg)
        TXT["whisper " + tam] = _wh
except Exception as e:
    p("  sin whisper: %s" % e)

p("3b. Confirmar por el texto con: %s" % ", ".join(TXT) if TXT else "3b. sin reconocedores")
CONF = {"neg": [], "pos": [], "ext": [], "segundos": {}}
T1 = time.time()


def mide(nom, f, w):
    t0 = time.time(); t = f(w); CONF["segundos"].setdefault(nom, []).append(round(time.time() - t0, 3)); return t

if TXT:
    for k, ((sd, sv), horas, E) in NEGP.items():
        for j in eventos(sd, sv):
            w = ventana(NEG[k], j); r = {"cual": k, "j": j}
            for nom, f in TXT.items():
                t = mide(nom, f, w); r[nom] = llama(t); r[nom + " texto"] = " ".join(llano(t))
            CONF["neg"].append(r)
    for n, (tipo, fnom, clip, lead, vz) in enumerate(POS):
        sd, sv = POSP[n][2], POSP[n][3]
        for j in eventos(sd, sv):
            if j < POSP[n][4] - 2:
                continue
            w = ventana(clip, j); r = {"cual": n, "j": j}
            for nom, f in TXT.items():
                t = mide(nom, f, w); r[nom] = llama(t); r[nom + " texto"] = " ".join(llano(t))
            CONF["pos"].append(r)
    for n, (g, clip, vz) in enumerate(EXTRA):
        for j in eventos(EXTRAP[n][1], EXTRAP[n][2]):
            w = ventana(clip, j); r = {"cual": n, "j": j}
            for nom, f in TXT.items():
                t = mide(nom, f, w); r[nom] = llama(t); r[nom + " texto"] = " ".join(llano(t))
            CONF["ext"].append(r)
    json.dump(CONF, open(os.path.join(SALIDA, "confirmar-texto.json"), "w"), ensure_ascii=False)
    for nom in TXT:
        p("  %s: neg %d de %d eventos dicen un nombre · llamadas %d de %d · extra %d de %d" % (
            nom, sum(r[nom] for r in CONF["neg"]), len(CONF["neg"]), sum(r[nom] for r in CONF["pos"]), len(CONF["pos"]),
            sum(r[nom] for r in CONF["ext"]), len(CONF["ext"])))
    for nom, v in CONF["segundos"].items():
        v = sorted(v); p("  %s: %.2f s de media por trozo de 3 s (p90 %.2f) en la máquina de pruebas" % (nom, sum(v) / len(v), v[int(.9 * (len(v) - 1))]))
    p("  en %.0f s" % (time.time() - T1))

res = []
for nombre, regla in REGLAS:
    fila = {"regla": nombre, "falsos": {}, "aciertos": {}, "demora_ms": 0}
    for k, ((sd, sv), horas, E) in NEGP.items():
        t, _ = despertares(sd, sv, regla, E=E)
        fila["falsos"][k] = (len(t), horas)
    dem = []
    for tipo, fnom, sd, sv, ini, E, _vz in POSP:
        t, d = despertares(sd, sv, regla, E=E)
        ok = [x for x, dd in zip(t, d) if x >= ini - 2]
        key = tipo + " · " + fnom
        b, n = fila["aciertos"].get(key, (0, 0))
        fila["aciertos"][key] = (b + (1 if ok else 0), n + 1)
        if ok:
            dem.append(d[t.index(ok[0])])
    fila["demora_ms"] = int(np.mean(dem) * 80) if dem else 0
    fila["extra"] = {}
    for g, sd, sv, E, _vz in EXTRAP:
        t, _ = despertares(sd, sv, regla, E=E)
        b, n = fila["extra"].get(g, (0, 0))
        fila["extra"][g] = (b + (1 if t else 0), n + 1)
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
    for g, (x, y) in sorted(f.get("extra", {}).items()):
        p("  %s: responde %d de %d" % (g, x, y))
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
