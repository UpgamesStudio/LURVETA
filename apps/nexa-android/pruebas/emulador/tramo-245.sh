# Tramo 245 (pruebas independientes de la 0.7.2): el volumen a la mitad y a cero, y «no lo mandes» cuando ya salió, con frases de la calle y sus contrarios.
preparar; . "$DIR/frases-comun.sh"; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1
$ADB shell appops set $QUIEN WRITE_SETTINGS allow || true; $ADB shell settings put system screen_brightness_mode 0
vol() { $ADB shell cmd media_session volume --stream 3 --get 2>/dev/null | grep -oE 'volume is [0-9]+' | grep -oE '[0-9]+'; }
pon() { $ADB shell cmd media_session volume --stream 3 --set "$1" > /dev/null 2>&1; }
i=0; v() { i=$((i+1)); gancho "--es oido 'gracias'" 1; $ADB shell input keyevent 3; pon 5; $ADB shell cmd audio set-ringer-mode NORMAL > /dev/null 2>&1; sleep 1; $ADB logcat -c || true; decir "nexa $2" 1; espera_n 'fin ok' 1 14; sleep 1
  echo "v$(printf %02d $i) cuenta: «$2» esperado $1 · volumen 5 a $(vol) · timbre $($ADB shell settings get global mode_ringer | tr -d '\r') · $(dijo)"; }
v medio "baja el volumen hasta la mitad"
v medio "bájele el volumen hasta la mitad"
v medio "súbale el volumen hasta la mitad"
v medio "baje el volumen a la mitad"
v vol20 "baja el volumen hasta el 20"
v vol0 "bájele todo"
v volmax "súbale todo"
v vol0 "póngale volumen cero"
v vol0 "deje el volumen en cero"
v vol0 "apague todo el sonido"
v vol0 "apague el sonido"
v vol0 "quíteme todo el ruido"
v igual "no le baje todo"
v igual "no le ponga volumen cero"
v igual "no apague el sonido"
v mirar "baja el volumen hasta el veinte por ciento"
v mirar "sube hasta arriba"
v mirar "baja hasta abajo"
echo "=== NO LO MANDES, CUANDO YA SALIÓ ==="
. "$DIR/frases-comun.sh"; contactos9; gancho "--es chat_prueba si" 1; $ADB shell cmd notification allow_listener $QUIEN/com.lurveta.nexa.MensajesNexa; gancho "--es wa_prueba 1" 1; gancho "--es api http://10.0.2.2:8787 --es token prueba --es usuario prueba" 2
R() { timeout 10 $ADB logcat -d -s ManosNexa; }
# ID 'orden' 'patrón de salida' segundos 'dicho' esperado (verdad | otra)
y() { gancho "--es oido 'cállate'" 2; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; decir "$2" 1; espera_n "$3" 1 40; espera_n 'fin ok' 1 12; sleep $4; decir "nexa $5" 7
  echo "$1 cuenta: «$5» a los $4 s esperado $6 · verdad $(R | grep -c 'dice «Ese mensaje ya había salido') · mintió $(R | grep -c 'dice «Listo, no lo \(hago\|envié\)') · $(dijo)"; }
W='WAFALSO ENVIADO'; D='nexa dile a Nati que ya voy'
y y1 "$D" "$W" 3 'no lo mande' verdad; y y2 "$D" "$W" 3 'cancele' verdad; y y3 "$D" "$W" 3 'no se lo mandes' verdad; y y4 "$D" "$W" 45 'no lo mandes' verdad; y y5 "$D" "$W" 3 'espere' verdad; y y6 "$D" "$W" 3 'cancela el mensaje' verdad
gancho "--es wa_aviso 'id=91;app=whatsapp;chat=Nati;textos=a qué hora salimos'" 2; y y7 'nexa respóndele a Nati que ya voy' 'WAFALSO RESPUESTA' 3 'no lo mandes' verdad
y y8 'nexa escríbele a @mama en Lurveta que ya voy' 'paso: Enviado a @mama' 3 'no lo mandes' verdad
y y9 "$D" "$W" 3 'no le escribas a Pedro Ruiz' otra; y z1 "$D" "$W" 3 'no me digas groserías' otra; y z2 "$D" "$W" 3 'no me mandes notificaciones' otra
$ADB logcat -c; decir "$D" 1; espera_n "$W" 1 40; espera_n 'fin ok' 1 12; sleep 2; decir 'nexa pon un temporizador de diez minutos' 6; decir 'nexa cancela' 6; echo "z3 cuenta: «cancela» tras poner un temporizador esperado otra · verdad $(R | grep -c 'dice «Ese mensaje ya había salido') · mintió 0 · $(dijo)"
echo "--- FIN DEL 245 ---"

$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
