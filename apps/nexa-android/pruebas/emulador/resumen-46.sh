# Las comprobaciones del tramo 46 (respuesta de ayuda por voz). Lo carga resumen.sh.
D() { tramo "$1" "$2" | grep 'panel: dice'; }
ok "sin internet: pregunta si hay peligro, ofrece el 123 y lo deja en el marcador solo después del «sí»" "D 'RESPUESTA DE AYUDA' '--- EN PELIGRO ---' | grep -q 'Siento mucho que estés pasando por esto. Gracias por decírmelo. ¿Estás en peligro ahora mismo?' && grep -q '^antes del sí, puestos: 0' '$E' && tramo 'RESPUESTA DE AYUDA' '--- EN PELIGRO ---' | grep -q 'marcador con el 123 (simulado)'"
ok "…y no marca sola" "grep -q '^en peligro, llamada: mCallState=0' '$E'"
ok "sin peligro: la línea 106, y si no entra, el 123" "tramo '--- EN PELIGRO ---' '--- SIN PELIGRO ---' | awk '/marcador con el 106/ && !a {a=NR} /marcador con el 123/ && !b {b=NR} END {exit !(a && b && a < b)}'"
ok "prefiere a alguien de confianza: pregunta a quién y llama a esa persona" "D '--- SIN PELIGRO ---' '--- CONFIANZA ---' | grep -q '¿A quién llamo?' && grep -q '^alguien de confianza, llamada: mCallState=2' '$E'"
ok "habla de otra persona: le pregunta por ella, y un «no» se respeta" "D '--- CONFIANZA ---' '--- OTRA PERSONA ---' | grep -q 'Quédate a su lado si no corres riesgo' && D '--- CONFIANZA ---' '--- OTRA PERSONA ---' | grep -q 'A cualquier hora puedes decirme: nexa, pon la línea' && ! tramo '--- CONFIANZA ---' '--- OTRA PERSONA ---' | grep -q 'marcador con el'"
ok "si no contesta, pregunta una vez más y ofrece el número" "D '--- OTRA PERSONA ---' '--- SILENCIO ---' | grep -q 'Sigo aquí. ¿Estás en peligro ahora mismo?' && D '--- OTRA PERSONA ---' '--- SILENCIO ---' | grep -q '¿Pongo el 123'"
ok "si ya hay daño, va directo al 123" "D '--- SILENCIO ---' '--- YA HAY DANO ---' | head -1 | grep -q 'No te quedes a solas con esto.*¿Pongo el 123'"
ok "«pon la línea» sirve a cualquier hora" "tramo '--- YA HAY DANO ---' '--- PON LA LINEA ---' | grep -q 'marcador con el 106'"
ok "fuera de Colombia, solo el número de ese país" "D '--- PON LA LINEA ---' '--- OTRO PAIS ---' | grep -q '¿Pongo el 911' && ! D '--- PON LA LINEA ---' '--- OTRO PAIS ---' | grep -qE '106|123'"
ok "«me muero de la risa» no la abre" "! D '--- OTRO PAIS ---' '--- UN DICHO ---' | grep -qE 'peligro|marcador|106|Suena a que'"
ok "no gasta, no sale al servidor y no queda para después" "grep -q '^salió al servidor: 0' '$E' && ! D '--- UN DICHO ---' '--- NO QUEDA ---' | grep -qE 'matar|morir|vivir|pastillas'"
[ -s "$S/e46-01-primera-pregunta.png" ] || echo "  ✗ falta la captura de la primera pregunta"
