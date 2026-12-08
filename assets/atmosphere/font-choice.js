// User-owned subtitle fonts are loaded from the browser's local font list
// or a user-selected file. Imported bytes stay in this origin's IndexedDB;
// no font file is sent to a server or committed to the public repository.
(function(global){
  'use strict';
  const family='FlightYuWeiImported',sample='圣地亚哥安第斯北京一束光';
  const root=document.documentElement;
  const button=document.getElementById('flight-font-settings'),dialog=document.getElementById('flight-font-dialog');
  if(!button||!dialog||!document.fonts)return;
  const input=dialog.querySelector('input[type=file]'),status=dialog.querySelector('[data-font-status]'),clear=dialog.querySelector('[data-font-clear]');
  let face=null,dbPromise=null,source='fallback',revision=0;
  const say=message=>{status.textContent=message;};
  function indicate(kind){
    source=kind;root.dataset.flightFontSource=kind;
    say(kind==='imported'?'已使用你导入的本地字体（仅此浏览器保存）。':kind==='installed'?'已识别到系统安装的禹卫行书，正在使用。':'未检测到本机禹卫行书，当前使用志莽行书。可选择自己的禹卫字体文件。');
    clear.hidden=kind!=='imported';
  }
  function db(){
    if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
      if(!global.indexedDB){reject(new Error('Local font storage unavailable'));return;}
      const req=indexedDB.open('zt-flight-fonts',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('fonts');
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    return dbPromise;
  }
  async function read(){
    const d=await db();
    return new Promise((resolve,reject)=>{const tx=d.transaction('fonts','readonly'),r=tx.objectStore('fonts').get('title');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  }
  async function store(record){
    const d=await db();
    return new Promise((resolve,reject)=>{const tx=d.transaction('fonts','readwrite'),os=tx.objectStore('fonts');if(record)os.put(record,'title');else os.delete('title');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
  }
  async function install(bytes,version){
    if(!(bytes instanceof ArrayBuffer)||bytes.byteLength===0||bytes.byteLength>20*1024*1024)throw new Error('Invalid font file');
    const next=new FontFace(family,bytes,{weight:'400',style:'normal'});
    await next.load();
    if(version!==revision)return false;
    if(face)document.fonts.delete(face);
    document.fonts.add(next);face=next;indicate('imported');return true;
  }
  async function detect(version){
    let local=[];
    try{local=await document.fonts.load('400 64px FlightYuWeiLocal',sample);}catch(_){}
    if(version!==revision)return;
    if(local.some(f=>f.status==='loaded'))indicate('installed');
    else {
      try{await document.fonts.load('400 64px FlightBrushFallback',sample);}catch(_){}
      if(version===revision)indicate('fallback');
    }
  }
  const ready=(async()=>{
    const version=revision;
    try{const record=await read();if(record?.bytes&&await install(record.bytes,version))return source;}catch(_){}
    if(version===revision)await detect(version);
    return source;
  })();
  button.addEventListener('click',()=>{if(!dialog.open)dialog.showModal();});
  input.addEventListener('change',async()=>{
    const file=input.files?.[0];if(!file)return;
    const version=++revision;
    say('正在读取本地字体…');
    try{
      const bytes=await file.arrayBuffer();
      if(!await install(bytes,version))return;
      try{await store({bytes,name:file.name});}catch(_){if(version===revision)say('已用于本页；浏览器不允许保存本地字体，刷新后需重新选择。');}
    }catch(_){if(version===revision)say('无法读取此字体，请选择有效的 TTF、OTF、WOFF 或 WOFF2 文件。');}
    input.value='';
  });
  clear.addEventListener('click',async()=>{
    const version=++revision;
    if(face){document.fonts.delete(face);face=null;}
    try{await store(null);}catch(_){}
    await detect(version);
  });
  if(new URLSearchParams(location.search).has('fontSetup'))dialog.showModal();
  global.ZTFlightFont={ready,source:()=>source};
})(window);
