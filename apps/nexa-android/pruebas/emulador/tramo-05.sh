# Tramo 05: lo nuevo de la 0.5, en un Android recién arrancado.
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
gancho "--es oido_prueba 0"
echo "--- FIN DEL TRAMO 05 ---"
