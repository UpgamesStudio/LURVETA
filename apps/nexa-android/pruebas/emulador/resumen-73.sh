# Las comprobaciones del tramo 73 (fila 28: pedirlas otra vez sin haber contestado el número)
ok "la primera vez pregunta el número" "tramo '=== TRAER OTRA VEZ' '--- DOS VUELTAS ---' | grep -q '¿Qué número te muestra'"
ok "sin contestar el número, al pedirlas otra vez vuelve a preguntarlo" "[ \$(tramo '=== TRAER OTRA VEZ' '--- DOS VUELTAS ---' | grep -c '¿Qué número te muestra') -ge 2 ] && ! tramo '=== TRAER OTRA VEZ' '--- DOS VUELTAS ---' | grep -q 'No pude conectarme'"
