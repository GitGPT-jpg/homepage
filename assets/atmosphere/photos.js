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
  function create(before){
    if(!before?.parentNode)return null;
    const root=document.createElement('div');
    root.className='flight-photo-layer';root.setAttribute('aria-hidden','true');
    before.parentNode.insertBefore(root,before);
    const groups=new Map();
    // Keep each decoded native source in one transferable backing store. A new
    // WebP decode for each tile scale can exceed the entire zoom interval.
    const plates=new Set();
    let disposed=false,staging=null,staged=0,stageDone=false;
    // Give the compositor its native backing stores while the opaque Earth
    // preview is on top. Stay well inside the preview's 0.945 entrance scale.
    // No additional image copies or reads and no extra wait for slow downloads.
    function beginStage(){
      if(stageDone||staging||disposed)return;
      staging=document.createElement('div');
      staging.className='flight-photo-group';
      staging.style.inset='25%';
      root.appendChild(staging);
    }
    function finishStage(){
      stageDone=true;
      if(!staging)return;
      staging.replaceChildren();staging.remove();staging=null;
    }
    async function preparePlate(src,signal){
      if(disposed||typeof global.createImageBitmap!=='function')return null;
      const surface=document.createElement('canvas');
      const context=surface.getContext('bitmaprenderer');
      if(!context)return null;
      // Decoding the response Blob works on the browser's image decoder.
      // createImageBitmap(img) can synchronously re-decode an evicted WebP.
      const response=await fetch(src,{signal});
      if(!response.ok||disposed)return null;
      const bitmap=await global.createImageBitmap(await response.blob());
      try{
        if(disposed||signal?.aborted)return null;
        surface.width=bitmap.width;surface.height=bitmap.height;
        context.transferFromImageBitmap(bitmap);
        surface.dataset.source=response.url;
        plates.add(surface);
        if(staging){
          surface.className='flight-photo-plane';
          surface.style.width=surface.style.height='100%';
          staging.appendChild(surface);
          staged++;
        }
        return {src,currentSrc:response.url,complete:true,surface,
          naturalWidth:surface.width,naturalHeight:surface.height};
      }finally{bitmap.close();}
    }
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
      const g=group(options.key||'scene');
      const matte=String(planes.some(p=>p.mode==='temple-hero'&&!p.fullBleed));if(g.node.dataset.templeMatte!==matte)g.node.dataset.templeMatte=matte;
      const panorama=String(planes.some(p=>p.mode==='temple-hero'&&p.panorama));if(g.node.dataset.templePanorama!==panorama)g.node.dataset.templePanorama=panorama;
      const palace=planes.find(p=>p.mode==='palace-panorama')?.variant||'false';if(g.node.dataset.palacePanorama!==palace)g.node.dataset.palacePanorama=palace;
      const same=g.planes.length===planes.length&&g.planes.every((p,i)=>p.image===planes[i].image&&p.mode===planes[i].mode);
      if(!same){
        // Reuse matching image nodes even when a finer regional plate enters.
        const old=g.planes.slice(),next=[];
        for(const p of planes){
          const i=old.findIndex(q=>q.image===p.image&&q.mode===p.mode);
          if(i>=0){next.push(old.splice(i,1)[0]);continue;}
          const cached=g.resident.findIndex(q=>q.image===p.image&&q.mode===p.mode);
          if(cached>=0){next.push(g.resident.splice(cached,1)[0]);reused++;continue;}
          // City photographs are shared across orientations. Reuse the
          // decoded source for its first group so the first visible frame does
          // not have to present a newly cloned, still-pending image.
          const node=p.image.surface??(['corner','snow','alpenglow'].includes(p.variant)&&!p.image.parentNode?p.image:p.image.cloneNode(false));
          node.className='flight-photo-plane'+(p.mode==='mist'?' flight-photo-mist':'');
          // Background sources decode asynchronously, but a visible clone must
          // request atomic presentation with its caption and foreground effects.
          // Inheriting async can expose the empty scene before its photo arrives.
          node.decoding='sync';
          node.alt='';node.draggable=false;node.style.width=p.image.naturalWidth+'px';node.style.height=p.image.naturalHeight+'px';
          next.push({image:p.image,mode:p.mode,node});builds++;
        }
        old.forEach(q=>{q.node.remove();if(g.resident.length<12)g.resident.push(q);});
        next.forEach((q,i)=>{if(g.node.children[i]!==q.node)g.node.insertBefore(q.node,g.node.children[i]||null);});
        g.planes=next;
      }
      for(let i=0;i<planes.length;i++){
        const p=planes[i],q=g.planes[i];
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
    function prime(key){
      const g=groups.get(key);
      if(!g||g.used||g.primed)return;
      g.primed=true;
      // Decoded pixels can be discarded between the opening plate and the
      // first visible composite. Refresh the actual DOM nodes before the cut.
      for(const {node} of g.planes)node.decode?.().catch(()=>{});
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
    function dispose(){disposed=true;finishStage();groups.clear();root.remove();for(const node of plates.values())node.width=node.height=1;plates.clear();}
    return {beginStage,finishStage,beginFrame,draw,warm,prime,preparePlate,endFrame,dispose,resize(width,height){w=width;h=height;},diagnostics:()=>({nativePlates:plates.size,staged,directPhotoFrames:frames,groupFrames,layerBuilds:builds,reusedPlanes:reused,culledPlanes:culled,warmedGroups:warmed,nativeTransitions:transitions,regionalFrames,...styleWriter.diagnostics(),activePlanes:[...groups.values()].filter(g=>g.used).reduce((n,g)=>n+g.planes.length,0)})};
  }
  global.ZTPhotos={create,zoomPlanes,coversViewport,intersectsViewport,createStyleWriter};
})(window);
