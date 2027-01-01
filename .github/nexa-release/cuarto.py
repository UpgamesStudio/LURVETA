#!/usr/bin/env python3
"""El «cuarto» del celular de prueba: le entrega al micrófono del emulador lo que se ponga en una carpeta (WAV), como si sonara al lado.
Va por la puerta que el emulador trae para esto (injectAudio). Entre una cosa y otra hay un ruido de fondo bajito, como en cualquier casa.
Uso: cuarto.py <carpeta con los módulos del emulador> <carpeta de pedidos>"""
import glob, os, sys, time, wave
sys.path.insert(0, sys.argv[1])
import grpc, numpy as np
import emulator_controller_pb2 as pb, emulator_controller_pb2_grpc as rpc

COLA, HZ, MS = sys.argv[2], 44100, 20
N = HZ * MS // 1000
FMT = pb.AudioFormat(samplingRate=HZ, channels=pb.AudioFormat.Mono, format=pb.AudioFormat.AUD_FMT_S16, mode=pb.AudioFormat.MODE_REAL_TIME)
azar = np.random.default_rng(1)


def credencial():
    for f in glob.glob(os.path.expanduser("~/.android/avd/running/pid_*.ini")) + glob.glob("/run/user/*/avd/running/pid_*.ini"):
        for l in open(f):
            if l.startswith("grpc.token="):
                return (("authorization", "Bearer " + l.split("=", 1)[1].strip()),)
    return ()


def cuadros():
    suena, sig = None, time.monotonic()
    while True:
        x = azar.normal(0, 18, N)
        if suena is None:
            p = sorted(f for f in os.listdir(COLA) if f.endswith(".wav"))
            if p:
                with wave.open(os.path.join(COLA, p[0])) as w:
                    suena = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32)
                os.remove(os.path.join(COLA, p[0]))
        if suena is not None:
            t, suena = suena[:N], suena[N:]
            x[:len(t)] += t
            if not len(suena):
                suena = None; open(os.path.join(COLA, "listo"), "w").close()
        yield pb.AudioPacket(format=FMT, timestamp=int(time.time() * 1e6), audio=np.clip(x, -32767, 32767).astype("<i2").tobytes())
        sig += MS / 1000; d = sig - time.monotonic()
        if d > 0: time.sleep(d)
        elif d < -1: sig = time.monotonic()


while True:
    try:
        rpc.EmulatorControllerStub(grpc.insecure_channel("127.0.0.1:8554")).injectAudio(cuadros(), metadata=credencial())
        print("el emulador cerró el sonido", flush=True)
    except grpc.RpcError as e:
        print(e.code(), str(e.details())[:200], flush=True)
    time.sleep(2)
