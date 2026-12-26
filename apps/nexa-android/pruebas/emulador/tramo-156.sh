# Tramo 156 (pruebas independientes): la cámara del 05 sola: leer un billete y un papel dentro del teléfono
PERMISOS="CAMERA"
estado_llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
colgar_si_hay() { [ "$(estado_llamada)" = "mCallState=0" ] || $ADB shell input keyevent KEYCODE_ENDCALL || true; }
despierta() { $ADB shell input keyevent 224 || true; sleep 1; $ADB shell input keyevent 82 || true; sleep 1; }
delante() { $ADB shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity' | tr -d '\r'; }
preparar; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1
echo "--- OCULTAS EN EL BLOQUEO ---"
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

echo "--- FIN DEL 156 ---"
