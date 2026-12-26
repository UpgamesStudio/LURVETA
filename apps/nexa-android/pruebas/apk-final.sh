#!/usr/bin/env bash
# Mira por dentro el APK que se reparte (la versión final, «release») y deja lo que encontró en apk-final.txt.
#   bash apps/nexa-android/pruebas/apk-final.sh <carpeta de salida> <carpeta con el APK final>
# No decide nada: las comprobaciones con ✓ o ✗ las hace el resumen del tramo 06 leyendo ese archivo.
S="${1:?falta la carpeta de salida}"; D="${2:?falta la carpeta del APK}"
BT="$ANDROID_HOME/build-tools/36.0.0"; F="$S/apk-final.txt"; T="$(mktemp -d)"
APK=""
for c in "$D/app-prueba-release.apk" "$D/app-prueba-release-unsigned.apk" "$D/app-publica-release.apk" "$D/app-publica-release-unsigned.apk" "$D/app-release.apk" "$D/app-release-unsigned.apk"; do [ -f "$c" ] && { APK="$c"; break; }; done
if [ -z "$APK" ]; then echo "final=no" > "$F"; cat "$F"; exit 0; fi
cp "$APK" "$S/Nexa-final.apk"
{
  echo "final=si"
  "$BT/aapt2" dump badging "$APK" > "$T/ficha.txt" 2> /dev/null || true
  grep -m1 "^package" "$T/ficha.txt" | sed -E "s/.*versionCode='([^']*)' versionName='([^']*)'.*/version=\2 (\1)/"
  # Depurable: con esa marca cualquiera con un cable entra a los datos de la app
  if grep -q "application-debuggable" "$T/ficha.txt"; then echo "depurable=si"; else echo "depurable=no"; fi
  # Las piezas de prueba (ganchos de adb y la mensajería de mentira) no pueden ir en lo que se reparte
  "$BT/aapt2" dump xmltree "$APK" --file AndroidManifest.xml > "$T/manifiesto.txt" 2> /dev/null || true
  if unzip -p "$APK" 'classes*.dex' 2> /dev/null | grep -a -q -e 'com/lurveta/nexa/PruebaOrden' -e 'com/lurveta/nexa/WhatsFalso' || grep -q -e 'PruebaOrden' -e 'WhatsFalso' "$T/manifiesto.txt"; then echo "piezas=si"; else echo "piezas=no"; fi
  # Lo que la cámara con la mano necesita entero para arrancar: encogido solo falla aquí, no en la versión de pruebas
  if unzip -p "$APK" 'classes*.dex' 2> /dev/null | grep -a -q 'Lcom/google/common/flogger/FluentLogger;' && unzip -l "$APK" | grep -q 'lib/arm64-v8a/libmediapipe_tasks_jni.so' && unzip -l "$APK" | grep -q 'assets/mano.task'; then echo "mano=si"; else echo "mano=no"; fi
  # Tráfico sin cifrar: ni permitido en el manifiesto ni con la configuración de red de las pruebas
  if grep -qi 'usesCleartextTraffic.*=\(true\|(0x12)0xffffffff\)' "$T/manifiesto.txt" || unzip -l "$APK" | grep -q 'red_prueba'; then echo "claro=si"; else echo "claro=no"; fi
  H="$("$BT/apksigner" verify --print-certs "$APK" 2> /dev/null | grep -m1 'certificate SHA-256 digest' | sed 's/.*: //')"
  echo "huella=${H:-sin firma}"
  echo "sha256=$(sha256sum "$APK" | cut -d' ' -f1)"
  echo "peso=$(stat -c %s "$APK")"
} > "$F"
cat "$F"
