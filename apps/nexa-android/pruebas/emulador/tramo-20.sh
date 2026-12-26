# Tramo 20 (0.7): Lurveta OS como inicio del celular, con Nexa por dentro. Solo en la versión de prueba. La pantalla en sí la prueba
# apps/lurveta-os-inicio; aquí, que las dos partes se entiendan y que siempre haya salida.
case "${COMO:-}" in publica-*) QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden";; esac
preparar
P='paso:|fin ok|panel: dice|inicio:|horizonte: guardada|horizonte: de vuelta|panel: escucha'
N=$QUIEN; IN="$N/com.lurveta.os.InicioActivity"
al_frente() { $ADB shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -oE '[A-Za-z0-9_.]+/[A-Za-z0-9_.$]+' | head -1; }
# «uiautomator dump» apaga la accesibilidad mientras mira, y con ella a Nexa: la pantalla la mira ella misma
VE=0; pantalla() { local i; for i in 1 2 3 4; do VE=$((VE + 1)); gancho "--es que_se_ve $RANDOM$VE" 1; $ADB logcat -d -v raw -s NexaVe | tac | awk '/^vuelta /{exit} {print}' | tac > "$S/v20.xml"; grep -q '^fin ' "$S/v20.xml" && grep -q '<node' "$S/v20.xml" && return 0; sleep 1; done; return 0; }
se_ve() { local i; for i in 1 2 3 4; do pantalla; grep -qE "$1" "$S/v20.xml" && { echo sí; return; }; sleep 2; done; echo no; }
toca() { pantalla; local b; b="$(python3 - "$S/v20.xml" "$1" <<'PY'
import re,sys
for n in re.findall(r'<node [^>]*>', open(sys.argv[1], encoding='utf-8', errors='replace').read()):
    if re.search(sys.argv[2], ' '.join(re.findall(r'(?:text|content-desc)="([^"]*)"', n)).strip()):
        a,b,c,d = map(int, re.search(r'bounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"', n).groups()); print((a+c)//2, (b+d)//2); break
PY
)"; [ -n "$b" ] || { echo "no encontré «$1»"; return 0; }; $ADB shell input tap $b; sleep "${2:-1}"; }
SIEMPRE="$($ADB shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME | tail -1 | tr -d '\r')"; echo "el inicio de siempre: $SIEMPRE"
$ADB shell cmd notification allow_listener $N/$N.MensajesNexa || true
for p in READ_CALENDAR WRITE_CALENDAR; do $ADB shell pm grant $N android.permission.$p > /dev/null 2>&1 || true; done
# Nexa lista de verdad (contesta lo que ve), y otra vez con sus ganchos de prueba: se pierden cada vez que Android la reinicia
lista() { local i m; for i in $(seq 1 30); do m="lista$RANDOM"; gancho "--es que_se_ve $m" 1; [ "$($ADB logcat -d -s NexaVe | grep -c "fin $m")" -gt 0 ] && break; done; gancho "--es oido_prueba 1" 1; gancho "--es wa_prueba 1" 1; }
lista; $ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
echo "=== 0.7 LURVETA OS DE INICIO ==="

# 1. Con la voz se abre, y no queda de inicio hasta que la persona lo diga
gancho "--es otra_aviso 'id=81;app=Mensajes;paquete=com.google.android.apps.messaging;titulo=Rosa;texto=Vienes hoy? Hice sancocho'" 2
gancho "--es otra_aviso 'id=82;app=Mensajes;paquete=com.google.android.apps.messaging;titulo=Tienda;texto=Tu codigo de acceso es 905527'" 2
gancho "--es oido 'gracias'" 2
$ADB shell "kill -9 \$(pidof $N:inicio) \$(pidof $N)"; sleep 3; lista; echo "en frío: inicio $($ADB shell pidof $N:inicio | tr -d '\r' | grep -c .)"
decir 'nexa pon Lurveta OS' 1
espera_n 'panel: dice «Este es Lurveta OS' 1 25; sleep 3
echo "al frente: $(al_frente)"; echo "tu inicio: $(se_ve 'Usar como mi inicio')"; foto e20-01-tu-inicio
gancho "--es oido 'gracias'" 2
$ADB shell input keyevent 3; sleep 3; echo "sin ponerlo: $(al_frente)"
marca 'SE ABRE' "$P" 40; $ADB logcat -c || true

# 2. Puesto de inicio: se conectan solos y la burbuja se guarda
$ADB shell pm enable $N/com.lurveta.os.Casa > /dev/null; $ADB shell cmd role add-role-holder android.app.role.HOME $N; sleep 3; lista
decir 'nexa recuerdame a las 11 y 50 de la noche llamar al taller' 5; gancho "--es oido 'gracias'" 3
$ADB shell input keyevent 3; espera_n 'inicio: al frente' 1 25; sleep 4
echo "botón de inicio: $(al_frente)"; echo "ofrece nexa: $(se_ve 'nexa')"; foto e20-02-inicio
decir 'nexa muéstrame mi día' 1; espera_n 'panel: dice «Esto es lo de hoy' 1 25; sleep 3
echo "mensaje en hoy: $(se_ve 'sancocho')"; echo "recordatorio en hoy: $(se_ve '[Ll]lamar al taller')"; echo "código en hoy: $(grep -c 905527 "$S/v20.xml")"; foto e20-03-hoy
gancho "--es oido 'gracias'" 3; $ADB shell input keyevent 3; sleep 2
marca 'PUESTO' "$P" 60; $ADB logcat -c || true

[ -n "${VISTA:-}" ] && { . "$DIR/vista.sh"; return 0; }
# 3. Nexa dentro del inicio: oye, pregunta y contesta allá
toca 'Hablar con Nexa' 1; espera_n 'inicio: tocó el micrófono' 1 15; sleep 1; foto e20-04-te-oye
echo "oyendo: $(se_ve 'Cancelar')"; toca '^Cancelar' 2; espera_n 'inicio: cancelar' 1 10; sleep 2
decir 'nexa recuerdame pagar el agua' 1; espera_n 'panel: dice «' 1 25; sleep 1; foto e20-05-pregunta; gancho "--es oido 'olvídalo'" 3; gancho "--es oido 'gracias'" 3
decir 'nexa abre los ajustes del celular' 1; espera_n 'inicio: detrás' 1 25; sleep 3; echo "abrió: $(al_frente)"; foto e20-06-otra-app
gancho "--es oido 'gracias'" 2; marca 'NEXA ADENTRO' "$P" 60; $ADB logcat -c || true

# 4. Si Nexa se cae, el inicio sigue; y al volver, se conectan otra vez
$ADB shell input keyevent 3; sleep 3; I="$($ADB shell pidof $N:inicio | tr -d '\r')"; $ADB shell "kill -9 \$(pidof $N)"; sleep 3
echo "inicio tras la caída: $([ -n "$I" ] && [ "$($ADB shell pidof $N:inicio | tr -d '\r')" = "$I" ] && echo igual || echo otro) · $(al_frente)"
espera_n 'inicio: conectado' 1 60; gancho "--es oido_prueba 1" 1; marca 'SE CAE' "$P" 30; $ADB logcat -c || true

# 5. La salida por voz, con otra app abierta
$ADB shell am start -a android.settings.SETTINGS > /dev/null 2>&1; sleep 3
decir 'nexa vuelve a mi inicio' 1; espera_n 'panel: dice «Volviste a tu inicio de siempre' 1 25; sleep 2; $ADB shell input keyevent 3; sleep 3
echo "salida: $([ "$(al_frente | cut -d/ -f1)" = "${SIEMPRE%%/*}" ] && echo sí || echo "no, $(al_frente)")"; foto e20-07-de-siempre
gancho "--es oido 'gracias'" 2; marca 'SALIDA' "$P" 30; $ADB logcat -c || true

# 5b. «Cámara con la mano»: se abre por voz, la persona la enciende, y al elegir la ventana de Nexa ella mira y contesta allá y en voz alta
curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?foto=si"; echo; $ADB shell pm grant $N android.permission.CAMERA > /dev/null 2>&1 || true
decir 'nexa abre la realidad aumentada' 1; espera_n 'panel: dice «Aquí está la cámara con la mano' 1 25; sleep 3; echo "cámara: $(al_frente)"; gancho "--es oido 'gracias'" 3; foto e20-08-camara
toca '^Empezar$' 1; M=0; for i in $(seq 1 40); do [ "$($ADB logcat -d -s LurvetaOS | grep -cE 'ra: [1-9][0-9.,]* miradas.*cámara [0-9]+ × [0-9]+')" -gt 0 ] && { M=1; break; }; sleep 1; done; echo "enciende: $M"; $ADB logcat -d -s LurvetaOS | grep -oE "cámara [0-9]+ × [0-9]+.*|no tiene cámara" | tail -1; sleep 2
toca 'Pregúntale a Nexa' 1; espera_n 'inicio: contestó a la cámara' 1 40; sleep 2; echo "contesta: $(se_ve 'taza azul')"; foto e20-09-que-hay-al-frente
$ADB logcat -d -s LurvetaOS | grep -oE 'ra: pide mirar [0-9]+' | tail -1
$ADB shell input keyevent 3; sleep 3; $ADB logcat -d -s LurvetaOS | grep -oE 'ra: cerrada al salir' | tail -1; gancho "--es oido 'gracias'" 2; marca 'CÁMARA CON LA MANO' "$P" 40; $ADB logcat -c || true

# 6. La pública no lo trae: ni la clase, ni el permiso de ser inicio, ni la orden
bash apps/lurveta-os-inicio/pruebas/no-en-la-publica.sh "$S/Nexa-publica.apk" || true
echo "peso: de prueba $(stat -c %s "$S/Nexa-prueba.apk") · pública $(stat -c %s "$S/Nexa-publica.apk")"
echo "memoria del inicio: $($ADB shell dumpsys meminfo $N:inicio 2>/dev/null | grep -m1 -E 'TOTAL PSS|TOTAL:' | tr -s ' ')"
echo "--- PÚBLICA SIN INICIO ---"
