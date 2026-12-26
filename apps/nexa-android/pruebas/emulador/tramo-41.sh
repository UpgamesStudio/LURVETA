# Tramo 41 (0.7.0): cuando el servidor no puede. La IA de Lurveta sin cupo (429), la beta cerrada o la cuenta suspendida (403), una versión
# vieja (426) y sin internet: lo que el teléfono sabe solo sigue, el aviso se dice una vez sin buscar otro camino con IA ni vender nada, a la
# otra persona no se le contesta, y la emergencia llama igual en todos los casos. El tramo 42 lo repite en la versión pública.
PERMISOS="SEND_SMS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION"
P='paso:|fin ok|panel: dice|plan: |ia: |emergencia:|contesto:|WAFALSO RESPUESTA'
falla() { curl -s -H "Authorization: Bearer prueba" "http://localhost:8787/prueba?falla=$1" > /dev/null; }
red() { $ADB shell "svc wifi $1; svc data $1" > /dev/null 2>&1; sleep 5; }
pedidos() { grep -c 'falla=' "$S/servidor-prueba${SUFIJO}.txt" || true; }      # cuántas veces le pidió algo con IA a un servidor que no podía
limpia() { gancho "--es oido 'cállate'" 2; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
# ayuda CASO: pide ayuda por voz; tiene que empezar a llamar al contacto. Los mensajes y la ubicación son simulados
ayuda() {
  limpia; decir 'nexa ayuda' 0; espera_n 'emergencia: llamando a Mamita' 1 25; sleep 2; echo "ayuda con $1: $($ADB logcat -d -s ManosNexa | grep -c 'emergencia: llamando a Mamita') llamada, $($ADB logcat -d -s ManosNexa | grep -c 'emergencia: SMS simulado a Mamita') mensaje"
  gancho "--es oido 'cancela'" 2; $ADB shell input keyevent KEYCODE_ENDCALL || true; sleep 3; limpia; }
preparar
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_contactos 'Mamita=3005550101'" 1; gancho "--es sos_duracion 6" 1
echo "=== CUANDO EL SERVIDOR NO PUEDE ==="
for f in minuto dia; do
  falla $f; limpia; decir 'nexa sube el volumen' 1; espera_n 'fin ok' 1 20; gancho "--es oido 'gracias'" 2; marca "SIN CUPO, LO DEL TELEFONO ($f)" "$P" 20
  n=$(pedidos); decir 'nexa haz esa cosa de los ajustes rapidos' 1; espera_n 'fin ok' 1 40; sleep 4; [ "$f" = dia ] && foto e41-01-sin-cupo; echo "pedidos con IA sin cupo ($f): $(( $(pedidos) - n ))"; gancho "--es oido 'gracias'" 2; marca "SIN CUPO, LO QUE PIDE IA ($f)" "$P" 20
done
decir 'nexa describe mi pantalla' 1; espera_n 'fin ok' 1 40; sleep 3; gancho "--es oido 'gracias'" 2; marca 'SIN CUPO, LA PANTALLA' "$P" 20
ayuda 'IA sin cupo'
if [ "$QUIEN" = com.lurveta.nexa ]; then      # «Contesto por ti» necesita el permiso de notificaciones de la versión de prueba; el código es el mismo en la pública
  falla no; $ADB shell cmd notification allow_listener com.lurveta.nexa/com.lurveta.nexa.MensajesNexa; espera_n 'mensajes: acceso a notificaciones activo' 1 20
  gancho "--es wa_prueba 1" 1; gancho "--es contesto_borrar todo" 1; gancho "--es contesto_ritmo 1500" 1; gancho "--es contesto_vigia 3000" 1; $ADB logcat -c || true
  decir 'nexa responde mis mensajes mientras estoy en el gym por dos horas' 2; espera_n 'panel: escuchando (una respuesta)' 1 25; gancho "--es oido 'empezar'" 1; espera_n 'contesto: encendido' 1 25; sleep 4; falla dia; n=$(pedidos); $ADB logcat -c || true
  gancho "--es wa_aviso 'id=41;app=business;chat=Carlos Ruiz;textos=Hola, cuánto vale el reloj azul?'" 1; espera_n 'te avisé que no le contesté' 1 30
  gancho "--es wa_aviso 'id=42;app=business;chat=Laura Gomez;textos=Hola, estás?'" 1; espera_n 'te avisé que no le contesté' 2 30; sleep 3
  echo "contesto sin cupo: $(( $(pedidos) - n )) pedido, $($ADB logcat -d -s ManosNexa | grep -c 'WAFALSO RESPUESTA') respuestas, $($ADB shell dumpsys notification --noredact | grep -c 'te escribió y no le contesté') avisos"
  marca 'SIN CUPO, CONTESTO' "$P" 30; gancho "--es contesto_borrar todo" 1; gancho "--es contesto_ritmo -1" 1; gancho "--es contesto_vigia -1" 1; gancho "--es wa_prueba 0" 1
fi
falla 403; ayuda 'la beta cerrada'; decir 'nexa baja el brillo' 1; espera_n 'fin ok' 1 20; gancho "--es oido 'gracias'" 2; marca 'CERRADA' "$P" 20
gancho "--es olvida 1" 1; falla 426; decir 'nexa haz esa cosa de los ajustes rapidos' 1; sleep 12; limpia; ayuda 'una versión vieja'
falla no; red disable; ayuda 'internet apagado'; decir 'nexa sube el brillo' 1; espera_n 'fin ok' 1 20; gancho "--es oido 'gracias'" 2; marca 'SIN INTERNET' "$P" 20; red enable
gancho "--es olvida 1" 1; decir 'nexa deja el celular en algo tranquilo' 1; espera_n 'fin ok' 1 40; marca 'VUELVE' "$P" 20
