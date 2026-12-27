# Tramo 157 (pruebas independientes): despertar con «nexa»: el detector de la app con audio, y el micrófono que abre y suelta
PERMISOS="CAMERA"
preparar; gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1
echo "=== 0.6.2 DETECTOR PROPIO: los modelos de la APK oyen «nexa» en audio grabado (el emulador no tiene micrófono) ==="
# Voces de espeak-ng hechas aquí mismo; el audio solo pasa por el emulador y no se guarda en ningún resultado.
command -v espeak-ng > /dev/null 2>&1 || { sudo apt-get install -y -q espeak-ng > /dev/null 2>&1 || true; }
AUD="$RUNNER_TEMP/oido-audio"; mkdir -p "$AUD"
n=0
for t in "nexa" "oye nexa" "hey nexa" "nexa, abre youtube" "conexión, anexo y nexo" "mañana hay reunión a las diez, no se te olvide" "alexa, pon música"; do
  n=$((n+1)); espeak-ng -v es-419 -w "$AUD/a$n.wav" "$t" 2> /dev/null || true
  [ -s "$AUD/a$n.wav" ] && $ADB push "$AUD/a$n.wav" /data/local/tmp/a$n.wav > /dev/null 2>&1 && \
    $ADB shell "cat /data/local/tmp/a$n.wav | run-as com.lurveta.nexa sh -c 'cat > files/a$n.wav'" > /dev/null 2>&1 || true
  echo "audio a$n: $t"
done
for n in 1 2 3 4 5 6 7; do gancho "--es oido_archivo a$n.wav" 1; done
espera_n 'prueba: detector propio en a7' 1 60
marca 'DETECTOR PROPIO EN AUDIO' 'prueba: detector propio' 20

echo "=== 0.6.10 TRAS DESPERTAR NO SE DESPIERTA SOLA: el mismo «nexa» no vuelve a despertarla al reabrir el micrófono ==="
for n in 1 2 4; do gancho "--es oido_archivo_reabrir a$n.wav" 1; done
espera_n 'prueba: detector propio tras despertar en a4' 1 60
marca 'NO SE DESPIERTA SOLA' 'prueba: detector propio' 20

echo "=== 0.6.3 OÍDO PROPIO CON MICRÓFONO: lo abre y se queda; el interruptor dice lo elegido; apagado lo suelta ==="
FM='prueba: estado de la escucha|escucha: el oído propio|escucha: «Despertar con Nexa» apagado'
gancho "--es oido_propio 0" 2; gancho "--es escucha 1" 2
gancho "--es oido_real 1" 2
espera_n 'escucha: el oído propio abre el micrófono' 1 60
sleep 20
gancho "--es estado_escucha encendido" 2
gancho "--es escucha 0" 2
espera_n 'escucha: «Despertar con Nexa» apagado; el oído propio suelta' 1 40
sleep 3
gancho "--es estado_escucha apagado" 2
gancho "--es escucha 1" 2
espera_n 'escucha: el oído propio abre el micrófono' 2 60
sleep 5
gancho "--es estado_escucha otra-vez" 2
marca 'MICROFONO DE VERDAD' "$FM" 60
gancho "--es oido_real 0" 2

echo "--- ESCRIBIR FIJO ---"
echo "=== 0.6.11 FILA 5: DESPIERTA SOLO CON «NEXA» Y PARECIDOS (detector de la APK con audio, sin micrófono) ==="
# Voces de espeak-ng y una música hecha aquí mismo (acordes y percusión con números, sin grabaciones de nadie).
# El audio solo pasa por el emulador y no se guarda en ningún resultado.
command -v espeak-ng > /dev/null 2>&1 || { sudo apt-get install -y -q espeak-ng > /dev/null 2>&1 || true; }
AUD="$RUNNER_TEMP/oido22"; mkdir -p "$AUD"
python3 - "$AUD/musica.wav" <<'PY'
import math, random, struct, sys, wave
sr = 16000; seg = 90; random.seed(7)
notas = [261.6, 329.6, 392.0, 440.0, 349.2, 293.7]
x = []
for i in range(sr * seg):
    t = i / sr; c = int(t / 2) % len(notas); f = notas[c]
    v = 0.18 * math.sin(2 * math.pi * f * t) + 0.12 * math.sin(2 * math.pi * f * 1.5 * t) + 0.08 * math.sin(2 * math.pi * f * 2 * t)
    v += 0.10 * math.sin(2 * math.pi * (f * 2 + 3 * math.sin(6 * t)) * t)          # una «voz» que canta encima
    if (i % (sr // 2)) < 800: v += random.uniform(-0.35, 0.35) * (1 - (i % (sr // 2)) / 800)   # golpe de batería
    x.append(max(-1, min(1, v)))
w = wave.open(sys.argv[1], "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
w.writeframes(b"".join(struct.pack("<h", int(v * 30000)) for v in x)); w.close()
PY
n=0
for t in "nexa" "oye nexa" "nexa, pon música" "ayer nexa me apagó la tele" "le dije a nexa que pusiera música" "conexión, anexo y nexo" "pásame el control de la tele"; do
  n=$((n+1)); espeak-ng -v es-419 -w "$AUD/f$n.wav" "$t" 2> /dev/null || true
  echo "audio f$n: $t"
done
for f in musica f1 f2 f3 f4 f5 f6 f7; do
  [ -s "$AUD/$f.wav" ] && $ADB push "$AUD/$f.wav" /data/local/tmp/$f.wav > /dev/null 2>&1 && \
    $ADB shell "cat /data/local/tmp/$f.wav | run-as $QUIEN sh -c 'cat > files/$f.wav'" > /dev/null 2>&1 || true
done
$ADB logcat -c || true
for f in musica f1 f2 f3 f4 f5 f6 f7; do gancho "--es oido_archivo $f.wav" 1; done
espera_n 'prueba: detector propio en f7' 1 120
marca 'DETECTOR CON MUSICA Y FRASES' 'prueba: detector propio' 20
echo "--- FIN DEL 157 ---"
