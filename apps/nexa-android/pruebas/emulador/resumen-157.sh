# Las comprobaciones del tramo 157
# 0.6.2: el detector propio de verdad, con los modelos que viajan en la APK, sobre audio grabado
D="tramo '=== 0.6.2 DETECTOR PROPIO' 'DETECTOR PROPIO EN AUDIO ---'"
ok "la APK trae el detector propio y TensorFlow Lite lo corre en el teléfono" "$D | grep -q 'prueba: detector propio en a1.wav: [0-9]' && ! $D | grep -q 'error\|no trae el detector'"
ok "«nexa», «oye nexa», «hey nexa» y «nexa, abre youtube» la despiertan con el detector propio" "( for n in 1 2 3 4; do $D | grep -q \"en a\$n.wav: [1-9] despertar\" || exit 1; done )"
D2="tramo '=== 0.6.10 TRAS DESPERTAR' 'NO SE DESPIERTA SOLA ---'"
ok "0.6.10: tras despertarla, al volver a abrir el micrófono 8 veces no se despierta sola (antes lo hacía con el mismo «nexa»)" "( for n in 1 2 4; do $D2 | grep -q \"en a\$n.wav: 1 despertares\" && $D2 | grep -q \"tras despertar en a\$n.wav: 0 despertares solos\" || exit 1; done )"
ok "«conexión, anexo y nexo» y una frase normal no la despiertan" "$D | grep -q 'en a5.wav: 0 despertares' && $D | grep -q 'en a6.wav: 0 despertares'"

# 0.6.3: el oído propio con el micrófono de verdad del emulador
M="tramo '=== 0.6.3 OÍDO PROPIO CON MICRÓFONO' 'MICROFONO DE VERDAD ---'"
ok "el oído propio abre el micrófono y se queda con él (no lo suelta y lo vuelve a abrir sin parar)" "$M | grep -q 'estado de la escucha (encendido): .*con micrófono=true aperturas=1 ' && ! $M | grep -q 'suelta el micrófono: otra app graba'"
ok "con el oído propio, el interruptor sale encendido y no dice que Android no deja el micrófono" "$M | grep -q 'estado de la escucha (encendido): interruptor=true oyendo=true' && ! $M | grep 'estado de la escucha (encendido)' | grep -q 'no me deja el micrófono'"
ok "«Despertar con Nexa» apagado suelta el micrófono de verdad" "$M | grep -q 'estado de la escucha (apagado): interruptor=false oyendo=false oído propio=false con micrófono=false'"
ok "encenderlo otra vez vuelve a abrir el micrófono" "$M | grep -q 'estado de la escucha (otra-vez): interruptor=true .*con micrófono=true'"
D5="tramo 'ESCRIBIR FIJO ---' 'DETECTOR CON MUSICA Y FRASES ---'"
ok "fila 5 · 90 segundos de música con percusión y una voz que canta: ningún despertar" "$D5 | grep -q 'detector propio en musica.wav: 0 despertares'"
ok "fila 5 · «nexa», «oye nexa» y «nexa, pon música» la despiertan, una vez cada una" "$D5 | grep -q 'en f1.wav: 1 despertar' && $D5 | grep -q 'en f2.wav: 1 despertar' && $D5 | grep -q 'en f3.wav: 1 despertar'"
ok "fila 5 · «conexión, anexo y nexo» y «pásame el control de la tele» no la despiertan" "$D5 | grep -q 'en f6.wav: 0 despertares' && $D5 | grep -q 'en f7.wav: 0 despertares'"
