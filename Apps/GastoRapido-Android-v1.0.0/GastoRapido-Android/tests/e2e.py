"""
Prueba de punta a punta en Chrome con pantalla de celular (Playwright).
Uso:
    python3 -m http.server 8765 --bind 127.0.0.1   (desde la carpeta del proyecto)
    python3 tests/e2e.py [carpeta_capturas]
Las APIs de cotización se simulan para que la prueba no dependa de internet.
"""
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

BASE = 'http://127.0.0.1:8765/'
AQUI = Path(__file__).parent
CAPT = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/gr-capturas')
CAPT.mkdir(parents=True, exist_ok=True)
CHROME = '/usr/bin/google-chrome'

ok_count = 0


def ok(cond, msg):
    global ok_count
    if not cond:
        raise AssertionError(msg)
    ok_count += 1
    print('  ✓', msg)


def simular_apis(ctx):
    def hoy(route):
        route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                      body=json.dumps({'moneda': 'USD', 'casa': 'contadoconliqui', 'nombre': 'Contado con liquidación',
                                       'compra': 1488.5, 'venta': 1502.3, 'fechaActualizacion': '2026-12-18T13:00:00.000Z'}))

    def hist(route):
        m = re.search(r'(\d{4})/(\d{2})/(\d{2})$', route.request.url)
        y, mo, d = m.groups()
        # 12/12 y 13/12 de 2026 son sábado y domingo: sin datos
        if (y, mo, d) in {('2026', '12', '12'), ('2026', '12', '13')}:
            route.fulfill(status=404, headers={'Access-Control-Allow-Origin': '*'}, body='[]')
            return
        route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                      body=json.dumps([{'casa': 'contadoconliqui', 'compra': 1440, 'venta': 1450.0, 'fecha': f'{y}-{mo}-{d}'}]))

    ctx.route('https://dolarapi.com/**', hoy)
    ctx.route('https://api.argentinadatos.com/**', hist)


def gastos_db(page):
    return page.evaluate("""() => new Promise((res) => {
      const r = indexedDB.open('gastorapido');
      r.onsuccess = () => { const q = r.result.transaction('gastos').objectStore('gastos').getAll();
        q.onsuccess = () => { r.result.close(); res(q.result); }; };
    })""")


def teclear(page, txt):
    mapa = {'×': '*', '÷': '/', '−': '-'}
    for ch in txt:
        k = mapa.get(ch, ch)
        page.click(f'.tecla[data-k="{k}"]')


def chip(page, nombre):
    page.click(f'#chips .chip:has-text("{nombre}")')


def exportar(page, selector, destino):
    with page.expect_download(timeout=8000) as d:
        page.click(selector)
        page.wait_for_timeout(350)
        if page.locator('.hoja [data-a="guardar"]').count():
            page.click('.hoja [data-a="guardar"]')
    d.value.save_as(destino)
    return Path(destino)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 393, 'height': 851}, device_scale_factor=2, is_mobile=True,
                            has_touch=True, locale='es-AR', timezone_id='America/Argentina/Buenos_Aires',
                            accept_downloads=True)
        ctx.clock.set_fixed_time('2026-12-18T10:30:00-03:00')
        simular_apis(ctx)
        page = ctx.new_page()
        errores = []
        page.on('pageerror', lambda e: errores.append(str(e)))
        # Los 404 simulados de fin de semana de la API histórica son esperables; cualquier otro 404 es un error.
        page.on('response', lambda r: errores.append(f'404 {r.url}') if r.status == 404 and 'argentinadatos' not in r.url else None)

        print('1) Arranque')
        page.goto(BASE)
        page.wait_for_selector('html[data-listo="1"]')
        expect(page.locator('#fecha-txt')).to_have_text('viernes, 18 de diciembre de 2026')
        expect(page.locator('#usd-txt')).to_have_text('CCL 1.502', timeout=5000)
        ok(page.locator('#chips .chip[data-id]').count() == 5, '5 categorías iniciales')
        page.screenshot(path=str(CAPT / '01-cargar-vacio.png'))

        print('2) Carga con calculadora: 1200+350×2 en Comida')
        teclear(page, '1200+350×2')
        expect(page.locator('#monto-prev')).to_have_text('= $ 1.900,00')
        ok('≈ US$ 1,26' in page.locator('#monto-usd').inner_text(), 'equivalente USD en vivo')
        chip(page, 'Comida')
        page.screenshot(path=str(CAPT / '02-cargar-expresion.png'))
        page.click('#btn-guardar')
        expect(page.locator('.toast.ok')).to_contain_text('$ 1.900,00')
        g = gastos_db(page)
        ok(len(g) == 1 and g[0]['montoCent'] == 190000, 'guardado 1.900,00 en IndexedDB')
        ok(g[0]['cotizCent'] == 150230 and g[0]['usdCent'] == 126, 'cotización CCL 1.502,30 y USD 1,26 guardados')
        ok(page.locator('#monto-txt').inner_text() == '0', 'monto reiniciado tras guardar')

        print('3) Teclado físico + Alt+2 + estado Debe + Enter')
        page.keyboard.type('15000')
        expect(page.locator('#monto-txt')).to_have_text('15.000')
        page.keyboard.press('Alt+2')
        page.click('#seg-estado [data-v="pendiente"]')
        page.fill('#nota', 'Volantes navideños')
        page.press('#nota', 'Enter')
        expect(page.locator('.toast.ok').last).to_contain_text('DEBE')
        g = gastos_db(page)
        nuevo = [x for x in g if x['montoCent'] == 1500000][0]
        ok(nuevo['estado'] == 'pendiente' and nuevo['nota'] == 'Volantes navideños', 'gasto pendiente con nota')

        print('4) Convención argentina: "15.000" y "1500.5" desde teclado físico')
        page.keyboard.type('1500.5')
        expect(page.locator('#monto-txt')).to_have_text('1500.5')
        chip(page, 'Herramientas')
        page.keyboard.press('Enter')
        page.wait_for_timeout(200)
        ok(any(x['montoCent'] == 150050 for x in gastos_db(page)), '1500.5 → $ 1.500,50')

        print('5) Gasto de otro día (CCL histórico, retrocede fin de semana)')
        page.evaluate("""() => { const i = document.querySelector('#fecha-input'); i.value = '2026-12-13';
          i.dispatchEvent(new Event('change', { bubbles: true })); }""")
        expect(page.locator('#fecha-tag')).to_have_text('OTRO DÍA ✕')
        expect(page.locator('#fecha-txt')).to_have_text('domingo, 13 de diciembre de 2026')
        teclear(page, '42000')
        chip(page, 'Transporte')
        page.click('#btn-guardar')
        page.wait_for_timeout(800)
        g13 = [x for x in gastos_db(page) if x['fecha'] == '2026-12-13'][0]
        ok(g13['cotizCent'] == 145000 and not g13['cotizarPendiente'], 'CCL del viernes 11/12 aplicado al domingo 13/12')
        page.click('#fecha-tag')
        expect(page.locator('#fecha-tag')).to_have_text('HOY')

        print('6) Validaciones')
        page.click('#btn-guardar')
        expect(page.locator('.toast.err').last).to_contain_text('Ingresá un monto')
        teclear(page, '5÷0')
        ok('División por cero' in page.locator('#monto-prev').inner_text(), 'error de división por cero visible')
        page.click('.tecla[data-k="C"]')

        print('7) Categorías: crear, color, editar por toque largo, eliminar con reasignación')
        page.click('#chips .chip.mas')
        page.click('.hoja [data-cat-a="nueva"]')
        page.fill('#ec-nombre', 'Insumos')
        page.click('#ec-paleta [data-color="#f5ff3b"]')
        page.click('#ec-ok')
        page.wait_for_timeout(300)
        page.screenshot(path=str(CAPT / '03-gestor-categorias.png'))
        page.go_back()   # botón Atrás de Android cierra la hoja
        page.wait_for_timeout(300)
        ok(page.locator('.hoja').count() == 0, 'Atrás cierra la hoja sin salir de la app')
        ok(page.locator('#chips .chip:has-text("Insumos")').count() == 1, 'categoría Insumos creada')
        page.click('#chips .chip.mas')
        page.click('.hoja [data-cat-a="nueva"]')
        page.fill('#ec-nombre', 'comida')
        page.click('#ec-ok')
        expect(page.locator('#ec-err')).to_contain_text('Ya existe')
        page.go_back(); page.wait_for_timeout(250)
        page.go_back(); page.wait_for_timeout(250)
        teclear(page, '3300')
        chip(page, 'Insumos')
        page.click('#btn-guardar')
        page.wait_for_timeout(200)
        page.dispatch_event('#chips .chip:has-text("Insumos")', 'contextmenu')
        page.wait_for_selector('#ec-borrar')
        page.click('#ec-borrar')
        page.click('#rs-chips .chip:has-text("Otros")')
        page.click('#rs-ok')
        page.wait_for_timeout(500)
        cats_txt = page.locator('#chips').inner_text()
        ok('Insumos' not in cats_txt, 'Insumos eliminada')
        ok(page.locator('.hoja').count() == 0, 'hojas cerradas tras eliminar')

        print('8) Vista MES')
        page.click('.tab[data-tab="mes"]')
        expect(page.locator('#mes-titulo')).to_contain_text('diciembre 2026')
        total = page.locator('.kpi.total .v').inner_text()
        ok(total == '$ 63.700,50', f'total diciembre = {total}')
        page.screenshot(path=str(CAPT / '04-mes-barras.png'), full_page=False)
        page.click('#seg-graf [data-v="dona"]')
        page.wait_for_timeout(300)
        page.locator('#grafico').screenshot(path=str(CAPT / '05-dona.png'))
        page.click('#seg-graf [data-v="barras"]')

        print('9) Filtros, búsqueda y cambio de estado')
        page.click('#grafico [data-cat]:has-text("Publicidad")')
        ok(page.locator('#lista .mov').count() == 1, 'filtro por categoría desde el gráfico')
        page.click('#grafico [data-cat]:has-text("Publicidad")')
        page.fill('#buscar', 'navideno')
        page.wait_for_timeout(300)
        ok(page.locator('#lista .mov').count() == 1, 'búsqueda sin acentos encuentra «navideños»')
        page.fill('#buscar', '')
        page.wait_for_timeout(300)
        page.click('#lista .badge.pendiente')
        expect(page.locator('.toast.ok').last).to_contain_text('pagado')
        pagado = [x for x in gastos_db(page) if x['montoCent'] == 1500000][0]
        ok(pagado['estado'] == 'pagado' and pagado['fechaPago'] == '2026-12-18', 'pendiente → pagado con fecha de pago')

        print('10) Editar un gasto')
        page.click('#lista .mov:has-text("Herramientas")')
        page.fill('#eg-monto', '1600+400')
        expect(page.locator('#eg-prev')).to_have_text('= $ 2.000,00')
        page.screenshot(path=str(CAPT / '06-editar.png'))
        page.click('#eg-ok')
        page.wait_for_timeout(300)
        ok(any(x['montoCent'] == 200000 for x in gastos_db(page)), 'monto editado con expresión')

        print('11) Exportar CSV del mes y PNG')
        csv = exportar(page, '[data-a="csv"]', CAPT / 'GastoRapido_2026-12.csv').read_bytes()
        ok(csv.startswith(b'\xef\xbb\xbf'), 'CSV con BOM UTF-8')
        txt = csv.decode('utf-8-sig')
        ok(txt.split('\r\n')[0] == 'Fecha;Día;Categoría;Nota;Monto_ARS;Cotización_USD;Monto_USD;Estado', 'encabezado exacto')
        ok('13/12/2026;Domingo;Transporte;;42000,00;1450,00;28,97;' in txt, 'fila con coma decimal y cotización')
        png = exportar(page, '[data-a="png"]', CAPT / 'resumen.png').read_bytes()
        ok(png[:8] == b'\x89PNG\r\n\x1a\n' and len(png) > 30000, 'PNG del resumen generado')

        print('12) Ajustes: importar CSV de la PC (sin duplicar)')
        page.click('.tab[data-tab="ajustes"]')
        page.screenshot(path=str(CAPT / '07-ajustes.png'))
        with page.expect_file_chooser() as fc:
            page.click('[data-a="importar"]')
        fc.value.set_files(str(AQUI / 'fixtures' / 'desde_pc.csv'))
        expect(page.locator('.hoja')).to_contain_text('5 gastos nuevos')
        expect(page.locator('.hoja')).to_contain_text('Insumos')
        page.screenshot(path=str(CAPT / '08-importar.png'))
        page.click('.hoja [data-r="si"]')
        expect(page.locator('.toast.ok').last).to_contain_text('Importados 5')
        with page.expect_file_chooser() as fc:
            page.click('[data-a="importar"]')
        fc.value.set_files(str(AQUI / 'fixtures' / 'desde_pc.csv'))
        expect(page.locator('.hoja')).to_contain_text('5 ya estaban')
        page.go_back(); page.wait_for_timeout(250)
        ins = [x for x in gastos_db(page) if x['nota'] == 'Cinta; tornillos y "tarugos"']
        ok(len(ins) == 1 and ins[0]['estado'] == 'pendiente' and ins[0]['usdCent'] == 620, 'fila con ; y comillas importada bien')

        print('13) Resumen de noviembre y pendiente histórico')
        page.click('.tab[data-tab="mes"]')
        page.click('[data-a="mes-ant"]')
        expect(page.locator('#mes-titulo')).to_contain_text('noviembre 2026')
        ok(page.locator('.kpi.total .v').inner_text() == '$ 281.400,50', 'total noviembre importado')
        page.click('[data-a="mes-sig"]')
        page.click('.kpi.pend')
        page.wait_for_timeout(400)
        ok(page.locator('#lista .mov').count() == 2, 'pendientes de todos los meses (2)')
        page.screenshot(path=str(CAPT / '09-pendientes.png'))

        print('14) Respaldo JSON y restauración')
        page.click('.tab[data-tab="ajustes"]')
        resp = exportar(page, '[data-a="respaldo"]', CAPT / 'respaldo.json')
        data = json.loads(resp.read_text('utf-8'))
        n_antes = len(data['gastos'])
        ok(data['app'] == 'GastoRapido' and n_antes == 10, f'respaldo con {n_antes} gastos')
        page.click('[data-a="borrar"]')
        page.fill('#bt-conf', 'borrar')
        page.click('.hoja [data-r="si"]')
        page.wait_for_timeout(400)
        ok(len(gastos_db(page)) == 0, 'borrar todo')
        with page.expect_file_chooser() as fc:
            page.click('[data-a="restaurar"]')
        fc.value.set_files(str(resp))
        page.click('.hoja [data-r="si"]')
        expect(page.locator('.toast.ok').last).to_contain_text('Restaurado')
        ok(len(gastos_db(page)) == n_antes, 'restauración completa')
        page.click('[data-a="copias"]')
        expect(page.locator('.hoja')).to_contain_text('antes de borrar todo')
        page.go_back(); page.wait_for_timeout(250)

        print('15) Sin internet (service worker)')
        page.evaluate('navigator.serviceWorker.ready.then(() => true)')
        page.reload(); page.wait_for_selector('html[data-listo="1"]')
        ok(page.evaluate('!!navigator.serviceWorker.controller'), 'service worker controlando la página')
        ctx.set_offline(True)
        page.reload()
        page.wait_for_selector('html[data-listo="1"]', timeout=8000)
        expect(page.locator('#red')).to_have_text('OFFLINE')
        teclear(page, '999')
        chip(page, 'Otros')
        page.click('#btn-guardar')
        page.wait_for_timeout(300)
        ok(any(x['montoCent'] == 99900 for x in gastos_db(page)), 'gasto guardado sin conexión')
        page.screenshot(path=str(CAPT / '10-offline.png'))
        ctx.set_offline(False)

        print('16) Accesos directos del ícono')
        page.goto(BASE + '?accion=nuevo&estado=pendiente')
        page.wait_for_selector('html[data-listo="1"]')
        expect(page.locator('#seg-estado [data-v="pendiente"]')).to_have_attribute('aria-pressed', 'true')
        ok('accion' not in page.url, 'URL limpia tras aplicar el atajo')
        page.goto(BASE + '?vista=mes')
        page.wait_for_selector('html[data-listo="1"]')
        expect(page.locator('#v-mes')).to_have_class(re.compile('activa'))
        page.go_back()
        page.wait_for_timeout(300)

        print('17) Actualización de la app (nueva versión del service worker)')
        sw = Path(__file__).resolve().parent.parent / 'sw.js'
        original = sw.read_text('utf-8')
        try:
            sw.write_text(original.replace("const VERSION = 'gastorapido-v", "const VERSION = 'gastorapido-test-v", 1), 'utf-8')
            page.goto(BASE)
            page.wait_for_selector('html[data-listo="1"]')
            page.click('.tab[data-tab="ajustes"]')
            page.click('[data-a="actualizar"]')
            expect(page.locator('.toast')).to_contain_text('Hay una versión nueva', timeout=10000)
            with page.expect_navigation(timeout=10000):
                page.click('.toast button:has-text("Actualizar")')
            page.wait_for_selector('html[data-listo="1"]')
            claves = page.evaluate('caches.keys()')
            ok(claves == ['gastorapido-test-v1.0.0'], f'caché nueva activa y la vieja borrada {claves}')
            ok(len(gastos_db(page)) == n_antes + 1, 'los datos sobreviven a la actualización')
        finally:
            sw.write_text(original, 'utf-8')

        ok(not errores, 'sin errores de JavaScript' + ('' if not errores else ': ' + ' | '.join(errores)))
        b.close()
        print(f'\nOK · {ok_count} verificaciones · capturas en {CAPT}')


if __name__ == '__main__':
    main()
