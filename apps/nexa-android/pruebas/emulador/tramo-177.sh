# Tramo 177 (pruebas de la pública, cuenta Gratis): el plan vencido y las rutinas, y ninguna oferta mientras pasa otra cosa. Empieza igual que el 71 y va como «177g».
sed '/^limpia; echo "=== ASISTENCIA GRATIS/,$d' "$DIR/tramo-71.sh" > "$RUNNER_TEMP/base-71.sh"; . "$RUNNER_TEMP/base-71.sh"; eval "$(sed -n '/^ayuda() {/,/^corta() /p' "$DIR/tramo-71.sh")"
P="$P|plan: "
limpia; echo "=== EL PLAN SE VENCE ==="
plan avanzado; decir 'nexa cuando conecte los audifonos baja el brillo' 1; espera_n '¿La guardo' 1 25; oye_ya 20; gancho "--es oido 'sí'" 1; espera_n 'la guardé' 1 20; gancho "--es oido 'gracias'" 2; gancho "--es auto_estado 1" 1; marca 'CON AVANZADO 77' "$P" 20; plan gratis
# ── El plan vencido y las rutinas. Regla: si el servidor ya dijo que venció, se pausan sin borrarse; los 3 días valen solo si no se pudo consultar
brillo() { $ADB shell settings get system screen_brightness | tr -d '\r'; }
# suena_rutina NOMBRE: conecta los audífonos de mentira y mira si la rutina bajó el brillo
suena_rutina() { $ADB logcat -c || true; sleep 64; $ADB shell "input keyevent 224; settings put system screen_brightness 200" > /dev/null 2>&1; gancho "--es auto_audio 'cable|Audifonos|0'" 2; gancho "--es auto_audio 'cable|Audifonos|1'" 14; echo "rutina, $1: brillo $(brillo), arrancó $($ADB logcat -d -s ManosNexa | grep -c 'paso: Bajé el brillo'), dijo que terminó $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Tu plan terminó')"; [ -n "${2:-}" ] && foto "$2"; gancho "--es auto_estado 1" 1; echo "rutina, $1, guardadas: $($ADB logcat -d -s ManosNexa | grep -oE 'prueba: automáticas=[0-9]+' | tail -1 | grep -oE '[0-9]+$')"; echo "aviso de Android, $1: $($ADB shell dumpsys notification --noredact | grep -c 'android.title=.*Tu plan terminó')"; marca "RUTINA $1" "$P" 40; }
suena_rutina 'el servidor ya dijo que venció' e71-10-vencido-rutina
gancho "--es oido 'gracias'" 2; suena_rutina 'vencido, la segunda vez'
plan avanzado; suena_rutina 'volvió el plan'
# vence y nadie ha preguntado: la primera señal es la propia rutina, con internet
plan gratis; suena_rutina 'venció y hay internet'
# no se pudo consultar: con el último dato en Avanzado y sin internet, vale hasta 3 días; al cuarto ya no
plan avanzado; suena_rutina 'volvió otra vez'
plan gratis; $ADB shell "svc wifi disable; svc data disable" > /dev/null 2>&1; sleep 4; suena_rutina 'sin internet, el mismo día'
gancho "--es rec_limpia 1" 1; $ADB shell settings put global auto_time 0; $ADB shell "date @$(( $($ADB shell date +%s | tr -d '\r') + 4*86400 ))" > /dev/null 2>&1; echo "reloj, cuatro días después: $($ADB shell date '+%d %H:%M' | tr -d '\r')"; suena_rutina 'sin internet, al cuarto día'
$ADB shell "svc wifi enable; svc data enable" > /dev/null 2>&1; sleep 6; plan avanzado; suena_rutina 'volvió el plan al final'
$ADB shell "date @$(( $($ADB shell date +%s | tr -d '\r') - 4*86400 ))" > /dev/null 2>&1
# La que le dice algo es de asistencia: sigue aunque el plan termine
decir 'nexa cuando desconecte los audifonos dime la hora' 1; espera_n '¿La guardo' 1 25; oye_ya 20; gancho "--es oido 'sí'" 1; espera_n 'la guardé' 1 20; gancho "--es oido 'gracias'" 2; plan gratis; sleep 60; $ADB logcat -c || true; gancho "--es auto_audio 'cable|Audifonos|0'" 14
echo "la que le dice la hora, vencido: salió $($ADB logcat -d -s ManosNexa | grep -c 'automáticas: toca ('), habló $($ADB logcat -d -s ManosNexa | grep -cE 'panel: dice «.*(Son las|Es la)')"; marca 'VENCIDO, LA HORA' "$P" 20
plan gratis; gancho "--es estilo_estado 1" 1; marca 'VENCIDO, LA BURBUJA' "$P" 10

# ── Ninguna oferta, ni dicha ni en pantalla, mientras pasa otra cosa, aunque ahí mismo pidan algo de plan
ofertas() { $ADB logcat -d -s ManosNexa | grep 'panel: ' | grep -c "$OF\|sin plan"; }
# encima NOMBRE foto: ya andando lo otro, pide dos cosas de plan (una se dice, otra saca hoja) y cuenta las ofertas
encima() { decir 'nexa ponte blanca' 4; decir 'nexa como me organizo hoy' 4; foto "$2"; echo "encima de $1: ofertas $(ofertas), ahora no $($ADB logcat -d -s ManosNexa | grep -c 'plan: ahora no ofrezco nada')"; }
gancho "--es estilo_borrar 1" 1; limpia; decir 'nexa ayuda' 0; espera_n 'emergencia: llamando a Mamita' 1 25; sleep 3; encima 'una emergencia' e71-11-encima-emergencia; echo "la emergencia sigue: $(estado_llamada)"; corta 'ENCIMA DE UNA EMERGENCIA'
$ADB shell am start -a android.intent.action.CALL -d tel:3005550101 > /dev/null 2>&1; sleep 6; echo "llamada normal: $(estado_llamada)"; $ADB logcat -c || true; encima 'una llamada normal' e71-12-encima-llamada; $ADB shell input keyevent KEYCODE_ENDCALL; sleep 3; marca 'ENCIMA DE UNA LLAMADA' "$P" 30; limpia
$ADB shell am start -W -a android.settings.SETTINGS > /dev/null 2>&1; sleep 4; $ADB logcat -c || true; decir 'nexa describe mi pantalla' 1; espera_n 'fin ok' 1 40; espera_n 'panel: dice «' 1 10; sleep 1; decir 'nexa ponte blanca' 5; foto e71-13-encima-orden; echo "encima de una orden de asistencia: ofertas $(ofertas), ahora no $($ADB logcat -d -s ManosNexa | grep -c 'plan: ahora no ofrezco nada')"; marca 'ENCIMA DE UNA ORDEN' "$P" 30
limpia; $ADB shell am start -W -a android.settings.SETTINGS > /dev/null 2>&1; sleep 4; $ADB logcat -c || true; decir 'nexa lee la pantalla' 1; espera_n 'panel: dice «.*¿Te leo' 1 30; oye_ya 24; gancho "--es oido 'todo'" 1; espera_n 'panel: dice «' 2 20; sleep 2; decir 'nexa ponte blanca' 4; foto e71-14-encima-lectura; echo "encima de una lectura: ofertas $(ofertas), ahora no $($ADB logcat -d -s ManosNexa | grep -c 'plan: ahora no ofrezco nada')"; marca 'ENCIMA DE UNA LECTURA' "$P" 30; limpia
gancho "--es sos_contactos ''" 1; gancho "--es sos_duracion -2" 1; gancho "--es sos_prueba 0" 1; gancho "--es wa_prueba 0" 1; gancho "--es auto_borrar 1" 1; gancho "--es estilo_borrar 1" 1
