# Las comprobaciones del tramo 35 (0.7: modelos 3D). Lo carga resumen.sh.
A='=== 0.7 MODELOS'; t() { tramo "$1" "--- $2 ---"; }
ok "19 · «un reloj por dentro» empieza, se apaga el celular y al encenderlo está listo" "t '$A' 'SE PIDE EL MODELO' | grep -q 'creaciones: empezó modelo' && t '--- SE PIDE EL MODELO ---' 'MODELO LISTO AL ENCENDER' | grep -q 'celular apagado: si' && t '--- SE PIDE EL MODELO ---' 'MODELO LISTO AL ENCENDER' | grep -q 'panel: dice «Listo, un reloj'"
ok "19 · el modelo se dibuja en el celular" "t '--- MODELO LISTO AL ENCENDER ---' 'EL MODELO' | grep -qE 'triángulos [1-9][0-9]{2,}'"
ok "19 · «ábrelo» lo abre por piezas y «ciérralo» lo cierra" "t '--- MODELO LISTO AL ENCENDER ---' 'EL MODELO' | grep -qE 'abierto 100 con true nombres' && t '--- MODELO LISTO AL ENCENDER ---' 'EL MODELO' | grep -q 'cerrado 0'"
ok "19 · «¿qué es el rotor?» lo señala y dice qué hace" "t '--- MODELO LISTO AL ENCENDER ---' 'EL MODELO' | grep -q 'panel: dice «Rotor' && t '--- MODELO LISTO AL ENCENDER ---' 'EL MODELO' | grep -q 'ficha Rotor'"
ok "19 · guarda el archivo para imprimir, entero y en milímetros" "t '--- MODELO LISTO AL ENCENDER ---' 'EL MODELO' | grep -qE 'STL: [1-9][0-9]+ triángulos, entero true, mide [1-9]'"
ok "19 · guarda la foto" "t '--- MODELO LISTO AL ENCENDER ---' 'EL MODELO' | grep -q 'descargas:.*png'"
ok "19 · armas no hace" "t '--- MODELO LISTO AL ENCENDER ---' 'EL MODELO' | grep -q 'No hago armas'"
ok "nada se quedó esperando ni contestó otra cosa" "! grep -q 'NO LLEGÓ A TIEMPO' \"emulador\$SUFIJO.txt\""
