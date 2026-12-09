# Lurveta Academy — arquitectura (fase 1: plataforma)

Servicio integrado en Lurveta: misma cuenta, misma economía (UpCoins), mismo Premium, mismo NEXUS, mismo panel y mismas notificaciones. **El contenido académico todavía no existe**: los tres cursos de lanzamiento traen contenido de PRUEBA (`prueba: true`) que solo aparece fuera de producción.

## Probarlo en local

```bash
npm install
npm run academy            # = node scripts/academy-local.js
```

Arranca el servidor real (`index.js`) con MongoDB en memoria, crea cuentas, sube los archivos de prueba, importa y publica los tres cursos **por la API del panel** y compra Premium con UpCoins para dos cuentas. Contraseña de todas: `Academy2026!`

| Cuenta | Para probar |
|---|---|
| `estudiante` | 2.000 UC: compra de cursos (650 UC) |
| `sinsaldo` | 100 UC: saldo insuficiente |
| `semanal` | Premium semanal: **no** incluye Academy |
| `mensual` / `anual` | Premium mensual / anual: Academy completo |
| `admin` | dueño del panel → `/admin/?api=http://localhost:10090` → Plataforma → Academy |

Sin dinero real: todo se paga con UpCoins de prueba en una base local. Con `MONGODB_URI=mongodb://127.0.0.1/academy-dev` los datos persisten entre arranques. Con `GROQ_API_KEY` el tutor NEXUS responde de verdad.

## Mapa

| Archivo | Qué hace |
|---|---|
| `modulos/academy/modelos.js` | Colecciones `academy_*`: cursos, módulos, sesiones (borrador `b` / publicado `p`), media, adquisiciones, progreso, intentos, entregas, certificados, incidencias |
| `modulos/academy/acceso.js` | **Única autoridad de acceso**: gratis (primeras N del módulo 1), adquirido (permanente) o Premium con Academy (`academyHasta`). Precio fijo `PRECIO_UC = 650` |
| `modulos/academy/compras.js` | Compra atómica e idempotente, recuperación tras caídas, reembolsos, suspensiones, cortesías, contracargos |
| `modulos/academy/contenido.js` | Árbol publicado (caché por versión), publicación de versiones, sesión segura para el navegador |
| `modulos/academy/evaluacion.js` | Corrección en el servidor y requisitos del certificado (funciones puras) |
| `modulos/academy/certificados.js` | Código `LVA-XXXX-XXXX-XXXX` y firma HMAC verificable |
| `modulos/academy/media.js` | Archivos privados (GridFS o Cloudinary `authenticated`), URLs firmadas que caducan, Range |
| `modulos/academy/importar.js` | Importación JSON `lurveta-academy@1` (simular / fusionar / reemplazar) |
| `modulos/academy/tutor.js` | NEXUS Academy: contexto de la sesión, cuota de NEXUS, sin soluciones completas |
| `modulos/academy/validar.js` | Normaliza todo el contenido; catálogo extensible de lenguajes |
| `rutas/academy.js` | API del estudiante `/academy/*` |
| `rutas/adminAcademy.js` | API del panel `/admin/academy/*` (permiso `academy`; dinero → `finanzas`) |
| `public/academy.html` + `public/academy/` | Web: `app.js` (portada, curso, compras, evaluaciones, certificados), `aprender.js` (reproductor, editor, consola, NEXUS), `ejecutor.js` (ejecución aislada), `texto.js` (markdown seguro y resaltado) |
| `admin/academy-admin.js` | Sección «Academy» del panel |
| `academy/index.html` | `lurveta.com/academy/` → la aplicación (reservado para las futuras páginas SEO) |

Cambios fuera de Academy (mínimos): `upcoins.cobrar/devolver` aceptan `ref` (opcional); `tienda.js` (precios, `academyHasta`, gancho de contracargo); `live.js` (tipo `curso` en transacciones); `adminEconomia.js` (clasifica `curso` y quita Academy al retirar Premium); `adminPanel.js` (permiso `academy`); `nexus.js` devuelve su cuota; `index.js` (registro, `academyHasta`, cuerpo propio de 3 rutas del panel, montaje local); `admin/index.html` (entrada y sección); `perfil-publico.html` (certificados visibles).

**Lanzamiento** (pendiente): añadir Academy al centro de Servicios (`public/lurveta-nav.js`: `addService('Academy','school-outline',()=>{location.href='./academy.html'})`), publicar cursos sin la marca de prueba. Los precios con Academy (Términos v8.5) son el único catálogo: `ACADEMY_PRECIOS` ya no existe.

## Experiencia por turnos (fase 1 de la evolución)

La sesión ya no es una página larga: se muestra **un turno a la vez** (intro → animación → explicación/ejemplo → práctica → comprueba → resumen). Los turnos salen de los bloques que ya existen, con `public/academy/turnos-modelo.js` (mismo código en navegador y servidor): **no hay que reimportar cursos** y el número de turnos depende del contenido real.

| Pieza | Qué hace |
|---|---|
| `public/academy/turnos-modelo.js` | Bloques → turnos (determinista; la analítica lo usa para saber qué es el turno N) |
| `public/academy/aprender.js` | Reproductor por turnos: barra de progreso, ← →, deslizar en móvil, transiciones, guardado y recuperación del turno exacto, celebraciones, XP |
| `public/academy/traza.js` + `ejecutor.js` (`trazar`) | Ejecución **paso a paso** del código real en el worker aislado (`sys.settrace`, tope 400 pasos): línea actual, pila de llamadas, variables que cambian, salida y explicación en texto. Predicción opcional del estudiante. Solo Python |
| `public/academy/turnos.css` | Estilos de turnos, traza, gamificación y nuevas acciones de escena; sin movimiento con `prefers-reduced-motion` |
| `modulos/academy/logros.js` | XP, nivel, racha, objetivo diario y logros **derivados del progreso real**. Los XP no son UpCoins ni tienen valor económico |
| `modulos/academy/analitica.js` | Academy Analytics + Nexus Analytics (solo lectura; muestra mínima n ≥ 10 para recomendar) |

- **Nuevas acciones de escena** (opcionales, compatibles): `memoria` (valores), `pila` (nodos), `estructura` (nodos + `lineas` resaltadas), `flujo` (nodos + `lineas` = activo), `esperar` (pausa hasta que el estudiante continúa). El reproductor también avanza por pasos (`,` y `.`).
- **Progreso** (campos nuevos, sin migración: `lecciones` es `Mixed`): `lecciones.<clave>.turno`, `.turnoMax`, `.turnoV` (versión del curso con la que se guardó el turno), `.seg` y `.segEn` (segundos activos: nunca más que el tiempo real desde el guardado anterior, máx. 90 por guardado), `ultima.turno`, `tz` (zona horaria del estudiante, fijada la primera vez), `dias` (AAAA-MM-DD en su zona, calculados en el servidor; se recortan a 400 al pasar de 450) y `nexus.<clave>` (número de consultas al tutor; nunca el texto).
- **API nueva**: `GET /academy/logros` (estudiante) y `GET /admin/academy/analitica?curso=&modulo=&leccion=&desde=&hasta=&tz=` (permiso `academy`; las fechas son días en la zona del administrador, por defecto Colombia; `desde > hasta` → 400). `POST …/progreso` acepta además `turno` (validado contra los turnos reales de la sesión), `seg` y `tz`.
- **NEXUS** recibe el turno actual como contexto y tiene el modo `alternativa` («explícamelo de otra forma»). Cuota, límites y bloqueo durante evaluaciones sin cambios.
- **Analítica: definiciones**
  - *Estudiante*: abrió al menos una sesión (un progreso creado solo por un marcador no cuenta). La cohorte del periodo = quienes empezaron el curso en él.
  - *Estados*: activo (≤ 7 días), inactividad temporal (7–30), abandono confirmado (> 30 sin terminar), **terminó lo gratuito** (completó las sesiones gratis y no tiene acceso de pago: no es abandono) y completado (solo cuentan las sesiones publicadas hoy).
  - *Acceso actual*: compra · cortesía · suspendida (sin acceso mientras se revisa) · Premium con Academy · reembolsada · solo gratis.
  - *Comercial*: cobros y compradores desde `live_transacciones` (fuente de verdad); reembolsos desde el historial de la adquisición (un pago fallido no es un reembolso).
  - *Conversión*: base = quienes empezaron sin compra previa ni Premium con Academy en ese momento (según los pases registrados). Convertido = compró después y la compra sigue vigente; reembolsados y paso a Premium se muestran aparte.
  - *Retención y pérdida*: solo aperturas de hace más de 3 días. *Estancamiento*: turno más avanzado (`turnoMax`) de quien no completó la sesión; turnos de otra versión se cuentan aparte.
  - *Dificultad*: ejercicios con la cohorte madura; preguntas con acierto **a la primera** y acierto final. *NEXUS*: personas distintas que consultaron (las consultas totales, aparte). *Tiempo*: mediana.
  - Nexus Analytics solo recomienda con n ≥ 10 estudiantes y lo indica.
- **Gamificación**: XP y logros derivados del progreso; los XP no son UpCoins. Las rachas usan la zona horaria guardada del estudiante; el navegador no puede elegir el día.
- **Trazador**: `reprlib` (nunca convierte objetos enormes a texto), variables solo en los 6 marcos superiores, 400 pasos como máximo, resultado ≤ 1,5 MB; el tope es `BaseException`, así que un `except Exception` del estudiante no lo desactiva.
- Pruebas: `node test/academyTurnos.test.js` (puras) y 4 escenarios nuevos en `test/academy.test.js`; `test/real/academy.js` recorre los turnos en Chromium.

## Economía

- **Curso: 650 UC exactos**, acceso permanente, actualizaciones incluidas, independiente de Premium.
- Cobro: primero UpCoins comprados, luego ganados (`upcoins.cobrar`). Con un retiro pendiente, lo ganado no se gasta.
- **Sin cobros dobles**: índice único (usuario, curso) + cobro con `ref` anotada en el usuario en la misma operación + `ref` única en `live_transacciones`.
- **Recuperación**: si el proceso cae entre cobrar y activar, la tarea de cada minuto mira si la `ref` quedó cobrada: entrega o libera.
- **Reembolso** (panel, permiso finanzas): devuelve cada parte a su sitio (comprados → `monedas`, ganados → `saldo`), quita el acceso, conserva el progreso. La recompra cobra una sola vez.
- **Contracargo de un paquete de UpCoins**: los cursos pagados con UpCoins comprados pasan a «suspendida» (revisión en el panel). No se borra nada.
- **Premium** (`rutas/tienda.js`): semanal US$1,99 / 100 UC (sin Academy) · mensual US$9,99 / 500 UC · anual US$59,99 / 3.000 UC. Mensual y anual suman sus días a `academyHasta` (no al vencimiento de Premium): un semanal, antes o después, alarga Premium pero no Academy. `modulos/vigenciasPremium.js` repite la misma regla al revertir un pago. Recompensas sin cambios (25 / 100 / 1.250 UC de regalo). Un pago iniciado con el catálogo anterior (US$4,99 / US$39,99) y aprobado después entrega los días pagados **sin** Academy (`planAcademy: false`).
- **Business** (`modulos/businessEquipos.js` → `academyDe`): un espacio activo cuyo plan vigente tiene la función `academy` abre los cursos al propietario y a los miembros activos (permiso `academy.usar`). Solo cuenta una suscripción asignada por Lurveta o con precio; nunca el plan base ni un plan gratuito al que se suscribe el propietario. `rutas/academy.js` lo comprueba en cada petición y, si falla, deniega.

## Seguridad

- El servidor decide el acceso en cada petición (sesión, archivo, pregunta, evaluación, proyecto, tutor, progreso). El navegador no recibe sesiones de pago sin derecho, ni respuestas de preguntas, ni preguntas de evaluación con su solución.
- **Archivos**: sin enlaces públicos permanentes; URL firmada (HMAC, 20 min, atada al usuario) que solo se emite tras comprobar el acceso a esa sesión.
- **Código del estudiante**: nunca en el servidor. En el navegador, dentro de `<iframe sandbox="allow-scripts">` sin `allow-same-origin` (origen opaco: sin token, cookies, `localStorage` ni DOM de Lurveta) + Web Worker + CSP propia (Python solo puede bajar Pyodide; JS sin red) + límite de tiempo (10 s Python, 5 s JS) y de salida (200 KB). Al pasarse se destruye el marco. HTML/CSS: vista previa en marco aislado, sin red y sin scripts salvo que el estudiante los active.
- **Certificados verificables**: el navegador no certifica. Cuenta la nota de evaluaciones corregidas en el servidor (≥ 80 %) y el proyecto final **aprobado por una persona**; los ejercicios del editor son práctica. Firma HMAC: si alguien edita la base de datos, la verificación pública lo detecta.
- **Progreso**: completar exige haber abierto la sesión y un tiempo mínimo (`ACADEMY_MIN_SEG`, `ACADEMY_FACTOR_SEG`). Evaluaciones: un intento abierto a la vez, tiempo límite, intentos máximos, espera entre intentos, doble envío idempotente. NEXUS se pausa durante una evaluación abierta.
- **Borradores**: el panel solo escribe `b`; publicar valida todo el curso (incluidos archivos) y copia a `p`.

## Formato de importación `lurveta-academy@1`

Ejemplo completo: [`academy/importacion/ejemplo-python.json`](../academy/importacion/ejemplo-python.json). Resumen:

```jsonc
{ "formato": "lurveta-academy@1",
  "curso": { "slug": "python-professional", "lenguaje": "python", "titulo": "…", "niveles": [{ "id": "fundamentos", "nombre": "Fundamentos" }],
             "leccionesGratis": 3, "certificacion": { "notaMinima": 80, "proyectoFinal": true, "proyectosModulo": "entregados", "leccionesMin": 100 }, "proyectoFinal": { "titulo": "…" } },
  "modulos": [{ "clave": "m01", "nivel": "fundamentos", "titulo": "…",
      "proyecto": { "titulo": "…", "enunciado": "…" },
      "evaluacion": { "notaAprobar": 70, "intentosMax": 3, "minutos": 20, "esperaMin": 30,
                      "preguntas": [{ "id": "q1", "tipo": "opcion|multiple|numero|texto|salida|codigo", "enunciado": "…", "opciones": [], "respuesta": "…" }] },
      "sesiones": [{ "clave": "m01s01", "titulo": "…", "duracionMin": 8,
          "narracion": { "audio": "audio/m01s01.mp3", "subtitulos": "subtitulos/m01s01.vtt", "transcripcion": "…", "voz": "ElevenLabs · …" },
          "animacion": { "tipo": "escena", "escena": { "duracion": 30, "pasos": [{ "t": 0, "accion": "titulo", "texto": "…" }] } },
          "bloques": [ { "tipo": "texto", "md": "…" }, { "tipo": "codigo", "lenguaje": "python", "codigo": "…" },
                       { "tipo": "ejercicio", "id": "e1", "enunciado": "…", "inicial": "…", "pruebas": [{ "entrada": "…", "salida": "…" }], "pistas": [] },
                       { "tipo": "pregunta", "formato": "opcion", "id": "p1", "enunciado": "…", "opciones": [], "respuesta": "b", "explicacion": "…" },
                       { "tipo": "recursos", "items": [{ "titulo": "…", "media": "recursos/chuleta.pdf" }] } ] }] }] }
```

- Animación por código: pasos `titulo`, `texto`, `codigo`, `escribir` (con `duracion`), `resaltar` (`lineas`), `variables` (`valores`), `salida`, `diagrama` (`nodos`), `limpiar`; se sincroniza con el audio. También `{"tipo": "video", "video": "video/m01s01.mp4"}` para animaciones renderizadas (Manim, Remotion…).
- Archivos: se citan por su nombre; se suben antes (panel → curso → «Carpeta» conserva las rutas). Un nombre sin archivo es un error.
- Flujo para las 120 sesiones: subir carpeta de audios/subtítulos → **Simular** → Importar (borrador) → revisar → **Publicar versión**.
- Añadir TypeScript, React, Rust, C, C++, C#, SQL, Go, Kotlin, Swift…: basta con un paquete con otro `lenguaje`; el catálogo de `validar.js` solo da colores e icono por defecto. Hoy se ejecutan en el navegador Python, JavaScript (y TypeScript sin tipos) y HTML/CSS; el resto puede usar evaluaciones y proyectos hasta añadir su motor.

## Variables de entorno

| Variable | Por defecto | Para qué |
|---|---|---|
| `ACADEMY_MODO_PRUEBA` | `1` fuera de producción | `1`/`0` fuerza mostrar u ocultar los cursos de prueba |
| `ACADEMY_MEDIA_ALMACEN` | `gridfs` | `cloudinary` = archivos `authenticated` en Cloudinary |
| `ACADEMY_MEDIA_MIN` | `20` | Minutos de validez de las URLs firmadas |
| `ACADEMY_MIN_SEG` / `ACADEMY_FACTOR_SEG` | `10` / `0.15` | Tiempo mínimo para marcar una sesión completada |
| `ACADEMY_CERT_SECRET`, `ACADEMY_MEDIA_SECRET` | derivadas de `JWT_SECRET` | Claves de firma propias (recomendado en producción) |
| `ACADEMY_COMPRAS_MIN` | `10` | Compras por minuto y usuario |

## Pruebas

- `node test/academyUnidad.test.js` — corrección, firmas, validación, caídas a mitad de compra, contracargos, retiros pendientes.
- `node test/academy.test.js` — servidor real + Mongo en memoria: 35 escenarios (compras simultáneas y duplicadas, Premium, expiración, protección, evaluaciones, certificados, reembolsos, panel, importación, tutor).
- `node test/real/academy.js` — Chromium real: interfaz, Pyodide, aislamiento, bucles infinitos, compra por la interfaz, móvil, tema claro, panel. Capturas en `test/real/capturas-academy/`.
