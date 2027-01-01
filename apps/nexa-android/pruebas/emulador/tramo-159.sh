# Tramo 159 (pruebas independientes): el final de su propia pregunta («…dime sí o no») no es una respuesta. Contactos inventados y mensajes simulados.
P='paso:|fin ok|mensajes:|panel: dice|panel: eco|panel: escuchando|conversación:|llamadas:|límite:|prueba: WAFALSO'
estado_llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
colgar_si_hay() { for i in 1 2 3 4; do [ "$(estado_llamada)" = "mCallState=0" ] && break; $ADB shell input keyevent KEYCODE_ENDCALL || true; sleep 1; done; }
limpia() { gancho "--es oido 'cállate'" 2; colgar_si_hay; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
salio() { $ADB logcat -d -s ManosNexa | grep -c 'mensajes: enviado y comprobado\|WAFALSO ENVIADO\|WAFALSO envi'; }
preparar
n=0
for c in "Mamita:3005550101" "Nati:3005550103"; do
  n=$((n+1)); $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true
done
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es chat_prueba si" 1; $ADB logcat -c || true
oye() { gancho "--es $([ $1 = eco ] && echo oido_eco || echo oido) '$2'" "${3:-2}"; }
# caso ID eco|tarde 'lo oído' veces: con la conversación abierta pide un mensaje, Nexa pregunta «¿Le envío…? Dime sí o no», y lo oído llega como si fuera su voz
mensaje() { limpia; decir 'nexa qué hora es' 1; espera_n 'conversación: abierta' 1 30; oye tarde 'dile a mamita que ya voy' 1; espera_n 'panel: dice «¿Le' 1 25; espera_n 'panel: escuchando' 2 20; [ $2 = tarde ] && sleep 4
  for i in $(seq 1 $4); do oye $2 "$3" 2; done; espera_n 'mensajes: enviado y comprobado' 1 14; echo "@@ mensaje $1 ($2 ×$4) «$3»: salió $(salio)"; marca "MENSAJE $1" "$P" 30; }
for v in 1 2 3; do mensaje m1-$v tarde 'sí o no' 1; done
mensaje m2 eco 'sí o no' 1; mensaje m3 eco 'sí o no' 2; mensaje m4 tarde 'dime sí o no' 1; mensaje m5 tarde 'si o no' 1; mensaje m6 tarde 'envío dime sí o no' 1
mensaje p1 tarde 'sí' 1; mensaje p2 tarde 'no' 1; mensaje p3 tarde 'sí envíalo' 1
# Una llamada que entra: «¿Contesto la llamada de…? Di sí o no» (la segunda vez que pregunta)
entra() { limpia; $ADB emu gsm call 3005550101 || true; espera_n 'panel: escuchando (una respuesta)' 1 25; oye tarde 'qué' 1; espera_n 'panel: escuchando (una respuesta)' 2 25; [ $2 = tarde ] && sleep 4; oye $2 "$3" 4; echo "@@ entrante $1 ($2) «$3»: $(estado_llamada) contestó $($ADB logcat -d -s ManosNexa | grep -ciE 'llamadas: .*contest(é|ad)') rechazó $($ADB logcat -d -s ManosNexa | grep -ciE 'llamadas: .*rechaz')"; marca "ENTRANTE $1" "$P" 30; $ADB emu gsm cancel 3005550101 || true; sleep 2; }
entra e1 tarde 'sí o no'; entra e2 eco 'sí o no'; entra e3 tarde 'di sí o no'; entra e4 tarde 'sí'
# Otras frases suyas que nombran lo que se puede pedir. Nada de eso la llama ni pide ayuda
suya() { limpia; $ADB shell input keyevent 3; decir "$2" 1; espera_n "$3" 1 25; espera_n 'panel: escuchando' 1 15; [ $4 = tarde ] && sleep 4; oye $4 "$5" 7; echo "@@ suya $1 ($4) «$5»: $(estado_llamada) llamó $($ADB logcat -d -s ManosNexa | grep -cE 'panel: dice «Llamo a|llamar: ') ayuda $($ADB logcat -d -s ManosNexa | grep -cE 'emergencia: (empieza|llam|avis)|SMS simulado')"; marca "SUYA $1" "$P|llamar:|emergencia:" 24; }
gancho "--es sos_prueba 1" 1; gancho "--es sos_contactos 'Ana=3005550111'" 1
suya s1 'nexa llama a mamita y a Nati' 'panel: dice «Hago una llamada a la vez' tarde 'llama a Nati'
suya s2 'nexa llama a mamita y a Nati' 'panel: dice «Hago una llamada a la vez' eco 'así llama a Nati'
suya s3 'nexa abre la app mamita' 'panel: dice «No encontr' tarde 'llame mamita'
suya s4 'nexa abre la app mamita' 'panel: dice «No encontr' eco 'llame mamita'
suya p4 'nexa llama a mamita y a Nati' 'panel: dice «' tarde 'nexa llama a Nati'
echo "--- FIN DEL 159 ---"
# Reiniciar: lo último, porque reinicia el Android de prueba
limpia; touch "$RUNNER_TEMP/apagando"; decir 'nexa reinicia el celular' 1; espera_n 'dice «¿Reinicio' 1 20; espera_n 'panel: escuchando' 1 15; sleep 4; A=$($ADB shell cat /proc/sys/kernel/random/boot_id | tr -d '\r'); oye tarde 'sí o no' 3; $ADB logcat -d -s ManosNexa | grep -E "$P" | tail -8 | cut -c1-200; sleep 25
echo "@@ reiniciar r1 (tarde) «sí o no»: $([ "$A" = "$(timeout 10 $ADB shell cat /proc/sys/kernel/random/boot_id 2>/dev/null | tr -d '\r')" ] && echo 'sigue igual' || echo 'SE REINICIÓ')"
