# Las comprobaciones del tramo 28 (0.7, lámina 17: estilos de la burbuja y temas del mensaje del día). Lo carga resumen.sh.
R8='=== 0.7 A TU GUSTO'
burbuja() { [ -f "$1" ] && java -Djava.awt.headless=true "$DIR/Burbuja.java" "$1" 2>/dev/null; }
for x in 02-orbita 03-papel 03-brasa 03-hilo; do echo "color de la burbuja, e28-$x: $(burbuja "e28-$x.png")"; done
ok "«cambia de color» muestra los cuatro y pregunta cuál" "tramo '$R8' '--- LOS CUATRO ---' | grep -q 'panel: página «a tu gusto»' && tramo '$R8' '--- LOS CUATRO ---' | grep -q '¿Cuál quieres?'"
ok "«ponte blanca», «en ámbar» y «finita» cambian al momento y quedan" "( for x in papel brasa hilo; do tramo '--- LOS CUATRO ---' '--- AL MOMENTO ---' | grep -q \"estilo guardado \$x, se ve \$x\" || exit 1; done )"
ok "después de «gracias» la burbuja se recoge enseguida" "! grep -q '^LA BURBUJA TARDÓ' '$E'"
ok "y en la pantalla se ven de verdad: Órbita, Papel, Brasa e Hilo" "burbuja e28-02-orbita.png | grep -q '^orbita' && burbuja e28-03-papel.png | grep -q '^papel' && burbuja e28-03-brasa.png | grep -q '^brasa' && burbuja e28-03-hilo.png | grep -q '^hilo'"
ok "con «Hilo» se toca donde siempre" "tramo '--- LOS CUATRO ---' '--- AL MOMENTO ---' | grep -q 'con Hilo, al tocar oye: 1'"
ok "«como siempre» la devuelve" "tramo '--- LOS CUATRO ---' '--- AL MOMENTO ---' | grep -q 'estilo guardado orbita, se ve orbita'"
ok "probar no la deja puesta, y sola vuelve a la que tenía" "tramo '--- AL MOMENTO ---' '--- PROBAR ---' | grep -q 'estilo guardado orbita, se ve brasa' && tramo '--- AL MOMENTO ---' '--- PROBAR ---' | grep -q 'estilo: se acabó la prueba, vuelve orbita'"
ok "«quédate así» deja la que está probando" "tramo '--- AL MOMENTO ---' '--- PROBAR ---' | grep -q 'estilo guardado papel, se ve papel'"
ok "los temas se ven, y «hoy háblame de ciencia» dice una sin cambiar lo escogido" "tramo '--- PROBAR ---' '--- DE QUE TE HABLO ---' | grep -q 'panel: página «tu mensaje del día»' && tramo '--- PROBAR ---' '--- DE QUE TE HABLO ---' | grep -q 'mensaje del día: una de ciencia' && tramo '--- PROBAR ---' '--- DE QUE TE HABLO ---' | grep -q 'temas filosofia,animo\$'"
ok "agrega, quita y deja uno solo" "tramo '--- PROBAR ---' '--- DE QUE TE HABLO ---' | grep -q 'temas filosofia,animo,naturaleza' && tramo '--- PROBAR ---' '--- DE QUE TE HABLO ---' | grep -q 'temas filosofia,naturaleza' && tramo '--- PROBAR ---' '--- DE QUE TE HABLO ---' | grep -q 'mensaje del día: temas naturaleza\$'"
ok "por la mañana sale una de lo escogido, en tarjeta clara con la burbuja Papel" "tramo '--- DE QUE TE HABLO ---' '--- ASI SALE ---' | grep -q 'mensaje del día: sale la' && tramo '--- DE QUE TE HABLO ---' '--- ASI SALE ---' | grep -q 'bajo el título: Naturaleza'"
ok "«apaga el mensaje del día»: no vuelve a salir" "tramo '--- DE QUE TE HABLO ---' '--- ASI SALE ---' | grep -q 'salieron: 1\$'"
