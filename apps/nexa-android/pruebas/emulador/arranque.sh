# Arranca el Android de prueba (emulador de GitHub) y deja listas las ayudas que usan los tramos.
# No se ejecuta solo: lo carga emulador.sh, que ya definió S (carpeta de salida), SDK, IMG y ADB.
ls -la /dev/kvm || true
export ANDROID_AVD_HOME="$HOME/.android/avd"; mkdir -p "$ANDROID_AVD_HOME"
# A veces la descarga falla (o la imagen del runner no trae el emulador): se reintenta y, si falla, se dice por qué
for k in 1 2 3; do
  yes | "$SDK/cmdline-tools/latest/bin/sdkmanager" --install "emulator" "platform-tools" "$IMG" > "$RUNNER_TEMP/sdkmanager.txt" 2>&1 || true
  [ -x "$SDK/emulator/emulator" ] && [ -d "$SDK/system-images" ] && break
  echo "sdkmanager, intento $k sin emulador o sin imagen:"; grep -v "^\[=*" "$RUNNER_TEMP/sdkmanager.txt" | tail -n 8; sleep 20
done
"$SDK/emulator/emulator" -accel-check || true
echo no | "$SDK/cmdline-tools/latest/bin/avdmanager" create avd --force -n nexa --abi google_apis/x86_64 --package "$IMG" --device pixel_6
"$SDK/emulator/emulator" -list-avds
ls "$ANDROID_AVD_HOME" "$HOME/.config/.android/avd" 2>/dev/null || true
nohup "$SDK/emulator/emulator" -port 5554 -avd nexa -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -no-snapshot -no-metrics -camera-back "$([ "$T" = 20 ] && echo virtualscene || echo none)" -accel on $(case "$T" in 76*|98*) echo "-timezone America/Bogota";; esac) > "$RUNNER_TEMP/emulador.log" 2>&1 &
sleep 45
echo "--- registro del emulador (45 s) ---"; tail -n 40 "$RUNNER_TEMP/emulador.log"
# Vigia: el emulador a veces se cae solo (fallo de segmento al pintar paginas web). Si pasa, se deja escrito y se
# sueltan las esperas de adb, para que la pasada termine en minutos y no agote el tiempo del paso
rm -f "$RUNNER_TEMP/apagando"
( while sleep 10; do
    pgrep -f -- "-avd nexa" > /dev/null && continue
    [ -f "$RUNNER_TEMP/apagando" ] && exit 0
    [ -f "$RUNNER_TEMP/vigia.txt" ] || { echo "EL ANDROID DE PRUEBA SE CAYO: $(date -u +%H:%M:%S)"; tail -n 6 "$RUNNER_TEMP/emulador.log"; } > "$RUNNER_TEMP/vigia.txt" 2>&1
    pkill -f "platform-tools/adb" || true
    [ -n "$PASADA" ] && { kill "$PASADA"; sleep 1; pkill -f "platform-tools/adb"; exit 0; }
  done ) > /dev/null 2>&1 &
# Las paginas web no se prueban aqui, solo que Nexa las pida: el navegador y el buscador se cierran enseguida
# Chrome sin su pantalla de bienvenida, como en un celular ya usado: así una página pedida se ve de verdad
sin_bienvenida() { $ADB shell "echo 'chrome --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line; am set-debug-app --persistent com.android.chrome; pm grant com.android.chrome android.permission.POST_NOTIFICATIONS; am force-stop com.android.chrome" > /dev/null 2>&1 || true; }
cerrarWeb() { $ADB shell "am force-stop com.android.chrome; am force-stop com.google.android.googlequicksearchbox; am force-stop org.chromium.webview_shell" > /dev/null 2>&1 || true; }
$ADB devices
timeout 120 $ADB wait-for-device || { echo "EL EMULADOR NO APARECIÓ"; tail -n 60 "$RUNNER_TEMP/emulador.log"; exit 0; }
timeout 420 bash -c 'until [ "$("$0" shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = "1" ]; do sleep 5; done' "$ADB" || { echo "NO TERMINÓ DE ARRANCAR"; tail -n 60 "$RUNNER_TEMP/emulador.log"; exit 0; }
echo "ARRANCÓ"
# 0.6.9: si Nexa se cae, su motivo queda escrito (el búfer de caídas de Android, solo de este Android de prueba)
# Al pasar a root, adb se reinicia y corta esta lectura: se vuelve a abrir siempre (con una línea repetida no pasa nada; con una perdida, no se ve la caída)
( timeout 7200 bash -c 'while :; do "$0" logcat -b crash -v time 2>/dev/null; sleep 1; done' "$ADB" > "$S/caidas${SUFIJO}.txt" 2>/dev/null & ) || true
$ADB shell input keyevent 82 || true
# Con la máquina cargada, el inicio de Android a veces se queda pensando y su aviso («Pixel Launcher isn't responding») tapa todo lo que
# venga después. No es de Nexa: se oculta. Si la que se cae o se cuelga es Nexa, sigue quedando en su archivo de caídas
$ADB shell settings put global hide_error_dialogs 1 || true

# --- Ayudas para los tramos nuevos (el tramo 04 trae sus propios pasos, tal como pasaron en la 0.4) ---
# Los tramos corren en la versión de prueba (la del dueño). El 32 repite el 22 en la pública: cambia QUIEN y CUAL antes de preparar
QUIEN=com.lurveta.nexa; CUAL=Nexa-prueba.apk
B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"
# Deja la app instalada, con la accesibilidad encendida, los permisos dados y apuntando al servidor simulado
preparar() {
  $ADB install -r "$S/$CUAL"
  $ADB logcat -c || true
  NEXA_APK="$S/$CUAL" node apps/nexa-android/pruebas/servidor-prueba.cjs > "$S/servidor-prueba${SUFIJO}.txt" 2>&1 &
  $ADB root || true
  sleep 6
  timeout 60 $ADB wait-for-device || true
  encender_manos
  for p in POST_NOTIFICATIONS READ_CONTACTS RECORD_AUDIO CALL_PHONE READ_PHONE_STATE ANSWER_PHONE_CALLS READ_CALL_LOG $PERMISOS; do $ADB shell pm grant $QUIEN android.permission.$p > /dev/null 2>&1 || true; done
  $ADB shell "$B --es api http://10.0.2.2:8787 --es token prueba --es usuario prueba"
  sleep 4
}
encender_manos() {
  # «Modificar ajustes del sistema» (brillo): a veces el primer intento no queda; se repite y se dice cómo quedó
  for k in 1 2 3; do $ADB shell appops set $QUIEN WRITE_SETTINGS allow > /dev/null 2>&1 || true; $ADB shell appops get $QUIEN WRITE_SETTINGS 2>/dev/null | grep -q allow && break; sleep 1; done
  echo "permiso del brillo: $($ADB shell appops get $QUIEN WRITE_SETTINGS 2>/dev/null | tr -d '\r' | head -1)"
  $ADB shell settings put secure enabled_accessibility_services $QUIEN/com.lurveta.nexa.ManosNexa
  $ADB shell settings put secure accessibility_enabled 1
  sleep 8
  $ADB shell dumpsys accessibility | grep -iE "Bound services|lurveta" | head -n 4 || true
}
# pedir 'orden' [segundos]: como si se escribiera.   decir 'nexa …' [segundos]: como si se oyera.
pedir() { timeout 20 $ADB shell "$B --es pedir '$1'" > /dev/null 2>&1 || true; sleep "${2:-4}"; }
decir() { timeout 20 $ADB shell "$B --es voz '$1'" > /dev/null 2>&1 || true; sleep "${2:-4}"; }
gancho() { timeout 20 $ADB shell "$B $1" > /dev/null 2>&1 || true; sleep "${2:-2}"; }
# en_bogota: la hora de allá, también después de reiniciar (sin esto el Android de prueba vuelve a UTC). Dice con cuál quedó
en_bogota() { local z; z=$($ADB shell getprop persist.sys.timezone | tr -d '\r'); [ "$z" = America/Bogota ] || { $ADB shell cmd alarm set-timezone America/Bogota > /dev/null 2>&1; $ADB shell setprop persist.sys.timezone America/Bogota; sleep 2; }; echo "hora del celular: $($ADB shell date '+%Y-%m-%d %H:%M:%S %Z' | tr -d '\r') (estaba en «$z»)"; }
# reinicio_real: el aparato entero, y espera a que encienda. Nadie abre la app: Nexa tiene que volver sola
reinicio_real() {
  touch "$RUNNER_TEMP/apagando"; $ADB shell reboot > /dev/null 2>&1 || true; sleep 25
  timeout 200 $ADB wait-for-device; timeout 300 bash -c 'until [ "$("$0" shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = "1" ]; do sleep 4; done' "$ADB"
  rm -f "$RUNNER_TEMP/apagando"; $ADB root > /dev/null 2>&1; sleep 6; timeout 60 $ADB wait-for-device; $ADB shell input keyevent 82; sleep 15; en_bogota
  echo "reinició: lleva $($ADB shell cat /proc/uptime | cut -d. -f1) s encendido, accesibilidad: $($ADB shell settings get secure enabled_accessibility_services | tr -d '\r')"
}
# apagado_hasta MMDDhhmmAAAA.ss: el celular vuelve a encender en esa fecha, como tras horas o meses apagado. El reloj de este Android de prueba
# vuelve al de la máquina en cada reinicio del aparato: por eso se apaga Android entero (todas las apps y sus alarmas), se cambia la fecha con él
# apagado y se enciende otra vez. El reinicio del aparato completo, sin cambiar de día, lo hace reinicia
espera_encendido() {
  timeout 300 bash -c 'until [ "$("$0" shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = "1" ]; do sleep 2; done' "$ADB"
  $ADB shell input keyevent 82
  local i; for i in $(seq 1 40); do gancho "--es oido_prueba 1" 1; $ADB logcat -d -s ManosNexa | grep -q 'llega por adb=true' && break; done
}
apagado_hasta() {
  gancho "--es oido_prueba 2" 1      # que arranque ya en modo de prueba: lo que diga apenas encienda también queda en el registro
  $ADB shell "stop; sleep 4; setprop sys.boot_completed 0; logcat -c; date $1 > /dev/null; start"; sleep 15; espera_encendido
  echo "encendió: $($ADB shell date '+%Y-%m-%d_%H:%M:%S' | tr -d '\r'), accesibilidad: $($ADB shell settings get secure enabled_accessibility_services | tr -d '\r')"
}
reinicia() {
  touch "$RUNNER_TEMP/apagando"; $ADB shell reboot > /dev/null 2>&1 || true; sleep 25; timeout 200 $ADB wait-for-device; espera_encendido
  rm -f "$RUNNER_TEMP/apagando"; $ADB root > /dev/null 2>&1; sleep 3; timeout 60 $ADB wait-for-device
}
# marca 'TITULO': vuelca lo que dijo e hizo Nexa desde la marca anterior y lo cierra con «--- TITULO ---». El resumen lee
# cada prueba entre el título anterior y el suyo: tramo 'ANTERIOR ---' 'TITULO ---'
# Además de lo pedido, siempre salen las señales de que el panel se quedó sin escuchar (para entender una espera que no llegó)
marca() { timeout 20 $ADB logcat -d -s ManosNexa | grep -E "${2:-paso:|fin ok|prueba:}|panel: se cierra con algo pendiente|red: no hubo respuesta|panel: no escucha|panel: escribiendo|conversación: no queda abierta" | tail -n "${3:-30}" || true; echo "--- $1 ---"; $ADB logcat -c || true; }
# Apaga la pantalla y se asegura: recién prendida, el Android de prueba a veces ignora el botón o se vuelve a prender
apagada_ya() { $ADB shell dumpsys power | grep -m1 -oE 'mWakefulness=[A-Za-z]+' | tr -d '\r'; }
apaga() { local i; for i in 1 2 3; do $ADB shell input keyevent 223; sleep 2; case "$(apagada_ya)" in *Asleep|*Dozing) return 0 ;; esac; done; echo "la pantalla no se apagó"; }
foto() { timeout 15 $ADB exec-out screencap -p > "$S/$1.png" || true; }
# oye_ya [segundos]: espera a que Nexa termine de hablar y abra el micrófono. Desde a772360 lo que llegue antes no se toma (en un
# celular tampoco lo oiría). Si no lo abre, lo dice: hizo una pregunta y no se quedó oyendo.
oye_ya() {
  local i
  for i in $(seq 1 "${1:-15}"); do
    timeout 10 $ADB logcat -d -s ManosNexa | awk '/panel: dice/{o=0} /panel: escuchando/{o=1} END{exit !o}' && return 0
    sleep 0.5
  done
  echo "NO ABRIÓ EL MICRÓFONO tras: $(timeout 10 $ADB logcat -d -s ManosNexa | grep -o 'panel: dice.*' | tail -1)"
  return 0
}
# espera_n 'patrón' N [segundos]: espera a que el registro de Nexa tenga N líneas con ese patrón (sin adivinar tiempos)
espera_n() {
  local i
  for i in $(seq 1 "${3:-30}"); do
    [ "$(timeout 10 $ADB logcat -d -s ManosNexa | grep -c "$1")" -ge "$2" ] && return 0
    sleep 1
  done
  echo "NO LLEGÓ A TIEMPO: $2 × «$1»"
  return 0
}
