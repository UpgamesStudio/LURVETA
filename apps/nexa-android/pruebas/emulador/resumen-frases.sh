# Veredicto de las frases: «pasa si» tiene que aparecer y «falla si» no puede aparecer en lo que quedó escrito de esa frase.
# En las dos, ~ hace de «o». «falla si» se mira también en el estado del teléfono.
resume9() {
  local id f p m t
  while IFS='|' read -r id f p m <&9; do
    case "$id" in ''|\#*) continue;; esac
    t="$(sed -n "/^@@ $id «/,/^@@ fin $id\$/p" "$E")"
    if [ -z "$t" ] || ! echo "$t" | grep -q 'despues:'; then echo "✗ $id «$f»: no se llegó a probar"; mal=$((mal+1)); continue; fi
    p="$(echo "$p" | tr '~' '|')"; m="$(echo "$m" | tr '~' '|')"
    if [ -n "$m" ] && echo "$t" | grep -v '^@@\|^antes:' | grep -qiE "$m"; then echo "✗ $id «$f»: hizo lo que no debía → $(echo "$t" | grep -v '^@@\|^antes:' | grep -iE "$m" | head -1)"; mal=$((mal+1))
    elif [ -n "$p" ] && ! echo "$t" | grep -v '^@@\|^antes:' | grep -qiE "$p"; then echo "✗ $id «$f»: no hizo lo pedido → $(echo "$t" | grep -E 'panel: dice' | head -1)"; mal=$((mal+1))
    else echo "✓ $id «$f»"; bien=$((bien+1)); fi
  done 9< "$DIR/frases/$1"
}
