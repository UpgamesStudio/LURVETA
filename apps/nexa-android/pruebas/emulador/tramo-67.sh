# Tramo 67 (0.7, fila 1): dos a la misma hora. La voz y la hoja nombran los dos; «ya lo pagué» a secas, dicho o con el botón, pregunta cuál y no
# cierra ninguno; con el nombre, solo ese; «los dos», ambos; sin respuesta, siguen. Con cosas que no son pagos, «listo» dice qué cerró.
preparar
P='paso:|fin ok|panel: dice|panel: página|panel: tarjeta|recordatorios:|prueba: repite'
proximos() { gancho "--es rec_proximos 1" 1; }
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es rec_limpia 1" 1; $ADB shell "settings put global auto_time 0; locksettings set-disabled true" > /dev/null 2>&1
$ADB shell "date 122610002026.00" > /dev/null 2>&1; sleep 3; $ADB logcat -c || true
echo "=== DOS A LA MISMA HORA ==="
pide() { decir "nexa $1" 1; espera_n 'panel: dice «Listo' 1 30; gancho "--es oido 'gracias'" 3; marca "$2" "$P" 20; }
suena_a() { $ADB shell "date $1" > /dev/null 2>&1; espera_n 'panel: dice «Recordatorio: ' 1 60; }
# cuantos ETIQUETA: de los dos pagos, cuántos se han cerrado alguna vez y cuántos siguen en la fecha de hoy, o sea que esperan respuesta
cuantos() { proximos; local l h; h=$($ADB shell date +%Y-%m-%d < /dev/null | tr -d '\r'); l=$($ADB logcat -d -s ManosNexa < /dev/null | grep 'prueba: repite=mes' | tail -2); echo "$1: cerrados $(echo "$l" | grep -c 'hecho=true'), esperan $(echo "$l" | grep -c "próxima=$h")"; }      # la fecha se pide aparte: adb se comía las líneas que se iban a contar
responde() { espera_n 'panel: escuchando' "$2" 40; gancho "--es oido '$1'" 1; }

# 1. Dos cosas que no son pagos: «listo» cierra las dos y dice cuáles
pide 'todos los dias a las 3 de la tarde recuerdame tomar la pastilla' 'PIDE LA PASTILLA'; pide 'todos los dias a las 3 de la tarde recuerdame sacar la basura' 'PIDE LA BASURA'
suena_a 122614592026.50; sleep 1; foto e67-1-dos-cosas; responde listo 1; espera_n 'panel: dice «Listo: ' 1 20; sleep 2; proximos; marca 'DOS COSAS' "$P" 30
gancho "--es rec_limpia 1" 1; $ADB shell input keyevent 3; sleep 1

# 2. Dos pagos: «ya lo pagué» pregunta cuál; «ya pagué la luz» cierra esa y la otra vuelve a los cinco minutos
pide 'recuerdame pagar la luz el ultimo dia de cada mes' 'PIDE LA LUZ'; pide 'recuerdame pagar el arriendo el ultimo dia de cada mes' 'PIDE EL ARRIENDO'
suena_a 123108592026.50; sleep 1; foto e67-2-dos-pagos; responde 'ya lo pagué' 1
espera_n 'panel: dice «¿Cuál pagaste' 1 20; foto e67-3-cual; cuantos 'a secas'
responde 'ya pagué la luz' 2; espera_n 'panel: dice «Listo: ' 1 20; sleep 1; cuantos 'con el nombre'; marca 'YA PAGUE LA LUZ' "$P" 40
espera_n 'panel: dice «Recordatorio: pagar el arriendo' 1 330; sleep 1; foto e67-4-el-que-falta; responde 'ya lo pagué' 1; espera_n 'recordatorios: listo' 1 20; sleep 2; cuantos 'el que faltaba'; marca 'EL QUE FALTABA' "$P" 30

# 3. El botón pregunta igual; sin respuesta siguen los dos, y «los dos» los cierra
suena_a 013108592027.50; espera_n 'panel: escuchando' 1 40; $ADB shell input tap 300 2143; espera_n 'panel: dice «¿Cuál pagaste' 1 20
echo "con el botón, preguntó cuál: $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice «¿Cuál pagaste')"; espera_n 'panel: escuchando' 2 30; gancho "--es oido ''" 2; cuantos 'sin respuesta'
$ADB shell cmd statusbar expand-notifications; sleep 3; foto e67-5-notificacion; echo "botones: $($ADB shell dumpsys notification --noredact | grep -oE '\[[0-9]\] "[^"]*"' | sort -u | tr '\n' ' ')"; $ADB shell cmd statusbar collapse; marca 'SIN RESPUESTA' "$P" 40
espera_n 'panel: dice «Recordatorio: pagar la luz y pagar el arriendo' 1 330; responde 'los dos' 1; espera_n 'panel: dice «Listo: ' 1 20; sleep 2; cuantos 'los dos'; marca 'LOS DOS' "$P" 30
echo "=== fin del tramo 67 ==="
