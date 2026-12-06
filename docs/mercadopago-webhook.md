# Firma de notificaciones de Mercado Pago

1. En **Tus integraciones**, abre la aplicación que emite los pagos y configura su evento **Pagos** en **Webhooks**. Usa la URL pública del backend con la ruta `/pagos/mercadopago/webhook`.
2. Guarda la **clave secreta de Webhooks** de esa aplicación como `MERCADOPAGO_WEBHOOK_SECRET` en el entorno correspondiente de Railway. Usa la clave de ese ambiente y conserva las credenciales que ya usa el backend para consultar los pagos.
3. Prueba primero en el entorno de pruebas. Comprueba que la notificación firmada llegue, que el producto se entregue una sola vez al repetirla y que un aviso con firma inválida obtenga HTTP 401. Repite la comprobación de recepción tras activar la variable en producción.

Cuando la variable está configurada, el servidor exige la firma antes de consultar el pago y usa el ID firmado de la URL. Durante la transición, un entorno sin la variable sigue consultando cada pago a Mercado Pago con sus credenciales y aplica límites al endpoint. Con `NODE_ENV=production` y sin la variable, el arranque registra un **error** y cada hora en que lleguen avisos sin firma se registra otro: la configuración insegura no pasa en silencio. No se corta la recepción para no dejar sin entregar los pagos pendientes; la defensa mientras tanto es que cada aviso se verifica consultando el pago a Mercado Pago con el token propio, que el monto y la moneda deben coincidir con los fijados al cobrar y que la entrega es idempotente (referencia única `mp:<id>`, un reintento o un aviso repetido no entrega dos veces y un reembolso lo revierte).

## Activación gradual (Shield H10)

Manifiesto verificado (formato publicado por Mercado Pago): `id:<data.id de la URL>;request-id:<x-request-id>;ts:<ts>;`,
HMAC-SHA256 con la clave secreta, comparación en tiempo constante. Variables (todas opcionales, ninguna activada):

| Variable | Efecto |
|---|---|
| `MERCADOPAGO_WEBHOOK_SECRET` | Activa la comprobación. Sin ella: modo `sin` (como hasta ahora) |
| `MERCADOPAGO_WEBHOOK_MODO=observar` | Con secreto: comprueba y registra el motivo (`firma`, `formato`, `caducada`), **no rechaza**. Para verificar en producción que todos los avisos llegan bien firmados antes de exigirlo |
| `MERCADOPAGO_WEBHOOK_TOLERANCIA_S` | Ventana anti-repetición sobre `ts` (segundos o milisegundos). `0`/ausente = no se comprueba. Activarla solo tras observar el desfase real de los reintentos de Mercado Pago (se registra en modo observar) |

Orden: 1) secreto + `observar` en pruebas → 2) en producción con `observar` una semana sin avisos de firma no válida →
3) quitar `observar` (exige la firma) → 4) opcional: ventana (p. ej. 900 s) si los reintentos llegan con `ts` reciente.
Reversión: quitar la variable que se añadió. Una repetición de un aviso válido no tiene efecto económico: el estado
se consulta siempre a Mercado Pago y la entrega y la reversión son idempotentes; los avisos desordenados convergen al
estado actual del pago (`test/concurrenciaEconomia.test.js`: válido, inválido, ID distinto, repetido ×3, caducado,
del futuro, observar, desordenado y fallo de base). No probado con avisos reales de Mercado Pago.

[Validación de Webhooks en Mercado Pago Developers](https://www.mercadopago.com.br/developers/en/docs/checkout-api-orders/optional-notifications)
