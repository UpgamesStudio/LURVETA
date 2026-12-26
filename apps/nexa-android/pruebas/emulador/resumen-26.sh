# Las comprobaciones del tramo 26 (0.7, láminas 15-1 y 15-2: el día armado). Lo carga resumen.sh.
D0='=== 0.7 TU DIA ARMADO'
ok "junta el calendario, el recordatorio y el pendiente, y le busca hueco" "tramo '$D0' '--- ARMADO ---' | grep -q 'panel: dice «Hoy tienes tres cosas y te cabe una más. A las 9 de la mañana, reunión con Laura. A las 10 y media de la mañana te propongo entregar la portada. A las 2 de la tarde, pagar la luz. A las 5 de la tarde, recoger el paquete. ¿Lo dejo así?'"
ok "sin el «sí» no guarda nada" "[ \"\$(tramo '$D0' '--- ARMADO ---' | grep -c 'prueba: día pendientes 1, plan no')\" -eq 2 ] && ! tramo '$D0' '--- ARMADO ---' | grep -q 'dia: aceptado'"
ok "suma lo que le dicen en la misma frase" "tramo '--- ARMADO ---' '--- CON EL SI ---' | grep -q 'te caben dos más.*lavar el carro'"
ok "«quita lavar el carro» lo quita y vuelve a preguntar" "tramo '--- ARMADO ---' '--- CON EL SI ---' | grep -q 'Listo, lo quité. ¿Lo dejo así?'"
ok "lo que es con otra persona no lo mueve" "tramo '--- ARMADO ---' '--- CON EL SI ---' | grep -q 'Eso está en tu calendario.*no lo muevo' && tramo '--- ARMADO ---' '--- CON EL SI ---' | grep -q 'calendario sin tocar: sí'"
ok "con el «sí» queda como recordatorio" "tramo '--- ARMADO ---' '--- CON EL SI ---' | grep -q 'dia: aceptado, 1 recordatorios nuevos' && tramo '--- ARMADO ---' '--- CON EL SI ---' | grep -q 'prueba: día pendientes 0, plan 1 cosas'"
ok "si la reunión se corre, avisa y dice a qué hora le cabe" "tramo '--- CON EL SI ---' '--- SE CORRIO ---' | grep -q 'panel: dice «La reunión se corrió. Ahora choca con la portada. ¿La paso para las 3 y media?'"
ok "con el «sí» la pasa, y avisó una sola vez" "tramo '--- CON EL SI ---' '--- SE CORRIO ---' | grep -q 'queda a las 3 y media de la tarde' && tramo '--- CON EL SI ---' '--- SE CORRIO ---' | grep -q 'veces que avisó: 1\$'"
ok "lo muestra ya con la hora nueva" "tramo '--- SE CORRIO ---' '--- VER Y QUITAR ---' | grep -q 'A las 3 y media de la tarde, entregar la portada'"
ok "«borra el plan de hoy» lo quita y lo devuelve a los pendientes" "tramo '--- SE CORRIO ---' '--- VER Y QUITAR ---' | grep -q 'Entregar la portada vuelve a tus pendientes' && tramo '--- SE CORRIO ---' '--- VER Y QUITAR ---' | grep -q 'prueba: día pendientes 1, plan no'"
ok "«¿dónde me cabe ir al banco?» le busca hueco" "tramo '--- SE CORRIO ---' '--- VER Y QUITAR ---' | grep -q 'te propongo.*ir al banco'"
