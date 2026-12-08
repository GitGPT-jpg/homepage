// Four finished noncommercial title artworks rendered from verified Yu Wei.
// The original font file is not hosted or distributed. The accessible text
// remains in the DOM, and a brush font remains available for image-load failure.
(function(global){
  'use strict';
  const titles=Object.freeze({'圣地亚哥':'santiago','安第斯':'andes','北京':'beijing','一束光':'digital'});
  const images=new Map();
  const ready=Promise.all(Object.entries(titles).map(([title,key])=>{
    const img=new Image();img.src='assets/atmosphere/title-art/'+key+'.svg?v=flight18';
    img.alt='';img.className='flight-yuwei-art';img.setAttribute('aria-hidden','true');
    img.draggable=false;images.set(title,img);
    return typeof img.decode==='function'?img.decode().catch(()=>null):Promise.resolve(null);
  }));
  function render(target,text){
    target.classList.remove('flight-vector-title','flight-yuwei-title');
    target.classList.add('flight-brush-title');
    target.textContent=text;
    target.style.setProperty('--title-chars',String([...text].length));
    target.dataset.fontSource='fallback';
    const original=images.get(text);
    if(!original)return true;
    const image=original; // Reuse the already decoded image, including on reverse seeks.
    const accessible=document.createElement('span');
    accessible.className='flight-title-text';accessible.textContent=text;
    function show(){
      if(target.textContent!==text||target.dataset.fontSource==='yuwei-art')return;
      target.replaceChildren(accessible,image);
      target.classList.add('flight-yuwei-title');target.dataset.fontSource='yuwei-art';
    }
    if(original.complete&&original.naturalWidth>0)show();
    else original.addEventListener('load',show,{once:true});
    return true;
  }
  global.ZTFlightTitles={render,ready};
})(window);
