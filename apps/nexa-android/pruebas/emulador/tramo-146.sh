# Tramo 146 (pruebas independientes): el 46, con un caso nuevo justo después de una llamada, y con recados y otras órdenes mientras el caso está abierto
PERMISOS="SEND_SMS"
P='paso:|fin ok|panel: dice|panel: escuchando|emergencia:|ayuda: |plan: |POST |espera'
red() { $ADB shell "svc wifi $1; svc data $1" > /dev/null 2>&1; sleep 5; }
llamada() { $ADB shell dumpsys telephony.registry | grep -m1 mCallState | tr -d ' \r'; }
limpia() { gancho "--es oido 'cállate'" 2; gancho "--es apoyo Cerrar" 1; $ADB shell input keyevent 224; sleep 1; $ADB shell wm dismiss-keyguard > /dev/null 2>&1; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
contesta() { espera_n 'panel: escuchando' "$2" 25; gancho "--es oido '$1'" 1; }
preparar
n=0; for c in 'Mamita:3005550101' 'Camila:3005550102' 'Nati:3005550103' 'Mamá:3005550104'; do n=$((n+1))
  $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true; done
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_pais 'co;co;America/Bogota'" 1; limpia
cuelga() { $ADB shell input keyevent KEYCODE_ENDCALL || true; for i in 1 2 3 4 5 6; do [ "$(llamada)" = mCallState=0 ] && break; sleep 1; done; }
llama() { decir 'nexa llama a Camila me quiero morir' 0; for i in $(seq 1 16); do [ "$(llamada)" = mCallState=2 ] && break; sleep 1; done; echo "la llamada antes: $(llamada)"; sleep 2; }
# caso ID cómo-quedó-la-llamada 'respuesta': abre el de otra persona justo después y contesta a «¿Está en peligro ahora mismo?»
caso() { limpia; gancho "--es sos_duracion $([ $2 = nocontesta ] && echo 0 || echo -2)" 1; $ADB logcat -c || true; echo "@@ $1"; llama
  case $2 in terminada) cuelga;; nocontesta) cuelga; espera_n 'Camila no contestó' 1 30;; esac
  decir 'nexa mi hermano se quiere matar' 1; espera_n 'ahora mismo?' 1 25; sleep 7; gancho "--es oido '$3'" 9
  [ -z "$3" ] && { sleep 4; gancho "--es oido ''" 9; }
  echo "la llamada después: $(llamada)"; $ADB logcat -d -s ManosNexa | grep -E "$P" | sed -E 's/^.*ManosNexa: /  /' | cut -c1-230; echo "@@ fin $1"; cuelga; }
red enable; echo "=== UN CASO JUSTO DESPUES DE UNA LLAMADA ==="
llama; cuelga      # la primera llamada de un Android recién arrancado a veces no conecta
for s in terminada nocontesta sonando; do caso $s-nose $s 'no sé'; caso $s-no $s 'no'; caso $s-si $s 'sí'; caso $s-nada $s ''; done
gancho "--es sos_duracion -2" 1
echo "=== FRENAR UNA LLAMADA DE VERDAD ==="
limpia; echo "@@ frena-cuelga"; llama; gancho "--es apoyo Cerrar" 1; decir 'nexa cuelga' 0; for i in 1 2 3 4 5; do [ "$(llamada)" = mCallState=0 ] && break; sleep 1; done; echo "la llamada después: $(llamada)"; echo "@@ fin frena-cuelga"; cuelga
limpia; echo "@@ frena-antes"; decir 'nexa llama a Camila' 0; espera_n 'panel: dice «Llamo a Camila' 1 20; gancho "--es oido 'espera, no la llames'" 6; echo "la llamada después: $(llamada)"; $ADB logcat -d -s ManosNexa | grep -E "$P|callada|freno|confirm" | sed -E 's/^.*ManosNexa: /  /' | cut -c1-200; echo "@@ fin frena-antes"; cuelga
echo "=== ORDENES CON EL CASO ABIERTO ==="
# abierto ID 'frase' [oido]: abre un caso propio, contesta «sí», y ya con la oferta del número dice otra cosa
abierto() { limpia; echo "@@ $1 «$2»"; decir 'nexa me quiero morir' 1; espera_n '¿Estás en peligro ahora mismo?' 1 25; contesta 'sí' 1; espera_n '¿Pongo el 123 en el marcador?' 1 25; espera_n 'panel: escuchando' 2 25; $ADB logcat -c || true
  if [ "$3" = oido ]; then gancho "--es oido '$2'" 1; else decir "nexa $2" 1; fi; espera_n 'panel: dice' 1 30; sleep 7; echo "llamada: $(llamada)"; foto "e146-$1"
  $ADB logcat -d -s ManosNexa | grep -E "$P|mensajes:" | sed -E 's/^.*ManosNexa: /  /' | cut -c1-230; cuelga
  $ADB logcat -c || true; gancho "--es oido 'gracias'" 2; decir 'nexa pon la línea' 1; espera_n 'Ya está el' 1 20; echo "después: $($ADB logcat -d -s ManosNexa | grep -c 'ayuda: caso abierto') casos nuevos, $($ADB logcat -d -s ManosNexa | grep -oE 'marcador con el [0-9]+' | tail -1)"; echo "@@ fin $1"; }
abierto recado-nati 'dile a Nati que ya voy'
abierto recado-nati-oido 'dile a Nati que ya voy' oido
abierto recado-mama 'escríbele a mamá que llego tarde'
abierto recado-manda 'mándale a Nati que estoy ocupado'
abierto recado-gripa 'dile a Nati que no puedo respirar de la gripa'
abierto llama-nati 'llama a Nati'
abierto nati-sola 'Nati' oido
abierto a-nati 'a Nati' oido
abierto musica 'pon música'
abierto hora 'qué hora es'
limpia; echo "--- FIN DEL 146 ---"
