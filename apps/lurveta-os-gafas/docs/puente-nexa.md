# El puente entre Nexa y las gafas

Nexa sigue siendo una sola: oye, piensa, habla, llama y escribe desde su app (`com.lurveta.nexa`). Lurveta OS solo dibuja en las gafas lo que a ella le pasa y le presta los ojos. No hay contraseñas ni internet de por medio: las dos apps están en el mismo celular.

## Lo que Nexa manda

Se enlaza a `com.lurveta.os/.PuenteService` (Messenger). Solo entra Nexa (`com.lurveta.nexa` o la pública `com.lurveta.nexa.app`) **firmada con la misma llave** que Lurveta OS. Nexa revisa lo mismo antes de enlazarse: el nombre de un paquete se puede copiar, la firma no.

- `what = 2` (hola), con `replyTo`: aquí estoy. Si su proceso muere, las gafas lo notan solas.
- `what = 3` (adiós).
- `what = 1` (orden), con estos datos:

| `op` | datos | qué se ve |
|---|---|---|
| `oir`, `abrio`, `pensar`, `acabar`, `dijo`, `cerrar` | | el estado de Horizonte |
| `palabras` | `texto` | lo que va entendiendo |
| `nivel` | `n` 0 a 1 | la voz en el borde |
| `hacer` | `texto`, `n` avance 0 a 1 (opcional) | el paso que está haciendo |
| `decir` | `texto`, `segundos` | la respuesta, palabra por palabra |
| `preguntar` / `elige` | `texto`, `opciones` / `n` | la pregunta y lo elegido |
| `fallar` | `texto` | no se pudo |
| `sorda` | `si` | el micrófono apagado |
| `zoom` | `n` 1 a 4 | acercar |
| `tapas` | `si` | mirar por la cámara o directo |
| `hora` | `segundos` | muestra la hora |
| `limpio` | `si` | quita la hora de la vista |
| `aviso` | `titulo`, `texto` | un aviso seis segundos |
| `ayuda` | `texto`, `lineas`, `segundos` | lo que se puede decir |

Una orden que no se conoce se ignora: así una Nexa más nueva no rompe unas gafas más viejas.

## Lo que las gafas le mandan a Nexa

`what = 10`, con:

- `op = vista`, `si`: la vista se abrió o se cerró. Llega también al saludar. Con la vista cerrada, Nexa no manda nada y sus órdenes de gafas no existen.
- `op = toque`: la persona tocó el mando y quiere hablarle.

## Los ojos

- `content://com.lurveta.os.ojos/foto`: un JPEG de 1280 × 720 de lo que hay al frente ahora. Sale de la memoria, no se guarda. Falla si la cámara no da imagen: nunca entrega una vieja.
- `call("estado")`: `vista`, `camara`, `tapas`, `zoom`.

Las mismas reglas de entrada que el puente.

## Lo privado

- Con el celular bloqueado, los avisos en las gafas solo dicen «Aviso nuevo». Quién, qué y de qué app espera a que se desbloquee. Lo que Nexa contesta con el celular bloqueado lo decide Nexa, con sus reglas de siempre.
- Con un banco abierto en el celular, Nexa se esconde también en las gafas. Mira siempre la pantalla del celular, aunque el foco esté en las gafas.
