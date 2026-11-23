// AYLLU · Landing (pages/index.html).
// Deja probar la letra y el contraste aquí mismo (HU41, HU42). Usa las mismas preferencias
// que la demo (ayllu:v1), así lo elegido se mantiene al entrar a la app.

import { preferencias, guardarPreferencia, suscribir } from './store.js';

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

// Menú plegable (< 1280 px): el botón dice "Menú" o "Cerrar"; Esc, un enlace o un clic fuera lo cierran
const barra = document.querySelector('.barra');
const botonMenu = $('menu-boton');
const menu = $('landing-nav');
const escritorio = matchMedia('(min-width: 80em)');

function abrirMenu(abrir) {
  menu.classList.toggle('abierta', abrir);
  botonMenu.setAttribute('aria-expanded', String(abrir));
  $('menu-boton-texto').textContent = abrir ? 'Cerrar' : 'Menú';
}

botonMenu.addEventListener('click', () => abrirMenu(botonMenu.getAttribute('aria-expanded') !== 'true'));
menu.addEventListener('click', (evento) => { if (evento.target.closest('a')) abrirMenu(false); });
document.addEventListener('keydown', (evento) => {
  if (evento.key === 'Escape' && menu.classList.contains('abierta')) {
    abrirMenu(false);
    botonMenu.focus();
  }
});
document.addEventListener('click', (evento) => {
  if (menu.classList.contains('abierta') && !barra.contains(evento.target)) abrirMenu(false);
});
// Al pasar a escritorio el menú se muestra en la barra: se reinicia el estado del botón
escritorio.addEventListener('change', () => {
  const focoEnMenu = menu.contains(document.activeElement);
  abrirMenu(false);
  if (!escritorio.matches && focoEnMenu) botonMenu.focus();
});

// Alto real de la barra fija: así el foco y los saltos a secciones no quedan debajo (WCAG 2.4.11)
new ResizeObserver(() => raiz.style.setProperty('--alto-barra', `${barra.offsetHeight}px`)).observe(barra);

// "Saltar al contenido": el foco va al <main>
document.querySelector('.saltar').addEventListener('click', (evento) => {
  evento.preventDefault();
  $('contenido').focus();
});
