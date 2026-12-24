# 🎮 Tatetí Premium (Tic-Tac-Toe · Neón, Madera y Piedra)

Un videojuego moderno, elegante y minimalista de Tatetí (Tres en Raya) con **tres temas visuales intercambiables** (Neón Negro, Madera Clásica y Piedra Medieval), sonido sintetizado en tiempo real, inteligencia artificial avanzada y una interfaz **optimizada para iPhone y celulares**.

Este proyecto está construido en un **único archivo standalone (`Tateti.html`)**: el motor de interfaz, la tipografía y todas las texturas van embebidos dentro del mismo archivo, así que es 100% autoportante, funciona offline y no depende de librerías, imágenes ni conexiones externas.

🔗 **Jugar online:** [rubenmarky.github.io/juegos/TaTeTi/Tateti.html](https://rubenmarky.github.io/juegos/TaTeTi/Tateti.html)

## ✨ Características Principales

*   **🎨 Selector de Tema Visual**: En la pantalla inicial (debajo de *Modo de juego*) se elige entre tres temas, con las mismas paletas y texturas que mi juego del [Molino de 12 fichas](https://rubenmarky.github.io/molino/). El tema cambia toda la interfaz: fondo, tarjetas, botones, tablero, fichas, temporizador, cartel final, confeti y hasta el color de la barra del navegador.
    *   **Neón Negro** *(por defecto)*: Fondo negro puro (`#000000`), tarjetas en negro carbón (`#0a0a0c`), grilla con degradado azul → violeta y fichas **X en cian eléctrico** y **O en magenta neón**, todas con brillo `drop-shadow`.
    *   **Madera Clásica**: Tablero de roble barnizado con líneas grabadas, hecho **únicamente con degradados CSS y sombras internas** (vetas y nudos incluidos). Fichas talladas: **X en madera clara** y **O en madera oscura**, con veta y bisel.
    *   **Piedra Medieval**: Roca tallada y muro de sillares generados con **filtros SVG (`feTurbulence` + iluminación difusa)** combinados con degradados en gris pizarra, grilla cincelada y brillo de antorcha que titila. Fichas con relieve metálico: **X de bronce** y **O de hierro**.
    *   El tema elegido se guarda en `localStorage` y se aplica al abrir el juego, sin parpadeo.
*   **Ecosistema de Tableros Dinámicos**: Tres modalidades con grillas dibujadas en SVG, que mantienen el grosor de línea proporcional a cada casilla:
    *   **Clásico (3x3)**: Victoria con 3 en línea.
    *   **Avanzado (4x4)**: Victoria con 4 en línea.
    *   **Experto (5x5)**: Victoria con 4 en línea.
*   **Inteligencia Artificial Avanzada (Vs CPU)**: 
    *   *Fácil*: Movimientos mayormente aleatorios.
    *   *Normal*: Heurística básica de ataque y bloqueo.
    *   *Difícil*: Algoritmo Minimax matemático (imbatible) en 3x3, y una heurística optimizada basada en puntuación de líneas para tableros grandes (4x4/5x5), garantizando jugadas inteligentes en menos de 500ms y sin lag.
*   **Modo de Juego Relámpago (Blitz)**: Activa un temporizador extremo de 5 segundos por turno con una barra de progreso (en los colores del tema) que se consume en tiempo real y alertas de sonido.
*   **Sonidos Sintetizados (Web Audio API)**: Genera efectos de audio limpios (blips de movimiento con tonos diferenciados por símbolo, alertas de tiempo, fanfarria de victoria y tono de empate) mediante software nativo del navegador, sin cargar archivos de audio. En iPhone el audio se activa con el primer toque, se reactiva al volver a la app y respeta el modo silencio.
*   **Feedback de Impacto Visual (Juice)**:
    *   Fichas X y O dibujadas en SVG (sombra, cuerpo, veta y brillo) con animación de aparición.
    *   Indicador de turno activo mediante pulsos de luz; cuando juega la CPU muestra *"CPU pensando…"* sin mover el tablero.
    *   Contadores del marcador con animación de escala (*pop*) al sumar puntos, en el color del símbolo de cada jugador.
    *   Dibujo animado mediante SVG de la línea ganadora exacta sobre el tablero (neón, dorada o de brasa según el tema).
    *   Efecto de atenuación en escala de grises del tablero en caso de empate.
    *   Explosión dinámica de confeti con gravedad realista (neón, astillas de madera o chispas según el tema) que se auto-limpia del DOM para cuidar la memoria.
*   **Perfil y Persistencia Local**: Almacenamiento automatizado mediante `localStorage` que resguarda el nombre del jugador, sus récords (Victorias, Empates, Derrotas) clasificados por cada tamaño de tablero y el tema visual elegido. *"Cambiar de Jugador / Resetear"* borra el perfil y los récords, pero conserva el tema.

## 📱 Optimizado para iPhone y Celulares

*   **El tablero entra completo en pantalla**: su tamaño se ajusta al alto visible (`100dvh`), así en un iPhone SE se ven a la vez el turno, el marcador y el tablero, sin scroll.
*   **Sin zoom inesperado**: los campos de nombre usan letra de 16 px (Safari hace zoom con menos) y se desactivó el zoom por doble toque (`touch-action: manipulation`).
*   **Toques limpios**: sin destello gris al tocar ni menú contextual al mantener apretada una casilla.
*   **Vuelve arriba al empezar**: al tocar *Jugar* o *Menú* la pantalla se acomoda al inicio.
*   **Instalable en la pantalla de inicio**: ícono propio (`apple-touch-icon.png`, 180×180), nombre *Tatetí* y modo pantalla completa. Desde Safari: *Compartir → Agregar a inicio*. Instalado así, iOS no borra los récords por inactividad.
*   **Compatibilidad**: los recursos embebidos van sin comprimir para no depender de funciones recientes del navegador; está pensado para iPhone con iOS 15.4 o superior y para cualquier navegador moderno de computadora o Android.

## 🛠️ Tecnologías Utilizadas

*   **HTML5**: Estructura semántica, contenedores de vistas y capas de superposición (Overlays).
*   **CSS3**: Variables nativas por tema, degradados en capas (vetas de madera), sombras internas, `background-blend-mode`, filtros de brillo (`box-shadow`/`drop-shadow`), animaciones, unidades `dvh` y CSS Grid (`aspect-ratio: 1/1`).
*   **SVG**: Grilla del tablero, fichas X/O con degradados metálicos y de madera, línea ganadora animada y texturas de piedra generadas con `feTurbulence`, `feDiffuseLighting` y `feColorMatrix`.
*   **JavaScript (ES6+)**: Motores de juego, lógica de turnos, algoritmos de IA, persistencia de datos y renderizado con React 18 (embebido en el archivo).
*   **Web Audio API**: Síntesis de ondas de audio en tiempo real para efectos de sonido.

## 🚀 Cómo Ejecutar el Proyecto

**Online (recomendado, también en iPhone):** abre [rubenmarky.github.io/juegos/TaTeTi/Tateti.html](https://rubenmarky.github.io/juegos/TaTeTi/Tateti.html) en cualquier navegador. En iPhone puedes agregarlo a la pantalla de inicio para usarlo como una app.

**Offline en computadora:**
1. Descarga el archivo `Tateti.html`.
2. Haz doble clic sobre el archivo para abrirlo en cualquier navegador web moderno (Chrome, Safari, Edge, Firefox). ¡Funciona completamente sin internet!

> En iPhone los archivos `.html` descargados no se abren con doble clic: usa el enlace online.

## 📝 Historial de Cambios

### Versión 2.0 — 24/12/2026
*   🎨 Nuevo **selector de Tema Visual** con Neón Negro, Madera Clásica y Piedra Medieval (paletas y texturas compartidas con el Molino), guardado en `localStorage`.
*   ✏️ Fichas X/O y grilla del tablero redibujadas en SVG para cada tema; la grilla pasó de casillas separadas a líneas.
*   📱 Correcciones para iPhone: tablero ajustado al alto de pantalla, campos sin zoom, sin zoom por doble toque, vuelta arriba al empezar, audio que se activa y reactiva con el toque, ícono y nombre para la pantalla de inicio.
*   🧩 Recursos embebidos sin comprimir: el juego ya no queda en blanco en iPhone con iOS anterior a 16.4.
*   🤖 *"CPU pensando…"* pasó al indicador de turno, así el tablero no salta cuando juega la CPU.
*   🏷️ La pestaña del navegador muestra *Tatetí* (antes decía *Bundled Page*).

### Versión 1.0
*   Lanzamiento inicial: estética neumórfica oscura con acentos neón, tableros 3x3/4x4/5x5, IA en tres niveles, modo Relámpago, sonidos sintetizados, confeti y récords locales.
