#!/usr/bin/env bash
# Lurveta OS en un Android de verdad (emulador), con una pantalla externa simulada de 3840 × 1080 que hace de gafas en 3D.
# Uso: emulador.sh <apk> <carpeta de salida>. Cada comprobación sale con ✓ o ✗ en resumen.txt.
set -u
APK="$1"; S="$2"; mkdir -p "$S"; R="$S/resumen.txt"; : > "$R"; P=com.lurveta.os
SDK="$ANDROID_HOME"; IMG="system-images;android-34;google_apis;x86_64"; export PATH="$SDK/platform-tools:$SDK/emulator:$SDK/cmdline-tools/latest/bin:$PATH"
bien() { echo "✓ $1" | tee -a "$R"; }; mal() { echo "✗ $1" | tee -a "$R"; }; es() { if [ "$2" = "1" ]; then bien "$1"; else mal "$1"; fi; }
hay() { timeout 20 adb logcat -d -s "$1" 2>/dev/null | grep -cE "$2"; }
espera() { local i; for i in $(seq 1 "$3"); do [ "$(hay "$1" "$2")" -gt 0 ] && { echo 1; return; }; sleep 1; done; echo 0; }
banco() { local q="$1"; shift; timeout 20 adb shell am broadcast -n $P/.BancoReceiver -a $P.BANCO --es que "$q" "$@" > /dev/null; }
orden() { local op="$1"; shift; banco orden --es op "$op" "$@"; }
foto() { timeout 30 adb exec-out screencap -p ${2:+-d "$2"} > "$S/$1.png"; }

yes | sdkmanager "$IMG" platform-tools emulator > /dev/null 2>&1
echo no | avdmanager create avd -n gafas -k "$IMG" -d pixel_6 --force > /dev/null 2>&1
emulator -avd gafas -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -camera-back virtualscene -memory 4096 > "$S/emulador.txt" 2>&1 &
EMU=$!; trap 'adb emu kill > /dev/null 2>&1; kill $EMU 2>/dev/null' EXIT
timeout 300 adb wait-for-device; for i in $(seq 1 150); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break; sleep 2; done
adb shell input keyevent 82; adb shell svc power stayon true; adb logcat -G 8M; adb logcat -c
adb install -r -g "$APK" | tail -1; es "se instala" "$(adb shell pm list packages | grep -c "^package:$P\s*$")"

# ── 1. El inicio en el celular ──
adb shell am start -W -n $P/.InicioActivity > "$S/arranque.txt" 2>&1; sleep 4; foto 1-inicio; timeout 40 adb shell uiautomator dump /sdcard/v.xml > /dev/null 2>&1; adb shell cat /sdcard/v.xml > "$S/inicio.xml"
es "el inicio muestra «Abrir en las gafas»" "$(grep -c 'Abrir en las gafas' "$S/inicio.xml")"; es "y dice que conectes las gafas" "$(grep -c 'Conéctalas con su cable' "$S/inicio.xml")"
adb shell am start -n $P/.InicioActivity > /dev/null 2>&1; es "ser el inicio del celular viene apagado" "$(adb shell cmd package query-activities -a android.intent.action.MAIN -c android.intent.category.HOME | grep -c "$P" | sed 's/^0$/x/; s/^[1-9].*/0/; s/x/1/')"
N="$(adb shell dumpsys package $P | sed -n '/requested permissions/,/install permissions/p' | grep -E 'INTERNET|RECORD_AUDIO|EXTERNAL_STORAGE' | wc -l)"; es "no pide internet, micrófono ni archivos" "$([ "$N" = 0 ] && echo 1 || echo 0)"

# ── 2. Unas gafas simuladas: segunda pantalla de 3840 × 1080 ──
adb shell settings put global overlay_display_devices 3840x1080/320; sleep 5
D="$(adb shell dumpsys display | grep -oE 'mDisplayId=[0-9]+' | sort -u | grep -v '=0$' | head -1 | cut -d= -f2 | tr -d '\r')"; echo "pantalla externa: $D"; adb shell dumpsys SurfaceFlinger --display-id > "$S/pantallas.txt"; cat "$S/pantallas.txt"
FIS="$(adb shell dumpsys display | grep -oE 'uniqueId="?(overlay|local):[^",]*' | sort -u | tr '\n' ' ')"; echo "$FIS"
adb shell uiautomator dump /sdcard/v.xml > /dev/null 2>&1; es "el inicio nota que las gafas están conectadas en 3D" "$(adb shell cat /sdcard/v.xml | grep -c 'Conectadas, en 3D')"
gafas() { adb logcat -c; adb shell am start --display "$D" -n $P/.VisorActivity --es modo GAFAS --ez prueba true -f 0x18000000 > /dev/null 2>&1; }
externa() { banco captura --es nombre "$1"; sleep 3; adb shell run-as $P cat files/$1.png > "$S/$1.png" 2>/dev/null; [ "$(stat -c %s "$S/$1.png" 2>/dev/null || echo 0)" -gt 20000 ] && echo 1 || echo 0; }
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

# ── 3. Desconectar las gafas no rompe nada ──
adb shell settings put global overlay_display_devices none; sleep 4; es "al desconectarlas la app sigue viva" "$(adb shell pidof $P | grep -c '[0-9]')"

# ── 4. Sin gafas: con la cámara de este celular ──
adb logcat -c; adb shell am start -S -n $P/.VisorActivity --es modo PLANA > /dev/null 2>&1; es "en la mano abre la cámara del celular" "$(espera LurvetaOS 'abro la cámara del celular' 20)"; es "y llega imagen" "$(espera LurvetaOS 'cámara [1-9][0-9]*/s' 25)"; foto 8-en-la-mano
adb logcat -c; adb shell am start -S -n $P/.VisorActivity --es modo VISOR > /dev/null 2>&1; es "dentro del visor da dos imágenes" "$(espera LurvetaOS 'VISOR .*una imagen por ojo' 20)"; sleep 8; foto 9-visor
adb shell am start -S -n $P/.AjustarActivity > /dev/null 2>&1; sleep 3; adb root > /dev/null 2>&1; sleep 3; adb wait-for-device; adb shell am start -n $P/.AjustarActivity > /dev/null 2>&1; sleep 3; foto 10-ajustar

adb logcat -d > "$S/registro.txt"; adb logcat -d -b crash > "$S/caidas.txt"; es "ninguna caída" "$(grep -c "$P" "$S/caidas.txt" | sed 's/^0$/x/; s/^[1-9].*/0/; s/x/1/')"
grep -E 'LurvetaOS|BANCO|AndroidRuntime' "$S/registro.txt" | tail -300 > "$S/registro-corto.txt"; rm -f "$S/registro.txt"
B=$(grep -c '^✓' "$R"); M=$(grep -c '^✗' "$R"); echo "EMULADOR: $B bien · $M mal" | tee -a "$R"; [ "$M" = 0 ]
