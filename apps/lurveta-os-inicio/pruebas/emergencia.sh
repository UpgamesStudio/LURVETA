#!/usr/bin/env bash
# El número de emergencia del inicio sencillo, en un Android de verdad (emulador). No llama a nadie: mira qué queda marcado.
# Uso: emergencia.sh <apk> <salida>. Con SIN_SIM=1, un celular sin SIM ni antena.
set -u
APK="$1"; S="$2"; mkdir -p "$S"; R="$S/resumen-emergencia.txt"; : > "$R"; P=com.lurveta.muestra; . "$(dirname "$0")/android.sh"
adb install -r -g "$APK" | tail -1; adb root > /dev/null 2>&1; sleep 3; adb wait-for-device; adb shell settings put global hide_error_dialogs 1; adb shell am force-stop com.google.android.apps.nexuslauncher; adb shell input keyevent 3; sleep 4
# El país de la antena, como lo cambia la propia prueba de Android
pais() { adb shell am broadcast -a com.android.internal.telephony.action.COUNTRY_OVERRIDE --es country "$1" > /dev/null; sleep 6; }
abre() { adb shell am force-stop $P; adb shell am start -n $P/com.lurveta.os.SeguroActivity > /dev/null; sleep 3; }
sabe() { echo "   Android dice: SIM «$(adb shell getprop gsm.sim.state | tr -d '\r')» de «$(adb shell getprop gsm.sim.operator.iso-country | tr -d '\r')», antena de «$(adb shell getprop gsm.operator.iso-country | tr -d '\r')»"; adb shell dumpsys activity service TelephonyDebugService 2>/dev/null | grep -m4 -iE 'mCurrentCountryIso|mCountryIso|mCountryOverride|EmergencyNumberDb' | cut -c1-200; }
teclado() { toca '^Emergencia' 4; foto "$1"; frente; }
sabe
if [ -z "${SIN_SIM:-}" ]; then
  abre; es "con antena de Estados Unidos, 911: el número sale del país del celular simulado" "$(ve '^Emergencia: 911$')"; foto e1-estados-unidos
  pais co; sabe; abre; es "con antena de Colombia, 123" "$(ve '^Emergencia: 123$')"; foto e2-colombia; echo "   al frente: $(teclado e3-colombia-marcado)"; es "y queda marcado el 123, sin llamar" "$(ve '^1.?2.?3$')"
  adb shell cmd locale set-app-locales $P --locales en-US > /dev/null; adb shell cmd connectivity airplane-mode enable; sleep 5; sabe; abre; es "en modo avión no cambia de país por el idioma" "$([ "$(ve '^Emergencia: 911$')" = 0 ] && echo 1 || echo 0)"; foto e4-modo-avion; adb shell cmd connectivity airplane-mode disable
else
  abre; es "sin SIM ni antena no adivina un número" "$(ve '^Emergencia$')"; foto e5-sin-sim; F="$(teclado e6-teclado-de-emergencia)"; echo "   al frente: $F"; es "y abre el teclado de emergencia de Android" "$(echo "$F" | grep -ciE 'EmergencyDialer' | sed 's/^[1-9].*/1/')"
fi
es "no quedó ninguna llamada hecha" "$([ "$(adb shell dumpsys telecom | grep -cE 'state: (DIALING|ACTIVE|CONNECTING)')" = 0 ] && echo 1 || echo 0)"
B=$(grep -c '^✓' "$R"); M=$(grep -c '^✗' "$R"); echo "EMERGENCIA${SIN_SIM:+ SIN SIM}: $B bien · $M mal" | tee -a "$R"; [ "$M" = 0 ]
