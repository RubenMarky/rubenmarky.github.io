// Genera los íconos PNG a partir de SVG.  Uso:  NODE_PATH=<ruta a node_modules con sharp> node tools/iconos.cjs
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'icons');
fs.mkdirSync(OUT, { recursive: true });

const RAYO = 'M290 64 136 290h104l-26 158 162-236H272z';

function icono({ maskable = false } = {}) {
  const radio = maskable ? 0 : 112;
  const esc = maskable ? 0.70 : 0.86;          // zona segura del maskable (círculo del 80 %)
  const t = (512 - 512 * esc) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101642"/><stop offset="1" stop-color="#04050c"/></linearGradient>
    <radialGradient id="halo" cx=".5" cy=".42" r=".55"><stop offset="0" stop-color="#00e5ff" stop-opacity=".35"/><stop offset="1" stop-color="#00e5ff" stop-opacity="0"/></radialGradient>
    <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#00e5ff" stroke-opacity=".08" stroke-width="2"/></pattern>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect width="512" height="512" rx="${radio}" fill="url(#bg)"/>
  <rect width="512" height="512" rx="${radio}" fill="url(#grid)"/>
  <rect width="512" height="512" rx="${radio}" fill="url(#halo)"/>
  ${maskable ? '' : `<rect x="10" y="10" width="492" height="492" rx="${radio - 8}" fill="none" stroke="#00e5ff" stroke-opacity=".35" stroke-width="4"/>`}
  <g transform="translate(${t} ${t}) scale(${esc})">
    <path d="${RAYO}" transform="translate(14 8)" fill="#ff2bd6" opacity=".75" filter="url(#glow)"/>
    <path d="${RAYO}" fill="#00e5ff" filter="url(#glow)"/>
    <path d="${RAYO}" fill="none" stroke="#e8feff" stroke-width="8" stroke-linejoin="round" opacity=".9"/>
  </g>
</svg>`;
}

function atajo(color, dibujo) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
  <defs><filter id="g" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
  <circle cx="48" cy="48" r="48" fill="#0b0e1c"/>
  <circle cx="48" cy="48" r="44" fill="none" stroke="${color}" stroke-opacity=".5" stroke-width="2"/>
  <g fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" filter="url(#g)">${dibujo}</g>
</svg>`;
}

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#070a1c"/><path d="${RAYO}" fill="#00e5ff" transform="translate(36 36) scale(.86)"/></svg>`;

(async () => {
  const base = Buffer.from(icono());
  const mask = Buffer.from(icono({ maskable: true }));
  await sharp(base).resize(512, 512).png().toFile(path.join(OUT, 'icon-512.png'));
  await sharp(base).resize(192, 192).png().toFile(path.join(OUT, 'icon-192.png'));
  await sharp(mask).resize(512, 512).png().toFile(path.join(OUT, 'icon-maskable-512.png'));
  await sharp(mask).resize(180, 180).png().toFile(path.join(OUT, 'apple-touch-icon.png'));
  fs.writeFileSync(path.join(OUT, 'favicon.svg'), favicon);
  await sharp(Buffer.from(atajo('#00e5ff', '<path d="M48 28v40M28 48h40"/>'))).png().toFile(path.join(OUT, 'atajo-nuevo.png'));
  await sharp(Buffer.from(atajo('#ffb020', '<circle cx="48" cy="48" r="20"/><path d="M48 37v11l8 5"/>'))).png().toFile(path.join(OUT, 'atajo-debe.png'));
  await sharp(Buffer.from(atajo('#ff2bd6', '<path d="M32 64V50M48 64V32M64 64V42"/>'))).png().toFile(path.join(OUT, 'atajo-mes.png'));
  console.log('Íconos generados en', OUT);
})();
