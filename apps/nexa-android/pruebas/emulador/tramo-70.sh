# Tramo 70 (pruebas de la pública, cuenta Gratis): cada función de Premium y de Avanzado dice qué es y con qué plan viene, y no se abre.
# Va como «70g»: la app pública con el servidor de prueba en Gratis (la lista entera de funciones, como la da modulos/nexus/planApp.js).
PERMISOS="READ_CALENDAR WRITE_CALENDAR ACCESS_FINE_LOCATION"
preparar
P='paso:|fin ok|panel: dice|panel: página|panel: hoja|automáticas:|programada:|creador:|luego:|contesto:|dia: |pase: |estilo: |mensaje del día: |encargos:|creaciones:|guía:|prueba: '
OF='viene con \|vienen con \|es de Premium'
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es dia_borrar 1" 1; gancho "--es auto_borrar 1" 1; gancho "--es pase_borrar 1" 1; gancho "--es estilo_borrar 1" 1; gancho "--es contesto_borrar todo" 1; gancho "--es wa_prueba 1" 1
$ADB shell cmd notification allow_listener com.lurveta.nexa/com.lurveta.nexa.MensajesNexa; sleep 3
$ADB shell appops set com.lurveta.nexa MANAGE_EXTERNAL_STORAGE allow || true; $ADB shell "dd if=/dev/urandom of=/sdcard/Download/musica.apk bs=1024 count=300" > /dev/null 2>&1 || true
$ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/nexus/app/plan | grep -oE '"plan":"[a-z]+","hasta"|"incluida":(true|false)' | sort | uniq -c
echo "=== CUENTA GRATIS ==="
# oferta NOMBRE 'frase' foto 'gancho de estado' ['respuesta previa' 'lo que preguntaría antes de decir el plan']
oferta() {
  $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; decir "nexa $2" 1
  # Si dice el plan de una vez, no se le contesta nada; si primero prepara y pregunta, se le contesta y queda anotado
  [ -n "${5:-}" ] && { espera_n "$6\|panel: dice «.*\($OF\)" 1 30; $ADB logcat -d -s ManosNexa | grep -q "panel: dice «.*\($OF\)" || { echo "$1, preparó y preguntó antes de decir el plan"; espera_n "$6" 1 10; gancho "--es oido '$5'" 1; }; }
  espera_n "panel: dice «.*\($OF\)" 1 25; sleep 2; foto "$3"
  echo "$1, lo dijo: $($ADB logcat -d -s ManosNexa | grep -c "panel: dice «.*\($OF\)")"
  # ¿Hay botón para ver el plan? Lo que Android ve en todas las ventanas, y si salió hoja
  $ADB shell "uiautomator dump --windows /sdcard/o.xml" > /dev/null 2>&1 || true
  echo "$1, botón: $($ADB shell cat /sdcard/o.xml 2> /dev/null | grep -ciE 'ver (premium|avanzado)'), hoja: $($ADB logcat -d -s ManosNexa | grep -cE "panel: hoja .*(viene con|encargo largo)|panel: página «sin plan»")"; $ADB shell rm -f /sdcard/o.xml
  gancho "--es oido 'no'" 3; [ -n "$4" ] && gancho "--es $4 1" 1; gancho "--es oido 'gracias'" 2
  echo "$1, tras el «no» insistió: $(( $($ADB logcat -d -s ManosNexa | grep -c "panel: dice «.*\($OF\)") - 1 ))"
  marca "$1" "$P" 40
}
oferta 'RUTINA SOLA' 'cuando conecte los audifonos baja el brillo' e70-01-rutina auto_estado
oferta 'COMPARAR' 'cual va mejor focus timer o mapa de notas' e70-02-comparar ''
oferta 'COMPARAR LA ULTIMA' 'como va mi ultima publicacion comparada con la anterior' e70-03-comparar-ultima ''
oferta 'TU DIA EN LURVETA' 'todos los dias a las 8 de la noche dime como me fue en lurveta' e70-04-dia-lurveta creador_horas
oferta 'ALERTA' 'avisame cuando focus timer llegue a mil descargas' e70-05-alerta creador_horas
oferta 'INFORME' 'los domingos a las 6 de la tarde dame el informe de lurveta' e70-06-informe creador_horas
oferta 'CONTESTO' 'responde mis mensajes mientras estoy en el gym por dos horas' e70-07-contesto '' 'empezar' 'panel: escuchando (una respuesta)'
oferta 'CONTESTO CON HORARIO' 'contesta por mi de 9 a 5 de lunes a sabado' e70-08-horario ''
oferta 'CONTESTO CON TRATO' 'a laura tratala de tu y con cariño' e70-09-trato ''
oferta 'DIA ARMADO' 'como me organizo hoy' e70-10-dia-armado dia_estado
oferta 'VARIOS CELULARES' 'pasa mis rutinas a mi otro celular' e70-11-varios pase_estado
oferta 'BURBUJA BLANCA' 'ponte blanca' e70-12-estilo estilo_estado
oferta 'PROBAR Y QUEDARSE' 'prueba el estilo brasa' e70-13-probar estilo_estado 'quédate así' 'estilo: probando brasa'
oferta 'TEMA DEL MENSAJE' 'hoy hablame de ciencia' e70-14-tema estilo_estado
oferta 'ENCARGO LARGO' 'buscame tres portatiles baratos y me avisas' e70-15-encargo ''
oferta 'PAGINA' 'hazme una pagina del ciclo del agua' e70-16-pagina ''
oferta 'MODELO' 'un reloj por dentro pa ver las piezas' e70-17-modelo ''
oferta 'DOCUMENTO' 'hazme una carta en word para pedir vacaciones' e70-18-documento ''
oferta 'PUBLICAR LUEGO' 'publica musica.apk en dos horas y ponle Musicor' e70-19-luego luego_estado 'dale' '¿Lo dejo listo para'
echo "subidas: $(grep -c 'POST /items/add' "$S/servidor-prueba${SUFIJO}.txt" || true); ausencias encendidas: $(grep -c 'POST /nexus/ausencia encendida=true' "$S/servidor-prueba${SUFIJO}.txt" || true); encargos: $(curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/casa/encargos | grep -o '"id"' | wc -l); creaciones: $(curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/creaciones | grep -o '"id"' | wc -l)"
marca 'NADA SE ABRIO' "$P" 5
# «Ver Premium» lleva a los planes dentro de la app; no compra nada
decir 'nexa cual va mejor focus timer o mapa de notas' 1; espera_n "panel: dice «.*\($OF\)" 1 25; sleep 1; gancho "--es oido 'ver premium'" 1; espera_n 'Te muestro los planes' 1 20; sleep 6; foto e70-20-ver-premium
echo "a la vista: $($ADB shell dumpsys window | grep -m1 -o 'mCurrentFocus.*' | tr -d '\r')"; gancho "--es oido 'gracias'" 2; marca 'VER PREMIUM' "$P" 30
$ADB shell input keyevent 3; gancho "--es wa_prueba 0" 1
