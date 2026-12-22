/* ===== сохранение ===== */
const SAVE_IDLE=Native?1500:2500,SAVE_MAX=Native?10000:20000,SNAP_EVERY=10*60e3;
const saveSettings=()=>KV.set('stj.settings',JSON.stringify(App.settings));
const persistOpen=()=>{KV.set('stj.open',JSON.stringify(App.open));KV.set('stj.cur',App.cur||'')};
async function save(id=App.cur,quiet){const p=App.projects[id];if(!p)return false;
  clearTimeout(App.timers[id]);const stamp=p.modified;
  try{await Store.put(p);if(p.modified===stamp){App.dirty.delete(id);delete App.dirtySince[id]}else schedule(id);
    updateSaveState();renderTabs();if(!quiet)toast('Сохранено');
    if(Date.now()-(App.snapAt[id]||0)>SNAP_EVERY)snap(p);return true}
  catch(e){logError(e);updateSaveState();toast(Native?'Не удалось сохранить проект: '+(e&&e.message||'ошибка'):'Браузер не смог сохранить проект ('+(e&&(e.message||e.name)||'ошибка')+'). Сохраните его в файл через меню ☰.',true);return false}}
function schedule(id){if(!App.settings.autosave)return;clearTimeout(App.timers[id]);const since=App.dirtySince[id]||=Date.now();App.timers[id]=setTimeout(()=>save(id,true),Math.max(0,Math.min(SAVE_IDLE,since+SAVE_MAX-Date.now())))}
async function snap(p=P()){if(!p)return;App.snapAt[p.id]=Date.now();try{await Store.snapPut(p)}catch(e){logError('версия не сохранена: '+(e&&e.message||e))}}
function markDirty(){const p=P();if(!p)return;p.modified=Math.max(Date.now(),p.modified+1);const was=App.dirty.has(p.id);App.dirty.add(p.id);if(!was)renderTabs();updateSaveState();schedule(p.id);clearTimeout(App.stT);App.stT=setTimeout(updateStatus,350)}
function updateSaveState(){if(Native&&App.told!==App.dirty.size){App.told=App.dirty.size;Native.call('dirty',{n:App.told})}
  // точка пульсирует, пока есть несохранённое, потом становится галочкой и гаснет
  const m=$('#savemsg'),busy=!!App.cur&&App.dirty.has(App.cur),auto=App.settings.autosave,st=busy?(auto?'busy':'wait'):App.savedOf&&App.savedOf===App.cur?'done':'';
  App.savedOf=busy?App.cur:null;if(!st&&/^done/.test(m.className)&&App.savedFor===App.cur)return;      // галочка ещё на экране
  clearTimeout(App.savedT);if(m.className!==st)m.className=st;
  if(st)m.lastElementChild.textContent={busy:'сохраняется',wait:'не сохранено',done:'сохранено'}[st];
  if(st==='done'){App.savedFor=App.cur;App.savedT=setTimeout(()=>{m.className='done out';App.savedT=setTimeout(()=>{m.className=''},500)},1700)}}

/* ===== проекты и вкладки ===== */
/* у вкладок нет системной прокрутки: на macOS 15 от неё оставался виден кусочек ползунка */
$('#tabs').addEventListener('wheel',e=>{const t=e.currentTarget;if(t.scrollWidth<=t.clientWidth+1||e.ctrlKey)return;e.preventDefault();t.scrollLeft+=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*(e.deltaMode?16:1)},{passive:false});
function renderTabs(){Fx.list($('#tabs'),()=>[...App.open],drawTabs)}
function drawTabs(){$('#tabs').innerHTML=App.open.map(id=>{const p=App.projects[id];return`<div class="tab ${id===App.cur?'active':''}" data-act="tab" data-id="${id}" title="Двойной щелчок или F2 — переименовать"><span>${esc(tabName(p))}</span>${App.dirty.has(id)?'<i class="dot">•</i>':''}<button class="x" data-act="closeTab" data-id="${id}" title="Закрыть" aria-label="Закрыть">✕</button></div>`}).join('');
  const a=$('#tabs .active'),t=$('#tabs');if(a&&App.tabShown!==App.cur){App.tabShown=App.cur;const A=a.getBoundingClientRect(),B=t.getBoundingClientRect();if(A.left<B.left||A.right>B.right)t.scrollLeft+=A.left-B.left-20}}
function switchTo(id){const p=App.projects[id];if(!p)return;const other=App.shown!==id;App.shown=id;if(App.cur&&App.cur!==id)App.scroll={...App.scroll,[App.cur]:$('#editor').scrollTop};
  if(!App.open.includes(id))App.open.push(id);App.cur=id;App.selFig=p.figs[0]?p.figs[0].id:null;App.selTbl=p.tables[0]?p.tables[0].id:null;App.lastRange=null;App.cell=null;App.editRef=null;persistOpen();renderEditor();$('#start').hidden=true;$('#editor').scrollTop=(App.scroll||{})[id]||0;if(other)Fx.show($('#editor'),10);
  if(!App.snapAt[id]){App.snapAt[id]=Date.now();Store.snaps(id).then(s=>{if(!s.length||s[0].ts<p.modified)return Store.snapPut(p)}).catch(e=>logError(e))}}
async function addProject(p,msg){App.projects[p.id]=p;switchTo(p.id);App.dirty.add(p.id);await save(p.id,true);if(msg)toast(msg)}
const createProject=type=>addProject(newProject(type),'Создан новый проект');
async function closeTab(id){if(App.dirty.has(id)&&!await save(id,true)&&!await ask('Проект не удалось сохранить. Всё равно закрыть вкладку? До закрытия программы его ещё можно открыть через ☰.','Закрыть'))return;
  App.open=App.open.filter(x=>x!==id);if(App.cur===id)leaveTo(App.open[App.open.length-1]);else{persistOpen();renderTabs()}}
function leaveTo(id){App.cur=null;if(id){switchTo(id);return}persistOpen();renderTabs();$('#editor').innerHTML='';$('#nav').innerHTML='';updateStatus();updateSaveState();showStart()}
async function rename(){const p=P();if(!p)return;const n=await askText('Название проекта',tabName(p));if(n==null)return;p.name=n.trim()||'Без названия';p.nameSet=!!n.trim();renderTabs();markDirty()}

/* ===== стартовый экран ===== */
function showStart(){const s=$('#start');s.hidden=false;App.stSel=App.stSel&&App.projects[App.stSel]?App.stSel:App.cur;$('#st-close').hidden=!App.cur;
  $('#st-types').innerHTML=TYPES.map(t=>`<button class="opt" data-act="newType" data-type="${esc(t)}"><span>${esc(t)}<small>${esc(SEC_TPL[t].map(x=>x[1]).join(', '))}</small></span></button>`).join('');
  const last=+KV.get('stj.backup')||0,n=Object.keys(App.projects).length,old=n&&!Native&&Date.now()-last>14*864e5;
  if(Native)$('#st-tip').dataset.tip='Двойной щелчок по строке открывает проект. Каждый проект хранится отдельным файлом на этом Mac.';$('#st-hint').hidden=!!Native;$('#st-hint').classList.toggle('w',!!old);$('#st-hint').dataset.tip=Native?'':old?'Проекты лежат в памяти браузера и пропадут, если очистить данные сайтов. Сохраните копию всех проектов в файл.':'Проекты лежат в памяти браузера.'+(last?' Последняя копия: '+fmtDate(last)+'.':'');
  renderStartList();$('#st-search').focus()}
function renderStartList(){const q=$('#st-search').value.trim().toLowerCase();
  const hit=p=>!q||(tabName(p)+' '+p.titleRu+' '+p.authors.map(a=>a.name).join(' ')).toLowerCase().includes(q)||q.length>2&&(p.absRu+p.sections.map(s=>s.html).join(' ')).toLowerCase().includes(q);
  const list=Object.values(App.projects).filter(hit).sort((a,b)=>b.modified-a.modified);
  $('#st-list').innerHTML=list.map(p=>`<tr data-id="${p.id}" class="${p.id===App.stSel?'sel':''}"><td>${esc(tabName(p))}</td><td>${esc(p.type)}</td><td>${fmtDate(p.modified)}</td></tr>`).join('')||`<tr><td colspan="3" class="empty">${q?'Ничего не найдено':'Проектов пока нет. Создайте рукопись или загрузите файл Word.'}</td></tr>`}

/* ===== редактор ===== */
const tb=(cmd,label,title)=>`<button data-cmd="${cmd}" title="${title}" aria-label="${title}">${label}</button>`,SEP='<span class="sep"></span>';
function rt(key,ph,lang='ru'){const sec=key.startsWith('sec:');return`<div class="rt"><div class="bar"><select data-cmd="block" title="Стиль абзаца" aria-label="Стиль абзаца"><option value="p">Абзац</option><option value="h4">Подзаголовок</option></select>${SEP}${tb('bold','<b>Ж</b>',`Полужирный (${MOD}B)`)}${tb('italic','<i>К</i>',`Курсив (${MOD}I)`)}${tb('underline','<u>Ч</u>',`Подчёркнутый (${MOD}U)`)}${tb('superscript','x²','Верхний индекс')}${tb('subscript','x₂','Нижний индекс')}${SEP}${tb('justifyLeft','⇤','По левому краю')}${tb('justifyCenter','↔','По центру')}${tb('justifyRight','⇥','По правому краю')}${tb('justifyFull','☰','По ширине')}${SEP}${tb('insertUnorderedList','•','Маркированный список')}${tb('insertOrderedList','1.','Нумерованный список')}${SEP}${tb('up','A+','Крупнее')}${tb('down','A−','Мельче')}${tb('removeFormat','⌫','Убрать оформление')}${SEP}${tb('undo','<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4L3.500 7.500 7 11M3.500 7.500H12a4.200 4.200 0 0 1 0 8.500H8"/></svg>',`Отменить (${MOD}Z)`)}${tb('redo','<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 4l3.500 3.500L13 11M16.500 7.500H8a4.200 4.200 0 0 0 0 8.500h4"/></svg>','Повторить')}${SEP}${tb('symbol','Ω','Специальный символ')}${tb('formula','√x','Формула')}${tb('link','URL','Ссылка на сайт')}${sec?tb('xref','[1] Ссылка',`Ссылка на источник, рисунок, таблицу или формулу (${MOD+SHIFT}K)`):''}</div><div class="ed" contenteditable="true" spellcheck="true" lang="${lang}" role="textbox" aria-multiline="true" data-ed="${key}" data-ph="${esc(ph||'')}"></div></div>`}
const fld=(k,label,ph='')=>`<div><label class="f">${label}</label><input data-k="${k}" placeholder="${esc(ph)}"></div>`;
function sectionCard(s,i,n){return`<section class="card" id="sec-${s.id}"><div class="cardhead"><input data-sec="${s.id}" value="${esc(s.title)}" placeholder="Название раздела" aria-label="Название раздела"><button class="icon" data-act="moveSec" data-id="${s.id}" data-d="-1" title="Поднять раздел" ${i?'':'disabled'}>↑</button><button class="icon" data-act="moveSec" data-id="${s.id}" data-d="1" title="Опустить раздел" ${i<n-1?'':'disabled'}>↓</button><button class="icon" data-act="delSec" data-id="${s.id}" title="Удалить раздел">✕</button></div>${rt('sec:'+s.id,'Текст раздела')}<div class="hint" data-cnt="sec:${s.id}"></div></section>`}
/* пояснение прячется под значок рядом с заголовком */
function tipBtn(t){return `<button type="button" class="q" data-tip="${esc(t)}" aria-label="Пояснение">?</button>`}
function renderEditor(){const p=P();if(!p)return;const G=p.fmt.layout!=='classic';const types=TYPES.includes(p.type)?TYPES:[p.type,...TYPES];
  $('#editor').innerHTML=`
<section class="card" id="s-params"><h3>Параметры статьи</h3>
 <div class="row2"><div><label class="f">Тип рукописи</label><select data-k="type">${types.map(t=>`<option>${esc(t)}</option>`).join('')}</select></div>${fld('udk','УДК','например, 617.764')}${fld('vak','Специальность ВАК','например, 3.1.5. Офтальмология')}${fld('doi','DOI статьи','если уже присвоен')}</div>${G?`
 <details class="more" data-id="pub" ${App.openAuth&&App.openAuth.has('pub')?'open':''}><summary>Сведения об издании</summary><div class="hint" style="margin-top:6px">Обычно их вписывает редакция. Если указать журнал и год, в документе появятся выходные сведения, строка «Для цитирования» и знак © с фамилиями.</div><div class="row2">${PUB.map(([k,t])=>fld(k,t)).join('')}</div></details>`:''}
 <label class="f">Название (рус.) <span class="req">*</span></label><textarea data-k="titleRu" rows="2" spellcheck="true"></textarea>
 <label class="f">Название (англ.)</label><textarea data-k="titleEn" rows="2" lang="en" spellcheck="true"></textarea></section>
<section class="card" id="s-authors"><h3>Авторы и аффилиации</h3>
 <div class="row2" style="margin-top:10px"><div><h4 class="qh">Авторы${tipBtn(!G?'Имена из других ваших проектов подставляются вместе со сведениями.':'По ГОСТу имя и отчество пишут полностью. Порядок слов в документе программа поставит сама: имя, отчество, фамилия. Имена из других ваших проектов подставляются вместе со сведениями.')}</h4><div id="authors"></div><button data-act="addAuthor">+ Добавить автора</button></div>
 <div><h4 class="qh">Аффилиации${tipBtn(!G?'Укажите организацию, при необходимости подразделение, город и страну.':'Организация, при необходимости подразделение, город и страна через запятую. Правовую форму (ФГБОУ ВО, ФГБУН, АО) ГОСТ указывать не велит.')}</h4><div id="affs"></div><button data-act="addAff">+ Добавить аффилиацию</button></div></div>
 <label class="f">Сведения о научных руководителях</label><textarea data-k="supervisors" rows="2" placeholder="ФИО, степень, звание, должность; каждый руководитель с новой строки"></textarea></section>
<section class="card" id="s-abs"><h3>Аннотация</h3>
 <label class="f">Аннотация (рус.) <span class="req">*</span></label>${rt('absRu','Цель, методы, результаты, выводы…')}<div class="hint" data-cnt="absRu"></div>
 <label class="f">Abstract (англ.)</label>${rt('absEn','Purpose, methods, results, conclusions…','en')}<div class="hint" data-cnt="absEn"></div></section>
<section class="card" id="s-kw"><h3>Ключевые слова</h3>
 <label class="f">Ключевые слова (рус., через запятую)</label><input data-k="kwRu" spellcheck="true"><div class="hint" data-cnt="kwRu"></div>
 <label class="f">Keywords (англ., через запятую)</label><input data-k="kwEn" lang="en" spellcheck="true"><div class="hint" data-cnt="kwEn"></div></section>
${p.sections.map((s,i)=>sectionCard(s,i,p.sections.length)).join('')}
<div class="card" style="padding:12px 18px"><button data-act="addSec">+ Добавить раздел</button></div>
<section class="card" id="s-figs"><h3 class="qh">Рисунки${tipBtn('Рисунок попадает в документ сразу после абзаца с первой ссылкой на него или туда, где вы его поместили.')}</h3>
 <div class="row" style="margin:10px 0"><button data-act="addFig">Добавить рисунок</button><button data-act="replFig">Заменить файл</button><button data-act="delFig">Удалить</button><button data-act="moveFig" data-d="-1" title="Сдвинуть раньше">←</button><button data-act="moveFig" data-d="1" title="Сдвинуть позже">→</button><button data-act="xrefFig">Сослаться в тексте</button><button data-act="hereFig" title="Рисунок встанет ровно там, где стоит курсор">Поместить у курсора</button></div>
 <div id="figlist"></div><div id="figedit"></div></section>
<section class="card" id="s-tables"><h3 class="qh">Таблицы${tipBtn('Таблица попадает в документ сразу после абзаца с первой ссылкой на неё или туда, где вы её поместили.')}</h3>
 <div class="split" style="margin-top:10px"><div><div class="tlist" id="tlist"></div>
  <div class="row" style="margin-top:8px"><button data-act="addTbl">Добавить</button><button data-act="delTbl">Удалить</button><button data-act="moveTbl" data-d="-1" title="Выше">↑</button><button data-act="moveTbl" data-d="1" title="Ниже">↓</button><button data-act="xrefTbl">Сослаться в тексте</button><button data-act="hereTbl">Поместить у курсора</button></div></div>
 <div id="tedit"></div></div></section>
<section class="card" id="s-extra"><h3 class="qh">Дополнительные сведения${tipBtn(!G?'Заполненные поля попадут в документ после текста статьи.':'Место каждого поля задано ГОСТом: благодарности и финансирование идут после ключевых слов, вклад авторов и конфликт интересов в конце статьи. Английские варианты попадают в английскую часть.')}</h3>
 ${(G?EXTRA:OLD_EXTRA).map(([k,t,en])=>{if(!G)en='';const r=k==='contrib'?3:1,ta=(k,x)=>`<textarea data-k="${k}" rows="${r}" ${x}></textarea>`,ph=k==='contrib'?'Иванов И. И. – идея, сбор материала; каждый автор с новой строки':'';
   return`<label class="f">${t}${k==='conflict'?' <button type="button" style="font-size:12px;padding:3px 10px;margin-left:4px" data-act="noConflict">Конфликта нет</button>':''}</label>`+(en?`<div class="row2">${ta(k,`spellcheck="true" placeholder="${ph}"`)}${ta(k+'En',`lang="en" spellcheck="true" placeholder="${en}" aria-label="${t}, английский"`)}</div>`:ta(k,'spellcheck="true"'))}).join('')}${G?`
 <div class="row3">${DATES.map(([k,t])=>fld(k,t,'06.07.2026')).join('')}</div>`:''}</section>
<section class="card" id="s-refs"><h3>Литература</h3>
 <div class="row" style="margin:10px 0"><label class="row">Стиль описаний <select id="refstyle" style="width:auto">${Object.entries(REF_STYLES).map(([k,t])=>`<option value="${k}" ${k===p.fmt.refStyle?'selected':''}>${t}</option>`).join('')}</select></label><button data-act="refOrder" data-by="text">По порядку упоминания</button><button data-act="refOrder" data-by="alpha">По алфавиту</button><button data-act="refCheck">Сверить с Crossref</button></div>
 <div id="reflist"></div>
 <div class="reftabs" style="margin-top:14px"><button data-act="refTab" data-t="search">Поиск статей</button><button data-act="refTab" data-t="quick">Быстрый ввод</button><button data-act="refTab" data-t="step">По полям</button></div>
 <div class="refpane" id="refpane"></div></section>
<section class="card" id="s-notes"><h3 class="qh">Заметки${tipBtn('Заметки видите только вы, в документ они не попадают.')}</h3><textarea data-k="notes" rows="4" style="margin-top:8px"></textarea></section>`;
  $$('#editor [data-k]').forEach(el=>el.value=p[el.dataset.k]||'');
  $$('#editor .ed').forEach(el=>{el.innerHTML=getHtml(p,el.dataset.ed);padCaret(el)});
  renderPeople();renderAuthors();renderAffs();renderFigs();renderTables();renderRefs();renderRefPane();renumber(true);renderTabs();updateStatus();updateSaveState();$('#editor').scrollTop=0}
/* перерисовать редактор, не теряя места */
function refresh(after){const E=$('#editor'),keys=()=>[...E.children].map(c=>c.id||'add');E._ids=keys();
  Fx.list(E,keys,()=>{const y=E.scrollTop;App.lastRange=null;renderEditor();E.scrollTop=y;if(after)after()})}

const navItems=p=>[['s-params','Параметры','params'],['s-authors','Авторы'],['s-abs','Аннотация'],['s-kw','Ключевые слова'],...p.sections.map(s=>['sec-'+s.id,clean(s.title)||'Без названия','',1]),['s-figs','Рисунки','figs'],['s-tables','Таблицы','tables'],['s-extra','Дополнительно'],['s-refs','Литература','refs'],['s-notes','Заметки']];
function renderNav(){const p=P();if(Focus.id)Focus.apply();if(!p){$('#nav').innerHTML='';return}const miss=!clean(p.titleRu);
  $('#nav').innerHTML='<div class="cap">Структура</div>'+navItems(p).map(([id,t,b,sub],i)=>`<a href="#${id}" data-act="nav" data-id="${id}" class="${sub?'sub'+(p.sections.some(s=>'sec-'+s.id===id&&htmlText(s.html))?' has':''):''}" title="${esc(t)}${i<9?' ('+MOD+(i+1)+')':''}"><span>${esc(t)}</span>${b==='params'?(miss?'<span class="badge w">!</span>':''):b?`<span class="badge">${p[b].length}</span>`:''}</a>`).join('');hiliteNav()}
/* ===== режим фокуса: на экране только текст одного раздела ===== */
const Focus={id:null,t:0,
  list:()=>P()?navItems(P()).filter(([id])=>id==='s-abs'||id.startsWith('sec-')):[],
  toggle(){const now=Date.now();if(now-this.t<300)return;this.t=now;if(this.id)this.off();else this.open()},      // меню macOS и клавиша могут сработать вместе
  open(){const L=this.list().map(x=>x[0]),E=$('#editor');if(!L.length||!$('#start').hidden)return;
    const c=document.activeElement&&document.activeElement.closest('#editor>.card'),cur=navCur(E),id=[c&&c.id,cur,L.find(x=>x!=='s-abs')].find(x=>L.includes(x)),
      y=76-(document.getElementById(id).getBoundingClientRect().top-E.getBoundingClientRect().top);
    this.id=id;this.apply();E.scrollTop=Math.max(0,y);if(!c||c.id!==id)this.caret();Fx.show(document.getElementById(id),14)},
  caret(){const e=$('.ed',document.getElementById(this.id));if(!e)return;e.focus({preventScroll:true});const s=getSelection();s.selectAllChildren(e);s.collapseToEnd()},
  go(id,keep){if(!document.getElementById(id))return;this.id=id;this.apply();if(keep)return;$('#editor').scrollTop=0;this.caret();$('#editor').scrollTop=0;Fx.show(document.getElementById(id),14)},
  step(d){const L=this.list(),n=L[L.findIndex(x=>x[0]===this.id)+d];if(n)this.go(n[0])},
  off(quiet){const id=this.id,E=$('#editor'),y=E.scrollTop;if(!id)return;this.id=null;this.apply();if(quiet)return;if(document.getElementById(id)){goTo(id);E.scrollTop+=y}Fx.show(E,0)},
  /* привести экран в соответствие: зовётся и после каждой перерисовки статьи */
  apply(){const L=this.list();let i=L.findIndex(x=>x[0]===this.id);if(this.id&&i<0){i=L.length>1?1:0;this.id=L[i]?L[i][0]:null}
    const on=!!this.id,B=document.body.classList;B.toggle('zen',on);if(!on)B.remove('typing');$('#focusbtn').setAttribute('aria-pressed',on);
    $$('#editor>.card').forEach(c=>c.classList.toggle('fc',on&&c.id===this.id));if(!on)return;
    $('#focusbar span').textContent=L[i][1];$('[data-act="focusPrev"]').disabled=!i;$('[data-act="focusNext"]').disabled=i>=L.length-1}};
/* какой раздел выделить слева. Короткие последние разделы до верха окна не доезжают,
   поэтому остаток прокрутки делится между ними поровну, а в самом низу выделен последний */
function navCur(ed){if(Focus.id)return Focus.id;const top=ed.getBoundingClientRect().top,y=ed.scrollTop,max=ed.scrollHeight-ed.clientHeight,L=[];
  for(const a of $$('#nav a')){const el=document.getElementById(a.dataset.id);if(el)L.push([a.dataset.id,el.getBoundingClientRect().top-top+y-160])}
  const k=L.findIndex(x=>x[1]>max-2),m=L.length-k,from=k>0?Math.max(0,L[k-1][1]):0;
  if(k>0&&max>2)for(let j=0;j<m;j++)L[k+j][1]=from+(max-2-from)*(j+1)/m;
  let cur=L.length?L[0][0]:null;for(const [id,t] of L)if(t<=y)cur=id;
  return L.some(x=>x[0]===App.navTo)?App.navTo:cur}
function hiliteNav(){const ed=$('#editor'),cur=navCur(ed);$$('#nav a').forEach(a=>{const on=a.dataset.id===cur;a.classList.toggle('active',on);if(on){const s=$('#nav').style;s.setProperty('--py',a.offsetTop+'px');s.setProperty('--ph',a.offsetHeight+'px')}});document.body.style.setProperty('--sy',(-ed.scrollTop/Math.max(1,ed.scrollHeight-ed.clientHeight)).toFixed(3))}
function goTo(id){const el=document.getElementById(id),ed=$('#editor');if(Focus.id){if(Focus.list().some(x=>x[0]===id))return Focus.go(id);Focus.off(1)}App.navTo=el?id:null;requestAnimationFrame(hiliteNav);if(el)ed.scrollTop+=el.getBoundingClientRect().top-ed.getBoundingClientRect().top-76}

function updateCounts(){const p=P();if(!p)return;const F=p.fmt;$$('#editor [data-cnt]').forEach(el=>{const k=el.dataset.cnt;let s='',w=false;
  if(k==='absRu'||k==='absEn'){const n=htmlText(p[k]).length,m=wordN(p[k]);s=`${n} зн.`+(F.minAbs?` Нужно от ${F.minAbs}.`:'')+(F.maxAbsW?` Слов: ${m}, допустимо до ${F.maxAbsW}.`:'');w=n<F.minAbs||F.maxAbsW&&m>F.maxAbsW}
  else if(k==='kwRu'||k==='kwEn'){const n=kwCount(p[k]);s=`Слов: ${n}. Нужно ${F.kwMin}–${F.kwMax}.`;w=n<F.kwMin||n>F.kwMax}
  else{const t=htmlText(getHtml(p,k));s=t?`${t.length} зн., ${plural(t.split(/\s+/).length,'слово','слова','слов')}`:''}
  el.textContent=s;el.classList.toggle('w',w)})}
function updateStatus(){const p=P();$('#dfmt').disabled=!p;if(p){const v=formatOf(p);$('#dfmt').innerHTML=(v?'':`<option value="">По ГОСТ Р 7.0.7-2021, источники: ${REF_STYLES[p.fmt.refStyle]}</option>`)+Object.entries(FORMATS).map(([k,f])=>`<option value="${k}">${f[0]}</option>`).join('');$('#dfmt').value=v}
  if(!p){$('#checks').innerHTML='';$('#stats').innerHTML='';return}
  const C=checks(p),todo=C.filter(c=>c.s!=='ok').length,pc=Math.round(C.reduce((a,c)=>a+(c.s==='ok'?1:c.s==='warn'?.5:0),0)/C.length*100);
  $('#ring').style.strokeDashoffset=100-pc;$('#ring').style.opacity=pc?1:0;$('#ready').classList.toggle('full',!todo);$('#readyn').textContent=pc+'%';$('#readyt').textContent=todo?'Осталось проверить: '+plural(todo,'пункт','пункта','пунктов'):'Замечаний нет';
  $('#checks').innerHTML=C.map(c=>`<button class="chk" data-act="goto" data-id="${c.to}"><span class="ic ${c.s}">${c.s==='ok'?'✓':'!'}</span><span>${c.n}<small>${esc(c.m)}</small></span></button>`).join('');
  const s=stats(p),f=n=>n.toLocaleString('ru-RU');
  $('#stats').innerHTML=[['Слов в тексте',f(s.words)],['Знаков с пробелами',f(s.chars)],['Знаков без пробелов',f(s.nosp)],['Со списком и аннотациями',f(s.all)],['Авторских листов',s.sheets.toFixed(2).replace('.',',')],['Страниц, примерно',s.pages]].map(([a,b])=>`<span>${a}</span><b>${b}</b>`).join('');
  updateCounts();renderNav()}

/* --- авторы, аффилиации --- */
function renderPeople(){const m=new Map();Object.values(App.projects).forEach(p=>p.authors.forEach(a=>{const n=clean(a.name);if(n&&!m.has(n))m.set(n,1)}));$('#people').innerHTML=[...m.keys()].map(n=>`<option value="${esc(n)}">`).join('')}
const inp=(L,i,f,v,ph,x='')=>`<input data-list="${L}" data-i="${i}" data-f="${f}" placeholder="${ph}" title="${ph}" value="${esc(v)}" ${x}>`;
const ctl=(L,i,n)=>`<button class="icon" data-act="moveItem" data-list="${L}" data-i="${i}" data-d="-1" title="Выше" ${i?'':'disabled'}>↑</button><button class="icon" data-act="moveItem" data-list="${L}" data-i="${i}" data-d="1" title="Ниже" ${i<n-1?'':'disabled'}>↓</button><button class="icon" data-act="delItem" data-list="${L}" data-i="${i}" title="Удалить">✕</button>`;
function renderAuthors(){Fx.list($('#authors'),()=>P().authors.map(a=>a.id),drawAuthors)}
function drawAuthors(){const p=P(),G=p.fmt.layout!=='classic',A=p.authors,open=App.openAuth||=new Set();
  $('#authors').innerHTML=A.map((a,i)=>`<div class="li"><div class="lirow"><span class="num">${i+1}.</span>${inp('authors',i,'name',a.name,G?'Имя Отчество Фамилия':'Фамилия И.О.','list="people"')}${inp('authors',i,'aff',a.aff,'№ афф.','class="narrow"')}</div>
  <div class="lirow">${inp('authors',i,'details',a.details,G?'учёная степень, звание, должность':'степень, звание, должность, организация, город')}</div>
  <details class="more" data-id="${a.id}" ${open.has(a.id)?'open':''}><summary>${G?'Английский вариант':'Имя на английском'}, почта, ORCID, SPIN</summary><div class="lirow">${inp('authors',i,'nameEn',a.nameEn,G?'Ivan I. Ivanov':'Ivanov I.I.')}${inp('authors',i,'email',a.email,'e-mail',a.email.trim()&&!emailOk(a.email.trim())?'class="inv"':'')}</div><div class="lirow">${inp('authors',i,'orcid',a.orcid,'ORCID 0000-0000-0000-0000',a.orcid.trim()&&!orcidOk(a.orcid.trim())?'class="inv"':'')}${inp('authors',i,'spin',a.spin,'SPIN 0000-0000')}</div>${G?`<div class="lirow">${inp('authors',i,'detailsEn',a.detailsEn||'','степень и звание на английском: Dr. Sci. (Med.), Professor')}</div>`:''}<label class="row"><input type="checkbox" data-act="corr" data-i="${i}" ${a.corr?'checked':''}> Автор для переписки</label></details>
  <div class="lirow" style="justify-content:flex-end;margin-top:4px">${ctl('authors',i,A.length)}</div></div>`).join('')||'<div class="empty">Авторов пока нет</div>'}
function renderAffs(){Fx.list($('#affs'),()=>P().affs.map(a=>a.id),drawAffs)}
function drawAffs(){const A=P().affs;$('#affs').innerHTML=A.map((a,i)=>`<div class="li"><div class="lirow"><span class="num">${i+1}</span>${inp('affs',i,'text',a.text,'Организация, город, страна')}</div><div class="lirow">${inp('affs',i,'textEn',a.textEn,'То же на английском')}${ctl('affs',i,A.length)}</div></div>`).join('')||'<div class="empty">Аффилиаций пока нет</div>'}

/* --- рисунки --- */
const curFig=()=>P().figs.find(f=>f.id===App.selFig);
const figLabel=(f,i)=>`Рис. ${i+1}${clean(f.caption)?'':', без подписи'}`;
function renderFigs(){const p=P();$('#figlist').innerHTML=p.figs.map((f,i)=>`<div class="thumb ${f.id===App.selFig?'sel':''}" data-act="selFig" data-id="${f.id}"><img src="${esc(f.data)}" alt=""><span>${figLabel(f,i)}</span></div>`).join('')||'<div class="empty">Перетащите изображения сюда, вставьте из буфера в текст или нажмите «Добавить рисунок»</div>';
  const f=curFig();$('#figedit').innerHTML=!f?'':`<label class="f">Подпись к рисунку ${p.figs.indexOf(f)+1}</label><input data-fig="caption" value="${esc(f.caption)}" spellcheck="true"><div class="row2"><div><label class="f">Подпись на английском</label><input data-fig="captionEn" value="${esc(f.captionEn)}" lang="en"></div><div><label class="f">Ширина на странице, %</label><input data-fig="width" type="number" min="10" max="100" step="5" value="${f.width}"></div></div><label class="f">Примечание, обозначения, источник</label><input data-fig="note" value="${esc(f.note)}"><div class="hint">${f.w} × ${f.h} пикс., при печати ${Math.round(f.w/(imgCm(f,p.fmt).w/2.54))} точек на дюйм${f.w/(imgCm(f,p.fmt).w/2.54)<200?'. Для печати журналы обычно просят от 300.':'.'}</div>`}
/* поворот из EXIF: Word его не учитывает, поэтому такие снимки перерисовываются */
function exifRotated(u){if(u[0]!==0xFF||u[1]!==0xD8)return false;const dv=new DataView(u.buffer,u.byteOffset,u.byteLength);let i=2;try{while(i<u.length-4){const m=dv.getUint16(i),n=dv.getUint16(i+2);if(m===0xFFE1&&dv.getUint32(i+4)===0x45786966){const t=i+10,le=dv.getUint16(t)===0x4949,o=t+dv.getUint32(t+4,le),c=dv.getUint16(o,le);for(let k=0;k<c;k++)if(dv.getUint16(o+2+k*12,le)===0x0112)return dv.getUint16(o+10+k*12,le)>1;return false}if((m&0xFF00)!==0xFF00||m===0xFFDA)return false;i+=2+n}}catch(e){}return false}
async function loadImage(file){const u=new Uint8Array(await file.arrayBuffer()),url=await bytesUrl(u,file.type||'image/png');
  const img=await new Promise((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=()=>rej(new Error('Не удалось прочитать изображение '+file.name));im.src=url});
  let w=img.naturalWidth||1200,h=img.naturalHeight||800;const max=3000,svg=/svg/.test(file.type),jpg=/jpe?g/.test(file.type);
  if(/^data:image\/(png|jpeg);/.test(url)&&w<=max&&h<=max&&!(jpg&&exifRotated(u)))return{data:url,w,h};
  const k=svg?2000/Math.max(w,h):Math.min(1,max/Math.max(w,h));w=Math.max(1,Math.round(w*k));h=Math.max(1,Math.round(h*k));
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;const g=cv.getContext('2d');if(jpg||svg){g.fillStyle='#fff';g.fillRect(0,0,w,h)}g.imageSmoothingQuality='high';g.drawImage(img,0,0,w,h);
  return{data:cv.toDataURL(jpg?'image/jpeg':'image/png',.93),w,h}}
async function addFigFiles(files){const p=P();if(!p)return;let n=0;const ids=[];for(const f of files){if(!/^image\//.test(f.type))continue;try{const im=await loadImage(f);const fig={id:uid(),data:im.data,w:im.w,h:im.h,caption:'',captionEn:'',note:'',width:100};p.figs.push(fig);ids.push(fig.id);App.selFig=fig.id;n++}catch(e){toast(e.message,true)}}if(n&&p===P()){renderFigs();renumber();markDirty();toast('Добавлено рисунков: '+n)}return ids}
async function replaceFig(file){const f=curFig();if(!f||!file)return;try{const im=await loadImage(file);Object.assign(f,{data:im.data,w:im.w,h:im.h});renderFigs();markDirty();toast('Файл рисунка заменён')}catch(e){toast(e.message,true)}}

/* --- таблицы --- */
const curTbl=()=>P().tables.find(t=>t.id===App.selTbl);
const tblLabel=(t,i)=>`Таблица ${i+1}${clean(t.title)?' – '+clean(t.title):''}`;
function renderTables(){const p=P();$('#tlist').innerHTML=p.tables.map((t,i)=>`<div class="${t.id===App.selTbl?'sel':''}" data-act="selTbl" data-id="${t.id}">${esc(tblLabel(t,i))}</div>`).join('')||'<div class="empty" style="padding:8px">Таблиц пока нет</div>';
  const t=curTbl();if(!t){$('#tedit').innerHTML='<div class="empty">Добавьте таблицу. Её можно заполнить вручную, из Excel, CSV или из буфера обмена.</div>';return}
  const cols=Math.max(1,...t.rows.map(r=>r.length)),op=(o,l,ti)=>`<button data-act="tblOp" data-op="${o}" title="${ti}">${l}</button>`;
  $('#tedit').innerHTML=`<label class="f" style="margin-top:0">Название таблицы</label><input data-tbl="title" value="${esc(t.title)}" spellcheck="true"><label class="f">Название на английском</label><input data-tbl="titleEn" value="${esc(t.titleEn)}" lang="en">
  <label class="row" style="margin:10px 0"><input type="checkbox" id="tblhdr" ${t.header?'checked':''}> Первая строка — заголовки столбцов</label>
  <div class="row">${op('addRow','+ строка','Добавить строку под текущей ячейкой')}${op('delRow','− строка','Удалить строку с текущей ячейкой')}${op('addCol','+ столбец','Добавить столбец справа от текущей ячейки')}${op('delCol','− столбец','Удалить столбец с текущей ячейкой')}${op('flip','Повернуть','Поменять местами строки и столбцы')}${op('clear','Очистить','Очистить все ячейки')}</div>
  <div class="row" style="margin-top:8px"><button data-act="tblXlsx">Из Excel или CSV…</button><button data-act="tblPaste">Вставить из буфера</button></div>
  <div class="gridwrap"><table class="grid">${t.rows.map((r,ri)=>`<tr class="${t.header&&ri===0?'hdr':''}">${Array.from({length:cols},(_,ci)=>`<td><input data-cell="${ri},${ci}" value="${esc(r[ci]||'')}" aria-label="Строка ${ri+1}, столбец ${ci+1}"></td>`).join('')}</tr>`).join('')}</table></div>
  <label class="f">Примечание под таблицей</label><input data-tbl="note" value="${esc(t.note)}">`}
function normRows(rows){rows=rows.map(r=>r.map(c=>String(c??'').trim()));while(rows.length&&rows[rows.length-1].every(c=>!c))rows.pop();rows=rows.filter(r=>r.some(c=>c));const cols=Math.max(0,...rows.map(r=>{let n=r.length;while(n&&!r[n-1])n--;return n}));return rows.map(r=>Array.from({length:cols},(_,i)=>r[i]||''))}
function setTableRows(rows){const t=curTbl();if(!t)return;rows=normRows(rows);if(!rows.length||!rows[0].length){toast('Таблица пустая',true);return}t.rows=rows;renderTables();markDirty();toast(`Загружено: ${rows.length} × ${rows[0].length}`)}
function focusCell(r,c){const el=$(`[data-cell="${r},${c}"]`);if(el){el.focus();el.select()}}

/* --- литература --- */
function renderRefs(){Fx.list($('#reflist'),()=>P().refs.map(r=>r.id),drawRefs)}
function drawRefs(){const p=P(),used=new Set(usedRefs(p)),n=p.refs.length;$('#reflist').innerHTML=n?p.refs.map((r,i)=>`<div class="refrow ${used.has('ref:'+r.id)?'':'un'}"><span class="num" title="${used.has('ref:'+r.id)?'':'На источник нет ссылки в тексте'}">${i+1}.</span><div class="grow"><textarea rows="2" data-list="refs" data-i="${i}" data-f="text" aria-label="Источник ${i+1}">${esc(r.text)}</textarea>${p.fmt.refsEn?`<textarea rows="2" data-list="refs" data-i="${i}" data-f="textEn" placeholder="${esc(p.fmt.layout==='classic'?(cyr(r.text)?translit(r.text):r.text):enRef(r))}">${esc(r.textEn)}</textarea>`:''}</div><button class="icon" data-act="citeRef" data-i="${i}" title="Вставить ссылку у курсора">[${i+1}]</button>${r.data?`<button class="icon" data-act="editRef" data-i="${i}" title="Изменить по полям">✎</button>`:''}${ctl('refs',i,n)}</div>`).join(''):'<div class="empty">Список литературы пуст</div>'}
function renderRefPane(){$$('.reftabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===App.refTab));const p=P(),n=p.refs.length+1,ed=App.editRef&&p.refs.find(r=>r.id===App.editRef);
  if(App.refTab==='search'){renderSearchPane();return}
  if(App.refTab==='quick'){$('#refpane').innerHTML=`<div class="qh" style="margin-bottom:6px"><label class="f" style="margin:0" for="qa">Вставьте готовые ссылки, DOI или PMID, каждый источник с новой строки</label>${tipBtn('Описания по DOI берутся из Crossref, по PMID из PubMed, для этого нужен интернет. Сюда же можно вставить текст в формате RIS или BibTeX из Zotero, Mendeley, eLibrary.')}</div><textarea id="qa" rows="4" placeholder="10.1093/milmed/usx086"></textarea>
   <div class="row" style="margin-top:8px"><button class="primary" data-act="quickAdd">Добавить</button><button data-act="refImport">Загрузить RIS, BibTeX, NBIB…</button><span class="hint" id="qamsg" style="margin:0"></span></div>`;return}
  const L={authors:'Авторы (Фамилия И.О., через запятую)',title:'Название',source:'Журнал, сборник или сайт; для книги «Город: Издательство», для диссертации «Город: Организация»',year:'Год',volume:'Том',issue:'Номер',pages:'Страницы; для книги их число',doi:'DOI',url:'Адрес страницы',accessed:'Дата обращения',degree:'Степень и вид: канд. мед. наук или автореф. канд. мед. наук',isbn:'ISBN'};
  const F=(k,wide)=>`<div${wide?' style="grid-column:1/-1"':''}><label class="f" style="margin-top:4px">${L[k]}</label><input data-sf="${k}"></div>`;
  $('#refpane').innerHTML=`<div class="row"><button data-act="fillDoi">Заполнить по DOI или PMID…</button></div><div class="row3"><div style="grid-column:1/-1"><label class="f" style="margin-top:4px">Тип источника</label><select data-sf="kind">${Object.entries(KINDS).map(([k,t])=>`<option value="${k}">${t}</option>`).join('')}</select></div>${F('authors',1)}${F('title',1)}${F('source',1)}${['year','volume','issue','pages','doi','accessed'].map(k=>F(k)).join('')}${F('url',1)}${F('degree',1)}${F('isbn')}</div>
   <div class="fmtprev" id="sfprev"></div><div class="row" style="margin-top:8px"><button class="primary" data-act="stepAdd">${ed?'Сохранить № '+(p.refs.indexOf(ed)+1):'Добавить № '+n}</button><button data-act="stepClear">${ed?'Отменить правку':'Очистить поля'}</button></div>`;
  if(ed)$$('[data-sf]').forEach(e=>e.value=ed.data[e.dataset.sf]||'');updateStepPrev()}
function stepFields(){const f={};$$('[data-sf]').forEach(el=>f[el.dataset.sf]=el.value);return f}
function updateStepPrev(){const e=$('#sfprev');if(e){const f=stepFields();for(const [k,on] of [['degree',f.kind==='d'&&P().fmt.layout!=='classic'],['isbn',f.kind==='b'&&P().fmt.layout!=='classic']])$(`[data-sf="${k}"]`).parentElement.hidden=!on;e.textContent=f.title||f.authors?refFor(f,P()):'Здесь появится оформленное описание'}}
async function addRefs(raw){const p=P();if(!raw.trim()){toast('Поле пустое',true);return}const msg=t=>{const e=$('#qamsg');if(e)e.textContent=t};
  const r=await addRefsText(raw,p,msg);msg('');if(p!==P()){App.projects[p.id]&&save(p.id,true);return}if($('#qa'))$('#qa').value='';renderRefs();renumber();markDirty();
  toast(r.fail?`Добавлено: ${r.ok+r.fail}. Для ${r.fail} описание получить не удалось, допишите его вручную.`:r.ok?`Добавлено источников: ${r.ok}`:'В тексте не нашлось источников',!!r.fail||!r.ok)}
async function refCheck(){const p=P();if(!p.refs.length){toast('Список литературы пуст',true);return}
  let stop=false;const fixes=[];
  openModal('Сверка с Crossref',`<div class="hint">Проверяется, что DOI существует и ведёт на ту же работу: сравниваются название, год, первый автор и том. Тексты описаний отправляются на api.crossref.org.</div><div id="rc"></div><div class="hint" id="rcs"></div>`,[['Закрыть',()=>{stop=true},'primary']],true);
  const ic={ok:'✓',warn:'!',bad:'!'};let cnt={ok:0,warn:0,bad:0};
  for(const [i,r] of p.refs.entries()){if(stop||$('#modal').hidden||!$('#rc'))return;$('#rcs').textContent=`Проверяю ${i+1} из ${p.refs.length}…`;let v;
    try{v=await checkRef(r)}catch(e){v={s:'warn',m:'Не удалось связаться с Crossref ('+(e.name==='AbortError'?'нет ответа':e.message)+').'}}
    if(!$('#rc'))return;cnt[v.s]++;const b=v.d&&(v.add||v.s!=='ok')?`<button data-fix="${fixes.push([r,v])-1}">${v.add?'Дописать DOI':'Взять описание из базы'}</button>`:'';
    $('#rc').insertAdjacentHTML('beforeend',`<div class="res"><div class="row" style="flex-wrap:nowrap;align-items:flex-start"><span class="ic ${v.s}">${ic[v.s]}</span><div class="grow"><b>${i+1}.</b> ${esc(r.text.slice(0,160))}${r.text.length>160?'…':''}<div class="hint ${v.s==='ok'?'':'w'}">${esc(v.m)}</div></div>${b}</div></div>`)}
  if($('#rcs'))$('#rcs').textContent=`Готово. Совпало: ${cnt.ok}, проверить вручную: ${cnt.warn}, вероятно ошибка: ${cnt.bad}.`;
  $('#rc').onclick=e=>{const b=e.target.closest('[data-fix]');if(!b)return;const[r,v]=fixes[+b.dataset.fix];if(v.add){r.text=clean(r.text).replace(/\.?$/,'. – DOI: '+v.d.doi+'.');if(r.data)r.data.doi=v.d.doi}else Object.assign(r,mkRef(v.d,p),{id:r.id,textEn:r.textEn});b.disabled=true;b.textContent='Готово';renderRefs();markDirty()}}

/* --- ссылки и вставки в текст --- */
/* невидимый знак \u200b ставится после меток, чтобы курсор не застревал; в сохранённый текст он не попадает */
const serialize=ed=>{if(!ed.querySelector('.fx,.xref'))return ed.innerHTML.replace(/\u200b/g,'');const c=ed.cloneNode(true);$$('.xref,.fx',c).forEach(x=>x.removeAttribute('title'));$$('.fx',c).forEach(f=>f.textContent='…');return c.innerHTML.replace(/\u200b/g,'')};
/* место для курсора рядом с формулой или ссылкой, стоящей с краю: без него Safari теряет вставленное после неё */
function padCaret(ed){const edge=n=>!n||n.nodeType===1&&/^(P|H4|UL|OL|DIV|BR)$/.test(n.tagName);$$('.fx,.xref',ed).forEach(x=>{if(edge(x.nextSibling))x.after('\u200b');if(edge(x.previousSibling))x.before('\u200b')})}
function commit(ed){const p=P(),h=serialize(ed);if(getHtml(p,ed.dataset.ed)===h)return false;setHtml(p,ed.dataset.ed,h);return true}
function renumber(silent){const p=P();if(!p)return;let changed=false;const eds=$$('#editor .ed');eds.forEach(ed=>{if(!silent&&commit(ed))changed=true});
  eds.forEach(ed=>{$$('.xref',ed).forEach(s=>paintXref(s,p));$$('.fx',ed).forEach(s=>paintFx(s,p));if(ed.querySelector('.xref')&&commit(ed))changed=true});if(changed&&!silent)markDirty()}
const caretOk=secOnly=>{const L=App.lastRange;return L&&document.contains(L.ed)&&L.ed.contains(L.range.startContainer)&&(!secOnly||L.ed.dataset.ed.startsWith('sec:'))};
function restoreCaret(){const L=App.lastRange,s=getSelection();L.ed.focus({preventScroll:true});s.removeAllRanges();s.addRange(L.range)}
/* вставка через execCommand, чтобы работала отмена ⌘Z */
function insertHtml(html,{sec,collapse=true}={}){if(!caretOk(sec)){toast(sec?'Сначала поставьте курсор в нужное место раздела статьи.':'Сначала поставьте курсор в текст.',true);return false}
  const ed=App.lastRange.ed;if(collapse)App.lastRange.range.collapse(false);restoreCaret();
  if(!document.execCommand('insertHTML',false,html)){const r=getSelection().getRangeAt(0),t=document.createElement('template');t.innerHTML=html;const last=t.content.lastChild;r.deleteContents();r.insertNode(t.content);if(last){r.setStartAfter(last);r.collapse(true)}}
  commit(ed);renumber(true);markDirty();return true}
function insertXrefs(refs,here){if(!refs.length)return false;if(!caretOk(1)){toast('Сначала поставьте курсор в нужное место раздела статьи.',true);return false}
  const L=App.lastRange,br=document.createRange();br.setStart(L.ed,0);br.setEnd(L.range.endContainer,L.range.endOffset);const last=br.toString().slice(-1);
  const isObj=!here&&/^(fig|tbl)/.test(refs[0]),paren=isObj&&last!=='('&&!/[(\[]/.test(last),pre=last&&!/[\s(\[\u00a0]/.test(last)?(here?'':' '):'';
  const html=refs.map(r=>{const s=mkXref(r,{here});s.textContent=(here?'▣ ':'')+xrefText(r);return s.outerHTML}).join(isObj?', ':' ');
  if(insertHtml(pre+(paren?'(':'')+html+(paren?')':'')+'\u200b',{sec:1})){toast(here?'Объект встанет в этом месте':'Ссылка вставлена');return true}return false}
function pickXref(){if(!caretOk(1)){toast('Сначала поставьте курсор в нужное место раздела статьи.',true);return}
  const p=P(),items=[...p.refs.map((r,i)=>['ref:'+r.id,'['+(i+1)+']',r.text]),...p.figs.map((f,i)=>['fig:'+f.id,'рис. '+(i+1),f.caption]),...p.tables.map((t,i)=>['tbl:'+t.id,'табл. '+(i+1),t.title]),...eqIds(p).map((e,i)=>['eq:'+e,'('+(i+1)+')','формула '+(i+1)])];
  if(!items.length){toast('Пока не на что ссылаться: добавьте источник, рисунок или таблицу.',true);return}
  const sel=new Set();openModal('Вставить ссылку',`<input id="xq" placeholder="Номер, автор, слово из названия"><div class="pick" id="xl"></div>`,[['Отмена',null],['Вставить',()=>{const q=$('#xq').value.trim();let r=items.filter(x=>sel.has(x[0])).map(x=>x[0]);
    if(!r.length&&/^[\d\s,;–-]+$/.test(q)){const n=expandCite(q);if(n.every(k=>p.refs[k-1]))r=n.map(k=>'ref:'+p.refs[k-1].id)}
    if(!r.length){const f=$$('#xl input');if(f.length===1)r=[f[0].value]}
    if(!r.length){toast('Отметьте хотя бы одну строку',true);return false}
    setTimeout(()=>{const k=t=>r.filter(x=>x.startsWith(t));for(const g of [k('ref:'),k('fig:'),k('tbl:'),k('eq:')])if(g.length)insertXrefs(g)},0)},'primary']]);
  const draw=()=>{const q=$('#xq').value.trim().toLowerCase(),num=/^\d+$/.test(q);$('#xl').innerHTML=items.filter(x=>!q||(num?x[1].replace(/\D/g,'')===q:/^[\d\s,;–-]+$/.test(q)?expandCite(q).includes(+x[1].replace(/\D/g,''))&&x[0].startsWith('ref:'):(x[1]+' '+x[2]).toLowerCase().includes(q))).map(x=>`<label><input type="checkbox" value="${x[0]}" ${sel.has(x[0])?'checked':''}><b style="white-space:nowrap">${x[1]}</b><span>${esc(x[2].slice(0,220))||'<i>без подписи</i>'}</span></label>`).join('')||'<div class="empty" style="padding:10px">Ничего не найдено</div>'};
  $('#xq').oninput=draw;$('#xq').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('#md-f .primary').click()}};$('#xl').onchange=e=>{e.target.checked?sel.add(e.target.value):sel.delete(e.target.value)};draw()}
const SYMS=[['Знаки','– — « » … № § ° ′ ″ ‰ • † ‡ © ® ™ € ₽'],['Математика','± × · ÷ = ≠ ≈ ≡ ≤ ≥ < > ∞ √ ∑ ∏ ∫ ∂ ∆ ∇ ∈ ∉ ⊂ ∪ ∩ ∅ → ← ↔ ⇒ ⇔ ↑ ↓ ∥ ⊥ ∠'],['Греческие','α β γ δ ε ζ η θ ι κ λ μ ν ξ π ρ σ τ υ φ χ ψ ω Γ Δ Θ Λ Ξ Π Σ Φ Ψ Ω'],['Латиница','Å Ø ø é è ê ë à á â ä ç ñ ö ü ß š ž č ć ł ı']];
function symbolBox(){if(!caretOk()){toast('Сначала поставьте курсор в текст.',true);return}openModal('Специальный символ',SYMS.map(([t,s])=>`<h4>${t}</h4><div class="syms">${s.split(' ').map(c=>`<button data-sym="${esc(c)}">${esc(c)}</button>`).join('')}</div>`).join('')+'<div class="row"><button data-sym="&nbsp;">Неразрывный пробел</button></div>');
  $('#md-b').onclick=e=>{const b=e.target.closest('[data-sym]');if(b){closeModal();insertHtml(esc(b.dataset.sym))}}}
function formulaBox(el){if(!el&&!caretOk()){toast('Сначала поставьте курсор в текст.',true);return}const p=P(),ed=el&&el.closest('.ed'),abs=(ed||App.lastRange.ed).dataset.ed.startsWith('abs');
  const T=[['Дробь','\\frac{a}{b}'],['Корень','\\sqrt{x}'],['Степень','x^{2}'],['Индекс','x_{i}'],['Сумма','\\sum_{i=1}^{n} x_{i}'],['Интеграл','\\int_{a}^{b} f(x)dx'],['Предел','\\lim_{x \\to 0}'],['Скобки','\\left( \\frac{a}{b} \\right)'],['Матрица','\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'],['Система','\\begin{cases} x, & x > 0 \\\\ 0, & x \\le 0 \\end{cases}'],['Среднее','\\bar{x}'],['Вектор','\\vec{F}'],['± ≤ ≈','\\pm \\le \\approx'],['Греческие','\\alpha \\beta \\sigma']];
  openModal(el?'Изменить формулу':'Формула',`<textarea id="fxt" rows="3" spellcheck="false" style="font-family:ui-monospace,Menlo,Consolas,monospace" placeholder="\\sigma = \\frac{M}{W_{x}} \\le [\\sigma]">${esc(el?el.dataset.tex:'')}</textarea><div class="row" style="margin-top:8px">${T.map(([l,t])=>`<button data-tex="${esc(t)}">${l}</button>`).join('')}</div><div class="fmtprev" id="fxp" style="font-size:22px;text-align:center;min-height:70px"></div><div class="hint w" id="fxe"></div>${abs?'':`<label class="row" style="margin-top:8px"><input type="checkbox" id="fxn" ${el&&el.dataset.eq?'checked':''}> Отдельной строкой, с номером</label>`}<div class="hint">Запись как в LaTeX. В Word формула останется формулой, её можно править.</div>`,
   [...(el?[['Удалить',()=>{el.remove();commit(ed);renumber()}]]:[]),['Отмена',null],[el?'Сохранить':'Вставить',()=>{const tex=$('#fxt').value.trim();if(!tex){toast('Формула пустая',true);return false}const eq=$('#fxn')&&$('#fxn').checked?(el&&el.dataset.eq||uid()):'';
     if(el){el.dataset.tex=tex;if(eq)el.dataset.eq=eq;else delete el.dataset.eq;commit(ed);renumber(true);markDirty()}else{const s=mkFx(tex,eq);s.textContent='…';setTimeout(()=>{insertHtml(s.outerHTML+'\u200b');renumber()},0)}},'primary']]);
  const t=$('#fxt'),draw=()=>{const r=parseTex(t.value);$('#fxp').innerHTML=t.value.trim()?mathHtml(t.value,true):'';$('#fxe').textContent=r.err.join('; ')};t.oninput=draw;draw();
  $('#md-b').onclick=e=>{const b=e.target.closest('[data-tex]');if(b){t.setRangeText(b.dataset.tex,t.selectionStart,t.selectionEnd,'end');t.focus();draw()}}}
async function linkBox(){if(!caretOk()){toast('Сначала поставьте курсор в текст или выделите слова.',true);return}const L=App.lastRange,txt=L.range.toString();let u=await askText('Адрес страницы','https://');if(!u||!/^https?:\/\/\S+\.\S+/.test(u=u.trim())){if(u&&u!=='https://')toast('Адрес должен начинаться с http:// или https://',true);return}insertHtml(`<a href="${esc(u)}">${esc(txt||u)}</a>`,{collapse:false})}

/* ===== инструменты ===== */
async function runTypo(){const p=P();if(!p)return;await snap(p);renumber(true);let n=0;const one=(k,ru)=>{const r=typoHtml(getHtml(p,k),ru);if(r.n){setHtml(p,k,r.html);n+=r.n}};one('absRu',true);one('absEn',false);p.sections.forEach(s=>one('sec:'+s.id,true));
  const f=(o,k)=>{if(!o[k])return;const v=typograf(o[k],{ru:cyr(o[k])});if(v!==o[k]){o[k]=v;n++}};for(const k of ['titleRu','kwRu',...EXTRA.map(e=>e[0])])f(p,k);p.figs.forEach(x=>{f(x,'caption');f(x,'note')});p.tables.forEach(x=>{f(x,'title');f(x,'note')});
  if(n){refresh();markDirty()}toast(n?`Исправлено мест: ${n}. Прежний текст — в «Истории версий».`:'Исправлять нечего')}
async function runLinkify(quiet){const p=P();if(!p)return 0;const res=p.sections.map(s=>linkifyHtml(s.html,p)),n=res.reduce((a,r)=>a+r.n,0);
  if(!n){if(!quiet)toast('Не связанных со списком номеров не нашлось');return 0}
  if(!quiet&&!await ask(`В тексте ${plural(n,'номер','номера','номеров')} вида [1] или «рис. 1», набранных вручную. Связать их со списком? Тогда они будут меняться сами при перестановке источников и рисунков.\n\nЕсли в квадратных скобках у вас стоят интервалы чисел, проверьте их после замены.`,'Связать'))return 0;
  await snap(p);p.sections.forEach((s,i)=>s.html=res[i].html);refresh();markDirty();toast('Связано ссылок: '+n);return n}
async function runOrder(by){const p=P();if(p.refs.length<2)return;const pl=plainCites(p);
  if(pl){const v=await dialog({title:'Сначала связать номера?',msg:`В тексте ${plural(pl,'номер','номера','номеров')} в скобках набрано вручную. Если не связать их со списком, после перестановки они будут указывать на чужие источники.`,buttons:[['Отмена',null],['Переставить без них','no'],['Связать и переставить','yes','primary']]});if(!v)return;if(v==='yes')await runLinkify(true)}
  const nw=by==='text'?orderByText(p):orderByAlpha(p);if(nw.every((r,i)=>r===p.refs[i])){toast('Источники уже стоят в этом порядке');return}
  await snap(p);const c=reorderRefs(p,nw);refresh();markDirty();toast('Источники переставлены, номера в тексте обновлены'+(c?`, в подписях тоже (${c})`:''))}
async function historyBox(){const p=P();if(!p)return;const list=await Store.snaps(p.id);
  openModal('История версий',list.length?`<div class="hint">Копия делается при открытии проекта, раз в 10 минут работы и перед массовыми правками.</div><div class="pick">${list.map(s=>`<label style="cursor:default;align-items:center"><span class="grow">${new Date(s.ts).toLocaleString('ru-RU',{dateStyle:'long',timeStyle:'short'})}<small class="hint" style="display:block;margin:0">${s.size>1e6?(s.size/1048576).toFixed(1)+' МБ':Math.round(s.size/1024)+' КБ'}</small></span><button data-v="copy" data-ts="${s.ts}">Открыть копией</button><button data-v="back" data-ts="${s.ts}">Вернуть</button></label>`).join('')}</div>`:'<div class="empty">Сохранённых версий пока нет. Первая появится через несколько минут работы.</div>',[['Сохранить версию сейчас',async()=>{await snap(p);toast('Версия сохранена')}],['Закрыть',null,'primary']]);
  $('#md-b').onclick=async e=>{const b=e.target.closest('[data-v]');if(!b)return;e.preventDefault();const o=await Store.snapGet(p.id,b.dataset.ts);if(!o){toast('Версия не читается',true);return}const q=migrate(o);closeModal();
    if(b.dataset.v==='copy'){q.id=uid();q.name=tabName(q)+' (версия '+fmtDate(+b.dataset.ts)+')';q.nameSet=true;await addProject(q,'Версия открыта отдельным проектом')}
    else{await snap(p);q.id=p.id;App.projects[p.id]=q;refresh();markDirty();toast('Версия возвращена')}}}

/* --- поиск и замена --- */
const Find={hits:[],i:-1,
  scan(){this.hits=[];const q=$('#fnd').value;if(q){const cs=$('#fndcase').checked,N=s=>{s=s.replace(/\u00a0/g,' ');return cs?s:s.toLowerCase()},nq=N(q);
      $$('#editor .ed').forEach(ed=>{const g=new Map();textNodes(ed).forEach(t=>{const b=t.parentElement.closest('p,h4,li,.ed');if(!g.has(b))g.set(b,[]);g.get(b).push(t)});
        g.forEach(ns=>{const s=N(ns.map(n=>n.nodeValue).join(''));for(let k=0;(k=s.indexOf(nq,k))>=0;k+=nq.length){const r=document.createRange(),at=(o,end)=>{for(const n of ns){const l=n.nodeValue.length;if(end?o<=l:o<l)return[n,o];o-=l}return[ns[ns.length-1],ns[ns.length-1].nodeValue.length]};r.setStart(...at(k));r.setEnd(...at(k+nq.length,1));this.hits.push(r)}})})}
    if(window.CSS&&CSS.highlights&&window.Highlight){if(this.hits.length)CSS.highlights.set('find',new Highlight(...this.hits));else CSS.highlights.delete('find')}
    this.msg()},
  msg(){$('#fndmsg').textContent=!$('#fnd').value?'':this.hits.length?(this.i>=0?this.i+1+' из ':'найдено ')+this.hits.length:'не найдено'},
  go(d){if(!this.hits.length){this.scan();if(!this.hits.length)return}this.i=(this.i+d+this.hits.length*2)%this.hits.length;const r=this.hits[this.i],fc=Focus.id&&(r.startContainer.nodeType===1?r.startContainer:r.startContainer.parentElement).closest('#editor>.card');if(fc&&fc.id!==Focus.id)Focus.go(fc.id,1);const b=r.getBoundingClientRect(),e=$('#editor'),eb=e.getBoundingClientRect();e.scrollTop+=b.top-eb.top-eb.height/3;const s=getSelection();s.removeAllRanges();s.addRange(r.cloneRange());this.msg()},
  put(r){const ed=r.startContainer.parentElement.closest('.ed'),s=getSelection();ed.focus({preventScroll:true});s.removeAllRanges();s.addRange(r);const v=$('#rpl').value;document.execCommand(v?'insertText':'delete',false,v);commit(ed)},
  one(){if(this.i<0){this.go(1);return}const k=this.i;if(!this.hits[k])return;this.put(this.hits[k]);markDirty();this.i=-1;this.scan();if(this.hits.length){this.i=k-1;this.go(1)}},
  async all(){this.scan();const n=this.hits.length;if(!n){toast('Не найдено',true);return}await snap();for(let i=n-1;i>=0;i--)this.put(this.hits[i]);this.i=-1;this.scan();markDirty();toast('Заменено: '+n)},
  open(){if(!P())return;$('#findbar').hidden=false;const s=getSelection().toString();if(s&&s.length<80&&!s.includes('\n'))$('#fnd').value=s;$('#fnd').focus();$('#fnd').select();this.i=-1;this.scan()},
  close(){$('#findbar').hidden=true;if(window.CSS&&CSS.highlights)CSS.highlights.delete('find')}};

/* --- оформление и настройки --- */
function formatBox(){const p=P();if(!p)return;const F=p.fmt,num=(k,l,min,max,st)=>`<div><label class="f">${l}</label><input type="number" data-fmt="${k}" min="${min}" max="${max}" step="${st}" value="${F[k]}"></div>`,sel=(k,l,o)=>`<div><label class="f">${l}</label><select data-fmt="${k}">${o.map(([v,t])=>`<option value="${v}" ${String(F[k])===String(v)?'selected':''}>${t}</option>`).join('')}</select></div>`,chk=(k,l)=>`<label class="row" style="margin-top:8px"><input type="checkbox" data-fmt="${k}" ${F[k]?'checked':''}> ${l}</label>`;
  const own=App.settings.presets||{};
  openModal('Оформление документа',`<div class="qh" style="margin-bottom:6px"><label class="f" style="margin:0" for="fpre">Готовый набор</label>${tipBtn('Формат документа, по ГОСТу или прежний, выбирается справа в разделе «Экспорт». ГОСТ Р 7.0.7-2021 задаёт состав, порядок и запись сведений. Шрифт, поля и интервал в нём не указаны, их берут из требований журнала. Если предел объёма равен 0, он не проверяется.')}</div><select id="fpre"><option value="">Выберите, чтобы применить…</option>${[...Object.keys(PRESETS)].map(k=>`<option value="p:${esc(k)}">${esc(k)}</option>`).join('')}${Object.keys(own).map(k=>`<option value="u:${esc(k)}">Мой: ${esc(k)}</option>`).join('')}</select>
  <div class="row3">${sel('font','Шрифт',FONTS.map(f=>[f,f]))}${num('size','Кегль, пт',8,20,.5)}${num('line','Межстрочный интервал',1,3,.05)}${num('indent','Абзацный отступ, см',0,3,.05)}${num('capSize','Кегль подписей, пт',8,16,.5)}${num('tblSize','Кегль таблиц, пт',7,16,.5)}</div>
  <div class="row3" style="grid-template-columns:repeat(4,1fr)">${num('mt','Поле сверху, см',.5,5,.1)}${num('mb','Снизу',.5,5,.1)}${num('ml','Слева',.5,5,.1)}${num('mr','Справа',.5,5,.1)}</div>
  <div class="row3">${sel('headAlign','Заголовки разделов',[['center','по центру'],['left','слева'],['indent','с абзацного отступа']])}${sel('pageNum','Номера страниц (в DOCX)',[['center','внизу по центру'],['right','внизу справа'],['none','без номеров']])}<div><label class="f">Заголовок списка</label><input data-fmt="refsTitle" value="${esc(F.refsTitle)}"></div></div>
  ${chk('headCaps','Заголовки прописными буквами')}${chk('showType','Печатать тип рукописи в начале')}${chk('citeMerge','Объединять соседние ссылки: [1] [2] [3] → [1–3]')}${chk('enCaptions','Подписи рисунков и таблиц на двух языках')}${chk('refsEn','Добавить список References (если перевода нет, берётся транслитерация)')}
  <h4 style="margin-top:18px">Требования журнала для проверки готовности</h4><div class="row3" style="grid-template-columns:repeat(5,1fr)">${num('minAbs','Аннотация от, зн.',0,5000,50)}${num('maxAbsW','Аннотация до, слов',0,1000,10)}${num('kwMin','Слов от',0,20,1)}${num('kwMax','Слов до',1,30,1)}${num('maxChars','Объём до, зн.',0,500000,1000)}</div>`,
  [['Сохранить как мой набор…',async()=>{const n=await askText('Название набора','');if(n&&n.trim()){(App.settings.presets||={})[n.trim()]={...F};saveSettings();toast('Набор сохранён')}return false}],['Готово',null,'primary']],true);
  $('#md-b').onchange=e=>{const t=e.target;if(t.id==='fpre'){if(!t.value)return;const o=t.value[0]==='p'?PRESETS[t.value.slice(2)]:own[t.value.slice(2)],keep={refStyle:F.refStyle,layout:F.layout};Object.assign(F,FMT_DEF,LAYOUTS[F.layout],keep,o)}
    else{const k=t.dataset.fmt;if(!k)return;if(t.type==='checkbox')F[k]=t.checked;else if(t.type==='number'){const v=parseFloat(t.value);if(!isFinite(v)){t.value=F[k];return}F[k]=Math.min(+t.max,Math.max(+t.min,v));t.value=F[k]}else F[k]=t.value}
    if(restyleRefs(p)||t.dataset.fmt==='refsEn'||t.id==='fpre'){renderRefs();$('#refstyle').value=F.refStyle}markDirty();if(t.id==='fpre'){refresh();formatBox()}}}
const SC=()=>[[MOD+'S','Сохранить'],[MOD+'F','Найти и заменить'],[MOD+'P','Предпросмотр'],[MOD+SHIFT+'E','Сформировать DOCX'],[MOD+SHIFT+'K','Вставить ссылку на источник, рисунок, таблицу'],[MOD+'1…9','Перейти к разделу слева'],[MOD+SHIFT+'F','Режим фокуса, выход по Esc'],[MOD+'B, I, U','Полужирный, курсив, подчёркнутый'],['F2','Переименовать проект'],[ALT+'N','Новый проект'],[ALT+'W','Закрыть проект'],[MOD+',','Настройки']];
function settingsBox(){const S=App.settings;openModal('Настройки',`<label class="f" style="margin-top:0">Тема</label><select id="set-th"><option value="auto">Как в системе</option><option value="light">Светлая</option><option value="dark">Тёмная</option></select>
  <label class="row" style="margin-top:14px"><input type="checkbox" id="set-as" ${S.autosave?'checked':''}> Сохранять автоматически</label><label class="row" style="margin-top:8px"><input type="checkbox" id="set-sc" ${S.shortcuts?'checked':''}> Быстрые клавиши</label>
  <div style="margin-top:14px">${SC().map(([k,t])=>`<div class="row" style="padding:4px 0;border-bottom:1px solid var(--line)"><b style="width:120px">${k}</b><span>${t}</span></div>`).join('')}</div><div class="hint" style="margin-top:12px">Статейник ${VERSION}${Native?', приложение для Mac':', в браузере'}</div>`);
  $('#set-th').value=S.theme;$('#md-b').onchange=()=>{S.theme=$('#set-th').value;S.shortcuts=$('#set-sc').checked;const was=S.autosave;S.autosave=$('#set-as').checked;saveSettings();applyTheme();updateSaveState();if(S.autosave&&!was)App.dirty.forEach(schedule)}}
const darkMq=window.matchMedia('(prefers-color-scheme: dark)');
/* на время смены темы переходы выключены, иначе кнопки застревают между цветами */
function applyTheme(){const t=App.settings.theme,R=document.documentElement,v=t==='dark'||t==='auto'&&darkMq.matches?'dark':'light';if(R.dataset.theme===v)return;R.classList.add('still');R.dataset.theme=v;void R.offsetWidth;R.classList.remove('still');if(Native)Native.call('theme',{dark:v==='dark'})}
if(darkMq.addEventListener)darkMq.addEventListener('change',applyTheme);

/* --- экспорт --- */
function openPreview(){const p=P();if(!p)return false;renumber(true);const pg=$('#pv-page'),F=p.fmt;pg.style.cssText=pageCss(F);pg.innerHTML=toHtml(buildDoc(p),p);
  let st=$('#pagecss');if(!st){st=document.createElement('style');st.id='pagecss';document.head.appendChild(st)}
  st.textContent=Native?'':`@media print{@page{size:A4;margin:${F.mt}cm ${F.mr}cm ${F.mb}cm ${F.ml}cm;${F.pageNum==='none'?'':`@bottom-${F.pageNum}{content:counter(page);font:12pt '${F.font}',serif}`}}}`;
  $('#preview').hidden=false;return true}
async function printDoc(pdf){const p=P();if(!openPreview())return;await Promise.all($$('#pv-page img').map(i=>i.decode?i.decode().catch(()=>{}):0));await new Promise(r=>setTimeout(r,80));
  if(!Native){if(pdf)toast('В окне печати выберите «Сохранить как PDF»');const t=document.title;document.title=safeName(p.titleRu||tabName(p));window.print();setTimeout(()=>document.title=t,500);return}
  const r=await Native.call(pdf?'pdf':'print',{name:safeName(p.titleRu||tabName(p))+'.pdf',margins:[p.fmt.mt,p.fmt.mr,p.fmt.mb,p.fmt.ml]});
  if(r&&r.error)toast('Не удалось напечатать: '+r.error,true);else if(r==='saved')toast('PDF сохранён');else if(r==='panel')toast('Сохраните PDF через окно печати: слева внизу «PDF»',true)}
$('#dfmt').addEventListener('change',async e=>{const p=P(),id=e.target.value;if(!p||!id)return;await snap(p);setFormat(p,id);refresh();updateStatus();markDirty();toast('Формат: '+FORMATS[id][0])});
async function exportAs(kind){let p=P();if(!p)return;renumber(true);const as=/^as:(.+)$/.exec(kind);if(as){p=inFormat(p,as[1]);kind='docx'}const n=safeName(p.titleRu||tabName(p)),text=(s,t)=>new Blob([s],{type:t+';charset=utf-8'});
  try{switch(kind){
    case'docx':return await saveFile(buildDocx(p),n+(as?{g5:' (ГОСТ)',g100:' (ГОСТ, 7.0.100)',old:' (прежний вид)'}[as[1]]:'')+'.docx','DOCX');
    case'blind':return await saveFile(buildDocx(p,'blind'),n+' (без авторов).docx','DOCX без авторов');
    case'html':return await saveFile(text(htmlFile(p,buildDoc(p)),'text/html'),n+'.html','HTML');
    case'md':return await saveFile(text(toText(buildDoc(p),true),'text/markdown'),n+'.md','Markdown');
    case'txt':return await saveFile(text('\ufeff'+toText(buildDoc(p),false),'text/plain'),n+'.txt','текст');
    case'ris':return p.refs.length?await saveFile(text(toRis(p),'application/x-research-info-systems'),n+'.ris','список литературы'):toast('Список литературы пуст',true);
    case'figs':return p.figs.length?await saveFile(zip([...p.figs.map((f,i)=>({name:`рис_${i+1}.${imgExt(f.data).replace('jpeg','jpg')}`,data:b64bytes(f.data.split(',')[1])})),{name:'подписи.txt',data:'\ufeff'+p.figs.map((f,i)=>`Рис. ${i+1}. ${clean(f.caption)}`).join('\r\n')}]),n+' рисунки.zip','рисунки'):toast('Рисунков нет',true);
    case'proj':return await exportProject(p)}}
  catch(e){logError(e.stack||e);toast('Не удалось сформировать файл: '+e.message,true)}}
const exportProject=p=>saveFile(new Blob([JSON.stringify({format:'statejnik',version:2,project:p})],{type:'application/json'}),safeName(tabName(p))+'.stj.json','файл проекта');
function exportBox(){if(!P())return;openModal('Другие форматы',[...Object.entries(FORMATS).filter(([k])=>k!==formatOf(P())).map(([k,f])=>['as:'+k,'DOCX: '+f[0][0].toLowerCase()+f[0].slice(1),f[1]]),['blind','DOCX без авторов','для слепого рецензирования: без имён, организаций, финансирования и вклада авторов'],['html','HTML','одна страница с рисунками внутри'],['md','Markdown','разметка для GitHub, Obsidian, Pandoc'],['txt','Простой текст','без оформления, таблицы через табуляцию'],['figs','Рисунки архивом','отдельные файлы и список подписей'],['ris','Список литературы, RIS','для Zotero, Mendeley, EndNote'],['proj','Файл проекта','чтобы открыть статью на другом компьютере']].map(([k,t,d])=>`<button class="opt" data-exp="${k}"><span>${t}<small>${d}</small></span></button>`).join(''),[['Закрыть',null]]);
  $('#md-b').onclick=e=>{const b=e.target.closest('[data-exp]');if(b){closeModal();exportAs(b.dataset.exp)}}}

/* --- открытие файлов --- */
async function onTableFile(f){if(!f)return;try{const rows=/\.xlsx$/i.test(f.name)?await readXlsx(await f.arrayBuffer()):parseDelimited(await fileText(f));if(rows)setTableRows(rows)}catch(e){toast(e.message||'Не удалось прочитать файл',true)}}
async function onDocx(f){if(!f)return;toast('Разбираю документ…');try{const{p,info}=await readDocx(await f.arrayBuffer(),f.name);await addProject(p);const L=[['Разделов',info.sections],['Рисунков',info.figs],['Таблиц',info.tables],['Источников',info.refs],['Ссылок в тексте связано',info.links]];
    openModal('Статья загружена',`<div id="stats2" style="display:grid;grid-template-columns:1fr auto;gap:4px 12px">${L.map(x=>`<span>${x[0]}</span><b>${x[1]}</b>`).join('')}</div><p>Проверьте, что название, авторы и разделы попали на свои места.${info.rest?` ${plural(info.rest,'абзац','абзаца','абзацев')} распознать не удалось, они лежат в «Заметках».`:''}${info.lostImg.length?` Не прочитаны рисунки: ${info.lostImg.length} (формат ${esc([...new Set(info.lostImg)].join(', '))}), добавьте их вручную.`:''}</p>`)}
  catch(e){logError(e.stack||e);toast('Не удалось прочитать документ: '+e.message+(/\.doc$/i.test(f.name)?'. Сохраните его в Word как .docx.':''),true)}}
async function onProjFile(f){if(!f)return;try{let j;try{j=JSON.parse(await f.text())}catch(e){throw new Error('Файл повреждён или это не проект Статейника')}
  if(j&&j.format==='statejnik-all'&&Array.isArray(j.projects)){const L=j.projects.filter(p=>p&&typeof p==='object').map(p=>migrate(p,false)),same=L.filter(p=>App.projects[p.id]);let mode='new';
    if(same.length){mode=await dialog({title:'Часть проектов уже есть',msg:`В файле ${plural(L.length,'проект','проекта','проектов')}, из них ${same.length} уже есть здесь. Заменить их версиями из файла?`,buttons:[['Отмена',null],['Оставить свои','new'],['Заменить','all','primary']]});if(!mode)return}
    let n=0;for(const p of L){if(App.projects[p.id]){if(mode==='new')continue;await snap(App.projects[p.id])}App.projects[p.id]=p;await Store.put(p);App.dirty.delete(p.id);n++}if(App.cur)refresh();renderStartList();toast('Загружено проектов: '+n);return}
  if(!j||j.format!=='statejnik'||!j.project)throw new Error('Это не файл проекта Статейника');const p=migrate(j.project,false),old=App.projects[p.id];
  if(old){const v=await dialog({title:'Такой проект уже есть',msg:'Заменить его версией из файла или открыть файл отдельной копией?',buttons:[['Отмена',null],['Открыть копией','copy'],['Заменить','replace','primary']]});if(!v)return;if(v==='copy'){p.id=uid();p.name=tabName(p)+' (копия)';p.nameSet=true}else await snap(old)}
  await addProject(p,'Проект открыт из файла')}catch(e){toast(e.message,true)}}

/* ===== действия ===== */
const moveIn=(a,i,d)=>{const j=i+d;if(i<0||j<0||j>=a.length)return false;[a[i],a[j]]=[a[j],a[i]];return true};
const NEED=msg=>{toast(msg,true)};
const actions={
  showStart,newProject:()=>createProject(P()?P().type:TYPES[0]),newType:e=>createProject(e.dataset.type),save:()=>save(),tab:e=>{if(e.dataset.id!==App.cur)switchTo(e.dataset.id)},closeTab:e=>closeTab(e.dataset.id),
  settings:settingsBox,format:formatBox,history:historyBox,exportMore:exportBox,find:()=>Find.open(),findNext:()=>Find.go(1),findPrev:()=>Find.go(-1),findClose:()=>Find.close(),replOne:()=>Find.one(),replAll:()=>Find.all(),typo:runTypo,linkify:()=>runLinkify(),
  focus:()=>Focus.toggle(),focusPrev:()=>Focus.step(-1),focusNext:()=>Focus.step(1),
  nav:e=>goTo(e.dataset.id),goto:e=>goTo(e.dataset.id),preview:openPreview,closePreview:()=>{$('#preview').hidden=true},docx:()=>exportAs('docx'),pdf:()=>printDoc(true),print:()=>printDoc(false),
  addAuthor:()=>{const p=P();p.authors.push({id:uid(),name:'',aff:p.affs.length?'1':'',details:'',detailsEn:'',nameEn:'',email:'',orcid:'',spin:'',corr:!p.authors.length});renderAuthors();markDirty();$$('#authors input[data-f=name]').pop().focus()},
  addAff:()=>{P().affs.push({id:uid(),text:'',textEn:''});renderAffs();markDirty();$$('#affs input[data-f=text]').pop().focus()},
  noConflict:()=>{const p=P(),m=p.authors.filter(a=>a.name.trim()).length>1;p.conflict=m?'Авторы заявляют об отсутствии конфликта интересов.':'Автор заявляет об отсутствии конфликта интересов.';if(p.fmt.layout!=='classic')p.conflictEn=m?'The authors declare no conflicts of interests.':'The author declares no conflicts of interests.';for(const k of ['conflict','conflictEn']){const e=$(`#editor [data-k="${k}"]`);if(e)e.value=p[k]}markDirty()},
  corr:e=>{const p=P();p.authors.forEach((a,i)=>a.corr=i===+e.dataset.i&&e.checked);renderAuthors();markDirty()},
  delItem:async e=>{const p=P(),L=e.dataset.list,i=+e.dataset.i,o=p[L][i];if(!o)return;if(clean(o.name||o.text)&&!await ask({refs:'Удалить источник № '+(i+1)+'?',authors:'Удалить автора «'+clean(o.name)+'»?',affs:'Удалить аффилиацию '+(i+1)+'?'}[L]))return;
    if(L==='refs'){const rest=p.refs.filter(r=>r!==o);const re=[...rest,o];reorderRefs(p,re);p.refs=rest}else p[L].splice(i,1);
    if(L==='affs')p.authors.forEach(a=>a.aff=affNums(a).map(Number).filter(n=>n!==i+1).map(n=>n>i+1?n-1:n).join(', '));rerenderList(L);renumber();markDirty()},
  moveItem:e=>{const p=P(),L=e.dataset.list,i=+e.dataset.i,d=+e.dataset.d;if(L==='refs'){const a=[...p.refs];if(!moveIn(a,i,d))return;reorderRefs(p,a)}else if(!moveIn(p[L],i,d))return;
    if(L==='affs')p.authors.forEach(a=>a.aff=affNums(a).map(n=>+n===i+1?i+d+1:+n===i+d+1?i+1:+n).sort((x,y)=>x-y).join(', '));rerenderList(L);renumber();markDirty()},
  addSec:async()=>{const p=P(),t=await askText('Новый раздел','');if(!t||!t.trim())return;const s={id:uid(),title:t.trim(),html:''};const k=p.sections.findIndex(x=>/^(заключение|выводы?)$/i.test(clean(x.title)));p.sections.splice(k<0?p.sections.length:k,0,s);refresh(()=>goTo('sec-'+s.id));markDirty()},
  delSec:async e=>{const p=P(),i=p.sections.findIndex(s=>s.id===e.dataset.id);if(i<0)return;if(htmlText(p.sections[i].html)){if(!await ask(`Удалить раздел «${p.sections[i].title}» вместе с текстом?`))return;await snap(p)}p.sections.splice(i,1);refresh();renumber();markDirty()},
  moveSec:e=>{const p=P(),i=p.sections.findIndex(s=>s.id===e.dataset.id);if(moveIn(p.sections,i,+e.dataset.d)){refresh(()=>goTo('sec-'+e.dataset.id));renumber();markDirty()}},
  addFig:()=>pickFiles('#file-img',['png','jpg','jpeg','gif','webp','bmp','tif','tiff','heic','svg'],true,addFigFiles),
  replFig:()=>{if(!curFig())return NEED('Выберите рисунок');App.replFig=true;pickFiles('#file-img',['png','jpg','jpeg','gif','webp','bmp','tif','tiff','heic','svg'],false,f=>{App.replFig=false;replaceFig(f[0])})},
  selFig:e=>{App.selFig=e.dataset.id;renderFigs()},
  delFig:async()=>{const p=P(),i=p.figs.indexOf(curFig());if(i<0)return NEED('Выберите рисунок');if(!await ask('Удалить рисунок '+(i+1)+'?'))return;await snap(p);p.figs.splice(i,1);App.selFig=(p.figs[i]||p.figs[i-1]||{}).id||null;renderFigs();renumber();markDirty()},
  moveFig:e=>{const p=P();if(moveIn(p.figs,p.figs.indexOf(curFig()),+e.dataset.d)){renderFigs();renumber();markDirty()}},
  xrefFig:()=>curFig()?insertXrefs(['fig:'+App.selFig]):NEED('Выберите рисунок'),hereFig:()=>curFig()?insertXrefs(['fig:'+App.selFig],true):NEED('Выберите рисунок'),
  addTbl:()=>{const p=P(),t={id:uid(),title:'',titleEn:'',note:'',header:true,rows:Array.from({length:3},()=>['','',''])};p.tables.push(t);App.selTbl=t.id;App.cell=null;renderTables();renumber();markDirty()},
  selTbl:e=>{App.selTbl=e.dataset.id;App.cell=null;renderTables()},
  delTbl:async()=>{const p=P(),i=p.tables.indexOf(curTbl());if(i<0)return NEED('Выберите таблицу');if(!await ask('Удалить таблицу '+(i+1)+'?'))return;await snap(p);p.tables.splice(i,1);App.selTbl=(p.tables[i]||p.tables[i-1]||{}).id||null;renderTables();renumber();markDirty()},
  moveTbl:e=>{const p=P();if(moveIn(p.tables,p.tables.indexOf(curTbl()),+e.dataset.d)){renderTables();renumber();markDirty()}},
  xrefTbl:()=>curTbl()?insertXrefs(['tbl:'+App.selTbl]):NEED('Выберите таблицу'),hereTbl:()=>curTbl()?insertXrefs(['tbl:'+App.selTbl],true):NEED('Выберите таблицу'),
  tblOp:async e=>{const t=curTbl();if(!t)return;const cols=Math.max(1,...t.rows.map(r=>r.length));t.rows.forEach(r=>{while(r.length<cols)r.push('')});let[r,c]=App.cell||[t.rows.length-1,cols-1];r=Math.min(r,t.rows.length-1);c=Math.min(c,cols-1);
    switch(e.dataset.op){case'addRow':t.rows.splice(++r,0,Array(cols).fill(''));break;
      case'delRow':if(t.rows.length<2)return;if(t.rows[r].some(x=>x)&&!await ask(`Удалить строку ${r+1}?`))return;t.rows.splice(r,1);r=Math.max(0,r-1);break;
      case'addCol':c++;t.rows.forEach(x=>x.splice(c,0,''));break;
      case'delCol':if(cols<2)return;if(t.rows.some(x=>x[c])&&!await ask(`Удалить столбец ${c+1}?`))return;t.rows.forEach(x=>x.splice(c,1));c=Math.max(0,c-1);break;
      case'flip':t.rows=t.rows[0].map((_,i)=>t.rows.map(x=>x[i]));[r,c]=[c,r];break;
      case'clear':if(!await ask('Очистить все ячейки таблицы?','Очистить'))return;t.rows=t.rows.map(x=>x.map(()=>''))}
    renderTables();markDirty();focusCell(r,c)},
  tblXlsx:()=>pickFiles('#file-xlsx',['xlsx','csv','tsv','txt'],false,fs=>onTableFile(fs[0])),
  tblPaste:async()=>{let s='';try{s=await navigator.clipboard.readText()}catch(e){}if(s&&s.trim()){const t=curTbl();if(t.rows.flat().some(x=>x)&&!await ask('Заменить содержимое таблицы данными из буфера?','Заменить'))return;setTableRows(parseDelimited(s));return}
    openModal('Вставка таблицы','<div class="hint">Скопируйте ячейки в Excel, Numbers или Word и вставьте сюда.</div><textarea id="pastearea" rows="8" style="margin-top:10px"></textarea>',[['Отмена',null],['Вставить',()=>{const s=$('#pastearea').value;if(s.trim())setTableRows(parseDelimited(s))},'primary']])},
  refTab:e=>{App.refTab=e.dataset.t;renderRefPane();Fx.show($('#refpane'))},srGo:()=>{Srch.q=$('#srq').value;runSearch()},srMore:()=>runSearch(true),srAdd:e=>addFound(+e.dataset.i,e),srWeb:e=>{Srch.q=$('#srq').value;searchWeb(e.dataset.w)},findArticles:()=>{if(!P())return;App.refTab='search';renderRefPane();goTo('s-refs');setTimeout(()=>{const q=$('#srq');if(q){q.scrollIntoView({block:'center'});q.focus()}},60)},
  quickAdd:()=>addRefs($('#qa').value),refImport:()=>pickFiles('#file-refs',['ris','bib','nbib','txt'],false,async f=>addRefs(await fileText(f[0]))),refOrder:e=>runOrder(e.dataset.by),refCheck,
  stepAdd:()=>{const p=P(),f=stepFields();if(!clean(f.title)){toast('Укажите хотя бы название источника',true);return}const nw=mkRef(f,p),ed=App.editRef&&p.refs.find(r=>r.id===App.editRef);if(ed)Object.assign(ed,nw,{id:ed.id,textEn:ed.textEn});else p.refs.push(nw);App.editRef=null;renderRefs();renderRefPane();markDirty();toast(ed?'Источник изменён':'Источник добавлен')},
  stepClear:()=>{App.editRef=null;renderRefPane()},editRef:e=>{App.editRef=P().refs[+e.dataset.i].id;App.refTab='step';renderRefPane();$('#refpane').scrollIntoView({block:'center'})},
  fillDoi:async()=>{const s=await askText('DOI или PMID','');if(!s||!s.trim())return;const doi=extractDoi(s),pm=/(\d{5,8})\s*$/.exec(s);let d=null;try{d=doi?await byDoi(doi):pm?await byPmid(pm[1]):null}catch(e){toast('Нет связи с базой: '+e.message,true);return}if(!d){toast('Запись не найдена',true);return}$$('[data-sf]').forEach(e=>e.value=d[e.dataset.sf]||'');updateStepPrev()},
  citeRef:e=>{const r=P().refs[+e.dataset.i];if(r&&insertXrefs(['ref:'+r.id]))renderRefs()},
  stClose:()=>{if(App.cur)$('#start').hidden=true},stOpen:()=>App.projects[App.stSel]?switchTo(App.stSel):NEED('Выберите проект в списке'),
  stDup:async()=>{const p=App.projects[App.stSel];if(!p)return NEED('Выберите проект в списке');const q=migrate(JSON.parse(JSON.stringify(p)));q.id=uid();q.name=tabName(p)+' (копия)';q.nameSet=true;q.created=q.modified=Date.now();await addProject(q,'Создана копия проекта')},
  stDelete:async()=>{const id=App.stSel,p=App.projects[id];if(!p)return NEED('Выберите проект в списке');if(!await ask(Native?`Удалить проект «${tabName(p)}»? Его файл переместится в Корзину.`:`Удалить проект «${tabName(p)}» вместе с историей версий? Вернуть его будет нельзя.`))return;
    clearTimeout(App.timers[id]);App.dirty.delete(id);try{await Store.del(id)}catch(e){toast('Не удалось удалить: '+e.message,true);return}delete App.projects[id];App.stSel=null;App.open=App.open.filter(x=>x!==id);if(App.cur===id)leaveTo(App.open[0]);persistOpen();renderTabs();showStart()},
  stExport:()=>App.projects[App.stSel]?exportProject(App.projects[App.stSel]):NEED('Выберите проект в списке'),
  stBackup:async()=>{const L=Object.values(App.projects);if(!L.length)return NEED('Проектов пока нет');if(await saveFile(new Blob([JSON.stringify({format:'statejnik-all',version:2,projects:L})],{type:'application/json'}),'Статейник, все проекты '+new Date().toLocaleDateString('ru-RU')+'.stj.json','копия всех проектов')){KV.set('stj.backup',String(Date.now()));$('#st-hint').classList.remove('w');$('#st-hint').dataset.tip='Проекты лежат в памяти браузера. Копия сохранена '+fmtDate(Date.now())+'.'}},
  stReveal:()=>{if(Native)Native.call('reveal')},stImport:()=>pickFiles('#file-proj',['json','stj'],false,fs=>onProjFile(fs[0])),importDocx:()=>pickFiles('#file-docx',['docx'],false,fs=>onDocx(fs[0]))
};
function rerenderList(L){if(L==='refs'){renderRefs();renderRefPane();renderFigs();renderTables()}else{renderAuthors();renderAffs()}}

/* ===== события ===== */
document.addEventListener('click',e=>{
  const a=e.target.closest('a[href]');if(a&&!a.dataset.act){if(/^https?:/i.test(a.href)&&(Native||a.closest('.ed'))){if(a.closest('.ed')&&!(e.metaKey||e.ctrlKey)){return}e.preventDefault();if(Native)Native.call('openUrl',{url:a.href});else window.open(a.href,'_blank','noopener')}return}
  const el=e.target.closest('[data-act]');if(!el)return;const k=el.dataset.act;if(el.tagName==='A')e.preventDefault();if(k==='tab'&&e.target.closest('.x'))return;if(actions[k])actions[k](el,e)});
$('#tabs').addEventListener('wheel',e=>{if(e.deltaY&&!e.deltaX){e.preventDefault();$('#tabs').scrollLeft+=e.deltaY}},{passive:false});
document.addEventListener('dblclick',e=>{const t=e.target.closest('.tab');if(t&&!e.target.closest('.x')){if(t.dataset.id!==App.cur)switchTo(t.dataset.id);rename();return}const r=e.target.closest('#st-list tr[data-id]');if(r)switchTo(r.dataset.id)});
$('#st-list').addEventListener('click',e=>{const r=e.target.closest('tr[data-id]');if(r){App.stSel=r.dataset.id;$$('#st-list tr').forEach(x=>x.classList.toggle('sel',x===r))}});
$('#st-search').addEventListener('input',renderStartList);
$('#st-search').addEventListener('keydown',e=>{if(e.key==='Enter'){const r=$('#st-list tr[data-id]');if(r)switchTo(r.dataset.id)}});
$('#fnd').addEventListener('input',()=>{Find.i=-1;Find.scan()});$('#fndcase').addEventListener('change',()=>{Find.i=-1;Find.scan()});
$('#fnd').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();Find.go(e.shiftKey?-1:1);$('#fnd').focus()}});
$('#rpl').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();Find.one()}});

const ED=$('#editor');
/* значок «?» с пояснением: показывается при наведении, с клавиатуры и по щелчку */
const Tip={on:null,t:0,
  show(b){clearTimeout(this.t);if(this.on===b)return;const el=$('#tip');this.on=b;const s=el.firstElementChild,g=document.createRange();s.style.width='';s.textContent=b.dataset.tip;el.style.left=el.style.top='0';g.selectNodeContents(s);s.style.width=Math.ceil(g.getBoundingClientRect().width)+1+'px';el.classList.add('on');
    const r=b.getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight,c=r.left+r.width/2,x=Math.max(10,Math.min(innerWidth-w-10,c-w/2)),up=r.bottom+h+18>innerHeight;
    el.classList.toggle('up',up);el.style.left=x+'px';el.style.top=(up?r.top-h-10:r.bottom+10)+'px';el.style.setProperty('--ax',Math.max(18,Math.min(w-18,c-x))+'px');b.setAttribute('aria-describedby','tip')},
  hide(){clearTimeout(this.t);if(this.on){this.on.removeAttribute('aria-describedby');this.on=null;$('#tip').classList.remove('on')}}};
document.addEventListener('pointerover',e=>{if(e.pointerType==='touch')return;const b=e.target.closest&&e.target.closest('.q');clearTimeout(Tip.t);if(b)Tip.t=setTimeout(()=>Tip.show(b),120);else if(Tip.on)Tip.t=setTimeout(()=>Tip.hide(),120)});
/* Safari до 15.4 не знает :focus-visible и бросает ошибку; там щелчок мышью и так не ставит фокус на кнопку */
const kbdFocus=el=>{try{return el.matches(':focus-visible')}catch(e){return true}};
document.addEventListener('focusin',e=>{if(e.target.matches('.q')&&kbdFocus(e.target))Tip.show(e.target);else Tip.hide()});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.q');if(b){e.preventDefault();Tip.show(b)}else Tip.hide()},true);
document.addEventListener('scroll',()=>Tip.hide(),true);
/* блик на стекле идёт за указателем */
document.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;cancelAnimationFrame(App.raf3);App.raf3=requestAnimationFrame(()=>{for(const id of ['#nav','#side']){const el=$(id),r=el.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,near=x>-160&&y>-160&&x<r.width+160&&y<r.height+160;el.style.setProperty('--lo',near?1:0);if(near){el.style.setProperty('--mx',x+'px');el.style.setProperty('--my',y+el.scrollTop+'px')}}})},{passive:true});
for(const t of ['wheel','touchmove','pointerdown','keydown'])ED.addEventListener(t,()=>{App.navTo=null},{passive:true});      // дальше листает сам человек
ED.addEventListener('scroll',()=>{cancelAnimationFrame(App.raf);App.raf=requestAnimationFrame(hiliteNav)});
ED.addEventListener('toggle',e=>{if(e.target.matches('details.more')){const s=App.openAuth||=new Set();e.target.open?s.add(e.target.dataset.id):s.delete(e.target.dataset.id)}},true);
ED.addEventListener('focusin',e=>{if(e.target.dataset.cell)App.cell=e.target.dataset.cell.split(',').map(Number)});
ED.addEventListener('input',e=>{const p=P();if(!p)return;const t=e.target,d=t.dataset;
  if(d.k){p[d.k]=t.value;if(d.k==='titleRu'&&!p.nameSet)renderTabs();markDirty();return}
  if(d.sec!==undefined){const s=p.sections.find(s=>s.id===d.sec);if(s){s.title=t.value;markDirty()}return}
  if(d.list){const o=p[d.list][+d.i];if(!o)return;o[d.f]=t.value;if(d.list==='refs'&&d.f==='text')o.auto=false;if(d.list==='authors'&&d.f==='name')fillPerson(o);markDirty();return}
  if(d.cell){const[r,c]=d.cell.split(',').map(Number),tb=curTbl();if(tb){while(tb.rows[r].length<=c)tb.rows[r].push('');tb.rows[r][c]=t.value;markDirty()}return}
  if(d.fig){const f=curFig();if(f){if(d.fig==='width'){const v=+t.value;if(v>=10&&v<=100)f.width=v}else f[d.fig]=t.value;const th=$(`.thumb[data-id="${f.id}"] span`);if(th)th.textContent=figLabel(f,p.figs.indexOf(f));markDirty()}return}
  if(d.tbl){const tb=curTbl();if(tb){tb[d.tbl]=t.value;const li=$(`#tlist [data-id="${tb.id}"]`);if(li)li.textContent=tblLabel(tb,p.tables.indexOf(tb));markDirty()}return}
  if(d.sf){updateStepPrev();return}
  const ed=t.closest&&t.closest('.ed');if(ed){if(/^(<br>|<p><br><\/p>|<div><br><\/div>)$/.test(ed.innerHTML))ed.innerHTML='';if(commit(ed))markDirty()}});
/* автор уже есть в другом проекте — подставить его сведения */
function fillPerson(o){if(o.details||o.orcid||o.email)return;const n=clean(o.name);if(n.length<4)return;for(const q of Object.values(App.projects).sort((a,b)=>b.modified-a.modified))for(const a of q.authors)if(a!==o&&clean(a.name)===n&&(a.details||a.orcid||a.email||a.nameEn)){for(const k of ['details','detailsEn','nameEn','email','orcid','spin'])o[k]=a[k];const i=P().authors.indexOf(o);renderAuthors();const e=$(`#authors [data-i="${i}"][data-f=name]`);if(e){e.focus();e.setSelectionRange(e.value.length,e.value.length)}toast('Сведения об авторе взяты из проекта «'+tabName(q).slice(0,40)+'»');return}}
ED.addEventListener('change',e=>{const t=e.target,p=P();
  if(t.id==='tblhdr'){const tb=curTbl();if(tb){tb.header=t.checked;renderTables();markDirty()}}
  else if(t.id==='refstyle'){p.fmt.refStyle=t.value;const n=restyleRefs(p),m=p.refs.length-n;renderRefs();updateStepPrev();markDirty();toast(`Переоформлено: ${n}`+(m?`. Без изменений ${m}: они введены готовым текстом.`:''),false)}
  else if(t.dataset.sf==='kind')updateStepPrev();
  else if(t.dataset.f==='orcid')t.classList.toggle('inv',!!t.value.trim()&&!orcidOk(t.value.trim()));
  else if(t.dataset.f==='email')t.classList.toggle('inv',!!t.value.trim()&&!emailOk(t.value.trim()));
  else if(t.dataset.fig==='width')renderFigs();
  else if(t.dataset.cmd==='block'){const ed=t.closest('.rt').querySelector('.ed');if(caretOk()&&App.lastRange.ed===ed)restoreCaret();else ed.focus();document.execCommand('formatBlock',false,t.value==='h4'?'<h4>':'<p>');commit(ed);markDirty()}});
ED.addEventListener('mousedown',e=>{if(e.target.closest('.bar button'))e.preventDefault()});
ED.addEventListener('click',async e=>{
  const x=e.target.closest('.ed .xref'),fx=e.target.closest('.ed .fx');
  if(fx){formulaBox(fx);return}
  if(x){const ref=x.dataset.ref;if(ref.startsWith('ref:')){const v=await askText('Страница в источнике',x.dataset.p||'','Например: с. 25. Оставьте поле пустым, чтобы убрать.');if(v==null)return;let s=v.trim();if(/^\d/.test(s))s='с. '+s;if(s)x.dataset.p=s;else delete x.dataset.p;paintXref(x);commit(x.closest('.ed'));markDirty()}
    else if(ref.startsWith('fig:')){App.selFig=ref.slice(4);renderFigs();goTo('s-figs')}else if(ref.startsWith('tbl:')){App.selTbl=ref.slice(4);renderTables();goTo('s-tables')}return}
  const b=e.target.closest('.bar button');if(!b)return;const ed=b.closest('.rt').querySelector('.ed'),cmd=b.dataset.cmd;
  if(!ed.contains(getSelection().anchorNode)){if(caretOk()&&App.lastRange.ed===ed)restoreCaret();else{ed.focus();const s=getSelection();s.selectAllChildren(ed);s.collapseToEnd()}}
  noteCaret();
  if(cmd==='symbol')return symbolBox();if(cmd==='formula')return formulaBox();if(cmd==='link')return linkBox();if(cmd==='xref')return pickXref();
  if(cmd==='up'||cmd==='down')resizeSel(ed,cmd);else{document.execCommand('styleWithCSS',false,false);document.execCommand(cmd,false,null)}
  if(cmd==='undo'||cmd==='redo')renumber();if(commit(ed))markDirty();barState()});
ED.addEventListener('paste',async e=>{const cell=e.target.dataset&&e.target.dataset.cell,cd=e.clipboardData;
  if(cell){const s=cd.getData('text/plain');if(!/[\t\n]/.test(s.replace(/\n$/,'')))return;e.preventDefault();const t=curTbl(),[r0,c0]=cell.split(',').map(Number),d=parseDelimited(s);d.forEach((row,i)=>{while(t.rows.length<=r0+i)t.rows.push([]);row.forEach((v,j)=>{const R=t.rows[r0+i];while(R.length<=c0+j)R.push('');R[c0+j]=v.trim()})});const w=Math.max(...t.rows.map(r=>r.length));t.rows.forEach(r=>{while(r.length<w)r.push('')});renderTables();markDirty();focusCell(r0,c0);return}
  const ed=e.target.closest&&e.target.closest('.ed');if(!ed)return;e.preventDefault();const html=cd.getData('text/html'),txt=cd.getData('text/plain'),im=[...cd.files].filter(f=>/^image\//.test(f.type));
  if(Native&&!im.length&&!txt.trim()&&!htmlText(html)){const r=await Native.call('clipImage');if(r&&r.b64)im.push(new File([b64bytes(r.b64)],'снимок.png',{type:'image/png'}))}   // WebKit не всегда отдаёт картинку из буфера странице
  if(im.length&&!txt.trim()){const ids=await addFigFiles(im);if(ids&&ids.length&&ed.dataset.ed.startsWith('sec:'))insertXrefs(ids.map(i=>'fig:'+i),true);return}
  if(html)document.execCommand('insertHTML',false,sanitize(html));else if(txt){const L=txt.replace(/\r\n?/g,'\n').split(/\n+/);document.execCommand('insertHTML',false,L.length>1?L.filter(l=>l.trim()).map(l=>`<p>${esc(l)}</p>`).join(''):esc(txt))}
  if(ed.querySelector('.xref,.fx'))renumber(true);if(commit(ed))markDirty()});
ED.addEventListener('input',e=>{if(e.target.id==='srq')Srch.q=e.target.value});
ED.addEventListener('change',e=>{const t=e.target,S=Srch;if(t.dataset.src){S.off[t.dataset.src]=!t.checked}else if(t.id==='srfrom')S.from=t.value;else if(t.id==='srru')S.ru=t.checked;else if(t.id==='srsort'){S.sort=t.value;drawFound();return}else return;if(S.page&&S.done===clean(S.q))runSearch()});
ED.addEventListener('keydown',e=>{const t=e.target;if(t.id==='srq'){if(e.key==='Enter'&&!e.isComposing){e.preventDefault();actions.srGo()}return}
  if(t.dataset.cell&&!e.isComposing){const[r,c]=t.dataset.cell.split(',').map(Number);if(e.key==='Enter'||e.key==='ArrowDown'){e.preventDefault();const tb=curTbl();if(e.key==='Enter'&&r===tb.rows.length-1){tb.rows.push(Array(tb.rows[0].length).fill(''));renderTables();markDirty()}focusCell(r+1,c)}else if(e.key==='ArrowUp'){e.preventDefault();focusCell(r-1,c)}return}
  if(t.closest&&t.closest('.ed')&&(e.key==='Backspace'||e.key==='Delete'))setTimeout(()=>renumber(),0)});
// перетаскивание файлов
const hasFiles=e=>e.dataTransfer&&[...e.dataTransfer.types].includes('Files');
document.addEventListener('dragover',e=>{if(!hasFiles(e))return;e.preventDefault();const fl=$('#figlist');if(fl)fl.classList.toggle('drag',!!e.target.closest('#editor'))});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget&&$('#figlist'))$('#figlist').classList.remove('drag')});
document.addEventListener('drop',e=>{if(!hasFiles(e))return;e.preventDefault();if($('#figlist'))$('#figlist').classList.remove('drag');openFiles([...e.dataTransfer.files])});
async function openFiles(files){const im=files.filter(f=>/^image\//.test(f.type));if(im.length){if(P()&&$('#start').hidden)await addFigFiles(im);else toast('Сначала откройте проект, затем добавьте рисунок',true)}
  for(const f of files){if(/\.docx$/i.test(f.name))await onDocx(f);else if(/\.(json|stj)$/i.test(f.name))await onProjFile(f);else if(/\.(ris|bib|nbib)$/i.test(f.name)&&P())await addRefs(await fileText(f));else if(/\.(xlsx|csv|tsv)$/i.test(f.name)&&P()){if(!curTbl())actions.addTbl();await onTableFile(f)}}}
function noteCaret(){const s=getSelection();if(!s.rangeCount)return;const r=s.getRangeAt(0),n=r.startContainer.nodeType===1?r.startContainer:r.startContainer.parentElement,ed=n&&n.closest&&n.closest('.ed');if(ed&&ed.contains(r.endContainer))App.lastRange={ed,range:r.cloneRange()}}
function barState(){const L=App.lastRange;if(!L)return;$$('.bar button.on').forEach(b=>b.classList.remove('on'));const bar=L.ed.parentElement.querySelector('.bar');for(const c of ['bold','italic','underline','superscript','subscript','insertUnorderedList','insertOrderedList','justifyCenter','justifyRight','justifyFull']){let v=false;try{v=document.queryCommandState(c)}catch(e){}if(v){const b=bar.querySelector(`[data-cmd=${c}]`);if(b)b.classList.add('on')}}
  const n=getSelection().anchorNode,el=n&&(n.nodeType===1?n:n.parentElement);const s=bar.querySelector('select');if(el&&L.ed.contains(el))s.value=el.closest('h4')?'h4':'p'}
document.addEventListener('selectionchange',()=>{const a=document.activeElement;if(!a||!a.classList.contains('ed'))return;noteCaret();cancelAnimationFrame(App.raf2);App.raf2=requestAnimationFrame(barState)});
function resizeSel(ed,dir){const s=getSelection();if(!s.rangeCount||s.isCollapsed){toast('Выделите текст, размер которого нужно изменить',true);return}const r=s.getRangeAt(0);if(!ed.contains(r.commonAncestorContainer))return;
  const nodes=textNodes(ed).filter(n=>r.intersectsNode(n)&&n.nodeValue.length),sc=r.startContainer,so=r.startOffset,ec=r.endContainer,eo=r.endOffset;let first=null,last=null;
  nodes.forEach(n=>{let a=0,b=n.nodeValue.length;if(n===sc)a=so;if(n===ec)b=eo;if(a>=b)return;let t=n;if(b<t.nodeValue.length)t.splitText(b);if(a>0)t=t.splitText(a);const o=t.parentNode;if(o.dataset&&o.dataset.fs&&o.dataset.fs!==dir&&o.childNodes.length===1){o.replaceWith(t);first=first||t;last=t;return}const sp=document.createElement('span');sp.dataset.fs=dir;sp.style.fontSize=dir==='up'?'1.15em':'0.87em';o.insertBefore(sp,t);sp.appendChild(t);first=first||sp;last=sp});
  if(first){const nr=document.createRange();nr.setStartBefore(first);nr.setEndAfter(last);s.removeAllRanges();s.addRange(nr)}}

$('#file-img').addEventListener('change',e=>{const f=[...e.target.files];e.target.value='';if(App.replFig){App.replFig=false;replaceFig(f[0])}else addFigFiles(f)});
$('#file-img').addEventListener('cancel',()=>App.replFig=false);
const onFile=(sel,fn)=>$(sel).addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)fn(f)});
onFile('#file-xlsx',onTableFile);onFile('#file-proj',onProjFile);onFile('#file-docx',onDocx);onFile('#file-refs',async f=>addRefs(await fileText(f)));

const closeTop=()=>{if(!$('#dlg').hidden){if($('#dlg')._esc)$('#dlg')._esc();return true}if(!$('#modal').hidden){closeModal();return true}if(!$('#preview').hidden){$('#preview').hidden=true;return true}if(!$('#start').hidden){if(App.cur)$('#start').hidden=true;return true}if(!$('#findbar').hidden){Find.close();return true}if(Focus.id){Focus.off();return true}return false};
// нажатие не должно забирать курсор из текста; пока печатают, кнопки гаснут, движение мыши их возвращает
$('#focusbtn').title='Режим фокуса ('+MOD+SHIFT+'F)';for(const b of ['#focusbtn','#focusbar'])$(b).addEventListener('mousedown',e=>e.preventDefault());
ED.addEventListener('input',()=>{if(Focus.id)document.body.classList.add('typing')});document.addEventListener('mousemove',()=>document.body.classList.remove('typing'),{passive:true});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&Tip.on){Tip.hide();e.preventDefault();return}
  if(e.key==='Escape'){if(closeTop())e.preventDefault();return}
  if(!$('#dlg').hidden||!$('#modal').hidden||!App.settings.shortcuts)return;
  const mod=isMac?e.metaKey&&!e.ctrlKey:e.ctrlKey&&!e.metaKey,c=e.code,S=e.shiftKey,A=e.altKey,go=f=>{e.preventDefault();f()};
  if(mod&&!A){if(!S&&c==='KeyS')go(()=>save());else if(!S&&c==='KeyF')go(()=>Find.open());else if(!S&&c==='KeyP')go(openPreview);else if(S&&c==='KeyE')go(()=>exportAs('docx'));else if(S&&c==='KeyK')go(pickXref);else if(S&&c==='KeyF')go(()=>Focus.toggle());else if(!S&&c==='Comma')go(settingsBox);
    else if(!S&&/^Digit[1-9]$/.test(c)&&P())go(()=>{const n=navItems(P())[+c.slice(5)-1];if(n)goTo(n[0])});else if(!S&&/^Key[ZY]$/.test(c)||S&&c==='KeyZ')setTimeout(()=>renumber(),30)}
  else if(e.key==='F2')go(rename);else if(A&&!e.metaKey&&!e.ctrlKey&&c==='KeyN')go(actions.newProject);else if(A&&!e.metaKey&&!e.ctrlKey&&c==='KeyW')go(()=>{if(App.cur)closeTab(App.cur)})});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&App.settings.autosave)App.dirty.forEach(id=>save(id,true))});
window.addEventListener('pagehide',()=>{if(App.settings.autosave)App.dirty.forEach(id=>save(id,true))});
window.addEventListener('beforeunload',e=>{if(Native||!App.dirty.size)return;if(App.settings.autosave)App.dirty.forEach(id=>save(id,true));e.preventDefault();e.returnValue=''});

/* ===== вызовы из оболочки macOS ===== */
window.__stjMenu=act=>{const now=Date.now();if(App.menuAt&&App.menuAt[0]===act&&now-App.menuAt[1]<400)return;App.menuAt=[act,now];
  if((!$('#dlg').hidden||!$('#modal').hidden)&&act!=='save'&&act!=='closeTab')return;
  if(act==='rename')return rename();if(act==='xref')return pickXref();if(act==='closeTab'){if(!closeTop()&&App.cur)closeTab(App.cur);return}if(actions[act])actions[act](document.body)};
window.__stjOpen=list=>openFiles(list.map(f=>new File([b64bytes(f.b64)],f.name,{type:MIME[(f.name.split('.').pop()||'').toLowerCase()]||''})));
// выход: сохранить всё несохранённое; если файл не записался, спросить
window.__stjQuit=async()=>{let bad=0;for(const id of [...App.dirty])if(!await save(id,true))bad++;try{await KV.flush()}catch(e){}
  if(bad){Native.call('quitHold');if(!await ask('Не все проекты удалось сохранить. Всё равно выйти?','Выйти')){Native.call('quitCancel');return}}Native.call('quitNow')};

(async function init(){
  await KV.init();await Store.init();
  try{Object.assign(App.settings,JSON.parse(KV.get('stj.settings')||'{}'))}catch(e){}
  applyTheme();if(Native)$('#st-reveal').hidden=false;
  let all=[];try{all=await Store.all()}catch(e){logError(e)}
  for(const raw of all){const p=migrate(raw);App.projects[p.id]=p;if(raw.v!==3&&raw.id===p.id&&Store.mode!=='ls')Store.snapPut(raw).catch(()=>{})}   // проект из прежней версии: исходник — в историю
  let cur=null;try{App.open=JSON.parse(KV.get('stj.open')||'[]').filter(id=>App.projects[id]);cur=KV.get('stj.cur')}catch(e){App.open=[]}
  renderTabs();
  if(App.open.length)switchTo(App.open.includes(cur)?cur:App.open[0]);else showStart();
  if(Store.damaged)toast(`Не удалось прочитать файлов проектов: ${Store.damaged}. Они остались в папке с проектами.`,true);
  if(Store.mode==='ls')toast('Браузер не дал доступ к базе данных, места для проектов мало. Регулярно сохраняйте их в файл через ☰.',true);
  if(Native)Native.call('ready',{version:VERSION})
})().catch(e=>{logError(e&&e.stack||e);toast('Программа не смогла запуститься: '+(e&&e.message||e),true)});
