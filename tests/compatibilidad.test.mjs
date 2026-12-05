// main.js tiene que andar en iPhones que no se actualizan (Safari 12): si usa algo que ese
// navegador no conoce, se corta todo el archivo, incluida la entrega de compras en /gracias.
// Correr con: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Sin comentarios (de bloque y de línea completa), para que un comentario no cuente como código
const codigo = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const NO_SOPORTADO = {
    'encadenamiento opcional ?. (Safari 13.1)': /\?\.(?!\d)/,
    'fusión de nulos ?? (Safari 13.1)': /\?\?/,
    'Object.hasOwn (Safari 15.4)': /\bObject\.hasOwn\b/,
    'replaceChildren (Safari 14)': /\breplaceChildren\b/,
};

test('main.js: nada más nuevo que lo que entiende Safari 12', () => {
    const usados = Object.entries(NO_SOPORTADO)
        .filter(([, patron]) => patron.test(codigo))
        .map(([nombre]) => nombre);
    assert.deepEqual(usados, []);
});
