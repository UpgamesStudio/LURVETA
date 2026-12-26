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
pasada() {
  {
    PASADA=$BASHPID      # si el emulador se cae, el vigía corta esta pasada en vez de dejarla esperar
    . "$DIR/arranque.sh"
    [ -f "$DIR/frases-comun.sh" ] && . "$DIR/frases-comun.sh"
    . "$DIR/tramo-$T.sh"
  } 2>&1 | tee "$S/emulador$SUFIJO.txt" || true
}
rm -f "$RUNNER_TEMP/vigia.txt"; pasada
# El programa del emulador a veces se cae solo (falla de segmento suya, no de Nexa). Ese intento no dice nada de la app: se repite el tramo
# entero, una vez, en un Android nuevo y sin las fotos del primero. Queda escrito en el resumen; si se cae otra vez, sale en rojo
# (si en ese intento también se cayó Nexa, no se repite: se queda en rojo con su caída)
if [ -f "$RUNNER_TEMP/vigia.txt" ] && [ "$SECONDS" -lt 1000 ] && ! grep -q "com.lurveta.nexa" "$S/caidas$SUFIJO.txt" 2>/dev/null; then
  mv "$S/emulador$SUFIJO.txt" "$S/emulador$SUFIJO-intento1.txt"; { echo "PRIMER INTENTO, NO CUENTA. "; cat "$RUNNER_TEMP/vigia.txt"; echo "SE REPITIÓ EL TRAMO ENTERO"; } | tee "$S/repetido$SUFIJO.txt"
  pkill -f servidor-prueba.cjs; pkill -f "platform-tools/adb"; rm -f "$RUNNER_TEMP/vigia.txt" "$S"/*.png "$S/caidas$SUFIJO.txt"; sleep 5
  pasada
fi
if [ -s "$S/caidas$SUFIJO.txt" ]; then { echo "=== CAÍDAS DE NEXA EN ESTE TRAMO ==="; grep -A30 "com.lurveta.nexa" "$S/caidas$SUFIJO.txt" | head -150; } | tee -a "$S/emulador$SUFIJO.txt"; fi
