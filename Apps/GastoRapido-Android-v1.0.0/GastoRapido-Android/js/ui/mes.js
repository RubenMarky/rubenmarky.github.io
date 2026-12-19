/** Vista MES: KPIs, gráfico por categoría y movimientos filtrables. */
import { state, mapaCategorias, categoriaPorId, alternarEstado, tasaVigente, guardarAjustes, instantanea } from '../store.js';
import { resumenMes, filtrarGastos, agruparPorDia } from '../stats.js';
import { formatARS, formatUSD } from '../monto.js';
import { hoyISO, mesDe, mesLargo, sumarMeses, etiquetaDia, MESES, diferenciaDias } from '../fechas.js';
import { exportarCSV } from '../csv.js';
import { generarPNG } from '../png.js';
import { $, esc, colorSeguro, toast, vibrar, marcarSeg, entregarArchivo } from './base.js';
import { I } from './iconos.js';
import { abrirEditorGasto } from './gasto.js';

const PASO_LISTA = 150;

const v = {
  mes: mesDe(hoyISO()),
  categoriaId: null,
  estado: 'todos',
  texto: '',
  todosMeses: false,     // para «Pendiente (histórico)»
  limite: PASO_LISTA,
  sucio: true,
  seguirActual: true,    // true mientras se mira el mes en curso
};

let raiz;
const visible = () => raiz.classList.contains('activa');
const nombreCat = (id) => categoriaPorId(id)?.nombre || '';
const pct = (n) => n.toFixed(1).replace('.', ',') + '%';
const mesCorto = (mes) => MESES[Number(mes.slice(5)) - 1].slice(0, 3);

/* ---------- KPIs ---------- */
function htmlKPIs(r) {
  let varTxt = '<span class="var igual">sin datos del mes anterior</span>';
  if (r.variacion != null) {
    const cls = r.variacion > 0.05 ? 'sube' : r.variacion < -0.05 ? 'baja' : 'igual';
    const flecha = cls === 'sube' ? '▲' : cls === 'baja' ? '▼' : '=';
    const ref = r.esActual ? ` al día ${r.anterior.corte}` : '';
    varTxt = `<span class="var ${cls}" title="Comparado con ${mesLargo(r.anterior.mes)}${ref}">${flecha} ${pct(Math.abs(r.variacion))} vs ${mesCorto(r.anterior.mes)}${ref}</span>`;
  }
  let usd = '<span class="dim">USD: sin cotización</span>';
  if (r.usd.cent != null) usd = `<span class="num dim">${r.usd.estimado ? '≈ ' : ''}${formatUSD(r.usd.cent)}</span>`;
  const p = r.pendientes;
  return `
    <div class="kpi total">
      <h4>${r.esActual ? 'Total del mes' : 'Total del mes (cerrado)'}</h4>
      <div class="v">${formatARS(r.total)}</div>
      <div class="fila-s">${usd}${varTxt}</div>
    </div>
    <div class="kpi"><h4>Promedio diario</h4><div class="v">${formatARS(r.promedioDiario, { sinCentavos: true })}</div>
      <div class="s">${r.cantidad} gasto${r.cantidad === 1 ? '' : 's'} en ${r.diaCorte} día${r.diaCorte === 1 ? '' : 's'}</div></div>
    ${r.esActual
    ? `<div class="kpi"><h4>Proyección</h4><div class="v">${formatARS(r.proyeccion, { sinCentavos: true })}</div><div class="s">al ritmo actual</div></div>`
    : `<div class="kpi"><h4>Mes anterior</h4><div class="v">${formatARS(r.anterior.total, { sinCentavos: true })}</div><div class="s">${mesLargo(r.anterior.mes)}</div></div>`}
    <div class="kpi pend${p.n ? '' : ' cero'}" role="button" tabindex="0" data-a="ver-pendientes" style="grid-column:span 2">
      <h4>Pendiente de pago · histórico</h4>
      <div class="v">${formatARS(p.cent)}</div>
      <div class="s">${p.n ? `${p.n} gasto${p.n === 1 ? '' : 's'}${p.diasMasViejo != null ? ` · el más viejo ${p.diasMasViejo === 0 ? 'es de hoy' : p.diasMasViejo === 1 ? 'es de ayer' : `tiene ${p.diasMasViejo} días`}` : ''} ›` : 'nada adeudado'}</div>
    </div>`;
}

/* ---------- gráfico ---------- */
function htmlGrafico(r, cats) {
  if (!r.porCategoria.length) {
    return `<div class="vacio-box">${I.vacio}<div>Sin gastos en ${mesLargo(r.mes)}</div></div>`;
  }
  const sel = v.categoriaId;
  if (state.ajustes.graficoTipo === 'dona') {
    const R = 70;
    const C = 2 * Math.PI * R;
    const gap = r.porCategoria.length > 1 ? 2 : 0;
    let acc = 0;
    const segs = r.porCategoria.map((e) => {
      const c = cats.get(e.categoriaId);
      const len = Math.max(0, (e.cent / r.total) * C - gap);
      const s = `<circle class="seg-dona${sel && sel !== e.categoriaId ? ' atenuada' : ''}" data-cat="${esc(e.categoriaId)}"
        r="${R}" cx="90" cy="90" fill="none" stroke="${colorSeguro(c?.color)}" stroke-width="24"
        stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}"
        style="filter:drop-shadow(0 0 5px ${colorSeguro(c?.color)})"><title>${esc(c?.nombre)} ${pct(e.pct)}</title></circle>`;
      acc += (e.cent / r.total) * C;
      return s;
    }).join('');
    const totalTxt = formatARS(r.total, { sinCentavos: true });
    return `<div class="dona">
      <svg viewBox="0 0 180 180" role="img" aria-label="Gráfico de dona por categoría">
        <circle r="${R}" cx="90" cy="90" fill="none" stroke="rgba(255,255,255,.04)" stroke-width="24"/>
        <g transform="rotate(-90 90 90)">${segs}</g>
        <text x="90" y="84" text-anchor="middle" class="centro-l">TOTAL</text>
        <text x="90" y="104" text-anchor="middle" class="centro-v" style="font-size:${totalTxt.length > 12 ? 12 : 15}px">${totalTxt}</text>
      </svg>
      <div class="leyenda">${r.porCategoria.map((e) => {
    const c = cats.get(e.categoriaId);
    return `<button data-cat="${esc(e.categoriaId)}" class="${sel && sel !== e.categoriaId ? 'atenuada' : ''}" style="--c:${colorSeguro(c?.color)}">
          <i class="dot"></i><span>${esc(c?.nombre || '¿?')}</span><em>${pct(e.pct)}</em></button>`;
  }).join('')}</div>
    </div>`;
  }
  const max = r.porCategoria[0].cent || 1;
  return `<div class="barras">${r.porCategoria.map((e) => {
    const c = cats.get(e.categoriaId);
    return `<button class="barra${sel && sel !== e.categoriaId ? ' atenuada' : ''}" data-cat="${esc(e.categoriaId)}" style="--c:${colorSeguro(c?.color)}">
      <span class="n"><i class="dot"></i><span>${esc(c?.nombre || '¿?')}</span></span>
      <span class="m">${formatARS(e.cent, { sinCentavos: true })}<em>${pct(e.pct)}</em></span>
      <span class="pista"><span class="relleno" style="--w:${((e.cent / max) * 100).toFixed(1)}%"></span></span>
    </button>`;
  }).join('')}</div>`;
}

/* ---------- filtros + lista ---------- */
function htmlFiltroCats() {
  const usados = new Set(state.gastos.filter((g) => v.todosMeses || mesDe(g.fecha) === v.mes).map((g) => g.categoriaId));
  const cats = state.categorias.filter((c) => usados.has(c.id) || c.id === v.categoriaId)
    .sort((a, b) => (a.archivada - b.archivada) || a.orden - b.orden);
  return `<button class="pildora todas" data-fcat="" aria-pressed="${!v.categoriaId}">Todas</button>`
    + cats.map((c) => `<button class="pildora" data-fcat="${esc(c.id)}" style="--c:${colorSeguro(c.color)}" aria-pressed="${c.id === v.categoriaId}"><i class="dot"></i>${esc(c.nombre)}</button>`).join('');
}

function htmlFiltroEstado() {
  const ops = [['todos', 'Todos'], ['pendiente', 'Debe'], ['pagado', 'Pagado'], ['ninguno', 'Sin estado']];
  return ops.map(([k, t]) => `<button class="pildora todas" data-fest="${k}" aria-pressed="${v.estado === k}">${t}</button>`).join('');
}

function htmlLista() {
  const cats = mapaCategorias();
  const lista = filtrarGastos(state.gastos, {
    mes: v.todosMeses ? undefined : v.mes,
    categoriaId: v.categoriaId,
    estado: v.estado,
    texto: v.texto,
    nombreCategoria: nombreCat,
  });
  const total = lista.reduce((s, g) => s + g.montoCent, 0);
  const hoy = hoyISO();
  let cab = `<div class="ayuda" style="display:flex;justify-content:space-between;margin:0 2px 4px">
    <span>${lista.length} movimiento${lista.length === 1 ? '' : 's'}</span><span class="num">${formatARS(total)}</span></div>`;
  if (v.todosMeses) {
    cab = `<div class="aviso" style="margin-bottom:8px">${I.reloj}<span>Pendientes de <b>todos los meses</b></span>
      <button class="btn fantasma" data-a="quitar-todos-meses">Solo ${mesCorto(v.mes)}</button></div>` + cab;
  }
  if (!lista.length) {
    const filtrado = v.categoriaId || v.estado !== 'todos' || v.texto;
    return cab + `<div class="vacio-box">${I.vacio}<div>${filtrado ? 'Nada coincide con el filtro' : 'Todavía no hay gastos este mes.<br>Cargá el primero desde <b>CARGAR</b>.'}</div></div>`;
  }
  const grupos = agruparPorDia(lista.slice(0, v.limite));
  const html = grupos.map((gr) => `
    <div class="grupo-dia">
      <h5><span>${etiquetaDia(gr.fecha, hoy)}</span><span class="num">${formatARS(gr.total)}</span></h5>
      ${gr.items.map((g) => {
    const c = cats.get(g.categoriaId);
    const badge = g.estado
      ? `<button class="badge ${g.estado}" data-estado="${esc(g.id)}" aria-label="${g.estado === 'pendiente' ? 'Marcar como pagado' : 'Marcar como pendiente'}">${g.estado === 'pendiente' ? 'DEBE' : 'PAGADO'}</button>`
      : '';
    const atraso = g.estado === 'pendiente' && diferenciaDias(g.fecha, hoy) > 30 ? `<span title="Hace más de 30 días">${I.reloj.replace('<svg', '<svg class="icono-mini"')}</span>` : '';
    return `<div class="mov" role="button" tabindex="0" data-id="${esc(g.id)}" style="--c:${colorSeguro(c?.color)}">
          <i class="barrita"></i>
          <div class="cuerpo"><div class="cat">${esc(c?.nombre || 'Sin categoría')}${atraso}</div><div class="nota">${g.nota ? esc(g.nota) : '<span style="opacity:.5">—</span>'}</div></div>
          <div class="der"><div class="monto">${formatARS(g.montoCent)}</div>${g.usdCent != null ? `<div class="usd">${formatUSD(g.usdCent)}</div>` : ''}${badge}</div>
        </div>`;
  }).join('')}
    </div>`).join('');
  const mas = lista.length > v.limite
    ? `<button class="btn fantasma mas-items" data-a="mas">Ver ${Math.min(PASO_LISTA, lista.length - v.limite)} más (${lista.length - v.limite} restantes)</button>` : '';
  return cab + html + mas;
}

function avisoRespaldo() {
  const u = state.ajustes.ultimoRespaldoExterno;
  const n = state.gastos.length;
  if (n < 15) return '';
  const dias = u ? diferenciaDias(u, hoyISO()) : null;
  if (dias != null && dias < 30) return '';
  return `<div class="aviso">${I.escudo}<span>${dias == null ? 'Nunca descargaste un respaldo' : `Último respaldo hace ${dias} días`}. Guardalo fuera del teléfono.</span>
    <button class="btn" data-a="respaldo">Respaldar</button></div>`;
}

/* ---------- pintado ---------- */
function pintarArriba() {
  const hoy = hoyISO();
  const cats = mapaCategorias();
  const r = resumenMes({ gastos: state.gastos, mes: v.mes, hoy, tasaCent: tasaVigente() });
  const mesHoy = mesDe(hoy);
  const maxMes = state.gastos.reduce((m, g) => (mesDe(g.fecha) > m ? mesDe(g.fecha) : m), mesHoy);
  $('#mes-titulo').innerHTML = `${mesLargo(v.mes)}<small>${v.mes === mesHoy ? `día ${r.diaCorte} de ${r.diasMes}` : v.mes < mesHoy ? 'mes cerrado' : 'mes futuro'}</small>`;
  $('[data-a="mes-sig"]', raiz).disabled = v.mes >= maxMes;
  $('#mes-aviso').innerHTML = avisoRespaldo();
  $('#kpis').innerHTML = htmlKPIs(r);
  $('#grafico').innerHTML = htmlGrafico(r, cats);
  marcarSeg($('#seg-graf'), state.ajustes.graficoTipo);
  return r;
}

function pintarFiltros() {
  $('#filtro-cats').innerHTML = htmlFiltroCats();
  $('#filtro-estado').innerHTML = htmlFiltroEstado();
}

function pintarLista() { $('#lista').innerHTML = htmlLista(); }

export function pintarMes() {
  if (!raiz) return;
  if (!visible()) { v.sucio = true; return; }
  v.sucio = false;
  pintarArriba();
  pintarFiltros();
  pintarLista();
}

export function alMostrarMes() { if (v.sucio) pintarMes(); else pintarArriba(); }

export function irAMes(mes) {
  v.mes = mes;
  v.seguirActual = mes === mesDe(hoyISO());
  v.limite = PASO_LISTA;
  v.todosMeses = false;
  pintarMes();
}

/* ---------- exportaciones ---------- */
async function exportarCSVMes() {
  const delMes = state.gastos.filter((g) => mesDe(g.fecha) === v.mes);
  if (!delMes.length) { toast(`No hay gastos en ${mesLargo(v.mes)}`, { tipo: 'err' }); return; }
  const csv = exportarCSV(delMes, mapaCategorias());
  await entregarArchivo(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `GastoRapido_${v.mes}.csv`, {
    titulo: 'CSV para Excel', texto: `Gastos de ${mesLargo(v.mes)}`,
  });
}

async function exportarPNG() {
  const r = resumenMes({ gastos: state.gastos, mes: v.mes, hoy: hoyISO(), tasaCent: tasaVigente() });
  try {
    const blob = await generarPNG(r, mapaCategorias());
    await entregarArchivo(blob, `GastoRapido_resumen_${v.mes}.png`, { titulo: 'Resumen en imagen', texto: `Resumen de ${mesLargo(v.mes)}` });
  } catch (e) {
    toast('No se pudo generar la imagen: ' + esc(e.message), { tipo: 'err' });
  }
}

export async function descargarRespaldo() {
  const json = JSON.stringify(instantanea());
  const ok = await entregarArchivo(new Blob([json], { type: 'application/json' }), `GastoRapido_respaldo_${hoyISO()}.json`, {
    titulo: 'Respaldo completo',
  });
  if (ok) await guardarAjustes({ ultimoRespaldoExterno: hoyISO() });
}

/* ---------- inicialización ---------- */
export function iniciarMes() {
  raiz = $('#v-mes');
  raiz.innerHTML = `
    <div class="mes-nav">
      <button class="icon-btn" data-a="mes-ant" aria-label="Mes anterior">${I.izq}</button>
      <h2 id="mes-titulo"></h2>
      <button class="icon-btn" data-a="mes-sig" aria-label="Mes siguiente">${I.der}</button>
    </div>
    <div id="mes-aviso"></div>
    <div class="kpis" id="kpis"></div>
    <div class="card">
      <div class="card-head"><h3>Por categoría</h3>
        <div class="seg mini" id="seg-graf"><button data-v="barras">Barras</button><button data-v="dona">Dona</button></div></div>
      <div id="grafico"></div>
    </div>
    <div class="acciones">
      <button class="btn" data-a="csv">${I.archivo}CSV del mes</button>
      <button class="btn" data-a="png">${I.imagen}Resumen PNG</button>
    </div>
    <div class="card" id="card-movs">
      <div class="filtros">
        <div class="buscar">${I.buscar}<input class="campo" type="search" id="buscar" placeholder="Buscar por nota o categoría…" autocomplete="off" enterkeyhint="search"></div>
        <div class="scroll-x" id="filtro-cats"></div>
        <div class="scroll-x" id="filtro-estado"></div>
      </div>
      <div id="lista"></div>
    </div>`;

  raiz.addEventListener('click', async (e) => {
    const t = e.target;
    const a = t.closest('[data-a]')?.dataset.a;
    if (a === 'mes-ant') { irAMes(sumarMeses(v.mes, -1)); vibrar(6); return; }
    if (a === 'mes-sig') { irAMes(sumarMeses(v.mes, 1)); vibrar(6); return; }
    if (a === 'csv') { exportarCSVMes(); return; }
    if (a === 'png') { exportarPNG(); return; }
    if (a === 'respaldo') { descargarRespaldo(); return; }
    if (a === 'mas') { v.limite += PASO_LISTA; pintarLista(); return; }
    if (a === 'quitar-todos-meses') { v.todosMeses = false; v.estado = 'todos'; pintarFiltros(); pintarLista(); return; }
    if (a === 'ver-pendientes') {
      v.todosMeses = true; v.estado = 'pendiente'; v.categoriaId = null; v.limite = PASO_LISTA;
      pintarArriba(); pintarFiltros(); pintarLista();
      $('#card-movs').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const segG = t.closest('#seg-graf button');
    if (segG) { await guardarAjustes({ graficoTipo: segG.dataset.v }); pintarArriba(); return; }

    const catG = t.closest('#grafico [data-cat]');
    if (catG) {
      v.categoriaId = v.categoriaId === catG.dataset.cat ? null : catG.dataset.cat;
      v.limite = PASO_LISTA;
      vibrar(6);
      pintarArriba(); pintarFiltros(); pintarLista();
      return;
    }
    const fc = t.closest('[data-fcat]');
    if (fc) { v.categoriaId = fc.dataset.fcat || null; v.limite = PASO_LISTA; pintarArriba(); pintarFiltros(); pintarLista(); return; }
    const fe = t.closest('[data-fest]');
    if (fe) { v.estado = fe.dataset.fest; v.limite = PASO_LISTA; pintarFiltros(); pintarLista(); return; }

    const est = t.closest('[data-estado]');
    if (est) {
      e.stopPropagation();
      const g = await alternarEstado(est.dataset.estado);
      vibrar([10, 30, 10]);
      if (g) toast(g.estado === 'pagado' ? `Marcado como <b>pagado</b> hoy · ${formatARS(g.montoCent)}` : `Marcado como <b>pendiente</b> · ${formatARS(g.montoCent)}`, {
        tipo: 'ok', accion: { txt: 'Deshacer', fn: () => alternarEstado(g.id) },
      });
      return;
    }
    const mov = t.closest('.mov');
    if (mov) abrirEditorGasto(mov.dataset.id);
  });
  raiz.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('.mov, .kpi.pend')) e.target.click();
  });
  let tBuscar;
  $('#buscar', raiz).addEventListener('input', (e) => {
    clearTimeout(tBuscar);
    tBuscar = setTimeout(() => { v.texto = e.target.value; v.limite = PASO_LISTA; pintarLista(); }, 120);
  });
}

export function actualizarMes() { pintarMes(); }

/** Si cambió el mes calendario con la app abierta y se estaba viendo «el mes actual», saltamos al nuevo. */
export function verificarCambioDeDia() {
  const mesHoy = mesDe(hoyISO());
  if (v.seguirActual && v.mes !== mesHoy) irAMes(mesHoy);
  else pintarMes();
}
