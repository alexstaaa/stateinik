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
