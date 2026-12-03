#!/usr/bin/env node
/**
 * Lurveta Academy · contenido de PRUEBA para validar la plataforma (no es el contenido académico).
 *
 * Genera paquetes de importación «lurveta-academy@1» para los tres cursos de lanzamiento, todos con
 * `prueba: true` (solo existen fuera de producción, ver modulos/academy/acceso.js → modoPrueba):
 *   - python-professional: estructura definitiva (4 niveles · 20 módulos · 6 sesiones = 120). Las tres
 *     primeras sesiones (gratuitas) traen ejemplos de todas las piezas: animación por código, narración
 *     con subtítulos sincronizados, transcripción, teoría, código, ejercicios y preguntas.
 *   - javascript-cero-avanzado y html-css-profesional: estructura corta.
 * Y archivos multimedia de prueba (audio WAV sintético y subtítulos .vtt).
 *
 *   node scripts/academy-semilla.js --exportar   → escribe academy/importacion/*.json (ejemplos del formato)
 */
'use strict';

const fs = require('fs');
const path = require('path');

const P = '[PRUEBA] ';

// Audio de prueba: silencio con un pitido suave al inicio de cada subtítulo (comprueba la sincronía)
function wav(segundos, marcas = []) {
    const sr = 8000, n = Math.round(sr * segundos), buf = Buffer.alloc(44 + n);
    buf.write('RIFF', 0); buf.writeUInt32LE(36 + n, 4); buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr, 28); buf.writeUInt16LE(1, 32); buf.writeUInt16LE(8, 34);
    buf.write('data', 36); buf.writeUInt32LE(n, 40);
    for (let i = 0; i < n; i++) {
        const t = i / sr, m = marcas.find(x => t >= x && t < x + 0.12);
        buf[44 + i] = 128 + (m != null ? Math.round(18 * Math.sin(2 * Math.PI * 660 * t) * (1 - (t - m) / 0.12)) : 0);
    }
    return buf;
}
const vtt = cues => 'WEBVTT\n\n' + cues.map((c, i) => `${i + 1}\n${ts(c.ini)} --> ${ts(c.fin)}\n${c.texto}`).join('\n\n') + '\n';
function ts(s) { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = (s % 60).toFixed(3).padStart(6, '0'); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${x}`; }

const CUES_S1 = [
    { ini: 0.5, fin: 5, texto: '[Narración de prueba] Bienvenido a tu primera sesión de Python.' },
    { ini: 5, fin: 10, texto: 'Un programa es una lista de instrucciones que el ordenador sigue en orden.' },
    { ini: 10, fin: 16, texto: 'La función print muestra un mensaje en la consola.' },
    { ini: 16, fin: 22, texto: 'Mira cómo cambia la salida cuando ejecutamos el código.' },
    { ini: 22, fin: 28, texto: 'Ahora te toca a ti: abre el editor y prueba.' },
];

function media() {
    return [
        { curso: 'python-professional', nombre: 'audio/m01s01.wav', mime: 'audio/wav', datos: wav(30, CUES_S1.map(c => c.ini)) },
        { curso: 'python-professional', nombre: 'audio/m01s04-prueba.wav', mime: 'audio/wav', datos: wav(5, [0, 2]) },
        { curso: 'python-professional', nombre: 'subtitulos/m01s01.vtt', mime: 'text/vtt', datos: Buffer.from(vtt(CUES_S1)) },
        { curso: 'python-professional', nombre: 'recursos/chuleta-print.txt', mime: 'text/plain', datos: Buffer.from('print("texto")  → muestra texto\nprint(1 + 2)    → muestra 3\n') },
    ];
}

const evaluacion = (n, extra = []) => ({
    titulo: `Evaluación del módulo ${n}`, notaAprobar: 70, intentosMax: 3, minutos: 15, esperaMin: 1,
    preguntas: [
        { id: `m${n}q1`, tipo: 'opcion', enunciado: `${P}¿Qué muestra \`print(2 + 3)\`?`, opciones: [{ id: 'a', texto: '`2 + 3`' }, { id: 'b', texto: '`5`' }, { id: 'c', texto: '`23`' }], respuesta: 'b', explicacion: 'Python evalúa la suma antes de imprimir.' },
        { id: `m${n}q2`, tipo: 'salida', enunciado: `${P}Escribe exactamente lo que imprime este programa:`, codigo: 'for i in range(3):\n    print(i)', lenguaje: 'python', respuesta: '0\n1\n2' },
        { id: `m${n}q3`, tipo: 'multiple', enunciado: `${P}¿Cuáles son tipos de datos de Python?`, opciones: [{ id: 'a', texto: '`int`' }, { id: 'b', texto: '`str`' }, { id: 'c', texto: '`char`' }, { id: 'd', texto: '`list`' }], respuesta: ['a', 'b', 'd'] },
        { id: `m${n}q4`, tipo: 'texto', enunciado: `${P}¿Qué palabra clave define una función?`, respuesta: ['def'] },
        ...extra,
    ],
});

const NIVELES = [{ id: 'fundamentos', nombre: 'Fundamentos' }, { id: 'intermedio', nombre: 'Intermedio' }, { id: 'avanzado', nombre: 'Avanzado' }, { id: 'profesional', nombre: 'Profesional' }];
// Títulos provisionales (el temario definitivo lo define el equipo de contenido)
const MODULOS_PY = [
    'Primeros pasos con Python', 'Variables y tipos de datos', 'Decisiones con if', 'Bucles', 'Funciones',
    'Listas y tuplas', 'Diccionarios y conjuntos', 'Cadenas a fondo', 'Archivos y errores', 'Módulos y paquetes',
    'Programación orientada a objetos', 'Iteradores y generadores', 'Decoradores y contexto', 'Pruebas automáticas', 'Programación asíncrona',
    'APIs y la web', 'Bases de datos', 'Rendimiento y buenas prácticas', 'Empaquetado y despliegue', 'Arquitectura de proyectos reales',
];

function sesionesDemoPython() {
    return [
        {
            clave: 'm01s01', titulo: `${P}Tu primer programa`, duracionMin: 8, resumen: 'Qué es un programa, cómo se ejecuta y la función print().',
            objetivos: ['Entender qué es un programa', 'Usar print() para mostrar información', 'Ejecutar código en el editor'],
            narracion: { audio: 'audio/m01s01.wav', subtitulos: 'subtitulos/m01s01.vtt', voz: 'ElevenLabs (prueba)', transcripcion: CUES_S1.map(c => c.texto).join('\n') },
            animacion: { tipo: 'escena', escena: { duracion: 30, pasos: [
                { t: 0, accion: 'titulo', texto: 'Tu primer programa' },
                { t: 1.5, accion: 'texto', texto: 'Un programa es una lista de **instrucciones**.' },
                { t: 5, accion: 'diagrama', nodos: ['Tu código', 'Python', 'Salida'] },
                { t: 10, accion: 'limpiar' }, { t: 10, accion: 'titulo', texto: 'print()' },
                { t: 10.5, accion: 'escribir', codigo: 'print("Hola, Lurveta")\nprint(2 + 3)', lenguaje: 'python', duracion: 4 },
                { t: 15.5, accion: 'resaltar', lineas: [1] }, { t: 16, accion: 'salida', texto: 'Hola, Lurveta' },
                { t: 18, accion: 'resaltar', lineas: [2] }, { t: 18.5, accion: 'salida', texto: '5' },
                { t: 22, accion: 'texto', texto: 'Ahora te toca: abre el editor 👉' },
            ] } },
            bloques: [
                { tipo: 'nota', variante: 'aviso', md: 'Contenido de **prueba** para validar la plataforma. El curso real se publicará sesión por sesión.' },
                { tipo: 'texto', md: '## ¿Qué es un programa?\nUn programa es una secuencia de instrucciones que el ordenador ejecuta **en orden**, de arriba abajo.\n\nEn Python, la instrucción más sencilla es `print()`: muestra en la consola lo que pongas entre paréntesis.' },
                { tipo: 'codigo', lenguaje: 'python', titulo: 'hola.py', codigo: 'print("Hola, Lurveta")\nprint(2 + 3)', ejecutable: true },
                { tipo: 'texto', md: 'Fíjate en la diferencia:\n- Con comillas, `"2 + 3"` es **texto** y se muestra tal cual.\n- Sin comillas, `2 + 3` es una **operación** y se muestra el resultado.' },
                { tipo: 'ejercicio', id: 'm01s01e1', titulo: 'Saluda a Python', lenguaje: 'python', enunciado: 'Escribe un programa que imprima exactamente `Hola, mundo`.', inicial: '# Escribe tu código aquí\n', pruebas: [{ nombre: 'Imprime el saludo', salida: 'Hola, mundo' }], pistas: ['Usa la función `print()`.', 'El texto va entre comillas: `print("…")`.'] },
                { tipo: 'pregunta', formato: 'opcion', id: 'm01s01p1', enunciado: '¿Qué imprime `print(4 * 2)`?', opciones: [{ id: 'a', texto: '`4 * 2`' }, { id: 'b', texto: '`8`' }, { id: 'c', texto: '`42`' }], respuesta: 'b', explicacion: 'Sin comillas, Python calcula `4 * 2` y muestra `8`.' },
                { tipo: 'recursos', items: [{ titulo: 'Chuleta de print() (archivo privado)', media: 'recursos/chuleta-print.txt' }, { titulo: 'Documentación oficial de Python', url: 'https://docs.python.org/es/3/tutorial/' }] },
            ],
        },
        {
            clave: 'm01s02', titulo: `${P}Entrada de datos con input()`, duracionMin: 10, resumen: 'Leer datos del usuario y combinarlos con texto.',
            animacion: { tipo: 'escena', escena: { duracion: 18, pasos: [
                { t: 0, accion: 'titulo', texto: 'input()' },
                { t: 1, accion: 'escribir', codigo: 'nombre = input()\nprint("Hola,", nombre)', lenguaje: 'python', duracion: 3 },
                { t: 5, accion: 'resaltar', lineas: [1] }, { t: 5.5, accion: 'variables', valores: { nombre: '"Ana"' } },
                { t: 8, accion: 'resaltar', lineas: [2] }, { t: 8.5, accion: 'salida', texto: 'Hola, Ana' },
            ] } },
            narracion: { cues: [{ ini: 0.5, fin: 5, texto: '[Prueba] input() espera a que escribas algo.' }, { ini: 5, fin: 10, texto: 'Lo que escribes se guarda en una variable.' }, { ini: 10, fin: 17, texto: 'Luego puedes usarla para responder.' }], transcripcion: 'input() espera a que escribas algo. Lo que escribes se guarda en una variable. Luego puedes usarla para responder.' },
            bloques: [
                { tipo: 'texto', md: '`input()` lee una línea escrita por el usuario. En el editor, escribe la entrada en el campo **Entrada** de la consola (una línea por cada `input()`).' },
                { tipo: 'codigo', lenguaje: 'python', codigo: 'nombre = input()\nprint("Hola,", nombre)' },
                { tipo: 'ejercicio', id: 'm01s02e1', titulo: 'Suma dos números', lenguaje: 'python', enunciado: 'Lee dos números enteros (uno por línea) e imprime su suma.', inicial: 'a = int(input())\nb = int(input())\n# imprime la suma\n', pruebas: [{ nombre: '2 + 3', entrada: '2\n3', salida: '5' }, { nombre: '10 + -4', entrada: '10\n-4', salida: '6' }], pistas: ['Ya tienes `a` y `b`: solo falta `print(...)`.'] },
                { tipo: 'pregunta', formato: 'salida', id: 'm01s02p1', enunciado: 'Si escribes `7`, ¿qué imprime este programa?', codigo: 'n = int(input())\nprint(n * 2)', lenguaje: 'python', respuesta: '14', explicacion: '`int("7")` es 7 y 7 × 2 = 14.' },
            ],
        },
        {
            clave: 'm01s03', titulo: `${P}Bucles infinitos y cómo detenerlos`, duracionMin: 6, resumen: 'Prueba de seguridad del editor: un bucle que nunca termina se detiene solo.',
            bloques: [
                { tipo: 'nota', variante: 'consejo', md: 'Esta sesión de prueba sirve para comprobar el **límite de tiempo** del entorno aislado.' },
                { tipo: 'codigo', lenguaje: 'python', titulo: 'infinito.py', codigo: 'while True:\n    pass  # nunca termina: el editor lo detiene a los 10 s' },
                { tipo: 'texto', md: 'Pulsa **Probar en el editor** y luego **Ejecutar**. Verás que a los 10 segundos se detiene y la página sigue funcionando. También puedes pulsar **Detener**.' },
                { tipo: 'pregunta', formato: 'numero', id: 'm01s03p1', enunciado: '¿Cuántos segundos espera el editor antes de detener un programa de Python?', respuesta: 10, explicacion: 'El límite es de 10 segundos.' },
            ],
        },
    ];
}

function python() {
    const modulos = MODULOS_PY.map((titulo, i) => {
        const n = String(i + 1).padStart(2, '0');
        const sesiones = Array.from({ length: 6 }, (_, j) => ({
            clave: `m${n}s${String(j + 1).padStart(2, '0')}`, titulo: `${P}Sesión ${i + 1}.${j + 1}`, duracionMin: 12,
            resumen: 'Contenido pendiente de producción.', bloques: [{ tipo: 'texto', md: `Sesión de **prueba** ${i + 1}.${j + 1} del módulo «${titulo}». El contenido académico se desarrollará más adelante.` }],
        }));
        if (i === 0) {
            sesiones.splice(0, 3, ...sesionesDemoPython());
            // Recurso exclusivo de la sesión de pago para probar autorización y revocación.
            sesiones[3].narracion = { audio: 'audio/m01s04-prueba.wav', transcripcion: 'Audio sintético de prueba.' };
        }
        return {
            clave: `m${n}`, nivel: NIVELES[Math.floor(i / 5)].id, titulo, descripcion: `${P}Descripción provisional del módulo ${i + 1}.`,
            proyecto: { titulo: `Proyecto ${i + 1}: ${titulo.toLowerCase()}`, enunciado: `${P}Enunciado provisional del proyecto del módulo ${i + 1}.`, criterios: ['Funciona', 'Código legible'] },
            evaluacion: evaluacion(n),
            sesiones,
        };
    });
    return {
        formato: 'lurveta-academy@1',
        curso: {
            slug: 'python-professional', prueba: true, lenguaje: 'python', titulo: 'Python Professional: de cero a desarrollador avanzado',
            subtitulo: 'De tu primer print() a proyectos profesionales, con un editor de Python en el navegador y NEXUS como tutor.',
            descripcion: `${P}Descripción provisional. Cuatro niveles —Fundamentos, Intermedio, Avanzado y Profesional— con 20 módulos y 120 sesiones. Cada módulo termina con ejercicios, un proyecto y una evaluación; el curso cierra con un proyecto profesional.`,
            tecnologias: ['Python', 'Backend', 'Automatización'], dificultad: 'inicial', duracionHoras: 60,
            aprenderas: ['Escribir programas en Python desde cero', 'Estructuras de datos y algoritmos esenciales', 'Programación orientada a objetos', 'Pruebas, asincronía y APIs', 'Organizar y desplegar proyectos reales'],
            objetivos: ['Programar con autonomía en Python', 'Construir un proyecto profesional de principio a fin'],
            requisitos: [], niveles: NIVELES, leccionesGratis: 3,
            proyectos: [{ titulo: 'Un proyecto por módulo', descripcion: '20 proyectos prácticos revisados.' }],
            proyectoFinal: { titulo: 'Aplicación profesional en Python', enunciado: `${P}Enunciado provisional del proyecto final.`, criterios: ['Arquitectura clara', 'Pruebas automáticas', 'Documentación'] },
            certificacion: { notaMinima: 80, proyectoFinal: true, proyectosModulo: 'entregados', leccionesMin: 100 },
            identidad: { glifo: 'py' },
        },
        modulos,
    };
}

function corto({ slug, lenguaje, titulo, subtitulo, glifo, temas, tecnologias, ejecutor }) {
    return {
        formato: 'lurveta-academy@1',
        curso: { slug, prueba: true, lenguaje, ejecutor, titulo, subtitulo, descripcion: `${P}Estructura de prueba del curso.`, tecnologias, dificultad: 'inicial', duracionHoras: 30, leccionesGratis: 2,
            aprenderas: temas.map(t => t[0]), requisitos: [], niveles: [{ id: 'base', nombre: 'Base' }, { id: 'pro', nombre: 'Profesional' }], identidad: { glifo },
            proyectoFinal: { titulo: 'Proyecto final', enunciado: `${P}Provisional.` }, certificacion: { notaMinima: 80 } },
        modulos: temas.map(([t, cod], i) => ({
            clave: `m0${i + 1}`, nivel: i < 2 ? 'base' : 'pro', titulo: t, proyecto: { titulo: `Proyecto: ${t.toLowerCase()}`, enunciado: `${P}Provisional.` },
            evaluacion: { titulo: `Evaluación: ${t}`, notaAprobar: 70, intentosMax: 3, minutos: 10, esperaMin: 1, preguntas: [{ id: `${slug.slice(0, 3)}m${i}q1`, tipo: 'opcion', enunciado: `${P}Pregunta de prueba`, opciones: [{ id: 'a', texto: 'Correcta' }, { id: 'b', texto: 'Incorrecta' }], respuesta: 'a' }] },
            sesiones: [1, 2, 3].map(j => ({ clave: `m0${i + 1}s0${j}`, titulo: `${P}${t} · parte ${j}`, duracionMin: 9, bloques: [
                { tipo: 'texto', md: `Sesión de **prueba** de ${t.toLowerCase()}.` },
                { tipo: 'codigo', lenguaje: lenguaje === 'html-css' ? 'html' : 'javascript', codigo: cod },
                ...(j === 1 ? [{ tipo: 'ejercicio', id: `${slug.slice(0, 3)}m${i}e${j}`, titulo: 'Practica', lenguaje: ejecutor === 'web' ? 'web' : 'javascript', enunciado: ejecutor === 'web' ? 'Escribe un título `<h1>` que diga **Hola**.' : 'Imprime con `console.log` el número `42`.', inicial: ejecutor === 'web' ? '<!-- tu HTML -->\n' : '// tu código\n', pruebas: ejecutor === 'web' ? [{ nombre: 'Hay un <h1>', contiene: '<h1>' }, { nombre: 'Dice Hola', contiene: 'hola' }] : [{ nombre: 'Imprime 42', salida: '42' }] }] : []),
            ] })),
        })),
    };
}

function paquetes() {
    return [
        python(),
        corto({ slug: 'javascript-cero-avanzado', lenguaje: 'javascript', ejecutor: 'javascript', glifo: 'js', titulo: 'JavaScript: de cero a avanzado', subtitulo: 'El lenguaje de la web, desde las variables hasta la asincronía.', tecnologias: ['JavaScript', 'Web', 'Frontend'],
            temas: [['Variables y tipos', 'let edad = 20;\nconsole.log(edad);'], ['Funciones', 'const doble = n => n * 2;\nconsole.log(doble(21));'], ['Asincronía', 'const esperar = ms => new Promise(r => setTimeout(r, ms));\nawait esperar(100);\nconsole.log("listo");']] }),
        corto({ slug: 'html-css-profesional', lenguaje: 'html-css', ejecutor: 'web', glifo: '</>', titulo: 'HTML y CSS: desarrollo web profesional', subtitulo: 'Maquetación semántica, diseño responsive y accesibilidad.', tecnologias: ['HTML', 'CSS', 'Web', 'Frontend'],
            temas: [['Estructura HTML', '<main>\n  <h1>Hola</h1>\n  <p>Mi página</p>\n</main>'], ['Estilos con CSS', '<h1 class="t">Hola</h1>\n<style>\n  .t { color: tomato; }\n</style>'], ['Flexbox', '<div style="display:flex;gap:8px">\n  <b>1</b><b>2</b><b>3</b>\n</div>']] }),
    ];
}

module.exports = { paquetes, media, wav, vtt };

if (require.main === module && process.argv.includes('--exportar')) {
    const dir = path.join(__dirname, '..', 'academy', 'importacion');
    fs.mkdirSync(dir, { recursive: true });
    const [py] = paquetes();
    // Ejemplo legible del formato: el curso de Python con solo su primer módulo
    fs.writeFileSync(path.join(dir, 'ejemplo-python.json'), JSON.stringify({ ...py, modulos: py.modulos.slice(0, 1) }, null, 2) + '\n');
    console.log('✓ academy/importacion/ejemplo-python.json');
}
