. "$DIR/resumen-frases.sh"
while read -r l; do
  c="$(echo "$l" | sed -E 's/^en Android ([A-Za-z]+):.*/\1/')"
  if echo "$l" | grep -q 'salida=0' && ! echo "$l" | grep -qE ' [1-9][0-9]* mal|Exception|Error'; then echo "✓ texto en Android, $c: $(echo "$l" | grep -oE '[0-9]+ bien|[0-9]+ de [0-9]+' | tr '\n' ' ')"; bien=$((bien+1)); else echo "✗ texto en Android, $l"; mal=$((mal+1)); fi
done < <(grep '^en Android ' "$E")
resume9 a.txt
