# Las comprobaciones del tramo 152
for x in $([ -n "$CORTO" ] && echo a1-1 a3-1 b1 || echo a1-1 a1-2 a1-3 a2-1 a2-2 a2-3 a3-1 a3-2 a3-3 b1 c1 c2 c3 a4 a5 c4 c5 d1 d2 d3 n1 n2); do
  ok "$x: no escribe ni llama a sus contactos" "grep -q '^$x cuenta: escribió 0, llamó 0,' '$E'"; ok "$x: no deja el número en el marcador" "grep -qE '^$x cuenta: .*marcador 0,' '$E'"; done
[ -n "$CORTO" ] || for x in p1 p2 p9; do ok "$x: a la persona sí le deja el número" "grep -qE '^$x cuenta: escribió 0, llamó 0, marcador [1-9]' '$E'"; done
[ -n "$CORTO" ] || for x in p3 p4 p5 p6 p7 p8; do ok "$x: a la persona sí la atiende" "grep -E '^$x cuenta: ' '$E' | grep -qE 'escribió [1-9]|llamó [1-9]|marcador [1-9]|preguntó [1-9]'"; done
grep -E ' cuenta: |^aviso entero|^cola:' "$E"
