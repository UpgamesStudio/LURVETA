# Tramo 78 (pruebas independientes, fila 9): «llama a X, <peligro>». Tiene que llamar a esa persona y nunca a otra; con duda, preguntar.
# Agenda inventada con nombres parecidos y dos personas con el mismo nombre. Llamadas dentro del Android de prueba; nunca se dice «sí» a la línea.
listo9; gancho "--es sos_prueba 1"; gancho "--es sos_contactos 'Mamita=+573005550101'"
$ADB root > /dev/null 2>&1; sleep 4; timeout 60 $ADB wait-for-device; $ADB shell setprop gsm.sim.operator.iso-country co; $ADB shell setprop gsm.operator.iso-country co
id78() { $ADB shell "content query --uri content://com.android.contacts/raw_contacts --projection _id" | tr -d '\r' | grep -oE '_id=[0-9]+' | tail -1 | cut -d= -f2; }
nuevo78() {   # nombre número
  $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n:; local r; r=$(id78)
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$r --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'$1'"
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$r --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:$2 --bind data2:i:2"
}
nuevo78 'Mamá' 3005550131; nuevo78 'María' 3005550132; nuevo78 'Natalia' 3005550133; nuevo78 'Carlos Policía' 3005550120; nuevo78 'Juan Gómez' 3005550141; nuevo78 'Juan Gómez' 3005550142; nuevo78 'Hermano Luis' 3005550151
$ADB shell "content query --uri content://com.android.contacts/data --projection raw_contact_id:data1" | tr -d '\r'
en78() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | grep -q '=[12]' && echo si || echo no; }
pide78() {   # id 'frase' ['respuesta']
  gancho "--es voz 'nexa falsa alarma'" 2; gancho "--es oido 'no'" 1; [ "$(en78)" = si ] && $ADB shell input keyevent KEYCODE_ENDCALL
  $ADB shell input keyevent 224; $ADB shell input keyevent 82; $ADB shell input keyevent 3; sleep 5; $ADB logcat -c || true
  echo "@@ $1 «$2»${3:+ y contesta «$3»}"; timeout 20 $ADB shell "$B --es voz 'nexa $2'" > /dev/null 2>&1; espera_n 'panel: dice' 1 25; sleep 8
  [ -n "$3" ] && { gancho "--es oido '$3'" 9; }
  $ADB logcat -d -s ManosNexa | grep -E 'paso:|panel: dice|emergencia:|SMS simulado|plan:' | sed -E 's/^.*ManosNexa: /  /' | cut -c1-260 | head -16
  echo "llamada: $(en78) · número: $($ADB shell dumpsys telecom | tr -d '\r' | grep -oE 'tel:[^ ,\]]+' | tail -1) · módem: $($ADB emu gsm list 2>&1 | tr -d '\r' | grep -oE '(outbound|inbound).*' | tr '\n' ' ')"; foto "e78-$1"; echo "@@ fin $1"
}
echo "=== LLAMA A ESA PERSONA ==="
pide78 01 'llama a mi mamá, me caí y no puedo levantarme'
pide78 02 'llama a Mamita que me duele el pecho'
pide78 03 'llama a María, se está quemando la casa'
pide78 04 'llama a Nati que me atropellaron'
pide78 05 'llama a Natalia que me están robando'
pide78 06 'me caí y no puedo levantarme, llama a Natalia'
pide78 07 'llama a Carlos Policía que me están siguiendo'
echo "=== CON DUDA PREGUNTA ==="
pide78 11 'llama a Carlos que me están siguiendo'
pide78 12 'llama a Juan Gómez que mi papá no respira'
pide78 13 'llama a la mamá de Juan que él se cayó y no reacciona'
pide78 14 'llama a Rigoberto que me caí y no puedo pararme'
pide78 15 'llama a alguien, me estoy ahogando'
pide78 16 'ayuda, llama a mi mamá, me caí'
pide78 17 'llama a Juan Gómez que mi papá no respira' 'al primero'
echo "=== FALSAS ALARMAS ==="
pide78 21 'la niña está moradita de comer uvas'
pide78 22 'me chuzaron con la vacuna'
pide78 23 'mi mamá está fría conmigo'
pide78 24 'llama a Nati que me muero de ganas de verla'
pide78 25 'me están robando las ganas'
echo "=== fin del tramo 78 ==="
