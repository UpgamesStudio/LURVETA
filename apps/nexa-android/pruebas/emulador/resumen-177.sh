# Las comprobaciones del tramo 77 (cuenta Gratis: el plan vencido y las rutinas, y ninguna oferta encima de otra cosa)
r() { grep "^rutina, $1: " "$E" | grep -oE 'arrancó [0-9]+' | grep -oE '[0-9]+'; }; g71() { grep "^rutina, $1, guardadas: " "$E" | grep -oE '[0-9]+$'; }
ok "vencido y ya consultado: la rutina no arranca, y sigue guardada" "[ \"\$(r 'el servidor ya dijo que venció')\" = 0 ] && [ \"\$(g71 'el servidor ya dijo que venció')\" = 1 ]"
ok "al volver el plan, la rutina arranca otra vez sin crearla de nuevo" "[ \"\$(r 'volvió el plan')\" = 1 ] && [ \"\$(g71 'volvió el plan')\" = 1 ]"
ok "vencido, con internet y sin haber preguntado: la rutina no arranca, y sigue guardada" "[ \"\$(r 'venció y hay internet')\" = 0 ] && [ \"\$(g71 'venció y hay internet')\" = 1 ]"
ok "sin internet, el mismo día: la rutina arranca con el último plan que se supo" "[ \"\$(r 'sin internet, el mismo día')\" = 1 ]"
ok "sin internet, al cuarto día: ya no arranca, y sigue guardada" "[ \"\$(r 'sin internet, al cuarto día')\" = 0 ] && [ \"\$(g71 'sin internet, al cuarto día')\" = 1 ]"
ok "al volver el plan y el internet, arranca y es la misma" "[ \"\$(r 'volvió el plan al final')\" = 1 ] && [ \"\$(g71 'volvió el plan al final')\" = 1 ]"
d71() { grep "^rutina, $1: " "$E" | grep -oE 'dijo que terminó [0-9]+' | grep -oE '[0-9]+'; }
ok "vencido: dice que las dejó en pausa una sola vez, y la segunda no la repite ni la hace" "[ \"\$(( \$(d71 'el servidor ya dijo que venció') + \$(d71 'vencido, la segunda vez') ))\" = 1 ] && [ \"\$(r 'vencido, la segunda vez')\" = 0 ]"
ok "sin poder consultar no dice que el plan terminó" "[ \"\$(d71 'sin internet, el mismo día')\" = 0 ] && [ \"\$(d71 'sin internet, al cuarto día')\" = 0 ]"
ok "vencido: la rutina que le dice la hora sigue" "grep -qE '^la que le dice la hora, vencido: salió [1-9]' '$E'"
for c in 'una emergencia' 'una llamada normal' 'una orden de asistencia' 'una lectura'; do ok "encima de $c: ninguna oferta, ni dicha ni en pantalla, aunque la pidan" "grep -qE '^encima de $c: ofertas 0, ahora no [1-9]' '$E'"; done
ok "la llamada normal estaba de verdad en curso, y la emergencia siguió" "grep -qE '^llamada normal: mCallState=[12]' '$E' && grep -qE '^la emergencia sigue: mCallState=[12]' '$E'"
