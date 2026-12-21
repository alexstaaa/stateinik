#!/bin/bash
# Проверка на Mac GitHub: ставит приложение из DMG, ждёт запуска, собирает журнал и снимок экрана.
# Всё важное выводится примечаниями к запуску, чтобы результат был виден без входа в GitHub.
set -uo pipefail
OUT="${1:-out}"
APP="/Applications/Статейник.app"
SUPPORT="${HOME}/Library/Application Support/Statejnik"
note() {  # заголовок, уровень; текст из stdin
  local body; body="$(cut -c1-600 | tail -c 60000)"
  body="${body//'%'/%25}"; body="${body//$'\r'/}"; body="${body//$'\n'/%0A}"
  printf '::%s title=%s::%s\n' "$2" "$1" "${body:-пусто}"
}
shot() {
  screencapture -x "${OUT}/$1.png" 2>/dev/null || return 0
  sips -s format jpeg -s formatOptions 45 -Z 900 "${OUT}/$1.png" --out "${TMPDIR:-/tmp}/$1.jpg" >/dev/null 2>&1
  base64 < "${TMPDIR:-/tmp}/$1.jpg" | tr -d '\n' | fold -w 500 | note "shot-$1" notice
}
hdiutil attach "${OUT}"/*.dmg -mountpoint /tmp/stj -nobrowse >/dev/null || exit 1
cp -R "/tmp/stj/Статейник.app" /Applications/
hdiutil detach /tmp/stj >/dev/null
START="$(date '+%Y-%m-%d %H:%M:%S')"
open "${APP}" 2>&1 | note open notice
for _ in $(seq 40); do [ -s "${SUPPORT}/started.txt" ] && break; sleep 1; done
sleep 4
shot start
{
  echo "macOS $(sw_vers -productVersion) $(uname -m)"
  echo "started.txt: $(cat "${SUPPORT}/started.txt" 2>&1)"
  echo "--- процесс"; ps axo pid,stat,etime,command | grep -i "Статейник.app\|osascript" | grep -v grep
  echo "--- log.txt"; cat "${SUPPORT}/log.txt" 2>&1
  echo "--- содержимое"; ls -la "${APP}/Contents" "${APP}/Contents/MacOS" "${APP}/Contents/Resources"
  echo "--- подпись"; codesign -dv "${APP}" 2>&1; codesign --verify --deep "${APP}" 2>&1
  echo "--- отчёты о сбоях"; ls "${HOME}/Library/Logs/DiagnosticReports" /Library/Logs/DiagnosticReports 2>&1
} | note state notice
EXE="$(basename "$(ls "${APP}/Contents/MacOS/"* | head -1)")"
log show --start "${START}" --style compact --predicate "process == \"${EXE}\"" 2>/dev/null | grep -iE "error|exception|fail|script|denied|crash" | head -70 | note syslog notice
for f in "${HOME}"/Library/Logs/DiagnosticReports/*.ips; do [ -f "${f}" ] && head -c 6000 "${f}" | note crash warning; done
[ -s "${SUPPORT}/started.txt" ]
