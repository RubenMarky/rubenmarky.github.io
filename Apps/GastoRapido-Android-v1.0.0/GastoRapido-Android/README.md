# GastoRápido · Android

Registro ultrarrápido de gastos del negocio para **Android**: es la misma app que la versión de Windows, rehecha como **PWA** (app web instalable). Funciona **100 % sin internet**, guarda los datos **solo en el teléfono** y exporta CSV **idéntico** al de la versión de escritorio.

> También se instala en Windows (Chrome/Edge → «Instalar app») y en cualquier tablet o Chromebook.

---

## 1. Qué hace

| Función | Versión Windows (PySide6) | Versión Android (esta) |
|---|---|---|
| Carga en < 5 s | Atajo global `Ctrl+Shift+G` | Abre directo en el monto con **teclado numérico propio** · atajos al **mantener apretado el ícono** («Nuevo gasto», «Gasto que debo», «Resumen del mes») |
| Monto | Parser argentino + expresiones | **El mismo parser**: `15000`, `15.000`, `1500,5`, `1.234.567,89`, `1200+350×2`. Aritmética exacta (sin errores de coma flotante) |
| USD | Cotización manual o CCL del día | Igual: **CCL venta** de la fecha del gasto (dolarapi.com / argentinadatos.com) o manual. Sin conexión guarda igual y **completa la cotización sola** al volver internet |
| Categorías | 5 iniciales + «+» con color | Igual · reordenar, archivar (conserva historial), eliminar **reasignando** gastos · toque largo en una categoría para editarla |
| Estado de pago | Pagado / Pendiente con fecha de pago | Igual · un toque en **DEBE** lo marca **PAGADO** con la fecha de hoy (con «Deshacer») |
| Panel del mes | Total ARS/USD, comparación, gráfico | Total ARS + USD · **comparación al mismo día** del mes anterior · promedio diario · proyección · **pendiente histórico** · barras o dona (tocar = filtrar) |
| Movimientos | Lista filtrable + buscador | Agrupados por día con subtotal · filtro por categoría y estado · búsqueda sin acentos · editar, **repetir hoy**, eliminar con deshacer |
| Almacenamiento | SQLite local + backup diario | **IndexedDB** local · **copia automática diaria** (30 días) · respaldo completo `.json` · protección contra borrado del sistema |
| Exportación | CSV para Excel + PNG | **Mismo CSV** (UTF-8 con BOM, `;`, coma decimal) · PNG 1080×1350 · en Android se puede **compartir directo** por WhatsApp, Drive o Gmail |
| Importación | — | **Importa el CSV de la PC** sin duplicar (ver §6) |

Columnas del CSV (exactas): `Fecha;Día;Categoría;Nota;Monto_ARS;Cotización_USD;Monto_USD;Estado`

---

## 2. Estructura

```
GastoRapido-Android/
├── index.html              Estructura de la app (una sola página)
├── manifest.webmanifest    Nombre, íconos, colores, accesos directos del ícono
├── sw.js                   Service worker: caché offline y actualizaciones
├── .nojekyll               Para GitHub Pages
├── css/app.css             Tema oscuro cyberpunk, responsive 360–560 px
├── js/
│   ├── app.js              Arranque, pestañas, botón Atrás, conexión, instalación
│   ├── store.js            Estado + persistencia, categorías, importación, respaldos
│   ├── db.js               IndexedDB
│   ├── monto.js            Parser/formato de montos (BigInt exacto)
│   ├── fechas.js           Fechas en español
│   ├── csv.js              Exportar/importar CSV compatible con Excel y con Windows
│   ├── stats.js            Métricas del mes
│   ├── cotizacion.js       Dólar CCL con caché
│   ├── png.js              Imagen del resumen
│   └── ui/                 Vistas: cargar, mes, ajustes, categorías, gasto, usd
├── fonts/                  Orbitron, Rajdhani, JetBrains Mono (licencia OFL)
├── icons/                  Íconos, maskable, accesos directos, capturas
├── tests/                  Pruebas unitarias (Node) y de punta a punta (Playwright)
└── tools/                  Generadores de íconos y capturas
```

Sin frameworks ni compilación: HTML + CSS + JavaScript (módulos ES). Se edita con cualquier editor.

---

## 3. Probarla en la PC

Tiene que servirse por HTTP (no funciona abriendo `index.html` con doble clic):

```bash
cd GastoRapido-Android
python -m http.server 8080
```

Abrí `http://localhost:8080` en Chrome. Con `F12 → Ctrl+Shift+M` se ve como celular.
En PC: escribí el monto con el teclado, `Alt+1…9` elige categoría, `Enter` guarda, `Esc` borra.

---

## 4. Publicarla (GitHub Pages, gratis)

1. En GitHub creá un repositorio público, por ejemplo **`gastorapido`**.
2. Subí **el contenido** de esta carpeta (que `index.html` quede en la raíz del repo). `tests/` y `tools/` son opcionales.
3. *Settings → Pages → Build and deployment → Source: Deploy from a branch → `main` / `/ (root)` → Save*.
4. En 1–2 minutos queda en: **`https://rubenmarky.github.io/gastorapido/`**

Publicar el código no expone ningún dato: los gastos viven solo en cada teléfono.

---

## 5. Instalarla en Android

### Opción A — Desde Chrome (la más simple)
1. Abrí la URL en **Chrome** del celular.
2. Menú ⋮ → **Instalar app** (o el botón **Instalar** que aparece arriba a la derecha).
3. Queda en el cajón de apps con su ícono, pantalla completa y sin barra del navegador. Chrome genera un paquete real (WebAPK).

### Opción B — Archivo APK propio (para pasarlo o subir a Play Store)
1. Entrá a **https://www.pwabuilder.com**, pegá la URL y tocá *Start*.
2. *Package for stores → Android → Generate package*.
   - **Package ID**: `io.github.rubenmarky.gastorapido`
   - **Signing key**: *Create new*.
3. Descargás un `.zip` con:
   - `*.apk` → se instala directo en el celular (*Ajustes → Seguridad → permitir instalar apps desconocidas* para el explorador de archivos o WhatsApp).
   - `*.aab` → para Google Play.
   - `signing.keystore` + `signing-key-info.txt` → **guardalos**: sin ellos no podés publicar actualizaciones del mismo APK.
   - `assetlinks.json` → paso 4.
4. **Quitar la barra de dirección del APK**: el archivo `assetlinks.json` tiene que quedar en la **raíz del dominio**:
   `https://rubenmarky.github.io/.well-known/assetlinks.json`
   - Va en tu repo **`rubenmarky.github.io`** (el del portal), carpeta `.well-known/`.
   - GitHub Pages ignora las carpetas que empiezan con punto. Como tu portal se renderiza desde `README.md`, **no** agregues `.nojekyll` ahí; creá (o editá) `_config.yml` en ese repo con:
     ```yaml
     include: [".well-known"]
     ```
   - Sin este paso el APK funciona igual, solo muestra una barra fina con la URL arriba.

El APK es una «Trusted Web Activity»: carga la app publicada y usa Chrome por debajo. Los datos de la Opción A y la Opción B son **los mismos** si apuntan a la misma URL.

---

## 6. Pasar los gastos de la PC al celular

1. En **GastoRápido Windows** → *Exportar a CSV*.
2. Mandá el `.csv` al celular (WhatsApp a vos mismo, Drive, cable USB, mail).
3. En Android → **Ajustes → Importar CSV de la PC** → elegí el archivo → revisás el resumen → **Importar**.

Detalles:
- **No duplica**: si importás dos veces el mismo archivo, la segunda vez informa «ya estaban cargados». Dos gastos idénticos reales en el mismo día se respetan.
- Crea solas las categorías que falten.
- Acepta el CSV aunque lo hayas abierto y guardado con Excel (UTF-8 o ANSI, `;` o `,`, montos `15000,50` o `15.000,50`, fechas `dd/mm/aaaa`).
- Del celular a la PC: **Ajustes → Exportar todo a CSV** (o *CSV del mes* en la pestaña MES) y abrilo con Excel.

---

## 7. Dónde quedan los datos (importante)

- Se guardan en el almacenamiento del navegador **para esa URL**, en ese teléfono. Funciona sin internet siempre.
- **Se pierden** si borrás los datos de Chrome, desinstalás la app o cambiás de teléfono. Si cambiás la URL de publicación, la URL nueva arranca vacía.
- Protecciones incluidas:
  - **Copia automática diaria** (solo si hubo cambios, guarda 30) + copia antes de restaurar o borrar todo → *Ajustes → Copias automáticas*.
  - **Protección contra borrado**: le pide a Android que no elimine los datos por falta de espacio (se concede casi siempre con la app instalada).
  - **Respaldo completo `.json`** → *Ajustes → Descargar respaldo completo*. Si pasan 30 días sin respaldo, la pestaña MES te lo recuerda.
- Para cambiar de teléfono: respaldo `.json` en el viejo → *Restaurar desde un respaldo* en el nuevo.

---

## 8. Cotización del dólar

- **CCL del día** (por defecto): `https://dolarapi.com/v1/dolares/contadoconliqui` (valor venta). Para gastos de otros días: `https://api.argentinadatos.com/v1/cotizaciones/dolares/contadoconliqui/AAAA/MM/DD`. Si ese día es feriado o fin de semana, usa el último día hábil anterior (hasta 7 días).
- Los valores quedan guardados: sin internet se usa el último conocido y los gastos sin cotizar se completan al reconectar.
- Si alguna de las APIs dejara de responder, pasá a **Cotización manual** desde el botón **USD** de la pantalla de carga.

---

## 9. Publicar una actualización

1. Modificá los archivos.
2. Subí el número de versión en **dos** lugares: `sw.js` → `const VERSION = 'gastorapido-v1.0.1'` y `js/store.js` → `VERSION = '1.0.1'`.
3. Si agregaste un archivo nuevo, sumalo a la lista `ARCHIVOS` de `sw.js`.
4. Subilo a GitHub. Al abrir la app aparece **«Hay una versión nueva · Actualizar»** (o *Ajustes → Buscar actualización*). Los datos no se tocan.

El APK de PWABuilder **no** hay que regenerarlo para cambios de la app: carga siempre la versión publicada.

---

## 10. Pruebas

```bash
node --test tests/*.test.mjs        # 10 pruebas: parser, fechas, CSV, métricas
python -m http.server 8765 --bind 127.0.0.1 &
python tests/e2e.py                 # 34 verificaciones en Chrome con pantalla de celular (Playwright)
```

La prueba de punta a punta recorre: carga con calculadora y teclado físico, convención argentina de montos, CCL histórico con fin de semana, categorías (crear / duplicado / eliminar reasignando), vista del mes, filtros, búsqueda, edición, CSV y PNG, importación sin duplicados, respaldo y restauración, **modo sin internet**, accesos directos, botón Atrás de Android y **actualización de versión** conservando los datos.

---

## 11. Requisitos y licencias

- Android 8+ con Chrome actualizado (o Edge/Samsung Internet recientes). Windows: Chrome o Edge.
- Fuentes Orbitron, Rajdhani y JetBrains Mono bajo SIL Open Font License (`fonts/OFL-LICENSE.txt`).
