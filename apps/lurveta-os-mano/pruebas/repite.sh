#!/usr/bin/env bash
# ¿Le llega siempre la foto a Nexa? Repite el pedido muchas veces, con ratos quietos de distinto largo, y dice cuántas falló, en qué paso
# y cuánto tardó. Uso: repite.sh <apk> <salida> [veces]
set -u
APK="$1"; S="$2"; N="${3:-36}"; mkdir -p "$S"; R="$S/resumen-repite.txt"; : > "$R"; P=com.lurveta.muestra; A=com.lurveta.os.CamaraManoActivity
. "$(dirname "$0")/../../lurveta-os-inicio/pruebas/android.sh"
adb root > /dev/null 2>&1; sleep 3; adb wait-for-device; adb shell settings put global hide_error_dialogs 1; adb shell am force-stop com.google.android.apps.nexuslauncher; adb shell input keyevent 3; adb install -r -g "$APK" | tail -1
dedos() { adb logcat -c; adb shell am broadcast -n $P/com.lurveta.os.ManoReceiver --es que dedos --ef x "$1" --ef y "$2" --ef x2 "${3:-$1}" --ef y2 "${4:-$2}" > /dev/null; }
empieza() { adb shell am force-stop $P; adb shell am start -n $P/.NexaActivity > /dev/null; sleep 1; banco nexa; adb logcat -c; adb shell am start -n $P/$A > /dev/null; toca '^Empezar$'; [ "$(espera LurvetaOS 'ra: [1-9]' 60)" = 1 ] || echo "   la cámara no encendió"; orden hoy --esa que Turno --esa detalle Calendario --efa horas 23.9; }
F=0; : > "$S/tiempos.txt"
for i in $(seq 1 "$N"); do
  if [ $(( (i - 1) % 6 )) = 0 ]; then empieza; dedos .3 .2 .5 .7; sleep 4; dedos .85 .75; sleep 4; else sleep $(( (i * 7) % 24 )); fi
  dedos .25 .45; V="$(espera BANCO 'a Nexa: mira' 12)"
  adb logcat -d -v epoch -s LurvetaOS BANCO | python3 -c '
import re,sys
t={}
for l in sys.stdin:
    m=re.match(r"\s*(\d+\.\d+)",l)
    if m:
        for k,p in (("toca","mano: toca nexa"),("foto","ra: pide mirar"),("puente","puente: la cámara"),("nexa","a Nexa: mira")):
            if p in l: t.setdefault(k,float(m[1]))
b=t.get("toca") or t.get("foto") or 0
print(sys.argv[1]," ".join(f"{k} +{(t[k]-b)*1000:.0f}ms" if k in t else f"{k} NO" for k in ("toca","foto","puente","nexa")))' "$i" | tee -a "$S/tiempos.txt"
  if [ "$V" != 1 ]; then F=$((F+1)); { echo "══ $i"; adb shell dumpsys activity processes | grep -A40 "$P" | grep -E "APP\*|isFrozen|curProcState|oom adj|isPendingFreeze" ; adb logcat -d | tail -400; } >> "$S/que-pasa-repite.txt" 2>&1; fi
  orden decir --es texto 'Hay\ una\ mesa.'; sleep 1
done
es "la foto le llegó a Nexa las $N veces (falló $F)" "$([ "$F" = 0 ] && echo 1 || echo 0)"
[ "$F" = 0 ]
