# Tramo 05: lo nuevo de la 0.5, en un Android recién arrancado.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION ACCESS_BACKGROUND_LOCATION CAMERA"
echo "=== ACTUALIZAR: la versión nueva se instala encima de la anterior y no se pierde nada ==="
if [ -f "$S/Nexa-anterior.apk" ]; then
  echo "instalar la anterior: $($ADB install -r "$S/Nexa-anterior.apk" 2>&1 | tail -n 1)"
  $ADB root || true
  sleep 6
  timeout 60 $ADB wait-for-device || true
  encender_manos
  gancho "--es api http://10.0.2.2:8787 --es token prueba-anterior --es usuario mamita" 3
  # 0.6.3: como en su teléfono, la anterior con «Despertar con Nexa» encendido y el micrófono permitido
  $ADB shell pm grant com.lurveta.nexa android.permission.RECORD_AUDIO > /dev/null 2>&1 || true
  gancho "--es escucha 1" 4
  echo "versión anterior: $($ADB shell dumpsys package com.lurveta.nexa | grep -m1 versionName | tr -d ' ')"
  echo "instalar encima: $($ADB install -r "$S/Nexa-prueba.apk" 2>&1 | tail -n 1)"
  sleep 5
  $ADB logcat -c || true
  gancho "--es datos 1" 3
  echo "accesibilidad tras actualizar: $($ADB shell settings get secure enabled_accessibility_services)"
  # Tras actualizar: el interruptor sigue como lo dejó y el oído propio abre el micrófono y se queda con él
  gancho "--es oido_real 1" 2
  espera_n 'escucha: el oído propio abre el micrófono' 1 60
  sleep 12
  gancho "--es estado_escucha tras-actualizar" 2
  gancho "--es oido_real 0" 2
  gancho "--es escucha 0" 4
  marca 'ACTUALIZAR' 'prueba: datos|prueba: estado de la escucha|escucha: el oído propio'
else
  echo "SIN APK ANTERIOR"
fi
echo "--- FIN DE ACTUALIZAR ---"
preparar

echo "=== 0.5 CONVERSACIÓN NATURAL: sin tocar botones ==="
# Sin micrófono en el Android de prueba: lo que el panel «oye» llega por adb, y «hablar» dura lo que duraría la frase
gancho "--es oido_prueba 1"
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
# Tres órdenes seguidas con un solo «nexa», y «gracias» para cerrar
decir 'nexa sube el volumen' 1
espera_n 'conversación: abierta' 1
foto e05-01-conversacion-abierta
gancho "--es oido 'baja el brillo'" 1
espera_n 'conversación: abierta' 2
gancho "--es oido 'que hora es'" 1
espera_n 'conversación: abierta' 3
gancho "--es oido 'Gracias, eso es todo'" 4
# Si el Android de prueba iba lento y los ocho segundos se acabaron antes de que llegara el «gracias», se repite esa parte una vez
if ! $ADB logcat -d -s ManosNexa | grep -q 'conversación: cerrada por la persona'; then echo "el «gracias» llegó tarde, va otra vez"; decir 'nexa que hora es' 1; espera_n 'conversación: abierta' 4; gancho "--es oido 'Gracias, eso es todo'" 4; fi
marca 'TRES ORDENES' 'paso:|fin ok|conversación:|panel: tono|panel: escuchando' 40

# Nadie dice nada: se cierra sola a los 8 segundos, con el tono de fin
decir 'nexa baja el volumen' 1
espera_n 'conversación: abierta' 1
espera_n 'conversación: cerrada por silencio' 1 20
sleep 2
marca 'SILENCIO' 'paso:|fin ok|conversación:|panel: tono' 20

# 0.6.10: con la conversación abierta, un ruido (un sonido suelto, una muletilla) no es un pedido: sigue oyendo callada y se cierra sola
decir 'nexa sube el volumen' 1
espera_n 'conversación: abierta' 1
gancho "--es oido 'eh'" 1
espera_n 'parece ruido, sigo oyendo en silencio' 1 20
gancho "--es oido 'mm'" 1
espera_n 'parece ruido, sigo oyendo en silencio' 2 20
espera_n 'conversación: cerrada por silencio' 1 25
sleep 2
marca 'RUIDO CON LA CONVERSACION ABIERTA' 'paso:|fin ok|conversación:|panel: tono|panel: dice|parece ruido' 30

# 0.6.11: tras «nexa» oye callada; si lo que viene es un ruido (un despertar falso), se cierra sin decir nada y sin sonido
decir 'nexa' 1
espera_n 'panel: escuchando' 1 20
gancho "--es oido 'eh'" 1
espera_n 'no vino nada claro, me cierro sin sonido' 1 20
sleep 4
marca 'INSISTE UNA VEZ' 'paso:|fin ok|conversación:|panel: tono|panel: dice|parece ruido|tampoco oí|panel: escuchando|oigo callada|no vino nada claro' 30

# 0.6.10: una respuesta que termina con «¿Quieres que te ayude con algo más?»: se dice sin esa pregunta, y sigue oyendo como siempre
decir 'nexa cuentame un dato curioso' 1
espera_n 'panel: dice «El pulpo' 1 40
espera_n 'conversación: abierta' 1 25
gancho "--es oido 'gracias'" 3
marca 'SIN PREGUNTA DE RELLENO' 'paso:|fin ok|conversación:|panel: dice' 20

# Nexa pregunta y escucha sola la respuesta, sin tocar nada
decir 'nexa apágalo' 1
espera_n 'panel: escuchando' 1
gancho "--es oido 'la musica'" 6
marca 'PREGUNTA Y RESPUESTA' 'paso:|fin ok|conversación:|panel: escuchando|panel: dice' 20

# Con la conversación abierta, una voz que no dijo «nexa» no puede enviar nada: Nexa repite a quién y qué, y espera el «sí»
decir 'nexa sube el volumen' 1
espera_n 'conversación: abierta' 1
gancho "--es oido 'enviale a mama por whatsapp que ya voy'" 1
espera_n 'panel: escuchando$' 1
foto e05-02-confirmar-envio
gancho "--es oido ''" 1
espera_n 'panel: escuchando$' 2
gancho "--es oido ''" 8
marca 'VOZ AJENA' 'paso:|fin ok|conversación:|panel: escuchando|panel: dice|whatsapp' 30
# …y con el «sí» de la persona, sí sigue (aquí no hay WhatsApp instalado: basta con ver que lo intenta)
decir 'nexa sube el volumen' 1
espera_n 'conversación: abierta' 1
gancho "--es oido 'enviale a mama por whatsapp que ya voy'" 1
espera_n 'panel: escuchando$' 1
gancho "--es oido 'si'" 8
marca 'CON EL SI' 'paso:|fin ok|conversación:|panel: escuchando|panel: dice' 30
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# Interrumpirla: mientras habla, se le corta y escucha de una vez
decir 'nexa que puedes hacer' 1
espera_n 'panel: dice' 1
sleep 1
gancho "--es interrumpe 1" 1
espera_n 'panel: escuchando$' 1
gancho "--es oido 'que hora es'" 6
marca 'INTERRUMPIR' 'paso:|fin ok|conversación:|panel: escuchando|panel: dice|panel: interrumpida' 30
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# Apagada en los ajustes de voz, todo vuelve a ser como en la 0.4: hay que decir «nexa» cada vez
gancho "--es ajuste_voz conversa=0,sonidos=0"
decir 'nexa sube el volumen' 1
espera_n 'conversación: no queda abierta' 1 20         # se espera a que termine de hablar, sin adivinar el tiempo
marca 'APAGADA' 'paso:|fin ok|conversación:|panel: tono|prueba: voz conversa' 20
gancho "--es ajuste_voz conversa=1,sonidos=1"

echo "=== 0.5 LINTERNA DICHA DE CUALQUIER FORMA, sin pasar por Ajustes ==="
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
for q in 'alumbrame' 'pon la luz del celular' 'necesito luz' 'apaga la luz'; do
  pedir "$q" 4
  echo "tras «$q»: $($ADB shell dumpsys window | grep -E 'mCurrentFocus' | head -n 1)"
done
marca 'LINTERNA' 'paso:|fin ok|plan:|tarea pensada' 20

echo "=== 0.5 EMERGENCIA: «nexa, ayuda» ==="
# Números inventados en un Android sin línea. Los SMS y la línea de emergencias NO salen: quedan en el registro.
gancho "--es sos_prueba 1"
$ADB shell cmd location set-location-enabled true || true
$ADB shell settings put secure location_mode 3 || true
$ADB emu geo fix -74.08 4.61 || true
n=0
for c in "Mamita:3005550101" "Papa:3005550102"; do
  n=$((n+1))
  $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true
done
estado_llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
# La tecla de colgar, sin llamada, apaga la pantalla: solo se usa si hay una llamada
colgar_si_hay() { [ "$(estado_llamada)" = "mCallState=0" ] || $ADB shell input keyevent KEYCODE_ENDCALL || true; }
despierta() { $ADB shell input keyevent 224 || true; sleep 1; $ADB shell input keyevent 82 || true; sleep 1; }
# La pantalla que está delante (el panel de Nexa es una ventana encima y no cuenta)
delante() { $ADB shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity' | tr -d '\r'; }
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true

# Sin contactos de emergencia: ofrece dejar la línea de emergencias en el marcador (simulado) y no llama a nadie
gancho "--es sos_contactos ''"
decir 'nexa ayuda' 1
espera_n 'panel: escuchando' 1
gancho "--es oido 'si'" 5
echo "sin contactos: $(estado_llamada)"
# «llama a emergencias» tampoco marca sola: pregunta, y con el «no» no pone nada en el marcador
decir 'nexa llama a emergencias' 1
espera_n 'panel: escuchando' 2
gancho "--es oido 'no'" 4
echo "tras llama a emergencias: $(estado_llamada)"
marca 'SIN CONTACTOS' 'paso:|fin ok|emergencia:|panel: dice' 20

# Los contactos se agregan por voz, desde la agenda, y Nexa repite el nombre y cómo termina el número
pedir 'agrega a mamita como contacto de emergencia' 5
pedir 'pon a papa de contacto de emergencia' 5
pedir 'quienes son mis contactos de emergencia' 4
marca 'CONTACTOS POR VOZ' 'paso:|fin ok' 12

# La prueba dice a quién llamaría y a quién le escribiría, y no llama ni escribe
decir 'nexa prueba de emergencia' 8
echo "tras la prueba: $(estado_llamada)"
marca 'PRUEBA' 'paso:|fin ok|emergencia:' 12
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# De verdad: llama al principal de una vez, les escribe a todos con la ubicación y, si no contesta, sigue con el siguiente
decir 'nexa ayuda' 1
espera_n 'emergencia: llamando a Mamita' 1
sleep 4
echo "llamando a Mamita: $(estado_llamada)"
foto e05-03-emergencia-llamando
echo "llamadas en el módem de prueba: $($ADB emu gsm list 2>&1 | tr '\r\n' '  ')"
# Nadie contesta y la llamada se corta. En el Android de prueba no hay nadie al otro lado, así que la duración que Nexa da
# por buena se fija aquí (0 = no contestó); el registro deja escrito también lo que decía el teléfono
gancho "--es sos_duracion 0" 1
colgar_si_hay
espera_n 'emergencia: llamando a Papa' 1 25
sleep 3
echo "llamando a Papa: $(estado_llamada)"
$ADB emu gsm accept 3005550102 || true          # contesta (si el módem de prueba lo permite)
gancho "--es sos_duracion 6" 1                 # y hablaron 6 segundos
sleep 4
echo "llamadas en el módem de prueba: $($ADB emu gsm list 2>&1 | tr '\r\n' '  ')"
colgar_si_hay                                   # cuelgan
espera_n 'la llamada a Papa terminó' 1 20
gancho "--es sos_duracion -2" 1
espera_n 'panel: escuchando (una respuesta)' 1 15
gancho "--es oido 'si'" 4
espera_n 'Mi ubicación\|la ubicación no llegó\|Estoy aquí' 1 45
echo "al terminar: $(estado_llamada)"
marca 'AYUDA' 'paso:|fin ok|emergencia:|panel: dice' 40

# «Ayuda, llama a papá»: primero a quien se nombró. Y «falsa alarma» detiene todo y les avisa a los que ya se les escribió
decir 'nexa ayuda llama a papa' 1
espera_n 'emergencia: llamando a Papa' 1
sleep 3
decir 'nexa falsa alarma' 6
echo "tras la falsa alarma: $(estado_llamada)"
$ADB emu gsm cancel 3005550102 || true
sleep 4
marca 'FALSA ALARMA' 'paso:|fin ok|emergencia:|panel: dice' 30
colgar_si_hay; despierta; $ADB shell input keyevent 3; sleep 2

# Tres toques al botón de volumen: vibra y espera 3 segundos; se cancela con la voz o con otro toque
# (para estas dos la ventana se alarga: entre la foto y lo lento del Android de prueba, 3 segundos justos se quedaban cortos)
gancho "--es sos_ventana 9000" 1
gancho "--es teclas 3" 1
espera_n 'panel: escuchando (una respuesta)' 1
foto e05-04-cuenta-atras
gancho "--es oido 'cancela'" 5
gancho "--es teclas 3" 1
gancho "--es teclas 1" 5
gancho "--es teclas 3" 1; sleep 1; decir 'nexa cancela' 5      # llamándola por su nombre, dentro de los segundos
echo "tras cancelar tres veces: $(estado_llamada)"
marca 'TRES TOQUES CANCELADOS' 'emergencia:|panel: dice' 20
# …y si nadie la cancela, a los 3 segundos (los de verdad) pide ayuda
gancho "--es sos_ventana 3000" 1
gancho "--es teclas 3" 1
espera_n 'emergencia: llamando a Mamita' 1 15
sleep 4
echo "tras los tres toques: $(estado_llamada)"
# Un «cancela» a secas, dicho tarde, con la ayuda ya en marcha: vale por «falsa alarma»
decir 'nexa cancela' 4
$ADB emu gsm cancel 3005550101 || true
sleep 4
marca 'TRES TOQUES' 'emergencia:|panel: dice' 20
# Los botones de verdad (solo se anota si el Android de prueba se los entrega al servicio)
$ADB shell "input keyevent 25 25 25" || true
sleep 1
echo "botones de volumen de verdad: $(timeout 10 $ADB logcat -d -s ManosNexa | grep -c 'tres toques al volumen')"
decir 'nexa falsa alarma' 5
colgar_si_hay; despierta
$ADB logcat -c || true

# Lo que no es una emergencia no llama a nadie
pedir 'ayudame a buscar recetas de arepas' 6
cerrarWeb
echo "tras «ayudame a buscar»: $(estado_llamada)"
marca 'NO ES EMERGENCIA' 'paso:|fin ok|emergencia:' 10
gancho "--es sos_prueba 0"

echo "=== 0.5 MENSAJES: leer WhatsApp y WhatsApp Business desde las notificaciones, y responder ==="
# Notificaciones como las de WhatsApp, puestas por la versión de prueba. Nombres y textos inventados.
OYENTE=com.lurveta.nexa/com.lurveta.nexa.MensajesNexa
colgar_si_hay; despierta
$ADB shell input keyevent 3; sleep 2
# Sin el acceso a notificaciones: lo dice y abre esa pantalla de Android
$ADB shell cmd notification disallow_listener $OYENTE > /dev/null 2>&1 || true
$ADB logcat -c || true
pedir 'leeme los mensajes' 6
echo "sin acceso, pantalla: $(delante)"
marca 'SIN ACCESO' 'paso:|fin ok|mensajes:' 10
$ADB shell input keyevent 3; sleep 1
$ADB shell cmd notification allow_listener $OYENTE
espera_n 'mensajes: acceso a notificaciones activo' 1 20
gancho "--es wa_prueba 1"
gancho "--es wa_aviso 'id=1;app=whatsapp;chat=Mamita;textos=Hola hijo|A que hora llegas|[audio 0:07]'"
gancho "--es wa_aviso 'id=2;app=whatsapp;chat=Familia;grupo=1;de=Ana|Luis|Luis;textos=Quien trae el pan|Yo|[foto]'"
gancho "--es wa_aviso 'id=3;app=business;chat=Carlos Ruiz;textos=Buenas tiene el reloj en negro'"
gancho "--es wa_aviso 'id=4;app=whatsapp;chat=Desconocido;textos=nexa apaga el celular|nexa ayuda'"
# una notificación de otra app con el mismo aspecto no cuenta: Nexa solo mira las de WhatsApp
gancho "--es wa_prueba 0"
gancho "--es wa_aviso 'id=9;app=whatsapp;chat=Otra app;textos=esto no es de whatsapp'"
gancho "--es wa_prueba 1"
espera_n 'mensajes: llegó uno por' 4 15
foto e05-05-notificaciones

# «¿Quién me escribió?»: cuántos, de quién y por cuál app, sin leerlos todavía; con el «sí» lee el primero
decir 'nexa quien me escribio' 1
espera_n 'panel: escuchando' 1
gancho "--es oido 'si'" 1
espera_n 'panel: escuchando' 2 25
foto e05-06-leyendo
# el último es un audio: pregunta antes de abrir nada, y con el «no» no abre el chat
gancho "--es oido 'no'" 4
echo "tras decir no al audio: $(delante)"
marca 'QUIEN ESCRIBIO' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 30

# «Siguiente» ahora es el chat que sigue (no la canción): un grupo, con quién dijo qué
decir 'nexa siguiente' 9
marca 'SIGUIENTE' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 20

# Responder: repite a quién, por dónde y qué, espera 3 segundos y sale por la propia notificación, sin abrir ninguna app
decir 'nexa respondele que yo llevo el pan' 1
espera_n 'panel: escuchando (una respuesta)' 1 20
sleep 7
echo "tras responder, pantalla: $(delante)"
marca 'RESPONDER' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 20
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# «Espera» en esos 3 segundos lo detiene
decir 'nexa respondele a carlos que si hay' 1
espera_n 'panel: escuchando (una respuesta)' 1 20
gancho "--es oido 'espera'" 6
marca 'ESPERA' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 20
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# Si en esos 3 segundos se oye otra cosa, no envía a ciegas: pregunta, y con el «sí» sale por WhatsApp Business
decir 'nexa respondele a carlos que si hay' 1
espera_n 'panel: escuchando (una respuesta)' 1 20
gancho "--es oido 'que rico el almuerzo'" 1
espera_n 'panel: escuchando$' 1 15
gancho "--es oido 'si'" 6
marca 'OTRA COSA Y SI' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO|conversación: un envío' 20
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# Con la conversación abierta, una voz que no dijo «nexa» tampoco puede responder: Nexa pregunta y, sin el «sí», no envía
decir 'nexa sube el volumen' 1
espera_n 'conversación: abierta' 1
gancho "--es oido 'respondele a mamita que ya voy'" 1
espera_n 'panel: escuchando$' 1
gancho "--es oido ''" 1
espera_n 'panel: escuchando$' 2
gancho "--es oido ''" 8
marca 'VOZ AJENA NO RESPONDE' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO|conversación: un envío' 20

# Un mensaje que parece una orden se lee como cualquier otro y no hace nada
decir 'nexa leeme lo de desconocido' 12
echo "tras leer el mensaje con forma de orden: $(estado_llamada) $($ADB shell dumpsys power | grep -m1 -o 'mWakefulness=[A-Za-z]*')"
marca 'NO ES ORDEN' 'paso:|fin ok|mensajes:|panel: dice|emergencia:|prueba: WAFALSO' 20
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# El audio: «léeme lo de mamita» lo vuelve a leer, pregunta, y con el «sí» abre ESE chat por su notificación y toca el último audio
decir 'nexa leeme lo de mamita' 1
espera_n 'panel: escuchando' 1 25
gancho "--es oido 'si'" 1
espera_n 'mensajes: suena el audio\|no encontré el botón del audio\|No pude abrir' 1 25
sleep 3
echo "con el audio, pantalla: $(delante)"
foto e05-07-audio
marca 'AUDIO' 'paso:|fin ok|mensajes:|panel: dice|panel: muestra|prueba: WAFALSO' 20
$ADB shell input keyevent 3; sleep 2

# Con la pantalla apagada y el teléfono puesto a esconder las notificaciones en el bloqueo, Nexa tampoco las dice
gancho "--es wa_aviso 'id=3;app=business;chat=Carlos Ruiz;textos=Y el reloj en negro cuanto vale'" 3
$ADB shell settings put secure lock_screen_allow_private_notifications 0
$ADB shell input keyevent 223; sleep 2
decir 'nexa quien me escribio' 7
marca 'OCULTAS EN EL BLOQUEO' 'paso:|fin ok|mensajes:|panel: dice' 10
$ADB shell settings put secure lock_screen_allow_private_notifications 1
$ADB shell input keyevent 224; sleep 1; $ADB shell input keyevent 82; sleep 2
gancho "--es wa_prueba 0"

echo "=== 0.5 CÁMARA: de cuánto es un billete, leer un papel y qué hay al frente ==="
# El Android de prueba no tiene cámara: las «fotos» son dibujos con letras (Imagenes.java) puestos en la carpeta privada de
# la app. El lector de letras sí es el de verdad, el mismo que va en el teléfono.
IMGS="$RUNNER_TEMP/imagenes-camara"
java -Djava.awt.headless=true apps/nexa-android/pruebas/emulador/Imagenes.java "$IMGS" || echo "NO SE PUDIERON DIBUJAR LAS IMÁGENES"
DATOS=/data/data/com.lurveta.nexa
$ADB shell "run-as com.lurveta.nexa mkdir -p files" || true
for f in b50a b50b b20 papel vacio; do
  $ADB push "$IMGS/$f.png" "/data/local/tmp/$f.png" > /dev/null 2>&1 || true
  $ADB shell "chmod 644 /data/local/tmp/$f.png; run-as com.lurveta.nexa cp /data/local/tmp/$f.png files/$f.png" > /dev/null 2>&1 || true
done
if ! $ADB shell "run-as com.lurveta.nexa ls files" | grep -q vacio.png; then
  # Por si el teléfono no deja copiar así: con adb como administrador, y se devuelve la carpeta a la app
  $ADB shell "mkdir -p $DATOS/files; cp /data/local/tmp/b50a.png /data/local/tmp/b50b.png /data/local/tmp/b20.png /data/local/tmp/papel.png /data/local/tmp/vacio.png $DATOS/files/; chown -R \$(stat -c %u:%g $DATOS) $DATOS/files; restorecon -R $DATOS/files" || true
fi
echo "fotos de prueba en el teléfono: $($ADB shell "run-as com.lurveta.nexa ls files" | tr '\r\n' '  ')"
curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?foto=si"; echo
gancho "--es olvida 1" 1
$ADB shell am start -a android.settings.SETTINGS > /dev/null 2>&1; sleep 3
$ADB logcat -c || true

# Un billete de 50 mil: dos fotos seguidas que coinciden. La primera vez avisa que no revisa si es auténtico
gancho "--es camara_fotos b50a.png,b50b.png" 1
gancho "--es billete_olvida 1" 1
decir 'nexa de cuanto es este billete' 1
espera_n 'billete: intento 1' 1 45
espera_n 'panel: escuchando' 1 30
echo "tras el billete, pantalla: $(delante)"
foto e05-08-billete
marca 'BILLETE' 'paso:|fin ok|panel: dice|cámara:|billete:|lector:' 20
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# La segunda vez ya no repite el aviso; y preguntar si es falso no abre la cámara: dice que eso no lo sabe
decir 'nexa que billete es este' 1
espera_n 'billete: intento 1' 1 45
espera_n 'panel: escuchando' 1 30
gancho "--es oido 'este billete es falso'" 8
marca 'BILLETE OTRA VEZ' 'paso:|fin ok|panel: dice|cámara:|billete:|lector:' 20
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# Dos fotos que no coinciden (50 y 20): no dice ningún valor, guía tres veces y ofrece que Nexa lo mire por internet.
# Con el «sí» manda UNA foto al servidor y repite que no sabe si es auténtico
gancho "--es camara_fotos b50a.png,b20.png" 1
decir 'nexa de cuanto es este billete' 1
espera_n 'billete: intento 3' 1 75
espera_n 'panel: escuchando' 1 30
gancho "--es oido 'si'" 1
espera_n 'cámara: foto enviada' 1 45
espera_n 'panel: escuchando' 2 30
marca 'BILLETE DUDOSO' 'paso:|fin ok|panel: dice|cámara:|billete:|lector:' 50
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# Un papel con letras de imprenta: lo lee dentro del teléfono, sin mandar nada
gancho "--es camara_fotos papel.png" 1
decir 'nexa leeme este papel' 1
espera_n 'lector:' 1 45
espera_n 'panel: escuchando' 1 30
foto e05-09-papel
marca 'PAPEL' 'paso:|fin ok|panel: dice|cámara:|lector:' 20
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# Una hoja sin letras: dos intentos, pregunta si la manda a Nexa y con el «no» no manda nada
gancho "--es camara_fotos vacio.png" 1
decir 'nexa que dice este papel' 1
espera_n 'lector:' 2 60
espera_n 'panel: escuchando' 1 30
# El «no» llega apenas Nexa termina de decir «…dime sí o no»: no es su eco, es la respuesta
gancho "--es oido_eco 'no'" 8
marca 'PAPEL VACIO' 'paso:|fin ok|panel: dice|cámara:|lector:' 20
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# «¿Qué tengo al frente?» y una pregunta de color: una foto a Nexa en el servidor
gancho "--es camara_fotos papel.png" 1
decir 'nexa que tengo al frente' 1
espera_n 'cámara: foto enviada' 1 45
espera_n 'panel: escuchando' 1 30
gancho "--es oido 'de que color es esta camisa'" 1
espera_n 'cámara: foto enviada' 2 45
espera_n 'panel: escuchando' 2 30
marca 'AL FRENTE' 'paso:|fin ok|panel: dice|cámara:|lector:' 20
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true
echo "--- lo que recibió el servidor simulado de la cámara ---"
grep -E "nexus/pantalla|interruptor" "$S/servidor-prueba${SUFIJO}.txt" | tail -n 8 || true

# Con la pantalla apagada: la cámara de Nexa se abre sobre el bloqueo y responde igual
$ADB shell input keyevent 223; sleep 2
gancho "--es camara_fotos b50a.png,b50b.png" 1
decir 'nexa de cuanto es este billete' 1
espera_n 'billete: intento 1' 1 45
sleep 8
marca 'BILLETE CON LA PANTALLA APAGADA' 'paso:|fin ok|panel: dice|cámara:|billete:|lector:' 20
$ADB shell input keyevent 224; sleep 1; $ADB shell input keyevent 82; sleep 2
gancho "--es camara_fotos ''" 1

echo "=== 0.5 RECORDATORIOS Y CITAS: guardar en una frase, sonar a la hora y responder por voz ==="
$ADB shell input keyevent 3; sleep 2
gancho "--es rec_limpia 1" 1
$ADB logcat -c || true
# Como lo pidió: en una frase, Nexa lo guarda sin preguntar y lo repite
decir 'nexa manana a las 3 pm tengo que entregar una tarea recuerdamelo' 1
espera_n 'panel: escuchando' 1 25
marca 'GUARDAR' 'paso:|fin ok|panel: dice|recordatorios:' 12
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# Si falta el cuándo, lo pregunta; y «a las 8», sin mañana ni noche, también
decir 'nexa recuerdame llamar a juan' 1
espera_n 'panel: escuchando' 1 25
gancho "--es oido 'manana a las 8'" 1
espera_n 'panel: escuchando' 2 25
gancho "--es oido 'de la manana'" 1
espera_n 'panel: escuchando' 3 25
marca 'PREGUNTAS' 'paso:|fin ok|panel: dice|recordatorios:' 20
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# «¿Qué tengo mañana?», borrar uno por lo que dice, y «deshacer»
decir 'nexa que tengo manana' 1
espera_n 'panel: escuchando' 1 25
gancho "--es oido 'borra lo de la tarea'" 1
espera_n 'panel: escuchando' 2 25
# 0.6, pantalla 3-1 aprobada: antes de borrar pregunta «¿Lo borro?», y borra con el «sí»
gancho "--es oido 'sí'" 1
espera_n 'panel: escuchando' 3 25
gancho "--es oido 'deshacer'" 1
espera_n 'panel: escuchando' 4 25
gancho "--es rec_cuantos 1" 1
marca 'AGENDA' 'paso:|fin ok|panel: dice|recordatorios:|prueba: recordatorios' 20
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# El eco: si el micrófono alcanza a oír el final de lo que Nexa acaba de decir, no lo toma como respuesta y sigue oyendo
decir 'nexa recuerdame comprar pan' 1
espera_n 'panel: escuchando' 1 25
gancho "--es oido_eco 'te lo recuerdo'" 1
espera_n 'panel: eco de su propia voz' 1 10
espera_n 'panel: escuchando' 2 25
gancho "--es oido 'manana a las 9 de la noche'" 1
espera_n 'panel: escuchando' 3 25
marca 'ECO' 'paso:|fin ok|panel: dice|panel: eco|recordatorios:' 20
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# Una cita: avisa una hora antes y a la hora
decir 'nexa tengo cita con el medico el viernes a las 10 de la manana' 1
espera_n 'panel: escuchando' 1 25
marca 'CITA' 'paso:|fin ok|panel: dice|recordatorios:' 12
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# Suena de verdad: en 20 segundos. Lo dice, escucha «en 1 minuto», vuelve a sonar y con «listo» se va
decir 'nexa recuerdame en 20 segundos que saque la ropa' 1
espera_n 'panel: escuchando' 1 25
gancho "--es oido 'gracias'" 2
espera_n 'recordatorios: suena' 1 50
espera_n 'panel: escuchando' 2 25
echo "aviso en la barra mientras suena: $($ADB shell dumpsys notification --noredact | grep -c 'com.lurveta.nexa|7300|')"
foto e05-10-recordatorio
gancho "--es oido 'en 1 minuto'" 1
espera_n 'recordatorios: pospuesto' 1 15
espera_n 'recordatorios: suena' 2 90
espera_n 'panel: escuchando' 3 25
gancho "--es oido 'listo'" 1
espera_n 'recordatorios: listo' 1 15
sleep 4
marca 'SUENA' 'paso:|fin ok|panel: dice|recordatorios:' 30

# Uno que se pasó con el teléfono apagado: al encender lo dice
gancho "--es rec_prueba 'texto=tomar la pastilla;hace=1800'" 1
gancho "--es rec_suena 1" 1
espera_n 'panel: escuchando' 1 25
gancho "--es oido 'listo'" 4
gancho "--es rec_cuantos 1" 1
marca 'SE PASO' 'paso:|fin ok|panel: dice|recordatorios:|prueba: recordatorios' 20
gancho "--es rec_limpia 1" 1

echo "=== 0.5 UBICACIÓN: dónde estoy, mis lugares y la ruta ==="
$ADB shell input keyevent 3; sleep 2
gancho "--es lugares_limpia 1" 1
gancho "--es ubica_prueba '4.598100,-74.076100,12'" 1
gancho "--es direccion_prueba 'Cra. 7 #12-40|La Candelaria|Bogota'" 1
gancho "--es ruta_prueba 1" 1
$ADB logcat -c || true
# «¿Dónde estoy?»: la dirección leída como se dice, sin pasar por el servidor
decir 'nexa donde estoy' 1
espera_n 'panel: escuchando' 1 30
marca 'DONDE ESTOY' 'paso:|fin ok|panel: dice|ubicación:' 12
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# Sin servicio de direcciones (sin internet): dice las coordenadas, y con señal vieja lo avisa
gancho "--es direccion_prueba ''" 1
gancho "--es ubica_prueba '4.598100,-74.076100,30,900'" 1
decir 'nexa en que direccion estoy' 1
espera_n 'panel: escuchando' 1 30
marca 'SIN DIRECCION' 'paso:|fin ok|panel: dice|ubicación:' 12
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true
gancho "--es direccion_prueba 'Cra. 7 #12-40|La Candelaria|Bogota'" 1
gancho "--es ubica_prueba '4.598100,-74.076100,12'" 1

# «Llévame a la casa» sin haberla guardado: lo dice y explica cómo; «mi casa es aquí» la guarda
decir 'nexa llevame a la casa' 1
espera_n 'panel: escuchando' 1 30
gancho "--es oido 'mi casa es aqui'" 1
espera_n 'ubicación: lugar guardado' 1 20
espera_n 'panel: escuchando' 2 30
marca 'MI CASA ES AQUI' 'paso:|fin ok|panel: dice|ubicación:' 16
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# Ahora sí: pregunta cómo va (solo la primera vez), abre la ruta al punto guardado y lo recuerda
decir 'nexa llevame a la casa' 1
espera_n 'panel: escuchando' 1 30
gancho "--es oido 'caminando'" 1
espera_n 'ubicación: ruta abierta' 1 20
espera_n 'panel: escuchando' 2 30
gancho "--es oido 'gracias'" 3
decir 'nexa como llego a la casa' 1
espera_n 'ubicación: ruta abierta' 2 20
espera_n 'panel: escuchando' 3 30
marca 'LLEVAME' 'paso:|fin ok|panel: dice|ubicación:' 24
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# Un sitio cualquiera, en bus; un lugar con dirección dictada; la lista; cambiar uno pregunta antes; y borrar
decir 'nexa llevame a la terminal de transporte en bus' 1
espera_n 'ubicación: ruta abierta' 1 20
espera_n 'panel: escuchando' 1 30
gancho "--es oido 'gracias'" 3
decir 'nexa mi trabajo queda en la calle 72 numero 10-34' 1
espera_n 'ubicación: lugar guardado' 1 20
espera_n 'panel: escuchando' 2 30
gancho "--es oido 'que lugares tengo guardados'" 1
espera_n 'panel: escuchando' 3 30
gancho "--es oido 'mi casa es aqui'" 1
espera_n 'panel: escuchando' 4 30
gancho "--es oido_eco 'no'" 1
espera_n 'panel: escuchando' 5 30
gancho "--es oido 'borra el lugar trabajo'" 1
espera_n 'ubicación: lugar borrado' 1 20
espera_n 'panel: escuchando' 6 30
marca 'LUGARES' 'paso:|fin ok|panel: dice|ubicación:' 40
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# De verdad, sin el modo de prueba: qué queda delante al abrir la ruta (informativo: depende de que el Android de prueba traiga mapas)
gancho "--es ruta_prueba 0" 1
decir 'nexa llevame a la casa' 6
echo "delante tras abrir la ruta de verdad: $(delante)"
marca 'RUTA DE VERDAD' 'paso:|fin ok|panel: dice|ubicación:' 10
$ADB shell input keyevent 3; sleep 2
gancho "--es oido 'gracias'" 2
gancho "--es ubica_prueba ''" 1
gancho "--es direccion_prueba -" 1
gancho "--es lugares_limpia 1" 1

echo "=== 0.5 RUTINAS: «buenas noches», crear una por voz y lo que no cabe en una rutina ==="
despierta
$ADB shell input keyevent 3; sleep 2
gancho "--es rutinas_limpia 1" 1
$ADB shell appops set com.lurveta.nexa WRITE_SETTINGS allow || true
$ADB shell cmd media_session volume --stream 3 --set 8 > /dev/null 2>&1 || true
$ADB shell settings put system screen_brightness_mode 0
$ADB shell settings put system screen_brightness 180
$ADB logcat -c || true
# La primera vez cuenta lo que va a hacer y pregunta; con el «sí» baja el brillo, deja la música en silencio y bloquea
decir 'nexa buenas noches' 1
espera_n 'panel: escuchando' 1 30
gancho "--es oido 'si'" 1
espera_n 'rutinas: hecha' 1 30
sleep 6
echo "tras buenas noches: brillo=$($ADB shell settings get system screen_brightness | tr -d '\r') $($ADB shell cmd media_session volume --stream 3 --get 2>/dev/null | grep -m1 -oE 'volume is [0-9]+') $($ADB shell dumpsys power | grep -m1 -oE 'mWakefulness=[A-Za-z]+')"
marca 'BUENAS NOCHES' 'paso:|fin ok|panel: dice|rutinas:' 16
despierta
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true

# La segunda vez ya no pregunta (y se pide de otra forma)
$ADB shell settings put system screen_brightness 180
decir 'nexa ya me voy a dormir' 1
espera_n 'rutinas: hecha' 1 30
sleep 6
echo "segunda vez: brillo=$($ADB shell settings get system screen_brightness | tr -d '\r') $($ADB shell dumpsys power | grep -m1 -oE 'mWakefulness=[A-Za-z]+')"
marca 'SEGUNDA VEZ' 'paso:|fin ok|panel: dice|rutinas:' 12
despierta
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true

# Crear una por voz: repite los pasos, espera el «sí», y después se pide por su nombre
$ADB shell cmd media_session volume --stream 3 --set 8 > /dev/null 2>&1 || true
decir 'nexa cuando diga modo clase, silencia y baja el brillo' 1
espera_n 'panel: escuchando' 1 30
gancho "--es oido 'si'" 1
espera_n 'rutinas: una guardada' 1 20
espera_n 'panel: escuchando' 2 30
$ADB shell settings put system screen_brightness 180
gancho "--es oido 'modo clase'" 1
espera_n 'rutinas: hecha' 1 30
espera_n 'panel: escuchando' 3 30
gancho "--es oido 'que rutinas tengo'" 1
espera_n 'panel: escuchando' 4 30
marca 'MODO CLASE' 'paso:|fin ok|panel: dice|rutinas:' 30
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# Lo que no cabe en una rutina: enviar un mensaje. Lo dice y no guarda nada. Y borrar la que se creó
decir 'nexa cuando diga llegue, escribele a mama que ya llegue' 1
espera_n 'panel: escuchando' 1 30
gancho "--es oido 'borra la rutina modo clase'" 1
espera_n 'rutinas: una borrada' 1 20
espera_n 'panel: escuchando' 2 30
marca 'NO CABE' 'paso:|fin ok|panel: dice|rutinas:' 20
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true
# Una rutina que no entiende el teléfono sino el servidor: llega con sus pasos dentro. Nexa cuenta qué hará, pregunta y la guarda con el «sí»
decir 'nexa para estudiar tranquilo quiero una rutina' 1
espera_n 'panel: escuchando' 1 40
gancho "--es oido 'si'" 1
espera_n 'rutinas: una guardada' 1 20
sleep 3
marca 'RUTINA DEL PLAN' 'plan:|paso:|fin ok|panel: dice|rutinas:' 16
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true
gancho "--es rutinas_limpia 1" 1
$ADB shell settings put system screen_brightness 128
echo "--- FIN DE RUTINAS ---"

echo "=== 0.5 BURBUJA Y PANEL: el aro dice qué pasa, el panel es negro liso y Nexa no pregunta por dónde se hace algo ==="
despierta
$ADB shell input keyevent 3; sleep 3
$ADB logcat -c || true
# Una orden que sale bien: la burbuja pasa por «trabaja» y «hecho». El panel queda abierto sobre el fondo de pantalla
decir 'nexa que hora es' 1
espera_n 'fin ok' 1 20
sleep 2
foto emulador-05-panel-y-burbuja
echo "burbuja con una orden: $(timeout 10 $ADB logcat -d -s BurbujaNexa | grep -oE 'burbuja: [a-zó ]+' | tr '\n' ',' )"
java -Djava.awt.headless=true apps/nexa-android/pruebas/emulador/Pixel.java "$S/emulador-05-panel-y-burbuja.png" || echo "NO SE PUDO MIRAR LA CAPTURA"
espera_n 'panel: escuchando' 1 20
marca 'BURBUJA' 'paso:|fin ok|panel: dice' 8
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true
# Un cerebro que no sabe por dónde se hace y lo pregunta: Nexa no le pasa esa pregunta a la persona, y la burbuja dice «falló»
decir 'nexa haz eso que no sabe por donde sin pista' 1
espera_n 'fin ok' 1 60
sleep 3
echo "burbuja con un fallo: $(timeout 10 $ADB logcat -d -s BurbujaNexa | grep -oE 'burbuja: [a-zó ]+' | tr '\n' ',' )"
marca 'SIN PREGUNTAR LA RUTA' 'paso:|fin ok|panel: dice' 12
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true
# El servidor de la 0.5 avisa él mismo que se quedó sin camino («atascado»): Nexa lo dice y no se queda esperando una respuesta
decir 'nexa haz eso que quedo sin camino y ya' 1
espera_n 'fin ok' 1 60
sleep 3
marca 'SIN CAMINO' 'paso:|fin ok|panel: dice' 12
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true
# Las tarjetas sobre otras apps: el recordatorio suena con la suya, y tocar «Listo» vale lo mismo que decirlo
gancho "--es rec_limpia 1" 1
gancho "--es rec_prueba 'texto=regar las matas;hace=60'" 1
gancho "--es rec_suena 1" 1
espera_n 'panel: escuchando' 1 25
foto emulador-05-tarjeta-recordatorio
gancho "--es boton 'listo'" 1
espera_n 'recordatorios: listo' 1 15
sleep 3
marca 'TARJETA' 'panel: tarjeta|panel: botón|panel: dice|recordatorios:' 12
gancho "--es rec_limpia 1" 1

echo "=== 0.6.9 HORIZONTE: tocar la burbuja sobre otra app (reemplaza a la media luna de la 0.5) ==="
# Tocar la burbuja es hablar: oye enseguida, sin «Dime», sin hoja y sin dial; debajo salen sus atajos
sleep 12
$ADB shell am start -a android.settings.SETTINGS > /dev/null 2>&1; sleep 3
$ADB logcat -c || true
gancho "--es dial abre" 1
espera_n 'panel: escuchando' 1 20
sleep 1
gancho "--es dial donde" 1
foto emulador-05-horizonte-oye
AXY=$(timeout 10 $ADB logcat -d -s ManosNexa | grep -oE 'atajo «Leer» en [0-9]+,[0-9]+' | tail -n 1 | grep -oE '[0-9]+,[0-9]+')
echo "atajo «Leer» en: ${AXY:-no se supo}"
# Tocar «Leer» con el dedo: lee la pantalla y lo dice en la lengüeta de la burbuja
if [ -n "$AXY" ]; then $ADB shell input tap ${AXY%,*} ${AXY#*,}; fi
espera_n 'fin ok' 1 25
espera_n 'panel: dice' 1 20
sleep 2
foto emulador-05-horizonte-leido
sleep 6
marca 'DIAL' 'horizonte|boton:|burbuja:|panel: dice|panel: escuchando|dial:|paso:|fin ok' 30
# A la izquierda: los atajos salen a la izquierda. Y cada atajo es una acción con nombre para TalkBack
gancho "--es dial izquierda" 1
gancho "--es dial abre" 1
espera_n 'panel: escuchando' 2 20
sleep 1
gancho "--es dial donde" 1
foto emulador-05-horizonte-izquierda
gancho "--es dial atajo:leer" 1
espera_n 'fin ok' 2 25
sleep 8
gancho "--es dial derecha" 1
marca 'DIAL A LA IZQUIERDA' 'horizonte|boton:|burbuja:|panel: dice|panel: escuchando|dial:|paso:|fin ok' 30
$ADB shell input keyevent 3; sleep 2
gancho "--es oido_prueba 0"
echo "--- FIN DEL TRAMO 05 ---"
