#!/usr/bin/env python3
"""Собирает веб-часть «Патинъ» в один HTML-файл для пробы в браузере.

Запуск:  python3 tools/build-standalone.py
Итог:    dist/patin-demo.html  (шрифты, стили и скрипты встроены, сеть не нужна)
"""
import base64
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
WEB = ROOT / 'web'
OUT = ROOT / 'dist' / 'patin-demo.html'

SCRIPTS = ['vendor/jsbarcode.min.js', 'vendor/anthropic-sdk.min.js', 'js/core.js', 'js/ui.js', 'js/domain.js',
           'js/screens-main.js', 'js/screens-items.js', 'js/screens-deals.js', 'js/screens-admin.js',
           'js/docs.js', 'js/ai.js', '../tools/demo.js', 'js/main.js']


def css_with_fonts(path):
    text = path.read_text(encoding='utf-8')

    def inline(m):
        f = (path.parent / m.group(1)).resolve()
        return 'url(data:font/woff2;base64,' + base64.b64encode(f.read_bytes()).decode() + ')'

    return re.sub(r'url\(["\']?([^)"\']+\.woff2)["\']?\)', inline, text)


def script(rel):
    code = (WEB / rel).read_text(encoding='utf-8')
    assert '<!--' not in code, rel + ': последовательность <!-- ломает встроенный скрипт'
    return '<script>\n' + code.replace('</script', '<\\/script') + '\n</script>'


def main():
    html = (WEB / 'index.html').read_text(encoding='utf-8')
    # в одном файле всё встроено, поэтому политика разрешает только встроенное и запросы ИИ-помощника
    html, n = re.subn(r'<meta http-equiv="Content-Security-Policy"[^>]*>',
                      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; '
                      'style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; frame-src \'self\' about: blob:; '
                      'connect-src https://api.anthropic.com; object-src \'none\'; base-uri \'none\'; form-action \'none\'">', html)
    assert n == 1
    html = html.replace('<title>Патинъ CRM</title>', '<title>Патинъ CRM — пробная версия</title>')
    styles = '<style>\n' + css_with_fonts(WEB / 'css/fonts.css') + '\n' + (WEB / 'css/app.css').read_text(encoding='utf-8') + '\n</style>'
    html, n = re.subn(r'<link rel="stylesheet" href="css/fonts.css">\s*<link rel="stylesheet" href="css/app.css">', lambda m: styles, html)
    assert n == 1
    html, n = re.subn(r'(<script src="[^"]+"></script>\s*)+', lambda m: '\n'.join(script(s) for s in SCRIPTS) + '\n', html)
    assert n == 1 and 'src="' not in html.split('<body>')[1].split('<script>')[0]
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(html, encoding='utf-8')
    print(OUT, round(OUT.stat().st_size / 1024), 'КБ')


if __name__ == '__main__':
    main()
