/* ===== перекрёстные ссылки ===== */
const CITE_RE=/\[(\d{1,3}(?:\s*[,;–—-]\s*\d{1,3})*)\]/g;
const eqIds=p=>p.sections.flatMap(s=>[...s.html.matchAll(/data-eq="([^"]+)"/g)].map(m=>m[1]));
const xrefNum=(ref,p)=>{const i=ref.indexOf(':'),k=ref.slice(0,i),id=ref.slice(i+1);if(k==='eq')return eqIds(p).indexOf(id)+1;return(k==='fig'?p.figs:k==='tbl'?p.tables:p.refs).findIndex(x=>x.id===id)+1};
function xrefText(ref,p=P(),page){const n=xrefNum(String(ref),p)||'?',k=String(ref).split(':')[0];
  return k==='fig'?'рис.\u00a0'+n:k==='tbl'?'табл.\u00a0'+n:k==='eq'?'('+n+')':'['+n+(page?', '+page:'')+']'}
function paintXref(s,p=P()){const t=(s.dataset.here!==undefined?'▣ ':'')+xrefText(s.dataset.ref,p,s.dataset.p);if(s.textContent!==t)s.textContent=t;s.classList.toggle('bad',t.includes('?'));
  if(s.dataset.here!==undefined)s.title='Здесь будет стоять рисунок или таблица';else if(s.dataset.ref.startsWith('ref:')){const r=p.refs.find(x=>'ref:'+x.id===s.dataset.ref);s.title=(r?r.text.slice(0,300):'Источник удалён')+'\nЩелчок — указать страницу'}}
function mkXref(ref,{page,here}={},doc=document){const s=doc.createElement('span');s.className='xref';s.setAttribute('contenteditable','false');s.dataset.ref=ref;if(page)s.dataset.p=page;if(here)s.dataset.here='1';return s}
function expandCite(str){const out=[];for(const part of str.split(/[,;]/)){const m=part.split(/[–—-]/).map(x=>+x.trim());if(m.length===2&&m[1]>m[0]&&m[1]-m[0]<100)for(let i=m[0];i<=m[1];i++)out.push(i);else out.push(...m)}return out}
/* [1, 2, 3, 5] → [1–3, 5] */
const citeSep=p=>p.fmt.layout!=='classic'&&/^gost/.test(p.fmt.refStyle)?'; ':', ';             // ГОСТ Р 7.0.5, п. 7.5.4: группы сведений через точку с запятой
function compactNums(ns,sep=', '){ns=[...new Set(ns)].sort((a,b)=>a-b);const out=[];for(let i=0;i<ns.length;){let j=i;while(ns[j+1]===ns[j]+1)j++;if(j-i>=2)out.push(ns[i]+'–'+ns[j]);else for(let k=i;k<=j;k++)out.push(ns[k]);i=j+1}return out.join(sep)}
const textNodes=root=>{const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement&&n.parentElement.closest('.xref,.fx')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT}),a=[];while(w.nextNode())a.push(w.currentNode);return a};
function plainCites(p){let n=0;for(const s of p.sections){if(!s.html.includes('['))continue;const b=parseHtml(s.html);for(const t of textNodes(b))for(const m of t.nodeValue.matchAll(CITE_RE))if(expandCite(m[1]).every(x=>x>=1&&x<=p.refs.length))n++}return n}
/* превращает набранные руками [1, 3–5], «рис. 2», «табл. 1» в живые ссылки */
function linkifyHtml(html,p){const body=parseHtml(html);let n=0;
  const RE=/\[(\d{1,3}(?:\s*[,;–—-]\s*\d{1,3})*)\]|(рис|табл)\.[ \u00a0]*(\d{1,3})(?![\d.,]*\d)/g;
  for(const t of textNodes(body)){const v=t.nodeValue;let last=0;const fr=document.createDocumentFragment();
    for(const m of v.matchAll(RE)){let ids;if(m[2]&&m.index&&/[а-яё]/i.test(v[m.index-1]))continue;
      if(m[1]){const nums=expandCite(m[1]);if(!nums.every(x=>x>=1&&x<=p.refs.length))continue;ids=nums.map(x=>'ref:'+p.refs[x-1].id)}
      else{const o=(m[2]==='рис'?p.figs:p.tables)[+m[3]-1];if(!o)continue;ids=[(m[2]==='рис'?'fig:':'tbl:')+o.id]}
      fr.append(v.slice(last,m.index));ids.forEach((id,i)=>{if(i)fr.append(' ');const s=mkXref(id);s.textContent=xrefText(id,p);fr.append(s)});last=m.index+m[0].length;n++}
    if(last){fr.append(v.slice(last));t.replaceWith(fr)}}
  return{html:n?body.innerHTML:html,n}}

/* ===== формулы: подмножество TeX → MathML (экран, PDF) и OMML (Word) ===== */
const TEX={alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ϵ',varepsilon:'ε',zeta:'ζ',eta:'η',theta:'θ',iota:'ι',kappa:'κ',lambda:'λ',mu:'μ',nu:'ν',xi:'ξ',pi:'π',rho:'ρ',sigma:'σ',tau:'τ',upsilon:'υ',phi:'φ',varphi:'φ',chi:'χ',psi:'ψ',omega:'ω',Gamma:'Γ',Delta:'Δ',Theta:'Θ',Lambda:'Λ',Xi:'Ξ',Pi:'Π',Sigma:'Σ',Phi:'Φ',Psi:'Ψ',Omega:'Ω',infty:'∞',partial:'∂',nabla:'∇',ell:'ℓ',hbar:'ℏ',emptyset:'∅'};
const TEXO={cdot:'·',times:'×',div:'÷',pm:'±',mp:'∓',le:'≤',leq:'≤',ge:'≥',geq:'≥',ne:'≠',neq:'≠',approx:'≈',equiv:'≡',sim:'∼',propto:'∝',to:'→',rightarrow:'→',leftarrow:'←',Rightarrow:'⇒',Leftrightarrow:'⇔',in:'∈',notin:'∉',subset:'⊂',cup:'∪',cap:'∩',forall:'∀',exists:'∃',ll:'≪',gg:'≫',perp:'⊥',parallel:'∥',angle:'∠',circ:'°',degree:'°',ldots:'…',dots:'…',cdots:'⋯',prime:'′',ast:'∗',mid:'|'};
const TEXN={sum:'∑',prod:'∏',int:'∫',iint:'∬',iiint:'∭',oint:'∮'};
const TEXF=['sin','cos','tan','tg','ctg','cot','arcsin','arccos','arctan','arctg','sh','ch','th','sinh','cosh','tanh','ln','lg','log','exp','lim','max','min','det','rank','sup','inf','arg'];
const TEXA={bar:'\u0305',hat:'\u0302',vec:'\u20d7',dot:'\u0307',ddot:'\u0308',tilde:'\u0303',overline:'\u0305'};
function parseTex(src){let i=0;const s=String(src||''),err=[];
  const ws=()=>{while(i<s.length&&/\s/.test(s[i]))i++};
  const cmd=()=>{const m=/^\\([a-zA-Z]+|.)/.exec(s.slice(i));return m?m[1]:null};
  const raw=()=>{ws();if(s[i]!=='{')return s[i++]||'';let d=1,j=++i;while(j<s.length&&d){if(s[j]==='{')d++;else if(s[j]==='}')d--;j++}const r=s.slice(i,d?j:j-1);i=j;return r};
  const arg=()=>{ws();if(s[i]==='{'){i++;const r=row();if(s[i]==='}')i++;else err.push('не закрыта скобка {');return r}if(/\d/.test(s[i]||''))return{t:'n',v:s[i++]};return{t:'row',c:[atom()].filter(Boolean)}};
  const row=(stop)=>{const c=[];for(;;){ws();if(i>=s.length||s[i]==='}'||s[i]==='&')break;const k=s[i]==='\\'?cmd():null;if(k==='right'||k==='end'||k==='\\')break;if(stop&&s[i]===stop)break;const a=full();if(a)c.push(a);else if(i>=s.length)break}return{t:'row',c}};
  const full=()=>{const a=atom();if(!a)return null;let sub=null,sup=null;for(;;){ws();if(s[i]==='_'){i++;sub=arg()}else if(s[i]==='^'){i++;sup=arg()}else if(s[i]==="'"){i++;sup={t:'row',c:[...(sup?sup.c:[]),{t:'o',v:'′'}]}}else break}
    if(a.t==='nary'||a.t==='fn'){a.sub=sub;a.sup=sup;ws();if(i<s.length&&!'}&=+'.includes(s[i])&&!/^\\(right|end|\\)/.test(s.slice(i)))a.e=full();return a}
    return sub||sup?{t:'scr',b:a,sub,sup}:a};
  const delim=()=>{ws();if(s[i]==='\\'){const k=cmd();i+=k.length+1;return({'{':'{','}':'}','|':'‖',langle:'⟨',rangle:'⟩'})[k]||''}const c=s[i++]||'';return c==='.'?'':c};
  const atom=()=>{ws();const ch=s[i];if(ch===undefined)return null;
    if(ch==='{'){i++;const r=row();if(s[i]==='}')i++;else err.push('не закрыта скобка {');return r}
    if(ch==='\\'){const k=cmd();if(!k){i++;return null}i+=k.length+1;
      if(TEX[k])return{t:'i',v:TEX[k]};if(TEXO[k])return{t:'o',v:TEXO[k]};if(TEXN[k])return{t:'nary',v:TEXN[k]};if(TEXF.includes(k))return{t:'fn',v:k};if(TEXA[k])return{t:'acc',v:TEXA[k],b:arg()};
      if(k==='frac'||k==='dfrac'||k==='tfrac')return{t:'frac',a:arg(),b:arg()};
      if(k==='sqrt'){ws();let n=null;if(s[i]==='['){i++;n=row(']');if(s[i]===']')i++}return{t:'sqrt',n,b:arg()}}
      if(k==='text'||k==='mathrm'||k==='operatorname')return{t:'text',v:raw()};if(k==='mathbf')return{t:'text',v:raw(),bold:1};
      if(k==='left'){const l=delim(),b=row();let r='';if(cmd()==='right'){i+=6;r=delim()}else err.push('нет \\right');return{t:'delim',l,r,b}}
      if(k==='begin'){const env=raw(),rows=[[]];for(;;){rows[rows.length-1].push(row());ws();if(s[i]==='&'){i++;continue}if(cmd()==='\\'){i+=2;rows.push([]);continue}break}if(cmd()==='end'){i+=4;raw()}else err.push('нет \\end');
        const m={t:'mat',rows:rows.filter(r=>r.some(c=>c.c.length)),left:env==='cases'};const d=({pmatrix:'()',bmatrix:'[]',vmatrix:'||'})[env];return env==='cases'?{t:'delim',l:'{',r:'',b:m}:d?{t:'delim',l:d[0],r:d[1],b:m}:m}
      if(/^[{}%$#&_]$/.test(k))return{t:'o',v:k};if(/^[,;:! ]$/.test(k)||k==='quad'||k==='qquad')return{t:'sp',v:k==='quad'?'\u2003':k==='qquad'?'\u2003\u2003':'\u2009'};
      err.push('неизвестная команда \\'+k);return{t:'text',v:'\\'+k}}
    let m=/^\d+(?:[.,]\d+)*/.exec(s.slice(i));if(m){i+=m[0].length;return{t:'n',v:m[0]}}
    m=/^[а-яёА-ЯЁ]+/.exec(s.slice(i));if(m){i+=m[0].length;return{t:'text',v:m[0]}}
    if(ch==='_'||ch==='^')return{t:'row',c:[]};
    const c=String.fromCodePoint(s.codePointAt(i));i+=c.length;return/\p{L}/u.test(c)?{t:'i',v:c}:{t:'o',v:c==='-'?'−':c==='*'?'·':c}};
  const c=[];while(i<s.length){const r=row();c.push(...r.c);ws();if(i<s.length){err.push('лишний символ '+s[i]);i++}}
  return{ast:{t:'row',c},err}}
function toMathML(n){if(!n)return'<mrow></mrow>';const M=toMathML,x=esc;switch(n.t){
  case'row':return'<mrow>'+n.c.map(M).join('')+'</mrow>';case'i':return`<mi>${x(n.v)}</mi>`;case'n':return`<mn>${x(n.v)}</mn>`;case'o':return`<mo>${x(n.v)}</mo>`;case'sp':return`<mtext>${n.v}</mtext>`;
  case'text':return`<mtext${n.bold?' style="font-weight:bold"':''}>${x(n.v).replace(/ /g,'\u00a0')}</mtext>`;
  case'frac':return`<mfrac>${M(n.a)}${M(n.b)}</mfrac>`;case'sqrt':return n.n?`<mroot>${M(n.b)}${M(n.n)}</mroot>`:`<msqrt>${M(n.b)}</msqrt>`;
  case'scr':return n.sub&&n.sup?`<msubsup>${M(n.b)}${M(n.sub)}${M(n.sup)}</msubsup>`:n.sub?`<msub>${M(n.b)}${M(n.sub)}</msub>`:`<msup>${M(n.b)}${M(n.sup)}</msup>`;
  case'nary':case'fn':{const lim=n.t==='nary'?'∑∏'.includes(n.v):/^(lim|max|min)$/.test(n.v),b=n.t==='nary'?`<mo>${n.v}</mo>`:`<mi mathvariant="normal">${n.v}</mi>`,T=lim?['munder','mover','munderover']:['msub','msup','msubsup'];
    const h=n.sub&&n.sup?`<${T[2]}>${b}${M(n.sub)}${M(n.sup)}</${T[2]}>`:n.sub?`<${T[0]}>${b}${M(n.sub)}</${T[0]}>`:n.sup?`<${T[1]}>${b}${M(n.sup)}</${T[1]}>`:b;return h+(n.t==='fn'&&n.e&&n.e.t!=='delim'?'<mspace width="0.17em"></mspace>':'')+(n.e?M(n.e):'')}
  case'acc':return`<mover accent="true">${M(n.b)}<mo>${({'\u0305':'¯','\u0302':'^','\u20d7':'→','\u0307':'˙','\u0308':'¨','\u0303':'~'})[n.v]}</mo></mover>`;
  case'delim':return`<mrow>${n.l?`<mo stretchy="true">${x(n.l)}</mo>`:''}${M(n.b)}${n.r?`<mo stretchy="true">${x(n.r)}</mo>`:''}</mrow>`;
  case'mat':return`<mtable${n.left?' columnalign="left"':''}>${n.rows.map(r=>'<mtr>'+r.map(c=>'<mtd>'+M(c)+'</mtd>').join('')+'</mtr>').join('')}</mtable>`}return''}
function toOmml(n){if(!n)return'';const O=toOmml,x=xesc,CM='<w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/>';
  const r=(v,pl,b)=>`<m:r>${pl?`<m:rPr><m:sty m:val="${b?'b':'p'}"/></m:rPr>`:''}<w:rPr>${CM}${b?'<w:b/>':''}</w:rPr><m:t xml:space="preserve">${x(v)}</m:t></m:r>`;
  const g=(t,v)=>`<m:${t}>${v?O(v):''}</m:${t}>`;
  switch(n.t){case'row':return n.c.map(O).join('');case'i':case'n':case'o':return r(n.v);case'sp':case'text':return r(n.v,1,n.bold);
  case'frac':return`<m:f>${g('num',n.a)}${g('den',n.b)}</m:f>`;case'sqrt':return`<m:rad><m:radPr>${n.n?'':'<m:degHide m:val="1"/>'}</m:radPr>${g('deg',n.n)}${g('e',n.b)}</m:rad>`;
  case'scr':return n.sub&&n.sup?`<m:sSubSup>${g('e',n.b)}${g('sub',n.sub)}${g('sup',n.sup)}</m:sSubSup>`:n.sub?`<m:sSub>${g('e',n.b)}${g('sub',n.sub)}</m:sSub>`:`<m:sSup>${g('e',n.b)}${g('sup',n.sup)}</m:sSup>`;
  case'nary':return`<m:nary><m:naryPr><m:chr m:val="${n.v}"/><m:limLoc m:val="${'∑∏'.includes(n.v)?'undOvr':'subSup'}"/>${n.sub?'':'<m:subHide m:val="1"/>'}${n.sup?'':'<m:supHide m:val="1"/>'}</m:naryPr>${g('sub',n.sub)}${g('sup',n.sup)}${g('e',n.e)}</m:nary>`;
  case'fn':{let f=r(n.v,1);if(n.sub&&/^(lim|max|min)$/.test(n.v))f=`<m:limLow><m:e>${f}</m:e>${g('lim',n.sub)}</m:limLow>`;else if(n.sub)f=`<m:sSub><m:e>${f}</m:e>${g('sub',n.sub)}</m:sSub>`;if(n.sup)f=`<m:sSup><m:e>${f}</m:e>${g('sup',n.sup)}</m:sSup>`;return n.e?`<m:func><m:fName>${f}</m:fName>${g('e',n.e)}</m:func>`:f}
  case'acc':return`<m:acc><m:accPr><m:chr m:val="${n.v}"/></m:accPr>${g('e',n.b)}</m:acc>`;
  case'delim':return`<m:d><m:dPr><m:begChr m:val="${x(n.l)}"/><m:endChr m:val="${x(n.r)}"/></m:dPr>${g('e',n.b)}</m:d>`;
  case'mat':{const k=Math.max(...n.rows.map(q=>q.length));return`<m:m><m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="${k}"/><m:mcJc m:val="${n.left?'left':'center'}"/></m:mcPr></m:mc></m:mcs></m:mPr>${n.rows.map(q=>'<m:mr>'+Array.from({length:k},(_,i)=>g('e',q[i])).join('')+'</m:mr>').join('')}</m:m>`}}return''}
const mathHtml=(tex,display)=>`<math${display?' display="block"':''}>${toMathML(parseTex(tex).ast)}</math>`;
function paintFx(s,p=P()){const eq=s.dataset.eq;s.innerHTML=eq?`<span class="fxm">${mathHtml(s.dataset.tex,true)}</span><span>(${eqIds(p).indexOf(eq)+1||'?'})</span>`:mathHtml(s.dataset.tex);s.title='Щелчок — изменить формулу'}
function mkFx(tex,eq,doc=document){const s=doc.createElement('span');s.className='fx';s.setAttribute('contenteditable','false');s.dataset.tex=tex;if(eq)s.dataset.eq=eq;return s}

/* ===== очистка вставляемого HTML: остаются абзацы, списки, начертания, ссылки и свои метки ===== */
function alignOf(n){const st=(n.getAttribute&&n.getAttribute('style'))||'';const m=/text-align:\s*(\w+)/.exec(st)||[,n.getAttribute&&n.getAttribute('align')];return({center:'center',right:'right',justify:'both',left:'left'})[(m[1]||'').toLowerCase()]||''}
const BLOCK=/^(p|div|h[1-6]|blockquote|li|ul|ol|tr|table|tbody|thead|section|article|header|footer|main|figure|figcaption|pre|dl|dt|dd|center)$/;
function sanitize(html,asBlocks){
  const src=parseHtml(html),out=document.implementation.createHTMLDocument('').createElement('div'),doc=out.ownerDocument;
  const blocky=asBlocks||[...src.querySelectorAll('*')].some(e=>BLOCK.test(e.tagName.toLowerCase()));
  let cur=blocky?null:out,lastKey='',lastEl=null,pre=0;
  const start=(tag,al,parent=out)=>{cur=doc.createElement(tag);if(al&&al!=='left')cur.style.textAlign=al==='both'?'justify':al;parent.appendChild(cur);lastEl=null;return cur};
  const put=(node,f)=>{if(!cur)start('p');const key=f.join('|');if(!f.length){cur.appendChild(node);lastEl=null;return}
    if(lastEl&&lastKey===key){lastEl.appendChild(node);return}
    let host=cur;for(const t of f){let e;if(t[0]==='@'){e=doc.createElement('a');e.setAttribute('href',t.slice(1))}else if(t==='up'||t==='down'){e=doc.createElement('span');e.dataset.fs=t;e.style.fontSize=t==='up'?'1.15em':'0.87em'}else e=doc.createElement(t);host.appendChild(e);host=e}
    host.appendChild(node);lastEl=host;lastKey=key};
  const inline=(c,f)=>{const tag=c.tagName.toLowerCase(),st=(c.getAttribute('style')||'').toLowerCase(),a=[...f],has=t=>a.includes(t),on=t=>{if(!has(t))a.push(t)};
    if((tag==='b'||tag==='strong')&&!/font-weight:\s*(normal|400)/.test(st)||/font-weight:\s*(bold|[6-9]00)/.test(st))on('b');
    if(tag==='i'||tag==='em'||/font-style:\s*italic/.test(st))on('i');
    if(tag==='u'||tag!=='a'&&/text-decoration[^;]*underline/.test(st))on('u');
    if(tag==='sup'||/vertical-align:\s*super/.test(st))on('sup');else if(tag==='sub'||/vertical-align:\s*sub/.test(st))on('sub');
    if(tag==='a'&&/^https?:\/\//i.test(c.getAttribute('href')||'')&&!a.some(t=>t[0]==='@'))a.push('@'+c.getAttribute('href'));
    if(/^(up|down)$/.test(c.dataset&&c.dataset.fs||''))a.push(c.dataset.fs);
    return a};
  const walk=(n,f)=>{for(const c of [...n.childNodes]){
    if(c.nodeType===3){let v=c.nodeValue;if(pre)v.split('\n').forEach((l,i)=>{if(i)start('p');if(l)put(doc.createTextNode(l),f)});else{v=v.replace(/[ \t\r\n\f]+/g,' ');if(!cur&&!v.trim())continue;if(cur&&cur!==out&&!cur.hasChildNodes())v=v.replace(/^ /,'');if(v)put(doc.createTextNode(v),f)}continue}
    if(c.nodeType!==1)continue;
    const tag=c.tagName.toLowerCase(),st=c.getAttribute('style')||'';
    if(!/^[a-z][a-z0-9]*$/.test(tag)&&tag!=='o:p'||/^(script|style|meta|link|title|xml|head|img|svg|iframe|object|embed|template|noscript|form|input|button|select|textarea|video|audio|canvas)$/.test(tag))continue;
    if(/mso-list:\s*ignore/i.test(st)||/display:\s*none/i.test(st))continue;
    if(c.classList.contains('xref')||c.dataset.ref){if(/^(fig|tbl|ref|eq):[A-Za-z0-9_-]{1,60}$/.test(c.dataset.ref||'')){const s=mkXref(c.dataset.ref,{page:(c.dataset.p||'').slice(0,40),here:c.dataset.here!==undefined},doc);s.textContent='…';put(s,f)}continue}
    if(c.classList.contains('fx')){if(c.dataset.tex){const s=mkFx(c.dataset.tex.slice(0,4000),goodId(c.dataset.eq)?c.dataset.eq:'',doc);s.textContent='…';put(s,f)}continue}
    if(tag==='br'){if(cur)put(doc.createElement('br'),f);continue}
    if(tag==='ul'||tag==='ol'){const li=cur&&cur.tagName==='LI'?cur:null,L=doc.createElement(tag);(li||out).appendChild(L);
      for(const x of [...c.children]){if(x.tagName!=='LI')continue;start('li',alignOf(x),L);walk(x,f)}cur=li;lastEl=null;continue}
    if(BLOCK.test(tag)){
      if(/^h[1-6]$/.test(tag)){if(cur&&cur.tagName==='LI'){walk(c,f);continue}start('h4',alignOf(c));walk(c,f.filter(t=>t!=='b'));cur=null;continue}
      const ml=/mso-list:\s*l\d+ level(\d)/i.exec(st);
      if(ml&&tag==='p'){const mark=[...c.querySelectorAll('span')].find(s=>/mso-list:\s*ignore/i.test(s.getAttribute('style')||''));const lt=mark&&/[0-9a-zа-я]/i.test(mark.textContent.replace(/^o\s*$/,''))?'ol':'ul';let L=out.lastElementChild;if(!L||L.tagName.toLowerCase()!==lt||!L.dataset.w){L=doc.createElement(lt);L.dataset.w='1';out.appendChild(L)}start('li','',L);walk(c,f);cur=null;continue}
      if(cur&&cur.tagName==='LI'){if(cur.hasChildNodes())put(doc.createElement('br'),[]);walk(c,f);continue}
      if(tag==='tr'){start('p');[...c.children].forEach((d,i)=>{if(i)put(doc.createTextNode(' | '),[]);const k=cur;walk(d,f);cur=k});cur=null;continue}
      const wrap=[...c.children].some(e=>BLOCK.test(e.tagName.toLowerCase()));
      if(tag==='pre')pre++;
      if(wrap){cur=null;walk(c,f);cur=null}else if(cur&&cur.tagName==='P'&&/^(td|th)$/i.test(n.tagName)){walk(c,f)}else{start('p',alignOf(c));walk(c,inline(c,f));cur=null}
      if(tag==='pre')pre--;continue}
    walk(c,inline(c,f))}};
  walk(src,[]);
  $$('[data-w]',out).forEach(e=>e.removeAttribute('data-w'));
  $$('p,h4,li',out).forEach(e=>{if(!e.textContent.trim()&&!e.querySelector('.fx,.xref'))e.remove()});$$('ul,ol',out).forEach(e=>{if(!e.children.length)e.remove()});
  return out.innerHTML}

/* ===== типографика ===== */
function typograf(s,{ru=true,prev=''}={}){let t=s;
  t=t.replace(/ {2,}/g,' ').replace(/ +([,.;:!?])(?=\s|$)/g,'$1').replace(/\.\.\.(?!\.)/g,'…').replace(/\+\/?-(?=\s?\d)/g,'±').replace(/<=/g,'≤').replace(/>=/g,'≥');
  t=t.replace(/(^|[ \u00a0])[-–—] /g,(m,a,o)=>(o===0&&!a)?m:(ru?'\u00a0— ':' – '));
  t=replNot(t,/[\w\/.–-]/,/(\d{1,4})-(\d{1,4})(?![\w\/–-])/g,(m,a,b)=>a+'–'+b);
  if(ru)t=t.replace(/["“”„]/g,(q,i)=>{const b=i?t[i-1]:prev;return!b||/[\s\u00a0(\[«—–]/.test(b)?'«':'»'});
  t=replNot(t.replace(/(№|§) ?(?=\d)/g,'$1\u00a0'),/[а-яё]/i,/([Рр]ис|[Тт]абл|[Сс]тр|[Гг]л) ?\. ?(?=\d)/g,(m,a)=>a+'.\u00a0')
   .replace(/([А-ЯЁA-Z]\.) ?([А-ЯЁA-Z]\.) (?=[А-ЯЁA-Z][а-яёa-z])/g,'$1$2\u00a0').replace(/([а-яёa-z]) (?=[А-ЯЁA-Z]\. ?[А-ЯЁA-Z]\.)/g,'$1\u00a0')
   .replace(/(\d) (?=(%|‰|мм|см|м|км|мкм|нм|мл|л|мг|мкг|кг|г|с|ч|мин|мс|лет|год|года|Гц|кГц|МГц|Па|кПа|МПа|Н|кН|Вт|кВт|В|А|°C|К|руб|mm|cm|ml|mg|kg|min|Hz)(?![а-яёa-z]))/gi,'$1\u00a0')
   .replace(/ (?=и др\.)/g,'\u00a0');
  t=replNot(t,/[а-яё]/i,/т\. ?(е|д|п|к|н)\./g,(m,a)=>'т.\u00a0'+a+'.');
  return t}
function typoHtml(html,ru){const b=parseHtml(html);let n=0;let prev='',blk=null;for(const t of textNodes(b)){const k=t.parentElement.closest('p,h4,li,div');if(k!==blk){prev='';blk=k}const v=typograf(t.nodeValue,{ru,prev});if(v!==t.nodeValue){t.nodeValue=v;n++}prev=v.slice(-1)||prev}return{html:n?b.innerHTML:html,n}}
