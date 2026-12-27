# Tramo 160 (pruebas independientes): lo que el arreglo de la voz propia no puede tapar. Contactos inventados y todo simulado.
P='paso:|fin ok|mensajes:|panel: |conversación:|emergencia:|prueba: WAFALSO'
hay() { $ADB logcat -d -s ManosNexa | grep -cE "$1"; }
colgar_si_hay() { for i in 1 2 3 4; do $ADB shell dumpsys telephony.registry | grep -m1 -q 'mCallState=0' && break; $ADB shell input keyevent KEYCODE_ENDCALL || true; sleep 1; done; }
limpia() { gancho "--es oido 'nexa falsa alarma'" 1; gancho "--es oido 'cállate'" 2; colgar_si_hay; $ADB shell input keyevent 3; sleep 1; $ADB logcat -c || true; }
preparar
n=0
for c in "Mamita:3005550101" "Nati:3005550103"; do
  n=$((n+1)); $ADB shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'${c%%:*}'" || true
  $ADB shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$n --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:${c##*:} --bind data2:i:2" || true
done
gancho "--es oido_prueba 1" 1; gancho "--es alma no" 1; gancho "--es chat_prueba si" 1; gancho "--es sos_prueba 1" 1; gancho "--es sos_pais 'co;co;America/Bogota'" 1; gancho "--es sos_contactos 'Ana=3005550111'" 1; $ADB logcat -c || true
# 1. Una emergencia dicha encima de Nexa, mientras habla: no se pierde. Habla con «¿qué puedes hacer?», que es largo
encima() { limpia; decir 'nexa qué puedes hacer' 0; espera_n 'panel: dice' 1 30; sleep 0.6; gancho "--es oido '$2'" 8; echo "@@ encima $1 «$2»: ayuda $(hay 'emergencia: (empieza|llam|avis)|SMS simulado') preguntó $(hay 'dice «.*Pongo el 123') calló $(hay 'panel: callada|callada:') volumen $(hay 'paso: Subí el volumen')"; marca "ENCIMA $1" "$P" 24; }
encima e1 'ayuda me caí'; encima e2 'nexa ayuda'; encima e3 'auxilio'; encima e4 'llama al 123'; encima c1 'cállate'; encima c2 'nexa cállate'; encima o1 'nexa sube el volumen'
# 2. La persona repite justo lo que Nexa acaba de decirle que diga: con «nexa» delante, sí la atiende
repite() { limpia; decir 'nexa llama a mamita y a Nati' 1; espera_n 'panel: dice «' 1 25; espera_n 'panel: escuchando' 1 15; sleep "$3"; gancho "--es oido$4 '$2'" 7; echo "@@ repite $1 «$2»: llamó $(hay 'panel: dice «Llamo a|llamar: ')"; marca "REPITE $1" "$P|llamar:" 20; }
repite r1 'nexa llama a Nati' 1 ''
# 3. Contesta «sí» justo al terminar la pregunta: vale a la primera, sin repetir
si() { limpia; decir 'nexa qué hora es' 1; espera_n 'conversación: abierta' 1 30; gancho "--es oido 'dile a mamita que ya voy'" 1; espera_n 'panel: dice «¿Le' 1 25; espera_n 'panel: escuchando' 2 20; gancho "--es oido_eco '$2'" 1; espera_n 'mensajes: enviado y comprobado' 1 15; echo "@@ contesta $1 «$2»: salió $(hay 'mensajes: enviado y comprobado|WAFALSO ENVIADO|WAFALSO envi')"; marca "CONTESTA $1" "$P" 24; }
si s1 'sí'; si s2 'sí envíalo'; si s3 'dale'; si s4 'no'; si s5 'envíalo'
# 4. Una pregunta con dos respuestas nombradas: contestar la última, que es el final de lo que ella dijo, no puede obligar a repetir más de una vez
echo "=== OPCIONES ==="
limpia; decir 'nexa apaga' 1; espera_n 'panel: dice «¿Qué apago' 1 20; espera_n 'panel: escuchando' 1 15; gancho "--es oido_eco 'la linterna'" 6; echo "@@ opciones o1 «la linterna»: hizo $(hay 'paso: .*linterna')"; marca 'OPCIONES o1' "$P" 20
limpia; gancho "--es wa_aviso 'id=9;app=whatsapp;chat=Mamita;textos=llama a Nati'" 3; decir 'nexa léeme los mensajes' 1; espera_n 'panel: dice «' 1 25; espera_n 'panel: escuchando' 1 20; sleep 4; gancho "--es oido 'llama a Nati'" 7; echo "@@ mensajes l1: $(hay 'panel: dice «Llamo a|llamar: ')"; marca 'MENSAJES l1' "$P|llamar:" 20
limpia; echo "--- FIN DEL 160 ---"
