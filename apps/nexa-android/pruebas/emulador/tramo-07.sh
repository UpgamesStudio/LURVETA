# Tramo 07: el PIN dictado, diez veces seguidas. Comprueba que en todo lo que escribe el proceso de Nexa (también las
# líneas de Android, no solo las de Nexa) nunca aparecen las cifras del PIN de prueba ni sus palabras.
PERMISOS="CAMERA"
preparar
gancho "--es oido_prueba 1"
gancho "--es pin_prueba 1" 1
$ADB shell input keyevent 3; sleep 2
CRUDO7="$RUNNER_TEMP/nexa-crudo-07.txt"; : > "$CRUDO7"
# Con la etiqueta de quien escribe cada línea, para saber si fue Nexa o Android
guarda7() { $ADB logcat -d -v tag --pid="$($ADB shell pidof com.lurveta.nexa | tr -d '\r')" >> "$CRUDO7" 2>/dev/null || true; }
apaga7() { $ADB shell input keyevent 223; sleep 3; }
$ADB shell locksettings set-disabled false || true
$ADB shell locksettings set-pin 1234 || echo "no se pudo poner PIN"
sleep 2
echo "=== 0.6 PIN DIEZ VECES ==="
for k in 1 2 3 4 5 6 7 8 9 10; do
  $ADB logcat -c || true
  apaga7
  decir 'nexa abre los ajustes' 9
  gancho "--es secreto 'uno dos tres cuatro'" 9
  gancho "--es estado pin-$k" 1
  echo "vuelta $k: $($ADB logcat -d -s ManosNexa | grep -E 'prueba: estado pin-'$k':|desbloqueo: (listo|ese PIN no entró)' | sed 's/.*ManosNexa: //' | tr '\n' ' ')"
  guarda7
  $ADB shell input keyevent 3; sleep 2
done
echo "--- PIN DIEZ VECES ---"
echo "líneas revisadas del proceso de Nexa: $(wc -l < "$CRUDO7" | tr -d ' ')"
# Las líneas «Davey!» y «app_time_stats» del dibujado de Android traen tiempos y contadores del sistema (no lo que se dictó): una cifra
# como 1234 puede salir ahí por casualidad, así que no cuentan como el PIN.
PIN7() { grep -vE 'OpenGLRenderer: Davey!|EGL_emulation: app_time_stats' "$CRUDO7" | grep -E '(^|[^0-9])1234([^0-9]|$)|uno dos tres|1 2 3 4'; }
echo "veces que salieron las cifras o las palabras del PIN: $(PIN7 | wc -l | tr -d ' ')"
# Dónde, con las cifras tapadas y la etiqueta de quien la escribió
PIN7 | sed -E 's/1234/####/g; s/uno dos tres( cuatro)?/(palabras del PIN)/g; s/1 2 3 4/# # # #/g' | cut -c1-200 | head -n 10 | sed 's/^/  en: /' || true
$ADB shell locksettings clear --old 1234 || true
gancho "--es pin_prueba 0" 1

echo "=== 0.6 BILLETE REAL DE 2 MIL: lo que lee el lector de verdad (punto 44) ==="
# Fotos reales con la serie y la mano tapadas (billetes-reales/LEEME.md). Además: giradas, a media luz, sin el «2» grande,
# y el reverso sin el «2» ni el «DOS»: ahí no debe salir ningún valor, y nunca «mil pesos».
BR="$RUNNER_TEMP/billete-real"; mkdir -p "$BR"
cp apps/nexa-android/pruebas/emulador/billetes-reales/2000-frente.jpg "$BR/f.jpg"
cp apps/nexa-android/pruebas/emulador/billetes-reales/2000-reverso.jpg "$BR/r.jpg"
for f in "$BR"/*.jpg; do
  n=$(basename "$f")
  $ADB push "$f" "/data/local/tmp/$n" > /dev/null 2>&1 || true
  $ADB shell "chmod 644 /data/local/tmp/$n; run-as com.lurveta.nexa cp /data/local/tmp/$n files/$n" > /dev/null 2>&1 || true
done
# Las variantes se hacen en el teléfono (el Android de prueba no trae ImageMagick)
for v in "f.jpg>f-girado.jpg:girar=90" "r.jpg>r-girado.jpg:girar=180" "f.jpg>f-oscuro.jpg:luz=45" "r.jpg>r-oscuro.jpg:luz=45" \
         "f.jpg>f-sin2.jpg:tapar=150,40,305,230" "r.jpg>r-sin2.jpg:tapar=55,110,195,325" \
         "r.jpg>r-sin2-sindos.jpg:tapar=55,110,195,325;tapar=1220,640,1545,790"; do
  gancho "--es variante_foto '$v'" 2
done
echo "fotos del billete en el teléfono: $($ADB shell "run-as com.lurveta.nexa ls files" | grep jpg | tr '\r\n' '  ')"
$ADB logcat -c || true
for n in f r f-girado r-girado f-oscuro r-oscuro f-sin2 r-sin2 r-sin2-sindos; do
  gancho "--es lector_archivo $n.jpg" 1
  espera_n "LECTOR $n.jpg fin\|LECTOR $n.jpg falló\|LECTOR $n.jpg no se pudo" 1 40
done
$ADB logcat -d -s ManosNexa | grep 'prueba: LECTOR' | sed 's/.*prueba: //' || true
echo "--- LECTOR BILLETE REAL ---"
# Y por el camino de verdad: «¿de cuánto es este billete?» con dos fotos del frente
gancho "--es oido_prueba 1"
gancho "--es camara_fotos f.jpg,f.jpg" 1
$ADB logcat -c || true
decir 'nexa de cuanto es este billete' 1
espera_n 'billete: intento 1' 1 45
sleep 6
gancho "--es oido 'gracias'" 3
$ADB logcat -d -s ManosNexa | grep -E 'paso:|fin ok|billete:|lector:|panel: dice' | tail -n 20 || true
echo "--- BILLETE REAL POR LA CAMARA ---"
# Y el reverso sin el «2» ni el «DOS»: no dice ningún valor
gancho "--es camara_fotos r-sin2-sindos.jpg,r-sin2-sindos.jpg" 1
$ADB logcat -c || true
decir 'nexa de cuanto es este billete' 1
espera_n 'billete: intento' 1 45
sleep 25
gancho "--es oido 'no'" 4
$ADB logcat -d -s ManosNexa | grep -E 'paso:|fin ok|billete:|lector:|panel: dice' | tail -n 20 || true
echo "--- BILLETE SIN NUMERO POR LA CAMARA ---"

# espera_libre [segundos]: espera a que Nexa termine lo anterior y cierre su panel (sin adivinar tiempos)
espera_libre() {
  local i
  for i in $(seq 1 "${1:-40}"); do
    timeout 10 $ADB shell "$B --es libre si" > /dev/null 2>&1 || true
    sleep 1
    [ "$(timeout 10 $ADB logcat -d -s ManosNexa | grep 'prueba: libre=' | tail -n 1 | grep -c 'libre=si')" -ge 1 ] && return 0
  done
  echo "NEXA SIGUIÓ OCUPADA: $(timeout 10 $ADB logcat -d -s ManosNexa | grep 'prueba: libre=' | tail -n 1)"
  return 0
}
echo "=== 0.6 MIRA: «y este», «qué es esto», «mira esta moneda» (punto 44, su reporte: «cuando digo mira no funciona») ==="
FM='mirar:|billete: intento|cámara: foto|panel: dice|paso:|fin ok|prueba: olvidé'
# La escena anterior puede quedar preguntando («¿Quieres que Nexa lo mire por internet?»): se contesta y se cierra
gancho "--es oido 'no'" 4
$ADB shell input keyevent 3; sleep 4
espera_libre 60
# 1. Recién usada la cámara: «y este» mira otra vez por la cámara, en el mismo modo (billete)
gancho "--es camara_fotos r.jpg,r.jpg" 1
$ADB logcat -c || true
decir 'nexa y este' 1
espera_n 'fin ok' 1 60
sleep 4
gancho "--es oido 'gracias'" 3
marca 'Y ESTE TRAS LA CAMARA' "$FM" 30
# 2. Sin cámara reciente y sin la app de cámara delante: «qué es esto» pregunta, y «la pantalla» describe la pantalla
gancho "--es olvida_camara si" 1
$ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
decir 'nexa que es esto' 1
espera_n 'fin ok' 1 30
sleep 5
gancho "--es oido 'la pantalla'" 1
espera_n 'fin ok' 2 40
gancho "--es oido 'gracias'" 3
marca 'QUE ES ESTO SIN PISTA' "$FM" 30
# 3. Sin cámara reciente, «y ahora» no abre la cámara
gancho "--es olvida_camara si" 1
$ADB logcat -c || true
$ADB shell input keyevent 3; sleep 2
decir 'nexa y ahora' 1
espera_n 'fin ok' 1 40
gancho "--es oido 'gracias'" 3
marca 'Y AHORA SIN CAMARA' "$FM" 30
# 4. «Mira esta moneda»: la cámara al frente, no la pantalla
gancho "--es camara_fotos f.jpg" 1
$ADB logcat -c || true
decir 'nexa mira esta moneda' 1
espera_n 'cámara: foto' 1 45
sleep 4
gancho "--es oido 'gracias'" 3
marca 'MIRA ESTA MONEDA' "$FM" 30

echo "=== 0.6 ALMA: las frases que aprobó, sin repetir, y «más seria» vuelve a lo corto (punto 32) ==="
# El alma solo cambia lo que dice después de hacerlo: el volumen tiene que quedar igual que sin ella
FA2='alma:|panel: dice|fin ok|volumen'
gancho "--es alma si" 1
$ADB shell input keyevent 3; sleep 2
decir 'nexa volumen al 30' 1; espera_n 'fin ok' 1 30; gancho "--es oido 'gracias'" 3
$ADB logcat -c || true
for k in 1 2 3; do
  decir 'nexa sube el volumen' 1; espera_n 'fin ok' $k 30; gancho "--es oido 'gracias'" 3
done
echo "volumen tras subir tres veces: $($ADB shell cmd media_session volume --stream 3 --get 2>/dev/null | grep -o 'volume is [0-9]*' | head -1)"
decir 'nexa que hora es' 1; espera_n 'fin ok' 4 30; gancho "--es oido 'gracias'" 3
marca 'ALMA TIERNA' "$FA2" 40
decir 'nexa mas seria' 1; espera_n 'fin ok' 1 30; gancho "--es oido 'gracias'" 3
decir 'nexa sube el volumen' 1; espera_n 'fin ok' 2 30; gancho "--es oido 'gracias'" 3
decir 'nexa mas tierna' 1; espera_n 'fin ok' 3 30; gancho "--es oido 'gracias'" 3
marca 'ALMA SERIA' "$FA2" 40
gancho "--es alma no" 1

echo "=== 0.6 COSTUMBRES: dos al día, primero pide permiso y con su «sí» la propone (punto 34) ==="
# Ajustes hace de juego; un reloj fijo hace de «las 8:05 de la noche» de días seguidos
FC2='costumbre:|panel: dice|fin ok|prueba: costumbre'
delante() { $ADB shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity' | tr -d '\r'; }
espera_libre 60
# Que la hayan cerrado hace poco calla las costumbres (0.6.1, «cerrar es cerrar»): aquí se empieza como si nadie la cerró
gancho "--es olvida_cierre si" 1
gancho "--es costumbre_borrar si" 1
gancho "--es costumbre_tipo com.android.settings=juego" 1
for d in 19997 19998 19999; do gancho "--es costumbre_vio 'com.android.settings|juego|Ajustes|$d|20'" 1; done
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
# 1. El primer día que ya es costumbre: pide permiso; «sí» la deja propuesta
gancho "--es costumbre_reloj '20000|20|5'" 1
espera_libre 40
gancho "--es costumbre_revisar si" 1
espera_n 'costumbre: pido permiso' 1 20
espera_n 'panel: escuchando (una respuesta)' 1 20
gancho "--es oido 'sí'" 1
espera_n 'costumbre: contestó' 1 20
sleep 4
# en el mismo día no vuelve a preguntar por ella
gancho "--es costumbre_reloj '20000|20|12'" 1
espera_libre 40
gancho "--es costumbre_revisar si" 2
marca 'COSTUMBRE PERMISO' "$FC2" 30
# 2. Al día siguiente la propone ella; con «sí» abre la app
gancho "--es costumbre_reloj '20001|20|5'" 1
espera_libre 40
gancho "--es costumbre_revisar si" 1
espera_n 'costumbre: propongo' 1 20
espera_n 'panel: escuchando (una respuesta)' 1 20
gancho "--es oido 'sí, ábrelo'" 1
espera_n 'costumbre: contestó' 1 20
sleep 5
echo "tras el sí, delante: $(delante)"
marca 'COSTUMBRE PROPUESTA' "$FC2" 30
# 3. De noche no habla primero
gancho "--es costumbre_reloj '20002|22|0'" 1
espera_libre 40
gancho "--es costumbre_revisar si" 2
marca 'COSTUMBRE DE NOCHE' "$FC2" 20
gancho "--es costumbre_reloj real" 1
gancho "--es costumbre_tipo ninguno" 1
gancho "--es costumbre_borrar si" 1
$ADB shell input keyevent 3; sleep 2

echo "=== 0.6 CONTESTO POR TI: contesta en Business por ti, nunca en WhatsApp normal ni en grupos, avisa lo urgente y te cuenta al volver (punto 41) ==="
# Un WhatsApp de mentira pone las notificaciones (con su botón «Responder»); el servidor simulado hace de /nexus/atender
OYENTE=com.lurveta.nexa/com.lurveta.nexa.MensajesNexa
FC3='contesto:|panel: dice|panel: escuchando|panel: página|WAFALSO RESPUESTA|fin ok|prueba: contesto|POST /nexus'
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
$ADB shell cmd notification allow_listener $OYENTE
espera_n 'mensajes: acceso a notificaciones activo' 1 20
gancho "--es wa_prueba 1" 1
gancho "--es contesto_borrar todo" 1
gancho "--es contesto_ritmo 1500" 1
gancho "--es contesto_vigia 3000" 1
curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?resumen_lurveta=si&urgente_lurveta=no"; echo
decir 'nexa mamita es mi mamá' 6
marca 'CONTESTO FAMILIA' "$FC3" 10
# 1. La primera vez sale la pantalla 4-1; «empezar» lo enciende en el servidor con los dos canales
decir 'nexa responde mis mensajes mientras estoy en el gym por dos horas' 2
espera_n 'panel: página «contesto por ti»' 1 25
espera_n 'panel: escuchando (una respuesta)' 1 25
sleep 1; foto e07-41-activar
gancho "--es oido 'empezar'" 1
espera_n 'contesto: encendido' 1 25
espera_n 'panel: página aparte «contesto por ti, en curso»' 1 15
sleep 1; foto e07-41-curso
sleep 5
marca 'CONTESTO ENCENDIDO' "$FC3" 30
grep -E "POST /nexus/ausencia" "$S/servidor-prueba${SUFIJO}.txt" | tail -n 2
# 2. Un cliente por Business: le contesta la voz de clientes, desde la notificación
gancho "--es wa_aviso 'id=41;app=business;chat=Carlos Ruiz;textos=Hola, cuánto vale el reloj azul?'" 1
espera_n 'WAFALSO RESPUESTA a Carlos Ruiz' 1 25
gancho "--es wa_aviso 'id=41;app=business;chat=Carlos Ruiz;textos=Hola, cuánto vale el reloj azul?|El de la foto, para regalar'" 1
espera_n 'WAFALSO RESPUESTA a Carlos Ruiz' 2 25
sleep 2
marca 'CONTESTO CLIENTE' "$FC3" 30
# 3. En WhatsApp normal y en un grupo de Business no contesta nada
gancho "--es wa_aviso 'id=42;app=whatsapp;chat=Pedro;textos=Hola, estás?'" 1
gancho "--es wa_aviso 'id=43;app=business;grupo=1;chat=Ventas;de=Ana;textos=Hola a todos'" 1
gancho "--es cuido codigos=0" 0
gancho "--es wa_aviso 'id=46;app=business;chat=85432;textos=Tu código de verificación es 482913'" 1
sleep 8
marca 'CONTESTO NUNCA' "$FC3" 30
# 4. La familia, con su trato
gancho "--es wa_aviso 'id=44;app=business;chat=Mamita;textos=Hola mijo, vas a almorzar?'" 1
espera_n 'WAFALSO RESPUESTA a Mamita' 1 25
sleep 2
marca 'CONTESTO MAMITA' "$FC3" 20
# 5. Lo urgente: la pantalla ámbar primero, y solo después «ya le avisé»
gancho "--es wa_aviso 'id=45;app=business;chat=Nati;textos=Es urgente, se me quedaron las llaves adentro'" 1
espera_n 'panel: página «es urgente»' 1 25
sleep 2; foto e07-41-urgente
espera_n 'WAFALSO RESPUESTA a Nati' 1 25
espera_n 'parece urgente. ¿Te lo leo?' 1 20; sleep 6
gancho "--es oido 'sí, léelo'" 1; espera_n 'panel: dice «Nati dice que es urgente' 1 15; sleep 8
gancho "--es oido 'después'" 1
sleep 4
marca 'CONTESTO URGENTE' "$FC3" 30
# 5b. Con el celular en silencio: sale la pantalla, sin voz y sin abrir el micrófono
$ADB shell cmd notification set_dnd priority > /dev/null 2>&1 || true; sleep 1
# (otra persona: lo urgente de Nati ya salió hace un momento, y Nexa no lo repite)
gancho "--es wa_aviso 'id=48;app=business;chat=Laura Gil;textos=Es urgente, necesito que me llames ya'" 1
espera_n 'panel: página «es urgente»' 1 25; sleep 2; foto e07-41-urgente-en-silencio; sleep 32
$ADB shell cmd notification set_dnd off > /dev/null 2>&1 || true
marca 'CONTESTO SILENCIO' "$FC3" 30
# 6. Lo urgente del chat de Lurveta: lo ve el servidor y llega como un aviso de Nexa, sin el texto
curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?urgente_lurveta=si"; echo
espera_n 'contesto: aviso de Lurveta (urgente)' 1 25
espera_n 'panel: página «es urgente»' 2 20
sleep 8
gancho "--es oido 'después'" 1
curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?urgente_lurveta=no"; echo
sleep 4
marca 'CONTESTO LURVETA' "$FC3" 30
# 7. «Ya volví»: lo apaga en el servidor y cuenta con quién habló (pantalla 4-5); lo urgente primero
decir 'nexa ya volví' 2
espera_n 'panel: página «mientras no estabas»' 1 25
sleep 8
sleep 1; foto e07-41-resumen
# Son cinco y no caben en una frase: pide el resto, y la pregunta del final sigue esperando su respuesta
gancho "--es oido 'sigue'" 1; espera_n 'panel: dice «.*Te leo los chats' 1 30; sleep 8
gancho "--es oido 'listo'" 1
sleep 4
marca 'CONTESTO VOLVÍ' "$FC3" 30
grep -E "POST /nexus/ausencia|POST /nexus/atender|GET /nexus/ausencia" "$S/servidor-prueba${SUFIJO}.txt" | tail -n 12
# 8. Apagado, ya no contesta
gancho "--es wa_aviso 'id=47;app=business;chat=Sofia Gomez;textos=Hola, tienes el reloj negro?'" 1
sleep 6
marca 'CONTESTO APAGADO' "$FC3" 20
gancho "--es contesto_borrar todo" 1
gancho "--es contesto_ritmo -1" 1
gancho "--es contesto_vigia -1" 1
gancho "--es wa_prueba 0" 1
$ADB shell input keyevent 3; sleep 2

echo "=== 0.6.1 MENSAJES COMO EN SU TELÉFONO: «escríbele a Nati que se apure», «escribe te amo a Nati», sin preguntas y sin falso «no salió» ==="
# El WhatsApp de mentira ahora entrega su campo vacío como el de verdad: con la pista «Mensaje» como texto. Así salía
# en su celular «Lo dejé escrito a Nati, pero no salió» cuando sí había salido.
FN='paso:|fin ok|mensajes:|panel: dice|panel: muestra|prueba: WAFALSO|conversación:'
# Sus contactos de mentira (cada tramo corre en un Android nuevo)
n=0
for c in "Mamita:3005550101" "Nati:3005550103"; do
  n=$((n+1))
  $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true
done
$ADB shell pm grant com.lurveta.nexa android.permission.READ_CONTACTS > /dev/null 2>&1 || true
gancho "--es chat_prueba si" 1
$ADB shell input keyevent 3; sleep 3
espera_libre 40
$ADB logcat -c || true
# 1. Su orden: «escríbele a Nati que se apure». Sale «Apúrate», una vez, y lo da por enviado
decir 'nexa escríbele a nati que se apure' 1
espera_n 'mensajes: enviado y comprobado|mensajes: toqué enviar' 1 40
sleep 4
marca 'QUE SE APURE' "$FN" 40
espera_libre 40
# 2. «escribe te amo a nati» sin un chat delante: es un mensaje para Nati, no «no hay dónde escribir»
$ADB shell input keyevent 3; sleep 3
decir 'nexa escribe te amo a nati' 1
espera_n 'mensajes: enviado y comprobado|mensajes: toqué enviar|No hay dónde escribir' 2 40
sleep 4
marca 'TE AMO A NATI' "$FN" 40
espera_libre 40
# 3. Tocar «Enviar ya» en la hoja lo manda de una, sin otro «¿lo envío?»
$ADB shell input keyevent 3; sleep 3
decir 'nexa dile a mamita que me llame' 1
espera_n 'panel: dice «A Mamita, por WhatsApp' 1 30
gancho "--es boton ya" 1
espera_n 'mensajes: enviado y comprobado|mensajes: toqué enviar|No lo envié todavía' 1 30
sleep 4
marca 'ENVIAR YA' "$FN" 30
espera_libre 40
echo "preguntas en las tres escenas: $(timeout 10 $ADB logcat -d -s ManosNexa | grep -E 'panel: dice «' | grep -c '¿')"

echo "=== 0.6.1 SOLO CON LA VOZ: tres órdenes seguidas sin tocar nada, y la hoja «Te escucho» solo cuando tocas la burbuja ==="
FV='panel: muestra|panel: escuchando|panel: escucha cancelada|panel: dice|conversación:|paso:|fin ok|costumbre:|prueba: no había|prueba: hablar primero'
$ADB shell input keyevent 3; sleep 3
espera_libre 40
$ADB logcat -c || true
decir 'nexa qué hora es' 1
espera_n 'conversación: abierta' 1 30
gancho "--es oido 'sube el volumen'" 1
espera_n 'conversación: abierta' 2 30
gancho "--es oido 'qué hora es'" 1
espera_n 'conversación: abierta' 3 30
gancho "--es oido 'listo gracias'" 4
marca 'TRES POR VOZ' "$FV" 40
espera_libre 40
# Tocar la burbuja sí abre la hoja; cancelarla es cerrar: en un minuto no vuelve a salir nada, ni una costumbre
gancho "--es dial abre" 3
gancho "--es dial hoja_cancelar" 3
gancho "--es calla si" 1
gancho "--es costumbre_reloj '20009|20|5'" 1
gancho "--es costumbre_revisar si" 2
sleep 55
marca 'CERRAR ES CERRAR' "$FV" 30
$ADB shell input keyevent 3; sleep 2
gancho "--es chat_prueba no" 1

echo "=== 0.6.1 OÍDO PROPIO: «nexa» con el oído de Nexa dentro del teléfono, su registro corto y el aviso real ==="
FO='escucha:|prueba: oído propio|prueba: el oído propio|prueba: registro de la escucha|prueba: diario|panel: dice|conversación:|paso:|fin ok'
$ADB shell input keyevent 3; sleep 2
espera_libre 40
$ADB shell pm grant com.lurveta.nexa android.permission.RECORD_AUDIO > /dev/null 2>&1 || true
gancho "--es escucha 1" 4
$ADB logcat -c || true
gancho "--es oido_propio 1" 2
espera_n 'escucha: oído propio de prueba' 1 40
gancho "--es oido_propio_oye 'nexa abre ajustes'" 2
espera_n 'fin ok' 1 40
sleep 3
marca 'DESPIERTA CON NEXA' "$FO" 40
$ADB shell input keyevent 3; sleep 2
espera_libre 40
gancho "--es oido_propio_oye 'pon la siguiente canción'" 5
marca 'SIN NEXA NO DESPIERTA' "$FO" 20
gancho "--es oido_propio_sordo 1" 2
espera_n 'escucha: no se oye «nexa»' 1 40
sleep 6
marca 'NO TE ESTOY OYENDO' "$FO" 20
gancho "--es oido_propio_sordo 0" 2
espera_n 'escucha: vuelve a oír «nexa»' 1 40
marca 'VUELVE A OÍR' "$FO" 20
espera_libre 40
decir 'nexa copia el registro de la escucha' 2
espera_n 'escucha: copié el registro de la escucha' 1 30
gancho "--es oido_propio_diario si" 3
marca 'REGISTRO DE LA ESCUCHA' "$FO" 90

echo "=== 0.6.2 DETECTOR PROPIO: los modelos de la APK oyen «nexa» en audio grabado (el emulador no tiene micrófono) ==="
# Voces de espeak-ng hechas aquí mismo; el audio solo pasa por el emulador y no se guarda en ningún resultado.
command -v espeak-ng > /dev/null 2>&1 || { sudo apt-get install -y -q espeak-ng > /dev/null 2>&1 || true; }
AUD="$RUNNER_TEMP/oido-audio"; mkdir -p "$AUD"
n=0
for t in "nexa" "oye nexa" "hey nexa" "nexa, abre youtube" "conexión, anexo y nexo" "mañana hay reunión a las diez, no se te olvide" "alexa, pon música"; do
  n=$((n+1)); espeak-ng -v es-419 -w "$AUD/a$n.wav" "$t" 2> /dev/null || true
  [ -s "$AUD/a$n.wav" ] && $ADB push "$AUD/a$n.wav" /data/local/tmp/a$n.wav > /dev/null 2>&1 && \
    $ADB shell "cat /data/local/tmp/a$n.wav | run-as com.lurveta.nexa sh -c 'cat > files/a$n.wav'" > /dev/null 2>&1 || true
  echo "audio a$n: $t"
done
for n in 1 2 3 4 5 6 7; do gancho "--es oido_archivo a$n.wav" 1; done
espera_n 'prueba: detector propio en a7' 1 60
marca 'DETECTOR PROPIO EN AUDIO' 'prueba: detector propio' 20

echo "=== 0.6.10 TRAS DESPERTAR NO SE DESPIERTA SOLA: el mismo «nexa» no vuelve a despertarla al reabrir el micrófono ==="
for n in 1 2 4; do gancho "--es oido_archivo_reabrir a$n.wav" 1; done
espera_n 'prueba: detector propio tras despertar en a4' 1 60
marca 'NO SE DESPIERTA SOLA' 'prueba: detector propio' 20

echo "=== 0.6.3 OÍDO PROPIO CON MICRÓFONO: lo abre y se queda; el interruptor dice lo elegido; apagado lo suelta ==="
FM='prueba: estado de la escucha|escucha: el oído propio|escucha: «Despertar con Nexa» apagado'
gancho "--es oido_propio 0" 2
gancho "--es oido_real 1" 2
espera_n 'escucha: el oído propio abre el micrófono' 1 60
sleep 20
gancho "--es estado_escucha encendido" 2
gancho "--es escucha 0" 2
espera_n 'escucha: «Despertar con Nexa» apagado; el oído propio suelta' 1 40
sleep 3
gancho "--es estado_escucha apagado" 2
gancho "--es escucha 1" 2
espera_n 'escucha: el oído propio abre el micrófono' 2 60
sleep 5
gancho "--es estado_escucha otra-vez" 2
marca 'MICROFONO DE VERDAD' "$FM" 60
gancho "--es oido_real 0" 2

echo "=== 0.6.3 MI MÚSICA: «pon mi música de Spotify» se queda en Spotify (aquí no está instalado) y no abre YouTube ==="
$ADB shell input keyevent 3; sleep 2
espera_libre 40
$ADB logcat -c || true
decir 'nexa pon mi música de spotify' 2
espera_n 'fin ok' 1 40
sleep 2
marca 'MI MUSICA' 'paso:|panel: dice|fin ok|elegir:|buscar' 30
gancho "--es escucha 0" 2
echo "--- FIN 0.6.1 ---"
