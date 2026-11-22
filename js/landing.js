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

// "Saltar al contenido": el foco va al <main>
document.querySelector('.saltar').addEventListener('click', (evento) => {
  evento.preventDefault();
  $('contenido').focus();
});
