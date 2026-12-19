"""
Genera las capturas de la tienda/instalación (manifest «screenshots») con datos de ejemplo.
Uso: servidor en :8765 y  python3 tools/capturas.py
"""
import json
import random
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = 'http://127.0.0.1:8765/'
RAIZ = Path(__file__).resolve().parent.parent
random.seed(7)

EJEMPLOS = {
    'Herramientas': ['Mechas para concreto', 'Disco de corte', 'Pinza amperométrica', 'Llave francesa'],
    'Publicidad': ['Volantes', 'Instagram ads', 'Cartel vinilo', 'Imanes heladera'],
    'Transporte': ['Nafta', 'Flete', 'Remis a proveedor', 'Peaje'],
    'Comida': ['Almuerzo', 'Café con cliente', 'Gaseosas equipo', 'Medialunas'],
    'Otros': ['Fotocopias', 'Cadeteria', 'Recarga celular'],
}
RANGOS = {'Herramientas': (8000, 95000), 'Publicidad': (12000, 70000), 'Transporte': (4000, 38000),
          'Comida': (2500, 18000), 'Otros': (1500, 12000)}


def csv_demo():
    filas = ['Fecha;Día;Categoría;Nota;Monto_ARS;Cotización_USD;Monto_USD;Estado']
    for mes, dias in (('11', 30), ('12', 17)):
        for d in range(1, dias + 1):
            for _ in range(random.choice([0, 1, 1, 2])):
                cat = random.choice(list(EJEMPLOS))
                lo, hi = RANGOS[cat]
                monto = round(random.uniform(lo, hi), -2)
                cot = 1420 + int(mes) * 3 + d
                est = random.choice(['Pagado', 'Pagado', '', 'Pendiente']) if cat != 'Comida' else 'Pagado'
                filas.append(f'{d:02d}/{mes}/2026;;{cat};{random.choice(EJEMPLOS[cat])};{int(monto)},00;{cot},00;;{est}')
    return '\ufeff' + '\r\n'.join(filas) + '\r\n'


def main():
    tmp = Path(tempfile.mkdtemp()) / 'demo.csv'
    tmp.write_text(csv_demo(), encoding='utf-8')
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 360, 'height': 780}, device_scale_factor=3, is_mobile=True,
                            has_touch=True, locale='es-AR', timezone_id='America/Argentina/Buenos_Aires')
        ctx.clock.set_fixed_time('2026-12-18T10:30:00-03:00')
        ctx.route('https://dolarapi.com/**', lambda r: r.fulfill(
            status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
            body=json.dumps({'venta': 1502.3, 'compra': 1488.5, 'fechaActualizacion': '2026-12-18T13:00:00Z'})))
        ctx.route('https://api.argentinadatos.com/**', lambda r: r.fulfill(status=404, body='[]'))
        page = ctx.new_page()
        page.goto(BASE)
        page.wait_for_selector('html[data-listo="1"]')
        page.click('.tab[data-tab="ajustes"]')
        with page.expect_file_chooser() as fc:
            page.click('[data-a="importar"]')
        fc.value.set_files(str(tmp))
        page.click('.hoja [data-r="si"]')
        page.wait_for_timeout(5200)  # que se vayan los avisos

        page.click('.tab[data-tab="cargar"]')
        for k in '18500':
            page.click(f'.tecla[data-k="{k}"]')
        page.click('#chips .chip:has-text("Comida")')
        page.fill('#nota', 'Almuerzo con proveedor')
        page.locator('#nota').blur()
        page.wait_for_timeout(300)
        page.screenshot(path=str(RAIZ / 'icons' / 'captura-cargar.png'))

        page.click('.tab[data-tab="mes"]')
        page.wait_for_timeout(600)
        page.screenshot(path=str(RAIZ / 'icons' / 'captura-mes.png'))
        page.locator('#v-mes').evaluate('el => el.scrollTo(0, 520)')
        page.wait_for_timeout(300)
        page.screenshot(path='/tmp/captura-mes-lista.png')
        b.close()
    print('Capturas listas')


if __name__ == '__main__':
    main()
