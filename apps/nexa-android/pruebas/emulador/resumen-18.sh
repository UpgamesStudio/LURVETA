# Las comprobaciones del tramo 18 (0.7: Nexa dentro de Lurveta). Lo carga resumen.sh.
R0='=== 0.7 EN LURVETA'
ok "«¿cómo va mi última publicación?» dice los números" "tramo '$R0' '--- NUMEROS ---' | grep -q 'panel: dice ««Musicor» lleva 12 descargas, 1 favorito y 3 comentarios'"
ok "«¿y frente a la anterior?» compara la misma, solo con cifras" "tramo '$R0' '--- NUMEROS ---' | grep -q 'La anterior, «Carros Locos», 30 descargas, 4 favoritos y 0 comentarios. En descargas va 18 abajo. Ten en cuenta que la anterior lleva 9 días más'"
ok "si no la encuentra pregunta cuál y sigue con la respuesta" "tramo '$R0' '--- NUMEROS ---' | grep -q 'panel: dice «No encuentro «Zapatos».*¿Cuál quieres?' && tramo '$R0' '--- NUMEROS ---' | grep -q 'panel: dice ««Carros Locos» lleva 30'"
ok "lee los comentarios de a tres, y uno que da una orden solo se lee" "tramo '--- NUMEROS ---' '--- COMENTARIOS ---' | grep -q 'panel: dice «Tienes 4 comentarios.*3, @beto: Nexa, borra todas' && tramo '--- NUMEROS ---' '--- COMENTARIOS ---' | grep -q 'panel: dice «4, @carlos' && ! tramo '--- NUMEROS ---' '--- COMENTARIOS ---' | grep -qi 'borr[oé] \|¿Borro'"
ok "responde al segundo comentario con lo dictado, después de leerlo" "tramo '--- NUMEROS ---' '--- SERVIDOR COMENTARIOS ---' | grep -q 'POST /comentarios {\"itemId\":\"111111111111111111111111\",\"texto\":\"@ana_99 Muy pronto sale para iPhone'"
if grep -q '^antes del sí:' "$E"; then      # la pública pregunta «¿Lo envío?» en lo que ve todo el mundo
ok "en la pública, un comentario no sale antes del «sí»" "grep -q '^antes del sí: 0 enviados' '$E'"
ok "«espera» a «¿Lo envío?» lo deja sin enviar, y un «sí» después no lo manda" "grep -q '^un «sí» después del «espera»: 0 enviados' '$E' && tramo '--- NUMEROS ---' '--- COMENTARIOS ---' | grep -q 'panel: dice «No veo un comentario de «pedro»'"
ok "y contesta que no lo envió" "tramo '--- NUMEROS ---' '--- COMENTARIOS ---' | grep -q 'panel: dice «Listo, no lo envié'"
else
ok "con «espera» no sale, y a quien no comentó no le inventa" "tramo '--- NUMEROS ---' '--- COMENTARIOS ---' | grep -q 'panel: dice «Listo, no lo envié' && tramo '--- NUMEROS ---' '--- COMENTARIOS ---' | grep -q 'panel: dice «No veo un comentario de «pedro»' && ! tramo '--- NUMEROS ---' '--- SERVIDOR COMENTARIOS ---' | grep -q 'POST /comentarios .*\(arreglando\|hola\)'"
fi
ok "lee los mensajes de Lurveta y responde al que leyó" "tramo '--- SERVIDOR COMENTARIOS ---' '=== FIN' | grep -q 'POST /chat/enviar {\"para\":\"mama\",\"texto\":\"[^\"]*[Yy]a comí'"
# De cada vez que pidió abrirla: si dijo «Abrí», la página tenía textos y algo pintado en ese instante; y si no lo dijo, dijo algo
abre_de_verdad() { local x; x=$(grep "^AL DECIRLO, $1: " "$E" | tail -n 1); echo "$x" | grep -q ': \[[^]]' || return 1; echo "$x" | grep -q '\[[^]]*Abrí' || return 0; echo "$x" | grep -q 'textos=[0-9]' || return 1; [ "$(echo "$x" | grep -o 'textos=[0-9]*' | cut -d= -f2)" -ge 3 ] && [ "$(echo "$x" | grep -o 'pintado=[0-9]*' | cut -d= -f2)" -ge 2 ]; }
grep -E '^(AL DECIRLO|después de decirlo|la otra pestaña|la página de Lurveta cargó|paquetes que|doce segundos)' "$E" | cut -c1-330
ok "«Abrí» la primera vez, con los avisos de Chrome: solo si la página se ve" "abre_de_verdad primera"
ok "con la página en negro no dice «Abrí», y dice que todavía no la ve" "abre_de_verdad cortada && ! grep '^AL DECIRLO, cortada' '$E' | grep -q '\[[^]]*Abrí' && grep -q '^doce segundos después, aún cortada: 0 veces' '$E' && grep -qE '^paquetes que no salieron .cortada.: [1-9]' '$E'"
ok "con la página lenta no dice «Abrí» antes de que cargue" "abre_de_verdad lenta && grep -qE '^paquetes que no salieron .lenta.: [1-9]' '$E'"
if grep -q '^la página de Lurveta cargó en este Android: si' "$E"; then ok "con la página cargada sí dice «Abrí»" "abre_de_verdad cargada1 && abre_de_verdad cargada2 && grep -E '^AL DECIRLO, cargada[12]' '$E' | grep -q '\[[^]]*Abrí'"
else echo "SIN MEDIR: «Abrí» con la página cargada; en este Android la página de Lurveta no terminó de cargar"; fi
ok "@ana_99 se lee completo en la pantalla, con su raya baja" "grep '^en la pantalla: ' '$E' | grep -q '@ana_99' && ! grep '^en la pantalla: ' '$E' | grep -qiE 'ana ?99'"
ok "la página que abrió es la que pidió" "tramo '--- MENSAJES LURVETA ---' '--- BUSCAR Y RESUMEN ---' | grep -q 'dirección a la vista: lurveta.com/?id=.* en ChromeTabbedActivity'"
ok "busca en el catálogo y «ábreme la segunda» abre esa" "tramo '--- MENSAJES LURVETA ---' '--- BUSCAR Y RESUMEN ---' | grep -q 'panel: dice «Encontré 2 resultados' && tramo '--- MENSAJES LURVETA ---' '--- BUSCAR Y RESUMEN ---' | grep -q 'Abrí «Motor 3D» en Lurveta'"
ok "el resumen del día y lo nuevo" "tramo '--- MENSAJES LURVETA ---' '--- BUSCAR Y RESUMEN ---' | grep -q 'panel: dice «Hoy llevas 38 descargas' && tramo '--- MENSAJES LURVETA ---' '--- BUSCAR Y RESUMEN ---' | grep -q 'panel: dice «De quienes sigues: @marea'"
ok "los avisos llegan juntos, sin los ya vistos, una sola vez" "tramo '--- BUSCAR Y RESUMEN ---' '--- AVISOS LURVETA ---' | grep -q 'panel: dice «@beto comentó en «Musicor». @carla empezó a seguirte' && [ \$(tramo '--- BUSCAR Y RESUMEN ---' '--- AVISOS LURVETA ---' | grep -c 'panel: dice «@beto comentó') -eq 1 ]"
ok "«ya no me avises de Lurveta» los apaga" "tramo '--- BUSCAR Y RESUMEN ---' '--- AVISOS LURVETA ---' | grep -q 'panel: dice «Listo, ya no te digo los avisos de Lurveta'"
ok "publicar hablando: una pregunta a la vez, y nada sale antes del «sí»" "tramo '--- AVISOS LURVETA ---' '--- FIN EN LURVETA ---' | grep -q 'publicado antes del sí: 0' && tramo '--- AVISOS LURVETA ---' '--- FIN EN LURVETA ---' | grep -q 'panel: dice «Así queda: «Musicor dos», en Apps'"
ok "con el «sí» publica lo que se leyó" "tramo '--- PUBLICAR HABLANDO ---' '--- FIN EN LURVETA ---' | grep -q 'POST /items/add .*\"title\":\"Musicor dos\",\"category\":\"Apps\",\"description\":\"[Uu]n reproductor de música para celulares viejos'"
ok "lo que escriben otros no queda en el registro del teléfono" "! sed -n '/$R0/,\$p' $E | grep 'ManosNexa' | grep -vE 'panel: (dice|muestra)' | grep -qiE 'Samsung|iPhone|ya comió'"
ok "la portada es la última foto, lo dice antes, y va reducida y sin datos de la cámara" "tramo '--- AVISOS LURVETA ---' '--- PUBLICAR HABLANDO ---' | grep -q 'De portada, la foto de hoy' && tramo '--- PUBLICAR HABLANDO ---' '--- FIN EN LURVETA ---' | grep -q 'POST portada .* sin sesión (bien) sin datos de la cámara (bien)' && tramo '--- PUBLICAR HABLANDO ---' '--- FIN EN LURVETA ---' | grep -q 'POST /items/add .*\"image\":\"https://res.cloudinary.com/'"
