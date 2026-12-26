# Las comprobaciones del tramo 38 (un solo candado para oír a oscuras). El 39 las repite en la pública. Lo carga resumen.sh.
OYE='horizonte está «(oyendo|preguntando)»'; OFF='mWakefulness=(Asleep|Dozing)'
ok "20 vueltas apagando la pantalla en momentos distintos (inicio, otra app, tras llamada sin contestar y tras llamada contestada): ninguna queda oyendo" "grep -qE '^vueltas: 20' '$E' && [ \$(grep -cE '^vuelta [0-9]+ .*$OFF horizonte está «' '$E') -eq 20 ] && ! grep -qE '^vuelta [0-9]+ .*$OYE' '$E'"
ok "ninguna de esas vueltas encontró un motivo para oír a oscuras" "! grep -E '^vuelta [0-9]+ ' '$E' | grep -q 'motivo: oye con'"
ok "si la llaman con la pantalla ya apagada, sí oye la respuesta" "grep -qE '^la llaman apagada: $OFF $OYE' '$E'"
ok "si después se enciende y se vuelve a apagar, deja de oír" "grep -qE '^la encendió y la apagó: $OFF horizonte está «' '$E' && ! grep -qE '^la encendió y la apagó: .*$OYE' '$E'"
ok "la pregunta del 123 oye a oscuras, y a los 45 segundos el micrófono se cierra solo" "grep -qE '^la línea, a los 6 segundos: $OFF $OYE' '$E' && grep -qE '^la línea, vencida: $OFF horizonte está «' '$E' && ! grep -qE '^la línea, vencida: .*$OYE' '$E' && tramo 'LLAMADA A OSCURAS ---' 'LA LINEA VENCE ---' | grep -q 'sin un motivo vigente'"
ok "cerrar la burbuja borra la espera del 123: la pregunta que sigue no oye a oscuras" "grep -qE '^tras cerrar la pregunta de ayuda: $OFF horizonte está «' '$E' && ! grep -qE '^tras cerrar la pregunta de ayuda: .*$OYE' '$E'"
