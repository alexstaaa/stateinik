# Файлы для самопроверки: таблица .xlsx со сжатием, CSV из русского Excel, картинка, текст для Word.
import pathlib, struct, sys, zipfile, zlib
d = pathlib.Path(sys.argv[1]); (d / 'saved').mkdir(parents=True, exist_ok=True)
X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
P = 'http://schemas.openxmlformats.org/package/2006/'
strings = ['Группа', 'Число', 'Опыт', 'Контроль']
with zipfile.ZipFile(d / 'table.xlsx', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('[Content_Types].xml', f'{X}<Types xmlns="{P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>')
    z.writestr('_rels/.rels', f'{X}<Relationships xmlns="{P}relationships"><Relationship Id="rId1" Type="{R}/officeDocument" Target="xl/workbook.xml"/></Relationships>')
    z.writestr('xl/workbook.xml', f'{X}<workbook xmlns="{M}" xmlns:r="{R}"><sheets><sheet name="Лист1" sheetId="1" r:id="rId1"/></sheets></workbook>')
    z.writestr('xl/_rels/workbook.xml.rels', f'{X}<Relationships xmlns="{P}relationships"><Relationship Id="rId1" Type="{R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="{R}/sharedStrings" Target="sharedStrings.xml"/></Relationships>')
    z.writestr('xl/sharedStrings.xml', f'{X}<sst xmlns="{M}">' + ''.join(f'<si><t>{s}</t></si>' for s in strings) + '</sst>')
    z.writestr('xl/worksheets/sheet1.xml', f'{X}<worksheet xmlns="{M}"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>12.5</v></c></row><row r="3"><c r="A3" t="s"><v>3</v></c><c r="B3"><v>7</v></c></row></sheetData></worksheet>')
(d / 'table.csv').write_bytes('Группа;Число\r\nОпыт;3,5\r\n'.encode('cp1251'))
w, h = 300, 200
chunk = lambda t, b: struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t + b))
(d / 'pic.png').write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
                            + chunk(b'IDAT', zlib.compress((b'\0' + b'\xc0\x60\x20' * w) * h)) + chunk(b'IEND', b''))
(d / 'word.html').write_text('''<html><head><meta charset="utf-8"></head><body>
<p align="center"><b>Проверка загрузки статьи из файла Word</b></p><p>Иванов И.И.</p>
<p><b>Аннотация.</b> Короткая аннотация.</p><p><b>Ключевые слова:</b> один, два, три</p>
<p><b>Введение</b></p><p>Текст введения со ссылкой [1] и ещё одной [2].</p>
<p><b>Материалы и методы</b></p><p>Текст методов.</p><p><b>Заключение</b></p><p>Текст заключения.</p>
<p><b>Список литературы</b></p><p>1. Иванов И.И. Первая работа // Журнал. – 2020. – № 1. – С. 1–5.</p>
<p>2. Петров П.П. Вторая работа // Журнал. – 2021. – № 2. – С. 6–9.</p></body></html>''', encoding='utf-8')
