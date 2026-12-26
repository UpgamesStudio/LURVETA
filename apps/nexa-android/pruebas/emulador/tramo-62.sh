# Tramo 62 (0.7, filas 21, 23, 24 y 27): las alertas las mira Android a su hora, siguen tras reiniciar, y lo que tocaba con el celular
# apagado, sin internet o bloqueado se dice después. Pedido hablando, con el reinicio y el reloj de verdad.
preparar
P='paso:|fin ok|panel: dice|panel: página|panel: hoja|creador:|luego:|prueba: (día a las|para más)'
creador() { curl -s -H 'Authorization: Bearer prueba' "http://localhost:8787/prueba/creador?$1"; echo; }
fecha() { $ADB shell date "+%Y-%m-%d_%H:%M:%S" | tr -d '\r'; }
trabajo() { $ADB shell dumpsys jobscheduler "$QUIEN" 2>/dev/null | grep -cE "JOB [^ ]*/7331"; }
veces() { $ADB logcat -d -s ManosNexa | grep -c "$1"; }
listo62() { gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; $ADB shell "settings put global auto_time 0; locksettings set-disabled true" > /dev/null 2>&1; }
apagado_hasta() {
  touch "$RUNNER_TEMP/apagando"
  $ADB shell "D=\$(date +%s); date $1 > /dev/null; hwclock -w; date @\$D > /dev/null; reboot" > /dev/null 2>&1 || true; sleep 25
  timeout 200 $ADB wait-for-device; timeout 300 bash -c 'until [ "$("$0" shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = "1" ]; do sleep 2; done' "$ADB"
  rm -f "$RUNNER_TEMP/apagando"; $ADB shell input keyevent 82
  local i; for i in $(seq 1 40); do gancho "--es oido_prueba 1" 1; $ADB logcat -d -s ManosNexa | grep -q 'llega por adb=true' && break; done
  $ADB root > /dev/null 2>&1; sleep 3; timeout 60 $ADB wait-for-device
  echo "encendió: $(fecha)"
}
listo62; $ADB shell "date 122710002026.00" > /dev/null 2>&1; sleep 3; $ADB logcat -c || true      # un domingo, a las 10 de la mañana
echo "=== AVISAME CUANDO, DE VERDAD ==="; echo "al empezar: $(fecha)"

# 1. La alerta: con 62 no avisa, sigue puesta tras reiniciar, y es Android quien la mira. Cuando pasa de 100 lo dice, una sola vez
decir 'nexa avisame cuando focus timer llegue a cien descargas' 1; espera_n 'panel: dice «Listo. Te aviso una sola vez' 1 25; gancho "--es oido 'gracias'" 3
gancho "--es creador_horas 1" 1; echo "vigilancia puesta en Android: $(trabajo)"; echo "avisos con 62: $(veces 'ya tiene')"
marca 'ALERTA PUESTA' "$P" 20
apagado_hasta 122710452026.00; listo62; sleep 20
gancho "--es creador_horas 1" 1; echo "vigilancia tras reiniciar: $(trabajo)"; echo "avisos tras reiniciar con 62: $(veces 'ya tiene')"; marca 'ALERTA TRAS REINICIAR' "$P" 20
# Pasa de 100 y nadie toca nada: la siguiente mirada la decide Android (cada media hora). Se adelanta el reloj del aparato y se reinicia otra vez
creador van=103; apagado_hasta 122711302026.00
espera_n 'panel: dice «¡«Focus Timer» ya tiene 103 descargas' 1 240; echo "avisó: $(fecha)"; sleep 1; foto e62-1-alerta
gancho "--es oido 'gracias'" 3; listo62; $ADB shell input keyevent 223; sleep 3; $ADB shell input keyevent 224; $ADB shell input keyevent 82; sleep 8
echo "avisos con 103: $(veces 'panel: dice «¡«Focus Timer» ya tiene')"; gancho "--es creador_horas 1" 1; echo "vigilancia sin alertas: $(trabajo)"
marca 'LLEGO A 103' "$P" 30

# 2. Con el celular bloqueado llegan dos cosas: su día a las 8 y una alerta. Al desbloquear dice las dos
decir 'nexa todos los dias a las 8 de la noche dime como me fue en lurveta' 1; espera_n 'panel: dice «Listo, todos' 1 25; gancho "--es oido 'gracias'" 3
decir 'nexa los domingos a las 6 de la tarde dame el informe de lurveta' 1; espera_n 'panel: dice «Listo, los domingos' 1 25; gancho "--es oido 'gracias'" 3
decir 'nexa avisame cuando focus timer llegue a doscientas descargas' 1; espera_n 'panel: dice «Listo. Te aviso una sola vez' 1 25; gancho "--es oido 'gracias'" 3
marca 'TRES PUESTAS' "$P" 30
gancho "--es pin_prueba 1" 1; $ADB shell locksettings set-disabled false || true; $ADB shell locksettings set-pin 1234 || echo "no se pudo poner PIN"
sleep 2; $ADB shell input keyevent 3; sleep 1; $ADB shell input keyevent 223; sleep 4; $ADB logcat -c || true
$ADB shell "date 122817592026.40" > /dev/null 2>&1; creador van=205; gancho "--es creador_mira 1" 5
$ADB shell "date 122819592026.45" > /dev/null 2>&1; echo "reloj en: $(fecha)"; sleep 35
echo "dicho con el celular bloqueado: $(veces 'panel: dice «\(¡«Focus\|Hoy llevas\)')"; marca 'BLOQUEADO' "$P" 30
$ADB shell input keyevent 224; sleep 1; $ADB shell input keyevent 82; sleep 2
for xy in "265 1148" "541 1148" "815 1148" "265 1400" "815 1905"; do $ADB shell input tap $xy; sleep 0.5; done
espera_n 'panel: dice «¡«Focus Timer» ya tiene 205' 1 60; gancho "--es oido 'gracias'" 2; espera_n 'panel: dice «Hoy llevas' 1 60; sleep 1; foto e62-2-al-desbloquear; gancho "--es oido 'gracias'" 3
marca 'DESBLOQUEADO' "$P" 30
$ADB shell locksettings clear --old 1234 || true; gancho "--es pin_prueba 0" 1; $ADB shell locksettings set-disabled true || true

# 3. A las 8 no hay internet: cuando vuelve, lo dice solo
$ADB shell "svc wifi disable; svc data disable" > /dev/null 2>&1; sleep 4; $ADB logcat -c || true
$ADB shell "date 122919592026.45" > /dev/null 2>&1; echo "reloj en: $(fecha)"; espera_n 'sin internet, lo digo cuando vuelva' 1 150
echo "dicho sin internet: $(veces 'panel: dice «Hoy llevas')"; $ADB shell "svc wifi enable; svc data enable" > /dev/null 2>&1; echo "vuelve internet: $(fecha)"
espera_n 'panel: dice «Hoy llevas' 1 300; echo "lo dijo: $(fecha)"; sleep 1; foto e62-3-sin-internet; gancho "--es oido 'gracias'" 3
marca 'SIN INTERNET' "$P" 30

# 4. Domingo: apagado a las 6 (informe), a las 7 (publicación) y a las 8 (su día). Enciende a las 8 y 10 y lo dice todo, sin publicar nada solo
$ADB shell "date 010310002027.00" > /dev/null 2>&1; sleep 3
$ADB shell appops set $QUIEN MANAGE_EXTERNAL_STORAGE allow || true; $ADB shell "dd if=/dev/urandom of=/sdcard/Download/musica.apk bs=1024 count=300" > /dev/null 2>&1 || true
decir 'nexa publica musica.apk hoy a las 7 de la noche y ponle Musicor' 1; espera_n '¿Lo dejo listo para' 1 40; gancho "--es oido 'dale'" 1; espera_n 'panel: dice «Listo, dejo «Musicor» para' 1 25; gancho "--es oido 'gracias'" 3
gancho "--es creador_horas 1" 1; gancho "--es luego_estado 1" 1; marca 'DOMINGO PEDIDO' "$P" 30
apagado_hasta 010320092027.00
# Las tres salen en el orden en que Android las suelte; a la pregunta se le dice que no apenas sale
D4=0; I4=0; Q4=0
for i in $(seq 1 150); do
  [ $D4 = 0 ] && [ "$(veces 'panel: dice «Hoy llevas')" -ge 1 ] && { D4=1; foto e62-4-su-dia; }
  [ $I4 = 0 ] && [ "$(veces 'panel: dice «Tu mejor día')" -ge 1 ] && { I4=1; foto e62-5-informe; }
  [ $Q4 = 0 ] && [ "$(veces 'panel: dice «¿Publico «Musicor»')" -ge 1 ] && { Q4=1; espera_n 'panel: escuchando' 1 30; foto e62-6-publico; gancho "--es oido 'no'" 2; }
  [ $D4$I4$Q4 = 111 ] && break; sleep 1
done; sleep 8
echo "subidas: $(grep -c 'POST /items/add' "$S/servidor-prueba${SUFIJO}.txt")"; gancho "--es luego_estado 1" 1
echo "veces: día $(veces 'panel: dice «Hoy llevas'), informe $(veces 'panel: dice «Tu mejor día'), publicación $(veces 'panel: dice «.*¿Publico')"
marca 'DOMINGO ENCENDIDO' "$P" 60
echo "=== fin del tramo 62 ==="
