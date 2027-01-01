# Tramo 12 (0.6.7): actualizaciones de Nexa. Su pedido del 24 de diciembre: «agrega la alerta de actualizar que al
# presionar el botón de actualizar se descargue automáticamente y de la operación de instalar. y que no se pueda usar si
# no tienes la última versión», y «agrega el bloqueo también del lado del servidor». El servidor de prueba hace de Lurveta.
v() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?version=$1" > /dev/null || true; sleep 1; }
preparar
gancho "--es oido_prueba 1" 1
gancho "--es actualizar_prueba 1" 1
$ADB shell input keyevent 3; sleep 2
$ADB logcat -c || true
echo "=== 0.6.7 ACTUALIZAR ==="

# 1. El servidor de hoy, sin actualizaciones: nada se bloquea y lo dice claro
v nada
gancho "--es version_consulta 0" 4
decir 'nexa actualízate' 6
decir 'nexa qué hora es' 4
marca 'SERVIDOR DE HOY' 'paso:|fin ok|actualizar:|panel: dice' 30

# 2. Ya tiene la última
v igual
decir 'nexa actualízate' 6
marca 'IGUAL' 'paso:|fin ok|actualizar:|panel: dice' 30

# 3. Archivo dañado: no coincide con su SHA-256 → se borra y no se instala
v danada
decir 'nexa actualízate' 2; espera_n 'actualizar: archivo rechazado' 1 120; sleep 3
marca 'DANADA' 'paso:|fin ok|actualizar:|panel: dice|descarga' 40

# 4. Una APK de verdad que no es la versión anunciada (esta misma, anunciada como la siguiente) → no se instala
v otra
decir 'nexa hay una versión nueva' 2; espera_n 'actualizar: archivo rechazado\|instalador' 1 120; sleep 3      # baja 130 MB: se espera a que acabe, no un tiempo fijo
marca 'OTRA APK' 'paso:|fin ok|actualizar:|panel: dice' 60

# 5. Servidor caído: no bloquea
v caido
gancho "--es version_consulta 0" 4
decir 'nexa prende la linterna' 4
decir 'nexa apaga la linterna' 4
marca 'CAIDO' 'paso:|fin ok|actualizar:|panel: dice' 30

# 6. Obligatoria: el servidor rechaza esta versión (426) y la app solo deja actualizar
v obligatoria
decir 'nexa cuéntame qué es lurveta' 8
decir 'nexa prende la linterna' 5
gancho "--es oido 'no'" 3
marca 'OBLIGATORIA' 'paso:|fin ok|actualizar:|panel: dice|linterna' 40
v nada
gancho "--es version_consulta 0" 4
$ADB shell input keyevent 3; sleep 2
echo "=== fin del tramo 12 ==="
