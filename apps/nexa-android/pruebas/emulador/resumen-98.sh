# Cada parte es lo que hay entre la marca de antes, sea cual sea, y la suya: el orden depende del día en que se corre
parte() { awk -v t="--- $1 ---" '/^--- .* ---$/{if($0==t){printf "%s",b; exit} b=""; next}{b=b $0 "\n"}' "$E"; }
grep '^fecha ' "$E"
ok "fila 1 y 21: tras reiniciar el celular siguen guardados" "[ \$(parte 'TRAS REINICIAR' | grep -c 'prueba: repite') -ge 2 ] && parte 'TRAS REINICIAR' | grep -q 'día a las 1200, informe a las 1080'"
ok "fila 24: a su hora, con el reloj, pregunta si publica" "parte 'PUBLICAR A SU HORA' | grep -q 'panel: dice «.*¿Publico «Musicor»'"
ok "fila 21: a las 8 de la noche dice tu día sola" "parte 'TU DIA A SU HORA' | grep -q 'panel: dice «Hoy llevas'"
ok "fila 27: el domingo a las 6 da el informe sola" "parte 'INFORME DEL DOMINGO' | grep -q 'panel: dice «Tu mejor día'"
ok "fila 10: la rutina de las 6 baja el brillo sola" "parte 'RUTINA A LAS 6' | grep -q 'paso: Bajé el brillo'"
de98() { local n=0 f d; for f in $(grep "^fecha $1: " "$E" | grep -oE '[0-9]{4}-[0-9]{2}-[0-9]{2}'); do d="${f:5}"; parte "$2 $d" | grep -qi "panel: dice «Recordatorio.*$1" || { echo "no avisó el $d"; return 1; }; n=$((n+1)); done; [ $n -ge 1 ]; }
ok "fila 1: avisa la luz el último día de cada mes, con el 28 de febrero ($(grep '^fecha luz: ' "$E" | grep -oE '[0-9]{2}-[0-9]{2} ' | tr -d '\n'))" "de98 luz LUZ && grep -qE '^fecha luz: [0-9]{4}-02-2[89]' '$E'"
ok "fila 1: avisa lo de railway el 24 de cada mes ($(grep '^fecha railway: ' "$E" | grep -oE '[0-9]{2}-[0-9]{2} ' | tr -d '\n'))" "de98 railway RAILWAY"
grep -E '^(permiso del brillo|sin permiso)' "$E" | cut -c1-420
ok "fila 10: dado en la pantalla de Android, el permiso del brillo aguanta el reinicio" "grep -q '^permiso del brillo, dado en la pantalla: .*allow' '$E' && grep -q '^permiso del brillo, tras reiniciar: .*allow' '$E'"
ok "fila 10: sin el permiso, la rutina no abre la pantalla de ajustes" "grep -q '^permiso del brillo, para la que va sin él: .*deny' '$E' && parte 'RUTINA SIN PERMISO' | grep -q 'automáticas: toca (hora' && grep '^sin permiso, delante: ' '$E' | grep -qv 'settings'"
ok "fila 10: sin el permiso, deja un aviso que dice qué falta" "grep '^sin permiso, avisos de Nexa: ' '$E' | grep -qiE 'brillo|permiso|ajustes del sistema'"
