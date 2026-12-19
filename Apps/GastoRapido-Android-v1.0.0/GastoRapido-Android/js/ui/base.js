/** Utilidades de interfaz: escape, toasts, hojas inferiores, historial (botón Atrás), archivos. */
import { state } from '../store.js';
import { I } from './iconos.js';

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

const MAPA_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => MAPA_ESC[c]);

/** Color seguro para usar en style="--c:..." */
export const colorSeguro = (c) => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#00e5ff');

export function vibrar(patron = 10) {
  if (state.ajustes.vibrar && navigator.vibrate) {
    try { navigator.vibrate(patron); } catch { /* algunos navegadores lo bloquean */ }
  }
}

/* ===================== historial / botón Atrás de Android ===================== */
const capas = [];
let ignorarPop = 0;

export function pushCapa(cerrar) {
  const id = Symbol('capa');
  capas.push({ id, cerrar });
  history.pushState({ gastorapido: capas.length }, '');
  return id;
}

/** Cierre iniciado desde la interfaz (no desde el botón Atrás). */
export function quitarCapa(id) {
  const i = capas.findIndex((c) => c.id === id);
  if (i < 0) return;
  capas.splice(i, 1);
  ignorarPop++;
  history.back();
}

window.addEventListener('popstate', () => {
  if (ignorarPop > 0) { ignorarPop--; return; }
  const c = capas.pop();
  if (c) c.cerrar(true);
});

/* ===================== toasts ===================== */
export function toast(msg, { tipo = 'info', accion = null, ms = 4200 } = {}) {
  const cont = $('#toasts');
  while (cont.children.length >= 2) cont.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = `toast ${tipo}`;
  el.setAttribute('role', tipo === 'err' ? 'alert' : 'status');
  const ico = tipo === 'ok' ? I.check : tipo === 'err' ? I.alerta : I.info;
  el.innerHTML = `<span class="ico">${ico}</span><div class="msg">${msg}</div>`;
  let t;
  const cerrar = () => {
    clearTimeout(t);
    el.classList.add('saliendo');
    setTimeout(() => el.remove(), 200);
  };
  if (accion) {
    const b = document.createElement('button');
    b.textContent = accion.txt;
    b.onclick = () => { cerrar(); accion.fn(); };
    el.append(b);
  }
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('.msg')) cerrar(); });
  cont.append(el);
  t = setTimeout(cerrar, ms);
  return cerrar;
}

/* ===================== hojas inferiores ===================== */
const abiertas = [];

/**
 * @param {{titulo?:string, html:string, alMontar?:(el:HTMLElement, cerrar:Function)=>void, alCerrar?:Function}} o
 */
export function abrirHoja({ titulo = '', html, alMontar, alCerrar }) {
  const capa = $('#capa-hojas');
  const velo = document.createElement('div');
  velo.className = 'velo';
  const hoja = document.createElement('div');
  hoja.className = 'hoja';
  hoja.setAttribute('role', 'dialog');
  hoja.setAttribute('aria-modal', 'true');
  if (titulo) hoja.setAttribute('aria-label', titulo);
  hoja.innerHTML = `<div class="asa"></div>${titulo ? `<h2>${esc(titulo)}</h2>` : ''}${html}`;
  capa.append(velo, hoja);

  let cerrada = false;
  const ctrl = { el: hoja };
  const capaId = pushCapa(() => cerrar(true));
  function cerrar(desdeHistoria = false) {
    if (cerrada) return;
    cerrada = true;
    if (!desdeHistoria) quitarCapa(capaId);
    const i = abiertas.indexOf(ctrl);
    if (i >= 0) abiertas.splice(i, 1);
    hoja.classList.add('saliendo');
    velo.classList.add('saliendo');
    setTimeout(() => { hoja.remove(); velo.remove(); }, 190);
    alCerrar?.();
  }
  ctrl.cerrar = () => cerrar(false);
  abiertas.push(ctrl);
  velo.addEventListener('click', () => ctrl.cerrar());
  alMontar?.(hoja, ctrl.cerrar);
  const primero = hoja.querySelector('[autofocus]');
  if (primero) setTimeout(() => primero.focus(), 60);
  return ctrl;
}

export const hayHojaAbierta = () => abiertas.length > 0;
export function cerrarHojaSuperior() {
  const h = abiertas[abiertas.length - 1];
  if (h) { h.cerrar(); return true; }
  return false;
}

/** Confirmación con botones. Devuelve Promise<boolean>. */
export function confirmar({ titulo, mensaje, ok = 'Aceptar', cancelar = 'Cancelar', peligro = false }) {
  return new Promise((resolve) => {
    let resultado = false;
    abrirHoja({
      titulo,
      html: `<p style="margin:0 0 4px;font-size:16px">${mensaje}</p>
        <div class="pie"><button class="btn fantasma" data-r="no">${esc(cancelar)}</button>
        <button class="btn ${peligro ? 'peligro lleno' : 'primario'}" data-r="si">${esc(ok)}</button></div>`,
      alMontar(el, cerrar) {
        el.addEventListener('click', (e) => {
          const b = e.target.closest('[data-r]');
          if (!b) return;
          resultado = b.dataset.r === 'si';
          cerrar();
        });
      },
      alCerrar: () => resolve(resultado),
    });
  });
}

/* ===================== archivos ===================== */
export function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

/**
 * En Android ofrece «Compartir» (WhatsApp, Drive, Gmail…) o «Guardar»; en PC descarga directo.
 * @returns {Promise<boolean>} true si el usuario eligió una acción
 */
export function entregarArchivo(blob, nombre, { titulo = 'Exportar', texto = '' } = {}) {
  const file = new File([blob], nombre, { type: blob.type });
  const puedeCompartir = !!navigator.canShare?.({ files: [file] });
  if (!puedeCompartir) {
    descargar(blob, nombre);
    toast(`Descargado <b>${esc(nombre)}</b>`, { tipo: 'ok' });
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    let hecho = false;
    abrirHoja({
      titulo,
      html: `<p class="ayuda" style="margin:0 0 12px">${esc(nombre)} · ${(blob.size / 1024).toFixed(1).replace('.', ',')} KB</p>
        <div class="radio-lista">
          <button class="radio-op" data-a="compartir">${I.compartir}<span class="t"><b>Compartir</b><small>WhatsApp, Drive, Gmail, Telegram…</small></span></button>
          <button class="radio-op" data-a="guardar">${I.descargar}<span class="t"><b>Guardar en el teléfono</b><small>Carpeta Descargas</small></span></button>
        </div>`,
      alMontar(el, cerrar) {
        el.querySelectorAll('.radio-op svg').forEach((s) => { s.style.cssText = 'width:22px;height:22px;color:var(--cyan);flex:none'; });
        el.addEventListener('click', async (e) => {
          const b = e.target.closest('[data-a]');
          if (!b) return;
          hecho = true;
          cerrar();
          if (b.dataset.a === 'guardar') {
            descargar(blob, nombre);
            toast(`Guardado en Descargas: <b>${esc(nombre)}</b>`, { tipo: 'ok' });
          } else {
            try {
              await navigator.share({ files: [file], title: nombre, text: texto });
            } catch (err) {
              if (err.name !== 'AbortError') { descargar(blob, nombre); toast('No se pudo compartir; se descargó el archivo', { tipo: 'err' }); }
            }
          }
        });
      },
      alCerrar: () => resolve(hecho),
    });
  });
}

/** Abre el selector de archivos. Devuelve File o null. */
export function elegirArchivo(accept) {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = accept;
    inp.style.display = 'none';
    document.body.append(inp);
    let listo = false;
    const fin = (f) => { if (listo) return; listo = true; inp.remove(); resolve(f); };
    inp.addEventListener('change', () => fin(inp.files?.[0] || null));
    inp.addEventListener('cancel', () => fin(null));
    inp.click();
  });
}

/** Activa/desactiva .atenuada etc. en botones tipo segmento. */
export function marcarSeg(cont, valor) {
  $$('button', cont).forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.v ?? '') === (valor ?? ''))));
}

export function haceCuanto(isoTs) {
  if (!isoTs) return 'nunca';
  const seg = Math.max(0, (Date.now() - new Date(isoTs).getTime()) / 1000);
  if (seg < 90) return 'hace un momento';
  if (seg < 3600) return `hace ${Math.round(seg / 60)} min`;
  if (seg < 86400) return `hace ${Math.round(seg / 3600)} h`;
  const d = Math.round(seg / 86400);
  return d === 1 ? 'hace 1 día' : `hace ${d} días`;
}
