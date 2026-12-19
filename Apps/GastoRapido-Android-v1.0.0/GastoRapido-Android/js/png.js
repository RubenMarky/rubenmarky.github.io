/** Imagen PNG del resumen del mes (1080×1350, ideal para WhatsApp). */
import { formatARS, formatUSD } from './monto.js';
import { mesLargo, fechaLarga, hoyISO, MESES } from './fechas.js';

const W = 1080;
const H = 1350;

function redondeado(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function recortar(ctx, txt, max) {
  if (ctx.measureText(txt).width <= max) return txt;
  let t = txt;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}

/**
 * @param {object} r  resultado de resumenMes()
 * @param {Map} cats  id -> categoría
 * @returns {Promise<Blob>}
 */
export async function generarPNG(r, cats) {
  try {
    await Promise.all([
      document.fonts.load('800 40px Orbitron'), document.fonts.load('700 40px "JetBrains Mono"'),
      document.fonts.load('600 40px Rajdhani'), document.fonts.load('700 40px Rajdhani'),
    ]);
  } catch { /* usa fuentes del sistema */ }

  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  // Fondo
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0b0f24'); bg.addColorStop(1, '#05060d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, -100, 50, W / 2, -100, 900);
  glow.addColorStop(0, 'rgba(0,229,255,.18)'); glow.addColorStop(1, 'rgba(0,229,255,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(0,229,255,.05)'; ctx.lineWidth = 1;
  for (let y = 0; y < H; y += 36) { ctx.beginPath(); ctx.moveTo(0, y + .5); ctx.lineTo(W, y + .5); ctx.stroke(); }
  for (let x = 0; x < W; x += 36) { ctx.beginPath(); ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, H); ctx.stroke(); }

  const M = 72;
  ctx.textBaseline = 'alphabetic';

  // Encabezado
  ctx.font = '800 38px Orbitron, sans-serif';
  ctx.fillStyle = '#00e5ff'; ctx.shadowColor = 'rgba(0,229,255,.8)'; ctx.shadowBlur = 18;
  ctx.fillText('GASTO', M, 120);
  let x = M + ctx.measureText('GASTO').width;
  ctx.fillStyle = '#ff2bd6'; ctx.shadowColor = 'rgba(255,43,214,.8)';
  ctx.fillText('//', x, 120);
  x += ctx.measureText('//').width;
  ctx.fillStyle = '#00e5ff'; ctx.shadowColor = 'rgba(0,229,255,.8)';
  ctx.fillText('RÁPIDO', x, 120);
  ctx.shadowBlur = 0;

  ctx.font = '600 44px Rajdhani, sans-serif';
  ctx.fillStyle = '#e7f0ff';
  ctx.fillText(`Resumen de ${mesLargo(r.mes)}`, M, 190);

  // Tarjeta total
  redondeado(ctx, M, 230, W - 2 * M, 250, 28);
  ctx.fillStyle = 'rgba(17,21,43,.9)'; ctx.fill();
  ctx.strokeStyle = 'rgba(0,229,255,.35)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.font = '600 22px Orbitron, sans-serif'; ctx.fillStyle = '#8590b5';
  ctx.fillText(r.esActual ? `TOTAL AL DÍA ${r.diaCorte}` : 'TOTAL DEL MES', M + 40, 285);
  ctx.font = '700 84px "JetBrains Mono", monospace';
  ctx.fillStyle = '#00e5ff'; ctx.shadowColor = 'rgba(0,229,255,.55)'; ctx.shadowBlur = 24;
  ctx.fillText(recortar(ctx, formatARS(r.total), W - 2 * M - 80), M + 40, 385);
  ctx.shadowBlur = 0;
  ctx.font = '600 34px Rajdhani, sans-serif'; ctx.fillStyle = '#8590b5';
  const usdTxt = r.usd.cent != null ? `${r.usd.estimado ? '≈ ' : ''}${formatUSD(r.usd.cent)}` : 'USD sin cotización';
  ctx.fillText(`${usdTxt}  ·  ${r.cantidad} gasto${r.cantidad === 1 ? '' : 's'}`, M + 40, 440);
  if (r.variacion != null) {
    const sube = r.variacion > 0.05;
    const baja = r.variacion < -0.05;
    const txt = `${sube ? '▲' : baja ? '▼' : '='} ${Math.abs(r.variacion).toFixed(1).replace('.', ',')}% vs ${MESES[Number(r.anterior.mes.slice(5)) - 1].slice(0, 3)}`;
    ctx.font = '700 30px "JetBrains Mono", monospace';
    const tw = ctx.measureText(txt).width;
    redondeado(ctx, W - M - 40 - tw - 28, 405, tw + 28, 48, 12);
    ctx.fillStyle = sube ? 'rgba(255,77,109,.16)' : baja ? 'rgba(57,255,136,.14)' : 'rgba(133,144,181,.15)';
    ctx.fill();
    ctx.fillStyle = sube ? '#ff4d6d' : baja ? '#39ff88' : '#8590b5';
    ctx.fillText(txt, W - M - 40 - tw - 14, 440);
  }

  // KPIs
  const kpis = [
    ['PROMEDIO DIARIO', formatARS(r.promedioDiario, { sinCentavos: true })],
    r.esActual ? ['PROYECCIÓN', formatARS(r.proyeccion, { sinCentavos: true })] : ['MES ANTERIOR', formatARS(r.anterior.total, { sinCentavos: true })],
    ['PENDIENTE', formatARS(r.pendientes.cent, { sinCentavos: true })],
  ];
  const kw = (W - 2 * M - 2 * 20) / 3;
  kpis.forEach(([l, v], i) => {
    const kx = M + i * (kw + 20);
    redondeado(ctx, kx, 510, kw, 130, 22);
    ctx.fillStyle = 'rgba(17,21,43,.9)'; ctx.fill();
    ctx.strokeStyle = 'rgba(0,229,255,.18)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = '600 17px Orbitron, sans-serif'; ctx.fillStyle = '#8590b5';
    ctx.fillText(l, kx + 24, 555);
    ctx.font = '700 36px "JetBrains Mono", monospace';
    ctx.fillStyle = i === 2 && r.pendientes.cent ? '#ffb020' : '#e7f0ff';
    ctx.fillText(recortar(ctx, v, kw - 48), kx + 24, 610);
  });

  // Barras por categoría
  ctx.font = '600 22px Orbitron, sans-serif'; ctx.fillStyle = '#8590b5';
  ctx.fillText('POR CATEGORÍA', M, 700);
  let filas = r.porCategoria.slice(0, 7);
  if (r.porCategoria.length > 7) {
    const resto = r.porCategoria.slice(6);
    filas = r.porCategoria.slice(0, 6).concat([{
      categoriaId: null, cent: resto.reduce((s, e) => s + e.cent, 0),
      pct: resto.reduce((s, e) => s + e.pct, 0), n: resto.reduce((s, e) => s + e.n, 0),
    }]);
  }
  const maxCent = Math.max(1, ...filas.map((f) => f.cent));
  let y = 750;
  if (!filas.length) {
    ctx.font = '600 34px Rajdhani, sans-serif'; ctx.fillStyle = '#5a6488';
    ctx.fillText('Sin gastos en este mes', M, y + 40);
  }
  for (const f of filas) {
    const cat = f.categoriaId ? cats.get(f.categoriaId) : null;
    const color = /^#[0-9a-f]{6}$/i.test(cat?.color || '') ? cat.color : '#c0c8d8';
    const nombre = cat?.nombre || 'Otras';
    ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(M + 9, y - 10, 9, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.font = '700 34px Rajdhani, sans-serif'; ctx.fillStyle = '#e7f0ff';
    ctx.fillText(recortar(ctx, nombre, 430), M + 32, y);
    const monto = `${formatARS(f.cent, { sinCentavos: true })}`;
    const pct = `${f.pct.toFixed(1).replace('.', ',')}%`;
    ctx.font = '700 28px "JetBrains Mono", monospace';
    const pw = ctx.measureText(pct).width;
    ctx.fillStyle = color;
    ctx.fillText(pct, W - M - pw, y);
    ctx.fillStyle = '#e7f0ff';
    const mw = ctx.measureText(monto).width;
    ctx.fillText(monto, W - M - pw - 24 - mw, y);
    redondeado(ctx, M, y + 16, W - 2 * M, 16, 8);
    ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fill();
    const bw = Math.max(16, (W - 2 * M) * (f.cent / maxCent));
    const grad = ctx.createLinearGradient(M, 0, M + bw, 0);
    grad.addColorStop(0, color + '66'); grad.addColorStop(1, color);
    redondeado(ctx, M, y + 16, bw, 16, 8);
    ctx.fillStyle = grad; ctx.shadowColor = color; ctx.shadowBlur = 14; ctx.fill(); ctx.shadowBlur = 0;
    y += 78;
  }

  // Pie
  ctx.strokeStyle = 'rgba(0,229,255,.2)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(M, H - 110); ctx.lineTo(W - M, H - 110); ctx.stroke();
  ctx.font = '600 28px Rajdhani, sans-serif'; ctx.fillStyle = '#5a6488';
  ctx.fillText(`Generado el ${fechaLarga(hoyISO())}`, M, H - 62);
  ctx.font = '600 18px Orbitron, sans-serif'; ctx.fillStyle = '#00e5ff';
  const marca = 'GASTORÁPIDO';
  ctx.fillText(marca, W - M - ctx.measureText(marca).width, H - 64);

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('No se pudo generar la imagen'))), 'image/png'));
}
