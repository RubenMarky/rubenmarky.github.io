/** Vista CARGAR: registro en menos de 5 segundos con teclado numérico propio. */
import {
  state, categoriasActivas, categoriaPorId, agregarGasto, eliminarGasto, restaurarGasto, tasaVigente,
} from '../store.js';
import { parseMonto, formatARS, formatUSD, formatNumero, convertirUSD } from '../monto.js';
import { hoyISO, fechaLarga } from '../fechas.js';
import { $, $$, esc, colorSeguro, toast, vibrar, marcarSeg, abrirHoja } from './base.js';
import { I } from './iconos.js';
import { abrirGestorCategorias, abrirEditorCategoria } from './categorias.js';
import { abrirHojaUSD } from './usd.js';

const MAX_BUFFER = 40;
const OPS = '+-*/';
const SIMBOLO = { '*': '×', '/': '÷', '-': '−', '+': '+', '(': '(', ')': ')' };

const v = {
  buffer: '',
  categoria: null,
  estado: null,
  fecha: null,          // null = hoy
  guardando: false,
};

/* ---------- buffer del monto ---------- */
const ultimoSegmento = () => v.buffer.split(/[+\-*/()]/).pop();

function pulsar(k) {
  const b = v.buffer;
  if (k === 'OK') return guardar();
  if (k === 'C') v.buffer = '';
  else if (k === 'BS') v.buffer = b.slice(0, -1);
  else if (OPS.includes(k)) {
    if (!b) { if (k !== '-') return; v.buffer = '-'; }
    else if (/[+\-*/]$/.test(b)) v.buffer = b.slice(0, -1) + k;
    else if (/[.,(]$/.test(b)) { if (b.endsWith('(') && k !== '-') return; v.buffer = (b.endsWith('(') ? b : b.slice(0, -1)) + k; }
    else v.buffer = b + k;
  } else if (k === ',' || k === '.') {
    const seg = ultimoSegmento();
    if (seg.includes(',')) return;          // un solo separador decimal por número
    v.buffer = b + (seg === '' ? '0' : '') + k;
  } else if (k === '000') {
    const seg = ultimoSegmento();
    if (!seg || seg === '0' || seg.includes(',')) return;
    v.buffer = b + '000';
  } else if (k === '(' || k === ')') {
    if (k === ')' && (b.split('(').length <= b.split(')').length || /[+\-*/(]$/.test(b))) return;
    if (k === '(' && /[\d,.)]$/.test(b)) return;
    v.buffer = b + k;
  } else if (/^\d$/.test(k)) {
    const seg = ultimoSegmento();
    if (seg.includes(',') && seg.split(',')[1].length >= 2) return;
    if (b.endsWith(')')) return;
    v.buffer = seg === '0' ? b.slice(0, -1) + k : b + k;
  } else return;

  if (v.buffer.length > MAX_BUFFER) { v.buffer = b; vibrar([20, 30, 20]); return; }
  pintarMonto();
}

function bufferVisible(buf) {
  if (!buf) return { html: '0', largo: 1 };
  let largo = 0;
  const html = buf.split(/([+\-*/()])/).map((p) => {
    if (!p) return '';
    if (SIMBOLO[p]) { largo += 1; return `<span class="op">${SIMBOLO[p]}</span>`; }
    if (p.includes('.')) { largo += p.length; return esc(p); }
    const [e, d] = p.split(',');
    const eF = (e || (d !== undefined ? '0' : '')).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const txt = eF + (d !== undefined ? ',' + d : '');
    largo += txt.length;
    return txt;
  }).join('');
  return { html, largo };
}

function pintarMonto() {
  const txt = $('#monto-txt');
  const { html, largo } = bufferVisible(v.buffer);
  txt.innerHTML = html;
  txt.classList.toggle('vacio', !v.buffer);
  const fs = largo <= 9 ? 44 : largo <= 12 ? 36 : largo <= 15 ? 30 : largo <= 20 ? 24 : 19;
  txt.style.setProperty('--monto-fs', fs + 'px');

  const prev = $('#monto-prev');
  const usd = $('#monto-usd');
  prev.className = 'prev';
  prev.textContent = '';
  usd.textContent = '';
  $('#monto-modo').textContent = '';
  if (!v.buffer) return;

  let r = null;
  try { r = parseMonto(v.buffer); } catch (e) {
    if (!/[+\-*/(,.]$/.test(v.buffer)) { prev.className = 'prev err'; prev.textContent = e.message; }
    return;
  }
  if (r.esExpresion) {
    prev.textContent = '= ' + formatARS(r.cent);
    $('#monto-modo').textContent = 'CALCULADORA';
  }
  const tasa = tasaVigente();
  if (tasa) usd.textContent = '≈ ' + formatUSD(convertirUSD(r.cent, tasa));
}

/* ---------- categorías ---------- */
export function pintarChips() {
  const activas = categoriasActivas();
  if (v.categoria && !activas.some((c) => c.id === v.categoria)) v.categoria = null;
  if (!v.categoria && state.ajustes.recordarCategoria) {
    const u = state.ajustes.ultimaCategoria;
    if (activas.some((c) => c.id === u)) v.categoria = u;
  }
  $('#chips').innerHTML = activas.map((c, i) => `
    <button type="button" class="chip${c.id === v.categoria ? ' sel' : ''}" role="radio"
      aria-checked="${c.id === v.categoria}" data-id="${esc(c.id)}" style="--c:${colorSeguro(c.color)}">
      <i class="dot"></i><span class="nom">${esc(c.nombre)}</span>${i < 9 ? `<kbd>${i + 1}</kbd>` : ''}
    </button>`).join('')
    + `<button type="button" class="chip mas" data-accion="categorias" aria-label="Crear o editar categorías">+</button>`;
}

function elegirCategoria(id) {
  v.categoria = id;
  vibrar(8);
  $$('#chips .chip[data-id]').forEach((b) => {
    const sel = b.dataset.id === id;
    b.classList.toggle('sel', sel);
    b.setAttribute('aria-checked', String(sel));
  });
}

/* ---------- fecha ---------- */
const fechaActual = () => v.fecha || hoyISO();

export function pintarFecha() {
  if (v.fecha === hoyISO()) v.fecha = null;
  $('#fecha-txt').textContent = fechaLarga(fechaActual());
  const tag = $('#fecha-tag');
  if (v.fecha) {
    tag.className = 'tag otra';
    tag.textContent = 'OTRO DÍA ✕';
    tag.setAttribute('role', 'button');
    tag.setAttribute('aria-label', 'Volver a hoy');
  } else {
    tag.className = 'tag hoy';
    tag.textContent = 'HOY';
    tag.removeAttribute('role');
  }
}

/** Vuelve la fecha a hoy (al regresar a la app después de un rato). */
export function reiniciarFecha() {
  v.fecha = null;
  pintarFecha();
}

function abrirSelectorFecha() {
  const inp = $('#fecha-input');
  inp.value = fechaActual();
  inp.max = '2099-12-31';
  try {
    if (inp.showPicker) { inp.showPicker(); return; }
  } catch { /* cae al plan B */ }
  abrirHoja({
    titulo: 'Fecha del gasto',
    html: `<input class="campo" type="date" id="f-alt" value="${fechaActual()}">
      <div class="pie"><button class="btn fantasma" data-a="hoy">Hoy</button><button class="btn primario" data-a="ok">Listo</button></div>`,
    alMontar(el, cerrar) {
      el.addEventListener('click', (e) => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'hoy') { v.fecha = null; pintarFecha(); cerrar(); }
        if (a === 'ok') { const val = $('#f-alt', el).value; if (val) v.fecha = val; pintarFecha(); cerrar(); }
      });
    },
  });
}

/* ---------- USD ---------- */
export function pintarUSD() {
  const a = state.ajustes;
  const b = $('#btn-usd');
  const t = $('#usd-txt');
  b.classList.remove('off', 'viejo');
  if (a.usdModo === 'off') { t.textContent = 'OFF'; b.classList.add('off'); }
  else if (a.usdModo === 'manual') {
    t.textContent = a.cotizManualCent ? `${formatNumero(a.cotizManualCent, { decimales: false })} man.` : 'definir';
    if (!a.cotizManualCent) b.classList.add('off');
  } else {
    const th = state.tasaHoy;
    if (th) {
      t.textContent = `CCL ${formatNumero(th.cent, { decimales: false })}`;
      if (th.viejo || Date.now() - (th.ts || 0) > 24 * 3600 * 1000) b.classList.add('viejo');
    } else { t.textContent = 'CCL s/dato'; b.classList.add('off'); }
  }
  pintarMonto();
}

/* ---------- estado ---------- */
function reiniciarEstado() {
  v.estado = state.ajustes.estadoDefecto || null;
  marcarSeg($('#seg-estado'), v.estado || '');
}

/* ---------- guardar ---------- */
async function guardar() {
  if (v.guardando) return;
  const card = $('#monto-card');
  let r;
  try {
    r = parseMonto(v.buffer);
  } catch (e) {
    card.classList.remove('error'); void card.offsetWidth; card.classList.add('error');
    vibrar([30, 40, 30]);
    toast(esc(e.message), { tipo: 'err', ms: 2500 });
    return;
  }
  const cat = categoriaPorId(v.categoria);
  if (!cat || cat.archivada) {
    const ch = $('#chips');
    ch.classList.remove('falta'); void ch.offsetWidth; ch.classList.add('falta');
    vibrar([30, 40, 30]);
    toast('Elegí una categoría', { tipo: 'err', ms: 2500 });
    return;
  }
  v.guardando = true;
  $('#btn-guardar').disabled = true;
  try {
    const nota = $('#nota').value;
    const g = await agregarGasto({ montoCent: r.cent, categoriaId: cat.id, nota, fecha: fechaActual(), estado: v.estado });
    card.classList.remove('ok'); void card.offsetWidth; card.classList.add('ok');
    vibrar([12, 40, 12]);
    const extra = g.fecha !== hoyISO() ? ` · ${fechaLarga(g.fecha).split(',')[1].trim()}` : '';
    toast(`<b>${formatARS(g.montoCent)}</b> · ${esc(cat.nombre)}${extra}${g.estado === 'pendiente' ? ' · <b style="color:var(--warn)">DEBE</b>' : ''}`, {
      tipo: 'ok',
      accion: {
        txt: 'Deshacer',
        fn: async () => {
          const borrado = await eliminarGasto(g.id);
          toast('Gasto eliminado', {
            accion: { txt: 'Rehacer', fn: () => borrado && restaurarGasto(borrado) },
          });
        },
      },
    });
    v.buffer = '';
    $('#nota').value = '';
    if (!state.ajustes.recordarCategoria) { v.categoria = null; }
    reiniciarEstado();
    pintarChips();
    pintarMonto();
    if (document.activeElement === $('#nota')) $('#nota').blur();
  } catch (e) {
    toast('No se pudo guardar: ' + esc(e.message), { tipo: 'err' });
  } finally {
    v.guardando = false;
    $('#btn-guardar').disabled = false;
  }
}

/* ---------- teclado físico (PC, tablets con teclado, Chromebook) ---------- */
export function teclaFisica(e) {
  const enTexto = e.target.matches?.('input, textarea, select, [contenteditable]');
  if (e.altKey && /^[1-9]$/.test(e.key)) {
    const c = categoriasActivas()[Number(e.key) - 1];
    if (c) { elegirCategoria(c.id); e.preventDefault(); }
    return;
  }
  if (enTexto) {
    if (e.target.id === 'nota' && e.key === 'Enter') {
      e.preventDefault();
      if (v.buffer) guardar(); else e.target.blur();
    }
    return;
  }
  if (e.ctrlKey || e.metaKey) return;
  const k = e.key;
  let tecla = null;
  if (/^\d$/.test(k) || ',.+-*/()'.includes(k)) tecla = k;
  else if (k === 'x' || k === 'X') tecla = '*';
  else if (k === 'Backspace') tecla = 'BS';
  else if (k === 'Escape' || k === 'Delete') tecla = 'C';
  else if (k === 'Enter') tecla = 'OK';
  if (!tecla) return;
  e.preventDefault();
  const btn = $(`.tecla[data-k="${CSS.escape(tecla === '.' ? ',' : tecla)}"]`);
  if (btn) { btn.classList.add('pulsada'); setTimeout(() => btn.classList.remove('pulsada'), 90); }
  pulsar(tecla);
}

/* ---------- inicialización ---------- */
export function iniciarCargar() {
  $('#fecha-btn .ico-cal').outerHTML = I.calendario;
  $('#tecla-bs').innerHTML = I.retroceso;
  $('#btn-guardar').innerHTML = `${I.check}GUARDAR`;

  // Teclado en pantalla
  const teclado = $('#teclado');
  let largo = null;
  let saltarClick = false;
  teclado.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.tecla');
    if (!b) return;
    vibrar(b.dataset.k === 'OK' ? 0 : 6);
    if (b.dataset.k === 'BS') {
      largo = setTimeout(() => { saltarClick = true; pulsar('C'); vibrar(25); }, 480);
    }
  });
  const cancelarLargo = () => { clearTimeout(largo); largo = null; };
  teclado.addEventListener('pointerup', cancelarLargo);
  teclado.addEventListener('pointerleave', cancelarLargo);
  teclado.addEventListener('pointercancel', cancelarLargo);
  teclado.addEventListener('click', (e) => {
    const b = e.target.closest('.tecla');
    if (!b) return;
    if (saltarClick) { saltarClick = false; return; }
    pulsar(b.dataset.k);
  });
  // Evita el menú contextual / zoom por toque largo sobre el teclado
  teclado.addEventListener('contextmenu', (e) => e.preventDefault());

  // Chips
  const chips = $('#chips');
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    if (b.dataset.accion === 'categorias') { abrirGestorCategorias(); return; }
    elegirCategoria(b.dataset.id);
  });
  chips.addEventListener('contextmenu', (e) => {
    const b = e.target.closest('.chip[data-id]');
    if (!b) return;
    e.preventDefault();
    vibrar(20);
    abrirEditorCategoria(b.dataset.id);
  });

  // Fecha
  $('#fecha-btn').addEventListener('click', (e) => {
    if (e.target.closest('#fecha-tag.otra')) { v.fecha = null; pintarFecha(); vibrar(8); return; }
    abrirSelectorFecha();
  });
  $('#fecha-input').addEventListener('change', (e) => {
    if (e.target.value) { v.fecha = e.target.value; pintarFecha(); }
  });

  // Estado de pago
  $('#seg-estado').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    v.estado = b.dataset.v || null;
    marcarSeg($('#seg-estado'), b.dataset.v);
    vibrar(6);
  });

  // Nota: mientras se escribe, se oculta el teclado numérico para dar lugar al del sistema
  const nota = $('#nota');
  nota.addEventListener('focus', () => document.body.classList.add('escribiendo'));
  nota.addEventListener('blur', () => setTimeout(() => {
    if (document.activeElement !== nota) document.body.classList.remove('escribiendo');
  }, 60));

  $('#btn-usd').addEventListener('click', () => abrirHojaUSD());

  reiniciarEstado();
  pintarFecha();
  pintarChips();
  pintarUSD();
  pintarMonto();
}

/** Ajustes de inicio por URL (accesos directos del ícono). */
export function aplicarAccion({ estado }) {
  if (estado === 'pendiente' || estado === 'pagado') {
    v.estado = estado;
    marcarSeg($('#seg-estado'), estado);
  }
}

export function actualizarCargar(motivo) {
  if (['categorias', 'restaurado', 'inicio', 'ajustes'].includes(motivo)) pintarChips();
  if (['ajustes', 'tasa', 'inicio'].includes(motivo)) pintarUSD();
  if (motivo === 'ajustes' && !v.buffer) reiniciarEstado();
}
