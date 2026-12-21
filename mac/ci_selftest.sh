#!/bin/bash
# Собирает тестовую копию приложения (с самопроверкой внутри) и гоняет её на настоящей macOS.
set -uo pipefail
OUT="$(mkdir -p "${1:-out}" && cd "${1:-out}" && pwd)"
SUPPORT="${HOME}/Library/Application Support/Statejnik"
LOG="${SUPPORT}/log.txt"
source mac/ci_note.sh
W="$(mktemp -d)"
cp -R . "${W}/src"
cd "${W}/src" || exit 1
python3 - "${OUT}" <<'PY'
import pathlib, sys
sys.path.insert(0, 'mac')
import make_installer
p = pathlib.Path('Статейник.html'); s = p.read_text(encoding='utf-8')
i = s.rindex('</body>')                       # последний: такая же строка есть в коде экспорта в HTML
p.write_text(s[:i] + '<script>\n' + pathlib.Path('mac/ci_selftest.js').read_text(encoding='utf-8') + '</script>\n' + s[i:], encoding='utf-8')
m = pathlib.Path('mac/main.js'); s = m.read_text(encoding='utf-8')
a = "function saveDialog(name) {\n"; assert s.count(a) == 1
m.write_text(s.replace(a, a + "  return $.NSURL.fileURLWithPath($(" + repr(sys.argv[1] + '/') + " + name));\n"), encoding='utf-8')   # без окна: в CI некому нажать кнопку
make_installer.build(pathlib.Path('.'))
PY
rm -f "${LOG}"
bash "Установить Статейник.command" 2>&1 | tail -25 | note "самопроверка: установщик" notice
waitlog() { local i=0; until grep -q "ТЕСТ $1\$" "${LOG}" 2>/dev/null; do i=$((i+1)); [ "${i}" -gt "$2" ] && return 1; sleep 1; done; }
if waitlog клавиши 60; then
  { osascript -e 'tell application id "ru.statejnik.app" to activate' -e 'delay 1' -e 'tell application "System Events" to keystroke " qwe"' -e 'delay 2' -e 'tell application "System Events" to keystroke "z" using command down'; } 2>&1 | note "клавиши" notice
fi
waitlog снимок 60 && sleep 1 && shot editor
waitlog снимок2 30 && sleep 1 && shot preview
waitlog снимок3 60 && sleep 1 && shot after-pdf
waitlog КОНЕЦ 30
osascript -e 'tell application id "ru.statejnik.app" to quit' 2>&1 | note "выход" notice
sleep 7
{
  grep -v "ТЕСТ правка" "${LOG}"
  if pgrep -x droplet >/dev/null; then echo "ТЕСТ FAIL приложение не закрылось"; else echo "ТЕСТ ok   приложение закрылось"; fi
  if grep -lq "записано перед выходом" "${SUPPORT}"/projects/*.json; then echo "ТЕСТ ok   правка перед выходом сохранена"; else echo "ТЕСТ FAIL правка перед выходом потеряна"; fi
  ls -la "${OUT}" "${HOME}/.Trash" "${SUPPORT}" "${SUPPORT}/projects" 2>&1
  echo "--- файлы"; file "${OUT}/test.pdf" "${OUT}/test.docx"
} | tee "${W}/result.txt" | note "самопроверка: итог" notice
# примечание вмещает 4 КБ, поэтому журнал правки идёт частями
grep "ТЕСТ правка" "${LOG}" | cut -c26- | split -l 3 - "${W}/edit."
for f in "${W}"/edit.*; do [ -f "${f}" ] && cut -c1-1300 "${f}" | note "журнал правки ${f##*.}" notice; done
grep "FAIL" "${W}/result.txt" | note "не прошло" warning
[ -s "${OUT}/test.pdf" ] && { sips -s format png "${OUT}/test.pdf" --out "${OUT}/pdf-page.png" >/dev/null 2>&1; shotfile "${OUT}/pdf-page.png" pdf-page; }
crashes
! grep -q "ТЕСТ FAIL" "${W}/result.txt" && grep -q "ТЕСТ КОНЕЦ" "${W}/result.txt"
