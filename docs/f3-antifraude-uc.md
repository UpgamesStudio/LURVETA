# F3 · Control antifraude de Lurs (sustituye a la regla H23)

Estado: **aprobada por el dueño, implementada en F3 (#92) y anunciada en los Términos v8.7.** Encendida en producción (`NODE_ENV=production`) salvo `UC_ANTIFRAUDE=0`; fuera de producción solo con `UC_ANTIFRAUDE=1`.

Valores aprobados: 120 días de maduración, 2.500 Lurs/día por pagador y creador, revisión de retiros con más del 50 % de Lurs comprados, y revisión humana para cuentas vinculadas.

## El riesgo

Alguien compra Lurs con una tarjeta (robada, o que después disputa), se los da a una cuenta cómplice
en regalos, apoyos o accesos, y esa cuenta los retira como dinero. Cuando llega el contracargo, el dinero ya salió.

Lo que hay hoy en el código:

| Pieza | Comportamiento actual |
|---|---|
| Lurs comprados (`monedas`) | No se retiran nunca. Bien. |
| Lo ganado como creador (`saldo`, USD) | Se retira. Llega como `saldoRetenido` y se libera a los **7 días** (`LIVE_RETENCION_DIAS`). |
| Procedencia | Cada registro (`LiveTx.pagoUc`) ya anota cuántos Lurs del pago eran comprados y cuántos ganados. |
| Contracargo de una compra | `revertirCompra(..., { cascada: true })` revierte **solo** los regalos que siguen retenidos. Si ya pasaron los 7 días, lo abonado al creador no se recupera. |
| Mercado Pago | `rutas/tienda.js` revierte **sin cascada** las compras `mp:`: un contracargo de Mercado Pago no toca lo que se abonó a los creadores. |
| H23 (`UC_RETIRO_SOLO_PUBLICIDAD`) | Apagada desde la v8.6. Convertía en no retirable todo lo pagado con Lurs comprados. Sin publicidad, eso dejaría a los creadores sin nada que retirar. |

Los contracargos con tarjeta pueden llegar hasta ~120 días después; en PayPal, hasta 180. Siete días no cubren esa ventana.

## Propuesta (de mayor a menor impacto)

1. **Maduración según el origen.** La parte de un abono pagada con Lurs *comprados* se queda retenida hasta
   que la compra del pagador sale de su ventana de disputa: `UC_MADURACION_DIAS`, propongo 120. Se cuenta
   desde la compra más reciente del pagador anterior al gasto, que es el caso más prudente. La parte pagada
   con Lurs *ganados* sigue con 7 días. El creador ve en la app «disponible el …». Se apoya en `pagoUc`, que
   ya existe.
2. **Contracargo en cascada completo**, también para Mercado Pago. Si se revierte una compra, se revierten
   los abonos que salieron de esos Lurs aunque ya estén liberados. Si el creador ya no tiene saldo, se le
   anota una deuda que se descuenta de lo próximo que gane, y no puede retirar mientras la tenga. Nunca se
   deja un saldo negativo visible ni se borran registros.
3. **Cuentas vinculadas.** Lo que una cuenta abona a otra vinculada con ella no cuenta como retirable: pasa a
   revisión humana. Serían vinculadas si comparten red/IP al iniciar sesión, la cuenta de cobro (PayPal), o si
   el titular o correo de la compra coincide con los del creador. *Falta comprobar qué señales se guardan
   hoy; si falta alguna, se añade sin guardar más datos personales de los necesarios.*
4. **Límites de velocidad.** Tope diario de Lurs comprados que un mismo pagador puede abonar a un mismo
   creador como retirable (propongo 2.500 Lurs/día, unos US$50). Lo que pase del tope, y lo que paguen
   cuentas con menos de 7 días, madura igual pero va a revisión.
5. **Revisión en el retiro.** Un retiro pasa a la cola del panel (no se paga solo) si más del 50 % viene de Lurs
   comprados por 1–2 pagadores o por cuentas de menos de 30 días. Nexa puede *resumir* el caso para el
   equipo, pero no decide.

## Implementación

- `modulos/antifraude.js`: reglas y valores, ajustables con `UC_MADURACION_DIAS`, `UC_TOPE_DIA`, `UC_CUENTA_NUEVA_DIAS`, `UC_RETIRO_PARTE_COMPRADOS` y `UC_RETIRO_CUENTA_NUEVA_DIAS`.
- Un solo punto para todos los abonos: un hook `pre('save')` de `LiveTx` en `rutas/live.js`. Cubre regalos, Super Chat, apoyos (publicación y blog) y accesos. Lo que va a revisión queda `retenida` con `liberarEn: null`, así que el proceso de liberación no lo toca.
- Panel → Economía → «Antifraude de Lurs» (`GET /admin/finanzas/antifraude`, `POST …/:id/aprobar`): aprobar no adelanta la fecha de maduración. *Aún no hay botón «rechazar»: un caso fraudulento se trata con la reversión de la compra o la lista negra, como hasta ahora.*
- Retiros: `/economia/solicitar-pago` bloquea si hay una incidencia de reversión abierta y marca `Pago.antifraude`. `/admin/finanzas/procesar-pago` exige `confirmarAntifraude: true`, y el panel lo pide con un aviso.
- Contracargos de Mercado Pago: con la bandera encendida, revierten en cascada como los de PayPal.
- Prueba: `test/antifraude.test.js`.

## Decisiones del dueño (aprobadas)

- Números: 120 días de maduración, 2.500 Lurs/día, 50 % para revisar un retiro. ✔
- Cuentas vinculadas: revisión humana. ✔
- Términos v8.7 publicados en `public/terminos_condiciones.html` (sección 07, «Revisión del equipo»). El código y el texto entran en vigor con el mismo despliegue.

## Lo que ya quedó hecho en F3 (sin cambiar saldos)

- Premium ya no acumula fondo para creadores (`paseFondoUsd` queda solo como histórico, sin tocar).
- Se retiró la ruta heredada `POST /acceso-directo/:id/pase`. Los registros antiguos `metodo: 'pase'` se conservan.
- El panel deja de mostrar «Fondo Premium sin repartir» y la fila del reparto Premium.
