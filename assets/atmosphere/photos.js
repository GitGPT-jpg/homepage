// Compositor-native photographic planes: transform decoded images instead of
// resampling several full-screen Canvas images every display frame.
(function(global){
  'use strict';
  function create(before){
    if(!before?.parentNode)return null;
    const root=document.createElement('div');
    root.className='flight-photo-layer';root.hidden=true;root.setAttribute('aria-hidden','true');
    before.parentNode.insertBefore(root,before);
    let current=[],used=false,visible=false,frames=0;
    function reset(){if(current.length)root.replaceChildren();current=[];}
    function beginFrame(){used=false;}
    function draw(planes){
      if(!planes.length||planes.some(p=>!p.image||!p.image.naturalWidth||!p.image.naturalHeight))return false;
      const same=current.length===planes.length&&current.every((p,i)=>p.image===planes[i].image&&p.mode===planes[i].mode);
      if(!same){
        reset();
        current=planes.map(p=>{
          const node=p.mode==='mist'?p.image.cloneNode(false):p.image;
          node.className='flight-photo-plane'+(p.mode==='mist'?' flight-photo-mist':'');
          node.alt='';node.draggable=false;
          node.style.width=p.image.naturalWidth+'px';node.style.height=p.image.naturalHeight+'px';
          root.appendChild(node);
          return {image:p.image,mode:p.mode,node,transform:'',opacity:''};
        });
      }
      for(let i=0;i<planes.length;i++){
        const p=planes[i],q=current[i];
        const transform='translate3d('+p.x.toFixed(3)+'px,'+p.y.toFixed(3)+'px,0) scale('+((p.width/p.image.naturalWidth).toFixed(7))+','+((p.height/p.image.naturalHeight).toFixed(7))+')';
        const opacity=String(p.alpha??1);
        if(transform!==q.transform){q.transform=transform;q.node.style.transform=transform;}
        if(opacity!==q.opacity){q.opacity=opacity;q.node.style.opacity=opacity;}
      }
      used=true;frames++;return true;
    }
    function endFrame(){if(visible!==used){visible=used;root.hidden=!visible;if(!visible)reset();}}
    function dispose(){reset();root.remove();}
    return {beginFrame,draw,endFrame,dispose,diagnostics:()=>({directPhotoFrames:frames,activePlanes:current.length})};
  }
  global.ZTPhotos={create};
})(window);
