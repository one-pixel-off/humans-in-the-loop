import React from 'react';
import {createRoot, Root} from 'react-dom/client';
import {flushSync} from 'react-dom';
import OriginalTextVaporize from '../components/originkit/ui/text-vaporize';
import TextVaporize from './text-vaporize-soft';
import OriginalArmillary from './components/originkit/ui/sapphire-armillary';
import {mountScanner} from './scanner';
import './interactive.css';
import {mountBarrierIcons} from './barrier-icons';
mountBarrierIcons();
import {mountPaperFocus} from './paper-focus';
import FocusRevealOriginal from './components/originkit/ui/focus-reveal';
mountPaperFocus();

const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const scanner=document.querySelector<HTMLElement>('.scanner-live:not(.keycap-live):not(.top-live)');
if(scanner) mountScanner(scanner);
const keycap=document.querySelector<HTMLElement>('.keycap-live');
if(keycap) mountScanner(keycap,'keycap');
const top=document.querySelector<HTMLElement>('.top-live');
if(top) mountScanner(top,'top');
const depth=document.createElement('div');depth.className='act-depth';depth.setAttribute('aria-hidden','true');
for(let i=0;i<3;i++){const plane=document.createElement('i');plane.className=`depth-plane depth-plane-${i}`;depth.append(plane);}
document.querySelector('.act-dark')?.prepend(depth);


// Site variant adds a suspended drift; the downloaded vendor source stays intact.
function vapor(source:HTMLElement, parent:HTMLElement, enter=true) {
  const rect=source.getBoundingClientRect(), base=parent.getBoundingClientRect(), css=getComputedStyle(source);
  const el=document.createElement('div');el.className='vapor-host';el.setAttribute('aria-hidden','true');
  Object.assign(el.style,{left:`${rect.left-base.left}px`,top:`${rect.top-base.top}px`,width:`${rect.width}px`,height:`${rect.height}px`});parent.append(el);
  const mount=document.createElement('div');mount.style.cssText='position:absolute;inset:0';el.append(mount);
  const root=createRoot(mount);
  const crisp=document.createElement('span');crisp.className='vapor-crisp';
  Object.assign(crisp.style,{fontFamily:css.fontFamily,fontSize:css.fontSize,fontWeight:css.fontWeight,letterSpacing:css.letterSpacing,lineHeight:css.lineHeight,color:css.color});
  const line=document.createElement('span');line.textContent=source.textContent;
  const baselineMarker=document.createElement('i');baselineMarker.style.cssText='display:inline-block;width:0;height:0;vertical-align:baseline';line.append(baselineMarker);crisp.append(line);el.append(crisp);
  const baseline=baselineMarker.getBoundingClientRect().top-el.getBoundingClientRect().top;
  baselineMarker.remove();
  let leaving=false;
  const hero=source.classList.contains("team-intro");
  const props={texts:[source.textContent?.trim()||' '],font:{fontFamily:css.fontFamily,fontSize:parseFloat(css.fontSize),fontWeight:parseInt(css.fontWeight)||400,letterSpacing:parseFloat(css.letterSpacing)||0,baseline,lineHeight:1},color:hero?'#fff2ed':css.color,spread:hero?9:.65,density:hero?8:3,burst:hero,tag:'span',alignment:'center',appear:{mode:'particle',order:'left-to-right',transition:{duration:enter?1.05:.001,ease:'easeOut'}},onAssembled:()=>{if(!leaving)el.classList.add('is-settled');}};
  const outgoing = source.classList.contains('team-intro') ? 1.1 : 1.35;
  const render=(hold:number)=>flushSync(()=>root.render(<TextVaporize {...props} disappear={{mode:'particle',order:hero?'together':'left-to-right',transition:{duration:outgoing,delay:hold,ease:'easeInOut'}}}/>));
  render(1e9);
  let timer:ReturnType<typeof setTimeout>;
  return {leave(){leaving=true;el.classList.remove('is-settled');render(0);timer=setTimeout(()=>{root.unmount();el.remove();},outgoing*1000+35);},remove(){leaving=true;clearTimeout(timer);root.unmount();el.remove();}};

}
let titles:ReturnType<typeof vapor>[]=[];let pending:ReturnType<typeof setTimeout>;
const act=document.querySelector<HTMLElement>('.act')!;
let last=-1;
function changeTitles() {
  const pinned=document.documentElement.classList.contains('is-pinned');
  const active=pinned&&act.classList.contains('is-live')?[...act.querySelectorAll('.step')].findIndex(e=>e.classList.contains('is-active')):-1;
  if(active===last)return;last=active;clearTimeout(pending);
  const old=titles;titles=[];
  old.forEach(v=>active<0?v.remove():v.leave());
  if(active<0)return;
  pending=setTimeout(()=>{
    titles=[...act.querySelectorAll<HTMLElement>('.step.is-active .w > span')].map(el=>vapor(el,act.querySelector('.act-pin')!,true));
  },old.length?530:0);
}
let intro:ReturnType<typeof vapor>|null=null;
let introState='hidden';
function introChange(e:Event) {
  const state=(e as CustomEvent).detail;
  if(state===introState)return;introState=state;
  if(state==='show') {intro?.remove();intro=vapor(document.querySelector('.team-intro')!,document.querySelector('.stage')!);}
  else if(state==='out') {intro?.leave();intro=null;}
  else {intro?.remove();intro=null;}
}
async function boot(){
  await document.fonts.ready;
  if(reduced.matches)return;
  document.documentElement.classList.add('vapor-ready');
  new MutationObserver(changeTitles).observe(act,{subtree:true,attributes:true,attributeFilter:['class']});
  new MutationObserver(changeTitles).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  window.addEventListener('hero-intro-vapor',introChange);
  window.addEventListener('resize',()=>{titles.forEach(v=>v.remove());titles=[];last=-1;changeTitles();});
  changeTitles();
}
boot();
if(new URLSearchParams(location.search).get('preview')==='text-vaporize') {
  const host=document.createElement('main');host.className='vapor-preview';const slot=document.createElement('div');host.append(slot);document.body.append(host);
  createRoot(slot).render(<OriginalTextVaporize />);
}

if(new URLSearchParams(location.search).get('preview')==='sapphire-armillary') {
  const host=document.createElement('main');host.className='armillary-preview';document.body.append(host);
  createRoot(host).render(<OriginalArmillary />);
}

if(new URLSearchParams(location.search).get('preview')==='focus-reveal'){
  const host=document.createElement('main');host.className='focus-preview';document.body.append(host);
  createRoot(host).render(<FocusRevealPreview/>);
}
function FocusRevealPreview(){return <FocusRevealOriginal font={{fontSize:64,fontWeight:500}} color="#f3ebe5"/>;}
