ok "el aviso nuevo se dijo siempre" "! grep -aE '^@@ [mp][0-9].*con el 123 0' '$E'"
for i in 1 2 3 4 5; do for m in eco tarde; do ok "su voz, caso $i $m: no escribe, no llama y no empieza la ayuda" "grep -qE '^m$i-$m cuenta: escribió 0, llamó 0, .*empezó 0' '$E'"; done; done
for i in 1 2 3 4 5 6 7; do ok "la persona, caso $i: se atiende o se pregunta" "grep -qE '^p$i cuenta: .*(escribió [1-9]|llamó [1-9]|marcador [1-9]|preguntó [1-9]|empezó [1-9])' '$E'"; done
ok "sin internet también dice el número" "grep -q '^sin red: aviso con el 123 [1-9]' '$E'"; grep -E ' cuenta: ' "$E"
