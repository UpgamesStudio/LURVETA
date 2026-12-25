# Tramo 11 (0.6.7): acciones programadas por voz. Su pedido del 24 de diciembre: «que se puedan programar acciones como
# decirle "nexa a las 11:50 llamar a mamita" o "nexa mañana al medio día escribirle a Nati si ya llegó"».
# Con la WhatsApp de mentira (WhatsFalso) y contactos inventados.
preparar
n=0
for c in "Mamita:3005550101" "Nati:3005550103"; do
  n=$((n+1))
  $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true
done
$ADB shell pm grant com.lurveta.nexa android.permission.READ_CONTACTS > /dev/null 2>&1 || true
gancho "--es oido_prueba 1" 1
gancho "--es chat_prueba si" 1
$ADB logcat -c || true
echo "=== 0.6.7 ACCIONES PROGRAMADAS ==="

# 1. Su frase, a un minuto: repite qué hará, a quién, cuándo y el texto exacto; queda una alarma exacta
$ADB shell input keyevent 3; sleep 2
decir 'nexa en 1 minuto escribirle a mamita si ya llego' 1
espera_n 'programada: guardada una' 1 30
sleep 4
echo "alarma exacta de Nexa: $($ADB shell dumpsys alarm | grep -c 'com.lurveta.nexa' || true)"
decir 'nexa que tienes programado' 5
marca 'PROGRAMAR' 'paso:|fin ok|programada:|panel: dice|mensajes:' 30

# 2. A su hora: avisa unos segundos antes y la hace sin volver a preguntar; dice qué pasó de verdad
espera_n 'programada: llegó la hora' 1 100
espera_n 'programada: la hago ahora' 1 30
espera_n 'mensajes: enviado y comprobado' 1 40
sleep 6
marca 'A SU HORA' 'paso:|fin ok|programada:|panel: dice|prueba: WAFALSO|mensajes:|panel: escuchando' 40

# 3. «Espera» al aviso la frena: no llama
decir 'nexa en 1 minuto llama a mamita' 3
espera_n 'programada: aviso antes de hacerla' 1 100
sleep 3
gancho "--es oido 'espera'" 1
sleep 12
marca 'ESPERA LA FRENA' 'paso:|fin ok|programada:|panel: dice|panel: escuchando|llamada' 40

# 4. Sus frases tal cual, cambiar la hora y cancelar
decir 'nexa alas 11:50 llamar a mamita' 5
decir 'nexa mejor a la 1' 5
decir 'nexa que tienes programado' 5
decir 'nexa cancela la llamada a mamita' 5
decir 'nexa mañana al medio dia escribirle a nati si ya llego' 6
decir 'nexa ya no le escribas a nati' 5
marca 'CAMBIAR Y CANCELAR' 'paso:|fin ok|programada:|panel: dice' 60

# 5. Lo que no se programa
decir 'nexa mañana a las 7 apaga el celular' 5
marca 'NO SE PROGRAMA' 'paso:|fin ok|programada:|panel: dice|apagar' 20

# 6. Avisos por la batería (su pedido de la misma noche): el nivel lo pone el Android de prueba
$ADB shell dumpsys battery unplug; $ADB shell dumpsys battery set level 64; sleep 3
decir 'nexa avisame cuando la batería llege a 30%' 4
decir 'nexa dime cuando mi celular este en 20%' 4
decir 'nexa que tienes programado' 5
marca 'BATERIA PEDIDA' 'paso:|fin ok|bateria:|panel: dice' 30
$ADB shell dumpsys battery set level 31; sleep 6
$ADB shell dumpsys battery set level 29; sleep 8
marca 'BATERIA 29' 'bateria:|panel: dice' 20
$ADB shell dumpsys battery set level 19; sleep 8
marca 'BATERIA 19' 'bateria:|panel: dice' 20
decir 'nexa avisame cuando me quede poca pila' 4
decir 'nexa cancela el aviso de la batería' 4
$ADB shell dumpsys battery set level 10; sleep 6
marca 'BATERIA CANCELADA' 'paso:|fin ok|bateria:|panel: dice' 30
$ADB shell dumpsys battery reset
$ADB shell input keyevent 3; sleep 2
echo "=== fin del tramo 11 ==="
