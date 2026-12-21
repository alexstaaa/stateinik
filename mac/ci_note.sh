# Общие функции проверки: примечания к запуску видны без входа в GitHub
note() {  # заголовок, уровень; текст из stdin
  local body; body="$(cut -c1-1300 | tail -c 60000)"
  body="${body//'%'/%25}"; body="${body//$'\r'/}"; body="${body//$'\n'/%0A}"
  printf '::%s title=%s::%s\n' "$2" "$1" "${body:-пусто}"
}
shot() {
  screencapture -x "${OUT}/$1.png" 2>/dev/null || return 0
  shotfile "${OUT}/$1.png" "$1"
}
shotfile() {  # картинка уменьшается, пока не влезет в одно примечание (64 КБ)
  local q
  for q in 50 35 20 10; do
    sips -s format jpeg -s formatOptions "${q}" -Z 1100 "$1" --out "/tmp/$2.jpg" >/dev/null 2>&1
    [ "$(wc -c < "/tmp/$2.jpg")" -lt 43000 ] && break
  done
  base64 < "/tmp/$2.jpg" | tr -d '\n' | fold -w 500 | note "shot-$2" notice
}
crashes() {
  local f
  for f in "${HOME}"/Library/Logs/DiagnosticReports/*.ips; do [ -f "${f}" ] && { head -c 6000 "${f}"; echo; } | note crash warning; done
  log show --last 3m --style compact --predicate 'process == "droplet" OR process == "applet"' 2>/dev/null | grep -A3 -iE "uncaught|exception|TypeError|denied" | head -60 | note syslog notice
}
