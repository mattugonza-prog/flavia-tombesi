# Instagram, medición y lista de espera · diseño

5 de diciembre de 2026 · rama `claude/determined-bardeen-ww8je9` · parte del documento
[Web de Flavia: mejoras para sumar clientes](https://claude.ai/artifact/PaV8y6Md7mwGrUfvduMZby).

## Para qué

La web tiene que traerle más consultas a Flavia. Esta tanda muestra que está activa (Instagram),
mide qué trae visitas y consultas, y saca fricción de la lista de espera de la masterclass.
Nada de esto necesita material nuevo de Flavia.

## Alcance

Incluye:

1. Franja con los últimos posteos de Instagram en el inicio, con Behold.
2. Cloudflare Web Analytics (se activa en el panel) y su mención en Privacidad.
3. El origen de cada consulta dentro del mensaje de WhatsApp.
4. Lista de espera de la masterclass: pedir solo el medio de aviso elegido.

Queda afuera, por decisión: Libros (siguen como están hasta cargarlos), el diseño de los dos
botones del final del inicio (solo cambia el texto precargado de WhatsApp), la foto en el
celular, testimonios, formación, precio, promesa, preguntas frecuentes y tema de la masterclass.

Lo que haría fallar la tanda aunque funcione: que la franja compita con el botón de consulta,
una caja vacía o rota si Behold falla, que el plan gratis de Behold se pause por exceso de
vistas, posteos de ejemplo en producción, o que la medición use cookies o guarde datos personales.

## Restricciones

- Sitio estático en Cloudflare Pages, sin dependencias en el navegador; funciones en `functions/`.
- Behold gratis: 1.200 vistas por mes, 6 posteos por feed, actualización diaria. Cada pedido
  que llega al feed cuenta como vista (las imágenes no). Al pasar el límite se pausa hasta el
  mes siguiente.
- La cuenta de Instagram tiene que ser profesional (creador o empresa).
- Desde el entorno de desarrollo no se llega a behold.so: se prueba con un feed de ejemplo armado
  con el formato publicado en `@behold/types` 0.4.1.

## Enfoques considerados (Instagram)

| Enfoque | A favor | En contra | Decisión |
|---|---|---|---|
| Feed JSON de Behold leído por una función propia con caché | Sin mantenimiento, imágenes alojadas por Behold, unas 120 vistas por mes con cualquier tráfico, diseño propio | Depende de un tercero | Elegido |
| Widget de Behold | Sin código | Cada visita es una vista (se pausa con más de 40 visitas por día), logo de Behold, menos control del diseño | Descartado |
| API oficial de Instagram | Sin límite de vistas ni terceros | Token de 60 días a renovar, enlaces de imágenes que vencen, alta en Meta for Developers | Descartado |

## Diseño

### 1. Instagram

- `GET /api/instagram` (Pages Function) lee el feed de `BEHOLD_FEED_URL` (secreto) y guarda el
  resultado en el KV `ACCESOS`, clave `instagram:feed`, con la hora en que lo guardó.
  - Si la copia tiene menos de 6 horas, la devuelve sin consultar a Behold.
  - Si no, pide el feed (con límite de tiempo), guarda la copia nueva y la devuelve.
  - Si Behold falla, devuelve la última copia. Sin copia, o sin la variable, responde sin posteos.
  - Sin KV (por ejemplo, una vista previa sin binding) consulta a Behold directo.
- Devuelve solo lo que usa la franja, de hasta 6 posteos: enlace al posteo, imágenes `small` y
  `medium` con sus medidas, texto alternativo (`altText` o `prunedCaption` recortado), tipo
  (imagen, video o reel, carrusel) y color dominante. Descarta posteos sin imagen y enlaces que
  no sean `https://` de Instagram.
- Inicio: sección oculta entre la masterclass y el "¿empezamos?". `main.js` pide `/api/instagram`
  y, si hay posteos, arma la grilla con el DOM (sin `innerHTML`) y muestra la sección.

  ```
                @flavia.tombesi                 (manuscrita)
        Lo último que compartí en Instagram
   ┌───┐ ┌───┐ ┌───┐ ┌───┐ ┌───┐ ┌───┐
   │   │ │ ▶ │ │   │ │   │ │ ▶ │ │   │    escritorio: 6 en fila
   └───┘ └───┘ └───┘ └───┘ └───┘ └───┘    celular: 3 × 2
             [ Seguime en Instagram ]
  ```

  Cada cuadro abre el posteo en una pestaña nueva, los videos llevan un ícono de play y mientras
  carga la imagen se ve el color dominante.
- Cabecera de la respuesta: `public, max-age=600` con posteos; `no-store` sin posteos.

### 2. Web Analytics

- Se activa en Cloudflare: Workers & Pages → el proyecto → Metrics → Web Analytics → Enable.
  El contador se inyecta solo en la publicación siguiente. Activarlo al publicar esta rama.
- Privacidad: estadísticas sin cookies con Cloudflare Web Analytics, imágenes de Instagram
  servidas por Behold y el origen guardado solo en la pestaña.

### 3. Origen en WhatsApp

- Orígenes por enlace: `?origen=instagram` y `?origen=charla`. Se guarda en `sessionStorage`
  (se borra al cerrar la pestaña). Los valores desconocidos se ignoran.
- Los enlaces generales de WhatsApp (botón flotante, contacto del pie y "Escribime por WhatsApp"
  del final del inicio) llevan `data-whatsapp-saludo` y su texto pasa a ser:
  - Instagram: "¡Hola Flavia! Te encontré por Instagram y quiero hacerte una consulta."
  - Charla: "¡Hola Flavia! Te escuché en una charla y quiero hacerte una consulta."
  - Sin origen, y también sin JavaScript: "¡Hola Flavia! Vi tu web y quiero hacerte una consulta."
- Formulario de Consultas: campo opcional "¿Cómo me conociste?" (Instagram, Una charla o taller,
  Me recomendaron, Google, Otro), preseleccionado según el origen. Agrega "Te conocí por: …"
  al mensaje.
- Los mensajes específicos no cambian: ayuda de compra en `/gracias`, "Avisame cuando salga"
  de Libros y el contacto del texto de Privacidad.

### 4. Lista de espera de la masterclass

- Orden: Nombre → "¿Cómo preferís que te avise?" (WhatsApp marcado, Email, Ambos) → los campos
  del medio elegido.
- Con JavaScript se muestran y exigen solo esos campos; los otros quedan ocultos y deshabilitados,
  así no se validan ni se envían. Si queda un solo campo, ocupa todo el ancho. Sin JavaScript
  se ven los dos y son obligatorios, como hoy.
- La nota bajo el botón y el mensaje final dependen del medio: con email, "te llega un email de
  confirmación"; solo WhatsApp, "te aviso por WhatsApp". `_next` se arma con el dominio actual
  y `medio=…`.

### Otros

- Subir `?v=1` a `?v=2` en el CSS y el JS de todas las páginas.
- README: Instagram (alta y funcionamiento), estadísticas, enlaces con origen y lista de espera.
- Pruebas: `node --test` para la lógica de la función (resumen del feed, caché y respaldo).
  Verificación en el navegador con Playwright y un feed de ejemplo local, con capturas de
  escritorio y celular.

## Pendiente fuera del código

- Flavia: cuenta profesional, cuenta en Behold, feed JSON de 6 posteos, enlace de la bio con
  `?origen=instagram` y un QR a `?origen=charla` para las charlas.
- Matías: `BEHOLD_FEED_URL` en Production (y en Preview para verla en la vista previa), activar
  Web Analytics y hacer un envío real de la lista de espera eligiendo solo WhatsApp.

## Decisiones del desarrollo (para revisar)

- Reusar el KV `ACCESOS` con una clave propia en lugar de crear otro.
- Caché de 6 horas.
- Textos: encabezado de la franja, "Seguime en Instagram", saludos y opciones de
  "¿Cómo me conociste?".
- Posición de la franja: entre la masterclass y el "¿empezamos?".
