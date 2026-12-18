# Migración a Lurveta sin publicidad (fase F1)

Estado: **implementado y probado en local**. No ha pasado por CI, staging ni producción.

## Qué cambió

| Antes | Ahora |
|---|---|
| Ficha → `puente.html` (espera, anuncios Adsterra, acortador Cuty.io, ticket) → enlace | Ficha → `GET {API}/descargas/<id>` → 302 al enlace guardado |
| Cada descarga válida pagaba al creador (CPM) | Abrir una descarga es una **métrica** (`descargasEfectivas`), nunca dinero |
| Los blogs podían llevar un anuncio pagado | Los blogs no llevan anuncios; `/_anuncio` → 410, `/_av` no abona |
| Premium «sin anuncios / sin espera» | Nadie ve anuncios ni espera; esos dos beneficios salieron de la lista |

### Flujo de descarga

```
Usuario ──clic "DESCARGAR"──▶ GET api/descargas/<id>
                                 │ busca la publicación por id (aprobada, no vídeo)
                                 │ valida que el enlace guardado sea http(s) sin usuario:clave
                                 │ cuenta la apertura (máx. 2 por red IP / publicación / día)
                                 ▼
                         302 Location: <enlace del creador>
                         Cache-Control: no-store · Referrer-Policy: no-referrer · noindex
```

El destino sale **solo de la base de datos**: ningún parámetro de la URL decide a dónde se redirige (sin redirección abierta). Si la publicación no existe, no está aprobada o su enlace no es válido, responde una página mínima sin scripts.

### Compatibilidad (N-1)

- `public/puente.html` **se eliminó por completo** (decisión del propietario: sin página intermedia, ni siquiera un redirector). Consecuencia: los enlaces antiguos ya compartidos (`…/public/puente.html?id=<id>` en redes, chats, buscadores o marcadores) muestran la página «No encontramos esa página» (`404.html`), con acceso al catálogo pero sin llevar a la publicación. No hay medición de cuántos enlaces así circulan.
- `POST /economia/ticket` y `POST /economia/validar-descarga` siguen respondiendo para pestañas y service workers antiguos: devuelven el enlace sin exigir ticket y sin abonar. Se pueden quitar cuando ya no reciban tráfico.
- `rutas/accesoDirecto.js` (legado): la interfaz nueva no lo llama. Se conserva por los accesos ya comprados y los pagos en curso.

## Inventario retirado

- Archivos: `public/upgames-anuncios-aislados.js`, `public/anuncio-aislado.html`, `public/cuty-puente.html`, `public/upgames-cuty.js`, `modulos/blogs/atribucion.js`, `.github/workflows/diagnostico-monetizacion.yml` y sus pruebas (`ticketPuente`, `cuty`, `atribucionBlog`, `real/puente*`).
- Código: abono por descarga y por anuncio de blog (`Publicidad.abonar`), tickets del puente, CPM (`CPM_VALUE`, `AUTHOR_PERCENTAGE`), excepciones de hosts publicitarios en el service worker.
- Se conserva **a propósito**: la conciliación de lo ya ganado por publicidad (`modulos/publicidad.js`: `publicidad_pendiente`, informes, liberar/reanudar), los saldos, los modelos y todo el historial. No se borró ni se puso a cero ningún dato.
- `test/descargas.test.js` falla si un archivo activo vuelve a nombrar una red de anuncios o el puente.

## Variables de entorno que ya no se leen

`CPM_VALUE`, `BLOGS_CPM`, `BLOGS_AD_KEY`, `BLOGS_DESCARGA_CPM`, `BLOGS_DESCARGAS_MAX_DIA`, `PUENTE_TICKET_OBLIGATORIO`. El propietario puede borrarlas de Railway **después** de desplegar. `PUBLICIDAD_PENDIENTE` sigue en uso para el histórico y `PASE_TOPE_DIA` para la ruta legada de acceso directo.

## Decisiones pendientes del propietario (bloquean fases siguientes)

1. **Regla H23** — **resuelta (18-dic-2026): el propietario la canceló.** Sale de los Términos (v8.6) y en `modulos/upcoins.js` queda apagada por defecto; solo `UC_RETIRO_SOLO_PUBLICIDAD=1` o una fecha ISO la encienden, y habría que anunciarla antes. Consecuencia: lo que un creador recibe por regalos y apoyos sigue siendo retirable tras 7 días aunque se pagara con UpCoins comprados; el control antifraude que añadía H23 no se aplica.
2. **Términos y Privacidad** (`public/terminos_condiciones.html`, `public/politica-privacidad.html`): siguen describiendo anuncios, Cuty/Adsterra y la página puente. Son la versión legal vigente; cambiarla requiere versión nueva aprobada y aviso a usuarios. No se tocaron.
3. **Cuentas de Cuty.io y Adsterra**: el token de publicador de Cuty y las claves de zona de Adsterra estuvieron en el repositorio (historial público). Recomendado: cobrar el saldo pendiente, revocar/rotar el token y cerrar o pausar las cuentas. No se reescribió el historial de Git.
4. **Fondo Premium / pagos por «pase»**: el reparto al creador cuando un Premium saltaba el puente ya no se dispara. Decidir si el fondo se reparte con otra métrica (p. ej. aperturas de descarga de usuarios Premium) o se retira.
5. **Ingresos de los creadores**: con este cambio los creadores dejan de ganar por descargas. El modelo que lo sustituye (comisiones, UpCoins, Academy) es de fases F3–F4 y necesita porcentajes y reglas aprobados.
6. `rutas/empresa.js` (P&L interno) aún tiene la línea de ingresos por publicidad; queda en 0 hacia delante.

## Reversión

Revertir el commit de F1 restaura el código anterior, pero **no** se deben reactivar anuncios ni pagos publicitarios por defecto: antes habría que restablecer cuentas y claves de las redes. El service worker sube a `upgames-v8.13.0`; al revertir hay que subir la versión otra vez para invalidar cachés.

## Verificación hecha

- `npm test`: verde.
- Navegador real en local (`test/real`): `navegacion`, `blogs`, `rediseno02`, `blog-editorial`, `economia`, `portada`, `migracion`, `seo`: verdes.
- No ejecutadas tras el cambio: `business*`, `sesion-web`, `academy`, `admin`, `nexa`, checkout.
- Sin medir: rendimiento antes/después, ni cuántos enlaces antiguos a `puente.html` siguen en circulación.
