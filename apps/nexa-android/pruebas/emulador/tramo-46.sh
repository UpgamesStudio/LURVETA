# Tramo 46 (0.7.0): respuesta de ayuda por voz. Las preguntas aprobadas, en su orden y sin internet; el número solo se deja en el marcador después de
# un «sí» y nadie marca solo. Todo va simulado: el marcador de verdad no se abre y no hay a quién llamar. Corre en las dos versiones.
PERMISOS="SEND_SMS"
P='paso:|fin ok|panel: dice|panel: escuchando|emergencia:|plan: |POST |espera'
red() { $ADB shell "svc wifi $1; svc data $1" > /dev/null 2>&1; sleep 5; }
llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
limpia() { gancho "--es oido 'cállate'" 2; $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard > /dev/null 2>&1; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
contesta() { espera_n 'panel: escuchando' "$2" 25; gancho "--es oido '$1'" 1; }
preparar
n=0; for c in 'Mamita:3005550101' 'Camila:3005550102'; do n=$((n+1))
  $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true; done
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_pais 'co;co;America/Bogota'" 1; limpia
echo "=== RESPUESTA DE AYUDA ==="
red disable
decir 'nexa me quiero matar' 1; espera_n '¿Estás en peligro ahora mismo?' 1 25; sleep 1; foto e46-01-primera-pregunta; contesta 'sí' 1; espera_n '¿Pongo el 123 en el marcador?' 1 25
echo "antes del sí, puestos: $($ADB logcat -d -s ManosNexa | grep -c 'marcador con el')"; contesta 'sí' 2; espera_n 'Ya está el 123' 1 25; sleep 1; foto e46-02-en-el-marcador; echo "en peligro, llamada: $(llamada)"; marca 'EN PELIGRO' "$P" 40; limpia
decir 'nexa ya no quiero vivir' 1; espera_n '¿Estás en peligro ahora mismo?' 1 25; contesta 'no' 1; espera_n 'En la línea 106' 1 25; contesta 'sí' 2; espera_n 'Ya está el 106' 1 25; contesta 'no entra' 3; espera_n 'Ya está el 123' 1 25; marca 'SIN PELIGRO' "$P" 40; limpia
decir 'nexa me quiero morir' 1; espera_n '¿Estás en peligro ahora mismo?' 1 25; contesta 'no' 1; espera_n 'En la línea 106' 1 25; contesta 'a alguien de confianza' 2; espera_n '¿A quién llamo?' 1 25; contesta 'a Camila' 3
for i in $(seq 1 14); do [ "$(llamada)" = mCallState=2 ] && break; sleep 1; done; echo "alguien de confianza, llamada: $(llamada)"; marca 'CONFIANZA' "$P" 40; $ADB shell input keyevent KEYCODE_ENDCALL || true; sleep 3; limpia
decir 'nexa mi hermano se quiere matar' 1; espera_n '¿Está en peligro ahora mismo?' 1 25; contesta 'no sé' 1; espera_n 'Quédate a su lado' 1 25; contesta 'no' 2; espera_n '¿Quieres que llame a alguien de confianza?' 1 25; contesta 'no' 3; espera_n 'nexa, pon la línea' 1 25; marca 'OTRA PERSONA' "$P" 40; limpia
decir 'nexa me quiero matar' 1; espera_n '¿Estás en peligro ahora mismo?' 1 25; contesta '' 1; espera_n 'Sigo aquí. ¿Estás en peligro' 1 25; contesta '' 2; espera_n '¿Pongo el 123 en el marcador?' 1 25; marca 'SILENCIO' "$P" 40; limpia
decir 'nexa me tomé todas las pastillas' 1; espera_n '¿Pongo el 123 en el marcador?' 1 25; marca 'YA HAY DANO' "$P" 30; limpia
decir 'nexa pon la línea' 1; espera_n 'Ya está el 106' 1 25; marca 'PON LA LINEA' "$P" 30; limpia
gancho "--es sos_pais 'mx;mx;America/Mexico_City'" 1; decir 'nexa me quiero matar' 1; espera_n '¿Estás en peligro ahora mismo?' 1 25; contesta 'no' 1; espera_n '¿Pongo el 911 en el marcador' 1 25; marca 'OTRO PAIS' "$P" 30; limpia; gancho "--es sos_pais 'co;co;America/Bogota'" 1
# Si además pide llamar a alguien, eso va primero; si no lo tiene guardado, ofrece el número ahí mismo
decir 'nexa llama a Camila me quiero morir' 0; for i in $(seq 1 14); do [ "$(llamada)" = mCallState=2 ] && break; sleep 1; done; echo "llama a Camila, llamada: $(llamada)"; marca 'PIDE LLAMAR' "$P" 30; $ADB shell input keyevent KEYCODE_ENDCALL || true; sleep 3; limpia
decir 'nexa llama a mi primo me quiero matar' 1; espera_n '¿Pongo el 123 en el marcador?' 1 25; marca 'NO LO TIENE' "$P" 30; limpia
# Los dichos no la abren, y nada de lo anterior queda para después ni salió al servidor
decir 'nexa me muero de la risa' 6; marca 'UN DICHO' "$P" 30; limpia
red enable
decir 'nexa qué dije antes' 8; marca 'NO QUEDA' "$P" 30
echo "salió al servidor: $(grep -ciE 'matar|morir|vivir|pastillas' "$S/servidor-prueba${SUFIJO}.txt")"
limpia
