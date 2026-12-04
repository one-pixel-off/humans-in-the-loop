import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import FocusReveal from './components/originkit/ui/focus-reveal';
import {mountPaperStar} from './paper-star';

export async function mountPaperFocus(){
  await document.fonts.ready;
  const sources=[...document.querySelectorAll<HTMLElement>('.act-say')];
  if(!sources.length)return;
  const text=sources[0].textContent!.trim();
  const roots=sources.map(source=>{
    source.classList.add('paper-focus-ready');
    source.textContent='';
    const slot=document.createElement('span');slot.className='paper-focus-text';slot.textContent=text;source.append(slot);
    return createRoot(slot);
  });
  const star=document.createElement('span');star.className='paper-star';star.setAttribute('aria-hidden','true');sources[0].append(star);mountPaperStar(star);
  const caption=document.createElement('p');
  caption.className='paper-orbit-caption';caption.textContent='Human insight. AI possibility.';
  caption.setAttribute('aria-hidden','true');sources[0].closest('.act-paper')?.append(caption);
  const complete=()=>{
    caption.classList.add('is-visible');caption.removeAttribute('aria-hidden');
    dispatchEvent(new Event('paper-focus-complete'));
  };
  let shown=false;
  const reveal=()=>{
    if(shown)return;
    shown=true;

    // Commit hidden animated glyphs before exposing the layout placeholder.
    flushSync(()=>{
    for(const [index,root] of roots.entries())root.render(<FocusReveal onComplete={index===0?complete:undefined} text={text} as="span" blur={14} staggerFrom="start" transition={{duration:1.3,staggerChildren:.005,delay:.32,ease:'easeOut'}}/>);
    });
    sources.forEach(s=>s.classList.add('is-focus-visible'));observer.disconnect();
  };
  addEventListener('paper-focus-request',reveal);
  const observer=new IntersectionObserver(entries=>{
    if(!document.documentElement.classList.contains('is-pinned') && entries.some(e=>e.isIntersecting))reveal();
  },{threshold:.4,rootMargin:'-8% 0px -8% 0px'});
  observer.observe(sources[0]);
}
