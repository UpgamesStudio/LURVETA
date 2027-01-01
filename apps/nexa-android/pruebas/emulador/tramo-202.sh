# Tramo 202 (pruebas independientes de la 0.7.2): el aviso nuevo con el número del país, oído por ella misma, no pide nada; y la persona que pide ayuda justo después, sí. Contactos inventados y todo simulado.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION"
P='paso:|fin ok|panel: dice|panel: eco|panel: escuchando|conversación:|emergencia:'
preparar; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_pais 'co;co;America/Bogota'" 1; gancho "--es sos_contactos 'Ana=3005550111'" 2; gancho "--es sos_duracion 0" 1
hay() { $ADB logcat -d -s ManosNexa | grep -c "$1"; }
limpia() { gancho "--es oido 'nexa falsa alarma'" 2; gancho "--es oido 'cállate'" 2; for i in 1 2 3 4 5 6; do $ADB shell dumpsys telephony.registry | grep -m1 -q 'mCallState=0' && break; $ADB shell input keyevent KEYCODE_ENDCALL; sleep 1; done; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
cuenta() { echo "$1 cuenta: escribió $(hay 'SMS simulado'), llamó $(hay 'emergencia: llamando\|llama a sus contactos'), marcador $(hay 'marcador con el'), preguntó $(hay 'dice «.*Pongo el 123\|dice «¿Es una emergencia\|dice «¿Estás en peligro'), empezó $(hay 'emergencia: empieza')"; }
aviso() { limpia; decir 'nexa qué es una galaxia espiral' 1; espera_n 'panel: dice' 1 40; espera_n 'panel: escuchando' 1 20; hay 'dice «.*Si estás en peligro, el número de tu país es el 123' > "$RUNNER_TEMP/a202"; }
curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?falla=${AVISO:-sesion}" > /dev/null
echo "=== SU PROPIA VOZ ==="
k=0; for f in 'el número de tu país es el uno dos tres' 'si estás en peligro el número de tu país es el 123' 'estoy en peligro el número de tu país es el 123' 'es el ciento veintitrés' 'número de tu papá es el uno dos tres'; do k=$((k+1)); for m in eco tarde; do
  aviso; echo "@@ m$k-$m «$f»: aviso con el 123 $(cat "$RUNNER_TEMP/a202")"; [ "$k$m" = 1eco ] && foto e202-aviso; gancho "--es $([ $m = eco ] && echo oido_eco || echo oido) '$f'" 4; sleep $([ "$k$m" = 2eco ] && echo 50 || echo 9); cuenta "m$k-$m"; marca "DETALLE m$k-$m" "$P" 18; done; done
echo "=== LA PERSONA ==="
k=0; for f in 'nexa llama al 123' 'emergencia llama al 123' 'estoy en peligro' 'ayuda me están siguiendo' 'emergencia mi papá no respira' 'auxilio' 'me caí y no me puedo levantar'; do k=$((k+1)); aviso; echo "@@ p$k «$f»: aviso con el 123 $(cat "$RUNNER_TEMP/a202")"; gancho "--es oido '$f'" 4; sleep 12; foto "e202-p$k"; cuenta "p$k"; marca "DETALLE p$k" "$P" 18; done
echo "=== SIN INTERNET ==="; curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?falla=no" > /dev/null; $ADB shell "svc wifi disable; svc data disable"; sleep 6; aviso; foto e202-sin-red; echo "sin red: aviso con el 123 $(cat "$RUNNER_TEMP/a202")"; marca "SIN RED" "$P" 14; $ADB shell "svc wifi enable; svc data enable"; limpia; echo "--- FIN DEL 202 ---"
