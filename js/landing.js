// AYLLU · Landing (pages/index.html).
// Deja probar la letra y el contraste aquí mismo (HU41, HU42). Usa las mismas preferencias
// que la demo (ayllu:v1), así lo elegido se mantiene al entrar a la app.

import {
  preferencias, guardarPreferencia, suscribir, prepararEscenario, escenarioActual, invitacionPorCodigo, CODIGO_PRUEBA,
} from './store.js';

// Pruebas de usabilidad: el moderador abre index.html?escenario=abuela|papa|apoyo. Se preparan
// los datos y se quita el parámetro de la dirección, para que el participante vea la landing
// normal y que recargar la página no borre lo que va haciendo.
const escenario = new URLSearchParams(location.search).get('escenario');
if (escenario) {
  prepararEscenario(escenario);
  history.replaceState(null, '', location.pathname + location.hash);
}

// Escenario de apoyo: Carmen todavía no es parte de la familia, así que "Entrar a AYLLU" la lleva
// a escribir su código en vez de entrar como Rosa. Una vez que acepta, entra como ella misma.
if (escenarioActual() === 'apoyo' && invitacionPorCodigo(CODIGO_PRUEBA)) {
  for (const enlace of document.querySelectorAll('a[href="app.html#/inicio"]')) {
    enlace.href = 'app.html#/invitacion';
  }
}

const raiz = document.documentElement;
const $ = (id) => document.getElementById(id);

function aplicar() {
  const { tamanoLetra, altoContraste } = preferencias();
  if (tamanoLetra && tamanoLetra !== 'normal') raiz.dataset.textSize = tamanoLetra;
  else delete raiz.dataset.textSize;
  if (altoContraste) raiz.dataset.contrast = 'alto';
  else delete raiz.dataset.contrast;

  for (const opcion of document.querySelectorAll('input[name="tamano-letra"]')) {
    opcion.checked = opcion.value === (tamanoLetra ?? 'normal');
  }
  $('landing-contraste').checked = Boolean(altoContraste);
  $('landing-estado-contraste').textContent = altoContraste ? 'Activado' : 'Desactivado';
}

$('landing-letra').addEventListener('change', (evento) => guardarPreferencia('tamanoLetra', evento.target.value));
$('landing-contraste').addEventListener('change', (evento) => guardarPreferencia('altoContraste', evento.target.checked));

// También si se cambia en la demo abierta en otra pestaña
suscribir(aplicar);
aplicar();

// Barra: marca la sección que se está viendo (aria-current="true", subrayado molle)
const enlaces = [...document.querySelectorAll('.landing-nav a[href^="#"]')];
const porSeccion = new Map(enlaces.map((a) => [a.hash.slice(1), a]));
const observador = new IntersectionObserver((entradas) => {
  for (const entrada of entradas) {
    if (!entrada.isIntersecting) continue;
    for (const a of enlaces) a.removeAttribute('aria-current');
    porSeccion.get(entrada.target.id)?.setAttribute('aria-current', 'true');
  }
}, { rootMargin: '-45% 0px -50% 0px' });
for (const seccion of document.querySelectorAll('.landing-main section[id]')) observador.observe(seccion);

// El menú, el alto de la barra y "Saltar al contenido" viven en menu-landing.js (script clásico)
