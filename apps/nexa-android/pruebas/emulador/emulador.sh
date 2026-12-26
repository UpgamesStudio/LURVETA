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
    # Pruebas independientes: «16p» es el tramo 16 en la versión pública, con el plan encendido en el servidor de prueba
    case "$T" in
      # «70g» es lo mismo con la cuenta Gratis
      *[pg]) QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=avanzado; case "$T" in *g) NEXA_PLAN=gratis;; esac
          perl -pe 's#com\.lurveta\.nexa/\.#com.lurveta.nexa/com.lurveta.nexa.#g; s/com\.lurveta\.nexa(?![.\w])/com.lurveta.nexa.app/g; s#com\.lurveta\.nexa\.app/\.MainActivity#com.lurveta.nexa.app/com.lurveta.nexa.MainActivity#g' "$DIR/tramo-${T%[pg]}.sh" > "$RUNNER_TEMP/tramo-$T.sh"
          # La pública, la primera vez que se abre, pregunta «¿Cuándo quieres que te oiga?» y no deja pasar sin escoger. En los tramos que miran
          # la app por dentro se escoge antes «Solo si toco la burbuja», como lo haría la persona (sin red, para que el sitio no saque la sesión de prueba)
          case "$T" in 16p|17p|40p|74g)
            eval "$(declare -f preparar | sed '1s/preparar/preparar_base/')"
            preparar() {
              preparar_base; $ADB shell "svc wifi disable; svc data disable" > /dev/null 2>&1; sleep 3
              $ADB shell am start -W -n $QUIEN/com.lurveta.nexa.MainActivity > /dev/null 2>&1; sleep 18; foto "$T-micro"; gancho "--es web 'toca:solo si toco'" 1; gancho "--es web toca:seguir" 5; foto "$T-tras-escoger"
              $ADB shell input keyevent 3; $ADB shell "svc wifi enable; svc data enable" > /dev/null 2>&1; sleep 5
              $ADB shell "$B --es api http://10.0.2.2:8787 --es token prueba --es usuario prueba" > /dev/null 2>&1; sleep 3; $ADB logcat -c || true
            };;
          esac
          # Chrome sin su bienvenida, para ver la página que Nexa abre
          $ADB shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line; am set-debug-app --persistent com.android.chrome' || true
          . "$RUNNER_TEMP/tramo-$T.sh";;
      *) . "$DIR/tramo-$T.sh";;
    esac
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
