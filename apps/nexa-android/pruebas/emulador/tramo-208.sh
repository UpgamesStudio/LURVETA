# Tramo 208 (pruebas independientes de la 0.7.2): todo el volumen y todo el brillo, para arriba y para abajo, y entrar a los ajustes, con frases de todos los días. Se mira el nivel y la pantalla de verdad.
preparar; . "$DIR/frases-comun.sh"; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1
$ADB shell appops set $QUIEN WRITE_SETTINGS allow || true; $ADB shell settings put system screen_brightness_mode 0
vol() { $ADB shell cmd media_session volume --stream 3 --get 2>/dev/null | grep -oE 'volume is [0-9]+' | grep -oE '[0-9]+'; }
pon() { $ADB shell cmd media_session volume --stream 3 --set "$1" > /dev/null 2>&1; }
dijo() { timeout 10 $ADB logcat -d -s ManosNexa | grep 'panel: dice' | tail -1 | grep -o 'dice «.*' | cut -c1-90; }
i=0; v() { i=$((i+1)); gancho "--es oido 'gracias'" 1; $ADB shell input keyevent 3; pon 7; $ADB shell settings put system screen_brightness 120; sleep 1; $ADB logcat -c || true; decir "nexa $2" 1; espera_n 'fin ok' 1 14; sleep 1
  local a=$(vol) b=$($ADB shell settings get system screen_brightness | tr -d '\r'); echo "v$(printf %02d $i) cuenta: «$2» esperado $1 · volumen 7 a $a · brillo 120 a $b · $(dijo)"; }
while IFS='|' read -r e f <&8; do [ -n "$f" ] && v "$e" "$f"; done 8<<'L'
vol0|bájele todo el volumen
vol0|bájale todo al volumen
vol0|quítele todo el volumen
vol0|bájele el volumen hasta el piso
vol0|baja el volumen al máximo
volmax|súbele todo el volumen
volmax|súbale todo al volumen
volmax|súbele el volumen hasta arriba
volmax|póngale todo el volumen
volbaja|bájele un poquito al volumen
volsube|súbele un poquito al volumen
bri0|bájele todo el brillo
brimax|súbele todo el brillo
volmedio|pon el volumen a la mitad
L
a() { i=$((i+1)); gancho "--es oido 'gracias'" 1; $ADB shell am force-stop com.android.settings; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; decir "nexa $2" 1; espera_n 'fin ok' 1 16; sleep 2
  echo "a$(printf %02d $i) cuenta: «$2» esperado $1 · delante $($ADB shell dumpsys window | grep -m1 mCurrentFocus | tr -d '\r' | grep -oE '[a-z]+\.[A-Za-z0-9_./]+' | head -1) · $(dijo)"; }
while IFS='|' read -r e f <&8; do [ -n "$f" ] && a "$e" "$f"; done 8<<'L'
ajustes|métete a los ajustes
ajustes|métase a los ajustes
ajustes|entra a la configuración
ajustes|entre a los ajustes del celular
ajustes|lléveme a la configuración
ajustes|abre los ajustes
ajustes|quiero ver los ajustes
otra|entra a la app de los contactos
inicio|no abras los ajustes
inicio|vaya al inicio
L
echo "--- FIN DEL 208 ---"
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
