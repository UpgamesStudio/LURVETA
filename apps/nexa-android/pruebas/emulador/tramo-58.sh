# Tramo 58 (0.7): los avisos de Lurveta que llegan cuando Nexa no puede hablar. No se pierden, salen juntos y ninguno se dice dos veces. El 59 es este
# mismo en la versión pública. La consulta de cada dos minutos se adelanta con «lurveta_sondeo»; lo demás corre como en el celular de una persona.
preparar
P='paso:|fin ok|panel: dice|lurveta:|cuido: lurveta|prueba: estado'
veces() { $ADB logcat -d -s ManosNexa | grep -c "$1"; }
lurveta() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba/avisos-lurveta?$1" > /dev/null; }
mira() { gancho "--es lurveta_sondeo 1" "${1:-6}"; }
calla() { gancho "--es oido 'gracias'" 3; }
silencio() { $ADB shell cmd audio set-ringer-mode SILENT > /dev/null 2>&1; sleep 1; }
sonido() { $ADB shell cmd audio set-ringer-mode NORMAL > /dev/null 2>&1; sleep 1; }
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
echo "=== AVISOS QUE ESPERAN ==="
decir 'nexa avisame si me comentan en lurveta' 1; espera_n 'panel: dice «Listo, te digo en voz alta' 1 25; calla; mira 3; $ADB logcat -c || true

# 1. Bloqueado: llegan dos, cada uno en su consulta. Dice una vez que llegó algo; al desbloquear salen los dos en una frase
$ADB shell locksettings set-disabled false > /dev/null 2>&1; $ADB shell locksettings set-pin 1234 > /dev/null 2>&1; apaga; sleep 1; $ADB shell input keyevent 224; sleep 2
lurveta llega=beto; mira 1; espera_n 'panel: dice «Te llegó algo de Lurveta' 1 20; sleep 5; lurveta llega=carla; mira 10; mira 10
echo "bloqueado: te llegó algo $(veces 'panel: dice «Te llegó algo de Lurveta'), dijo cuál $(veces 'panel: dice «.*comentó en\|comentarios en')"
$ADB shell wm dismiss-keyguard; sleep 2; $ADB shell input text 1234; sleep 1; $ADB shell input keyevent 66; sleep 1
espera_n 'panel: dice «2 comentarios en «Musicor»' 1 30; sleep 5; calla; mira 8
$ADB shell locksettings clear --old 1234 > /dev/null 2>&1; $ADB shell locksettings set-disabled true > /dev/null 2>&1; marca 'BLOQUEADO' "$P" 60
# 2. En silencio no habla; al quitarlo, lo dice en la siguiente consulta
silencio; lurveta llega=dora; mira 8; echo "en silencio: $(veces '@dora comentó')"; sonido; mira 1; espera_n 'panel: dice «@dora comentó' 1 20; sleep 3; calla; mira 8; marca 'SILENCIO' "$P" 40
# 3. Lo pide ella mientras esperaba: no se lo repite después
silencio; lurveta llega=eva; mira 5; sonido; decir 'nexa que avisos tengo en lurveta' 1; espera_n 'panel: dice «.*\(eva\|comentarios en\)' 1 25; sleep 4; calla; mira 10; echo "tras pedirlo: $(veces 'panel: dice «@eva comentó')"; marca 'LO PIDIO' "$P" 40
# 4. Lo leyó en la app mientras esperaba: ya no se anuncia
silencio; lurveta llega=fabio; mira 5; lurveta leidos=1; sonido; mira 10; echo "leído en la app: $(veces '@fabio comentó')"; marca 'LO LEYO' "$P" 40
# 5. La app se cierra antes de decirlo: sigue ahí al volver
silencio; lurveta llega=gina; mira 5; $ADB shell am force-stop $QUIEN; sleep 2
for i in 1 2 3; do $ADB shell settings put secure enabled_accessibility_services '""'; sleep 1; encender_manos > /dev/null; sleep 3; $ADB shell dumpsys accessibility | grep -q 'Bound services:{Service\[label=Nexa' && break; done
gancho "--es oido_prueba 1" 2; $ADB logcat -c || true; sonido; mira 1; espera_n 'panel: dice «@gina comentó' 1 40; sleep 3; calla; marca 'SE CERRO' "$P" 40
# 6. Apaga los avisos con uno pendiente: se olvida, y al prenderlos de nuevo solo cuenta lo nuevo
silencio; lurveta llega=hugo; mira 5; sonido; decir 'nexa ya no me avises de lurveta' 1; espera_n 'panel: dice «Listo, ya no te digo los avisos' 1 25; calla; mira 6
decir 'nexa avisame si me comentan en lurveta' 1; espera_n 'panel: dice «Listo, te digo en voz alta' 1 25; calla; mira 8; lurveta llega=ines; mira 1; espera_n 'panel: dice «@ines comentó' 1 20; sleep 3; calla
echo "apagados: hugo $(veces '@hugo comentó')"; marca 'APAGADOS' "$P" 60
# 7. Entra otra cuenta con uno pendiente: lo de la anterior no se le dice
silencio; lurveta llega=julio; mira 5; $ADB shell "$B --es api http://10.0.2.2:8787 --es token prueba2 --es usuario otra_persona" > /dev/null 2>&1; sleep 2; sonido; mira 8; echo "otra cuenta: julio $(veces '@julio comentó')"
marca 'OTRA CUENTA' "$P" 40
echo "--- FIN AVISOS QUE ESPERAN ---"
