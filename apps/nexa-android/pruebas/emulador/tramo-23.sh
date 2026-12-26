# Tramo 23 (0.7, lámina 18): páginas pedidas hablando y hechas con el celular apagado
preparar
. "$DIR/creaciones.sh"
gancho "--es oido_prueba 1" 1
$ADB shell input keyevent 3; sleep 2; $ADB logcat -c || true
echo "=== 0.7 PAGINAS ==="

# 1. Sin eso en el servidor, y con un plan que no lo trae: lo dice una vez y se lo explica igual
crea 'crea=no'
decir 'nexa hazme una pagina del ciclo del agua' 1; espera_n 'panel: dice «Eso es una página. Todavía no puedo' 1 25; gancho "--es oido 'no'" 3
crea 'crea=gratis'
decir 'nexa hazme una pagina del ciclo del agua' 1; espera_n 'panel: dice «Eso es una página. Crear páginas' 1 25; sleep 1; foto e23-05-plan
gancho "--es oido 'explícamelo'" 1; espera_n 'panel: dice «Lurveta es una plataforma' 1 25; gancho "--es oido 'gracias'" 3
marca 'SIN PLAN' "$P" 40; $ADB logcat -c || true

# 2. Una página, con el celular apagado mientras se hace
crea 'crea=si'
decir 'nexa hazme una pagina del ciclo del agua pa mi hermanito' 1; espera_n 'panel: dice «Ya l[ao] estoy haciendo' 1 25; sleep 3; foto e23-01-haciendo
marca 'SE PIDE LA PAGINA' "$P" 40
apagado "crea 'creacion=revisa'; crea 'creacion=termina'"
espera_n 'panel: dice «Listo, hice la página del ciclo del agua' 1 90; sleep 1
echo "avisos de la página: $($ADB shell dumpsys notification --noredact 2>/dev/null | grep -c 'Tu página ya está')"
marca 'PAGINA LISTA AL ENCENDER' "$P" 40; $ADB logcat -c || true

# 3. La página: se abre, se lee, se corrige hablando, se deshace y se comparte
gancho "--es oido 'ábrela'" 1; espera_n 'creaciones: se ve' 1 30; sleep 3; foto e23-02-pagina
js 'document.querySelector("h1").textContent + " · scripts con red: " + (typeof fetch) + " · ancho " + (document.documentElement.scrollWidth <= innerWidth)'
js 'fetch("http://10.0.2.2:8787/creaciones").then(()=>{window.__r="SALIÓ A LA RED"},()=>{window.__r="sin red"}),1'; js 'window.__r'
decir 'nexa leemela' 5; decir 'nexa callate' 2
decir 'nexa ponle un ejemplo con el rio Bogota' 1; espera_n 'panel: dice «Ya l[ao] cambio' 1 25; sleep 1; foto e23-06-cambiando
crea 'creacion=termina'; espera_n 'panel: dice «Listo, l[ao] cambié' 1 25; sleep 1; foto e23-07-cambio
gancho "--es oido 'deshacer'" 1; espera_n 'panel: dice «Listo, quedó como estaba antes' 1 25; sleep 2
decir 'nexa compartela' 1; espera_n 'panel: dice «¿Creo el enlace' 1 25; sleep 1; foto e23-03-compartir
gancho "--es oido 'no'" 3; echo "enlaces tras el no: $(curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/creaciones | grep -c 'lurveta.com/c/')"
decir 'nexa compartela' 1; espera_n 'panel: dice «¿Creo el enlace' 2 25; gancho "--es oido 'sí, créalo'" 1; espera_n 'panel: dice «Listo, ya está el enlace' 1 25; gancho "--es oido 'a nadie'" 3
echo "enlaces tras el sí: $(curl -s -H 'Authorization: Bearer prueba' http://localhost:8787/creaciones | grep -c 'lurveta.com/c/')"
decir 'nexa cierra el enlace' 1; espera_n 'panel: dice «Listo, cerré el enlace' 1 25; gancho "--es oido 'gracias'" 3
marca 'LA PAGINA' "$P" 90; $ADB logcat -c || true

# 4. Si no le sale, lo dice
$ADB shell input keyevent 3; sleep 1
crea 'crea=si'; decir 'nexa hazme una pagina de los volcanes' 1; espera_n 'panel: dice «Ya l[ao] estoy haciendo' 1 25; crea 'creacion=falla'; espera_n 'panel: dice «No me salió la página' 1 25; sleep 1; foto e23-08-no-salio; toca 'Cerrar'
marca 'NO SALE' "$P" 90
