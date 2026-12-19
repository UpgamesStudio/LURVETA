# Borrador · Términos v8.7: control antifraude de UpCoins

Estado: **aplicado en `public/terminos_condiciones.html` (v8.7) por decisión del dueño**, sin aviso de 30 días ni revisión legal (no hay usuarios todavía). Se conserva como registro del texto.
Cuando se apruebe, se pega en `public/terminos_condiciones.html`, se sube la versión (`T8.7`) y, el día en que entra en vigor, se enciende `UC_ANTIFRAUDE=1`.
Así el texto y el código entran en vigor el mismo día.

Lo que hace el código está descrito en `docs/f3-antifraude-uc.md`. Este texto dice solo eso: ni más ni menos.

## Decisiones del dueño antes de publicar

1. **Fecha de entrada en vigor.** Propuesta: 30 días después de publicar el aviso, igual que el plazo que los Términos ya dan para cambiar tasas (sección 07, al final).
2. **Qué ingresos alcanza.** Propuesta: solo los abonos que se generen **desde** la fecha de entrada en vigor. Así lo hace el código: el control actúa al crear el abono, y lo que ya está retenido sigue con sus 7 días.
3. **Nombre del plazo.** El texto usa «período de maduración».

---

## 1. Nota de novedades (va arriba, en lugar de la nota actual de la v8.6, que pasa al historial)

```html
<div class="lg-note g"><span class="ic">🆕</span><div><strong>Novedades de la v8.7 (en vigor desde el [FECHA]):</strong>
  para proteger a los creadores frente a pagos con tarjetas robadas o que luego se disputan, cambia <a href="#economia">cuándo se puede retirar</a>
  lo que recibes en regalos, apoyos y accesos <strong>pagados con UpCoins comprados</strong>. Esa parte madura hasta 120 días contados
  desde la compra del pagador. Lo que se paga con UpCoins ganados sigue con la retención de 7 días. Además, algunos abonos y retiros pasan
  por una <a href="#revision-antifraude">revisión del equipo</a> antes de liberarse o pagarse. Solo aplica a lo que recibas desde esa fecha:
  lo que ya tienes retenido o en tu saldo retirable no cambia.</div></div>
```

## 2. Sección 07 «Economía, reparto y retiros», apartado «Requisitos para retirar»

Se **sustituye** la línea:

> `<li>Los ingresos de regalos, apoyos y Premium quedan en retención 7 días antes de ser retirables.</li>`

por:

```html
<li>Lo que recibes en regalos, apoyos y accesos queda <strong>retenido</strong> antes de ser retirable:
  <ul>
    <li>La parte pagada con <strong>UpCoins ganados</strong> de quien te paga: 7 días.</li>
    <li>La parte pagada con <strong>UpCoins comprados</strong>: madura a los 120 días contados desde la última compra de UpCoins con dinero de esa persona
      (nunca antes de los 7 días). Es el plazo en que una tarjeta todavía puede disputar el pago. Si el pago se revierte antes, ese abono se anula
      (<a href="#live">sección 21</a>).</li>
  </ul>
  Mientras madura, lo ves en tu panel como «retenido», con la fecha en que se libera.</li>
```

Y se **añade**, después de «Las cuentas bajo auditoría por posible fraude…»:

```html
<li id="revision-antifraude"><strong>Revisión del equipo.</strong> Algunos abonos pagados con UpCoins comprados no se liberan solos: los revisa una persona del equipo
  y, si todo está en orden, se liberan en su fecha de maduración. Pasa cuando:
  <ul>
    <li>la cuenta que paga y la que recibe parecen vinculadas (por ejemplo, comparten red o correo);</li>
    <li>una misma persona te da más de 2.500 UpCoins comprados en un mismo día;</li>
    <li>la cuenta que paga tiene menos de 7 días.</li>
  </ul>
  Un abono en revisión <strong>no se pierde</strong>: queda retenido hasta que el equipo decide. Si se confirma un fraude, se anula y se aplica el
  <a href="#fondos">protocolo de fondos</a>.</li>
<li><strong>Retiros en revisión.</strong> El equipo revisa con más detalle, antes de pagar, un retiro en el que más de la mitad viene de UpCoins comprados
  por una o dos personas, o por cuentas de menos de 30 días. No se rechaza por eso: solo se comprueba antes de enviar el dinero.</li>
<li>Si un pago que te abonaron se revirtió <strong>después</strong> de que lo retiraste, no puedes pedir otro retiro hasta que el equipo cierre esa incidencia.
  Lurveta no descuenta de tu saldo ni te pide devolver dinero sin revisarlo contigo primero.</li>
```

En el bloque «Prohibido» se **añade**:

```html
<li>Usar varias cuentas, propias o de terceros, para darte UpCoins a ti mismo o para pasar a dinero UpCoins comprados con medios de pago ajenos.</li>
```

## 3. Sección 21 «En vivo, UpCoins y regalos»

Se **sustituye**:

> `Lo ganado queda retenido durante un período de seguridad (7 días por defecto) antes de pasar al saldo retirable.`

por:

```html
Lo ganado queda retenido durante un período de seguridad antes de pasar al saldo retirable: 7 días, o hasta 120 días en la parte
pagada con UpCoins comprados (ver <a href="#economia">sección 07</a>).
```

Y en «Reembolsos, contracargos o fraude» se **sustituye** la frase por:

```html
<li>Reembolsos, contracargos o fraude: si un pago se revierte, se descuentan los UpCoins comprados y se anulan los regalos, apoyos y accesos que se
  hicieron con ellos y que aún no se habían liberado, con cualquier método de pago (tarjeta, PayPal o Mercado Pago). La cuenta puede quedar restringida.</li>
```

## 4. Sección 10B (apoyos a blogs)

La frase «…que queda retenida 7 días antes de poder retirarse (sección 07)…» pasa a decir:

```html
…que queda retenida antes de poder retirarse (7 días, o hasta 120 en la parte pagada con UpCoins comprados; <a href="#economia">sección 07</a>)…
```

Lo mismo en la línea de «Apoyar una publicación» de la sección 22: «retenido 7 días» pasa a «retenido según la sección 07».

---

## Comprobaciones antes de publicar

- [x] Entrada en vigor: con el despliegue de la v8.7 (decisión del dueño).
- [ ] Revisión legal: el dueño decidió no hacerla ahora.
- [x] Encendido en producción por defecto en el código (`modulos/antifraude.js`); `UC_ANTIFRAUDE=0` lo apaga.
- [x] El panel del creador muestra la próxima fecha de liberación y, con la bandera encendida, el plazo de 120 días y lo que está en revisión (F3, `rutas/economia.js` y `public/js/15-extras.js`).
- [x] Versión subida a `T8.7-P4.4` (se pide aceptarlos de nuevo).
