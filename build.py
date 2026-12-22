"""Собирает Статейник.html из src/, затем установщик и архив для Mac.
Запуск: python build.py            (нужен только Python 3, без пакетов)
"""
import os, pathlib, sys
sys.stdout.reconfigure(encoding='utf-8')      # консоль Windows без этого не печатает кириллицу
ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / 'src'
CSP = ("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; "
       "connect-src https://api.crossref.org https://eutils.ncbi.nlm.nih.gov https://api.openalex.org https://doaj.org; base-uri 'none'; form-action 'none'")


def read(p):
    return p.read_text(encoding='utf-8').replace('\r\n', '\n')


def build_html():
    js = '\n'.join(read(f) for f in sorted(SRC.glob('*.js')))
    if '</script' in js.lower():
        sys.exit('в коде есть </script')
    if '(?<!' in js or '(?<=' in js:
        sys.exit('просмотр назад в регулярном выражении: Safari до 16.4 не запустит программу')
    html = f'''<!DOCTYPE html>
<html lang="ru" data-skin="glass">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="{CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Статейник</title>
<style>
{read(SRC / 'style.css')}{read(SRC / 'glass.css')}</style>
</head>
<body>
{read(SRC / 'body.html')}
<script>
'use strict';
{js}</script>
</body>
</html>
'''
    out = ROOT / 'Статейник.html'
    out.write_text(html, encoding='utf-8', newline='\n')
    print(out.name, os.path.getsize(out))


if __name__ == '__main__':
    build_html()
    if (ROOT / 'mac' / 'make_installer.py').exists() and '--html' not in sys.argv:
        sys.path.insert(0, str(ROOT / 'mac'))
        import make_installer
        make_installer.build(ROOT)
