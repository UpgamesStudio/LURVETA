# Las comprobaciones del tramo 118: las del 18 que tocan esos pasos
grep '^marca de invitado' "$E"
abre_de_verdad() { local x; x=$(grep "^AL DECIRLO, $1: " "$E" | tail -n 1); echo "$x" | grep -q ': \[[^]]' || return 1; echo "$x" | grep -q '\[[^]]*Abrí' || return 0; echo "$x" | grep -q ' título=si ' && [ "$(echo "$x" | grep -o 'pintado=[0-9]*' | cut -d= -f2)" -ge 2 ]; }
dijo() { grep "^AL DECIRLO, $1: " "$E" | grep -q '\[[^]]*Abrí'; }
carg() { grep "^cargando, $1: " "$E" | sed -E 's/.*: ([0-9]+) veces, la primera a los ([0-9.-]+) s.*/\1 \2/'; }
grep -E '^(pedida|AL DECIRLO|cargando,|después de decirlo|la otra pestaña|la publicación cargó|dirección que|paquetes que)' "$E" | cut -c1-360
ok "«Abrí» la primera vez, con los avisos de Chrome: solo si la publicación se ve" "abre_de_verdad primera"
ok "con la página en blanco nunca dice «Abrí»" "abre_de_verdad cortada && ! dijo cortada && grep -q '^cargando, cortada: .*Abrí: 0 veces' '$E' && grep -qE '^paquetes que no salieron .cortada.: [1-9]' '$E'"
ok "sin cargar, dice «Todavía está cargando» a los seis segundos y medio, una sola vez" "carg cortada | awk '{exit !(\$1==1 && \$2>=5.5 && \$2<=9)}'"
ok "con la página lenta no dice «Abrí» antes de que se vea, y lo de cargando no lo repite" "abre_de_verdad lenta && grep -qE '^paquetes que no salieron .lenta.: [1-9]' '$E' && carg lenta | awk '{exit !(\$1<=1)}'"
if grep -q '^la publicación cargó en este Android: si' "$E"; then ok "con la publicación a la vista sí dice «Abrí»" "abre_de_verdad cargada1 && abre_de_verdad cargada2 && dijo cargada1 && dijo cargada2"
else echo "SIN MEDIR: «Abrí» con la publicación a la vista; en este Android no terminó de cargar"; fi
ok "una publicación que no existe: dice que no la ve, y nunca «Abrí»" "abre_de_verdad inexistente && ! dijo inexistente && grep -q '^cargando, inexistente: .*Abrí: 0 veces' '$E' && grep '^AL DECIRLO, inexistente' '$E' | grep -qiE '\[[^]]*(no (la )?(veo|encuentr|carg|aparec|est[aá])|todavía)'"
ok "@ana_99 se lee completo en la pantalla, con su raya baja" "grep '^en la pantalla: ' '$E' | grep -q '@ana_99' && ! grep '^en la pantalla: ' '$E' | grep -qiE 'ana ?99'"
ok "la página que abrió es la que pidió" "grep -q '^dirección que abrió: lurveta.com/?id=699768c930ddf46b1304e6fc en ChromeTabbedActivity' '$E'"
