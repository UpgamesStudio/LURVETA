# Shield Fase D — segunda ronda (PR #79): evidencias, límites, configuración externa y vuelta atrás

Responde al comentario del PR #79 (H23, publicidad, puente, atomicidad, H01/H02, D-12 y prueba D-07). Distingue lo
**corregido en código**, lo que es **configuración externa** y lo **realmente verificado**. Nada de esto se ha
verificado en producción ni en staging: todas las pruebas corrieron en local y en el CI con cuentas sintéticas,
MongoDB en memoria y la red de anuncios bloqueada. CI verde no equivale a producción verificada.

## Matriz de evidencias

| # | Requisito | Qué cambió (código) | Evidencia ejecutada | Estado |
|---|---|---|---|---|
| 1 | H23: solo la publicidad es retirable | `modulos/upcoins.js` (`h23Desde`, `soloPublicidad`): rige **desde el 2027-01-15** sin variable; `UC_RETIRO_SOLO_PUBLICIDAD` = `1` ya · `0` apagada · fecha ISO. Términos (`public/terminos_condiciones.html#solo-publicidad`) con aviso de cambio; la biblioteca cambia sus textos cuando el servidor informa la regla activa | `test/h23Economia.test.js` (encendida y apagada, servidor real, 500 mezclas, concurrencia) · toda la batería con la regla forzada a `1`: 62/63, el único fallo era el caso «apagada» de la propia prueba (corregido a `'0'`) | **Programado, no activo hoy.** Activo desde la fecha si se fusiona y no se pone `0`. Sin reclasificar saldo histórico. Falta: aprobación de la redacción y envío del aviso (abajo) |
| 2 | Publicidad: confirmación y conciliación | `modulos/publicidad.js`: lo ganado por publicidad (puente, anuncios de blog, atribución de blog) se apunta como **pendiente no retirable** por creador y día; `POST /admin/finanzas/publicidad/conciliar` libera en proporción a las impresiones del informe del proveedor, una sola vez, reanudable; panel admin → Economía; línea «Publicidad por confirmar» en la biblioteca | `test/publicidad.test.js` (40 abonos simultáneos, día en curso rechazado, caída a medias + 3 reintentos, vuelta atrás) · `test/concurrenciaEconomia.test.js` · `test/real/economia.js` 45/0 | **Activo por defecto** (`PUBLICIDAD_PENDIENTE=0` lo apaga). La conciliación es **manual**: ver «Límites» |
| 3 | Puente: anuncios mostrados = publicidad apuntada | `public/puente.html`: anuncios directos sin sesión **y con sesión en cookie**; marcos aislados solo con token Bearer guardado. `rutas/economia.js`: no se apunta publicidad si quien valida es Premium o trae Bearer guardado | `test/real/puente.js` 16/0 (anónimo, cookie, Premium, bloqueador, API caída, Bearer; toda petición externa abortada: cero impresiones reales) | Corregido en código. Dominio y registro en el proveedor: no verificables desde aquí (abajo) |
| 4 | Atomicidad financiera | Diario de cobros `ucAbiertos` (`UC.cobrar({diario})`, `cobroRepetido`, `cerrarCobro`, `deshacerCobro`, `recuperarCobros` cada 60 s) en regalos, Super Chat, extras y tienda; reversión de compras recuperable (`UC.revertirCompra`, `reversionPendiente`); compra a medias: registro anulado y cobro devuelto (`resolverCobro`) | `test/diarioCobros.test.js` (5 bloques: concurrencia ×12, caída antes/después del registro, reembolso interrumpido + 3 reintentos) · `live`, `tienda`, `paypal`, `creadorLedger`, `reparto`, `vigenciasPremium` | Activo. Sin transacciones Mongo (no exige replica set). Sin migración histórica |
| 5 | H01/H02: sesión web HttpOnly | `modulos/cookiesSesion.js`: cookie por defecto (`SHIELD_SESION_WEB=bearer` vuelve atrás); `index.html` carga `ug-session.js`; Racing web (`games/monoplaza/js/red.js`, 1 línea) ignora el marcador y usa su propio inicio de sesión | `test/real/sesion-web.js` 19/0 (sin JWT en almacenamiento, CSRF por origen, revocación, vuelta atrás) y el resto de suites de navegador con la cookie por defecto (ver informe del PR) | Activo por defecto **en código**. Producción: sin evidencia hasta comprobar los pasos de abajo |
| 6 | D-12: frases históricas | `scripts/shield/auditoria-verificar.js --frases`: dry-run con metadatos (id, fecha, admin; nunca el detalle), `--apply` limpia solo el `detalle` de registros sin sello y verifica metadatos | `test/shieldFaseD.test.js` (bloque D-12 nuevo) · restauración en base aislada (bloque «respaldo») | **Bloqueado en producción**: no hay acceso a la base ni a las frases. Remediación **no completa** hasta que el propietario ejecute los pasos de abajo |
| 7 | D-07 Mercado Pago | — (la corrección ya estaba) | `test/concurrenciaEconomia.test.js` «Shield D-07 · Mercado Pago: una clave de idempotencia reutilizada…» (pago aprobado, otra referencia/importe → 409, 3 repeticiones → una entrega, webhook ×2) | Probado con transporte simulado; sin cobros reales |

## Límites reales

- **Proveedor de anuncios (Adsterra).** En el repositorio solo hay códigos de editor (JavaScript en el navegador). No
  hay postback firmado por impresión ni credencial de API configurada, y su documentación no fue accesible desde el
  entorno de trabajo, así que **no se implementó ningún cliente de su API** ni se inventó un callback. La única
  evidencia verificable hoy es el informe diario del panel del proveedor, que un administrador registra a mano.
  Consecuencias: (a) mientras nadie concilie un día, lo ganado ese día **no se puede retirar**; (b) la proporción usa
  impresiones totales del día contra visualizaciones apuntadas, una cota gruesa: conviene usar las impresiones de las
  zonas del puente y del blog, no las de todo el sitio; (c) el día es UTC: confirmar la zona horaria del informe.
  **Decisión requerida:** quién concilia y con qué frecuencia; si el proveedor ofrece API de estadísticas, entregar la
  clave por el canal seguro (variable de entorno) para automatizarlo en otra fase.
- **Bearer guardado y Premium.** Con un token Bearer en `localStorage` (navegador que rechaza la cookie) los anuncios
  van aislados y esa vista no se apunta al creador: es una pérdida de monetización acotada a esos navegadores.
- **Racing web.** Ya no hereda la sesión de la web: el usuario inicia sesión dentro de Racing. No se rediseñó.
- **H02.** La cookie sigue saliendo `SameSite=None; Partitioned` en HTTPS; el CSRF se cubre con origen permitido +
  cabecera propia + id de sesión. Cambiar a `Lax` exige probarlo con el dominio real: no se hizo.
- **Compras a medias** (`acreditada: false`): el registro se anula y el cobro se devuelve (al fallar o, tras una
  caída, en la recuperación de cada minuto). Si la entrega se aplicó pero no llegó a marcarse, el usuario conserva el
  producto y recupera el cobro: mismo riesgo que antes de este cambio, y muy raro.
- **Bearer guardado (apps y navegadores sin cookie):** sus vistas del puente dejan de acreditar publicidad al
  creador porque los anuncios van aislados; es de esperar una bajada visible de ingresos apuntados por esas vistas.
- **Marca de entrega única de la conciliación**: vive en las últimas 50 marcas de la cuenta (comentario `shortcut:`
  en `modulos/publicidad.js`).

## Configuración externa y verificaciones pendientes (propietario)

1. **Cookie en producción (H01).** Tras desplegar: en Chrome, Firefox y Safari/iOS abrir lurveta.com, iniciar sesión y
   comprobar que `localStorage.token` empieza por `cookie:` y que `GET https://api.lurveta.com/auth/cookie-probe`
   responde `disponible: true`. `CORS_ORIGINS` debe incluir `https://lurveta.com`. Si falla: `SHIELD_SESION_WEB=bearer`.
2. **Proveedor de anuncios.** Confirmar en su panel que `lurveta.com` está registrado y aprobado para las zonas del
   puente, y que las zonas reciben impresiones con sesión iniciada (antes iban aisladas).
3. **D-12.** Con acceso a producción: `… auditoria-verificar.js --frases` (dry-run; revisar la lista de metadatos),
   luego `--frases --apply`; **rotar la frase de respaldo** por el canal seguro del propietario (las frases que
   estuvieron en claro deben considerarse expuestas) y generar un respaldo nuevo; validar la restauración en una base
   aislada (`scripts/shield/respaldo-verificar.js`). Conservar los respaldos antiguos con su frase antigua hasta
   comprobar el nuevo. No se publican frases en registros, commits ni comentarios.
4. **H23.** Aprobar la redacción de los términos y enviar el aviso (borrador abajo) al menos 30 días antes del
   2027-01-15; si no se aprueba a tiempo: `UC_RETIRO_SOLO_PUBLICIDAD=0` o una fecha ISO posterior.

## Borrador de aviso a creadores (H23, para aprobación)

> **Cambio en los retiros desde el 15 de enero de 2027.** Desde esa fecha solo serán retirables los UpCoins que
> ganes por publicidad. Lo que recibas de otros usuarios (regalos, Super Chat, apoyos, accesos y aperturas Premium)
> conservará la clase con la que se pagó: lo pagado con UpCoins ganados por publicidad seguirá siendo retirable tras
> 7 días; lo pagado con UpCoins comprados, de regalo, de Premium o con tarjeta te llegará como UpCoins para usar en
> Lurveta. Recibes el mismo valor. No es retroactivo: tu saldo actual y lo que esté en retención antes de esa fecha no
> cambian. Además, lo que ganes por publicidad aparecerá como «por confirmar» hasta que lo conciliemos con la red de
> anuncios. Términos: lurveta.com/public/terminos_condiciones.html#solo-publicidad

## Vuelta atrás (sin despliegue, por variable)

| Cambio | Variable | Efecto |
|---|---|---|
| Sesión en cookie | `SHIELD_SESION_WEB=bearer` | Inicios de sesión nuevos vuelven a Bearer; las cookies abiertas siguen hasta caducar |
| Publicidad pendiente | `PUBLICIDAD_PENDIENTE=0` | Abono directo a saldo otra vez; lo ya pendiente sigue pendiente hasta conciliarlo |
| H23 | `UC_RETIRO_SOLO_PUBLICIDAD=0` (o fecha ISO) | Regla apagada o aplazada; lo ya abonado como no retirable no se convierte |

Diario de cobros, reversión recuperable, regla de no-crédito del puente y el guion D-12 no tienen bandera: se
revierten con `git revert` del commit. Las colecciones nuevas (`publicidad_pendiente`, `publicidad_informes`) y el
campo `ucAbiertos` son aditivos: una versión anterior los ignora. Antes de revertir el commit con importes
pendientes, conciliarlos (o quedarían sin abonar hasta volver a desplegar).
