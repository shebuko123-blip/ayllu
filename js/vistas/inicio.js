// AYLLU · Inicio: ¿qué necesita mi atención hoy? Cambia según el rol.
// Padre o madre → "Esperan su respuesta" (HU38).
// Abuela o abuelo → "Sin respuesta todavía" (HU30), recientes (HU17) y accesos rápidos.
// Padre o madre → también "Novedades desde su última visita" (HU24).

import {
  leer, usuarioActivo, esCuidador, integrante, pendientesDe, situacionesOrdenadas, sinRespuesta, novedades,
  preferencias, guardarPreferencia, puedeInvitar,
} from '../store.js';
import {
  html, avatar, nombreRol, icono, etiquetaCategoria, etiquetaImportante, etiquetasRevision, CATEGORIAS, listaNombres, ICONO_AVISO, avisar,
} from '../ui.js';
import { saludo, fechaHumana, hace } from '../fechas.js';
import { tarjetaSituacion, textoEvento } from './situaciones.js';

/** Última novedad de otra persona: "Jorge respondió sobre «Mía tiene fiebre…»". */
function ultimaNovedad(personaId) {
  const novedades = leer().situaciones.flatMap((s) =>
    s.eventos
      .filter((e) => e.autor !== personaId && (e.tipo === 'respuesta' || e.tipo === 'revisada'))
      .map((e) => ({ ...e, titulo: s.titulo })));
  novedades.sort((a, b) => b.fecha.localeCompare(a.fecha));
  return novedades[0] ?? null;
}

function bandaSaludo(persona) {
  if (esCuidador(persona)) {
    const novedad = ultimaNovedad(persona.id);
    const quien = novedad && integrante(novedad.autor)?.nombre;
    const linea = novedad
      ? html`${quien} ${novedad.tipo === 'respuesta' ? 'respondió' : 'vio'} <strong>«${novedad.titulo}»</strong>.`
      : html`Cuando registre algo sobre ${leer().familia.menor.nombre}, aquí verá si su familia ya lo vio.`;
    return html`
      <section class="saludo" aria-labelledby="titulo-inicio">
        <div class="saludo__texto">
          <h1 id="titulo-inicio" tabindex="-1">${saludo()}, ${persona.nombre}</h1>
          <p>${linea}</p>
        </div>
        <div class="saludo__foto">
          ${persona.rol === 'abuelo'
            ? html`<img src="../assets/images/abuelo-tareas.jpg" alt="Un abuelo ayuda a su nieto con las tareas" width="1600" height="900" fetchpriority="high">`
            : html`<img src="../assets/images/hero-abuela-nieta.jpg" alt="Una abuela abraza a su nieta en casa" width="1600" height="1071" fetchpriority="high">`}
        </div>
      </section>`;
  }

  const n = pendientesDe(persona.id).length;
  const linea = n === 0
    ? html`No hay situaciones esperando su respuesta. Todo está al día.`
    : html`Hay <strong>${n} ${n === 1 ? 'situación que espera' : 'situaciones que esperan'}</strong> su respuesta.`;
  return html`
    <section class="saludo" aria-labelledby="titulo-inicio">
      <div class="saludo__texto">
        <h1 id="titulo-inicio" tabindex="-1">Hola, ${persona.nombre}</h1>
        <p>${linea}</p>
      </div>
      <div class="saludo__foto">
        ${persona.rol === 'padre'
          ? html`<img src="../assets/images/jorge.jpg" alt="Un padre conversa por videollamada desde su casa" width="1600" height="900" fetchpriority="high">`
          : html`<img src="../assets/images/abuela-nieta-mesa.jpg" alt="Una abuela y su nieta conversan sentadas a la mesa" width="1600" height="1067" fetchpriority="high">`}
      </div>
    </section>`;
}

function lateralFamilia() {
  const { familia, integrantes } = leer();
  const activos = integrantes.filter((i) => i.estado === 'activo');
  return html`
    <aside class="lateral" aria-label="Familia">
      <section class="tarjeta tarjeta--apoyo bloque" aria-labelledby="titulo-menor" data-hu="HU03">
        <div class="menor">
          <span class="menor__inicial" aria-hidden="true">${familia.menor.nombre[0]}</span>
          <div>
            <h2 class="menor__nombre" id="titulo-menor">${familia.menor.nombre}</h2>
            <p class="menor__dato">${familia.menor.edad} años · ${familia.nombre}</p>
          </div>
        </div>
      </section>
      <section class="tarjeta bloque" aria-labelledby="titulo-integrantes" data-hu="HU06">
        <h2 id="titulo-integrantes" class="titulo-chico">Quiénes acompañan a ${familia.menor.nombre}</h2>
        <ul class="integrantes">
          ${activos.map((i) => html`
            <li class="integrante">
              ${avatar(i)}
              <span class="integrante__texto">
                <span><strong>${i.nombre}</strong></span>
                <span class="integrante__rol">${nombreRol(i, familia.menor.nombre)}</span>
              </span>
            </li>`)}
        </ul>
        <a class="boton boton--fantasma" href="#/familia">${icono('users')}Ver la familia</a>
      </section>
    </aside>`;
}

// --- Padre o madre: Esperan su respuesta (HU38) ------------------------------------------------

function quienYCuando(s) {
  const autor = integrante(s.autor);
  return html`${autor?.nombre ?? 'Alguien'} la envió · <time datetime="${s.creadaEn}">${fechaHumana(s.creadaEn)}</time>`;
}

function esperanSuRespuesta(persona) {
  const lista = pendientesDe(persona.id);
  return html`
    <section class="tarjeta tarjeta--protagonista bloque" aria-labelledby="titulo-esperan" data-hu="HU38">
      <div class="bloque__cabecera">
        <h2 id="titulo-esperan">Esperan su respuesta</h2>
        ${lista.length ? html`<span class="etiqueta etiqueta--enviada">${icono('clock')}${lista.length} ${lista.length === 1 ? 'situación' : 'situaciones'}</span>` : ''}
      </div>
      ${lista.length ? html`
        <p class="texto-suave">Las importantes van primero. Respóndalas cuando su jornada se lo permita.</p>
        <ul class="lista-pendientes">
          ${lista.map((s) => html`
            <li class="pendiente ${s.importante ? 'pendiente--importante' : ''}">
              <div class="grupo-etiquetas">
                ${etiquetaCategoria(s.categoria)}
                ${s.importante ? etiquetaImportante() : ''}
              </div>
              <h3 class="pendiente__titulo"><a href="#/situaciones/${s.id}">${s.titulo}</a></h3>
              <p class="pendiente__meta">${quienYCuando(s)}${s.revisadaPor?.[persona.id] ? ' · usted ya la vio' : ''}</p>
            </li>`)}
        </ul>` : html`
        <div class="al-dia">
          ${icono('circle-check')}
          <p>No hay nada esperando su respuesta. Todo está al día.</p>
        </div>`}
      <a class="boton boton--fantasma" href="#/situaciones">${icono('list')}Ver todas las situaciones</a>
    </section>`;
}

// --- Padre o madre: Novedades desde su última visita (HU24) -------------------------------------

function novedadesDesdeVisita(persona) {
  const lista = novedades(persona.id);
  return html`
    <section class="tarjeta bloque" aria-labelledby="titulo-novedades" data-hu="HU24">
      <div class="bloque__cabecera">
        <h2 id="titulo-novedades">Novedades desde su última visita</h2>
        ${lista.length ? html`<span class="etiqueta etiqueta--novedad">${lista.length} ${lista.length === 1 ? 'novedad' : 'novedades'}</span>` : ''}
      </div>
      ${lista.length ? html`
        <p class="texto-suave">Lo que hizo la familia y usted todavía no abrió. Al abrir una, deja de ser novedad.</p>
        <ul class="lista-pendientes">
          ${lista.map(({ situacion: s, evento }) => html`
            <li class="pendiente">
              <div class="grupo-etiquetas">
                ${etiquetaCategoria(s.categoria)}
                ${s.importante ? etiquetaImportante() : ''}
              </div>
              <h3 class="pendiente__titulo"><a href="#/situaciones/${s.id}">${s.titulo}</a></h3>
              <p class="pendiente__meta">${icono(ICONO_AVISO[evento.tipo] ?? 'pencil')}
                ${textoEvento(evento, s)}
                · <time datetime="${evento.fecha}">${fechaHumana(evento.fecha)}</time></p>
            </li>`)}
        </ul>` : html`
        <div class="al-dia">
          ${icono('circle-check')}
          <p>No hay novedades desde su última visita.</p>
        </div>`}
    </section>`;
}

// --- Abuela o abuelo: Sin respuesta todavía (HU30, regla D8) -----------------------------------

function sinRespuestaTodavia(persona) {
  const lista = sinRespuesta(persona.id);
  if (!lista.length) return '';
  // Una salida para cada persona que no respondió: llamarla (número ficticio en la demo)
  const aLlamar = [...new Set(lista.flatMap((s) => s.enviadaA))].map(integrante).filter((p) => p?.telefono);
  return html`
    <section class="tarjeta tarjeta--protagonista bloque" aria-labelledby="titulo-sin-respuesta" data-hu="HU30">
      <div class="bloque__cabecera">
        <h2 id="titulo-sin-respuesta">Sin respuesta todavía</h2>
        <span class="etiqueta etiqueta--enviada">${icono('clock')}${lista.length} ${lista.length === 1 ? 'situación' : 'situaciones'}</span>
      </div>
      <p class="texto-suave">Las envió y nadie le respondió todavía. Si es urgente, llame.</p>
      <ul class="lista-pendientes">
        ${lista.map((s) => {
          const enviada = s.eventos.find((e) => e.tipo === 'enviada')?.fecha ?? s.creadaEn;
          return html`
            <li class="pendiente ${s.importante ? 'pendiente--importante' : ''}">
              <div class="grupo-etiquetas">
                ${etiquetaCategoria(s.categoria)}
                ${s.importante ? etiquetaImportante() : ''}
              </div>
              <h3 class="pendiente__titulo"><a href="#/situaciones/${s.id}">${s.titulo}</a></h3>
              <p class="pendiente__meta">Enviada a ${listaNombres(s.enviadaA.map((id) => integrante(id)?.nombre))} <time datetime="${enviada}">${hace(enviada)}</time></p>
              <div class="estados">${etiquetasRevision(s, persona.id)}</div>
            </li>`;
        })}
      </ul>
      ${aLlamar.length ? html`
        <div class="grupo-botones">
          ${aLlamar.map((p) => html`<a class="boton boton--secundario" href="tel:${p.telefono}">${icono('phone')}Llamar a ${p.nombre}</a>`)}
        </div>` : ''}
    </section>`;
}

// --- Abuela o abuelo: recientes y accesos rápidos -----------------------------------------------

function situacionesRecientes() {
  const recientes = situacionesOrdenadas().slice(0, 3);
  if (!recientes.length) return '';
  return html`
    <section class="bloque" aria-labelledby="titulo-recientes" data-hu="HU17">
      <div class="bloque__cabecera">
        <h2 id="titulo-recientes">Situaciones recientes</h2>
        <a class="boton boton--fantasma" href="#/situaciones">${icono('list')}Ver todas</a>
      </div>
      <ul class="lista-situaciones lista-situaciones--una">${recientes.map(tarjetaSituacion)}</ul>
    </section>`;
}

const ACCESOS = [
  { categoria: 'salud', texto: 'Algo de salud' },
  { categoria: 'colegio', texto: 'Algo del colegio' },
  { categoria: 'permiso', texto: 'Un permiso' },
];

function accesosRapidos() {
  return html`
    <section class="bloque" aria-labelledby="titulo-accesos">
      <h2 id="titulo-accesos">¿Qué quiere contar?</h2>
      <ul class="accesos">
        ${ACCESOS.map((a) => html`
          <li>
            <a class="acceso opcion-categoria--${a.categoria}" href="#/situaciones/nueva?categoria=${a.categoria}">
              <span class="opcion-categoria__icono">${icono(CATEGORIAS[a.categoria].icono)}</span>
              <span>${a.texto}</span>
            </a>
          </li>`)}
        <li data-hu="HU12">
          <a class="acceso acceso--voz" href="#/situaciones/nueva?modo=voz">
            <span class="opcion-categoria__icono">${icono('microphone')}</span>
            <span>Contarlo con mi voz</span>
          </a>
        </li>
      </ul>
    </section>`;
}

// --- "¿Es su primera vez?" (pruebas de usabilidad, HU46) ------------------------------------------
// En vez de un recorrido que hay que recordar, la persona elige una tarea y la hace de verdad, con las
// ayudas de cada paso activadas. Se oculta con "Ya conozco AYLLU" y vuelve desde "Ayuda".

function tareasPrimeraVez(persona) {
  const registrar = { texto: 'Contar algo que pasó', detalle: 'Registrar una situación, escrita o con su voz', icono: 'plus', href: '#/situaciones/nueva' };
  const responder = { texto: 'Responder a mi familia', detalle: 'Ver lo que le enviaron y contestar', icono: 'message', href: '#/situaciones' };
  const verRespuestas = { texto: 'Ver si mi familia respondió', detalle: 'Abrir «Situaciones» y ver lo que le toca', icono: 'list', href: '#/situaciones' };
  const invitar = { texto: 'Invitar a un familiar', detalle: 'Crear un código para que entre sin contraseña', icono: 'user-plus', href: '#/familia/invitar' };
  const letra = { texto: 'Agrandar la letra', detalle: 'Elegir el tamaño y el contraste', icono: 'text-size', letra: true };
  const tareas = esCuidador(persona) ? [registrar, verRespuestas] : [responder, registrar];
  if (puedeInvitar(persona)) tareas.push(invitar);
  tareas.push(letra);
  return tareas;
}

function primeraVez(persona) {
  if (preferencias().guiaPrimeraVez === false) return '';
  return html`
    <section class="tarjeta tarjeta--apoyo bloque primera-vez" aria-labelledby="titulo-primera-vez" data-hu="HU46">
      <h2 id="titulo-primera-vez" tabindex="-1">¿Es su primera vez en AYLLU?</h2>
      <p>Elija qué quiere hacer. Le acompañamos paso a paso, con una ayuda corta en cada pantalla.</p>
      <ul class="accesos">
        ${tareasPrimeraVez(persona).map((t) => html`
          <li>
            ${t.letra
              ? html`<button type="button" class="acceso" data-accion="abrir-letra" aria-haspopup="dialog">
                  <span class="opcion-categoria__icono">${icono(t.icono)}</span>
                  <span class="acceso__texto"><span>${t.texto}</span><span class="acceso__detalle">${t.detalle}</span></span>
                </button>`
              : html`<a class="acceso" href="${t.href}" data-primera-vez>
                  <span class="opcion-categoria__icono">${icono(t.icono)}</span>
                  <span class="acceso__texto"><span>${t.texto}</span><span class="acceso__detalle">${t.detalle}</span></span>
                </a>`}
          </li>`)}
      </ul>
      <p><button type="button" class="boton boton--fantasma" data-accion="ocultar-primera-vez">${icono('x')}Ya conozco AYLLU, ocultar esto</button></p>
    </section>`;
}

export function vistaInicio() {
  const persona = usuarioActivo();
  const cuidador = esCuidador(persona);
  return {
    titulo: 'Inicio',
    seccion: 'inicio',
    contenido: html`
      <div class="pantalla">
        ${bandaSaludo(persona)}
        ${primeraVez(persona)}
        <div class="dos-columnas">
          <div class="bloque bloque--espacioso">
            ${cuidador
              ? html`${sinRespuestaTodavia(persona)}${situacionesRecientes()}${accesosRapidos()}`
              : html`${esperanSuRespuesta(persona)}${novedadesDesdeVisita(persona)}`}
          </div>
          ${lateralFamilia()}
        </div>
      </div>`,
    alMontar(contenedor) {
      const bloque = contenedor.querySelector('.primera-vez');
      if (!bloque) return;
      bloque.addEventListener('click', (evento) => {
        // Quien elige una tarea desde aquí la hace con las ayudas de cada paso (HU46 CA01)
        // Abre el panel "Letra" directamente: guardar una preferencia vuelve a pintar Inicio y,
        // con popovertarget, el botón desaparecía antes de abrir el panel (no pasaba nada)
        if (evento.target.closest('[data-accion="abrir-letra"]')) {
          const panel = document.getElementById('panel-aa');
          panel?.showPopover();
          panel?.querySelector('input[name="tamano-letra"]:checked')?.focus();
          return;
        }
        if (evento.target.closest('[data-primera-vez]') && preferencias().ayudasPasos === false) guardarPreferencia('ayudasPasos', true);
        if (evento.target.closest('[data-accion="ocultar-primera-vez"]')) {
          guardarPreferencia('guiaPrimeraVez', false);
          document.getElementById('titulo-inicio')?.focus();
          avisar('Listo. Si la necesita otra vez, está en «Ayuda».');
        }
      });
    },
  };
}
