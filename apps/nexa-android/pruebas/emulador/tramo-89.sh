# Tramo 89 (pruebas independientes, fila 23): la alerta avisa SOLA. El tramo 23 la mira con un gancho; aquí se pide hablando, se reinicia el
# celular, la publicación llega a la meta y se espera a que el trabajo de Android (cada 30 minutos) la mire por su cuenta, sin tocar nada.
preparar
P='paso:|fin ok|panel: dice|panel: página|creador:|prueba: día a las'
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; $ADB shell "locksettings set-disabled true; settings put system screen_off_timeout 1800000; svc power stayon true" > /dev/null 2>&1
SV="$S/servidor-prueba${SUFIJO}.txt"; miradas() { grep -c 'lurveta/alerta' "$SV" || true; }; hora() { $ADB shell date +%H:%M:%S | tr -d '\r'; }
trabajo() { $ADB shell dumpsys jobscheduler com.lurveta.nexa | grep -iE 'JOB #|Required constraints|Unsatisfied|run time: |periodic' | grep -A5 -i creador | tr -s ' ' | head -8; }
$ADB shell input keyevent 3; $ADB logcat -c || true
decir 'nexa avisame cuando focus timer llegue a cien descargas' 1; espera_n 'panel: dice «Listo. Te aviso una sola vez' 1 25; gancho "--es oido 'gracias'" 3; gancho "--es creador_horas 1" 1
echo "puesta a las $(hora), miradas del servidor: $(miradas)"; trabajo; marca 'PUESTA' "$P" 30
touch "$RUNNER_TEMP/apagando"; $ADB shell reboot > /dev/null 2>&1 || true; sleep 25
timeout 200 $ADB wait-for-device; timeout 300 bash -c 'until [ "$("$0" shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = "1" ]; do sleep 4; done' "$ADB"
rm -f "$RUNNER_TEMP/apagando"; $ADB root > /dev/null 2>&1; sleep 6; timeout 60 $ADB wait-for-device; $ADB shell input keyevent 82; sleep 15
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es creador_horas 1" 1; $ADB shell input keyevent 3
echo "reinició: $(hora), miradas: $(miradas)"; trabajo; marca 'TRAS REINICIAR' "$P" 30
curl -s -H 'Authorization: Bearer prueba' 'http://localhost:8787/prueba/creador?van=203' > /dev/null; $ADB logcat -c || true
echo "llega a 203 a las $(hora), miradas: $(miradas)"
# Android corre ese trabajo entre los 30 y los 60 minutos: en la corrida 51945993329 avisó a los 36 y la espera de 35 ya se había acabado
n=0; until [ "$(timeout 10 $ADB logcat -d -s ManosNexa | grep -c 'creador: llegó una alerta')" -ge 1 ] || [ $n -ge 460 ]; do sleep 8; n=$((n+1)); [ $((n % 38)) = 0 ] && echo "sigue esperando: $(hora), miradas: $(miradas)"; done
sleep 6; foto e89-aviso; echo "avisó o se acabó la espera: $(hora), miradas: $(miradas)"; $ADB logcat -d -v time -s ManosNexa | grep 'creador: llegó' | cut -c1-18
echo "notificaciones: $($ADB shell dumpsys notification --noredact | grep -E 'android.title|android.text' | grep -iE 'Llegaste|Focus' | tr -s ' ' | head -4 | tr '\n' ' ')"
marca 'AVISA SOLA' "$P" 30; gancho "--es oido 'gracias'" 3; gancho "--es creador_horas 1" 1; trabajo
$ADB logcat -c || true; M0=$(miradas); sleep 420; gancho "--es creador_mira 1" 5
echo "avisos en los 7 minutos siguientes y al volver a mirar: $($ADB logcat -d -s ManosNexa | grep -c 'creador: llegó una alerta')"; marca 'UNA SOLA VEZ' "$P" 20
echo "=== fin del tramo 89 ==="
