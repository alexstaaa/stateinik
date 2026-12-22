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
p.write_text(s[:i] + '<script>\n' + pathlib.Path('mac/ci_selftest2.js').read_text(encoding='utf-8') + pathlib.Path('mac/ci_selftest.js').read_text(encoding='utf-8') + '</script>\n' + s[i:], encoding='utf-8')
m = pathlib.Path('mac/main.js'); s = m.read_text(encoding='utf-8')
a = "function saveDialog(name) {\n"; assert s.count(a) == 1
m.write_text(s.replace(a, a + "  if (!/^Окно/.test(name)) return $.NSURL.fileURLWithPath($(" + repr(sys.argv[1] + '/') + " + name));\n"), encoding='utf-8')   # без окна, кроме файлов «Окно…»: там кнопки нажимает этот сценарий
make_installer.build(pathlib.Path('.'))
PY
D=/tmp/stjtest
rm -rf /tmp/stjtest
python3 mac/ci_fixtures.py "${D}"
textutil -convert docx "${D}/word.html" -output "${D}/word.docx" 2>&1 | note "word.docx" notice
cat > "${W}/menu.applescript" <<'AS'
on run argv
  tell application "System Events" to tell (first process whose bundle identifier is "ru.statejnik.app")
    set frontmost to true
    delay 0.5
    click menu item (item 2 of argv) of menu 1 of menu bar item (item 1 of argv) of menu bar 1
  end tell
end run
AS
cat > "${W}/go.applescript" <<'AS'
on run argv
  tell application "System Events"
    -- первое окно выбора после входа в систему открывается долго
    tell (first process whose bundle identifier is "ru.statejnik.app")
      repeat 60 times
        if (count of windows) > 1 then exit repeat
        delay 0.5
      end repeat
      log "windows: " & (count of windows)
    end tell
    delay 1.5
    keystroke "g" using {command down, shift down}
    delay 2
    keystroke (item 1 of argv)
    delay 1.5
    key code 36
    delay 2
  end tell
end run
AS
cat > "${W}/cancelprint.applescript" <<'AS'
tell application "System Events" to tell (first process whose bundle identifier is "ru.statejnik.app")
  repeat 40 times
    if exists sheet 1 of window 1 then exit repeat
    delay 0.5
  end repeat
  delay 3
  log "sheets: " & (count of sheets of window 1) & ", windows: " & (count of windows)
  set seen to ""
  set cancelButton to missing value
  try
    set els to entire contents of sheet 1 of window 1
    repeat with e in els
      try
        if (role of e) is "AXButton" then
          set seen to seen & (name of e as text) & "; "
          if (name of e as text) is in {"Cancel", "Отменить", "Отмена"} then set cancelButton to contents of e
        end if
      end try
    end repeat
  on error m
    log "содержимое окна: " & m
  end try
  log "кнопки: " & seen
  repeat with k from 1 to 6
    if not (exists sheet 1 of window 1) then return "окно закрыто, нажатий: " & (k - 1)
    if (k mod 2) is 1 and cancelButton is not missing value then
      try
        click cancelButton
        log "нажата кнопка отмены"
      on error m
        log "кнопка отмены: " & m
      end try
    else
      set frontmost to true
      key code 53
      log "нажат esc"
    end if
    delay 4
  end repeat
  if exists sheet 1 of window 1 then return "окно печати НЕ закрылось"
  return "окно закрыто, нажатий: 6"
end tell
AS
key() { osascript -e "tell application \"System Events\" to key code $1"; }
# выполняет просьбы «ДЕЛО …» из журнала, пока не появится КОНЕЦ
helper() {
  local done=0 idle=0 total line what arg n=0
  while [ "${idle}" -lt 170 ]; do
    grep "ТЕСТ ДЕЛО " "${LOG}" 2>/dev/null | sed 's/^.*ТЕСТ ДЕЛО //' > "${W}/jobs.txt"
    total="$(wc -l < "${W}/jobs.txt" | tr -d ' ')"
    if [ "${total}" -le "${done}" ]; then
      grep -q "ТЕСТ КОНЕЦ\$" "${LOG}" && return 0
      idle=$((idle+1)); sleep 1; continue
    fi
    done=$((done+1)); idle=0
    line="$(sed -n "${done}p" "${W}/jobs.txt")"; what="${line%% *}"; arg="${line#* }"
    echo "> ${line}"
    case "${what}" in
      меню) osascript "${W}/menu.applescript" "${arg%%|*}" "${arg#*|}" ;;
      окно) n=$((n+1)); osascript "${W}/go.applescript" "${arg}"; shot "panel${n}" >/dev/null; key 36 ;;
      esc) osascript -e 'tell application "System Events" to tell (first process whose bundle identifier is "ru.statejnik.app") to repeat 60 times' -e 'if (count of windows) > 1 then exit repeat' -e 'delay 0.5' -e 'end repeat'; sleep 1; key 53 ;;
      отмена) osascript "${W}/cancelprint.applescript" ;;
      файл) open -b ru.statejnik.app "${arg}" ;;
      снимок) shot "${arg}" >/dev/null ;;
      картинка)
        osascript -l JavaScript -e 'ObjC.import("AppKit"); var b=$.NSPasteboard.generalPasteboard; b.clearContents; b.setDataForType($.NSData.dataWithContentsOfFile("/tmp/stjtest/pic.png"), "public.png")'
        osascript -e 'tell application id "ru.statejnik.app" to activate' -e 'delay 1' -e 'tell application "System Events" to keystroke "v" using command down' ;;
    esac
  done
  return 1
}
rm -f "${LOG}"
bash "Установить Статейник.command" 2>&1 | tail -25 | note "самопроверка: установщик" notice
waitlog() { local i=0; until grep -q "ТЕСТ $1\$" "${LOG}" 2>/dev/null; do i=$((i+1)); [ "${i}" -gt "$2" ] && return 1; sleep 1; done; }
if waitlog клавиши 60; then
  { osascript -e 'tell application id "ru.statejnik.app" to activate' -e 'delay 1' -e 'tell application "System Events" to keystroke " qwe"' -e 'delay 2' -e 'tell application "System Events" to keystroke "z" using command down'; } 2>&1 | note "клавиши" notice
fi
waitlog снимок 60 && sleep 1 && shot editor
waitlog снимок2 30 && sleep 1 && shot preview
waitlog снимок3 60 && sleep 1 && shot after-pdf
cp "${OUT}/test.docx" "${D}/own.docx"
( i=0; until ls "${OUT}"/*.stj.json >/dev/null 2>&1 || [ "${i}" -gt 120 ]; do i=$((i+1)); sleep 0.5; done; cp "${OUT}"/*.stj.json "${D}/proj.stj.json" ) &
helper 2>&1 | note "нажатия" notice
osascript -e 'tell application id "ru.statejnik.app" to quit' 2>&1 | note "выход" notice
sleep 7
if pgrep -x droplet >/dev/null; then CLOSED=no; else CLOSED=yes; fi
open -b ru.statejnik.app; waitlog КОНЕЦ2 40; sleep 1; shot second-start
osascript -e 'tell application id "ru.statejnik.app" to quit' >/dev/null 2>&1; sleep 3
{
  grep -vE "ТЕСТ (правка|ДЕЛО)" "${LOG}" | cut -c12-19,25-
  if [ "${CLOSED}" = no ]; then echo "ТЕСТ FAIL приложение не закрылось"; else echo "ТЕСТ ok   приложение закрылось"; fi
  if grep -lq "записано перед выходом" "${SUPPORT}"/projects/*.json; then echo "ТЕСТ ok   правка перед выходом сохранена"; else echo "ТЕСТ FAIL правка перед выходом потеряна"; fi
  for f in "Окно сохранения.docx" "Окно сохранения.pdf"; do if [ -s "${D}/saved/${f}" ]; then echo "ТЕСТ ok   в выбранной папке: ${f}"; else echo "ТЕСТ FAIL нет файла ${f}"; fi; done
  file "${D}"/saved/* "${OUT}/test.pdf"
} > "${W}/result.txt"
cat "${W}/result.txt"
grep "ТЕСТ" "${W}/result.txt" | cut -c1-200 | split -l 22 - "${W}/part."
for f in "${W}"/part.*; do note "итог ${f##*.}" notice < "${f}"; done
# примечание вмещает 4 КБ, поэтому журнал правки идёт частями
grep "ТЕСТ правка" "${LOG}" | cut -c26- | split -l 3 - "${W}/edit."
for f in "${W}"/edit.*; do [ -f "${f}" ] && cut -c1-1300 "${f}" | note "журнал правки ${f##*.}" notice; done
grep "FAIL" "${W}/result.txt" | note "не прошло" warning
cp "${LOG}" "${OUT}/log.txt"; cp -R "${D}/saved" "${OUT}/" 2>/dev/null
[ -s "${OUT}/test.pdf" ] && { sips -s format png "${OUT}/test.pdf" --out "${OUT}/pdf-page.png" >/dev/null 2>&1; }
crashes
! grep -q "ТЕСТ FAIL" "${W}/result.txt" && grep -q "ТЕСТ КОНЕЦ2" "${W}/result.txt"
