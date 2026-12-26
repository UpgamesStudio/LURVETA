#!/usr/bin/env bash
# «Cámara con la mano» en un Android de verdad (emulador): el detector con fotos y con un video de manos de verdad, las ventanas, el
# juego, la foto para Nexa, el calor y las salidas. El emulador no tiene una mano delante ni tarjeta gráfica: su velocidad no dice nada
# de un celular. Uso: mano.sh <apk> <carpeta con fotos y mano.mp4> <salida>
set -u
APK="$1"; FOTOS="$2"; S="$3"; mkdir -p "$S"; R="$S/resumen-mano.txt"; : > "$R"; P=com.lurveta.muestra; A=com.lurveta.os.CamaraManoActivity
. "$(dirname "$0")/../../lurveta-os-inicio/pruebas/android.sh"
no() { [ "$1" = 0 ] && echo 1 || echo 0; }
ojo() { adb shell am broadcast -n $P/com.lurveta.os.ManoReceiver "$@" > /dev/null; }
adb root > /dev/null 2>&1; sleep 3; adb wait-for-device; 
# El inicio del propio emulador a veces no responde al arrancar y su aviso tapa la pantalla. Se ocultan los avisos; si la que se traba es la nuestra, se mira al final
adb shell settings put global hide_error_dialogs 1; adb shell am force-stop com.google.android.apps.nexuslauncher; adb shell input keyevent 3; sleep 5
adb install -r -g "$APK" | tail -1
# El idioma, el día y la barra de la lámina
adb shell cmd locale set-app-locales $P --locales es-CO > /dev/null 2>&1; adb shell settings put global auto_time 0; adb shell setprop persist.sys.timezone America/Bogota; adb shell date 122515452026.10 > /dev/null; adb shell am broadcast -a android.intent.action.TIME_SET > /dev/null 2>&1
adb shell settings put global sysui_demo_allowed 1; demo() { adb shell am broadcast -a com.android.systemui.demo -e command "$@" > /dev/null; }; demo enter; demo clock -e hhmm 0345; demo battery -e level 82 -e plugged false; demo notifications -e visible false; demo network -e wifi hide; demo network -e mobile hide
for f in "$FOTOS"/*.jpg; do n=$(basename "$f"); adb push "$f" /data/local/tmp/ > /dev/null; adb shell "chmod 644 /data/local/tmp/$n; run-as $P sh -c 'mkdir -p files; cat /data/local/tmp/$n > files/$n'"; done
L="$(cd "$FOTOS"; ls *.jpg | tr '\n' ',' | sed 's/,$//')"; adb logcat -c; ojo --es que ojo --es fotos "$L"; espera BANCO 'ojo: (fin|falla)' 90 > /dev/null; adb logcat -d -s BANCO | grep 'ojo:' | tee "$S/ojo.txt"
v() { grep -oE "ojo: $1.jpg mano [0-9.]+" "$S/ojo.txt" | grep -oE '[0-9.]+$'; }
es "encuentra la mano en las cinco fotos de Google" "$([ "$(grep -E 'fist|pointing|thumb|victory|right' "$S/ojo.txt" | grep -c ' mano [0-9]')" = 5 ] && echo 1 || echo 0)"
es "distingue dedos juntos de separados" "$(awk -v a="$(v fist)" -v b="$(v pointing_up)" -v c="$(v victory)" 'BEGIN{print (a!="" && a<.3 && b>.45 && c>.45)?1:0}')"
[ -f "$FOTOS/pellizco.jpg" ] && es "reconoce el pulgar y el índice juntos en una foto de verdad: $(v pellizco)" "$(awk -v a="$(v pellizco)" 'BEGIN{print (a!="" && a<.3)?1:0}')"

abre() { adb logcat -c; adb shell am start -S -n $P/$A "$@" > /dev/null; }; adb shell am force-stop $P
adb shell am start -n $P/.NexaActivity > /dev/null; sleep 1; banco nexa; adb shell run-as $P touch files/marca
adb logcat -c; adb shell am start -n $P/$A > /dev/null; sleep 5; foto ra-1-entrada; es "antes de empezar la cámara está apagada" "$(no "$(hay LurvetaOS 'ra: ')")"; adb shell input tap 540 2020; es "Empezar prende la cámara" "$(espera LurvetaOS 'ra: .*cámara 1280' 40)"; es "y mira sin parar" "$(espera LurvetaOS 'ra: [1-9]' 25)"
orden hoy --esa que Turno --esa detalle Calendario --efa horas 18; sleep 1; foto ra-2-ventanas
quepasa() { { date; adb logcat -d | tail -1500; echo "── procesos"; adb shell dumpsys activity processes | grep -E "isFrozen|\*(APP|PERS)\*|curProcState|setAdj" | grep -A4 "$P"; echo "── servicios"; adb shell dumpsys activity services $P; } >> "$S/que-pasa-mano.txt" 2>&1; }
dedos() { adb logcat -c; ojo --es que dedos --ef x "$1" --ef y "$2" --ef x2 "${3:-$1}" --ef y2 "${4:-$2}"; }
dedos .3 .2 .5 .7; es "agarra la ventana de la hora" "$(espera LurvetaOS 'mano: agarra hora' 8)"; es "y la suelta en otro sitio" "$(espera LurvetaOS 'mano: suelta hora' 8)"; sleep 1; foto ra-3-ventana-movida
dedos .85 .75; sleep 4; es "en el aire no toca nada" "$(hay LurvetaOS 'mano: toca nada' | sed 's/^[1-9].*/1/')"
dedos .25 .45; V="$(espera BANCO 'a Nexa: mira' 12)"; es "elegir a Nexa le pide mirar" "$V"; [ "$V" = 1 ] || quepasa; es "y solo entonces toma una foto" "$(hay LurvetaOS 'ra: pide mirar [0-9]{4}' | sed 's/^[1-9].*/1/')"; orden decir --es texto 'Hay\ una\ mesa\ y\ una\ ventana.'; sleep 1; foto ra-4-nexa-contesta
sleep 25; dedos .25 .45; V="$(espera BANCO 'a Nexa: mira' 12)"; es "y también cuando lleva rato sin hacer nada" "$V"; [ "$V" = 1 ] || quepasa; orden decir --es texto 'Hay\ una\ mesa\ y\ una\ ventana.'; sleep 1
dedos .75 .375; es "un pellizco en Atrapa abre el juego" "$(espera LurvetaOS 'juego: empieza' 8)"; sleep 3; foto ra-5-juego; sleep 1
atrapa() { adb logcat -c; ojo --es que atrapa --ez dentro "$1"; }
atrapa false; espera LurvetaOS 'ra: dedos de prueba listos' 8 > /dev/null; es "agarrar un punto y soltarlo fuera del aro no suma" "$([ "$(hay LurvetaOS 'mano: agarra punto true')" -gt 0 ] && [ "$(hay LurvetaOS 'juego: van')" = 0 ] && echo 1 || echo 0)"
atrapa true; es "llevar un punto al aro suma uno" "$(espera LurvetaOS 'juego: van 1$' 8)"; atrapa true; es "y otro, dos" "$(espera LurvetaOS 'juego: van 2$' 8)"; es "la pantalla dice 2" "$(ve '^Juego. Vas 2$')"; foto ra-5-juego-van-dos; sleep 1
adb logcat -c; adb shell cmd thermalservice override-status 2; es "caliente: baja el ritmo y avisa" "$(espera LurvetaOS 'calor AVISA' 15)"; foto ra-6-aviso-calor
adb shell cmd thermalservice override-status 3; es "de más: apaga la cámara sola" "$(espera LurvetaOS 'ra: apagada, Se calentó' 10)"; sleep 2; foto ra-7-apagada
es "y de verdad suelta la cámara" "$(no "$(adb shell dumpsys media.camera | grep -cE "Client Package Name: $P|$P.*ACTIVE")")"; es "el calor no toca el inicio ni a Nexa" "$([ -n "$(adb shell pidof $P)" ] && echo 1 || echo 0)"
adb shell cmd thermalservice reset; adb shell input keyevent 4; sleep 2
# Cada renglón de «Apps» abre la suya, y no la de al lado. El sitio sale de donde está escrito su nombre
# Recién instaladas, algunas piden permiso de avisos al abrirse y esa ventana es de Android: con él dado, al frente queda la app
for p in $(adb shell pm list packages | tr -d '\r' | sed 's/package://' | grep -iE 'youtube|camera|photos'); do adb shell pm grant "$p" android.permission.POST_NOTIFICATIONS > /dev/null 2>&1; done
for a in "Cámara camera" "YouTube youtube" "Fotos photos"; do abre --ez empezar true; espera LurvetaOS 'ra: [1-9]' 40 > /dev/null; D="$(mira "^${a% *}\$")"; [ -n "$D" ] || echo "   no veo «${a% *}»"; set -- $D; Y="$(awk -v y="${2:-0}" 'BEGIN{print y/2400}')"; X="$(awk -v x="${1:-0}" 'BEGIN{print x/1080}')"; echo "   ${a% *} está en $X, $Y"
  adb logcat -c; ojo --es que dedos --ef x "$X" --ef y "$Y" --ef x2 "$X" --ef y2 "$Y"; es "el pellizco sobre «${a% *}» abre esa app" "$([ "$(espera LurvetaOS "mano: abre .*${a#* }" 8)" = 1 ] && esta "${a#* }" 10 || echo 0)"; sleep 2; foto "ra-10-abre-${a#* }"; done; adb shell input keyevent 3; sleep 2
abre --ez empezar true; espera LurvetaOS 'ra: [1-9]' 40 > /dev/null; sleep 22; adb shell input tap 540 2235; es "al salir dice cómo anduvo" "$(espera LurvetaOS 'ra: medidas .*Batería' 8)"; sleep 1; foto ra-8-medidas; adb logcat -d -s LurvetaOS | grep 'ra: medidas' | tail -1 | cut -c1-500
abre --ez empezar true; espera LurvetaOS 'ra: [1-9]' 40 > /dev/null; adb logcat -c; adb shell input keyevent 3; es "al ir al inicio se apaga" "$(espera LurvetaOS 'ra: cerrada al salir' 8)"
abre --ez empezar true; espera LurvetaOS 'ra: [1-9]' 40 > /dev/null; adb logcat -c; adb shell input keyevent 223; es "con la pantalla apagada también" "$(espera LurvetaOS 'ra: cerrada al salir' 8)"; adb shell input keyevent 224; adb shell wm dismiss-keyguard
if [ -f "$FOTOS/mano.mp4" ]; then
  adb push "$FOTOS/mano.mp4" /data/local/tmp/ > /dev/null; adb shell "chmod 644 /data/local/tmp/mano.mp4; run-as $P sh -c 'cat /data/local/tmp/mano.mp4 > files/mano.mp4'"
  # A veces el emulador deja el video quieto en su primera imagen: eso no prueba nada, y se abre de nuevo. Lo que se exige no cambia
  for k in 1 2 3; do abre --ez empezar true; espera LurvetaOS 'ra: [1-9]' 40 > /dev/null; for j in 1 2 3; do adb exec-out screencap -p | md5sum; sleep 1.3; done > "$S/quieto.txt"; [ "$(sort -u "$S/quieto.txt" | wc -l)" -gt 1 ] && break; echo "   el video se quedó quieto (intento $k)"; adb shell input keyevent 3; sleep 2; done
  es "con un video de manos de verdad, elige o agarra sola" "$(espera LurvetaOS 'mano: (toca|agarra)' 60)"; for k in 1 2 3 4 5 6 7 8; do foto ra-9-ventanas-$k; sleep .4; done; sleep 12; adb shell input tap 540 2235; espera LurvetaOS 'ra: medidas' 8 > /dev/null; adb logcat -d -s LurvetaOS | grep -E 'mano: (toca|agarra|suelta)' | cut -c60-120 | sort | uniq -c | head; adb logcat -d -s LurvetaOS | grep 'ra: medidas' | tail -1 | cut -c1-500; abre --ez empezar true --ez juego true; espera LurvetaOS 'juego: empieza' 40 > /dev/null; sleep 2; for k in 1 2 3 4 5 6 7 8; do foto ra-9-juego-$k; sleep .4; done; adb shell am force-stop $P; adb shell run-as $P rm files/mano.mp4
  # Sin permiso de mostrar las fotos, esas capturas no se guardan
  cp "$FOTOS/CREDITOS.txt" "$S/" 2>/dev/null || rm -f "$S"/ra-9-*
fi
adb shell am start -n $P/com.lurveta.os.InicioActivity > /dev/null; sleep 4; adb shell input swipe 250 300 250 300 900; sleep 1; es "«Tu inicio» la ofrece" "$(ve '^Cámara con la mano')"; foto ra-0-tu-inicio; toca '^Cámara con la mano' 3; es "y desde ahí se abre" "$(esta "$A")"
adb shell pm enable $P/com.lurveta.os.Casa > /dev/null; adb shell cmd role add-role-holder android.app.role.HOME $P; sleep 2; adb shell input keyevent 3; sleep 4; adb shell input swipe 250 300 250 300 900; sleep 1; es "con Lurveta OS de inicio, ofrece volver" "$(ve '^Volver a mi inicio de siempre')"; foto ra-0-ya-es-tu-inicio
es "no guardó ninguna imagen" "$(no "$(adb shell run-as $P find . -newer files/marca -type f 2>/dev/null | grep -v 'mano.mp4' | grep -ciE '\.(jpg|png|mp4|webp)')")"
adb logcat -d -b crash > "$S/caidas-mano.txt"; es "ninguna caída" "$(no "$(grep -c "$P" "$S/caidas-mano.txt")")"
adb shell dumpsys dropbox --print data_app_anr 2>/dev/null | grep -a "Process: $P" > "$S/trabada-mano.txt"; es "nunca se trabó" "$(no "$(grep -c . "$S/trabada-mano.txt")")"
B=$(grep -c '^✓' "$R"); M=$(grep -c '^✗' "$R"); echo "CÁMARA CON LA MANO: $B bien · $M mal" | tee -a "$R"; [ "$M" = 0 ]
