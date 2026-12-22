/* ===== литература: оформление, импорт, сверка ===== */
const REF_KEYS=['kind','authors','title','source','year','volume','issue','pages','doi','url','accessed','degree','isbn'];
const KINDS={j:'Статья в журнале',b:'Книга',c:'Глава, статья в сборнике',d:'Диссертация, автореферат',w:'Электронный ресурс'};
const REF_STYLES={gost5:'ГОСТ Р 7.0.5-2008',gost100:'ГОСТ Р 7.0.100-2018',vanc:'Vancouver (AMA/NLM)',apa:'APA 7'};
const stripDoi=s=>String(s||'').trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i,'').replace(/^doi:?\s*/i,'').replace(/[.,;]+$/,'');
function extractDoi(s){
  const m=/10\.\d{4,9}\/[^\s"<>]+/.exec(s||'');if(!m)return null;
  let d=m[0].replace(/[.,;:]+$/,'');
  while(/[)\]]$/.test(d)&&(d.match(/[(\[]/g)||[]).length<(d.match(/[)\]]/g)||[]).length)d=d.slice(0,-1).replace(/[.,;:]+$/,'');
  return d}
/* «Фамилия И.О.» и «Фамилия, Имя Отчество» → {f, i:['И','О']} */
function splitAuthors(s){s=clean(s).replace(/\s+(и др\.?|et al\.?)$/i,'');if(!s)return[];
  const parts=s.includes(';')?s.split(';'):s.split(/,| and /);
  return parts.map(x=>{x=x.trim();if(!x)return null;
    const cm=/^([^,]+),\s*([^,]+)/.exec(x);if(cm)return{f:cm[1].trim(),i:cm[2].split(/[\s.-]+/).filter(Boolean).flatMap(y=>/^[A-ZА-ЯЁ]{2,3}$/.test(y)?[...y]:[y[0].toUpperCase()])};
    x=x.replace(/\s+/g,' ');
    let m=/^(.+?)\s+((?:[A-ZА-ЯЁ]\.?[\s-]?){1,4})$/u.exec(x);if(m&&m[1].length>1)return{f:m[1],i:m[2].replace(/[.\s-]/g,'').split('')};
    m=/^((?:[A-ZА-ЯЁ]\.\s?){1,3})(.+)$/u.exec(x);if(m)return{f:m[2],i:m[1].replace(/[.\s]/g,'').split('')};
    const w=x.split(' ');return w.length>1?{f:w[0],i:w.slice(1).map(y=>y[0].toUpperCase())}:{f:x,i:[]}}).filter(Boolean)}
const joinAuthors=a=>a.map(x=>x.f+(x.i.length?' '+x.i.map(c=>c+'.').join(''):'')).join(', ');
function fmtRef(d,style='gost5'){
  const v={};for(const k of REF_KEYS)v[k]=clean(d[k]);
  const {kind,title:t0,source:so,year,volume:vol,url}=v,iss=v.issue.replace(/(\d)\s*[-–]\s*(?=\d)/g,'$1–');
  const doi=stripDoi(v.doi),t=t0.replace(/\.$/,''),src=/^.{1,6}\.$/.test(so)&&/^[bd]$/.test(kind)?so:so.replace(/\.$/,''),ru=cyr(t+src),A=splitAuthors(v.authors),pg=v.pages.replace(/\s*[-–—]\s*/g,'–'),book=kind==='b'||kind==='d';
  const I=(x,sep='')=>x.i.map(c=>c+'.').join(sep),acc=v.accessed||new Date().toLocaleDateString('ru-RU');
  const vi=[vol&&(ru?'Т. ':'Vol. ')+vol,iss&&(ru?'№ ':'No. ')+iss].filter(Boolean).join(', ');
  const pp=pg?(book?pg+(ru?' с':' p'):(ru?'С. ':'P. ')+pg):'';let s='';
  const dl=doi&&/doi\.org\//i.test(url);              // адрес повторяет DOI
  if(style==='vanc'){
    const a=(A.length>6?A.slice(0,6):A).map(x=>x.f+(x.i.length?' '+x.i.join(''):'')).join(', ')+(A.length>6?(ru?', и др':', et al'):'');s=(a?a+'. ':'')+t+'. ';
    if(book)s+=[src,year].filter(Boolean).join('; ')+'.'+(pp?' '+pp+'.':'');
    else if(kind==='w')s+=(src?src+'. ':'')+(year?year+'. ':'');
    else{const vp=(vol||'')+(iss?`(${iss.replace(/–/g,'-')})`:'')+(pg?':'+pg.replace(/–/g,'-'):'');s+=(kind==='c'?(ru?'В кн.: ':'In: '):'')+src+(src?'. ':'')+(year||'')+(vp?';'+vp:'')+'.'}
    if(url&&kind==='w')s+=` ${ru?'Доступно по':'Available from'}: ${url}`+(ru?` (дата обращения: ${acc}).`:` (accessed ${acc}).`);
    if(doi)s+=' doi:'+doi}
  else if(style==='apa'){
    const n=A.map(x=>x.f+(x.i.length?', '+I(x,' '):'')),a=n.length>20?n.slice(0,19).join(', ')+', … '+n[n.length-1]:n.length>1?n.slice(0,-1).join(', ')+', & '+n[n.length-1]:n[0]||'';
    s=(a?a+' ':'')+`(${year||(ru?'б. г.':'n.d.')}). `+t+(kind==='d'?(ru?' [Диссертация]':' [Dissertation]'):'')+'. ';
    if(kind==='j')s+=[src,vol&&vol+(iss?`(${iss})`:'')||iss&&`(${iss})`,pg].filter(Boolean).join(', ')+'.';
    else if(kind==='c')s+=(ru?'В ':'In ')+src+(pg?(ru?' (с. ':' (pp. ')+pg+')':'')+'.';
    else if(src)s+=src+'.';
    if(doi)s+=' https://doi.org/'+doi;else if(url)s+=' '+url}
  else if(style==='en'){                                // References по приложению А ГОСТ Р 7.0.7-2021
    const a=(A.length>6?A.slice(0,6):A).map(x=>x.f+(x.i.length?' '+I(x,' '):'')).join(', ')+(A.length>6?', et al.':'');s=(a?a+(/\.$/.test(a)?' ':'. '):'')+t+'. ';
    if(book)s+=[src,year].filter(Boolean).join('; ')+'.'+(pg?' '+pg+' p.':'');
    else if(kind==='w')s+=(src?src+'. ':'')+(year?year+'.':'');
    else{const vp=(vol||'')+(iss?`(${iss.replace(/–/g,'-')})`:'')+(pg?':'+pg.replace(/–/g,'-'):'');s+=(kind==='c'?'In: ':'')+src+(src?'. ':'')+(year||'')+(vp?';'+vp:'')+'.'}
    s=s.trim()+(d.inRuss?' (In Russ.).':'')+(url&&!dl?` URL: ${url} (accessed ${acc}).`:'')+(doi?' https://doi.org/'+doi+'.':'')}
  else{
    // «Город: Издательство» → «Город : Издательство»; у диссертации вместо издательства организация
    const pm=book&&/^([^:]{2,60}?)\s*:\s*(\S.*)$/.exec(src),pub=pm?pm[1]+' : '+pm[2]:src,imp=x=>[x,year].filter(Boolean).join(', ');
    const deg=kind==='d'?dissKind(v.degree):null,n=A.map(x=>(x.i.length?I(x,' ')+' ':'')+x.f),oth=ru?' [и др.]':' [et al.]',vi2=vi.replace('No. ','no. ');
    const site=kind==='w'&&ru&&src&&!/[:[(]/.test(src)?src+' : [сайт]':src,link=url&&!dl?` URL: ${url} (дата обращения: ${acc}).`:'';
    if(style==='gost100'){                               // ГОСТ Р 7.0.100-2018
      const cont='Текст : '+(url||doi?'электронный':'непосредственный'),h=A.length&&A.length<4?A[0].f+(A[0].i.length?', '+I(A[0],' ')+' ':'. '):'';
      s=h+t+(deg?' : '+deg.full:'')+(n.length?' / '+(n.length>4?n.slice(0,3).join(', ')+oth:n.join(', ')):'')+(kind==='d'&&pm?' ; '+pm[2]:'')+'.';
      const D=doi?' – DOI '+doi+'.':'',U=link?' –'+link:'';
      if(book||!src)s+=(imp(kind==='d'&&pm?pm[1]:pub)?' – '+imp(kind==='d'&&pm?pm[1]:pub)+'.':'')+(pp?' – '+pp+'.':'')+(v.isbn?' – ISBN '+v.isbn.replace(/^isbn[\s:]*/i,'')+'.':'')+D+U+' – '+cont+'.';
      else{s+=D+' – '+cont+' // '+site+'.';for(const x of [year,vi2,pp])if(x)s+=' – '+x+'.';s+=U}}
    else{                                                // ГОСТ Р 7.0.5-2008, затекстовая ссылка
      const h=A.length&&A.length<4?A.map(x=>x.f+(x.i.length?' '+I(x,' '):'')).join(', ')+(A[A.length-1].i.length?' ':'. '):'';
      s=h+t+(deg?' : '+deg.short:'')+(kind==='w'?(ru?' [Электронный ресурс]':' [Electronic resource]'):'')+(A.length>3?' / '+n[0]+oth:'');
      if(book)s+='.'+(imp(kind==='d'&&pm?pm[1]:pub)?' '+imp(kind==='d'&&pm?pm[1]:pub)+'.':'')+(pp?' '+pp+'.':'');
      else{s+=src?' // '+site+'.':'.';for(const x of [year,vi2,pp])if(x)s+=' '+x+'.'}
      s+=link+(doi?' https://doi.org/'+doi+'.':'')}}
  const keep=[doi,url].filter(Boolean);                 // точки внутри DOI и адресов не трогаем
  keep.forEach((k,i)=>s=s.split(k).join('\u0001'+i+'\u0002'));
  s=s.replace(/\.{2,}/g,'.').replace(/ {2,}/g,' ');
  keep.forEach((k,i)=>s=s.split('\u0001'+i+'\u0002').join(k));
  return s.trim()}
/* запись источников прежнего вида, без изменений с версии 2.1.1 */
function oldRef(d,st){
  const v={};for(const k of REF_KEYS)v[k]=clean(d[k]);
  const {kind,title:t0,source:so,year,volume:vol,url}=v,iss=v.issue.replace(/(\d)\s*[-–]\s*(?=\d)/g,'$1–');
  const doi=stripDoi(v.doi),t=t0.replace(/\.$/,''),src=so.replace(/\.$/,''),ru=cyr(t+src),A=splitAuthors(v.authors),pg=v.pages.replace(/\s*[-–—]\s*/g,'–'),book=kind==='b'||kind==='d';
  const I=(x,sep='')=>x.i.map(c=>c+'.').join(sep),acc=v.accessed||new Date().toLocaleDateString('ru-RU');
  const vi=[vol&&(ru?'Т. ':'Vol. ')+vol,iss&&(ru?'№ ':'No. ')+iss].filter(Boolean).join(', ');
  const pp=pg?(book?pg+(ru?' с':' p'):(ru?'С. ':'P. ')+pg):'';let s='';
  if(st==='gost100'){
    const n=A.map(x=>(x.i.length?I(x,' ')+' ':'')+x.f),h=A.length&&A.length<4?A[0].f+(A[0].i.length?', '+I(A[0],' ')+' ':'. '):'';
    s=h+t+(n.length?' / '+(n.length>4?n.slice(0,3).join(', ')+(ru?' [и др.]':' [et al.]'):n.join(', ')):'')+'. – '+(ru?'Текст : '+(url||doi?'электронный':'непосредственный'):'Text : '+(url||doi?'electronic':'direct'));
    if(book)s+='. – '+(src?src+(year?', '+year:''):year)+'.'+(pp?' – '+pp+'.':'');
    else{s+=src?' // '+src+'.':'.';for(const x of [year,vi,pp])if(x)s+=' – '+x+'.'}
    if(doi)s+=' – DOI '+doi+'.';
    if(url)s+=' – URL: '+url+(ru?` (дата обращения: ${acc}).`:` (date accessed: ${acc}).`)}
  else{
    const a=A.length>4?joinAuthors(A.slice(0,3))+(ru?' [и др.]':' [et al.]'):joinAuthors(A)||v.authors;s=(a?a+' ':'')+t;
    if(book)s+='.'+(src?' – '+src+(year?', '+year:'')+'.':year?' – '+year+'.':'')+(pp?' – '+pp+'.':'');
    else if(kind==='w')s+=(ru||!A.length?' [Электронный ресурс].':' [Electronic resource].')+(src?' – '+src+'.':'')+(year?' – '+year+'.':'');
    else{s+=src?' // '+src+'.':'.';for(const x of [year,vi,pp])if(x)s+=' – '+x+'.'}
    if(url)s+=' – URL: '+url+` (дата обращения: ${acc}).`;
    if(doi)s+=' – DOI: '+doi+'.'}
  const keep=[doi,url].filter(Boolean);                 // точки внутри DOI и адресов не трогаем
  keep.forEach((k,i)=>s=s.split(k).join('\u0001'+i+'\u0002'));
  s=s.replace(/\.{2,}/g,'.').replace(/ {2,}/g,' ');
  keep.forEach((k,i)=>s=s.split('\u0001'+i+'\u0002').join(k));
  return s.trim()}
const refFor=(d,p)=>{const st=p.fmt.refStyle;return p.fmt.layout!=='classic'?fmtRef(d,st):/^gost/.test(st)?oldRef(d,st):fmtRef({...d,source:clean(d.source).replace(/\.$/,'')},st)};
/* «канд. мед. наук» → краткая (7.0.5) и полная (7.0.100) форма вида диссертации */
const SCI={'мед':'медицинских','техн':'технических','экон':'экономических','пед':'педагогических','психол':'психологических','филол':'филологических','филос':'философских','ист':'исторических','юрид':'юридических','биол':'биологических','хим':'химических','социол':'социологических','полит':'политических','с.-х':'сельскохозяйственных','физ.-мат':'физико-математических','геол.-минерал':'геолого-минералогических','геогр':'географических','фармацевт':'фармацевтических','фарм':'фармацевтических','ветеринар':'ветеринарных','культурологии':'культурологии','искусствоведения':'искусствоведения','архитектуры':'архитектуры'};
function dissKind(x){x=clean(x);const ref=/автореф/i.test(x),doc=/д-?р|доктор/i.test(x),m=/(?:канд(?:идата?)?|д-?ра?|доктора?)\.?\s+(.+?)\.?(?:\s+наук)?$/i.exec(x),k=m?m[1].toLowerCase().replace(/\s+/g,''):'';
  const full=(ref?'автореферат диссертации':'диссертация')+(m?` на соискание ученой степени ${doc?'доктора':'кандидата'} ${SCI[k]||Object.values(SCI).find(v=>v===m[1].toLowerCase())||m[1]}${/^(культурологии|искусствоведения|архитектуры)$/.test(k)?'':' наук'}`:'');
  const abbr=m&&(Object.entries(SCI).find(([a,v])=>v===m[1].toLowerCase()&&a!==v)||[])[0],what=m?(doc?'д-ра ':'канд. ')+(abbr?abbr+'.':SCI[k]&&SCI[k]!==k?k+'.':m[1])+(/^(культурологии|искусствоведения|архитектуры)$/.test(k)?'':' наук'):'';
  return{full,short:(ref?'автореф. ':'')+'дис.'+(what?' … '+what:'')}}
/* запись для References: русские данные латиницей, с пометкой (In Russ.) */
function enRef(r){if(!r.data||!r.auto)return cyr(r.text)?translit(clean(r.text)):clean(r.text);
  const d=r.data,ru=cyr(d.title+d.source);if(!ru)return fmtRef(d,'en');const t={...d,inRuss:true};for(const k of ['authors','title','source'])t[k]=translit(d[k]);
  if(d.accessed)t.accessed=d.accessed;if(d.degree)t.title+=' [Dissertation]';return fmtRef(t,'en')}
function mkRef(data,p=P()){const d={};for(const k of REF_KEYS)d[k]=clean(data[k]);d.kind=KINDS[d.kind]?d.kind:'j';
  if(d.kind==='w'&&!d.accessed)d.accessed=new Date().toLocaleDateString('ru-RU');
  return{id:uid(),text:refFor(d,p),textEn:'',data:d,auto:true}}
const txtRef=t=>({id:uid(),text:t,textEn:''});
function restyleRefs(p){let n=0;p.refs.forEach(r=>{if(r.data&&r.auto){r.text=refFor(r.data,p);n++}});return n}

/* --- получение описаний --- */
const CR_KIND={'journal-article':'j',book:'b',monograph:'b','edited-book':'b','book-chapter':'c','proceedings-article':'c',dissertation:'d','posted-content':'w'};
const detag=s=>clean(String(s||'').replace(/<[^>]+>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'));
function crossrefData(m){
  const dp=(m.issued||m['published-print']||m['published-online']||{})['date-parts'],k=CR_KIND[m.type]||'j';
  const A=(m.author||[]).map(a=>a.family?{f:a.family,i:(a.given||'').split(/[\s.-]+/).filter(Boolean).map(x=>x[0].toUpperCase())}:{f:a.name||'',i:[]}).filter(a=>a.f);
  return{kind:k,authors:joinAuthors(A),title:detag((m.title||[''])[0])+((m.subtitle||[])[0]?': '+detag(m.subtitle[0]):''),
    source:k==='b'?[m['publisher-location'],m.publisher].filter(Boolean).join(': '):detag((m['container-title']||[])[0]||m.publisher),
    year:dp&&dp[0]&&dp[0][0]||'',volume:m.volume||'',issue:m.issue||'',pages:m.page||m['article-number']||'',doi:m.DOI||'',url:k==='w'&&m.DOI?'https://doi.org/'+m.DOI:'',isbn:k==='b'?(m.ISBN||[])[0]||'':''}}
async function getJson(url,ms=15000){const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
  try{const r=await fetch(url,{signal:c.signal});if(r.status===404)return null;if(!r.ok)throw new Error('ответ сервера '+r.status);return await r.json()}finally{clearTimeout(t)}}
const byDoi=async doi=>{const j=await getJson('https://api.crossref.org/works/'+encodeURIComponent(doi));return j&&crossrefData(j.message)};
const pmAuthor=a=>a.replace(/ ([A-Z]+)$/,(_,x)=>' '+x.split('').join('.')+'.');
const pubmedData=m=>({kind:'j',authors:(m.authors||[]).map(a=>pmAuthor(a.name)).join(', '),title:detag(m.title),source:m.fulljournalname||m.source,year:(/\d{4}/.exec(m.pubdate)||[''])[0],volume:m.volume||'',issue:m.issue||'',pages:m.pages||'',doi:((m.articleids||[]).find(x=>x.idtype==='doi')||{}).value||''});
async function byPmid(id){
  const j=await getJson('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id='+id);
  const m=j&&j.result&&j.result[id];if(!m||m.error)return null;
  return pubmedData(m)}

/* --- RIS, NBIB (PubMed), BibTeX --- */
function parseRis(t){const out=[];let r=null,last='';
  for(const line of t.split(/\r?\n/)){
    const m=/^([A-Z][A-Z0-9]{1,3})\s*- ?(.*)$/.exec(line);
    if(!m){if(r&&/^\s{4,}/.test(line)&&last)r[last][r[last].length-1]+=' '+line.trim();continue}
    const[,k,v]=m;if(k==='TY'||k==='PMID'){r={};out.push(r)}
    if(!r||k==='ER')continue;(r[k]=r[k]||[]).push(v.trim());last=k}
  return out.map(r=>{const g=(...ks)=>{for(const k of ks)if(r[k]&&r[k][0])return r[k][0];return''};
    if(r.PMID){const lid=[...(r.LID||[]),...(r.AID||[])].find(x=>/\[doi\]/.test(x))||'';
      return{kind:'j',authors:(r.AU||[]).map(pmAuthor).join(', '),title:g('TI'),source:g('JT','TA'),year:g('DP').slice(0,4),volume:g('VI'),issue:g('IP'),pages:g('PG'),doi:lid.replace(/\s*\[doi\]/,'')}}
    const k={BOOK:'b',CHAP:'c',CONF:'c',CPAPER:'c',THES:'d',ELEC:'w',WEB:'w'}[g('TY')]||'j',sp=g('SP'),ep=g('EP');
    return{kind:k,authors:joinAuthors(splitAuthors((r.AU||r.A1||[]).join('; ')+';')),title:g('TI','T1'),source:k==='b'||k==='d'?[g('CY','PP'),g('PB')].filter(Boolean).join(': '):g('T2','JF','JO','JA','BT','PB'),
      year:(/\d{4}/.exec(g('PY','Y1','DA'))||[''])[0],volume:g('VL'),issue:g('IS'),pages:sp&&ep&&!sp.includes('-')?sp+'–'+ep:sp,doi:stripDoi(g('DO')),url:k==='w'?g('UR'):'',isbn:k==='b'?g('SN'):''}}).filter(d=>d.title)}
function parseBib(t){const out=[],T=s=>clean(s.replace(/\\['"`^~=.uvHck]\{?([a-zA-Z])\}?/g,'$1').replace(/\\&/g,'&').replace(/[{}]/g,'').replace(/--/g,'–'));
  for(let i=0;(i=t.indexOf('@',i))>=0;){
    const m=/^@(\w+)\s*\{\s*([^,\s]*)\s*,/.exec(t.slice(i,i+300));if(!m){i++;continue}
    let j=i+m[0].length;const f={};
    for(;;){const k=/^[\s,]*([\w-]+)\s*=\s*/.exec(t.slice(j,j+200));if(!k)break;j+=k[0].length;let v='';
      if(t[j]==='{'){let d=1,s=++j;while(j<t.length&&d){if(t[j]==='{')d++;else if(t[j]==='}')d--;j++}v=t.slice(s,j-1)}
      else if(t[j]==='"'){const s=++j;while(j<t.length&&t[j]!=='"')j++;v=t.slice(s,j++)}
      else{const s=j;while(j<t.length&&!/[,}\n]/.test(t[j]))j++;v=t.slice(s,j)}
      f[k[1].toLowerCase()]=T(v)}
    i=j;
    const k={book:'b',inproceedings:'c',incollection:'c',conference:'c',inbook:'c',phdthesis:'d',mastersthesis:'d',online:'w',misc:f.doi?'j':'w'}[m[1].toLowerCase()]||'j';
    const au=(f.author||'').split(/\s+and\s+/).filter(Boolean).map(a=>{if(a.includes(','))return a;const w=a.trim().split(/\s+/);return w.length>1?w[w.length-1]+', '+w.slice(0,-1).join(' '):a}).join('; ');
    if(f.title)out.push({kind:k,authors:joinAuthors(splitAuthors(au+';')),title:f.title,source:k==='b'||k==='d'?[f.address||f.location,f.publisher||f.school].filter(Boolean).join(': '):f.journal||f.journaltitle||f.booktitle||f.publisher||'',
      year:(/\d{4}/.exec(f.year||f.date||'')||[''])[0],volume:f.volume||'',issue:f.number||f.issue||'',pages:f.pages||'',doi:stripDoi(f.doi||''),url:k==='w'?f.url||f.howpublished||'':'',isbn:k==='b'?f.isbn||'':''})}
  return out}
const parseRefFile=t=>/^\s*@\w+\s*\{/m.test(t)?parseBib(t):/^(TY|PMID)\s*- /m.test(t)?parseRis(t):null;
function toRis(p){return p.refs.map(r=>{const d=r.data;
  if(!d)return`TY  - GEN\r\nTI  - ${clean(r.text)}\r\n${extractDoi(r.text)?'DO  - '+extractDoi(r.text)+'\r\n':''}ER  - \r\n`;
  const L=[['TY',{j:'JOUR',b:'BOOK',c:'CHAP',d:'THES',w:'ELEC'}[d.kind]]];
  splitAuthors(d.authors).forEach(a=>L.push(['AU',a.f+(a.i.length?', '+a.i.map(x=>x+'.').join(' '):'')]));
  const[sp,ep]=(d.pages||'').split(/[–-]/);
  L.push(['TI',d.title],[d.kind==='b'||d.kind==='d'?'PB':'T2',d.source],['PY',d.year],['VL',d.volume],['IS',d.issue],['SP',sp],['EP',ep],['DO',d.doi],['UR',d.url],['SN',d.isbn]);
  return L.filter(x=>x[1]).map(x=>x[0]+'  - '+x[1]).join('\r\n')+'\r\nER  - \r\n'}).join('\r\n')}

/* добавление из поля быстрого ввода: готовые ссылки, DOI, PMID, RIS, BibTeX */
async function addRefsText(raw,p=P(),say=()=>{}){
  const st=parseRefFile(raw);if(st){st.forEach(d=>p.refs.push(mkRef(d,p)));return{ok:st.length,fail:0}}
  const items=raw.split(/\n+|•/).map(s=>s.replace(/^\s*(\[\d{1,3}\]\.?|\d{1,3}[.)](?!\d))\s*/,'').trim()).filter(Boolean);let ok=0,fail=0;
  for(const [i,it] of items.entries()){
    say(`Обрабатываю ${i+1} из ${items.length}…`);
    const doi=extractDoi(it),pm=/^(?:PMID:?\s*)?(\d{6,8})$/i.exec(it);
    if(doi&&stripDoi(it)===doi||pm){let d=null;try{d=pm?await byPmid(pm[1]):await byDoi(doi)}catch(e){}
      if(d&&d.title){p.refs.push(mkRef(d,p));ok++}else{p.refs.push(txtRef(pm?'PMID: '+pm[1]:'DOI: '+doi));fail++}}
    else{p.refs.push(txtRef(it));ok++}}
  return{ok,fail}}

/* --- порядок источников --- */
function reorderRefs(p,newRefs){const map=new Map(p.refs.map((r,i)=>[i+1,newRefs.indexOf(r)+1]));let n=0;
  const re=s=>s.replace(CITE_RE,(m,b)=>{const x=expandCite(b);if(!x.every(k=>map.has(k)))return m;const v='['+compactNums(x.map(k=>map.get(k)),citeSep(p))+']';if(v!==m)n++;return v});
  for(const o of [...p.figs,...p.tables])for(const k of ['caption','captionEn','title','titleEn','note'])if(o[k])o[k]=re(o[k]);   // в подписях ссылки обычным текстом
  p.refs=newRefs;return n}
function orderByText(p){const seen=[...new Set(usedRefs(p).filter(r=>r.startsWith('ref:')).map(r=>r.slice(4)))];const pos=id=>{const i=seen.indexOf(id);return i<0?1e9:i};return[...p.refs].sort((a,b)=>pos(a.id)-pos(b.id))}
const orderByAlpha=p=>[...p.refs].sort((a,b)=>(cyr(a.text.slice(0,12))?0:1)-(cyr(b.text.slice(0,12))?0:1)||a.text.localeCompare(b.text,'ru'));

/* --- сверка с Crossref --- */
const words=s=>new Set(String(s||'').toLowerCase().replace(/<[^>]+>/g,'').split(/[^a-zа-яё0-9]+/).filter(w=>w.length>2));
function titleIn(title,text){const a=words(title),b=words(text);if(!a.size)return 0;let n=0;a.forEach(w=>{if(b.has(w))n++});return n/a.size}
async function checkRef(r){
  const doi=extractDoi(r.text)||r.data&&stripDoi(r.data.doi),ref=clean(r.text);
  if(doi){
    const d=await byDoi(doi);
    if(!d)return{s:'warn',m:`DOI ${doi} нет в базе Crossref. Возможна опечатка, либо DOI выдан другим агентством (так бывает у российских журналов).`};
    const bad=[],k=titleIn(d.title,ref);
    if(d.title&&k<.6)bad.push(`под этим DOI в базе записано другое название: «${d.title}»`);
    if(d.year&&!ref.includes(d.year))bad.push('год в базе — '+d.year);
    const fam=(splitAuthors(d.authors)[0]||{}).f;if(k>=.6&&fam&&!cyr(fam)&&!cyr(ref)&&!ref.toLowerCase().includes(fam.toLowerCase()))bad.push('первый автор в базе — '+fam);
    const vol=String(d.volume||'');if(k>=.6&&vol&&!ref.split(/[^\w]+/).includes(vol))bad.push('том в базе — '+vol);
    return bad.length?{s:k<.6?'bad':'warn',m:bad.join('; ')+'.',d}:{s:'ok',m:'Совпадает с базой Crossref.',d}}
  const j=await getJson('https://api.crossref.org/works?rows=1&query.bibliographic='+encodeURIComponent(ref.slice(0,400)));
  const it=j&&j.message.items[0];if(!it)return{s:'warn',m:'DOI не указан, похожих записей не нашлось.'};
  const d=crossrefData(it);
  return titleIn(d.title,ref)>=.85&&words(d.title).size>2&&(!d.year||ref.includes(d.year))?{s:'warn',m:`DOI не указан. Подходит ${d.doi}: «${d.title}», ${d.year}.`,d,add:1}:{s:'warn',m:'DOI не указан, в Crossref работа не найдена. Проверьте источник вручную.'}}

/* --- транслитерация для References --- */
const TR={а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya'};
const translit=s=>String(s||'').replace(/[а-яё]/gi,(c,i,t)=>{const l=c.toLowerCase(),v=TR[l]??c;return c===l?v:/[А-ЯЁ]/.test(t[i+1]||'')?v.toUpperCase():v.charAt(0).toUpperCase()+v.slice(1)});
