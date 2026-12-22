/* ===== распаковка ZIP (своя, чтобы работало и в старых Safari) ===== */
const HUFF=(()=>{const mk=len=>{const cnt=new Uint16Array(16),off=new Uint16Array(16),sym=new Uint16Array(len.length);for(const l of len)cnt[l]++;cnt[0]=0;for(let i=1;i<16;i++)off[i]=off[i-1]+cnt[i-1];len.forEach((l,i)=>{if(l)sym[off[l]++]=i});return{cnt,sym}};
  const L=[];for(let i=0;i<288;i++)L.push(i<144?8:i<256?9:i<280?7:8);return{mk,ll:mk(L),dd:mk(Array(30).fill(5))}})();
function inflate(src,size){let out=new Uint8Array(size||src.length*4),op=0,ip=0,bb=0,bc=0;
  const room=n=>{if(op+n>out.length){const o=new Uint8Array(Math.max(out.length*2,op+n));o.set(out);out=o}};
  const bits=n=>{while(bc<n){if(ip>=src.length)throw new Error('Архив повреждён');bb|=src[ip++]<<bc;bc+=8}const v=bb&((1<<n)-1);bb>>>=n;bc-=n;return v};
  const dec=h=>{let code=0,first=0,idx=0;for(let l=1;l<16;l++){code|=bits(1);const c=h.cnt[l];if(code-c<first)return h.sym[idx+(code-first)];idx+=c;first=(first+c)<<1;code<<=1}throw new Error('Архив повреждён')};
  const LB=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],LE=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
  const DB=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],DE=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
  let last;do{last=bits(1);const type=bits(2);
    if(type===0){bb=bc=0;const n=src[ip]|src[ip+1]<<8;ip+=4;room(n);out.set(src.subarray(ip,ip+n),op);op+=n;ip+=n;continue}
    if(type===3)throw new Error('Архив повреждён');
    let ll=HUFF.ll,dd=HUFF.dd;
    if(type===2){const nl=bits(5)+257,nd=bits(5)+1,nc=bits(4)+4,cl=Array(19).fill(0);[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15].slice(0,nc).forEach(i=>cl[i]=bits(3));const h=HUFF.mk(cl),len=[];
      while(len.length<nl+nd){const s=dec(h);if(s<16)len.push(s);else{const v=s===16?len[len.length-1]:0;let r=s===16?3+bits(2):s===17?3+bits(3):11+bits(7);while(r--)len.push(v)}}
      ll=HUFF.mk(len.slice(0,nl));dd=HUFF.mk(len.slice(nl,nl+nd))}
    for(;;){let s=dec(ll);if(s<256){room(1);out[op++]=s;continue}if(s===256)break;s-=257;let n=LB[s]+bits(LE[s]);const d=dec(dd),dist=DB[d]+bits(DE[d]);if(dist>op)throw new Error('Архив повреждён');room(n);while(n--){out[op]=out[op-dist];op++}}
  }while(!last);
  return out.subarray(0,op)}
async function unzip(buf){const dv=new DataView(buf);let e=buf.byteLength-22;while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw new Error('Файл повреждён или это не документ Office');
  const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const files={},td=new TextDecoder();
  for(let i=0;i<n;i++){const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),usize=dv.getUint32(p+24,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);
    const name=td.decode(new Uint8Array(buf,p+46,nl));p+=46+nl+xl+cl;const start=lo+30+dv.getUint16(lo+26,true)+dv.getUint16(lo+28,true);files[name]={method,usize,raw:new Uint8Array(buf,start,csize)}}
  const bytes=name=>{const f=files[name];if(!f)return null;if(f.method===8)return inflate(f.raw,Math.min(f.usize,5e7));if(f.method===0)return f.raw;throw new Error('Неизвестный способ сжатия')};
  return{names:Object.keys(files),bytes,text(name){const b=bytes(name);return b?td.decode(b):null}}}
const parseXml=s=>new DOMParser().parseFromString(s,'application/xml');
const byTag=(d,t)=>[...d.getElementsByTagNameNS('*',t)];

/* ===== таблицы из файлов ===== */
function parseDelimited(text){text=text.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');const first=text.split('\n')[0];const d=first.includes('\t')?'\t':(first.split(';').length>=first.split(',').length?';':',');const rows=[];let row=[],cell='',q=false;
  for(let i=0;i<text.length;i++){const ch=text[i];if(q){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=ch}else if(ch==='"'&&cell==='')q=true;else if(ch===d){row.push(cell);cell=''}else if(ch==='\n'){row.push(cell);rows.push(row);row=[];cell=''}else cell+=ch}
  row.push(cell);rows.push(row);return rows}
const colIdx=ref=>{const m=/^([A-Z]+)/.exec(ref);let n=0;for(const c of m[1])n=n*26+c.charCodeAt(0)-64;return n-1};
/* файл в UTF-8, UTF-16 или, если это русский CSV из Excel, в Windows-1251 */
async function fileText(f){const b=new Uint8Array(await f.arrayBuffer());if(b[0]===0xFF&&b[1]===0xFE)return new TextDecoder('utf-16le').decode(b);try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch(e){return new TextDecoder('windows-1251').decode(b)}}
async function readXlsx(buf){const z=await unzip(buf);
  const ss=[],sst=z.text('xl/sharedStrings.xml');if(sst)byTag(parseXml(sst),'si').forEach(si=>ss.push(byTag(si,'t').filter(t=>t.parentNode.localName!=='rPh').map(t=>t.textContent).join('')));
  const wb=parseXml(z.text('xl/workbook.xml')||'<x/>'),rx=z.text('xl/_rels/workbook.xml.rels'),rels=rx?byTag(parseXml(rx),'Relationship'):[];
  const path=s=>{const rid=s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id'),r=rels.find(r=>r.getAttribute('Id')===rid);if(!r)return null;const t=r.getAttribute('Target').replace(/^\//,'');return t.startsWith('xl/')?t:'xl/'+t};
  let sheets=byTag(wb,'sheet').map(s=>({name:s.getAttribute('name'),path:path(s)})).filter(s=>s.path&&z.names.includes(s.path));if(!sheets.length)sheets=[{name:'Лист1',path:'xl/worksheets/sheet1.xml'}];
  let sh=sheets[0];if(sheets.length>1){const v=await dialog({title:'Какой лист взять?',buttons:[['Отмена',null],...sheets.slice(0,12).map((s,i)=>[s.name,String(i)])]});if(v==null)return null;sh=sheets[+v]}
  // какие форматы ячеек — даты
  const st=z.text('xl/styles.xml'),dateXf=[];if(st){const d=parseXml(st),custom={};byTag(d,'numFmt').forEach(n=>custom[n.getAttribute('numFmtId')]=/[dmyдмг]/i.test((n.getAttribute('formatCode')||'').replace(/"[^"]*"|\[[^\]]*\]/g,''))&&!/[#0]/.test(n.getAttribute('formatCode')));const cx=byTag(d,'cellXfs')[0];if(cx)byTag(cx,'xf').forEach((x,i)=>{const id=+x.getAttribute('numFmtId');dateXf[i]=id>=14&&id<=17||id===22||!!custom[id]})}
  const xml=z.text(sh.path);if(!xml)throw new Error('В файле не найден лист');const rows=[];
  byTag(parseXml(xml),'row').forEach(r=>{const ri=(+r.getAttribute('r')||rows.length+1)-1;if(ri>2000)return;const row=[];
    byTag(r,'c').forEach(c=>{const ref=c.getAttribute('r'),ci=ref?colIdx(ref):row.length,t=c.getAttribute('t'),v=byTag(c,'v')[0];let val='';
      if(t==='s')val=v?ss[+v.textContent]||'':'';else if(t==='inlineStr')val=byTag(c,'t').map(x=>x.textContent).join('');else if(t==='b')val=v&&v.textContent==='1'?'да':'нет';
      else if(v){val=v.textContent;if(!t||t==='n'){const num=+val;if(isFinite(num))val=dateXf[+c.getAttribute('s')]?new Date(Math.round((num-25569)*864e5)).toLocaleDateString('ru-RU',{timeZone:'UTC'}):String(+num.toPrecision(12)).replace('.',',')}}
      row[ci]=val});rows[ri]=row});
  return Array.from(rows,r=>Array.from(r||[],c=>c??''))}

/* ===== статья из DOCX ===== */
const FRONT={abs:/^(аннотация|резюме|реферат)(?=[\s.:–—]|$)[\s.:–—]*/i,absEn:/^(abstract|summary)(?=[\s.:–—]|$)[\s.:–—]*/i,kw:/^ключевые\s+слова[\s.:–—]*/i,kwEn:/^key\s*words[\s.:–—]*/i,refs:/^(список\s+(использованн\S+\s+)?(литературы|источников)|литература|библиографический\s+список|библиография|список\s+использованных\s+источников)[\s.:]*$/i,refsEn:/^references[\s.:]*$/i};
const KNOWN=/^(введение|цель(\s+(работы|исследования))?|актуальность|материалы?\s+и\s+методы?(\s+исследования)?|методы|методика.{0,30}|методология.{0,40}|результаты?(\s+и\s+(их\s+)?обсуждение)?(\s+исследования)?|обсуждение(\s+результатов)?|заключение|выводы?|основная\s+часть|клинический\s+случай|описание\s+клинического\s+случая)[\s.:]*$/i;
const FIELD=[['funding',/^(источник\s+финансирования|финансирование)[\s.:–—]+/i],['thanks',/^благодарност[ьи][\s.:–—]+/i],['conflict',/^конфликт\s+интересов[\s.:–—]+/i],['contrib',/^вклад\s+авторов[\s.:–—]+/i],['ethics',/^(этическ\S+\s+(экспертиза|заявление)|соответствие\s+принципам\s+этики)[\s.:–—]+/i],['dataAv',/^доступность\s+данных[\s.:–—]+/i]];
FIELD.push(['thanksEn',/^acknowledge?ments?[\s.:–—]+/i],['fundingEn',/^(funding|financial\s+support)[\s.:–—]+/i],['contribEn',/^contributions?\s+of\s+the\s+authors?[\s.:–—]*/i],['conflictEn',/^conflicts?\s+of\s+interests?[\s.:–—]+/i],['conflict',/^(?=авторы?\s+заявля\S+\s+об\s+отсутствии)/i],['conflictEn',/^(?=the\s+authors?\s+declares?\s+no\s+conflict)/i]);
FIELD.find(f=>f[0]==='contrib')[1]=/^вклад\s+авторов[\s.:–—]*/i;
const ABOUT=/^(сведения|информация)\s+об\s+автор(е|ах)[\s.:]*$/i,ABOUT_EN=/^information\s+about\s+the\s+authors?[\s.:]*$/i,DATED=/^статья\s+поступила\s+в\s+редакцию\s+([\d.]+)(?:.*?одобрена\D+([\d.]+))?(?:.*?принята\D+([\d.]+))?/i;
/* «Юлия Борисовна Арженовская1, 2, Игорь …3» → [{name,sup}] ; null, если это не строка авторов */
function authorLine(t,en){const out=[];for(const raw of t.split(/[,;]/)){const s=raw.trim();if(/^[\d*]+$/.test(s)&&out.length){out[out.length-1].sup+=','+s;continue}
    const m=/^(\D*?[^\d*\s])\s*([\d*]*)$/.exec(s);if(!m)return null;const w=m[1].split(/\s+/),q=person(m[1]);
    if(w.length<2||w.length>5||!w.every(x=>/^[A-ZА-ЯЁ]/.test(x)||/^(де|ван|фон|дер|оглы|кызы|de|van|von|der)$/i.test(x)))return null;
    if(!en&&!q.g.some(x=>isIni(x)||PATR.test(x)))return null;out.push({name:m[1],sup:m[2]})}
  return out.length?out:null}
async function readDocx(buf,fileName,onImage=loadImage){const z=await unzip(buf);const xml=z.text('word/document.xml');if(!xml)throw new Error('Это не документ Word (.docx)');
  const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const kid=(n,t)=>{for(const c of n?n.children:[])if(c.localName===t)return c;return null},val=n=>n?n.getAttributeNS(W,'val')||n.getAttribute('w:val')||'':'',on=n=>!!n&&!/^(0|false|none)$/.test(val(n));
  const rels={},rx=z.text('word/_rels/document.xml.rels');if(rx)byTag(parseXml(rx),'Relationship').forEach(r=>rels[r.getAttribute('Id')]=r.getAttribute('Target'));
  // стили: уровень заголовка с учётом наследования
  const styles={},sx=z.text('word/styles.xml');if(sx)byTag(parseXml(sx),'style').forEach(s=>{const pp=kid(s,'pPr'),rp=kid(s,'rPr');styles[s.getAttributeNS(W,'styleId')]={name:val(kid(s,'name')).toLowerCase(),base:val(kid(s,'basedOn')),ol:pp&&kid(pp,'outlineLvl')?+val(kid(pp,'outlineLvl')):null,b:on(kid(rp,'b')),jc:pp?val(kid(pp,'jc')):'',num:pp&&kid(pp,'numPr')}});
  const inh=(id,f)=>{for(let i=0;id&&styles[id]&&i<12;i++,id=styles[id].base){const v=f(styles[id]);if(v)return v}return null};
  const numF={},nx=z.text('word/numbering.xml');if(nx){const d=parseXml(nx),abs={};byTag(d,'abstractNum').forEach(a=>abs[a.getAttributeNS(W,'abstractNumId')]=byTag(a,'lvl').map(l=>val(kid(l,'numFmt'))));byTag(d,'num').forEach(n=>numF[n.getAttributeNS(W,'numId')]=abs[val(kid(n,'abstractNumId'))]||[])}
  const notesOf=(file,tag)=>{const o={},x=z.text('word/'+file);if(x)byTag(parseXml(x),tag).forEach(n=>{const t=byTag(n,'t').map(t=>t.textContent).join('').trim();if(t)o[n.getAttributeNS(W,'id')]=t});return o};
  const foot={...notesOf('footnotes.xml','footnote')};
  const imgs=[];
  const para=pn=>{const pp=kid(pn,'pPr'),sid=pp?val(kid(pp,'pStyle')):'',o={text:'',html:'',imgs:[],b:true,any:false};
    const run=(r,link)=>{const rp=kid(r,'rPr');if(rp&&on(kid(rp,'vanish')))return;const bold=rp&&kid(rp,'b')?on(kid(rp,'b')):!!inh(sid,s=>s.b);let t='';
      const flush=()=>{if(!t)return;let h=esc(t);const va=rp?val(kid(rp,'vertAlign')):'';if(bold)h=`<b>${h}</b>`;if(rp&&on(kid(rp,'i')))h=`<i>${h}</i>`;if(rp&&on(kid(rp,'u'))&&!link)h=`<u>${h}</u>`;if(va==='superscript')h=`<sup>${h}</sup>`;else if(va==='subscript')h=`<sub>${h}</sub>`;if(link)h=`<a href="${esc(link)}">${h}</a>`;o.html+=h;o.text+=t;if(t.trim()){o.any=true;if(!bold)o.b=false}t=''};
      const scan=n=>{for(const c of n.children){const k=c.localName;if(k==='t')t+=c.textContent;else if(k==='tab')t+=' ';else if(k==='noBreakHyphen')t+='-';else if(k==='br'||k==='cr'){if(c.getAttributeNS(W,'type')!=='page'){flush();o.html+='<br>';o.text+='\n'}}else if(k==='footnoteReference'){const f=foot[c.getAttributeNS(W,'id')];if(f)t+=` (${f})`}
        else if(k==='drawing'||k==='pict'||k==='object'){flush();const b=byTag(c,'blip')[0]||byTag(c,'imagedata')[0];const id=b&&(b.getAttributeNS(R,'embed')||b.getAttributeNS(R,'id'));if(id&&rels[id]){o.imgs.push(rels[id]);o.html+=`<img-${o.imgs.length-1}>`}}
        else if(k==='AlternateContent'){const ch=kid(c,'Choice')||kid(c,'Fallback');if(ch)scan(ch)}}};
      scan(r);flush()};
    const walk=(n,link)=>{for(const c of n.children){const k=c.localName;if(k==='r')run(c,link);else if(k==='hyperlink'){const t=rels[c.getAttributeNS(R,'id')];walk(c,t&&/^https?:/i.test(t)?t:link)}else if(k==='del'||k==='moveFrom'||k==='pPr')continue;else if(k==='oMath'||k==='oMathPara'){const t=byTag(c,'t').map(x=>x.textContent).join('');o.html+=esc(t);o.text+=t;o.any=o.any||!!t;o.math=true}else if(/^(ins|moveTo|smartTag|sdt|sdtContent|fldSimple|bdo|dir)$/.test(k))walk(c,link)}};
    walk(pn);
    const name=(styles[sid]||{}).name||'',ol=pp&&kid(pp,'outlineLvl')?+val(kid(pp,'outlineLvl')):inh(sid,s=>s.ol!=null&&s.ol<9?s.ol+1:0)-1;
    o.lvl=ol>=0&&ol<9?ol+1:0;o.title=name==='title'||name==='название';o.jc=pp&&kid(pp,'jc')?val(kid(pp,'jc')):inh(sid,s=>s.jc)||'';o.b=o.b&&o.any;
    const np=pp&&kid(pp,'numPr');const nid=np?val(kid(np,'numId')):'';if(nid&&nid!=='0'){o.li=numF[nid]&&numF[nid][+val(kid(np,'ilvl'))||0]==='bullet'?'ul':'ol'}
    o.text=o.text.replace(/[ \t\u00a0]+/g,' ').trim();return o};
  const items=[],body=byTag(parseXml(xml),'body')[0];
  const collect=n=>{for(const c of n.children){const k=c.localName;if(k==='p')items.push(para(c));else if(k==='tbl')items.push({tbl:[...c.children].filter(r=>r.localName==='tr').map(tr=>{const row=[];for(const tc of tr.children){if(tc.localName!=='tc')continue;const pr=kid(tc,'tcPr'),vm=pr&&kid(pr,'vMerge');row.push(vm&&val(vm)!=='restart'?'':byTag(tc,'p').map(q=>para(q).text).filter(Boolean).join('\n'));for(let i=(+val(kid(pr,'gridSpan'))||1)-1;i>0;i--)row.push('')}return row})});else if(k==='sdt')collect(kid(c,'sdtContent')||c)}};
  collect(body);
  // раскладка по полям
  const p=newProject('Научная статья');p.sections=[];p.type='Научная статья';const rest=[];
  let sups=[],enAff=0,openFld='',state='front',sec=null,secLvl=0,refsEn=[],lastTbl='',pendingCap=null;
  const target=()=>{if(!sec){sec={id:uid(),title:'Введение',html:'',auto:1};p.sections.push(sec)}return sec};
  const newSec=t=>{t=t.replace(/^\d+(\.\d+)*\.?\s+/,'').replace(/[\s.:]+$/,'');if(t===t.toUpperCase()&&/[А-ЯЁA-Z]{3}/.test(t))t=t[0]+t.slice(1).toLowerCase();const id=/результат/i.test(t)&&!p.sections.some(s=>s.id==='results')?'results':uid();sec={id,title:t,html:''};p.sections.push(sec);state='body'};
  const emitHtml=(o,h)=>{const T=target();if(o.li){const tail=`</${o.li}>`;if(T.html.endsWith(tail))T.html=T.html.slice(0,-tail.length)+`<li>${h}</li>${tail}`;else T.html+=`<${o.li}><li>${h}</li></${o.li}>`}else T.html+=`<p${/^(center|right)$/.test(o.jc)?` style="text-align:${o.jc}"`:''}>${h}</p>`};
  const blankA=(name,x)=>({id:uid(),name,aff:'',details:'',detailsEn:'',nameEn:'',email:'',orcid:'',spin:'',corr:false,...x});
  // строка под авторами: организация, почта, ORCID; цифры в начале — номера авторов или номера организаций
  const underline=(t,en,html='')=>{const sl=/^(?:<[bi]>)*<sup>([\d,\s]+)<\/sup>/.exec(html);let m=/^\*?\s*(?:автор,?\s+(?:ответственный\s+)?за\s+переписку|автор\s+для\s+переписки|corresponding\s+author)\s*:\s*(.+)$/i.exec(t);
    if(m){const e=/[^\s,;]+@[^\s,;]+/.exec(m[1]);if(!en&&e){const s=person(m[1].slice(0,e.index).replace(/[\s,]+$/,'')).f,a=p.authors.find(a=>s&&person(a.name).f===s)||p.authors.find((a,i)=>/\*/.test(sups[i]))||p.authors[0];a.corr=true;a.email=e[0]}return true}
    const n=p.authors.length;m=/^(\d{1,2}(?:\s*,\s*\d{1,2})*)\s*(?=\S)/.exec(t);const lead=m&&(n>1||!/@/.test(t.split(/[\s,]/)[0]))?m[1].split(',').map(Number):[];let r=lead.length?t.slice(m[0].length):t;if(sl){lead.splice(0,99,...sl[1].split(',').map(Number).filter(Boolean));r=t.slice(sl[1].trim().length).trim()}
    const mail=/[^\s,;]+@[^\s,;]+/.exec(r),orc=/https?:\/\/(?:www\.)?orcid\.org\/([\dX-]+)/i.exec(r);for(const x of [mail,orc])if(x)r=r.replace(x[0],'');r=r.replace(/(\s*,\s*)+$/,'').trim();
    if(!r&&!mail&&!orc)return false;if(r&&!/,|университет|институт|академи|центр|univers|instit|academ|cent(er|re)|clinic|hospital|больниц|клиник/i.test(r))return false;
    const own=sups.every((x,i)=>x.replace(/\*/g,'')===String(i+1))&&n>1,who=n===1?p.authors[0]:own?p.authors[(lead[0]||0)-1]:null;
    if(who&&!en){if(mail)who.email=mail[0];if(orc)who.orcid=orc[1]}
    if(r){if(en){if(p.affs[enAff])p.affs[enAff++].textEn=r}else{p.affs.push({id:uid(),text:r,textEn:''});const k=String(p.affs.length),put=a=>{if(a)a.aff=a.aff?a.aff+', '+k:k};
      if(n===1)put(p.authors[0]);else if(own)lead.forEach(x=>put(p.authors[x-1]));else p.authors.forEach((a,i)=>{if(!lead.length||sups[i].split(/\D+/).includes(String(lead[0])))put(a)})}}
    return true};
  const strip=(html,re)=>{const b=parseHtml(html);let m=re.exec(b.textContent),n=m?m[0].length:0;for(const t of textNodes(b)){if(!n)break;const k=Math.min(n,t.nodeValue.length);t.nodeValue=t.nodeValue.slice(k);n-=k}return b.innerHTML};
  const add=(k,h)=>{const inner=parseHtml(h);$$('b',inner).forEach(b=>{if(b.textContent.trim()===inner.textContent.trim())b.replaceWith(...b.childNodes)});if(inner.textContent.trim())p[k]+=`<p>${inner.innerHTML}</p>`};
  for(let i=0;i<items.length;i++){const o=items[i];
    if(o.tbl){const rows=o.tbl.filter(r=>r.some(c=>c));if(!rows.length)continue;const t={id:uid(),title:lastTbl.replace(/^таблица\s*№?\s*\d*\s*[.–—:-]*\s*/i,''),titleEn:'',note:'',header:rows.length>1,rows};lastTbl='';p.tables.push(t);
      if(state==='body'||state==='front'&&sec)target().html+=`<p><span class="xref" contenteditable="false" data-ref="tbl:${t.id}" data-here="1">…</span></p>`;continue}
    for(const [j,rel] of o.imgs.entries()){const path='word/'+rel.replace(/^\/?(word\/)?/,''),ext=(path.split('.').pop()||'').toLowerCase();let ok=false;
      try{const bytes=z.bytes(path);if(bytes&&/^(png|jpe?g|gif|bmp|webp|svg)$/.test(ext)){const im=await onImage(new File([bytes],path.split('/').pop(),{type:MIME[ext]}));const f={id:uid(),data:im.data,w:im.w,h:im.h,caption:'',captionEn:'',note:'',width:100};p.figs.push(f);pendingCap=f;ok=true;o.html=o.html.replace(`<img-${j}>`,`<span class="xref" contenteditable="false" data-ref="fig:${f.id}" data-here="1">…</span>`)}}catch(e){}
      if(!ok){o.html=o.html.replace(`<img-${j}>`,'');imgs.push(ext||'?')}}
    const t=o.text,hasImg=/data-here/.test(o.html);
    if(!t){if(hasImg)emitHtml(o,o.html);continue}
    if(pendingCap&&!hasImg&&/^(рис(\.|унок)|fig(\.|ure))\s*\d*/i.test(t)){const c=t.replace(/^(рис(\.|унок)|fig(\.|ure))\s*\d*\s*[.–—:-]*\s*/i,'');if(/^fig/i.test(t))pendingCap.captionEn=c;else{pendingCap.caption=c;if(/^рис/i.test((items[i+1]||{}).text||''))pendingCap=null}continue}
    if(/^таблица\s*№?\s*\d*/i.test(t)&&t.length<300&&(items.slice(i+1,i+4).find(x=>x.tbl||x.text)||{}).tbl||/^таблица\s*№?\s*\d+\.?$/i.test(t)){lastTbl=t;continue}
    if(lastTbl&&(items.slice(i+1,i+2)[0]||{}).tbl){lastTbl+=' '+t;continue}
    if(!o.li&&/^[–—•▪-]\s/.test(t)&&t.length>4){o.li='ul';o.html=strip(o.html,/^\s*[–—•▪-]\s+/)}
    let m;
    if(state==='front'&&!p.absRu&&TYPES.includes(t)){p.type=t;continue}
    if(state==='front'&&(m=/^(?:УДК|UDC)[\s:]*(.+)$/i.exec(t))){p.udk=m[1];continue}
    if(state==='front'&&(m=/^(?:doi[\s:]*|https?:\/\/(?:dx\.)?doi\.org\/)(10\.\S+)$/i.exec(t))){p.doi=stripDoi(m[1]);continue}
    if(Object.values(TYPE_EN).includes(t))continue;
    if(m=DATED.exec(t)){const d=x=>(x||'').replace(/\.$/,'');p.dRecv=d(m[1]);p.dAppr=d(m[2]);p.dAcc=d(m[3]);continue}
    if(/^the article was submitted\b/i.test(t))continue;
    if(/^(для цитирования|for citation)\s*:/i.test(t)){rest.push(t);continue}
    if(FRONT.refs.test(t)){state='refs';continue}
    if(FRONT.refsEn.test(t)){state=p.refs.length?'refsEn':'refs';continue}
    if(state!=='refs'&&state!=='refsEn'&&!sec||state==='abs'||state==='absEn'){
      if(FRONT.abs.test(t)){state='abs';add('absRu',strip(o.html,FRONT.abs));continue}
      if(FRONT.absEn.test(t)){state='absEn';add('absEn',strip(o.html,FRONT.absEn));continue}
      if(FRONT.kw.test(t)){p.kwRu=t.replace(FRONT.kw,'').replace(/\.$/,'');if(!p.kwRu)p._kw='kwRu';state='kw';continue}
      if(FRONT.kwEn.test(t)){p.kwEn=t.replace(FRONT.kwEn,'').replace(/\.$/,'');if(!p.kwEn)p._kw='kwEn';state='kw';continue}
      if(p._kw){p[p._kw]=t.replace(/\.$/,'');delete p._kw;continue}}
    const fld=state!=='abs'&&FIELD.find(([,re])=>re.test(t));if(fld&&(sec||state!=='front'&&state!=='abs'&&state!=='absEn')){const v=t.replace(fld[1],'').trim(),up=x=>x&&x[0].toUpperCase()+x.slice(1);p[fld[0]]=/^contrib/.test(fld[0])?up(v):v;openFld=v?'':fld[0];if(state==='refs'||state==='refsEn')state='tail';continue}
    const short=t.length<140&&!t.includes('\n'),named=KNOWN.test(t.replace(/^\d+\.?\s+/,'')),isHead=short&&(named||(state!=='front'||sec)&&(o.lvl||o.b&&!/[.;,]$/.test(t)&&!/^(рис|табл)/i.test(t)));
    if((state==='refs'||state==='refsEn')&&/^научн\S+\s+руководител\S*\s*[:–—]/i.test(t))state='tail';
    if(state==='refs'||state==='refsEn'){
      if(ABOUT.test(t)||ABOUT_EN.test(t)||isHead&&!/\d{4}/.test(t)){state=ABOUT_EN.test(t)?'tailEn':'tail';if(!ABOUT.test(t)&&!ABOUT_EN.test(t))rest.push(t);continue}
      const r=t.replace(/^\s*(\[\d{1,3}\]\.?|\d{1,3}[.)](?!\d))\s*/,'');if(state==='refs')p.refs.push(txtRef(r));else refsEn.push(r);continue}
    if(ABOUT.test(t)&&sec||ABOUT_EN.test(t)){state=ABOUT.test(t)?'tail':'tailEn';openFld='';continue}
    if(state==='tail'||state==='tailEn'){const en=state==='tailEn',s=/^научн\S+\s+руководител\S*[\s:–—]+(.+)$/i.exec(t);if(s){p.supervisors+=(p.supervisors?'\n':'')+s[1];continue}
      if(openFld){p[openFld]+=(p[openFld]?'\n':'')+t;continue}
      const nm=t.split(/\s[–—-]\s|:\s|,\s/)[0].trim(),key=x=>nameAs(x,'short',en),as={name:nm,nameEn:en?nm:''},au=p.authors.find(a=>a.name&&t.startsWith(a.name)),hit=au?[au,au.name]:nm.length<90?(a=>a&&[a,nm])(p.authors.find(a=>key(a)===key(as))):null;
      if(hit){const a=hit[0],q=t.slice(hit[1].length).replace(/^[\s,:–—-]+/,'').replace(/[;.]$/,'').split(/[;,]\s+/),keep=[];
        for(const x of q){let m;if(m=/^(?:e-?mail:\s*)?([^\s@]+@[^\s@]+)$/i.exec(x))a.email=a.email||m[1];else if(m=/^(?:ORCID:?\s*)?(?:https?:\/\/orcid\.org\/)?(\d{4}-\d{4}-\d{4}-[\dX]{4})$/i.exec(x))a.orcid=a.orcid||m[1];else if(m=/^(?:eLibrary\s+)?SPIN(?:-код)?:?\s*([\d-]+)$/i.exec(x))a.spin=m[1];else keep.push(x)}
        a[en?'detailsEn':'details']=keep.join(', ');if(!en&&!bareName(as)&&bareName(a))a.name=nm;if(en&&!isIni(nm.split(' ')[0])&&(!a.nameEn||isIni(a.nameEn.split(' ')[0])))a.nameEn=nm}
      else rest.push(t);continue}
    // английские имена и организации между английским названием и Abstract
    if(!cyr(t)&&p.titleEn&&!p.absEn&&!sec&&p.authors.length&&(state==='kw'||state==='front')){const E=authorLine(t,1);
      if(E&&E.length===p.authors.length){E.forEach((x,i)=>p.authors[i].nameEn=x.name);enAff=0;continue}if(underline(t,1,o.html))continue}
    if(!cyr(t)&&!p.titleEn&&!p.absEn&&!sec&&(state==='kw'||state==='front'&&p.absRu)&&(o.b||o.jc==='center')&&!KNOWN.test(t)&&!/@/.test(t)&&t.length>4&&t.length<400){p.titleEn=t;continue}
    if(state==='front'&&!sec&&!named){
      if(!p.titleRu&&cyr(t)&&(o.title||o.lvl||o.b||o.jc==='center')&&!/^[А-ЯЁ][а-яё-]+\s+[А-ЯЁ]\.\s?[А-ЯЁ]\./.test(t)&&!/^[А-ЯЁ]\.\s?[А-ЯЁ]\.\s?[А-ЯЁ][а-яё]/.test(t)&&t.length>12&&t.length<400){p.titleRu=t;continue}
      const W=!p.authors.length&&t.length<600&&cyr(t)&&authorLine(t);if(W){W.forEach(x=>{p.authors.push(blankA(x.name,{}));sups.push(x.sup)});continue}
      if(p.authors.length&&!p.absRu&&t.length<500&&(cyr(t)||/@|orcid\.org/.test(t))&&underline(t,0,o.html))continue;
      if(!p.titleEn&&!cyr(t)&&(o.b||o.jc==='center')&&t.length>15&&t.length<400&&!/@/.test(t)){p.titleEn=t;continue}
      const ahead=!p.absRu&&items.slice(i+1).some(x=>x.text&&(KNOWN.test(x.text)||FRONT.abs.test(x.text)));
      if(!ahead&&(t.length>=300||!p.titleRu&&t.length>=140))state='body';else{rest.push(t);continue}}
    if((state==='abs'||state==='absEn')&&!named&&!o.lvl){add(state==='abs'?'absRu':'absEn',o.html);continue}
    if(state==='kw'&&!isHead&&!cyr(t)&&t.length<400&&!p.titleEn){p.titleEn=t;continue}
    if(isHead){if(o.lvl&&sec&&!named&&secLvl&&o.lvl>secLvl)target().html+=`<h4>${esc(t)}</h4>`;else if(!o.lvl&&!named&&sec&&sec.html)target().html+=`<h4>${esc(t)}</h4>`;else if(!o.lvl&&!named&&!sec&&state==='kw'&&!p.titleRu)p.titleRu=t;else{newSec(t);if(o.lvl)secLvl=secLvl?Math.min(secLvl,o.lvl):o.lvl}continue}
    // «Цель. Текст…» — название раздела в начале абзаца полужирным
    const lead=/^<b>([^<]{3,60}?)[\s.:]*<\/b>[\s.:]*(?=\S)/.exec(o.html);
    if(lead&&KNOWN.test(lead[1].trim())){newSec(lead[1]);o.html=o.html.slice(lead[0].length)}
    if(state==='front'||state==='kw')state='body';
    emitHtml(o,o.html)}
  delete p._kw;
  p.refs.forEach((r,i)=>{if(refsEn.length===p.refs.length)r.textEn=refsEn[i]});if(refsEn.length&&refsEn.length!==p.refs.length)rest.push('References:',...refsEn);
  if(!p.titleRu)p.titleRu=(rest.find(x=>cyr(x)&&x.length>12)||fileName.replace(/\.docx$/i,''));
  p.sections.forEach(s=>{if(s.auto&&p.sections.some(x=>x!==s&&/^введение$/i.test(x.title)))s.title='Вступительный текст';delete s.auto});
  if(!p.sections.length)p.sections=mkSections(p.type);
  let links=0;p.sections.forEach(s=>{s.html=sanitize(s.html,true);const r=linkifyHtml(s.html,p);s.html=r.html;links+=r.n});
  p.absRu=sanitize(p.absRu,true);p.absEn=sanitize(p.absEn,true);
  if(rest.length)p.notes='Не удалось разложить по полям при импорте из Word:\n'+rest.join('\n');
  return{p,info:{sections:p.sections.length,figs:p.figs.length,tables:p.tables.length,refs:p.refs.length,links,rest:rest.length,lostImg:imgs}}}
