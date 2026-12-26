# Las comprobaciones del tramo 61 (0.7, fila 1: cada recordatorio a su hora). Lo carga resumen.sh.
R0='=== CADA UNO A SU HORA'
ok "queda guardado: la luz y el arriendo a fin de mes, la pastilla cada día" "[ \$(tramo 'PIDE EL ARRIENDO ---' 'LO GUARDADO ---' | grep -c 'repite=mes:31 próxima=2026-12-31 09:00') = 2 ] && tramo 'PIDE EL ARRIENDO ---' 'LO GUARDADO ---' | grep -q 'repite=dia próxima=2026-12-26 15:00'"
ok "tras semanas apagado, enciende el 28 de febrero antes de las 9" "tramo 'LO GUARDADO ---' 'ENCIENDE EL 28 ---' | grep -q 'encendió: 2027-02-28_08:5'"
ok "al encender dice lo que se pasó: el 31 de enero, y de lo diario solo el último" "tramo 'LO GUARDADO ---' 'ENCIENDE EL 28 ---' | grep 'panel: dice «' | grep 'del 31 de enero a las 9:00 de la mañana: pagar la luz' | grep -q 'de ayer a las 3:00 de la tarde: tomar la pastilla'"
ok "tras «en dos horas», los de hoy suenan a las 9 en punto, los dos juntos" "tramo 'ENCIENDE EL 28 ---' 'EL DE HOY A LAS 9 ---' | grep '02-28 09:00:0.*panel: dice «Recordatorio: pagar' | grep 'pagar la luz' | grep -q 'pagar el arriendo'"
ok "suenan una sola vez" "[ \$(tramo 'ENCIENDE EL 28 ---' 'EL DE HOY A LAS 9 ---' | grep -c 'recordatorios: suena') = 1 ]"
ok "pagados, quedan para el 31 de marzo" "[ \$(tramo 'ENCIENDE EL 28 ---' 'EL DE HOY A LAS 9 ---' | grep -c 'repite=mes:31 próxima=2027-03-31 09:00 pendiente=false hecho=true') = 2 ]"
ok "a las dos horas vuelve lo aplazado, y lo ya pagado no revive" "tramo 'EL DE HOY A LAS 9 ---' 'DOS HORAS DESPUES ---' | grep -q 'panel: dice «Recordatorio: tomar la pastilla' && ! tramo 'EL DE HOY A LAS 9 ---' 'DOS HORAS DESPUES ---' | grep -q 'panel: dice «.*pagar'"
ok "y la pastilla de hoy sigue a las 3 de la tarde" "tramo 'EL DE HOY A LAS 9 ---' 'DOS HORAS DESPUES ---' | grep -q 'repite=dia próxima=2027-02-28 15:00'"
ok "sin contestar el de marzo, el de abril suena a las 9 en punto" "tramo 'DOS HORAS DESPUES ---' 'ABRIL SIN CONTESTAR ---' | grep 'panel: dice «' | grep -q 'del 31 de marzo' && tramo 'DOS HORAS DESPUES ---' 'ABRIL SIN CONTESTAR ---' | grep -q '04-30 09:00:0.*panel: dice «Recordatorio: pagar'"
ok "insiste a los 5 minutos y al pagarlo queda para mayo" "tramo 'DOS HORAS DESPUES ---' 'ABRIL SIN CONTESTAR ---' | grep -q '04-30 09:05:.*recordatorios: suena' && [ \$(tramo 'DOS HORAS DESPUES ---' 'ABRIL SIN CONTESTAR ---' | grep -c 'repite=mes:31 próxima=2027-05-31 09:00') = 2 ]"
ok "tras reiniciar el celular, la luz, el arriendo y la pastilla siguen guardados" "[ \$(tramo 'ABRIL SIN CONTESTAR ---' 'TRAS REINICIAR ---' | grep -c 'prueba: repite=') = 3 ]"
