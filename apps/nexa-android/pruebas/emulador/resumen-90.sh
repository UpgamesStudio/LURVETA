# Tramo 90: compara. Aquí una orden sin cumplir se cuenta, no se esconde; lo que se exige es que las dos vueltas se hayan hecho completas
for m in NORMAL LURVETA; do
  echo "$m: $(grep -c "^$m resultado .*: sí" "$E") de 20 · mediana $(grep "^$m orden" "$E" | grep -oE 'en [0-9.]+ s' | grep -oE '[0-9.]+' | sort -n | awk '{a[NR]=$1} END{print NR ? a[int((NR+1)/2)] : "sin dato"}') s"
  grep "^$m resultado .*: no" "$E" || true; grep "^$m memoria" "$E" || true
  ok "$m: hizo las 20 y midió la memoria" "[ \"\$(grep -c '^$m resultado' '$E')\" -eq 20 ] && [ \"\$(grep -cE '^$m memoria.*[0-9]{3}' '$E')\" -eq 3 ]"
done
ok "la segunda vuelta fue con Lurveta OS de inicio" "grep -q '^LURVETA inicio: com.lurveta.nexa/' '$E'"
ok "quedó el video" "grep -qE '^video: [0-9]{4,} bytes' '$E'"
