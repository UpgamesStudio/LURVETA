#!/usr/bin/env bash
# Las dos apps juntas en un Android de verdad: Nexa oye y hace, y se ve en unas gafas simuladas. Micrófono y servidor de
# mentira (los de las pruebas de Nexa). Uso: con-nexa.sh <apk lurveta os> <apk nexa, misma firma> <apk nexa, otra firma> <carpeta del repo con Nexa> <salida>
set -u
APK="$1"; NEXA="$2"; AJENA="$3"; RN="$4"; S="$5"; mkdir -p "$S"; R="$S/resumen-con-nexa.txt"; : > "$R"; P=com.lurveta.os
. "$(dirname "$0")/android.sh"
adb install -r -g "$APK" | tail -1; adb install -r -g "$AJENA" | tail -1
NEXA_APK="$NEXA" node "$RN/apps/nexa-android/pruebas/servidor-prueba.cjs" > "$S/servidor.txt" 2>&1 & SRV=$!; trap 'kill $SRV 2>/dev/null; adb emu kill > /dev/null 2>&1; kill $EMU 2>/dev/null' EXIT
adb root > /dev/null; sleep 5; adb wait-for-device
N="am broadcast -n com.lurveta.nexa/.PruebaOrden"; nexa() { adb shell "$N $1" > /dev/null 2>&1; }; decir() { adb logcat -c; nexa "--es voz '$1'"; }
manos() { adb shell settings put secure enabled_accessibility_services com.lurveta.nexa/com.lurveta.nexa.ManosNexa; adb shell settings put secure accessibility_enabled 1; sleep 8; }

# ── Una app que se llama igual que Nexa pero con otra firma ──
manos; es "con otra firma, Nexa no se enlaza" "$(espera ManosNexa 'no tiene la misma firma' 20)"
nexa "--es gafas_sin_firma 1"; es "y si insiste, las gafas no la dejan entrar" "$(espera LurvetaOS 'puente: no dejo entrar' 15)"; es "ni queda conectada" "$([ "$(hay LurvetaOS 'puente: Nexa conectada')" = 0 ] && echo 1 || echo 0)"
adb uninstall com.lurveta.nexa | tail -1; adb install -r -g "$NEXA" | tail -1; sleep 8
# Al desinstalar la otra, Android quita el permiso de accesibilidad un rato después y puede borrar el que se acaba de dar: se da de nuevo si hace falta
for k in 1 2 3; do adb shell settings delete secure enabled_accessibility_services > /dev/null; sleep 3; adb logcat -c; manos; E="$(espera ManosNexa 'gafas: conectada' 15)"; [ "$E" = 1 ] && break; done; echo "permisos de Nexa dados en el intento $k"
es "Nexa se enlaza sola con Lurveta OS" "$E"; [ "$E" = 1 ] || { adb shell settings get secure enabled_accessibility_services; adb shell dumpsys accessibility | grep -iA4 'bound services\|crashed\|enabled services' | head -20; adb logcat -d | grep -iE 'ManosNexa|AccessibilityManagerService' | tail -30; }
nexa "--es api http://10.0.2.2:8787 --es token prueba --es usuario prueba"; sleep 2; nexa "--es oido_prueba 1"
curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?foto=si" > /dev/null     # el servidor de mentira ya sabe mirar fotos

adb logcat -c; nexa "--es voz 'nexa acércalo'"; sleep 4; es "con las gafas cerradas no hay órdenes de gafas" "$([ "$(hay ManosNexa 'paso: gafas|gafas ok')" = 0 ] && echo 1 || echo 0)"
espera ManosNexa 'conversación: cerrada|fin ok' 45 > /dev/null; sleep 3     # que acabe lo que haya entendido antes de abrir las gafas
pantalla_externa; gafas; es "abren las gafas" "$(espera LurvetaOS 'GAFAS 3840x1080, una imagen por ojo' 25)"; es "y Nexa lo sabe" "$(espera ManosNexa 'gafas: abiertas' 10)"; sleep 5
adb logcat -c; adb shell input -d "$D" keyevent 4; es "«atrás» no cierra las gafas" "$(espera LurvetaOS 'gafas: atrás no las cierra' 8)"; sleep 2; es "y siguen abiertas" "$([ "$(hay ManosNexa 'gafas: cerradas')" = 0 ] && adb shell dumpsys activity activities | grep -c -m1 'VisorActivity' || echo 0)"

decir 'nexa me puse las tapas'; sleep 5; es "«me puse las tapas»: ve por la cámara" "$(adb logcat -d -s ManosNexa | grep -c -m1 'Ahora ves por la cámara')"; adb logcat -d -s ManosNexa | tail -15 > "$S/nexa-tapas.txt"
decir 'nexa acércalo al doble'; es "«acércalo al doble»: acerca" "$(espera ManosNexa 'Ahora a 2 veces' 10)"; es "captura: Nexa contesta en las gafas" "$(externa 11-nexa-acercar)"; sleep 3
decir 'nexa vista normal'; sleep 5
decir 'nexa qué tengo al frente'; es "«¿qué tengo al frente?» usa la cámara de las gafas" "$(espera ManosNexa 'cámara: foto enviada, respuesta 200' 25)"; es "y contesta" "$(espera ManosNexa 'dice «Tienes al frente' 10)"; es "sin abrir la cámara del celular" "$(adb logcat -d -s ActivityTaskManager | grep -c 'CamaraNexa' | sed 's/^0$/x/; s/^[1-9].*/0/; s/x/1/')"; adb logcat -d -s ManosNexa | tail -30 > "$S/nexa-frente.txt"; es "captura: la respuesta en las gafas" "$(externa 12-nexa-al-frente)"; sleep 5
decir 'nexa qué puedo decirte'; sleep 3; es "captura: ayuda" "$(externa 13-nexa-ayuda)"; sleep 6
adb logcat -c; adb shell input -d "$D" tap 960 540; es "un toque en las gafas la pone a oír" "$(espera ManosNexa 'gafas: tocó el mando' 6)"; sleep 2; es "captura: oyendo" "$(externa 14-nexa-oyendo)"

# ── Un banco abierto en el celular con las gafas puestas y con el foco en ellas (para la prueba, Ajustes cuenta como banco) ──
adb logcat -c; nexa "--es vetada_prueba com.android.settings"; adb shell am start --display 0 -a android.settings.SETTINGS > /dev/null 2>&1; sleep 4; es "banco abierto en el celular: Nexa se esconde" "$(espera ManosNexa 'candado: burbuja escondida' 8)"
adb shell am start --display "$D" -n $P/.VisorActivity --es modo GAFAS --ez prueba true -f 0x18000000 > /dev/null 2>&1; sleep 5; adb shell input -d "$D" tap 960 540; sleep 3
es "con el foco en las gafas sigue escondida" "$([ "$(hay ManosNexa 'candado: burbuja de vuelta')" = 0 ] && echo 1 || echo 0)"
adb logcat -c; nexa "--es vetada_prueba com.android.settings"; es "y sabe que el banco está delante" "$(espera ManosNexa 'vetada de mentira=com.android.settings delante=true' 6)"
decir 'nexa lee lo que dice mi pantalla'; es "no lo lee" "$(espera ManosNexa 'no me meto' 12)"; es "captura: las gafas con un banco abierto en el celular" "$(externa 15-banco-en-el-celular)"
nexa "--es vetada_prueba ''"; adb shell input keyevent 3; sleep 3

# ── Nexa como dueña del aparato: Lurveta OS es el inicio y ella hace órdenes de verdad. Lo que se revisa es el Android, no lo que ella dice ──
adb shell settings put global overlay_display_devices none; sleep 3; adb shell pm enable $P/$P.Casa > /dev/null; adb shell cmd package set-home-activity $P/$P.Casa > /dev/null 2>&1; adb shell pm grant com.lurveta.nexa android.permission.POST_NOTIFICATIONS 2>/dev/null; adb shell appops set com.lurveta.nexa WRITE_SETTINGS allow
frente() { adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity'; }
llega() { local i; for i in $(seq 1 "$2"); do frente | grep -qE "$1" && { echo 1; return; }; sleep 1; done; frente >&2; echo 0; }
adb shell input keyevent 3; es "el botón de inicio lleva a Lurveta OS" "$(llega 'com.lurveta.os' 8)"; sleep 3; foto 20-inicio-lurveta-os
decir 'nexa abre ajustes'; es "«abre ajustes»: los abre" "$(llega 'com.android.settings' 12)"; sleep 4; foto 21-abre-ajustes
decir 'nexa toca battery'; es "«toca battery»: entra" "$(llega "SubSettings|PowerUsage|Battery" 12)"; sleep 3; foto 22-toca-bateria
decir 'nexa ve al inicio'; es "«ve al inicio»: vuelve a Lurveta OS" "$(llega 'com.lurveta.os' 12)"; sleep 4
decir 'nexa pon una alarma a las seis y media de la mañana'; sleep 10; adb shell dumpsys alarm | grep -iA3 'next alarm clock' > "$S/alarma.txt"; es "«pon una alarma a las seis y media»: queda en el reloj" "$(grep -c -m1 '06:30' "$S/alarma.txt")"; foto 23-alarma; adb shell input keyevent 3
B0=$(adb shell settings get system screen_brightness | tr -d '\r'); decir 'nexa baja el brillo'; sleep 7; B1=$(adb shell settings get system screen_brightness | tr -d '\r'); echo "brillo: $B0 → $B1"; es "«baja el brillo»: baja" "$([ "$B1" -lt "$B0" ] && echo 1 || echo 0)"; sleep 3
decir 'nexa recuérdame en 20 segundos que saque la ropa'; sleep 32; es "«recuérdame en 20 segundos…»: avisa" "$(adb shell dumpsys notification --noredact | grep -c -m1 -iE 'sacar la ropa|saque la ropa')"; foto 24-recordatorio; sleep 6
decir 'nexa abre nequi'; sleep 7; es "«abre nequi»: no, los bancos siguen cerrados" "$(adb logcat -d -s ManosNexa | grep -c -m1 -i 'banco')"; adb logcat -d -s ManosNexa | tail -12 > "$S/nexa-banco.txt"
{ echo "Memoria del Android con las dos apps:"; adb shell cat /proc/meminfo | head -3; adb shell dumpsys meminfo | grep -E 'com.lurveta|Used RAM'; echo "Procesador en reposo:"; adb shell top -b -n 1 -d 5 | sed -n 1,4p; } > "$S/recursos.txt" 2>&1; cat "$S/recursos.txt"
adb logcat -c; adb shell am force-stop $P; es "si Lurveta OS se cierra, Nexa lo nota y sigue" "$(espera ManosNexa 'gafas: se fueron' 10)"; es "Nexa sigue viva" "$(adb shell pidof com.lurveta.nexa | grep -c '[0-9]')"
adb logcat -d -b crash > "$S/caidas-con-nexa.txt"; es "ninguna caída" "$(grep -cE 'com.lurveta' "$S/caidas-con-nexa.txt" | sed 's/^0$/x/; s/^[1-9].*/0/; s/x/1/')"
B=$(grep -c '^✓' "$R"); M=$(grep -c '^✗' "$R"); echo "CON NEXA: $B bien · $M mal" | tee -a "$R"; [ "$M" = 0 ]
