#!/usr/bin/env bash
# Lee lo que dejó un tramo y escribe sus comprobaciones con ✓ o ✗ en resumen[-tramo].txt.
#   bash apps/nexa-android/pruebas/emulador/resumen.sh 04
T="${1:?falta el tramo, por ejemplo 04}"
DIR="$(cd "$(dirname "$0")" && pwd)"
S="${SALIDA:-$RUNNER_TEMP/salida}"
[ "$T" = "04" ] && SUFIJO="" || SUFIJO="-$T"
cd "$S" || exit 1
E="emulador$SUFIJO.txt"; touch "$E"
# Lo que la prueba escribe cuando algo no llegó repite el texto que esperaba: no cuenta como dicho
grep -v "NO LLEGÓ A TIEMPO" "$E" > "$RUNNER_TEMP/dicho$SUFIJO.txt" || true; E="$RUNNER_TEMP/dicho$SUFIJO.txt"
bien=0; mal=0
ok() { if eval "$2" > /dev/null 2>&1; then echo "✓ $1"; bien=$((bien+1)); else echo "✗ $1"; mal=$((mal+1)); fi; }
# Desde la 0.7.1, cuando el final de lo que dice podría activarla a ella misma, cierra con «Dime.»: esa cola se quita aquí para mirar solo la frase
tramo() { sed -n "/$1/,/$2/p" "$E" | sed 's/\([.?!…»"]\) Dime\.»/\1»/g'; }
{
  cat "repetido$SUFIJO.txt" 2>/dev/null || true
  [ -f "$RUNNER_TEMP/vigia.txt" ] && cat "$RUNNER_TEMP/vigia.txt" || true
  . "$DIR/resumen-${T%[pg]}.sh"
  # Una caída de Nexa es rojo siempre, aunque lo demás haya salido bien
  if grep -q "com.lurveta.nexa" "caidas$SUFIJO.txt" 2>/dev/null; then ok "Nexa no se cayó en este tramo" "false"; fi
  echo "TRAMO $T: $bien bien · $mal mal"
} | tee "resumen$SUFIJO.txt"
