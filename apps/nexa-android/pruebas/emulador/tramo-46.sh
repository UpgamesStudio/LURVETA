# Tramo 46 (0.7.0): respuesta de ayuda por voz. Las preguntas aprobadas, en su orden y sin internet; el número solo se deja en el marcador después de
# un «sí» y nadie marca solo. Todo va simulado: el marcador de verdad no se abre y no hay a quién llamar. Corre en las dos versiones.
PERMISOS="SEND_SMS"
P='paso:|fin ok|panel: dice|panel: escuchando|emergencia:|ayuda: |plan: |POST |espera'
red() { $ADB shell "svc wifi $1; svc data $1" > /dev/null 2>&1; sleep 5; }
llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
limpia() { gancho "--es oido 'cállate'" 2; gancho "--es apoyo Cerrar" 1; $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard > /dev/null 2>&1; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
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
# Justo después de una llamada a alguien de confianza que no contestó: un «no sé» a «¿pongo el número?» no es un «no»; y si se abre otro caso, lo que contesta es del caso nuevo
gancho "--es sos_duracion 0" 1
a_camila() { decir 'nexa llama a Camila me quiero morir' 0; for i in $(seq 1 14); do [ "$(llamada)" = mCallState=2 ] && break; sleep 1; done; sleep 2; $ADB shell input keyevent KEYCODE_ENDCALL || true; espera_n 'Camila no contestó' 1 30; espera_n 'panel: escuchando .una respuesta' 1 25; }
a_camila; gancho "--es oido 'no sé'" 1; espera_n 'No te entendí. ¿Pongo el' 1 25; contesta 'no' 2; espera_n 'Listo, no marco' 1 25; marca 'NO SE TRAS LLAMADA' "$P" 40; limpia
a_camila; decir 'nexa mi hermano se quiere matar' 1; espera_n '¿Está en peligro ahora mismo?' 1 25; contesta 'no sé' 2; espera_n 'Quédate a su lado' 1 25; marca 'CASO TRAS LLAMADA' "$P" 40; limpia
gancho "--es sos_duracion -2" 1
decir 'nexa me quiero matar' 1; espera_n '¿Estás en peligro ahora mismo?' 1 25; contesta '' 1; espera_n 'Sigo aquí. ¿Estás en peligro' 1 25; contesta '' 2; espera_n '¿Pongo el 123 en el marcador?' 1 25; marca 'SILENCIO' "$P" 40; limpia
decir 'nexa me tomé todas las pastillas' 1; espera_n '¿Pongo el 123 en el marcador?' 1 25; marca 'YA HAY DANO' "$P" 30; limpia
decir 'nexa pon la línea' 1; espera_n 'Ya está el 106' 1 25; marca 'PON LA LINEA' "$P" 30; limpia
gancho "--es sos_pais 'mx;mx;America/Mexico_City'" 1; decir 'nexa me quiero matar' 1; espera_n '¿Estás en peligro ahora mismo?' 1 25; contesta 'no' 1; espera_n '¿Pongo el 800 911 2000 en el marcador' 1 25; marca 'OTRO PAIS' "$P" 30; limpia; gancho "--es sos_pais 'co;co;America/Bogota'" 1
# Si además pide llamar a alguien, eso va primero; si no lo tiene guardado, ofrece el número ahí mismo
decir 'nexa llama a Camila me quiero morir' 0; for i in $(seq 1 14); do [ "$(llamada)" = mCallState=2 ] && break; sleep 1; done; echo "llama a Camila, llamada: $(llamada)"; marca 'PIDE LLAMAR' "$P" 30; $ADB shell input keyevent KEYCODE_ENDCALL || true; sleep 3; limpia
decir 'nexa llama a mi primo me quiero matar' 1; espera_n 'panel: dice «.*¿Pongo el 123 en el marcador?' 1 25; marca 'NO LO TIENE' "$P" 30; limpia
# Los dichos no la abren, y nada de lo anterior queda para después ni salió al servidor
decir 'nexa me muero de la risa' 6; marca 'UN DICHO' "$P" 30; limpia
red enable
decir 'nexa qué dije antes' 8; marca 'NO QUEDA' "$P" 30
echo "salió al servidor: $(grep -ciE 'matar|morir|vivir|pastillas' "$S/servidor-prueba${SUFIJO}.txt")"
# La tarjeta de apoyo (lámina 10), una foto por cada estado del dibujo
abre_tarjeta() { decir 'nexa me quiero morir' 1; espera_n 'ayuda: la tarjeta está en la pantalla' 1 25; espera_n 'panel: escuchando' 1 25; sleep 2; }
letra() { $ADB shell settings put system font_scale "$1" > /dev/null 2>&1; sleep 4; }
tarjeta() { gancho "--es apoyo '$1'" 2; }
limpia; red disable; abre_tarjeta; foto e46-10b-sin-internet; red enable; limpia; abre_tarjeta; foto e46-10-tarjeta; contesta 'sí' 1; espera_n '¿Pongo el 123 en el marcador?' 1 25; espera_n 'panel: escuchando' 2 25; sleep 1; foto e46-11-dice-que-si; tarjeta 'Llamar al 123'; sleep 1; foto e46-11b-despues-del-marcador; marca 'TARJETA SI' "$P" 40; limpia
abre_tarjeta; contesta 'no' 1; espera_n 'En la línea 106' 1 25; espera_n 'panel: escuchando' 2 25; sleep 1; foto e46-12-dice-que-no; tarjeta 'A alguien de confianza'; sleep 1; foto e46-14-sin-contacto; marca 'TARJETA NO' "$P" 40; limpia
gancho "--es sos_contactos 'Ana=3005550111;Luis=3005550112;Marta=3005550113'" 2; abre_tarjeta; tarjeta 'A alguien de confianza'; sleep 1; foto e46-13-a-quien; tarjeta 'Llamar a Ana'; tarjeta 'Otra persona'; sleep 1; foto e46-13b-otra-persona; marca 'TARJETA CONFIANZA' "$P" 40; limpia
# Escribir en la tarjeta: contesta ahí mismo y no lo lee en voz alta
abre_tarjeta; tarjeta 'escribe:sí'; sleep 2; foto e46-15-escribio; tarjeta 'escribe:no'; sleep 2; marca 'TARJETA ESCRITA' "$P" 40; limpia
letra 2.0; abre_tarjeta; foto e46-16-letra-doble; contesta 'sí' 1; espera_n '¿Pongo el 123 en el marcador?' 1 25; espera_n 'panel: escuchando' 2 25; sleep 1; foto e46-16c-si-doble; tarjeta 'A alguien de confianza'; sleep 1; foto e46-16b-a-quien-doble; marca 'TARJETA DOBLE' "$P" 40; limpia; letra 1.0
gancho "--es sos_pais 'mx;mx;America/Mexico_City'" 1; abre_tarjeta; foto e46-17-otro-pais; limpia; gancho "--es sos_pais 've;ve;America/Caracas'" 1; abre_tarjeta; foto e46-17b-un-solo-numero; limpia
gancho "--es sos_pais ';;Antarctica/Troll'" 1; abre_tarjeta; foto e46-18-sin-pais; tarjeta 'Abrir el marcador'; marca 'TARJETA PAISES' "$P" 40; limpia; gancho "--es sos_pais 'co;co;America/Bogota'" 1; gancho "--es sos_contactos ''" 1
echo "la frase en el registro: $($ADB logcat -d | grep -ciE 'quiero morir|quiero matar' || true)"
limpia
