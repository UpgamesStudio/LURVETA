# Tramo 90: no va en la prueba de siempre. Su pregunta del 25 de diciembre: cómo le va a Nexa con Lurveta OS de inicio.
# Las mismas 20 órdenes de todos los días, primero con el inicio normal y luego con Lurveta OS: aciertos, segundos y memoria.
preparar
N=com.lurveta.nexa; P='orden |paso:|fin ok|panel: dice'
SIEMPRE="$($ADB shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME | tail -1 | tr -d '\r')"
al_frente() { $ADB shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -oE '[A-Za-z0-9_.]+/[A-Za-z0-9_.$]+' | head -1; }
ajuste() { $ADB shell settings get "$1" "$2" | tr -d '\r'; }
llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | grep -q '=2\|=1' && echo sí || echo no; }
reg() { $ADB logcat -d -s ManosNexa | sed -n "/orden $1\$/,\$p" | grep -qE "$2" && echo sí || echo no; }
$ADB shell pm grant $N android.permission.CALL_PHONE || true; $ADB shell appops set $N WRITE_SETTINGS allow || true
$ADB shell cmd notification allow_listener $N/$N.MensajesNexa || true
$ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
$ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:1 --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:Mamita" || true
$ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:1 --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:3005550101 --bind data2:i:2" || true
lista() { local i m; for i in $(seq 1 30); do m="lista$RANDOM"; gancho "--es que_se_ve $m" 1; [ "$($ADB logcat -d -s NexaVe | grep -c "fin $m")" -gt 0 ] && break; done; gancho "--es oido_prueba 1" 1; gancho "--es wa_prueba 1" 1; }
memoria() { echo "$M memoria de Nexa: $($ADB shell dumpsys meminfo $N 2>/dev/null | grep -m1 -E 'TOTAL PSS|TOTAL:' | tr -s ' ')"
  echo "$M memoria del inicio: $($ADB shell dumpsys meminfo "$1" 2>/dev/null | grep -m1 -E 'TOTAL PSS|TOTAL:' | tr -s ' ')"; echo "$M memoria libre: $($ADB shell grep MemAvailable /proc/meminfo | tr -s ' ' | tr -d '\r')"; }

# pide N 'frase' 'qué línea dice que terminó' [segundos]: sale del inicio, la dice y apunta cuánto tardó en contestar o en hacer algo
pide() { local t; $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
  timeout 20 $ADB shell "log -t ManosNexa -p i 'orden $1'; $B --es voz 'nexa $2'" > /dev/null 2>&1 || true
  espera_n "$3" 1 "${4:-25}" > /dev/null; sleep 2
  t="$($ADB logcat -d -v epoch -s ManosNexa | awk '/ orden /{a=$1} a && /panel: dice|paso:/{printf "%.1f", $1-a; exit}')"
  echo "$M orden $1 «$2»: responde en ${t:-nada} s"; }
da() { echo "$M resultado $1: $2"; gancho "--es oido 'gracias'" 2; }

tanda() { local x
  $ADB shell settings put system screen_brightness_mode 0; $ADB shell settings put system screen_brightness 40; $ADB shell cmd media_session volume --stream 3 --set 5 > /dev/null 2>&1
  pide 1 'que hora es' 'panel: dice'; da 1 "$(reg 1 'dice «Son las|dice «Es la')"
  pide 2 'prende la linterna' 'paso:'; da 2 "$(reg 2 'paso:.*[Ll]interna')"
  pide 3 'apaga la linterna' 'paso:'; da 3 "$(reg 3 'paso:.*[Ll]interna')"
  pide 4 'subele el brillo que no veo' 'fin ok'; x="$(ajuste system screen_brightness)"; da 4 "$([ "${x:-0}" -gt 40 ] && echo sí || echo no)"
  pide 5 'bajale al volumen' 'fin ok'; da 5 "$(reg 5 'paso:.*[Vv]olumen|dice «.*[Vv]olumen')"
  pide 6 'abre los ajustes' 'fin ok'; x="$(al_frente)"; da 6 "$(case "$x" in com.android.settings/*) echo sí;; *) echo "no, $x";; esac)"
  pide 7 'vuelve al inicio' 'fin ok'; x="$(al_frente)"; da 7 "$([ "${x%%/*}" = "$CASA" ] && echo sí || echo "no, $x")"
  pide 8 'llama a mamita' 'paso:'; sleep 4; x="$(llamada)"; $ADB shell input keyevent 6; sleep 3; da 8 "$x"
  gancho "--es otra_aviso 'id=81;app=Mensajes;paquete=com.google.android.apps.messaging;titulo=Rosa;texto=Vienes hoy? Hice sancocho'" 2; gancho "--es oido 'gracias'" 2
  pide 9 'leeme los mensajes' 'panel: dice'; da 9 "$(reg 9 'sancocho')"
  pide 10 'recuerdame a las 11 y 50 de la noche llamar al taller' 'fin ok'; da 10 "$(reg 10 '[Ll]lamar al taller')"
  pide 11 'que tengo pendiente hoy' 'panel: dice'; da 11 "$(reg 11 '[Ll]lamar al taller|taller')"
  pide 12 'pon una alarma a las 7' 'fin ok'; da 12 "$(reg 12 'paso:.*[Aa]larma|dice «.*[Aa]larma')"
  pide 13 'pon un temporizador de 10 minutos' 'fin ok'; da 13 "$(reg 13 '[Tt]emporizador')"
  pide 14 'cuanta bateria me queda' 'panel: dice'; da 14 "$(reg 14 'dice «.*[0-9]+ ?%|dice «.*por ciento')"
  pide 15 'busca recetas de arepas en google' 'fin ok'; da 15 "$(reg 15 'paso:.*[Aa]repas|dice «.*arepas')"
  gancho "--es texto_falso perfil" 3
  timeout 20 $ADB shell "log -t ManosNexa -p i 'orden 16'; $B --es voz 'nexa que hay en la pantalla'" > /dev/null 2>&1; espera_n 'panel: dice' 1 30 > /dev/null; sleep 2; echo "$M orden 16 «que hay en la pantalla», con otra app abierta"; da 16 "$(reg 16 'dice «')"
  pide 17 'crea la rutina casa que prenda la linterna' 'panel: dice'; da 17 "$(reg 17 '[Rr]utina|[Cc]asa')"
  pide 18 'abre la calculadora y despues vuelve al inicio' 'fin ok' 35; x="$(al_frente)"; da 18 "$([ "${x%%/*}" = "$CASA" ] && echo sí || echo "no, $x")"
  pide 19 'como te sientes hoy' 'panel: dice'; da 19 "$(reg 19 'dice «')"
  $ADB logcat -c || true; timeout 20 $ADB shell "log -t ManosNexa -p i 'orden 20'; $B --es voz 'nexa cuentame un cuento'" > /dev/null 2>&1; espera_n 'panel: dice' 1 30 > /dev/null; gancho "--es oido 'callate'" 3
  echo "$M orden 20 «cállate» mientras habla"; echo "$M resultado 20: $(reg 20 'callada por la persona')"; }

lista; $ADB shell input keyevent 3; sleep 2
echo "=== LAS MISMAS 20 ÓRDENES CON CADA INICIO ==="
M='NORMAL'; CASA="${SIEMPRE%%/*}"; echo "$M inicio: $SIEMPRE"; foto e90-01-normal; tanda; memoria "$CASA"
$ADB shell pm enable $N/com.lurveta.os.Casa > /dev/null; $ADB shell cmd role add-role-holder android.app.role.HOME $N; sleep 3; lista; $ADB shell input keyevent 3; espera_n 'inicio: al frente' 1 25; sleep 3
M='LURVETA'; CASA=$N; echo "$M inicio: $(al_frente)"; foto e90-02-lurveta-os; tanda; memoria "$N:inicio"

# Un video corto de una orden dentro de Lurveta OS
$ADB shell input keyevent 3; sleep 3; $ADB shell "screenrecord --size 360x780 --bit-rate 500000 --time-limit 24 /sdcard/os.mp4" & V=$!
sleep 2; decir 'nexa recuerdame a las 9 de la noche sacar la basura' 7; foto e90-03-contesta; gancho "--es oido 'gracias'" 2; decir 'nexa muéstrame mi día' 7; foto e90-04-mi-dia; wait $V || true
$ADB pull /sdcard/os.mp4 "$S/e90-lurveta-os.mp4" > /dev/null 2>&1; ls -l "$S/e90-lurveta-os.mp4" | awk '{print "video: "$5" bytes"}'
$ADB shell cmd role remove-role-holder android.app.role.HOME $N || true; $ADB shell cmd role add-role-holder android.app.role.HOME "${SIEMPRE%%/*}" || true
