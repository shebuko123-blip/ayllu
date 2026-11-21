// AYLLU · Situaciones (fases 2 y 3):
// - SIT-01 · Lista e historial con filtros (HU17, HU42).
// - SIT-02 · Registrar en 3 pasos: qué pasó, cuéntelo, revisar y enviar (HU09, HU10, HU15, HU25).
// - SIT-03 · Detalle con el hilo, revisión, respuesta y cierre (fase 3: HU26, HU29, HU33, HU34).

import {
  leer, integrante, usuarioActivo, usuarioActivoId, situacion, situacionesOrdenadas, estadoGeneral, cambiosDeEstado, ESTADOS_GENERALES,
  destinatariosPosibles, destinatariosPorDefecto, registrarSituacion, diaLocal,
  respondio, debeMarcarRevisada, puedeVer, puedeCerrar,
  pendienteDeRespuesta, esImportanteAbierta, puedeCambiarImportante, cambiarImportante, enviarSituacion, sinRespuesta,
  ultimaDecision, opinionPendiente, registrarDecision, puedeDecidir, acuerdoQueAplica, nombreTipo, marcarRevisada, responder, cerrarSituacion, reabrirSituacion,
} from '../store.js';
import { refrescar } from '../router.js';
import {
  html, pintar, cabecera, icono, avatar, estadoVacio, etiquetaCategoria, etiquetaImportante, etiquetaPideRespuesta, etiquetaEstado, etiquetasRevision,
  CATEGORIAS, listaNombres, mostrarError, limpiarError, cajaError, confirmar, avisar, anunciar, indicadorPasos,
} from '../ui.js';
import { fechaHumana, fechaDelDia, iso } from '../fechas.js';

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

/** Estado general + estado de revisión (HU29, HU33). En la tarjeta, la revisión se omite si ya está atendida. */
function estados(s, { conRevision = true } = {}) {
  const yoId = usuarioActivoId();
  return html`
    <div class="estados" data-hu="HU29 HU33">
      ${etiquetaEstado(s)}
      ${conRevision ? etiquetasRevision(s, yoId, { esperaSuRespuesta: esperaSuRespuesta(s, yoId) }) : ''}
    </div>`;
}

// El filtro elegido se recuerda mientras la pestaña esté abierta (al volver del detalle sigue igual)
let filtroActual = 'todas';

// HU17 CA04: el historial se muestra de 10 en 10; "Ver 10 más" trae las siguientes
const POR_GRUPO = 10;
let mostradas = POR_GRUPO;

/** Tarjeta de situación: toda la tarjeta lleva al detalle, pero el enlace es solo el título. */
export function tarjetaSituacion(s) {
  const autor = integrante(s.autor);
  return html`
    <li>
      <article class="tarjeta-situacion ${s.importante ? 'tarjeta-situacion--importante' : ''}" data-hu="HU17 HU33">
        <div class="tarjeta-situacion__etiquetas">
          ${etiquetaCategoria(s.categoria)}
          ${s.importante ? etiquetaImportante() : ''}
          ${pendienteDeRespuesta(s) ? etiquetaPideRespuesta('Pendiente de respuesta') : ''}
        </div>
        <h3 class="tarjeta-situacion__titulo">
          <a href="#/situaciones/${s.id}">${s.titulo}</a>
        </h3>
        ${s.descripcion ? html`<p class="tarjeta-situacion__resumen">${s.descripcion}</p>` : ''}
        <p class="tarjeta-situacion__meta">
          ${avatar(autor)}
          <span>${s.autor === usuarioActivoId() ? 'Usted' : autor?.nombre} · <time datetime="${iso(s.creadaEn)}">${fechaHumana(s.creadaEn)}</time></span>
        </p>
        ${estados(s, { conRevision: s.estado !== 'cerrada' })}
      </article>
    </li>`;
}

function resultados(filtro) {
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

  // Importantes abiertas primero (HU15 CA05); cada grupo se muestra de 10 en 10 (HU17 CA04, 05 sección 2)
  const todasImportantes = lista.filter(esImportanteAbierta);
  const todasDemas = lista.filter((s) => !esImportanteAbierta(s));
  const grupos = [
    { titulo: 'Importantes', items: todasImportantes.slice(0, mostradas), hu: 'HU15' },
    { titulo: todasImportantes.length ? 'Las demás' : 'De la más reciente a la más antigua', items: todasDemas.slice(0, mostradas), hu: 'HU17' },
  ].filter((g) => g.items.length);
  const visibles = grupos.flatMap((g) => g.items);
  const faltan = Math.max(todasImportantes.length, todasDemas.length) - mostradas;

  return html`
    ${grupos.map((g, i) => html`
      <section class="grupo-situaciones" aria-labelledby="grupo-${i}" data-hu="${g.hu}">
        <h2 id="grupo-${i}" class="grupo-situaciones__titulo">${g.titulo}</h2>
        <ul class="lista-situaciones">${g.items.map(tarjetaSituacion)}</ul>
      </section>`)}
    <div class="ver-mas" data-hu="HU17">
      <p class="texto-suave">Se ${visibles.length === 1 ? 'muestra' : 'muestran'} ${visibles.length} de ${lista.length}.</p>
      ${faltan ? html`<button type="button" class="boton boton--secundario" data-accion="ver-mas">${icono('plus')}Ver ${Math.min(POR_GRUPO, faltan)} más</button>` : ''}
    </div>`;
}

function textoResultado(filtro) {
  const n = situacionesOrdenadas().filter(FILTROS[filtro].cumple).length;
  const cuantas = n === 1 ? '1 situación' : `${n} situaciones`;
  return filtro === 'todas' ? `Se muestran todas: ${cuantas}.` : `${FILTROS[filtro].nombre}: ${cuantas}.`;
}

export function vistaSituaciones() {
  const todas = situacionesOrdenadas();
  if (!FILTROS[filtroActual]) filtroActual = 'todas';

  return {
    titulo: 'Situaciones',
    seccion: 'situaciones',
    contenido: html`
      <div class="pantalla" data-hu="HU17">
        ${cabecera('Situaciones', `Todo lo que pasa con ${menor()}, guardado en un solo lugar.`)}

        <!-- HU18 (fase 7): aquí va el buscador por palabra -->

        <div class="filtros" role="group" aria-label="Mostrar">
          ${Object.entries(FILTROS).map(([clave, f]) => html`
            <button type="button" class="filtro" data-filtro="${clave}" aria-pressed="${clave === filtroActual}">
              ${f.nombre}
              <span class="filtro__numero">${todas.filter(f.cumple).length}</span>
            </button>`)}
        </div>

        <div class="resultados" id="resultados">${resultados(filtroActual)}</div>
      </div>`,
    alMontar(contenedor) {
      contenedor.querySelector('.pantalla').addEventListener('click', (evento) => {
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
  };
}

function hayAlgoEscrito() {
  return Boolean(borrador && (borrador.titulo.trim() || borrador.descripcion.trim() || borrador.motivoOtro.trim() || borrador.curso.trim()));
}

// --- Paso 1 · ¿Qué pasó? -------------------------------------------------------------------

function paso1() {
  return html`
    <fieldset class="campo campo--grupo" id="categoria" data-hu="HU09 HU10">
      <legend class="paso__titulo" id="paso-titulo" tabindex="-1">¿De qué trata?</legend>
      <p class="campo__ayuda ayuda-paso">Elija una opción. Podrá cambiarla después sin perder lo que escriba.</p>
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

function paso2() {
  const destino = listaNombres(borrador.enviadaA.map(nombre)) || 'su familia';
  return html`
    <div class="paso__cuerpo">
      <h2 class="paso__titulo" id="paso-titulo" tabindex="-1">Cuéntelo</h2>

      <div class="caminos" role="group" aria-label="Cómo quiere contarlo">
        <button type="button" class="camino" aria-pressed="true">
          ${icono('pencil')}<span class="camino__nombre">Escribir</span>
        </button>
        <button type="button" class="camino" aria-disabled="true" aria-describedby="voz-pronto" data-hu="HU12">
          ${icono('microphone')}<span class="camino__nombre">Grabar nota de voz</span>
        </button>
      </div>
      <p class="campo__ayuda aviso-voz" id="voz-pronto">${icono('info-circle')} Muy pronto podrá contarlo con su voz. Por ahora, escríbalo.</p>

      ${campoMotivo()}

      <div class="campo">
        <label for="titulo">¿Qué pasó, en pocas palabras?</label>
        <p class="campo__ayuda ayuda-paso" id="titulo-ayuda">Por ejemplo: «${menor()} tiene fiebre desde la tarde».</p>
        <input type="text" id="titulo" name="titulo" class="entrada" maxlength="120" required
          autocomplete="off" aria-describedby="titulo-ayuda" aria-invalid="false" value="${borrador.titulo}">
        ${cajaError('titulo')}
      </div>

      <div class="campo">
        <label for="descripcion">Cuéntelo con más detalle <span class="campo__opcional">(si quiere)</span></label>
        <p class="campo__ayuda ayuda-paso" id="descripcion-ayuda">Qué hizo usted, qué necesita saber ${destino} o qué hay que decidir.</p>
        <textarea id="descripcion" name="descripcion" class="entrada entrada--larga" maxlength="1000" rows="5"
          aria-describedby="descripcion-ayuda">${borrador.descripcion}</textarea>
      </div>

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
            <p class="resumen__titulo">${borrador.titulo}</p>
            ${borrador.descripcion ? html`<p class="resumen__texto">${borrador.descripcion}</p>` : ''}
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
    if (!borrador.titulo.trim()) {
      errores.push(form.querySelector('#titulo'));
      mostrarError(errores.at(-1), MENSAJES.titulo);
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
  borrador = null;
  location.hash = '#/situaciones';
}

function enviar() {
  const { id, guardado } = registrarSituacion({
    categoria: borrador.categoria,
    titulo: borrador.titulo,
    descripcion: borrador.descripcion,
    importante: borrador.importante,
    enviadaA: borrador.enviadaA,
    motivo: textoMotivo(),
    fecha: borrador.fecha,
    curso: borrador.curso,
    requiereRespuesta: borrador.requiereRespuesta,
  });
  const nombres = listaNombres(borrador.enviadaA.map(nombre));
  const varios = borrador.enviadaA.length > 1;
  borrador = null;
  location.hash = `#/situaciones/${id}`;
  if (guardado) {
    avisar(`Listo. ${nombres} recibirá${varios ? 'n' : ''} la situación y usted verá cuando la ${varios ? 'revisen' : 'revise'}.`);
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
        if (boton.dataset.accion === 'atras') irAPaso(borrador.paso - 1);
        else if (boton.dataset.accion === 'cancelar') cancelar();
        else if (boton.dataset.irPaso) irAPaso(Number(boton.dataset.irPaso), { enfocar: boton.dataset.enfocar });
        else if (boton.getAttribute('aria-disabled') === 'true') evento.preventDefault();
      });

      // Lo escrito se guarda en el borrador en cada tecla (nada se pierde al cambiar de paso)
      form.addEventListener('input', (evento) => {
        const campo = evento.target;
        if (campo.name === 'motivoOtro' || campo.name === 'curso') {
          borrador[campo.name] = campo.value;
          if (campo.value.trim() && campo.getAttribute('aria-invalid') === 'true') limpiarError(campo);
        }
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
        if (borrador.tocados.has('titulo') && !evento.target.value.trim()) {
          mostrarError(evento.target, MENSAJES.titulo, { anunciarlo: true });
        }
      });
    },
  };
}

// ==========================================================================================
// SIT-03 · Detalle de situación con el hilo (versión base)
// ==========================================================================================

/** Qué dice cada evento del hilo: quién, qué y (aparte) cuándo. */
function textoEvento(e, s) {
  const quien = nombre(e.autor);
  switch (e.tipo) {
    case 'registrada': return `Registrada por ${quien}`;
    case 'enviada': return `${quien} la envió a ${listaNombres((e.a ?? s.enviadaA).map(nombre))}`;
    case 'revisada': return `${quien} la vio`;
    case 'respuesta': return `${quien} respondió`;
    case 'decision': return `${quien} registró una decisión${e.pideOpinion ? ' y pidió opinión' : ''}`;
    case 'cerrada': return `${quien} la cerró`;
    case 'corregida': return `${quien} la corrigió`;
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
  const titulo = decision ? `${nombre(decision.autor)} ya la atendió` : yaRespondi ? 'Usted ya respondió' : 'Responder';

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
    </section>`;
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
      <h2 id="titulo-decidir" class="titulo-chico">${hayDecision ? 'Agregar otra decisión' : 'Registrar decisión'}</h2>
      <p class="texto-suave">Cuente qué hizo o qué decidió.${destino ? ` ${destino} lo verá en el hilo.` : ''}</p>
      <form class="campo" id="form-decidir" novalidate>
        <label for="decision">¿Qué decidió?</label>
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
    <section class="acciones-detalle" aria-label="Otras acciones" data-hu="HU34">
      <button type="button" class="boton ${cerrarEsPrincipal ? 'boton--primario' : 'boton--secundario'}" data-accion="cerrar">
        ${icono('circle-check')}Cerrar situación
      </button>
      ${!cerrarEsPrincipal && !soyDestino ? html`<p class="texto-suave">Ciérrela cuando ya esté atendida, aunque no le hayan respondido.</p>` : ''}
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
  const boton = evento.target.closest('[data-accion]');
  if (!boton) return;
  // Otra pestaña pudo cambiarla después de pintar: se decide con lo que está guardado ahora
  const s = situacion(pintada.id) ?? pintada;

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
        </header>

        ${s.descripcion ? html`
          <section class="detalle__contenido" aria-label="Lo que contó ${autor?.nombre}">
            <p>${s.descripcion}</p>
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
      // HU29: al abrirla por primera vez, quien la escribió verá "Jorge la vio" (en vivo, en su pestaña)
      if (debeMarcarRevisada(s, yo.id)) setTimeout(() => marcarRevisada(s.id, yo.id), 0);

      contenedor.querySelector('.detalle').addEventListener('click', (evento) => alAccionar(evento, s));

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
