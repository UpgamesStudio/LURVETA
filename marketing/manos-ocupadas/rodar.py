#!/usr/bin/env python3
"""Rueda las tomas en Blender (bpy) a 24 cuadros por segundo, con el desenfoque de lo que se mueve.
  python rodar.py v|h toma[,toma…] [segundos,segundos…]   con segundos: solo esas pruebas, a media resolución
Escribe cuadros/<v|h>/<toma>/00000.jpg; se salta los que ya existen, así que se puede cortar y seguir."""
import sys, os, time, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import escenas as E, naves as N, bpy, numpy as np
f, lista, pru = sys.argv[1], sys.argv[2].split(','), [float(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 else None
W, H, FPS, V = *((720, 1280) if f == 'v' else (1280, 720)), 24, f == 'v'; DUR = {**E.G['dur'], 'tunel': 2, 'fondo': 3, 'tablero': 1 / 24}

def motor(w, h, toma):
    N.T.motor(w, h, 32 if toma == 'tablero' else 6 if toma in ('cabina', 'pide') else 5); s = bpy.context.scene; c = s.cycles; s.render.fps = FPS; c.max_bounces = 4; c.transparent_max_bounces = 24; s.view_settings.exposure = .25
    s.world.light_settings.distance = .5 if toma in ('cabina', 'pide', 'tablero') else 4; s.render.use_motion_blur = toma != 'tablero'; s.render.motion_blur_shutter = .55; s.render.motion_blur_position = 'CENTER'
    if toma == 'tablero': s.render.film_transparent = True; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
def hornea(an, cuadros):
    """anima(t) mueve los objetos a mano; aquí se graban como claves para que Blender sepa a qué velocidad va cada uno."""
    fr = sorted({i + d for i in cuadros for d in (-1, 0, 1)}); obs = list(bpy.data.objects); cam = None; M = np.zeros((len(fr), len(obs) + 1, 9)); L = []
    for j, i in enumerate(fr):
        an(i / FPS)
        if bpy.context.scene.camera not in obs: obs.append(bpy.context.scene.camera)
        for q, o in enumerate(obs): M[j, q] = (*o.location, *o.rotation_euler, *o.scale)
        L.append(bpy.context.scene.camera.data.lens)
    M[:, :, 3:6] = np.unwrap(M[:, :, 3:6], axis=0)
    for q, o in enumerate(obs):
        for ruta, a in (('location', 0), ('rotation_euler', 3), ('scale', 6)):
            if np.ptp(M[:, q, a:a + 3], axis=0).max() < 1e-7: continue
            for j, i in enumerate(fr): setattr(o, ruta, M[j, q, a:a + 3]); o.keyframe_insert(ruta, frame=i)
for e in lista:
    d = os.path.join(N.CACHE if not pru else os.path.join(E.AQUI, 'previas'), f, e); os.makedirs(d, exist_ok=True); n = round(DUR[e] * FPS); ext = 'png' if e == 'tablero' else 'jpg'; hacer = [round(x * FPS) for x in pru] if pru else [i for i in range(n) if not os.path.exists(f'{d}/{i:05d}.{ext}')]
    if not hacer: continue
    N.limpia(); an = getattr(E, {'misil': 'misil_'}.get(e, e))(V); motor(W // (2 if pru else 1), H // (2 if pru else 1), e); t0 = time.time(); s = bpy.context.scene
    hornea(an, hacer); t1 = time.time()
    if e == 'tablero': json.dump(E.esquinas(next(o for o in bpy.data.objects if o.type == 'MESH' and len(o.data.vertices) == 4)), open(f'{d}/pantalla.json', 'w'))
    for i in hacer: an(i / FPS); s.frame_set(i); s.render.filepath = f'{d}/.{i:05d}.{ext}'; bpy.ops.render.render(write_still=True); os.replace(s.render.filepath, f'{d}/{i:05d}.{ext}')
    print('LISTA', e, len(hacer), 'cuadros', round((time.time() - t1) / len(hacer), 1), 's/cuadro; claves', round(t1 - t0, 1), 's', flush=True)
