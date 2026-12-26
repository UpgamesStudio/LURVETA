# Las comprobaciones del tramo 65 (0.7, los planes no estorban). En la versión de él no hay planes: todo se hace y nada se ofrece. Lo carga resumen.sh.
PUB=0; [ "$T" = 66 ] && PUB=1
n() { grep -m1 "^$1" "$E" | grep -oE "$2 [0-9]+" | grep -oE '[0-9]+$'; }
apagado() { [ "$(tramo "$1 ---" "$2 ---" | grep -m1 '^brillo tras conectar' | grep -oE '[0-9]+')" -lt 200 ]; }   # la rutina bajó el brillo
ok "en una emergencia no se ofrece ningún plan, y sigue" "grep -q '^en la emergencia: ofertas 0,.*canceladas 0\$' '$E'"
ok "leyendo un chat no se ofrece ningún plan" "grep -q '^leyendo: ofertas 0,' '$E'"
[ $PUB = 1 ] && ok "en los dos sitios dice «Ahora no puedo cambiar eso»" "[ \$(n 'en la emergencia' 'ahora no') -ge 3 ] && [ \$(n 'leyendo' 'ahora no') -ge 1 ] && tramo 'LOS PLANES NO' 'EMERGENCIA ---' | grep -q 'panel: dice «Ahora no puedo cambiar eso'"
ok "con el plan al día la rutina arranca sola" "apagado 'LEYENDO UN CHAT' 'CON EL PLAN AL DIA'"
ok "si el servidor no contesta, sigue, y no dice que terminó" "apagado 'CON EL PLAN AL DIA' 'SIN SERVIDOR' && grep -q '^avisos sin internet: 0\$' '$E'"
if [ $PUB = 1 ]; then
  ok "vencido: no la hace, y lo dice" "! apagado 'SIN SERVIDOR' 'VENCIDO' && grep -q '^avisos la primera vez: 1\$' '$E'"
  ok "vencido: la segunda vez tampoco la hace, y ya no lo repite" "! apagado 'VENCIDO' 'VENCIDO OTRA VEZ' && grep -q '^avisos la segunda vez: 0\$' '$E'"
  ok "al preguntar por ellas dice que están en pausa" "tramo 'VENCIDO OTRA VEZ ---' 'MIS RUTINAS ---' | grep -q 'panel: dice .*en pausa'"
else
  ok "en la de él el plan no cuenta: la sigue haciendo y no avisa nada" "apagado 'SIN SERVIDOR' 'VENCIDO' && apagado 'VENCIDO' 'VENCIDO OTRA VEZ' && grep -q '^avisos la primera vez: 0\$' '$E' && grep -q '^avisos la segunda vez: 0\$' '$E'"
fi
ok "la rutina sigue guardada" "tramo 'SIN SERVIDOR ---' 'VENCIDO ---' | grep -q 'prueba: automáticas=1'"
ok "al renovar vuelve sola" "apagado 'MIS RUTINAS' 'RENOVADO'"
