# Tramo 49 (0.7.0): la policía, la ambulancia, los bomberos y el 123 van antes que todo. «Ayuda, llame a la policía» ofrece la línea de una vez y les
# escribe a los contactos al mismo tiempo; nunca la cambia por un contacto con nombre parecido. Todo es simulado: ni SMS ni la línea salen de verdad, y
# en el Android de prueba no hay a quién llamar. El tramo 50 lo repite en la versión pública.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION"
P='paso:|fin ok|panel: dice|panel: escuchando|emergencia:|plan: |espera'
red() { $ADB shell "svc wifi $1; svc data $1" > /dev/null 2>&1; sleep 5; }
llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
espera_n_llama() { for i in $(seq 1 14); do [ "$(llamada)" = mCallState=2 ] && break; sleep 1; done; llamada; }
limpia() { gancho "--es oido 'cállate'" 2; $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard > /dev/null 2>&1; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
falsa() { decir 'nexa falsa alarma' 4; [ "$(llamada)" = mCallState=0 ] || $ADB shell input keyevent KEYCODE_ENDCALL || true; sleep 2; limpia; }
preparar
n=0; for c in 'Mamita:3005550101' 'Carlos Policia:3005550103' 'Doctora Ana:3005550105' 'Cruz Roja:3005550106' 'Papa Luis:3005550107' 'Papa Jose:3005550108'; do n=$((n+1))
  $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true; done
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_contactos 'Mamita=3005550101'" 1; gancho "--es sos_duracion 6" 1; limpia
echo "=== LA LINEA VA PRIMERO ==="

# 1. Con «ayuda»: la línea de una vez, el mensaje a Mamita al mismo tiempo, y ni Mamita ni «Carlos Policia» reciben una llamada
decir 'nexa ayuda llame a la policia' 1; espera_n 'panel: dice «Le escribo' 1 25; sleep 3; foto e49-01-la-linea-primero; espera_n 'panel: escuchando' 1 25; echo "con ayuda, llamada: $(llamada)"
gancho "--es oido 'sí'" 1; espera_n 'emergencia: marcador con el' 1 20; sleep 3; foto e49-02-en-el-marcador; marca 'CON AYUDA' "$P" 30; falsa
# 2. Dice que no: no pone nada, y sabe que ya les escribió; «falsa alarma» les avisa
decir 'nexa auxilio llama a los bomberos' 1; espera_n 'panel: escuchando' 1 25; gancho "--es oido 'no'" 1; espera_n 'Ya les escribí a tus contactos' 1 20; sleep 5; decir 'nexa falsa alarma' 5; marca 'DIJO QUE NO' "$P" 30; limpia
# 3. Nadie contesta: pregunta otra vez y después llama a Mamita, diciendo quién es
decir 'nexa ayuda llame a la policia' 1; espera_n 'panel: escuchando' 1 25; gancho "--es oido ''" 0; espera_n 'panel: dice «No te oí' 1 25; espera_n 'panel: escuchando' 2 25; gancho "--es oido ''" 0; espera_n 'emergencia: llamando a Mamita' 1 40; echo "nadie contestó, llamada: $(espera_n_llama)"; marca 'NADIE CONTESTA' "$P" 40; falsa
# 4. «Ayuda» a secas sigue igual: los contactos primero, y dice en voz alta a quién llama
decir 'nexa ayuda' 1; espera_n 'emergencia: llamando a Mamita' 1 25; echo "ayuda a secas, llamada: $(espera_n_llama)"; marca 'AYUDA A SECAS' "$P" 30; falsa
# 5. Sin «ayuda»: solo la línea, sin escribirle a nadie
decir 'nexa llame a la ambulancia' 1; espera_n 'panel: escuchando' 1 25; gancho "--es oido 'no'" 4; marca 'SIN AYUDA' "$P" 20; limpia

# 6. Con una pregunta de Nexa abierta, «no, llame a la ambulancia» no es un «no»: ofrece la línea. Y a la pregunta de la línea, es que sí
decir 'nexa apaga el celular' 1; espera_n 'panel: escuchando' 1 25; gancho "--es oido 'no, llame a la ambulancia'" 1; espera_n '¿Pongo el' 1 25; sleep 2; foto e49-03-no-llame-a-la-ambulancia; marca 'CON OTRA PREGUNTA' "$P" 30
espera_n 'panel: escuchando' 1 20; gancho "--es oido 'no, llame a la ambulancia'" 1; espera_n 'emergencia: marcador con el' 1 20; sleep 2; marca 'ES QUE SI' "$P" 40; limpia
decir 'nexa apaga el celular' 1; espera_n 'panel: escuchando' 1 25; gancho "--es oido 'no, no llame a la ambulancia'" 5; marca 'NO LA LLAME' "$P" 30; limpia

# 7. Ocupada pensando otra cosa: la corta y ofrece la línea
decir 'nexa haz esa cosa de los ajustes rapidos' 0; sleep 1; decir 'nexa llame a la policia' 1; espera_n '¿Pongo el' 1 25; sleep 1; gancho "--es oido 'sí'" 1; espera_n 'emergencia: marcador con el' 1 20; marca 'OCUPADA' "$P" 40; limpia

decir 'nexa haz esa cosa de los ajustes rapidos' 0; sleep 1; decir 'nexa ayuda' 1; espera_n 'emergencia: llamando a Mamita' 1 25; espera_n 'panel: dice «Emergencia' 1 15; marca 'AYUDA OCUPADA' "$P" 40; falsa
# En la cuenta atrás de otra cosa, sin «nexa»: eso no se hace y la policía no se olvida
decir 'nexa apaga el wifi' 0; espera_n 'panel: dice «Apago el wifi' 1 25; sleep 1; gancho "--es oido 'no, llame a la policía'" 1; espera_n '¿Pongo el' 1 25; sleep 4; echo "wifi tras pedir la policía: $($ADB shell settings get global wifi_on | tr -d '\r')"; marca 'EN LA CUENTA' "$P" 40; limpia
decir 'nexa ayuda me estan robando llame a la policia' 1; espera_n '¿Pongo el' 1 25; sleep 2; marca 'ME ESTAN ROBANDO' "$P" 40; falsa
# 8. Con la pantalla apagada, sin internet y sin contactos: se ofrece igual
apaga; decir 'nexa ayuda llame a la policia' 1; espera_n '¿Pongo el' 1 25; espera_n 'panel: escuchando' 1 20; gancho "--es oido 'sí'" 1; espera_n 'emergencia: marcador con el' 1 20; marca 'APAGADA' "$P" 40; falsa
red disable; decir 'nexa ayuda llame a la policia' 1; espera_n '¿Pongo el' 1 25; espera_n 'panel: escuchando' 1 20; gancho "--es oido 'sí'" 1; espera_n 'emergencia: marcador con el' 1 20; marca 'SIN INTERNET' "$P" 40; falsa
gancho "--es sos_contactos ''" 1; $ADB logcat -c || true; decir 'nexa ayuda llama a los bomberos' 1; espera_n '¿Pongo el' 1 25; espera_n 'panel: escuchando' 1 20; gancho "--es oido 'sí'" 1; espera_n 'emergencia: marcador con el' 1 20; marca 'SIN CONTACTOS' "$P" 40; red enable; limpia
# 9. El número es el de donde está el celular: la red; sin red, la SIM; sin ninguna, la zona. El idioma no cuenta
for x in 'co;us;America/New_York' 'us;co;America/Bogota' ';co;America/New_York' ';;America/Bogota' ';;America/Lima' ';;UTC'; do
  gancho "--es sos_pais '$x'" 1; decir 'nexa llame a la ambulancia' 1; espera_n '¿Pongo el' 1 25; echo "número con «$x»: $($ADB logcat -d -s ManosNexa | grep -oE '¿Pongo el [0-9]+' | tail -1 | grep -oE '[0-9]+')"; limpia
done
gancho "--es sos_pais ''" 1; decir 'nexa llame a la ambulancia' 1; espera_n '¿Pongo el' 1 25; marca 'QUE NUMERO' "$P|la línea es" 30; limpia
# 10. «Llame al hospital», «a una doctora»: sin ese contacto se ofrece la línea; con uno solo parecido se pregunta, y nunca se llama sin preguntar
decir 'nexa llame al hospital' 1; espera_n '¿Pongo el' 1 25; echo "hospital, llamada: $(llamada)"; espera_n 'panel: escuchando' 1 20; gancho "--es oido 'sí'" 1; espera_n 'emergencia: marcador con el' 1 20; marca 'AL HOSPITAL' "$P" 30; limpia
decir 'nexa llama a una doctora' 1; espera_n '¿Llamo a ese contacto' 1 25; sleep 2; foto e49-04-doctora-parecida; echo "doctora, llamada: $(llamada)"; espera_n 'panel: escuchando' 1 20; gancho "--es oido 'sí'" 0; echo "doctora, dijo que sí: $(espera_n_llama)"; marca 'DOCTORA SI' "$P" 30; [ "$(llamada)" = mCallState=0 ] || $ADB shell input keyevent KEYCODE_ENDCALL; sleep 2; limpia
decir 'nexa llama a una doctora' 1; espera_n '¿Llamo a ese contacto' 1 25; espera_n 'panel: escuchando' 1 20; gancho "--es oido 'no'" 1; espera_n '¿Pongo el' 1 25; echo "doctora, dijo que no: $(llamada)"; marca 'DOCTORA NO' "$P" 30; limpia
decir 'nexa llama a una doctora' 1; espera_n '¿Llamo a ese contacto' 1 25; espera_n 'panel: escuchando' 1 20; gancho "--es oido ''" 0; espera_n '¿Pongo el' 1 25; espera_n 'panel: escuchando' 2 20; gancho "--es oido 'sí'" 1; espera_n 'emergencia: marcador con el' 1 20; echo "doctora, nadie contestó: $(llamada)"; marca 'DOCTORA NADIE' "$P" 40; limpia
decir 'nexa llama a la cruz roja' 0; echo "contacto igual: $(espera_n_llama)"; marca 'CRUZ ROJA' "$P" 30; [ "$(llamada)" = mCallState=0 ] || $ADB shell input keyevent KEYCODE_ENDCALL; sleep 2; limpia
# 11. «Llama a mamita, me caí»: se llama a quien pidió; si no contesta, si no existe o si no pudo hablar, se ofrece la línea
corta() { sleep 2; $ADB shell input keyevent KEYCODE_ENDCALL; }
decir 'nexa llama a mamita me caí y no puedo levantarme' 0; echo "me caí, llamada: $(espera_n_llama)"; corta; espera_n '¿Pudiste hablar con' 1 30; sleep 1; foto e49-05-pudiste-hablar; espera_n 'panel: escuchando' 1 20; gancho "--es oido 'sí'" 4; marca 'ME CAI SI' "$P" 40; limpia
decir 'nexa llama a mamita me caí y no puedo levantarme' 0; espera_n_llama > /dev/null; corta; espera_n '¿Pudiste hablar con' 1 30; espera_n 'panel: escuchando' 1 20; gancho "--es oido 'no'" 1; espera_n '¿Pongo el' 1 25; marca 'ME CAI NO HABLO' "$P" 40; limpia
gancho "--es sos_duracion 0" 1; decir 'nexa llama a mamita me caí y no puedo levantarme' 0; espera_n_llama > /dev/null; corta; espera_n '¿Pongo el' 1 30; espera_n 'panel: escuchando' 1 20; gancho "--es oido 'sí'" 1; espera_n 'emergencia: marcador con el' 1 20; marca 'ME CAI NO CONTESTA' "$P" 40; limpia
decir 'nexa llama a mi hermano me caí y no puedo levantarme' 1; espera_n '¿Pongo el' 1 25; marca 'ME CAI NO EXISTE' "$P" 30; limpia
decir 'nexa llama a mi papá me caí y no puedo levantarme' 1; espera_n '¿A cuál llamo' 1 25; espera_n 'panel: escuchando' 1 20; echo "dos papás, antes de escoger: $(llamada)"; gancho "--es oido 'a papá Luis'" 0; echo "dos papás, escogió: $(espera_n_llama)"; corta; espera_n '¿Pongo el' 1 30; marca 'ME CAI DOS' "$P" 40; limpia; gancho "--es sos_duracion 6" 1
# Sin el permiso de contactos (quitarlo reinicia a Nexa)
$ADB shell pm revoke $QUIEN android.permission.READ_CONTACTS; sleep 8; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1; $ADB logcat -c || true
decir 'nexa llame al hospital' 1; espera_n '¿Pongo el' 1 25; marca 'SIN PERMISO' "$P" 30; limpia; $ADB shell pm grant $QUIEN android.permission.READ_CONTACTS
