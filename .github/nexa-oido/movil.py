#!/usr/bin/env python3
"""
Prepara el detector para el teléfono y comprueba que allá da lo mismo que en la medición.
  1. Pasa el clasificador entrenado (nexa.onnx) a nexa.bin, el formato que lee DetectorNexa.java.
  2. Repite, paso a paso, lo que hace DetectorNexa.java (melespectrograma y rasgos en TensorFlow Lite, clasificador a
     mano) sobre audios de prueba, y compara su puntaje con el de openWakeWord. Si se apartan, no sirve en el teléfono.

Uso: movil.py <salida/ con nexa.onnx> <carpeta con melspectrogram.tflite y embedding_model.tflite>
"""
import os, struct, sys
import numpy as np
import onnx
from onnx import numpy_helper

SALIDA, BASE = sys.argv[1], sys.argv[2]
m = onnx.load(os.path.join(SALIDA, "nexa.onnx"))
pesos = {i.name: numpy_helper.to_array(i) for i in m.graph.initializer}
print("pesos en el onnx:", {k: v.shape for k, v in pesos.items()})


def buscar(nombre):
    if nombre in pesos:
        return pesos[nombre]
    raise SystemExit("no está %s en el onnx" % nombre)


# Detector: red.1 (lineal), red.2 (normalización), red.4, red.5, red.7
W1, B1, G1, E1 = buscar("red.1.weight"), buscar("red.1.bias"), buscar("red.2.weight"), buscar("red.2.bias")
W2, B2, G2, E2 = buscar("red.4.weight"), buscar("red.4.bias"), buscar("red.5.weight"), buscar("red.5.bias")
W3, B3 = buscar("red.7.weight"), buscar("red.7.bias")
ancho, entrada = W1.shape
with open(os.path.join(SALIDA, "nexa.bin"), "wb") as f:
    f.write(struct.pack("<iii", 0x4e455841, entrada, ancho))
    for a in (W1, B1, G1, E1, W2, B2, G2, E2, W3.reshape(-1)):
        f.write(np.asarray(a, dtype="<f4").tobytes())
    f.write(struct.pack("<f", float(B3.reshape(-1)[0])))
print("nexa.bin: %d bytes (entrada %d, ancho %d)" % (os.path.getsize(os.path.join(SALIDA, "nexa.bin")), entrada, ancho))


def capa(x, w, b, g, e):
    y = w @ x + b
    y = (y - y.mean()) / np.sqrt(y.var() + 1e-5) * g + e
    return np.maximum(y, 0)


def clasificar(feats):
    x = feats.reshape(-1)
    h = capa(capa(x, W1, B1, G1, E1), W2, B2, G2, E2)
    z = float(W3.reshape(-1) @ h + B3.reshape(-1)[0])
    return 1 / (1 + np.exp(-z))


try:
    from ai_edge_litert.interpreter import Interpreter
except ImportError:
    try:
        from tflite_runtime.interpreter import Interpreter
    except ImportError:
        from tensorflow.lite.python.interpreter import Interpreter
mel = Interpreter(os.path.join(BASE, "melspectrogram.tflite"))
mel.resize_tensor_input(0, [1, 1760], strict=True)
mel.allocate_tensors()
emb = Interpreter(os.path.join(BASE, "embedding_model.tflite"))
emb.allocate_tensors()


class ComoJava:
    def __init__(self):
        self.crudo = np.zeros(1760, np.int16)
        self.mels = [np.ones(32, np.float32) for _ in range(76)]
        self.feats = []
        self.llenos = 0

    def oir(self, t):
        self.crudo = np.concatenate([self.crudo[1280:], t])
        self.llenos += 1
        if self.llenos < 2:
            return 0.0
        mel.set_tensor(mel.get_input_details()[0]["index"], self.crudo.astype(np.float32)[None])
        mel.invoke()
        s = mel.get_tensor(mel.get_output_details()[0]["index"])
        for k in range(s.shape[-2]):
            self.mels.append(s.reshape(-1, 32)[k] / 10 + 2)
        self.mels = self.mels[-92:]
        v = np.stack(self.mels[-76:]).astype(np.float32)[None, :, :, None]
        emb.set_tensor(emb.get_input_details()[0]["index"], v)
        emb.invoke()
        self.feats.append(emb.get_tensor(emb.get_output_details()[0]["index"]).reshape(-1))
        self.feats = self.feats[-16:]
        if len(self.feats) < 16:
            return 0.0
        return clasificar(np.stack(self.feats))


def puntajes_java(audio16):
    d = ComoJava()
    return np.array([d.oir(audio16[i:i + 1280]) for i in range(0, len(audio16) - 1279, 1280)])


if __name__ == "__main__":
    from openwakeword.model import Model as OWW
    oww = OWW(wakeword_models=[os.path.join(SALIDA, "nexa.onnx")], inference_framework="onnx")
    import io, subprocess, wave
    audios = []
    for texto in ["nexa", "oye nexa", "hey nexa", "hola nexa", "nexa abre youtube", "conexión perdida", "anexo dos",
                  "hay un nexo", "next", "alexa", "mañana hay reunión", "la mesa está lista"]:
        for voz in ["es", "es-419", "es+f2", "es-419+m3"]:
            w = subprocess.run(["espeak-ng", "-v", voz, "--stdout", texto], capture_output=True).stdout
            with wave.open(io.BytesIO(w)) as r:
                x = np.frombuffer(r.readframes(r.getnframes()), np.int16).astype(np.float32)
                sr = r.getframerate()
            x = np.interp(np.linspace(0, len(x) - 1, int(len(x) * 16000 / sr)), np.arange(len(x)), x)
            x = x / (np.abs(x).max() + 1e-9) * 16000
            audios.append(np.concatenate([np.zeros(16000), x, np.zeros(8000)]).astype(np.int16))
    difs, igual = [], 0
    for a in audios:
        oww.reset()
        so = np.array([list(oww.predict(a[i:i + 1280]).values())[0] for i in range(0, len(a) - 1279, 1280)])
        sj = puntajes_java(a)
        difs.append(abs(so.max() - sj.max()))
        igual += (so.max() >= 0.5) == (sj.max() >= 0.5)
    if difs:
        print("teléfono contra medición: %d audios · misma decisión en %d · diferencia máxima del puntaje %.3f · media %.3f" % (
            len(difs), igual, max(difs), float(np.mean(difs))))
