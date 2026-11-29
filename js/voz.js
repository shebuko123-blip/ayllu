// AYLLU · Voz.
// - Grabar una nota de voz (HU12) con MediaRecorder, con su versión escrita en paralelo (HU13)
//   gracias a SpeechRecognition (solo Chrome y Edge; si no está, la nota se guarda sin texto, CA05).
// - Leer en voz alta (HU43) con speechSynthesis: pausar, seguir, detener y velocidad.
//   Se lee frase por frase: así "Pausar" y "Seguir" funcionan igual en todos los navegadores
//   (en Android pause() no existe y en Chrome las frases largas se cortan solas).

// ==========================================================================================
// Grabación (HU12) y versión escrita (HU13)
// ==========================================================================================

export const MAX_SEGUNDOS = 120;   // 2 minutos: una nota más larga no cabe en localStorage
export const MIN_SEGUNDOS = 2;     // una nota más corta no se guarda (HU26 escenario 3)

const Reconocimiento = window.SpeechRecognition ?? window.webkitSpeechRecognition;

export function puedeGrabar() {
  return Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
}

export function puedeTranscribir() {
  return Boolean(Reconocimiento);
}

function comoDataUrl(blob) {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(lector.result);
    lector.onerror = () => rechazar(lector.error);
    lector.readAsDataURL(blob);
  });
}

/**
 * Empieza a grabar. Pide el micrófono (el navegador muestra su permiso la primera vez).
 * Devuelve { detener, cancelar } o lanza un error si no hay micrófono o no hay permiso.
 *
 * - alNivel(0…1): volumen actual, para la barra de nivel.
 * - alTexto(texto): lo que se va entendiendo, mientras habla.
 * - alTerminar({ url, duracion, transcripcion, sinTexto, porTiempo }): al detener.
 *   transcripcion es null si no se pudo pasar a texto; sinTexto dice por qué ("no-disponible" o "fallo").
 */
export async function empezarGrabacion({ alNivel, alTexto, alTerminar } = {}) {
  // En el celular (Chrome en Android) el micrófono no se comparte: si la grabación lo toma primero,
  // la transcripción se queda sin audio. Por eso ahí la transcripción empieza antes que la grabación.
  const tactil = matchMedia('(pointer: coarse)').matches;
  let terminado = false;

  // Versión escrita en paralelo (HU13)
  let reconocedor = null;
  let textoFinal = '';
  let provisional = '';   // lo que aún no se confirmó: si nunca llega la versión final, se usa esta
  let falloTexto = false;
  let reconocedorTerminado = Promise.resolve();
  let avisarFinReconocedor = () => {};
  const iniciarReconocedor = () => {
    try { reconocedor.start(); return true; } catch { falloTexto = true; avisarFinReconocedor(); return false; }
  };
  function iniciarTranscripcion() {
    if (!Reconocimiento) return;
    reconocedor = new Reconocimiento();
    reconocedor.lang = 'es-PE';
    reconocedor.continuous = true;
    reconocedor.interimResults = true;
    let avisarFin;
    reconocedorTerminado = new Promise((r) => { avisarFin = r; });
    avisarFinReconocedor = () => avisarFin();
    // En el celular, Chrome vuelve a mandar resultados ya confirmados: se recalcula la sesión
    // completa en cada evento en vez de ir sumando, así ninguna frase sale repetida
    reconocedor.onresult = (evento) => {
      let confirmado = '';
      provisional = '';
      for (const resultado of evento.results) {
        if (resultado.isFinal) confirmado += `${resultado[0].transcript.trim()} `;
        else provisional += resultado[0].transcript;
      }
      provisional = `${confirmado}${provisional}`;
      alTexto?.(`${textoFinal}${provisional}`.trim());
    };
    reconocedor.onerror = (evento) => {
      // "no-speech" solo significa silencio: se sigue escuchando
      if (evento.error !== 'no-speech' && evento.error !== 'aborted') {
        falloTexto = true;
        console.warn('AYLLU · no se pudo pasar la voz a texto:', evento.error);
      }
    };
    reconocedor.onend = () => {
      // Lo que quedó sin confirmar al cortarse no se pierde
      if (provisional.trim()) { textoFinal += `${provisional.trim()} `; provisional = ''; }
      // Chrome corta el reconocimiento tras un silencio: mientras se graba, se retoma
      if (!terminado && !falloTexto) {
        if (iniciarReconocedor()) return;
      }
      avisarFin();
    };
    iniciarReconocedor();
  }

  if (tactil) iniciarTranscripcion();
  let flujo;
  try {
    flujo = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
  } catch (error) {
    terminado = true;
    try { reconocedor?.abort(); } catch { /* ya estaba detenido */ }
    throw error;
  }

  let grabadora;
  try {
    grabadora = new MediaRecorder(flujo, { audioBitsPerSecond: 32000 });
  } catch {
    grabadora = new MediaRecorder(flujo);
  }

  const partes = [];
  const inicio = performance.now();
  let porTiempo = false;

  // Nivel de volumen (una barra simple; sin animación propia)
  let contexto = null;
  let cuadro = 0;
  try {
    contexto = new AudioContext();
    const analizador = contexto.createAnalyser();
    analizador.fftSize = 512;
    contexto.createMediaStreamSource(flujo).connect(analizador);
    const muestras = new Uint8Array(analizador.fftSize);
    const medir = () => {
      analizador.getByteTimeDomainData(muestras);
      let suma = 0;
      for (const m of muestras) suma += ((m - 128) / 128) ** 2;
      alNivel?.(Math.min(1, Math.sqrt(suma / muestras.length) * 4));
      cuadro = requestAnimationFrame(medir);
    };
    medir();
  } catch { /* sin barra de nivel: la grabación sigue igual */ }

  if (!tactil) iniciarTranscripcion();

  grabadora.ondataavailable = (evento) => { if (evento.data.size) partes.push(evento.data); };

  let cancelado = false;
  grabadora.onstop = async () => {
    cancelAnimationFrame(cuadro);
    contexto?.close();
    for (const pista of flujo.getTracks()) pista.stop();
    if (cancelado) return;
    const duracion = Math.round((performance.now() - inicio) / 1000);
    // Se espera a que llegue el último pedazo de texto (Chrome lo procesa en línea y puede tardar)
    await Promise.race([reconocedorTerminado, new Promise((r) => setTimeout(r, 5000))]);
    const blob = new Blob(partes, { type: grabadora.mimeType || 'audio/webm' });
    const url = await comoDataUrl(blob);
    const texto = `${textoFinal}${provisional}`.trim();
    alTerminar?.({
      url,
      duracion,
      transcripcion: texto || null,
      sinTexto: texto ? null : (Reconocimiento ? 'fallo' : 'no-disponible'),
      porTiempo,
    });
  };

  const limite = setTimeout(() => { porTiempo = true; detener(); }, MAX_SEGUNDOS * 1000);
  grabadora.start(1000);

  function parar() {
    if (terminado) return;
    terminado = true;
    clearTimeout(limite);
    try { reconocedor?.stop(); } catch { /* ya estaba detenido */ }
    if (grabadora.state !== 'inactive') grabadora.stop();
  }

  function detener() { parar(); }
  function cancelar() { cancelado = true; parar(); }

  return { detener, cancelar, inicio };
}

/**
 * Dictado sin grabar audio (HU13 CA05): si la transcripción falló durante la nota (pasa en
 * algunos celulares, donde grabar y transcribir a la vez se estorban), la persona lo dice otra vez
 * y solo se pasa a texto. alTexto(texto) mientras habla; alTerminar(texto) al final.
 */
export function dictar({ alTexto, alTerminar } = {}) {
  const reconocedor = new Reconocimiento();
  reconocedor.lang = 'es-PE';
  reconocedor.continuous = true;
  reconocedor.interimResults = true;
  let acumulado = '';
  let sesion = '';
  let terminado = false;
  reconocedor.onresult = (evento) => {
    sesion = [...evento.results].map((r) => r[0].transcript.trim()).join(' ');
    alTexto?.(`${acumulado}${sesion}`.trim());
  };
  reconocedor.onerror = (evento) => {
    if (evento.error !== 'no-speech' && evento.error !== 'aborted') terminado = true;
  };
  reconocedor.onend = () => {
    if (sesion) { acumulado += `${sesion} `; sesion = ''; }
    if (!terminado) {
      try { reconocedor.start(); return; } catch { /* se termina */ }
    }
    alTerminar?.(acumulado.trim());
  };
  reconocedor.start();
  return { detener() { terminado = true; try { reconocedor.stop(); } catch { alTerminar?.(acumulado.trim()); } } };
}

/** Explica en palabras simples por qué no se pudo grabar (heurística 9). */
export function mensajeErrorMicrofono() {
  return 'No pudimos usar el micrófono. Puede escribir lo que pasó.';
}

/** 75 → "1:15" */
export function duracionTexto(segundos = 0) {
  const s = Math.max(0, Math.round(segundos));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 75 → "1 minuto y 15 segundos" (para lectores de pantalla) */
export function duracionHablada(segundos = 0) {
  const s = Math.max(0, Math.round(segundos));
  const min = Math.floor(s / 60);
  const seg = s % 60;
  const partes = [];
  if (min) partes.push(`${min} ${min === 1 ? 'minuto' : 'minutos'}`);
  if (seg || !min) partes.push(`${seg} ${seg === 1 ? 'segundo' : 'segundos'}`);
  return partes.join(' y ');
}

// ==========================================================================================
// Lectura en voz alta (HU43)
// ==========================================================================================

const sintesis = window.speechSynthesis;

export const VELOCIDADES = {
  lenta: { nombre: 'Lenta', valor: 0.75 },
  normal: { nombre: 'Normal', valor: 0.95 },
  rapida: { nombre: 'Rápida', valor: 1.2 },
};

export function puedeLeer() {
  return Boolean(sintesis && window.SpeechSynthesisUtterance);
}

function vozEspanol() {
  const voces = sintesis.getVoices();
  return voces.find((v) => v.lang === 'es-PE')
    ?? voces.find((v) => v.lang?.startsWith('es-4'))   // es-419 (Latinoamérica)
    ?? voces.find((v) => v.lang?.startsWith('es-US') || v.lang?.startsWith('es-MX'))
    ?? voces.find((v) => v.lang?.startsWith('es'))
    ?? null;
}

/** Parte un texto en frases cortas (cada una se lee por separado). */
export function enFrases(texto) {
  return String(texto ?? '')
    .split(/\n+|(?<=[.!?…])\s+/)
    .map((f) => f.trim())
    .filter(Boolean);
}

// Una sola lectura a la vez en toda la app: la de una situación o la de "Escuchar esta pantalla"
const lectura = {
  duenio: null,          // "situacion:s-fiebre", "pantalla"…
  frases: [],
  indice: 0,
  estado: 'detenido',    // "detenido" | "leyendo" | "pausado"
  velocidad: 'normal',
  alCambiar: null,
  turno: 0,              // cada cancel() deja eventos viejos sin efecto
};

function avisarCambio() {
  lectura.alCambiar?.(lectura.estado);
}

function hablarFraseActual() {
  const turno = ++lectura.turno;
  sintesis.cancel();
  const frase = new SpeechSynthesisUtterance(lectura.frases[lectura.indice]);
  frase.lang = 'es-PE';
  const voz = vozEspanol();
  if (voz) frase.voice = voz;
  frase.rate = VELOCIDADES[lectura.velocidad].valor;
  const siguiente = () => {
    if (turno !== lectura.turno || lectura.estado !== 'leyendo') return;
    lectura.indice += 1;
    if (lectura.indice < lectura.frases.length) hablarFraseActual();
    else detenerLectura();
  };
  frase.onend = siguiente;
  frase.onerror = (evento) => {
    if (evento.error === 'interrupted' || evento.error === 'canceled') return;
    siguiente();
  };
  sintesis.speak(frase);
}

/** Empieza a leer. Si otra lectura estaba en curso, se detiene y su dueño se entera. */
export function leerEnVoz(duenio, frases, { alCambiar } = {}) {
  if (!puedeLeer() || !frases.length) return false;
  detenerLectura();
  Object.assign(lectura, { duenio, frases, indice: 0, estado: 'leyendo', alCambiar });
  avisarCambio();
  hablarFraseActual();
  return true;
}

/** Deja de hablar y recuerda en qué frase iba (HU43 CA03). */
export function pausarLectura() {
  if (lectura.estado !== 'leyendo') return;
  lectura.estado = 'pausado';
  lectura.turno += 1;
  sintesis.cancel();
  avisarCambio();
}

/** Sigue desde la frase en que se pausó. */
export function seguirLectura() {
  if (lectura.estado !== 'pausado') return;
  lectura.estado = 'leyendo';
  avisarCambio();
  hablarFraseActual();
}

export function detenerLectura() {
  if (!puedeLeer()) return;
  lectura.turno += 1;
  sintesis.cancel();
  if (lectura.estado === 'detenido') return;
  const alCambiar = lectura.alCambiar;
  Object.assign(lectura, { duenio: null, frases: [], indice: 0, estado: 'detenido', alCambiar: null });
  alCambiar?.('detenido');
}

/** HU43 CA05: cambia la velocidad; si está leyendo, repite la frase actual con la nueva velocidad. */
export function cambiarVelocidad(clave) {
  if (!VELOCIDADES[clave]) return;
  lectura.velocidad = clave;
  if (lectura.estado === 'leyendo') hablarFraseActual();
}

export function velocidadActual() {
  return lectura.velocidad;
}

/** Estado de la lectura para un dueño: "detenido" si lo que se lee es de otro. */
export function estadoLectura(duenio) {
  return lectura.duenio === duenio ? lectura.estado : 'detenido';
}

/** Para que una pantalla vuelta a pintar siga recibiendo los cambios de su lectura. */
export function escucharLectura(duenio, alCambiar) {
  if (lectura.duenio === duenio) lectura.alCambiar = alCambiar;
}

// Algunas voces cargan tarde: pedirlas una vez para que estén listas al primer uso
if (puedeLeer()) sintesis.getVoices();
