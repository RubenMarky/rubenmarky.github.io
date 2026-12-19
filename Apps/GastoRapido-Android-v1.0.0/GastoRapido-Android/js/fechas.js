/** Fechas en español rioplatense, siempre en hora local y como 'YYYY-MM-DD'. */

export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const pad = (n) => String(n).padStart(2, '0');

export function aISO(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function hoyISO(ahora = new Date()) {
  return aISO(ahora);
}

/** 'YYYY-MM-DD' -> Date a mediodía local (evita saltos por horario de verano). */
export function deISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function esISOValida(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return false;
  const d = deISO(iso);
  return aISO(d) === iso;
}

export const mesDe = (iso) => iso.slice(0, 7);

export function diasDelMes(mes) {
  const [y, m] = mes.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function sumarMeses(mes, delta) {
  const [y, m] = mes.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function sumarDias(iso, delta) {
  const d = deISO(iso);
  d.setDate(d.getDate() + delta);
  return aISO(d);
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** '2026-11-28' -> 'sábado, 28 de noviembre de 2026' */
export function fechaLarga(iso) {
  const d = deISO(iso);
  return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}

/** '2026-11-28' -> '28/11/2026' */
export function fechaCorta(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** '2026-11-28' -> 'Sábado' */
export function diaSemana(iso) {
  return cap(DIAS[deISO(iso).getDay()]);
}

/** '2026-12' -> 'diciembre 2026' */
export function mesLargo(mes) {
  const [y, m] = mes.split('-').map(Number);
  return `${MESES[m - 1]} ${y}`;
}

/** Encabezado de grupo en la lista: 'Hoy', 'Ayer', 'jue 17 dic'. */
export function etiquetaDia(iso, hoy = hoyISO()) {
  if (iso === hoy) return 'Hoy';
  if (iso === sumarDias(hoy, -1)) return 'Ayer';
  const d = deISO(iso);
  const base = `${DIAS_CORTOS[d.getDay()]} ${d.getDate()} ${MESES_CORTOS[d.getMonth()]}`;
  return iso.slice(0, 4) === hoy.slice(0, 4) ? base : `${base} ${d.getFullYear()}`;
}

/**
 * Acepta '28/11/2026', '28-11-2026', '28/11/26', '2026-11-28', '2026/11/28'.
 * Devuelve 'YYYY-MM-DD' o null.
 */
export function parseFechaFlexible(txt) {
  const s = String(txt || '').trim().split(/[ T]/)[0];
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  let iso = null;
  if (m) {
    iso = `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  } else {
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/);
    if (m) {
      const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      iso = `${y}-${pad(+m[2])}-${pad(+m[1])}`;
    }
  }
  return iso && esISOValida(iso) ? iso : null;
}

/** Diferencia en días enteros entre dos ISO (b - a). */
export function diferenciaDias(a, b) {
  return Math.round((deISO(b) - deISO(a)) / 86_400_000);
}
