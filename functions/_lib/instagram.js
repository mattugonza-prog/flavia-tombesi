// Franja de Instagram del inicio: resume el feed JSON de Behold y guarda una copia en el KV.
// Behold (plan gratis) cuenta cada pedido al feed como una vista y se pausa al pasar las 1.200
// por mes. Con la copia de 6 horas se hacen unas 120 por mes, sin importar las visitas a la web.
// Si un pedido falla, se anota en la copia y no se vuelve a intentar por una hora (como mucho
// 720 por mes aunque Behold falle todo el tiempo).

export const CLAVE_CACHE = 'instagram:feed';
export const VIGENCIA_MS = 6 * 60 * 60 * 1000;
export const REINTENTO_MS = 60 * 60 * 1000;
export const MAXIMO_POSTEOS = 6;

const LIMITE_TEXTO = 140;
const ESPERA_MS = 5000;
const TEXTO_POR_DEFECTO = 'Posteo de Instagram de Flavia Tombesi';
const COLOR_RGB = /^\d{1,3}, \d{1,3}, \d{1,3}$/;
const INSTAGRAM = 'https://www.instagram.com/';

const esHttps = (valor) => typeof valor === 'string' && valor.startsWith('https://');
const anchoValido = (valor) => Number.isInteger(valor) && valor > 0;
const textoNoVacio = (valor) => typeof valor === 'string' && valor.trim() !== '';

// Quita lo que el navegador no necesita y descarta posteos sin imagen o con enlaces ajenos
export function resumirFeed(feed, maximo = MAXIMO_POSTEOS) {
    if (!Array.isArray(feed?.posts)) return [];
    const posteos = [];
    for (const posteo of feed.posts) {
        if (posteos.length >= maximo) break;
        const resumen = resumirPosteo(posteo);
        if (resumen) posteos.push(resumen);
    }
    return posteos;
}

function resumirPosteo(posteo) {
    if (!posteo || !esHttps(posteo.permalink) || !posteo.permalink.startsWith(INSTAGRAM)) return null;
    const sizes = posteo.sizes ?? {};
    const imagen = [
        sizes.small?.mediaUrl,
        sizes.medium?.mediaUrl,
        posteo.thumbnailUrl,
        posteo.mediaType === 'IMAGE' ? posteo.mediaUrl : null,
    ].find(esHttps);
    if (!imagen) return null;
    const dominante = posteo.colorPalette?.dominant;
    return {
        url: posteo.permalink,
        imagen,
        srcset: armarSrcset(sizes),
        texto: textoAlternativo(posteo),
        tipo: tipoDePosteo(posteo),
        color: typeof dominante === 'string' && COLOR_RGB.test(dominante) ? dominante : null,
    };
}

function armarSrcset({ small, medium }) {
    if (!esHttps(small?.mediaUrl) || !esHttps(medium?.mediaUrl)) return null;
    if (!anchoValido(small.width) || !anchoValido(medium.width)) return null;
    return `${small.mediaUrl} ${small.width}w, ${medium.mediaUrl} ${medium.width}w`;
}

function tipoDePosteo(posteo) {
    if (posteo.isReel === true || posteo.mediaType === 'VIDEO') return 'video';
    if (posteo.mediaType === 'CAROUSEL_ALBUM') return 'carrusel';
    return 'imagen';
}

function textoAlternativo(posteo) {
    if (textoNoVacio(posteo.altText)) return posteo.altText.trim();
    if (textoNoVacio(posteo.prunedCaption)) return recortar(posteo.prunedCaption);
    return TEXTO_POR_DEFECTO;
}

// Colapsa espacios y corta en el último espacio antes del límite
function recortar(texto) {
    const limpio = texto.replace(/\s+/g, ' ').trim();
    if (limpio.length <= LIMITE_TEXTO) return limpio;
    const espacio = limpio.lastIndexOf(' ', LIMITE_TEXTO);
    return `${limpio.slice(0, espacio > 0 ? espacio : LIMITE_TEXTO)}…`;
}

// Devuelve los posteos y de dónde salieron: 'cache' (copia de menos de 6 horas), 'behold'
// (recién pedidos), 'respaldo' (Behold falló y se usa la última copia) o 'sin-datos'.
// Sin BEHOLD_FEED_URL la franja queda apagada aunque haya una copia guardada.
export async function obtenerPosteos({ env, ahora, pedir }) {
    const urlFeed = env?.BEHOLD_FEED_URL;
    if (!urlFeed) return { posts: [], fuente: 'sin-datos' };

    const kv = env.ACCESOS;
    const copia = await leerCopia(kv);
    if (copia && ahora - copia.guardado < VIGENCIA_MS) return { posts: copia.posts, fuente: 'cache' };

    const respaldo = copia && copia.posts.length ? { posts: copia.posts, fuente: 'respaldo' } : { posts: [], fuente: 'sin-datos' };
    if (copia && Number.isFinite(copia.intentado) && ahora - copia.intentado < REINTENTO_MS) return respaldo;

    const posts = await pedirFeed(urlFeed, pedir);
    if (posts.length) {
        await guardarCopia(kv, { guardado: ahora, posts });
        return { posts, fuente: 'behold' };
    }
    // Se anota el intento sin tocar la última copia buena
    await guardarCopia(kv, { guardado: copia ? copia.guardado : 0, intentado: ahora, posts: copia ? copia.posts : [] });
    return respaldo;
}

async function leerCopia(kv) {
    if (!kv) return null;
    try {
        const copia = await kv.get(CLAVE_CACHE, { type: 'json' });
        return Number.isFinite(copia?.guardado) && Array.isArray(copia.posts) ? copia : null;
    } catch (error) {
        console.error('Instagram: no se pudo leer la copia del KV', error);
        return null;
    }
}

async function pedirFeed(urlFeed, pedir) {
    try {
        const respuesta = await pedir(urlFeed, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(ESPERA_MS),
        });
        if (!respuesta.ok) {
            console.error(`Instagram: Behold respondió ${respuesta.status}`);
            return [];
        }
        const posts = resumirFeed(await respuesta.json());
        if (!posts.length) console.error('Instagram: el feed de Behold no trajo posteos con imagen');
        return posts;
    } catch (error) {
        console.error('Instagram: no se pudo leer el feed de Behold', error);
        return [];
    }
}

async function guardarCopia(kv, copia) {
    if (!kv) return;
    try {
        await kv.put(CLAVE_CACHE, JSON.stringify(copia));
    } catch (error) {
        console.error('Instagram: no se pudo guardar la copia en el KV', error);
    }
}
