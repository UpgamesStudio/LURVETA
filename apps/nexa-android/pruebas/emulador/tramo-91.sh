# Tramo 91 (pruebas independientes, fila 9): las pruebas de texto dentro de Android, y frases nuevas de ajustes, alarmas y recordatorios
echo "=== PRUEBAS DE TEXTO EN ANDROID ==="
BT="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"; W="$RUNNER_TEMP/art"; mkdir -p "$W/c"
J=apps/nexa-android/android/app/src/main/java/com/lurveta/nexa
L="$(grep -oE '\$J/[A-Za-z]+\.java' .github/workflows/nexa-android-emulador.yml | sort -u | sed "s#\$J#$J#")"
javac -nowarn --release 11 -d "$W/c" $L apps/nexa-android/pruebas/*.java 2>&1 | grep -v '^Note' | tail -5
"$BT/d8" --min-api 29 --output "$W/pruebas.jar" $(find "$W/c" -name '*.class') 2>&1 | tail -3
$ADB push "$W/pruebas.jar" /data/local/tmp/pruebas.jar > /dev/null; $ADB push apps/nexa-android/pruebas/habla.txt /data/local/tmp/ > /dev/null; $ADB push apps/nexa-android/pruebas/habla-nuevas.txt /data/local/tmp/ > /dev/null; $ADB push apps/nexa-android/pruebas/habla-tercera.txt /data/local/tmp/ > /dev/null
art() { timeout 240 $ADB shell "cd /data/local/tmp; CLASSPATH=/data/local/tmp/pruebas.jar app_process /system/bin $*; echo salida=\$?" 2>&1 | tr -d '\r'; }
for f in apps/nexa-android/pruebas/*Prueba.java; do c="$(basename "$f" .java)"; case "$c" in HablaPrueba|ContratoPrueba) continue;; esac; echo "en Android $c: $(art com.lurveta.nexa.$c | grep -vE '^✓' | tail -4 | tr '\n' ' ' | cut -c1-700)"; done
echo "en Android HablaPrueba: $(art com.lurveta.nexa.HablaPrueba habla.txt 101 habla-nuevas.txt 40 habla-tercera.txt 30 | tr '\n' ' ' | cut -c1-900)"
PRE9=e91; listo9; lista9 a.txt
