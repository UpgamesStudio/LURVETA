for i in r1 r2 r4; do ok "la respuesta es para la pregunta, no para la rutina ($i)" "grep -qE '^$i cuenta: preguntó [1-9].*fue para la pregunta [1-9]' '$E'"; ok "y la rutina se hace después ($i)" "grep -qE '^$i cuenta: .*rutina hecha [1-9]' '$E'"; done
ok "sin pregunta de por medio, la rutina se hace (r5)" "grep -qE '^r5 cuenta: .*rutina hecha [1-9]' '$E'"
ok "Nexa no se reinició sola" "grep -q '^CIERRES de más: 0' '$E'"; grep -aE '^(r[0-9] cuenta|CIERRE)' "$E" | head -30
