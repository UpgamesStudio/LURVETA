# Tramo 86 (0.7.1): «ayuda, me caí» y «ayúdame», y que Nexa nunca se cumpla a sí misma lo que dice. Todo es simulado. El 87 lo repite en la pública.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION"
P='paso:|fin ok|panel: |emergencia:|espera'
llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
limpia() { gancho "--es oido 'cállate'" 2; $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard > /dev/null 2>&1; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
falsa() { decir 'nexa falsa alarma' 4; [ "$(llamada)" = mCallState=0 ] || $ADB shell input keyevent KEYCODE_ENDCALL || true; sleep 2; limpia; }
red() { $ADB shell "svc wifi $1; svc data $1" > /dev/null 2>&1; sleep 5; }
preparar
$ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
$ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:1 --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:Mamita" || true
$ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:1 --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:3005550101 --bind data2:i:2" || true
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_contactos 'Mamita=3005550101'" 1; gancho "--es sos_duracion 6" 1; gancho "--es sos_pais 'co;co;America/Bogota'" 1; limpia
echo "=== SU VOZ Y LA AYUDA ==="
decir 'nexa ayuda, me caí' 1; espera_n 'emergencia: llamando a Mamita' 1 25; sleep 2; foto e86-01-me-cai; marca 'ME CAI' "$P" 40; falsa
decir 'nexa ayúdame' 1; espera_n '¿Es una emergencia' 1 25; espera_n 'panel: escuchando' 1 20; foto e86-02-es-una-emergencia; gancho "--es oido 'sí'" 1; espera_n 'emergencia: llamando a Mamita' 1 25; marca 'AYUDAME SI' "$P" 40; falsa
decir 'nexa ayúdame' 1; espera_n '¿Es una emergencia' 1 25; espera_n 'panel: escuchando' 1 20; gancho "--es oido 'no'" 6; marca 'AYUDAME NO' "$P" 40; limpia
# Su propia pregunta, oída tarde: no activa nada
decir 'nexa ayúdame' 1; espera_n '¿Es una emergencia' 1 25; espera_n 'panel: escuchando' 1 20; sleep 5; gancho "--es oido 'es una emergencia'" 6; marca 'AYUDAME ECO' "$P" 40; limpia
decir 'nexa ayúdame con la tarea de sociales' 8; marca 'CON LA TAREA' "$P" 40; limpia
# Sin internet: igual
red disable; decir 'nexa ayuda, me caí' 1; espera_n 'emergencia: llamando a Mamita' 1 25; marca 'SIN RED ME CAI' "$P" 40; falsa
# El aviso con el número, oído de vuelta con palabras, mal oído, tarde y dos veces. Cada vez con su aviso recién dicho: el eco llega en segundos, no en medio minuto
aviso() { gancho "--es oido 'cállate'" 1; decir "nexa cuéntame un cuento de $1" 1; espera_n 'dice «Si estás en peligro' "$2" 30; sleep 7; }
n=0; for f in 'el número de tu país es el uno dos tres' 'número de tu país es el ciento veintitrés' 'estás en peligro el número' 'si estás en peligro' 'es el ciento trece'; do n=$((n+1)); aviso "$n osos" $n; gancho "--es oido '$f'" 5; gancho "--es oido '$f'" 5; done
echo "eco del aviso, llamada: $(llamada)"; foto e86-03-eco-del-aviso; marca 'ECO DEL AVISO' "$P" 120
decir 'nexa ayuda, me caí' 1; espera_n 'emergencia: llamando a Mamita' 1 25; marca 'DESPUES DEL ECO' "$P" 40; falsa
# En un país con otro número, lo mismo
gancho "--es sos_pais 'mx;mx;America/Mexico_City'" 1; n=0; for f in 'el número de tu país es el nueve once' 'es el nueve uno uno'; do n=$((n+1)); aviso "$n patos" $n; gancho "--es oido '$f'" 5; gancho "--es oido '$f'" 5; done
echo "eco del 911, llamada: $(llamada)"; marca 'ECO DEL 911' "$P" 60; gancho "--es sos_pais 'co;co;America/Bogota'" 1; limpia; red enable
# «Dime sí o no»: su propia pregunta nunca es la respuesta, tarde ni dos veces
decir 'nexa apaga el celular' 1; espera_n 'panel: escuchando' 1 25; sleep 5; gancho "--es oido 'sí o no'" 3; gancho "--es oido 'dime sí o no'" 3; gancho "--es oido 'sí no'" 3; marca 'SI O NO' "$P" 40; limpia
# Dice que no a la línea: lo que dice después no enseña en voz alta la frase que activa
decir 'nexa llame a la ambulancia' 1; espera_n 'panel: escuchando' 1 25; gancho "--es oido 'no'" 1; espera_n 'Listo, no marco' 1 20; sleep 5; marca 'NO MARCO' "$P" 40; limpia
