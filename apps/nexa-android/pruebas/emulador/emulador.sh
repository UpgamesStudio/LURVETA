#!/usr/bin/env bash
# Prueba de Nexa en un Android de verdad (el emulador de GitHub Actions), por tramos.
#   bash apps/nexa-android/pruebas/emulador/emulador.sh 04
# Cada tramo arranca un Android nuevo. Espera el APK en $SALIDA/Nexa-prueba.apk y deja ahí el registro y las capturas.
# Se corre desde la raíz del repositorio. Nunca falla por sí solo: el veredicto lo da resumen.sh.
T="${1:?falta el tramo, por ejemplo 04}"
DIR="$(cd "$(dirname "$0")" && pwd)"
S="${SALIDA:-$RUNNER_TEMP/salida}"; SDK="$ANDROID_HOME"; IMG="system-images;android-34;google_apis;x86_64"; ADB="$SDK/platform-tools/adb"
[ "$T" = "04" ] && SUFIJO="" || SUFIJO="-$T"
mkdir -p "$S"
[ -f "$S/Nexa-prueba.apk" ] || { echo "NO HAY APK QUE PROBAR" | tee "$S/emulador$SUFIJO.txt"; exit 0; }
{
  . "$DIR/arranque.sh"
  [ -f "$DIR/frases-comun.sh" ] && . "$DIR/frases-comun.sh"
  . "$DIR/tramo-$T.sh"
} 2>&1 | tee "$S/emulador$SUFIJO.txt" || true
if [ -s "$S/caidas$SUFIJO.txt" ]; then { echo "=== CAÍDAS DE NEXA EN ESTE TRAMO ==="; grep -A30 "com.lurveta.nexa" "$S/caidas$SUFIJO.txt" | head -150; } | tee -a "$S/emulador$SUFIJO.txt"; fi
