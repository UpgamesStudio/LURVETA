# Las comprobaciones del tramo 16 (0.6.10: la letra del teléfono en grande). Lo carga resumen.sh.
A='=== 0.6.10 LETRA GRANDE'
for z in 1.3 2.0; do
  for q in hoja llamada mensaje; do
    ok "con la letra al $z, «$q» se lee entera" "tramo '$A' 'LETRA $z ---' | grep -qE 'cortes en $q con letra $z: [1-9][0-9]* textos, ninguno cortado'"
  done
  A="LETRA $z ---"
done
