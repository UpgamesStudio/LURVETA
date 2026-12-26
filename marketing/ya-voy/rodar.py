#!/usr/bin/env python3
"""Rueda las escenas en Blender (bpy), a 12 dibujos por segundo como la plastilina de verdad.
  python rodar.py v|h escena[,escena…] [segundos,segundos…]   con segundos: solo esas pruebas, a media resolución
Escribe cuadros/<v|h>/<escena>/00000.jpg; se salta los que ya existen, así que se puede cortar y seguir."""
import sys, os, time, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import escenas as E, taller as T
f, lista, pru = sys.argv[1], sys.argv[2].split(','), [float(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 else None
FIJAS = {'oye': [24], 'cincuenta': [12], 'fiesta': range(66)}      # cámara quieta: el zoom, la pantalla y el bucle del cierre los pone video.html
W, H = (720, 1280) if f == 'v' else (1280, 720)
for e in lista:
    d = os.path.join(E.AQUI, 'cuadros' if not pru else 'previas', f, e); os.makedirs(d, exist_ok=True); n = round(E.G['dur'][e] * 12); hacer = [round(x * 12) for x in pru] if pru else [i for i in FIJAS.get(e, range(n)) if not os.path.exists(f'{d}/{i:05d}.jpg')]
    if not hacer: continue
    T.limpia(); T.AZAR.seed(5); an = getattr(E, e)(f == 'v'); T.motor(W // (2 if pru else 1), H // (2 if pru else 1), 5); t0 = time.time()
    if e in ('oye', 'cincuenta') and not pru: json.dump([(an(i / 12), E.esquinas())[1] for i in range(n)], open(f'{d}/pantalla.json', 'w'))
    for i in hacer:
        T.hierve(i); an(i / 12); r = E.bpy.context.scene.render; r.filepath = f'{d}/.{i:05d}.jpg'; E.bpy.ops.render.render(write_still=True); os.replace(r.filepath, f'{d}/{i:05d}.jpg')
    print('LISTA', e, len(hacer), 'cuadros', round((time.time() - t0) / len(hacer), 1), 's/cuadro', flush=True)
