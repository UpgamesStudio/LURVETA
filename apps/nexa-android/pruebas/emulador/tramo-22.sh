# Tramo 22 (0.7, láminas 18 a 20): páginas, modelos 3D y documentos, hablando y con el celular apagado. El servidor es simulado, pero lo
# que entrega (la página, el visor con su modelo, el Word, el Excel y el PowerPoint) salió del servidor de verdad: pruebas/creaciones/
preparar
P='paso:|fin ok|panel: dice|panel: página|conversación: cerrada|creaciones:|archivo:|privado:|prueba: creación|prueba: toca|prueba: no hay|WAFALSO'
crea() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?$1" > /dev/null; }
js() { gancho "--es creacion_js '$1'" "${2:-3}"; }
toca() { gancho "--es creacion_toca '$1'" "${2:-3}"; }
cuantas() { curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/creaciones | grep -o '"id"' | wc -l; }
encendido() { timeout 420 bash -c 'until [ "$("$0" shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = "1" ]; do sleep 3; done' "$ADB"; }
# Apaga el celular de verdad (no lo reinicia), hace algo mientras está apagado y lo vuelve a encender con lo que tenía guardado
apagado() {
  touch "$RUNNER_TEMP/apagando"; $ADB logcat -c || true; $ADB shell reboot -p > /dev/null 2>&1 || true
  for k in $(seq 1 30); do pgrep -f -- "-avd nexa" > /dev/null || break; sleep 2; done; pkill -f -- "-avd nexa" 2>/dev/null || true; sleep 2
  echo "celular apagado: $(pgrep -f -- '-avd nexa' > /dev/null && echo no || echo si)"; eval "$1"
  nohup "$SDK/emulator/emulator" -port 5554 -avd nexa -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -no-snapshot -no-metrics -camera-back none -accel on > "$RUNNER_TEMP/emulador.log" 2>&1 &
  sleep 12; timeout 200 $ADB wait-for-device || true; encendido || echo "NO VOLVIÓ A ENCENDER"; $ADB root > /dev/null 2>&1 || true; sleep 5; timeout 60 $ADB wait-for-device || true
  $ADB shell settings put global hide_error_dialogs 1 || true; $ADB shell input keyevent 82 || true; echo "celular encendido otra vez"; gancho "--es oido_prueba 1" 1
}
gancho "--es oido_prueba 1" 1
$ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
echo "=== 0.7 CREACIONES ==="

# 1. Sin eso en el servidor, y con un plan que no lo trae: lo dice una vez y se lo explica igual
crea 'crea=no'
decir 'nexa hazme una pagina del ciclo del agua' 1; espera_n 'panel: dice «Eso es una página. Todavía no puedo' 1 25; gancho "--es oido 'no'" 3
crea 'crea=gratis'
decir 'nexa hazme una pagina del ciclo del agua' 1; espera_n 'panel: dice «Eso es una página. Crear páginas' 1 25; sleep 1; foto e22-05-plan
gancho "--es oido 'explícamelo'" 1; espera_n 'panel: dice «Lurveta es una plataforma' 1 25; gancho "--es oido 'gracias'" 3
marca 'SIN PLAN' "$P" 40; $ADB logcat -c || true

# 2. Una página, con el celular apagado mientras se hace
crea 'crea=si'
decir 'nexa hazme una pagina del ciclo del agua pa mi hermanito' 1; espera_n 'panel: dice «Ya la estoy haciendo' 1 25; sleep 3; foto e22-01-haciendo
marca 'SE PIDE LA PAGINA' "$P" 40
apagado "crea 'creacion=revisa'; crea 'creacion=termina'"
espera_n 'panel: dice «Listo, hice la página del ciclo del agua' 1 90; sleep 1
echo "avisos de la página: $($ADB shell dumpsys notification --noredact 2>/dev/null | grep -c 'Tu página ya está')"
marca 'PAGINA LISTA AL ENCENDER' "$P" 40; $ADB logcat -c || true

# 3. La página: se abre, se lee, se corrige hablando, se deshace y se comparte
gancho "--es oido 'ábrela'" 1; espera_n 'creaciones: se ve' 1 30; sleep 3; foto e22-02-pagina
js 'document.querySelector("h1").textContent + " · scripts con red: " + (typeof fetch) + " · ancho " + (document.documentElement.scrollWidth <= innerWidth)'
js 'fetch("http://10.0.2.2:8787/creaciones").then(()=>{window.__r="SALIÓ A LA RED"},()=>{window.__r="sin red"}),1'; js 'window.__r'
decir 'nexa leemela' 5; decir 'nexa callate' 2
decir 'nexa ponle un ejemplo con el rio Bogota' 1; espera_n 'panel: dice «Ya la cambio' 1 25; sleep 1; foto e22-06-cambiando
crea 'creacion=termina'; espera_n 'panel: dice «Listo, la cambié' 1 25; sleep 1; foto e22-07-cambio
gancho "--es oido 'deshacer'" 1; espera_n 'panel: dice «Listo, quedó como estaba antes' 1 25; sleep 2
decir 'nexa compartela' 1; espera_n 'panel: dice «¿Creo el enlace' 1 25; sleep 1; foto e22-03-compartir
gancho "--es oido 'no'" 3; echo "enlaces tras el no: $(curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/creaciones | grep -c 'lurveta.com/c/')"
decir 'nexa compartela' 1; espera_n 'panel: dice «¿Creo el enlace' 2 25; gancho "--es oido 'sí, créalo'" 1; espera_n 'panel: dice «Listo, ya está el enlace' 1 25; gancho "--es oido 'a nadie'" 3
echo "enlaces tras el sí: $(curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/creaciones | grep -c 'lurveta.com/c/')"
decir 'nexa cierra el enlace' 1; espera_n 'panel: dice «Listo, cerré el enlace' 1 25; gancho "--es oido 'gracias'" 3
marca 'LA PAGINA' "$P" 90; $ADB logcat -c || true

# 4. Un modelo 3D, también con el celular apagado
$ADB shell input keyevent 3; sleep 1
decir 'nexa un reloj por dentro pa ver las piezas' 1; espera_n 'panel: dice «Ya lo estoy haciendo' 1 25; sleep 5; foto e22-11-armando
marca 'SE PIDE EL MODELO' "$P" 40
apagado "crea 'creacion=termina'"
espera_n 'panel: dice «Listo, un reloj automático' 1 90
marca 'MODELO LISTO AL ENCENDER' "$P" 40; $ADB logcat -c || true
gancho "--es oido 'ábrelo'" 1; espera_n 'creaciones: se ve' 1 30; sleep 6; foto e22-12-modelo
js 'document.title + " · piezas " + nexa3d.M.piezas.length + " · triángulos " + nexa3d.tri() + " · abierto " + document.getElementById("abrir").value'
decir 'nexa abrelo' 4; js '"abierto " + document.getElementById("abrir").value'; foto e22-13-abierto
decir 'nexa que es el rotor' 1; espera_n 'panel: dice «Rotor' 1 25; js '"ficha " + document.getElementById("fnombre").textContent'; foto e22-15-pieza
decir 'nexa miralo por detras' 3; decir 'nexa cierralo' 4; js '"cerrado " + document.getElementById("abrir").value'
decir 'nexa guardalo' 1; espera_n 'panel: dice «¿Para qué lo quieres' 1 25; sleep 1; foto e22-14-guardar
gancho "--es oido 'para imprimirlo'" 1; espera_n 'panel: dice «Listo, lo guardé en Descargas' 1 60
decir 'nexa tomale una foto' 1; espera_n 'panel: dice «Listo, lo guardé en Descargas' 2 40
$ADB shell ls -la /sdcard/Download/ | sed 's/^/descargas: /'
$ADB pull "$($ADB shell 'ls /sdcard/Download/*.stl | head -1' | tr -d '\r')" "$S/e22-modelo.stl" > /dev/null 2>&1 || true
node -e 'const b=require("fs").readFileSync(process.argv[1]),n=b.readUInt32LE(80);let m=[1e9,1e9,1e9],M=[-1e9,-1e9,-1e9];for(let i=0;i<n;i++)for(let v=1;v<4;v++)for(let k=0;k<3;k++){const x=b.readFloatLE(84+i*50+v*12+k*4);m[k]=Math.min(m[k],x);M[k]=Math.max(M[k],x)}console.log("STL: "+n+" triángulos, entero "+(b.length===84+n*50)+", mide "+M.map((x,k)=>Math.round(x-m[k])).join(" × ")+" mm")' "$S/e22-modelo.stl" || echo "STL: no se pudo leer"
decir 'nexa hazme una pistola en 3d' 1; espera_n 'No hago armas' 1 25; gancho "--es oido 'gracias'" 3
marca 'EL MODELO' "$P" 90; $ADB logcat -c || true

# 5. Documentos: una carta (con el celular apagado), un Excel que se corrige y una presentación que se ensaya
$ADB shell input keyevent 3; sleep 1; gancho "--es chat_prueba si" 1
decir 'nexa hazme una carta para mi jefe pidiendo permiso el viernes' 1; espera_n 'panel: dice «Ya lo estoy haciendo' 1 25; marca 'SE PIDE LA CARTA' "$P" 40
apagado "crea 'creacion=termina'"
espera_n 'panel: dice «Te hice la carta' 1 90; marca 'CARTA LISTA AL ENCENDER' "$P" 40; $ADB logcat -c || true; gancho "--es chat_prueba si" 1
gancho "--es oido 'ábrela'" 1; espera_n 'creaciones: se ve' 1 30; sleep 3; foto e22-21-carta
$ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
$ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:1 --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'Laura'" || true
$ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:1 --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:3005550105 --bind data2:i:2" || true; sleep 2
decir 'nexa mandasela a Laura por WhatsApp' 1; espera_n 'La envío así' 1 30; sleep 1; foto e22-25-enviar
gancho "--es oido 'todavía no'" 3; echo "enviados tras el no: $($ADB logcat -d -s ManosNexa | grep -c 'WAFALSO ENVIADO el archivo')"
decir 'nexa mandasela a Laura por WhatsApp' 1; espera_n 'La envío así' 2 30; gancho "--es oido 'sí, envíala'" 1; espera_n 'panel: dice «Listo, le envié a Laura' 1 40; gancho "--es oido 'gracias'" 3
marca 'LA CARTA' "$P" 70; $ADB logcat -c || true
$ADB shell input keyevent 3; sleep 1
decir 'nexa mis gastos del mes en excel y que me sume' 1; espera_n 'creaciones: empezó excel' 1 20 ; [ "$(cuantas)" -ge 4 ] || { decir 'nexa hazme un excel con mis gastos del mes y que me sume' 1; }
espera_n 'panel: dice «Ya lo estoy haciendo' 1 25; crea 'creacion=termina'; espera_n 'creaciones: se ve' 1 30; sleep 3; foto e22-22-excel
decir 'nexa agregale una fila que me falto, el celular, 45 mil' 1; espera_n 'panel: dice «Ya lo cambio' 1 25; crea 'creacion=termina'; espera_n 'panel: dice «Listo, lo cambié' 1 25; sleep 1; foto e22-23-cambia
gancho "--es oido 'así está bien'" 3
decir 'nexa guardalo en el celular' 1; espera_n 'panel: dice «Listo, lo guardé en Descargas' 1 30; $ADB pull "$($ADB shell 'ls /sdcard/Download/*.xlsx | head -1' | tr -d '\r')" "$S/e22-gastos.xlsx" > /dev/null 2>&1 || true
python3 -c 'import zipfile,re,sys; z=zipfile.ZipFile(sys.argv[1]); t=z.read("xl/worksheets/sheet1.xml").decode(); print("XLSX: fórmulas", len(re.findall("<f>",t)), "· 1460000", "1460000" in t)' "$S/e22-gastos.xlsx" || echo "XLSX: no se pudo leer"
marca 'EL EXCEL' "$P" 70; $ADB logcat -c || true
$ADB shell input keyevent 3; sleep 1
decir 'nexa hazme una presentacion del sistema solar' 1; espera_n 'panel: dice «Ya la estoy haciendo' 1 25; crea 'creacion=termina'; espera_n 'creaciones: se ve' 1 30; sleep 3; foto e22-24-presentacion
gancho "--es oido 'ensayar'" 6; gancho "--es oido 'la que sigue'" 6; gancho "--es oido 'gracias'" 3
marca 'LA PRESENTACION' "$P" 60; $ADB logcat -c || true

# 6. Lo guardado, sin internet también, y borrar preguntando
decir 'nexa que tengo guardado' 1; espera_n 'panel: dice «Tienes cinco' 1 25; sleep 1; foto e22-04-mias
gancho "--es oido 'la de los gastos'" 1; espera_n 'panel: dice «Aquí está: gastos del mes' 1 25
$ADB shell svc wifi disable; $ADB shell svc data disable; sleep 3
decir 'nexa abre mi pagina' 1; espera_n 'panel: dice «Aquí está: el ciclo del agua' 1 40; sleep 3; js 'document.querySelector("h1").textContent'
$ADB shell svc wifi enable; $ADB shell svc data enable; sleep 6
decir 'nexa borra mi pagina' 1; espera_n 'panel: dice «¿Borro la página' 1 25; gancho "--es oido 'no'" 3; echo "después del no: $(cuantas)"
decir 'nexa borra mi pagina' 1; espera_n 'panel: dice «¿Borro la página' 2 25; gancho "--es oido 'sí'" 1; espera_n 'panel: dice «Listo, la borré' 1 25; echo "después del sí: $(cuantas)"
crea 'crea=si'; decir 'nexa hazme una pagina de los volcanes' 1; espera_n 'panel: dice «Ya la estoy haciendo' 1 25; crea 'creacion=falla'; espera_n 'panel: dice «No me salió la página' 1 25; sleep 1; foto e22-08-no-salio; toca 'Cerrar'
marca 'LO GUARDADO' "$P" 90
