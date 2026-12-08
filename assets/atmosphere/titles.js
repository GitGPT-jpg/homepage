// Original geometric display lettering for the four cinematic title cards.
// All glyphs are drawn here, rather than stretching an existing font or copying a film logo.
(function(global){
  'use strict';
  // Coordinates on a 100 x 100 em, with rectangular cuts and broad, heavy strokes.
  // Each glyph uses custom centre-lines; the matching heavy industrial stroke
  // weight is consistent across the complete sequence.
  const glyphs={
    '圣': ['M14 10H84L77 24 48 43 11 55','M24 23L49 40 88 53','M26 64H75','M50 60V88','M10 90H91'],
    '地': ['M7 35H35','M22 11V78','M5 83L36 71','M43 20V84L50 92H92','M36 46L92 29V61L83 70','M66 8V72'],
    '亚': ['M9 13H91','M37 14V86','M64 14V86','M13 34L27 67','M87 34L73 67','M7 90H93'],
    '哥': ['M7 11H93','M18 25H50V40H18Z','M77 12V43H64','M7 53H93','M18 67H50V83H18Z','M77 54V94H62'],
    '安': ['M46 6L54 16','M10 35V23H90V35','M7 48H93','M43 35L29 70 82 94','M73 48L65 72 48 84 10 94'],
    '第': ['M28 5L11 29','M24 14H47','M32 16L38 28','M68 5L52 29','M65 14H92','M74 17L81 28','M17 37H78V51H25L20 67H87L83 87H70','M53 33V96','M50 67L13 91'],
    '斯': ['M8 20H55','M19 7V70','M46 7V70','M20 37H45','M20 52H45','M6 71H57','M22 79L10 94','M41 79L53 91','M65 18L93 8','M65 17V59L55 94','M65 40H95','M82 40V96'],
    '北': ['M8 37H41','M35 8V94','M7 83L35 72','M58 8V84L66 92H88L94 80','M60 45L91 25'],
    '京': ['M47 5L54 15','M7 24H93','M25 38H75V60H25Z','M50 61V91H38','M25 72L9 89','M75 72L92 89'],
    '一': ['M7 50H93'],
    '束': ['M7 20H93','M19 35H81V60H19Z','M50 5V96','M48 58L11 89','M53 58L90 89'],
    '光': ['M50 7V46','M14 15L29 36','M86 15L71 36','M7 49H93','M36 50L33 73 23 86 9 94','M62 50V85L69 92H87L94 80']
  };
  const ns='http://www.w3.org/2000/svg';
  function render(target,text){
    // Keep the real text accessible and available to regression checks.
    target.textContent=text;
    if(![...text].every(ch=>glyphs[ch])){target.classList.remove('flight-vector-title');return false;}
    const label=document.createElement('span');label.className='flight-title-text';label.textContent=text;
    const svg=document.createElementNS(ns,'svg');
    const chars=[...text],advance=112;
    svg.setAttribute('viewBox','0 0 '+((chars.length-1)*advance+104)+' 104');
    svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
    svg.setAttribute('class','flight-title-art');
    chars.forEach((ch,i)=>{
      const g=document.createElementNS(ns,'g');
      g.setAttribute('transform','translate('+(i*advance+2)+' 2)');
      for(const d of glyphs[ch]){
        const p=document.createElementNS(ns,'path');p.setAttribute('d',d);g.appendChild(p);
      }
      svg.appendChild(g);
    });
    target.replaceChildren(label,svg);
    target.classList.add('flight-vector-title');target.style.setProperty('--title-chars',String(chars.length));
    return true;
  }
  global.ZTFlightTitles={render};
})(window);
