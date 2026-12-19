/** Vista AJUSTES: cotización, registro rápido, categorías, datos y respaldo. */
import {
  state, VERSION, guardarAjustes, mapaCategorias, clavesExistentes, importarGastos, restaurar, listarRespaldos,
  respaldoAutomatico, borrarTodo, pedirPersistencia,
} from '../store.js';
import { exportarCSV, parseCSV, interpretarFilas, decodificarBytes } from '../csv.js';
import { hoyISO, fechaCorta, fechaLarga } from '../fechas.js';
import { formatARS } from '../monto.js';
import { $, esc, toast, abrirHoja, confirmar, entregarArchivo, elegirArchivo, marcarSeg, haceCuanto, vibrar } from './base.js';
import { I } from './iconos.js';
import { htmlListaCategorias, enlazarAccionesCategorias } from './categorias.js';
import { abrirHojaUSD, textoTasa } from './usd.js';
import { descargarRespaldo } from './mes.js';

let raiz;
const instalacion = { evento: null, instalada: false };
let infoAlmacen = { persistente: null, usado: null };

export function registrarInstalacion(evento) { instalacion.evento = evento; pintarAjustes(); }
export function marcarInstalada() { instalacion.instalada = true; instalacion.evento = null; pintarAjustes(); }
export const enModoApp = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches
  || document.referrer.startsWith('android-app://');

async function medirAlmacen() {
  try {
    infoAlmacen.persistente = navigator.storage?.persisted ? await navigator.storage.persisted() : null;
    const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
    infoAlmacen.usado = est?.usage ?? null;
  } catch { /* sin datos */ }
}

const kb = (b) => (b == null ? '—' : b < 1024 * 1024 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);

function itemBtn(accion, ico, titulo, sub, extra = '') {
  return `<button class="item" data-a="${accion}" ${extra}>${ico}<span class="t"><b>${titulo}</b><small>${sub}</small></span>${I.der.replace('<svg', '<svg class="chev"')}</button>`;
}

export function pintarAjustes() {
  if (!raiz) return;
  // No repintar mientras se está escribiendo en un campo de esta vista
  if (raiz.contains(document.activeElement) && document.activeElement.matches('input, textarea')) return;
  const a = state.ajustes;
  const n = state.gastos.length;
  const pend = state.gastos.filter((g) => g.cotizarPendiente).length;
  const ultimoExt = a.ultimoRespaldoExterno;

  raiz.innerHTML = `
    <div class="seccion"><h3>Cotización del dólar</h3>
      <div class="card lista">
        ${itemBtn('usd', I.dolar, 'Equivalente en USD', esc(textoTasa()) + (pend ? ` · <span style="color:var(--warn)">${pend} sin cotizar</span>` : ''))}
      </div>
    </div>

    <div class="seccion"><h3>Registro rápido</h3>
      <div class="card lista">
        <div class="item" style="flex-direction:column;align-items:stretch;gap:8px">
          <span class="t"><b>Estado de pago por defecto</b><small>Con qué estado arranca cada gasto nuevo</small></span>
          <div class="seg" id="aj-estado" style="display:flex">
            <button data-v="">Sin estado</button><button data-v="pagado">Pagado</button><button data-v="pendiente">Debe</button>
          </div>
        </div>
        <div class="item"><span class="t"><b>Recordar última categoría</b><small>Queda preseleccionada para el próximo gasto</small></span>
          <label class="interruptor"><input type="checkbox" data-aj="recordarCategoria" ${a.recordarCategoria ? 'checked' : ''}><i></i></label></div>
        <div class="item"><span class="t"><b>Vibración</b><small>Respuesta táctil del teclado</small></span>
          <label class="interruptor"><input type="checkbox" data-aj="vibrar" ${a.vibrar ? 'checked' : ''}><i></i></label></div>
      </div>
    </div>

    <div class="seccion"><h3>Categorías</h3>
      <div class="card lista" id="aj-cats">${htmlListaCategorias()}</div>
      <button class="btn bloque" data-cat-a="nueva" id="aj-nueva">${I.mas}Nueva categoría</button>
    </div>

    <div class="seccion"><h3>Datos y respaldo</h3>
      <div class="card lista">
        ${itemBtn('csv-todo', I.archivo, 'Exportar todo a CSV (Excel)', `${n} gasto${n === 1 ? '' : 's'} · UTF-8 con BOM, separador «;»`)}
        ${itemBtn('importar', I.subir, 'Importar CSV de la PC', 'Desde GastoRápido para Windows o Excel · no duplica')}
        ${itemBtn('respaldo', I.descargar, 'Descargar respaldo completo', `Archivo .json · último: ${ultimoExt ? fechaCorta(ultimoExt) : 'nunca'}`)}
        ${itemBtn('restaurar', I.historial, 'Restaurar desde un respaldo', 'Reemplaza los datos actuales por los del archivo')}
        ${itemBtn('copias', I.escudo, 'Copias automáticas', 'Una por día con cambios · se guardan 30 en el teléfono')}
        ${itemBtn('persistir', I.escudo, 'Protección contra borrado',
    infoAlmacen.persistente === true ? '<span style="color:var(--ok)">Activa ✓</span> · Android no borrará los datos por falta de espacio'
      : infoAlmacen.persistente === false ? '<span style="color:var(--warn)">No confirmada</span> · tocá para pedirla (instalar la app ayuda)'
        : 'No disponible en este navegador')}
      </div>
      <p class="ayuda">Los datos se guardan <b>solo en este dispositivo</b> (${kb(infoAlmacen.usado)} usados). Si borrás los datos de Chrome o desinstalás, se pierden: descargá un respaldo de vez en cuando.</p>
    </div>

    <div class="seccion"><h3>Aplicación</h3>
      <div class="card lista">
        ${instalacion.evento ? itemBtn('instalar', I.instalar, 'Instalar GastoRápido', 'Ícono propio, pantalla completa y accesos directos') : ''}
        <div class="item">${I.rayo.replace('<svg', '<svg style="width:20px;height:20px;color:var(--cyan);flex:none"')}<span class="t"><b>GastoRápido ${VERSION}</b>
          <small>${enModoApp() || instalacion.instalada ? 'Instalada como app' : 'Ejecutando en el navegador'} · funciona sin internet</small></span></div>
        ${itemBtn('actualizar', I.refrescar, 'Buscar actualización', 'Descarga la última versión publicada')}
        ${itemBtn('atajos', I.info, 'Atajos', 'Mantené apretado el ícono de la app: «Nuevo gasto», «Gasto que debo», «Resumen del mes»')}
      </div>
      <button class="btn peligro bloque" data-a="borrar" style="margin-top:12px">${I.papelera}Borrar todos los datos</button>
    </div>
    <p class="ayuda" style="text-align:center;margin:18px 0 6px">GastoRápido · Android · datos 100% locales</p>`;

  marcarSeg($('#aj-estado', raiz), a.estadoDefecto || '');
  raiz.querySelectorAll('.item > svg:first-child').forEach((s) => { s.style.cssText = 'width:20px;height:20px;color:var(--cyan);flex:none'; });
}

/* ---------- importación CSV ---------- */
async function importarCSV() {
  const f = await elegirArchivo('.csv,text/csv,text/comma-separated-values,text/plain,application/vnd.ms-excel');
  if (!f) return;
  let res;
  try {
    const texto = decodificarBytes(await f.arrayBuffer());
    res = interpretarFilas(parseCSV(texto).filas, { existentes: clavesExistentes() });
  } catch (e) {
    toast('No se pudo leer el archivo: ' + esc(e.message), { tipo: 'err' });
    return;
  }
  const { validos, duplicados, errores, total } = res;
  const nombresExist = new Set([...mapaCategorias().values()].map((c) => c.nombre.toLowerCase()));
  const nuevasCats = [...new Set(validos.map((x) => x.categoriaNombre).filter((nm) => !nombresExist.has(nm.toLowerCase())))];
  const suma = validos.reduce((s, x) => s + x.montoCent, 0);
  const fechas = validos.map((x) => x.fecha).sort();

  abrirHoja({
    titulo: 'Importar CSV',
    html: `
      <p style="margin:0 0 8px"><b>${esc(f.name)}</b> · ${total} fila${total === 1 ? '' : 's'}</p>
      <div class="card lista" style="margin:0">
        <div class="item"><span class="t"><b style="color:var(--ok)">${validos.length} gasto${validos.length === 1 ? '' : 's'} nuevo${validos.length === 1 ? '' : 's'}</b>
          <small>${validos.length ? `${formatARS(suma)} · ${fechaCorta(fechas[0])} al ${fechaCorta(fechas[fechas.length - 1])}` : 'Nada para agregar'}</small></span></div>
        ${duplicados ? `<div class="item"><span class="t"><b>${duplicados} ya estaba${duplicados === 1 ? '' : 'n'} cargado${duplicados === 1 ? '' : 's'}</b><small>Se omiten para no duplicar</small></span></div>` : ''}
        ${nuevasCats.length ? `<div class="item"><span class="t"><b>Categorías nuevas</b><small>${nuevasCats.map(esc).join(', ')}</small></span></div>` : ''}
        ${errores.length ? `<div class="item"><span class="t"><b style="color:var(--bad)">${errores.length} problema${errores.length === 1 ? '' : 's'}</b>
          <small>${errores.slice(0, 6).map((e) => `Línea ${e.linea}: ${esc(e.motivo)}`).join('<br>')}${errores.length > 6 ? '<br>…' : ''}</small></span></div>` : ''}
      </div>
      <div class="pie"><button class="btn fantasma" data-r="no">Cancelar</button>
        <button class="btn primario" data-r="si" ${validos.length ? '' : 'disabled'}>${I.subir}Importar ${validos.length}</button></div>`,
    alMontar(el, cerrar) {
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-r]');
        if (!b) return;
        if (b.dataset.r === 'no') { cerrar(); return; }
        b.disabled = true;
        try {
          const r = await importarGastos(validos);
          cerrar();
          vibrar([12, 40, 12]);
          toast(`Importados <b>${r.gastos}</b> gastos${r.categorias.length ? ` · ${r.categorias.length} categoría(s) nueva(s)` : ''}`, { tipo: 'ok', ms: 6000 });
        } catch (err) { b.disabled = false; toast('Error al importar: ' + esc(err.message), { tipo: 'err' }); }
      });
    },
  });
}

/* ---------- restaurar ---------- */
async function confirmarYRestaurar(data, origen) {
  const n = Array.isArray(data?.gastos) ? data.gastos.length : 0;
  const ok = await confirmar({
    titulo: 'Restaurar respaldo',
    mensaje: `Se van a reemplazar los <b>${state.gastos.length}</b> gastos actuales por los <b>${n}</b> de ${esc(origen)}.<br><br>
      <span class="dim">Antes se guarda una copia automática de lo que hay ahora.</span>`,
    ok: 'Restaurar', peligro: true,
  });
  if (!ok) return;
  try {
    const r = await restaurar(data);
    toast(`Restaurado: <b>${r.gastos}</b> gastos${r.descartados ? ` (${r.descartados} inválidos descartados)` : ''}`, { tipo: 'ok', ms: 6000 });
  } catch (e) { toast(esc(e.message), { tipo: 'err' }); }
}

async function restaurarArchivo() {
  const f = await elegirArchivo('.json,application/json');
  if (!f) return;
  let data;
  try { data = JSON.parse(await f.text()); } catch { toast('El archivo no es un JSON válido', { tipo: 'err' }); return; }
  if (data?.app !== 'GastoRapido') { toast('El archivo no es un respaldo de GastoRápido', { tipo: 'err' }); return; }
  confirmarYRestaurar(data, `«${f.name}»`);
}

async function verCopias() {
  const lista = await listarRespaldos();
  abrirHoja({
    titulo: 'Copias automáticas',
    html: lista.length ? `<div class="card lista" style="margin:0">${lista.map((b) => {
      const [fecha, nota] = b.fecha.split('~');
      const etiqueta = nota ? (nota === 'antes-de-restaurar' ? ' · antes de restaurar' : ' · antes de borrar todo') : '';
      return `<button class="item" data-f="${esc(b.fecha)}">${I.historial}<span class="t"><b>${fechaLarga(fecha)}</b><small>${b.n} gastos${etiqueta} · ${haceCuanto(b.ts)}</small></span>${I.der.replace('<svg', '<svg class="chev"')}</button>`;
    }).join('')}</div>
      <p class="ayuda">Tocá una copia para volver a ese estado. Estas copias viven en el teléfono: para protegerte de perderlo, usá «Descargar respaldo completo».</p>`
      : '<div class="vacio-box">Todavía no hay copias. Se crean solas una vez por día cuando hay cambios.</div>',
    alMontar(el, cerrar) {
      el.querySelectorAll('.item > svg:first-child').forEach((s) => { s.style.cssText = 'width:20px;height:20px;color:var(--cyan);flex:none'; });
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-f]');
        if (!b) return;
        const data = await respaldoAutomatico(b.dataset.f);
        cerrar();
        if (data) setTimeout(() => confirmarYRestaurar(data, `la copia del ${fechaCorta(b.dataset.f.slice(0, 10))}`), 220);
      });
    },
  });
}

/* ---------- borrar todo ---------- */
function borrarTodoUI() {
  abrirHoja({
    titulo: 'Borrar todos los datos',
    html: `<p style="margin:0 0 10px">Se eliminan los <b>${state.gastos.length}</b> gastos y las categorías vuelven a las iniciales. Se guarda una copia automática por las dudas.</p>
      <label class="etq" for="bt-conf">Escribí BORRAR para confirmar</label>
      <input class="campo" id="bt-conf" autocomplete="off" autocapitalize="characters">
      <div class="pie"><button class="btn fantasma" data-r="no">Cancelar</button><button class="btn peligro lleno" data-r="si" disabled>Borrar todo</button></div>`,
    alMontar(el, cerrar) {
      const btn = el.querySelector('[data-r="si"]');
      $('#bt-conf', el).addEventListener('input', (e) => { btn.disabled = e.target.value.trim().toUpperCase() !== 'BORRAR'; });
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-r]');
        if (!b || b.disabled) return;
        if (b.dataset.r === 'si') { await borrarTodo(); toast('Datos borrados', { tipo: 'ok' }); }
        cerrar();
      });
    },
  });
}

/* ---------- inicialización ---------- */
export function iniciarAjustes() {
  raiz = $('#v-ajustes');
  enlazarAccionesCategorias(raiz);

  raiz.addEventListener('click', async (e) => {
    const segE = e.target.closest('#aj-estado button');
    if (segE) { await guardarAjustes({ estadoDefecto: segE.dataset.v || null }); vibrar(6); return; }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    switch (a) {
      case 'usd': abrirHojaUSD(); break;
      case 'csv-todo': {
        if (!state.gastos.length) { toast('Todavía no hay gastos', { tipo: 'err' }); break; }
        const csv = exportarCSV(state.gastos, mapaCategorias());
        entregarArchivo(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `GastoRapido_todo_${hoyISO()}.csv`, { titulo: 'CSV para Excel' });
        break;
      }
      case 'importar': importarCSV(); break;
      case 'respaldo': descargarRespaldo(); break;
      case 'restaurar': restaurarArchivo(); break;
      case 'copias': verCopias(); break;
      case 'persistir': {
        const r = await pedirPersistencia();
        await medirAlmacen();
        pintarAjustes();
        toast(r ? 'Protección activa: Android no va a borrar tus datos por espacio' : 'El navegador no la concedió todavía. Instalar la app suele habilitarla.', { tipo: r ? 'ok' : 'info', ms: 5000 });
        break;
      }
      case 'instalar':
        if (instalacion.evento) {
          instalacion.evento.prompt();
          const { outcome } = await instalacion.evento.userChoice;
          if (outcome === 'accepted') marcarInstalada();
        }
        break;
      case 'actualizar': {
        const reg = await navigator.serviceWorker?.getRegistration();
        if (!reg) { toast('Las actualizaciones automáticas no están disponibles acá', { tipo: 'err' }); break; }
        try { await reg.update(); } catch { toast('Sin conexión para buscar actualizaciones', { tipo: 'err' }); break; }
        if (!reg.installing && !reg.waiting) toast(`Ya tenés la última versión (${VERSION})`, { tipo: 'ok' });
        break;
      }
      case 'atajos':
        toast('En Android: mantené apretado el ícono de GastoRápido para ver los atajos. En PC: Enter guarda, Esc borra, Alt+1…9 elige categoría.', { ms: 8000 });
        break;
      case 'borrar': borrarTodoUI(); break;
      default: break;
    }
  });

  raiz.addEventListener('change', async (e) => {
    const k = e.target.dataset.aj;
    if (k) await guardarAjustes({ [k]: e.target.checked });
  });

  medirAlmacen().then(pintarAjustes);
  pintarAjustes();
}

export function actualizarAjustes() { pintarAjustes(); }
export function alMostrarAjustes() { medirAlmacen().then(pintarAjustes); }
