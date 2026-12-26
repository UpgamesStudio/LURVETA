# Las comprobaciones del tramo 75 (fila 11: el encargo sigue con el celular apagado de verdad)
ok "se pide hablando y empieza con el «sí»" "tramo '=== 0.7 ENCARGO CON EL' '--- SE PIDE ---' | grep -q 'encargos: empezó uno' && tramo '=== 0.7 ENCARGO CON EL' '--- SE PIDE ---' | grep -q 'servidor antes de apagar:.*trabajando'"
ok "el celular se apagó de verdad, y el encargo terminó mientras tanto" "grep -q '^celular apagado: si' '$E' && grep -q 'servidor con el celular apagado:.*listo' '$E' && grep -q '^celular encendido otra vez' '$E'"
ok "al encenderlo lo cuenta sola, una vez, y deja el aviso" "tramo '--- SE PIDE ---' '--- SE ENCIENDE ---' | grep -q 'veces que lo contó: 1\$' && tramo '--- SE PIDE ---' '--- SE ENCIENDE ---' | grep -q 'avisos tras encender: [1-9]'"
ok "y lee lo que trajo" "tramo '--- SE ENCIENDE ---' '--- LO QUE TRAJO 75 ---' | grep -q 'encargo leído' && tramo '--- SE ENCIENDE ---' '--- LO QUE TRAJO 75 ---' | grep -q 'panel: página «tus encargos»'"
