#!/usr/bin/env bash
# Las dos apps juntas en un Android de verdad: Nexa oye y hace, y se ve en unas gafas simuladas. Micrófono y servidor de
# mentira (los de las pruebas de Nexa). Uso: con-nexa.sh <apk lurveta os> <apk nexa> <carpeta del repo con Nexa> <salida>
set -u
APK="$1"; NEXA="$2"; RN="$3"; S="$4"; mkdir -p "$S"; R="$S/resumen-con-nexa.txt"; : > "$R"; P=com.lurveta.os
. "$(dirname "$0")/android.sh"
adb install -r -g "$APK" | tail -1; adb install -r -g "$NEXA" | tail -1
NEXA_APK="$NEXA" node "$RN/apps/nexa-android/pruebas/servidor-prueba.cjs" > "$S/servidor.txt" 2>&1 & SRV=$!; trap 'kill $SRV 2>/dev/null; adb emu kill > /dev/null 2>&1; kill $EMU 2>/dev/null' EXIT
adb root > /dev/null; sleep 5; timeout 60 adb wait-for-device
N="am broadcast -n com.lurveta.nexa/.PruebaOrden"; nexa() { timeout 20 adb shell "$N $1" > /dev/null 2>&1; }; decir() { adb logcat -c; nexa "--es voz '$1'"; }
adb shell settings put secure enabled_accessibility_services com.lurveta.nexa/com.lurveta.nexa.ManosNexa; adb shell settings put secure accessibility_enabled 1; sleep 8
es "Nexa se enlaza sola con Lurveta OS" "$(espera ManosNexa 'gafas: conectada' 15)"
nexa "--es api http://10.0.2.2:8787 --es token prueba --es usuario prueba"; sleep 2; nexa "--es oido_prueba 1"

adb logcat -c; nexa "--es voz 'nexa acércalo'"; sleep 4; es "con las gafas cerradas no hay órdenes de gafas" "$([ "$(hay ManosNexa 'paso: gafas|gafas ok')" = 0 ] && echo 1 || echo 0)"
pantalla_externa; gafas; es "abren las gafas" "$(espera LurvetaOS 'GAFAS 3840x1080, una imagen por ojo' 25)"; es "y Nexa lo sabe" "$(espera ManosNexa 'gafas: abiertas' 10)"; sleep 5

decir 'nexa me puse las tapas'; sleep 5; es "«me puse las tapas»: ve por la cámara" "$(adb logcat -d -s ManosNexa | grep -c -m1 'Ahora ves por la cámara')"; adb logcat -d -s ManosNexa | tail -15 > "$S/nexa-tapas.txt"
decir 'nexa acércalo al doble'; sleep 2; es "captura: Nexa contesta en las gafas" "$(externa 11-nexa-acercar)"; adb logcat -d -s ManosNexa | tail -15 > "$S/nexa-acercar.txt"; es "«acércalo al doble»: acerca" "$(adb logcat -d -s ManosNexa | grep -c -m1 'Ahora a 2 veces')"; sleep 3
decir 'nexa vista normal'; sleep 5
decir 'nexa qué tengo al frente'; sleep 1; es "captura: mirando" "$(externa 12-nexa-mirando)"; es "«¿qué tengo al frente?» usa la cámara de las gafas" "$(espera ManosNexa 'cámara: foto enviada, respuesta 200' 25)"; sleep 1; es "captura: la respuesta en las gafas" "$(externa 13-nexa-al-frente)"; adb logcat -d -s ManosNexa | tail -30 > "$S/nexa-frente.txt"; es "sin abrir la cámara del celular" "$(adb logcat -d | grep -c 'CamaraNexa' | sed 's/^0$/x/; s/^[1-9].*/0/; s/x/1/')"; sleep 5
decir 'nexa qué puedo decirte'; sleep 3; es "captura: ayuda" "$(externa 14-nexa-ayuda)"; sleep 6
adb logcat -c; adb shell input -d "$D" tap 960 540; es "un toque en las gafas la pone a oír" "$(espera ManosNexa 'gafas: tocó el mando' 6)"; sleep 2; es "captura: oyendo" "$(externa 15-nexa-oyendo)"
foto 16-celular
adb logcat -c; adb shell am force-stop $P; es "si Lurveta OS se cierra, Nexa lo nota y sigue" "$(espera ManosNexa 'gafas: se fueron' 10)"; es "Nexa sigue viva" "$(adb shell pidof com.lurveta.nexa | grep -c '[0-9]')"
adb logcat -d -b crash > "$S/caidas-con-nexa.txt"; es "ninguna caída" "$(grep -cE 'com.lurveta' "$S/caidas-con-nexa.txt" | sed 's/^0$/x/; s/^[1-9].*/0/; s/x/1/')"
B=$(grep -c '^✓' "$R"); M=$(grep -c '^✗' "$R"); echo "CON NEXA: $B bien · $M mal" | tee -a "$R"; [ "$M" = 0 ]
