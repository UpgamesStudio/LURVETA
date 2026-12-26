# Las comprobaciones del tramo 70 (cuenta Gratis: lo que viene con un plan se explica y no se abre)
ok "el servidor de prueba está en Gratis de verdad: hay funciones no incluidas" "grep -q '\"plan\":\"gratis\"' '$E' && grep -qE ' [1-9][0-9]* \"incluida\":false' '$E'"
ANT='=== CUENTA GRATIS'
of() { ok "$1: dice que viene con $3, una sola vez, y no insiste tras el «no»" "tramo '$ANT' '--- $2 ---' | grep 'panel: dice' | grep -qE '(vienen? con|es de) $3' && grep -q '^$2, lo dijo: 1\$' '$E' && grep -q '^$2, tras el «no» insistió: 0\$' '$E'"; ANT2="$ANT"; ANT="--- $2 ---"; }
nada() { ok "$1" "tramo '$ANT2' '$ANT' | grep -q '$2' && ! tramo '$ANT2' '$ANT' | grep -qE '$3'"; }
of 'rutina que arranca sola' 'RUTINA SOLA' Premium; nada 'rutina: no quedó guardada' 'prueba: automáticas=0' 'la guardé'
of 'comparar dos publicaciones' 'COMPARAR' Premium
ok "comparar: no da la comparación" "! tramo '=== CUENTA GRATIS' '--- COMPARAR LA ULTIMA ---' | grep 'panel: dice' | grep -qE 'va mejor|18 menos'"
of 'comparar la última con la anterior' 'COMPARAR LA ULTIMA' Premium
of 'tu día en Lurveta a una hora' 'TU DIA EN LURVETA' Premium; nada 'tu día en Lurveta: no quedó puesto' 'prueba: día a las -1' 'Listo, todos los días'
of 'avísame cuando' 'ALERTA' Avanzado; nada 'alerta: no quedó puesta' 'alertas 0' 'Te aviso una sola vez'
of 'informe semanal' 'INFORME' Avanzado; nada 'informe: no quedó puesto' 'informe a las -1' 'Listo, los domingos'
of 'contesto por ti' 'CONTESTO' Premium; nada 'contesto: no se encendió' 'panel: dice' 'contesto: encendido'
of 'contesto con horario' 'CONTESTO CON HORARIO' Avanzado; nada 'horario: no quedó puesto' 'panel: dice' 'contesto: horario puesto'
of 'trato para cada quien' 'CONTESTO CON TRATO' Avanzado; nada 'trato: no quedó guardado' 'panel: dice' 'contesto: trato guardado'
of 'tu día armado' 'DIA ARMADO' Avanzado; nada 'día armado: no lo armó' 'plan no' 'dia: armado'
of 'rutinas en varios celulares' 'VARIOS CELULARES' Avanzado; nada 'varios celulares: no empezó a pasar nada' 'panel: dice' 'pase: espero'
of 'burbuja de otro color' 'BURBUJA BLANCA' Premium; nada 'burbuja: sigue la de siempre' 'prueba: estilo guardado orbita, se ve orbita' 'estilo: queda papel'
of 'probar un estilo y quedarse con él' 'PROBAR Y QUEDARSE' Premium; nada 'probar: vuelve a la de siempre' 'prueba: estilo guardado orbita, se ve orbita' 'estilo: queda brasa'
of 'tema del mensaje del día' 'TEMA DEL MENSAJE' Premium; nada 'tema: no lo cambia' 'prueba: estilo guardado' 'mensaje del día: una de ciencia'
of 'encargo largo' 'ENCARGO LARGO' Avanzado
of 'página' 'PAGINA' Avanzado
of 'modelo 3D' 'MODELO' Avanzado
of 'documento' 'DOCUMENTO' Avanzado
of 'publicar a una hora' 'PUBLICAR LUEGO' Avanzado; nada 'publicar luego: no quedó para una hora' 'prueba: para más tarde 0' 'luego: queda para una hora'
ok "nada se abrió por debajo: ni subidas, ni ausencias, ni encargos, ni creaciones" "grep -q '^subidas: 0; ausencias encendidas: 0; encargos: 0; creaciones: 0' '$E'"
ok "«ver Premium» abre los planes dentro de Nexa" "tramo '--- NADA SE ABRIO ---' '--- VER PREMIUM ---' | grep -q 'Te muestro los planes' && grep '^a la vista:' '$E' | grep -q 'com.lurveta.nexa.app/com.lurveta.nexa.MainActivity'"
