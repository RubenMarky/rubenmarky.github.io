/** GastoRápido · Android — arranque, navegación, conexión, instalación y actualizaciones. */
import { state, iniciar, alCambiar, refrescarCCL, cotizarPendientes, respaldoDiario } from './store.js';
import { hoyISO } from './fechas.js';
import { $, $$, esc, toast, pushCapa, quitarCapa, hayHojaAbierta, cerrarHojaSuperior } from './ui/base.js';
import { I } from './ui/iconos.js';
import {
  iniciarCargar, actualizarCargar, teclaFisica, reiniciarFecha, pintarFecha, aplicarAccion,
} from './ui/cargar.js';
import { iniciarMes, actualizarMes, alMostrarMes, verificarCambioDeDia } from './ui/mes.js';
import {
  iniciarAjustes, actualizarAjustes, alMostrarAjustes, registrarInstalacion, marcarInstalada,
} from './ui/ajustes.js';

/* ---------- navegación por pestañas (con botón Atrás de Android) ---------- */
let tabActual = 'cargar';
let capaTab = null;

function mostrarTab(tab, { desdeHistoria = false } = {}) {
  if (tab === tabActual) return;
  if (tab === 'cargar') {
    if (capaTab && !desdeHistoria) quitarCapa(capaTab);
    capaTab = null;
  } else if (!capaTab) {
    capaTab = pushCapa(() => { capaTab = null; mostrarTab('cargar', { desdeHistoria: true }); });
  }
  tabActual = tab;
  $$('.tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  $$('.vista').forEach((s) => s.classList.toggle('activa', s.id === `v-${tab}`));
  document.body.classList.remove('escribiendo');
  if (tab === 'mes') alMostrarMes();
  if (tab === 'ajustes') alMostrarAjustes();
}

/* ---------- conexión ---------- */
function pintarRed() {
  const on = navigator.onLine !== false;
  const el = $('#red');
  el.classList.toggle('off', !on);
  el.textContent = on ? 'ONLINE' : 'OFFLINE';
  el.title = on ? 'Con conexión' : 'Sin conexión: todo sigue funcionando y se guarda en el teléfono';
}

/* ---------- service worker + aviso de versión nueva ---------- */
function registrarSW() {
  if (!('serviceWorker' in navigator)) return;
  if (!/^(https:|http:\/\/(localhost|127\.0\.0\.1))/.test(location.href)) return;
  // Solo recargamos cuando el usuario pidió actualizar (no en la primera instalación del SW,
  // que también dispara controllerchange y cortaría lo que estuviera cargando).
  let actualizando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!actualizando) return;
    actualizando = false;
    location.reload();
  });
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const avisar = (sw) => toast('Hay una versión nueva de GastoRápido', {
      ms: 15000,
      accion: { txt: 'Actualizar', fn: () => { actualizando = true; sw.postMessage({ tipo: 'SKIP_WAITING' }); } },
    });
    if (reg.waiting && navigator.serviceWorker.controller) avisar(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const sw = reg.installing;
      sw?.addEventListener('statechange', () => {
        if (sw.state === 'installed' && navigator.serviceWorker.controller) avisar(sw);
      });
    });
    // Revisa actualizaciones cada 6 horas mientras la app está abierta
    setInterval(() => reg.update().catch(() => {}), 6 * 3600 * 1000);
  }).catch((e) => console.warn('SW:', e));
}

/* ---------- parámetros de inicio (accesos directos del ícono) ---------- */
function leerParametros() {
  const p = new URLSearchParams(location.search);
  const vista = p.get('vista');
  if (vista === 'mes' || vista === 'ajustes') mostrarTab(vista);
  if (p.get('accion') === 'nuevo') aplicarAccion({ estado: p.get('estado') });
  if (location.search) history.replaceState(history.state, '', location.pathname + location.hash);
}

/* ---------- arranque ---------- */
async function arrancar() {
  $$('.tab').forEach((b) => { b.querySelector('.ico').outerHTML = I[b.dataset.tab]; });
  $('#logo').insertAdjacentHTML('afterbegin', I.logo);

  try {
    await iniciar();
  } catch (e) {
    console.error(e);
    $('main').innerHTML = `<div class="fatal"><h2>NO SE PUDO ABRIR LA BASE LOCAL</h2>
      <p>${esc(e.message)}</p><p class="dim">Si estás en modo incógnito, abrí GastoRápido en una ventana normal.</p></div>`;
    return;
  }

  iniciarCargar();
  iniciarMes();
  iniciarAjustes();

  alCambiar((motivo) => {
    actualizarCargar(motivo);
    actualizarMes(motivo);
    actualizarAjustes(motivo);
  });

  $('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('.tab');
    if (b) mostrarTab(b.dataset.tab);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && hayHojaAbierta()) { cerrarHojaSuperior(); e.preventDefault(); return; }
    // Ctrl+Shift+G: ir a cargar (como el atajo de la versión de Windows, dentro de la app)
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'g') { e.preventDefault(); mostrarTab('cargar'); return; }
    if (tabActual === 'cargar' && !hayHojaAbierta()) teclaFisica(e);
  });

  // Conexión
  pintarRed();
  window.addEventListener('online', () => {
    pintarRed();
    if (state.ajustes.usdModo === 'ccl') refrescarCCL().then(() => cotizarPendientes({ forzar: true })).catch(() => {});
  });
  window.addEventListener('offline', pintarRed);

  // Al volver a la app: fecha a hoy si pasó un rato, cambio de día, cotización, respaldo
  let ocultaDesde = 0;
  let diaVisto = hoyISO();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { ocultaDesde = Date.now(); return; }
    if (ocultaDesde && Date.now() - ocultaDesde > 5 * 60 * 1000) reiniciarFecha();
    if (hoyISO() !== diaVisto) {
      diaVisto = hoyISO();
      reiniciarFecha();
      verificarCambioDeDia();
      respaldoDiario().catch(() => {});
    } else pintarFecha();
    if (state.ajustes.usdModo === 'ccl') refrescarCCL().then(() => cotizarPendientes()).catch(() => {});
  });

  // Instalación (Chrome Android / Edge / Chrome PC)
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    registrarInstalacion(e);
    const btn = $('#btn-instalar');
    btn.hidden = false;
    btn.onclick = async () => {
      e.prompt();
      const { outcome } = await e.userChoice;
      if (outcome === 'accepted') { btn.hidden = true; marcarInstalada(); }
    };
  });
  window.addEventListener('appinstalled', () => {
    $('#btn-instalar').hidden = true;
    marcarInstalada();
    toast('GastoRápido instalada. Buscala en tus apps.', { tipo: 'ok' });
  });

  leerParametros();
  registrarSW();

  if (state.ajustes.usdModo === 'ccl') {
    refrescarCCL().then(() => cotizarPendientes({ forzar: true })).catch(() => {});
  }
  document.documentElement.dataset.listo = '1';
}

arrancar();
