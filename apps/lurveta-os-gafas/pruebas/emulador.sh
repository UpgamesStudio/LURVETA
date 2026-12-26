#!/usr/bin/env bash
# Lurveta OS en un Android de verdad (emulador), con una pantalla externa simulada de 3840 × 1080 que hace de gafas en 3D.
# Uso: emulador.sh <apk> <carpeta de salida>. Cada comprobación sale con ✓ o ✗ en resumen.txt.
set -u
APK="$1"; S="$2"; mkdir -p "$S"; R="$S/resumen.txt"; : > "$R"; P=com.lurveta.os
. "$(dirname "$0")/android.sh"
adb install -r -g "$APK" | tail -1; es "se instala" "$(adb shell pm list packages | grep -c "^package:$P\s*$")"

# Leer la pantalla falla cuando el Android recién arrancado no se queda quieto: se lee otra vez hasta que diga lo esperado, o se da por malo
lee() { local i; for i in 1 2 3 4 5 6; do adb shell rm -f /sdcard/v.xml; adb shell uiautomator dump /sdcard/v.xml > /dev/null 2>&1; adb shell cat /sdcard/v.xml > "$S/inicio.xml" 2> /dev/null; grep -q "$1" "$S/inicio.xml" && { echo 1; return; }; sleep 3; done; echo 0; }

# ── 1. El inicio en el celular ──
adb shell am start -W -n $P/.InicioActivity > "$S/arranque.txt" 2>&1; sleep 4; A="$(lee 'Abrir en las gafas')"; foto 1-inicio
es "el inicio muestra «Abrir en las gafas»" "$A"; es "y dice que conectes las gafas" "$(grep -c 'Conéctalas con su cable' "$S/inicio.xml")"
adb shell am start -n $P/.InicioActivity > /dev/null 2>&1; es "ser el inicio del celular viene apagado" "$(adb shell cmd package query-activities -a android.intent.action.MAIN -c android.intent.category.HOME | grep -c "$P" | sed 's/^0$/x/; s/^[1-9].*/0/; s/x/1/')"
N="$(adb shell dumpsys package $P | sed -n '/requested permissions/,/install permissions/p' | grep -E 'INTERNET|RECORD_AUDIO|EXTERNAL_STORAGE' | wc -l)"; es "no pide internet, micrófono ni archivos" "$([ "$N" = 0 ] && echo 1 || echo 0)"

# ── 2. Unas gafas simuladas: segunda pantalla de 3840 × 1080 ──
pantalla_externa
es "el inicio nota que las gafas están conectadas en 3D" "$(lee 'Conectadas, en 3D')"
adb shell am start -n $P/.InicioActivity > /dev/null 2>&1; sleep 1; adb shell run-as $P mkdir -p shared_prefs; gafas
es "la vista abre en las gafas con una imagen por ojo" "$(espera LurvetaOS 'GAFAS 3840x1080, una imagen por ojo' 20)"
sleep 6; banco nexa; sleep 2; es "Nexa se conecta por el puente" "$(espera BANCO 'nexa: conectada' 8)"; orden tapas --ez si true; sleep 2; es "captura: reposo con tapas" "$(externa 2-gafas-reposo)"
orden oir; orden abrio; orden palabras --es texto 'qué\ tengo\ al\ frente'; orden nivel --ef num 0.7; sleep 1; es "captura: Nexa oyendo" "$(externa 3-gafas-te-oye)"
orden decir --es texto 'Tienes\ al\ frente\ una\ taza,\ una\ manzana\ y\ una\ planta.' --ef seg 20; sleep 2; es "captura: Nexa respondiendo" "$(externa 4-gafas-responde)"; orden dijo; orden cerrar
orden zoom --ef num 2; sleep 2; es "captura: acercar" "$(externa 5-gafas-lupa)"; orden zoom --ef num 1; sleep 1
banco foto; es "Nexa recibe una foto de las gafas" "$(espera BANCO 'foto: 1280x720 [0-9]{5,}' 8)"; adb shell run-as $P cat files/foto.jpg > "$S/foto-para-nexa.jpg"
adb logcat -c; banco muda --ez si true; es "si la cámara se muere, avisa" "$(espera LurvetaOS 'sin imagen de la cámara' 5)"; es "y lo dice en voz alta" "$(espera LurvetaOS 'voz: Quítate las tapas' 5)"; sleep 1; es "captura: sin cámara" "$(externa 6-gafas-sin-camara)"
banco foto; es "sin imagen no entrega una foto vieja" "$(espera BANCO 'foto: no' 8)"; banco muda --ez si false; es "cuando vuelve la imagen, sigue" "$(espera LurvetaOS 'volvió la imagen' 15)"
orden tapas --ez si false; orden decir --es texto 'Te\ quedan\ veinte\ minutos\ para\ salir.' --ef seg 20; sleep 2; es "captura: sin tapas" "$(externa 7-gafas-sin-tapas)"; orden cerrar
adb logcat -c; adb shell input -d "$D" tap 960 540; es "un toque le avisa a Nexa" "$(espera BANCO 'a Nexa: toque' 6)"
sleep 6; adb logcat -d -s LurvetaOS | grep 'medida:' | tail -3 | tee "$S/medidas.txt"; es "hay medidas de velocidad" "$(grep -c -m1 medida "$S/medidas.txt")"

# ── Avisos: con el celular bloqueado no se ve quién ni qué ──
aviso() { adb shell "cmd notification post -t '$1' $2 '$3'" > /dev/null; }
adb shell cmd notification allow_listener $P/$P.Avisos; sleep 2; adb logcat -c; aviso Rosa uno 'ya voy'; es "desbloqueado: el aviso sale en las gafas" "$(espera LurvetaOS 'avisos: se muestra «Rosa»' 10)"; es "captura: aviso" "$(externa 7b-gafas-aviso)"; sleep 5
adb shell locksettings set-pin 1379 > /dev/null; adb shell input keyevent 223; sleep 2; adb shell input keyevent 224; sleep 2; adb logcat -c; aviso Banco dos 'tu codigo es 482913'
es "bloqueado: el aviso espera" "$(espera LurvetaOS 'avisos: bloqueado, espera' 10)"; es "y no se muestra quién es" "$([ "$(hay LurvetaOS 'avisos: se muestra')" = 0 ] && echo 1 || echo 0)"; foto 7c-bloqueado; sleep 1
cerrado() { adb shell dumpsys window | grep -cE 'mDreamingLockscreen=true|isKeyguardShowing=true|KeyguardShowing=true' | sed 's/^[1-9].*/1/'; }
# Con las gafas abiertas el foco está en ellas: sin «-d 0» la clave se escribiría en la otra pantalla
for k in 1 2 3; do adb shell input -d 0 keyevent 224; adb shell input -d 0 swipe 540 1900 540 500 250; sleep 2; adb shell input -d 0 text 1379; sleep 1; adb shell input -d 0 keyevent 66; sleep 4; [ "$(cerrado)" = 0 ] && break; foto 7d-clave-$k; done; echo "intentos para desbloquear: $k, cerrado=$(cerrado)"
[ "$(cerrado)" = 0 ] || { echo "la clave no entró: se quita el bloqueo"; adb shell locksettings clear --old 1379; sleep 2; adb shell wm dismiss-keyguard; sleep 4; echo "cerrado=$(cerrado)"; adb shell dumpsys window | grep -iE 'keyguard|lockscreen' | head -12; }
A="$(espera LurvetaOS 'avisos: se muestra «Banco»' 15)"; es "al desbloquear, ahí sí" "$A"; [ "$A" = 1 ] || adb logcat -d | grep -E 'avisos:|USER_PRESENT|Keyguard.*(done|gone|hidden)' | tail -20
adb shell locksettings clear --old 1379 > /dev/null; adb shell wm dismiss-keyguard; sleep 2

# ── 3. Desconectar las gafas no rompe nada ──
adb shell settings put global overlay_display_devices none; sleep 4; es "al desconectarlas la app sigue viva" "$(adb shell pidof $P | grep -c '[0-9]')"

# ── 4. Sin gafas: con la cámara de este celular, acostado como se sostiene ──
adb emu rotate > /dev/null; sleep 2
adb logcat -c; adb shell am start -S -n $P/.VisorActivity --es modo PLANA > /dev/null 2>&1; es "en la mano abre la cámara del celular" "$(espera LurvetaOS 'abro la cámara del celular' 20)"; es "y llega imagen" "$(espera LurvetaOS 'cámara [1-9][0-9]*/s' 25)"; foto 8-en-la-mano
adb logcat -c; adb shell am start -S -n $P/.VisorActivity --es modo VISOR > /dev/null 2>&1; es "dentro del visor da dos imágenes" "$(espera LurvetaOS 'VISOR .*una imagen por ojo' 20)"; sleep 8; foto 9-visor
for i in 1 2 3; do adb emu rotate > /dev/null; done; adb shell am start -S -n $P/.AjustarActivity > /dev/null 2>&1; sleep 3; adb root > /dev/null 2>&1; sleep 3; adb wait-for-device; adb shell am start -n $P/.AjustarActivity > /dev/null 2>&1; sleep 3; foto 10-ajustar

# ── 5. La que se instala (sin las puertas del banco de pruebas) ──
adb uninstall $P > /dev/null; adb install -g "$S/LurvetaOS-gafas-0.1.0.apk" | tail -1; adb shell am start -W -n $P/.InicioActivity > /dev/null 2>&1; sleep 4; es "la que se instala abre" "$(adb shell pidof $P | grep -c '[0-9]')"; es "y no trae las puertas de prueba" "$(adb shell dumpsys package $P | grep -c BancoReceiver | sed 's/^0$/x/; s/^[1-9].*/0/; s/x/1/')"; foto 17-la-que-se-instala

adb logcat -d > "$S/registro.txt"; adb logcat -d -b crash > "$S/caidas.txt"; es "ninguna caída" "$(grep -c "$P" "$S/caidas.txt" | sed 's/^0$/x/; s/^[1-9].*/0/; s/x/1/')"
grep -E 'LurvetaOS|BANCO|AndroidRuntime' "$S/registro.txt" | tail -300 > "$S/registro-corto.txt"; rm -f "$S/registro.txt"
B=$(grep -c '^✓' "$R"); M=$(grep -c '^✗' "$R"); echo "EMULADOR: $B bien · $M mal" | tee -a "$R"; [ "$M" = 0 ]
