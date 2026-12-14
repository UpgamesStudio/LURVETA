# H23 — Solo lo ganado por publicidad es retirable

Estado (segunda ronda, 2026-12-14): **programado**. Sin variable rige desde el 2027-01-15; `UC_RETIRO_SOLO_PUBLICIDAD` =
`1` ya · `0` apagada · fecha ISO. Los términos ya anuncian el cambio (`#solo-publicidad`); el aviso a creadores está en
borrador en `fase-d-ronda2.md`. No está activo hoy. Las secciones de abajo describen el diseño y el estado anterior.

## Problema (confirmado por código)
Un creador recibe su parte de regalos, Super Chat, apoyos, accesos y el pase Premium en `saldo` (retirable) tras 7
días de retención, aunque el pagador haya usado UpCoins **comprados** o el fondo de una **suscripción**. Así, dinero
de tarjetas (comprado, no retirable para quien lo compró) se convierte en dinero retirable para otra cuenta: riesgo
de lavado con tarjetas robadas y de contracargos, y contrario a la regla «solo lo ganado por publicidad es retirable».

Puntos de abono revisados (HEAD `218275b`+):

| Fuente | Archivo | Clase con la bandera |
|---|---|---|
| Publicidad en la página puente | `rutas/economia.js` (`sumarAutor`) | Retirable (sin cambios) |
| Publicidad en blogs (CPM) | `rutas/blogs.js` | Retirable (sin cambios) |
| Descargas atribuidas a blogs | `modulos/blogs/atribucion.js` | Retirable (sin cambios; ingreso publicitario de la plataforma) |
| Regalos y Super Chat en lives | `rutas/live.js` | Según el pago |
| Apoyos a publicaciones y blogs | `rutas/extrasUC.js` | Según el pago |
| Acceso directo ya cobrado (tarjeta o saldo) | `rutas/accesoDirecto.js` (`entregarPagado`) | Tarjeta: no retirable · saldo ganado: retirable |
| Pase Premium (fondo de la suscripción) | `rutas/accesoDirecto.js` | No retirable |
| Devoluciones al propio pagador, reversión de retiros, ajuste admin | `modulos/upcoins.js`, `modulos/academy/compras.js`, `modulos/retiros.js`, `rutas/admin.js` | Sin cambios (devuelven la clase original o son manuales y auditadas) |
| Referidos, misiones, premios ApexGP, cortesías | varios | Ya eran no retirables (`monedas`) |

## Regla implementada (`modulos/upcoins.js`)
- `cobrar()` ya devuelve el reparto exacto de cada pago: `{ deCompradas, deGanadas }`.
- `claseCreador(creadorUsd, cobro)`: con la bandera, la parte retirable es `creadorUsd × deGanadas / total`; el resto
  se abona como UpCoins **no retirables** (`monedas`). Sin cobro con UpCoins (tarjeta, pase) → nada retirable.
  El creador recibe exactamente el mismo valor total; no se crea ni se destruye valor (prueba con 500 mezclas).
- Lo retirable sigue la retención de 7 días; lo no retirable se puede usar al momento dentro de Lurveta.
- Trazabilidad en cada registro (`LiveTx`): `pagoUc {compradas, ganadas}` (siempre, también con la bandera apagada),
  `retirableUsd` y `creadorUc` (solo cuando difieren). Registros anteriores: se tratan como antes (`creadorUsd`).
- `modulos/creadorLedger.js` conserva una operación durable por creador y un acuse en la transacción. La liberación y la reversión recuperan interrupciones sin repetir abonos. En una reversión de retención se descuenta hasta lo disponible y se registra un déficit. Para un ingreso ya liberado se abre `creadorIncidencia` con los importes exactos; no se debitan saldos consolidados ni retiros ya procesados sin revisión financiera. La resolución de esa incidencia requiere una política aprobada.
- Idempotencia: la misma `ref` única de siempre; reintentos y peticiones simultáneas → un cobro y un abono (probado).
- El servidor decide. La interfaz (`public/js/09-economia.js`) y NEXUS (`modulos/nexus/herramientas.js`) solo
  adaptan sus textos cuando el servidor informa `soloPublicidad: true`.

Fuera de alcance de este cambio: el `saldo` del pagador anterior a H23 puede contener ingresos de regalos ya
consolidados; si lo gasta en regalos, esa parte llega como retirable (conserva la clase que ya tenía; no se crea valor).

## Conflicto con los términos vigentes
`public/terminos_condiciones.html` (líneas 450-451) dice que los ingresos de **regalos, apoyos y Premium** pasan a ser
retirables tras 7 días, y la biblioteca lo repite. Encender la bandera sin cambiar los términos incumpliría lo
prometido a los creadores. Segunda ronda: los términos se actualizaron con fecha de vigencia y sin retroactividad.

## Transición segura propuesta (sin efectos retroactivos)
1. Propietario y asesoría legal aprueban la regla y la redacción de los términos (fecha de vigencia futura y aviso
   previo a los creadores, por ejemplo 30 días, según la ley aplicable).
2. Publicar los términos nuevos y avisar (campana y correo).
3. En la fecha de vigencia: `UC_RETIRO_SOLO_PUBLICIDAD=1`. Solo afecta a pagos posteriores; lo ya abonado o
   retenido sigue su curso anterior.
4. Vigilar con `scripts/diagnostico-h23.js` (solo lectura) y los registros `pagoUc`.
5. Reversión: quitar la bandera. Lo ya abonado como no retirable queda como no retirable (no se convierte en
   retirable de forma automática); si hubiera que deshacerlo, es una decisión financiera aparte.

## Datos históricos (solo diagnóstico)
`scripts/diagnostico-h23.js` (dry-run, solo lectura, cifras agregadas sin datos personales) informa cuánto se abonó
por cada fuente, cuánto tiene procedencia conocida y una **cota superior** de saldo de origen no publicitario. No hay
modo de aplicación: el saldo es un solo número y no registra de qué fuente viene cada parte, así que cualquier
reclasificación necesita un criterio aprobado (p. ej. FIFO), aviso a los creadores y revisión legal y financiera.
No se ejecutó contra producción.

## Pruebas
`test/h23Economia.test.js` (servidor real, datos sintéticos): unidad y conservación; bandera encendida (comprado,
ganado, mixto, pase), reintento y 6 peticiones simultáneas, liberación, reversión sin bajar de 0, registros
anteriores, bandera apagada y diagnóstico sin escrituras. Comprobado por mutación (regla desactivada; liberar el
total). Suites existentes de economía en verde: `concurrenciaEconomia`, `live`, `paypal`, `tienda`, `reparto`,
`vigenciasPremium`, `adminEconomia`, `nexus`.

No probado: regalos dentro de una sala de live real con Socket.IO (mismo código que los apoyos), webhooks reales de
PayPal o Mercado Pago (las expresiones de reversión se prueban directamente sobre MongoDB) y pagos reales.

## Regresiones adicionales PR #72

`test/creadorLedger.test.js` comprueba un corte entre el abono y su acuse, reintentos simultáneos, liberación, reversiones, incidencias y registros antiguos. Se conserva la bandera H23 apagada y no se reclasifican saldos históricos. Sigue pendiente decidir cómo recuperar déficits/ingresos ya liberados y cómo vincular un contracargo de compra de UpCoins a sus consumos concretos; no ampliar la reversión automática a regalos históricos no identificados. También queda fuera del alcance del nuevo ledger el corte anterior a crear la transacción del pagador. No se declara validación hasta consultar CI y staging.
