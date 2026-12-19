/**
 * Estado de la app en memoria + persistencia en IndexedDB (write-through).
 * Todos los gastos viven en memoria: miles de registros pesan muy poco y
 * filtrar/calcular es instantáneo.
 */
import * as db from './db.js';
import { hoyISO } from './fechas.js';
import { convertirUSD } from './monto.js';
import { normalizarClave, claveDuplicado } from './csv.js';
import { cclHoy, cclDeFecha } from './cotizacion.js';

export const VERSION = '1.0.0';
export const MAX_BACKUPS = 30;

export const PALETA = ['#00e5ff', '#ff2bd6', '#ffb020', '#39ff88', '#9b8cff', '#ff5c5c',
  '#f5ff3b', '#3b8cff', '#ff8a3b', '#00ffa3', '#d97bff', '#7dffef', '#ff3b9d', '#c0c8d8'];

const CATEGORIAS_INICIALES = [
  ['Herramientas', '#00e5ff'],
  ['Publicidad', '#ff2bd6'],
  ['Transporte', '#ffb020'],
  ['Comida', '#39ff88'],
  ['Otros', '#9b8cff'],
];

export const AJUSTES_DEF = {
  usdModo: 'ccl',            // 'off' | 'ccl' | 'manual'
  cotizManualCent: null,
  estadoDefecto: null,       // null | 'pagado' | 'pendiente'
  recordarCategoria: true,
  ultimaCategoria: null,
  vibrar: true,
  graficoTipo: 'barras',     // 'barras' | 'dona'
  ultimoRespaldoExterno: null,
};

export const uid = () => (globalThis.crypto?.randomUUID?.()
  ?? 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
const ahora = () => new Date().toISOString();

export const state = {
  gastos: [],
  categorias: [],
  ajustes: { ...AJUSTES_DEF },
  tasaHoy: null,          // {cent, fecha, fuente, ts, viejo?}
  listo: false,
};

/* ---------- eventos ---------- */
const oyentes = new Set();
export const alCambiar = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
const avisar = (motivo) => oyentes.forEach((fn) => { try { fn(motivo); } catch (e) { console.error(e); } });

/* ---------- consultas ---------- */
export const categoriaPorId = (id) => state.categorias.find((c) => c.id === id);
export const mapaCategorias = () => new Map(state.categorias.map((c) => [c.id, c]));
export const categoriasActivas = () => state.categorias
  .filter((c) => !c.archivada)
  .sort((a, b) => a.orden - b.orden);
export const usosDeCategoria = (id) => state.gastos.filter((g) => g.categoriaId === id).length;

/** Tasa a usar para mostrar equivalentes (manual o CCL). */
export function tasaVigente() {
  const a = state.ajustes;
  if (a.usdModo === 'manual') return a.cotizManualCent || null;
  if (a.usdModo === 'ccl') return state.tasaHoy?.cent || null;
  return null;
}

/* ---------- arranque ---------- */
export async function iniciar() {
  const [gastos, categorias, ajustes, tasaHoy] = await Promise.all([
    db.todos('gastos'), db.todos('categorias'), db.kvGet('ajustes'), db.kvGet('ccl:hoy'),
  ]);
  state.gastos = gastos;
  state.categorias = categorias;
  state.ajustes = { ...AJUSTES_DEF, ...(ajustes || {}) };
  state.tasaHoy = tasaHoy;

  if (!state.categorias.length) {
    state.categorias = CATEGORIAS_INICIALES.map(([nombre, color], i) =>
      ({ id: uid(), nombre, color, orden: i, archivada: false, modificado: ahora() }));
    await db.guardar('categorias', state.categorias);
  }
  state.listo = true;
  respaldoDiario().catch((e) => console.warn('Respaldo diario:', e));
  pedirPersistencia().catch(() => {});
  avisar('inicio');
}

/** Pide al navegador que no borre los datos por falta de espacio. */
export async function pedirPersistencia() {
  if (!navigator.storage?.persist) return null;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

/* ---------- ajustes ---------- */
export async function guardarAjustes(cambios) {
  state.ajustes = { ...state.ajustes, ...cambios };
  await db.kvSet('ajustes', state.ajustes);
  avisar('ajustes');
}

/* ---------- cotización ---------- */
let refrescando = null;
export function refrescarCCL({ forzar = false } = {}) {
  if (refrescando) return refrescando;
  refrescando = cclHoy({ forzar })
    .then((t) => { if (t) state.tasaHoy = t; avisar('tasa'); return t; })
    .finally(() => { refrescando = null; });
  return refrescando;
}

let ultimoIntentoPendientes = 0;
/** Completa la cotización de gastos guardados sin conexión (modo CCL). */
export async function cotizarPendientes({ forzar = false } = {}) {
  if (!forzar && Date.now() - ultimoIntentoPendientes < 10 * 60 * 1000) return 0;
  ultimoIntentoPendientes = Date.now();
  const pend = state.gastos.filter((g) => g.cotizarPendiente);
  if (!pend.length || navigator.onLine === false) return 0;
  const porFecha = new Map();
  let n = 0;
  for (const g of pend) {
    if (!porFecha.has(g.fecha)) porFecha.set(g.fecha, await cclDeFecha(g.fecha));
    const t = porFecha.get(g.fecha);
    if (!t) continue;
    Object.assign(g, {
      cotizCent: t.cent, usdCent: convertirUSD(g.montoCent, t.cent),
      cotizFuente: 'ccl', cotizarPendiente: false, modificado: ahora(),
    });
    await db.guardar('gastos', g);
    n++;
  }
  if (n) avisar('gastos');
  return n;
}

/** Cotización para un gasto nuevo, sin bloquear el guardado. */
async function cotizacionPara(fecha) {
  const a = state.ajustes;
  if (a.usdModo === 'manual' && a.cotizManualCent) return { cent: a.cotizManualCent, fuente: 'manual' };
  if (a.usdModo !== 'ccl') return null;
  const t = state.tasaHoy;
  if (fecha === hoyISO() && t && Date.now() - (t.ts || 0) < 24 * 3600 * 1000) return { cent: t.cent, fuente: 'ccl' };
  const c = await db.kvGet(`ccl:${fecha}`);
  if (c) return { cent: c.cent, fuente: 'ccl' };
  return { pendiente: true };
}

/* ---------- gastos ---------- */
export async function agregarGasto({ montoCent, categoriaId, nota = '', fecha = hoyISO(), estado = null }) {
  const cot = await cotizacionPara(fecha);
  const g = {
    id: uid(),
    fecha,
    montoCent,
    categoriaId,
    nota: nota.trim().slice(0, 200),
    cotizCent: cot?.cent ?? null,
    usdCent: cot?.cent ? convertirUSD(montoCent, cot.cent) : null,
    cotizFuente: cot?.fuente ?? null,
    cotizarPendiente: Boolean(cot?.pendiente),
    estado,
    fechaPago: estado === 'pagado' ? hoyISO() : null,
    creado: ahora(),
    modificado: ahora(),
    origen: 'app',
  };
  state.gastos.push(g);
  await db.guardar('gastos', g);
  if (state.ajustes.recordarCategoria && state.ajustes.ultimaCategoria !== categoriaId) {
    guardarAjustes({ ultimaCategoria: categoriaId }).catch(() => {});
  }
  avisar('gastos');
  if (g.cotizarPendiente) {
    ultimoIntentoPendientes = 0;
    cotizarPendientes().catch(() => {});
  }
  return g;
}

export async function actualizarGasto(id, cambios) {
  const g = state.gastos.find((x) => x.id === id);
  if (!g) throw new Error('El gasto ya no existe');
  const antes = { ...g };
  Object.assign(g, cambios, { modificado: ahora() });

  if ('estado' in cambios && cambios.estado !== antes.estado && !('fechaPago' in cambios)) {
    g.fechaPago = cambios.estado === 'pagado' ? hoyISO() : null;
  }
  if (g.estado !== 'pagado') g.fechaPago = null;

  if ('cotizCent' in cambios) {
    g.cotizFuente = cambios.cotizCent ? (cambios.cotizFuente || 'manual') : null;
    g.cotizarPendiente = false;
  } else if (cambios.fecha && cambios.fecha !== antes.fecha && antes.cotizFuente === 'ccl') {
    // Cambió el día: buscamos la cotización de ese día.
    g.cotizarPendiente = true;
  }
  g.usdCent = g.cotizCent ? convertirUSD(g.montoCent, g.cotizCent) : null;

  await db.guardar('gastos', g);
  avisar('gastos');
  if (g.cotizarPendiente) {
    ultimoIntentoPendientes = 0;
    cotizarPendientes().catch(() => {});
  }
  return g;
}

/** Pendiente ⇄ Pagado (registra la fecha de pago). */
export function alternarEstado(id) {
  const g = state.gastos.find((x) => x.id === id);
  if (!g) return null;
  const nuevo = g.estado === 'pendiente' ? 'pagado' : 'pendiente';
  return actualizarGasto(id, { estado: nuevo, fechaPago: nuevo === 'pagado' ? hoyISO() : null });
}

export async function eliminarGasto(id) {
  const i = state.gastos.findIndex((x) => x.id === id);
  if (i < 0) return null;
  const [g] = state.gastos.splice(i, 1);
  await db.borrar('gastos', id);
  avisar('gastos');
  return g;
}

export async function restaurarGasto(g) {
  if (state.gastos.some((x) => x.id === g.id)) return;
  state.gastos.push(g);
  await db.guardar('gastos', g);
  avisar('gastos');
}

/* ---------- categorías ---------- */
function validarNombre(nombre, idActual) {
  const n = String(nombre || '').trim().replace(/\s+/g, ' ');
  if (!n) throw new Error('Poné un nombre');
  if (n.length > 24) throw new Error('Máximo 24 caracteres');
  const clave = normalizarClave(n);
  if (state.categorias.some((c) => c.id !== idActual && normalizarClave(c.nombre) === clave)) {
    throw new Error(`Ya existe la categoría «${n}»`);
  }
  return n;
}

export function colorLibre() {
  const usados = new Set(state.categorias.filter((c) => !c.archivada).map((c) => c.color.toLowerCase()));
  return PALETA.find((p) => !usados.has(p)) || PALETA[state.categorias.length % PALETA.length];
}

export async function crearCategoria({ nombre, color }) {
  const c = {
    id: uid(),
    nombre: validarNombre(nombre),
    color: color || colorLibre(),
    orden: Math.max(-1, ...state.categorias.map((x) => x.orden)) + 1,
    archivada: false,
    modificado: ahora(),
  };
  state.categorias.push(c);
  await db.guardar('categorias', c);
  avisar('categorias');
  return c;
}

export async function editarCategoria(id, { nombre, color, archivada }) {
  const c = categoriaPorId(id);
  if (!c) throw new Error('La categoría ya no existe');
  if (nombre !== undefined) c.nombre = validarNombre(nombre, id);
  if (color) c.color = color;
  if (archivada !== undefined) {
    if (archivada && categoriasActivas().length <= 1) throw new Error('Tiene que quedar al menos una categoría activa');
    c.archivada = archivada;
  }
  c.modificado = ahora();
  await db.guardar('categorias', c);
  avisar('categorias');
  return c;
}

export async function moverCategoria(id, delta) {
  const lista = categoriasActivas();
  const i = lista.findIndex((c) => c.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= lista.length) return;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  lista.forEach((c, k) => { c.orden = k; c.modificado = ahora(); });
  await db.guardar('categorias', lista);
  avisar('categorias');
}

/**
 * Elimina una categoría. Si tiene gastos, se pasan a `reasignarA`.
 */
export async function eliminarCategoria(id, reasignarA = null) {
  if (categoriasActivas().filter((c) => c.id !== id).length < 1) {
    throw new Error('Tiene que quedar al menos una categoría activa');
  }
  const afectados = state.gastos.filter((g) => g.categoriaId === id);
  if (afectados.length) {
    if (!reasignarA || !categoriaPorId(reasignarA)) throw new Error('Elegí a qué categoría pasar sus gastos');
    for (const g of afectados) { g.categoriaId = reasignarA; g.modificado = ahora(); }
    await db.guardar('gastos', afectados);
  }
  state.categorias = state.categorias.filter((c) => c.id !== id);
  await db.borrar('categorias', id);
  if (state.ajustes.ultimaCategoria === id) await guardarAjustes({ ultimaCategoria: null });
  avisar('categorias');
  return afectados.length;
}

/* ---------- importación CSV ---------- */
export function clavesExistentes() {
  const m = new Map();
  const cats = mapaCategorias();
  for (const g of state.gastos) {
    const k = claveDuplicado(g.fecha, cats.get(g.categoriaId)?.nombre || '', g.montoCent, g.nota);
    m.set(k, (m.get(k) || 0) + 1);
  }
  return m;
}

export async function importarGastos(validos) {
  const porNombre = new Map(state.categorias.map((c) => [normalizarClave(c.nombre), c]));
  const nuevasCats = [];
  const nuevos = [];
  for (const v of validos) {
    const clave = normalizarClave(v.categoriaNombre);
    let cat = porNombre.get(clave);
    if (!cat) {
      cat = {
        id: uid(), nombre: v.categoriaNombre.trim().slice(0, 24) || 'Otros', color: colorLibre(),
        orden: Math.max(-1, ...state.categorias.map((x) => x.orden)) + 1, archivada: false, modificado: ahora(),
      };
      state.categorias.push(cat);
      porNombre.set(clave, cat);
      nuevasCats.push(cat);
    }
    nuevos.push({
      id: uid(), fecha: v.fecha, montoCent: v.montoCent, categoriaId: cat.id, nota: v.nota || '',
      cotizCent: v.cotizCent ?? null, usdCent: v.usdCent ?? null, cotizFuente: v.cotizCent ? 'import' : null,
      cotizarPendiente: false, estado: v.estado ?? null, fechaPago: v.fechaPago ?? null,
      creado: ahora(), modificado: ahora(), origen: 'import',
    });
  }
  if (nuevasCats.length) await db.guardar('categorias', nuevasCats);
  if (nuevos.length) await db.guardar('gastos', nuevos);
  state.gastos.push(...nuevos);
  avisar('gastos');
  return { gastos: nuevos.length, categorias: nuevasCats.map((c) => c.nombre) };
}

/* ---------- respaldos ---------- */
export function instantanea() {
  return {
    app: 'GastoRapido', plataforma: 'android-pwa', version: VERSION, exportado: ahora(),
    gastos: state.gastos, categorias: state.categorias,
    ajustes: { ...state.ajustes, ultimoRespaldoExterno: undefined },
  };
}

function huella() {
  const maxMod = (arr) => arr.reduce((m, x) => (x.modificado > m ? x.modificado : m), '');
  return [state.gastos.length, maxMod(state.gastos), state.categorias.length, maxMod(state.categorias)].join('|');
}

/** Copia automática diaria dentro del dispositivo (solo si hubo cambios). Conserva 30. */
export async function respaldoDiario() {
  if (!state.gastos.length) return null;
  const fecha = hoyISO();
  const h = huella();
  if ((await db.kvGet('backup:huella')) === h) return null;
  await db.guardar('backups', { fecha, ts: ahora(), n: state.gastos.length, data: instantanea() });
  await db.kvSet('backup:huella', h);
  const claves = (await db.claves('backups')).sort();
  if (claves.length > MAX_BACKUPS) await db.borrar('backups', claves.slice(0, claves.length - MAX_BACKUPS));
  return fecha;
}

export async function listarRespaldos() {
  const todos = await db.todos('backups');
  return todos.map(({ fecha, ts, n }) => ({ fecha, ts, n })).sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export async function respaldoAutomatico(fecha) {
  const b = await db.obtener('backups', fecha);
  return b?.data || null;
}

/** Valida y aplica un respaldo (.json propio). Reemplaza todo. */
export async function restaurar(data) {
  if (!data || data.app !== 'GastoRapido' || !Array.isArray(data.gastos) || !Array.isArray(data.categorias)) {
    throw new Error('El archivo no es un respaldo de GastoRápido');
  }
  const ids = new Set(data.categorias.map((c) => c.id));
  const gastos = data.gastos.filter((g) => g && g.id && /^\d{4}-\d{2}-\d{2}$/.test(g.fecha)
    && Number.isFinite(g.montoCent) && g.montoCent > 0 && ids.has(g.categoriaId));
  if (!data.categorias.length) throw new Error('El respaldo no tiene categorías');
  // Antes de pisar, guardamos una copia de lo actual por las dudas.
  await db.guardar('backups', { fecha: hoyISO() + '~antes-de-restaurar', ts: ahora(), n: state.gastos.length, data: instantanea() });
  await db.reemplazarDatos({ gastos, categorias: data.categorias });
  state.gastos = gastos;
  state.categorias = data.categorias;
  if (data.ajustes) {
    const resto = { ...data.ajustes };
    delete resto.ultimoRespaldoExterno;   // ese dato es del dispositivo, no del respaldo
    await guardarAjustes(resto);
  }
  avisar('restaurado');
  return { gastos: gastos.length, descartados: data.gastos.length - gastos.length };
}

export async function borrarTodo() {
  await db.guardar('backups', { fecha: hoyISO() + '~antes-de-borrar', ts: ahora(), n: state.gastos.length, data: instantanea() });
  const categorias = CATEGORIAS_INICIALES.map(([nombre, color], i) =>
    ({ id: uid(), nombre, color, orden: i, archivada: false, modificado: ahora() }));
  await db.reemplazarDatos({ gastos: [], categorias });
  state.gastos = [];
  state.categorias = categorias;
  await guardarAjustes({ ultimaCategoria: null });
  avisar('restaurado');
}
