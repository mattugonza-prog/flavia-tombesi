# Instagram, medición y lista de espera · plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sumar la franja de Instagram (Behold), el origen de cada consulta en los mensajes de
WhatsApp y una lista de espera de la masterclass que pide solo el medio elegido, con la
documentación de Cloudflare Web Analytics.

**Architecture:** Una Pages Function (`/api/instagram`) lee el feed JSON de Behold, lo resume y
guarda la copia 6 horas en el KV `ACCESOS`. La lógica vive en `functions/_lib/instagram.js` para
probarla con `node --test`. Lo del navegador va en `js/main.js` (sin dependencias) y los estilos
en `sass/`, compilados a `css/estilos.css`, que se versiona.

**Tech Stack:** HTML estático, Sass, JavaScript sin dependencias, Cloudflare Pages Functions + KV,
`node:test` (Node 22), Playwright preinstalado para las verificaciones en el navegador.

**Spec:** `docs/superpowers/specs/2026-12-05-instagram-medicion-masterclass-design.md`

## Global Constraints

- Sin dependencias nuevas: en `package.json` solo se agrega el script `test`. Nada de bibliotecas
  en el navegador.
- Código, comentarios y textos en español con voseo, como el resto del sitio.
- Behold: variable `BEHOLD_FEED_URL`, KV `ACCESOS`, clave `instagram:feed`, vigencia 6 horas
  (21.600.000 ms), como máximo 6 posteos.
- Textos exactos:
  - Franja: `@flavia.tombesi` · `Lo último que compartí en Instagram` · `Seguime en Instagram`.
  - Saludos: `¡Hola Flavia! Te encontré por Instagram y quiero hacerte una consulta.` ·
    `¡Hola Flavia! Te escuché en una charla y quiero hacerte una consulta.` ·
    `¡Hola Flavia! Vi tu web y quiero hacerte una consulta.`
  - Consultas: `¿Cómo me conociste?` (opcional) con Instagram, Una charla o taller, Me
    recomendaron, Google y Otro. Línea del mensaje: `Te conocí por: …`.
  - Lista de espera, nota: `Te llega un email de confirmación al anotarte.` /
    `Te escribo por WhatsApp apenas esté disponible.`
  - Lista de espera, éxito: `Te aviso apenas la masterclass esté disponible. Te mandé un email de
    confirmación; si no lo ves, revisá la carpeta de spam.` /
    `Te aviso por WhatsApp apenas la masterclass esté disponible.`
- No cambian: Libros, el aspecto y los rótulos de los dos botones del final del inicio, el enlace
  de ayuda de `/gracias`, el contacto dentro del texto de Privacidad y los "Avisame cuando salga"
  de Libros.
- Sin JavaScript todo sigue andando: franja oculta, enlaces de WhatsApp con el saludo "Vi tu web",
  lista de espera con los dos campos obligatorios.
- `[hidden]` ya tiene `display: none !important` y el movimiento reducido ya está resuelto en
  `sass/_base.scss`: no repetirlo.

## Review Focus

1. Behold pausado por límite, caído o con un feed vacío: se sigue mostrando la última copia buena
   y nunca una caja vacía. Lo cubre la prueba 9 de la Task 1.
2. Reels con audio con derechos (sin `mediaUrl`, sin `thumbnailUrl`, tamaños en `null`): el
   posteo se descarta y nunca queda un cuadro roto. Lo cubre la prueba 4 de la Task 1 (p5).
3. Navegador interno de Instagram o modo privado donde `sessionStorage` tira error: el origen del
   enlace igual se aplica en esa página y nada se rompe. Lo cubre el chequeo 5 de la Task 3.
4. Instagram agrega `fbclid` y alguien escribe `?origen=Instagram`: se reconoce igual. Lo cubre
   el chequeo 2 de la Task 3.
5. El KV no acepta más escrituras ese día: se devuelven igual los posteos nuevos. Lo cubre la
   prueba 12 de la Task 1.

---

### Task 1: Lógica y endpoint de Instagram

**Files:**
- Create: `functions/_lib/instagram.js`
- Create: `functions/api/instagram.js`
- Create: `tests/fixtures/behold-feed.json`
- Create: `tests/instagram.test.mjs`
- Modify: `package.json` (script `"test": "node --test tests/"`)

**Interfaces:**
- Produces:
  - `CLAVE_CACHE = 'instagram:feed'`, `VIGENCIA_MS = 21600000`, `MAXIMO_POSTEOS = 6`
  - `Posteo = { url: string, imagen: string, srcset: string | null, texto: string, tipo: 'imagen' | 'video' | 'carrusel', color: string | null }`
  - `resumirFeed(feed: unknown, maximo = MAXIMO_POSTEOS): Posteo[]`
  - `obtenerPosteos({ env, ahora: number, pedir: (url, init) => Promise<Response> }): Promise<{ posts: Posteo[], fuente: 'cache' | 'behold' | 'respaldo' | 'sin-datos' }>`
  - Copia en KV: `env.ACCESOS.get(CLAVE_CACHE, { type: 'json' })` y
    `env.ACCESOS.put(CLAVE_CACHE, JSON.stringify({ guardado: number, posts: Posteo[] }))`.
  - `GET /api/instagram` → `200 { posts: Posteo[] }` con `Cache-Control: public, max-age=600` si
    hay posteos y `no-store` si no.

- [ ] **Step 1: Fixture `tests/fixtures/behold-feed.json`** con la forma de `@behold/types` 0.4.1
  (`username`, `biography`, `profilePictureUrl`, `website`, `followersCount`, `followsCount`,
  `posts`). Nueve posteos en este orden, con permalinks `https://www.instagram.com/p/<id>/` e
  imágenes en `https://behold.pictures/demo/<id>-<tamaño>.webp`:
  - p1 `IMAGE`, `altText: "Flavia en una charla"`, `small` 400×400 y `medium` 700×700,
    `colorPalette.dominant: "201, 182, 160"`.
  - p2 `VIDEO` con `isReel: true`, `thumbnailUrl` y todos los tamaños.
  - p3 `CAROUSEL_ALBUM` con `children`.
  - p4 `IMAGE` sin `altText` y con `prunedCaption` de más de 140 caracteres que empieza con
    `<img src=x onerror=alert(1)>`.
  - p5 `VIDEO` con `isReel: true`, `mediaUrl: null`, sin `thumbnailUrl` y todos los
    `sizes.*.mediaUrl` en `null`.
  - p6 `IMAGE` con `permalink: "javascript:alert(1)"`.
  - p7, p8 y p9 `IMAGE` comunes; p9 con `colorPalette.dominant: "rojo"`.

- [ ] **Step 2: Escribir las pruebas que fallan en `tests/instagram.test.mjs`**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resumirFeed, obtenerPosteos, CLAVE_CACHE } from '../functions/_lib/instagram.js';
import { onRequestGet } from '../functions/api/instagram.js';

const feed = JSON.parse(readFileSync(new URL('./fixtures/behold-feed.json', import.meta.url)));
const HORA = 3_600_000;
const AHORA = Date.UTC(2026, 11, 5, 12);
const URL_FEED = 'https://feeds.behold.so/demo';
// kvFalso(inicial): Map con get(clave, { type: 'json' }) → objeto o null, y put(clave, texto).
// espia(respuesta): función que registra sus llamadas y devuelve la respuesta (o la rechaza).
```

  | # | Prueba | Afirma |
  |---|---|---|
  | 1 | `resumirFeed: hasta 6 posteos válidos, en orden` | `map(p => p.url)` = permalinks de p1, p2, p3, p4, p7 y p8 |
  | 2 | `resumirFeed: imagen, srcset, tipo y color` | p1: `imagen` = URL `small`, `srcset` = `"<small> 400w, <medium> 700w"`, `tipo` `'imagen'`, `color` `'201, 182, 160'`; p2 `'video'`; p3 `'carrusel'`; con `resumirFeed(feed, 9)`, p9 tiene `color` `null` |
  | 3 | `resumirFeed: texto alternativo` | p1 `'Flavia en una charla'`; p4 empieza con `<img src=x onerror=alert(1)>`, mide 141 o menos y termina en `…` |
  | 4 | `resumirFeed: descarta posteos sin imagen o con enlaces ajenos` | `resumirFeed(feed, 9)` tiene 7 posteos y ninguno es p5 ni p6 |
  | 5 | `resumirFeed: entradas inválidas` | `[]` para `null`, `{}` y `{ posts: 'x' }` |
  | 6 | `obtenerPosteos: sin BEHOLD_FEED_URL no consulta` | `pedir` sin llamadas; `{ posts: [], fuente: 'sin-datos' }` |
  | 7 | `obtenerPosteos: usa la copia de menos de 6 horas` | copia con `guardado: AHORA - HORA`; `pedir` sin llamadas; `fuente: 'cache'` |
  | 8 | `obtenerPosteos: renueva la copia vencida` | copia con `guardado: AHORA - 7 * HORA`; `pedir` recibe `URL_FEED` y devuelve el fixture; `fuente: 'behold'`, 6 posteos; en el KV queda `guardado === AHORA` con 6 posteos |
  | 9 | `obtenerPosteos: respaldo si Behold falla` | con copia vieja y `pedir` que rechaza, que responde 429, que responde HTML o que responde `{ posts: [] }`: `fuente: 'respaldo'` y los posteos de la copia |
  | 10 | `obtenerPosteos: sin copia y con Behold caído` | `{ posts: [], fuente: 'sin-datos' }` |
  | 11 | `obtenerPosteos: funciona sin KV` | `env` sin `ACCESOS`: `fuente: 'behold'`, 6 posteos |
  | 12 | `obtenerPosteos: sigue si el KV no guarda` | `put` lanza error: `fuente: 'behold'`, 6 posteos |
  | 13 | `obtenerPosteos: ignora una copia dañada` | el KV devuelve `{ foo: 1 }`: `pedir` se llama una vez |
  | 14 | `GET /api/instagram: caché pública con posteos` | copia fresca (`guardado: Date.now()`): 200, `content-type` con `application/json`, `cache-control` `public, max-age=600`, un posteo en el cuerpo |
  | 15 | `GET /api/instagram: no-store sin posteos` | `env` vacío: `cache-control` `no-store`, cuerpo `{ posts: [] }` |

- [ ] **Step 3: Correr `npm test`** → FAIL: no encuentra `functions/_lib/instagram.js`.

- [ ] **Step 4: Implementar `functions/_lib/instagram.js`**
  - `resumirFeed`: recorre `feed.posts` hasta juntar `maximo` válidos. `url` tiene que empezar con
    `https://www.instagram.com/`. `imagen` es la primera URL `https://` entre `sizes.small`,
    `sizes.medium`, `thumbnailUrl` y `mediaUrl` (esta última solo si `mediaType === 'IMAGE'`);
    sin ninguna, se descarta. `srcset` solo si `small` y `medium` tienen URL y ancho. `tipo`:
    `isReel` o `VIDEO` → `'video'`, `CAROUSEL_ALBUM` → `'carrusel'`, si no `'imagen'`. `texto`:
    `altText`; si no, `prunedCaption` con espacios colapsados y cortado en 140 caracteres (en el
    último espacio si hay) más `…`; si no, `Posteo de Instagram de Flavia Tombesi`. `color`:
    `colorPalette.dominant` solo si cumple `/^\d{1,3}, \d{1,3}, \d{1,3}$/`.
  - `obtenerPosteos`: como el punto 1 del diseño. Una copia es válida si `guardado` es un número
    y `posts` es un array. El pedido lleva `{ headers: { Accept: 'application/json' }, signal:
    AbortSignal.timeout(5000) }`. Un feed sin posteos válidos cuenta como falla. Los errores de
    `put` se registran con `console.error` y no cortan la respuesta.

- [ ] **Step 5: Implementar `functions/api/instagram.js`**: `export async function
  onRequestGet({ env })` llama a `obtenerPosteos({ env, ahora: Date.now(), pedir: (url, init) =>
  fetch(url, init) })` y responde con `Content-Type: application/json; charset=utf-8`. El
  envoltorio de `fetch` evita el error "Illegal invocation" de Workers.

- [ ] **Step 6: Correr `npm test`** → 15 pasan.

- [ ] **Step 7: Commit** `Instagram: función que resume el feed de Behold con caché de 6 horas`

### Task 2: Franja de Instagram en el inicio

**Files:**
- Modify: `index.html` (sección nueva entre `.masterclass-adelanto` y `.cta-final`)
- Modify: `js/main.js` (bloque `// --- Últimos posteos de Instagram ---`)
- Modify: `sass/_inicio.scss` (bloque `.instagram`) y `css/estilos.css` (recompilado)

**Interfaces:**
- Consumes: `GET /api/instagram` → `{ posts: Posteo[] }` (Task 1).

- [ ] **Step 1: Chequeo en el navegador `verificar-instagram.mjs`** en el scratchpad, sin commit.
  Antes: `npm install` si falta `node_modules`, `npm run build` y `npx serve dist -l 5050`.
  `page.route('**/api/instagram')` responde `{ posts: resumirFeed(fixture) }` (importado de
  `functions/_lib/instagram.js`) y `page.route('https://behold.pictures/**')` responde imágenes de
  prueba. Afirma:
  1. `section[data-instagram]` visible, con 6 `li` en `[data-instagram-grilla]`.
  2. El primer enlace va al permalink de p1 con `target="_blank"` y `rel="noopener"`. Su imagen
     tiene `alt` "Flavia en una charla", `loading="lazy"`, `srcset`,
     `sizes="(min-width: 1024px) 180px, 33vw"` y fondo `rgb(201, 182, 160)`.
  3. El segundo enlace tiene la clase `instagram__posteo--video`, contiene `.instagram__icono` y
     su `alt` empieza con `Video: `.
  4. No existe ningún `img[src="x"]` y el `alt` de la cuarta imagen empieza con
     `<img src=x onerror=alert(1)>`.
  5. Con `{ posts: [] }`, con estado 500 y con el pedido abortado, la sección sigue `hidden` y no
     hay `pageerror`.
  6. Capturas de la sección: escritorio 1280×800 con `deviceScaleFactor: 2` e iPhone 13.

- [ ] **Step 2: Correrlo** → FAIL: no existe la sección.

- [ ] **Step 3: Marcado en `index.html`**

```html
<section class="instagram" data-instagram hidden aria-labelledby="titulo-instagram">
    <div class="contenedor">
        <div class="encabezado-seccion encabezado-seccion--centrado">
            <span class="manuscrita instagram__usuario">@flavia.tombesi</span>
            <h2 id="titulo-instagram">Lo último que compartí en Instagram</h2>
        </div>
        <ul class="lista-limpia instagram__grilla" data-instagram-grilla></ul>
        <div class="instagram__accion">
            <a class="boton boton--secundario" href="https://www.instagram.com/flavia.tombesi/" target="_blank" rel="noopener">Seguime en Instagram</a>
        </div>
    </div>
</section>
```

- [ ] **Step 4: Bloque en `js/main.js`**: si existe `[data-instagram]`, pide `/api/instagram`. Con
  posteos arma cada `li > a.instagram__posteo > img` solo con `createElement`, `setAttribute` y
  `textContent`: `width`/`height` 400, `loading="lazy"`, `decoding="async"`, `srcset` y `sizes`
  si hay `srcset`, `style.backgroundColor = rgb(<color>)` si hay color. Si el tipo es `video`:
  clase `instagram__posteo--video`, `alt` con `Video: ` adelante y un `svg.instagram__icono` de
  play con `aria-hidden="true"`. Después saca el `hidden`. Cualquier error la deja oculta.

- [ ] **Step 5: Estilos `.instagram` en `sass/_inicio.scss`**
  - Sección con `padding-block: $seccion`.
  - `__usuario` como `.intro-pagina .manuscrita`: bloque, `$lavanda-oscuro`,
    `clamp(1.5rem, 1.2rem + 1vw, 2rem)`, `line-height: 1` y `margin-bottom: 0.75rem`.
  - `__grilla`: 3 columnas, 6 desde `$bp-desktop`, `gap: clamp(0.5rem, 1.5vw, 1rem)`.
  - `__posteo`: cuadrado (`aspect-ratio: 1`), `border-radius: $radio`, `overflow: hidden`,
    `background-color: $fondo-alt`, `box-shadow: $sombra-sm` e `@include foco`. La imagen cubre
    el cuadro y con `@include hover` crece a `scale(1.04)`.
  - `__icono`: play blanco arriba a la derecha sobre un círculo `rgba($tinta, 0.55)`.
  - `__accion`: centrado, `margin-top: clamp(2rem, 4vw, 2.5rem)`.
  - Recompilar con `npm run build`.

- [ ] **Step 6: Correr el chequeo** → pasa. Mirar las capturas.

- [ ] **Step 7: Commit** `Inicio: franja con los últimos posteos de Instagram`

### Task 3: Origen en los mensajes de WhatsApp

**Files:**
- Modify: las 7 páginas (`index`, `consultas`, `libros`, `masterclass`, `privacidad`, `gracias`,
  `404`): el `a.whatsapp-flotante` y el enlace de contacto del pie a
  `https://wa.me/5493512068745` llevan `data-whatsapp-saludo` y el texto
  `%C2%A1Hola%20Flavia%21%20Vi%20tu%20web%20y%20quiero%20hacerte%20una%20consulta.`. En
  `index.html`, lo mismo para "Escribime por WhatsApp" del `.cta-final`.
- Modify: `consultas.html` (campo nuevo después de "Horario preferido")
- Modify: `js/main.js` (bloque `// --- Origen de la visita ---` antes de la reserva)

**Interfaces:**
- Produces (en `main.js`): `WHATSAPP` (se mueve a este bloque), `SALUDO_WEB`,
  `ORIGENES = { instagram: { saludo, opcion: 'Instagram' }, charla: { saludo, opcion: 'Una charla o taller' } }`
  y `origen: 'instagram' | 'charla' | null`.

- [ ] **Step 1: Chequeo `verificar-origen.mjs`** en el scratchpad. `textoWhatsApp(href)` devuelve
  el parámetro `text` decodificado. Afirma:
  1. En `/`, el botón flotante y el contacto del pie dicen `SALUDO_WEB`.
  2. En `/?origen=Instagram&fbclid=abc`, el botón flotante dice el saludo de Instagram. En la
     misma pestaña, `/consultas` tiene marcado `conocio=Instagram`. Con nombre "Ana", tema
     Crianza y `window.open` interceptado con `addInitScript`, el texto enviado incluye
     `Te conocí por: Instagram`.
  3. `/?origen=charla` da el saludo de charla y `/?origen=tiktok` da `SALUDO_WEB`.
  4. En `/consultas` sin origen, eligiendo "Me recomendaron", el texto incluye
     `Te conocí por: Una recomendación`. Sin elegir nada, no aparece `Te conocí por`.
  5. Con `sessionStorage` que lanza error (`addInitScript`), `/?origen=instagram` da el saludo de
     Instagram en esa página y no hay `pageerror`.
  6. No cambian: el enlace de ayuda de `/gracias` sigue diciendo "Hice una compra", el contacto
     dentro del texto de Privacidad no tiene `text`, y el botón principal del `.cta-final` sigue
     siendo "Consultar por WhatsApp" hacia `/consultas#reservar`.
  7. Con JavaScript desactivado, el botón flotante incluye `Vi%20tu%20web`.

- [ ] **Step 2: Correrlo** → FAIL.

- [ ] **Step 3: HTML**. Cambiar solo el enlace de contacto del pie, no el del párrafo de
  Privacidad ni el `action` del formulario de Consultas. Campo nuevo en `consultas.html`:

```html
<fieldset class="formulario__grupo formulario__grupo--ancho">
    <legend>¿Cómo me conociste? <span class="opcional">(opcional)</span></legend>
    <div class="formulario__opciones">
        <label><input type="radio" name="conocio" value="Instagram"><span>Instagram</span></label>
        <label><input type="radio" name="conocio" value="Una charla o taller"><span>Una charla o taller</span></label>
        <label><input type="radio" name="conocio" value="Una recomendación"><span>Me recomendaron</span></label>
        <label><input type="radio" name="conocio" value="Google"><span>Google</span></label>
        <label><input type="radio" name="conocio" value="Otro"><span>Otro</span></label>
    </div>
</fieldset>
```

- [ ] **Step 4: Bloque en `js/main.js`**. Lee `origen` de la URL con `trim` y minúsculas. Si es
  válido, lo guarda en `sessionStorage.origen` y lo usa; si no, usa el guardado si es válido.
  Todo acceso a `sessionStorage` va en `try/catch`. Reescribe los `[data-whatsapp-saludo]` a
  `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(saludo)}`. En Consultas, si nada está
  marcado, marca `input[name="conocio"][value="<opcion>"]`, y el mensaje suma
  `Te conocí por: <valor>` después de la línea del horario cuando hay uno elegido.

- [ ] **Step 5: Correr el chequeo** → pasa.

- [ ] **Step 6: Commit** `Consultas: el mensaje de WhatsApp dice cómo llegó la persona`

### Task 4: Lista de espera de la masterclass

**Files:**
- Modify: `masterclass.html` (orden del formulario y ganchos)
- Modify: `js/main.js` (bloque `// --- Lista de espera: campos según el medio de aviso ---`)

- [ ] **Step 1: Chequeo `verificar-masterclass.mjs`** en el scratchpad. Afirma:
  1. De entrada, `#telefono` está habilitado y es obligatorio, y su grupo es visible con
     `formulario__grupo--ancho`. `#email` está deshabilitado y su grupo oculto.
     `[data-nota-aviso]` dice `Te escribo por WhatsApp apenas esté disponible.` y
     `input[name="_next"]` vale `<origen>/masterclass?anotado=1&medio=whatsapp#avisame`.
  2. Al elegir Email, todo se invierte, la nota pasa al texto del email y `medio=email`.
  3. Al elegir Ambos, los dos grupos se ven y están habilitados, ninguno es `--ancho`, y
     `medio=ambos`.
  4. Con WhatsApp, nombre y teléfono vacío, `checkValidity()` da `false`. Con teléfono
     `351 123-4567` y email vacío, da `true`.
  5. `/masterclass?anotado=1&medio=whatsapp#avisame` muestra el éxito con el texto de WhatsApp.
     `?anotado=1&medio=email` y `?anotado=1` muestran el texto del email.
  6. Con JavaScript desactivado, los dos grupos se ven y los dos campos son obligatorios y están
     habilitados.
  7. Capturas del formulario en escritorio y en iPhone 13.

- [ ] **Step 2: Correrlo** → FAIL.

- [ ] **Step 3: `masterclass.html`**. Orden: nombre, el fieldset `aviso`,
  `<div class="formulario__grupo" data-campo-aviso="WhatsApp">` con el teléfono y
  `<div class="formulario__grupo" data-campo-aviso="Email">` con el email. Los dos campos
  conservan `required`. `data-nota-aviso` va en `.formulario__nota` y `data-exito-texto` en el
  párrafo del éxito. Los textos fijos quedan en la versión del email, que es lo que pasa sin
  JavaScript.

- [ ] **Step 4: Bloque en `js/main.js`**. `aplicarMedio()` corre al cargar, en cada `change` de
  `aviso` y en `pageshow`. Los grupos que no corresponden quedan con `hidden` y sus campos con
  `disabled`. El grupo visible lleva `--ancho` salvo con Ambos. `_next` se arma con
  `location.origin`, `location.pathname` y `medio` en minúsculas. Con `anotado=1` y
  `medio=whatsapp`, cambia el texto del éxito.

- [ ] **Step 5: Correr el chequeo** → pasa.

- [ ] **Step 6: Commit** `Masterclass: la lista de espera pide solo el medio elegido`

### Task 5: Privacidad, README, versión de recursos y cierre

**Files:**
- Modify: `privacidad.html`, `README.md`, las 7 páginas (`?v=1` → `?v=2`) y `css/estilos.css`

- [ ] **Step 1: `privacidad.html`**, con estos textos:
  - `Última actualización: 5 de diciembre de 2026`.
  - Al final de "Reserva de consultas": `Si llegaste desde un enlace con origen (por ejemplo, el
    de Instagram), el sitio lo recuerda solo en esa pestaña para sumarlo al mensaje.`
  - "Lista de espera de la masterclass": `nombre y el medio que elijas para el aviso: tu email,
    tu número de WhatsApp o los dos.`
  - "Estadísticas y cookies": `Este sitio no usa cookies de seguimiento ni publicidad. Para saber
    cuántas personas lo visitan y desde qué sitios llegan usa Cloudflare Web Analytics, que no
    usa cookies ni identifica a quien visita.` Y un párrafo nuevo: `Las imágenes de Instagram del
    inicio las muestra Behold, un servicio que publica los últimos posteos de la cuenta de
    Flavia; tu navegador las descarga desde sus servidores.` Cloudflare Web Analytics y Behold
    enlazan a sus sitios.

- [ ] **Step 2: `README.md`**
  - La fila de `/` menciona los últimos posteos de Instagram y "Desarrollo" suma `npm test`.
  - Sección "Instagram (Behold)": alta (cuenta profesional, cuenta en Behold, feed JSON de 6
    posteos, `BEHOLD_FEED_URL` en Production y Preview, KV `ACCESOS` ya creado), funcionamiento
    (6 horas, unas 120 vistas por mes, respaldo) y cómo revisarla (`/api/instagram`).
  - Sección "Estadísticas (Cloudflare Web Analytics)": ruta del panel, se inyecta en la
    publicación siguiente, y las vistas previas pueden mostrar un error de consola del contador.
  - Sección "Enlaces con origen": `?origen=instagram` y `?origen=charla`. Para sumar uno, se
    agrega en `ORIGENES` de `js/main.js` y como opción del formulario.
  - Donde se habla de `_next`: ahora el JavaScript usa el dominio actual y el valor del HTML es
    solo el respaldo.

- [ ] **Step 3: Subir la versión**: `estilos.css?v=2` y `main.js?v=2` en las 7 páginas (14
  referencias).

- [ ] **Step 4: Verificación final**
  - `npm test` → 15 pasan.
  - `npm run build` → `dist/ listo con 15 entradas`, y `dist/` no tiene `docs`, `tests` ni
    `functions`.
  - Los tres chequeos del navegador pasan contra el `dist/` final.
  - Si `npx wrangler pages dev dist` corre en este entorno, probar `/api/instagram` contra un
    feed local de prueba.

- [ ] **Step 5: Commit** `Privacidad y README: Instagram, estadísticas y origen de las consultas`
  y `git push -u origin claude/determined-bardeen-ww8je9`.
