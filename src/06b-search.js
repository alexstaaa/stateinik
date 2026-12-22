
/* ===== поиск статей сразу по нескольким базам ===== */
/* «О. Н. Иванова», «Иванова Ольга Николаевна», «John A. Smith» → «Фамилия И.О.» */
function personName(s){s=clean(s).replace(/,\s*$/,'').replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/,'');if(!s)return'';
  if(/^[A-ZА-ЯЁ]\.\s?[A-ZА-ЯЁ]{2,}$/.test(s))s=s.replace(/(\S)(\S*)$/,(_,a,b)=>a+b.toLowerCase());
  {const w=s.split(/\s+|(?:\.)(?=[A-ZА-ЯЁ])/).filter(Boolean),z=w[w.length-1];if(w.length>1&&/^[A-ZА-ЯЁ][a-zа-яё]?\.?$/.test(w[0])&&/^[A-ZА-ЯЁa-zа-яё'’-]{3,}$/.test(z)&&w.slice(0,-1).every(x=>/^[A-ZА-ЯЁ][a-zа-яё]?\.?$/.test(x)))return z+' '+w.slice(0,-1).map(x=>x.replace('.','')+'.').join('')}
  if(/,/.test(s)||/^(\S+\.\s?)+\S/.test(s)&&/^[A-ZА-ЯЁ]\./.test(s)||/\s([A-ZА-ЯЁ]\.?[\s-]?){1,3}$/.test(s))return joinAuthors(splitAuthors(s.replace(',',', ')+(/,/.test(s)?';':'')));
  const w=s.split(' ');if(w.length<2)return s;
  const pat=/(вич|вна|чна|оглы|кызы|улы|ович|евич)$/i,fam=/(ов|ова|ев|ева|ёв|ёва|ин|ина|ын|ына|ий|ая|ко|ук|юк|ян|дзе|швили|ых|их|ич)$/i;
  const first=cyr(s)&&(pat.test(w[w.length-1])&&w.length>2||w.length===2&&fam.test(w[0])&&!fam.test(w[1]));
  const f=first?w[0]:w[w.length-1],i=first?w.slice(1):w.slice(0,-1);
  return f+' '+i.map(x=>x.replace(/[^\p{L}]/gu,'')).filter(Boolean).map(x=>x[0].toUpperCase()+'.').join('')}
/* НАЗВАНИЕ ЗАГЛАВНЫМИ → обычными буквами; слова с цифрами не трогаем */
const calm=t=>t.length>20&&t===t.toUpperCase()&&t!==t.toLowerCase()?t.split(' ').map((w,i)=>/\d/.test(w)?w:i?w.toLowerCase():w[0]+w.slice(1).toLowerCase()).join(' '):t;
const range=(a,b)=>a?a+(b&&b!==a?'-'+b:''):'';
function openalexItem(w){const L=w.primary_location||{},b=w.biblio||{},repo=!L.source||L.source.type==='repository'||/cyberlenin/i.test(L.source.display_name),raw=L.raw_source_name||'',src=repo?(L.source&&raw.includes(L.source.display_name)||/cyberlenin|zenodo|repository|library|pubmed/i.test(raw)?'':raw):L.source.display_name,k=/^book$/.test(w.type)?'b':w.type==='book-chapter'?'c':w.type==='dissertation'?'d':'j',oa=(w.open_access||{}).oa_url||'';
  return{d:{kind:k,authors:(w.authorships||[]).map(a=>personName(a.raw_author_name||a.author&&a.author.display_name)).filter(Boolean).join(', '),title:calm(detag(w.display_name)),source:detag(src),year:w.publication_year||'',volume:b.volume||'',issue:b.issue||'',pages:range(b.first_page,b.last_page),doi:stripDoi(w.doi)},cites:w.cited_by_count||0,oa,link:L.landing_page_url||''}}
function doajItem(r){const b=r.bibjson||{},j=b.journal||{},doi=((b.identifier||[]).find(x=>/^doi$/i.test(x.type))||{}).id||'',u=((b.link||[]).find(x=>x.url)||{}).url||'';
  return{d:{kind:'j',authors:(b.author||[]).map(a=>personName(a.name)).filter(Boolean).join(', '),title:calm(detag(b.title)),source:detag(j.title),year:b.year||'',volume:j.volume||'',issue:j.number||'',pages:range(b.start_page,b.end_page),doi:stripDoi(doi)},cites:null,oa:u,link:u}}
const SRCH_N=20;
const SOURCES={
  openalex:{t:'OpenAlex',hint:'все области, в том числе статьи из КиберЛенинки',async run(q,o){const f=[o.from&&'from_publication_date:'+o.from+'-01-01',o.ru&&'language:ru'].filter(Boolean).join(',');
    const j=await getJson('https://api.openalex.org/works?search='+encodeURIComponent(q)+(f?'&filter='+f:'')+`&per-page=${SRCH_N}&page=${o.page}&select=doi,display_name,publication_year,type,authorships,primary_location,biblio,cited_by_count,open_access`);
    return{n:j?j.meta.count:0,items:(j?j.results:[]).map(openalexItem)}}},
  pubmed:{t:'PubMed',hint:'медицина и биология, запрос по-английски',async run(q,o){if(cyr(q))return{n:0,items:[],skip:'ищет только по-английски'};const E='https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
    const s=await getJson(E+`esearch.fcgi?db=pubmed&retmode=json&sort=relevance&retmax=${SRCH_N}&retstart=${(o.page-1)*SRCH_N}&term=`+encodeURIComponent(o.ru?`(${q}) AND russian[la]`:q)+(o.from?`&datetype=pdat&mindate=${o.from}&maxdate=3000`:''));
    const r=s&&s.esearchresult||{},ids=r.idlist||[];if(!ids.length)return{n:+r.count||0,items:[]};
    const j=await getJson(E+'esummary.fcgi?db=pubmed&retmode=json&id='+ids.join(','));
    return{n:+r.count||0,items:ids.map(id=>j&&j.result&&j.result[id]).filter(m=>m&&!m.error).map(m=>({d:pubmedData(m),cites:null,oa:'',link:'https://pubmed.ncbi.nlm.nih.gov/'+m.uid+'/'}))}}},
  crossref:{t:'Crossref',hint:'всё, у чего есть DOI',async run(q,o){
    const j=await getJson(`https://api.crossref.org/works?rows=${SRCH_N}&offset=${(o.page-1)*SRCH_N}&query.bibliographic=`+encodeURIComponent(q)+(o.from?'&filter=from-pub-date:'+o.from:''));
    // Crossref отдаёт всё, где совпало хоть одно слово: оставляем то, где совпала хотя бы половина
    const L=(j?j.message.items:[]).filter(m=>m.title&&m.title[0]).map(m=>{const d=crossrefData(m);d.title=calm(d.title);return d}).map((d,i)=>[d,j.message.items.filter(m=>m.title&&m.title[0])[i]]).map(([d,m])=>({d,cites:m['is-referenced-by-count']||0,oa:'',link:''})).filter(x=>relevance(q,x.d)>=(stems(q).length>3?.5:.6)&&(!o.ru||cyr(x.d.title)));
    return{n:null,items:L}}},
  doaj:{t:'DOAJ',hint:'журналы открытого доступа, много российских',async run(q,o){
    const s=q.replace(/[+\-&|!(){}\[\]^"~*?:\\\/]/g,' ').replace(/\s+/g,' ').trim().split(' ').join(' AND ')+(o.from?` AND bibjson.year:[${o.from} TO 3000]`:'')+(o.ru?' AND bibjson.journal.language:RU':'');
    const j=await getJson(`https://doaj.org/api/search/articles/${encodeURIComponent(s)}?pageSize=${SRCH_N}&page=${o.page}`);
    return{n:j?j.total:0,items:(j?j.results:[]).map(doajItem)}}}
};
/* доля слов запроса, которые есть в описании; окончания не учитываем */
const stems=s=>[...new Set(String(s||'').toLowerCase().replace(/ё/g,'е').split(/[^a-zа-я0-9]+/).filter(w=>w.length>2).map(w=>w.length>5?w.slice(0,Math.max(5,w.length-3)):w.slice(0,4)))];
function relevance(q,d){const a=stems(q);if(!a.length)return 1;const t=' '+(d.title+' '+d.authors+' '+d.source).toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]+/g,' ');return a.filter(w=>t.includes(' '+w)).length/a.length}
const titleKey=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]/g,'');
/* одна работа из разных баз — одна строка; пустые поля дополняются */
function mergeFound(list,add,src,q){add.forEach((x,k)=>{if(!x.d.title)return;const doi=x.d.doi.toLowerCase(),key=titleKey(x.d.title);
  let o=list.find(y=>doi&&y.d.doi.toLowerCase()===doi||(!doi||!y.d.doi)&&key.length>12&&titleKey(y.d.title)===key&&Math.abs((+y.d.year||0)-(+x.d.year||0))<2);
  const pts=1/(k+4);
  if(o){if(!o.src.includes(src))o.src.push(src);for(const f of REF_KEYS)if(!o.d[f]&&x.d[f])o.d[f]=x.d[f];if(cyr(x.d.title)&&!cyr(o.d.title)){o.d.title=x.d.title;if(cyr(x.d.authors))o.d.authors=x.d.authors;if(cyr(x.d.source))o.d.source=x.d.source}
    o.oa=o.oa||x.oa;o.link=o.link||x.link;o.cites=x.cites==null?o.cites:Math.max(o.cites||0,x.cites);o.pts+=pts}
  else{o={...x,src:[src],pts:pts+relevance(q,x.d)**2*.6};list.push(o)}});return list}
const SORTS={rel:['По соответствию',(a,b)=>b.pts-a.pts],year:['Сначала новые',(a,b)=>(+b.d.year||0)-(+a.d.year||0)||b.pts-a.pts],cites:['По цитированиям',(a,b)=>(b.cites||0)-(a.cites||0)||b.pts-a.pts]};
const inRefs=(d,p=P())=>{const doi=d.doi.toLowerCase(),key=titleKey(d.title);return p.refs.findIndex(r=>{const rd=(extractDoi(r.text)||r.data&&r.data.doi||'').toLowerCase();return doi&&rd?doi===rd:key.length>12&&titleKey(r.text).includes(key)})};
const Srch={q:'',from:'',ru:false,off:{},sort:'rel',items:[],stat:{},page:0,busy:false,seq:0};
async function runSearch(more){const S=Srch,q=clean(S.q);if(!q){toast('Введите, что искать',true);return}
  const use=Object.keys(SOURCES).filter(k=>!S.off[k]);if(!use.length){toast('Отметьте хотя бы одну базу',true);return}
  const seq=++S.seq;if(!more){S.items=[];S.page=0;S.stat={}}S.page++;S.busy=true;S.done=q;use.forEach(k=>S.stat[k]={...S.stat[k],wait:true});drawFound();
  if(/^10\.\d{4,9}\//.test(stripDoi(q))&&!more){try{const d=await byDoi(stripDoi(q));if(seq!==S.seq)return;if(d){mergeFound(S.items,[{d,cites:null,oa:'',link:''}],'crossref',q);S.stat={crossref:{n:1,got:1}};S.busy=false;drawFound();return}}catch(e){}if(seq!==S.seq)return}
  await Promise.all(use.map(async k=>{let r;try{r=await SOURCES[k].run(q,{page:S.page,from:S.from,ru:S.ru})}catch(e){logError('поиск '+k+': '+(e&&e.message||e));r={err:/429/.test(e&&e.message)?'лимит запросов исчерпан, попробуйте позже':e&&e.name==='AbortError'?'не ответил вовремя':'не отвечает'}}
    if(seq!==S.seq)return;const got=((S.stat[k]||{}).got||0)+(r.items||[]).length;S.stat[k]={...r,got,more:!r.err&&!r.skip&&(r.n==null?(r.items||[]).length>0:S.page*SRCH_N<r.n)};if(r.items)mergeFound(S.items,r.items,k,q);drawFound()}));
  if(seq===S.seq){S.busy=false;drawFound()}}
function renderSearchPane(){const S=Srch,y=new Date().getFullYear();$('#refpane').innerHTML=`<div class="qh" style="margin-bottom:6px"><label class="f" style="margin:0" for="srq">Тема, название, автор или DOI</label>${tipBtn('Запрос уходит только в отмеченные базы. PubMed понимает английский, остальные базы понимают оба языка.')}</div>
   <div class="row"><input id="srq" class="grow" value="${esc(S.q)}" placeholder="Например: tear film eyelid tone"><button class="primary" data-act="srGo">Найти</button></div>
   <div class="row srcs">${Object.entries(SOURCES).map(([k,s])=>`<label title="${esc(s.hint)}"><input type="checkbox" data-src="${k}" ${S.off[k]?'':'checked'}> ${s.t}</label>`).join('')}</div>
   <div class="row srcs"><label>Не старше <select id="srfrom"><option value="">любой год</option>${[1,3,5,10,20].map(n=>`<option value="${y-n}" ${+S.from===y-n?'selected':''}>${plural(n,'года','лет','лет')} (с ${y-n})</option>`).join('')}</select></label><label><input type="checkbox" id="srru" ${S.ru?'checked':''}> Только на русском</label><label>Порядок <select id="srsort">${Object.entries(SORTS).map(([k,s])=>`<option value="${k}" ${S.sort===k?'selected':''}>${s[0]}</option>`).join('')}</select></label></div>
   <div id="srout"></div>
   <div class="hint qh" style="margin-top:10px"><span>Искать в браузере: <a href="#" data-act="srWeb" data-w="scholar">Google Scholar</a> · <a href="#" data-act="srWeb" data-w="cyber">КиберЛенинка</a> · <a href="#" data-act="srWeb" data-w="elib">eLibrary</a> · <a href="#" data-act="srWeb" data-w="rsl">РГБ</a></span>${tipBtn('Эти сайты не дают программам искать напрямую, поэтому открываются в браузере. Найденное переносите сюда по DOI или готовой ссылкой через «Быстрый ввод».')}</div>`;
  drawFound()}
function drawFound(){const el=$('#srout');if(!el)return;const S=Srch,p=P();if(!S.page){el.innerHTML='';return}
  const st=Object.entries(S.stat).map(([k,s])=>`${SOURCES[k].t}: ${s.wait?'ищу…':s.err||s.skip||(s.n==null?s.got:s.n.toLocaleString('ru-RU'))}`).join(' · ');
  S.view=[...S.items].sort(SORTS[S.sort][1]);
  el.innerHTML=`<div class="hint" role="status">${esc(st)}</div>`+(S.view.length?`<div class="found">${S.view.map((x,i)=>{const n=inRefs(x.d,p),u=x.d.doi?'https://doi.org/'+encodeURI(x.d.doi):x.link;
    return`<div><div class="grow"><b>${esc(x.d.title)}</b><span>${esc([shortAuthors(x.d.authors),x.d.source,x.d.year].filter(Boolean).join(' · '))}</span><small>${x.src.map(k=>SOURCES[k].t).join(', ')}${x.cites?' · цитирований: '+x.cites:''}${/^https?:/i.test(u)?` · <a href="${esc(u)}" target="_blank" rel="noopener">страница статьи</a>`:''}${/^https?:/i.test(x.oa)&&x.oa!==u?` · <a href="${esc(x.oa)}" target="_blank" rel="noopener">полный текст</a>`:''}</small></div>${n>=0?`<span class="num">№ ${n+1}</span>`:`<button data-act="srAdd" data-i="${i}">Добавить</button>`}</div>`}).join('')}</div>`:S.busy?'':'<div class="empty">Ничего не нашлось. Попробуйте другие слова, другой язык или снимите ограничения.</div>')
    +(!S.busy&&Object.values(S.stat).some(s=>s.more)&&S.page<10?'<button data-act="srMore" style="margin-top:8px">Показать ещё</button>':'')}
const shortAuthors=s=>{const a=s.split(', ').filter(Boolean);return a.length>3?a.slice(0,3).join(', ')+(cyr(s)?' и др.':' et al.'):s};
/* перед добавлением уточняем описание по DOI: в поисковой выдаче часто нет тома и страниц */
async function addFound(i,btn){const x=Srch.view[i],p=P();if(!x)return;btn.disabled=true;btn.textContent='Добавляю…';const d={...x.d};
  if(d.doi){try{const c=await byDoi(d.doi);if(c){for(const k of ['source','year','volume','issue','pages'])if(!d[k]&&c[k])d[k]=c[k];if(c.authors&&(!d.authors||cyr(c.authors)===cyr(d.authors)))d.authors=c.authors;d.kind=c.kind==='w'?d.kind:c.kind;if(c.kind==='b')d.source=c.source||d.source}}catch(e){}}
  else if(x.link||x.oa){d.url=x.link||x.oa;d.accessed=new Date().toLocaleDateString('ru-RU')}
  if(inRefs(d,p)<0)p.refs.push(mkRef(d,p));p.modified=Date.now();
  if(p===P()){renderRefs();drawFound();markDirty();toast(`Источник № ${p.refs.length} добавлен`)}else if(App.projects[p.id])save(p.id,true)}
function searchWeb(w){const q=clean(Srch.q),e=encodeURIComponent(q),u={scholar:'https://scholar.google.com/scholar?hl=ru&q='+e+(Srch.from?'&as_ylo='+Srch.from:''),cyber:'https://cyberleninka.ru/search?q='+e,elib:'https://www.elibrary.ru/querybox.asp',rsl:'https://search.rsl.ru/ru/search#q='+e}[w];
  if(w==='elib'&&q&&navigator.clipboard)navigator.clipboard.writeText(q).then(()=>toast('Запрос скопирован, вставьте его в поле поиска eLibrary')).catch(()=>{});
  if(Native)Native.call('openUrl',{url:u});else window.open(u,'_blank','noopener')}
