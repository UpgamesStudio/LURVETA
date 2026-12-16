# Nexa · IA de Lurveta (Rediseño 01)

El asistente se llama **Nexa** de cara al público. Es un cambio de interfaz: el backend, los modelos, los prompts, los límites y los cobros no se tocaron.

## Qué se conserva (compatibilidad)

| Elemento | Valor |
|---|---|
| Endpoints | `/nexus/chat`, `/nexus/historial`, `/nexus/cuota` (sin cambios de contrato) |
| Almacenamiento local | `nx_hist_inv` (historial de invitado), `token`, `user_admin` |
| IDs y funciones | `#nxPanel`, `#nxMsgs`, `#nxForm`, `#nxInput`, `#nxMic`, `#nxSend`, `#nxCuota`, `#nxFab`, `nxToggle()`, `nxClose()`, `nxExpand()`, `nxEnviar()`, `nexusPreguntar()` |
| Archivos | `public/js/12-nexus.js` (lógica), `public/upgames-nexus-plus.js` (barra de búsqueda y compatibilidad: sin cambios) |

No hizo falta ninguna migración.

## Dónde vive

- Marcado: `public/biblioteca.html` (`#nxPanel`).
- Lógica: `public/js/12-nexus.js` → `public/script.js` (`node scripts/unir-js.js`).
- Estilos: bloque «Nexa» de `public/lurveta-ui.css` → `public/upgames-app.css` (`node scripts/unir-css.js`). Usa los tokens de `lurveta-one.css` (`--lv-*`), así que el tema claro sale de los mismos valores.
- Arte del núcleo: `public/nexa/nucleo.{avif,webp,jpg}` (880 × 684), recortado de la referencia aprobada 797678.png, sin textos ni botones. Se pide solo al abrir la bienvenida. En tema claro se invierte por CSS.

## Comportamiento

- Bienvenida (sin mensajes): núcleo, titular y tres tarjetas. «Explorar Lurveta» y «Aprender algo nuevo» envían una pregunta real; «Resolver una duda» pone el foco en el compositor.
- Primer mensaje: la bienvenida se contrae y se desvanece (solo `transform`/`opacity`). «Nuevo chat» la restaura.
- Móvil: pantalla completa bajo la cabecera real de Lurveta (`--nx-top`) y por encima del teclado (`--nx-kb`, vía `visualViewport`). Escritorio: ventana flotante; expandida centra el contenido.
- El núcleo se pausa con el panel cerrado y no se anima con `prefers-reduced-motion`.
- Al cerrar, el foco vuelve al control que abrió el panel.
- Es modal (`aria-modal="true"`, el foco no sale del panel) en móvil y expandido; la ventana flotante de escritorio no lo es.
- Enviar y «Nuevo chat» esperan a que termine la carga del historial; «Nuevo chat» solo vacía la conversación si el servidor confirmó el borrado.

## Renombre global

Todo el texto que ve la persona (interfaz, legales, Academy, Blogs, Economía/Premium, admin, correos) y el nombre con que se presentan los prompts dicen «Nexa». No se renombró nada técnico:

- Rutas `/nexus/*`, archivos y módulos (`modulos/nexus/`, `nexusPublish.js`, `upgames-nexus-plus.js`), variables de entorno (`NEXUS_*`), claves de almacenamiento (`nx_*`, `UG_NEXUS_*`) e identificadores de código.
- Valores guardados en base de datos: `borradoPor: 'NEXUS'`, `emisor: 'NEXUS'`, `fuente: 'NEXUS'` y las fuentes de moderación `Nexus visión` / `Nexus reglas`. La interfaz los traduce a «Nexa» al mostrarlos.
- `docs/` históricos, `marketing/` y `apps/` no se tocaron.

Pendiente del propietario: la versión legal (`modulos/versionLegal.js`) no se subió, así que el cambio de nombre en los textos legales no fuerza una nueva aceptación.

## Pruebas

`node test/real/nexa.js` (navegador real, API simulada; `CAPTURAS=dir` guarda capturas). Corre en `.github/workflows/pruebas-reales.yml`.
