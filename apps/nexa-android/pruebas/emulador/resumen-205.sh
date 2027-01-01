for x in "b1 la pantalla" "b2 de la noche" "b3 la noche" "b4 en bus" "b5 cada mes" "a1 de la mañana" "n1 el no" "w1 por Business" "w3 por WhatsApp"; do set -- $x; i=$1; shift; ok "«$*» contesta a la primera ($i)" "grep -qE '^$i cuenta: preguntó [1-9].*a la primera [1-9]' '$E'"; done
for i in e1 e2 w2; do ok "pegada a su voz es el eco, y repetida vale ($i)" "grep -qE '^$i cuenta: preguntó [1-9].*con el eco pasó 0, a la primera [1-9]' '$E'"; done
grep -E '^[abenw][0-9] cuenta: ' "$E"
ok "Nexa no se reinició sola" "grep -q '^CIERRES de más: 0' '$E'"
grep -aE '^CIERRE' "$E" | head -20
