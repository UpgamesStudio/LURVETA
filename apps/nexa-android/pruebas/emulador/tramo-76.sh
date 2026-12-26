# Tramo 76 (pruebas de la pública, fila 4): los avisos de Lurveta a su hora de verdad. Nadie fuerza el sondeo: el aviso llega al servidor y Nexa
# lo dice sola en su próxima mirada (cada dos minutos). Siguen tras reiniciar el celular entero, no se repiten, y apagados siguen apagados.
preparar
P='paso:|fin ok|panel: dice|lurveta:'
SV="$S/servidor-prueba${SUFIJO}.txt"
listo76() { gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; }
llega() { curl -s -H 'Authorization: Bearer prueba' "http://localhost:8787/prueba/aviso-de?de=$1" > /dev/null; T1=$(date +%s); }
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
$ADB shell "wm dismiss-keyguard; sleep 1; input text 1234; input keyevent 66" > /dev/null 2>&1; sleep 3; oye eva 60; foto e76-04-desbloqueado; sleep 6; echo "al desbloquear: dani $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «.*@dani comentó'), eva $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «.*@eva comentó')"; marca 'BLOQUEADO' "$P" 30
$ADB shell "locksettings clear --old 1234; svc power stayon true" > /dev/null 2>&1; listo76

decir 'nexa ya no me avises de lurveta' 1; espera_n 'panel: dice «Listo, ya no te digo los avisos' 1 25; oye_ya 20; gancho "--es oido 'gracias'" 3; marca 'LOS APAGA' "$P" 20
reinicio_real; gancho "--es oido_prueba 1" 1; M0=$(grep -c 'lurveta/avisos desde' "$SV"); llega elena; oye elena 200; echo "miradas al servidor con los avisos apagados: $(( $(grep -c 'lurveta/avisos desde' "$SV") - M0 ))"; marca 'APAGADOS TRAS REINICIAR' "$P" 20
grep -E 'aviso nuevo|avisos desde' "$SV" | tail -n 25; echo "--- EL SERVIDOR ---"
