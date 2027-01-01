# Tramo 91 (0.7.2): el micrófono se abre una vez y ahí se queda, y «Listo, no contesté.» no se queda pegado.
F='escucha: |llamadas:|panel: dice|panel: escuchando'
abre() { timeout 15 $ADB logcat -d -s ManosNexa EscuchaNexa | grep -c "${1:-escucha: el oído propio abre el micrófono}"; }
quitar_manos() { $ADB shell settings delete secure enabled_accessibility_services > /dev/null; $ADB shell settings put secure accessibility_enabled 0; }
poner_manos() { $ADB shell settings put secure enabled_accessibility_services $QUIEN/com.lurveta.nexa.ManosNexa; $ADB shell settings put secure accessibility_enabled 1; }
ventanas() { $ADB shell dumpsys window windows | grep -c "Window{.* $QUIEN}"; }
preparar; $ADB shell monkey -p $QUIEN -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 6
echo "=== EL MICRÓFONO SE QUEDA QUIETO ==="
gancho "--es oido_real 1" 1; $ADB logcat -c || true; gancho "--es escucha 1" 1; espera_n 'el oído propio abre el micrófono' 1 40; sleep 25; echo "aperturas al empezar: $(abre)"; marca 'EMPIEZA' "$F" 30
# Android cierra y vuelve a abrir el servicio de accesibilidad sin cerrar la app: antes quedaban dos oídos peleando
P="$($ADB shell pidof $QUIEN)"; quitar_manos; sleep 6; echo "con la accesibilidad apagada: suelta=$(abre 'escucha: oído propio apagado') abre=$(abre)"; marca 'APAGADA' "$F" 30
for k in 1 2 3; do poner_manos; sleep 9; [ $k = 3 ] || { quitar_manos; sleep 4; }; done; sleep 10; marca 'ABIERTA OTRA VEZ' "$F" 60
sleep 40; echo "misma app: $([ "$P" = "$($ADB shell pidof $QUIEN)" ] && echo si || echo no) · aperturas en 40 s: $(abre) · se lo quitan: $(abre 'otra app graba')"; gancho "--es estado_escucha final" 2; marca 'QUIETO' "$F|prueba: estado" 60
# Sin la accesibilidad no hay quién haga nada con lo que se oiga: el micrófono ni se abre
quitar_manos; sleep 5; $ADB logcat -c || true; $ADB shell input keyevent 3; $ADB shell am force-stop $QUIEN; $ADB shell monkey -p $QUIEN -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 8; gancho "--es escucha 1" 1; sleep 30; echo "sin accesibilidad: abre=$(abre) dictado=$(abre 'escucha: oído de «nexa» desde') lo sabe=$(abre 'la accesibilidad está apagada') aviso=$($ADB shell dumpsys notification --noredact | grep -c 'android.title=.*Nexa te escucha')"; marca 'SIN ACCESIBILIDAD' "$F" 30
poner_manos; sleep 10; gancho "--es oido_real 0" 1; gancho "--es escucha 0" 3; gancho "--es oido_prueba 1" 1
echo "=== RECHAZAR UNA LLAMADA ==="
v=$(ventanas); n=0
for l in bloqueado desbloqueado; do
  n=$((n+1)); $ADB shell input keyevent 3; sleep 1; [ $l = bloqueado ] && { $ADB shell locksettings set-disabled false; $ADB shell locksettings set-pin 1234; apaga; $ADB shell input keyevent 224; sleep 2; }
  $ADB logcat -c || true; $ADB emu gsm call 300555010$n || true; espera_n 'panel: escuchando (una respuesta)' 1 25; foto "e91-$l-1-suena"; gancho "--es oido 'no'" 0; espera_n 'panel: dice «Listo, no contesté' 1 15; sleep 1; foto "e91-$l-2-listo"
  echo "$l: $($ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r')"; sleep 16; $ADB shell input keyevent 224; foto "e91-$l-3-a-los-16-s"; [ $l = bloqueado ] && { $ADB shell wm dismiss-keyguard; sleep 1; $ADB shell input text 1234; $ADB shell input keyevent 66; sleep 2; $ADB shell locksettings clear --old 1234; $ADB shell locksettings set-disabled true; }; $ADB shell input keyevent 3; sleep 2; foto "e91-$l-4-despues"; echo "$l: ventanas antes $v, después $(ventanas)"; marca "RECHAZADA $l" "$F" 30; $ADB emu gsm cancel 300555010$n || true; sleep 2
done
