"""Собирает «Варианты дизайна.html»: настоящая программа с переключателем оформления и примером статьи.
Проекты здесь отдельные (другие имена хранилища), рабочие статьи не затрагиваются."""
import pathlib, re, sys
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parent.parent
s = (ROOT / 'Статейник.html').read_text(encoding='utf-8')
css = (ROOT / 'design/skins.css').read_text(encoding='utf-8')
s, n = re.subn(r"'stj\.(\w+)'", r"'stjdesign.\1'", s)
assert n > 5
s = s.replace("indexedDB.open(name,1)", "indexedDB.open('design-'+name,1)")
s = s.replace("+12-12", "")
a = ".getBoundingClientRect().top-12}"
assert s.count(a) == 1
s = s.replace(a, ".getBoundingClientRect().top-(document.documentElement.dataset.skin?84:12)}")
a = "getBoundingClientRect().top-top<=90)"
assert s.count(a) == 1
s = s.replace(a, "getBoundingClientRect().top-top<=(document.documentElement.dataset.skin?160:90))")
s = s.replace('<title>Статейник</title>', '<title>Статейник: варианты дизайна</title>')
i = s.index('</style>')
s = s[:i] + css + '''
#skinbar{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:200;display:flex;gap:4px;padding:6px;border-radius:999px;background:#fffffff0;box-shadow:0 8px 30px rgba(0,0,0,.25);font-size:13px;white-space:nowrap}
#skinbar button{border:0;border-radius:999px;padding:7px 14px;background:none;color:inherit;box-shadow:none}
#skinbar button.on{background:#1c1c1e;color:#fff}
html[data-theme=dark] #skinbar{background:#2c2c2ef0;color:#fff}html[data-theme=dark] #skinbar button.on{background:#fff;color:#1c1c1e}
#skinbar i{width:1px;background:currentColor;opacity:.2;margin:4px 6px}
''' + s[i:]
demo = r'''
(async()=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));await wait(500);
  const bar=document.createElement('div');bar.id='skinbar';
  const V=[['glass','1. Жидкое стекло'],['paper','2. Чистый лист'],['aurora','3. Аврора'],['','Как сейчас']];
  bar.innerHTML=V.map(([k,t])=>`<button data-skin-set="${k}">${t}</button>`).join('')+'<i></i><button data-th="light">Светлая</button><button data-th="dark">Тёмная</button>';
  document.body.appendChild(bar);
  const R=document.documentElement;
  const paint=()=>{bar.querySelectorAll('[data-skin-set]').forEach(b=>b.classList.toggle('on',(R.dataset.skin||'')===b.dataset.skinSet));bar.querySelectorAll('[data-th]').forEach(b=>b.classList.toggle('on',R.dataset.theme===b.dataset.th))};
  const still=document.createElement('style');still.textContent='*,*:before,*:after{transition:none!important}';
  window.setSkin=(k,th)=>{document.head.appendChild(still);clearTimeout(window.stillT);window.stillT=setTimeout(()=>still.remove(),300);if(k!=null){if(k)R.dataset.skin=k;else delete R.dataset.skin}if(th){App.settings.theme=th;applyTheme()}paint()};
  bar.onclick=e=>{const b=e.target.closest('button');if(!b)return;e.stopPropagation();b.dataset.th?setSkin(null,b.dataset.th):setSkin(b.dataset.skinSet)};
  if(!Object.keys(App.projects).length){const p=newProject();Object.assign(p,{name:'Пример статьи',nameSet:true,titleRu:'Влияние освещённости рабочего места на утомляемость глаз',titleEn:'Effect of workplace illumination on eye fatigue',
    absRu:'<p>Пример текста для показа оформления, данные вымышлены.</p>',kwRu:'освещённость, утомляемость, зрение, рабочее место, экран',kwEn:'illumination, fatigue, vision, workplace, screen'});
    p.authors=migrate({authors:[{name:'Иванов И.И.',aff:'1',email:'ivanov@example.org',corr:true}]}).authors;
    p.refs=['Петров П.П. Освещение и зрение // Пример журнала. – 2021. – Т. 3, № 2. – С. 10–18.','Smith J. Screen work and fatigue // Example Journal. – 2022. – Vol. 5. – P. 1–9.'].map((t,i)=>({id:'d'+i,text:t,textEn:''}));
    const x=i=>mkXref('ref:d'+i).outerHTML;
    p.sections[0].html=`<p>Длительная работа за экраном при слабом освещении связана с жалобами на усталость глаз ${x(0)}. Влияние самой освещённости при этом описано хуже, чем влияние времени работы ${x(1)}.</p><p>Цель работы: сравнить выраженность утомления при трёх уровнях освещённости рабочего места.</p>`;
    p.sections[1].html=`<p>Средний показатель утомления рассчитывали по формуле:</p>${mkFx('U=\\frac{1}{n}\\sum_{i=1}^{n}u_i','e1').outerHTML}<p>где n — число участников в группе.</p>`;
    p.tables=[{id:'t1',title:'Группы наблюдения',titleEn:'',note:'',header:true,rows:[['Группа','Освещённость, лк','n'],['1','150','20'],['2','300','20'],['3','500','20']]}];
    await addProject(p);const q=newProject('Тезисы');q.name='Тезисы доклада';q.nameSet=true;App.projects[q.id]=q;App.open.push(q.id);await Store.put(q)}
  else if(!App.cur)switchTo(Object.keys(App.projects)[0]);
  $('#start').hidden=true;renderTabs();setSkin('glass','light');await wait(100);goTo('sec-intro');
})();
'''
i = s.rindex('</body>')
s = s[:i] + '<script>' + demo + '</script>\n' + s[i:]
(ROOT / 'Варианты дизайна.html').write_text(s, encoding='utf-8', newline='\n')
print('готово', len(s))
