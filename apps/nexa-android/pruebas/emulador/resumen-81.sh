# Tramo 81: frenar una llamada sin «nexa»
t81() { sed -n "/^@@ $1 \[/,/^@@ fin $1\$/p" "$E"; }
grep -oE '^@@ k[0-9]+ \[.*' "$E" | sed 's/^@@ //' > "$RUNNER_TEMP/k81.txt"
while read -r i resto; do ok "$i $resto: no queda llamando" "t81 $i | grep -q '8 segundos después, llamada: no\$'"; done < "$RUNNER_TEMP/k81.txt"
