// AYLLU · Situaciones (fases 2 y 3):
// - SIT-01 · Lista e historial con filtros (HU17, HU42).
// - SIT-02 · Registrar en 3 pasos: qué pasó, cuéntelo, revisar y enviar (HU09, HU10, HU15, HU25).
// - SIT-03 · Detalle con el hilo, revisión, respuesta y cierre (fase 3: HU26, HU29, HU33, HU34).
// - Voz (fase 6): nota de voz en el paso 2 (HU12), su versión escrita (HU13) y "Escuchar" en el detalle (HU43).
// - Fase 7: búsqueda por palabra (HU18), novedades desde la última visita (HU24) y SIT-04 · Corregir (HU16).

import {
  leer, integrante, usuarioActivo, usuarioActivoId, situacion, situacionesOrdenadas, estadoGeneral, cambiosDeEstado, ESTADOS_GENERALES,
  destinatariosPosibles, destinatariosPorDefecto, registrarSituacion, diaLocal,
  respondio, debeMarcarRevisada, puedeVer, puedeCerrar,
  pendienteDeRespuesta, esImportanteAbierta, puedeCambiarImportante, cambiarImportante, enviarSituacion, sinRespuesta,
  ultimaDecision, opinionPendiente, registrarDecision, puedeDecidir, acuerdoQueAplica, nombreTipo, marcarRevisada, responder, cerrarSituacion, reabrirSituacion,
  corregirTranscripcion, esNovedad, novedades, marcarVista, puedeCorregir, corregirSituacion,
} from '../store.js';
import { refrescar } from '../router.js';
import {
  html, pintar, cabecera, icono, avatar, estadoVacio, etiquetaCategoria, etiquetaImportante, etiquetaPideRespuesta, etiquetaEstado, etiquetasRevision,
  CATEGORIAS, listaNombres, mostrarError, limpiarError, cajaError, confirmar, avisar, anunciar, indicadorPasos,
} from '../ui.js';
import { fechaHumana, fechaDelDia, iso } from '../fechas.js';
import {
  puedeGrabar, puedeTranscribir, empezarGrabacion, dictar, MAX_SEGUNDOS, MIN_SEGUNDOS, duracionTexto, duracionHablada, mensajeErrorMicrofono,
  puedeLeer, leerEnVoz, enFrases, pausarLectura, seguirLectura, detenerLectura, cambiarVelocidad, velocidadActual,
  estadoLectura, escucharLectura, VELOCIDADES,
} from '../voz.js';

const menor = () => leer().familia.menor.nombre;
const nombre = (id) => integrante(id)?.nombre ?? 'Alguien';

// ==========================================================================================
// SIT-01 · Lista e historial (HU17)
// ==========================================================================================

// HU33 CA03: filtrar por estado general, con sus palabras exactas
const FILTROS = {
  todas: { nombre: 'Todas', cumple: () => true },
  nueva: { nombre: ESTADOS_GENERALES.nueva, cumple: (s) => estadoGeneral(s) === 'nueva', vacio: 'No hay situaciones nuevas. A todas ya les respondieron o tienen una decisión.' },
  'en-seguimiento': { nombre: ESTADOS_GENERALES['en-seguimiento'], cumple: (s) => estadoGeneral(s) === 'en-seguimiento', vacio: 'No hay situaciones en seguimiento. Todo está al día.' },
  atendida: { nombre: ESTADOS_GENERALES.atendida, cumple: (s) => estadoGeneral(s) === 'atendida', vacio: 'Todavía no hay situaciones atendidas.' },
};

/** Le toca responder a quien mira (HU38): se la enviaron y falta su respuesta u opinión. */
function esperaSuRespuesta(s, yoId) {
  return s.estado !== 'cerrada' && s.enviadaA.includes(yoId) && (!respondio(s, yoId) || Boolean(opinionPendiente(s, yoId)));
}

/** Quien la registró ya tiene respuesta y todavía no contó qué decidió ni la cerró: le toca a ella (pruebas, T4). */
function leRespondieron(s, yoId) {
  return s.autor === yoId && s.estado === 'respondida' && !ultimaDecision(s);
}

/** Estado general + estado de revisión (HU29, HU33). En la tarjeta, la revisión se omite si ya está atendida. */
function estados(s, { conRevision = true } = {}) {
  const yoId = usuarioActivoId();
  const espera = esperaSuRespuesta(s, yoId);
  return html`
    <div class="estados" data-hu="HU29 HU33">
      ${etiquetaEstado(s)}
      ${conRevision ? etiquetasRevision(s, yoId, { esperaSuRespuesta: espera })
        : espera ? html`<span class="etiqueta etiqueta--espera" data-hu="HU38">${icono('message')}Espera su respuesta</span>` : ''}
      ${leRespondieron(s, yoId) ? html`<span class="etiqueta etiqueta--espera">${icono('message')}Le respondieron</span>` : ''}
    </div>`;
}

// El filtro elegido se recuerda mientras la pestaña esté abierta (al volver del detalle sigue igual)
let filtroActual = 'todas';

// HU17 CA04: el historial se muestra en grupos; "Ver más" trae las siguientes.
// De 5 en 5 tras las pruebas: muchas tarjetas seguidas saturaban a los abuelos
const POR_GRUPO = 5;
let mostradas = POR_GRUPO;

/** HU24 CA03: lo que la persona todavía no vio. Se quita al abrirla (CA04). */
function etiquetaNovedad() {
  return html`<span class="etiqueta etiqueta--novedad" data-hu="HU24">Novedad<span class="visualmente-oculto">: todavía no la abrió</span></span>`;
}

/**
 * Tarjeta de situación: toda la tarjeta lleva al detalle, pero el enlace es solo el título.
 * Tras las pruebas de usabilidad ("demasiadas etiquetas") lleva solo lo que ayuda a decidir qué abrir:
 * categoría, "Importante", "Novedad", quién y cuándo (HU17 CA02) y el estado general (HU33 CA05).
 * "Espera su respuesta" solo si le toca a quien mira; la revisión de cada persona, solo a quien la registró.
 * La descripción y "Pide respuesta" quedan en el detalle.
 */
export function tarjetaSituacion(s) {
  const autor = integrante(s.autor);
  const yoId = usuarioActivoId();
  const esMia = s.autor === yoId;
  return html`
    <li>
      <!-- El borde amarillo solo mientras siga abierta: una importante ya atendida no debe parecer urgente -->
      <article class="tarjeta-situacion ${esImportanteAbierta(s) ? 'tarjeta-situacion--importante' : ''}" data-hu="HU17 HU33">
        <div class="tarjeta-situacion__etiquetas">
          ${esNovedad(s) ? etiquetaNovedad() : ''}
          ${etiquetaCategoria(s.categoria)}
          ${s.importante ? etiquetaImportante() : ''}
        </div>
        <h3 class="tarjeta-situacion__titulo">
          <a href="#/situaciones/${s.id}">${s.titulo}</a>
        </h3>
        <p class="tarjeta-situacion__meta">
          ${avatar(autor)}
          <span>${esMia ? 'Usted' : autor?.nombre} · <time datetime="${iso(s.creadaEn)}">${fechaHumana(s.creadaEn)}</time></span>
        </p>
        ${estados(s, { conRevision: esMia && s.estado !== 'cerrada' })}
      </article>
    </li>`;
}

// --- Búsqueda por palabra (HU18) ---------------------------------------------------------
// Busca en el título, el motivo, la descripción, el curso y la versión escrita de la nota de voz,
// sin distinguir mayúsculas ni tildes (CA02). Se combina con el filtro de estado.

let busqueda = '';   // se recuerda al volver del detalle

const sinTildes = (texto) => String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function palabrasBuscadas() {
  return sinTildes(busqueda).split(/\s+/).filter(Boolean);
}

function coincide(s, palabras) {
  const texto = sinTildes([s.titulo, s.motivo, s.descripcion, s.curso, s.transcripcion].join(' '));
  return palabras.every((p) => texto.includes(p));
}

/** Las situaciones del filtro y la búsqueda. Con búsqueda, de la más reciente a la más antigua (CA03). */
function listaVisible(filtro) {
  const palabras = palabrasBuscadas();
  const lista = situacionesOrdenadas().filter(FILTROS[filtro].cumple);
  if (!palabras.length) return lista;
  return lista.filter((s) => coincide(s, palabras)).sort((a, b) => b.creadaEn.localeCompare(a.creadaEn));
}

function resultadosBusqueda(filtro) {
  const lista = listaVisible(filtro);
  const buscado = busqueda.trim();
  if (!lista.length) {
    return html`
      <div class="vacio vacio--simple" data-hu="HU18">
        <p>No encontramos «${buscado}»${filtro === 'todas' ? '' : ` entre las situaciones «${FILTROS[filtro].nombre}»`}. Pruebe con otra palabra.</p>
        <button type="button" class="boton boton--secundario" data-accion="limpiar-busqueda">${icono('list')}Ver todas</button>
      </div>`;
  }
  return html`
    <section class="grupo-situaciones" aria-labelledby="grupo-busqueda" data-hu="HU18">
      <h2 id="grupo-busqueda" class="grupo-situaciones__titulo">Resultados para «${buscado}», de la más reciente a la más antigua</h2>
      <ul class="lista-situaciones">${lista.map(tarjetaSituacion)}</ul>
    </section>`;
}

function resultados(filtro) {
  if (palabrasBuscadas().length) return resultadosBusqueda(filtro);
  const lista = situacionesOrdenadas().filter(FILTROS[filtro].cumple);

  if (!lista.length) {
    if (filtro === 'todas' && !puedeCerrar(usuarioActivo())) {
      return estadoVacio({
        titulo: 'Todavía no le enviaron situaciones',
        texto: `Cuando alguien de la familia le envíe algo sobre ${menor()}, aparecerá aquí y podrá responder.`,
        imagen: 'abuela-nieta-mesa.jpg',
        alt: 'Una abuela y su nieta conversan en la mesa de la casa',
      });
    }
    if (filtro === 'todas') {
      return estadoVacio({
        titulo: `Aquí verá lo que registre sobre ${menor()}`,
        texto: 'Empiece por lo que pasó hoy. Puede escribirlo o contarlo con su voz.',
        imagen: 'abuela-nieta-mesa.jpg',
        alt: 'Una abuela y su nieta conversan en la mesa de la casa',
        accion: { href: '#/situaciones/nueva', texto: 'Registrar situación' },
      });
    }
    return html`
      <div class="vacio vacio--simple">
        <p>${FILTROS[filtro].vacio}</p>
        <button type="button" class="boton boton--secundario" data-filtro="todas">${icono('list')}Ver todas</button>
      </div>`;
  }

  // Primero lo que le toca responder a quien mira (pruebas: no encontraban qué atender), luego las
  // importantes abiertas (HU15 CA05) y al final las demás. Cada grupo se muestra de 5 en 5 (HU17 CA04)
  const yoId = usuarioActivoId();
  const leToca = lista.filter((s) => esperaSuRespuesta(s, yoId) || leRespondieron(s, yoId));
  const resto = lista.filter((s) => !leToca.includes(s));
  const importantes = resto.filter(esImportanteAbierta);
  const demas = resto.filter((s) => !esImportanteAbierta(s));
  const hayPrimero = leToca.length || importantes.length;
  const todos = [
    { titulo: 'Le toca a usted', items: leToca, hu: 'HU38', clase: 'grupo-situaciones--le-toca' },
    { titulo: 'Importantes', items: importantes, hu: 'HU15' },
    { titulo: hayPrimero ? 'Las demás' : 'De la más reciente a la más antigua', items: demas, hu: 'HU17' },
  ];
  const grupos = todos.map((g) => ({ ...g, items: g.items.slice(0, mostradas) })).filter((g) => g.items.length);
  const visibles = grupos.flatMap((g) => g.items);
  // Cuántas se agregan con "Ver más": hasta 5 de cada grupo, y nunca un número negativo
  const quedan = (items) => Math.min(POR_GRUPO, Math.max(0, items.length - mostradas));
  const faltan = todos.reduce((suma, g) => suma + quedan(g.items), 0);

  return html`
    ${grupos.map((g, i) => html`
      <section class="grupo-situaciones ${g.clase ?? ''}" aria-labelledby="grupo-${i}" data-hu="${g.hu}">
        <h2 id="grupo-${i}" class="grupo-situaciones__titulo">${g.titulo}</h2>
        <ul class="lista-situaciones">${g.items.map(tarjetaSituacion)}</ul>
      </section>`)}
    <div class="ver-mas" data-hu="HU17">
      <p class="texto-suave">Se ${visibles.length === 1 ? 'muestra' : 'muestran'} ${visibles.length} de ${lista.length}.</p>
      ${faltan > 0 ? html`<button type="button" class="boton boton--secundario" data-accion="ver-mas">${icono('plus')}Ver ${faltan} más</button>` : ''}
    </div>`;
}

function textoResultado(filtro) {
  const n = listaVisible(filtro).length;
  const cuantas = n === 1 ? '1 situación' : `${n} situaciones`;
  if (palabrasBuscadas().length) {
    return n ? `Encontramos ${cuantas} con «${busqueda.trim()}».` : `No encontramos «${busqueda.trim()}». Pruebe con otra palabra.`;
  }
  return filtro === 'todas' ? `Se muestran todas: ${cuantas}.` : `${FILTROS[filtro].nombre}: ${cuantas}.`;
}

/** HU24 CA02 y CA05: cuántas novedades hay desde su última visita, o que no hay ninguna. */
function resumenNovedades() {
  const n = novedades().length;
  return html`
    <p class="resumen-novedades ${n ? 'resumen-novedades--hay' : ''}" data-hu="HU24">
      ${icono(n ? 'bell' : 'circle-check')}
      <span>${n
        ? html`<strong>${n} ${n === 1 ? 'novedad' : 'novedades'}</strong> desde su última visita. ${n === 1 ? 'Está marcada' : 'Están marcadas'} con «Novedad».`
        : 'No hay novedades desde su última visita.'}</span>
    </p>`;
}

function numerosFiltros(contenedor) {
  for (const b of contenedor.querySelectorAll('.filtro')) {
    b.querySelector('.filtro__numero').textContent = listaVisible(b.dataset.filtro).length;
  }
}

const botonBorrar = () => html`<button type="button" class="boton boton--fantasma" data-accion="limpiar-busqueda">${icono('x')}Borrar<span class="visualmente-oculto"> la búsqueda</span></button>`;

export function vistaSituaciones() {
  if (!FILTROS[filtroActual]) filtroActual = 'todas';

  return {
    titulo: 'Situaciones',
    seccion: 'situaciones',
    contenido: html`
      <div class="pantalla" data-hu="HU17">
        <div class="pantalla__cabecera pantalla__cabecera--accion">
          <div>
            <h1>Situaciones</h1>
            <p>Todo lo que pasa con ${menor()}, guardado en un solo lugar.</p>
          </div>
          <!-- En las pruebas buscaron aquí cómo registrar: el botón está donde lo buscan, con su nombre completo -->
          <a class="boton boton--secundario" href="#/situaciones/nueva" data-hu="HU09 HU10">${icono('plus')}Registrar situación</a>
        </div>

        ${resumenNovedades()}

        <search class="buscador" data-hu="HU18">
          <form class="campo" id="form-buscar" novalidate>
            <label for="buscar">Buscar una situación</label>
            <p class="campo__ayuda" id="buscar-ayuda">Escriba una palabra, como «fiebre» o «reunión».</p>
            <div class="buscador__fila">
              <span class="buscador__campo">
                ${icono('search')}
                <input type="search" id="buscar" name="buscar" class="entrada" autocomplete="off" enterkeyhint="search"
                  aria-describedby="buscar-ayuda" value="${busqueda}">
              </span>
              ${busqueda ? botonBorrar() : ''}
            </div>
          </form>
        </search>

        <div class="filtros" role="group" aria-label="Mostrar">
          ${Object.entries(FILTROS).map(([clave, f]) => html`
            <button type="button" class="filtro" data-filtro="${clave}" aria-pressed="${String(clave === filtroActual)}">
              ${f.nombre}
              <span class="filtro__numero">${listaVisible(clave).length}</span>
            </button>`)}
        </div>

        <div class="resultados" id="resultados">${resultados(filtroActual)}</div>
      </div>`,
    alMontar(contenedor) {
      const campoBuscar = contenedor.querySelector('#buscar');
      let esperaAnuncio = null;

      /** Vuelve a pintar los resultados sin tocar el campo: el foco y lo escrito siguen ahí. */
      const buscarAhora = () => {
        mostradas = POR_GRUPO;
        pintar(contenedor.querySelector('#resultados'), resultados(filtroActual));
        numerosFiltros(contenedor);
        const fila = contenedor.querySelector('.buscador__fila');
        const borrar = fila.querySelector('[data-accion="limpiar-busqueda"]');
        if (busqueda && !borrar) fila.insertAdjacentHTML('beforeend', String(botonBorrar()));
        if (!busqueda && borrar) borrar.remove();
        // Se anuncia cuando deja de escribir, no en cada letra (CA04: también cuando no hay resultados)
        clearTimeout(esperaAnuncio);
        esperaAnuncio = setTimeout(() => anunciar(textoResultado(filtroActual)), 700);
      };

      campoBuscar.addEventListener('input', () => {
        busqueda = campoBuscar.value;
        buscarAhora();
      });
      contenedor.querySelector('#form-buscar').addEventListener('submit', (evento) => {
        evento.preventDefault();
        clearTimeout(esperaAnuncio);
        anunciar(textoResultado(filtroActual));
      });

      contenedor.querySelector('.pantalla').addEventListener('click', (evento) => {
        if (evento.target.closest('[data-accion="limpiar-busqueda"]')) {
          busqueda = '';
          campoBuscar.value = '';
          filtroActual = 'todas';
          for (const b of contenedor.querySelectorAll('.filtro')) b.setAttribute('aria-pressed', String(b.dataset.filtro === 'todas'));
          buscarAhora();
          campoBuscar.focus();
          return;
        }
        if (evento.target.closest('[data-accion="ver-mas"]')) {
          const enlaces = () => [...contenedor.querySelectorAll('.tarjeta-situacion__titulo a')];
          const antes = new Set(enlaces().map((a) => a.getAttribute('href')));
          mostradas += POR_GRUPO;
          pintar(contenedor.querySelector('#resultados'), resultados(filtroActual));
          // El foco pasa a la primera de las nuevas, para seguir leyendo desde ahí
          enlaces().find((a) => !antes.has(a.getAttribute('href')))?.focus();
          anunciar(`Se agregaron más situaciones. ${textoResultado(filtroActual)}`);
          return;
        }
        const boton = evento.target.closest('[data-filtro]');
        if (!boton) return;
        mostradas = POR_GRUPO;
        filtroActual = boton.dataset.filtro;
        for (const b of contenedor.querySelectorAll('.filtro')) {
          b.setAttribute('aria-pressed', String(b.dataset.filtro === filtroActual));
        }
        pintar(contenedor.querySelector('#resultados'), resultados(filtroActual));
        // "Ver todas" desaparece al pintar: el foco pasa al filtro "Todas"
        if (!boton.classList.contains('filtro')) contenedor.querySelector('.filtro[data-filtro="todas"]').focus();
        anunciar(textoResultado(filtroActual));
      });
    },
  };
}

// ==========================================================================================
// SIT-02 · Registrar situación en 3 pasos (HU09, HU10, HU15, HU25)
// ==========================================================================================

const PASOS = ['Qué pasó', 'Cuéntelo', 'Revisar y enviar'];

const DESCRIPCION_CATEGORIA = {
  salud: 'Fiebre, golpes, citas o medicinas',
  colegio: 'Tareas, reuniones, notas o útiles',
  permiso: 'Salidas, cumpleaños o paseos',
  otro: 'Cualquier otra cosa de la casa',
};

// HU09 CA01 y CA05: el motivo se elige con un toque (nadie tiene que escribir); "Otro" deja escribirlo
const MOTIVOS = {
  salud: ['Fiebre', 'Golpe o caída', 'Cita médica'],
  colegio: ['Reunión', 'Tarea', 'Comunicado'],
  permiso: ['Salida', 'Cumpleaños', 'Paseo'],
  otro: ['Comida', 'Ánimo', 'Gastos'],
};

const MENSAJES = {
  categoria: 'Elija de qué trata para que la familia lo encuentre fácil.',
  motivo: 'Elija el motivo para que la familia sepa de qué se trata.',
  motivoOtro: 'Escriba el motivo en pocas palabras.',
  titulo: 'Escriba qué pasó para que la familia lo entienda.',
  nota: 'Grabe su nota de voz o escriba qué pasó, en pocas palabras.',
  fecha: 'Elija el día en que pasó.',
  fechaFutura: 'Ese día todavía no llega. Elija hoy o un día anterior.',
  destinatarios: 'Elija también a la mamá, el papá o quien cuida. Los familiares de apoyo no pueden ser los únicos en recibirla.',
};

// El borrador vive en memoria mientras dura el flujo: volver atrás, cambiar de categoría o
// salir a otra sección no borra lo escrito (heurística 3). Se borra al enviar o al cancelar.
let borrador = null;

function nuevoBorrador() {
  return {
    paso: 1,
    categoria: null,
    titulo: '',
    descripcion: '',
    importante: false,
    motivo: '',          // una de MOTIVOS o "otro"
    motivoOtro: '',
    fecha: diaLocal(),   // hoy por defecto
    curso: '',
    requiereRespuesta: false,
    enviadaA: destinatariosPorDefecto(),
    autor: usuarioActivoId(),
    tocados: new Set(),
    modo: 'escribir',      // "escribir" | "voz" (HU12): cambiar de modo no borra nada
    audio: null,           // { url, duracion } de la nota de voz
    transcripcion: '',     // versión escrita, editable (HU13)
    sinTexto: null,        // "fallo" | "no-disponible": por qué no hay versión escrita (HU13 CA05)
    avisoMicrofono: false, // no se pudo usar el micrófono: se ofrece escribir
  };
}

function hayAlgoEscrito() {
  return Boolean(borrador && (borrador.titulo.trim() || borrador.descripcion.trim() || borrador.motivoOtro.trim()
    || borrador.curso.trim() || borrador.audio || grabacion));
}

// --- Paso 1 · ¿Qué pasó? -------------------------------------------------------------------

function paso1() {
  return html`
    <fieldset class="campo campo--grupo" id="categoria" data-hu="HU09 HU10">
      <legend class="paso__titulo" id="paso-titulo" tabindex="-1">¿De qué trata?</legend>
      <p class="campo__ayuda ayuda-paso">Elija una opción. Podrá cambiarla después sin perder lo que escriba.</p>
      ${borrador.audio ? html`
        <p class="aviso aviso--info" data-hu="HU12">${icono('circle-check')}<span>Su nota de voz (${duracionTexto(borrador.audio.duracion)}) sigue guardada. Cambiar de opción no la borra.</span></p>` : ''}
      ${cajaError('categoria')}
      <div class="categorias">
        ${Object.entries(CATEGORIAS).map(([clave, c]) => html`
          <label class="opcion-categoria opcion-categoria--${clave}">
            <input type="radio" name="categoria" value="${clave}" ${borrador.categoria === clave ? 'checked' : ''}>
            <span class="opcion-categoria__caja">
              <span class="opcion-categoria__icono">${icono(c.icono)}</span>
              <span class="opcion-categoria__nombre">${c.nombre}</span>
              <span class="opcion-categoria__descripcion">${DESCRIPCION_CATEGORIA[clave]}</span>
            </span>
          </label>`)}
      </div>
    </fieldset>`;
}

// --- Paso 2 · Cuéntelo ---------------------------------------------------------------------

function textoMotivo(b = borrador) {
  return b.motivo === 'otro' ? b.motivoOtro.trim() : b.motivo;
}

function campoMotivo() {
  const opciones = MOTIVOS[borrador.categoria] ?? MOTIVOS.otro;
  // Si cambió la categoría y el motivo elegido ya no está entre sus opciones, pasa a "Otro" con su texto
  if (borrador.motivo && borrador.motivo !== 'otro' && !opciones.includes(borrador.motivo)) {
    borrador.motivoOtro = borrador.motivo;
    borrador.motivo = 'otro';
  }
  return html`
    <fieldset class="campo campo--grupo" id="motivo" data-hu="HU09">
      <legend>¿Cuál es el motivo?</legend>
      <p class="campo__ayuda ayuda-paso">Toque una opción. Si no está, elija «Otro» y escríbalo.</p>
      ${cajaError('motivo')}
      <div class="opciones-motivo">
        ${[...opciones, 'otro'].map((m) => html`
          <label class="opcion-persona opcion-motivo">
            <input type="radio" name="motivo" value="${m}" ${borrador.motivo === m ? 'checked' : ''}>
            <span>${m === 'otro' ? 'Otro' : m}</span>
          </label>`)}
      </div>
      <div class="campo" id="campo-motivo-otro" ${borrador.motivo === 'otro' ? '' : 'hidden'}>
        <label for="motivo-otro">Escriba el motivo</label>
        <input type="text" id="motivo-otro" name="motivoOtro" class="entrada" maxlength="60" autocomplete="off"
          aria-invalid="false" value="${borrador.motivoOtro}">
        ${cajaError('motivo-otro')}
      </div>
    </fieldset>`;
}

// --- Paso 2 · Nota de voz (HU12) y su versión escrita (HU13) ---------------------------------

// La grabación en curso vive fuera del borrador: no se puede copiar ni guardar
let grabacion = null;          // { detener, cancelar, inicio } mientras graba
let textoEnVivo = '';          // lo que se va entendiendo mientras habla
let reproductor = null;        // <audio> para "Escuchar" antes de guardar (CA03)
let guardandoNota = false;     // entre "Terminar de grabar" y la nota lista: se dice qué está pasando (heurística 1)

// Si sale del flujo (otra sección, Atrás del navegador), el micrófono se apaga
window.addEventListener('hashchange', () => {
  if (!location.hash.startsWith('#/situaciones/nueva')) cancelarGrabacion();
  editandoTexto = null;
});

function caminos() {
  const voz = puedeGrabar();
  return html`
    <div class="caminos" role="group" aria-label="Cómo quiere contarlo">
      <button type="button" class="camino" id="camino-escribir" data-modo="escribir" aria-pressed="${String(borrador.modo === 'escribir')}">
        ${icono('pencil')}<span class="camino__nombre">Escribir</span>
      </button>
      <button type="button" class="camino" id="camino-voz" data-modo="voz" data-hu="HU12"
        aria-pressed="${String(borrador.modo === 'voz')}" ${voz ? '' : html`aria-disabled="true" aria-describedby="voz-no-disponible"`}>
        ${icono('microphone')}<span class="camino__nombre">Grabar nota de voz</span>
      </button>
    </div>
    ${voz ? '' : html`<p class="campo__ayuda aviso-voz" id="voz-no-disponible">${icono('info-circle')} Su navegador no permite grabar notas de voz. Pruebe con Chrome o Edge, o escríbalo.</p>`}
    ${borrador.avisoMicrofono ? html`
      <div class="aviso aviso--alerta" id="aviso-microfono" role="alert">${icono('alert-circle')}<div><p>${mensajeErrorMicrofono()}</p><p class="texto-suave">Si quiere usar su voz, revise que el navegador tenga permiso para usar el micrófono.</p></div></div>` : ''}`;
}

function grabador() {
  const grabando = Boolean(grabacion) && !guardandoNota;
  const nota = borrador.audio;
  return html`
    <section class="grabador" id="grabador" aria-labelledby="grabador-titulo" data-hu="HU12 HU13">
      <h3 id="grabador-titulo" class="visualmente-oculto">Nota de voz</h3>
      ${!nota && !grabando ? html`
        <p class="campo__ayuda ayuda-paso" id="grabador-ayuda">Toque «Empezar a grabar», hable y toque «Terminar de grabar». Puede hablar hasta ${duracionHablada(MAX_SEGUNDOS)}. La primera vez, su navegador le pedirá permiso para usar el micrófono: toque «Permitir».</p>` : ''}

      ${guardandoNota ? html`
        <p class="grabador__estado" role="status">${icono('clock')}<span>Guardando su nota${puedeTranscribir() ? ' y pasándola a texto' : ''}… Espere un momento.</span></p>`
      : grabando ? html`
        <button type="button" class="grabador__boton grabador__boton--grabando" id="boton-grabar" data-accion="detener-grabacion">
          <span class="grabador__circulo">${icono('player-stop')}</span>
          <span class="grabador__texto">Terminar de grabar</span>
        </button>
        <p class="grabador__tiempo">
          <span class="grabador__punto" aria-hidden="true"></span>
          Grabando · <span id="grabador-tiempo">${duracionTexto((performance.now() - grabacion.inicio) / 1000)}</span> de ${duracionTexto(MAX_SEGUNDOS)}
        </p>
        <div class="grabador__nivel" aria-hidden="true"><span id="grabador-nivel"></span></div>
        ${puedeTranscribir() ? html`<p class="grabador__vivo" id="grabador-vivo">${textoEnVivo || 'Lo que diga aparecerá aquí por escrito. Si no aparece mientras habla, aparecerá al terminar.'}</p>` : ''}`
      : nota ? html`
        <p class="grabador__lista">${icono('circle-check')}<span>Nota de voz lista · <span class="visualmente-oculto">${duracionHablada(nota.duracion)}</span><span aria-hidden="true">${duracionTexto(nota.duracion)}</span></span></p>
        <div class="grupo-botones grabador__acciones">
          <button type="button" class="boton boton--secundario" id="boton-escuchar-nota" data-accion="escuchar-nota">${icono('player-play')}Escuchar</button>
          <button type="button" class="boton boton--secundario" id="boton-grabar" data-accion="grabar">${icono('refresh')}Grabar de nuevo</button>
          <button type="button" class="boton boton--fantasma boton--fantasma-peligro" data-accion="descartar-nota">${icono('trash')}Descartar</button>
        </div>`
      : html`
        <p class="grabador__estado" id="grabador-estado">${icono('info-circle')}<span>Todavía no está grabando. Toque el botón para empezar.</span></p>
        <button type="button" class="grabador__boton" id="boton-grabar" data-accion="grabar" aria-describedby="grabador-estado grabador-ayuda">
          <span class="grabador__circulo">${icono('microphone')}</span>
          <span class="grabador__texto">Empezar a grabar</span>
        </button>`}
      ${cajaError('boton-grabar')}

      ${nota && !grabando ? html`
        ${borrador.sinTexto ? html`
          <div class="aviso aviso--info" role="note">${icono('info-circle')}<div><p>${borrador.sinTexto === 'no-disponible'
            ? 'Su navegador no puede pasar la voz a texto (funciona en Chrome y Edge). Su nota quedó guardada; puede escribirla si quiere.'
            : 'No pudimos pasar su voz a texto. Su nota quedó guardada; puede escribirla si quiere.'}</p></div></div>` : ''}
        <div class="campo">
          <label for="transcripcion">Lo que dijo, por escrito <span class="campo__opcional">(puede corregirlo)</span></label>
          <p class="campo__ayuda" id="transcripcion-ayuda">${borrador.sinTexto ? 'Si quiere, escriba aquí lo que dice su nota.' : 'Revise que el texto diga lo que usted dijo.'}</p>
          <textarea id="transcripcion" name="transcripcion" class="entrada entrada--larga" rows="4" maxlength="2000"
            aria-describedby="transcripcion-ayuda">${borrador.transcripcion}</textarea>
          ${borrador.sinTexto === 'fallo' ? html`
            <p class="campo__ayuda">¿Prefiere no escribir? Toque «Dictar», diga otra vez lo que pasó y toque «Terminar».</p>
            <p><button type="button" class="boton boton--secundario" id="boton-dictar" data-accion="dictar">${dictado
              ? html`${icono('player-stop')}Terminar de dictar` : html`${icono('microphone')}Dictar`}</button></p>` : ''}
        </div>` : ''}
    </section>`;
}

function mostrarTiempo() {
  if (!grabacion) return;
  const tiempo = document.getElementById('grabador-tiempo');
  if (tiempo) tiempo.textContent = duracionTexto((performance.now() - grabacion.inicio) / 1000);
}

let reloj = 0;
let dictado = null;   // { detener } mientras se dicta el texto de una nota sin transcripción

/** HU13 CA05: la nota quedó sin texto; se dice otra vez y solo se pasa a texto (sin grabar). */
function alternarDictado() {
  if (dictado) { dictado.detener(); return; }
  const campo = document.getElementById('transcripcion');
  const antes = campo.value.trim();
  const unir = (texto) => [antes, texto].filter(Boolean).join(' ');
  dictado = dictar({
    alTexto: (texto) => { campo.value = unir(texto); },
    alTerminar: (texto) => {
      dictado = null;
      if (!borrador) return;
      borrador.transcripcion = unir(texto);
      refrescar();
      document.getElementById('transcripcion')?.focus();
      anunciar(texto ? 'Listo. Revise que el texto diga lo que usted dijo.' : 'No se entendió. Puede intentarlo otra vez o escribirlo.');
    },
  });
  pintar(document.getElementById('boton-dictar'), html`${icono('player-stop')}Terminar de dictar`);
  anunciar('Hable ahora. Cuando termine, toque «Terminar de dictar».');
}

async function grabar() {
  detenerReproductor();
  detenerLectura();
  try {
    grabacion = await empezarGrabacion({
      alNivel: (nivel) => {
        const barra = document.getElementById('grabador-nivel');
        if (barra) barra.style.transform = `scaleX(${nivel.toFixed(2)})`;
      },
      alTexto: (texto) => {
        textoEnVivo = texto;
        const vivo = document.getElementById('grabador-vivo');
        if (vivo) vivo.textContent = texto;
      },
      alTerminar: terminarGrabacion,
    });
  } catch {
    // Sin micrófono o sin permiso: se pasa a escribir, con el foco en "Escribir" (heurística 9)
    grabacion = null;
    borrador.modo = 'escribir';
    borrador.avisoMicrofono = true;
    refrescar();
    document.getElementById('camino-escribir')?.focus();
    anunciar(mensajeErrorMicrofono());
    return;
  }
  textoEnVivo = '';
  borrador.avisoMicrofono = false;
  refrescar();
  document.getElementById('boton-grabar')?.focus();
  anunciar('Grabando. Cuando termine, toque «Terminar de grabar».');
  reloj = setInterval(mostrarTiempo, 500);
}

function terminarGrabacion({ url, duracion, transcripcion, sinTexto, porTiempo }) {
  clearInterval(reloj);
  grabacion = null;
  guardandoNota = false;
  if (!borrador) return;
  if (duracion < MIN_SEGUNDOS) {
    refrescar();
    const boton = document.getElementById('boton-grabar');
    mostrarError(boton, 'La nota quedó muy corta. Grábela de nuevo, por favor.', { anunciarlo: true });
    boton?.focus();
    return;
  }
  // Grabar de nuevo reemplaza la nota anterior solo cuando la nueva ya está lista (CA04)
  borrador.audio = { url, duracion };
  borrador.transcripcion = transcripcion ?? '';
  borrador.sinTexto = sinTexto;
  refrescar();
  document.getElementById('boton-escuchar-nota')?.focus();
  const inicio = porTiempo ? `Llegó a los ${duracionHablada(MAX_SEGUNDOS)}. ` : '';
  anunciar(`${inicio}Su nota de voz quedó lista. Puede escucharla, grabarla de nuevo o seguir.`);
}

function detenerGrabacion() {
  if (!grabacion) return;
  clearInterval(reloj);
  guardandoNota = true;
  refrescar();
  grabacion.detener();
  anunciar('Guardando su nota…');
}

/** Al salir del flujo o cambiar de pantalla, el micrófono se apaga y no se guarda nada a medias. */
function cancelarGrabacion() {
  clearInterval(reloj);
  dictado?.detener();
  grabacion?.cancelar();
  grabacion = null;
  guardandoNota = false;
  detenerReproductor();
}

function detenerReproductor() {
  reproductor?.pause();
  reproductor = null;
}

function escucharNota(boton) {
  if (reproductor && !reproductor.paused) {
    detenerReproductor();
    pintar(boton, html`${icono('player-play')}Escuchar`);
    return;
  }
  detenerLectura();
  reproductor = new Audio(borrador.audio.url);
  reproductor.addEventListener('ended', () => {
    reproductor = null;
    const b = document.getElementById('boton-escuchar-nota');
    if (b) pintar(b, html`${icono('player-play')}Escuchar`);
  });
  reproductor.play().catch(() => avisar('No pudimos reproducir la nota en este navegador.', { icono: 'alert-circle' }));
  pintar(boton, html`${icono('player-pause')}Pausar`);
}

async function descartarNota() {
  detenerReproductor();
  const si = await confirmar({
    titulo: '¿Descartar la nota de voz?',
    texto: 'La grabación y su texto se borrarán. Lo demás que escribió se mantiene.',
    accion: 'Sí, descartar',
    peligro: true,
  });
  if (!si) return;
  borrador.audio = null;
  borrador.transcripcion = '';
  borrador.sinTexto = null;
  refrescar();
  document.getElementById('boton-grabar')?.focus();
  avisar('Listo. Se descartó la nota de voz.', { icono: 'trash' });
}

/** Si no escribió un título, se usa el comienzo de lo que dijo (HU12 escenario 3: nadie tiene que escribir). */
function tituloDelBorrador() {
  const escrito = borrador.titulo.trim();
  if (escrito || !borrador.audio) return escrito;
  const primera = enFrases(borrador.transcripcion)[0] ?? '';
  if (primera) return primera.length > 80 ? `${primera.slice(0, 77).trimEnd()}…` : primera.replace(/[.]$/, '');
  return `Nota de voz: ${textoMotivo()}`;
}

function paso2() {
  const destino = listaNombres(borrador.enviadaA.map(nombre)) || 'su familia';
  return html`
    <div class="paso__cuerpo">
      <h2 class="paso__titulo" id="paso-titulo" tabindex="-1">Cuéntelo</h2>

      ${caminos()}

      ${borrador.modo === 'voz' ? grabador() : ''}

      ${campoMotivo()}

      <div class="campo">
        <label for="titulo">¿Qué pasó, en pocas palabras?${borrador.modo === 'voz' ? html` <span class="campo__opcional">(si quiere)</span>` : ''}</label>
        <p class="campo__ayuda ayuda-paso" id="titulo-ayuda">${borrador.modo === 'voz'
          ? 'Si no lo escribe, usaremos el comienzo de su nota de voz.'
          : `Por ejemplo: «${menor()} tiene fiebre desde la tarde».`}</p>
        <input type="text" id="titulo" name="titulo" class="entrada" maxlength="120" ${borrador.modo === 'voz' ? '' : 'required'}
          autocomplete="off" aria-describedby="titulo-ayuda" aria-invalid="false" value="${borrador.titulo}">
        ${cajaError('titulo')}
      </div>

      ${borrador.modo === 'escribir' ? html`
        <div class="campo">
          <label for="descripcion">Cuéntelo con más detalle <span class="campo__opcional">(si quiere)</span></label>
          <p class="campo__ayuda ayuda-paso" id="descripcion-ayuda">Qué hizo usted, qué necesita saber ${destino} o qué hay que decidir.</p>
          <textarea id="descripcion" name="descripcion" class="entrada entrada--larga" maxlength="1000" rows="5"
            aria-describedby="descripcion-ayuda">${borrador.descripcion}</textarea>
        </div>
        ${borrador.audio ? html`
          <p class="aviso aviso--info" data-hu="HU12">${icono('microphone')}<span>Su nota de voz (${duracionTexto(borrador.audio.duracion)}) se mantiene. Para escucharla o cambiarla, toque «Grabar nota de voz».</span></p>` : ''}` : ''}

      ${borrador.categoria === 'colegio' ? html`
        <div class="campo" data-hu="HU10">
          <label for="curso">Curso o actividad <span class="campo__opcional">(si quiere)</span></label>
          <p class="campo__ayuda ayuda-paso" id="curso-ayuda">Por ejemplo: «Matemática» o «Educación física».</p>
          <input type="text" id="curso" name="curso" class="entrada" maxlength="80" autocomplete="off"
            aria-describedby="curso-ayuda" value="${borrador.curso}">
        </div>` : ''}

      <div class="campo campo--corto" data-hu="HU09 HU10">
        <label for="fecha">¿Qué día pasó?</label>
        <p class="campo__ayuda ayuda-paso" id="fecha-ayuda">Ya está puesto el día de hoy. Cámbielo solo si fue otro día.</p>
        <input type="date" id="fecha" name="fecha" class="entrada" required aria-describedby="fecha-ayuda"
          aria-invalid="false" max="${diaLocal()}" value="${borrador.fecha}">
        ${cajaError('fecha')}
      </div>

      <div class="tarjeta tarjeta--apoyo campo-importante" data-hu="HU15 HU10">
        <label class="interruptor">
          <span>
            ${icono('star')} Es importante
            <span class="interruptor__estado" id="importante-ayuda">Márquelo si ${destino} debe enterarse pronto. Se verá con una estrella y primero en su lista.</span>
          </span>
          <input type="checkbox" role="switch" id="importante" name="importante" aria-describedby="importante-ayuda" ${borrador.importante ? 'checked' : ''}>
        </label>
        <label class="interruptor" data-hu="HU10">
          <span>
            ${icono('message')} Necesito que me respondan
            <span class="interruptor__estado" id="requiere-ayuda">${destino} verá que usted espera su respuesta.</span>
          </span>
          <input type="checkbox" role="switch" id="requiere-respuesta" name="requiereRespuesta" aria-describedby="requiere-ayuda" ${borrador.requiereRespuesta ? 'checked' : ''}>
        </label>
      </div>
    </div>`;
}

// --- Paso 3 · Revisar y enviar ---------------------------------------------------------------

function paso3() {
  const c = CATEGORIAS[borrador.categoria];
  const apoyos = destinatariosPosibles(borrador.autor).filter((p) => p.rol === 'apoyo');
  return html`
    <div class="paso__cuerpo">
      <h2 class="paso__titulo" id="paso-titulo" tabindex="-1">Revise antes de enviar</h2>
      <p class="campo__ayuda ayuda-paso">Si algo no está bien, toque «Cambiar». No se borra nada de lo que escribió.</p>

      <dl class="resumen">
        <div class="resumen__fila">
          <dt>De qué trata</dt>
          <dd>${etiquetaCategoria(borrador.categoria)}</dd>
          <dd class="resumen__accion"><button type="button" class="boton boton--fantasma" data-ir-paso="1">${icono('pencil')}Cambiar<span class="visualmente-oculto"> de qué trata (${c.nombre})</span></button></dd>
        </div>
        <div class="resumen__fila">
          <dt>Motivo</dt>
          <dd>${textoMotivo()}${borrador.curso.trim() ? ` · ${borrador.curso.trim()}` : ''}</dd>
          <dd class="resumen__accion"><button type="button" class="boton boton--fantasma" data-ir-paso="2" data-enfocar="motivo">${icono('pencil')}Cambiar<span class="visualmente-oculto"> el motivo</span></button></dd>
        </div>
        <div class="resumen__fila">
          <dt>Qué pasó</dt>
          <dd>
            <p class="resumen__titulo">${tituloDelBorrador()}</p>
            ${borrador.descripcion ? html`<p class="resumen__texto">${borrador.descripcion}</p>` : ''}
            ${borrador.audio ? html`
              <p class="resumen__texto" data-hu="HU12">${icono('microphone')} Nota de voz · ${duracionTexto(borrador.audio.duracion)}</p>
              ${borrador.transcripcion.trim() ? html`<p class="resumen__texto">«${borrador.transcripcion.trim()}»</p>` : ''}` : ''}
            <p class="resumen__texto">${fechaDelDia(borrador.fecha)}</p>
          </dd>
          <dd class="resumen__accion"><button type="button" class="boton boton--fantasma" data-ir-paso="2" data-enfocar="titulo">${icono('pencil')}Cambiar<span class="visualmente-oculto"> qué pasó</span></button></dd>
        </div>
        <div class="resumen__fila">
          <dt>Importante y respuesta</dt>
          <dd class="estados">
            ${borrador.importante ? etiquetaImportante() : html`<span>No es importante.</span>`}
            ${borrador.requiereRespuesta ? etiquetaPideRespuesta() : html`<span>No pide respuesta.</span>`}
          </dd>
          <dd class="resumen__accion"><button type="button" class="boton boton--fantasma" data-ir-paso="2" data-enfocar="importante">${icono('pencil')}Cambiar<span class="visualmente-oculto"> si es importante</span></button></dd>
        </div>
      </dl>

      <fieldset class="campo campo--grupo" id="destinatarios" data-hu="HU25">
        <legend>¿Quién debe enterarse?</legend>
        <p class="campo__ayuda ayuda-paso">Le llegará en AYLLU y usted verá cuando la revise.</p>
        ${cajaError('destinatarios')}
        <div class="opciones-persona__lista">
          ${destinatariosPosibles(borrador.autor).filter((p) => p.rol !== 'apoyo').map((p) => html`
            <label class="opcion-persona">
              <input type="checkbox" name="destinatario" value="${p.id}" ${borrador.enviadaA.includes(p.id) ? 'checked' : ''}>
              ${avatar(p)}
              <span class="opcion-persona__texto">
                <strong>${p.nombre}</strong>
                <span class="opcion-persona__rol">${rolCorto(p)}</span>
              </span>
            </label>`)}
        </div>
      </fieldset>
      ${apoyos.length ? html`
        <fieldset class="campo campo--grupo" id="apoyo" data-hu="HU25">
          <legend>¿Quiere que ${listaNombres(apoyos.map((p) => p.nombre))} también la ${apoyos.length > 1 ? 'vean' : 'vea'}? <span class="campo__opcional">(si quiere)</span></legend>
          <p class="campo__ayuda ayuda-paso">Solo verá esta situación. Lo que puede hacer en la familia no cambia.</p>
          <div class="opciones-persona__lista">
            ${apoyos.map((p) => html`
              <label class="opcion-persona">
                <input type="checkbox" name="destinatario" value="${p.id}" ${borrador.enviadaA.includes(p.id) ? 'checked' : ''}>
                ${avatar(p)}
                <span class="opcion-persona__texto">
                  <strong>${p.nombre}</strong>
                  <span class="opcion-persona__rol">${rolCorto(p)}</span>
                </span>
              </label>`)}
          </div>
        </fieldset>` : ''}
    </div>`;
}

function rolCorto(p) {
  return { abuela: 'Abuela', abuelo: 'Abuelo', padre: 'Papá', madre: 'Mamá', apoyo: 'Familiar de apoyo' }[p.rol] ?? '';
}

function textoEnviar() {
  const nombres = borrador.enviadaA.map(nombre);
  return nombres.length ? `Enviar a ${listaNombres(nombres)}` : 'Enviar';
}

// --- Validación por paso --------------------------------------------------------------------

/** Devuelve el primer control con error (o null). Muestra todos los errores del paso. */
function validarPaso(form) {
  const errores = [];
  if (borrador.paso === 1 && !borrador.categoria) {
    errores.push(form.querySelector('#categoria'));
    mostrarError(errores.at(-1), MENSAJES.categoria);
  }
  if (borrador.paso === 2) {
    if (!borrador.motivo) {
      errores.push(form.querySelector('#motivo'));
      mostrarError(errores.at(-1), MENSAJES.motivo);
    } else if (borrador.motivo === 'otro' && !borrador.motivoOtro.trim()) {
      errores.push(form.querySelector('#motivo-otro'));
      mostrarError(errores.at(-1), MENSAJES.motivoOtro);
    }
    if (!borrador.titulo.trim() && !borrador.audio) {
      // Con voz basta la nota (HU12 escenario 3); sin ella, hace falta el título
      if (borrador.modo === 'voz') {
        errores.push(form.querySelector('#boton-grabar'));
        mostrarError(errores.at(-1), MENSAJES.nota);
      } else {
        errores.push(form.querySelector('#titulo'));
        mostrarError(errores.at(-1), MENSAJES.titulo);
      }
    }
    if (!borrador.fecha || borrador.fecha > diaLocal()) {
      errores.push(form.querySelector('#fecha'));
      mostrarError(errores.at(-1), borrador.fecha ? MENSAJES.fechaFutura : MENSAJES.fecha);
    }
  }
  if (borrador.paso === 3 && !borrador.enviadaA.some((id) => integrante(id)?.rol !== 'apoyo')) {
    errores.push(form.querySelector('#destinatarios'));
    mostrarError(errores.at(-1), MENSAJES.destinatarios);
  }
  return errores[0] ?? null;
}

/** En un grupo de opciones, el foco va a la opción marcada o a la primera; el lector lee la leyenda. */
function enfocarControl(control) {
  const destino = control.matches('fieldset')
    ? control.querySelector('input:checked') ?? control.querySelector('input')
    : control;
  destino?.focus();
}

// --- Navegación entre pasos -----------------------------------------------------------------

function irAPaso(paso, { enfocar } = {}) {
  borrador.paso = paso;
  refrescar();
  window.scrollTo({ top: 0 });
  const destino = (enfocar && document.getElementById(enfocar)) || document.getElementById('paso-titulo');
  if (destino) enfocarControl(destino);
  if (!enfocar) anunciar(`Paso ${paso} de 3: ${PASOS[paso - 1]}.`);
}

async function cancelar() {
  if (hayAlgoEscrito()) {
    const salir = await confirmar({
      titulo: '¿Salir sin enviar?',
      texto: 'Lo que escribió no se guardará y su familia no recibirá esta situación.',
      accion: 'Sí, salir sin enviar',
      peligro: true,
    });
    if (!salir) return;
  }
  cancelarGrabacion();
  borrador = null;
  location.hash = '#/situaciones';
}

function enviar() {
  const { id, guardado } = registrarSituacion({
    categoria: borrador.categoria,
    titulo: tituloDelBorrador(),
    descripcion: borrador.descripcion,
    audio: borrador.audio,
    transcripcion: borrador.audio ? borrador.transcripcion : null,
    importante: borrador.importante,
    enviadaA: borrador.enviadaA,
    motivo: textoMotivo(),
    fecha: borrador.fecha,
    curso: borrador.curso,
    requiereRespuesta: borrador.requiereRespuesta,
  });
  const nombres = listaNombres(borrador.enviadaA.map(nombre));
  const varios = borrador.enviadaA.length > 1;
  const conNota = Boolean(borrador.audio);
  detenerReproductor();
  borrador = null;
  location.hash = `#/situaciones/${id}`;
  if (guardado) {
    avisar(`Listo. ${nombres} recibirá${varios ? 'n' : ''} la situación y usted verá cuando la ${varios ? 'revisen' : 'revise'}.`);
  } else if (conNota) {
    avisar('La nota de voz es muy larga para esta demostración y no se pudo guardar. Pruebe con una más corta.', { icono: 'alert-circle' });
  } else {
    avisar('La situación se envió, pero este navegador no pudo guardarla. Si cierra la página, puede perderse.', { icono: 'alert-circle' });
  }
}

// --- Vista -----------------------------------------------------------------------------------

export function vistaRegistrar({ query }) {
  // Si la persona cambió con "Ver como", el borrador anterior no es suyo: empieza de nuevo
  if (!borrador || borrador.autor !== usuarioActivoId()) borrador = nuevoBorrador();

  // Acceso directo desde Inicio: #/situaciones/nueva?categoria=salud → directo a "Cuéntelo"
  // Se aplica una sola vez por enlace (al volver a pintar no debe regresar al paso 2)
  // y nunca pisa una categoría elegida si ya hay algo escrito.
  const categoriaPedida = query.get('categoria');
  if (CATEGORIAS[categoriaPedida] && borrador.categoriaAplicada !== categoriaPedida
      && (!borrador.categoria || !hayAlgoEscrito())) {
    borrador.categoria = categoriaPedida;
    borrador.categoriaAplicada = categoriaPedida;
    borrador.paso = 2;
  }

  // Acceso directo "Contarlo con mi voz" (Inicio): #/situaciones/nueva?modo=voz
  if (query.get('modo') === 'voz' && !borrador.modoAplicado && puedeGrabar()) {
    borrador.modo = 'voz';
    borrador.modoAplicado = true;
  }

  const paso = borrador.paso;
  const cuerpo = [paso1, paso2, paso3][paso - 1]();

  return {
    titulo: `Registrar situación · Paso ${paso} de 3`,
    seccion: 'situaciones',
    flujo: 'registrar',
    contenido: html`
      <div class="pantalla pantalla--flujo" data-hu="HU09 HU10 HU15 HU25">
        <div class="pantalla__cabecera">
          <h1>Registrar situación</h1>
          ${indicadorPasos(paso, PASOS)}
        </div>

        <form class="flujo" id="flujo-registrar" novalidate>
          ${cuerpo}

          ${paso === 3 ? html`
            <!-- En las pruebas dudaban si enviar también guardaba, o si guardar avisaba: se dicen las dos cosas -->
            <p class="aviso aviso--info">${icono('info-circle')}<span>Al enviar, la situación queda guardada en «Situaciones» y le llega un aviso a quien marcó.</span></p>` : ''}

          <div class="flujo__acciones">
            <div class="flujo__secundarias">
              ${paso > 1
                ? html`<button type="button" class="boton boton--secundario" data-accion="atras">${icono('arrow-left')}Atrás</button>`
                : ''}
              <button type="button" class="boton boton--fantasma" data-accion="cancelar">${icono('x')}Cancelar</button>
            </div>
            <button type="submit" class="boton boton--primario" id="boton-paso">
              ${paso < 3 ? html`Siguiente${icono('arrow-left', 'icono--girado')}` : html`${icono('send')}<span id="texto-enviar">${textoEnviar()}</span>`}
            </button>
          </div>
        </form>
      </div>`,

    alMontar(contenedor) {
      const form = contenedor.querySelector('#flujo-registrar');

      form.addEventListener('submit', (evento) => {
        evento.preventDefault();
        if (grabacion) {
          // Mientras graba, primero hay que terminar la nota
          document.getElementById('boton-grabar')?.focus();
          anunciar('Primero toque «Terminar de grabar» para terminar la nota de voz.');
          return;
        }
        const conError = validarPaso(form);
        if (conError) {
          enfocarControl(conError);
          return;
        }
        if (borrador.paso < 3) irAPaso(borrador.paso + 1);
        else enviar();
      });

      form.addEventListener('click', (evento) => {
        const boton = evento.target.closest('button');
        if (!boton) return;
        if (boton.getAttribute('aria-disabled') === 'true') {
          evento.preventDefault();
          return;
        }
        if (boton.dataset.modo) {
          // Escribir o grabar: cambiar de modo no borra lo escrito ni la nota (heurística 3)
          if (grabacion) return;
          detenerReproductor();
          borrador.modo = boton.dataset.modo;
          borrador.avisoMicrofono = false;
          refrescar();
          document.getElementById(borrador.modo === 'voz' ? 'boton-grabar' : 'camino-escribir')?.focus();
          return;
        }
        if (boton.dataset.accion === 'grabar') grabar();
        else if (boton.dataset.accion === 'detener-grabacion') detenerGrabacion();
        else if (boton.dataset.accion === 'escuchar-nota') escucharNota(boton);
        else if (boton.dataset.accion === 'dictar') alternarDictado();
        else if (boton.dataset.accion === 'descartar-nota') descartarNota();
        else if (boton.dataset.accion === 'atras') { cancelarGrabacion(); irAPaso(borrador.paso - 1); }
        else if (boton.dataset.accion === 'cancelar') cancelar();
        else if (boton.dataset.irPaso) irAPaso(Number(boton.dataset.irPaso), { enfocar: boton.dataset.enfocar });
      });

      // Lo escrito se guarda en el borrador en cada tecla (nada se pierde al cambiar de paso)
      form.addEventListener('input', (evento) => {
        const campo = evento.target;
        if (campo.name === 'motivoOtro' || campo.name === 'curso') {
          borrador[campo.name] = campo.value;
          if (campo.value.trim() && campo.getAttribute('aria-invalid') === 'true') limpiarError(campo);
        }
        if (campo.name === 'transcripcion') borrador.transcripcion = campo.value;
        if (campo.name === 'titulo' || campo.name === 'descripcion') {
          borrador[campo.name] = campo.value;
          borrador.tocados.add(campo.name);
          // Mientras escribe no aparecen errores nuevos, pero uno ya mostrado se quita al corregirlo
          if (campo.name === 'titulo' && campo.value.trim() && campo.getAttribute('aria-invalid') === 'true') limpiarError(campo);
        }
      });

      form.addEventListener('change', (evento) => {
        const campo = evento.target;
        if (campo.name === 'categoria') {
          borrador.categoria = campo.value;
          limpiarError(form.querySelector('#categoria'));
        } else if (campo.name === 'motivo') {
          borrador.motivo = campo.value;
          limpiarError(form.querySelector('#motivo'));
          const otro = form.querySelector('#campo-motivo-otro');
          otro.hidden = campo.value !== 'otro';
          if (!otro.hidden) form.querySelector('#motivo-otro').focus();
        } else if (campo.name === 'fecha') {
          borrador.fecha = campo.value;
          if (campo.value && campo.value <= diaLocal()) limpiarError(campo);
        } else if (campo.name === 'requiereRespuesta') {
          borrador.requiereRespuesta = campo.checked;
        } else if (campo.name === 'importante') {
          borrador.importante = campo.checked;
        } else if (campo.name === 'destinatario') {
          borrador.enviadaA = [...form.querySelectorAll('input[name="destinatario"]:checked')].map((i) => i.value);
          if (borrador.enviadaA.some((id) => integrante(id)?.rol !== 'apoyo')) limpiarError(form.querySelector('#destinatarios'));
          const texto = form.querySelector('#texto-enviar');
          if (texto) texto.textContent = textoEnviar();
        }
      });

      // Validar al salir del campo, no mientras se escribe (heurística 5)
      form.querySelector('#titulo')?.addEventListener('blur', (evento) => {
        if (borrador.modo === 'escribir' && borrador.tocados.has('titulo') && !evento.target.value.trim()) {
          mostrarError(evento.target, MENSAJES.titulo, { anunciarlo: true });
        }
      });
    },
  };
}

// ==========================================================================================
// SIT-03 · Detalle de situación con el hilo (versión base)
// ==========================================================================================

const NOMBRE_CAMPO = { titulo: 'el título', motivo: 'el motivo', descripcion: 'la descripción', curso: 'el curso o actividad', fecha: 'el día en que pasó' };

/** "titulo,descripcion" → "el título y la descripción" (HU16 CA03). */
function queCorrigio(que) {
  const campos = String(que ?? '').split(',').filter((c) => NOMBRE_CAMPO[c]);
  return campos.length ? listaNombres(campos.map((c) => NOMBRE_CAMPO[c])) : 'la situación';
}

/** Qué dice cada evento del hilo: quién, qué y (aparte) cuándo. */
export function textoEvento(e, s) {
  const quien = nombre(e.autor);
  switch (e.tipo) {
    case 'registrada': return `Registrada por ${quien}`;
    case 'enviada': return `${quien} la envió a ${listaNombres((e.a ?? s.enviadaA).map(nombre))}`;
    case 'revisada': return `${quien} la vio`;
    case 'respuesta': return `${quien} respondió`;
    case 'decision': return `${quien} registró una decisión${e.pideOpinion ? ' y pidió opinión' : ''}`;
    case 'cerrada': return `${quien} la cerró`;
    case 'corregida': return e.que === 'transcripcion' ? `${quien} corrigió el texto de la nota de voz` : `${quien} corrigió ${queCorrigio(e.que)}`;
    case 'importante': return e.marca ? `${quien} la marcó como importante` : `${quien} le quitó la marca de importante`;
    case 'reabierta': return `${quien} la volvió a abrir`;
    default: return quien;
  }
}

/**
 * Lo que falta, como nodos punteados al final del hilo (heurística 1).
 * Por cada destinatario: si todavía no la vio, o si la vio y falta su respuesta.
 */
function pendientes(s, yoId) {
  if (s.estado === 'cerrada') return [];
  const lista = [];
  if (!s.enviadaA.length) lista.push('Enviar a la familia');
  for (const id of s.enviadaA) {
    if (respondio(s, id) || opinionPendiente(s, id)) continue;  // la opinión pedida reemplaza a la respuesta
    if (id === yoId) lista.push('Su respuesta');
    else if (!s.revisadaPor?.[id]) lista.push(`${nombre(id)} todavía no la ha visto`);
    else lista.push(`Respuesta de ${nombre(id)}`);
  }
  for (const id of s.enviadaA) {
    if (opinionPendiente(s, id)) lista.push(id === yoId ? 'Su opinión sobre la decisión' : `Opinión de ${nombre(id)} sobre la decisión`);
  }
  if (puedeDecidir(integrante(s.autor)) && !ultimaDecision(s)) lista.push(`Decisión de ${nombre(s.autor)}`);
  lista.push('Cerrarla cuando quede atendida');
  return lista;
}

// El hilo se "dibuja" solo la primera vez que se abre cada situación en esta pestaña
const hilosDibujados = new Set();

function hilo(s, yoId) {
  const dibujar = !hilosDibujados.has(s.id);
  hilosDibujados.add(s.id);
  const eventos = [...s.eventos].sort((a, b) => a.fecha.localeCompare(b.fecha));
  // HU33 CA02: el evento que cambió el estado general lo dice, con su fecha y autor
  const cambios = new Map(cambiosDeEstado(s).map((c) => [c.evento, c.estado]));

  return html`
    <ol class="hilo ${dibujar ? 'hilo--dibujar' : ''}" aria-label="Lo que pasó con esta situación" data-hu="HU29 HU33">
      ${eventos.map((e, i) => html`
        <li class="hilo__paso" style="--hebra: var(--${integrante(e.autor)?.color ?? 'ink'}); --orden: ${i}"
          ${i === eventos.length - 1 ? html`id="ultimo-evento" tabindex="-1"` : ''}>
          <span class="hilo__nodo" aria-hidden="true"></span>
          <p class="hilo__que"><strong>${textoEvento(e, s)}</strong> · <time datetime="${iso(e.fecha)}">${fechaHumana(e.fecha)}</time></p>
          ${cambios.has(e) ? html`<p class="hilo__estado" data-hu="HU33">Estado: <strong>${ESTADOS_GENERALES[cambios.get(e)]}</strong></p>` : ''}
          ${e.texto ? html`<blockquote class="hilo__texto">${e.texto}</blockquote>` : ''}
        </li>`)}
      ${pendientes(s, yoId).map((texto, i) => html`
        <li class="hilo__paso hilo__paso--pendiente" style="--orden: ${eventos.length + i}">
          <span class="hilo__nodo" aria-hidden="true"></span>
          <p class="hilo__que">${texto}<span class="visualmente-oculto"> (pendiente)</span></p>
        </li>`)}
    </ol>`;
}

// --- Acciones del detalle: una sola primaria, la que sigue en el hilo para quien mira (D3) ---

// Lo que se escribe en la respuesta sobrevive si la pantalla se vuelve a pintar (otra pestaña)
const borradoresRespuesta = {};

function formularioOpinion(s, decision) {
  const autor = nombre(decision.autor);
  return html`
    <section class="tarjeta tarjeta--protagonista responder" aria-labelledby="titulo-responder" data-hu="HU28">
      <h2 id="titulo-responder" class="titulo-chico">${autor} espera su opinión sobre esta decisión</h2>
      <div class="aviso aviso--info" role="note">
        ${icono('info-circle')}
        <div>
          <p><strong>${autor} decidió · ${fechaHumana(decision.fecha)}</strong></p>
          <p>«${decision.texto}»</p>
        </div>
      </div>
      <div class="grupo-botones">
        <button type="button" class="boton boton--primario" data-accion="de-acuerdo">${icono('check')}Estoy de acuerdo</button>
      </div>
      <form class="campo" id="form-responder" novalidate>
        <label for="respuesta">O escriba su comentario</label>
        <textarea id="respuesta" name="respuesta" class="entrada entrada--larga" rows="3" maxlength="1000"
          aria-invalid="false">${borradoresRespuesta[s.id] ?? ''}</textarea>
        ${cajaError('respuesta')}
        <div class="grupo-botones">
          <button type="submit" class="boton boton--secundario">${icono('send')}Enviar comentario</button>
        </div>
      </form>
    </section>`;
}

function formularioRespuesta(s, yo, { primaria }) {
  const pedida = opinionPendiente(s, yo.id);
  if (pedida) return formularioOpinion(s, pedida);
  const autor = nombre(s.autor);
  const decision = [...s.eventos].reverse().find((e) => e.tipo === 'decision' && e.autor !== yo.id);
  const yaRespondi = respondio(s, yo.id);
  const etiqueta = decision ? 'Dejar una observación' : yaRespondi ? 'Agregar algo a su respuesta' : 'Su respuesta';
  const textoBoton = decision ? 'Enviar observación' : 'Enviar respuesta';
  const titulo = decision ? `${nombre(decision.autor)} ya la atendió` : yaRespondi ? 'Usted ya respondió' : `Responder a ${autor}`;
  // Pruebas (padres): pidieron un "Enterado / Gracias" de un toque cuando ya está resuelto o solo hay que acusar recibo
  const rapida = !yaRespondi;

  return html`
    <section class="tarjeta responder" aria-labelledby="titulo-responder" data-hu="HU26">
      <h2 id="titulo-responder" class="titulo-chico">${titulo}</h2>
      ${decision ? html`
        <div class="aviso aviso--info" role="note">
          ${icono('info-circle')}
          <div>
            <p><strong>${nombre(decision.autor)} decidió · ${fechaHumana(decision.fecha)}</strong></p>
            <p>«${decision.texto}»</p>
            <p class="texto-suave">Puede dejarle una observación para la próxima vez.</p>
          </div>
        </div>` : html`
        <p class="texto-suave">${yaRespondi
          ? `${autor} ya ve su respuesta en el hilo. Si quiere, puede agregar algo más.`
          : `Responda cuando pueda. ${autor} verá su respuesta en el hilo.`}</p>`}
      <form class="campo" id="form-responder" novalidate>
        <label for="respuesta">${etiqueta}</label>
        <textarea id="respuesta" name="respuesta" class="entrada entrada--larga" rows="4" maxlength="1000"
          aria-invalid="false">${borradoresRespuesta[s.id] ?? ''}</textarea>
        ${cajaError('respuesta')}
        <div class="grupo-botones">
          <button type="submit" class="boton ${primaria ? 'boton--primario' : 'boton--secundario'}">${icono('send')}${textoBoton}</button>
        </div>
      </form>
      ${rapida ? html`
        <div class="respuesta-rapida" data-hu="HU26">
          <p class="texto-suave">¿No necesita escribir más? Responda con un toque:</p>
          <button type="button" class="boton boton--secundario" data-accion="respuesta-rapida" data-texto="${RESPUESTA_RAPIDA}">${icono('check')}${RESPUESTA_RAPIDA}</button>
        </div>` : html`
        <p><a class="boton boton--fantasma" href="#/situaciones">${icono('arrow-left')}Volver a Situaciones</a></p>`}
    </section>`;
}

const RESPUESTA_RAPIDA = 'Enterado, gracias';

/**
 * Lo que le toca ahora a quien mira, en una frase y con un enlace al lugar (pruebas: no distinguían
 * cómo responder y luego cerrar). Sigue la misma regla D3 que elige la acción primaria.
 */
function siguientePaso(s, yo) {
  if (s.estado === 'cerrada') return '';
  const soyDestino = s.enviadaA.includes(yo.id);
  const debeResponder = soyDestino && (!respondio(s, yo.id) || Boolean(opinionPendiente(s, yo.id)));
  const decide = puedeDecidir(yo);
  const hayDecision = Boolean(ultimaDecision(s));
  let texto = '';
  let destino = '';
  let boton = '';
  if (debeResponder) {
    texto = opinionPendiente(s, yo.id) ? `${nombre(s.autor)} espera su opinión sobre lo que decidió.` : `${nombre(s.autor)} espera su respuesta.`;
    destino = 'titulo-responder';
    boton = opinionPendiente(s, yo.id) ? 'Ir a dar su opinión' : 'Ir a responder';
  } else if (decide && !hayDecision && s.enviadaA.length && s.eventos.some((e) => e.tipo === 'respuesta' && e.autor !== yo.id)) {
    const quienes = s.enviadaA.filter((id) => respondio(s, id)).map(nombre);
    texto = `${listaNombres(quienes)} ya le ${quienes.length > 1 ? 'respondieron' : 'respondió'}. Respóndale con lo que decidió y, cuando esté resuelto, ciérrela.`;
    destino = 'titulo-decidir';
    boton = 'Ir a responder';
  } else if (puedeCerrar(yo) && (hayDecision || s.estado === 'respondida')) {
    texto = 'Si ya está resuelto, el último paso es cerrar la situación.';
    destino = 'titulo-cierre-paso';
    boton = 'Ir a cerrar';
  } else if (!soyDestino && s.enviadaA.length) {
    texto = 'Todavía no le responden. Le avisaremos cuando lo hagan.';
  }
  if (!texto) return '';
  return html`
    <div class="aviso aviso--siguiente" data-hu="HU33">
      ${icono('info-circle')}
      <div>
        <p><strong>Lo que sigue:</strong> ${texto}</p>
        ${destino ? html`<p><button type="button" class="boton boton--secundario" data-accion="ir-a" data-destino="${destino}">${icono('chevron-down')}${boton}</button></p>` : ''}
      </div>
    </div>`;
}

// --- Acuerdo que aplica (HU27) y decisión (HU31) --------------------------------------------

function cajaAcuerdo(s) {
  const a = acuerdoQueAplica(s);
  if (!a) return '';
  const cuida = leer().integrantes.find((i) => i.rol === 'abuela' || i.rol === 'abuelo');
  const quien = cuida ? (cuida.id === usuarioActivoId() ? 'usted' : cuida.nombre) : 'quien cuida';
  const texto = a.tipo === 'consultar'
    ? `conviene que ${quien} consulte antes de decidir.`
    : `${quien} puede resolver esto ${nombreTipo('puede-resolver').endsWith('solo') ? 'solo' : 'sola'}.`;
  return html`
    <p class="aviso aviso--acuerdo" data-hu="HU27">
      ${icono(a.tipo === 'consultar' ? 'message' : 'circle-check')}
      <span>Según lo acordado («${a.tema}»), ${texto} <a href="#/acuerdos">Ver acuerdos</a></span>
    </p>`;
}

const borradoresDecision = {};

function formularioDecision(s, { primaria, hayDecision }) {
  const destino = listaNombres(s.enviadaA.map(nombre));
  const consultar = acuerdoQueAplica(s)?.tipo === 'consultar';
  const borrador = borradoresDecision[s.id] ?? { texto: '', pideOpinion: consultar };
  return html`
    <section class="tarjeta responder" aria-labelledby="titulo-decidir" data-hu="HU31">
      <h2 id="titulo-decidir" class="titulo-chico">${hayDecision ? 'Agregar otra decisión' : destino ? `Responder a ${destino}: ¿qué decidió?` : 'Registrar lo que decidió'}</h2>
      <p class="texto-suave">Cuente qué hizo o qué decidió.${destino ? ` ${destino} lo verá en el hilo.` : ''}</p>
      <form class="campo" id="form-decidir" novalidate>
        <label for="decision">¿Qué hizo o qué decidió?</label>
        <textarea id="decision" name="decision" class="entrada entrada--larga" rows="3" maxlength="1000"
          aria-invalid="false">${borrador.texto}</textarea>
        ${cajaError('decision')}
        ${s.enviadaA.length ? html`
          <label class="interruptor">
            <span>
              Pedir la opinión de ${destino}
              <span class="interruptor__estado" id="pide-opinion-ayuda">${destino} verá que usted espera su opinión sobre esta decisión.</span>
            </span>
            <input type="checkbox" role="switch" id="pide-opinion" aria-describedby="pide-opinion-ayuda" ${borrador.pideOpinion ? 'checked' : ''}>
          </label>` : ''}
        <div class="grupo-botones">
          <button type="submit" class="boton ${primaria ? 'boton--primario' : 'boton--secundario'}">${icono('check')}Registrar decisión</button>
        </div>
      </form>
    </section>`;
}

function acciones(s, yo) {
  if (s.estado === 'cerrada') {
    return html`
      <section class="tarjeta tarjeta--apoyo cierre" aria-labelledby="titulo-cierre" data-hu="HU34">
        <h2 id="titulo-cierre" class="titulo-chico" tabindex="-1">${icono('circle-check')} Esta situación está atendida</h2>
        ${s.resultado ? html`<p><strong>Cómo se resolvió:</strong> ${s.resultado}</p>` : ''}
        <p>Ya no se puede responder, decidir ni corregir.</p>
        ${puedeCerrar(yo) ? html`
          <p>Si vuelve a pasar algo, puede abrirla otra vez. Todo lo anterior se mantiene en el hilo.</p>
          <div class="grupo-botones">
            <button type="button" class="boton boton--secundario" data-accion="reabrir">${icono('refresh')}Volver a abrir</button>
          </div>` : html`<p>Todo lo que pasó se mantiene en el hilo.</p>`}
      </section>`;
  }

  const soyDestino = s.enviadaA.includes(yo.id);
  const debeResponder = soyDestino && (!respondio(s, yo.id) || Boolean(opinionPendiente(s, yo.id)));
  const decide = puedeDecidir(yo);
  const hayDecision = Boolean(ultimaDecision(s));
  // D3: el siguiente paso natural del hilo para quien mira (responder → decidir → cerrar)
  const decidirEsPrincipal = !debeResponder && decide && !hayDecision;
  const cerrarEsPrincipal = !debeResponder && !decidirEsPrincipal
    && ((decide && hayDecision) || (!soyDestino && s.estado === 'respondida'));

  if (!puedeCerrar(yo)) {
    // Familiar de apoyo: responde si se la enviaron; cerrar le toca a quien cuida o a los padres
    return html`
      ${soyDestino ? formularioRespuesta(s, yo, { primaria: debeResponder }) : ''}
      <p class="aviso aviso--info">${icono('info-circle')}<span>Quien cuida o los padres la cerrarán cuando quede atendida.</span></p>`;
  }

  return html`
    ${soyDestino ? formularioRespuesta(s, yo, { primaria: debeResponder }) : ''}
    ${decide ? formularioDecision(s, { primaria: decidirEsPrincipal, hayDecision }) : ''}
    <section class="tarjeta acciones-detalle cierre-paso" aria-labelledby="titulo-cierre-paso" data-hu="HU34">
      <h2 id="titulo-cierre-paso" class="titulo-chico" tabindex="-1">¿Ya quedó resuelto?</h2>
      <p class="texto-suave">Cerrar es el último paso: la situación pasa a «Atendida» y queda guardada con todo su hilo.${!cerrarEsPrincipal && !soyDestino ? ' Puede cerrarla aunque no le hayan respondido.' : ''}</p>
      <div class="grupo-botones">
        <button type="button" class="boton ${cerrarEsPrincipal ? 'boton--primario' : 'boton--secundario'}" data-accion="cerrar">
          ${icono('circle-check')}Cerrar situación
        </button>
      </div>
    </section>`;
}

/**
 * HU25 CA01, HU30 escenario 2 y HU15 CA04: enviar a quien todavía no la tiene, volver a enviarla
 * si nadie respondió y marcar o quitar "Importante". Solo quien la registró o quien cuida, y mientras siga abierta.
 */
function accionesEnvio(s, yo) {
  if (s.estado === 'cerrada') return '';
  const esAutor = s.autor === yo.id;
  const faltan = esAutor ? destinatariosPosibles(s.autor).filter((p) => !s.enviadaA.includes(p.id)) : [];
  const sinResponder = esAutor && sinRespuesta(yo.id).some((x) => x.id === s.id);
  const importante = puedeCambiarImportante(s, yo);
  if (!faltan.length && !sinResponder && !importante) return '';
  return html`
    <section class="acciones-detalle" aria-label="Enviar y marcar" data-hu="HU25 HU30 HU15">
      ${sinResponder ? html`
        <button type="button" class="boton boton--secundario" data-accion="reenviar">
          ${icono('send')}Volver a enviar a ${listaNombres(s.enviadaA.map(nombre))}
        </button>` : ''}
      ${faltan.map((p) => html`
        <button type="button" class="boton boton--secundario" data-accion="enviar-a" data-persona="${p.id}">
          ${icono('send')}Enviar a ${p.nombre}
        </button>`)}
      ${importante ? html`
        <button type="button" class="boton boton--fantasma" data-accion="importante">
          ${icono('star')}${s.importante ? 'Quitar importante' : 'Marcar como importante'}
        </button>` : ''}
    </section>`;
}

async function alAccionar(evento, pintada) {
  const boton = evento.target.closest('[data-accion], [data-velocidad]');
  if (!boton) return;
  if (alAccionarLectura(boton, pintada)) return;

  if (boton.dataset.accion === 'corregir-texto' || boton.dataset.accion === 'cancelar-texto') {
    editandoTexto = boton.dataset.accion === 'corregir-texto' ? pintada.id : null;
    if (!editandoTexto) delete borradoresTexto[pintada.id];
    refrescar();
    document.getElementById(editandoTexto ? 'texto-nota-campo' : 'boton-corregir-texto')?.focus();
    return;
  }
  // Otra pestaña pudo cambiarla después de pintar: se decide con lo que está guardado ahora
  const s = situacion(pintada.id) ?? pintada;

  if (boton.dataset.accion === 'ir-a') {
    // Lleva al formulario que toca, con el foco en su título (el router usa #, por eso no es un enlace)
    const destino = document.getElementById(boton.dataset.destino);
    if (destino) {
      destino.setAttribute('tabindex', '-1');
      destino.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      destino.focus({ preventScroll: true });
    }
    return;
  }

  if (boton.dataset.accion === 'respuesta-rapida') {
    delete borradoresRespuesta[s.id];
    responder(s.id, boton.dataset.texto);
    document.getElementById('ultimo-evento')?.focus();
    avisar(`Listo. ${nombre(s.autor)} verá «${boton.dataset.texto}» en el hilo.`);
    return;
  }

  if (boton.dataset.accion === 'enviar-a' || boton.dataset.accion === 'reenviar') {
    const ids = boton.dataset.persona ? [boton.dataset.persona] : s.enviadaA;
    const nombres = listaNombres(ids.map(nombre));
    const reenvio = !boton.dataset.persona;
    const si = await confirmar({
      titulo: reenvio ? `¿Volver a enviarla a ${nombres}?` : `¿Enviar esta situación a ${nombres}?`,
      texto: reenvio
        ? `${nombres} la verá otra vez en sus avisos. No tiene que escribir nada de nuevo.`
        : `${nombres} verá todo lo que ya está registrado: qué pasó, el motivo y el hilo. No tiene que escribir nada de nuevo.`,
      accion: reenvio ? 'Sí, volver a enviar' : `Sí, enviar a ${nombres}`,
      iconoAccion: 'send',
    });
    if (!si) return;
    enviarSituacion(s.id, ids);
    document.getElementById('ultimo-evento')?.focus();
    avisar(`Listo. ${nombres} recibirá la situación y usted verá cuando la revise.`);
  }

  if (boton.dataset.accion === 'importante') {
    const marcar = !s.importante;
    const si = await confirmar({
      titulo: marcar ? '¿Marcarla como importante?' : '¿Quitarle la marca de importante?',
      texto: marcar
        ? 'Se verá con una estrella y primero en la lista. La familia recibirá un aviso.'
        : 'Ya no irá primero en la lista. La familia verá el cambio en el hilo.',
      accion: marcar ? 'Sí, marcar' : 'Sí, quitar la marca',
      iconoAccion: 'star',
    });
    if (!si) return;
    if (Boolean(situacion(s.id)?.importante) === marcar) {
      refrescar();
      avisar(marcar ? 'Alguien de la familia ya la había marcado como importante.' : 'Alguien de la familia ya le había quitado la marca de importante.', { icono: 'star' });
      return;
    }
    cambiarImportante(s.id, marcar);
    document.getElementById('titulo-detalle')?.focus();
    avisar(marcar ? 'Listo. La situación está marcada como importante.' : 'Listo. Se quitó la marca de importante.', { icono: 'star' });
  }

  if (boton.dataset.accion === 'cerrar') {
    // HU34 CA01–CA02 y HU48: el mismo modal pide cómo se resolvió; sin eso no se cierra
    const resultado = await confirmar({
      titulo: '¿Cerrar esta situación?',
      texto: 'La familia verá que ya quedó atendida y cómo se resolvió. Si hace falta, podrá volver a abrirla.',
      accion: 'Sí, cerrar',
      iconoAccion: 'circle-check',
      campo: {
        etiqueta: '¿Cómo se resolvió?',
        ayuda: 'Por ejemplo: «Le bajó la fiebre y mañana va al colegio».',
        error: 'Cuente en pocas palabras cómo se resolvió para que la familia lo sepa.',
      },
    });
    if (!resultado) return;
    cerrarSituacion(s.id, resultado);
    document.getElementById('titulo-cierre')?.focus();
    avisar('Listo. La situación está atendida y la familia ya lo ve.');
  }

  if (boton.dataset.accion === 'de-acuerdo') {
    delete borradoresRespuesta[s.id];
    responder(s.id, 'Estoy de acuerdo.');
    document.getElementById('ultimo-evento')?.focus();
    avisar(`Listo. ${nombre(s.autor)} verá que usted está de acuerdo.`);
  }

  if (boton.dataset.accion === 'reabrir') {
    const si = await confirmar({
      titulo: '¿Volver a abrir esta situación?',
      texto: 'La familia verá que todavía falta resolverla. Todo lo anterior se mantiene en el hilo.',
      accion: 'Sí, volver a abrir',
      iconoAccion: 'refresh',
    });
    if (!si) return;
    reabrirSituacion(s.id);
    document.getElementById('ultimo-evento')?.focus();
    avisar('Listo. La situación está abierta otra vez.', { icono: 'refresh' });
  }
}

function montarDecision(contenedor, s) {
  const form = contenedor.querySelector('#form-decidir');
  if (!form) return;
  const campo = form.querySelector('#decision');
  const interruptor = form.querySelector('#pide-opinion');
  const guardarBorrador = () => {
    borradoresDecision[s.id] = { texto: campo.value, pideOpinion: Boolean(interruptor?.checked) };
  };
  campo.addEventListener('input', () => {
    guardarBorrador();
    if (campo.value.trim()) limpiarError(campo);
  });
  interruptor?.addEventListener('change', guardarBorrador);
  form.addEventListener('submit', (evento) => {
    evento.preventDefault();
    if (!campo.value.trim()) {
      mostrarError(campo, 'Escriba qué decidió para que la familia lo sepa.');
      campo.focus();
      return;
    }
    const texto = campo.value;
    const pideOpinion = Boolean(interruptor?.checked);
    const destino = listaNombres(s.enviadaA.map(nombre)) || 'La familia';
    delete borradoresDecision[s.id];
    registrarDecision(s.id, texto, { pideOpinion });
    document.getElementById('ultimo-evento')?.focus();
    avisar(pideOpinion
      ? `Listo. ${destino} verá su decisión y que usted espera su opinión.`
      : `Listo. ${destino} verá su decisión en el hilo.`);
  });
}

// --- Corregida (HU16 CA02, CA03, CA05) -------------------------------------------------------

const ETIQUETA_CAMPO = { titulo: 'Qué pasó', motivo: 'Motivo', descripcion: 'Detalle', curso: 'Curso o actividad', fecha: 'Día en que pasó' };

function valorCampo(campo, valor) {
  if (!valor) return campo === 'descripcion' ? 'No tenía detalle.' : 'Vacío.';
  return campo === 'fecha' ? fechaDelDia(valor) : valor;
}

/** Marca "Corregida por Rosa · hoy, 5:02 p. m." y, debajo, lo que decía antes de corregirla. */
function marcaCorregida(s) {
  if (!s.corregidaEn) return '';
  const ultima = [...s.eventos].reverse().find((e) => e.tipo === 'corregida' && e.que !== 'transcripcion');
  const cambiados = s.original ? Object.keys(ETIQUETA_CAMPO).filter((c) => (s.original[c] ?? '') !== (s[c] ?? '')) : [];
  return html`
    <div class="corregida" data-hu="HU16">
      <p class="corregida__marca">${icono('pencil')}<span>Corregida${ultima ? ` por ${s.autor === usuarioActivoId() ? 'usted' : nombre(ultima.autor)}` : ''} · <time datetime="${iso(s.corregidaEn)}">${fechaHumana(s.corregidaEn)}</time></span></p>
      ${cambiados.length ? html`
        <details class="corregida__original">
          <summary>Ver lo que decía antes</summary>
          <p class="texto-suave">Así se registró la primera vez:</p>
          <dl class="detalle__datos">
            ${cambiados.map((c) => html`<div><dt>${ETIQUETA_CAMPO[c]}:</dt><dd>${valorCampo(c, s.original[c])}</dd></div>`)}
          </dl>
        </details>` : ''}
    </div>`;
}

/** Motivo, curso y día en que pasó (HU09 CA01, HU10 CA01). */
function datosSituacion(s) {
  if (!s.motivo && !s.fecha) return '';
  return html`
    <dl class="detalle__datos" data-hu="HU09 HU10">
      ${s.motivo ? html`<div><dt>Motivo:</dt><dd>${s.motivo}</dd></div>` : ''}
      ${s.curso ? html`<div><dt>Curso o actividad:</dt><dd>${s.curso}</dd></div>` : ''}
      ${s.fecha ? html`<div><dt>Pasó:</dt><dd>${fechaDelDia(s.fecha)}</dd></div>` : ''}
    </dl>`;
}

// --- Nota de voz en el detalle (HU12 CA05, HU13 CA02–CA03) ----------------------------------

let editandoTexto = null;   // id de la situación cuyo texto se está corrigiendo
const borradoresTexto = {};

function notaDeVoz(s, yo) {
  const autor = nombre(s.autor);
  const editando = editandoTexto === s.id;
  const puedeCorregir = s.estado !== 'cerrada' && puedeVer(s, yo);
  const corregido = [...s.eventos].reverse().find((e) => e.tipo === 'corregida' && e.que === 'transcripcion');
  return html`
    <figure class="nota-voz" data-hu="HU12 HU13">
      <figcaption class="nota-voz__titulo">${icono('microphone')}<span>Nota de voz de ${autor} · <span aria-hidden="true">${duracionTexto(s.audio.duracion)}</span><span class="visualmente-oculto">${duracionHablada(s.audio.duracion)}</span></span></figcaption>
      <audio class="nota-voz__audio" controls preload="metadata" src="${s.audio.url}" aria-details="texto-nota"></audio>
      <div class="nota-voz__texto" id="texto-nota">
        <h2 class="nota-voz__subtitulo">Lo que dice la nota</h2>
        ${editando ? html`
          <form class="campo" id="form-texto-nota" novalidate>
            <label for="texto-nota-campo">Corrija el texto para que diga lo que se escucha</label>
            <textarea id="texto-nota-campo" class="entrada entrada--larga" rows="4" maxlength="2000">${borradoresTexto[s.id] ?? s.transcripcion ?? ''}</textarea>
            <div class="grupo-botones">
              <button type="submit" class="boton boton--secundario">${icono('check')}Guardar el texto</button>
              <button type="button" class="boton boton--fantasma" data-accion="cancelar-texto">${icono('x')}Cancelar</button>
            </div>
          </form>`
        : html`
          ${s.transcripcion
            ? html`<p class="nota-voz__transcripcion">${s.transcripcion}</p>`
            : html`<p class="texto-suave">No pudimos pasar esta nota a texto. La nota se guardó completa: puede escucharla arriba.</p>`}
          ${corregido ? html`<p class="texto-suave nota-voz__corregido">Texto corregido por ${nombre(corregido.autor)} · <time datetime="${iso(corregido.fecha)}">${fechaHumana(corregido.fecha)}</time></p>` : ''}
          ${puedeCorregir ? html`
            <button type="button" class="boton boton--fantasma" id="boton-corregir-texto" data-accion="corregir-texto">
              ${icono('pencil')}${s.transcripcion ? 'Corregir el texto' : 'Escribir lo que dice'}
            </button>` : ''}`}
      </div>
    </figure>`;
}

function montarTextoNota(contenedor, s) {
  const form = contenedor.querySelector('#form-texto-nota');
  if (!form) return;
  const campo = form.querySelector('#texto-nota-campo');
  campo.addEventListener('input', () => { borradoresTexto[s.id] = campo.value; });
  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const si = await confirmar({
      titulo: '¿Guardar el texto corregido?',
      texto: 'La familia verá el texto nuevo junto a la nota de voz. La nota no cambia.',
      accion: 'Sí, guardar',
      iconoAccion: 'check',
    });
    if (!si) return;
    const texto = campo.value;
    editandoTexto = null;
    delete borradoresTexto[s.id];
    corregirTranscripcion(s.id, texto);
    refrescar();
    document.getElementById('boton-corregir-texto')?.focus();
    avisar('Listo. El texto de la nota quedó corregido.', { icono: 'pencil' });
  });
}

// --- Escuchar la situación (HU43) ------------------------------------------------------------

/** Lo que se lee: la situación, lo que contó, la nota escrita y todo el hilo con los comentarios (CA04). */
function frasesDeSituacion(s) {
  const frases = [
    `${CATEGORIAS[s.categoria]?.nombre ?? ''}.${s.importante ? ' Importante.' : ''}`,
    `${s.titulo}.`,
    `Registrada por ${nombre(s.autor)}, ${fechaHumana(s.creadaEn)}.`,
    s.motivo ? `Motivo: ${s.motivo}.` : '',
    s.curso ? `Curso o actividad: ${s.curso}.` : '',
    s.fecha ? `Pasó ${fechaDelDia(s.fecha)}.` : '',
    `Estado: ${ESTADOS_GENERALES[estadoGeneral(s)]}.`,
    ...enFrases(s.descripcion),
    s.audio ? (s.transcripcion ? 'La nota de voz dice:' : 'Tiene una nota de voz sin texto.') : '',
    ...enFrases(s.audio ? s.transcripcion : ''),
    'El hilo.',
  ];
  for (const e of [...s.eventos].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    frases.push(`${textoEvento(e, s)}, ${fechaHumana(e.fecha)}.`);
    frases.push(...enFrases(e.texto));
  }
  for (const falta of pendientes(s, usuarioActivoId())) frases.push(`Falta: ${falta}.`);
  return frases.filter((f) => f && f !== '.');
}

function barraLectura(s) {
  if (!puedeLeer()) {
    return html`<p class="campo__ayuda lectura" id="lectura" data-hu="HU43">${icono('volume')} Su navegador no puede leer en voz alta. Pruebe con Chrome o Edge.</p>`;
  }
  const estado = estadoLectura(`situacion:${s.id}`);
  const velocidad = velocidadActual();
  return html`
    <section class="lectura" id="lectura" aria-label="Escuchar en voz alta" data-hu="HU43">
      <div class="grupo-botones">
        ${estado === 'detenido'
          ? html`<button type="button" class="boton boton--secundario" id="boton-lectura" data-accion="escuchar">${icono('volume')}Escuchar esta situación</button>`
          : html`
            ${estado === 'leyendo'
              ? html`<button type="button" class="boton boton--secundario" id="boton-lectura" data-accion="pausar-lectura">${icono('player-pause')}Pausar</button>`
              : html`<button type="button" class="boton boton--secundario" id="boton-lectura" data-accion="seguir-lectura">${icono('player-play')}Seguir</button>`}
            <button type="button" class="boton boton--fantasma" data-accion="detener-lectura">${icono('player-stop')}Detener</button>`}
      </div>
      <div class="lectura__velocidad" role="group" aria-labelledby="velocidad-titulo">
        <span id="velocidad-titulo">Velocidad:</span>
        ${Object.entries(VELOCIDADES).map(([clave, v]) => html`
          <button type="button" class="filtro" data-velocidad="${clave}" aria-pressed="${String(clave === velocidad)}">${v.nombre}</button>`)}
      </div>
    </section>`;
}

function pintarLectura(s) {
  const barra = document.getElementById('lectura');
  if (!barra) return;
  const conFoco = barra.contains(document.activeElement) ? document.activeElement : null;
  const velocidadEnfocada = conFoco?.dataset.velocidad;
  const tenia = conFoco ? true : false;
  barra.outerHTML = String(barraLectura(s));
  // El foco sigue en la barra después de cambiar los botones
  if (tenia) {
    (velocidadEnfocada
      ? document.querySelector(`#lectura [data-velocidad="${velocidadEnfocada}"]`)
      : document.getElementById('boton-lectura'))?.focus();
  }
}

function alAccionarLectura(boton, s) {
  const duenio = `situacion:${s.id}`;
  const alCambiar = () => pintarLectura(situacion(s.id) ?? s);
  if (boton.dataset.velocidad) {
    cambiarVelocidad(boton.dataset.velocidad);
    pintarLectura(s);
    return true;
  }
  switch (boton.dataset.accion) {
    case 'escuchar': leerEnVoz(duenio, frasesDeSituacion(situacion(s.id) ?? s), { alCambiar }); return true;
    case 'pausar-lectura': pausarLectura(); return true;
    case 'seguir-lectura': seguirLectura(); return true;
    case 'detener-lectura': detenerLectura(); return true;
    default: return false;
  }
}

export function vistaDetalle({ params }) {
  const s = situacion(params.id);
  if (!s) {
    return {
      titulo: 'Situación no encontrada',
      seccion: 'situaciones',
      contenido: html`
        <div class="pantalla">
          ${cabecera('No encontramos esta situación', 'Puede que se haya restaurado la familia de ejemplo.')}
          <p><a class="boton boton--secundario" href="#/situaciones">${icono('arrow-left')}Ver todas las situaciones</a></p>
        </div>`,
    };
  }

  const autor = integrante(s.autor);
  const yo = usuarioActivo();

  // Un familiar de apoyo que llega con un enlace a una situación que no le enviaron
  if (!puedeVer(s, yo)) {
    return {
      titulo: 'Situación reservada',
      seccion: 'situaciones',
      contenido: html`
        <div class="pantalla">
          ${cabecera('Esta situación no se le envió', `Usted ve las situaciones que la familia le envía. Si necesita saber de esta, pregúntele a ${autor?.nombre ?? 'quien la registró'}.`)}
          <p><a class="boton boton--secundario" href="#/situaciones">${icono('arrow-left')}Ver mis situaciones</a></p>
        </div>`,
    };
  }

  return {
    titulo: s.titulo,
    seccion: 'situaciones',
    contenido: html`
      <article class="pantalla detalle" data-hu="HU17 HU33">
        <p><a class="boton boton--fantasma volver" href="#/situaciones">${icono('arrow-left')}Situaciones</a></p>

        <header class="detalle__cabecera">
          <div class="grupo-etiquetas">
            ${etiquetaCategoria(s.categoria)}
            ${s.importante ? etiquetaImportante() : ''}
            ${pendienteDeRespuesta(s) ? etiquetaPideRespuesta('Pendiente de respuesta') : ''}
          </div>
          <h1 id="titulo-detalle" tabindex="-1">${s.titulo}</h1>
          ${datosSituacion(s)}
          <p class="detalle__meta">
            ${avatar(autor)}
            <span>Registrada por ${s.autor === yo.id ? 'usted' : autor?.nombre} · <time datetime="${iso(s.creadaEn)}">${fechaHumana(s.creadaEn)}</time></span>
          </p>
          ${estados(s)}
          ${marcaCorregida(s)}
          ${puedeCorregir(s, yo) ? html`
            <p><a class="boton boton--fantasma" href="#/situaciones/${s.id}/editar" data-hu="HU16">${icono('pencil')}Corregir situación</a></p>` : ''}
        </header>

        ${siguientePaso(s, yo)}

        ${barraLectura(s)}

        ${s.descripcion || s.audio ? html`
          <section class="detalle__contenido" aria-label="Lo que contó ${autor?.nombre}">
            ${s.descripcion ? html`<p>${s.descripcion}</p>` : ''}
            ${s.audio ? notaDeVoz(s, yo) : ''}
          </section>` : ''}

        ${s.estado !== 'cerrada' ? cajaAcuerdo(s) : ''}

        <section class="detalle__hilo" aria-labelledby="titulo-hilo">
          <h2 id="titulo-hilo">El hilo</h2>
          <p class="texto-suave">Quién la vio, qué respondió y qué falta.</p>
          ${hilo(s, yo.id)}
        </section>

        ${accionesEnvio(s, yo)}
        ${acciones(s, yo)}
      </article>`,

    alMontar(contenedor) {
      // HU29: al abrirla por primera vez, quien la escribió verá "Jorge la vio" (en vivo, en su pestaña).
      // HU24 CA04: al abrirla deja de ser novedad para quien mira.
      setTimeout(() => {
        if (debeMarcarRevisada(s, yo.id)) marcarRevisada(s.id, yo.id);
        marcarVista(s.id, yo.id);
      }, 0);

      contenedor.querySelector('.detalle').addEventListener('click', (evento) => alAccionar(evento, s));

      // HU43: si se estaba leyendo y la pantalla se volvió a pintar, la barra sigue al día
      escucharLectura(`situacion:${s.id}`, () => pintarLectura(situacion(s.id) ?? s));
      montarTextoNota(contenedor, s);
      montarDecision(contenedor, s);

      const form = contenedor.querySelector('#form-responder');
      if (!form) return;
      const pedida = opinionPendiente(s, yo.id);
      const campo = form.querySelector('#respuesta');
      const mensaje = `Escriba su respuesta para que ${nombre(s.autor)} sepa qué hacer.`;

      campo.addEventListener('input', () => {
        borradoresRespuesta[s.id] = campo.value;
        if (campo.value.trim() && campo.getAttribute('aria-invalid') === 'true') limpiarError(campo);
      });
      form.addEventListener('submit', (evento) => {
        evento.preventDefault();
        if (!campo.value.trim()) {
          mostrarError(campo, mensaje);
          campo.focus();
          return;
        }
        const observacion = s.eventos.some((e) => e.tipo === 'decision' && e.autor !== yo.id);
        const que = pedida ? 'comentario' : observacion ? 'observación' : 'respuesta';
        // El borrador se borra antes de guardar: guardar vuelve a pintar la pantalla
        const texto = campo.value;
        delete borradoresRespuesta[s.id];
        responder(s.id, texto);
        document.getElementById('ultimo-evento')?.focus();
        avisar(`Listo. ${nombre(s.autor)} verá su ${que} en el hilo.`);
      });
    },
  };
}

// ==========================================================================================
// SIT-04 · Corregir situación (HU16)
// ==========================================================================================
// Solo quien la registró y mientras siga abierta (CA01, CA04). Lo que decía antes queda
// guardado (CA05) y la familia lo ve en el hilo y en sus avisos (CA03).

// Lo escrito sobrevive si la pantalla se vuelve a pintar (por ejemplo, un cambio en otra pestaña)
const borradoresCorreccion = {};

const MENSAJES_CORREGIR = {
  motivo: 'Escriba el motivo en pocas palabras.',
  titulo: 'Escriba qué pasó para que la familia lo entienda.',
  fecha: 'Elija el día en que pasó.',
  fechaFutura: 'Ese día todavía no llega. Elija hoy o un día anterior.',
};

function datosActuales(s) {
  return { titulo: s.titulo ?? '', motivo: s.motivo ?? '', descripcion: s.descripcion ?? '', curso: s.curso ?? '', fecha: s.fecha ?? '' };
}

function hayCambios(s, b) {
  const actual = datosActuales(s);
  return Object.keys(actual).some((c) => (b[c] ?? '').trim() !== actual[c]);
}

function pantallaSinCorregir(s, yo) {
  const cerrada = s.estado === 'cerrada';
  return {
    titulo: 'No se puede corregir',
    seccion: 'situaciones',
    contenido: html`
      <div class="pantalla" data-hu="HU16">
        ${cabecera(
          cerrada ? 'Esta situación está atendida' : 'Solo quien la registró puede corregirla',
          cerrada
            ? `Ya no se puede corregir.${puedeCerrar(yo) ? ' Si hace falta cambiar algo, vuelva a abrirla desde la situación.' : ''}`
            : `Si ve un dato equivocado, avísele a ${nombre(s.autor)} respondiendo en la situación.`,
        )}
        <p><a class="boton boton--secundario" href="#/situaciones/${s.id}">${icono('arrow-left')}Volver a la situación</a></p>
      </div>`,
  };
}

export function vistaCorregir({ params }) {
  const s = situacion(params.id);
  const yo = usuarioActivo();
  if (!s || !puedeVer(s, yo)) return vistaDetalle({ params });   // "No encontramos" o "reservada"
  if (!puedeCorregir(s, yo)) {
    delete borradoresCorreccion[s.id];
    return pantallaSinCorregir(s, yo);
  }

  const b = borradoresCorreccion[s.id] ??= datosActuales(s);
  const destino = listaNombres(s.enviadaA.map(nombre)) || 'Su familia';

  return {
    titulo: `Corregir: ${s.titulo}`,
    seccion: 'situaciones',
    contenido: html`
      <div class="pantalla pantalla--flujo" data-hu="HU16">
        <p><a class="boton boton--fantasma volver" href="#/situaciones/${s.id}">${icono('arrow-left')}Volver a la situación</a></p>
        <div class="pantalla__cabecera">
          <h1>Corregir situación</h1>
          <p>Cambie solo lo que está equivocado. Lo que decía antes queda guardado y ${destino} verá que la corrigió.</p>
        </div>

        <form class="flujo" id="form-corregir" novalidate>
          <div class="paso__cuerpo">
            <p class="estados">${etiquetaCategoria(s.categoria)}</p>

            <div class="campo">
              <label for="corregir-motivo">Motivo</label>
              <input type="text" id="corregir-motivo" name="motivo" class="entrada" maxlength="60" autocomplete="off"
                required aria-invalid="false" value="${b.motivo}">
              ${cajaError('corregir-motivo')}
            </div>

            <div class="campo">
              <label for="corregir-titulo">¿Qué pasó, en pocas palabras?</label>
              <input type="text" id="corregir-titulo" name="titulo" class="entrada" maxlength="120" autocomplete="off"
                required aria-invalid="false" value="${b.titulo}">
              ${cajaError('corregir-titulo')}
            </div>

            <div class="campo">
              <label for="corregir-descripcion">Cuéntelo con más detalle <span class="campo__opcional">(si quiere)</span></label>
              <textarea id="corregir-descripcion" name="descripcion" class="entrada entrada--larga" maxlength="1000" rows="5">${b.descripcion}</textarea>
            </div>

            ${s.categoria === 'colegio' ? html`
              <div class="campo">
                <label for="corregir-curso">Curso o actividad <span class="campo__opcional">(si quiere)</span></label>
                <input type="text" id="corregir-curso" name="curso" class="entrada" maxlength="80" autocomplete="off" value="${b.curso}">
              </div>` : ''}

            <div class="campo campo--corto">
              <label for="corregir-fecha">¿Qué día pasó?</label>
              <input type="date" id="corregir-fecha" name="fecha" class="entrada" required aria-invalid="false"
                max="${diaLocal()}" value="${b.fecha}">
              ${cajaError('corregir-fecha')}
            </div>

            ${s.audio ? html`
              <p class="aviso aviso--info">${icono('microphone')}<span>La nota de voz no cambia. Si su texto está mal, corríjalo desde la situación con «Corregir el texto».</span></p>` : ''}
          </div>

          <div class="flujo__acciones">
            <div class="flujo__secundarias">
              <button type="button" class="boton boton--fantasma" data-accion="cancelar">${icono('x')}Cancelar</button>
            </div>
            <button type="submit" class="boton boton--primario">${icono('check')}Guardar corrección</button>
          </div>
        </form>
      </div>`,

    alMontar(contenedor) {
      const form = contenedor.querySelector('#form-corregir');
      const campo = (nombreCampo) => form.elements[nombreCampo];

      /** Devuelve el primer campo con error (o null) y muestra todos los errores. */
      const validar = (soloCampo = null) => {
        const errores = [];
        const revisar = (nombreCampo, mensaje) => {
          if (soloCampo && soloCampo !== nombreCampo) return;
          const control = campo(nombreCampo);
          if (mensaje) {
            mostrarError(control, mensaje, { anunciarlo: Boolean(soloCampo) });
            errores.push(control);
          } else {
            limpiarError(control);
          }
        };
        revisar('motivo', b.motivo.trim() ? null : MENSAJES_CORREGIR.motivo);
        revisar('titulo', b.titulo.trim() ? null : MENSAJES_CORREGIR.titulo);
        revisar('fecha', !b.fecha ? MENSAJES_CORREGIR.fecha : b.fecha > diaLocal() ? MENSAJES_CORREGIR.fechaFutura : null);
        return errores[0] ?? null;
      };

      form.addEventListener('input', (evento) => {
        const { name, value } = evento.target;
        if (!(name in b)) return;
        b[name] = value;
        // Mientras escribe no aparecen errores nuevos, pero uno ya mostrado se quita al corregirlo
        if (evento.target.getAttribute('aria-invalid') === 'true') validar(name);
      });
      // Validar al salir del campo, no mientras se escribe (heurística 5)
      form.addEventListener('focusout', (evento) => {
        const { name } = evento.target;
        if (name === 'motivo' || name === 'titulo' || name === 'fecha') validar(name);
      });

      form.addEventListener('click', async (evento) => {
        if (!evento.target.closest('[data-accion="cancelar"]')) return;
        if (hayCambios(s, b)) {
          const salir = await confirmar({
            titulo: '¿Salir sin guardar?',
            texto: 'Los cambios que hizo no se guardarán. La situación queda como estaba.',
            accion: 'Sí, salir sin guardar',
            peligro: true,
          });
          if (!salir) return;
        }
        delete borradoresCorreccion[s.id];
        location.hash = `#/situaciones/${s.id}`;
      });

      form.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        const conError = validar();
        if (conError) {
          conError.focus();
          return;
        }
        if (!hayCambios(s, b)) {
          avisar('No cambió nada. La situación sigue igual.', { icono: 'info-circle' });
          return;
        }
        const si = await confirmar({
          titulo: '¿Guardar la corrección?',
          texto: `${destino} verá que usted la corrigió. Lo que decía antes queda guardado y se puede consultar.`,
          accion: 'Sí, guardar',
          iconoAccion: 'check',
        });
        if (!si) return;
        const cambiados = corregirSituacion(s.id, b, yo.id);
        delete borradoresCorreccion[s.id];
        location.hash = `#/situaciones/${s.id}`;
        avisar(cambiados.length
          ? `Listo. La situación quedó corregida y ${destino === 'Su familia' ? 'su familia' : destino} verá el cambio.`
          : 'Esta situación ya no se puede corregir.', { icono: 'pencil' });
      });
    },
  };
}
