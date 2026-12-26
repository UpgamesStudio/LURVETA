# Tramo 25 (0.7, lámina 20): Word, Excel y presentaciones, y lo que queda guardado
preparar
. "$DIR/creaciones.sh"
gancho "--es oido_prueba 1" 1
$ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
crea 'crea=si'
echo "=== 0.7 DOCUMENTOS ==="

# Una carta (con el celular apagado), un Excel que se corrige y una presentación que se ensaya
gancho "--es chat_prueba si" 1
decir 'nexa hazme una carta para mi jefe pidiendo permiso el viernes' 1; espera_n 'panel: dice «Ya l[ao] estoy haciendo' 1 25; marca 'SE PIDE LA CARTA' "$P" 40
apagado "crea 'creacion=termina'"
espera_n 'panel: dice «Te hice la carta' 1 90; marca 'CARTA LISTA AL ENCENDER' "$P" 40; $ADB logcat -c || true; gancho "--es chat_prueba si" 1
gancho "--es oido 'ábrela'" 1; espera_n 'creaciones: se ve' 1 30; sleep 3; foto e23-21-carta
$ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
$ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:1 --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'Laura'" || true
$ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:1 --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:3005550105 --bind data2:i:2" || true; sleep 2
decir 'nexa mandasela a Laura por WhatsApp' 1; espera_n 'La envío así' 1 30; sleep 1; foto e23-25-enviar
gancho "--es oido 'todavía no'" 3; echo "enviados tras el no: $($ADB logcat -d -s ManosNexa | grep -c 'WAFALSO ENVIADO el archivo')"
decir 'nexa mandasela a Laura por WhatsApp' 1; espera_n 'La envío así' 2 30; gancho "--es oido 'sí, envíala'" 1; espera_n 'panel: dice «Listo, le envié a Laura' 1 40; gancho "--es oido 'gracias'" 3
marca 'LA CARTA' "$P" 70; $ADB logcat -c || true
$ADB shell input keyevent 3; sleep 1
decir 'nexa mis gastos del mes en excel y que me sume' 1; espera_n 'creaciones: empezó excel' 1 20 ; [ "$(cuantas)" -ge 2 ] || { decir 'nexa hazme un excel con mis gastos del mes y que me sume' 1; }
espera_n 'panel: dice «Ya l[ao] estoy haciendo' 1 25; crea 'creacion=termina'; espera_n 'creaciones: se ve' 1 30; sleep 3; foto e23-22-excel
decir 'nexa agregale una fila que me falto, el celular, 45 mil' 1; espera_n 'panel: dice «Ya l[ao] cambio' 1 25; crea 'creacion=termina'; espera_n 'panel: dice «Listo, l[ao] cambié' 1 25; sleep 1; foto e23-23-cambia
gancho "--es oido 'así está bien'" 3
decir 'nexa guardalo en el celular' 1; espera_n 'panel: dice «Listo, l[ao] guardé en Descargas' 1 30; $ADB pull "$($ADB shell 'ls /sdcard/Download/*.xlsx | head -1' | tr -d '\r')" "$S/e23-gastos.xlsx" > /dev/null 2>&1 || true
python3 -c 'import zipfile,re,sys; z=zipfile.ZipFile(sys.argv[1]); t=z.read("xl/worksheets/sheet1.xml").decode(); print("XLSX: fórmulas", len(re.findall("<f>",t)), "· 1460000", "1460000" in t)' "$S/e23-gastos.xlsx" || echo "XLSX: no se pudo leer"
marca 'EL EXCEL' "$P" 70; $ADB logcat -c || true
$ADB shell input keyevent 3; sleep 1
decir 'nexa hazme una presentacion del sistema solar' 1; espera_n 'panel: dice «Ya l[ao] estoy haciendo' 1 25; crea 'creacion=termina'; espera_n 'creaciones: se ve' 1 30; sleep 3; foto e23-24-presentacion
gancho "--es oido 'ensayar'" 6; gancho "--es oido 'la que sigue'" 6; gancho "--es oido 'gracias'" 3
marca 'LA PRESENTACION' "$P" 60; $ADB logcat -c || true

# Lo guardado, sin internet también, y borrar preguntando
curl -s -H 'Authorization: Bearer prueba' -H 'Content-Type: application/json' -d '{"clase":"pagina","pedido":"una pagina del ciclo del agua"}' http://localhost:8787/creaciones > /dev/null; crea 'creacion=termina'
decir 'nexa que tengo guardado' 1; espera_n 'panel: dice «Tienes cuatro' 1 25; sleep 1; foto e23-04-mias
gancho "--es oido 'la de los gastos'" 1; espera_n 'panel: dice «Aquí está: gastos del mes' 1 25
decir 'nexa abre mi pagina' 1; espera_n 'panel: dice «Aquí está: el ciclo del agua' 1 40; sleep 3; $ADB shell input keyevent 3
$ADB shell svc wifi disable; $ADB shell svc data disable; sleep 3
decir 'nexa abre mi pagina' 1; espera_n 'panel: dice «Aquí está: el ciclo del agua' 2 40; sleep 3; js 'document.querySelector("h1").textContent'
$ADB shell svc wifi enable; $ADB shell svc data enable; sleep 6
decir 'nexa borra mi pagina' 1; espera_n 'panel: dice «¿Borro la página' 1 25; gancho "--es oido 'no'" 3; echo "después del no: $(cuantas)"
decir 'nexa borra mi pagina' 1; espera_n 'panel: dice «¿Borro la página' 2 25; gancho "--es oido 'sí'" 1; espera_n 'panel: dice «Listo, l[ao] borré' 1 25; echo "después del sí: $(cuantas)"
marca 'LO GUARDADO' "$P" 90
