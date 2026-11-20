// AYLLU · Acuerdos (fase 5, HU27):
// - AC-01 · Acuerdos vigentes: "Puede resolver sola" y "Consultar antes", con quién lo cambió y cuándo (CA03).
// - AC-02 · Crear o modificar acuerdo: tema y tipo con tarjetas; mover sin arrastrar (WCAG 2.5.7).

import {
  leer, usuarioActivo, integrante, acuerdo, nombreTipo, guardarAcuerdo, moverAcuerdo, puedeCambiarAcuerdos,
} from '../store.js';
import { html, cabecera, icono, avatar, mostrarError, limpiarError, cajaError, confirmar, avisar } from '../ui.js';
import { fechaHumana, hace, iso } from '../fechas.js';

const TIPOS = ['puede-resolver', 'consultar'];

function cuidadora() {
  return leer().integrantes.find((i) => i.rol === 'abuela' || i.rol === 'abuelo');
}

/** Qué significa cada tipo, dicho en palabras. */
function explicacion(tipo) {
  const quien = cuidadora()?.nombre ?? 'Quien cuida';
  return tipo === 'consultar'
    ? `${quien} pregunta a los padres antes de decidir.`
    : `${quien} decide y después le cuenta a la familia.`;
}

const nombre = (id) => integrante(id)?.nombre ?? 'Alguien';

// ==========================================================================================
// AC-01 · Acuerdos vigentes
// ==========================================================================================

function tarjetaAcuerdo(a, { puedeCambiar }) {
  const otro = a.tipo === 'consultar' ? 'puede-resolver' : 'consultar';
  const cambios = a.historial.length;
  return html`
    <li class="tarjeta acuerdo" id="acuerdo-${a.id}">
      <h3 class="acuerdo__tema">${a.tema}</h3>
      <p class="acuerdo__meta">
        ${avatar(integrante(a.autor))}
        <span>Lo cambió ${nombre(a.autor)} · <time datetime="${iso(a.fecha)}">${hace(a.fecha)}</time></span>
      </p>
      <details class="acuerdo__historial">
        <summary>${icono('clock')}Ver historial <span class="texto-suave">(${cambios} ${cambios === 1 ? 'cambio' : 'cambios'})</span></summary>
        <ol>
          ${a.historial.map((h) => html`
            <li><strong>${nombre(h.autor)}</strong> · <time datetime="${iso(h.fecha)}">${fechaHumana(h.fecha)}</time><br>${h.texto}</li>`)}
        </ol>
      </details>
      ${puedeCambiar ? html`
        <div class="acuerdo__acciones">
          <button type="button" class="boton boton--secundario" data-mover="${a.id}">
            ${icono('refresh')}Mover a «${nombreTipo(otro)}»<span class="visualmente-oculto">: ${a.tema}</span>
          </button>
          <a class="boton boton--fantasma" href="#/acuerdos/editar?id=${a.id}">${icono('pencil')}Cambiar<span class="visualmente-oculto"> ${a.tema}</span></a>
        </div>` : ''}
    </li>`;
}

function columna(tipo, acuerdos, opciones) {
  const lista = acuerdos.filter((a) => a.tipo === tipo).sort((a, b) => a.tema.localeCompare(b.tema, 'es'));
  return html`
    <section class="columna-acuerdos columna-acuerdos--${tipo}" aria-labelledby="titulo-${tipo}">
      <div class="columna-acuerdos__cabecera">
        <h2 id="titulo-${tipo}">${icono(tipo === 'consultar' ? 'message' : 'circle-check')}${nombreTipo(tipo)}</h2>
        <p>${explicacion(tipo)}</p>
      </div>
      ${lista.length
        ? html`<ul class="lista-acuerdos">${lista.map((a) => tarjetaAcuerdo(a, opciones))}</ul>`
        : html`<p class="vacio--simple vacio">Todavía no hay acuerdos aquí.</p>`}
    </section>`;
}

export function vistaAcuerdos() {
  const { acuerdos } = leer();
  const yo = usuarioActivo();
  const puedeCambiar = puedeCambiarAcuerdos(yo);
  const quien = cuidadora()?.nombre ?? 'quien cuida';

  return {
    titulo: 'Acuerdos',
    seccion: 'acuerdos',
    contenido: html`
      <div class="pantalla" data-hu="HU27">
        <div class="pantalla__cabecera pantalla__cabecera--accion">
          <div>
            <h1>Acuerdos</h1>
            <p>Lo que ${quien} puede resolver por su cuenta y lo que conviene consultar antes.</p>
          </div>
          ${puedeCambiar ? html`<a class="boton boton--primario" href="#/acuerdos/editar">${icono('plus')}Nuevo acuerdo</a>` : ''}
        </div>

        ${puedeCambiar ? '' : html`
          <p class="aviso aviso--info">${icono('info-circle')}<span>Los acuerdos los definen ${quien} y los padres. Usted puede verlos.</span></p>`}

        <div class="acuerdos" id="acuerdos">
          ${TIPOS.map((t) => columna(t, acuerdos, { puedeCambiar }))}
        </div>
      </div>`,

    alMontar(contenedor) {
      contenedor.querySelector('#acuerdos').addEventListener('click', async (evento) => {
        const boton = evento.target.closest('[data-mover]');
        if (!boton) return;
        const a = acuerdo(boton.dataset.mover);
        const destino = nombreTipo(a.tipo === 'consultar' ? 'puede-resolver' : 'consultar');
        const si = await confirmar({
          titulo: `¿Mover «${a.tema}» a «${destino}»?`,
          texto: `${explicacion(a.tipo === 'consultar' ? 'puede-resolver' : 'consultar')} La familia verá que usted lo cambió y cuándo.`,
          accion: 'Sí, mover',
          iconoAccion: 'refresh',
        });
        if (!si) return;
        moverAcuerdo(a.id);
        // El foco sigue al acuerdo en su nueva columna
        document.querySelector(`#acuerdo-${a.id} [data-mover]`)?.focus();
        avisar(`Listo. «${a.tema}» ahora está en «${destino}».`);
      });
    },
  };
}

// ==========================================================================================
// AC-02 · Crear o modificar acuerdo
// ==========================================================================================

let borrador = null;  // { id, tema, tipo, tocado }

const MENSAJES = {
  tema: 'Escriba de qué trata el acuerdo. Por ejemplo: Fiebre leve.',
  tipo: 'Elija si puede resolverlo por su cuenta o si conviene consultar antes.',
};

export function vistaEditarAcuerdo({ query }) {
  const yo = usuarioActivo();
  if (!puedeCambiarAcuerdos(yo)) {
    return {
      titulo: 'Acuerdos',
      seccion: 'acuerdos',
      contenido: html`
        <div class="pantalla pantalla--flujo">
          ${cabecera('Los acuerdos los definen quien cuida y los padres', 'Usted puede verlos en Acuerdos.')}
          <p><a class="boton boton--secundario" href="#/acuerdos">${icono('arrow-left')}Volver a Acuerdos</a></p>
        </div>`,
    };
  }

  const id = query.get('id');
  const existente = id ? acuerdo(id) : null;
  if (!borrador || borrador.id !== (existente?.id ?? null)) {
    borrador = { id: existente?.id ?? null, tema: existente?.tema ?? '', tipo: existente?.tipo ?? null, tocado: false };
  }
  const titulo = existente ? 'Cambiar acuerdo' : 'Nuevo acuerdo';

  return {
    titulo,
    seccion: 'acuerdos',
    contenido: html`
      <div class="pantalla pantalla--flujo" data-hu="HU27 HU48">
        <p><a class="boton boton--fantasma volver" href="#/acuerdos" data-salir>${icono('arrow-left')}Acuerdos</a></p>
        ${cabecera(titulo, 'La familia verá quién lo cambió y cuándo.')}

        <form class="flujo" id="form-acuerdo" novalidate>
          <div class="paso__cuerpo">
            <div class="campo">
              <label for="tema">¿De qué trata?</label>
              <p class="campo__ayuda" id="tema-ayuda">Pocas palabras. Por ejemplo: «Fiebre leve» o «Gastos mayores a S/ 100».</p>
              <input type="text" id="tema" name="tema" class="entrada" maxlength="80" required autocomplete="off"
                aria-describedby="tema-ayuda" aria-invalid="false" value="${borrador.tema}">
              ${cajaError('tema')}
            </div>

            <fieldset class="campo campo--grupo" id="tipo">
              <legend>¿Qué se acordó?</legend>
              ${cajaError('tipo')}
              <div class="categorias">
                ${TIPOS.map((t) => html`
                  <label class="opcion-categoria opcion-categoria--rol">
                    <input type="radio" name="tipo" value="${t}" ${borrador.tipo === t ? 'checked' : ''}>
                    <span class="opcion-categoria__caja">
                      <span class="opcion-categoria__icono">${icono(t === 'consultar' ? 'message' : 'circle-check')}</span>
                      <span class="opcion-categoria__nombre">${nombreTipo(t)}</span>
                      <span class="opcion-categoria__descripcion">${explicacion(t)}</span>
                    </span>
                  </label>`)}
              </div>
            </fieldset>
          </div>

          <div class="flujo__acciones">
            <div class="flujo__secundarias">
              <a class="boton boton--fantasma" href="#/acuerdos" data-salir>${icono('x')}Cancelar</a>
            </div>
            <button type="submit" class="boton boton--primario">${icono('check')}Guardar acuerdo</button>
          </div>
        </form>
      </div>`,

    alMontar(contenedor) {
      const form = contenedor.querySelector('#form-acuerdo');
      const campo = form.querySelector('#tema');
      const grupo = form.querySelector('#tipo');

      for (const enlace of contenedor.querySelectorAll('[data-salir]')) {
        enlace.addEventListener('click', () => { borrador = null; });
      }
      campo.addEventListener('input', () => {
        borrador.tema = campo.value;
        borrador.tocado = true;
        if (campo.value.trim()) limpiarError(campo);
      });
      campo.addEventListener('blur', () => {
        if (borrador?.tocado && !campo.value.trim()) mostrarError(campo, MENSAJES.tema, { anunciarlo: true });
      });
      form.addEventListener('change', (evento) => {
        if (evento.target.name !== 'tipo') return;
        borrador.tipo = evento.target.value;
        limpiarError(grupo);
      });

      form.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        const errores = [];
        if (!borrador.tema.trim()) { mostrarError(campo, MENSAJES.tema); errores.push(campo); }
        if (!borrador.tipo) { mostrarError(grupo, MENSAJES.tipo); errores.push(grupo.querySelector('input')); }
        if (errores.length) { errores[0].focus(); return; }

        const tema = borrador.tema.trim();
        if (existente && existente.tema === tema && existente.tipo === borrador.tipo) {
          borrador = null;
          location.hash = '#/acuerdos';
          avisar('No hubo cambios. El acuerdo sigue igual.', { icono: 'info-circle' });
          return;
        }
        const si = await confirmar({
          titulo: existente ? '¿Guardar el cambio?' : '¿Guardar el acuerdo?',
          texto: `«${tema}» quedará en «${nombreTipo(borrador.tipo)}». ${explicacion(borrador.tipo)}`,
          accion: 'Sí, guardar',
        });
        if (!si) return;
        const { guardado } = guardarAcuerdo({ id: borrador.id, tema, tipo: borrador.tipo });
        borrador = null;
        location.hash = '#/acuerdos';
        if (guardado) avisar('Listo. La familia verá el acuerdo con su nombre y la fecha.');
        else avisar('El acuerdo se guardó, pero este navegador no pudo guardarlo.', { icono: 'alert-circle' });
      });
    },
  };
}

document.addEventListener('ayllu:pantalla', (evento) => {
  if (evento.detail.camino !== '/acuerdos/editar') borrador = null;
});
