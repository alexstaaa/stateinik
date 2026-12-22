// Статейник 2 — оболочка приложения для macOS 11 и новее.
// JavaScript for Automation (JXA) + Cocoa/WebKit. Установщик собирает из этого файла приложение
// командой osacompile -s, поэтому Xcode не нужен.
// Окно с WKWebView показывает app.html из ресурсов приложения. Страница шлёт сюда JSON
// {cmd, _rid, …} через window.webkit.messageHandlers.stj, ответ уходит в window.__stjReply(_rid, данные).

ObjC.import('Cocoa');
ObjC.import('WebKit');
ObjC.import('stdlib');

var G = { inbox: [], printing: null };        // держим ссылки на объекты, чтобы их не собрал сборщик мусора
var HOME = ObjC.unwrap($.NSHomeDirectory());
var DIR = HOME + '/Library/Application Support/Statejnik';
var PDIR = DIR + '/projects';                 // <id>.json — проекты
var HDIR = DIR + '/history';                  // <id>/<время>.json — прежние версии
var LOG = DIR + '/log.txt';
var MARK = DIR + '/started.txt';              // по этому файлу установщик узнаёт, что программа ожила
var FM = $.NSFileManager.defaultManager;
var UTF8 = 4;
var CM = 28.3465;                             // пунктов в сантиметре

/* ---------- файлы ---------- */
function isNil(o) { if (!o) return true; try { return !!o.isNil(); } catch (e) { return false; } }
function mkdir(path) { FM.createDirectoryAtPathWithIntermediateDirectoriesAttributesError($(path), true, $(), null); }
function exists(path) { return !!FM.fileExistsAtPath($(path)); }
function readText(path) {
  var s = $.NSString.stringWithContentsOfFileEncodingError($(path), UTF8, null);
  var t = isNil(s) ? null : ObjC.unwrap(s);
  return typeof t === 'string' ? t : null;
}
function writeText(path, text) { return !!$(text).writeToFileAtomicallyEncodingError($(path), true, UTF8, null); }
function listDir(path) {
  var arr = FM.contentsOfDirectoryAtPathError($(path), null), out = [];
  if (isNil(arr)) return out;
  for (var i = 0, n = Number(arr.count); i < n; i++) out.push(ObjC.unwrap(arr.objectAtIndex(i)));
  return out;
}
function fileSize(path) {
  var a = FM.attributesOfItemAtPathError($(path), null);
  return isNil(a) ? 0 : Number(ObjC.unwrap(a.objectForKey($('NSFileSize')))) || 0;
}
function trash(path) { return !!FM.trashItemAtURLResultingItemURLError($.NSURL.fileURLWithPath($(path)), null, null); }
function rmFile(path) { return !!FM.removeItemAtPathError($(path), null); }
function sid(id) { return String(id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || 'unnamed'; }
function sts(ts) { return String(ts || '').replace(/\D/g, '').slice(0, 20) || '0'; }
function log(text) {
  try {
    mkdir(DIR);
    var old = readText(LOG) || '';
    writeText(LOG, (old + new Date().toISOString() + '  ' + text + '\n').slice(-100000));
  } catch (e) {}
}

/* ---------- проекты ---------- */
function listProjects() {
  mkdir(PDIR);
  return listDir(PDIR).filter(function (n) { return /^[^.].*\.json$/.test(n); }).map(function (n) {
    var t = readText(PDIR + '/' + n);
    if (t === null) log('не читается файл проекта ' + n);
    return t || '';                           // пустая строка — страница посчитает файл повреждённым и скажет об этом
  });
}
function putProject(id, json) {
  mkdir(PDIR);
  return writeText(PDIR + '/' + sid(id) + '.json', json) || { error: 'файл не записан, проверьте место на диске' };
}
// В Корзину кладём файл с понятным именем: его можно вернуть через «Открыть файл проекта…».
function trashProject(id, name) {
  var src = PDIR + '/' + sid(id) + '.json', hist = HDIR + '/' + sid(id);
  if (exists(src)) {
    var json = readText(src), ok = false;
    if (json) {
      var nice = DIR + '/' + (String(name || 'проект').replace(/[\/:\x00-\x1f]/g, '') || 'проект') + '.stj.json';
      if (writeText(nice, '{"format":"statejnik","version":2,"project":' + json + '}')) {
        ok = trash(nice);
        if (!ok) rmFile(nice);
      }
    }
    if (ok) { if (!rmFile(src)) return { error: 'файл проекта занят' }; }
    else if (!trash(src)) return { error: 'не удалось переместить файл в Корзину' };
  }
  if (exists(hist)) trash(hist);
  return true;
}
function snapList(id) {
  var d = HDIR + '/' + sid(id);
  return listDir(d).filter(function (n) { return /^\d+\.json$/.test(n); }).map(function (n) {
    return { ts: Number(n.slice(0, -5)), size: fileSize(d + '/' + n) };
  });
}
function snapPut(id, ts, json) {
  var d = HDIR + '/' + sid(id);
  mkdir(d);
  return writeText(d + '/' + sts(ts) + '.json', json);
}

/* ---------- окна открытия и сохранения ---------- */
function saveDialog(name) {
  var panel = $.NSSavePanel.savePanel;
  panel.nameFieldStringValue = $(name);
  panel.canCreateDirectories = true;
  return Number(panel.runModal) === 1 ? panel.URL : null;
}
function saveFile(name, b64) {
  var url = saveDialog(name);
  if (!url) return 'cancel';
  var data = $.NSData.alloc.initWithBase64EncodedStringOptions($(b64), 0);
  if (isNil(data)) return 'ошибка данных';
  return data.writeToURLAtomically(url, true) ? 'saved' : 'файл не записан';
}
function readB64(url) {
  var d = $.NSData.dataWithContentsOfURL(url);
  return isNil(d) ? null : { name: ObjC.unwrap(url.lastPathComponent), b64: ObjC.unwrap(d.base64EncodedStringWithOptions(0)) };
}
function openDialog(types, multiple) {
  var panel = $.NSOpenPanel.openPanel;
  panel.allowsMultipleSelection = !!multiple;
  panel.canChooseDirectories = false;
  panel.canChooseFiles = true;
  if (types && types.length) panel.allowedFileTypes = $(types);
  if (Number(panel.runModal) !== 1) return [];
  var urls = panel.URLs, out = [];
  for (var i = 0, n = Number(urls.count); i < n; i++) {
    var f = readB64(urls.objectAtIndex(i));
    if (f) out.push(f);
  }
  return out;
}

// картинка из буфера обмена в PNG; null — картинки там нет
function clipImage() {
  var pb = $.NSPasteboard.generalPasteboard, d = pb.dataForType($('public.png'));
  if (isNil(d)) {
    var img = $.NSImage.alloc.initWithPasteboard(pb);
    if (isNil(img)) return null;
    var rep = $.NSBitmapImageRep.imageRepWithData(img.TIFFRepresentation);
    if (isNil(rep)) return null;
    d = rep.representationUsingTypeProperties(4, $.NSDictionary.dictionary);
    if (isNil(d)) return null;
  }
  return { b64: ObjC.unwrap(d.base64EncodedStringWithOptions(0)) };
}

/* ---------- печать и PDF ---------- */
// file — путь, если нужен PDF без окна печати; иначе показываем окно печати macOS
function startPrint(rid, margins, file, viaPanel) {
  var m = (margins && margins.length === 4 ? margins : [2, 2, 2, 2]).map(function (x) { return (Number(x) || 2) * CM; });
  var info = $.NSPrintInfo.sharedPrintInfo.copy;
  info.paperSize = $.NSMakeSize(595.28, 841.89);            // A4
  info.topMargin = m[0]; info.rightMargin = m[1]; info.bottomMargin = m[2]; info.leftMargin = m[3];
  info.horizontalPagination = 1;                            // по ширине страницы
  info.verticalPagination = 0;
  info.verticallyCentered = false;
  info.horizontallyCentered = false;
  if (file) {
    info.jobDisposition = $('NSPrintSaveJob');
    info.dictionary.setObjectForKey($.NSURL.fileURLWithPath($(file)), $('NSJobSavingURL'));
  }
  var op = G.wv.printOperationWithPrintInfo(info);
  op.showsPrintPanel = !file;
  op.showsProgressPanel = true;
  // без размера у печатаемого вида WebKit выдаёт пустые страницы
  try { op.view.frame = $.NSMakeRect(0, 0, 595.28, 841.89); } catch (e) { log('print view: ' + e); }
  G.printing = { rid: rid, margins: margins, file: file, viaPanel: !!viaPanel, op: op, info: info };
  op.runOperationModalForWindowDelegateDidRunSelectorContextInfo(G.win, G.ctl, 'printOperationDidRun:success:contextInfo:', null);
}
// текст в готовом PDF: true — есть, false — пусто, null — проверить нечем
function pdfHasText(file) {
  try {
    ObjC.import('Quartz');
    var doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath($(file)));
    if (isNil(doc)) return false;
    var s = doc.string;
    return !isNil(s) && String(ObjC.unwrap(s)).trim().length > 0;
  } catch (e) { log('проверка PDF: ' + e); return null; }
}
function printDone(success) {
  var p = G.printing;
  G.printing = null;
  if (!p) return;
  if (!p.file) { reply(p.rid, p.viaPanel ? 'panel' : success ? 'ok' : 'cancel'); return; }
  if (success && exists(p.file) && pdfHasText(p.file) !== false) { reply(p.rid, 'saved'); return; }
  log('PDF напрямую не получился, показываю окно печати');
  G.retry = p;                                              // второй раз — через окно печати, но уже после закрытия первого
  $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(0.4, G.ctl, 'printRetry:', null, false);
}
function pdf(rid, name, margins) {
  var url = saveDialog(name);
  if (!url) { reply(rid, 'cancel'); return; }
  startPrint(rid, margins, ObjC.unwrap(url.path));
}

/* ---------- связь со страницей ---------- */
// обработчик обязателен: null мост JXA превращает в «пустой блок», и macOS роняет приложение при его вызове
function noop() {}
function js(code) { G.wv.evaluateJavaScriptCompletionHandler($(code), noop); }
function reply(id, data) {
  if (id === undefined || id === null) return;
  js('window.__stjReply&&window.__stjReply(' + JSON.stringify(id) + ',' + JSON.stringify(data === undefined ? null : data) + ')');
}
function sendInbox() {
  if (!G.ready || !G.inbox.length) return;
  var list = [];
  G.inbox.splice(0).forEach(function (path) {
    var f = readB64($.NSURL.fileURLWithPath($(path)));
    if (f) list.push(f); else log('не удалось открыть ' + path);
  });
  if (list.length) js('window.__stjOpen&&window.__stjOpen(' + JSON.stringify(list) + ')');
}
function onMessage(json) {
  var m, r = null;
  try { m = JSON.parse(json); } catch (e) { return; }
  try {
    switch (m.cmd) {
      case 'list':     r = listProjects(); break;
      case 'put':      r = putProject(m.id, m.json); break;
      case 'del':      r = trashProject(m.id, m.name); break;
      case 'metaGet':  r = readText(DIR + '/meta.json') || '{}'; break;
      case 'metaSet':  mkdir(DIR); r = writeText(DIR + '/meta.json', m.json); break;
      case 'snapPut':  r = snapPut(m.id, m.ts, m.json); break;
      case 'snapList': r = snapList(m.id); break;
      case 'snapGet':  r = readText(HDIR + '/' + sid(m.id) + '/' + sts(m.ts) + '.json'); break;
      case 'snapDel':  r = rmFile(HDIR + '/' + sid(m.id) + '/' + sts(m.ts) + '.json'); break;
      case 'save':     r = saveFile(m.name, m.b64); break;
      case 'open':     r = openDialog(m.types, m.multiple); break;
      case 'clipImage': r = clipImage(); break;
      case 'print':    startPrint(m._rid, m.margins, null); return;      // ответ придёт из printDone
      case 'pdf':      pdf(m._rid, m.name, m.margins); return;
      case 'reveal':   reveal(); r = true; break;
      case 'openUrl':
        if (/^https?:\/\//i.test(m.url)) $.NSWorkspace.sharedWorkspace.openURL($.NSURL.URLWithString($(m.url)));
        break;
      case 'log':      log(m.text); break;
      case 'theme':    paintWindow(!!m.dark); break;
      case 'dirty':    G.dirty = Number(m.n) || 0; break;
      case 'ready':
        G.ready = true;
        mkdir(DIR);
        writeText(MARK, String(m.version) + '\n');
        sendInbox();
        break;
      case 'quitHold': stopTimer(); break;
      case 'quitCancel': stopTimer(); G.quitting = false; break;
      case 'quitNow':  finish(); return;
      default:         r = { error: 'неизвестная команда ' + m.cmd };
    }
  } catch (e) {
    r = { error: String(e) };
    log(m.cmd + ': ' + e);
    if (m.cmd === 'print' || m.cmd === 'pdf') G.printing = null;
  }
  reply(m._rid, r);
}
function reveal() {
  mkdir(PDIR);
  $.NSWorkspace.sharedWorkspace.openURL($.NSURL.fileURLWithPath($(PDIR)));
}

/* ---------- выход ---------- */
// Просим страницу дописать несохранённое. Если она не ответит за 4 секунды, выходим сами.
function requestQuit() {
  if (!G.wv || !G.ready) { finish(); return; }
  if (G.quitting) return;
  G.quitting = true;
  G.timer = $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(4, G.ctl, 'forceQuit:', null, false);
  js('window.__stjQuit?window.__stjQuit():window.webkit.messageHandlers.stj.postMessage(JSON.stringify({cmd:"quitNow"}))');
}
function stopTimer() { if (G.timer) { G.timer.invalidate; G.timer = null; } }
function finish() {
  stopTimer();
  G.canQuit = true;
  if (G.win) G.win.saveFrameUsingName($('StatejnikMain'));
  // запасной выход, если terminate: по какой-то причине не сработает
  $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(2, G.ctl, 'hardExit:', null, false);
  $.NSApplication.sharedApplication.terminate(null);
}

/* ---------- цвет строки заголовка под оформление страницы ---------- */
function paintWindow(dark) {
  G.win.appearance = $.NSAppearance.appearanceNamed($(dark ? 'NSAppearanceNameDarkAqua' : 'NSAppearanceNameAqua'));
  G.win.backgroundColor = dark ? $.NSColor.colorWithSRGBRedGreenBlueAlpha(0.15, 0.19, 0.24, 1) : $.NSColor.colorWithSRGBRedGreenBlueAlpha(0.93, 0.95, 0.97, 1);
  G.win.titlebarAppearsTransparent = true;
}

/* ---------- масштаб ---------- */
function zoom(step) {
  var z = step === 0 ? 1 : Math.min(2, Math.max(0.6, Math.round((Number(G.wv.pageZoom) + step) * 10) / 10));
  G.wv.pageZoom = z;
  $.NSUserDefaults.standardUserDefaults.setDoubleForKey(z, $('StatejnikZoom'));
}

/* ---------- класс для обратных вызовов Cocoa ---------- */
function guard(name, f) { return function (a, b, c) { try { return f(a, b, c); } catch (e) { log(name + ': ' + e); } }; }
var CTL = {
  name: 'StjController',
  superclass: 'NSObject',
  protocols: ['WKScriptMessageHandler', 'WKNavigationDelegate', 'NSWindowDelegate'],
  methods: {
    'userContentController:didReceiveScriptMessage:': {
      types: ['void', ['id', 'id']],
      implementation: guard('message', function (ucc, msg) { onMessage(ObjC.unwrap(msg.body)); })
    },
    // процесс страницы упал (нехватка памяти): показываем её заново, проекты лежат в файлах
    'webViewWebContentProcessDidTerminate:': {
      types: ['void', ['id']],
      implementation: guard('reload', function () { log('процесс страницы завершился, перезагружаю'); G.ready = false; G.quitting = false; loadPage(); })
    },
    'windowShouldClose:': {
      types: ['bool', ['id']],
      implementation: function () { try { requestQuit(); } catch (e) { log('close: ' + e); } return false; }
    },
    'printOperationDidRun:success:contextInfo:': {
      types: ['void', ['id', 'bool', 'void *']],
      implementation: guard('print', function (op, ok) { printDone(!!ok); })
    },
    'printRetry:': {
      types: ['void', ['id']],
      implementation: guard('print', function () { var p = G.retry; G.retry = null; if (p) startPrint(p.rid, p.margins, null, true); })
    },
    'menuAct:': {
      types: ['void', ['id']],
      implementation: guard('menu', function (sender) {
        js('window.__stjMenu&&window.__stjMenu(' + JSON.stringify(ObjC.unwrap(sender.representedObject)) + ')');
      })
    },
    'zoomIn:': { types: ['void', ['id']], implementation: guard('zoom', function () { zoom(0.1); }) },
    'zoomOut:': { types: ['void', ['id']], implementation: guard('zoom', function () { zoom(-0.1); }) },
    'zoomReset:': { types: ['void', ['id']], implementation: guard('zoom', function () { zoom(0); }) },
    'revealProjects:': { types: ['void', ['id']], implementation: guard('reveal', function () { reveal(); }) },
    'quitRequest:': { types: ['void', ['id']], implementation: guard('quit', function () { requestQuit(); }) },
    'forceQuit:': { types: ['void', ['id']], implementation: guard('quit', function () { G.timer = null; log('страница не ответила при выходе'); finish(); }) },
    'hardExit:': { types: ['void', ['id']], implementation: function () { $.exit(0); } }
  }
};
try { ObjC.registerSubclass(CTL); }
catch (e) {                                   // если система не нашла описание протокола, методы работают и без него
  log('класс: ' + e);
  delete CTL.protocols;
  CTL.name = 'StjController2';
  ObjC.registerSubclass(CTL);
}

/* ---------- меню ---------- */
function item(title, action, key, target) {
  var it = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($(title), action, $(key || ''));
  if (target) it.target = target;
  return it;
}
function act(title, name, key) {              // пункт, который выполняет сама страница
  var it = item(title, 'menuAct:', key, G.ctl);
  it.representedObject = $(name);
  return it;
}
function buildMenu() {
  var bar = $.NSMenu.alloc.init;
  function add(title, items) {
    var top = $.NSMenuItem.alloc.init, menu = $.NSMenu.alloc.initWithTitle($(title));
    top.title = $(title);
    items.forEach(function (i) { menu.addItem(i || $.NSMenuItem.separatorItem); });
    top.submenu = menu;
    bar.addItem(top);
  }
  add('Статейник', [
    item('О программе «Статейник»', 'orderFrontStandardAboutPanel:'), null,
    act('Настройки…', 'settings', ','), null,
    item('Скрыть «Статейник»', 'hide:', 'h'),
    item('Скрыть остальные', 'hideOtherApplications:'),
    item('Показать все', 'unhideAllApplications:'), null,
    item('Завершить «Статейник»', 'quitRequest:', 'q', G.ctl)
  ]);
  add('Файл', [
    act('Новая рукопись', 'newProject', 'n'),
    act('Проекты…', 'showStart', 'O'),
    act('Открыть файл проекта…', 'stImport', 'o'),
    act('Загрузить статью из Word…', 'importDocx'), null,
    act('Сохранить', 'save', 's'),
    act('Переименовать…', 'rename'),
    act('История версий…', 'history'),
    act('Закрыть вкладку', 'closeTab', 'w'), null,
    act('Сформировать DOCX…', 'docx', 'E'),
    act('Сохранить в PDF…', 'pdf'),
    act('Другие форматы…', 'exportMore'),
    act('Оформление документа…', 'format'), null,
    act('Предпросмотр', 'preview', 'p'),
    act('Печать…', 'print', 'P'), null,
    item('Папка с проектами', 'revealProjects:', '', G.ctl)
  ]);
  add('Правка', [
    item('Отменить', 'undo:', 'z'),
    item('Повторить', 'redo:', 'Z'), null,
    item('Вырезать', 'cut:', 'x'),
    item('Скопировать', 'copy:', 'c'),
    item('Вставить', 'paste:', 'v'),
    item('Выбрать все', 'selectAll:', 'a'), null,
    act('Найти и заменить…', 'find', 'f'),
    act('Найти далее', 'findNext', 'g'),
    act('Вставить ссылку…', 'xref', 'K'), null,
    act('Найти статьи в базах…', 'findArticles'),
    act('Исправить типографику', 'typo'),
    item('Проверять правописание при вводе', 'toggleContinuousSpellChecking:')
  ]);
  add('Вид', [
    act('Режим фокуса', 'focus', 'F'), null,
    item('Крупнее', 'zoomIn:', '=', G.ctl),
    item('Мельче', 'zoomOut:', '-', G.ctl),
    item('Обычный размер', 'zoomReset:', '0', G.ctl), null,
    item('Во весь экран', 'toggleFullScreen:')
  ]);
  add('Окно', [
    item('Свернуть', 'performMiniaturize:', 'm'),
    item('Изменить масштаб', 'performZoom:')
  ]);
  $.NSApplication.sharedApplication.mainMenu = bar;
  G.menu = bar;
}

/* ---------- запуск ---------- */
function loadPage() {
  var res = ObjC.unwrap($.NSBundle.mainBundle.resourcePath);
  G.wv.loadFileURLAllowingReadAccessToURL($.NSURL.fileURLWithPath($(res + '/app.html')), $.NSURL.fileURLWithPath($(res)));
}
function start() {
  if (G.started) return;
  G.started = true;
  mkdir(PDIR);
  var app = $.NSApplication.sharedApplication;
  app.setActivationPolicy(0);                                    // обычное приложение со значком в Dock
  G.ctl = $[CTL.name].alloc.init;
  try { buildMenu(); } catch (e) { log('меню: ' + e); }

  var defs = $.NSUserDefaults.standardUserDefaults;
  if (isNil(defs.objectForKey($('WebContinuousSpellCheckingEnabled')))) defs.setBoolForKey(true, $('WebContinuousSpellCheckingEnabled'));

  var rect = $.NSMakeRect(0, 0, 1360, 860);
  var win = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(rect, 1 | 2 | 4 | 8, 2, false);
  G.win = win;
  win.title = $('Статейник');
  win.minSize = $.NSMakeSize(900, 600);
  win.releasedWhenClosed = false;
  win.delegate = G.ctl;

  var cfg = $.WKWebViewConfiguration.alloc.init, ucc = cfg.userContentController;
  G.cfg = cfg;
  ucc.addScriptMessageHandlerName(G.ctl, $('stj'));
  ucc.addUserScript($.WKUserScript.alloc.initWithSourceInjectionTimeForMainFrameOnly($('window.__STJ_NATIVE=1;'), 0, true));
  try { cfg.preferences.setValueForKey($.NSNumber.numberWithBool(true), $('developerExtrasEnabled')); } catch (e) {}

  var wv = $.WKWebView.alloc.initWithFrameConfiguration(rect, cfg);
  G.wv = wv;
  wv.navigationDelegate = G.ctl;
  wv.autoresizingMask = 2 | 16;                                  // тянется по ширине и высоте
  win.contentView = wv;
  var z = Number(defs.doubleForKey($('StatejnikZoom')));
  if (z >= 0.6 && z <= 2) wv.pageZoom = z;
  loadPage();

  if (!win.setFrameUsingName($('StatejnikMain'))) win.center;
  win.setFrameAutosaveName($('StatejnikMain'));
  win.makeKeyAndOrderFront(null);
  win.makeFirstResponder(wv);
  app.activateIgnoringOtherApps(true);
}
function safeStart() {
  try { start(); } catch (e) { log('запуск: ' + e); throw e; }
}

/* ---------- события приложения (имена заданы системой) ---------- */
function run() { safeStart(); }
// щелчок по значку в Dock
function reopen() {
  safeStart();
  if (G.win.miniaturized) G.win.deminiaturize(null);
  G.win.makeKeyAndOrderFront(null);
}
// файлы, брошенные на значок или открытые через «Открыть в программе»
function openDocuments(docs) {
  safeStart();
  for (var i = 0; i < docs.length; i++) {
    var p = String(docs[i]);
    if (/\.(stj|json|docx)$/i.test(p)) G.inbox.push(p);
  }
  G.win.makeKeyAndOrderFront(null);
  sendInbox();
}
// «Завершить» из Dock или выключение Mac; false — подождать, пока страница допишет файлы
function quit() {
  if (G.canQuit || !G.wv || !G.dirty) return true;
  requestQuit();
  return false;
}
