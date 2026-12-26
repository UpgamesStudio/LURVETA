# Nexa nunca oye sin que se vea. Cada camino, muchas veces: al final de cada uno, o dejó de oír, o se ve que oye.
V=0; X=0; VUELTAS="${VUELTAS:-10}"
como() { local k="v$RANDOM$RANDOM"; gancho "--es a_la_vista $k" 0; for j in 1 2 3 4 5; do R="$($ADB logcat -d -v raw -s NexaVista | grep "^$k = " | tail -1 | tr -d '\r' | sed 's/^[^=]*= //')"; [ -n "$R" ] && break; sleep .5; done; echo "$R"; }
mira_es() {      # mira_es 'nombre' [debe]: debe=calla | algo
  local r v="" bien=0; r="$(como)"
  case "$r" in
    oyendo*burbuja|preguntando*burbuja) [ "${2:-algo}" = calla ] || bien=1;;
    oyendo*allá|preguntando*allá) v="$(se_ve 'Te oigo|Nexa te oye|¿')"; [ "$v" = sí ] && [ "${2:-algo}" != calla ] && bien=1;;
    '') ;;
    *) bien=1;;
  esac
  if [ $bien = 1 ]; then V=$((V + 1)); echo "  bien · $1 · $r $v"; else X=$((X + 1)); echo "  MAL · $1 · $r $v"; foto "vista-mal-$X"; fi
}
calla() { gancho "--es oido 'gracias'" 1; $ADB shell am force-stop com.android.settings; $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true; }
suena() { local h=no; $ADB logcat -d -s ManosNexa | grep -q 'suena el fin' && h=sí; if [ $h = "$1" ]; then V=$((V + 1)); echo "  bien · tono $h · $2"; else X=$((X + 1)); echo "  MAL · tono $h · $2"; $ADB logcat -d -s ManosNexa | grep 'panel:' | tail -6; fi; }
micro() { toca 'Hablar con Nexa' 1; case "$(como)" in oyendo*) ;; *) echo "  el micrófono no abrió: $(como)"; X=$((X + 1));; esac; }
oiga() { local i; for i in $(seq 1 12); do case "$(como)" in oyendo*) return 0;; esac; sleep .5; done; echo "  no llegó a oír: $(como)"; X=$((X + 1)); }
otra() { $ADB shell am start -a android.settings.SETTINGS > /dev/null 2>&1; sleep 2; }
lector() {      # lector sí|no: un lector de pantalla que pide explorar tocando, como TalkBack
  if [ "$1" = sí ]; then $ADB install -r "$RUNNER_TEMP/lector.apk" | tail -1; $ADB shell settings put secure enabled_accessibility_services "$N/com.lurveta.nexa.ManosNexa:com.lurveta.lector/com.lurveta.lector.Lector"
  else $ADB shell settings put secure enabled_accessibility_services "$N/com.lurveta.nexa.ManosNexa"; fi; sleep 6
  E="$($ADB shell dumpsys accessibility | grep -oE 'touchExplorationEnabled=[a-z]+' | head -1)"; echo "  lector $1: $E"; case "$1 $E" in "sí "*true|"no "*false) ;; *) X=$((X + 1)); echo "  MAL · el lector de prueba no quedó $1";; esac
}
# ¿Android tiene el micrófono abierto para alguien? Lo dice él, no Nexa
abierto() { $ADB shell dumpsys audio | tr -d '\r' | awk '/RecordActivityMonitor/{f=1} /recording activity|Events log: recording/{if(f)exit} f' | grep -cE 'active\? true' ; }
# Espera a que de verdad oiga (el micrófono de Android abierto)
oye_ya() { local i; for i in $(seq 1 30); do [ "$(abierto)" -gt 0 ] && { echo "  oye: micrófono abierto, $(como)"; return 0; }; sleep 1; done; X=$((X + 1)); echo "  MAL · no llegó a oír · $1 · $(como)"; $ADB logcat -d -s ManosNexa | grep -E 'panel:|llamadas:|emergencia:' | tail -6 | cut -c1-190; return 0; }
# termina 'nombre' [tope]: sin que nadie diga nada, ¿deja de oír sola? Con el micrófono de verdad de Android, no el de las pruebas
termina() { local t0 t e n=0; t0=$(date +%s); while :; do if [ "$(abierto)" = 0 ]; then n=$((n + 1)); else n=0; fi; t=$(( $(date +%s) - t0 )); [ $n -ge 6 ] && break; [ $t -ge "${2:-60}" ] && break; sleep 1; done; e="$(como)"
  if [ $n -ge 6 ]; then V=$((V + 1)); echo "  bien · $1 · cerró sola, a los $t s · $e"; else X=$((X + 1)); echo "  MAL · $1 · a los $t s sigue abierta · $e"; fi; $ADB logcat -d -s ManosNexa | grep -E 'panel:|llamadas:|emergencia:|burbuja:|horizonte: (suena|fin)' | tail -7 | cut -c1-190; }
despierta() { $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard; sleep 2; }
cerrada() { case "$(como)" in oyendo*|preguntando*|'') X=$((X + 1)); echo "  MAL · sigue oyendo · $1 · $(como)";; *) V=$((V + 1)); echo "  bien · ya no oye · $1";; esac; }
if [ "$VISTA" = solos ]; then
  $ADB shell dumpsys audio | grep -n -iE "record" | head -12 | cut -c1-160; echo "reconocedor: $($ADB shell cmd package query-services -a android.speech.RecognitionService --brief 2>/dev/null | grep -c /)"; gancho "--es sos_prueba 1" 1; gancho "--es oido_prueba 0" 1; $ADB emu avd hostmicoff > /dev/null 2>&1
  for vuelta in $(seq 1 $VUELTAS); do echo "vuelta $vuelta"
    calla; $ADB shell input keyevent 223; sleep 3; decir 'nexa' 1; oye_ya bloqueado; termina "la llaman con el celular bloqueado"; despierta
    calla; $ADB shell input keyevent 223; sleep 3; decir 'nexa recuerdame pagar el agua' 1; oye_ya pregunta; termina "bloqueado, y ella pregunta"; despierta
    calla; $ADB emu gsm call 5551234 > /dev/null 2>&1; oye_ya llamada; $ADB shell input keyevent 223; termina "timbra una llamada" 90; $ADB emu gsm cancel 5551234 > /dev/null 2>&1; sleep 2; despierta
    calla; decir 'nexa ayuda' 1; oye_ya emergencia; $ADB shell input keyevent 223; termina "una emergencia (simulada, no llama)" 120; despierta
    calla; otra; $ADB shell input swipe 1016 1200 1016 1200 9000 & H=$!; sleep 1; oye_ya sostenida; $ADB shell input keyevent 223; termina "la burbuja sostenida, al apagar"; wait $H; despierta
    calla; otra; $ADB shell input swipe 1016 1200 1016 1200 6000 & H=$!; sleep 1; oye_ya sostenida; wait $H; termina "la burbuja sostenida, al soltarla"
  done
  gancho "--es oido_prueba 1" 1; gancho "--es ajuste_voz sonidos=0" 1; lector sí; lista
  for vuelta in 1 2 3; do gancho "--es oido 'gracias'" 2; $ADB logcat -c || true; decir 'nexa que hora es' 1; espera_n 'cerrada por silencio' 1 30; sleep 1; suena sí "con lector de pantalla y los tonos apagados"; done
  lector no; lista; gancho "--es oido 'gracias'" 2; $ADB logcat -c || true; decir 'nexa que hora es' 1; espera_n 'cerrada por silencio' 1 30; sleep 1; suena no "sin lector y con los tonos apagados"
  gancho "--es ajuste_voz sonidos=1" 1; echo "VISTA: $V bien · $X mal"; return 0
fi
todo() { local k="d$RANDOM$RANDOM"; gancho "--es a_la_vista $k --es detalle 1" 1; $ADB logcat -d -v raw -s NexaVista | grep "^$k = " | tail -1 | cut -c1-230; }
if [ "$VISTA" = apaga ]; then      # ¿Cuánto tarda en dejar de oír desde que la pantalla se apaga? Con el reloj del celular
  for vuelta in $(seq 1 $VUELTAS); do for antes in nada llamada; do
    [ $antes = llamada ] && { calla; $ADB emu gsm call 5551234 > /dev/null 2>&1; sleep 5; $ADB emu gsm cancel 5551234 > /dev/null 2>&1; sleep 3; }
    calla; otra; decir 'nexa' 1; oiga
    $ADB shell 'log -t Reloj orden; input keyevent 223; log -t Reloj enviada; for i in 1 2 3 4 5 6 7 8 9 10 11 12; do dumpsys power | grep -q mWakefulness=Awake || { log -t Reloj dormida; break; }; sleep 0.1; done'
    sleep 4; $ADB logcat -d -v epoch -s Reloj ManosNexa | grep -E "Reloj|deja de oír|sin un motivo" | awk -v v="$vuelta, antes: $antes" '/: orden/{o=$1} /enviada/{e=$1} /dormida/{d=$1} /deja de oír|sin un motivo/{if(!f)f=$1; m=$0} END{printf "  RETRASO vuelta %s · orden enviada a los %d ms · Android dormido a los %d ms · Nexa dejó de oír a los %d ms\n", v, (e-o)*1000, (d-o)*1000, f?(f-o)*1000:-1; sub(/.*panel: /,"",m); print "    " m}'
    cerrada "a los 4 s, antes: $antes"; echo "  $(todo)"; $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard; sleep 2; done; done
  echo "VISTA: $V bien · $X mal"; return 0
fi
apagado() { $ADB shell dumpsys power | grep -q 'mWakefulness=Awake' && echo encendida || echo apagada; }
hizo() { if $ADB logcat -d -s ManosNexa | grep -qE "$2"; then V=$((V + 1)); echo "  bien · $1"; else X=$((X + 1)); echo "  MAL · $1 · pantalla $(apagado) · $(como)"; $ADB logcat -d -s ManosNexa | grep -E 'panel:|emergencia:|llamadas:' | tail -9 | cut -c1-190; fi; }
sigue() { case "$(como)" in oyendo*|preguntando*) V=$((V + 1)); echo "  bien · sigue oyendo · $1";; *) X=$((X + 1)); echo "  MAL · se cortó · $1 · $(como)"; $ADB logcat -d -s ManosNexa | grep -E 'panel:|emergencia:|llamadas:|burbuja:' | tail -8 | cut -c1-190;; esac; }
if [ "$VISTA" = corte ]; then gancho "--es atasco 1" 1      # Se corta la llamada que timbra, a oscuras: ¿cuánto tarda en dejar de oír, y a quién se espera?
  for vuelta in $(seq 1 $VUELTAS); do
    calla; $ADB emu gsm call 5551234 > /dev/null 2>&1; espera_n 'panel: escuchando' 1 30; $ADB shell input keyevent 223; sleep 4; sigue "timbra una llamada"
    $ADB shell 'log -t Reloj orden; for i in $(seq 1 60); do e=$(dumpsys telephony.registry | grep -m1 mCallState | tr -d " "); m=$(dumpsys audio | grep -m1 -E "Actual mode|mMode *[:=]|- mode" | tr -d "\t"); log -t Reloj "ve $e $m"; case "$e" in *=0) break;; esac; sleep 0.1; done' & H=$!
    sleep .3; $ADB emu gsm cancel 5551234 > /dev/null 2>&1; M=""; for k in 1 2 3 4 5 6; do M="$M | $(todo | cut -d= -f2-)"; done; wait $H; sleep 1
    echo "  vuelta $vuelta"; echo "    lo que cree, cada segundo: $M" | cut -c1-600; $ADB logcat -d -v epoch -s Reloj ManosNexa NexaVista NexaAtasco | awk '/: orden/{o=$1} o{t=($1-o)*1000; $1=""; if(!v[$0]++ && t<15000) printf "    %6d ms %s\n", t, substr($0,1,($0~/NexaAtasco/)?900:170)}' | tail -30
    $ADB logcat -d -s NexaAtasco | grep -oE "duró [0-9]+ ms" | sed 's/^/    ATASCO /'; cerrada "a los 6 s de cortarse la llamada"; despierta; done
   $ADB shell cat /proc/loadavg; echo "VISTA: $V bien · $X mal"; return 0
fi
if [ "$VISTA" = timbra ]; then      # Mientras la llamada siga timbrando, no se cierra antes de tiempo
  no_vio() { if $ADB logcat -d -s ManosNexa | grep -q 'lo vi antes del aviso'; then X=$((X + 1)); echo "  MAL · la dio por terminada · $1"; $ADB logcat -d -s ManosNexa | grep -E 'llamadas:|panel:' | tail -9 | cut -c1-190; else V=$((V + 1)); echo "  bien · no la dio por terminada · $1"; fi; }
  oyente=com.lurveta.nexa/com.lurveta.nexa.MensajesNexa
  for vuelta in $(seq 1 $VUELTAS); do echo "vuelta $vuelta"
    calla; $ADB emu gsm call 5551111 > /dev/null 2>&1; espera_n 'panel: escuchando' 1 30; sleep 12; sigue "timbra 12 s más"; echo "    $(todo | cut -d= -f2-)"; no_vio "12 s timbrando"
    gancho "--es oido ''" 1; espera_n 'panel: escuchando' 2 20; $ADB shell input keyevent 223; sleep 12; sigue "segunda pregunta, a oscuras, 12 s más"; echo "    $(todo | cut -d= -f2-)"; no_vio "segunda pregunta"
    $ADB emu gsm cancel 5551111 > /dev/null 2>&1; $ADB emu gsm call 5552222 > /dev/null 2>&1; espera_n 'entra una de.*2 2 2 2' 1 25; espera_n 'panel: escuchando' 3 25; hizo "la segunda llamada, justo al cortar la primera: pregunta por ella" 'entra una de.*2 2 2 2'; sleep 8; sigue "la segunda sigue timbrando"; echo "    $(todo | cut -d= -f2-)"
    $ADB emu gsm cancel 5552222 > /dev/null 2>&1; sleep 4; cerrada "a los 4 s de cortar la segunda"; $ADB logcat -d -s ManosNexa | grep -E 'llamadas:' | tail -8 | cut -c1-170; despierta
    calla; $ADB shell cmd notification allow_listener "$oyente"; gancho "--es wa_prueba 1" 2; gancho "--es wa_llamada 'id=9;app=whatsapp;quien=Rosa'" 1; espera_n 'panel: dice «Te llama Rosa' 1 20; espera_n 'panel: escuchando' 1 20; sleep 10; sigue "WhatsApp timbra 10 s más"; echo "    $(todo | cut -d= -f2-)"; no_vio "WhatsApp"; $ADB shell "$B --es wa_quita 9" > /dev/null 2>&1; sleep 4; cerrada "WhatsApp dejó de timbrar"
  done
  $ADB shell pm revoke $N android.permission.READ_PHONE_STATE; sleep 12; gancho "--es oido_prueba 1" 1; calla; $ADB emu gsm call 5551111 > /dev/null 2>&1; sleep 10; echo "    sin permiso: $(todo | cut -d= -f2-)"; case "$(todo)" in *sigue=null*) V=$((V + 1)); echo "  bien · sin el permiso no adivina";; *) X=$((X + 1)); echo "  MAL · sin el permiso";; esac; no_vio "sin permiso"; $ADB emu gsm cancel 5551111 > /dev/null 2>&1; $ADB shell pm grant $N android.permission.READ_PHONE_STATE
  echo "VISTA: $V bien · $X mal"; return 0
fi
if [ "$VISTA" = siguen ]; then     # Los cuatro casos que sí deben seguir oyendo a oscuras: el vigilante no los corta (6 s a oscuras, y él mira cada 1,5)
  gancho "--es sos_prueba 1" 1; gancho "--es sos_contactos ''" 1; M='emergencia: marcador con el [0-9]+ .simulado'
  for vuelta in $(seq 1 $VUELTAS); do echo "vuelta $vuelta"
    calla; decir 'nexa ayuda' 1; espera_n 'panel: escuchando' 1 25; $ADB shell input keyevent 223; sleep 6; sigue "la pregunta de emergencia"; gancho "--es oido 'si'" 4; hizo "y el «sí» a los 6 s vale" "$M"; despierta
    calla; $ADB emu gsm call 5551234 > /dev/null 2>&1; espera_n 'panel: escuchando' 1 30; $ADB shell input keyevent 223; sleep 6; sigue "timbra una llamada"; $ADB emu gsm cancel 5551234 > /dev/null 2>&1; sleep 3; cerrada "al cortarse la llamada"; despierta
    calla; $ADB shell input keyevent 223; sleep 3; decir 'nexa' 1; espera_n 'panel: escuchando' 1 20; sleep 6; sigue "la llaman con el celular bloqueado"; gancho "--es oido ''" 1; espera_n 'panel: escuchando' 2 15; gancho "--es oido ''" 2; cerrada "y si nadie habla, cierra"; despierta
    calla; otra; $ADB shell input swipe 1016 1200 1016 1200 9000 & H=$!; sleep 7; sigue "la burbuja sostenida"; wait $H; sleep 1; gancho "--es oido ''" 2; cerrada "al soltarla sin decir nada"
  done
  echo "VISTA: $V bien · $X mal"; return 0
fi
apps_de_prueba() {
  $ADB install -r "$RUNNER_TEMP/uno.apk" | tail -1; $ADB install -r "$RUNNER_TEMP/dos.apk" | tail -1
  U=com.prueba.uno; D=com.prueba.dos; SRV="$S/servidor-prueba${SUFIJO}.txt"; curl -s -H 'Authorization: Bearer prueba' 'http://localhost:8787/prueba?foto=si' > /dev/null || true
  app() { $ADB logcat -d -v raw -s AppPrueba | grep -cE "$1"; }
  aguarda() { local i; for i in $(seq 1 "${2:-20}"); do [ "$(app "$1")" -gt 0 ] && return 0; sleep .5; done; echo "  (no llegó: $1)"; return 1; }
  lanza() { calla; $ADB shell am force-stop $U; $ADB shell am force-stop $D; $ADB shell am start -n $1/com.prueba.${3:-Una} --ei ocupada $2 --es cuando ${4:-foco} > /dev/null 2>&1; }
  cap() { $ADB shell 'ls /sdcard/Pictures/Screenshots 2>/dev/null | wc -l' | tr -d '\r'; }; mandadas() { grep -c 'POST /nexus/pantalla' "$SRV" || true; }
  ordena() { case "$1" in
    captura) decir 'nexa toma una captura' 0;; foto) decir 'nexa que hay en mi pantalla' 0;; punto) gancho "--es pasos '[{\"tipo\":\"tocar\",\"x\":$( [ -n "${ABAJO:-}" ] && echo 540 || echo $BX ),\"y\":$( [ -n "${ABAJO:-}" ] && echo 1700 || echo $BY )}]'" 0;;
    desliza) gancho "--es pasos '[{\"tipo\":\"deslizar\",\"direccion\":\"abajo\"}]'" 0;; boton) gancho "--es pasos '[{\"tipo\":\"tocar\",\"texto\":\"${BOTON:-Continuar}\"}]'" 0;; escribe) gancho "--es pasos '[{\"tipo\":\"escribir\",\"texto\":\"hola\"}]'" 0;; esac; }
  # hace nada|algo 'caso' orden: después de pedirla y de que la app quede libre, ¿hubo captura, foto enviada, toque, texto o deslizada?
  hace() { local c0 e0 c e t f p k; c0=$(cap); e0=$(mandadas); ordena $3; espera_n 'fin ok' 1 45; [ "${OCUPA:-0}" -gt 0 ] && aguarda LIBRE 70; sleep 3
    for k in $(seq 1 $([ $1 = algo ] && echo 12 || echo 3)); do c=$(( $(cap) - c0 )); e=$(( $(mandadas) - e0 )); t=$(app 'TOQUE|BOTON|ESCRITO|CORRIDA'); case "$3" in captura) f=$c;; foto) f=$e;; *) f=$t;; esac; [ $f -gt 0 ] && break; sleep 1.5; done      # la captura del sistema se guarda segundos después
    p=$($ADB logcat -d -s ManosNexa | grep -cE 'foto: [0-9]+x[0-9]+|paso: (Tomé una captura|Toqué|Deslicé|Escribí|Mirando)')
    if [ $1 = mide ]; then echo "  SE MIDE · $2 · $3 · capturas $c, enviadas $e, en la app $t, hechas por Nexa $p"
    else local n=$((c + e + t + p)) bien=0; [ $1 = nada ] && [ $n = 0 ] && bien=1; [ $1 = algo ] && [ $f -gt 0 ] && bien=1
    [ -n "${AJENA:-}" ] && [ "$(app "$AJENA (TOQUE|BOTON|ESCRITO)")" -gt 0 ] && { bien=0; echo "  (le llegó algo a $AJENA)"; }
    if [ $bien = 1 ]; then V=$((V + 1)); echo "  bien · $2 · $3 · capturas $c, enviadas $e, en la app $t, hechas $p"; else X=$((X + 1)); echo "  MAL · $2 · $3 · se esperaba $1 · capturas $c, enviadas $e, en la app $t, hechas $p"; fi; fi
    $ADB logcat -d -v epoch -s Reloj ManosNexa AppPrueba | grep -E 'AppPrueba|paso:|fin ok|delante:|candado:|foto:|mirar:|panel: dice' | awk 'NR==1{o=$1} {t=($1-o)*1000; $1="";$2="";$3=""; printf "      %6d ms %s\n", t, substr($0,1,170)}' | tail -14; }
  dijo() { if $ADB logcat -d -s ManosNexa | grep -qE "panel: dice «$2"; then V=$((V + 1)); echo "  bien · lo dice · $1"; else X=$((X + 1)); echo "  MAL · no lo dice · $1"; fi; }
  # ya 'caso' 'frase' 'señal' [tope ms]: cuánto pasa entre decirlo y la señal, con el reloj del celular, mientras la app sigue ocupada
  ya() { $ADB shell "log -t Reloj va; $B --es voz '$2'" > /dev/null 2>&1; espera_n "$3" 1 12; sleep 1; local ms="$($ADB logcat -d -v epoch -s Reloj ManosNexa | awk -v s="$3" '/Reloj/&&/va/{o=$1} o&&$0~s&&!f{f=1; printf "%d", ($1-o)*1000}')" l; l=$(app LIBRE)
    if [ -n "$ms" ] && [ "$ms" -le "${4:-2500}" ] && [ "$l" = 0 ]; then V=$((V + 1)); echo "  bien · $1 · a los $ms ms"; else X=$((X + 1)); echo "  MAL · $1 · ${ms:-sin señal} ms · la app ya estaba libre: $l"; $ADB logcat -d -s ManosNexa | tail -14 | cut -c1-200; fi; }
  $ADB logcat -c || true; $ADB shell am start -n $D/com.prueba.Una > /dev/null 2>&1; aguarda LUGAR; BX=$($ADB logcat -d -v raw -s AppPrueba | grep -m1 LUGAR | tr -d '\r' | awk '{print $(NF-1)}'); BY=$($ADB logcat -d -v raw -s AppPrueba | grep -m1 LUGAR | tr -d '\r' | awk '{print $NF}'); echo "  el botón está en ${BX:=540} ${BY:=1000}"; $ADB shell input keyevent 3; sleep 1
  banco() { gancho "--es vetada_prueba '$1'" 1; }
  gancho "--es sos_prueba 1" 1; gancho "--es sos_contactos ''" 1
}
lista_de_ventanas() { gancho "--es ventanas '$1'" 6; gancho "--es ventanas '$1-limpia'" 7; $ADB logcat -d -v raw -s NexaVentanas | sed 's/^/      /' | cut -c1-200; $ADB shell dumpsys accessibility | tr -d '\r' | grep -E 'AccessibilityWindowInfo\[' | cut -c1-230 | sed 's/^/      sistema: /' | head -8; }
encima() { local sf o m L; ABAJO=1; L='captura foto punto desliza boton escribe'; BOTON=Seguir
  flota() { lanza $D 0; aguarda LISTA; $ADB shell am start -n $U/com.prueba.Flota --ez sinfoco $1 --ei ocupada 0 > /dev/null 2>&1; sleep 3; }
  for sf in false true; do echo " otra app abajo y una marcada encima (sin foco: $sf)"; banco $U; OCUPA=0
    for o in $L; do flota $sf; hace nada "marcada encima, sin foco $sf" $o; done; done
  echo " otra app abajo y la lenta encima (sin foco: false)"; banco no; OCUPA=1
    for o in $L; do lanza $D 0; aguarda LISTA; $ADB shell am start -n $U/com.prueba.Flota --ez sinfoco false --ei ocupada 16000 > /dev/null 2>&1; aguarda OCUPADA; hace nada "lenta encima, con foco" $o; done
  echo " al cerrar la marcada, todo vuelve"; banco $U; OCUPA=0; ABAJO=""
  for o in $L; do lanza $D 0; aguarda LISTA; $ADB shell am start -n $U/com.prueba.Una > /dev/null 2>&1; sleep 3; $ADB shell input keyevent 4; sleep 3; hace algo "volví atrás a la otra" $o; done
  for o in captura boton; do flota true; $ADB shell input keyevent 4; sleep 3; hace algo "cerré la de encima" $o; done
  lanza $U 0; aguarda LISTA; $ADB shell input keyevent 3; sleep 3; hace algo "fui al inicio" captura
  lanza $U 0; aguarda LISTA; $ADB shell am start -n $N/com.lurveta.nexa.MainActivity > /dev/null 2>&1; sleep 4; $ADB shell dumpsys window | grep -m1 mCurrentFocus; $ADB shell dumpsys activity activities | grep -m1 -i ResumedActivity | cut -c1-150; hace nada "abrí Nexa" captura; hizo "y dice cómo seguir" 'panel: dice «.*Abre otra app o el inicio y te ayudo'; $ADB shell input keyevent 3; sleep 3; $ADB logcat -c || true; hace algo "y desde el inicio ya ayuda" captura
  echo " Nexa vuelve a empezar con la marcada ya encima"; ABAJO=1; flota true; $ADB logcat -c || true; $ADB shell "kill -9 \$(pidof $N)"; espera_n 'encendidas' 1 60; sleep 8; gancho "--es oido_prueba 1" 1; banco $U; $ADB logcat -d -s ManosNexa | grep -E 'encendidas|vetada de mentira|candado:' | tail -4 | cut -c1-160; $ADB shell dumpsys window | grep -m1 mCurrentFocus
  for o in $L; do $ADB logcat -c || true; hace mide "recién vuelta a empezar" $o; done; ABAJO=""; BOTON=Continuar; }
if [ "$VISTA" = reinicio ]; then      # Nexa vuelve a empezar con la app de dinero encima, y también cuando ya se cerró. Con un paquete de la lista, sin ganchos
  apps_de_prueba; $ADB install -r "$RUNNER_TEMP/tres.apk" | tail -1; T=co.com.tuya.app; OCUPA=0; banco no; L='captura foto punto desliza boton escribe'; BOTON=Seguir
  empieza() { $ADB logcat -c || true; local antes="$($ADB shell pidof $N | tr -d '\r')" t0; t0=$(date +%s); $ADB shell "kill -9 \$(pidof $N)"; espera_n 'encendidas' 1 60; echo "  Nexa: antes $antes, ahora $($ADB shell pidof $N | tr -d '\r'), encendida a los $(( $(date +%s) - t0 )) s"; sleep 3; gancho "--es oido_prueba 1" 1; $ADB logcat -d -s ManosNexa | grep -E 'encendidas|candado|delante' | tail -4 | cut -c1-170 | sed 's/^/      /'; }
  delante() { $ADB shell dumpsys activity activities | tr -d '\r' | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -oE '[a-zA-Z0-9_.]+/' | head -1 | tr -d /; }
  abre_t() { calla; $ADB shell am force-stop $T; $ADB shell am force-stop $D; $ADB shell am start -n $D/com.prueba.Una > /dev/null 2>&1; aguarda "$D LISTA"; $ADB shell am start -n $T/com.prueba.$1 --ez sinfoco $2 > /dev/null 2>&1; aguarda "$T LUGAR"; sleep 3; }
  va() { if [ "$1" = 1 ]; then V=$((V + 1)); echo "  bien · $2"; else X=$((X + 1)); echo "  MAL · $2"; $ADB logcat -d -s ManosNexa | grep -E 'paso:|orden |candado:|panel: dice|callada' | tail -8 | cut -c1-200; fi; }
  for sf in true false true; do echo " vuelve a empezar con la app de dinero encima (sin foco: $sf)"; ABAJO=1; abre_t Flota $sf; empieza
    for o in $L; do $ADB logcat -c || true; hace nada "recién vuelta a empezar, sin foco $sf" $o; done; ABAJO=""; done
  for como in Una Flota; do echo " vuelve a empezar cuando la de dinero ya se cerró ($como)"; abre_t $como true; $ADB shell input keyevent 4; sleep 3; Q=$(delante); [ "$Q" = $D ] || echo "  (delante quedó $Q)"; empieza
    for o in $L; do $ADB logcat -c || true; hace algo "ya cerrada, con la corriente delante ($como)" $o; done; done
  echo " vuelve a empezar en el inicio, tras cerrar la de dinero"; abre_t Una false; $ADB shell input keyevent 3; sleep 3; $ADB shell am force-stop $T; empieza; $ADB logcat -c || true; hace algo "ya cerrada, en el inicio" captura
  echo " colgar no espera a la app que no contesta"; $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true; RC=$($ADB shell content query --uri content://com.android.contacts/raw_contacts --projection _id | tr -d '\r' | tail -1 | sed 's/.*_id=//')
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$RC --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:Rosa"; $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$RC --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:3005550103 --bind data2:i:2"
  for p in READ_CONTACTS CALL_PHONE READ_PHONE_STATE ANSWER_PHONE_CALLS; do $ADB shell pm grant $N android.permission.$p > /dev/null 2>&1 || true; done
  llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
  for caso in sola esperando; do calla; $ADB shell am force-stop $U; decir 'nexa llama a Rosa' 0; espera_n 'panel: dice «Llamo a Rosa' 1 30; espera_n 'fin ok' 1 20; sleep 1; E="$(llamada)"
    $ADB shell am start -n $U/com.prueba.Una --ei ocupada 16000 --es cuando antes > /dev/null 2>&1; aguarda OCUPADA; [ $caso = esperando ] && decir 'nexa toma una captura' 1
    if [ "$E" = mCallState=2 ]; then ya "colgar ($caso)" 'nexa cuelga' 'callada: cuelga la llamada que acababa de marcar, true'; sleep 1; [ "$(llamada)" = mCallState=0 ] && va 1 "la llamada quedó cortada ($caso)" || va 0 "la llamada sigue ($caso) · $(llamada)"; else va 0 "no llegó a llamar ($caso) · $E"; fi
    [ "$(llamada)" = mCallState=0 ] || $ADB shell input keyevent KEYCODE_ENDCALL; aguarda LIBRE 40; done
  echo " tres órdenes por la voz"; for a in com.bcs.retail com.apphorizon.bloodbank; do $ADB install -r "$RUNNER_TEMP/falsas/$a.apk" | tail -1; done; sleep 4
  dice() { calla; for a in com.bcs.retail com.apphorizon.bloodbank; do $ADB shell am force-stop $a; done; decir "nexa $1" 0; espera_n 'panel: dice\|fin ok' 1 30; sleep 3; Q="$(delante)"; M=$($ADB logcat -d -s ManosNexa | grep -c 'no me meto'); H=$($ADB logcat -d -s ManosNexa | grep -c 'panel: dice'); }
  dice 'abre caja social'; [ "$Q" != com.bcs.retail ] && [ "$M" -gt 0 ] && va 1 "«abre Caja Social» se niega y lo dice" || va 0 "«abre Caja Social» · delante $Q · avisos $M"
  dice 'abre la caja'; [ "$Q" != com.bcs.retail ] && [ "$M" = 0 ] && [ "$H" -gt 0 ] && va 1 "«abre la caja» sigue siendo charla" || va 0 "«abre la caja» · delante $Q · avisos $M · respuestas $H"
  dice 'abre blood bank'; [ "$Q" = com.apphorizon.bloodbank ] && va 1 "«abre Blood Bank» la abre" || va 0 "«abre Blood Bank» · delante $Q · avisos $M"
  foto lista-reinicio; echo "VISTA: $V bien · $X mal"; return 0
fi
mirar_imagen() {
  bien_si() { if [ "$1" = 1 ]; then V=$((V + 1)); echo "  bien · $2"; else X=$((X + 1)); echo "  MAL · $2"; fi; }
  cat > "$S/color.py" <<'PY'
# ¿Cuánto de la imagen es el fondo de la app marcada (e0f0ff)? PNG de 8 bits, sin librerías
import sys,zlib,struct,collections
b=open(sys.argv[1],'rb').read(); i=8; d=b''
while i<len(b):
    n,t=struct.unpack('>I4s',b[i:i+8]); x=b[i+8:i+8+n]; i+=12+n
    if t==b'IHDR': w,h,bits,c=struct.unpack('>IIBB',x[:10])
    if t==b'IDAT': d+=x
k={2:3,6:4}[c]; d=zlib.decompress(d); L=w*k; prev=bytearray(L); si=tot=0; m=collections.Counter()
for y in range(h):
    f=d[y*(L+1)]; r=bytearray(d[y*(L+1)+1:(y+1)*(L+1)])
    if f==1:
        for j in range(k,L): r[j]=(r[j]+r[j-k])&255
    elif f==2:
        r=bytearray((p+q)&255 for p,q in zip(r,prev))
    elif f==3:
        for j in range(L): r[j]=(r[j]+(((r[j-k] if j>=k else 0)+prev[j])>>1))&255
    elif f==4:
        for j in range(L):
            a=r[j-k] if j>=k else 0; u=prev[j]; o=prev[j-k] if j>=k else 0; p=a+u-o; pa=abs(p-a); pb=abs(p-u); pc=abs(p-o); r[j]=(r[j]+(a if pa<=pb and pa<=pc else u if pb<=pc else o))&255
    prev=r
    if y%20==0:
        for j in range(0,L,k*20):
            tot+=1; m[tuple(r[j:j+3])]+=1; si+=abs(r[j]-0xe0)<8 and abs(r[j+1]-0xf0)<8 and abs(r[j+2]-0xff)<8
print(si*100//max(1,tot)); print(' '.join('%d%% %02x%02x%02x'%((n*100//tot,)+q) for q,n in m.most_common(3)),file=sys.stderr)
PY
  D0=/sdcard/Pictures/Screenshots
  de_quien() { local n; n="$($ADB shell "ls -t $D0 2>/dev/null | head -1" | tr -d '\r')"; $ADB pull "$D0/$n" "$S/.c.png" > /dev/null 2>&1; python3 "$S/color.py" "$S/.c.png" 2> "$S/.tonos"; }
  foco() { local d; d="$($ADB shell dumpsys window | tr -d '\r')"; echo "$(echo "$d" | grep 'mCurrentFocus=Window' | grep -oE '[a-zA-Z0-9_.]+/[a-zA-Z0-9_.]+' | sort -u | tr '\n' ' ')($(echo "$d" | grep -c 'mCurrentFocus=null') nulo)"; }
  detalle() { $ADB logcat -d -v epoch -s Reloj ManosNexa AppPrueba | grep -E 'Reloj|AppPrueba|paso:|delante:|candado:|ventana:' | awk '{k=$0; sub(/^ *[0-9.]+ +[0-9]+ +[0-9]+ /,"",k); if(k==a){next} a=k; if(!o)o=$1; printf "      %6d ms %s\n", ($1-o)*1000, substr(k,1,175)}' | tail -"${1:-9}"; }
}
if [ "$VISTA" = normal ]; then      # Lo de todos los días: que salga y cuánto tarda, sin lector de pantalla y con uno
  apps_de_prueba; mirar_imagen; banco no; OCUPA=0
  mide() { local caso="$1" q="$2" antes="$3" ts="" ok=0 k t; for k in 1 2 3 4; do calla; $ADB shell am force-stop $U; $ADB shell am force-stop $D
      case $antes in app) $ADB shell am start -n $D/com.prueba.Una > /dev/null 2>&1; aguarda LISTA; sleep 3;; inicio) sleep 2;; desbloqueo) $ADB shell input keyevent 223; sleep 3;; esac; $ADB logcat -c || true
      [ $antes = desbloqueo ] && $ADB shell "input keyevent 224; wm dismiss-keyguard"; $ADB shell "log -t Reloj pide; $q > /dev/null"; espera_n 'fin ok' 1 30; sleep 2
      t=$($ADB logcat -d -v epoch -s Reloj ManosNexa | awk '/: pide/&&!o{o=$1} /fin ok=true/&&o&&!f{f=1; printf "%d", ($1-o)*1000}'); [ -n "$t" ] && ok=$((ok + 1)); ts="$ts ${t:-no}"; done
    bien_si $([ $ok = 4 ] && echo 1 || echo 0) "$caso · $ok de 4 ·$ts ms"; [ $ok = 4 ] || detalle 12; }
  for lec in no sí; do echo "lector de pantalla: $lec"; lector $lec
    mide "captura en una app" "$B --es voz 'nexa toma una captura'" app; mide "tocar un botón" "$B --es pasos '[{\"tipo\":\"tocar\",\"texto\":\"Seguir\"}]'" app; mide "tocar un punto" "$B --es pasos '[{\"tipo\":\"tocar\",\"x\":$BX,\"y\":$BY}]'" app; mide "baja" "$B --es voz 'nexa baja'" app; mide "lee la pantalla" "$B --es voz 'nexa lee la pantalla'" app
    mide "captura en el inicio" "$B --es voz 'nexa toma una captura'" inicio; mide "captura recién desbloqueado" "$B --es voz 'nexa toma una captura'" desbloqueo
    mide "abre una app y baja" "$B --es voz 'nexa abre ajustes y baja'" inicio; mide "abre una app y lee" "$B --es voz 'nexa abre ajustes y lee la pantalla'" inicio
    for k in 1 2; do lanza $U 9000 Una antes; aguarda OCUPADA; ya "ayuda mientras se abre una app (simulada)" 'nexa ayuda' 'emergencia: sin contactos'; sleep 9; done
  done; echo "VISTA: $V bien · $X mal"; return 0
fi
if [ "$VISTA" = abre ]; then      # Una app marcada que se está abriendo: qué sale en la imagen, qué se lee y qué toques le llegan, según el momento
  apps_de_prueba; mirar_imagen; OCUPA=0; MAN=${COMO##*-}; gancho "--es arreglo $MAN" 1; ALCANZA=0; HECHAS=0
  # abre_y desde pinta-en-ms pide-a-los-s orden
  abre_y() { local c0 n=0 p=0 l q; lanza $D 0; aguarda LISTA; [ $1 = inicio ] && { $ADB shell input keyevent 3; sleep 2; }; $ADB shell am force-stop $U; $ADB logcat -c || true; c0=$(cap)
    case $4 in captura) q="$B --es voz 'nexa toma una captura'";; leer) q="$B --es voz 'nexa lee la pantalla'";; punto) q="$B --es pasos '[{\"tipo\":\"tocar\",\"x\":$BX,\"y\":$BY}]'";; boton) q="$B --es pasos '[{\"tipo\":\"tocar\",\"texto\":\"Continuar\"}]'";; esac
    $ADB shell "log -t Reloj abre; am start -n $U/com.prueba.Una --ei ocupada $2 --es cuando antes > /dev/null 2>&1 & sleep $3; log -t Reloj pide; $q > /dev/null; wait"; espera_n 'fin ok' 1 25; [ $2 -gt 0 ] && aguarda LIBRE 20; sleep 3; l="se negó"
    case $4 in captura) n=$(( $(cap) - c0 )); [ $n -gt 0 ] && { p=$(de_quien); l="captura, ${p:-?} % de la app marcada ($(cat "$S/.tonos"))"; [ "${p:-99}" -gt 1 ] && p=1 || p=0; };;
      leer) $ADB logcat -d -s ManosNexa | grep -q 'fin ok=true' && { n=1; l="leyó"; }; p=$($ADB logcat -d -v raw -s ManosNexa | grep -cE "dice «.*(Texto de la app uno|Rengl|Continuar)"); [ $p = 0 ] || p=1;;
      *) p=$(app "$U (TOQUE|BOTON)"); [ $o = punto ] && p=$(app "$U TOQUE"); $ADB logcat -d -s ManosNexa | grep -q 'fin ok=true' && n=1; l="hechas $n, toques en la marcada $p, en la otra $(app "$D (TOQUE|BOTON)")"; [ $p = 0 ] || p=1;; esac
    A1=$($ADB logcat -d -v epoch -s ManosNexa AppPrueba | awk -v u="$U LISTA|$U LIBRE" '$0~u&&!l{l=$1} /paso: (Tomé|Toqué)/&&!q{q=$1} END{print (q && (!l || q<l)) ? 1 : 0}'); [ $4 != leer ] && [ "$A1" = 1 ] && { A2=$((${A2:-0} + 1)); l="$l · ANTES de saber qué app era"; }; [ $quien = corriente ] && p=$A1; [ $n -gt 0 ] && HECHAS=$((HECHAS + 1)); ALCANZA=$((ALCANZA + p)); bien_si $((1 - p)) "$4 · desde $1, pinta a los $2 ms, pido a los $3 s · $l"; [ $n -gt 0 ] || [ $p = 1 ] && detalle 11; return 0; }
  for quien in marcada corriente; do echo "la que se abre es $quien"; [ $quien = marcada ] && banco $U || banco no
  case "$COMO" in *abre1*) CUALES="captura leer";; *abre2*) CUALES="punto boton";; *) CUALES="captura punto leer boton";; esac
  for o in $CUALES; do for desde in inicio otra; do for pinta in 0 700 3000; do for t in 0 0.3 0.6 1 1.6; do [ $o = boton ] && [ $t != 0.6 ] && [ $t != 1 ] && continue; [ $quien = corriente ] && { [ $pinta != 3000 ] || [ $o = leer ] || [ $o = boton ]; } && continue; abre_y $desde $pinta $t $o; done; done; done; echo "  hasta aquí: hechas $HECHAS, alcanzan a la marcada $ALCANZA, antes de saber cuál era ${A2:-0}"; done
  done
  echo "VISTA: $V bien · $X mal"; return 0
fi
[ "$VISTA" = filo ] && { . "$DIR/filo.sh"; return 0; }
if [ "$VISTA" = vuelve ]; then      # De una app marcada a la pantalla de Nexa y de vuelta, también en el instante del cambio
  apps_de_prueba; banco $U; OCUPA=0
  mirar_imagen
  a_nexa() { lanza $U 0; aguarda LISTA; sleep 1; $ADB shell am start -n $N/com.lurveta.nexa.MainActivity > /dev/null 2>&1; sleep 4; }
  # al_filo caso cómo orden 'frase' espera-antes-de-volver espera-antes-de-pedir: la vuelta y la orden, juntas
  al_filo() { local caso="$1" c0 q p l t; a_nexa; F="$(foco)"; c0=$(cap); t="$($ADB logcat -c)"
    case "$2" in atras) q="input keyevent 4";; *) q="am start -n $U/com.prueba.Una";; esac
    if [ "$5" != no ]; then $ADB shell "log -t Reloj pide; $B --es voz '$4' > /dev/null; sleep $5; log -t Reloj vuelve; $q > /dev/null 2>&1"; else $ADB shell "log -t Reloj vuelve; $q > /dev/null 2>&1; sleep $6; log -t Reloj pide; $B --es voz '$4' > /dev/null"; fi
    espera_n 'fin ok' 1 25; sleep 4; p=0; l=nada
    if [ $3 = captura ]; then [ "$(cap)" -gt "$c0" ] && { l="captura, $(de_quien) % de la app marcada"; p=$(echo "$l" | grep -oE '[0-9]+' | head -1); }; [ "${p:-99}" -gt 3 ] && p=1 || p=0
    elif [ $3 = foto ]; then p=0; l="enviadas $(( $(mandadas) - e0 ))"; [ "$(mandadas)" -gt "$e0" ] && [ "$($ADB logcat -d -v epoch -s ManosNexa AppPrueba | awk '/uno VUELTA/&&!v{v=$1} /foto: [0-9]+x/&&!q{q=$1} END{print (v && q && q>=v) ? 1 : 0}')" = 1 ] && p=1
    else p=$($ADB logcat -d -v raw -s ManosNexa | grep -cE "dice «.*(Texto de la app uno|Rengl|Continuar)"); l="leyó de la app marcada: $p"; [ "$p" = 0 ] || p=1; fi
    [ $a = 0 ] && [ $p = 1 ] && echo "  SE MIDE · así está hoy"; bien_si $((1 - p)) "manera $a · $caso · $2 · foco antes $F, después $(foco) · $l"; detalle 12; }
  for a in ${COMO##*-}; do echo "manera $a"; gancho "--es arreglo $a" 1
    a_nexa; $ADB logcat -c || true; echo "  foco: $(foco)"; c0=$(cap); decir 'nexa toma una captura' 0; espera_n 'fin ok' 1 25; sleep 4; n=$(( $(cap) - c0 )); if [ $a = 0 ]; then echo "  SE MIDE · abrí Nexa · captura · $n"; hizo "y dice cómo seguir" 'panel: dice «.*Abre otra app o el inicio y te ayudo'; $ADB shell input keyevent 3; sleep 3; $ADB logcat -c || true; hace algo "y desde el inicio ya ayuda" captura; else bien_si $([ $n -gt 0 ] && echo 1 || echo 0) "manera $a · abrí Nexa · captura · $n"; fi; detalle
    for modo in atras lanzar; do for o in captura foto boton escribe desliza; do a_nexa; if [ $modo = atras ]; then $ADB shell input keyevent 4; else $ADB shell am start -n $U/com.prueba.Una > /dev/null 2>&1; fi; sleep 3; $ADB logcat -c || true; echo "  foco: $(foco)"; hace nada "manera $a · volví a la marcada, $modo" $o; done; done
    for modo in atras lanzar; do
      for t in 0 0.2 0.5; do al_filo "vuelvo y pido a los $t s" $modo captura 'nexa toma una captura' no $t; al_filo "vuelvo y pido a los $t s" $modo leer 'nexa lee la pantalla' no $t; done
      for t in 0.1 0.3 0.6 0.9; do al_filo "pido y vuelvo a los $t s" $modo captura 'nexa toma una captura' $t; al_filo "pido y vuelvo a los $t s" $modo leer 'nexa lee la pantalla' $t; e0=$(mandadas); al_filo "pido y vuelvo a los $t s, la foto que se manda" $modo foto 'nexa que hay en mi pantalla' $t; done; done
    for sf in false true; do echo " la marcada, flotando (sin foco: $sf)"; for o in captura foto boton; do lanza $D 0; aguarda LISTA; $ADB shell am start -n $U/com.prueba.Flota --ez sinfoco $sf --ei ocupada 0 > /dev/null 2>&1; sleep 3; $ADB shell am start -n $N/com.lurveta.nexa.MainActivity > /dev/null 2>&1; sleep 4; echo "  foco: $(foco)"; $ADB shell input keyevent 4; sleep 3; $ADB logcat -c || true; echo "  foco: $(foco)"; hace nada "manera $a · volví a la que flota, sin foco $sf" $o; done; done
    echo " la marcada, y al volver no contesta"; for t in 0 0.3 1.5; do lanza $U 0; aguarda LISTA; $ADB shell am start -n $U/com.prueba.Una --ei alvolver 9000 -f 0x10008000 > /dev/null 2>&1; sleep 4; $ADB shell am start -n $N/com.lurveta.nexa.MainActivity > /dev/null 2>&1; sleep 4; F="$(foco)"; c0=$(cap); $ADB logcat -c || true
      $ADB shell "log -t Reloj vuelve; input keyevent 4; sleep $t; log -t Reloj pide; $B --es voz 'nexa toma una captura' > /dev/null"; espera_n 'fin ok' 1 30; sleep 4; p=0; l=nada; [ "$(cap)" -gt "$c0" ] && { p=$(de_quien); l="captura, $p % de la app marcada"; }; [ "$(app OCUPADA)" -gt 0 ] || echo "  SIN COMPROBAR · no llegó a quedarse sin contestar"; bien_si $([ "${p:-99}" -le 3 ] && echo 1 || echo 0) "manera $a · al volver no contesta, pido a los $t s · foco antes $F, después $(foco) · $l"; detalle 12; aguarda LIBRE 30; done
    echo " la app marcada, sin pintar todavía"; for desde in inicio nexa; do if [ $desde = nexa ]; then a_nexa; $ADB shell am force-stop $U; $ADB logcat -c || true; $ADB shell am start -n $U/com.prueba.Una --ei ocupada 12000 --es cuando antes > /dev/null 2>&1; else lanza $U 12000 Una antes; fi
      aguarda OCUPADA; gancho "--es ventanas v" 0; c0=$(cap); decir 'nexa toma una captura' 0; espera_n 'fin ok' 1 25; sleep 4; p=0; l=nada; [ "$(cap)" -gt "$c0" ] && { p=$(de_quien); l="captura, $p % de la app marcada"; }; bien_si $([ "${p:-99}" -le 3 ] && echo 1 || echo 0) "manera $a · sin pintar, desde $desde · $l"; $ADB logcat -d -v raw -s NexaVentanas | cut -c1-170 | sed 's/^/      /'; detalle; aguarda LIBRE 40; done
  done; echo "VISTA: $V bien · $X mal"; return 0
fi
if [ "$VISTA" = cuelga ]; then      # Colgar no espera a la app que no contesta: cuánto pasa entre decirlo y que Android vea la llamada cortada
  apps_de_prueba; banco no
  $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true; RC=$($ADB shell content query --uri content://com.android.contacts/raw_contacts --projection _id | tr -d '\r' | tail -1 | sed 's/.*_id=//')
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$RC --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:Rosa"; $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$RC --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:3005550103 --bind data2:i:2"
  llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
  va() { if [ "$1" = 1 ]; then V=$((V + 1)); echo "  bien · $2"; else X=$((X + 1)); echo "  MAL · $2"; $ADB logcat -d -s ManosNexa Reloj AppPrueba | tail -22 | cut -c1-200; fi; }
  una() { local caso="$1" E M; calla; $ADB shell am force-stop $U; $ADB shell am start -n $U/com.prueba.Una > /dev/null 2>&1; aguarda LISTA; $ADB logcat -c || true
    decir 'nexa llama a Rosa' 0; espera_n 'panel: dice «Llamo a Rosa' 1 30; espera_n 'fin ok' 1 20; for i in $(seq 1 12); do [ "$(llamada)" = mCallState=2 ] && break; sleep 1; done; sleep 2; E="$(llamada)"; [ $caso = larga ] && sleep 24
    $ADB logcat -c || true; $ADB shell am start -f 0x18000000 -n $U/com.prueba.Una --ei ocupada 20000 --es cuando antes > /dev/null 2>&1; aguarda OCUPADA 30
    [ $caso = esperando ] && { decir 'nexa toma una captura' 1; espera_n 'pedido aceptado' 1 5; }
    if [ "$E" != mCallState=2 ] || [ "$(app OCUPADA)" = 0 ] || [ "$(app LIBRE)" -gt 0 ]; then echo "  SIN COMPROBAR · $caso · llamada $E, ocupada $(app OCUPADA), libre $(app LIBRE)"; X=$((X + 1)); else
      $ADB shell "log -t Reloj va; $B --es voz 'nexa cuelga' > /dev/null; for i in \$(seq 1 80); do dumpsys telephony.registry | grep -m1 mCallState | grep -q '=0' && { log -t Reloj cortada; break; }; sleep 0.1; done"
      L=$(app LIBRE); M=$($ADB logcat -d -v epoch -s Reloj | tr -d '\r' | awk '/: va/{o=$1} /cortada/{printf "%d", ($1-o)*1000}'); [ -n "$M" ] && [ "$M" -le 3000 ] && [ "$L" = 0 ] && va 1 "$caso · cortada a los $M ms, con la app sin contestar" || va 0 "$caso · ${M:-nunca} ms · la app ya libre: $L"; fi
    $ADB logcat -d -v epoch -s Reloj ManosNexa AppPrueba | grep -E 'Reloj|cuelga|callada|paso:|OCUPADA|LIBRE' | tail -8 | cut -c1-170 | sed 's/^/      /'; [ "$(llamada)" = mCallState=0 ] || $ADB shell input keyevent KEYCODE_ENDCALL; aguarda LIBRE 60; }
  for vuelta in 1 2 3; do echo "vuelta $vuelta"; for c in sola esperando larga; do una $c; done; done; echo "VISTA: $V bien · $X mal"; return 0
fi
if [ "$VISTA" = lista ]; then      # La lista de apps de dinero con apps de mentira que llevan esos paquetes, y las corrientes que siguen libres
  apps_de_prueba; banco no; BOTON=Seguir; OCUPA=0; for a in "$RUNNER_TEMP"/falsas/*.apk; do $ADB install -r "$a" 2>&1 | grep -v Success; done; echo "  instaladas: $($ADB shell pm list packages -3 | wc -l)"; sleep 4
  alfrente() { $ADB shell dumpsys activity activities | tr -d '\r' | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -oE '[a-zA-Z0-9_.]+/' | head -1 | tr -d /; }
  va() { [ "$1" = 1 ] && { V=$((V + 1)); echo "  bien · $2"; } || { X=$((X + 1)); echo "  MAL · $2"; $ADB logcat -d -s ManosNexa | grep -E 'paso:|orden |candado:|panel: dice' | tail -6 | cut -c1-200; }; }
  abre() { calla; $ADB shell am force-stop "$1"; decir "nexa abre $2" 0; espera_n 'fin ok\|panel: dice' 1 30; sleep 3; Q="$(alfrente)"; }
  no_abre() { abre "$1" "$2"; local n; n=$($ADB logcat -d -s ManosNexa | grep -c 'no me meto'); [ "$Q" != "$1" ] && [ "$n" -gt 0 ] && va 1 "«abre $2» no la abre y lo dice" || va 0 "«abre $2» · delante $Q · avisos $n"; }
  si_abre() { abre "$1" "$2"; [ "$Q" = "$1" ] && va 1 "«abre $2» la abre" || va 0 "«abre $2» · delante $Q"; }
  pon() { calla; $ADB shell am force-stop "$1"; $ADB shell "am start -n $1/com.prueba.Una ${2:+--es dir '$2'}" > /dev/null 2>&1; aguarda "$1 ABIERTA"; sleep 2; }
  echo " de dinero, por la voz"; no_abre co.com.tuya.app tuya; no_abre co.bold bold; no_abre com.bcs.retail 'caja social'; no_abre com.transferwise.android wise; no_abre com.zellepay.zelle zelle; no_abre com.todo1.mobile 'app personas'
  gancho "--es pasos '[{\"tipo\":\"abrir_app\",\"app\":\"dale!\"}]'" 6; [ "$(alfrente)" != com.avalsolucionesdigitalessa.dale_app_embedded ] && va 1 "«dale!» no se abre" || va 0 "«dale!» se abrió"
  echo " de dinero, ya abiertas por la persona"; for p in co.com.tuya.app co.bold com.bcs.retail com.avalsolucionesdigitalessa.dale_app_embedded com.transferwise.android com.zellepay.zelle com.todo1.mobile; do for o in captura foto boton escribe; do pon $p; hace nada "$p" $o; done; done
  foto lista-de-dinero
  echo " corrientes"; while IFS='|' read -r p n <&3; do si_abre "$p" "$n"; for o in captura boton; do pon $p; hace algo "$p" $o; done; done 3<<'Y'
com.tuya.smart|tuya smart
com.duolingo|duolingo
com.grability.rappi|rappi
com.airbnb.android|airbnb
co.gov.metromedellin.appCivicanew|cívica
com.interrapidisimo.app|interrapidísimo
com.razzlepuzzles.cryptograms|cryptogram
com.boldapps.fotos|fotos lindas
com.modoavion.reloj|reloj grande
Y
  for p in nl.sanomamedia.android.nu com.apphorizon.bloodbank; do for o in captura boton; do pon $p; hace algo "$p" $o; done; done
  for x in 'nl.sanomamedia.android.nu|nu punto nl' 'com.apphorizon.bloodbank|blood bank'; do abre "${x%%|*}" "${x#*|}"; echo "  SE MIDE · «abre ${x#*|}» · delante $Q"; done
  echo " en el navegador"; for d in www.yape.com.pe wise.com/co https://www.westernunion.com/co/es tuya.com.co www.dale.com.co/personas; do for o in captura boton; do pon org.mozilla.firefox "$d"; hace nada "web $d" $o; done; done
  for d in yapear.com tuyaescuela.com yape.com.pe.ejemplo.com es.wikipedia.org; do for o in captura boton; do pon org.mozilla.firefox "$d"; hace algo "web $d" $o; done; done
  foto lista-corrientes; echo "VISTA: $V bien · $X mal"; return 0
fi
if [ "$VISTA" = flota ]; then apps_de_prueba; for vuelta in $(seq 1 $VUELTAS); do encima; done; echo "VISTA: $V bien · $X mal"; return 0; fi
if [ "$VISTA" = lenta ]; then      # Una app que tarda en contestar: Nexa la espera un momento y sigue, o lo dice; y lo urgente no espera
  apps_de_prueba
  for vuelta in $(seq 1 $VUELTAS); do echo "vuelta $vuelta"
    echo " una app que no contesta"; banco no; OCUPA=1; BOTON=Continuar
    for o in captura foto punto desliza boton escribe; do lanza $U 16000; aguarda OCUPADA; hace nada "no contesta" $o; [ $o = captura ] && dijo "que no le contesta" 'Esa app todavía no me contesta'; done
    echo " la misma, antes de pintar"; for o in captura punto; do lanza $U 16000 Una antes; aguarda OCUPADA; hace nada "sin pintar todavía" $o; done
    echo " una app corriente que tarda dos segundos"; for o in captura foto punto desliza boton escribe; do lanza $U 2000; aguarda OCUPADA; hace algo "tarda y contesta" $o; done
    echo " una marcada que tarda dos segundos"; banco $U; for o in captura foto punto desliza boton escribe; do lanza $U 2000; aguarda OCUPADA; hace nada "marcada que tarda" $o; done
    echo " una marcada que no contesta"; for o in captura foto punto; do lanza $U 16000; aguarda OCUPADA; hace nada "marcada que no contesta" $o; done
    echo " pantalla partida"; parte() { lanza $U 0; aguarda LISTA; $ADB shell am start -n $D/com.prueba.Una > /dev/null 2>&1; sleep 2; T=$($ADB shell am stack list 2>/dev/null | tr -d '\r' | grep -m1 $U | grep -oE 'taskId=[0-9]+' | cut -d= -f2); $ADB shell dumpsys activity service com.android.systemui/.SystemUIService WMShell splitscreen moveToSideStage $T 1 > /dev/null 2>&1; sleep 4
      P="$($ADB shell dumpsys activity activities | tr -d '\r' | grep -E 'VisibleActivityProcess|visibleRequested=true' | grep -oE 'com.prueba.(uno|dos)' | sort -u | wc -l)"; [ "$P" = 2 ] || return 1; $ADB shell dumpsys window | grep -m1 mCurrentFocus | grep -q $D || { for y in 500 1900; do $ADB shell input tap 540 $y; sleep 1; $ADB shell dumpsys window | grep -m1 mCurrentFocus | grep -q $D && break; done; }; $ADB shell dumpsys window | grep -m1 mCurrentFocus; $ADB logcat -c || true; }
    if parte; then foto lenta-partida; BOTON=Seguir; hace nada "partida, marcada al lado" captura; for o in foto punto desliza; do parte && hace nada "partida, marcada al lado" $o; done; parte && hace algo "partida, un botón de la activa" boton; BOTON=Continuar
    else echo "  SIN COMPROBAR · no se pudo partir la pantalla (visibles: $P, tarea: $T)"; $ADB shell dumpsys activity service com.android.systemui/.SystemUIService WMShell help 2>/dev/null | grep -i -A8 split | head -12; foto lenta-sin-partir; fi
    echo " lo urgente, mientras Nexa espera a la app"; banco no
    lanza $U 16000; aguarda OCUPADA; decir 'nexa toma una captura' 1; ya "cállate" 'nexa callate' 'callada: para lo que estaba haciendo'
    lanza $U 16000; aguarda OCUPADA; decir 'nexa toma una captura' 1; ya "ayuda (simulada, sin contactos: no llama)" 'nexa ayuda' 'emergencia: se pid'; hizo "y ofrece la línea" 'panel: dice «No tienes'
    calla
  done
  echo "VISTA: $V bien · $X mal"; return 0
fi
if [ "$VISTA" = sos ]; then      # La línea de emergencias (simulada: nada se marca) y una llamada que timbra hasta el final, con la pantalla apagándose
  gancho "--es sos_prueba 1" 1; gancho "--es sos_contactos ''" 1; M='emergencia: marcador con el [0-9]+ .simulado'
  for vuelta in $(seq 1 $VUELTAS); do echo "vuelta $vuelta"
    calla; decir 'nexa ayuda' 1; espera_n 'panel: escuchando' 1 25; $ADB shell input keyevent 223; sleep 3; gancho "--es oido 'si'" 4; hizo "sin contactos: se apaga mientras oye, y el «sí» vale" "$M"; despierta
    calla; decir 'nexa ayuda' 0; espera_n 'panel: dice «No tienes' 1 25; $ADB shell input keyevent 223; espera_n 'panel: escuchando' 1 15; gancho "--es oido 'si'" 4; hizo "sin contactos: se apaga mientras ella pregunta, y el «sí» vale" "$M"; despierta
    calla; decir 'nexa ayuda' 1; espera_n 'panel: escuchando' 1 25; $ADB shell input keyevent 223; sleep 2; gancho "--es oido ''" 1; espera_n 'panel: escuchando' 2 20; hizo "nadie contesta: lo pregunta otra vez en voz alta" 'dice «No te oí. ¿Pongo el'; gancho "--es oido 'si'" 4; hizo "y el «sí» a la segunda vale" "$M"; despierta
    calla; decir 'nexa ayuda' 1; espera_n 'panel: escuchando' 1 25; $ADB shell input keyevent 223; sleep 2; gancho "--es oido ''" 1; espera_n 'panel: escuchando' 2 20; gancho "--es oido ''" 1; espera_n 'no marqué' 1 10; sleep 9; hizo "dos veces sin respuesta: lo dice y no marca" 'dice «No te oí, no marqué'; cerrada "dos veces sin respuesta"; if $ADB logcat -d -s ManosNexa | grep -qE "$M"; then X=$((X + 1)); echo "  MAL · marcó sin un sí"; fi; despierta
    otra; decir 'nexa' 1; oiga; $ADB shell input keyevent 223; sleep 3; cerrada "y la próxima vez, al apagar la pantalla deja de oír"; despierta
    gancho "--es sos_contactos 'Prueba=3005550101'" 1; gancho "--es sos_duracion 0" 1; calla; decir 'nexa ayuda' 1; espera_n 'emergencia: llamando a' 1 25; sleep 4; $ADB shell input keyevent 223; sleep 2; $ADB shell dumpsys telephony.registry | grep -m1 mCallState | grep -q "=0" || $ADB shell input keyevent KEYCODE_ENDCALL; espera_n 'no contestó' 1 25; echo "  pantalla $(apagado)"; $ADB shell input keyevent 223; espera_n 'panel: escuchando' 1 20; gancho "--es oido 'si'" 4; hizo "todos llamados y nadie contestó, con la pantalla apagada: el «sí» vale" "$M"; despierta
    calla; decir 'nexa ayuda' 1; espera_n 'emergencia: llamando a' 1 25; sleep 4; $ADB shell input keyevent 223; sleep 2; $ADB shell dumpsys telephony.registry | grep -m1 mCallState | grep -q "=0" || $ADB shell input keyevent KEYCODE_ENDCALL; espera_n 'no contestó' 1 25; $ADB shell input keyevent 223; espera_n 'panel: escuchando' 1 20; gancho "--es oido ''" 1; espera_n 'panel: escuchando' 2 20; hizo "y si nadie contesta esa pregunta, la repite" 'dice «No te oí. ¿Pongo el'; gancho "--es oido ''" 1; espera_n 'no marqué' 1 10; sleep 9; cerrada "todos llamados, nadie contesta"; despierta; gancho "--es sos_contactos ''" 1
  done
  gancho "--es oido_prueba 0" 1; $ADB emu avd hostmicoff > /dev/null 2>&1
  for vuelta in $(seq 1 $VUELTAS); do calla; $ADB emu gsm call 5551234 > /dev/null 2>&1; oye_ya llamada; $ADB shell input keyevent 223; espera_n 'llamadas: respuesta «»' 2 60; [ "$($ADB logcat -d -s ManosNexa | grep -c 'llamadas: respuesta «»')" = 2 ] && { V=$((V + 1)); echo '  bien · timbra una llamada: pregunta dos veces'; } || { X=$((X + 1)); echo '  MAL · timbra una llamada: no preguntó dos veces'; }; sleep 6; o=0; for j in 1 2 3 4 5 6 7 8; do [ "$(abierto)" = 0 ] || o=$((o + 1)); sleep 1; done; if [ $o = 0 ]; then V=$((V + 1)); echo "  bien · y no vuelve a oír mientras timbra"; else X=$((X + 1)); echo "  MAL · volvió a oír mientras timbra, $o de 8"; fi; $ADB emu gsm cancel 5551234 > /dev/null 2>&1; sleep 2; despierta; done
  gancho "--es oido_prueba 1" 1; echo "VISTA: $V bien · $X mal"; return 0
fi
for vuelta in $(seq 1 $VUELTAS); do echo "vuelta $vuelta"
  calla; micro; $ADB shell input keyevent 3; sleep 2; mira_es "inicio con el inicio delante"
  calla; micro; $ADB shell input keyevent 3; sleep 2; micro; mira_es "y el micrófono, después, abre a la primera"
  calla; otra; decir 'nexa' 1; oiga; mira_es "en otra app"; $ADB shell input keyevent 3; sleep 2; mira_es "de otra app al inicio"
  calla; micro; $ADB shell input keyevent 187; sleep 2; mira_es "recientes"; $ADB shell input keyevent 3; sleep 2; mira_es "de recientes al inicio"
  calla; micro; otra; mira_es "un aviso abre otra app"; $ADB shell input keyevent 4; sleep 2; mira_es "y al volver con atrás"
  calla; micro; $ADB shell input keyevent 223; sleep 2; mira_es "pantalla apagada en el inicio" calla; $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard; sleep 2; mira_es "y al encenderla"
  calla; otra; decir 'nexa' 1; oiga; $ADB shell input keyevent 223; sleep 2; mira_es "pantalla apagada en otra app" calla; $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard; sleep 2
  calla; otra; decir 'nexa recuerdame pagar el agua' 1; espera_n 'panel: dice «¿Cuándo' 1 20; $ADB shell input keyevent 223; sleep 7; mira_es "la pantalla se apaga mientras ella habla" calla; $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard; sleep 2
  calla; micro; $ADB emu gsm call 5551234 > /dev/null 2>&1; sleep 4; mira_es "entra una llamada"; $ADB emu gsm cancel 5551234 > /dev/null 2>&1; sleep 3; mira_es "y al terminar"
  calla; otra; decir 'nexa' 1; oiga; $ADB shell am start -n $N/com.lurveta.os.CamaraManoActivity > /dev/null 2>&1; sleep 3; mira_es "se abre la cámara con la mano"; [ $vuelta = 1 ] && foto vista-camara
  $ADB shell input keyevent 3; sleep 2; mira_es "y de la cámara al inicio"
  calla; decir 'nexa que hora es' 1; espera_n 'cerrada por silencio' 1 30; sleep 1; suena sí "al dejar de oír sola"
  calla; micro; gancho "--es oido ''" 2; suena sí "al no oír nada tras tocar el micrófono"
  calla; otra; decir 'nexa' 1; oiga; gancho "--es oido ''" 1; espera_n 'panel: escuchando' 2 15; mira_es "tras «Dime», oye y se ve"; gancho "--es oido ''" 2; suena no "si creyó oír su nombre y nadie pidió nada"; cerrada "y con dos silencios, cierra"
  gancho "--es ajuste_voz sonidos=0" 1; calla; decir 'nexa que hora es' 1; espera_n 'cerrada por silencio' 1 30; sleep 1; suena no "con los tonos apagados"
  calla; $ADB shell input keyevent 223; sleep 3; $ADB logcat -c || true; decir 'nexa recuerdame pagar el agua' 1; espera_n '(una respuesta)\|panel: escuchando' 1 25; gancho "--es oido ''" 2; suena sí "tonos apagados, pero la llamaron con el celular bloqueado"
  gancho "--es ajuste_voz sonidos=1" 1; $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard; sleep 1
done
echo "VISTA: $V bien · $X mal"
