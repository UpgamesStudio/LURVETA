for t in 'PARA TU' 'PARA USTED' 'PARA MAS' 'PARA DEJE'; do
  l="$(grep "^$t, después de" "$E")"
  if ! tramo '=== DEJA' "--- $t ---" | grep -q 'antes de pedirlo contestó: [1-9]'; then echo "✗ $l: no se pudo encender antes, no vale"; mal=$((mal+1)); continue; fi
  if echo "$l" | grep -q 'contestó: 0$'; then echo "✓ $l"; bien=$((bien+1)); else echo "✗ siguió contestando → $l"; mal=$((mal+1)); fi
done
. "$DIR/resumen-frases.sh"; resume9 e.txt
