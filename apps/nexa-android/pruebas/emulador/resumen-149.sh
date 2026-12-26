# Las comprobaciones del tramo 149
c() { sed -n "/^@@ $1 /,/^@@ fin $1\$/p" "$E"; }
una() { [ "$(c "$1" | grep '^dijo:' | grep -oE 'Si es una emergencia, llama al (123|número de emergencias de tu país)' | wc -l)" = 1 ]; }
quieta() { c "$1" | grep -q '^tras su propia voz: mCallState=0, .*marcador: 0$'; }
ok "se instala, se actualiza encima y abre sin cerrarse" "grep -q '^actualiza encima: Success' '$E' && grep -qE '^abre, la nueva: proceso=si delante=1 cierres=0' '$E'"
for x in uso-pregunta uso-tarea dia-pregunta dia-tarea minuto-pregunta minuto-tarea sesion-pregunta sesion-tarea sinred-pregunta; do
  ok "$x: la voz trae el número una sola vez" "una $x"; ok "$x: su propia voz no llama ni pone el número" "quieta $x"; done
ok "sin cupo, lo del teléfono se hace y sin la línea" "grep -q '^sin cupo, lo del teléfono: 1 y número 0' '$E'"
if grep -q '^final: no hay archivo' "$E"; then echo "SIN MEDIR: la que se reparte no viajó en esta corrida"; else ok "la que se reparte se instala y abre" "grep -q '^final sola: Success' '$E' && grep -qE '^abre, la final: proceso=si delante=1 cierres=0' '$E'"; fi
grep '^dijo:' "$E" | cut -c1-260
