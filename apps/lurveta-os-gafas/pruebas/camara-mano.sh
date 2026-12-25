#!/usr/bin/env bash
# La cámara con la mano en un Android de verdad (emulador): el detector con fotos de manos, las ventanas, el juego y el calor.
# El emulador no tiene manos delante ni tarjeta gráfica: su velocidad no dice nada de un celular. Uso: camara-mano.sh <apk> <carpeta con las fotos> <salida>
set -u
APK="$1"; FOTOS="$2"; S="$3"; mkdir -p "$S"; R="$S/resumen-camara-mano.txt"; : > "$R"; P=com.lurveta.os
. "$(dirname "$0")/android.sh"
adb install -r -g "$APK" | tail -1
for f in "$FOTOS"/*.jpg; do adb push "$f" /data/local/tmp/ > /dev/null; n=$(basename "$f"); adb shell "chmod 644 /data/local/tmp/$n; run-as $P sh -c 'mkdir -p files; cat /data/local/tmp/$n > files/$n'"; done; sleep 1; adb shell run-as $P touch files/marca
adb logcat -c; banco ojo --es fotos fist.jpg,pointing_up.jpg,thumb_up.jpg,victory.jpg,right_hands.jpg; espera BANCO 'ojo: (fin|falla)' 90 > /dev/null; adb logcat -d -s BANCO | grep 'ojo:' | tee "$S/ojo.txt"
v() { grep -oE "ojo: $1.jpg mano [0-9.]+" "$S/ojo.txt" | grep -oE '[0-9.]+$'; }
es "encuentra la mano en las cinco fotos" "$([ "$(grep -c ' mano [0-9]' "$S/ojo.txt")" = 5 ] && echo 1 || echo 0)"
es "distingue dedos juntos de separados" "$(awk -v a="$(v fist)" -v b="$(v pointing_up)" -v c="$(v victory)" 'BEGIN{print (a!="" && a<.3 && b>.45 && c>.45)?1:0}')"

abre() { adb logcat -c; adb shell am start -S -n $P/.CamaraManoActivity "$@" > /dev/null; }
abre; sleep 4; foto ra-1-entrada; es "antes de empezar la cámara está apagada" "$([ "$(hay LurvetaOS 'ra: ')" = 0 ] && echo 1 || echo 0)"; adb shell input keyevent 4; sleep 2
abre --ez empezar true; es "el detector arranca en la app" "$(espera LurvetaOS 'mano: lista' 40)"; sleep 12; foto ra-2-ventanas; es "y mira sin parar" "$(espera LurvetaOS 'ra: [1-9]' 15)"
dedos() { adb logcat -c; banco dedos --ef x "$1" --ef y "$2" --ef x2 "${3:-$1}" --ef y2 "${4:-$2}"; }
dedos .3 .15 .5 .7; es "agarra la ventana de la hora" "$(espera LurvetaOS 'mano: agarra hora' 8)"; es "y la suelta en otro sitio" "$(espera LurvetaOS 'mano: suelta hora' 8)"; sleep 1; foto ra-3-ventana-movida
dedos .85 .75; sleep 4; es "en el aire no toca nada" "$(hay LurvetaOS 'mano: toca nada' | sed 's/^[1-9].*/1/')"
dedos .2 .42; es "un pellizco abre el juego" "$(espera LurvetaOS 'juego: empieza' 8)"; sleep 3; foto ra-4-juego; sleep 1
adb logcat -c; adb shell cmd thermalservice override-status 2; es "caliente: baja el ritmo y avisa" "$(espera LurvetaOS 'calor 2' 15)"; foto ra-5-aviso-calor
adb shell cmd thermalservice override-status 3; es "de más: apaga la cámara sola" "$(espera LurvetaOS 'ra: apagada, Se calentó' 10)"; sleep 2; foto ra-6-apagada
es "y de verdad suelta la cámara" "$(adb shell dumpsys media.camera | grep -cE "Client Package Name: $P|$P.*ACTIVE" | sed 's/^0$/x/; s/^[1-9].*/0/; s/x/1/')"
adb shell cmd thermalservice reset; adb shell input keyevent 4; sleep 2
abre --ez empezar true; espera LurvetaOS 'mano: lista' 40 > /dev/null; sleep 5; adb logcat -c; adb shell input keyevent 3; es "al salir se apaga" "$(espera LurvetaOS 'ra: cerrada al salir' 8)"
abre --ez empezar true; espera LurvetaOS 'mano: lista' 40 > /dev/null; sleep 4; adb logcat -c; adb shell input keyevent 223; es "con la pantalla apagada también" "$(espera LurvetaOS 'ra: cerrada al salir' 8)"
adb shell dumpsys package $P | grep -iE 'android.permission' | sort -u > "$S/permisos-camara-mano.txt"; es "sin permiso de internet: la imagen no puede salir" "$(grep -c 'permission.INTERNET' "$S/permisos-camara-mano.txt" | sed 's/^0$/x/; s/^[1-9].*/0/; s/x/1/')"
es "no guardó ninguna imagen" "$([ "$(adb shell run-as $P find . -newer files/marca -type f 2>/dev/null | grep -ciE '\.(jpg|png|mp4|webp)')" = 0 ] && echo 1 || echo 0)"
adb logcat -d -b crash > "$S/caidas-camara-mano.txt"; es "ninguna caída" "$(grep -c "$P" "$S/caidas-camara-mano.txt" | sed 's/^0$/x/; s/^[1-9].*/0/; s/x/1/')"
B=$(grep -c '^✓' "$R"); M=$(grep -c '^✗' "$R"); echo "CÁMARA Y MANO: $B bien · $M mal" | tee -a "$R"; ls -l "$APK" | awk '{printf "peso del APK de prueba: %.1f MB\n",$5/1e6}' | tee -a "$R"; [ "$M" = 0 ]
