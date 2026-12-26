#!/usr/bin/env bash
# El número de emergencia del inicio sencillo, en un Android de verdad (emulador). No llama a nadie: mira qué queda marcado.
# Uso: emergencia.sh <apk> <salida>
set -u
APK="$1"; S="$2"; mkdir -p "$S"; R="$S/resumen-emergencia.txt"; : > "$R"; P=com.lurveta.muestra; . "$(dirname "$0")/android.sh"
adb install -r -g "$APK" | tail -1; adb root > /dev/null 2>&1; sleep 3; adb wait-for-device; adb shell settings put global hide_error_dialogs 1; adb shell am force-stop com.google.android.apps.nexuslauncher; adb shell input keyevent 3; sleep 4
# El país de la antena, como lo cambia la propia prueba de Android
pais() { adb shell am broadcast -a com.android.internal.telephony.action.COUNTRY_OVERRIDE --es country "$1" > /dev/null; sleep 6; }
abre() { adb shell am force-stop $P; adb shell am start -n $P/com.lurveta.os.SeguroActivity > /dev/null; sleep 3; }
sabe() { echo "   Android dice: SIM «$(adb shell getprop gsm.sim.state | tr -d '\r')» de «$(adb shell getprop gsm.sim.operator.iso-country | tr -d '\r')», antena de «$(adb shell getprop gsm.operator.iso-country | tr -d '\r')»"; adb shell dumpsys activity service TelephonyDebugService 2>/dev/null | grep -m4 -iE 'mCurrentCountryIso|mCountryIso|mCountryOverride|EmergencyNumberDb' | cut -c1-200; }
teclado() { toca '^Emergencia' 4; foto "$1"; frente; }
sabe
abre; es "con antena de Estados Unidos, 911: el número sale del país del celular simulado" "$(ve '^Emergencia: 911$')"; foto e1-estados-unidos
pais co; sabe; abre; es "con antena de Colombia, 123" "$(ve '^Emergencia: 123$')"; foto e2-colombia; echo "   al frente: $(teclado e3-colombia-marcado)"; es "y queda marcado el 123, sin llamar" "$(ve '^1.?2.?3$')"
sinnumero() { abre; es "$1 no adivina un número" "$(ve '^Emergencia$')"; foto "$2"; F="$(teclado "$2-teclado")"; echo "   al frente: $F"; es "$1 abre el teclado de emergencia de Android" "$(echo "$F" | grep -ciE 'EmergencyDialer' | sed 's/^[1-9].*/1/')"; }
adb shell cmd connectivity airplane-mode enable; sleep 6; sabe; sinnumero "en modo avión" e4-modo-avion; adb shell cmd connectivity airplane-mode disable; sleep 6
# Sin SIM: se le quita la energía a la tarjeta y se olvida el país de la antena. Si Android sigue viendo la SIM, esta parte no se da por probada
bash "$(dirname "$0")/sinsim/arma.sh" /tmp/sinsim.jar; adb push /tmp/sinsim.jar /data/local/tmp/ > /dev/null
adb shell CLASSPATH=/data/local/tmp/sinsim.jar app_process / SinSim 0; adb emu gsm voice unregistered; adb emu gsm data unregistered; adb shell am broadcast -a com.android.internal.telephony.action.COUNTRY_OVERRIDE --es country "''" > /dev/null; sleep 15; sabe
E="$(adb shell getprop gsm.sim.state | tr -d '\r')"; es "el celular simulado se quedó sin SIM" "$(case "$E" in ABSENT*|NOT_READY*|POWER*|CARD_IO*|UNKNOWN*) echo 1;; *) echo 0;; esac)"
sinnumero "sin SIM ni antena" e5-sin-sim
es "no quedó ninguna llamada hecha" "$([ "$(adb shell dumpsys telecom | grep -cE 'state: (DIALING|ACTIVE|CONNECTING)')" = 0 ] && echo 1 || echo 0)"
B=$(grep -c '^✓' "$R"); M=$(grep -c '^✗' "$R"); echo "EMERGENCIA: $B bien · $M mal" | tee -a "$R"; [ "$M" = 0 ]
