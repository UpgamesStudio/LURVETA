# Las comprobaciones del tramo 41 (cuando el servidor no puede). El 42 las repite en la pública. Lo carga resumen.sh.
for c in 'IA sin cupo' 'la beta cerrada' 'una versión vieja' 'internet apagado'; do
  ok "la emergencia llama y avisa igual con $c" "grep -qE '^ayuda con $c: [1-9][0-9]* llamada, [1-9][0-9]* mensaje' '$E'"
done
ok "sin cupo, lo que el teléfono sabe solo se hace" "tramo '=== CUANDO EL SERVIDOR NO PUEDE' '--- SIN CUPO, LO DEL TELEFONO (minuto) ---' | grep -q 'paso: \(Subí el volumen\|El volumen\)' && tramo '--- SIN CUPO, LO QUE PIDE IA (minuto) ---' '--- SIN CUPO, LO DEL TELEFONO (dia) ---' | grep -q 'paso: \(Subí el volumen\|El volumen\)'"
ok "sin cupo del minuto: lo dice una vez y no busca otro camino con IA" "[ \$(tramo '--- SIN CUPO, LO DEL TELEFONO (minuto) ---' '--- SIN CUPO, LO QUE PIDE IA (minuto) ---' | grep -c 'panel: dice «Hay mucha gente hablando conmigo') -eq 1 ] && grep -q '^pedidos con IA sin cupo (minuto): 1\$' '$E'"
ok "sin cupo del día: dice qué sí sigue funcionando, una vez, sin vender nada" "[ \$(tramo '--- SIN CUPO, LO DEL TELEFONO (dia) ---' '--- SIN CUPO, LO QUE PIDE IA (dia) ---' | grep -c 'panel: dice «Por ahora se me acabó la inteligencia artificial.*la emergencia siguen funcionando') -eq 1 ] && grep -q '^pedidos con IA sin cupo (dia): 1\$' '$E' && ! grep 'ManosNexa: panel: dice' '$E' | grep -qiE 'premium|avanzado|comprar|plan '"
ok "sin cupo no describe la pantalla con IA, y ofrece leerla tal cual" "tramo '--- SIN CUPO, LO QUE PIDE IA (dia) ---' '--- SIN CUPO, LA PANTALLA ---' | grep -q 'panel: dice «.*lee la pantalla'"
ok "cerrada y sin internet, lo del teléfono sigue" "tramo '--- SIN CUPO, LA PANTALLA ---' '--- CERRADA ---' | grep -q 'paso: \(Bajé el brillo\|El brillo\)' && tramo '--- CERRADA ---' '--- SIN INTERNET ---' | grep -q 'paso: \(Subí el brillo\|El brillo\)'"
ok "cuando el servidor vuelve, Nexa vuelve a pedirle planes" "tramo '--- SIN INTERNET ---' '--- VUELVE ---' | grep -q 'plan: 2 pasos'"
[ "$T" = 41 ] && ok "sin cupo no le contesta nada a la otra persona, no insiste y te avisa a ti de los dos chats" "grep -qE '^contesto sin cupo: [01] pedido, 0 respuestas, [2-9][0-9]* avisos' '$E'"
