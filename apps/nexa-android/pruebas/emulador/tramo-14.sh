# Tramo 14 (0.6.9): la burbuja Horizonte, igual al diseño aprobado (nexa-rediseno/burbuja-nueva/horizonte), y la voz.
# Su pedido del 25 de diciembre: «ponle algo una animación o algo para que uno sepa que te escucha pq pareciera trabada o que
# espera un toque». Aquí se fotografía cada estado para ponerlo junto al diseño, y se mide que nunca esté quieta mientras oye.
hz() { gancho "--es horizonte '$1'" "${2:-1}"; }
# se_mueve NOMBRE: dos capturas seguidas; si son distintas, el dibujo se está moviendo
# En reposo se mira como siempre, con dos fotos seguidas: más fotos y más tiempo dejan entrar cambios ajenos a la burbuja
# (el reloj de arriba, el lanzador), y en reposo lo que importa es que la burbuja no dibuje nada
quieta_en() {
  timeout 15 $ADB exec-out screencap -p > "$S/.m1.png" || true; sleep 0.25
  timeout 15 $ADB exec-out screencap -p > "$S/.m2.png" || true
  if cmp -s "$S/.m1.png" "$S/.m2.png"; then echo "MOVIMIENTO $1: quieta"; else echo "MOVIMIENTO $1: se mueve"; cp "$S/.m1.png" "$S/reposo-1.png"; cp "$S/.m2.png" "$S/reposo-2.png"; fi
  rm -f "$S/.m1.png" "$S/.m2.png"
}
# Tres fotos con pausas distintas: un giro regular puede verse igual si dos fotos caen justo a una vuelta de distancia
se_mueve() {
  timeout 15 $ADB exec-out screencap -p > "$S/.m1.png" || true; sleep 0.25
  timeout 15 $ADB exec-out screencap -p > "$S/.m2.png" || true; sleep 0.6
  timeout 15 $ADB exec-out screencap -p > "$S/.m3.png" || true
  if cmp -s "$S/.m1.png" "$S/.m2.png" && cmp -s "$S/.m2.png" "$S/.m3.png"; then echo "MOVIMIENTO $1: quieta"; else echo "MOVIMIENTO $1: se mueve"; fi
  rm -f "$S/.m1.png" "$S/.m2.png" "$S/.m3.png"
}
preparar
gancho "--es oido_prueba 1" 1
gancho "--es alma si" 1
hz dibujo:1
$ADB shell cmd uimode night yes > /dev/null 2>&1 || true
$ADB shell am start -W -a android.settings.SETTINGS > /dev/null 2>&1 || true; sleep 3
$ADB logcat -c || true
echo "=== 0.6.9 HORIZONTE ==="

# 1. En reposo: una línea delgada en la orilla y el aro asomando
hz estado
sleep 1
foto e14-01-reposo
quieta_en REPOSO
donde() { $ADB exec-out screencap > "$S/.a"; sleep "$1"; $ADB exec-out screencap > "$S/.b"; python3 - "$S/.a" "$S/.b" <<'PY'
import sys,struct
a,b=(open(x,'rb').read() for x in sys.argv[1:3]); w,h=struct.unpack('<II',a[:8]); k=len(a)-w*h*4; f=[y for y in range(h) if a[k+y*w*4:k+(y+1)*w*4]!=b[k+y*w*4:k+(y+1)*w*4]]
if not f: print('DONDE: nada cambia')
else:
    c=[x for x in range(w) if any(a[k+(y*w+x)*4:k+(y*w+x)*4+4]!=b[k+(y*w+x)*4:k+(y*w+x)*4+4] for y in f[::max(1,len(f)//40)])]; print('DONDE: filas',f[0],'a',f[-1],'columnas',c[0] if c else '?','a',c[-1] if c else '?','de',w,'x',h)
PY
}
for k in 1 2 3 4 5 6; do donde 0.25; quieta_en "otra vez $k"; sleep 2; done; donde 20; $ADB logcat -d -v time -s ManosNexa | grep -vE "prueba:" | tail -5 | cut -c1-160
marca 'REPOSO' 'horizonte|boton:|prueba:' 30

# 2. Tocarla es hablar: oye ya, sin «Dime», sin hoja «Te escucho» y sin dial. Las dos notas cuando se abre el micrófono
gancho "--es dial abre" 0
espera_n 'horizonte: toque' 1 5        # se mide en cuanto el toque llegó (en el emulador la orden por adb a veces tarda)
foto e14-02-al-tocar
se_mueve AL_TOCAR
sleep 0.8
foto e14-03-atajos
hz estado
marca 'TOCAR' 'horizonte|panel:|dial:|prueba:' 40

# 3. Lo que oye llega: lo hace y lo dice en la lengüeta (el panel de texto no se ve)
gancho "--es oido 'qué hora es'" 0
espera_n 'panel: dice' 1 20
sleep 0.5
foto e14-04-responde
marca 'RESPONDE' 'horizonte|panel:|paso:|fin ok|prueba:' 40
# lo que sigue finge cada estado con el gancho: la conversación abierta no debe ponerse a oír sola en medio
gancho "--es oido 'gracias'" 4
gancho "--es ajuste_voz conversa=0,sonidos=1" 2

# 4. Oír, paso a paso: antes de abrirse el micrófono gira (como cuando piensa); abierto, la ola respira aunque haya silencio
hz cerrar 2
hz oir 0
sleep 0.3
foto e14-05-abriendo-microfono
se_mueve SIN_MICROFONO_AUN
hz abrio 0; hz nivel:0 0
sleep 1.2
foto e14-06-oye-en-silencio
se_mueve SILENCIO
sleep 3
se_mueve SILENCIO_LARGO
hz nivel:0.8 0; hz 'palabras:llama a mamita' 0
sleep 0.6
foto e14-07-oye-palabras
se_mueve CON_VOZ
marca 'OYE' 'horizonte|prueba:' 40

# 5. Piensa, hace, termina
hz pensar 0; sleep 0.8
foto e14-08-pensando
se_mueve PENSANDO
hz 'hacer:Abro WhatsApp' 0; sleep 0.8
foto e14-09-haciendo
hz 'hacer:Busco a Nati' 0; sleep 0.6
hz acabar 0; sleep 0.35
foto e14-10-hecho
sleep 2
marca 'TAREA' 'horizonte|prueba:' 40

# 6. Habla, pregunta, falla
hz 'decir:Listo, ya se lo mandé a Nati.' 0; sleep 0.9
foto e14-11-habla
hz 'preguntar:¿Se lo mando a Nati?|Sí|No' 0; sleep 1
foto e14-12-pregunta
hz 'fallar:No encontré a Nati en tus contactos.' 0; sleep 0.8
foto e14-13-fallo
sleep 4
marca 'HABLA' 'horizonte|prueba:' 40

# 7. Sin oído, a la izquierda, con el teléfono claro, el mensaje del día
hz sorda 1
foto e14-14-sin-oido
hz oye 1
hz izquierda 1; hz oir 0; hz abrio 0; sleep 1
foto e14-15-izquierda-oyendo
hz cerrar 1; hz derecha 1
$ADB shell cmd uimode night no > /dev/null 2>&1 || true; sleep 2
foto e14-16-claro
hz oir 0; hz abrio 0; sleep 1
foto e14-17-claro-oyendo
se_mueve CLARO_OYENDO
hz cerrar 1
hz dia 1
foto e14-18-borde-del-mensaje-del-dia
hz sindia 1
marca 'OTRAS' 'horizonte|boton: (movido|llevado)|prueba:' 90

# 8. Encima de un banco se esconde con su sonido y se quitan sus ventanas; al salir, vuelve
$ADB shell input keyevent 3; sleep 2
gancho "--es vetada_prueba com.android.settings" 2
$ADB shell am start -W -a android.settings.SETTINGS > /dev/null 2>&1 || true; sleep 3
foto e14-19-banco
hz estado
gancho "--es vetada_prueba ''" 1
$ADB shell input keyevent 3; sleep 3
hz estado
marca 'BANCO' 'horizonte|candado|prueba:' 40

# 9. La voz: la misma frase con la voz de antes y con la que Nexa elige (del motor de voz del emulador)
gancho "--es voz_muestra 'Listo, ya se lo mandé a Nati. Te lo mando en tres segunditos; si quieres que espere, dime espera.'" 2
espera_n 'prueba: voz, archivo listo despues' 1 40
for f in voz-antes voz-despues; do $ADB pull "/sdcard/Android/data/com.lurveta.nexa/files/$f.wav" "$S/e14-$f.wav" > /dev/null 2>&1 || true; done
ls -la "$S"/e14-voz-*.wav 2>/dev/null || echo "sin archivos de voz"
marca 'VOZ' 'prueba: voz|voz:' 40
