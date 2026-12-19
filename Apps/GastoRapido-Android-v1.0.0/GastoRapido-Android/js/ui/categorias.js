/** Crear, editar, ordenar, archivar y eliminar categorías (con color propio). */
import {
  state, PALETA, categoriaPorId, categoriasActivas, crearCategoria, editarCategoria, moverCategoria,
  eliminarCategoria, usosDeCategoria, colorLibre, alCambiar,
} from '../store.js';
import { $, esc, colorSeguro, toast, abrirHoja, confirmar, vibrar } from './base.js';
import { I } from './iconos.js';

/** Lista HTML reutilizada en la hoja y en Ajustes. */
export function htmlListaCategorias() {
  const activas = categoriasActivas();
  const archivadas = state.categorias.filter((c) => c.archivada).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const fila = (c, i, arch) => {
    const n = usosDeCategoria(c.id);
    return `<div class="cat-fila${arch ? ' archivada' : ''}" style="--c:${colorSeguro(c.color)}">
      <i class="dot"></i>
      <span class="t"><b>${esc(c.nombre)}</b><small>${n} gasto${n === 1 ? '' : 's'}${arch ? ' · archivada' : i < 9 ? ` · atajo ${i + 1}` : ''}</small></span>
      ${arch ? '' : `<button class="mini-btn" data-cat-a="subir" data-id="${esc(c.id)}" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>${I.arriba}</button>
      <button class="mini-btn" data-cat-a="bajar" data-id="${esc(c.id)}" aria-label="Bajar" ${i === activas.length - 1 ? 'disabled' : ''}>${I.abajo}</button>`}
      <button class="mini-btn" data-cat-a="editar" data-id="${esc(c.id)}" aria-label="Editar ${esc(c.nombre)}">${I.lapiz}</button>
    </div>`;
  };
  return activas.map((c, i) => fila(c, i, false)).join('') + archivadas.map((c) => fila(c, 0, true)).join('');
}

/** Maneja clicks de [data-cat-a] dentro de un contenedor. */
export function enlazarAccionesCategorias(cont, despues) {
  cont.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-cat-a]');
    if (!b) return;
    const { catA, id } = b.dataset;
    if (catA === 'subir') await moverCategoria(id, -1);
    if (catA === 'bajar') await moverCategoria(id, +1);
    if (catA === 'editar') abrirEditorCategoria(id);
    if (catA === 'nueva') abrirEditorCategoria(null);
    vibrar(6);
    despues?.();
  });
}

export function abrirGestorCategorias() {
  let quitar;
  abrirHoja({
    titulo: 'Categorías',
    html: `<div class="card lista" id="gc-lista" style="margin:0"></div>
      <div class="pie"><button class="btn primario" data-cat-a="nueva">${I.mas}Nueva categoría</button></div>
      <p class="ayuda">Tip: mantené apretada una categoría en la pantalla de carga para editarla.</p>`,
    alMontar(el) {
      const pintar = () => { $('#gc-lista', el).innerHTML = htmlListaCategorias(); };
      pintar();
      enlazarAccionesCategorias(el);
      // Se repinta cuando cambian las categorías mientras la hoja está abierta
      quitar = alCambiar((m) => { if (['categorias', 'gastos', 'restaurado'].includes(m)) pintar(); });
    },
    alCerrar: () => quitar?.(),
  });
}

export function abrirEditorCategoria(id) {
  const c = id ? categoriaPorId(id) : null;
  let color = c?.color || colorLibre();
  const usos = c ? usosDeCategoria(c.id) : 0;

  abrirHoja({
    titulo: c ? 'Editar categoría' : 'Nueva categoría',
    html: `
      <label class="etq" for="ec-nombre">Nombre</label>
      <input class="campo" id="ec-nombre" maxlength="24" autocomplete="off" value="${esc(c?.nombre || '')}" placeholder="Ej: Insumos" ${c ? '' : 'autofocus'}>
      <p class="ayuda" id="ec-err"></p>
      <span class="etq">Color</span>
      <div class="paleta" id="ec-paleta">${PALETA.map((p) => `<button type="button" style="--c:${p}" data-color="${p}" aria-label="Color ${p}"></button>`).join('')}</div>
      <label class="color-libre">Otro color: <input type="color" id="ec-color" value="${colorSeguro(color)}"></label>
      ${c ? `
        <div class="card lista" style="margin:14px 0 0">
          <div class="item"><span class="t"><b>Archivar</b><small>Se oculta de la carga rápida pero conserva su historial</small></span>
            <label class="interruptor"><input type="checkbox" id="ec-arch" ${c.archivada ? 'checked' : ''}><i></i></label></div>
        </div>` : ''}
      <div class="pie">
        ${c ? `<button class="btn peligro" id="ec-borrar">${I.papelera}Eliminar</button>` : ''}
        <button class="btn primario" id="ec-ok">${I.check}${c ? 'Guardar' : 'Crear'}</button>
      </div>`,
    alMontar(el, cerrar) {
      const marcar = () => el.querySelectorAll('#ec-paleta button').forEach((b) =>
        b.setAttribute('aria-pressed', String(b.dataset.color.toLowerCase() === color.toLowerCase())));
      marcar();
      $('#ec-paleta', el).addEventListener('click', (e) => {
        const b = e.target.closest('[data-color]');
        if (!b) return;
        color = b.dataset.color;
        $('#ec-color', el).value = color;
        vibrar(6);
        marcar();
      });
      $('#ec-color', el).addEventListener('input', (e) => { color = e.target.value; marcar(); });

      $('#ec-ok', el).addEventListener('click', async () => {
        try {
          const nombre = $('#ec-nombre', el).value;
          if (c) {
            const arch = $('#ec-arch', el)?.checked ?? c.archivada;
            await editarCategoria(c.id, { nombre, color, archivada: arch });
            toast(`Categoría <b>${esc(nombre.trim())}</b> actualizada`, { tipo: 'ok' });
          } else {
            const nueva = await crearCategoria({ nombre, color });
            toast(`Categoría <b>${esc(nueva.nombre)}</b> creada`, { tipo: 'ok' });
          }
          cerrar();
        } catch (err) {
          $('#ec-err', el).className = 'ayuda err';
          $('#ec-err', el).textContent = err.message;
          vibrar([30, 40, 30]);
        }
      });
      $('#ec-nombre', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#ec-ok', el).click(); });

      $('#ec-borrar', el)?.addEventListener('click', async () => {
        if (!usos) {
          const ok = await confirmar({ titulo: 'Eliminar categoría', mensaje: `¿Eliminar <b>${esc(c.nombre)}</b>? No tiene gastos.`, ok: 'Eliminar', peligro: true });
          if (!ok) return;
          try { await eliminarCategoria(c.id); cerrar(); toast('Categoría eliminada', { tipo: 'ok' }); } catch (err) { toast(esc(err.message), { tipo: 'err' }); }
          return;
        }
        abrirHojaReasignar(c, usos, cerrar);
      });
    },
  });
}

function abrirHojaReasignar(c, usos, cerrarEditor) {
  const destinos = categoriasActivas().filter((x) => x.id !== c.id);
  if (!destinos.length) { toast('Creá otra categoría antes de eliminar esta', { tipo: 'err' }); return; }
  let destino = destinos[0].id;
  abrirHoja({
    titulo: 'Eliminar categoría',
    html: `<p style="margin:0 0 10px"><b>${esc(c.nombre)}</b> tiene <b>${usos}</b> gasto${usos > 1 ? 's' : ''}. ¿A qué categoría los pasamos?</p>
      <div class="chips" id="rs-chips">${destinos.map((d) => `<button class="chip${d.id === destino ? ' sel' : ''}" data-id="${esc(d.id)}" style="--c:${colorSeguro(d.color)}"><i class="dot"></i><span class="nom">${esc(d.nombre)}</span></button>`).join('')}</div>
      <p class="ayuda">Si preferís conservar el historial tal cual, usá <b>Archivar</b> en vez de eliminar.</p>
      <div class="pie"><button class="btn fantasma" id="rs-no">Cancelar</button><button class="btn peligro lleno" id="rs-ok">Mover y eliminar</button></div>`,
    alMontar(el, cerrar) {
      $('#rs-chips', el).addEventListener('click', (e) => {
        const b = e.target.closest('.chip');
        if (!b) return;
        destino = b.dataset.id;
        el.querySelectorAll('#rs-chips .chip').forEach((x) => x.classList.toggle('sel', x.dataset.id === destino));
      });
      $('#rs-no', el).addEventListener('click', cerrar);
      $('#rs-ok', el).addEventListener('click', async () => {
        try {
          const n = await eliminarCategoria(c.id, destino);
          cerrar();
          setTimeout(cerrarEditor, 220);
          toast(`Eliminada · ${n} gasto(s) pasados a <b>${esc(categoriaPorId(destino)?.nombre)}</b>`, { tipo: 'ok' });
        } catch (err) { toast(esc(err.message), { tipo: 'err' }); }
      });
    },
  });
}
