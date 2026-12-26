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
  # Pruebas independientes: «16p» es el tramo 16 en la versión pública, con el plan encendido en el servidor de prueba
  case "$T" in
    # «70g» es lo mismo con la cuenta Gratis
    *[pg]) QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=avanzado; case "$T" in *g) NEXA_PLAN=gratis;; esac
        perl -pe 's#com\.lurveta\.nexa/\.#com.lurveta.nexa/com.lurveta.nexa.#g; s/com\.lurveta\.nexa(?![.\w])/com.lurveta.nexa.app/g; s#com\.lurveta\.nexa\.app/\.MainActivity#com.lurveta.nexa.app/com.lurveta.nexa.MainActivity#g' "$DIR/tramo-${T%[pg]}.sh" > "$RUNNER_TEMP/tramo-$T.sh"
        # Chrome sin su bienvenida, para ver la página que Nexa abre
        $ADB shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line; am set-debug-app --persistent com.android.chrome' || true
        . "$RUNNER_TEMP/tramo-$T.sh";;
    *) . "$DIR/tramo-$T.sh";;
  esac
} 2>&1 | tee "$S/emulador$SUFIJO.txt" || true
if [ -s "$S/caidas$SUFIJO.txt" ]; then { echo "=== CAÍDAS DE NEXA EN ESTE TRAMO ==="; grep -A30 "com.lurveta.nexa" "$S/caidas$SUFIJO.txt" | head -150; } | tee -a "$S/emulador$SUFIJO.txt"; fi
