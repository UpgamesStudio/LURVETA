# Las comprobaciones del tramo 83 (fila 26: el pendiente que tomó un hueco sigue en la lista)
ok "propone el carro y la portada, cada uno en su hueco" "tramo '--- EMPIEZA ---' '--- ACEPTA ---' | grep 'panel: dice «Hoy tienes' | grep 'lavar el carro' | grep -q 'entregar la portada'"
ok "con el «sí» guarda los dos" "tramo '--- EMPIEZA ---' '--- ACEPTA ---' | grep -q 'prueba: día pendientes 0, plan 2 cosas'"
ok "al mostrar el día aceptado salen el carro y la portada" "tramo '--- ACEPTA ---' '--- SIGUE EN LA LISTA ---' | grep 'panel: dice' | grep 'lavar el carro' | grep -q 'entregar la portada'"
