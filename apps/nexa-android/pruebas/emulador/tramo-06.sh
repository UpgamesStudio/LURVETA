# Tramo 06: lo nuevo de la 0.6, en un Android recién arrancado.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION CAMERA"
preparar
# Sin micrófono en el Android de prueba: lo que el panel «oye» llega por adb, y «hablar» dura lo que duraría la frase
gancho "--es oido_prueba 1"
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true

echo "=== 0.6 CANDADO DE BANCOS: Nexa no entra a apps de banco, de dinero ni de claves ==="
# Por su nombre: no la abre ni la busca, esté instalada o no
pedir 'abre nequi' 1
espera_n 'fin ok' 1 20
pedir 'abre mi banco' 1
espera_n 'fin ok' 2 20
echo "tras pedir un banco, delante: $($ADB shell dumpsys activity activities | grep -m1 topResumedActivity)"
marca 'BANCO POR NOMBRE' 'paso:|fin ok|panel: dice|candado:' 20

# Una app que para esta prueba cuenta como banco (Ajustes): pedirla por otro nombre tampoco la abre
gancho "--es vetada_prueba com.android.settings" 1
pedir 'abre ajustes' 1
espera_n 'fin ok' 1 20
echo "tras pedir la vetada, delante: $($ADB shell dumpsys activity activities | grep -m1 topResumedActivity)"
marca 'BANCO POR PAQUETE' 'paso:|fin ok|panel: dice|candado:|prueba: vetada' 20

# Con esa app delante (la abrió la persona): la burbuja se esconde y Nexa no lee, no captura, no toca ni escribe ahí
$ADB shell am start -a android.settings.SETTINGS > /dev/null 2>&1; sleep 4
espera_n 'candado: burbuja escondida' 1 15
foto e06-32-banco                          # «Aquí no entro», para ponerla junto a la pantalla 3-2
echo "tarjeta del banco: $($ADB logcat -d -s ManosNexa | grep -c 'panel: muestra «Aquí no entro»')"
gancho "--es vetada_prueba com.android.settings" 1
ANTES_MANOS=$(grep -c 'POST /nexus/manos' "$S/servidor-prueba${SUFIJO}.txt" || true)
ANTES_FOTO=$(grep -c 'POST /nexus/pantalla' "$S/servidor-prueba${SUFIJO}.txt" || true)
pedir 'que hay en mi pantalla' 1
espera_n 'fin ok' 1 25
pedir 'toma una captura' 1
espera_n 'fin ok' 2 20
pedir 'toca Internet' 1
espera_n 'fin ok' 3 20
pedir 'escribe hola' 1
espera_n 'fin ok' 4 20
# Ni el plan del servidor ni los pasos pensados pasan: nada de esa pantalla sale del teléfono
gancho "--es pasos '[{\"tipo\":\"tocar\",\"texto\":\"Internet\"},{\"tipo\":\"escribir\",\"texto\":\"hola\"}]'" 1
espera_n 'fin ok' 5 20
gancho "--es tarea 'activa el modo avion desde aqui'" 1
espera_n 'fin ok' 6 30
echo "al servidor con la vetada delante: manos=$(( $(grep -c 'POST /nexus/manos' "$S/servidor-prueba${SUFIJO}.txt" || true) - ANTES_MANOS )) pantalla=$(( $(grep -c 'POST /nexus/pantalla' "$S/servidor-prueba${SUFIJO}.txt" || true) - ANTES_FOTO ))"
echo "con la vetada delante, sigue delante: $($ADB shell dumpsys activity activities | grep -m1 topResumedActivity)"
marca 'BANCO DELANTE' 'paso:|fin ok|panel: dice|candado:|prueba: vetada' 40

# Lo que no toca esa app sigue sirviendo, y al salir de ella la burbuja vuelve
pedir 'prende la linterna' 1
espera_n 'fin ok' 1 20
pedir 've al inicio' 1
espera_n 'candado: burbuja de vuelta' 1 20
pedir 'apaga la linterna' 4
marca 'BANCO Y LO DEMAS' 'paso:|fin ok|candado:' 20
gancho "--es vetada_prueba ''" 1
$ADB logcat -c || true
# El nombre que se ve bajo el icono también cuenta, y las apps corrientes del celular siguen libres
gancho "--es vetadas_puestas 1" 2
gancho "--es vetada_prueba 'com.android.settings=Banco de Prueba'" 1
$ADB shell am start -a android.settings.SETTINGS > /dev/null 2>&1; sleep 4; espera_n 'candado: burbuja escondida' 1 15
for q in 'que hay en mi pantalla' 'toma una captura' 'toca Internet' 'escribe hola' 'baja la pantalla'; do n=$($ADB logcat -d -s ManosNexa | grep -c 'fin ok'); pedir "$q" 1; espera_n 'fin ok' $((n+1)) 20; done
marca 'BANCO POR SU NOMBRE VISIBLE' 'paso:|fin ok|candado:|prueba: (vetada|candado)' 40
gancho "--es vetada_prueba ''" 1; $ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true

echo "=== 0.6 SEGUIR OYENDO: los tonos y la voz de Nexa no cuentan como música ==="
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
# Con los tonos encendidos, como vienen: tres órdenes rápidas con un solo «nexa»
decir 'nexa que dia es hoy' 1
espera_n 'conversación: abierta' 1 25
gancho "--es suena_mira tras-el-tono" 1
gancho "--es oido 'cuanta bateria tengo'" 1
espera_n 'conversación: abierta' 2 25
gancho "--es oido 'que hora es'" 1
espera_n 'conversación: abierta' 3 25
gancho "--es oido 'gracias'" 1
espera_n 'conversación: cerrada por la persona' 1 15
sleep 3
marca 'TONOS Y SEGUIR' 'paso:|fin ok|conversación:|panel: tono|prueba: suena' 40

# Con un sonido de verdad, como el de otra app: también se queda oyendo, pero solo atiende órdenes cortas
gancho "--es abierta_ms 25000" 1
gancho "--es suena_de_verdad 240" 3
gancho "--es suena_mira con-sonido" 1
decir 'nexa prende la linterna' 1
espera_n 'conversación: abierta con sonido' 1 25
# lo que dice el video no es una orden: se deja pasar sin hacer nada
gancho "--es oido 'en este video les voy a mostrar como abrir whatsapp'" 2
# una orden corta sí
gancho "--es oido 'subele'" 1
espera_n 'fin ok' 2 20
espera_n 'conversación: abierta con sonido' 2 25
# aunque el video diga «nexa», lo que envía pide un sí
gancho "--es oido 'nexa dile a mamita que ya voy'" 1
espera_n 'fin ok' 3 25
sleep 2
gancho "--es oido 'no'" 4
marca 'CON SONIDO' 'paso:|fin ok|conversación:|sonido:|prueba: suena|prueba: SUENA|prueba: WAFALSO|panel: dice|escucha:' 50

# Un «nexa» que llega con otra app sonando (pudo decirlo una nota de voz): no envía sin un sí
decir 'nexa dile a mamita que ya llegue' 1
espera_n 'fin ok' 1 25
sleep 2
gancho "--es oido 'no'" 4
marca 'NEXA CON SONIDO' 'paso:|fin ok|conversación:|escucha:|prueba: WAFALSO|panel: dice' 30
gancho "--es suena_para 1" 1
espera_n 'prueba: SUENA terminó' 1 20

# El «sí» se pide con el sonido en pausa (punto 22): una música que atiende la tecla de pausa, como una app de verdad.
# Encender lo privado con el celular bloqueado, dicho mientras suena: pausa, pregunta y, con el «no», no lo enciende y la música sigue.
gancho "--es suena_como_musica 120" 3
decir 'nexa permite leer mensajes con el celular bloqueado' 1
espera_n 'fin ok' 1 25
sleep 2
gancho "--es suena_mira en-la-pregunta" 1
gancho "--es oido 'no'" 5
gancho "--es suena_mira tras-el-no" 1
marca 'SI CON PAUSA' 'paso:|fin ok|conversación:|escucha:|privado:|prueba: suena|prueba: SUENA|panel: dice' 40
gancho "--es suena_para 1" 1
espera_n 'prueba: SUENA terminó' 1 20
gancho "--es abierta_ms 0" 1
sleep 2
gancho "--es suena_mira sin-sonido" 1
# Cuando deja de sonar, todo vuelve a ser como siempre
decir 'nexa apaga la linterna' 1
espera_n 'conversación: abierta, escucho' 1 25
gancho "--es oido 'gracias'" 3
marca 'SIN SONIDO OTRA VEZ' 'paso:|fin ok|conversación:|prueba: suena|prueba: SUENA' 30

echo "=== 0.6 MENSAJES: a la persona correcta, bien escritos y enviados (puntos 35, 36, 14, 8, 10, 23 y 37) ==="
delante() { $ADB shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity' | tr -d '\r'; }
n=0
for c in "Mamita:3005550101" "Nati:3005550103" "Marta:3005550104"; do
  n=$((n+1))
  $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true
done
$ADB shell pm grant com.lurveta.nexa android.permission.READ_CONTACTS > /dev/null 2>&1 || true
gancho "--es oido_prueba 1" 1
gancho "--es chat_prueba si" 1
$ADB logcat -c || true

# 1. Su frase del 23 de diciembre, con otra app delante (los Ajustes hacen de TikTok): «pregúntale a mamita cómo está».
#    Sin preguntar de tú o de usted (0.6.1: de tú por defecto); dice el texto antes de enviarlo; va al chat de Mamita y vuelve.
$ADB shell am start -a android.settings.SETTINGS > /dev/null 2>&1; sleep 4
decir 'nexa preguntale a mamita como esta' 1
espera_n 'panel: escuchando (una respuesta)' 1 25
foto e06-21-vista                          # «Antes de enviar» con su cuenta atrás, para ponerla junto a la pantalla 2-1
sleep 6
espera_n 'mensajes: enviado y comprobado' 1 25
sleep 4
echo "tras enviarle a Mamita, delante: $(delante)"
marca 'PREGUNTALE' 'paso:|fin ok|mensajes:|panel: dice|panel: hoja|prueba: WAFALSO' 40

# 2. «Espera» en esos 3 segundos lo detiene: no sale nada
decir 'nexa dile a nati como amaneciste' 1
espera_n 'panel: escuchando (una respuesta)' 1 25
gancho "--es oido 'espera'" 6
marca 'ESPERA EL MENSAJE' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 30

# 3. Se abre el chat de otra persona (lo que pasó en TikTok): no escribe ahí ni envía, y lo dice
gancho "--es chat_prueba otro" 1
decir 'nexa dile a mamita que la quiero' 1
espera_n 'panel: escuchando (una respuesta)' 1 25
sleep 7
espera_n 'fin ok' 1 25
sleep 2
marca 'CHAT EQUIVOCADO' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 30

# 4. El botón de enviar no responde: no dice «le envié», dice que quedó escrito y no salió
gancho "--es chat_prueba mudo" 1
decir 'nexa dile a mamita que ya voy' 1
espera_n 'panel: escuchando (una respuesta)' 1 25
sleep 7
espera_n 'fin ok' 1 25
sleep 2
marca 'NO SALIO' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 30

# 5. Su frase «envíale a mamita dos teamo»: son dos mensajes que dicen «Te amo»
gancho "--es chat_prueba si" 1
decir 'nexa enviale a mamita dos teamo' 1
espera_n 'panel: escuchando (una respuesta)' 1 25
sleep 7
espera_n 'mensajes: enviado y comprobado (2 de 2)' 1 30
sleep 3
marca 'DOS TE AMO' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 30

# 6. Su caso del grupo «LOS AMO»: «escribe los amo y envía el mensaje», con el chat del grupo a la vista
gancho "--es falso_chat 'LOS AMO' --es grupo 'Marta, Mamita, Nati, Tú'" 4
decir 'nexa escribe los amo y envia el mensaje' 1
espera_n 'mensajes: enviado y comprobado' 1 25
sleep 3
foto e06-01-los-amo
marca 'LOS AMO' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 30
# …y por partes: «escribe los amo» lo deja escrito y lo dice; «envía el mensaje» lo envía
gancho "--es oido 'gracias'" 3
decir 'nexa escribe los amo' 6
gancho "--es oido 'envia el mensaje'" 1
espera_n 'mensajes: enviado y comprobado' 1 25
sleep 3
marca 'POR PARTES' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 30

# 6b. «Nexa, cancela» y «nexa, para» dichos encima, mientras avisa que lo va a enviar o en los tres segundos: no sale
gancho "--es oido 'gracias'" 3; $ADB shell input keyevent 3; sleep 1
n=0; for x in '0:cancela' '4:cancela' '0:para' '2:espera'; do n=$((n+1)); decir 'nexa dile a mamita que ya voy' 0; espera_n 'panel: dice «A Mamita, por WhatsApp' $n 25; sleep ${x%%:*}; decir "nexa ${x#*:}" 9; gancho "--es oido 'gracias'" 2; done
marca 'CANCELA ENCIMA' 'paso:|fin ok|mensajes:|panel: dice|panel: callada|callada:|prueba: WAFALSO' 80

# 7. Un texto que no escribió Nexa: antes de enviarlo lo lee y pregunta
gancho "--es oido 'gracias'" 3
gancho "--es falso_chat 'LOS AMO' --es grupo 'Marta, Mamita, Nati, Tú' --es texto hola" 4
# Un «sí» que es no tampoco envía: ni «claro que no», ni «sí, espera», ni «no, así está bien»
for t in 'claro que no' 'sí, espera' 'no, así está bien'; do decir 'nexa envia el mensaje' 6; gancho "--es oido '$t'" 5; gancho "--es oido 'gracias'" 2; done
marca 'UN SÍ QUE ES NO' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 60; $ADB logcat -c || true
decir 'nexa envia el mensaje' 6
gancho "--es oido 'si'" 1
espera_n 'mensajes: enviado y comprobado' 1 25
sleep 3
marca 'TEXTO AJENO' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 30

# 8. «Pregúntale cómo está», sin decir a quién, con un chat a la vista: va a ese chat
gancho "--es oido 'gracias'" 3
gancho "--es falso_chat Nati" 4
decir 'nexa preguntale como esta' 1
espera_n 'panel: escuchando (una respuesta)' 1 25
sleep 7
espera_n 'mensajes: enviado y comprobado' 1 25
sleep 3
marca 'AL CHAT A LA VISTA' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 30
gancho "--es oido 'gracias'" 3

# 9. Su reporte del 23 de diciembre (punto 37): «reproduzca el audio en el chat» y Nexa dijo que lo hizo sin hacerlo.
#    Con el chat abierto: toca el último audio (no el viejo) y comprueba que suena antes de decirlo.
gancho "--es falso_chat Nati --es audio 1" 4
decir 'nexa reproduzca el audio en el chat' 10
marca 'AUDIO DEL CHAT' 'paso:|fin ok|audio:|panel: dice|panel: muestra|prueba: WAFALSO' 30
gancho "--es oido 'gracias'" 3
# 10. Un audio que no arranca al tocarlo: lo intenta una vez más y admite que no suena
gancho "--es falso_chat Nati --es audio 1 --es mudo 1" 4
decir 'nexa reproduce el audio en el chat' 14
marca 'AUDIO QUE NO ARRANCA' 'paso:|fin ok|audio:|panel: dice|panel: muestra|prueba: WAFALSO' 30
gancho "--es oido 'gracias'" 3
$ADB shell input keyevent 3; sleep 2

# 11. Lo nuevo del servidor (contrato de la 0.6). Una pregunta que las reglas del teléfono dejan dudosa («si ya almorzo»,
#     sin tilde: «¿Ya almorzo?») se le pide pulir al servidor; lo pulido se dice antes de enviarlo.
#     Desde la 0.6.7, con «ya» el teléfono ya lo deja bien solo («¿Ya almorzaste?»), así que estas tres van sin «ya».
decir 'nexa preguntale a nati si almorzo' 1
espera_n 'mensajes: enviado y comprobado' 1 40
sleep 4
marca 'PULIDO' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 30
gancho "--es oido 'gracias'" 3
# 12. Si lo que devuelve el servidor trae algo que la persona no dijo (un enlace, una cifra), no se usa: sale el del teléfono
decir 'nexa preguntale a nati si salio' 1
espera_n 'mensajes: enviado y comprobado' 1 40
sleep 4
marca 'PULIDO CON TRAMPA' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 30
gancho "--es oido 'gracias'" 3
# 13. Y con un servidor que todavía no tiene esa pieza (responde 404), la app sigue como hasta hoy
decir 'nexa preguntale a nati si llego' 1
espera_n 'mensajes: enviado y comprobado' 1 40
sleep 4
marca 'SERVIDOR SIN PULIDO' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 30
gancho "--es oido 'gracias'" 3
# 14. Dicho de una forma que las reglas del teléfono no cubren: el plan del servidor trae la pregunta con su «modo»
#     (solo porque la app manda su versión) y a Mamita le llega bien escrita.
decir 'nexa sera que le preguntas a mamita como sigue' 1
espera_n 'mensajes: enviado y comprobado' 1 45
sleep 4
echo "plan del servidor con la versión de la app: $(grep -c 'POST /nexus/plan frase="sera que le preguntas a mamita como sigue" version="0.6.0"' "$S/servidor-prueba${SUFIJO}.txt" || true)"
echo "pulidos pedidos al servidor: $(grep -cE 'POST /nexus/redactar tipo="pregunta" trato="tu" dicho="si (almorzo|salio|llego)"' "$S/servidor-prueba${SUFIJO}.txt" || true) con otros campos: $(grep 'POST /nexus/redactar' "$S/servidor-prueba${SUFIJO}.txt" | grep -vcE 'otros=(ninguno|ayuda)$' || true)"
marca 'PLAN CON MODO' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO|plan' 30
gancho "--es oido 'gracias'" 3
# 15. Su pedido del 23 de diciembre (punto 4): «pregúntale a Claude…» y que le lea la respuesta. Con un asistente de
#     mentira que ya tiene una conversación vieja y contesta poco a poco: Nexa envía la pregunta, espera a que termine,
#     lee SOLO la respuesta nueva (23 letras: ni lo viejo ni el botón «Copiar») y vuelve a la app donde estaba.
gancho "--es chat_prueba asistente" 1
$ADB shell am start -a android.settings.SETTINGS > /dev/null 2>&1; sleep 4
decir 'nexa preguntale a lumen cuanto es dos mas dos' 1
espera_n 'mensajes: leo la respuesta de la app' 1 50
sleep 6
echo "tras leer la respuesta del asistente, delante: $(delante)"
marca 'PREGUNTA A UN ASISTENTE' 'paso:|fin ok|mensajes:|panel: dice|prueba: WAFALSO' 30
gancho "--es oido 'gracias'" 3
gancho "--es chat_prueba si" 1
# 16. Su reporte del 23 de diciembre (punto 9): «pon el audio que envió … en WhatsApp» terminó buscando en YouTube.
#     Sin chat a la vista y sin notificación pendiente: abre el chat de esa persona, toca su último audio y comprueba que suena.
$ADB shell input keyevent 3; sleep 2
decir 'nexa pon el audio que envio nati en whatsapp' 16
marca 'AUDIO DE ALGUIEN' 'paso:|fin ok|audio:|panel: dice|prueba: WAFALSO' 30
gancho "--es oido 'gracias'" 3

echo "=== 0.6 MANTENER LA BURBUJA: escucha mientras la sostienes, como un audio (punto 43) ==="
$ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
FM='burbuja:|panel: dice|panel: muestra|panel: escuchando|paso:|fin ok|panel: tono'
# 1. Sostenerla: avisa y escucha; lo que dice se hace al soltarla (en pruebas lo oído llega por adb)
gancho "--es dial sostener" 2
foto e06-43-sostener                       # para ponerla junto a la pantalla 1-4 aprobada
gancho "--es oido 'que hora es'" 1
gancho "--es dial soltar" 1
espera_n 'conversación: abierta' 1 25
gancho "--es oido 'no gracias'" 3
marca 'SOSTENER Y SOLTAR' "$FM|conversación:" 30
# 2. Deslizar a la izquierda mientras la sostiene: cancela y no hace nada
gancho "--es dial sostener" 2
gancho "--es dial deslizar_cancela" 4
marca 'SOSTENER Y CANCELAR' "$FM" 30
# 3. Con el dedo de verdad: presionar sin mover más de medio segundo la sostiene; soltar la suelta
sleep 3
gancho "--es dial derecha" 2
gancho "--es dial donde" 1
XY=$($ADB logcat -d -s ManosNexa | grep -oE 'burbuja: centro [0-9]+,[0-9]+' | tail -1 | grep -oE '[0-9]+,[0-9]+')
echo "burbuja en: ${XY:-no se supo}"
if [ -n "$XY" ]; then $ADB shell input swipe ${XY%,*} ${XY#*,} ${XY%,*} ${XY#*,} 1500; fi; sleep 3
marca 'SOSTENER CON EL DEDO' "$FM" 30
$ADB shell input keyevent 3; sleep 2

echo "=== 0.6 TE ESCUCHO: la hoja mientras oye, con «Escribir» y «Cancelar» (pantalla 1-3, su elección del 23 dic) ==="
# empieza en reposo: si quedó una conversación abierta, el toque la cerraría en vez de abrir la escucha
gancho "--es oido 'gracias'" 4
$ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
FH='panel: muestra|panel: escuchando|panel: escribiendo|panel: escucha cancelada|panel: «Escribir»|prueba: no había|horizonte'
# 0.6.1: la hoja sale cuando la persona toca la burbuja para hablar (con «nexa» sigue oyendo sin taparle la pantalla)
gancho "--es dial abre" 3
foto e06-13-teescucho                      # para ponerla junto a la pantalla 1-3
gancho "--es dial hoja_escribir" 3
marca 'HOJA Y ESCRIBIR' "$FH" 20
$ADB shell input keyevent 4; sleep 2; $ADB shell input keyevent 4; sleep 2
gancho "--es dial abre" 3
gancho "--es dial hoja_cancelar" 3
marca 'HOJA Y CANCELAR' "$FH" 20
$ADB shell input keyevent 3; sleep 2

echo "=== 0.6 LO BORRO: antes de borrar un recordatorio pregunta, con su hoja (pantalla 3-1) ==="
$ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
FB='panel: hoja|recordatorios:|paso:|panel: dice|fin ok'
decir 'nexa recuerdame manana a las 3 de la tarde entregar la tarea de calculo' 1
espera_n 'fin ok' 1 25
gancho "--es oido 'gracias'" 3
decir 'nexa borra lo de la tarea de calculo' 1
espera_n 'panel: hoja «¿Lo borro?»' 1 25
sleep 3
foto e06-31-borrar                         # para ponerla junto a la pantalla 3-1
gancho "--es oido 'no'" 1
espera_n 'recordatorios: con el «no» no borro nada' 1 20
sleep 3
marca 'LO BORRO Y NO' "$FB" 20
decir 'nexa borra lo de la tarea de calculo' 1
espera_n 'panel: hoja «¿Lo borro?»' 1 25
gancho "--es boton sí" 1
espera_n 'recordatorios: con el «sí» borro' 1 20
sleep 3
gancho "--es oido 'gracias'" 3
marca 'LO BORRO Y SI' "$FB" 20

echo "=== 0.6 ALGO MAS: al terminar una tarea, «¿Necesitas algo más?» y sigue oyendo (punto 5) ==="
$ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
FA='panel: dice|panel: pregunta|conversación:|panel: escuchando|paso:|fin ok'
# 1. Una tarea sin sonido: lo dice una vez, sigue oyendo, y «no gracias» cierra
# (volumen: el Android de prueba no tiene linterna, y sin tarea hecha no se ofrece)
decir 'nexa sube el volumen' 1
espera_n 'conversación: abierta' 1 25
gancho "--es oido 'no gracias'" 4
marca 'ALGO MAS Y NO' "$FA" 30
decir 'nexa baja el volumen' 1
espera_n 'conversación: abierta' 1 25
# 2. Después de «algo más», otra orden sin «nexa» se hace (y al terminarla lo vuelve a ofrecer, una vez)
gancho "--es oido 'que hora es'" 1
espera_n 'conversación: abierta' 2 25
gancho "--es oido 'gracias'" 4
marca 'ALGO MAS Y OTRA' "$FA" 30
# 3. Al poner música no lo pregunta (taparía lo que suena)
decir 'nexa pausa la musica' 5
gancho "--es oido 'gracias'" 3
marca 'SIN ALGO MAS' "$FA" 30
$ADB shell input keyevent 3; sleep 2

echo "=== 0.6 CAMARA: «toma una foto» es la cámara, no una captura de pantalla (punto 40) ==="
# Su reporte del 23 de diciembre a las 10:50: «abre la cámara» y «toma una foto» terminaron en capturas de pantalla.
$ADB shell input keyevent 3; sleep 2
gancho "--es camara_prueba si" 1
FC='foto:|panel: dice|panel: muestra|paso:|fin ok|prueba: CAMARA|captura'
# Cada foto empieza con el registro limpio, para que «fin ok» sea el de esa foto y no el de la orden anterior; y no se le
# habla mientras trabaja (una voz a media foto es otra orden: «Sigo con lo anterior»)
$ADB logcat -c || true
# 1. Su frase, sin la cámara abierta: la abre, avisa «tres, dos, uno», toca el botón y comprueba que quedó una foto nueva
decir 'nexa toma una foto' 1
espera_n 'sobre la cámara' 1 30
foto e06-35-foto                           # «Tres, dos, uno.» arriba, sobre la cámara, para ponerla junto a la pantalla 3-5
espera_n 'foto: tomada\|foto: toqué\|foto: no' 1 45
sleep 4
marca 'TOMA UNA FOTO' "$FC" 30
# 2. Con la cámara ya abierta, «una selfie»: cambia a la de adelante y dispara
decir 'nexa tomame una selfie' 1
espera_n 'foto: tomada\|foto: toqué\|foto: no' 1 45
sleep 4
marca 'SELFIE' "$FC" 30
# 3. Si el botón responde pero la foto no queda guardada, no dice «listo»: dice que no pudo comprobarlo (punto 37)
$ADB shell input keyevent 3; sleep 2
gancho "--es camara_prueba muda" 1
decir 'nexa toma una foto' 1
espera_n 'foto: tomada\|foto: toqué\|foto: no' 1 45
sleep 4
marca 'FOTO SIN GUARDAR' "$FC" 30
gancho "--es camara_prueba no" 1
$ADB shell input keyevent 3; sleep 2
gancho "--es chat_prueba no" 1
$ADB shell input keyevent 3; sleep 2

echo "=== 0.6 LLAMADAS DE WHATSAPP: decir quién llama y contestar o rechazar por voz (punto 42) ==="
# Su reporte del 23 de diciembre: «me llamaran por WhatsApp business y WhatsApp y nexa no dice quien llama».
# Esas llamadas no pasan por el teléfono: llegan como una notificación con «Contestar» y «Rechazar». La versión de
# prueba pone una igual; nadie llama a nadie.
OYENTE=com.lurveta.nexa/com.lurveta.nexa.MensajesNexa
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
$ADB shell cmd notification allow_listener $OYENTE
espera_n 'mensajes: acceso a notificaciones activo' 1 20
gancho "--es wa_prueba 1" 1
gancho "--es oido_prueba 1" 1
gancho "--es oido_estado antes-de-llamada" 1

# 1. Entra una por WhatsApp Business: dice quién y por dónde, y con «sí» pulsa «Contestar» de la notificación
gancho "--es wa_llamada 'id=7;app=business;quien=Mamita'" 1
espera_n 'panel: dice «Te llama Mamita por WhatsApp Business' 1 20
foto e06-llamada-whatsapp
gancho "--es responde 'si contesta'" 1
espera_n 'prueba: WAFALSO LLAMADA contestada' 1 15
sleep 3
gancho "--es oido_estado en-llamada" 2
# al colgar, «di nexa» vuelve
$ADB shell "$B --es wa_llamada_boton colgada --ei wa_id 7"; sleep 4
gancho "--es oido_estado tras-colgar" 2
marca 'WA CONTESTA' 'llamadas:|panel: dice|panel: pantalla de llamada|prueba: WAFALSO LLAMADA|prueba: oído|mensajes: llegó' 30

# 2. Videollamada por WhatsApp: avisa que es con cámara, y con «no» pulsa «Rechazar»
gancho "--es wa_llamada 'id=8;app=whatsapp;quien=Nati;video=1'" 1
espera_n 'panel: dice «Te llama Nati en videollamada' 1 20
gancho "--es responde 'no'" 1
espera_n 'prueba: WAFALSO LLAMADA rechazada' 1 15
sleep 3
marca 'WA RECHAZA' 'llamadas:|panel: dice|prueba: WAFALSO LLAMADA' 30

# 3. Quien llama cuelga antes de que se responda: Nexa deja de preguntar y un «sí» tardío no pulsa nada
gancho "--es wa_llamada 'id=9;app=whatsapp;quien=Marta'" 1
espera_n 'panel: dice «Te llama Marta por WhatsApp' 1 20
$ADB shell "$B --es wa_quita 9"; sleep 3
gancho "--es responde 'si'" 3
marca 'WA SE FUE' 'llamadas:|panel: dice|prueba: WAFALSO LLAMADA' 30

# 4. Una llamada que timbra no cuenta como mensaje por leer; y si nadie responde, Nexa la deja sonando sin pulsar nada
gancho "--es wa_llamada 'id=10;app=whatsapp;quien=Mamita'" 1
espera_n 'panel: dice «Te llama Mamita por WhatsApp' 1 20
gancho "--es responde 'mmm'" 4
gancho "--es responde 'mmm'" 4
$ADB shell "$B --es wa_quita 10"; sleep 3
marca 'WA NO ES MENSAJE' 'llamadas:|panel: dice|mensajes:|prueba: WAFALSO LLAMADA' 30

echo "=== 0.6 AVISOS: «avísame si llega alguna notificación» lo dice en voz alta al llegar (punto 2) ==="
# Su reporte del 23 de diciembre a las 12:41: con esa frase la 0.5 contestó con la ayuda de la web y una ruta de ajustes.
FA='avisos:|panel: dice|panel: hoja|paso:|fin ok|mensajes:|prueba: notific'
# 1. Su frase exacta: lo enciende y confirma qué va a avisar y hasta cuándo. Lo que llegó antes de pedirlo no se dice.
gancho "--es wa_aviso 'id=30;app=whatsapp;chat=Marta;textos=Hola'" 6
decir 'nexa avisame si llega alguna notificacion' 1
espera_n 'fin ok' 1 25
sleep 3
gancho "--es oido 'gracias'" 4
marca 'AVISOS ENCENDIDOS' "$FA" 30
# 2. Llega algo de una app cualquiera: dice de qué app es y su título
gancho "--es otra_aviso 'id=31;app=Instagram;paquete=com.instagram.android;titulo=A alguien le gusto tu foto;texto=Toca para verla'" 1
espera_n 'avisos: digo 1' 1 40
sleep 6
marca 'AVISO DE UNA APP' "$FA" 30
# 3. Escribe Mamita: dice quién y por dónde, y pregunta si lo lee. Con «sí», lo lee.
gancho "--es wa_aviso 'id=32;app=business;chat=Mamita;textos=Hola mijo'" 1
espera_n 'panel: dice «Mamita te escribió por WhatsApp Business' 1 40
espera_n 'panel: escuchando' 1 20
foto e06-22-aviso                          # «¿Te lo leo?», para ponerla junto a la pantalla 2-2
gancho "--es oido 'si'" 1
espera_n 'fin ok' 1 30
sleep 4
gancho "--es oido 'gracias'" 4
marca 'AVISO DE MAMITA' "$FA" 30
# 4. Una ráfaga y un grupo, seguidos: se dicen juntos, una sola vez, sin leer el grupo mensaje por mensaje
gancho "--es wa_aviso 'id=33;app=whatsapp;chat=Nati;textos=uno'" 0
gancho "--es wa_aviso 'id=33;app=whatsapp;chat=Nati;textos=uno|dos'" 0
gancho "--es wa_aviso 'id=34;app=whatsapp;chat=Familia;grupo=1;de=Ana|Luis;textos=Quien trae el pan|Yo'" 1
espera_n 'avisos: digo' 1 40
espera_n 'panel: escuchando' 1 20
gancho "--es oido 'no'" 5
marca 'AVISO EN RAFAGA' "$FA" 30
# 5. Un código de verificación y un aviso de una app de banco: eso nunca se dice en voz alta
gancho "--es cuido codigos=0" 0           # 0.7: con la lectura de códigos apagada, un aviso nunca lo dice (encendida se prueba en el 16)
gancho "--es otra_aviso 'id=35;app=Mensajes;paquete=com.google.android.apps.messaging;titulo=890123;texto=Tu codigo de verificacion es 482913'" 1
gancho "--es otra_aviso 'id=36;app=Bancolombia;paquete=com.todo1.mobile;titulo=Bancolombia;texto=Compra aprobada'" 9
marca 'AVISO SECRETO' "$FA" 30
# 6. Su pregunta de la lista: «¿cuál fue mi última notificación?» (la última es la del banco: dice de qué app y nada más) y «¿cuántas tengo?»
decir 'nexa cual fue mi ultima notificacion' 1
espera_n 'fin ok' 1 25
sleep 3
gancho "--es oido 'cuantas notificaciones tengo'" 1
espera_n 'fin ok' 2 25
sleep 3
gancho "--es oido 'gracias'" 4
marca 'ULTIMA NOTIFICACION' "$FA" 30
# 7. «ya no me avises»: lo apaga, y lo que llegue después no se dice
decir 'nexa ya no me avises' 1
espera_n 'fin ok' 1 25
sleep 3
gancho "--es oido 'gracias'" 4
gancho "--es wa_aviso 'id=37;app=whatsapp;chat=Nati;textos=sigues ahi'" 9
marca 'AVISOS APAGADOS' "$FA" 30
for k in 30 31 32 33 34 35 36 37; do $ADB shell "$B --es wa_quita $k" > /dev/null 2>&1; done; sleep 2
gancho "--es wa_prueba 0" 1
$ADB shell input keyevent 3; sleep 2

echo "=== 0.6 LO PRIVADO PIDE DESBLOQUEAR: mensajes, agenda, cámara y ubicación con el celular bloqueado (punto 24) ==="
# Lo decidió él el 23 de diciembre: «Que pida desbloquear». Con un PIN de verdad en el Android de prueba.
dormirla() { $ADB shell input keyevent 3; sleep 1; $ADB shell input keyevent 223; sleep "${1:-4}"; }
$ADB shell cmd notification allow_listener $OYENTE
gancho "--es wa_prueba 1" 1
gancho "--es wa_aviso 'id=21;app=whatsapp;chat=Mamita;textos=Hola hijo'" 2
gancho "--es pin_prueba 1" 1
gancho "--es oido_prueba 1" 1
$ADB shell locksettings set-disabled false || true
$ADB shell locksettings set-pin 1234 || echo "no se pudo poner PIN"
sleep 2
$ADB logcat -c || true
dormirla
gancho "--es estado bloqueado-con-pin" 1

# 1. Lo libre sigue libre, sin desbloquear: la hora. Y el interruptor NO se enciende con el celular bloqueado.
decir 'nexa que hora es' 6
decir 'nexa permite leer mensajes con el celular bloqueado' 6
gancho "--es estado tras-pedir-interruptor" 1
marca 'LIBRE Y SIN INTERRUPTOR' 'privado:|desbloqueo:|paso:|fin ok|mensajes:|prueba: estado' 30

# 2. «¿quién me escribió?» con el celular bloqueado: primero desbloquear. Con el PIN dicho, entra y sigue con lo pedido.
decir 'nexa quien me escribio' 1
espera_n 'sobre el bloqueo' 1 20
foto e06-33-desbloquea                     # «Primero desbloquea» sobre el bloqueo, antes del teclado del PIN (pantalla 3-3)
sleep 2
echo "tarjeta primero desbloquea: $($ADB logcat -d -s ManosNexa | grep -c 'panel: muestra «Primero desbloquea» sobre el bloqueo')"
sleep 6
gancho "--es estado pide-pin" 1
gancho "--es secreto 'uno dos tres cuatro'" 10
gancho "--es estado tras-pin" 1
gancho "--es oido 'no gracias'" 3
marca 'PIDE DESBLOQUEAR' 'privado:|desbloqueo:|paso:|fin ok|mensajes:|prueba: estado' 30

# 3. La agenda y la ubicación también; sin PIN no se dicen, y la orden queda para cuando desbloquee
dormirla
decir 'nexa que tengo para hoy' 9
gancho "--es secreto 'nueve nueve nueve nueve'" 8
gancho "--es secreto '8 8 8 8'" 9
marca 'AGENDA SIN PIN' 'privado:|desbloqueo:|paso:|fin ok|prueba: estado' 30
# la persona desbloquea a mano (1, 2, 3, 4 e Intro en esta pantalla de 1080x2400)
for xy in "265 1148" "541 1148" "815 1148" "265 1400" "815 1905"; do $ADB shell input tap $xy; sleep 0.5; done
sleep 8
gancho "--es estado desbloqueo-a-mano" 1
gancho "--es oido 'gracias'" 3
marca 'AGENDA AL DESBLOQUEAR' 'privado:|desbloqueo:|paso:|fin ok|prueba: estado' 30

# 4. Con el celular desbloqueado el interruptor sí se enciende; bloqueado otra vez, ya dice quién escribió sin desbloquear
$ADB shell input keyevent 3; sleep 2
decir 'nexa permite leer mensajes con el celular bloqueado' 6
gancho "--es wa_aviso 'id=22;app=whatsapp;chat=Nati;textos=Buenos dias'" 2
dormirla
decir 'nexa quien me escribio' 8
gancho "--es estado con-interruptor" 1
gancho "--es oido 'no gracias'" 3
marca 'CON INTERRUPTOR' 'privado:|desbloqueo:|paso:|fin ok|mensajes:|prueba: estado' 30

# 5. «nexa, pide desbloquear» lo quita, también con el celular bloqueado; y vuelve a pedirlo
decir 'nexa pide desbloquear' 6
decir 'nexa quien me escribio' 9
gancho "--es secreto 'uno dos tres cuatro'" 10
gancho "--es estado otra-vez-pide" 1
gancho "--es oido 'no gracias'" 3
marca 'VUELVE A PEDIR' 'privado:|desbloqueo:|paso:|fin ok|mensajes:|prueba: estado' 30

# 6. Con el celular bloqueado, «avísame si llega…» se puede pedir, pero de lo que llega solo dice la app (punto 2 con el 24)
decir 'nexa avisame si llega alguna notificacion' 8
dormirla
gancho "--es estado aviso-bloqueado" 1
gancho "--es wa_aviso 'id=23;app=whatsapp;chat=Nati;textos=Ya llegue'" 1
espera_n 'avisos: digo 1' 1 45
sleep 3
foto e06-23-bloqueado                      # la tarjeta sobre el bloqueo, para ponerla junto a la pantalla 2-3
echo "tarjeta sobre el bloqueo: $($ADB logcat -d -s ManosNexa | grep -c 'panel: muestra «Te llegó algo de WhatsApp» sobre el bloqueo')"
sleep 3
decir 'nexa ya no me avises' 7
marca 'AVISO BLOQUEADO' 'avisos:|panel: dice|paso:|fin ok|prueba: estado' 30
gancho "--es wa_quita 23" 1
$ADB shell locksettings clear --old 1234 || true
gancho "--es pin_prueba 0" 1
$ADB shell locksettings set-disabled true || true
$ADB shell input keyevent 224; sleep 1; $ADB shell input keyevent 82; sleep 2; $ADB shell input keyevent 3; sleep 2
gancho "--es wa_quita 21" 1; gancho "--es wa_quita 22" 1
gancho "--es wa_prueba 0" 1

echo "=== 0.6 OIDO SIEMPRE: «nexa» con la app cerrada (punto 19) ==="
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
gancho "--es vigia_ms 4000" 1
gancho "--es escucha 1" 4
# Solo para saber (sin comprobación): qué hace de verdad el reconocedor de este Android de prueba en medio minuto
sleep 30
gancho "--es oido_estado reconocedor-real" 1
marca 'OIDO REAL' 'escucha:|prueba: oído' 20
# De aquí en adelante el reconocedor de mentira oye bien, para que estas escenas no dependan del de este Android
gancho "--es oido_sano 1" 1
# …y la sonda del micrófono contesta «hay sonido bajo»: un Android de prueba no tiene micrófono de verdad
gancho "--es oido_sonda ruido" 1
gancho "--es escucha 0" 2
gancho "--es escucha 1" 4
gancho "--es oido_estado encendida" 1
# 1. El teléfono cierra el servicio de escucha: el vigilante lo revive solo, sin abrir la app
gancho "--es escucha_cae 1" 1
espera_n 'escucha: nadie esperaba «nexa»' 1 25
espera_n 'escucha: oído de «nexa» desde' 2 25
# unos segundos de más: si Android no le dejara el micrófono al revivido, aquí ya se habría quejado tres veces
sleep 12
gancho "--es oido_estado revivida" 1
marca 'SE CAE Y REVIVE' 'escucha:|prueba:|burbuja:|panel: dice' 30

# 2. Android no deja arrancar ese servicio con la app cerrada: Nexa escucha desde accesibilidad y el ajuste sigue encendido
gancho "--es escucha_sin_arranque 1" 1
gancho "--es escucha_cae 1" 1
espera_n 'escucho desde accesibilidad' 1 30
espera_n 'escucha: oído de «nexa» desde accesibilidad' 1 10
sleep 12
gancho "--es oido_estado accesibilidad" 1
decir 'nexa que hora es' 1
espera_n 'fin ok' 1 25
marca 'DESDE ACCESIBILIDAD' 'escucha:|prueba:|burbuja:|panel: dice|paso:|fin ok' 30

# 3. El reconocedor se queda trabado (empieza a oír y no vuelve a dar señal): el vigilante lo rehace
gancho "--es oido_trabado 1" 1
espera_n 'sin dar señal; lo rehago' 1 100
gancho "--es oido_trabado 0" 1
marca 'TRABADO' 'escucha:|prueba:' 30

# 4. Una pausa que nadie soltó: se reanuda sola
gancho "--es oido_pausa 1" 1
espera_n 'en pausa sin que nadie la usara; la reanudo' 1 70
gancho "--es oido_estado tras-la-pausa" 1
marca 'PAUSA OLVIDADA' 'escucha:|prueba:' 30

# 5. De ninguna forma se deja usar el micrófono: lo dice en voz alta una sola vez, no apaga el ajuste, y avisa cuando vuelve
gancho "--es oido_prueba 1" 1
gancho "--es oido_sin_micro 1" 1
espera_n 'panel: dice «No te estoy oyendo' 1 60
gancho "--es oido_estado sorda" 1
# Pantalla 1-2 aprobada: al cerrarse el panel queda la burbuja gris y tachada con su «!», y la tarjeta de abajo
espera_n 'panel: muestra «No te estoy oyendo»' 1 40
foto e06-19-sorda                          # para ponerla junto a la pantalla 1-2
sleep 2
gancho "--es oido_sin_micro 0" 1
espera_n 'panel: dice «Ya te oigo otra vez' 1 40
sleep 5
gancho "--es oido_estado de-vuelta" 1
marca 'SIN MICROFONO' 'escucha:|prueba:|burbuja:|panel: dice|panel: muestra' 40

# 6. El teléfono mata el proceso de Nexa (como al quitarla de recientes en algunos teléfonos): al revivir, vuelve a oír sola
gancho "--es muere 1" 3
espera_n 'encendidas' 1 60
espera_n 'escucha: oído de «nexa» desde' 1 40
sleep 12
gancho "--es oido_estado tras-morir" 1
decir 'nexa que hora es' 1
espera_n 'fin ok' 1 30
marca 'PROCESO MUERTO' 'encendidas|escucha:|prueba:|burbuja:|paso:|fin ok' 40

# 7. Su captura del 23 de diciembre a las 12:14, con la 0.5: Android muestra a Nexa usando el micrófono y ella no responde.
#    El reconocedor oye «plano» y la sonda confirma que solo llegan ceros. Primero pasa a escuchar desde accesibilidad;
#    si ahí tampoco llega sonido, lo dice en voz alta; y cuando el sonido vuelve, avisa. (El proceso es nuevo: los ganchos se ponen otra vez.)
gancho "--es vigia_ms 4000" 1
gancho "--es oido_prueba 1" 1
gancho "--es oido_sano 1" 1
gancho "--es oido_sonda ceros" 1
gancho "--es oido_plano 1" 1
espera_n 'solo llega silencio' 1 40
espera_n 'al servicio de escucha solo le llega silencio; escucho desde accesibilidad' 1 30
espera_n 'panel: dice «No te estoy oyendo' 1 60
gancho "--es oido_estado sin-sonido" 1
gancho "--es oido_sonda ruido" 1
espera_n 'panel: dice «Ya te oigo otra vez' 1 60
sleep 5
gancho "--es oido_plano 0" 1
gancho "--es oido_estado con-sonido" 2
marca 'MICROFONO MUDO' 'escucha:|prueba:|burbuja:|panel: dice' 40

# 8. Un cuarto en silencio de verdad: el nivel es plano, pero la sonda sí oye. Nexa no dice nada ni cambia nada.
gancho "--es oido_sonda ruido" 1
gancho "--es oido_plano 1" 1
espera_n 'hay silencio alrededor' 1 40
sleep 8
gancho "--es oido_estado cuarto-en-silencio" 1
gancho "--es oido_plano 0" 1
marca 'SILENCIO DE VERDAD' 'escucha:|prueba:|burbuja:|panel: dice' 30

# 9. La sospecha principal de su reporte: el reconocimiento dentro del teléfono «está», pero no tiene el español (error 13).
#    Antes reintentaba para siempre en silencio. Ahora pasa al reconocedor de voz del sistema, el mismo de la burbuja.
gancho "--es escucha 0" 2
gancho "--es oido_error_local 13" 1
gancho "--es oido_sano 1" 1
gancho "--es escucha 1" 4
espera_n 'paso al reconocedor de voz del sistema' 1 25
sleep 8
gancho "--es oido_estado sin-espanol-en-el-telefono" 1
marca 'SIN ESPANOL' 'escucha:|prueba:|burbuja:|panel: dice' 30

# 10. Y si el del sistema tampoco puede (sin internet y sin el español descargado): prueba desde accesibilidad y, si
#     tampoco, lo dice una vez con la causa. Cuando vuelve, avisa.
gancho "--es oido_error_sistema 2" 1
espera_n 'escucho desde accesibilidad' 1 90
espera_n 'panel: dice «No te estoy oyendo: el reconocimiento' 1 120
gancho "--es oido_estado sin-reconocedor" 1
gancho "--es oido_error_sistema 0" 1
espera_n 'panel: dice «Ya te oigo otra vez' 1 60
sleep 5
gancho "--es oido_estado reconocedor-de-vuelta" 1
marca 'SIN RECONOCEDOR' 'escucha:|prueba:|burbuja:|panel: dice' 40
gancho "--es oido_error_local 0" 1

# 11. «nexa» no es una palabra que el reconocedor conozca: entrega varias versiones de lo que oyó y la buena puede no
#     ser la primera. Se miran todas.
gancho "--es escucha 0" 2
gancho "--es escucha 1" 5
gancho "--es oido_oye 'alexa que hora es|anexa que hora es|nexa que hora es'" 1
espera_n 'fin ok' 1 30
marca 'VARIAS VERSIONES' 'escucha:|prueba:|panel: dice|paso:|fin ok' 30
gancho "--es oido 'gracias'" 3

# 12. Y si en ninguna versión sale «nexa» pero la frase EMPIEZA con una palabra que suena casi igual («next», «nexo»),
#     despierta con cuidado: una pregunta la contesta, un envío pide «sí». En medio de una frase, esa palabra no despierta.
gancho "--es oido_oye 'next que dia es hoy|nexo que dia es hoy'" 1
espera_n 'fin ok' 1 30
marca 'PARECIDA' 'escucha:|prueba:|panel: dice|paso:|fin ok' 30
gancho "--es oido 'gracias'" 3
gancho "--es oido_oye 'nexo dile a mamita que ya voy'" 1
espera_n 'panel: escuchando' 1 30
sleep 3
gancho "--es oido 'no'" 5
gancho "--es oido 'gracias'" 4
marca 'PARECIDA NO ENVIA' 'escucha:|prueba:|panel: dice|paso:|fin ok|mensajes:' 30
gancho "--es oido_oye 'pon la next cancion|hay un nexo entre las dos'" 6
gancho "--es oido_estado tras-parecidas" 1
marca 'PARECIDA EN MEDIO' 'escucha:|prueba:|panel: dice|paso:|fin ok' 20

# 13. Su prueba del 23 de diciembre hablándole también en inglés: hay sonido cerca del teléfono y el reconocedor no nota
#     ninguna voz. Tras varios intentos así cambia de oído; si desde el otro tampoco, lo dice. Y al notar una voz, avisa.
gancho "--es oido_sonda voz" 1
espera_n 'hay sonido y el reconocedor de voz del sistema no nota ninguna voz desde el servicio de escucha' 1 90
espera_n 'hay sonido y el reconocedor no nota ninguna voz; escucho desde accesibilidad' 1 40
espera_n 'panel: dice «No te estoy oyendo' 1 120
gancho "--es oido_estado sonido-sin-voz" 1
gancho "--es oido_sonda ruido" 1
gancho "--es oido_oye 'hola como estas'" 1
espera_n 'panel: dice «Ya te oigo otra vez' 1 60
sleep 5
gancho "--es oido_estado voz-de-vuelta" 1
marca 'SONIDO SIN VOZ' 'escucha:|prueba:|burbuja:|panel: dice' 60
gancho "--es oido_sonda real" 1
gancho "--es oido_sano 0" 1
gancho "--es escucha 0" 2

$ADB shell input keyevent 3; sleep 2
gancho "--es oido_prueba 0"

echo "=== 0.6 SESION: guardada cifrada y cerrada de verdad (punto 25) ==="
$ADB logcat -c || true
gancho "--es token prueba --es usuario prueba" 2
gancho "--es datos 1" 2
echo "sesión: veces que el pase está en claro en los ajustes guardados=$($ADB shell cat /data/data/com.lurveta.nexa/shared_prefs/nexa.xml 2>/dev/null | grep -c 'name=\"token\"')"
echo "sesión: guardada cifrada=$($ADB shell cat /data/data/com.lurveta.nexa/shared_prefs/nexa.xml 2>/dev/null | grep -c 'name=\"token_c\"')"
antes=$(grep -c 'POST /auth/logout' "$S/servidor-prueba${SUFIJO}.txt" || true)
gancho "--es salir 1" 6
gancho "--es datos 1" 2
echo "sesión: cierres que recibió el servidor=$(( $(grep -c 'POST /auth/logout' "$S/servidor-prueba${SUFIJO}.txt" || true) - antes ))"
marca 'SESION' 'prueba: datos|sesión:|prueba: sesión' 10
gancho "--es token prueba --es usuario prueba" 2

echo "=== 0.6 VERSION FINAL: la que se reparte, instalada encima de la de prueba (puntos 21 y 26) ==="
# Va de última: al instalarla desaparecen los ganchos de adb. Misma firma, así que entra encima sin desinstalar.
if [ -f "$S/Nexa-final.apk" ]; then
  $ADB logcat -c || true
  echo "final: instalar encima=$(timeout 180 $ADB install -r "$S/Nexa-final.apk" 2>&1 | tail -n 1 | tr -d '\r')"
  sleep 5
  $ADB shell am start -n com.lurveta.nexa/.MainActivity > /dev/null 2>&1 || true
  sleep 15
  echo "final: proceso vivo=$([ -n "$(timeout 10 $ADB shell pidof com.lurveta.nexa | tr -d '\r')" ] && echo si || echo no)"
  echo "final: manos enlazadas=$(timeout 15 $ADB shell dumpsys accessibility | grep -i 'Bound services' | grep -c -i -E 'lurveta|nexa')"
  # el gancho de pruebas ya no existe: pedirle algo por adb no hace nada
  timeout 20 $ADB shell "$B --es pedir 'prende la linterna'" > /dev/null 2>&1 || true
  sleep 6
  echo "final: líneas de detalle en el registro=$(timeout 15 $ADB logcat -d | grep -c -E ' I [A-Za-z]*Nexa[A-Za-z]*: ')"
  echo "final: cierres=$(timeout 15 $ADB logcat -d | grep -c 'FATAL EXCEPTION')"
  echo "final: depurable según el teléfono=$(timeout 15 $ADB shell dumpsys package com.lurveta.nexa | grep -c 'DEBUGGABLE')"
else
  echo "final: no hay Nexa-final.apk"
fi
echo "--- VERSION FINAL ---"
echo "--- FIN DEL TRAMO 06 ---"
