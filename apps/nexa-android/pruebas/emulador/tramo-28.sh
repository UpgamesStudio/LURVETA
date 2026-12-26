# Tramo 28 (0.7, lámina 17): los estilos de la burbuja y los temas del mensaje del día. 
# Los colores se miden en la captura, con la burbuja quieta en su orilla.
preparar
P='panel: callada|panel: dice|panel: página|estilo: |mensaje del día: |prueba: estilo|fin ok'
quieta() { $ADB shell input keyevent 3; for i in $(seq 1 12); do $ADB logcat -c || true; $ADB shell "$B --es horizonte estado" > /dev/null 2>&1; espera_n 'prueba: horizonte está' 1 5; $ADB logcat -d -s ManosNexa | grep -q 'horizonte está «reposo»' && break; sleep 2; done; [ "$i" -gt 4 ] && echo "LA BURBUJA TARDÓ EN RECOGERSE: $i vueltas"; sleep 2; }
di() { decir "$1" 1; espera_n "$2" 1 30; sleep 2; }
gancho "--es estilo_borrar 1" 1; gancho "--es mensaje_dia reiniciar" 1; gancho "--es oido_prueba 1" 1; quieta; $ADB logcat -c || true
echo "=== 0.7 A TU GUSTO ==="

# 1. La página 17-1, elegir hablando y el color de verdad en la pantalla
di 'nexa cambia de color' 'panel: página «a tu gusto»'; foto e28-01-estilos; gancho "--es oido 'gracias'" 3; gancho "--es estilo_estado 1" 1
marca 'LOS CUATRO' "$P" 30; quieta; foto e28-02-orbita
for x in 'papel:nexa ponte blanca' 'brasa:nexa ponte en ámbar' 'hilo:nexa ponte finita'; do
  $ADB logcat -c || true; di "${x#*:}" "estilo: queda ${x%%:*}"; gancho "--es estilo_estado 1" 1; $ADB logcat -d -s ManosNexa | grep 'prueba: estilo' | tail -n 1; gancho "--es oido 'gracias'" 2; quieta; foto "e28-03-${x%%:*}"
done
# 2. Con «Hilo» se sigue tocando donde siempre
T=$($ADB shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -n 1); $ADB logcat -c || true; Y=$($ADB shell "$B --es horizonte estado" > /dev/null 2>&1; sleep 1; $ADB logcat -d -s ManosNexa | grep -m1 -oE 'altura [0-9]+' | cut -c8-); D=$($ADB shell wm density | grep -oE '[0-9]+' | tail -n 1); Y=$(( ${Y:-0} * ${D:-160} / 160 )); [ $Y -gt 0 ] || Y=; $ADB shell input tap $(( ${T%x*} - 12 )) ${Y:-$(( ${T#*x} / 2 ))}; sleep 3; echo "con Hilo, al tocar oye: $($ADB logcat -d -s ManosNexa | grep -c 'horizonte: toque, a oír')"; gancho "--es oido 'gracias'" 2
quieta; $ADB logcat -c || true; di 'nexa ponte como siempre' 'estilo: queda orbita'; gancho "--es estilo_estado 1" 1; gancho "--es oido 'gracias'" 2
marca 'AL MOMENTO' "$P" 30; $ADB logcat -c || true

# 3. Probar no la deja puesta; con «quédate así», sí
di 'nexa prueba el estilo brasa' 'estilo: probando brasa'; gancho "--es estilo_estado 1" 1; gancho "--es oido 'gracias'" 1; espera_n 'estilo: se acabó la prueba' 1 45; gancho "--es estilo_estado 1" 1
di 'nexa a ver como te ves en blanco' 'estilo: probando papel'; gancho "--es oido 'quédate así'" 1; espera_n 'estilo: queda papel' 1 20; gancho "--es estilo_estado 1" 1; gancho "--es oido 'gracias'" 2
marca 'PROBAR' "$P" 40; di 'nexa ponte como siempre' 'estilo: queda orbita'; gancho "--es oido 'gracias'" 2; $ADB logcat -c || true

# 4. Los temas (17-2 y 17-3)
di 'nexa temas del mensaje del dia' 'panel: página «tu mensaje del día»'; foto e28-04-temas; gancho "--es oido 'gracias'" 3
di 'nexa hoy hablame de ciencia' 'mensaje del día: una de ciencia'; sleep 2; gancho "--es estilo_estado 1" 1; gancho "--es oido 'gracias'" 1; gancho "--es mensaje_dia cerrar" 2
di 'nexa agrega naturaleza al mensaje del dia' 'mensaje del día: temas filosofia,animo,naturaleza'; gancho "--es oido 'gracias'" 2
di 'nexa ya no mas de animo' 'mensaje del día: temas filosofia,naturaleza'; gancho "--es oido 'gracias'" 2
di 'nexa que mi mensaje del dia sea de naturaleza' 'mensaje del día: temas naturaleza'; gancho "--es oido 'gracias'" 2; gancho "--es estilo_estado 1" 1
marca 'DE QUE TE HABLO' "$P" 50; $ADB logcat -c || true
# A la mañana siguiente sale uno de lo escogido, con la burbuja Papel y sobre una app de verdad
di 'nexa ponte blanca' 'estilo: queda papel'; gancho "--es oido 'gracias'" 2; $ADB shell "$B --es alma no" > /dev/null 2>&1; $ADB shell am start -W -a android.settings.SETTINGS > /dev/null 2>&1; sleep 4; gancho "--es mensaje_dia olvida_hoy" 1; gancho "--es mensaje_dia hora:7" 1; gancho "--es mensaje_dia desbloqueo" 2
espera_n 'mensaje del día: banner arriba' 1 25; sleep 4; foto e28-05-asi-sale; gancho "--es mensaje_dia cerrar" 2
di 'nexa apaga el mensaje del dia' 'mensaje del día: apagado'; gancho "--es oido 'gracias'" 2; $ADB shell input keyevent 3; sleep 1; gancho "--es mensaje_dia olvida_hoy" 1; gancho "--es mensaje_dia desbloqueo" 6
echo "salieron: $($ADB logcat -d -s ManosNexa | grep -c 'mensaje del día: sale la')"
marca 'ASI SALE' "$P" 50
gancho "--es mensaje_dia hora:-1" 1; gancho "--es mensaje_dia reiniciar" 1; gancho "--es estilo_borrar 1" 1
