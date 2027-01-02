# Tramo 52 (0.7): cuando Nexa pregunta sola (una rutina, o «¿es tu carro?»), muestra los botones y oye la respuesta sin que haya que decir «nexa».
# Sin respuesta no hace nada, a oscuras no abre el micrófono, y un «sí» a otra cosa no cuenta. El 53 es este mismo en la versión pública.
PERMISOS="ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION"
preparar
P='paso:|fin ok|panel:|conversación:|callada:|candado|automáticas:|programada:|prueba: (automática|estado)'
# Intentar el mensaje: este Android no trae WhatsApp, así que un intento de verdad termina en «No encontré WhatsApp en este teléfono»
ENVIA='paso: whatsapp\|enviado y comprobado\|paso: No encontré WhatsApp en este teléfono'
$ADB shell pm grant $QUIEN android.permission.ACCESS_BACKGROUND_LOCATION > /dev/null 2>&1 || true
veces() { $ADB logcat -d -s ManosNexa | grep -c "$1"; }
calla() { gancho "--es oido 'gracias'" 3; }
bt() { gancho "--es auto_audio 'bluetooth|$1|$2'" 1; }
# oye_tras 'pregunta': la dice, y al terminar abre el micrófono ella sola; deja escrito cuántas veces pasó en ese orden
oye_tras() { espera_n "panel: dice «$1" 1 30; for i in $(seq 1 15); do [ "$(tras "$1")" -ge 1 ] && break; sleep 1; done; echo "oye tras preguntar: $(tras "$1")"; }
tras() { $ADB logcat -d -s ManosNexa | awk -v q="$1" 'index($0,"panel: dice «" q){v=1} v&&index($0,"panel: escuchando"){n++; v=0} END{print n+0}'; }
rutina_carro() { gancho "--es auto_borrar 1" 1; decir 'nexa cuando me suba al carro sube el brillo' 1; espera_n '¿La guardo' 1 25; espera_n 'panel: escuchando' 1 20; gancho "--es oido 'sí'" 1; espera_n 'panel: dice «Listo, la guardé' 1 25
  veces 'panel: dice «Listo, la guardé' | grep -qx 0 && { echo "la rutina del carro no quedó guardada:"; $ADB logcat -d -s ManosNexa | tail -n 25 | cut -c1-200; }
  calla; $ADB logcat -c || true; }
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; $ADB shell settings put system screen_brightness_mode 0; $ADB shell settings put system screen_brightness 60
$ADB shell input keyevent 3; sleep 2; rutina_carro
echo "=== PREGUNTA SOLA ==="

# 1. El carro: pregunta, se ven los botones, oye el «sí» y arranca lo que se le pidió
bt 'Toyota Corolla' 1; oye_tras 'Se conectó «Toyota Corolla». ¿Es tu carro'; sleep 1; foto e52-1-carro
gancho "--es oido 'sí'" 1; espera_n 'programada: la hago ahora' 1 45; sleep 3; echo "brillo: $($ADB shell settings get system screen_brightness | tr -d '\r')"
marca 'EL SI' "$P" 90
# 2. Nadie contesta: deja la hoja un rato, no oye más y no hace nada
bt 'Toyota Corolla' 0; rutina_carro; bt 'Mazda Tres' 1; oye_tras 'Se conectó «Mazda Tres». ¿Es tu carro'; gancho "--es oido ''" 6; foto e52-2-sin-respuesta
echo "sin respuesta: arrancó $(veces 'programada: la hago ahora'), micrófono $(veces 'panel: escuchando')"
gancho "--es boton 'no'" 1; espera_n 'Listo, no es el carro' 1 20; calla; marca 'SIN RESPUESTA Y EL BOTON' "$P" 90
# Ya dijo que no: no vuelve a preguntar por ese
bt 'Mazda Tres' 0; bt 'Mazda Tres' 1; sleep 6; echo "por el mismo: $(veces '¿Es tu carro')"; marca 'EL MISMO' "$P" 90
# 3. En medio de otra pregunta suya: el «sí» es para esa, y la del carro espera su turno
rutina_carro; decir 'nexa cuando conecte los audifonos baja el brillo' 1; espera_n '¿La guardo' 1 25; sleep 2; bt 'Kia Rio' 1; sleep 4; echo "encima de la otra: $(veces 'panel: dice «Se conectó')"
gancho "--es oido 'sí'" 1; espera_n 'panel: dice «Listo, la guardé' 1 25; echo "el sí fue para la otra: carro $(veces 'Estás en el carro')"; calla
oye_tras 'Se conectó «Kia Rio». ¿Es tu carro'; gancho "--es oido 'no'" 1; espera_n 'Listo, no es el carro' 1 20; calla; marca 'EN MEDIO DE OTRA' "$P" 90
# 4. Con la pantalla apagada: no abre el micrófono; al desbloquear, pregunta y oye. Dos veces, con dos carros: una vez un «no» se quedó sin respuesta
$ADB shell locksettings set-disabled false > /dev/null 2>&1; $ADB shell locksettings set-pin 1234 > /dev/null 2>&1
a_oscuras() {
  rutina_carro; apaga; sleep 1; bt "$1" 1; sleep 12
  echo "a oscuras: micrófono $(veces 'panel: escuchando'), dijo cuál $(veces 'panel: dice «Se conectó')"
  $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard; sleep 2; $ADB shell input text 1234; sleep 1; $ADB shell input keyevent 66; sleep 1
  oye_tras "Se conectó «$1». ¿Es tu carro"; gancho "--es estado antes-del-no" 0; gancho "--es oido 'no'" 1; espera_n 'Listo, no es el carro' 1 20; gancho "--es estado tras-el-no" 1; calla
}
a_oscuras 'Renault Logan'; marca 'A OSCURAS' "$P" 90
a_oscuras 'Mazda Seis'; marca 'A OSCURAS OTRA VEZ' "$P" 90
$ADB shell locksettings clear --old 1234 > /dev/null 2>&1; $ADB shell locksettings set-disabled true > /dev/null 2>&1; $ADB logcat -c || true
# 5. En silencio no habla ni abre el micrófono: queda en la notificación
rutina_carro; $ADB shell cmd audio set-ringer-mode SILENT > /dev/null 2>&1; $ADB shell cmd notification set_dnd on > /dev/null 2>&1; sleep 1; bt 'Chevrolet Spark' 1; sleep 8
echo "en silencio: micrófono $(veces 'panel: escuchando'), voz $(veces 'panel: dice «Se conectó'), notificación $($ADB shell dumpsys notification --noredact | grep -c 'Se conectó «Chevrolet Spark»')"
$ADB shell cmd notification set_dnd off > /dev/null 2>&1; $ADB shell cmd audio set-ringer-mode NORMAL > /dev/null 2>&1; bt 'Chevrolet Spark' 0; marca 'EN SILENCIO' "$P" 90
# 6. Una rutina que escribe: pregunta cada vez, oye sola, y sin un «sí» no sale nada
gancho "--es auto_borrar 1" 1; gancho "--es ubica_prueba '4.598100,-74.076100,12'" 1; decir 'nexa mi casa es aqui' 5; calla
decir 'nexa cada vez que salga de la casa escribele a Nati que ya voy' 1; espera_n '¿La guardo\|Te pregunto cada vez' 1 25; gancho "--es oido 'sí'" 1; espera_n 'la guardé' 1 25; calla; gancho "--es auto_lugar 1" 2; $ADB logcat -c || true
gancho "--es ubica_prueba '4.638100,-74.076100,12'" 1; gancho "--es auto_lugar 1" 1; oye_tras 'Saliste de la casa. ¿Le escribo a Nati'; sleep 1; foto e52-3-escribir
gancho "--es oido ''" 6; echo "envíos sin respuesta: $(veces "$ENVIA")"; gancho "--es boton 'hoy no'" 4; echo "envíos con hoy no: $(veces "$ENVIA")"; calla
marca 'ESCRIBIR' "$P" 90
# 7. Con un «no» a secas no sale; con un «sí» a secas, sin decir «nexa», sale (la misma señal vuelve a contar pasado un minuto)
sale_otra_vez() { sleep 62; gancho "--es ubica_prueba '4.598200,-74.076100,12'" 1; gancho "--es auto_lugar 1" 2; gancho "--es ubica_prueba '4.638100,-74.076100,12'" 1; gancho "--es auto_lugar 1" 1; oye_tras 'Saliste de la casa. ¿Le escribo a Nati'; }
$ADB logcat -c || true; sale_otra_vez; gancho "--es oido 'no'" 6; echo "envíos con un no: $(veces "$ENVIA")"; calla; marca 'UN NO A SECAS' "$P" 90
sale_otra_vez; gancho "--es oido 'sí'" 1; espera_n "$ENVIA" 1 40; sleep 5; echo "envíos con un sí: $(veces "$ENVIA")"; marca 'UN SI A SECAS' "$P" 90; $ADB shell input keyevent 3; sleep 2; calla
gancho "--es ubica_prueba ''" 1; gancho "--es auto_borrar 1" 1
