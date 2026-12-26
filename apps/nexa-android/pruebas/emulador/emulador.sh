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
  . "$DIR/tramo-$T.sh"
} 2>&1 | tee "$S/emulador$SUFIJO.txt" || true
if [ -s "$S/caidas$SUFIJO.txt" ]; then { echo "=== CAÍDAS DE NEXA EN ESTE TRAMO ==="; grep -A30 "com.lurveta.nexa" "$S/caidas$SUFIJO.txt" | head -150; } | tee -a "$S/emulador$SUFIJO.txt"; fi

# Ensayo: por qué se cerró Nexa, si se cerró, y el registro entero del tramo
{
  echo "=== CIERRES DE NEXA (los que cuenta Android) ==="
  timeout 30 "$ADB" shell dumpsys activity exit-info com.lurveta.nexa | grep -E "timestamp=|reason=|importance=|description=|trace=" | head -40
  echo "=== EVENTOS ==="
  timeout 30 "$ADB" logcat -b events -d -v time | grep -E "am_(kill|proc_died|anr|crash|low_memory|wtf|proc_start|schedule_service_restart)|killinfo" | grep -E "lurveta|low_memory|anr" | tail -40
  echo "=== HILO PRINCIPAL SI SE QUEDÓ PENSANDO ==="
  for f in $(timeout 20 "$ADB" shell 'ls -t /data/anr 2>/dev/null' | tr -d '\r' | head -4); do timeout 20 "$ADB" shell "cat /data/anr/$f" | grep -m1 -A70 'Cmd line: com.lurveta.nexa' | grep -A45 '"main"'; done
  echo "=== REGISTRO ENTERO ==="
  grep -vE "ActivityTaskManager: (Displayed|START)" "$S/todo$SUFIJO.txt" | cut -c1-330 | tail -4000
  echo "=== FIN DEL REGISTRO ==="
} 2>&1 | tee "$S/ensayo$SUFIJO.txt" || true
