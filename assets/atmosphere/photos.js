// Persistent, full-resolution compositor groups. Scene transitions animate
// clips, masks and transforms, rather than rebuilding or resampling images.
(function(global){
  'use strict';
  function create(before){
    if(!before?.parentNode)return null;
    const root=document.createElement('div');
    root.className='flight-photo-layer';root.setAttribute('aria-hidden','true');
    before.parentNode.insertBefore(root,before);
    const groups=new Map();
    let frames=0,groupFrames=0,builds=0,warmed=0,transitions=0,regionalFrames=0;
    function set(node,k,v){if(node.style[k]!==v)node.style[k]=v;}
    function group(key){
      if(groups.has(key))return groups.get(key);
      const node=document.createElement('div');
      node.className='flight-photo-group';node.dataset.active='false';node.style.visibility='hidden';
      root.appendChild(node);
      const g={node,planes:[],used:false};groups.set(key,g);return g;
    }
    function update(planes,options={}){
      if(!planes.length||planes.some(p=>!p.image||!p.image.naturalWidth||!p.image.naturalHeight))return null;
      const g=group(options.key||'scene');
      const same=g.planes.length===planes.length&&g.planes.every((p,i)=>p.image===planes[i].image&&p.mode===planes[i].mode);
      if(!same){
        // Reuse matching image nodes even when a finer regional plate enters.
        const old=g.planes.slice(),next=[];
        for(const p of planes){
          const i=old.findIndex(q=>q.image===p.image&&q.mode===p.mode);
          if(i>=0){next.push(old.splice(i,1)[0]);continue;}
          const node=p.image.cloneNode(false);node.className='flight-photo-plane'+(p.mode==='mist'?' flight-photo-mist':'');
          node.alt='';node.draggable=false;node.style.width=p.image.naturalWidth+'px';node.style.height=p.image.naturalHeight+'px';
          next.push({image:p.image,mode:p.mode,node});builds++;
        }
        old.forEach(q=>q.node.remove());
        next.forEach((q,i)=>{if(g.node.children[i]!==q.node)g.node.insertBefore(q.node,g.node.children[i]||null);});
        g.planes=next;
      }
      for(let i=0;i<planes.length;i++){
        const p=planes[i],q=g.planes[i];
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
      if(options.mask||options.clip||options.transform)transitions++;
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
    return {beginFrame,draw,warm,endFrame,dispose,diagnostics:()=>({directPhotoFrames:frames,groupFrames,layerBuilds:builds,warmedGroups:warmed,nativeTransitions:transitions,regionalFrames,activePlanes:[...groups.values()].filter(g=>g.used).reduce((n,g)=>n+g.planes.length,0)})};
  }
  global.ZTPhotos={create};
})(window);
