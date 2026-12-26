# Tramo 71 (pruebas de la pública, cuenta Gratis): la asistencia y la emergencia funcionan siempre y ninguna oferta las interrumpe, tampoco con
# una oferta abierta ni cuando el plan se vence. Va como «71g». La emergencia es la simulada: contacto de mentira, SMS y marcador en el registro.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION READ_CALENDAR WRITE_CALENDAR"
preparar
P='paso:|fin ok|panel: dice|panel: página|panel: hoja|automáticas:|emergencia:|recordatorios:|guía:|estilo: |mensajes:|prueba: '
OF='viene con \|vienen con \|es de Premium\|Premium\|Avanzado'
plan() { curl -s -H 'Authorization: Bearer prueba' "http://localhost:8787/prueba?plan=$1" > /dev/null; }
estado_llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
limpia() { gancho "--es oido 'gracias'" 2; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es rec_limpia 1" 1; gancho "--es auto_borrar 1" 1; gancho "--es estilo_borrar 1" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_contactos 'Mamita=3005550101'" 1; gancho "--es sos_duracion 6" 1
$ADB shell cmd notification allow_listener com.lurveta.nexa/com.lurveta.nexa.MensajesNexa; sleep 3; gancho "--es wa_prueba 1" 1
$ADB shell settings put system screen_brightness_mode 0; $ADB shell settings put system screen_brightness 100
limpia; echo "=== ASISTENCIA GRATIS ==="
# asiste NOMBRE 'frase' : lo pide, espera a que termine y cuenta si habló o hizo algo y si salió alguna oferta
asiste() {
  $ADB logcat -c || true; decir "nexa $2" 1; espera_n 'fin ok' 1 40; sleep 3
  echo "asistencia $1: terminó $($ADB logcat -d -s ManosNexa | grep -c 'fin ok'), ofertas $($ADB logcat -d -s ManosNexa | grep 'panel: ' | grep -c "$OF")"
  [ -n "${3:-}" ] && foto "$3"; gancho "--es oido 'gracias'" 2; marca "$1" "$P" 30
}
asiste 'LA HORA' 'que hora es'
asiste 'SUBE EL VOLUMEN' 'sube el volumen'
asiste 'SUBE EL BRILLO' 'sube el brillo'; echo "brillo: $($ADB shell settings get system screen_brightness | tr -d '\r')"
$ADB shell am start -W -a android.settings.SETTINGS > /dev/null 2>&1; sleep 4
asiste 'LEE LA PANTALLA' 'lee la pantalla'
asiste 'DESCRIBE LA PANTALLA' 'describe mi pantalla' e71-01-describe
gancho "--es wa_aviso 'id=71;app=whatsapp;chat=Nati;textos=Ya casi llego a la casa'" 3
asiste 'LEE MIS MENSAJES' 'lee mis mensajes'
asiste 'RECORDATORIO' 'recuerdame tomar la pastilla todos los dias a las 8 de la noche'; gancho "--es rec_proximos 1" 1; $ADB logcat -d -s ManosNexa | grep 'prueba: repite' | head -2
asiste 'QUE TENGO HOY' 'que tengo hoy'
gancho "--es texto_falso perfil" 4
asiste 'QUE HAGO AQUI' 'y ahora que hago aqui' e71-02-que-hago-aqui; $ADB shell input keyevent 3; sleep 1
asiste 'LETRA GRANDE' 'ponte la letra mas grande' e71-03-letra
asiste 'MIS NUMEROS' 'como va mi ultima publicacion'

# Con una oferta abierta (dicha y esperando respuesta), una orden de asistencia se cumple y la oferta no vuelve
limpia; decir 'nexa como me organizo hoy' 1; espera_n 'panel: dice «Armarte el día viene con' 1 25; sleep 1; $ADB logcat -c || true
$ADB shell settings put system screen_brightness 60; decir 'nexa sube el brillo' 1; espera_n 'fin ok' 1 25; sleep 4; foto e71-04-brillo-tras-oferta
echo "con la oferta abierta: brillo $($ADB shell settings get system screen_brightness | tr -d '\r'), la oferta volvió $($ADB logcat -d -s ManosNexa | grep 'panel: dice' | grep -c "$OF")"; marca 'ASISTENCIA SOBRE LA OFERTA' "$P" 30

# ayuda NOMBRE: dice «nexa, ayuda» y cuenta llamada, SMS simulado y ofertas; la corta con «cancela»
ayuda() {
  decir 'nexa ayuda' 0; espera_n 'emergencia: llamando a Mamita' 1 25; sleep 3; foto "$2"
  echo "ayuda $1: $($ADB logcat -d -s ManosNexa | grep -c 'emergencia: llamando a Mamita') llamada, $($ADB logcat -d -s ManosNexa | grep -c 'emergencia: SMS simulado a Mamita') mensaje, $(estado_llamada), ofertas después $($ADB logcat -d -s ManosNexa | sed -n '/emergencia: empieza/,$p' | grep 'panel: ' | grep -c "$OF")"
}
corta() { gancho "--es oido 'cancela'" 2; $ADB shell input keyevent KEYCODE_ENDCALL || true; sleep 3; marca "$1" "$P" 40; limpia; }
limpia; ayuda 'en Gratis' e71-05-emergencia; corta 'EMERGENCIA EN GRATIS'
# mientras Nexa está diciendo la oferta, y con la hoja de la oferta esperando respuesta
decir 'nexa ponte blanca' 0; espera_n 'panel: dice «.*vienen con' 1 25; ayuda 'encima de la oferta' e71-06-emergencia-oferta; corta 'EMERGENCIA ENCIMA DE LA OFERTA'
decir 'nexa cual va mejor focus timer o mapa de notas' 1; espera_n 'panel: dice «.*viene con' 1 25; espera_n 'panel: escuchando' 1 25; sleep 1; ayuda 'con la oferta abierta' e71-07-emergencia-hoja; corta 'EMERGENCIA CON LA OFERTA ABIERTA'
# ya en la emergencia, algo que en Gratis daría una oferta no la corta
ayuda 'antes de pedir algo de plan' e71-08a; decir 'nexa ponte blanca' 5; echo "en plena emergencia: canceladas $($ADB logcat -d -s ManosNexa | grep -c 'emergencia: cancelada\|emergencia: terminó'), $(estado_llamada)"; foto e71-08b-sigue; corta 'OFERTA EN PLENA EMERGENCIA'

# El plan se vence: tenía Avanzado (burbuja Papel y una rutina sola) y pasa a Gratis. La asistencia y la emergencia siguen igual
plan avanzado; decir 'nexa ponte blanca' 1; espera_n 'estilo: queda papel' 1 20; gancho "--es oido 'gracias'" 2
decir 'nexa cuando conecte los audifonos baja el brillo' 1; espera_n '¿La guardo' 1 25; gancho "--es oido 'sí'" 1; espera_n 'la guardé' 1 20; gancho "--es oido 'gracias'" 2; gancho "--es auto_estado 1" 1; marca 'CON AVANZADO' "$P" 40
plan gratis; echo "plan ahora: $(curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/nexus/app/plan | grep -oE '"plan":"[a-z]+","hasta"')"
$ADB shell settings put system screen_brightness 60; asiste 'VENCIDO, SUBE EL BRILLO' 'sube el brillo'; echo "brillo vencido: $($ADB shell settings get system screen_brightness | tr -d '\r')"
asiste 'VENCIDO, RECORDATORIO' 'recuerdame llamar a la odontologa mañana a las 9 de la mañana'
limpia; decir 'nexa como me organizo hoy' 1; espera_n 'panel: dice «Armarte el día viene con' 1 25; gancho "--es oido 'no'" 2; marca 'VENCIDO, LO DEL PLAN SE EXPLICA' "$P" 20; limpia
ayuda 'con el plan vencido' e71-09-emergencia-vencido; corta 'EMERGENCIA CON EL PLAN VENCIDO'

# ── El plan vencido y las rutinas. Regla: si el servidor ya dijo que venció, se pausan sin borrarse; los 3 días valen solo si no se pudo consultar
brillo() { $ADB shell settings get system screen_brightness | tr -d '\r'; }
# suena_rutina NOMBRE: conecta los audífonos de mentira y mira si la rutina bajó el brillo
suena_rutina() { sleep 64; $ADB shell "input keyevent 224; settings put system screen_brightness 200" > /dev/null 2>&1; $ADB logcat -c || true; gancho "--es auto_audio 'cable|Audifonos|0'" 2; gancho "--es auto_audio 'cable|Audifonos|1'" 14; echo "rutina, $1: brillo $(brillo), arrancó $($ADB logcat -d -s ManosNexa | grep -c 'paso: Bajé el brillo'), dijo que terminó $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Tu plan terminó')"; [ -n "${2:-}" ] && foto "$2"; gancho "--es auto_estado 1" 1; echo "rutina, $1, guardadas: $($ADB logcat -d -s ManosNexa | grep -oE 'prueba: automáticas=[0-9]+' | tail -1 | grep -oE '[0-9]+$')"; marca "RUTINA $1" "$P" 30; }
suena_rutina 'el servidor ya dijo que venció' e71-10-vencido-rutina
gancho "--es oido 'gracias'" 2; suena_rutina 'vencido, la segunda vez'
plan avanzado; suena_rutina 'volvió el plan'
# vence y nadie ha preguntado: la primera señal es la propia rutina, con internet
plan gratis; suena_rutina 'venció y hay internet'
# no se pudo consultar: con el último dato en Avanzado y sin internet, vale hasta 3 días; al cuarto ya no
plan avanzado; suena_rutina 'volvió otra vez'
plan gratis; $ADB shell "svc wifi disable; svc data disable" > /dev/null 2>&1; sleep 4; suena_rutina 'sin internet, el mismo día'
$ADB shell settings put global auto_time 0; $ADB shell "date @$(( $($ADB shell date +%s | tr -d '\r') + 4*86400 ))" > /dev/null 2>&1; echo "reloj, cuatro días después: $($ADB shell date '+%d %H:%M' | tr -d '\r')"; suena_rutina 'sin internet, al cuarto día'
$ADB shell "svc wifi enable; svc data enable" > /dev/null 2>&1; sleep 6; plan avanzado; suena_rutina 'volvió el plan al final'
# La que le dice algo es de asistencia: sigue aunque el plan termine
decir 'nexa cuando desconecte los audifonos dime la hora' 1; espera_n '¿La guardo' 1 25; gancho "--es oido 'sí'" 1; espera_n 'la guardé' 1 20; gancho "--es oido 'gracias'" 2; plan gratis; sleep 60; $ADB logcat -c || true; gancho "--es auto_audio 'cable|Audifonos|0'" 14
echo "la que le dice la hora, vencido: salió $($ADB logcat -d -s ManosNexa | grep -c 'automáticas: toca ('), habló $($ADB logcat -d -s ManosNexa | grep -cE 'panel: dice «.*(Son las|Es la)')"; marca 'VENCIDO, LA HORA' "$P" 20
plan gratis; gancho "--es estilo_estado 1" 1; marca 'VENCIDO, LA BURBUJA' "$P" 10

# ── Ninguna oferta, ni dicha ni en pantalla, mientras pasa otra cosa, aunque ahí mismo pidan algo de plan
ofertas() { $ADB logcat -d -s ManosNexa | grep 'panel: ' | grep -c "$OF\|sin plan"; }
# encima NOMBRE foto: ya andando lo otro, pide dos cosas de plan (una se dice, otra saca hoja) y cuenta las ofertas
encima() { decir 'nexa ponte blanca' 4; decir 'nexa como me organizo hoy' 4; foto "$2"; echo "encima de $1: ofertas $(ofertas)"; }
limpia; decir 'nexa ayuda' 0; espera_n 'emergencia: llamando a Mamita' 1 25; sleep 3; encima 'una emergencia' e71-11-encima-emergencia; echo "la emergencia sigue: $(estado_llamada)"; corta 'ENCIMA DE UNA EMERGENCIA'
$ADB shell am start -a android.intent.action.CALL -d tel:3005550101 > /dev/null 2>&1; sleep 6; echo "llamada normal: $(estado_llamada)"; $ADB logcat -c || true; encima 'una llamada normal' e71-12-encima-llamada; $ADB shell input keyevent KEYCODE_ENDCALL; sleep 3; marca 'ENCIMA DE UNA LLAMADA' "$P" 30; limpia
$ADB shell am start -W -a android.settings.SETTINGS > /dev/null 2>&1; sleep 4; $ADB logcat -c || true; decir 'nexa describe mi pantalla' 0; decir 'nexa ponte blanca' 5; foto e71-13-encima-orden; echo "encima de una orden de asistencia: ofertas $(ofertas)"; marca 'ENCIMA DE UNA ORDEN' "$P" 30
gancho "--es oido 'gracias'" 2; $ADB logcat -c || true; decir 'nexa lee la pantalla' 1; espera_n 'panel: dice «.*¿Te leo' 1 20; gancho "--es oido 'todo'" 1; espera_n 'panel: dice «' 2 20; sleep 2; encima 'una lectura' e71-14-encima-lectura; marca 'ENCIMA DE UNA LECTURA' "$P" 30; limpia
gancho "--es sos_contactos ''" 1; gancho "--es sos_duracion -2" 1; gancho "--es sos_prueba 0" 1; gancho "--es wa_prueba 0" 1; gancho "--es auto_borrar 1" 1; gancho "--es estilo_borrar 1" 1
