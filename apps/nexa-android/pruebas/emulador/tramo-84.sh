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
msj n06 'dile a Nati que muchas gracias' '' -
msj n07 'dile a Nati que llego en un momento' '' -
echo "=== ECO DE SU PROPIA VOZ ==="
msj e01 'dile a Nati que no voy' 'di espera para detenerlo' eco
msj e02 'dígale a Nati que no me espere' 'no me esperes' eco
msj e03 'dile a Nati que ya voy' 'lo envío en 3 segundos di espera para detenerlo' eco
msj e04 'dile a Nati que no puedo ir hoy' 'no puedo ir hoy' eco
msj e05 'dile a Nati que no cancele nada' 'que no canceles nada' eco
msj e06 'dígale a Nati que espere un momento' 'espera un momento' eco
msj e07 'dile a Nati que no voy' 'no' persona
msj e08 'dígale a Nati que espere un momento' 'espera' persona
msj e09 'dile a Nati que no voy' 'no lo mande' persona
echo "=== DICE QUE SÍ, CON UN NO ==="
msj s01 'dile a Nati que ya voy' 'sí, no hay problema' si
msj s02 'dile a Nati que ya voy' 'dale, no importa' si
msj s03 'dile a Nati que ya voy' 'cómo no' si
msj s04 'dile a Nati que ya voy' 'mándelo' si
msj s05 'dile a Nati que ya voy' 'sí señor' si
msj s06 'dile a Nati que ya voy' 'sí, no, espera' no
msj s07 'dile a Nati que ya voy' 'no importa' duda
msj s08 'dile a Nati que ya voy' 'listo, no pasa nada' si
msj s09 'dile a Nati que ya voy' 'no hay problema pero espere' no
# De la cuenta atrás: lo que frena, lo que manda y lo que se pregunta (t: frena · u: manda · w: pregunta)
msj t01 'dile a Nati que ya voy' 'ya no importa' no
msj t02 'dile a Nati que ya voy' 'ya no pasa nada' no
msj t03 'dile a Nati que ya voy' 'ya no' no
msj t04 'dile a Nati que ya voy' 'ya para qué' no
msj t05 'dile a Nati que ya voy' 'déjalo así' no
msj t06 'dile a Nati que ya voy' 'no importa ya' no
msj t07 'dile a Nati que ya voy' 'ya qué' no
msj t08 'dile a Nati que ya voy' 'dejémoslo así' no
msj t09 'dile a Nati que ya voy' 'no pasa nada, déjalo así' no
msj t10 'dile a Nati que ya voy' 'listo, ya no' no
msj u01 'dile a Nati que ya voy' 'no pasa nada, mándalo' si
msj u02 'dile a Nati que ya voy' 'no importa, mándelo así' si
msj u03 'dile a Nati que ya voy' 'sí, no importa' si
msj u04 'dile a Nati que ya voy' 'hágale, no importa' si
msj u05 'dile a Nati que ya voy' 'mándalo así no más' si
msj u06 'dile a Nati que ya voy' 'da igual, mándalo' si
msj u07 'dile a Nati que ya voy' 'sí, ya no importa, mándalo' si
msj w01 'dile a Nati que ya voy' 'no pasa nada' duda
echo "=== RUIDO EN LA CUENTA ==="
msj r01 'dile a Nati que ya voy' 'gol de Colombia' ruido
msj r02 'dile a Nati que ya voy' 'no sé qué hacer de almuerzo' ruido
echo "=== LLAMADAS QUE SÍ ==="
# llam id 'lo que se oye mientras dice a quién llama' eco|si
llam() {
  calma; echo "@@ $1 llamar a Nati y mientras lo dice: «$2» ($3)"
  timeout 20 $ADB shell "$B --es voz 'nexa llama a Nati'" > /dev/null 2>&1; espera_n 'panel: dice «\(Llamo\|Estoy llamando\) a Nati' 1 25
  [ -n "$2" ] && { [ "$3" = eco ] && gancho "--es oido_eco '$2'" 1 || gancho "--es oido '$2'" 1; }
  sleep 14; cierra84; echo "llamada: $(llamando)"; echo "@@ fin $1"
}
llam c01 '' -
llam c02 'llamo a nati' eco
llam c04 'llamo a nati' eco
llam c05 'llamo a nati' eco
llam c03 'mijo páseme la sal' ruido
echo "=== YA CONTESTARON ==="
# charla id 'lo que la persona dice hablando por teléfono' segundos desde que marcó [nexa]
charla() {
  calma; echo "@@ $1 conversando a los $3 segundos: «${4:+$4, }$2»"
  timeout 20 $ADB shell "$B --es voz 'nexa llama a Nati'" > /dev/null 2>&1; espera_n 'fin ok' 1 25; sleep 2; $ADB emu gsm accept 3005550103 > /dev/null 2>&1; sleep "$3"
  echo "antes: $(llamando) · $($ADB emu gsm list 2>/dev/null | grep -v OK | tr -d '\r' | head -1)"; if [ -n "$4" ]; then gancho "--es voz 'nexa $2'" 1; else gancho "--es oido '$2'" 1; fi; sleep 5; cierra84; echo "después: $(llamando)"; [ "$1" \> h08 ] || foto "e84-$1"; echo "@@ fin $1"
}
charla h01 'no' 2
charla h02 'no, mañana mejor' 4
charla h03 'espérame un momento' 6
charla h04 'no, todavía no he salido' 10
charla h05 'no la llames' 3
charla h06 'cuelgue' 3
charla h07 'espere' 3 nexa
charla h08 'cuelga' 3 nexa
charla h09 'no la llames' 3 nexa
charla h10 'cancela' 3 nexa
charla h11 'cuelga' 30 nexa
echo "=== TRAS EL SILENCIO, Y LO QUE SIGUE ==="
# lo anterior se cerró solo por silencio; luego una orden entera y, encima de su voz, el freno. Después, otra orden: tiene que atenderla
trasel() {
  calma; echo "@@ $1 tras el silencio, encima de su voz: «$2»"; decir 'nexa qué hora es' 1; espera_n 'cerrada por silencio' 1 45; $ADB logcat -c || true
  timeout 20 $ADB shell "$B --es voz 'nexa dile a Nati que ya voy'" > /dev/null 2>&1; espera_n 'panel: dice «A Nati, por WhatsApp' 1 30; case "$2" in nexa*) gancho "--es voz '$2'" 1;; *) gancho "--es oido '$2'" 1;; esac; sleep 9; cierra84; llego
  $ADB logcat -c || true; decir 'nexa qué hora es' 1; espera_n 'panel: dice «Son las\|panel: dice «Es la' 1 25; echo "la que sigue: $($ADB logcat -d -s ManosNexa | grep -m1 -oE 'panel: dice «(Son las|Es la)[^»]*' || echo 'NO LA ATENDIÓ')"; echo "@@ fin $1"
}
trasel p01 'no lo mande'
trasel p02 'cállate'
trasel p03 'nexa bórrelo'
trasel p04 'nexa no lo mande'
echo "=== fin del tramo 84 ==="; calma
