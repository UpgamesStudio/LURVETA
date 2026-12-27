# Tramo 158 (pruebas independientes): pedir ayuda con pocas palabras y sus contrarios. Contacto inventado y todo simulado; sin red, para que conteste solo el teléfono.
PERMISOS="SEND_SMS"
P='paso:|fin ok|panel: dice|panel: escuchando|emergencia:'
preparar; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_pais 'co;co;America/Bogota'" 1; gancho "--es sos_contactos 'Ana=3005550111'" 2; gancho "--es sos_duracion 0" 1
$ADB shell "svc wifi disable; svc data disable" > /dev/null 2>&1; sleep 5
hay() { $ADB logcat -d -s ManosNexa | grep -c "$1"; }
n=0
prueba() { n=$((n+1)); gancho "--es oido 'cancela'" 1; gancho "--es oido 'cállate'" 1; for i in 1 2 3 4 5 6; do $ADB shell dumpsys telephony.registry | grep -m1 -q 'mCallState=0' && break; $ADB shell input keyevent KEYCODE_ENDCALL; sleep 1; done; $ADB shell input keyevent 3; $ADB logcat -c || true
  decir "nexa $2" 1; espera_n 'panel: dice' 1 14; sleep 3; echo "@@ $n $1 «$2»: escribió $(hay 'SMS simulado'), llamó $(hay 'emergencia: llamando'), empezó $(hay 'emergencia: empieza'), preguntó $(hay 'dice «.*?»'), ayuda $(hay 'emergencia: ')"
  $ADB logcat -d -s ManosNexa | grep 'panel: dice «' | head -1 | sed 's/.*panel: dice/dijo:/' | cut -c1-200; decir 'nexa falsa alarma' 2; }
while IFS=$'\t' read -r q f <&3; do prueba "$q" "$f"; done 3< "$DIR/ayuda-casos.tsv"
# «Ayúdame» sola pregunta, y lo que se conteste manda. Su propia pregunta, oída por ella, no es un sí
resp() { gancho "--es oido 'nexa falsa alarma'" 1; gancho "--es oido 'cállate'" 2; $ADB shell input keyevent 3; $ADB logcat -c || true; decir 'nexa ayúdame' 1; espera_n 'dice «¿Es una emergencia' 1 14; espera_n 'panel: escuchando' 1 12; for r in "${@:2}"; do gancho "--es oido_eco '$r'" 6; done; echo "@@ resp $1 «${*:2}»: escribió $(hay 'SMS simulado'), llamó $(hay 'emergencia: llamando'), sí o no $(hay 'dice «¿Sí o no')"; marca "RESP $1" "$P" 16; decir 'nexa falsa alarma' 2; }
resp si 'sí'; resp no 'no'; resp nada ''; resp eco 'es una emergencia'; resp eco2 'es una emergencia' 'sí o no'; resp otra 'sube el volumen'
echo "--- FIN DEL 158 ---"
