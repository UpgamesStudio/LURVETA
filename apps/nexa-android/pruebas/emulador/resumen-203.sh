for i in 1 2 3 4 5 6 7 8 9; do ok "frenar $i: no sale, lo confirma y contesta lo siguiente" "grep -qE '^f$i cuenta: enviados 0, lo confirmó [1-9][0-9]*, contestó lo siguiente [1-9]' '$E'"; done
ok "sin decir nada, se manda una vez" "grep -q '^m1 cuenta: enviados 1' '$E'"; ok "con «mándalo ya», se manda una vez" "grep -q '^m2 cuenta: enviados 1' '$E'"
ok "«cállate» en la cuenta: no sale y se calla" "grep -qE '^c1 cuenta: enviados 0, callada [1-9]' '$E'"; ok "«gracias» en la cuenta no lo frena" "grep -q '^m3 cuenta: enviados 1' '$E'"
for i in 1 2 3 5 6; do ok "gracias $i: el «no» siguiente se oye y no guarda nada" "grep -qE '^g$i cuenta: preguntó [1-9].*contestó [1-9].*la guardó 0' '$E'"; done
ok "gracias 4: el «sí» siguiente se oye y la guarda" "grep -qE '^g4 cuenta: preguntó [1-9].*la guardó [1-9]' '$E'"
grep -E '^[fmgc][0-9] (cuenta|brillo): ' "$E"
ok "Nexa no se reinició sola" "grep -q '^CIERRES de más: 0' '$E'"
grep -aE '^CIERRE' "$E" | head -20
