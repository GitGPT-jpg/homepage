// A camera flight cut from location footage, orthographic satellite crops and two round globe plates.
(function () {
  'use strict';
  const map = window.ZT && window.ZT.map;
  const opening = document.getElementById('opening');
  if (!map || !opening) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches || location.hash || document.hidden) {
    map.finishOpening();
    return;
  }

  const root = document.documentElement;
  const base = 'assets/journey/';
  const video = opening.querySelector('video');
  const still = opening.querySelector('img');
  const caption = opening.querySelector('.journey-caption');
  const skip = document.getElementById('opening-skip');
  const events = new AbortController();
  const listen = {signal: events.signal};
  const locations = {
    santiago: ['圣地亚哥', 'Río Mapocho · Santiago de Chile'],
    andes: ['安第斯山脉', 'Cordillera de los Andes'],
    beijing: ['北京', '天坛 · 祈年殿']
  };
  // Stills are also location footage frames. Devices that block autoplay still see both cities.
  const fallbackShots = [
    {file:'globe-santiago', time:1400}, {file:'santiago', time:2200, place:'santiago', x:87},
    {file:'andes', time:1700, place:'andes'}, {file:'beijing', time:2400, place:'beijing'},
    {file:'globe-beijing', time:1200}
  ];
  let state = 'loading', captionKey = '', timer = 0, stall = 0, request = 0;

  function setCaption(key) {
    if (key === captionKey) return;
    captionKey = key;
    if (key) {
      const [name, detail] = locations[key];
      caption.querySelector('strong').textContent = name;
      caption.querySelector('small').textContent = detail;
    }
    caption.classList.toggle('show', Boolean(key));
  }

  function stopMedia() {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }

  function finish(immediate) {
    if (state === 'done') return;
    state = 'done';
    events.abort();
    clearTimeout(timer);
    clearTimeout(stall);
    request++;
    if (immediate) {
      stopMedia();
      opening.remove();
      map.finishOpening();
      return;
    }
    // Keep the final globe on screen while the already running map fades in behind it.
    map.begin();
    root.classList.add('settled');
    opening.classList.add('fade');
    setTimeout(() => { stopMedia(); opening.remove(); }, 900);
  }

  function showFallback(index) {
    if (state !== 'stills') return;
    if (index === fallbackShots.length) { finish(false); return; }
    const shot = fallbackShots[index];
    const image = new Image();
    const token = ++request;
    const next = () => {
      if (state !== 'stills' || request !== token) return;
      clearTimeout(timer);
      showFallback(index+1);
    };
    image.onload = () => {
      if (state !== 'stills' || request !== token) return;
      clearTimeout(timer);
      still.src = image.src;
      still.classList.toggle('planet', !shot.place);
      still.style.objectPosition = (shot.x || 50) + '% 50%';
      opening.classList.remove('playing');
      setCaption(shot.place || '');
      timer = setTimeout(next,shot.time);
    };
    image.onerror = next;
    timer = setTimeout(next,1500);
    const file = shot.file === 'beijing' && innerHeight > innerWidth ? 'beijing-portrait' : shot.file;
    image.src = base + file + '.webp';
  }

  function fallback() {
    if (state === 'stills' || state === 'done') return;
    const t = video.currentTime;
    state = 'stills';
    clearTimeout(stall);
    stopMedia();
    showFallback(t >= 24 ? 4 : t >= 17 ? 3 : t >= 7.5 ? 2 : t >= 3.6 ? 1 : 0);
  }

  function watchStall() {
    clearTimeout(stall);
    if (state === 'loading' || state === 'film') stall = setTimeout(fallback,4500);
  }

  function skipFilm() {
    finish(true);
    document.getElementById('brand')?.focus({preventScroll:true});
  }

  window.ZT_openingReady = true;
  root.classList.add('is-opening');
  still.src = base + 'globe-santiago.webp';
  skip.addEventListener('click', skipFilm, listen);
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') skipFilm();
    if (e.key === 'Tab') { e.preventDefault(); skip.focus(); }
  }, listen);
  window.addEventListener('hashchange', () => finish(true), listen);
  motion.addEventListener('change', e => { if (e.matches) finish(true); }, listen);
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(true); }, listen);

  video.addEventListener('playing', () => {
    if (state !== 'loading' && state !== 'film') return;
    state = 'film';
    opening.classList.add('playing');
    clearTimeout(stall);
  }, listen);
  video.addEventListener('timeupdate', () => {
    if (state !== 'film') return;
    watchStall();
    const t = video.currentTime;
    const key = t > 4.5 && t < 7.25 ? 'santiago' : t > 8.05 && t < 10 ? 'andes' :
      t > 20.35 && t < 23.5 ? 'beijing' : '';
    setCaption(key);
  }, listen);
  video.addEventListener('waiting', watchStall, listen);
  video.addEventListener('error', fallback, listen);
  video.addEventListener('ended', () => finish(false), listen);
  if (navigator.connection?.saveData || !video.canPlayType('video/mp4')) { fallback(); return; }
  video.muted = true;
  video.classList.add(innerHeight > innerWidth ? 'portrait' : 'landscape');
  video.src = base + (video.classList.contains('portrait') ? 'portrait' : 'landscape') + '.mp4';
  watchStall();
  video.play().catch(fallback);
})();
