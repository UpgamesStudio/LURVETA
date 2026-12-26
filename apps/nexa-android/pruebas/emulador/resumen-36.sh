# Las comprobaciones del tramo 36 (0.7: documentos). Lo carga resumen.sh.
A='=== 0.7 DOCUMENTOS'; t() { tramo "$1" "--- $2 ---"; }
ok "20 · la carta se pide, se apaga el celular y al encenderlo está lista, diciendo qué falta" "t '$A' 'SE PIDE LA CARTA' | grep -q 'creaciones: empezó word' && t '--- SE PIDE LA CARTA ---' 'CARTA LISTA AL ENCENDER' | grep -q 'celular apagado: si' && t '--- SE PIDE LA CARTA ---' 'CARTA LISTA AL ENCENDER' | grep -q 'Falta tu nombre'"
ok "20 · enviarla dice a quién y espera: con «todavía no» no sale" "t '--- CARTA LISTA AL ENCENDER ---' 'LA CARTA' | grep -q 'panel: página «enviar»' && t '--- CARTA LISTA AL ENCENDER ---' 'LA CARTA' | grep -q 'enviados tras el no: 0\$'"
ok "20 · con el «sí» llega el archivo entero a Laura" "t '--- CARTA LISTA AL ENCENDER ---' 'LA CARTA' | grep -qE 'WAFALSO ENVIADO el archivo «[^»]+\.docx» a Laura, [1-9][0-9]{3,} bytes'"
ok "20 · el Excel se corrige hablando y dice el total nuevo" "t '--- LA CARTA ---' 'EL EXCEL' | grep -q 'panel: dice «Listo, l[ao] cambié. Agregué: Celular, .45.000. El total ahora es .1.460.000'"
ok "20 · el Excel guardado trae sus fórmulas y el total" "t '--- LA CARTA ---' 'EL EXCEL' | grep -qE 'XLSX: fórmulas [1-9].* 1460000 True'"
ok "20 · la presentación se ensaya lámina por lámina" "t '--- EL EXCEL ---' 'LA PRESENTACION' | grep -c 'paso: .*ensayo\|fin ok=true' | grep -qE '^[2-9]' && t '--- EL EXCEL ---' 'LA PRESENTACION' | grep -q 'creaciones: empezó presentacion'"
ok "«¿qué tengo guardado?» las dice y abre la que se nombra" "t '--- LA PRESENTACION ---' 'LO GUARDADO' | grep -q 'panel: dice «Tienes cuatro' && t '--- LA PRESENTACION ---' 'LO GUARDADO' | grep -q 'Aquí está: gastos del mes'"
ok "sin internet se abre la que ya estaba" "t '--- LA PRESENTACION ---' 'LO GUARDADO' | grep -q 'lista: .*El ciclo del agua'"
ok "borrar pregunta: con «no» queda, con «sí» se va" "t '--- LA PRESENTACION ---' 'LO GUARDADO' | grep -q '¿Borro la página del ciclo del agua' && t '--- LA PRESENTACION ---' 'LO GUARDADO' | grep -q 'después del no: 4\$' && t '--- LA PRESENTACION ---' 'LO GUARDADO' | grep -q 'después del sí: 3\$'"
ok "nada se quedó esperando ni contestó otra cosa" "! grep -q 'NO LLEGÓ A TIEMPO' \"emulador\$SUFIJO.txt\""
