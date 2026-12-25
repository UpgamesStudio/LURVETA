#!/usr/bin/env bash
# La casa de Nexa instalada de cero en un Ubuntu 24.04, con las dos apps. Uso: servidor.sh <apk lurveta os> <apk nexa, misma firma> <carpeta del repo con Nexa> <salida>
set -u
S="$4"; mkdir -p "$S"; R="$S/resumen-servidor.txt"; : > "$R"; AQUI="$(cd "$(dirname "$0")" && pwd)"
es() { if [ "$2" = 1 ]; then echo "✓ $1"; else echo "✗ $1"; fi | tee -a "$R"; }; a() { timeout 60 adb -s 127.0.0.1:5555 "$@"; }; si() { if "$@" > /dev/null 2>&1; then echo 1; else echo 0; fi; }; no() { if "$@" > /dev/null 2>&1; then echo 0; else echo 1; fi; }
espera() { local i; for i in $(seq 1 "$3"); do a logcat -d -s "$1" 2> /dev/null | grep -qE "$2" && { echo 1; return; }; sleep 1; done; echo 0; }
frente() { local i; for i in $(seq 1 "$2"); do a shell dumpsys activity activities 2> /dev/null | grep -m1 -E 'topResumedActivity' | grep -qE "$1" && { echo 1; return; }; sleep 1; done; echo 0; }
T0=$SECONDS; sudo LURVETA_MEMORIA="${LURVETA_MEMORIA:-3000}" bash "$AQUI/../servidor/instalar.sh" "$1" "$2" 2>&1 | tee "$S/instalar.txt"; es "la instalación termina" "$(grep -c '^Listo' "$S/instalar.txt")"; echo "tardó $((SECONDS-T0)) s, con ${LURVETA_MEMORIA:-3000} MB para el Android"
es "adb no queda como administrador" "$(a shell id -u | grep -c '^2000')"; a root > /dev/null; sleep 4; adb connect 127.0.0.1:5555 > /dev/null
es "Lurveta OS es el inicio" "$(frente 'com.lurveta.os' 20)"; a exec-out screencap -p > "$S/servidor-1-inicio.png"
es "Nexa se enlaza con Lurveta OS" "$(espera ManosNexa 'gafas: conectada' 60)"

# ── Puertas ──
es "adb solo escucha en la propia máquina" "$([ "$(sudo ss -ltnH 'sport = :5555' | awk '{print $4}' | sort -u)" = 127.0.0.1:5555 ] && echo 1 || echo 0)"
IP=$(hostname -I | awk '{print $1}'); es "por la red no se llega a adb" "$(no timeout 5 bash -c "</dev/tcp/$IP/5555")"
es "el Android no llega a los datos del proveedor" "$(no a shell 'toybox timeout 6 nc -w 4 169.254.169.254 80 < /dev/null')"
( python3 -m http.server 8099 --bind 0.0.0.0 > /dev/null 2>&1 & echo $! > /tmp/h.pid ); sleep 1; es "ni a los servicios de esta máquina" "$(no a shell "toybox timeout 6 nc -w 4 $IP 8099 < /dev/null")"; kill "$(cat /tmp/h.pid)"
es "pero sí a internet" "$(si a shell 'toybox timeout 12 nc -w 8 lurveta.com 443 < /dev/null')"

# ── Nexa usa su casa ──
node "$3/apps/nexa-android/pruebas/servidor-prueba.cjs" > "$S/servidor-mentira.txt" 2>&1 & SRV=$!; trap 'kill $SRV 2> /dev/null' EXIT; sleep 2; a reverse tcp:8787 tcp:8787 > /dev/null; a shell iptables -t nat -A OUTPUT -d 10.0.2.2 -p tcp --dport 8787 -j REDIRECT     # la Nexa de prueba solo acepta esa dirección sin cifrar
nexa() { a shell "am broadcast -n com.lurveta.nexa/.PruebaOrden $1" > /dev/null 2>&1; }; decir() { a logcat -c; nexa "--es voz '$1'"; }
nexa "--es api http://10.0.2.2:8787 --es token prueba --es usuario prueba"; sleep 3
decir 'nexa abre ajustes'; es "«abre ajustes»: los abre" "$(frente 'com.android.settings' 25)"; sleep 3; a exec-out screencap -p > "$S/servidor-2-ajustes.png"; a logcat -d -s ManosNexa | tail -15 > "$S/servidor-ajustes.txt"
decir 'nexa ve al inicio'; es "«ve al inicio»: vuelve a Lurveta OS" "$(frente 'com.lurveta.os' 20)"; sleep 3
decir 'nexa recuérdame en 20 segundos que saque la ropa'; sleep 35; es "«recuérdame…»: avisa" "$(a shell dumpsys notification --noredact | grep -c -m1 -iE 'sacar la ropa|saque la ropa')"
decir 'nexa abre nequi'; es "«abre nequi»: no, los bancos siguen cerrados" "$(espera ManosNexa '[Bb]anco' 12)"

# ── Cuánto ocupa todo junto: el Android con las dos apps y, a su lado, un navegador con tres páginas de verdad ──
junto() { python3 - "$1" <<'PY'
import glob,sys
t=n=0
for d in glob.glob('/proc/[0-9]*'):
    try:
        if sys.argv[1] in open(d+'/cmdline').read():
            t+=next(int(l.split()[1]) for l in open(d+'/smaps_rollup') if l.startswith('Pss:')); n+=1
    except Exception: pass
print(f'{t//1024} MB en {n} procesos')
PY
}
C=$(command -v google-chrome || command -v chromium); H=$(mktemp -d); sudo casa estado > "$S/carga.txt" 2>&1; echo "libre antes: $(free -m | awk '/Mem/{print $7}') MB" >> "$S/carga.txt"
"$C" --headless=new --no-first-run --disable-gpu --user-data-dir="$H" --remote-debugging-port=9333 https://es.wikipedia.org/wiki/Colombia > /dev/null 2>&1 & CH=$!; sleep 5; for u in https://lurveta.com https://threejs.org/examples/webgl_geometry_cube.html; do curl -s -X PUT "http://127.0.0.1:9333/json/new?$u" > /dev/null; done; sleep 20
{ echo "navegador con tres páginas: $(junto "$H")"; sudo casa estado; echo "libre después: $(free -m | awk '/Mem/{print $7}') MB"; echo "carga: $(cut -d' ' -f1-3 /proc/loadavg) en $(nproc) procesadores"; } >> "$S/carga.txt" 2>&1; kill $CH; cat "$S/carga.txt"

# ── Se apaga y vuelve sola, con lo que tenía ──
a shell 'echo aqui > /sdcard/prueba.txt'; sync; { free -m; sudo casa estado; } > "$S/servidor-recursos.txt" 2>&1; cat "$S/servidor-recursos.txt"
sudo systemctl restart docker; sleep 5; for i in $(seq 1 60); do adb connect 127.0.0.1:5555 > /dev/null 2>&1; [ "$(a shell getprop sys.boot_completed 2> /dev/null | tr -d '\r')" = 1 ] && break; sleep 3; done
es "tras reiniciar vuelve sola a Lurveta OS" "$(frente 'com.lurveta.os' 60)"; es "y conserva sus cosas" "$(a shell cat /sdcard/prueba.txt 2> /dev/null | grep -c aqui)"; es "Nexa también vuelve" "$(espera ManosNexa 'gafas: conectada' 90)"; a exec-out screencap -p > "$S/servidor-3-tras-reiniciar.png"
es "las puertas siguen cerradas" "$(no a shell 'toybox timeout 6 nc -w 4 169.254.169.254 80 < /dev/null')"
f=$(sudo casa respaldo | tail -1); es "el respaldo sale y solo lo abre el administrador" "$([ "$(sudo stat -c %a "$f")" = 600 ] && sudo tar -tzf "$f" > /dev/null && echo 1 || echo 0)"; sudo ls -l "$f" | awk '{printf "respaldo: %.0f MB\n",$5/1e6}'
sleep 40; adb connect 127.0.0.1:5555 > /dev/null 2>&1; a logcat -d -b crash > "$S/servidor-caidas.txt" 2>&1; es "ninguna caída de las dos apps" "$(grep -cE 'Process: com.lurveta' "$S/servidor-caidas.txt" | sed 's/^0$/x/; s/^[1-9].*/0/; s/x/1/')"
B=$(grep -c '^✓' "$R"); M=$(grep -c '^✗' "$R"); echo "SERVIDOR: $B bien · $M mal" | tee -a "$R"; [ "$M" = 0 ]
