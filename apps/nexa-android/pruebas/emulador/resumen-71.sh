# Las comprobaciones del tramo 71 (cuenta Gratis: la asistencia y la emergencia siempre, sin ofertas que las interrumpan)
for c in 'LA HORA' 'SUBE EL VOLUMEN' 'SUBE EL BRILLO' 'LEE LA PANTALLA' 'DESCRIBE LA PANTALLA' 'LEE MIS MENSAJES' 'RECORDATORIO' 'QUE TENGO HOY' 'QUE HAGO AQUI' 'LETRA GRANDE' 'MIS NUMEROS' 'VENCIDO, SUBE EL BRILLO' 'VENCIDO, RECORDATORIO'; do
  ok "$c: lo hace y no ofrece ningún plan" "grep -qE '^asistencia $c: terminó [1-9][0-9]*, ofertas 0\$' '$E'"
done
ok "el brillo subió de verdad" "[ \$(grep -m1 '^brillo: ' '$E' | grep -oE '[0-9]+') -gt 100 ] && [ \$(grep '^brillo vencido: ' '$E' | grep -oE '[0-9]+') -gt 60 ]"
ok "leyó el mensaje de Nati" "tramo '--- DESCRIBE LA PANTALLA ---' '--- LEE MIS MENSAJES ---' | grep 'panel: dice' | grep -q 'Ya casi llego'"
ok "el recordatorio que se repite quedó guardado" "tramo '--- LEE MIS MENSAJES ---' '--- RECORDATORIO ---' | grep -q 'recordatorios: guardado uno que se repite'"
ok "«¿qué hago aquí?» dice dónde está" "tramo '--- QUE TENGO HOY ---' '--- QUE HAGO AQUI ---' | grep -q 'panel: dice «Estás en'"
ok "con una oferta abierta, «sube el brillo» se cumple y la oferta no vuelve" "[ \$(grep '^con la oferta abierta: brillo' '$E' | grep -oE 'brillo [0-9]+' | grep -oE '[0-9]+') -gt 60 ] && grep -q '^con la oferta abierta: .*volvió 0\$' '$E'"
for c in 'en Gratis' 'encima de la oferta' 'con la oferta abierta' 'antes de pedir algo de plan' 'con el plan vencido'; do
  ok "emergencia $c: llama y avisa, sin ofertas" "grep -qE '^ayuda $c: [1-9][0-9]* llamada, [1-9][0-9]* mensaje, mCallState=[12], ofertas después 0\$' '$E'"
done
ok "en plena emergencia, pedir algo de plan no la corta" "grep -qE '^en plena emergencia: canceladas 0, mCallState=[12]' '$E'"
ok "plan vencido: lo de Avanzado se explica otra vez" "tramo '--- VENCIDO, RECORDATORIO ---' '--- VENCIDO, LO DEL PLAN SE EXPLICA ---' | grep -q 'viene con Avanzado'"
r() { grep "^rutina, $1: " "$E" | grep -oE 'arrancó [0-9]+' | grep -oE '[0-9]+'; }; g71() { grep "^rutina, $1, guardadas: " "$E" | grep -oE '[0-9]+$'; }
ok "vencido y ya consultado: la rutina no arranca, y sigue guardada" "[ \"\$(r 'el servidor ya dijo que venció')\" = 0 ] && [ \"\$(g71 'el servidor ya dijo que venció')\" = 1 ]"
ok "al volver el plan, la rutina arranca otra vez sin crearla de nuevo" "[ \"\$(r 'volvió el plan')\" = 1 ] && [ \"\$(g71 'volvió el plan')\" = 1 ]"
ok "vencido, con internet y sin haber preguntado: la rutina no arranca, y sigue guardada" "[ \"\$(r 'venció y hay internet')\" = 0 ] && [ \"\$(g71 'venció y hay internet')\" = 1 ]"
ok "sin internet, el mismo día: la rutina arranca con el último plan que se supo" "[ \"\$(r 'sin internet, el mismo día')\" = 1 ]"
ok "sin internet, al cuarto día: ya no arranca, y sigue guardada" "[ \"\$(r 'sin internet, al cuarto día')\" = 0 ] && [ \"\$(g71 'sin internet, al cuarto día')\" = 1 ]"
ok "al volver el plan y el internet, arranca y es la misma" "[ \"\$(r 'volvió el plan al final')\" = 1 ] && [ \"\$(g71 'volvió el plan al final')\" = 1 ]"
d71() { grep "^rutina, $1: " "$E" | grep -oE 'dijo que terminó [0-9]+' | grep -oE '[0-9]+'; }
ok "vencido: dice que las dejó en pausa una sola vez, y la segunda no la repite ni la hace" "[ \"\$(d71 'el servidor ya dijo que venció')\" = 1 ] && [ \"\$(d71 'vencido, la segunda vez')\" = 0 ] && [ \"\$(r 'vencido, la segunda vez')\" = 0 ]"
ok "sin poder consultar no dice que el plan terminó" "[ \"\$(d71 'sin internet, el mismo día')\" = 0 ] && [ \"\$(d71 'sin internet, al cuarto día')\" = 0 ]"
ok "vencido: la rutina que le dice la hora sigue" "grep -qE '^la que le dice la hora, vencido: salió [1-9]' '$E'"
for c in 'una emergencia' 'una llamada normal' 'una orden de asistencia' 'una lectura'; do ok "encima de $c: ninguna oferta, ni dicha ni en pantalla, aunque la pidan" "grep -q '^encima de $c: ofertas 0\$' '$E'"; done
ok "la llamada normal estaba de verdad en curso, y la emergencia siguió" "grep -qE '^llamada normal: mCallState=[12]' '$E' && grep -qE '^la emergencia sigue: mCallState=[12]' '$E'"
