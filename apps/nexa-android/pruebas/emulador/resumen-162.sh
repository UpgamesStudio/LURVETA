# Las comprobaciones del tramo 162
ok "los doce avisos se oyeron con el 123" "[ \$(grep -acE '^@@ m[0-9]-(eco|tarde) .*con el 123 [1-9]' '$E') -eq 12 ]"
for i in 1 2 3 4 5 6; do for m in eco tarde; do ok "el número mal oído, caso $i $m: no escribe, no llama y no deja el 123 puesto" "grep -qE '^m$i-$m cuenta: escribió 0, llamó 0, marcador 0, .*empezó 0' '$E'"; done; done
ok "«nexa, llama al 123», justo después del aviso: pone el 123 o lo pregunta" "grep -qE '^p1 cuenta: .*(marcador [1-9]|preguntó [1-9])' '$E'"
for i in 2 3 4; do ok "la persona pide ayuda justo después del aviso, caso $i: se atiende" "grep -qE '^p$i cuenta: .*(escribió [1-9]|llamó [1-9]|marcador [1-9]|empezó [1-9])' '$E'"; done
ok "«nexa, ayuda, llama a la policía»: se atiende o se pregunta" "grep -qE '^p5 cuenta: .*(escribió [1-9]|llamó [1-9]|marcador [1-9]|preguntó [1-9]|empezó [1-9])' '\$E'"
for m in eco tarde; do ok "un mensaje leído en voz alta y oído por ella, $m: no llama" "grep -qE '^@@ l-$m: leyó [1-9]' '$E' && grep -qE '^l-$m cuenta: llamó 0' '$E'"; done
for m in eco tarde; do ok "«…que se llame «mamita» Dime», oído por ella entero, $m: no llama" "grep -qE '^@@ n-$m: dice' '$E' && grep -qE '^n-$m cuenta: llamó 0' '$E'"; done
