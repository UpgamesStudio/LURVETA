# Tramo 209 (pruebas independientes de la 0.7.2): contestar y rechazar una llamada con la voz, de un número guardado y de uno sin guardar. Números inventados del emulador.
PERMISOS="READ_PHONE_STATE ANSWER_PHONE_CALLS READ_CALL_LOG CALL_PHONE"; preparar; . "$DIR/frases-comun.sh"; contactos9; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1;
est() { $ADB shell dumpsys telephony.registry | grep -m1 -oE 'mCallState=[0-9]' | tail -c 2 | tr -d '\r\n'; }
R() { timeout 10 $ADB logcat -d -s ManosNexa; }
g=3005550101
i=0; ll() { i=$((i+1)); $ADB shell input keyevent 3; sleep 3; $ADB logcat -c || true; local n=300555030$i; [ "$1" = guardado ] && n=$g; local p0=$($ADB shell pidof $QUIEN | tr -d '\r'); $ADB emu gsm call $n > /dev/null; espera_n 'panel: dice «Te llama\|panel: dice «.*Contestas' 1 20; [ "$4" = encima ] || oye_ya 24; sleep .5; gancho "--es oido '$2'" 1
  for k in 1 2 3 4 5 6 7 8; do [ "$(est)" = 1 ] || break; sleep 1; done; local e=$(est); sleep 3; foto e209-$i-despues; local w=$($ADB shell dumpsys window windows | grep -c "Window #.*$QUIEN"); $ADB emu gsm cancel $n > /dev/null; sleep 4; local p1=$($ADB shell pidof $QUIEN | tr -d '\r')
  echo "t$i cuenta: $1 «$2» ${4:-al terminar} esperado $3 · estado $e · ventanas durante $w, después $($ADB shell dumpsys window windows | grep -c "Window #.*$QUIEN") · proceso $([ "$p0" = "$p1" ] && echo igual || echo "cambió $p0 $p1")"; R | grep -E 'panel: |paso:|llamada' | sed -E 's/^(.{18}).*ManosNexa: /  \1 /' | cut -c1-200 | tail -12; }
ll guardado 'sí' 2; ll sin 'sí' 2; ll guardado 'no' 0; ll sin 'no gracias' 0; ll sin 'contéstale' 2; ll guardado 'ahora no puedo' 0; ll guardado 'dale contesta' 2; ll sin 'rechácela' 0; ll guardado 'sí' 2 encima; ll sin 'no' 0 encima
echo "--- FIN DEL 209 ---"
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
