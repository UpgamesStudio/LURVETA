# Tramo 56 (0.7): lo que le toca a una rutina o a un recordatorio mientras la persona habla con Nexa no se pierde ni la corta: espera, sale una
# sola vez y, si ya no tiene sentido, queda un aviso. También si Android cierra la app mientras esperaba. El 57 es este mismo en la versión pública.
preparar
P='paso:|fin ok|panel: dice|automáticas:|recordatorios:|plan: |conversación:|prueba: automática'
server() { curl -s -H 'Authorization: Bearer prueba' "http://localhost:8787/prueba?$1" > /dev/null; }
brillo() { $ADB shell settings get system screen_brightness | tr -d '\r'; }
veces() { $ADB logcat -d -s ManosNexa | grep -c "$1"; }
calla() { gancho "--es oido 'gracias'" 2; }
aviso() { $ADB shell dumpsys notification --noredact 2>/dev/null | grep -c "$1"; }
cable() { gancho "--es auto_audio 'cable|Audifonos|$1'" "${2:-1}"; }
# hablando: la persona está en medio de una conversación. nuevo: audífonos fuera, pasado el minuto en que la misma señal cuenta una sola vez
hablando() { decir 'nexa que hora es' 1; espera_n 'panel: dice «' 1 20; }
nuevo() { calla; cable 0 62; $ADB shell settings put system screen_brightness 200; $ADB logcat -c || true; }
guarda() { decir "nexa cuando conecte los audifonos $1" 1; espera_n '¿La guardo' 1 25; gancho "--es oido 'sí'" 1; espera_n 'la guardé' 1 20; calla; $ADB logcat -c || true; }
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es auto_borrar 1" 1
$ADB shell settings put system screen_brightness_mode 0; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true
echo "=== LO QUE ESPERA NO SE PIERDE ==="

# 1. Conecta los audífonos mientras habla con Nexa: no la corta, y al terminar lo hace, una vez
guarda 'baja el brillo'
nuevo; hablando; cable 1 2; echo "mientras habla: hechas $(veces 'automáticas: toca ('), brillo $(brillo)"; calla
espera_n 'automáticas: toca (' 1 30; espera_n 'paso: Bajé el brillo' 1 30; sleep 8; echo "al terminar: hechas $(veces 'automáticas: toca ('), brillo $(brillo)"; foto e56-1-al-terminar; marca 'ESPERA' "$P" 40
# 2. Se quita los audífonos antes de que se pueda: ya no se hace, y queda un aviso
nuevo; hablando; cable 1 2; cable 0 1; calla; espera_n 'automáticas: no alcancé' 1 30; sleep 2; echo "ya no era así: hechas $(veces 'automáticas: toca ('), brillo $(brillo), avisos $(aviso 'No alcanc')"; marca 'YA NO' "$P" 40
# 3. Lo que recuerda: sale entero al terminar, una vez
guarda 'recuerdame tomar agua'
nuevo; hablando; cable 1 2; echo "mientras habla: dichas $(veces 'panel: dice «.*Tomar agua')"; calla; espera_n 'panel: dice «.*Tomar agua' 1 30; sleep 12; echo "al terminar: dichas $(veces 'panel: dice «.*Tomar agua')"; marca 'RECUERDA' "$P" 40
# 4. Android cierra la app mientras esperaba: al volver dice lo que había que recordar, una vez
guarda 'recuerdame cerrar la ventana'
nuevo; hablando; cable 1 2; gancho "--es oido_prueba 2" 1; gancho "--es muere 1" 3
for i in 1 2 3; do $ADB shell settings put secure enabled_accessibility_services '""'; sleep 1; encender_manos > /dev/null; sleep 3; $ADB shell dumpsys accessibility | grep -q 'Bound services:{Service\[label=Nexa' && break; done
espera_n 'panel: dice «.*Cerrar la ventana' 1 40; sleep 8; echo "tras cerrarse: dichas $(veces 'panel: dice «.*Cerrar la ventana')"; marca 'SE CERRO' "$P" 60
# 5. Un recordatorio que suena en medio de la conversación: espera a que termine
$ADB logcat -c || true; decir 'nexa recuerdame en 1 minuto apagar el horno' 1; espera_n 'fin ok' 1 25; calla; sleep 38
for i in 1 2 3 4 5 6 7 8; do decir 'nexa que hora es' 5; $ADB logcat -d -s ManosNexa | grep -q 'recordatorios: Nexa está hablando' && break; done
echo "en la conversación: dicho $(veces 'panel: dice «.*pagar el horno.*»')"; calla; espera_n 'panel: dice «.*pagar el horno' 2 40; foto e56-5-recordatorio; calla; marca 'RECORDATORIO' "$P" 60
# 6. En la pública, con el plan vencido: la que solo recuerda sigue, y la otra queda en pausa
if [ "$T" = 57 ]; then
  guarda 'recuerdame estirar la espalda'; server 'plan=gratis'
  nuevo; cable 1 2; espera_n 'panel: dice «.*Estirar la espalda' 1 30; sleep 12; echo "vencido: dichas $(veces 'panel: dice «.*Estirar la espalda'), brillo $(brillo)"; marca 'VENCIDO' "$P" 40
fi
gancho "--es oido_prueba 1" 1; gancho "--es auto_borrar 1" 1
echo "--- FIN LO QUE ESPERA ---"
