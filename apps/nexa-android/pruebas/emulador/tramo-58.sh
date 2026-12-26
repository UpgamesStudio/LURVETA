# Tramo 58 (0.7): el aviso urgente de «Contesto por ti» no se pierde. Con el servidor, sin conexión, sin cupo, en un chat donde Nexa ya no contesta,
# con la app cerrada por el sistema y con el celular dormido. Las frases salen de pruebas/apoyo y no se muestran: el registro de esta prueba es público. El 59 es este mismo en la versión pública.
preparar
P='contesto:|mensajes: acceso|panel: página|WAFALSO RESPUESTA|prueba: (contesto|frases)'
server() { curl -s -H 'Authorization: Bearer prueba' "http://localhost:8787/prueba?$1" > /dev/null; }
veces() { $ADB logcat -d -s ManosNexa | grep -c "$1"; }
# avisa: el texto de la notificación de lo urgente de esa persona, tal como quedó en la barra
avisa() { $ADB shell dumpsys notification --noredact 2>/dev/null | grep -A60 "pkg=$QUIEN " | grep -A3 "android.title=.*$1 te escribió algo urgente" | grep -m1 -o 'android.text=.*' | tr -d '\r'; }
barra() { gancho "--es wa_quita 1" 1; $ADB shell cmd statusbar expand-notifications; sleep 3; foto "$1"; $ADB shell cmd statusbar collapse; sleep 1; }
llega() { gancho "--es wa_aviso 'app=business;fijo=1;$1'" "${2:-1}"; }
# frase CLASE N: la N de esa clase, de las que solo tienen letras
frase() { awk -F'\t' -v e="$1" '$1==e && $2 ~ /^[A-Za-z ]+$/ {print $2}' "$DIR/../apoyo/apoyo-frases.txt" | sed -n "$2p"; }
F1="$(frase propia 1)"; F2="$(frase propia 2)"; F3="$(frase otra 1)"; F4="$(frase dudosa 1)"; F5="$(frase propia 3)"; F6="$(frase otra 2)"; F7="$(frase propia 4)"
echo "frases para la prueba: $(printf '%s\n' "$F1" "$F2" "$F3" "$F4" "$F5" "$F6" "$F7" | grep -c .)"
# nada_escrito: ¿alguna quedó en el registro del celular o en lo guardado?
nada_escrito() { local n=0 f; $ADB logcat -d > "$RUNNER_TEMP/todo.txt" 2>/dev/null; $ADB shell cat /data/data/$QUIEN/shared_prefs/nexa_ausencia.xml >> "$RUNNER_TEMP/todo.txt" 2>/dev/null
  for f in "$F1" "$F2" "$F3" "$F4" "$F5" "$F6" "$F7"; do n=$((n + $(grep -v 'PruebaOrden\|AdbShell\|am broadcast' "$RUNNER_TEMP/todo.txt" | grep -ciF "$f"))); done; echo "escrito en el celular: $n"; rm -f "$RUNNER_TEMP/todo.txt"; }
despues() { sleep 3; gancho "--es oido 'después'" 2; }
manos_de_prueba() { gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es wa_prueba 1" 1; gancho "--es contesto_ritmo 1500" 1; }
# solo las que están puestas: Android lista aparte las que ya sonaron o se quitaron. puestas: la hora y su margen, tal como las tiene Android
puestas() { $ADB shell dumpsys alarm | tr -d '\r' | sed '/[Rr]emoval history/,$d' | grep -A3 "tag=.*CONTESTO_RONDA"; }
ronda_puesta() { puestas | grep -c "tag="; }
margen() { puestas | grep -m1 -oE 'window=[^ ]+'; }
$ADB shell cmd notification allow_listener $QUIEN/com.lurveta.nexa.MensajesNexa; espera_n 'mensajes: acceso a notificaciones activo' 1 20
manos_de_prueba; gancho "--es contesto_borrar todo" 1; server 'resumen_lurveta=no&urgente_lurveta=no'
$ADB shell input keyevent 3; $ADB logcat -c || true
echo "=== EL AVISO URGENTE NO SE PIERDE ==="
echo "alarma antes de encender: $(ronda_puesta)"
decir 'nexa responde mis mensajes por dos horas' 2; espera_n 'panel: página «contesto por ti»' 1 25; espera_n 'panel: escuchando (una respuesta)' 1 25; gancho "--es oido 'empezar'" 1; espera_n 'contesto: encendido' 1 25; sleep 6
echo "alarma encendido: $(ronda_puesta)"; marca 'ENCENDIDO' "$P" 30

# 1. Con el servidor. Sale el aviso y Nexa contesta
llega "id=81;chat=Nati;textos=$F1"; espera_n 'WAFALSO RESPUESTA a Nati' 1 30; despues
echo "normal: $(avisa Nati)"; barra e58-1-normal
# otra vez antes de diez minutos: no repite el aviso
llega "id=81;chat=Nati;textos=$F1|[nexa]|$F2"; espera_n 'WAFALSO RESPUESTA a Nati' 2 30; sleep 2
echo "otra vez: avisos $(veces 'contesto: lo urgente ya te salió'), callado por los diez minutos $(veces 'contesto: lo urgente ya te había salido')"; nada_escrito; marca 'NORMAL' "$P" 40

# 2. El dueño escribió en ese chat: callada para todo, menos para avisarle a él
llega 'id=82;chat=Carlos;textos=Hola'; espera_n 'WAFALSO RESPUESTA a Carlos' 1 30
llega 'id=82;chat=Carlos;textos=Hola|[nexa]|yo:Ya te escribo' 4; llega 'id=82;chat=Carlos;textos=Hola|[nexa]|yo:Ya te escribo|Cuánto vale el reloj' 8
echo "escribió el dueño: respuestas $(veces 'WAFALSO RESPUESTA a Carlos'), avisos $(veces 'contesto: lo urgente ya te salió')"
gancho "--es wa_quita todo" 1; llega "id=82;chat=Carlos;textos=Hola|[nexa]|yo:Ya te escribo|Cuánto vale el reloj|$F3"; espera_n 'contesto: lo urgente ya te salió' 1 30; despues; sleep 3
echo "pide ayuda ahí: respuestas $(veces 'WAFALSO RESPUESTA a Carlos'), $(avisa Carlos)"; barra e58-2-callada; nada_escrito; marca 'ESCRIBIÓ EL DUEÑO' "$P" 40

# 3. Sin conexión y sin cupo: avisa el teléfono, y no dice que está contestando
gancho "--es wa_quita todo" 1; server falla=corte; llega "id=83;chat=Laura;textos=$F4"; espera_n 'contesto: lo urgente ya te salió' 1 40; despues
echo "sin conexión: respuestas $(veces 'WAFALSO RESPUESTA a Laura'), $(avisa Laura)"; barra e58-3-sin-conexion; nada_escrito; marca 'SIN CONEXIÓN' "$P" 30
gancho "--es wa_quita todo" 1; server falla=dia; llega "id=84;chat=Pedro;textos=$F6"; espera_n 'contesto: lo urgente ya te salió' 1 40; despues
echo "sin cupo: respuestas $(veces 'WAFALSO RESPUESTA a Pedro'), $(avisa Pedro)"; barra e58-4-sin-cupo; nada_escrito; marca 'SIN CUPO' "$P" 30
server falla=no; server urgente_lurveta=si
$ADB shell am broadcast -n $QUIEN/com.lurveta.nexa.RecordatorioAviso -a com.lurveta.nexa.CONTESTO_RONDA > /dev/null 2>&1; espera_n 'contesto: aviso de Lurveta (urgente)' 1 20; despues
echo "Lurveta, la primera vez: $(veces 'contesto: aviso de Lurveta (urgente)')"; marca 'LURVETA' "$P" 20

# 4. Android cierra la app (el proceso, de golpe) y la vuelve a abrir
cierra() { $ADB shell "kill -9 \$(pidof $QUIEN)"; espera_n 'mensajes: acceso a notificaciones activo' 1 60; sleep 8; }
cierra; echo "alarma tras cerrarla: $(ronda_puesta)"; manos_de_prueba; espera_n 'contesto: ronda' 1 5 > /dev/null; sleep 5
echo "Lurveta, tras cerrarla: $(veces 'contesto: aviso de Lurveta (urgente)')"
llega "id=81;chat=Nati;textos=$F1|[nexa]|$F2|$F5"; espera_n 'WAFALSO RESPUESTA a Nati' 1 30; sleep 2
echo "Nati tras cerrarla: respuestas $(veces 'WAFALSO RESPUESTA a Nati'), confundida con el dueño $(veces 'contesto: escribiste tú'), avisos $(veces 'contesto: lo urgente ya te salió'), callado por los diez minutos $(veces 'contesto: lo urgente ya te había salido')"
nada_escrito; marca 'APP CERRADA' "$P" 40
# la cierra justo cuando llegó la ayuda y todavía no la atendía: al volver la toma otra vez
gancho "--es contesto_ritmo 20000" 1; llega "id=85;chat=Sofia;textos=$F7" 2; $ADB logcat -c || true; cierra; echo "a medias: avisos antes de volver $(veces 'contesto: lo urgente ya te salió')"
manos_de_prueba; llega "id=85;chat=Sofia;textos=$F7"; espera_n 'contesto: lo urgente ya te salió' 1 30; despues; echo "a medias: $(avisa Sofia)"; nada_escrito; marca 'A MEDIAS' "$P" 40

# 5. El celular dormido a la fuerza. Este Android de prueba nunca apaga su procesador: el reloj de siempre se pone lejísimos y solo queda la alarma
gancho "--es contesto_vigia 90000000" 1; server 'urgente_lurveta=no'; gancho "--es contesto_ritmo -1" 1
$ADB shell am broadcast -n $QUIEN/com.lurveta.nexa.RecordatorioAviso -a com.lurveta.nexa.CONTESTO_RONDA > /dev/null 2>&1; sleep 5
apaga; $ADB shell "dumpsys battery unplug; dumpsys batterystats --reset; dumpsys deviceidle force-idle deep" | tr -d '\r' | tail -2; $ADB logcat -c || true
pedidos() { grep -c "$1" "$S/servidor-prueba${SUFIJO}.txt"; }
N0=$(pedidos 'GET /notificaciones/'); T0=$(date +%s)
llega "id=86;chat=Jorge;textos=$F1" 0; espera_n 'WAFALSO RESPUESTA a Jorge\|contesto: lo urgente ya te salió' 1 60; echo "dormido, Business: $(( $(date +%s) - T0 )) s, $($ADB shell dumpsys deviceidle get deep | tr -d '\r'), $(avisa Jorge)"
echo "despierto mientras atiende: $($ADB shell dumpsys power | grep -c "PARTIAL_WAKE_LOCK.*nexa:contesto")"; foto e58-5-dormido
# dos rondas: lo que Android tarda de verdad entre una y otra, con el celular dormido
for i in $(seq 1 135); do [ "$(veces 'contesto: ronda')" -ge 2 ] && break; sleep 10; done
echo "dormido, rondas: $(veces 'contesto: ronda') en $(( $(date +%s) - T0 )) s, pedidos $(( $(pedidos 'GET /notificaciones/') - N0 )), $($ADB shell dumpsys deviceidle get deep | tr -d '\r')"
echo "entre rondas: $($ADB logcat -d -v epoch -s ManosNexa | grep 'contesto: ronda' | awk '{print int($1)}' | awk 'NR>1{printf "%d s ", $1-a} {a=$1}')"
sleep 3; echo "la siguiente quedó puesta: $(ronda_puesta)"; echo "quedó despierto: $($ADB shell dumpsys power | grep -c "PARTIAL_WAKE_LOCK.*nexa:contesto")"
$ADB shell dumpsys batterystats --charged $QUIEN | tr -d '\r' | grep -iE 'wake lock.*contesto|wakeup alarm|CONTESTO_RONDA' | head -8
$ADB shell "dumpsys deviceidle unforce; dumpsys battery reset"; $ADB shell input keyevent 224; $ADB shell input keyevent 82; nada_escrito; marca 'DORMIDO' "$P" 40

# 5b. Si Android quita el permiso de las alarmas exactas: usa la de antes, sin caerse y sin abrir ninguna pantalla
echo "con permiso: $(margen)"; $ADB shell input keyevent 3; sleep 2; gancho "--es contesto_sin_exactas si" 3
echo "sin permiso: $(margen), puestas $(ronda_puesta), delante $($ADB shell dumpsys activity activities | tr -d '\r' | grep -m1 -oE 'topResumedActivity=.*' | grep -c "$QUIEN")"; gancho "--es contesto_sin_exactas no" 2; echo "con permiso otra vez: $(margen)"
$ADB shell appops set $QUIEN SCHEDULE_EXACT_ALARM deny > /dev/null 2>&1; sleep 3; echo "negado por Android: puestas $(ronda_puesta), $(margen)"; $ADB shell appops set $QUIEN SCHEDULE_EXACT_ALARM default > /dev/null 2>&1; sleep 2

# 6. Reiniciar el celular y actualizar la app: la alarma vuelve. Apagar «Contesto por ti»: se quita
$ADB install -r "$S/$CUAL" > /dev/null; sleep 12; echo "alarma tras actualizar: $(ronda_puesta)"
reinicia; sleep 25; echo "alarma tras reiniciar: $(ronda_puesta)"; marca 'TRAS REINICIAR' "$P" 30
gancho "--es oido_prueba 1" 1; decir 'nexa ya volví' 2; espera_n 'contesto: apagado' 1 30; sleep 5; foto e58-6-resumen; gancho "--es oido 'listo'" 2; echo "alarma apagado: $(ronda_puesta)"; puestas; marca 'APAGADO' "$P" 30
gancho "--es contesto_borrar todo" 1
