/* ===== модель статьи ===== */
const SEC_TPL={
  'Научная статья':[['intro','Введение'],['methods','Материалы и методы'],['results','Результаты и обсуждение'],['concl','Заключение']],
  'Обзорная статья':[['intro','Введение'],['methods','Методология поиска источников'],['main','Основная часть'],['concl','Заключение']],
  'Клинический случай':[['intro','Введение'],['results','Описание клинического случая'],['disc','Обсуждение'],['concl','Заключение']],
  'Тезисы':[['intro','Цель'],['methods','Материалы и методы'],['results','Результаты'],['concl','Выводы']],
  'Краткое сообщение':[['intro','Введение'],['methods','Материалы и методы'],['results','Результаты и обсуждение'],['concl','Заключение']],
  'Дискуссионная статья':[['intro','Введение'],['main','Основная часть'],['concl','Заключение']],
  'Редакционная статья':[['main','Основной текст']],
  'Рецензия':[['intro','Общая характеристика работы'],['main','Замечания'],['concl','Вывод']]};
const TYPES=Object.keys(SEC_TPL);
const TYPE_EN={'Научная статья':'Original article','Обзорная статья':'Review article','Клинический случай':'Case report','Тезисы':'Conference abstract','Краткое сообщение':'Short communication','Дискуссионная статья':'Discussion article','Редакционная статья':'Editorial article','Рецензия':'Review'};
const EXTRA=[['thanks','Благодарности','Acknowledgments'],['funding','Финансирование','Funding'],['contrib','Вклад авторов','Contribution of the authors'],['conflict','Конфликт интересов','Conflict of interests'],['ethics','Этическая экспертиза'],['dataAv','Доступность данных']];
/* сведения об издании и даты: их обычно вписывает редакция */
const PUB=[['jRu','Журнал'],['jEn','Журнал на английском'],['rubRu','Рубрика'],['rubEn','Рубрика на английском'],['jYear','Год'],['jVol','Том'],['jIss','Номер'],['jPages','Страницы']],DATES=[['dRecv','Поступила в редакцию'],['dAppr','Одобрена после рецензирования'],['dAcc','Принята к публикации']];
const OLD_EXTRA=['funding','thanks','conflict','contrib','ethics','dataAv'].map(k=>EXTRA.find(e=>e[0]===k));
const PLAIN=[...EXTRA.flatMap(e=>e[2]?[e[0],e[0]+'En']:[e[0]]),...PUB.map(e=>e[0]),...DATES.map(e=>e[0])];
/* форматы документа: порядок частей, запись имён и источников */
const LAYOUTS={gost:{refsTitle:'Список источников',refsEn:true,enCaptions:true,maxAbsW:250,kwMin:3,kwMax:15},classic:{refsTitle:'Список литературы',refsEn:false,enCaptions:false,maxAbsW:0,kwMin:5,kwMax:7}};
const FORMATS={g5:['По ГОСТ Р 7.0.7-2021','источники по ГОСТ Р 7.0.5-2008, как велит стандарт','gost','gost5'],g100:['По ГОСТ Р 7.0.7-2021, источники по 7.0.100-2018','если журнал или вуз просит полное описание','gost','gost100'],old:['Прежний вид','как в версии 2.1.1: сведения об авторах в конце, «Список литературы»','classic','']};
const formatOf=p=>p.fmt.layout==='classic'?'old':p.fmt.refStyle==='gost100'?'g100':p.fmt.refStyle==='gost5'?'g5':'';
/* меняет формат; то, что настроено под журнал вручную, остаётся */
function setFormat(p,id){const f=FORMATS[id];if(!f)return;const F=p.fmt,was=LAYOUTS[F.layout],now=LAYOUTS[f[2]];if(F.layout!==f[2]){const old=(F.kept||{})[f[2]],cur={};for(const k in now){cur[k]=F[k];if(old&&k in old)F[k]=old[k];else if(F[k]===was[k])F[k]=now[k]}F.kept={...F.kept,[F.layout]:cur}}F.layout=f[2];if(f[3])F.refStyle=f[3];restyleRefs(p)}
const inFormat=(p,id)=>{const q={...p,fmt:{...p.fmt},refs:p.refs.map(r=>({...r}))};setFormat(q,id);return q};
const FMT_DEF={layout:'gost',font:'Times New Roman',size:14,line:1.5,indent:1.25,mt:2,mb:2,ml:2,mr:2,pageNum:'center',headAlign:'center',headCaps:false,showType:true,capSize:12,tblSize:12,refsTitle:'Список источников',citeMerge:true,refStyle:'gost5',refsEn:true,enCaptions:true,minAbs:1000,maxAbsW:250,kwMin:3,kwMax:15,maxChars:0};
const PRESETS={
  'Обычный: 14 пт, интервал 1,5':{},
  'Компактно: 12 пт, интервал 1,0':{size:12,line:1,capSize:11,tblSize:11},
  'Рукопись для рецензента: 12 пт, интервал 2,0':{size:12,line:2,capSize:12,tblSize:11},
  'Тезисы конференции: 12 пт, без номеров страниц':{size:12,line:1,capSize:11,tblSize:11,pageNum:'none',minAbs:0,kwMin:3,kwMax:7,showType:false}};
const FONTS=['Times New Roman','Arial','Calibri','Cambria','Georgia','PT Serif'];
const mkSections=type=>(SEC_TPL[type]||SEC_TPL[TYPES[0]]).map(([id,title])=>({id,title,html:''}));
function newProject(type=TYPES[0]){return{v:3,id:uid(),name:'Без названия',nameSet:false,type,udk:'',vak:'',doi:'',titleRu:'',titleEn:'',authors:[],affs:[],supervisors:'',absRu:'',absEn:'',kwRu:'',kwEn:'',sections:mkSections(type),
  ...Object.fromEntries(PLAIN.map(k=>[k,''])),notes:'',figs:[],tables:[],refs:[],fmt:{...FMT_DEF},created:Date.now(),modified:Date.now()}}
const str=(v,n=200000)=>typeof v==='string'?v.slice(0,n):typeof v==='number'?String(v):'';
const goodId=v=>/^[A-Za-z0-9_-]{1,60}$/.test(v||'');
/* Приводит проект любой версии к текущему виду. trusted=false — файл пришёл извне: весь HTML чистится. */
function migrate(raw,trusted=true){
  const d=newProject(TYPES[0]),p={...d};
  const html=h=>trusted?str(h,5e6):sanitize(str(h,5e6),true);
  for(const k of ['name','type','udk','vak','doi','titleRu','titleEn','supervisors','kwRu','kwEn','notes',...PLAIN])p[k]=str(raw[k]);
  p.id=goodId(raw.id)?raw.id:uid();p.nameSet=!!raw.nameSet;p.name=p.name||'Без названия';p.type=p.type||TYPES[0];
  p.absRu=html(raw.absRu);p.absEn=html(raw.absEn);
  p.created=+raw.created||Date.now();p.modified=+raw.modified||Date.now();
  const arr=a=>Array.isArray(a)?a.filter(x=>x&&typeof x==='object'):[];
  if(Array.isArray(raw.sections))p.sections=arr(raw.sections).map(s=>({id:goodId(s.id)?s.id:uid(),title:str(s.title,300),html:html(s.html)}));
  else p.sections=SEC_TPL['Научная статья'].map(([id,title])=>({id,title,html:html(raw[id])}));   // проект версии 1
  const seen=new Set();p.sections.forEach(s=>{while(seen.has(s.id))s.id=uid();seen.add(s.id)});
  const keep=x=>({id:goodId(x.id)?x.id:uid()});
  p.authors=arr(raw.authors).map(a=>({...keep(a),name:str(a.name),aff:str(a.aff),details:str(a.details),detailsEn:str(a.detailsEn),nameEn:str(a.nameEn),email:str(a.email),orcid:str(a.orcid),spin:str(a.spin),corr:!!a.corr}));
  p.affs=arr(raw.affs).map(a=>({...keep(a),text:str(a.text),textEn:str(a.textEn)}));
  p.figs=arr(raw.figs).filter(f=>/^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/=]+$/.test(f.data||'')).map(f=>({...keep(f),data:f.data,w:+f.w||600,h:+f.h||400,caption:str(f.caption),captionEn:str(f.captionEn),note:str(f.note),width:Math.min(100,Math.max(10,+f.width||100))}));
  p.tables=arr(raw.tables).map(t=>({...keep(t),title:str(t.title),titleEn:str(t.titleEn),note:str(t.note),header:!!t.header,rows:(Array.isArray(t.rows)&&t.rows.length?t.rows:[['']]).map(r=>(Array.isArray(r)?r:[r]).map(c=>str(c)))}));
  p.refs=arr(raw.refs).map(r=>{const o={...keep(r),text:str(r.text),textEn:str(r.textEn)};if(r.data&&typeof r.data==='object'){o.data={};for(const k of REF_KEYS)o.data[k]=str(r.data[k]);o.auto=!!r.auto}return o});
  const f=raw.fmt&&typeof raw.fmt==='object'?raw.fmt:{pageNum:'none'};                          // у старых проектов номеров страниц не было
  if(!(+raw.v>=3))Object.assign(p.fmt,LAYOUTS.classic,{layout:'classic'});                      // статьи из прежних версий остаются в прежнем виде
  for(const k in FMT_DEF){const v=f[k],t=typeof FMT_DEF[k];if(typeof v===t&&(t!=='number'||isFinite(v)))p.fmt[k]=v}
  if(!LAYOUTS[p.fmt.layout])p.fmt.layout='gost';
  for(const l in LAYOUTS){const o=f.kept&&f.kept[l];if(o&&typeof o==='object')p.fmt.kept={...p.fmt.kept,[l]:Object.fromEntries(Object.keys(LAYOUTS[l]).filter(k=>typeof o[k]===typeof FMT_DEF[k]).map(k=>[k,o[k]]))}}
  if(!FONTS.includes(p.fmt.font))p.fmt.font=FMT_DEF.font;
  return p}

/* ===== имена =====
   «Фамилия Имя Отчество», «Имя Отчество Фамилия», «Фамилия И. О.», «Ivan I. Ivanov» → {f: фамилия, g: [имя, отчество]} */
const PATR=/(ович|евич|ьич|мич|нич|кич|овна|евна|ична|оглы|кызы)$/i,GIVEN=/^(марина|ирина|екатерина|галина|кристина|полина|алина|арина|нина|карина|ангелина|валентина|антонина|альбина|регина|фаина|сабина|эвелина|аделина|василина|константин|мартин|вениамин|валентин|августин|ян|лев|яков)$/i,FAM=/(ов|ев|ёв|ин|ын|ский|цкий|ской|ова|ева|ёва|ина|ына|ская|цкая|ко|ук|юк|дзе|швили|ян|их|ых)$/i;
const isIni=x=>/^[A-ZА-ЯЁ][a-zа-яё]?\.(-[A-ZА-ЯЁ]\.)?$/.test(x);
function person(name){const s=clean(name).replace(/\s+/g,' '),cm=/^([^,]+),\s*(.+)$/.exec(s),w=(cm?cm[2]+' '+cm[1]:s).replace(/([A-ZА-ЯЁ]\.)(?=[A-ZА-ЯЁ])/g,'$1 ').split(' ').filter(Boolean),n=w.length,j=(a,b)=>w.slice(a,b).join(' ');
  if(n<2)return{f:s,g:[]};if(cm)return{f:cm[1].trim(),g:w.slice(0,n-cm[1].trim().split(' ').length)};
  const k=w.findIndex(isIni);
  if(k>=0){if(isIni(w[n-1])){const e=k===1||!cyr(s)?k:1;return{f:j(0,e),g:w.slice(e)}}let e=k;while(isIni(w[e]))e++;return{f:j(e),g:w.slice(0,e)}}
  if(!cyr(s))return{f:w[n-1],g:w.slice(0,n-1)};
  const tk=w.findIndex(x=>/^(оглы|кызы)$/i.test(x));if(tk>1&&n>3)return tk===n-1?{f:j(0,n-3),g:[w[n-3],j(n-2)]}:{f:j(tk+1),g:[w[0],j(1,tk+1)]};
  if(n>2){if(PATR.test(w[1]))return{f:j(2),g:w.slice(0,2)};if(PATR.test(w[n-1]))return{f:j(0,n-2),g:w.slice(n-2)};return{f:w[0],g:w.slice(1)}}
  return FAM.test(w[1])&&(!FAM.test(w[0])||GIVEN.test(w[0]))&&!GIVEN.test(w[1])?{f:w[1],g:[w[0]]}:{f:w[0],g:[w[1]]}}
const ini=x=>isIni(x)?x:x.split('-').map(y=>y[0].toUpperCase()+'.').join('-');
/* вид имени: full — полностью, short — «И. О. Фамилия», cite — «Фамилия И. О.» */
function nameAs(a,how,en){const own=en&&clean(a.nameEn),q=person(own||a.name),lat=x=>en&&cyr(x)?translit(x):x,ru=own&&cyr(a.name)?person(a.name).g:[];if(!q.f)return'';
  const G=q.g.map((x,i)=>how==='full'&&(!en||!i)?lat(x):ru[i]&&!isIni(x)&&x.startsWith(translit(ru[i][0]))?translit(ini(ru[i])):lat(ini(x)));return(how==='cite'?[lat(q.f),...G]:[...G,lat(q.f)]).join(' ')}
const bareName=a=>{const g=person(a.name).g;return!g.length||g.some(isIni)};
const LEGAL=/(^|[\s«"(,])(ФГ[А-Я]*ОУ(\s+В(П?О|О))?|ФГ(БУН|БУ|АУ|УП|КУ)[А-Я]*|Г?Б?О?УЗ|ГБУЗ|ГАУЗ|ГБОУ|ГОУ|ПАО|ОАО|ЗАО|ООО|АО|НИУ\s+ФГБОУ)(?=[\s«"),.]|$)/;

const App={projects:{},open:[],cur:null,dirty:new Set(),timers:{},dirtySince:{},snapAt:{},lastRange:null,selFig:null,selTbl:null,cell:null,stSel:null,refTab:'quick',editRef:null,
  settings:{shortcuts:true,autosave:true,theme:'auto',presets:{}}};
const P=()=>App.projects[App.cur];
const tabName=p=>p.nameSet?p.name:(clean(p.titleRu)||p.name||'Без названия');
/* текст полей с оформлением: ключ — absRu, absEn или sec:<id раздела> */
const secOf=(p,key)=>p.sections.find(s=>'sec:'+s.id===key);
const getHtml=(p,key)=>key.startsWith('sec:')?(secOf(p,key)||{}).html||'':p[key]||'';
function setHtml(p,key,h){if(key.startsWith('sec:')){const s=secOf(p,key);if(s)s.html=h}else p[key]=h}
const textCache=new Map();
function htmlText(h){if(!h)return'';let t=textCache.get(h);if(t===undefined){const b=parseHtml(h);$$('.fx',b).forEach(e=>e.textContent=' ');$$('[data-here]',b).forEach(e=>e.remove());$$('p,h4,li,br',b).forEach(e=>e.after(' '));t=b.textContent.replace(/\s+/g,' ').trim();if(textCache.size>60)textCache.clear();textCache.set(h,t)}return t}
const usedRefs=p=>{const out=[];p.sections.forEach(s=>{for(const m of s.html.matchAll(/data-ref="([^"]+)"/g))out.push(m[1])});return out};

/* ===== объём ===== */
function stats(p){const body=p.sections.map(s=>htmlText(s.html)).join(' ').trim();
  const all=[p.titleRu,p.titleEn,htmlText(p.absRu),htmlText(p.absEn),p.kwRu,p.kwEn,body,...p.refs.map(r=>r.text),...p.figs.map(f=>f.caption),...p.tables.map(t=>t.title+' '+t.rows.flat().join(' '))].join(' ').replace(/\s+/g,' ').trim();
  const f=p.fmt,cpl=(21-f.ml-f.mr)/(f.size*0.0353*0.46),lpp=(29.7-f.mt-f.mb)/(f.size*0.0353*1.15*f.line);
  const figs=p.figs.reduce((s,x)=>s+(imgCm(x,f).h+1.5)/(29.7-f.mt-f.mb),0),tb=p.tables.reduce((s,t)=>s+(t.rows.length+2)/lpp/f.line*1.1,0);
  return{words:body?body.split(/\s+/).length:0,chars:body.length,nosp:body.replace(/\s/g,'').length,all:all.length,sheets:all.length/40000,pages:Math.max(1,Math.round(all.length/(cpl*lpp*.88)+figs+tb))}}

/* ===== проверка готовности ===== */
const orcidOk=s=>{const d=s.replace(/^https?:\/\/orcid\.org\//,'').replace(/-/g,'');if(!/^\d{15}[\dX]$/.test(d))return false;let t=0;for(let i=0;i<15;i++)t=(t+ +d[i])*2;const c=(12-t%11)%11;return d[15]===(c===10?'X':String(c))};
const emailOk=s=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const affNums=a=>(a.aff||'').split(/[,;\s]+/).filter(Boolean);
const normRef=s=>s.toLowerCase().replace(/doi:.*/,'').replace(/[^a-zа-яё0-9]+/g,'').slice(0,90);
function dupRefs(p){const seen={},out=[];p.refs.forEach((r,i)=>{const doi=(extractDoi(r.text)||'').toLowerCase();for(const k of [doi&&'d'+doi,normRef(r.text).length>30&&'t'+normRef(r.text)].filter(Boolean)){if(seen[k]!==undefined){out.push([seen[k]+1,i+1]);break}seen[k]=i}});return out}
const wordN=h=>{const t=htmlText(h);return t?t.split(/\s+/).length:0};
/* чего не хватает для ГОСТ Р 7.0.7-2021 */
function gostGaps(p){const G=[],g=(m,to)=>G.push([m,to]),au=p.authors.filter(a=>a.name.trim()),nm=a=>nameAs(a,'cite');
  if(!clean(p.udk))g('нет индекса УДК','s-params');if(!clean(p.titleEn))g('нет названия на английском','s-params');
  const b=au.filter(bareName);if(b.length)g('имя и отчество нужны полностью: '+b.map(nm).join(', '),'s-authors');
  p.affs.forEach((a,i)=>{const t=clean(a.text);if(!t)return;const N=p.affs.length>1?` ${i+1}`:'';if(LEGAL.test(t))g(`в организации${N} не указывают правовую форму (${LEGAL.exec(t)[2]})`,'s-authors');
    if((t.match(/,/g)||[]).length<2)g(`у организации${N} нужны город и страна`,'s-authors');if(!clean(a.textEn))g(`организация${N} не переведена на английский`,'s-authors')});
  const d=au.filter(a=>clean(a.details)&&!clean(a.detailsEn));if(d.length)g('степень и звание не переведены на английский: '+d.map(nm).join(', '),'s-authors');
  for(const [k,t,en] of EXTRA)if(en&&clean(p[k])&&!clean(p[k+'En'])&&!(k==='conflict'&&noConf(p.conflict)))g(`нет перевода: «${t}»`,'s-extra');
  return G}
const noConf=s=>/отсутств|нет\s+конфликта|конфликта?\s+интересов\s+нет/i.test(s)&&clean(s).length<120;
function checks(p){const C=[],F=p.fmt,add=(n,s,m,to)=>C.push({n,s,m,to});
  const list=a=>a.length>8?a.slice(0,8).join(', ')+' и ещё '+(a.length-8):a.join(', ');
  const miss=[];if(!clean(p.titleRu))miss.push('название (рус.)');if(!p.authors.some(a=>a.name.trim()))miss.push('хотя бы один автор');if(!htmlText(p.absRu)&&F.minAbs)miss.push('аннотация (рус.)');
  add('Обязательные поля',miss.length?'bad':'ok',miss.length?'Не заполнено: '+miss.join(', ')+'.':'Название, авторы и аннотация на месте.',!clean(p.titleRu)?'s-params':!p.authors.length?'s-authors':'s-abs');
  // авторы
  const au=p.authors.filter(a=>a.name.trim()),ap=[];
  au.forEach(a=>{const n=clean(a.name);if(a.orcid.trim()&&!orcidOk(a.orcid.trim()))ap.push(n+': ORCID с ошибкой');if(a.email.trim()&&!emailOk(a.email.trim()))ap.push(n+': адрес почты с ошибкой');
    const bad=affNums(a).filter(x=>!(+x>=1&&+x<=p.affs.length));if(bad.length)ap.push(n+': нет аффилиации '+bad.join(', '));else if(p.affs.length>1&&!affNums(a).length)ap.push(n+': не указан номер аффилиации')});
  const usedAff=new Set(au.flatMap(affNums));if(p.affs.length>1)p.affs.forEach((a,i)=>{if(!usedAff.has(String(i+1)))ap.push('аффилиация '+(i+1)+' ни к кому не относится')});
  if(au.length&&!p.affs.length)ap.push('не указана организация');if(au.length&&!au.some(a=>a.email.trim()))ap.push('нет почты для переписки');
  add('Авторы',!au.length?'bad':ap.length?'warn':'ok',!au.length?'Авторы не указаны.':ap.length?list(ap)+'.':plural(au.length,'автор','автора','авторов')+', замечаний нет.','s-authors');
  if(F.minAbs){const ar=htmlText(p.absRu).length,ae=htmlText(p.absEn).length;const wr=wordN(p.absRu),we=wordN(p.absEn),big=F.maxAbsW&&(wr>F.maxAbsW||we>F.maxAbsW);add('Аннотации (рус./англ.)',!ar||!ae?'bad':big||ar<F.minAbs||ae<F.minAbs?'warn':'ok',`Рус.: ${ar} зн., англ.: ${ae} зн. Нужно от ${F.minAbs} в каждой.`+(F.maxAbsW?` Слов: ${wr} и ${we}, допустимо до ${F.maxAbsW}.`:''),'s-abs')}
  const kr=kwCount(p.kwRu),ke=kwCount(p.kwEn),out=n=>n<F.kwMin||n>F.kwMax;add('Ключевые слова',!kr||!ke?'bad':out(kr)||out(ke)||kr!==ke?'warn':'ok',`Рус.: ${kr}, англ.: ${ke}. Нужно ${F.kwMin}–${F.kwMax}, поровну на обоих языках.`,'s-kw');
  // текст
  const empty=p.sections.filter(s=>!htmlText(s.html)).map(s=>'«'+s.title+'»'),tp=[];
  if(empty.length)tp.push('пустые разделы: '+empty.join(', '));
  const st=stats(p);if(F.maxChars&&st.all>F.maxChars)tp.push(`объём ${st.all} зн. больше предела ${F.maxChars}`);
  const body=p.sections.map(s=>htmlText(s.html)).join('\n');
  const marks=[...new Set([...body.matchAll(/(?:\?\?+|TODO|XXX|ДОПИСАТЬ|ПРОВЕРИТЬ|УТОЧНИТЬ|ВСТАВИТЬ|ССЫЛК[АИУ])/g)].map(m=>m[0]))];if(marks.length)tp.push('остались рабочие пометки: '+marks.join(', '));
  add('Текст',!body.trim()?'bad':tp.length?'warn':'ok',tp.length?tp.join('; ')+'.':`Все разделы заполнены, ${plural(st.words,'слово','слова','слов')}.`,p.sections.length?'sec-'+((p.sections.find(s=>!htmlText(s.html))||p.sections[0]).id):'s-params');
  // рисунки, таблицы, формулы
  const used=new Set(usedRefs(p));
  const unref=[...p.figs.map((f,i)=>used.has('fig:'+f.id)?null:'рис. '+(i+1)),...p.tables.map((t,i)=>used.has('tbl:'+t.id)?null:'табл. '+(i+1))].filter(Boolean);
  const nocap=[...p.figs.map((f,i)=>clean(f.caption)?null:'рис. '+(i+1)),...p.tables.map((t,i)=>clean(t.title)?null:'табл. '+(i+1))].filter(Boolean);
  const broken=[...used].filter(r=>xrefText(r,p).includes('?')).length,nft=p.figs.length+p.tables.length;
  const order=k=>{const n=(k==='fig'?p.figs:k==='tbl'?p.tables:p.refs);const o=[...new Set(usedRefs(p).filter(r=>r.startsWith(k+':')))].map(r=>n.findIndex(x=>x.id===r.slice(k.length+1))).filter(i=>i>=0);return o.every((v,i)=>!i||v>o[i-1])};
  if(nft||broken){let m=`Рисунков: ${p.figs.length}, таблиц: ${p.tables.length}.`;if(unref.length)m+=' Нет ссылки в тексте: '+list(unref)+'.';if(nocap.length)m+=' Без подписи: '+list(nocap)+'.';if(broken)m+=` Ссылок на удалённые объекты: ${broken}, в тексте они показаны как «?».`;const ord=order('fig')&&order('tbl');if(!ord)m+=' Номера упоминаются не по порядку.';
    add('Рисунки и таблицы',broken?'bad':unref.length||nocap.length||!ord?'warn':'ok',m,p.figs.length?'s-figs':'s-tables')}
  // литература
  const nr=p.refs.length,un=p.refs.map((r,i)=>used.has('ref:'+r.id)?null:i+1).filter(Boolean),dup=dupRefs(p),rp=[];
  const plain=plainCites(p);
  if(un.length)rp.push('нет ссылок в тексте на № '+list(un));if(dup.length)rp.push('похоже на повтор: '+dup.map(d=>'№ '+d.join(' и ')).join(', '));if(!order('ref'))rp.push('источники упоминаются не по порядку номеров');
  if(plain>0)rp.push('в тексте есть номера в скобках, не связанные со списком: нажмите «Распознать ссылки»');
  add('Литература',!nr?'bad':rp.length?'warn':'ok',nr?`Источников: ${nr}.`+(rp.length?' '+rp.map(s=>s[0].toUpperCase()+s.slice(1)).join('. ')+'.':''):'Список пуст.','s-refs');
  if(F.layout==='classic')return C;
  const gg=gostGaps(p);add('ГОСТ Р 7.0.7-2021',gg.length?'warn':'ok',gg.length?(x=>x[0].toUpperCase()+x.slice(1))(list(gg.map(x=>x[0])))+'.':'Состав и порядок сведений соответствуют стандарту.',gg.length?gg[0][1]:'s-params');
  return C}
