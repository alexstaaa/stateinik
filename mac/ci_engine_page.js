// Проверка внутри страницы в старом движке Safari. Запускает ci_engine.js; снаружи доступна shot(имя).
async function enginePage(shot){
  const out=[],wait=ms=>new Promise(r=>setTimeout(r,ms));
  const T=async(n,f)=>{let r;try{r=await f()}catch(e){r='ошибка: '+(e&&e.message||e)}out.push((r===true?'ok   ':'FAIL ')+n+(r===true?'':' → '+JSON.stringify(r)))};
  const box=s=>{const r=(typeof s==='string'?$(s):s).getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}};
  const end=key=>{const ed=$(`[data-ed="${key}"]`);ed.focus();const s=getSelection();s.selectAllChildren(ed);s.collapseToEnd();noteCaret();return ed};
  const seen=el=>{const c=getComputedStyle(el);return c.display!=='none'&&c.visibility!=='hidden'&&+c.opacity>.98};
  const till=async(f,ms=5000)=>{for(const t=Date.now();Date.now()-t<ms;){if(f())return true;await wait(60)}return false},gone=el=>getComputedStyle(el).display==='none';
  const shut=async()=>{closeModal();$('#start').hidden=true;$('#preview').hidden=true;await wait(600)};
  await wait(1200);await shut();
  await T('новый проект',async()=>{actions.newProject();await wait(500);return !!P()});
  const p=P();
  await T('текст, ссылки, набор',async()=>{Object.assign(p,{titleRu:'Проверка: «кавычки»',absRu:'<p>Аннотация.</p>',kwRu:'а, б, в, г, д'});
    p.refs=[{id:'r1',text:'Первый источник // Ж. – 2001.',textEn:''},{id:'r2',text:'Второй источник // Ж. – 2002.',textEn:''}];
    p.tables=[{id:'t1',title:'Группы',titleEn:'',note:'',header:true,rows:[['Группа','n'],['Опыт','12']]}];
    p.sections[0].html='<p>Начало текста</p>';refresh();await wait(200);end('sec:intro');insertXrefs(['ref:r1','ref:r2']);await wait(100);document.execCommand('insertText',false,' и дальше');await wait(200);
    const h=p.sections[0].html;return /data-ref="ref:r2"/.test(h)&&/и дальше/.test(htmlText(h))||h});
  await T('формула',async()=>{end('sec:intro');insertHtml(mkFx('\\sigma=\\frac{M}{W_x}','eq1').outerHTML);renumber();await wait(200);const m=$('#editor .fx math');return !!m&&box(m).h>20||(m?box(m):'нет')});
  await T('рисунок',async()=>{const c=document.createElement('canvas');c.width=800;c.height=300;const g=c.getContext('2d');g.fillStyle='#206f5c';g.fillRect(0,0,800,300);
    const b=await new Promise(r=>c.toBlob(r));await addFigFiles([new File([b],'i.png',{type:'image/png'})]);p.figs[0].caption='Прямоугольник';refresh();return p.figs.length===1});
  await T('типографика',()=>typograf('с. 10-15, т. е. "да", рис. 5').replace(/\u00a0/g,'~')==='с. 10–15, т.~е. «да», рис.~5');
  await T('сохранение и чтение',async()=>{markDirty();const ok=await save(p.id,true);await snap(p);return ok&&(await Store.snaps(p.id)).length>0});
  await T('DOCX собирается и загружается обратно',async()=>{const z=await unzip(await buildDocx(p).arrayBuffer()),x=z.text('word/document.xml');return /Начало текста/.test(x)&&/m:oMath/.test(x)||x.slice(0,200)});
  await T('источники RIS и BibTeX',async()=>{const q=newProject();await addRefsText('TY  - JOUR\nAU  - Иванов, И. И.\nTI  - Первая\nJO  - Журнал\nPY  - 2020\nER  - \n',q);await addRefsText('@article{a, author={Petrov, P.}, title={Second}, journal={J}, year={2021}}',q);return q.refs.length===2});
  // образцы: примеры из ГОСТ Р 7.0.5-2008, ГОСТ Р 7.0.100-2018 и приложения А ГОСТ Р 7.0.7-2021
  await T('описания по ГОСТам',()=>{const bad=[],J=(st,d,want)=>{const r=fmtRef({kind:'j',...d},st);if(r!==want)bad.push(r)};
    J('gost5',{authors:'Ефимова Т.Н., Кусакин А.В.',title:'Охрана болот',source:'Проблемы региональной экологии',year:'2007',issue:'1',pages:'80-86'},'Ефимова Т. Н., Кусакин А. В. Охрана болот // Проблемы региональной экологии. 2007. № 1. С. 80–86.');
    J('gost5',{kind:'b',authors:'Бердяев Н.А.',title:'Смысл истории',source:'М.: Мысль',year:'1990',pages:'175'},'Бердяев Н. А. Смысл истории. М. : Мысль, 1990. 175 с.');
    J('gost5',{kind:'b',authors:'Липницкий Ю.М., Б Б.Б., В В.В., Г Г.Г.',title:'Аэродинамика полета',source:'М.',year:'2003',pages:'176'},'Аэродинамика полета / Ю. М. Липницкий [и др.]. М., 2003. 176 с.');
    J('gost5',{kind:'d',authors:'Фенухин В.И.',title:'Конфликты',source:'М.',year:'2002',degree:'канд. полит. наук'},'Фенухин В. И. Конфликты : дис. … канд. полит. наук. М., 2002.');
    J('gost5',{authors:'Candela R., Geloso V.',title:'Coase',source:'European Journal of Law and Economics',year:'2019',volume:'48',issue:'3',pages:'331-349',doi:'10.1007/s10657-019-09635-4'},'Candela R., Geloso V. Coase // European Journal of Law and Economics. 2019. Vol. 48, no. 3. P. 331–349. https://doi.org/10.1007/s10657-019-09635-4.');
    J('gost100',{authors:'Московская А.А., Москвина А.Ю.',title:'Между благом',source:'Мониторинг',year:'2017',issue:'6',pages:'31-35',doi:'10.14515/m.02',url:'https://wciom.ru/a.pdf',accessed:'11.03.2017'},'Московская, А. А. Между благом / А. А. Московская, А. Ю. Москвина. – DOI 10.14515/m.02. – Текст : электронный // Мониторинг. – 2017. – № 6. – С. 31–35. – URL: https://wciom.ru/a.pdf (дата обращения: 11.03.2017).');
    J('gost100',{kind:'d',authors:'Аврамова Е.В.',title:'Библиотека',source:'Санкт-Петербург: Институт культуры',year:'2017',pages:'361',degree:'канд. пед. наук'},'Аврамова, Е. В. Библиотека : диссертация на соискание ученой степени кандидата педагогических наук / Е. В. Аврамова ; Институт культуры. – Санкт-Петербург, 2017. – 361 с. – Текст : непосредственный.');
    return !bad.length||bad});
  await T('порядок частей по ГОСТ Р 7.0.7-2021',async()=>{const q=migrate({v:3,type:'Научная статья',udk:'1',doi:'10.1/x',titleRu:'Заглавие статьи',titleEn:'Title of the article',absRu:'<p>А</p>',absEn:'<p>B</p>',kwRu:'а; б.',kwEn:'a, b',thanks:'фонду',thanksEn:'to the fund',conflict:'Авторы заявляют об отсутствии конфликта интересов.',dRecv:'06.07.2020',jRu:'Журнал',jYear:'2020',
      authors:[{name:'Зубок Юлия Альбертовна',aff:'1',email:'u@mail.ru',details:'профессор'},{name:'Чупров Владимир Ильич',aff:'1',email:'c@ya.ru'}],affs:[{text:'Институт, Москва, Россия',textEn:'Institute, Moscow, Russia'}],sections:[{id:'intro',title:'Введение',html:'<p>Т</p>'}],refs:[{id:'r',text:'Источник'}]});
    const t=toText(buildDoc(q)),want=['Научная статья','УДК 1','https://doi.org/10.1/x','Заглавие статьи\n','Юлия Альбертовна Зубок1, Владимир Ильич Чупров2','1, 2Институт, Москва, Россия','1u@mail.ru','2c@ya.ru','Аннотация. А','Ключевые слова: а, б\n','Благодарности: фонду.','Для цитирования: Зубок Ю. А., Чупров В. И. Заглавие статьи // Журнал. 2020.','Original article','Title of the article','Yuliya A. Zubok1','Abstract. B','Keywords: a, b','Acknowledgments: to the fund.','For citation: ','Введение','Список источников','References','Информация об авторах','Ю. А. Зубок – профессор.','Авторы заявляют','The authors declare','Статья поступила в редакцию 06.07.2020.','The article was submitted 06.07.2020.'];
    let i=0;for(const w of want){const k=t.indexOf(w,i);if(k<0)return [w,t];i=k}
    const {p:o}=await readDocx(await buildDocx(q).arrayBuffer(),'a.docx');return o.titleRu===q.titleRu&&o.titleEn===q.titleEn&&o.authors.length===2&&o.authors[1].email==='c@ya.ru'&&o.affs[0].textEn===q.affs[0].textEn&&o.dRecv===q.dRecv||[o.titleRu,o.titleEn,o.authors,o.affs]});
  await T('два формата документа',()=>{const q=migrate({v:2,type:'Научная статья',udk:'1',titleRu:'Заглавие',authors:[{name:'Иванов И.И.',details:'профессор'}],fmt:{refsTitle:'Список литературы',refsEn:true},sections:[{id:'intro',title:'Введение',html:'<p>Т</p>'}],refs:[{id:'r',auto:true,data:{kind:'j',authors:'Иванов И.И.',title:'Статья',source:'Журнал',year:'2020',issue:'1',pages:'2-3'}}]});
    restyleRefs(q);const old=toText(buildDoc(q)),g=toText(buildDoc(inFormat(q,'g5'))),r1='Иванов И.И. Статья // Журнал. – 2020. – № 1. – С. 2–3.',r2='Иванов И. И. Статья // Журнал. 2020. № 1. С. 2–3.';
    if(formatOf(q)!=='old'||!old.includes(r1)||!old.includes('Список литературы')||!g.includes(r2)||!g.includes('Список источников'))return [formatOf(q),old,g];
    setFormat(q,'g100');setFormat(q,'g5');setFormat(q,'old');const back=toText(buildDoc(migrate(JSON.parse(JSON.stringify({...q,v:3})))));return back===old&&q.fmt.refsEn||[old,back]});
  await T('выбор формата в окне',async()=>{const s=$('#dfmt'),q=P(),was=formatOf(q),go=async v=>{s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}));await wait(400)};await go('old');const a=formatOf(q)==='old'&&s.value==='old'&&!$('[data-id="pub"]');await go('g5');return a&&formatOf(q)==='g5'&&!!$('[data-id="pub"]')||[a,was,s.value]});
  await T('разделы слева при прокрутке',async()=>{const e=$('#editor'),b=e.style.scrollBehavior,on=()=>($('#nav a.active')||{dataset:{}}).dataset.id,ids=$$('#nav a').map(a=>a.dataset.id),seen=[];e.style.scrollBehavior='auto';App.navTo=null;
    for(let y=0,max=e.scrollHeight-e.clientHeight;;y+=40){e.scrollTop=Math.min(y,max);hiliteNav();if(seen[seen.length-1]!==on())seen.push(on());if(y>=max)break}
    const miss=ids.filter(i=>!seen.includes(i)),bad=[];for(const i of ids){goTo(i);await wait(60);hiliteNav();if(on()!==i)bad.push(i)}
    App.navTo=null;e.scrollTop=0;e.style.scrollBehavior=b;hiliteNav();return !miss.length&&!bad.length&&seen.length===ids.length||{seen,miss,bad}});
  await T('середина вровень с панелями',async()=>{const e=$('#editor'),b=e.style.scrollBehavior;e.style.scrollBehavior='auto';e.scrollTop=0;await wait(400);const R=s=>$(s).getBoundingClientRect(),n=R('#nav'),c=R('#editor>.card'),s=R('#side');e.style.scrollBehavior=b;
    if(innerWidth<=860)return true;const d=[c.top-n.top,c.top-s.top,(c.left-n.right)-(s.left-c.right)];return d.every(x=>Math.abs(x)<=1)||d});
  await T('режим фокуса',async()=>{const vis=()=>$$('#editor>*').filter(c=>getComputedStyle(c).display!=='none').map(c=>c.id),sec=Focus.list().map(x=>x[0]),e=$('#editor'),bad=[],ok=(n,v)=>{if(!v)bad.push(n)},all=vis().length,until=async f=>{for(const end=Date.now()+5000;Date.now()<end&&!f();)await wait(50);return f()},css=s=>getComputedStyle($(s)).visibility;
    goTo(sec[1]);Focus.t=0;Focus.toggle();ok('открыт '+vis(),document.body.classList.contains('zen')&&vis().join()===sec[1]);ok('панели '+css('#nav')+css('#side'),await until(()=>css('#nav')==='hidden'&&css('#side')==='hidden'));
    ok('курсор',document.getElementById(sec[1]).contains(document.activeElement));Focus.step(1);ok('вперёд '+vis(),vis().join()===sec[2]);refresh();ok('перерисовка '+vis(),vis().join()===sec[2]);
    goTo(sec[0]);ok('переход '+vis(),vis().join()===sec[0]);goTo('s-refs');ok('в литературу',!Focus.id&&vis().length===all);
    goTo(sec[1]);Focus.t=0;Focus.toggle();document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));ok('Esc',await until(()=>!Focus.id&&vis().length===all&&css('#nav')==='visible'));App.navTo=null;e.scrollTop=0;return !bad.length||bad});
  await T('индикатор сохранения',async()=>{const m=$('#savemsg'),seen=[m.className],end=Date.now()+9000;markDirty();while(Date.now()<end){if(seen[seen.length-1]!==m.className)seen.push(m.className);if(seen.includes('done')&&!m.className)break;await wait(30)}
    const s=seen.slice(-4).join('>');return s==='busy>done>done out>'||seen});
  await T('найти в тексте',async()=>{Find.open();$('#fnd').value='текста';Find.scan();const n=Find.hits.length;closeTop();return n>0||n});
  await wait(500);

  // раскладка: числа вместо глаз
  const layout=name=>T('раскладка '+name,()=>{const bad=[],nav=box('#nav'),ed=box('#editor'),side=box('#side'),W=innerWidth;
    if(document.documentElement.scrollWidth>W+1)bad.push('страница шире окна: '+document.documentElement.scrollWidth);
    const card=box('#editor .card');
    if(!(nav.w>120&&nav.r<=card.l+1))bad.push(['структура',nav,card.l]);
    if(!(card.w>300&&card.r<=side.l+1))bad.push(['редактор',card,side.l]);
    if(!(side.w>150&&side.r<=W+1))bad.push(['правая панель',side]);
    const top=[...$('#top').children].filter(x=>box(x).w>0).map(box);for(let i=1;i<top.length;i++)if(top[i].l<top[i-1].r-1)bad.push(['шапка, наложение',i,top[i-1].r,top[i].l]);
    for(const b of $$('#top button,#side button,#nav button,#editor button'))if(seen(b)&&b.offsetParent){const r=box(b);if(r.w<12||r.h<12||b.scrollWidth>b.clientWidth+2&&getComputedStyle(b).overflow!=='hidden')bad.push(['кнопка',b.textContent.trim().slice(0,20),Math.round(r.w),Math.round(r.h),b.scrollWidth,b.clientWidth])}
    const c=getComputedStyle($('#side')),bf=c.webkitBackdropFilter||c.backdropFilter;if(!/blur/.test(bf||''))bad.push('нет размытия стекла');
    const gap=getComputedStyle($('#top')),kids=[...$('#top').children].map(box);if(!(parseFloat(gap.columnGap)>0&&kids[1].l-kids[0].r>=parseFloat(gap.columnGap)-1))bad.push(['промежутки в шапке',gap.columnGap]);
    return !bad.length||bad.slice(0,6)});
  goTo('sec-intro');await wait(900);await layout(innerWidth+'×'+innerHeight);await shot('editor');
  for(const [n,f] of [['настройки',()=>actions.settings()],['оформление',()=>actions.format()],['история',()=>actions.history()],['другие форматы',()=>actions.exportMore()]])
    await T('окно: '+n,async()=>{await f();const m=$('#modal'),w=$('#modal .modal'),bad=[];if(!await till(()=>seen(m)&&seen(w)))bad.push(['не видно',getComputedStyle(m).display,getComputedStyle(m).opacity,getComputedStyle(w).opacity]);await wait(500);const r=box(w);if(r.l<0||r.t<0||r.r>innerWidth+1||r.b>innerHeight+1||r.w<250||r.h<80)bad.push(r);if(Math.abs((r.l+r.r)/2-innerWidth/2)>12)bad.push(['не по центру',r.l,r.r]);
      if(n==='настройки')await shot('settings');closeModal();if(!await till(()=>gone(m)))bad.push('не закрылось');return !bad.length||bad});
  await T('предпросмотр',async()=>{openPreview();const v=await till(()=>seen($('#preview')));await wait(500);const r=box('#pv-page');await shot('preview');const ok=v&&r.w>400&&/Начало текста/.test($('#pv-page').textContent);$('#preview').hidden=true;return ok&&await till(()=>gone($('#preview')))||[v,r]});
  await T('список проектов',async()=>{actions.showStart();const v=await till(()=>seen($('#start')));await wait(500);const r=box('#start .startwrap'),ok=v&&r.l>=0&&r.r<=innerWidth+1&&r.w>500&&$$('#st-list tr').length>0;await shot('projects');$('#start').hidden=true;await wait(500);return ok||r});
  await T('пояснение под «?»',async()=>{const q=$('#editor .q');q.focus();await wait(400);const c=getComputedStyle($('#tip'));q.blur();return c.display!=='none'||c.display});
  await T('тёмная тема',async()=>{App.settings.theme='dark';applyTheme();await wait(500);const c=getComputedStyle($('#editor .card h3,#editor .card h2')).color.match(/\d+/g).map(Number);await shot('dark');App.settings.theme='light';applyTheme();return c[0]>150||c});
  await T('вторая вкладка и закрытие',async()=>{const k=$$('#tabs .tab').length;actions.newProject();await wait(500);const n=$$('#tabs .tab').length;await closeTab(App.cur);await wait(600);return n===k+1&&$$('#tabs .tab').length===k||[k,n,$$('#tabs .tab').length]});
  await T('большая рукопись',async()=>{const q=newProject(),line='Показатель изменялся на протяжении всего наблюдения, что согласуется с данными других авторов. ';for(let i=0;i<60;i++)q.refs.push({id:'b'+i,text:'Работа '+i,textEn:''});
    q.sections.forEach((s,k)=>{s.html=Array.from({length:50},(_,i)=>`<p>${line.repeat(3)}${mkXref('ref:b'+((i+k*15)%60)).outerHTML}</p>`).join('')});await addProject(q);await wait(600);end('sec:'+q.sections[0].id);document.execCommand('insertText',false,'жжж');await wait(400);return /жжж/.test(q.sections[0].html)&&buildDocx(q).size>10000});
  return out;
}
