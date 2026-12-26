#!/usr/bin/env bash
# El número de emergencia del inicio sencillo, en un Android de verdad (emulador). No llama a nadie: mira qué queda marcado.
# Uso: emergencia.sh <apk> <salida>
set -u
# Un celular sin la SIM puesta no se puede simular aquí (ni apagando el módem, ni quitándole energía a la tarjeta, ni con otra configuración). Lo más
# parecido es la radio apagada: Android dice que la SIM no está lista y no sabe el país de la antena. El inicio no mira la SIM, solo la antena.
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
sinnumero() { abre; es "$1 no adivina un número" "$(ve '^Emergencia$')"; foto "$2"; adb logcat -c; F="$(teclado "$2-teclado")"; echo "   al frente: $F"; echo "$F" | grep -q EmergencyDialer || adb logcat -d | grep -E 'ActivityTaskManager|EmergencyDialer|LurvetaOS|InputDispatcher' | tail -25 | cut -c1-260; es "$1 abre el teclado de emergencia de Android" "$(echo "$F" | grep -ciE 'EmergencyDialer' | sed 's/^[1-9].*/1/')"; }
adb shell cmd connectivity airplane-mode enable; for i in $(seq 1 30); do [ "$(adb shell getprop gsm.sim.state | tr -d '\r')" = NOT_READY ] && break; sleep 1; done; sleep 3; sabe
es "en modo avión, Android se queda sin SIM lista y sin país" "$([ "$(adb shell getprop gsm.sim.state | tr -d '\r')" = NOT_READY ] && [ -z "$(adb shell getprop gsm.operator.iso-country | tr -d '\r')" ] && echo 1 || echo 0)"
sinnumero "en modo avión" e4-modo-avion; sinnumero "en modo avión, la segunda vez," e5-modo-avion; adb shell cmd connectivity airplane-mode disable; sleep 6
es "no quedó ninguna llamada hecha" "$([ "$(adb shell dumpsys telecom | grep -cE 'state: (DIALING|ACTIVE|CONNECTING)')" = 0 ] && echo 1 || echo 0)"
B=$(grep -c '^✓' "$R"); M=$(grep -c '^✗' "$R"); echo "EMERGENCIA: $B bien · $M mal" | tee -a "$R"; [ "$M" = 0 ]
