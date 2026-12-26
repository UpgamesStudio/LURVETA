# La casa de Nexa: la fila de encargos

Un encargo largo («compárame tres portátiles y me avisas») sigue aunque el celular esté apagado. El celular lo deja aquí; un equipo aparte, la casa, lo toma, lo trabaja y va contando. La casa se instala con `apps/lurveta-os-gafas/servidor/`.

**Está apagada.** Sin `NEXA_CASA=1` no existe ninguna de sus rutas ni se toca la base.

| Variable nueva | Para qué |
|---|---|
| `NEXA_CASA` | `1` la enciende, para la versión de prueba del dueño |
| `NEXA_CASA_PLANES` | `1` la abre a Avanzado y la muestra en los planes. Sola no hace nada. Mientras falte, a los demás `/casa` les responde que no existe |
| `NEXA_CASA_TOPE_DIA` | gasto máximo de modelo en un día entre todas las personas, en centavos de dólar. Vacía: 200 (US$2). Al llegar, todo espera a mañana |
| `NEXA_CASA_CUENTAS` | cuentas que pueden usarla además de la del dueño, separadas por comas. Una cuenta de prueba va aquí |

No cambia ninguna variable existente. Usa las del modelo y el buscador que Nexa ya tiene.

## Quién hace qué
- **Lurveta** guarda la fila, los permisos, los archivos y los topes, y le pregunta al modelo. La clave del modelo no sale de aquí.
- **La casa** solo abre páginas y las lee. Pregunta «¿qué sigue?» y hace esa acción. Nadie entra a la casa desde afuera.
- **El celular** encarga, mira, pausa, cancela y da o niega permisos, con la sesión normal de la persona.

## Para muchas personas: la casa común
Una casa común trabaja para todas las cuentas con derecho. La crea solo el dueño, en el panel: Empresa → Operación → Computador de los encargos. Hace un encargo a la vez, y crear otra anula la anterior. Para varias a la vez, `POST /casa/comunes { nombre, ip, carriles }`. La clave se ve una vez.

- **Quién puede** lo decide quien enciende las rutas: `registrar(app, { …, puede })`. `puede(usuario)` devuelve `null` o los límites de su plan: `{ mes, espera, minutos, consultas, centavos }`. Se mira al encargar y otra vez al empezar a trabajar. Si falla, es no.
- **Turnos:** pasa primero la cuenta que hace más tiempo no pasa. Quien deja tres encargos no se adelanta a quien dejó uno.
- **Si la clave se filtra:** solo recibe el encargo que sigue, sin decir de quién es. No lista personas ni encargos. Con `ip` no sirve desde otra máquina, `carriles` limita cuántos toma a la vez, y se anula con `DELETE /casa/comunes/:id`.
- **Interruptor general:** `PUT /casa/comunes/interruptor`. Detiene a todas al momento.
- Con el plan vencido, la persona sigue viendo y borrando lo suyo.
- Cancelar un encargo que no empezó no le gasta el mes. Borrarlo después sí. Al cerrar la cuenta se llama a `olvidar(usuario)`.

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
| La IA sin cupo | si se acaba el del día, el encargo vuelve a la fila donde iba, lo dice y sigue solo. Nadie insiste mientras tanto, ni se gastan minutos ni intentos |
| Lo que cabe | cada pedido se ajusta al cupo por minuto de la cuenta (8.000 tokens en el plan gratis): se recorta la página, nunca la orden ni las notas |
| Lo guardado | 30 días después de terminar. Uno olvidado en pausa, 90 |

El navegador de hoy solo lee: no llena formularios ni envía. El camino del permiso ya está hecho y probado, pero no se ofrece hasta que exista una herramienta que envíe (`FUERA` en `modulos/casa/cerebro.js`).

El costo se calcula con la tarifa del modelo; uno desconocido se cuenta como el más caro. Las búsquedas no entran en esa cuenta.

## Para verla
`node test/casa.test.js` la prueba contra una base de verdad en memoria, con el modelo y el buscador simulados. Las rutas están al comienzo de `rutas/casa.js`.
