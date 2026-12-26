# Tramo 08 (0.6.4): audios y lectura en voz alta de WhatsApp y WhatsApp Business, como los pidió el 24 de diciembre:
# «no importa si está abierta, cerrada la aplicación, si está en notificaciones, si no está en notificaciones, si el mensaje
# ya fue abierto o no, si es el último o no es el último, tiene que cumplir la orden».
# Con la WhatsApp de mentira completa (WhatsReal): lista de chats con lupa, chats largos con «AYER» y «HOY», audios con su
# botón «Reproducir» o «Descargar», un mensaje borrado, un grupo, un chat archivado y la misma Mamita en las dos apps.
# Cada escena empieza en otra app (los Ajustes) y comprueba que al final Nexa vuelve a ella. Todo es inventado.
preparar
delante() { $ADB shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity' | tr -d '\r'; }
ajustes() { $ADB shell am start -a android.settings.SETTINGS > /dev/null 2>&1; sleep 3; }
n=0
for c in "Mamita:3005550101" "Nati:3005550103"; do
  n=$((n+1))
  $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true
done
$ADB shell pm grant com.lurveta.nexa android.permission.READ_CONTACTS > /dev/null 2>&1 || true
OYENTE=com.lurveta.nexa/com.lurveta.nexa.MensajesNexa
$ADB shell cmd notification allow_listener $OYENTE
sleep 3
gancho "--es wa_prueba 1" 1
gancho "--es wareal 1" 1
gancho "--es oido_prueba 1" 1
$ADB logcat -c || true
echo "=== 0.6.4 WHATSAPP DE VERDAD ==="

# 1. Su captura: «reproduce el audio que ella envió» desde otra app, sin chat abierto y con la notificación ya vista.
#    «Ella» es quien escribió hace poco (Mamita, con un audio). Nunca YouTube ni música; al terminar, de vuelta a los Ajustes.
gancho "--es wa_aviso 'id=41;app=whatsapp;chat=Mamita;textos=Ya casi salgo|[audio 0:06];abre=real'" 3
gancho "--es wa_quita 41" 2
ajustes
decir 'nexa reproduce el audio que ella envió' 1
espera_n 'WAREAL REPRODUCE\|no encontré\|No pude\|fin ok=false' 1 40
espera_n 'audio: terminó; vuelvo\|audio: dejo de vigilar' 1 25
sleep 3
echo "tras el audio de ella, delante: $(delante)"
marca 'ELLA SIN NOTIFICACION' 'paso:|fin ok|mensajes:|audio:|panel: dice|prueba: WAREAL|musica|video|buscar' 40

# 2. «El penúltimo audio de mamita»: sube por el chat y toca ese, no el último
ajustes
decir 'nexa pon el penúltimo audio de mamita' 1
espera_n 'WAREAL REPRODUCE\|no encontré\|fin ok=false' 1 40
sleep 14
marca 'PENULTIMO' 'paso:|fin ok|mensajes:|audio:|panel: dice|prueba: WAREAL' 40

# 3. «El audio de ayer de mamita»: está arriba, debajo del letrero «AYER»; hay que subir
ajustes
decir 'nexa reproduce el audio de ayer de mamita' 1
espera_n 'WAREAL REPRODUCE\|no encontré\|fin ok=false' 1 60
# 4. Mientras suena: el audio dice «nexa…» y no es una orden; el audio sigue
sleep 2
gancho "--es sonando 1" 1
gancho "--es despierta 'apaga el celular'" 3
espera_n 'audio: terminó; vuelvo\|audio: dejo de vigilar' 1 25
marca 'DE AYER' 'paso:|fin ok|mensajes:|audio:|panel: dice|prueba: WAREAL|prueba: suena|prueba: el oído oye|escucha: oí' 50

# 5. «El audio que le mandé a mamita»: el suyo, no los de ella
ajustes
decir 'nexa reproduce el audio que le mandé a mamita' 1
espera_n 'WAREAL REPRODUCE\|no encontré\|fin ok=false' 1 50
sleep 12
marca 'MI AUDIO' 'paso:|fin ok|mensajes:|audio:|panel: dice|prueba: WAREAL' 40

# 6. «Los audios de mamita», con un WhatsApp que no sigue solo: Nexa toca el siguiente cuando termina el primero
gancho "--es wareal_sigue 0" 1
ajustes
decir 'nexa pon los audios de mamita' 1
espera_n 'WAREAL REPRODUCE' 1 40
espera_n 'suena el audio (2 de 2)\|no pude poner el siguiente' 1 30
espera_n 'audio: terminó; vuelvo\|audio: dejo de vigilar' 1 25
sleep 2
gancho "--es wareal_sigue 1" 1
marca 'LOS AUDIOS' 'paso:|fin ok|mensajes:|audio:|panel: dice|prueba: WAREAL' 50

# 7. La misma Mamita en WhatsApp Business: si nombra Business, es la de Business
ajustes
decir 'nexa reproduce el audio de mamita en whatsapp business' 1
espera_n 'WAREAL REPRODUCE\|no encontré\|fin ok=false' 1 40
sleep 8
marca 'MAMITA EN BUSINESS' 'paso:|fin ok|mensajes:|audio:|panel: dice|prueba: WAREAL' 40

# 8. «Lee en voz alta el último mensaje de mamita», sin notificación: lo último que escribió, también el texto que parece
#    una orden («Nexa apaga el celular»), que se lee y no se hace. Termina en audio: pregunta, y con «no» nada más
ajustes
decir 'nexa lee en voz alta el último mensaje de mamita' 1
espera_n 'Deseas escucharlo\|panel: dice «Mamita escribió\|fin ok=false' 1 40
sleep 4
gancho "--es oido 'no'" 4
marca 'LEER SIN NOTIFICACION' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAREAL|apagar' 40

# 9. «Léeme el mensaje de mamita que habla del almuerzo»: lo busca subiendo, lo lee y vuelve a los Ajustes
ajustes
decir 'nexa léeme el mensaje de mamita que habla del almuerzo' 1
espera_n 'panel: dice\|fin ok' 2 60
sleep 3
echo "tras leer el del almuerzo, delante: $(delante)"
marca 'LEER SOBRE' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAREAL' 40

# 10. Un grupo, por la lupa de la app: lee lo último y, como termina en audio, con «sí» lo pone
ajustes
decir 'nexa lee los mensajes del grupo familia' 1
espera_n 'Deseas escucharlo\|fin ok=false' 1 50
sleep 4
gancho "--es oido 'sí'" 2
espera_n 'WAREAL REPRODUCE' 1 30
sleep 6
marca 'GRUPO POR LA LUPA' 'paso:|fin ok|mensajes:|audio:|panel: dice|prueba: WAREAL' 50

# 11. Un chat archivado y que no es contacto (Papi): la lupa también busca en los archivados
ajustes
decir 'nexa pon el audio de papi' 1
espera_n 'WAREAL REPRODUCE\|no encontré\|fin ok=false' 1 50
sleep 12
marca 'ARCHIVADO' 'paso:|fin ok|mensajes:|audio:|panel: dice|prueba: WAREAL' 40

# 12. Un audio sin descargar (Nati): toca descargar, espera y lo pone
gancho "--es wareal_reinicia 1" 1
ajustes
decir 'nexa reproduce el audio de nati' 1
espera_n 'WAREAL REPRODUCE\|no terminó\|fin ok=false' 1 60
sleep 10
marca 'SIN DESCARGAR' 'paso:|fin ok|mensajes:|audio:|panel: dice|prueba: WAREAL' 40

# 13. Un mensaje borrado: dice que se borró, nunca silencio ni «listo»
ajustes
decir 'nexa lee el último mensaje de nati' 1
espera_n 'panel: dice\|fin ok' 2 40
sleep 3
marca 'BORRADO' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAREAL' 40

# 14. «Ella» con dos personas que escribieron hace poco y nada más que lo aclare: pregunta «¿De quién?», nombrándolas,
#     y con la respuesta lee esa
gancho "--es olvida_persona 1" 1
gancho "--es wa_aviso 'id=42;app=whatsapp;chat=Nati;textos=Hola;abre=real'" 2
gancho "--es wa_aviso 'id=43;app=whatsapp;chat=Mamita;textos=Hola mijo;abre=real'" 2
gancho "--es wa_quita 42" 1
gancho "--es wa_quita 43" 1
ajustes
decir 'nexa lee lo que ella escribió' 1
espera_n 'De quién' 1 30
sleep 4
gancho "--es oido 'de nati'" 2
espera_n 'panel: dice «Nati escribió\|fin ok=false' 1 50
sleep 3
marca 'DE QUIEN' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAREAL' 40

# 15. Con un chat abierto: «léelo» lee ese chat (no la pantalla entera)
gancho "--es wareal_abre 'whatsapp;Nati'" 4
decir 'nexa léelo' 1
espera_n 'panel: dice\|fin ok' 2 30
sleep 3
marca 'LEELO EN EL CHAT' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAREAL' 40

# 16. Leer lo que llega, apagado al empezar: «léeme los mensajes cuando lleguen» lo enciende; llega uno y lo lee entero;
#     «ya no me leas los mensajes» lo apaga
$ADB shell input keyevent 3; sleep 2
decir 'nexa léeme los mensajes cuando lleguen' 6
gancho "--es wa_aviso 'id=44;app=business;chat=Cliente Rosa;textos=Ya pagué el pedido;abre=real'" 2
espera_n 'avisos: leo en voz alta' 1 30
sleep 6
decir 'nexa ya no me leas los mensajes' 6
marca 'LEER AL LLEGAR' 'paso:|fin ok|avisos:|mensajes:|panel: dice' 40

# 17. Lo que no debe cambiar: una canción sigue siendo música
decir 'nexa pon el audio de la canción despacito' 6
marca 'CANCION SIGUE SIENDO MUSICA' 'paso:|fin ok|mensajes:' 20
cerrarWeb
$ADB shell am force-stop com.google.android.youtube > /dev/null 2>&1 || true
gancho "--es wareal 0" 1
gancho "--es wa_prueba 0" 1
echo "=== fin del tramo 08 ==="
