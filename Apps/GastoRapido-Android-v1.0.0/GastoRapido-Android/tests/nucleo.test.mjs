// Ejecutar: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMonto, intentarMonto, formatARS, formatUSD, formatCSV, formatNumero, convertirUSD, MontoInvalido,
} from '../js/monto.js';
import {
  fechaLarga, fechaCorta, diaSemana, parseFechaFlexible, sumarMeses, diasDelMes, etiquetaDia, mesLargo, esISOValida,
} from '../js/fechas.js';
import { exportarCSV, parseCSV, interpretarFilas, claveDuplicado, decodificarBytes, COLUMNAS } from '../js/csv.js';
import { resumenMes, filtrarGastos, agruparPorDia } from '../js/stats.js';

const c = (t) => parseMonto(t).cent;

test('montos: reglas argentinas de la versión Windows', () => {
  assert.equal(c('15000'), 1_500_000);
  assert.equal(c('15000,5'), 1_500_050);
  assert.equal(c('15.000'), 1_500_000);
  assert.equal(c('1500.5'), 150_050);
  assert.equal(c('1.234.567,89'), 123_456_789);
  assert.equal(c('1200+350*2'), 190_000);
});

test('montos: variantes de teclado y bordes', () => {
  assert.equal(c('1.5'), 150);
  assert.equal(c('0.500'), 50);           // 0 + punto + 3 dígitos -> decimal
  assert.equal(c('100.000'), 10_000_000);
  assert.equal(c('1500.500'), 150_050);   // 4 dígitos antes -> decimal
  assert.equal(c(',5'), 50);
  assert.equal(c('15000,'), 1_500_000);   // coma final mientras se tipea
  assert.equal(c('1,234.56'), 123_456);   // formato inglés también
  assert.equal(c('1,234,567'), 123_456_700);
  assert.equal(c('$ 15.000,50'), 1_500_050);
  assert.equal(c('1200 × 3'), 360_000);
  assert.equal(c('9000÷4'), 225_000);
  assert.equal(c('10/3'), 333);           // half-up
  assert.equal(c('0,005'), 1);            // 0,005 -> 0,01
  assert.equal(c('(1000+500)*2-1000'), 200_000);
  assert.equal(c('1000−200'), 80_000);    // signo menos unicode del teclado
  assert.equal(c('0.1*3'), 30);           // exacto, sin flotantes
  assert.equal(c('-100+300'), 20_000);
  assert.equal(parseMonto('1200+350').esExpresion, true);
  assert.equal(parseMonto('1200').esExpresion, false);
});

test('montos: errores claros', () => {
  for (const malo of ['', '0', '-5', 'abc', '1..2', '1.23.4', '12,34,5', '5/0', '(1+2', '1+', '++', '1.2,3,4',
    '999999999999999', '1,2.3,4']) {
    assert.throws(() => parseMonto(malo), MontoInvalido, `debería fallar: «${malo}»`);
  }
  assert.equal(intentarMonto('xx'), null);
});

test('formato de montos', () => {
  assert.equal(formatARS(1_500_050), '$ 15.000,50');
  assert.equal(formatARS(5), '$ 0,05');
  assert.equal(formatARS(123_456_789), '$ 1.234.567,89');
  assert.equal(formatARS(1_500_050, { sinCentavos: true }), '$ 15.001');
  assert.equal(formatARS(-2500), '-$ 25,00');
  assert.equal(formatUSD(1234), 'US$ 12,34');
  assert.equal(formatCSV(123_456_789), '1234567,89');
  assert.equal(formatNumero(100), '1,00');
  assert.equal(convertirUSD(1_500_000, 150_000), 1000);   // 15000 / 1500 = 10,00
  assert.equal(convertirUSD(100_000, 300_000), 33);         // 1000/3000 = 0,333 -> 0,33
  assert.equal(convertirUSD(100, 0), null);
});

test('fechas en español', () => {
  assert.equal(fechaLarga('2026-11-28'), 'sábado, 28 de noviembre de 2026');
  assert.equal(fechaLarga('2026-12-18'), 'viernes, 18 de diciembre de 2026');
  assert.equal(fechaCorta('2026-03-05'), '05/03/2026');
  assert.equal(diaSemana('2026-11-25'), 'Miércoles');
  assert.equal(mesLargo('2026-12'), 'diciembre 2026');
  assert.equal(parseFechaFlexible('28/11/2026'), '2026-11-28');
  assert.equal(parseFechaFlexible('5-3-26'), '2026-03-05');
  assert.equal(parseFechaFlexible('2026-11-28 10:20'), '2026-11-28');
  assert.equal(parseFechaFlexible('31/02/2026'), null);
  assert.equal(esISOValida('2026-02-29'), false);
  assert.equal(sumarMeses('2026-01', -1), '2025-12');
  assert.equal(sumarMeses('2026-12', 1), '2027-01');
  assert.equal(diasDelMes('2028-02'), 29);
  assert.equal(etiquetaDia('2026-12-18', '2026-12-18'), 'Hoy');
  assert.equal(etiquetaDia('2026-12-17', '2026-12-18'), 'Ayer');
  assert.equal(etiquetaDia('2026-12-10', '2026-12-18'), 'jue 10 dic');
  assert.equal(etiquetaDia('2025-12-10', '2026-12-18'), 'mié 10 dic 2025');
});

const cats = new Map([
  ['c1', { id: 'c1', nombre: 'Herramientas' }],
  ['c2', { id: 'c2', nombre: 'Comida' }],
  ['c3', { id: 'c3', nombre: 'Publicidad' }],
]);
const g = (o) => ({ id: Math.random().toString(36), creado: '2026-12-01T10:00:00Z', nota: '', cotizCent: null, usdCent: null, estado: null, fechaPago: null, ...o });

test('CSV: exportación exacta para Excel', () => {
  const csv = exportarCSV([
    g({ fecha: '2026-11-28', categoriaId: 'c2', nota: 'Almuerzo; con "cliente"', montoCent: 1_500_050, cotizCent: 150_000, usdCent: 1000, estado: 'pagado' }),
    g({ fecha: '2026-11-27', categoriaId: 'c1', nota: '=HYPERLINK("x")', montoCent: 99, estado: 'pendiente' }),
  ], cats);
  assert.ok(csv.startsWith('\uFEFF'), 'lleva BOM');
  const lineas = csv.slice(1).split('\r\n');
  assert.equal(lineas[0], COLUMNAS.join(';'));
  assert.equal(lineas[0], 'Fecha;Día;Categoría;Nota;Monto_ARS;Cotización_USD;Monto_USD;Estado');
  assert.equal(lineas[1], `27/11/2026;Viernes;Herramientas;"'=HYPERLINK(""x"")";0,99;;;Pendiente`);
  assert.equal(lineas[2], '28/11/2026;Sábado;Comida;"Almuerzo; con ""cliente""";15000,50;1500,00;10,00;Pagado');
  assert.equal(lineas[3], '');
});

test('CSV: ida y vuelta, deduplicación y ANSI', () => {
  const orig = [
    g({ fecha: '2026-11-28', categoriaId: 'c2', nota: 'Café', montoCent: 150_000, estado: 'pagado' }),
    g({ fecha: '2026-11-28', categoriaId: 'c2', nota: 'Café', montoCent: 150_000 }), // repetido legítimo
    g({ fecha: '2026-11-29', categoriaId: 'c3', nota: 'Volantes\nmultilínea', montoCent: 2_000_000, cotizCent: 140_000, usdCent: 1429, estado: 'pendiente' }),
  ];
  const csv = exportarCSV(orig, cats);
  const { sep, filas } = parseCSV(csv);
  assert.equal(sep, ';');
  const r = interpretarFilas(filas);
  assert.equal(r.validos.length, 3);
  assert.equal(r.errores.length, 0);
  assert.deepEqual(r.validos.map((v) => v.montoCent), [150_000, 150_000, 2_000_000]);
  assert.equal(r.validos[2].estado, 'pendiente');
  assert.equal(r.validos[2].cotizCent, 140_000);
  assert.equal(r.validos[2].usdCent, 1429);
  assert.equal(r.validos[2].nota, 'Volantes multilínea');

  // Si ya existe uno de los dos cafés, importa solo el otro.
  const existentes = new Map([[claveDuplicado('2026-11-28', 'comida', 150_000, 'café'), 1]]);
  const r2 = interpretarFilas(filas, { existentes });
  assert.equal(r2.duplicados, 1);
  assert.equal(r2.validos.length, 2);

  // CSV guardado por Excel en ANSI con coma como separador y montos con miles
  const ansi = Uint8Array.from([...'Fecha,Categoría,Monto_ARS,Estado\r\n01/12/2026,Comida,"1.500,50",Debe\r\n']
    .map((ch) => ch.charCodeAt(0)));
  const t = decodificarBytes(ansi);
  const r3 = interpretarFilas(parseCSV(t).filas);
  assert.match(t, /^Fecha,Categoría,/);
  assert.equal(r3.validos[0].categoriaNombre, 'Comida');
  assert.equal(r3.validos[0].montoCent, 150_050);
  assert.equal(r3.validos[0].estado, 'pendiente');
});

test('CSV: errores por fila y encabezado inválido', () => {
  const r = interpretarFilas(parseCSV('Fecha;Categoría;Monto_ARS\n99/99/2026;Comida;100\n01/12/2026;Comida;abc\n01/12/2026;;50').filas);
  assert.equal(r.errores.length, 2);
  assert.equal(r.validos.length, 1);
  assert.equal(r.validos[0].categoriaNombre, 'Otros');
  const r2 = interpretarFilas(parseCSV('a;b;c\n1;2;3').filas);
  assert.match(r2.errores[0].motivo, /Faltan columnas/);
});

test('métricas del mes con comparación al mismo día', () => {
  const gastos = [
    g({ fecha: '2026-12-01', categoriaId: 'c1', montoCent: 100_000, cotizCent: 100_000, usdCent: 100 }),
    g({ fecha: '2026-12-10', categoriaId: 'c2', montoCent: 50_000, estado: 'pendiente' }),
    g({ fecha: '2026-12-10', categoriaId: 'c2', montoCent: 50_000 }),
    g({ fecha: '2026-11-05', categoriaId: 'c1', montoCent: 100_000 }),
    g({ fecha: '2026-11-25', categoriaId: 'c1', montoCent: 900_000 }),          // fuera del tramo comparable
    g({ fecha: '2026-10-02', categoriaId: 'c3', montoCent: 7_000, estado: 'pendiente' }),
  ];
  const r = resumenMes({ gastos, mes: '2026-12', hoy: '2026-12-10', tasaCent: 100_000 });
  assert.equal(r.total, 200_000);
  assert.equal(r.cantidad, 3);
  assert.equal(r.anterior.total, 1_000_000);
  assert.equal(r.anterior.mismoTramo, 100_000);
  assert.equal(r.variacion, 100);                  // 2000 vs 1000 al día 10
  assert.equal(r.promedioDiario, 20_000);          // 2000 / 10 días
  assert.equal(r.proyeccion, 620_000);             // 200 * 31
  assert.equal(r.usd.cent, 100 + 50 + 50);         // 1 USD propio + 1000 estimados a 1000
  assert.equal(r.usd.estimado, true);
  assert.equal(r.porCategoria[0].categoriaId, 'c1');
  assert.equal(r.porCategoria[0].pct, 50);
  assert.equal(r.pendientes.n, 2);
  assert.equal(r.pendientes.cent, 57_000);
  assert.equal(r.pendientes.diasMasViejo, 69);

  const pasado = resumenMes({ gastos, mes: '2026-11', hoy: '2026-12-10' });
  assert.equal(pasado.esActual, false);
  assert.equal(pasado.proyeccion, null);
  assert.equal(pasado.promedioDiario, Math.round(1_000_000 / 30));
  assert.equal(pasado.usd.cent, null);             // sin cotización ni tasa
});

test('filtros, búsqueda sin acentos y agrupación', () => {
  const gastos = [
    g({ fecha: '2026-12-10', categoriaId: 'c2', montoCent: 1, nota: 'Café con Juan', creado: 'a' }),
    g({ fecha: '2026-12-10', categoriaId: 'c1', montoCent: 2, nota: 'Taladro', estado: 'pendiente', creado: 'b' }),
    g({ fecha: '2026-12-09', categoriaId: 'c2', montoCent: 4, nota: 'Medialunas', estado: 'pagado' }),
    g({ fecha: '2026-11-30', categoriaId: 'c2', montoCent: 8 }),
  ];
  const nombre = (id) => cats.get(id)?.nombre;
  assert.equal(filtrarGastos(gastos, { mes: '2026-12' }).length, 3);
  assert.equal(filtrarGastos(gastos, { mes: '2026-12', texto: 'cafe' }).length, 1);
  assert.equal(filtrarGastos(gastos, { mes: '2026-12', texto: 'herram', nombreCategoria: nombre }).length, 1);
  assert.equal(filtrarGastos(gastos, { mes: '2026-12', estado: 'ninguno' }).length, 1);
  assert.equal(filtrarGastos(gastos, { categoriaId: 'c2' }).length, 3);
  const lista = filtrarGastos(gastos, { mes: '2026-12' });
  assert.equal(lista[0].nota, 'Taladro');              // más nuevo primero
  const grupos = agruparPorDia(lista);
  assert.equal(grupos.length, 2);
  assert.equal(grupos[0].total, 3);
});
