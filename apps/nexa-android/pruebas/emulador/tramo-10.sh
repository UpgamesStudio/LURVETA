# Tramo 10 (0.6.6): el hilo de la conversación. Su pedido del 24 de diciembre: «mejórale la memoria y contexto, que pueda
# seguir el hilo en este modo». Conversaciones completas de 8 a 10 vueltas, no frases sueltas, que mezclan las reglas del
# teléfono, el hilo y la charla del servidor; con dictados mal escritos; y midiendo cuánto tarda cada vuelta.
# Con la WhatsApp de mentira completa (WhatsReal) y contactos inventados.
preparar
n=0
for c in "Mamita:3005550101" "Nati:3005550103"; do
  n=$((n+1))
  $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true
done
$ADB shell pm grant com.lurveta.nexa android.permission.READ_CONTACTS > /dev/null 2>&1 || true
OYENTE=com.lurveta.nexa/com.lurveta.nexa.MensajesNexa
$ADB shell cmd notification allow_listener $OYENTE
sleep 3
gancho "--es wa_prueba 1" 1
gancho "--es wareal 1" 1
gancho "--es oido_prueba 1" 1
# (el final del audio no se mira: a veces queda escrito justo después de «conversación: abierta», y parecía que no oía)
# ¿Quedó oyendo sola? Lo último que hizo es escuchar (tras una pregunta) o dejar la conversación abierta (tras contestar o tras el audio)
oye() { local i u; for i in $(seq 1 25); do u="$($ADB logcat -d -s ManosNexa | grep -E 'panel: dice|WAREAL REPRODUCE|conversación: |panel: escuchando' | tail -1)"; echo "$u" | grep -qE 'conversación: abierta|panel: escuchando' && { echo "seguía oyendo sin «nexa»: sí"; return; }; echo "$u" | grep -q 'conversación: cerrada por silencio' && { echo "seguía oyendo sin «nexa»: sí, y se cerró sola por silencio"; return; }; sleep 1; done; echo "seguía oyendo sin «nexa»: no"; }
$ADB logcat -c || true
echo "=== 0.6.6 EL HILO DE LA CONVERSACION ==="

# 1. Audios y mensajes en «Te escucho»: un solo «nexa» y después todo sin él, como habla él
$ADB shell input keyevent 3; sleep 2
decir 'nexa pon el audio de mamita' 1
espera_n 'WAREAL REPRODUCE' 1 40
oye
# (se espera el número de vuelta: al terminar un audio suena solo el siguiente, y contar audios se adelantaba)
gancho "--es oido 'y ahora el otro'" 1
espera_n 'hilo: vuelta 2 ' 1 40
oye
gancho "--es oido 'el de antes'" 1
espera_n 'hilo: vuelta 3 ' 1 40
oye
gancho "--es oido 'y ella k dijo'" 1
espera_n 'hilo: vuelta 4 ' 1 40
oye
gancho "--es oido 'y de nati'" 1
espera_n 'hilo: vuelta 5 ' 1 40
oye
gancho "--es oido 'repitelo'" 1
espera_n 'hilo: vuelta 6 ' 1 30
oye
gancho "--es oido 'no a mamita'" 1
espera_n 'hilo: vuelta 7 ' 1 40
oye
gancho "--es oido 'sí'" 1            # el último era un audio y preguntó si lo quería oír: ahora sí suena, y de ahí sigue el hilo al volver
espera_n 'hilo: vuelta 8 ' 1 40
oye
gancho "--es oido 'gracias'" 1
espera_n 'panel: callada por la persona' 1 15
sleep 3
marca 'AUDIOS Y MENSAJES' 'panel: callada|paso:|fin ok|hilo:|conversación:|prueba: WAREAL|panel: dice|musica|video|buscar' 80

# 2. Cerrar el panel y volver poco después: sigue el hilo
$ADB shell input keyevent 3; sleep 6
decir 'nexa y ahora el otro' 1
espera_n 'WAREAL REPRODUCE' 1 40
sleep 4
marca 'CERRAR Y VOLVER' 'paso:|fin ok|hilo:|prueba: WAREAL|panel: dice|musica|video' 30
gancho "--es wareal 0" 1

# 3. Volumen, brillo, la charla, «mándale eso» y una corrección (reglas, hilo y servidor en el mismo hilo)
gancho "--es chat_prueba si" 1             # la mensajería de mentira hace de WhatsApp para «mándale eso a Nati»
$ADB shell input keyevent 3; sleep 2
decir 'nexa sube el volumen' 4
decir 'nexa mas' 4
decir 'nexa bajale' 4
decir 'nexa baja el brillo' 4
decir 'nexa un poco mas' 4
decir 'nexa que es un agujero negro' 1
espera_n 'fin ok' 1 30
sleep 6
decir 'nexa repite' 4
decir 'nexa mandale eso a Nati' 1
espera_n 'mensajes: enviado y comprobado\|No encontré\|No envié' 1 50
sleep 5
gancho "--es chat_prueba no" 1
decir 'nexa habla mas despacio' 4
decir 'nexa mas' 4
decir 'nexa velocidad normal' 4
echo "a la charla: $(grep 'POST /nexus/chat' "$S/servidor-prueba${SUFIJO}.txt" | tail -n 3 | tr '\n' ' ')"
marca 'MEZCLA' 'paso:|fin ok|hilo:|prueba: WAFALSO|prueba: WAREAL|panel: dice' 80

# 4. La agenda por días, música, y «olvida eso»
$ADB shell input keyevent 3; sleep 2
decir 'nexa que tengo hoy' 5
decir 'nexa y mañana' 5
decir 'nexa y el sabado' 5
decir 'nexa pon despacito en youtube' 2
espera_n 'paso: .*despacito' 1 40                  # que termine de buscar antes de «ese no» (ocupada, la orden espera)
sleep 3
decir 'nexa ese no' 5
decir 'nexa olvida eso' 4
decir 'nexa el otro' 5
decir 'nexa repitelo' 4
$ADB shell input keyevent 3; sleep 2
marca 'AGENDA Y OLVIDAR' 'paso:|fin ok|hilo:|panel: dice' 60
echo "=== fin del tramo 10 ==="
