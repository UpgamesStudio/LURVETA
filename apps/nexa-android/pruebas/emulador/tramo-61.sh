# Tramo 61 (0.7, fila 1): cada recordatorio a su hora, aunque se haya pasado otro. Pedidos hablando, con el celular reiniciado de verdad y
# el reloj de verdad: se apaga en diciembre y enciende el 28 de febrero, minutos antes de las 9. Insistir en el que se pasó, o decir «en
# dos horas», no corre ni tapa el de hoy; uno ya pagado no revive; y lo de todos los días dice el último que se pasó, no el primero.
preparar
P='paso:|fin ok|panel: dice|panel: página|recordatorios:|prueba: repite'
listo61() { gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; $ADB shell "settings put global auto_time 0; locksettings set-disabled true" > /dev/null 2>&1; }
fecha() { $ADB shell date "+%Y-%m-%d_%H:%M:%S" | tr -d '\r'; }
listo61; gancho "--es rec_limpia 1" 1
# Diciembre, a media mañana: así «a las 9» y «a las 3 de la tarde» caen siempre donde se esperan
$ADB shell "date 122610002026.00" > /dev/null 2>&1; sleep 3; $ADB logcat -c || true
echo "=== CADA UNO A SU HORA ==="; echo "al empezar: $(fecha)"
pide61() { decir "nexa $1" 1; espera_n 'panel: dice «Listo' 1 30; gancho "--es oido 'gracias'" 3; marca "$2" "$P" 20; }
pide61 'todos los dias a las 3 de la tarde recuerdame tomar la pastilla' 'PIDE LA PASTILLA'
pide61 'recuerdame pagar la luz el ultimo dia de cada mes' 'PIDE LA LUZ'
pide61 'recuerdame pagar el arriendo el ultimo dia de cada mes' 'PIDE EL ARRIENDO'
gancho "--es rec_proximos 1" 1; marca 'LO GUARDADO' "$P" 20

# apagado_hasta MMDDhhmmAAAA.ss: el reloj del aparato (no el de Android) queda en esa fecha y se reinicia: enciende con ella, como tras meses apagado
apagado_hasta() {
  touch "$RUNNER_TEMP/apagando"
  $ADB shell "D=\$(date +%s); date $1 > /dev/null; hwclock -w; date @\$D > /dev/null; reboot" > /dev/null 2>&1 || true; sleep 25
  timeout 200 $ADB wait-for-device; timeout 300 bash -c 'until [ "$("$0" shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = "1" ]; do sleep 2; done' "$ADB"
  rm -f "$RUNNER_TEMP/apagando"; $ADB shell input keyevent 82
  local i; for i in $(seq 1 40); do gancho "--es oido_prueba 1" 1; $ADB logcat -d -s ManosNexa | grep -q 'llega por adb=true' && break; done
  $ADB root > /dev/null 2>&1; sleep 3; timeout 60 $ADB wait-for-device
  echo "encendió: $(fecha), accesibilidad: $($ADB shell settings get secure enabled_accessibility_services | tr -d '\r')"
}
espera_hora() { local i; for i in $(seq 1 200); do [ "$($ADB shell date +%m%d%H%M%S | tr -d '\r')" -ge "$1" ] 2>/dev/null && return 0; sleep 1; done; echo "no llegó la hora $1"; }

# 1. Enciende el 28 de febrero antes de las 9. Dice los que se pasaron, él dice «en dos horas», y los de las 9 suenan a las 9
apagado_hasta 022808562027.20
espera_n 'panel: dice «.*Con el teléfono apagado se pasó' 1 80; echo "dijo los pasados: $(fecha)"; foto e61-1-pasados
espera_n 'panel: escuchando' 1 30; gancho "--es oido 'en dos horas'" 1; espera_n 'recordatorios: pospuesto 120' 1 15
marca 'ENCIENDE EL 28' "$P" 40; listo61
espera_hora 0228085955; espera_n 'panel: dice «Recordatorio: pagar' 1 60; echo "sonó el de hoy: $(fecha)"; sleep 1; foto e61-2-a-su-hora
espera_n 'panel: escuchando' 1 30; gancho "--es oido 'ya lo pagué'" 1; espera_n 'recordatorios: listo' 1 15; sleep 3
gancho "--es rec_proximos 1" 1; marca 'EL DE HOY A LAS 9' "$P" 40
# 2. A las dos horas vuelve la pastilla, que era lo aplazado; lo que ya pagó no revive
$ADB shell "date 022810562027.40" > /dev/null 2>&1; echo "reloj en: $(fecha)"
espera_n 'panel: dice «Recordatorio: tomar la pastilla' 1 150; echo "volvió lo aplazado: $(fecha)"; sleep 1; foto e61-3-aplazado
espera_n 'panel: escuchando' 1 30; gancho "--es oido 'listo'" 1; espera_n 'recordatorios: listo' 1 15; sleep 3
gancho "--es rec_proximos 1" 1; marca 'DOS HORAS DESPUES' "$P" 40
# 3. Se saltó marzo y nadie contesta: insiste en el de marzo, pero el de abril suena a las 9 en punto
$ADB shell "date 043008592027.10" > /dev/null 2>&1; echo "reloj en: $(fecha)"
espera_n 'panel: dice «.*Con el teléfono apagado se pasó' 1 60; echo "dijo los pasados: $(fecha)"; gancho "--es oido ''" 1
espera_hora 0430085958; espera_n 'panel: dice «Recordatorio: pagar' 1 60; echo "sonó el de hoy: $(fecha)"; sleep 1; foto e61-4-abril
gancho "--es oido ''" 1; espera_n 'recordatorios: suena' 4 340; echo "insistió: $(fecha)"; gancho "--es oido 'ya lo pagué'" 1; espera_n 'recordatorios: listo' 1 30; sleep 3
gancho "--es rec_proximos 1" 1; marca 'ABRIL SIN CONTESTAR' "$P" 60
echo "=== fin del tramo 61 ==="
