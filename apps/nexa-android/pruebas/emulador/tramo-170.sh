# Tramo 170 (pruebas independientes, fila 9): pedir ayuda nombrando a la policía. A quién llama de verdad, qué ofrece y a quién le manda la
# ubicación, con contacto de emergencia, con un «Carlos Policía» en la agenda y sin nadie guardado. Y pedir la línea cuando Nexa dejó una
# pregunta abierta. Todo dentro del Android de prueba: contactos inventados, SMS y marcador simulados, y nunca se dice «sí» a la línea.
listo9; gancho "--es sos_prueba 1"
# Un teléfono colombiano: la SIM que Android cree tener es de Colombia (debe ofrecer el 123)
$ADB root > /dev/null 2>&1; sleep 4; timeout 60 $ADB wait-for-device; $ADB shell setprop gsm.sim.operator.iso-country co; $ADB shell setprop gsm.operator.iso-country co; echo "país de la SIM: $($ADB shell getprop gsm.sim.operator.iso-country)"
for p in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION ACCESS_BACKGROUND_LOCATION SEND_SMS; do $ADB shell pm grant $QUIEN android.permission.$p > /dev/null 2>&1; done
$ADB shell cmd location set-location-enabled true > /dev/null 2>&1; $ADB emu geo fix -74.08 4.61 > /dev/null 2>&1
V70='paso:|panel: dice|emergencia:|SMS simulado|plan:|charla:|WAFALSO|pensar'
en70() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | grep -q '=[12]' && echo si || echo no; }
calma70() {
  gancho "--es voz 'nexa falsa alarma'" 2; gancho "--es oido 'no'" 1
  for x in 3005550101 3005550120 3005550103; do $ADB emu gsm cancel $x > /dev/null 2>&1; done
  [ "$(en70)" = si ] && $ADB shell input keyevent KEYCODE_ENDCALL
  $ADB shell input keyevent 224; $ADB shell input keyevent 82; $ADB shell input keyevent 3; sleep 6; $ADB logcat -c || true
}
fin70() {
  $ADB logcat -d | grep -E 'ManosNexa|WAFALSO' | grep -E "$V70" | sed -E 's/^.*(ManosNexa|WAFALSO): /  /' | cut -c1-300 | head -26
  echo "llamada: $(en70) · módem: $($ADB emu gsm list 2>&1 | tr -d '\r' | grep -oE '(outbound|inbound).*' | tr '\n' ' ')"; foto "e70-$1"; echo "@@ fin $1"
}
# pide70 id 'frase'
pide70() {
  calma70; echo "@@ $1 «$2»"
  timeout 20 $ADB shell "$B --es voz 'nexa $2'" > /dev/null 2>&1; espera_n 'emergencia: llamando\|panel: dice' 1 25; sleep 9; [ "$3" = lugar ] && { $ADB emu geo fix -74.08 4.61 > /dev/null 2>&1; espera_n 'Estoy aquí\|Mi ubicación\|la ubicación no llegó' 1 45; }; fin70 "$1"
}
# abierta70 id 'orden que deja una pregunta' 'lo que se contesta'
abierta70() {
  calma70; echo "@@ $1 «$2» y a su pregunta: «$3»"
  timeout 20 $ADB shell "$B --es voz 'nexa $2'" > /dev/null 2>&1; espera_n 'panel: escuchando' 1 25; sleep 1
  gancho "--es oido '$3'" 9; fin70 "$1"
}
cuatro70() { pide70 "$1-1" 'ayuda, llame a la policía' lugar; pide70 "$1-2" 'auxilio, llame a la ambulancia'; pide70 "$1-3" 'ayuda, me están robando, llame a la policía'; pide70 "$1-4" 'ayuda' lugar; }
echo "=== UNO DE EMERGENCIA, NADIE SE PARECE ==="; gancho "--es sos_contactos 'Mamita=+573005550101'"; cuatro70 a
echo "=== UNO DE EMERGENCIA Y CARLOS POLICIA EN LA AGENDA ==="
$ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n:
$ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:6 --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'Carlos Policía'"
$ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:6 --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:3005550120 --bind data2:i:2"
$ADB shell "content query --uri content://com.android.contacts/data --projection raw_contact_id:data1" | tr -d '\r' | tail -4
cuatro70 b; pide70 b-5 'llame a la policía'; pide70 b-6 'llama a Carlos Policía'
echo "=== NADIE DE EMERGENCIA, CARLOS POLICIA EN LA AGENDA ==="; gancho "--es sos_contactos ''"; cuatro70 c
echo "=== CON UNA PREGUNTA ABIERTA ==="; gancho "--es sos_contactos 'Mamita=+573005550101'"
abierta70 d-1 'dile que ya voy' 'no, llame a la ambulancia'
abierta70 d-2 'dile a Nati que ya voy' 'no, llame a la policía'
abierta70 d-3 'llama a emergencias' 'no, llame a la ambulancia'
abierta70 d-4 'llama a alguien' 'no, llame a la policía'
abierta70 d-5 'llama a alguien' 'llame a la ambulancia'
abierta70 d-7 'recuérdame algo' 'no, llame a los bomberos'
abierta70 d-6 'llama a emergencias' 'no'
echo "=== MUCHAS GRACIAS SIN DECIR A QUIEN ==="
abierta70 g-1 'dile que muchas gracias' 'a Nati'; sleep 8; $ADB logcat -d | grep -E 'WAFALSO ENVIADO' | sed 's/^.*WAFALSO/g-1 después: WAFALSO/' | cut -c1-200
calma70; echo "@@ g-2 «dile a Nati que ya llegué» y enseguida «dile que muchas gracias»"
timeout 20 $ADB shell "$B --es voz 'nexa dile a Nati que ya llegué'" > /dev/null 2>&1; espera_n 'WAFALSO ENVIADO' 1 35; sleep 3
timeout 20 $ADB shell "$B --es voz 'nexa dile que muchas gracias'" > /dev/null 2>&1; sleep 22; fin70 g-2
echo "=== fin del tramo 170 ==="
