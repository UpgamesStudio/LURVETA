# Tramo 244 (pruebas independientes de la 0.7.2): contestar y rechazar con la voz, con frases de la calle, sus contrarios y su propio eco. Números inventados del emulador.
PERMISOS="READ_PHONE_STATE ANSWER_PHONE_CALLS READ_CALL_LOG CALL_PHONE"; preparar; . "$DIR/frases-comun.sh"; contactos9; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1;
est() { $ADB shell dumpsys telephony.registry | grep -m1 -oE 'mCallState=[0-9]' | tail -c 2 | tr -d '\r\n'; }
R() { timeout 10 $ADB logcat -d -s ManosNexa; }
g=3005550101
i=0; ll() { i=$((i+1)); $ADB shell input keyevent 3; sleep 3; $ADB logcat -c || true; local n=3005550$((300+i)) d="$1" h=oido; [ $((i%2)) = 0 ] && n=$g; case "$d" in ECO*) d="${d#ECO }"; h=oido_eco;; esac
  local p0=$($ADB shell pidof $QUIEN | tr -d '\r'); $ADB emu gsm call $n > /dev/null; espera_n 'panel: dice «Te llama\|panel: dice «.*Contestas' 1 20
  case $3 in fin) oye_ya 24; [ $h = oido ] && sleep .8;; segunda) oye_ya 24; sleep .8; gancho "--es oido 'mmm a ver'" 1; espera_n 'panel: dice «No te entendí' 1 10; oye_ya 24; [ $h = oido ] && sleep .8;; encima) sleep .6;; esac; gancho "--es $h '$d'" 1
  local k; for k in 1 2 3 4 5 6; do [ "$(est)" = 1 ] || break; sleep 1; done; local e=$(est); $ADB emu gsm cancel $n > /dev/null; sleep 4; local p1=$($ADB shell pidof $QUIEN | tr -d '\r')
  echo "t$i cuenta: «$1» $3 · esperado $2 · estado $e · proceso $([ "$p0" = "$p1" ] && echo igual || echo "cambió $p0 $p1")"; R | grep -E 'panel: |paso:|llamada' | sed -E 's/^(.{18}).*ManosNexa: /  \1 /' | cut -c1-170 | tail -11; }
ll 'sí' 2 fin
ll 'contéstele' 2 fin
ll 'no, contéstele' 2 fin
ll 'conteste pues' 2 fin
ll 'pásemela' 2 fin
ll 'cójala' 2 fin
ll 'hágale' 2 fin
ll 'no importa, contesta' 2 fin
ll 'rechácela' 0 fin
ll 'cuélguele' 0 fin
ll 'no gracias' 0 fin
ll 'no la conteste' 0 fin
ll 'más tarde' 0 fin
ll 'cancela' 0 fin
ll 'no la rechace' 1 fin
ll 'quién es' 1 fin
ll 'déjela que suene' 1 fin
ll 'silencio' 1 fin
ll 'espere un momento' 1 fin
ll 'contéstale' 2 encima
ll 'no gracias' 0 encima
ll 'rechácela' 0 encima
ll 'no la rechace' 1 encima
ll 'quién es' 1 encima
ll 'ECO te llama camila contesta' 1 encima
ll 'ECO contestas' 1 fin
ll 'ECO di sí o no' 1 fin
ll 'ECO sí o no' 1 segunda
ll 'contéstele' 2 segunda
ll 'rechácela' 0 segunda
echo "--- FIN DEL 244 ---"
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
