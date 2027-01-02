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
echo "=== CONTESTAR CON LA VOZ ==="
# «¿Contestas?» entiende cómo responde la gente: 2 es hablando, 0 colgada, 1 timbrando. Lo que no es ni sí ni no deja que timbre
estado_tel() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -dc '0-9'; }
acaba() { $ADB emu gsm cancel $1 > /dev/null || true; for i in $(seq 1 12); do [ "$(estado_tel)" = 0 ] && break; sleep 1; done; sleep 2; gancho "--es oido 'gracias'" 1; $ADB shell input keyevent 3; sleep 1; }
k=20; for x in 'contéstale' 'rechácela' 'no gracias' 'no, contéstele' 'cuélguele' 'déjala sonar' 'cállate'; do
  k=$((k+1)); T=3005550$((k+100)); $ADB logcat -c || true; $ADB emu gsm call $T || true; espera_n 'panel: escuchando (una respuesta)' 1 25; gancho "--es oido '$x'" 6
  echo "llamada, «$x»: estado $(estado_tel), otra vez preguntó $($ADB logcat -d -s ManosNexa | grep -c 'No te entendí')"; marca "RESPUESTA $k" "$F|panel: callada" 20; acaba $T
done
# El micrófono se queda sordo mientras timbra: no lo dice en ese momento ni quita «¿Contestas?»; cuando la llamada termina, sí lo dice
gancho "--es escucha 1" 1; gancho "--es oido_propio 1" 2; espera_n 'escucha: oído propio de prueba' 1 40; $ADB logcat -c || true
T=3005550188; $ADB emu gsm call $T || true; espera_n 'panel: escuchando (una respuesta)' 1 25; gancho "--es oido_propio_sordo 1" 1; gancho "--es estado_escucha timbra" 20
echo "sordo mientras timbra: lo dijo $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «No te estoy oyendo'), hoja $(ventanas), estado $(estado_tel)"; foto e91-5-sordo-timbra
gancho "--es oido 'sí'" 6; echo "sordo, «sí»: estado $(estado_tel)"; sleep 18; echo "sordo en la llamada: lo dijo $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «No te estoy oyendo')"
$ADB emu gsm cancel $T > /dev/null || true; espera_n 'panel: dice «No te estoy oyendo' 1 45; echo "sordo, al terminar la llamada: lo dijo $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «No te estoy oyendo')"; marca 'SORDO EN LLAMADA' "$F" 40
gancho "--es oido_propio_sordo 0" 1; gancho "--es oido_propio 0" 1; gancho "--es escucha 0" 2; $ADB shell input keyevent 3; sleep 2
echo "=== EL VOLUMEN ==="
# Con la frase de cada día y el volumen de verdad del aparato, de 0 al máximo
musica() { $ADB shell cmd media_session volume --stream 3 --get 2>/dev/null | grep -oE 'volume is [0-9]+ in range \[[0-9]+\.\.[0-9]+\]' | grep -oE '[0-9]+' | tr '\n' ' ' | awk '{printf "%d", ($3 ? $1*100/$3 : -1)}'; }
for x in 'súbale todo' 'baja el volumen hasta la mitad' 'bájele todo' 'súbele todo' 'póngale volumen cero' 'sube el volumen hasta la mitad' 'apague todo el sonido'; do
  $ADB logcat -c || true; decir "nexa $x" 1; espera_n 'fin ok' 1 20; sleep 2; echo "volumen, «$x»: $(musica) timbre=$($ADB shell settings get global mode_ringer | tr -d '\r')"; marca "VOLUMEN" 'paso:|fin ok|panel: dice' 10
done
$ADB shell cmd audio set-ringer-mode NORMAL > /dev/null 2>&1 || true
