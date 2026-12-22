"""Собирает «Установить Статейник.command» (установщик одним файлом: внутри в base64 лежат программа,
оболочка mac/main.js и значок mac/icon.png) и архив «Статейник для Mac.zip».
Обычно запускается из build.py; отдельно: python mac/make_installer.py
"""
import base64, os, pathlib, re, sys, textwrap, time, zipfile

TEMPLATE = r'''#!/bin/bash
# Установщик «Статейника» @@VERSION@@ для macOS 11 и новее, всё в одном файле.
# Собирает приложение средствами самой macOS (osacompile, sips, iconutil, codesign),
# кладёт его в «Программы» и запускает. Xcode, интернет и пароль администратора не нужны.
# С ключом --dmg ничего не устанавливает, а собирает образ диска для раздачи:
#   bash "Установить Статейник.command" --dmg [папка]      (без папки — на Рабочий стол)
# Имена переменных везде в фигурных скобках: bash 3.2 на Mac иначе склеивает их с русскими буквами.
set -uo pipefail

NAME="Статейник"
VERSION="@@VERSION@@"
APPID="ru.statejnik.app"
SUPPORT="${HOME}/Library/Application Support/Statejnik"
MARK="${SUPPORT}/started.txt"
LOG="${SUPPORT}/log.txt"
TMP=""
MODE="install"
if [ "${1:-}" = "--dmg" ]; then MODE="dmg"; OUTDIR="${2:-${HOME}/Desktop}"; fi

say() { printf '%s\n' "$*"; }
cleanup() { if [ -n "${TMP}" ] && [ -d "${TMP}" ]; then rm -rf "${TMP}"; fi; }
trap cleanup EXIT
unb64() { if base64 -D </dev/null >/dev/null 2>&1; then base64 -D; else base64 -d; fi; }

# Запасной вариант: та же программа в браузере
fallback() {
  if [ -s "${TMP}/app.html" ] && mkdir -p "${SUPPORT}" && cp "${TMP}/app.html" "${SUPPORT}/${NAME}.html"; then
    say ""
    say "Открываю ту же программу в браузере, работать можно уже сейчас."
    say "Файл: ${SUPPORT}/${NAME}.html"
    open "${SUPPORT}/${NAME}.html" || true
  fi
}
fail() {
  say ""
  say "ОШИБКА: $*"
  if [ "${MODE}" = "dmg" ]; then say "Образ не собран. Скопируйте весь текст этого окна и пришлите его."; exit 1; fi
  say "Приложение не установлено. Скопируйте весь текст этого окна и пришлите его."
  fallback
  exit 1
}

if [ "${MODE}" = "dmg" ]; then say "=== Сборка образа «${NAME}» ${VERSION} ==="; else say "=== Установка «${NAME}» ${VERSION} ==="; fi
OSVER="$(sw_vers -productVersion 2>/dev/null || true)"
say "macOS ${OSVER}, процессор $(uname -m)"
MAJOR="${OSVER%%.*}"
[ "${MAJOR:-0}" -ge 11 ] 2>/dev/null || { say "Нужна macOS 11 (Big Sur) или новее."; exit 1; }

TMP="$(mktemp -d)" || { say "Не удалось создать временную папку."; exit 1; }
APP="${TMP}/Statejnik.app"

say "1/6 Распаковываю файлы…"
unb64 > "${TMP}/app.html" <<'__APP_HTML__'
@@HTML@@
__APP_HTML__
unb64 > "${TMP}/main.js" <<'__MAIN_JS__'
@@MAIN@@
__MAIN_JS__
unb64 > "${TMP}/icon.png" <<'__ICON_PNG__'
@@ICON@@
__ICON_PNG__
for f in app.html:@@HTML_SIZE@@ main.js:@@MAIN_SIZE@@ icon.png:@@ICON_SIZE@@; do
  got="$(wc -c < "${TMP}/${f%%:*}" | tr -d ' ')"
  [ "${got}" = "${f##*:}" ] || fail "файл ${f%%:*} распакован не полностью (${got} из ${f##*:} байт). Скачайте архив заново."
done

say "2/6 Собираю приложение…"
osacompile -l JavaScript -s -o "${APP}" "${TMP}/main.js" || fail "osacompile не смог собрать приложение."
RES="${APP}/Contents/Resources"
PL="${APP}/Contents/Info.plist"
[ -d "${RES}" ] && [ -f "${PL}" ] || fail "osacompile собрал приложение не полностью."

say "3/6 Копирую программу и значок…"
cp "${TMP}/app.html" "${RES}/app.html" || fail "не удалось скопировать программу."
ICONSET="${TMP}/icon.iconset"
mkdir "${ICONSET}"
for s in 16 32 128 256 512; do
  d=$((s * 2))
  sips -z "${s}" "${s}" "${TMP}/icon.png" --out "${ICONSET}/icon_${s}x${s}.png" >/dev/null 2>&1
  sips -z "${d}" "${d}" "${TMP}/icon.png" --out "${ICONSET}/icon_${s}x${s}@2x.png" >/dev/null 2>&1
done
HAVEICON=0
if iconutil -c icns "${ICONSET}" -o "${RES}/statejnik.icns" 2>/dev/null; then HAVEICON=1; else say "   значок не собран, будет стандартный"; fi

say "4/6 Записываю сведения о приложении…"
setpl() { plutil -replace "$1" "$2" "$3" "${PL}" || say "   не записано поле $1"; }
setpl CFBundleName -string "${NAME}"
setpl CFBundleDisplayName -string "${NAME}"
setpl CFBundleIdentifier -string "${APPID}"
setpl CFBundleShortVersionString -string "${VERSION}"
setpl CFBundleVersion -string "${VERSION}"
setpl CFBundleDevelopmentRegion -string "ru"
setpl NSLocalNetworkUsageDescription -string "Нужно только для печати: так macOS находит принтеры в вашей сети. Без разрешения всё остальное работает."
setpl NSHighResolutionCapable -bool YES
setpl LSMinimumSystemVersion -string "11.0"
plutil -remove LSMinimumSystemVersionByArchitecture "${PL}" >/dev/null 2>&1 || true
setpl LSApplicationCategoryType -string "public.app-category.productivity"
setpl CFBundleDocumentTypes -json '[{"CFBundleTypeName":"Проект Статейника","CFBundleTypeRole":"Editor","LSHandlerRank":"Alternate","CFBundleTypeExtensions":["stj","json"]},{"CFBundleTypeName":"Документ Word","CFBundleTypeRole":"Viewer","LSHandlerRank":"Alternate","CFBundleTypeExtensions":["docx"]}]'
if [ "${HAVEICON}" = 1 ]; then
  setpl CFBundleIconFile -string "statejnik"
  plutil -remove CFBundleIconName "${PL}" >/dev/null 2>&1 || true
fi

# osacompile помечает запускающий файл версией той macOS, где идёт сборка. Для образа снижаем отметку до 11.0:
# сам файл использует только две давние функции CoreServices. SDK остаётся прежним, от него зависит вид окон.
if [ "${MODE}" = "dmg" ] && xcrun -f vtool >/dev/null 2>&1; then
  BIN="${APP}/Contents/MacOS/$(plutil -extract CFBundleExecutable raw -o - "${PL}")"
  SDK="$(xcrun vtool -arch arm64 -show-build "${BIN}" 2>/dev/null | awk '$1=="sdk"{print $2; exit}')"
  if [ -n "${SDK}" ] && xcrun vtool -arch arm64 -set-build-version macos 11.0 "${SDK}" -replace -output "${TMP}/bin" "${BIN}" 2>/dev/null && [ -s "${TMP}/bin" ]; then
    cat "${TMP}/bin" > "${BIN}"
    say "   наименьшая macOS: 11.0 (SDK ${SDK}), процессоры: $(lipo -archs "${BIN}" 2>/dev/null)"
  else
    say "   отметка о наименьшей macOS не изменена"
  fi
fi

say "5/6 Подписываю локальной подписью этого Mac…"
xattr -cr "${APP}" 2>/dev/null || true
if ! SIGNOUT="$(codesign --force --deep --sign - "${APP}" 2>&1)"; then say "   подписать не удалось: ${SIGNOUT}"; fi

if [ "${MODE}" = "dmg" ]; then
  say "6/6 Собираю образ диска…"
  codesign --verify --deep "${APP}" || fail "у приложения неверная подпись, такой образ macOS не откроет."
  mkdir -p "${OUTDIR}" || fail "нет доступа к папке ${OUTDIR}."
  STAGE="${TMP}/stage"
  DMG="${OUTDIR}/Statejnik-${VERSION}.dmg"
  mkdir "${STAGE}" && cp -R "${APP}" "${STAGE}/${NAME}.app" && ln -s /Applications "${STAGE}/Программы" || fail "не удалось подготовить содержимое образа."
  cat > "${STAGE}/Если macOS не открывает.txt" <<'__DMG_TXT__'
Перетащите «Статейник» на папку «Программы» и откройте его оттуда.

Программа не из App Store и без платного сертификата Apple, поэтому в первый раз macOS
её не пустит.

macOS 15 и 26: нажмите «Готово», затем Системные настройки → Конфиденциальность
и безопасность → внизу «Всё равно открыть».
macOS 11–14: щёлкните по программе правой кнопкой → «Открыть» → ещё раз «Открыть».

Дальше программа открывается как обычно.

Если macOS пишет, что программа повреждена, выполните в Терминале:
xattr -cr "/Applications/Статейник.app"
__DMG_TXT__
  i=0
  # hdiutil иногда отвечает «Resource busy», помогает повтор
  until hdiutil create -volname "${NAME}" -srcfolder "${STAGE}" -fs HFS+ -format UDZO -ov "${DMG}" >"${TMP}/hdiutil.log" 2>&1; do
    i=$((i + 1))
    if [ "${i}" -ge 4 ]; then cat "${TMP}/hdiutil.log"; fail "hdiutil не смог собрать образ."; fi
    sleep 3
  done
  hdiutil verify "${DMG}" >/dev/null 2>&1 || fail "образ собран с ошибкой."
  say ""
  say "Готово: ${DMG}"
  exit 0
fi

# Закрыть работающую старую версию: сначала вежливо, она при этом сохраняет проекты
# (спрашиваем по идентификатору: pgrep на Mac не находит процессы с русским именем в пути)
running() { [ "$(osascript -e "application id \"${APPID}\" is running" 2>/dev/null)" = "true" ]; }
if running; then
  say "   закрываю запущенный «${NAME}»…"
  osascript -e "tell application id \"${APPID}\" to quit" >/dev/null 2>&1 || true
  i=0
  while running && [ "${i}" -lt 15 ]; do sleep 1; i=$((i + 1)); done
  running && fail "«${NAME}» ещё открыт. Закройте его (⌘Q) и запустите установщик снова."
fi

# Прежнее приложение отодвигается и удаляется, только когда новое встало на место
place() {
  local dest="$1" old="${TMP}/old.app"
  mkdir -p "${dest}" 2>/dev/null || return 1
  [ -w "${dest}" ] || return 1
  if [ -e "${dest}/${NAME}.app" ]; then mv "${dest}/${NAME}.app" "${old}" 2>/dev/null || return 1; fi
  if cp -R "${APP}" "${dest}/${NAME}.app" 2>/dev/null; then return 0; fi
  [ -e "${old}" ] && [ ! -e "${dest}/${NAME}.app" ] && mv "${old}" "${dest}/${NAME}.app"
  return 1
}
say "6/6 Устанавливаю…"
DEST="/Applications"
if ! place "${DEST}"; then
  DEST="${HOME}/Applications"
  place "${DEST}" || fail "не удалось записать приложение ни в /Applications, ни в ${DEST}."
fi
xattr -cr "${DEST}/${NAME}.app" 2>/dev/null || true
touch "${DEST}/${NAME}.app" 2>/dev/null || true
say "   ${DEST}/${NAME}.app"

say ""
say "Проверяю запуск…"
rm -f "${MARK}"
OPENOUT="$(open "${DEST}/${NAME}.app" 2>&1)" || say "   ${OPENOUT}"
i=0
while [ ! -s "${MARK}" ] && [ "${i}" -lt 30 ]; do sleep 1; i=$((i + 1)); done
if [ -s "${MARK}" ]; then
  say "Готово: «${NAME}» $(cat "${MARK}") установлен и запустился."
  say "Проекты хранятся в папке: ${SUPPORT}/projects"
  say "Окно Терминала можно закрыть."
  exit 0
fi

say ""
say "Приложение установлено, но за 30 секунд не сообщило о запуске."
say "Если окно «${NAME}» всё же открылось и работает, ничего делать не нужно."
say "Если macOS его не пустила: Системные настройки → Конфиденциальность и безопасность → «Всё равно открыть»."
say "Если окно пустое или не появилось, скопируйте весь текст отсюда и пришлите:"
say "--- журнал ---"
if [ -s "${LOG}" ]; then tail -n 30 "${LOG}"; else say "(журнала нет)"; fi
running && say "(процесс приложения работает)" || say "(процесс приложения не работает)"
codesign --verify --deep "${DEST}/${NAME}.app" 2>&1 || true
say "--------------"
fallback
exit 1
'''


def data(path):
    d = path.read_bytes()
    return d if path.suffix == '.png' else d.replace(b'\r\n', b'\n')


def build(root):
    root = pathlib.Path(root)
    files = {'HTML': data(root / 'Статейник.html'), 'MAIN': data(root / 'mac/main.js'), 'ICON': data(root / 'mac/icon.png')}
    version = re.search(r"VERSION='([^']+)'", files['HTML'].decode('utf-8')).group(1)
    out = TEMPLATE.replace('@@VERSION@@', version)
    for k, d in files.items():
        out = out.replace(f'@@{k}_SIZE@@', str(len(d)))
        out = out.replace(f'@@{k}@@', '\n'.join(textwrap.wrap(base64.b64encode(d).decode(), 76)))
    code = re.sub(r"<<'(__\w+__)'\n.*?\n\1\n", '\n', out, flags=re.S)
    bad = re.findall(r'\$[A-Za-z_]\w*[^\x00-\x7f]', code)
    if bad or '@@' in code:
        sys.exit(f'ошибка в шаблоне установщика: {bad}')
    dst = root / 'Установить Статейник.command'
    dst.write_text(out, encoding='utf-8', newline='\n')
    print(dst.name, dst.stat().st_size)

    z = root / 'Статейник для Mac.zip'
    now = time.localtime()[:6]
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as zf:
        for name, mode in (('Установить Статейник.command', 0o755), ('Статейник.html', 0o644), ('Как установить на Mac.txt', 0o644)):
            info = zipfile.ZipInfo('Статейник для Mac/' + name, now)
            info.create_system = 3                          # Unix: только так macOS учтёт право на запуск
            info.external_attr = (0o100000 | mode) << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            zf.writestr(info, data(root / name))
    print(z.name, z.stat().st_size)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    build(pathlib.Path(__file__).resolve().parent.parent)
