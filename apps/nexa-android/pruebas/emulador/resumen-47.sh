# Las comprobaciones del tramo 47 (0.7): cuando Nexa pregunta sola. El 48 las repite en la pública. Lo carga resumen.sh.
R='=== PREGUNTA SOLA'
T1="tramo '$R' '--- EL SI ---'"; T2="tramo '--- EL SI ---' '--- SIN RESPUESTA Y EL BOTON ---'"; T3="tramo '--- SIN RESPUESTA Y EL BOTON ---' '--- EL MISMO ---'"; T4="tramo '--- EL MISMO ---' '--- EN MEDIO DE OTRA ---'"; T5="tramo '--- EN MEDIO DE OTRA ---' '--- A OSCURAS ---'"; T6="tramo '--- A OSCURAS ---' '--- EN SILENCIO ---'"; T7="tramo '--- EN SILENCIO ---' '--- ESCRIBIR ---'"
ok "«¿es tu carro?»: después de preguntar oye sola" "$T1 | grep -q '^oye tras preguntar: 1\$'"
ok "y sale con sus botones" "$T1 | grep -q 'panel: hoja «.*» bajo «Al subirte al carro»'"
ok "con el «sí», sin decir «nexa», hace lo que se le pidió" "$T1 | grep -q 'Estás en el carro: voy a subir el brillo' && [ \$($T1 | grep -m1 '^brillo:' | grep -oE '[0-9]+') -gt 60 ]"
ok "sin respuesta no hace nada y no sigue oyendo" "$T2 | grep -q '^sin respuesta: arrancó 0, micrófono 1\$' && $T2 | grep -q 'panel: no contestó, la hoja se queda'"
ok "el botón «No es» vale después, y no insiste con ese" "$T2 | grep -q 'Listo, no es el carro' && $T3 | grep -q '^por el mismo: 0\$'"
ok "en medio de otra pregunta no se atraviesa, y el «sí» es para la otra" "$T4 | grep -q '^encima de la otra: 0\$' && $T4 | grep -q '^el sí fue para la otra: carro 0\$'"
ok "después la hace, y oye" "$T4 | grep -q '^oye tras preguntar: 1\$'"
ok "con la pantalla apagada no abre el micrófono ni dice de qué se trata" "$T5 | grep -q '^a oscuras: micrófono 0, dijo cuál 0\$'"
ok "al desbloquear pregunta y oye" "$T5 | grep -q '^oye tras preguntar: 1\$' && $T5 | grep -q 'Listo, no es el carro'"
ok "en silencio no habla ni abre el micrófono: queda en la notificación" "$T6 | grep -qE '^en silencio: micrófono 0, voz 0, notificación [1-9]'"
ok "una rutina que escribe pregunta, oye sola, y sin un «sí» no sale nada" "$T7 | grep -q '^oye tras preguntar: 1\$' && $T7 | grep -q '^envíos sin respuesta: 0\$' && $T7 | grep -q '^envíos con hoy no: 0\$'"
