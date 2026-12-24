# Molino de 12 fichas, versión para iPhone

## Publicarlo en GitHub Pages
1. Subí todos los archivos de esta carpeta a un repositorio nuevo, por ejemplo `molino`.
2. En el repositorio: Settings > Pages > Deploy from a branch > rama `main`, carpeta `/ (root)` > Save.
3. Esperá un par de minutos y abrí `https://TU-USUARIO.github.io/molino/`.

## Instalarlo en el iPhone
1. Abrí esa dirección en Safari.
2. Tocá Compartir y elegí «Agregar a pantalla de inicio». Si no ves Compartir, está dentro del menú «•••».
3. Abrí el ícono nuevo una vez con internet. Desde ahí funciona sin conexión.

La partida en curso y el marcador quedan guardados en el teléfono, aunque cierres la app.

## Actualizarlo
Subí el `index.html` nuevo al repositorio. El iPhone baja la versión nueva la próxima vez que abras el juego con internet y la muestra en la apertura siguiente.
Si agregás o quitás archivos, sumalos a la lista de `sw.js` y cambiá `VERSION` (por ejemplo, a `molino-v2`).

## Qué hace cada archivo
- `index.html`: el juego completo. También funciona solo, abierto en una PC.
- `sw.js`: guarda el juego en el teléfono para usarlo sin internet.
- `manifest.webmanifest` y los `icono-*.png`: nombre e ícono de la app en la pantalla de inicio.
