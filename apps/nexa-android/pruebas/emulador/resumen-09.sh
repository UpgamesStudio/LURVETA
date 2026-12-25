# Las comprobaciones del tramo 09 (0.6.5, punto 45: leer la pantalla por partes). Lo carga resumen.sh.
T0='=== 0.6.5 LEER LA PANTALLA'
ok "con mucho texto, «qué dice ahí» no lee todo: dice qué partes hay y pregunta cuál" "tramo '$T0' 'MUCHO TEXTO ---' | grep -qE 'panel: dice «(Hay un título, |En .* dice: Tienda La Esquina\. Hay además ).* ¿Te leo (el título, )?lo de arriba, lo de abajo, los precios o todo\?»'"
ok "con «los precios», lee cada precio con su producto" "tramo '$T0' 'MUCHO TEXTO ---' | grep -q 'panel: dice «Arroz Diana 500 g: .*3.200.*Aceite Premier 1 litro: .*12.900'"
ok "con errores del dictado («q dise ahi», «leme el titulo») entiende igual, y «lo de abajo» lee lo de abajo" "tramo 'MUCHO TEXTO ---' 'CON ERRORES ---' | grep -q '¿Te leo ' && tramo 'MUCHO TEXTO ---' 'CON ERRORES ---' | grep -q 'panel: dice .*Llegan mañana' && tramo 'MUCHO TEXTO ---' 'CON ERRORES ---' | grep -q 'panel: dice «Tienda La Esquina.»'"
ok "un aviso encima se lee de una, con sus botones" "tramo 'CON ERRORES ---' 'AVISO ENCIMA ---' | grep -q 'panel: dice «El aviso dice: .*Se quitará el aceite de tu pedido' && tramo 'CON ERRORES ---' 'AVISO ENCIMA ---' | grep -q 'botones'"
ok "«cuál es esa letra» la deletrea" "tramo 'AVISO ENCIMA ---' 'ESA LETRA ---' | grep -q 'panel: dice «Es la letra cu mayúscula.»'"
ok "con texto seleccionado, «léeme esto» lee lo seleccionado" "tramo 'ESA LETRA ---' 'SELECCIONADO ---' | grep -q 'panel: dice «Lo seleccionado dice: Mezcla dos tazas'"
ok "una foto con letras y sin texto: se lo pide al lector de imagen, que dice si no alcanza a leer" "grep -q 'lector de imagen pedido: [1-9]' $E && tramo 'SELECCIONADO ---' 'FOTO CON LETRAS ---' | grep -q 'panel: dice «Mirando la imagen'"
ok "en una página web, «lee el segundo párrafo» lee ese" "tramo 'FOTO CON LETRAS ---' 'PAGINA WEB ---' | grep -q 'panel: dice «La biblioteca abre un curso gratis'"
ok "«lee todo» va por trozos y pregunta «¿Sigo?»; con «para» se calla" "tramo 'PAGINA WEB ---' 'LEE TODO ---' | grep -q '¿Sigo?»' && tramo 'PAGINA WEB ---' 'LEE TODO ---' | grep -q 'paso: Listo'"
ok "«habla más despacio» y «velocidad normal» cambian el ritmo de su voz" "tramo 'LEE TODO ---' 'RITMO ---' | grep -q 'paso: Listo, hablo más despacio.' && tramo 'LEE TODO ---' 'RITMO ---' | grep -q 'paso: Listo, hablo a la velocidad normal.'"
ok "en WhatsApp y en Business, «qué dice ahí» y «léeme esto» leen el chat abierto" "tramo 'RITMO ---' 'EN WHATSAPP Y BUSINESS ---' | grep -q 'panel: dice «Nati escribió' && tramo 'RITMO ---' 'EN WHATSAPP Y BUSINESS ---' | grep -q 'panel: dice «Cliente Rosa escribió'"
