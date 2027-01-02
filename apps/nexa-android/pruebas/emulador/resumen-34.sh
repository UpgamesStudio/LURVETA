# Las comprobaciones del tramo 34 (0.7: páginas). Lo carga resumen.sh.
A='=== 0.7 PAGINAS'; t() { tramo "$1" "--- $2 ---"; }
ok "sin eso en el servidor o sin Avanzado lo dice una vez y lo explica hablando" "t '$A' 'SIN PLAN' | grep -q 'Todavía no puedo crear' && t '$A' 'SIN PLAN' | grep -q 'viene con Avanzado' && t '$A' 'SIN PLAN' | grep -q 'panel: página «sin plan»' && t '$A' 'SIN PLAN' | grep -q 'panel: dice «Lurveta es una plataforma'"
ok "18 · «hazme una página…» empieza sin preguntar nada más" "t '--- SIN PLAN ---' 'SE PIDE LA PAGINA' | grep -q 'creaciones: empezó pagina' && t '--- SIN PLAN ---' 'SE PIDE LA PAGINA' | grep -q 'creaciones: pantalla haciendo'"
ok "18 · se apaga el celular, y al encenderlo la página ya está y lo dice" "t '--- SE PIDE LA PAGINA ---' 'PAGINA LISTA AL ENCENDER' | grep -q 'celular apagado: si' && t '--- SE PIDE LA PAGINA ---' 'PAGINA LISTA AL ENCENDER' | grep -q 'panel: dice «Listo, hice la página'"
ok "18 · además deja su notificación" "t '--- SE PIDE LA PAGINA ---' 'PAGINA LISTA AL ENCENDER' | grep -q 'avisos de la página: [1-9]'"
ok "18 · la página se ve entera, sin salirse de lado y sin poder salir a internet" "t '--- PAGINA LISTA AL ENCENDER ---' 'LA PAGINA' | grep -q 'El ciclo del agua.*ancho true' && t '--- PAGINA LISTA AL ENCENDER ---' 'LA PAGINA' | grep -q 'sin red' && ! t '--- PAGINA LISTA AL ENCENDER ---' 'LA PAGINA' | grep -q 'SALIÓ A LA RED'"
ok "18 · la lee en voz alta" "t '--- PAGINA LISTA AL ENCENDER ---' 'LA PAGINA' | grep -q 'panel: dice «El ciclo del agua'"
ok "18 · se corrige hablando, dice qué cambió y se deshace" "t '--- PAGINA LISTA AL ENCENDER ---' 'LA PAGINA' | grep -q 'panel: dice «Listo, l[ao] cambié' && t '--- PAGINA LISTA AL ENCENDER ---' 'LA PAGINA' | grep -q 'quedó como estaba antes'"
ok "18 · el enlace solo se crea con el «sí», y se puede cerrar" "t '--- PAGINA LISTA AL ENCENDER ---' 'LA PAGINA' | grep -q 'enlaces tras el no: 0\$' && t '--- PAGINA LISTA AL ENCENDER ---' 'LA PAGINA' | grep -q 'enlaces tras el sí: 1\$' && t '--- PAGINA LISTA AL ENCENDER ---' 'LA PAGINA' | grep -q 'cerré el enlace'"
ok "si no le sale lo dice" "t '--- LA PAGINA ---' 'NO SALE' | grep -q 'No me salió la página'"
ok "nada se quedó esperando ni contestó otra cosa" "! grep -q 'NO LLEGÓ A TIEMPO' \"emulador\$SUFIJO.txt\""
