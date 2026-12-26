# Tramo 25 (0.7, lámina 13-5): «Contesto por ti» con tu horario y un trato para cada quien. Se pone hablando, pregunta una vez, empieza
# y para solo, y a cada quien le habla como se le dijo. Con un WhatsApp Business de mentira y el servidor de prueba.
preparar
# El horario que se pone aquí es de lunes a sábado de 8 a 6: si la prueba corre a esa hora, empezaría sola antes de tiempo. Se pone el reloj a las 5 de la mañana
$ADB shell settings put global auto_time 0; $ADB shell "date $(date -u +%m%d)0500$(date -u +%Y).00" > /dev/null; echo "reloj: $($ADB shell date +%H:%M)"
OYENTE=com.lurveta.nexa/com.lurveta.nexa.MensajesNexa
P='contesto:|panel: dice|panel: página|WAFALSO RESPUESTA|fin ok|prueba: horario'
$ADB shell cmd notification allow_listener $OYENTE; espera_n 'mensajes: acceso a notificaciones activo' 1 20
gancho "--es wa_prueba 1" 1; gancho "--es contesto_borrar todo" 1; gancho "--es contesto_ritmo 1200" 1; gancho "--es contesto_vigia 3000" 1; gancho "--es oido_prueba 1" 1
$ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
echo "=== 0.7 CONTESTO CON HORARIO ==="

# 1. El horario: lo dice entero, pregunta una vez, se corrige hablando y queda con el «sí»
decir 'nexa contesta por mi de 9 a 5 de lunes a sabado' 1; espera_n '¿Lo dejo así?' 1 25; gancho "--es contesto_hora mira" 1; sleep 1; foto e25-01-pregunta
gancho "--es oido 'mejor de 8 a 6'" 1; espera_n '¿Lo dejo así?' 2 25
gancho "--es oido 'sí, así está bien'" 1; espera_n 'contesto: horario puesto' 1 25; sleep 1; gancho "--es contesto_hora mira" 1; gancho "--es oido 'gracias'" 3
marca 'HORARIO' "$P" 40

# 2. El trato de cada quien, y verlo en su pantalla (la de la lámina)
decir 'nexa a los clientes nuevos hablales de usted, corto y diles que el corte vale 20 mil' 1; espera_n 'panel: dice «Listo, a los clientes nuevos' 1 25; gancho "--es oido 'gracias'" 3
decir 'nexa a laura tratala de tu y con cariño' 1; espera_n 'panel: dice «Listo, a Laura' 1 25; gancho "--es oido 'gracias'" 3
decir 'nexa a los proveedores solo recibeles el recado' 1; espera_n 'panel: dice «Listo, a los proveedores' 1 25; gancho "--es oido 'gracias'" 3
decir 'nexa como le hablas a cada quien' 1; espera_n 'panel: dice «Contesto por ti' 1 25; sleep 2; foto e25-02-trato; gancho "--es oido 'gracias'" 3
gancho "--es contesto_hora mira" 1
marca 'TRATO' "$P" 40

# 3. Llega la hora: empieza sola, sin hablar, y a cada quien como se le dijo
gancho "--es contesto_hora ya" 1; espera_n 'contesto: encendido' 1 25; sleep 3
echo "habló al empezar: $($ADB logcat -d -s ManosNexa | grep -c 'panel: dice')"
gancho "--es wa_aviso 'id=61;app=business;chat=Carlos Ruiz;textos=Buenas, cuánto vale el corte?'" 1; espera_n 'WAFALSO RESPUESTA a Carlos Ruiz' 1 25
gancho "--es wa_aviso 'id=62;app=business;chat=Laura Gomez;textos=Hola, estás?'" 1; espera_n 'WAFALSO RESPUESTA a Laura Gomez' 1 25
gancho "--es wa_aviso 'id=63;app=business;chat=Proveedor Carnes;textos=Le llevo el pedido el martes'" 1; espera_n 'WAFALSO RESPUESTA a Proveedor Carnes' 1 25
gancho "--es wa_aviso 'id=64;app=whatsapp;chat=Pedro;textos=Hola, cuánto vale?'" 6
marca 'A SU HORA' "$P" 60
grep -E "POST /nexus/ausencia|   trato:" "$S/servidor-prueba${SUFIJO}.txt" | tail -n 8; echo "--- LO QUE VIAJA ---"

# 4. «Ya volví»: cuenta qué pasó, y ese día no vuelve a empezar sola
decir 'nexa ya volvi' 1; espera_n 'panel: página «mientras no estabas»' 1 25; sleep 2; foto e25-03-resumen; $ADB shell uiautomator dump /sdcard/e25.xml > /dev/null 2>&1 || true
echo "resumen a la vista: $($ADB shell cat /sdcard/e25.xml 2> /dev/null | grep -o 'Escribió: «[^»]*»' | tr '\n' ' ')"; gancho "--es oido 'listo'" 3
gancho "--es contesto_hora suena" 5; gancho "--es contesto_hora mira" 1
marca 'YA VOLVI' "$P" 40

# 5. Quitar un día y quitarlo todo
decir 'nexa contesta por mi de 8 a 6 de lunes a sabado' 1; espera_n '¿Lo dejo así?' 1 25; gancho "--es oido 'sí'" 1; espera_n 'contesto: horario puesto' 1 20; gancho "--es oido 'gracias'" 3
decir 'nexa ya no contestes por mi los sabados' 1; espera_n '¿Lo dejo así?' 2 25; gancho "--es oido 'dale'" 1; espera_n 'contesto: horario puesto' 2 20; gancho "--es contesto_hora mira" 1; gancho "--es oido 'gracias'" 3
decir 'nexa contesta por mi de 2 a 4 los domingos' 1; espera_n '¿Lo dejo así?' 3 25; gancho "--es oido 'no'" 2; gancho "--es contesto_hora mira" 1; gancho "--es oido 'gracias'" 2
decir 'nexa quita el horario de contesto por ti' 1; espera_n 'panel: dice «Listo, quité el horario' 1 20; gancho "--es contesto_hora mira" 1
marca 'QUITAR' "$P" 60
gancho "--es contesto_borrar todo" 1; gancho "--es contesto_ritmo -1" 1; gancho "--es contesto_vigia -1" 1; gancho "--es wa_prueba 0" 1
