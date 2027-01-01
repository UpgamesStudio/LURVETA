# Tramo 76 (pruebas de la pública, fila 4): los avisos de Lurveta a su hora de verdad. Nadie fuerza el sondeo: el aviso llega al servidor y Nexa
# lo dice sola en su próxima mirada (cada dos minutos). Siguen tras reiniciar el celular entero, no se repiten, y apagados siguen apagados.
preparar
P='paso:|fin ok|panel: dice|lurveta:'
SV="$S/servidor-prueba${SUFIJO}.txt"
hora76() { $ADB shell date +%H:%M:%S | tr -d '\r'; }
listo76() { gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; }
llega() { curl -s -H 'Authorization: Bearer prueba' "http://localhost:8787/prueba/avisos-lurveta?llega=$1" > /dev/null; T1=$(date +%s); }
# oye NOMBRE [segundos]: cuánto tardó en decirlo sola desde que llegó
oye() { local i; for i in $(seq 1 "${2:-190}"); do $ADB logcat -d -s ManosNexa | grep -q "panel: dice «.*@$1 comentó" && { echo "aviso de @$1: lo dijo sola a los $(( $(date +%s) - T1 )) s"; return 0; }; sleep 1; done; echo "aviso de @$1: no lo dijo en ${2:-190} s"; }
listo76; en_bogota; $ADB shell "input keyevent 3; settings put system screen_off_timeout 1800000; svc power stayon true" > /dev/null 2>&1; sleep 2; $ADB logcat -c || true
echo "=== AVISOS A SU HORA ==="
decir 'nexa avisame si me comentan en lurveta' 1; espera_n 'panel: dice «Listo, te digo en voz alta' 1 25; oye_ya 20; gancho "--es oido 'gracias'" 3
llega beto; oye beto; sleep 2; foto e76-01-beto; sleep 5; marca 'ANTES DE REINICIAR' "$P" 30

# «oido_prueba» solo hace que quede escrito lo que dice; se pierde al reiniciar y sin él Nexa habla pero la prueba no se entera
reinicio_real; gancho "--es oido_prueba 1" 1; echo "miradas al servidor antes de tocar nada: $(grep -c 'lurveta/avisos desde' "$SV")"
llega carla; oye carla; sleep 2; foto e76-02-carla-tras-reiniciar; sleep 5; listo76; marca 'TRAS REINICIAR' "$P" 30

# Con el celular bloqueado no cuenta nada: avisa que hay algo, y al desbloquear lo dice
$ADB shell "locksettings set-pin 1234; svc power stayon false; input keyevent 223" > /dev/null 2>&1; sleep 4; $ADB logcat -c || true
llega dani; espera_n 'panel: dice «Te llegó algo de Lurveta' 1 190; echo "bloqueado: avisó $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «Te llegó algo de Lurveta'), contó de quién $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «.*@dani')"; $ADB shell input keyevent 224; sleep 2; foto e76-03-bloqueado
# Mientras sigue bloqueado llega otro, en otra mirada: al desbloquear tiene que decir los dos
llega eva; for i in $(seq 1 190); do [ "$($ADB logcat -d -s ManosNexa | grep -c 'aviso(s) para decir')" -ge 2 ] && break; sleep 1; done; sleep 3; echo "llegó el segundo, aún bloqueado: miradas con aviso $($ADB logcat -d -s ManosNexa | grep -c 'aviso(s) para decir')"
$ADB shell "wm dismiss-keyguard; sleep 1; input text 1234; input keyevent 66" > /dev/null 2>&1; espera_n 'panel: dice «\(2 comentarios en\|@\)' 1 150; sleep 1; foto e76-04-desbloqueado; sleep 20; sleep 6; echo "al desbloquear: dani $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «.*@dani comentó'), eva $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «.*@eva comentó'), juntos $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «2 comentarios en «Musicor»')"; marca 'BLOQUEADO' "$P" 30
$ADB shell "locksettings clear --old 1234; svc power stayon true" > /dev/null 2>&1; listo76

# En silencio no lo dice en voz alta; ¿queda algún aviso, o lo dice al quitar el silencio?
notas() { $ADB shell dumpsys notification --noredact | grep -c "android.\(text\|title\|bigText\)=.*\($1\|Lurveta\)"; }
$ADB shell cmd audio set-ringer-mode VIBRATE > /dev/null 2>&1; $ADB logcat -c || true; echo "timbre: $($ADB shell dumpsys audio | grep -m1 -i 'ringer mode' -A2 | tr -d '\r' | tr '\n' ' ')"
llega fabio; for i in $(seq 1 190); do $ADB logcat -d -s ManosNexa | grep -q 'aviso(s) para decir' && break; sleep 1; done; sleep 4
echo "en silencio, @fabio: en voz $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «.*@fabio'), notificaciones $(notas fabio)"; foto e76-06-en-silencio; $ADB shell cmd audio set-ringer-mode NORMAL > /dev/null 2>&1; espera_n 'panel: dice «.*@fabio' 1 150; sleep 1; foto e76-07-al-quitar-el-silencio; sleep 130
echo "al quitar el silencio, @fabio: en voz $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «.*@fabio'), notificaciones $(notas fabio)"; marca 'EN SILENCIO' "$P|cuido:" 30
# Bloqueado más de diez minutos con un aviso esperando
$ADB shell "locksettings set-pin 1234; svc power stayon false; input keyevent 223" > /dev/null 2>&1; sleep 4; $ADB logcat -c || true
llega gina; espera_n 'panel: dice «Te llegó algo de Lurveta' 1 190; echo "empieza a esperar bloqueado: $(hora76)"; sleep 330; echo "sigue: $(hora76)"; sleep 330; echo "ya pasó: $(hora76), notificaciones $(notas gina)"
$ADB shell "input keyevent 224; wm dismiss-keyguard; sleep 1; input text 1234; input keyevent 66" > /dev/null 2>&1; espera_n 'panel: dice «.*@gina' 1 150; sleep 1; foto e76-05-tras-once-minutos
echo "tras once minutos bloqueado, @gina: en voz $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «.*@gina')"; marca 'ONCE MINUTOS BLOQUEADO' "$P|cuido:" 30
$ADB shell "locksettings clear --old 1234; svc power stayon true" > /dev/null 2>&1; listo76; $ADB logcat -c || true

# Entra otra cuenta con un aviso de la primera esperando: no se le dice, y los avisos en voz no quedan prendidos para ella
$ADB shell cmd audio set-ringer-mode SILENT > /dev/null 2>&1; llega hugo; for i in $(seq 1 190); do $ADB logcat -d -s ManosNexa | grep -q 'aviso(s) para decir' && break; sleep 1; done
cuenta() { $ADB shell "$B --es api http://10.0.2.2:8787 --es token $1 --es usuario $2" > /dev/null 2>&1; sleep 2; }
cuenta prueba otra_persona; $ADB shell cmd audio set-ringer-mode NORMAL > /dev/null 2>&1; M0=$(grep -c 'lurveta/avisos desde' "$SV"); sleep 150; llega ines; sleep 150
echo "otra cuenta: oyó lo de la primera $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «.*@hugo'), dijo avisos sin haberlos prendido $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «.*@ines'), miradas al servidor $(( $(grep -c 'lurveta/avisos desde' "$SV") - M0 ))"; foto e76-08-otra-cuenta; marca 'OTRA CUENTA' "$P|cuido:" 30
# Vuelve la primera: sus avisos siguen como los dejó, prendidos, sin volver a pedirlos
$ADB logcat -c || true; cuenta prueba prueba; listo76; sleep 5; llega julia; oye julia; echo "vuelve la primera cuenta: en voz $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «.*@julia'), la que esperaba de antes $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «.*@hugo')"; marca 'VUELVE LA PRIMERA' "$P" 20
listo76; decir 'nexa avisame si me comentan en lurveta' 1; espera_n 'panel: dice «Listo, te digo en voz alta' 1 25; oye_ya 20; gancho "--es oido 'gracias'" 3
decir 'nexa ya no me avises de lurveta' 1; espera_n 'panel: dice «Listo, ya no te digo los avisos' 1 25; oye_ya 20; gancho "--es oido 'gracias'" 3; marca 'LOS APAGA' "$P" 20
reinicio_real; gancho "--es oido_prueba 1" 1; M0=$(grep -c 'lurveta/avisos desde' "$SV"); llega elena; oye elena 200; echo "miradas al servidor con los avisos apagados: $(( $(grep -c 'lurveta/avisos desde' "$SV") - M0 ))"; marca 'APAGADOS TRAS REINICIAR' "$P" 20
# Actualizar con la sesión cerrada: los avisos estaban prendidos en la versión de antes, que no guardaba de quién eran (por eso se borra ese archivo).
# No se sabe de quién era el ajuste, así que quien entre primero los encuentra apagados
listo76; decir 'nexa avisame si me comentan en lurveta' 1; espera_n 'panel: dice «Listo, te digo en voz alta' 1 25; oye_ya 20; gancho "--es oido 'gracias'" 3
$ADB shell "$B --es api http://10.0.2.2:8787 --es token '' --es usuario ''" > /dev/null 2>&1; sleep 3
voz76() { $ADB shell "grep -ho 'name=\"lurveta_voz\" value=\"[a-z]*\"' /data/data/$QUIEN/shared_prefs/*.xml" 2> /dev/null | grep -o 'true\|false' | tr '\n' ' '; }
$ADB shell am force-stop $QUIEN; sleep 2; echo "antes de actualizar, sesión cerrada: avisos en voz $(voz76)"
$ADB shell rm -f /data/data/$QUIEN/shared_prefs/nexa_lurveta.xml; echo "archivo de las cuentas: $($ADB shell ls /data/data/$QUIEN/shared_prefs/ | grep -c nexa_lurveta)"
encender_manos > /dev/null; sleep 6; $ADB logcat -c || true; cuenta prueba prueba; listo76; M0=$(grep -c 'lurveta/avisos desde' "$SV"); llega kevin; oye kevin 190; foto e76-08-actualiza-sesion-cerrada
echo "actualizó con la sesión cerrada: en voz $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «.*@kevin'), miradas al servidor $(( $(grep -c 'lurveta/avisos desde' "$SV") - M0 )), ajuste $(voz76)"; marca 'ACTUALIZA CON LA SESION CERRADA' "$P" 20
grep -E 'aviso nuevo|avisos desde' "$SV" | tail -n 25; echo "--- EL SERVIDOR ---"
