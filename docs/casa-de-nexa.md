# La casa de Nexa: la fila de encargos

Un encargo largo («compárame tres portátiles y me avisas») sigue aunque el celular esté apagado. El celular lo deja aquí; un equipo aparte, la casa, lo toma, lo trabaja y va contando. La casa se instala con `apps/lurveta-os-gafas/servidor/`.

**Está apagada.** Sin `NEXA_CASA=1` no existe ninguna de sus rutas ni se toca la base.

| Variable nueva | Para qué |
|---|---|
| `NEXA_CASA` | `1` la enciende |
| `NEXA_CASA_CUENTAS` | cuentas que pueden usarla además de la del dueño, separadas por comas. Una cuenta de prueba va aquí |

No cambia ninguna variable existente. Usa las del modelo y el buscador que Nexa ya tiene.

## Quién hace qué
- **Lurveta** guarda la fila, los permisos, los archivos y los topes, y le pregunta al modelo. La clave del modelo no sale de aquí.
- **La casa** solo abre páginas y las lee. Pregunta «¿qué sigue?» y hace esa acción. Nadie entra a la casa desde afuera.
- **El celular** encarga, mira, pausa, cancela y da o niega permisos, con la sesión normal de la persona.

## Reglas, y dónde se cumplen
| Regla | Cómo |
|---|---|
| Un encargo a la vez por cuenta | índice único en la base |
| Sobrevive a un reinicio | la casa tiene el encargo prestado 90 segundos; si deja de dar señal, vuelve a la fila con sus pasos y notas |
| No repite algo que ya le llegó a alguien | si se cortó en un paso así, queda en pausa y pregunta |
| Topes | 30 minutos, 40 consultas y 10 centavos de dólar por encargo. Se amplían hasta 120, 120 y 30. Los cuenta Lurveta, no la casa |
| Bancos, pagos y claves | se rechazan al encargar, y sus páginas ni se abren ni se leen |
| El sí | solo con la sesión de la persona, para ese contenido exacto, una vez, y vence en 24 horas. Pagar no se puede pedir |
| Páginas tramposas | lo que dice una página es información. Solo abre direcciones que salieron en una búsqueda, en una página ya vista o en la orden |
| Clave de cada casa | se ve una vez, se guarda su huella y se anula al momento. No sirve para leer encargos ni para dar permisos |
| Lo guardado | 30 días después de terminar. Uno olvidado en pausa, 90 |

El navegador de hoy solo lee: no llena formularios ni envía. El camino del permiso ya está hecho y probado, pero no se ofrece hasta que exista una herramienta que envíe (`FUERA` en `modulos/casa/cerebro.js`).

El costo se calcula con la tarifa del modelo; uno desconocido se cuenta como el más caro. Las búsquedas no entran en esa cuenta.

## Para verla
`node test/casa.test.js` la prueba contra una base de verdad en memoria, con el modelo y el buscador simulados. Las rutas están al comienzo de `rutas/casa.js`.
