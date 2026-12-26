# Las comprobaciones del tramo 27 (0.7, lámina 15-4: las mismas rutinas en varios celulares). Lo carga resumen.sh.
R7='=== 0.7 RUTINAS EN VARIOS CELULARES'
ok "sin rutinas lo dice, y no empieza nada" "tramo '$R7' '--- LAS PASA ---' | grep -q 'Todavía no tienes rutinas para pasar'"
ok "los dos celulares sacan el mismo número" "tramo '$R7' '--- LAS PASA ---' | grep -q 'los dos muestran el mismo: 1\$'"
ok "antes de «pasarlas» el otro no puede leer nada" "tramo '$R7' '--- LAS PASA ---' | grep -q 'antes de «pasarlas»: {\"rutinas\":-1'"
ok "con «pasarlas» llegan, sin teléfonos ni direcciones" "tramo '$R7' '--- LAS PASA ---' | grep -q 'en el otro: {\"rutinas\":2,.*Celular del trabajo.*\"suena\":\"app\",\"privado\":false'"
ok "siguen sonando aquí" "tramo '$R7' '--- LAS PASA ---' | grep -q 'prueba: pase unido, rutinas 2, celulares 2, .*suenan aquí'"
ok "lo que cambia en el otro llega aquí" "tramo '--- LAS PASA ---' '--- AL DIA ---' | grep -q 'apagadas desde el otro: 1'"
ok "suenan en uno solo: allá sí, aquí en pausa" "tramo '--- LAS PASA ---' '--- AL DIA ---' | grep -q 'quién suena: .*\"suena\":\"otro\"' && tramo '--- LAS PASA ---' '--- AL DIA ---' | grep -q 'prueba: pase unido, .*en pausa'"
ok "«deja de pasar mis rutinas» las borra de Lurveta y aquí quedan" "tramo '--- LAS PASA ---' '--- AL DIA ---' | grep -q 'pase: soltado' && tramo '--- LAS PASA ---' '--- AL DIA ---' | grep -q 'prueba: pase solo, rutinas 2'"
ok "si alguien cambia las llaves en medio, no sigue" "tramo '--- AL DIA ---' '--- LAS TRAE ---' | grep -q 'pase: lo que mostró no es lo que había prometido' && tramo '--- AL DIA ---' '--- LAS TRAE ---' | grep -q 'Algo no cuadra'"
ok "con otro número, a la segunda no trae nada" "tramo '--- AL DIA ---' '--- LAS TRAE ---' | grep -q 'El número no coincide, así que no traje nada' && tramo '--- AL DIA ---' '--- LAS TRAE ---' | grep -q 'prueba: pase solo, rutinas 0'"
ok "con el número bueno llegan, en pausa, y dice qué falta aquí" "tramo '--- AL DIA ---' '--- LAS TRAE ---' | grep -q 'Tienes 2 rutinas en 2 celulares. Aquí están guardadas, en pausa: suenan en otro. Falta decirme dónde queda «la casa» y quién es «Nati»' && tramo '--- AL DIA ---' '--- LAS TRAE ---' | grep -q 'prueba: pase unido, rutinas 2, celulares 2, .*en pausa'"
ok "el servidor no pudo leer ninguno de los bloques, y nada queda en el registro" "tramo '--- LAS TRAE ---' '--- LO QUE VE EL SERVIDOR ---' | grep -qE 'alcanzó a leer: 0 de [1-9]' && tramo '--- LAS TRAE ---' '--- LO QUE VE EL SERVIDOR ---' | grep -q 'en el registro: 0'"
