# Lurveta One — fase 1, base compartida (borrador)
Paleta fuente: Discovery de biblioteca, #090e12 / #eef5f3 / #71edba. Modo claro #eef0f3 / #12151a / #08734e. Preferencia existente ug_modo, compartida por origen; evento ug:modo. No cambia sesiones, economía, API ni contenido de usuarios.
Incluye 15 pantallas institucionales. Las publicaciones SEO y blogs renderizados por el usuario conservan su diseño deliberadamente; los juegos y herramientas de marketing tampoco se modifican.
Pendientes para aceptación: render y contraste de cada estado real autenticado, revisión de colores literales legados, iconografía, capturas móviles/escritorio, pruebas de navegación y regresión, revisión de PWA y correo. No equivale a 10/10. No fusionar antes de aprobación.

## Conservación funcional
No reconstruir HTML de producto. El test compara el HTML con la revisión base, permitiendo únicamente hooks de apariencia y versión CSS. Se restaura la visibilidad del carrusel original sin cambiar su controlador. Se preserva el iframe de comentarios y su tema propio. Backend, API, economía, autenticación y controladores intactos. Capturas de estados públicos sin API de producción; las redirecciones no son vistas autenticadas.
