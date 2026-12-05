# Flavia Tombesi · Crianza y Mentalidad

Sitio web de Flavia Tombesi, docente y coach en Psicología Positiva: consultas online,
libros y masterclass. Sitio estático (HTML + Sass + JavaScript sin dependencias),
publicado en Cloudflare Pages.

## Páginas

| Ruta | Contenido |
|---|---|
| `/` | Presentación, dos ejes (mentalidad y crianza), cómo es una consulta, quién soy, últimos posteos de Instagram |
| `/consultas` | Detalle de la consulta, para quién es, formulario que arma el mensaje de WhatsApp y preguntas frecuentes |
| `/libros` | Catálogo de ebooks con compra por Mercado Pago |
| `/masterclass` | Cuenta regresiva, lista de espera (FormSubmit, pide solo el medio de aviso elegido) y compra por Mercado Pago cuando esté disponible |
| `/gracias` | Confirma el pago y entrega el ebook o la masterclass |
| `/privacidad` | Política de privacidad |

## Desarrollo

```bash
npm install
npm run sass:watch   # recompila css/estilos.css al guardar
npm run dev          # arma dist/ y lo sirve localmente (sin las funciones de compra)
npm run build        # compila el CSS y arma dist/ con solo los archivos públicos
npm test             # pruebas de las funciones (node --test)
npx wrangler pages dev dist   # sirve dist/ con las funciones de compra (requiere .dev.vars)
```

Los colores, tipografías y espaciados están en `sass/_variables.scss`.

## Publicación (Cloudflare Pages)

Configuración del proyecto en Cloudflare Pages:

| Opción | Valor |
|---|---|
| Framework preset | None |
| Build command | `npm run build` |
| Build output directory | `dist` |

- Cada push a `main` publica el sitio automáticamente.
- `_headers` define caché y cabeceras de seguridad; `_redirects`, las redirecciones.
  Pages resuelve solo las URLs limpias (`/consultas`) y la página `404.html`.
- La dirección provisoria es `https://flavia-tombesi.pages.dev`. Al contratar el dominio,
  reemplazarla en los `<head>` de las páginas, `sitemap.xml`, `robots.txt` y el valor de
  respaldo de `_next` en `masterclass.html` (con JavaScript, el formulario ya usa el dominio
  actual; el del HTML solo se usa sin JavaScript).

## Instagram (Behold)

El inicio muestra los últimos 6 posteos de Instagram entre la masterclass y el "¿empezamos?".
Los trae [Behold](https://behold.so) (plan gratis) con un feed JSON.

**Alta (una sola vez):**
1. Flavia: la cuenta de Instagram tiene que ser profesional (creador o empresa).
2. Crear una cuenta en Behold, conectar Instagram y crear un feed **JSON** de 6 posteos.
3. Copiar la dirección del feed (`https://feeds.behold.so/…`) y cargarla en Cloudflare como
   secreto `BEHOLD_FEED_URL` (*Settings → Variables and Secrets*), en Production y en Preview.
4. Volver a publicar (*Retry deployment*). El KV `ACCESOS` ya existe: es el de las compras.

**Cómo funciona:** `/api/instagram` (`functions/api/instagram.js`) guarda una copia del feed en
el KV por 6 horas, así Behold recibe unas 120 consultas por mes (el plan gratis permite 1.200 y
se pausa al pasarlas). Si Behold falla, se muestra la última copia y no se vuelve a intentar por una hora
(así una falla larga no agota las vistas); sin posteos la sección no
aparece, y sin `BEHOLD_FEED_URL` queda apagada. Un posteo nuevo puede tardar hasta un día en
aparecer: Behold actualiza el feed una vez por día en el plan gratis, más las 6 horas de la copia.

**Para revisarla:** abrir `/api/instagram`. Tiene que devolver `{"posts":[…]}` con hasta 6
posteos. Si devuelve `{"posts":[]}`, revisar la variable y los registros de la función en
Cloudflare (los mensajes empiezan con "Instagram:").

## Estadísticas (Cloudflare Web Analytics)

Se activa en Cloudflare: *Workers & Pages → el proyecto → Metrics → Web Analytics → Enable*.
El contador se agrega solo en la publicación siguiente. No usa cookies ni datos personales
(está explicado en `/privacidad`). En las vistas previas puede aparecer un error de consola del
contador: es esperable. No ve lo que pasa en WhatsApp; para eso están los enlaces con origen.

## Enlaces con origen

Para saber de dónde llegan las consultas, compartir la web con `?origen=`:

| Enlace | Dónde usarlo | Saludo de WhatsApp |
|---|---|---|
| `https://flavia-tombesi.pages.dev/?origen=instagram` | Bio de Instagram | "Te encontré por Instagram…" |
| `https://flavia-tombesi.pages.dev/?origen=charla` | QR de las charlas y talleres | "Te escuché en una charla…" |

Sin origen el saludo es "Vi tu web…". El origen se recuerda mientras la pestaña esté abierta
(`sessionStorage`); en Consultas marca "¿Cómo me conociste?" y el mensaje suma
"Te conocí por: …". Con el dominio definitivo, actualizar estos enlaces en la bio y en el QR.
Para sumar un origen: agregarlo en `ORIGENES` de `js/main.js` y, si hace falta, como opción de
"¿Cómo me conociste?" en `consultas.html`.

## Venta de ebooks y masterclass (Mercado Pago)

### Cómo funciona

1. El botón "Comprar" envía el producto a `functions/api/comprar.js`, que crea el pago en
   Mercado Pago con el precio de `catalogo.json` (nunca el del navegador) y redirige al checkout.
   Se excluyen efectivo y cajeros para que la aprobación sea inmediata.
2. Al terminar, Mercado Pago devuelve a `/gracias?payment_id=…`. La página llama a
   `functions/api/verificar.js`, que consulta el pago **directamente a Mercado Pago**.
3. Si está aprobado, devuelve un enlace firmado (vence en 6 horas) a `functions/api/archivo.js`,
   que entrega el PDF o el video desde el almacenamiento privado R2.
4. Cada compra puede abrir el material hasta 10 veces dentro de `diasAcceso` (7 días para ebooks,
   30 para la masterclass). Flavia recibe el aviso de venta de Mercado Pago; no tiene que hacer nada.

Si alguien pagó y perdió la página, Flavia puede pedirle el número de operación y mandarle
`https://<sitio>/gracias?payment_id=NUMERO` mientras esté dentro del plazo de acceso.

### Configuración inicial (una sola vez)

1. **Credenciales de Mercado Pago (cuenta de Flavia):** en
   [Mercado Pago Developers](https://www.mercadopago.com.ar/developers/panel/app) → *Crear aplicación*
   (Checkout Pro) → *Credenciales de producción* → copiar el **Access Token**.
2. **Almacenamiento R2 (cuenta de Cloudflare):** *R2 → Create bucket* con el nombre `flavia-material`
   (privado; no activar acceso público).
3. **KV:** *Workers & Pages → KV → Create namespace* `flavia-accesos`.
4. **En el proyecto de Pages → Settings → Bindings:**
   - R2 bucket: nombre de variable `MATERIAL` → `flavia-material`
   - KV namespace: nombre de variable `ACCESOS` → `flavia-accesos`
5. **En Settings → Variables and Secrets** (tipo *Secret*):
   - `MP_ACCESS_TOKEN`: el Access Token de producción de Flavia
   - `FIRMA_SECRETA`: una clave larga al azar (por ejemplo, generada con `openssl rand -hex 32`)
6. Volver a publicar (*Deployments → Retry deployment*) para que tome la configuración.

Para probar sin dinero real, usar las credenciales de prueba de Mercado Pago y sus usuarios de prueba.
Localmente, crear un archivo `.dev.vars` (ignorado por Git) con `MP_ACCESS_TOKEN` y `FIRMA_SECRETA`.

### Estado actual y pendientes para abrir la venta

- La compra se probó de punta a punta (28/10/2026) con credenciales **de prueba** de Mercado Pago.
- `MP_ACCESS_TOKEN` sigue siendo el **de prueba** hasta que Flavia tenga el dominio oficial.
  Al pasar a producción: en Mercado Pago Developers (cuenta real de Flavia) → *Credenciales* →
  pestaña **Productivas** → copiar el **Access Token** (no la Public Key) → reemplazarlo en
  Cloudflare (*Settings → Variables and Secrets*, entorno Production) → *Retry deployment*.
- Con el dominio, actualizar además la dirección en los `<head>`, `sitemap.xml`, `robots.txt` y el
  valor de respaldo de `_next` en `masterclass.html`.
- En el bucket queda `ebooks/libro-1.pdf` de prueba: reemplazarlo por el libro real.

### Próxima etapa: integración con HubSpot (CRM gratuito)

Pedido del 28/10/2026, a encarar cuando la venta esté operativa:
- Compras: al confirmar un pago, crear o actualizar el contacto (email y nombre que informa
  Mercado Pago) y registrar el producto y el monto.
- Lista de espera de la masterclass: enviar también los datos a HubSpot.
- Consultas: evaluar registrar nombre y tema antes de abrir WhatsApp.
- Requisitos: casilla de consentimiento para emails de difusión, actualizar la política de
  privacidad (HubSpot como proveedor) y guardar el token de HubSpot como secreto en Cloudflare.
- Verificar los límites vigentes del plan gratuito de HubSpot antes de empezar.

### Publicar un producto

1. Subir el archivo a R2 (*R2 → flavia-material → Upload*) con la ruta indicada en `catalogo.json`
   (por ejemplo `ebooks/libro-1.pdf` o `masterclass/masterclass.mp4`).
2. En `catalogo.json`: completar `titulo` y `precio` (en pesos) y poner `"disponible": true`.
3. En `libros.html`: completar título, descripción y portada de la tarjeta.
4. Hacer commit y push: al publicarse, el sitio muestra el precio y el botón "Comprar".

Mientras `disponible` sea `false`, el libro muestra "Próximamente" y la masterclass solo la lista de espera.

## Tareas frecuentes

- **Activar la cuenta regresiva:** completar `data-fecha` en `masterclass.html`
  (formato `2026-12-01T19:00:00-03:00`).
- **Cargar un libro:** editar su `<article class="libro">` en `libros.html`
  (título, formato, descripción, precio, portada y texto del mensaje de WhatsApp).
- **Después de cambiar CSS o JS:** subir el número `?v=` en los `<link>` y `<script>`
  de las páginas para que los navegadores tomen la versión nueva.

## Diseño y desarrollo

Matías González.
