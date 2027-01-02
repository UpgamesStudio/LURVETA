"""Pruebas independientes de Nexa sobre el archivo exacto que se reparte, en un Android de verdad. Todo se mira desde fuera.
   python3 prueba.py <caso> <app> <api>      app: prueba | publica | vieja | vieja-publica | antes | antes-publica"""
import os, re, subprocess, sys, time, threading, json
CASO, APP, API = sys.argv[1:4]; GPU = CASO.split("-")[1] if CASO.startswith("pinta-") else "swiftshader_indirect"; PARTE = os.environ.get("PARTE", ""); CASO = "pinta" if CASO.startswith("pinta-") else CASO
RT = os.environ["RUNNER_TEMP"]; S = f"{RT}/salida"; APKS = f"{RT}/apk"; AQUI = os.path.dirname(os.path.abspath(__file__)); SDK = os.environ["ANDROID_HOME"]; ADB = f"{SDK}/platform-tools/adb"
os.makedirs(S, exist_ok=True); F = open(f"{S}/resultado.txt", "w", encoding="utf-8")
Q = "com.lurveta.nexa.app" if "publica" in APP else "com.lurveta.nexa"
ARCH = {"prueba": "nueva-prueba.apk", "publica": "nueva-publica.apk", "vieja": "vieja-prueba.apk", "vieja-publica": "vieja-publica.apk", "antes": "antes-prueba.apk", "antes-publica": "antes-publica.apk"}[APP]
M = "com.lurveta.nexa.ManosNexa"; MSJ = "com.lurveta.nexa.MensajesNexa"
def di(*a):
    t = " ".join(str(x) for x in a); print(t, flush=True); F.write(t + "\n"); F.flush()
def adb(*a, t=40, bruto=False, ent=None):
    try: r = subprocess.run([ADB, *a], capture_output=True, timeout=t, input=ent); return r.stdout if bruto else (r.stdout + r.stderr).decode("utf-8", "replace").replace("\r", "")
    except subprocess.TimeoutExpired: return b"" if bruto else ""
def sh(c, t=40): return adb("shell", c, t=t)
def foto(n):
    d = adb("exec-out", "screencap", "-p", bruto=True)
    if d: open(f"{S}/{n}.png", "wb").write(d)
def v(ok, t): di(("BIEN " if ok else "MAL  ") + t); return ok
def ahora(): return int(sh("date +%s%3N").strip() or 0)
def arranca():
    img = f"system-images;android-{API};google_apis;x86_64" if API != "ps16k" else "system-images;android-35;google_apis_ps16k;x86_64"
    for k in range(3):
        subprocess.run(f'yes | "{SDK}/cmdline-tools/latest/bin/sdkmanager" --install emulator platform-tools "{img}" "build-tools;36.0.0" "platforms;android-36" > /dev/null 2>&1', shell=True)
        if os.path.exists(f"{SDK}/emulator/emulator") and os.path.isdir(f"{SDK}/system-images"): break
        time.sleep(15)
    os.environ["ANDROID_AVD_HOME"] = os.path.expanduser("~/.android/avd"); os.makedirs(os.environ["ANDROID_AVD_HOME"], exist_ok=True)
    subprocess.run(f'echo no | "{SDK}/cmdline-tools/latest/bin/avdmanager" create avd --force -n nexa --package "{img}" --device pixel_6 > /dev/null 2>&1', shell=True)
    subprocess.Popen(f'"{SDK}/emulator/emulator" -port 5554 -avd nexa -no-window -gpu {GPU} -no-boot-anim -no-snapshot -no-metrics -memory 4096 -cores 4 -camera-back {"virtualscene" if CASO in ("sube", "camara") else "none"} -accel on -qemu -cpu host > "{RT}/emulador.log" 2>&1', shell=True)
    adb("wait-for-device", t=150); fin = time.time() + 420
    while time.time() < fin and sh("getprop sys.boot_completed").strip() != "1": time.sleep(4)
    if sh("getprop sys.boot_completed").strip() != "1": di("MAL  (prueba) Android no arrancó"); di(open(f"{RT}/emulador.log").read()[-1500:]); sys.exit(0)
    sh("settings put global hide_error_dialogs 1"); adb("root"); time.sleep(5); adb("wait-for-device", t=60); adb("logcat", "-G", "8M"); sh(f"settings put global nexa_prueba_microfono {0 if CASO == 'mic0' else 1}"); sh("settings put system screen_off_timeout 1800000")
    di(f"Android {sh('getprop ro.build.version.release').strip()} · página {sh('getconf PAGE_SIZE').strip()} · procesador {' '.join(x for x in ('avx2','fma','f16c','bmi2') if x in sh('cat /proc/cpuinfo'))}")
def huella(f): return subprocess.run(["sha256sum", f], capture_output=True, text=True).stdout.split()[0]
PERM = "POST_NOTIFICATIONS READ_CONTACTS RECORD_AUDIO CALL_PHONE READ_PHONE_STATE ANSWER_PHONE_CALLS READ_CALL_LOG CAMERA READ_CALENDAR SEND_SMS".split()
def pon(arch, prefs=None, perms=PERM):
    f = f"{APKS}/{arch}"; di(f"archivo {arch} sha256 {huella(f)}"); di("instala:", adb("install", "-r", f, t=240).strip().split("\n")[-1], "·", " ".join(sh(f"dumpsys package {Q} | grep -m2 -E 'versionName|versionCode'").split()))
    for p in perms: sh(f"pm grant {Q} android.permission.{p}")
    if prefs:
        d = f"/data/data/{Q}"; u = sh(f"stat -c %u {d}").strip()
        for n, x in prefs.items():
            adb("shell", f"mkdir -p {d}/shared_prefs; cat > {d}/shared_prefs/{n}.xml", ent=("<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>" + x + "</map>\n").encode())
        sh(f"chown -R {u}:{u} {d}/shared_prefs; chmod 771 {d}/shared_prefs; chmod 660 {d}/shared_prefs/*.xml; restorecon -R {d}/shared_prefs")
CALLADA = {"nexa_mensaje_dia": '<boolean name="apagado" value="true" />'}
def ajustes(escucha=True, llamadas=True): return dict(CALLADA, nexa=f'<boolean name="escucha" value="{str(escucha).lower()}" /><boolean name="llamadas" value="{str(llamadas).lower()}" />')
def abre(): r = sh(f"am start -W -n {Q}/com.lurveta.nexa.MainActivity"); return " ".join(x for x in r.split("\n") if "Status" in x or "TotalTime" in x)
def casa(): sh("input keyevent 3"); time.sleep(1)
def manos(si=True):
    if si: sh(f"settings put secure enabled_accessibility_services {Q}/{M}"); sh("settings put secure accessibility_enabled 1")
    else: sh("settings delete secure enabled_accessibility_services"); sh("settings put secure accessibility_enabled 0")
def pid(): return sh(f"pidof {Q}").strip()
TODAS = []
def caidas(): x = adb("logcat", "-b", "crash", "-d"); return x.count(f"Process: {Q}") + len(re.findall(r">>> " + re.escape(Q) + r" <<<", x)), x
def limpia_caidas(): n, x = caidas(); (TODAS.append(x) if n else None); adb("logcat", "-b", "crash", "-c")
# ── El micrófono: lo que Android tiene anotado. El número «riid» sube con cada grabación que abre cualquiera: nada se escapa ──
REC = {}; VIVO = [True]; PRIMERO = [0]
def audio(): return sh("dumpsys audio", t=15)
def mira_mic():
    while VIVO[0]:
        x = audio()
        for m in re.finditer(r"(\d\d-\d\d \d\d:\d\d:\d\d:\d+) rec (start|stop|release|update) riid:(\d+) uid:(\d+).*?pack:(\S*)", x): REC.setdefault((int(m[3]), m[2]), (m[1], m[5]))
        for m in re.finditer(r"session:(\d+) -- source client=(\w+).*?\n?.*?pack:(\S+)", x): REC.setdefault(("activo", m[1]), (time.strftime("%H:%M:%S"), m[3]))
        time.sleep(0.5)
def abiertas(q=None): return sorted({r for r, k in list(REC) if r != "activo" and k == "start" and (q is None or REC[(r, k)][1] == q)})
def grabando(q=None):
    x = audio(); i = x.find("RecordActivityMonitor dump"); y = x[i:i + 4000].split("vents log")[0]; return [m for m in re.findall(r"pack:\s?(\S+)", y) if q is None or m == q]
def maximo(): x = audio(); n = [int(a) for a in re.findall(r"riid:(\d+)", x)]; return max(n) if n else 0
def diario(): return [l for l in re.sub(r"&#10;", "\n", sh(f"cat /data/data/{Q}/shared_prefs/nexa_oido.xml")).replace("&quot;", '"').split("\n")]
def abrio_diario(): return sum("abre el micrófono" in l and "abrió el micrófono" not in l for l in diario())
def por_registro():
    x = [l for l in diario() if "oído propio" in l]; return bool(x) and ("abre el micrófono" in x[-1] or "oyendo" in x[-1] or "vuelve a llegar" in x[-1])
def lista_ya(t=25):
    fin = time.time() + t
    while time.time() < fin:
        if grabando(Q) or API in ("26", "27", "28", "29") and por_registro(): return True
        time.sleep(0.4)
    return False
def cuenta(seg, que):
    a, g, d, r = len(abiertas(Q)), len(abiertas()), abrio_diario(), maximo(); time.sleep(seg); a2, g2, d2, r2 = len(abiertas(Q)), len(abiertas()), abrio_diario(), maximo()
    di(f"  {que}, {seg} s: aperturas de Nexa {a2 - a}, de cualquiera {g2 - g}, según su propio registro {d2 - d}, número de grabación {r} a {r2}"); return max(a2 - a, d2 - d), g2 - g
# ── El cuarto: lo que se pone aquí es lo que oye el micrófono ──
K = "/data/local/tmp/cuarto"
def cuarto():
    J = sorted(x for x in os.listdir(f"{SDK}/platforms") if x.startswith("android-3"))[-1]; B = sorted(x for x in os.listdir(f"{SDK}/build-tools") if x[0] == "3")[-1]; d = f"{RT}/j"; os.makedirs(d, exist_ok=True)
    subprocess.run(["javac", "-nowarn", "-source", "8", "-target", "8", "-cp", f"{SDK}/platforms/{J}/android.jar", "-d", d, f"{AQUI}/Cuarto.java"], capture_output=True)
    subprocess.run([f"{SDK}/build-tools/{B}/d8", "--lib", f"{SDK}/platforms/{J}/android.jar", "--min-api", "30", "--output", f"{RT}/cuarto.jar", *[f"{d}/{x}" for x in os.listdir(d)]])
    adb("push", f"{RT}/cuarto.jar", "/data/local/tmp/"); sh(f"mkdir -p {K}/v"); subprocess.Popen(f'{ADB} shell "CLASSPATH=/data/local/tmp/cuarto.jar app_process / Cuarto {K}" > "{S}/cuarto.txt" 2>&1', shell=True); time.sleep(6); di("cuarto:", " ".join(open(f"{S}/cuarto.txt").read().split()))
def suena(nombre, dura=5):
    """Suena y espera a que termine. Devuelve (empezó, terminó) en el reloj del Android, ms."""
    r = sh(f"cd {K}; rm -f listo; a=$(date +%s%3N); cp v/{nombre}.pcm s.p; mv s.p suena.pcm; for q in $(seq 1 {int(dura * 10) + 80}); do [ -f listo ] && break; sleep 0.1; done; echo $a $(stat -c %Y listo) $(stat -c %y listo)", t=int(dura) + 30)
    m = re.search(r"(\d{13}) (\d{10}) \S+ \d+:\d+:\d+\.(\d{3})", r); return (int(m[1]), int(m[2]) * 1000 + int(m[3])) if m else (ahora(), ahora())
def ventanas(): return [re.search(r"Window\{\S+ \S+ ([^}]*)", l)[1] for l in sh("dumpsys window windows").split("\n") if re.search(r"^\s*Window #\d+ Window\{.*" + re.escape(Q), l)]
def cima(): return " ".join(sh("dumpsys window | grep -m1 mCurrentFocus").split())[:110]

def caso_mic():
    threading.Thread(target=mira_mic, daemon=True).start(); pon(ARCH, ajustes(True, True)); di("abre:", abre()); time.sleep(12); foto("mic-1-app-sin-accesibilidad")
    di("== sin la accesibilidad"); a, g = cuenta(60, "con la app a la vista"); casa(); b, h = cuenta(120, "con la app detrás"); di("aviso «te escucha»:", sh("dumpsys notification --noredact | grep -c 'android.title=.*Nexa te escucha'").strip()); foto("mic-2-detras")
    v(a + b + g + h <= 1, f"sin la accesibilidad el micrófono no se abre solo: {a + b} de Nexa y {g + h} de cualquiera en 3 minutos")
    sh(f"am force-stop {Q}"); abre(); time.sleep(3); casa(); a, g = cuenta(45, "cerrada a la fuerza y abierta otra vez"); v(a + g <= 1, "al volver a abrirla, tampoco")
    if CASO == "mic0":
        di("registro:", sh(f"cat /data/data/{Q}/shared_prefs/nexa_oido.xml | tail -12"))
        from collections import Counter; di("quién lo abre:", Counter(x[1] for (r, k), x in list(REC.items()) if k == "start")); di("servicio de escucha:", sh(f"dumpsys activity services {Q} | grep -c 'ServiceRecord.*EscuchaNexa'").strip())
        for k in range(6): adb("emu", "gsm", "call", f"300555020{k}"); time.sleep(4); adb("emu", "gsm", "cancel", f"300555020{k}"); time.sleep(4)
        a, g = cuenta(60, "sin accesibilidad, después de seis perdidas"); v(a + g <= 1, f"sin la accesibilidad, tras seis perdidas, quieta: {a} de Nexa y {g} de cualquiera en un minuto"); return
    di("== con la accesibilidad"); manos(); v(lista_ya(50), "al encenderla, oye"); a, g = cuenta(120, "quieta"); v(a <= 1, f"oyendo, el micrófono no parpadea: {a} aperturas en 2 minutos")
    di("== seis llamadas perdidas"); peor = 0
    for k in range(6):
        adb("emu", "gsm", "call", f"300555020{k}"); time.sleep(4); adb("emu", "gsm", "cancel", f"300555020{k}"); a, _ = cuenta(20, f"perdida {k + 1}"); peor = max(peor, a)
    a, _ = cuenta(90, "después de las seis"); v(peor <= 2 and a <= 1, f"tras seis perdidas se queda quieta (lo más, {peor} en 20 s; después {a} en 90 s)"); v(bool(grabando(Q)), f"y sigue oyendo (abierto por {grabando()})"); foto("mic-3-tras-perdidas")
    di("== otra app graba un rato y lo suelta"); 
    di("== se apaga la accesibilidad"); manos(False); time.sleep(8); v(not grabando(Q), f"lo suelta (abierto por {grabando()})"); a, g = cuenta(60, "apagada"); v(a == 0, "y no lo vuelve a abrir")
    di("== reiniciar el celular, sin accesibilidad"); adb("reboot"); time.sleep(20); adb("wait-for-device", t=150); fin = time.time() + 240
    while time.time() < fin and sh("getprop sys.boot_completed").strip() != "1": time.sleep(4)
    adb("root"); time.sleep(5); adb("wait-for-device", t=60); REC.clear(); time.sleep(25); a, g = cuenta(60, "tras reiniciar"); v(a == 0, "tras reiniciar sin accesibilidad, Nexa no abre el micrófono")
    manos(); v(lista_ya(60), "y al encenderla, oye sin abrir la app"); a, g = cuenta(40, "tras reiniciar, oyendo"); v(a <= 1, "sin parpadear")

def caso_oido(grupo):
    """Cada audio suena en el cuarto; se anota si despertó y cuánto después de que terminó."""
    L = [l.rstrip("\n").split("\t") for l in open(f"{RT}/voces/lista.tsv", encoding="utf-8")]; L = [l for l in L if l[1].startswith(grupo)]; parte, de = (os.environ.get("PARTE", "0/1")).split("/"); L = L[int(parte)::int(de)]
    cuarto(); pon(ARCH, ajustes(True, False)); di("abre:", abre()); manos(); casa(); d = f"{RT}/estos"; os.makedirs(d, exist_ok=True)
    for l in L: os.link(f"{RT}/voces/{l[0]}.pcm", f"{d}/{l[0]}.pcm")
    adb("push", f"{d}/.", f"{K}/v/", t=200); time.sleep(40); di("oyendo:", lista_ya(40)); llamar = grupo == "llamadas"; des = 0; tot = 0; cpu0 = cpu(); t0 = time.time(); R = open(f"{S}/cada-uno.tsv", "w", encoding="utf-8"); esp = []
    vistos = despiertos()
    for i, l in enumerate(L):
        if not lista_ya(45): di("  NO OYE antes de", l[0], cima()); casa(); lista_ya(30)
        time.sleep(1.3 if llamar else 0.5); a, b = suena(l[0], float(l[3])); tot += 1; ok = False; fin = time.time() + (3.2 if llamar else 2.0)
        while time.time() < fin:
            n = despiertos()
            if n > vistos: ok = True; vistos = n; break
            time.sleep(0.12)
        ms = ""
        if ok:
            des += 1; ms = solto(a) ; ms = str(ms - b) if ms else ""
            if ms and l[1] != "llamadas-tele": esp.append(int(ms))
            if des <= 3 or not llamar and des < 12: time.sleep(0.4); foto(f"desperto-{l[0]}")
            fin2 = time.time() + 40; casa()
            while time.time() < fin2 and not grabando(Q): time.sleep(0.5)
            vistos = max(vistos, despiertos())
        R.write("\t".join((l[0], l[1], l[2], "SÍ" if ok else "no", ms, l[4])) + "\n"); R.flush()
        if ok != llamar: di(f"  {'NO DESPERTÓ' if llamar else 'DESPERTÓ SOLA'} {l[0]} {l[2]} {l[1]} «{l[4]}» {ms}")
    di(f"{grupo}: {tot} audios, despertó {des}"); esp.sort()
    if esp and llamar: di(f"espera desde que termina el audio, ms: mediana {esp[len(esp) // 2]}, el 90 % antes de {esp[int(len(esp) * .9)]}, mínimo {esp[0]}, máximo {esp[-1]} ({len(esp)} medidas)")
    di(f"procesador usado por Nexa: {cpu() - cpu0:.0f} s en {time.time() - t0:.0f} s"); di("memoria:", " ".join(sh(f"dumpsys meminfo {Q} | grep -m1 -E 'TOTAL( PSS)?:?'").split()))
    for c in "llamadas-limpio llamadas-tele llamadas-lejos".split() if llamar else []:
        x = [r.split("\t") for r in open(f"{S}/cada-uno.tsv", encoding="utf-8") if r.split("\t")[1] == c]; di(f"  {c}: {sum(r[3] == 'SÍ' for r in x)} de {len(x)}")
    time.sleep(3); open(f"{S}/diario.txt", "w", encoding="utf-8").write("\n".join(diario())); di("de su registro:", [l for l in diario() if "por texto" in l][-4:])
CUANTOS = {"u": 0, "v": []}
def despiertos():
    """El registro propio guarda solo lo último: se cuentan los nuevos por su hora"""
    x = [l for l in diario() if "oyó nexa" in l]
    for l in x:
        if l not in CUANTOS["v"]: CUANTOS["v"].append(l)
    return len(CUANTOS["v"])
def solto(desde):
    """La hora (ms) en que Nexa soltó el micrófono por última vez, según Android"""
    hoy = sh("date +%Y-%m-%d").strip(); m = re.findall(r"(\d\d)-(\d\d) (\d\d:\d\d:\d\d):(\d+) rec (?:stop|release) riid:\d+ uid:\d+.*?pack:" + re.escape(Q) + r"\s", audio() + "\n")
    if not m: return 0
    e = sh(f"date -d '{hoy} {m[-1][2]}' +%s").strip(); t = int(e) * 1000 + int(m[-1][3]) if e.isdigit() else 0; return t if t >= desde else 0
def cpu():
    p = pid().split()
    if not p: return 0
    x = sh(f"cat /proc/{p[0]}/stat").rsplit(")", 1)[-1].split(); return (int(x[11]) + int(x[12])) / 100 if len(x) > 13 else 0

def razones():
    """Por qué se cerró Nexa cada vez, según Android (11 o más nuevo): bloqueo, falta de memoria, caída… No cuenta lo que pide la prueba misma."""
    R = []
    for b in re.split(r"ApplicationExitInfo #\d+:", sh(f"dumpsys activity exit-info {Q}"))[1:]:
        g = lambda k: (re.search(k + r"=(.*?)(?= \w+=|$)", b, re.M) or [0, "?"])[1].strip()
        if re.search(r"process=" + re.escape(Q) + r"\b", b) and "USER REQUESTED" not in g("reason") and "PACKAGE" not in g("reason"): R.append(f"{g('timestamp')} {g('reason')} {g('subreason')} · {g('description')[:160]}")
    return R
def contacto(n, tel):
    sh("content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n:"); i = re.findall(r"_id=(\d+)", sh("content query --uri content://com.android.contacts/raw_contacts --projection _id"))[-1]
    sh(f"content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:{i} --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'{n}'"); sh(f"content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:{i} --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:{tel}")
BY = {}
def negro():
    """¿Están los dos botones de la hoja de la llamada, «Contestar» claro y «Rechazar» oscuro, uno al lado del otro?"""
    d = adb("exec-out", "screencap", bruto=True)
    if len(d) < 1000: return False
    import struct; w, h = struct.unpack("<II", d[:8]); ini = len(d) - w * h * 4; g = lambda x, y: d[ini + (y * w + x) * 4 + 1]
    return any(all(g(150, y + k) > 200 and 25 < g(620, y + k) < 110 and g(w // 2, y + k) < 25 for k in (-30, 0, 30)) for y in range(int(h * .8), h - 90, 20))
def boton(x):
    """El centro del botón que está en esa columna de la hoja oscura: la barra de abajo de Android lo mueve según la versión."""
    d = adb("exec-out", "screencap", bruto=True)
    if len(d) < 1000: return None
    import struct; w, h = struct.unpack("<II", d[:8]); ini = len(d) - w * h * 4; c = [d[ini + (y * w + x) * 4 + 1] for y in range(h)]; fondo = c[int(h * .7)]; i = [y for y in range(int(h * .8), h - 60) if abs(c[y] - fondo) > 12]
    return (i[0] + i[min(len(i), 190) - 1]) // 2 if len(i) > 60 else None
def perdida(como, toques, n):
    """Cada cuatro toques sin efecto: si la hoja de Nexa ya no está, toca «Answer» o «Decline» en la tarjeta de Android. ¿Se puede contestar así?"""
    if como not in ("boton", "rechazo") or toques % 4 or negro(): return 0
    foto(f"sin-hoja-{n}-{toques}"); sh(f"input tap {774 if como == 'boton' else 307} 362"); time.sleep(.3); negro() or sh(f"input tap {774 if como == 'boton' else 307} 426") ; return 1
def caso_contesta():
    """Muchas llamadas seguidas, guardadas y sin guardar: contestar con el botón de Nexa o con la tecla, rechazar, o que cuelgue quien llama. ¿Contesta, rechaza, deja algo pegado o se reinicia?"""
    pon(ARCH, ajustes(True, True)); di("abre:", abre()); manos(); casa()
    for n, t in (("Camila Duarte", "3005551001"), ("Tía Rosa", "3005551002"), ("Julián Peña", "3005551003")): contacto(n, t)
    time.sleep(40); di("oyendo:", lista_ya(40)); base = ventanas(); di("ventanas antes:", base); guardados = ["3005551001", "3005551002", "3005551003"]; cuenta = {}
    def est(): return (re.search(r"mCallState=(\d)", sh("dumpsys telephony.registry | grep -m1 mCallState")) or [0, "?"])[1]
    def suenan(): x = audio(); u = sh(f"stat -c %u /data/data/{Q}").strip(); i = x.find("players:"); return sum("state:started" in l and f"u/pid:{u}/" in l for l in x[i:].split("\n"))
    plan = [("boton", .2), ("boton", 1.5), ("rechazo", 1), ("boton", 3), ("tecla", 1.5), ("boton", .2), ("rechazo", 3), ("boton", 5), ("cuelga", 1.5), ("boton", .8), ("boton", 2), ("rechazo", .2)]
    total = 12 if API in ("26", "28", "29", "ps16k") else 26; des = int(PARTE.split("/")[0]) if "/" in PARTE else 0
    for k in range(total):
        como, espera = plan[(k + des * 5) % len(plan)]; guardado = (k + des) % 2 == 0; n = guardados[k // 2 % 3] if guardado else f"30055502{k + 10 * des:02d}"
        casa(); time.sleep(3.5); p0 = pid(); base = ventanas(); fondo = negro(); adb("emu", "gsm", "call", n); fin = time.time() + 12
        while time.time() < fin and est() != "1": time.sleep(.1)
        vio = False
        while time.time() < fin and not vio: vio = negro(); time.sleep(.1)
        tarda = 12 - (fin - time.time()); time.sleep(espera); foto(f"c{k:02d}-{como}-0-suena"); by = (como in ("boton", "rechazo") and negro() and boton(150 if como == "boton" else 620)) or 2226; android = 0; ini = time.time(); toques = 0
        while como != "cuelga" and time.time() - ini < 15 and est() == "1": sh({"boton": f"input tap 294 {by}", "rechazo": f"input tap 786 {by}", "tecla": "input keyevent 5"}[como]); toques += 1; android += perdida(como, toques, n); time.sleep(.25)
        if como == "cuelga": adb("emu", "gsm", "cancel", n); time.sleep(.5)
        demora = time.time() - ini; e = est(); t0 = time.time(); r = []
        for seg in (1.5, 3.5, 7): time.sleep(max(0, seg - (time.time() - t0))); foto(f"c{k:02d}-{como}-{seg}s"); w = ventanas(); r.append((seg, [x.split("/")[-1] for x in w if w.count(x) > base.count(x)], suenan()))
        if e == "2" or est() == "1": adb("emu", "gsm", "cancel", n)
        time.sleep(3.5); w = ventanas(); sobra = [x for x in w if w.count(x) > base.count(x)]; p1 = pid(); bien = e == ("2" if como in ("boton", "tecla") else "0") and p0 == p1 and p0 and not sobra and not r[1][2]; c = cuenta.setdefault(como, [0, 0]); c[0] += bool(bien); c[1] += 1
        v(bien, f"{k:02d} {como} a los {espera} s, {'guardado' if guardado else 'sin guardar'}: estado {e} en {demora:.1f} s con {toques} toques en {by}{f' y {android} en la tarjeta de Android, porque la hoja de Nexa no estaba' if android else ''} · hoja {f'vista a los {tarda:.1f} s' if vio else 'NO vista'} · proceso {'igual' if p0 == p1 else f'CAMBIÓ {p0} a {p1}'} · sobra {sobra} · sonando {[(a, c_) for a, _, c_ in r]}")
        if p0 != p1: [di("     razón:", x) for x in razones()[:3]]; manos(); time.sleep(5); lista_ya(40)
    di("RESULTADO de llamadas:", {a: f"{b[0]} de {b[1]}" for a, b in cuenta.items()}); v(lista_ya(40), "después de todas, Nexa oye")
def caso_revive():
    """Android cierra a Nexa (como cuando se cae una app de Google de la que depende) y entra una llamada: ¿sale su hoja y se puede rechazar?"""
    pon(ARCH, ajustes(True, True)); di("abre:", abre()); manos(); contacto("Camila Duarte", "3005551001"); casa(); time.sleep(40); di("oyendo:", lista_ya(40))
    def est(): return (re.search(r"mCallState=(\d)", sh("dumpsys telephony.registry | grep -m1 mCallState")) or [0, "?"])[1]
    for k, ms in enumerate((15, 4, 8, 1, 15, 25, 2, 15)):
        casa(); p0 = pid(); sh(f"kill -9 {p0}"); t = time.time(); oyo = lista_ya(40); di(f"  vuelve a oír a los {time.time() - t:.0f} s: {oyo}, proceso {p0} a {pid()}"); time.sleep(ms); n = "3005551001" if k % 2 else f"300555090{k}"
        adb("emu", "gsm", "call", n); t = time.time(); vio = False
        while time.time() - t < 14 and not vio: vio = negro(); time.sleep(.1)
        d = time.time() - t; foto(f"r{k}-suena"); sh("input tap 786 2226") if vio else None; time.sleep(1.2); e = est(); adb("emu", "gsm", "cancel", n) if e != "0" else None; v(vio and e == "0", f"llamada {ms} s después de volver a oír: hoja {f'a los {d:.1f} s' if vio else 'NO'}, rechazada {e == '0'}"); time.sleep(6)
def caso_acceso():
    """Encender y apagar la accesibilidad varias veces, con la app abierta y sin abrirla: ¿se cae al encenderla?"""
    pon(ARCH, ajustes(True, True)); adb("logcat", "-c")
    for k in range(6):
        if k == 2: di("abre:", abre()); time.sleep(14); foto("acceso-app")
        if k == 4: sh(f"am force-stop {Q}"); time.sleep(2); casa()
        manos(); time.sleep(12); p0 = pid(); b = re.search(r"label=Nexa", sh("dumpsys accessibility")); foto(f"acceso-{k}"); sh("input tap 1050 1100"); time.sleep(8); v(bool(b) and p0 and p0 == pid() and not caidas()[0], f"vez {k + 1}: queda encendida y el proceso sigue ({p0} a {pid()}, caídas {caidas()[0]})")
        if k == 5: v(lista_ya(60), "oye")
        manos(False); time.sleep(4)
def caso_kb16():
    """Android 15 con páginas de 16 KB: ¿quién se cae? Primero solo la accesibilidad y el oído, sin la página web; después la página, varias veces; y cuántas apps del propio Android se caen."""
    di("página de memoria:", sh("getconf PAGE_SIZE").strip()); pon(ARCH, ajustes(True, True)); adb("logcat", "-b", "crash", "-c"); manos(); casa(); v(lista_ya(90), "oye sin abrir su página (carga la librería que oye el nombre)"); time.sleep(50); a = caidas()[0]; v(a == 0, f"con la accesibilidad y el oído, sin la página: caídas {a}"); foto("kb-oye")
    for k in range(6): n0 = caidas()[0]; di(f"  página, vez {k + 1}:", abre()); time.sleep(14); foto(f"kb-pagina-{k}"); di(f"    caídas nuevas {caidas()[0] - n0}, proceso {pid() or 'muerto'}"); sh(f"am force-stop {Q}"); time.sleep(2)
    x = caidas()[1]; from collections import Counter; di("  quién se cayó en total:", dict(Counter(re.findall(r">>> (\S+) <<<", x))))
    for b in re.split(r"(?=\*\*\* \*\*\* \*\*\*)", x):
        if f">>> {Q} <<<" in b: [di("    ", l[40:230]) for l in b.split("\n") if re.search(r"name:|signal|#0[0-5] ", l)]; di("    —")

def caso_reabre():
    """Abrir, cerrar y volver a abrir: ¿la app se queda a la vista? Sin tocar nada más, mirando quién está delante cada 2 s y qué dice Android."""
    pon(ARCH, perms=[] if PARTE == "sin" else PERM)
    def mira(n, s=26):
        t0 = time.time(); antes = None; fuera = False
        while time.time() - t0 < s:
            c = cima(); q = "Nexa" if f"{Q}/" in c else ("nadie" if "null" in c or not c else c.split("/")[-1].split("}")[0].split()[0][-60:])
            if q != antes: di(f"    a los {time.time() - t0:.0f} s delante: {q}"); antes = q
            time.sleep(1.5)
        foto(n); ok = f"{Q}/" in cima(); v(ok, f"{n}: Nexa sigue a la vista a los {s} s (proceso {pid() or 'muerto'})")
        if not ok: [di("    " + l[6:330]) for l in adb("logcat", "-d", t=60).split("\n") if re.search(r"am_kill|am_proc_died|am_crash|has died|Killing|Force finishing|Render process|renderer|FATAL|F DEBUG|finish|START u0|moveTaskToBack|WIN DEATH|libc  *:", l) and re.search(r"nexa|nexuslauncher|webview|chromium|libc", l)][-25:]
    for n, antes in (("1-primera", None), ("2-tras-cerrarla-a-la-fuerza", "fuerza"), ("3-otra-vez-a-la-fuerza", "fuerza"), ("4-desde-el-inicio", "casa"), ("5-quitada-de-recientes", "recientes"), ("6-leyendo-la-pantalla", "leer")):
        if antes == "fuerza": sh(f"am force-stop {Q}"); time.sleep(1)
        if antes in ("casa", "recientes"): casa()
        if antes == "recientes": sh(f"am stack list | grep -i {Q}"); t = re.findall(r"taskId=(\d+): " + re.escape(Q), sh("am stack list")); [sh(f"am stack remove {x}") for x in t]; di("    tareas quitadas:", t); time.sleep(2)
        adb("logcat", "-c"); di(f"== {n}:", abre() if antes != "leer" else textos()[:30]); mira(n)

def caso_camara():
    """La cámara con la mano en el archivo exacto: abre, mira con el detector, las ventanas se mueven con el dedo y al salir se apaga."""
    pon(ARCH); di("abre:", abre()); time.sleep(8); manos(); time.sleep(5)
    def log(): return [l for l in adb("logcat", "-d").split("\n") if re.search(r"mano: |ra: |cámara: |juego: ", l)]
    for vuelta in (1, 2):
        adb("logcat", "-c"); sh(f"am start -W -n {Q}/com.lurveta.os.CamaraManoActivity"); time.sleep(4); foto(f"camara-{vuelta}-entrada"); sh("input tap 540 2010"); time.sleep(25); foto(f"camara-{vuelta}-andando"); L = log(); [di("  ", l[:260]) for l in L[-8:]]
        v(any("mano: lista con el procesador" in l for l in L), f"vuelta {vuelta}: el detector de la mano arranca"); m = [float(x) for x in re.findall(r"([\d.]+) miradas/s", "\n".join(L))]; v(bool(m) and m[-1] > 0, f"vuelta {vuelta}: la cámara mira ({m[-3:]} veces por segundo)"); v(not any("no funciona" in l or "no arrancó" in l and "gráfico" not in l for l in L), f"vuelta {vuelta}: sin fallos de la cámara ni del detector")
        for a in ("540 700 300 1100", "300 1100 760 800", "540 1500 540 1100"): sh(f"input swipe {a} 900"); time.sleep(2)
        foto(f"camara-{vuelta}-movida"); L = log(); v(any("mano: agarra" in l for l in L), f"vuelta {vuelta}: una ventana se agarra con el dedo"); [di("  ", l[:200]) for l in L if "agarra" in l or "suelta" in l or "toca" in l][-6:]; casa(); time.sleep(4); v(any("cerrada al salir" in l for l in log()), f"vuelta {vuelta}: al salir se apaga"); foto(f"camara-{vuelta}-fuera")

def textos():
    sh("rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml"); x = sh("cat /sdcard/u.xml"); return [t for t in re.findall(r'(?:text|content-desc)="([^"]+)"', x)]
def caso_pinta():
    """La pantalla principal sale negra en las capturas: ¿es la app o cómo pinta este Android? Se mira el contenido y se pinta sin la tarjeta gráfica."""
    pon(ARCH); di("dibuja con:", GPU, sh("dumpsys SurfaceFlinger | grep -m1 GLES").strip(), sh("dumpsys package com.google.android.webview | grep -m1 versionName").strip())
    for n in (1, 2):
        sh(f"am force-stop {Q}"); adb("logcat", "-c"); di(f"== vez {n}:", abre()); time.sleep(20); foto(f"pinta-{n}"); t = textos(); di("  a la vista:", cima()[:120]); di("  dice:", t[:40]); v("Entra a Nexa" in t, "la pantalla principal tiene contenido"); sh("setprop debug.hwui.renderer skiagl")
    from collections import Counter; sh("input swipe 540 1700 540 700 300"); time.sleep(2); foto("pinta-abajo")

def caso_llamada():
    """Rechazar, contestar y perder llamadas del teléfono y de otra app, con Nexa oyendo. Después: nada pegado en la pantalla y Nexa sigue oyendo."""
    threading.Thread(target=mira_mic, daemon=True).start(); cuarto(); adb("push", f"{RT}/voces/.", f"{K}/v/", t=300); pon(ARCH, ajustes(True, True)); subprocess.run(["bash", f"{AQUI}/wa.sh", RT]); di("app que llama:", adb("install", "-r", "-g", f"{RT}/wa.apk").strip().split("\n")[-1])
    di("abre:", abre()); manos(); sh(f"cmd notification allow_listener {Q}/{MSJ}"); casa(); time.sleep(20); di("oyendo:", lista_ya(40)); base = ventanas(); di("ventanas de Nexa antes:", base)
    def timbra(): return "=1" in sh("dumpsys telephony.registry | grep -m1 mCallState")
    def estado(): return sh("dumpsys telephony.registry | grep -m1 mCallState").strip()
    def toca(txt, hasta=14):
        """Pulsa el botón por su texto, mirando la pantalla sin apagar la accesibilidad"""
        x, y = (786, 2226) if txt == "Rechazar" else (294, 2226); fin = time.time() + hasta; return x, y, fin
    def despues(n, que, oye=True):
        t0 = time.time()
        for s in (1, 4, 9, 18):
            time.sleep(max(0, s - (time.time() - t0))); foto(f"{n}-{s:02d}s")
        sh("input keyevent 224"); w = ventanas(); foto(f"{n}-fin"); extra = [x for x in w if x not in base or w.count(x) > base.count(x)]; v(not extra, f"{que}: a los 20 s no queda nada de Nexa en la pantalla (sobra {extra})")
        if oye: o = lista_ya(25); v(o, f"{que}: Nexa vuelve a oír"); 
    def libre(): sh("input keyevent 224"); time.sleep(.6); sh("wm dismiss-keyguard"); time.sleep(1); sh("input text 1234"); sh("input keyevent 66"); time.sleep(2); casa()
    num = [100]
    def entra(): num[0] += 1; n = f"3005550{num[0]}"; adb("emu", "gsm", "call", n); return n
    def rechaza_toque(n, nombre):
        fin = time.time() + 16
        while time.time() < fin and timbra(): time.sleep(.5); foto(f"{nombre}-suena"); sh("input tap 786 2226")
        ok = not timbra(); di(f"  {nombre}: {estado()}"); 
        if not ok: adb("emu", "gsm", "cancel", n)
        return ok
    di("== desbloqueado, rechazar con el dedo"); n = entra(); time.sleep(2.5); v(rechaza_toque(n, "a-desbloqueado"), "la rechaza"); despues("a-desbloqueado", "desbloqueado")
    di("== en otra app"); sh("am start -a android.settings.SETTINGS"); time.sleep(2); n = entra(); time.sleep(2.5); v(rechaza_toque(n, "b-otra-app"), "la rechaza"); despues("b-otra-app", "en otra app"); casa()
    di("== la misma persona insiste tres veces seguidas")
    for k in range(3): n = entra(); time.sleep(2.2); rechaza_toque(n, f"c-insiste-{k}"); time.sleep(.5)
    despues("c-insiste", "insiste tres veces")
    di("== contestar «no» con la voz"); n = entra(); time.sleep(7); foto("d-voz-suena"); suena("nogracias", 2); time.sleep(4); foto("d-voz-tras-no"); di("  ", estado()); hablo = not timbra(); di("  la voz la rechazó" if hablo else "  la voz no alcanzó a rechazarla (el dictado de este Android puede no traer español)"); 
    if not hablo: rechaza_toque(n, "d-voz")
    despues("d-voz", "contestar no con la voz")
    di("== el que llama cuelga")
    for s in (0.5, 1, 1.5, 3, 6, 12): n = entra(); time.sleep(s); adb("emu", "gsm", "cancel", n); time.sleep(5); foto(f"e-cuelga-{s}"); w = ventanas(); extra = [x for x in w if w.count(x) > base.count(x)]; di(f"  cuelga a los {s} s: a los 5 s sobra {extra}"); time.sleep(8)
    despues("e-cuelga", "el que llama cuelga")
    di("== contestada a mano apenas entra"); n = entra(); time.sleep(.3); sh("input keyevent 5"); time.sleep(6); foto("f-contestada"); di("  ", estado(), "micrófono:", grabando()); v("=2" in estado(), "quedó contestada"); v(not grabando(Q), "durante la llamada Nexa no graba"); w = ventanas(); di("  ventanas", w); adb("emu", "gsm", "cancel", n); despues("f-contestada", "contestada a mano")
    di("== contestada con el botón de Nexa"); n = entra(); time.sleep(4); fin = time.time() + 12
    while time.time() < fin and timbra(): sh("input tap 294 2226"); time.sleep(1)
    time.sleep(5); foto("g-contestar"); di("  ", estado()); v("=2" in estado(), "la contesta"); v(not grabando(Q), "durante la llamada Nexa no graba"); adb("emu", "gsm", "cancel", n); despues("g-contestar", "contestada con Nexa")
    di("== llamada de WhatsApp (app de mentira)")
    def wa(o, **k): return sh(f"am start -n com.whatsapp/.Llama --es que {o} " + " ".join(f"--es {a} '{b}'" for a, b in k.items()))
    wa("entra"); casa(); time.sleep(5); foto("h-wa-suena"); fin = time.time() + 12
    while time.time() < fin and "RECHAZADA" not in adb("logcat", "-d", "-s", "WaPrueba"): sh("input tap 786 2226"); time.sleep(1)
    v("RECHAZADA" in adb("logcat", "-d", "-s", "WaPrueba"), "WhatsApp: la rechaza"); despues("h-wa", "WhatsApp rechazada"); adb("logcat", "-c")
    wa("entra"); casa(); time.sleep(4); foto("i-wa-suena"); wa("cuelga"); casa(); despues("i-wa-cuelga", "WhatsApp, cuelga el que llama")
    di("== bloqueado"); sh("locksettings set-disabled false"); sh("locksettings set-pin 1234")
    for k, cual in enumerate(("apagada", "encendida")):
        sh("input keyevent 223"); time.sleep(3)
        if cual == "encendida": sh("input keyevent 224"); time.sleep(1.5)
        n = entra(); time.sleep(3); foto(f"j-bloqueado-{cual}-suena"); v(rechaza_toque(n, f"j-bloqueado-{cual}"), f"bloqueado, pantalla {cual}: la rechaza"); despues(f"j-bloqueado-{cual}", f"bloqueado, pantalla {cual}", oye=False); di("  oye bloqueado:", bool(lista_ya(20)))
    wa_b = None; sh("input keyevent 223"); time.sleep(3); n = entra(); time.sleep(6); adb("emu", "gsm", "cancel", n); despues("k-bloqueado-perdida", "bloqueado, perdida", oye=False)
    libre(); foto("l-al-abrir"); w = ventanas(); extra = [x for x in w if w.count(x) > base.count(x)]; v(not extra, f"al desbloquear no hay nada pegado (sobra {extra})"); v(lista_ya(30), "al desbloquear, Nexa oye")
    sh("locksettings clear --old 1234"); di("== después de todo, la llaman por su nombre"); n0 = despiertos(); ids = [l.split("\t")[0] for l in open(f"{RT}/voces/lista.tsv", encoding="utf-8") if "\tllamadas-limpio\t" in l and "Nexa" in l][:6]; si = 0
    for i in ids:
        lista_ya(40); time.sleep(1.5); suena(i, 3); time.sleep(3.2); m = despiertos(); si += m > n0; n0 = m
    v(si >= 3, f"despierta {si} de {len(ids)}") if ids else di("  (sin audios de llamada en esta corrida)"); foto("m-despierta")

def caso_sube():
    """Encima de la versión que ya tienen: datos, permisos, accesibilidad, y cada pantalla."""
    vieja = "vieja-publica.apk" if "publica" in APP else "vieja-prueba.apk"; base = dict(CALLADA, nexa='<boolean name="escucha" value="true" /><boolean name="llamadas" value="true" /><string name="trato">usted</string><string name="nombre">Ana</string>', marca_prueba='<string name="x">marca-072</string>')
    pon(vieja, base); di("abre:", abre()); time.sleep(12); manos(); sh(f"cmd notification allow_listener {Q}/{MSJ}"); time.sleep(20); casa(); foto("sube-1-vieja")
    def pasos(): return (sorted(set(re.findall(r"permission\.([A-Z_]+): granted=true", sh(f"dumpsys package {Q}")))), sh("settings get secure enabled_accessibility_services").strip(), Q in sh("settings get secure enabled_notification_listeners"))
    def datos(): r = {}; [r.__setitem__(f, sh(f"cat /data/data/{Q}/shared_prefs/{f}")) for f in sh(f"ls /data/data/{Q}/shared_prefs").split()]; return r
    sh(f"am force-stop {Q}"); time.sleep(2); manos(); time.sleep(6); d0, p0 = datos(), pasos(); di("  el servicio antes:", bool(re.search(r"label=Nexa", sh("dumpsys accessibility"))), "· su proceso:", pid()); f0 = set(sh(f"ls -R /data/data/{Q}/files /data/data/{Q}/databases").split()); limpia_caidas()
    f = f"{APKS}/{ARCH}"; di(f"encima, {ARCH} sha256 {huella(f)}:", adb("install", "-r", f, t=240).strip().split("\n")[-1], "·", " ".join(sh(f"dumpsys package {Q} | grep -m2 -E 'versionName|versionCode'").split())); time.sleep(15); d1, p1 = datos(), pasos()
    def claves(x): return dict(re.findall(r'name="([^"]+)"(?: value="([^"]*)")?', x))
    falta = {a: sorted(set(claves(d0[a])) - set(claves(d1.get(a, "")))) for a in d0 if a != "nexa_oido.xml"}; falta = {a: c for a, c in falta.items() if c or a not in d1}; v(not falta, f"no se pierde ningún dato guardado ({len(d0)} archivos; faltan {falta})"); cambia = {a: [(k, claves(d0[a])[k], claves(d1[a])[k]) for k in claves(d0[a]) if k in claves(d1.get(a, "")) and claves(d0[a])[k] != claves(d1[a])[k]] for a in d0}; di("  valores que cambiaron:", {a: c for a, c in cambia.items() if c}); v("marca-072" in d1.get("marca_prueba.xml", ""), "la marca sigue"); v(p0[0] == p1[0] and len(p1[0]) > 5, f"los mismos {len(p1[0])} permisos"); di("  antes:", p0[1:], "· después:", p1[1:]); v(M in p1[1] and p1[2], "siguen la accesibilidad y el acceso a los avisos")
    time.sleep(10); v(re.search(r"Service\[label=Nexa|Bound services:?\{?.*Nexa|label=Nexa", sh("dumpsys accessibility")), "el servicio de accesibilidad vuelve solo, sin abrir la app"); v(lista_ya(60), "y oye sin abrir la app"); di("abre:", abre()); time.sleep(12); foto("sube-2-nueva"); v(bool(pid()) and not caidas()[0], f"abre y no se cae (caídas {caidas()[0]})")
    di("  su registro:", [l for l in diario() if "texto" in l or "propio" in l][-5:])
    B = sorted(x for x in os.listdir(f"{SDK}/build-tools") if x[0] == "3")[-1]; x = subprocess.run([f"{SDK}/build-tools/{B}/aapt2", "dump", "xmltree", f, "--file", "AndroidManifest.xml"], capture_output=True, text=True).stdout; acts = sorted(set(re.findall(r'E: activity .*?\n(?:.*\n){1,14}?.*?name\([^)]*\)="(com\.lurveta[^"]*)"', x))); di("  pantallas:", len(acts))
    for a in acts:
        limpia_caidas(); e = sh(f"am start -n {Q}/{a}"); time.sleep(5); n, t = caidas(); foto("p-" + a.split(".")[-1]); v(n == 0, f"pantalla {a.split('.')[-1]}: sin caída · {cima()[:80]} {'(' + re.search('(Error|Exception)[^\\n]*', e)[0][:70] + ')' if re.search('Error|Exception', e) else ''}"); sh("input keyevent 4"); time.sleep(1); casa()
    di("== recién instalada, sin permisos ni ajustes"); adb("uninstall", Q); manos(False); limpia_caidas(); di("instala:", adb("install", f, t=240).strip().split("\n")[-1]); di("abre:", abre()); time.sleep(14); foto("sube-3-limpia"); time.sleep(50); v(bool(pid()) and not caidas()[0], "recién instalada abre y sigue abierta un minuto"); foto("sube-4-limpia-minuto")
    x = adb("logcat", "-d", t=60); m = sorted(set(l[19:220] for l in x.split("\n") if re.search(r"ClassNotFound|NoSuchMethod|NoSuchField|NoClassDefFound|VerifyError|UnsatisfiedLink|ExceptionInInit|dlopen failed", l) and ("lurveta" in l or (pid() and f" {pid()} " in l)))); di("  clases o bibliotecas que no abren:", m[:12])

def caso_basico():
    """Abre, oye y despierta: lo mínimo, con las caídas a la vista"""
    pon(ARCH, ajustes(True, True)); di("abre:", abre()); time.sleep(12); foto("basico-1"); v(bool(pid()) and not caidas()[0], "abre y sigue abierta"); manos(); v(lista_ya(60), "oye"); time.sleep(45); v(not caidas()[0], "sigue sin caerse"); foto("basico-2"); di("  su registro:", diario()[-6:])
    x = adb("logcat", "-d", t=60); [di("  ", l[19:240]) for l in x.split("\n") if re.search(r"dlopen failed|UnsatisfiedLink|16 ?KB|page size", l)][:12]

try:
    arranca(); {"basico": caso_basico, "mic": caso_mic, "mic0": caso_mic, "pinta": caso_pinta, "camara": caso_camara, "reabre": caso_reabre, "contesta": caso_contesta, "acceso": caso_acceso, "kb16": caso_kb16, "revive": caso_revive, "llamada": caso_llamada, "sube": caso_sube}.get(CASO, lambda: caso_oido(CASO))()
except SystemExit: raise
except BaseException as e:
    import traceback; di("MAL  (prueba) se cortó:", traceback.format_exc()[-1500:])
finally:
    VIVO[0] = False; n, x = caidas(); di(f"{'BIEN' if not n else 'MAL '} caídas de Nexa: {n}"); x = "\n\n".join(TODAS) + x; [di("  caída: " + l[:230]) for l in [q for q in x.split("\n") if re.search(r"Process:|Exception|Error|signal|Abort|#0[0-9] |at com\.lurveta|Cause", q)][:40]]; open(f"{S}/caidas.txt", "w").write(x)
    # Un cierre sin excepción (bloqueo, memoria, otra app que la arrastra) no sale en «crash»: Android anota la razón aquí
    open(f"{S}/salidas.txt", "w").write(sh(f"dumpsys activity exit-info {Q}")); raz = razones(); di(f"{'BIEN' if not raz else 'MAL '} Nexa no se cierra sola: {len(raz)}"); [di("  cierre:", x) for x in raz[:12]]
    open(f"{S}/android.txt", "w").write("\n".join(l for l in adb("logcat", "-d", "-v", "time", t=60).split("\n") if re.search(r"ActivityManager|ActivityTaskManager|WindowManager|lowmemorykiller|lmkd|InputDispatcher|Choreographer|" + re.escape(Q), l))[-3000000:])
    open(f"{S}/micro.txt", "w").write("\n".join(f"{v[0]} {k[1]} {k[0]} {v[1]}" for k, v in sorted(REC.items(), key=lambda z: z[1][0]))); open(f"{S}/diario.txt", "w", encoding="utf-8").write("\n".join(diario())); subprocess.run([ADB, "emu", "kill"], capture_output=True)
