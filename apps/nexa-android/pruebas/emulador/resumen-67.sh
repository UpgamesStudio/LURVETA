# Las comprobaciones del tramo 67 (0.7, fila 1: dos a la misma hora). Lo carga resumen.sh.
LUZ() { tramo 'PIDE EL ARRIENDO ---' 'YA PAGUE LA LUZ ---'; }
ok "dos cosas: las nombra y «listo» dice cuáles cerró" "tramo 'PIDE LA BASURA ---' 'DOS COSAS ---' | grep -q 'panel: dice «Recordatorio: tomar la pastilla y sacar la basura. Di «listo»' && tramo 'PIDE LA BASURA ---' 'DOS COSAS ---' | grep -q 'panel: dice «Listo: tomar la pastilla y sacar la basura' && [ \$(tramo 'PIDE LA BASURA ---' 'DOS COSAS ---' | grep -c 'repite=dia .*hecho=true') = 2 ]"
ok "dos pagos: los nombra" "LUZ | grep -q '12-31 09:00:0.*panel: dice «Recordatorio: pagar la luz y pagar el arriendo. Di «ya lo pagué» con el nombre, «los dos»'"
ok "«ya lo pagué» a secas pregunta cuál y no cierra ninguno" "LUZ | grep -q 'panel: dice «¿Cuál pagaste: la luz, el arriendo, o los dos?' && grep -q '^a secas: cerrados 0, esperan 2\$' '$E'"
ok "«ya pagué la luz» cierra solo esa, y lo dice" "LUZ | grep -q 'panel: dice «Listo: pagar la luz. Sigue pendiente pagar el arriendo' && grep -q '^con el nombre: cerrados 1, esperan 1\$' '$E'"
ok "el que falta vuelve a los cinco minutos, y solo ese" "tramo 'YA PAGUE LA LUZ ---' 'EL QUE FALTABA ---' | grep -q '12-31 09:05:.*panel: dice «Recordatorio: pagar el arriendo. Di' && grep -q '^el que faltaba: cerrados 2, esperan 0\$' '$E'"
ok "con el botón también pregunta cuál" "grep -q '^con el botón, preguntó cuál: 1\$' '$E'"
ok "sin respuesta siguen los dos" "grep -q '^sin respuesta: .*esperan 2\$' '$E'"
ok "en la notificación cada pago tiene su botón" "grep '^botones:' '$E' | grep -q 'La luz' && grep '^botones:' '$E' | grep -q 'El arriendo'"
ok "«los dos» cierra ambos" "tramo 'SIN RESPUESTA ---' 'LOS DOS ---' | grep -q 'panel: dice «Listo: pagar la luz y pagar el arriendo' && grep -q '^los dos: .*esperan 0\$' '$E'"
