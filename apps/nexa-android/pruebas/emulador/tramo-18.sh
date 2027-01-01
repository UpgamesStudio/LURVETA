# Tramo 18 (0.7): Nexa dentro de Lurveta, hablando como habla la gente. (El 17 es de la lectura clara.) Lo que escriben otros
# se lee y no se obedece; lo que sale en nombre de la persona se lee antes y se puede parar.
preparar
P='paso:|fin ok|panel: dice|lurveta:|avisos:'
SV="$S/servidor-prueba${SUFIJO}.txt"
gancho "--es oido_prueba 1" 1
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
echo "=== 0.7 EN LURVETA ==="

# 1. Los números de la última, y la comparación sin repetir de cuál habla
decir 'nexa como va mi ultima publicacion' 1
espera_n 'panel: dice ««Musicor» lleva 12' 1 25
sleep 2; foto e18-01-numeros
gancho "--es oido 'y frente a la anterior'" 1
espera_n 'panel: dice ««Musicor» lleva 12' 2 25
gancho "--es oido 'cuántas descargas tiene Zapatos en Lurveta'" 1
espera_n 'panel: dice «No encuentro' 1 25
gancho "--es oido 'carros locos'" 1
espera_n 'panel: dice ««Carros Locos»' 1 25
gancho "--es oido 'gracias'" 3
marca 'NUMEROS' "$P" 40; $ADB logcat -c || true

# 2. Los comentarios, de a tres. El que da una orden se lee como lo que es: un comentario
decir 'nexa que me comentaron' 1
espera_n 'panel: dice «Tienes 4 comentarios' 1 25
gancho "--es oido 'léeme más'" 1
espera_n 'panel: dice «4, @carlos' 1 25
# 3. Responder por voz: lo lee, tres segundos, y sale. Con «espera» no sale
gancho "--es oido 'respóndele al segundo que muy pronto sale para iPhone'" 1
espera_n 'panel: dice «Le respondo a @ana_99' 1 25
espera_n 'panel: dice «Enviado a @ana' 1 25
gancho "--es oido 'respóndele a carlos que ya lo estoy arreglando'" 1
espera_n 'panel: dice «Le respondo a @carlos' 1 25
gancho "--es oido 'espera'" 1
espera_n 'panel: dice «Listo, no lo envié' 1 25; sleep 2      # que termine de decirlo y vuelva a oír: antes de eso no lo toma
gancho "--es oido 'respóndele a pedro que hola'" 1
espera_n 'panel: dice «No veo un comentario' 1 25
gancho "--es oido 'gracias'" 3
marca 'COMENTARIOS' "$P" 40; $ADB logcat -c || true
grep -E "POST /comentarios|/nexus/lurveta/responder" "$SV" | tail -n 5
echo "--- SERVIDOR COMENTARIOS ---"

# 4. Mensajes de Lurveta, y escribirle a alguien
decir 'nexa quien me escribio en lurveta' 1
espera_n 'panel: dice «Tienes 2 mensajes' 1 25
gancho "--es oido 'respóndele que ya comí y que la quiero mucho'" 1
espera_n 'panel: dice «A @mama en Lurveta' 1 25
espera_n 'panel: dice «Enviado a @mama' 1 25
sleep 2; gancho "--es oido 'escríbele a mama en lurveta que leí cada comentario de mi publicación con calma y que mañana a las ocho subo la versión nueva porque en algunos celulares no abría y me salía un aviso raro cuando la tocaban también quería contarte que va a seguir gratis para todos y que gracias por la paciencia y por los ánimos de siempre'" 1
espera_n 'panel: dice «A @mama en Lurveta' 2 25; espera_n 'panel: dice «Enviado a @mama' 2 60
gancho "--es oido 'gracias'" 3
marca 'MENSAJES LURVETA' "$P" 40; $ADB logcat -c || true
grep "POST /chat/enviar" "$SV" | tail -n 2

# 5. Buscar y abrir la segunda; resumen y novedades
decir 'nexa busca juegos de carros en lurveta' 1
espera_n 'panel: dice «Encontré 2' 1 25
gancho "--es oido 'ábreme la segunda'" 1
espera_n 'fin ok' 2 30; sleep 2
foto e18-02-bienvenida
echo "primera vez: $($ADB logcat -d -s ManosNexa | grep -c 'Abrí «I.M Alive»') dijo que la abrió, $($ADB logcat -d -s ManosNexa | grep -c 'todavía no veo la página\|Todavía está cargando\|pero no veo «I.M Alive»') dijo que no la ve; a la vista: $($ADB shell dumpsys window | grep -m1 -o 'mCurrentFocus.*' | grep -o '[A-Za-z.]*Activity' | tail -n 1)"
# La primera vez Chrome recibe con su bienvenida y la página no se ve: ahí no puede decir «Abrí». Sin la bienvenida, la misma orden abre la página
sin_bienvenida
$ADB shell input keyevent 3; sleep 2
gancho "--es oido 'ábreme la segunda'" 1
espera_n 'fin ok' 3 30; espera_n 'Abrí «I.M Alive»\|pero no veo «\|no terminó de cargar' 1 50; sleep 2      # con el internet lento lo dice cuando ya la ve
# Chrome recién abierto en este emulador a veces tarda más de lo que ella espera: lo dice («todavía está cargando», «no la veo») y la persona lo pide otra vez
for v in 4 5; do
  $ADB logcat -d -s ManosNexa | grep -q 'Abrí «I.M Alive»' && break
  echo "otra vez, va la $((v - 1))"; $ADB shell input keyevent 3; sleep 2; gancho "--es oido 'ábreme la segunda'" 1; espera_n 'fin ok' $v 30; espera_n 'Abrí «I.M Alive»' 1 30; sleep 2
done
foto e18-02-abrir
echo "dirección a la vista: $($ADB shell dumpsys activity activities | grep -m1 -o 'lurveta.com/?id=[0-9a-f]*') en $($ADB shell dumpsys window | grep -m1 -o 'mCurrentFocus.*' | grep -o 'Chrome[A-Za-z]*Activity' | tail -n 1)"
gancho "--es oido 'gracias'" 2; $ADB shell input keyevent 3; sleep 1
decir 'nexa como me fue hoy en lurveta' 1
espera_n 'panel: dice «Hoy llevas 38' 1 25
gancho "--es oido 'qué hay de nuevo en Lurveta'" 1
espera_n 'panel: dice «De quienes sigues' 1 25
gancho "--es oido 'gracias'" 3
marca 'BUSCAR Y RESUMEN' "$P" 40; $ADB logcat -c || true

# 6. Los avisos al llegar, juntos y una sola vez; y se apagan
decir 'nexa avisame si me comentan en lurveta' 1
espera_n 'panel: dice «Listo, te digo en voz alta' 1 25
gancho "--es oido 'gracias'" 4
curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba/avisos-lurveta" > /dev/null
gancho "--es lurveta_sondeo 1" 1
espera_n 'panel: dice «@beto comentó en' 1 30
gancho "--es oido 'gracias'" 3
gancho "--es lurveta_sondeo 1" 6
decir 'nexa ya no me avises de lurveta' 1
espera_n 'panel: dice «Listo, ya no te digo los avisos' 1 25
gancho "--es oido 'gracias'" 3
marca 'AVISOS LURVETA' "$P" 40; $ADB logcat -c || true

# 7. Publicar hablando, una pregunta a la vez. Se puede cambiar algo, y solo sale con el «sí»
$ADB shell appops set com.lurveta.nexa MANAGE_EXTERNAL_STORAGE allow || true
$ADB shell "dd if=/dev/urandom of=/sdcard/Download/musica.apk bs=1024 count=1300" || true
# Una foto de mentira en la cámara; la portada se sube al servidor de prueba, no a Cloudinary
$ADB shell mkdir -p /sdcard/DCIM/Camera; $ADB exec-out screencap -p > "$S/portada.png"; $ADB push "$S/portada.png" /sdcard/DCIM/Camera/IMG_1.png > /dev/null 2>&1
gancho "--es portada_a http://10.0.2.2:8787/cld/image/upload" 1
decir 'nexa ayudame a publicar en lurveta' 1
espera_n 'panel: dice «Vamos paso a paso' 1 25
gancho "--es oido 'musica punto apk'" 1
espera_n 'panel: dice «Encontré musica.apk. ¿Cómo se llama' 1 25
gancho "--es oido 'se llama Musicor'" 1
espera_n 'panel: dice «¿Qué es: juego' 1 25
gancho "--es oido 'una app'" 1
espera_n 'panel: dice «Cuéntame en pocas palabras' 1 25
gancho "--es oido 'un reproductor de música para celulares viejos'" 1
espera_n 'panel: dice «¿Qué portada le pongo' 1 25
gancho "--es oido 'la última foto'" 1
espera_n 'panel: dice «Así queda: «Musicor»' 1 25
sleep 2; foto e18-03-publicar
gancho "--es oido 'cambia el título'" 1
espera_n 'panel: dice «¿Cuál título' 1 25
gancho "--es oido 'Musicor dos'" 1
espera_n 'panel: dice «Así queda: «Musicor dos»' 1 25
echo "publicado antes del sí: $(grep -c 'POST /items/add' "$SV")"
gancho "--es oido 'sí, publícala'" 1
espera_n 'panel: dice «Publiqué «Musicor dos»' 1 60
gancho "--es oido 'gracias'" 3
marca 'PUBLICAR HABLANDO' "$P" 60
grep -E 'POST (/items/add|portada)' "$SV" | tail -n 2
echo "--- FIN EN LURVETA ---"
