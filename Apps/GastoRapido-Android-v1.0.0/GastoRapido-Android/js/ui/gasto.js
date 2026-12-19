/** Hoja de edición de un gasto existente. */
import {
  state, categoriaPorId, categoriasActivas, actualizarGasto, eliminarGasto, restaurarGasto, agregarGasto,
} from '../store.js';
import { parseMonto, formatARS, formatUSD, formatNumero, convertirUSD } from '../monto.js';
import { hoyISO, fechaCorta, fechaLarga } from '../fechas.js';
import { cclDeFecha } from '../cotizacion.js';
import { $, esc, colorSeguro, toast, abrirHoja, marcarSeg, vibrar } from './base.js';
import { I } from './iconos.js';

export function abrirEditorGasto(id) {
  const g = state.gastos.find((x) => x.id === id);
  if (!g) { toast('Ese gasto ya no existe', { tipo: 'err' }); return; }

  const cats = categoriasActivas();
  const actual = categoriaPorId(g.categoriaId);
  if (actual?.archivada) cats.push(actual);
  let categoria = g.categoriaId;
  let estado = g.estado || '';
  const creado = new Date(g.creado);
  const creadoTxt = Number.isNaN(creado.getTime()) ? '' :
    `${fechaCorta(g.creado.slice(0, 10))} ${String(creado.getHours()).padStart(2, '0')}:${String(creado.getMinutes()).padStart(2, '0')}`;

  abrirHoja({
    titulo: 'Editar gasto',
    html: `
      <label class="etq" for="eg-monto">Monto ARS</label>
      <input class="campo num" id="eg-monto" inputmode="decimal" autocomplete="off" value="${formatNumero(g.montoCent)}"
        style="font-size:22px;font-weight:700">
      <p class="ayuda" id="eg-prev"></p>

      <span class="etq">Categoría</span>
      <div class="chips" id="eg-cats">${cats.map((c) => `<button type="button" class="chip${c.id === categoria ? ' sel' : ''}" data-id="${esc(c.id)}" style="--c:${colorSeguro(c.color)}"><i class="dot"></i><span class="nom">${esc(c.nombre)}</span></button>`).join('')}</div>

      <div class="fila" style="margin-top:4px">
        <div style="flex:1"><label class="etq" for="eg-fecha">Fecha</label><input class="campo" type="date" id="eg-fecha" value="${g.fecha}"></div>
      </div>
      <p class="ayuda" id="eg-fecha-larga">${fechaLarga(g.fecha)}</p>

      <label class="etq" for="eg-nota">Nota</label>
      <input class="campo" id="eg-nota" maxlength="200" autocomplete="off" value="${esc(g.nota)}" placeholder="Sin nota">

      <span class="etq">Estado de pago</span>
      <div class="seg" id="eg-estado" style="display:flex">
        <button type="button" data-v="">Sin estado</button><button type="button" data-v="pagado">Pagado</button><button type="button" data-v="pendiente">Debe</button>
      </div>
      <div id="eg-pago-box"><label class="etq" for="eg-pago">Fecha de pago</label><input class="campo" type="date" id="eg-pago" value="${g.fechaPago || hoyISO()}"></div>

      <label class="etq" for="eg-cot">Cotización USD (pesos por dólar)</label>
      <div class="fila">
        <input class="campo num" id="eg-cot" inputmode="decimal" autocomplete="off" placeholder="Sin cotización"
          value="${g.cotizCent ? formatNumero(g.cotizCent) : ''}">
        <button class="btn fantasma" id="eg-ccl" type="button" style="flex:none">${I.refrescar}CCL</button>
      </div>
      <p class="ayuda" id="eg-usd"></p>
      <p class="ayuda" style="margin-top:12px">${creadoTxt ? `Cargado el ${creadoTxt}` : ''}${g.origen === 'import' ? ' · importado' : ''}${g.cotizarPendiente ? ' · <b style="color:var(--warn)">cotización pendiente</b>' : ''}</p>

      <div class="pie">
        <button class="btn peligro solo-ico" id="eg-borrar" aria-label="Eliminar gasto">${I.papelera}</button>
        <button class="btn fantasma" id="eg-repetir">${I.copiar}Repetir hoy</button>
        <button class="btn primario" id="eg-ok">${I.check}Guardar</button>
      </div>`,
    alMontar(el, cerrar) {
      const mEl = $('#eg-monto', el);
      const cEl = $('#eg-cot', el);
      const leerMonto = () => { try { return parseMonto(mEl.value).cent; } catch { return null; } };
      const leerCot = () => { if (!cEl.value.trim()) return 0; try { return parseMonto(cEl.value).cent; } catch { return null; } };

      const refrescar = () => {
        const p = $('#eg-prev', el);
        try {
          const r = parseMonto(mEl.value);
          p.className = 'ayuda';
          p.textContent = r.esExpresion ? `= ${formatARS(r.cent)}` : '';
        } catch (e) { p.className = 'ayuda err'; p.textContent = e.message; }
        const m = leerMonto();
        const c = leerCot();
        $('#eg-usd', el).textContent = c === null ? 'Cotización inválida' : (m && c ? `Equivale a ${formatUSD(convertirUSD(m, c))}` : '');
        marcarSeg($('#eg-estado', el), estado);
        $('#eg-pago-box', el).hidden = estado !== 'pagado';
        $('#eg-fecha-larga', el).textContent = $('#eg-fecha', el).value ? fechaLarga($('#eg-fecha', el).value) : '';
      };
      refrescar();
      mEl.addEventListener('input', refrescar);
      cEl.addEventListener('input', refrescar);
      $('#eg-fecha', el).addEventListener('change', refrescar);

      $('#eg-cats', el).addEventListener('click', (e) => {
        const b = e.target.closest('.chip');
        if (!b) return;
        categoria = b.dataset.id;
        el.querySelectorAll('#eg-cats .chip').forEach((x) => x.classList.toggle('sel', x.dataset.id === categoria));
        vibrar(6);
      });
      $('#eg-estado', el).addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        estado = b.dataset.v;
        if (estado === 'pagado' && !g.fechaPago) $('#eg-pago', el).value = hoyISO();
        refrescar();
      });

      $('#eg-ccl', el).addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        const t = await cclDeFecha($('#eg-fecha', el).value || g.fecha);
        btn.disabled = false;
        if (!t) { toast('No se pudo obtener el CCL de esa fecha', { tipo: 'err' }); return; }
        cEl.value = formatNumero(t.cent);
        cEl.dataset.fuente = 'ccl';
        refrescar();
        toast(`CCL del ${fechaCorta(t.fecha)}: <b>${formatARS(t.cent)}</b>`, { tipo: 'ok' });
      });

      $('#eg-ok', el).addEventListener('click', async () => {
        const monto = leerMonto();
        if (!monto) { toast('Revisá el monto', { tipo: 'err' }); mEl.focus(); return; }
        const cot = leerCot();
        if (cot === null) { toast('Revisá la cotización', { tipo: 'err' }); cEl.focus(); return; }
        const fecha = $('#eg-fecha', el).value;
        if (!fecha) { toast('Elegí una fecha', { tipo: 'err' }); return; }
        const cambios = {
          montoCent: monto,
          categoriaId: categoria,
          fecha,
          nota: $('#eg-nota', el).value.trim(),
          estado: estado || null,
          fechaPago: estado === 'pagado' ? ($('#eg-pago', el).value || hoyISO()) : null,
        };
        if ((cot || null) !== (g.cotizCent || null)) {
          cambios.cotizCent = cot || null;
          cambios.cotizFuente = cEl.dataset.fuente || 'manual';
        }
        try {
          await actualizarGasto(g.id, cambios);
          vibrar([12, 40, 12]);
          toast('Gasto actualizado', { tipo: 'ok' });
          cerrar();
        } catch (err) { toast(esc(err.message), { tipo: 'err' }); }
      });

      $('#eg-repetir', el).addEventListener('click', async () => {
        const monto = leerMonto() || g.montoCent;
        const nuevo = await agregarGasto({
          montoCent: monto, categoriaId: categoria, nota: $('#eg-nota', el).value, fecha: hoyISO(),
          estado: state.ajustes.estadoDefecto || null,
        });
        cerrar();
        toast(`Repetido hoy: <b>${formatARS(nuevo.montoCent)}</b>`, {
          tipo: 'ok', accion: { txt: 'Deshacer', fn: () => eliminarGasto(nuevo.id) },
        });
      });

      $('#eg-borrar', el).addEventListener('click', async () => {
        const borrado = await eliminarGasto(g.id);
        cerrar();
        vibrar(20);
        toast(`Eliminado <b>${formatARS(g.montoCent)}</b> · ${esc(actual?.nombre || '')}`, {
          ms: 6000, accion: { txt: 'Deshacer', fn: () => borrado && restaurarGasto(borrado) },
        });
      });
    },
  });
}
