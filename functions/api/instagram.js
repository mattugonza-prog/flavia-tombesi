// GET /api/instagram: últimos posteos para la franja del inicio (ver functions/_lib/instagram.js).
import { obtenerPosteos } from '../_lib/instagram.js';

export async function onRequestGet({ env }) {
    // fetch va envuelto: pasarlo suelto da "Illegal invocation" en Workers
    const { posts } = await obtenerPosteos({ env, ahora: Date.now(), pedir: (url, init) => fetch(url, init) });
    return new Response(JSON.stringify({ posts }), {
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': posts.length ? 'public, max-age=600' : 'no-store',
        },
    });
}
