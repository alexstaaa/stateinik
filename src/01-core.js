/* ===== общие утилиты ===== */
const VERSION='2.1.1';
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const isMac=/Mac|iPhone|iPad/.test(navigator.platform||'')||/Mac OS X/.test(navigator.userAgent);
const MOD=isMac?'⌘':'Ctrl+',SHIFT=isMac?'⇧':'Shift+',ALT=isMac?'⌥':'Alt+';
const uid=()=>Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-5);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const xesc=s=>esc(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,'').replace(/([\uD800-\uDBFF][\uDC00-\uDFFF])|[\uD800-\uDFFF]/g,'$1');
const clean=s=>String(s||'').replace(/[ \t]*\n\s*/g,' ').trim();
const cyr=s=>/[а-яё]/i.test(s||'');
const parseHtml=h=>new DOMParser().parseFromString('<body>'+(h||''),'text/html').body; // не выполняет сценарии и не грузит картинки
const plural=(n,a,b,c)=>{const d=n%10,h=n%100;return n+' '+(d===1&&h!==11?a:d>1&&d<5&&(h<12||h>14)?b:c)};
const fmtDate=t=>new Date(t).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});
const kwCount=s=>String(s||'').split(/[,;]/).map(x=>x.trim()).filter(Boolean).length;
/* замена с условием «слева не стоит …»; сам «просмотр назад» в регулярных выражениях нельзя: Safari до 16.4 его не знает и не запустит программу */
const replNot=(s,bad,re,fn)=>s.replace(re,(m,...a)=>{const i=a[a.length-2];return i&&bad.test(s[i-1])?m:fn(m,...a)});
let toastT;
function toast(msg,bad){const t=$('#toast');t.textContent=msg;t.className='on'+(bad?' bad':'');clearTimeout(toastT);toastT=setTimeout(()=>t.className='',bad?5500:2400)}

/* ===== связь с оболочкой macOS (если программа запущена как приложение) ===== */
const Native=(()=>{
  const h=window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.stj;
  if(!window.__STJ_NATIVE||!h)return null;
  let n=0;const wait={};
  window.__stjReply=(id,data)=>{const w=wait[id];if(w){delete wait[id];w(data)}};
  return{call(cmd,args={}){return new Promise(res=>{const id=++n;wait[id]=res;h.postMessage(JSON.stringify({...args,cmd,_rid:id}))})}};
})();
const logError=m=>{console.error(m);if(Native)Native.call('log',{text:String(m)})};
window.addEventListener('error',e=>logError((e.message||'ошибка')+' @'+(e.lineno||0)+':'+(e.colno||0)));
window.addEventListener('unhandledrejection',e=>logError('promise: '+(e.reason&&(e.reason.stack||e.reason.message)||e.reason)));

const blobB64=blob=>new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(String(fr.result).split(',')[1]||'');fr.onerror=()=>rej(fr.error);fr.readAsDataURL(blob)});
function b64bytes(b64){const b=atob(b64);const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
const bytesUrl=(u8,mime)=>new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(fr.result);fr.onerror=()=>rej(fr.error);fr.readAsDataURL(new Blob([u8],{type:mime}))});
const safeName=s=>(clean(s)||'статья').replace(/[\\/:*?"<>|\x00-\x1f]/g,'').replace(/^\.+/,'').slice(0,70).trim()||'статья';
async function saveFile(blob,name,what){
  if(Native){
    const r=await Native.call('save',{name,b64:await blobB64(blob)});
    if(r==='saved'){toast('Сохранено: '+what);return true}
    if(r!=='cancel')toast('Не удалось сохранить: '+(r&&r.error||r),true);
    return false}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);
  toast('Сохранено в «Загрузки»: '+what);return true}
const MIME={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',bmp:'image/bmp',tif:'image/tiff',tiff:'image/tiff',heic:'image/heic',svg:'image/svg+xml',json:'application/json',csv:'text/csv',tsv:'text/tab-separated-values',txt:'text/plain'};
async function pickFiles(inputSel,types,multiple,handler){
  if(!Native){$(inputSel).click();return}
  const list=await Native.call('open',{types,multiple});
  if(!Array.isArray(list)||!list.length)return;
  handler(list.map(f=>new File([b64bytes(f.b64)],f.name,{type:MIME[(f.name.split('.').pop()||'').toLowerCase()]||''})))}

/* ===== движение ===== */
/* Окна открываются и закрываются средствами CSS (glass.css). Здесь — откуда окно «выходит» и движение строк в списках. */
const Fx={x:0,y:0,t:-1e9,
  off:()=>document.hidden||!Element.prototype.animate||matchMedia('(prefers-reduced-motion: reduce)').matches,
  run(box,id,el,kf,ms,ease='cubic-bezier(.22,1,.36,1)',from=0){const o={kf,ms,ease,t:performance.now()-from};(box._run||=new Map()).set(id,o);el.animate(kf,{duration:ms,easing:ease}).currentTime=from},
  /* перерисовать список: новые строки проявляются, удалённые гаснут, остальные съезжаются на свои места */
  list(box,keys,draw){const prev=box._ids,old=new Map(),off=Fx.off(),run=box._run||new Map(),now=performance.now();
    if(prev&&!off)[...box.children].forEach((c,i)=>{if(prev[i]!=null)old.set(prev[i],{c,r:c.getBoundingClientRect()})});
    draw();const ids=box._ids=keys();box._run=new Map();if(!prev||off)return;
    [...box.children].forEach((c,i)=>{const id=ids[i],o=old.get(id),a=run.get(id);if(id==null)return;old.delete(id);
      if(a&&now-a.t<a.ms){Fx.run(box,id,c,a.kf,a.ms,a.ease,now-a.t);return}
      if(!o){Fx.run(box,id,c,[{opacity:0,transform:'scale(.96)'},{opacity:1,transform:'none'}],300);return}
      const r=c.getBoundingClientRect(),dx=o.r.left-r.left,dy=o.r.top-r.top;
      if((Math.abs(dx)>1||Math.abs(dy)>1)&&Math.abs(dy)<innerHeight*1.5)Fx.run(box,id,c,[{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],340)});
    if(old.size>8)return;
    old.forEach(({c,r})=>{if(!r.width||r.bottom<0||r.top>innerHeight)return;
      Object.assign(c.style,{position:'fixed',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',margin:0,boxSizing:'border-box',pointerEvents:'none',zIndex:5});
      c.removeAttribute('id');c.setAttribute('aria-hidden','true');document.body.appendChild(c);
      const a=c.animate([{opacity:1,transform:'none'},{opacity:0,transform:'scale(.96)'}],{duration:180,easing:'ease-in',fill:'forwards'});a.onfinish=a.oncancel=()=>c.remove();setTimeout(()=>c.remove(),600)})},
  show(el,y=0){if(el&&!Fx.off())el.animate([{opacity:0,transform:y?`translateY(${y}px)`:'none'},{opacity:1,transform:'none'}],{duration:240,easing:'cubic-bezier(.2,.8,.3,1)'})}};
document.addEventListener('pointerdown',e=>{Fx.x=e.clientX;Fx.y=e.clientY;Fx.t=performance.now()},true);
new MutationObserver(L=>L.forEach(({target:e})=>{if(!e.matches('.overlay,#findbar'))return;
  if(e.hidden){if(e.contains(document.activeElement))document.activeElement.blur();return}
  const near=performance.now()-Fx.t<700;e.style.setProperty('--dx',near?((Fx.x-innerWidth/2)*.07).toFixed()+'px':'0px');e.style.setProperty('--dy',near?((Fx.y-innerHeight/2)*.07).toFixed()+'px':'16px')
})).observe(document.body,{subtree:true,attributes:true,attributeFilter:['hidden']});

/* ===== окна ===== */
function dialog({title,msg,input,def,buttons}){return new Promise(res=>{
  const d=$('#dlg');if(d._esc)d._esc();
  const back=document.activeElement;
  $('#dlg-t').textContent=title||'';$('#dlg-m').textContent=msg||'';
  const i=$('#dlg-i');i.hidden=!input;i.value=def||'';
  const box=$('#dlg-b');box.innerHTML='';
  const done=v=>{d.hidden=true;d._esc=null;if(back&&back.focus&&document.contains(back))back.focus({preventScroll:true});res(v)};
  buttons.forEach(([label,val,cls])=>{const b=document.createElement('button');b.textContent=label;if(cls)b.className=cls;b.onclick=()=>done(val==='__input'?i.value:val);box.appendChild(b)});
  i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();done(i.value)}};
  d._esc=()=>done(null);d.hidden=false;setTimeout(()=>(input?i:box.lastChild).focus(),0)})}
const ask=(msg,ok='Удалить')=>dialog({title:'Подтверждение',msg,buttons:[['Отмена',false],[ok,true,'primary']]});
const askText=(title,def,msg)=>dialog({title,msg,input:true,def,buttons:[['Отмена',null],['Готово','__input','primary']]});
/* общее окно для форм и списков; buttons: [подпись, функция|null, класс]; функция вернула false — окно не закрывается */
function openModal(title,html,buttons=[['Готово',null,'primary']],wide){
  const m=$('#modal');clearTimeout(m._t);$('#md-t').textContent=title;$('#md-b').innerHTML=html;m.firstElementChild.classList.toggle('wide',!!wide);
  const f=$('#md-f');f.innerHTML='';
  buttons.forEach(([label,fn,cls])=>{const b=document.createElement('button');b.textContent=label;if(cls)b.className=cls;b.onclick=async()=>{if(fn&&await fn()===false)return;closeModal()};f.appendChild(b)});
  m.hidden=false;const first=$('#md-b input:not([type=checkbox]):not([type=radio]),#md-b textarea');if(first)setTimeout(()=>first.focus(),0)}
function closeModal(){const m=$('#modal');m.hidden=true;$('#md-b').onclick=null;clearTimeout(m._t);m._t=setTimeout(()=>{if(m.hidden)$('#md-b').innerHTML=''},320)} // содержимое убирается, когда окно уже погасло

/* ===== настройки: в приложении — файл meta.json, в браузере — localStorage ===== */
const KV={data:{},
  async init(){if(Native){try{this.data=JSON.parse(await Native.call('metaGet')||'{}')||{}}catch(e){this.data={}}}},
  get(k){if(Native)return this.data[k]??null;try{return localStorage.getItem(k)}catch(e){return null}},
  set(k,v){if(Native){this.data[k]=v;clearTimeout(this.t);this.t=setTimeout(()=>this.flush(),300);return}try{localStorage.setItem(k,v)}catch(e){}},
  flush(){clearTimeout(this.t);return Native?Native.call('metaSet',{json:JSON.stringify(this.data)}):null}};

/* ===== хранилище проектов: в приложении — файлы, в браузере — IndexedDB, при недоступности — localStorage ===== */
const idbReq=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
// запись считается удачной только после завершения транзакции (место на диске проверяется именно там)
const idbWrite=(db,store,fn)=>new Promise((res,rej)=>{const t=db.transaction(store,'readwrite');fn(t.objectStore(store));t.oncomplete=()=>res();t.onabort=t.onerror=()=>rej(t.error||new Error('запись отменена'))});
const idbOpen=(name,up)=>new Promise((res,rej)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>up(r.result);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);setTimeout(()=>rej(new Error('база не отвечает')),6000)});
const Store={db:null,hdb:null,mode:'idb',damaged:0,
  async init(){
    if(Native){this.mode='native';return}
    try{if(!window.indexedDB)throw 0;
      this.db=await idbOpen('statejnik',d=>d.createObjectStore('projects',{keyPath:'id'}));await this.all();
      try{this.hdb=await idbOpen('statejnik-history',d=>d.createObjectStore('snaps',{keyPath:'key'}))}catch(e){}
      if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})
    }catch(e){this.mode='ls';this.db=null}},
  lsAll(){try{return JSON.parse(localStorage.getItem('stj.projects')||'{}')}catch(e){return{}}},
  async all(){
    if(this.mode==='native'){const arr=await Native.call('list');this.damaged=0;
      return(Array.isArray(arr)?arr:[]).map(s=>{try{return JSON.parse(s)}catch(e){this.damaged++;return null}}).filter(p=>p&&p.id)}
    if(this.mode==='idb')return idbReq(this.db.transaction('projects').objectStore('projects').getAll());
    return Object.values(this.lsAll())},
  async put(p){
    if(this.mode==='native'){const r=await Native.call('put',{id:p.id,json:JSON.stringify(p)});if(r!==true)throw new Error(r&&r.error||'файл не записан');return}
    const copy=JSON.parse(JSON.stringify(p));
    if(this.mode==='idb')return idbWrite(this.db,'projects',s=>s.put(copy));
    const o=this.lsAll();o[p.id]=copy;localStorage.setItem('stj.projects',JSON.stringify(o))},
  async del(id){
    if(this.mode==='native'){const r=await Native.call('del',{id,name:safeName(tabName(App.projects[id]||{name:'проект'}))});if(r!==true)throw new Error(r&&r.error||'файл не перемещён в Корзину');return}
    if(this.mode==='idb'){await idbWrite(this.db,'projects',s=>s.delete(id));for(const s of await this.snaps(id))await this.snapDel(id,s.ts);return}
    const o=this.lsAll();delete o[id];localStorage.setItem('stj.projects',JSON.stringify(o))},
  /* версии проекта: полные копии, старые вытесняются */
  async snaps(id){
    if(this.mode==='native'){const r=await Native.call('snapList',{id});return(Array.isArray(r)?r:[]).map(x=>({ts:+x.ts,size:+x.size})).sort((a,b)=>b.ts-a.ts)}
    if(!this.hdb)return[];
    const rng=IDBKeyRange.bound(id+'|',id+'|\uffff');const out=[];
    await new Promise((res,rej)=>{const r=this.hdb.transaction('snaps').objectStore('snaps').openCursor(rng);r.onerror=()=>rej(r.error);r.onsuccess=()=>{const c=r.result;if(!c)return res();out.push({ts:c.value.ts,size:c.value.json.length});c.continue()}});
    return out.sort((a,b)=>b.ts-a.ts)},
  async snapGet(id,ts){
    if(this.mode==='native'){const r=await Native.call('snapGet',{id,ts:String(ts)});return typeof r==='string'?JSON.parse(r):null}
    const r=await idbReq(this.hdb.transaction('snaps').objectStore('snaps').get(id+'|'+ts));return r?JSON.parse(r.json):null},
  async snapDel(id,ts){
    if(this.mode==='native')return Native.call('snapDel',{id,ts:String(ts)});
    if(this.hdb)return idbWrite(this.hdb,'snaps',s=>s.delete(id+'|'+ts))},
  async snapPut(p){
    const json=JSON.stringify(p),ts=Date.now();
    if(this.mode==='native')await Native.call('snapPut',{id:p.id,ts:String(ts),json});
    else if(this.hdb)await idbWrite(this.hdb,'snaps',s=>s.put({key:p.id+'|'+ts,ts,json}));
    else return;
    const keep=json.length>4e6?6:25;for(const s of (await this.snaps(p.id)).slice(keep))await this.snapDel(p.id,s.ts)}
};
