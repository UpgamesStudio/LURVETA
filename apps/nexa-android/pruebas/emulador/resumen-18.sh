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
# De cada vez que pidió abrirla: si dijo «Abrí», en ese instante la página tenía a la vista el título y algo pintado; y si no lo dijo, dijo algo
abre_de_verdad() { local x; x=$(grep "^AL DECIRLO, $1: " "$E" | tail -n 1); echo "$x" | grep -q ': \[[^]]' || return 1; echo "$x" | grep -q '\[[^]]*Abrí' || return 0; echo "$x" | grep -q ' título=si ' && [ "$(echo "$x" | grep -o 'pintado=[0-9]*' | cut -d= -f2)" -ge 2 ]; }
dijo() { grep "^AL DECIRLO, $1: " "$E" | grep -q '\[[^]]*Abrí'; }
carg() { grep "^cargando, $1: " "$E" | sed -E 's/.*: ([0-9]+) veces, la primera a los ([0-9.-]+) s.*/\1 \2/'; }
grep -E '^(pedida|AL DECIRLO|cargando,|después de decirlo|la otra pestaña|la publicación cargó|dirección que|paquetes que)' "$E" | cut -c1-360
ok "«Abrí» la primera vez, con los avisos de Chrome: solo si la publicación se ve" "abre_de_verdad primera"
ok "con la página en blanco nunca dice «Abrí»" "abre_de_verdad cortada && ! dijo cortada && grep -q '^cargando, cortada: .*Abrí: 0 veces' '$E' && grep -qE '^paquetes que no salieron .cortada.: [1-9]' '$E'"
ok "sin cargar, dice «Todavía está cargando» a los seis segundos y medio, una sola vez" "carg cortada | awk '{exit !(\$1==1 && \$2>=5.5 && \$2<=9)}'"
ok "con la página lenta no dice «Abrí» antes de que se vea, y lo de cargando no lo repite" "abre_de_verdad lenta && grep -qE '^paquetes que no salieron .lenta.: [1-9]' '$E' && carg lenta | awk '{exit !(\$1<=1)}'"
if grep -q '^la publicación cargó en este Android: si' "$E"; then ok "con la publicación a la vista sí dice «Abrí»" "abre_de_verdad cargada1 && abre_de_verdad cargada2 && dijo cargada1 && dijo cargada2"
else echo "SIN MEDIR: «Abrí» con la publicación a la vista; en este Android no terminó de cargar"; fi
ok "una publicación que no existe: dice que no la ve, y nunca «Abrí»" "abre_de_verdad inexistente && ! dijo inexistente && grep -q '^cargando, inexistente: .*Abrí: 0 veces' '$E' && grep '^AL DECIRLO, inexistente' '$E' | grep -qiE '\[[^]]*(no (la )?(veo|encuentr|carg|aparec|est[aá])|todavía)'"
ok "@ana_99 se lee completo en la pantalla, con su raya baja" "grep '^en la pantalla: ' '$E' | grep -q '@ana_99' && ! grep '^en la pantalla: ' '$E' | grep -qiE 'ana ?99'"
ok "la página que abrió es la que pidió" "grep -q '^dirección que abrió: lurveta.com/?id=699768c930ddf46b1304e6fc en ChromeTabbedActivity' '$E'"
ok "busca en el catálogo y «ábreme la segunda» abre esa" "grep -q 'panel: dice «Encontré 2 resultados' '$E' && grep -qE 'panel: dice «.*Alive' '$E'"
ok "el resumen del día y lo nuevo" "tramo '--- MENSAJES LURVETA ---' '--- BUSCAR Y RESUMEN ---' | grep -q 'panel: dice «Hoy llevas 38 descargas' && tramo '--- MENSAJES LURVETA ---' '--- BUSCAR Y RESUMEN ---' | grep -q 'panel: dice «De quienes sigues: @marea'"
ok "los avisos llegan juntos, sin los ya vistos, una sola vez" "tramo '--- BUSCAR Y RESUMEN ---' '--- AVISOS LURVETA ---' | grep -q 'panel: dice «@beto comentó en «Musicor». @carla empezó a seguirte' && [ \$(tramo '--- BUSCAR Y RESUMEN ---' '--- AVISOS LURVETA ---' | grep -c 'panel: dice «@beto comentó') -eq 1 ]"
ok "«ya no me avises de Lurveta» los apaga" "tramo '--- BUSCAR Y RESUMEN ---' '--- AVISOS LURVETA ---' | grep -q 'panel: dice «Listo, ya no te digo los avisos de Lurveta'"
ok "publicar hablando: una pregunta a la vez, y nada sale antes del «sí»" "tramo '--- AVISOS LURVETA ---' '--- FIN EN LURVETA ---' | grep -q 'publicado antes del sí: 0' && tramo '--- AVISOS LURVETA ---' '--- FIN EN LURVETA ---' | grep -q 'panel: dice «Así queda: «Musicor dos», en Apps'"
ok "con el «sí» publica lo que se leyó" "tramo '--- PUBLICAR HABLANDO ---' '--- FIN EN LURVETA ---' | grep -q 'POST /items/add .*\"title\":\"Musicor dos\",\"category\":\"Apps\",\"description\":\"[Uu]n reproductor de música para celulares viejos'"
ok "lo que escriben otros no queda en el registro del teléfono" "! sed -n '/$R0/,\$p' $E | grep 'ManosNexa' | grep -vE 'panel: (dice|muestra)' | grep -qiE 'Samsung|iPhone|ya comió'"
ok "la portada es la última foto, lo dice antes, y va reducida y sin datos de la cámara" "tramo '--- AVISOS LURVETA ---' '--- PUBLICAR HABLANDO ---' | grep -q 'De portada, la foto de hoy' && tramo '--- PUBLICAR HABLANDO ---' '--- FIN EN LURVETA ---' | grep -q 'POST portada .* sin sesión (bien) sin datos de la cámara (bien)' && tramo '--- PUBLICAR HABLANDO ---' '--- FIN EN LURVETA ---' | grep -q 'POST /items/add .*\"image\":\"https://res.cloudinary.com/'"
ok "un mensaje largo de Lurveta que nombra un comentario y una hora llega entero, sin «En Lurveta que…»" "tramo '--- SERVIDOR COMENTARIOS ---' '=== FIN' | grep -q 'POST /chat/enviar {\"para\":\"mama\",\"texto\":\"[Ll]eí cada comentario de mi publicación.*mañana a las ocho subo.*ánimos de siempre'"
