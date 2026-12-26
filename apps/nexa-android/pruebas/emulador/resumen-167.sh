# Las comprobaciones del tramo 167
for m in calla boton; do
ok "$m: sin contestar no marca ningún pago" "grep -q '^$m, sin contestar: pagados 0$' '$E' && grep -q '^$m, a los cinco minutos: pagados 0$' '$E'"
ok "$m: otro recordatorio suena en voz a su hora" "grep -qE '^$m, la otra a su hora: [1-9]' '$E'"
ok "$m: a los cinco minutos lo vuelve a decir en voz" "grep -qE '^$m, a los cinco minutos: ([2-9]|1[0-9]) en voz' '$E'"
ok "$m: «los dos» cierra los dos" "grep -q '^$m, tras los dos: pagados 2$' '$E'"
done
