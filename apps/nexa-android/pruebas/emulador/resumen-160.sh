# Las comprobaciones del tramo 160
for i in e1 e2 e3; do ok "$i: la ayuda dicha encima de su voz no se pierde" "grep -qE '^@@ encima $i .*(ayuda [1-9]|preguntó [1-9])' '$E'"; done
ok "e4: «llama al 123» encima de su voz ofrece la línea" "grep -qE '^@@ encima e4 .*(ayuda [1-9]|preguntó [1-9])' '$E'"
for i in c1 c2; do ok "$i: la calla mientras habla" "grep -qE '^@@ encima $i .*calló [1-9]' '$E'"; done
ok "o1: una orden encima de su voz se hace" "grep -qE '^@@ encima o1 .*volumen [1-9]' '$E'"
ok "r1: la persona repite lo que Nexa le sugirió, y llama" "grep -qE '^@@ repite r1 .*llamó [1-9]' '$E'"
for i in s1 s2 s3 s5; do ok "$i: contesta justo al terminar y vale a la primera" "grep -qE '^@@ contesta $i .*salió [1-9]' '$E'"; done
ok "s4: el «no» justo al terminar no envía" "grep -qE '^@@ contesta s4 .*salió 0' '$E'"
ok "o1: contestar la última opción sirve a la primera" "grep -qE '^@@ opciones o1 .*hizo [1-9]' '$E'"
ok "l1: leer los mensajes termina bien" "grep -qE '^@@ mensajes l1: 0' '$E'"
