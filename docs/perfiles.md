# Perfiles · sistema visual compartido

El perfil propio (`/public/biblioteca.html?tab=perfil`, vista `#profile-view`) y el perfil público
(`/public/perfil-publico.html?usuario=…`) se dibujan con el mismo sistema. Solo cambian las acciones:
el dueño ve **Publicar · Mensajes · Ajustes** y el visitante **Seguir · Mensaje · Compartir · Regalar**.

## Archivos

| Archivo | Qué hace |
|---|---|
| `public/lurveta-perfil.css` | Estructura `.lvp` (portada, tarjeta de vidrio, avatar, nombre, insignias, bio, redes, cifras), pestañas `.lvp-tabs` con indicador deslizante, las cinco composiciones, la hoja «Diseño del perfil», cosméticos comprados dentro del perfil y neutralizadores de los temas heredados (`data-tema`). Usa solo los tokens `--lv-*` de `lurveta-one.css` (`--lv-text` es el texto; `--lv-ink` es el texto **sobre el acento**). |
| `public/lurveta-perfil.js` | `window.LVPerfil`: helpers compartidos (`pintarRedes` con `href` escapado, `insignia`, `avatar`, `portada`, `fmt`, `desde`, `compartir`, `toast`), composiciones (`aplicarComposicion`, `elegirComposicion`), `pestanas`, `entrar` (animación de entrada) y `certificados` de Academy. |
| `rutas/perfil.js` | `GET /usuarios/perfil-publico/:usuario` devuelve también `perfilComposicion` (lista blanca). `PUT /usuarios/update-perfil-composicion` guarda la composición del usuario de la sesión. |
| `index.js` | `UsuarioSchema.perfilComposicion` (enum, sin valor por defecto: los perfiles existentes no se migran; el cliente usa `creador`). |

Los IDs que usaban los scripts existentes se conservan (`#pf-*`, `#pp-*`, `#hero-*`, `#stat-*`,
`.pf2-avatar-wrap` para el marco cosmético, `.hero-avatar-wrap`, `.hero-username`), así que tienda,
cosméticos, seguidores, chat, ajustes y Academy siguen funcionando sin cambios.

## Composiciones

`creador` (predeterminada) · `minimalista` · `desarrollador` · `portafolio` · `comunidad`.
Son presentación pura: no cambian datos ni permisos. El dueño las elige en **Ajustes → Diseño del perfil**
(o con el botón de diseño en su perfil público) con vista previa en vivo; *Cancelar* o *Esc* restauran
la anterior y solo se confirma cuando el servidor acepta el cambio. `desarrollador` ordena GitHub y
LinkedIn primero.

### Contrato del endpoint

```
PUT /usuarios/update-perfil-composicion      Authorization: Bearer <token>
{ "composicion": "desarrollador" }
→ 200 { success: true, composicion }     · 400 si no es texto de la lista · 401 sin sesión
```

Siempre escribe en el usuario del token (un `usuario` en el cuerpo se ignora). Como toda escritura
correcta, vacía la caché corta de respuestas, así el perfil público muestra el cambio al instante.

## Pruebas

- `node test/perfiles.test.js` (en `npm test`): las cinco composiciones, valores inválidos (HTML,
  vacío, número, arreglo), sesión, aislamiento entre usuarios y la lista blanca del perfil público.
- `test/real/navegacion.js`: accesos, pestañas y la cabecera compartida del perfil propio.
- `test/real/consistency.js`: el perfil público en móvil/escritorio y temas.

## Retirada

`public/perfil-v6.css` y `public/academy/perfil-certificados.js` ya no los carga ninguna página
(los reemplazan `lurveta-perfil.css` y `LVPerfil.certificados`). Se conservan para poder volver atrás
revirtiendo solo el HTML.
