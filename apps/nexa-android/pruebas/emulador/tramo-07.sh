# Tramo 07: el PIN dictado, diez veces seguidas. Comprueba que en todo lo que escribe el proceso de Nexa (también las
# líneas de Android, no solo las de Nexa) nunca aparecen las cifras del PIN de prueba ni sus palabras.
PERMISOS="CAMERA"
preparar
gancho "--es oido_prueba 1"
gancho "--es pin_prueba 1" 1
$ADB shell input keyevent 3; sleep 2
CRUDO7="$RUNNER_TEMP/nexa-crudo-07.txt"; : > "$CRUDO7"
# Con la etiqueta de quien escribe cada línea, para saber si fue Nexa o Android
guarda7() { $ADB logcat -d -v tag --pid="$($ADB shell pidof com.lurveta.nexa | tr -d '\r')" >> "$CRUDO7" 2>/dev/null || true; }
apaga7() { $ADB shell input keyevent 223; sleep 3; }
$ADB shell locksettings set-disabled false || true
$ADB shell locksettings set-pin 1234 || echo "no se pudo poner PIN"
sleep 2
echo "=== 0.6 PIN DIEZ VECES ==="
for k in 1 2 3 4 5 6 7 8 9 10; do
  $ADB logcat -c || true
  apaga7
  decir 'nexa abre los ajustes' 9
  gancho "--es secreto 'uno dos tres cuatro'" 9
  gancho "--es estado pin-$k" 1
  echo "vuelta $k: $($ADB logcat -d -s ManosNexa | grep -E 'prueba: estado pin-'$k':|desbloqueo: (listo|ese PIN no entró)' | sed 's/.*ManosNexa: //' | tr '\n' ' ')"
  guarda7
  $ADB shell input keyevent 3; sleep 2
done
echo "--- PIN DIEZ VECES ---"
echo "líneas revisadas del proceso de Nexa: $(wc -l < "$CRUDO7" | tr -d ' ')"
echo "veces que salieron las cifras o las palabras del PIN: $(grep -cE '(^|[^0-9])1234([^0-9]|$)|uno dos tres|1 2 3 4' "$CRUDO7" || true)"
# Dónde, con las cifras tapadas y la etiqueta de quien la escribió
grep -E '(^|[^0-9])1234([^0-9]|$)|uno dos tres|1 2 3 4' "$CRUDO7" | sed -E 's/1234/####/g; s/uno dos tres( cuatro)?/(palabras del PIN)/g; s/1 2 3 4/# # # #/g' | cut -c1-200 | head -n 10 | sed 's/^/  en: /' || true
$ADB shell locksettings clear --old 1234 || true
gancho "--es pin_prueba 0" 1

echo "=== 0.6 BILLETE REAL DE 2 MIL: lo que lee el lector de verdad (punto 44) ==="
# Fotos reales con la serie y la mano tapadas (billetes-reales/LEEME.md). Además: giradas, a media luz, sin el «2» grande,
# y el reverso sin el «2» ni el «DOS»: ahí no debe salir ningún valor, y nunca «mil pesos».
BR="$RUNNER_TEMP/billete-real"; mkdir -p "$BR"
cp apps/nexa-android/pruebas/emulador/billetes-reales/2000-frente.jpg "$BR/f.jpg"
cp apps/nexa-android/pruebas/emulador/billetes-reales/2000-reverso.jpg "$BR/r.jpg"
for f in "$BR"/*.jpg; do
  n=$(basename "$f")
  $ADB push "$f" "/data/local/tmp/$n" > /dev/null 2>&1 || true
  $ADB shell "chmod 644 /data/local/tmp/$n; run-as com.lurveta.nexa cp /data/local/tmp/$n files/$n" > /dev/null 2>&1 || true
done
# Las variantes se hacen en el teléfono (el Android de prueba no trae ImageMagick)
for v in "f.jpg>f-girado.jpg:girar=90" "r.jpg>r-girado.jpg:girar=180" "f.jpg>f-oscuro.jpg:luz=45" "r.jpg>r-oscuro.jpg:luz=45" \
         "f.jpg>f-sin2.jpg:tapar=150,40,305,230" "r.jpg>r-sin2.jpg:tapar=55,110,195,325" \
         "r.jpg>r-sin2-sindos.jpg:tapar=55,110,195,325;tapar=1220,640,1545,790"; do
  gancho "--es variante_foto '$v'" 2
done
echo "fotos del billete en el teléfono: $($ADB shell "run-as com.lurveta.nexa ls files" | grep jpg | tr '\r\n' '  ')"
$ADB logcat -c || true
for n in f r f-girado r-girado f-oscuro r-oscuro f-sin2 r-sin2 r-sin2-sindos; do
  gancho "--es lector_archivo $n.jpg" 1
  espera_n "LECTOR $n.jpg fin\|LECTOR $n.jpg falló\|LECTOR $n.jpg no se pudo" 1 40
done
$ADB logcat -d -s ManosNexa | grep 'prueba: LECTOR' | sed 's/.*prueba: //' || true
echo "--- LECTOR BILLETE REAL ---"
# Y por el camino de verdad: «¿de cuánto es este billete?» con dos fotos del frente
gancho "--es oido_prueba 1"
gancho "--es camara_fotos f.jpg,f.jpg" 1
$ADB logcat -c || true
decir 'nexa de cuanto es este billete' 1
espera_n 'billete: intento 1' 1 45
sleep 6
gancho "--es oido 'gracias'" 3
$ADB logcat -d -s ManosNexa | grep -E 'paso:|fin ok|billete:|lector:|panel: dice' | tail -n 20 || true
echo "--- BILLETE REAL POR LA CAMARA ---"
# Y el reverso sin el «2» ni el «DOS»: no dice ningún valor
gancho "--es camara_fotos r-sin2-sindos.jpg,r-sin2-sindos.jpg" 1
$ADB logcat -c || true
decir 'nexa de cuanto es este billete' 1
espera_n 'billete: intento' 1 45
sleep 25
gancho "--es oido 'no'" 4
$ADB logcat -d -s ManosNexa | grep -E 'paso:|fin ok|billete:|lector:|panel: dice' | tail -n 20 || true
echo "--- BILLETE SIN NUMERO POR LA CAMARA ---"

echo "=== 0.6 MIRA: «y este», «qué es esto», «mira esta moneda» (punto 44, su reporte: «cuando digo mira no funciona») ==="
FM='mirar:|billete: intento|cámara: foto|panel: dice|paso:|fin ok|prueba: olvidé'
# La escena anterior puede quedar preguntando («¿Quieres que Nexa lo mire por internet?»): se contesta y se cierra
gancho "--es oido 'no'" 4
$ADB shell input keyevent 3; sleep 4
# 1. Recién usada la cámara: «y este» mira otra vez por la cámara, en el mismo modo (billete)
gancho "--es camara_fotos r.jpg,r.jpg" 1
$ADB logcat -c || true
decir 'nexa y este' 1
espera_n 'fin ok' 1 60
sleep 4
gancho "--es oido 'gracias'" 3
marca 'Y ESTE TRAS LA CAMARA' "$FM" 30
# 2. Sin cámara reciente y sin la app de cámara delante: «qué es esto» pregunta, y «la pantalla» describe la pantalla
gancho "--es olvida_camara si" 1
$ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
decir 'nexa que es esto' 1
espera_n 'fin ok' 1 30
sleep 5
gancho "--es oido 'la pantalla'" 1
espera_n 'fin ok' 2 40
gancho "--es oido 'gracias'" 3
marca 'QUE ES ESTO SIN PISTA' "$FM" 30
# 3. Sin cámara reciente, «y ahora» no abre la cámara
gancho "--es olvida_camara si" 1
$ADB logcat -c || true
$ADB shell input keyevent 3; sleep 2
decir 'nexa y ahora' 1
espera_n 'fin ok' 1 40
gancho "--es oido 'gracias'" 3
marca 'Y AHORA SIN CAMARA' "$FM" 30
# 4. «Mira esta moneda»: la cámara al frente, no la pantalla
gancho "--es camara_fotos f.jpg" 1
$ADB logcat -c || true
decir 'nexa mira esta moneda' 1
espera_n 'cámara: foto' 1 45
sleep 4
gancho "--es oido 'gracias'" 3
marca 'MIRA ESTA MONEDA' "$FM" 30

echo "=== 0.6 ALMA: las frases que aprobó, sin repetir, y «más seria» vuelve a lo corto (punto 32) ==="
# El alma solo cambia lo que dice después de hacerlo: el volumen tiene que quedar igual que sin ella
FA2='alma:|panel: dice|fin ok|volumen'
gancho "--es alma si" 1
$ADB shell input keyevent 3; sleep 2
decir 'nexa volumen al 30' 1; espera_n 'fin ok' 1 30; gancho "--es oido 'gracias'" 3
$ADB logcat -c || true
for k in 1 2 3; do
  decir 'nexa sube el volumen' 1; espera_n 'fin ok' $k 30; gancho "--es oido 'gracias'" 3
done
echo "volumen tras subir tres veces: $($ADB shell cmd media_session volume --stream 3 --get 2>/dev/null | grep -o 'volume is [0-9]*' | head -1)"
decir 'nexa que hora es' 1; espera_n 'fin ok' 4 30; gancho "--es oido 'gracias'" 3
marca 'ALMA TIERNA' "$FA2" 40
decir 'nexa mas seria' 1; espera_n 'fin ok' 1 30; gancho "--es oido 'gracias'" 3
decir 'nexa sube el volumen' 1; espera_n 'fin ok' 2 30; gancho "--es oido 'gracias'" 3
decir 'nexa mas tierna' 1; espera_n 'fin ok' 3 30; gancho "--es oido 'gracias'" 3
marca 'ALMA SERIA' "$FA2" 40
gancho "--es alma no" 1

echo "=== 0.6 COSTUMBRES: dos al día, primero pide permiso y con su «sí» la propone (punto 34) ==="
# Ajustes hace de juego; un reloj fijo hace de «las 8:05 de la noche» de días seguidos
FC2='costumbre:|panel: dice|fin ok|prueba: costumbre'
delante() { $ADB shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity' | tr -d '\r'; }
gancho "--es costumbre_borrar si" 1
gancho "--es costumbre_tipo com.android.settings=juego" 1
for d in 19997 19998 19999; do gancho "--es costumbre_vio 'com.android.settings|juego|Ajustes|$d|20'" 1; done
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
# 1. El primer día que ya es costumbre: pide permiso; «sí» la deja propuesta
gancho "--es costumbre_reloj 20000|20|5" 1
gancho "--es costumbre_revisar si" 1
espera_n 'costumbre: pido permiso' 1 20
espera_n 'panel: escuchando (una respuesta)' 1 20
gancho "--es oido 'sí'" 1
espera_n 'costumbre: contestó' 1 20
sleep 4
# en el mismo día no vuelve a preguntar por ella
gancho "--es costumbre_reloj 20000|20|12" 1
gancho "--es costumbre_revisar si" 2
marca 'COSTUMBRE PERMISO' "$FC2" 30
# 2. Al día siguiente la propone ella; con «sí» abre la app
gancho "--es costumbre_reloj 20001|20|5" 1
gancho "--es costumbre_revisar si" 1
espera_n 'costumbre: propongo' 1 20
espera_n 'panel: escuchando (una respuesta)' 1 20
gancho "--es oido 'sí, ábrelo'" 1
espera_n 'costumbre: contestó' 1 20
sleep 5
echo "tras el sí, delante: $(delante)"
marca 'COSTUMBRE PROPUESTA' "$FC2" 30
# 3. De noche no habla primero
gancho "--es costumbre_reloj 20002|22|0" 1
gancho "--es costumbre_revisar si" 2
marca 'COSTUMBRE DE NOCHE' "$FC2" 20
gancho "--es costumbre_reloj real" 1
gancho "--es costumbre_tipo ninguno" 1
gancho "--es costumbre_borrar si" 1
$ADB shell input keyevent 3; sleep 2
