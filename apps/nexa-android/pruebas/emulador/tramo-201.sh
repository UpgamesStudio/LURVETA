# Tramo 201 (pruebas independientes de la 0.7.2): órdenes de todos los días, dichas de usted y de tú, como habla la gente. Contactos inventados y todo simulado.
PERMISOS="SEND_SMS CAMERA READ_CALENDAR"; PRE9=e201; ESPERA9=16
preparar; . "$DIR/frases-comun.sh"; contactos9; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es chat_prueba si" 1; gancho "--es rec_limpia 1" 1; $ADB shell settings put system screen_brightness_mode 0
$ADB shell cmd notification allow_listener $QUIEN/com.lurveta.nexa.MensajesNexa > /dev/null 2>&1
n=0; while IFS= read -r f <&8; do [ -z "$f" ] && continue; n=$((n+1)); i=$(printf '%02d' $n)
  [ "$f" = "qué me escribió Nati" ] && gancho "--es wa_aviso 'id=91;app=whatsapp;chat=Nati;textos=ya salí del trabajo'" 2
  una9 "$i" "$f"; echo "cima: $($ADB shell dumpsys window | grep -m1 mCurrentFocus | tr -d '\r' | grep -oE '[a-z]+\.[A-Za-z0-9_./]+' | head -1) linterna: $($ADB shell dumpsys media.camera | grep -ciE 'torch.*(on|available_on)|torchModeStatus.*2')"; done 8<<'L'
póngame una alarma pa las seis y media de la mañana
despiérteme mañana a las cinco
recuérdeme sacar la basura a las ocho de la noche
dígale a mamita que ya voy pa la casa
mándale un mensaje a Nati que diga llego en diez minutos
márcale a mamita
ábrame el whatsapp
métete a los ajustes
súbale al volumen
bájele al volumen
bájele todo el volumen
ponga el celular en silencio
prenda la linterna
apague la linterna
qué hora es
a cómo estamos hoy
cuánta pila me queda
súbale el brillo a la pantalla
apágueme el wifi
búscame en google dónde queda Girardot
cómo llego a la terminal de Bogotá
qué me escribió Nati
contéstele que bueno
qué tengo pa hoy
hágame un favor abra la calculadora
qué puedes hacer
L
echo "--- FIN DEL 201 ---"
