// Вторая часть самопроверки: загрузка файлов, окна macOS, меню, буфер обмена, большая рукопись.
// Строка «ДЕЛО …» в журнале — просьба к ci_selftest.sh нажать что-то снаружи, как это сделал бы человек.
async function part2(T,L,wait){
  const last={},call=Native.call;Native.call=async(c,...a)=>{const r=await call.call(Native,c,...a);last[c]=r;return r};
  const D='/tmp/stjtest/',N=()=>Object.keys(App.projects).length,txt=q=>[q.absRu,...q.sections.map(s=>s.html)].map(htmlText).join(' ');
  const till=async(f,sec=150)=>{for(let i=0;i<sec*4;i++){if(await f())return true;await wait(250)}return false};
  const act=s=>L('ДЕЛО '+s);
  const main=App.cur,shut=()=>{closeModal();$('#start').hidden=true;$('#preview').hidden=true};
  const back=async()=>{shut();if(App.cur!==main)switchTo(main);await wait(300)};
  const end=key=>{const ed=$(`[data-ed="${key}"]`);ed.focus();const s=getSelection();s.selectAllChildren(ed);s.collapseToEnd();noteCaret();return ed};

  await T('PubMed',async()=>{const d=await byPmid('31978945');return !!d&&/coronavirus/i.test(d.title)||d});
  await T('поиск статей по базам',async()=>{Srch.q='dry eye tear film';actions.findArticles();await runSearch();const s=Object.entries(Srch.stat).map(([k,v])=>k+': '+(v.err||v.got)).join(', ');await L('ok   ответы баз: '+s);const n=P().refs.length;await addFound(0,$('[data-act="srAdd"]'));const r=P().refs[n];await act('снимок search');await wait(3000);P().refs.length=n;renderRefs();App.refTab='quick';renderRefPane();return Srch.items.length>10&&!!r&&r.text.length>40||[s,Srch.items.length]});
  await T('источники из RIS, BibTeX и NBIB',async()=>{const q=newProject();
    await addRefsText('TY  - JOUR\nAU  - Иванов, И. И.\nTI  - Первая\nJO  - Журнал\nPY  - 2020\nER  - \n',q);
    await addRefsText('@article{a, author={Petrov, P.}, title={Second}, journal={J}, year={2021}}',q);
    await addRefsText('PMID- 123\nTI  - Third.\nFAU - Sidorov, S\nAU  - Sidorov S\nJT  - Journal\nDP  - 2022 Jan\n',q);
    const s=q.refs.map(r=>r.text).join('|');return q.refs.length===3&&/Первая/.test(s)&&/Second/.test(s)&&/Third/.test(s)||s});
  await T('DOCX без авторов',async()=>{const p=P();p.authors=migrate({authors:[{name:'Секретов С.С.',email:'a@b.ru',nameEn:'Sekretov S.S.'}]}).authors;renderPeople();
    const has=async b=>/Секретов/.test((await unzip(await b.arrayBuffer())).text('word/document.xml'));const full=await has(buildDocx(p)),blind=await has(buildDocx(p,'blind'));return full&&!blind||{full,blind}});
  for(const k of ['blind','html','md','txt','ris','figs','proj'])await T('сохранение: '+k,async()=>{last.save=0;await exportAs(k);return last.save==='saved'||last.save});

  await T('вставка картинки ⌘V',async()=>{const p=P(),n=p.figs.length;goTo('sec-results');end('sec:results');await wait(300);document.addEventListener('paste',e=>L(`буфер: типы ${[...e.clipboardData.types]}, файлов ${e.clipboardData.files.length}, куда ${e.target.nodeName}`),{capture:true,once:true});await act('картинка');return await till(()=>P().figs.length===n+1&&/data-here/.test(P().sections[2].html))||{было:n,стало:P().figs.length,html:P().sections[2].html.slice(-200)}});

  await T('Word: файл открыт системой',async()=>{const n=N();await act('файл '+D+'word.docx');if(!await till(()=>N()===n+1))return 'проект не появился';await wait(500);const q=P(),r=/Текст введения/.test(txt(q))&&q.refs.length===2;await act('снимок word');await wait(3000);return r||{title:q.titleRu,refs:q.refs.length,txt:txt(q).slice(0,300)}});await back();
  /* own.docx записан ещё до вставки картинки через буфер: в нём один рисунок и одна таблица */
  await T('Word: через меню и окно выбора',async()=>{const n=N();await act('меню Файл|Загрузить статью из Word…');await wait(2500);await act('окно '+D+'own.docx');if(!await till(()=>N()===n+1))return {ответ:last.open&&last.open.length};await wait(500);const q=P();return q.figs.length===1&&q.tables.length===1&&q.refs.length===2||[q.figs.length,q.tables.length,q.refs.length]});await back();
  await T('файл проекта открыт системой',async()=>{const n=N(),src=P();await act('файл '+D+'proj.stj.json');if(!await till(()=>!$('#dlg').hidden))return 'вопрос о копии не появился';[...$$('#dlg button')].find(b=>/копией/.test(b.textContent)).click();if(!await till(()=>N()===n+1))return 'копия не появилась';const q=P();return q.id!==src.id&&q.figs.length>0&&q.refs.length===2});await back();
  const table=(name,file,want)=>T(name,async()=>{actions.addTbl();await wait(200);$('[data-act="tblXlsx"]').click();await wait(2500);await act('окно '+D+file);const ok=()=>JSON.stringify(curTbl().rows)===JSON.stringify(want);return await till(ok)||curTbl().rows});
  await table('таблица из Excel','table.xlsx',[['Группа','Число'],['Опыт','12,5'],['Контроль','7']]).then(()=>{});
  await table('таблица из CSV в кодировке Windows','table.csv',[['Группа','Число'],['Опыт','3,5']]);
  await T('отмена в окне выбора',async()=>{const b=JSON.stringify(curTbl().rows);last.open=0;$('[data-act="tblXlsx"]').click();await wait(2500);await act('esc');return await till(()=>last.open!==0)&&JSON.stringify(curTbl().rows)===b});

  const title=P().titleRu;P().titleRu='Окно сохранения';refresh();markDirty();
  await T('DOCX через окно сохранения',async()=>{last.save=0;await act('меню Файл|Сформировать DOCX…');await wait(2500);await act('окно '+D+'saved');return await till(()=>last.save!==0)&&last.save==='saved'||last.save});
  await T('PDF через окно сохранения',async()=>{last.pdf=0;await act('меню Файл|Сохранить в PDF…');await wait(3500);await act('окно '+D+'saved');return await till(()=>last.pdf!==0)&&last.pdf==='saved'||last.pdf});$('#preview').hidden=true;
  await T('печать: окно открывается и отменяется',async()=>{last.print=0;await act('меню Файл|Печать…');await wait(6000);await act('снимок print');await wait(2500);await act('отмена печати');return await till(()=>last.print!==0)&&last.print==='cancel'||last.print});$('#preview').hidden=true;
  P().titleRu=title;refresh();markDirty();

  await T('масштаб из меню',async()=>{const w=innerWidth;await act('меню Вид|Крупнее');const a=await till(()=>innerWidth<w,90);await act('меню Вид|Обычный размер');return a&&await till(()=>innerWidth===w,90)||[w,innerWidth]});
  await T('поиск из меню',async()=>{await act('меню Правка|Найти и заменить…');if(!await till(()=>$('#fnd').offsetParent!==null,90))return 'панель не открылась';$('#fnd').value='Метод';Find.scan();const n=Find.hits.length;closeTop();return n>0||n});
  await T('возврат версии из истории',async()=>{const t=P().titleRu;await snap(P());await wait(50);P().titleRu='Испорчено';refresh();markDirty();await historyBox();$('#md-b [data-v="back"]').click();return await till(()=>P().titleRu===t,10)||P().titleRu});

  await T('большая рукопись',async()=>{const q=newProject(),t0=Date.now(),line='Показатель изменялся на протяжении всего наблюдения, что согласуется с данными других авторов и подтверждает исходное предположение. ';
    q.titleRu='Большая рукопись';for(let i=0;i<120;i++)q.refs.push({id:'b'+i,text:`Автор А.А. Работа ${i} // Журнал. – 2020. – № ${i}.`,textEn:''});
    const pic=P().figs[0].data;for(let i=0;i<25;i++)q.figs.push({...P().figs[0],id:'bf'+i,data:pic,caption:'Рисунок '+i});
    q.sections.forEach((s,k)=>{s.html=Array.from({length:70},(_,i)=>`<p>${line.repeat(3)}${mkXref('ref:b'+((i+k*30)%120)).outerHTML}</p>`).join('')});
    await addProject(q);await wait(800);const open=Date.now()-t0;const ed=end('sec:'+q.sections[0].id);let worst=0;
    for(let i=0;i<12;i++){const a=performance.now();document.execCommand('insertText',false,'ж');await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));worst=Math.max(worst,performance.now()-a);await wait(60)}
    let a=performance.now();const saved=await save(q.id,true),sv=performance.now()-a;a=performance.now();const size=buildDocx(q).size,dx=performance.now()-a;
    await L(`ok   замеры: знаков ${htmlText(q.sections.map(s=>s.html).join('')).length}, открытие ${open} мс, худшая задержка набора ${Math.round(worst)} мс, сохранение ${Math.round(sv)} мс, DOCX ${Math.round(dx)} мс (${Math.round(size/1024)} КБ)`);
    return saved&&/жжж/.test(q.sections[0].html)&&worst<300||{saved,worst}});
  await back();Native.call=call;
}
