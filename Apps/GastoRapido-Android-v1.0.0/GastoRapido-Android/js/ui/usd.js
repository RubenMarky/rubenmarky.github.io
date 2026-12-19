/** Hoja de configuración de la cotización del dólar (desde CARGAR o AJUSTES). */
import { state, guardarAjustes, refrescarCCL, cotizarPendientes } from '../store.js';
import { parseMonto, formatARS, formatNumero } from '../monto.js';
import { fechaCorta } from '../fechas.js';
import { $, esc, toast, abrirHoja, haceCuanto, vibrar } from './base.js';
import { I } from './iconos.js';

export function textoTasa() {
  const a = state.ajustes;
  if (a.usdModo === 'off') return 'Desactivada';
  if (a.usdModo === 'manual') return a.cotizManualCent ? `Manual · ${formatARS(a.cotizManualCent)}` : 'Manual · sin definir';
  const t = state.tasaHoy;
  return t ? `CCL · ${formatARS(t.cent)} · ${haceCuanto(t.ts)}` : 'CCL · sin dato todavía';
}

export function abrirHojaUSD() {
  const a = state.ajustes;
  let modo = a.usdModo;
  const pendientes = () => state.gastos.filter((g) => g.cotizarPendiente).length;

  const infoCCL = () => {
    const t = state.tasaHoy;
    if (!t) return 'Sin dato todavía. Necesita internet una vez.';
    const viejo = t.viejo || Date.now() - (t.ts || 0) > 24 * 3600 * 1000;
    return `Venta ${formatARS(t.cent)} · ${esc(t.fuente)} · ${t.fecha ? fechaCorta(t.fecha) : ''} · ${haceCuanto(t.ts)}${viejo ? ' <b style="color:var(--warn)">(desactualizada)</b>' : ''}`;
  };

  abrirHoja({
    titulo: 'Cotización del dólar',
    html: `
      <div class="radio-lista">
        <button class="radio-op" data-m="off"><i class="marca"></i><span class="t"><b>Solo pesos</b><small>No guarda equivalente en USD</small></span></button>
        <button class="radio-op" data-m="ccl"><i class="marca"></i><span class="t"><b>Dólar CCL del día</b><small id="u-info">${infoCCL()}</small></span></button>
        <button class="radio-op" data-m="manual"><i class="marca"></i><span class="t"><b>Cotización manual</b><small>Vos definís cuántos pesos vale 1 USD</small></span></button>
      </div>
      <div id="u-manual" hidden>
        <label class="etq" for="u-valor">Pesos por dólar</label>
        <input class="campo num" id="u-valor" inputmode="decimal" autocomplete="off" placeholder="Ej: 1.450,50"
          value="${a.cotizManualCent ? formatNumero(a.cotizManualCent) : ''}">
        <p class="ayuda" id="u-err"></p>
      </div>
      <div id="u-ccl" hidden>
        <button class="btn fantasma bloque" id="u-act" style="margin-top:10px">${I.refrescar}Actualizar ahora</button>
        <p class="ayuda" id="u-pend"></p>
        <p class="ayuda">Al guardar un gasto se usa el CCL de <b>la fecha del gasto</b>. Sin internet, se guarda igual y la cotización se completa sola cuando vuelve la conexión.</p>
      </div>
      <div class="pie"><button class="btn primario" id="u-ok">Listo</button></div>`,
    alMontar(el, cerrar) {
      const pintar = () => {
        el.querySelectorAll('.radio-op').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === modo)));
        $('#u-manual', el).hidden = modo !== 'manual';
        $('#u-ccl', el).hidden = modo !== 'ccl';
        const p = pendientes();
        $('#u-pend', el).innerHTML = p ? `${p} gasto${p > 1 ? 's' : ''} esperando cotización.` : '';
      };
      el.addEventListener('click', (e) => {
        const b = e.target.closest('.radio-op');
        if (!b) return;
        modo = b.dataset.m;
        vibrar(6);
        pintar();
        if (modo === 'manual') setTimeout(() => $('#u-valor', el).focus(), 50);
      });
      $('#u-act', el).addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.lastChild.textContent = 'Consultando…';
        const t = await refrescarCCL({ forzar: true });
        btn.disabled = false;
        btn.lastChild.textContent = 'Actualizar ahora';
        $('#u-info', el).innerHTML = infoCCL();
        if (!t || t.viejo) toast('No se pudo consultar el CCL (¿sin internet?)', { tipo: 'err' });
        else {
          const n = await cotizarPendientes({ forzar: true });
          toast(`CCL actualizado: <b>${formatARS(t.cent)}</b>${n ? ` · ${n} gasto(s) cotizados` : ''}`, { tipo: 'ok' });
          pintar();
        }
      });
      $('#u-ok', el).addEventListener('click', async () => {
        const cambios = { usdModo: modo };
        if (modo === 'manual') {
          const txt = $('#u-valor', el).value;
          try {
            cambios.cotizManualCent = parseMonto(txt).cent;
          } catch (err) {
            $('#u-err', el).className = 'ayuda err';
            $('#u-err', el).textContent = txt ? err.message : 'Ingresá la cotización';
            return;
          }
        }
        await guardarAjustes(cambios);
        if (modo === 'ccl' && !state.tasaHoy) refrescarCCL().catch(() => {});
        cerrar();
      });
      pintar();
    },
  });
}
