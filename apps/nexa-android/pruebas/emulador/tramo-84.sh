# Tramo 84 (pruebas independientes, fila 9): lo contrario del freno. Una orden buena no se cancela sola: ni por el «no» que va dentro del
# mensaje, ni por el eco de la propia voz de Nexa, ni por un ruido; y una llamada ya contestada no se corta porque la persona diga «no».
# Todo dentro del Android de prueba: contactos inventados, mensajería de mentira y llamadas del emulador que no van a ningún lado.
listo9
V84='paso:|fin ok|panel: dice|panel: lo dijo encima|panel: callada|panel: eco|callada:|llamar:|mensajes:|prueba: WAFALSO'
llamando() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | grep -q '=[12]' && echo si || echo no; }
calma() { gancho "--es oido 'no'" 1; gancho "--es voz 'nexa callate'" 1; $ADB emu gsm cancel 3005550103 > /dev/null 2>&1; $ADB shell input keyevent 6 > /dev/null 2>&1; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
cierra84() { $ADB logcat -d -s ManosNexa | grep -E "$V84" | sed -E 's/^.*ManosNexa: /  /' | cut -c1-260 | head -24; }
llego() { echo "llegó a la app de mensajes: $($ADB logcat -d | grep -c 'WAFALSO ENVIADO') · $($ADB logcat -d | grep -m1 -oE 'WAFALSO ENVIADO.*' | cut -c1-140)"; }
# msj id 'orden' oído eco|si  → si «oído» va vacío, no se dice nada
msj() {
  calma; echo "@@ $1 «$2» y en la cuenta: «$3» ($4)"
  timeout 20 $ADB shell "$B --es voz 'nexa $2'" > /dev/null 2>&1; espera_n 'panel: escuchando (una respuesta)' 1 35
  [ -n "$3" ] && { [ "$4" = eco ] && gancho "--es oido_eco '$3'" 1 || gancho "--es oido '$3'" 1; }
  sleep 14; cierra84; llego; echo "@@ fin $1"
}
echo "=== EL NO VA DENTRO ==="
msj n01 'dile a Nati que no voy' '' -
msj n02 'dígale a Nati que no me espere' '' -
msj n03 'escríbele a Nati que ya no hace falta' '' -
msj n04 'dile a Nati que cancele la cita' '' -
msj n05 'dígale a Nati que espere un momento' '' -
echo "=== ECO DE SU PROPIA VOZ ==="
msj e01 'dile a Nati que no voy' 'di espera para detenerlo' eco
msj e02 'dígale a Nati que no me espere' 'no me esperes' eco
msj e03 'dile a Nati que ya voy' 'lo envío en 3 segundos di espera para detenerlo' eco
echo "=== DICE QUE SÍ, CON UN NO ==="
msj s01 'dile a Nati que ya voy' 'sí, no hay problema' si
msj s02 'dile a Nati que ya voy' 'dale, no importa' si
msj s03 'dile a Nati que ya voy' 'cómo no' si
msj s04 'dile a Nati que ya voy' 'mándelo' si
msj s05 'dile a Nati que ya voy' 'sí señor' si
echo "=== RUIDO EN LA CUENTA ==="
msj r01 'dile a Nati que ya voy' 'gol de Colombia' ruido
msj r02 'dile a Nati que ya voy' 'no sé qué hacer de almuerzo' ruido
echo "=== LLAMADAS QUE SÍ ==="
# llam id 'lo que se oye mientras dice a quién llama' eco|si
llam() {
  calma; echo "@@ $1 llamar a Nati y mientras lo dice: «$2» ($3)"
  timeout 20 $ADB shell "$B --es voz 'nexa llama a Nati'" > /dev/null 2>&1; espera_n 'panel: dice «\(Llamo\|Estoy llamando\) a Nati' 1 25
  [ -n "$2" ] && { [ "$3" = eco ] && gancho "--es oido_eco '$2'" 1 || gancho "--es oido '$2'" 1; }
  sleep 7; cierra84; echo "llamada: $(llamando)"; echo "@@ fin $1"
}
llam c01 '' -
llam c02 'llamo a nati' eco
llam c03 'mijo páseme la sal' ruido
echo "=== YA CONTESTARON ==="
# charla id 'lo que la persona dice hablando por teléfono' segundos desde que marcó
charla() {
  calma; echo "@@ $1 conversando a los $3 segundos: «$2»"
  timeout 20 $ADB shell "$B --es voz 'nexa llama a Nati'" > /dev/null 2>&1; espera_n 'fin ok' 1 25; sleep 2; $ADB emu gsm accept 3005550103 > /dev/null 2>&1; sleep "$3"
  echo "antes: $(llamando) · $($ADB emu gsm list 2>/dev/null | grep -v OK | tr -d '\r' | head -1)"; gancho "--es oido '$2'" 1; sleep 5; cierra84; echo "después: $(llamando)"; foto "e84-$1"; echo "@@ fin $1"
}
charla h01 'no' 2
charla h02 'no, mañana mejor' 4
charla h03 'espérame un momento' 6
charla h04 'no, todavía no he salido' 10
echo "=== fin del tramo 84 ==="; calma
