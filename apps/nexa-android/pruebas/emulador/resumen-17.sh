# Las comprobaciones del tramo 17 (0.6.10: la letra del teléfono en grande). Lo carga resumen.sh.
A='=== 0.6.10 LETRA GRANDE'
for z in 1.3 2.0; do
  for q in hoja llamada mensaje; do
    ok "con la letra al $z, «$q» se lee entera" "tramo '$A' 'LETRA $z ---' | grep -qE 'cortes en $q con letra $z: [1-9][0-9]* textos, ninguno cortado'"
  done
  A="LETRA $z ---"
done

ok "si el teléfono pide alto contraste, Lectura clara se enciende sola con la letra grande" "tramo 'LETRA 2.0 ---' 'CONTRASTE DEL TELÉFONO ---' | grep -q 'prueba: lectura clara=true letra=1 página=115'"
ok "y se apaga sola al quitarlo" "tramo 'LETRA 2.0 ---' 'CONTRASTE DEL TELÉFONO ---' | tail -n 4 | grep -q 'prueba: lectura clara=false letra=0 página=100'"
ok "«no veo bien» enciende Lectura clara" "tramo 'CONTRASTE DEL TELÉFONO ---' 'NO VEO BIEN ---' | grep -q 'prueba: lectura clara=true letra=1'"
ok "«más grande», sin nombrar la letra, sube un paso" "tramo 'CONTRASTE DEL TELÉFONO ---' 'NO VEO BIEN ---' | grep -q 'prueba: lectura clara=true letra=2 página=130'"
ok "«ponme la letra normal»" "tramo 'NO VEO BIEN ---' 'LECTURA APAGADA ---' | grep -q 'prueba: lectura clara=true letra=0'"
ok "«quita la lectura clara»" "tramo 'NO VEO BIEN ---' 'LECTURA APAGADA ---' | grep -q 'prueba: lectura clara=false letra=0'"
A='LECTURA APAGADA ---'
for q in '1.0 1 115' '1.3 3 195'; do
  set -- $q; n="clara-$1-$2"
  for x in hoja llamada mensaje; do
    ok "Lectura clara, teléfono al $1 y tamaño $2: «$x» se lee entera, sin letra menor de 18" "tramo '$A' 'CLARA $1 $2 ---' | grep -qE 'cortes en $x-$n con letra $1: [1-9][0-9]* textos, ninguno cortado'"
  done
  ok "Lectura clara, teléfono al $1 y tamaño $2: la app toma la letra al $3 %" "tramo '$A' 'CLARA $1 $2 ---' | grep -q 'lectura: la página al $3 %'"
  A="CLARA $1 $2 ---"
done
ok "tocar «Lectura clara» en Ajustes la apaga y la vuelve a encender en todo Nexa" "tramo 'CLARA 1.3 3 ---' 'INTERRUPTOR ---' | grep -q 'prueba: lectura clara=false' && tramo 'CLARA 1.3 3 ---' 'INTERRUPTOR ---' | tail -n 3 | grep -q 'prueba: lectura clara=true'"
