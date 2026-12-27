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
echo "--- FIN DEL 158 ---"
