#!/usr/bin/env bash
# Lurveta OS como inicio del celular, en un Android de verdad (emulador): que se vea, que se toque, que llame, y sobre todo que siempre
# haya salida. Uso: inicio-celular.sh <apk> <carpeta de salida>
set -u
APK="$1"; S="$2"; mkdir -p "$S"; R="$S/resumen-inicio.txt"; : > "$R"; P="${APP:-com.lurveta.muestra}"; A0=com.lurveta.os.InicioActivity; C=com.lurveta.os.Casa; YO="$P/($A0|$C)"; SEG="$P/com.lurveta.os.SeguroActivity"
. "$(dirname "$0")/android.sh"
no() { echo "$1" | sed 's/^0$/x/; s/^[1-9].*/0/; s/x/1/'; }
frente() { adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -oE '[A-Za-z0-9_.]+/[A-Za-z0-9_.$]+' | head -1; }
esta() { local i; for i in $(seq 1 "${2:-10}"); do frente | grep -qE "$1" && { echo 1; return; }; sleep 1; done; echo "   al frente: $(frente)" >&2; echo 0; }
# Lo que hay en pantalla, leído como lo lee TalkBack: «hay» dice si está; «donde», en qué punto
mira() { adb shell rm -f /sdcard/v.xml; adb shell uiautomator dump /sdcard/v.xml > /dev/null 2>&1; adb shell cat /sdcard/v.xml > "$S/v.xml" 2> /dev/null; python3 - "$S/v.xml" "$1" <<'PY'
import html,re,sys
for n in re.findall(r'<node [^>]*>', open(sys.argv[1], encoding='utf-8', errors='replace').read()):
    if any(t and re.search(sys.argv[2], html.unescape(t)) for t in re.findall(r' (?:text|content-desc)="([^"]*)"', n)):
        a,b,c,d = map(int, re.search(r'bounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"', n).groups()); print((a+c)//2, (b+d)//2); break
PY
}
ve() { local i; for i in 1 2 3 4 5; do [ -n "$(mira "$1")" ] && { echo 1; return; }; sleep 1; done; echo 0; }
toca() { local i b; for i in 1 2 3 4; do b="$(mira "$1")"; [ -n "$b" ] && { adb shell input tap $b; sleep "${2:-1}"; return; }; sleep 1; done; echo "   no encontré «$1»" >&2; { echo "── no encontré «$1»"; adb shell uiautomator dump /sdcard/v2.xml; adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp|mFocusedWindow"; adb shell dumpsys activity activities | grep -E "^ *\* (Hist|Task)|topResumed" | head -12; adb logcat -d | tail -60; } >> "$S/que-pasa.txt" 2>&1; return 1; }
# Las caídas del inicio no llegan a la lista de Android: se guardan del registro antes de borrarlo
limpia() { adb logcat -d -s LurvetaOS | grep -a 'inicio: se cayó' >> "$S/caidas-propias.txt"; adb logcat -c; }
casa() { adb shell input keyevent 3; sleep "${1:-2}"; }
abre() { adb shell am start -W -n $P/$A0 > "$S/abre.txt" 2>&1; sleep "${1:-2}"; }

for i in $(seq 1 30); do SIEMPRE="$(adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME | tail -1 | tr -d '\r')"; case "$SIEMPRE" in *FallbackHome*|*ResolverActivity*|'') sleep 2;; *) break;; esac; done; echo "el inicio de siempre: $SIEMPRE"; adb shell settings put global hide_error_dialogs 1
adb install -r -g "$APK" | tail -1; adb root > /dev/null 2>&1; sleep 3; adb wait-for-device; adb shell settings put global auto_time 0; adb shell setprop persist.sys.timezone America/Bogota; adb shell cmd locale set-app-locales $P --locales es-CO > /dev/null 2>&1; adb shell date 122515452026.10 > /dev/null; adb shell am broadcast -a android.intent.action.TIME_SET > /dev/null 2>&1
# La barra de Android con la hora de la lámina
adb shell settings put global sysui_demo_allowed 1; demo() { adb shell am broadcast -a com.android.systemui.demo -e command "$@" > /dev/null; }; demo enter; demo clock -e hhmm 0345; demo battery -e level 82 -e plugged false; demo notifications -e visible false; demo network -e wifi hide; demo network -e mobile hide

# ── 1. Se prueba sin ponerlo de inicio ──
limpia; abre 4; es "abre como cualquier app" "$(esta "$YO")"; grep TotalTime "$S/abre.txt"; es "encuentra las apps" "$(espera LurvetaOS 'inicio: [0-9]+ apps, [3-9] en el dial' 15)"; es "no es tu inicio hasta que tú digas" "$(casa; esta "${SIEMPRE%%/*}" 6)"
abre 3; es "todo tiene nombre para TalkBack" "$(ve 'Hablar con Nexa')"; foto i1-inicio; grep -oE 'content-desc="[^"]+"' "$S/v.xml" | head -20; adb shell input swipe 900 1100 900 1310 300; sleep 1; foto i2-dial-girado
sleep 4; adb shell dumpsys gfxinfo $P:inicio reset > /dev/null; sleep 12; F="$(adb shell dumpsys gfxinfo $P:inicio | grep -m1 'Total frames rendered' | grep -oE '[0-9]+')"; echo "cuadros en 12 s quieto: $F"; es "quieto no se redibuja sin parar" "$([ "${F:-99}" -le 24 ] && echo 1 || echo 0)"

# ── 2. Ponerlo de inicio desde la app ──
adb shell input swipe 250 300 250 300 900; sleep 1; es "mantener la hora abre «Tu inicio»" "$(ve 'Usar como mi inicio')"; foto i3-tu-inicio-prueba; toca 'Usar como mi inicio' 3; foto i4-pregunta-android; toca '^(Lurveta OS|Nexa de muestra)$' 1; toca '(?i)^set as default$|predeterminad' 3; [ "$(casa; esta "$YO" 4)" = 1 ] || { adb shell pm enable $P/$C > /dev/null; adb shell cmd role add-role-holder android.app.role.HOME $P; echo "   (lo puso la prueba, no la ventana de Android)"; }
casa; es "el botón de inicio trae Lurveta OS" "$(esta "$YO")"

# ── 3. Usarlo ──
adb shell input swipe 200 1900 200 1200 200; sleep 2; es "subir el dedo muestra todas las apps" "$(ve 'Todas tus apps')"; foto i5-todas; adb shell input swipe 500 1700 500 700 200; sleep 2; foto i6-todas-abajo
casa; es "inicio otra vez vuelve al dial" "$(ve 'reloj|Busca, o toca')"; toca 'Busca, o toca' 2; adb shell input text conf; sleep 2; foto i7-buscar; adb shell input keyevent 66; sleep 2; es "buscar y dar Enter abre la app" "$(esta 'com.android.settings')"
casa; toca '^Teléfono' 3; es "el teléfono abre para llamar" "$(esta 'dialer')"
adb emu gsm call 5551234 > /dev/null; sleep 5; es "una llamada que entra se ve encima" "$(adb shell dumpsys telecom | grep -cE 'state: RINGING|RINGING' | sed 's/^[1-9].*/1/')"; foto i8-llamada; adb emu gsm cancel 5551234 > /dev/null; casa
adb shell am start -a android.intent.action.SET_ALARM --ei android.intent.extra.alarm.HOUR 18 --ei android.intent.extra.alarm.MINUTES 0 --ez android.intent.extra.alarm.SKIP_UI true > /dev/null 2>&1; sleep 3; casa; es "dice la próxima alarma" "$(ve 'Siguiente: alarma, 6:00 p. m.')"; adb shell am start -a android.intent.action.SET_ALARM --ei android.intent.extra.alarm.HOUR 15 --ei android.intent.extra.alarm.MINUTES "$(( 10#$(adb shell date +%M | tr -d '\r') + 2 ))" --ez android.intent.extra.alarm.SKIP_UI true > /dev/null 2>&1; sleep 2; casa
A=0; for i in $(seq 1 45); do adb shell dumpsys notification --noredact 2> /dev/null | grep -qiE 'channel=(firing|Firing)|Firing' && { A=1; break; }; sleep 3; done; es "la alarma suena con Lurveta OS de inicio" "$A"; foto i9-alarma; adb shell am force-stop com.google.android.deskclock; casa

# ── 4. Avisos y mensajes: los trae Nexa ──
limpia; es "sin Nexa no ofrece «di nexa»" "$(ve 'Busca, o toca y habla')"; banco nexa; es "Nexa se conecta" "$(espera BANCO 'nexa: conectada' 8)"; es "y sabe que el inicio está al frente" "$(espera BANCO 'a Nexa: inicio true' 6)"; orden estado --ez si true; es "con Nexa oyendo, lo ofrece" "$(ve 'Di «nexa»')"
orden mensajes --esa app com.android.settings --eia n 2 --ez chats true --esa quien Rosa --esa texto '¿Vienes\ hoy?\ Hice\ sancocho.'; sleep 1; adb shell input tap 300 300; sleep 2; es "«Hoy» muestra los mensajes" "$(ve 'sancocho')"; foto i10-hoy; toca 'en voz alta' 1; es "y se los pide leer a Nexa" "$(espera BANCO 'a Nexa: leer .*sancocho' 6)"; casa

# ── 5. Nexa en el inicio ──
limpia; sleep 20; toca 'Hablar con Nexa' 1; es "el micrófono le avisa a Nexa, aunque lleve rato quieta" "$(espera BANCO 'a Nexa: toque' 6)"
orden oir; orden abrio; orden palabras --es texto 'Abre\ TikTok\ y\ súbele\ el\ volumen'; orden nivel --ef num 0.8; orden hacer --es texto 'Abro\ TikTok' --ef num 0.4; orden hacer --es texto 'Subo\ el\ volumen' --ef num 0.8; sleep 1; foto i11-te-oye
orden preguntar --es titulo 'Rosa\ te\ escribió' --es texto '¿Vienes\ hoy?\ Hice\ sancocho.' --esa opciones 'Responder,Ahora\ no'; sleep 1; foto i12-responde; es "lo que Nexa pregunta se ve en el inicio" "$(ve 'Rosa te escribió')"; toca '^Ahora no' 1; es "y la respuesta le llega" "$(espera BANCO 'a Nexa: elige .*Ahora no' 6)"
banco orden --es op hoy --esa que 'Llamar\ al\ taller,Turno,Sacar\ la\ basura' --esa detalle 'Recordatorio,Calendario,Todos\ los\ días' --efa horas 16.5,18,21; sleep 1; es "dice lo que sigue hoy" "$(ve 'Siguiente: llamar al taller, 4:30 p. m.')"; foto i13-inicio-con-turno; adb shell input tap 300 300; sleep 2; es "y «Hoy» muestra las tres cosas" "$(ve 'Te quedan tres cosas')"; foto i14-hoy-completo; casa
I="$(adb shell pidof $P:inicio | tr -d '\r')"; banco mata; sleep 3; es "si Nexa se cae, el inicio sigue" "$([ -n "$I" ] && [ "$(adb shell pidof $P:inicio | tr -d '\r')" = "$I" ] && [ "$(esta "$YO" 3)" = 1 ] && echo 1 || echo 0)"

# ── 6. Los otros dos modos ──
adb shell input swipe 250 300 250 300 900; sleep 1; foto i15-tu-inicio; toca '^Cómo se ve' 1; casa; foto i16-lista; adb shell run-as $P sh -c "'sed -i s/lista/grande/ shared_prefs/inicio.xml'"; adb shell am force-stop $P; casa 4; foto i17-grande; es "letra grande" "$(ve 'Hablar con Nexa')"; adb shell am force-stop $P; adb shell run-as $P sh -c "'sed -i s/grande/dial/ shared_prefs/inicio.xml'"

# ── 7. La salida ──
casa 4; adb shell input swipe 150 1500 150 1500 900; sleep 1; es "el dedo quieto en el fondo abre «Tu inicio»" "$(ve 'Volver a mi inicio')"; foto i17b-tu-inicio; toca 'Volver a mi inicio' 4; es "y el botón devuelve tu inicio" "$(esta "${SIEMPRE%%/*}")"; casa; es "y se queda así" "$(esta "${SIEMPRE%%/*}")"; foto i18-inicio-de-siempre
pone() { adb shell pm enable $P/$C > /dev/null; adb shell cmd role add-role-holder android.app.role.HOME $P; casa 3; }
pone; banco nexa; sleep 2; orden inicio --es texto volver; sleep 4; es "y Nexa, por voz" "$(esta "${SIEMPRE%%/*}")"
pone; banco nexa; sleep 2; adb shell am start -a android.settings.SETTINGS > /dev/null; sleep 3; orden inicio --es texto volver; sleep 2; es "también con otra app abierta" "$(casa; esta "${SIEMPRE%%/*}")"

# ── 8. Si se cae en cadena ──
pone; adb shell run-as $P mkdir -p files; adb shell run-as $P touch files/falla; adb shell am force-stop $P; limpia; for i in 1 2 3 4; do casa 3; done; es "si falla dos veces, abre el inicio sencillo" "$(esta "$SEG" 20)"; foto i19-sencillo; adb logcat -d -s LurvetaOS | grep -a 'se cayó' | grep -ac 'de prueba' | sed 's/^/   caídas antes de parar: /'
es "y el botón de inicio lo mantiene" "$(casa 3; esta "$SEG")"; toca '^Llamar' 3; es "desde ahí se puede llamar" "$(esta 'dialer')"; casa 3; toca '^Emergencia' 3; foto i20-emergencia; es "la emergencia deja marcado el número del país" "$(ve '1.?2.?3|9.?1.?1|1.?1.?2')"; casa 3; toca '^Todas tus apps' 2; foto i21-sencillo-apps; es "y abrir las apps" "$(ve 'Settings|Ajustes|Configuración')"; casa 3
adb shell run-as $P rm files/falla; toca '^Intentar otra vez' 4; es "«intentar otra vez» vuelve a Lurveta OS" "$(esta "$YO")"; casa 10
adb shell run-as $P touch files/falla; adb shell am force-stop $P; for i in 1 2 3 4; do casa 3; done; esta "$SEG" 20 > /dev/null; toca 'Volver a mi inicio' 4; es "y desde el sencillo se vuelve al de siempre" "$(esta "${SIEMPRE%%/*}")"; adb shell run-as $P rm files/falla

# ── 9. Bloqueado y recién prendido ──
adb shell run-as $P rm -f shared_prefs/arranque.xml; pone; adb shell locksettings set-pin 1379 > /dev/null; adb shell input keyevent 223; sleep 2; adb shell input keyevent 224; sleep 2; adb shell input swipe 540 1900 540 500 250; sleep 2; foto i22-bloqueado; es "bloqueado, Android deja la emergencia" "$(ve '(?i)emergency|emergencia')"; adb shell locksettings clear --old 1379 > /dev/null
limpia; adb reboot; sleep 15; adb wait-for-device; for i in $(seq 1 60); do [ "$(adb shell getprop sys.boot_completed 2> /dev/null | tr -d '\r')" = 1 ] && break; sleep 3; done; sleep 12; adb shell wm dismiss-keyguard; sleep 3; es "al reiniciar el celular, arranca en Lurveta OS" "$(esta "$YO" 40)"; foto i23-tras-reiniciar
adb shell dumpsys meminfo $P | grep -E 'TOTAL PSS|TOTAL:' | head -1
adb uninstall $P > /dev/null; sleep 3; casa 3; es "al desinstalarlo vuelve el de siempre" "$(esta "${SIEMPRE%%/*}" 15)"

limpia; adb logcat -d -b crash > "$S/caidas-inicio.txt"; es "ninguna caída que no fuera la prueba" "$(no "$(cat <(grep -A3 "Process: $P" "$S/caidas-inicio.txt" | grep -E 'Exception|Error') "$S/caidas-propias.txt" | grep -vc 'caída de prueba')")"
B=$(grep -c '^✓' "$R"); M=$(grep -c '^✗' "$R"); echo "INICIO DEL CELULAR: $B bien · $M mal" | tee -a "$R"; [ "$M" = 0 ]
