# Las comprobaciones del tramo 91 (fila 10: la rutina que toca mientras Nexa habla)
grep -E '^(audífonos|se los quitó|recuerda|a una hora|reloj)' "$E"
ok "Nexa estuvo ocupada de verdad más de 40 segundos en los cuatro casos, y la rutina no la interrumpió" "[ \$(grep -cE ', ocupada: (4[0-9]|5[0-9]) s; durante ese rato, la rutina: hecha 0, brillo 200' '$E') -eq 4 ]"
hecha91() { grep -qE "^$1, al terminar: veces 1, " "$E" || grep -E "^$1, al terminar: veces 0, " "$E" | grep -qiE "$2"; }
ok "los audífonos: al terminar baja el brillo una vez, o deja un aviso que dice qué faltó" "hecha91 'audífonos' 'avisos: .*brillo'"
ok "se quitó los audífonos antes: no la hace callada" "grep -q '^se los quitó, al terminar: brillo 200' '$E' && grep '^se los quitó, al terminar' '$E' | grep -qi 'avisos: .*brillo'"
ok "la que recuerda: al terminar lo dice una vez, o queda en un aviso" "hecha91 'recuerda' 'avisos: .*agua'"
ok "a una hora: al terminar baja el brillo una vez, o deja un aviso" "hecha91 'a una hora' 'avisos: .*brillo'"
