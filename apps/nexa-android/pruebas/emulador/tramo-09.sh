# Tramo 09 (0.6.5, punto 45): leer en voz alta lo que dice la pantalla de cualquier app, por partes. Su pedido del 24 de
# diciembre: «que responda a "qué dice ahí", "léeme esto", "cuál es esa letra"… para todo lo que diga en la pantalla, y que
# pida especificar». Con pantallas de mentira (TextoFalso): una tienda con mucho texto, un aviso encima, una letra suelta,
# un texto seleccionado, una foto con letras y una página web; y la WhatsApp de mentira para WhatsApp y Business.
preparar
gancho "--es oido_prueba 1" 1
$ADB logcat -c || true
echo "=== 0.6.5 LEER LA PANTALLA ==="

# 1. Mucho texto: «qué dice ahí» no lee todo; dice qué partes hay y pregunta cuál
gancho "--es texto_falso tienda" 4
decir 'nexa qué dice ahí' 1
espera_n '¿Te leo ' 1 30
sleep 4
# …y con «los precios» lee los precios con su producto
gancho "--es oido 'los precios'" 2
espera_n 'panel: dice «Arroz' 1 30
sleep 4
marca 'MUCHO TEXTO' 'paso:|fin ok|pantalla:|panel: dice' 30

# 2. Dicho con errores del dictado («q dise ahi», «leme lo de abajo»): igual
decir 'nexa q dise ahi' 1
espera_n '¿Te leo ' 1 30
sleep 4
gancho "--es oido 'lo de abajo'" 2
espera_n 'panel: dice' 2 30
sleep 4
decir 'nexa leme el titulo' 1
espera_n 'panel: dice «Tienda' 1 30
sleep 3
marca 'CON ERRORES' 'paso:|fin ok|pantalla:|panel: dice' 30

# 3. Un aviso encima: lo lee de una, con sus botones, sin preguntar
gancho "--es texto_falso aviso" 5
decir 'nexa léeme esto' 1
espera_n 'panel: dice' 1 30
sleep 3
marca 'AVISO ENCIMA' 'paso:|fin ok|pantalla:|panel: dice' 30

# 4. «¿Cuál es esa letra?»: la deletrea
gancho "--es texto_falso letra" 4
decir 'nexa cuál es esa letra' 1
espera_n 'panel: dice' 1 30
sleep 3
marca 'ESA LETRA' 'paso:|fin ok|pantalla:|panel: dice' 30

# 5. Texto seleccionado: lee lo seleccionado
gancho "--es texto_falso seleccion" 5
decir 'nexa léeme esto' 1
espera_n 'panel: dice' 1 30
sleep 3
marca 'SELECCIONADO' 'paso:|fin ok|pantalla:|panel: dice|TEXTOFALSO' 30

# 6. Una foto con letras y sin texto: le pide al lector de imagen que la lea (y que diga si no se alcanza a leer)
curl -s -H "Authorization: Bearer prueba" 'http://localhost:8787/prueba?foto=si' > /dev/null || true
gancho "--es texto_falso foto" 4
decir 'nexa qué dice ahí' 1
espera_n 'panel: dice\|fin ok' 2 40
sleep 3
echo "lector de imagen pedido: $(grep -c 'POST /nexus/pantalla modo=preguntar pregunta="Lee el texto que se ve' "$S/servidor-prueba${SUFIJO}.txt" || true)"
curl -s -H "Authorization: Bearer prueba" 'http://localhost:8787/prueba?foto=no' > /dev/null || true
marca 'FOTO CON LETRAS' 'paso:|fin ok|pantalla:|panel: dice|mirar:' 30

# 7. Una página web: «lee el segundo párrafo»
gancho "--es texto_falso web" 2
espera_n 'TEXTOFALSO web lista' 1 30
# Si la página no llegó a abrir (pasa a veces justo después de la foto), se abre otra vez
if ! $ADB logcat -d -s ManosNexa | grep -q 'TEXTOFALSO web lista'; then gancho "--es texto_falso web" 2; espera_n 'TEXTOFALSO web lista' 1 30; fi
sleep 2
decir 'nexa lee el segundo párrafo' 1
espera_n 'panel: dice' 1 30
# Si el emulador tumbó la página de prueba mientras Nexa la leía, se abre otra vez y se repite la orden (una vez)
if $ADB logcat -d -s ManosNexa | grep -q 'TEXTOFALSO la página se cayó'; then
  gancho "--es texto_falso web" 2; espera_n 'TEXTOFALSO web lista' 2 30; sleep 2
  decir 'nexa lee el segundo párrafo' 1; espera_n 'panel: dice' 2 30
fi
sleep 3
marca 'PAGINA WEB' 'paso:|fin ok|pantalla:|panel: dice|prueba: TEXTOFALSO' 30

# 8. «Lee todo» en trozos: lee el primero y pregunta «¿Sigo?»; con «sí» sigue; con «para», se calla
gancho "--es texto_falso largo" 4
decir 'nexa lee todo' 1
espera_n 'panel: dice' 1 30
sleep 5
gancho "--es oido 'para'" 3
marca 'LEE TODO' 'paso:|fin ok|pantalla:|panel: dice' 30

# 9. «Más despacio» y «velocidad normal»
decir 'nexa habla más despacio' 5
decir 'nexa velocidad normal' 5
marca 'RITMO' 'paso:|fin ok|panel: dice' 20

# 10. En WhatsApp y Business: «qué dice ahí» en un chat abierto lee el chat
gancho "--es wareal 1" 1
gancho "--es wareal_abre 'whatsapp;Nati'" 4
decir 'nexa qué dice ahí' 1
espera_n 'panel: dice «Nati escribió' 1 40
sleep 3
gancho "--es wareal_abre 'business;Cliente Rosa'" 4
decir 'nexa léeme esto' 1
espera_n 'panel: dice «Cliente Rosa escribió' 1 40
sleep 3
gancho "--es oido 'no'" 3
gancho "--es wareal 0" 1
marca 'EN WHATSAPP Y BUSINESS' 'paso:|fin ok|mensajes:|panel: dice' 30
$ADB shell input keyevent 3; sleep 2
echo "=== fin del tramo 09 ==="
