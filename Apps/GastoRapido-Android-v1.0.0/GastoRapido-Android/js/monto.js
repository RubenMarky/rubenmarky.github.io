/**
 * Parseo y formato de montos con convención argentina.
 *
 * Aritmética exacta con fracciones BigInt: nunca hay errores de coma flotante.
 *
 * Reglas de entrada (mismas que la versión de Windows):
 *   "15000"         -> 15.000,00
 *   "15000,5"       -> 15.000,50   (coma = decimal)
 *   "15.000"        -> 15.000,00   (punto + 3 dígitos = miles)
 *   "1500.5"        -> 1.500,50    (punto del teclado como decimal)
 *   "1.234.567,89"  -> 1.234.567,89
 *   "1200+350*2"    -> 1.900,00    (expresiones + - * / x × ÷ y paréntesis)
 */

export const MAX_CENT = 9_999_999_999_999; // $ 99.999.999.999,99
const MAX_LEN = 80;

export class MontoInvalido extends Error {
  constructor(msg) {
    super(msg);
    this.name = 'MontoInvalido';
  }
}

/* ---------- fracciones exactas ---------- */
const abs = (a) => (a < 0n ? -a : a);
function gcd(a, b) {
  a = abs(a); b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1n;
}
function frac(n, d = 1n) {
  if (d === 0n) throw new MontoInvalido('División por cero');
  if (d < 0n) { n = -n; d = -d; }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}
const add = (a, b) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a, b) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a, b) => frac(a.n * b.n, a.d * b.d);
const div = (a, b) => {
  if (b.n === 0n) throw new MontoInvalido('División por cero');
  return frac(a.n * b.d, a.d * b.n);
};

/** Redondeo half-up (alejado de cero) a centavos. Devuelve BigInt. */
function aCentavos(f) {
  const num = f.n * 100n;
  const neg = num < 0n;
  const q = (abs(num) * 2n + f.d) / (2n * f.d);
  return neg ? -q : q;
}

/* ---------- interpretación de un número suelto ---------- */
const RE_GRUPOS = (sep) => new RegExp(`^\\d{1,3}(\\${sep}\\d{3})+$`);

function enteroConMiles(parte, sep) {
  if (!parte.includes(sep)) {
    if (!/^\d*$/.test(parte)) throw new MontoInvalido(`Número mal escrito: «${parte}»`);
    return parte;
  }
  if (!RE_GRUPOS(sep).test(parte)) {
    throw new MontoInvalido(`Separador de miles mal ubicado: «${parte}»`);
  }
  return parte.split(sep).join('');
}

/**
 * Convierte un literal ("15.000", "1500,5", "1.234.567,89") en fracción exacta.
 * Exportado para tests.
 */
export function interpretarNumero(s) {
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) {
    throw new MontoInvalido(`Número mal escrito: «${s}»`);
  }
  const puntos = (s.match(/\./g) || []).length;
  const comas = (s.match(/,/g) || []).length;
  let entero = s;
  let decimales = '';

  if (puntos && comas) {
    // El último separador que aparece es el decimal.
    const decSep = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.';
    const milSep = decSep === ',' ? '.' : ',';
    if ((decSep === ',' ? comas : puntos) > 1) {
      throw new MontoInvalido(`Hay más de un separador decimal en «${s}»`);
    }
    const i = s.lastIndexOf(decSep);
    entero = enteroConMiles(s.slice(0, i), milSep);
    decimales = s.slice(i + 1);
  } else if (comas) {
    if (comas === 1) {
      const i = s.indexOf(',');
      entero = s.slice(0, i);
      decimales = s.slice(i + 1);
    } else {
      entero = enteroConMiles(s, ',');
    }
  } else if (puntos) {
    if (puntos > 1) {
      entero = enteroConMiles(s, '.');
    } else {
      const i = s.indexOf('.');
      const izq = s.slice(0, i);
      const der = s.slice(i + 1);
      const esMiles = der.length === 3 && /^[1-9]\d{0,2}$/.test(izq);
      if (esMiles) {
        entero = izq + der;
      } else {
        entero = izq;
        decimales = der;
      }
    }
  }

  if (!/^\d*$/.test(entero) || !/^\d*$/.test(decimales)) {
    throw new MontoInvalido(`Número mal escrito: «${s}»`);
  }
  const dig = (entero || '0') + decimales;
  return frac(BigInt(dig), 10n ** BigInt(decimales.length));
}

/* ---------- tokenizador + parser recursivo ---------- */
function normalizar(texto) {
  return String(texto ?? '')
    .replace(/[\s\u00a0$]/g, '')
    .replace(/[×xX]/g, '*')
    .replace(/[÷:]/g, '/')
    .replace(/[−–—]/g, '-');
}

function tokenizar(t) {
  const tokens = [];
  let i = 0;
  while (i < t.length) {
    const c = t[i];
    if ('+-*/()'.includes(c)) { tokens.push({ tipo: c }); i++; continue; }
    if (/[\d.,]/.test(c)) {
      let j = i;
      while (j < t.length && /[\d.,]/.test(t[j])) j++;
      tokens.push({ tipo: 'num', valor: interpretarNumero(t.slice(i, j)) });
      i = j;
      continue;
    }
    throw new MontoInvalido(`Carácter no válido: «${c}»`);
  }
  return tokens;
}

function evaluar(tokens) {
  let pos = 0;
  const ver = () => tokens[pos];
  const tomar = () => tokens[pos++];

  function expr() {
    let v = termino();
    while (ver() && (ver().tipo === '+' || ver().tipo === '-')) {
      const op = tomar().tipo;
      const r = termino();
      v = op === '+' ? add(v, r) : sub(v, r);
    }
    return v;
  }
  function termino() {
    let v = factor();
    while (ver() && (ver().tipo === '*' || ver().tipo === '/')) {
      const op = tomar().tipo;
      const r = factor();
      v = op === '*' ? mul(v, r) : div(v, r);
    }
    return v;
  }
  function factor() {
    const t = tomar();
    if (!t) throw new MontoInvalido('La expresión está incompleta');
    if (t.tipo === '-') return sub(frac(0n), factor());
    if (t.tipo === '+') return factor();
    if (t.tipo === 'num') return t.valor;
    if (t.tipo === '(') {
      const v = expr();
      if (!ver() || ver().tipo !== ')') throw new MontoInvalido('Falta cerrar un paréntesis');
      tomar();
      return v;
    }
    throw new MontoInvalido('La expresión está incompleta');
  }

  const v = expr();
  if (pos < tokens.length) throw new MontoInvalido('Sobra algo al final de la expresión');
  return v;
}

/**
 * Parsea el texto del campo Monto.
 * @returns {{cent:number, esExpresion:boolean}}
 * @throws {MontoInvalido}
 */
export function parseMonto(texto) {
  const t = normalizar(texto);
  if (!t) throw new MontoInvalido('Ingresá un monto');
  if (t.length > MAX_LEN) throw new MontoInvalido('La expresión es demasiado larga');
  const tokens = tokenizar(t);
  const esExpresion = tokens.length > 1;
  const cent = aCentavos(evaluar(tokens));
  if (cent <= 0n) throw new MontoInvalido('El monto tiene que ser mayor a cero');
  if (cent > BigInt(MAX_CENT)) throw new MontoInvalido('El monto es demasiado grande');
  return { cent: Number(cent), esExpresion };
}

/** Como parseMonto pero devuelve null en vez de lanzar. */
export function intentarMonto(texto) {
  try { return parseMonto(texto); } catch { return null; }
}

/* ---------- formato ---------- */
function partes(cent) {
  const neg = cent < 0;
  const c = Math.round(Math.abs(cent));
  const ent = Math.floor(c / 100);
  const dec = String(c % 100).padStart(2, '0');
  const entTxt = String(ent).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return { neg, entTxt, dec };
}

/** 1500050 -> "15.000,50" */
export function formatNumero(cent, { decimales = true } = {}) {
  const { neg, entTxt, dec } = partes(cent);
  return (neg ? '-' : '') + entTxt + (decimales ? ',' + dec : '');
}

/** 1500050 -> "$ 15.000,50"   (sinCentavos: "$ 15.001" redondeado) */
export function formatARS(cent, { sinCentavos = false } = {}) {
  if (sinCentavos) {
    const r = Math.round(cent / 100) * 100;
    const { neg, entTxt } = partes(r);
    return (neg ? '-' : '') + '$ ' + entTxt;
  }
  const { neg, entTxt, dec } = partes(cent);
  return (neg ? '-' : '') + '$ ' + entTxt + ',' + dec;
}

export function formatUSD(cent) {
  const { neg, entTxt, dec } = partes(cent);
  return (neg ? '-' : '') + 'US$ ' + entTxt + ',' + dec;
}

/** Formato para CSV de Excel en español: sin miles, coma decimal. 1500050 -> "15000,50" */
export function formatCSV(cent) {
  const neg = cent < 0;
  const c = Math.round(Math.abs(cent));
  return (neg ? '-' : '') + Math.floor(c / 100) + ',' + String(c % 100).padStart(2, '0');
}

/**
 * Equivalente en USD (centavos) dado un monto ARS y una cotización ARS/USD,
 * ambos en centavos. Redondeo half-up exacto.
 */
export function convertirUSD(montoCent, cotizCent) {
  if (!cotizCent || cotizCent <= 0) return null;
  const n = BigInt(Math.round(montoCent)) * 100n;
  const d = BigInt(Math.round(cotizCent));
  return Number((n * 2n + d) / (2n * d));
}
