# Las comprobaciones del tramo 91 (el micrófono se queda quieto y la nota de la llamada se va). Lo carga resumen.sh.
num() { grep -m1 -oE "$1" "$E" | grep -oE '[0-9]+$'; }
ok "al encender, abre el micrófono una vez y se queda" "[ \$(num '^aperturas al empezar: [0-9]+') -eq 1 ]"
ok "con la accesibilidad apagada suelta el micrófono y no lo vuelve a abrir" "grep -qE '^con la accesibilidad apagada: suelta=[1-9][0-9]* abre=0' '$E'"
ok "Android cierra y abre el servicio tres veces con la app viva: el micrófono no parpadea (como mucho una apertura en 40 s, y nadie se lo quita)" "grep -qE '^misma app: si · aperturas en 40 s: [01] · se lo quitan: 0' '$E'"
ok "…y sigue oyendo" "tramo '--- ABIERTA OTRA VEZ ---' '--- QUIETO ---' | grep -q 'con micrófono=true'"
ok "sin la accesibilidad el micrófono ni se abre, tampoco con el dictado de Google, y no queda el aviso «Nexa te escucha»" "grep -qE '^sin accesibilidad: abre=0 dictado=0 lo sabe=[1-9][0-9]* aviso=0' '$E'"
for l in bloqueado desbloqueado; do
  ok "$l: dice «no» y la llamada se rechaza" "grep -q '^$l: mCallState=0' '$E'"
  ok "$l: «Listo, no contesté.» se quita solo" "[ \$(num '^$l: ventanas antes [0-9]+') -ge \$(num '^$l: ventanas antes [0-9]+, después [0-9]+') ]"
done
