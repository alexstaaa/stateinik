// Гоняет Статейник.html в движке Safari прежних лет (WebKit из старых выпусков Playwright).
// Заменяет Mac с macOS 11–14: таких машин у GitHub больше нет. Оболочку приложения не проверяет.
const { webkit } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const root = path.resolve(__dirname, '..'), dir = process.argv[2] || 'engine', url = 'file://' + encodeURI(path.join(root, 'Статейник.html'));
  fs.mkdirSync(dir, { recursive: true });
  const browser = await webkit.launch(), ver = browser.version(), rows = [], errors = [];
  for (const [width, height] of [[1360, 860], [1024, 680]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, acceptDownloads: true, bypassCSP: true, colorScheme: 'light', locale: 'ru-RU' });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('' + (e.message || e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.exposeFunction('engineShot', n => page.screenshot({ path: `${dir}/${n}-${width}.png` }).then(() => true));
    await page.goto(url);
    await page.addScriptTag({ path: path.join(__dirname, 'ci_engine_page.js') });
    try { rows.push(...(await page.evaluate(() => enginePage(window.engineShot))).map(s => s + (width < 1100 && !/раскладка/.test(s) ? ' (малое окно)' : ''))); }
    catch (e) { rows.push('FAIL проверка прервалась → ' + e.message); }
    await ctx.close();
  }
  await browser.close();
  const uniq = [...new Set(errors)];
  if (uniq.length) rows.push('FAIL ошибки страницы → ' + uniq.slice(0, 5).join(' | ').slice(0, 700));
  const bad = rows.filter(s => s.startsWith('FAIL')), esc = s => s.replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
  console.log(rows.join('\n'));
  console.log(`::notice title=движок ${ver}::` + esc(`${rows.length - bad.length} из ${rows.length} пройдено`));
  if (bad.length) console.log(`::warning title=движок ${ver}, не прошло::` + esc(bad.join('\n').slice(0, 3500)));
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.log('::warning title=движок::' + String(e && e.stack || e).slice(0, 1500).replace(/\n/g, '%0A')); process.exit(1); });
