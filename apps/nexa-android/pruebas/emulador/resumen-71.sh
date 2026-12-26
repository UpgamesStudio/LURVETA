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
