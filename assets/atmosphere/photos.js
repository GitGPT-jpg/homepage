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
  // Keep the original decoded image and its normalized source mapping. A
  // cinema plane only needs a layout box as large as its largest projected
  // CSS footprint, not a 5887x3790 CSS-pixel compositing layer. Native DPR
  // rasterization is still owned by the browser; never bake a smaller image
  // or set a smaller backing buffer. Guard against all unexpected zooms.
  function planeLayout(p,bounded=true){
    const iw=p.image.naturalWidth,ih=p.image.naturalHeight;
    const width=bounded&&Number.isFinite(p.layoutWidth)&&p.layoutWidth>0
      ?Math.ceil(Math.max(p.width,p.layoutWidth)):iw;
    return {width,height:width*ih/iw};
  }
  function create(before){
    if(!before?.parentNode)return null;
    const root=document.createElement('div');
    root.className='flight-photo-layer';root.setAttribute('aria-hidden','true');
    before.parentNode.insertBefore(root,before);
    const groups=new Map();
    const bounded=!/(?:[?&])photoLayout=natural(?:&|$)/.test(global.location?.search||'');
    let boundedFrames=0,maxCinemaLayoutArea=0,maxCinemaSourceArea=0;
    let frames=0,groupFrames=0,builds=0,warmed=0,transitions=0,regionalFrames=0,reused=0,culled=0,w=0,h=0;
    function set(node,k,v){if(node.style[k]!==v)node.style[k]=v;}
    function group(key){
      if(groups.has(key))return groups.get(key);
      const node=document.createElement('div');
      node.className='flight-photo-group';node.dataset.scene=key;node.dataset.active='false';node.style.visibility='hidden';
      root.appendChild(node);
      const g={node,planes:[],resident:[],used:false};groups.set(key,g);return g;
    }
    function update(planes,options={}){
      if(!planes.length||planes.some(p=>!p.image||!p.image.naturalWidth||!p.image.naturalHeight))return null;
      const g=group(options.key||'scene');
      const matte=String(planes.some(p=>p.mode==='temple-hero'&&!p.fullBleed));if(g.node.dataset.templeMatte!==matte)g.node.dataset.templeMatte=matte;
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
          node.alt='';node.draggable=false;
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
        const layout=planeLayout(p,bounded);
        set(q.node,'width',layout.width+'px');set(q.node,'height',layout.height+'px');
        if(bounded&&p.layoutWidth){boundedFrames++;maxCinemaLayoutArea=Math.max(maxCinemaLayoutArea,layout.width*layout.height);maxCinemaSourceArea=Math.max(maxCinemaSourceArea,p.image.naturalWidth*p.image.naturalHeight);}
        set(q.node,'transform','translate3d('+p.x.toFixed(3)+'px,'+p.y.toFixed(3)+'px,0) scale('+((p.width/layout.width).toFixed(7))+','+((p.height/layout.height).toFixed(7))+')');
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
      root.dataset.active=String(used);
    }
    function dispose(){groups.clear();root.remove();}
    return {beginFrame,draw,warm,endFrame,dispose,resize(width,height){w=width;h=height;},diagnostics:()=>({photoLayout:bounded?'projected':'natural',boundedFrames,maxCinemaLayoutArea,maxCinemaSourceArea,directPhotoFrames:frames,groupFrames,layerBuilds:builds,reusedPlanes:reused,culledPlanes:culled,warmedGroups:warmed,nativeTransitions:transitions,regionalFrames,activePlanes:[...groups.values()].filter(g=>g.used).reduce((n,g)=>n+g.planes.length,0)})};
  }
  global.ZTPhotos={create,zoomPlanes,coversViewport,intersectsViewport,planeLayout};
})(window);
