/**
 * CSV compatible con Excel 2024 en español y con la versión de Windows de GastoRápido.
 *   UTF-8 con BOM · separador «;» · coma decimal · fechas dd/mm/aaaa · CRLF
 * Columnas: Fecha;Día;Categoría;Nota;Monto_ARS;Cotización_USD;Monto_USD;Estado
 */
import { formatCSV, parseMonto, convertirUSD } from './monto.js';
import { fechaCorta, diaSemana, parseFechaFlexible } from './fechas.js';

export const COLUMNAS = ['Fecha', 'Día', 'Categoría', 'Nota', 'Monto_ARS', 'Cotización_USD', 'Monto_USD', 'Estado'];
const BOM = '\uFEFF';
const SEP = ';';
const EOL = '\r\n';

export const ETIQUETA_ESTADO = { pagado: 'Pagado', pendiente: 'Pendiente' };

/** Evita que Excel interprete una nota como fórmula (=, +, -, @). */
function protegerFormula(txt) {
  return /^[=+\-@\t\r]/.test(txt) ? "'" + txt : txt;
}
function desprotegerFormula(txt) {
  return /^'[=+\-@]/.test(txt) ? txt.slice(1) : txt;
}

function celda(v) {
  const s = v == null ? '' : String(v);
  return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/**
 * @param {Array} gastos
 * @param {Map<string,{nombre:string}>} categoriasPorId
 */
export function exportarCSV(gastos, categoriasPorId) {
  const filas = [...gastos]
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.creado || '').localeCompare(b.creado || ''))
    .map((g) => [
      fechaCorta(g.fecha),
      diaSemana(g.fecha),
      categoriasPorId.get(g.categoriaId)?.nombre ?? 'Sin categoría',
      protegerFormula((g.nota || '').replace(/[\r\n]+/g, ' ')),
      formatCSV(g.montoCent),
      g.cotizCent ? formatCSV(g.cotizCent) : '',
      g.usdCent != null ? formatCSV(g.usdCent) : '',
      ETIQUETA_ESTADO[g.estado] ?? '',
    ].map(celda).join(SEP));
  return BOM + [COLUMNAS.join(SEP), ...filas].join(EOL) + EOL;
}

/* ===================== importación ===================== */

/** Decodifica bytes de un CSV: UTF-8 (con o sin BOM) y, si falla, Windows-1252 (Excel «CSV ANSI»). */
export function decodificarBytes(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function detectarSeparador(linea) {
  const cuenta = { ';': 0, ',': 0, '\t': 0 };
  let q = false;
  for (const c of linea) {
    if (c === '"') q = !q;
    else if (!q && c in cuenta) cuenta[c]++;
  }
  const [sep, n] = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0];
  return n > 0 ? sep : ';';
}

/** Parser CSV RFC 4180 (comillas, comillas dobles, saltos de línea dentro de celdas). */
export function parseCSV(texto) {
  const t = String(texto).replace(/^\uFEFF/, '');
  const primera = t.split(/\r?\n/, 1)[0] || '';
  const sep = detectarSeparador(primera);
  const filas = [];
  let fila = [];
  let celdaAct = '';
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') {
        if (t[i + 1] === '"') { celdaAct += '"'; i++; } else q = false;
      } else celdaAct += c;
    } else if (c === '"') {
      q = true;
    } else if (c === sep) {
      fila.push(celdaAct); celdaAct = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      fila.push(celdaAct); celdaAct = '';
      filas.push(fila); fila = [];
    } else celdaAct += c;
  }
  if (celdaAct !== '' || fila.length) { fila.push(celdaAct); filas.push(fila); }
  return { sep, filas: filas.filter((f) => f.some((c) => c.trim() !== '')) };
}

export const normalizarClave = (s) => String(s || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]/g, '');

const ALIAS = {
  fecha: 'fecha',
  categoria: 'categoria', rubro: 'categoria',
  nota: 'nota', detalle: 'nota', descripcion: 'nota', concepto: 'nota',
  montoars: 'monto', monto: 'monto', importe: 'monto', montopesos: 'monto',
  cotizacionusd: 'cotiz', cotizacion: 'cotiz', dolar: 'cotiz',
  montousd: 'usd', usd: 'usd',
  estado: 'estado',
  fechapago: 'fechaPago',
};

function estadoDesde(txt) {
  const k = normalizarClave(txt);
  if (!k) return null;
  if (k.startsWith('pagad')) return 'pagado';
  if (k.startsWith('pend') || k.startsWith('debe') || k.startsWith('adeud') || k.startsWith('impag')) return 'pendiente';
  return null;
}

/** Clave para detectar un gasto repetido entre lo que ya está cargado y lo que se importa. */
export const claveDuplicado = (fecha, categoriaNombre, montoCent, nota) =>
  [fecha, normalizarClave(categoriaNombre), montoCent, (nota || '').trim().toLowerCase()].join('|');

/**
 * Interpreta un CSV ya parseado.
 * @param {string[][]} filas  (incluye encabezado)
 * @param {{existentes: Map<string,number>}} opts  multiconjunto de claves ya cargadas
 * @returns {{validos:Array, duplicados:number, errores:Array<{linea:number,motivo:string}>, total:number}}
 */
export function interpretarFilas(filas, { existentes = new Map() } = {}) {
  if (!filas.length) return { validos: [], duplicados: 0, errores: [{ linea: 1, motivo: 'El archivo está vacío' }], total: 0 };
  const enc = filas[0].map((h) => ALIAS[normalizarClave(h)] || null);
  const idx = Object.fromEntries(enc.map((k, i) => [k, i]).filter(([k]) => k));
  const faltan = ['fecha', 'categoria', 'monto'].filter((k) => !(k in idx));
  if (faltan.length) {
    return {
      validos: [], duplicados: 0, total: 0,
      errores: [{ linea: 1, motivo: `Faltan columnas: ${faltan.join(', ')}. ¿Es un CSV de GastoRápido?` }],
    };
  }
  const quedan = new Map(existentes);
  const validos = [];
  const errores = [];
  let duplicados = 0;

  filas.slice(1).forEach((f, i) => {
    const linea = i + 2;
    const val = (k) => (k in idx ? (f[idx[k]] ?? '').trim() : '');
    const fecha = parseFechaFlexible(val('fecha'));
    if (!fecha) { errores.push({ linea, motivo: `Fecha inválida «${val('fecha')}»` }); return; }
    const categoria = val('categoria') || 'Otros';
    let montoCent;
    try { montoCent = parseMonto(val('monto')).cent; } catch {
      errores.push({ linea, motivo: `Monto inválido «${val('monto')}»` }); return;
    }
    let cotizCent = null;
    if (val('cotiz')) {
      try { cotizCent = parseMonto(val('cotiz')).cent; } catch {
        errores.push({ linea, motivo: `Cotización inválida «${val('cotiz')}» (se importa sin USD)` });
      }
    }
    let usdCent = null;
    if (val('usd')) {
      try { usdCent = parseMonto(val('usd')).cent; } catch { usdCent = null; }
    }
    if (usdCent == null && cotizCent) usdCent = convertirUSD(montoCent, cotizCent);
    const nota = desprotegerFormula(val('nota')).slice(0, 200);
    const estado = estadoDesde(val('estado'));
    const fechaPago = estado === 'pagado' ? parseFechaFlexible(val('fechaPago')) : null;

    const clave = claveDuplicado(fecha, categoria, montoCent, nota);
    const n = quedan.get(clave) || 0;
    if (n > 0) { quedan.set(clave, n - 1); duplicados++; return; }

    validos.push({ fecha, categoriaNombre: categoria, montoCent, nota, cotizCent, usdCent, estado, fechaPago });
  });

  return { validos, duplicados, errores, total: filas.length - 1 };
}
