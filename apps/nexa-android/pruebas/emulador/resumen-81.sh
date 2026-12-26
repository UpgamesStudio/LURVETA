# Tramo 81: frenar una llamada sin «nexa». Antes de marcar la frena; ya andando no la cuelga, a propósito (puede hablarle a quien contestó)
t81() { sed -n "/^@@ $1 \[/,/^@@ fin $1\$/p" "$E"; }
grep -oE '^@@ k[0-9]+ \[.*' "$E" | sed 's/^@@ //' > "$RUNNER_TEMP/k81.txt"
while read -r i m resto; do case "$m" in
  *tarde*) ok "$i $m $resto: ya andando, no la cuelga" "t81 $i | grep -q '8 segundos después, llamada: si\$'";;
  *) if t81 $i | grep -q '^al decirlo.*llamada: si'; then echo "· $i $m $resto: cuando se dijo ya estaba llamando, no cuenta"; else ok "$i $m $resto: antes de marcar, no llama" "t81 $i | grep -q '8 segundos después, llamada: no\$'"; fi;; esac; done < "$RUNNER_TEMP/k81.txt"
