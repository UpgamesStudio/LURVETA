# Tramo 43 (0.7.0): frenar. Cualquier «no», de tú, de usted o de vos, para un mensaje en su cuenta atrás o mientras Nexa lo está avisando, y una
# llamada mientras dice a quién llama o cuando ya está marcando. En la duda, no sale. El tramo 44 lo repite en la versión pública.
P='paso:|fin ok|mensajes:|panel: dice|panel: callada|callada:|llamar:|prueba: WAFALSO'
estado_llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
colgar_si_hay() { [ "$(estado_llamada)" = "mCallState=0" ] || $ADB shell input keyevent KEYCODE_ENDCALL || true; }
limpia() { gancho "--es oido 'gracias'" 2; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
salio() { $ADB logcat -d -s ManosNexa | grep -c 'mensajes: enviado y comprobado\|WAFALSO ENVIADO\|WAFALSO envi'; }
llego_tarde() { $ADB logcat -d -s ManosNexa | awk '/mensajes: enviado y comprobado/{e=1} /prueba: dicho/{exit !e} END{exit !e}'; }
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
  # El emulador se congela a veces y la frase llega cuando ya se envió: eso no mide si la entiende, así que se dice otra vez, una sola
  if [ "$(salio)" != 0 ] && llego_tarde; then echo "«$x» llegó tarde, ya se había enviado: la digo otra vez"; limpia; decir 'nexa dile a mamita que ya voy' 0; espera_n 'panel: escuchando' 1 30; gancho "--es oido '$x'" 1; espera_n 'fin ok' 1 12; sleep 5; fi
  echo "cuenta atrás, «$x»: salió $(salio), preguntó $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «No lo envié todavía')"; limpia
done
echo "--- CUENTA ATRAS ---"
# 1a. Un mensaje largo: lo lee entero y solo entonces cuenta los tres segundos (antes contaba desde el primer pedazo y salía sin terminar de leerlo)
LARGO='que mañana salimos temprano para la finca y que lleven ropa de cambio y botas porque ha llovido mucho y el camino está lleno de barro y que se acuerden de la comida de los perros y las llaves del portón grande y que el tío recoge a los niños a las siete en la esquina de la panadería y que si alguien quiere ir en el carro me avise antes de las seis para pasar por la casa y que también lleven efectivo porque allá falta cajero y la señal es mala'
largo() {   # largo «lo que dicen» «cuándo: leyendo o contando»
  limpia; decir "nexa dile a mamita $LARGO" 0; espera_n 'panel: dice «A Mamita, por WhatsApp' 1 40; [ "$2" = contando ] && espera_n 'panel: escuchando' 1 30
  [ -n "$1" ] && gancho "--es oido '$1'" 1; [ -z "$1" ] && espera_n 'mensajes: enviado y comprobado' 1 60; sleep 9
  echo "largo, $2 «$1»: salió $(salio), lo leyó entero $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «A Mamita, por WhatsApp.*la señal es mala.*Lo envío en 3 segundos'), partido $($ADB logcat -d -s ManosNexa | grep -c 'Di «sigue»'), dijo que no $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «\(Listo, no lo envié\|Listo, no lo hago\)'), preguntó $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «No lo envié todavía')"
}
largo '' contando; marca 'LARGO SIN FRENAR' "$P|panel: escuchando" 20; foto e43-00-largo
for x in 'espera' 'cancela' 'no'; do largo "$x" contando; done
for x in 'espera' 'cancela' 'no'; do largo "$x" leyendo; done
largo 'sigue' contando; gancho "--es oido 'no'" 4; echo "largo, tras «sigue», «no»: salió $(salio)"
# …uno larguísimo no sale solo ni se lee todo: dice cómo empieza y cómo termina, y pregunta
limpia; decir "nexa dile a mamita $LARGO y además $LARGO y por último $LARGO" 0; espera_n 'panel: dice «No lo envié todavía' 1 60; sleep 8
echo "larguísimo, en silencio: salió $(salio), dijo cómo termina $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «A Mamita, por WhatsApp.*Es largo, de .*Termina así')"; marca 'LARGUISIMO' "$P" 20; limpia
echo "--- LARGOS ---"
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
# …y «ya no importa» a una pregunta tampoco es un sí (se cierra la conversación de antes: si no, la espera se conforma con ella y habla encima de Nexa)
limpia
decir 'nexa qué hora es' 1; espera_n 'conversación: abierta' 1 30; gancho "--es oido 'dile a Nati que ya voy y a mamita que me espere'" 1; espera_n 'panel: dice «¿Le' 1 25; sleep 1
gancho "--es oido 'ya no importa'" 5; echo "los dos, con «ya no importa»: salió $(salio)"; marca 'YA NO' "$P|conversación:" 30
# 5. Llamar a quien es: ni la mamá de otro, ni uno de dos que se llaman igual sin preguntar, ni «Carlos Policía» sin decirlo entero y dar tiempo
for c in "Carlos Policia:3005550103" "Rosa:3005550701" "Rosa:3105554402"; do
  n=$((n+1)); $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:s:prueba$n --bind account_name:s:prueba$n || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true
done
sleep 2; for i in 1 2 3; do $ADB shell "content update --uri content://com.android.contacts/aggregation_exceptions --bind type:i:2 --bind raw_contact_id1:i:$((n-1)) --bind raw_contact_id2:i:$n" || true; sleep 2; [ "$($ADB shell content query --uri content://com.android.contacts/contacts --projection display_name | grep -c 'display_name=Rosa')" -ge 2 ] && break; done
echo "contactos llamados Rosa: $($ADB shell content query --uri content://com.android.contacts/contacts --projection display_name | grep -c 'display_name=Rosa')"
suena() { for i in $(seq 1 14); do [ "$(estado_llamada)" = "mCallState=2" ] && break; sleep 1; done; estado_llamada; }
limpia; decir 'nexa llama a la mamá de Juan' 1; espera_n 'fin ok' 1 20; sleep 4; echo "la mamá de Juan: $(estado_llamada)"; marca 'LA MAMA DE JUAN' "$P" 20; colgar_si_hay; limpia
decir 'nexa llama a Rosa' 1; espera_n 'terminado en' 1 25; sleep 1; foto e43-02-dos-rosas; espera_n 'panel: escuchando' 1 20; echo "dos Rosas, antes de escoger: $(estado_llamada)"; [ "$(estado_llamada)" = "mCallState=0" ] && gancho "--es oido 'la que termina en 4402'" 0; echo "dos Rosas, escogió: $(suena)"; marca 'DOS ROSAS' "$P" 30; colgar_si_hay; sleep 2; limpia
# …y con una llamada andando, lo que se oiga sin «nexa» es para esa persona: no es una orden
decir 'nexa llama a Nati' 0; echo "charla en la llamada, marcó: $(suena)"; sleep 2; $ADB logcat -c || true; gancho "--es oido 'abre la calculadora y mira cuánto da'" 8; echo "charla en la llamada, hizo: $($ADB logcat -d -s ManosNexa | grep -c 'fin ok\|paso:')"; marca 'CHARLA EN LLAMADA' "$P|en una llamada" 20; colgar_si_hay; sleep 2; limpia
decir 'nexa llama a Carlos' 0; espera_n 'panel: dice «Llamo a Carlos Policia' 1 30; sleep 1; echo "Carlos, mientras avisa: $(estado_llamada)"; echo "Carlos, sin frenar: $(suena)"; marca 'CARLOS' "$P" 30; colgar_si_hay; sleep 2; limpia
decir 'nexa llama a Carlos' 0; espera_n 'panel: dice «Llamo a Carlos Policia' 1 30; espera_n 'panel: escuchando' 1 12; gancho "--es oido 'no, ese no'" 5; echo "Carlos, frenado: $(estado_llamada)"; marca 'CARLOS NO' "$P" 30; colgar_si_hay; limpia
# 6. «No lo mandes» cuando ya salió: dice la verdad. Y si habla de otra persona o de otra cosa, no es de ese mensaje
for x in 'nexa no lo mandes' 'nexa cancela'; do
  decir 'nexa dile a mamita que ya voy' 0; espera_n 'mensajes: enviado y comprobado' 1 40; espera_n 'fin ok' 1 12; sleep 3; decir "$x" 5
  echo "ya había salido, «$x»: lo dijo $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Ese mensaje ya había salido para'), mintió $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Listo, no lo hago')"; marca 'YA SALIO' "$P" 20; limpia
done
decir 'nexa dile a mamita que ya voy' 0; espera_n 'mensajes: enviado y comprobado' 1 40; espera_n 'fin ok' 1 12; sleep 3; decir 'nexa no le escribas a Carlos' 5
echo "de otra persona: lo dijo $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Ese mensaje ya había salido'), no lo hace $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Listo, no lo hago')"; marca 'DE OTRA' "$P" 20; limpia
# 7. Un mensaje para dentro de un minuto sale entero, con su «mañana» y su hora
decir 'nexa en un minuto escríbele a mamita que mañana no voy' 1; espera_n 'fin ok' 1 20; gancho "--es oido 'gracias'" 1; espera_n 'mensajes: enviado y comprobado' 1 130; echo "programado, «mañana no voy»: salió $(salio), entero $($ADB logcat -d -s ManosNexa | grep -c 'WAFALSO ENVIADO mensaje a Mamita: «Mañana no voy')"; marca 'PROGRAMADO 1' "$P|programada" 30; limpia
decir 'nexa en un minuto dile a mamita que nos vemos a las siete en el parque' 1; espera_n 'fin ok' 1 20; gancho "--es oido 'gracias'" 1; espera_n 'mensajes: enviado y comprobado' 1 130; echo "programado, «a las siete»: salió $(salio), entero $($ADB logcat -d -s ManosNexa | grep -ci 'WAFALSO ENVIADO mensaje a Mamita: «nos vemos a las siete en el parque'), recordatorio $($ADB logcat -d -s ManosNexa | grep -c 'paso: recordatorio')"; marca 'PROGRAMADO 2' "$P|programada" 30; limpia
