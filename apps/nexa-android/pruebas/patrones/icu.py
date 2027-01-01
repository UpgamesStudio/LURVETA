# ¿Android acepta todos los patrones de Nexa? Android usa ICU, y el Java del computador acepta cosas que ICU rechaza («\b?»): allí la app se cierra.
import ctypes, glob, re, sys
ruta = sorted(glob.glob('/usr/lib/*/libicui18n.so.[0-9]*'), key=len)
if not ruta: sys.exit('No está ICU en esta máquina')
v = re.search(r'\.so\.(\d+)', ruta[0]).group(1); L = ctypes.CDLL(ruta[0])
abre, cierra = L['uregex_open_' + v], L['uregex_close_' + v]; abre.restype = ctypes.c_void_p; cierra.argtypes = [ctypes.c_void_p]
def malo(p, f):
    u = p.encode('utf-16-le'); pe = (ctypes.c_int32 * 20)(); st = ctypes.c_int(0)
    x = abre(ctypes.create_string_buffer(u), len(u) // 2, ctypes.c_uint32(f & 47), pe, ctypes.byref(st))
    if x: cierra(x)
    return st.value > 0
assert malo(r'(?:si)\b?.*', 0) and not malo(r'(?<a>si)\b.*', 0)
vistos, mal = set(), 0
for l in sys.stdin:
    p, f = l.rstrip('\n').split('\t'); p = p.encode('ascii').decode('unicode_escape').encode('utf-16', 'surrogatepass').decode('utf-16')
    if not p or p in vistos: continue
    vistos.add(p)
    if malo(p, int(f)): mal += 1; print('✗ Android no acepta:', p[:300])
print('Patrones:', len(vistos), 'revisados con ICU', v + ',', mal, 'que Android no acepta'); sys.exit(1 if mal or len(vistos) < 2000 else 0)
