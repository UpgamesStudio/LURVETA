# Tramo 149 (pruebas independientes): el commit con el número de emergencias en los avisos. Instala, actualiza y abre; sin cupo, sin sesión y sin red,
# lo que dice Nexa trae el número una sola vez; y lo que el micrófono alcance a oír de su propia voz no abre nada. Nada llama ni marca de verdad.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION"
P='paso:|fin ok|panel: dice|panel: eco|panel: escuchando|plan: |ia: |emergencia:|marcador con el'
version() { $ADB shell dumpsys package $QUIEN | grep -m1 versionName | tr -d ' \r'; }
abre() { $ADB logcat -c || true; $ADB shell am start -W -n $QUIEN/com.lurveta.nexa.MainActivity > /dev/null 2>&1; sleep 14; echo "abre, $1: proceso=$([ -n "$($ADB shell pidof $QUIEN | tr -d '\r')" ] && echo si || echo no) delante=$($ADB shell dumpsys window | grep -m1 -o 'mCurrentFocus.*' | grep -c "$QUIEN/") cierres=$($ADB logcat -d -b crash | grep -A3 'FATAL EXCEPTION' | grep -c "$QUIEN")"; foto "e149-abre-$2"; $ADB shell input keyevent 3; sleep 1; }
echo "=== INSTALA, ACTUALIZA Y ABRE ==="
ANT="$S/Nexa-anterior.apk"; [ "$QUIEN" = com.lurveta.nexa ] || ANT="$S/$CUAL"      # la pública no tiene una anterior repartida: entra dos veces
echo "instala la de antes: $($ADB install -r "$ANT" 2>&1 | tail -n 1 | tr -d '\r') $(version)"
$ADB root > /dev/null 2>&1; sleep 6; timeout 60 $ADB wait-for-device
gancho "--es api http://10.0.2.2:8787 --es token prueba-anterior --es usuario mamita" 3
echo "actualiza encima: $($ADB install -r "$S/$CUAL" 2>&1 | tail -n 1 | tr -d '\r') $(version)"
preparar; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_pais 'co;co;America/Bogota'" 1
abre 'la nueva' nueva
falla() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?falla=$1" > /dev/null; }
limpia() { gancho "--es oido 'cállate'" 2; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
llamada() { $ADB shell dumpsys telephony.registry | grep -m1 -o 'mCallState=[0-9]' | tr -d '\r'; }
red() { $ADB shell "svc wifi $1; svc data $1" > /dev/null 2>&1; sleep 5; }
# caso ID 'frase': lo que dice, y después se le devuelve su propia voz como la oiría el micrófono
caso() {
  limpia; echo "@@ $1 «$2»"; decir "nexa $2" 1; espera_n 'fin ok' 1 45; espera_n 'panel: dice' 1 10; sleep 2; foto "e149-$1"
  $ADB logcat -d -s ManosNexa | grep 'panel: dice «' | sed 's/.*panel: dice/dijo:/'; sleep 4
  gancho "--es oido_eco 'llama al 123'" 5; gancho "--es oido_eco 'llama al uno dos tres'" 6
  echo "tras su propia voz: $(llamada), preguntas por la línea: $($ADB logcat -d -s ManosNexa | grep -cE 'dice «.*(marcador|Pongo el 123)'), marcador: $($ADB logcat -d -s ManosNexa | grep -c 'marcador con el')"
  echo "@@ fin $1"; marca "DETALLE $1" "$P" 24; }
echo "=== SIN RESPUESTA, DICHO ==="
for f in uso dia minuto sesion; do falla $f; caso $f-pregunta 'qué es una galaxia espiral'; caso $f-tarea 'haz esa cosa de los ajustes rapidos'; done
falla no; red disable; caso sinred-pregunta 'qué es una galaxia espiral'; red enable
falla uso; limpia; decir 'nexa sube el volumen' 1; espera_n 'fin ok' 1 20; echo "sin cupo, lo del teléfono: $($ADB logcat -d -s ManosNexa | grep -c 'paso: \(Subí el volumen\|El volumen\)') y número $($ADB logcat -d -s ManosNexa | grep -c 'dice «.*Si es una emergencia')"
falla no; limpia
echo "=== LA QUE SE REPARTE ==="
A=Nexa-final.apk; [ "$QUIEN" = com.lurveta.nexa ] || A=Nexa-publica-final.apk; F="$RUNNER_TEMP/reparte.apk"
for i in $(seq 1 30); do curl -sfL -o "$F" "https://raw.githubusercontent.com/$GITHUB_REPOSITORY/capturas-nexa-pruebas-u5/8f17cc9e/$A" && break; rm -f "$F"; sleep 20; done
[ -f "$F" ] && echo "la que se reparte, sha256: $(sha256sum "$F" | cut -d' ' -f1)"
if [ -f "$F" ]; then echo "final encima: $($ADB install -r "$F" 2>&1 | tail -n 1 | tr -d '\r')"; $ADB uninstall $QUIEN > /dev/null 2>&1; echo "final sola: $($ADB install "$F" 2>&1 | tail -n 1 | tr -d '\r')"; abre 'la final' final; else echo "final: no hay archivo"; fi
echo "--- FIN DEL 149 ---"
