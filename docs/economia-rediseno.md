# Centro económico — rediseño (rama `claude/rediseno-economia-centro`)

Base: `main` en `d6aa45f` (Merge PR #65, 3 dic 2026). Sin cambios de backend, contratos, precios, saldos, webhooks, retiros, reembolsos ni lógica de derechos. No se tocó Railway ni secretos.

## 1. Auditoría (fase A)

### Mapa real
| Pieza | Archivo | Qué hace |
|---|---|---|
| Vista Economía | `public/biblioteca.html` `#economia-view` | Antes: «Creator Studio» con 4 secciones (Resumen, Publicaciones, Ganar más, Cobros). Premium y la tienda vivían al fondo de Cobros, debajo del método de cobro del creador. |
| Lógica de la vista | `public/js/09-economia.js`, `15-extras.js` (se unen en `script.js` con `scripts/unir-js.js`) | Saldo con sondeo cada 8 s (`/economia/mi-saldo`), gráficas de creador, método de cobro, retiro, Mi Premium, apertura de la tienda, `ecoSec()` |
| Pagos | `public/upgames-pagos.js` (`UGPagos`) | Mercado Pago (Card Payment Brick), PayPal y UpCoins. Clave idempotente por intento (`uid()`), botón deshabilitado al pagar |
| Catálogo y cobro | `rutas/tienda.js` | `GET /tienda/catalogo`, `GET /tienda/mi-plan`, `POST /tienda/pagar`, PayPal, `POST /pagos/mp/pagar`, webhook MP. Precio siempre del servidor; entrega idempotente por `ref` |
| Saldo | `modulos/upcoins.js` | 1 UC = US$0,02. `monedas` (comprados, no retirables) + `saldo` USD (ganados, retirables); retiro pendiente bloquea lo ganado |
| Vigencias | `modulos/vigenciasPremium.js`, `modulos/academy/acceso.js` | `planHasta`, `academyHasta` (solo planes con `academy: true`), curso individual 650 UC permanente, primeras sesiones gratis |
| Academy | `rutas/academy.js` `GET /academy/catalogo` | Cursos visibles (`filtroVisible`: en producción sin cursos `prueba`), acceso y progreso por usuario |
| Métricas | `public/upgames-metricas.js`, `rutas/metricas.js` | Eventos anónimos con lista blanca `TIPOS` (visita, búsqueda, ficha, descarga, registro) |

### Acuerdos históricos contra el backend
- `rutas/tienda.js` tiene **dos tablas de precios** tras el interruptor `ACADEMY_PRECIOS`:
  - con `ACADEMY_PRECIOS=1` (y siempre fuera de producción): semanal US$1,99 sin Academy · 30 días US$9,99 con Academy · 1 año US$59,99 con Academy. Coincide con lo acordado.
  - en producción sin la variable: **30 días US$4,99 y 1 año US$39,99, sin Academy y sin semanal**.
  - **No sé cuál está activo en Railway** (no se consultó). La interfaz nueva no escribe ningún precio: lee el catálogo, calcula el ahorro con los datos vigentes y solo habla de Academy en los planes con `academy: true`. Con la tabla anterior muestra «ahorras US$19,89 (33 %)» y no menciona Academy en los planes.
- Los planes son **prepago, sin renovación automática** (renovar suma días). La interfaz no habla de suscripción recurrente ni de cancelación: dice «pago único, no se renueva solo».
- Ahorro con los precios de Academy: 12 × 9,99 = 119,88 → anual 59,99 → ahorro 59,89 (49,96 %, «50 %»), 5,00 al mes. Nota: doce planes de 30 días son 360 días y el anual 365.
- Python Professional y los otros dos cursos de la semilla local son `prueba: true`: en producción no aparecen hasta publicarse sin esa marca. La interfaz solo lista lo que devuelve `/academy/catalogo` y marca «Contenido de prueba» cuando aplica. La duración en horas no se muestra.

### Hallazgos (no corregidos en el backend; separar del rediseño)
1. **Beneficio exagerado**: `BENEFICIOS_PASE` dice «+10% de UpCoins extra en cada paquete», pero `REPARTO.bonoPaquete` lo recorta por el tope del 50 %: hoy solo el paquete de 250 UC recibe bono (24 UC ≈ 9,6 %); los de 550, 1.400 y 3.000 reciben 0. Es texto del servidor (también lo leen Términos y NEXUS): propongo cambiarlo a «UpCoins extra en algunos paquetes (con tope)». En el cliente: la tienda muestra el bono real por paquete, se quitó el «+10 %» genérico de `upgames-pagos.js` y la lista de beneficios lleva una nota.
2. **Precio falso en el pago**: `upgames-pagos.js` decía «Conseguir UpCoins · Desde US$1,29»; el paquete más barato es US$5,49. Ahora se calcula del catálogo.
3. **Precio desactualizado en la página puente**: «Premium … desde US$4.99» (no vale con la tabla de Academy). Ahora dice «ver planes».
4. **Saldo pequeño mal formateado**: 20 UC se mostraban «20.00» (en es-CO se lee veinte mil). Corregido en `09-economia.js`.
5. `test/lurveta-one.test.js` falla **también en `main`** (compara `index.html` con una revisión base). No está en `npm test`. Preexistente, no tocado.
6. En la carga de la biblioteca hay un 404 de un script (también en `main`); no es de este trabajo.
7. Riesgo de producto (no de código): con `ACADEMY_PRECIOS` desactivado, `Premium 30 días` cuesta US$4,99 en dinero pero 250 UC; con la tabla de Academy los precios en UC siguen la equivalencia. Sin cambios.

### Navegación, estados y abandono (antes)
- Comprar Premium exigía: Perfil → Economía → Cobros → bajar por el método de cobro del creador → Mi Premium. La tienda de UpCoins, un botón dentro de Cobros.
- Sin estado de sesión vencida, sin vacío de actividad, error genérico «No se pudo cargar tu plan».
- El historial de compras era un `<details>` dentro de Mi Premium; los retiros, en otra vista.
- Varias rutas llamaban `ecoSec('cobros')` y luego desplazaban hasta `#eco-plan` o `#eco-tienda`.

## 2. Qué cambia (fases B–E)

### Arquitectura de información
```
Economía
├─ Billetera (siempre visible): saldo total, desglose, estado Premium, accesos rápidos
├─ Inicio      tarjetas ordenadas según el estado (gratis / activo / vencido)
├─ UpCoins     tienda dedicada: paquetes → resumen → pago
├─ Premium     mi plan · comparación · resumen → pago · Academy
├─ Actividad   compras y recargas con filtros · retiros
├─ Creador     Creator Studio completo (KPIs, gráficas, rendimiento, método de cobro, retiro)
└─ Usar UpCoins  misiones, estilo, regalar Premium, referidos, promoción de lives (sin cambios)
```
Las compras quedan separadas de las herramientas financieras de creador; ninguna capacidad se eliminó.

### Archivos
| Archivo | Cambio |
|---|---|
| `public/biblioteca.html` | Nueva estructura de `#economia-view`. Los 52 ids anteriores se conservan (lo comprueba la prueba). Carga `lurveta-economia.css/js` y `lurveta-promo.js` |
| `public/lurveta-economia.js` (nuevo) | Billetera, Inicio, tienda, Premium, Academy, Actividad. Parte pura exportada para pruebas |
| `public/lurveta-economia.css` (nuevo) | Tokens `--lv-*` de Lurveta One, claro y oscuro, vidrio en billetera y barra de secciones, `prefers-reduced-motion` y `prefers-reduced-transparency` |
| `public/lurveta-promo.js` (nuevo) | Banner de Premium |
| `public/js/15-extras.js` | `ecoSec()` con 6 secciones, alias de los nombres antiguos y teclado; `ecoAbrirTienda()` y `ecoCargarPlan()` delegan en el centro |
| `public/js/09-economia.js` | Formato del saldo menor que 100 |
| `public/upgames-pagos.js` | Dos textos corregidos (hallazgos 1 y 2). Flujo y contratos idénticos |
| `public/lurveta-nav.js`, `lurveta-consistency.js` | Accesos «Premium» y «Comprar UpCoins» abren su sección |
| `public/puente.html` | Texto del enlace a Premium sin precio |
| `service-worker.js` | `CACHE_VERSION` 8.8.6 → 8.8.7 |
| `test/economiaCentro.test.js` (nuevo, en `npm test`) | 22 pruebas |

### Cómo se conserva cada función
- Saldo, desglose, retención: mismos ids y el mismo sondeo de `09-economia.js`.
- Creator Studio, rendimiento por publicación, método de cobro, retiro: mismo HTML, movido a «Creador».
- Mi Premium: estado, renovar (+días), cambiar de plan, recordatorio, estadísticas; el historial pasa a Actividad.
- Pagos: `UGPagos.pagar()` sin cambios de contrato (Mercado Pago, PayPal, UpCoins, estado pendiente, rechazo, reintento PayPal).
- Enlaces profundos: `?plan=1` abre Premium; `?eco=resumen|publicaciones|cobros` → Creador (con desplazamiento a la parte pedida); `?eco=premium|upcoins|actividad` nuevos. `nxIrPremium`, notificación de vencimiento y menús siguen funcionando.
- Regalar Premium, misiones, estilo, referidos, promoción de lives: intactos en «Usar UpCoins».

### Integridad
- Ninguna cifra escrita a mano (prueba automática, salvo la equivalencia US$0,02 y la tarifa de creador US$1,50 existente).
- Nada se acredita en el navegador: tras pagar se vuelve a pedir `/tienda/mi-plan` y `/economia/mi-saldo`.
- Nada preseleccionado; el CTA de pago se deshabilita al pulsarlo. Prueba en navegador: triple clic en «Pagar con UpCoins» → 1 petición, 500 UC cobrados una vez, plan y Academy activos.
- El banner pinta los textos con `textContent`.

### Banner (fase E)
Implementado: no modal, cierre de 44 px, CTA a la comparación, variante de renovación para vencidos, sin Premium activo ni invitados, solo en el inicio y nunca con fichas, NEXUS, modales, pagos o un campo con foco. Frecuencia por impresión real (≥50 % visible), 7 días por defecto, configurable, coordinado entre pestañas, sin repetir al recargar.

**Pendiente de autorización (requiere contrato o datos nuevos):**
- Persistencia entre dispositivos: campo en el usuario (p. ej. `promoPremium: { ultima, cierres }`) y `PUT /tienda/promo` autenticado.
- Gestión desde el panel: documento `config_promos/_id:'premium'` con `{ activo, cadaDias, textos, destino, desde, hasta }`, `GET /tienda/promo` público (cacheado) y edición en `rutas/adminEconomia.js` con `verificarAdmin`. Mientras tanto se puede sustituir la configuración con `window.LV_PROMO_CONFIG`.

### Analítica (fase F)
Los eventos (`vista_planes`, `paquete_seleccionado`, `plan_seleccionado`, `checkout_inicio`, `checkout_cancelado`, `compra_confirmada` —solo tras respuesta del servidor—, `promo_impresion`, `promo_cierre`, `promo_clic`) se publican como `lv:eco` en `window`, deduplicados, sin datos personales ni importes. **No se envían**: `/m/e` descarta tipos fuera de su lista blanca. Propuesta: añadir esos tipos a `TIPOS` en `rutas/metricas.js` (agregados por día, como los actuales) — cambio de contrato, pendiente de aprobación. La compra confirmada «de verdad» ya está en `LiveTx`; un informe agregado por día desde ahí es más fiable que cualquier evento del navegador. Experimentos A/B sugeridos (solo copia u orden): texto del banner, orden de tarjetas en Inicio para gratuitos.

## 3. Pruebas

| Prueba | Antes (main) | Después |
|---|---|---|
| `npm test` (todas sus pruebas + comprobación de bundles) | OK | OK (+ `economiaCentro.test.js`, 22 pruebas) |
| `lurveta-consistency`, `lurveta-nav`, `perfil-regresiones`, `seo-regresiones` | OK | OK |
| `lurveta-one.test.js` | falla (index.html) | falla igual (preexistente) |
| Navegador local (`scripts/academy-local.js`, MongoDB en memoria, sin dinero real) | — | Compra de Premium con UpCoins (triple clic → 1 cobro); banner: primera impresión, recarga, 8 días con reloj manipulado, cierre, Premium excluido |

No ejecutado: pagos con Mercado Pago/PayPal (sin credenciales de prueba locales; la tienda mostró el estado «no disponible» correctamente), usuario vencido real (no hay cuenta de prueba vencida; probado con la lógica pura), lectores de pantalla reales, auditoría de rendimiento con Lighthouse, `test/real/*` (requieren catálogo real).

## 4. Vista previa local
```
npm install
node scripts/academy-local.js        # http://localhost:10090, cuentas con contraseña Academy2026!
# Entrar como estudiante (gratis), mensual/anual (Premium con Academy), semanal (sin Academy), sinsaldo
# Abrir http://localhost:10090/public/biblioteca.html → Perfil → Economía   (o /?plan=1)
```

## 5. Riesgos y reversión
- Riesgo principal: CSS heredado de `upgames-estilo.css` para `.eco-*`; la hoja nueva va después y está acotada a `#economia-view.lve`.
- Las rutas antiguas de sección dependen de los alias de `ecoSec()`.
- Reversión: `git revert` del commit de la rama (no hay migraciones ni datos nuevos). Borrar `lv_promo:v1:*` del almacenamiento local no es necesario.
