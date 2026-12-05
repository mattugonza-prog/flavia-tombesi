// Pruebas de la franja de Instagram: resumen del feed de Behold, copia en KV y endpoint.
// Correr con: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resumirFeed, obtenerPosteos, CLAVE_CACHE } from '../functions/_lib/instagram.js';
import { onRequestGet } from '../functions/api/instagram.js';

const feed = JSON.parse(readFileSync(new URL('./fixtures/behold-feed.json', import.meta.url)));
const HORA = 3_600_000;
const AHORA = Date.UTC(2026, 11, 5, 12);
const URL_FEED = 'https://feeds.behold.so/demo';

const P1 = {
    url: 'https://www.instagram.com/p/p1/',
    imagen: 'https://behold.pictures/demo/p1-small.webp',
    srcset: 'https://behold.pictures/demo/p1-small.webp 400w, https://behold.pictures/demo/p1-medium.webp 700w',
    texto: 'Flavia en una charla',
    tipo: 'imagen',
    color: '201, 182, 160',
};
const COPIA_VIEJA = [{
    url: 'https://www.instagram.com/p/viejo/',
    imagen: 'https://behold.pictures/demo/viejo-small.webp',
    srcset: null,
    texto: 'Posteo viejo',
    tipo: 'imagen',
    color: null,
}];

// KV de Cloudflare en memoria: get(clave, { type: 'json' }) y put(clave, texto)
function kvFalso(copia) {
    const datos = new Map();
    if (copia !== undefined) datos.set(CLAVE_CACHE, JSON.stringify(copia));
    return {
        datos,
        async get(clave, opciones) {
            assert.deepEqual(opciones, { type: 'json' });
            const texto = datos.get(clave);
            return texto === undefined ? null : JSON.parse(texto);
        },
        async put(clave, valor) {
            if (typeof valor !== 'string') throw new TypeError('KV guarda texto');
            datos.set(clave, valor);
        },
    };
}

const copiaGuardada = (kv) => JSON.parse(kv.datos.get(CLAVE_CACHE));

// Reemplazo de fetch que registra los pedidos. `resultado` es una función que
// devuelve la respuesta (una nueva por pedido) o un Error para simular la red caída.
function espia(resultado) {
    const llamadas = [];
    const pedir = async (url, init) => {
        llamadas.push({ url, init });
        if (resultado instanceof Error) throw resultado;
        return resultado();
    };
    pedir.llamadas = llamadas;
    return pedir;
}

const respuestaJson = (cuerpo, estado = 200) => () => new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json' },
});

test('resumirFeed: hasta 6 posteos válidos, en orden', () => {
    assert.deepEqual(resumirFeed(feed).map((p) => p.url), [
        'https://www.instagram.com/p/p1/',
        'https://www.instagram.com/reel/p2/',
        'https://www.instagram.com/p/p3/',
        'https://www.instagram.com/p/p4/',
        'https://www.instagram.com/p/p7/',
        'https://www.instagram.com/p/p8/',
    ]);
});

test('resumirFeed: imagen, srcset, tipo y color', () => {
    const [p1, p2, p3] = resumirFeed(feed);
    assert.deepEqual(p1, P1);
    assert.equal(p2.tipo, 'video');
    assert.equal(p2.imagen, 'https://behold.pictures/demo/p2-small.webp');
    assert.equal(p3.tipo, 'carrusel');
    const p9 = resumirFeed(feed, 9).at(-1);
    assert.equal(p9.url, 'https://www.instagram.com/p/p9/');
    assert.equal(p9.color, null);
});

test('resumirFeed: texto alternativo', () => {
    const posteos = resumirFeed(feed);
    assert.equal(posteos[0].texto, 'Flavia en una charla');
    assert.equal(
        posteos[3].texto,
        '<img src=x onerror=alert(1)> Cuando tu hijo hace un berrinche en el súper, respirá primero vos. Tu calma es la que le enseña a calmarse, no…',
    );
});

test('resumirFeed: descarta posteos sin imagen o con enlaces ajenos', () => {
    const urls = resumirFeed(feed, 9).map((p) => p.url);
    assert.equal(urls.length, 7);
    assert.ok(!urls.includes('https://www.instagram.com/reel/p5/'));
    assert.ok(!urls.includes('javascript:alert(1)'));
});

test('resumirFeed: entradas inválidas', () => {
    assert.deepEqual(resumirFeed(null), []);
    assert.deepEqual(resumirFeed({}), []);
    assert.deepEqual(resumirFeed({ posts: 'x' }), []);
});

test('obtenerPosteos: sin BEHOLD_FEED_URL no consulta, aunque haya copia', async () => {
    const pedir = espia(respuestaJson(feed));
    const env = { ACCESOS: kvFalso({ guardado: AHORA - HORA, posts: COPIA_VIEJA }) };
    assert.deepEqual(await obtenerPosteos({ env, ahora: AHORA, pedir }), { posts: [], fuente: 'sin-datos' });
    assert.equal(pedir.llamadas.length, 0);
});

test('obtenerPosteos: usa la copia de menos de 6 horas', async () => {
    const pedir = espia(respuestaJson(feed));
    const env = { BEHOLD_FEED_URL: URL_FEED, ACCESOS: kvFalso({ guardado: AHORA - HORA, posts: COPIA_VIEJA }) };
    assert.deepEqual(await obtenerPosteos({ env, ahora: AHORA, pedir }), { posts: COPIA_VIEJA, fuente: 'cache' });
    assert.equal(pedir.llamadas.length, 0);
});

test('obtenerPosteos: renueva la copia vencida', async () => {
    const pedir = espia(respuestaJson(feed));
    const kv = kvFalso({ guardado: AHORA - 7 * HORA, posts: COPIA_VIEJA });
    const resultado = await obtenerPosteos({ env: { BEHOLD_FEED_URL: URL_FEED, ACCESOS: kv }, ahora: AHORA, pedir });

    assert.equal(resultado.fuente, 'behold');
    assert.equal(resultado.posts.length, 6);
    assert.deepEqual(resultado.posts[0], P1);
    assert.equal(pedir.llamadas.length, 1);
    assert.equal(pedir.llamadas[0].url, URL_FEED);
    assert.equal(pedir.llamadas[0].init.headers.Accept, 'application/json');
    assert.ok(pedir.llamadas[0].init.signal instanceof AbortSignal);
    const copia = copiaGuardada(kv);
    assert.equal(copia.guardado, AHORA);
    assert.equal(copia.posts.length, 6);
});

test('obtenerPosteos: respaldo si Behold falla', async (t) => {
    t.mock.method(console, 'error', () => {});
    const fallas = {
        'red caída': new Error('sin conexión'),
        'límite del plan (429)': respuestaJson({ error: 'limit' }, 429),
        'HTML en lugar de JSON': () => new Response('<html>pausado</html>', { status: 200 }),
        'feed sin posteos': respuestaJson({ ...feed, posts: [] }),
    };
    for (const [caso, falla] of Object.entries(fallas)) {
        const kv = kvFalso({ guardado: AHORA - 7 * HORA, posts: COPIA_VIEJA });
        const resultado = await obtenerPosteos({ env: { BEHOLD_FEED_URL: URL_FEED, ACCESOS: kv }, ahora: AHORA, pedir: espia(falla) });
        assert.deepEqual(resultado, { posts: COPIA_VIEJA, fuente: 'respaldo' }, caso);
        assert.equal(copiaGuardada(kv).guardado, AHORA - 7 * HORA, `${caso}: la copia vieja no se pisa`);
    }
});

test('obtenerPosteos: sin copia y con Behold caído', async (t) => {
    t.mock.method(console, 'error', () => {});
    const env = { BEHOLD_FEED_URL: URL_FEED, ACCESOS: kvFalso() };
    const resultado = await obtenerPosteos({ env, ahora: AHORA, pedir: espia(new Error('sin conexión')) });
    assert.deepEqual(resultado, { posts: [], fuente: 'sin-datos' });
});

test('obtenerPosteos: funciona sin KV', async () => {
    const resultado = await obtenerPosteos({ env: { BEHOLD_FEED_URL: URL_FEED }, ahora: AHORA, pedir: espia(respuestaJson(feed)) });
    assert.equal(resultado.fuente, 'behold');
    assert.equal(resultado.posts.length, 6);
});

test('obtenerPosteos: sigue si el KV no guarda', async (t) => {
    const error = t.mock.method(console, 'error', () => {});
    const kv = kvFalso();
    kv.put = async () => {
        throw new Error('KV put() limit exceeded for the day');
    };
    const resultado = await obtenerPosteos({ env: { BEHOLD_FEED_URL: URL_FEED, ACCESOS: kv }, ahora: AHORA, pedir: espia(respuestaJson(feed)) });
    assert.equal(resultado.fuente, 'behold');
    assert.equal(resultado.posts.length, 6);
    assert.equal(error.mock.callCount(), 1);
});

test('obtenerPosteos: ignora una copia dañada', async () => {
    const pedir = espia(respuestaJson(feed));
    const env = { BEHOLD_FEED_URL: URL_FEED, ACCESOS: kvFalso({ foo: 1 }) };
    const resultado = await obtenerPosteos({ env, ahora: AHORA, pedir });
    assert.equal(pedir.llamadas.length, 1);
    assert.equal(resultado.fuente, 'behold');
});

const MINUTO = 60_000;

test('obtenerPosteos: después de un intento fallido espera una hora para volver a pedir', async (t) => {
    t.mock.method(console, 'error', () => {});
    const kv = kvFalso({ guardado: AHORA - 7 * HORA, posts: COPIA_VIEJA });
    const env = { BEHOLD_FEED_URL: URL_FEED, ACCESOS: kv };
    const caido = espia(new Error('sin conexión'));

    assert.deepEqual(await obtenerPosteos({ env, ahora: AHORA, pedir: caido }), { posts: COPIA_VIEJA, fuente: 'respaldo' });
    assert.deepEqual(await obtenerPosteos({ env, ahora: AHORA + 30 * MINUTO, pedir: caido }), { posts: COPIA_VIEJA, fuente: 'respaldo' });
    assert.equal(caido.llamadas.length, 1, 'dentro de la hora no vuelve a pedir');

    const repuesto = espia(respuestaJson(feed));
    const resultado = await obtenerPosteos({ env, ahora: AHORA + 61 * MINUTO, pedir: repuesto });
    assert.equal(resultado.fuente, 'behold', 'pasada la hora vuelve a pedir');
    assert.equal(repuesto.llamadas.length, 1);
    assert.equal(copiaGuardada(kv).guardado, AHORA + 61 * MINUTO);
});

test('obtenerPosteos: sin copia, un feed vacío también espera una hora', async (t) => {
    t.mock.method(console, 'error', () => {});
    const env = { BEHOLD_FEED_URL: URL_FEED, ACCESOS: kvFalso() };
    const pedir = espia(respuestaJson({ ...feed, posts: [] }));

    assert.deepEqual(await obtenerPosteos({ env, ahora: AHORA, pedir }), { posts: [], fuente: 'sin-datos' });
    assert.deepEqual(await obtenerPosteos({ env, ahora: AHORA + 10 * MINUTO, pedir }), { posts: [], fuente: 'sin-datos' });
    assert.equal(pedir.llamadas.length, 1);
});

test('GET /api/instagram: caché pública con posteos', async () => {
    const env = { BEHOLD_FEED_URL: URL_FEED, ACCESOS: kvFalso({ guardado: Date.now(), posts: [P1] }) };
    const respuesta = await onRequestGet({ env });
    assert.equal(respuesta.status, 200);
    assert.match(respuesta.headers.get('content-type'), /application\/json/);
    assert.equal(respuesta.headers.get('cache-control'), 'public, max-age=600');
    assert.deepEqual(await respuesta.json(), { posts: [P1] });
});

test('GET /api/instagram: no-store sin posteos', async () => {
    const respuesta = await onRequestGet({ env: {} });
    assert.equal(respuesta.status, 200);
    assert.equal(respuesta.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await respuesta.json(), { posts: [] });
});
