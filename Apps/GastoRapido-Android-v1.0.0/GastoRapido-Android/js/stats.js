/** Métricas del mes, puras y testeables. */
import { mesDe, diasDelMes, sumarMeses, diferenciaDias } from './fechas.js';
import { convertirUSD } from './monto.js';
import { normalizarClave } from './csv.js';

const suma = (arr) => arr.reduce((s, g) => s + g.montoCent, 0);

/**
 * @param {object} p
 * @param {Array} p.gastos       todos los gastos
 * @param {string} p.mes         'YYYY-MM' que se está viendo
 * @param {string} p.hoy         'YYYY-MM-DD'
 * @param {number|null} p.tasaCent  cotización actual (para estimar USD de gastos sin cotización)
 */
export function resumenMes({ gastos, mes, hoy, tasaCent = null }) {
  const delMes = gastos.filter((g) => mesDe(g.fecha) === mes);
  const mesAnt = sumarMeses(mes, -1);
  const delAnt = gastos.filter((g) => mesDe(g.fecha) === mesAnt);

  const total = suma(delMes);
  const esActual = mes === mesDe(hoy);
  const diasMes = diasDelMes(mes);
  const diaCorte = esActual ? Number(hoy.slice(8, 10)) : diasMes;

  // Comparación justa: en el mes en curso se compara contra el mismo tramo del mes anterior.
  const corteAnt = Math.min(diaCorte, diasDelMes(mesAnt));
  const antMismoTramo = suma(delAnt.filter((g) => Number(g.fecha.slice(8, 10)) <= corteAnt));
  const actualTramo = esActual ? suma(delMes.filter((g) => Number(g.fecha.slice(8, 10)) <= diaCorte)) : total;
  const variacion = antMismoTramo > 0 ? ((actualTramo - antMismoTramo) / antMismoTramo) * 100 : null;

  // USD: cada gasto con su propia cotización; los que no tienen, se estiman con la actual.
  let usdCent = 0;
  let estimado = false;
  let sinTasa = 0;
  for (const g of delMes) {
    if (g.usdCent != null) usdCent += g.usdCent;
    else if (tasaCent) { usdCent += convertirUSD(g.montoCent, tasaCent); estimado = true; }
    else sinTasa++;
  }

  const porCatMap = new Map();
  for (const g of delMes) {
    const e = porCatMap.get(g.categoriaId) || { categoriaId: g.categoriaId, cent: 0, n: 0 };
    e.cent += g.montoCent; e.n++;
    porCatMap.set(g.categoriaId, e);
  }
  const porCategoria = [...porCatMap.values()]
    .sort((a, b) => b.cent - a.cent)
    .map((e) => ({ ...e, pct: total ? (e.cent / total) * 100 : 0 }));

  const pendientes = gastos.filter((g) => g.estado === 'pendiente');
  const masViejo = pendientes.reduce((m, g) => (!m || g.fecha < m ? g.fecha : m), null);

  const promedioDiario = diaCorte > 0 ? total / diaCorte : 0;

  return {
    mes,
    esActual,
    total,
    cantidad: delMes.length,
    usd: { cent: (sinTasa === delMes.length && delMes.length) ? null : usdCent, estimado, sinTasa },
    anterior: { mes: mesAnt, total: suma(delAnt), mismoTramo: antMismoTramo, corte: corteAnt },
    variacion,
    promedioDiario: Math.round(promedioDiario),
    proyeccion: esActual ? Math.round(promedioDiario * diasMes) : null,
    diaCorte,
    diasMes,
    porCategoria,
    pendientes: {
      cent: suma(pendientes),
      n: pendientes.length,
      delMes: suma(delMes.filter((g) => g.estado === 'pendiente')),
      diasMasViejo: masViejo ? diferenciaDias(masViejo, hoy) : null,
    },
  };
}

/**
 * Filtra y ordena (más nuevo primero) para la lista de movimientos.
 * @param {{mes?:string, categoriaId?:string|null, estado?:'todos'|'pagado'|'pendiente'|'ninguno', texto?:string, nombreCategoria?:(id)=>string}} f
 */
export function filtrarGastos(gastos, f = {}) {
  const q = normalizarClave(f.texto || '');
  const estado = f.estado || 'todos';
  return gastos
    .filter((g) => {
      if (f.mes && mesDe(g.fecha) !== f.mes) return false;
      if (f.categoriaId && g.categoriaId !== f.categoriaId) return false;
      if (estado === 'pagado' && g.estado !== 'pagado') return false;
      if (estado === 'pendiente' && g.estado !== 'pendiente') return false;
      if (estado === 'ninguno' && g.estado) return false;
      if (q) {
        const hay = normalizarClave(g.nota) + '|' + normalizarClave(f.nombreCategoria?.(g.categoriaId) || '');
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.creado || '').localeCompare(a.creado || ''));
}

/** Agrupa una lista ya ordenada por día: [{fecha, total, items}] */
export function agruparPorDia(lista) {
  const grupos = [];
  for (const g of lista) {
    let gr = grupos[grupos.length - 1];
    if (!gr || gr.fecha !== g.fecha) { gr = { fecha: g.fecha, total: 0, items: [] }; grupos.push(gr); }
    gr.total += g.montoCent;
    gr.items.push(g);
  }
  return grupos;
}
