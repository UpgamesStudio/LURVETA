# Lo que comparten los tramos 34, 35 y 36 (0.7, láminas 18 a 20: páginas, modelos 3D y documentos). El servidor es simulado, pero lo que
# entrega (la página, el visor con su modelo, el Word, el Excel y el PowerPoint) salió del servidor de verdad: pruebas/creaciones/
P='paso:|fin ok|panel: dice|panel: página|conversación: cerrada|creaciones:|archivo:|privado:|prueba: creación|prueba: toca|prueba: no hay|WAFALSO'
crea() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?$1" > /dev/null; }
js() { gancho "--es creacion_js '$1'" "${2:-3}"; }
toca() { gancho "--es creacion_toca '$1'" "${2:-3}"; }
cuantas() { curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/creaciones | grep -o '"id"' | wc -l; }
encendido() { timeout 420 bash -c 'until [ "$("$0" shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = "1" ]; do sleep 3; done' "$ADB"; }
# Apaga el celular de verdad (no lo reinicia), hace algo mientras está apagado y lo vuelve a encender con lo que tenía guardado
apagado() {
  gancho "--es oido_prueba 2" 1; touch "$RUNNER_TEMP/apagando"; $ADB logcat -c || true; $ADB shell reboot -p > /dev/null 2>&1 || true
  for k in $(seq 1 30); do pgrep -f -- "-avd nexa" > /dev/null || break; sleep 2; done; pkill -f -- "-avd nexa" 2>/dev/null || true; sleep 2
  echo "celular apagado: $(pgrep -f -- '-avd nexa' > /dev/null && echo no || echo si)"; eval "$1"
  nohup "$SDK/emulator/emulator" -port 5554 -avd nexa -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -no-snapshot -no-metrics -camera-back none -accel on > "$RUNNER_TEMP/emulador.log" 2>&1 &
  sleep 12; timeout 200 $ADB wait-for-device || true; encendido || echo "NO VOLVIÓ A ENCENDER"; $ADB root > /dev/null 2>&1 || true; sleep 5; timeout 60 $ADB wait-for-device || true
  $ADB shell settings put global hide_error_dialogs 1 || true; $ADB shell input keyevent 82 || true; echo "celular encendido otra vez"
  # Recién encendido, Android tarda en devolverle la accesibilidad a Nexa: se espera, y se dice cuánto tardó y si algo se colgó
  for k in $(seq 1 60); do timeout 10 $ADB shell dumpsys accessibility 2>/dev/null | grep -A3 "Bound services" | grep -q lurveta && break; sleep 2; done; echo "Nexa volvió tras $((k*2)) s, proceso $($ADB shell pidof $QUIEN | tr -d '\r'); colgadas: $($ADB shell ls /data/anr 2>/dev/null | wc -l)"
  gancho "--es oido_prueba 2" 1
  # A veces Android la cierra otra vez recién encendido, y ella vuelve sola: se dice si pasó y por qué
  local antes ahora; antes=$($ADB shell pidof $QUIEN | tr -d '\r'); sleep 12; ahora=$($ADB shell pidof $QUIEN | tr -d '\r')
  [ "$antes" = "$ahora" ] || echo "Android la cerró y volvió ($antes, $ahora): $($ADB shell dumpsys activity exit-info $QUIEN | grep -m2 -oE 'reason=.*|description=.*' | tr '\n' ' ')"
}
