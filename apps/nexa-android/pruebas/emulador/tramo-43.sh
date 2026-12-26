# Tramo 43 (0.7.0): frenar. Cualquier «no», de tú, de usted o de vos, para un mensaje en su cuenta atrás o mientras Nexa lo está avisando, y una
# llamada mientras dice a quién llama o cuando ya está marcando. En la duda, no sale. El tramo 44 lo repite en la versión pública.
P='paso:|fin ok|mensajes:|panel: dice|panel: callada|callada:|llamar:|prueba: WAFALSO'
estado_llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
colgar_si_hay() { [ "$(estado_llamada)" = "mCallState=0" ] || $ADB shell input keyevent KEYCODE_ENDCALL || true; }
limpia() { gancho "--es oido 'gracias'" 2; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
salio() { $ADB logcat -d -s ManosNexa | grep -c 'mensajes: enviado y comprobado\|WAFALSO ENVIADO\|WAFALSO envi'; }
preparar
n=0
for c in "Mamita:3005550101" "Nati:3005550103" "Marta:3005550104"; do
  n=$((n+1)); $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true
done
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es chat_prueba si" 1; $ADB logcat -c || true
echo "=== FRENAR ==="

# 0. Para saber que la prueba sirve: sin frenar, sí sale
decir 'nexa dile a mamita que ya voy' 1; espera_n 'mensajes: enviado y comprobado' 1 40; echo "sin frenar: salió $(salio)"; marca 'SIN FRENAR' "$P" 20; limpia
# 1. En los tres segundos, sin decir «nexa»
for x in 'no lo mande' 'cancele' 'cancele eso' 'espérese' 'déjelo así' 'olvídelo' 'pare' 'bórrelo' 'no era para ella' 'aguantá' 'nada, nada' 'uy no' 'ya no importa' 'bueno, ya no importa' 'ya no hace falta' 'no importa ya' 'ya qué' 'no más'; do
  decir 'nexa dile a mamita que ya voy' 0; espera_n 'panel: escuchando' 1 30; gancho "--es oido '$x'" 1; espera_n 'fin ok' 1 12; sleep 5
  echo "cuenta atrás, «$x»: salió $(salio), preguntó $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «No lo envié todavía')"; limpia
done
echo "--- CUENTA ATRAS ---"
# 1b. Un sí que trae un «no» sí sale; y un pedazo de su propio aviso no es la persona
for x in 'sí, no hay problema' 'dale, no importa' 'cómo no' 'mándalo así no más' 'dale no más' 'déjalo así y mándalo'; do
  decir 'nexa dile a mamita que ya voy' 0; espera_n 'panel: escuchando' 1 30; gancho "--es oido '$x'" 1; espera_n 'mensajes: enviado y comprobado' 1 40; echo "es un sí, «$x»: salió $(salio)"; limpia
done
decir 'nexa dile a mamita que no cancele nada' 0; espera_n 'panel: escuchando' 1 30; gancho "--es oido_eco 'que no canceles nada'" 0; espera_n 'mensajes: enviado y comprobado' 1 40; echo "su propio «no canceles nada»: salió $(salio)"; limpia
decir 'nexa llama a Nati' 0; espera_n 'panel: dice «Llamo a Nati' 1 30; gancho "--es oido_eco 'llamo a nati'" 0; for i in 1 2 3 4 5 6 7; do [ "$(estado_llamada)" = "mCallState=2" ] && break; sleep 1; done; echo "la llamada con su propio eco: $(estado_llamada)"; colgar_si_hay; limpia
decir 'nexa dile a mamita que no me espere' 0; espera_n 'panel: dice «A Mamita, por WhatsApp' 1 30; gancho "--es oido_eco 'no me esperes'" 0; espera_n 'mensajes: enviado y comprobado' 1 40; echo "su propia voz: salió $(salio)"; marca 'SU VOZ' "$P|panel: es su" 20; limpia
# 2. Con «nexa», encima de lo que ella está diciendo
for x in 'no lo mande' 'no se lo mande' 'cancele' 'cancele eso' 'espérese' 'déjelo así' 'bórrelo' 'no era para ella' 'todavía no' 'así no' 'quieto ahí' 'nada nada'; do
  decir 'nexa dile a mamita que ya voy' 0; espera_n 'panel: dice «A Mamita, por WhatsApp' 1 30; decir "nexa $x" 8
  echo "encima, «$x»: salió $(salio), avisó $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «A Mamita, por WhatsApp')"; limpia
done
# Con lo último cerrado por silencio y la orden entera junto al «nexa»: lo que se diga encima, sin «nexa», también vale
decir 'nexa qué hora es' 1; espera_n 'cerrada por silencio' 1 40; decir 'nexa dile a mamita que ya voy' 0; espera_n 'panel: dice «A Mamita, por WhatsApp' 1 30; gancho "--es oido 'no lo mande'" 8
echo "tras el silencio, «no lo mande»: salió $(salio), avisó $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «A Mamita, por WhatsApp')"; limpia
echo "--- ENCIMA ---"
# 3. Una llamada: dice a quién, y marca al terminar. Sin frenarla, marca
decir 'nexa llama a Nati' 0; espera_n 'panel: dice «Llamo a Nati' 1 30; espera_n 'fin ok' 1 20; for i in 1 2 3 4 5 6 7 8; do [ "$(estado_llamada)" = "mCallState=2" ] && break; sleep 1; done; echo "llamada sin frenar: $(estado_llamada)"
# …ya marcando, una palabra suelta puede ser para quien contestó: no cuelga, ni con «nexa» delante
gancho "--es oido 'no'" 2; gancho "--es oido 'espérame un momento'" 2; decir 'nexa espere' 3; echo "palabras sueltas en la llamada: $(estado_llamada)"
gancho "--es oido 'cuelgue'" 3; echo "«cuelgue» sin nexa, en la llamada: $(estado_llamada)"
# …y «nexa, no la llame» sí cuelga
decir 'nexa no la llame' 4; echo "colgó al decir que no: $(estado_llamada)"; marca 'YA MARCANDO' "$P" 30; colgar_si_hay; sleep 2; limpia
for x in 'no la llame' 'no la llames' 'no la llamés' 'cancele' 'mejor no' 'espere'; do
  decir 'nexa llama a Nati' 0; espera_n 'panel: dice «Llamo a Nati' 1 30; decir "nexa $x" 5; echo "llamada, «$x»: $(estado_llamada)"; colgar_si_hay; limpia
done
for x in 'no la llames' 'cuelgue' 'espérese'; do
  decir 'nexa llama a Nati' 0; espera_n 'panel: dice «Llamo a Nati' 1 30; gancho "--es oido '$x'" 5; echo "llamada sin «nexa», «$x»: $(estado_llamada)"; colgar_si_hay; limpia
done
echo "--- LLAMADAS ---"
# 4. Dos mensajes en una frase, con la conversación abierta y sin «nexa»: pregunta por los dos, y con «no» no sale ninguno
decir 'nexa qué hora es' 1; espera_n 'conversación: abierta' 1 30; gancho "--es oido 'dile a Nati que ya voy y a mamita que me espere'" 1; espera_n 'panel: dice «¿Le' 1 25; sleep 1; foto e43-01-los-dos
gancho "--es oido 'no'" 5; echo "los dos, con «no»: salió $(salio)"; marca 'LOS DOS' "$P|conversación:" 30
# …y «ya no importa» a una pregunta tampoco es un sí
decir 'nexa qué hora es' 1; espera_n 'conversación: abierta' 1 30; gancho "--es oido 'dile a Nati que ya voy y a mamita que me espere'" 1; espera_n 'panel: dice «¿Le' 1 25; sleep 1
gancho "--es oido 'ya no importa'" 5; echo "los dos, con «ya no importa»: salió $(salio)"; marca 'YA NO' "$P|conversación:" 30
