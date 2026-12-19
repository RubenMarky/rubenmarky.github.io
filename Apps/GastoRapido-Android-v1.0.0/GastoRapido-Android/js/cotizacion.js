/**
 * Cotización del dólar CCL (contado con liquidación), venta.
 *   Hoy:       dolarapi.com  → respaldo: argentinadatos.com
 *   Histórico: argentinadatos.com (retrocede hasta 7 días por fines de semana/feriados)
 * Todo se cachea en IndexedDB para funcionar sin internet.
 */
import { kvGet, kvSet } from './db.js';
import { hoyISO, sumarDias } from './fechas.js';

const URL_HOY = 'https://dolarapi.com/v1/dolares/contadoconliqui';
const URL_HIST = 'https://api.argentinadatos.com/v1/cotizaciones/dolares/contadoconliqui';
const TIMEOUT_MS = 7000;
const VIGENCIA_HOY_MS = 30 * 60 * 1000;

async function getJSON(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

const aCent = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};

/** @returns {{cent:number, fecha:string, fuente:string, ts:number, viejo?:boolean}|null} */
export async function cclHoy({ forzar = false } = {}) {
  const cache = await kvGet('ccl:hoy');
  if (!forzar && cache && Date.now() - cache.ts < VIGENCIA_HOY_MS) return cache;
  if (globalThis.navigator && navigator.onLine === false) return cache ? { ...cache, viejo: true } : null;

  try {
    const d = await getJSON(URL_HOY);
    const cent = aCent(d.venta);
    if (cent) {
      const r = { cent, fecha: (d.fechaActualizacion || '').slice(0, 10) || hoyISO(), fuente: 'dolarapi.com', ts: Date.now() };
      await kvSet('ccl:hoy', r);
      await kvSet(`ccl:${hoyISO()}`, r);
      return r;
    }
  } catch { /* probamos el respaldo */ }

  const h = await cclDeFecha(hoyISO(), { sinCache: true });
  if (h) {
    const r = { ...h, ts: Date.now() };
    await kvSet('ccl:hoy', r);
    return r;
  }
  return cache ? { ...cache, viejo: true } : null;
}

/**
 * Cotización de una fecha dada (para gastos de otros días).
 * @returns {{cent:number, fecha:string, fuente:string}|null}
 */
export async function cclDeFecha(iso, { sinCache = false } = {}) {
  if (iso === hoyISO() && !sinCache) return cclHoy();
  if (!sinCache) {
    const c = await kvGet(`ccl:${iso}`);
    if (c) return c;
  }
  if (globalThis.navigator && navigator.onLine === false) return null;

  for (let i = 0; i < 7; i++) {
    const f = sumarDias(iso, -i);
    try {
      const d = await getJSON(`${URL_HIST}/${f.replace(/-/g, '/')}`);
      const item = Array.isArray(d) ? d[0] : d;
      const cent = aCent(item?.venta);
      if (cent) {
        const r = { cent, fecha: f, fuente: 'argentinadatos.com' };
        await kvSet(`ccl:${iso}`, r);
        return r;
      }
    } catch (e) {
      // Sin conexión, CORS o timeout: no tiene sentido seguir retrocediendo días.
      if (e.name === 'AbortError' || e instanceof TypeError) return null;
    }
  }
  return null;
}
