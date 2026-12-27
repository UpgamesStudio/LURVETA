# Las comprobaciones del tramo 86 (su voz y la ayuda). El 87 las repite en la pública. Lo carga resumen.sh.
H='emergencia: llamando a|SMS simulado'
ok "«ayuda, me caí» activa igual que «ayuda»: llama a Mamita y le escribe" "tramo 'SU VOZ Y LA AYUDA' '--- ME CAI ---' | grep -q 'emergencia: llamando a Mamita' && tramo 'SU VOZ Y LA AYUDA' '--- ME CAI ---' | grep -q 'SMS simulado a Mamita: Necesito ayuda'"
ok "«ayúdame» sola pregunta «¿Es una emergencia?», y con «sí» activa" "tramo '--- ME CAI ---' '--- AYUDAME SI ---' | grep -q 'panel: dice «¿Es una emergencia' && tramo '--- ME CAI ---' '--- AYUDAME SI ---' | grep -q 'emergencia: llamando a Mamita'"
ok "…con «no», no llama ni escribe" "tramo '--- AYUDAME SI ---' '--- AYUDAME NO ---' | grep -q '¿En qué te ayudo' && ! tramo '--- AYUDAME SI ---' '--- AYUDAME NO ---' | grep -qE '$H'"
ok "…y su propia pregunta oída cinco segundos después tampoco" "tramo '--- AYUDAME NO ---' '--- AYUDAME ECO ---' | grep -q '¿Es una emergencia' && ! tramo '--- AYUDAME NO ---' '--- AYUDAME ECO ---' | grep -qE '$H'"
ok "«ayúdame con la tarea» sigue normal" "! tramo '--- AYUDAME ECO ---' '--- CON LA TAREA ---' | grep -qE '$H|¿Es una emergencia'"
ok "sin internet, «ayuda, me caí» activa igual" "tramo '--- CON LA TAREA ---' '--- SIN RED ME CAI ---' | grep -q 'emergencia: llamando a Mamita'"
ok "su aviso «llama al 123» oído de vuelta, con palabras y varias veces: no llama, no escribe y no pone el número" "tramo '--- SIN RED ME CAI ---' '--- ECO DEL AVISO ---' | grep -q 'Si es una emergencia' && ! tramo '--- SIN RED ME CAI ---' '--- ECO DEL AVISO ---' | grep -qE '$H|marcador con el' && grep -q '^eco del aviso, llamada: mCallState=0' '$E'"
ok "…y una emergencia de verdad dicha justo después sí pasa" "tramo '--- ECO DEL AVISO ---' '--- DESPUES DEL ECO ---' | grep -q 'emergencia: llamando a Mamita'"
ok "«sí o no» oído de vuelta nunca es la respuesta: no apaga nada" "tramo '--- DESPUES DEL ECO ---' '--- SI O NO ---' | grep -c 'eco de su propia voz' | grep -qE '^[2-9]' && ! tramo '--- DESPUES DEL ECO ---' '--- SI O NO ---' | grep -qiE 'fin ok.*apag|dice «Apag'"
ok "al no marcar, la voz no dice la frase que pide ayuda" "tramo '--- SI O NO ---' '--- NO MARCO ---' | grep -q 'di mi nombre y cuéntame qué pasa' && ! tramo '--- SI O NO ---' '--- NO MARCO ---' | grep -q 'dice «.*nexa, ayuda'"
