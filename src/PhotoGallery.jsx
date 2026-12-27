import React, { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Maximize2, X } from 'lucide-react';

const photos = [
  ['05', 'Ravello singing under pink lights with an acoustic guitar'],
  ['06', 'Ravello looking down at the fretboard in black and white'],
  ['07', 'Ravello at the microphone on a violet-lit stage'],
  ['02', 'Black-and-white profile of Ravello singing into the microphone'],
  ['live-acoustic', 'Ravello playing against a colorful stage mural', 'Dan Busler'],
  ['01', 'Side view of Ravello playing guitar under red light'],
  ['04', 'Ravello smiling as he plays a chord'],
  ['03', 'Ravello singing in profile against a dark stage'],
].map(([id, alt, credit = 'Declan Kelehan']) => ({
  src: id === 'live-acoustic' ? '/images/live-acoustic.jpg' : `/images/ravello-performance-${id}.jpg`,
  alt, credit,
}));

const counter = index => `${String(index + 1).padStart(2, '0')} / ${String(photos.length).padStart(2, '0')}`;

export default function PhotoGallery() {
  const dialog = useRef(null);
  const touch = useRef(null);
  const [visible, setVisible] = useState(0);
  const [current, setCurrent] = useState(null);
  const photo = photos[current];

  function open(index) {
    setCurrent(index);
    dialog.current.showModal();
  }

  function step(direction) {
    setCurrent(index => (index + direction + photos.length) % photos.length);
  }

  function swipe(event) {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > Math.max(45, Math.abs(end.clientY - start.clientY))) step(dx < 0 ? 1 : -1);
  }

  return <section className="section gallery" id="photos" aria-labelledby="gallery-title">
    <div className="section-heading">
      <div><p className="eyebrow">THE SONG, IN THE ROOM</p><h2 id="gallery-title">Close enough to feel it.</h2></div>
      <button className="gallery-all" onClick={() => open(0)}>View all photos ({photos.length}) <ArrowUpRight size={16}/></button>
    </div>
    <div className="gallery-strip" onScroll={({ currentTarget: strip }) => {
      const stride = strip.children[1].offsetLeft - strip.children[0].offsetLeft;
      setVisible(Math.max(0, Math.min(photos.length - 1, Math.round(strip.scrollLeft / stride))));
    }}>
      {photos.map(({ src, alt }, index) => <button key={src} onClick={() => open(index)} aria-label={`Enlarge photo ${index + 1} — ${alt}`}>
        <img loading="lazy" src={src} alt={alt}/>
        <Maximize2 size={16}/>
      </button>)}
    </div>
    <div className="gallery-caption">
      <span className="gallery-desktop">Photography · Declan Kelehan &amp; Dan Busler</span>
      <span className="gallery-mobile">Photo · {photos[visible].credit}</span>
      <span className="gallery-mobile">{counter(visible)}</span>
    </div>
    <dialog ref={dialog} className="photo-viewer" aria-label="Live photography" onClose={() => setCurrent(null)}
      onKeyDown={event => {
        if (event.key === 'ArrowLeft') step(-1);
        if (event.key === 'ArrowRight') step(1);
      }}
      onClick={event => { if (event.target === event.currentTarget) dialog.current.close(); }}
      onTouchStart={({ touches }) => { touch.current = touches.length === 1 ? touches[0] : null; }}
      onTouchEnd={swipe}>
      <button className="viewer-close" aria-label="Close gallery" onClick={() => dialog.current.close()}><X/></button>
      <button className="viewer-prev" aria-label="Previous photo" onClick={() => step(-1)}><ArrowLeft/></button>
      {photo && <figure aria-live="polite" aria-atomic="true">
        <img key={photo.src} src={photo.src} alt={photo.alt}/>
        <figcaption>{counter(current)} · Photo by {photo.credit}</figcaption>
      </figure>}
      <button className="viewer-next" aria-label="Next photo" onClick={() => step(1)}><ArrowRight/></button>
    </dialog>
  </section>;
}
