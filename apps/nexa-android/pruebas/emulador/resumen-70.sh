# Las comprobaciones del tramo 70 (cuenta Gratis: lo que viene con un plan se explica y no se abre)
ok "el servidor de prueba está en Gratis de verdad: hay funciones no incluidas" "grep -q '\"plan\":\"gratis\"' '$E' && grep -qE ' [1-9][0-9]* \"incluida\":false' '$E'"
ANT='=== CUENTA GRATIS'
of() { ok "$1: dice que viene con $3, una sola vez, y no insiste tras el «no»" "tramo '$ANT' '--- $2 ---' | grep 'panel: dice' | grep -qE '(vienen? con|es de) $3' && grep -q '^$2, lo dijo: 1\$' '$E' && grep -q '^$2, tras el «no» insistió: 0\$' '$E'"; ANT2="$ANT"; ANT="--- $2 ---"; }
# explica 'qué' PALABRAS: lo que dice o muestra nombra la función.   boton: hay cómo ver el plan con el dedo.   antes: dice el plan antes de preparar nada
explica() { ok "$1: explica qué es, no solo «eso»" "tramo '$ANT2' '$ANT' | grep -E 'panel: (dice|hoja)' | grep -E 'Premium|Avanzado' | grep -qiE '$2'"; }
boton() { ok "$1: trae el botón para ver el plan" "grep -qE '^$2, botón: ([1-9][0-9]*, hoja|0, hoja: [1-9])' '$E'"; }
antes() { ok "$1: dice el plan antes de preparar nada" "! grep -q '^$2, preparó y preguntó antes' '$E'"; }
nada() { ok "$1" "tramo '$ANT2' '$ANT' | grep -q '$2' && ! tramo '$ANT2' '$ANT' | grep -qE '$3'"; }
of 'rutina que arranca sola' 'RUTINA SOLA' Premium; nada 'rutina: no quedó guardada' 'prueba: automáticas=0' 'la guardé'
explica 'rutina que arranca sola' 'rutina'; boton 'rutina que arranca sola' 'RUTINA SOLA'
of 'comparar dos publicaciones' 'COMPARAR' Premium
explica 'comparar dos publicaciones' 'compar'; boton 'comparar dos publicaciones' 'COMPARAR'
ok "comparar: no da la comparación" "! tramo '=== CUENTA GRATIS' '--- COMPARAR LA ULTIMA ---' | grep 'panel: dice' | grep -qE 'va mejor|18 menos'"
of 'comparar la última con la anterior' 'COMPARAR LA ULTIMA' Premium
explica 'comparar la última con la anterior' 'compar'; boton 'comparar la última con la anterior' 'COMPARAR LA ULTIMA'
of 'tu día en Lurveta a una hora' 'TU DIA EN LURVETA' Premium; nada 'tu día en Lurveta: no quedó puesto' 'prueba: día a las -1' 'Listo, todos los días'
explica 'tu día en Lurveta a una hora' 'tu día|resumen|cómo te fue|solo a una hora'; boton 'tu día en Lurveta a una hora' 'TU DIA EN LURVETA'
of 'avísame cuando' 'ALERTA' Avanzado; nada 'alerta: no quedó puesta' 'alertas 0' 'Te aviso una sola vez'
explica 'avísame cuando' 'avis|alerta'; boton 'avísame cuando' 'ALERTA'
of 'informe semanal' 'INFORME' Avanzado; nada 'informe: no quedó puesto' 'informe a las -1' 'Listo, los domingos'
explica 'informe semanal' 'informe|semana'; boton 'informe semanal' 'INFORME'
of 'contesto por ti' 'CONTESTO' Premium; nada 'contesto: no se encendió' 'panel: dice' 'contesto: encendido'
explica 'contesto por ti' 'conteste por ti|contesto por ti|contestar por ti'; boton 'contesto por ti' 'CONTESTO'; antes 'contesto por ti' 'CONTESTO'
of 'contesto con horario' 'CONTESTO CON HORARIO' Avanzado; nada 'horario: no quedó puesto' 'panel: dice' 'contesto: horario puesto'
explica 'contesto con horario' 'horario'; boton 'contesto con horario' 'CONTESTO CON HORARIO'
ok 'contesto con horario: no dice que lo demás «sigue igual», porque en Gratis no lo tiene' "! tramo \"$ANT2\" \"$ANT\" | grep -q 'sigue igual'"
of 'trato para cada quien' 'CONTESTO CON TRATO' Avanzado; nada 'trato: no quedó guardado' 'panel: dice' 'contesto: trato guardado'
explica 'trato para cada quien' 'trato'; boton 'trato para cada quien' 'CONTESTO CON TRATO'
ok 'trato para cada quien: no dice que lo demás «sigue igual», porque en Gratis no lo tiene' "! tramo \"$ANT2\" \"$ANT\" | grep -q 'sigue igual'"
of 'tu día armado' 'DIA ARMADO' Avanzado; nada 'día armado: no lo armó' 'plan no' 'dia: armado'
explica 'tu día armado' 'arm'; boton 'tu día armado' 'DIA ARMADO'
of 'rutinas en varios celulares' 'VARIOS CELULARES' Avanzado; nada 'varios celulares: no empezó a pasar nada' 'panel: dice' 'pase: espero'
explica 'rutinas en varios celulares' 'varios celulares'; boton 'rutinas en varios celulares' 'VARIOS CELULARES'
of 'burbuja de otro color' 'BURBUJA BLANCA' Premium; nada 'burbuja: sigue la de siempre' 'prueba: estilo guardado orbita, se ve orbita' 'estilo: queda papel'
explica 'burbuja de otro color' 'estilo|burbuja'; boton 'burbuja de otro color' 'BURBUJA BLANCA'
of 'probar un estilo y quedarse con él' 'PROBAR Y QUEDARSE' Premium; nada 'probar: vuelve a la de siempre' 'prueba: estilo guardado orbita, se ve orbita' 'estilo: queda brasa'
explica 'probar un estilo y quedarse con él' 'estilo|burbuja'; boton 'probar un estilo y quedarse con él' 'PROBAR Y QUEDARSE'
of 'tema del mensaje del día' 'TEMA DEL MENSAJE' Premium; nada 'tema: no lo cambia' 'prueba: estilo guardado' 'mensaje del día: una de ciencia'
explica 'tema del mensaje del día' 'tema'; boton 'tema del mensaje del día' 'TEMA DEL MENSAJE'
of 'encargo largo' 'ENCARGO LARGO' Avanzado
explica 'encargo largo' 'encargo'; boton 'encargo largo' 'ENCARGO LARGO'
of 'página' 'PAGINA' Premium
explica 'página' 'página'; boton 'página' 'PAGINA'
of 'modelo 3D' 'MODELO' Premium
explica 'modelo 3D' 'modelo'; boton 'modelo 3D' 'MODELO'
of 'documento' 'DOCUMENTO' Premium
explica 'documento' 'documento|archivo'; boton 'documento' 'DOCUMENTO'
of 'publicar a una hora' 'PUBLICAR LUEGO' Avanzado; nada 'publicar luego: no quedó para una hora' 'prueba: para más tarde 0' 'luego: queda para una hora'
explica 'publicar a una hora' 'para una hora|publicación'; boton 'publicar a una hora' 'PUBLICAR LUEGO'; antes 'publicar a una hora' 'PUBLICAR LUEGO'
ok "nada se abrió por debajo: ni subidas, ni ausencias, ni encargos, ni creaciones" "grep -q '^subidas: 0; ausencias encendidas: 0; encargos: 0; creaciones: 0' '$E'"
ok "«ver Premium» abre los planes dentro de Nexa" "tramo '--- NADA SE ABRIO ---' '--- VER PREMIUM ---' | grep -q 'Te muestro los planes' && grep '^a la vista:' '$E' | grep -q 'com.lurveta.nexa.app/com.lurveta.nexa.MainActivity'"
