// AYLLU · Estado de la demo.
// Vive en localStorage (clave "ayllu:v1"). La persona activa se guarda por
// pestaña en sessionStorage para poder tener a Rosa y a Jorge en dos pestañas a la vez (D7).
// El evento "storage" avisa a las demás pestañas: así el estado cambia sin recargar (HU29 CA03).

const CLAVE = 'ayllu:v1';
const CLAVE_USUARIO = 'ayllu:usuario';

let estado = null;
const suscriptores = new Set();

// --- Lectura y escritura ---------------------------------------------------

function cargar() {
  try {
    const guardado = localStorage.getItem(CLAVE);
    if (guardado) return completar(JSON.parse(guardado));
  } catch { /* datos dañados o sin almacenamiento: se usan los de ejemplo */ }
  const nuevo = crearDatosEjemplo();
  persistir(nuevo);
  return nuevo;
}

/** Datos guardados por una versión anterior de la demo: se completan los campos que se agregaron después. */
function completar(datos) {
  for (const s of datos.situaciones ?? []) {
    s.motivo ??= '';
    s.fecha ??= diaLocal(s.creadaEn);
    s.curso ??= '';
    s.requiereRespuesta = Boolean(s.requiereRespuesta);
    s.incluirApoyo ??= [];
    s.resultado ??= s.estado === 'cerrada' ? (s.eventos.findLast((e) => e.tipo === 'cerrada')?.texto || null) : null;
    s.original ??= null;
    s.corregidaEn ??= null;
    s.vistaPor ??= { [s.autor]: s.creadaEn, ...s.revisadaPor };   // HU24: cuándo la abrió cada persona por última vez
    s.estadoGeneral = estadoGeneral(s);
  }
  return datos;
}

function persistir(datos) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(datos));
    return true;
  } catch (error) {
    console.warn('AYLLU: no se pudo guardar en este navegador.', error);
    return false;
  }
}

/** Devuelve el estado actual (solo lectura: para cambiarlo use actualizar). */
export function leer() {
  if (!estado) estado = cargar();
  return estado;
}

/**
 * Cambia el estado con una función que recibe una copia y la modifica.
 * Devuelve false si el navegador no pudo guardar (por ejemplo, sin espacio).
 */
export function actualizar(cambio) {
  const copia = structuredClone(leer());
  cambio(copia);
  estado = copia;
  const guardado = persistir(copia);
  emitir('local');
  return guardado;
}

/**
 * Llama a fn(estado, origen, anterior) cada vez que algo cambia, aquí o en otra pestaña.
 * "anterior" permite saber qué es nuevo (por ejemplo, para avisar "Jorge la vio").
 */
export function suscribir(fn) {
  suscriptores.add(fn);
  return () => suscriptores.delete(fn);
}

function emitir(origen, anterior = null) {
  for (const fn of suscriptores) fn(estado, origen, anterior);
}

window.addEventListener('storage', (evento) => {
  if (evento.key !== CLAVE && evento.key !== null) return;
  const anterior = estado;
  estado = evento.newValue ? JSON.parse(evento.newValue) : cargar();
  emitir('otra-pestana', anterior);
});

// --- Persona activa (Ver como) ----------------------------------------------

export function usuarioActivoId() {
  try {
    const propio = sessionStorage.getItem(CLAVE_USUARIO);
    if (propio && leer().integrantes.some((i) => i.id === propio)) return propio;
  } catch { /* sin sessionStorage */ }
  return leer().usuarioActual;
}

export function usuarioActivo() {
  return integrante(usuarioActivoId());
}

export function verComo(id) {
  try { sessionStorage.setItem(CLAVE_USUARIO, id); } catch { /* sin sessionStorage */ }
  emitir('ver-como');
}

// --- Consultas --------------------------------------------------------------

export function integrante(id) {
  return leer().integrantes.find((i) => i.id === id) ?? null;
}

/** Integrantes con quienes se puede probar "Ver como": todos los activos (no los invitados). */
export function personasDemo() {
  return leer().integrantes.filter((i) => i.estado === 'activo');
}

export function esCuidador(persona = usuarioActivo()) {
  return persona?.rol === 'abuela' || persona?.rol === 'abuelo';
}

// --- Situaciones (HU09, HU10, HU15, HU17, HU25) -------------------------------

export function situacion(id) {
  return leer().situaciones.find((s) => s.id === id) ?? null;
}

/**
 * Permisos por rol (HU06): quien cuida y los padres ven todas las situaciones;
 * un familiar de apoyo solo las que le enviaron o registró él.
 */
export function puedeVer(s, persona = usuarioActivo()) {
  if (!s || !persona) return false;
  if (persona.rol !== 'apoyo') return true;
  return s.autor === persona.id || s.enviadaA.includes(persona.id);
}

/** Cerrar y volver a abrir: quien cuida y los padres. Un familiar de apoyo solo ve y responde. */
export function puedeCerrar(persona = usuarioActivo()) {
  return Boolean(persona) && persona.rol !== 'apoyo';
}

/** HU15 CA05: importante y todavía abierta (una ya atendida no necesita ir arriba). */
export function esImportanteAbierta(s) {
  return Boolean(s.importante) && s.estado !== 'cerrada';
}

/**
 * Las que puede ver quien usa la pantalla: primero las importantes abiertas (HU15 CA05) y,
 * dentro de cada grupo, de la más reciente a la más antigua (HU17 CA01).
 */
export function situacionesOrdenadas() {
  const persona = usuarioActivo();
  return leer().situaciones
    .filter((s) => puedeVer(s, persona))
    .sort((a, b) => (esImportanteAbierta(b) - esImportanteAbierta(a)) || b.creadaEn.localeCompare(a.creadaEn));
}

// --- Los dos estados de una situación ----------------
// Estado general (HU33): "Nueva" (registrada y enviada; nadie respondió ni decidió todavía)
// → "En seguimiento" (alguien respondió o se registró una decisión)
// → "Atendida" (se cerró con su resultado, HU34). Volver a abrirla la deja "En seguimiento".
// Se deriva del hilo: así cada cambio queda con la fecha y el autor de su evento (HU33 CA02).

export const ESTADOS_GENERALES = {
  nueva: 'Nueva',
  'en-seguimiento': 'En seguimiento',
  atendida: 'Atendida',
};

const PASA_A = {
  respuesta: 'en-seguimiento', decision: 'en-seguimiento',
  reabierta: 'en-seguimiento', cerrada: 'atendida',
};

/** Los eventos del hilo que cambiaron el estado general: [{ evento, estado }], en orden. */
export function cambiosDeEstado(s) {
  let actual = 'nueva';
  const cambios = [];
  for (const e of [...s.eventos].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    const siguiente = e.tipo === 'registrada' ? 'nueva' : PASA_A[e.tipo];
    if (siguiente && siguiente !== actual) {
      cambios.push({ evento: e, estado: siguiente });
      actual = siguiente;
    }
  }
  return cambios;
}

export function estadoGeneral(s) {
  return cambiosDeEstado(s).at(-1)?.estado ?? 'nueva';
}

/**
 * Estado de revisión (HU29, HU25 CA03), uno por cada persona a quien se envió:
 * [{ id, revisada: boolean, fecha }]. "Pendiente de revisión" hasta que la abre.
 */
export function revisiones(s) {
  return s.enviadaA.map((id) => ({ id, revisada: Boolean(s.revisadaPor?.[id]), fecha: s.revisadaPor?.[id] ?? null }));
}

/**
 * A quién se envía por defecto lo que registra una persona (HU25):
 * la cuidadora escribe a los padres; los padres, a la cuidadora.
 */
export function destinatariosPosibles(autorId = usuarioActivoId()) {
  return leer().integrantes.filter((i) => i.estado === 'activo' && i.id !== autorId);
}

export function destinatariosPorDefecto(autorId = usuarioActivoId()) {
  const autor = integrante(autorId);
  const posibles = destinatariosPosibles(autorId);
  const padres = posibles.filter((i) => i.rol === 'padre' || i.rol === 'madre');
  const cuidadores = posibles.filter((i) => i.rol === 'abuela' || i.rol === 'abuelo');
  const elegidos = esCuidador(autor) ? padres : cuidadores;
  return (elegidos.length ? elegidos : posibles.slice(0, 1)).map((i) => i.id);
}

/** "2026-11-19" en la hora de quien usa la página (no en UTC: de noche en Lima cambiaría el día). */
export function diaLocal(fecha = new Date()) {
  const d = new Date(fecha);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Guarda una situación nueva y la envía (eventos "registrada" y "enviada").
 * Devuelve { id, guardado }: guardado es false si el navegador no pudo guardarla (queda solo en esta pestaña).
 */
export function registrarSituacion({
  categoria, titulo, descripcion = '', importante = false, enviadaA = [],
  motivo = '', fecha = null, curso = '', requiereRespuesta = false,
  audio = null, transcripcion = null,
}) {
  const autor = usuarioActivoId();
  const ahora = new Date().toISOString();
  const id = `s-${Date.now().toString(36)}`;
  const eventos = [{ tipo: 'registrada', autor, fecha: ahora, texto: '' }];
  if (enviadaA.length) eventos.push({ tipo: 'enviada', autor, fecha: ahora, texto: '', a: [...enviadaA] });

  const guardado = actualizar((s) => {
    s.situaciones.push({
      id,
      categoria,
      titulo: titulo.trim(),
      descripcion: descripcion.trim(),
      importante: Boolean(importante),
      motivo: motivo.trim(),                                  // HU09 CA01
      fecha: fecha || diaLocal(ahora),                       // cuándo pasó (AAAA-MM-DD); hoy por defecto
      curso: categoria === 'colegio' ? curso.trim() : '',     // HU10 CA01
      requiereRespuesta: Boolean(requiereRespuesta),          // HU10 CA03
      // HU25 CA05: familiares de apoyo incluidos en el envío (sus permisos generales no cambian)
      incluirApoyo: enviadaA.filter((id) => s.integrantes.find((i) => i.id === id)?.rol === 'apoyo'),
      resultado: null,
      original: null,
      corregidaEn: null,
      audio: audio ? { url: audio.url, duracion: audio.duracion } : null,   // HU12 CA05
      transcripcion: transcripcion?.trim() || null,                          // HU13 CA01 (null si no se pudo, CA05)
      autor,
      creadaEn: ahora,
      enviadaA: [...enviadaA],
      revisadaPor: {},
      vistaPor: { [autor]: ahora },                          // HU24
      eventos,
      estado: enviadaA.length ? 'enviada' : 'registrada',
      estadoGeneral: 'nueva',
    });
  });
  return { id, guardado };
}

// --- Coordinación: el ciclo de una situación (HU26, HU29, HU33, HU34) ---------
// registrada → enviada → revisada → respondida → cerrada, y cerrada → (abierta otra vez).
// Cada cambio agrega un evento al hilo: nada se borra, todo queda con autor y fecha.

function agregarEvento(s, tipo, autor, texto = '', extra = {}) {
  s.eventos.push({ tipo, autor, fecha: new Date().toISOString(), texto, ...extra });
}

function cambiarSituacion(id, cambio) {
  return actualizar((datos) => {
    const s = datos.situaciones.find((x) => x.id === id);
    if (!s) return;
    cambio(s, datos);
    s.estadoGeneral = estadoGeneral(s);
  });
}

export function respondio(s, personaId) {
  return s.eventos.some((e) => e.tipo === 'respuesta' && e.autor === personaId);
}

/** La persona que mira es destinataria y aún no había abierto la situación (HU29). */
export function debeMarcarRevisada(s, personaId = usuarioActivoId()) {
  return Boolean(s && s.enviadaA.includes(personaId) && !s.revisadaPor?.[personaId]);
}

export function marcarRevisada(id, personaId = usuarioActivoId()) {
  return cambiarSituacion(id, (s) => {
    if (!debeMarcarRevisada(s, personaId)) return;
    s.revisadaPor = { ...s.revisadaPor, [personaId]: new Date().toISOString() };
    agregarEvento(s, 'revisada', personaId);
    if (s.estado === 'enviada') s.estado = 'revisada';
  });
}

/** Respuesta de un destinatario (HU26). Si alguien ya decidió, queda como observación (CA04). */
export function responder(id, texto, personaId = usuarioActivoId()) {
  return cambiarSituacion(id, (s) => {
    if (s.estado === 'cerrada') return;  // HU34 CA04: una situación atendida no admite cambios
    if (!s.revisadaPor?.[personaId]) {
      s.revisadaPor = { ...s.revisadaPor, [personaId]: new Date().toISOString() };
      agregarEvento(s, 'revisada', personaId);
    }
    agregarEvento(s, 'respuesta', personaId, texto.trim());
    if (s.estado !== 'cerrada') s.estado = 'respondida';
  });
}

/** HU15 CA04: marcar o quitar "Importante" mientras siga abierta. Queda en el hilo y avisa a la familia (CA03). */
export function puedeCambiarImportante(s, persona = usuarioActivo()) {
  return Boolean(s && persona) && s.estado !== 'cerrada' && (s.autor === persona.id || esCuidador(persona));
}

export function cambiarImportante(id, importante, personaId = usuarioActivoId()) {
  return cambiarSituacion(id, (s) => {
    if (!puedeCambiarImportante(s, integrante(personaId)) || s.importante === importante) return;
    s.importante = importante;
    agregarEvento(s, 'importante', personaId, '', { marca: importante });
  });
}

/**
 * HU25 CA01 y HU30 escenario 2: enviar una situación ya registrada, sin volver a escribir nada (CA02).
 * A quien todavía no la tenía se le suma; a quien ya la tenía se le vuelve a enviar como recordatorio.
 */
export function enviarSituacion(id, ids, personaId = usuarioActivoId()) {
  return cambiarSituacion(id, (s, datos) => {
    if (s.estado === 'cerrada' || !ids.length) return;
    const nuevos = ids.filter((x) => !s.enviadaA.includes(x));
    s.enviadaA = [...s.enviadaA, ...nuevos];
    s.incluirApoyo = s.enviadaA.filter((x) => datos.integrantes.find((i) => i.id === x)?.rol === 'apoyo');
    agregarEvento(s, 'enviada', personaId, nuevos.length ? '' : 'Se la volvió a enviar como recordatorio.', { a: [...ids] });
    if (s.estado === 'registrada') s.estado = 'enviada';
  });
}

/**
 * HU13 CA03: corregir la versión escrita de la nota de voz mientras la situación siga abierta.
 * Queda en el hilo ("Jorge corrigió el texto de la nota de voz") y avisa a la familia.
 */
export function corregirTranscripcion(id, texto, personaId = usuarioActivoId()) {
  return cambiarSituacion(id, (s) => {
    const nuevo = String(texto ?? '').trim() || null;
    if (s.estado === 'cerrada' || !s.audio || nuevo === s.transcripcion) return;
    s.transcripcion = nuevo;
    agregarEvento(s, 'corregida', personaId, '', { que: 'transcripcion' });
  });
}

// --- Corregir una situación (HU16) ------------------------------------------------------

/** CA01 y CA04: solo quien la registró, y mientras siga abierta. */
export function puedeCorregir(s, persona = usuarioActivo()) {
  return Boolean(s && persona) && s.autor === persona.id && s.estado !== 'cerrada';
}

export const CAMPOS_CORREGIBLES = ['titulo', 'motivo', 'descripcion', 'curso', 'fecha'];

/**
 * HU16: guarda los datos corregidos. La primera versión se conserva en "original" (CA05),
 * se anota cuándo se corrigió (CA02) y el hilo lo cuenta a la familia (CA03).
 * Devuelve los campos que cambiaron ([] si no cambió nada).
 */
export function corregirSituacion(id, datos, personaId = usuarioActivoId()) {
  const s = situacion(id);
  if (!puedeCorregir(s, integrante(personaId))) return [];
  const limpio = Object.fromEntries(CAMPOS_CORREGIBLES.map((c) => [c, String(datos[c] ?? s[c] ?? '').trim()]));
  if (s.categoria !== 'colegio') limpio.curso = s.curso ?? '';
  const cambiados = CAMPOS_CORREGIBLES.filter((c) => limpio[c] !== (s[c] ?? ''));
  if (!cambiados.length) return [];
  cambiarSituacion(id, (x) => {
    x.original ??= Object.fromEntries(CAMPOS_CORREGIBLES.map((c) => [c, x[c] ?? '']));
    Object.assign(x, limpio);
    x.corregidaEn = new Date().toISOString();
    agregarEvento(x, 'corregida', personaId, '', { que: cambiados.join(',') });
  });
  return cambiados;
}

/** HU34: cerrar exige contar cómo se resolvió (CA02). El resultado queda en la situación y en el hilo. */
export function cerrarSituacion(id, resultado, personaId = usuarioActivoId()) {
  const texto = String(resultado ?? '').trim();
  if (!texto || !puedeCerrar(integrante(personaId))) return false;
  return cambiarSituacion(id, (s) => {
    if (s.estado === 'cerrada') return;
    agregarEvento(s, 'cerrada', personaId, texto);
    s.resultado = texto;
    s.estado = 'cerrada';
  });
}

/** Al volver a abrir, la situación recupera el estado que tenía antes de cerrarse. */
export function reabrirSituacion(id, personaId = usuarioActivoId()) {
  if (!puedeCerrar(integrante(personaId))) return false;
  return cambiarSituacion(id, (s) => {
    agregarEvento(s, 'reabierta', personaId);
    s.resultado = null;  // el resultado anterior sigue en el hilo
    s.estado = estadoAbierto(s);
  });
}

function estadoAbierto(s) {
  if (s.eventos.some((e) => e.tipo === 'respuesta')) return 'respondida';
  if (s.enviadaA.some((id) => s.revisadaPor?.[id])) return 'revisada';
  return s.enviadaA.length ? 'enviada' : 'registrada';
}

/**
 * HU38 · Lo que espera la respuesta de una persona: enviado a ella, abierto y sin su respuesta.
 * Primero las importantes; después, las que llevan más tiempo esperando.
 */
export function pendientesDe(personaId = usuarioActivoId()) {
  return leer().situaciones
    .filter((s) => s.enviadaA.includes(personaId) && s.estado !== 'cerrada'
      && (!respondio(s, personaId) || opinionPendiente(s, personaId)))
    .sort((a, b) => (Boolean(b.importante) - Boolean(a.importante)) || (Boolean(b.requiereRespuesta) - Boolean(a.requiereRespuesta))
      || a.creadaEn.localeCompare(b.creadaEn));
}

/** HU10 escenario 2: pidió respuesta y nadie respondió todavía. */
export function pendienteDeRespuesta(s) {
  return Boolean(s.requiereRespuesta) && s.estado !== 'cerrada' && !s.eventos.some((e) => e.tipo === 'respuesta');
}

// --- Decisiones (HU31, HU28) -------------------------------------------------------

/** La última decisión registrada en la situación (o null). */
export function ultimaDecision(s) {
  return [...s.eventos].reverse().find((e) => e.tipo === 'decision') ?? null;
}

/**
 * HU28: la última decisión pidió la opinión de esta persona y todavía no respondió después.
 * Devuelve el evento de la decisión o null.
 */
export function opinionPendiente(s, personaId = usuarioActivoId()) {
  if (s.estado === 'cerrada' || !s.enviadaA.includes(personaId)) return null;
  const decision = ultimaDecision(s);
  if (!decision?.pideOpinion || decision.autor === personaId) return null;
  const respondioDespues = s.eventos.some((e) => e.tipo === 'respuesta' && e.autor === personaId && e.fecha > decision.fecha);
  return respondioDespues ? null : decision;
}

/** HU31: quien cuida deja escrito qué decidió; puede pedir la opinión de quienes la recibieron. */
export function registrarDecision(id, texto, { pideOpinion = false } = {}, personaId = usuarioActivoId()) {
  return cambiarSituacion(id, (s) => {
    if (s.estado === 'cerrada') return;
    agregarEvento(s, 'decision', personaId, texto.trim(), pideOpinion ? { pideOpinion: true } : {});
  });
}

export function puedeDecidir(persona = usuarioActivo()) {
  return esCuidador(persona);
}

// --- Sin respuesta todavía (HU30, regla D8) ---------------------------------------------

const HORAS_SIN_RESPUESTA = 24;
const HORAS_SIN_RESPUESTA_IMPORTANTE = 4;

/**
 * Lo que una persona envió y nadie respondió a tiempo: 24 horas, o 4 si es importante.
 * Primero lo que lleva más tiempo esperando.
 */
export function sinRespuesta(personaId = usuarioActivoId(), ahora = new Date()) {
  return leer().situaciones
    .filter((s) => {
      if (s.autor !== personaId || s.estado === 'cerrada' || !s.enviadaA.length) return false;
      if (s.eventos.some((e) => e.tipo === 'respuesta' || e.tipo === 'decision')) return false;
      // Desde el último envío: volver a enviar reinicia la espera (no se acumulan recordatorios)
      const enviada = s.eventos.findLast((e) => e.tipo === 'enviada')?.fecha ?? s.creadaEn;
      const horas = (ahora - new Date(enviada)) / 3600000;
      return horas >= (s.importante ? HORAS_SIN_RESPUESTA_IMPORTANTE : HORAS_SIN_RESPUESTA);
    })
    .sort((a, b) => a.creadaEn.localeCompare(b.creadaEn));
}

// --- Acuerdos (HU27) ---------------------------------------------------------------------

export function puedeCambiarAcuerdos(persona = usuarioActivo()) {
  return Boolean(persona) && persona.estado === 'activo' && persona.rol !== 'apoyo';
}

export function acuerdo(id) {
  return leer().acuerdos.find((a) => a.id === id) ?? null;
}

/** Nombre del tipo según quien cuida: "Puede resolver sola" o "Puede resolver solo". */
export function nombreTipo(tipo) {
  if (tipo === 'consultar') return 'Consultar antes';
  return leer().integrantes.some((i) => i.rol === 'abuelo') && !leer().integrantes.some((i) => i.rol === 'abuela')
    ? 'Puede resolver solo' : 'Puede resolver sola';
}

/**
 * Crea o cambia un acuerdo. Cada cambio queda en el historial con autor y fecha (HU27 CA03).
 * Devuelve { id, guardado }.
 */
export function guardarAcuerdo({ id, tema, tipo }, personaId = usuarioActivoId()) {
  const fecha = new Date().toISOString();
  const limpio = tema.trim().replace(/\s+/g, ' ');
  let nuevoId = id;
  const guardado = actualizar((datos) => {
    const existente = id && datos.acuerdos.find((a) => a.id === id);
    if (!existente) {
      nuevoId = `a-${Date.now().toString(36)}`;
      datos.acuerdos.push({
        id: nuevoId, tema: limpio, tipo, autor: personaId, fecha,
        historial: [{ autor: personaId, fecha, texto: `Lo creó en «${nombreTipo(tipo)}».` }],
      });
      return;
    }
    const cambios = [];
    if (existente.tema !== limpio) cambios.push(`Le cambió el nombre (antes: «${existente.tema}»).`);
    if (existente.tipo !== tipo) cambios.push(`Lo pasó a «${nombreTipo(tipo)}».`);
    if (!cambios.length) return;
    Object.assign(existente, { tema: limpio, tipo, autor: personaId, fecha });
    existente.historial.unshift({ autor: personaId, fecha, texto: cambios.join(' ') });
  });
  return { id: nuevoId, guardado };
}

/** Pasa un acuerdo a la otra columna (la alternativa a arrastrar, WCAG 2.5.7). */
export function moverAcuerdo(id, personaId = usuarioActivoId()) {
  const a = acuerdo(id);
  if (!a) return { guardado: false };
  return guardarAcuerdo({ id, tema: a.tema, tipo: a.tipo === 'consultar' ? 'puede-resolver' : 'consultar' }, personaId);
}

// "Fiebre leve" aplica a «Mía tiene fiebre desde la tarde»: todas las palabras con peso del tema
// (5 letras o más, comparadas por su raíz) deben aparecer en el título o la descripción.
const raiz = (palabra) => palabra.slice(0, 5);
function palabrasConPeso(texto) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .split(/[^a-z0-9]+/).filter((p) => p.length >= 5).map(raiz);
}

/** El acuerdo que aplica a una situación (o null). */
export function acuerdoQueAplica(s) {
  const texto = new Set(palabrasConPeso(`${s.titulo} ${s.descripcion ?? ''}`));
  return leer().acuerdos.find((a) => {
    const claves = palabrasConPeso(a.tema);
    return claves.length && claves.every((c) => texto.has(c));
  }) ?? null;
}

// --- Avisos (G-03): lo que hicieron los demás --------------------------------------

const TIPOS_AVISO = new Set(['enviada', 'revisada', 'respuesta', 'decision', 'cerrada', 'reabierta', 'corregida', 'importante']);

/** Eventos de otras personas que le importan a quien mira, del más reciente al más antiguo. */
export function avisosPara(personaId = usuarioActivoId(), datos = leer()) {
  return datos.situaciones
    .filter((s) => s.autor === personaId || s.enviadaA.includes(personaId))
    .flatMap((s) => s.eventos
      .filter((e) => e.autor !== personaId && TIPOS_AVISO.has(e.tipo))
      // "Jorge la vio" solo le interesa a quien la escribió
      .filter((e) => e.tipo !== 'revisada' || s.autor === personaId)
      // Un envío solo le interesa a quien lo recibió y a quien escribió la situación
      .filter((e) => e.tipo !== 'enviada' || !e.a || s.autor === personaId || e.a.includes(personaId))
      .map((e) => ({ evento: e, situacion: s })))
    .sort((a, b) => b.evento.fecha.localeCompare(a.evento.fecha));
}

/** Avisos que llegaron después de la última vez que la persona abrió Avisos. */
export function avisosNuevos(personaId = usuarioActivoId()) {
  const desde = leer().ultimaVisita?.[personaId] ?? '';
  return avisosPara(personaId).filter((a) => a.evento.fecha > desde);
}

export function marcarAvisosVistos(personaId = usuarioActivoId()) {
  return actualizar((datos) => {
    datos.ultimaVisita = { ...datos.ultimaVisita, [personaId]: new Date().toISOString() };
  });
}

/** Lo que otra pestaña acaba de hacer y le importa a quien mira (para avisarle al instante). */
export function eventosRecientes(anterior, personaId = usuarioActivoId()) {
  if (!anterior) return [];
  const antes = new Set(avisosPara(personaId, anterior).map((a) => `${a.situacion.id}|${a.evento.tipo}|${a.evento.fecha}`));
  return avisosPara(personaId).filter((a) => !antes.has(`${a.situacion.id}|${a.evento.tipo}|${a.evento.fecha}`));
}

// --- Novedades desde la última visita (HU24) ------------------------------------------
// Una situación es novedad para una persona si alguien más hizo algo en ella después de la
// última vez que esa persona la abrió (vistaPor). Abrirla la deja como vista (CA04).

const TIPOS_NOVEDAD = new Set(['registrada', ...TIPOS_AVISO]);

function eventosNuevos(s, persona) {
  if (!persona) return [];
  // Si nunca la abrió, cuenta desde que llegó a la familia (lo anterior a su llegada no es nuevo)
  const desde = s.vistaPor?.[persona.id] ?? persona.invitacion?.aceptadaEn ?? '';
  return s.eventos.filter((e) => e.autor !== persona.id && TIPOS_NOVEDAD.has(e.tipo) && e.fecha > desde
    && (e.tipo !== 'revisada' || s.autor === persona.id));   // "Jorge la vio" solo le importa a quien la escribió
}

/** HU24 CA03: la situación tiene algo que esta persona todavía no vio. */
export function esNovedad(s, personaId = usuarioActivoId()) {
  return eventosNuevos(s, integrante(personaId)).length > 0;
}

/**
 * HU24 CA01: las situaciones con novedades para esta persona, de la más reciente a la más antigua.
 * Cada una con su último evento nuevo: [{ situacion, evento }].
 */
export function novedades(personaId = usuarioActivoId()) {
  const persona = integrante(personaId);
  return leer().situaciones
    .filter((s) => puedeVer(s, persona))
    .map((s) => ({ situacion: s, evento: eventosNuevos(s, persona).sort((a, b) => a.fecha.localeCompare(b.fecha)).at(-1) }))
    .filter((n) => n.evento)
    .sort((a, b) => b.evento.fecha.localeCompare(a.evento.fecha));
}

/** HU24 CA04: al abrirla deja de ser novedad. No escribe nada si no había novedades. */
export function marcarVista(id, personaId = usuarioActivoId()) {
  const s = situacion(id);
  if (!s || !esNovedad(s, personaId)) return true;
  return cambiarSituacion(id, (x) => { x.vistaPor = { ...x.vistaPor, [personaId]: new Date().toISOString() }; });
}

// --- Familia: invitar, aceptar, perfil del menor y espacio nuevo (HU01–HU06) ---------

// Sin letras ni números que se confundan al dictarlos o leerlos (0/O, 1/I/L, 2/Z, 5/S, 8/B)
const LETRAS_CODIGO = 'ACDEFGHJKMNPQRTUVWXY34679';
// Colores de hebra para integrantes nuevos: todos con texto blanco legible (≥ 4,5:1)
const COLORES = ['primary', 'info', 'cat-permiso', 'secondary', 'cat-salud-ink', 'cat-otro-ink'];

/** "  ab-3c d " → "AB3CD": acepta el código con espacios, guiones o minúsculas. */
export function normalizarCodigo(texto) {
  return String(texto ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function nuevoCodigo(usados) {
  let codigo;
  do {
    const azar = crypto.getRandomValues(new Uint32Array(6));
    codigo = [...azar].map((n) => LETRAS_CODIGO[n % LETRAS_CODIGO.length]).join('');
  } while (usados.includes(codigo));
  return codigo;
}

function idDesdeNombre(nombre, usados) {
  const base = nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'integrante';
  let id = base;
  for (let n = 2; usados.includes(id); n++) id = `${base}-${n}`;
  return id;
}

/** Invitan quien cuida y los padres (los que pueden crear el espacio); un familiar de apoyo, no. */
export function puedeInvitar(persona = usuarioActivo()) {
  return esCuidador(persona) || persona?.rol === 'padre' || persona?.rol === 'madre';
}

/** La invitación pendiente que corresponde a un código (o null). */
export function invitacionPorCodigo(codigo) {
  const limpio = normalizarCodigo(codigo);
  if (!limpio) return null;
  return leer().integrantes.find((i) => i.estado === 'invitado' && i.invitacion?.codigo === limpio) ?? null;
}

/**
 * HU04: suma a alguien como "invitado" con un código de 6 caracteres.
 * Devuelve { id, codigo, guardado }.
 */
export function invitarFamiliar({ nombre, rol }, invitadoPor = usuarioActivoId()) {
  const { integrantes } = leer();
  const id = idDesdeNombre(nombre, integrantes.map((i) => i.id));
  const codigo = nuevoCodigo(integrantes.map((i) => i.invitacion?.codigo).filter(Boolean));
  const usados = integrantes.map((i) => i.color);
  const color = COLORES.find((c) => !usados.includes(c)) ?? COLORES[integrantes.length % COLORES.length];
  const guardado = actualizar((s) => {
    s.integrantes.push({
      id, nombre: nombre.trim(), rol, color, estado: 'invitado',
      invitacion: { codigo, por: invitadoPor, fecha: new Date().toISOString() },
    });
  });
  return { id, codigo, guardado };
}

export function cancelarInvitacion(id) {
  return actualizar((s) => {
    s.integrantes = s.integrantes.filter((i) => !(i.id === id && i.estado === 'invitado'));
  });
}

/** HU05: la persona invitada queda activa y pasa a ser quien usa esta pestaña. */
export function aceptarInvitacion(id) {
  try { sessionStorage.setItem(CLAVE_USUARIO, id); } catch { /* sin sessionStorage */ }
  const ahora = new Date().toISOString();
  return actualizar((s) => {
    const persona = s.integrantes.find((i) => i.id === id);
    if (!persona) return;
    persona.estado = 'activo';
    persona.invitacion = { ...persona.invitacion, aceptadaEn: ahora };
    s.ultimaVisita[id] = ahora;  // lo anterior a su llegada no le aparece como nuevo
  });
}

/** HU03: nombre y edad del menor. */
export function guardarMenor({ nombre, edad }) {
  return actualizar((s) => { s.familia.menor = { nombre: nombre.trim(), edad: Number(edad) }; });
}

/** "Quispe" → "Familia Quispe"; "familia Quispe" se respeta. */
export function nombreFamilia(texto) {
  const apellido = texto.trim().replace(/\s+/g, ' ').replace(/^familia\s*/i, '');
  // "quispe mamani" → "Quispe Mamani"
  return `Familia ${apellido.replace(/(^|\s)(\p{L})/gu, (_, espacio, letra) => espacio + letra.toUpperCase())}`;
}

/**
 * HU01–HU03: crea un espacio familiar nuevo que reemplaza la familia de ejemplo.
 * Quien lo crea queda como única integrante activa; luego invita a los demás (HU04).
 */
export function crearFamilia({ familia, menor, persona }) {
  const prefs = leer().preferencias;
  const ahora = new Date().toISOString();
  const id = idDesdeNombre(persona.nombre, []);
  estado = {
    familia: {
      id: idDesdeNombre(familia, []),
      nombre: nombreFamilia(familia),
      menor: { nombre: menor.nombre.trim(), edad: Number(menor.edad) },
    },
    integrantes: [{ id, nombre: persona.nombre.trim(), rol: persona.rol, color: 'primary', estado: 'activo' }],
    usuarioActual: id,
    situaciones: [],
    acuerdos: [],
    preferencias: prefs,
    ultimaVisita: { [id]: ahora },
  };
  const guardado = persistir(estado);
  try { sessionStorage.setItem(CLAVE_USUARIO, id); } catch { /* sin sessionStorage */ }
  emitir('local');
  return guardado;
}

// --- Preferencias (HU41, HU42, HU46) ----------------------------------------

export function preferencias() {
  return leer().preferencias;
}

export function guardarPreferencia(nombre, valor) {
  return actualizar((s) => { s.preferencias[nombre] = valor; });
}

// --- Restaurar ----------------------------------------------------------------

export function restaurarEjemplo() {
  const prefs = leer().preferencias;  // la letra y el contraste elegidos se mantienen
  estado = crearDatosEjemplo();
  estado.preferencias = prefs;
  persistir(estado);
  try { sessionStorage.removeItem(CLAVE_USUARIO); } catch { /* nada */ }
  emitir('local');
}

// --- Escenarios para las pruebas de usabilidad ---------------------------------
// El moderador abre la landing con ?escenario=abuela|papa|apoyo antes de entregar el equipo.
// Cada escenario parte de cero (datos de ejemplo y preferencias por defecto), así lo que hizo
// un participante no le aparece al siguiente, y deja elegida la persona de esa pestaña.

const CLAVE_ESCENARIO = 'ayllu:escenario';
export const ESCENARIOS = ['abuela', 'papa', 'apoyo'];
export const CODIGO_PRUEBA = 'FAM347';   // invitación pendiente del escenario "apoyo"

export function prepararEscenario(nombre) {
  if (!ESCENARIOS.includes(nombre)) return false;
  estado = crearDatosEjemplo();   // preferencias por defecto: la letra vuelve a "Normal"
  if (nombre === 'apoyo') {
    // Carmen (tía) tiene una invitación pendiente; Rosa ya le había enviado tres situaciones,
    // dos de ellas importantes, para que tenga qué consultar después de unirse
    estado.integrantes.push({
      id: 'carmen', nombre: 'Carmen', rol: 'apoyo', color: 'secondary', estado: 'invitado',
      invitacion: { codigo: CODIGO_PRUEBA, por: 'rosa', fecha: haceTiempo({ dias: 1 }) },
    });
    for (const s of estado.situaciones) {
      if (!['s-fiebre', 's-caida', 's-utiles'].includes(s.id)) continue;
      s.enviadaA.push('carmen');
      // El hilo también dice que se la envió a Carmen ("Rosa la envió a Jorge y Carmen")
      s.eventos.find((e) => e.tipo === 'enviada')?.a?.push('carmen');
    }
  }
  persistir(estado);
  try {
    sessionStorage.setItem(CLAVE_ESCENARIO, nombre);
    if (nombre === 'papa') sessionStorage.setItem(CLAVE_USUARIO, 'jorge');
    else sessionStorage.setItem(CLAVE_USUARIO, 'rosa');
  } catch { /* sin sessionStorage */ }
  emitir('local');
  return true;
}

/** Escenario de la prueba en curso en esta pestaña ("abuela", "papa", "apoyo") o null. */
export function escenarioActual() {
  try { return sessionStorage.getItem(CLAVE_ESCENARIO); } catch { return null; }
}

/** En una prueba (escenario) se ocultan "Ver como" y "Restaurar ejemplo". */
export function enPrueba() {
  try { return Boolean(sessionStorage.getItem(CLAVE_ESCENARIO)); } catch { return false; }
}

// --- Datos de ejemplo ------------------------------------------------------
// Fechas relativas al momento de cargar (D9): "hoy" y "ayer" siempre tienen sentido.

function haceTiempo({ dias = 0, horas = 0, minutos = 0 }, base = new Date()) {
  return new Date(base.getTime() - ((dias * 24 + horas) * 60 + minutos) * 60000).toISOString();
}

function despues(iso, minutos) {
  return new Date(new Date(iso).getTime() + minutos * 60000).toISOString();
}

/** A una hora fija de un día pasado, para que las fechas se lean naturales ("ayer, 7:30 p. m."). */
function diaHora(dias, hora, minuto = 0) {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  d.setHours(hora, minuto, 0, 0);
  return d.toISOString();
}

function crearDatosEjemplo() {
  const ahora = new Date();

  // 1. Fiebre: importante, con nota de voz, Jorge ya respondió (flujos 1 y 3)
  const fiebreCreada = haceTiempo({ horas: 5, minutos: 10 }, ahora);
  const fiebreRevisada = haceTiempo({ horas: 1, minutos: 20 }, ahora);
  const fiebreRespuesta = despues(fiebreRevisada, 4);

  // 2. Permiso para el cumpleaños: enviada hace 2 días y nadie la vio (HU30)
  const permisoCreada = diaHora(2, 18, 20);

  // 3. Reunión de padres: Jorge la vio pero no respondió (HU38)
  const reunionCreada = diaHora(1, 8, 5);
  const reunionRevisada = diaHora(1, 21, 40);

  // 4. Útiles de arte: recién enviada (HU38, HU24)
  const utilesCreada = haceTiempo({ horas: 2, minutos: 45 }, ahora);

  // 5. Vacuna: cerrada (historial)
  const vacunaCreada = diaHora(9, 10, 15);

  // 6. Caída en el recreo: Rosa decidió antes de que Jorge respondiera (HU26 CA04, HU31)
  const caidaCreada = diaHora(4, 13, 30);

  const evento = (tipo, autor, fecha, texto = '') => ({ tipo, autor, fecha, texto });

  return completar({
    familia: {
      id: 'collantes',
      nombre: 'Familia Collantes',
      menor: { nombre: 'Mía', edad: 8 },
    },
    integrantes: [
      { id: 'rosa', nombre: 'Rosa', rol: 'abuela', color: 'primary', estado: 'activo' },
      // Número ficticio, solo para el enlace "Llamar a Jorge" (HU30)
      { id: 'jorge', nombre: 'Jorge', rol: 'padre', color: 'info', estado: 'activo', telefono: '+51900000000' },
      { id: 'ana', nombre: 'Ana', rol: 'apoyo', color: 'cat-permiso', estado: 'activo' },
    ],
    usuarioActual: 'rosa',
    situaciones: [
      {
        id: 's-fiebre',
        categoria: 'salud',
        titulo: 'Mía tiene fiebre desde la tarde',
        descripcion: 'Le di paracetamol como dijo la doctora y le estoy poniendo paños. Si en la noche sigue, le aviso.',
        importante: true,
        motivo: 'Fiebre',
        fecha: diaLocal(fiebreCreada),
        curso: '',
        requiereRespuesta: true,
        incluirApoyo: [],
        resultado: null,
        original: null,
        corregidaEn: null,
        audio: { url: '../assets/videos/nota-ejemplo.wav', duracion: 11 },
        transcripcion: 'Mía tiene fiebre desde la tarde. Le di paracetamol como dijo la doctora y le estoy poniendo paños. Si en la noche sigue, te aviso.',
        autor: 'rosa',
        creadaEn: fiebreCreada,
        enviadaA: ['jorge'],
        revisadaPor: { jorge: fiebreRevisada },
        vistaPor: { rosa: fiebreCreada, jorge: fiebreRespuesta },   // Rosa todavía no vio la respuesta de Jorge
        eventos: [
          evento('registrada', 'rosa', fiebreCreada),
          { ...evento('enviada', 'rosa', despues(fiebreCreada, 1)), a: ['jorge'] },
          evento('revisada', 'jorge', fiebreRevisada),
          evento('respuesta', 'jorge', fiebreRespuesta, 'Si mañana sigue, llévela a la posta. Yo pago.'),
        ],
        estado: 'respondida',
      },
      {
        id: 's-permiso',
        categoria: 'permiso',
        titulo: 'Permiso para el cumpleaños de Lucía',
        descripcion: 'La mamá de Lucía invitó a Mía a su cumpleaños el sábado de 3 a 7 p. m. en su casa de Surquillo. ¿Le doy permiso?',
        importante: false,
        motivo: 'Cumpleaños',
        fecha: diaLocal(permisoCreada),
        curso: '',
        requiereRespuesta: true,
        incluirApoyo: [],
        resultado: null,
        original: null,
        corregidaEn: null,
        audio: null,
        transcripcion: null,
        autor: 'rosa',
        creadaEn: permisoCreada,
        enviadaA: ['jorge'],
        revisadaPor: {},
        vistaPor: { rosa: permisoCreada },   // Jorge nunca la abrió: es novedad para él
        eventos: [
          evento('registrada', 'rosa', permisoCreada),
          { ...evento('enviada', 'rosa', despues(permisoCreada, 1)), a: ['jorge'] },
        ],
        estado: 'enviada',
      },
      {
        id: 's-reunion',
        categoria: 'colegio',
        titulo: 'Reunión de padres el viernes',
        descripcion: 'La profesora citó a los padres el viernes a las 6 p. m. para hablar de las notas del bimestre. ¿Puede conectarse o voy yo?',
        importante: false,
        motivo: 'Reunión',
        fecha: diaLocal(reunionCreada),
        curso: 'Reunión de padres',
        requiereRespuesta: true,
        incluirApoyo: [],
        resultado: null,
        original: null,
        corregidaEn: null,
        audio: null,
        transcripcion: null,
        autor: 'rosa',
        creadaEn: reunionCreada,
        enviadaA: ['jorge'],
        revisadaPor: { jorge: reunionRevisada },
        vistaPor: { rosa: despues(reunionRevisada, 30), jorge: reunionRevisada },
        eventos: [
          evento('registrada', 'rosa', reunionCreada),
          { ...evento('enviada', 'rosa', despues(reunionCreada, 2)), a: ['jorge'] },
          evento('revisada', 'jorge', reunionRevisada),
        ],
        estado: 'revisada',
      },
      {
        id: 's-utiles',
        categoria: 'colegio',
        titulo: 'Le faltan los útiles de arte',
        descripcion: 'Piden témperas, pinceles y un block para el lunes. En la librería me dijeron que cuesta unos 35 soles.',
        importante: false,
        motivo: 'Útiles',
        fecha: diaLocal(utilesCreada),
        curso: 'Arte',
        requiereRespuesta: true,
        incluirApoyo: [],
        resultado: null,
        original: null,
        corregidaEn: null,
        audio: null,
        transcripcion: null,
        autor: 'rosa',
        creadaEn: utilesCreada,
        enviadaA: ['jorge'],
        revisadaPor: {},
        vistaPor: { rosa: utilesCreada },
        eventos: [
          evento('registrada', 'rosa', utilesCreada),
          { ...evento('enviada', 'rosa', despues(utilesCreada, 1)), a: ['jorge'] },
        ],
        estado: 'enviada',
      },
      {
        id: 's-vacuna',
        categoria: 'salud',
        titulo: 'Vacuna de los 8 años',
        descripcion: 'En la posta le toca la vacuna esta semana. Hay que llevar la tarjeta de vacunación.',
        importante: false,
        motivo: 'Cita médica',
        fecha: diaLocal(vacunaCreada),
        curso: '',
        requiereRespuesta: false,
        incluirApoyo: [],
        resultado: 'La llevé a la posta y ya está vacunada. La tarjeta quedó al día.',
        original: null,
        corregidaEn: null,
        audio: null,
        transcripcion: null,
        autor: 'rosa',
        creadaEn: vacunaCreada,
        enviadaA: ['jorge'],
        revisadaPor: { jorge: diaHora(9, 20, 10) },
        vistaPor: { rosa: diaHora(8, 9, 32), jorge: diaHora(8, 20, 0) },
        eventos: [
          evento('registrada', 'rosa', vacunaCreada),
          { ...evento('enviada', 'rosa', despues(vacunaCreada, 1)), a: ['jorge'] },
          evento('revisada', 'jorge', diaHora(9, 20, 10)),
          evento('respuesta', 'jorge', diaHora(9, 20, 14), 'Gracias, mamá. La tarjeta está en el cajón del ropero.'),
          evento('decision', 'rosa', diaHora(8, 9, 30), 'La llevé a la posta en la mañana. Ya está vacunada.'),
          evento('cerrada', 'rosa', diaHora(8, 9, 32), 'La llevé a la posta y ya está vacunada. La tarjeta quedó al día.'),
        ],
        estado: 'cerrada',
      },
      {
        id: 's-caida',
        categoria: 'salud',
        titulo: 'Se cayó en el recreo',
        descripcion: 'Llamaron del colegio: Mía se raspó la rodilla en el recreo. La recogí y la curé en casa.',
        importante: true,
        motivo: 'Golpe o caída',
        fecha: diaLocal(caidaCreada),
        curso: '',
        requiereRespuesta: false,
        incluirApoyo: [],
        resultado: 'Solo fue un raspón. La curé en casa y ya no le duele.',
        original: null,
        corregidaEn: null,
        audio: null,
        transcripcion: null,
        autor: 'rosa',
        creadaEn: caidaCreada,
        enviadaA: ['jorge'],
        revisadaPor: { jorge: diaHora(4, 22, 5) },
        vistaPor: { rosa: diaHora(3, 10, 0), jorge: diaHora(4, 22, 9) },   // Jorge no vio que Rosa la cerró
        eventos: [
          evento('registrada', 'rosa', caidaCreada),
          { ...evento('enviada', 'rosa', despues(caidaCreada, 1)), a: ['jorge'] },
          evento('decision', 'rosa', despues(caidaCreada, 40), 'La curé con agua oxigenada y una gasa. No fue necesario ir a la posta.'),
          evento('revisada', 'jorge', diaHora(4, 22, 5)),
          evento('respuesta', 'jorge', diaHora(4, 22, 9), 'Bien hecho, mamá. Si se le hincha, avíseme.'),
          evento('cerrada', 'rosa', diaHora(3, 10, 0), 'Solo fue un raspón. La curé en casa y ya no le duele.'),
        ],
        estado: 'cerrada',
      },
    ],
    acuerdos: [
      {
        id: 'a-fiebre',
        // Empieza en "Consultar antes": el flujo 4 es que Jorge lo pase a "Puede resolver sola"
        tema: 'Fiebre leve',
        tipo: 'consultar',
        autor: 'rosa',
        fecha: diaHora(30, 10, 0),
        historial: [
          { autor: 'rosa', fecha: diaHora(30, 10, 0), texto: 'Lo creó en «Consultar antes».' },
        ],
      },
      {
        id: 'a-tareas',
        tema: 'Permisos para tareas en grupo',
        tipo: 'puede-resolver',
        autor: 'rosa',
        fecha: diaHora(30, 10, 5),
        historial: [{ autor: 'rosa', fecha: diaHora(30, 10, 5), texto: 'Lo creó en «Puede resolver sola».' }],
      },
      {
        id: 'a-viajes',
        tema: 'Viajes fuera de Lima',
        tipo: 'consultar',
        autor: 'jorge',
        fecha: diaHora(30, 20, 0),
        historial: [{ autor: 'jorge', fecha: diaHora(30, 20, 0), texto: 'Lo creó en «Consultar antes».' }],
      },
      {
        id: 'a-gastos',
        tema: 'Gastos mayores a S/ 100',
        tipo: 'consultar',
        autor: 'jorge',
        fecha: diaHora(30, 20, 2),
        historial: [{ autor: 'jorge', fecha: diaHora(30, 20, 2), texto: 'Lo creó en «Consultar antes».' }],
      },
    ],
    preferencias: {
      tamanoLetra: 'normal',
      altoContraste: matchMedia('(prefers-contrast: more)').matches,
      ayudasPasos: true,
      guiaPrimeraVez: true,   // "¿Es su primera vez?" en Inicio, hasta que elija "Ya conozco AYLLU"
    },
    ultimaVisita: {
      rosa: haceTiempo({ horas: 2 }, ahora),
      jorge: diaHora(1, 22, 0),
    },
  });
}
