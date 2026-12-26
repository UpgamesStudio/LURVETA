# Tramo 75 (fila 11, versión de Jhonatan): el encargo termina con el celular apagado de verdad y al encender avisa una sola vez
S0() { tramo '=== SIN ENCARGO ===' '--- SIN ENCARGO ---'; }; S1() { tramo '=== TERMINA APAGADO ===' '--- SE ENCIENDE ---'; }; S2() { tramo '=== ABRE LA APP ===' '--- LO QUE TRAJO 75 ---'; }; S3() { tramo '=== SEGUNDA VEZ ===' '--- FIN 75 ---'; }
ok "MIDE: el celular se apagó de verdad las tres veces y volvió" "[ \$(grep -c '^celular apagado: si' '$E') = 3 ] && [ \$(grep -c '^celular encendido otra vez' '$E') = 3 ] && ! grep -q 'NO VOLVIÓ A ENCENDER' '$E'"
ok "MIDE: al apagarse el encargo seguía andando" "S1 | grep 'servidor recién apagado' | grep -q trabajando"
ok "MIDE: terminó con el celular todavía apagado" "S1 | grep 'aún apagado (apagado)' | grep -q listo"
ok "sin encargo, al encender no avisa ni dice nada" "S0 | grep -q 'sin encargo, 45 segundos después: avisos puestos 0 · la app avisó 0 · lo dijo 0'"
ok "se pide hablando y empieza con el «sí»" "tramo '=== SE PIDE ===' '--- SE PIDE ---' | grep -q 'encargos: empezó uno'"
ok "al encender sale el aviso, uno" "S1 | grep '40 segundos después' | grep -q 'avisos puestos 1 · la app avisó 1 '"
ok "al encender lo dice, una vez" "S1 | grep '40 segundos después' | grep -q 'lo dijo 1 '"
ok "sin abrir la app: delante no está la pantalla de Nexa" "S1 | grep 'sin tocar nada' | grep -q delante && ! S1 | grep -E 'sin tocar nada|40 segundos después' | grep -q 'delante com.lurveta'"
ok "abrir la app no vuelve a avisar" "S2 | grep 'con la app abierta' | grep -q 'la app avisó 1 · lo dijo 1 '"
ok "aparece con su resultado: la tabla y la lectura" "S2 | grep -q 'panel: página «tus encargos»' && S2 | grep -q 'encargo leído'"
ok "encenderlo otra vez no vuelve a avisar" "S3 | grep 'encendido otra vez, 60' | grep -q 'la app avisó 0 · lo dijo 0 '"
ok "y el encargo sigue ahí con lo que trajo" "S3 | grep -q 'panel: página «tus encargos»'"
