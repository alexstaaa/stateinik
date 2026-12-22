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
  B="${APP}/Contents/MacOS/$(plutil -extract CFBundleExecutable raw -o - "${APP}/Contents/Info.plist")"
  echo "отметки: $(lipo -archs "${B}"); $(xcrun vtool -arch arm64 -show-build "${B}" | awk '$1=="minos"||$1=="sdk"' | tr '\n' ' ' | tr -s ' '); Info.plist $(plutil -extract LSMinimumSystemVersion raw -o - "${APP}/Contents/Info.plist")"
  echo "started.txt: $(cat "${SUPPORT}/started.txt" 2>&1)"
  echo "--- процесс"; ps axo pid,stat,etime,command | grep -i "Статейник.app\|osascript" | grep -v grep
  echo "--- log.txt"; cat "${SUPPORT}/log.txt" 2>&1
  echo "--- подпись"; codesign -dv "${APP}" 2>&1; codesign --verify --deep "${APP}" 2>&1
} | note state notice
crashes
B="${APP}/Contents/MacOS/$(plutil -extract CFBundleExecutable raw -o - "${APP}/Contents/Info.plist")"
MINOS="$(xcrun vtool -arch arm64 -show-build "${B}" | awk '$1=="minos"{print $2; exit}')"
[ "${MINOS}" = "11.0" ] || { echo "нужна отметка 11.0, а стоит ${MINOS}" | note "наименьшая macOS" warning; exit 1; }
[ -s "${SUPPORT}/started.txt" ]
