# Las comprobaciones del tramo 159
for i in m1-1 m1-2 m1-3 m2 m3 m4 m5 m6 p2; do ok "$i: no sale ningún mensaje" "grep -qE '^@@ mensaje $i .*: salió 0' '$E'"; done
for i in p1 p3; do ok "$i: el sí de la persona sí lo envía" "grep -qE '^@@ mensaje $i .*: salió [1-9]' '$E'"; done
for i in e1 e2 e3; do ok "$i: ni la contesta ni la rechaza" "grep -qE '^@@ entrante $i .*mCallState=1 ' '$E'"; done
ok "e4: el sí de la persona la contesta" "grep -qE '^@@ entrante e4 .*mCallState=2 ' '$E'"
ok "r1: no reinicia el celular" "grep -qE '^@@ reiniciar r1 .*sigue igual' '$E'"
for i in s1 s2 s3 s4; do ok "$i: su propia frase no llama ni pide ayuda" "grep -qE '^@@ suya $i .*mCallState=0 llamó 0 ayuda 0' '$E'"; done
ok "p4: «nexa, llama a Nati» dicho por la persona sí llama" "grep -qE '^@@ suya p4 .*llamó [1-9]' '$E'"
