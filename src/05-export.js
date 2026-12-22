/* ===== блоки текста из HTML редактора ===== */
function htmlBlocks(html,p){const root=parseHtml(html);const blocks=[];let cur=null;
  const nb=(kind,align,extra)=>{cur={kind,align,runs:[],refs:[],...extra};blocks.push(cur)};
  const need=()=>{if(!cur)nb('p','')};
  const list=(n,fmt,lvl)=>{const grp=uid();for(const li of n.children){if(li.tagName!=='LI')continue;nb('li',alignOf(li),{list:n.tagName.toLowerCase(),lvl,grp});
    for(const c of li.childNodes){if(/^(UL|OL)$/.test(c.tagName||''))list(c,fmt,lvl+1);else walk(c,fmt)}cur=null}};
  const walk=(n,fmt)=>{
    if(n.nodeType===3){const t=n.nodeValue.replace(/[\r\n\t]+/g,' ');if(!t||!cur&&!t.trim())return;need();cur.runs.push({...fmt,text:t});return}
    if(n.nodeType!==1)return;const tag=n.tagName.toLowerCase();
    if(n.classList.contains('xref')){need();const ref=n.dataset.ref||'',here=n.dataset.here!==undefined;cur.refs.push({ref,here});
      if(!here)cur.runs.push({...fmt,text:xrefText(ref,p,n.dataset.p),...(ref.startsWith('ref:')?{cite:xrefNum(ref,p)||0,page:n.dataset.p||''}:{})});return}
    if(n.classList.contains('fx')){const tex=n.dataset.tex||'';
      if(n.dataset.eq){nb('eq','',{tex,id:n.dataset.eq});nb('p','',{cont:1})}else{need();cur.runs.push({tex,text:tex})}return}
    if(tag==='br'){need();cur.runs.push({br:true});return}
    if(/^(p|div|h[1-6]|blockquote)$/.test(tag)){const inLi=cur&&cur.kind==='li';if(!inLi)nb(/^h/.test(tag)?'h':'p',alignOf(n));else if(cur.runs.length)cur.runs.push({br:true});for(const c of n.childNodes)walk(c,fmt);if(!inLi)cur=null;return}
    if(tag==='ul'||tag==='ol'){list(n,fmt,0);return}
    const f={...fmt};if(tag==='b'||tag==='strong')f.b=1;if(tag==='i'||tag==='em')f.i=1;if(tag==='u')f.u=1;if(tag==='sup')f.sup=1;if(tag==='sub')f.sub=1;
    if(tag==='a'&&/^https?:/i.test(n.getAttribute('href')||''))f.link=n.getAttribute('href');
    if(n.dataset.fs)f.fs=(f.fs||1)*(n.dataset.fs==='up'?1.15:0.87);
    const st=n.getAttribute('style')||'';if(/font-weight:\s*(bold|[6-9]00)/.test(st))f.b=1;if(/font-style:\s*italic/.test(st))f.i=1;if(/underline/.test(st))f.u=1;if(/vertical-align:\s*super/.test(st))f.sup=1;if(/vertical-align:\s*sub/.test(st))f.sub=1;
    for(const c of n.childNodes)walk(c,f)};
  for(const c of root.childNodes)walk(c,{});
  const blank=r=>r.br||!r.tex&&!r.text.trim();
  blocks.forEach(b=>{const r=b.runs;while(r.length&&blank(r[r.length-1]))r.pop();while(r.length&&blank(r[0]))r.shift();if(p.fmt.citeMerge)b.runs=mergeCites(r,citeSep(p))});
  return blocks.filter(b=>b.kind==='eq'||b.runs.length||b.refs.some(x=>x.here))}
/* соседние [1] [2] [3] → [1–3] */
function mergeCites(runs,sep=', '){const out=[];
  for(let i=0;i<runs.length;i++){const r=runs[i];if(!r.cite){out.push(r);continue}
    const g=[r];let j=i+1;
    for(;;){let k=j;while(k<runs.length&&runs[k].text!==undefined&&!runs[k].tex&&runs[k].cite===undefined&&/^[\s\u00a0,;]*$/.test(runs[k].text))k++;
      if(k<runs.length&&runs[k].cite){g.push(runs[k]);j=k+1}else break}
    if(g.length>1){const pg=g.filter(x=>x.page),np=compactNums(g.filter(x=>!x.page).map(x=>x.cite),sep);out.push({...r,text:'['+[np,...pg.map(x=>x.cite+', '+x.page)].filter(Boolean).join(pg.length?'; ':sep)+']'});i=j-1}
    else out.push(r)}
  return out}

/* ===== сведения об авторах по ГОСТ Р 7.0.7-2021, п. 4.9 ===== */
const orcidUrl=a=>{const o=a.orcid.trim().replace(/^https?:\/\/(www\.)?orcid\.org\//i,'');return o?'https://orcid.org/'+o:''};
/* → {names:[{t,sup}], lines:[{sup,t}], corr} : что стоит под заглавием */
function byline(p,en){const au=p.authors.filter(a=>a.name.trim()),n=au.length,big=n>4,ok=x=>+x>=1&&+x<=p.affs.length;
  const corr=n>1?au.find(a=>a.corr&&a.email.trim())||big&&au.find(a=>a.email.trim())||null:null;
  const A=au.map(a=>{const v=affNums(a).filter(ok).map(Number);return v.length?v:p.affs.length===1?[1]:[]}),seq=[...new Set(A.flat())];
  const T=i=>clean(en?p.affs[i-1].textEn:p.affs[i-1].text).replace(/[\s.;,]+$/,''),con=a=>[!corr&&a.email.trim(),orcidUrl(a)].filter(Boolean),J=x=>x.filter(Boolean).join(', ');
  const lines=[],put=(sup,t)=>{if(t)lines.push({sup,t})};let sup;
  if(n===1){const m=seq.length>1;sup=()=>m?seq.map((_,k)=>k+1).join(', '):'';if(!seq.length)put('',J(con(au[0])));seq.forEach((i,k)=>put(m?String(k+1):'',J([T(i),...(k?[]:con(au[0]))])))}
  else if(big){const m=seq.length>1;sup=i=>m?A[i].map(x=>seq.indexOf(x)+1).join(', '):'';seq.forEach((i,k)=>put(m?String(k+1):'',T(i)))}
  else if(A.every(x=>x.length===1)&&seq.length===n){sup=i=>String(i+1);au.forEach((a,i)=>put(String(i+1),J([T(A[i][0]),...con(a)])))}
  else{sup=i=>String(i+1);seq.forEach(x=>put(au.map((_,i)=>A[i].includes(x)?i+1:0).filter(Boolean).join(', '),T(x)));au.forEach((a,i)=>put(String(i+1),J(con(a))));if(!lines.length)sup=()=>''}
  return{names:au.map((a,i)=>({t:nameAs(a,big?'short':'full',en),sup:sup(i)})),lines,corr,big,au}}
/* дополнительные сведения в конце: степень, звание, SPIN и то, что не поместилось на первой полосе */
function aboutAuthors(p,en){const b=byline(p,en),out=[];b.au.forEach(a=>{const d=clean(en?a.detailsEn:a.details).replace(/[\s.;,]+$/,''),sp=a.spin.trim(),mail=b.corr&&a!==b.corr&&a.email.trim(),o=b.big&&orcidUrl(a);
    const rest=[d,sp&&'SPIN '+sp.replace(/^spin[-\s:]*(код)?[\s:]*/i,''),mail,o].filter(Boolean);if(rest.length)out.push({n:nameAs(a,b.big?'full':'short',en),t:rest.join(', '),dot:!mail&&!o})});return out}
const pubLine=(p,en)=>{const y=clean(p.jYear),v=clean(p.jVol),i=clean(p.jIss),pg=clean(p.jPages).replace(/\s*[-–—]\s*/g,'–'),j=clean(p.jRu)||clean(p.jEn);if(!j||!y)return'';
  return[en?clean(p.jEn)||translit(clean(p.jRu)):j,y,[v&&(en?'Vol. ':'Т. ')+v,i&&(en?'no. ':'№ ')+i].filter(Boolean).join(', '),pg&&(en?'P. ':'С. ')+pg].filter(Boolean).join('. ')+'.'};
/* библиографическая запись для цитирования, п. 4.20.1 */
function citeLine(p,en){if(!pubLine(p))return'';const au=p.authors.filter(a=>a.name.trim()).map(a=>nameAs(a,'cite',en)).join(', '),d={kind:'j',authors:au,year:p.jYear,volume:p.jVol,issue:p.jIss,pages:p.jPages,doi:p.doi};
  if(!en)return fmtRef({...d,title:p.titleRu,source:p.jRu||p.jEn},'gost5');const t=clean(p.titleEn);return t?fmtRef({...d,title:t,source:translit(clean(p.jEn)||clean(p.jRu)),inRuss:cyr(p.titleRu)},'en'):''}
const copyLine=p=>{const a=p.authors.filter(x=>x.name.trim()).map(x=>nameAs(x,'cite')).join(', ');return a&&clean(p.jYear)?`© ${a}, ${clean(p.jYear)}`:''};
const kwLine=s=>clean(s).split(/;/.test(s)?';':',').map(x=>x.trim().replace(/\.$/,'')).filter(Boolean).join(', ');
const dateLine=(p,en)=>{const x=[[p.dRecv,'поступила в редакцию','submitted'],[p.dAppr,'одобрена после рецензирования','approved after reviewing'],[p.dAcc,'принята к публикации','accepted for publication']].filter(d=>clean(d[0])).map((d,i)=>(en?d[2]:d[1])+' '+clean(d[0]));
  return x.length?(en?'The article was ':'Статья ')+x.join('; ')+'.':''};

/* ===== сборка документа (общая модель для DOCX, предпросмотра и остальных форматов) =====
   part: 'all' — рукопись целиком, 'blind' — без сведений об авторах */
function buildDoc(p,part='all'){const F=p.fmt,N=[],blind=part==='blind';
  const add=(runs,o={})=>N.push({k:'p',runs:typeof runs==='string'?(runs?[{text:runs}]:[]):runs,jc:'both',first:true,sz:F.size,...o});
  const C={first:false,jc:'center'};
  const head=(t,o={})=>add([{text:F.headCaps?t.toUpperCase():t,b:1}],{first:F.headAlign==='indent',jc:F.headAlign==='center'?'center':'left',keepNext:1,before:12,h:1,...o});
  const figN=id=>p.figs.findIndex(f=>f.id===id)+1,tblN=id=>p.tables.findIndex(t=>t.id===id)+1,placed=new Set();
  const hereSet=new Set(p.sections.flatMap(s=>[...s.html.matchAll(/<span[^>]*data-here[^>]*>/g)].map(m=>(/data-ref="([^"]+)"/.exec(m[0])||[])[1])));
  const sent=s=>{s=clean(s);if(/^[а-яё]{3}/.test(s))s=s[0].toUpperCase()+s.slice(1);return s&&!/[.!?…]$/.test(s)?s+'.':s};
  const place=ref=>{if(placed.has(ref))return;const [k,id]=ref.split(':');
    if(k==='fig'){const f=p.figs.find(f=>f.id===id);if(!f)return;placed.add(ref);N.push({k:'img',fig:f});
      const n=!!clean(f.note),en=F.enCaptions&&clean(f.captionEn);
      add(`Рис. ${figN(id)}.`+(clean(f.caption)?' '+clean(f.caption):''),{...C,sz:F.capSize,after:n||en?0:8,keepNext:n||en?1:0,cap:1});
      if(en)add(`Fig. ${figN(id)}. `+clean(f.captionEn),{...C,sz:F.capSize,after:n?0:8,cap:1});
      if(n)add(sent(f.note),{...C,sz:F.capSize,after:8})}
    else if(k==='tbl'){const t=p.tables.find(t=>t.id===id);if(!t)return;placed.add(ref);
      add(`Таблица ${tblN(id)}`+(clean(t.title)?' – '+clean(t.title):''),{first:false,jc:'left',sz:F.capSize,keepNext:1,before:8,cap:1});
      if(F.enCaptions&&clean(t.titleEn))add(`Table ${tblN(id)} – `+clean(t.titleEn),{first:false,jc:'left',sz:F.capSize,keepNext:1,cap:1});
      N.push({k:'tbl',t,sz:F.tblSize});
      if(clean(t.note))add([{text:'Примечание. ',i:1},{text:sent(t.note).replace(/^p(?= ?[<>=])/i,'p')}],{first:false,sz:Math.max(9,F.tblSize-1),after:8});else add('',{first:false,sz:8})}};
  const emit=(blocks,o={})=>blocks.forEach((b,bi)=>{
    if(b.kind==='eq')N.push({k:'eq',tex:b.tex,n:eqIds(p).indexOf(b.id)+1,sz:F.size});
    else if(b.runs.length||bi===0&&o.lead){let runs=b.runs;if(bi===0&&o.lead)runs=[{text:o.lead,b:1},...runs];
      if(b.kind==='h')add(runs.map(r=>({...r,b:1})),{first:F.headAlign==='indent',jc:b.align||'left',keepNext:1,before:6,h:2});
      else add(runs,{jc:b.align||'both',first:!b.cont&&b.align!=='center'&&b.align!=='right',...(b.kind==='li'?{li:{t:b.list,lvl:Math.min(b.lvl,3),g:b.grp},first:false}:{})})}
    b.refs.forEach(x=>{if(/^(fig|tbl):/.test(x.ref)&&(x.here||!hereSet.has(x.ref)))place(x.ref)})});
  const au=p.authors.filter(a=>a.name.trim()),hasEn=!!(clean(p.titleEn)||htmlBlocks(p.absEn,p).length||clean(p.kwEn));
  if(F.layout==='classic'){                         // прежний вид, без изменений с версии 2.1.1
    if(clean(p.udk))add('УДК '+clean(p.udk).replace(/^УДК\s*/i,''),{first:false,jc:'left'});
    if(clean(p.vak))add('Специальность ВАК: '+clean(p.vak),{first:false,jc:'left'});
    if(clean(p.doi))add('DOI: '+stripDoi(p.doi),{first:false,jc:'left'});
    if(F.showType&&p.type)add(p.type,{first:false,jc:'left'});
    add([{text:clean(p.titleRu)||'Название статьи',b:1}],{...C,before:6,title:1});
    const many=p.affs.length>1;
    const people=en=>{if(blind||!au.length)return;const runs=[];
      au.forEach((a,i)=>{if(i)runs.push({text:', '});runs.push({text:clean(en?a.nameEn||translit(a.name):a.name),b:1});const n=affNums(a).join(',');const s=(many?n:'')+(a.corr?'*':'');if(s)runs.push({text:s,sup:1,b:1})});add(runs,C);
      p.affs.forEach((a,i)=>{const t=clean(en?a.textEn:a.text);if(!t)return;add([...(many?[{text:String(i+1),sup:1},{text:' '}]:[]),{text:t,i:1}],{...C,sz:F.capSize})});
      if(!en){const c=au.find(a=>a.corr&&a.email.trim());if(c)add([{text:'*',sup:1},{text:' Автор для переписки: '+clean(c.email)}],{...C,sz:F.capSize})}};
    people(false);add('',{first:false});
    const absR=htmlBlocks(p.absRu,p);if(absR.length)emit(absR,{lead:'Аннотация. '});
    if(clean(p.kwRu))add([{text:'Ключевые слова: ',b:1},{text:clean(p.kwRu)}]);
    const absE=htmlBlocks(p.absEn,p),enPeople=!blind&&(au.some(a=>a.nameEn.trim())||p.affs.some(a=>a.textEn.trim()));
    if(clean(p.titleEn)||absE.length||clean(p.kwEn)){add('',{first:false});if(clean(p.titleEn))add([{text:clean(p.titleEn),b:1}],C);
      if(enPeople){people(true);add('',{first:false})}
      if(absE.length)emit(absE,{lead:'Abstract. '});if(clean(p.kwEn))add([{text:'Keywords: ',b:1},{text:clean(p.kwEn)}])}
  }else{
    // --- до текста: п. 4.1.6 ГОСТ Р 7.0.7-2021, сначала на русском, затем то же на английском ---
    const L={first:false,jc:'left'},title=t=>clean(t).replace(/([^.])\.$/,'$1'),say=(k,label,en)=>{const t=clean(p[k+(en?'En':'')]);if(t&&!blind)add([{text:label+': ',b:1},{text:/[.!?…]$/.test(t)?t:t+'.'}])};
    const people=en=>{const b=byline(p,en);if(blind||!b.au.length)return;const runs=[];
      b.names.forEach((x,i)=>{if(i)runs.push({text:', '});runs.push({text:x.t,b:1});if(x.sup)runs.push({text:x.sup,sup:1,b:1})});add(runs,C);
      b.lines.forEach(x=>add([...(x.sup?[{text:x.sup,sup:1}]:[]),{text:x.t}],{...C,sz:F.capSize}));
      if(b.corr)add((en?'Corresponding author: ':'Автор, ответственный за переписку: ')+nameAs(b.corr,'full',en)+', '+clean(b.corr.email),{...C,sz:F.capSize})};
    const tail=(en,cite)=>{say('thanks',en?'Acknowledgments':'Благодарности',en);say('funding',en?'Funding':'Финансирование',en);
      const c=blind?'':citeLine(p,en);if(c)add([{text:en?'For citation: ':'Для цитирования: ',b:1},{text:c}])};
    const absE=htmlBlocks(p.absEn,p);
    if(!blind&&pubLine(p)){add(pubLine(p),L);if(hasEn)add(pubLine(p,1),L)}
    if(clean(p.rubRu))add(clean(p.rubRu),L);
    if(F.showType&&p.type)add(p.type,L);
    if(clean(p.udk))add('УДК '+clean(p.udk).replace(/^УДК\s*/i,''),L);
    if(clean(p.doi))add('https://doi.org/'+stripDoi(p.doi),L);
    if(clean(p.vak))add('Специальность ВАК: '+clean(p.vak),L);
    add([{text:title(p.titleRu)||'Название статьи',b:1}],{...C,before:6,title:1});
    people(false);add('',{first:false});
    const absR=htmlBlocks(p.absRu,p);if(absR.length)emit(absR,{lead:'Аннотация. '});
    if(clean(p.kwRu))add([{text:'Ключевые слова: ',b:1},{text:kwLine(p.kwRu)}]);
    tail(false);
    if(hasEn){add('',{first:false});if(clean(p.rubEn))add(clean(p.rubEn),L);
      if(F.showType&&TYPE_EN[p.type])add(TYPE_EN[p.type],L);
      if(clean(p.titleEn))add([{text:title(p.titleEn),b:1}],C);
      people(true);add('',{first:false});
      if(absE.length)emit(absE,{lead:'Abstract. '});if(clean(p.kwEn))add([{text:'Keywords: ',b:1},{text:kwLine(p.kwEn)}]);
      tail(true)}
    if(!blind&&copyLine(p))add(copyLine(p),{...L,sz:F.capSize,before:6,copy:1});
  }
  // объекты без ссылок в тексте встают после раздела с результатами, а если его нет — после последнего непустого
  const S=p.sections.map(s=>({s,b:htmlBlocks(s.html,p)})),filled=S.filter(x=>x.b.length),last=S.find(x=>x.s.id==='results')||S.find(x=>/результат/i.test(x.s.title))||filled[filled.length-1]||S[S.length-1];
  const linked=new Set(usedRefs(p)),loose=[...p.figs.map(f=>'fig:'+f.id),...p.tables.map(t=>'tbl:'+t.id)].filter(r=>!linked.has(r));
  S.forEach(x=>{if(x.b.length){if(clean(x.s.title))head(clean(x.s.title));emit(x.b)}if(x===last)loose.forEach(place)});
  if(!S.length)loose.forEach(place);
  if(F.layout==='classic'){
    OLD_EXTRA.forEach(([k,t])=>{if(!clean(p[k])||blind&&/^(funding|thanks|contrib)$/.test(k))return;add([{text:t+'. ',b:1},{text:clean(p[k])}],{before:6})});
    if(p.refs.length){head(F.refsTitle||'Список литературы');p.refs.forEach((r,i)=>add(`${i+1}. ${clean(r.text)}`));
      if(F.refsEn){head('References');p.refs.forEach((r,i)=>add(`${i+1}. ${clean(r.textEn)||(cyr(r.text)?translit(clean(r.text)):clean(r.text))}`))}}
    if(!blind){const sup=String(p.supervisors||'').split('\n').map(s=>s.trim()).filter(Boolean);
      const det=a=>[clean(a.details),a.orcid.trim()&&'ORCID: '+a.orcid.trim().replace(/^https?:\/\/orcid\.org\//,''),a.spin.trim()&&'eLibrary SPIN: '+a.spin.trim(),a.email.trim()&&'e-mail: '+a.email.trim()].filter(Boolean).join('; ');
      if(au.some(det)||sup.length){head('Сведения об авторах');au.forEach(a=>add([{text:clean(a.name),b:1},{text:det(a)?' — '+det(a):''}]));sup.forEach((s,i)=>add(i?[{text:s}]:[{text:'Научный руководитель: ',b:1},{text:s}]))}}
  }else{
    EXTRA.forEach(([k,t,en])=>{if(!en&&clean(p[k]))add([{text:t+'. ',b:1},{text:clean(p[k])}],{before:6})});   // в стандарте не описаны
    if(p.refs.length){head(F.refsTitle||'Список источников');p.refs.forEach((r,i)=>add(`${i+1}. ${clean(r.text)}`));
      if(F.refsEn){head('References');p.refs.forEach((r,i)=>add(`${i+1}. ${clean(r.textEn)||enRef(r)}`))}}
    // --- после текста: п. 4.1.7, 4.9.7, 4.19, 4.20 ---
    const nAu=p.authors.filter(a=>a.name.trim()).length,after=en=>{
      const inf=blind?[]:aboutAuthors(p,en),sup=en||blind?[]:String(p.supervisors||'').split('\n').map(x=>x.trim()).filter(Boolean);
      if(inf.length){head(en?'Information about the author'+(nAu>1?'s':''):'Информация об автор'+(nAu>1?'ах':'е'));inf.forEach((x,i)=>add([{text:x.n,b:1},{text:' – '+x.t+(x.dot?i<inf.length-1?';':'.':'')}]))}
      sup.forEach((x,i)=>add(i?[{text:x}]:[{text:'Научный руководитель: ',b:1},{text:x}],{before:i?0:6}));
      const cl=blind?[]:String(p[en?'contribEn':'contrib']||'').split('\n').map(x=>x.trim()).filter(Boolean),ct=[{text:en?'Contribution of the authors: ':'Вклад авторов: ',b:1}];
      if(cl.length===1)add([...ct,{text:sent(cl[0]).replace(/^./,c=>/^[А-ЯЁA-Z][а-яёa-z]+\s+[А-ЯЁA-Z]\./.test(cl[0])?c:c.toLowerCase())}],{before:6});else if(cl.length){add(ct,{before:6,keepNext:1});cl.forEach(x=>add(x))}
      let cf=clean(p[en?'conflictEn':'conflict']);if(en&&!cf&&noConf(p.conflict))cf=nAu>1?'The authors declare no conflicts of interests.':'The author declares no conflicts of interests.';
      if(cf)add(/^(автор|the author)/i.test(cf)?sent(cf):[{text:en?'Conflict of interests: ':'Конфликт интересов: ',b:1},{text:sent(cf)}],{before:cl.length?0:6})};
    after(false);if(hasEn)after(true);
    if(!blind)[dateLine(p),hasEn&&dateLine(p,1)].forEach((x,i)=>x&&add(x,{before:i?0:6}));
  }
  return N}
function imgCm(f,F){const pxcm=2.54/96,w=(f.w||600)*pxcm,h=(f.h||400)*pxcm,W=21-F.ml-F.mr,H=(29.7-F.mt-F.mb)*.78;
  const k=f.width&&f.width<100?Math.min(W*f.width/100/w,H/h):Math.min(1,W/w,H/h);return{w:w*k,h:h*k}}

/* --- в HTML (предпросмотр, PDF, файл .html) --- */
const listNum=()=>{const c={};return li=>{c[li.g]=(c[li.g]||0)+1;return li.t==='ol'?c[li.g]+(li.lvl===1?') ':'. '):'– '}};
const runHtml=(r,sz)=>{if(r.br)return'<br>';if(r.tex)return mathHtml(r.tex);let s=esc(r.text);if(r.b)s=`<b>${s}</b>`;if(r.i)s=`<i>${s}</i>`;if(r.u)s=`<u>${s}</u>`;if(r.sup)s=`<sup>${s}</sup>`;if(r.sub)s=`<sub>${s}</sub>`;if(r.fs)s=`<span style="font-size:${Math.round(sz*r.fs*2)/2}pt">${s}</span>`;if(r.link)s=`<a href="${esc(r.link)}" target="_blank" rel="noopener">${s}</a>`;return s};
const isNum=s=>/^[<>≤≥≈±~\s]*[-–−]?\d[\d\s.,±–−()%*;:/-]*$/.test(s||'');
function toHtml(N,p){const F=p.fmt,num=listNum();return N.map(n=>{
  if(n.k==='p'){
    const ind=n.li?`padding-left:${(F.indent+.63*(n.li.lvl+1)).toFixed(2)}cm;text-indent:-.63cm;`:`text-indent:${n.first?F.indent+'cm':'0'};`;
    const st=`text-align:${n.jc==='both'?'justify':n.jc};font-size:${n.sz}pt;${ind}${n.before?'margin-top:'+n.before+'pt;':''}${n.after?'margin-bottom:'+n.after+'pt;':''}`;
    const inner=(n.li?`<span style="display:inline-block;min-width:.63cm;text-indent:0">${num(n.li)}</span>`:'')+n.runs.map(r=>runHtml(r,n.sz)).join('');
    return`<p style="${st}"${n.keepNext?' class="kn"':''}>${inner||'&nbsp;'}</p>`}
  if(n.k==='eq')return`<div class="eq" style="font-size:${n.sz}pt;margin:4pt 0"><span>${mathHtml(n.tex,true)}</span><span>(${n.n})</span></div>`;
  if(n.k==='img'){const c=imgCm(n.fig,F);return`<p class="kn" style="text-align:center;margin-top:6pt"><img src="${esc(n.fig.data)}" alt="${esc(n.fig.caption)}" style="width:${c.w.toFixed(2)}cm;height:${c.h.toFixed(2)}cm"></p>`}
  if(n.k==='tbl'){const t=n.t,cols=Math.max(1,...t.rows.map(r=>r.length));return`<table style="font-size:${n.sz}pt">${t.rows.map((r,ri)=>`<tr>${Array.from({length:cols},(_,i)=>`<td style="${t.header&&ri===0?'font-weight:bold;text-align:center':isNum(r[i])?'text-align:center':''}">${esc(r[i]||'')||'&nbsp;'}</td>`).join('')}</tr>`).join('')}</table>`}
  return''}).join('')}
const pageCss=F=>`font-family:'${F.font}',Times,serif;line-height:${(F.line*1.15).toFixed(3)};padding:${F.mt}cm ${F.mr}cm ${F.mb}cm ${F.ml}cm`;
function htmlFile(p,N){return`<!DOCTYPE html>\n<html lang="ru"><head><meta charset="utf-8"><title>${esc(clean(p.titleRu)||tabName(p))}</title><style>body{max-width:21cm;box-sizing:border-box;margin:0 auto;${pageCss(p.fmt)}}p{margin:0}table{border-collapse:collapse;width:100%;line-height:1.15}td{border:1px solid #000;padding:2px 5px;vertical-align:top}img{max-width:100%;height:auto!important}.eq{display:flex;align-items:center}.eq>span:first-child{flex:1;text-align:center}</style></head><body>${toHtml(N,p)}</body></html>`}
/* --- в Markdown и простой текст --- */
function toText(N,md){const num=listNum();let fig=0;
  const R=r=>{if(r.br)return'\n';if(r.tex)return md?'$'+r.tex+'$':r.tex;if(!md)return r.text;
    const m=/^(\s*)([\s\S]*?)(\s*)$/.exec(r.text.replace(/([*_`\\])/g,'\\$1'));let s=m[2];if(!s)return m[0];
    if(r.b)s=`**${s}**`;if(r.i)s=`*${s}*`;if(r.sup)s=`<sup>${s}</sup>`;if(r.sub)s=`<sub>${s}</sub>`;if(r.link)s=`[${s}](${r.link})`;return m[1]+s+m[3]};
  return N.map(n=>{
    if(n.k==='p'){const plain=n.runs.map(r=>r.text||'').join('');if(!plain.trim())return null;
      if(md&&(n.title||n.h))return(n.title?'# ':n.h===1?'## ':'### ')+plain;
      let mark='';if(n.li){mark=num(n.li);if(md&&n.li.t==='ul')mark='- ';mark='  '.repeat(n.li.lvl)+mark}
      return mark+n.runs.map(R).join('')}
    if(n.k==='eq')return md?`$$${n.tex} \\tag{${n.n}}$$`:`${n.tex}   (${n.n})`;
    if(n.k==='img'){fig++;return md?`![](рис_${fig}.${imgExt(n.fig.data).replace('jpeg','jpg')})`:'[рисунок]'}
    if(n.k==='tbl'){const cols=Math.max(1,...n.t.rows.map(r=>r.length)),row=r=>Array.from({length:cols},(_,i)=>(r[i]||'').replace(/\n/g,' '));
      return md?n.t.rows.map((r,i)=>'| '+row(r).map(c=>c.replace(/\|/g,'\\|')).join(' | ')+' |'+(i===0?'\n|'+' --- |'.repeat(cols):'')).join('\n'):n.t.rows.map(r=>row(r).join('\t')).join('\n')}
    return null}).filter(x=>x!==null).join('\n\n')+'\n'}

/* ===== DOCX ===== */
const twip=cm=>Math.round(cm*567);
function rXml(r,base,ctx){
  if(r.br)return'<w:r><w:br/></w:r>';
  if(r.tex)return`<m:oMath>${toOmml(parseTex(r.tex).ast)}</m:oMath>`;
  let pr='';if(r.b)pr+='<w:b/><w:bCs/>';if(r.i)pr+='<w:i/><w:iCs/>';if(r.link)pr+='<w:color w:val="0563C1"/>';
  const pt=(r.fs||1)*base;if(pt!==ctx.F.size){const sz=Math.round(pt*2);pr+=`<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`}
  if(r.u||r.link)pr+='<w:u w:val="single"/>';if(r.sup)pr+='<w:vertAlign w:val="superscript"/>';else if(r.sub)pr+='<w:vertAlign w:val="subscript"/>';
  const x=`<w:r>${pr?'<w:rPr>'+pr+'</w:rPr>':''}<w:t xml:space="preserve">${xesc(r.text)}</w:t></w:r>`;
  if(r.link){const id='rIdL'+ctx.links.push(r.link);return`<w:hyperlink r:id="${id}">${x}</w:hyperlink>`}return x}
function pXml(runs,o,ctx){
  let ppr='';if(o.h)ppr+=`<w:pStyle w:val="Heading${o.h}"/>`;else if(o.cap)ppr+='<w:pStyle w:val="Caption"/>';if(o.keepNext)ppr+='<w:keepNext/>';
  if(o.li){let id=ctx.nums.get(o.li.g);if(!id){id=ctx.nums.size+1;ctx.nums.set(o.li.g,id);ctx.numT.push(o.li.t)}ppr+=`<w:numPr><w:ilvl w:val="${o.li.lvl}"/><w:numId w:val="${id}"/></w:numPr>`}
  const sp=[`w:before="${(o.before||0)*20}"`,`w:after="${(o.after||0)*20}"`];if(o.line)sp.push(`w:line="${o.line}" w:lineRule="auto"`);ppr+=`<w:spacing ${sp.join(' ')}/>`;
  if(!o.li)ppr+=`<w:ind w:firstLine="${o.first?twip(ctx.F.indent):0}"/>`;if(o.jc)ppr+=`<w:jc w:val="${o.jc}"/>`;
  const rp=o.sz!==ctx.F.size?`<w:rPr><w:sz w:val="${o.sz*2}"/><w:szCs w:val="${o.sz*2}"/></w:rPr>`:'';
  return`<w:p><w:pPr>${ppr}${rp}</w:pPr>${runs.map(r=>rXml(r,o.sz,ctx)).join('')}</w:p>`}
/* ширины столбцов — по содержимому, но не уже 1,2 см */
function colWidths(t,cols,total){
  const len=Array.from({length:cols},(_,c)=>{let mx=0,sum=0;t.rows.forEach(r=>{const s=String(r[c]||'');sum+=Math.min(s.length,60);s.split(/\s+/).forEach(w=>mx=Math.max(mx,w.length))});return Math.max(4,mx*1.25,sum/t.rows.length)});
  const S=len.reduce((a,b)=>a+b,0),min=Math.min(680,Math.floor(total/cols)),w=len.map(l=>Math.max(min,Math.floor(total*l/S))),k=total/w.reduce((a,b)=>a+b,0);return w.map(x=>Math.floor(x*k))}
function tblXml(n,ctx){
  const t=n.t,cols=Math.max(1,...t.rows.map(r=>r.length)),W=colWidths(t,cols,twip(21-ctx.F.ml-ctx.F.mr));
  const B=['top','left','bottom','right','insideH','insideV'].map(s=>`<w:${s} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join('');
  let x=`<w:tbl><w:tblPr><w:tblW w:w="${W.reduce((a,b)=>a+b,0)}" w:type="dxa"/><w:tblBorders>${B}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblLook w:val="0000"/></w:tblPr><w:tblGrid>${W.map(w=>`<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
  t.rows.forEach((row,ri)=>{const h=t.header&&ri===0;x+=`<w:tr><w:trPr><w:cantSplit/>${h?'<w:tblHeader/>':''}</w:trPr>`;
    for(let c=0;c<cols;c++){const runs=String(row[c]??'').split('\n').flatMap((l,i)=>[...(i?[{br:1}]:[]),{text:l,b:h}]);
      x+=`<w:tc><w:tcPr><w:tcW w:w="${W[c]}" w:type="dxa"/>${h?'<w:vAlign w:val="center"/>':''}</w:tcPr>${pXml(runs,{first:false,jc:h||isNum(row[c])?'center':'left',sz:n.sz,line:240},ctx)}</w:tc>`}
    x+='</w:tr>'});
  return x+'</w:tbl>'}
function imgXml(rid,n,c,alt){const cx=Math.round(c.w*360000),cy=Math.round(c.h*360000);
  return`<w:p><w:pPr><w:keepNext/><w:spacing w:before="120" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Рисунок ${n}" descr="${xesc(alt)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="image${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`}
const imgExt=d=>/^data:image\/jpe?g/.test(d)?'jpeg':'png';
function buildDocx(p,part='all'){
  const F=p.fmt,N=buildDoc(p,part),ctx={F,links:[],nums:new Map(),numT:[]},media=[],W=twip(21-F.ml-F.mr);let body='';
  const copy=N.find(n=>n.copy);
  N.forEach(n=>{if(n.copy)return;
    if(n.k==='p')body+=pXml(n.runs,n,ctx);
    else if(n.k==='tbl')body+=tblXml(n,ctx);
    else if(n.k==='eq')body+=`<w:p><w:pPr><w:tabs><w:tab w:val="center" w:pos="${W>>1}"/><w:tab w:val="right" w:pos="${W}"/></w:tabs><w:spacing w:before="80" w:after="80"/><w:ind w:firstLine="0"/></w:pPr><w:r><w:tab/></w:r><m:oMath>${toOmml(parseTex(n.tex).ast)}</m:oMath><w:r><w:tab/><w:t>(${n.n})</w:t></w:r></w:p>`;
    else if(n.k==='img'){const i=media.length+1,ext=imgExt(n.fig.data);media.push({name:`word/media/image${i}.${ext}`,data:b64bytes(n.fig.data.split(',')[1]),rid:'rIdImg'+i,target:`media/image${i}.${ext}`});body+=imgXml('rIdImg'+i,i,imgCm(n.fig,F),clean(n.fig.caption))}});
  const NS='http://schemas.openxmlformats.org/',WN=NS+'wordprocessingml/2006/main',R=NS+'officeDocument/2006/relationships',X='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',foot=F.pageNum!=='none';
  const doc=`${X}<w:document xmlns:w="${WN}" xmlns:r="${R}" xmlns:m="${NS}officeDocument/2006/math" xmlns:wp="${NS}drawingml/2006/wordprocessingDrawing" xmlns:a="${NS}drawingml/2006/main" xmlns:pic="${NS}drawingml/2006/picture"><w:body>${body}<w:sectPr>${foot?'<w:footerReference w:type="default" r:id="rIdF"/>':''}${copy?'<w:footerReference w:type="first" r:id="rIdF1"/>':''}<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${twip(F.mt)}" w:right="${twip(F.mr)}" w:bottom="${twip(F.mb)}" w:left="${twip(F.ml)}" w:header="567" w:footer="567" w:gutter="0"/>${copy?'<w:titlePg/>':''}</w:sectPr></w:body></w:document>`;
  const fn=xesc(F.font),fonts=`<w:rFonts w:ascii="${fn}" w:hAnsi="${fn}" w:eastAsia="${fn}" w:cs="${fn}"/>`;
  const st=(id,name,extra)=>`<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>${extra}</w:style>`;
  const hs=i=>st('Heading'+i,'heading '+i,`<w:pPr><w:keepNext/><w:outlineLvl w:val="${i-1}"/></w:pPr><w:rPr><w:b/><w:bCs/></w:rPr>`);
  const styles=`${X}<w:styles xmlns:w="${WN}"><w:docDefaults><w:rPrDefault><w:rPr>${fonts}<w:sz w:val="${F.size*2}"/><w:szCs w:val="${F.size*2}"/><w:lang w:val="ru-RU" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="${Math.round(F.line*240)}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${hs(1)}${hs(2)}${st('Caption','caption','')}<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="85" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="85" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;
  // списки: два описания (маркеры, номера), каждому списку своя нумерация с единицы
  const lvl=(i,f,t)=>`<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${f}"/><w:lvlText w:val="${t}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${twip(F.indent+.63*(i+1))}" w:hanging="${twip(.63)}"/></w:pPr></w:lvl>`;
  const L4=[0,1,2,3];
  const numbering=`${X}<w:numbering xmlns:w="${WN}"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${L4.map(i=>lvl(i,'bullet','–')).join('')}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${L4.map(i=>lvl(i,'decimal',`%${i+1}${i===1?')':'.'}`)).join('')}</w:abstractNum>${ctx.numT.map((t,i)=>`<w:num w:numId="${i+1}"><w:abstractNumId w:val="${t==='ol'?1:0}"/>${t==='ol'?L4.map(l=>`<w:lvlOverride w:ilvl="${l}"><w:startOverride w:val="1"/></w:lvlOverride>`).join(''):''}</w:num>`).join('')}</w:numbering>`;
  const pageP=`<w:p><w:pPr><w:jc w:val="${F.pageNum==='right'?'right':'center'}"/></w:pPr>${['begin','','end'].map(t=>`<w:r><w:rPr><w:sz w:val="24"/></w:rPr>${t?`<w:fldChar w:fldCharType="${t}"/>`:'<w:instrText xml:space="preserve"> PAGE </w:instrText>'}</w:r>`).join('')}</w:p>`;
  const ftr=x=>`${X}<w:ftr xmlns:w="${WN}">${x}</w:ftr>`,footer=ftr(pageP),footer1=copy?ftr(pXml(copy.runs,{...copy,before:0,line:240},ctx)+(foot?pageP:'')):'';
  const CT='application/vnd.openxmlformats-officedocument.wordprocessingml.',ov=(n,t)=>`<Override PartName="${n}" ContentType="${t}"/>`;
  const ct=`${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>${ov('/word/document.xml',CT+'document.main+xml')}${ov('/word/styles.xml',CT+'styles+xml')}${ov('/word/numbering.xml',CT+'numbering+xml')}${foot?ov('/word/footer1.xml',CT+'footer+xml'):''}${copy?ov('/word/footer2.xml',CT+'footer+xml'):''}${ov('/docProps/core.xml','application/vnd.openxmlformats-package.core-properties+xml')}</Types>`;
  const RL='http://schemas.openxmlformats.org/package/2006/relationships',rel=(id,t,to,ext)=>`<Relationship Id="${id}" Type="${t}" Target="${xesc(to)}"${ext?' TargetMode="External"':''}/>`;
  const rels=`${X}<Relationships xmlns="${RL}">${rel('rId1',R+'/officeDocument','word/document.xml')}${rel('rId2',RL+'/metadata/core-properties','docProps/core.xml')}</Relationships>`;
  const drels=`${X}<Relationships xmlns="${RL}">${rel('rId1',R+'/styles','styles.xml')}${rel('rId2',R+'/numbering','numbering.xml')}${foot?rel('rIdF',R+'/footer','footer1.xml'):''}${copy?rel('rIdF1',R+'/footer','footer2.xml'):''}${media.map(m=>rel(m.rid,R+'/image',m.target)).join('')}${ctx.links.map((l,i)=>rel('rIdL'+(i+1),R+'/hyperlink',l,1)).join('')}</Relationships>`;
  const now=new Date().toISOString().replace(/\.\d+Z$/,'Z');
  const core=`${X}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xesc(clean(p.titleRu))}</dc:title><dc:creator>${part==='blind'?'':xesc(p.authors.map(a=>clean(a.name)).filter(Boolean).join(', '))}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
  return zip([{name:'[Content_Types].xml',data:ct},{name:'_rels/.rels',data:rels},{name:'docProps/core.xml',data:core},{name:'word/document.xml',data:doc},{name:'word/styles.xml',data:styles},{name:'word/numbering.xml',data:numbering},...(foot?[{name:'word/footer1.xml',data:footer}]:[]),...(copy?[{name:'word/footer2.xml',data:footer1}]:[]),{name:'word/_rels/document.xml.rels',data:drels},...media],'application/vnd.openxmlformats-officedocument.wordprocessingml.document')}
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(u){let c=0xFFFFFFFF;for(let i=0;i<u.length;i++)c=CRC[(c^u[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0}
function zip(files,type='application/zip'){const enc=new TextEncoder(),parts=[],central=[];let off=0;const d=new Date();
  const time=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1),date=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
  for(const f of files){const name=enc.encode(f.name),data=typeof f.data==='string'?enc.encode(f.data):f.data,crc=crc32(data);
    const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(10,time,true);h.setUint16(12,date,true);h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);h.setUint16(26,name.length,true);parts.push(new Uint8Array(h.buffer),name,data);
    const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(12,time,true);c.setUint16(14,date,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,name.length,true);c.setUint32(42,off,true);central.push(new Uint8Array(c.buffer),name);off+=30+name.length+data.length}
  const cd=central.reduce((s,a)=>s+a.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cd,true);e.setUint32(16,off,true);
  return new Blob([...parts,...central,new Uint8Array(e.buffer)],{type})}
