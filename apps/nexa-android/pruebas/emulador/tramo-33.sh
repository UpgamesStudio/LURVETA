# Tramo 33 (0.7.0): la línea de emergencias (123) con la pantalla apagada. Al decir «nexa, ayuda» sin contactos, o cuando ya llamó a
# todos y nadie contestó, Nexa pregunta «¿Pongo el 123 en el marcador?». Si la pantalla se apagaba ahí, dejaba de oír y el «sí» se perdía.
# El tramo 37 repite todo en la versión pública. Los SMS y el marcador son simulados: quedan en el registro.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION"
F='paso:|emergencia:|panel: dice|panel: se apagó|panel: tampoco|panel: callada|panel: tono|sin «nexa»'
apagada_ya() { $ADB shell dumpsys power | grep -m1 -oE 'mWakefulness=[A-Za-z]+' | tr -d '\r'; }
limpia() { gancho "--es oido 'gracias'" 2; $ADB shell input keyevent 224; sleep 1; [ -n "${PIN:-}" ] || $ADB shell input keyevent 82; $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true; }
estado_llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
colgar_si_hay() { [ "$(estado_llamada)" = "mCallState=0" ] || $ADB shell input keyevent KEYCODE_ENDCALL || true; }
# escenas NOMBRE: las cuatro formas de quedarse a oscuras y las respuestas, con el celular como esté (sin bloqueo o con PIN)
escenas() {
  local X="$1"; gancho "--es sos_contactos ''"
  limpia; decir 'nexa ayuda' 0; espera_n 'panel: dice «.*en el marcador?' 1 25; $ADB shell input keyevent 223; espera_n 'panel: escuchando' 1 20; sleep 2
  echo "$X, se apaga mientras pregunta: $(apagada_ya)"; gancho "--es oido 'si'" 5
  marca "$X MIENTRAS PREGUNTA" "$F" 20
  limpia; decir 'nexa ayuda' 0; espera_n 'panel: escuchando' 1 30; $ADB shell input keyevent 223; sleep 4
  echo "$X, se apaga mientras oye: $(apagada_ya)"; gancho "--es oido 'ayuda por favor'" 5
  marca "$X MIENTRAS OYE" "$F" 20
  limpia; decir 'nexa ayuda' 0; espera_n 'panel: escuchando' 1 30; $ADB shell input keyevent 223; sleep 2
  gancho "--es oido ''" 0; espera_n 'panel: escuchando' 2 25; [ "$X" = "SIN BLOQUEO" ] && foto e33-01-repite; gancho "--es oido 'si por favor'" 5
  marca "$X REPITE Y SI" "$F" 20
  limpia; decir 'nexa ayuda' 0; espera_n 'panel: escuchando' 1 30; $ADB shell input keyevent 223; sleep 2
  gancho "--es oido ''" 0; espera_n 'panel: escuchando' 2 25; gancho "--es oido ''" 12
  marca "$X NADIE CONTESTA" "$F" 20
  # Ya llamó a todos y nadie contestó: la pregunta sale sola, con la pantalla apagada
  limpia; gancho "--es sos_contactos 'Mamita=3005550101'" 1; gancho "--es sos_duracion 0" 1; $ADB logcat -c || true
  decir 'nexa ayuda' 0; espera_n 'emergencia: llamando a Mamita' 1 25; sleep 4; colgar_si_hay
  espera_n 'panel: dice «.*en el marcador?' 1 30; $ADB shell input keyevent 223; espera_n 'panel: escuchando (una respuesta)' 1 20; sleep 2
  echo "$X, nadie contestó las llamadas: $(apagada_ya) $(estado_llamada)"; gancho "--es oido ''" 0; espera_n 'panel: escuchando (una respuesta)' 2 25; gancho "--es oido 'si'" 5
  marca "$X YA LLAMO A TODOS" "$F" 25
  gancho "--es sos_duracion -2" 1; gancho "--es sos_contactos ''" 1
}
preparar
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1
$ADB shell settings put system screen_off_timeout 600000 || true
echo "=== LA LÍNEA DE EMERGENCIAS A OSCURAS ==="
escenas "SIN BLOQUEO"
# Un «no» no la pone; «cállate» la calla y no insiste; una frase que no es ni sí ni no se pregunta otra vez; y después de contestar ya no oye a oscuras
limpia; decir 'nexa ayuda' 0; espera_n 'panel: escuchando' 1 30; gancho "--es oido 'no'" 5; marca 'DIJO QUE NO' "$F" 20
limpia; decir 'nexa ayuda' 0; espera_n 'panel: escuchando' 1 30; gancho "--es oido 'callate'" 9; marca 'LA CALLO' "$F" 20
limpia; decir 'nexa ayuda' 0; espera_n 'panel: escuchando' 1 30; gancho "--es oido 'el perro salio al parque'" 0; espera_n 'panel: escuchando' 2 25; gancho "--es oido 'claro que no'" 5; marca 'NI SI NI NO' "$F" 20
limpia; decir 'nexa ayuda' 0; espera_n 'panel: escuchando' 1 30; gancho "--es oido 'no'" 5; decir 'nexa apágalo' 0; espera_n 'panel: dice «¿Qué apago' 1 25; $ADB shell input keyevent 223; espera_n 'no abre el micrófono\|deja de oír' 1 15; sleep 2; marca 'DESPUES YA NO OYE A OSCURAS' "$F" 20
$ADB shell locksettings set-disabled false || true
$ADB shell locksettings set-pin 1234 || echo "no se pudo poner PIN"; PIN=1
$ADB shell input keyevent 223; sleep 3; $ADB shell input keyevent 224; sleep 2
echo "con PIN: $($ADB shell dumpsys window | grep -m1 -oE 'mDreamingLockscreen=[a-z]+|isKeyguardShowing=[a-z]+|KeyguardShowing=[a-z]+' | tr -d '\r')"; foto e33-02-bloqueado
escenas "CON PIN"
$ADB shell input keyevent 224; $ADB shell locksettings clear --old 1234 || true; $ADB shell locksettings set-disabled true || true
