# Tramo 65 (0.7): los planes no estorban. En una emergencia o leyendo un chat no se ofrece nada; con el plan vencido las rutinas quedan en
# pausa sin borrarse, se dice una vez, las que leen o avisan siguen, y al renovar vuelven. El 66 es este mismo en la versión pública.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION"
preparar
P='paso:|fin ok|panel: dice|panel: página|panel: hoja|automáticas:|emergencia:|estilo: |plan: |contesto:|luego:|prueba: automática'
OF='viene con \|vienen con \|es de Premium\|Ver Premium\|Ver Avanzado'
server() { curl -s -H 'Authorization: Bearer prueba' "http://localhost:8787/prueba?$1" > /dev/null; }
brillo() { $ADB shell settings get system screen_brightness | tr -d '\r'; }
veces() { $ADB logcat -d -s ManosNexa | grep -c "$1"; }
calla() { gancho "--es oido 'gracias'" 2; }
# audifonos FOTO: se conectan de verdad otra vez, pasado el minuto en que la misma señal cuenta una sola vez
audifonos() { $ADB shell settings put system screen_brightness 200; gancho "--es auto_audio 'cable|Audifonos|0'" 62; $ADB logcat -c || true; gancho "--es auto_audio 'cable|Audifonos|1'" 14; [ -n "${1:-}" ] && foto "$1"; echo "brillo tras conectar: $(brillo)"; }
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es auto_borrar 1" 1; gancho "--es estilo_borrar 1" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_contactos 'Mamita=3005550101'" 1; gancho "--es sos_duracion 20" 1
$ADB shell cmd notification allow_listener $QUIEN/com.lurveta.nexa.MensajesNexa; sleep 3; gancho "--es wa_prueba 1" 1
$ADB shell settings put system screen_brightness_mode 0; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true
echo "=== LOS PLANES NO ESTORBAN ==="

# 1. Con una emergencia en curso, cuatro cosas de plan: ninguna oferta y la emergencia sigue
decir 'nexa ayuda' 0; espera_n 'emergencia: llamando a Mamita' 1 25; sleep 2
for f in 'ponte blanca' 'como me organizo hoy' 'cual va mejor focus timer o mapa de notas' 'cuando conecte los audifonos baja el brillo'; do decir "nexa $f" 6; done; foto e65-1-emergencia
echo "en la emergencia: ofertas $($ADB logcat -d -s ManosNexa | grep 'panel: ' | grep -c "$OF"), ahora no $(veces 'plan: ahora no ofrezco nada'), canceladas $(veces 'emergencia: cancelada')"
gancho "--es oido 'cancela'" 2; $ADB shell input keyevent KEYCODE_ENDCALL || true; sleep 3; calla; marca 'EMERGENCIA' "$P" 60

# 2. Mientras le lee un chat
gancho "--es wa_aviso 'id=65;app=whatsapp;chat=Nati;textos=Ya casi llego a la casa'" 3
decir 'nexa lee mis mensajes' 1; espera_n 'Ya casi llego' 1 30; sleep 5; decir 'nexa ponte blanca' 6; foto e65-2-leyendo
echo "leyendo: ofertas $($ADB logcat -d -s ManosNexa | grep 'panel: ' | grep -c "$OF"), ahora no $(veces 'plan: ahora no ofrezco nada')"
gancho "--es oido 'ya no más'" 2; calla; gancho "--es wa_prueba 0" 1; gancho "--es estilo_borrar 1" 1; marca 'LEYENDO UN CHAT' "$P" 40

# 2b. Mientras le lee la pantalla no ofrece. Si la calla, o si pide otra cosa con la pregunta abierta, la oferta sale como siempre
ajustes() { $ADB shell am start -W -a android.settings.SETTINGS > /dev/null 2>&1; sleep 4; $ADB logcat -c || true; }
ofrece() { decir 'nexa ponte blanca' 8; echo "$1: ofertas $($ADB logcat -d -s ManosNexa | grep 'panel: dice' | grep -c "$OF")"; gancho "--es oido 'no'" 2; calla; gancho "--es estilo_borrar 1" 1; }
ajustes; decir 'nexa lee la pantalla' 1; espera_n 'panel: dice «.*¿Te leo' 1 20; espera_n 'panel: escuchando' 1 20; gancho "--es oido 'todo'" 1; espera_n 'panel: dice «' 2 20; sleep 2; decir 'nexa ponte blanca' 5; foto e65-2b-pantalla
echo "la pantalla: ofertas $($ADB logcat -d -s ManosNexa | grep 'panel: ' | grep -c "$OF"), ahora no $(veces 'plan: ahora no ofrezco nada')"; calla; marca 'LEYENDO LA PANTALLA' "$P" 40
ofrece 'callada la lectura'; marca 'CALLADA LA LECTURA' "$P" 20
ajustes; decir 'nexa lee la pantalla' 1; espera_n 'panel: dice «.*¿Te leo' 1 20; sleep 20; ofrece 'otra orden con la pregunta abierta'; $ADB shell input keyevent 3; marca 'PASADA LA LECTURA' "$P" 20

# 3. Con el plan al día se guarda una y arranca sola
server plan=avanzado
decir 'nexa cuando conecte los audifonos baja el brillo' 1; espera_n '¿La guardo' 1 25; gancho "--es oido 'sí'" 1; espera_n 'la guardé' 1 20; calla
audifonos; marca 'CON EL PLAN AL DIA' "$P" 40
# 4. El servidor no contesta: vale lo último que dijo, y se hace
server sinplan=si; audifonos; echo "avisos sin internet: $(veces 'Tu plan terminó')"; marca 'SIN SERVIDOR' "$P" 30
# 5. El servidor dice que venció: no se hace, no se borra, se dice una vez
server 'plan=gratis&sinplan=no'; audifonos e65-3-vencido; echo "avisos la primera vez: $(veces 'panel: dice «Tu plan terminó')"; calla; gancho "--es auto_estado 1" 1; marca 'VENCIDO' "$P" 30
audifonos; echo "avisos la segunda vez: $(veces 'panel: dice «Tu plan terminó')"; marca 'VENCIDO OTRA VEZ' "$P" 30
decir 'nexa que rutinas automaticas tengo' 1; espera_n 'fin ok' 1 25; sleep 2; foto e65-4-mis-rutinas; calla; marca 'MIS RUTINAS' "$P" 20
# 6. Renueva: vuelve sola, sin tocar nada
server plan=premium; audifonos; marca 'RENOVADO' "$P" 30
# 7. El servidor tarda siete segundos: la que le lee algo sale enseguida, la otra espera el plan, y cada una sale una sola vez
decir 'nexa cuando desconecte los audifonos dime la hora' 1; espera_n '¿La guardo' 1 25; gancho "--es oido 'sí'" 1; espera_n 'la guardé' 1 20; calla
tocan() { veces 'automáticas: toca ('; }
server lento=7; $ADB logcat -c || true; gancho "--es auto_audio 'cable|Audifonos|0'" 3; echo "la de asistencia, a los tres segundos: $(tocan)"; sleep 12; echo "la de asistencia, en total: $(tocan)"; calla; sleep 45
$ADB shell settings put system screen_brightness 200; $ADB logcat -c || true; gancho "--es auto_audio 'cable|Audifonos|1'" 3; echo "la otra, a los tres segundos: $(tocan)"; sleep 14; echo "la otra, en total: $(tocan), brillo $(brillo)"; server lento=0; marca 'SERVIDOR LENTO' "$P" 40
gancho "--es sos_contactos ''" 1; gancho "--es sos_duracion -2" 1; gancho "--es sos_prueba 0" 1; gancho "--es auto_borrar 1" 1; gancho "--es estilo_borrar 1" 1
