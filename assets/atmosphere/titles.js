// Actual locally imported or installed Yu Wei, or an explicitly identified OFL fallback.
(function(global){
  'use strict';
  function render(target,text){
    target.classList.remove('flight-vector-title');
    target.classList.add('flight-brush-title');
    target.textContent=text;
    target.style.setProperty('--title-chars',String([...text].length));
    return true;
  }
  global.ZTFlightTitles={render};
})(window);
