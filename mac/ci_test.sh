#!/bin/bash
# Проверка на Mac GitHub: ставит приложение из DMG, ждёт запуска, собирает журнал и снимок экрана.
# Всё важное выводится примечаниями к запуску, чтобы результат был виден без входа в GitHub.
set -uo pipefail
OUT="${1:-out}"
APP="/Applications/Статейник.app"
SUPPORT="${HOME}/Library/Application Support/Statejnik"
source mac/ci_note.sh
hdiutil attach "${OUT}"/*.dmg -mountpoint /tmp/stj -nobrowse >/dev/null || exit 1
cp -R "/tmp/stj/Статейник.app" /Applications/
hdiutil detach /tmp/stj >/dev/null
open "${APP}" 2>&1 | note open notice
for _ in $(seq 40); do [ -s "${SUPPORT}/started.txt" ] && break; sleep 1; done
sleep 4
shot start
{
  echo "macOS $(sw_vers -productVersion) $(uname -m)"
  echo "started.txt: $(cat "${SUPPORT}/started.txt" 2>&1)"
  echo "--- процесс"; ps axo pid,stat,etime,command | grep -i "Статейник.app\|osascript" | grep -v grep
  echo "--- log.txt"; cat "${SUPPORT}/log.txt" 2>&1
  echo "--- подпись"; codesign -dv "${APP}" 2>&1; codesign --verify --deep "${APP}" 2>&1
} | note state notice
crashes
[ -s "${SUPPORT}/started.txt" ]
