// Flavia Tombesi · Crianza y Mentalidad: interacciones del sitio (sin dependencias)

// --- Menú mobile ---
const toggle = document.querySelector('.menu-toggle');
const menu = document.getElementById('menu-principal');

if (toggle && menu) {
    const cerrarMenu = () => {
        toggle.setAttribute('aria-expanded', 'false');
        menu.classList.remove('abierto');
    };

    toggle.addEventListener('click', () => {
        const abierto = toggle.getAttribute('aria-expanded') === 'true';
        toggle.setAttribute('aria-expanded', String(!abierto));
        menu.classList.toggle('abierto', !abierto);
    });

    // Cerrar con Escape o al elegir un enlace
    document.addEventListener('keydown', (evento) => {
        if (evento.key === 'Escape' && menu.classList.contains('abierto')) {
            cerrarMenu();
            toggle.focus();
        }
    });
    menu.querySelectorAll('a').forEach((enlace) => enlace.addEventListener('click', cerrarMenu));
}

// --- Sombra del header al scrollear ---
const header = document.querySelector('.header-principal');

if (header) {
    // Se agrupa en requestAnimationFrame para no forzar recálculos de layout en cada evento
    let pendiente = false;
    const actualizarHeader = () => {
        if (pendiente) return;
        pendiente = true;
        requestAnimationFrame(() => {
            header.classList.toggle('con-scroll', window.scrollY > 8);
            pendiente = false;
        });
    };
    actualizarHeader();
    window.addEventListener('scroll', actualizarHeader, { passive: true });
}

// --- Año actual en el footer ---
document.querySelectorAll('[data-anio]').forEach((elemento) => {
    elemento.textContent = new Date().getFullYear();
});

// --- Origen de la visita ---
// Los enlaces con ?origen=instagram o ?origen=charla (bio de Instagram, QR de las charlas)
// cambian el saludo de WhatsApp y marcan "¿Cómo me conociste?" en Consultas. El origen se
// guarda en sessionStorage, que se borra al cerrar la pestaña. Los valores desconocidos se ignoran.
const WHATSAPP = '5493512068745';
const SALUDO_WEB = '¡Hola Flavia! Vi tu web y quiero hacerte una consulta.';
const ORIGENES = {
    instagram: { saludo: '¡Hola Flavia! Te encontré por Instagram y quiero hacerte una consulta.', opcion: 'Instagram' },
    charla: { saludo: '¡Hola Flavia! Te escuché en una charla y quiero hacerte una consulta.', opcion: 'Una charla o taller' },
};

// hasOwnProperty y no Object.hasOwn: este archivo tiene que andar en Safari 12 (ver tests/compatibilidad)
const esOrigen = (valor) => Object.prototype.hasOwnProperty.call(ORIGENES, valor);

const origen = (() => {
    const deLaUrl = (new URLSearchParams(window.location.search).get('origen') || '').trim().toLowerCase();
    if (esOrigen(deLaUrl)) {
        try {
            sessionStorage.setItem('origen', deLaUrl);
        } catch {
            // Sin sessionStorage (bloqueado por el navegador) vale solo para esta página
        }
        return deLaUrl;
    }
    try {
        const guardado = sessionStorage.getItem('origen');
        return esOrigen(guardado) ? guardado : null;
    } catch {
        return null;
    }
})();

const saludo = origen ? ORIGENES[origen].saludo : SALUDO_WEB;
document.querySelectorAll('[data-whatsapp-saludo]').forEach((enlace) => {
    enlace.href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(saludo)}`;
});

// --- Reserva de consulta → mensaje de WhatsApp ---
const reserva = document.querySelector('[data-formulario-whatsapp]');

if (reserva) {
    // Si la persona llegó desde Instagram o una charla, queda marcado (puede cambiarlo)
    if (origen && !reserva.querySelector('input[name="conocio"]:checked')) {
        const opcion = reserva.querySelector(`input[name="conocio"][value="${ORIGENES[origen].opcion}"]`);
        if (opcion) opcion.checked = true;
    }

    reserva.addEventListener('submit', (evento) => {
        evento.preventDefault();
        if (!reserva.reportValidity()) return;

        const datos = new FormData(reserva);
        const lineas = [
            '¡Hola Flavia! Quiero reservar una consulta.',
            '',
            `Nombre: ${datos.get('nombre').trim()}`,
            `Tema: ${datos.get('tema')}`,
            datos.get('horario') ? `Horario preferido: ${datos.get('horario')}` : null,
            datos.get('conocio') ? `Te conocí por: ${datos.get('conocio')}` : null,
            datos.get('mensaje').trim() ? `Mensaje: ${datos.get('mensaje').trim()}` : null,
        ].filter((linea) => linea !== null);

        window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(lineas.join('\n'))}`, '_blank', 'noopener');
    });
}

// --- Formularios por email (FormSubmit) ---
// Envío tradicional: FormSubmit muestra un captcha y vuelve con ?<parámetro>=1.
// (La respuesta automática no funciona por AJAX ni sin captcha.)
document.querySelectorAll('[data-formulario-email]').forEach((formulario) => {
    const contenido = formulario.querySelector('.formulario__contenido');
    const exito = formulario.querySelector('.formulario__exito');
    const boton = formulario.querySelector('button[type="submit"]');
    const parametro = formulario.dataset.parametroExito || 'enviado';

    if (new URLSearchParams(window.location.search).get(parametro) === '1') {
        contenido.hidden = true;
        exito.hidden = false;
        exito.focus();
    }

    formulario.addEventListener('submit', (evento) => {
        if (!formulario.checkValidity()) return;
        // Evita envíos duplicados por doble clic
        if (boton.disabled) {
            evento.preventDefault();
            return;
        }
        boton.disabled = true;
        boton.textContent = 'Enviando…';
    });

    // Si se vuelve con el botón "atrás", el botón queda habilitado de nuevo
    window.addEventListener('pageshow', () => {
        boton.disabled = false;
        boton.textContent = boton.dataset.texto || 'Anotarme';
    });
    boton.dataset.texto = boton.textContent;
});

// --- Lista de espera: campos según el medio de aviso ---
// Se piden solo los datos del medio elegido: los campos ocultos quedan deshabilitados, así no
// se validan ni se envían. Sin email, FormSubmit no manda la confirmación, por eso la nota y el
// mensaje final cambian. Sin JavaScript se ven los dos campos y los dos son obligatorios.
const campoAviso = document.querySelector('[data-campo-aviso]');
const listaEspera = campoAviso && campoAviso.closest('form');

if (listaEspera) {
    const grupos = listaEspera.querySelectorAll('[data-campo-aviso]');
    const nota = listaEspera.querySelector('[data-nota-aviso]');
    const siguiente = listaEspera.querySelector('input[name="_next"]');
    const autorespuesta = listaEspera.querySelector('input[name="_autoresponse"]');
    const NOTA_WHATSAPP = 'Te escribo por WhatsApp apenas esté disponible.';
    const NOTA_EMAIL = 'Te llega un email de confirmación al anotarte.';

    const aplicarMedio = () => {
        const elegido = listaEspera.querySelector('input[name="aviso"]:checked');
        const medio = elegido ? elegido.value : 'WhatsApp';
        grupos.forEach((grupo) => {
            const visible = medio === 'Ambos' || grupo.dataset.campoAviso === medio;
            grupo.hidden = !visible;
            grupo.classList.toggle('formulario__grupo--ancho', visible && medio !== 'Ambos');
            grupo.querySelectorAll('input').forEach((campo) => {
                campo.disabled = !visible;
            });
        });
        nota.textContent = medio === 'WhatsApp' ? NOTA_WHATSAPP : NOTA_EMAIL;
        siguiente.value = `${window.location.origin}${window.location.pathname}?anotado=1&medio=${medio.toLowerCase()}#avisame`;
        // Sin email no hay a quién mandar la confirmación: no se le pide a FormSubmit
        if (autorespuesta) autorespuesta.disabled = medio === 'WhatsApp';
    };

    listaEspera.addEventListener('change', (evento) => {
        if (evento.target.name === 'aviso') aplicarMedio();
    });
    // Al volver con "atrás" el navegador puede restaurar otra opción elegida
    window.addEventListener('pageshow', aplicarMedio);
    aplicarMedio();

    const params = new URLSearchParams(window.location.search);
    if (params.get('anotado') === '1' && (params.get('medio') || '').toLowerCase() === 'whatsapp') {
        listaEspera.querySelector('[data-exito-texto]').textContent = 'Te aviso por WhatsApp apenas la masterclass esté disponible.';
    }
}

// --- Cuenta regresiva de la masterclass ---
// Se activa al completar data-fecha (formato ISO, ej: 2026-12-01T19:00:00-03:00)
const cuenta = document.querySelector('[data-cuenta-regresiva]');

if (cuenta && cuenta.dataset.fecha) {
    const objetivo = new Date(cuenta.dataset.fecha);
    const campos = {
        dias: cuenta.querySelector('[data-dias]'),
        horas: cuenta.querySelector('[data-horas]'),
        minutos: cuenta.querySelector('[data-minutos]'),
        segundos: cuenta.querySelector('[data-segundos]'),
    };
    const texto = cuenta.querySelector('[data-fecha-texto]');

    if (!Number.isNaN(objetivo.getTime())) {
        cuenta.classList.add('cuenta--activa');
        const zona = { timeZone: 'America/Argentina/Buenos_Aires' };
        const dia = objetivo.toLocaleDateString('es-AR', { ...zona, weekday: 'long', day: 'numeric', month: 'long' });
        const hora = objetivo.toLocaleTimeString('es-AR', { ...zona, hour: '2-digit', minute: '2-digit', hour12: false });
        texto.textContent = `Lanzamiento: ${dia}, ${hora} h (hora de Argentina)`;

        const dosDigitos = (n) => String(n).padStart(2, '0');
        const actualizar = () => {
            const restante = Math.max(0, objetivo - Date.now());
            const s = Math.floor(restante / 1000);
            campos.dias.textContent = Math.floor(s / 86400);
            campos.horas.textContent = dosDigitos(Math.floor((s % 86400) / 3600));
            campos.minutos.textContent = dosDigitos(Math.floor((s % 3600) / 60));
            campos.segundos.textContent = dosDigitos(s % 60);
            if (restante === 0) {
                clearInterval(intervalo);
                texto.textContent = '¡Ya está disponible!';
            }
        };
        const intervalo = setInterval(actualizar, 1000);
        actualizar();
    }
}

// --- Página /gracias: confirma el pago y entrega el material ---
const compra = document.querySelector('[data-compra]');

if (compra) {
    const params = new URLSearchParams(window.location.search);
    const idPago = params.get('payment_id') || params.get('collection_id');
    const ayuda = compra.querySelector('[data-ayuda]');

    const mostrar = (estado) => {
        compra.querySelectorAll('[data-estado]').forEach((bloque) => {
            bloque.hidden = bloque.dataset.estado !== estado;
        });
        ayuda.hidden = estado === 'verificando';
    };

    const problema = (titulo, texto) => {
        if (titulo) compra.querySelector('[data-problema-titulo]').textContent = titulo;
        if (texto) compra.querySelector('[data-problema-texto]').textContent = texto;
        mostrar('problema');
    };

    const fecha = (iso) => new Date(iso).toLocaleDateString('es-AR', {
        timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'long',
    });

    const MENSAJES = {
        'no-disponible': ['Este material todavía no está a la venta', 'Escribime por WhatsApp y te aviso cuando esté disponible.'],
        error: ['No pudimos iniciar el pago', 'Probá de nuevo en unos minutos. Si el problema sigue, escribime por WhatsApp.'],
        rechazado: ['El pago fue rechazado', 'No se realizó ningún cobro. Podés intentarlo de nuevo con otro medio de pago.'],
        vencido: ['El acceso a este material venció', 'Escribime por WhatsApp con tu número de operación de Mercado Pago y lo vemos.'],
        limite: ['Se alcanzó el límite de accesos para esta compra', 'Escribime por WhatsApp con tu número de operación y te ayudo.'],
    };

    const entregar = (respuesta) => {
        compra.querySelector('[data-titulo]').textContent = respuesta.titulo;
        const descarga = compra.querySelector('[data-descarga]');
        const video = compra.querySelector('[data-video]');
        const esVideo = respuesta.tipo === 'video';

        descarga.hidden = esVideo;
        video.hidden = !esVideo;
        if (esVideo) video.src = respuesta.url;
        else descarga.href = respuesta.url;

        compra.querySelector('[data-nota]').textContent = esVideo
            ? `Podés volver a verla abriendo esta misma página hasta el ${fecha(respuesta.accesoHasta)}. Guardá el enlace.`
            : `Guardá el PDF en tu dispositivo. Si lo necesitás de nuevo, volvé a abrir esta página hasta el ${fecha(respuesta.accesoHasta)}.`;
        mostrar('aprobado');
    };

    const verificar = async () => {
        if (MENSAJES[params.get('estado')]) return problema(...MENSAJES[params.get('estado')]);
        if (!idPago || idPago === 'null') {
            if (params.get('status') === 'rejected' || params.get('status') === 'null') return problema(...MENSAJES.rechazado);
            return problema('No encontramos un pago para confirmar', 'Si ya pagaste, escribime por WhatsApp con el número de operación de Mercado Pago.');
        }

        try {
            const respuesta = await fetch(`/api/verificar?payment_id=${encodeURIComponent(idPago)}`).then((r) => r.json());
            if (respuesta.estado === 'aprobado') return entregar(respuesta);
            if (respuesta.estado === 'pendiente') return mostrar('pendiente');
            if (MENSAJES[respuesta.estado]) return problema(...MENSAJES[respuesta.estado]);
            problema();
        } catch {
            problema('No pudimos conectarnos', 'Revisá tu conexión y volvé a cargar esta página. Tu pago no se pierde.');
        }
    };

    verificar();
}

// --- Últimos posteos de Instagram ---
// /api/instagram devuelve hasta 6 posteos del feed de Behold. Sin posteos, o si algo falla,
// la franja queda oculta. Todo se arma con el DOM: el texto de los posteos nunca es HTML.
const franjaInstagram = document.querySelector('[data-instagram]');

if (franjaInstagram) {
    const grilla = franjaInstagram.querySelector('[data-instagram-grilla]');
    const SVG = 'http://www.w3.org/2000/svg';

    const iconoPlay = () => {
        const icono = document.createElementNS(SVG, 'svg');
        icono.setAttribute('class', 'instagram__icono');
        icono.setAttribute('viewBox', '0 0 24 24');
        icono.setAttribute('aria-hidden', 'true');
        const triangulo = document.createElementNS(SVG, 'path');
        triangulo.setAttribute('d', 'M8 5v14l11-7z');
        triangulo.setAttribute('fill', 'currentColor');
        icono.append(triangulo);
        return icono;
    };

    const cuadro = (posteo) => {
        const esVideo = posteo.tipo === 'video';
        const item = document.createElement('li');
        const enlace = document.createElement('a');
        enlace.className = esVideo ? 'instagram__posteo instagram__posteo--video' : 'instagram__posteo';
        enlace.setAttribute('href', posteo.url);
        enlace.setAttribute('target', '_blank');
        enlace.setAttribute('rel', 'noopener');

        // loading va antes que src para que el navegador no la pida enseguida
        const imagen = document.createElement('img');
        imagen.setAttribute('loading', 'lazy');
        imagen.setAttribute('decoding', 'async');
        imagen.setAttribute('width', '400');
        imagen.setAttribute('height', '400');
        imagen.setAttribute('alt', esVideo ? `Video: ${posteo.texto}` : posteo.texto);
        if (posteo.color) imagen.style.backgroundColor = `rgb(${posteo.color})`;
        if (posteo.srcset) {
            imagen.setAttribute('sizes', '(min-width: 1024px) 180px, 33vw');
            imagen.setAttribute('srcset', posteo.srcset);
        }
        // Si la imagen no carga (posteo borrado, Behold caído) se saca el cuadro; sin cuadros, la franja
        imagen.addEventListener('error', () => {
            item.remove();
            if (grilla.children.length === 0) franjaInstagram.hidden = true;
        }, { once: true });
        imagen.setAttribute('src', posteo.imagen);

        enlace.append(imagen);
        if (esVideo) enlace.append(iconoPlay());
        item.append(enlace);
        return item;
    };

    fetch('/api/instagram')
        .then((respuesta) => (respuesta.ok ? respuesta.json() : Promise.reject(new Error(`HTTP ${respuesta.status}`))))
        .then(({ posts }) => {
            if (!Array.isArray(posts) || posts.length === 0) return;
            grilla.append(...posts.map(cuadro));
            franjaInstagram.hidden = false;
        })
        .catch(() => {
            // La franja es un extra: si no hay posteos, el inicio sigue igual
        });
}
