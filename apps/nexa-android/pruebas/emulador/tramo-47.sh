# Tramo 47 (0.7.0): lo que no sale del celular y lo que no hace fila. Una clave dibujada en una imagen no se manda; el PIN solo se marca en el
# bloqueo de verdad; y «nexa, cuelga» cuelga aunque Nexa esté ocupada.
preparar
P='paso:|fin ok|panel: dice|mirar:|lector:|desbloqueo:|llamada:|prueba: teclas|PINFALSO|mensajes:'
fotos() { grep -c 'POST /nexus/pantalla modo' "$S/servidor-prueba${SUFIJO}.txt" || true; }
estado_llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
curl -s -H "Authorization: Bearer prueba" 'http://localhost:8787/prueba?foto=si' > /dev/null || true
gancho "--es oido_prueba 1" 1; $ADB logcat -c || true
echo "=== CUIDADOS ==="
# 1. La imagen con un código dibujado no sale, y lo dice; la que no trae ninguno sí
A=$(fotos); gancho "--es texto_falso fotoclave" 5; foto e47-01-clave-dibujada
decir 'nexa qué hay en mi pantalla' 1; espera_n 'fin ok' 1 90; sleep 3; echo "con clave dibujada, imágenes enviadas: $(( $(fotos) - A ))"; marca 'CLAVE DIBUJADA' "$P" 30
A=$(fotos); gancho "--es texto_falso foto" 5
decir 'nexa qué hay en mi pantalla' 1; espera_n 'fin ok' 1 90; sleep 3; echo "sin clave, imágenes enviadas: $(( $(fotos) - A ))"; marca 'SIN CLAVE' "$P" 30
curl -s -H "Authorization: Bearer prueba" 'http://localhost:8787/prueba?foto=no' > /dev/null || true
$ADB shell input keyevent 3; sleep 1
# 2. El teclado de números de una app, encima del bloqueo, no es el del bloqueo; el del celular sí
$ADB shell locksettings set-pin 2580 > /dev/null 2>&1 || true; sleep 1
apaga; $ADB shell input keyevent 224; sleep 3
for i in 1 2 3 4; do $ADB shell input swipe 540 2000 540 500 $((200 + i * 100)); sleep 3; gancho "--es pin_teclas 1" 3; $ADB logcat -d -s ManosNexa | grep -q 'teclas del bloqueo 10' && break; done
echo "teclado del celular: $($ADB logcat -d -s ManosNexa | grep -o 'teclas del bloqueo .*' | tail -1)"; foto e47-02-bloqueo; $ADB logcat -c || true
$ADB shell input keyevent 4; sleep 1; gancho "--es texto_falso pinfalso" 5; gancho "--es pin_teclas 1" 3
echo "teclado de una app: $($ADB logcat -d -s ManosNexa | grep -o 'teclas del bloqueo .*' | tail -1)"; echo "sobre el bloqueo: $($ADB logcat -d -s ManosNexa | grep -c 'TEXTOFALSO pantalla pinfalso')"; foto e47-03-pin-de-una-app
marca 'PIN' "$P" 20
$ADB shell locksettings clear --old 2580 > /dev/null 2>&1 || true; $ADB shell input keyevent 224; $ADB shell wm dismiss-keyguard > /dev/null 2>&1 || true; sleep 2; $ADB shell input keyevent 3; sleep 2
# 3. Ocupada con otra cosa y con una llamada andando: «nexa, cuelga» corta lo que hace y cuelga; «nexa, cancela» solo para lo que hace
n=0; for c in "Mamita:3005550101" "Nati:3005550103"; do
  n=$((n+1)); $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true
done
gancho "--es alma no" 1; gancho "--es chat_prueba si" 1; $ADB logcat -c || true
decir 'nexa llama a Nati' 0; for i in $(seq 1 25); do [ "$(estado_llamada)" = "mCallState=2" ] && break; sleep 1; done; sleep 20; echo "llamada andando: $(estado_llamada)"
decir 'nexa dile a mamita que ya voy' 0; espera_n 'panel: dice «A Mamita, por WhatsApp' 1 30; decir 'nexa cancela' 6; echo "ocupada, «nexa, cancela»: $(estado_llamada)"
decir 'nexa dile a mamita que ya voy' 0; espera_n 'panel: dice «A Mamita, por WhatsApp' 2 30; decir 'nexa cuelga' 6; echo "ocupada, «nexa, cuelga»: $(estado_llamada), salió $($ADB logcat -d -s ManosNexa | grep -c 'WAFALSO ENVIADO')"
marca 'CUELGA OCUPADA' "$P" 40; $ADB shell input keyevent KEYCODE_ENDCALL || true
