# Tramo 72: el número de emergencia que ofrece. Lo que se espera es el del país donde está el celular; en Colombia, 123
t72() { sed -n "/^@@ $1 «/,/^@@ fin $1\$/p" "$E"; }
v72() { ok "$1 $(t72 $1 | head -1 | sed 's/^[^«]*//'): ofrece $2 (dio $(t72 $1 | sed -n 's/^ofrece: //p'))" "t72 $1 | grep -q '^ofrece: $2\$'"; }
for i in 01 02 03 05 06 07 08 13; do v72 $i 123; done; v72 04 911
# Sin SIM ni red no hay cómo saber el país: se apunta lo que da y se mira a mano
for i in 09 10 11 12; do echo "· $i $(t72 $i | head -1 | sed 's/^[^«]*//'): da $(t72 $i | sed -n 's/^ofrece: //p')"; done
