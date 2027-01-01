"""Arma los grupos de audio de las pruebas: frases parecidas al nombre, habla real colombiana con licencia abierta (OpenSLR 72, CC BY-SA 4.0) y llamadas.
Voces y frases escogidas aparte de las que se usaron para ajustar la app. Salida: carpeta con .pcm (16 kHz, 16 bits, mono) y lista.tsv"""
import csv, io, json, os, random, re, subprocess, sys, urllib.request, wave, zipfile
import numpy as np
S = sys.argv[1]; T = sys.argv[2]; os.makedirs(S, exist_ok=True); os.makedirs(T, exist_ok=True)
R = random.Random(20270101)
from huggingface_hub import hf_hub_download
V = json.load(open(hf_hub_download("rhasspy/piper-voices", "voices.json")))
ES = sorted(k for k in V if k.startswith("es_"))
print("voces de Piper en español:", ES)
# Con ald, davefx y sharvard se entrenó; con claude y daniela se ajustó. Estas no salen en ninguna de las dos listas
VISTAS = ("ald", "davefx", "sharvard", "claude", "daniela")
NUEVAS = [k for k in ES if not any(v in k for v in VISTAS) and not (k.endswith("x_low") and k.replace("x_low", "medium") in ES)]
print("voces nuevas:", NUEVAS)
def modelo(k):
    for f in V[k]["files"]:
        if f.endswith((".onnx", ".onnx.json")):
            d = os.path.join(T, os.path.basename(f))
            if not os.path.exists(d): os.link(os.path.realpath(hf_hub_download("rhasspy/piper-voices", f)), d) if False else open(d, "wb").write(open(hf_hub_download("rhasspy/piper-voices", f), "rb").read())
    return os.path.join(T, k + ".onnx")
def ff(ent, args, sal): subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", ent, *args, "-ar", "16000", "-ac", "1", "-f", "s16le", sal], check=True)
def lee(f): return np.fromfile(f, dtype="<i2").astype(np.float32) / 32768
def nivela(x, db=-20.0):
    act = np.abs(x) > 0.02 * (np.abs(x).max() + 1e-9); r = np.sqrt((x[act] ** 2).mean() + 1e-12); x = x * (10 ** (db / 20) / r); m = np.abs(x).max(); return x / m * 0.97 if m > 0.97 else x
def guarda(f, x): (np.clip(x, -1, 1) * 32767).astype("<i2").tofile(f)
# Cada voz nueva, y además la misma voz con otro tono y otro ritmo (otra persona, para el detector)
TONOS = [("", 1.0, 1.0), ("-grave", 0.89, 1.0), ("-aguda", 1.13, 1.0), ("-rápida", 1.0, 1.18), ("-lenta", 1.0, 0.87)]
def habla(k, tono, texto, sal):
    w = os.path.join(T, "t.wav"); subprocess.run([sys.executable, "-m", "piper", "-m", modelo(k), "-f", w], input=texto.encode(), check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    hz = wave.open(w).getframerate(); _, p, r = tono; ff(w, ["-af", f"asetrate={int(hz * p)},aresample=16000,atempo={r / p:.4f}"], sal)
lista = []
def pon(i, grupo, voz, texto, x): guarda(os.path.join(S, i + ".pcm"), x); lista.append((i, grupo, voz, f"{len(x) / 16000:.2f}", texto))

PARECIDAS = """Ese examen estuvo durísimo.
Mañana tengo examen de matemáticas.
Los exámenes finales empiezan el lunes.
Hay que anexar la cédula al formulario.
Te anexo la factura del gas.
Se cayó la conexión del wifi.
No tengo conexión desde anoche.
Alexandra, venga a almorzar.
Alexander llegó tarde otra vez.
Alexis metió dos goles ayer.
Vanessa, pásame la sal.
Inés, sal de ahí.
Esa mesa está coja.
Pon la mesa que ya vamos a comer.
En esa esquina venden empanadas.
Necesito que me ayudes un momentico.
La próxima semana viajamos a Girardot.
Ella no exagera, así pasó.
Exacto, eso mismo le dije yo.
Ese texto está muy largo.
La caja negra apareció en la finca.
Me queda lejos la oficina.
La empresa no pagó la prima.
Mi princesa ya se durmió.
Era una sorpresa y la dañaste.
Le mandé la plata por Nequi.
Anoche vimos una serie en Netflix.
Nixon es el vecino del tercero.
Conecta el cargador, que se apaga.
Una reflexión para terminar el día.
No es saludable comer tan tarde.
Ni sexta ni séptima, es la quinta.
Ese nexo no lo veo claro.
La sexta vez que llamo y nada.
Melissa no quiso venir.
Deja eso ahí, no lo muevas.
Necia, ya te dije que no.
Me sacaron una muela esta mañana.
En eso quedamos entonces.
Neiva queda como a cinco horas.""".split("\n")
REDONDA = [f for f in PARECIDAS]
n = 0
for t in PARECIDAS:
    for v in range(3):
        k = NUEVAS[(n + v) % len(NUEVAS)]; tono = TONOS[(n * 2 + v) % len(TONOS)]; f = os.path.join(T, "h.pcm"); habla(k, tono, t, f); pon(f"p{n:03d}{'abc'[v]}", "parecidas", k + tono[0], t, nivela(lee(f)))
    n += 1
# Habla real: los que dicen algo que suena parecido, y otros al azar
def baja(u, d):
    for i in range(4):
        try: urllib.request.urlretrieve(u, d); return
        except Exception as e: print("otra vez", u, e)
    raise SystemExit("no bajó " + u)
SON = re.compile(r"ex[aá]m|nex|anex|alex|lexa|exa[cgj]|mesa\b|\besa\b|\bsexa|texa|itza|n[ei]sa|princesa|empresa|sorpresa|vanes|ines\b|necesa|m[eé]xic|texto|sexto|ni sa|en esa", re.I)
reales = []
for g in ("female", "male"):
    i = os.path.join(T, g + ".tsv"); z = os.path.join(T, g + ".zip"); baja(f"https://www.openslr.org/resources/72/line_index_{g}.tsv", i); baja(f"https://www.openslr.org/resources/72/es_co_{g}.zip", z)
    zz = zipfile.ZipFile(z); nom = {os.path.basename(x)[:-4]: x for x in zz.namelist() if x.endswith(".wav")}
    filas = [[c.strip() for c in l.rstrip("\n").split("\t")] for l in open(i, encoding="utf-8")]; filas = [(f[0], f[-1]) for f in filas if f[0] in nom]
    son = [f for f in filas if SON.search(f[1])]; otros = [f for f in filas if not SON.search(f[1])]; R.shuffle(son); R.shuffle(otros); print(g, "frases:", len(filas), "parecidas:", len(son), "personas:", len({f[0].split('_')[1] for f in filas}))
    for a, t in son[:90] + otros[:70]:
        open(os.path.join(T, "r.wav"), "wb").write(zz.read(nom[a])); f = os.path.join(T, "r.pcm"); ff(os.path.join(T, "r.wav"), [], f); reales.append((a, t, nivela(lee(f))))
R.shuffle(reales)
for j, (a, t, x) in enumerate(reales): pon(f"r{j:03d}", "reales", "persona-" + "_".join(a.split("_")[:2]), t, x)
charla = np.concatenate([x for _, _, x in reales[:60]])          # de fondo, como una tele prendida
LLAMADAS = ["Nexa.", "Oye, Nexa.", "Hola, Nexa.", "Nexa, pon una alarma a las seis.", "Oiga, Nexa, ¿qué tengo hoy?", "Nexa, llama a mi mamá.", "Ey, Nexa.", "Nexa, por favor, sube el volumen."]
q = 0; oidas = NUEVAS + [k for k in ES if "claude" in k or "daniela" in k]
for t in LLAMADAS:
    for k in oidas:
        for c in ("limpio", "tele", "lejos"):
            tono = TONOS[q % 3]; f = os.path.join(T, "n.pcm"); habla(k, tono, t, f); x = nivela(lee(f)); q += 1
            x = np.concatenate([x, np.zeros(0, np.float32)])
            if c == "tele": a = R.randrange(len(charla) - len(x) - 40000); b = charla[a:a + len(x) + 24000].copy(); b *= 10 ** (-14 / 20); b[24000:24000 + len(x)] += x; x = b
            if c == "lejos":
                h = np.zeros(4800, np.float32); h[0] = 1; g = np.random.default_rng(q).standard_normal(4800).astype(np.float32); h += g * np.exp(-np.arange(4800) / 900) * 0.05; x = np.convolve(x, h)[:len(x)] * 0.22
            pon(f"n{q:03d}", "llamadas-" + c, k + tono[0], t, x)
with open(os.path.join(S, "lista.tsv"), "w", encoding="utf-8") as o: csv.writer(o, delimiter="\t", lineterminator="\n").writerows(lista)
# ¿Lo que suena es lo que dice? Otro modelo de voz a texto lo escribe, para no culpar a la app de un audio malo
try:
    from faster_whisper import WhisperModel
    m = WhisperModel("small", device="cpu", compute_type="int8"); o = open(os.path.join(S, "revisado.tsv"), "w", encoding="utf-8")
    for i, g, v, d, t in lista:
        if g == "reales": continue
        s, _ = m.transcribe(lee(os.path.join(S, i + ".pcm")), language="es", beam_size=1); o.write("\t".join((i, g, v, t, " ".join(x.text.strip() for x in s))) + "\n")
except Exception as e: print("sin revisar:", e)
from collections import Counter; print(Counter(l[1] for l in lista), sum(float(l[3]) for l in lista) / 60, "min")
