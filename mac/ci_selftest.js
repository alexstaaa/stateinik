// Самопроверка на настоящей macOS: ci_selftest.sh дописывает её в тестовую копию страницы.
// Итоги идут в log.txt строками «ТЕСТ …».
(async()=>{
  const L=s=>Native.call('log',{text:'ТЕСТ '+s}),wait=ms=>new Promise(r=>setTimeout(r,ms));
  const T=async(n,f)=>{try{const r=await f();await L((r===true?'ok   ':'FAIL ')+n+(r===true?'':' → '+JSON.stringify(r)))}catch(e){await L('FAIL '+n+' → '+(e&&e.stack||e))}};
  const caret=()=>{const ed=$('[data-ed="sec:intro"]');ed.focus();const s=getSelection();s.selectAllChildren(ed);s.collapseToEnd();noteCaret();return ed};
  await wait(1500);
  // второй запуск: проекты должны открыться такими, какими их закрыли
  {const o=Object.values(App.projects).find(q=>q.notes==='записано перед выходом');if(o){await T('проекты на месте после перезапуска',()=>App.cur===o.id&&o.figs.length>1&&o.refs.length===2&&!!$('#editor .fx math')&&Object.values(App.projects).some(q=>q.titleRu==='Большая рукопись')||[App.cur===o.id,o.figs.length,o.refs.length]);await L('КОНЕЦ2');return}}
  await L('движок '+navigator.userAgent);
  await T('хранилище — файлы',()=>Store.mode==='native'||Store.mode);
  await T('новый проект записан',async()=>{actions.newProject();await wait(600);return (await Native.call('list')).some(s=>JSON.parse(s).id===App.cur)});
  const p=P();
  await T('текст и ссылка на источник',async()=>{Object.assign(p,{titleRu:'Проверка на Mac: «кавычки» & <знаки>',absRu:'<p>Аннотация.</p>',kwRu:'а, б, в, г, д'});
    p.refs=[{id:'r1',text:'Первый источник // Ж. – 2001.',textEn:''},{id:'r2',text:'Второй источник // Ж. – 2002.',textEn:''}];
    p.tables=[{id:'t1',title:'Группы',titleEn:'',note:'',header:true,rows:[['Группа','n'],['Опыт','12']]}];
    p.sections[0].html='<p>Начало текста</p>';refresh();caret();insertXrefs(['ref:r1','ref:r2']);await wait(50);return p.sections[0].html.includes('data-ref="ref:r2"')||p.sections[0].html});
  await T('набор текста после ссылки',async()=>{document.execCommand('insertText',false,' и дальше');await wait(50);return /и дальше/.test(htmlText(p.sections[0].html))||p.sections[0].html});
  await T('отмена правки',async()=>{document.execCommand('undo');renumber();await wait(50);return !/и дальше/.test(htmlText(p.sections[0].html))||p.sections[0].html});
  await T('формула',async()=>{caret();insertHtml(mkFx('\\sigma=\\frac{M}{W_x}','eq1').outerHTML);renumber();await wait(50);return !!$('#editor .fx math')});
  await T('рисунок',async()=>{const c=document.createElement('canvas');c.width=800;c.height=300;const g=c.getContext('2d');g.fillStyle='#206f5c';g.fillRect(0,0,800,300);
    const b=await new Promise(r=>c.toBlob(r));const ids=await addFigFiles([new File([b],'i.png',{type:'image/png'})]);p.figs[0].caption='Прямоугольник';caret();insertXrefs(['fig:'+ids[0]]);return p.figs.length===1});
  await T('типографика',()=>typograf('с. 10-15, т. е. "да", рис. 5').replace(/\u00a0/g,'~')==='с. 10–15, т.~е. «да», рис.~5'||typograf('с. 10-15, т. е. "да", рис. 5'));
  await T('сохранение',async()=>{markDirty();return await save(p.id,true)});
  await T('история версий',async()=>{await snap(p);const s=await Store.snaps(p.id);return s.length>0&&s[0].size>500&&(await Store.snapGet(p.id,s[0].ts)).titleRu===p.titleRu||s});
  await T('DOCX',async()=>await saveFile(buildDocx(p),'test.docx','DOCX'));
  await T('Crossref',async()=>{const d=await byDoi('10.1093/milmed/usx086');return !!d&&/Military/.test(d.title)});
  await T('удаление в Корзину',async()=>{const q=newProject();q.titleRu='Удалить: меня';App.projects[q.id]=q;await Store.put(q);await Store.del(q.id);delete App.projects[q.id];return !(await Native.call('list')).some(s=>JSON.parse(s).id===q.id)});
  // правка в движке Safari: каждый шаг отдельным событием, как у человека, с записью результата
  {const H=()=>p.sections[1].html,show=n=>L('правка '+n+': '+H().replace(/contenteditable="false" ?/g,'').replace(/\u200b/g,'[0]')+' ## в окне: '+$('[data-ed="sec:methods"]').innerHTML.replace(/<math[\s\S]*?<\/math>/g,'(math)').replace(/\u200b/g,'[0]'));
    const end=()=>{const ed=$('[data-ed="sec:methods"]');ed.focus();const s=getSelection();s.selectAllChildren(ed);s.collapseToEnd();noteCaret()},n=()=>(H().match(/data-ref=/g)||[]).length;
    p.sections[1].html='<p>Метод</p>';refresh();await wait(400);end();insertXrefs(['ref:r1','ref:r2']);await wait(500);await show('ссылки');await T('две ссылки стоят',()=>n()===2||n());
    document.execCommand('insertText',false,' далее');await wait(1200);await show('набор');
    document.execCommand('undo');renumber();await wait(700);await show('отмена набора');
    document.execCommand('undo');renumber();await wait(700);await show('отмена ссылок');document.execCommand('redo');renumber();await wait(700);await show('повтор');
    p.sections[1].html='<p>Метод</p>';refresh();await wait(400);end();insertHtml(mkFx('a=b','eq2').outerHTML+'\u200b');renumber();await wait(500);await show('формула');
    insertXrefs(['fig:'+p.figs[0].id]);await wait(500);await show('рисунок сразу после формулы');await T('ссылка сразу после формулы',()=>n()===1||n());
    document.execCommand('insertText',false,' хвост');await wait(500);await show('текст после');
    end();insertXrefs(['tbl:t1']);await wait(500);await show('таблица в конце');await T('ссылка в конце раздела с формулой',()=>n()===2||n());
    p.sections[1].html='<p>Метод '+mkFx('a=b','eq3').outerHTML+'</p>';refresh();await wait(400);end();insertXrefs(['tbl:t1']);await wait(500);await show('абзац кончается формулой');await T('ссылка, когда абзац кончается формулой',()=>n()===1||n())}
  // раздел кончается голой формулой, проект открыт заново
  {p.sections[2].html='<p>Итог</p>'+mkFx('a=b','eq4').outerHTML.replace('></span>','>…</span>');refresh();await wait(400);const was=p.sections[2].html;renumber();await T('открытие не меняет текст',()=>p.sections[2].html===was||p.sections[2].html);
    const ed=$('[data-ed="sec:results"]');ed.focus();const s=getSelection();s.selectAllChildren(ed);s.collapseToEnd();noteCaret();insertXrefs(['tbl:t1']);await wait(400);await T('ссылка после формулы в открытом заново проекте',()=>/data-ref="tbl:t1"/.test(p.sections[2].html)||p.sections[2].html)}
  // настоящие клавиши: их нажимает ci_selftest.sh, пока здесь идёт ожидание
  {p.sections[3].html='<p>Клавиши</p>';refresh();await wait(400);const H=()=>htmlText(p.sections[3].html);goTo('sec-concl');const ed=$('[data-ed="sec:concl"]');ed.focus();const s=getSelection();s.selectAllChildren(ed);s.collapseToEnd();noteCaret();insertXrefs(['ref:r1','ref:r2']);await wait(800);
    await L('клавиши');for(let i=0;i<60&&!/qwe/.test(H());i++)await wait(250);await L('правка клавиши, набрано: '+H());
    if(/qwe/.test(H())){for(let i=0;i<60&&/q/.test(H());i++)await wait(250);await wait(300);await L('правка клавиши, после отмены: '+H());await T('⌘Z убирает набранное и не трогает ссылки',()=>/^Клавиши \[1\] \[2\]$/.test(H())||H())}else await L('клавиши не дошли, проверка отмены пропущена')}
  await L('снимок');await wait(9000);
  await T('предпросмотр',()=>openPreview());
  await L('снимок2');await wait(9000);$('#preview').hidden=true;
  let r='нет ответа';await Promise.race([(async()=>{openPreview();await wait(100);r=await Native.call('pdf',{name:'test.pdf',margins:[2,2,2,3]});$('#preview').hidden=true})(),wait(25000)]);
  await T('PDF',()=>r==='saved'||r);
  await L('снимок3');await wait(3000);
  await part2(T,L,wait);
  P().notes='записано перед выходом';markDirty();await L('КОНЕЦ');
})();
