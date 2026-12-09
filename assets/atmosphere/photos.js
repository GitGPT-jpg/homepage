// Persistent, full-resolution compositor groups. Scene transitions animate
// clips, masks and transforms, rather than rebuilding or resampling images.
(function(global){
  'use strict';
  // Compose a camera zoom into individual image geometry instead of scaling a
  // viewport-sized intermediate compositing surface. Source pixels are unchanged.
  function zoomPlanes(planes,anchor,aim,scale){return planes.map(p=>({...p,x:aim.x+(p.x-anchor.x)*scale,y:aim.y+(p.y-anchor.y)*scale,width:p.width*scale,height:p.height*scale}));}
  function coversViewport(poly,w,h){
    if(poly.length<3||!(w>0&&h>0))return false;
    const cross=(a,b,p)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
    const signed=poly.reduce((sum,p,i)=>{const q=poly[(i+1)%poly.length];return sum+p.x*q.y-p.y*q.x;},0);
    if(!Number.isFinite(signed)||Math.abs(signed)<1e-8)return false;
    const direction=Math.sign(signed);
    return [{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}].every(p=>poly.every((a,i)=>cross(a,poly[(i+1)%poly.length],p)*direction>=0));
  }
  function intersectsViewport(p,w,h){return p.width>0&&p.height>0&&p.x+p.width>0&&p.y+p.height>0&&p.x<w&&p.y<h;}
  // CSSOM canonicalizes transform/mask/opacity strings (spaces, zero units,
  // numeric precision). Comparing the original string to the serialization
  // alone repeatedly writes an identical declaration. Remember both forms;
  // detect external writes rather than trusting a stale requested-value cache.
  function createStyleWriter(){
    const state=new WeakMap();let writes=0,reuses=0,avoidedSerializationWrites=0;
    function set(node,k,v){
      let entries=state.get(node);if(!entries){entries=new Map();state.set(node,entries);}
      const actual=node.style[k],last=entries.get(k);
      if(last&&last.requested===v&&last.serialized===actual){
        // A noncanonical repeat would make the original writer assign again,
        // clearing !important. Reuse only when that priority is known empty.
        let canReuse=actual===v;
        if(!canReuse&&typeof node.style.getPropertyPriority==='function'){
          const property=k==='clipPath'?'clip-path':k==='maskImage'?'mask-image':k==='zIndex'?'z-index':k;
          try{canReuse=node.style.getPropertyPriority(property)==='';}catch(_){/* Unknown priority retains the original assignment. */}
        }
        if(canReuse){reuses++;if(actual!==v)avoidedSerializationWrites++;return false;}
      }
      if(actual===v){entries.set(k,{requested:v,serialized:actual});reuses++;return false;}
      node.style[k]=v;entries.set(k,{requested:v,serialized:node.style[k]});writes++;return true;
    }
    return {set,diagnostics:()=>({styleWrites:writes,styleReuses:reuses,avoidedSerializationWrites})};
  }
  // Opt-in only: let the browser choose rasterization for the two exact HD
  // Andes sources. This changes no source pixels, geometry, group or clock.
  // The URL/dimension guard identifies a source; fixture byte hashes still
  // have to prove the original assets before any pixel/performance acceptance.
  function createAndesRasterHints(){
    const sources=new Map(),records=new WeakMap(),owned=new Set();
    let guardCalls=0,sourceDeclines=0,externalDeclines=0,hintWrites=0,restoreWrites=0,guardErrors=0,unresolvedRestores=0;
    try{
      const base=new global.URL(document.baseURI),origin=new global.URL(global.location.href).origin;
      if((base.protocol==='https:'||base.protocol==='http:')&&base.origin===origin){
        for(const [file,height] of [['andes-p0-hd.webp',2305],['andes-p1-hd.webp',1691]]){
          const relative='assets/atmosphere/hd/'+file,href=new global.URL(relative,base).href;
          sources.set(href,{relative,href,width:4096,height});
        }
      }
    }catch(_){guardErrors++;}
    function known(q,p,key){
      try{
        if(key!=='andes'||p.mode!=null||q.mode!=null||q.image!==p.image)return false;
        const image=p.image,node=q.node,s=sources.get(image.src);
        if(!s||image.tagName!=='IMG'||node.tagName!=='IMG'||image.complete!==true||image.currentSrc!==s.href||image.naturalWidth!==s.width||image.naturalHeight!==s.height)return false;
        for(const candidate of [image,node]){
          if(typeof candidate.getAttribute!=='function'||candidate.getAttribute('srcset'))return false;
          const attribute=candidate.getAttribute('src');
          if((attribute!==s.relative&&attribute!==s.href)||candidate.src!==s.href||typeof candidate.currentSrc!=='string'||(candidate.currentSrc!==''&&candidate.currentSrc!==s.href))return false;
        }
        return (node.naturalWidth===0&&node.naturalHeight===0)||(node.naturalWidth===s.width&&node.naturalHeight===s.height);
      }catch(_){guardErrors++;return false;}
    }
    function declaration(node){
      try{
        const style=node.style;
        if(!['getPropertyValue','getPropertyPriority','setProperty','removeProperty'].every(k=>typeof style?.[k]==='function'))return null;
        return {node,read:()=>style.getPropertyValue('will-change'),priority:()=>style.getPropertyPriority('will-change'),
          set:()=>style.setProperty('will-change','auto',''),remove:()=>style.removeProperty('will-change'),owned:false,blocked:false};
      }catch(_){guardErrors++;return null;}
    }
    function value(record){
      try{const v=record.read(),priority=record.priority();return typeof v==='string'&&(priority===''||priority==='important')?{v,priority}:null;}
      catch(_){guardErrors++;return null;}
    }
    function release(record){
      const actual=value(record);
      if(actual?.v==='auto'&&actual.priority===''){
        try{restoreWrites++;record.remove();const after=value(record);if(!after||after.v!==''||after.priority!=='')unresolvedRestores++;}
        catch(_){guardErrors++;unresolvedRestores++;}
      }else if(!actual){unresolvedRestores++;record.blocked=true;}
      else{externalDeclines++;record.blocked=true;}
      record.owned=false;owned.delete(record);
    }
    function update(q,p,key){
      guardCalls++;
      let record=records.get(q.node);
      if(record?.blocked)return;
      if(!known(q,p,key)){sourceDeclines++;if(record?.owned)release(record);return;}
      if(record?.owned){
        const actual=value(record);
        if(!actual||actual.v!=='auto'||actual.priority!==''){
          externalDeclines++;if(!actual)guardErrors++;record.owned=false;record.blocked=true;owned.delete(record);
        }
        return;
      }
      if(!record){record=declaration(q.node);if(!record)return;records.set(q.node,record);}
      const actual=value(record);
      // Do not take over any existing inline declaration, including auto or
      // an external priority. Once an external owner changes it, stay hands-off.
      if(!actual||actual.v!==''||actual.priority!==''){externalDeclines++;record.blocked=true;return;}
      try{
        hintWrites++;record.set();const after=value(record);
        if(after?.v==='auto'&&after.priority===''){record.owned=true;owned.add(record);}
        else{guardErrors++;record.blocked=true;}
      }catch(_){guardErrors++;record.blocked=true;}
    }
    return {update,retire(node){const record=records.get(node);if(record?.owned)release(record);records.delete(node);},
      dispose(){for(const record of owned)release(record);owned.clear();},
      diagnostics:()=>({mode:'auto',guardCalls,sourceDeclines,externalDeclines,hintWrites,restoreWrites,ownedNodes:owned.size,guardErrors,unresolvedRestores})};
  }
  function create(before){
    if(!before?.parentNode)return null;
    const rasterHints=/(?:[?&])andesRasterHints=auto(?:&|$)/.test(global.location?.search||'')?createAndesRasterHints():null;
    const root=document.createElement('div');
    root.className='flight-photo-layer';root.setAttribute('aria-hidden','true');
    before.parentNode.insertBefore(root,before);
    const groups=new Map();
    let frames=0,groupFrames=0,builds=0,warmed=0,transitions=0,regionalFrames=0,reused=0,culled=0,w=0,h=0;
    const styleWriter=createStyleWriter(),{set}=styleWriter;
    function group(key){
      if(groups.has(key))return groups.get(key);
      const node=document.createElement('div');
      node.className='flight-photo-group';node.dataset.scene=key;node.dataset.key=key;node.dataset.active='false';node.style.visibility='hidden';
      root.appendChild(node);
      const g={node,planes:[],resident:[],used:false};groups.set(key,g);return g;
    }
    function update(planes,options={}){
      if(!planes.length||planes.some(p=>!p.image||!p.image.naturalWidth||!p.image.naturalHeight))return null;
      const key=options.key||'scene',g=group(key);
      const matte=String(planes.some(p=>p.mode==='temple-hero'&&!p.fullBleed));if(g.node.dataset.templeMatte!==matte)g.node.dataset.templeMatte=matte;
      const panorama=String(planes.some(p=>p.mode==='temple-hero'&&p.panorama));if(g.node.dataset.templePanorama!==panorama)g.node.dataset.templePanorama=panorama;
      const same=g.planes.length===planes.length&&g.planes.every((p,i)=>p.image===planes[i].image&&p.mode===planes[i].mode);
      if(!same){
        // Reuse matching image nodes even when a finer regional plate enters.
        const old=g.planes.slice(),next=[];
        for(const p of planes){
          const i=old.findIndex(q=>q.image===p.image&&q.mode===p.mode);
          if(i>=0){next.push(old.splice(i,1)[0]);continue;}
          const cached=g.resident.findIndex(q=>q.image===p.image&&q.mode===p.mode);
          if(cached>=0){next.push(g.resident.splice(cached,1)[0]);reused++;continue;}
          const node=p.image.cloneNode(false);node.className='flight-photo-plane'+(p.mode==='mist'?' flight-photo-mist':'');
          // Background sources decode asynchronously, but a visible clone must
          // request atomic presentation with its caption and foreground effects.
          // Inheriting async can expose the empty scene before its photo arrives.
          node.decoding='sync';
          node.alt='';node.draggable=false;node.style.width=p.image.naturalWidth+'px';node.style.height=p.image.naturalHeight+'px';
          next.push({image:p.image,mode:p.mode,node});builds++;
        }
        old.forEach(q=>{q.node.remove();if(g.resident.length<12)g.resident.push(q);else rasterHints?.retire(q.node);});
        if(rasterHints)next.forEach((q,i)=>rasterHints.update(q,planes[i],key));
        next.forEach((q,i)=>{if(g.node.children[i]!==q.node)g.node.insertBefore(q.node,g.node.children[i]||null);});
        g.planes=next;
      }
      for(let i=0;i<planes.length;i++){
        const p=planes[i],q=g.planes[i];
        if(same&&rasterHints)rasterHints.update(q,p,key);
        const visible=(!w||!h||options.transform||intersectsViewport(p,w,h))&&(p.alpha??1)>0;
        set(q.node,'display',visible?'':'none');
        if(!visible){culled++;continue;}
        set(q.node,'transform','translate3d('+p.x.toFixed(3)+'px,'+p.y.toFixed(3)+'px,0) scale('+((p.width/p.image.naturalWidth).toFixed(7))+','+((p.height/p.image.naturalHeight).toFixed(7))+')');
        set(q.node,'opacity',String(p.alpha??1));
      }
      set(g.node,'zIndex',String(options.z??0));
      set(g.node,'opacity',String(options.opacity??1));
      set(g.node,'transform',options.transform||'none');
      set(g.node,'clipPath',options.clip||'none');
      set(g.node,'maskImage',options.mask||'none');
      return g;
    }
    function beginFrame(){for(const g of groups.values())g.used=false;}
    function draw(planes,options={}){
      const g=update(planes,options);if(!g)return false;
      g.used=true;groupFrames++;
      if(options.mask||options.clip||options.transform||options.transition)transitions++;
      if(options.key==='region')regionalFrames++;
      return true;
    }
    function warm(planes,key){
      const g=update(planes,{key});if(g){warmed++;return true;}return false;
    }
    function endFrame(){
      let used=false;
      for(const g of groups.values()){
        used ||= g.used;
        const active=String(g.used);
        if(g.node.dataset.active!==active){g.node.dataset.active=active;set(g.node,'visibility',g.used?'visible':'hidden');}
      }
      if(used)frames++;
      const active=String(used);if(root.dataset.active!==active)root.dataset.active=active;
    }
    function dispose(){rasterHints?.dispose();groups.clear();root.remove();}
    return {beginFrame,draw,warm,endFrame,dispose,resize(width,height){w=width;h=height;},diagnostics:()=>({directPhotoFrames:frames,groupFrames,layerBuilds:builds,reusedPlanes:reused,culledPlanes:culled,warmedGroups:warmed,nativeTransitions:transitions,regionalFrames,...styleWriter.diagnostics(),activePlanes:[...groups.values()].filter(g=>g.used).reduce((n,g)=>n+g.planes.length,0),...(rasterHints?{andesRasterHints:rasterHints.diagnostics()}:{})})};
  }
  global.ZTPhotos={create,zoomPlanes,coversViewport,intersectsViewport,createStyleWriter};
})(window);
