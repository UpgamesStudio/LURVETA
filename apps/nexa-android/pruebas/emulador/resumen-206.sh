ok "mensaje largo: «sigue» dice el resto sin mandarlo, y «espera» lo frena" "grep -q '^l1 tras lo primero: enviados 0' '$E' && grep -qE '^l1 cuenta: enviados 0, dijo el resto [1-9].*no lo envió [1-9]' '$E'"
ok "mensaje largo: «sigue» y silencio, sale una sola vez y completo" "grep -q '^l2 tras lo primero: enviados 0' '$E' && grep -qE '^l2 cuenta: enviados 1, dijo el resto [1-9]' '$E'"
ok "mensaje largo: «el resto» y «cancela», no sale" "grep -qE '^l3 cuenta: enviados 0, dijo el resto [1-9].*no lo envió [1-9]' '$E'"
ok "mensaje largo: «espera» de una vez, no sale" "grep -qE '^l4 cuenta: enviados 0,.*no lo envió [1-9]' '$E'"
ok "cinco personas: «sigue» dice el resto y el «sí» le contesta a la pregunta" "grep -qE '^v1 cuenta: partido [1-9][0-9]*, siguió [1-9]' '$E'"
ok "cinco personas: «continúe por favor» dice el resto y el «no» la cierra" "grep -qE '^v2 cuenta: partido [1-9][0-9]*, siguió [1-9]' '$E'"
grep -E '^(l|v)[0-9] (cuenta|tras)' "$E"
ok "Nexa no se reinició sola" "grep -q '^CIERRES de más: 0' '$E'"
grep -aE '^CIERRE' "$E" | head -20
