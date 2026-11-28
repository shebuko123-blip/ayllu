// AYLLU · Menú de la landing (pages/index.html).
// Script clásico (no módulo): así el menú funciona también si la página se abre con doble
// clic (file://), donde el navegador bloquea los módulos como landing.js.
(function () {
  var raiz = document.documentElement;
  var barra = document.querySelector('.barra');
  var botonMenu = document.getElementById('menu-boton');
  var menu = document.getElementById('landing-nav');
  var texto = document.getElementById('menu-boton-texto');
  var escritorio = matchMedia('(min-width: 80em)');

  // Menú plegable (< 1280 px): el botón dice "Menú" o "Cerrar"; Esc, un enlace o un clic fuera lo cierran
  function abrirMenu(abrir) {
    menu.classList.toggle('abierta', abrir);
    botonMenu.setAttribute('aria-expanded', String(abrir));
    texto.textContent = abrir ? 'Cerrar' : 'Menú';
  }

  botonMenu.addEventListener('click', function () {
    abrirMenu(botonMenu.getAttribute('aria-expanded') !== 'true');
  });
  menu.addEventListener('click', function (evento) {
    if (evento.target.closest('a')) abrirMenu(false);
  });
  document.addEventListener('keydown', function (evento) {
    if (evento.key === 'Escape' && menu.classList.contains('abierta')) {
      abrirMenu(false);
      botonMenu.focus();
    }
  });
  document.addEventListener('click', function (evento) {
    if (menu.classList.contains('abierta') && !barra.contains(evento.target)) abrirMenu(false);
  });
  // Al pasar a escritorio el menú se muestra en la barra: se reinicia el estado del botón
  escritorio.addEventListener('change', function () {
    var focoEnMenu = menu.contains(document.activeElement);
    abrirMenu(false);
    if (!escritorio.matches && focoEnMenu) botonMenu.focus();
  });

  // Alto real de la barra fija: así el foco y los saltos a secciones no quedan debajo (WCAG 2.4.11)
  new ResizeObserver(function () {
    raiz.style.setProperty('--alto-barra', barra.offsetHeight + 'px');
  }).observe(barra);

  // "Saltar al contenido": el foco va al <main>
  document.querySelector('.saltar').addEventListener('click', function (evento) {
    evento.preventDefault();
    document.getElementById('contenido').focus();
  });
})();
