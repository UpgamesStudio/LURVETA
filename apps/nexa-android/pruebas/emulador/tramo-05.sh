# Tramo 05: lo nuevo de la 0.5, en un Android recién arrancado.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION ACCESS_BACKGROUND_LOCATION"
echo "=== ACTUALIZAR: la versión nueva se instala encima de la anterior y no se pierde nada ==="
if [ -f "$S/Nexa-anterior.apk" ]; then
  echo "instalar la anterior: $($ADB install -r "$S/Nexa-anterior.apk" 2>&1 | tail -n 1)"
  $ADB root || true
  sleep 6
  timeout 60 $ADB wait-for-device || true
  encender_manos
  gancho "--es api http://10.0.2.2:8787 --es token prueba-anterior --es usuario mamita" 3
  echo "instalar encima: $($ADB install -r "$S/Nexa-prueba.apk" 2>&1 | tail -n 1)"
  sleep 5
  $ADB logcat -c || true
  gancho "--es datos 1" 3
  echo "accesibilidad tras actualizar: $($ADB shell settings get secure enabled_accessibility_services)"
  marca 'ACTUALIZAR' 'prueba: datos'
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
marca 'TRES ORDENES' 'paso:|fin ok|conversación:|panel: tono|panel: escuchando' 40

# Nadie dice nada: se cierra sola a los 8 segundos, con el tono de fin
decir 'nexa baja el volumen' 1
espera_n 'conversación: abierta' 1
espera_n 'conversación: cerrada por silencio' 1 20
sleep 2
marca 'SILENCIO' 'paso:|fin ok|conversación:|panel: tono' 20

# Nexa pregunta y escucha sola la respuesta, sin tocar nada
decir 'nexa apaga' 1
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
decir 'nexa sube el volumen' 9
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
$ADB emu gsm cancel 3005550101 || true          # no contestó
espera_n 'emergencia: llamando a Papa' 1 25
sleep 3
echo "llamando a Papa: $(estado_llamada)"
$ADB emu gsm accept 3005550102 || true          # contesta
sleep 5
$ADB emu gsm cancel 3005550102 || true          # y cuelgan
espera_n 'la llamada a Papa terminó' 1 20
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
$ADB shell input keyevent KEYCODE_ENDCALL || true; $ADB shell input keyevent 3; sleep 2

# Tres toques al botón de volumen: vibra y espera 3 segundos; se cancela con la voz o con otro toque
gancho "--es teclas 3" 1
espera_n 'panel: escuchando (una respuesta)' 1
foto e05-04-cuenta-atras
gancho "--es oido 'cancela'" 5
gancho "--es teclas 3" 1
gancho "--es teclas 1" 5
echo "tras cancelar dos veces: $(estado_llamada)"
marca 'TRES TOQUES CANCELADOS' 'emergencia:|panel: dice' 20
# …y si nadie la cancela, a los 3 segundos pide ayuda
gancho "--es teclas 3" 1
espera_n 'emergencia: llamando a Mamita' 1 15
sleep 4
echo "tras los tres toques: $(estado_llamada)"
decir 'nexa falsa alarma' 4
$ADB emu gsm cancel 3005550101 || true
sleep 4
marca 'TRES TOQUES' 'emergencia:|panel: dice' 20
# Los botones de verdad (solo se anota si el Android de prueba se los entrega al servicio)
$ADB shell "input keyevent 25 25 25" || true
sleep 1
echo "botones de volumen de verdad: $(timeout 10 $ADB logcat -d -s ManosNexa | grep -c 'tres toques al volumen')"
decir 'nexa falsa alarma' 5
$ADB shell input keyevent KEYCODE_ENDCALL || true
$ADB logcat -c || true

# Lo que no es una emergencia no llama a nadie
pedir 'ayudame a buscar recetas de arepas' 6
cerrarWeb
echo "tras «ayudame a buscar»: $(estado_llamada)"
marca 'NO ES EMERGENCIA' 'paso:|fin ok|emergencia:' 10
gancho "--es sos_prueba 0"
gancho "--es oido_prueba 0"
echo "--- FIN DEL TRAMO 05 ---"
