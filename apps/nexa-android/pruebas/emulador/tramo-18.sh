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
oye_ya 24; gancho "--es oido 'léeme más'" 1
espera_n 'panel: dice «4, @carlos' 1 25
# 3. Responder por voz: lo lee, tres segundos, y sale. Con «espera» no sale
oye_ya 24; gancho "--es oido 'respóndele al segundo que muy pronto sale para iPhone'" 1
espera_n 'panel: dice «Le respondo a @ana_\?99' 1 25
for k in 7 8 9; do gancho "--es que_se_ve ana$k" 0.5; done; foto e18-05-ana; echo "en la pantalla: $($ADB logcat -d -s NexaVe | grep -oiE '@?ana[ _]?99' | sort | uniq -c | tr -s ' \n' ' ')"
# Un comentario lo ve todo el mundo: la pública no cuenta tres segundos, pregunta «¿Lo envío?» y espera el «sí»
PUB=no; case "$QUIEN" in *.app) PUB=si; oye_ya 24; echo "antes del sí: $(grep -c 'POST /comentarios' "$SV") enviados"; gancho "--es oido 'sí, envíalo'" 1;; esac
espera_n 'panel: dice «Enviado a @ana' 1 25
oye_ya 24; gancho "--es oido 'respóndele a carlos que ya lo estoy arreglando'" 1
espera_n 'panel: dice «Le respondo a @carlos' 1 25
[ $PUB = si ] && oye_ya 24
gancho "--es oido 'espera'" 1
if [ $PUB = si ]; then
  espera_n 'panel: dice «Listo, no lo envié\|panel: dice «Esperé un momento' 1 15; oye_ya 20; foto e18-04-espera
  gancho "--es oido 'sí'" 5; echo "un «sí» después del «espera»: $(grep -c 'POST /comentarios.*arreglando' "$SV") enviados"
else espera_n 'panel: dice «Listo, no lo envié' 1 25; fi
decir 'nexa respondele a pedro que hola' 1
espera_n 'panel: dice «No veo un comentario' 1 25
gancho "--es oido 'gracias'" 3
marca 'COMENTARIOS' "$P" 40; $ADB logcat -c || true
grep -E "POST /comentarios|/nexus/lurveta/responder" "$SV" | tail -n 5
echo "--- SERVIDOR COMENTARIOS ---"

# 4. Mensajes de Lurveta, y escribirle a alguien
decir 'nexa quien me escribio en lurveta' 1
espera_n 'panel: dice «Tienes 2 mensajes' 1 25
oye_ya 24; gancho "--es oido 'respóndele que ya comí y que la quiero mucho'" 1
espera_n 'panel: dice «A @mama en Lurveta' 1 25
espera_n 'panel: dice «Enviado a @mama' 1 25
gancho "--es oido 'gracias'" 3
marca 'MENSAJES LURVETA' "$P" 40; $ADB logcat -c || true
grep "POST /chat/enviar" "$SV" | tail -n 2

# «Abrí» solo con la página cargada. Para quien no ve, tiene que ser verdad: apenas Nexa lo dice se mira qué tiene la página en ese instante,
# por dentro (los textos a la vista dentro de ella, sin la barra del navegador ni lo de Nexa) y por fuera (cuánto hay pintado)
hora() { $ADB shell date +%H:%M:%S.%3N | tr -d '\r'; }
# corta / suelta: las páginas seguras (443) no salen del celular. El navegador queda en negro cargando; Nexa sí alcanza el servidor de prueba (8787)
corta() { $ADB shell 'for t in iptables ip6tables; do for p in tcp udp; do $t -I OUTPUT -p $p --dport 443 -j DROP; done; done'; echo "página cortada a las $(hora)"; }
suelta() { echo "paquetes que no salieron ($1): $($ADB shell 'iptables -L OUTPUT -v -n -x; ip6tables -L OUTPUT -v -n -x' | awk '/dpt:443/{s+=$1} END{print s+0}')"; $ADB shell 'for t in iptables ip6tables; do for p in tcp udp; do $t -D OUTPUT -p $p --dport 443 -j DROP; done; done'; echo "página suelta a las $(hora)"; }
pagina_ve() { gancho "--es navegador '$1' --es titulo '${TIT:-Alive}'" 0.3; for _ in $(seq 1 16); do V=$($ADB logcat -d -s NexaVe | grep "navegador $1:" | tail -n 1); [ -n "$V" ] && break; sleep 0.3; done; TX=$(echo "$V" | grep -o 'textos=[0-9]*' | tail -n 1 | cut -d= -f2); TX=${TX:-sin-leer}; TI=$(echo "$V" | grep -oE 'título=(si|no)' | cut -d= -f2); TI=${TI:-sin-leer}; }
entre() { echo "$1 $2" | awk '{split($1,x,":");split($2,y,":");printf "%.1f",(y[1]-x[1])*3600+(y[2]-x[2])*60+y[3]-x[3]}'; }
# % de la pantalla con algo pintado: se mira a la izquierda de la burbuja, sin la barra del navegador ni la franja de lo que dice Nexa
pintado() { python3 - "$1" <<'PY'
import struct,sys,collections
b=open(sys.argv[1],'rb').read()
if len(b)<100: print(0); sys.exit()
w,h=struct.unpack('<II',b[:8]); o=len(b)-w*h*4; c=collections.Counter()
for y in list(range(int(h*.14),int(h*.44),8))+list(range(int(h*.66),int(h*.93),8)):
    for x in range(int(w*.05),int(w*.70),8): i=o+(y*w+x)*4; c[(b[i]>>4,b[i+1]>>4,b[i+2]>>4)]+=1
print(100-100*c.most_common(1)[0][1]//sum(c.values()))
PY
}
dichos() { $ADB logcat -d -s ManosNexa | grep 'panel: dice «' | grep -E "$1"; }
# al_decirlo CASO SEGUNDOS: espera el «Abrí» hasta esos segundos; si no llega, vale lo último que dijo de la página
al_decirlo() {
  local i L=''; for i in $(seq 1 $(($2 * 2))); do L=$($ADB logcat -d -s ManosNexa | grep -E '(paso: |panel: dice «).*Abrí' | head -n 1); [ -n "$L" ] && break; sleep 0.3; done
  if [ -n "$L" ]; then $ADB exec-out screencap > "$RUNNER_TEMP/ya.raw" & local F=$!; pagina_ve "$1"; wait $F
  else L=$(dichos 'Alive|Motor 3D|cargando|la página' | grep -v 'Encontré' | tail -n 1); $ADB exec-out screencap > "$RUNNER_TEMP/ya.raw"; pagina_ve "$1"; fi
  local t p a k; t=$(echo "$L" | awk '{print $2}'); foto "e18-02-$1"
  echo "AL DECIRLO, $1: [$(echo "$L" | sed 's/.*ManosNexa: //')] a las $t; textos=$TX título=$TI pintado=$(pintado "$RUNNER_TEMP/ya.raw") delante=$($ADB shell dumpsys window | grep -m1 -o 'mCurrentFocus.*' | grep -o '[A-Za-z]*Activity' | tail -n 1); la página dice $(echo "$V" | grep -o '«.*' | cut -c1-140)"
  a=$(dichos 'cargando' | head -n 1 | awk '{print $2}'); echo "cargando, $1: $(dichos 'cargando' | grep -c .) veces, la primera a los $([ -n "$a" ] && entre "$PEDIDA" "$a" || echo -) s; Abrí: $(dichos 'Abrí' | grep -c .) veces${a:+}, a los $([ "$(dichos 'Abrí' | grep -c .)" -gt 0 ] && entre "$PEDIDA" "$t" || echo -) s"
  # y cuánto pasa entre lo que dijo y que la página se vea: con sus textos y algo pintado, no solo la portada de carga
  case "$L" in *Abrí*) for k in $(seq 1 25); do $ADB exec-out screencap > "$RUNNER_TEMP/ya.raw"; a=$(hora); p=$(pintado "$RUNNER_TEMP/ya.raw"); [ "$p" -ge 2 ] && break; sleep 0.4; done; pagina_ve "$1-luego"; foto "e18-02-$1-luego"
    echo "después de decirlo, $1: $([ "$p" -ge 2 ] && echo "se vio" || echo "no se vio") a los $(entre "$t" "$a") s, textos=$TX título=$TI pintado=$p";; esac
}
busca() { curl -s -H 'Authorization: Bearer prueba' "http://localhost:8787/prueba/buscar?caso=$1" > /dev/null; }
pide_segunda() { $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; decir 'nexa busca juegos de carros en lurveta' 1; espera_n 'panel: dice «Encontré 2' 1 25; oye_ya 24; PEDIDA=$(hora); echo "pedida a las $PEDIDA"; gancho "--es oido 'ábreme la segunda'" 0.2; }

# 5. Buscar y abrir la segunda, con una publicación de verdad de lurveta.com. Solo se abre y se mira, sin cuenta: no se acepta, comenta ni descarga nada
# La primera vez Chrome recibe con sus avisos y la página no se ve
busca real; pide_segunda; al_decirlo primera 25; marca 'ABRIR PRIMERA' "$P" 40
$ADB shell pm clear com.android.chrome > /dev/null 2>&1; sin_bienvenida
# La página no llega: el navegador está delante y su dirección a la vista, pero en blanco. Dice una vez que sigue cargando, y nunca «Abrí»
corta; pide_segunda; al_decirlo cortada 40; foto e18-02-cortada-despues; suelta cortada; marca 'ABRIR CORTADA' "$P" 40
# Lenta: llega unos segundos tarde
$ADB shell am force-stop com.android.chrome; $ADB shell pm clear com.android.chrome > /dev/null 2>&1; sin_bienvenida
corta; pide_segunda; sleep 4; suelta lenta; al_decirlo lenta 60; marca 'ABRIR LENTA' "$P" 40
# Y con la página ya cargada sí lo tiene que decir. Primero se espera a que cargue de verdad en este Android
CARGA=no; for k in $(seq 1 30); do pagina_ve "espera$k"; [ "$TI" = si ] && { CARGA=si; break; }; sleep 2; done; echo "la publicación cargó en este Android: $CARGA (a las $(hora), textos=$TX)"
# Antes de cada una queda delante otra pestaña con otro texto: si Nexa contara la de antes como cargada, se ve en lo que dice la página
for k in 1 2; do $ADB shell am start -W -a android.intent.action.VIEW -d "http://10.0.2.2:8787/otra-pestana-$k" com.android.chrome > /dev/null 2>&1; sleep 5; pagina_ve "otra$k"; echo "la otra pestaña, $k: textos=$TX $(echo "$V" | grep -o '«.*' | cut -c1-80)"; pide_segunda; al_decirlo "cargada$k" 60; [ $k = 2 ] && echo "dirección que abrió: $($ADB shell dumpsys activity activities | grep -m1 -o 'lurveta.com/?id=[0-9a-f]*') en $($ADB shell dumpsys window | grep -m1 -o 'mCurrentFocus.*' | grep -o 'Chrome[A-Za-z]*Activity' | tail -n 1)"; marca "ABRIR CARGADA $k" "$P" 40; done
# Una que no existe: Lurveta abre su portada, pero esa publicación no está. Lo dice, y nunca «Abrí»
busca mentira; TIT='Motor 3D'; pide_segunda; al_decirlo inexistente 60; TIT=Alive; marca 'ABRIR LA QUE NO EXISTE' "$P" 40
gancho "--es oido 'gracias'" 2; $ADB shell input keyevent 3; sleep 1
decir 'nexa como me fue hoy en lurveta' 1
espera_n 'panel: dice «Hoy llevas 38' 1 25; oye_ya 24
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
