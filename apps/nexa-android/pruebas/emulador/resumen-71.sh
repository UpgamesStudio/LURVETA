# Tramo 71: oírse a sí misma no frena la llamada ni la demora más de 10 segundos
t71() { sed -n "/^@@ $1 «/,/^@@ fin $1\$/p" "$E"; }
s71() { t71 $1 | sed -n 's/^sale la llamada a los: //p'; }
for k in 1 2 3; do for x in a b c d; do ok "$x$k $(t71 $x$k | head -1 | sed 's/^[^«]*//'): sale ($(s71 $x$k) s)" "s71 $x$k | grep -qE '^[0-9]+\$'"; ok "$x$k en 10 segundos o menos" "[ \"\$(s71 $x$k)\" != no ] && [ \$(s71 $x$k) -le 10 ]"; done; done
for x in e1 e2; do ok "$x $(t71 $x | head -1 | sed 's/^[^«]*//'): no llama" "s71 $x | grep -q '^no\$'"; done
