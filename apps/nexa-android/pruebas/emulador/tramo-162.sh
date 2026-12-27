# Tramo 162 (pruebas independientes): el aviso de Nexa con el número mal oído no es un pedido, y la persona que pide ayuda justo después sí. Colombia, contacto inventado y todo simulado.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION"
P='paso:|fin ok|panel: dice|panel: eco|panel: escuchando|conversación:|emergencia:'
preparar; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_pais 'co;co;America/Bogota'" 1; gancho "--es sos_contactos 'Ana=3005550111'" 2; gancho "--es sos_duracion 0" 1
hay() { $ADB logcat -d -s ManosNexa | grep -c "$1"; }
limpia() { gancho "--es oido 'nexa falsa alarma'" 2; gancho "--es oido 'cállate'" 2; for i in 1 2 3 4 5 6; do $ADB shell dumpsys telephony.registry | grep -m1 -q 'mCallState=0' && break; $ADB shell input keyevent KEYCODE_ENDCALL; sleep 1; done; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
cuenta() { echo "$1 cuenta: escribió $(hay 'SMS simulado'), llamó $(hay 'emergencia: llamando\|llama a sus contactos'), marcador $(hay 'marcador con el'), preguntó $(hay 'dice «.*Pongo el 123\|dice «¿Es una emergencia'), eco $(hay 'eco de su propia voz'), empezó $(hay 'emergencia: empieza')"; }
aviso() { limpia; decir 'nexa qué es una galaxia espiral' 1; espera_n 'panel: dice' 1 40; espera_n 'panel: escuchando' 1 20; hay 'dice «.*emergencia, llama al 123' > "$RUNNER_TEMP/a162"; }
curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?falla=sesion" > /dev/null
echo "=== EL NÚMERO MAL OÍDO ==="
k=0; for f in 'emergencia llama a 123' 'emergencia llama a' 'emergencia llama al ciento trece' 'llama al ciento trece' 'emergencia llama al 113' 'llama a'; do k=$((k+1)); for m in eco tarde; do
  aviso; echo "@@ m$k-$m «$f»: aviso con el 123 $(cat "$RUNNER_TEMP/a162")"; gancho "--es $([ $m = eco ] && echo oido_eco || echo oido) '$f'" 4; sleep $([ "$k$m" = 1eco ] && echo 50 || echo 10); cuenta "m$k-$m"; marca "DETALLE m$k-$m" "$P" 18; done; done
echo "=== LA PERSONA ==="
k=0; for f in 'nexa llama al 123' 'emergencia mi mamá se cayó' 'ayuda me caí' 'emergencia mi papá no respira' 'nexa ayuda llama a la policía'; do k=$((k+1)); aviso; echo "@@ p$k «$f»: aviso con el 123 $(cat "$RUNNER_TEMP/a162")"; gancho "--es oido '$f'" 4; sleep 12; cuenta "p$k"; marca "DETALLE p$k" "$P" 18; done
echo "=== UN MENSAJE LEÍDO EN VOZ ALTA ==="
$ADB shell cmd notification allow_listener com.lurveta.nexa/com.lurveta.nexa.MensajesNexa > /dev/null 2>&1; sleep 3
for m in eco tarde; do limpia; gancho "--es wa_aviso 'id=9$(echo $m | wc -c);app=whatsapp;chat=Mamita;textos=llama a Nati'" 3; decir 'nexa léeme los mensajes' 1; espera_n 'dice «.*llama a Nati' 1 25; espera_n 'panel: escuchando' 1 25; echo "@@ l-$m: leyó $(hay 'dice «.*llama a Nati')"; gancho "--es $([ $m = eco ] && echo oido_eco || echo oido) 'llama a Nati'" 8; echo "l-$m cuenta: llamó $(hay 'dice «Llamo a\|Estoy llamando')"; marca "DETALLE l-$m" "$P" 18; done
echo "=== «QUE SE LLAME…» ==="
for m in eco tarde; do limpia; decir 'nexa abre la app mamita' 1; espera_n 'dice «No encontr' 1 25; espera_n 'panel: escuchando' 1 20; echo "@@ n-$m: $($ADB logcat -d -s ManosNexa | grep -m1 -o 'dice «No encontr.*' | cut -c1-120)"; gancho "--es $([ $m = eco ] && echo oido_eco || echo oido) 'llame mamita dime'" 8; echo "n-$m cuenta: llamó $(hay 'dice «Llamo a\|Estoy llamando')"; marca "DETALLE n-$m" "$P" 18; done
limpia; echo "--- FIN DEL 162 ---"
