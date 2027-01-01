# Las comprobaciones de los tramos 390 a 399. Cada «MAL ·» sale aquí tal cual
grep -E '^ *(MAL|SIN COMPROBAR) ·|^TOTAL' "$E" | cut -c1-260
Z=$(grep -oE 'VISTA: [0-9]+ bien · [0-9]+ mal' "$E" | tail -n 1); echo "${Z:-no llegó al final}"
ok "llegó al final" "grep -q 'FIN MIRADA' '$E' && [ -n '$Z' ]"
ok "todas sus comprobaciones pasan" "echo '$Z' | grep -qE 'VISTA: [1-9][0-9]* bien · 0 mal'"
ok "nada quedó sin comprobar" "! grep -q 'SIN COMPROBAR' '$E'"
case "$T" in 391*) ok "hizo las 60 capturas" "grep -qE '^TOTAL · capturas pedidas (6[0-9]|[7-9][0-9])' '$E'";; esac
