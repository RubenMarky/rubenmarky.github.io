# 🎮 Molino de 12 fichas (Morabaraba · Neón, Madera y Piedra)

Una versión web moderna del **Molino de 12 fichas**, el juego de mesa tradicional también conocido como **Morabaraba** o **Juego Remolino**. Tiene **tres temas visuales intercambiables** (Neón Negro, Madera Clásica y Piedra Medieval), reglas completas, inteligencia artificial en tres niveles, sonido sintetizado en tiempo real y una interfaz **optimizada para iPhone y celulares**.

Todo el juego vive en un **único archivo (`index.html`)** escrito en HTML, CSS y JavaScript puro: el motor, la IA, los sonidos, las fichas y todas las texturas van dentro del mismo archivo, sin librerías, imágenes ni conexiones externas. Los archivos que lo acompañan (`sw.js`, `manifest.webmanifest` e íconos) solo sirven para instalarlo como app y jugar sin conexión desde la web.

🔗 **Jugar online:** [rubenmarky.github.io/molino/](https://rubenmarky.github.io/molino/)

## ✨ Características Principales

*   **🎨 Selector de Tema Visual**: En el panel lateral, debajo de *Partida*, se elige entre tres temas, con las mismas paletas y texturas que mi juego de [Tatetí](https://rubenmarky.github.io/juegos/TaTeTi/index.html). El tema cambia toda la interfaz: fondo, paneles, botones, tablero, fichas, molinete central, contadores de fichas, ventanas y hasta el color de la barra del navegador.
    *   **Neón Negro** *(por defecto)*: Fondo negro puro (`#000000`), paneles en negro carbón (`#0a0a0c`) con bordes `#1f1f24`, líneas del tablero en degradado azul → violeta con brillo, nodos y molinete en cian eléctrico (`#00f5ff`) y fichas **cian** y **magenta** con aura luminosa.
    *   **Madera Clásica**: Tablero de madera barnizada con vetas y nudos hechos **únicamente con degradados CSS y sombras internas**, líneas grabadas y puntos tallados como huecos. Fichas torneadas con anillos y bisel: **marfil** contra **caoba**.
    *   **Piedra Medieval**: Losa de roca y muro de sillares generados con **filtros SVG (`feTurbulence` + iluminación difusa + motas de granito)** combinados con degradados en gris pizarra, líneas cinceladas, grietas, runas talladas y una antorcha que titila. Fichas metálicas con relieve: **bronce envejecido** con pátina contra **hierro forjado** con remaches.
    *   El tema elegido se guarda en `localStorage` y se aplica al abrir el juego, sin parpadeo. Se puede cambiar en medio de una partida sin perder nada.
    *   En el modo de 2 jugadores, los nombres de los bandos acompañan al tema: *Cian y Magenta*, *Marfil y Caoba* o *Bronce y Hierro*.
*   **Tablero Completo de 24 Puntos**: Tres cuadrados concéntricos dibujados en SVG, unidos por las **4 líneas centrales** y las **4 diagonales de las esquinas**, que permiten molinos diagonales (20 molinos posibles en total). También se juega con teclado: flechas para recorrer los puntos, *Enter* para jugar y *Escape* para soltar la ficha elegida.
*   **Reglas Completas del Morabaraba**:
    *   *Fase 1, Colocación*: cada jugador coloca sus 12 fichas, una por turno, en cualquier punto vacío.
    *   *Fase 2, Movimiento*: se mueve una ficha propia a un punto vecino unido por una línea.
    *   *Fase 3, Vuelo*: con exactamente 3 fichas en el tablero, una ficha puede ir a **cualquier** punto vacío.
    *   *Molino y captura*: al alinear 3 fichas propias se saca una ficha rival. Las fichas que forman un molino están protegidas, salvo que todas las del rival lo estén. Cerrar dos molinos en la misma jugada da una sola captura.
    *   *Victoria*: gana quien deja al rival con 2 fichas o sin movimientos posibles.
    *   *Empate*: si el tablero se llena sin ninguna captura, o si pasan 60 movimientos seguidos sin capturas.
*   **Modos de Juego**: *Contra la PC* o *2 jugadores* en el mismo dispositivo, eligiendo quién empieza.
*   **Inteligencia Artificial en Tres Niveles (Vs PC)**: La PC juega con una pausa breve (~400 ms) para que se entienda su jugada.
    *   *Fácil*: Sigue las prioridades de juego, pero se distrae seguido y hace jugadas al azar.
    *   *Normal*: Aplica al pie de la letra cuatro prioridades: 1) completar un molino propio, 2) bloquear un molino inminente del rival, 3) capturar la ficha rival más peligrosa, 4) ocupar puntos estratégicos (esquinas y cruces con 4 conexiones).
    *   *Difícil*: Respeta las mismas prioridades y, entre las jugadas que las cumplen, calcula varias jugadas hacia adelante con **negamax con poda alfa-beta** y profundización iterativa, en menos de 200 ms. En pruebas automáticas le ganó a *Normal* 37 de 40 partidas.
*   **Sonidos Sintetizados (Web Audio API)**: Efectos generados en el momento, sin archivos de audio: colocar, mover, formar molino, capturar, victoria, derrota, empate y aviso de jugada inválida. Un botón permite silenciar el juego. En iPhone el audio se activa con el primer toque, se reactiva al volver a la app, respeta el modo silencio y no corta la música que estés escuchando.
*   **Feedback Visual**:
    *   Puntos disponibles resaltados con aros, y guías punteadas hacia los destinos de la ficha elegida.
    *   Fichas rivales capturables marcadas con una mira giratoria; las protegidas por un molino se atenúan.
    *   Molino recién formado con brillo pulsante y una chispa que recorre la línea.
    *   Molinete central que gira un cuarto de vuelta en cada jugada y da vueltas durante la captura.
    *   Onda expansiva al capturar, rastro del último movimiento y fichas ganadoras que laten al final.
*   **Panel Superior Claro**: Turno actual, fase del juego (*Colocación*, *Movimiento*, *Vuelo* o *¡Captura!*) y, para cada jugador, fichas por colocar y en tablero con un contador visual de las 12 fichas.
*   **Persistencia Local**: `localStorage` guarda el marcador de partidas ganadas y empates de cada modo, el historial de las últimas partidas con fecha y dificultad, y los ajustes (modo, dificultad, quién empieza, sonido y tema). *Reiniciar marcador* borra el marcador y el historial. La partida en curso también se guarda en cada jugada, así se retoma donde quedó.
*   **Ayuda Integrada**: La ventana *¿Cómo jugar?* resume las reglas en español rioplatense, con ejemplos dibujados de molinos en un lado, en una línea central y en diagonal.

## 📱 Optimizado para iPhone y Celulares

*   **Pantallas con notch e isla dinámica**: el diseño respeta las áreas seguras (`env(safe-area-inset-*)`), en vertical y en horizontal. Con el celular acostado, el tablero queda a la izquierda y los paneles a la derecha.
*   **El tablero entra en pantalla**: su tamaño se ajusta al alto visible (`100dvh`).
*   **Toques limpios**: sin zoom por doble toque (`touch-action: manipulation`), sin destello gris al tocar y sin menú contextual al mantener apretado.
*   **Instalable en la pantalla de inicio**: ícono propio (180×180), nombre *Molino* y modo pantalla completa. Desde Safari: *Compartir → Agregar a pantalla de inicio*. El mismo juego muestra un aviso en Safari que explica cómo hacerlo.
*   **Funciona sin conexión**: un *service worker* guarda el juego en el teléfono la primera vez que se abre con internet. Cuando hay una versión nueva, la descarga en segundo plano y la muestra en la apertura siguiente.
*   **La partida no se pierde**: iOS cierra las apps que quedan en segundo plano; al volver, la partida sigue exactamente donde estaba, incluso si quedó una captura pendiente.
*   **Animaciones fluidas**: las texturas de piedra se generan una sola vez como imagen de fondo y el brillo neón del tablero se dibuja con trazos y degradados SVG, así nada se recalcula en cada animación.
*   **Compatibilidad**: pensado para iPhone con iOS 15.4 o superior y para cualquier navegador moderno de computadora o Android.

## 🛠️ Tecnologías Utilizadas

*   **HTML5**: Estructura semántica, ventanas `<dialog>` y controles accesibles.
*   **CSS3**: Variables nativas por tema, degradados en capas (vetas de madera), sombras internas, `background-blend-mode`, brillos (`box-shadow`/`text-shadow`), animaciones, unidades `dvh`, áreas seguras y CSS Grid.
*   **SVG**: Tablero, fichas con degradados de neón, madera y metal, molinete central, efectos de molino y captura, y texturas de piedra generadas con `feTurbulence`, `feDiffuseLighting` y `feColorMatrix`.
*   **JavaScript (ES6+) puro**: Motor de reglas con máscaras de bits de 24 bits, IA con negamax y poda alfa-beta, lógica de turnos y persistencia, sin librerías ni frameworks.
*   **Web Audio API**: Síntesis de sonido en tiempo real para todos los efectos.
*   **PWA**: *Service Worker* y *Web App Manifest* para instalarlo y jugar sin conexión.

## 📂 Archivos del Proyecto

| Archivo | Para qué sirve |
| --- | --- |
| `index.html` | El juego completo. Funciona solo, también abierto en una computadora. |
| `sw.js` | Guarda el juego en el teléfono para usarlo sin internet. |
| `manifest.webmanifest` | Nombre, colores e íconos de la app instalada. |
| `icono-180.png` | Ícono de la pantalla de inicio del iPhone. |
| `icono-192.png`, `icono-512.png`, `icono-mascara-512.png` | Íconos para Android y computadoras. |

> Si agregás o quitás archivos, sumalos a la lista de `sw.js` y cambiá `VERSION` (por ejemplo, a `molino-v2`). Para actualizar el juego alcanza con reemplazar `index.html`.

## 🚀 Cómo Ejecutar el Proyecto

**Online (recomendado, también en iPhone):** abrí [rubenmarky.github.io/molino/](https://rubenmarky.github.io/molino/) en cualquier navegador.

**Como app en el celular:**
1. **iPhone y iPad**: en Safari, tocá *Compartir* y elegí *Agregar a pantalla de inicio*.
2. **Android**: en Chrome, menú ⋮ y *Instalar app* o *Agregar a pantalla principal*.
3. Abrí el ícono una vez con internet. Desde ahí funciona sin conexión.

**Offline en computadora:**
1. Descargá el archivo `index.html`.
2. Abrilo con doble clic en cualquier navegador moderno (Chrome, Safari, Edge, Firefox). ¡Funciona completamente sin internet!

> En iPhone los archivos `.html` descargados no se abren con doble clic: usá el enlace online.

## 📝 Historial de Cambios

### Versión 3.0 — 24/12/2026
*   🎨 Nuevo **selector de Tema Visual** con Neón Negro, Madera Clásica y Piedra Medieval, guardado en `localStorage` y aplicado sin parpadeo.
*   ♟️ Fichas, tablero, molinete y contadores redibujados para cada tema: discos de neón, madera torneada y metal con relieve.
*   🪨 Texturas de piedra con filtros SVG, grietas, runas talladas y antorcha que titila.
*   🏷️ Nombres de los bandos en el modo de 2 jugadores según el tema.

### Versión 2.0 — 23/12/2026
*   📱 Versión para iPhone: instalable en la pantalla de inicio, funciona sin conexión y respeta notch, isla dinámica y barra de inicio.
*   🔊 Audio que se activa con el primer toque, se reactiva al volver a la app y no corta la música.
*   💾 La partida en curso se guarda en cada jugada y se retoma al volver.
*   🧭 Aviso en Safari que explica cómo instalar el juego.
*   🧩 Animaciones adaptadas a Safari y respaldo para ventanas en iOS anteriores a 15.4.

### Versión 1.0 — 20/12/2026
*   Lanzamiento inicial: reglas completas del Morabaraba con diagonales, modos contra la PC y 2 jugadores, IA en tres niveles, sonidos sintetizados, marcador con historial y ayuda *¿Cómo jugar?*.
