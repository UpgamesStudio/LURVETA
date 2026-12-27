# Tramo 163 (pruebas independientes): al actualizar encima, sin cerrar la app antes, el acceso a la pantalla y los permisos siguen puestos. Las dos versiones, con los archivos exactos.
sh_() { timeout 25 $ADB shell "$@" 2>/dev/null | tr -d '\r'; }
va() { local q=$1 a=$2 b=$3
  echo "@ $q, la de antes: $(timeout 180 $ADB install "$a" 2>&1 | tail -n 1 | tr -d '\r')"; sh_ am start -W -n $q/com.lurveta.nexa.MainActivity > /dev/null; sleep 12
  for p in RECORD_AUDIO POST_NOTIFICATIONS READ_CONTACTS CALL_PHONE; do sh_ pm grant $q android.permission.$p > /dev/null; done
  sh_ settings put secure enabled_accessibility_services $q/com.lurveta.nexa.ManosNexa; sh_ settings put secure accessibility_enabled 1; sleep 25; echo "@ $q antes: acceso $(sh_ dumpsys accessibility | grep -c 'Service\[label=Nexa'), versión $(sh_ dumpsys package $q | grep -m1 versionCode | tr -s ' ')"
  echo "@ $q, encima: $(timeout 180 $ADB install -r "$b" 2>&1 | tail -n 1 | tr -d '\r')"; sleep 30
  echo "@ $q después, sin abrirla: acceso $(sh_ dumpsys accessibility | grep -c 'Service\[label=Nexa'), ajuste «$(sh_ settings get secure enabled_accessibility_services)», versión $(sh_ dumpsys package $q | grep -m1 versionCode | tr -s ' '), micrófono $(sh_ dumpsys package $q | grep -c 'RECORD_AUDIO: granted=true')"
  $ADB uninstall $q > /dev/null 2>&1; sleep 4; }
va com.lurveta.nexa.app "$RUNNER_TEMP/pa.apk" "$RUNNER_TEMP/pb.apk"; va com.lurveta.nexa "$RUNNER_TEMP/ma.apk" "$RUNNER_TEMP/mb.apk"
echo '@ fin 163'
