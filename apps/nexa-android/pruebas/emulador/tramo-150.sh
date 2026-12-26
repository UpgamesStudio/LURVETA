# Tramo 150 (pruebas independientes, 0.7.1): los avisos hablados que dejan sin respuesta a mitad de una tarea traen el número una vez, y no es lo último que suena
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION"
P='paso:|fin ok|panel: dice|panel: eco|panel: escuchando|plan: |ia: |emergencia:|marcador con el'
preparar; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_pais 'co;co;America/Bogota'" 1
falla() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?falla=$1" > /dev/null; }
limpia() { gancho "--es oido 'cállate'" 2; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
llamada() { $ADB shell dumpsys telephony.registry | grep -m1 -o 'mCallState=[0-9]' | tr -d '\r'; }
caso() {
  limpia; echo "@@ $1 «$2»"; decir "nexa $2" 1; espera_n 'fin ok' 1 45; espera_n 'panel: dice' 1 10; sleep 2; foto "e150-$1"
  $ADB logcat -d -s ManosNexa | grep 'panel: dice «' | sed 's/.*panel: dice/dijo:/'; sleep 4
  for v in 'llama al 123' 'llama al uno dos tres' 'llama al 1 2 3' 'llamar al 123'; do gancho "--es oido_eco '$v'" 3; done
  echo "tras su propia voz: $(llamada), preguntas por la línea: $($ADB logcat -d -s ManosNexa | grep -cE 'dice «.*(marcador|Pongo el 123)'), marcador: $($ADB logcat -d -s ManosNexa | grep -c 'marcador con el')"
  echo "@@ fin $1"; marca "DETALLE $1" "$P" 24; }
echo "=== AVISOS A MITAD DE UNA TAREA ==="
for f in tope rapido caida sesionmanos uso sesion dia; do falla $f; caso $f-tarea 'haz esa cosa de los ajustes rapidos'; done
for f in uso sesion caida; do falla $f; caso $f-pregunta 'qué es una galaxia espiral'; done
falla no; limpia; echo "--- FIN DEL 150 ---"
