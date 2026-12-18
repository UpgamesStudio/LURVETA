# F3 · Control antifraude de UpCoins (sustituye a la regla H23)

Estado: **propuesta**, pendiente de aprobación del dueño. No hay nada de esto implementado todavía.

## El riesgo

Alguien compra UpCoins con una tarjeta (robada, o que después disputa), se los da a una cuenta cómplice
en regalos, apoyos o accesos, y esa cuenta los retira como dinero. Cuando llega el contracargo, el dinero ya salió.

Lo que hay hoy en el código:

| Pieza | Comportamiento actual |
|---|---|
| UC comprados (`monedas`) | No se retiran nunca. Bien. |
| Lo ganado como creador (`saldo`, USD) | Se retira. Llega como `saldoRetenido` y se libera a los **7 días** (`LIVE_RETENCION_DIAS`). |
| Procedencia | Cada registro (`LiveTx.pagoUc`) ya anota cuántos UC del pago eran comprados y cuántos ganados. |
| Contracargo de una compra | `revertirCompra(..., { cascada: true })` revierte **solo** los regalos que siguen retenidos. Si ya pasaron los 7 días, lo abonado al creador no se recupera. |
| Mercado Pago | `rutas/tienda.js` revierte **sin cascada** las compras `mp:`: un contracargo de Mercado Pago no toca lo que se abonó a los creadores. |
| H23 (`UC_RETIRO_SOLO_PUBLICIDAD`) | Apagada desde la v8.6. Convertía en no retirable todo lo pagado con UC comprados. Sin publicidad, eso dejaría a los creadores sin nada que retirar. |

Los contracargos con tarjeta pueden llegar hasta ~120 días después; en PayPal, hasta 180. Siete días no cubren esa ventana.

## Propuesta (de mayor a menor impacto)

1. **Maduración según el origen.** La parte de un abono pagada con UC *comprados* se queda retenida hasta
   que la compra del pagador sale de su ventana de disputa: `UC_MADURACION_DIAS`, propongo 120. Se cuenta
   desde la compra más reciente del pagador anterior al gasto, que es el caso más prudente. La parte pagada
   con UC *ganados* sigue con 7 días. El creador ve en la app «disponible el …». Se apoya en `pagoUc`, que
   ya existe.
2. **Contracargo en cascada completo**, también para Mercado Pago. Si se revierte una compra, se revierten
   los abonos que salieron de esos UC aunque ya estén liberados. Si el creador ya no tiene saldo, se le
   anota una deuda que se descuenta de lo próximo que gane, y no puede retirar mientras la tenga. Nunca se
   deja un saldo negativo visible ni se borran registros.
3. **Cuentas vinculadas.** Lo que una cuenta abona a otra vinculada con ella no cuenta como retirable: pasa a
   revisión humana. Serían vinculadas si comparten red/IP al iniciar sesión, la cuenta de cobro (PayPal), o si
   el titular o correo de la compra coincide con los del creador. *Falta comprobar qué señales se guardan
   hoy; si falta alguna, se añade sin guardar más datos personales de los necesarios.*
4. **Límites de velocidad.** Tope diario de UC comprados que un mismo pagador puede abonar a un mismo
   creador como retirable (propongo 2.500 UC/día, unos US$50). Lo que pase del tope, y lo que paguen
   cuentas con menos de 7 días, madura igual pero va a revisión.
5. **Revisión en el retiro.** Un retiro pasa a la cola del panel (no se paga solo) si más del 50 % viene de UC
   comprados por 1–2 pagadores o por cuentas de menos de 30 días. Nexa puede *resumir* el caso para el
   equipo, pero no decide.

## Lo que necesito del dueño

- Aprobar los números: 120 días de maduración, 2.500 UC/día, 50 % en revisión.
- Elegir qué pasa con lo vinculado: **revisión humana** (propuesto) o convertirlo en UC no retirables, como hacía H23.
- Aprobar el cambio de Términos que lo anuncie. Mientras no se publique, el código queda tras una
  bandera apagada (`UC_ANTIFRAUDE`), igual que se hizo con H23.

## Lo que ya quedó hecho en F3 (sin cambiar saldos)

- Premium ya no acumula fondo para creadores (`paseFondoUsd` queda solo como histórico, sin tocar).
- Se retiró la ruta heredada `POST /acceso-directo/:id/pase`. Los registros antiguos `metodo: 'pase'` se conservan.
- El panel deja de mostrar «Fondo Premium sin repartir» y la fila del reparto Premium.
