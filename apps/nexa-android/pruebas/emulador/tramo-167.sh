# Tramo 167 (pruebas independientes, 0.7.1): dos pagos a la misma hora y nadie contesta. A los cinco minutos lo vuelve a decir en voz, otro recordatorio
# que toque mientras tanto también suena, y ningún pago se marca solo. Después, «los dos» los cierra.
preparar
P='paso:|fin ok|panel: dice|panel: página|panel: tarjeta|recordatorios:|prueba: repite'
proximos() { gancho "--es rec_proximos 1" 1; }
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es rec_limpia 1" 1; $ADB shell "settings put global auto_time 0; locksettings set-disabled true" > /dev/null 2>&1
$ADB shell "date 122610002026.00" > /dev/null 2>&1; sleep 3; $ADB logcat -c || true
echo "=== DOS A LA MISMA HORA ==="
pide() { decir "nexa $1" 1; espera_n 'panel: dice «Listo' 1 30; gancho "--es oido 'gracias'" 3; marca "$2" "$P" 20; }
suena_a() { $ADB shell "date $1" > /dev/null 2>&1; espera_n 'panel: dice «Recordatorio: ' 1 60; }
# cuantos ETIQUETA: de los dos pagos, cuántos se han cerrado alguna vez y cuántos siguen en la fecha de hoy, o sea que esperan respuesta
cuantos() { proximos; local l; l=$($ADB logcat -d -s ManosNexa | grep 'prueba: repite=mes' | tail -2); echo "$1: cerrados $(echo "$l" | grep -c 'hecho=true'), esperan $(echo "$l" | grep -c "próxima=$($ADB shell date +%Y-%m-%d | tr -d '\r')")"; }
responde() { espera_n 'panel: escuchando' "$2" 40; gancho "--es oido '$1'" 1; }

estado() { gancho "--es rec_proximos 1" 1; echo "$1: pagados $($ADB logcat -d -s ManosNexa | grep 'prueba: repite=mes' | tail -2 | grep -c "próxima=2027-0[1-9]")"; }
veces() { $ADB logcat -d -s ManosNexa | grep -c "panel: dice «Recordatorio: .*$1"; }
pide 'recuerdame pagar la luz el ultimo dia de cada mes' 'PIDE LA LUZ'; pide 'recuerdame pagar el arriendo el ultimo dia de cada mes' 'PIDE EL ARRIENDO'
for modo in calla boton; do
  [ $modo = calla ] && F=123108592026.50 || F=123109292026.50
  if [ $modo = boton ]; then gancho "--es rec_limpia 1" 1; $ADB shell "date 122610002026.00" > /dev/null; $ADB shell input keyevent 3; pide 'recuerdame pagar la luz el ultimo dia de cada mes a las 9 y media de la mañana' 'PIDE OTRA VEZ LA LUZ'; pide 'recuerdame pagar el arriendo el ultimo dia de cada mes a las 9 y media de la mañana' 'PIDE OTRA VEZ EL ARRIENDO'; fi
  pide 'recuerdame tomar la pastilla todos los dias a las '"$([ $modo = calla ] && echo '9 y 3' || echo '9 y 33')"' de la mañana' "PIDE LA PASTILLA $modo"
  $ADB logcat -c || true; suena_a $F; espera_n 'panel: escuchando' 1 40
  if [ $modo = boton ]; then gancho "--es oido 'ya lo pagué'" 1; espera_n 'panel: dice «¿Cuál pagaste' 1 20; espera_n 'panel: escuchando' 2 30; fi
  gancho "--es oido ''" 3; foto e167-$modo-sin-contestar; estado "$modo, sin contestar"
  espera_n 'panel: dice «Recordatorio: .*pastilla' 1 260; echo "$modo, la otra a su hora: $(veces pastilla) en voz"; foto e167-$modo-la-otra; espera_n 'panel: escuchando' 2 20; gancho "--es oido 'listo'" 3
  espera_n 'panel: dice «Recordatorio: pagar la luz y pagar el arriendo' 2 200; echo "$modo, a los cinco minutos: $(veces 'pagar la luz y pagar el arriendo') en voz a las $($ADB shell date +%H:%M | tr -d '\r')"; foto e167-$modo-cinco; estado "$modo, a los cinco minutos"
  marca "ESPERA $modo" "$P" 60
  espera_n 'panel: escuchando' 1 10; gancho "--es oido 'los dos'" 1; espera_n 'panel: dice «Listo' 2 20; sleep 2; estado "$modo, tras los dos"; marca "LOS DOS $modo" "$P" 30
done
echo "--- FIN DEL 167 ---"
