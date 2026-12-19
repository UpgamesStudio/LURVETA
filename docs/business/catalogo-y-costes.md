# Catálogo y costes — Lurveta Business

> **Borrador. Nada de este documento está aprobado ni activo.** No hay cobros, planes ni límites Business en
> el código. Los precios de Premium y Academy están en el catálogo vigente (abajo); esta propuesta no los cambia.

## Catálogo vigente (fuente: `rutas/tienda.js`, Términos v8.5)
| Producto | Precio | Academy |
|---|---|---|
| Premium 7 días | US$1,99 · 100 UC · regalo 25 UC | No incluida |
| Premium 30 días | US$9,99 · 500 UC · regalo 100 UC | Incluida mientras está vigente |
| Premium 1 año | US$59,99 · 3.000 UC · regalo 1.250 UC | Incluida mientras está vigente |
| Curso de Academy | 650 UC | Acceso permanente a ese curso |
| Paquetes UpCoins, Impulso, IA | Sin cambios | — |

Compras anteriores: conservan su precio (`LiveTx.usd`) y sus beneficios (`planAcademy`); el catálogo anterior (US$4,99 / US$39,99) no daba Academy y no se añade retroactivamente.

Reglas que Business **no** toca: valor de la UpCoin (`L.MONEDA_USD`), reparto (`REPARTO`: 90 % creador / 10 % Lurveta
desde los Términos v8.7), UpCoins compradas y de regalo no retirables, beneficios ya comprados.

## F3 · Comisión de la pasarela y planes de almacenamiento (propuesta, pendiente del propietario)
Desde la v8.7, al precio en dinero de los paquetes de UpCoins y de los planes Business se suma la comisión de la pasarela
(`modulos/recargo.js`): la paga el cliente, no el creador. Tarifas por defecto, **públicas y sin confirmar con la cuenta del dueño**:
PayPal Colombia 5,40 % + US$0,30; Mercado Pago Colombia 3,29 % + COP 800 (≈ US$0,20) + 19 % de IVA sobre la comisión.
Se ajustan con `RECARGO_PAYPAL_PCT`, `RECARGO_PAYPAL_FIJO_USD`, `RECARGO_MP_PCT`, `RECARGO_MP_FIJO_USD`, `RECARGO_MP_IVA_PCT`;
`RECARGO_PASARELA=0` lo apaga. No incluye retenciones locales (retefuente, ICA).

Almacenamiento: base 2 GB por espacio, 10 GB con Premium del propietario (`STORAGE_PREMIUM_GB`). Planes de pago **aprobados por el
propietario (dic-2026)**, sembrados por `asegurarCatalogo()` (`modulos/businessPlanes.js`, una sola vez; después manda el panel admin).
Quedan en borrador mientras `BUSINESS_BILLING_ENABLED=1` y `BUSINESS_RETENCION_FACTURACION_DIAS` no estén puestos; al ponerlos se activan:

| Plan | Espacio | Precio neto | Total con Mercado Pago | Coste R2 al límite* |
|---|---|---|---|---|
| Profesional (`profesional`) | 50 GB | US$14,99/mes | US$15,85 | ≈ US$0,75/mes |
| Business (`business`) | 200 GB | US$39,99/mes | US$41,87 | ≈ US$3,00/mes |

\*Precio público de Cloudflare R2 (US$0,015 por GB-mes, sin salida); faltan operaciones y el escaneo antimalware. Business se paga solo con
Mercado Pago. Lurveta conserva el neto completo: la pasarela ya la pagó el cliente.
Productos digitales de creadores (cuando existan): misma regla, 10 % Lurveta / 90 % creador y comisión de la pasarela sumada al comprador.

## Propuesta Business (pendiente de decisión del propietario)
| Plan | Precio propuesto | Qué incluiría | Estado |
|---|---|---|---|
| Free | US$0 | Espacio Business, perfil profesional, herramientas actuales de creador | Implementable sin cobro |
| Developer | US$4,99/mes | Proyectos Shield Cloud de prueba, límites bajos | Bloqueado: requiere Cloud |
| Professional | US$14,99/mes | Más proyectos/peticiones, analítica avanzada | Bloqueado: requiere Cloud y Fase 3 |
| Business | US$39,99/mes | Equipos, auditoría, soporte | Bloqueado: requiere equipos, Cloud y legal |

### Academy en Business (implementado, sin cobro)
- Función de plan `academy` («Lurveta Academy para los miembros»), editable en el panel admin como las demás.
- Efectiva solo en una suscripción **asignada por Lurveta** (`origen: admin`) o **cobrada por el proveedor de pagos** sobre un plan con precio
  (`origen: proveedor`); el plan base, los planes gratuitos y las suscripciones del propietario (`origen: propietario`, nunca pagadas aunque el
  plan reciba precio después) no dan cursos.
- La autoriza el servidor en cada petición de Academy: espacio `activo`, suscripción vigente (`fin`), propietario o miembro
  activo con el permiso `academy.usar` (todos los roles). Al revocar, vencer o suspender el espacio se pierde el acceso; el progreso se conserva.
- Hoy solo se puede dar por asignación de Lurveta (pilotos o acuerdos), porque los cobros Business siguen desconectados.

Decisiones abiertas para el propietario: ¿qué planes Business de pago incluyen Academy y si es para todos los miembros o por
asientos (hoy: todos los miembros activos, limitados por `limites.miembros`)? ¿Business Free sustituye o convive con Premium para creadores?
¿Los planes Business se pagan en dinero, en UpCoins o en ambos? (si se paga en UC, aplica la regla de no
retirables). ¿Se cobra por workspace o por persona? Mientras no se decida, la Fase 3 usará catálogo en
configuración **desactivada**.

## Modelo de costes (hipótesis, sin datos de facturación reales)
No tengo acceso a las facturas de Railway, MongoDB Atlas ni Cloudinary, así que no doy cifras. Variables que
el propietario debe rellenar antes de fijar precios:

| Variable | Fuente para medirla |
|---|---|
| Coste fijo mensual del servicio Cloud aislado (proceso + BD + KMS) | Presupuesto de Railway/Atlas/KMS elegido |
| Coste por 1 M de operaciones cifrar/descifrar (CPU + KMS) | Banco de pruebas con `scripts/shield/` en staging |
| Almacenamiento por proyecto | Tamaño medio de sobre `sh1` × registros |
| Comisión del medio de pago | Contratos PayPal / Mercado Pago vigentes |
| Soporte y auditoría externa | Cotizaciones |

Regla de decisión propuesta: un plan solo se activa si `precio − comisión ≥ 1,5 × coste variable al límite del
plan` y el coste fijo queda cubierto con un número de clientes que el propietario considere alcanzable.
