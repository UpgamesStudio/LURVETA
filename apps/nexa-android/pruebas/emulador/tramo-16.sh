# Tramo 16 (0.7): la asistencia nueva. Aquí, los recordatorios que se repiten, dichos como habla la gente. Nexa solo recuerda:
# no paga ni abre el banco. Qué se paga no queda en el registro del teléfono.
preparar
P='paso:|fin ok|panel: (dice|página|hoja)|recordatorios:|prueba: (repite|recordatorios)'
gancho "--es oido_prueba 1" 1
gancho "--es rec_limpia 1" 1
$ADB logcat -c || true
echo "=== 0.7 LO QUE SE REPITE ==="

# 1. Como lo diría él: al revés y sin la hora. Lo guarda para cada mes, a las 9, y lo dice
decir 'nexa el 24 me toca lo de railway acuerdame siempre' 1
# La foto y la consulta van mientras Nexa habla: en un Android lento, después de ellas la conversación ya se había cerrado sola
espera_n 'panel: dice «Listo. Cada mes' 1 25; foto e16-01-guardado
gancho "--es rec_proximos 1" 1
espera_n 'panel: escuchando' 1 25
gancho "--es oido 'mejor a las 8 de la mañana'" 1
espera_n 'panel: escuchando' 2 25
gancho "--es rec_proximos 1" 1
marca 'CADA MES' "$P" 30
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# 2. Si falta el día lo pregunta; «el último» vale para los meses de 28, 30 o 31
decir 'nexa recuerdame pagar la luz cada mes' 1
espera_n 'panel: escuchando' 1 25
gancho "--es oido 'el último'" 1
espera_n 'panel: escuchando' 2 25
gancho "--es oido 'recuérdame pagar la luz el último día de cada mes'" 1
espera_n 'panel: escuchando' 3 25
gancho "--es rec_cuantos 1" 1
gancho "--es rec_proximos 1" 1
marca 'FALTA EL DIA' "$P" 30
gancho "--es oido 'gracias'" 3; $ADB logcat -c || true

# 3. Suena de verdad; «ya lo pagué» lo cierra y queda para la próxima, y sigue guardado
gancho "--es rec_limpia 1" 1
gancho "--es rec_prueba 'texto=pagar el arriendo;en=8;repite=semana:lunes,jueves;pago=1'" 1
espera_n 'recordatorios: suena' 1 40
espera_n 'panel: escuchando' 1 25
sleep 1; foto e16-02-suena
gancho "--es oido 'ya lo pagué'" 1
espera_n 'recordatorios: listo' 1 15
sleep 4
gancho "--es rec_proximos 1" 1
marca 'YA LO PAGUE' "$P" 30
$ADB logcat -c || true

# 4. Con el teléfono apagado se pasaron varias: dice solo una, y la próxima queda programada
gancho "--es rec_limpia 1" 1
gancho "--es rec_prueba 'texto=pagar el arriendo;hace=1900000;repite=dias:7;pago=1'" 1
gancho "--es rec_suena 1" 1
espera_n 'panel: escuchando' 1 25
gancho "--es oido 'gracias'" 4
gancho "--es rec_proximos 1" 1
marca 'APAGADO VARIAS' "$P" 30
$ADB logcat -c || true

# 5. «Ya pagué…» sin que esté sonando, y «¿qué pagos tengo?». Lo que no reconoce no lo toca
gancho "--es rec_limpia 1" 1
# Cada uno en su propio día, como los guardaría una persona: el arriendo mañana y el internet pasado mañana, cada mes
dia_en() { $ADB shell "date -d @\$((\$(date +%s) + $1)) +%d" | tr -d '\r' | sed 's/^0//'; }
D1="$(dia_en 86400)"; D2="$(dia_en 172800)"; echo "días: $D1 y $D2"
gancho "--es rec_prueba 'texto=pagar el arriendo;en=86400;repite=mes:$D1;pago=1'" 1
gancho "--es rec_prueba 'texto=pagar el internet;en=172800;repite=mes:$D2;pago=1'" 1
decir 'nexa que pagos me faltan' 1
espera_n 'panel: escuchando' 1 25; sleep 1
foto e16-03-pagos
gancho "--es oido 'ya pagué el arriendo'" 1
espera_n 'panel: escuchando' 2 25
gancho "--es oido 'qué pagos me faltan'" 1; espera_n 'panel: escuchando' 3 25; sleep 1; foto e16-04-pagado
gancho "--es oido 'ya pagué el gimnasio'" 1
espera_n 'panel: escuchando' 4 25
gancho "--es rec_proximos 1" 1
marca 'QUE PAGOS' "$P" 40
gancho "--es rec_limpia 1" 1
$ADB logcat -c || true

# Las mismas en la app: escritas, para verlas junto a la lámina 10
gancho "--es rec_prueba 'texto=pagar el arriendo;en=86400;repite=mes:$D1;pago=1'" 1
gancho "--es rec_prueba 'texto=pagar el internet;en=172800;repite=mes:$D2;pago=1'" 1
# (la página sale negra en las capturas de este Android: se dibuja desde adentro, sin internet y con la sesión de prueba)
webfoto() { gancho "--es web_foto $1" 4; $ADB pull "/sdcard/Android/data/com.lurveta.nexa/files/$1.png" "$S/$1.png" > /dev/null 2>&1 || echo "sin foto de la página: $1"; }
red() { $ADB shell "svc wifi $1; svc data $1" > /dev/null 2>&1; sleep 3; }
sesion() { $ADB shell "$B --es api http://10.0.2.2:8787 --es token prueba --es usuario prueba" > /dev/null 2>&1; sleep 2; }
abre_app() { $ADB shell am force-stop com.lurveta.nexa > /dev/null 2>&1; sleep 2; encender_manos; sesion; gancho "--es oido_prueba 1" 1; $ADB shell am start -W -n com.lurveta.nexa/.MainActivity > /dev/null 2>&1; sleep 15; }
en_la_app() { gancho "--es web 'escribe:$1'" 8; gancho "--es web pantalla" 1; }
red disable; abre_app; webfoto e16-20-app
en_la_app 'que pagos tengo este mes'; webfoto e16-21-app-pagos
abre_app; en_la_app 'el 24 me toca lo de railway acuerdame siempre'; webfoto e16-22-app-guardado
red enable
marca 'EN LA APP' "$P|prueba: web" 40
gancho "--es rec_limpia 1" 1
$ADB shell input keyevent 3; sleep 1; $ADB shell input keyevent 4; sleep 2; $ADB logcat -c || true

echo "=== 0.7 TE CUIDO ==="
C='paso:|fin ok|panel: dice|panel: muestra|panel: hoja|cuido:|avisos:|desbloqueo:|privado:'
OYENTE=com.lurveta.nexa/com.lurveta.nexa.MensajesNexa
$ADB shell cmd notification allow_listener $OYENTE
gancho "--es wa_prueba 1" 1
gancho "--es cuido 'codigos=1;estafas=1'" 1

# Con la hoja del código puesta se apaga la pantalla: no puede quedar a la vista
gancho "--es otra_aviso 'id=60;app=Mensajes;paquete=com.google.android.apps.messaging;titulo=Nequi;texto=Tu codigo de acceso es 118402'" 1
espera_n 'panel: hoja «» bajo «Te llegó un código»' 1 30; sleep 2
$ADB shell input keyevent 223; espera_n 'quito la hoja al apagar la pantalla' 1 12
echo "hoja al apagar: $($ADB logcat -d -s ManosNexa | grep -c 'quito la hoja al apagar la pantalla')"
$ADB shell input keyevent 224; sleep 1; $ADB shell input keyevent 82; sleep 2
gancho "--es wa_quita 60" 1
$ADB logcat -c || true

# 1. Llega un código del banco por mensaje de texto: lo dice número por número. «Repítelo» es ese código
gancho "--es otra_aviso 'id=61;app=Mensajes;paquete=com.google.android.apps.messaging;titulo=85432;texto=Bancolombia: usa la clave dinamica 482913 para autorizar tu compra por \$120.000 en ALKOSTO'" 1
espera_n 'panel: dice «Te llegó un código' 1 25
sleep 1; foto e16-10-codigo
sleep 4
decir 'nexa repitelo' 1
espera_n 'panel: dice «4, 8, 2, 9, 1, 3' 1 25
gancho "--es oido 'gracias'" 3
marca 'CODIGO' "$C" 30
gancho "--es wa_quita 61" 1; $ADB logcat -c || true

# 2. Lo de una app de banco sigue cerrado, y un pedido o una compra no son códigos
gancho "--es otra_aviso 'id=62;app=Bancolombia;paquete=com.todo1.mobile;titulo=Bancolombia;texto=Tu clave dinamica es 771204'" 2
gancho "--es otra_aviso 'id=63;app=Rappi;paquete=com.grability.rappi;titulo=Rappi;texto=Tu pedido 482913 va en camino'" 7
marca 'NO ES CODIGO' "$C" 30
gancho "--es wa_quita 62" 0; gancho "--es wa_quita 63" 1; $ADB logcat -c || true

# 3. Lo pide él, con los avisos solos apagados; y si Android lo tapa, lo lee bajando las notificaciones
decir 'nexa ya no me leas los codigos' 1
espera_n 'fin ok' 1 20; gancho "--es oido 'gracias'" 3
gancho "--es otra_aviso 'id=64;app=Gmail;paquete=com.google.android.gm;titulo=Google;texto=G-509318 es tu código de verificación de Google'" 7
echo "sin pedirlo: $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Te llegó')"
decir 'nexa me lees el codigo que me llego' 1
espera_n 'panel: dice «Te llegó un código de Google, por correo: 5, 0, 9, 3, 1, 8' 1 25
gancho "--es oido 'gracias'" 3; gancho "--es wa_quita 64" 1
gancho "--es otra_aviso 'id=65;tapado=1;app=Mensajes;paquete=com.google.android.apps.messaging;titulo=Nequi;texto=Tu codigo de acceso es 660174'" 2
decir 'nexa cual es el codigo' 1
espera_n 'fin ok' 3 30
sleep 3
gancho "--es oido 'gracias'" 3
marca 'CODIGO PEDIDO' "$C" 40
gancho "--es wa_quita 65" 1; gancho "--es cuido codigos=1" 1; $ADB logcat -c || true

# 4. En plena llamada no lo dice, ni solo ni pedido; al colgar, sí
$ADB emu gsm call 3115550199 || true
sleep 3; $ADB shell input keyevent 5; sleep 3
gancho "--es otra_aviso 'id=66;app=Mensajes;paquete=com.google.android.apps.messaging;titulo=Nequi;texto=Tu codigo de acceso es 731846'" 1
espera_n 'panel: muestra «Te llegó un código»' 1 20
sleep 1; foto e16-11-codigo-llamada
sleep 3
marca 'CODIGO EN LLAMADA' "$C" 30
$ADB logcat -c || true
$ADB emu gsm cancel 3115550199 || true
espera_n 'panel: dice «Te llegó un código de Nequi' 1 40
gancho "--es oido 'gracias'" 3
marca 'CODIGO AL COLGAR' "$C" 30
gancho "--es wa_quita 66" 1; $ADB logcat -c || true

# El contacto «Hijo», para que la hoja ofrezca llamar al número de siempre (lámina 11-1)
$ADB shell "content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n:" || true
n=$($ADB shell content query --uri content://com.android.contacts/raw_contacts --projection _id | tail -n 1 | grep -o '[0-9]*$')
$ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'Hijo'" || true
$ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:3105550188 --bind data2:i:2" || true

# 5. «Hola ma, cambié de número»: avisa con las señales, sin abrir ni responder. Un mensaje de todos los días, no
gancho "--es wa_aviso 'id=71;app=whatsapp;chat=+57 300 555 0142;textos=Hola ma, cambié de número, guarda este. Me prestas 300 mil? es urgente, te dejo mi cuenta en https://pagos-ya.top/x'" 1
espera_n 'panel: dice «Ojo con el mensaje' 1 25
sleep 1; foto e16-12-estafa
sleep 5; gancho "--es oido 'gracias'" 3
marca 'ESTAFA' "$C" 30
gancho "--es wa_quita 71" 1; $ADB logcat -c || true
gancho "--es wa_aviso 'id=72;app=whatsapp;chat=Mamita;textos=Hijo, me presta 20 mil para el almuerzo? es urgente'" 8
marca 'MAMITA NO ES ESTAFA' "$C" 30
gancho "--es wa_quita 72" 1; $ADB logcat -c || true

# 6. «¿Esto es una estafa?» sobre el último mensaje: dice las señales; sin señales no asegura nada
gancho "--es cuido estafas=0" 1
gancho "--es otra_aviso 'id=73;app=Mensajes;paquete=com.google.android.apps.messaging;titulo=890011;texto=Servientrega: su paquete esta retenido. Pague en https://servientrega-pagos.top/x'" 2
$ADB shell input keyevent 3; sleep 2
decir 'nexa ese mensaje es de verdad' 1
espera_n 'panel: dice «Miré el último mensaje' 1 25
gancho "--es oido 'gracias'" 3
marca 'ES ESTAFA' "$C" 30
gancho "--es wa_quita 73" 1; gancho "--es cuido estafas=1" 1; $ADB logcat -c || true

# 7. Con el celular bloqueado: que llegó, nunca cuál; al desbloquear lo dice
gancho "--es pin_prueba 1" 1
$ADB shell locksettings set-disabled false || true
$ADB shell locksettings set-pin 1234 || echo "no se pudo poner PIN"
sleep 2; $ADB shell input keyevent 3; sleep 1; $ADB shell input keyevent 223; sleep 4
$ADB logcat -c || true
gancho "--es otra_aviso 'id=67;app=Mensajes;paquete=com.google.android.apps.messaging;titulo=Nequi;texto=Tu codigo de acceso es 905527'" 1
espera_n 'panel: dice «Te llegó un código. Desbloquea' 1 25
sleep 1; foto e16-13-codigo-bloqueado
# El aviso que pone el propio Android: ¿lo deja ver su ajuste?, y ¿puede Nexa guardarlo un rato? (solo se mide)
echo "aviso en la pantalla bloqueada: lock_screen_allow_private_notifications=$($ADB shell settings get secure lock_screen_allow_private_notifications)"
$ADB shell settings put secure lock_screen_allow_private_notifications 0; sleep 2; foto e16-24-aviso-ajuste-oculto
$ADB shell settings put secure lock_screen_allow_private_notifications 1; sleep 2
gancho "--es pospone 67" 2; foto e16-25-aviso-pospuesto
sleep 3
marca 'CODIGO BLOQUEADO' "$C" 30
$ADB logcat -c || true
$ADB shell input keyevent 224; sleep 1; $ADB shell input keyevent 82; sleep 2
for xy in "265 1148" "541 1148" "815 1148" "265 1400" "815 1905"; do $ADB shell input tap $xy; sleep 0.5; done
espera_n 'panel: dice «Te llegó un código de Nequi' 1 40
gancho "--es oido 'gracias'" 3
marca 'CODIGO DESBLOQUEADO' "$C" 30
gancho "--es wa_quita 67" 1
$ADB shell locksettings clear --old 1234 || true
gancho "--es pin_prueba 0" 1
$ADB shell locksettings set-disabled true || true
